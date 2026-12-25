/** Shoulders, elbows and wrists on the upright ruler. Index 0 is the person's left, 1 the right. */
import { mean } from '../geometry.ts';
import type { Pt, RawBody } from '../types.ts';
import { upright, type Head } from './head.ts';

export interface BodyView {
  shoulders: [Pt, Pt];
  elbows: [Pt, Pt];
  wrists: [Pt, Pt];
  /** Tips of the index fingers. Rough, but there even when the hand model finds no hand. */
  tips: [Pt, Pt];
  /** Lower of the two visibilities. */
  elbowsSeen: number;
  wristsSeen: number;
  shoulderY: number;
  /** Shoulders higher than usual, in face widths. Null until the usual height is known. */
  raised: number | null;
}

export function viewBody(raw: RawBody, head: Head): BodyView {
  const two = (a: number, b: number): [Pt, Pt] => [upright(raw.pts[a]!, head), upright(raw.pts[b]!, head)];
  const seen = (a: number, b: number) => Math.min(raw.visibility[a] ?? 0, raw.visibility[b] ?? 0);
  const shoulders = two(11, 12);
  return {
    shoulders, elbows: two(13, 14), wrists: two(15, 16), tips: two(19, 20),
    elbowsSeen: seen(13, 14), wristsSeen: seen(15, 16),
    shoulderY: mean(shoulders).y,
    raised: null,
  };
}
