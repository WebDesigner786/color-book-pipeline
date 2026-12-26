// Renders chosen pages large, for a close look: node scripts/peek.ts <pdf> <scale> <page>...
import { readFileSync, writeFileSync } from 'node:fs';
import { renderPdfPages } from './pdf-png.ts';

const [file = '', scale = '1', ...pages] = process.argv.slice(2);
const out = await renderPdfPages(readFileSync(file), Number(scale), pages.map(Number));
out.forEach((p, i) => writeFileSync(new URL(`../tmp/peek-${pages[i]}.png`, import.meta.url), p.png));
