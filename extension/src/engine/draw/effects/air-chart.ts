import type { ActiveScene, EffectScene } from '../types.ts';
import { overlaps, placeNearHead, roomierSide } from '../layout.ts';
import type { Rect } from '../layout.ts';
import { card, cardLine, cardMeasure, shadowPad } from '../paint.ts';
import { C, fade } from '../palette.ts';
import { glide, posed } from '../pass.ts';
import type { Pass } from '../pass.ts';
import { clamp, ease, LEAVE_MS, lerp, outCubic, pop } from '../motion.ts';
import { sprite, stamp } from '../sprites.ts';

/** The line stops this long before the end and the result appears. */
const RESULT_MS = 1500;
/** Without a finger the line starts by itself after this time. */
const WAIT_MS = 700;
const POINT_EVERY = 32;
const MAX_POINTS = 700;
/** Bottom of the chart, so that starting at zero is no division by zero. */
const GROUND = 0.12;

interface Point {
  t: number;
  /** 0 bottom to 1 top of the chart. */
  v: number;
}

interface Memory {
  points?: Point[];
  at?: number;
  v?: number;
  frozenAt?: number;
  finger?: { x: number; y: number } | null;
}

export interface Change {
  text: string;
  verdict: string;
  tone: 'up' | 'down' | 'flat';
}

/** Change from the first to the last value, in the words of a quarterly report. */
export function changeOf(first: number, last: number): Change {
  const percent = Math.round(((last - first) / Math.max(0.01, first)) * 100);
  const text = `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent).toLocaleString('en-US')}%`;
  if (Math.abs(percent) < 5) return { text, verdict: 'STABLE OUTLOOK', tone: 'flat' };
  if (percent > 0) return { text, verdict: percent >= 250 ? 'PRE-REVENUE' : 'PROJECTED', tone: 'up' };
  return { text, verdict: percent <= -70 ? 'ONE-OFF EFFECT' : 'RESTRUCTURING', tone: 'down' };
}

const INKS = {
  up: { line: C.nightGreen, text: C.green },
  down: { line: C.nightRed, text: C.red },
  flat: { line: C.nightBlue, text: C.blueDeep },
};

/** Adds the current finger height. Called twice per frame, the second call changes nothing. */
function record(c: Pass, memory: Memory, elapsed: number, remaining: number, area: Rect): Point[] {
  const points = (memory.points ??= []);
  if (memory.at !== undefined && elapsed <= memory.at) return points;
  const dt = elapsed - (memory.at ?? elapsed);
  memory.at = elapsed;
  if (memory.frozenAt !== undefined) return points;
  if (remaining <= RESULT_MS && points.length > 1) {
    memory.frozenAt = elapsed;
    return points;
  }
  const { index } = c.anchors;
  memory.finger = index && { x: c.mirrored ? 1 - index.x : index.x, y: index.y };
  if (!index && !points.length && elapsed < WAIT_MS) return points;
  const target = index ? clamp((area.y + area.h - index.y * c.h) / area.h) : (memory.v ?? 0.3);
  memory.v = memory.v === undefined ? target : lerp(memory.v, target, ease(dt, 75));
  const last = points[points.length - 1];
  if (last && elapsed - last.t < POINT_EVERY) last.v = memory.v;
  else if (points.length < MAX_POINTS) points.push({ t: elapsed, v: memory.v });
  return points;
}

/** Board behind the person: darker room, grid, axes, quarters. */
function board(c: Pass, area: Rect) {
  const { w, h, u } = c;
  return sprite('chart-board', w, h, 0, (g) => {
    g.fillStyle = fade(C.night, 0.5);
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fade(C.nightBlue, 0.28);
    g.lineWidth = Math.max(1, u * 0.002);
    for (let i = 0; i < 4; i++) {
      const y = area.y + (area.h * i) / 4;
      g.beginPath();
      g.moveTo(area.x, y);
      g.lineTo(area.x + area.w, y);
      g.stroke();
    }
    const size = u * 0.046;
    cardLine(g, 'Revenue', area.x, area.y - size * 0.55, size, 600, C.onNight);
    for (let i = 0; i < 4; i++) {
      const name = `Q${i + 1}`;
      const width = (cardMeasure(600)(name) / 100) * size;
      cardLine(g, name, area.x + (area.w * (i + 0.5)) / 4 - width / 2, area.y + area.h + size * 1.25, size, 600, C.onNight);
    }
  });
}

/** Smooth curve through the points. */
function trace(ctx: OffscreenCanvasRenderingContext2D, pts: { x: number; y: number }[]): void {
  const first = pts[0];
  if (!first) return;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (a && b) ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  const end = pts[pts.length - 1];
  if (end) ctx.lineTo(end.x, end.y);
}

export function airChart(c: Pass, scene: EffectScene, { elapsed, remaining, seed }: ActiveScene): void {
  const { ctx, w, h, u } = c;
  const memory = scene.memory as Memory;
  const area: Rect = { x: w * 0.055, y: h * 0.13, w: w * 0.89, h: h * 0.74 };
  const points = record(c, memory, elapsed, remaining, area);
  const leave = clamp(remaining / LEAVE_MS);
  const come = outCubic(elapsed / 260);

  ctx.save();
  ctx.globalAlpha = leave * come;
  stamp(ctx, board(c, area), 0, 0);
  // Axes grow out of the corner.
  ctx.strokeStyle = C.onNight;
  ctx.lineWidth = u * 0.006;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(area.x, area.y + area.h - area.h * come);
  ctx.lineTo(area.x, area.y + area.h);
  ctx.lineTo(area.x + area.w * come, area.y + area.h);
  ctx.stroke();
  ctx.restore();
  c.drawPerson();

  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return;

  // Time runs over the full width. While a pose is held nobody knows the end, so the scale gives way.
  const now = memory.frozenAt ?? elapsed;
  const target =
    memory.frozenAt !== undefined
      ? last.t - first.t
      : Number.isFinite(remaining)
        ? elapsed + remaining - RESULT_MS - first.t
        : Math.max(3400, (now - first.t) * 1.18);
  const [span = target] = glide(memory as Record<string, unknown>, 'span', [Math.max(200, target)], elapsed, 140);
  const place = (p: Point): { x: number; y: number } => ({
    x: area.x + area.w * clamp((p.t - first.t) / span),
    y: area.y + area.h * (1 - p.v),
  });
  const pts = points.map(place);
  const tip = pts[pts.length - 1];
  if (!tip) return;
  const change = changeOf(first.v + GROUND, last.v + GROUND);
  const inks = INKS[change.tone];

  ctx.save();
  ctx.globalAlpha = leave;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const { finger } = memory;
  if (finger && memory.frozenAt === undefined) {
    // Shows whose hand is on the numbers: from the end of the line across to the fingertip.
    ctx.strokeStyle = fade(C.white, 0.75);
    ctx.lineWidth = u * 0.004;
    ctx.setLineDash([u * 0.012, u * 0.014]);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(c.px(finger.x * w), clamp(finger.y * h, area.y, area.y + area.h));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  trace(ctx, pts);
  ctx.strokeStyle = fade(C.night, 0.7);
  ctx.lineWidth = u * 0.03;
  ctx.stroke();
  ctx.strokeStyle = inks.line;
  ctx.lineWidth = u * 0.018;
  ctx.stroke();
  ctx.fillStyle = C.white;
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, u * 0.02, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = inks.line;
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, u * 0.012, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (memory.frozenAt === undefined) return;
  const cw = u * 0.62;
  const ch = u * 0.29;
  const label = sprite(`chart-label:${change.text}`, cw, ch, shadowPad(u), (g) => {
    card(g, cw, ch, u);
    const pad = u * 0.032;
    cardLine(g, change.text, pad, ch * 0.57, u * 0.15, 700, inks.text, cw - 2 * pad);
    cardLine(g, change.verdict, pad, ch * 0.86, u * 0.056, 600, C.navy2, cw - 2 * pad);
  });
  const face = c.box(c.face);
  // Next to the end of the line; when the face is there, in the free corner.
  const under = tip.y < h * 0.5;
  let at: Rect = {
    x: area.x + area.w - cw,
    y: clamp(under ? tip.y + u * 0.06 : tip.y - u * 0.06 - ch, h * 0.03, h * 0.97 - ch),
    w: cw,
    h: ch,
  };
  if (overlaps(at, face)) {
    const own = roomierSide(face, w, seed % 1 < 0.5 ? 0 : 1);
    at = placeNearHead({ face, w, h, aspect: cw / ch, maxH: ch, side: own, taste: { lower: 1, upper: 0.9 } }).rect;
  }
  const { scale, alpha } = pop(elapsed - memory.frozenAt, remaining, 0.5);
  posed(ctx, at, { scale, alpha }, () => stamp(ctx, label, at.x, at.y, at.w, at.h));
}

