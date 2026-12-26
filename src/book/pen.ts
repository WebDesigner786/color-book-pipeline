// A very small vector drawing surface over pdf-lib. Coordinates run x right, y down, in points.
// Shapes are filled (white by default) and then outlined, so a shape drawn later hides what is
// behind it. That is what keeps the line art free of crossing lines.
import {
  LineCapStyle,
  LineJoinStyle,
  TextRenderingMode,
  appendBezierCurve,
  beginText,
  clip,
  closePath,
  concatTransformationMatrix,
  endPath,
  endText,
  fill,
  fillAndStroke,
  PDFOperator as Operator,
  PDFOperatorNames,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  setFillingGrayscaleColor,
  setFillingRgbColor,
  setFontAndSize,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingGrayscaleColor,
  setStrokingRgbColor,
  setTextMatrix,
  setTextRenderingMode,
  showText,
  stroke,
} from 'pdf-lib';
import type { PDFFont, PDFOperator, PDFPage } from 'pdf-lib';

/** A number is a grey level (0 black, 1 white). A triple is RGB, 0..1. */
export type Color = number | readonly [number, number, number];
export type Point = readonly [number, number];
export interface Style {
  fill?: Color | 'none';
  stroke?: Color | 'none';
  width?: number;
  evenOdd?: boolean;
  /** The width is part of the shape (a limb, a stem), so it scales with it. Ink lines do not. */
  solid?: boolean;
}
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
type Matrix = readonly [number, number, number, number, number, number];
type Segment = { c: 'M' | 'L'; p: [Point] } | { c: 'C'; p: [Point, Point, Point] } | { c: 'Z'; p: [] };

export const BLACK = 0;
export const WHITE = 1;
export const LINE = 2.6;

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

/** Parses M, L, Q, C and Z commands; lower-case letters are relative, as in SVG. */
export function parsePath(d: string): Segment[] {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+/g) ?? [];
  const out: Segment[] = [];
  let i = 0;
  let command = '';
  let current: Point = [0, 0];
  let start: Point = [0, 0];
  const fail = (): never => {
    throw new Error(`Bad path: ${d}`);
  };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i] ?? '')) command = tokens[i++] as string;
    const upper = command.toUpperCase();
    if (upper === 'Z') {
      out.push({ c: 'Z', p: [] });
      current = start;
      command = '';
      continue;
    }
    const base = command === upper ? ([0, 0] as Point) : current;
    const read = (): Point => {
      const x = Number(tokens[i++]);
      const y = Number(tokens[i++]);
      if (Number.isNaN(x) || Number.isNaN(y)) fail();
      return [base[0] + x, base[1] + y];
    };
    if (upper === 'M' || upper === 'L') {
      current = read();
      if (upper === 'M') start = current;
      out.push({ c: upper, p: [current] });
    } else if (upper === 'Q') {
      const q = read();
      const end = read();
      const c1: Point = [current[0] + (2 / 3) * (q[0] - current[0]), current[1] + (2 / 3) * (q[1] - current[1])];
      const c2: Point = [end[0] + (2 / 3) * (q[0] - end[0]), end[1] + (2 / 3) * (q[1] - end[1])];
      current = end;
      out.push({ c: 'C', p: [c1, c2, end] });
    } else if (upper === 'C') {
      const c1 = read();
      const c2 = read();
      current = read();
      out.push({ c: 'C', p: [c1, c2, current] });
    } else {
      fail();
    }
  }
  return out;
}

const n = (v: number): string => (Math.round(v * 100) / 100).toString();

export class Pen {
  private page: PDFPage;
  private matrix: Matrix = [1, 0, 0, 1, 0, 0];
  private defaultFill: Color = WHITE;
  private clips: Box[] = [];
  private fontKeys = new Map<PDFFont, ReturnType<PDFPage['node']['newFontDictionary']>>();
  /** Bounds of everything drawn, in page coordinates (y down), after clipping. */
  bounds: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  /** Bounds of each piece of text. */
  textBoxes: Array<Box & { text: string }> = [];

  constructor(page: PDFPage) {
    this.page = page;
    this.emit(pushGraphicsState(), concatTransformationMatrix(1, 0, 0, -1, 0, page.getHeight()));
    this.emit(setLineCap(LineCapStyle.Round), setLineJoin(LineJoinStyle.Round));
  }

  finish(): void {
    this.emit(popGraphicsState());
  }

  private emit(...ops: PDFOperator[]): void {
    this.page.pushOperators(...ops);
  }

  private scale(): number {
    return Math.hypot(this.matrix[0], this.matrix[1]);
  }

  private apply([x, y]: Point): Point {
    const m = this.matrix;
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }

  private boxOf(points: Point[], pad: number): Box {
    const scale = this.scale();
    const mapped = points.map((p) => this.apply(p));
    const xs = mapped.map((p) => p[0]);
    const ys = mapped.map((p) => p[1]);
    let box: Box = {
      x0: Math.min(...xs) - pad * scale,
      y0: Math.min(...ys) - pad * scale,
      x1: Math.max(...xs) + pad * scale,
      y1: Math.max(...ys) + pad * scale,
    };
    for (const c of this.clips) {
      box = { x0: Math.max(box.x0, c.x0), y0: Math.max(box.y0, c.y0), x1: Math.min(box.x1, c.x1), y1: Math.min(box.y1, c.y1) };
    }
    return box;
  }

  private grow(box: Box): void {
    if (box.x0 > box.x1 || box.y0 > box.y1) return;
    const b = this.bounds;
    this.bounds = { x0: Math.min(b.x0, box.x0), y0: Math.min(b.y0, box.y0), x1: Math.max(b.x1, box.x1), y1: Math.max(b.y1, box.y1) };
  }

  /** Runs `draw` with a translate, rotate (degrees), scale and optional mirror applied. */
  at(x: number, y: number, draw: () => void, opts: { scale?: number; rotate?: number; flip?: boolean } = {}): void {
    const s = opts.scale ?? 1;
    const a = ((opts.rotate ?? 0) * Math.PI) / 180;
    const sx = opts.flip ? -s : s;
    const m: Matrix = [Math.cos(a) * sx, Math.sin(a) * sx, -Math.sin(a) * s, Math.cos(a) * s, x, y];
    const before = this.matrix;
    this.matrix = multiply(before, m);
    this.emit(pushGraphicsState(), concatTransformationMatrix(m[0], m[1], m[2], m[3], m[4], m[5]));
    draw();
    this.emit(popGraphicsState());
    this.matrix = before;
  }

  /** Shapes drawn without their own fill use `color`: for the few coloured things on the cover. */
  withFill(color: Color, draw: () => void): void {
    const before = this.defaultFill;
    this.defaultFill = color;
    draw();
    this.defaultFill = before;
  }

  clipRect(x: number, y: number, w: number, h: number, r: number, draw: () => void): void {
    this.emit(pushGraphicsState());
    this.build(parsePath(roundedRect(x, y, w, h, r)));
    this.emit(clip(), endPath());
    this.clips.push(this.boxOf([[x, y], [x + w, y + h]], 0));
    draw();
    this.clips.pop();
    this.emit(popGraphicsState());
  }

  private build(segments: Segment[]): void {
    for (const s of segments) {
      if (s.c === 'M') this.emit(moveTo(s.p[0][0], s.p[0][1]));
      else if (s.c === 'L') this.emit(lineTo(s.p[0][0], s.p[0][1]));
      else if (s.c === 'C') this.emit(appendBezierCurve(s.p[0][0], s.p[0][1], s.p[1][0], s.p[1][1], s.p[2][0], s.p[2][1]));
      else this.emit(closePath());
    }
  }

  private fillColor(c: Color): PDFOperator {
    return typeof c === 'number' ? setFillingGrayscaleColor(c) : setFillingRgbColor(c[0], c[1], c[2]);
  }

  private strokeColor(c: Color): PDFOperator {
    return typeof c === 'number' ? setStrokingGrayscaleColor(c) : setStrokingRgbColor(c[0], c[1], c[2]);
  }

  path(d: string, style: Style = {}): void {
    const segments = parsePath(d);
    const fillWith = style.fill ?? this.defaultFill;
    const strokeWith = style.stroke ?? BLACK;
    const width = style.solid ? (style.width ?? LINE) : (style.width ?? LINE) / this.scale();
    if (fillWith === 'none' && strokeWith === 'none') return;
    if (fillWith !== 'none') this.emit(this.fillColor(fillWith));
    if (strokeWith !== 'none') this.emit(this.strokeColor(strokeWith), setLineWidth(width));
    this.build(segments);
    if (fillWith !== 'none' && strokeWith !== 'none') this.emit(style.evenOdd ? Operator.of(PDFOperatorNames.FillEvenOddAndStroke) : fillAndStroke());
    else if (fillWith !== 'none') this.emit(fill());
    else this.emit(stroke());
    const points = segments.flatMap((s) => s.p as Point[]);
    this.grow(this.boxOf(points, strokeWith === 'none' ? 0 : width / 2));
  }

  line(d: string, width = LINE, color: Color = BLACK): void {
    this.path(d, { fill: 'none', stroke: color, width });
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, style: Style = {}): void {
    this.path(ellipsePath(cx, cy, rx, ry), style);
  }

  circle(cx: number, cy: number, r: number, style: Style = {}): void {
    this.ellipse(cx, cy, r, r, style);
  }

  rect(x: number, y: number, w: number, h: number, r = 0, style: Style = {}): void {
    this.path(roundedRect(x, y, w, h, r), style);
  }

  poly(points: readonly Point[], style: Style = {}): void {
    this.path(`M ${points.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L ')} Z`, style);
  }

  /** An outlined tube with round ends: used for arms, legs, stems, branches. */
  tube(d: string, width: number, inner: Color = WHITE, line = LINE): void {
    this.path(d, { fill: 'none', width, solid: true });
    this.path(d, { fill: 'none', stroke: inner, width: width - (2 * line) / this.scale(), solid: true });
  }

  /** The outline of several overlapping circles as one shape: clouds, curls, tree tops. */
  blob(circles: ReadonlyArray<readonly [number, number, number]>, inner: Color = WHITE, line = LINE): void {
    for (const [x, y, r] of circles) this.circle(x, y, r, { fill: inner, width: line * 2 });
    for (const [x, y, r] of circles) this.circle(x, y, r - 0.1, { fill: inner, stroke: 'none' });
  }

  text(value: string, x: number, y: number, font: PDFFont, size: number, opts: { align?: 'left' | 'center'; color?: Color; outline?: Color; outlineWidth?: number } = {}): void {
    const width = font.widthOfTextAtSize(value, size);
    const left = opts.align === 'center' ? x - width / 2 : x;
    let key = this.fontKeys.get(font);
    if (!key) {
      key = this.page.node.newFontDictionary(font.name, font.ref);
      this.fontKeys.set(font, key);
    }
    const show = (mode: TextRenderingMode, ...setup: PDFOperator[]) =>
      this.emit(
        pushGraphicsState(),
        ...setup,
        beginText(),
        setFontAndSize(key, size),
        setTextRenderingMode(mode),
        // Flip back so the letters are upright in the y-down space.
        setTextMatrix(1, 0, 0, -1, left, y),
        showText(font.encodeText(value)),
        endText(),
        popGraphicsState(),
      );
    if (opts.outline !== undefined) {
      show(TextRenderingMode.Outline, this.strokeColor(opts.outline), setLineWidth((opts.outlineWidth ?? 1.6) * 2));
    }
    show(TextRenderingMode.Fill, this.fillColor(opts.color ?? BLACK));
    const box = this.boxOf([[left, y - size * 0.95], [left + width, y + size * 0.3]], 0);
    this.textBoxes.push({ ...box, text: value });
    this.grow(box);
  }
}

export function roundedRect(x: number, y: number, w: number, h: number, r: number): string {
  if (r <= 0) return `M ${n(x)} ${n(y)} L ${n(x + w)} ${n(y)} L ${n(x + w)} ${n(y + h)} L ${n(x)} ${n(y + h)} Z`;
  return (
    `M ${n(x + r)} ${n(y)} L ${n(x + w - r)} ${n(y)} Q ${n(x + w)} ${n(y)} ${n(x + w)} ${n(y + r)} ` +
    `L ${n(x + w)} ${n(y + h - r)} Q ${n(x + w)} ${n(y + h)} ${n(x + w - r)} ${n(y + h)} ` +
    `L ${n(x + r)} ${n(y + h)} Q ${n(x)} ${n(y + h)} ${n(x)} ${n(y + h - r)} ` +
    `L ${n(x)} ${n(y + r)} Q ${n(x)} ${n(y)} ${n(x + r)} ${n(y)} Z`
  );
}

export function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  const k = 0.5523;
  return (
    `M ${n(cx + rx)} ${n(cy)} C ${n(cx + rx)} ${n(cy + ry * k)} ${n(cx + rx * k)} ${n(cy + ry)} ${n(cx)} ${n(cy + ry)} ` +
    `C ${n(cx - rx * k)} ${n(cy + ry)} ${n(cx - rx)} ${n(cy + ry * k)} ${n(cx - rx)} ${n(cy)} ` +
    `C ${n(cx - rx)} ${n(cy - ry * k)} ${n(cx - rx * k)} ${n(cy - ry)} ${n(cx)} ${n(cy - ry)} ` +
    `C ${n(cx + rx * k)} ${n(cy - ry)} ${n(cx + rx)} ${n(cy - ry * k)} ${n(cx + rx)} ${n(cy)} Z`
  );
}
