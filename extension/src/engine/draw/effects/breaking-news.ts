import type { ActiveScene, EffectScene } from '../types.ts';
import type { Pass } from '../pass.ts';
import { cardLine, cardMeasure, setCardFont } from '../paint.ts';
import { C } from '../palette.ts';
import { posed } from '../pass.ts';
import { clamp, LEAVE_MS, outBack, outCubic, rand } from '../motion.ts';
import { sprite, stamp } from '../sprites.ts';
import type { Sprite } from '../sprites.ts';
import { fitText, shorten } from '../text.ts';

export const FALLBACK = 'Meeting still going, no end in sight';

export const TICKER = [
  'DAX flat, analysts call it a strategy',
  'Consultant finds problem, sells three more',
  'Startup profitable by accident, founders apologise to investors',
  'Q3 targets moved to Q4, Q4 unavailable for comment',
  'Intern fixes Excel file, now runs the department',
  'Synergies found behind the coffee machine in Frankfurt',
  'Board approves plan to write a plan',
  'Reply-all incident enters third day',
] as const;

/** A spoken sentence as a headline: tidy spaces, capital first letter, no full stop, not endless. */
export function headline(spoken: unknown): string {
  const text = String(spoken ?? '').replace(/\s+/g, ' ').trim().replace(/[.,;:]+$/, '');
  if (!text) return FALLBACK;
  return shorten(text.charAt(0).toUpperCase() + text.slice(1), 96);
}

function tickerItem(text: string, size: number, gap: number): Sprite {
  const width = (cardMeasure(500)(text) / 100) * size;
  return sprite(`ticker:${text}`, width + gap, size * 1.4, 2, (g) => {
    cardLine(g, text, 0, size * 1.03, size, 500, C.onNight);
    g.fillStyle = C.nightRed;
    const dot = size * 0.26;
    g.fillRect(width + gap / 2 - dot / 2, size * 0.68 - dot / 2, dot, dot);
  });
}

export function breakingNews(c: Pass, scene: EffectScene, { elapsed, remaining, seed }: ActiveScene): void {
  const { ctx, w, h, u } = c;
  const text = headline(scene.params['headline']);
  const leave = clamp(remaining / LEAVE_MS);

  const tickerH = u * 0.075;
  const barH = u * 0.2;
  const tagH = u * 0.082;
  const tagSize = u * 0.056;
  const left = u * 0.045;
  const rule = u * 0.009;
  const barY = h - tickerH - barH;
  const tagW = (cardMeasure(700)('BREAKING') / 100) * tagSize + u * 0.05;

  ctx.save();
  ctx.globalAlpha = leave;
  ctx.translate(0, (1 - leave) * u * 0.04);

  // Ticker strip, slides up from below the picture.
  const strip = outCubic((elapsed - 60) / 220);
  if (strip > 0) {
    const y = h - tickerH * strip;
    ctx.fillStyle = C.night;
    ctx.fillRect(0, y, w, tickerH + 1);
    const size = u * 0.042;
    const gap = size * 1.8;
    const items = TICKER.map((line) => tickerItem(line, size, gap));
    const loop = items.reduce((sum, item) => sum + item.w, 0);
    const start = Math.floor(rand(seed, 1) * items.length);
    let x = left - ((elapsed * w * 0.00011) % loop);
    for (let i = 0; x < w && i < items.length * 3; i++) {
      const item = items[(start + i) % items.length];
      if (!item) break;
      if (x + item.w > 0) stamp(ctx, item, x, y + (tickerH - item.h) / 2);
      x += item.w;
    }
  }

  // Headline bar wipes in from the left, the text follows a moment later.
  const wipe = outCubic((elapsed - 70) / 260);
  if (wipe > 0) {
    const bar = sprite(`headline:${text}`, w, barH, 0, (g) => {
      g.fillStyle = C.white;
      g.fillRect(0, 0, w, barH);
      // Holds the bar together in front of a white wall.
      g.fillStyle = C.red;
      g.fillRect(0, 0, w, rule);
      const fit = fitText(text, {
        w: w - 2 * left,
        h: (barH - rule) * 0.86,
        maxLines: 2,
        maxSize: u * 0.095,
        measure: cardMeasure(700),
        first: 1,
        pitch: 1.1,
      });
      setCardFont(g, 700, fit.size);
      g.fillStyle = C.navy;
      const top = rule + (barH - rule - fit.height) / 2 + fit.size * 0.86;
      fit.lines.forEach((line, i) => g.fillText(line, left, top + i * fit.size * 1.1));
    });
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, barY, w * wipe, barH);
    ctx.clip();
    stamp(ctx, bar, (1 - wipe) * -u * 0.06, barY);
    ctx.restore();
  }

  // The tag lands first.
  const tag = sprite('breaking-tag', tagW, tagH, 0, (g) => {
    g.fillStyle = C.red;
    g.fillRect(0, 0, tagW, tagH);
    cardLine(g, 'BREAKING', u * 0.025, tagH / 2 + tagSize * 0.365, tagSize, 700, C.white);
  });
  const at = { x: left, y: barY - tagH, w: tagW, h: tagH };
  posed(ctx, at, { scale: 0.7 + 0.3 * outBack(elapsed / 200), alpha: clamp(elapsed / 70) }, () => stamp(ctx, tag, at.x, at.y));
  ctx.restore();
}
