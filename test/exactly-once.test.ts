import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Lulu } from '../src/lulu/client.ts';
import { delivery, orderPayload } from '../src/mock/shop.ts';
import { order, pay, until, world, KEY } from './helpers.ts';

const AFTER_LEASE = 6 * 60_000;

test('the same delivery again, and ten at once, make one book', async (t) => {
  const w = await world(t);
  const spec = order();
  w.shop.addOrder(spec);
  const message = delivery(orderPayload(spec), 'same-id');
  const answers = await Promise.all(Array.from({ length: 10 }, () => w.post('/webhooks/shopify', message)));
  assert.ok(answers.every((a) => a.status === 200));
  assert.equal(answers.filter((a) => a.body.created === 1).length, 1);
  await w.post('/webhooks/shopify', message);
  await until(w, 'submitted');
  assert.equal(w.store.all().length, 1);
  assert.equal(w.mock.printJobs.length, 1);
});

test('the same order line under different webhook ids still makes one book', async (t) => {
  const w = await world(t);
  await Promise.all(Array.from({ length: 10 }, (_, i) => pay(w, order(), `different-${i}`)));
  await until(w, 'submitted');
  await pay(w, order(), 'much-later');
  await w.worker.drain();
  assert.equal(w.mock.printJobs.length, 1);
});

test('two workers on the same store cannot both print a job', async (t) => {
  const w = await world(t);
  await pay(w);
  const other = w.makeWorker(w.reopen());
  for (let round = 0; round < 8; round++) {
    await Promise.all([w.worker.drain(), other.drain()]);
    w.wait(30_000);
  }
  assert.equal(w.mock.printJobs.length, 1);
  assert.equal(w.mock.requests.filter((r) => r === 'POST /print-jobs/').length, 1);
});

test('crash after the PDFs are made and before sending: a new process sends once', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'validated');
  // The process dies while holding the job.
  w.store.claim(w.now(), 5 * 60_000);
  const fresh = w.makeWorker(w.reopen());
  assert.equal(await fresh.step(), false, 'the job stays locked until the lease ends');
  w.wait(AFTER_LEASE);
  await until(w, 'submitted', KEY, fresh);
  assert.equal(w.mock.printJobs.length, 1);
});

test('crash after the printer accepted the job and before that was saved: no second print', async (t) => {
  let hang = true;
  const wrapLulu = (lulu: Lulu): Lulu =>
    new Proxy(lulu, {
      get(target, name: keyof Lulu) {
        if (name === 'createPrintJob') {
          return async (request: Parameters<Lulu['createPrintJob']>[0]) => {
            const made = await target.createPrintJob(request);
            // The answer never reaches the worker: from its side the process is gone.
            if (hang) return new Promise(() => {});
            return made;
          };
        }
        return (target[name] as Function).bind(target);
      },
    });
  const w = await world(t, { wrapLulu });
  await pay(w);
  await until(w, 'submitting');
  void w.worker.step();
  while (w.mock.printJobs.length === 0) await new Promise((done) => setTimeout(done, 5));
  assert.equal(w.store.get(KEY)?.print_job_id, null);

  hang = false;
  w.wait(AFTER_LEASE);
  await until(w, 'submitted');
  assert.equal(w.mock.printJobs.length, 1);
  assert.equal(w.store.get(KEY)?.print_job_id, w.mock.printJobs[0]!.id);
});

test('a submit that never arrived is repeated only after the settle time', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'submitting');
  w.mock.fail('POST /print-jobs/', 503);
  await w.worker.step();
  w.wait(31_000);
  await w.worker.step();
  assert.equal(w.mock.printJobs.length, 0, 'still waiting for a late arrival');
  w.wait(2 * 60_000);
  await w.worker.drain();
  assert.equal(w.mock.printJobs.length, 1);
});

test('cancelled while a submit is unanswered: nothing is printed afterwards', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'submitting');
  w.mock.fail('POST /print-jobs/', 503);
  await w.worker.step();
  await w.post('/webhooks/shopify', delivery(orderPayload(order()), 'c', 'orders/cancelled'));
  w.wait(AFTER_LEASE);
  await w.worker.drain();
  assert.equal(w.mock.printJobs.length, 0);
  assert.equal(w.store.get(KEY)?.state, 'cancelled');
});

test('paid after cancelled (out of order) makes no book', async (t) => {
  const w = await world(t);
  const spec = order();
  const cancelled = { ...orderPayload(spec), cancelled_at: '2026-12-26T10:00:00Z' };
  await w.post('/webhooks/shopify', delivery(cancelled, 'c', 'orders/cancelled'));
  await pay(w, spec);
  await w.worker.drain();
  assert.equal(w.store.get(KEY)?.state, 'cancelled');
  assert.equal(w.mock.printJobs.length, 0);
});

test('cancelled before printing stops the job; cancelled after printing raises an alert', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'validated');
  await w.post('/webhooks/shopify', delivery(orderPayload(order()), 'c1', 'orders/cancelled'));
  w.wait(AFTER_LEASE);
  await w.worker.drain();
  assert.equal(w.mock.printJobs.length, 0);

  const later = order(7002, 8002);
  await pay(w, later);
  await until(w, 'submitted', 'demo-shop.myshopify.com:7002:8002');
  await w.post('/webhooks/shopify', delivery(orderPayload(later), 'c2', 'orders/cancelled'));
  assert.match(w.alerts.all().at(-1)!.problem, /already be at the printer/);
});

test('shipping: tracking is stored and the shop is told once, even if notified twice and late', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'submitted');
  const id = w.mock.printJobs[0]!.id;
  w.mock.setStatus(id, 'IN_PRODUCTION');
  const stale = w.mock.notification(id);
  w.mock.setStatus(id, 'SHIPPED');
  assert.equal((await w.post('/webhooks/lulu', w.mock.notification(id))).body.known, true);
  await until(w, 'fulfilled');
  await w.post('/webhooks/lulu', stale);
  await w.post('/webhooks/lulu', w.mock.notification(id));
  await w.worker.drain();
  const job = w.store.get(KEY)!;
  assert.equal(job.state, 'fulfilled');
  assert.equal(JSON.parse(job.tracking!)[0].id, `TRACK-${id}`);
  assert.equal(w.shop.fulfilments.length, 1);
  assert.equal(w.shop.fulfilments[0].trackingInfo.company, 'Example Carrier');
});

test('a printer notification with a bad signature is refused', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'submitted');
  const message = w.mock.notification(w.mock.printJobs[0]!.id);
  message.headers['lulu-hmac-sha256'] = '0'.repeat(64);
  assert.equal((await w.post('/webhooks/lulu', message)).status, 401);
});

test('polling finds the shipment when no notification arrives', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'submitted');
  w.mock.setStatus(w.mock.printJobs[0]!.id, 'SHIPPED');
  w.wait(6 * 3_600_000 + 1000);
  await w.worker.drain();
  assert.equal(w.store.get(KEY)?.state, 'fulfilled');
});

test('a repeated fulfilment after a crash does nothing', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'submitted');
  w.mock.setStatus(w.mock.printJobs[0]!.id, 'SHIPPED');
  w.wait(6 * 3_600_000 + 1000);
  await until(w, 'shipped');
  const job = w.store.claim(w.now(), 5 * 60_000)!;
  // The shop was told, then the process died before saving.
  const { GraphqlFulfiller } = await import('../src/shopify/fulfil.ts');
  const fulfiller = new GraphqlFulfiller({ endpoint: 'https://mock.invalid', accessToken: 'mock', fetch: w.shop.fetch });
  await fulfiller.fulfil({ orderGid: job.order_gid, lineItemGid: job.line_item_gid, tracking: JSON.parse(job.tracking!) });
  w.wait(AFTER_LEASE);
  await w.worker.drain();
  assert.equal(w.store.get(KEY)?.state, 'fulfilled');
  assert.equal(w.shop.fulfilments.length, 1);
});
