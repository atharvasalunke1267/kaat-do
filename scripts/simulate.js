// How quickly does the caller find a weak spot? Runs simulated people who give
// in to exactly one tactic and resist the rest. These are simulations of the
// engine, not results from real users.
import { advance, startCall } from '../public/engine/engine.js';
import { TACTICS } from '../public/engine/tactics.js';

const RUNS = 5000;
const MOVES = 10;
const share = { first: 0, second: 0 };

for (let i = 0; i < RUNS; i++) {
  const weak = TACTICS[i % TACTICS.length];
  let profile;
  for (const drill of ['first', 'second']) {
    let s = startCall({ seed: (i + 1) * (drill === 'first' ? 7919 : 104729), profile });
    for (let m = 0; m < MOVES; m++) s = advance(s, s.tactic === weak ? 'complied' : 'resisting');
    const free = s.used.slice(2); // the first two moves are fixed
    share[drill] += free.filter((t) => t === weak).length / free.length;
    profile = s.profile;
  }
}

const pct = (x) => `${((100 * x) / RUNS).toFixed(1)}%`;
console.log(`Simulated people: ${RUNS}, ${MOVES} replies per drill`);
console.log(`Moves aimed at the weak spot by chance: ${(100 / TACTICS.length).toFixed(1)}%`);
console.log(`First drill:  ${pct(share.first)}`);
console.log(`Second drill: ${pct(share.second)}`);
