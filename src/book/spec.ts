// Print geometry. Sources (read 2026-12-26):
// - Lulu Book Creation Guide: https://assets.lulu.com/media/guides/en/lulu-book-creation-guide.pdf
//   0.125 in bleed, 0.5 in safety margin, paperback spine = pages/444 + 0.06 in, paperback minimum 32 pages,
//   no spine text at 80 pages or fewer, gutter addition 0 in under 60 pages, fonts embedded.
// - Lulu Product Specification Sheet: https://assets.lulu.com/media/specs/lulu-print-api-spec-sheet.xlsx
//   US Letter black-and-white paperback: 32 to 800 pages, 444 pages per inch.

export const PT = 72;
export const BLEED = 0.125 * PT;
export const SAFETY = 0.5 * PT;
/** Extra room on the bound (left) edge of right-hand pages. Lulu asks for none under 60 pages; this is our choice. */
export const GUTTER_EXTRA = 0.25 * PT;

export interface ProductSpec {
  podPackageId: string;
  trimWidth: number;
  trimHeight: number;
  minPages: number;
  maxPages: number;
  pagesPerInch: number;
}

export const US_LETTER_PAPERBACK: ProductSpec = {
  podPackageId: '0850X1100.BW.STD.PB.060UW444.MXX',
  trimWidth: 8.5 * PT,
  trimHeight: 11 * PT,
  minPages: 32,
  maxPages: 800,
  pagesPerInch: 444,
};

export function interiorPageSize(spec: ProductSpec): { width: number; height: number } {
  return { width: spec.trimWidth + 2 * BLEED, height: spec.trimHeight + 2 * BLEED };
}

export function spineWidth(spec: ProductSpec, pages: number): number {
  return (pages / spec.pagesPerInch + 0.06) * PT;
}

/** Local formula. In production the worker asks Lulu's cover-dimensions endpoint and compares. */
export function coverSize(spec: ProductSpec, pages: number): { width: number; height: number } {
  return {
    width: 2 * spec.trimWidth + spineWidth(spec, pages) + 2 * BLEED,
    height: spec.trimHeight + 2 * BLEED,
  };
}

export function assertPageCount(spec: ProductSpec, pages: number): void {
  if (pages < spec.minPages || pages > spec.maxPages || pages % 2 !== 0) {
    throw new Error(`Page count ${pages} is not allowed for ${spec.podPackageId} (${spec.minPages}-${spec.maxPages}, even)`);
  }
}
