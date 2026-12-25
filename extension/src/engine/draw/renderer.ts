import type { Anchors, Box } from '../../shared/protocol.ts';
import type { ActiveScene, Renderer, Scene } from './types.ts';
import { EFFECTS, WITH_PERSON } from './effects/index.ts';
import { drawFilm } from './film.ts';
import { loadFonts } from './fonts.ts';
import type { ResolveUrl } from './fonts.ts';
import { facePx, flip, unitOf } from './layout.ts';
import { drawMeme } from './meme.ts';
import { Till } from './bills/till.ts';
import type { Pass } from './pass.ts';
import { glide } from './pass.ts';
import { PersonLayer } from './person.ts';
import { clearSprites } from './sprites.ts';
import type { Verdict } from './trust.ts';

type Ctx = OffscreenCanvasRenderingContext2D;
type Picture = ImageBitmap | OffscreenCanvas;

/** One showing of one scene, from its first frame to its last. */
interface Showing {
  last: number;
  memo: Record<string, unknown>;
  sawFace: boolean;
  face: Box | null;
  failed: boolean;
}

export interface RendererOptions {
  /** Where the font files are. Default: inside the extension. */
  resolveUrl?: ResolveUrl;
  /** Told once per showing that had to be dropped. */
  onError?: (error: unknown, scene: Scene) => void;
  /** Uses the graphics path even where it is emulated in software. For the storyboard. */
  slowIsFine?: boolean;
}

const MAX_SHOWINGS = 24;

export function drawScene(c: Pass, active: ActiveScene): void {
  const { scene } = active;
  switch (scene.type) {
    case 'meme':
      return drawMeme(c, scene, active);
    case 'film':
      return drawFilm(c, scene, active);
    case 'effect':
      return EFFECTS[scene.effect](c, scene, active);
  }
}

const keyOf = ({ scene, seed }: ActiveScene): string =>
  `${scene.type}:${scene.type === 'effect' ? scene.effect : ''}:${seed}`;

/** Anchors of the mirror image. */
export function mirrorAnchors(a: Anchors): Anchors {
  return { ts: a.ts, face: a.face && { ...a.face, x: 1 - a.face.x - a.face.w } };
}

export class CanvasRenderer implements Renderer {
  #canvas: OffscreenCanvas | null = null;
  #ctx: Ctx | null = null;
  #person = new PersonLayer();
  #till: Till;
  #showings = new Map<string, Showing>();
  #options: RendererOptions;

  constructor(options: RendererOptions = {}) {
    this.#options = options;
    this.#till = new Till(options.slowIsFine);
  }

  async init(): Promise<void> {
    const resolveUrl = this.#options.resolveUrl ?? ((path: string) => chrome.runtime.getURL(path));
    await Promise.all([loadFonts(resolveUrl), this.#till.load(resolveUrl)]);
    // Anything painted before that has the wrong letters.
    clearSprites();
  }

  needsPerson(scenes: ActiveScene[]): boolean {
    return scenes.some((a) => a.scene.type === 'effect' && WITH_PERSON.has(a.scene.effect) && !this.#showings.get(keyOf(a))?.failed);
  }

  setMask(data: Float32Array | null, width: number, height: number): void {
    this.#person.setMask(data, width, height);
  }

  /** What the check of the person's outline found last. For the storyboard. */
  get verdict(): Verdict {
    return this.#person.verdict;
  }

  compose(frame: Picture, scenes: ActiveScene[], anchors: Anchors): ImageBitmap {
    this.#person.see(anchors.face);
    this.#till.newFrame();
    return this.#paint(frame, scenes, anchors, false);
  }

  /** Takes the same unmirrored frame and anchors as `compose` and turns both round itself. */
  composeMirrored(frame: Picture, scenes: ActiveScene[], anchors: Anchors): ImageBitmap {
    return this.#paint(frame, scenes, anchors, true);
  }

  #paint(frame: Picture, scenes: ActiveScene[], anchors: Anchors, mirrored: boolean): ImageBitmap {
    const { width: w, height: h } = frame;
    const { canvas, ctx } = this.#surface(w, h);
    // A scene that throws is left out from then on, and the picture is started again without it.
    for (let tries = 0; tries <= scenes.length; tries++) {
      ctx.reset();
      ctx.imageSmoothingQuality = 'high';
      if (mirrored) ctx.setTransform(-1, 0, 0, 1, w, 0);
      ctx.drawImage(frame, 0, 0);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (this.#paintScenes(ctx, frame, scenes, anchors, mirrored)) break;
    }
    return canvas.transferToImageBitmap();
  }

  /** False when a scene failed and the picture has to be started again. */
  #paintScenes(ctx: Ctx, frame: Picture, scenes: ActiveScene[], anchors: Anchors, mirrored: boolean): boolean {
    for (const active of scenes) {
      const showing = this.#showing(active);
      if (showing.failed) continue;
      ctx.save();
      try {
        drawScene(this.#pass(ctx, frame, active, showing, anchors, mirrored), active);
      } catch (error) {
        showing.failed = true;
        try {
          this.#options.onError?.(error, active.scene);
        } catch {
          // The listener's problem, not the call's.
        }
        return false;
      }
      ctx.restore();
    }
    return true;
  }

  #surface(w: number, h: number): { canvas: OffscreenCanvas; ctx: Ctx } {
    if (!this.#canvas || !this.#ctx) {
      this.#canvas = new OffscreenCanvas(w, h);
      this.#ctx = this.#canvas.getContext('2d', { alpha: false });
      if (!this.#ctx) throw new Error('no 2d context');
    }
    if (this.#canvas.width !== w || this.#canvas.height !== h) {
      this.#canvas.width = w;
      this.#canvas.height = h;
    }
    return { canvas: this.#canvas, ctx: this.#ctx };
  }

  #showing(active: ActiveScene): Showing {
    const key = keyOf(active);
    let s = this.#showings.get(key);
    // Time running backwards means the same thing was started again.
    if (!s || active.elapsed < s.last - 60) {
      s = { last: active.elapsed, memo: {}, sawFace: false, face: null, failed: false };
      this.#showings.delete(key);
      this.#showings.set(key, s);
      for (const old of this.#showings.keys()) {
        if (this.#showings.size <= MAX_SHOWINGS) break;
        this.#showings.delete(old);
      }
    }
    s.last = Math.max(s.last, active.elapsed);
    return s;
  }

  #pass(ctx: Ctx, frame: Picture, active: ActiveScene, s: Showing, anchors: Anchors, mirrored: boolean): Pass {
    const { width: w, height: h } = frame;
    const { scene, elapsed } = active;
    if (anchors.face) s.face = anchors.face;
    // The first real face replaces the guess at once, later ones are followed smoothly.
    const raw = facePx(s.face, w, h);
    const [x = raw.x, y = raw.y, fw = raw.w, fh = raw.h] = glide(
      s.memo,
      s.face ? 'face' : 'guess',
      [raw.x, raw.y, raw.w, raw.h],
      elapsed,
      90,
    );
    s.sawFace ||= !!anchors.face;
    return {
      ctx,
      w,
      h,
      u: unitOf(w, h),
      anchors: mirrored ? mirrorAnchors(anchors) : anchors,
      hasPerson: this.#person.trusted,
      drawZoomed: (scale, zx, zy) => {
        ctx.save();
        ctx.translate(zx, zy);
        ctx.scale(scale, scale);
        ctx.translate(-zx, -zy);
        if (mirrored) ctx.transform(-1, 0, 0, 1, w, 0);
        ctx.drawImage(frame, 0, 0);
        ctx.restore();
      },
      mirrored,
      frame,
      outline: this.#person.outline,
      till: this.#till,
      face: { x, y, w: fw, h: fh },
      sawFace: s.sawFace,
      memo: scene.type === 'effect' ? scene.memory : s.memo,
      px: (value) => (mirrored ? w - value : value),
      box: (r) => (mirrored ? flip(r, w) : r),
    };
  }
}

export const createRenderer = (options?: RendererOptions): Renderer => new CanvasRenderer(options);
