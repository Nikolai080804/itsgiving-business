import { describe, expect, it } from 'vitest';
import { bandsFor } from '../../../src/engine/draw/lettering.ts';
import { overlaps, type Rect } from '../../../src/engine/draw/layout.ts';

const [W, H] = [1280, 720];
/** A face with its chin at `chin`, both as shares of the height. */
const face = (top: number, chin: number, w = W, h = H): Rect => ({ x: w * 0.42, y: h * top, w: w * 0.16, h: h * (chin - top) });
const places = (caption: string, at: Rect, w = W, h = H) => bandsFor(caption, at, w, h).map((one) => [one.at, one.text]);

describe('where the words of a meme without a picture go', () => {
  it('puts them at the bottom', () => {
    expect(places('LOOKS GOOD TO ME', face(0.3, 0.65))).toEqual([['bottom', 'LOOKS GOOD TO ME']]);
  });

  it('gives two short sentences the top and the bottom, when there is room above the head', () => {
    expect(places('DID NOT READ. APPROVED.', face(0.35, 0.7))).toEqual([['top', 'DID NOT READ.'], ['bottom', 'APPROVED.']]);
    expect(places('DID NOT READ. APPROVED.', face(0.12, 0.5))).toEqual([['bottom', 'DID NOT READ. APPROVED.']]);
    expect(places('RUNWAY: 3 WEEKS', face(0.35, 0.7))).toHaveLength(1);
    expect(places('PASSED WITH 50.1 %', face(0.35, 0.7))).toHaveLength(1);
    expect(places('ONE|TWO', face(0.35, 0.7))).toEqual([['top', 'ONE'], ['bottom', 'TWO']]);
  });

  it('goes to the top when the chin hangs at the lower edge', () => {
    expect(places('NAILED IT', face(0.55, 0.96))).toEqual([['top', 'NAILED IT']]);
  });

  it('keeps off the face and inside the picture', () => {
    for (const [w, h] of [[W, H], [640, 480], [720, 1280]] as const) {
      for (const [top, chin] of [[0.1, 0.45], [0.2, 0.6], [0.3, 0.75], [0.45, 0.85]] as const) {
        const at = face(top, chin, w, h);
        for (const band of bandsFor('DID NOT READ. APPROVED.', at, w, h)) {
          expect(overlaps(band, at), `${w}x${h}, face ${top} to ${chin}`).toBe(false);
          expect(band.y).toBeGreaterThan(0);
          expect(band.y + band.h).toBeLessThan(h);
          expect(band.x).toBeGreaterThan(w * 0.05);
        }
      }
    }
  });
});
