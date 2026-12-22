import { describe, expect, it } from 'vitest';
import { bingoSpot } from '../../../src/engine/draw/bingo.ts';
import {
  facePx,
  fillFrame,
  flip,
  headOf,
  overlaps,
  placeLower,
  placeNearHead,
  placeOnFace,
  planQuote,
  quadrantOf,
  roomierSide,
  rotatedSize,
} from '../../../src/engine/draw/layout.ts';
import type { Rect, Side } from '../../../src/engine/draw/layout.ts';
import { rand } from '../../../src/engine/draw/motion.ts';

const FRAMES: [number, number][] = [
  [1280, 720],
  [1920, 1080],
  [640, 480],
  [640, 360],
  [720, 720],
  [720, 1280],
];
const DEG = Math.PI / 180;

interface Case {
  w: number;
  h: number;
  face: Rect;
  aspect: number;
  tilt: number;
  side: Side;
}

/** Faces between a fifth and three fifths of the picture height, anywhere they fit. */
function* cases(count: number): Generator<Case> {
  for (let i = 0; i < count; i++) {
    const r = (k: number): number => rand(i, k);
    const [w, h] = FRAMES[i % FRAMES.length] ?? [1280, 720];
    const fh = Math.min(h, w) * (0.2 + 0.4 * r(1));
    const fw = fh * (0.65 + 0.2 * r(2));
    const face = { x: (w - fw) * r(3), y: (h - fh) * r(4), w: fw, h: fh };
    yield { w, h, face, aspect: 0.5 + 1.9 * r(5), tilt: (r(6) * 6 - 3) * DEG, side: r(7) < 0.5 ? 'left' : 'right' };
  }
}

/** Upright box around a tilted picture. */
function outer(r: Rect, tilt: number): Rect {
  const size = rotatedSize(r.w, r.h, tilt);
  return { x: r.x + (r.w - size.w) / 2, y: r.y + (r.h - size.h) / 2, ...size };
}

const inside = (r: Rect, w: number, h: number): boolean =>
  r.x >= -0.01 && r.y >= -0.01 && r.x + r.w <= w + 0.01 && r.y + r.h <= h + 0.01;

const shrunk = (r: Rect): Rect => ({ x: r.x + 0.01, y: r.y + 0.01, w: r.w - 0.02, h: r.h - 0.02 });

describe('placeNearHead', () => {
  it('never covers the face and never leaves the picture', () => {
    for (const c of cases(3000)) {
      const { rect } = placeNearHead({ ...c, maxH: c.h * 0.62, taste: { beside: 1, upper: 0.85, lower: 0.72 } });
      const box = outer(rect, c.tilt);
      expect(inside(box, c.w, c.h), JSON.stringify(c)).toBe(true);
      expect(overlaps(shrunk(box), c.face), JSON.stringify(c)).toBe(false);
      expect(rect.h).toBeLessThanOrEqual(c.h * 0.62 + 0.01);
    }
  });

  it('keeps the shape of the picture', () => {
    for (const c of cases(200)) {
      const { rect } = placeNearHead({ ...c, maxH: c.h * 0.62, taste: { beside: 1, upper: 0.85, lower: 0.72 } });
      if (rect.h > 1) expect(rect.w / rect.h).toBeCloseTo(c.aspect, 3);
    }
  });

  it('is large next to a person sitting as people do in a call', () => {
    const face = { x: 520, y: 150, w: 200, h: 260 };
    const { rect, spot } = placeNearHead({ face, w: 1280, h: 720, aspect: 1.33, maxH: 446, side: 'right', taste: { beside: 1, upper: 0.85, lower: 0.72 } });
    expect(spot).toBe('beside');
    expect(rect.h).toBeGreaterThan(720 * 0.45);
  });

  it('stays where it is while the head only moves a little', () => {
    const base = { w: 1280, h: 720, aspect: 1.2, maxH: 446, side: 'left' as Side, taste: { beside: 1, upper: 0.85, lower: 0.72 } };
    let previous = placeNearHead({ ...base, face: { x: 560, y: 160, w: 190, h: 250 } });
    for (let i = 0; i < 60; i++) {
      const face = { x: 560 + Math.sin(i) * 60, y: 160 + Math.cos(i) * 40, w: 190, h: 250 };
      const next = placeNearHead({ ...base, face, previous });
      expect([next.side, next.spot]).toEqual([previous.side, previous.spot]);
      previous = next;
    }
  });
});

describe('other places', () => {
  it('a picture on the face covers the middle of it and stays in the picture', () => {
    for (const c of cases(1000)) {
      const box = outer(placeOnFace(c.face, c.aspect, c.tilt, c.w, c.h), c.tilt);
      expect(inside(box, c.w, c.h)).toBe(true);
      const cx = c.face.x + c.face.w / 2;
      const cy = c.face.y + c.face.h / 2;
      expect(cx > box.x && cx < box.x + box.w && cy > box.y && cy < box.y + box.h, JSON.stringify(c)).toBe(true);
    }
  });

  it('the bottom third is only used when the face is above it', () => {
    let used = 0;
    for (const c of cases(1000)) {
      const rect = placeLower(c.face, c.aspect, c.tilt, c.w, c.h);
      if (!rect) continue;
      used++;
      const box = outer(rect, c.tilt);
      expect(inside(box, c.w, c.h)).toBe(true);
      expect(overlaps(shrunk(box), c.face)).toBe(false);
      expect(box.y).toBeGreaterThan(c.h * 0.57);
    }
    expect(used).toBeGreaterThan(200);
  });

  it('the bingo card leaves the face alone', () => {
    for (const c of cases(500)) {
      const spot = bingoSpot(c.face, c.w, c.h, 0);
      expect(inside(spot, c.w, c.h)).toBe(true);
      expect(overlaps(shrunk(spot), c.face)).toBe(false);
    }
  });

  it('the quote card leaves the face alone whenever there is room below or beside it', () => {
    for (const c of cases(2000)) {
      const { card } = planQuote(c.face, c.w, c.h);
      expect(inside(card, c.w, c.h)).toBe(true);
      const u = Math.min(c.h, c.w * 0.75);
      const below = c.h - (c.face.y + c.face.h);
      const beside = Math.max(c.face.x, c.w - c.face.x - c.face.w);
      if (below > u * 0.36 || beside > u * 0.72) expect(overlaps(shrunk(card), c.face), JSON.stringify(c)).toBe(false);
    }
  });

  it('fills the frame or shows the picture whole', () => {
    for (const c of cases(500)) {
      const { image, seen, bars } = fillFrame(c.aspect, c.w, c.h);
      expect(image.w / image.h).toBeCloseTo(c.aspect, 3);
      expect(inside(seen, c.w, c.h)).toBe(true);
      if (bars) expect(inside(image, c.w, c.h)).toBe(true);
      else {
        expect(image.w).toBeGreaterThanOrEqual(c.w - 0.01);
        expect(image.h).toBeGreaterThanOrEqual(c.h - 0.01);
      }
    }
    expect(fillFrame(16 / 9 + 0.1, 1280, 720, false).bars).toBe(true);
    expect(fillFrame(16 / 9, 1280, 720, false).bars).toBe(false);
  });
});

describe('small helpers', () => {
  it('guesses a face where none is seen and cuts a real one to the picture', () => {
    expect(inside(facePx(null, 1280, 720), 1280, 720)).toBe(true);
    expect(facePx({ x: -0.1, y: 0.2, w: 0.3, h: 0.3 }, 1000, 500)).toEqual({ x: 0, y: 100, w: expect.closeTo(200, 6), h: 150 });
  });

  it('the head is larger than the face', () => {
    const face = { x: 100, y: 100, w: 100, h: 130 };
    const head = headOf(face);
    expect(head.x < 100 && head.y < 100 && head.x + head.w > 200 && head.y + head.h >= 230).toBe(true);
  });

  it('picks the side with more room, and the coin when it is even', () => {
    expect(roomierSide({ x: 100, y: 0, w: 200, h: 200 }, 1280, 0)).toBe('right');
    expect(roomierSide({ x: 900, y: 0, w: 200, h: 200 }, 1280, 0.9)).toBe('left');
    expect(roomierSide({ x: 540, y: 0, w: 200, h: 200 }, 1280, 0.2)).toBe('left');
    expect(roomierSide({ x: 540, y: 0, w: 200, h: 200 }, 1280, 0.8)).toBe('right');
  });

  it('flipping twice changes nothing', () => {
    const r = { x: 12, y: 3, w: 100, h: 50 };
    expect(flip(flip(r, 640), 640)).toEqual(r);
  });

  it('knows the BCG matrix: high market share is on the left', () => {
    expect(quadrantOf(0.2, 0.2, null)).toBe('star');
    expect(quadrantOf(0.8, 0.2, null)).toBe('question');
    expect(quadrantOf(0.2, 0.8, null)).toBe('cow');
    expect(quadrantOf(0.8, 0.8, null)).toBe('dog');
    // Near a line the last quadrant stays.
    expect(quadrantOf(0.52, 0.2, 'star')).toBe('star');
    expect(quadrantOf(0.48, 0.2, 'question')).toBe('question');
    expect(quadrantOf(0.56, 0.2, 'star')).toBe('question');
  });
});
