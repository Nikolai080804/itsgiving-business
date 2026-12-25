/**
 * A meme without a picture: the person is the meme. Big meme lettering over their own camera picture,
 * set once when it appears and moved only when the face gets in its way.
 */
import type { ActiveScene, MemeScene } from './types.ts';
import { headOf, overlaps, unitOf, type Rect } from './layout.ts';
import { clamp, lerp, outCubic } from './motion.ts';
import { fitMeme, memeText } from './paint.ts';
import { glide, posed, type Pass } from './pass.ts';
import { sprite, stamp } from './sprites.ts';
import { captionParts, type Fitted } from './text.ts';

/** Space for the words, clear of the face. */
export interface Band extends Rect {
  text: string;
  at: 'top' | 'bottom';
}

/** Call windows cut the sides off a wide picture, so the words stay away from them. */
const SIDE = 0.07;
/** Names and buttons of the call lie on the lowest strip. */
const EDGE = 0.045;
const GAP = 0.025;
/** Less height than this and nobody could read it. */
const LEAST = 0.12;
const MOST = 0.32;

/** "A. B." as two halves, the second one is the punchline. Null for everything else. */
function halves(text: string): [string, string] | null {
  const parts = text.match(/[^.?!]+[.?!]+(?=\s|$)/g);
  return parts?.length === 2 && parts.join('').length === text.length ? [parts[0]!.trim(), parts[1]!.trim()] : null;
}

/** Where the words go. Short ones split over top and bottom when there is room above the head. */
export function bandsFor(caption: string, face: Rect, w: number, h: number): Band[] {
  const u = unitOf(w, h);
  const [edge, gap, least] = [u * EDGE, u * GAP, u * LEAST];
  const x = w * SIDE;
  const above = headOf(face).y - gap - edge;
  const below = h - edge - (face.y + face.h + gap);
  const top = (text: string): Band => ({ text, at: 'top', x, y: edge, w: w - 2 * x, h: Math.max(least, Math.min(above, h * MOST)) });
  const bottom = (text: string): Band => {
    const room = Math.max(least, Math.min(below, h * MOST));
    return { text, at: 'bottom', x, y: h - edge - room, w: w - 2 * x, h: room };
  };
  const written = captionParts(caption, 2);
  const parts = written.length > 1 ? written : halves(caption.trim());
  if (parts && above >= least && below >= least) return [top(parts[0]!), bottom(parts[1]!)];
  const whole = written.join(' ');
  // The bottom is where people look for it. The top only helps when somebody sits very low.
  return [below < least && above > below ? top(whole) : bottom(whole)];
}

interface Block {
  band: Band;
  fit: Fitted;
}

interface Memory {
  blocks?: Block[];
  /** Since when the face has been on the words. */
  hitAt?: number | null;
}

/** So long the face may cross the words before they give way. A nod is shorter. */
const PATIENCE_MS = 400;
/** The second half comes after a beat. */
const BEAT_MS = 420;

const topOf = ({ band, fit }: Block): number => (band.at === 'top' ? band.y : band.y + band.h - fit.height);

function setBlocks(c: Pass, caption: string): Block[] {
  const { w, h, u, face } = c;
  const lines = w < h ? 3 : 2;
  return bandsFor(caption, face, w, h).map((band) => ({ band, fit: fitMeme(band.text, band.w, band.h, lines, u * 0.17, true) }));
}

/** The words the first time, and again when the face has moved into them. */
function blocksOf(c: Pass, caption: string, elapsed: number): Block[] {
  const memory = c.memo as Memory;
  memory.blocks ??= setBlocks(c, caption);
  const hit = memory.blocks.some((one) => overlaps(c.face, { ...one.band, y: topOf(one), h: one.fit.height }));
  if (!hit) memory.hitAt = null;
  else if (elapsed - (memory.hitAt ??= elapsed) > PATIENCE_MS) {
    const next = setBlocks(c, caption);
    // The halves keep their places, so nothing swaps in the middle of a sentence.
    if (next.length === memory.blocks.length) memory.blocks = next;
    memory.hitAt = elapsed;
  }
  return memory.blocks;
}

export function drawLettering(c: Pass, scene: MemeScene, { elapsed, remaining }: ActiveScene): void {
  if (!scene.caption.trim()) return;
  blocksOf(c, scene.caption, elapsed).forEach((block, i) => {
    const { band, fit } = block;
    const since = elapsed - i * BEAT_MS;
    if (!fit.size || since < 0) return;
    const image = sprite(`letters:${band.text}:${Math.round(fit.size)}`, band.w, fit.height, 2, (g) => memeText(g, fit, band.w / 2, 0, null));
    const [y = 0] = glide(c.memo, `letters${i}`, [topOf(block)], elapsed, 170);
    const seen = { x: band.x, y, w: band.w, h: fit.height };
    posed(c.ctx, seen, { scale: lerp(1.3, 1, outCubic(since / 170)), alpha: clamp(since / 70) * clamp(remaining / 160) }, () => stamp(c.ctx, image, seen.x, seen.y));
  });
}
