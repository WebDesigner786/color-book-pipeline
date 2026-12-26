// Turns an orders/paid payload into one book request per personalised line item.
// Payload shape: https://shopify.dev/docs/api/webhooks/latest (orders/paid, read 2026-12-26).
import { InputError, fromProperties } from '../personalisation.ts';
import type { GlyphCheck, Personalisation, Property } from '../personalisation.ts';

export interface ShippingAddress {
  name: string;
  street1: string;
  street2: string;
  city: string;
  state_code: string;
  country_code: string;
  postcode: string;
  phone_number: string;
}

export interface BookLine {
  key: string;
  orderGid: string;
  orderName: string;
  lineItemGid: string;
  quantity: number;
  child: Personalisation | null;
  shipping: ShippingAddress | null;
  /** Set when the line cannot be made into a book. */
  rejection: string | null;
}

export interface OrderResult {
  orderGid: string;
  lines: BookLine[];
  /** Why the whole order was skipped, if it was. */
  ignored: string | null;
  cancelled: boolean;
}

export interface OrderOptions {
  shopDomain: string;
  skuPrefix: string;
  allowTestOrders: boolean;
  fallbackPhone: string;
  hasGlyph: GlyphCheck;
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/**
 * Shopify's numeric ids can be larger than JavaScript can hold exactly, so the string
 * admin_graphql_api_id is used and the number is only a fallback when it is still exact.
 */
export function gid(kind: 'Order' | 'LineItem', node: Json): string {
  const id = str(node.admin_graphql_api_id);
  if (new RegExp(`^gid://shopify/${kind}/\\d+$`).test(id)) return id;
  if (typeof node.id === 'number' && Number.isSafeInteger(node.id)) return `gid://shopify/${kind}/${node.id}`;
  throw new InputError(`The ${kind} has no usable id`);
}

/** Lulu's address field lengths, from the print-job schema (read 2026-12-26). */
export function toShipping(raw: unknown, fallbackPhone: string): ShippingAddress {
  if (!isObject(raw)) throw new InputError('The order has no shipping address');
  const name = str(raw.name) || `${str(raw.first_name)} ${str(raw.last_name)}`.trim();
  let street1 = str(raw.address1);
  let street2 = str(raw.address2);
  if (street1.length > 30 && !street2) {
    const cut = street1.lastIndexOf(' ', 30);
    if (cut > 0) {
      street2 = street1.slice(cut + 1);
      street1 = street1.slice(0, cut);
    }
  }
  const address: ShippingAddress = {
    name,
    street1,
    street2,
    city: str(raw.city),
    state_code: str(raw.province_code),
    country_code: str(raw.country_code).toUpperCase(),
    postcode: str(raw.zip),
    phone_number: str(raw.phone) || fallbackPhone,
  };
  const limits: Array<[keyof ShippingAddress, number, boolean]> = [
    ['name', 35, true], ['street1', 30, true], ['street2', 30, false], ['city', 30, true],
    ['country_code', 2, true], ['postcode', 64, true], ['phone_number', 20, true],
  ];
  for (const [field, max, required] of limits) {
    if (required && !address[field]) throw new InputError(`The shipping address has no ${field.replace('_', ' ')}`);
    if (address[field].length > max) throw new InputError(`The shipping ${field.replace('_', ' ')} is longer than the printer allows (${max} characters)`);
  }
  if (['BR', 'CL', 'MX'].includes(address.country_code)) {
    throw new InputError(`Shipping to ${address.country_code} needs the recipient's tax id, which this demo does not collect`);
  }
  return address;
}

const reason = (e: unknown): string => {
  if (e instanceof InputError) return e.message;
  throw e;
};

export function readOrder(payload: unknown, opts: OrderOptions): OrderResult {
  if (!isObject(payload) || !Array.isArray(payload.line_items)) throw new InputError('This is not an order payload');
  const orderGid = gid('Order', payload);
  const result: OrderResult = { orderGid, lines: [], ignored: null, cancelled: Boolean(payload.cancelled_at) };
  if (str(payload.financial_status) !== 'paid') return { ...result, ignored: 'The order is not marked paid' };
  if (payload.test === true && !opts.allowTestOrders) return { ...result, ignored: 'Test order: not sent to print' };

  let shipping: ShippingAddress | null = null;
  let shippingProblem: string | null = null;
  try {
    shipping = toShipping(payload.shipping_address, opts.fallbackPhone);
  } catch (e) {
    shippingProblem = reason(e);
  }

  for (const item of payload.line_items) {
    if (!isObject(item)) continue;
    const properties = (Array.isArray(item.properties) ? item.properties : []).filter(isObject) as unknown as Property[];
    const named = properties.some((p) => typeof p.name === 'string' && p.name.trim().toLowerCase() === 'child name');
    if (!named && !str(item.sku).toUpperCase().startsWith(opts.skuPrefix.toUpperCase())) continue;
    const lineItemGid = gid('LineItem', item);
    const quantity = typeof item.quantity === 'number' && Number.isInteger(item.quantity) && item.quantity > 0 ? item.quantity : 0;
    const line: BookLine = {
      key: `${opts.shopDomain}:${orderGid.split('/').pop()}:${lineItemGid.split('/').pop()}`,
      orderGid,
      orderName: str(payload.name),
      lineItemGid,
      quantity,
      child: null,
      shipping,
      rejection: shippingProblem,
    };
    try {
      if (!quantity) throw new InputError('The quantity is not a positive whole number');
      line.child = fromProperties(properties, opts.hasGlyph);
    } catch (e) {
      line.rejection = reason(e);
    }
    result.lines.push(line);
  }
  return result;
}
