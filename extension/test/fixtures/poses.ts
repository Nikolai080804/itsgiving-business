/** Every pose the reader knows, and the everyday ones it must ignore. Units: see people.ts. */
import type { GestureId } from '../../src/core/gestures/catalog.ts';
import { EMPTY, both, gaze, type HandSpec, type PoseSpec } from './people.ts';

export type Motion = PoseSpec | ((ms: number) => PoseSpec);

const POINT = { middle: 1, ring: 1, pinky: 1 };

/** The same hand on the other side of the body. */
export function mirrored(hand: HandSpec): HandSpec {
  return {
    ...hand,
    side: hand.side === 'Left' ? 'Right' : 'Left',
    at: [-hand.at[0], hand.at[1]],
    roll: -(hand.roll ?? 0),
    ...(hand.aim ? { aim: { landmark: hand.aim.landmark, at: [-hand.aim.at[0], hand.aim.at[1]] } } : {}),
  };
}
const pair = (hand: HandSpec): HandSpec[] => [hand, mirrored(hand)];
const wave = (ms: number, hz: number) => Math.sin((ms / 1000) * hz * 2 * Math.PI);

const handOnChest = (ms: number): HandSpec => {
  // The fist leaves the chest toward the camera and comes back, twice a second.
  const out = Math.max(0, wave(ms, 2));
  return { side: 'Right', at: [0.05 - 0.12 * out, 1.45 - 0.05 * out], curl: 1, thumb: 'tucked', yaw: 180, roll: 75, scale: 1 + 0.25 * out };
};

/** Applause as the detector sees it: the wrists come and go, the hands themselves are found only now and then. */
const clapping = (ms: number): PoseSpec => {
  const apart = 0.45 + 0.22 * wave(ms, 2.6);
  const found = Math.floor(ms / 230) % 2 === 0;
  return {
    face: { shapes: both('mouthSmile', 0.4) },
    hands: found ? [{ side: 'Right', at: [-0.3, 1.8], roll: 30, yaw: 90, thumb: 'along' }] : [],
    body: { elbows: [[1.2, 2.5], [-1.2, 2.5]], wrists: [[apart, 2.1], [-apart, 2.1]] },
  };
};

/** A pistol: index finger out, thumb up. pitch 80 aims at the camera. */
const gun = (at: [number, number], change: Partial<HandSpec> = {}): HandSpec => ({ side: 'Right', at, curl: POINT, thumb: 'side', ...change });
const LAUGH = { shapes: { ...both('mouthSmile', 0.75), ...both('eyeSquint', 0.4), jawOpen: 0.3 } };
/** Seen from below a laugh shows its teeth, but the jaw seems shut. */
const GRIN = { shapes: { ...both('mouthSmile', 0.85), ...both('mouthUpperUp', 0.72), ...both('eyeSquint', 0.4), jawOpen: 0.03 } };
const glass: HandSpec = { side: 'Right', at: [-1.15, 0.75], curl: { index: 0.42, middle: 0.46, ring: 0.5, pinky: 0.55 }, thumb: 'opposed', roll: 10, yaw: 60 };

/** What the other hand does meanwhile. */
const chinOnFist: HandSpec = { side: 'Left', at: [0.05, 1.05], curl: 1, thumb: 'tucked', roll: -10, yaw: 180 };
const atHeadset: HandSpec = { side: 'Left', at: [0.72, 0.22], curl: 0.45, roll: -8, yaw: 150 };

/** Wrists that the body model hardly sees, and wide claps in front of the neck. */
const highClapping = (ms: number): PoseSpec => {
  const apart = 0.45 + 0.3 * wave(ms, 2.4);
  return {
    hands: Math.floor(ms / 230) % 2 === 0 ? [{ side: 'Right', at: [-0.3, 1.1], roll: 20, yaw: 90, thumb: 'along' }] : [],
    body: { elbows: [[1.3, 2.3], [-1.3, 2.3]], wrists: [[apart, 1.35], [-apart, 1.35]], visibility: 0.42 },
  };
};

export const POSES: Record<GestureId, Motion> = {
  time_out: { hands: [
    { side: 'Right', anchor: 12, at: [0, 1.3], yaw: 75, thumb: 'along' },
    { side: 'Left', at: [0.05, 1.2], yaw: 75, roll: -90, thumb: 'along' },
  ] },
  heart: { hands: pair({ side: 'Right', anchor: 8, at: [-0.04, 1.1], aim: { landmark: 4, at: [-0.04, 1.6] }, yaw: 70, thumb: 'opposed', curl: 0.45 }) },
  crossed_arms: {
    hands: pair({ side: 'Right', at: [0.6, 0.95], roll: 28, yaw: 180, thumb: 'along' }),
    body: { elbows: [[1.25, 2.4], [-1.25, 2.4]] },
  },
  prayer: { hands: pair({ side: 'Right', at: [-0.12, 1.15], roll: 3, yaw: 80, thumb: 'along' }) },
  clap: clapping,
  hands_on_head: { hands: pair({ side: 'Right', at: [-0.42, -0.42], roll: 35, yaw: 180 }), body: { elbows: [[1.5, 0.8], [-1.5, 0.8]] } },
  two_thumbs_up: { hands: pair({ side: 'Right', at: [-1.2, 1.1], curl: 1, thumb: 'side', roll: 90, yaw: 180 }) },
  finger_guns: { hands: pair(gun([-0.8, 1.3], { pitch: 75, roll: 5 })) },
  arms_up: { hands: pair({ side: 'Right', at: [-1.65, -0.5], curl: 1, thumb: 'tucked', roll: -8 }), body: { elbows: [[1.95, 0.9], [-1.95, 0.9]] } },
  facepalm: { hands: [{ side: 'Right', at: [-0.05, 0], roll: 20, yaw: 180 }] },
  shrug: { hands: pair({ side: 'Right', at: [-1.6, 1.45], roll: -60, yaw: 20, pitch: 25, spread: 9 }), body: { raise: 0.2, elbows: [[1.3, 2.4], [-1.3, 2.4]] } },
  fist_on_chest: { hands: [{ side: 'Right', at: [0.05, 1.5], curl: 1, thumb: 'tucked', yaw: 180, roll: 75 }] },
  cheers: { face: LAUGH, hands: [glass] },
  thumb_up: { hands: [{ side: 'Right', at: [-1, 1.4], curl: 1, thumb: 'side', roll: 90, yaw: 180 }] },
  thumb_down: { hands: [{ side: 'Right', at: [-1, 1.2], curl: 1, thumb: 'side', roll: 90 }] },
  point_up: { hands: [{ side: 'Right', at: [-1.2, 0.25], curl: POINT, thumb: 'tucked', roll: 4 }] },
  point: { hands: [gun([-1.1, 1.0], { pitch: 80, thumb: 'tucked' })] },
  stop_palm: { hands: [{ side: 'Right', at: [-1.2, 0.6], roll: -4 }] },
  victory: { hands: [{ side: 'Right', at: [-1.15, 0.6], curl: { ring: 1, pinky: 1 }, thumb: 'tucked', spread: 14 }] },
  jaw_drop: { face: { shapes: { jawOpen: 0.62 } } },
  side_eye: { face: { shapes: gaze('Left', 0.85) } },
};

/** The arms of somebody who makes a T beside the face, as the body model saw them. */
const TEE = { elbows: [[2.28, 0.45], [-1.6, 1.7]], wrists: [[0.85, -0.3], [-1.23, 0.35]], tips: [[0.52, -0.37], [-1.08, -0.08]] } satisfies PoseSpec['body'];

/** The upper hand of that T: it comes in from the other side, over the head, and lies level. */
const LEVEL: HandSpec = { side: 'Left', at: [-1.07, -0.37], yaw: 82, roll: -86, thumb: 'along', scale: 1.3 };

/** A second way people make the same sign. */
export const VARIANTS: [GestureId, string, Motion][] = [
  ['facepalm', 'with the face lost behind the hand', (ms) => ({ ...(POSES.facepalm as PoseSpec), face: ms < 200 ? {} : null })],
  ['hands_on_head', 'with the face lost', (ms) => ({ ...(POSES.hands_on_head as PoseSpec), face: ms < 200 ? {} : null })],
  ['hands_on_head', 'at the sides, with only one hand found', {
    hands: [{ side: 'Right', at: [-0.75, -0.02], roll: 20, yaw: 180 }],
    body: { elbows: [[1.3, 1.25], [-1.3, 1.25]], wrists: [[0.8, 0.25], [-0.8, 0.3]] },
  }],
  ['crossed_arms', 'in front of the face', (ms) => ({
    hands: pair({ side: 'Right', at: [0.55, 0], roll: 28, yaw: 180, thumb: 'along' }),
    body: { elbows: [[1.25, 1.7], [-1.25, 1.7]] },
    face: ms < 200 ? {} : null,
  })],
  ['arms_up', 'with open hands', { hands: pair({ side: 'Right', at: [-1.65, -0.1], roll: -8 }), body: { elbows: [[1.95, 1.4], [-1.95, 1.4]] } }],
  ['arms_up', 'with only the arms visible', { body: { elbows: [[1.95, 1.2], [-1.95, 1.2]], wrists: [[1.75, 0], [-1.75, 0]] } }],
  ['arms_up', 'with the hands above the picture', { body: { elbows: [[1.6, -0.8], [-1.6, -0.8]], wrists: [[0.9, -0.2], [-0.9, -0.2]], visibility: 0.7 } }],
  ['arms_up', 'straight up', { hands: pair({ side: 'Right', at: [-0.6, -1.7], roll: 5, yaw: 180 }), body: { elbows: [[0.95, -0.3], [-0.95, -0.3]] } }],
  ['arms_up', 'with one arm leaning in', { hands: pair({ side: 'Right', at: [-1.4, -1.2], roll: 20 }), body: { elbows: [[2.4, 0.2], [-1.7, 0.2]], wrists: [[1.4, -0.9], [-1.5, -0.9]] } }],
  // Measured: open hands beside the hair that lean in, the forearms too. Nothing touches the head.
  ['arms_up', 'with open hands that lean in toward the head', {
    hands: [{ side: 'Right', at: [-1.6, -0.5], roll: 47 }, { side: 'Left', at: [1.2, -0.6], roll: -56 }],
    body: { elbows: [[2.85, 1.1], [-2.9, 1.3]], wrists: [[1.62, -0.27], [-2.05, -0.1]] },
  }],
  ['arms_up', 'round above the head', {
    hands: pair({ side: 'Right', at: [-1.35, -1.25], roll: 40 }),
    body: { elbows: [[2.65, 0.4], [-2.65, 0.4]], wrists: [[1.5, -0.8], [-1.5, -0.8]] },
  }],
  ['time_out', 'with only the arms found, the hands seen from their edges', { body: TEE }],
  ['time_out', 'with only the upright hand found', { hands: [{ side: 'Right', at: [-1.25, 0.6], yaw: 60, roll: 4, thumb: 'along' }], body: TEE }],
  // Measured: the model follows the upper hand twice, seen from its edge, and has no place left for the lower one.
  ['time_out', 'with the upper hand found twice and the lower one not at all', {
    hands: [LEVEL, { ...LEVEL, side: 'Right' }],
    body: { elbows: [[1.94, 0.05], [-1.6, 1.5]], wrists: [[0.18, 0.05], [-1.22, 0.18]], tips: [[-0.37, 0.09], [-1.15, -0.08]] },
  }],
  ['arms_up', 'jumping', (ms) => ({ hands: pair({ side: 'Right', at: [-1.5, -0.5 + 0.3 * wave(ms, 1.8)], curl: 0.9, thumb: 'tucked' }) })],
  ['two_thumbs_up', 'with one hand seen badly', {
    hands: [
      { side: 'Right', at: [-1.2, 1.1], curl: 1, thumb: 'side', roll: 90, yaw: 180 },
      { side: 'Left', at: [1.2, 1.1], curl: 0.62, thumb: 'side', roll: -85, yaw: 180 },
    ],
  }],
  ['finger_guns', 'straight up beside the head', { hands: pair(gun([-1.9, 0.3], { roll: -14, pitch: 30, scale: 1.15 })), body: { elbows: [[2.3, 1.9], [-2.3, 1.9]] } }],
  ['finger_guns', 'beside the head, shaken as if they were fired', (ms) => ({ hands: pair(gun([-1.9, 0.3 + 0.14 * wave(ms, 2.2)], { roll: -14, pitch: 30, scale: 1.15 })), body: { elbows: [[2.3, 1.9], [-2.3, 1.9]] } })],
  ['finger_guns', 'to the sides', { hands: pair(gun([-1.3, 1.3], { roll: -90 })) }],
  ['finger_guns', 'with two fingers each, up in the air', { hands: pair(gun([-1.6, 0.7], { curl: { ring: 1, pinky: 1 }, spread: 1, roll: 25, pitch: 30 })) }],
  ['finger_guns', 'with only one of the two pistols found', {
    hands: [gun([-1.4, 1.2], { curl: { ring: 1, pinky: 1 }, spread: 1, roll: 15, pitch: 30, thumb: 'out' })],
    body: { elbows: [[1.7, 2.6], [-1.7, 2.6]], wrists: [[1.4, 1.6], [-1.4, 1.6]] },
  }],
  ['point', 'to the side', { hands: [gun([-1.3, 1.1], { roll: -88 })] }],
  ['point', 'slanting up at the side', { hands: [gun([-1.5, 0.6], { roll: 50, thumb: 'tucked', scale: 1.3 })] }],
  ['point', 'with the other hand', { hands: [{ ...gun([1.1, 0.9], { pitch: 80, thumb: 'tucked' }), side: 'Left' }] }],
  ['fist_on_chest', 'beating', (ms) => ({ hands: [handOnChest(ms)] })],
  ['cheers', 'while the hand is lost behind the bottle half of the time', (ms) => ({ face: LAUGH, hands: ms % 300 < 150 ? [glass] : [] })],
  ['cheers', 'with the mouth opening and closing', (ms) => ({ face: ms % 500 < 300 ? LAUGH : { shapes: { ...both('mouthSmile', 0.6) } }, hands: [glass] })],
  ['cheers', 'with a second, smaller hand seen on the bottle', { face: LAUGH, hands: [glass, { ...glass, at: [-0.9, 0.4], scale: 0.45 }] }],
  ['cheers', 'with the bottle at the mouth', { face: LAUGH, hands: [{ ...glass, at: [-1.02, 0.78], roll: 24 }] }],
  ['cheers', 'with a bottle held far out, and teeth instead of an open mouth', { face: GRIN, hands: [{ ...glass, at: [-2.5, 0.75], scale: 1.1 }] }],
  ['cheers', 'with the other hand', { face: LAUGH, hands: [mirrored(glass)] }],
  ['stop_palm', 'in front of the chest', { hands: [{ side: 'Right', at: [-0.45, 1.2], scale: 1.45 }] }],
  ['stop_palm', 'close to the camera', { hands: [{ side: 'Left', at: [0.4, 0.7], scale: 1.8 }] }],
  ['point_up', 'with a tilted hand', { hands: [{ side: 'Left', at: [1.2, 0.1], curl: POINT, thumb: 'tucked', roll: 18 }] }],
  ['victory', 'with a tilted hand', { hands: [{ side: 'Left', at: [1.1, 0.7], curl: { ring: 1, pinky: 1 }, thumb: 'tucked', spread: 14, roll: 20 }] }],
  ['thumb_up', 'with the other hand', { hands: [{ side: 'Left', at: [0.9, 1.2], curl: 1, thumb: 'side', roll: -90, yaw: 180 }] }],
  ['thumb_up', 'close to the face, like Mr. Bean', { hands: [{ side: 'Right', at: [-0.62, 0.35], curl: 1, thumb: 'side', roll: 90, yaw: 180 }] }],
  ['thumb_up', 'with the chin on the other hand', { hands: [...(POSES.thumb_up as PoseSpec).hands!, chinOnFist] }],
  ['thumb_up', 'with the other hand at the headset', { hands: [atHeadset, ...(POSES.thumb_up as PoseSpec).hands!] }],
  ['clap', 'in front of the neck, with wrists that are hardly seen', highClapping],
  ['thumb_down', 'beside the head', { hands: [{ side: 'Left', at: [1.3, -0.28], curl: 1, thumb: 'side', roll: -80, shape: 'Thumb_Down' }] }],
  ['thumb_down', 'with the chin on the other hand', { hands: [...(POSES.thumb_down as PoseSpec).hands!, chinOnFist] }],
  ['point', 'with the other hand at the headset', { hands: [...(POSES.point as PoseSpec).hands!, atHeadset] }],
  ['side_eye', 'with the head turned along a little', { face: { turn: -0.13, shapes: gaze('Left', 0.95) } }],
  ['side_eye', 'to the other side', { face: { shapes: gaze('Right', 0.85) } }],
  ['shrug', 'when the shoulders are not visible', { hands: pair({ side: 'Right', at: [-1.6, 1.45], roll: -60, yaw: 20, pitch: 25, spread: 9 }), body: null }],
];

const cup: HandSpec = { side: 'Right', at: [-0.3, 0.6], curl: 0.5, thumb: 'opposed', roll: 70, yaw: 170 };
const openTalk = (x: number, y: number, roll: number): HandSpec => ({ side: 'Right', at: [x, y], roll, yaw: 40, curl: 0.15 });

/** Still poses of a normal working day. */
export const STILLS: Record<string, PoseSpec> = {
  'sitting quietly': {},
  // The other half was not found. The hand is in front of the face, not on the head.
  'one hand of a heart in front of the face': {
    hands: [{ side: 'Right', anchor: 8, at: [-0.04, -0.1], aim: { landmark: 4, at: [-0.04, 0.42] }, yaw: 70, thumb: 'opposed', curl: 0.45 }],
    body: { elbows: [[2.1, 1.0], [-2.2, 1.1]], wrists: [[1.1, 0.02], [-1.2, 0.07]] },
  },
  'one hand in the hair, the other one resting at the chin': {
    body: { elbows: [[2.2, 0.4], [-1.4, 2.3]], wrists: [[0.8, -0.35], [-0.5, 1.1]], tips: [[0.4, -0.5], [-0.25, 0.8]] },
  },
  'one hand in the hair, the other one raised beside the face': {
    body: { elbows: [[2.2, 0.4], [-1.9, 1.7]], wrists: [[0.8, -0.35], [-1.9, 0.5]], tips: [[0.4, -0.5], [-1.95, 0.1]] },
  },
  'one raised pistol hand while talking': { hands: [gun([-1.4, 1.2], { curl: { ring: 1, pinky: 1 }, spread: 1, roll: 15, pitch: 30, thumb: 'out' })] },
  'a fist in front of the belly': { hands: [{ side: 'Right', at: [0.02, 2.55], curl: 1, thumb: 'tucked', yaw: 180, roll: 75 }] },
  'steepled fingers': { hands: pair({ side: 'Right', anchor: 12, at: [-0.03, 1.1], roll: 25, yaw: 100, thumb: 'along', spread: 3 }) },
  'fingers interlaced at the chin': { hands: pair({ side: 'Right', at: [-0.22, 0.95], roll: 25, yaw: 150, curl: 0.8, thumb: 'tucked' }) },
  'cheek on an open hand': { hands: [{ side: 'Left', at: [0.56, 0.5], roll: 8, yaw: 110, curl: 0.2, thumb: 'along' }], face: { roll: 8 } },
  'cheek on a fist': { hands: [{ side: 'Left', at: [0.58, 0.55], curl: 1, thumb: 'tucked', roll: -5, yaw: 150 }], face: { roll: 14 } },
  'chin on a fist': { hands: [{ side: 'Right', at: [-0.05, 1.05], curl: 1, thumb: 'tucked', roll: 10, yaw: 180 }] },
  'chin on both hands': { hands: pair({ side: 'Right', at: [-0.35, 0.95], roll: -18, yaw: 160, curl: 0.35 }) },
  'thinking, index along the cheek': { hands: [{ side: 'Left', anchor: 8, at: [0.42, 0.08], curl: POINT, thumb: 'along', roll: 3, yaw: 160 }] },
  'drinking from a cup': { hands: [cup] },
  'holding a mug at the chest': { hands: [{ ...cup, at: [-0.4, 1.6] }] },
  'both hands on the headset': { hands: pair({ side: 'Right', at: [-0.72, 0.22], curl: 0.45, roll: 8, yaw: 150 }) },
  'pushing the glasses up': { hands: [{ side: 'Right', anchor: 8, at: [0, 0.06], curl: POINT, thumb: 'tucked', roll: 15, yaw: 180 }] },
  'smiling while putting the glasses straight': { face: LAUGH, hands: pair({ side: 'Right', at: [-0.95, 0.26], curl: 0.4, thumb: 'opposed', roll: 12, yaw: 40 }) },
  'putting the glasses straight with both hands': { hands: pair({ side: 'Right', anchor: 8, at: [-0.52, -0.04], curl: POINT, thumb: 'tucked', roll: 40, yaw: 150 }) },
  'one hand on the headset, the other not found': {
    hands: [{ side: 'Right', at: [-0.72, 0.22], curl: 0.45, roll: 8, yaw: 150 }],
    body: { elbows: [[1.3, 1.6], [-1.3, 1.6]], wrists: [[0.75, 0.6], [-0.75, 0.6]] },
  },
  'an OK sign': { hands: [{ side: 'Right', at: [-1.2, 0.9], curl: { index: 0.45 }, thumbTo: { landmark: 8 }, spread: 8 }] },
  'holding a pen': { hands: [{ side: 'Right', at: [-0.9, 1.3], curl: { index: 0.5, middle: 0.55, ring: 0.8, pinky: 0.9 }, thumbTo: { landmark: 8, dy: -0.05 }, roll: 30 }] },
  typing: { hands: pair({ side: 'Right', at: [-0.6, 2.35], roll: 15, yaw: 180, pitch: 60, curl: 0.35 }) },
  'flexing an arm, thumb toward the head': { hands: [{ side: 'Left', at: [1.3, -0.28], curl: 1, thumb: 'tucked', roll: -80 }], body: { elbows: [[2.1, 0.6], [-1.3, 2.4]] } },
  'arms folded': { body: { elbows: [[1.35, 2.5], [-1.35, 2.5]], wrists: [[-0.75, 2.25], [0.75, 2.35]] } },
  'leaning back, hands behind the head': { body: { elbows: [[1.75, 0.45], [-1.75, 0.45]], wrists: [[0.55, 0.15], [-0.55, 0.15]] } },
  'hand over the mouth': { hands: [{ side: 'Right', at: [-0.15, 0.55], roll: 75, yaw: 180, thumb: 'along' }] },
  'stroking the chin': { hands: [{ side: 'Right', anchor: 8, at: [0.21, 0.79], aim: { landmark: 4, at: [-0.24, 0.77] }, yaw: 180, curl: { index: 0.4, middle: 0.75, ring: 0.8, pinky: 0.8 } }] },
  'a finger on the lips': { hands: [{ side: 'Right', anchor: 8, at: [0.01, 0.31], curl: POINT, thumb: 'tucked', roll: 6, yaw: 60 }] },
  'pinching the nose': { hands: [{ side: 'Right', anchor: 8, at: [0.08, 0.27], aim: { landmark: 4, at: [-0.09, 0.28] }, yaw: 180, curl: { index: 0.5, middle: 0.7, ring: 0.8, pinky: 0.8 }, thumbTo: { landmark: 8, dx: 0.25 } }] },
  'a finger at the temple': { hands: [{ side: 'Right', anchor: 8, at: [-0.52, -0.06], curl: POINT, thumb: 'tucked', roll: 40, yaw: 150 }] },
  'a phone at the ear': { hands: [{ side: 'Left', at: [0.74, 0.12], curl: 0.8, thumb: 'along', roll: -6, yaw: 120 }] },
  'smiling with a phone at the ear': { face: LAUGH, hands: [{ side: 'Left', at: [0.74, 0.12], curl: 0.8, thumb: 'along', roll: -6, yaw: 120 }] },
  'grinning with a phone at the ear': { face: GRIN, hands: [{ side: 'Left', at: [0.74, 0.12], curl: 0.8, thumb: 'along', roll: -6, yaw: 120 }] },
  'grinning while touching the headset': { face: GRIN, hands: [{ side: 'Right', at: [-0.8, 0.25], curl: 0.4, thumb: 'opposed', roll: 12, yaw: 40 }] },
  'shading the eyes with one hand': { hands: [{ side: 'Left', at: [0.1, -0.35], yaw: 82, roll: -80, thumb: 'along' }], body: { elbows: [[1.7, 0.5], [-1.4, 2.4]], wrists: [[0.7, -0.2], [-1.2, 2.3]] } },
  'a glass next to a serious face': { hands: [glass] },
  'pointing at oneself with both hands': { hands: pair(gun([-0.55, 1.7], { roll: 88, yaw: 180 })) },
  'eyes closed': { face: { shapes: { ...both('eyeBlink', 0.85), ...both('eyeLookDown', 0.5) } } },
  'one hand talking': { hands: [openTalk(-1.1, 1.5, -20)] },
  'three fingers': { hands: [{ side: 'Right', at: [-1.2, 0.8], curl: { pinky: 1 }, thumb: 'tucked', spread: 8 }] },
  'a real smile': { face: { shapes: { ...both('mouthSmile', 0.9), ...both('eyeSquint', 0.55), ...both('mouthUpperUp', 0.7) } } },
  laughing: { face: { shapes: { ...both('mouthSmile', 0.92), ...both('eyeSquint', 0.5), jawOpen: 0.45, ...both('mouthUpperUp', 0.75) } } },
  yawning: { face: { shapes: { jawOpen: 0.8, ...both('eyeBlink', 0.7), ...both('eyeSquint', 0.6) } } },
  'reading notes on the table': { face: { nod: 0.13, shapes: { ...both('eyeBlink', 0.62), ...both('eyeLookDown', 0.85), ...both('eyeSquint', 0.35) } } },
  'looking at the keyboard': { face: { nod: 0.07, shapes: { ...both('eyeBlink', 0.45), ...both('eyeLookDown', 0.75), ...both('eyeSquint', 0.3) } } },
  'reading a second screen': { face: { turn: 0.24, shapes: { ...gaze('Left', 0.85), ...both('eyeSquint', 0.3) } } },
  'glancing at a second window': { face: { turn: 0.03, shapes: gaze('Right', 0.5) } },
  'squinting at small print': { face: { shapes: { ...both('eyeSquint', 0.4), ...both('browDown', 0.15) } } },
};

const talkingFace = (ms: number): PoseSpec['face'] => ({
  turn: 0.06 * wave(ms, 0.3),
  nod: 0.03 * wave(ms, 0.7),
  shapes: {
    jawOpen: 0.05 + 0.45 * Math.max(0, wave(ms, 3.4)) * (0.6 + 0.4 * wave(ms, 0.9)),
    ...both('mouthSmile', 0.3 + 0.3 * wave(ms, 0.21)), ...both('eyeSquint', 0.3 + 0.12 * wave(ms, 0.17)),
    ...both('mouthUpperUp', 0.15 + 0.15 * wave(ms, 2.1)), ...both('browDown', 0.1),
    ...both('eyeBlink', ms % 3700 < 220 ? 0.9 : 0.12),
  },
});

/** A normal working day in motion. None of these may ever fire. */
export const MOVING: Record<string, (ms: number) => PoseSpec> = {
  'talking without hands': (ms) => ({ face: talkingFace(ms) }),
  nodding: (ms) => ({ face: { nod: 0.08 * wave(ms, 1.4) } }),
  'shaking the head': (ms) => ({ face: { turn: 0.22 * wave(ms, 1.1) } }),
  'talking with one hand': (ms) => ({ face: talkingFace(ms), hands: [openTalk(-1.1 + 0.5 * wave(ms, 0.9), 1.3 + 0.35 * wave(ms, 1.3), -20 + 30 * wave(ms, 0.8))] }),
  'talking with both hands': (ms) => ({
    face: talkingFace(ms),
    hands: [
      openTalk(-1.2 + 0.45 * wave(ms, 1.1), 1.4 + 0.3 * wave(ms, 0.8), -35 + 25 * wave(ms, 0.9)),
      mirrored(openTalk(-1.1 + 0.45 * wave(ms + 180, 1.0), 1.4 + 0.3 * wave(ms + 90, 0.9), -30 + 25 * wave(ms, 1.2))),
    ],
  }),
  'waving hello': (ms) => ({ hands: [{ side: 'Right', at: [-1.3 + 0.3 * wave(ms, 1.8), 0.2], roll: 22 * wave(ms, 1.8) }] }),
  'scratching the nose': (ms) => ({ hands: [{ side: 'Right', anchor: 8, at: [-0.04 + 0.04 * wave(ms, 3.1), 0.27 + 0.05 * wave(ms, 3.1)], curl: { index: 0.15, middle: 0.8, ring: 0.9, pinky: 0.9 }, thumb: 'along', roll: 35, yaw: 170 }] }),
  'scratching the head': (ms) => ({ hands: [{ side: 'Right', at: [-0.45 + 0.08 * wave(ms, 3), -0.35], curl: 0.4, roll: 30, yaw: 180 }] }),
  'clasped hands that the detector loses again and again': (ms) => ({
    hands: ms % 700 < 350 ? pair({ side: 'Right', at: [-0.2, 1.9], roll: 30, yaw: 150, curl: 0.7 }) : [],
    body: { elbows: [[1.3, 2.5], [-1.3, 2.5]], wrists: [[0.35, 2.2], [-0.35, 2.2]], visibility: 0.4 },
  }),
  'laughing while a hand goes past the face': (ms) => ({ face: LAUGH, hands: ms % 4000 < 200 ? [glass] : [] }),
  'taking a sip': (ms) => {
    const up = Math.min(1, Math.max(0, (ms % 5000) / 700), Math.max(0, (3200 - (ms % 5000)) / 600));
    return { hands: [{ ...cup, at: [-0.4 + 0.1 * up, 2.1 - 1.5 * up] }], face: { nod: -0.05 * up, shapes: { jawOpen: 0.15 * up } } };
  },
  'folding and unfolding the hands': (ms) => ({ hands: pair({ side: 'Right', at: [-0.35 - 0.15 * wave(ms, 1.2), 1.9], roll: 25, yaw: 150, curl: 0.6 }) }),
  'beating time with a fist while talking': (ms) => ({ face: talkingFace(ms), hands: [{ side: 'Right', at: [-0.6, 1.4 + 0.15 * wave(ms, 2)], curl: 1, thumb: 'tucked', roll: 5 }] }),
  'getting up and coming back within a second': (ms) => (ms % 5000 > 4100 ? EMPTY : {}),
};
