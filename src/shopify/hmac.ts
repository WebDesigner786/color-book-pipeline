// https://shopify.dev/docs/apps/build/webhooks/verify-deliveries (read 2026-12-26):
// base64 HMAC-SHA256 of the raw body, keyed with the app's client secret, compared in constant time.
import { createHmac, timingSafeEqual } from 'node:crypto';

export function sign(body: Buffer | string, secret: string, encoding: 'base64' | 'hex' = 'base64'): string {
  return createHmac('sha256', secret).update(body).digest(encoding);
}

export function verify(body: Buffer, header: unknown, secret: string, encoding: 'base64' | 'hex' = 'base64'): boolean {
  if (!secret || typeof header !== 'string' || !header) return false;
  const expected = Buffer.from(sign(body, secret, encoding), 'utf8');
  const actual = Buffer.from(header, 'utf8');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
