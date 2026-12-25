/**
 * One scene as a row of numbers for the learned reader (see learned.ts). Everything is measured from the face, so
 * that it does not matter where somebody sits. The order is part of the trained model: change it, and train again.
 */
import { clamp, dist, distToSegment } from '../geometry.ts';
import type { Pt } from '../types.ts';
import { FINGERS, type HandView } from './hand.ts';
import type { Head } from './head.ts';
import type { Scene } from './measure.ts';

/** Goes up when the numbers or their order change. Signs taught with other numbers are then gone. */
export const FEATURES = 1;

/** Both windows end now. The short one says what is there, the long one how much it moved. */
const HELD_MS = 450;
const MOVED_MS = 1200;
/** A single look says no more than this about the time before it. */
const LOOK_MS = 250;

const FACE: Pt = { x: 0, y: 0.2 };
const TIPS = [4, 8, 12, 16, 20];
const near = (v: number, limit = 4): number => clamp(v, -limit, limit);
const HAND_SIZE = 40;
const NO_HAND: readonly number[] = Array<number>(HAND_SIZE).fill(0);

function handRow(h: HandView, head: Head): number[] {
  const { space } = h;
  return [
    1, near(h.palm.x), near(h.palm.y), Math.min(h.size, 2.5), h.dir.x, h.dir.y,
    ...TIPS.flatMap((i) => [near((h.p[i]!.x - h.palm.x) / h.size, 3), near((h.p[i]!.y - h.palm.y) / h.size, 3)]),
    ...FINGERS.map((name) => h.folded[name]), ...FINGERS.map((name) => space?.folded[name] ?? 0),
    h.thumbOut, h.thumbDir.x, h.thumbDir.y, h.breadth,
    space?.aim.x ?? 0, space?.aim.y ?? 0, space?.aim.z ?? 0, near(space?.lead ?? 0, 2), near(space?.reach ?? 0, 2), near(space?.cup.fingers ?? 0, 2), near(space?.cup.thumb ?? 0, 2),
    h.shows === 'palm' ? 1 : h.shows === 'back' ? -1 : 0, Math.min(h.speed, 5),
    Math.min(dist(h.palmF, FACE), 4), Math.min(...h.f.map((p) => dist(p, FACE)), 4), Math.min(dist(h.f[8]!, head.at.mouth), 4),
  ];
}

/** The hands as they lie in the picture: left, right. A single one takes the side of the face it is on. */
function sorted(hands: readonly HandView[]): [HandView | null, HandView | null] {
  const [a, b] = hands;
  if (a && b) return a.palm.x <= b.palm.x ? [a, b] : [b, a];
  return a ? (a.palm.x < 0 ? [a, null] : [null, a]) : [null, null];
}

function rowOf(s: Scene, head: Head): number[] {
  const [left, right] = sorted(s.hands);
  const pair = left && right ? [
    1, Math.min(dist(left.palm, right.palm), 5), ...[4, 8, 12].map((i) => Math.min(dist(left.p[i]!, right.p[i]!), 5)),
    Math.min(distToSegment(left.p[12]!, right.p[0]!, right.p[12]!), 3), Math.min(distToSegment(right.p[12]!, left.p[0]!, left.p[12]!), 3),
  ] : [0, 0, 0, 0, 0, 0, 0];
  const { body, face, claps } = s;
  // Index 0 of the body is the person's left, which is the right side of the picture.
  const arms = body ? [1, 0].flatMap((i) => [body.elbows[i as 0 | 1], body.wrists[i as 0 | 1], body.tips[i as 0 | 1]].flatMap((p) => [near(p.x), near(p.y)])) : Array<number>(12).fill(0);
  return [
    ...(left ? handRow(left, head) : NO_HAND), ...(right ? handRow(right, head) : NO_HAND), ...pair,
    body ? 1 : 0, ...arms, body?.elbowsSeen ?? 0, body?.wristsSeen ?? 0, near(body?.shoulderY ?? 0), body ? Math.min(dist(...body.wrists), 5) : 0,
    Math.min(claps.beats, 6), Math.min(claps.wideBeats, 6), Math.min(claps.blurs, 6), claps.together, near(claps.at.y),
    face ? 1 : 0, face?.jaw ?? 0, face?.smile ?? 0, face?.teeth ?? 0, face?.squint ?? 0, face?.gaze ?? 0, face?.talking ? 1 : 0,
    head.source === 'live' ? 1 : 0, near(head.turn, 1), near(head.nod, 1), Math.sin(head.roll),
  ];
}

interface Kept {
  ts: number;
  ms: number;
  row: number[];
}

/** Keeps the last moments and sums them up: what is held, and how much everything moved. */
export class FeatureWindow {
  #kept: Kept[] = [];

  /** Null while the head is not known. */
  add(scene: Scene): Float32Array | null {
    if (!scene.head) return null;
    const last = this.#kept.at(-1);
    this.#kept.push({ ts: scene.ts, ms: last ? clamp(scene.ts - last.ts, 1, LOOK_MS) : LOOK_MS, row: rowOf(scene, scene.head) });
    while (scene.ts - this.#kept[0]!.ts > MOVED_MS) this.#kept.shift();
    const size = this.#kept[0]!.row.length;
    const out = new Float32Array(2 * size);
    let [heldMs, movedMs] = [0, 0];
    for (const { ts, ms } of this.#kept) {
      movedMs += ms;
      if (scene.ts - ts <= HELD_MS) heldMs += ms;
    }
    for (let i = 0; i < size; i++) {
      let [held, mean, squares] = [0, 0, 0];
      for (const { ts, ms, row } of this.#kept) {
        const v = row[i]!;
        mean += v * ms;
        squares += v * v * ms;
        if (scene.ts - ts <= HELD_MS) held += v * ms;
      }
      out[i] = held / heldMs;
      mean /= movedMs;
      out[size + i] = Math.sqrt(Math.max(0, squares / movedMs - mean * mean));
    }
    return out;
  }
}
