// Everything stays in this browser. Transcripts are redacted before they get here.
const KEY = 'kaat-do/v1';
const empty = () => ({ person: 1, lang: 'en', voice: true, share: false, sentTo: [], sessions: [], profiles: {} });

let data = empty();
try {
  data = { ...data, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
} catch {
  // Unreadable or blocked storage: carry on with a fresh in-memory copy.
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Storage can be full or blocked. The current drill still works.
  }
}

const personId = () => `P${data.person}`;

export const store = {
  get lang() { return data.lang; },
  set lang(v) { data.lang = v; save(); },
  get voice() { return data.voice; },
  set voice(v) { data.voice = v; save(); },
  // Whether to send anonymous results. Off until this person turns it on.
  get share() { return data.share; },
  set share(v) { data.share = v; save(); },
  wasSent: (team) => data.sentTo.includes(`${team}/${personId()}`),
  markSent(team) { data.sentTo.push(`${team}/${personId()}`); save(); },
  get person() { return personId(); },
  get profile() { return data.profiles[personId()]; },
  get sessions() { return data.sessions; },
  get mine() { return data.sessions.filter((s) => s.person === personId()); },
  add(session, profile) {
    data.sessions.push(session);
    data.profiles[personId()] = profile;
    save();
  },
  newPerson() {
    if (this.mine.length) data.person += 1;
    data.share = false; // consent belongs to one person, not to the phone
    save();
  },
  clear() {
    data = { ...empty(), lang: data.lang, voice: data.voice };
    save();
  },
};
