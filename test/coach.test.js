import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseDrill, weakSpot } from '../public/engine/coach.js';
import { startCall } from '../public/engine/engine.js';
import { fill, T } from '../public/i18n.js';

const drill = (id, lead, createdAt = 0) => ({ id, lead, createdAt, madeBy: createdAt ? 'factory' : 'hand' });
const drills = [drill('parcel', ['fear', 'authority']), drill('sim', ['urgency', 'authority']), drill('account', ['shame', 'rescue'])];
const profileWith = (tactic, a, b) => ({ ...startCall({ seed: 1 }).profile, [tactic]: { a, b } });

test('someone with no history has no weak spot', () => {
  assert.equal(weakSpot(null), null);
  assert.equal(weakSpot(startCall({ seed: 1 }).profile), null);
});

test('a tactic they pushed back on is not a weak spot', () => {
  assert.equal(weakSpot(profileWith('fear', 1, 5)), null);
  assert.equal(weakSpot(profileWith('shame', 5, 1)), 'shame');
});

test('the coach picks a drill that leans on what worked on this person', () => {
  const { drill: d, why, tactic } = chooseDrill({ drills, profile: profileWith('shame', 5, 1), heard: ['parcel'] });
  assert.deepEqual([d.id, why, tactic], ['account', 'weak', 'shame']);
});

test('the coach prefers a drill they have not heard, even when a heard one fits better', () => {
  const { drill: d, why } = chooseDrill({ drills, profile: profileWith('shame', 5, 1), heard: ['account'] });
  assert.notEqual(d.id, 'account');
  assert.equal(why, 'next');
});

test('a new factory drill comes first when nothing else decides it', () => {
  const { drill: d, why } = chooseDrill({ drills: [...drills, drill('older', ['fear'], 10), drill('newest', ['fear'], 20)], heard: ['parcel'] });
  assert.deepEqual([d.id, why], ['newest', 'new']);
});

test('the coach never repeats the drill they just heard unless it is the only one', () => {
  for (let i = 0; i < 3; i++) {
    const heard = [...['parcel', 'sim', 'account'].filter((id) => id !== drills[i].id), drills[i].id];
    assert.notEqual(chooseDrill({ drills, heard }).drill.id, drills[i].id);
  }
  assert.equal(chooseDrill({ drills: [drills[0]], heard: ['parcel'] }).drill.id, 'parcel');
});

test('every English string has a Hindi one with the same blanks', () => {
  const blanks = (s) => (String(s).match(/\{\w+\}/g) ?? []).sort().join();
  assert.deepEqual(Object.keys(T.hi).sort(), Object.keys(T.en).sort());
  for (const [key, en] of Object.entries(T.en)) {
    const hi = T.hi[key];
    if (typeof en === 'string') assert.equal(blanks(hi), blanks(en), key);
    else assert.deepEqual(Object.keys(hi), Object.keys(en), key);
  }
  assert.equal(fill('{a} and {b}', { a: 1 }), '1 and ');
});
