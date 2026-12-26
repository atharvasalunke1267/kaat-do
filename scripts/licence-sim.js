// npm run licence: what does the reviewer's licence buy?
//
// Simulates many factories, each with a reviewer of a different true skill, and
// counts flawed drills that go out with no person looking. "Without" publishes
// whatever the reviewer approves, which is how an AI check is normally used.
// This is a simulation of the policy in lib/licence.js, not a
// measurement of any real model.

import { wilsonLower, REQUIRED } from '../lib/licence.js';
import { makeRng } from '../public/engine/engine.js';

const FACTORIES = 2000;
const DRILLS = 100;
const FLAWED = 0.2; // share of drills with a flaw that the written rules cannot see
const FALSE_ALARM = 0.05;
const WINDOW = 40;
const EXAM = 16;

function factory(skill, rng) {
  const chance = (p) => rng() < p;
  let tests = Array.from({ length: EXAM }, () => chance(skill));
  const licensed = () => wilsonLower(tests.filter(Boolean).length, tests.length) >= REQUIRED;
  const out = { without: 0, withIt: 0, person: 0 };
  let alone = 0; // flawed drills published alone and not recalled
  for (let i = 0; i < DRILLS; i++) {
    const flawed = chance(FLAWED);
    const approved = flawed ? !chance(skill) : !chance(FALSE_ALARM);
    if (!approved) continue;
    if (flawed) out.without += 1;
    const planted = [chance(skill), chance(skill)];
    tests = [...tests, ...planted].slice(-WINDOW);
    if (!licensed()) alone = 0; // recalled for a person to check
    if (licensed() && planted.every(Boolean)) alone += flawed ? 1 : 0;
    else out.person += 1;
  }
  out.withIt = alone;
  return out;
}

console.log(`Simulation: ${FACTORIES} factories for each row, ${DRILLS} drills each, ${FLAWED * 100}% of them flawed.\n`);
console.log('| Flaws the reviewer really catches | Flawed drills out, no licence | Flawed drills out, with the licence | Drills a person had to check |');
console.log('|---|---|---|---|');
for (const skill of [0.99, 0.95, 0.9, 0.8, 0.6, 0.4]) {
  const rng = makeRng(Math.round(skill * 1000));
  const total = { without: 0, withIt: 0, person: 0 };
  for (let i = 0; i < FACTORIES; i++) {
    const r = factory(skill, rng);
    for (const k of Object.keys(total)) total[k] += r[k] / FACTORIES;
  }
  console.log(`| ${Math.round(skill * 100)}% | ${total.without.toFixed(1)} | ${total.withIt.toFixed(1)} | ${total.person.toFixed(0)} |`);
}
