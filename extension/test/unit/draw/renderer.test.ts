import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRenderer } from '../../../src/engine/draw/renderer.ts';
import { clearSprites } from '../../../src/engine/draw/sprites.ts';
import type { ActiveScene, EffectScene, MemeScene, Scene } from '../../../src/engine/draw/types.ts';
import type { EffectId } from '../../../src/core/types.ts';

/** A canvas that draws nothing but notes the calls, enough to test what the renderer decides. */
class FakeContext {
  calls: string[] = [];
  font = '';
  globalAlpha = 1;
  constructor(readonly canvas: FakeCanvas) {
    return new Proxy(this, {
      get: (target, key: string) => {
        if (key in target) return target[key as keyof FakeContext];
        if (key === 'measureText') return (text: string) => ({ width: text.length * 50 });
        return (...args: unknown[]) => {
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
const anchors = { ts: 0, face: { x: 0.4, y: 0.2, w: 0.15, h: 0.35 }, index: { x: 0.7, y: 0.4 }, palms: [{ x: 0.3, y: 0.7 }] };
const show = (scene: Scene, elapsed = 700, seed = 5, remaining = 2000): ActiveScene => ({ scene, elapsed, remaining, seed });
const effect = (id: EffectId): EffectScene => ({ type: 'effect', effect: id, params: {}, memory: {} });
const meme = (): MemeScene => ({ type: 'meme', layout: 'side', frames: [bitmap()], delays: [0], caption: 'SOLD', captionBoxes: [] });

const ALL: Scene[] = [
  meme(),
  { ...meme(), layout: 'face' },
  { ...meme(), layout: 'lower' },
  { ...meme(), layout: 'full', frames: [bitmap(), bitmap()], delays: [100, 100] },
  { ...meme(), captionBoxes: [{ x: 0.5, y: 0, w: 0.5, h: 0.5 }] },
  { type: 'quote', portrait: bitmap(960, 1280), text: 'Whatever it takes.', name: 'Mario Draghi', source: 'London, 2012' },
  { type: 'bingo', state: { words: 'abcdefghi'.split(''), hit: [true, true, true, ...Array<boolean>(6).fill(false)], line: [0, 1, 2] }, latest: 2 },
  ...(['money-rain', 'air-chart', 'breaking-news', 'bcg-matrix', 'meeting-cost', 'im-out'] as const).map(effect),
];

describe('renderer', () => {
  it('draws every scene at every moment without an error, also without a face', () => {
    const errors: unknown[] = [];
    const renderer = createRenderer({ onError: (e) => errors.push(e) });
    renderer.setMask(new Float32Array(16 * 9).fill(1), 16, 9);
    ALL.forEach((scene, i) => {
      for (const t of [0, 40, 200, 460, 900, 1500, 2600]) {
        const at = t < 200 ? { ts: t, face: null, index: null, palms: [] } : anchors;
        const scenes = [show(scene, t, i + 0.5, 3000 - t)];
        const out = renderer.compose(frame, scenes, at);
        expect([out.width, out.height]).toEqual([1280, 720]);
        renderer.composeMirrored(frame, scenes, at);
      }
    });
    expect(errors).toEqual([]);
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
    const scenes = [show(broken, 700, 1), show(effect('im-out'), 700, 2)];
    expect(renderer.compose(frame, scenes, anchors).width).toBe(1280);
    renderer.composeMirrored(frame, scenes, anchors);
    renderer.compose(frame, [show(broken, 740, 1), show(effect('im-out'), 740, 2)], anchors);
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
    expect(renderer.needsPerson([show(meme()), show(effect('meeting-cost'))])).toBe(false);
    expect(renderer.needsPerson([])).toBe(false);
    for (const id of ['money-rain', 'bcg-matrix', 'air-chart'] as const) expect(renderer.needsPerson([show(effect(id))])).toBe(true);
  });

  it('records the air chart once per moment, even when the frame is drawn twice', () => {
    const renderer = createRenderer();
    const scene = effect('air-chart');
    for (let t = 0; t <= 2000; t += 80) {
      const at = { ...anchors, index: { x: 0.5, y: 0.8 - t / 4000 } };
      const scenes = [show(scene, t, 3, 4000 - t)];
      renderer.compose(frame, scenes, at);
      renderer.composeMirrored(frame, scenes, at);
    }
    const points = scene.memory['points'] as { t: number; v: number }[];
    expect(points).toHaveLength(26);
    expect(points.every((p, i) => i === 0 || p.t > (points[i - 1]?.t ?? 0))).toBe(true);
    expect(points[25]?.v ?? 0).toBeGreaterThan((points[0]?.v ?? 1) + 0.3);
  });
});
