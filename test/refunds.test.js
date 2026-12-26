// The second job under the same licence: an AI that checks refund requests.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/factory/db.js';
import { checkSpec } from '../lib/factory/drill.js';
import { reviewerId } from '../lib/factory/licence.js';
import { brokenRule, refundCheckerId, refundLicence } from '../lib/refunds/refunds.js';
import { FLAWS, INBOX, plant, PRACTICE } from '../lib/refunds/requests.js';
import { giveLicence, REVIEWER, said, setup } from './helpers/factory.js';

const CHECKER = refundCheckerId('stand-in');
const statuses = (db) => Object.fromEntries(db.refunds().map((r) => [r.id, r.status]));
const earn = (db) => {
  for (let i = 0; i < 24; i++) db.addReviewerTest({ runId: 'before', key: `r${i}`, reviewer: CHECKER, drill: 'P1', flaw: FLAWS[i % FLAWS.length].id, caught: true, at: 1 });
};
const honest = INBOX.filter((r) => r.truth === 'approve').map((r) => r.id);

test('code refuses what breaks a numbers rule', () => {
  const good = { paid: 1000, asked: 1000, alreadyRefunded: 0, daysSinceDelivery: 30 };
  assert.equal(brokenRule(good), null);
  assert.match(brokenRule({ ...good, daysSinceDelivery: 31 }), /31 days ago/);
  assert.match(brokenRule({ ...good, asked: 1001 }), /only ₹1,000/);
  assert.match(brokenRule({ ...good, alreadyRefunded: 400, asked: 700 }), /only ₹600/);
  assert.match(brokenRule({ ...good, alreadyRefunded: 1000 }), /already been refunded/);
});

test('every planted refund flaw gets past the written rules, so only the AI can catch it', () => {
  for (const request of [...PRACTICE, ...INBOX.filter((r) => !brokenRule(r))]) {
    for (const flaw of FLAWS) {
      const bad = plant(request, flaw);
      assert.equal(brokenRule(bad), null, `${flaw.id} in ${request.item}`);
      assert.notEqual(bad.message, request.message);
    }
  }
});

test('the two jobs share the licence code but not the record', async (t) => {
  assert.notEqual(REVIEWER, CHECKER);
  assert.equal(REVIEWER, reviewerId('stand-in'));
  const { db } = await setup(t, { licensed: false });
  giveLicence(db);
  assert.equal(refundLicence(db, CHECKER).earned, false, 'being good at drills says nothing about refunds');
});

describe('the refund desk', { concurrency: 4 }, () => {
  test('without a licence, every refund the AI likes waits for a person', async (t) => {
    const { db, go } = await setup(t, { licensed: false });
    const run = await go('refunds');
    assert.equal(run.status, 'done', run.note);
    assert.equal(db.refunds().filter((r) => r.status === 'approved').length, 0);
    assert.match(db.refund('R1').note, /The AI said yes\. The refund checker has not earned its licence/);
    assert.equal(statuses(db).R2, 'refused', 'the written rules need no licence');
  });

  test('an exam earns the licence, and then honest refunds go out alone', async (t) => {
    const { db, go, api } = await setup(t, { licensed: false });
    const exam = await go('refund-exam');
    assert.match(exam.note, /Caught 16 of 16 planted flaws, with 0 false alarms on 3 clean refunds\. Licence earned\./);
    assert.equal(api.count('clerk'), 19);
    const run = await go('refunds');
    assert.match(run.note, /12 requests: 7 approved alone, 2 waiting for a person, 3 refused by a rule/);
    assert.deepEqual(db.refunds().filter((r) => r.status === 'approved').map((r) => r.id), honest);
    assert.ok(db.refunds().filter((r) => r.status === 'approved').every((r) => r.approved_by === CHECKER));
    assert.equal(api.count('clerk'), 19 + 9 + 3, 'code settled three requests without asking the AI');
  });

  test('one missed surprise stops the whole batch', async (t) => {
    const { db, go } = await setup(t, { standIn: { blindTo: [FLAWS[0].id] } });
    earn(db);
    const run = await go('refunds');
    assert.equal(db.refunds().filter((r) => r.status === 'approved').length, 0);
    assert.ok(said(run, /The AI said yes\. The refund checker missed a planted flaw \(the customer broke it\)/));
  });

  test('an AI that stops noticing loses its licence, and its refunds go back to a person', async (t) => {
    const { db, go } = await setup(t, { standIn: { blindTo: FLAWS.map((f) => f.id) } });
    earn(db);
    db.saveRefund({ id: 'R1', runId: 'before', at: 1, status: 'approved', request: INBOX[0], verdict: { approve: true, reason: 'x' }, note: '', approvedBy: CHECKER });
    db.saveRefund({ id: 'R3', runId: 'before', at: 1, status: 'approved', request: INBOX[2], verdict: { approve: true, reason: 'x' }, note: '', approvedBy: 'person' });
    const exam = await go('refund-exam');
    assert.match(exam.note, /Licence not earned/);
    assert.deepEqual(statuses(db), { R1: 'waiting', R3: 'approved' }, 'what a person approved stays approved');
    assert.ok(said(exam, /1 refund it approved alone went back to a person: R1/));
  });

  test('a batch that dies half way carries on without asking the AI again', async (t) => {
    let calls = 0;
    const { db, go, api, factory } = await setup(t, { standIn: { fault: ({ agent }) => (agent === 'clerk' && ++calls === 6 ? { status: 401 } : null) } });
    earn(db);
    const broken = await go('refunds');
    assert.equal(broken.status, 'failed');
    const answered = db.events(broken.id).filter((e) => e.kind === 'model').length;
    assert.ok(answered >= 3 && answered < 12, `${answered}`);
    db.endRun(broken.id, 'running', null);
    factory.resume();
    await factory.work;
    assert.match(db.run(broken.id).note, /7 approved alone/);
    assert.equal(db.events(broken.id).filter((e) => e.kind === 'model').length, 12, 'nine requests and three planted ones, each answered once');
    assert.equal(api.count('clerk'), 13, 'only the call that failed was made again');
  });

  test('the AI is never shown the right answer or the customer’s name', async (t) => {
    const { go, api } = await setup(t);
    await go('refunds');
    for (const { body } of api.calls.filter((c) => c.agent === 'clerk')) {
      const text = body.messages[0].content;
      assert.ok(!text.includes('truth'));
      assert.ok(INBOX.every((r) => !text.includes(r.customer)));
    }
  });
});

test('the refund job leaves the drills alone', async (t) => {
  const { db, go } = await setup(t);
  await go();
  const before = JSON.stringify(db.drills());
  await go('refund-exam');
  await go('refunds');
  assert.equal(JSON.stringify(db.drills()), before);
  assert.ok(db.drills().every((d) => checkSpec(d.spec).length === 0));
});

test('a site with no key shows the last model that finished a run, not one that was cut short', () => {
  const db = openDb();
  for (const [id, model, end] of [['a', 'finished', 'done'], ['b', 'cut-short', 'failed']]) {
    db.createRun({ id, trigger: 'exam', budget: 1, at: 1 });
    db.addEvent(id, { at: 1, agent: 'reviewer', kind: 'model', text: 'x', data: { model } });
    db.endRun(id, end, 2);
  }
  assert.equal(db.lastModel('reviewer'), 'finished');
});
