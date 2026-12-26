import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutRun, matches, nameStep, partOf, station, STATIONS, ticks } from '../public/factory/layout.js';
import { setup } from './helpers/factory.js';

const run = { status: 'done', started_at: 1000, ended_at: 11_000 };
const step = (key, agent, from, to, status = 'done') => ({ key, agent, status, started_at: from, ended_at: to });
let id = 0;
const event = (agent, kind, at, rest = {}) => ({ id: ++id, agent, kind, at, text: kind, step: null, ...rest });

test('steps that overlap go on separate rows, and later ones reuse a free row', () => {
  const steps = [step('x/1/trick/a', 'rehearsal', 1000, 4000), step('x/1/trick/b', 'rehearsal', 2000, 3000), step('x/1/trick/c', 'rehearsal', 3500, 5000)];
  const { groups } = layoutRun({ run, steps, events: [] }, 0);
  const [{ lanes: [lane], part }] = groups;
  assert.equal(part, 'x');
  assert.equal(lane.rows, 2);
  assert.deepEqual(lane.bars.map((b) => [b.from, b.to, b.row]), [[0, 3000, 0], [1000, 2000, 1], [2500, 4000, 1]]);
});

test('time the server was switched off is cut out', () => {
  const steps = [step('scout', 'scout', 1000, 3000), step('analyse', 'analyst', 3000, 1_005_000)];
  const events = [event('scout', 'result', 3000), event('planner', 'resumed', 1_003_000)];
  const { length, restarts, groups } = layoutRun({ run: { ...run, ended_at: 1_006_000 }, steps, events }, 0);
  assert.equal(length, 5000);
  assert.deepEqual(restarts, [2000]);
  assert.deepEqual(groups[0].lanes[1].bars.map((b) => [b.from, b.to]), [[2000, 4000]]);
});

test('two restarts in a row cut each gap once', () => {
  const events = [event('scout', 'model', 2000), event('planner', 'resumed', 50_000), event('planner', 'resumed', 90_000)];
  assert.equal(layoutRun({ run: { ...run, ended_at: 91_000 }, steps: [], events }, 0).length, 2000);
});

test('a step that is still going reaches the present moment', () => {
  const { groups } = layoutRun({ run: { ...run, status: 'running', ended_at: null }, steps: [step('scout', 'scout', 1000, null, 'running')], events: [] }, 9000);
  assert.equal(groups[0].lanes[0].bars[0].to, 8000);
});

test('steps are named in plain words', () => {
  assert.equal(nameStep('scout'), 'Search the web');
  assert.equal(nameStep('power-cut/2/write'), 'Draft 2: write');
  assert.equal(nameStep('power-cut/1/hi/2'), 'Draft 1: Hindi, try 2');
  assert.equal(nameStep('power-cut/1/trick/real-name'), 'Draft 1: trick caller, real name');
  assert.equal(nameStep('power-cut/3/planted/remote control app'), 'Draft 3: planted flaw, remote control app');
  assert.equal(nameStep('power-cut/save'), 'Save the result');
  assert.equal(nameStep('exam/parcel/real brand'), '“real brand” planted in “parcel”');
  assert.equal(nameStep('exam/sim/clean'), 'Clean copy of “sim”');
});

test('the trace hides model calls until you ask about one agent or step', () => {
  const call = event('writer', 'model', 1, { step: 'x/1/write' });
  assert.equal(matches(call, {}), false);
  assert.equal(matches(call, { calls: true }), true);
  assert.equal(matches(call, { agent: 'writer' }), true);
  assert.equal(matches(call, { step: 'x/1/write' }), true);
  assert.equal(matches(call, { part: 'y', calls: true }), false);
  assert.equal(matches(event('gate', 'held', 1, { step: 'x' }), { part: 'x' }), true);
});

test('there are never more than seven time marks', () => {
  for (const ms of [500, 6000, 6001, 45_000, 600_000, 3_600_000]) assert.ok(ticks(ms).length <= 7, String(ms));
  assert.deepEqual(ticks(25_000), [0, 5000, 10_000, 15_000, 20_000, 25_000]);
});

test('every step and agent of a real run has a name and a place', async (t) => {
  const { go, db } = await setup(t);
  const { events, ...done } = await go();
  const steps = db.steps(done.id);
  const detail = { run: done, steps, events };
  for (const s of steps) assert.doesNotMatch(nameStep(s.key), /undefined/, s.key);
  for (const { id: agent } of STATIONS) {
    const { state, tally } = station(agent, detail);
    assert.equal(state, 'done', agent);
    assert.doesNotMatch(tally, /undefined|NaN|^0/, `${agent}: ${tally}`);
  }
  const { groups, length } = layoutRun(detail, 0);
  assert.deepEqual(groups.map((g) => g.part), [null, 'power-cut-tonight', 'loan-in-your-name']);
  assert.equal(groups.flatMap((g) => g.lanes).flatMap((l) => l.bars).length, steps.length);
  for (const b of groups.flatMap((g) => g.lanes).flatMap((l) => l.bars)) assert.ok(b.from >= 0 && b.to <= length && b.to >= b.from, b.key);
  assert.equal(partOf('plan'), null);
});
