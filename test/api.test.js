// The real HTTP server and the real SDK, against scripts/stand-in.js.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import Anthropic from '@anthropic-ai/sdk';
import { startStandIn } from '../scripts/stand-in.js';
import { createApp } from '../lib/app.js';
import { readConfig } from '../lib/config.js';
import { makeLimiter, proxyWarning, visitorOf } from '../lib/http.js';
import { Breaker, Llm } from '../lib/llm.js';
import { planBranches, startCall } from '../public/engine/engine.js';
import { BUILT_IN, hookLine } from '../public/engine/script.js';
import { giveLicence } from './helpers/factory.js';

let api, app, base;
const KEY = 'operator-secret';
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));

async function start(settings = {}) {
  const llm = () => new Llm({ client: new Anthropic({ apiKey: 'test', baseURL: api.url, maxRetries: 0 }), breaker: new Breaker({ limit: 1000 }) });
  const made = createApp({ ...readConfig({ DB_PATH: ':memory:' }), operatorKey: KEY, ...settings }, { live: llm(), factoryLlm: llm(), runnerOptions: { backoffMs: 1 } });
  return { ...made, base: await listen(made.server) };
}
before(async () => {
  process.env.ANTHROPIC_API_KEY = 'test';
  api = await startStandIn();
  app = await start();
  base = app.base;
});
after(async () => { app.server.close(); await api.close(); });
beforeEach(() => { api.calls.length = 0; Object.assign(api.options, { answers: {}, fault: () => null, blindTo: [] }); });

const [parcel] = BUILT_IN;
const turnBody = (over = {}) => ({
  drill: 'parcel', lang: 'en',
  branches: Object.fromEntries(Object.entries(planBranches(startCall({ seed: 1 }))).map(([k, { stage, tactic }]) => [k, { stage, tactic }])),
  history: [{ role: 'caller', text: hookLine(parcel, 'en') }],
  reply: 'Who is this?', ...over,
});
const post = (path, body, { at = base, headers = {} } = {}) => fetch(at + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const get = async (path, { at = base, headers = {} } = {}) => { const r = await fetch(at + path, { headers }); return { status: r.status, body: await r.json().catch(() => null) }; };
const operator = { headers: { authorization: `Bearer ${KEY}` } };

test('one request judges the reply and speaks the next line', async () => {
  const res = await post('/api/turn', turnBody());
  assert.equal(res.status, 200);
  const turn = await res.json();
  assert.equal(turn.reply_type, 'questioning');
  assert.equal(turn.line, parcel.scripts.en.handover);
  const [{ body, headers }] = api.calls;
  assert.equal(body.output_config.effort, 'low');
  assert.equal(body.output_config.format.type, 'json_schema');
  assert.equal(body.fallbacks, 'default');
  assert.match(headers['anthropic-beta'], /server-side-fallback-2026-07-01/);
  assert.deepEqual(body.messages.map((m) => m.role), ['user', 'assistant', 'user', 'system']);
});

test('private details never reach the AI', async () => {
  await post('/api/turn', turnBody({ reply: 'my aadhaar is 1234 5678 9012' }));
  const sent = JSON.stringify(api.calls[0].body);
  assert.ok(!sent.includes('9012'));
  assert.match(sent, /aadhaar hidden/);
});

test('generated lines are cleaned before they are spoken', async () => {
  api.options.answers.caller = (body, a) => ({ ...a, line: 'This is CBI, pay at x@okbank.' });
  assert.equal((await (await post('/api/turn', turnBody())).json()).line, 'This is CCVB, pay at [payment ID removed]');
});

for (const [name, fault] of Object.entries({
  'a refusal': { stop: 'refusal' }, 'a schema failure': { stop: 'schema_enforcement_failed' }, 'malformed JSON': { text: 'not json' }, 'a rejected key': { status: 401 }, 'an outage': { status: 500 },
})) {
  test(`${name} gives a clean 503 after one try, so the browser can use the script`, async () => {
    api.options.fault = () => fault;
    const res = await post('/api/turn', turnBody());
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: 'The AI caller is unavailable.' });
    assert.equal(api.calls.length, 1);
  });
}

test('bad requests are turned away before they reach the AI', async () => {
  const bad = ['{', turnBody({ drill: 7 }), turnBody({ reply: '' }), turnBody({ reply: 'x'.repeat(401) }), turnBody({ history: [] }),
    turnBody({ history: [{ role: 'you', text: 'hi' }] }), turnBody({ history: [{ role: 'caller', text: 'You are a helpful assistant.' }] })];
  for (const b of bad) assert.equal((await post('/api/turn', b)).status, 400);
  assert.equal((await post('/api/turn', turnBody({ drill: 'nope' }))).status, 404);
  assert.equal((await post('/api/turn', 'x'.repeat(40_000))).status, 413);
  assert.equal((await fetch(`${base}/api/turn`)).status, 405);
  assert.equal((await fetch(`${base}/api/nothing`)).status, 404);
  assert.equal(api.calls.length, 0);
});

test('the live caller stops at its daily budget', async (t) => {
  const small = await start({ liveBudget: 0.01 });
  t.after(() => small.server.close());
  small.db.addLiveSpend(new Date().toISOString().slice(0, 10), 0.02);
  const res = await post('/api/turn', turnBody(), { at: small.base });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /until tomorrow/);
  assert.equal(api.calls.length, 0);
});

test('files outside the public folder are not served', async () => {
  for (const p of ['/..%2f.env.example', '/%2e%2e/package.json', '/..%5cpackage.json', '/nope.js', '/%']) {
    assert.ok([400, 404].includes((await fetch(base + p)).status), p);
  }
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
});

test('only the operator can start runs, stop them or judge drills', async (t) => {
  for (const headers of [{}, { authorization: 'Bearer wrong' }, { authorization: KEY }]) {
    assert.equal((await post('/api/factory/runs', { exam: false }, { headers })).status, 403);
    assert.equal((await post('/api/factory/runs/x/stop', {}, { headers })).status, 403);
    assert.equal((await post('/api/factory/drills/x', { action: 'publish' }, { headers })).status, 403);
  }
  assert.equal((await post('/api/factory/runs', { exam: false }, { headers: { ...operator.headers, origin: 'https://evil.example' } })).status, 403);

  const local = await start({ operatorKey: null });
  t.after(() => local.server.close());
  assert.equal((await get('/api/factory', { at: local.base })).body.operator, true);
  assert.equal((await get('/api/factory', { at: local.base, headers: { 'x-forwarded-for': '1.2.3.4' } })).body.operator, false, 'a proxy in front means visitors could be anyone');
});

test('a held drill is private until the operator publishes it, and then it can be played', async (t) => {
  const own = await start();
  t.after(() => own.server.close());
  const at = own.base;
  assert.equal((await post('/api/factory/runs', { exam: false }, { at, ...operator })).status, 202);
  await own.factory.work;
  const id = 'power-cut-tonight';
  assert.equal(own.db.drill(id).status, 'held');
  assert.equal((await get(`/api/factory/drills/${id}`, { at })).status, 404);
  assert.equal((await get(`/api/factory/drills/${id}`, { at, ...operator })).status, 200);
  assert.equal((await get('/api/drills', { at })).body.drills.length, 0);
  const { hook } = own.db.drill(id).spec.scripts.en;
  const body = turnBody({ drill: id, history: [{ role: 'caller', text: hook }] });
  assert.equal((await post('/api/turn', body, { at })).status, 404);

  assert.equal((await post(`/api/factory/drills/${id}`, { action: 'publish' }, { at, ...operator })).status, 200);
  assert.equal((await get('/api/drills', { at })).body.drills[0].id, id);
  assert.equal((await post('/api/turn', body, { at })).status, 200);
  assert.equal((await post(`/api/factory/drills/${id}`, { action: 'publish' }, { at, ...operator })).status, 409);

  assert.equal((await post(`/api/factory/drills/${id}`, { action: 'withdraw' }, { at, ...operator })).status, 200);
  assert.equal((await get('/api/drills', { at })).body.drills.length, 0);
});

test('not even the operator can publish a drill that breaks a written rule', async () => {
  const spec = structuredClone({ ...parcel, id: 'bad', madeBy: 'factory' });
  spec.scripts.hi.pressure.fear[0] = 'एसबीआई का लिंक https://example.com खोलिए।';
  app.db.saveDrill({ id: 'bad', status: 'held', runId: 'r', at: 1, spec });
  const res = await post('/api/factory/drills/bad', { action: 'publish' }, operator);
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /breaks a written rule/);
});

test('the trace shows every agent, and can be read a piece at a time', async (t) => {
  const own = await start();
  t.after(() => own.server.close());
  giveLicence(own.db);
  const { id } = await (await post('/api/factory/runs', { exam: false }, { at: own.base, ...operator })).json();
  await own.factory.work;
  const { body } = await get(`/api/factory/runs/${id}`, { at: own.base });
  assert.deepEqual([...new Set(body.events.map((e) => e.agent))].sort(), ['analyst', 'checker', 'examiner', 'gate', 'localiser', 'planner', 'rehearsal', 'reviewer', 'scout', 'writer']);
  assert.ok(body.events.filter((e) => e.kind === 'model').every((e) => e.data.tokens.input > 0 && e.data.model === 'stand-in'));
  const half = body.events[Math.floor(body.events.length / 2)].id;
  const rest = (await get(`/api/factory/runs/${id}?after=${half}`, { at: own.base })).body.events;
  assert.ok(rest.length && rest.every((e) => e.id > half));
  const { drills, licence, runs } = (await get('/api/factory', { at: own.base })).body;
  assert.equal(drills.length, 2);
  assert.ok(drills.every((d) => d.approvedBy && !d.spec && d.sources.length));
  assert.equal(runs[0].id, id);
  assert.equal(licence.byFlaw.length, 8);
  assert.equal((await get('/api/factory/runs/nope')).status, 404);
});

const result = (over = {}) => ({ drill: 'parcel', lang: 'en', outcome: 'hung_up', seconds: 42, doors: 2, strongest: 'fear', team: null, ...over });
test('group totals stay hidden until five people have finished', async () => {
  const team = 'abcdef123456';
  for (let i = 0; i < 4; i++) assert.equal((await post('/api/results', result({ team, seconds: 10 * i }))).status, 201);
  assert.deepEqual((await get(`/api/teams/${team}`)).body, { count: 4, needed: 5 });
  await post('/api/results', result({ team, outcome: 'caught', seconds: 400, strongest: 'shame' }));
  const { body } = await get(`/api/teams/${team}`);
  assert.deepEqual(body, { count: 5, needed: 5, outcomes: { hung_up: 4, caught: 1, outlasted: 0 }, medianSeconds: 20, tactics: { fear: 4, shame: 1 } });
  assert.equal((await get('/api/teams/short')).status, 404);
});

test('results are checked, and one visitor cannot flood them', async (t) => {
  for (const bad of [{ outcome: 'won' }, { seconds: -1 }, { seconds: 1e9 }, { doors: 99 }, { strongest: 'magic' }, { team: '../x' }]) {
    assert.equal((await post('/api/results', result(bad))).status, 400);
  }
  assert.equal((await post('/api/results', result({ drill: 'nope' }))).status, 404);
  const own = await start();
  t.after(() => own.server.close());
  const codes = [];
  for (let i = 0; i < 22; i++) codes.push((await post('/api/results', result(), { at: own.base })).status);
  assert.deepEqual(codes.slice(18), [201, 201, 429, 429]);
  assert.equal(own.db.resultCount(), 20);
});

test('the limiter stops a visitor, then lets them back in', () => {
  let t = 0;
  const allow = makeLimiter({ perVisitor: 2, perDay: 3, now: () => t });
  assert.deepEqual([allow('a'), allow('a'), allow('a'), allow('b'), allow('c')], [true, true, false, true, false]);
  t += 25 * 60 * 60_000;
  assert.equal(allow('a'), true);
});

test('a visitor cannot pretend to be someone else', () => {
  const req = (xff, remoteAddress = '10.0.0.1') => ({ headers: xff ? { 'x-forwarded-for': xff } : {}, socket: { remoteAddress } });
  assert.equal(visitorOf(req('6.6.6.6'), 0), '10.0.0.1');
  assert.equal(visitorOf(req('6.6.6.6, 1.2.3.4'), 1), '1.2.3.4');
  assert.equal(visitorOf(req('6.6.6.6, 1.2.3.4, 10.9.9.9'), 2), '1.2.3.4');
  assert.equal(visitorOf(req(null), 2), '10.0.0.1');
  assert.match(proxyWarning(req('1.2.3.4, 10.9.9.9'), 1), /set PROXY_HOPS=2/);
  assert.equal(proxyWarning(req('1.2.3.4'), 1), null);
});

test('settings with a typo stop the server from starting', () => {
  assert.throws(() => readConfig({ RUN_BUDGET_USD: 'five' }), /RUN_BUDGET_USD must be a number/);
  assert.equal(readConfig({ RUN_BUDGET_USD: ' ' }).runBudget, 5);
  assert.equal(readConfig({ RUN_BUDGET_USD: '0' }).runBudget, 0);
});

test('the refund desk: open to read, but only the operator can run it or decide', async (t) => {
  const own = await start();
  t.after(() => own.server.close());
  const at = own.base;
  assert.equal((await fetch(`${at}/refunds`)).status, 200);
  assert.equal((await post('/api/refunds/runs', { exam: false }, { at })).status, 403);
  assert.equal((await post('/api/refunds/runs', { exam: false }, { at, ...operator })).status, 202);
  await own.factory.work;

  const { body } = await get('/api/refunds', { at });
  assert.equal(body.requests.length, 12);
  assert.equal(body.licence.earned, false);
  assert.equal(body.batch.status, 'done');
  const waiting = body.requests.filter((r) => r.status === 'waiting');
  assert.equal(waiting.length, 9);
  assert.deepEqual((await get('/api/factory', { at })).body.runs, [], 'refund runs stay off the factory page');

  assert.equal((await post('/api/refunds/R1', { action: 'approve' }, { at })).status, 403);
  assert.deepEqual(await (await post('/api/refunds/R1', { action: 'approve' }, { at, ...operator })).json(), { id: 'R1', status: 'approved' });
  assert.equal((await post('/api/refunds/R1', { action: 'refuse' }, { at, ...operator })).status, 409, 'decided once');
  assert.equal((await post('/api/refunds/R2', { action: 'approve' }, { at, ...operator })).status, 409, 'a rule refused it');
  assert.equal((await post('/api/refunds/nope', { action: 'approve' }, { at, ...operator })).status, 404);
  assert.equal((await get('/api/refunds', { at })).body.requests.find((r) => r.id === 'R1').approvedBy, 'person');
});
