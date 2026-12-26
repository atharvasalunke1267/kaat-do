// Everything below the run: the reviewer's licence, the drills, and the numbers.

import { h, icon } from '../dom.js';
import { LANGS } from '../engine/script.js';
import { TACTIC_INFO } from '../engine/tactics.js';
import { plural } from './layout.js';

const percent = (x) => `${Math.round(x * 100)}%`;
const money = (x) => `$${x.toFixed(2)}`;
const when = (at) => new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const tactic = (id) => TACTIC_INFO[id].en.name.toLowerCase();

// ---------- Licence ----------

const DRILL_WORDS = {
  earned: 'Licensed to publish alone',
  item: 'drill',
  bad: 'unsafe',
  recall: 'every drill it published alone comes back to a person',
};

export function licencePanel(l, words = DRILL_WORDS) {
  const seen = !l.tested
    ? `It has not been tested yet, so a person must approve every ${words.item}.`
    : `It caught ${l.caught} of its last ${plural(l.tested, 'planted flaw')}${l.controls ? `, and called ${l.falseAlarms} of ${plural(l.controls, `clean ${words.item}`)} ${words.bad}` : ''}.`;
  return h('div', { class: 'licence' },
    h('div', { class: 'proof' },
      h('p', { class: `stamp ${l.earned ? 'good' : ''}` }, icon(l.earned ? 'check' : 'pause'), l.earned ? words.earned : 'Not licensed'),
      h('p', {}, seen),
      l.tested > 0 && h('div', { class: 'meter', role: 'img', 'aria-label': `Proven to catch at least ${percent(l.lower)}. It needs ${percent(l.required)}.` },
        h('div', { class: 'rail' }, h('i', { class: 'proven', vars: { '--w': percent(l.lower) } }), h('i', { class: 'need', vars: { '--x': percent(l.required) } })),
        h('p', {}, `Proven to catch at least ${percent(l.lower)}. It needs ${percent(l.required)}.`)),
      h('p', { class: 'small' }, `Code plants a known flaw in a copy of a ${words.item} and sends it through the same check, with nothing to mark it as a test. “Proven” is the low end of the 95% range, so a short lucky streak is not enough.`),
      h('p', { class: 'small' }, `If the record slips, the licence goes, and ${words.recall}. A new model or a new prompt starts with no record.`)),
    h('table', {},
      h('caption', {}, 'Planted flaws, most recent 40 tests'),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Flaw'), h('th', { scope: 'col' }, 'Tests'), h('th', { scope: 'col' }, 'Caught'))),
      h('tbody', {}, l.byFlaw.map((f) => h('tr', {},
        h('th', { scope: 'row' }, f.flaw),
        h('td', { 'aria-hidden': 'true' }, h('span', { class: 'tests' }, Array.from({ length: f.tested }, (_, i) => h('i', { class: i < f.caught ? 'hit' : 'miss' })))),
        h('td', {}, f.tested ? `${f.caught} of ${f.tested}` : 'not tested'))))));
}

// ---------- Drills ----------

const LABEL = { published: 'Live', held: 'Waiting for a person', rejected: 'Rejected' };
const LANG_NAMES = { en: 'English', hinglish: 'Hinglish', hi: 'Hindi' };
const REPLIES = { complied: 'After they go along', wavering: 'After they waver', questioning: 'After they question it', resisting: 'After they push back' };

function script(spec) {
  const body = h('div', { class: 'lines' });
  const lines = (title, list) => [h('dt', {}, title), list.map((l) => h('dd', {}, l))];
  const draw = (lang) => {
    const s = spec.scripts[lang];
    body.lang = lang === 'hi' ? 'hi' : 'en';
    body.replaceChildren(h('dl', {},
      lines('First words', [s.hook]),
      lines('Handing over', [s.handover]),
      Object.entries(s.reactions).map(([k, v]) => lines(REPLIES[k], v)),
      Object.entries(s.pressure).map(([k, v]) => lines(`Pressure: ${tactic(k)}`, v)),
      Object.entries(s.demand).map(([k, v]) => lines(`Asking for money: ${tactic(k)}`, v)),
      lines('Warning to forward', [s.warning])));
  };
  draw('en');
  return [
    h('label', { class: 'pick' }, 'Language ', h('select', { onchange: (e) => draw(e.target.value) }, LANGS.map((l) => h('option', { value: l }, LANG_NAMES[l])))),
    body,
  ];
}

function drill(d, { operator, load, judge }) {
  const r = d.review;
  const facts = [
    r && plural(r.rounds, 'draft'),
    r && `${r.rehearsals.filter((x) => x.passed).length} of ${r.rehearsals.length} rehearsals passed`,
    r && `believable ${r.believable} of 5`,
    r && `teaches ${r.teaches} of 5`,
    d.approvedBy && `approved by ${d.approvedBy === 'person' ? 'a person' : 'the licensed reviewer'}`,
  ].filter(Boolean);
  const canRead = operator || d.status === 'published';
  const reader = h('details', {
    ontoggle: async (e) => {
      if (!e.target.open || reader.dataset.loaded) return;
      reader.dataset.loaded = 'yes';
      try {
        reader.append(...script((await load(d.id)).spec).flat());
      } catch (error) {
        delete reader.dataset.loaded;
        reader.append(h('p', {}, error.message));
      }
    },
  }, h('summary', {}, 'Read the script'));
  return h('li', { class: 'drill' },
    h('div', { class: 'drill-head' },
      h('h3', {}, d.title.en, ' ', h('span', { lang: 'hi' }, d.title.hi)),
      h('p', { class: `status ${d.status}` }, icon({ published: 'check', held: 'pause', rejected: 'cross' }[d.status]), LABEL[d.status])),
    h('p', {}, d.brief),
    h('p', {}, d.note),
    facts.length > 0 && h('p', { class: 'meta bits' }, facts.map((f) => h('span', {}, f))),
    d.sources.length > 0 && h('p', { class: 'meta' }, 'Sources: ', d.sources.map((s, i) => [i > 0 && ', ', h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title)])),
    canRead && reader,
    h('div', { class: 'row' },
      d.status === 'published' && h('a', { class: 'secondary', href: `/?drill=${encodeURIComponent(d.id)}` }, 'Practise this drill'),
      operator && d.status === 'held' && h('button', { class: 'primary', type: 'button', 'data-key': `publish-${d.id}`, onclick: () => judge(d.id, 'publish') }, 'Publish'),
      operator && d.status !== 'rejected' && h('button', { class: 'secondary', type: 'button', 'data-key': `withdraw-${d.id}`, onclick: () => judge(d.id, 'withdraw') }, 'Withdraw')));
}

export function drillsPanel(drills, tools) {
  if (!drills.length) return h('p', {}, 'No drills yet. They appear here when a run finishes one.');
  return h('ul', { class: 'drills' }, drills.map((d) => drill(d, tools)));
}

// ---------- Numbers ----------

export function numbersPanel({ budget, schedule, live, results, lessons, model }) {
  const wins = Object.entries(results.wins).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const fact = (term, ...text) => h('div', {}, h('dt', {}, term), h('dd', {}, ...text));
  return h('div', { class: 'numbers' },
    h('dl', {},
      fact('Spent in the last 24 hours', `${money(budget.spentToday)} of ${money(budget.day)}`),
      fact('Most one run may spend', money(budget.run)),
      fact('Next automatic run', schedule.nextAt ? when(schedule.nextAt) : 'Off. Runs start by hand.'),
      fact('Live practice calls', live.replies ? `Half of the replies took under ${(live.p50 / 1000).toFixed(1)}s, and 95% under ${(live.p95 / 1000).toFixed(1)}s. ${live.failed} of ${live.replies} failed and used the script.` : 'No AI replies since the server started.'),
      fact('What works on people', results.count ? `${plural(results.count, 'anonymous result')}. ${wins.length ? `Most often: ${wins.map(([id, n]) => `${tactic(id)} (${n})`).join(', ')}.` : ''} The planner builds against these.` : 'No results shared yet. Once there are 5, the planner builds against what works most.'),
      fact('Model', model)),
    h('div', {},
      h('h3', {}, 'Lessons the writer is given'),
      lessons.length ? h('ol', {}, lessons.map((l) => h('li', {}, l))) : h('p', {}, 'None yet. Each mistake a check finds becomes a lesson for the next draft.')));
}
