/**
 * Builds camera frames of a person, for tests.
 *
 * Places are given in face widths, measured from the point between the eyes:
 * x grows to the right of the picture, y grows downward. The picture is not
 * mirrored, so the person's right hand is on the left (negative x).
 * `fw` turns those units into pixels, so one pose can be seen from near and far.
 */
import type { HandShape, Pt, Pt3, RawBody, RawFace, RawFrame, RawHand } from '../../src/core/types.ts';

type Finger = 'index' | 'middle' | 'ring' | 'pinky';
type Vec = [number, number, number];
type Side = 'Left' | 'Right';

export interface HandSpec {
  /** Whose hand it is, as the person would say it. */
  side: Side;
  /** 0 straight, 1 in the palm. One number for all four fingers or one per finger (missing = 0). */
  curl?: number | Partial<Record<Finger, number>>;
  /** out: like in an open hand. side: square to the fist (thumbs up). tucked: across the palm. */
  thumb?: 'out' | 'side' | 'along' | 'tucked' | 'opposed';
  /** Puts the thumb tip on another landmark, plus an offset in palm lengths. */
  thumbTo?: { landmark: number; dx?: number; dy?: number };
  /** Degrees between neighbouring fingers. */
  spread?: number;
  /** Turns the hand about its long axis. 0 palm to the camera, 90 edge on, 180 back of the hand. */
  yaw?: number;
  /** Tips the fingers toward the camera, which shortens them in the picture. */
  pitch?: number;
  /** Clockwise in the picture. 0 fingers up, 90 fingers to the right of the picture. */
  roll?: number;
  /** Where the anchor landmark goes. */
  at: [number, number];
  anchor?: number | 'palm';
  /** Turns the hand in the picture (instead of roll) until this landmark lies toward `at`. */
  aim?: { landmark: number; at: [number, number] };
  /** 1 = palm as long as 0.67 face widths, the median of real photos. More = closer to the camera. */
  scale?: number;
  shape?: HandShape;
}

export interface FaceSpec {
  /** Nose offset between the cheeks, upstream's turn_signed. */
  turn?: number;
  /** Degrees, clockwise in the picture. */
  roll?: number;
  /** Nose lower on the face: head bent down. In face widths. */
  nod?: number;
  shapes?: Record<string, number>;
}

export interface BodySpec {
  /** Moves both shoulders up by this much. */
  raise?: number;
  /** [person's left, person's right]. */
  elbows?: [[number, number], [number, number]];
  wrists?: [[number, number], [number, number]];
  /** Tips of the index fingers, as the body model guesses them. */
  tips?: [[number, number], [number, number]];
  /** Visibility of elbows and wrists that were given by hand. */
  visibility?: number;
}

export interface PoseSpec {
  face?: FaceSpec | null;
  hands?: HandSpec[];
  body?: BodySpec | null;
}

export interface View {
  fw?: number;
  ts?: number;
  w?: number;
  h?: number;
  /** Point between the eyes, in pixels. */
  eyes?: Pt;
  /** Landmark noise, in face widths. */
  jitter?: number;
  random?: () => number;
}

export const NEAR: View = { fw: 210 };
export const FAR: View = { fw: 84 };

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Small seeded generator, so noisy tests fail the same way every time. */
export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- hand ---------- */

// Right hand, palm to the camera, fingers up, thumb toward +x. Unit: wrist to middle knuckle.
const KNUCKLE: Record<Finger, [number, number]> = { index: [0.33, 0.95], middle: [0.08, 1], ring: [-0.15, 0.94], pinky: [-0.36, 0.82] };
const BONES: Record<Finger, Vec> = { index: [0.42, 0.25, 0.2], middle: [0.46, 0.28, 0.21], ring: [0.42, 0.27, 0.2], pinky: [0.32, 0.2, 0.17] };
const FAN: Record<Finger, number> = { index: 1, middle: 0.2, ring: -0.7, pinky: -1.6 };
const FLEX = [80, 105, 70] as const;

function fingerChain(name: Finger, curl: number, spread: number): Vec[] {
  const [kx, ky] = KNUCKLE[name];
  const out: Vec[] = [[kx, ky, 0]];
  const fan = rad(FAN[name] * spread);
  let bend = 0;
  let at: Vec = [kx, ky, 0];
  BONES[name].forEach((length, i) => {
    bend += rad((FLEX[i] ?? 0) * curl);
    const along = Math.cos(bend) * length;
    at = [at[0] + Math.sin(fan) * along, at[1] + Math.cos(fan) * along, at[2] + Math.sin(bend) * length];
    out.push(at);
  });
  return out;
}

const THUMBS: Record<NonNullable<HandSpec['thumb']>, [Vec, Vec]> = {
  out: [[0.72, 0.68, 0.05], [0.9, 0.92, 0.05]],
  side: [[0.84, 0.46, 0], [1.12, 0.46, 0]],
  along: [[0.52, 0.78, 0.1], [0.5, 1.05, 0.12]],
  tucked: [[0.42, 0.74, 0.22], [0.16, 0.86, 0.36]],
  opposed: [[0.42, 0.62, 0.32], [0.38, 0.74, 0.58]],
};

function localHand(spec: HandSpec): Vec[] {
  const curlOf = (f: Finger) => (typeof spec.curl === 'number' ? spec.curl : (spec.curl?.[f] ?? 0));
  const fingers = (['index', 'middle', 'ring', 'pinky'] as const).flatMap((f) => fingerChain(f, curlOf(f), spec.spread ?? 6));
  const base: Vec = [0.28, 0.22, 0.05];
  const knuckle: Vec = [0.48, 0.45, 0.08];
  let [joint, tip] = THUMBS[spec.thumb ?? 'out'];
  if (spec.thumbTo) {
    const target = fingers[spec.thumbTo.landmark - 5]!;
    tip = [target[0] + (spec.thumbTo.dx ?? 0), target[1] + (spec.thumbTo.dy ?? 0), target[2]];
    joint = [(knuckle[0] + tip[0]) / 2 + 0.08, (knuckle[1] + tip[1]) / 2, (knuckle[2] + tip[2]) / 2];
  }
  return [[0, 0, 0], base, knuckle, joint, tip, ...fingers];
}

/** z grows away from the camera, as in the detector. */
function project(p: Vec, yaw: number, pitch: number, flip: number): Pt3 {
  const x = p[0] * Math.cos(yaw) + p[2] * Math.sin(yaw);
  const z = -p[0] * Math.sin(yaw) + p[2] * Math.cos(yaw);
  return { x: x * flip, y: -(p[1] * Math.cos(pitch) - z * Math.sin(pitch)), z: -(z * Math.cos(pitch) + p[1] * Math.sin(pitch)) };
}

const turnBy = (p: Pt, angle: number): Pt => ({
  x: p.x * Math.cos(angle) - p.y * Math.sin(angle),
  y: p.x * Math.sin(angle) + p.y * Math.cos(angle),
});

const palmOf = (pts: Pt[]): Pt => {
  const five = [0, 5, 9, 13, 17].map((i) => pts[i]!);
  return { x: five.reduce((s, p) => s + p.x, 0) / 5, y: five.reduce((s, p) => s + p.y, 0) / 5 };
};

/** 21 landmarks in face widths, and the same hand in space. */
export function handPoints(spec: HandSpec): { pts: Pt[]; space: Pt3[] } {
  const flat = localHand(spec).map((p) => project(p, rad(spec.yaw ?? 0), rad(spec.pitch ?? 0), spec.side === 'Right' ? 1 : -1));
  const anchor = spec.anchor ?? 'palm';
  const pin = (pts: Pt[]) => (anchor === 'palm' ? palmOf(pts) : pts[anchor]!);
  let angle = rad(spec.roll ?? 0);
  if (spec.aim) {
    const from = pin(flat);
    const to = flat[spec.aim.landmark]!;
    const want = Math.atan2(spec.aim.at[1] - spec.at[1], spec.aim.at[0] - spec.at[0]);
    angle = want - Math.atan2(to.y - from.y, to.x - from.x);
  }
  const size = 0.67 * (spec.scale ?? 1);
  const turned = flat.map((p) => turnBy({ x: p.x * size, y: p.y * size }, angle));
  const origin = pin(turned);
  return {
    pts: turned.map((p) => ({ x: p.x - origin.x + spec.at[0], y: p.y - origin.y + spec.at[1] })),
    space: flat.map((p) => ({ ...turnBy({ x: p.x * PALM_CM, y: p.y * PALM_CM }, angle), z: p.z * PALM_CM })),
  };
}
const PALM_CM = 8;

/* ---------- face ---------- */

/** What the face model reports for a quiet face in real photos. */
export const NEUTRAL: Record<string, number> = {
  jawOpen: 0.02, eyeSquintLeft: 0.12, eyeSquintRight: 0.12, eyeBlinkLeft: 0.1, eyeBlinkRight: 0.1,
  eyeLookDownLeft: 0.15, eyeLookDownRight: 0.15, noseSneerLeft: 0, noseSneerRight: 0, browDownLeft: 0.03, browDownRight: 0.03,
  eyeLookInLeft: 0.06, eyeLookInRight: 0.06, eyeLookOutLeft: 0.06, eyeLookOutRight: 0.06,
  browInnerUp: 0.05, browOuterUpLeft: 0.05, browOuterUpRight: 0.05, mouthFrownLeft: 0.01, mouthFrownRight: 0.01,
  mouthSmileLeft: 0.02, mouthSmileRight: 0.02, mouthUpperUpLeft: 0.02, mouthUpperUpRight: 0.02, cheekSquintLeft: 0, cheekSquintRight: 0,
  mouthPucker: 0.02, eyeWideLeft: 0.02, eyeWideRight: 0.02,
};

/** Sets the left and the right channel. */
export const both = (name: string, value: number): Record<string, number> => ({ [`${name}Left`]: value, [`${name}Right`]: value });

/** Eyes to the person's left (picture right) or right, the head stays. */
export const gaze = (to: Side, value: number): Record<string, number> => (to === 'Left'
  ? { eyeLookOutLeft: value, eyeLookInRight: value, eyeLookInLeft: 0, eyeLookOutRight: 0 }
  : { eyeLookOutRight: value, eyeLookInLeft: value, eyeLookInRight: 0, eyeLookOutLeft: 0 });

/** 478 landmarks in face widths. */
export function facePoints(spec: FaceSpec): Pt[] {
  const shapes = { ...NEUTRAL, ...spec.shapes };
  const turn = spec.turn ?? 0;
  const nod = spec.nod ?? 0;
  const jaw = shapes.jawOpen ?? 0;
  const lid = (side: string) => 0.075 * Math.max(0, 1 - 1.15 * (shapes[`eyeBlink${side}`] ?? 0));
  const pts: Pt[] = Array.from({ length: 478 }, (_, i) => {
    const r = 0.92 * Math.sqrt((i + 0.5) / 478);
    const a = i * 2.399963;
    return { x: 0.5 * r * Math.cos(a), y: 0.21 + 0.58 * r * Math.sin(a) };
  });
  const put = (i: number, x: number, y: number) => { pts[i] = { x, y }; };
  put(1, turn, 0.26 + nod);
  put(4, turn, 0.25 + nod);
  put(10, 0, -0.38);
  put(152, 0.3 * turn, 0.8 + 0.12 * jaw);
  put(33, -0.3, 0);
  put(133, -0.13, 0.01);
  put(362, 0.13, 0.01);
  put(263, 0.3, 0);
  for (const [top, bottom, x, side] of [[159, 145, -0.21, 'Right'], [386, 374, 0.21, 'Left']] as const) {
    put(top, x, -lid(side) / 2);
    put(bottom, x, lid(side) / 2);
  }
  put(234, -0.5, 0.13);
  put(454, 0.5, 0.13);
  put(127, -0.5, -0.02);
  put(356, 0.5, -0.02);
  put(13, 0.7 * turn, 0.47 - 0.02 * jaw + nod / 2);
  put(14, 0.7 * turn, 0.49 + 0.22 * jaw + nod / 2);
  put(61, -0.16 + 0.7 * turn, 0.48 + nod / 2);
  put(291, 0.16 + 0.7 * turn, 0.48 + nod / 2);
  return pts.map((p) => turnBy(p, rad(spec.roll ?? 0)));
}

/* ---------- body ---------- */

function bodyPoints(spec: BodySpec, hands: { side: Side; pts: Pt[] }[]): RawBody {
  const pts: Pt[] = Array.from({ length: 33 }, () => ({ x: 0, y: 4 }));
  const visibility = Array.from({ length: 33 }, () => 0.05);
  const put = (i: number, x: number, y: number, seen: number) => {
    pts[i] = { x, y };
    visibility[i] = seen;
  };
  put(0, 0, 0.26, 0.99);
  for (const [i, x] of [[1, 0.1], [2, 0.19], [3, 0.3], [4, -0.1], [5, -0.19], [6, -0.3]] as const) put(i, x, 0, 0.99);
  put(7, 0.5, 0.1, 0.99);
  put(8, -0.5, 0.1, 0.99);
  put(9, 0.12, 0.5, 0.99);
  put(10, -0.12, 0.5, 0.99);
  const lift = spec.raise ?? 0;
  put(11, 1.18, 1.42 - lift, 0.99);
  put(12, -1.18, 1.42 - lift, 0.99);
  ([['Left', 13, 15, 1], ['Right', 14, 16, -1]] as const).forEach(([side, elbow, wrist, sign], i) => {
    const hand = hands.find((h) => h.side === side);
    const given = spec.visibility ?? 0.95;
    const elbowAt = spec.elbows?.[i];
    const wristAt = spec.wrists?.[i];
    put(elbow, elbowAt?.[0] ?? sign * 1.45, elbowAt?.[1] ?? 2.7, elbowAt ? given : 0.6);
    if (wristAt) put(wrist, wristAt[0], wristAt[1], given);
    else if (hand) put(wrist, hand.pts[0]!.x, hand.pts[0]!.y, 0.95);
    else put(wrist, sign * 0.9, 3.4, 0.1);
    const tipAt = spec.tips?.[i];
    if (tipAt) put(19 + i, tipAt[0], tipAt[1], given);
  });
  return { pts, visibility };
}

/* ---------- frame ---------- */

export function frameOf(pose: PoseSpec, view: View = NEAR): RawFrame {
  const fw = view.fw ?? 210;
  const w = view.w ?? 1280;
  const h = view.h ?? 720;
  const eyes = view.eyes ?? { x: w * 0.5, y: h * 0.27 };
  const random = view.random ?? seeded(7);
  const noise = () => (view.jitter ? (random() + random() - 1) * view.jitter * fw : 0);
  const noise3 = () => (view.jitter ? (random() + random() - 1) * view.jitter * PALM_CM * 1.5 : 0);
  const px = (p: Pt): Pt => ({ x: eyes.x + p.x * fw + noise(), y: eyes.y + p.y * fw + noise() });

  const local = (pose.hands ?? []).map((spec) => ({ side: spec.side, ...handPoints(spec), shape: spec.shape }));
  const hands: RawHand[] = local.map((hand) => ({
    pts: hand.pts.map(px),
    space: hand.space.map((p) => ({ x: p.x + noise3(), y: p.y + noise3(), z: p.z + noise3() })),
    side: hand.side,
    shape: hand.shape ?? 'None',
    shapeScore: hand.shape ? 0.8 : 0.4,
  }));
  const face: RawFace | null = pose.face === null
    ? null
    : { pts: facePoints(pose.face ?? {}).map(px), shapes: { ...NEUTRAL, ...pose.face?.shapes } };
  let body: RawBody | null = null;
  if (pose.body !== null) {
    const b = bodyPoints(pose.body ?? {}, local);
    body = { pts: b.pts.map(px), visibility: b.visibility };
  }
  return { ts: view.ts ?? 0, w, h, face, hands, body };
}

/** Nobody in the picture. */
export const EMPTY: PoseSpec = { face: null, hands: [], body: null };

/** Time steps of a busy laptop: 8 to 15 frames a second, never even. */
const STEPS = [70, 95, 125, 80, 110, 68, 118];

/** Films a pose that may change with time (ms since the start). */
export function film(poseAt: PoseSpec | ((ms: number) => PoseSpec), lengthMs: number, o: { from?: number; view?: View; seed?: number } = {}): RawFrame[] {
  const random = seeded(o.seed ?? 11);
  const frames: RawFrame[] = [];
  for (let ms = 0, i = 0; ms <= lengthMs; ms += STEPS[i++ % STEPS.length]!) {
    const pose = typeof poseAt === 'function' ? poseAt(ms) : poseAt;
    frames.push(frameOf(pose, { jitter: 0.01, ...(o.view ?? NEAR), random, ts: (o.from ?? 0) + ms }));
  }
  return frames;
}
