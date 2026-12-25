// Parts adapted from Overreact (MIT, Taradepan R and contributors)
/** Shapes of one hand that signs with one hand and signs with two hands share. */
import { sub } from '../geometry.ts';
import { all, any, atLeast, atMost } from './fit.ts';
import { FINGERS, fist, folded, openHand, pointing, still, up, type HandView } from './hand.ts';
import type { Head } from './head.ts';

const says = (h: HandView, shape: HandView['raw']['shape']): boolean => h.raw.shape === shape && h.raw.shapeScore > 0.5;
/** The detector's own opinion. Too noisy to decide alone, good enough to help a close call: the surer it is, the more. */
export const agrees = (h: HandView, shape: HandView['raw']['shape'], by = 0.1): number => (
  says(h, shape) ? by * Math.min(1, (h.raw.shapeScore - 0.5) / 0.3) : 0
);

/** How far the thumb tip is above (1) or below (-1) everything else of the hand, in palm lengths. */
export function thumbBeyond(h: HandView, way: 1 | -1): number {
  // The index finger is often closed loosely, so its joints do not count.
  const others = [5, ...Array.from({ length: 12 }, (_, i) => 9 + i)].map((i) => h.p[i]!.y);
  return (way === 1 ? Math.min(...others) - h.p[4]!.y : h.p[4]!.y - Math.max(...others)) / h.size;
}

/** A fist with the thumb up (1) or down (-1). */
export function thumbSign(h: HandView, head: Head, way: 1 | -1): number {
  const shape = way === 1 ? 'Thumb_Up' : 'Thumb_Down';
  // On an arm stretched toward the camera the fingers look half open. Then the detector's opinion counts, or depth.
  const inSpace = way === -1 && h.space ? all(...FINGERS.map((f) => h.space!.folded[f])) : -1;
  const closed = any(atLeast(fist(h), 0.45, 0.5), says(h, shape) ? atMost(openHand(h, 1), 0, 0.5) : -1, inSpace);
  // How far the thumb stands out of the fist tells more than its direction. In real photos it was
  // 0.48 palm lengths and more for thumbs up (a thumb on a microphone: up to 0.43) and 0.30 and more for
  // thumbs down (other fists: up to 0.06). Seen from the front a thumb down often looks slanted.
  const stands = way === 1
    ? all(
      atLeast(up(h.thumbDir), 0.68, 0.25), atLeast(thumbBeyond(h, 1), 0.47, 0.2) + agrees(h, shape),
      // A microphone keeps the index finger from closing: 0.64 and more, against 0.60 at most.
      h.space ? atMost(h.space.reach, 0.68, 0.12) : 1,
    )
    : any(
      all(atLeast(-up(h.thumbDir), 0.15, 0.2), atLeast(thumbBeyond(h, -1), 0.24, 0.15) + agrees(h, shape)),
      all(atLeast(-up(h.thumbDir), 0.75, 0.2), atLeast(thumbBeyond(h, -1), 0.1, 0.15)),
    );
  return all(
    closed, h.thumbOut + agrees(h, shape), stands,
    atMost(h.palm.y, head.at.chin.y + 2.7, 0.6), atMost(Math.abs(h.palm.x), 3.2, 0.5),
    // A thumb pointing down next to the head belongs to a flexed arm, unless it stands far out of the fist.
    way === 1 ? 1 : any(atLeast(h.palm.y, 0.2, 0.3), says(h, shape) ? atLeast(thumbBeyond(h, -1), 0.45, 0.2) : -1),
    still(h, 1.2),
  );
}

/** Enough for the second hand of a sign with two hands. */
export const thumbUpRoughly = (h: HandView): number => all(
  atLeast(up(h.thumbDir), 0.7, 0.3), atLeast(h.thumbOut, 0.2, 0.5), atLeast(thumbBeyond(h, 1), 0.2, 0.3), atMost(openHand(h, 1), 0.2, 0.5),
);

const othersFolded = ({ folded: f }: NonNullable<HandView['space']>): number => Math.min(f.middle, f.ring, f.pinky);

/**
 * A pistol that aims at the camera. Its barrel is foreshortened so much that it is hardly longer than the
 * folded fingers, but it is not folded, and the thumb stands up. In a thumbs up the index finger is folded too.
 * Only good enough when both hands do it.
 */
export function pistolRoughly(h: HandView): number {
  if (!h.space) return -1;
  return all(
    atMost(h.space.folded.index, 0.35, 0.3), atLeast(othersFolded(h.space), 0.6, 0.3), atMost(h.space.aim.z, 0.55, 0.2),
    atLeast(up(h.thumbDir), 0.65, 0.2), h.thumbOut,
  );
}

/** One stretched index finger, wherever it points. */
export function indexAlone(h: HandView): number {
  // In an OK sign the index finger bends toward the camera while the other three stand up.
  if (h.space) return all(atLeast(h.space.lead, 0.38, 0.25), atLeast(h.space.reach, 0.28, 0.2), atLeast(othersFolded(h.space), 0.2, 0.4));
  return all(h.out.index, folded(h, 'middle', 'ring', 'pinky'));
}

/** Two stretched fingers side by side, the other two folded: how many people make a pistol. */
export function barrelOfTwo(h: HandView): number {
  const shape = h.space ? atLeast(h.space.leadPair, 0.38, 0.25) : all(h.out.index, h.out.middle, folded(h, 'ring', 'pinky'));
  return all(shape, atMost(Math.abs(h.tipGap), 1.45, 0.4));
}

/** 1 = the index finger points at the camera, 0 = across the picture. */
export const atCamera = (h: HandView): number => (h.space ? -h.space.aim.z : 0);

/** A palm turned up and out to the side, as in a shrug. `sign`: 1 for the right side of the picture. */
export function palmOut(h: HandView, sign: number): number {
  const fingers = sub(h.p[12]!, h.p[0]!);
  const lean = (Math.atan2(fingers.x * sign, -fingers.y) * 180) / Math.PI;
  // Upturned palms are seen at a flat angle, so stretched fingers look half bent.
  const relaxed = all(-any(...Object.values(h.folded)), h.thumbOut);
  // Fingers point outward: 0 is straight up as in "stop", past 120 the hands just hang.
  return all(any(openHand(h, 3), relaxed), atLeast(lean, 22, 30), atMost(lean, 118, 30));
}

/** Sideways part of the direction in the picture. */
export const aside = (h: HandView): number => Math.abs(pointing(h, 'index').x);
