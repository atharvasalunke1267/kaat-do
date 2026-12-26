// Practice calls set up for someone else: making the link, opening it, and the
// totals for a group.

import { h } from '../dom.js';
import { OUTCOMES, formatDuration } from '../engine/report.js';
import { LANGS } from '../engine/script.js';
import { fill } from '../i18n.js';
import { store } from '../store.js';
import { app, coachPick, copyText, findDrill, go, header, heading, langPicker, show, stat, status, storyPicker, t, tacticBars, whatsApp } from '../ui.js';

const TEAM = /^[a-z0-9]{12}$/;
const newTeam = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => 'abcdefghijklmnopqrstuvwxyz234567'[n % 32]).join('');

const encode = (invite) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(invite)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// Anyone can type anything after the #, so every field is checked.
export function readInvite(hash) {
  const code = hash.match(/^#drill=([\w-]+)$/)?.[1];
  if (!code) return null;
  try {
    const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const { from, lang, story, team } = JSON.parse(new TextDecoder().decode(bytes));
    return {
      from: typeof from === 'string' ? from.slice(0, 40) : '',
      lang: LANGS.includes(lang) ? lang : 'en',
      story: typeof story === 'string' ? story : null,
      team: typeof team === 'string' && TEAM.test(team) ? team : null,
    };
  } catch {
    return null;
  }
}
export const readGroup = (hash) => hash.match(/^#group=([a-z0-9]{12})$/)?.[1] ?? null;

export function showInvite(invite) {
  store.lang = invite.lang;
  // Nothing is counted for the group unless this person says yes here.
  app.team = null;
  const start = (team) => {
    app.team = team;
    go.ring(findDrill(invite.story) ?? coachPick().drill);
  };
  const button = (look, text, team) => h('button', { class: look, type: 'button', onclick: () => start(team) }, text);
  show('booth', header(),
    h('main', { class: 'single' },
      heading(invite.from ? fill(t().invited, { from: invite.from }) : t().invitedSomeone),
      h('p', { class: 'intro' }, t().invitedIntro),
      invite.team && h('p', {}, t().invitedGroup),
      invite.team
        ? h('div', { class: 'row' }, button('primary', t().invitedShare, invite.team), button('secondary', t().invitedPrivate, null))
        : button('primary', t().invitedStart, null),
      h('p', { class: 'small' }, t().safety),
      h('p', { class: 'helpline' }, t().helpline)));
}

const linkBox = (label, link) => h('label', { class: 'field' }, h('span', {}, label), h('input', { type: 'text', readOnly: true, value: link, onfocus: (e) => e.target.select() }));

export function showFamily() {
  const story = storyPicker(t().coachPicks);
  const name = h('input', { type: 'text', name: 'from', maxLength: 40, autocomplete: 'off' });
  const group = h('input', { type: 'checkbox', name: 'group', 'aria-describedby': 'group-note' });
  const out = h('div', { class: 'made', hidden: true });
  const make = (e) => {
    e.preventDefault();
    const team = group.checked ? newTeam() : undefined;
    const invite = { from: name.value.trim(), lang: store.lang, story: story.querySelector('select').value || undefined, team };
    const page = location.origin + location.pathname;
    const link = `${page}#drill=${encode(invite)}`;
    const message = `${invite.from ? fill(t().invited, { from: invite.from }) : t().invitedSomeone}. ${link}`;
    const note = status();
    const box = linkBox(t().familyLink, link);
    out.hidden = false;
    out.replaceChildren(
      box,
      h('div', { class: 'row' },
        h('button', { class: 'primary', type: 'button', onclick: () => copyText(link, note) }, t().copy),
        whatsApp(message, 'secondary')),
      team ? linkBox(t().groupLink, `${page}#group=${team}`) : '',
      note);
    box.querySelector('input').focus();
  };
  show('booth', header(),
    h('main', { class: 'single' },
      heading(t().familyTitle),
      h('p', { class: 'intro' }, t().familyIntro),
      h('form', { class: 'panel', onsubmit: make },
        h('label', { class: 'field' }, h('span', {}, t().familyFrom), name),
        langPicker(showFamily),
        story,
        h('div', {},
          h('label', { class: 'check' }, group, t().groupTick),
          h('p', { class: 'small', id: 'group-note' }, t().groupNote)),
        h('button', { class: 'primary', type: 'submit' }, t().familyMake),
        out)));
}

export async function showGroup(team) {
  const body = h('div', { class: 'group' });
  show('film', header(), h('main', { class: 'xray' }, heading(t().groupTitle), body));
  let totals;
  try {
    const res = await fetch(`/api/teams/${team}`);
    if (!res.ok) throw new Error(String(res.status));
    totals = await res.json();
  } catch {
    body.replaceChildren(h('p', {}, t().groupFailed));
    return;
  }
  const { count, needed, outcomes, medianSeconds, tactics } = totals;
  const refresh = h('button', { class: 'secondary', type: 'button', onclick: () => showGroup(team) }, t().refresh);
  if (!outcomes) {
    body.replaceChildren(h('p', {}, fill(t().groupWaiting, { count, needed })), refresh);
    return;
  }
  const shares = Object.fromEntries(Object.entries(tactics).map(([id, n]) => [id, n / count]));
  body.replaceChildren(
    h('dl', { class: 'stats' },
      stat(count, t().groupCount),
      stat(formatDuration(medianSeconds), t().groupMedian),
      OUTCOMES.map((o) => stat(outcomes[o], t().outcomes[o]))),
    h('section', {}, h('h2', {}, t().groupWhat), Object.keys(tactics).length ? tacticBars(shares, '0%') : h('p', {}, t().groupNone)),
    refresh);
}
