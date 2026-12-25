import type { Rect } from './layout.ts';
import type { DrawContext } from './types.ts';
import { ease } from './motion.ts';
import type { Till } from './bills/till.ts';

type Ctx = OffscreenCanvasRenderingContext2D;

/** What the renderer hands to its drawers: the public context plus what both passes share. */
export interface Pass extends DrawContext {
  ctx: Ctx;
  /** Base length for sizes: the height, less in narrow pictures. */
  u: number;
  mirrored: boolean;
  /** The camera picture as it came, unmirrored. */
  frame: ImageBitmap | OffscreenCanvas;
  /**
   * The person's outline, small, unmirrored, opacity in the alpha channel. To be faded in and out with
   * `hasPerson`: things behind the person are cut along it, the person is never cut out of the picture.
   */
  outline: OffscreenCanvas | null;
  /** The party's money and the graphics card that draws it. */
  till: Till;
  /** Smoothed face in pixels of the UNMIRRORED picture, a guess when none was ever seen. */
  face: Rect;
  /** True when `face` was really seen during this showing. */
  sawFace: boolean;
  /** Kept for one showing and shared by both passes. For effects this is `scene.memory`. */
  memo: Record<string, unknown>;
  /** Unmirrored x to the x of this pass. */
  px(x: number): number;
  /** Unmirrored box to the box of this pass. */
  box(r: Rect): Rect;
}

/** Draws with a box turned, scaled and faded around its own centre. */
export function posed(
  ctx: Ctx,
  r: Rect,
  pose: { scale?: number; alpha?: number; tilt?: number; dx?: number; dy?: number },
  draw: () => void,
): void {
  const alpha = pose.alpha ?? 1;
  const scale = pose.scale ?? 1;
  if (alpha <= 0.003 || scale <= 0) return;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, alpha);
  ctx.translate(cx + (pose.dx ?? 0), cy + (pose.dy ?? 0));
  if (pose.tilt) ctx.rotate(pose.tilt);
  if (scale !== 1) ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);
  draw();
  ctx.restore();
}

interface Glide {
  at: number;
  now: number[];
  moving: boolean;
}

/**
 * Follows numbers over time, kept in the showing's memory. Small changes inside `dead` are ignored so
 * a card does not tremble with every nod. A second call for the same moment returns the same values.
 */
export function glide(
  memo: Record<string, unknown>,
  key: string,
  target: readonly number[],
  elapsed: number,
  tau: number,
  dead = 0,
): number[] {
  const g = memo[key] as Glide | undefined;
  if (!g) {
    memo[key] = { at: elapsed, now: [...target], moving: false } satisfies Glide;
    return [...target];
  }
  const dt = elapsed - g.at;
  if (dt <= 0) return g.now;
  const off = Math.max(...target.map((v, i) => Math.abs(v - (g.now[i] ?? v))));
  if (off > dead) g.moving = true;
  else if (off < dead * 0.15) g.moving = false;
  if (g.moving || dead === 0) {
    const k = ease(dt, tau);
    g.now = target.map((v, i) => (g.now[i] ?? v) + (v - (g.now[i] ?? v)) * k);
  }
  g.at = elapsed;
  return g.now;
}

export function glideRect(memo: Record<string, unknown>, key: string, r: Rect, elapsed: number, tau: number, dead = 0): Rect {
  const [x = r.x, y = r.y, w = r.w, h = r.h] = glide(memo, key, [r.x, r.y, r.w, r.h], elapsed, tau, dead);
  return { x, y, w, h };
}
