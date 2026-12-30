// The practice app: the home page, and which page to show when.

import { h } from './dom.js';
import { BUILT_IN } from './engine/script.js';
import { fill } from './i18n.js';
import { ring } from './pages/callscreen.js';
import { readGroup, readInvite, showFamily, showGroup, showInvite } from './pages/family.js';
import { showResults } from './pages/results.js';
import { showXray } from './pages/xray.js';
import { store } from './store.js';
import { app, coachPick, coachText, findDrill, go, header, heading, langPicker, show, storyPicker, t, ui } from './ui.js';

function showHome() {
  const drills = store.mine.length;
  const pick = coachPick();
  const coach = h('p', { class: 'small' }, coachText(pick));
  const story = storyPicker(t().coachPicks, (e) => { coach.hidden = e.target.value !== ''; });
  const mode = app.standIn ? t().standIn : app.ai ? t().aiOn : t().aiOff;
  show('booth', header(),
    h('main', { class: 'home' },
      // The claim is about our tests with a real model, so demo mode leaves it out.
      app.standIn ? null : h('aside', { class: 'judges' },
        h('p', {}, h('strong', {}, t().proofFor), ' ', t().proof),
        h('p', { class: 'judges-links' },
          h('a', { class: 'link', href: '/refunds' }, t().proofYes),
          h('a', { class: 'link', href: '/factory' }, t().proofNo))),
      h('section', { class: 'pitch' },
        heading([h('span', { class: 'sign', lang: 'hi' }, 'काट दो'), h('span', { class: 'sign-sub' }, ui() === 'hi' ? 'Cut the call.' : t().tagline)]),
        h('p', { class: 'intro' }, t().intro)),
      h('form', {
        class: 'panel',
        onsubmit: (e) => { e.preventDefault(); ring(findDrill(story.querySelector('select').value) ?? pick.drill); },
      },
        langPicker(showHome),
        h('div', { class: 'choice' }, story, coach),
        h('label', { class: 'check' },
          h('input', { type: 'checkbox', checked: store.voice, onchange: (e) => { store.voice = e.target.checked; } }), t().voice),
        h('button', { class: 'primary', type: 'submit' }, drills ? fill(t().startSecond, { n: drills + 1 }) : t().start),
        h('p', { class: 'small' }, t().safety),
        h('p', { class: 'small mode' }, mode)),
      h('p', { class: 'helpline' }, t().helpline)));
}

function goHome() {
  if (location.hash) history.replaceState(null, '', location.pathname);
  app.team = null;
  showHome();
}
Object.assign(go, { home: goHome, family: showFamily, results: showResults, ring, xray: showXray });

function route() {
  const invite = readInvite(location.hash);
  const group = readGroup(location.hash);
  if (invite) showInvite(invite);
  else if (group) showGroup(group);
  else showHome();
}

const load = async (path) => {
  try {
    const res = await fetch(path);
    return res.ok ? await res.json() : null;
  } catch {
    return null; // the hand-written drills still work without the server
  }
};
const [status, made] = await Promise.all([load('/api/status'), load('/api/drills')]);
Object.assign(app, { ai: status?.ai === true, standIn: status?.standIn === true, drills: [...BUILT_IN, ...(made?.drills ?? [])] });
const wanted = new URLSearchParams(location.search).get('drill');
if (wanted) history.replaceState(null, '', location.pathname + location.hash);
window.addEventListener('hashchange', () => { if (location.hash) route(); });
if (findDrill(wanted)) ring(findDrill(wanted));
else route();
