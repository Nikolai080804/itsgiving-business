/**
 * Real landmarks from photos (see `source` in real-landmarks.json). Hands and
 * body are as measured. The photos carry no face mesh, so a face is laid over
 * the body model's own eyes, ears and nose.
 */
import { readFileSync } from 'node:fs';
import type { Pt, RawFrame } from '../../src/core/types.ts';
import { NEUTRAL, facePoints, frameOf } from './people.ts';

export interface RealSample {
  src: string;
  /** Width divided by height of the photo. */
  aspect: number;
  /** x and y as shares of the photo, not mirrored. */
  hands: [number, number][][];
  /** Body points 0 to 16: x, y, visibility. */
  pose?: [number, number, number][];
  blend?: Record<string, number>;
}

const file = JSON.parse(readFileSync(new URL('./real-landmarks.json', import.meta.url), 'utf8')) as { source: string; groups: Record<string, RealSample[]> };
export const REAL = file.groups;

const H = 720;
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function realFrame(s: RealSample, ts = 0): RawFrame {
  const w = H * s.aspect;
  const px = ([x, y]: readonly number[]): Pt => ({ x: x! * w, y: y! * H });
  const pose = s.pose?.map(px);
  const seen = (i: number) => (s.pose?.[i]?.[2] ?? 0) >= 0.5;
  let face: RawFrame['face'] = null;
  if (pose && [0, 7, 8].every(seen)) {
    const eyes = mid(pose[3]!, pose[6]!);
    const [left, right, nose] = [pose[7]!, pose[8]!, pose[0]!];
    const eyeLine = { x: pose[3]!.x - pose[6]!.x, y: pose[3]!.y - pose[6]!.y };
    // Ears close up when the head turns, the eyes do so less.
    const fw = Math.max(Math.hypot(left.x - right.x, left.y - right.y), Math.hypot(eyeLine.x, eyeLine.y) / 0.73);
    const roll = Math.atan2(eyeLine.y, eyeLine.x);
    const turn = Math.max(-0.45, Math.min(0.45, ((nose.x - eyes.x) * Math.cos(roll) + (nose.y - eyes.y) * Math.sin(roll)) / fw));
    const pts = facePoints({ turn, roll: (roll * 180) / Math.PI, shapes: s.blend }).map((p) => ({ x: eyes.x + p.x * fw, y: eyes.y + p.y * fw }));
    face = { pts, shapes: { ...NEUTRAL, ...s.blend } };
  }
  return {
    ts, w, h: H, face,
    hands: s.hands.map((h) => ({ pts: h.map(px), side: 'Right', shape: 'None', shapeScore: 0 })),
    body: pose ? { pts: [...pose, ...Array.from({ length: 16 }, () => ({ x: 0, y: H * 2 }))], visibility: [...s.pose!.map((p) => p[2]), ...Array(16).fill(0)] } : null,
  };
}

/** Puts a real hand from a photo without a person next to a synthetic one, on the side where its palm would show. */
export function transplant(s: RealSample, [x, y]: [number, number], ts = 0): RawFrame {
  const frame = frameOf({}, { ts });
  const pts = s.hands[0]!.map((p) => ({ x: p[0] * s.aspect, y: p[1] }));
  const [wrist, first, last] = [pts[0]!, pts[5]!, pts[17]!];
  const right = (first.x - wrist.x) * (last.y - wrist.y) - (first.y - wrist.y) * (last.x - wrist.x) < 0;
  const at = [right ? -x : x, y] as const;
  const size = Math.hypot(pts[9]!.x - pts[0]!.x, pts[9]!.y - pts[0]!.y);
  const k = (0.67 * 210) / size;
  const palm = mid(pts[0]!, pts[9]!);
  frame.hands = [{
    pts: pts.map((p) => ({ x: 640 + at[0] * 210 + (p.x - palm.x) * k, y: 194 + at[1] * 210 + (p.y - palm.y) * k })),
    side: 'Right', shape: 'None', shapeScore: 0,
  }];
  return frame;
}

/** The measured expression on an upright face, for photos without a body. */
export const withExpression = (s: RealSample, ts = 0): RawFrame => frameOf({ face: { shapes: s.blend ?? {} } }, { ts });
