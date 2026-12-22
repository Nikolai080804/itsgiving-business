import { describe, expect, it } from 'vitest';
import { Dwell } from '../../../src/core/gestures/motion.ts';

describe('Dwell', () => {
  it('counts how long something has been true', () => {
    const dwell = new Dwell();
    expect([0, 100, 200].map((ts) => dwell.ms('a', true, ts))).toEqual([0, 100, 200]);
    expect(dwell.ms('a', false, 300)).toBe(0);
    expect(dwell.ms('a', true, 400)).toBe(0);
  });

  it('starts again when nobody asked for a while, as when the head was out of the picture', () => {
    const dwell = new Dwell();
    dwell.ms('a', true, 0);
    expect(dwell.ms('a', true, 5000)).toBe(0);
    expect(dwell.ms('a', true, 5100)).toBe(100);
  });
});
