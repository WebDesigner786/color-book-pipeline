// Lulu Print API client. Shapes are taken from the public OpenAPI file
// https://api.lulu.com/api-docs/openapi-specs/openapi_public.yml (read 2026-12-26).
// Production: https://api.lulu.com  Sandbox: https://api.sandbox.lulu.com
import type { ShippingAddress } from '../shopify/order.ts';

export const SHIPPING_LEVELS = ['MAIL', 'PRIORITY_MAIL', 'GROUND', 'EXPEDITED', 'EXPRESS'] as const;
export type ShippingLevel = (typeof SHIPPING_LEVELS)[number];

export interface PrintJobRequest {
  external_id: string;
  contact_email: string;
  shipping_level: ShippingLevel;
  production_delay: number;
  shipping_address: Partial<ShippingAddress> & { email: string };
  line_items: Array<{
    external_id: string;
    title: string;
    quantity: number;
    printable_normalization: { pod_package_id: string; interior: { source_url: string }; cover: { source_url: string } };
  }>;
}

export interface Tracking {
  id: string;
  url: string;
  carrier: string;
}

export interface PrintJob {
  id: number;
  externalId: string;
  status: string;
  tracking: Tracking[];
}

export interface Validation {
  status: string;
  errors: string[];
}

export interface Lulu {
  coverDimensions(podPackageId: string, pages: number): Promise<{ width: number; height: number }>;
  validateInterior(sourceUrl: string, podPackageId: string): Promise<number>;
  validateCover(sourceUrl: string, podPackageId: string, pages: number): Promise<number>;
  interiorValidation(id: number): Promise<Validation>;
  coverValidation(id: number): Promise<Validation>;
  findPrintJob(externalId: string): Promise<PrintJob | null>;
  createPrintJob(request: PrintJobRequest): Promise<PrintJob>;
  printJob(id: number): Promise<PrintJob>;
}

export class LuluError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Json = Record<string, any>;

export function toPrintJob(raw: Json): PrintJob {
  const tracking: Tracking[] = [];
  for (const item of raw.line_items ?? []) {
    const messages = item.status?.messages ?? {};
    const id = item.tracking_id ?? messages.tracking_id;
    const url = item.tracking_urls?.[0] ?? messages.tracking_urls?.[0];
    if (id || url) tracking.push({ id: String(id ?? ''), url: String(url ?? ''), carrier: String(messages.carrier_name ?? item.carrier_name ?? '') });
  }
  if (typeof raw.id !== 'number') throw new LuluError(502, 'Lulu answered without a print-job id');
  return { id: raw.id, externalId: String(raw.external_id ?? ''), status: String(raw.status?.name ?? 'CREATED'), tracking };
}

export interface LuluConfig {
  baseUrl: string;
  clientKey: string;
  clientSecret: string;
  timeoutMs?: number;
}

export class HttpLulu implements Lulu {
  private config: LuluConfig;
  private token: { value: string; expiresAt: number } | null = null;

  constructor(config: LuluConfig) {
    this.config = config;
  }

  private async send(path: string, init: RequestInit): Promise<Json> {
    let response: Response;
    try {
      response = await fetch(`${this.config.baseUrl}${path}`, { ...init, signal: AbortSignal.timeout(this.config.timeoutMs ?? 30_000) });
    } catch (e) {
      throw new LuluError(0, `Lulu could not be reached (${(e as Error).name})`);
    }
    if (!response.ok) {
      if (response.status === 401) this.token = null;
      // Keep only the field names from an error body: values can contain the customer's address.
      const body = (await response.json().catch(() => ({}))) as Json;
      const fields = Object.keys(body).join(', ');
      throw new LuluError(response.status, `Lulu answered ${response.status} on ${path.split('?')[0]}${fields ? ` (${fields})` : ''}`);
    }
    return (await response.json()) as Json;
  }

  /** OpenID Connect client credentials; the token is reused until shortly before it expires. */
  private async bearer(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now()) return this.token.value;
    const basic = Buffer.from(`${this.config.clientKey}:${this.config.clientSecret}`).toString('base64');
    const answer = await this.send('/auth/realms/glasstree/protocol/openid-connect/token', {
      method: 'POST',
      headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    this.token = { value: String(answer.access_token), expiresAt: Date.now() + (Number(answer.expires_in ?? 60) - 30) * 1000 };
    return this.token.value;
  }

  private async call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Json> {
    const headers: Record<string, string> = { authorization: `Bearer ${await this.bearer()}`, 'content-type': 'application/json' };
    return this.send(path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  }

  async coverDimensions(podPackageId: string, pages: number) {
    const a = await this.call('POST', '/cover-dimensions/', { pod_package_id: podPackageId, interior_page_count: pages, unit: 'pt' });
    const width = Number(a.width);
    const height = Number(a.height);
    if (!(width > 0 && height > 0)) throw new LuluError(502, 'Lulu answered without cover dimensions');
    return { width, height };
  }

  async validateInterior(sourceUrl: string, podPackageId: string) {
    return Number((await this.call('POST', '/validate-interior/', { source_url: sourceUrl, pod_package_id: podPackageId })).id);
  }

  async validateCover(sourceUrl: string, podPackageId: string, pages: number) {
    return Number((await this.call('POST', '/validate-cover/', { source_url: sourceUrl, pod_package_id: podPackageId, interior_page_count: pages })).id);
  }

  private async validation(path: string): Promise<Validation> {
    const a = await this.call('GET', path);
    return { status: String(a.status ?? 'NULL'), errors: (a.errors ?? []).map(String) };
  }

  interiorValidation(id: number) {
    return this.validation(`/validate-interior/${id}/`);
  }

  coverValidation(id: number) {
    return this.validation(`/validate-cover/${id}/`);
  }

  /** The search parameter also matches other fields, so the external id is compared exactly. */
  async findPrintJob(externalId: string) {
    let path: string | null = `/print-jobs/?search=${encodeURIComponent(externalId)}`;
    while (path) {
      const page: Json = await this.call('GET', path);
      const match = (page.results ?? []).find((r: Json) => r.external_id === externalId && r.status?.name !== 'CANCELED');
      if (match) return toPrintJob(match);
      const next: string | null = page.next ? new URL(page.next, this.config.baseUrl).search : null;
      path = next ? `/print-jobs/${next}` : null;
    }
    return null;
  }

  async createPrintJob(request: PrintJobRequest) {
    return toPrintJob(await this.call('POST', '/print-jobs/', request));
  }

  async printJob(id: number) {
    return toPrintJob(await this.call('GET', `/print-jobs/${id}/`));
  }
}
