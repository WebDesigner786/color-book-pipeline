// The whole flow on this computer with a mock printer and a mock shop: npm run demo
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWorld } from './mock/world.ts';
import { delivery, orderPayload } from './mock/shop.ts';
import type { OrderSpec } from './mock/shop.ts';
import { SAMPLES } from './samples.ts';

const dir = fileURLToPath(new URL('../tmp/demo', import.meta.url));
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const world = await createWorld({ dir });
const say = (text: string) => console.log(text);

const orders: OrderSpec[] = SAMPLES.map((s, i) => ({ orderId: 5001 + i, lines: [{ lineId: 9001 + i, child: s.child }] }));
orders.forEach((o) => world.shop.addOrder(o));

say('1. Shopify sends two paid orders. The first one arrives ten times at once.');
const first = delivery(orderPayload(orders[0]!), 'webhook-1');
await Promise.all(Array.from({ length: 10 }, () => world.post('/webhooks/shopify', first)));
await world.post('/webhooks/shopify', delivery(orderPayload(orders[1]!), 'webhook-2'));
const forged = await world.post('/webhooks/shopify', delivery(orderPayload(orders[0]!), 'forged', 'orders/paid', 'wrong secret'));
say(`   jobs: ${world.store.all().length}; a forged delivery got HTTP ${forged.status}`);

say('2. The worker makes the PDFs, has the printer check them and creates the print jobs.');
for (let round = 0; round < 3; round++) {
  await world.worker.drain();
  world.wait(60_000);
}
say(`   print jobs at the (mock) printer: ${world.mock.printJobs.length}`);

say('3. The printer ships and notifies; tracking is stored and the shop line is fulfilled.');
for (const job of world.mock.printJobs) {
  world.mock.setStatus(job.id, 'SHIPPED');
  await world.post('/webhooks/lulu', world.mock.notification(job.id));
}
await world.worker.drain();
for (const job of world.store.all()) say(`   ${job.order_name}: ${job.state}, tracking ${JSON.parse(job.tracking ?? '[]')[0]?.id ?? 'none'}`);

say('4. An order with a name the book cannot print is refused, with an alert.');
await world.post('/webhooks/shopify', delivery(orderPayload({ orderId: 5003, lines: [{ lineId: 9003, child: { ...SAMPLES[0]!.child, childName: 'ليلى' } }] }), 'webhook-3'));
for (const alert of world.alerts.all()) say(`   ALERT (written, not sent) ${alert.order}: ${alert.problem}`);

const out = join(dir, 'pdfs');
mkdirSync(out, { recursive: true });
let count = 0;
for (const folder of readdirSync(join(dir, 'files'))) {
  count++;
  for (const name of readdirSync(join(dir, 'files', folder))) copyFileSync(join(dir, 'files', folder, name), join(out, `book-${count}-${name}`));
}
say(`\nPDFs: ${out}\nAlerts file: ${join(dir, 'outbox', 'alerts.jsonl')}`);
await world.close();
