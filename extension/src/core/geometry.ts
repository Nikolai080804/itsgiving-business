import type { Anchors, Box } from '../shared/protocol.ts';
import type { Pt, RawFrame, RawHand } from './types.ts';

export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
export const dot = (a: Pt, b: Pt): number => a.x * b.x + a.y * b.y;
export const cross = (a: Pt, b: Pt): number => a.x * b.y - a.y * b.x;
export const length = (a: Pt): number => Math.hypot(a.x, a.y);
export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);
export const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));

export function unit(a: Pt): Pt {
  const n = length(a) || 1e-9;
  return { x: a.x / n, y: a.y / n };
}

export function mean(points: Pt[]): Pt {
  const n = points.length || 1;
  return { x: points.reduce((s, p) => s + p.x, 0) / n, y: points.reduce((s, p) => s + p.y, 0) / n };
}

export function rotate(p: Pt, angle: number): Pt {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1]!;
}

/** Shortest distance from a point to the line between a and b. */
export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const ab = sub(b, a);
  const t = clamp(dot(sub(p, a), ab) / (dot(ab, ab) || 1e-9), 0, 1);
  return dist(p, { x: a.x + ab.x * t, y: a.y + ab.y * t });
}

function hull(points: Pt[]): Pt[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: Pt[]) => {
    const out: Pt[] = [];
    for (const p of list) {
      while (out.length > 1 && cross(sub(out.at(-1)!, out.at(-2)!), sub(p, out.at(-2)!)) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** How deep a point lies inside the outline around the others. Negative: how far outside. */
export function depthInside(p: Pt, points: Pt[]): number {
  const outline = hull(points);
  if (outline.length < 3) return -Math.min(...points.map((q) => dist(p, q)));
  let inside = true;
  let edge = Infinity;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    if (cross(sub(b, a), sub(p, a)) < 0) inside = false;
    edge = Math.min(edge, distToSegment(p, a, b));
  });
  return inside ? edge : -edge;
}

export function boxOf(points: Pt[]): Box {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const PALM = [0, 5, 9, 13, 17];
export const palmOf = (pts: Pt[]): Pt => mean(PALM.map((i) => pts[i]!));

const points = (hand: RawHand): boolean => {
  const [wrist, joint, tip] = [hand.pts[0]!, hand.pts[6]!, hand.pts[8]!];
  const middleFolded = dist(wrist, hand.pts[12]!) < 1.1 * dist(wrist, hand.pts[10]!);
  return dist(wrist, tip) > 1.1 * dist(wrist, joint) && middleFolded;
};

/** Where things are, 0..1 of the picture. A face half out of the picture reaches below 0 or above 1. */
export function anchorsOf(frame: RawFrame): Anchors {
  const share = (p: Pt) => ({ x: p.x / frame.w, y: p.y / frame.h });
  const hand = frame.hands.find(points) ?? frame.hands[0];
  let face: Box | null = null;
  if (frame.face) {
    const b = boxOf(frame.face.pts);
    face = { x: b.x / frame.w, y: b.y / frame.h, w: b.w / frame.w, h: b.h / frame.h };
  }
  return {
    ts: frame.ts,
    face,
    index: hand ? share(hand.pts[8]!) : null,
    palms: frame.hands.map((h) => share(palmOf(h.pts))),
  };
}
