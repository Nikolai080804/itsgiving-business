// Parts adapted from Overreact (MIT, Taradepan R and contributors)
/** Signs that take both hands or both arms. Distances in face widths, y grows downward from the eyes. */
import { depthInside, dist, distToSegment } from '../geometry.ts';
import type { Pt } from '../types.ts';
import type { BodyView } from './body.ts';
import { all, any, atLeast, atMost, holds } from './fit.ts';
import { openHand, out, pointing, still, up, type HandView } from './hand.ts';
import type { Head } from './head.ts';
import type { Scene } from './measure.ts';
import { atCamera, barrelOfTwo, indexAlone, palmOut, pistolRoughly, thumbSign, thumbUpRoughly } from './signs.ts';

const NO = -1;
const FINGERTIPS = [4, 8, 12, 16, 20];
const pairOf = (s: Scene): [HandView, HandView] | null => (s.hands.length >= 2 ? [s.hands[0]!, s.hands[1]!] : null);
const both = (pair: [HandView, HandView], check: (h: HandView) => number): number => all(check(pair[0]), check(pair[1]));
const close = (a: Pt, b: Pt, limit: number): number => atMost(dist(a, b), limit, limit);
/** Ordered as in the picture. */
const leftToRight = ([a, b]: [HandView, HandView]): [HandView, HandView] => (a.palm.x <= b.palm.x ? [a, b] : [b, a]);

export function timeOut(s: Scene, head: Head): number {
  const pair = pairOf(s);
  if (!pair) return teeOfArms(s, head);
  const tee = (roof: HandView, post: HandView) => all(
    atLeast(Math.abs(roof.dir.x), 0.8, 0.3),
    atLeast(up(post.dir), 0.75, 0.3), atLeast(up(pointing(post, 'middle')), 0.6, 0.4),
    roof.out.middle, out(post, 'index', 'middle'),
    atMost(distToSegment(post.p[12]!, roof.p[0]!, roof.p[12]!), 0.35, 0.35),
    atLeast(post.palm.y - roof.palm.y, 0.25, 0.3), atMost(post.palm.y, head.at.chin.y + 2, 0.5),
  );
  return all(any(tee(pair[0], pair[1]), tee(pair[1], pair[0])), both(pair, still));
}

/**
 * Seen exactly from its edge, the upper hand is not found, and often the lower one neither. The arms still make
 * the T: one forearm stands upright beside the head, the other one comes in from its own side and ends above it.
 */
function teeOfArms(s: Scene, head: Head): number {
  const { body } = s;
  if (!body) return NO;
  const tee = (roof: 0 | 1) => {
    const post = roof === 0 ? 1 : 0;
    const side = roof === 0 ? 1 : -1;
    const [elbow, wrist, tip] = [body.elbows[post], body.wrists[post], body.tips[post]];
    const [roofElbow, roofWrist, roofTip] = [body.elbows[roof], body.wrists[roof], body.tips[roof]];
    return all(
      atLeast(elbow.y - wrist.y, 0.85, 0.3), atMost(Math.abs(elbow.x - wrist.x), 0.6, 0.3), atLeast(wrist.y - tip.y, 0.2, 0.15),
      atLeast(-side * wrist.x, 0.7, 0.3), atMost(wrist.y, head.at.chin.y, 0.3),
      // The upper hand lies level and reaches toward the other one, just above its fingertips.
      atLeast((roofElbow.x - roofWrist.x) * side, 0.75, 0.3), atLeast((roofWrist.x - roofTip.x) * side, 0.17, 0.12),
      atMost(Math.abs(roofWrist.y - roofTip.y), 0.3, 0.15), atLeast(roofElbow.y - roofTip.y, 0.2, 0.3),
      atLeast(tip.y - roofTip.y, 0.08, 0.15), atMost(tip.y - roofTip.y, 0.75, 0.3), atMost(Math.abs(tip.x - roofTip.x), 2.1, 0.25),
      // If one hand is seen, it is the upright one.
      ...s.hands.map((h) => all(atLeast(up(h.dir), 0.85, 0.2), openHand(h, 3), atLeast(-side * h.palm.x, 0.6, 0.3), still(h))),
    );
  };
  // Or it is the level one, reaching past the head to the other side. Then the other arm stands below its fingers.
  const [level] = s.hands;
  const roofSeen = (roof: 0 | 1) => {
    if (!level) return NO;
    const post = roof === 0 ? 1 : 0;
    const side = roof === 0 ? 1 : -1;
    const [elbow, wrist, tip] = [body.elbows[post], body.wrists[post], body.tips[post]];
    const [from, to] = [level.p[0]!, level.p[12]!];
    return all(
      atLeast(level.dir.x * -side, 0.85, 0.15), openHand(level, 3), atMost(level.breadth, 0.3, 0.2), still(level),
      atLeast(level.palm.x * -side, 0.6, 0.3), atLeast((body.elbows[roof].x - level.palm.x) * side, 1.6, 0.5), atLeast(body.elbowsSeen, 0.6, 0.3),
      atLeast(elbow.y - wrist.y, 0.4, 0.4), atLeast(-side * wrist.x, 0.7, 0.3), atMost(wrist.y, head.at.chin.y, 0.3),
      atLeast(wrist.y - (from.y + to.y) / 2, 0.15, 0.2), atMost(distToSegment(tip, from, to), 0.5, 0.25),
    );
  };
  const byArms = all(atLeast(body.elbowsSeen, 0.6, 0.3), atLeast(body.wristsSeen, 0.6, 0.3), any(tee(0), tee(1)));
  const fit = any(byArms, roofSeen(0), roofSeen(1));
  // The wrists of the body model jump, so half of the looks have to fit. Arms on their way to the hair fit for less.
  return atLeast(s.share('tee', fit >= 0, 900), 0.5, 0.4);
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

/** Palm on the crown or at the upper sides, not beside the head and not on the face. */
const onHead = (h: HandView, head: Head, lowest = 0, calm = 0.9): number => all(
  // Half a heart in front of the face is up there too, but its fingers cover the nose.
  -any(...FINGERTIPS.map((i) => all(atLeast(h.f[i]!.y, 0.2, 0.15), atMost(Math.abs(h.f[i]!.x), 0.42, 0.15)))),
  atMost(h.palmF.y, lowest, 0.4), atLeast(h.palmF.y, head.at.top.y - 0.8, 0.4),
  atMost(Math.abs(h.palmF.x), 1.2, 0.4), atMost(Math.min(...h.f.map((p) => Math.abs(p.x))), 0.7, 0.3), still(h, calm),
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

function bothInHair(pair: [HandView, HandView], head: Head): number {
  const [left, right] = leftToRight(pair);
  // Both hands flat over the eyes is a facepalm with two hands.
  const eyesFree = atMost(Math.max(depthInside({ x: 0, y: 0 }, left.f), depthInside({ x: 0, y: 0 }, right.f)), 0.1, 0.2);
  // On the head the palms were 1.1 to 2.2 face widths apart, thrown up beside it 2.6 and more.
  const apart = right.palmF.x - left.palmF.x;
  // Two hands on the hair are no accident, so they may still be settling.
  return all(onHead(left, head, 0, 1.6), onHead(right, head, 0, 1.6), atLeast(apart, 0.3, 0.4), atMost(apart, 2.3, 0.3), eyesFree);
}

/** The hands touch the head. Hands in the air beside or above it are arms thrown up. */
export function handsOnHead(s: Scene, head: Head): number {
  const pair = pairOf(s);
  const inHair = pair ? bothInHair(pair, head) : NO;
  const both = s.share('in-hair', inHair >= 0, 4000);
  if (pair) return inHair;
  // Hands in the hair are easily missed. The wrists of the body model then have to be up there.
  if (!s.body) return NO;
  const { wrists, elbows } = s.body;
  const arm = (w: Pt, elbow: Pt, sign: number) => all(
    atMost(w.y, -0.1, 0.3), atLeast(w.y, head.at.top.y - 0.6, 0.4), atMost(Math.abs(w.x), 1.45, 0.4), atLeast((elbow.x - w.x) * sign, 0.5, 0.4),
  );
  const [seen] = s.hands;
  const armsSeen = all(
    // The wrist of a hand that is seen may be hidden in the hair.
    atLeast(s.body.wristsSeen, seen ? 0.36 : 0.5, seen ? 0.2 : 0.5), atLeast(s.body.elbowsSeen, 0.5, 0.5),
    // Stretching puts the elbows next to the ears.
    atLeast((elbows[0].y + elbows[1].y) / 2, 0.05, 0.4),
  );
  // One of two hands in the hair gets lost easily, and the wrists of the body model jump. If both were just there,
  // one of them and two raised elbows keep the sign.
  const kept = seen ? all(holds(both > 0), onHead(seen, head, 0.12), atMost(Math.max(elbows[0].y, elbows[1].y), 2.1, 0.3)) : NO;
  const wristsUp = all(atMost(wrists[0].x - wrists[1].x, 2.5, 0.6), arm(wrists[0], elbows[0], 1), arm(wrists[1], elbows[1], -1), seen ? onHead(seen, head) : 1);
  return any(kept, all(armsSeen, any(wristsUp, seen ? otherHandToo(s.body, seen, head) : NO)));
}

/** One arm in the air: the hand beside the head at eye level or higher, or above the head. `sign`: 1 for the right side of the picture. */
const raised = (at: Pt, sign: number, head: Head): number => any(
  all(atMost(at.y, 0.25, 0.4), atLeast(at.x * sign, 1.15, 0.4)),
  all(atMost(at.y, 0.5, 0.4), atLeast(at.x * sign, 1.6, 0.4)),
  all(atMost(at.y, head.at.top.y - 0.75, 0.4), atLeast(at.x * sign, 0.1, 0.4)),
);

/** Both arms thrown up, whatever the hands do. Celebrating people move, so nothing has to be still. */
export function armsUp(s: Scene, head: Head): number {
  const pair = pairOf(s);
  if (pair) {
    const [left, right] = leftToRight(pair);
    const upright = both(pair, (h) => atLeast(up(h.dir), 0.1, 0.5));
    // "Yes!": fists or open hands next to a face that cheers do not have to be that high.
    const cheering = s.face ? all(atLeast(s.face.smile, 0.45, 0.25), atLeast(s.face.jaw, 0.22, 0.15)) : NO;
    const beside = (at: Pt, sign: number) => all(atMost(at.y, head.at.chin.y + 0.1, 0.35), atLeast(at.x * sign, 1.1, 0.3));
    // Two index fingers beside the head are pistols. Only high above it they dance.
    const pointed = all(both(pair, (h) => any(indexAlone(h), pistolRoughly(h))), atLeast(Math.max(left.palm.y, right.palm.y), head.at.top.y - 0.4, 0.3));
    return all(upright, -pointed, any(all(raised(left.palm, -1, head), raised(right.palm, 1, head)), all(cheering, beside(left.palm, -1), beside(right.palm, 1))));
  }
  // High hands leave the picture. The arms below them are still there.
  if (!s.body) return NO;
  const { elbows, wrists, shoulderY } = s.body;
  const arm = (elbow: Pt, wrist: Pt, sign: number) => any(
    all(raised(wrist, sign, head), atLeast(elbow.y - wrist.y, 0.4, 0.5), atMost(elbow.y, shoulderY + 0.65, 0.5)),
    // An elbow above the eyes needs no wrist, which is often cut off. With the hands behind the head it is lower.
    all(atMost(elbow.y, shoulderY - 0.95, 0.4), atMost(elbow.y, -0.45, 0.4)),
  );
  return all(
    atLeast(s.body.elbowsSeen, 0.5, 0.5),
    arm(elbows[0], wrists[0], 1), arm(elbows[1], wrists[1], -1),
    // A hand that is seen knows better than the wrists. Half a heart is no raised arm, and neither is one of two thumbs or pistols.
    // One that is many times too big belongs to somebody else.
    ...s.hands.filter((h) => h.size < 2.5).map((h) => all(raised(h.palm, Math.sign(h.palm.x), head), -thumbUpRoughly(h), -indexAlone(h))),
  );
}

export function twoThumbsUp(s: Scene, head: Head): number {
  const pair = pairOf(s);
  if (!pair) return NO;
  // Two at once are no accident, so one of them may be seen badly.
  const [a, b] = pair;
  return all(any(all(thumbSign(a, head, 1), thumbUpRoughly(b)), all(thumbSign(b, head, 1), thumbUpRoughly(a))), both(pair, (h) => still(h, 1.4)));
}

/** The other arm is up as well. Then it may be a sign with two hands of which one is not seen yet. */
export function otherArmUp(s: Scene, h: HandView, head: Head): boolean {
  if (s.hands.length > 1) return s.hands.some((other) => other !== h && other.palm.y < head.at.chin.y + 1.3);
  if (!s.body || !h.side || s.body.wristsSeen < 0.5) return false;
  return s.body.wrists[h.side === 'Left' ? 1 : 0].y < head.at.chin.y + 1.3;
}

export function fingerGuns(s: Scene, head: Head): number {
  const high = (h: HandView, calm = 1.4) => all(
    atMost(h.palm.y, head.at.chin.y + 2.3, 0.5), still(h, calm),
    // Fingertips at the head put glasses or headphones straight.
    atLeast(dist(h.f[8]!, { x: 0, y: 0.2 }), 0.8, 0.3),
  );
  // One finger that goes straight up makes a point, two of them count something.
  const gun = (h: HandView) => any(all(indexAlone(h), any(atMost(up(pointing(h, 'index')), 0.8, 0.12), atLeast(atCamera(h), 0.55, 0.3))), barrelOfTwo(h));
  const pair = pairOf(s);
  let [two, rough, upward] = [NO, NO, NO];
  if (pair) {
    const [clear, weak] = [gun(pair[0]), gun(pair[1])].sort((a, b) => b - a) as [number, number];
    // Pointing at the camera, a hand hides its own finger. Then one clear barrel is enough.
    const [left, right] = leftToRight(pair);
    // Two fingers that point at each other point at the person: "me?"
    const notAtSelf = any(atLeast(right.p[8]!.x - left.p[8]!.x, 0.5 * (right.palm.x - left.palm.x), 0.5), atLeast(Math.max(atCamera(left), atCamera(right)), 0.6, 0.3));
    const bothAtCamera = atLeast(Math.min(atCamera(pair[0]), atCamera(pair[1])), 0.55, 0.3);
    // Fingers that end at the chin hold a small microphone.
    const awayFromChin = both(pair, (h) => atLeast(dist(h.f[8]!, head.at.chin), 0.4, 0.2));
    const place = (calm?: number) => all(both(pair, (h) => high(h, calm)), atLeast(dist(pair[0].palm, pair[1].palm), 0.8, 0.4), notAtSelf, awayFromChin);
    const thumbs = any(bothAtCamera, atLeast(Math.min(left.thumbOut, right.thumbOut), -0.1, 0.5));
    two = all(clear, any(weak + 0.1, all(bothAtCamera, both(pair, (h) => -openHand(h, 4)))), thumbs, place());
    // Beside the head they go straight up. A thumb that stands off tells them from two fingers that count.
    upward = all(
      both(pair, (h) => all(indexAlone(h), atLeast(up(h.thumbDir), 0.25, 0.25), atMost(h.palm.y, head.at.chin.y, 0.3))),
      atLeast(Math.max(left.thumbOut, right.thumbOut), 0.3, 0.4),
      // Whoever fires them shakes them.
      place(2.4), atLeast(right.palm.x - left.palm.x, 2, 0.5),
    );
    rough = all(both(pair, pistolRoughly), place(), atMost(Math.abs(left.palm.y - right.palm.y), 1.1, 0.4));
  }
  // Only one pistol was found, but the other arm is up too. One alone is somebody who makes a point.
  const [one] = s.hands;
  const single = one && s.hands.length === 1 && otherArmUp(s, one, head) ? all(barrelOfTwo(one), atLeast(one.thumbOut, 0.2, 0.5), high(one),
    // Next to the head the hand holds headphones, glasses or hair.
    atLeast(dist(one.palmF, { x: 0, y: 0.2 }), 1.25, 0.4)) : NO;
  // The detector loses one of two hands that aim at the camera. The other one keeps the sign for a moment,
  // otherwise it would count as pointing.
  const seen = s.share('guns', any(two, rough, upward) >= 0, 1200);
  const kept = one && s.hands.length === 1 ? all(atLeast(seen, 0.2, 0.1), any(indexAlone(one), pistolRoughly(one)), high(one)) : NO;
  return any(two, rough, upward, single, kept);
}

/** Hands that meet, part and meet again in front of the chest. */
export function clap(s: Scene, head: Head): number {
  const { beats, wideBeats, sure, blurs, together, at } = s.claps;
  const { chin } = head.at;
  // A pause between two sentences is not a quiet mouth yet.
  const spoke = s.share('spoke', s.face?.talking ?? false, 1300);
  return all(
    atLeast(together, 0.6, 0.2),
    // Not in the lap.
    atMost(at.y, chin.y + 2.3, 0.5), atMost(Math.abs(at.x), 0.8, 0.4),
    any(
      all(
        holds(sure), atLeast(blurs, 2.5, 2), atLeast(beats, 2.5, 2), atLeast(at.y, chin.y + 0.65, 0.4),
        // A hand that holds a microphone at the mouth does not clap, however much the other one moves.
        ...s.hands.map((h) => atLeast(h.palm.y, chin.y + 0.25, 0.3)),
      ),
      // Hardly seen, or in front of the neck: then only wide claps count, and only while the mouth is quiet.
      // People who talk move their hands just like that. With a quiet mouth two blurs do: at ten looks a second
      // three claps show no more.
      all(atMost(spoke, 0.15, 0.3), atLeast(blurs, 1.5, 2), atLeast(wideBeats, 2.5, 2), atLeast(at.y, chin.y - 0.4, 0.4)),
    ),
  );
}

/** The hands of a shrug, whatever the shoulders do. */
export function shruggingHands(s: Scene, head: Head): number {
  const pair = pairOf(s);
  if (!pair) return NO;
  const [left, right] = leftToRight(pair);
  const side = (h: HandView, sign: number) => all(
    palmOut(h, sign), still(h, 0.6), holds(h.shows !== 'back'),
    atLeast(h.palm.x * sign, 0.75, 0.5), atLeast(h.palm.y, head.at.chin.y - 0.2, 0.4), atMost(h.palm.y, 2.4, 0.5),
  );
  return all(side(left, -1), side(right, 1), atLeast(right.palm.x - left.palm.x, 1.9, 0.8), atMost(Math.abs(left.palm.y - right.palm.y), 0.7, 0.5));
}

export function shrug(s: Scene, head: Head): number {
  const pose = shruggingHands(s, head);
  // Open hands are common in speech. Without raised shoulders the pose has to last longer.
  const shoulders = s.body?.raised ?? 0;
  return all(pose, any(atLeast(shoulders, 0.08, 0.1), atLeast(s.dwell('shrug', pose > -0.15), 700, 700)));
}
