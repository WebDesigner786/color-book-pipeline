// The PDFs are read back with pdf-lib and pdf.js, not trusted from the code that wrote them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PDFArray, PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { renderPdfPages } from '../scripts/pdf-png.ts';
import { hasGlyph } from '../src/book/fonts.ts';
import { generateBook } from '../src/book/generate.ts';
import { US_LETTER_PAPERBACK as SPEC, coverSize } from '../src/book/spec.ts';
import { checkName, HAIR, InputError, MAX_NAME_LENGTH } from '../src/personalisation.ts';
import type { Personalisation } from '../src/personalisation.ts';
import { SAMPLES } from '../src/samples.ts';

const child = SAMPLES[0]!.child;

async function fonts(bytes: Uint8Array): Promise<Array<{ name: string; embedded: boolean }>> {
  const doc = await PDFDocument.load(bytes);
  const found: Array<{ name: string; embedded: boolean }> = [];
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFDict) || object.get(PDFName.of('Type')) !== PDFName.of('Font')) continue;
    const subtype = object.get(PDFName.of('Subtype'));
    // The descendant of a composite font is checked through its parent.
    if (subtype === PDFName.of('CIDFontType2') || subtype === PDFName.of('CIDFontType0')) continue;
    let font = object;
    const descendants = object.lookup(PDFName.of('DescendantFonts'));
    if (descendants instanceof PDFArray) font = descendants.lookup(0, PDFDict);
    const descriptor = font.lookup(PDFName.of('FontDescriptor'));
    const embedded = descriptor instanceof PDFDict && ['FontFile', 'FontFile2', 'FontFile3'].some((k) => descriptor.has(PDFName.of(k)));
    found.push({ name: String(object.get(PDFName.of('BaseFont'))), embedded });
  }
  return found;
}

async function pageTexts(bytes: Uint8Array): Promise<string[]> {
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  const doc = await task.promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    out.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
  }
  await task.destroy();
  return out;
}

test('interior: 52 pages, 8.75 x 11.25 in with a 0.125 in bleed, fonts embedded', async () => {
  const book = await generateBook(child);
  const doc = await PDFDocument.load(book.interior);
  assert.equal(doc.getPageCount(), 52);
  assert.ok(doc.getPageCount() >= SPEC.minPages && doc.getPageCount() % 2 === 0);
  for (const page of doc.getPages()) {
    assert.deepEqual([page.getWidth(), page.getHeight()], [630, 810]);
    assert.deepEqual(page.getTrimBox(), { x: 9, y: 9, width: 612, height: 792 });
    assert.deepEqual(page.getBleedBox(), { x: 0, y: 0, width: 630, height: 810 });
  }
  const used = await fonts(book.interior);
  assert.ok(used.length >= 2);
  assert.ok(used.every((f) => f.embedded && /Andika/.test(f.name)), JSON.stringify(used));
});

test('interior: nothing is printed outside the safe area, checked on rendered pixels', async () => {
  const scale = 0.5;
  const book = await generateBook(child);
  const pages = await renderPdfPages(book.interior, scale);
  let drawn = 0;
  for (const [index, page] of pages.entries()) {
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (let y = 0; y < page.height; y++) {
      for (let x = 0; x < page.width; x++) {
        if (page.pixels[(y * page.width + x) * 4]! > 200) continue;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
    if (x1 < 0) continue;
    drawn++;
    // 0.625 in from the file edge (bleed plus safety), and 0.875 in on the bound left side.
    const label = `page ${index + 1}: ${[x0, y0, x1, y1].map((v) => v / scale)}`;
    assert.ok(x0 >= 63 * scale - 1, label);
    assert.ok(y0 >= 45 * scale - 1, label);
    assert.ok(x1 <= 585 * scale + 1, label);
    assert.ok(y1 <= 765 * scale + 1, label);
    assert.equal((index + 1) % 2, 1, 'only right-hand pages are drawn');
  }
  assert.equal(drawn, 26, 'title, belongs-to and 24 colouring pages');
});

test('cover: size follows Lulu’s spine formula and text stays inside the safe areas', async () => {
  const book = await generateBook(child);
  const doc = await PDFDocument.load(book.cover);
  assert.equal(doc.getPageCount(), 1);
  const { width, height } = doc.getPage(0).getSize();
  const expected = (8.5 * 2 + 52 / 444 + 0.06 + 0.25) * 72;
  assert.ok(Math.abs(width - expected) < 0.01, `${width} vs ${expected}`);
  assert.equal(height, 11.25 * 72);
  assert.ok(Math.abs(coverSize(SPEC, 52).width - width) < 0.01);
  assert.ok((await fonts(book.cover)).every((f) => f.embedded));

  const { buildCover } = await import('../src/book/cover.ts');
  for (const name of [child.childName, 'W'.repeat(MAX_NAME_LENGTH)]) {
    let cover;
    try {
      cover = await buildCover({ ...child, childName: name }, SPEC, coverSize(SPEC, 52));
    } catch (e) {
      assert.ok(e instanceof InputError);
      continue;
    }
    for (const box of cover.textBoxes) {
      const inside = [cover.safe.back, cover.safe.front].some((s) => box.x0 >= s.x0 - 0.5 && box.x1 <= s.x1 + 0.5 && box.y0 >= s.y0 - 0.5 && box.y1 <= s.y1 + 0.5);
      assert.ok(inside, `"${box.text}" leaves the safe area`);
    }
  }
});

test('the avatar is on every colouring page and changes with the options', async () => {
  const render = async (change: Partial<Personalisation>) => {
    const book = await generateBook({ ...child, childName: 'Sam', dedication: '', ...change });
    const odd = Array.from({ length: 24 }, (_, i) => 5 + i * 2);
    // Only the picture, not the story line under it.
    return (await renderPdfPages(book.interior, 0.4, odd)).map((p) => Buffer.from(p.pixels.subarray(0, Math.round(625 * 0.4) * p.width * 4)));
  };
  const base = await render({});
  for (const change of [{ hair: 'headscarf' }, { glasses: 'none' }, { outfit: 'dress' }] as Array<Partial<Personalisation>>) {
    const other = await render(change);
    // On the sleeping page only the head shows, without glasses, so just the hair changes it.
    const pages = change.hair ? 24 : 23;
    assert.equal(other.filter((pixels, i) => !pixels.equals(base[i]!)).length, pages, JSON.stringify(change));
  }
});

test('every hair style builds', async () => {
  for (const hair of HAIR) assert.equal((await generateBook({ ...child, hair })).pages, 52);
});

test('names: accents and non-Latin names are printed correctly or refused with a reason', async () => {
  assert.equal(checkName('  Zoe\u0308  ', hasGlyph), 'Zoë', 'composed and trimmed');
  for (const name of ['Zoë', 'José-Luis', "O'Brien", 'Łucja', 'Nguyễn Thị', 'Дарья', 'Siân Mair']) {
    assert.equal(checkName(name, hasGlyph), name.normalize('NFC'));
  }
  const refused: Array<[string, RegExp]> = [
    ['', /empty/], ['A'.repeat(MAX_NAME_LENGTH + 1), /longer than/], ['ليلى', /Arabic/], ['נועה', /Hebrew/], ['आरव', /Indic/],
    ['小明', /Chinese/], ['Sam 🎈', /emoji/], ['R2D2', /only contain letters/], ['<b>Sam</b>', /only contain letters/],
  ];
  for (const [name, why] of refused) assert.throws(() => checkName(name, hasGlyph), why, name);
});

test('names: a name too wide for the title is refused, not squeezed or cut', async () => {
  await assert.rejects(generateBook({ ...child, childName: 'M'.repeat(MAX_NAME_LENGTH) }), (e) => e instanceof InputError && /too wide/.test(e.message));
});

test('names: what is accepted really appears in the PDF text, long ones too', async () => {
  for (const childName of ['Maximiliano José', 'Nguyễn Thị Ánh', 'Дарья', 'Alexandrina-Wilhelma']) {
    const book = await generateBook({ ...child, childName, dedication: 'x'.repeat(160) });
    const texts = await pageTexts(book.interior);
    assert.ok(texts[0]!.includes(childName), `${childName} on the title page: ${texts[0]}`);
    assert.ok(texts[2]!.includes(childName));
    assert.ok((await pageTexts(book.cover))[0]!.includes(childName));
  }
});
