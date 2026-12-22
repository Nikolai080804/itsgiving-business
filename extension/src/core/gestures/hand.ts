// Parts adapted from Overreact (MIT, Taradepan R and contributors)
/** One hand: which fingers are out, which way it points, where it is. */
import { cross, dist, dot, length, palmOf, sub, unit } from '../geometry.ts';
import type { Pt, Pt3, RawHand } from '../types.ts';
import { all, atLeast, atMost } from './fit.ts';
import { onFace, upright, type Head } from './head.ts';
import type { Track } from './motion.ts';

export type Finger = 'index' | 'middle' | 'ring' | 'pinky';
export type Side = 'Left' | 'Right';
/** Knuckle, middle joint, last joint, tip. */
const JOINTS: Record<Finger, [number, number, number, number]> = {
  index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20],
};
export const FINGERS = Object.keys(JOINTS) as Finger[];

export interface HandView {
  raw: RawHand;
  /** All landmarks on the upright ruler and on the face ruler, in face widths from the eyes. */
  p: Pt[];
  f: Pt[];
  /** Palm centre on both rulers. */
  palm: Pt;
  palmF: Pt;
  /** Palm length in face widths. About 0.7 at the face, more in front of it. */
  size: number;
  /** Per finger: how clearly it is stretched out or folded in (see fit.ts). */
  out: Record<Finger, number>;
  folded: Record<Finger, number>;
  thumbOut: number;
  /** Side by side gives about 1 between the tips of index and middle finger, a V 2 or more, crossed fingers 0. */
  tipGap: number;
  /** Wrist to middle knuckle, length 1, upright. y = -1 is straight up. */
  dir: Pt;
  thumbDir: Pt;
  /** Knuckle row compared to palm length. Small when seen from the edge. */
  breadth: number;
  /** The person's own left or right, null when unclear. */
  side: Side | null;
  /** What the camera sees of the hand. */
  shows: 'palm' | 'back' | null;
  /** Face widths per second. */
  speed: number;
  tipSpeed: number;
  track: Track;
  /** What the hand looks like in space. Null when the detector gave no depth. */
  space: SpaceView | null;
}

export interface SpaceView {
  /** Direction of the index finger, length 1. z = -1 points at the camera. */
  aim: Pt3;
  /** How far the index tip is ahead of the other three tips in that direction, in palm lengths. */
  lead: number;
  /** The same for index and middle finger together, ahead of the other two. */
  leadPair: number;
  /** Stretched index finger, in palm lengths. A bent one is short. */
  reach: number;
  /** Per finger: folded into the palm. */
  folded: Record<Finger, number>;
  /** How far the fingertips and the thumb tip stand in front of the palm, in palm lengths. Around a glass both do. */
  cup: { fingers: number; thumb: number };
}

/** In pixels, sturdy against a hand tipped toward the camera. */
export const palmLength = (p: Pt[]): number => Math.max(dist(p[0]!, p[9]!), 1.35 * dist(p[5]!, p[17]!), 1e-6);

// Measured on about 250 real hands: a stretched finger has its tip at least 1.2 times as far from the
// wrist as its middle joint, a folded one at most 0.97 times. Both numbers ignore how the hand is turned.
function fingerFits(p: Pt[], finger: Finger): { out: number; folded: number } {
  const [knuckle, joint, last, tip] = JOINTS[finger].map((i) => p[i]!) as [Pt, Pt, Pt, Pt];
  const reach = dist(p[0]!, tip) / (dist(p[0]!, joint) || 1e-6);
  const bones = dist(knuckle, joint) + dist(joint, last) + dist(last, tip);
  const straight = dist(knuckle, tip) / (bones || 1e-6);
  return { out: all(atLeast(reach, 1.1, 0.12), atLeast(straight, 0.86, 0.12)), folded: atMost(reach, 1.05, 0.15) };
}

function thumbFit(p: Pt[], size: number): number {
  const away = dist(p[4]!, p[17]!) / (dist(p[2]!, p[17]!) || 1e-6);
  return all(atLeast(away, 1.12, 0.15), atLeast(dist(p[4]!, p[5]!) / size, 0.42, 0.2));
}

/** Distance from index tip to middle tip along the knuckles, in knuckle widths. */
function tipGap(p: Pt[]): number {
  const knuckles = sub(p[9]!, p[5]!);
  return dot(sub(p[12]!, p[8]!), unit(knuckles)) / (length(knuckles) || 1e-6);
}

/** Palm or back, from the order of the knuckles. Right hand, fingers up, palm shown: thumb side to the right. */
function facing(p: Pt[], side: Side | null, size: number): HandView['shows'] {
  const area = cross(sub(p[5]!, p[0]!), sub(p[17]!, p[0]!)) / (size * size);
  if (!side || Math.abs(area) < 0.2) return null;
  return area < 0 === (side === 'Right') ? 'palm' : 'back';
}

const apart = (a: Pt3, b: Pt3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/**
 * In the picture a finger that points at the camera looks folded. In space it does not. Measured on
 * 1300 hands of people who talk: the lead of the index finger stays below 0.3 in nearly all of them.
 */
function inSpace(p: Pt3[] | undefined): SpaceView | null {
  if (p?.length !== 21) return null;
  const at = (i: number) => p[i]!;
  const reach = apart(at(5), at(8)) || 1e-6;
  const aim = { x: (at(8).x - at(5).x) / reach, y: (at(8).y - at(5).y) / reach, z: (at(8).z - at(5).z) / reach };
  const along = (i: number) => at(i).x * aim.x + at(i).y * aim.y + at(i).z * aim.z;
  const palm = Math.max(apart(at(0), at(9)), 1.35 * apart(at(5), at(17)), 1e-6);
  const foldedIn = (name: Finger) => {
    const [, joint, , tip] = JOINTS[name];
    return atMost(apart(at(0), at(tip)) / (apart(at(0), at(joint)) || 1e-6), 1.04, 0.15);
  };
  const [a, b] = [5, 17].map((i) => ({ x: at(i).x - at(0).x, y: at(i).y - at(0).y, z: at(i).z - at(0).z })) as [Pt3, Pt3];
  const normal = { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
  const size = Math.hypot(normal.x, normal.y, normal.z) || 1e-6;
  const front = (i: number) => ((at(i).x - at(0).x) * normal.x + (at(i).y - at(0).y) * normal.y + (at(i).z - at(0).z) * normal.z) / size / palm;
  const fingers = (front(8) + front(12) + front(16) + front(20)) / 4;
  return {
    aim,
    lead: (along(8) - Math.max(along(12), along(16), along(20))) / palm,
    leadPair: (Math.min(along(8), along(12)) - Math.max(along(16), along(20))) / palm,
    reach: reach / palm,
    folded: Object.fromEntries(FINGERS.map((name) => [name, foldedIn(name)])) as Record<Finger, number>,
    cup: { fingers: Math.abs(fingers), thumb: front(4) * Math.sign(fingers) },
  };
}

export function viewHand(raw: RawHand, head: Head, side: Side | null, track: Track): HandView {
  const size = palmLength(raw.pts);
  const palm = palmOf(raw.pts);
  const fits = Object.fromEntries(FINGERS.map((name) => [name, fingerFits(raw.pts, name)])) as Record<Finger, { out: number; folded: number }>;
  const pick = (key: 'out' | 'folded') => Object.fromEntries(FINGERS.map((name) => [name, fits[name][key]])) as Record<Finger, number>;
  return {
    raw,
    p: raw.pts.map((q) => upright(q, head)),
    f: raw.pts.map((q) => onFace(q, head)),
    palm: upright(palm, head),
    palmF: onFace(palm, head),
    size: size / head.w,
    out: pick('out'),
    folded: pick('folded'),
    thumbOut: thumbFit(raw.pts, size),
    tipGap: tipGap(raw.pts),
    dir: unit(sub(raw.pts[9]!, raw.pts[0]!)),
    thumbDir: unit(sub(raw.pts[4]!, raw.pts[2]!)),
    breadth: length(sub(raw.pts[5]!, raw.pts[17]!)) / size,
    side,
    shows: facing(raw.pts, side, size),
    speed: track.speed('palm', 320, head.w),
    tipSpeed: track.speed('tip', 500, head.w),
    track,
    space: inSpace(raw.space),
  };
}

/* ---------- checks the rules share ---------- */

export const out = (h: HandView, ...names: Finger[]): number => all(...names.map((n) => h.out[n]));
export const folded = (h: HandView, ...names: Finger[]): number => all(...names.map((n) => h.folded[n]));
/** At least `n` of the four fingers are stretched out. */
export const openHand = (h: HandView, n = 4): number => FINGERS.map((f) => h.out[f]).sort((a, b) => b - a)[n - 1]!;
/** Folded in the picture and in space: a finger that points at the camera only looks folded. */
export const fist = (h: HandView): number => all(folded(h, ...FINGERS), h.space ? all(...FINGERS.map((f) => h.space!.folded[f])) : 1);
/** Held still. Talking hands move at 1 to 4 face widths per second. */
export const still = (h: HandView, limit = 0.9): number => atMost(h.speed, limit, limit);
/** Both palm and index tip rest: a scratching finger moves while the hand hardly does. */
export const restful = (h: HandView): number => all(still(h, 0.6), atMost(h.tipSpeed, 0.65, 0.65));
/** 1 = straight up, 0 = level, -1 = down. */
export const up = (v: Pt): number => -v.y;
/** Direction of a finger from knuckle to tip. */
export const pointing = (h: HandView, finger: Finger): Pt => unit(sub(h.p[JOINTS[finger][3]]!, h.p[JOINTS[finger][0]]!));
