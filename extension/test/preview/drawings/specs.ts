/**
 * The poses behind the drawings on the stage page. Built like the poses of the tests, but chosen for the
 * eye: hands from the side that shows the sign best, elbows where a person has them. A test makes sure
 * that every drawing shows a pose that really counts.
 */
import type { GestureId } from '../../../src/core/gestures/catalog.ts';
import { both, gaze, type HandSpec, type PoseSpec } from '../../fixtures/people.ts';
import { mirrored } from '../../fixtures/poses.ts';

export interface DrawingSpec extends PoseSpec {
  mouth?: 'open' | 'laugh';
  /** Eyes toward the person's left, 1, or right, -1. */
  eyes?: number;
  /** Things that are not part of a body, in face widths: a glass, marks that say "this moves". */
  extras?: [number, number][][];
}

const pair = (hand: HandSpec): HandSpec[] => [hand, mirrored(hand)];
type Spot = [number, number];
/** Elbows of the person's left and right arm. */
const elbows = (right: Spot, left: Spot = [-right[0], right[1]]) => ({ elbows: [left, right] as [Spot, Spot] });
const AT_REST: Spot = [1.5, 2.75];

const FIST = { curl: 1, thumb: 'side' } as const;
const INDEX = { middle: 1, ring: 1, pinky: 1 };
const RAISED_ARM = elbows([-1.72, 2.35], AT_REST);

export const DRAWINGS: Record<GestureId, DrawingSpec> = {
  time_out: { hands: [{ side: 'Right', anchor: 12, at: [0, 1.12], yaw: 62, thumb: 'along' }, { side: 'Left', at: [0.05, 1.0], yaw: 68, roll: -90, thumb: 'along' }], body: elbows([-1.1, 2.75], [1.75, 1.6]) },
  heart: { hands: pair({ side: 'Right', anchor: 8, at: [-0.04, 1.1], aim: { landmark: 4, at: [-0.04, 1.62] }, yaw: 60, thumb: 'opposed', curl: 0.45 }), body: elbows([-1.6, 2.4]) },
  crossed_arms: { hands: pair({ side: 'Right', at: [0.6, 0.95], roll: 28, yaw: 180, thumb: 'along' }), body: elbows([-1.25, 2.4]) },
  prayer: { hands: pair({ side: 'Right', at: [-0.13, 1.25], roll: 3, yaw: 74, thumb: 'along' }), body: elbows([-1.35, 2.45]) },
  clap: {
    hands: pair({ side: 'Right', at: [-0.34, 1.62], roll: 24, yaw: 60, thumb: 'along', spread: 4 }),
    body: elbows([-1.45, 2.5]),
    extras: [[[-0.82, 1.02], [-0.98, 0.84]], [[-0.97, 1.27], [-1.2, 1.17]], [[0.82, 1.02], [0.98, 0.84]], [[0.97, 1.27], [1.2, 1.17]]],
  },
  hands_on_head: { hands: pair({ side: 'Right', at: [-0.4, -0.36], roll: 58, yaw: 180, spread: 4, thumb: 'along' }), body: elbows([-1.75, 0.45]) },
  two_thumbs_up: { hands: pair({ side: 'Right', at: [-1.05, 1.2], roll: 90, yaw: 180, ...FIST }), body: elbows([-1.75, 2.3]) },
  finger_guns: { hands: pair({ side: 'Right', at: [-1.35, 1.3], roll: -90, thumb: 'side', curl: INDEX }), body: elbows([-1.3, 2.4]) },
  arms_up: { hands: pair({ side: 'Right', at: [-1.6, -0.36], roll: -8, spread: 9 }), body: elbows([-1.95, 0.85]) },
  facepalm: { hands: [{ side: 'Right', at: [-0.05, 0], roll: 20, yaw: 180 }], body: elbows([-1.5, 1.9], AT_REST) },
  shrug: { hands: pair({ side: 'Right', at: [-1.6, 1.45], roll: -60, yaw: 20, pitch: 25, spread: 9 }), body: { raise: 0.2, ...elbows([-1.45, 2.3]) } },
  fist_on_chest: { hands: [{ side: 'Right', at: [0.05, 1.62], curl: 1, thumb: 'tucked', yaw: 180, roll: 78 }], body: elbows([-1.75, 2.1], AT_REST) },
  cheers: {
    face: { shapes: { ...both('mouthSmile', 0.75), ...both('eyeSquint', 0.4), jawOpen: 0.3 } },
    hands: [{ side: 'Right', at: [-1.15, 0.75], curl: { index: 0.42, middle: 0.46, ring: 0.5, pinky: 0.55 }, thumb: 'opposed', roll: 10, yaw: 60 }],
    body: elbows([-1.75, 2.1], AT_REST),
    mouth: 'laugh',
    extras: [[[-1.27, -0.34], [-1.16, 1.12], [-0.72, 1.12], [-0.61, -0.34], [-1.27, -0.34]], [[-1.24, 0.02], [-0.64, 0.02]]],
  },
  thumb_up: { hands: [{ side: 'Right', at: [-1.05, 1.2], roll: 90, yaw: 180, ...FIST }], body: RAISED_ARM },
  thumb_down: { hands: [{ side: 'Right', at: [-1.05, 1.1], roll: 90, ...FIST }], body: RAISED_ARM },
  point_up: { hands: [{ side: 'Right', at: [-1.2, 0.35], curl: INDEX, thumb: 'tucked', roll: 4 }], body: RAISED_ARM },
  point: { hands: [{ side: 'Right', at: [-1.45, 1.05], roll: -88, curl: INDEX, thumb: 'side' }], body: elbows([-1.35, 2.2], AT_REST) },
  stop_palm: { hands: [{ side: 'Right', at: [-1.2, 0.6], roll: -4 }], body: RAISED_ARM },
  victory: { hands: [{ side: 'Right', at: [-1.15, 0.6], curl: { ring: 1, pinky: 1 }, thumb: 'tucked', spread: 14 }], body: RAISED_ARM },
  jaw_drop: { face: { shapes: { jawOpen: 0.62 } }, mouth: 'open' },
  side_eye: { face: { shapes: gaze('Left', 0.85) }, eyes: 1 },
};
