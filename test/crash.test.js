// Kills the real server in the middle of a run, twice, and starts it again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/factory/db.js';
import { startStandIn } from '../scripts/stand-in.js';
import { giveLicence } from './helpers/factory.js';

const SERVER = fileURLToPath(new URL('../server.js', import.meta.url));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(check, what, ms = 20_000) {
  for (const end = Date.now() + ms; Date.now() < end; await pause(25)) {
    const value = await check();
    if (value) return value;
  }
  throw new Error(`Timed out waiting for ${what}`);
}

test('a killed server carries on from its last finished step', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'kaat-do-crash-'));
  const path = join(folder, 'factory.db');
  const api = await startStandIn({ latencyMs: 25 });
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  const base = `http://127.0.0.1:${port}`;
  let child;
  t.after(async () => {
    child?.kill('SIGKILL');
    await api.close();
    await pause(100);
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  const seeded = openDb(path);
  giveLicence(seeded);
  seeded.close();

  const boot = async () => {
    const env = { ...process.env, PORT: String(port), DB_PATH: path, ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: api.url, OPERATOR_KEY: 'k' };
    child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', SERVER], { env, stdio: 'ignore' });
    await until(() => fetch(`${base}/healthz`).then((r) => r.ok, () => false), 'the server to start');
  };
  const kill = () => new Promise((r) => { child.once('exit', r); child.kill('SIGKILL'); });

  await boot();
  const started = await fetch(`${base}/api/factory/runs`, { method: 'POST', headers: { authorization: 'Bearer k', 'content-type': 'application/json' }, body: '{"exam":false}' });
  assert.equal(started.status, 202);
  const { id } = await started.json();

  await until(() => api.count('localiser') >= 1, 'the localisers to begin');
  await kill();
  const writersBefore = api.count('writer');
  await boot();
  await until(() => api.count('reviewer') >= 1, 'the reviewer to begin');
  await kill();
  await boot();
  const run = await until(async () => {
    const detail = await (await fetch(`${base}/api/factory/runs/${id}`)).json();
    return detail.run.status !== 'running' && detail;
  }, 'the run to finish');

  assert.equal(run.run.status, 'done', run.run.note);
  assert.equal(run.run.resumes, 2);
  assert.equal(run.run.note, '2 published');
  assert.equal(api.count('scout'), 1, 'the search was not repeated');
  assert.equal(api.count('analyst'), 1);
  assert.ok(api.count('writer') <= writersBefore + 2, 'only writers cut off in the middle ran again');
  const resumed = run.events.filter((e) => e.kind === 'resumed');
  assert.equal(resumed.length, 2);
  assert.match(resumed[1].text, /Carrying on with \d+ finished steps kept/);
  const decisions = run.events.filter((e) => e.kind === 'chosen').map((e) => e.text);
  assert.equal(new Set(decisions).size, decisions.length, 'no decision is written down twice');
});
