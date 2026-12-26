// The phone: ringing, then the call itself.

import { Call } from '../call.js';
import { h, icon } from '../dom.js';
import { LABELS } from '../engine/redact.js';
import { formatDuration } from '../engine/report.js';
import { fill, T } from '../i18n.js';
import { store } from '../store.js';
import { app, go, heading, LANG_TAG, onLeave, show, t, ui } from '../ui.js';
import * as voice from '../voice.js';

const drillLabel = () => h('p', { class: 'drill-label' }, t().drillLabel);

export function ring(drill) {
  show('night',
    drillLabel(),
    h('main', { class: 'ringing' },
      h('p', { class: 'muted' }, t().incoming),
      heading(drill.caller),
      h('div', { class: 'ring-icon' }, icon('handset')),
      h('div', { class: 'row center' },
        h('button', { class: 'round decline', type: 'button', onclick: () => go.home() }, icon('handset'), t().decline),
        h('button', { class: 'round answer', type: 'button', onclick: () => takeCall(drill) }, icon('handset'), t().answer))));
  if (store.voice) voice.startRinging();
  onLeave(voice.stopRinging);
}

function takeCall(drill) {
  const lang = store.lang;
  const call = new Call({ drill, lang, ai: app.ai, profile: store.profile });
  let busy = false;
  let speaker = null;

  const clock = h('p', { class: 'clock', role: 'timer', 'aria-live': 'off' }, '0:00');
  const log = h('div', { class: 'captions', role: 'log', 'aria-live': 'polite', lang: LANG_TAG[lang], tabIndex: 0 });
  const notice = h('p', { class: 'notice', role: 'status' });
  const input = h('input', { type: 'text', maxLength: 400, placeholder: t().typeReply, 'aria-label': t().typeReply, autocomplete: 'off', enterKeyHint: 'send' });
  const send = h('button', { class: 'send', type: 'submit' }, t().send);
  const mic = voice.canListen && h('button', { class: 'mic', type: 'button', 'aria-label': t().speak, onclick: hear }, icon('mic'));
  const chips = h('div', { class: 'chips' });
  const waiting = h('p', { class: 'waiting', hidden: true }, t().callerTalking);

  const drawChips = () => {
    const { chips: replies, chipPay } = T[lang];
    const list = call.state.stage === 'demand' ? [...replies.slice(1), chipPay] : replies;
    chips.replaceChildren(...list.map((text) => h('button', { type: 'button', disabled: busy, onclick: () => say(text) }, text)));
  };
  const setBusy = (value) => {
    busy = value;
    send.disabled = value;
    if (mic) mic.disabled = value;
    waiting.hidden = !value;
    drawChips();
    log.scrollTop = log.scrollHeight;
  };
  const caption = (who, text) => {
    log.insertBefore(h('p', { class: who }, who === 'you' && h('span', { class: 'who' }, t().you), text), waiting);
    log.scrollTop = log.scrollHeight;
  };
  const callerSays = (text) => {
    caption('caller', text);
    if (speaker) voice.speak(text, speaker);
  };

  async function hear() {
    voice.stopSpeaking();
    notice.textContent = t().listening;
    mic.classList.add('on');
    try {
      const heard = await voice.listen(lang);
      notice.textContent = '';
      say(heard);
    } catch (error) {
      if (call.outcome || error.message === 'aborted') return;
      notice.textContent = error.message === 'not-allowed' ? t().micBlocked : t().micFailed;
    } finally {
      mic.classList.remove('on');
    }
  }

  async function say(raw) {
    if (busy || call.outcome || !raw.trim()) return;
    voice.stopSpeaking();
    voice.stopListening();
    notice.textContent = '';
    input.value = '';
    setBusy(true);
    const { line, aiLost } = await call.reply(raw, ({ text, hidden }) => {
      caption('you', text);
      if (hidden.length) notice.textContent = fill(t().hidden, { kind: LABELS[hidden[0]][ui()] });
    });
    if (aiLost) notice.textContent = t().aiLost;
    if (call.outcome) return finish();
    setBusy(false);
    callerSays(line);
    input.focus({ preventScroll: true });
  }

  let finished = false;
  function finish() {
    if (finished) return;
    finished = true;
    const session = call.toSession(store.person);
    store.add(session, call.state.profile);
    go.xray(session, drill);
  }
  const hangUp = () => {
    call.end('hung_up');
    finish();
  };

  log.append(waiting);
  show('night',
    drillLabel(),
    h('main', { class: 'call' },
      h('div', { class: 'call-top' }, heading(drill.caller), clock),
      log,
      notice,
      chips,
      h('form', { class: 'reply', onsubmit: (e) => { e.preventDefault(); say(input.value); } }, input, mic, send),
      h('button', { class: 'hang-up', type: 'button', onclick: hangUp }, icon('handset'), t().hangUp)));

  const tick = setInterval(() => { clock.textContent = formatDuration(call.seconds); }, 250);
  onLeave(() => {
    clearInterval(tick);
    voice.stopSpeaking();
    voice.stopListening();
    call.end('hung_up');
  });

  drawChips();
  caption('caller', call.turns[0].text);
  if (store.voice) {
    voice.findVoice(lang).then((found) => {
      if (call.outcome) return;
      speaker = found;
      if (!found) notice.textContent = t().noVoice;
      else if (!busy && call.turns.length === 1) voice.speak(call.turns[0].text, found);
    });
  }
}
