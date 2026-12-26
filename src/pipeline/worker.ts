// Moves each job one step at a time. Every step is safe to run again after a crash.
import type { AlertSink } from '../alerts.ts';
import { US_LETTER_PAPERBACK, coverSize } from '../book/spec.ts';
import { buildCover } from '../book/cover.ts';
import { buildInterior, BOOK_TITLE } from '../book/interior.ts';
import type { FileStore } from '../files.ts';
import { LuluError } from '../lulu/client.ts';
import type { Lulu, PrintJob, ShippingLevel, Tracking } from '../lulu/client.ts';
import { InputError } from '../personalisation.ts';
import type { Personalisation } from '../personalisation.ts';
import type { Fulfiller } from '../shopify/fulfil.ts';
import type { ShippingAddress } from '../shopify/order.ts';
import type { Job, JobStore, Patch, State } from '../store/jobs.ts';

export interface WorkerOptions {
  contactEmail: string;
  shippingLevel: ShippingLevel;
  productionDelayMinutes: number;
  maxAttempts: number;
  backoffBaseMs: number;
  backoffCapMs: number;
  leaseMs: number;
  /** How long to wait after an unanswered submit before trying again. */
  settleMs: number;
  pollMs: number;
  validationPollMs: number;
  maxValidationPolls: number;
  linkLifetimeMs: number;
  retentionMs: number;
}

export const DEFAULTS: Omit<WorkerOptions, 'contactEmail'> = {
  shippingLevel: 'PRIORITY_MAIL',
  productionDelayMinutes: 120,
  maxAttempts: 6,
  backoffBaseMs: 30_000,
  backoffCapMs: 3_600_000,
  leaseMs: 5 * 60_000,
  settleMs: 2 * 60_000,
  pollMs: 6 * 3_600_000,
  validationPollMs: 20_000,
  maxValidationPolls: 90,
  linkLifetimeMs: 7 * 86_400_000,
  retentionMs: 60 * 86_400_000,
};

export interface WorkerDeps {
  store: JobStore;
  lulu: Lulu;
  files: FileStore;
  alerts: AlertSink;
  fulfiller: Fulfiller;
  now: () => number;
  options: WorkerOptions;
}

const SPEC = US_LETTER_PAPERBACK;
const PRINT_FAILED = ['REJECTED', 'CANCELED', 'ERROR'];
const PRINT_DONE = ['SHIPPED', 'DELIVERED'];

/** A step that must stop the job and tell a person, without retrying. */
class Fatal extends Error {}

export class Worker {
  private deps: WorkerDeps;

  constructor(deps: WorkerDeps) {
    this.deps = deps;
  }

  /** Runs due steps until none is due. Returns how many ran. */
  async drain(limit = 500): Promise<number> {
    let steps = 0;
    while (steps < limit && (await this.step())) steps++;
    return steps;
  }

  async step(): Promise<boolean> {
    const { store, now, options } = this.deps;
    const job = store.claim(now(), options.leaseMs);
    if (!job) return false;
    try {
      await this.run(job);
    } catch (e) {
      this.failed(job, e);
    }
    return true;
  }

  /**
   * Deletes PDFs and personal data some time after a job is finished, and any PDFs left behind
   * by a crash in the middle of a delete.
   */
  purge(): number {
    const { store, files, now, options } = this.deps;
    const keys = store.redact({ closedBefore: now() - options.retentionMs });
    for (const key of store.keysWithoutData()) files.remove(key);
    return keys.length;
  }

  private move(job: Job, state: State, patch: Patch = {}, delayMs = 0): boolean {
    const { store, now } = this.deps;
    const closed = state === 'fulfilled' ? { closed_at: now() } : {};
    return store.save(job, { ...patch, ...closed, state, attempts: 0, polls: 0, next_run_at: now() + delayMs }, true);
  }

  private wait(job: Job, patch: Patch, delayMs: number): boolean {
    return this.deps.store.save(job, { ...patch, next_run_at: this.deps.now() + delayMs }, true);
  }

  private alert(job: Job, problem: string, todo: string): void {
    this.deps.alerts.raise({ order: job.order_name || job.order_gid, job: job.key, problem, todo });
  }

  private kill(job: Job, state: 'dead' | 'rejected', problem: string, todo: string): void {
    const saved = this.deps.store.save(job, { state, failed_state: job.state, reason: problem, closed_at: this.deps.now() }, true);
    if (saved) this.alert(job, problem, todo);
  }

  private failed(job: Job, error: unknown): void {
    const { options } = this.deps;
    const message = (error as Error).message;
    if (error instanceof InputError) {
      return this.kill(job, 'rejected', message, 'Contact the customer and correct the personalisation.');
    }
    const refused = error instanceof LuluError && (error.status === 400 || error.status === 422);
    if (error instanceof Fatal || refused) {
      return this.kill(job, 'dead', message, `Check the order, fix the cause, then run: npm run jobs -- retry ${job.key}`);
    }
    // Being rate limited is not a failure of this job.
    if (error instanceof LuluError && error.status === 429) {
      this.wait(job, {}, 60_000);
      return;
    }
    const attempts = job.attempts + 1;
    if (attempts >= options.maxAttempts) {
      return this.kill(job, 'dead', `${message} (tried ${attempts} times)`, `When the service is back, run: npm run jobs -- retry ${job.key}`);
    }
    this.wait(job, { attempts }, Math.min(options.backoffBaseMs * 2 ** (attempts - 1), options.backoffCapMs));
  }

  private links(job: Job) {
    const expires = this.deps.now() + this.deps.options.linkLifetimeMs;
    return { interior: this.deps.files.url(job.key, 'interior.pdf', expires), cover: this.deps.files.url(job.key, 'cover.pdf', expires) };
  }

  private async run(job: Job): Promise<void> {
    switch (job.state) {
      case 'queued':
        return this.render(job);
      case 'rendered':
        return this.askValidation(job);
      case 'validating':
        return this.readValidation(job);
      case 'validated':
        this.move(job, 'submitting');
        return;
      case 'submitting':
        return this.submit(job);
      case 'submitted':
        return this.follow(job);
      case 'shipped':
        return this.fulfil(job);
      default:
        return;
    }
  }

  private async render(job: Job): Promise<void> {
    const { lulu, files } = this.deps;
    const child = JSON.parse(job.child as string) as Personalisation;
    const interior = await buildInterior(child, SPEC);
    // Lulu's own cover size is used; a large difference from the published formula stops the job.
    const dims = await lulu.coverDimensions(SPEC.podPackageId, interior.pages);
    const local = coverSize(SPEC, interior.pages);
    if (Math.abs(dims.width - local.width) > 9 || Math.abs(dims.height - local.height) > 9) {
      throw new Fatal(`Lulu's cover size (${dims.width} x ${dims.height} pt) does not match the expected size`);
    }
    const cover = await buildCover(child, SPEC, dims);
    const saved = this.move(job, 'rendered', {
      pages: interior.pages,
      interior_sha: files.put(job.key, 'interior.pdf', interior.bytes),
      cover_sha: files.put(job.key, 'cover.pdf', cover.bytes),
    });
    // A privacy delete that arrived during the render has already run: these files must not stay.
    if (!saved && this.deps.store.get(job.key)?.child === null) files.remove(job.key);
  }

  private async askValidation(job: Job): Promise<void> {
    const { lulu, store } = this.deps;
    const links = this.links(job);
    if (job.interior_validation === null) {
      const id = await lulu.validateInterior(links.interior, SPEC.podPackageId);
      if (!store.save(job, { interior_validation: id }, false)) return;
    }
    const cover = await lulu.validateCover(links.cover, SPEC.podPackageId, job.pages as number);
    this.move(job, 'validating', { cover_validation: cover }, this.deps.options.validationPollMs);
  }

  private async readValidation(job: Job): Promise<void> {
    const { lulu, options } = this.deps;
    const interior = await lulu.interiorValidation(job.interior_validation as number);
    const cover = await lulu.coverValidation(job.cover_validation as number);
    const errors = [...interior.errors.map((e) => `inside pages: ${e}`), ...cover.errors.map((e) => `cover: ${e}`)];
    if (interior.status === 'ERROR' || cover.status === 'ERROR') {
      throw new Fatal(`Lulu refused the PDF (${errors.join('; ') || 'no reason given'})`);
    }
    // The docs list both VALIDATED and NORMALIZED as successful final states for an interior.
    if (['VALIDATED', 'NORMALIZED'].includes(interior.status) && cover.status === 'NORMALIZED') {
      this.move(job, 'validated');
      return;
    }
    if (job.polls + 1 >= options.maxValidationPolls) throw new Fatal('Lulu did not finish checking the PDFs in time');
    this.wait(job, { polls: job.polls + 1, attempts: 0 }, options.validationPollMs);
  }

  private async submit(job: Job): Promise<void> {
    const { lulu, store, now, options } = this.deps;
    // Lulu documents no idempotency key, so look for our own reference before creating anything.
    const existing = await lulu.findPrintJob(job.key);
    if (existing) {
      this.move(job, 'submitted', { print_job_id: existing.id, print_status: existing.status });
      return;
    }
    if (job.submit_tried_at !== null && now() - job.submit_tried_at < options.settleMs) {
      // An earlier request may still be on its way.
      this.wait(job, {}, options.settleMs - (now() - job.submit_tried_at));
      return;
    }
    // Cancelled while an earlier request was unanswered: that request made nothing, so make nothing now.
    if (store.isCancelled(job.order_gid)) {
      this.move(job, 'cancelled', { closed_at: now() });
      return;
    }
    if (!job.child || !job.shipping) throw new Fatal('The personal data for this order has been removed');
    const shipping = JSON.parse(job.shipping) as ShippingAddress;
    const child = JSON.parse(job.child) as Personalisation;
    const links = this.links(job);
    // Written before the request, and only if the job is still ours: a cancellation stops it here.
    if (!store.save(job, { submit_tried_at: now() }, false)) return;
    const made = await lulu.createPrintJob({
      external_id: job.key,
      contact_email: options.contactEmail,
      shipping_level: options.shippingLevel,
      production_delay: options.productionDelayMinutes,
      shipping_address: {
        ...(Object.fromEntries(Object.entries(shipping).filter(([, v]) => v !== '')) as Partial<ShippingAddress>),
        // The shop's address, not the buyer's: the printer does not need it.
        email: options.contactEmail,
      },
      line_items: [
        {
          external_id: job.line_item_gid,
          title: `${child.childName} ${BOOK_TITLE}`,
          quantity: job.quantity,
          printable_normalization: {
            pod_package_id: SPEC.podPackageId,
            interior: { source_url: links.interior },
            cover: { source_url: links.cover },
          },
        },
      ],
    });
    if (!this.move(job, 'submitted', { print_job_id: made.id, print_status: made.status }, options.pollMs)) {
      this.alert(job, 'The order changed while the print job was being created (cancelled, or another worker took it)', `Check Lulu print job ${made.id} and cancel it by hand if it should not print.`);
    }
  }

  private async follow(job: Job): Promise<void> {
    const { lulu, options } = this.deps;
    const print: PrintJob = await lulu.printJob(job.print_job_id as number);
    const seen = { print_status: print.status, attempts: 0 };
    if (PRINT_DONE.includes(print.status)) {
      this.move(job, 'shipped', { print_status: print.status, tracking: JSON.stringify(print.tracking) });
      return;
    }
    if (PRINT_FAILED.includes(print.status)) {
      this.deps.store.save(job, { print_status: print.status }, false);
      throw new Fatal(`Lulu print job ${print.id} is ${print.status}`);
    }
    if (print.status === 'UNPAID' && job.warned !== 'UNPAID') {
      this.alert(job, `Lulu print job ${print.id} is waiting for payment`, 'Pay it, or check the payment method on the Lulu account.');
      this.wait(job, { ...seen, warned: 'UNPAID' }, options.pollMs);
      return;
    }
    this.wait(job, seen, options.pollMs);
  }

  private async fulfil(job: Job): Promise<void> {
    const tracking = JSON.parse(job.tracking ?? '[]') as Tracking[];
    await this.deps.fulfiller.fulfil({ orderGid: job.order_gid, lineItemGid: job.line_item_gid, tracking });
    this.move(job, 'fulfilled');
  }
}
