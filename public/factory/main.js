// The factory dashboard. Anyone can look. With the operator's key, or on the
// same computer when no key is set, it can also start runs and judge drills.
// It is in English only, because it is for the people who run the service.

import { h } from '../dom.js';
import { formatDuration } from '../engine/report.js';
import { layoutRun, makeClock } from './layout.js';
import { drillsPanel, licencePanel, numbersPanel } from './panels.js';
import { filterText, shown, strip, timeline, traceRow } from './run.js';
import { api, makeDraw, signIn } from './shared.js';

const ALL = { agent: null, part: null, step: null };

let overview = null;
let detail = null; // { run, steps, events }
let chosen = location.hash.match(/^#run=([\w-]+)$/)?.[1] ?? null; // null follows the newest run
let filter = { ...ALL, calls: false };

const call = (path, body) => api(`/api/factory${path}`, body);

// ---------- The page ----------

const note = h('p', { class: 'note', role: 'status' });
const controls = h('div', { class: 'controls' });
const banner = h('p', { class: 'banner', hidden: true });
const runHead = h('div', { class: 'run-head' });
const stations = h('div', {});
const chart = h('div', { class: 'timeline' });
const readout = h('p', { class: 'readout meta', 'aria-hidden': 'true' }, 'Point at a bar to see what it is. Choose a bar or a drill’s name to read its trace.');
const traceHead = h('div', { class: 'trace-head' });
const trace = h('ol', { class: 'trace', tabIndex: 0, 'aria-label': 'Trace of this run' });
const licence = h('div', {});
const drills = h('div', {});
const numbers = h('div', {});
const runBody = h('div', { class: 'run-body', hidden: true },
  stations,
  h('div', { class: 'split' },
    h('section', {}, h('h3', {}, 'Timeline'), chart, readout),
    h('section', {}, traceHead, trace)));

document.getElementById('factory').append(
  h('section', { class: 'top' },
    h('div', {},
      h('h1', {}, 'Drill factory'),
      h('p', { class: 'lead' }, 'AI agents read new scam warnings, write a practice call, and try to break it. Code decides what goes live.')),
    controls),
  banner,
  h('section', { class: 'run' }, runHead, runBody),
  h('section', {}, h('h2', {}, 'Can the AI reviewer be trusted?'), licence),
  h('section', {}, h('h2', {}, 'Drills it has made'), drills),
  h('section', {}, h('h2', {}, 'Running costs and what it has learned'), numbers));

const draw = makeDraw();

// ---------- Controls ----------

const act = async (work, done) => {
  try {
    await work();
    note.textContent = done;
    await refreshNow();
  } catch (error) {
    note.textContent = error.message;
  }
};
function start(exam) {
  act(async () => {
    chosen = (await call('/runs', { exam })).id;
    history.replaceState(null, '', `#run=${chosen}`);
    filter = { ...ALL, calls: filter.calls };
  }, '');
}
const judge = (id, action) => act(() => call(`/drills/${id}`, { action }), action === 'publish' ? 'Published. People can practise it now.' : 'Withdrawn.');

const tryKey = async () => {
  await refreshNow();
  note.textContent = overview.operator ? 'Welcome. You can start runs and judge drills.' : 'That key was not accepted.';
  return overview.operator;
};

function drawControls() {
  const { operator, ai, running } = overview;
  draw(controls, [operator, ai, running], () => {
    if (!operator) return [h('p', {}, 'Everything here is open to read. Starting a run needs the operator’s key.'), signIn(tryKey), note];
    if (!ai) return [h('p', {}, 'No AI key is connected, so the factory is off. Run “npm run demo” to see it work with canned answers.'), note];
    return [
      h('div', { class: 'row' }, running
        ? h('button', { class: 'secondary', type: 'button', 'data-key': 'stop', onclick: () => act(() => call(`/runs/${running}/stop`, {}), 'Stopping after the calls in progress.') }, 'Stop the run')
        : [
          h('button', { class: 'primary', type: 'button', 'data-key': 'start', onclick: () => start(false) }, 'Start a run'),
          h('button', { class: 'secondary', type: 'button', 'data-key': 'exam', onclick: () => start(true) }, 'Test the reviewer'),
        ]),
      note,
    ];
  });
}

// ---------- The run ----------

const STATUS = { running: 'Running', done: 'Finished', partial: 'Finished, with something given up', failed: 'Failed', stopped: 'Stopped' };
const TRIGGER = { operator: 'Run started by hand', schedule: 'Scheduled run', exam: 'Reviewer exam' };
const day = (at) => new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function drawRunHead() {
  const { run, events } = detail;
  const count = (kind) => events.filter((e) => e.kind === kind).length;
  const facts = [
    ['Time', formatDuration(layoutRun(detail, Date.now()).length / 1000)],
    ['AI calls', count('model')],
    ['Retries', count('retry')],
    ['Restarts', run.resumes],
    ['Cost', `$${run.cost.toFixed(2)} of $${run.budget.toFixed(2)}`],
  ];
  const runs = overview.runs.some((r) => r.id === run.id) ? overview.runs : [run, ...overview.runs];
  draw(runHead, [run, facts, runs], () => [
    h('div', {},
      h('h2', {}, `${STATUS[run.status]}${run.note ? `: ${run.note}` : ''}`),
      h('label', { class: 'pick' }, 'Run ', h('select', {
        'data-key': 'runs',
        onchange: (e) => {
          chosen = e.target.value;
          filter = { ...ALL, calls: filter.calls };
          history.replaceState(null, '', `#run=${chosen}`);
          refresh();
        },
      }, runs.map((r) => h('option', { value: r.id, selected: r.id === run.id }, `${day(r.started_at)}: ${TRIGGER[r.trigger]}, ${STATUS[r.status].toLowerCase()}`))))),
    h('dl', { class: 'facts' }, facts.map(([term, value]) => h('div', {}, h('dt', {}, term), h('dd', {}, value)))),
  ]);
}

const choose = (change) => {
  filter = { ...ALL, calls: filter.calls, ...change };
  drawRun();
};

let traced = ''; // which run and filter the trace on screen belongs to
let lastRow = 0;
function drawTrace() {
  const rows = shown(detail, filter);
  draw(traceHead, [filter, detail.run.id], () => [
    h('h3', {}, 'Trace'),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-key': 'calls', checked: filter.calls, onchange: (e) => choose({ ...filter, calls: e.target.checked }) }), 'Show every AI call'),
    filterText(filter) && h('p', {}, filterText(filter), ' ', h('button', { class: 'link', type: 'button', 'data-key': 'clear', onclick: () => choose({}) }, 'Show everything')),
  ]);
  const now = JSON.stringify([detail.run.id, filter]);
  const atEnd = trace.scrollHeight - trace.scrollTop - trace.clientHeight < 40;
  if (now !== traced) {
    trace.replaceChildren();
    trace.scrollTop = 0;
    lastRow = 0;
    traced = now;
  }
  const fresh = rows.filter((e) => e.id > lastRow);
  const { clock } = makeClock(detail);
  trace.append(...fresh.map((e) => traceRow(e, clock)));
  if (fresh.length) lastRow = fresh.at(-1).id;
  if (fresh.length && atEnd && detail.run.status === 'running') trace.scrollTop = trace.scrollHeight;
}

function drawRun() {
  runBody.hidden = !detail;
  banner.hidden = !overview.standIn && !detail?.events.some((e) => e.data?.model === 'stand-in');
  banner.textContent = 'Stand-in AI: every answer in this run was canned. It shows how the factory works, not how good the drills are.';
  if (!detail) {
    draw(runHead, 'none', () => h('p', {}, 'No runs yet. Start one to watch the agents work.'));
    return;
  }
  drawRunHead();
  const { run, steps, events } = detail;
  draw(stations, [run.status, steps, events.length, filter], () => strip(detail, filter, choose));
  draw(chart, [run.id, steps, events.length, filter, run.status === 'running' && Date.now()], () => timeline(detail, filter, choose, (text) => { readout.textContent = text; }));
  drawTrace();
}

// ---------- Keeping up to date ----------

async function update() {
  const next = await call('');
  const id = chosen ?? next.running ?? (next.runs.find((r) => r.trigger !== 'exam') ?? next.runs[0])?.id;
  const same = detail?.run.id === id;
  const found = id && await call(`/runs/${id}?after=${same ? detail.events.at(-1)?.id ?? 0 : 0}`);
  overview = next;
  if (found) detail = { ...found, events: same ? [...detail.events, ...found.events] : found.events };
  drawControls();
  drawRun();
  draw(licence, overview.licence, () => licencePanel(overview.licence));
  draw(drills, [overview.drills, overview.operator], () => drillsPanel(overview.drills, { operator: overview.operator, load: (d) => call(`/drills/${d}`), judge }));
  const { budget, schedule, live, results, lessons, model } = overview;
  draw(numbers, [budget, schedule, live, results, lessons, model], () => numbersPanel(overview));
}

// Two updates at once would add the same trace entries twice.
let updating = null;
const refresh = () => (updating ??= update().finally(() => { updating = null; }));
// An update already on its way may have been asked for before the change.
const refreshNow = async () => {
  await updating?.catch(() => {});
  return refresh();
};

let lost = false;
async function keepGoing() {
  if (!document.hidden) {
    try {
      await refresh();
      if (lost) note.textContent = 'The server is back.';
      lost = false;
    } catch (error) {
      console.warn(error);
      lost = true;
      note.textContent = 'The server is not answering. Trying again.';
      if (!note.isConnected) controls.append(note);
    }
  }
  setTimeout(keepGoing, lost || overview?.running ? 1000 : 8000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh().catch(() => {}); });
keepGoing();
