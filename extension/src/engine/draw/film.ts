/** The camera picture as a scene from a film: slow push toward the face, film colours, black bars, a subtitle. */
import type { ActiveScene, FilmScene } from './types.ts';
import type { Pass } from './pass.ts';
import { C, fade, FILM } from './palette.ts';
import { clamp, LEAVE_MS, lerp, outCubic, smooth } from './motion.ts';
import { cardMeasure, setCardFont } from './paint.ts';
import { sprite, stamp } from './sprites.ts';
import { fitText, type Fitted } from './text.ts';

/** Width by height of a cinema picture. */
const CINEMA = 2.39;
const PUSH = 0.16;
const GRAIN = 256;
const WEIGHT = 600;

/** Bars as in the cinema, but never so thick that the face disappears behind them. */
export function barHeight(w: number, h: number): number {
  return clamp((h - w / CINEMA) / 2, h * 0.09, h * 0.135);
}

function grade(c: Pass, on: number): void {
  const { ctx, w, h } = c;
  ctx.save();
  // Orange light, teal shadows.
  ctx.globalCompositeOperation = 'soft-light';
  const light = ctx.createLinearGradient(0, 0, w, h);
  light.addColorStop(0, fade(FILM.teal, 0.75 * on));
  light.addColorStop(0.55, fade(FILM.orange, 0.5 * on));
  light.addColorStop(1, fade(FILM.teal, 0.8 * on));
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  const edge = ctx.createRadialGradient(w / 2, h * 0.46, h * 0.36, w / 2, h * 0.5, Math.hypot(w, h) * 0.56);
  edge.addColorStop(0, fade(C.night, 0));
  edge.addColorStop(1, fade(C.night, 0.72 * on));
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function grain(c: Pass, elapsed: number, on: number): void {
  const { ctx, w, h } = c;
  const turn = Math.floor(elapsed / 70);
  const noise = sprite(`grain:${turn % 3}`, GRAIN, GRAIN, 0, (g) => {
    const image = g.createImageData(GRAIN, GRAIN);
    for (let i = 0; i < image.data.length; i += 4) {
      const v = 128 + (Math.random() - 0.5) * 210;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
      image.data[i + 3] = 255;
    }
    g.putImageData(image, 0, 0);
  });
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.16 * on;
  const [dx, dy] = [(turn * 97) % GRAIN, (turn * 61) % GRAIN];
  const tiles = ctx.createPattern(noise.image, 'repeat');
  if (tiles) {
    ctx.translate(-dx, -dy);
    ctx.fillStyle = tiles;
    ctx.fillRect(dx, dy, w, h);
  }
  ctx.restore();
}

/** Yellow with a dark outline, at the bottom of the picture above the bar, as on an old cinema print. */
function subtitle(c: Pass, text: string, bottom: number, alpha: number): void {
  const { ctx, w, h, u } = c;
  const measure = cardMeasure(WEIGHT);
  // Finding the size takes hundreds of measurements, so it is done once per showing and picture size.
  const fit = (c.memo[`fit:${w}x${h}`] ??= fitText(text, { w: w * 0.84, h: h * 0.27, maxLines: 3, maxSize: u * 0.082, measure, first: 1, pitch: 1.22, outline: 0.16 })) as Fitted;
  const wide = Math.max(...fit.lines.map((line) => measure(line))) / 100 * fit.size;
  const pad = fit.size * 0.3;
  const made = sprite(`subtitle:${text}`, wide, fit.height, pad, (g) => {
    setCardFont(g, WEIGHT, fit.size);
    g.textAlign = 'center';
    g.lineJoin = 'round';
    g.lineWidth = fit.size * 0.16;
    g.strokeStyle = fade(C.night, 0.92);
    const y = (i: number) => fit.size * (0.86 + i * 1.22);
    fit.lines.forEach((line, i) => g.strokeText(line, wide / 2, y(i)));
    g.fillStyle = FILM.subtitle;
    fit.lines.forEach((line, i) => g.fillText(line, wide / 2, y(i)));
  });
  ctx.save();
  ctx.globalAlpha = alpha;
  stamp(ctx, made, (w - wide) / 2, bottom - fit.height);
  ctx.restore();
}

function credit(c: Pass, scene: FilmScene, bar: number, alpha: number): void {
  const { ctx, w, h } = c;
  const size = Math.min(bar * 0.34, c.u * 0.04);
  const spaced = (weight: number, tracking: number) => {
    setCardFont(ctx, weight, size);
    ctx.letterSpacing = `${tracking * size}px`;
  };
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'left';
  const name = scene.name.toUpperCase();
  spaced(600, 0.12);
  const nameWidth = ctx.measureText(name).width;
  spaced(500, 0.02);
  const filmWidth = ctx.measureText(scene.film).width;
  const gap = size * 0.9;
  const shrink = Math.min(1, (w * 0.92) / (nameWidth + gap + filmWidth));
  ctx.translate(w / 2 - ((nameWidth + gap + filmWidth) * shrink) / 2, h - bar / 2 + size * 0.36);
  ctx.scale(shrink, shrink);
  spaced(600, 0.12);
  ctx.fillStyle = C.white;
  ctx.fillText(name, 0, 0);
  spaced(500, 0.02);
  ctx.fillStyle = C.onNight2;
  ctx.fillText(scene.film, nameWidth + gap, 0);
  ctx.restore();
}

export function drawFilm(c: Pass, scene: FilmScene, { elapsed, remaining }: ActiveScene): void {
  const { ctx, w, h, face } = c;
  const leave = clamp(remaining / (LEAVE_MS * 1.6));
  const on = smooth(0, 350, elapsed) * leave;
  // Aims at the face as it was in the beginning, so the camera does not shake with every nod.
  const aim = (c.memo['aim'] ??= { x: face.x + face.w / 2, y: face.y + face.h * 0.45 }) as { x: number; y: number };
  const push = 1 + (0.05 + PUSH * outCubic(elapsed / 7000)) * on;
  c.drawZoomed(push, c.px(aim.x), aim.y);
  grade(c, on);
  grain(c, elapsed, on);

  const bar = barHeight(w, h);
  const shut = lerp(0, bar, outCubic(elapsed / 420) * leave);
  ctx.fillStyle = FILM.black;
  ctx.fillRect(0, 0, w, shut);
  ctx.fillRect(0, h - shut, w, shut);

  subtitle(c, scene.text, h - bar - c.u * 0.03, smooth(420, 620, elapsed) * leave);
  credit(c, scene, bar, smooth(900, 1300, elapsed) * leave);
}
