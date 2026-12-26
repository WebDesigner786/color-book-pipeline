// Where the finished PDFs are kept, and the expiring links the printer downloads them from.
// Folder names are keyed hashes, so neither paths nor links can be guessed or contain a name.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type FileName = 'interior.pdf' | 'cover.pdf';

export class FileStore {
  private dir: string;
  private secret: string;
  private baseUrl: () => string;

  constructor(dir: string, secret: string, baseUrl: () => string) {
    this.dir = dir;
    this.secret = secret;
    this.baseUrl = baseUrl;
  }

  private folder(key: string): string {
    return createHmac('sha256', this.secret).update(`folder:${key}`).digest('hex').slice(0, 32);
  }

  /** Writes to a temporary name first, so a crash never leaves half a PDF under the real name. */
  put(key: string, name: FileName, bytes: Uint8Array): string {
    const folder = join(this.dir, this.folder(key));
    mkdirSync(folder, { recursive: true });
    const target = join(folder, name);
    writeFileSync(`${target}.part`, bytes);
    renameSync(`${target}.part`, target);
    return createHash('sha256').update(bytes).digest('hex');
  }

  private signature(path: string, expires: number): string {
    return createHmac('sha256', this.secret).update(`${path}:${expires}`).digest('base64url');
  }

  url(key: string, name: FileName, expires: number): string {
    const path = `${this.folder(key)}/${name}`;
    return `${this.baseUrl()}/files/${path}?exp=${expires}&sig=${this.signature(path, expires)}`;
  }

  /** Returns the file for a valid, unexpired link, otherwise null. */
  open(path: string, expires: number, signature: string, now: number): Buffer | null {
    if (!/^[0-9a-f]{32}\/(interior|cover)\.pdf$/.test(path) || !(expires > now)) return null;
    const expected = Buffer.from(this.signature(path, expires));
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
    const file = join(this.dir, path);
    return existsSync(file) ? readFileSync(file) : null;
  }

  remove(key: string): void {
    rmSync(join(this.dir, this.folder(key)), { recursive: true, force: true });
  }
}
