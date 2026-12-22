import type { ActiveScene, QuoteScene } from './types.ts';
import { planQuote } from './layout.ts';
import type { Rect } from './layout.ts';
import { card, cardBlock, cardLine, cardMeasure, cover, noShadow, roundRect, setCardFont, shadow, shadowPad } from './paint.ts';
import { C } from './palette.ts';
import { posed } from './pass.ts';
import type { Pass } from './pass.ts';
import { clamp, LEAVE_MS, lerp, outBack, outCubic } from './motion.ts';
import { idOf, sprite, stamp } from './sprites.ts';
import type { Sprite } from './sprites.ts';
import { bare, fitText } from './text.ts';

const WEIGHT = 600;
const PITCH = 1.2;
/** Baseline within its row. */
const BASE = 0.93;
/** The words arrive between these moments. */
const WORDS_FROM = 170;
const WORDS_TO = 900;
const WORD_MS = 130;

interface Word {
  /** Its place in the text sprite. */
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TextBlock {
  sprite: Sprite;
  words: Word[];
  w: number;
  h: number;
  /** How far the lines are indented past the opening mark. */
  hang: number;
}

const blocks = new Map<string, Omit<TextBlock, 'sprite'> & { size: number; lines: string[] }>();

/** Breaks were measured with the font there was; once the real one has loaded they are stale. */
export const forgetBreaks = (): void => blocks.clear();

/** The quote with hanging opening mark: the first line's letters stand flush with the others. */
function textBlock(text: string, w: number, h: number, maxLines: number, maxSize: number): TextBlock {
  const key = `${text}|${Math.round(w)}|${Math.round(h)}|${Math.round(maxSize)}`;
  const measure = cardMeasure(WEIGHT);
  let b = blocks.get(key);
  if (!b) {
    const mark = measure('“') / 100;
    const fit = fitText(`“${bare(text)}”`, { w: w - mark * maxSize * 0.9, h, maxLines, maxSize, measure, first: PITCH, pitch: PITCH });
    const { size, lines } = fit;
    const hang = mark * size;
    const row = size * PITCH;
    const words: Word[] = [];
    let widest = 0;
    lines.forEach((line, i) => {
      const at = i === 0 ? 0 : hang;
      let from = 0;
      for (const word of line.split(' ')) {
        const start = (measure(line.slice(0, from)) / 100) * size;
        const end = (measure(line.slice(0, from + word.length)) / 100) * size;
        words.push({ x: at + start, y: i * row, w: end - start, h: row });
        from += word.length + 1;
      }
      widest = Math.max(widest, at + (measure(line) / 100) * size);
    });
    b = { words, w: widest, h: lines.length * row, size, lines, hang };
    if (blocks.size > 12) blocks.clear();
    blocks.set(key, b);
  }
  const { size, lines, hang } = b;
  const made = sprite(`quote:${key}`, b.w, b.h, 4, (g) => {
    setCardFont(g, WEIGHT, size);
    g.fillStyle = C.navy;
    lines.forEach((line, i) => g.fillText(line, i === 0 ? 0 : hang, size * PITCH * i + size * BASE));
  });
  return { sprite: made, words: b.words, w: b.w, h: b.h, hang };
}

function drawWords(c: Pass, block: TextBlock, x: number, y: number, elapsed: number): void {
  const { ctx } = c;
  if (elapsed >= WORDS_TO) return stamp(ctx, block.sprite, x, y);
  const { image, pad } = block.sprite;
  const step = (WORDS_TO - WORDS_FROM - WORD_MS) / Math.max(1, block.words.length - 1);
  block.words.forEach((word, i) => {
    const t = clamp((elapsed - WORDS_FROM - i * step) / WORD_MS);
    if (t <= 0) return;
    ctx.save();
    ctx.globalAlpha *= t;
    const sx = Math.max(0, word.x + pad - 2);
    const sw = Math.min(image.width - sx, word.w + 4);
    const sy = word.y + pad;
    const sh = Math.min(image.height - sy, word.h);
    ctx.drawImage(image, sx, sy, sw, sh, x + word.x + pad - 2 - pad, y + word.y + (1 - outCubic(t)) * word.h * 0.18, sw, sh);
    ctx.restore();
  });
}

function portraitSprite(c: Pass, image: ImageBitmap, w: number, h: number): Sprite {
  const { u } = c;
  const border = Math.max(2, u * 0.0085);
  const radius = u * 0.036;
  return sprite(`portrait:${idOf(image)}`, w, h, shadowPad(u) + border, (g) => {
    g.save();
    shadow(g, u, 0.9);
    g.fillStyle = C.white;
    roundRect(g, -border, -border, w + 2 * border, h + 2 * border, radius + border);
    g.fill();
    g.restore();
    noShadow(g);
    roundRect(g, 0, 0, w, h, radius);
    g.clip();
    g.fillStyle = C.mist;
    g.fillRect(0, 0, w, h);
    // Portraits have the face in the upper part.
    cover(g, image, 0, 0, w, h, 0.14);
  });
}

/** Name and source. Side by side when there is room, otherwise the source on its own line. */
function byline(g: OffscreenCanvasRenderingContext2D, scene: QuoteScene, x: number, y: number, w: number, size: number, stacked: boolean): void {
  if (stacked) {
    cardLine(g, scene.name, x, y, size, 600, C.navy, w);
    cardLine(g, scene.source, x, y + size * 1.12, size * 0.84, 500, C.navy3, w);
    return;
  }
  const used = cardLine(g, scene.name, x, y, size, 600, C.navy, w * 0.6);
  cardLine(g, scene.source, x + used + size * 0.5, y, size * 0.86, 500, C.navy3, w - used - size * 0.5);
}

export function drawQuote(c: Pass, scene: QuoteScene, { elapsed, remaining }: ActiveScene): void {
  const { ctx, u, w, h, face } = c;
  // Fixed when it appears: a card you read must not wander.
  const plan = (c.memo['plan'] ??= planQuote(face, w, h)) as ReturnType<typeof planQuote>;
  const box = plan.kind === 'beside' ? c.box(plan.card) : plan.card;
  const pad = u * 0.035;
  const name = u * 0.049;
  const id = `${idOf(scene.portrait)}:${scene.name}:${scene.source}:${plan.kind}`;

  let portrait: Rect;
  let text: Rect;
  let lines: number;
  let stacked: boolean;
  if (plan.kind === 'lower') {
    // The portrait is taller than the card and looks out over its top edge.
    const pw = Math.min(box.h * 0.86, box.w * 0.27);
    const rise = u * 0.055;
    portrait = { x: box.x + pad * 0.6, y: box.y - rise, w: pw, h: box.h + rise - pad * 0.6 };
    const x = portrait.x + pw + pad * 0.8;
    stacked = box.w < u * 1.2;
    const foot = stacked ? name * 2.2 : name * 1.35;
    text = { x, y: box.y + pad * 0.6, w: box.x + box.w - pad * 0.8 - x, h: box.h - pad * 1.4 - foot };
    lines = stacked ? 7 : 4;
  } else {
    // Portrait on top with the name next to it, the quote gets the rest of the column.
    stacked = false;
    const ph = box.h * 0.34;
    portrait = { x: box.x + pad, y: box.y + pad, w: Math.min(ph * 0.86, box.w * 0.42), h: ph };
    const y = portrait.y + ph + pad * 0.8;
    text = { x: box.x + pad * 0.8, y, w: box.w - 1.6 * pad, h: box.y + box.h - pad - y };
    lines = 8;
  }

  const block = textBlock(scene.text, text.w, text.h, lines, plan.kind === 'lower' ? u * 0.088 : u * 0.08);
  const leave = clamp(remaining / LEAVE_MS);
  const come = outBack(elapsed / 240, 1.4);
  const alpha = clamp(elapsed / 90) * leave;
  const slide = plan.kind === 'lower' ? lerp(box.h * 0.5, 0, come) + (1 - leave) * u * 0.03 : 0;
  posed(ctx, box, { alpha, dy: slide, scale: plan.kind === 'lower' ? 1 : lerp(0.8, 1, come) }, () => {
    const base = sprite(`quote-card:${id}:${Math.round(block.hang)}`, box.w, box.h, shadowPad(u), (g) => {
      card(g, box.w, box.h, u);
      if (plan.kind === 'beside') {
        const left = portrait.x - box.x + portrait.w + pad * 0.8;
        const room = { x: left, y: pad * 1.3, w: box.w - left - pad * 0.8, h: portrait.h * 0.5 };
        const used = cardBlock(g, scene.name, room, name * 1.15, 600, C.navy, 2);
        cardBlock(g, scene.source, { ...room, y: room.y + used + name * 0.35, h: portrait.h * 0.42 }, name * 0.86, 500, C.navy3, 3);
        return;
      }
      const x = text.x - box.x + block.hang;
      const y = box.h - pad * 0.95 - (stacked ? name * 1.12 : 0);
      byline(g, scene, x, y, text.x - box.x + text.w - x, name, stacked);
    });
    stamp(ctx, base, box.x, box.y);

    const face2 = portraitSprite(c, scene.portrait, portrait.w, portrait.h);
    const rise = outBack((elapsed - 60) / 240, 2);
    posed(ctx, portrait, { alpha: clamp((elapsed - 60) / 80), dy: (1 - rise) * portrait.h * 0.25 }, () =>
      stamp(ctx, face2, portrait.x, portrait.y),
    );

    const free = text.h - block.h;
    drawWords(c, block, text.x, text.y + Math.max(0, free) * (plan.kind === 'lower' ? 0.5 : 0.3), elapsed);
  });
}
