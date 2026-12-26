// Runs named steps so that finished work is never repeated. If the process dies
// halfway, resuming the run replays saved outputs and continues from the gap.

import { AsyncLocalStorage } from 'node:async_hooks';
import { ModelError } from '../llm.js';

export class RunStopped extends Error {
  constructor(message) {
    super(message);
    this.name = 'RunStopped';
  }
}

const MAX_BACKOFF_MS = 20_000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// The step or drill being worked on, so that each trace entry says where it
// belongs even when several drills are built at once.
const place = new AsyncLocalStorage();
// Things that really happened again when they repeat. Everything else is a
// decision, and resuming a run makes the same decisions a second time.
const ALWAYS_LOG = new Set(['model', 'retry', 'error', 'resumed']);

export class Runner {
  constructor({ db, runId, llm, now = Date.now, attempts = 4, backoffMs = 2000, sleep = wait }) {
    Object.assign(this, { db, runId, llm, now, attempts, backoffMs, sleep, cancelled: false });
    this.before = new Map();
    for (const e of db.events(runId)) {
      const key = `${e.agent}|${e.kind}|${e.text}`;
      this.before.set(key, (this.before.get(key) ?? 0) + 1);
    }
  }

  cancel() {
    this.cancelled = true;
  }

  log(agent, kind, text, data) {
    const key = `${agent}|${kind}|${text}`;
    const earlier = this.before.get(key);
    if (earlier && !ALWAYS_LOG.has(kind)) {
      this.before.set(key, earlier - 1);
      return;
    }
    this.db.addEvent(this.runId, { at: this.now(), agent, step: place.getStore(), kind, text, data });
  }

  within(name, work) {
    return place.run(name, work);
  }

  // Tries again after temporary failures, waiting longer each time.
  async retrying(agent, work, failed) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await work();
      } catch (error) {
        failed(error);
        if (!(error instanceof ModelError) || !error.retry) throw error;
        const attempts = error.patient ? this.attempts * 3 : this.attempts;
        if (attempt >= attempts) {
          error.retry = false; // tried enough, so nothing further out should start over
          throw error;
        }
        const pause = Math.max(error.waitMs, Math.min(MAX_BACKOFF_MS, this.backoffMs * 2 ** (attempt - 1)) * (1 + Math.random() / 2));
        this.log(agent, 'retry', `${error.message} Trying again in ${(pause / 1000).toFixed(1)}s (attempt ${attempt + 1} of ${attempts}).`);
        await this.sleep(pause);
      }
    }
  }

  async step(key, agent, work) {
    const saved = this.db.step(this.runId, key);
    if (saved?.status === 'done') return saved.output;
    return this.within(key, async () => {
      try {
        return await this.retrying(agent, async () => {
          this.db.startStep(this.runId, key, agent, this.now());
          const output = await work();
          this.db.finishStep(this.runId, key, this.now(), output);
          return output;
        }, (error) => this.db.failStep(this.runId, key, this.now(), error.message));
      } catch (error) {
        this.log(agent, 'error', error.message);
        throw error;
      }
    });
  }

  // Every model call in a run goes through here, so the budget cannot be missed.
  // Calls already in flight when the limit is reached are allowed to finish.
  // One call is retried, not the whole step: a rehearsal is about ten calls in a
  // row, and on a bad day they would almost never all succeed first time.
  ask(agent, purpose, call) {
    return this.retrying(agent, async () => {
      if (this.cancelled) throw new RunStopped('The operator stopped this run.');
      const run = this.db.run(this.runId);
      if (run.cost >= run.budget) throw new RunStopped(`This run reached its $${run.budget.toFixed(2)} budget.`);
      const answer = await call(this.llm);
      this.db.addCost(this.runId, answer.cost);
      this.log(agent, 'model', purpose, { model: answer.model, tokens: answer.tokens, cost: answer.cost, ms: answer.ms });
      return answer;
    }, (error) => {
      if (error.cost) this.db.addCost(this.runId, error.cost);
    });
  }
}

// Runs tasks a few at a time and keeps results in order. The first failure is
// thrown only after running tasks settle, so no work is left dangling.
export async function inBatches(limit, tasks) {
  const results = new Array(tasks.length);
  let next = 0;
  let failure = null;
  const worker = async () => {
    while (next < tasks.length && !failure) {
      const i = next++;
      try {
        results[i] = await tasks[i]();
      } catch (error) {
        failure ??= error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  if (failure) throw failure;
  return results;
}
