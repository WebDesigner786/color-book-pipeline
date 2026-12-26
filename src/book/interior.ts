import { PDFDocument } from 'pdf-lib';
import type { PDFPage } from 'pdf-lib';
import type { Personalisation } from '../personalisation.ts';
import { avatar } from './avatar.ts';
import { embedFonts } from './fonts.ts';
import { Pen, roundedRect } from './pen.ts';
import type { Box } from './pen.ts';
import * as props from './props.ts';
import { ART_HEIGHT, ART_WIDTH, SCENES } from './scenes.ts';
import { BLEED, GUTTER_EXTRA, SAFETY, assertPageCount, interiorPageSize } from './spec.ts';
import type { ProductSpec } from './spec.ts';
import { fitLines, fitSize } from './text.ts';

export const BOOK_TITLE = 'and the Little Lost Star';

/** The safe area of a right-hand page, in page coordinates with y down. */
export function safeArea(spec: ProductSpec): Box {
  const { width, height } = interiorPageSize(spec);
  return { x0: BLEED + SAFETY + GUTTER_EXTRA, y0: BLEED + SAFETY, x1: width - BLEED - SAFETY, y1: height - BLEED - SAFETY };
}

export interface PageReport {
  page: number;
  bounds: Box;
}

export interface Interior {
  bytes: Uint8Array;
  pages: number;
  /** What was drawn on each non-blank page. */
  report: PageReport[];
}

export async function buildInterior(child: Personalisation, spec: ProductSpec): Promise<Interior> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${child.childName} ${BOOK_TITLE}`);
  const fonts = await embedFonts(doc);
  const size = interiorPageSize(spec);
  const safe = safeArea(spec);
  const middle = (safe.x0 + safe.x1) / 2;
  const width = safe.x1 - safe.x0;
  const report: PageReport[] = [];

  const addPage = (): PDFPage => {
    const page = doc.addPage([size.width, size.height]);
    page.setTrimBox(BLEED, BLEED, spec.trimWidth, spec.trimHeight);
    page.setBleedBox(0, 0, size.width, size.height);
    return page;
  };
  const draw = (paint: (pen: Pen) => void): void => {
    const pen = new Pen(addPage());
    paint(pen);
    pen.finish();
    report.push({ page: doc.getPageCount(), bounds: pen.bounds });
  };
  const outlined = { color: 1, outline: 0, outlineWidth: 1.6 } as const;

  // Page 1: title.
  draw((pen) => {
    const nameSize = fitSize(fonts.bold, child.childName, 70, 28, width - 20);
    pen.text(child.childName, middle, safe.y0 + 80, fonts.bold, nameSize, { align: 'center', ...outlined });
    pen.text('and the', middle, safe.y0 + 132, fonts.bold, 30, { align: 'center' });
    pen.text('Little Lost Star', middle, safe.y0 + 190, fonts.bold, 50, { align: 'center', ...outlined });
    props.sky(pen, [[safe.x0 + 40, 300], [safe.x1 - 50, 280, 14], [safe.x0 + 90, 390, 8], [safe.x1 - 20, 420, 9]]);
    props.pip(pen, middle + 130, 380, 64, 'wink');
    pen.path(`M ${safe.x0 + 30} 690 Q ${middle} 640 ${safe.x1 - 30} 690`, { fill: 'none' });
    avatar(pen, child, middle - 40, 668, { pose: 'wave', mood: 'happy', scale: 1.15 });
    pen.text('A colouring story', middle, safe.y1 - 20, fonts.regular, 20, { align: 'center' });
  });
  addPage();

  // Page 3: belongs to, and the dedication.
  draw((pen) => {
    pen.rect(safe.x0 + 2, safe.y0 + 2, width - 4, safe.y1 - safe.y0 - 4, 26, { fill: 'none' });
    pen.text('This book belongs to', middle, safe.y0 + 90, fonts.bold, 28, { align: 'center' });
    const nameSize = fitSize(fonts.bold, child.childName, 64, 28, width - 60);
    pen.text(child.childName, middle, safe.y0 + 180, fonts.bold, nameSize, { align: 'center', ...outlined });
    pen.line(`M ${safe.x0 + 60} ${safe.y0 + 214} L ${safe.x1 - 60} ${safe.y0 + 214}`);
    if (child.dedication) {
      const { size: s, lines } = fitLines(fonts.regular, child.dedication, 22, 15, width - 80, 4);
      lines.forEach((line, i) => pen.text(line, middle, safe.y0 + 270 + i * s * 1.5, fonts.regular, s, { align: 'center' }));
    }
    avatar(pen, child, middle, 700, { pose: 'cheer', mood: 'happy', scale: 0.82 });
    for (const x of [safe.x0 + 90, safe.x1 - 90]) props.pip(pen, x, 610, 46, 'wink');
  });
  addPage();

  // 24 colouring pages, each followed by a blank back so pens do not show through.
  for (const scene of SCENES) {
    draw((pen) => {
      pen.clipRect(safe.x0, safe.y0, ART_WIDTH, ART_HEIGHT, 22, () => {
        pen.at(safe.x0, safe.y0, () => scene.draw(pen, child));
      });
      pen.path(roundedRect(safe.x0 + 1.5, safe.y0 + 1.5, ART_WIDTH - 3, ART_HEIGHT - 3, 21), { fill: 'none', width: 3 });
      const { size: s, lines } = fitLines(fonts.regular, scene.text(child.childName), 22, 16, width - 16, 3);
      const top = safe.y0 + ART_HEIGHT;
      const start = top + (safe.y1 - top - (lines.length - 1) * s * 1.45) / 2 + s * 0.35;
      lines.forEach((line, i) => pen.text(line, middle, start + i * s * 1.45, fonts.regular, s, { align: 'center' }));
    });
    addPage();
  }

  assertPageCount(spec, doc.getPageCount());
  return { bytes: await doc.save(), pages: doc.getPageCount(), report };
}
