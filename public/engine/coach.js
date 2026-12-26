// Picks the next drill for one person. It runs in the browser, because what
// works on someone is nobody else's business.

import { meanPull } from './engine.js';
import { TACTICS } from './tactics.js';

// The tactic that has worked best on this person, or null if none really has.
// Every tactic starts at exactly 0.5, so anything above that is evidence.
export function weakSpot(profile) {
  if (!profile) return null;
  const working = TACTICS.filter((t) => profile[t] && meanPull(profile[t]) > 0.5);
  return working.sort((x, y) => meanPull(profile[y]) - meanPull(profile[x]))[0] ?? null;
}

const newestFirst = (drills) => [...drills].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));

// `heard` lists drill ids, oldest first. Returns { drill, why, tactic }, where
// `why` is "weak" (aims at the weak spot), "new" (built lately) or "next".
export function chooseDrill({ drills, profile, heard = [] }) {
  const unheard = drills.filter((d) => !heard.includes(d.id));
  const others = drills.filter((d) => d.id !== heard.at(-1));
  const pool = newestFirst(unheard.length ? unheard : others.length ? others : drills);
  const weak = weakSpot(profile);
  const aimed = weak && pool.find((d) => d.lead.includes(weak));
  if (aimed) return { drill: aimed, why: 'weak', tactic: weak };
  const [drill] = pool;
  return { drill, why: drill.madeBy === 'factory' && !heard.includes(drill.id) ? 'new' : 'next', tactic: null };
}
