// Privacy deletes, retry after a refusal, and alerts.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { FileOutbox } from '../src/alerts.ts';
import type { Lulu } from '../src/lulu/client.ts';
import { delivery } from '../src/mock/shop.ts';
import { order, pay, until, world, KEY } from './helpers.ts';
import type { World } from './helpers.ts';

const folders = (w: World) => (existsSync(join(w.dir, 'files')) ? readdirSync(join(w.dir, 'files')) : []);

for (const [topic, body] of [['customers/redact', { orders_to_redact: [7001] }], ['shop/redact', {}]] as const) {
  test(`${topic} while the book is rendering leaves no PDF on disk`, async (t) => {
    let redact = async () => {};
    const wrapLulu = (lulu: Lulu) => {
      const original = lulu.coverDimensions.bind(lulu);
      lulu.coverDimensions = async (...args) => {
        await redact();
        return original(...args);
      };
      return lulu;
    };
    const w = await world(t, { wrapLulu });
    await pay(w);
    redact = async () => {
      assert.equal((await w.post('/webhooks/shopify', delivery(body, 'r', topic))).status, 200);
    };
    await w.worker.step();
    assert.equal(w.store.get(KEY)?.state, 'cancelled');
    assert.deepEqual(folders(w), []);
  });
}

test('a crash between a privacy delete and removing the files: the next start removes them, and only them', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'rendered');
  await pay(w, order(7002, 8002));
  await w.worker.drain();
  assert.equal(folders(w).length, 2);
  w.store.redact({ orderGid: 'gid://shopify/Order/7001' }); // the process dies here
  w.makeWorker(w.reopen()).purge();
  assert.equal(folders(w).length, 1);
});

test('after a privacy delete the name and address are not readable in the database files', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'submitted');
  await w.post('/webhooks/shopify', delivery({}, 'r', 'shop/redact'));
  for (const name of readdirSync(w.dir).filter((n) => n.startsWith('jobs.sqlite') && !n.endsWith('-shm'))) {
    const bytes = readFileSync(join(w.dir, name));
    for (const secret of ['Zoë', 'Example Street']) assert.equal(bytes.includes(secret), false, `${secret} in ${name}`);
  }
});

test('retry after a refused PDF renders, uploads and checks again', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'rendered');
  w.files.remove(KEY); // the printer cannot fetch the files, so it refuses them
  await w.worker.step();
  w.wait(30_000);
  await w.worker.step();
  assert.equal(w.store.get(KEY)?.state, 'dead');
  assert.equal(w.store.retryDead(KEY, w.now()), true);
  await until(w, 'submitted');
  assert.equal(w.mock.requests.filter((r) => r === 'POST /validate-interior/').length, 2);
  assert.equal(w.mock.requests.filter((r) => r === 'POST /validate-cover/').length, 2);
  assert.equal(folders(w).length, 1);
});

test('a dead job whose data was deleted cannot be retried into a render', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'rendered');
  w.mock.fail('POST /validate-interior/', 400);
  await w.worker.step();
  w.store.redact({ orderGid: 'gid://shopify/Order/7001' });
  assert.equal(w.store.retryDead(KEY, w.now()), false);
});

test('a refund or an order edit after payment raises one alert each', async (t) => {
  const w = await world(t);
  await pay(w);
  await until(w, 'submitted');
  const refund = delivery({ order_id: 7001 }, 'f', 'refunds/create');
  await w.post('/webhooks/shopify', refund);
  await w.post('/webhooks/shopify', refund);
  await w.post('/webhooks/shopify', delivery({ order_edit: { order_id: 7001 } }, 'e', 'orders/edited'));
  await w.post('/webhooks/shopify', delivery({ order_id: 9999 }, 'other', 'refunds/create'));
  assert.deepEqual(w.alerts.all().map((a) => [a.job, /refund/.test(a.problem)]), [[KEY, true], [KEY, false]]);
});

test('an alert file that cannot be written is logged, and the webhook still succeeds', async (t) => {
  const w = await world(t);
  const logged = t.mock.method(console, 'error', () => {});
  rmSync(join(w.dir, 'outbox'), { recursive: true });
  w.alerts.raise({ order: '#1', job: 'job-1', problem: 'p', todo: 't' });
  assert.equal(w.alerts.all().length, 1, 'a removed folder is made again');
  rmSync(join(w.dir, 'outbox'), { recursive: true });
  writeFileSync(join(w.dir, 'outbox'), 'a file where the folder should be');
  const outbox = new FileOutbox(join(w.dir, 'alerts.jsonl'));
  outbox.raise({ order: '#1', job: 'job-1', problem: 'p', todo: 't' });
  const answer = await w.post('/webhooks/shopify', delivery({}, 'd', 'customers/data_request'));
  assert.equal(answer.status, 200);
  assert.match(String(logged.mock.calls.at(-1)?.arguments[0]), /alert not written for job d/);
});
