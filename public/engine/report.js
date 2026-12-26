// Turns a finished call into the numbers and timeline shown on the X-ray.

import { REPLY_REWARD } from './engine.js';
import { TACTICS } from './tactics.js';

export const OUTCOMES = ['hung_up', 'caught', 'outlasted'];

export function buildReport(session) {
  const moves = [];
  for (const turn of session.turns) {
    if (turn.role === 'caller') {
      moves.push({ ...turn, reply: null });
    } else if (moves.length) {
      moves.at(-1).reply = turn;
    }
  }

  const byTactic = Object.fromEntries(TACTICS.map((t) => [t, { uses: 0, total: 0 }]));
  let doorsMissed = 0;
  let hidden = 0;
  moves.forEach((m, i) => {
    // The first line is an ordinary-sounding hook, so staying on is not a miss.
    m.isDoor = i > 0;
    m.missed = m.isDoor && Boolean(m.reply) && !m.reply.leaving;
    if (m.missed) doorsMissed += 1;
    if (m.reply && !m.reply.leaving) {
      byTactic[m.tactic].uses += 1;
      byTactic[m.tactic].total += REPLY_REWARD[m.reply.type];
    }
    hidden += m.reply?.hidden?.length ?? 0;
  });

  const pull = {};
  for (const t of TACTICS) {
    pull[t] = byTactic[t].uses ? byTactic[t].total / byTactic[t].uses : null;
  }
  // Ties go to the tactic with more evidence behind it.
  const strongest = TACTICS.filter((t) => pull[t] !== null && pull[t] > 0).sort(
    (x, y) => pull[y] - pull[x] || byTactic[y].uses - byTactic[x].uses,
  )[0] ?? null;

  return {
    moves,
    pull,
    uses: Object.fromEntries(TACTICS.map((t) => [t, byTactic[t].uses])),
    strongest,
    doorsMissed,
    hidden,
    heldSeconds: session.heldSeconds,
    outcome: session.outcome,
  };
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

// First drill against second drill, using only people who finished both.
export function summariseStudy(sessions) {
  const people = new Map();
  for (const s of sessions) {
    if (!people.has(s.person)) people.set(s.person, []);
    people.get(s.person).push(s);
  }
  const pairs = [...people.values()]
    .map((list) => [...list].sort((a, b) => a.startedAt - b.startedAt))
    .filter((list) => list.length >= 2)
    .map(([first, second]) => [first, second]);

  const side = (i) => ({
    held: mean(pairs.map((p) => p[i].heldSeconds)),
    doors: mean(pairs.map((p) => buildReport(p[i]).doorsMissed)),
    caught: pairs.filter((p) => p[i].outcome === 'caught').length,
  });
  return { people: people.size, pairs: pairs.length, first: side(0), second: side(1) };
}

export function studyCsv(sessions) {
  const counts = new Map();
  const rows = [...sessions]
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((s) => {
      const drill = (counts.get(s.person) ?? 0) + 1;
      counts.set(s.person, drill);
      const r = buildReport(s);
      return [s.person, drill, s.scenario, s.lang, s.mode, s.outcome, Math.round(s.heldSeconds), r.moves.length, r.doorsMissed, r.hidden, r.strongest ?? ''];
    });
  const header = ['person', 'drill', 'scenario', 'language', 'mode', 'outcome', 'seconds_held', 'caller_moves', 'exits_missed', 'details_hidden', 'strongest_tactic'];
  return [header, ...rows].map((r) => r.join(',')).join('\n');
}
