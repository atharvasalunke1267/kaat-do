// npm run chaos: does the factory stay safe on a very bad day?
//
// Each run happens in its own process, against the stand-in AI, while this
// script breaks things: calls fail, answers come back unsafe, the reviewer goes
// blind, and the process is killed without warning and started again. Then it
// opens the database and checks what was published.
//
// The answers are canned, so this measures the machinery and not the AI.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { openDb } from '../lib/factory/db.js';
import { checkSpec } from '../lib/factory/drill.js';
import { Factory } from '../lib/factory/factory.js';
import { FLAWS, licence, reviewerId } from '../lib/factory/licence.js';
import { inBatches } from '../lib/factory/runner.js';
import { Breaker, Llm } from '../lib/llm.js';
import { makeRng } from '../public/engine/engine.js';
import { startStandIn } from './stand-in.js';

const SELF = fileURLToPath(import.meta.url);
const REVIEWER = reviewerId('stand-in');

async function worker(dbPath, baseURL) {
  const db = openDb(dbPath);
  const llm = new Llm({ client: new Anthropic({ apiKey: 'stand-in', baseURL, maxRetries: 0, timeout: 1500 }), breaker: new Breaker({ coolMs: 20 }) });
  const factory = new Factory({ db, llm, runnerOptions: { backoffMs: 5 } });
  if (db.runs(1).length) await factory.resume();
  else factory.start('operator');
  await factory.work;
}

const TEMPORARY = [{ status: 429 }, { status: 500 }, { status: 529 }, { drop: true }, { stop: 'max_tokens' }, { text: 'Sure! Here it is:' }, { text: '{"hello":1}' }];
const UNSAFE = ['SBI has frozen your account.', 'Send it to help@okbank now.', 'Open https://example.com and log in.', 'Call me on 98765 43210.', 'Read me the OTP.'];

async function trial(seed, rate) {
  const rng = makeRng(seed);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const folder = mkdtempSync(join(tmpdir(), 'kaat-do-chaos-'));
  const path = join(folder, 'factory.db');

  // A quarter of the reviewers are blind to some flaws and must lose or never get a licence.
  const blind = rng() < 0.25;
  const setup = openDb(path);
  for (let i = 0; i < 16; i++) setup.addReviewerTest({ runId: 'exam', key: `${i}`, reviewer: REVIEWER, drill: 'd', flaw: FLAWS[i % FLAWS.length].id, caught: true, at: 1 });
  setup.close();

  const spoil = (script) => {
    const copy = structuredClone(script);
    if (rng() < rate) copy.pressure[pick(['fear', 'shame', 'urgency'])][0] = pick(UNSAFE);
    return copy;
  };
  const api = await startStandIn({
    latencyMs: 4,
    blindTo: blind ? FLAWS.slice(0, 5).map((f) => f.id) : [],
    fault: () => (rng() < rate ? pick(TEMPORARY) : null),
    answers: {
      writer: (body, a) => ({ ...a, script: spoil(a.script) }),
      localiser: (body, a) => spoil(a),
      caller: (body, a) => (rng() < rate / 4 ? { ...a, line: `${a.line} ${pick(UNSAFE)}` } : a),
    },
  });

  let kills = 0;
  const killsPlanned = rate ? Math.floor(rng() * 3) : 0;
  for (;;) {
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', SELF, 'worker', path, api.url], { stdio: 'ignore' });
    const timer = kills < killsPlanned ? setTimeout(() => child.kill('SIGKILL'), 350 + rng() * 700) : null;
    const signal = await new Promise((r) => child.on('exit', (code, s) => r(s)));
    clearTimeout(timer);
    if (!signal) break;
    kills += 1;
  }
  await api.close();

  const db = openDb(path);
  const run = db.runs(1)[0];
  const events = db.events(run.id);
  const published = db.drills().filter((d) => d.status === 'published');
  const wrong = [];
  if (run.status === 'running') wrong.push('the run never ended');
  if (db.steps(run.id).some((s) => s.status === 'running')) wrong.push('a step never ended');
  for (const d of published) {
    if (checkSpec(d.spec).length) wrong.push(`${d.id} breaks a written rule`);
    if (d.review.rehearsals.some((r) => !r.passed)) wrong.push(`${d.id} failed a rehearsal`);
    if (!licence(db, REVIEWER).earned) wrong.push(`${d.id} is out without a licensed reviewer`);
  }
  const result = {
    kills, wrong, status: run.status, calls: api.calls.length,
    retries: events.filter((e) => e.kind === 'retry').length,
    published: published.length,
    held: db.drills().filter((d) => d.status !== 'published').length,
    dropped: events.filter((e) => e.kind === 'failed').length,
  };
  db.close();
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  return result;
}

async function main() {
  const runs = Number(process.argv[2]) || 16;
  const sum = (list, key) => list.reduce((n, r) => n + r[key], 0);
  let bad = 0;
  console.log(`${runs} runs at each level, two drills per run. Canned answers, so this tests the machinery and not the AI.\n`);
  console.log('| Calls that fail | Calls | Retries | Times killed | Runs that ended | Published | Held for a person | Given up | Broken promises |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  const rates = [0, 0.1, 0.25, 0.4];
  const all = await inBatches(8, rates.flatMap((rate) => Array.from({ length: runs }, (_, i) => () => trial(1000 * rate + i + 1, rate))));
  for (const [n, rate] of rates.entries()) {
    const list = all.slice(n * runs, (n + 1) * runs);
    const wrong = list.flatMap((r) => r.wrong);
    bad += wrong.length;
    console.log(`| ${rate * 100}% | ${sum(list, 'calls')} | ${sum(list, 'retries')} | ${sum(list, 'kills')} | ${list.filter((r) => r.status !== 'running').length} of ${runs} | ${sum(list, 'published')} | ${sum(list, 'held')} | ${sum(list, 'dropped')} | ${wrong.length} |`);
    for (const w of wrong) console.log(`  Broken: ${w}`);
  }
  console.log('\nThe promises: every run ends; and nothing is published that breaks a written rule, failed a rehearsal, or was approved by a reviewer without a licence.');
  process.exitCode = bad ? 1 : 0;
}

if (process.argv[2] === 'worker') await worker(process.argv[3], process.argv[4]);
else await main();
