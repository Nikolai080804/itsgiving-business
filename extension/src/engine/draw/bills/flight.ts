/**
 * How the bills fly. Every bill is a stiff plate in air: hard to push flat side first, easy edge first,
 * and the air presses a little ahead of its middle. Flutter, glides and tumbles come out of that alone.
 *
 * Runs in fixed steps from the start of the showing, so the same moment always gives the same picture
 * and both passes share one flight. Pure numbers, no drawing.
 *
 * Units: one bill is 1 long. The person sits at z = 0, the camera at z = `room.distance`, y goes up.
 */
import { clamp, lerp, rand, TAU } from '../motion.ts';

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];

/** Height of a bill when it is 1 long: 66 by 156 millimetres. */
export const BILL_H = 0.425;

export type Depth = 'behind' | 'among' | 'near';

export interface Bill {
  p: Vec3;
  v: Vec3;
  /** Turns the bill's own axes into the room's. */
  q: Quat;
  /** Turning speed, room axes. */
  w: Vec3;
  /** How far it is rolled up now, and how far when nothing presses on it. */
  bend: number;
  rest: number;
  /** Second, S-shaped bend. */
  wave: number;
  /** Direction of the bend in the bill's own plane. */
  axis: number;
  seed: number;
  depth: Depth;
}

export interface Room {
  /** Picture size at the person, in bills. */
  w: number;
  h: number;
  /** From the person to the camera, in bills. */
  distance: number;
  /** Middle and half size of the face at the person, in bills. */
  face: { x: number; y: number; rx: number; ry: number };
}

export interface Flight {
  room: Room;
  seed: number;
  /** Milliseconds this flight lasts in all. */
  total: number;
  steps: number;
  bills: Bill[];
  /** Index of the next bill of the rain, and how many were thrown. */
  rained: number;
  thrown: number;
  /** False while nobody knows where the person ends. Then no bill starts behind them. */
  deep: boolean;
}

const STEP_MS = 1000 / 120;
const STEP = STEP_MS / 1000;
/** About half of the real speed: a bill crosses a webcam picture in under half a second otherwise. */
const GRAVITY = 22;
/** Falls flat at about 2.6 bills a second, edge first much faster. */
const DRAG_FLAT = 3.2;
const DRAG_EDGE = 0.11;
/** How far ahead of the middle the air presses. */
const LEAD = 0.21;
const TURN_DRAG = 0.75;

const THROWN = 46;
const THROW_MS = 620;
const RAIN_FROM_MS = 420;
/** The last bill needs this long to leave the picture. */
const FALL_OUT_MS = 1550;
const MAX_BILLS = 110;

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function turn(q: Quat, v: Vec3): Vec3 {
  const u: Vec3 = [q[0], q[1], q[2]];
  const t = cross(u, v).map((x) => 2 * x) as Vec3;
  const c = cross(u, t);
  return [v[0] + q[3] * t[0] + c[0], v[1] + q[3] * t[1] + c[1], v[2] + q[3] * t[2] + c[2]];
}

function randomTurn(seed: number, id: number): Quat {
  const [a, b, c] = [rand(seed, id), rand(seed, id + 1) * TAU, rand(seed, id + 2) * TAU];
  const [r, s] = [Math.sqrt(1 - a), Math.sqrt(a)];
  return [r * Math.sin(b), r * Math.cos(b), s * Math.sin(c), s * Math.cos(c)];
}

/** Where a point of the room is seen, in bills at the person's distance. */
export const seenAt = (room: Room, z: number): number => room.distance / Math.max(0.05, room.distance - z);

export function startFlight(room: Room, seed: number, total: number): Flight {
  return { room, seed, total, steps: 0, bills: [], rained: 0, thrown: 0, deep: false };
}

function made(f: Flight, id: number, depth: Depth, p: Vec3, v: Vec3, spin: number): Bill {
  const r = (k: number): number => rand(f.seed, id + k);
  // Close to the camera a rolled up bill looks like a hose, so those are nearly flat.
  const near = depth === 'near';
  const rest = lerp(-0.9, 0.9, r(3)) * (near ? 0.5 : 1) + (r(4) < 0.18 && !near ? Math.sign(r(5) - 0.5) * 1.1 : 0);
  return {
    p,
    v,
    q: randomTurn(f.seed, id + 6),
    w: [(r(9) - 0.5) * spin, (r(10) - 0.5) * spin, (r(11) - 0.5) * spin],
    bend: rest,
    rest,
    wave: lerp(-0.5, 0.5, r(12)),
    // Mostly rolled along the length, some across a corner.
    axis: (r(13) - 0.5) * (r(14) < 0.35 ? 1.7 : 0.5),
    seed: r(15),
    depth,
  };
}

function depthOf(room: Room, depth: Depth, k: number): number {
  const d = room.distance;
  if (depth === 'behind') return -d * lerp(0.35, 1.1, k);
  if (depth === 'near') return d * lerp(0.5, 0.68, k);
  return d * lerp(-0.02, 0.4, k * k);
}

/** The opening: handfuls thrown in from both lower corners, over the person's head. */
function throwOne(f: Flight, i: number): Bill {
  const { room } = f;
  const id = 100_000 + i * 32;
  const r = (k: number): number => rand(f.seed, id + 16 + k);
  const side = i % 2 ? 1 : -1;
  const depth: Depth = i % 12 === 5 ? 'near' : i % 3 === 2 && f.deep ? 'behind' : 'among';
  const z = depthOf(room, depth, r(0));
  const s = seenAt(room, z);
  const p: Vec3 = [(side * (room.w / 2 + 0.55 * s)) / s, (room.h / s) * lerp(-0.62, -0.05, r(1)), z];
  // Fast enough to cross half of the picture before the air has stopped it.
  const power = lerp(0.75, 1.25, r(2)) / Math.sqrt(s);
  const v: Vec3 = [-side * room.w * lerp(1.5, 3.6, r(3)) * power, room.h * lerp(3.2, 5.6, r(4)) * power, (r(5) - 0.5) * 3];
  return made(f, id, depth, p, v, 26);
}

/** The rain that follows. Falls beside the face more often than over it. */
function rainOne(f: Flight, i: number): Bill {
  const { room } = f;
  const id = 200_000 + i * 32;
  const r = (k: number): number => rand(f.seed, id + 16 + k);
  const depth: Depth = i % 15 === 3 ? 'near' : i % 5 < 2 && f.deep ? 'behind' : 'among';
  const z = depthOf(room, depth, r(0));
  const s = seenAt(room, z);
  // Spread over columns, otherwise chance leaves holes and heaps.
  let x = (((i * 0.381966) % 1) + (r(1) - 0.5) * 0.12) * room.w * 1.06 - room.w * 0.53;
  const { face } = room;
  if (depth !== 'behind') {
    const wide = face.rx * (depth === 'near' ? 3.4 : 1.7);
    const off = x - face.x;
    if (Math.abs(off) < wide) x = face.x + Math.sign(off || 1) * wide * lerp(1, 1.5, r(2));
  }
  const p: Vec3 = [x / s, (room.h / 2 + 0.6 * s) / s, z];
  return made(f, id, depth, p, [(r(3) - 0.5) * 2.4, -lerp(1.5, 4.5, r(4)), (r(5) - 0.5) * 1.2], 12);
}

/** How many bills of the rain have started by then. Thick after the throw, then steady. */
const rainBy = (ms: number): number => {
  const t = Math.max(0, ms - RAIN_FROM_MS) / 1000;
  return Math.floor(19 * t + 9 * (1 - Math.exp(-t / 0.5)));
};

function move(b: Bill, room: Room, t: number): void {
  const n = turn(b.q, [0, 0, 1]);
  const { p, v, w } = b;
  // A slow draught, different everywhere in the room.
  const air: Vec3 = [0.7 * Math.sin(1.3 * t + p[1] * 0.9 + b.seed * 9), 0.35 * Math.sin(1.7 * t + p[0] * 0.8), 0.5 * Math.sin(1.1 * t + p[0] * 0.7 + b.seed * 5)];
  const u: Vec3 = [v[0] - air[0], v[1] - air[1], v[2] - air[2]];
  const speed = Math.hypot(...u) + 1e-6;
  const flat = dot(u, n);
  const along: Vec3 = [u[0] - flat * n[0], u[1] - flat * n[1], u[2] - flat * n[2]];
  const press = -DRAG_FLAT * speed * flat;
  // Implicit in the drag, so that a hard throw cannot blow up the step.
  const slow = 1 / (1 + STEP * DRAG_FLAT * speed);
  for (let i = 0; i < 3; i++) v[i]! += STEP * (press * n[i]! * slow - DRAG_EDGE * speed * along[i]!);
  v[1] -= STEP * GRAVITY;

  // In front of the face the draught blows sideways: no bill stays on the eyes.
  if (p[2] > -0.05 * room.distance) {
    const s = seenAt(room, p[2]);
    const dx = (p[0] * s - room.face.x) / (room.face.rx + 0.5 * s);
    const dy = (p[1] * s - room.face.y) / (room.face.ry + 0.3 * s);
    const inside = 1 - Math.hypot(dx, dy);
    if (inside > 0) v[0] += (STEP * (dx < 0 ? -1 : 1) * 46 * inside) / s;
  }

  const lead = (LEAD * press) / speed;
  const torque = cross([along[0] * lead, along[1] * lead, along[2] * lead], n);
  // The bill's own axes: easier to roll about the long one than to turn over the short one.
  const ex = turn(b.q, [1, 0, 0]);
  const ey = turn(b.q, [0, 1, 0]);
  const inertia: [Vec3, number][] = [[ex, 0.026], [ey, 0.083], [n, 0.11]];
  const spin = Math.hypot(...w);
  const drag = TURN_DRAG * (0.35 * spin + speed);
  const next: Vec3 = [0, 0, 0];
  for (const [axis, mass] of inertia) {
    const rate = (dot(w, axis) + (STEP * dot(torque, axis)) / mass) / (1 + STEP * drag);
    const held = clamp(rate, -17, 17);
    for (let i = 0; i < 3; i++) next[i]! += axis[i]! * held;
  }
  b.w = next;
  for (let i = 0; i < 3; i++) p[i]! += STEP * v[i]!;

  const [x, y, z, a] = b.q;
  const h = STEP / 2;
  const q: Quat = [
    x + h * (next[0] * a + next[1] * z - next[2] * y),
    y + h * (next[1] * a + next[2] * x - next[0] * z),
    z + h * (next[2] * a + next[0] * y - next[1] * x),
    a - h * (next[0] * x + next[1] * y + next[2] * z),
  ];
  const size = Math.hypot(...q);
  b.q = q.map((k) => k / size) as Quat;

  // The air folds the paper back, and it springs again when the pressure is gone.
  const pushed = clamp(b.rest - (b.depth === 'near' ? 0.03 : 0.065) * press, -2.6, 2.6);
  b.bend += (pushed - b.bend) * (1 - Math.exp(-STEP / 0.07));
}

const gone = (b: Bill, room: Room): boolean => {
  const s = seenAt(room, b.p[2]);
  return b.v[1] < 0 && b.p[1] * s < -room.h / 2 - 0.75 * s;
};

/** Brings the flight up to this moment. Going back is not possible, the caller starts a new one. */
export function fly(f: Flight, elapsed: number): void {
  const wanted = Math.floor(elapsed / STEP_MS);
  while (f.steps < wanted) {
    f.steps++;
    const ms = f.steps * STEP_MS;
    while (f.thrown < THROWN && ms >= (f.thrown / THROWN) ** 1.5 * THROW_MS) f.bills.push(throwOne(f, f.thrown++));
    const until = Math.min(ms, f.total - FALL_OUT_MS);
    while (f.rained < rainBy(until)) {
      const one = rainOne(f, f.rained++);
      if (f.bills.length < MAX_BILLS) f.bills.push(one);
    }
    for (const b of f.bills) move(b, f.room, ms / 1000);
    if (f.steps % 12 === 0) f.bills = f.bills.filter((b) => !gone(b, f.room));
  }
}
