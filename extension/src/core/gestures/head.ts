/** Where the head is and the ruler everything is measured with: the width of the face. */
import { Baseline, nodOf, turnOf } from '../baseline.ts';
import { boxOf, dist, mid, rotate, sub } from '../geometry.ts';
import type { Pt, RawBody, RawFace } from '../types.ts';

/** Shoulders are this many face widths apart (median of 210 people in real photos). */
const SHOULDERS = 2.35;

export interface Head {
  /** live: seen now. recent: hidden, last place known. body: guessed from the body model. */
  source: 'live' | 'recent' | 'body';
  ageMs: number;
  /** Face width in pixels. */
  w: number;
  /** Point between the eyes, in pixels. Origin of both rulers. */
  eyes: Pt;
  /** Tilt to the side, in radians, clockwise in the picture. */
  roll: number;
  /** Away from the user's usual position. Positive: nose to the right of the picture. */
  turn: number;
  /** Bent down, compared to usual. */
  nod: number;
  /** Places on the face, on the face ruler (face widths from the eyes, turned with the head). */
  at: { nose: Pt; mouth: Pt; mouthRight: Pt; mouthLeft: Pt; chin: Pt; top: Pt; temples: [Pt, Pt] };
}

const TYPICAL: Head['at'] = {
  nose: { x: 0, y: 0.26 }, mouth: { x: 0, y: 0.48 }, mouthRight: { x: -0.16, y: 0.48 }, mouthLeft: { x: 0.16, y: 0.48 },
  chin: { x: 0, y: 0.8 }, top: { x: 0, y: -0.38 }, temples: [{ x: -0.5, y: -0.02 }, { x: 0.5, y: -0.02 }],
};

/** On the face ruler. */
export const onFace = (p: Pt, head: Head): Pt => {
  const q = rotate(sub(p, head.eyes), -head.roll);
  return { x: q.x / head.w, y: q.y / head.w };
};

/** Same origin and unit, but upright, for places on the body. */
export const upright = (p: Pt, head: Head): Pt => ({ x: (p.x - head.eyes.x) / head.w, y: (p.y - head.eyes.y) / head.w });

export function headFromFace(face: RawFace, base: Baseline): Head {
  const p = face.pts;
  const box = boxOf(p);
  const [right, left] = [p[33]!, p[263]!];
  const head: Head = {
    source: 'live',
    ageMs: 0,
    // A turned face gets narrower but not shorter.
    w: Math.max(box.w, 0.7 * box.h, 1),
    eyes: mid(right, left),
    roll: Math.atan2(left.y - right.y, left.x - right.x),
    turn: turnOf(face) - base.neutralTurn,
    nod: nodOf(face) - base.neutralNod,
    at: TYPICAL,
  };
  const on = (i: number) => onFace(p[i]!, head);
  head.at = {
    nose: on(1), mouth: mid(on(13), on(14)), mouthRight: on(61), mouthLeft: on(291),
    chin: on(152), top: on(10), temples: [on(127), on(356)],
  };
  return head;
}

/** A rough head for poses in front of the chest when the face model sees nothing. */
export function headFromBody(body: RawBody): Head | null {
  const seen = (...ids: number[]) => ids.every((i) => (body.visibility[i] ?? 0) > 0.5);
  const at = (i: number) => body.pts[i]!;
  if (!seen(11, 12)) return null;
  const w = dist(at(11), at(12)) / SHOULDERS;
  if (w < 1) return null;
  const shoulders = mid(at(11), at(12));
  const eyes = seen(3, 6) ? mid(at(3), at(6)) : { x: shoulders.x, y: shoulders.y - 1.42 * w };
  return { source: 'body', ageMs: 0, w, eyes, roll: 0, turn: 0, nod: 0, at: TYPICAL };
}
