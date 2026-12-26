// Andika by SIL International, SIL Open Font License 1.1 (free for commercial use, embedding allowed).
// Licence text: assets/fonts/OFL.txt
import fontkit from '@pdf-lib/fontkit';
import { readFileSync } from 'node:fs';
import type { PDFDocument, PDFFont } from 'pdf-lib';
import type { GlyphCheck } from '../personalisation.ts';

const load = (file: string) => readFileSync(new URL(`../../assets/fonts/${file}`, import.meta.url));

export const REGULAR = load('Andika-Regular.ttf');
export const BOLD = load('Andika-Bold.ttf');

const faces = [REGULAR, BOLD].map((bytes) => fontkit.create(bytes));

export const hasGlyph: GlyphCheck = (codePoint) => faces.every((f) => f.hasGlyphForCodePoint(codePoint));

export async function embedFonts(doc: PDFDocument): Promise<{ regular: PDFFont; bold: PDFFont }> {
  doc.registerFontkit(fontkit);
  return {
    regular: await doc.embedFont(REGULAR, { subset: true }),
    bold: await doc.embedFont(BOLD, { subset: true }),
  };
}
