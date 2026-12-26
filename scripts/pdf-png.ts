// Renders PDF pages with pdf.js (a development dependency only).
import { createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface Rendered {
  png: Buffer;
  width: number;
  height: number;
  /** RGBA pixels. */
  pixels: Uint8ClampedArray;
}

export async function renderPdfPages(bytes: Uint8Array, scale: number, only?: number[]): Promise<Rendered[]> {
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  const doc = await task.promise;
  const numbers = only ?? Array.from({ length: doc.numPages }, (_, i) => i + 1);
  const out: Rendered[] = [];
  for (const number of numbers) {
    const page = await doc.getPage(number);
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
    out.push({
      png: canvas.toBuffer('image/png'),
      width: canvas.width,
      height: canvas.height,
      pixels: context.getImageData(0, 0, canvas.width, canvas.height).data,
    });
  }
  await task.destroy();
  return out;
}
