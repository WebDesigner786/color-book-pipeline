// Turns PDF pages into PNG images so a person can look at them, and builds docs/contact-sheet.png.
// Usage: node scripts/render.ts
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdirSync, writeFileSync } from 'node:fs';
import { generateBook } from '../src/book/generate.ts';
import { SAMPLES } from '../src/samples.ts';
import { renderPdfPages } from './pdf-png.ts';

const out = new URL('../tmp/', import.meta.url);
const docs = new URL('../docs/', import.meta.url);
mkdirSync(out, { recursive: true });
mkdirSync(docs, { recursive: true });

const sheetRows: Array<Array<{ png: Buffer; width: number; height: number }>> = [];
for (const sample of SAMPLES) {
  const book = await generateBook(sample.child);
  writeFileSync(new URL(`${sample.id}-interior.pdf`, out), book.interior);
  writeFileSync(new URL(`${sample.id}-cover.pdf`, out), book.cover);
  writeFileSync(new URL(`${sample.id}-interior.pdf`, docs), book.interior);
  writeFileSync(new URL(`${sample.id}-cover.pdf`, docs), book.cover);
  const all = await renderPdfPages(book.interior, 0.55);
  all.forEach((p, i) => writeFileSync(new URL(`${sample.id}-p${String(i + 1).padStart(2, '0')}.png`, out), p.png));
  const [cover] = await renderPdfPages(book.cover, 0.55);
  if (!cover) throw new Error('Cover did not render');
  writeFileSync(new URL(`${sample.id}-cover.png`, out), cover.png);
  const drawn = all.filter((_, i) => i === 0 || i === 2 || (i >= 4 && i % 2 === 0));
  sheetRows.push([cover, ...drawn]);
  console.log(`${sample.id}: ${book.pages} interior pages`);
}

// One picture per sample of all drawn pages, plus a short contact sheet for the repository.
async function sheet(items: Array<{ png: Buffer; width: number; height: number }>, columns: number, cellW: number, cellH: number, file: URL): Promise<void> {
  const gap = 14;
  const rows = Math.ceil(items.length / columns);
  const canvas = createCanvas(columns * (cellW + gap) + gap, rows * (cellH + gap) + gap);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8a8f99';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const [i, item] of items.entries()) {
    const scale = Math.min(cellW / item.width, cellH / item.height);
    const x = gap + (i % columns) * (cellW + gap) + (cellW - item.width * scale) / 2;
    const y = gap + Math.floor(i / columns) * (cellH + gap) + (cellH - item.height * scale) / 2;
    ctx.drawImage(await loadImage(item.png), x, y, item.width * scale, item.height * scale);
  }
  writeFileSync(file, await canvas.encode('png'));
}

for (const [i, sample] of SAMPLES.entries()) {
  const [cover, ...pages] = sheetRows[i] ?? [];
  if (cover) await sheet([cover], 1, cover.width, cover.height, new URL(`${sample.id}-cover-large.png`, out));
  await sheet(pages.slice(0, 14), 7, 300, 386, new URL(`${sample.id}-sheet-a.png`, out));
  await sheet(pages.slice(14), 6, 300, 386, new URL(`${sample.id}-sheet-b.png`, out));
}
const covers = sheetRows.map((r) => r[0]).filter((c) => c !== undefined);
const picks = sheetRows.flatMap((r) => [1, 2, 3, 5, 11, 14, 22, 26].map((i) => r[i]).filter((c) => c !== undefined));
await sheet(covers, covers.length, 620, 390, new URL('contact-covers.png', docs));
await sheet(picks, 8, 230, 296, new URL('contact-sheet.png', docs));
