import type { ActiveScene, MemeScene } from './types.ts';
import type { Fill, Rect, Side, Spot } from './layout.ts';
import { fillFrame, placeLower, placeNearHead, placeOnFace, roomierSide } from './layout.ts';
import { drawLettering } from './lettering.ts';
import { cover, fitMeme, memeText, noShadow, roundRect, shadow, shadowPad } from './paint.ts';
import { C, fade } from './palette.ts';
import { glideRect, posed } from './pass.ts';
import type { Pass } from './pass.ts';
import { clamp, frameAt, lerp, outCubic, pop, rand, tiltOf } from './motion.ts';
import { idOf, sprite, stamp } from './sprites.ts';
import { captionParts } from './text.ts';

/** Along the bottom, or along the top and the bottom. */
function paintCaption(g: OffscreenCanvasRenderingContext2D, scene: MemeScene, seen: Rect, u: number): void {
  const parts = captionParts(scene.caption, 2);
  const pad = Math.min(seen.w, seen.h) * 0.035;
  const share = parts.length > 1 ? Math.min(0.27, scene.captionRoom) : scene.captionRoom;
  parts.forEach((text, i) => {
    const fit = fitMeme(text, seen.w - 2 * pad, seen.h * share, 3, Math.min(seen.h * 0.2, u * 0.14), true);
    const top = parts.length > 1 && i === 0 ? seen.y + pad : seen.y + seen.h - pad - fit.height;
    memeText(g, fit, seen.x + seen.w / 2, top, null);
  });
}

/** The framed picture: border, shadow, image and caption, as one sprite for stills and as layers for animations. */
function drawFramed(c: Pass, scene: MemeScene, elapsed: number, r: Rect, baked: Rect): void {
  const { ctx, u } = c;
  const still = scene.frames.length === 1;
  const first = scene.frames[0];
  const frame = scene.frames[frameAt(scene.delays, elapsed)] ?? first;
  if (!first || !frame) return;
  const { w, h } = baked;
  const border = Math.max(2, u * 0.0085);
  const radius = u * 0.012;
  const whole = { x: 0, y: 0, w, h };
  const id = `${idOf(first)}:${scene.caption}`;

  const base = sprite(`framed:${id}`, w, h, shadowPad(u) + border, (g) => {
    shadow(g, u, 1.1);
    g.fillStyle = C.white;
    roundRect(g, -border, -border, w + 2 * border, h + 2 * border, radius);
    g.fill();
    noShadow(g);
    if (!still) return;
    g.drawImage(first, 0, 0, w, h);
    paintCaption(g, scene, whole, u);
  });
  stamp(ctx, base, r.x, r.y, r.w, r.h);
  if (still) return;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(frame, r.x, r.y, r.w, r.h);
  if (!scene.caption.trim()) return;
  const text = sprite(`caption:${id}`, w, h, 0, (g) => paintCaption(g, scene, whole, u));
  stamp(ctx, text, r.x, r.y, r.w, r.h);
}

function drawFull(c: Pass, scene: MemeScene, { elapsed, remaining }: ActiveScene): void {
  const { ctx, w, h, u } = c;
  const first = scene.frames[0];
  const frame = scene.frames[frameAt(scene.delays, elapsed)] ?? first;
  if (!first || !frame) return;
  const still = scene.frames.length === 1;
  const plan: Fill = fillFrame(first.width / first.height, w, h);
  const { image, seen, bars } = plan;
  const id = `${idOf(first)}:${scene.caption}`;

  const base = sprite(`full:${id}`, w, h, 0, (g) => {
    if (bars) {
      // The same picture, blurred and darkened, instead of black bars. Blurred small, then enlarged.
      const small = new OffscreenCanvas(96, Math.max(1, Math.round((96 * h) / w)));
      const s = small.getContext('2d');
      if (s) {
        s.filter = 'blur(4px)';
        cover(s, first, -8, -8, small.width + 16, small.height + 16);
        g.drawImage(small, 0, 0, w, h);
      }
      g.fillStyle = fade(C.night, 0.6);
      g.fillRect(0, 0, w, h);
      shadow(g, u);
      g.fillStyle = C.night;
      g.fillRect(image.x, image.y, image.w, image.h);
      noShadow(g);
    }
    if (!still) return;
    g.drawImage(first, image.x, image.y, image.w, image.h);
    paintCaption(g, scene, seen, u);
  });

  const leave = clamp(remaining / 160);
  const come = outCubic(elapsed / 200);
  posed(ctx, { x: 0, y: 0, w, h }, { scale: lerp(1.12, 1, come), alpha: clamp(elapsed / 100) * leave }, () => {
    stamp(ctx, base, 0, 0);
    if (still) return;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(frame, image.x, image.y, image.w, image.h);
    if (scene.caption.trim()) {
      stamp(ctx, sprite(`full-caption:${id}`, w, h, 0, (g) => paintCaption(g, scene, seen, u)), 0, 0);
    }
  });
}

interface Memory {
  spot?: { side: Side; spot: Spot };
  baked?: Rect;
  image?: ImageBitmap;
}

export function drawMeme(c: Pass, scene: MemeScene, active: ActiveScene): void {
  const first = scene.frames[0];
  if (!first) return drawLettering(c, scene, active);
  if (scene.layout === 'full') return drawFull(c, scene, active);

  const { w, h, u, face } = c;
  const { elapsed, remaining, seed } = active;
  const memory = c.memo as Memory;
  const aspect = first.width / first.height;
  const tilt = tiltOf(seed);

  let target: Rect | null = null;
  let tau = 170;
  let dead = u * 0.035;
  if (scene.layout === 'face') {
    target = placeOnFace(face, aspect, tilt, w, h);
    tau = 60;
    dead = 0;
  } else if (scene.layout === 'lower') {
    target = placeLower(face, aspect, tilt, w, h);
  }
  if (!target) {
    const placed = placeNearHead({
      face,
      w,
      h,
      aspect,
      tilt,
      maxH: h * 0.62,
      side: memory.spot?.side ?? roomierSide(face, w, rand(seed, 1)),
      taste: { beside: 1, upper: 0.85, lower: 0.72 },
      previous: memory.spot ?? null,
    });
    memory.spot = { side: placed.side, spot: placed.spot };
    target = placed.rect;
  }
  if (target.w < 8 || target.h < 8) return;

  const r = glideRect(c.memo, 'place', target, elapsed, tau, dead);
  // Painted once at the size it arrives with, repainted only when it has grown or shrunk a lot.
  if (!memory.baked || r.h > memory.baked.h * 1.2 || r.h < memory.baked.h * 0.6) memory.baked = { ...r };
  const { baked } = memory;
  const seen = c.box(r);
  const { scale, alpha } = pop(elapsed, remaining, scene.layout === 'face' ? 0.45 : 0.6);
  // Arrives a little more crooked than it stays.
  const lean = tilt * (1 + 2.2 * (1 - outCubic(elapsed / 260))) * (c.mirrored ? -1 : 1);
  posed(c.ctx, seen, { scale, alpha, tilt: lean }, () => drawFramed(c, scene, elapsed, seen, baked));
}
