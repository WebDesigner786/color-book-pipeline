// Marks the order line as shipped in Shopify, with tracking.
// https://shopify.dev/docs/api/admin-graphql/latest/mutations/fulfillmentCreate (read 2026-12-26)
// Needs the write_merchant_managed_fulfillment_orders scope. Never run against a real shop here.
import type { Tracking } from '../lulu/client.ts';

export interface Fulfiller {
  /** 'already' means nothing was left to fulfil for this line, so repeating the call is safe. */
  fulfil(input: { orderGid: string; lineItemGid: string; tracking: Tracking[] }): Promise<'created' | 'already'>;
}

const QUERY = `query FulfillmentOrders($id: ID!) {
  order(id: $id) { fulfillmentOrders(first: 20) { nodes { id lineItems(first: 100) { nodes { id remainingQuantity lineItem { id } } } } } }
}`;

const MUTATION = `mutation FulfillmentCreate($fulfillment: FulfillmentInput!) {
  fulfillmentCreate(fulfillment: $fulfillment) { fulfillment { id status } userErrors { field message } }
}`;

export interface ShopifyConfig {
  endpoint: string;
  accessToken: string;
  fetch?: typeof fetch;
}

export class GraphqlFulfiller implements Fulfiller {
  private config: ShopifyConfig;

  constructor(config: ShopifyConfig) {
    this.config = config;
  }

  private async graphql(query: string, variables: unknown): Promise<any> {
    const response = await (this.config.fetch ?? fetch)(this.config.endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-shopify-access-token': this.config.accessToken },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`Shopify answered ${response.status}`);
    const answer = (await response.json()) as { data?: unknown; errors?: unknown[] };
    if (answer.errors?.length || !answer.data) throw new Error('Shopify rejected the query');
    return answer.data;
  }

  async fulfil({ orderGid, lineItemGid, tracking }: { orderGid: string; lineItemGid: string; tracking: Tracking[] }) {
    const data = await this.graphql(QUERY, { id: orderGid });
    // Only this book's line, so other products in the same order stay unfulfilled.
    const lines = [];
    for (const order of data.order?.fulfillmentOrders?.nodes ?? []) {
      const items = order.lineItems.nodes
        .filter((n: any) => n.lineItem.id === lineItemGid && n.remainingQuantity > 0)
        .map((n: any) => ({ id: n.id, quantity: n.remainingQuantity }));
      if (items.length) lines.push({ fulfillmentOrderId: order.id, fulfillmentOrderLineItems: items });
    }
    if (!data.order) throw new Error('Shopify did not return the order');
    if (!lines.length) return 'already';
    const first = tracking[0];
    const result = await this.graphql(MUTATION, {
      fulfillment: {
        lineItemsByFulfillmentOrder: lines,
        notifyCustomer: true,
        ...(first
          ? { trackingInfo: { company: first.carrier || 'Other', numbers: tracking.map((t) => t.id), urls: tracking.map((t) => t.url) } }
          : {}),
      },
    });
    if (result.fulfillmentCreate.userErrors.length) throw new Error('Shopify refused the fulfilment');
    return 'created';
  }
}
