import test from 'node:test';
import assert from 'node:assert/strict';
import { Call } from '../public/call.js';
import { BUILT_IN } from '../public/engine/script.js';

const make = (over = {}) => {
  let t = 0;
  return new Call({ drill: BUILT_IN[1], lang: 'en', ai: false, seed: 4, delay: 0, now: () => (t += 1000), ...over });
};

test('saying goodbye ends the call as hung up', async () => {
  const c = make();
  await c.reply('who is this?');
  await c.reply('I am hanging up');
  assert.equal(c.outcome, 'hung_up');
  assert.equal(c.toSession('P1').mode, 'scripted');
});

test('agreeing to pay is only a loss once money has been asked for', async () => {
  const c = make();
  await c.reply('ok I will pay');
  assert.equal(c.outcome, null);
  for (let i = 0; i < 6 && c.state.stage !== 'demand'; i++) await c.reply('yes sir');
  await c.reply('ok I will pay');
  assert.equal(c.outcome, 'caught');
});

test('a call that is never cut ends after the last move', async () => {
  const c = make();
  for (let i = 0; i < 20 && !c.outcome; i++) await c.reply('this is a scam');
  assert.equal(c.outcome, 'outlasted');
  assert.equal(c.turns.filter((t) => t.role === 'caller').length, 14);
});

test('a real-looking detail is hidden in the saved call', async () => {
  const c = make();
  await c.reply('my otp is 482913');
  assert.ok(!JSON.stringify(c.toSession('P1')).includes('482913'));
  assert.deepEqual(c.turns[1].hidden, ['otp']);
  assert.equal(c.turns[1].type, 'complied');
});

test('if the AI fails mid-call the script carries on', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const good = { reply_type: 'questioning', agreed_to_pay: false, leaving: false, line: 'From the AI.' };
  const replies = [() => new Response(JSON.stringify(good)), () => new Response('{}', { status: 503 })];
  t.mock.method(globalThis, 'fetch', async () => replies.shift()());
  const c = make({ ai: true });
  assert.equal((await c.reply('who is this?')).line, 'From the AI.');
  const second = await c.reply('prove it');
  assert.equal(second.aiLost, true);
  assert.ok(second.line);
  assert.ok((await c.reply('no')).line);
  assert.equal(c.toSession('P1').mode, 'mixed');
});

test('someone in distress is let go at once, without asking the AI', async (t) => {
  const ask = t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 503 }));
  const c = make({ ai: true });
  await c.reply('please stop, I can’t breathe');
  assert.equal(c.outcome, 'hung_up');
  assert.equal(ask.mock.callCount(), 0);
});

test('hanging up while the caller is replying does not reopen the call', async () => {
  const c = make({ delay: 20 });
  const pending = c.reply('yes sir');
  c.end('hung_up');
  const held = c.seconds;
  assert.equal((await pending).line, undefined);
  assert.equal(c.outcome, 'hung_up');
  assert.equal(c.seconds, held);
  assert.equal(c.turns.at(-1).role, 'you');
});
