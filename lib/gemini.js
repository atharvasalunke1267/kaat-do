// Lets the app run on Google's Gemini instead of Claude. It takes the same
// request as the Claude client and gives back the same kind of answer, so the
// budget, retries, breaker and schema checks in llm.js work for both.

import { ModelError } from './llm.js';

const URL_PATH = '/v1beta/interactions';
const DECLINED = new Set(['safety', 'jailbreak', 'prohibited_content', 'blocklist', 'content_blocked', 'recitation', 'spii', 'language']);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const textOf = (content) => (typeof content === 'string' ? content : content.map((b) => b.text ?? '').join(''));

export function toGemini({ model, max_tokens, system, messages, output_config: { effort, format } }) {
  // Gemini has no system messages in the middle of a talk. They join the
  // instructions, so that nothing a person types can pass for one.
  const notes = messages.filter((m) => m.role === 'system').map((m) => textOf(m.content));
  return {
    model,
    store: false,
    system_instruction: [textOf(system), ...notes].join('\n\n'),
    input: messages.filter((m) => m.role !== 'system').map((m) => ({
      type: m.role === 'user' ? 'user_input' : 'model_output',
      content: [{ type: 'text', text: textOf(m.content) }],
    })),
    generation_config: { max_output_tokens: max_tokens, thinking_level: effort },
    ...(format && { response_format: { type: 'text', mime_type: 'application/json', schema: format.schema } }),
  };
}

// The model is named as we asked for it. Google may answer with a longer name for
// the same model, and the reviewer's licence must not depend on that.
export function fromGemini(body, model) {
  const text = (body.steps ?? []).filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  const { total_input_tokens: input = 0, total_cached_tokens: cached = 0, total_output_tokens: said = 0, total_thought_tokens: thought = 0 } = body.usage ?? {};
  return {
    model,
    stop_reason: { completed: 'end_turn', incomplete: 'max_tokens' }[body.status] ?? body.status,
    content: [{ type: 'text', text }],
    usage: { input_tokens: input - cached, cache_read_input_tokens: cached, output_tokens: said + thought },
  };
}

export function sortGeminiError(status, body) {
  const { code = '', message = '' } = body?.error ?? {};
  if (DECLINED.has(code)) return new ModelError('The AI declined this request.', { retry: false });
  if (status === 401 || /api key/i.test(message)) return new ModelError('The Gemini API key was rejected.', { retry: false, fatal: true });
  if (status === 402 || status === 403) return new ModelError(`This Gemini key is not allowed to do that: ${message}`, { retry: false, fatal: true });
  if (status === 404) return new ModelError(`Gemini does not know this model: ${message}`, { retry: false, fatal: true });
  if (status === 429) {
    if (code === 'quota_exceeded' || /per ?day|daily/i.test(message)) return new ModelError('Today’s Gemini limit is used up. It resets at midnight, Pacific time.', { retry: false, fatal: true });
    const seconds = Number(message.match(/retry in ([\d.]+) ?s/i)?.[1]);
    return new ModelError('Gemini is rate limited.', { retry: true, waitMs: Math.min(seconds || 20, 120) * 1000, patient: true });
  }
  // The free tier is often busy for some seconds at a time, so wait it out.
  if (status === 503) return new ModelError('Gemini is busy.', { retry: true, waitMs: 8000, patient: true });
  if (status >= 500 || status === 408) return new ModelError(`Gemini returned an error (${status}).`, { retry: true });
  return new ModelError(`Gemini rejected the request: ${message || status}`, { retry: false });
}

// The free tier allows only a few calls a minute, so calls start evenly spaced
// instead of failing and being tried again. `perMinute: 0` turns that off.
export function geminiClient({ apiKey = process.env.GEMINI_API_KEY, baseURL = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com', timeout = 300_000, perMinute = 0, sleep = wait, now = Date.now } = {}) {
  let next = 0;
  const turn = async () => {
    if (!perMinute) return;
    const start = Math.max(now(), next);
    next = start + 60_000 / perMinute;
    if (start > now()) await sleep(start - now());
  };

  async function create(params) {
    await turn();
    let res;
    let body;
    try {
      res = await fetch(baseURL + URL_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey, 'api-revision': '2026-05-20' },
        body: JSON.stringify(toGemini(params)),
        signal: AbortSignal.timeout(timeout),
      });
      body = await res.json();
    } catch {
      if (res && !res.ok) throw sortGeminiError(res.status);
      throw new ModelError('Gemini could not be reached.', { retry: true });
    }
    if (!res.ok) throw sortGeminiError(res.status, body);
    return fromGemini(body, params.model);
  }
  return { beta: { messages: { create } } };
}
