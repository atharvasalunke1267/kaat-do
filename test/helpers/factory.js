// Shared set-up: a factory wired to scripts/stand-in.js through the real SDK.

import Anthropic from '@anthropic-ai/sdk';
import { openDb } from '../../lib/factory/db.js';
import { Factory } from '../../lib/factory/factory.js';
import { FLAWS, reviewerId } from '../../lib/factory/licence.js';
import { Breaker, Llm } from '../../lib/llm.js';
import { startStandIn } from '../../scripts/stand-in.js';

export const REVIEWER = reviewerId('stand-in');

export function giveLicence(db) {
  for (let i = 0; i < 30; i++) {
    db.addReviewerTest({ runId: 'before', key: `k${i}`, reviewer: REVIEWER, drill: 'd', flaw: FLAWS[i % FLAWS.length].id, caught: true, at: 1 });
  }
}

// Passes a fault on to the same request at most twice. Calls arrive in a
// different order on a slow computer, and without this one request could fail
// every try by bad luck, which is a real failure and not a temporary one.
export function temporary(fault) {
  const hits = new Map();
  return (call) => {
    const bad = fault(call);
    if (!bad) return null;
    const key = `${call.agent} ${JSON.stringify(call.body.messages)}`;
    hits.set(key, (hits.get(key) ?? 0) + 1);
    return hits.get(key) <= 2 ? bad : null;
  };
}

export async function setup(t, { standIn = {}, factory = {}, licensed = true, db = openDb(), timeout = 15_000 } = {}) {
  const api = await startStandIn(standIn);
  t.after(() => api.close());
  const llm = new Llm({
    client: new Anthropic({ apiKey: 'test', baseURL: api.url, maxRetries: 0, timeout }),
    breaker: new Breaker({ coolMs: 5 }),
  });
  if (licensed) giveLicence(db);
  const f = new Factory({ db, llm, runnerOptions: { backoffMs: 1 }, ...factory });
  const go = async (trigger = 'operator') => {
    const id = f.start(trigger);
    await f.work;
    return { ...db.run(id), events: db.events(id) };
  };
  return { api, db, factory: f, go };
}

export const status = (db) => Object.fromEntries(db.drills().map((d) => [d.id, d.status]));
export const said = (run, pattern) => run.events.some((e) => pattern.test(e.text));
