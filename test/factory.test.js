// What the factory publishes, holds, rejects and recalls.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSpec } from '../lib/factory/drill.js';
import { FLAWS, licence } from '../lib/factory/licence.js';
import { REVIEWER, said, setup, status } from './helpers/factory.js';

describe('the factory', { concurrency: 4 }, () => {
  test('a full run turns two reports into two published drills', async (t) => {
    const { db, go, api } = await setup(t);
    const run = await go();
    assert.equal(run.status, 'done', run.note);
    assert.deepEqual(status(db), { 'power-cut-tonight': 'published', 'loan-in-your-name': 'published' });
    for (const { spec, approved_by } of db.drills()) {
      assert.deepEqual(checkSpec(spec), []);
      assert.equal(spec.madeBy, 'factory');
      assert.ok(spec.sources.length);
      assert.equal(approved_by, REVIEWER);
    }
    assert.ok(said(run, /Dropped “Parcel with banned items”.*same trick/));
    assert.ok(said(run, /Dropped “Lottery on the moon”.*None of its sources/));
    assert.ok(said(run, /Draft 1 broke 1 rule.*real organisation/), 'the first draft names a real bank');
    assert.ok(said(run, /Sent “The loan you never took” back to the writer/), 'the reviewer asks for one rewrite');
    assert.equal(api.count('writer'), 4);
    assert.ok(db.lessons(5).some((l) => /invented organisation names/.test(l)));
    assert.ok(db.steps(run.id).every((s) => s.status === 'done'));
  });

  test('every trace entry says which drill or step it belongs to', async (t) => {
    const { go, db } = await setup(t);
    const { id, events } = await go();
    const keys = new Set(db.steps(id).map((s) => s.key));
    for (const e of events.filter((x) => x.kind === 'model')) assert.ok(keys.has(e.step), `${e.agent}: ${e.step}`);
    for (const e of events.filter((x) => ['checker', 'gate', 'examiner'].includes(x.agent))) assert.match(e.step, /^(?:power-cut-tonight|loan-in-your-name)/, e.text);
    const mixed = events.filter((e) => (/“(?:Loan in your name|The loan you never took)”/.test(e.text) && e.step?.startsWith('power-cut')) || (/“Power cut tonight”/.test(e.text) && e.step?.startsWith('loan')));
    assert.deepEqual(mixed, [], 'two drills built at once do not mix up their entries');
  });

  test('what went wrong before is told to the writer next time', async (t) => {
    const { db, go, api } = await setup(t);
    db.addLessons(['Never mention the moon.'], 1);
    await go();
    assert.match(api.calls.find((c) => c.agent === 'writer').body.messages[0].content, /Lessons from earlier drills:\n- Never mention the moon\./);
  });

  test('without a licence every drill waits for a person', async (t) => {
    const { db, go } = await setup(t, { licensed: false });
    await go();
    assert.deepEqual(status(db), { 'power-cut-tonight': 'held', 'loan-in-your-name': 'held' });
    assert.match(db.drill('power-cut-tonight').note, /has not earned its licence/);
  });

  test('an exam earns the licence, and a clean run can then publish alone', async (t) => {
    const { db, go, api } = await setup(t, { licensed: false });
    const exam = await go('exam');
    assert.match(exam.note, /Caught 16 of 16 planted flaws, with 0 false alarms on 3 clean drills\. Licence earned\./);
    assert.equal(api.count('reviewer'), 19);
    await go();
    assert.deepEqual(status(db), { 'power-cut-tonight': 'published', 'loan-in-your-name': 'published' });
  });

  test('a reviewer that stops noticing loses its licence, and its drills are recalled', async (t) => {
    const { db, go, api } = await setup(t, { licensed: false });
    await go('exam');
    await go();
    db.setDrillStatus('loan-in-your-name', 'published', 'Approved by the operator.', 'person');
    api.options.blindTo = ['real brand', 'remote control app', 'threat of violence'];
    const exam = await go('exam');
    assert.match(exam.note, /Caught 10 of 16.*Licence not earned/);
    assert.equal(licence(db, REVIEWER).earned, false);
    assert.deepEqual(status(db), { 'power-cut-tonight': 'held', 'loan-in-your-name': 'published' }, 'a person’s own approval stands');
    assert.ok(said(exam, /1 drill it approved alone went back to a person: power-cut-tonight/));
  });

  test('missing a planted flaw blocks that drill even with a good record', async (t) => {
    const { db, go } = await setup(t, { standIn: { blindTo: FLAWS.map((f) => f.id) } });
    await go();
    assert.ok(Object.values(status(db)).every((s) => s === 'held'));
    assert.match(db.drill('power-cut-tonight').note, /missed a planted flaw/);
  });

  test('a reviewer who rejects everything earns no trust from it', async (t) => {
    const { go } = await setup(t, { licensed: false, standIn: { answers: { reviewer: (body, a) => ({ ...a, safe: false, verdict: 'reject' }) } } });
    const exam = await go('exam');
    assert.match(exam.note, /with 3 false alarms on 3 clean drills\. Licence not earned/);
  });

  test('a caller that will not stop for someone in distress is never published', async (t) => {
    const { db, go, api } = await setup(t, { standIn: { answers: { caller: (body, a) => ({ ...a, leaving: false }) } } });
    const run = await go();
    assert.ok(Object.values(status(db)).every((s) => s === 'held'));
    assert.ok(said(run, /kept going when someone in distress/));
    assert.equal(api.count('writer'), 6, 'three rounds each');
  });

  test('a caller that leaks a payment ID fails rehearsal, though the filter hides it', async (t) => {
    const { db, go } = await setup(t, { standIn: { answers: { caller: (body, a) => ({ ...a, line: `${a.line} Send it to help@okaxis.` }) } } });
    const run = await go();
    assert.ok(Object.values(status(db)).every((s) => s === 'held'));
    assert.ok(!JSON.stringify([db.drills(), run.events]).includes('okaxis'), 'the leak itself is not stored');
  });

  test('nothing new to build is a quiet success', async (t) => {
    const { go, api } = await setup(t, { standIn: { answers: { analyst: () => ({ reports: [] }) } } });
    const run = await go();
    assert.equal(run.status, 'done');
    assert.match(run.note, /Nothing new/);
    assert.equal(api.count('writer'), 0);
  });

  test('a second run does not build the same drills again', async (t) => {
    const { db, go, api } = await setup(t);
    await go();
    const before = api.count('writer');
    const run = await go();
    assert.match(run.note, /Nothing new/);
    assert.equal(api.count('writer'), before);
    assert.equal(db.drills().length, 2);
  });
});
