/** Every pose the reader knows, and the everyday ones it must ignore. Units: see people.ts. */
import type { GestureId } from '../../src/core/gestures/catalog.ts';
import { EMPTY, both, gaze, type HandSpec, type PoseSpec } from './people.ts';

export type Motion = PoseSpec | ((ms: number) => PoseSpec);

const POINT = { middle: 1, ring: 1, pinky: 1 };
const LONG_THREE = { index: 1, middle: 1, ring: 1 };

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

export const POSES: Record<GestureId, Motion> = {
  time_out: { hands: [
    { side: 'Right', anchor: 12, at: [0, 1.3], yaw: 75, thumb: 'along' },
    { side: 'Left', at: [0.05, 1.2], yaw: 75, roll: -90, thumb: 'along' },
  ] },
  rhombus: { hands: pair({ side: 'Right', anchor: 8, at: [-0.05, 2.05], aim: { landmark: 4, at: [-0.05, 1.6] }, yaw: 180, thumb: 'side', curl: 0.08, spread: 2 }) },
  heart: { hands: pair({ side: 'Right', anchor: 8, at: [-0.04, 1.1], aim: { landmark: 4, at: [-0.04, 1.6] }, yaw: 70, thumb: 'opposed', curl: 0.45 }) },
  crossed_arms: {
    hands: pair({ side: 'Right', at: [0.6, 0.95], roll: 28, yaw: 180, thumb: 'along' }),
    body: { elbows: [[1.25, 2.4], [-1.25, 2.4]] },
  },
  prayer: { hands: pair({ side: 'Right', at: [-0.12, 1.15], roll: 3, yaw: 80, thumb: 'along' }) },
  hands_up: { hands: pair({ side: 'Right', at: [-1.65, -0.1], roll: -8 }), body: { elbows: [[1.95, 1.4], [-1.95, 1.4]] } },
  hands_on_head: { hands: pair({ side: 'Right', at: [-0.42, -0.42], roll: 35, yaw: 180 }), body: { elbows: [[1.5, 0.8], [-1.5, 0.8]] } },
  hands_behind_head: { body: { elbows: [[1.75, 0.45], [-1.75, 0.45]], wrists: [[0.55, 0.15], [-0.55, 0.15]] } },
  cover_mouth: { hands: [{ side: 'Right', at: [-0.15, 0.55], roll: 75, yaw: 180, thumb: 'along' }] },
  facepalm: { hands: [{ side: 'Right', at: [-0.05, 0], roll: 20, yaw: 180 }] },
  phone: { hands: [{ side: 'Left', at: [0.78, 0.32], curl: LONG_THREE, thumb: 'side', roll: -150 }] },
  temple_tap: { hands: [{ side: 'Right', anchor: 8, at: [-0.52, -0.06], curl: POINT, thumb: 'tucked', roll: 40, yaw: 150 }] },
  chin_stroke: { hands: [{ side: 'Right', anchor: 8, at: [0.21, 0.79], aim: { landmark: 4, at: [-0.24, 0.77] }, yaw: 180, curl: { index: 0.4, middle: 0.75, ring: 0.8, pinky: 0.8 } }] },
  shush: { hands: [{ side: 'Right', anchor: 8, at: [0.01, 0.31], curl: POINT, thumb: 'tucked', roll: 6, yaw: 60 }] },
  nose_pinch: { hands: [{ side: 'Right', anchor: 8, at: [0.08, 0.27], aim: { landmark: 4, at: [-0.09, 0.28] }, yaw: 180, curl: { index: 0.5, middle: 0.7, ring: 0.8, pinky: 0.8 }, thumbTo: { landmark: 8, dx: 0.25 } }] },
  finger_guns: { hands: [{ side: 'Right', at: [-1.3, 1.3], roll: -90, curl: POINT, thumb: 'side' }] },
  money_rub: (ms) => ({ hands: [{ side: 'Right', at: [-1.25, 0.9], curl: { index: 0.35, middle: 0.4, ring: 0.75, pinky: 0.85 }, thumbTo: { landmark: 8, dx: 0.02 + 0.13 * wave(ms, 2.2), dy: -0.05 } }] }),
  shrug: { hands: pair({ side: 'Right', at: [-1.6, 1.45], roll: -60, yaw: 20, pitch: 25, spread: 9 }), body: { raise: 0.2, elbows: [[1.3, 2.4], [-1.3, 2.4]] } },
  thumb_up: { hands: [{ side: 'Right', at: [-1, 1.4], curl: 1, thumb: 'side', roll: 90, yaw: 180 }] },
  thumb_down: { hands: [{ side: 'Right', at: [-1, 1.2], curl: 1, thumb: 'side', roll: 90 }] },
  point_up: { hands: [{ side: 'Right', at: [-1.2, 0.25], curl: POINT, thumb: 'tucked', roll: 4 }] },
  stop_palm: { hands: [{ side: 'Right', at: [-1.2, 0.6], roll: -4 }] },
  fist_pump: { hands: [{ side: 'Right', at: [-1.3, 0], curl: 1, thumb: 'tucked' }] },
  chest_thump: (ms) => ({ hands: [handOnChest(ms)] }),
  victory: { hands: [{ side: 'Right', at: [-1.15, 0.6], curl: { ring: 1, pinky: 1 }, thumb: 'tucked', spread: 14 }] },
  jaw_drop: { face: { shapes: { jawOpen: 0.62 } } },
  squint: { face: { turn: 0.2, shapes: { ...both('eyeSquint', 0.72), ...both('browDown', 0.5) } } },
  side_eye: { face: { shapes: gaze('Left', 0.95) } },
  disgust: { face: { shapes: { ...both('noseSneer', 0.25), ...both('browDown', 0.4), ...both('mouthFrown', 0.2), ...both('mouthUpperUp', 0.4) } } },
  fake_smile: { face: { shapes: { ...both('mouthSmile', 0.85), ...both('eyeSquint', 0.12) } } },
  asleep: { face: { shapes: { ...both('eyeBlink', 0.85), ...both('eyeLookDown', 0.5) } } },
  left_frame: (ms) => (ms < 3600 ? {} : EMPTY),
};

/** A second way people make the same sign. */
export const VARIANTS: [GestureId, string, Motion][] = [
  ['phone', 'a fist held to the ear', { hands: [{ side: 'Left', at: [0.74, 0.12], curl: 0.8, thumb: 'along', roll: -6, yaw: 120 }] }],
  ['facepalm', 'with the face lost behind the hand', (ms) => ({ ...(POSES.facepalm as PoseSpec), face: ms < 200 ? {} : null })],
  ['cover_mouth', 'with both hands', { hands: pair({ side: 'Right', at: [-0.24, 0.58], roll: 62, yaw: 180, thumb: 'along' }) }],
  ['cover_mouth', 'with the face lost behind the hand', (ms) => ({ ...(POSES.cover_mouth as PoseSpec), face: ms < 200 ? {} : null })],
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
  ['hands_up', 'with only the arms visible', { body: { elbows: [[1.95, 1.4], [-1.95, 1.4]], wrists: [[1.75, 0.3], [-1.75, 0.3]] } }],
  ['finger_guns', 'with both hands', { hands: pair({ side: 'Right', at: [-1.3, 1.3], roll: 90, yaw: 180, curl: POINT, thumb: 'side' }) }],
  ['stop_palm', 'in front of the chest', { hands: [{ side: 'Right', at: [-0.45, 1.2], scale: 1.45 }] }],
  ['stop_palm', 'close to the camera', { hands: [{ side: 'Left', at: [0.4, 0.7], scale: 1.8 }] }],
  ['point_up', 'with a tilted hand', { hands: [{ side: 'Left', at: [1.2, 0.1], curl: POINT, thumb: 'tucked', roll: 18 }] }],
  ['victory', 'with a tilted hand', { hands: [{ side: 'Left', at: [1.1, 0.7], curl: { ring: 1, pinky: 1 }, thumb: 'tucked', spread: 14, roll: 20 }] }],
  ['thumb_up', 'with the other hand', { hands: [{ side: 'Left', at: [0.9, 1.2], curl: 1, thumb: 'side', roll: -90, yaw: 180 }] }],
  ['side_eye', 'to the other side', { face: { shapes: gaze('Right', 0.95) } }],
  ['shrug', 'when the shoulders are not visible', { hands: pair({ side: 'Right', at: [-1.6, 1.45], roll: -60, yaw: 20, pitch: 25, spread: 9 }), body: null }],
];

const cup: HandSpec = { side: 'Right', at: [-0.3, 0.6], curl: 0.5, thumb: 'opposed', roll: 70, yaw: 170 };
const openTalk = (x: number, y: number, roll: number): HandSpec => ({ side: 'Right', at: [x, y], roll, yaw: 40, curl: 0.15 });

/** Still poses of a normal working day. */
export const STILLS: Record<string, PoseSpec> = {
  'sitting quietly': {},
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
  'putting the glasses straight with both hands': { hands: pair({ side: 'Right', anchor: 8, at: [-0.52, -0.04], curl: POINT, thumb: 'tucked', roll: 40, yaw: 150 }) },
  'one hand on the headset, the other not found': {
    hands: [{ side: 'Right', at: [-0.72, 0.22], curl: 0.45, roll: 8, yaw: 150 }],
    body: { elbows: [[1.3, 1.6], [-1.3, 1.6]], wrists: [[0.75, 0.6], [-0.75, 0.6]] },
  },
  'an OK sign': { hands: [{ side: 'Right', at: [-1.2, 0.9], curl: { index: 0.45 }, thumbTo: { landmark: 8 }, spread: 8 }] },
  'holding a pen': { hands: [{ side: 'Right', at: [-0.9, 1.3], curl: { index: 0.5, middle: 0.55, ring: 0.8, pinky: 0.9 }, thumbTo: { landmark: 8, dy: -0.05 }, roll: 30 }] },
  typing: { hands: pair({ side: 'Right', at: [-0.6, 2.35], roll: 15, yaw: 180, pitch: 60, curl: 0.35 }) },
  'arms folded': { body: { elbows: [[1.35, 2.5], [-1.35, 2.5]], wrists: [[-0.75, 2.25], [0.75, 2.35]] } },
  'stretching overhead': { hands: pair({ side: 'Right', at: [-0.4, -1.4], roll: 5, yaw: 180 }), body: { elbows: [[0.95, -0.3], [-0.95, -0.3]] } },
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
  'taking a sip': (ms) => {
    const up = Math.min(1, Math.max(0, (ms % 5000) / 700), Math.max(0, (3200 - (ms % 5000)) / 600));
    return { hands: [{ ...cup, at: [-0.4 + 0.1 * up, 2.1 - 1.5 * up] }], face: { nod: -0.05 * up, shapes: { jawOpen: 0.15 * up } } };
  },
  'beating time with a fist while talking': (ms) => ({ face: talkingFace(ms), hands: [{ side: 'Right', at: [-0.6, 1.4 + 0.15 * wave(ms, 2)], curl: 1, thumb: 'tucked', roll: 5 }] }),
  'getting up and coming back within a second': (ms) => (ms % 5000 > 4100 ? EMPTY : {}),
};
