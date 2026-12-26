// npm run demo: the whole app with canned AI answers. No key and no cost.
// Some calls fail on purpose, so retries show up in the trace. Set DEMO_FAULTS=0
// to turn that off. Stop the server in the middle of a run and start it again to
// see the run carry on. `npm run demo -- --fresh` forgets earlier demo runs.

import { rmSync } from 'node:fs';
import { startStandIn } from './stand-in.js';

const DB = 'data/demo.db';
if (process.argv.includes('--fresh')) for (const end of ['', '-wal', '-shm']) rmSync(DB + end, { force: true });

const rate = Number(process.env.DEMO_FAULTS ?? 0.08);
const FAULTS = [{ status: 429 }, { status: 529 }, { drop: true }, { stop: 'max_tokens' }];

const standIn = await startStandIn({
  latencyMs: () => 300 + Math.random() * 1200,
  fault: () => (Math.random() < rate ? FAULTS[Math.floor(Math.random() * FAULTS.length)] : null),
});

Object.assign(process.env, {
  KAAT_DO_STANDIN: '1',
  ANTHROPIC_BASE_URL: standIn.url,
  ANTHROPIC_API_KEY: 'stand-in',
  DB_PATH: DB,
});
console.log('Stand-in AI: every answer is canned. This shows the machinery, not real results.');
await import('../server.js');
