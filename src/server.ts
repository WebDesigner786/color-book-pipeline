// Real start-up: needs a .env file (see .env.example). The demo and tests do not use this.
import { join } from 'node:path';
import { FileOutbox } from './alerts.ts';
import { hasGlyph } from './book/fonts.ts';
import { readConfig } from './config.ts';
import { FileStore } from './files.ts';
import { createApp } from './http/app.ts';
import { HttpLulu } from './lulu/client.ts';
import { DEFAULTS, Worker } from './pipeline/worker.ts';
import { GraphqlFulfiller } from './shopify/fulfil.ts';
import { JobStore } from './store/jobs.ts';

const config = readConfig(process.env);
const now = Date.now;
const store = new JobStore(join(config.dataDir, 'jobs.sqlite'));
const files = new FileStore(join(config.dataDir, 'files'), config.fileUrlSecret, () => config.publicBaseUrl);
const alerts = new FileOutbox(join(config.dataDir, 'outbox', 'alerts.jsonl'));
const worker = new Worker({
  store,
  files,
  alerts,
  now,
  lulu: new HttpLulu(config.lulu),
  fulfiller: new GraphqlFulfiller({
    endpoint: `https://${config.shop.domain}/admin/api/${config.shop.apiVersion}/graphql.json`,
    accessToken: config.shop.accessToken,
  }),
  options: { ...DEFAULTS, contactEmail: config.shop.contactEmail, shippingLevel: config.lulu.shippingLevel },
});

// Deletes what is past its keeping time, and any PDFs a crash left behind after their data was deleted.
// A locked file must not stop the server: the next hour tries again.
function sweep(): void {
  try {
    worker.purge();
  } catch (e) {
    console.error('sweep:', (e as Error).message);
  }
}
sweep();
setInterval(sweep, 60 * 60 * 1000);

createApp({
  store,
  files,
  alerts,
  now,
  shopifySecret: config.shop.secret,
  luluSecret: config.lulu.clientSecret,
  order: {
    shopDomain: config.shop.domain,
    skuPrefix: config.shop.skuPrefix,
    allowTestOrders: config.shop.allowTestOrders,
    fallbackPhone: config.shop.phone,
    hasGlyph,
  },
}).listen(config.port, () => console.log(`Listening on port ${config.port}`));

let busy = false;
setInterval(async () => {
  if (busy) return;
  busy = true;
  try {
    await worker.drain(20);
  } catch (e) {
    console.error('worker:', (e as Error).message);
  } finally {
    busy = false;
  }
}, 2000);
