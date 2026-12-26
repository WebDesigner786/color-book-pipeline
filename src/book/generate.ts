import type { Personalisation } from '../personalisation.ts';
import { buildCover } from './cover.ts';
import { buildInterior } from './interior.ts';
import { US_LETTER_PAPERBACK, coverSize } from './spec.ts';
import type { ProductSpec } from './spec.ts';

export interface Book {
  interior: Uint8Array;
  cover: Uint8Array;
  pages: number;
}

export async function generateBook(child: Personalisation, spec: ProductSpec = US_LETTER_PAPERBACK, coverDims?: { width: number; height: number }): Promise<Book> {
  const interior = await buildInterior(child, spec);
  const cover = await buildCover(child, spec, coverDims ?? coverSize(spec, interior.pages));
  return { interior: interior.bytes, cover: cover.bytes, pages: interior.pages };
}
