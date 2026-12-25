import { boxOf, dist, sub, unit, dot } from './geometry.ts';
import type { RawFace, RawHand } from './types.ts';

/** Of the width of the face. Real hands in front of a face measured 0.65 and more, what the model made up 0.36 to 0.58. */
const SMALLEST = 0.6;

/**
 * When hands leave the picture past the face, the hand model sometimes stays behind on the nose or the forehead. It
 * follows the head from then on, reads as a thumb down and takes the place of a real hand. A hand in front of the
 * face is nearer to the camera than the face, so it can never look that small.
 */
export function isGhost(hand: RawHand, face: RawFace | null): boolean {
  if (!face) return false;
  const [inner, outer] = [boxOf(hand.pts), boxOf(face.pts)];
  const [x, y] = [inner.x + inner.w / 2, inner.y + inner.h / 2];
  const inFace = x > outer.x && x < outer.x + outer.w && y > outer.y && y < outer.y + outer.h;
  return inFace && Math.max(inner.w, inner.h) < SMALLEST * outer.w;
}

const TIPS = [8, 12, 16, 20];

/**
 * One hand that the model follows twice: the fingertips of both lie in one place and both point the same way. Seen
 * from its edge, as on top of a T, a hand did that for seconds. Two real hands with their tips together point toward
 * each other, or come apart again like in applause.
 */
export function isTwin(a: RawHand, b: RawHand, face: RawFace | null): boolean {
  if (!face || a.pts.length < 21 || b.pts.length < 21) return false;
  const apart = TIPS.reduce((sum, i) => sum + dist(a.pts[i]!, b.pts[i]!), 0) / TIPS.length;
  const way = (hand: RawHand) => unit(sub(hand.pts[9]!, hand.pts[0]!));
  return apart < 0.25 * boxOf(face.pts).w && dot(way(a), way(b)) > 0.87;
}
