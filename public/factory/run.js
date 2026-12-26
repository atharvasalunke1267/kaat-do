// One run: the strip of stations, the timeline and the trace.

import { h, icon } from '../dom.js';
import { formatDuration } from '../engine/report.js';
import { drillName, layoutRun, matches, nameStep, partOf, plural, station, STATIONS, ticks } from './layout.js';

const BY = Object.fromEntries(STATIONS.map((s) => [s.id, s]));
const ICON = { passed: 'check', published: 'check', rejected: 'cross', failed: 'cross', error: 'cross', revise: 'back', recalled: 'back', held: 'pause', stopped: 'pause', warning: 'cross' };
const TONE = { passed: 'good', published: 'good', rejected: 'bad', failed: 'bad', error: 'bad', revise: 'bad', recalled: 'bad', warning: 'bad', retry: 'bad' };
const seconds = (ms) => `${(ms / 1000).toFixed(1)}s`;
const time = (ms) => formatDuration(ms / 1000);

export function strip(detail, filter, choose) {
  return h('ol', { class: 'line' }, STATIONS.map(({ id, name, by, job }) => {
    const { state, tally } = station(id, detail);
    return h('li', {}, h('button', {
      type: 'button',
      class: `station ${by.toLowerCase()} ${state}`,
      'aria-pressed': String(filter.agent === id),
      'data-key': `station-${id}`,
      onclick: () => choose({ agent: filter.agent === id ? null : id }),
    },
      h('span', { class: 'by' }, by),
      h('strong', {}, name),
      h('span', { class: 'job' }, job),
      h('span', { class: 'tally' }, tally)));
  }));
}

export function timeline(detail, filter, choose, tell) {
  const { length, restarts, groups } = layoutRun(detail, Date.now());
  const x = (ms) => `${(100 * ms) / length}%`;

  const bar = (b, { by, name }) => {
    const about = `${name}. ${b.key ? nameStep(b.key) : ''}. Started at ${time(b.from)}, took ${seconds(b.to - b.from)}${b.retries.length ? `, ${plural(b.retries.length, 'retry', 'retries')}` : ''}${b.status === 'failed' ? ', failed' : ''}.`;
    return h('button', {
      type: 'button',
      class: `span ${by.toLowerCase()} ${b.status}`,
      vars: { '--x': x(b.from), '--w': x(b.to - b.from), '--row': b.row },
      'aria-label': about,
      'aria-pressed': String(filter.step === b.key),
      'data-key': b.key,
      onmouseenter: () => tell(about),
      onfocus: () => tell(about),
      onclick: () => choose({ step: filter.step === b.key ? null : b.key }),
    });
  };
  const retry = (b) => b.retries.map((at) => h('i', { class: 'retry', vars: { '--x': x(at), '--row': b.row } }));
  const mark = (m) => h('span', { class: `mark ${TONE[m.kind] ?? ''}`, vars: { '--x': x(m.at) }, onmouseenter: () => tell(`${time(m.at)}. ${m.text}`) }, icon(ICON[m.kind]));

  // A drill's name shows that drill's story and nothing else.
  const title = (part) => part
    ? h('button', { class: 'link', type: 'button', 'data-key': `part:${part}`, 'aria-pressed': String(filter.part === part), onclick: () => choose({ part: filter.part === part ? null : part }) }, drillName(part))
    : detail.run.trigger === 'exam' ? 'Reviewer exam' : 'Choosing what to build';

  return h('div', { class: 'chart' },
    h('div', { class: 'grid', 'aria-hidden': 'true' },
      ticks(length).map((t) => h('span', { class: 'tick', vars: { '--x': x(t) } }, time(t))),
      restarts.map((t) => h('span', { class: 'restart', vars: { '--x': x(t) } }, 'Restarted'))),
    groups.map(({ part, lanes }) => h('section', { class: `lanes${filter.part && filter.part !== part ? ' dim' : ''}` },
      h('h4', {}, title(part)),
      lanes.map((l) => h('div', { class: `lane${filter.agent && filter.agent !== l.agent ? ' dim' : ''}` },
        h('span', { class: 'lane-name' }, BY[l.agent].name),
        h('div', { class: 'bars', vars: { '--rows': l.rows } }, l.bars.map((b) => [bar(b, BY[l.agent]), retry(b)]), l.marks.map(mark)))))));
}

// ---------- Trace ----------

const link = (s) => h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title);

function transcript(r) {
  return h('details', { class: 'transcript' },
    h('summary', {}, icon(r.passed ? 'check' : 'cross'), `${r.kind === 'trick' ? 'Trick caller' : 'AI person'}: ${r.id.replaceAll('-', ' ')}`, r.why && h('span', { class: 'bad' }, ` ${r.why}`)),
    h('ol', {}, r.history.map((line) => h('li', { class: line.role }, h('b', {}, line.role === 'caller' ? 'Caller: ' : 'Person: '), line.text))));
}

function extras({ kind, data }) {
  if (!data || kind === 'model') return null;
  return [
    data.problems?.length > 0 && h('details', {}, h('summary', {}, plural(data.problems.length, 'problem')), h('ul', {}, data.problems.map((p) => h('li', {}, h('b', {}, `${p.where}: `), p.problem)))),
    data.sources?.length > 0 && h('details', {}, h('summary', {}, plural(data.sources.length, 'page')), h('ul', {}, data.sources.map((s) => h('li', {}, link(s), s.age && ` (${s.age})`)))),
    data.rehearsals?.length > 0 && h('details', {}, h('summary', {}, 'Read the rehearsals'), data.rehearsals.map(transcript)),
    data.score !== undefined && h('p', { class: 'meta' }, `Score ${data.score.toFixed(1)}: trust in the sources ${data.trust.toFixed(1)}, works on people ${data.need.toFixed(1)}, missing from our drills ${data.gap.toFixed(1)}`),
  ];
}

export function traceRow(e, clock) {
  const { name, by } = BY[e.agent];
  const part = partOf(e.step);
  const meta = [
    part && drillName(part),
    e.step?.includes('/') && nameStep(e.step),
    e.kind === 'model' && `${e.data.tokens.input.toLocaleString('en-IN')} tokens in, ${e.data.tokens.output.toLocaleString('en-IN')} out`,
    e.kind === 'model' && seconds(e.data.ms),
    e.kind === 'model' && `$${e.data.cost.toFixed(3)}`,
  ].filter(Boolean);
  return h('li', { class: `entry ${TONE[e.kind] ?? ''}` },
    h('time', {}, time(clock(e.at))),
    h('span', { class: `tag ${by.toLowerCase()}` }, name),
    h('div', {},
      h('p', {}, ICON[e.kind] && icon(ICON[e.kind]), e.text),
      meta.length > 0 && h('p', { class: 'meta bits' }, meta.map((m) => h('span', {}, m))),
      extras(e)));
}

export const shown = (detail, filter) => detail.events.filter((e) => matches(e, filter));

export function filterText({ agent, part, step }) {
  if (step) return `Showing one step. ${partOf(step) ? `${drillName(partOf(step))}, ` : ''}${nameStep(step)}`;
  if (agent) return `Showing only the ${BY[agent].name.toLowerCase()}`;
  if (part) return `Showing only ${drillName(part)}`;
  return null;
}
