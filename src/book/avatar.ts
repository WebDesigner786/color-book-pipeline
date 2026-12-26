// The child's avatar: an original front-facing character built from simple outlined shapes.
// Local coordinates: origin between the feet, y negative upwards, about 290 units tall.
import type { Personalisation } from '../personalisation.ts';
import { BLACK, LINE, WHITE } from './pen.ts';
import type { Color, Pen, Point } from './pen.ts';

export type PoseName = 'stand' | 'wave' | 'cheer' | 'pointUp' | 'walk' | 'run' | 'jump' | 'sit' | 'crouch' | 'hold' | 'hug' | 'reachUp' | 'dance' | 'think' | 'holdString';
export type Mood = 'smile' | 'happy' | 'wow' | 'calm' | 'sad' | 'sleep';

interface Limb {
  mid: Point;
  end: Point;
}

interface Pose {
  armL: Limb;
  armR: Limb;
  legL: Limb;
  legR: Limb;
  /** How far the upper body is lowered (sitting, crouching). */
  drop?: number;
  tilt?: number;
  lift?: number;
  /** Arms that cross the body are drawn after it. */
  armsInFront?: boolean;
  /** Raised arms go over the hair (so it never hides the hands) but under the clothes at the shoulder. */
  armsOverHead?: boolean;
}

const SHOULDER_Y = -148;
const HIP_Y = -92;

const legsStand: Pick<Pose, 'legL' | 'legR'> = {
  legL: { mid: [-17, -52], end: [-19, -14] },
  legR: { mid: [17, -52], end: [19, -14] },
};
const armDownL: Limb = { mid: [-52, -122], end: [-62, -92] };
const armDownR: Limb = { mid: [52, -122], end: [62, -92] };

export const POSES: Record<PoseName, Pose> = {
  stand: { armL: armDownL, armR: armDownR, ...legsStand },
  wave: { armL: armDownL, armR: { mid: [72, -130], end: [94, -180] }, ...legsStand, tilt: -5, armsOverHead: true },
  cheer: { armL: { mid: [-74, -138], end: [-98, -198] }, armR: { mid: [74, -138], end: [98, -198] }, ...legsStand, armsOverHead: true },
  pointUp: { armL: armDownL, armR: { mid: [64, -154], end: [96, -188] }, ...legsStand, tilt: 6 },
  walk: {
    armL: { mid: [-55, -128], end: [-74, -106] },
    armR: { mid: [50, -118], end: [52, -86] },
    legL: { mid: [-26, -54], end: [-42, -18] },
    legR: { mid: [20, -50], end: [30, -14] },
    tilt: -4,
  },
  run: {
    armL: { mid: [-64, -138], end: [-88, -160] },
    armR: { mid: [58, -114], end: [76, -92] },
    legL: { mid: [-34, -58], end: [-64, -32] },
    legR: { mid: [28, -52], end: [36, -16] },
    tilt: 6,
  },
  jump: {
    armL: { mid: [-74, -138], end: [-102, -188] },
    armR: { mid: [74, -138], end: [102, -188] },
    armsOverHead: true,
    legL: { mid: [-44, -62], end: [-42, -30] },
    legR: { mid: [44, -62], end: [42, -30] },
    lift: 46,
  },
  sit: {
    armL: { mid: [-52, -120], end: [-48, -88] },
    armR: { mid: [52, -120], end: [48, -88] },
    legL: { mid: [-48, -44], end: [-76, -16] },
    legR: { mid: [48, -44], end: [76, -16] },
    drop: 52,
  },
  crouch: {
    armL: { mid: [-56, -112], end: [-72, -82] },
    armR: { mid: [58, -118], end: [86, -96] },
    legL: { mid: [-40, -42], end: [-24, -14] },
    legR: { mid: [40, -42], end: [24, -14] },
    drop: 32,
    tilt: 8,
  },
  hold: { armL: { mid: [-54, -110], end: [-22, -100] }, armR: { mid: [54, -110], end: [22, -100] }, ...legsStand, armsInFront: true },
  hug: { armL: { mid: [-52, -106], end: [-8, -114] }, armR: { mid: [52, -106], end: [8, -126] }, ...legsStand, armsInFront: true, tilt: 9 },
  reachUp: {
    armL: { mid: [-58, -162], end: [-72, -214] },
    armR: { mid: [58, -148], end: [82, -172] },
    legL: { mid: [-28, -56], end: [-22, -30] },
    legR: { mid: [18, -50], end: [20, -14] },
  },
  dance: {
    armL: { mid: [-66, -152], end: [-90, -176] },
    armR: { mid: [58, -114], end: [86, -108] },
    legL: { mid: [-18, -52], end: [-20, -14] },
    legR: { mid: [44, -58], end: [68, -42] },
    tilt: -9,
  },
  think: { armL: armDownL, armR: { mid: [52, -108], end: [20, -152] }, ...legsStand, armsInFront: true, tilt: 8 },
  holdString: { armL: armDownL, armR: { mid: [60, -132], end: [74, -168] }, ...legsStand, tilt: -3 },
};

const HEAD_R = 60;

function hairBack(pen: Pen, p: Personalisation): void {
  switch (p.hair) {
    case 'long':
      pen.path('M -58 -22 C -88 18 -72 62 -84 96 Q -58 106 -34 90 L 34 90 Q 58 106 84 96 C 72 62 88 18 58 -22 Z');
      pen.line('M -66 40 Q -62 66 -68 88 M 66 40 Q 62 66 68 88');
      break;
    case 'afro':
      pen.blob([[0, -34, 62], [-52, -18, 34], [52, -18, 34], [-40, -62, 32], [40, -62, 32], [0, -76, 34], [-60, 16, 24], [60, 16, 24]]);
      pen.line('M -52 -52 q 8 -8 14 0 M 30 -74 q 8 -8 14 0 M -10 -90 q 8 -8 14 0 M 56 -20 q 8 -8 14 0 M -70 -6 q 8 -8 14 0', 2);
      break;
    case 'curly':
      pen.blob([[-54, -20, 22], [-40, -46, 24], [-14, -60, 25], [16, -60, 25], [42, -46, 24], [56, -20, 22], [-58, 8, 19], [58, 8, 19], [-56, 34, 16], [56, 34, 16]]);
      break;
    case 'ponytail':
      pen.path('M 40 -44 C 92 -70 108 -18 92 8 C 84 26 92 40 104 48 C 72 58 56 26 62 2 C 66 -16 56 -26 44 -26 Z');
      pen.line('M 66 -34 C 88 -30 82 4 76 16');
      break;
    case 'pigtails':
      for (const s of [-1, 1]) {
        pen.path(`M ${s * 54} -22 C ${s * 104} -34 ${s * 108} 20 ${s * 96} 56 C ${s * 82} 44 ${s * 66} 44 ${s * 58} 14 Z`);
        pen.line(`M ${s * 74} -10 Q ${s * 92} 8 ${s * 90} 34`);
      }
      break;
    case 'headscarf':
      pen.path('M -68 -8 C -76 -92 76 -92 68 -8 C 66 34 72 62 84 86 Q 40 108 0 92 Q -40 108 -84 86 C -72 62 -66 34 -68 -8 Z');
      break;
    default:
      break;
  }
}

function fringe(pen: Pen): void {
  pen.path('M -61 4 C -68 -48 -36 -68 0 -68 C 36 -68 68 -48 61 4 Q 54 -16 46 -24 Q 30 -12 10 -28 Q -10 -10 -28 -26 Q -40 -16 -48 -20 Q -56 -10 -61 4 Z');
  pen.line('M -12 -62 Q -22 -46 -28 -34 M 14 -60 Q 12 -46 8 -34', 2);
}

function hairFront(pen: Pen, p: Personalisation): void {
  switch (p.hair) {
    case 'short':
      fringe(pen);
      break;
    case 'long':
    case 'ponytail':
    case 'pigtails':
      fringe(pen);
      if (p.hair === 'pigtails') for (const s of [-1, 1]) pen.ellipse(s * 58, -14, 7, 12);
      if (p.hair === 'ponytail') pen.ellipse(48, -40, 9, 11);
      break;
    case 'curly':
      pen.blob([[-38, -42, 16], [-14, -48, 18], [12, -50, 17], [36, -42, 16]]);
      break;
    case 'afro':
      pen.blob([[-42, -42, 15], [-20, -50, 17], [6, -52, 18], [30, -48, 16], [46, -38, 13]]);
      break;
    case 'buns':
      for (const s of [-1, 1]) {
        pen.circle(s * 44, -66, 24);
        pen.line(`M ${s * 36} -76 q ${s * 14} -4 ${s * 18} 12`, 2);
      }
      fringe(pen);
      break;
    case 'braids':
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) pen.ellipse(s * (60 + i * 2.5), 8 + i * 19, 12, 13);
        pen.path(`M ${s * 62} 80 L ${s * 82} 102 L ${s * 62} 102 L ${s * 52} 96 Z`);
        pen.rect(s * 68 - 9, 76, 18, 8, 3);
      }
      fringe(pen);
      break;
    case 'headscarf':
      pen.path(
        'M -66 4 C -76 -88 76 -88 66 4 C 62 44 40 70 0 70 C -40 70 -62 44 -66 4 Z ' +
          'M -51 8 C -51 -50 51 -50 51 8 C 51 40 30 57 0 57 C -30 57 -51 40 -51 8 Z',
        { evenOdd: true },
      );
      pen.line('M -50 -46 Q 0 -70 50 -46', 2);
      break;
    case 'shaved':
      pen.line('M -30 -46 l 3 -5 M -10 -52 l 1 -6 M 12 -52 l -1 -6 M 32 -46 l -3 -5 M -44 -32 l 5 -3 M 44 -32 l -5 -3 M 0 -40 l 0 -6 M -22 -36 l 2 -5 M 22 -36 l -2 -5', 2.2);
      break;
  }
}

function eye(pen: Pen, x: number, y: number): void {
  pen.ellipse(x, y, 6, 8.5, { fill: BLACK, stroke: 'none' });
  pen.circle(x + 2, y - 3, 2.3, { fill: WHITE, stroke: 'none' });
}

export function face(pen: Pen, mood: Mood): void {
  if (mood === 'sleep') {
    pen.line('M -30 6 q 8 9 16 0 M 14 6 q 8 9 16 0');
  } else {
    eye(pen, -22, 5);
    eye(pen, 22, 5);
  }
  if (mood === 'sad') pen.line('M -32 -10 Q -24 -18 -13 -17 M 32 -10 Q 24 -18 13 -17');
  else pen.line('M -31 -13 q 9 -7 17 -1 M 31 -13 q -9 -7 -17 -1');
  pen.line('M -3 17 q 3 5 7 1', 2.2);
  if (mood === 'happy') {
    pen.path('M -17 27 Q 0 30 17 27 Q 13 47 0 47 Q -13 47 -17 27 Z');
    pen.line('M -8 43 Q 0 36 8 43', 2);
  } else if (mood === 'wow') {
    pen.ellipse(0, 36, 8, 10);
  } else if (mood === 'sad') {
    pen.line('M -11 39 Q 0 31 11 39');
  } else if (mood === 'calm' || mood === 'sleep') {
    pen.line('M -9 33 Q 0 39 9 33');
  } else {
    pen.line('M -15 30 Q 0 44 15 30');
  }
  for (const s of [-1, 1]) pen.line(`M ${s * 37} 22 l ${s * -3} 6 M ${s * 44} 21 l ${s * -3} 6`, 1.6);
}

function glasses(pen: Pen, p: Personalisation): void {
  if (p.glasses === 'none') return;
  for (const s of [-1, 1]) {
    if (p.glasses === 'round') pen.circle(s * 22, 5, 16.5, { fill: 'none', width: 3.2 });
    else pen.rect(s * 22 - 17, -8, 34, 27, 6, { fill: 'none', width: 3.2 });
  }
  pen.line('M -6 3 Q 0 -2 6 3', 3.2);
  pen.line('M -39 2 L -54 0 M 39 2 L 54 0', 2.6);
}

export function head(pen: Pen, p: Personalisation, mood: Mood, withBackHair = true): void {
  if (withBackHair) hairBack(pen, p);
  if (p.hair !== 'headscarf') {
    for (const s of [-1, 1]) {
      pen.circle(s * 58, 10, 12);
      pen.line(`M ${s * 62} 5 q ${s * 5} 5 0 11`, 2);
    }
  }
  pen.ellipse(0, 0, HEAD_R, HEAD_R - 3);
  face(pen, mood);
  hairFront(pen, p);
  // Glasses come off for sleeping.
  if (mood !== 'sleep') glasses(pen, p);
}

const hasTrousers = (p: Personalisation): boolean => p.outfit === 'dungarees' || p.outfit === 'hoodie';

function legs(pen: Pen, p: Personalisation, pose: Pose): void {
  const drop = pose.drop ?? 0;
  const width = hasTrousers(p) ? 30 : 23;
  for (const [limb, s] of [[pose.legL, -1], [pose.legR, 1]] as const) {
    pen.tube(`M ${s * 17} ${HIP_Y + drop} Q ${limb.mid[0]} ${limb.mid[1]} ${limb.end[0]} ${limb.end[1]}`, width);
  }
  for (const [limb, s] of [[pose.legL, -1], [pose.legR, 1]] as const) {
    const [x, y] = limb.end;
    pen.path(`M ${x - 17} ${y + 4} C ${x - 17} ${y - 12} ${x + 17} ${y - 12} ${x + 17} ${y + 4} C ${x + 18 + s * 8} ${y + 17} ${x - 18 + s * 8} ${y + 17} ${x - 17} ${y + 4} Z`);
    pen.line(`M ${x - 7} ${y - 4} q 7 4 14 0`, 2);
  }
}

function arm(pen: Pen, p: Personalisation, limb: Limb, s: -1 | 1, drop: number, cloth: Color): void {
  const start: Point = [s * 28, SHOULDER_Y + 8 + drop];
  const mid: Point = [limb.mid[0], limb.mid[1] + drop];
  const end: Point = [limb.end[0], limb.end[1] + drop];
  const curve = `M ${start[0]} ${start[1]} Q ${mid[0]} ${mid[1]} ${end[0]} ${end[1]}`;
  const long = p.outfit === 'hoodie';
  pen.tube(curve, long ? 27 : 20, long ? cloth : WHITE);
  if (!long) {
    // Short sleeve: the first part of the same curve.
    const t = 0.42;
    const c: Point = [start[0] + (mid[0] - start[0]) * t, start[1] + (mid[1] - start[1]) * t];
    const e: Point = [
      (1 - t) ** 2 * start[0] + 2 * (1 - t) * t * mid[0] + t * t * end[0],
      (1 - t) ** 2 * start[1] + 2 * (1 - t) * t * mid[1] + t * t * end[1],
    ];
    pen.tube(`M ${start[0]} ${start[1]} Q ${c[0]} ${c[1]} ${e[0]} ${e[1]}`, 28, cloth);
  }
  pen.circle(end[0], end[1], long ? 13 : 12);
  // A thumb crease, pointing inwards.
  pen.line(`M ${end[0] - s * 8} ${end[1] - 3} q ${s * 5} 1 ${s * 4} 8`, 2);
}

function torso(pen: Pen, p: Personalisation, drop: number): void {
  const y = (v: number) => v + drop;
  switch (p.outfit) {
    case 't-shirt':
      pen.path(`M -30 ${y(-112)} L -36 ${y(-76)} Q -20 ${y(-70)} -4 ${y(-74)} L 0 ${y(-90)} L 4 ${y(-74)} Q 20 ${y(-70)} 36 ${y(-76)} L 30 ${y(-112)} Z`);
      pen.path(`M -20 ${y(-160)} Q -36 ${y(-157)} -35 ${y(-140)} L -33 ${y(-100)} Q 0 ${y(-92)} 33 ${y(-100)} L 35 ${y(-140)} Q 36 ${y(-157)} 20 ${y(-160)} Q 0 ${y(-150)} -20 ${y(-160)} Z`);
      pen.path(starPath(0, y(-126), 13, 6.5));
      break;
    case 'dress':
      pen.path(`M -20 ${y(-160)} Q -34 ${y(-157)} -33 ${y(-142)} L -30 ${y(-122)} L -55 ${y(-68)} Q 0 ${y(-52)} 55 ${y(-68)} L 30 ${y(-122)} L 33 ${y(-142)} Q 34 ${y(-157)} 20 ${y(-160)} Q 0 ${y(-148)} -20 ${y(-160)} Z`);
      pen.line(`M -30 ${y(-120)} Q 0 ${y(-112)} 30 ${y(-120)}`);
      for (const [x, v] of [[-26, -86], [0, -80], [26, -86]] as const) flowerDot(pen, x, y(v));
      break;
    case 'dungarees':
      pen.path(`M -20 ${y(-160)} Q -36 ${y(-157)} -35 ${y(-140)} L -33 ${y(-104)} L 33 ${y(-104)} L 35 ${y(-140)} Q 36 ${y(-157)} 20 ${y(-160)} Q 0 ${y(-150)} -20 ${y(-160)} Z`);
      pen.path(`M -34 ${y(-108)} L -34 ${y(-76)} Q -18 ${y(-70)} -3 ${y(-76)} L 0 ${y(-86)} L 3 ${y(-76)} Q 18 ${y(-70)} 34 ${y(-76)} L 34 ${y(-108)} Z`);
      pen.rect(-22, y(-134), 44, 32, 5);
      pen.tube(`M -18 ${y(-132)} L -24 ${y(-155)}`, 11);
      pen.tube(`M 18 ${y(-132)} L 24 ${y(-155)}`, 11);
      for (const x of [-15, 15]) pen.circle(x, y(-127), 3.5);
      pen.path(`M -11 ${y(-120)} L 11 ${y(-120)} L 11 ${y(-112)} Q 0 ${y(-104)} -11 ${y(-112)} Z`);
      break;
    case 'hoodie':
      pen.path(`M -22 ${y(-162)} Q -38 ${y(-158)} -37 ${y(-140)} L -36 ${y(-84)} Q 0 ${y(-74)} 36 ${y(-84)} L 37 ${y(-140)} Q 38 ${y(-158)} 22 ${y(-162)} Q 0 ${y(-134)} -22 ${y(-162)} Z`);
      pen.path(`M -18 ${y(-112)} L 18 ${y(-112)} L 27 ${y(-90)} Q 0 ${y(-84)} -27 ${y(-90)} Z`);
      pen.line(`M -8 ${y(-148)} L -10 ${y(-126)} M 8 ${y(-148)} L 10 ${y(-126)}`, 2.2);
      break;
  }
}

function flowerDot(pen: Pen, x: number, y: number): void {
  pen.blob([[x - 4, y, 4.5], [x + 4, y, 4.5], [x, y - 4, 4.5], [x, y + 4, 4.5]], WHITE, 1.6);
  pen.circle(x, y, 2, { fill: BLACK, stroke: 'none' });
}

/** A soft five-point star. */
export function starPath(cx: number, cy: number, outer: number, inner: number): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push(`${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M ${points.join(' L ')} Z`;
}

export interface AvatarOptions {
  pose?: PoseName;
  mood?: Mood;
  scale?: number;
  flip?: boolean;
  boots?: boolean;
  /** Colours the clothes (cover only; inside pages stay white to colour in). */
  clothes?: Color;
}

/** Draws the child with the feet at (x, y). */
export function avatar(pen: Pen, p: Personalisation, x: number, y: number, opts: AvatarOptions = {}): void {
  const pose = POSES[opts.pose ?? 'stand'];
  const mood = opts.mood ?? 'smile';
  const scale = opts.scale ?? 1;
  const drop = pose.drop ?? 0;
  const tilt = pose.tilt ?? 0;
  const cloth = opts.clothes ?? WHITE;
  pen.at(x, y - (pose.lift ?? 0) * scale, () => {
    legs(pen, p, pose);
    if (opts.boots) {
      for (const limb of [pose.legL, pose.legR]) boot(pen, limb.end[0], limb.end[1]);
    }
    if (!pose.armsInFront && !pose.armsOverHead) {
      arm(pen, p, pose.armL, -1, drop, cloth);
      arm(pen, p, pose.armR, 1, drop, cloth);
    }
    const bothArms = () => {
      arm(pen, p, pose.armL, -1, drop, cloth);
      arm(pen, p, pose.armR, 1, drop, cloth);
    };
    const drawHead = (withBackHair: boolean) => pen.at(0, -214 + drop, () => head(pen, p, mood, withBackHair), { rotate: tilt });
    if (pose.armsOverHead) {
      drawHead(true);
      bothArms();
    }
    pen.withFill(cloth, () => {
      if (p.outfit === 'hoodie') pen.ellipse(0, SHOULDER_Y - 6 + drop, 40, 20);
      torso(pen, p, drop);
    });
    if (pose.armsInFront) {
      arm(pen, p, pose.armL, -1, drop, cloth);
      if (opts.pose !== 'think') arm(pen, p, pose.armR, 1, drop, cloth);
    }
    drawHead(!pose.armsOverHead);
    // The thinking hand touches the chin, so it goes over the head.
    if (opts.pose === 'think') arm(pen, p, pose.armR, 1, drop, cloth);
  }, { scale, flip: opts.flip });
}

export function boot(pen: Pen, x: number, y: number): void {
  pen.path(`M ${x - 15} ${y - 34} L ${x + 15} ${y - 34} L ${x + 15} ${y - 4} Q ${x + 27} ${y} ${x + 24} ${y + 14} Q ${x} ${y + 20} ${x - 18} ${y + 14} Q ${x - 20} ${y} ${x - 15} ${y - 4} Z`);
  pen.rect(x - 18, y - 40, 36, 10, 4);
  pen.line(`M ${x - 16} ${y + 8} Q ${x + 4} ${y + 13} ${x + 23} ${y + 8}`, 2);
}

/** Where the hands are, in the same coordinates as `avatar`, so scenes can put things in them. */
export function hand(pose: PoseName, side: 'L' | 'R', x: number, y: number, scale: number): Point {
  const p = POSES[pose];
  const limb = side === 'L' ? p.armL : p.armR;
  return [x + limb.end[0] * scale, y + (limb.end[1] + (p.drop ?? 0) - (p.lift ?? 0)) * scale];
}

export const AVATAR_LINE: Color = BLACK;
export const AVATAR_LINE_WIDTH = LINE;
