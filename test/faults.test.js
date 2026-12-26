// What happens when the AI, the network, the budget or the operator interrupts.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CannotStart } from '../lib/factory/factory.js';
import { said, setup, temporary, status } from './helpers/factory.js';

const TEMPORARY = {
  'rate limits': { status: 429 },
  'server errors': { status: 500 },
  overload: { status: 529 },
  'dropped connections': { drop: true },
  'replies cut short': { stop: 'max_tokens' },
  'schema failures': { stop: 'schema_enforcement_failed' },
  'replies that are not JSON': { text: 'Sure! Here is the drill:' },
  'JSON of the wrong shape': { text: '{"hello":1}' },
};

describe('when things go wrong', { concurrency: 4 }, () => {
  for (const [name, fault] of Object.entries(TEMPORARY)) {
    test(`a run recovers from ${name} on every fourth call`, async (t) => {
      const { db, go } = await setup(t, { standIn: { fault: temporary(({ agent, n }) => (n % 4 === 1 && agent !== 'scout' ? fault : null)) } });
      const run = await go();
      assert.equal(run.status, 'done', run.note);
      assert.deepEqual(status(db), { 'power-cut-tonight': 'published', 'loan-in-your-name': 'published' });
      assert.ok(run.events.filter((e) => e.kind === 'retry').length > 10);
    });
  }

  test('a call that never answers is timed out and tried again', async (t) => {
    const { go } = await setup(t, { timeout: 400, standIn: { fault: ({ agent, n }) => (agent === 'analyst' && n === 1 ? { hang: true } : null) } });
    const run = await go();
    assert.equal(run.status, 'done', run.note);
    assert.ok(said(run, /could not be reached/));
  });

  test('a total outage fails the run after a few tries, and nothing is published', async (t) => {
    const { db, go, api } = await setup(t, { standIn: { fault: ({ agent }) => (agent === 'scout' ? null : { status: 500 }) } });
    const run = await go();
    assert.equal(run.status, 'failed');
    assert.equal(api.count('analyst'), 4);
    assert.equal(db.drills().length, 0);
  });

  test('a refusal ends that drill and leaves the other alone', async (t) => {
    const { db, go } = await setup(t, { standIn: { fault: ({ agent, body }) => (agent === 'writer' && JSON.stringify(body).includes('Name: Loan') ? { stop: 'refusal' } : null) } });
    const run = await go();
    assert.equal(run.status, 'partial');
    assert.deepEqual(status(db), { 'power-cut-tonight': 'published' });
    assert.ok(said(run, /Gave up on “Loan in your name”. The AI declined/));
  });

  test('a rejected key stops the run at once', async (t) => {
    const { go, api } = await setup(t, { standIn: { fault: () => ({ status: 401 }) } });
    const run = await go();
    assert.equal(run.status, 'failed');
    assert.match(run.note, /key was rejected/);
    assert.equal(api.calls.length, 1);
  });

  test('an empty search is retried, then reported', async (t) => {
    const nothing = [
      { type: 'web_search_tool_result', tool_use_id: 'x', content: { type: 'web_search_tool_result_error', error_code: 'unavailable' } },
      { type: 'text', text: 'I could not search.' },
    ];
    const { go, api } = await setup(t, { standIn: { answers: { scout: () => nothing } } });
    const run = await go();
    assert.equal(run.status, 'failed');
    assert.match(run.note, /search came back empty/);
    assert.equal(api.count('scout'), 4);
  });

  test('a search that pauses is carried on with the same content', async (t) => {
    let paused = false;
    const fault = ({ agent }) => {
      if (agent !== 'scout' || paused) return null;
      paused = true;
      return { stop: 'pause_turn' };
    };
    const { go, api } = await setup(t, { standIn: { fault } });
    const run = await go();
    assert.equal(run.status, 'done');
    const [a, b] = api.calls.filter((c) => c.agent === 'scout');
    assert.equal(b.body.messages.length, a.body.messages.length + 1);
    assert.equal(b.body.messages.at(-1).role, 'assistant');
  });

  test('a run stops at its budget, and the daily limit blocks the next one', async (t) => {
    const { db, factory, go } = await setup(t, { factory: { runBudget: 0.5, dailyBudget: 0.6 } });
    const real = factory.llm;
    factory.llm = { ask: async (o) => ({ ...(await real.ask(o)), cost: 0.1 }) };
    const run = await go();
    assert.equal(run.status, 'stopped');
    assert.match(run.note, /reached its \$0\.50 budget/);
    assert.ok(run.cost < 1.3, `it cost ${run.cost}, and only calls already in flight may finish`);
    assert.equal(db.drills().length, 0);
    assert.throws(() => factory.start('operator'), CannotStart);
  });

  test('the operator can stop a run, and only one runs at a time', async (t) => {
    const { db, factory } = await setup(t, { standIn: { latencyMs: 20 } });
    const id = factory.start('operator');
    assert.throws(() => factory.start('operator'), /already going/);
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(factory.stop('someone-else'), false);
    assert.equal(factory.stop(id), true);
    await factory.work;
    assert.equal(db.run(id).status, 'stopped');
    assert.equal(factory.current, null);
  });

  test('the schedule waits its turn and ignores exams', async (t) => {
    let now = 1_000_000;
    const { db, factory } = await setup(t, { factory: { everyHours: 24, now: () => now }, standIn: { answers: { analyst: () => ({ reports: [] }) } } });
    const tick = async (hours) => {
      now += hours * 3_600_000;
      factory.tick();
      await factory.work;
      return db.runs().map((r) => r.trigger);
    };
    assert.deepEqual(await tick(0), ['schedule']);
    factory.start('exam');
    await factory.work;
    assert.deepEqual(await tick(23), ['exam', 'schedule']);
    assert.deepEqual(await tick(2), ['schedule', 'exam', 'schedule']);
  });

  test('a run cut off again and again is given up', async (t) => {
    const { db, factory } = await setup(t);
    db.createRun({ id: 'stuck', trigger: 'operator', budget: 1, at: 1 });
    for (let i = 0; i < 3; i++) db.markResumed('stuck');
    await factory.resume();
    assert.equal(db.run('stuck').status, 'failed');
    assert.match(db.run('stuck').note, /Cut off 4 times/);
  });
});
