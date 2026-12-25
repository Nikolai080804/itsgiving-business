// Parts adapted from Overreact (MIT, Taradepan R and contributors)
/** Signs of one hand. Distances in face widths, y grows downward from the eyes. */
import { clamp, depthInside, dist, dot } from '../geometry.ts';
import { all, any, atLeast, atMost, holds } from './fit.ts';
import { FINGERS, fist, folded, openHand, out, pointing, still, up, type HandView } from './hand.ts';
import type { Head } from './head.ts';
import type { Scene } from './measure.ts';
import { otherArmUp, shruggingHands } from './rules-two-hands.ts';
import { agrees, aside, atCamera, indexAlone, thumbBeyond, thumbSign } from './signs.ts';

const FACE = { x: 0, y: 0.2 };
const EYES = { x: 0, y: 0 };
const FOREHEAD = { x: 0, y: -0.18 };
const best = (s: Scene, rule: (h: HandView) => number): number => any(...s.hands.map(rule));
const awayFromFace = (h: HandView, limit: number): number => atLeast(dist(h.palmF, FACE), limit, 0.35);

/** The hand that fits best. If the other arm is up as well, the second hand gets a moment to make the same sign. */
function alone(s: Scene, head: Head, sign: string, rule: (h: HandView) => number): number {
  const fits = s.hands.map(rule);
  const fit = any(...fits);
  const hand = s.hands[fits.indexOf(fit)];
  // Asked once per picture, whatever the hands do. Otherwise the second hand would stop the clock of the first.
  const waited = s.dwell(`${sign}-alone`, fit > -0.15);
  return hand && otherArmUp(s, hand, head) ? all(fit, atLeast(waited, 500, 500)) : fit;
}

function thumb(s: Scene, head: Head, way: 1 | -1): number {
  return alone(s, head, way === 1 ? 'thumb-up' : 'thumb-down', (h) => all(
    thumbSign(h, head, way), awayFromFace(h, 0.55),
    // A thumb at the chin may belong to a hand that strokes it.
    any(atLeast(dist(h.f[4]!, head.at.chin), 0.35, 0.3), atLeast(fist(h), 0.95, 0.3)),
  ));
}
export const thumbUp = (s: Scene, head: Head): number => thumb(s, head, 1);
export const thumbDown = (s: Scene, head: Head): number => thumb(s, head, -1);

/** Halfway between up and aside, by a hand in front of the face and not at it: there it would be 0.7 long at most. */
const slanted = (h: HandView): number => all(
  atLeast(aside(h), 0.72, 0.2), atMost(up(pointing(h, 'index')), 0.69, 0.2), atLeast(up(pointing(h, 'index')), 0.4, 0.2),
  atLeast(h.size, 0.85, 0.1), atMost(h.f[8]!.y, 0.4, 0.2),
);

/** Leo in front of the TV: the index finger at the camera or to the side, the arm raised. */
export function point(s: Scene, head: Head): number {
  // A raised finger is a remark while somebody talks. Held up with a quiet mouth it points.
  const spoke = s.share('spoke-pointing', s.face?.talking ?? false, 1300);
  const slants = s.hands.map((h) => all(indexAlone(h), slanted(h), atMost(spoke, 0.1, 0.2)));
  const held = atLeast(s.dwell('slanted', any(...slants) >= 0), 400, 400);
  return alone(s, head, 'point', (h) => all(
    indexAlone(h),
    // A finger that goes up is a remark, one that goes down points at the desk.
    any(atLeast(atCamera(h), 0.5, 0.25), all(
      atLeast(aside(h), 0.8, 0.2), atMost(Math.abs(up(pointing(h, 'index'))), 0.55, 0.2),
      // One that ends in front of the own neck points at nothing. It holds a small microphone.
      atLeast(Math.abs(h.f[8]!.x), 0.6, 0.3),
    ), all(slants[s.hands.indexOf(h)]!, held)),
    atMost(h.palm.y, head.at.chin.y + 1.5, 0.4), awayFromFace(h, 0.75), still(h, 0.8),
    // A finger on the lips asks for silence. It goes up, not toward the camera.
    any(atLeast(dist(h.f[8]!, head.at.mouth), 0.5, 0.3), all(atLeast(dist(h.f[8]!, head.at.mouth), 0.32, 0.12), atLeast(atCamera(h), 0.5, 0.2))),
    // Two fingers are pistols, or they point at the person.
    ...s.hands.map((other) => (other === h ? 1 : -indexAlone(other))),
  ));
}

export function pointUp(s: Scene, head: Head): number {
  const signs = s.hands.map((h) => all(
    h.out.index, folded(h, 'middle', 'ring', 'pinky'),
    atLeast(up(pointing(h, 'index')), 0.88, 0.12), atMost(h.p[8]!.y, 0.1, 0.4),
    // Beside the head or above it. An L on the forehead is above it too, but with the thumb out.
    any(atLeast(Math.abs(h.palmF.x), 0.72, 0.3), all(atMost(h.palm.y, head.at.top.y - 0.4, 0.3), atMost(h.thumbOut, 0, 0.5))), still(h),
  ));
  return signs.filter((fit) => fit > 0).length > 1 ? -1 : any(...signs);
}

/** A fist on the breastbone, still or beating. The forearm comes in from the side. Lower down people just hold something. */
export function fistOnChest(s: Scene, head: Head): number {
  const closed = (h: HandView) => any(
    // Around a mug the fingers stay half open.
    atLeast(fist(h), 0.6, 0.4),
    // Seen from below, the index finger seems to stand off in space, though not in the picture.
    h.space ? all(atLeast(folded(h, 'index', 'middle', 'ring', 'pinky'), 0.9, 0.3), atLeast(FINGERS.reduce((sum, f) => sum + h.space!.folded[f], 0) / 4, 0.72, 0.2), atLeast(fist(h), 0.25, 0.3)) : -1,
  );
  // Cut off by the edge of the picture, the depth of the fingers is only a guess. In the picture they stay folded.
  const curled = (h: HandView) => all(
    atLeast(Math.max(...h.p.map((p) => p.y)), s.floor - 0.06, 0.1), atLeast(folded(h, 'index', 'middle', 'ring', 'pinky'), 0.9, 0.3), atMost(atCamera(h), -0.8, 0.2), still(h, 0.8),
  );
  const onChest = (h: HandView) => all(
    atMost(Math.abs(h.palm.x), 0.8, 0.3), atLeast(h.palm.y, head.at.chin.y + 0.62, 0.3), holds(h.shows !== 'palm'), atMost(h.palm.y, head.at.chin.y + 1.45, 0.4),
    // A fist that beats time while talking stands upright.
    atLeast(Math.abs(h.dir.x), 0.55, 0.3), atMost(up(h.thumbDir), 0.85, 0.2), still(h, 3),
  );
  const clear = best(s, (h) => all(closed(h), onChest(h)));
  // The model changes its mind about the fingers of a fist that rests. Seen clearly a third of the time, it is one.
  const often = atLeast(s.share('fist', clear >= 0, 900), 0.34, 0.15);
  const curl = any(clear, best(s, (h) => all(curled(h), onChest(h))));
  const rests = atLeast(s.share('curled', curl >= 0, 900), 0.5, 0.2);
  const spoke = s.share('spoke-chest', s.face?.talking ?? false, 1300);
  const cutOff = all(rests, atMost(spoke, 0.1, 0.2), curl);
  return any(clear, cutOff, all(often, best(s, (h) => all(onChest(h), still(h, 0.4), atLeast(folded(h, 'middle', 'ring', 'pinky'), 0.4, 0.3)))));
}

/** Fingers and thumb around a glass or a mug. */
function grip(h: HandView): number {
  // Without depth: neither stretched nor closed.
  if (!h.space) return all(atMost(openHand(h, 2), 0.35, 0.5), atMost(fist(h), 0.6, 0.5));
  // In the picture a hand around a glass often looks open. In space all tips stand in front of the palm: the
  // fingers by 0.45 palm lengths and more in 10 of 11 real hands, by 0.4 at most in open ones.
  const { cup, folded: f } = h.space;
  return all(atLeast(cup.fingers, 0.42, 0.1), atLeast(cup.thumb, 0.22, 0.12), atMost(Math.min(...Object.values(f)), 0.7, 0.3));
}

/** Leo with the glass: something is held up next to the face, and the face laughs. */
export function cheers(s: Scene, head: Head): number {
  const { face } = s;
  if (!face) return -1;
  // Laughing opens the mouth, again and again. People who smile and touch their headset keep it nearly closed.
  const laughs = all(atLeast(face.jaw, 0.18, 0.1), any(
    atLeast(face.smile, 0.35, 0.2),
    // The way Leo does it: eyes narrow, hardly a smile.
    atLeast(face.squint, 0.5, 0.15),
  ));
  // Both hands at the head put on headphones. Two on the same side are one hand, found twice because of the glass in it.
  const free = (h: HandView) => all(
    ...s.hands.map((other) => (other === h || other.palm.x * h.palm.x > 0 ? 1 : atLeast(dist(other.palmF, FACE), 1.5, 0.3))),
  );
  const around = (h: HandView, farthest: number) => all(
    free(h),
    grip(h), atMost(indexAlone(h), 0, 0.4), atMost(thumbBeyond(h, 1), 0.3, 0.3), atLeast(up(h.dir), 0.2, 0.4),
    atMost(h.palm.y, head.at.chin.y + 0.75, 0.4), atLeast(h.palm.y, -0.6, 0.4), atLeast(Math.abs(h.palm.x), 0.6, 0.3), atMost(Math.abs(h.palm.x), farthest, 0.5),
    // At the mouth it is only a drink, at the temple somebody adjusts their glasses. A bottle that points at the mouth is held lower.
    atLeast(dist(h.palmF, head.at.mouth), 0.62, 0.3),
    any(atLeast(Math.min(...[4, 8, 12].map((i) => dist(h.f[i]!, FACE))), 0.54, 0.15), all(atLeast(h.palm.y, 0.55, 0.15), atLeast(dist(h.palmF, head.at.mouth), 0.92, 0.15))),
    still(h, 1.2),
  );
  const holding = best(s, (h) => around(h, 2.2));
  // Seen from below, a laugh shows the teeth while the jaw seems shut. That is also how people smile who touch their
  // headset, so then the glass has to be well away from the head, and both have to stay.
  const grins = all(atLeast(face.smile, 0.65, 0.15), atLeast(face.teeth, 0.5, 0.15));
  const held = best(s, (h) => all(around(h, 2.75), atLeast(Math.abs(h.palm.x), 1.3, 0.3)));
  const toast = all(
    atLeast(s.share('grinning', grins >= 0, 1000), 0.6, 0.2), atLeast(s.share('held-out', held >= 0, 1000), 0.5, 0.2),
    atLeast(Math.max(grins, held), -0.5, 0.5),
  );
  // The glass hides the hand and the laugh comes in bursts, so both only have to be there part of the time.
  const laughing = s.share('laughing', laughs >= 0, 1000);
  // Whoever plays Leo tears the mouth open and forgets to smile. Speech opens it that wide only for a syllable.
  const roaring = s.share('roaring', face.jaw >= 0.28, 1000);
  return any(toast, all(
    any(atLeast(laughing, 0.3, 0.2), atLeast(roaring, 0.45, 0.2)), atLeast(s.share('glass', holding >= 0, 1000), 0.24, 0.2),
    atLeast(Math.max(laughs, holding), -0.5, 0.5),
  ));
}

/** A hand as big as one touching the face. Bigger means it is held out toward the camera. */
export function facepalm(s: Scene, head: Head): number {
  return all(holds(head.source !== 'body'), best(s, (h) => all(
    openHand(h, 3), atMost(h.size, 1.05, 0.3), still(h), holds(h.shows !== 'palm'),
    atLeast(Math.max(depthInside(EYES, h.f), depthInside(FOREHEAD, h.f)), 0.05, 0.15),
    atMost(dist(h.palmF, { x: 0, y: 0.05 }), 0.7, 0.4),
  )));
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

export function victory(s: Scene, head: Head): number {
  return best(s, (h) => {
    const angle = Math.acos(clamp(dot(pointing(h, 'index'), pointing(h, 'middle')), -1, 1)) * (180 / Math.PI);
    return all(
      // Half bent fingers are a guess of the detector, not a sign.
      atLeast(out(h, 'index', 'middle'), 0.3, 0.5) + agrees(h, 'Victory'), folded(h, 'ring', 'pinky'),
      atLeast(angle, 8, 8), atLeast(h.tipGap, 1.5, 0.6), atLeast(up(pointing(h, 'middle')), 0.2, 0.4),
      awayFromFace(h, 0.75), atMost(h.palm.y, head.at.chin.y + 1.3, 0.5), still(h),
    );
  });
}
