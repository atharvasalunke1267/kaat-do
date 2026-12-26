// Speech in and out, using what the browser provides. Everything here is
// optional: without it the drill runs on captions and typing.

const SPEAK_LANG = { en: 'en-IN', hinglish: 'en-IN', hi: 'hi-IN' };
const LISTEN_LANG = { en: 'en-IN', hinglish: 'hi-IN', hi: 'hi-IN' };

const synth = window.speechSynthesis;
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;

function voicesReady() {
  if (!synth) return Promise.resolve([]);
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices());
    synth.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1000);
  });
}

export async function findVoice(lang) {
  const want = SPEAK_LANG[lang];
  const voices = await voicesReady();
  const norm = (v) => v.lang.replace('_', '-');
  return voices.find((v) => norm(v) === want) ?? voices.find((v) => norm(v).startsWith(want.slice(0, 2))) ?? null;
}

export function speak(text, voice) {
  if (!synth || !voice) return Promise.resolve();
  return new Promise((resolve) => {
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 1.05;
    u.pitch = 0.85;
    u.onend = u.onerror = () => resolve();
    synth.speak(u);
  });
}

export const stopSpeaking = () => synth?.cancel();
export const canListen = Boolean(Recognition);

let active = null;
export function listen(lang) {
  stopListening();
  return new Promise((resolve, reject) => {
    const r = (active = new Recognition());
    r.lang = LISTEN_LANG[lang];
    r.interimResults = false;
    r.maxAlternatives = 1;
    let text = '';
    r.onresult = (e) => { text = e.results[0][0].transcript; };
    r.onerror = (e) => reject(new Error(e.error));
    r.onend = () => {
      if (active === r) active = null;
      text ? resolve(text) : reject(new Error('no-speech'));
    };
    r.start();
  });
}
export function stopListening() {
  active?.abort();
  active = null;
}

let ringer = null;
export function startRinging() {
  const Ctx = window.AudioContext ?? window.webkitAudioContext;
  if (!Ctx || ringer) return;
  const ctx = new Ctx();
  const burst = () => {
    for (const [offset, freq] of [[0, 440], [0, 480], [0.5, 440], [0.5, 480]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + offset;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.02);
      gain.gain.setValueAtTime(0.06, t + 0.35);
      gain.gain.linearRampToValueAtTime(0, t + 0.4);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.42);
    }
  };
  burst();
  ringer = { ctx, timer: setInterval(burst, 2400) };
}
export function stopRinging() {
  if (!ringer) return;
  clearInterval(ringer.timer);
  ringer.ctx.close();
  ringer = null;
}
