import { SHIPPING_LEVELS } from './lulu/client.ts';
import type { ShippingLevel } from './lulu/client.ts';

export interface Config {
  port: number;
  dataDir: string;
  publicBaseUrl: string;
  fileUrlSecret: string;
  shop: { domain: string; secret: string; accessToken: string; apiVersion: string; phone: string; contactEmail: string; skuPrefix: string; allowTestOrders: boolean };
  lulu: { baseUrl: string; clientKey: string; clientSecret: string; shippingLevel: ShippingLevel };
}

export function readConfig(env: Record<string, string | undefined>): Config {
  const need = (name: string): string => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`Set ${name} (see .env.example)`);
    return value;
  };
  const level = (env.LULU_SHIPPING_LEVEL?.trim() || 'PRIORITY_MAIL') as ShippingLevel;
  if (!SHIPPING_LEVELS.includes(level)) throw new Error(`LULU_SHIPPING_LEVEL must be one of ${SHIPPING_LEVELS.join(', ')}`);
  const secret = need('FILE_URL_SECRET');
  if (secret.length < 32) throw new Error('FILE_URL_SECRET must be at least 32 characters');
  return {
    port: Number(env.PORT || 8787),
    dataDir: env.DATA_DIR?.trim() || 'data',
    publicBaseUrl: need('PUBLIC_BASE_URL').replace(/\/$/, ''),
    fileUrlSecret: secret,
    shop: {
      domain: need('SHOPIFY_SHOP_DOMAIN'),
      secret: need('SHOPIFY_CLIENT_SECRET'),
      accessToken: need('SHOPIFY_ACCESS_TOKEN'),
      apiVersion: env.SHOPIFY_API_VERSION?.trim() || '2026-10',
      phone: need('SHOP_PHONE'),
      contactEmail: need('SHOP_CONTACT_EMAIL'),
      skuPrefix: env.BOOK_SKU_PREFIX?.trim() || 'COLORBOOK',
      allowTestOrders: env.ALLOW_TEST_ORDERS === 'true',
    },
    lulu: {
      // The sandbox is the default: nothing is really printed unless this is changed.
      baseUrl: env.LULU_BASE_URL?.trim() || 'https://api.sandbox.lulu.com',
      clientKey: need('LULU_CLIENT_KEY'),
      clientSecret: need('LULU_CLIENT_SECRET'),
      shippingLevel: level,
    },
  };
}
