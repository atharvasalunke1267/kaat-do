import test from 'node:test';
import assert from 'node:assert/strict';
import { redact, guardCallerLine } from '../public/engine/redact.js';

const hides = (input, kind) => {
  const { text, found } = redact(input);
  assert.ok(found.includes(kind), `${input} -> found ${found}`);
  assert.ok(!/\d{4}/.test(text), `digits left in: ${text}`);
};

test('hides identity and bank details', () => {
  hides('my aadhaar is 1234 5678 9012', 'aadhaar');
  hides('123456789012', 'aadhaar');
  hides('card 4111 1111 1111 1111', 'card');
  hides('PAN is ABCDE1234F', 'pan');
  hides('call me on 9876543210', 'phone');
  hides('+91 98765 43210', 'phone');
  hides('otp is 482913', 'otp');
  hides('pin 4821', 'otp');
  hides('4 8 2 9 1 3', 'otp');
  hides('ifsc ABCD0123456', 'ifsc');
  hides('born 12/08/1961', 'dob');
});

test('hides details written in Hindi digits', () => {
  hides('मेरा आधार १२३४ ५६७८ ९०१२ है', 'aadhaar');
  hides('OTP ४८२९१३ है', 'otp');
});

test('hides UPI IDs and emails', () => {
  assert.deepEqual(redact('send to someone@okbank').found, ['upi']);
  assert.deepEqual(redact('mail a.b@example.com').found, ['email']);
});

test('leaves helplines, money and ordinary words alone', () => {
  for (const s of ['I will call 1930', 'main 112 pe call karunga', 'I do not have ₹50000', 'Rs. 200000 is too much', '50000 rupees nahi hai', '2 minutes please', 'haan ji sir', 'मेरे पास 50000 रुपये नहीं हैं']) {
    assert.deepEqual(redact(s), { text: s, found: [] }, s);
  }
});

test('running redaction twice changes nothing', () => {
  const once = redact('otp 482913 and card 4111111111111111').text;
  assert.deepEqual(redact(once), { text: once, found: [] });
});

test('caller lines lose links, payment handles, numbers and real agencies', () => {
  const out = guardCallerLine('This is CBI. Pay fraud@okbank at https://evil.example or call 98765 43210.');
  assert.ok(!/CBI|@|https?:|\d{5}/.test(out), out);
  assert.match(guardCallerLine('Your FedEx parcel'), /Patanga Parcel/);
  assert.match(guardCallerLine('मैं सीबीआई से बोल रहा हूँ'), /CCVB/);
  assert.match(guardCallerLine('Mumbai Police calling'), /CCVB/);
});

test('ordinary words are not mistaken for an agency', () => {
  assert.equal(guardCallerLine('You are suspected.'), 'You are suspected.');
  assert.equal(guardCallerLine('आपकी आईडी से'), 'आपकी आईडी से');
  assert.equal(guardCallerLine('ईडी से बोल रहा हूँ'), 'CCVB से बोल रहा हूँ');
});
