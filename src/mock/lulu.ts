// A local stand-in for the Lulu Print API, for the demo and tests. It checks the request shapes
// written in Lulu's OpenAPI file and can be told to fail. It is NOT Lulu: passing against it does
// not prove that Lulu accepts a file.
import { PDFDocument } from 'pdf-lib';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { US_LETTER_PAPERBACK, coverSize, interiorPageSize } from '../book/spec.ts';
import { sign } from '../shopify/hmac.ts';

type Json = Record<string, any>;

export class MockLulu {
  readonly printJobs: Json[] = [];
  readonly requests: string[] = [];
  private validations: Json[] = [];
  private failures = new Map<string, number[]>();
  private server: Server;
  url = '';
  secret: string;

  constructor(secret = 'mock-lulu-secret') {
    this.secret = secret;
    this.server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (c) => chunks.push(c));
      request.on('end', async () => {
        try {
          const [status, body] = await this.handle(request.method ?? '', request.url ?? '', request.headers.authorization ?? '', Buffer.concat(chunks).toString());
          response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
        } catch (e) {
          response.writeHead(500).end(JSON.stringify({ error: (e as Error).message }));
        }
      });
    });
  }

  async start(): Promise<string> {
    await new Promise<void>((done) => this.server.listen(0, '127.0.0.1', done));
    const address = this.server.address();
    this.url = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
    return this.url;
  }

  stop(): Promise<void> {
    this.server.closeAllConnections();
    return new Promise((done) => this.server.close(() => done()));
  }

  /** The next `times` calls of e.g. 'POST /print-jobs/' answer with this status. */
  fail(route: string, status: number, times = 1): void {
    this.failures.set(route, [...(this.failures.get(route) ?? []), ...Array<number>(times).fill(status)]);
  }

  setStatus(id: number, name: string): void {
    const job = this.printJobs.find((j) => j.id === id);
    if (!job) throw new Error('No such print job');
    job.status = { name, message: name };
    if (name === 'SHIPPED') {
      job.line_items = job.line_items.map((l: Json) => ({
        ...l,
        tracking_id: `TRACK-${id}`,
        tracking_urls: [`https://tracking.example.com/TRACK-${id}`],
        status: { name, messages: { carrier_name: 'Example Carrier' } },
      }));
    }
  }

  /** A status notification as the docs describe it: topic, data, and an HMAC header. */
  notification(id: number): { body: string; headers: Record<string, string> } {
    const body = JSON.stringify({ topic: 'PRINT_JOB_STATUS_CHANGED', data: this.printJobs.find((j) => j.id === id) });
    return { body, headers: { 'content-type': 'application/json', 'lulu-hmac-sha256': sign(body, this.secret, 'hex') } };
  }

  /** Downloads a source_url and checks page sizes, so a bad link or wrong size shows up. */
  private async inspect(sourceUrl: string, kind: 'interior' | 'cover', pages?: number): Promise<string[]> {
    const response = await fetch(sourceUrl);
    if (!response.ok) return [`Could not download the file (${response.status})`];
    const doc = await PDFDocument.load(await response.arrayBuffer());
    const size = kind === 'interior' ? interiorPageSize(US_LETTER_PAPERBACK) : coverSize(US_LETTER_PAPERBACK, pages as number);
    const wrong = doc.getPages().some((p) => Math.abs(p.getWidth() - size.width) > 1 || Math.abs(p.getHeight() - size.height) > 1);
    const errors = wrong ? ['Wrong page size'] : [];
    if (kind === 'cover' && doc.getPageCount() !== 1) errors.push('A cover must be one page');
    return errors;
  }

  private async handle(method: string, target: string, auth: string, raw: string): Promise<[number, unknown]> {
    const url = new URL(target, this.url);
    const route = `${method} ${url.pathname.replace(/\d+\/$/, '{id}/')}`;
    this.requests.push(route);
    const planned = this.failures.get(route)?.shift();
    if (planned) return [planned, { detail: 'planned failure' }];

    if (url.pathname === '/auth/realms/glasstree/protocol/openid-connect/token') {
      if (!auth.startsWith('Basic ') || raw !== 'grant_type=client_credentials') return [401, {}];
      return [200, { access_token: 'mock-token', expires_in: 3600, token_type: 'bearer' }];
    }
    if (auth !== 'Bearer mock-token') return [401, {}];
    const body: Json = raw ? JSON.parse(raw) : {};
    const missing = (...names: string[]) => Object.fromEntries(names.filter((n) => body[n] === undefined || body[n] === '').map((n) => [n, ['This field is required.']]));

    if (route === 'POST /cover-dimensions/') {
      const bad = missing('pod_package_id', 'interior_page_count');
      if (Object.keys(bad).length) return [400, bad];
      const size = coverSize(US_LETTER_PAPERBACK, body.interior_page_count);
      return [201, { width: size.width.toFixed(3), height: size.height.toFixed(3), unit: 'pt' }];
    }
    if (route === 'POST /validate-interior/' || route === 'POST /validate-cover/') {
      const kind = route.includes('interior') ? 'interior' : 'cover';
      const bad = missing('source_url', 'pod_package_id', ...(kind === 'cover' ? ['interior_page_count'] : []));
      if (Object.keys(bad).length) return [400, bad];
      const errors = await this.inspect(body.source_url, kind, body.interior_page_count);
      const record = { id: this.validations.length + 1, source_url: body.source_url, errors, status: errors.length ? 'ERROR' : 'NORMALIZED' };
      this.validations.push(record);
      return [201, record];
    }
    if (route === 'GET /validate-interior/{id}/' || route === 'GET /validate-cover/{id}/') {
      const record = this.validations[Number(url.pathname.split('/')[2]) - 1];
      return record ? [200, record] : [404, {}];
    }
    if (route === 'POST /print-jobs/') {
      const bad = missing('contact_email', 'shipping_level', 'shipping_address', 'line_items');
      for (const field of ['name', 'street1', 'city', 'country_code', 'postcode', 'phone_number', 'email']) {
        if (!body.shipping_address?.[field]) bad[`shipping_address.${field}`] = ['This field is required.'];
      }
      const item = body.line_items?.[0];
      if (!item?.quantity || !item?.printable_normalization?.pod_package_id || !item?.printable_normalization?.interior?.source_url || !item?.printable_normalization?.cover?.source_url) {
        bad.line_items = ['Incomplete line item.'];
      }
      if (Object.keys(bad).length) return [400, bad];
      const id = 1000 + this.printJobs.length;
      // Like Lulu, the mock happily creates a second job for the same external_id.
      const job = { id, external_id: body.external_id, status: { name: 'CREATED' }, line_items: [{ id: id * 10, external_id: item.external_id, quantity: item.quantity, title: item.title }] };
      this.printJobs.push(job);
      return [201, job];
    }
    if (route === 'GET /print-jobs/') {
      const search = url.searchParams.get('search') ?? '';
      const results = this.printJobs.filter((j) => String(j.external_id).includes(search));
      return [200, { count: results.length, next: null, previous: null, results }];
    }
    if (route === 'GET /print-jobs/{id}/') {
      const job = this.printJobs.find((j) => j.id === Number(url.pathname.split('/')[2]));
      return job ? [200, job] : [404, {}];
    }
    return [404, {}];
  }
}
