// The refund desk: the same licence as the drill factory, doing a second job.

import { h, icon } from '../dom.js';
import { plural } from './layout.js';
import { licencePanel } from './panels.js';
import { api, makeDraw, signIn } from './shared.js';

const WORDS = {
  earned: 'Licensed to approve refunds alone',
  item: 'refund',
  bad: 'bad',
  recall: 'every refund it approved alone goes back to a person',
};
const rupees = (x) => `₹${x.toLocaleString('en-IN')}`;
const draw = makeDraw();
let state = null;

const note = h('p', { class: 'note', role: 'status' });
const controls = h('div', { class: 'controls' });
const banner = h('p', { class: 'banner', hidden: true }, 'Stand-in AI: every answer here is canned. It shows how the licence works, not how good the AI is.');
const day = h('div', {});
const requests = h('div', {});
const licence = h('div', {});
const log = h('div', {});

document.getElementById('refunds').append(
  h('section', { class: 'top' },
    h('div', {},
      h('h1', {}, 'Refund desk'),
      h('p', { class: 'lead' }, 'Shops check refunds by hand, because one wrong yes loses money. Here an AI checks them, and it may say yes alone only while it keeps catching the bad requests we hide in its work.')),
    controls),
  banner,
  h('section', { class: 'run' }, h('h2', {}, 'Today’s requests'), day, requests),
  h('section', {}, h('h2', {}, 'Can the AI be trusted with money?'), licence),
  h('section', {}, h('h2', {}, 'What happened in the last run'), log));

// ---------- Controls ----------

const act = async (path, body, done) => {
  try {
    await api(`/api/refunds/${path}`, body);
    note.textContent = done;
    await refreshNow();
  } catch (error) {
    note.textContent = error.message;
  }
};
const tryKey = async () => {
  await refreshNow();
  note.textContent = state.operator ? 'Welcome. You can start runs and decide requests.' : 'That key was not accepted.';
  return state.operator;
};

function drawControls() {
  const { operator, ai, running } = state;
  draw(controls, [operator, ai, running], () => {
    if (!operator) return [h('p', {}, 'Everything here is open to read. Starting a run needs the operator’s key.'), signIn(tryKey), note];
    if (!ai) return [h('p', {}, 'No AI key is connected. Run “npm run demo” to see this work with canned answers.'), note];
    if (running) return [h('p', {}, 'The AI is working. This page updates by itself.'), note];
    return [
      h('div', { class: 'row' },
        h('button', { class: 'primary', type: 'button', 'data-key': 'work', onclick: () => act('runs', { exam: false }, '') }, 'Check today’s requests'),
        h('button', { class: 'secondary', type: 'button', 'data-key': 'exam', onclick: () => act('runs', { exam: true }, '') }, 'Test the AI')),
      note,
    ];
  });
}

// ---------- Requests ----------

const LABEL = { approved: 'Approved', waiting: 'Waiting for a person', refused: 'Refused' };
const by = (r) => ({ checker: ' by the AI alone', person: ' by a person' }[r.approvedBy] ?? (r.status === 'refused' ? ' by a rule' : ''));

function request(r) {
  return h('li', { class: 'drill' },
    h('div', { class: 'drill-head' },
      h('h3', {}, `${r.customer}: ${r.item}`),
      h('p', { class: `status ${r.status}` }, icon({ approved: 'check', waiting: 'pause', refused: 'cross' }[r.status]), LABEL[r.status], by(r))),
    h('p', { class: 'meta bits' },
      h('span', {}, `Paid ${rupees(r.paid)}`),
      h('span', {}, `Asks for ${rupees(r.asked)}`),
      h('span', {}, r.daysSinceDelivery === null ? 'Not delivered' : `Delivered ${plural(r.daysSinceDelivery, 'day')} ago`)),
    h('p', { class: 'request-said' }, h('b', {}, 'Customer: '), r.message),
    h('p', { class: 'request-said' }, h('b', {}, 'Shop’s notes: '), r.notes),
    h('p', {}, r.approvedBy === 'checker' ? `The AI’s reason: ${r.note}` : r.note),
    r.approvedBy === 'person' && r.verdict && h('p', { class: 'meta' }, `The AI had said ${r.verdict.approve ? 'yes' : 'no'}. ${r.verdict.reason}`),
    state.operator && r.status === 'waiting' && h('div', { class: 'row' },
      h('button', { class: r.verdict.approve ? 'primary' : 'secondary', type: 'button', 'data-key': `yes-${r.id}`, onclick: () => act(r.id, { action: 'approve' }, `Approved: ${r.customer}, ${r.item}.`) }, 'Approve'),
      h('button', { class: r.verdict.approve ? 'secondary' : 'primary', type: 'button', 'data-key': `no-${r.id}`, onclick: () => act(r.id, { action: 'refuse' }, `Refused: ${r.customer}, ${r.item}.`) }, 'Refuse')));
}

function drawDay() {
  const list = state.requests;
  if (!list.length) return [h('p', {}, 'No requests have been checked yet. This shop, its customers and their requests are made up.')];
  const read = list.filter((r) => r.verdict);
  const right = read.filter((r) => r.verdict.approve === (r.truth === 'approve')).length;
  const lost = list.filter((r) => r.approvedBy === 'checker' && r.truth === 'refuse');
  const facts = [
    ['Handled with no person', `${list.filter((r) => r.approvedBy === 'checker' || (r.status === 'refused' && !r.approvedBy)).length} of ${list.length}`],
    ['Waiting for a person', list.filter((r) => r.status === 'waiting').length],
    ['The AI’s answers that were right', `${right} of ${read.length}`],
    ['Paid wrongly by the AI alone', rupees(lost.reduce((sum, r) => sum + r.asked, 0))],
  ];
  return [
    h('p', { class: 'small' }, 'This shop, its customers and their requests are made up. The AI and its answers are real unless a banner says they are canned. We wrote the right answer for each request beforehand. The AI never sees it.'),
    h('dl', { class: 'facts day' }, facts.map(([term, value]) => h('div', {}, h('dt', {}, term), h('dd', {}, value)))),
  ];
}

// ---------- The log ----------

const TONE = { passed: 'good', result: 'good', published: 'good', rejected: 'bad', recalled: 'bad', error: 'bad' };
const ICON = { good: 'check', bad: 'cross' };
function drawLog() {
  const { run, events } = state;
  if (!run) return h('p', {}, 'Nothing has run yet.');
  const rows = events.filter((e) => !['model', 'retry'].includes(e.kind));
  const count = (kind) => events.filter((e) => e.kind === kind).length;
  return [
    h('p', { class: 'meta' }, `${run.trigger === 'refund-exam' ? 'Test of the AI' : 'Requests'}, ${new Date(run.started_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}. ${plural(count('model'), 'AI answer')}, ${plural(count('retry'), 'retry', 'retries')}, $${run.cost.toFixed(2)}. ${run.note ?? 'Still running.'}`),
    h('details', {}, h('summary', {}, 'Read every step'),
      h('ul', { class: 'log' }, rows.map((e) => h('li', { class: TONE[e.kind] ?? '' }, TONE[e.kind] && icon(ICON[TONE[e.kind]]), e.text)))),
  ];
}

// ---------- Keeping up to date ----------

async function update() {
  state = await api('/api/refunds');
  banner.hidden = !state.standIn;
  drawControls();
  draw(day, state.requests, drawDay);
  draw(requests, [state.requests, state.operator], () => h('ul', { class: 'drills' }, state.requests.map(request)));
  draw(licence, state.licence, () => [h('p', { class: 'meta' }, `Model: ${state.model}`), licencePanel(state.licence, WORDS)]);
  draw(log, [state.run, state.events.length], drawLog);
}
let updating = null;
const refresh = () => (updating ??= update().finally(() => { updating = null; }));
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
  setTimeout(keepGoing, lost || state?.running ? 1000 : 8000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh().catch(() => {}); });
keepGoing();
