import { describe, expect, it } from 'vitest';
import { Arming } from '../../../src/core/arming.ts';
import { Baseline } from '../../../src/core/baseline.ts';
import type { GestureId } from '../../../src/core/gestures/catalog.ts';
import { GestureReader } from '../../../src/core/gestures/classify.ts';
import type { RawFrame, Sensitivity } from '../../../src/core/types.ts';
import { FAR, NEAR, film, frameOf } from '../../fixtures/people.ts';
import { MOVING, POSES, STILLS, VARIANTS, type Motion } from '../../fixtures/poses.ts';

const SCALES = [['near', NEAR], ['far', FAR]] as const;
const IDS = Object.keys(POSES) as GestureId[];
const NEEDS_HISTORY: GestureId[] = ['clap', 'shrug', 'cheers'];

/** What fires while the film runs. */
function fired(frames: RawFrame[], sensitivity: Sensitivity = 'normal'): GestureId[] {
  const reader = new GestureReader(Baseline.from(null), sensitivity);
  const arming = new Arming(sensitivity);
  return frames.flatMap((frame) => arming.update(reader.read(frame).gesture, frame.ts).fired ?? []);
}
const once = (frame: RawFrame, sensitivity: Sensitivity = 'normal') => {
  const { gesture, debug } = new GestureReader(Baseline.from(null), sensitivity).read(frame);
  return gesture ?? (debug.nearest ? `null (nearest ${debug.nearest}, off ${debug.off})` : null);
};

describe.each(SCALES)('seen from %s', (_, view) => {
  it.each(IDS.filter((id) => !NEEDS_HISTORY.includes(id)))('%s is recognised in a single frame', (id) => {
    expect(once(frameOf(POSES[id] as never, view))).toBe(id);
  });

  it.each(IDS)('%s fires once, and nothing else does', (id) => {
    for (const sensitivity of ['calm', 'normal', 'lively'] as const) {
      expect(fired(film(POSES[id], 7500, { view }), sensitivity), sensitivity).toEqual([id]);
    }
  });

  it.each(VARIANTS)('%s %s', (id, _name, motion) => {
    expect(fired(film(motion, 4000, { view }))).toEqual([id]);
  });

  it.each(Object.entries(STILLS))('%s fires nothing', (_name, pose) => {
    expect(fired(film(pose, 5000, { view }))).toEqual([]);
    expect(fired(film(pose, 5000, { view, seed: 5 }), 'lively')).toEqual([]);
  });

  it.each(Object.entries(MOVING))('%s for a minute fires nothing', (_name, motion) => {
    expect(fired(film(motion as Motion, 60_000, { view }))).toEqual([]);
  });
});

describe('a tiny hand in the middle of the face', () => {
  // The hand model sometimes holds on to a nose after the real hands have left.
  const ghost = { side: 'Right', at: [-0.05, -0.4], curl: 1, thumb: 'side', roll: 90, scale: 0.35, shape: 'Thumb_Down' } as const;

  it('is no hand and fires nothing', () => {
    expect(fired(film({ hands: [ghost] } as never, 5000))).toEqual([]);
  });

  it('does not stand in the way of a real one', () => {
    expect(fired(film({ hands: [ghost, ...(POSES.thumb_up as { hands: unknown[] }).hands] } as never, 3000))).toEqual(['thumb_up']);
  });
});

describe('with a hand that comes and goes', () => {
  it('finger guns stay finger guns when one hand is lost for a moment', () => {
    const one = { ...POSES.finger_guns, hands: (POSES.finger_guns as { hands: unknown[] }).hands.slice(0, 1) };
    const show = (ms: number) => (ms < 300 ? POSES.finger_guns : ms < 900 ? one : {});
    expect(fired(film((ms) => show(ms) as never, 2500))).toEqual(['finger_guns']);
  });

  it('hands on the head stay there when one of them is lost for seconds', () => {
    const { hands, body } = POSES.hands_on_head as { hands: unknown[]; body: object };
    // The body model then guesses the wrist of the lost hand at the hip.
    const one = { hands: hands.slice(0, 1), body: { ...body, wrists: [[2, 1.6], [-0.8, 0]] } };
    expect(fired(film((ms) => (ms > 900 && ms < 3200 ? one : POSES.hands_on_head) as never, 4500))).toEqual(['hands_on_head']);
  });

  it('two different signs in a row both fire', () => {
    const show = (ms: number) => (ms < 1200 ? POSES.thumb_up : ms < 2200 ? {} : POSES.victory);
    expect(fired(film((ms) => show(ms) as never, 4500))).toEqual(['thumb_up', 'victory']);
  });
});

describe('a fist at the lower edge of the picture', () => {
  // Cut off at the wrist, the fingers stay folded in the picture, but the depth of them is a guess.
  const guessed = (curl: number, edge = true) => (ms: number) => {
    const frame = frameOf(POSES.fist_on_chest as never, { ts: ms });
    const other = frameOf({ hands: [{ ...(POSES.fist_on_chest as { hands: object[] }).hands[0], curl }] } as never, { ts: ms });
    // The picture ends where the wrist is.
    const h = edge ? Math.max(...frame.hands[0]!.pts.map((p) => p.y)) : frame.h;
    return { ...frame, h, hands: frame.hands.map((hand, i) => ({ ...hand, space: other.hands[i]!.space })) };
  };
  const firedBy = (frames: (ms: number) => ReturnType<typeof frameOf>) => fired(Array.from({ length: 40 }, (_, i) => frames(i * 80)));

  it('counts when it rests there', () => {
    expect(firedBy(guessed(0.4))).toEqual(['fist_on_chest']);
  });

  it('has to be closed when all of it is in the picture: around a mug the fingers look like that', () => {
    expect(firedBy(guessed(0.4, false))).toEqual([]);
  });
});
