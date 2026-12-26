import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/factory/db.js';
import { inBatches, Runner, RunStopped } from '../lib/factory/runner.js';
import { Breaker, costOf, ModelError } from '../lib/llm.js';

const setup = (over = {}) => {
  const db = openDb();
  db.createRun({ id: 'r', trigger: 'test', budget: 1, at: 0 });
  const sleeps = [];
  return { db, sleeps, runner: new Runner({ db, runId: 'r', llm: {}, sleep: async (ms) => sleeps.push(ms), ...over }) };
};

test('a finished step is never run twice', async () => {
  const { runner } = setup();
  let calls = 0;
  const work = async () => ({ n: ++calls });
  assert.deepEqual(await runner.step('a', 'writer', work), { n: 1 });
  assert.deepEqual(await runner.step('a', 'writer', work), { n: 1 });
  assert.equal(calls, 1);
});

test('temporary failures are retried with growing waits', async () => {
  const { runner, sleeps, db } = setup();
  let calls = 0;
  const out = await runner.step('a', 'writer', async () => {
    if (++calls < 3) throw new ModelError('busy', { retry: true });
    return 'ok';
  });
  assert.equal(out, 'ok');
  assert.equal(sleeps.length, 2);
  assert.ok(sleeps[1] > sleeps[0] * 1.3);
  assert.equal(db.step('r', 'a').attempts, 3);
});

test('permanent failures and bugs are not retried', async () => {
  for (const error of [new ModelError('bad key', { retry: false }), new TypeError('bug')]) {
    const { runner, sleeps, db } = setup();
    await assert.rejects(runner.step('a', 'writer', async () => { throw error; }), error);
    assert.equal(sleeps.length, 0);
    assert.equal(db.step('r', 'a').status, 'failed');
  }
});

test('a failed call is retried by itself, and a step does not multiply the tries', async () => {
  const { runner, db } = setup();
  const answer = { cost: 0, tokens: {}, model: 'm', ms: 1 };
  let starts = 0, first = 0, second = 0;
  const work = (failures) => async () => {
    starts++;
    await runner.ask('rehearsal', 'first', async () => { first++; return answer; });
    await runner.ask('rehearsal', 'second', async () => {
      if (++second <= failures) throw new ModelError('busy', { retry: true });
      return answer;
    });
  };
  await runner.step('ok', 'rehearsal', work(2));
  assert.deepEqual([starts, first, second], [1, 1, 3], 'the first call was not repeated');
  second = 0;
  await assert.rejects(runner.step('never', 'rehearsal', work(Infinity)), /busy/);
  assert.equal(second, 4);
  assert.equal(db.step('r', 'never').status, 'failed');
});

test('a run stops before spending past its budget', async () => {
  const { runner, db } = setup();
  await runner.ask('writer', 'x', async () => ({ cost: 1.2, tokens: {}, model: 'm', ms: 1 }));
  await assert.rejects(runner.ask('writer', 'x', async () => assert.fail('must not be called')), RunStopped);
  assert.equal(db.run('r').cost, 1.2);
});

test('money spent on a failed call still counts', async () => {
  const { runner, db } = setup();
  await assert.rejects(runner.ask('writer', 'x', async () => { throw new ModelError('cut off', { retry: true, cost: 0.4 }); }), RunStopped);
  assert.ok(Math.abs(db.run('r').cost - 1.2) < 1e-9, 'three failed tries, then the $1 budget stops it');
});

test('the breaker opens after repeated failures and closes after a rest', () => {
  let t = 0;
  const b = new Breaker({ limit: 3, coolMs: 100, now: () => t });
  b.fail(); b.fail(); b.ok(); b.fail(); b.fail();
  b.check();
  b.fail();
  assert.throws(() => b.check(), /paused/);
  t = 101;
  b.check();
});

test('costs include cache and search charges, and unknown models are priced high', () => {
  assert.equal(costOf('claude-opus-5-6', { input_tokens: 1e6, output_tokens: 1e6 }), 24);
  assert.equal(costOf('claude-opus-5-6', { server_tool_use: { web_search_requests: 3 } }), 0.03);
  assert.ok(costOf('something-new', { input_tokens: 1e6 }) >= 10);
  assert.equal(costOf('claude-haiku-5-5', { input_tokens: 1e5 }), 0.01);
  assert.equal(costOf('claude-haiku-5-5', { input_tokens: 2e5 }), 0.1, 'a long prompt costs five times as much');
});

test('when one model declines and another answers, both are counted', () => {
  const usage = {
    input_tokens: 1e6, output_tokens: 0, server_tool_use: { web_search_requests: 1 },
    iterations: [
      { type: 'message', model: 'claude-opus-5-6', input_tokens: 1e6, output_tokens: 0 },
      { type: 'fallback_message', model: 'claude-opus-4-8', input_tokens: 1e6, output_tokens: 0 },
    ],
  };
  assert.equal(costOf('claude-opus-4-8', usage), 9.01);
  assert.equal(costOf('claude-opus-5-6', { input_tokens: 1e6, iterations: [{ type: 'message', model: 'claude-opus-5-6', input_tokens: 1e6 }] }), 4, 'an ordinary reply is counted once');
});

test('batches keep order, respect the limit and report failures', async () => {
  let live = 0, peak = 0;
  const task = (v) => async () => { peak = Math.max(peak, ++live); await new Promise((r) => setTimeout(r, 5)); live--; return v; };
  assert.deepEqual(await inBatches(2, [1, 2, 3, 4, 5].map(task)), [1, 2, 3, 4, 5]);
  assert.equal(peak, 2);
  await assert.rejects(inBatches(2, [task(1), async () => { throw new Error('no'); }]), /no/);
});
