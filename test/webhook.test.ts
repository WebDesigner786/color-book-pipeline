import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasGlyph } from '../src/book/fonts.ts';
import { delivery, orderPayload, SHOP, SHOP_SECRET } from '../src/mock/shop.ts';
import { sign, verify } from '../src/shopify/hmac.ts';
import { readOrder } from '../src/shopify/order.ts';
import { order, pay, world, KEY } from './helpers.ts';

const options = { shopDomain: SHOP, skuPrefix: 'COLORBOOK', allowTestOrders: false, fallbackPhone: '+1 555 0199', hasGlyph };

test('HMAC: the right signature passes; anything else fails', () => {
  const body = Buffer.from('{"a":1}');
  const good = sign(body, 'secret');
  assert.equal(verify(body, good, 'secret'), true);
  assert.equal(verify(body, good, 'other secret'), false);
  assert.equal(verify(Buffer.from('{ "a": 1 }'), good, 'secret'), false, 're-serialised body');
  assert.equal(verify(body, good.slice(0, -2), 'secret'), false, 'shorter header');
  assert.equal(verify(body, `${good}x`, 'secret'), false, 'longer header');
  assert.equal(verify(body, undefined, 'secret'), false);
  assert.equal(verify(body, [good], 'secret'), false);
  assert.equal(verify(body, sign(body, ''), ''), false, 'an empty secret never verifies');
});

test('a bad signature, an unknown shop and a tampered body create nothing', async (t) => {
  const w = await world(t);
  const payload = orderPayload(order());
  assert.equal((await w.post('/webhooks/shopify', delivery(payload, 'a', 'orders/paid', 'wrong'))).status, 401);
  const tampered = delivery(payload, 'b');
  tampered.body = tampered.body.replace('Zoë', 'Zed');
  assert.equal((await w.post('/webhooks/shopify', tampered)).status, 401);
  const other = delivery(payload, 'c');
  other.headers['x-shopify-shop-domain'] = 'someone-else.myshopify.com';
  assert.equal((await w.post('/webhooks/shopify', other)).status, 401);
  assert.equal(w.store.all().length, 0);
});

test('a signed body that is not JSON is refused, and a large body is cut off', async (t) => {
  const w = await world(t);
  const good = delivery({}, 'a');
  const junk = { body: 'not json', headers: { ...good.headers, 'x-shopify-hmac-sha256': sign('not json', SHOP_SECRET) } };
  assert.equal((await w.post('/webhooks/shopify', junk)).status, 400);
  const huge = { body: 'x'.repeat(1_100_000), headers: good.headers };
  assert.equal((await w.post('/webhooks/shopify', huge)).status, 413);
});

test('bad personalisation answers 200, makes a rejected job and an alert without personal data', async (t) => {
  const w = await world(t);
  const spec = order();
  const payload = orderPayload(spec) as any;
  payload.line_items[0].properties[1].value = 'mohawk';
  const answer = await w.post('/webhooks/shopify', delivery(payload, 'a'));
  assert.equal(answer.status, 200);
  assert.match(answer.body.rejected[0], /Hair must be one of/);
  assert.equal(w.store.get(KEY)?.state, 'rejected');
  await w.worker.drain();
  assert.equal(w.mock.printJobs.length, 0);
  const alerts = JSON.stringify(w.alerts.all());
  assert.equal(w.alerts.all().length, 1);
  assert.doesNotMatch(alerts, /Zoë|Example Street|Springfield/);
});

test('a name the book cannot print is refused with the reason', async (t) => {
  const w = await world(t);
  const spec = order();
  spec.lines[0]!.child = { ...spec.lines[0]!.child, childName: '小明' };
  const answer = await pay(w, spec);
  assert.match(answer.body.rejected[0], /Chinese, Japanese or Korean/);
});

test('a name too wide to print ends as rejected with an alert, and nothing is printed', async (t) => {
  const w = await world(t);
  const spec = order();
  spec.lines[0]!.child = { ...spec.lines[0]!.child, childName: 'W'.repeat(20) };
  await pay(w, spec);
  await w.worker.drain();
  assert.equal(w.store.get(KEY)?.state, 'rejected');
  assert.match(w.alerts.all()[0]!.problem, /too wide/);
  assert.equal(w.mock.printJobs.length, 0);
});

test('unpaid, test and unrelated orders make no book', async (t) => {
  const w = await world(t);
  const unpaid = { ...orderPayload(order(1, 2)), financial_status: 'pending' };
  const testOrder = { ...orderPayload(order(3, 4)), test: true };
  const mug = orderPayload(order(5, 6)) as any;
  mug.line_items[0] = { ...mug.line_items[0], sku: 'MUG-1', properties: [] };
  for (const [i, payload] of [unpaid, testOrder, mug].entries()) {
    assert.equal((await w.post('/webhooks/shopify', delivery(payload, `n${i}`))).status, 200);
  }
  assert.equal(w.store.all().length, 0);
});

test('ids larger than JavaScript numbers stay exact', () => {
  const payload = JSON.parse(
    JSON.stringify(orderPayload(order()))
      .replace('"id":7001', '"id":820982911946154508')
      .replace('gid://shopify/Order/7001', 'gid://shopify/Order/820982911946154508'),
  );
  assert.equal(readOrder(payload, options).orderGid, 'gid://shopify/Order/820982911946154508');
});

test('address rules of the printer: long street is split, long name and tax-id countries are refused', () => {
  const base = orderPayload(order()) as any;
  const read = (change: Record<string, unknown>) => readOrder({ ...base, shipping_address: { ...base.shipping_address, ...change } }, options).lines[0]!;
  const split = read({ address1: '1234 The Very Long Avenue Name Apartment 5' });
  assert.equal(split.rejection, null);
  assert.ok(split.shipping!.street1.length <= 30 && split.shipping!.street2.length > 0);
  assert.match(read({ first_name: 'A'.repeat(40) }).rejection!, /name is longer/);
  assert.match(read({ country_code: 'BR' }).rejection!, /tax id/);
  assert.match(read({ zip: '' }).rejection!, /no postcode/);
  assert.equal(read({ phone: null }).shipping!.phone_number, '+1 555 0199');
});
