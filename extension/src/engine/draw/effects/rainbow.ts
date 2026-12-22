/** "Buy high, sell low", said with full confidence: a rainbow around the head, BUY up high, SELL down low. */
import type { ActiveScene, EffectScene } from '../types.ts';
import type { Pass } from '../pass.ts';
import { posed } from '../pass.ts';
import { C, fade, RAINBOW } from '../palette.ts';
import { clamp, DEG, LEAVE_MS, lerp, outBack, outCubic, rand, smooth, TAU } from '../motion.ts';
import { memeTextSprite } from '../paint.ts';
import { sprite, stamp } from '../sprites.ts';

const ARC_MS = 850;
const BUY_AT = 420;
const SELL_AT = 1150;

interface Arc {
  x: number;
  y: number;
  outer: number;
  band: number;
}

/** High enough to clear the hair, wide enough to stand on both sides of the shoulders. Unmirrored. */
function arcAround(c: Pass): Arc {
  const { w, h, u, face } = c;
  const y = Math.max(face.y + face.h * 1.5, h * 0.72);
  const outer = Math.min(y - h * 0.035, w * 0.47);
  return { x: clamp(face.x + face.w / 2, w * 0.36, w * 0.64), y, outer, band: Math.min(u * 0.034, (outer * 0.36) / RAINBOW.length) };
}

function cloud(c: Pass, x: number, y: number, size: number, alpha: number): void {
  const puff = sprite('cloud', size, size * 0.56, size * 0.08, (g) => {
    g.shadowColor = fade(C.deep, 0.35);
    g.shadowBlur = size * 0.05;
    g.fillStyle = C.white;
    g.beginPath();
    for (const [cx, cy, r] of [[0.2, 0.38, 0.16], [0.42, 0.24, 0.23], [0.68, 0.3, 0.19], [0.84, 0.41, 0.13], [0.5, 0.42, 0.14]] as const) {
      g.moveTo((cx + r) * size, cy * size);
      g.arc(cx * size, cy * size, r * size, 0, TAU);
    }
    g.fill();
  });
  c.ctx.globalAlpha = alpha;
  stamp(c.ctx, puff, x - size / 2, y - size * 0.3);
}

function bow(c: Pass, arc: Arc, grown: number): void {
  const { ctx } = c;
  const x = c.px(arc.x);
  // Grows from the person's right to the left in the picture, turned round in the preview.
  const from = c.mirrored ? 0 : Math.PI;
  const to = c.mirrored ? -Math.PI * grown : Math.PI + Math.PI * grown;
  ctx.save();
  ctx.lineCap = 'butt';
  RAINBOW.forEach((colour, i) => {
    ctx.strokeStyle = colour;
    // A hair wider than its share, otherwise the camera picture shines through between two bands.
    ctx.lineWidth = arc.band * 1.06;
    ctx.beginPath();
    ctx.arc(x, arc.y, arc.outer - arc.band * (i + 0.5), from, to, c.mirrored);
    ctx.stroke();
  });
  ctx.restore();
}

function sparkles(c: Pass, arc: Arc, seed: number, elapsed: number): void {
  const { ctx, u } = c;
  ctx.save();
  ctx.fillStyle = C.white;
  for (let i = 0; i < 22; i++) {
    const angle = Math.PI * (1 + rand(seed, i));
    const radius = arc.outer + (rand(seed, i + 50) - 0.72) * arc.band * 13;
    const blink = Math.max(0, Math.sin(elapsed / 170 + rand(seed, i + 100) * TAU));
    if (elapsed < rand(seed, i + 150) * ARC_MS || blink <= 0.05) continue;
    const x = c.px(arc.x + Math.cos(angle) * radius);
    const y = arc.y + Math.sin(angle) * radius;
    const r = u * lerp(0.01, 0.026, rand(seed, i + 200)) * blink;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const reach = k % 2 ? r * 0.28 : r;
      const a = (k * TAU) / 8;
      if (k) ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
      else ctx.moveTo(x + reach, y);
    }
    ctx.fill();
  }
  ctx.restore();
}

/** Two words above each other with an arrow beneath or above. */
function sign(c: Pass, words: [string, string], x: number, y: number, size: number, colour: string, way: 1 | -1, since: number, leave: number, tilt: number): void {
  if (since <= 0) return;
  const { ctx } = c;
  const lines = words.map((word) => memeTextSprite(word, size, null));
  const wide = Math.max(...lines.map((one) => one.w));
  const row = size * 1.02;
  const arrow = size * 0.92;
  const box = { x: x - wide / 2, y, w: wide, h: row * 2 + arrow };
  const top = way === 1 ? arrow : 0;
  posed(ctx, box, { scale: lerp(0.3, 1, outBack(since / 300, 2.2)), alpha: clamp(since / 90) * leave, tilt }, () => {
    lines.forEach((one, i) => stamp(ctx, one, x - one.w / 2, y + top + i * row));
    const nudge = Math.sin(since / 160) * size * 0.05 * -way;
    const tip = way === 1 ? y + nudge : y + row * 2 + arrow * 0.95 + nudge;
    const tail = tip + way * arrow * 0.82;
    const [head, stem] = [size * 0.42, size * 0.17];
    ctx.beginPath();
    ctx.moveTo(x, tip);
    ctx.lineTo(x + head, tip + way * head);
    ctx.lineTo(x + stem, tip + way * head);
    ctx.lineTo(x + stem, tail);
    ctx.lineTo(x - stem, tail);
    ctx.lineTo(x - stem, tip + way * head);
    ctx.lineTo(x - head, tip + way * head);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.15;
    ctx.strokeStyle = C.night;
    ctx.stroke();
    ctx.fillStyle = colour;
    ctx.fill();
  });
}

export function rainbow(c: Pass, _scene: EffectScene, { elapsed, remaining, seed }: ActiveScene): void {
  const { ctx, w, h, u, face } = c;
  const leave = clamp(remaining / LEAVE_MS);
  // Fixed when it appears: a rainbow that follows every nod looks like a hat.
  const arc = (c.memo['arc'] ??= arcAround(c)) as Arc;
  const on = smooth(0, 300, elapsed) * leave;

  ctx.save();
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, fade(RAINBOW[4]!, 0.5 * on));
  sky.addColorStop(1, fade(RAINBOW[0]!, 0.28 * on));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  if (!c.hasPerson) {
    // Nothing can go behind the head then, so the head is left out.
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.ellipse(c.px(face.x + face.w / 2), face.y + face.h * 0.42, face.w * 0.72, face.h * 0.78, 0, 0, TAU);
    ctx.clip('evenodd');
  }
  ctx.globalAlpha = 0.94 * leave;
  bow(c, arc, outCubic(elapsed / ARC_MS));
  const middle = arc.outer - (arc.band * RAINBOW.length) / 2;
  const size = u * 0.34;
  cloud(c, c.px(arc.x - middle), arc.y + u * 0.02, size, smooth(0, 200, elapsed) * leave);
  cloud(c, c.px(arc.x + middle), arc.y + u * 0.02, size, smooth(ARC_MS * 0.6, ARC_MS, elapsed) * leave);
  ctx.globalAlpha = leave;
  sparkles(c, arc, seed, elapsed);
  ctx.restore();

  c.drawPerson();

  // As big as the space beside the head allows, but never over the face. Fixed like the bow.
  const room = (c.memo['room'] ??= { left: face.x - face.w * 0.2, right: w - face.x - face.w * 1.2 }) as { left: number; right: number };
  const place = (left: boolean) => {
    const space = left ? room.left : room.right;
    return { x: c.px(left ? space / 2 : w - space / 2), size: clamp(space * 0.42, u * 0.1, u * 0.2) };
  };
  const buy = place(!c.mirrored);
  const sell = place(c.mirrored);
  sign(c, ['Buy', 'high'], buy.x, h * 0.045, buy.size, C.nightGreen, 1, elapsed - BUY_AT, leave, -4 * DEG);
  sign(c, ['Sell', 'low'], sell.x, h * 0.955 - sell.size * 2.96, sell.size, C.nightRed, -1, elapsed - SELL_AT, leave, 3 * DEG);
}
