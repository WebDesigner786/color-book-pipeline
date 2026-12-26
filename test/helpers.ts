import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TestContext } from 'node:test';
import { createWorld } from '../src/mock/world.ts';
import type { WorldOptions } from '../src/mock/world.ts';
import { delivery, orderPayload } from '../src/mock/shop.ts';
import type { OrderSpec } from '../src/mock/shop.ts';
import { SAMPLES } from '../src/samples.ts';
import { JobStore } from '../src/store/jobs.ts';
import type { State } from '../src/store/jobs.ts';

const tmp = fileURLToPath(new URL('../tmp/test/', import.meta.url));

export async function world(t: TestContext, options: Omit<WorldOptions, 'dir'> = {}) {
  mkdirSync(tmp, { recursive: true });
  const dir = mkdtempSync(join(tmp, 'w-'));
  const w = await createWorld({ dir, ...options });
  const extra: JobStore[] = [];
  t.after(async () => {
    extra.forEach((s) => s.close());
    await w.close();
    rmSync(dir, { recursive: true, force: true });
  });
  /** A second connection to the same database, like another process. */
  const reopen = () => {
    const store = new JobStore(join(dir, 'jobs.sqlite'));
    extra.push(store);
    return store;
  };
  return Object.assign(w, { dir, reopen });
}

export type World = Awaited<ReturnType<typeof world>>;

export const order = (orderId = 7001, lineId = 8001): OrderSpec => ({ orderId, lines: [{ lineId, child: SAMPLES[0]!.child }] });

export const KEY = 'demo-shop.myshopify.com:7001:8001';

export async function pay(w: World, spec: OrderSpec = order(), webhookId = `wh-${spec.orderId}`) {
  w.shop.addOrder(spec);
  return w.post('/webhooks/shopify', delivery(orderPayload(spec), webhookId));
}

/** Steps the worker (moving the clock between rounds) until the job reaches the state. */
export async function until(w: World, state: State, key = KEY, worker = w.worker) {
  for (let i = 0; i < 60; i++) {
    if (w.store.get(key)?.state === state) return;
    if (!(await worker.step())) w.wait(30_000);
  }
  throw new Error(`Job is ${w.store.get(key)?.state}, not ${state}`);
}
