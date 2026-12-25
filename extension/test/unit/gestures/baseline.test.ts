import { describe, expect, it } from 'vitest';
import { Baseline, BaselineCollector } from '../../../src/core/baseline.ts';
import type { StoredBaseline } from '../../../src/shared/settings.ts';
import { both, frameOf, type FaceSpec } from '../../fixtures/people.ts';

const faceOf = (face: FaceSpec) => frameOf({ face }).face!;
const NOW = new Date('2026-12-22T10:00:00Z');

function calibrate(at: (i: number) => FaceSpec, samples = 60) {
  const collector = new BaselineCollector();
  for (let i = 0; i < samples; i++) collector.add(faceOf(at(i)));
  return collector;
}

describe('Baseline', () => {
  it('falls back to the generic face of the original', () => {
    const base = Baseline.from(null);
    expect(base.generic).toBe(true);
    expect(base.neutralTurn).toBe(0);
    expect(base.z('jawOpen', 0.29)).toBeCloseTo((0.29 - 0.08) / 0.035, 6);
    expect(base.z('noseSneerLeft', 0.1)).toBeCloseTo((0.1 - 0.03) / 0.035, 6);
    expect(base.z('mouthPucker', 0.09)).toBeCloseTo((0.09 - 0.02) / 0.035, 6);
  });

  it('counts sigmas above the stored face', () => {
    const base = Baseline.from({ version: 1, made: 'x', samples: 44, mean: { jawOpen: 0.1, eyeSquintLeft: 0.3, turn_signed: 0.04 }, sigma: { jawOpen: 0.02 } });
    expect(base.generic).toBe(false);
    expect(base.neutralTurn).toBeCloseTo(0.04);
    expect(base.z('jawOpen', 0.2)).toBeCloseTo(5);
    // No sigma stored: the widest one, as in the original.
    expect(base.z('eyeSquintLeft', 0.38)).toBeCloseTo(1);
    // A channel the calibration never saw uses the generic face.
    expect(base.z('browDownLeft', 0.13)).toBeCloseTo((0.13 - 0.06) / 0.035);
  });

  it('ignores a stored face it cannot read', () => {
    expect(Baseline.from({ version: 2, mean: { jawOpen: 1 } } as unknown as StoredBaseline).generic).toBe(true);
    expect(Baseline.from({ version: 1, made: '', samples: 0, mean: {}, sigma: {} }).generic).toBe(true);
    expect(Baseline.from({ version: 1 } as unknown as StoredBaseline).generic).toBe(true);
  });
});

describe('BaselineCollector', () => {
  it('learns mean and standard deviation, with the limits of the original', () => {
    const stored = calibrate((i) => ({ turn: i % 2 ? 0.05 : 0.01, shapes: { jawOpen: i % 2 ? 0.1 : 0.02, mouthPucker: 0.05, browInnerUp: i % 2 ? 0.4 : 0 } })).finish(NOW)!;
    expect(stored.version).toBe(1);
    expect(stored.samples).toBe(60);
    expect(stored.made).toBe('2026-12-22T10:00:00.000Z');
    expect(stored.mean.jawOpen).toBeCloseTo(0.06, 5);
    expect(stored.sigma.jawOpen).toBeCloseTo(0.04, 5);
    expect(stored.sigma.mouthPucker).toBe(0.015);
    expect(stored.sigma.browInnerUp).toBe(0.08);
    expect(stored.mean.turn_signed).toBeCloseTo(0.03, 4);
    expect(stored.sigma.turn_signed).toBeCloseTo(0.02, 4);
    expect(Baseline.from(stored).neutralTurn).toBeCloseTo(0.03, 4);
  });

  it('needs enough frames', () => {
    expect(calibrate(() => ({}), 29).finish(NOW)).toBeNull();
    expect(calibrate(() => ({}), 30).finish(NOW)).not.toBeNull();
  });

  it('warns about an open mouth and a moving head', () => {
    expect(calibrate(() => ({})).warnings()).toEqual([]);
    expect(calibrate(() => ({ shapes: { jawOpen: 0.5 } })).warnings()).toEqual([expect.stringMatching(/mouth/)]);
    expect(calibrate((i) => ({ turn: i % 2 ? 0.15 : -0.05 })).warnings()).toEqual([expect.stringMatching(/head moved/)]);
    expect(calibrate((i) => ({ nod: i % 2 ? 0.15 : -0.05 })).warnings()).toEqual([expect.stringMatching(/head moved/)]);
  });

  it('says nothing about brows and nose, which no gesture depends on', () => {
    // From a camera that looks up at a face, relaxed brows seem raised by 0.24 to 0.31 and by up to 0.9 now and then.
    const fromBelow = calibrate((i) => ({ shapes: { browInnerUp: 0.4, ...both('browOuterUp', i % 5 ? 0.31 : 0.9), ...both('noseSneer', 0.2) } }));
    expect(fromBelow.warnings()).toEqual([]);
  });
});
