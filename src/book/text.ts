import type { PDFFont } from 'pdf-lib';
import { InputError } from '../personalisation.ts';

/** The largest size from `max` down to `min` at which the text fits the width. */
export function fitSize(font: PDFFont, text: string, max: number, min: number, width: number): number {
  for (let size = max; size >= min; size--) {
    if (font.widthOfTextAtSize(text, size) <= width) return size;
  }
  throw new InputError('The child name is too wide to print in the space for it');
}

export function wrap(font: PDFFont, text: string, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (let word of text.split(' ')) {
    const joined = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(joined, size) <= width) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    // A single word wider than the box is broken between characters.
    while (font.widthOfTextAtSize(word, size) > width) {
      const chars = [...word];
      let cut = chars.length - 1;
      while (cut > 1 && font.widthOfTextAtSize(chars.slice(0, cut).join(''), size) > width) cut--;
      lines.push(chars.slice(0, cut).join(''));
      word = chars.slice(cut).join('');
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

export function fitLines(font: PDFFont, text: string, max: number, min: number, width: number, maxLines: number): { size: number; lines: string[] } {
  for (let size = max; size >= min; size--) {
    const lines = wrap(font, text, size, width);
    if (lines.length <= maxLines) return { size, lines };
  }
  throw new InputError('The text is too long for the space for it');
}
