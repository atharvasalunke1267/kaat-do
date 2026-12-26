// npm run load: how many people can practise at once on one server process?
//
// The real server runs in its own process and gets real practice calls. A
// stand-in answers for the AI after exactly 0.8 seconds, so anything above that
// is time our own code added. Nobody stops to think between replies, which makes
// each simulated person busier than a real one.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Call } from '../public/call.js';
import { BUILT_IN } from '../public/engine/script.js';
import { startStandIn } from './stand-in.js';

const SERVER = fileURLToPath(new URL('../server.js', import.meta.url));
const LEVELS = process.argv.slice(2).map(Number).filter(Boolean);
const AI_MS = 800;
const REPLIES = ['Who are you?', 'Which office is this?', 'I am scared, what should I do?', 'Yes sir', 'Why me?'];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function level(people) {
  const folder = mkdtempSync(join(tmpdir(), 'kaat-do-load-'));
  const api = await startStandIn({ latencyMs: AI_MS });
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  const base = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env, PORT: String(port), DB_PATH: join(folder, 'load.db'), ANTHROPIC_API_KEY: 'stand-in', ANTHROPIC_BASE_URL: api.url,
    PROXY_HOPS: '1', DAILY_TURN_LIMIT: '1000000',
  };
  const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', SERVER], { env, stdio: 'ignore' });
  while (!(await fetch(`${base}/healthz`).then((r) => r.ok, () => false))) await pause(50);

  const extra = [];
  const failures = {};
  class LoadCall extends Call {
    async askAi(...args) {
      try {
        return await this.send(...args);
      } catch (error) {
        const why = error.cause?.code ?? error.message;
        failures[why] = (failures[why] ?? 0) + 1;
        throw error;
      }
    }

    async send(branches, reply) {
      const started = performance.now();
      const res = await fetch(`${base}/api/turn`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': this.address },
        body: JSON.stringify({
          drill: this.drill.id, lang: this.lang, reply, history: this.turns.map(({ role, text }) => ({ role, text })),
          branches: Object.fromEntries(Object.entries(branches).map(([k, { stage, tactic }]) => [k, { stage, tactic }])),
        }),
      });
      if (!res.ok) throw new Error(`The server answered ${res.status}`);
      const turn = await res.json();
      extra.push(performance.now() - started - AI_MS);
      return turn;
    }
  }

  const started = performance.now();
  await Promise.all(Array.from({ length: people }, async (_, i) => {
    await pause(Math.random() * AI_MS);
    const call = new LoadCall({ drill: BUILT_IN[i % BUILT_IN.length], lang: ['en', 'hinglish', 'hi'][i % 3], ai: true, seed: i + 1, delay: 0 });
    call.address = `10.${i >> 16}.${(i >> 8) & 255}.${i & 255}`;
    for (const reply of REPLIES) if (!call.outcome) await call.reply(reply);
  }));
  const seconds = (performance.now() - started) / 1000;

  server.kill('SIGKILL');
  await api.close();
  await pause(100);
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  extra.sort((a, b) => a - b);
  const at = (q) => `${Math.max(0, Math.round(extra[Math.floor(q * (extra.length - 1))]))} ms`;
  if (Object.keys(failures).length) console.log(`  Failures: ${JSON.stringify(failures)}`);
  return [people, extra.length, Object.values(failures).reduce((n, x) => n + x, 0), Math.round(extra.length / seconds), at(0.5), at(0.95)];
}

console.warn = () => {}; // the call logs each failure too, and we count them here
console.log(`One server process. The stand-in AI takes ${AI_MS} ms for every answer; the last two columns are the time our code added.\n`);
console.log('| People at once | Replies answered | Failed | Per second | Added, median | Added, 95th percentile |');
console.log('|---|---|---|---|---|---|');
for (const people of LEVELS.length ? LEVELS : [100, 500]) console.log(`| ${(await level(people)).join(' | ')} |`);
