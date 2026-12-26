// Wires the real app and worker to the mock printer and mock shop, with a clock the caller controls.
import { join } from 'node:path';
import { FileOutbox } from '../alerts.ts';
import { hasGlyph } from '../book/fonts.ts';
import { FileStore } from '../files.ts';
import { createApp } from '../http/app.ts';
import { HttpLulu } from '../lulu/client.ts';
import type { Lulu } from '../lulu/client.ts';
import { DEFAULTS, Worker } from '../pipeline/worker.ts';
import type { WorkerOptions } from '../pipeline/worker.ts';
import { GraphqlFulfiller } from '../shopify/fulfil.ts';
import { JobStore } from '../store/jobs.ts';
import { MockLulu } from './lulu.ts';
import { MockShopify, SHOP, SHOP_SECRET } from './shop.ts';

export interface WorldOptions {
  dir: string;
  options?: Partial<WorkerOptions>;
  /** Lets a test put something between the worker and the printer client. */
  wrapLulu?: (lulu: Lulu) => Lulu;
}

export async function createWorld({ dir, options, wrapLulu }: WorldOptions) {
  let offset = 0;
  const now = () => Date.now() + offset;
  const mock = new MockLulu();
  await mock.start();
  const shop = new MockShopify();
  let appUrl = '';
  const store = new JobStore(join(dir, 'jobs.sqlite'));
  const files = new FileStore(join(dir, 'files'), 'mock-file-secret-that-is-long-enough-1234', () => appUrl);
  const alerts = new FileOutbox(join(dir, 'outbox', 'alerts.jsonl'), now);
  const app = createApp({
    store,
    files,
    alerts,
    now,
    shopifySecret: SHOP_SECRET,
    luluSecret: mock.secret,
    order: { shopDomain: SHOP, skuPrefix: 'COLORBOOK', allowTestOrders: false, fallbackPhone: '+1 555 0199', hasGlyph },
  });
  await new Promise<void>((done) => app.listen(0, '127.0.0.1', done));
  const address = app.address();
  appUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;

  const makeWorker = (jobStore: JobStore = store, lulu?: Lulu) => {
    const client = lulu ?? new HttpLulu({ baseUrl: mock.url, clientKey: 'mock-key', clientSecret: mock.secret });
    return new Worker({
      store: jobStore,
      files,
      alerts,
      now,
      lulu: wrapLulu ? wrapLulu(client) : client,
      fulfiller: new GraphqlFulfiller({ endpoint: 'https://mock.invalid/graphql.json', accessToken: 'mock', fetch: shop.fetch }),
      options: { ...DEFAULTS, contactEmail: 'owner@example.com', ...options },
    });
  };

  return {
    mock,
    shop,
    store,
    files,
    alerts,
    url: appUrl,
    worker: makeWorker(),
    makeWorker,
    now,
    wait: (ms: number) => {
      offset += ms;
    },
    post: async (path: string, message: { body: string; headers: Record<string, string> }) => {
      const response = await fetch(`${appUrl}${path}`, { method: 'POST', body: message.body, headers: message.headers });
      return { status: response.status, body: (await response.json()) as Record<string, any> };
    },
    close: async () => {
      app.closeAllConnections();
      await new Promise<void>((done) => app.close(() => done()));
      await mock.stop();
      store.close();
    },
  };
}
