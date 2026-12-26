// "The Little Lost Star": an original 24-page story. Each scene is drawn in a 522 x 585 box.
import type { Personalisation } from '../personalisation.ts';
import { avatar, boot, hand, head } from './avatar.ts';
import * as s from './props.ts';
import type { Pen } from './pen.ts';

export const ART_WIDTH = 522;
export const ART_HEIGHT = 585;

export interface Scene {
  text: (name: string) => string;
  draw: (pen: Pen, child: Personalisation) => void;
}

const FLOOR = 505;

export const SCENES: Scene[] = [
  {
    text: (n) => `One quiet evening, ${n} looked out at the sky and counted the stars.`,
    draw(pen, c) {
      pen.rect(60, 50, 402, 290, 14);
      s.sky(pen, [[115, 110], [210, 170, 14], [150, 260, 8], [370, 240, 12], [300, 110, 9]]);
      s.crescent(pen, 405, 120, 42);
      pen.line('M 261 50 L 261 340 M 60 195 L 462 195');
      pen.rect(44, 338, 434, 22, 6);
      for (const x of [30, 424]) {
        pen.path(`M ${x} 40 L ${x + 68} 40 Q ${x + 58} 200 ${x + 68} 336 L ${x} 336 Z`);
        pen.line(`M ${x + 22} 52 Q ${x + 14} 190 ${x + 22} 326 M ${x + 45} 52 Q ${x + 38} 190 ${x + 45} 326`, 2);
      }
      pen.line(`M -10 ${FLOOR} L 540 ${FLOOR}`);
      avatar(pen, c, 261, FLOOR + 40, { pose: 'think', mood: 'calm', scale: 1.15 });
    },
  },
  {
    text: (n) => `Whoosh! Something bright zipped past the moon. ${n} saw it fall!`,
    draw(pen, c) {
      s.moon(pen, 110, 110, 62);
      s.sky(pen, [[240, 60, 10], [470, 250, 12], [40, 250, 8]]);
      pen.line('M 250 86 Q 340 90 398 140 M 236 124 Q 316 124 372 164 M 298 60 Q 376 70 428 122', 3);
      s.pip(pen, 424, 178, 52, 'sad');
      s.ground(pen, FLOOR - 20);
      s.fence(pen, 282, FLOOR - 18, 9);
      s.bush(pen, 450, FLOOR + 20, 1.1);
      avatar(pen, c, 160, FLOOR + 40, { pose: 'pointUp', mood: 'wow', scale: 1.15 });
      s.tufts(pen, [[50, 540], [310, 550]]);
    },
  },
  {
    text: () => `In the garden sat a tiny star named Pip, feeling very small and very lost.`,
    draw(pen, c) {
      s.sky(pen, [[70, 70], [200, 40, 9], [430, 90, 13]]);
      s.ground(pen, 400);
      s.fence(pen, 6, 404, 18);
      s.flower(pen, 452, 500, 92, 17);
      s.flower(pen, 500, 535, 66);
      avatar(pen, c, 160, 520, { pose: 'crouch', mood: 'calm', scale: 1.2 });
      s.pip(pen, 360, 470, 66, 'sad');
      s.tufts(pen, [[300, 536], [426, 545], [66, 555], [250, 560]]);
    },
  },
  {
    text: (n) => `"Don't worry, Pip," said ${n}. "I will help you get home."`,
    draw(pen, c) {
      s.cloud(pen, 100, 90);
      s.cloud(pen, 420, 150, 0.8);
      s.sky(pen, [[300, 60, 12], [210, 160, 8]]);
      s.ground(pen, FLOOR - 25);
      s.bush(pen, 40, FLOOR + 5, 1.3);
      s.bush(pen, 490, FLOOR + 10, 1.1);
      avatar(pen, c, 196, FLOOR + 30, { pose: 'hold', mood: 'happy', scale: 1.3 });
      s.pip(pen, 390, 300, 60);
      s.heart(pen, 326, 196, 1.3);
      s.heart(pen, 370, 158, 0.8);
      s.tufts(pen, [[330, 545], [90, 550]]);
    },
  },
  {
    text: (n) => `First, ${n} packed a bag with a torch and two crunchy apples.`,
    draw(pen, c) {
      s.windowPane(pen, 44, 60, 130, 120);
      pen.rect(350, 110, 160, 14, 5);
      pen.rect(372, 62, 26, 48, 4);
      pen.rect(400, 72, 22, 38, 4);
      pen.circle(466, 84, 26);
      pen.line(`M -10 ${FLOOR - 30} L 540 ${FLOOR - 30}`);
      pen.ellipse(300, FLOOR + 36, 230, 44);
      avatar(pen, c, 150, FLOOR + 20, { pose: 'wave', mood: 'smile', scale: 1.2 });
      s.bag(pen, 350, FLOOR + 30, 1.5);
      s.torch(pen, 462, FLOOR - 6, 24);
      s.apple(pen, 276, FLOOR + 34, 1.1);
      s.apple(pen, 446, FLOOR + 42, 1.1);
      s.pip(pen, 320, 260, 44);
    },
  },
  {
    text: (n) => `Then ${n} pulled on two big boots. Stomp, stomp! Ready to go.`,
    draw(pen, c) {
      pen.rect(336, 70, 130, 340, 10);
      pen.rect(354, 90, 94, 120, 8);
      pen.rect(354, 236, 94, 150, 8);
      pen.circle(356, 228, 7);
      pen.line(`M -10 ${FLOOR - 90} L 540 ${FLOOR - 90}`);
      pen.rect(30, 90, 130, 16, 5);
      for (const x of [55, 95, 135]) pen.path(`M ${x} 106 q 0 18 -10 22`, { fill: 'none' });
      pen.ellipse(240, FLOOR + 30, 220, 46);
      avatar(pen, c, 196, FLOOR + 10, { pose: 'cheer', mood: 'happy', scale: 1.25, boots: true });
      s.pip(pen, 420, 470, 46);
      pen.line('M 92 540 l -26 10 M 100 556 l -18 16 M 300 540 l 26 10 M 292 556 l 18 16', 3);
    },
  },
  {
    text: (n) => `Down the garden path went ${n}, past sunflowers taller than a door.`,
    draw(pen, c) {
      s.cloud(pen, 300, 60, 0.8);
      s.ground(pen, 410);
      pen.path('M 160 410 Q 250 440 170 490 Q 60 545 90 620 L 420 620 Q 380 540 300 490 Q 250 450 190 408 Z');
      s.sunflower(pen, 62, 470, 320);
      s.sunflower(pen, 462, 476, 270);
      avatar(pen, c, 240, 540, { pose: 'walk', mood: 'happy', scale: 1.15 });
      s.pip(pen, 366, 220, 40);
      s.tufts(pen, [[40, 540], [470, 550], [130, 500]]);
    },
  },
  {
    text: (n) => `"Slow and steady," said a snail, and showed ${n} which way to go.`,
    draw(pen, c) {
      s.sky(pen, [[80, 60], [240, 100, 9], [450, 60, 13]]);
      s.ground(pen, FLOOR - 30);
      s.bush(pen, 66, FLOOR - 25, 1.1);
      avatar(pen, c, 150, FLOOR + 30, { pose: 'crouch', mood: 'smile', scale: 1.2 });
      s.snail(pen, 372, FLOOR + 34, 1.25);
      s.pip(pen, 340, 240, 44);
      s.flower(pen, 490, FLOOR + 40, 80);
      s.tufts(pen, [[60, 550], [280, 555]]);
    },
  },
  {
    text: (n) => `Splash! ${n} jumped right over the biggest puddle of all.`,
    draw(pen, c) {
      s.cloud(pen, 90, 80);
      s.cloud(pen, 430, 110, 0.9);
      s.ground(pen, FLOOR - 60);
      s.puddle(pen, 261, FLOOR + 20, 190);
      avatar(pen, c, 250, FLOOR - 10, { pose: 'jump', mood: 'happy', scale: 1.2, boots: true });
      for (const [x, y, r] of [[68, 480, -40], [96, 448, -20], [438, 470, 40], [460, 505, 60], [404, 440, 20], [52, 530, -60]] as const) s.drop(pen, x, y, r);
      s.pip(pen, 430, 260, 44);
      s.tufts(pen, [[30, 455], [490, 450]]);
    },
  },
  {
    text: (n) => `"Try the hill," hooted an old owl. ${n} said thank you and waved.`,
    draw(pen, c) {
      s.crescent(pen, 80, 90, 40);
      s.sky(pen, [[180, 60, 9], [230, 150, 12]]);
      s.ground(pen, FLOOR - 15);
      s.tree(pen, 400, FLOOR + 6, 1.45);
      pen.tube('M 384 340 Q 330 340 262 322', 22);
      s.owl(pen, 290, 310, 0.95);
      avatar(pen, c, 135, FLOOR + 40, { pose: 'wave', mood: 'smile', scale: 1.1 });
      s.pip(pen, 250, 460, 38);
      s.tufts(pen, [[300, 540], [50, 540], [490, 535]]);
    },
  },
  {
    text: (n) => `Over the little wooden bridge they went, ${n} first and Pip behind.`,
    draw(pen, c) {
      s.cloud(pen, 380, 90);
      s.sky(pen, [[90, 100], [200, 60, 9]]);
      s.water(pen, 500);
      s.bridge(pen, 400);
      avatar(pen, c, 210, 392, { pose: 'walk', mood: 'smile', scale: 1.05 });
      s.pip(pen, 380, 300, 44);
      s.railing(pen, 400);
    },
  },
  {
    text: (n) => `Under the bridge a frog sang a song, so ${n} did a happy dance.`,
    draw(pen, c) {
      s.note(pen, 330, 260);
      s.note(pen, 402, 200);
      s.note(pen, 96, 130);
      s.note(pen, 446, 292);
      s.ground(pen, FLOOR - 40);
      pen.ellipse(398, FLOOR + 6, 108, 38);
      s.frog(pen, 398, FLOOR - 4, 1.2);
      avatar(pen, c, 170, FLOOR + 26, { pose: 'dance', mood: 'happy', scale: 1.25 });
      s.pip(pen, 300, 110, 46);
      s.tufts(pen, [[50, 540], [270, 550], [496, 555]]);
    },
  },
  {
    text: (n) => `A friendly cat knew a short cut. "This way!" ${n} followed the tail.`,
    draw(pen, c) {
      s.ground(pen, 420);
      s.fence(pen, 6, 424, 18);
      s.crescent(pen, 440, 90, 38);
      s.sky(pen, [[80, 80], [260, 50, 10]]);
      avatar(pen, c, 170, 535, { pose: 'walk', mood: 'smile', scale: 1.15 });
      s.cat(pen, 390, 525, 1.25);
      s.pip(pen, 300, 200, 42);
      s.tufts(pen, [[60, 560], [290, 560], [480, 555]]);
    },
  },
  {
    text: (n) => `Up the hill they climbed, step by step. ${n} did not give up.`,
    draw(pen, c) {
      s.cloud(pen, 120, 90, 0.9);
      s.sky(pen, [[430, 70, 13], [330, 140, 9]]);
      pen.path('M -20 560 Q 120 520 230 400 Q 340 260 545 230 L 545 620 L -20 620 Z');
      s.tree(pen, 450, 262, 0.55);
      avatar(pen, c, 196, 462, { pose: 'run', mood: 'smile', scale: 1.05 });
      s.pip(pen, 388, 180, 40);
      s.flower(pen, 372, 470, 52, 12);
      s.flower(pen, 440, 420, 44, 11);
      s.tufts(pen, [[90, 560], [300, 500], [470, 520], [400, 560]]);
    },
  },
  {
    text: (n) => `At the top, ${n} flew a kite so that the sky might see them.`,
    draw(pen, c) {
      s.cloud(pen, 100, 80);
      s.cloud(pen, 250, 190, 0.7);
      pen.path(`M -20 ${FLOOR + 30} Q 261 ${FLOOR - 90} 545 ${FLOOR + 30} L 545 620 L -20 620 Z`);
      const [hx, hy] = hand('holdString', 'R', 170, FLOOR - 10, 1.1);
      s.kite(pen, 400, 130, hx, hy);
      avatar(pen, c, 170, FLOOR - 10, { pose: 'holdString', mood: 'happy', scale: 1.1 });
      s.pip(pen, 390, 420, 42);
      s.tufts(pen, [[70, 540], [320, 520], [460, 550]]);
    },
  },
  {
    text: (n) => `But the kite could not fly high enough. ${n} gave Pip a gentle hug.`,
    draw(pen, c) {
      s.sky(pen, [[90, 90, 12], [430, 70, 10], [470, 220, 8], [50, 240, 9]]);
      pen.path(`M -20 ${FLOOR} Q 261 ${FLOOR - 70} 545 ${FLOOR} L 545 620 L -20 620 Z`);
      avatar(pen, c, 250, FLOOR + 20, { pose: 'hug', mood: 'sad', scale: 1.4 });
      s.pip(pen, 250, FLOOR + 20 - 118 * 1.4, 52, 'sad');
      s.tufts(pen, [[70, 540], [440, 535], [390, 560]]);
    },
  },
  {
    text: (n) => `Next they tried the tallest ladder. ${n} climbed, but the sky was higher.`,
    draw(pen, c) {
      s.cloud(pen, 400, 80);
      s.sky(pen, [[90, 60], [180, 140, 9], [450, 200, 12]]);
      s.ground(pen, FLOOR + 10);
      s.ladder(pen, 188, FLOOR + 30, 130, 470);
      avatar(pen, c, 253, 430, { pose: 'reachUp', mood: 'wow', scale: 1.05 });
      s.pip(pen, 408, 310, 44);
      s.bush(pen, 60, FLOOR + 40, 1.2);
      s.bush(pen, 462, FLOOR + 44, 1.1);
    },
  },
  {
    text: (n) => `Then ${n} had an idea: a great big bunch of balloons!`,
    draw(pen, c) {
      s.ground(pen, FLOOR - 10);
      const [hx, hy] = hand('holdString', 'R', 190, FLOOR + 30, 1.15);
      for (const [x, y] of [[236, 108], [316, 68], [396, 112], [282, 168], [362, 184], [440, 190]] as const) s.balloon(pen, x, y, 37, hx, hy);
      avatar(pen, c, 190, FLOOR + 30, { pose: 'holdString', mood: 'happy', scale: 1.15 });
      s.pip(pen, 420, 430, 46);
      s.flower(pen, 50, FLOOR + 44, 90);
      s.tufts(pen, [[330, 545], [480, 540]]);
    },
  },
  {
    text: (n) => `Up, up, up they floated! ${n} waved to the sleepy rooftops.`,
    draw(pen, c) {
      s.sky(pen, [[60, 70], [90, 240, 9], [478, 260, 12], [40, 370, 8]]);
      s.roofs(pen, 540);
      const [hx, hy] = hand('holdString', 'R', 230, 420, 0.95);
      for (const [x, y] of [[236, 62], [310, 40], [384, 74], [278, 122], [354, 138]] as const) s.balloon(pen, x, y, 34, hx, hy);
      avatar(pen, c, 230, 420, { pose: 'holdString', mood: 'happy', scale: 0.95 });
      s.pip(pen, 98, 150, 42);
    },
  },
  {
    text: (n) => `A soft fat cloud gave them a seat. "Rest a while, ${n}," it sighed.`,
    draw(pen, c) {
      s.sky(pen, [[70, 80], [180, 40, 10], [440, 70, 13], [480, 240, 9], [50, 250, 8]]);
      s.crescent(pen, 400, 170, 46);
      avatar(pen, c, 210, 440, { pose: 'sit', mood: 'calm', scale: 1.2 });
      pen.blob([[70, 478, 58], [152, 462, 66], [255, 484, 74], [362, 466, 66], [448, 482, 56], [200, 516, 56], [320, 518, 56]]);
      pen.line('M 160 478 q 14 14 28 0 M 320 478 q 14 14 28 0 M 232 502 Q 255 520 278 502');
      s.pip(pen, 392, 340, 42, 'sleep');
    },
  },
  {
    text: (n) => `The moon smiled down. "You are nearly there, ${n}. Just a little more!"`,
    draw(pen, c) {
      s.moon(pen, 340, 170, 134);
      s.sky(pen, [[70, 60], [120, 210, 9], [500, 330, 11], [40, 330, 12], [500, 40, 9]]);
      s.cloud(pen, 130, 500, 1.5);
      s.cloud(pen, 410, 535, 1.3);
      avatar(pen, c, 140, 478, { pose: 'wave', mood: 'happy', scale: 1.05 });
      s.pip(pen, 330, 410, 46);
    },
  },
  {
    text: (n) => `"Welcome home!" sang all the stars, and they cheered for ${n} too.`,
    draw(pen, c) {
      s.pip(pen, 90, 120, 62);
      s.pip(pen, 261, 80, 54, 'wink');
      s.pip(pen, 432, 126, 64);
      s.pip(pen, 66, 300, 46, 'wink');
      s.pip(pen, 462, 312, 48);
      s.sky(pen, [[175, 180, 12], [345, 190, 9], [170, 40, 9], [360, 30, 12], [500, 220, 8]]);
      s.cloud(pen, 120, 520, 1.6);
      s.cloud(pen, 400, 525, 1.6);
      avatar(pen, c, 261, 500, { pose: 'cheer', mood: 'happy', scale: 1.25 });
      s.pip(pen, 432, 430, 40);
    },
  },
  {
    text: (n) => `Pip hugged ${n} tight. "I will shine outside your window every night."`,
    draw(pen, c) {
      s.sky(pen, [[60, 80, 14], [160, 50, 8], [380, 50, 11], [470, 130, 9], [50, 230, 9], [476, 300, 13]]);
      for (const [x, y] of [[96, 160], [420, 210], [110, 330]] as const) s.heart(pen, x, y, 1.2);
      s.cloud(pen, 261, 525, 2.6);
      avatar(pen, c, 261, 500, { pose: 'hug', mood: 'happy', scale: 1.4 });
      s.pip(pen, 261, 500 - 118 * 1.4, 58, 'happy');
    },
  },
  {
    text: (n) => `Back in bed, ${n} closed both eyes, and one small star winked goodnight.`,
    draw(pen, c) {
      pen.rect(286, 40, 200, 180, 12);
      pen.line('M 386 40 L 386 220 M 286 130 L 486 130');
      s.pip(pen, 336, 86, 34, 'wink');
      s.sky(pen, [[440, 80, 10], [436, 172, 8]]);
      s.crescent(pen, 340, 176, 24);
      s.zed(pen, 244, 196, 22);
      s.zed(pen, 276, 164, 16);
      s.zed(pen, 300, 140, 11);
      pen.rect(30, 190, 46, 370, 16);
      pen.rect(470, 350, 36, 210, 14);
      pen.rect(60, 420, 420, 110, 18);
      pen.path('M 76 352 Q 150 324 226 352 Q 244 390 226 430 Q 150 452 76 430 Q 58 390 76 352 Z');
      // Head on the pillow, the rest under the blanket.
      avatarHead(pen, c, 154, 372);
      pen.path('M 208 418 Q 300 376 470 392 L 480 500 Q 340 524 190 500 Q 176 450 208 418 Z');
      pen.path('M 208 418 Q 244 404 258 410 Q 236 456 242 508 L 190 500 Q 176 450 208 418 Z');
      for (const [x, y] of [[300, 440], [372, 470], [436, 428]] as const) pen.path(`M ${x} ${y - 16} L ${x + 5} ${y - 5} L ${x + 16} ${y} L ${x + 5} ${y + 5} L ${x} ${y + 16} L ${x - 5} ${y + 5} L ${x - 16} ${y} L ${x - 5} ${y - 5} Z`);
      pen.line(`M -10 560 L 540 560`);
      boot(pen, 150, 558);
      boot(pen, 205, 558);
    },
  },
];

function avatarHead(pen: Pen, c: Personalisation, x: number, y: number): void {
  pen.at(x, y, () => head(pen, c, 'sleep'), { rotate: -14, scale: 1.05 });
}
