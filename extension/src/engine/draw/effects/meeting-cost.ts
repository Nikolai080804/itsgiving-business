import type { ActiveScene, EffectScene } from '../types.ts';
import { placeNearHead, roomierSide } from '../layout.ts';
import type { Rect } from '../layout.ts';
import type { Pass } from '../pass.ts';
import { card, cardLine, cardMeasure, setCardFont, shadowPad } from '../paint.ts';
import { C } from '../palette.ts';
import { posed } from '../pass.ts';
import { pop, rand } from '../motion.ts';
import { sprite, stamp } from '../sprites.ts';

const SYMBOLS: Record<string, string> = { EUR: '€', USD: '$', GBP: '£', CHF: 'CHF ' };

const symbolOf = (currency: string): string => {
  const code = currency.trim().toUpperCase();
  return SYMBOLS[code] ?? (code.length > 1 ? `${code} ` : code || '€');
};

export function money(value: number, currency: string, digits = 2): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  const figure = safe.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${symbolOf(currency)}${figure}`;
}

/** People times rate times hours since the call began. `startedAt` is ms before the card appeared. */
export const costOf = (people: number, hourly: number, startedAt: number, elapsed: number): number =>
  (people * hourly * (startedAt + elapsed)) / 3_600_000;

const numberOf = (value: string | number | undefined, fallback: number): number => {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(n) && n >= 0 ? n : fallback;
};

export function meetingCost(c: Pass, scene: EffectScene, { elapsed, remaining, seed }: ActiveScene): void {
  const { ctx, w, h, u, face } = c;
  const people = numberOf(scene.params['people'], 5);
  const hourly = numberOf(scene.params['hourly'], 80);
  const currency = String(scene.params['currency'] ?? 'EUR');
  const total = money(costOf(people, hourly, numberOf(scene.params['startedAt'], 0), elapsed), currency);

  const cw = u * 0.8;
  const ch = u * 0.335;
  const spot = (scene.memory['spot'] ??= placeNearHead({
    face,
    w,
    h,
    aspect: cw / ch,
    maxH: ch,
    side: roomierSide(face, w, rand(seed, 1)),
    taste: { upper: 1, lower: 0.95 },
  }).rect) as Rect;
  const at = c.box(spot);
  const pad = u * 0.04;

  const base = sprite(`cost:${people}:${hourly}:${currency}`, cw, ch, shadowPad(u), (g) => {
    card(g, cw, ch, u);
    cardLine(g, 'This meeting has cost', pad, ch * 0.25, u * 0.056, 600, C.navy2, cw - 2 * pad);
    const who = `${people.toLocaleString('en-US')} ${people === 1 ? 'person' : 'people'} at ${money(hourly, currency, Number.isInteger(hourly) ? 0 : 2)} an hour`;
    cardLine(g, who, pad, ch * 0.88, u * 0.047, 500, C.navy3, cw - 2 * pad);
  });

  const { scale, alpha } = pop(elapsed, remaining);
  posed(ctx, at, { scale, alpha }, () => {
    stamp(ctx, base, at.x, at.y, at.w, at.h);
    // Every figure gets the same width, otherwise the number trembles while it counts.
    const f = at.h / ch;
    const measure = cardMeasure(700);
    const cell = measure('0');
    const widthOf = (ch1: string): number => (/\d/.test(ch1) ? cell : measure(ch1));
    const wide = [...total].reduce((sum, ch1) => sum + widthOf(ch1), 0) / 100;
    const size = Math.min(u * 0.152, (cw - 2 * pad) / wide) * f;
    setCardFont(ctx, 700, size);
    ctx.fillStyle = C.navy;
    ctx.textAlign = 'center';
    let x = at.x + pad * f;
    for (const ch1 of total) {
      const step = (widthOf(ch1) / 100) * size;
      ctx.fillText(ch1, x + step / 2, at.y + at.h * 0.68);
      x += step;
    }
  });
}
