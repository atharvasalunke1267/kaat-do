// Starts, resumes, schedules and stops runs. One run at a time.

import { randomBytes } from 'node:crypto';
import { ModelError } from '../llm.js';
import { runExam } from './licence.js';
import { runRefundExam, runRefunds } from '../refunds/refunds.js';
import { runPipeline } from './pipeline.js';
import { Runner, RunStopped } from './runner.js';

const HOUR = 3_600_000;
const MAX_RESUMES = 3;

export class CannotStart extends Error {}

export class Factory {
  constructor({ db, llm, runBudget = 5, dailyBudget = 10, drillsPerRun = 2, everyHours = 0, askFirst = false, news = null, now = Date.now, runnerOptions = {} }) {
    Object.assign(this, { db, llm, runBudget, dailyBudget, drillsPerRun, everyHours, askFirst, news, now, runnerOptions });
    this.current = null;
    this.work = Promise.resolve();
  }

  spentToday() {
    return this.db.spentSince(this.now() - 24 * HOUR);
  }

  // `trigger` is "operator" or "schedule" for making drills, and "exam" to only test
  // the reviewer. "refunds" and "refund-exam" are the same two for the second job.
  start(trigger) {
    if (this.current) throw new CannotStart('A run is already going.');
    const left = this.dailyBudget - this.spentToday();
    if (left <= 0) throw new CannotStart(`The factory has used its $${this.dailyBudget.toFixed(2)} budget for the last 24 hours.`);
    const at = this.now();
    const id = `${new Date(at).toISOString().slice(0, 16).replace(/[-:T]/g, '')}-${randomBytes(3).toString('hex')}`;
    this.db.createRun({ id, trigger, budget: Math.min(this.runBudget, left), at });
    this.work = this.execute(id);
    return id;
  }

  stop(id) {
    if (this.current?.runId !== id) return false;
    this.current.cancel();
    return true;
  }

  async execute(id) {
    const { db, now } = this;
    const runner = new Runner({ db, runId: id, llm: this.llm, now, ...this.runnerOptions });
    this.current = runner;
    try {
      const run = db.run(id);
      const today = new Date(run.started_at).toLocaleDateString('en-IN', { dateStyle: 'long', timeZone: 'Asia/Kolkata' });
      const jobs = {
        exam: () => runExam(runner, { db }),
        refunds: () => runRefunds(runner, { db, askFirst: this.askFirst }),
        'refund-exam': () => runRefundExam(runner, { db }),
      };
      const makeDrills = () => runPipeline(runner, { db, limit: this.drillsPerRun, today, askFirst: this.askFirst, news: this.news });
      const { status, note } = await (jobs[run.trigger] ?? makeDrills)();
      db.endRun(id, status, now(), note);
    } catch (error) {
      const stopped = error instanceof RunStopped;
      if (!stopped && !(error instanceof ModelError)) console.error(error);
      if (stopped) runner.log('gate', 'stopped', error.message);
      db.endRun(id, stopped ? 'stopped' : 'failed', now(), error.message);
    } finally {
      this.current = null;
    }
  }

  // Called once at start-up. A run still marked "running" was cut off.
  resume() {
    this.work = (async () => {
      for (const run of this.db.unfinishedRuns()) {
        if (run.resumes >= MAX_RESUMES) {
          this.db.endRun(run.id, 'failed', this.now(), `Cut off ${run.resumes + 1} times, so it was given up.`);
          continue;
        }
        this.db.markResumed(run.id);
        const done = this.db.steps(run.id).filter((s) => s.status === 'done').length;
        this.db.addEvent(run.id, { at: this.now(), agent: 'planner', kind: 'resumed', text: `The server restarted. Carrying on with ${done} finished step${done === 1 ? '' : 's'} kept.` });
        await this.execute(run.id);
      }
    })();
    return this.work;
  }

  // When the next scheduled run is due, or null if runs are only started by hand.
  nextAt() {
    if (!this.everyHours) return null;
    const last = this.db.runs(50).find((r) => r.trigger === 'operator' || r.trigger === 'schedule');
    return last ? last.started_at + this.everyHours * HOUR : this.now();
  }

  tick() {
    if (!this.everyHours || this.current || this.now() < this.nextAt()) return;
    try {
      this.start('schedule');
    } catch (error) {
      if (!(error instanceof CannotStart)) throw error;
    }
  }
}
