// Parts adapted from Overreact (MIT, Taradepan R and contributors)
/** Signs that take both hands or both arms. Distances in face widths, y grows downward from the eyes. */
import { depthInside, dist, distToSegment, sub } from '../geometry.ts';
import type { Pt } from '../types.ts';
import type { BodyView } from './body.ts';
import { all, any, atLeast, atMost, holds } from './fit.ts';
import { openHand, out, pointing, still, up, type HandView } from './hand.ts';
import type { Head } from './head.ts';
import type { Scene } from './measure.ts';

const NO = -1;
const pairOf = (s: Scene): [HandView, HandView] | null => (s.hands.length >= 2 ? [s.hands[0]!, s.hands[1]!] : null);
const both = (pair: [HandView, HandView], check: (h: HandView) => number): number => all(check(pair[0]), check(pair[1]));
const close = (a: Pt, b: Pt, limit: number): number => atMost(dist(a, b), limit, limit);
/** Ordered as in the picture. */
const leftToRight = ([a, b]: [HandView, HandView]): [HandView, HandView] => (a.palm.x <= b.palm.x ? [a, b] : [b, a]);

export function timeOut(s: Scene, head: Head): number {
  const pair = pairOf(s);
  if (!pair) return NO;
  const tee = (roof: HandView, post: HandView) => all(
    atLeast(Math.abs(roof.dir.x), 0.8, 0.3),
    atLeast(up(post.dir), 0.75, 0.3), atLeast(up(pointing(post, 'middle')), 0.6, 0.4),
    roof.out.middle, out(post, 'index', 'middle'),
    atMost(distToSegment(post.p[12]!, roof.p[0]!, roof.p[12]!), 0.35, 0.35),
    atLeast(post.palm.y - roof.palm.y, 0.25, 0.3), atMost(post.palm.y, head.at.chin.y + 2, 0.5),
  );
  return all(any(tee(pair[0], pair[1]), tee(pair[1], pair[0])), both(pair, still));
}

export function rhombus(s: Scene, head: Head): number {
  const pair = pairOf(s);
  if (!pair) return NO;
  const [a, b] = pair;
  const tips = (a.p[8]!.y + b.p[8]!.y) / 2;
  const thumbs = (a.p[4]!.y + b.p[4]!.y) / 2;
  return all(
    close(a.p[8]!, b.p[8]!, 0.32), close(a.p[4]!, b.p[4]!, 0.36),
    atLeast(tips - thumbs, 0.12, 0.3),
    atLeast(Math.abs(a.p[0]!.x - b.p[0]!.x), 0.6, 0.5),
    both(pair, (h) => all(h.out.index, atLeast(h.palm.y - head.at.chin.y, 0.1, 0.4), still(h))),
  );
}

export function heart(s: Scene, head: Head): number {
  const pair = pairOf(s);
  if (!pair) return NO;
  const [a, b] = pair;
  // The index fingers arch over: their middle joints are higher than their tips. In a steeple the tips are the top.
  const arch = (h: HandView) => atLeast(h.p[8]!.y - Math.min(h.p[6]!.y, h.p[7]!.y), 0.02, 0.1);
  const tips = (a.p[8]!.y + b.p[8]!.y) / 2;
  const thumbs = (a.p[4]!.y + b.p[4]!.y) / 2;
  return all(
    close(a.p[8]!, b.p[8]!, 0.36 * a.size / 0.7), close(a.p[4]!, b.p[4]!, 0.4 * a.size / 0.7),
    atLeast(thumbs - tips, 0.2, 0.3),
    atLeast(dist(a.palm, b.palm), 0.55, 0.4),
    both(pair, (h) => all(arch(h), atMost(h.palm.y, head.at.chin.y + 1.3, 0.6), still(h))),
  );
}

function crossedForearms(body: BodyView): number {
  const [elbowL, elbowR] = body.elbows;
  const [wristL, wristR] = body.wrists;
  const apart = dist(wristL, wristR);
  return all(
    atLeast(body.wristsSeen, 0.5, 0.5), atLeast(body.elbowsSeen, 0.3, 0.5),
    // Elbows on their own side, wrists on the other one: the forearms form an X.
    atLeast(elbowL.x - elbowR.x, 0.8, 0.6),
    atLeast(wristR.x - wristL.x, 0.22, 0.3),
    atMost(apart, 1.4, 0.8),
    // Folded arms cross as well, but lie level.
    atLeast(Math.min(elbowL.y - wristL.y, elbowR.y - wristR.y), 0.55, 0.5),
  );
}

export function crossedArms(s: Scene): number {
  if (!s.body) return NO;
  const raised = s.hands.length ? all(...s.hands.map((h) => all(atLeast(up(h.dir), 0.2, 0.5), still(h)))) : 1;
  return all(crossedForearms(s.body), raised);
}

export function prayer(s: Scene, head: Head): number {
  const place = (at: Pt) => all(atMost(Math.abs(at.x), 0.8, 0.5), atLeast(at.y, head.at.mouth.y - 0.1, 0.3), atMost(at.y, head.at.chin.y + 1.5, 0.6));
  const flat = (h: HandView) => all(out(h, 'index', 'middle', 'ring'), atLeast(up(h.dir), 0.75, 0.3), still(h));
  const pair = pairOf(s);
  if (pair) {
    const [a, b] = pair;
    return all(both(pair, flat), close(a.palm, b.palm, 0.42), close(a.p[0]!, b.p[0]!, 0.5), close(a.p[12]!, b.p[12]!, 0.36), place(a.palm));
  }
  // Pressed palms often come back as one hand seen from the edge. Then the wrists of the body model must meet.
  const [hand] = s.hands;
  if (!hand || !s.body) return NO;
  return all(flat(hand), place(hand.palm), atMost(hand.breadth, 0.35, 0.3), atLeast(s.body.wristsSeen, 0.6, 0.4), close(...s.body.wrists, 0.4));
}

function armsUp(body: BodyView, head: Head): number {
  const wide = (wrist: Pt, elbow: Pt, sign: number) => all(
    atLeast(wrist.x * sign, 1.05, 0.5), atMost(wrist.y, head.at.chin.y + 0.05, 0.4), atLeast(wrist.y, -1.7, 0.5),
    // Forearms upright or leaning out. Leaning in, the hands are on the head.
    atLeast(elbow.y - wrist.y, 0.4, 0.5), atMost((elbow.x - wrist.x) * sign, 0.7, 0.4),
  );
  return all(
    atLeast(body.wristsSeen, 0.5, 0.5), atLeast(body.elbowsSeen, 0.5, 0.5),
    wide(body.wrists[0], body.elbows[0], 1), wide(body.wrists[1], body.elbows[1], -1),
  );
}

export function handsUp(s: Scene, head: Head): number {
  const pair = pairOf(s);
  if (!pair) {
    // Hands at the edge of the picture are often missed, the arms are not. Then the arms must be patient.
    const arms = s.body && s.hands.every((h) => openHand(h, 3) >= 0) ? armsUp(s.body, head) : NO;
    return all(arms, atLeast(s.dwell('arms-up', arms > -0.2), 500, 500));
  }
  const [left, right] = leftToRight(pair);
  const raised = (h: HandView, sign: number) => all(
    openHand(h), atLeast(up(h.dir), 0.6, 0.4), still(h),
    atLeast(h.palmF.x * sign, 0.85, 0.4),
    atMost(h.palm.y, head.at.chin.y - 0.1, 0.5), atLeast(h.palm.y, -1.7, 0.5),
    holds(h.shows !== 'back'),
  );
  return all(raised(left, -1), raised(right, 1), atMost(Math.abs(left.palm.y - right.palm.y), 0.8, 0.6));
}

/** Palm on the crown or at the upper sides, not beside the head and not on the face. */
const onHead = (h: HandView, head: Head, lowest = 0): number => all(
  atMost(h.palmF.y, lowest, 0.4), atLeast(h.palmF.y, head.at.top.y - 0.8, 0.4),
  atMost(Math.abs(h.palmF.x), 1.2, 0.4), atMost(Math.min(...h.f.map((p) => Math.abs(p.x))), 0.7, 0.3), still(h),
);

/** One hand is seen on the head. Then the other wrist may be lower: with the palms at the temples it is next to the ear. */
function otherHandToo(body: BodyView, seen: HandView, head: Head): number {
  const other = seen.palm.x > 0 ? 1 : 0;
  const [wrist, elbow] = [body.wrists[other]!, body.elbows[other]!];
  return all(
    onHead(seen, head, 0.12),
    atMost(wrist.y, 0.36, 0.3), atMost(Math.abs(wrist.x), 1.35, 0.4), atLeast(elbow.y - wrist.y, 0.4, 0.4),
  );
}

export function handsOnHead(s: Scene, head: Head): number {
  const pair = pairOf(s);
  if (pair) {
    const [left, right] = leftToRight(pair);
    // Both hands flat over the eyes is a facepalm with two hands.
    const eyesFree = atMost(Math.max(depthInside({ x: 0, y: 0 }, left.f), depthInside({ x: 0, y: 0 }, right.f)), 0.1, 0.2);
    return all(onHead(left, head), onHead(right, head), atLeast(right.palmF.x - left.palmF.x, 0.3, 0.4), eyesFree);
  }
  // Hands in the hair are easily missed. The wrists of the body model then have to be up there.
  if (!s.body) return NO;
  const { wrists, elbows } = s.body;
  const arm = (w: Pt, elbow: Pt, sign: number) => all(
    atMost(w.y, -0.1, 0.3), atLeast(w.y, head.at.top.y - 0.6, 0.4), atMost(Math.abs(w.x), 1.25, 0.4), atLeast((elbow.x - w.x) * sign, 0.5, 0.4),
  );
  const armsSeen = all(
    atLeast(s.body.wristsSeen, 0.5, 0.5), atLeast(s.body.elbowsSeen, 0.5, 0.5),
    // Stretching puts the elbows next to the ears.
    atLeast((elbows[0].y + elbows[1].y) / 2, 0.05, 0.4),
  );
  const [seen] = s.hands;
  const wristsUp = all(arm(wrists[0], elbows[0], 1), arm(wrists[1], elbows[1], -1), seen ? onHead(seen, head) : 1);
  return all(armsSeen, any(wristsUp, seen ? otherHandToo(s.body, seen, head) : NO));
}

export function handsBehindHead(s: Scene, head: Head): number {
  const { body } = s;
  if (!body) return NO;
  const arm = (elbow: Pt, wrist: Pt, sign: number) => all(
    atLeast(body.shoulderY - elbow.y, 0.05, 0.5), atLeast(elbow.x * sign, 1.15, 0.5),
    atMost(Math.abs(wrist.x), 1, 0.4), atMost(wrist.y, head.at.chin.y - 0.05, 0.4), atLeast(wrist.y, -0.75, 0.4),
  );
  // Whatever is seen of the hands peeks out beside the head.
  const hidden = s.hands.map((h) => all(atMost(Math.abs(h.palmF.x), 1, 0.4), atLeast(Math.abs(h.palmF.x), 0.35, 0.3), still(h)));
  return all(
    atLeast(body.elbowsSeen, 0.5, 0.5),
    arm(body.elbows[0], body.wrists[0], 1), arm(body.elbows[1], body.wrists[1], -1), ...hidden,
  );
}

/** The hands of a shrug, whatever the shoulders do. */
export function shruggingHands(s: Scene, head: Head): number {
  const pair = pairOf(s);
  if (!pair) return NO;
  const [left, right] = leftToRight(pair);
  const palmOut = (h: HandView, sign: number) => {
    const fingers = sub(h.p[12]!, h.p[0]!);
    const lean = (Math.atan2(fingers.x * sign, -fingers.y) * 180) / Math.PI;
    // Upturned palms are seen at a flat angle, so stretched fingers look half bent.
    const relaxed = all(-any(...Object.values(h.folded)), h.thumbOut);
    return all(
      any(openHand(h, 3), relaxed), still(h, 0.6), holds(h.shows !== 'back'),
      // Fingers point outward: 0 is straight up as in "stop", past 120 the hands just hang.
      atLeast(lean, 22, 30), atMost(lean, 118, 30),
      atLeast(h.palm.x * sign, 0.75, 0.5), atLeast(h.palm.y, head.at.chin.y - 0.2, 0.4), atMost(h.palm.y, 2.4, 0.5),
    );
  };
  return all(palmOut(left, -1), palmOut(right, 1), atLeast(right.palm.x - left.palm.x, 1.9, 0.8), atMost(Math.abs(left.palm.y - right.palm.y), 0.7, 0.5));
}

export function shrug(s: Scene, head: Head): number {
  const pose = shruggingHands(s, head);
  // Open hands are common in speech. Without raised shoulders the pose has to last longer.
  const shoulders = s.body?.raised ?? 0;
  return all(pose, any(atLeast(shoulders, 0.08, 0.1), atLeast(s.dwell('shrug', pose > -0.15), 700, 700)));
}
