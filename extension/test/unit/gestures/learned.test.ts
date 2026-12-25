import { describe, expect, it } from 'vitest';
import weights from '../../../src/core/gestures/learned.json' with { type: 'json' };
import { GestureReader } from '../../../src/core/gestures/classify.ts';
import { FEATURES, FeatureWindow } from '../../../src/core/gestures/features.ts';
import { Learned, type Weights } from '../../../src/core/gestures/learned.ts';
import { Observer } from '../../../src/core/gestures/measure.ts';
import { Taught, type TaughtSign } from '../../../src/core/gestures/taught.ts';
import { usedGestures } from '../../bench/pack-gestures.ts';
import { change, mirrored, seeded } from '../../bench/vary.ts';
import { film, frameOf, type PoseSpec } from '../../fixtures/people.ts';
import { POSES } from '../../fixtures/poses.ts';

const pack = (list: ArrayBufferView) => btoa(String.fromCharCode(...new Uint8Array(list.buffer, list.byteOffset, list.byteLength)));

describe('Learned', () => {
  const two: Weights = {
    classes: ['none', 'point'],
    mean: pack(new Float32Array([1, 0])),
    std: pack(new Float32Array([2, 1])),
    nets: [[
      { rows: 2, cols: 2, scale: 0.5, weight: pack(new Int16Array([2, 0, 0, 2])), bias: pack(new Float32Array([0, 0])) },
      { rows: 2, cols: 2, scale: 0.5, weight: pack(new Int16Array([2, 0, 0, 4])), bias: pack(new Float32Array([0, 1])) },
    ]],
  };

  it('works out what the training wrote down', () => {
    // (3 - 1) / 2 = 1 and 1, through the first layer unchanged, then 1 and 2 * 1 + 1 = 3.
    const { shares, look } = new Learned(two).read(new Float32Array([3, 1]));
    expect(shares[1]).toBeCloseTo(Math.exp(3) / (Math.exp(1) + Math.exp(3)), 5);
    expect(shares[0]! + shares[1]!).toBeCloseTo(1, 5);
    expect([...look]).toEqual([expect.closeTo(Math.SQRT1_2, 5), expect.closeTo(Math.SQRT1_2, 5)]);
  });

  it('fits the numbers and the gestures of today', () => {
    // Fails when features.ts or the pack changed and nobody trained again.
    const learned = new Learned(weights as Weights);
    const row = new FeatureWindow().add(new Observer().look(frameOf({})))!;
    expect(learned.inputs).toBe(row.length);
    expect(new Set(learned.classes)).toEqual(new Set(['none', ...usedGestures()]));
    expect([...row].every(Number.isFinite)).toBe(true);
  });
});

describe('the numbers the nets are trained on', () => {
  it('are the ones of today', () => {
    // Red? Then raise FEATURES in features.ts, train again (README, "The learned gestures") and write the new sum here.
    const window = new FeatureWindow();
    const observer = new Observer();
    let row: Float32Array | null = null;
    for (const frame of film(POSES.finger_guns as PoseSpec, 1500, { seed: 4 })) row = window.add(observer.look(frame));
    const sum = row!.reduce((all, v, i) => all + v * Math.sin(i + 1), 0);
    expect([FEATURES, row!.length, Number(sum.toFixed(2))]).toEqual([1, 240, 1.91]);
  });
});

describe('a sign shown in an own way', () => {
  const learned = new Learned(weights as Weights);
  const rows = (pose: PoseSpec, seed: number) => {
    const reader = new GestureReader('normal');
    return [...film(pose, 2000, { seed })].map((one) => Array.from(reader.read(one).row!)).slice(6);
  };
  // Nothing in the pack looks like it, so nobody else claims it.
  const pose = POSES.stop_palm as PoseSpec;
  const sign: TaughtSign = { gesture: 'point', made: '', features: 1, held: rows(pose, 1), rest: rows({}, 1) };
  const read = (what: PoseSpec, signs: TaughtSign[], wanted = usedGestures()) => {
    const reader = new GestureReader('normal');
    reader.setWanted(wanted);
    reader.setTaught(signs);
    return [...film(what, 2000, { seed: 9 })].map((one) => reader.read(one).gesture).at(-1);
  };

  it('counts from then on, and nothing else does', () => {
    expect(read(pose, [])).not.toBe('point');
    expect(read(pose, [sign])).toBe('point');
    expect(read({}, [sign])).toBeNull();
    expect(read(POSES.two_thumbs_up as PoseSpec, [sign])).toBe('two_thumbs_up');
  });

  it('would be known again, unless it was there from the start', () => {
    expect(Taught.again(sign, learned)).toBeGreaterThan(0.9);
    expect(Taught.again({ ...sign, rest: rows(pose, 3) }, learned)).toBeLessThan(0.1);
  });

  it('never makes sitting there a sign', () => {
    expect(read({}, [{ ...sign, held: rows({}, 1), rest: [] }])).toBeNull();
  });

  it('is left out when no meme wants it', () => {
    expect(read(pose, [sign], new Set(['thumb_up']))).toBeNull();
  });

  it('is dropped when it was kept by a version with other numbers', () => {
    const old = { ...sign, held: [[1, 2, 3]] };
    expect(Taught.from([old], learned).match(new Float32Array(4), null)).toBeNull();
    expect(read(pose, [old])).not.toBe('point');
  });
});

describe('variations for learning and judging', () => {
  it('turn a person round and back again', () => {
    const frame = frameOf(POSES.point as PoseSpec);
    const twice = mirrored(mirrored(frame));
    const rounded = (hands: typeof frame.hands) => JSON.parse(JSON.stringify(hands, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 + 0 : v))) as unknown;
    expect(rounded(twice.hands)).toEqual(rounded(frame.hands));
    expect(twice.face!.shapes).toEqual(frame.face!.shapes);
    expect(mirrored(frame).hands[0]!.pts[0]!.x).toBeCloseTo(frame.w - frame.hands[0]!.pts[0]!.x);
  });

  it('are the same for the same number', () => {
    const frames = [...film(POSES.thumb_up as PoseSpec, 1000)];
    expect(change(frames, seeded(4))).toEqual(change(frames, seeded(4)));
    expect(change(frames, seeded(4))).not.toEqual(change(frames, seeded(5)));
  });
});
