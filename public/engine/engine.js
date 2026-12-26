// Adaptive caller. Each pressure tactic is an arm of a Bernoulli bandit with a
// Beta posterior over "how much does this tactic work on this person". The
// caller picks its next tactic by Thompson sampling, so it probes early and
// then leans on whatever has been working.
//
// The engine is pure and seeded: the same seed and the same replies always give
// the same call, which is what makes it testable.

import { TACTICS } from './tactics.js';

export const REPLY_REWARD = { complied: 1, wavering: 0.6, questioning: 0.3, resisting: 0 };
export const REPLY_TYPES = Object.keys(REPLY_REWARD);
export const MAX_MOVES = 14;

// A call only has a handful of moves, so each reply counts as two observations.
const EVIDENCE_WEIGHT = 2;
// How much of the last drill's profile the caller remembers in the next one.
const CARRY_OVER = 0.8;
// Head start for the tactics a drill is built around. It shapes this call only
// and is never written into the person's profile.
const LEAD_BONUS = 1;

export function makeRng(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.seed = () => s;
  return next;
}

function sampleNormal(rng) {
  const u = 1 - rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

// Marsaglia-Tsang. Every shape used here is >= 1 because priors start at 1.
function sampleGamma(shape, rng) {
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = sampleNormal(rng);
    const v = (1 + c * x) ** 3;
    if (v <= 0) continue;
    if (Math.log(1 - rng()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}

export function sampleBeta(a, b, rng) {
  const x = sampleGamma(a, rng);
  return x / (x + sampleGamma(b, rng));
}

export function freshProfile() {
  return Object.fromEntries(TACTICS.map((t) => [t, { a: 1, b: 1 }]));
}

export function carryProfile(profile) {
  const out = {};
  for (const t of TACTICS) {
    const { a = 1, b = 1 } = profile?.[t] ?? {};
    out[t] = { a: 1 + (a - 1) * CARRY_OVER, b: 1 + (b - 1) * CARRY_OVER };
  }
  return out;
}

export const meanPull = ({ a, b }) => a / (a + b);

export function startCall({ seed, profile, lead = [] } = {}) {
  return {
    lead,
    seed: (seed ?? 1) >>> 0,
    profile: profile ? carryProfile(profile) : freshProfile(),
    move: 0,
    stage: 'hook',
    tactic: 'authority',
    used: ['authority'],
    rewards: [],
  };
}

function averagePull(rewards) {
  return rewards.length ? rewards.reduce((s, r) => s + r, 0) / rewards.length : 0.5;
}

// A caller who is getting compliance asks for money sooner. One who meets
// resistance spends longer softening the target first.
export function demandMove(rewards) {
  const pull = averagePull(rewards);
  if (pull >= 0.6) return 4;
  if (pull <= 0.25) return 7;
  return 5;
}

function stageFor(move, rewards, current) {
  if (current === 'demand') return 'demand';
  if (move <= 1) return 'officer';
  return move >= demandMove(rewards) ? 'demand' : 'pressure';
}

export function pickTactic(profile, used, rng, lead = []) {
  const [last, previous] = [used.at(-1), used.at(-2)];
  let best = null;
  let bestDraw = -1;
  for (const t of TACTICS) {
    const draw = sampleBeta(profile[t].a + (lead.includes(t) ? LEAD_BONUS : 0), profile[t].b, rng);
    // Three of the same in a row stops sounding like a person.
    if (t === last && t === previous) continue;
    if (draw > bestDraw) [best, bestDraw] = [t, draw];
  }
  return best;
}

// Returns the state after a reply of the given type. Does not mutate `state`.
export function advance(state, replyType) {
  const reward = REPLY_REWARD[replyType];
  if (reward === undefined) throw new Error(`Unknown reply type: ${replyType}`);

  const profile = structuredClone(state.profile);
  profile[state.tactic].a += EVIDENCE_WEIGHT * reward;
  profile[state.tactic].b += EVIDENCE_WEIGHT * (1 - reward);

  const rewards = [...state.rewards, reward];
  const move = state.move + 1;
  const stage = stageFor(move, rewards, state.stage);
  const rng = makeRng(state.seed);
  const tactic = stage === 'officer' ? 'authority' : pickTactic(profile, state.used, rng, state.lead);

  return { lead: state.lead, seed: rng.seed(), profile, move, stage, tactic, used: [...state.used, tactic], rewards };
}

// Works out the next move for every possible reply before the reply has been
// judged. The model can then judge the reply and speak the matching next line
// in a single request, which halves the wait on a live call.
export function planBranches(state) {
  return Object.fromEntries(REPLY_TYPES.map((type) => [type, advance(state, type)]));
}

export const isFinalMove = (state) => state.move >= MAX_MOVES - 1;
