import { describe, expect, it } from 'vitest';
import { asksForLess } from '../../../src/page/constraints.ts';

const NOW = { width: 1280, height: 720, frameRate: 30.0003, aspectRatio: 1280 / 720 };

describe('asksForLess', () => {
  it.each<[string, MediaTrackConstraints | undefined, boolean]>([
    ['a smaller width', { width: 320 }, true],
    ['a smaller ideal height', { height: { ideal: 180 } }, true],
    ['an upper limit below', { width: { min: 160, max: 640 } }, true],
    ['fewer pictures a second', { frameRate: { exact: 10 } }, true],
    ['another shape', { aspectRatio: 1 }, true],
    ['a smaller size among the advanced wishes', { advanced: [{ width: 320 }] }, true],
    ['the same size and rate', { width: 1280, height: 720, frameRate: 30, aspectRatio: 16 / 9 }, false],
    ['a larger size', { width: { ideal: 1920 }, height: { ideal: 1080 } }, false],
    ['an upper limit above', { width: { max: 1920 } }, false],
    ['only a lower limit', { width: { min: 320 } }, false],
    ['nothing about the picture', { deviceId: 'x' }, false],
    ['nothing at all', undefined, false],
  ])('%s', (_, wanted, less) => {
    expect(asksForLess(wanted, NOW)).toBe(less);
  });

  it('knows nothing to compare with when the camera does not say what it delivers', () => {
    expect(asksForLess({ width: 320, aspectRatio: 1 }, {})).toBe(false);
  });
});
