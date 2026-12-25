import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRenderer } from '../../../src/engine/draw/renderer.ts';
import { clearSprites } from '../../../src/engine/draw/sprites.ts';
import type { ActiveScene, EffectScene, MemeScene, Scene } from '../../../src/engine/draw/types.ts';
import type { DrawnEffect, FilmScene } from '../../../src/engine/draw/types.ts';

/** A canvas that draws nothing but notes the calls, enough to test what the renderer decides. */
class FakeContext {
  calls: string[] = [];
  texts: string[] = [];
  font = '';
  globalAlpha = 1;
  constructor(readonly canvas: FakeCanvas) {
    return new Proxy(this, {
      get: (target, key: string) => {
        if (key in target) return target[key as keyof FakeContext];
        if (key === 'measureText') return (text: string) => ({ width: text.length * 50 });
        // Gradients and pixel buffers are handed back to the drawing code, so they must exist.
        if (/^create(Linear|Radial|Conic)Gradient$/.test(key)) return () => ({ addColorStop: () => {} });
        if (key === 'getImageData') return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
        if (key === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
        return (...args: unknown[]) => {
          if (key === 'fillText') target.texts.push(String(args[0]));
          if (args[0] instanceof FakeBitmap && args[0].broken) throw new Error('bitmap is closed');
          target.calls.push(`${key}(${args.map((a) => (typeof a === 'number' ? a.toFixed(2) : (a as object)?.constructor?.name)).join()})`);
        };
      },
    });
  }
}
class FakeCanvas {
  ctx: FakeContext | null = null;
  constructor(public width: number, public height: number) {
    canvases.push(this);
  }
  getContext(): FakeContext {
    return (this.ctx ??= new FakeContext(this));
  }
  transferToImageBitmap(): FakeBitmap {
    return new FakeBitmap(this.width, this.height);
  }
}
class FakeBitmap {
  broken = false;
  constructor(public width: number, public height: number) {}
  close(): void {}
}

let canvases: FakeCanvas[] = [];
beforeEach(() => {
  canvases = [];
  clearSprites();
  vi.stubGlobal('OffscreenCanvas', FakeCanvas);
  vi.stubGlobal('ImageData', class { data: Uint8ClampedArray; constructor(w: number, h: number) { this.data = new Uint8ClampedArray(w * h * 4); } });
});
afterEach(() => vi.unstubAllGlobals());

const bitmap = (w = 800, h = 600): ImageBitmap => new FakeBitmap(w, h) as unknown as ImageBitmap;
const frame = bitmap(1280, 720);
const anchors = { ts: 0, face: { x: 0.4, y: 0.2, w: 0.15, h: 0.35 } };
const show = (scene: Scene, elapsed = 700, seed = 5, remaining = 2000): ActiveScene => ({ scene, elapsed, remaining, seed });
const effect = (id: DrawnEffect): EffectScene => ({ type: 'effect', effect: id, params: {}, memory: {} });
const meme = (): MemeScene => ({ type: 'meme', layout: 'side', frames: [bitmap()], delays: [0], caption: 'SOLD', captionRoom: 0.36 });
const film = (): FilmScene => ({ type: 'film', text: 'Lunch is for wimps.', name: 'Gordon Gekko', film: 'Wall Street, 1987' });
/** Every text written on any canvas, sprites included. */
const written = (): string => canvases.flatMap((one) => one.ctx?.texts ?? []).join(' ');

const ALL: Scene[] = [
  meme(),
  { ...meme(), layout: 'face' },
  { ...meme(), layout: 'lower' },
  { ...meme(), layout: 'full', frames: [bitmap(), bitmap()], delays: [100, 100] },
  { ...meme(), caption: 'SOLD|OUT', captionRoom: 0.25 },
  film(),
  ...(['meeting-cost', 'party', 'rainbow'] as const).map(effect),
];

describe('renderer', () => {
  it('draws every scene at every moment without an error, also without a face', () => {
    const errors: unknown[] = [];
    const renderer = createRenderer({ onError: (e) => errors.push(e) });
    renderer.setMask(new Float32Array(16 * 9).fill(1), 16, 9);
    ALL.forEach((scene, i) => {
      for (const t of [0, 40, 200, 460, 900, 1500, 2600]) {
        const at = t < 200 ? { ts: t, face: null } : anchors;
        const scenes = [show(scene, t, i + 0.5, 3000 - t)];
        const out = renderer.compose(frame, scenes, at);
        expect([out.width, out.height]).toEqual([1280, 720]);
        renderer.composeMirrored(frame, scenes, at);
      }
    });
    expect(errors).toEqual([]);
  });

  it('shows the picture an effect brings along, and does without it', () => {
    class Dancer extends FakeBitmap {}
    const picture = new Dancer(340, 282) as unknown as ImageBitmap;
    const drawn = (scene: Scene): number => {
      const errors: unknown[] = [];
      const renderer = createRenderer({ onError: (e) => errors.push(e) });
      canvases = [];
      renderer.compose(frame, [show(scene, 1500, 5, 5000)], anchors);
      expect(errors).toEqual([]);
      return canvases.flatMap((one) => one.ctx?.calls ?? []).filter((call) => call.startsWith('drawImage(Dancer')).length;
    };
    expect(drawn(effect('party'))).toBe(0);
    expect(drawn({ ...effect('party'), frames: [picture], delays: [40] })).toBe(1);
    // Closed too early or broken: the scene goes, the camera picture stays.
    (picture as unknown as FakeBitmap).broken = true;
    expect(() => createRenderer().compose(frame, [show({ ...effect('party'), frames: [picture], delays: [40] }, 1500)], anchors)).not.toThrow();
  });

  it('draws the same thing twice for the same moment', () => {
    for (const scene of ALL) {
      const run = (): string[] => {
        clearSprites();
        canvases = [];
        const renderer = createRenderer();
        const copy = scene.type === 'effect' ? { ...scene, memory: {} } : scene;
        for (const t of [0, 300, 600]) renderer.compose(frame, [show(copy, t, 77)], anchors);
        return canvases[0]?.ctx?.calls ?? [];
      };
      const first = run();
      expect(first.length).toBeGreaterThan(3);
      expect(run()).toEqual(first);
    }
  });

  it('drops a scene that fails, keeps the others and tells once', () => {
    const errors: unknown[] = [];
    const renderer = createRenderer({ onError: (e) => errors.push(e) });
    const broken = meme();
    (broken.frames[0] as unknown as FakeBitmap).broken = true;
    const scenes = [show(broken, 700, 1), show(effect('rainbow'), 700, 2)];
    expect(renderer.compose(frame, scenes, anchors).width).toBe(1280);
    renderer.composeMirrored(frame, scenes, anchors);
    renderer.compose(frame, [show(broken, 740, 1), show(effect('rainbow'), 740, 2)], anchors);
    expect(errors).toHaveLength(1);
    // A new showing gets a new chance.
    renderer.compose(frame, [show(broken, 100, 9)], anchors);
    expect(errors).toHaveLength(2);
  });

  it('survives a listener that throws', () => {
    const renderer = createRenderer({
      onError: () => {
        throw new Error('no');
      },
    });
    const broken = meme();
    (broken.frames[0] as unknown as FakeBitmap).broken = true;
    expect(() => renderer.compose(frame, [show(broken)], anchors)).not.toThrow();
  });

  it('asks for the person only where something goes behind them', () => {
    const renderer = createRenderer();
    expect(renderer.needsPerson([show(meme()), show(film()), show(effect('meeting-cost'))])).toBe(false);
    expect(renderer.needsPerson([])).toBe(false);
    for (const id of ['party', 'rainbow'] as const) expect(renderer.needsPerson([show(effect(id))])).toBe(true);
  });
});

describe('film scene', () => {
  const draw = (elapsed: number, mirrored = false): string => {
    const errors: unknown[] = [];
    const renderer = createRenderer({ onError: (e) => errors.push(e) });
    const scenes = [show(film(), elapsed, 5, 3000)];
    if (mirrored) renderer.composeMirrored(frame, scenes, anchors);
    else renderer.compose(frame, scenes, anchors);
    expect(errors).toEqual([]);
    return written();
  };

  it('writes the line as a subtitle, with the name of the character and the film', () => {
    const text = draw(2000);
    expect(text).toContain('Lunch is for wimps.');
    expect(text).toContain('GORDON GEKKO');
    expect(text).toContain('Wall Street, 1987');
  });

  it('writes the same in the mirrored preview', () => {
    const text = draw(2000, true);
    expect(text).toContain('Lunch is for wimps.');
    expect(text).toContain('GORDON GEKKO');
  });
});
