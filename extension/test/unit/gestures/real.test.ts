/** Real people in real photos. These count more than the built poses. */
import { describe, expect, it } from 'vitest';
import { Arming } from '../../../src/core/arming.ts';
import { Baseline } from '../../../src/core/baseline.ts';
import type { GestureId } from '../../../src/core/gestures/catalog.ts';
import { GestureReader } from '../../../src/core/gestures/classify.ts';
import type { RawFrame, Sensitivity } from '../../../src/core/types.ts';
import { REAL, realFrame, transplant, withExpression } from '../../fixtures/real.ts';

type Expected = GestureId | null;
const all = (key: string, id: Expected): Expected[] => REAL[key]!.map(() => id);

/** Holds a photo still for three seconds. */
function fired(frameAt: (ts: number) => RawFrame, sensitivity: Sensitivity = 'normal'): GestureId[] {
  const reader = new GestureReader(Baseline.from(null), sensitivity);
  const arming = new Arming(sensitivity);
  const out: GestureId[] = [];
  for (let ts = 0; ts <= 3000; ts += 90) {
    const now = arming.update(reader.read(frameAt(ts)).gesture, ts).fired;
    if (now) out.push(now);
  }
  return out;
}

/** Everyday pictures and signs we do not have. Nothing may fire, not even when lively. */
const NOTHING = [
  'handsTalking', 'handsRelaxed', 'handsOpenLowWhileTalking', 'handsOpenCloseTogether', 'handTalkingFingerGun', 'handHanging',
  'posesDesk', 'posesFoldedArms', 'handsCupAtMouth', 'facesTalking', 'facesLaughing', 'facesKiss',
  'handsCrossed', 'handsLOnForehead', 'handsLAwayFromHead', 'handsOkay', 'handOkayLoose',
  'handsWeb', 'handsSalute', 'handsShaka',
];

const SIGNS: Record<string, Expected[]> = {
  handsThumbsUp: all('handsThumbsUp', 'thumb_up').map((id, i) => (i === 3 ? 'two_thumbs_up' : REAL.handsThumbsUp![i]!.pose ? id : null)),
  // Held low and sideways, or cut off by the arm: two of seven are missed.
  handsV: [null, 'victory', null, 'victory', 'victory', 'victory', 'victory'],
  handsVMore: ['victory', null, null, 'victory', 'victory', null, 'victory'],
  handsHeart: all('handsHeart', 'heart').map((id, i) => (REAL.handsHeart![i]!.pose ? id : null)),
  handsShrug: all('handsShrug', 'shrug'),
  handRollSafe: [null],
  handsShush: all('handsShush', null),
  handsIndexUp: ['point_up', 'point_up', null],
  handsThumbsDown: [null, 'thumb_down'],
  // Both hands are above the picture in 1, and the body model guesses them at the hips. In 2 only one arm is up.
  posesArmsStraightUp: ['arms_up', null, null],
  poseAbsoluteCinema: ['arms_up'],
  // In the first one the hands belong to somebody else.
  handsUpWide: all('handsUpWide', 'arms_up'),
  // 1 is a strongly turned head, in 5 the head lies on the shoulder.
  posesHandsOnHead: ['hands_on_head', 'hands_on_head', 'hands_on_head', 'hands_on_head', 'hands_on_head', null],
  handsOverFace: [null, null, null, null, 'facepalm', 'facepalm', null, null],
  // 2 is a laugh with an open mouth: smile 0.78.
  facesJawDrop: ['jaw_drop', 'jaw_drop', null, 'jaw_drop'],
  handsHoldUp: [null, null, 'stop_palm', null],
  // An open hand with split fingers is an open hand to us.
  handsVulcan: [null, null, 'stop_palm'],
  // Finger guns at the hip are left out on purpose: talking hands pass through that shape down there.
  handsFingerGun: all('handsFingerGun', null),
  // Two people in a crowd with both arms in the air.
  handsHorns: ['arms_up', null, 'arms_up'],
  posesFlex: all('posesFlex', null),
  posesDab: all('posesDab', null),
};

describe('people in photos', () => {
  it.each(NOTHING)('%s fires nothing', (key) => {
    for (const sample of REAL[key]!) {
      for (const sensitivity of ['calm', 'normal', 'lively'] as const) {
        expect(fired((ts) => realFrame(sample, ts), sensitivity), `${sample.src} ${sensitivity}`).toEqual([]);
      }
    }
  });

  it.each(Object.entries(SIGNS))('%s', (key, expected) => {
    expect(REAL[key]!.map((sample) => fired((ts) => realFrame(sample, ts))[0] ?? null)).toEqual(expected);
  });

  it('knows every group in the file', () => {
    const tested = [...NOTHING, ...Object.keys(SIGNS), 'handsOpenPalm', 'handsBentTwoFingers', 'handsOpenAwayFromFace', 'handsAtFace', 'posesRaisedHand', 'facesSideEye'];
    expect(tested.sort()).toEqual(Object.keys(REAL).sort());
  });

  it('open hands away from the face, or near it without covering it, stay quiet', () => {
    for (const key of ['handsOpenAwayFromFace', 'handsAtFace']) {
      for (const sample of REAL[key]!) expect(fired((ts) => realFrame(sample, ts)), sample.src).toEqual([]);
    }
  });

  it('raised hands: only the V sign counts', () => {
    expect(REAL.posesRaisedHand!.map((s) => fired((ts) => realFrame(s, ts))[0] ?? null)).toEqual([null, null, null, null, 'victory', null]);
  });

  it('a pointing hand that the detector reads as two bent fingers is no V sign', () => {
    for (const sample of REAL.handsBentTwoFingers!) {
      expect(fired((ts) => realFrame(sample, ts)), sample.src).toEqual([]);
      expect(fired((ts) => realFrame(sample, ts), 'lively'), sample.src).not.toContain('victory');
    }
  });

  it('the side eye', () => {
    expect(fired((ts) => withExpression(REAL.facesSideEye![0]!, ts))).toEqual(['side_eye']);
  });
});

describe('real hands from photos without a face, held up beside a person', () => {
  const handOnly = (key: string) => REAL[key]!.filter((s) => !s.pose && s.hands.length === 1);
  it.each([
    ['handsOpenPalm', 'stop_palm', 4], ['handsFingerGun', 'point', 4], ['handsThumbsUp', 'thumb_up', 2],
    ['handsThumbsDown', 'thumb_down', 1], ['handsVMore', 'victory', 2],
    ['handsCrossed', null, 1], ['handsOkay', null, 0], ['handOkayLoose', null, 1], ['handsWeb', null, 1],
  ] as const)('%s reads as %s', (key, id, count) => {
    const samples = handOnly(key);
    expect(samples).toHaveLength(count);
    for (const sample of samples) expect(fired((ts) => transplant(sample, [1.3, 0.7], ts)), sample.src).toEqual(id ? [id] : []);
  });
});
