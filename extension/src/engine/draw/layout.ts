/** Placement maths. Pure, in pixels of the unmirrored picture; the mirrored pass flips the results. */

import type { Box } from '../../shared/protocol.ts';
import { clamp } from './motion.ts';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Side = 'left' | 'right';
export type Spot = 'beside' | 'upper' | 'lower';

/** Base length for sizes: the height, except in pictures narrower than 4:3. */
export const unitOf = (w: number, h: number): number => Math.min(h, w * 0.75);

export const flip = (r: Rect, w: number): Rect => ({ ...r, x: w - r.x - r.w });

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The face in pixels, cut to the picture. Without a face: where one usually is. */
export function facePx(face: Box | null, w: number, h: number): Rect {
  if (!face) {
    const fh = unitOf(w, h) * 0.36;
    return { x: w / 2 - fh * 0.38, y: h * 0.2, w: fh * 0.76, h: fh };
  }
  const x = clamp(face.x) * w;
  const y = clamp(face.y) * h;
  return { x, y, w: clamp(face.x + face.w) * w - x, h: clamp(face.y + face.h) * h - y };
}

/** The face with hair and ears. */
export function headOf(face: Rect): Rect {
  const dx = face.w * 0.11;
  const top = face.h * 0.24;
  return { x: face.x - dx, y: face.y - top, w: face.w + 2 * dx, h: face.h + top + face.h * 0.04 };
}

/** Size of the upright box around a rotated one. */
export function rotatedSize(w: number, h: number, tilt: number): { w: number; h: number } {
  const c = Math.abs(Math.cos(tilt));
  const s = Math.abs(Math.sin(tilt));
  return { w: w * c + h * s, h: w * s + h * c };
}

/** The side of the head with more room. `coin` (0..1) decides when it is about even. */
export function roomierSide(face: Rect, w: number, coin: number): Side {
  const left = face.x;
  const right = w - face.x - face.w;
  if (Math.abs(left - right) < w * 0.05) return coin < 0.5 ? 'left' : 'right';
  return left > right ? 'left' : 'right';
}

export interface SpotQuery {
  face: Rect;
  w: number;
  h: number;
  /** Width by height of the thing to place, frame included. */
  aspect: number;
  tilt?: number;
  /** Largest height of the unrotated thing. */
  maxH: number;
  side: Side;
  /** How much each spot is liked. A spot left out is not used. */
  taste: Partial<Record<Spot, number>>;
  /** Last answer: kept unless another one is clearly better, so nothing jumps while the head moves. */
  previous?: { side: Side; spot: Spot } | null;
}

export interface Placed {
  /** The unrotated thing. */
  rect: Rect;
  side: Side;
  spot: Spot;
}

const other = (side: Side): Side => (side === 'left' ? 'right' : 'left');

/**
 * Largest free place next to, above or below the head that never touches the face and never leaves
 * the picture. 'beside' hugs the head, 'upper' and 'lower' sit in the corner of that side.
 */
export function placeNearHead(q: SpotQuery): Placed {
  const { w, h, face, aspect } = q;
  const margin = unitOf(w, h) * 0.028;
  const gap = unitOf(w, h) * 0.018;
  const unit = rotatedSize(aspect, 1, q.tilt ?? 0);
  const head = headOf(face);

  const fit = (side: Side, spot: Spot, obstacle: Rect): Placed => {
    const beside = (side === 'left' ? obstacle.x : w - obstacle.x - obstacle.w) - gap - margin;
    const room =
      spot === 'upper'
        ? obstacle.y - gap - margin
        : spot === 'lower'
          ? h - margin - (obstacle.y + obstacle.h + gap)
          : 0;
    // A corner is either as wide as the space beside the head or as tall as the space above/below it.
    const byColumn = beside / unit.w;
    const byRow = spot === 'beside' ? 0 : Math.min(room / unit.h, (w - 2 * margin) / unit.w);
    const height = Math.max(0, Math.min(q.maxH, (h - 2 * margin) / unit.h, Math.max(byColumn, byRow)));
    const bw = height * unit.w;
    const bh = height * unit.h;
    let x = side === 'left' ? margin : w - margin - bw;
    let y = spot === 'lower' ? h - margin - bh : margin;
    if (spot === 'beside') {
      const slack = Math.min((beside - bw) / 2, w * 0.03);
      x = side === 'left' ? obstacle.x - gap - slack - bw : obstacle.x + obstacle.w + gap + slack;
      y = clamp(face.y + face.h * 0.5 - bh / 2, margin, h - margin - bh);
    }
    const rect = {
      x: x + (bw - height * aspect) / 2,
      y: y + (bh - height) / 2,
      w: height * aspect,
      h: height,
    };
    return { rect, side, spot };
  };

  const score = (p: Placed): number => p.rect.h * (q.taste[p.spot] ?? 0) * (p.side === q.side ? 1 : 0.8);
  const best = (obstacle: Rect): Placed => {
    const all = [q.side, other(q.side)].flatMap((side) =>
      (Object.keys(q.taste) as Spot[]).map((spot) => fit(side, spot, obstacle)),
    );
    const top = all.reduce((a, b) => (score(b) > score(a) ? b : a));
    const kept = all.find((p) => p.side === q.previous?.side && p.spot === q.previous.spot);
    return kept && score(kept) > score(top) * 0.7 ? kept : top;
  };

  const roomy = best(head);
  // Very close to the camera: give up the hair before the picture gets too small to read.
  return roomy.rect.h >= Math.min(q.maxH, unitOf(w, h) * 0.3) ? roomy : best(face);
}

/** Centred on the face and about twice as tall, pushed back inside the picture at the edges. */
export function placeOnFace(face: Rect, aspect: number, tilt: number, w: number, h: number): Rect {
  const margin = unitOf(w, h) * 0.02;
  const unit = rotatedSize(aspect, 1, tilt);
  // Wide pictures would run across the whole frame at twice the face height, so width counts too.
  const wanted = Math.max(face.h * 2, unitOf(w, h) * 0.46) / Math.max(1, Math.sqrt(aspect / 1.5));
  const height = Math.min(wanted, (h - 2 * margin) / unit.h, (w - 2 * margin) / unit.w);
  const bw = height * unit.w;
  const bh = height * unit.h;
  const cx = clamp(face.x + face.w / 2, margin + bw / 2, w - margin - bw / 2);
  const cy = clamp(face.y + face.h / 2, margin + bh / 2, h - margin - bh / 2);
  return { x: cx - (height * aspect) / 2, y: cy - height / 2, w: height * aspect, h: height };
}

/** Bottom third, centred. Null when the face hangs so low that it would be covered. */
export function placeLower(face: Rect, aspect: number, tilt: number, w: number, h: number): Rect | null {
  const margin = unitOf(w, h) * 0.035;
  const unit = rotatedSize(aspect, 1, tilt);
  const top = Math.max(face.y + face.h + unitOf(w, h) * 0.02, h * 0.58);
  const room = h - margin - top;
  if (room < h * 0.24) return null;
  const height = Math.min(room / unit.h, (w - 2 * margin) / unit.w);
  return { x: (w - height * aspect) / 2, y: h - margin - (height * unit.h + height) / 2, w: height * aspect, h: height };
}

export interface Fill {
  /** Where the picture goes; may reach outside the frame. */
  image: Rect;
  /** The part of it that is seen. */
  seen: Rect;
  /** True when bars are left that need a backdrop. */
  bars: boolean;
}

/** Fills the frame. Crops a little; pictures of a very different shape are shown whole on a backdrop. */
export function fillFrame(aspect: number, w: number, h: number, mayCrop = true): Fill {
  const frame = w / h;
  const lost = 1 - Math.min(frame / aspect, aspect / frame);
  const crop = lost < 0.02 || (mayCrop && lost < 0.2);
  const height = crop === aspect > frame ? h : w / aspect;
  const image = { x: (w - height * aspect) / 2, y: (h - height) / 2, w: height * aspect, h: height };
  const x = Math.max(0, image.x);
  const y = Math.max(0, image.y);
  const seen = { x, y, w: Math.min(w, image.x + image.w) - x, h: Math.min(h, image.y + image.h) - y };
  return { image, seen, bars: !crop };
}

export interface QuotePlan {
  kind: 'lower' | 'beside';
  card: Rect;
}

/** Quote card in the lower third, or as a column beside the person when the face hangs too low. */
export function planQuote(face: Rect, w: number, h: number): QuotePlan {
  const u = unitOf(w, h);
  const margin = u * 0.045;
  const tall = u * 0.37;
  const short = u * 0.28;
  const room = h - margin - (face.y + face.h) - u * 0.015;
  if (room < short) {
    const right = w - face.x - face.w;
    const side: Side = face.x > right ? 'left' : 'right';
    const free = Math.max(face.x, right) - margin - u * 0.03;
    if (free >= u * 0.62) {
      const cw = Math.min(free, u * 0.8);
      const ch = Math.min(h - 2 * margin, u * 0.86);
      return { kind: 'beside', card: { x: side === 'left' ? margin : w - margin - cw, y: (h - ch) / 2, w: cw, h: ch } };
    }
  }
  const ch = clamp(room, short, tall);
  return { kind: 'lower', card: { x: margin, y: h - margin - ch, w: w - 2 * margin, h: ch } };
}

export type Quadrant = 'star' | 'question' | 'cow' | 'dog';

/** BCG matrix: growth goes up, market share is high on the LEFT. `last` keeps its quadrant near the lines. */
export function quadrantOf(x: number, y: number, last: Quadrant | null): Quadrant {
  const slack = 0.03;
  const wasLeft = last === 'star' || last === 'cow';
  const wasTop = last === 'star' || last === 'question';
  const left = last ? x < 0.5 + (wasLeft ? slack : -slack) : x < 0.5;
  const top = last ? y < 0.5 + (wasTop ? slack : -slack) : y < 0.5;
  return top ? (left ? 'star' : 'question') : left ? 'cow' : 'dog';
}
