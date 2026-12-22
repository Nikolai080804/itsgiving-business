// Parts adapted from Overreact (MIT, Taradepan R and contributors)
/** One hand touching the head. Places on the face ruler: face widths from the point between the eyes. */
import { depthInside, dist, distToSegment } from '../geometry.ts';
import type { Pt } from '../types.ts';
import { all, any, atLeast, atMost, holds } from './fit.ts';
import { fist, folded, openHand, pointing, restful, still, up, type HandView } from './hand.ts';
import type { Head } from './head.ts';
import type { Scene } from './measure.ts';

const EYES = { x: 0, y: 0 };
const FOREHEAD = { x: 0, y: -0.18 };

/** A hand as big as one touching the face. Bigger means it is held out toward the camera. */
const atFaceSize = (h: HandView): number => atMost(h.size, 1.05, 0.3);
const best = (hands: HandView[], rule: (h: HandView) => number): number => any(...hands.map(rule));
/** The face model often blinks out for a moment when a hand comes near. */
const stillKnown = (head: Head): number => holds(head.source === 'live' || (head.source === 'recent' && head.ageMs <= 300));
const known = (head: Head): number => holds(head.source !== 'body');

export function coverMouth(s: Scene, head: Head): number {
  const { mouth, mouthLeft, mouthRight } = head.at;
  const one = (h: HandView) => all(
    openHand(h, 3), atFaceSize(h), still(h), holds(h.shows !== 'palm'),
    atLeast(depthInside(mouth, h.f), 0.04, 0.12),
    atLeast(Math.min(depthInside(mouthLeft, h.f), depthInside(mouthRight, h.f)), -0.04, 0.15),
    atMost(depthInside(EYES, h.f), 0, 0.12),
  );
  const [a, b] = s.hands;
  const two = a && b
    ? all(
      ...[a, b].map((h) => all(openHand(h, 3), atMost(dist(h.palmF, mouth), 0.55, 0.4), atMost(depthInside(EYES, h.f), 0.02, 0.12), still(h))),
      atLeast(Math.max(depthInside(mouth, a.f), depthInside(mouth, b.f)), 0, 0.15),
    )
    : -1;
  return all(known(head), any(best(s.hands, one), two));
}

export function facepalm(s: Scene, head: Head): number {
  return all(known(head), best(s.hands, (h) => all(
    openHand(h, 3), atFaceSize(h), still(h), holds(h.shows !== 'palm'),
    atLeast(Math.max(depthInside(EYES, h.f), depthInside(FOREHEAD, h.f)), 0.05, 0.15),
    atMost(dist(h.palmF, { x: 0, y: 0.05 }), 0.7, 0.4),
  )));
}

export function phone(s: Scene, head: Head): number {
  const beside = (h: HandView, near: number, low: number) => all(
    atLeast(Math.abs(h.palmF.x), near, 0.25), atMost(Math.abs(h.palmF.x), 1.1, 0.3),
    atLeast(h.palmF.y, -0.2, 0.3), atMost(h.palmF.y, low, 0.3), still(h),
  );
  const shaka = (h: HandView) => all(beside(h, 0.45, 0.75), h.thumbOut, h.out.pinky, folded(h, 'index', 'middle', 'ring'));
  // A fist at the ear only counts high up, upright and without leaning on it: people rest their cheek on a fist.
  const fistAtEar = (h: HandView) => {
    const lean = head.roll * Math.sign(h.palmF.x) * (180 / Math.PI);
    return all(
      beside(h, 0.55, 0.28), atMost(Math.abs(h.palmF.x), 0.95, 0.3), fist(h), atLeast(up(h.dir), 0.6, 0.4), atMost(lean, 7, 6), atMost(h.size, 1, 0.3),
    );
  };
  const held = all(alone(s), best(s.hands, fistAtEar));
  return all(stillKnown(head), any(best(s.hands, shaka), all(held, atLeast(s.dwell('phone', held > -0.15), 600, 600))));
}

/** Two hands at the ears or temples adjust a headset or glasses. The hand model may miss one of them, then the wrists tell. */
function alone({ hands, body }: Scene): number {
  const near = (at: Pt, low: number) => Math.abs(at.x) < 1.35 && at.y < low;
  const wrists = body && body.wristsSeen > 0.5 ? body.wrists : [];
  return holds(hands.filter((h) => near(h.palmF, 0.6)).length < 2 && wrists.filter((w) => near(w, 0.75)).length < 2);
}

export function templeTap(s: Scene, head: Head): number {
  const fingers = s.hands.filter((h) => Math.abs(h.f[8]!.x) < 0.9 && Math.abs(h.f[8]!.y) < 0.5).length;
  return all(stillKnown(head), alone(s), holds(fingers < 2), best(s.hands, (h) => {
    const tip = h.f[8]!;
    const side = Math.sign(tip.x) || 1;
    const temple = head.at.temples[side < 0 ? 0 : 1];
    // People tap anywhere between the temple and the side of the forehead.
    const forehead = { x: temple.x * 0.84, y: temple.y - 0.28 };
    // The finger comes in from outside. A thinker's finger lies along the cheek with the palm under the jaw.
    return all(
      h.out.index, folded(h, 'middle', 'ring', 'pinky'), restful(h),
      atMost(distToSegment(tip, temple, forehead), 0.27, 0.25), atMost(tip.y, 0.14, 0.2),
      atLeast(h.palmF.x * side, 0.62, 0.25), atLeast(-pointing(h, 'index').x * side, 0.22, 0.25),
    );
  }));
}

export function chinStroke(s: Scene, head: Head): number {
  const { chin, mouth } = head.at;
  return all(stillKnown(head), best(s.hands, (h) => {
    const [thumb, index] = [h.f[4]!, h.f[8]!];
    const bend = dist(h.p[0]!, h.p[8]!) / (dist(h.p[0]!, h.p[6]!) || 1e-6);
    return all(
      // Any wider, and people who laugh with a hand at the chin are taken for thinkers.
      atMost(dist(thumb, chin), 0.32, 0.3), atMost(dist(index, chin), 0.32, 0.3),
      atLeast(dist(thumb, index), 0.13, 0.15), atLeast(dist(index, mouth), 0.2, 0.2),
      // A fist under the chin has its index finger rolled in.
      atLeast(bend, 0.92, 0.15),
      atLeast(h.palmF.y, chin.y - 0.02, 0.3), atMost(openHand(h, 3), -0.1, 0.5), still(h, 0.6), atFaceSize(h),
    );
  }));
}

export function shush(s: Scene, head: Head): number {
  const { mouth, nose } = head.at;
  return all(stillKnown(head), best(s.hands, (h) => {
    const tip = h.f[8]!;
    const knuckle = h.f[5]!;
    const upright = (knuckle.y - tip.y) / (dist(knuckle, tip) || 1e-6);
    return all(
      h.out.index, folded(h, 'middle', 'ring', 'pinky'), restful(h),
      atLeast(upright, 0.86, 0.14), atMost(distToSegment(mouth, h.f[6]!, tip), 0.17, 0.17),
      // In real photos the tip ends anywhere from the lower lip to the nose.
      atMost(tip.y, mouth.y + 0.12, 0.15), atLeast(tip.y, nose.y - 0.12, 0.2), atLeast(h.palmF.y, mouth.y + 0.15, 0.3),
    );
  }));
}

export function nosePinch(s: Scene, head: Head): number {
  const { nose } = head.at;
  const wings = { x: nose.x, y: nose.y + 0.02 };
  return all(stillKnown(head), best(s.hands, (h) => {
    const [thumb, index] = [h.f[4]!, h.f[8]!];
    return all(
      atMost(dist(thumb, wings), 0.2, 0.2), atMost(dist(index, wings), 0.2, 0.2),
      atMost(dist(thumb, index), 0.3, 0.2), atMost(Math.abs(thumb.y - index.y), 0.15, 0.15),
      // One tip on each side of the nose.
      atMost((thumb.x - wings.x) * (index.x - wings.x), 0.0005, 0.005),
      atMost(openHand(h, 4), 0, 0.5), restful(h),
    );
  }));
}
