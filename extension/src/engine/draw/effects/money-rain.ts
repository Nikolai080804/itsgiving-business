// Parts adapted from Overreact (MIT, Taradepan R and contributors)

import type { ActiveScene, EffectScene } from '../types.ts';
import type { Pass } from '../pass.ts';
import { roundRect } from '../paint.ts';
import { C, fade, NOTE_COLOURS } from '../palette.ts';
import { clamp, LEAVE_MS, lerp, rand, smooth, TAU } from '../motion.ts';
import { sprite, stamp } from '../sprites.ts';
import type { Sprite } from '../sprites.ts';
import { cardFont } from '../text.ts';

const VALUES = [5, 10, 20, 50, 100, 200] as const;
const NOTE_W = 0.3;
const NOTE_ASPECT = 1.9;

const BEHIND = 26;
const IN_FRONT = 11;
const PER_PALM = 15;
/** Palms seen this early still get their burst. */
const BURST_UNTIL = 500;
const BURST_MS = 1500;

interface Memory {
  /** Unmirrored, 0..1. */
  palms?: { x: number; y: number }[];
  burstAt?: number;
}

/**
 * A made-up euro note: coloured paper, a bridge, big figures. On purpose no copy of a real one:
 * no signature, no flag, no hologram, no serial number.
 */
function note(value: number, u: number): Sprite {
  const w = u * NOTE_W;
  const h = w / NOTE_ASPECT;
  return sprite(`note:${value}`, w, h, u * 0.012, (g) => {
    const { paper, mid, ink } = NOTE_COLOURS[value] ?? { paper: C.paper, mid: C.lineStrong, ink: C.navy3 };
    g.save();
    g.shadowColor = fade(C.night, 0.45);
    g.shadowBlur = u * 0.01;
    g.shadowOffsetY = u * 0.003;
    g.fillStyle = paper;
    roundRect(g, 0, 0, w, h, h * 0.05);
    g.fill();
    g.restore();

    g.save();
    roundRect(g, 0, 0, w, h, h * 0.05);
    g.clip();
    // Coloured field on the left third and a strip on the right edge.
    g.fillStyle = mid;
    g.fillRect(0, 0, w * 0.42, h);
    g.fillRect(w * 0.93, 0, w * 0.07, h);
    // The bridge: a deck and three arches cut out of a block.
    const bx = w * 0.47;
    const bw = w * 0.42;
    const by = h * 0.62;
    g.fillStyle = mid;
    g.fillRect(bx, by, bw, h * 0.24);
    g.fillRect(bx - w * 0.015, by - h * 0.04, bw + w * 0.03, h * 0.05);
    g.fillStyle = paper;
    for (let i = 0; i < 3; i++) {
      const aw = bw * 0.24;
      const ax = bx + bw * (0.07 + i * 0.31);
      g.beginPath();
      g.arc(ax + aw / 2, by + h * 0.15, aw / 2, Math.PI, 0);
      g.lineTo(ax + aw, by + h * 0.26);
      g.lineTo(ax, by + h * 0.26);
      g.fill();
    }
    g.restore();

    const text = String(value);
    g.fillStyle = ink;
    g.textBaseline = 'alphabetic';
    g.textAlign = 'center';
    const size = h * (text.length === 3 ? 0.41 : text.length === 2 ? 0.58 : 0.7);
    g.font = cardFont(700, size);
    g.letterSpacing = `${-0.04 * size}px`;
    g.fillText(text, w * 0.21, h * 0.5 + size * 0.36);
    g.letterSpacing = '0px';
    g.font = cardFont(700, h * 0.3);
    g.textAlign = 'right';
    g.fillText(`€${text}`, w * 0.89, h * 0.38);

    g.strokeStyle = fade(ink, 0.55);
    g.lineWidth = Math.max(1, h * 0.022);
    roundRect(g, 0, 0, w, h, h * 0.05);
    g.stroke();
  });
}

/** One note in the air. `turn` flips it over its long edge, seen from the side it gets thin. */
function drawNote(c: Pass, value: number, x: number, y: number, size: number, tilt: number, turn: number, alpha = 1): void {
  const s = note(value, c.u);
  const flat = Math.cos(turn);
  const squash = Math.max(0.12, Math.abs(flat));
  const { ctx } = c;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(c.px(x), y);
  ctx.rotate(c.mirrored ? -tilt : tilt);
  ctx.scale(size, size * squash);
  stamp(ctx, s, -s.w / 2, -s.h / 2);
  ctx.restore();
}

const valueOf = (seed: number, i: number): number => VALUES[Math.floor(rand(seed, i) * VALUES.length)] ?? 50;

interface Fall {
  count: number;
  from: number;
  size: [number, number];
  fallMs: [number, number];
  offset: number;
}

/** Endless rain, computed from the time alone: a note that has left the picture starts again elsewhere. */
function rain(c: Pass, seed: number, t: number, o: Fall): void {
  const { w, h, u } = c;
  for (let i = 0; i < o.count; i++) {
    const id = o.offset + i * 16;
    const size = lerp(o.size[0], o.size[1], rand(seed, id + 1));
    const fall = lerp(o.fallMs[0], o.fallMs[1], rand(seed, id + 2));
    // The first notes come in quick succession, so the picture fills within a second.
    const time = t - o.from - rand(seed, id + 3) * fall * 0.75;
    if (time < 0) continue;
    const round = Math.floor(time / fall);
    const p = time / fall - round;
    const turnId = id + 5000 * (round + 1);
    const reach = u * NOTE_W * size;
    // Spread over columns, otherwise chance leaves holes and heaps.
    const column = ((i * 7 + round * 3) % o.count) + rand(seed, turnId + 4);
    const sway = Math.sin(p * TAU * (1 + rand(seed, id + 5)) + rand(seed, id + 6) * TAU);
    const x = (column / o.count) * w + sway * u * 0.05;
    const y = lerp(-reach, h + reach, p);
    const spin = rand(seed, id + 7) < 0.5 ? -1 : 1;
    drawNote(
      c,
      valueOf(seed, turnId + 8),
      x,
      y,
      size,
      sway * 0.35 + (rand(seed, turnId + 9) - 0.5) * 1.1,
      rand(seed, id + 10) * TAU + spin * p * TAU * lerp(0.7, 1.4, rand(seed, id + 11)),
    );
  }
}

/** Notes thrown up out of the palms, falling back under their own weight. */
function burst(c: Pass, seed: number, t: number, palms: { x: number; y: number }[]): void {
  const { w, h, u } = c;
  const gravity = 3.4;
  palms.forEach((palm, side) => {
    for (let i = 0; i < PER_PALM; i++) {
      const id = 90000 + side * 1000 + i * 12;
      const s = (t - i * 26) / 1000;
      if (s < 0) continue;
      const angle = -Math.PI / 2 + (rand(seed, id) - 0.5) * 1.5;
      const speed = lerp(1.15, 1.95, rand(seed, id + 1));
      const x = palm.x * w + Math.cos(angle) * speed * s * u;
      const y = palm.y * h + (Math.sin(angle) * speed * s + (gravity * s * s) / 2) * u;
      if (y > h * 1.2) continue;
      const size = lerp(0.35, 0.8, smooth(0, 0.25, s)) * lerp(0.85, 1.1, rand(seed, id + 2));
      drawNote(c, valueOf(seed, id + 3), x, y, size, (rand(seed, id + 4) - 0.5) * 2 + s * (rand(seed, id + 5) - 0.5) * 5, rand(seed, id + 6) * TAU + s * 7, clamp(s * 12));
    }
  });
}

export function moneyRain(c: Pass, scene: EffectScene, { elapsed, remaining, seed }: ActiveScene): void {
  const memory = scene.memory as Memory;
  if (!memory.palms && c.anchors.palms.length && elapsed <= BURST_UNTIL) {
    // Kept unmirrored, so both passes throw from the same hands.
    memory.palms = c.anchors.palms.slice(0, 2).map((p) => ({ x: c.mirrored ? 1 - p.x : p.x, y: p.y }));
    memory.burstAt = elapsed;
  }
  const { ctx } = c;
  ctx.globalAlpha = clamp(remaining / LEAVE_MS);
  const from = memory.palms ? 260 : 0;
  rain(c, seed, elapsed, { count: BEHIND, from, size: [0.42, 0.62], fallMs: [2300, 3300], offset: 0 });
  c.drawPerson();
  rain(c, seed, elapsed, { count: IN_FRONT, from: from + 80, size: [0.8, 1.12], fallMs: [1500, 2100], offset: 40000 });
  const since = elapsed - (memory.burstAt ?? 0);
  if (memory.palms && since < BURST_MS) burst(c, seed, since, memory.palms);
}
