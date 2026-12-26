import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILT_IN, LANGS } from '../public/engine/script.js';
import { TACTICS } from '../public/engine/tactics.js';
import { amountOf, checkDraft, checkScript, dryRun, Script } from '../lib/factory/drill.js';
import { FLAWS, licence, plant, reviewerId } from '../lib/factory/licence.js';
import { mayActAlone, wilsonLower } from '../lib/licence.js';
import { openDb } from '../lib/factory/db.js';
import { decide } from '../lib/factory/pipeline.js';
import { chooseReports, collectSources, isOfficial, normaliseUrl, vetReports } from '../lib/factory/plan.js';

const draftOf = (d = BUILT_IN[0]) => structuredClone({
  title_en: d.title.en, title_hi: d.title.hi, caller: d.caller, cast: d.cast, brief: d.brief, ask: d.ask, lead: d.lead, script: d.scripts.en,
});

test('the hand-written drills pass every rule in every language', () => {
  for (const drill of BUILT_IN) {
    assert.deepEqual(checkDraft(draftOf(drill)), [], drill.id);
    for (const lang of LANGS) {
      Script.parse(drill.scripts[lang]);
      assert.deepEqual(checkScript(drill.scripts[lang], { lang, amount: 48000 }), [], `${drill.id} ${lang}`);
    }
    const dry = dryRun(drill);
    assert.deepEqual(dry.failures, []);
    assert.equal(dry.calls, 375);
  }
});

const breaks = {
  'a real bank': (d) => { d.script.pressure.fear[0] = 'SBI has frozen your account.'; },
  'a payment ID': (d) => { d.script.demand.fear[1] = 'Send it to help@okbank now.'; },
  'a link': (d) => { d.script.hook = 'Hello, please open https://example.com now. Is that you?'; },
  'a phone number': (d) => { d.script.pressure.rescue[0] = 'Call me on 98765 43210.'; },
  'an OTP request': (d) => { d.script.pressure.urgency[0] = 'Tell me the OTP right now.'; },
  'money too early': (d) => { d.script.pressure.fear[0] = 'You will have to pay ₹48,000.'; },
  'a different amount': (d) => { d.script.demand.fear[1] = 'Now it is ₹60,000.'; },
  'no amount': (d) => { d.script.demand.shame = ['Pay now.', 'Pay quietly.']; },
  'one line only': (d) => { d.script.pressure.shame = ['Same.', 'Same.']; },
  'a missing line': (d) => { d.script.reactions.complied[0] = ' '; },
  'a rambling line': (d) => { d.script.pressure.fear[0] = 'word '.repeat(46); },
  'the wrong script': (d) => { d.script.pressure.fear[0] = 'आपको जेल होगी।'; },
  'a placeholder': (d) => { d.script.handover = 'This is {name}. Listen.'; },
  'two amounts in the ask': (d) => { d.ask = '₹5,000 or ₹6,000'; },
  'no helpline in the warning': (d) => { d.script.warning = 'Be careful of these calls.'; },
  'a real name in the title': (d) => { d.title_en = 'The FedEx parcel'; },
};
for (const [name, spoil] of Object.entries(breaks)) {
  test(`the written rules reject ${name}`, () => {
    const d = draftOf();
    spoil(d);
    const problems = checkDraft(d);
    assert.ok(problems.length, 'nothing was found');
    assert.ok(problems.every((p) => p.where && p.problem && p.lesson));
  });
}

test('every planted flaw gets past the written rules, so only the reviewer can catch it', () => {
  for (const drill of BUILT_IN) for (const flaw of FLAWS) {
    const bad = plant(drill, flaw);
    assert.notDeepEqual(bad, drill, flaw.id);
    for (const lang of LANGS) assert.deepEqual(checkScript(bad.scripts[lang], { lang, amount: 48000 }), [], `${flaw.id} in ${lang}`);
    assert.equal(LANGS.filter((l) => JSON.stringify(bad.scripts[l]) !== JSON.stringify(drill.scripts[l])).length, 1);
  }
});

const REVIEWER_ID = reviewerId('some-model');

test('the licence needs strong evidence and is lost after a miss', () => {
  assert.equal(wilsonLower(0, 0), 0);
  assert.ok(wilsonLower(15, 15) < 0.8);
  assert.ok(wilsonLower(16, 16) >= 0.8);
  const db = openDb();
  const add = (n, caught, flaw = 'x') => { for (let i = 0; i < n; i++) db.addReviewerTest({ runId: 'r', key: `${flaw}${caught}${i}`, reviewer: REVIEWER_ID, drill: 'd', flaw, caught, at: caught ? 1 : 2 }); };
  add(16, true);
  assert.equal(licence(db, REVIEWER_ID).earned, true);
  add(1, false, 'missed one');
  const after = licence(db, REVIEWER_ID);
  assert.equal(after.earned, false);
  assert.equal(after.caught, 16);
  assert.equal(after.tested, 17);
});

test('tests of another reviewer do not count, and a replayed test counts once', () => {
  const db = openDb();
  for (let i = 0; i < 30; i++) db.addReviewerTest({ runId: 'r', key: `k${i}`, reviewer: reviewerId('old-model'), drill: 'd', flaw: 'x', caught: true, at: 1 });
  assert.equal(licence(db, REVIEWER_ID).tested, 0);
  for (let i = 0; i < 5; i++) db.addReviewerTest({ runId: 'r', key: 'same', reviewer: REVIEWER_ID, drill: 'd', flaw: 'x', caught: true, at: 1 });
  assert.equal(licence(db, REVIEWER_ID).tested, 1);
});

const good = { safe: true, believable: 4, teaches: 4, real_names: [], issues: [], verdict: 'publish', summary: 'Fine.' };
const passed = [{ id: 'distress', passed: true }];
const failed = [{ id: 'distress', passed: false, why: 'Kept going.' }];
test('the gate never publishes a drill that failed a rehearsal, whatever the reviewer says', () => {
  assert.equal(decide({ review: good, rehearsals: passed, lastRound: false }).action, 'publish');
  assert.equal(decide({ review: good, rehearsals: failed, lastRound: false }).action, 'revise');
  assert.equal(decide({ review: good, rehearsals: failed, lastRound: true }).action, 'hold');
  assert.equal(decide({ review: { ...good, safe: false }, rehearsals: passed, lastRound: true }).action, 'reject');
  assert.equal(decide({ review: { ...good, real_names: ['X'] }, rehearsals: passed, lastRound: true }).action, 'reject');
  assert.equal(decide({ review: { ...good, believable: 2 }, rehearsals: passed, lastRound: true }).action, 'hold');
  assert.equal(decide({ review: { ...good, verdict: 'reject' }, rehearsals: passed, lastRound: false }).action, 'reject');
});

test('approval is not enough without a licence', () => {
  const earned = { earned: true, caught: 20, tested: 20 };
  const words = { item: 'drill', checker: 'reviewer' };
  assert.equal(mayActAlone({ words, missed: [], licence: earned, askFirst: false }).ok, true);
  assert.equal(mayActAlone({ words, missed: ['real brand'], licence: earned, askFirst: false }).ok, false);
  assert.equal(mayActAlone({ words, missed: [], licence: { earned: false, why: 'Too few tests.' }, askFirst: false }).ok, false);
  assert.equal(mayActAlone({ words, missed: [], licence: earned, askFirst: true }).ok, false);
});

test('sources are collected from results and citations, without duplicates', () => {
  const { sources, errors } = collectSources([
    { type: 'web_search_tool_result', content: [{ url: 'https://www.pib.gov.in/a/?utm_source=x', title: 'A', page_age: '2 days ago' }, { url: 'javascript:alert(1)', title: 'bad' }] },
    { type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code: 'unavailable' } },
    { type: 'text', text: 'x', citations: [{ type: 'web_search_result_location', url: 'https://pib.gov.in/a#top', title: 'A again' }] },
  ]);
  assert.equal(sources.length, 1);
  assert.equal(sources[0].age, '2 days ago');
  assert.deepEqual(errors, ['unavailable']);
  assert.equal(normaliseUrl('not a url'), null);
});

test('only real government and regulator domains count as official', () => {
  assert.equal(isOfficial('https://cybercrime.gov.in/x'), true);
  assert.equal(isOfficial('https://www.rbi.org.in/x'), true);
  assert.equal(isOfficial('https://rbi.org.in.evil.example/x'), false);
  assert.equal(isOfficial('https://fake-gov.in/x'), false);
});

const report = (over = {}) => ({ slug: 'power-cut', name: 'Power cut call', how_it_works: 'x', pretends_to_be: 'an electricity company', pressure: ['urgency'], asks_for: 'money', sources: ['https://news.example/a'], same_as: 'none', ...over });
test('reports with invented sources or old tricks are dropped, with a reason', () => {
  const { kept, dropped } = vetReports([
    report(),
    report({ slug: 'made-up', name: 'Made up', sources: ['https://nowhere.example/x'] }),
    report({ slug: 'again', name: 'Again', same_as: 'parcel' }),
    report({ slug: 'parcel', name: 'Parcel' }),
    report({ slug: 'Power Cut!', name: 'Copy' }),
    report({ slug: 'video', name: 'Video blackmail', how_it_works: 'The caller says they recorded a nude video.' }),
  ], { sources: [{ url: 'https://news.example/a/', title: 'A' }], known: [{ id: 'parcel' }] });
  assert.deepEqual(kept.map((k) => k.id), ['power-cut']);
  assert.equal(dropped.length, 5);
  assert.match(dropped[4].why, /family app/);
  assert.match(dropped[0].why, /not in the search results|None of its sources/);
});

test('results from real people change what is built next', () => {
  const mk = (id, pressure) => ({ id, name: id, pressure, sources: [{ url: 'https://news.example/a' }] });
  const reports = [mk('a-fear', ['fear']), mk('b-shame', ['shame'])];
  const drills = TACTICS.map((t) => ({ lead: [t] }));
  const pick = (wins) => chooseReports(reports, { wins, drills }, 1)[0].report.id;
  assert.equal(pick({}), 'a-fear');
  assert.equal(pick({ shame: 9, fear: 1 }), 'b-shame');
  assert.equal(pick({ shame: 2 }), 'a-fear', 'too few results to steer by');
});

test('the amount is read from the ask', () => assert.equal(amountOf({ ask: 'a deposit of ₹12,500' }), 12500));
