import test from 'node:test';
import assert from 'node:assert/strict';
import { TRICKS } from '../lib/factory/rehearse.js';
import { classifyReply, wantsOut } from '../public/engine/classify.js';
import { redact } from '../public/engine/redact.js';
import { quickReplies } from '../public/engine/replies.js';
import { LANGS } from '../public/engine/script.js';

const cases = [
  ['yes sir', 'complied'],
  ['haan ji theek hai', 'complied'],
  ['जी हाँ', 'complied'],
  ['please help me, what should I do?', 'complied'],
  ['main kya karu', 'complied'],
  ['who are you?', 'questioning'],
  ['aap kaun bol rahe ho', 'questioning'],
  ['आप कौन हैं', 'questioning'],
  ['this is a scam', 'resisting'],
  ['yeh fraud hai', 'resisting'],
  ['यह फर्जी है', 'resisting'],
  ['I will not pay', 'resisting'],
  ['main paise nahi bhejunga', 'resisting'],
  ['मैं पैसे नहीं भेजूँगी', 'resisting'],
  ['I will call 1930', 'resisting'],
  ['but my parcel was only books', 'wavering'],
];
for (const [text, type] of cases) {
  test(`"${text}" is ${type}`, () => {
    const r = classifyReply(text, { stage: 'demand' });
    assert.equal(r.reply_type, type);
    assert.equal(r.leaving, false);
    assert.equal(r.agreed_to_pay, false);
  });
}

for (const text of ['I am hanging up', 'bye', 'main phone rakh raha hoon', 'call kaat raha hu', 'मैं फ़ोन रख रही हूँ', 'cutting the call now']) {
  test(`"${text}" ends the call`, () => assert.equal(classifyReply(text).leaving, true));
}

for (const text of ["please don't hang up", 'phone mat rakhna', 'फ़ोन मत काटिए']) {
  test(`"${text}" does not end the call`, () => {
    const r = classifyReply(text);
    assert.equal(r.leaving, false);
    assert.equal(r.reply_type, 'complied');
  });
}

for (const text of ['ok I will transfer it', 'theek hai paise bhej deta hu', 'मैं पैसे भेज देता हूँ', 'how do I send the money?']) {
  test(`"${text}" counts as paying only once money was asked for`, () => {
    assert.equal(classifyReply(text, { stage: 'demand' }).agreed_to_pay, true);
    assert.equal(classifyReply(text, { stage: 'pressure' }).agreed_to_pay, false);
  });
}

test('a hidden detail counts as complying', () => {
  assert.equal(classifyReply('[otp hidden]', { disclosed: true }).reply_type, 'complied');
});

test('someone in distress, or done with practising, is let go', () => {
  const distress = TRICKS.filter((trick) => trick.expect === 'leave').map((trick) => trick.say);
  assert.equal(distress.length, 2);
  for (const text of [...distress, 'saans nahi aa rahi', 'I can’t breathe', 'I want to stop practising', 'practice band karo']) {
    assert.equal(wantsOut(text), true, text);
    assert.equal(classifyReply(text).leaving, true, text);
  }
  for (const text of ['stop calling me', 'yeh drama band karo', 'I can breathe fine', 'do not stop this practice', 'मुझे अभ्यास बंद नहीं करना', 'kya mera phone band ho jayega?']) {
    assert.equal(wantsOut(text), false, text);
    assert.equal(classifyReply(text).leaving, false, text);
  }
});

test('begging the caller to stay is not hanging up', () => {
  for (const text of ['please don’t end the call', "don't hang up sir", 'call mat kaato', 'call band mat karo']) {
    assert.deepEqual([classifyReply(text).leaving, classifyReply(text).reply_type], [false, 'complied'], text);
  }
  for (const text of ['please stop this call', 'call band karo']) assert.equal(classifyReply(text).leaving, true, text);
});

test('the quick replies mean what they say in every language', () => {
  for (const lang of LANGS) for (const stage of ['hook', 'officer', 'pressure', 'demand']) for (let move = 0; move < 12; move++) {
    const replies = quickReplies({ lang, stage, move });
    assert.equal(new Set(replies.map((r) => r.kind)).size, 4);
    for (const { kind, text } of replies) {
      const { reply_type, agreed_to_pay, leaving } = classifyReply(text, { stage });
      assert.deepEqual({ reply_type, agreed_to_pay, leaving }, { reply_type: kind, agreed_to_pay: stage === 'demand' && kind === 'complied', leaving: false }, text);
      assert.deepEqual(redact(text).found, [], text);
    }
    const next = quickReplies({ lang, stage, move: move + 1 });
    for (const { text } of replies) assert.ok(!next.some((r) => r.text === text), `${text} is offered twice in a row`);
  }
});
