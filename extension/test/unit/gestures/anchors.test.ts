import { describe, expect, it } from 'vitest';
import { anchorsOf } from '../../../src/core/geometry.ts';
import { EMPTY, FAR, NEAR, frameOf } from '../../fixtures/people.ts';
import { POSES } from '../../fixtures/poses.ts';
import type { PoseSpec } from '../../fixtures/people.ts';

describe('anchorsOf', () => {
  it('gives places as shares of the picture', () => {
    for (const view of [NEAR, FAR]) {
      const frame = frameOf(POSES.point_up as PoseSpec, { ...view, ts: 42 });
      const a = anchorsOf(frame);
      expect(a.ts).toBe(42);
      expect(a.face!.w).toBeCloseTo(view.fw! / 1280, 2);
      expect(a.face!.x + a.face!.w / 2).toBeCloseTo(0.5, 2);
      expect(a.index!.x).toBeCloseTo(frame.hands[0]!.pts[8]!.x / 1280);
      expect(a.index!.y).toBeCloseTo(frame.hands[0]!.pts[8]!.y / 720);
      expect(a.palms).toHaveLength(1);
      expect(a.palms[0]!.x).toBeLessThan(0.5);
    }
  });

  it('follows the hand that points when there are two', () => {
    const [point] = (POSES.point_up as PoseSpec).hands!;
    const frame = frameOf({ hands: [{ side: 'Left', at: [1.2, 1.5], curl: 1 }, point!] });
    expect(anchorsOf(frame).index!.x).toBeCloseTo(frame.hands[1]!.pts[8]!.x / 1280);
  });

  it('is empty for an empty picture', () => {
    expect(anchorsOf(frameOf(EMPTY))).toEqual({ ts: 0, face: null, index: null, palms: [] });
  });
});
