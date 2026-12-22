import type { ActiveScene, MemeScene } from './types.ts';
import type { Fill, Rect, Side, Spot } from './layout.ts';
import { fillFrame, placeLower, placeNearHead, placeOnFace, roomierSide } from './layout.ts';
import { cover, fitMeme, memeText, noShadow, roundRect, shadow, shadowPad } from './paint.ts';
import { C, fade } from './palette.ts';
import { glideRect, posed } from './pass.ts';
import type { Pass } from './pass.ts';
import { clamp, frameAt, lerp, outCubic, pop, rand, tiltOf } from './motion.ts';
import { idOf, sprite, stamp } from './sprites.ts';
import { captionParts } from './text.ts';

/** Smallest letters that can still be read in a 400 px tile, share of the base length. */
const READABLE = 0.044;

interface CaptionJob {
  scene: MemeScene;
  /** The picture, and the part of it that is seen, in the space being painted. */
  image: Rect;
  seen: Rect;
  u: number;
}

/** Writes the caption into its boxes, or along the edges when there are none or they are too small to read. */
function paintCaption(g: OffscreenCanvasRenderingContext2D, { scene, image, seen, u }: CaptionJob): void {
  const caption = scene.caption.trim();
  if (!caption) return;
  const boxes = scene.captionBoxes;
  if (boxes.length) {
    const parts = captionParts(caption, boxes.length);
    const jobs = parts.map((text, i) => {
      const b = boxes[i] ?? { x: 0, y: 0, w: 1, h: 0.2 };
      const box = { x: image.x + b.x * image.w, y: image.y + b.y * image.h, w: b.w * image.w, h: b.h * image.h };
      const pad = Math.min(box.w, box.h) * 0.05;
      const fit = fitMeme(text, box.w - 2 * pad, box.h - 2 * pad, 4, Math.min(box.h * 0.6, u * 0.13), false);
      return { box, fit, colour: b.color ?? C.night };
    });
    if (jobs.every((j) => j.fit.size >= u * READABLE)) {
      for (const { box, fit, colour } of jobs) {
        memeText(g, fit, box.x + box.w / 2, box.y + (box.h - fit.height) / 2, colour);
      }
      return;
    }
  }
  const parts = captionParts(caption, 2);
  const pad = Math.min(seen.w, seen.h) * 0.035;
  const share = parts.length > 1 ? 0.27 : 0.36;
  parts.forEach((text, i) => {
    const fit = fitMeme(text, seen.w - 2 * pad, seen.h * share, 3, Math.min(seen.h * 0.2, u * 0.14), true);
    const top = parts.length > 1 && i === 0 ? seen.y + pad : seen.y + seen.h - pad - fit.height;
    memeText(g, fit, seen.x + seen.w / 2, top, null);
  });
}

const captionKey = (scene: MemeScene): string =>
  `${scene.caption}/${scene.captionBoxes.map((b) => [b.x, b.y, b.w, b.h, b.color].join()).join(';')}`;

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
  const id = `${idOf(first)}:${captionKey(scene)}`;

  const base = sprite(`framed:${id}`, w, h, shadowPad(u) + border, (g) => {
    shadow(g, u, 1.1);
    g.fillStyle = C.white;
    roundRect(g, -border, -border, w + 2 * border, h + 2 * border, radius);
    g.fill();
    noShadow(g);
    if (!still) return;
    g.drawImage(first, 0, 0, w, h);
    paintCaption(g, { scene, image: whole, seen: whole, u });
  });
  stamp(ctx, base, r.x, r.y, r.w, r.h);
  if (still) return;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(frame, r.x, r.y, r.w, r.h);
  if (!scene.caption.trim()) return;
  const text = sprite(`caption:${id}`, w, h, 0, (g) => paintCaption(g, { scene, image: whole, seen: whole, u }));
  stamp(ctx, text, r.x, r.y, r.w, r.h);
}

function drawFull(c: Pass, scene: MemeScene, { elapsed, remaining }: ActiveScene): void {
  const { ctx, w, h, u } = c;
  const first = scene.frames[0];
  const frame = scene.frames[frameAt(scene.delays, elapsed)] ?? first;
  if (!first || !frame) return;
  const still = scene.frames.length === 1;
  const plan: Fill = fillFrame(first.width / first.height, w, h, scene.captionBoxes.length === 0);
  const { image, seen, bars } = plan;
  const id = `${idOf(first)}:${captionKey(scene)}`;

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
    paintCaption(g, { scene, image, seen, u });
  });

  const leave = clamp(remaining / 160);
  const come = outCubic(elapsed / 200);
  posed(ctx, { x: 0, y: 0, w, h }, { scale: lerp(1.12, 1, come), alpha: clamp(elapsed / 100) * leave }, () => {
    stamp(ctx, base, 0, 0);
    if (still) return;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(frame, image.x, image.y, image.w, image.h);
    if (scene.caption.trim()) {
      stamp(ctx, sprite(`full-caption:${id}`, w, h, 0, (g) => paintCaption(g, { scene, image, seen, u })), 0, 0);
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
  if (!first) return;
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
