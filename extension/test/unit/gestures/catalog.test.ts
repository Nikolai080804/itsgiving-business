import { describe, expect, it } from 'vitest';
import { GESTURES } from '../../../src/core/gestures/catalog.ts';
import { POSES } from '../../fixtures/poses.ts';

describe('GESTURES', () => {
  it('lists every gesture once', () => {
    const ids = GESTURES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(Object.keys(POSES).sort());
  });

  it('explains each one in a short plain sentence', () => {
    for (const g of GESTURES) {
      expect(g.how, g.id).toMatch(/^[A-Z].{8,110}\.$/);
      expect(g.how + g.label, g.id).not.toMatch(/[–—!]| - /);
      expect(g.label, g.id).toMatch(/^[A-Z]/);
      expect(g.holdMs, g.id).toBeGreaterThan(0);
    }
  });
});
