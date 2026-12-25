import { describe, expect, it } from 'vitest';
import { Trust } from '../../../src/engine/draw/trust.ts';

const [W, H] = [256, 144];
const face = { x: 0.42, y: 0.2, w: 0.16, h: 0.36 };

type Shape = (x: number, y: number) => number;
const head: Shape = (x, y) => (Math.hypot((x - 0.5) / 0.1, (y - 0.36) / 0.24) < 1 ? 1 : 0);
/** Head, neck and shoulders down to the lower edge. */
const sitting: Shape = (x, y) => Math.max(head(x, y), y > 0.52 && Math.abs(x - 0.5) < Math.min(0.32, 0.06 + (y - 0.52) * 1.8) ? 1 : 0);

const mask = (shape: Shape, shift = 0): Float32Array => Float32Array.from({ length: W * H }, (_, i) => shape((i % W) / W - shift, Math.floor(i / W) / H));
const after = (shapes: Float32Array[], where: typeof face | null = face): Trust => {
  const trust = new Trust();
  for (const one of shapes) trust.see(one, W, H, where);
  return trust;
};
const times = (n: number, one: Float32Array): Float32Array[] => Array.from({ length: n }, () => one);

describe('trust in the outline of the person', () => {
  it('needs a few good looks in a row', () => {
    expect(after(times(3, mask(sitting))).earned).toBe(false);
    expect(after(times(6, mask(sitting))).earned).toBe(true);
  });

  it('is gone after one bad look, and after a pause', () => {
    const trust = after(times(6, mask(sitting)));
    trust.see(mask(head), W, H, face);
    expect(trust.earned).toBe(false);
    const other = after(times(6, mask(sitting)));
    other.forget();
    expect(other.earned).toBe(false);
  });

  it.each<[string, Float32Array[]]>([
    ['a head without a body, as in a dark room', times(8, mask(head))],
    ['a body in pieces', times(8, mask((x, y) => (y > 0.62 && y < 0.8 ? 0 : sitting(x, y))))],
    ['somebody else at the side', times(8, mask((x, y) => (x > 0.86 && y > 0.2 ? 1 : sitting(x, y))))],
    ['a model that cannot decide', times(8, mask((x, y) => sitting(x, y) * 0.6))],
    ['the whole picture', times(8, mask(() => 1))],
    ['nothing', times(8, mask(() => 0))],
    ['an outline that jumps', Array.from({ length: 8 }, (_, i) => mask(sitting, i % 2 ? 0.09 : 0))],
  ])('does not trust %s', (_, looks) => {
    expect(after(looks).earned).toBe(false);
  });

  it('trusts nothing without a face', () => {
    expect(after(times(8, mask(sitting)), null).earned).toBe(false);
  });
});
