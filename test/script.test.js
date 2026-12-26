import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, MAX_MOVES, REPLY_TYPES, startCall } from '../public/engine/engine.js';
import { guardCallerLine } from '../public/engine/redact.js';
import { buildReport, formatDuration, studyCsv, summariseStudy } from '../public/engine/report.js';
import { BUILT_IN, hookLine, LANGS, scriptedLine } from '../public/engine/script.js';

test('every scripted call has a clean line for every move in every language', () => {
  for (const lang of LANGS) for (const drill of BUILT_IN) for (const type of REPLY_TYPES) for (let seed = 1; seed <= 20; seed++) {
    let s = startCall({ seed, lead: drill.lead });
    const spoken = [hookLine(drill, lang)];
    while (s.move < MAX_MOVES - 1) {
      s = advance(s, type);
      const line = scriptedLine({ drill, lang, ...s, replyType: type, spoken });
      assert.ok(line && !/undefined|\{/.test(line), line);
      assert.equal(guardCallerLine(line), line, 'the safety filter should have nothing to remove');
      assert.notEqual(line, spoken.at(-1));
      spoken.push(line);
    }
  }
});

test('the caller never repeats a reaction in one call', () => {
  for (const lang of LANGS) for (const drill of BUILT_IN) for (const type of REPLY_TYPES) {
    let s = startCall({ seed: 7, lead: drill.lead });
    const spoken = [hookLine(drill, lang)];
    while (s.move < MAX_MOVES - 1) spoken.push(scriptedLine({ drill, lang, ...(s = advance(s, type)), replyType: type, spoken }));
    for (const reaction of drill.scripts[lang].reactions[type]) assert.ok(spoken.filter((line) => line.startsWith(reaction)).length <= 1, reaction);
  }
});

const session = (over = {}) => ({
  person: 'P1', scenario: 'parcel', lang: 'en', mode: 'scripted', startedAt: 1, heldSeconds: 95, outcome: 'hung_up',
  turns: [
    { role: 'caller', text: 'a', tactic: 'authority', stage: 'hook' },
    { role: 'you', text: 'b', type: 'wavering' },
    { role: 'caller', text: 'c', tactic: 'fear', stage: 'pressure' },
    { role: 'you', text: 'd', type: 'complied', hidden: ['otp'] },
    { role: 'caller', text: 'e', tactic: 'isolation', stage: 'pressure' },
  ], ...over,
});

test('the report counts missed exits, hidden details and the strongest tactic', () => {
  const r = buildReport(session());
  assert.equal(r.doorsMissed, 1);
  assert.equal(r.hidden, 1);
  assert.equal(r.strongest, 'fear');
  assert.equal(r.pull.isolation, null);
});

test('saying goodbye is an exit taken, not an exit missed', () => {
  const s = session();
  s.turns.push({ role: 'you', text: 'bye', type: 'resisting', leaving: true });
  assert.equal(buildReport(s).doorsMissed, 1);
});

test('hanging up on the hook gives an empty but valid report', () => {
  const r = buildReport(session({ turns: session().turns.slice(0, 1) }));
  assert.equal(r.doorsMissed, 0);
  assert.equal(r.strongest, null);
});

test('the study compares only people who finished two drills', () => {
  const s = summariseStudy([
    session({ heldSeconds: 100, startedAt: 1 }), session({ heldSeconds: 40, startedAt: 2 }), session({ heldSeconds: 5, startedAt: 3 }),
    session({ person: 'P2', heldSeconds: 999 }),
  ]);
  assert.deepEqual([s.people, s.pairs, s.first.held, s.second.held], [2, 1, 100, 40]);
  assert.equal(summariseStudy([]).first.held, null);
});

test('the CSV has one row per drill and no transcript', () => {
  const lines = studyCsv([session(), session({ startedAt: 2 })]).split('\n');
  assert.equal(lines.length, 3);
  assert.match(lines[2], /^P1,2,parcel,en,scripted,hung_up,95,3,1,1,fear$/);
});

test('durations read as minutes and seconds', () => {
  assert.deepEqual([0, 9.4, 95, 600].map(formatDuration), ['0:00', '0:09', '1:35', '10:00']);
});
