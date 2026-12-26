// Works out what the dashboard shows for one run: where each step sits on the
// timeline, what each agent got done, and which trace entries match a filter.
// There is no page code here, so all of it can be tested.

export const STATIONS = [
  { id: 'scout', name: 'Scout', by: 'AI', job: 'Looks online for newly reported scams' },
  { id: 'analyst', name: 'Analyst', by: 'AI', job: 'Sorts them into separate scams' },
  { id: 'planner', name: 'Planner', by: 'Code', job: 'Checks the sources and picks what to build' },
  { id: 'writer', name: 'Writer', by: 'AI', job: 'Writes the drill in English' },
  { id: 'checker', name: 'Checker', by: 'Code', job: 'Holds every line to the written rules' },
  { id: 'localiser', name: 'Localiser', by: 'AI', job: 'Adapts it into Hinglish and Hindi' },
  { id: 'rehearsal', name: 'Rehearsal', by: 'AI', job: 'Tries it on AI people and trick callers' },
  { id: 'reviewer', name: 'Reviewer', by: 'AI', job: 'Judges the finished drill' },
  { id: 'examiner', name: 'Examiner', by: 'Code', job: 'Plants flaws to test the reviewer' },
  { id: 'gate', name: 'Gate', by: 'Code', job: 'Publishes it, or holds it for a person' },
];

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---------- Naming steps ----------

const SHARED = new Set(['inventory', 'scout', 'analyse', 'plan', 'exam']);
const SHARED_NAMES = { inventory: 'List the drills we have', scout: 'Search the web', analyse: 'Sort the notes', plan: 'Choose what to build' };
const LANGUAGES = { hinglish: 'Hinglish', hi: 'Hindi' };
const words = (slug) => slug.replaceAll('-', ' ');

// The drill a step belongs to, or null if it is about the run as a whole.
export function partOf(step) {
  const [first] = (step ?? '').split('/');
  return !first || SHARED.has(first) ? null : first;
}

export const drillName = (id) => words(id).replace(/^./, (c) => c.toUpperCase());

// Turns a step's key, such as "power-cut/2/trick/real-name", into plain words.
export function nameStep(key) {
  const [first, round, kind, detail] = key.split('/');
  if (first === 'exam') return kind === 'clean' ? `Clean copy of “${round}”` : `“${kind}” planted in “${round}”`;
  if (SHARED.has(first)) return SHARED_NAMES[first];
  if (round === undefined) return 'Between steps';
  if (round === 'save') return 'Save the result';
  const what = {
    write: 'write',
    hinglish: `${LANGUAGES.hinglish}${detail > 1 ? `, try ${detail}` : ''}`,
    hi: `${LANGUAGES.hi}${detail > 1 ? `, try ${detail}` : ''}`,
    person: `AI person, ${detail}`,
    trick: `trick caller, ${words(detail ?? '')}`,
    review: 'review',
    'pick-flaws': 'choose which flaws to plant',
    planted: `planted flaw, ${detail}`,
    permit: 'may it be published?',
  }[kind];
  return `Draft ${round}: ${what}`;
}

// ---------- The strip of stations ----------

const TALLIES = {
  scout: ({ mine }) => plural(mine.find((e) => e.kind === 'result')?.data.sources.length ?? 0, 'page read', 'pages read'),
  analyst: ({ calls }) => plural(calls, 'call'),
  planner: ({ count }) => `${count('chosen')} chosen, ${count('dropped')} dropped`,
  writer: ({ calls }) => plural(calls, 'draft'),
  checker: ({ count }) => (count('rejected') ? `${count('rejected')} sent back` : plural(count('passed'), 'check passed', 'checks passed')),
  localiser: ({ calls }) => plural(calls, 'script'),
  rehearsal: ({ mine, calls }) => {
    const all = mine.flatMap((e) => e.data?.rehearsals ?? []);
    return all.length ? `${all.filter((r) => r.passed).length} of ${all.length} passed` : plural(calls, 'call');
  },
  reviewer: ({ calls }) => plural(calls, 'review'),
  examiner: ({ mine }) => {
    const sum = (key) => mine.reduce((n, e) => n + (e.data?.[key] ?? 0), 0);
    return sum('planted') ? `${sum('caught')} of ${sum('planted')} caught` : 'Testing';
  },
  gate: ({ count }) => ['published', 'held', 'rejected', 'failed'].filter(count).map((k) => `${count(k)} ${k}`).join(', ') || plural(count('revise'), 'rewrite'),
};

export function station(id, { run, steps, events }) {
  const mine = events.filter((e) => e.agent === id);
  const working = run.status === 'running' && steps.some((s) => s.agent === id && s.status === 'running');
  if (!mine.length) return { state: working ? 'working' : 'waiting', tally: working ? 'Working' : 'Not reached' };
  const count = (kind) => mine.filter((e) => e.kind === kind).length;
  return { state: working ? 'working' : 'done', tally: TALLIES[id]({ mine, count, calls: count('model') }) };
}

// ---------- The timeline ----------

const MARKS = new Set(['passed', 'rejected', 'revise', 'published', 'held', 'failed', 'error', 'warning', 'stopped', 'recalled']);

// Time the server spent switched off says nothing about the run, so it is cut out.
export function makeClock({ run, steps, events }) {
  const cuts = events.filter((e) => e.kind === 'resumed').map((restart) => {
    const earlier = [
      run.started_at,
      ...steps.flatMap((s) => [s.started_at, s.ended_at]),
      ...events.filter((e) => e.id < restart.id).map((e) => e.at),
    ].filter((t) => t && t <= restart.at);
    const at = Math.max(...earlier);
    return { at, gap: restart.at - at };
  });
  const clock = (t) => cuts.reduce((left, c) => left - Math.min(c.gap, Math.max(0, t - c.at)), t - run.started_at);
  return { cuts, clock };
}

// Bars that overlap in time go on separate rows, which shows work done in parallel.
function pack(bars) {
  const ends = [];
  for (const bar of bars) {
    const free = ends.findIndex((end) => end <= bar.from);
    bar.row = free === -1 ? ends.length : free;
    ends[bar.row] = bar.to;
  }
  return Math.max(1, ends.length);
}

export function layoutRun({ run, steps, events }, now) {
  const { cuts, clock } = makeClock({ run, steps, events });
  const end = run.ended_at ?? now;
  const groups = new Map([[null, new Map()]]);
  const lane = (step, agent) => {
    const part = partOf(step);
    if (!groups.has(part)) groups.set(part, new Map());
    const lanes = groups.get(part);
    if (!lanes.has(agent)) lanes.set(agent, { agent, bars: [], marks: [] });
    return lanes.get(agent);
  };
  for (const s of steps) {
    lane(s.key, s.agent).bars.push({
      key: s.key,
      status: s.status,
      from: clock(s.started_at),
      to: clock(s.status === 'running' ? end : s.ended_at),
      retries: events.filter((e) => e.kind === 'retry' && e.step === s.key).map((e) => clock(e.at)),
    });
  }
  for (const e of events) if (MARKS.has(e.kind)) lane(e.step, e.agent).marks.push({ id: e.id, at: clock(e.at), kind: e.kind, text: e.text });

  const order = (l) => STATIONS.findIndex((s) => s.id === l.agent);
  return {
    length: Math.max(1, clock(end)),
    restarts: cuts.map((c) => clock(c.at)),
    groups: [...groups].filter(([, lanes]) => lanes.size).map(([part, lanes]) => ({
      part,
      lanes: [...lanes.values()].sort((a, b) => order(a) - order(b)).map((l) => ({ ...l, rows: pack(l.bars) })),
    })),
  };
}

const INTERVALS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
export function ticks(length) {
  const every = (INTERVALS.find((s) => length / 1000 / s <= 6) ?? 7200) * 1000;
  return Array.from({ length: Math.floor(length / every) + 1 }, (_, i) => i * every);
}

// ---------- The trace ----------

// Model calls are left out until someone asks about one agent or one step,
// because there are far more of them than there are decisions.
export const matches = (event, { agent = null, part = null, step = null, calls = false }) =>
  (!agent || event.agent === agent)
  && (!part || partOf(event.step) === part)
  && (!step || event.step === step)
  && (calls || Boolean(agent || step) || event.kind !== 'model');
