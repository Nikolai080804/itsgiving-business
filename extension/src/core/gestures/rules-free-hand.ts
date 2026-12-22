// Parts adapted from Overreact (MIT, Taradepan R and contributors)
/** One hand in the air, away from the face. Distances in face widths, y grows downward from the eyes. */
import { dist, dot } from '../geometry.ts';
import { all, any, atLeast, atMost, holds } from './fit.ts';
import { fist, folded, openHand, out, pointing, still, up, type HandView } from './hand.ts';
import type { Head } from './head.ts';
import type { Scene } from './measure.ts';
import { turnsOf, turns } from './motion.ts';
import { shruggingHands } from './rules-two-hands.ts';

const FACE = { x: 0, y: 0.2 };
const best = (s: Scene, rule: (h: HandView) => number): number => any(...s.hands.map(rule));
const awayFromFace = (h: HandView, limit: number): number => atLeast(dist(h.palmF, FACE), limit, 0.35);
/** The detector's own opinion. Too noisy to decide, good enough to tip a close call. */
const agrees = (h: HandView, shape: HandView['raw']['shape']): number => (h.raw.shape === shape && h.raw.shapeScore > 0.5 ? 0.1 : 0);

export function fingerGuns(s: Scene, head: Head): number {
  return best(s, (h) => {
    const aim = pointing(h, 'index');
    return all(
      h.out.index, folded(h, 'middle', 'ring', 'pinky'), atLeast(h.thumbOut, 0.4, 0.5),
      atLeast(Math.abs(aim.x), 0.85, 0.15), atLeast(up(h.thumbDir), 0.6, 0.4),
      awayFromFace(h, 0.85), atMost(h.palm.y, head.at.chin.y + 1.4, 0.5), still(h),
    );
  });
}

export function moneyRub(s: Scene, head: Head): number {
  return best(s, (h) => {
    const recent = h.track.since(1500);
    const path = recent.map((x) => x.rub);
    const farthest = Math.max(...path.map((p) => Math.hypot(p.x, p.y)));
    return all(
      atLeast(turnsOf(path, 0.1), 3, 1), atMost(farthest, 0.5, 0.3),
      atLeast(up(h.dir), 0.5, 0.4), atLeast(up(pointing(h, 'middle')), 0.3, 0.5),
      atMost(openHand(h, 3), 0.2, 0.5), atMost(fist(h), 0.7, 0.5),
      awayFromFace(h, 0.75), atMost(h.palm.y, head.at.chin.y + 1.2, 0.5), still(h, 0.7),
    );
  });
}

function thumb(s: Scene, head: Head, way: 1 | -1): number {
  return best(s, (h) => {
    // The index finger is often closed loosely, so its joints do not count.
    const others = [5, ...Array.from({ length: 12 }, (_, i) => 9 + i)].map((i) => h.p[i]!.y);
    const beyond = way === 1 ? Math.min(...others) - h.p[4]!.y : h.p[4]!.y - Math.max(...others);
    const bonus = agrees(h, way === 1 ? 'Thumb_Up' : 'Thumb_Down');
    return all(
      // Tightly closed: an index finger that points at the camera looks half folded.
      atLeast(fist(h), 0.6, 0.6) + bonus, h.thumbOut + bonus, atLeast(up(h.thumbDir) * way, 0.75, 0.25),
      // Beyond the knuckles by most of its length: 0.68 palm lengths and more in 14 real thumbs up.
      // A thumb resting on a mug is not. Thumbs down are made with a looser fist.
      (way === 1 ? atLeast(beyond / h.size, 0.45, 0.3) : atLeast(beyond / h.size, 0.1, 0.2)) + bonus,
      awayFromFace(h, 0.85), atMost(h.palm.y, head.at.chin.y + 2.7, 0.6), still(h),
      // A thumb pointing down next to the head belongs to a flexed arm.
      way === 1 ? 1 : atLeast(h.palm.y, 0.2, 0.3),
      // A thumb at the chin may belong to a hand that strokes it.
      any(atLeast(dist(h.f[4]!, head.at.chin), 0.4, 0.3), atLeast(fist(h), 0.95, 0.3)),
    );
  });
}
export const thumbUp = (s: Scene, head: Head): number => thumb(s, head, 1);
export const thumbDown = (s: Scene, head: Head): number => thumb(s, head, -1);

export function pointUp(s: Scene, head: Head): number {
  const signs = s.hands.map((h) => all(
    h.out.index, folded(h, 'middle', 'ring', 'pinky'),
    atLeast(up(pointing(h, 'index')), 0.88, 0.12), atMost(h.p[8]!.y, 0.1, 0.4),
    // Beside the head or above it. An L on the forehead is above it too, but with the thumb out.
    any(atLeast(Math.abs(h.palmF.x), 0.72, 0.3), all(atMost(h.palm.y, head.at.top.y - 0.4, 0.3), atMost(h.thumbOut, 0, 0.5))), still(h),
  ));
  return signs.filter((fit) => fit > 0).length > 1 ? -1 : any(...signs);
}

export function stopPalm(s: Scene, head: Head): number {
  // One hand of a shrug can look like a raised palm.
  const shrugging = holds(shruggingHands(s, head) < -0.1);
  return all(shrugging, best(s, (h) => all(
    openHand(h), atLeast(up(h.dir), 0.78, 0.22), atLeast(up(pointing(h, 'middle')), 0.6, 0.3), atLeast(h.breadth, 0.53, 0.15),
    // In front of the body it is unclear whose hand it is, so palm or back stays open.
    holds(h.shows === 'palm' || (h.shows === null && h.side === null)),
    // Raised: relaxed open hands of people who talk reach up to shoulder height.
    atMost(h.palm.y, head.at.chin.y + 0.5, 0.3), atLeast(h.palm.y, -1.1, 0.4),
    // Beside the face without touching it, or held out toward the camera.
    any(all(atLeast(Math.abs(h.palmF.x), 0.85, 0.3), atLeast(Math.min(dist(h.f[8]!, FACE), dist(h.f[12]!, FACE)), 0.68, 0.3)), atLeast(h.size, 0.95, 0.3)),
    still(h, 0.7),
  )));
}

export function fistPump(s: Scene, head: Head): number {
  return best(s, (h) => all(
    atLeast(fist(h), 0.4, 0.6), atMost(h.thumbOut, 0.3, 0.5), atLeast(up(h.dir), 0.55, 0.4),
    atLeast(Math.abs(h.palmF.x), 0.98, 0.3), atMost(Math.abs(h.palm.x), 2.6, 0.5), atMost(h.palm.y, head.at.mouth.y - 0.05, 0.4),
    still(h, 3),
  ));
}

export function chestThump(s: Scene, head: Head): number {
  return best(s, (h) => {
    const recent = h.track.since(1500);
    const at = recent.map((x) => ({ x: x.palm.x / head.w, y: x.palm.y / head.w }));
    const typical = recent.reduce((sum, x) => sum + x.size, 0) / recent.length;
    // A beat goes toward the camera and back: the fist grows and shrinks, or shifts a little.
    const beats = Math.max(turnsOf(at, 0.1), turns(recent.map((x) => x.size / typical), 0.1));
    return all(
      atLeast(beats, 3, 1), fist(h),
      atMost(Math.abs(h.palm.x), 0.75, 0.3), atLeast(h.palm.y, head.at.chin.y + 0.2, 0.3), atMost(h.palm.y, head.at.chin.y + 1.6, 0.4),
      // The forearm comes in from the side. A fist that beats time while talking stands upright.
      atLeast(Math.abs(h.dir.x), 0.6, 0.3), still(h, 3),
    );
  });
}

export function victory(s: Scene, head: Head): number {
  return best(s, (h) => {
    const angle = Math.acos(Math.min(1, dot(pointing(h, 'index'), pointing(h, 'middle')))) * (180 / Math.PI);
    return all(
      // Half bent fingers are a guess of the detector, not a sign.
      atLeast(out(h, 'index', 'middle'), 0.3, 0.5) + agrees(h, 'Victory'), folded(h, 'ring', 'pinky'),
      atLeast(angle, 8, 8), atLeast(h.tipGap, 1.5, 0.6), atLeast(up(pointing(h, 'middle')), 0.2, 0.4),
      awayFromFace(h, 0.75), atMost(h.palm.y, head.at.chin.y + 1.3, 0.5), still(h),
    );
  });
}
