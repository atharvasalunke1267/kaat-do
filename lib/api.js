// Every API route. The browser sends IDs and the conversation, never a prompt,
// so none of this can be reused as a general-purpose chatbot.

import { z } from 'zod';
import { MAX_MOVES, REPLY_TYPES } from '../public/engine/engine.js';
import { redact } from '../public/engine/redact.js';
import { OUTCOMES } from '../public/engine/report.js';
import { BUILT_IN, hookLine, LANGS } from '../public/engine/script.js';
import { TACTICS } from '../public/engine/tactics.js';
import { speak } from './caller.js';
import { checkSpec } from './factory/drill.js';
import { CannotStart } from './factory/factory.js';
import { licence, reviewerId } from './factory/licence.js';
import { refundCheckerId, refundLicence } from './refunds/refunds.js';
import { HttpError, isOperator, makeLimiter, readJson, sameOrigin, send, visitorOf } from './http.js';
import { aiEnabled, MODEL, ModelError, onFreeTier } from './llm.js';

const Branch = z.object({ stage: z.enum(['officer', 'pressure', 'demand']), tactic: z.enum(TACTICS) });

const TurnRequest = z.object({
  drill: z.string().max(60),
  lang: z.enum(LANGS),
  branches: z.object(Object.fromEntries(REPLY_TYPES.map((t) => [t, Branch]))),
  history: z
    .array(z.object({ role: z.enum(['caller', 'you']), text: z.string().min(1).max(600) }))
    .min(1)
    .max(MAX_MOVES * 2)
    .refine((h) => h.length % 2 === 1 && h.every((x, i) => x.role === (i % 2 ? 'you' : 'caller')), 'history must alternate and end with the caller'),
  reply: z.string().trim().min(1).max(400),
});

const TEAM = /^[a-z0-9]{12}$/;
const ResultRequest = z.object({
  drill: z.string().max(60),
  lang: z.enum(LANGS),
  outcome: z.enum(OUTCOMES),
  seconds: z.number().int().min(0).max(3600),
  doors: z.number().int().min(0).max(MAX_MOVES),
  strongest: z.enum(TACTICS).nullable(),
  team: z.string().regex(TEAM).nullable(),
});

// Below this many results a group's totals could point at one person.
const MIN_GROUP = 5;
const LATENCY_WINDOW = 200;
const isRefundRun = (run) => run.trigger.startsWith('refund');

const at = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? null;
const sorted = (xs) => [...xs].sort((a, b) => a - b);

export function createApi({ db, factory, live, config, now = Date.now }) {
  const allowTurn = makeLimiter({ perVisitor: 60, perDay: config.dailyTurns, now });
  const allowResult = makeLimiter({ perVisitor: 20, perDay: 5000, now });
  const recent = []; // the last few live replies: { ms, ok }
  const aiOn = () => aiEnabled() && !config.standIn && !onFreeTier();

  const findDrill = (id) => {
    const made = db.drill(id);
    return BUILT_IN.find((d) => d.id === id) ?? (made?.status === 'published' ? made.spec : null);
  };
  const parse = async (schema, req) => {
    const result = schema.safeParse(await readJson(req));
    if (!result.success) throw new HttpError(400, 'The request was not valid.');
    return result.data;
  };
  const operatorOnly = (req) => {
    if (!isOperator(req, config.operatorKey)) throw new HttpError(403, 'Only the operator can do this.');
  };

  async function turn(req, res) {
    if (!aiOn()) throw new HttpError(503, 'No AI is connected.');
    const { drill: id, lang, branches, history, reply } = await parse(TurnRequest, req);
    const drill = findDrill(id);
    if (!drill) throw new HttpError(404, 'That drill does not exist.');
    if (history[0].text !== hookLine(drill, lang)) throw new HttpError(400, 'The request was not valid.');
    if (!allowTurn(visitorOf(req, config.proxyHops))) throw new HttpError(429, 'Too many calls. Try again later.');
    const day = new Date(now()).toISOString().slice(0, 10);
    if (db.liveSpend(day) >= config.liveBudget) throw new HttpError(503, 'The AI caller is resting until tomorrow.');

    const started = now();
    const note = (ok) => {
      recent.push({ ms: now() - started, ok });
      if (recent.length > LATENCY_WINDOW) recent.shift();
    };
    try {
      // The browser already hides private details. This is the second check.
      const answer = await speak({
        drill, lang, branches,
        history: history.map((h) => (h.role === 'you' ? { ...h, text: redact(h.text).text } : h)),
        reply: redact(reply).text,
      }, live);
      db.addLiveSpend(day, answer.cost);
      note(true);
      return send(res, 200, answer.turn);
    } catch (error) {
      if (error.cost) db.addLiveSpend(day, error.cost);
      note(false);
      if (!(error instanceof ModelError)) throw error;
      console.warn(`AI caller unavailable: ${error.message}`);
      throw new HttpError(503, 'The AI caller is unavailable.');
    }
  }

  async function addResult(req, res) {
    const result = await parse(ResultRequest, req);
    if (!findDrill(result.drill)) throw new HttpError(404, 'That drill does not exist.');
    if (!allowResult(visitorOf(req, config.proxyHops))) throw new HttpError(429, 'Too many results. Try again later.');
    db.addResult(result, now());
    send(res, 201, { ok: true });
  }

  function team(req, res, code) {
    if (!TEAM.test(code)) throw new HttpError(404, 'That group does not exist.');
    const rows = db.teamResults(code);
    if (rows.length < MIN_GROUP) return send(res, 200, { count: rows.length, needed: MIN_GROUP });
    const tactics = {};
    for (const r of rows) if (r.strongest) tactics[r.strongest] = (tactics[r.strongest] ?? 0) + 1;
    send(res, 200, {
      count: rows.length,
      needed: MIN_GROUP,
      outcomes: Object.fromEntries(OUTCOMES.map((o) => [o, rows.filter((r) => r.outcome === o).length])),
      medianSeconds: at(sorted(rows.map((r) => r.seconds)), 0.5),
      tactics,
    });
  }

  // A site with no key of its own shows the record of the reviewer that did the
  // saved runs.
  const modelOf = (agent) => {
    if (config.standIn) return 'stand-in';
    return (!aiEnabled() && db.lastModel(agent)) || MODEL;
  };

  function overview(req, res) {
    const model = modelOf('reviewer');
    const good = sorted(recent.filter((r) => r.ok).map((r) => r.ms));
    send(res, 200, {
      ai: aiEnabled(),
      standIn: config.standIn,
      model,
      operator: isOperator(req, config.operatorKey),
      running: factory.current?.runId ?? null,
      budget: { run: config.runBudget, day: config.dailyBudget, spentToday: factory.spentToday() },
      schedule: { everyHours: config.everyHours, nextAt: factory.nextAt() },
      licence: licence(db, reviewerId(model)),
      live: { replies: recent.length, failed: recent.filter((r) => !r.ok).length, p50: at(good, 0.5), p95: at(good, 0.95) },
      results: { count: db.resultCount(), wins: db.tacticWins() },
      lessons: db.lessons(8),
      runs: db.runs(60).filter((r) => !isRefundRun(r)).slice(0, 15),
      drills: db.drills().map(({ spec, review, ...d }) => ({
        id: d.id, status: d.status, note: d.note, runId: d.run_id, createdAt: d.created_at, review,
        approvedBy: d.approved_by && (d.approved_by === 'person' ? 'person' : 'reviewer'),
        title: spec.title, caller: spec.caller, brief: spec.brief, lead: spec.lead, sources: spec.sources,
      })),
    });
  }

  function runDetail(req, res, id, url) {
    const run = db.run(id);
    if (!run) throw new HttpError(404, 'That run does not exist.');
    send(res, 200, { run, steps: db.steps(id), events: db.events(id, Number(url.searchParams.get('after')) || 0) });
  }

  // Full drafts can contain the very mistakes the checks exist to stop, so only
  // the operator may read them.
  function drillDetail(req, res, id) {
    const drill = db.drill(id);
    if (!drill || (drill.status !== 'published' && !isOperator(req, config.operatorKey))) throw new HttpError(404, 'That drill does not exist.');
    send(res, 200, { id, status: drill.status, spec: drill.spec, review: drill.review, note: drill.note });
  }

  const startRun = (triggers) => async (req, res) => {
    operatorOnly(req);
    const { exam } = await parse(z.object({ exam: z.boolean() }), req);
    if (!aiEnabled()) throw new HttpError(503, 'No AI is connected, so the factory cannot run.');
    try {
      send(res, 202, { id: factory.start(exam ? triggers.exam : triggers.work) });
    } catch (error) {
      if (error instanceof CannotStart) throw new HttpError(409, error.message);
      throw error;
    }
  };

  function stopRun(req, res, id) {
    operatorOnly(req);
    if (!factory.stop(id)) throw new HttpError(409, 'That run is not going.');
    send(res, 202, { id });
  }

  async function judgeDrill(req, res, id) {
    operatorOnly(req);
    const { action } = await parse(z.object({ action: z.enum(['publish', 'withdraw']) }), req);
    const drill = db.drill(id);
    if (!drill) throw new HttpError(404, 'That drill does not exist.');
    if (action === 'publish') {
      if (drill.status !== 'held') throw new HttpError(409, 'Only a held drill can be published by hand.');
      if (checkSpec(drill.spec).length) throw new HttpError(409, 'This drill breaks a written rule, so nobody can publish it.');
      db.setDrillStatus(id, 'published', 'Approved by the operator.', 'person');
    } else {
      db.setDrillStatus(id, 'rejected', 'Withdrawn by the operator.', null);
    }
    send(res, 200, { id, status: db.drill(id).status });
  }

  function refunds(req, res) {
    const model = modelOf('clerk');
    const runs = db.runs(60).filter(isRefundRun);
    const last = runs.find((r) => r.trigger === 'refunds');
    const shown = factory.current ? runs.find((r) => r.id === factory.current.runId) : runs[0];
    send(res, 200, {
      ai: aiEnabled(),
      standIn: config.standIn,
      model,
      operator: isOperator(req, config.operatorKey),
      running: factory.current?.runId ?? null,
      licence: refundLicence(db, refundCheckerId(model)),
      batch: last ?? null,
      run: shown ?? null,
      events: shown ? db.events(shown.id) : [],
      requests: db.refunds().map((r) => ({
        id: r.id, status: r.status, note: r.note, verdict: r.verdict && { approve: r.verdict.approve, reason: r.verdict.reason },
        approvedBy: r.approved_by && (r.approved_by === 'person' ? 'person' : 'checker'),
        ...r.request,
      })),
    });
  }

  async function judgeRefund(req, res, id) {
    operatorOnly(req);
    const { action } = await parse(z.object({ action: z.enum(['approve', 'refuse']) }), req);
    const refund = db.refund(id);
    if (!refund) throw new HttpError(404, 'That request does not exist.');
    if (refund.status !== 'waiting') throw new HttpError(409, 'Only a waiting request can be decided by hand.');
    db.setRefundStatus(id, action === 'approve' ? 'approved' : 'refused', `${action === 'approve' ? 'Approved' : 'Refused'} by a person.`, 'person');
    send(res, 200, { id, status: db.refund(id).status });
  }

  const ROUTES = [
    ['GET', /^\/api\/status$/, (req, res) => send(res, 200, { ai: aiOn(), standIn: config.standIn })],
    ['GET', /^\/api\/drills$/, (req, res) => send(res, 200, { drills: db.drills().filter((d) => d.status === 'published').slice(0, 40).map((d) => d.spec) })],
    ['POST', /^\/api\/turn$/, turn],
    ['POST', /^\/api\/results$/, addResult],
    ['GET', /^\/api\/teams\/([^/]+)$/, team],
    ['GET', /^\/api\/factory$/, overview],
    ['GET', /^\/api\/factory\/runs\/([\w-]+)$/, runDetail],
    ['GET', /^\/api\/factory\/drills\/([\w-]+)$/, drillDetail],
    ['POST', /^\/api\/factory\/runs$/, startRun({ exam: 'exam', work: 'operator' })],
    ['POST', /^\/api\/factory\/runs\/([\w-]+)\/stop$/, stopRun],
    ['POST', /^\/api\/factory\/drills\/([\w-]+)$/, judgeDrill],
    ['GET', /^\/api\/refunds$/, refunds],
    ['POST', /^\/api\/refunds\/runs$/, startRun({ exam: 'refund-exam', work: 'refunds' })],
    ['POST', /^\/api\/refunds\/([\w-]+)$/, judgeRefund],
  ];

  return async function handle(req, res, url) {
    try {
      const matches = ROUTES.map(([method, pattern, run]) => ({ method, found: url.pathname.match(pattern), run })).filter((r) => r.found);
      const route = matches.find((r) => r.method === req.method);
      if (!route) throw matches.length ? new HttpError(405, `Use ${matches.map((m) => m.method).join(' or ')}.`) : new HttpError(404, 'There is nothing here.');
      if (req.method === 'POST' && !sameOrigin(req)) throw new HttpError(403, 'Requests from other sites are not allowed.');
      await route.run(req, res, route.found[1] ?? null, url);
    } catch (error) {
      if (!(error instanceof HttpError)) console.error(error);
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 413) res.setHeader('connection', 'close');
      send(res, status, { error: error instanceof HttpError ? error.message : 'Something went wrong.' });
    }
  };
}
