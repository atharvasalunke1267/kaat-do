// What happened on the call: the timeline, what worked, and every way out.

import { h, icon } from '../dom.js';
import { buildReport, formatDuration } from '../engine/report.js';
import { DEMAND_DOOR, TACTIC_INFO } from '../engine/tactics.js';
import { fill } from '../i18n.js';
import { store } from '../store.js';
import { app, coachPick, coachText, copyText, go, header, heading, LANG_TAG, show, stat, status, t, tacticBars, ui, whatsApp } from '../ui.js';

const LEVEL = { resisting: 0, questioning: 1, wavering: 2, complied: 3 };

function tape(session, report) {
  const readout = h('p', { class: 'readout', 'aria-hidden': 'true' }, t().tapeHelp);
  const parts = report.moves.map((m, i) => {
    const end = report.moves[i + 1]?.at ?? session.heldSeconds;
    const { name } = TACTIC_INFO[m.tactic][ui()];
    const stayed = m.reply && !m.reply.leaving;
    const describe = `${i + 1}. ${name}, ${formatDuration(m.at)}–${formatDuration(end)}. ${stayed ? t().effect[m.reply.type] : t().exitTaken}.`;
    const tell = () => { readout.textContent = describe; };
    return h('button', {
      type: 'button',
      class: `part level-${stayed ? LEVEL[m.reply.type] : 'end'}`,
      vars: { '--len': Math.max(1, end - m.at) },
      'aria-label': describe,
      onmouseenter: tell,
      onfocus: tell,
      onclick: () => {
        const target = document.getElementById(`move-${i}`);
        target.scrollIntoView({ block: 'center' });
        target.focus({ preventScroll: true });
      },
    }, h('span', {}, i + 1));
  });
  return h('section', { class: 'tape-wrap' },
    h('h2', {}, t().tapeTitle),
    h('div', { class: 'tape' }, parts),
    h('div', { class: 'scale' }, h('span', {}, t().tapeLow), [0, 1, 2, 3].map((n) => h('i', { class: `level-${n}` })), h('span', {}, t().tapeHigh)),
    readout);
}

function pullChart(report) {
  const lead = report.strongest ? fill(t().pullLead, { tactic: TACTIC_INFO[report.strongest][ui()].name }) : t().pullNone;
  return h('section', {}, h('h2', {}, t().pullTitle), h('p', {}, lead), tacticBars(report.pull, t().pullUnused));
}

function moment(m, i, lang) {
  const info = m.stage === 'demand' ? DEMAND_DOOR[ui()] : TACTIC_INFO[m.tactic][ui()];
  const left = !m.reply || m.reply.leaving;
  return h('li', { id: `move-${i}`, tabIndex: -1, class: left ? 'left' : '' },
    h('p', { class: 'when' }, h('span', { class: 'num' }, i + 1), formatDuration(m.at), h('strong', {}, TACTIC_INFO[m.tactic][ui()].name)),
    h('blockquote', { lang: LANG_TAG[lang] }, m.text),
    m.isDoor ? h('p', { class: 'tell' }, info.tell) : h('p', { class: 'tell' }, t().hookNote),
    m.reply && h('p', { class: 'answer' }, h('span', {}, `${t().yourReply}: `), h('q', {}, m.reply.text), ` ${t().effect[m.reply.type]}.`),
    m.isDoor && h('div', { class: `door ${left ? 'taken' : 'missed'}` },
      h('p', { class: 'door-title' }, icon('door'), left ? t().exitTaken : t().exitMissed),
      h('p', {}, info.door),
      !left && h('p', {}, `${t().sayThis}: `, h('strong', {}, `“${info.say}”`))));
}

function comparison() {
  const mine = store.mine;
  if (mine.length < 2) return null;
  const pair = [mine[0], mine.at(-1)].map((s) => ({ s, r: buildReport(s) }));
  const longest = Math.max(1, ...pair.map((p) => p.s.heldSeconds));
  return h('section', { class: 'compare' },
    h('h2', {}, t().compareTitle),
    h('table', {},
      h('thead', {}, h('tr', {}, h('td', {}), h('th', { scope: 'col' }, t().compareTime), h('th', { scope: 'col' }, t().doors), h('th', { scope: 'col' }, t().outcome))),
      h('tbody', {}, pair.map(({ s, r }, i) => h('tr', { class: i ? 'latest' : '' },
        h('th', { scope: 'row' }, i ? t().compareLatest : t().compareFirst),
        h('td', { class: 'bar-cell' }, h('span', { class: 'track' }, h('i', { vars: { '--w': `${(100 * s.heldSeconds) / longest}%` } })), formatDuration(s.heldSeconds)),
        h('td', {}, r.doorsMissed),
        h('td', {}, t().outcomes[s.outcome]))))));
}

function warning(drill, lang) {
  const text = drill?.scripts[lang].warning;
  if (!text) return null;
  const note = status();
  return h('section', {},
    h('h2', {}, t().warnTitle),
    h('p', {}, t().warnText),
    h('blockquote', { class: 'message', lang: LANG_TAG[lang] }, text),
    h('div', { class: 'row' },
      whatsApp(text, 'primary'),
      h('button', { class: 'secondary', type: 'button', onclick: () => copyText(text, note) }, t().copyMessage)),
    note);
}

function sources(drill) {
  if (!drill?.sources.length) return null;
  return h('section', {},
    h('h2', {}, t().sourcesTitle),
    h('p', {}, t().sourcesText),
    h('ul', { class: 'sources' }, drill.sources.map((s) => h('li', {}, h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title)))));
}

// ---------- Anonymous results ----------

async function sendResult(session, report, team) {
  const res = await fetch('/api/results', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      drill: session.scenario,
      lang: session.lang,
      outcome: session.outcome,
      seconds: Math.min(3600, Math.round(session.heldSeconds)),
      doors: report.doorsMissed,
      strongest: report.strongest,
      team,
    }),
  });
  if (!res.ok) throw new Error(`Results service returned ${res.status}`);
}

function sharing(session, report) {
  const note = status();
  let sent = false;
  const send = async (team, done) => {
    if (sent) return;
    sent = true;
    try {
      await sendResult(session, report, team);
      note.textContent = done;
      if (team) store.markSent(team);
    } catch (error) {
      console.warn(error);
      sent = false;
      note.textContent = t().anonFailed;
    }
  };
  // Set only if this person chose to be counted, before the call. Only their
  // first result counts, so a group of five results is five people.
  const team = app.team && !store.wasSent(app.team) ? app.team : null;
  if (team) {
    send(team, t().groupAdded);
    return h('section', {}, h('h2', {}, t().groupSentTitle), note);
  }
  if (store.share) send(null, t().anonSent);
  return h('section', {},
    h('h2', {}, t().anonTitle),
    h('label', { class: 'check' },
      h('input', {
        type: 'checkbox',
        checked: store.share,
        onchange: (e) => {
          store.share = e.target.checked;
          if (e.target.checked) send(null, t().anonSent);
        },
      }), t().anonTick),
    h('p', { class: 'small muted' }, t().anonText),
    note);
}

// ---------- The page ----------

export function showXray(session, drill) {
  const report = buildReport(session);
  const note = status();
  const next = coachPick();
  const share = async () => {
    const text = fill(t().shareText, {
      time: formatDuration(session.heldSeconds),
      doors: report.doorsMissed,
      tactic: report.strongest ? fill(t().shareTactic, { tactic: TACTIC_INFO[report.strongest][ui()].name }) : '',
    });
    const url = location.origin + location.pathname;
    if (navigator.share) {
      try {
        await navigator.share({ text, url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    copyText(`${text} ${url}`, note);
  };
  if (location.hash) history.replaceState(null, '', location.pathname);
  show('film', header(),
    h('main', { class: 'xray' },
      h('section', { class: `verdict ${session.outcome}` },
        h('p', { class: 'muted' }, t().xray),
        heading(t()[session.outcome]),
        h('p', {}, t()[`${session.outcome}_sub`]),
        h('dl', { class: 'stats' },
          stat(formatDuration(session.heldSeconds), t().held),
          stat(report.moves.length, t().moves),
          stat(report.doorsMissed, t().doors),
          report.hidden > 0 && stat(report.hidden, t().details))),
      tape(session, report),
      comparison(),
      pullChart(report),
      h('section', {}, h('h2', {}, t().momentTitle), h('ol', { class: 'moments' }, report.moves.map((m, i) => moment(m, i, session.lang)))),
      h('section', { class: 'next' },
        h('h2', {}, t().nextTitle),
        h('p', {}, coachText(next), ' ', t().againNote),
        h('div', { class: 'row' },
          h('button', { class: 'primary', type: 'button', onclick: () => go.ring(next.drill) }, t().again),
          h('button', { class: 'secondary', type: 'button', onclick: share }, t().share),
          h('button', { class: 'secondary', type: 'button', onclick: () => { store.newPerson(); go.home(); } }, t().newPerson)),
        note),
      warning(drill, session.lang),
      sources(drill),
      sharing(session, report)));
}
