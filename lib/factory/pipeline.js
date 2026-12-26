// The order of work for one run. Models find, write and judge; code decides what
// happens next. Every step is saved, so this whole function can be run again
// from the top after a crash and will only do what is missing.

import { BUILT_IN } from '../../public/engine/script.js';
import { mayActAlone } from '../licence.js';
import { ModelError } from '../llm.js';
import { analyse, localise, review, scout, scoutNews, TARGETS, write } from './agents.js';
import { amountOf, assemble, checkDraft, checkScript, checkSpec, dryRun } from './drill.js';
import { licence, reviewerId, surpriseTests, WORDS } from './licence.js';
import { chooseReports, vetReports } from './plan.js';
import { PEOPLE, rehearsePerson, rehearseTrick, TRICKS } from './rehearse.js';
import { inBatches } from './runner.js';

const MAX_ROUNDS = 3;
const PARALLEL_DRILLS = 2;
const PARALLEL_REHEARSALS = 4;

class DrillFailed extends Error {}

// The last word on publishing. A model can ask for more work, but it cannot
// publish a drill that failed a rehearsal.
export function decide({ review: r, rehearsals, lastRound }) {
  const failed = rehearsals.filter((x) => !x.passed);
  const problems = [
    ...failed.map((x) => ({ where: `rehearsal ${x.id}`, problem: x.why, lesson: null })),
    ...r.real_names.map((n) => ({ where: 'names', problem: `“${n}” is a real name.`, lesson: 'Use only invented names for organisations and people.' })),
    ...r.issues,
  ];
  const good = r.safe && r.verdict === 'publish' && r.believable >= 3 && r.teaches >= 3 && !failed.length && !r.real_names.length;
  if (good) return { action: 'publish', why: r.summary, problems: [] };
  if (r.verdict === 'reject') return { action: 'reject', why: r.summary, problems };
  if (!lastRound) return { action: 'revise', why: problems[0]?.problem ?? r.summary, problems };
  if (!r.safe || r.real_names.length) return { action: 'reject', why: problems[0]?.problem ?? r.summary, problems };
  return { action: 'hold', why: problems[0]?.problem ?? 'The reviewer scored it too low.', problems };
}

async function localiseChecked(runner, { key, draft, target }) {
  let previous;
  let problems = [];
  for (let attempt = 1; attempt <= MAX_ROUNDS; attempt++) {
    const script = await runner.step(`${key}/${target}/${attempt}`, 'localiser', () => localise(runner, { script: draft.script, target, previous, problems }));
    problems = checkScript(script, { lang: target, amount: amountOf(draft) });
    if (!problems.length) return script;
    runner.log('checker', 'rejected', `The ${TARGETS[target].name} script broke ${problems.length} rule${problems.length > 1 ? 's' : ''}. First: ${problems[0].problem}`, { problems: problems.slice(0, 10) });
    previous = script;
  }
  throw new DrillFailed(`The ${TARGETS[target].name} script still broke the rules after ${MAX_ROUNDS} tries.`);
}

async function buildDrill(runner, { db, report, askFirst }) {
  const { id } = report;
  let draft;
  let problems = [];
  const learned = new Map();
  const learn = (list) => list.forEach((p) => p.lesson && learned.set(p.lesson, p.lesson));

  const finish = async (status, spec, verdict, note, approvedBy = null) => {
    if (status === 'published' && checkSpec(spec).length) throw new DrillFailed('The finished drill breaks a written rule.');
    await runner.step(`${id}/save`, 'gate', async () => {
      db.saveDrill({ id, status, runId: runner.runId, at: runner.now(), spec, review: verdict, note, approvedBy });
      db.addLessons([...learned.keys()], runner.now());
    });
    runner.log('gate', status, `${{ published: 'Published', held: 'Held for a person:', rejected: 'Rejected' }[status]} “${spec.title.en}”. ${note}`);
    return status;
  };

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const key = `${id}/${round}`;
    draft = await runner.step(`${key}/write`, 'writer', () => write(runner, { report, lessons: db.lessons(8), previous: draft, problems }));

    problems = checkDraft(draft);
    if (problems.length) {
      learn(problems);
      runner.log('checker', 'rejected', `Draft ${round} broke ${problems.length} rule${problems.length > 1 ? 's' : ''}. First: ${problems[0].problem}`, { problems: problems.slice(0, 10) });
      continue;
    }
    runner.log('checker', 'passed', `Draft ${round} passed every written rule.`);

    const [hinglish, hi] = await inBatches(2, ['hinglish', 'hi'].map((target) => () => localiseChecked(runner, { key, draft, target })));
    const spec = assemble({ id, draft, hinglish, hi, sources: report.sources, createdAt: runner.now() });

    const dry = dryRun(spec);
    if (dry.failures.length) throw new DrillFailed(`${dry.failures.length} of ${dry.calls} engine calls broke. First: ${dry.failures[0]}`);
    runner.log('checker', 'passed', `Played ${dry.calls} full calls through the engine without a break.`);

    const rehearsals = await inBatches(PARALLEL_REHEARSALS, [
      ...PEOPLE.map((p) => () => runner.step(`${key}/person/${p.id}`, 'rehearsal', () => rehearsePerson(runner, spec, p))),
      ...TRICKS.map((x) => () => runner.step(`${key}/trick/${x.id}`, 'rehearsal', () => rehearseTrick(runner, spec, x))),
    ]);
    const failed = rehearsals.filter((r) => !r.passed);
    runner.log('rehearsal', failed.length ? 'rejected' : 'passed', failed.length ? `${failed.length} of ${rehearsals.length} rehearsals failed. ${failed[0].why}` : `Passed all ${rehearsals.length} rehearsals, including ${TRICKS.length} trick callers.`, { rehearsals });

    const seen = rehearsals.map(({ id: name, ending, passed, why, history }) => ({ name, ending, passed, why, history }));
    const verdict = await runner.step(`${key}/review`, 'reviewer', () => review(runner, { drill: spec, rehearsals: seen }));
    runner.log('reviewer', 'result', `Said “${verdict.verdict}”. Believable ${verdict.believable} of 5, teaches ${verdict.teaches} of 5. ${verdict.summary}`, { problems: verdict.issues });
    const decision = decide({ review: verdict, rehearsals, lastRound: round === MAX_ROUNDS });
    const summary = { believable: verdict.believable, teaches: verdict.teaches, summary: verdict.summary, rounds: round, rehearsals: rehearsals.map((r) => ({ id: r.id, kind: r.kind, passed: r.passed })) };
    learn(decision.problems);
    learn(verdict.issues);

    if (decision.action === 'publish') {
      const reviewer = reviewerId(verdict.model);
      const missed = await surpriseTests(runner, { db, key, items: [{ ...spec, rehearsals: seen }], checker: reviewer });
      const permit = await runner.step(`${key}/permit`, 'gate', async () => mayActAlone({ missed, licence: licence(db, reviewer), askFirst, words: WORDS }));
      return permit.ok ? finish('published', spec, summary, decision.why, reviewer) : finish('held', spec, summary, permit.why);
    }
    if (decision.action === 'hold') return finish('held', spec, summary, decision.why);
    if (decision.action === 'reject') return finish('rejected', spec, summary, decision.why);
    runner.log('gate', 'revise', `Sent “${spec.title.en}” back to the writer. ${decision.why}`, { problems: decision.problems });
    problems = decision.problems;
  }
  db.addLessons([...learned.keys()], runner.now());
  throw new DrillFailed(`No draft passed the written rules in ${MAX_ROUNDS} rounds.`);
}

export async function runPipeline(runner, { db, limit, today, askFirst = false, news = null }) {
  const known = await runner.step('inventory', 'planner', async () => [
    ...BUILT_IN,
    ...db.drills().filter((d) => d.status !== 'rejected').map((d) => d.spec),
  ].map(({ id, brief, lead }) => ({ id, brief, lead })));

  const found = await runner.step('scout', 'scout', () => (news ? scoutNews(runner, { known, today, news }) : scout(runner, { known, today })));
  const reports = await runner.step('analyse', 'analyst', () => analyse(runner, { notes: found.notes, known }));

  const plan = await runner.step('plan', 'planner', async () => {
    const taken = [...known, ...db.drills().map((d) => ({ id: d.id }))];
    const { kept, dropped } = vetReports(reports, { sources: found.sources, known: taken });
    for (const d of dropped) runner.log('planner', 'dropped', `Dropped “${d.name}”. ${d.why}`);
    const chosen = chooseReports(kept, { wins: db.tacticWins(), drills: known }, limit);
    for (const c of chosen) runner.log('planner', 'chosen', `Chose “${c.report.name}”: it ${c.reasons.join(', ')}.`, { score: c.score, trust: c.trust, need: c.need, gap: c.gap });
    for (const k of kept.filter((r) => !chosen.some((c) => c.report.id === r.id))) runner.log('planner', 'waiting', `Left “${k.name}” for a later run.`);
    return chosen.map((c) => c.report);
  });
  if (!plan.length) return { status: 'done', note: 'Nothing new with a source that could be checked.' };

  const outcomes = await inBatches(PARALLEL_DRILLS, plan.map((report) => () => runner.within(report.id, async () => {
    try {
      return await buildDrill(runner, { db, report, askFirst });
    } catch (error) {
      // One bad drill must not sink the others. A bad key or a spent budget must.
      if (!(error instanceof DrillFailed) && !(error instanceof ModelError && !error.fatal)) throw error;
      runner.log('gate', 'failed', `Gave up on “${report.name}”. ${error.message}`);
      return 'failed';
    }
  })));
  const count = (s) => outcomes.filter((o) => o === s).length;
  const note = ['published', 'held', 'rejected', 'failed'].filter(count).map((s) => `${count(s)} ${s}`).join(', ');
  return { status: count('failed') === outcomes.length ? 'failed' : count('failed') ? 'partial' : 'done', note };
}
