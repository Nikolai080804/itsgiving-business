import { describe, expect, it } from 'vitest';
import { anchorsOf } from '../../../src/core/geometry.ts';
import { EMPTY, FAR, NEAR, frameOf } from '../../fixtures/people.ts';

describe('anchorsOf', () => {
  it('gives the place of the face as shares of the picture', () => {
    for (const view of [NEAR, FAR]) {
      const a = anchorsOf(frameOf({}, { ...view, ts: 42 }));
      expect(a.ts).toBe(42);
      expect(a.face!.w).toBeCloseTo(view.fw! / 1280, 2);
      expect(a.face!.x + a.face!.w / 2).toBeCloseTo(0.5, 2);
    }
  });

  it('is empty for an empty picture', () => {
    expect(anchorsOf(frameOf(EMPTY))).toEqual({ ts: 0, face: null });
  });
});
