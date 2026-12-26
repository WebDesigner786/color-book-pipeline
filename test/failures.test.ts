import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { delivery } from '../src/mock/shop.ts';
import { pay, until, world, KEY } from './helpers.ts';

test('printer errors are retried with growing gaps, then dead with one alert; retry revives it', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'rendered');
  w.mock.fail('POST /validate-interior/', 500, 6);
  const gaps: number[] = [];
  while (w.store.get(KEY)!.state === 'rendered') {
    await w.worker.step();
    const job = w.store.get(KEY)!;
    if (job.state !== 'rendered') break;
    gaps.push(Math.round((job.next_run_at - w.now()) / 1000));
    w.wait(job.next_run_at - w.now() + 1);
  }
  assert.deepEqual(gaps, [30, 60, 120, 240, 480]);
  assert.equal(w.store.get(KEY)?.state, 'dead');
  assert.equal(w.alerts.all().length, 1);
  assert.match(w.alerts.all()[0]!.problem, /500.*tried 6 times/);
  assert.match(w.alerts.all()[0]!.todo, /retry/);

  assert.equal(w.store.retryDead(KEY, w.now()), true);
  await until(w, 'submitted');
  assert.equal(w.mock.printJobs.length, 1);
});

test('a request the printer refuses (400) is not retried', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'submitting');
  w.mock.fail('POST /print-jobs/', 400);
  await w.worker.step();
  assert.equal(w.store.get(KEY)?.state, 'dead');
  assert.equal(w.alerts.all().length, 1);
});

test('rate limiting (429) never kills a job', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'rendered');
  w.mock.fail('POST /validate-interior/', 429, 10);
  for (let i = 0; i < 10; i++) {
    await w.worker.step();
    w.wait(61_000);
  }
  assert.equal(w.store.get(KEY)?.state, 'rendered');
  await until(w, 'submitted');
});

test('a PDF the printer cannot fetch or refuses stops before any print job', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'rendered');
  w.files.remove(KEY);
  await w.worker.step();
  w.wait(30_000);
  await w.worker.step();
  assert.equal(w.store.get(KEY)?.state, 'dead');
  assert.match(w.alerts.all()[0]!.problem, /Could not download/);
  assert.equal(w.mock.printJobs.length, 0);
});

test('an unpaid print job raises one alert', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'submitted');
  w.mock.setStatus(w.mock.printJobs[0]!.id, 'UNPAID');
  for (let i = 0; i < 3; i++) {
    w.wait(6 * 3_600_000 + 1000);
    await w.worker.drain();
  }
  assert.equal(w.alerts.all().filter((a) => /waiting for payment/.test(a.problem)).length, 1);
});

test('a rejected print job ends as dead with an alert', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'submitted');
  w.mock.setStatus(w.mock.printJobs[0]!.id, 'REJECTED');
  w.wait(6 * 3_600_000 + 1000);
  for (let i = 0; i < 12; i++) {
    await w.worker.drain();
    w.wait(3_600_000);
  }
  assert.equal(w.store.get(KEY)?.state, 'dead');
});

test('PDF links expire and cannot be altered', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'rendered');
  const link = w.files.url(KEY, 'interior.pdf', w.now() + 60_000);
  assert.equal((await fetch(link)).status, 200);
  assert.equal((await fetch(link.replace('interior.pdf', 'cover.pdf'))).status, 404);
  assert.equal((await fetch(link.replace(/exp=\d+/, `exp=${w.now() + 9_999_999}`))).status, 404);
  w.wait(61_000);
  assert.equal((await fetch(link)).status, 404);
});

test('old finished jobs lose their personal data and files, and still block a second book', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'submitted');
  w.mock.setStatus(w.mock.printJobs[0]!.id, 'SHIPPED');
  w.wait(6 * 3_600_000 + 1000);
  await until(w, 'fulfilled');
  assert.equal(w.worker.purge(), 0);
  w.wait(61 * 86_400_000);
  assert.equal(w.worker.purge(), 1);
  const job = w.store.get(KEY)!;
  assert.equal(job.child, null);
  assert.equal(job.shipping, null);
  assert.deepEqual(readdirSync(join(w.dir, 'files')), []);
  await pay(w, undefined, 'after-purge');
  await w.worker.drain();
  assert.equal(w.mock.printJobs.length, 1);
});

test('customers/redact removes the data and stops a book that is not yet sent', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'rendered');
  await w.post('/webhooks/shopify', delivery({ orders_to_redact: [7001] }, 'r', 'customers/redact'));
  const job = w.store.get(KEY)!;
  assert.equal(job.child, null);
  assert.equal(job.state, 'cancelled');
  assert.deepEqual(readdirSync(join(w.dir, 'files')), []);
});
