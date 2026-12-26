// Original scenery and friends, all drawn from simple outlined shapes.
import { BLACK, WHITE } from './pen.ts';
import type { Color, Pen } from './pen.ts';
import { starPath } from './avatar.ts';

const dot = (pen: Pen, x: number, y: number, r: number) => pen.circle(x, y, r, { fill: BLACK, stroke: 'none' });

export type StarMood = 'happy' | 'sad' | 'wink' | 'sleep';

/** Pip, the little lost star. */
export function pip(pen: Pen, x: number, y: number, r: number, mood: StarMood = 'happy', color: Color = WHITE): void {
  pen.at(x, y, () => {
    pen.path(starPath(0, 0, r, r * 0.56), { width: 3, fill: color });
    if (mood === 'sleep') {
      pen.line(`M ${-r * 0.25} ${-r * 0.06} q ${r * 0.08} ${r * 0.1} ${r * 0.16} 0 M ${r * 0.09} ${-r * 0.06} q ${r * 0.08} ${r * 0.1} ${r * 0.16} 0`, 2.2);
    } else {
      dot(pen, -r * 0.17, -r * 0.07, r * 0.065);
      if (mood === 'wink') pen.line(`M ${r * 0.09} ${-r * 0.07} q ${r * 0.08} ${-r * 0.1} ${r * 0.16} 0`, 2.2);
      else dot(pen, r * 0.17, -r * 0.07, r * 0.065);
    }
    if (mood === 'sad') pen.line(`M ${-r * 0.13} ${r * 0.21} Q 0 ${r * 0.1} ${r * 0.13} ${r * 0.21}`, 2.4);
    else pen.line(`M ${-r * 0.14} ${r * 0.1} Q 0 ${r * 0.27} ${r * 0.14} ${r * 0.1}`, 2.4);
  });
}

export function twinkle(pen: Pen, x: number, y: number, r = 11): void {
  pen.path(`M ${x} ${y - r} Q ${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q ${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q ${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q ${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r} Z`, { width: 2.2 });
}

export function sky(pen: Pen, spots: ReadonlyArray<readonly [number, number, number?]>): void {
  for (const [x, y, r] of spots) twinkle(pen, x, y, r);
}

export function moon(pen: Pen, x: number, y: number, r: number): void {
  pen.path(`M ${x} ${y - r} C ${x + r * 1.33} ${y - r} ${x + r * 1.33} ${y + r} ${x} ${y + r} C ${x - r * 1.33} ${y + r} ${x - r * 1.33} ${y - r} ${x} ${y - r} Z`, { width: 3 });
  pen.circle(x - r * 0.5, y - r * 0.45, r * 0.14);
  pen.circle(x + r * 0.55, y + r * 0.4, r * 0.11);
  pen.circle(x + r * 0.5, y - r * 0.55, r * 0.07);
  pen.line(`M ${x - r * 0.45} ${y - r * 0.02} q ${r * 0.14} ${r * 0.14} ${r * 0.28} 0 M ${x + r * 0.17} ${y - r * 0.02} q ${r * 0.14} ${r * 0.14} ${r * 0.28} 0`);
  pen.line(`M ${x - r * 0.3} ${y + r * 0.35} Q ${x} ${y + r * 0.62} ${x + r * 0.3} ${y + r * 0.35}`);
}

export function crescent(pen: Pen, x: number, y: number, r: number): void {
  pen.path(`M ${x} ${y - r} C ${x - r * 1.35} ${y - r} ${x - r * 1.35} ${y + r} ${x} ${y + r} C ${x - r * 0.55} ${y + r * 0.45} ${x - r * 0.55} ${y - r * 0.45} ${x} ${y - r} Z`, { width: 3 });
}

export function cloud(pen: Pen, x: number, y: number, s = 1): void {
  pen.at(x, y, () => pen.blob([[-40, 8, 22], [-14, -8, 30], [20, -4, 27], [44, 10, 19], [0, 12, 24]]), { scale: s });
}

export function ground(pen: Pen, y: number): void {
  pen.path(`M -20 ${y + 6} Q 130 ${y - 10} 261 ${y} Q 400 ${y + 10} 545 ${y - 6} L 545 620 L -20 620 Z`);
}

export function tuft(pen: Pen, x: number, y: number): void {
  pen.line(`M ${x - 12} ${y - 10} Q ${x - 6} ${y - 4} ${x - 4} ${y + 4} M ${x} ${y - 17} Q ${x} ${y - 8} ${x + 1} ${y + 4} M ${x + 13} ${y - 11} Q ${x + 7} ${y - 4} ${x + 5} ${y + 4}`, 2.2);
}

export function tufts(pen: Pen, spots: ReadonlyArray<readonly [number, number]>): void {
  for (const [x, y] of spots) tuft(pen, x, y);
}

export function flower(pen: Pen, x: number, y: number, height: number, r = 14): void {
  pen.tube(`M ${x} ${y} Q ${x - 6} ${y - height / 2} ${x} ${y - height}`, 8);
  pen.path(`M ${x - 3} ${y - height * 0.35} Q ${x - 32} ${y - height * 0.55} ${x - 28} ${y - height * 0.2} Q ${x - 14} ${y - height * 0.18} ${x - 3} ${y - height * 0.35} Z`);
  const petals: Array<[number, number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    petals.push([x + Math.cos(a) * r, y - height + Math.sin(a) * r, r * 0.68]);
  }
  pen.blob(petals);
  pen.circle(x, y - height, r * 0.62);
}

export function sunflower(pen: Pen, x: number, y: number, height: number): void {
  pen.tube(`M ${x} ${y} Q ${x + 8} ${y - height / 2} ${x} ${y - height}`, 12);
  for (const s of [-1, 1]) {
    const ly = y - height * (s < 0 ? 0.38 : 0.55);
    pen.path(`M ${x + 3} ${ly} Q ${x + s * 46} ${ly - 36} ${x + s * 50} ${ly + 4} Q ${x + s * 26} ${ly + 20} ${x + 3} ${ly} Z`);
  }
  for (let i = 0; i < 12; i++) {
    pen.at(x, y - height, () => pen.ellipse(0, -35, 11, 19), { rotate: i * 30 });
  }
  pen.circle(x, y - height, 25);
  dot(pen, x - 8, y - height - 5, 3);
  dot(pen, x + 8, y - height - 5, 3);
  pen.line(`M ${x - 10} ${y - height + 6} Q ${x} ${y - height + 16} ${x + 10} ${y - height + 6}`, 2.2);
}

export function bush(pen: Pen, x: number, y: number, s = 1): void {
  pen.at(x, y, () => {
    pen.blob([[-38, -18, 24], [-12, -36, 30], [22, -30, 27], [42, -12, 20], [6, -12, 26]]);
    pen.line('M -22 -30 q 8 -8 16 0 M 14 -20 q 8 -8 16 0', 2);
  }, { scale: s });
}

export function tree(pen: Pen, x: number, y: number, s = 1): void {
  pen.at(x, y, () => {
    pen.path('M -26 0 Q -10 -60 -20 -170 L 20 -170 Q 12 -60 28 0 Z');
    pen.line('M -6 -30 Q -2 -70 -8 -110 M 8 -60 Q 10 -90 6 -130', 2);
    pen.blob([[-70, -200, 48], [-20, -250, 62], [48, -228, 54], [72, -184, 40], [10, -188, 58], [-52, -164, 34]]);
  }, { scale: s });
}

export function house(pen: Pen, x: number, y: number, w: number, h: number): void {
  pen.rect(x + w * 0.68, y - h - w * 0.36, w * 0.13, w * 0.3);
  pen.rect(x, y - h, w, h);
  pen.poly([[x - w * 0.1, y - h], [x + w / 2, y - h - w * 0.42], [x + w * 1.1, y - h]]);
  pen.rect(x + w * 0.4, y - h * 0.55, w * 0.22, h * 0.55, 8);
  dot(pen, x + w * 0.57, y - h * 0.27, 3);
  for (const wx of [0.09, 0.69]) windowPane(pen, x + w * wx, y - h * 0.82, w * 0.22, h * 0.3);
}

export function windowPane(pen: Pen, x: number, y: number, w: number, h: number): void {
  pen.rect(x, y, w, h, 5);
  pen.line(`M ${x + w / 2} ${y} L ${x + w / 2} ${y + h} M ${x} ${y + h / 2} L ${x + w} ${y + h / 2}`);
}

export function fence(pen: Pen, x: number, y: number, posts: number): void {
  for (const ry of [y - 52, y - 24]) pen.rect(x - 4, ry, posts * 30, 9);
  for (let i = 0; i < posts; i++) {
    const px = x + i * 30;
    pen.path(`M ${px} ${y} L ${px} ${y - 64} L ${px + 9} ${y - 74} L ${px + 18} ${y - 64} L ${px + 18} ${y} Z`);
  }
}

export function puddle(pen: Pen, x: number, y: number, rx: number): void {
  pen.path(`M ${x - rx} ${y} Q ${x - rx * 0.8} ${y - rx * 0.28} ${x} ${y - rx * 0.2} Q ${x + rx} ${y - rx * 0.3} ${x + rx} ${y + 2} Q ${x + rx * 0.6} ${y + rx * 0.28} ${x} ${y + rx * 0.22} Q ${x - rx} ${y + rx * 0.3} ${x - rx} ${y} Z`);
  pen.line(`M ${x - rx * 0.5} ${y + 2} Q ${x - rx * 0.15} ${y + rx * 0.1} ${x + rx * 0.2} ${y + 3}`, 2);
}

export function drop(pen: Pen, x: number, y: number, rotate: number): void {
  pen.at(x, y, () => pen.path('M 0 -13 Q 10 2 7 8 Q 0 15 -7 8 Q -10 2 0 -13 Z', { width: 2.2 }), { rotate });
}

export function snail(pen: Pen, x: number, y: number, s = 1): void {
  pen.at(x, y, () => {
    pen.path('M -62 0 Q -70 -14 -50 -16 L 26 -18 Q 30 -62 54 -62 Q 78 -58 70 -30 Q 66 0 40 0 Z');
    pen.tube('M 46 -56 L 40 -84', 7);
    pen.tube('M 60 -56 L 72 -82', 7);
    pen.circle(40, -86, 7);
    pen.circle(72, -84, 7);
    dot(pen, 40, -86, 3);
    dot(pen, 72, -84, 3);
    dot(pen, 47, -42, 3);
    dot(pen, 62, -42, 3);
    pen.line('M 46 -30 Q 54 -23 63 -30', 2.4);
    pen.circle(-14, -48, 38);
    pen.line('M -14 -48 q 10 -2 8 -10 q -10 -10 -20 2 q -8 18 12 22 q 28 2 24 -26 q -8 -24 -34 -20', 2.4);
  }, { scale: s });
}

export function owl(pen: Pen, x: number, y: number, s = 1): void {
  pen.at(x, y, () => {
    pen.path('M -34 -74 L -40 -108 L -14 -92 Q 0 -96 14 -92 L 40 -108 L 34 -74 Q 46 -40 34 -12 Q 20 10 0 10 Q -20 10 -34 -12 Q -46 -40 -34 -74 Z');
    for (const sx of [-1, 1]) {
      pen.path(`M ${sx * 34} -52 Q ${sx * 56} -20 ${sx * 30} -4 Q ${sx * 22} -28 ${sx * 34} -52 Z`);
      pen.circle(sx * 15, -64, 16);
      dot(pen, sx * 14, -63, 6);
      pen.ellipse(sx * 13, 10, 9, 6);
    }
    pen.poly([[-7, -50], [7, -50], [0, -36]]);
    pen.line('M -14 -20 q 6 7 12 0 q 6 7 12 0 M -8 -8 q 6 7 12 0', 2);
  }, { scale: s });
}

export function frog(pen: Pen, x: number, y: number, s = 1): void {
  pen.at(x, y, () => {
    for (const sx of [-1, 1]) pen.path(`M ${sx * 30} -34 Q ${sx * 72} -36 ${sx * 56} -6 L ${sx * 70} 6 L ${sx * 30} 6 Z`);
    pen.ellipse(0, -28, 42, 34);
    for (const sx of [-1, 1]) {
      pen.circle(sx * 22, -64, 17);
      dot(pen, sx * 20, -64, 6);
    }
    pen.path('M -26 -38 Q 0 -32 26 -38 Q 20 -8 0 -8 Q -20 -8 -26 -38 Z');
    for (const sx of [-1, 1]) pen.ellipse(sx * 17, 6, 12, 8);
  }, { scale: s });
}

export function note(pen: Pen, x: number, y: number): void {
  pen.line(`M ${x + 8} ${y} L ${x + 8} ${y - 32} Q ${x + 20} ${y - 28} ${x + 22} ${y - 16}`, 3);
  pen.ellipse(x, y, 9, 7);
}

export function cat(pen: Pen, x: number, y: number, s = 1, flip = false): void {
  pen.at(x, y, () => {
    pen.tube('M 26 -10 Q 74 -4 62 -50 Q 56 -70 72 -78', 18);
    pen.path('M -30 0 Q -40 -62 0 -66 Q 40 -62 30 0 Z');
    for (const px of [-13, 13]) pen.ellipse(px, -2, 12, 9);
    pen.poly([[-34, -92], [-36, -132], [-8, -112]]);
    pen.poly([[34, -92], [36, -132], [8, -112]]);
    pen.ellipse(0, -86, 38, 31);
    dot(pen, -14, -90, 4.5);
    dot(pen, 14, -90, 4.5);
    pen.poly([[-5, -80], [5, -80], [0, -74]]);
    pen.line('M 0 -74 Q -4 -66 -11 -70 M 0 -74 Q 4 -66 11 -70', 2);
    pen.line('M -22 -78 L -52 -82 M -22 -72 L -50 -66 M 22 -78 L 52 -82 M 22 -72 L 50 -66', 1.8);
  }, { scale: s, flip });
}

export function bag(pen: Pen, x: number, y: number, s = 1): void {
  pen.at(x, y, () => {
    pen.tube('M -22 -74 Q 0 -108 22 -74', 12);
    pen.rect(-42, -80, 84, 80, 22);
    pen.path('M -42 -56 Q -40 -80 -20 -80 L 20 -80 Q 40 -80 42 -56 Q 0 -30 -42 -56 Z');
    pen.rect(-24, -32, 48, 24, 8);
    pen.circle(0, -44, 5);
  }, { scale: s });
}

export function torch(pen: Pen, x: number, y: number, rotate = 0): void {
  pen.at(x, y, () => {
    pen.rect(-12, -10, 24, 46, 5);
    pen.path('M -12 -10 L -20 -28 L 20 -28 L 12 -10 Z');
    pen.circle(0, 8, 4);
  }, { rotate });
}

export function apple(pen: Pen, x: number, y: number, s = 1): void {
  pen.at(x, y, () => {
    pen.path('M 0 -26 C 30 -42 40 8 16 22 Q 6 28 0 22 Q -6 28 -16 22 C -40 8 -30 -42 0 -26 Z');
    pen.line('M 0 -26 Q 0 -38 8 -44');
    pen.path('M 3 -34 Q 20 -46 26 -34 Q 14 -26 3 -34 Z', { width: 2 });
  }, { scale: s });
}

export function balloon(pen: Pen, x: number, y: number, r: number, toX: number, toY: number): void {
  pen.line(`M ${x} ${y + r * 1.15} Q ${(x + toX) / 2 + 12} ${(y + r + toY) / 2} ${toX} ${toY}`, 1.8);
  pen.ellipse(x, y, r, r * 1.15, { width: 3 });
  pen.poly([[x - 6, y + r * 1.15 + 8], [x + 6, y + r * 1.15 + 8], [x, y + r * 1.13]]);
  pen.line(`M ${x - r * 0.55} ${y - r * 0.15} Q ${x - r * 0.45} ${y - r * 0.7} ${x - r * 0.05} ${y - r * 0.8}`, 2);
}

export function kite(pen: Pen, x: number, y: number, toX: number, toY: number): void {
  pen.line(`M ${x} ${y + 72} Q ${(x + toX) / 2 - 10} ${(y + toY) / 2 + 80} ${toX} ${toY}`, 2);
  pen.line(`M ${x} ${y + 72} q 46 18 22 46 q -20 24 12 44`, 2);
  for (const [bx, by] of [[x + 30, y + 98], [x + 14, y + 134]] as const) {
    pen.poly([[bx - 13, by - 8], [bx, by], [bx - 13, by + 8]]);
    pen.poly([[bx + 13, by - 8], [bx, by], [bx + 13, by + 8]]);
  }
  pen.poly([[x, y - 66], [x + 52, y - 6], [x, y + 72], [x - 52, y - 6]], { width: 3 });
  pen.line(`M ${x} ${y - 66} L ${x} ${y + 72} M ${x - 52} ${y - 6} L ${x + 52} ${y - 6}`);
}

export function ladder(pen: Pen, x: number, y: number, width: number, height: number): void {
  for (let ry = y - 34; ry > y - height; ry -= 40) pen.tube(`M ${x} ${ry} L ${x + width} ${ry}`, 11);
  pen.tube(`M ${x} ${y} L ${x} ${y - height}`, 15);
  pen.tube(`M ${x + width} ${y} L ${x + width} ${y - height}`, 15);
}

export function bridge(pen: Pen, y: number): void {
  pen.path(`M 20 ${y + 40} Q 261 ${y - 62} 502 ${y + 40} L 502 ${y + 74} Q 261 ${y - 26} 20 ${y + 74} Z`);
  pen.line(`M 90 ${y + 14} l 6 28 M 175 ${y - 6} l 3 28 M 261 ${y - 12} l 0 28 M 347 ${y - 6} l -3 28 M 432 ${y + 14} l -6 28`, 2);
}

export function railing(pen: Pen, y: number): void {
  for (const x of [40, 120, 402, 482]) {
    const t = (x - 20) / 482;
    const base = y + 40 - 204 * t * (1 - t);
    pen.tube(`M ${x} ${base} L ${x} ${base - 92}`, 14);
  }
  pen.tube(`M 26 ${y - 66} Q 261 ${y - 166} 496 ${y - 66}`, 14);
}

export function water(pen: Pen, y: number): void {
  for (let row = 0; row < 3; row++) {
    const yy = y + row * 30;
    let d = `M ${-20 + row * 18} ${yy}`;
    for (let x = -20 + row * 18; x < 540; x += 56) d += ` Q ${x + 14} ${yy - 12} ${x + 28} ${yy} Q ${x + 42} ${yy + 12} ${x + 56} ${yy}`;
    pen.line(d, 2.4);
  }
}

export function roofs(pen: Pen, y: number): void {
  const houses: Array<[number, number, number]> = [[-20, 80, 44], [78, 96, 70], [192, 70, 36], [280, 104, 62], [400, 84, 48], [500, 70, 60]];
  for (const [x, w, h] of houses) {
    pen.rect(x, y - h, w - 8, h + 80);
    pen.poly([[x - 6, y - h], [x + (w - 8) / 2, y - h - 36], [x + w - 2, y - h]]);
    windowPane(pen, x + w / 2 - 17, y - h + 16, 26, 26);
  }
}

export function heart(pen: Pen, x: number, y: number, s = 1): void {
  pen.at(x, y, () => pen.path('M 0 14 C -30 -6 -18 -32 0 -14 C 18 -32 30 -6 0 14 Z'), { scale: s });
}

export function zed(pen: Pen, x: number, y: number, s: number): void {
  pen.line(`M ${x} ${y} L ${x + s} ${y} L ${x} ${y + s} L ${x + s} ${y + s}`, 3);
}

export function blank(pen: Pen, d: string): void {
  pen.path(d, { fill: WHITE });
}
