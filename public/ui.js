// Shared by every page of the practice app: the current language, the page
// frame, and the small controls that appear in more than one place.

import { h } from './dom.js';
import { chooseDrill } from './engine/coach.js';
import { BUILT_IN, LANGS } from './engine/script.js';
import { TACTIC_INFO } from './engine/tactics.js';
import { fill, T, uiLang } from './i18n.js';
import { store } from './store.js';

const LANG_NAMES = { en: 'English', hinglish: 'Hinglish', hi: 'हिन्दी' };
export const LANG_TAG = { en: 'en-IN', hinglish: 'hi-Latn', hi: 'hi-IN' };

// Filled in by app.js, so pages can link to each other without importing each other.
export const go = {};

// What the server told us. `team` is set while someone is using a group's link.
export const app = { ai: false, standIn: false, drills: BUILT_IN, team: null };

export const ui = () => uiLang(store.lang);
export const t = () => T[ui()];

const root = document.getElementById('app');
let leave = () => {};
export const onLeave = (work) => { leave = work; };

export function show(theme, ...content) {
  leave();
  leave = () => {};
  document.body.className = theme;
  document.documentElement.lang = ui();
  root.replaceChildren(...content);
  window.scrollTo(0, 0);
  root.querySelector('h1')?.focus({ preventScroll: true });
}

export const heading = (text, props = {}) => h('h1', { tabIndex: -1, ...props }, text);
export const stat = (value, label) => h('div', {}, h('dd', {}, value), h('dt', {}, label));
export const status = () => h('p', { class: 'small', role: 'status' });

export function header() {
  return h('header', { class: 'bar' },
    h('button', { class: 'wordmark', type: 'button', onclick: () => go.home(), 'aria-label': `Kaat Do, ${t().home}` }, h('span', { lang: 'hi' }, 'काट दो'), ' Kaat Do'),
    h('nav', {},
      h('button', { class: 'link', type: 'button', onclick: () => go.family() }, t().navFamily),
      h('button', { class: 'link', type: 'button', onclick: () => go.results() }, t().navResults),
      h('a', { class: 'link', href: '/factory' }, t().navFactory)));
}

export function langPicker(onchange) {
  return h('fieldset', { class: 'segments' },
    h('legend', {}, t().language),
    LANGS.map((lang) => h('label', {},
      h('input', { type: 'radio', name: 'lang', value: lang, checked: store.lang === lang, onchange: () => { store.lang = lang; onchange(); } }),
      h('span', { lang: LANG_TAG[lang] }, LANG_NAMES[lang]))));
}

const FORTNIGHT = 14 * 86_400_000;
export function storyPicker(first, onchange) {
  const drills = [...app.drills].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  const isNew = (d) => Date.now() - (d.createdAt ?? 0) < FORTNIGHT;
  return h('label', { class: 'field' }, h('span', {}, t().story),
    h('select', { name: 'story', onchange },
      h('option', { value: '' }, first),
      drills.map((d) => h('option', { value: d.id }, `${d.title[ui()]}${isNew(d) ? ` (${t().isNew})` : ''}`))));
}

export const findDrill = (id) => app.drills.find((d) => d.id === id) ?? null;
// A drill can be withdrawn after someone has practised it, so sessions keep its title.
export const titleOf = (session) => (findDrill(session.scenario)?.title ?? session.title)?.[ui()] ?? session.scenario;
const tacticName = (id) => {
  const { name } = TACTIC_INFO[id][ui()];
  return ui() === 'en' ? name.toLowerCase() : name;
};

export const coachPick = () => chooseDrill({ drills: app.drills, profile: store.profile, heard: store.mine.map((s) => s.scenario) });
export function coachText({ drill, why, tactic }) {
  const text = { weak: t().coachWeak, new: t().coachNew, next: t().coachNext }[why];
  return fill(text, { title: drill.title[ui()], tactic: tactic && tacticName(tactic) });
}

export async function copyText(text, note) {
  try {
    await navigator.clipboard.writeText(text);
    note.textContent = t().copied;
  } catch {
    note.textContent = `${t().copyFailed} ${text}`;
  }
}

export const whatsApp = (text, kind) =>
  h('a', { class: kind, href: `https://wa.me/?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener' }, t().whatsapp);

// One row per tactic, longest first. `values` holds a share from 0 to 1, or null.
export function tacticBars(values, empty) {
  const order = Object.keys(TACTIC_INFO).sort((a, b) => (values[b] ?? -1) - (values[a] ?? -1));
  return h('ul', { class: 'pull' }, order.map((id) => {
    const value = values[id] ?? null;
    const percent = value === null ? null : Math.round(value * 100);
    return h('li', { class: value === null ? 'unused' : '' },
      h('span', { class: 'name' }, TACTIC_INFO[id][ui()].name),
      h('span', { class: 'track' }, h('i', { vars: { '--w': `${percent ?? 0}%` } })),
      h('span', { class: 'value' }, percent === null ? empty : `${percent}%`));
  }));
}
