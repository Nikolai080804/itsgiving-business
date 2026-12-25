import { boxOf } from './geometry.ts';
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
