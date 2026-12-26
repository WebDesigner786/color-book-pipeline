// The HTTP surface: two webhook receivers, the expiring PDF links, and a health check.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { AlertSink } from '../alerts.ts';
import type { FileStore } from '../files.ts';
import { InputError } from '../personalisation.ts';
import { verify } from '../shopify/hmac.ts';
import { readOrder } from '../shopify/order.ts';
import type { OrderOptions } from '../shopify/order.ts';
import type { JobStore } from '../store/jobs.ts';

export interface AppDeps {
  store: JobStore;
  files: FileStore;
  alerts: AlertSink;
  order: OrderOptions;
  shopifySecret: string;
  luluSecret: string;
  now: () => number;
}

const MAX_BODY = 1_000_000;

class TooLarge extends Error {}

async function rawBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new TooLarge();
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

type Reply = [status: number, body: Record<string, unknown>];

function parse(body: Buffer): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(body.toString('utf8'));
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function shopify(deps: AppDeps, request: IncomingMessage, body: Buffer): Reply {
  const { store, files, alerts, order, shopifySecret, now } = deps;
  if (!shopifySecret) return [500, { error: 'The webhook secret is not configured' }];
  // The signature is checked on the raw bytes, before anything is parsed.
  if (!verify(body, request.headers['x-shopify-hmac-sha256'], shopifySecret)) return [401, { error: 'Signature check failed' }];
  if (request.headers['x-shopify-shop-domain'] !== order.shopDomain) return [401, { error: 'Unknown shop' }];
  const payload = parse(body);
  if (!payload) return [400, { error: 'The body is not a JSON object' }];
  const topic = String(request.headers['x-shopify-topic'] ?? '');
  // Retries keep the same webhook id (Shopify docs: verify deliveries, "Ignoring duplicates").
  const delivery = String(request.headers['x-shopify-webhook-id'] ?? createHash('sha256').update(body).digest('hex'));

  if (topic === 'customers/redact') {
    for (const id of Array.isArray(payload.orders_to_redact) ? payload.orders_to_redact : []) {
      for (const key of store.redact({ orderGid: `gid://shopify/Order/${id}` })) files.remove(key);
    }
    return [200, { ok: true }];
  }
  if (topic === 'shop/redact') {
    for (const key of store.redact({ all: true })) files.remove(key);
    return [200, { ok: true }];
  }
  if (topic === 'customers/data_request') {
    alerts.raise({ order: 'privacy request', job: delivery, problem: 'A customer asked for their stored data', todo: 'Answer within 30 days.' });
    return [200, { ok: true }];
  }

  if (topic === 'orders/cancelled') {
    const id = String(payload.admin_graphql_api_id ?? '');
    if (!/^gid:\/\/shopify\/Order\/\d+$/.test(id)) return [400, { error: 'The order has no usable id' }];
    const { stopped, tooLate } = store.cancelOrder(id, now());
    for (const job of tooLate) {
      alerts.raise({ order: job.order_name || id, job: job.key, problem: 'The order was cancelled but the book may already be at the printer', todo: 'Cancel the print job in Lulu if it is still unpaid.' });
    }
    return [200, { ok: true, stopped }];
  }

  if (topic === 'refunds/create' || topic === 'orders/edited') {
    const refund = topic === 'refunds/create';
    const id = refund ? payload.order_id : (payload.order_edit as { order_id?: unknown } | undefined)?.order_id;
    if (!store.intake(delivery, [], now()).duplicate) {
      for (const job of store.liveJobs(`gid://shopify/Order/${id}`)) {
        alerts.raise({
          order: job.order_name || job.order_gid,
          job: job.key,
          problem: refund ? 'A refund was made after payment; the book is not stopped' : 'The order was edited after payment; the book is not changed',
          todo: 'If it should not print as ordered, cancel the order in Shopify, and the print job in Lulu if one exists.',
        });
      }
    }
    return [200, { ok: true }];
  }

  if (topic !== 'orders/paid') return [200, { ok: true, ignored: 'This topic is not used' }];
  let result;
  try {
    result = readOrder(payload, order);
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    alerts.raise({ order: 'unreadable', job: delivery, problem: e.message, todo: 'Check the newest paid order in Shopify by hand.' });
    return [400, { error: e.message }];
  }
  if (result.ignored) return [200, { ok: true, ignored: result.ignored }];
  if (result.cancelled) store.cancelOrder(result.orderGid, now());
  const { duplicate, created } = store.intake(delivery, result.lines, now());
  const rejected = created.filter((c) => c.state === 'rejected');
  for (const { line } of rejected) {
    alerts.raise({ order: line.orderName || line.orderGid, job: line.key, problem: line.rejection as string, todo: 'Contact the customer and correct the order by hand.' });
  }
  // A bad line still answers 200: an error would only make Shopify send the same order again.
  return [200, { ok: true, duplicate, created: created.length - rejected.length, rejected: rejected.map((c) => c.line.rejection) }];
}

function lulu(deps: AppDeps, request: IncomingMessage, body: Buffer): Reply {
  // Lulu signs with the API secret; the docs do not say hex or base64, so both are accepted.
  const header = request.headers['lulu-hmac-sha256'];
  if (!deps.luluSecret) return [500, { error: 'The printer secret is not configured' }];
  if (!verify(body, header, deps.luluSecret, 'hex') && !verify(body, header, deps.luluSecret, 'base64')) return [401, { error: 'Signature check failed' }];
  const payload = parse(body) as { topic?: unknown; data?: { id?: unknown; external_id?: unknown } } | null;
  if (!payload || payload.topic !== 'PRINT_JOB_STATUS_CHANGED' || typeof payload.data?.id !== 'number') return [400, { error: 'Unknown notification' }];
  // Notifications can arrive late or out of order, so nothing in them is trusted: the worker asks Lulu.
  const known = deps.store.poke(payload.data.id, String(payload.data.external_id ?? ''), deps.now());
  return [200, { ok: true, known }];
}

export function createApp(deps: AppDeps): Server {
  const answer = (response: ServerResponse, [status, body]: Reply) => {
    response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  };
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? '/', 'http://local');
      if (request.method === 'GET' && url.pathname === '/health') return answer(response, [200, { ok: true }]);
      if (request.method === 'GET' && url.pathname.startsWith('/files/')) {
        const file = deps.files.open(url.pathname.slice('/files/'.length), Number(url.searchParams.get('exp')), url.searchParams.get('sig') ?? '', deps.now());
        if (!file) return answer(response, [404, { error: 'Not found' }]);
        response.writeHead(200, { 'content-type': 'application/pdf', 'cache-control': 'private, no-store' }).end(file);
        return;
      }
      if (request.method === 'POST' && url.pathname === '/webhooks/shopify') return answer(response, shopify(deps, request, await rawBody(request)));
      if (request.method === 'POST' && url.pathname === '/webhooks/lulu') return answer(response, lulu(deps, request, await rawBody(request)));
      return answer(response, [404, { error: 'Not found' }]);
    } catch (e) {
      if (e instanceof TooLarge) return answer(response, [413, { error: 'Too large' }]);
      // The message is logged without the body, which holds personal data.
      console.error('request failed:', (e as Error).message);
      return answer(response, [500, { error: 'Try again' }]);
    }
  });
}
