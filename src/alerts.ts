// Alerts are written to an outbox file. Nothing is sent. They never contain a child's name or an address.
import { appendFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

export interface Alert {
  at: string;
  order: string;
  job: string;
  problem: string;
  todo: string;
}

export interface AlertSink {
  raise(alert: Omit<Alert, 'at'>): void;
}

export class FileOutbox implements AlertSink {
  private file: string;
  private now: () => number;

  constructor(file: string, now: () => number = Date.now) {
    this.file = file;
    this.now = now;
    mkdirSync(dirname(file), { recursive: true });
  }

  /** Never throws: a lost alert must not fail the webhook or stop the worker. */
  raise(alert: Omit<Alert, 'at'>): void {
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      appendFileSync(this.file, `${JSON.stringify({ at: new Date(this.now()).toISOString(), ...alert })}\n`);
    } catch (e) {
      console.error(`alert not written for job ${alert.job} (order ${alert.order}): ${(e as Error).message}`);
    }
  }

  all(): Alert[] {
    if (!existsSync(this.file)) return [];
    return readFileSync(this.file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Alert);
  }
}
