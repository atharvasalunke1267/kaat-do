// Every AI call goes through here, to Claude or, through gemini.js, to Gemini.
// Adds what a long-running system needs: a cost for every call, errors sorted
// into "try again" and "stop", and a circuit breaker so an outage is not hammered.

import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';

const claudeReady = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.KAAT_DO_AI === 'on');
export const aiEnabled = () => claudeReady() || Boolean(process.env.GEMINI_API_KEY);
// With keys for both, Claude is used.
export const usesGemini = () => !claudeReady() && Boolean(process.env.GEMINI_API_KEY);
// Google may let people read what is sent on its free tier, so nothing that a
// visitor types may go there.
export const onFreeTier = () => usesGemini() && process.env.GEMINI_PAID !== '1';

export const MODEL = usesGemini()
  ? process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
  : process.env.CLAUDE_MODEL || 'claude-opus-5-6';

// US dollars per million tokens: input, output, cache read. Used for budgets
// and the dashboard. What you are really billed is on the provider's own page.
const PRICES = {
  'claude-opus-5-6': [4, 20, 0.2],
  'claude-opus-5-5': [4, 20, 0.2],
  'claude-opus-4-8': [5, 25, 0.5],
  'claude-sonnet-5-6': [2, 10, 0.1],
  'claude-haiku-5-5': [0.1, 0.5, 0.01],
  'gemini-3.5-flash-lite': [0.3, 2.5, 0.3],
  'gemini-3.8-flash': [1.5, 7.5, 1.5],
};
const UNKNOWN_PRICE = [10, 50, 1]; // guess high, so a budget stops early rather than late
const SEARCH_PRICE = 0.01;

export function costOf(model, usage = {}) {
  // If a model declined and another one answered, the main counts leave out the
  // one that declined, although it may be billed as well.
  const tries = usage.iterations ?? [];
  const declined = tries.some((t) => t.type === 'fallback_message') ? tries.filter((t) => t.type === 'message') : [];
  return [{ ...usage, model }, ...declined].reduce((sum, u) => sum + priceOf(u.model, u), 0);
}

function priceOf(model, usage) {
  if (model === 'stand-in') return 0; // scripts/stand-in.js, used by the tests and the offline demo
  if (model.startsWith('gemini') && process.env.GEMINI_PAID !== '1') return 0;
  const [input, output, cached] = PRICES[model] ?? UNKNOWN_PRICE;
  const { input_tokens: fresh = 0, cache_creation_input_tokens: written = 0, cache_read_input_tokens: read = 0, output_tokens: said = 0 } = usage;
  // Haiku 5.5 charges five times as much for a prompt of more than 100,000 tokens.
  const long = model === 'claude-haiku-5-5' && fresh + written + read > 100_000 ? 5 : 1;
  return (long * (fresh * input + written * input * 1.25 + read * cached + said * output)) / 1e6
    + (usage.server_tool_use?.web_search_requests ?? 0) * SEARCH_PRICE;
}

export class ModelError extends Error {
  // `fatal` means no other call will work either, such as a rejected key.
  // `patient` means the service is only busy, which costs nothing to wait out.
  constructor(message, { retry, fatal = false, cost = 0, waitMs = 0, patient = false }) {
    super(message);
    this.name = 'ModelError';
    Object.assign(this, { retry, fatal, cost, waitMs, patient });
  }
}

export class Breaker {
  constructor({ limit = 5, coolMs = 60_000, now = Date.now } = {}) {
    Object.assign(this, { limit, coolMs, now, failures: 0, openUntil: 0 });
  }
  check() {
    const waitMs = this.openUntil - this.now();
    if (waitMs > 0) throw new ModelError('The AI is failing repeatedly, so calls are paused for a while.', { retry: true, waitMs, patient: true });
  }
  ok() {
    this.failures = 0;
  }
  fail() {
    this.failures += 1;
    if (this.failures >= this.limit) {
      this.openUntil = this.now() + this.coolMs;
      this.failures = 0;
    }
  }
}

function sortError(error) {
  if (error instanceof ModelError) return error;
  if (error instanceof Anthropic.AuthenticationError) return new ModelError('The API key was rejected.', { retry: false, fatal: true });
  if (error instanceof Anthropic.PermissionDeniedError) return new ModelError(`This key is not allowed to do that: ${error.message}`, { retry: false, fatal: true });
  if (error instanceof Anthropic.BadRequestError) return new ModelError(`Claude rejected the request: ${error.message}`, { retry: false });
  if (error instanceof Anthropic.RateLimitError) {
    const seconds = Number(error.headers?.get?.('retry-after'));
    return new ModelError('Claude is rate limited.', { retry: true, waitMs: seconds > 0 ? Math.min(seconds, 120) * 1000 : 0 });
  }
  if (error instanceof Anthropic.APIConnectionError) return new ModelError('Claude could not be reached.', { retry: true });
  if (error instanceof Anthropic.APIError) return new ModelError(`Claude returned an error (${error.status}).`, { retry: !error.status || error.status >= 500 || error.status === 409 });
  // The SDK's parser throws a plain error when the JSON is cut off or breaks the schema.
  return new ModelError(`The reply could not be read: ${error.message}`, { retry: true });
}

const MAX_CONTINUES = 5;

export class Llm {
  constructor({ client, model = MODEL, breaker = new Breaker(), timeout = 300_000, maxRetries = 1, now = Date.now } = {}) {
    this.client = client ?? new Anthropic({ timeout, maxRetries });
    this.model = model;
    this.breaker = breaker;
    this.now = now;
  }

  // With `schema`, resolves to checked data. Without it, to the full reply.
  async ask({ system, messages, schema, tools, effort = 'medium', maxTokens = 16_000 }) {
    this.breaker.check();
    const started = this.now();
    let cost = 0;
    const tokens = { input: 0, output: 0 };
    const content = [];
    const format = schema && betaZodOutputFormat(schema);
    const params = {
      model: this.model,
      max_tokens: maxTokens,
      // Only the instructions repeat from call to call, so only they are cached.
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      output_config: { effort, ...(format && { format }) },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      ...(tools && { tools }),
    };
    try {
      let thread = messages;
      let response;
      for (let i = 0; ; i++) {
        response = await this.client.beta.messages.create({ ...params, messages: thread });
        const u = response.usage ?? {};
        cost += costOf(response.model, u);
        tokens.input += (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
        tokens.output += u.output_tokens ?? 0;
        content.push(...response.content);
        if (response.stop_reason !== 'pause_turn') break;
        if (i >= MAX_CONTINUES) throw new ModelError('The search went on for too long.', { retry: true });
        thread = [...thread, { role: 'assistant', content: response.content }]; // unchanged, as the API requires
      }
      if (response.stop_reason === 'refusal') throw new ModelError('The AI declined this request.', { retry: false });
      if (response.stop_reason !== 'end_turn') throw new ModelError(`The reply stopped early (${response.stop_reason}).`, { retry: true });
      // Parsed here and not by messages.parse(), so that a reply which fails to
      // parse has already been counted against the budget.
      const data = format && format.parse(response.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
      this.breaker.ok();
      return { data, content, model: response.model, cost, tokens, ms: this.now() - started };
    } catch (raw) {
      const error = sortError(raw);
      error.cost = cost;
      if (error.retry) this.breaker.fail();
      throw error;
    }
  }
}
