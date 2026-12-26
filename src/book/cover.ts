// One-piece paperback cover: back, spine, front. No spine text (Lulu advises none at 80 pages or fewer).
import { PDFDocument } from 'pdf-lib';
import type { Personalisation } from '../personalisation.ts';
import { avatar } from './avatar.ts';
import { embedFonts } from './fonts.ts';
import { Pen, roundedRect } from './pen.ts';
import type { Box, Color } from './pen.ts';
import * as props from './props.ts';
import { BLEED, SAFETY } from './spec.ts';
import type { ProductSpec } from './spec.ts';
import { fitLines, fitSize } from './text.ts';

const NIGHT: Color = [0.13, 0.17, 0.4];
const GOLD: Color = [1, 0.82, 0.28];
const SKY: Color = [0.82, 0.91, 1];
const GRASS: Color = [0.66, 0.85, 0.55];
const CLOTH: Color = [0.95, 0.52, 0.45];

export interface Cover {
  bytes: Uint8Array;
  width: number;
  height: number;
  /** Bounds of each piece of text, for checking the safe area. */
  textBoxes: Array<Box & { text: string }>;
  safe: { back: Box; front: Box };
}

export async function buildCover(child: Personalisation, spec: ProductSpec, dims: { width: number; height: number }): Promise<Cover> {
  const doc = await PDFDocument.create();
  const fonts = await embedFonts(doc);
  const page = doc.addPage([dims.width, dims.height]);
  const spine = dims.width - 2 * spec.trimWidth - 2 * BLEED;
  if (spine < 0) throw new Error(`Cover width ${dims.width} is too small for this trim size`);
  const frontX = BLEED + spec.trimWidth + spine;
  const safeBox = (x: number): Box => ({ x0: x + SAFETY, y0: BLEED + SAFETY, x1: x + spec.trimWidth - SAFETY, y1: BLEED + spec.trimHeight - SAFETY });
  const safe = { back: safeBox(BLEED), front: safeBox(frontX) };

  const pen = new Pen(page);
  pen.rect(-2, -2, dims.width + 4, dims.height + 4, 0, { fill: NIGHT, stroke: 'none' });
  for (const [x, y, r] of [[22, 40, 10], [600, 260, 7], [590, 60, 12], [30, 390, 8], [590, 470, 9], [44, 760, 9], [300, 28, 8], [560, 735, 7]] as const) {
    for (const shift of [BLEED, frontX]) pen.circle(shift + x, y, r / 3, { fill: GOLD, stroke: 'none' });
  }

  // Front.
  const front = safe.front;
  const middle = (front.x0 + front.x1) / 2;
  const width = front.x1 - front.x0;
  const nameSize = fitSize(fonts.bold, child.childName, 68, 30, width - 8);
  pen.text(child.childName, middle, front.y0 + 66, fonts.bold, nameSize, { align: 'center', color: GOLD });
  pen.text('and the Little Lost Star', middle, front.y0 + 118, fonts.bold, 36, { align: 'center', color: 1 });
  const top = front.y0 + 145;
  const height = front.y1 - 40 - top;
  pen.clipRect(front.x0, top, width, height, 28, () => {
    pen.rect(front.x0, top, width, height, 0, { fill: SKY, stroke: 'none' });
    props.cloud(pen, front.x0 + 80, top + 70);
    pen.withFill([1, 0.96, 0.75], () => props.moon(pen, front.x1 - 90, top + 90, 52));
    pen.path(`M ${front.x0 - 10} ${top + height - 90} Q ${middle} ${top + height - 170} ${front.x1 + 10} ${top + height - 90} L ${front.x1 + 10} ${top + height + 10} L ${front.x0 - 10} ${top + height + 10} Z`, { fill: GRASS });
    avatar(pen, child, middle - 80, top + height - 50, { pose: 'wave', mood: 'happy', scale: 1.3, clothes: CLOTH });
    pen.at(middle + 130, top + height - 185, () => {
      pen.circle(0, 0, 92, { fill: [1, 0.96, 0.75], stroke: 'none' });
      props.pip(pen, 0, 0, 74, 'happy', GOLD);
    });
  });
  pen.path(roundedRect(front.x0, top, width, height, 28), { fill: 'none', stroke: 1, width: 5 });
  pen.text('A personalised colouring story', middle, front.y1 - 8, fonts.regular, 20, { align: 'center', color: 1 });

  // Back.
  const back = safe.back;
  const backMiddle = (back.x0 + back.x1) / 2;
  const blurb = `A little star has lost its way. Can ${child.childName} help it get home? Twenty-four pages to colour, starring ${child.childName}.`;
  const { size, lines } = fitLines(fonts.regular, blurb, 24, 18, back.x1 - back.x0 - 40, 6);
  lines.forEach((line, i) => pen.text(line, backMiddle, back.y0 + 120 + i * size * 1.6, fonts.regular, size, { align: 'center', color: 1 }));
  pen.circle(backMiddle, 530, 150, { fill: SKY, stroke: 1, width: 5 });
  avatar(pen, child, backMiddle - 34, 648, { pose: 'cheer', mood: 'happy', scale: 0.75, clothes: CLOTH });
  props.pip(pen, backMiddle + 82, 560, 36, 'wink', GOLD);
  pen.finish();

  return { bytes: await doc.save(), width: dims.width, height: dims.height, textBoxes: pen.textBoxes, safe };
}
