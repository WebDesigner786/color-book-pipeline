// A pretend shop: builds signed orders/paid deliveries and answers the two fulfilment GraphQL calls.
import { sign } from '../shopify/hmac.ts';
import type { Personalisation } from '../personalisation.ts';

export const SHOP = 'demo-shop.myshopify.com';
export const SHOP_SECRET = 'mock-shopify-client-secret';

export interface OrderSpec {
  orderId: number;
  lines: Array<{ lineId: number; child: Personalisation; quantity?: number }>;
}

export function orderPayload({ orderId, lines }: OrderSpec): Record<string, unknown> {
  return {
    id: orderId,
    admin_graphql_api_id: `gid://shopify/Order/${orderId}`,
    name: `#${orderId}`,
    financial_status: 'paid',
    cancelled_at: null,
    test: false,
    shipping_address: {
      first_name: 'Sam', last_name: 'Example', address1: '1 Example Street', address2: null,
      city: 'Springfield', province_code: 'IL', country_code: 'US', zip: '62701', phone: '+1 555 0100',
    },
    line_items: lines.map(({ lineId, child, quantity }) => ({
      id: lineId,
      admin_graphql_api_id: `gid://shopify/LineItem/${lineId}`,
      sku: 'COLORBOOK-STAR',
      title: 'Personalised colouring book',
      quantity: quantity ?? 1,
      properties: [
        { name: 'Child name', value: child.childName },
        { name: 'Hair', value: child.hair },
        { name: 'Glasses', value: child.glasses },
        { name: 'Outfit', value: child.outfit },
        { name: 'Dedication', value: child.dedication },
      ],
    })),
  };
}

export function delivery(payload: unknown, webhookId: string, topic = 'orders/paid', secret = SHOP_SECRET): { body: string; headers: Record<string, string> } {
  const body = JSON.stringify(payload);
  return {
    body,
    headers: {
      'content-type': 'application/json',
      'x-shopify-topic': topic,
      'x-shopify-shop-domain': SHOP,
      'x-shopify-webhook-id': webhookId,
      'x-shopify-hmac-sha256': sign(body, secret),
    },
  };
}

/** Stands in for Shopify's Admin API. `addOrder` tells it which lines an order has. */
export class MockShopify {
  readonly fulfilments: any[] = [];
  private orders = new Map<string, string[]>();
  private done = new Set<string>();

  addOrder({ orderId, lines }: OrderSpec): void {
    this.orders.set(`gid://shopify/Order/${orderId}`, lines.map((l) => `gid://shopify/LineItem/${l.lineId}`));
  }

  readonly fetch = (async (_url: unknown, init?: RequestInit) => {
    const { query, variables } = JSON.parse(String(init?.body));
    let data: unknown;
    if (query.includes('query FulfillmentOrders')) {
      const nodes = (this.orders.get(variables.id) ?? []).map((gid) => ({ id: `fo-line:${gid}`, remainingQuantity: this.done.has(gid) ? 0 : 1, lineItem: { id: gid } }));
      data = { order: { fulfillmentOrders: { nodes: [{ id: `fo:${variables.id}`, lineItems: { nodes } }] } } };
    } else {
      for (const order of variables.fulfillment.lineItemsByFulfillmentOrder) {
        for (const item of order.fulfillmentOrderLineItems) this.done.add(item.id.slice('fo-line:'.length));
      }
      this.fulfilments.push(variables.fulfillment);
      data = { fulfillmentCreate: { fulfillment: { id: `f${this.fulfilments.length}`, status: 'SUCCESS' }, userErrors: [] } };
    }
    return new Response(JSON.stringify({ data }), { status: 200 });
  }) as typeof fetch;
}
