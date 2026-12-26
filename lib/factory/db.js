// All durable state, in one SQLite file. A run can be killed at any moment and
// picked up again from its last finished step.

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY, trigger TEXT NOT NULL, status TEXT NOT NULL, started_at INTEGER NOT NULL,
  ended_at INTEGER, cost REAL NOT NULL DEFAULT 0, budget REAL NOT NULL, resumes INTEGER NOT NULL DEFAULT 0, note TEXT
);
CREATE TABLE IF NOT EXISTS steps (
  run_id TEXT NOT NULL, key TEXT NOT NULL, agent TEXT NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL,
  started_at INTEGER NOT NULL, ended_at INTEGER, output TEXT, error TEXT, PRIMARY KEY (run_id, key)
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL, at INTEGER NOT NULL, agent TEXT NOT NULL,
  step TEXT, kind TEXT NOT NULL, text TEXT NOT NULL, data TEXT
);
CREATE INDEX IF NOT EXISTS events_by_run ON events (run_id, id);
CREATE TABLE IF NOT EXISTS drills (
  id TEXT PRIMARY KEY, status TEXT NOT NULL, run_id TEXT NOT NULL, created_at INTEGER NOT NULL,
  spec TEXT NOT NULL, review TEXT, note TEXT, approved_by TEXT
);
CREATE TABLE IF NOT EXISTS results (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, drill TEXT NOT NULL, lang TEXT NOT NULL,
  outcome TEXT NOT NULL, seconds INTEGER NOT NULL, doors INTEGER NOT NULL, strongest TEXT, team TEXT
);
CREATE INDEX IF NOT EXISTS results_by_team ON results (team);
CREATE TABLE IF NOT EXISTS lessons (text TEXT PRIMARY KEY, times INTEGER NOT NULL, last_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reviewer_tests (
  run_id TEXT NOT NULL, key TEXT NOT NULL, reviewer TEXT NOT NULL, drill TEXT NOT NULL, flaw TEXT,
  caught INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (run_id, key)
);
CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY, run_id TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL,
  request TEXT NOT NULL, verdict TEXT, note TEXT, approved_by TEXT
);
CREATE TABLE IF NOT EXISTS live_spend (day TEXT PRIMARY KEY, cost REAL NOT NULL);`;

export function openDb(path = ':memory:') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;');
  db.exec(SCHEMA);

  const cache = new Map();
  const sql = (text) => cache.get(text) ?? cache.set(text, db.prepare(text)).get(text);
  const json = (row, ...keys) => row && { ...row, ...Object.fromEntries(keys.map((k) => [k, row[k] === null ? null : JSON.parse(row[k])])) };

  return {
    close: () => db.close(),

    createRun: ({ id, trigger, budget, at }) => sql('INSERT INTO runs (id, trigger, status, started_at, budget) VALUES (?, ?, \'running\', ?, ?)').run(id, trigger, at, budget),
    run: (id) => sql('SELECT * FROM runs WHERE id = ?').get(id),
    runs: (limit = 20) => sql('SELECT * FROM runs ORDER BY started_at DESC, rowid DESC LIMIT ?').all(limit),
    unfinishedRuns: () => sql("SELECT * FROM runs WHERE status = 'running' ORDER BY started_at").all(),
    endRun: (id, status, at, note = null) => sql('UPDATE runs SET status = ?, ended_at = ?, note = ? WHERE id = ?').run(status, at, note, id),
    markResumed: (id) => sql('UPDATE runs SET resumes = resumes + 1 WHERE id = ?').run(id),
    addCost: (id, cost) => sql('UPDATE runs SET cost = cost + ? WHERE id = ?').run(cost, id),
    spentSince: (at) => sql('SELECT COALESCE(SUM(cost), 0) AS total FROM runs WHERE started_at >= ?').get(at).total,

    step: (runId, key) => json(sql('SELECT * FROM steps WHERE run_id = ? AND key = ?').get(runId, key), 'output'),
    steps: (runId) => sql('SELECT key, agent, status, attempts, started_at, ended_at, error FROM steps WHERE run_id = ? ORDER BY started_at, rowid').all(runId),
    startStep: (runId, key, agent, at) =>
      sql(`INSERT INTO steps (run_id, key, agent, status, attempts, started_at) VALUES (?, ?, ?, 'running', 1, ?)
           ON CONFLICT (run_id, key) DO UPDATE SET status = 'running', attempts = attempts + 1, error = NULL`).run(runId, key, agent, at),
    finishStep: (runId, key, at, output) => sql("UPDATE steps SET status = 'done', ended_at = ?, output = ? WHERE run_id = ? AND key = ?").run(at, JSON.stringify(output ?? null), runId, key),
    failStep: (runId, key, at, error) => sql("UPDATE steps SET status = 'failed', ended_at = ?, error = ? WHERE run_id = ? AND key = ?").run(at, error, runId, key),

    // `step` is the step it happened in, or the drill it belongs to if it was between steps.
    addEvent: (runId, { at, agent, step = null, kind, text, data }) => sql('INSERT INTO events (run_id, at, agent, step, kind, text, data) VALUES (?, ?, ?, ?, ?, ?, ?)').run(runId, at, agent, step, kind, text, data ? JSON.stringify(data) : null),
    // From runs that finished: an exam that was cut short says little about a model.
    lastModel: (agent) => sql("SELECT json_extract(e.data, '$.model') AS model FROM events e JOIN runs r ON r.id = e.run_id WHERE e.agent = ? AND e.kind = 'model' AND r.status IN ('done', 'partial') ORDER BY e.id DESC LIMIT 1").get(agent)?.model,
    events: (runId, after = 0) => sql('SELECT * FROM events WHERE run_id = ? AND id > ? ORDER BY id').all(runId, after).map((e) => json(e, 'data')),

    // `approvedBy` is a reviewer's id, "person", or null if nobody has approved it.
    saveDrill: ({ id, status, runId, at, spec, review, note = null, approvedBy = null }) =>
      sql(`INSERT INTO drills (id, status, run_id, created_at, spec, review, note, approved_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET status = excluded.status, spec = excluded.spec, review = excluded.review, note = excluded.note, approved_by = excluded.approved_by`).run(id, status, runId, at, JSON.stringify(spec), JSON.stringify(review ?? null), note, approvedBy),
    drill: (id) => json(sql('SELECT * FROM drills WHERE id = ?').get(id), 'spec', 'review'),
    drills: () => sql('SELECT * FROM drills ORDER BY created_at DESC, rowid DESC').all().map((d) => json(d, 'spec', 'review')),
    setDrillStatus: (id, status, note, approvedBy) => sql('UPDATE drills SET status = ?, note = ?, approved_by = ? WHERE id = ?').run(status, note, approvedBy, id),
    recallDrills: (reviewer, note) => sql("UPDATE drills SET status = 'held', approved_by = NULL, note = ? WHERE status = 'published' AND approved_by = ? RETURNING id").all(note, reviewer).map((d) => d.id),

    addResult: (r, at) => sql('INSERT INTO results (at, drill, lang, outcome, seconds, doors, strongest, team) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(at, r.drill, r.lang, r.outcome, r.seconds, r.doors, r.strongest, r.team),
    teamResults: (team) => sql('SELECT outcome, seconds, doors, strongest FROM results WHERE team = ? ORDER BY id').all(team),
    tacticWins: () => Object.fromEntries(sql('SELECT strongest, COUNT(*) AS n FROM results WHERE strongest IS NOT NULL GROUP BY strongest').all().map((r) => [r.strongest, r.n])),
    // What the factory has learned from its own mistakes. Fed back to the writer.
    addLessons: (texts, at) => texts.forEach((text) => sql('INSERT INTO lessons (text, times, last_at) VALUES (?, 1, ?) ON CONFLICT (text) DO UPDATE SET times = times + 1, last_at = excluded.last_at').run(text.slice(0, 240), at)),
    lessons: (limit) => sql('SELECT text FROM lessons ORDER BY times DESC, last_at DESC LIMIT ?').all(limit).map((l) => l.text),

    // Keyed by run and step, so replaying a step after a crash cannot count it twice.
    addReviewerTest: (t) => sql('INSERT OR REPLACE INTO reviewer_tests (run_id, key, reviewer, drill, flaw, caught, at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(t.runId, t.key, t.reviewer, t.drill, t.flaw, t.caught ? 1 : 0, t.at),
    reviewerTests: (reviewer, limit) => sql('SELECT flaw, caught FROM reviewer_tests WHERE reviewer = ? AND flaw IS NOT NULL ORDER BY at DESC, rowid DESC LIMIT ?').all(reviewer, limit),
    reviewerControls: (reviewer, limit) => sql('SELECT drill, caught FROM reviewer_tests WHERE reviewer = ? AND flaw IS NULL ORDER BY at DESC, rowid DESC LIMIT ?').all(reviewer, limit),
    flawUses: (reviewer) => Object.fromEntries(sql('SELECT flaw, COUNT(*) AS n FROM reviewer_tests WHERE reviewer = ? AND flaw IS NOT NULL GROUP BY flaw').all(reviewer).map((r) => [r.flaw, r.n])),

    // The refund example keeps one day of requests, so a new batch replaces the last.
    saveRefund: ({ id, runId, at, status, request, verdict, note, approvedBy }) => sql('INSERT OR REPLACE INTO refunds (id, run_id, at, status, request, verdict, note, approved_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, runId, at, status, JSON.stringify(request), JSON.stringify(verdict), note, approvedBy),
    refund: (id) => json(sql('SELECT * FROM refunds WHERE id = ?').get(id), 'request', 'verdict'),
    refunds: () => sql('SELECT * FROM refunds ORDER BY CAST(substr(id, 2) AS INTEGER)').all().map((r) => json(r, 'request', 'verdict')),
    setRefundStatus: (id, status, note, approvedBy) => sql('UPDATE refunds SET status = ?, note = ?, approved_by = ? WHERE id = ?').run(status, note, approvedBy, id),
    recallRefunds: (checker, note) => sql("UPDATE refunds SET status = 'waiting', approved_by = NULL, note = ? WHERE status = 'approved' AND approved_by = ? RETURNING id").all(note, checker).map((r) => r.id),

    addLiveSpend: (day, cost) => sql('INSERT INTO live_spend (day, cost) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET cost = cost + excluded.cost').run(day, cost),
    liveSpend: (day) => sql('SELECT cost FROM live_spend WHERE day = ?').get(day)?.cost ?? 0,

    resultCount: () => sql('SELECT COUNT(*) AS n FROM results').get().n,
  };
}
