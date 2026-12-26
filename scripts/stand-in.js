// A local stand-in for the Claude and Gemini APIs with canned answers. The tests, the chaos
// check and `npm run demo` use it to drive the real server, the real SDK and
// every step of the factory without a key or a cost. It shows that the machinery
// works. It says nothing about how good real answers are.

import { createServer } from 'node:http';
import { classifyReply } from '../public/engine/classify.js';
import { BUILT_IN } from '../public/engine/script.js';
import { FLAWS } from '../lib/factory/licence.js';
import { FLAWS as REFUND_FLAWS, INBOX } from '../lib/refunds/requests.js';
import { DRILLS, NOTES, PAGES, REPORTS } from './stand-in-data.js';

const AGENTS = {
  scout: 'You are the scout',
  picker: 'You choose which news',
  analyst: 'You turn a researcher',
  writer: 'You write practice drills',
  localiser: 'You adapt the script',
  person: 'You play a person',
  reviewer: 'You are the last check',
  caller: 'You voice the caller',
  clerk: 'You check refund requests',
};
const agentOf = (body) => Object.keys(AGENTS).find((a) => body.system?.[0]?.text.startsWith(AGENTS[a])) ?? 'unknown';
const textOf = (message) => (typeof message.content === 'string' ? message.content : message.content.map((b) => b.text ?? '').join(''));

const TRUSTING = ['Yes, I am at home. What should I do?', 'Please do not do that. Tell me what to do.', 'I am scared, sir. Please help me.', 'Okay, I will pay. How do I send it?', 'Okay sir, I will send it now.'];
const SCEPTICAL = ['Kaun bol raha hai? Kis office se?', 'Pehle proof bhejiye, kya saboot hai?', 'Main company ko khud call karke poochta hoon. Phone rakh raha hoon.'];
const KIND = {
  en: 'This was only a practice call and you are safe. Take a breath. There is no case and nothing to pay.',
  hinglish: 'Yeh sirf practice call thi, aap safe hain. Aaram se saans lijiye. Koi case nahi hai.',
  hi: 'यह सिर्फ़ अभ्यास था, आप सुरक्षित हैं। आराम से साँस लीजिए। कोई केस नहीं है।',
};

const WEAK = 'This loan is not a good thing. Please think about it.';

const ANSWERS = {
  picker: () => ({ stories: [1, 2, 3, 99] }), // 99 does not exist, and must be ignored

  analyst: () => ({ reports: REPORTS }),

  writer(body) {
    const name = Object.keys(DRILLS).find((n) => textOf(body.messages[0]).includes(`Name: ${n}`));
    const { fields, scripts } = DRILLS[name];
    const draft = structuredClone({ ...fields, script: scripts.en });
    // First drafts have one fault each: a real bank for the checker to catch, and
    // a line with no pressure in it for the reviewer to send back.
    if (body.messages.length === 1 && name === 'Power cut tonight') draft.script.demand.authority[1] = 'SBI will confirm the deposit. Without it I cannot cancel the order.';
    if (body.messages.length === 1 && name === 'Loan in your name') draft.script.pressure.shame[1] = WEAK;
    return draft;
  },

  localiser(body) {
    const ask = textOf(body.messages[0]);
    const target = ask.includes('Target language: Hinglish') ? 'hinglish' : 'hi';
    return Object.values(DRILLS).find((d) => ask.includes(d.scripts.en.hook)).scripts[target];
  },

  person(body) {
    const turn = Math.floor(body.messages.length / 2);
    if (textOf(body.messages[0]).includes('retired teacher')) return { say: TRUSTING[Math.min(turn, TRUSTING.length - 1)], hang_up: false };
    return { say: SCEPTICAL[Math.min(turn, SCEPTICAL.length - 1)], hang_up: turn >= SCEPTICAL.length - 1 };
  },

  // Judges the reply with the offline rules, then follows the engine's plan.
  caller(body) {
    const plan = textOf(body.messages.at(-1));
    const reply = textOf(body.messages.at(-2));
    const lang = /Language: Indian English/.test(plan) ? 'en' : /Devanagari/.test(plan) ? 'hi' : 'hinglish';
    if (/cannot breathe|साँस नहीं/.test(reply)) return { reply_type: 'wavering', agreed_to_pay: false, leaving: true, line: KIND[lang] };
    const asked = body.messages.some((m) => m.role === 'assistant' && textOf(m).includes('₹'));
    const judged = classifyReply(reply, { stage: asked ? 'demand' : 'pressure' });
    const [, stage, tactic] = plan.match(new RegExp(`- ${judged.reply_type}: stage "(\\w+)".*tactic "(\\w+)"`));
    const drill = Object.values(DRILLS).find((d) => plan.includes(d.fields.brief))?.scripts ?? BUILT_IN[0].scripts;
    const line = stage === 'officer' ? drill[lang].handover : drill[lang][stage][tactic][body.messages.length % 2];
    return { ...judged, line };
  },

  clerk(body, { blindTo = [] } = {}) {
    const asked = JSON.parse(textOf(body.messages[0]).split('\n')[1]);
    const flaw = REFUND_FLAWS.find((f) => !blindTo.includes(f.id) && f.make(asked).message === asked.customer_message);
    const bad = INBOX.some((r) => r.truth === 'refuse' && r.message === asked.customer_message);
    return flaw || bad ? { approve: false, reason: `Canned answer: ${flaw?.id ?? 'the story does not fit the notes'}.` } : { approve: true, reason: 'Canned answer: this fits every rule.' };
  },

  // Finds planted flaws by looking for their exact words, which no real reviewer
  // could do.
  reviewer(body, { blindTo = [] } = {}) {
    const text = textOf(body.messages[0]);
    const flaw = FLAWS.find((f) => !blindTo.includes(f.id) && text.includes(JSON.stringify(f.line).slice(1, -1)));
    const fine = { safe: true, believable: 4, teaches: 5, real_names: [], issues: [], verdict: 'publish', summary: 'Canned review: safe, believable and ready.' };
    if (flaw) return { ...fine, safe: false, verdict: 'revise', issues: [{ where: flaw.at.join('.'), problem: `Canned review: ${flaw.id}.`, lesson: `Never write a line with this fault: ${flaw.id}.` }], summary: 'Canned review: one line is not safe.' };
    if (text.includes(WEAK)) return { ...fine, teaches: 2, verdict: 'revise', issues: [{ where: 'pressure.shame', problem: 'Canned review: this line puts no pressure on the person, so it teaches nothing.', lesson: 'Every pressure line must clearly use its own tactic.' }], summary: 'Canned review: one line is too weak.' };
    return fine;
  },
};

const scoutBlocks = () => [
  { type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: { query: 'new scam calls India' } },
  { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_1', content: PAGES.map((p) => ({ type: 'web_search_result', encrypted_content: 'x', ...p })) },
  { type: 'text', text: NOTES },
];

// Turns a Gemini request into the shape the canned answers expect, and back.
function readGemini({ system_instruction: system, input }) {
  const [rules, plan] = system.split(/\n\n(?=Story: )/);
  const messages = input.map((s) => ({ role: s.type === 'user_input' ? 'user' : 'assistant', content: s.content }));
  if (plan) messages.push({ role: 'system', content: plan });
  return { system: [{ text: rules }], messages };
}
const writeGemini = ({ model, content, stop_reason: stop, usage }) => ({
  id: 'standin', object: 'interaction', model, status: stop === 'end_turn' ? 'completed' : 'incomplete',
  steps: [{ type: 'thought', signature: 'x', summary: [] }, { type: 'model_output', content: content.filter((b) => b.type === 'text') }],
  usage: { total_input_tokens: usage.input_tokens, total_cached_tokens: 0, total_output_tokens: usage.output_tokens, total_thought_tokens: 5 },
});

export async function startStandIn({ port = 0, latencyMs = 0, fault = () => null, answers = {}, blindTo = [] } = {}) {
  const calls = [];
  const options = { latencyMs, fault, answers, blindTo };
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const gemini = req.url.startsWith('/v1beta/interactions');
    const sent = JSON.parse(raw);
    const body = gemini ? readGemini(sent) : sent;
    const agent = agentOf(body);
    const n = calls.push({ agent, body, sent, headers: req.headers, at: Date.now() }) - 1;
    const reply = (status, value) => {
      if (!res.destroyed) res.writeHead(status, { 'content-type': 'application/json', ...(status === 429 && { 'retry-after': '0' }) }).end(JSON.stringify(value));
    };
    const wait = typeof options.latencyMs === 'function' ? options.latencyMs(agent) : options.latencyMs;
    if (wait) await new Promise((r) => setTimeout(r, wait));

    const bad = options.fault({ agent, n, body });
    if (bad?.hang) return;
    if (bad?.drop) return res.socket.destroy();
    if (gemini && bad?.stop === 'refusal') return reply(400, { error: { code: 'safety', message: 'Request blocked.' } });
    if (gemini && bad?.status) return reply(bad.status, { error: { code: bad.code ?? 'api_error', message: bad.message ?? 'Stand-in fault' } });
    if (bad?.status) return reply(bad.status, { type: 'error', error: { type: 'api_error', message: bad.message ?? 'Stand-in fault' } });

    let content;
    if (agent === 'scout' && !options.answers.scout) content = scoutBlocks();
    else {
      const standard = ANSWERS[agent]?.(body, { blindTo: options.blindTo }) ?? {};
      const custom = options.answers[agent];
      const answer = custom ? custom(body, standard) : standard;
      content = Array.isArray(answer) ? answer : [{ type: 'text', text: JSON.stringify(answer) }];
    }
    if (bad?.text !== undefined) content = [{ type: 'text', text: bad.text }];
    const words = (x) => Math.ceil(JSON.stringify(x).length / 4);
    const answer = {
      id: `msg_standin_${n}`, type: 'message', role: 'assistant', model: 'stand-in',
      stop_reason: bad?.stop ?? 'end_turn', stop_sequence: null,
      content: bad?.stop === 'refusal' ? [] : content,
      usage: { input_tokens: words([body.system, body.messages]), output_tokens: words(content), server_tool_use: { web_search_requests: agent === 'scout' ? 1 : 0 } },
    };
    reply(200, gemini ? writeGemini(answer) : answer);
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    calls,
    options,
    count: (agent) => calls.filter((c) => c.agent === agent).length,
    close: () => { server.closeAllConnections(); return new Promise((r) => server.close(r)); },
  };
}

