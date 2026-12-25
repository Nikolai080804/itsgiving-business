/**
 * Runs in the page. Plays the party over real pictures, frame by frame at 30 a second, with the face
 * and the outline that the real models find, looked at as often as in a call.
 */
import { anchorsOf } from '../../src/core/geometry.ts';
import { MediaPipeDetector } from '../../src/engine/detector.ts';
import { CanvasRenderer } from '../../src/engine/draw/renderer.ts';
import type { ActiveScene, DrawnEffect, EffectScene } from '../../src/engine/draw/types.ts';
import { browserCodec } from '../../src/engine/decode.ts';

export interface PartyOptions {
  effect: DrawnEffect;
  /** Pictures of the film, or one still that is shown all the time. */
  pictures: string[];
  /** Milliseconds of the showing that are kept, one picture each. */
  moments: number[];
  /** When in the film the showing starts. */
  startMs: number;
  lastsMs: number;
  seed: number;
  card: boolean;
  outline: boolean;
  mirrored: boolean;
  slowIsFine: boolean;
}

export interface PartyResult {
  pictures: string[];
  log: string[];
  /** Milliseconds per picture, everything finished: with the scene, and a picture without one. */
  ms: { party: number; first: number; plain: number };
  card: string;
}

declare global {
  interface Window {
    party: (o: PartyOptions) => Promise<PartyResult>;
  }
}

const STEP = 1000 / 30;
const LOOK_EVERY = 5;

window.party = async (o) => {
  const log: string[] = [];
  const renderer = new CanvasRenderer({ resolveUrl: (path) => (path.startsWith('pack/') ? `/${path}` : `/public/${path}`), slowIsFine: o.slowIsFine, onError: (e) => log.push(`ERROR ${String(e)}`) });
  await renderer.init();
  const load = async (url: string): Promise<ImageBitmap> => createImageBitmap(await (await fetch(url)).blob());
  const detector = new MediaPipeDetector((path) => `/ext/${path}`);
  await detector.load();
  await new Promise((done) => setTimeout(done, 1500)); // the outline model comes last

  const dance = o.card ? await fetch('/memes/leo-dance.webp') : null;
  const card = dance?.ok ? await browserCodec.picture(await dance.blob()) : null;
  const scene: EffectScene = { type: 'effect', effect: o.effect, params: {}, memory: {}, ...(card && { frames: card.frames, delays: card.delays }) };

  const cache = new Map<string, ImageBitmap>();
  const at = async (ms: number): Promise<ImageBitmap> => {
    const url = o.pictures[Math.min(o.pictures.length - 1, Math.max(0, Math.round((ms + o.startMs) / STEP)))]!;
    if (!cache.has(url)) {
      if (cache.size > 6) for (const [old, image] of [...cache].slice(0, 3)) (image.close(), cache.delete(old));
      cache.set(url, await load(url));
    }
    return cache.get(url)!;
  };

  const pictures: string[] = [];
  const wanted = new Set(o.moments.map((m) => Math.round(m / STEP)));
  const last = Math.max(...wanted);
  const verdicts: string[] = [];
  let anchors = anchorsOf(detector.look(await at(0), 1, { face: true, hands: false, body: false }));
  for (let i = 0; i <= last; i++) {
    const elapsed = i * STEP;
    const frame = await at(elapsed);
    const active: ActiveScene[] = [{ scene, elapsed, remaining: o.lastsMs - elapsed, seed: o.seed }];
    if (i % LOOK_EVERY === 0) {
      anchors = anchorsOf(detector.look(frame, 100 + elapsed, { face: true, hands: false, body: false }));
      if (o.outline && renderer.needsPerson(active)) {
        detector.person(frame, 101 + elapsed, (data, w, h) => renderer.setMask(data, w, h));
        const v = renderer.verdict;
        verdicts.push(`${Math.round(elapsed)}:${v.good ? 'ok' : 'no'} f${v.face.toFixed(2)} b${v.below.toFixed(2)} w${v.whole.toFixed(2)} u${v.unsure.toFixed(2)} m${v.moved.toFixed(2)}`);
      }
    }
    let out = renderer.compose(frame, active, anchors);
    if (o.mirrored) {
      out.close();
      out = renderer.composeMirrored(frame, active, anchors);
    }
    if (wanted.has(i)) {
      const c = new OffscreenCanvas(out.width, out.height);
      c.getContext('2d')?.drawImage(out, 0, 0);
      const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.93 })).arrayBuffer());
      let text = '';
      for (let k = 0; k < bytes.length; k += 8192) text += String.fromCharCode(...bytes.subarray(k, k + 8192));
      pictures.push(btoa(text));
    }
    out.close();
  }
  log.push(...verdicts);

  // Time: a run of pictures from the thick of it, then one pixel is read, which waits for all of them.
  const probe = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
  const frame = await at(1500);
  const run = (count: number, scenes: (k: number) => ActiveScene[]): number => {
    const started = performance.now();
    for (let k = 0; k < count; k++) {
      const out = renderer.compose(frame, scenes(k), anchors);
      probe.drawImage(out, 0, 0, 1, 1);
      out.close();
    }
    probe.getImageData(0, 0, 1, 1);
    return (performance.now() - started) / count;
  };
  const again: EffectScene = { ...scene, memory: {} };
  const party = (k: number): ActiveScene[] => [{ scene: again, elapsed: 1000 + k * STEP, remaining: 7000 - k * STEP, seed: 77 }];
  run(5, () => []);
  const plain = run(60, () => []);
  const first = run(1, party);
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = info ? String(gl?.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'none';
  return { pictures, log, ms: { party: run(90, (k) => party(k + 1)), first, plain }, card: name };
};
