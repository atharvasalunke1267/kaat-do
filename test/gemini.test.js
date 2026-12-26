// The same factory, running on Gemini and on news feeds instead of a paid search.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../lib/app.js';
import { readConfig } from '../lib/config.js';
import { News } from '../lib/factory/news.js';
import { openDb } from '../lib/factory/db.js';
import { Factory } from '../lib/factory/factory.js';
import { licence, reviewerId } from '../lib/factory/licence.js';
import { geminiClient, sortGeminiError, toGemini } from '../lib/gemini.js';
import { Breaker, costOf, Llm, onFreeTier, usesGemini } from '../lib/llm.js';
import { PAGES } from '../scripts/stand-in-data.js';
import { startStandIn } from '../scripts/stand-in.js';
import { said, status, temporary } from './helpers/factory.js';

const news = {
  stories: async () => ({ stories: PAGES.map((p) => ({ title: p.title, url: p.url, about: 'A call.', text: 'What the caller said.', at: 1 })), errors: ['a.example: answered 503'] }),
};

async function setup(t, { standIn = {}, client = {} } = {}) {
  const api = await startStandIn(standIn);
  t.after(() => api.close());
  const llm = new Llm({ model: 'gemini-3.5-flash-lite', client: geminiClient({ apiKey: 'test', baseURL: api.url, timeout: 15_000, ...client }), breaker: new Breaker({ coolMs: 1 }) });
  const db = openDb();
  const factory = new Factory({ db, llm, news, runnerOptions: { backoffMs: 1, sleep: () => new Promise((r) => setTimeout(r, 10)) } });
  const go = async (trigger) => {
    const id = factory.start(trigger);
    await factory.work;
    return { ...db.run(id), events: db.events(id) };
  };
  return { api, db, go };
}

test('Gemini can pass the exam and publish drills, for nothing', async (t) => {
  const { api, db, go } = await setup(t);
  const exam = await go('exam');
  assert.match(exam.note, /16 of 16.*Licence earned/);
  assert.equal(db.lastModel('reviewer'), 'gemini-3.5-flash-lite');
  assert.ok(licence(db, reviewerId('gemini-3.5-flash-lite')).earned, 'the licence belongs to the model in the settings');
  const run = await go('operator');
  assert.equal(run.status, 'done');
  assert.deepEqual(Object.values(status(db)), ['published', 'published']);
  assert.equal(run.cost, 0);
  assert.ok(said(run, /1 news feed could not be read/));
  assert.ok(said(run, /Read 3 news stories/));
  for (const { sent, headers } of api.calls) {
    assert.equal(headers['x-goog-api-key'], 'test');
    assert.equal(sent.store, false);
    assert.equal(sent.model, 'gemini-3.5-flash-lite');
  }
  assert.ok(api.calls.length < 150, 'a run and an exam must fit well inside a free day');
});

test('Gemini failures are retried, and a refusal ends only that drill', async (t) => {
  let n = 0;
  const passing = temporary(() => {
    n += 1;
    return n % 9 === 0 ? [{ status: 429 }, { status: 503 }, { drop: true }, { stop: 'max_tokens' }][(n / 9) % 4] : null;
  });
  const fault = (call) => {
    const { agent, body } = call;
    if (agent === 'writer' && body.messages[0].content[0].text.includes('Loan in your name')) return { stop: 'refusal' };
    return passing(call);
  };
  const { go } = await setup(t, { standIn: { fault } });
  const run = await go('operator');
  assert.equal(run.status, 'partial');
  assert.ok(said(run, /Gave up on “Loan in your name”. The AI declined/));
});

test('a busy Gemini is waited out, for longer than other failures', async (t) => {
  let busy = 0;
  const fault = ({ agent }) => (agent === 'analyst' && busy++ < 7 ? { status: 503 } : null);
  const { go } = await setup(t, { standIn: { fault } });
  assert.equal((await go('operator')).status, 'done');
  busy = -1000;
  assert.equal((await go('operator')).status, 'failed');
});

test('Gemini errors are sorted into try again and stop', () => {
  const sort = (code, body) => { const { retry, fatal, waitMs } = sortGeminiError(code, body && { error: body }); return { retry, fatal, waitMs }; };
  assert.deepEqual(sort(429, { code: 'rate_limit_exceeded', message: 'Please retry in 31.5s.' }), { retry: true, fatal: false, waitMs: 31500 });
  assert.deepEqual(sort(429, { code: 'quota_exceeded', message: '' }), { retry: false, fatal: true, waitMs: 0 });
  assert.deepEqual(sort(400, { message: 'API key not valid.' }), { retry: false, fatal: true, waitMs: 0 });
  assert.deepEqual(sort(400, { code: 'invalid_request', message: 'x' }), { retry: false, fatal: false, waitMs: 0 });
  assert.deepEqual(sort(503), { retry: true, fatal: false, waitMs: 8000 });
  assert.equal(sort(500).retry, true);
});

test('calls to the free tier are spaced out', async (t) => {
  const waits = [];
  const { api } = await setup(t);
  const client = geminiClient({ apiKey: 'x', baseURL: api.url, perMinute: 12, now: () => 1000, sleep: async (ms) => waits.push(ms) });
  const ask = () => client.beta.messages.create({ model: 'm', system: 'You choose which news', messages: [{ role: 'user', content: 'x' }], output_config: { effort: 'low' }, max_tokens: 10 });
  await Promise.all([ask(), ask(), ask()]);
  assert.deepEqual(waits, [5000, 10000]);
});

test('notes for the caller go with the instructions, not with the person’s words', () => {
  const sent = toGemini({ model: 'm', max_tokens: 9, system: [{ text: 'Rules' }], output_config: { effort: 'low' }, messages: [{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Yes?' }, { role: 'system', content: 'Plan' }] });
  assert.equal(sent.system_instruction, 'Rules\n\nPlan');
  assert.deepEqual(sent.input.map((s) => [s.type, s.content[0].text]), [['user_input', 'Hi'], ['model_output', 'Yes?']]);
});

test('on the free tier nothing a visitor types is sent to Google', async (t) => {
  const old = { ...process.env };
  for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'KAAT_DO_AI', 'GEMINI_PAID']) delete process.env[k];
  process.env.GEMINI_API_KEY = 'test';
  t.after(() => { process.env = old; });
  assert.ok(usesGemini() && onFreeTier());
  const { server } = createApp({ ...readConfig({}), dbPath: ':memory:' }, { live: { ask: () => assert.fail('the live AI was called') } });
  await new Promise((r) => server.listen(0, r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${base}/api/status`).then((r) => r.json())).ai, false);
  assert.equal((await fetch(`${base}/api/turn`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 503);
  assert.equal(costOf('gemini-3.5-flash-lite', { input_tokens: 1e6 }), 0);
  process.env.GEMINI_PAID = '1';
  assert.equal(onFreeTier(), false);
  assert.equal(costOf('gemini-3.5-flash-lite', { input_tokens: 1e6 }), 0.3);
});

test('feeds give recent scam calls only', async () => {
  const item = (title, date, url) => `<item><title><![CDATA[${title}]]></title><link>${url}</link><description>&lt;p&gt;More&#8217;s here&lt;/p&gt;</description><pubDate>${date}</pubDate><content:encoded><![CDATA[<p>The caller said he was an officer.</p><script>x</script>]]></content:encoded></item>`;
  const xml = [
    item('Man duped in fake call', 'Tue, 22 Dec 2026 10:00:00 +0000', 'https://news.example/a'),
    item('Old digital arrest', 'Tue, 22 Dec 2020 10:00:00 +0000', 'https://news.example/b'),
    item('Cricket score', 'Tue, 22 Dec 2026 10:00:00 +0000', 'https://news.example/c'),
    item('Another fake call scam', 'Tue, 22 Dec 2026 10:00:00 +0000', 'javascript:alert(1)'),
  ].join('');
  const get = async (url) => (url === 'https://down.example/feed' ? new Response('', { status: 503 }) : new Response(xml));
  const news = new News({ feeds: ['https://news.example/feed', 'https://down.example/feed'], get, now: () => Date.parse('2026-12-25') });
  const { stories, errors } = await news.stories();
  assert.deepEqual(stories.map((s) => [s.title, s.url, s.text]), [['Man duped in fake call', 'https://news.example/a', 'The caller said he was an officer.']]);
  assert.deepEqual(errors, ['down.example: answered 503']);
});

test('a site without a key shows the record of the reviewer that did the saved runs', async (t) => {
  const old = { ...process.env };
  for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'KAAT_DO_AI', 'GEMINI_API_KEY']) delete process.env[k];
  t.after(() => { process.env = old; });
  const { server, db } = createApp({ ...readConfig({}), dbPath: ':memory:' });
  db.createRun({ id: 'r', trigger: 'exam', budget: 1, at: 1 });
  db.addEvent('r', { at: 1, agent: 'reviewer', kind: 'model', text: 'x', data: { model: 'gemini-3.5-flash-lite' } });
  db.endRun('r', 'done', 2);
  for (let i = 0; i < 16; i++) db.addReviewerTest({ runId: 'r', key: `k${i}`, reviewer: reviewerId('gemini-3.5-flash-lite'), drill: 'd', flaw: 'real brand', caught: true, at: 1 });
  await new Promise((r) => server.listen(0, r));
  t.after(() => server.close());
  const seen = await fetch(`http://127.0.0.1:${server.address().port}/api/factory`).then((r) => r.json());
  assert.equal(seen.model, 'gemini-3.5-flash-lite');
  assert.equal(seen.licence.earned, true);
});
