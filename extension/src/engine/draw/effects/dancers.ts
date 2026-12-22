/**
 * Bull and bear, dancing. Two figures with joints, drawn from a list of poses: they arrive in a pose on
 * the beat and swing on to the next one. Everything is in shares of the figure's height, feet at 0,0.
 */
import { C, DANCERS } from '../palette.ts';
import { clamp, DEG, lerp, smooth, TAU } from '../motion.ts';

type Ctx = OffscreenCanvasRenderingContext2D;
interface Pt {
  x: number;
  y: number;
}
export type Animal = keyof typeof DANCERS;

/**
 * Degrees, seen from the front. 0 hangs down, 90 points away from the body, 180 up, negative across the
 * body. First number upper arm or thigh, second one forearm or shin. `hip` moves sideways, `bounce` down.
 */
interface Move {
  armA: [number, number];
  armB: [number, number];
  legA: [number, number];
  legB: [number, number];
  hip: number;
  bounce: number;
  lean: number;
}

const HAND_ON_HIP: [number, number] = [52, -48];
const FEVER_UP: Move = { armA: [142, 148], armB: HAND_ON_HIP, legA: [10, -4], legB: [30, 12], hip: 0.035, bounce: 0, lean: 8 };
const FEVER_DOWN: Move = { armA: [-30, -52], armB: HAND_ON_HIP, legA: [26, 2], legB: [12, -6], hip: -0.035, bounce: 0.045, lean: -9 };
const ROOF_LOW: Move = { armA: [104, 172], armB: [104, 172], legA: [24, -6], legB: [24, -6], hip: 0, bounce: 0.06, lean: 0 };
const ROOF_HIGH: Move = { armA: [140, 178], armB: [140, 178], legA: [12, 2], legB: [12, 2], hip: 0, bounce: -0.01, lean: 0 };
const ROBOT_A: Move = { armA: [90, 178], armB: [90, 2], legA: [8, 0], legB: [34, -20], hip: 0.03, bounce: 0.03, lean: 5 };
const ROBOT_B: Move = { armA: [90, 2], armB: [90, 178], legA: [34, -20], legB: [8, 0], hip: -0.03, bounce: 0.03, lean: -5 };
const JUMP: Move = { armA: [156, 164], armB: [156, 164], legA: [38, 20], legB: [38, 20], hip: 0, bounce: -0.11, lean: 0 };
const LAND: Move = { armA: [70, 110], armB: [70, 110], legA: [40, -26], legB: [40, -26], hip: 0, bounce: 0.09, lean: 0 };

/** One per beat. 14 beats are as long as the sound. */
const ROUTINE: Move[] = [FEVER_UP, FEVER_DOWN, FEVER_UP, FEVER_DOWN, ROOF_LOW, ROOF_HIGH, ROOF_LOW, ROOF_HIGH, ROBOT_A, ROBOT_B, ROBOT_A, ROBOT_B, LAND, JUMP];

function between(a: Move, b: Move, t: number): Move {
  const pair = (p: [number, number], q: [number, number]): [number, number] => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
  return {
    armA: pair(a.armA, b.armA), armB: pair(a.armB, b.armB), legA: pair(a.legA, b.legA), legB: pair(a.legB, b.legB),
    hip: lerp(a.hip, b.hip, t), bounce: lerp(a.bounce, b.bounce, t), lean: lerp(a.lean, b.lean, t),
  };
}

/** `beats` since the music began. Rests in the pose first, then moves quickly. */
export function moveAt(beats: number): Move {
  const beat = Math.floor(beats);
  const at = (i: number) => ROUTINE[((i % ROUTINE.length) + ROUTINE.length) % ROUTINE.length]!;
  return between(at(beat), at(beat + 1), smooth(0.38, 1, beats - beat));
}

const UPPER_ARM = 0.15;
const FOREARM = 0.15;
const THIGH = 0.21;
const SHIN = 0.21;
const TORSO = 0.27;
const HIPS = 0.42;

const step = (from: Pt, degrees: number, length: number, side: number): Pt => ({
  x: from.x + Math.sin(degrees * DEG) * length * side,
  y: from.y + Math.cos(degrees * DEG) * length,
});

function limb(g: Ctx, points: Pt[], width: number, colour: string): void {
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.beginPath();
  points.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.stroke();
}

function disc(g: Ctx, x: number, y: number, rx: number, ry: number, colour: string, turn = 0): void {
  g.fillStyle = colour;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, TAU);
  g.fill();
}

function head(g: Ctx, animal: Animal, tilt: number): void {
  const { fur, dark, muzzle } = DANCERS[animal];
  g.save();
  g.rotate(tilt);
  if (animal === 'bull') {
    g.lineCap = 'round';
    for (const side of [-1, 1]) {
      g.strokeStyle = C.white;
      g.lineWidth = 0.028;
      g.beginPath();
      g.moveTo(side * 0.055, -0.06);
      g.bezierCurveTo(side * 0.13, -0.07, side * 0.15, -0.12, side * 0.115, -0.165);
      g.stroke();
      disc(g, side * 0.105, -0.028, 0.04, 0.02, dark, side * 0.35);
    }
  } else {
    for (const side of [-1, 1]) {
      disc(g, side * 0.07, -0.075, 0.036, 0.036, fur);
      disc(g, side * 0.07, -0.075, 0.019, 0.019, muzzle);
    }
  }
  disc(g, 0, 0, 0.094, 0.1, fur);
  disc(g, 0, 0.045, animal === 'bull' ? 0.07 : 0.05, 0.042, muzzle);
  if (animal === 'bull') {
    disc(g, -0.026, 0.042, 0.011, 0.014, dark);
    disc(g, 0.026, 0.042, 0.011, 0.014, dark);
    g.strokeStyle = DANCERS.bull.tie;
    g.lineWidth = 0.01;
    g.beginPath();
    g.arc(0, 0.062, 0.02, 0.1 * Math.PI, 0.9 * Math.PI);
    g.stroke();
  } else {
    disc(g, 0, 0.026, 0.02, 0.014, C.night);
    limb(g, [{ x: 0, y: 0.036 }, { x: 0, y: 0.056 }], 0.006, C.night);
  }
  // Sunglasses.
  g.fillStyle = C.night;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.roundRect(side * 0.043 - 0.036, -0.038, 0.072, 0.044, 0.014);
    g.fill();
  }
  limb(g, [{ x: -0.09, y: -0.026 }, { x: 0.09, y: -0.026 }], 0.011, C.night);
  g.fillStyle = 'rgba(255, 255, 255, 0.75)';
  for (const side of [-1, 1]) g.fillRect(side * 0.043 - 0.022, -0.031, 0.016, 0.009);
  g.restore();
}

/** Draws the figure with its feet around 0,0 and a height of about 1. Scale and place it before. */
export function drawDancer(g: Ctx, animal: Animal, beats: number): void {
  const m = moveAt(beats);
  const { fur, suit, tie } = DANCERS[animal];
  const hips: Pt = { x: m.hip, y: -HIPS + m.bounce };
  const lean = m.lean * DEG;
  const chest: Pt = { x: hips.x + Math.sin(lean) * TORSO, y: hips.y - Math.cos(lean) * TORSO };
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // A jump leaves the floor, everything else keeps at least one foot on it.
  for (const [side, [thigh, shin]] of [[-1, m.legA], [1, m.legB]] as const) {
    const top = { x: hips.x + side * 0.05, y: hips.y };
    const knee = step(top, thigh, THIGH, side);
    const foot = step(knee, shin, SHIN, side);
    if (m.bounce >= 0) foot.y = Math.min(0, Math.max(foot.y, -0.03));
    limb(g, [top, knee, foot], 0.082, C.navy);
    disc(g, foot.x + side * 0.026, foot.y - 0.008, 0.058, 0.026, C.white);
  }

  g.save();
  g.translate(hips.x, hips.y);
  g.rotate(lean);
  g.fillStyle = suit;
  g.beginPath();
  g.moveTo(-0.075, 0.035);
  g.lineTo(0.075, 0.035);
  g.lineTo(0.118, -TORSO + 0.01);
  g.quadraticCurveTo(0.11, -TORSO - 0.04, 0.05, -TORSO - 0.04);
  g.lineTo(-0.05, -TORSO - 0.04);
  g.quadraticCurveTo(-0.11, -TORSO - 0.04, -0.118, -TORSO + 0.01);
  g.closePath();
  g.fill();
  g.fillStyle = C.white;
  g.beginPath();
  g.moveTo(-0.045, -TORSO - 0.04);
  g.lineTo(0.045, -TORSO - 0.04);
  g.lineTo(0, -TORSO + 0.13);
  g.fill();
  g.fillStyle = tie;
  g.beginPath();
  g.moveTo(-0.014, -TORSO - 0.03);
  g.lineTo(0.014, -TORSO - 0.03);
  // The tie swings after the body.
  const swing = clamp(-m.hip * 1.4, -0.05, 0.05);
  g.lineTo(0.022 + swing, -TORSO + 0.13);
  g.lineTo(swing, -TORSO + 0.165);
  g.lineTo(-0.022 + swing, -TORSO + 0.13);
  g.fill();
  g.restore();

  g.save();
  g.translate(chest.x + Math.sin(lean) * 0.1, chest.y - 0.115);
  head(g, animal, lean * 0.8);
  g.restore();

  for (const [side, [upper, fore]] of [[-1, m.armA], [1, m.armB]] as const) {
    const shoulder = { x: chest.x + side * 0.098, y: chest.y - 0.005 };
    const elbow = step(shoulder, upper, UPPER_ARM, side);
    const hand = step(elbow, fore, FOREARM, side);
    limb(g, [shoulder, elbow, hand], 0.064, suit);
    const cuff = step(elbow, fore, FOREARM * 1.06, side);
    limb(g, [hand, cuff], 0.05, C.white);
    const palm = step(elbow, fore, FOREARM * 1.32, side);
    disc(g, palm.x, palm.y, 0.035, 0.035, fur);
    // The pointing finger from the film everybody has in mind.
    if (side === -1) limb(g, [palm, step(palm, fore, 0.055, side)], 0.02, fur);
  }
  g.restore();
}
