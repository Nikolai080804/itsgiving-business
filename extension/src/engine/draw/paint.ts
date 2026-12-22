import type { Rect } from './layout.ts';
import { C, fade } from './palette.ts';
import { cardFont, fitText, measurer, memeFont, TRACKING } from './text.ts';
import type { Fitted, Measure } from './text.ts';
import { sprite } from './sprites.ts';
import type { Sprite } from './sprites.ts';

type Ctx = OffscreenCanvasRenderingContext2D;

/** Capital height of Anton and Inter, share of the font size. */
const MEME_CAP = 0.86;
export const CARD_CAP = 0.73;
/** Outline of meme text, both sides together. */
const OUTLINE = 0.17;

export function roundRect(g: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

/** Soft navy shadow for things that float over the camera picture. */
export function shadow(g: Ctx, u: number, strength = 1): void {
  g.shadowColor = fade(C.night, 0.42 * strength);
  g.shadowBlur = u * 0.035;
  g.shadowOffsetY = u * 0.01;
}

export function noShadow(g: Ctx): void {
  g.shadowColor = 'transparent';
  g.shadowBlur = 0;
  g.shadowOffsetY = 0;
}

export const shadowPad = (u: number): number => Math.ceil(u * 0.055);

/** White card with a hairline and the shadow. */
export function card(g: Ctx, w: number, h: number, u: number, fill: string = C.white, radius = 0.026): void {
  g.save();
  shadow(g, u);
  g.fillStyle = fill;
  roundRect(g, 0, 0, w, h, u * radius);
  g.fill();
  g.restore();
  if (fill !== C.white) return;
  g.strokeStyle = C.line;
  g.lineWidth = Math.max(1, u / 720);
  roundRect(g, 0.5, 0.5, w - 1, h - 1, u * radius);
  g.stroke();
}

/** Fills the box with the picture. `focus` is the height in the picture that must stay, 0 top to 1 bottom. */
export function cover(g: Ctx, image: ImageBitmap, x: number, y: number, w: number, h: number, focus = 0.5): void {
  const scale = Math.max(w / image.width, h / image.height);
  const sw = w / scale;
  const sh = h / scale;
  g.drawImage(image, (image.width - sw) / 2, (image.height - sh) * focus, sw, sh, x, y, w, h);
}

const measures = new Map<string, Measure>();

export function cardMeasure(weight: number): Measure {
  const key = String(weight);
  let m = measures.get(key);
  if (!m) measures.set(key, (m = measurer((s) => cardFont(weight, s), TRACKING)));
  return m;
}

function memeMeasure(): Measure {
  let m = measures.get('meme');
  if (!m) measures.set('meme', (m = measurer(memeFont)));
  return m;
}

export function setCardFont(g: Ctx, weight: number, size: number): void {
  g.font = cardFont(weight, size);
  g.letterSpacing = `${TRACKING * size}px`;
}

/** One line of card text, shrunk to fit. Returns the width used. */
export function cardLine(g: Ctx, text: string, x: number, y: number, size: number, weight: number, colour: string, maxW = Infinity): number {
  const width = (cardMeasure(weight)(text) / 100) * size;
  const used = width > maxW ? (size * maxW) / width : size;
  setCardFont(g, weight, used);
  g.fillStyle = colour;
  g.fillText(text, x, y);
  return Math.min(width, maxW);
}

/** Card text over several lines, as large as fits. Returns the height used. `y` is the top. */
export function cardBlock(g: Ctx, text: string, r: Rect, size: number, weight: number, colour: string, maxLines: number): number {
  const fit = fitText(text, { w: r.w, h: r.h, maxLines, maxSize: size, measure: cardMeasure(weight), first: 1, pitch: 1.16 });
  setCardFont(g, weight, fit.size);
  g.fillStyle = colour;
  fit.lines.forEach((line, i) => g.fillText(line, r.x, r.y + fit.size * (0.84 + i * 1.16)));
  return fit.height;
}

export function fitMeme(text: string, w: number, h: number, maxLines: number, maxSize: number, outlined: boolean): Fitted {
  return fitText(text.toUpperCase(), {
    w,
    h,
    maxLines,
    maxSize,
    measure: memeMeasure(),
    first: MEME_CAP,
    pitch: MEME_CAP + 0.2,
    outline: outlined ? OUTLINE : 0,
  });
}

/** Meme capitals centred on cx, block starting at `top`. Outlined, or plain in one colour. */
export function memeText(g: Ctx, fit: Fitted, cx: number, top: number, colour: string | null): void {
  const { size, lines } = fit;
  if (!size) return;
  g.save();
  g.font = memeFont(size);
  g.letterSpacing = '0px';
  g.textAlign = 'center';
  g.lineJoin = 'round';
  g.lineWidth = size * OUTLINE;
  g.strokeStyle = C.night;
  let y = top + size * (MEME_CAP + (colour ? 0 : OUTLINE / 2));
  // All outlines first: otherwise the second line's outline bites into the first line.
  if (!colour) lines.forEach((line, i) => g.strokeText(line, cx, y + i * size * (MEME_CAP + 0.2)));
  g.fillStyle = colour ?? C.white;
  for (const line of lines) {
    g.fillText(line, cx, y);
    y += size * (MEME_CAP + 0.2);
  }
  g.restore();
}

/** Meme text as a sprite of its own, sized to the text. */
export function memeTextSprite(text: string, size: number, colour: string | null): Sprite {
  const fit = fitMeme(text, 1e6, 1e6, 1, size, !colour);
  const w = (memeMeasure()(text.toUpperCase()) / 100) * size + (colour ? 0 : size * OUTLINE);
  return sprite(`meme:${colour}:${text}`, w, fit.height, 2, (g) => memeText(g, fit, w / 2, 0, colour));
}
