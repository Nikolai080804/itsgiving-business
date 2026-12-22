import { describe, expect, it } from 'vitest';
import { frameAt, outBack, pop, rand, tiltOf } from '../../../src/engine/draw/motion.ts';
import { glide } from '../../../src/engine/draw/pass.ts';
import { maskToAlpha } from '../../../src/engine/draw/person.ts';
import { mirrorAnchors } from '../../../src/engine/draw/renderer.ts';

describe('stable randomness', () => {
  it('gives the same number for the same showing', () => {
    expect(rand(42, 7)).toBe(rand(42, 7));
    expect(tiltOf(0.123)).toBe(tiltOf(0.123));
  });

  it('works with fractions, small and large seeds, and spreads evenly', () => {
    for (const seed of [0.1234, 3, 1_766_400_000_123, -5]) {
      const values = Array.from({ length: 2000 }, (_, i) => rand(seed, i));
      expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...values)).toBeLessThan(1);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      expect(Math.abs(mean - 0.5)).toBeLessThan(0.04);
    }
    expect(rand(0.1, 0)).not.toBe(rand(0.2, 0));
  });

  it('tilts by one to three degrees', () => {
    for (let i = 0; i < 200; i++) {
      const degrees = Math.abs(tiltOf(i) * 180) / Math.PI;
      expect(degrees).toBeGreaterThanOrEqual(1);
      expect(degrees).toBeLessThanOrEqual(3);
    }
  });
});

describe('movement', () => {
  it('pops in with a slight overshoot and is gone at the end', () => {
    expect(pop(0, Infinity).alpha).toBe(0);
    expect(pop(1000, Infinity)).toEqual({ scale: 1, alpha: 1 });
    const peak = Math.max(...Array.from({ length: 230 }, (_, i) => pop(i, Infinity).scale));
    expect(peak).toBeGreaterThan(1.01);
    expect(peak).toBeLessThan(1.1);
    expect(pop(1000, 0).alpha).toBe(0);
    expect(outBack(0)).toBeCloseTo(0, 9);
  });

  it('picks the frame of an animation by time', () => {
    const delays = [100, 200, 50];
    expect([0, 99, 100, 299, 300, 349, 350].map((t) => frameAt(delays, t))).toEqual([0, 0, 1, 1, 2, 2, 0]);
    expect(frameAt([], 500)).toBe(0);
    expect(frameAt([0, 0], 150)).toBe(1);
  });

  it('follows over time, and the second pass of a frame sees the same place', () => {
    const memo = {};
    expect(glide(memo, 'a', [0], 0, 100)).toEqual([0]);
    const [first = 0] = glide(memo, 'a', [10], 50, 100);
    expect(first).toBeGreaterThan(3);
    expect(first).toBeLessThan(5);
    expect(glide(memo, 'a', [10], 50, 100)).toEqual([first]);
    expect(glide(memo, 'a', [10], 5000, 100)[0]).toBeCloseTo(10, 3);
  });

  it('ignores trembling inside the dead zone', () => {
    const memo = {};
    glide(memo, 'a', [100], 0, 100, 20);
    expect(glide(memo, 'a', [110], 100, 100, 20)).toEqual([100]);
    expect(glide(memo, 'a', [140], 200, 100, 20)[0]).toBeGreaterThan(100);
  });
});

describe('person and mirror', () => {
  it('turns confidence into opacity with a soft edge', () => {
    const out = new Uint8ClampedArray(12);
    maskToAlpha(new Float32Array([0, 0.6, 1]), new Float32Array(3), out, 1);
    expect(out[3]).toBe(0);
    expect(out[7]).toBeGreaterThan(80);
    expect(out[7]).toBeLessThan(175);
    expect(out[11]).toBe(255);
  });

  it('leaves no ghost where an arm was', () => {
    const memory = new Float32Array([1]);
    const out = new Uint8ClampedArray(4);
    maskToAlpha(new Float32Array([0]), memory, out);
    expect(out[3]).toBe(0);
  });

  it('mirrors the face and keeps the time', () => {
    const a = mirrorAnchors({ ts: 1, face: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 } });
    expect(a.face?.x).toBeCloseTo(0.6, 9);
    expect(a.face).toMatchObject({ y: 0.2, w: 0.3, h: 0.4 });
    expect(a.ts).toBe(1);
    expect(mirrorAnchors({ ts: 2, face: null })).toEqual({ ts: 2, face: null });
  });
});
