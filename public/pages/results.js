// Every drill on this device, for testing with several people on one phone.

import { h } from '../dom.js';
import { buildReport, formatDuration, studyCsv, summariseStudy } from '../engine/report.js';
import { fill } from '../i18n.js';
import { store } from '../store.js';
import { go, header, heading, show, t, titleOf } from '../ui.js';

export function showResults() {
  const sessions = [...store.sessions].sort((a, b) => a.startedAt - b.startedAt);
  if (!sessions.length) {
    show('film', header(), h('main', { class: 'xray' }, heading(t().resultsTitle), h('p', {}, t().resultsEmpty),
      h('div', { class: 'row' }, h('button', { class: 'primary', type: 'button', onclick: () => go.home() }, t().start))));
    return;
  }
  const study = summariseStudy(sessions);
  const counts = {};
  const download = () => {
    const url = URL.createObjectURL(new Blob([studyCsv(sessions)], { type: 'text/csv' }));
    h('a', { href: url, download: 'kaat-do-results.csv' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const clear = () => {
    if (!confirm(t().clearConfirm)) return;
    store.clear();
    showResults();
  };
  const cell = (side) => [h('td', {}, formatDuration(side.held)), h('td', {}, side.doors.toFixed(1)), h('td', {}, `${side.caught} / ${study.pairs}`)];
  show('film', header(),
    h('main', { class: 'xray' },
      heading(t().resultsTitle),
      h('section', {},
        h('p', {}, study.pairs ? fill(t().resultsStudy, { pairs: study.pairs }) : t().resultsNeed),
        study.pairs > 0 && h('div', { class: 'scroll' }, h('table', {},
          h('thead', {}, h('tr', {}, h('td', {}), [t().avgHeld, t().avgDoors, t().paid].map((x) => h('th', { scope: 'col' }, x)))),
          h('tbody', {},
            h('tr', {}, h('th', { scope: 'row' }, t().first), cell(study.first)),
            h('tr', { class: 'latest' }, h('th', { scope: 'row' }, t().second), cell(study.second)))))),
      h('section', { class: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, [t().person, t().drill, t().story, t().compareTime, t().doors, t().outcome].map((x) => h('th', { scope: 'col' }, x)))),
        h('tbody', {}, sessions.map((s) => {
          counts[s.person] = (counts[s.person] ?? 0) + 1;
          return h('tr', {}, h('td', {}, s.person), h('td', {}, counts[s.person]), h('td', {}, titleOf(s)),
            h('td', {}, formatDuration(s.heldSeconds)), h('td', {}, buildReport(s).doorsMissed), h('td', {}, t().outcomes[s.outcome]));
        })))),
      h('div', { class: 'row' },
        h('button', { class: 'primary', type: 'button', onclick: download }, t().exportCsv),
        h('button', { class: 'secondary', type: 'button', onclick: () => { store.newPerson(); go.home(); } }, t().newPerson),
        h('button', { class: 'secondary', type: 'button', onclick: clear }, t().clear))));
}
