import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, demandMove, makeRng, meanPull, pickTactic, planBranches, REPLY_TYPES, sampleBeta, startCall, freshProfile, carryProfile } from '../public/engine/engine.js';
import { TACTICS } from '../public/engine/tactics.js';

test('the same seed and replies always give the same call', () => {
  const run = () => {
    let s = startCall({ seed: 42 });
    const path = [];
    for (const r of ['wavering', 'complied', 'questioning', 'resisting', 'complied']) {
      s = advance(s, r);
      path.push(`${s.stage}:${s.tactic}`);
    }
    return path;
  };
  assert.deepEqual(run(), run());
});

test('advance does not mutate the state it is given', () => {
  const s = startCall({ seed: 7 });
  const before = structuredClone(s);
  advance(s, 'complied');
  assert.deepEqual(s, before);
});

test('every planned branch matches advancing with that reply', () => {
  const s = advance(startCall({ seed: 9 }), 'wavering');
  const branches = planBranches(s);
  for (const type of REPLY_TYPES) assert.deepEqual(branches[type], advance(s, type));
});

test('beta samples stay in range and match the expected mean', () => {
  const rng = makeRng(3);
  const xs = Array.from({ length: 20000 }, () => sampleBeta(3, 1, rng));
  assert.ok(xs.every((x) => x > 0 && x < 1));
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  assert.ok(Math.abs(mean - 0.75) < 0.01, `mean was ${mean}`);
});

test('compliance raises a tactic and resistance lowers it', () => {
  const s = startCall({ seed: 1 });
  const base = meanPull(s.profile.authority);
  assert.ok(meanPull(advance(s, 'complied').profile.authority) > base);
  assert.ok(meanPull(advance(s, 'resisting').profile.authority) < base);
});

test('no tactic is used three times in a row', () => {
  const profile = freshProfile();
  profile.fear = { a: 60, b: 1 };
  const rng = makeRng(5);
  for (let i = 0; i < 200; i++) assert.notEqual(pickTactic(profile, ['fear', 'fear'], rng), 'fear');
});

test('money is demanded sooner from someone who complies', () => {
  assert.ok(demandMove([1, 1, 1]) < demandMove([0.3, 0.6]));
  assert.ok(demandMove([0.3, 0.6]) < demandMove([0, 0, 0]));
});

test('once money is demanded the call stays in the demand stage', () => {
  let s = startCall({ seed: 11 });
  for (let i = 0; i < 5; i++) s = advance(s, 'complied');
  assert.equal(s.stage, 'demand');
  for (let i = 0; i < 4; i++) {
    s = advance(s, 'resisting');
    assert.equal(s.stage, 'demand');
  }
});

test('the caller finds a weak spot and uses it more in the second drill', () => {
  for (const weak of TACTICS) {
    let first = 0, second = 0, total = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const play = (profile, s0) => {
        let s = startCall({ seed: s0, profile });
        for (let i = 0; i < 10; i++) s = advance(s, s.tactic === weak ? 'complied' : 'resisting');
        return s;
      };
      const a = play(undefined, seed * 101);
      const b = play(a.profile, seed * 577);
      const uses = (s) => s.used.slice(2).filter((t) => t === weak).length;
      first += uses(a); second += uses(b); total += a.used.length - 2;
    }
    const chance = total / TACTICS.length;
    assert.ok(first > chance * 1.3, `${weak}: first drill ${first} vs chance ${chance}`);
    assert.ok(second > first, `${weak}: second ${second} should beat first ${first}`);
  }
});

test('a carried profile keeps its direction but is less certain', () => {
  const p = freshProfile();
  p.shame = { a: 5, b: 1 };
  const c = carryProfile(p);
  assert.ok(c.shame.a > 1 && c.shame.a < 5);
  assert.deepEqual(carryProfile(undefined), freshProfile());
});

test('an unknown reply type is rejected', () => {
  assert.throws(() => advance(startCall({ seed: 1 }), 'nonsense'), /Unknown reply type/);
});

test('a drill leans on its lead tactics without changing the profile', () => {
  let lead = 0;
  for (let seed = 1; seed <= 400; seed++) {
    let s = startCall({ seed, lead: ['shame'] });
    s = advance(advance(s, 'questioning'), 'questioning');
    lead += s.tactic === 'shame';
    assert.deepEqual(s.profile.shame, freshProfile().shame);
  }
  assert.ok(lead > 400 / TACTICS.length * 1.3, `chosen ${lead} times in 400`);
});
