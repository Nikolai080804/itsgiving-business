import type { ActiveScene, BingoScene } from './types.ts';
import { placeNearHead, roomierSide, unitOf } from './layout.ts';
import type { Rect } from './layout.ts';
import { card, cardLine, cardMeasure, memeTextSprite, roundRect, setCardFont, shadowPad } from './paint.ts';
import { C } from './palette.ts';
import { posed } from './pass.ts';
import type { Pass } from './pass.ts';
import { clamp, lerp, outBack, outCubic, pop, rand } from './motion.ts';
import { sprite, stamp } from './sprites.ts';
import { fitText } from './text.ts';

const HEAD = 0.135;
/** Width by height of the card. */
const ASPECT = 1.08;
const STAMP_MS = 170;
const GROW_AFTER = 420;
const GROW_MS = 300;

interface Memory {
  spot?: Rect;
  count?: number;
  tickAt?: number;
  lineAt?: number;
}

type Look = 'open' | 'hit' | 'won';

const LOOKS: Record<Look, { fill: string; ink: string; edge: string }> = {
  open: { fill: C.white, ink: C.navy2, edge: C.lineFirm },
  hit: { fill: C.blue, ink: C.white, edge: C.blue },
  won: { fill: C.green, ink: C.white, edge: C.green },
};

/** One square with its word, painted at the size of the big card so it stays sharp when that grows. */
function square(word: string, look: Look, w: number, h: number) {
  return sprite(`bingo:${word}:${look}`, w, h, 2, (g) => {
    const { fill, ink, edge } = LOOKS[look];
    roundRect(g, 0, 0, w, h, h * 0.09);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = Math.max(1, h * 0.012);
    g.stroke();
    const weight = look === 'open' ? 500 : 600;
    const measure = cardMeasure(weight);
    const room = { w: w * 0.9, h: h * 0.86, maxLines: 3, maxSize: h * 0.27, measure, first: 1, pitch: 1.12 };
    let fit = fitText(word, room);
    // "low-hanging" may break after the hyphen when that allows larger letters.
    const split = fitText(word.replace(/-(?=\S)/g, '- '), room);
    if (split.size > fit.size * 1.1 && !split.lines.some((line) => line.includes('- '))) fit = split;
    setCardFont(g, weight, fit.size);
    g.textAlign = 'center';
    g.fillStyle = ink;
    fit.lines.forEach((line, i) => g.fillText(line, w / 2, (h - fit.height) / 2 + fit.size * (0.86 + i * 1.12)));
  });
}

/** The card in the corner away from the face. */
export const bingoSpot = (face: Rect, w: number, h: number, coin: number): Rect =>
  placeNearHead({
    face,
    w,
    h,
    aspect: ASPECT,
    maxH: unitOf(w, h) * 0.6,
    side: roomierSide(face, w, coin),
    taste: { lower: 1, upper: 0.8 },
  }).rect;

export function drawBingo(c: Pass, scene: BingoScene, { elapsed, remaining, seed }: ActiveScene): void {
  const { ctx, w, h, u, face } = c;
  const { words, hit, line } = scene.state;
  const memory = c.memo as Memory;

  memory.spot ??= bingoSpot(face, w, h, rand(seed, 1));
  const count = hit.filter(Boolean).length;
  if (memory.count !== count) {
    // The card has to be there before anything can be stamped on it.
    memory.tickAt = memory.count === undefined ? 260 : elapsed;
    memory.count = count;
  }
  if (line && memory.lineAt === undefined) memory.lineAt = (memory.tickAt ?? 0) + GROW_AFTER;
  if (!line) delete memory.lineAt;

  const bigH = Math.min(h * 0.92, (w * 0.92) / ASPECT);
  const big: Rect = { x: (w - bigH * ASPECT) / 2, y: (h - bigH) / 2, w: bigH * ASPECT, h: bigH };
  const small = c.box(memory.spot);
  const grown = memory.lineAt === undefined ? 0 : outBack((elapsed - memory.lineAt) / GROW_MS, 1.2);
  const k = Math.max(0, grown);
  const r: Rect = {
    x: lerp(small.x, big.x, k),
    y: lerp(small.y, big.y, k),
    w: lerp(small.w, big.w, k),
    h: lerp(small.h, big.h, k),
  };
  const sinceTick = elapsed - (memory.tickAt ?? 0);
  // The card gives a little under the stamp.
  const give = sinceTick > STAMP_MS && sinceTick < STAMP_MS + 120 ? Math.sin(((sinceTick - STAMP_MS) / 120) * Math.PI) * 0.02 : 0;
  const { scale, alpha } = pop(elapsed, remaining, 0.7);

  posed(ctx, r, { scale: scale * (1 - give), alpha }, () => {
    const base = sprite(`bingo-card:${count}:${words.length}`, big.w, big.h, shadowPad(u) * 1.2, (g) => {
      card(g, big.w, big.h, u * 1.4);
      const size = big.h * 0.066;
      const y = big.h * HEAD * 0.7;
      cardLine(g, 'Buzzword bingo', big.w * 0.045, y, size, 600, C.navy);
      const score = `${count}/${words.length}`;
      const width = (cardMeasure(600)(score) / 100) * size;
      cardLine(g, score, big.w * 0.955 - width, y, size, 600, C.navy3);
    });
    stamp(ctx, base, r.x, r.y, r.w, r.h);

    const f = r.h / big.h;
    const gap = big.h * 0.018;
    const x0 = big.w * 0.035;
    const cw = (big.w - 2 * x0 - 2 * gap) / 3;
    const ch = (big.h * (1 - HEAD) - x0 - 2 * gap) / 3;
    const cell = (i: number): Rect => ({
      x: r.x + (x0 + (i % 3) * (cw + gap)) * f,
      y: r.y + (big.h * HEAD + Math.floor(i / 3) * (ch + gap)) * f,
      w: cw * f,
      h: ch * f,
    });
    const won = memory.lineAt !== undefined && elapsed > memory.lineAt;
    words.slice(0, 9).forEach((word, i) => {
      const at = cell(i);
      const fresh = i === scene.latest;
      const look: Look = !hit[i] ? 'open' : won && line?.includes(i) ? 'won' : 'hit';
      if (fresh && sinceTick < STAMP_MS) stamp(ctx, square(word, 'open', cw, ch), at.x, at.y, at.w, at.h);
      else if (!fresh || look === 'open') stamp(ctx, square(word, look, cw, ch), at.x, at.y, at.w, at.h);
    });
    // Last, because it comes from above the card and is larger than its square on the way down.
    const latest = scene.latest;
    const word = latest === null ? undefined : words[latest];
    if (latest !== null && word !== undefined && hit[latest] && sinceTick > 0) {
      const at = cell(latest);
      const t = clamp(sinceTick / STAMP_MS);
      const look: Look = won && line?.includes(latest) ? 'won' : 'hit';
      posed(ctx, at, { scale: lerp(1.75, 1, t * t), alpha: clamp(t * 2), tilt: (1 - t) * 0.12 }, () =>
        stamp(ctx, square(word, look, cw, ch), at.x, at.y, at.w, at.h),
      );
    }

    if (won && memory.lineAt !== undefined) {
      const t = clamp((elapsed - memory.lineAt - GROW_MS * 0.7) / 180);
      if (t > 0) {
        const text = memeTextSprite('Bingo', u * 0.35, null);
        const at = { x: r.x + (r.w - text.w) / 2, y: r.y + (r.h - text.h) / 2, w: text.w, h: text.h };
        posed(ctx, at, { scale: lerp(2, 1, outCubic(t)), alpha: clamp(t * 2.5), tilt: -0.1 }, () => stamp(ctx, text, at.x, at.y));
      }
    }
  });
}
