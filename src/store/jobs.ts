// The job store: one row per order line. The primary key is what makes "exactly one book" true.
// SQLite (built into Node). The same SQL runs on other SQLite hosts.
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { BookLine } from '../shopify/order.ts';

export type State =
  | 'queued' | 'rendered' | 'validating' | 'validated' | 'submitting' | 'submitted' | 'shipped'
  | 'fulfilled' | 'rejected' | 'cancelled' | 'dead';

/** States the worker has something to do in. */
const ACTIVE: State[] = ['queued', 'rendered', 'validating', 'validated', 'submitting', 'submitted', 'shipped'];
/** Nothing has been sent to the printer yet, so a cancellation can simply stop the job. */
const BEFORE_PRINT: State[] = ['queued', 'rendered', 'validating', 'validated'];

export interface Job {
  key: string;
  order_gid: string;
  order_name: string;
  line_item_gid: string;
  quantity: number;
  state: State;
  failed_state: State | null;
  attempts: number;
  polls: number;
  next_run_at: number;
  lease_token: string | null;
  lease_until: number;
  child: string | null;
  shipping: string | null;
  reason: string | null;
  pages: number | null;
  interior_sha: string | null;
  cover_sha: string | null;
  interior_validation: number | null;
  cover_validation: number | null;
  submit_tried_at: number | null;
  print_job_id: number | null;
  print_status: string | null;
  tracking: string | null;
  warned: string | null;
  closed_at: number | null;
  created_at: number;
}

export type Patch = Partial<Omit<Job, 'key' | 'lease_token' | 'lease_until'>>;

const list = (states: State[]) => states.map((s) => `'${s}'`).join(',');

export class JobStore {
  private db: DatabaseSync;

  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      PRAGMA secure_delete = ON;
      CREATE TABLE IF NOT EXISTS jobs (
        key TEXT PRIMARY KEY, order_gid TEXT NOT NULL, order_name TEXT NOT NULL, line_item_gid TEXT NOT NULL,
        quantity INTEGER NOT NULL, state TEXT NOT NULL, failed_state TEXT, attempts INTEGER NOT NULL DEFAULT 0,
        polls INTEGER NOT NULL DEFAULT 0, next_run_at INTEGER NOT NULL, lease_token TEXT, lease_until INTEGER NOT NULL DEFAULT 0,
        child TEXT, shipping TEXT, reason TEXT, pages INTEGER, interior_sha TEXT, cover_sha TEXT,
        interior_validation INTEGER, cover_validation INTEGER, submit_tried_at INTEGER, print_job_id INTEGER,
        print_status TEXT, tracking TEXT, warned TEXT, closed_at INTEGER, created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS deliveries (webhook_id TEXT PRIMARY KEY, received_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS cancelled_orders (order_gid TEXT PRIMARY KEY, at INTEGER NOT NULL);
    `);
  }

  close(): void {
    this.db.close();
  }

  private transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  /**
   * Records a delivery and its jobs together, so a crash can never mark a webhook as seen without
   * its jobs. Returns the lines that became new jobs.
   */
  intake(webhookId: string, lines: BookLine[], now: number): { duplicate: boolean; created: Array<{ line: BookLine; state: State }> } {
    return this.transaction(() => {
      const seen = this.db.prepare('INSERT OR IGNORE INTO deliveries VALUES (?, ?)').run(webhookId, now);
      if (seen.changes === 0) return { duplicate: true, created: [] };
      const insert = this.db.prepare(`
        INSERT INTO jobs (key, order_gid, order_name, line_item_gid, quantity, state, next_run_at, child, shipping, reason, closed_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(key) DO NOTHING`);
      const created: Array<{ line: BookLine; state: State }> = [];
      for (const line of lines) {
        const cancelled = this.db.prepare('SELECT 1 FROM cancelled_orders WHERE order_gid = ?').get(line.orderGid);
        const state: State = cancelled ? 'cancelled' : line.rejection ? 'rejected' : 'queued';
        const added = insert.run(
          line.key, line.orderGid, line.orderName, line.lineItemGid, line.quantity, state, now,
          line.child ? JSON.stringify(line.child) : null, line.shipping ? JSON.stringify(line.shipping) : null,
          line.rejection, state === 'queued' ? null : now, now,
        );
        if (added.changes === 1) created.push({ line, state });
      }
      return { duplicate: false, created };
    });
  }

  /**
   * Stops what can still be stopped. Returns jobs that may already be at the printer.
   * Clearing the lease makes a worker that is holding the job lose it before its next write.
   */
  cancelOrder(orderGid: string, now: number): { stopped: number; tooLate: Job[] } {
    return this.transaction(() => {
      this.db.prepare('INSERT OR IGNORE INTO cancelled_orders VALUES (?, ?)').run(orderGid, now);
      const stopped = this.db.prepare(`
        UPDATE jobs SET state = 'cancelled', closed_at = ?, lease_token = NULL, lease_until = 0
        WHERE order_gid = ? AND (state IN (${list(BEFORE_PRINT)}) OR (state = 'submitting' AND submit_tried_at IS NULL)
          OR (state = 'dead' AND submit_tried_at IS NULL))`).run(now, orderGid);
      const tooLate = this.db.prepare(`
        SELECT * FROM jobs WHERE order_gid = ? AND state IN ('submitting','submitted','shipped','fulfilled','dead')`).all(orderGid) as unknown as Job[];
      return { stopped: Number(stopped.changes), tooLate };
    });
  }

  isCancelled(orderGid: string): boolean {
    return this.db.prepare('SELECT 1 FROM cancelled_orders WHERE order_gid = ?').get(orderGid) !== undefined;
  }

  /** Takes the next due job for this worker. Only one worker can hold a job until the lease ends. */
  claim(now: number, leaseMs: number): Job | null {
    const token = randomUUID();
    const row = this.db.prepare(`
      UPDATE jobs SET lease_token = ?, lease_until = ?
      WHERE key = (SELECT key FROM jobs WHERE state IN (${list(ACTIVE)}) AND next_run_at <= ? AND lease_until <= ?
                   ORDER BY next_run_at, created_at, key LIMIT 1)
      RETURNING *`).get(token, now + leaseMs, now, now);
    return (row as unknown as Job | undefined) ?? null;
  }

  /** Writes only if this worker still holds the job. `release` gives the job back. */
  save(job: Job, patch: Patch, release: boolean): boolean {
    const entries = Object.entries(patch);
    const sets = entries.map(([k]) => `${k} = ?`);
    if (release) sets.push('lease_token = NULL', 'lease_until = 0');
    if (!sets.length) return true;
    const done = this.db.prepare(`UPDATE jobs SET ${sets.join(', ')} WHERE key = ? AND lease_token = ?`)
      .run(...entries.map(([, v]) => v), job.key, job.lease_token);
    if (done.changes !== 1) return false;
    Object.assign(job, patch);
    return true;
  }

  get(key: string): Job | null {
    return (this.db.prepare('SELECT * FROM jobs WHERE key = ?').get(key) as unknown as Job | undefined) ?? null;
  }

  all(): Job[] {
    return this.db.prepare('SELECT * FROM jobs ORDER BY created_at, key').all() as unknown as Job[];
  }

  /** A printer notification only asks the worker to look again now. */
  poke(printJobId: number, externalId: string, now: number): boolean {
    return this.db.prepare(`
      UPDATE jobs SET next_run_at = ? WHERE state IN ('submitting','submitted') AND (print_job_id = ? OR key = ?)`)
      .run(now, printJobId, externalId).changes > 0;
  }

  /**
   * Puts a dead job back where it failed. A submit step still looks for an existing print job first.
   * A job that failed while its PDFs were being checked starts again from the render, so the files are
   * made, uploaded and checked anew. That needs the personal data, so it is refused after a delete.
   */
  retryDead(key: string, now: number): boolean {
    return this.db.prepare(`
      UPDATE jobs SET state = CASE WHEN failed_state IN ('rendered','validating') THEN 'queued' ELSE failed_state END,
        interior_validation = CASE WHEN failed_state IN ('rendered','validating') THEN NULL ELSE interior_validation END,
        cover_validation = CASE WHEN failed_state IN ('rendered','validating') THEN NULL ELSE cover_validation END,
        failed_state = NULL, attempts = 0, polls = 0, next_run_at = ?, closed_at = NULL, reason = NULL
      WHERE key = ? AND state = 'dead' AND failed_state IS NOT NULL
        AND (child IS NOT NULL OR failed_state NOT IN ('queued','rendered','validating'))`).run(now, key).changes === 1;
  }

  /** Jobs whose personal data is gone: none of them may still have files. */
  keysWithoutData(): string[] {
    return (this.db.prepare('SELECT key FROM jobs WHERE child IS NULL').all() as Array<{ key: string }>).map((r) => r.key);
  }

  /** Jobs of an order that may still be printed or have been. */
  liveJobs(orderGid: string): Job[] {
    return this.db.prepare(`SELECT * FROM jobs WHERE order_gid = ? AND state NOT IN ('cancelled','rejected')`).all(orderGid) as unknown as Job[];
  }

  /** Removes personal data from finished jobs. The key stays, so a late webhook still cannot make a second book. */
  redact(where: { closedBefore: number } | { orderGid: string } | { all: true }): string[] {
    const [sql, args]: [string, Array<string | number>] =
      'closedBefore' in where ? ['closed_at IS NOT NULL AND closed_at < ?', [where.closedBefore]]
      : 'orderGid' in where ? ['order_gid = ?', [where.orderGid]]
      : ['1 = 1', []];
    const redacted = this.transaction(() => {
      const keys = (this.db.prepare(`SELECT key FROM jobs WHERE (${sql}) AND (child IS NOT NULL OR shipping IS NOT NULL)`).all(...args) as Array<{ key: string }>).map((r) => r.key);
      this.db.prepare(`
        UPDATE jobs SET child = NULL, shipping = NULL,
          state = CASE WHEN state IN (${list(BEFORE_PRINT)}) THEN 'cancelled' ELSE state END, lease_token = NULL, lease_until = 0
        WHERE ${sql}`).run(...args);
      return keys;
    });
    // secure_delete overwrites the database file; the write-ahead log still holds old copies until emptied.
    if (redacted.length) this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    return redacted;
  }
}
