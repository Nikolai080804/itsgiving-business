/** The party without a graphics card: the same flight and the same lamps, flat bills, no blur. */
import { clamp, DEG, rand, TAU } from '../motion.ts';
import type { Pass } from '../pass.ts';
import { BILL_H, seenAt, turn, type Depth, type Flight } from './flight.ts';
import type { Moment } from './stage.ts';
import type { BillTextures } from './textures.ts';

const css = ([r, g, b]: readonly [number, number, number], alpha: number): string =>
  `rgba(${[r, g, b].map((x) => Math.round(255 * Math.sqrt(x))).join()}, ${alpha})`;

export function plainRoom(c: Pass, m: Moment): void {
  const { ctx, w, h } = c;
  ctx.save();
  ctx.fillStyle = `rgba(6, 6, 16, ${0.3 * m.on})`;
  ctx.fillRect(0, 0, w, h);
  // Soft light brightens what is there and leaves black black.
  ctx.globalCompositeOperation = 'overlay';
  m.gels.forEach((gel, i) => {
    const x = c.px(w * (i ? 0.97 : 0.03));
    const lamp = ctx.createRadialGradient(x, h * 0.1, 0, x, h * 0.1, w * 0.75);
    lamp.addColorStop(0, css(gel, (0.55 + 0.25 * (i ? 1 - m.beat : m.beat)) * m.on));
    lamp.addColorStop(1, css(gel, 0));
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, w, h);
  });
  ctx.globalCompositeOperation = 'color-dodge';
  for (let i = 0; i < 44; i++) {
    const row = i % 6;
    const x = c.px((((m.elapsed / 11_000 + rand(7, i)) % 1) * 1.2 - 0.1) * w);
    const y = ((row + 0.3 + 0.5 * rand(7, i + 100)) / 6) * h;
    const r = c.u * (0.016 + 0.004 * row);
    const spot = ctx.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, `rgba(255, 236, 205, ${0.42 * m.on})`);
    spot.addColorStop(0.5, `rgba(255, 236, 205, ${0.3 * m.on})`);
    spot.addColorStop(1, 'rgba(255, 236, 205, 0)');
    ctx.fillStyle = spot;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r, 20 * DEG, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function plainBills(c: Pass, flight: Flight, { front, back }: BillTextures, depths: readonly Depth[], fade: number): void {
  const { ctx, w, h } = c;
  const { room } = flight;
  const unit = w / room.w;
  const way = c.mirrored ? -1 : 1;
  const list = flight.bills.filter((b) => depths.includes(b.depth)).sort((a, b) => a.p[2] - b.p[2]);
  for (const b of list) {
    const s = seenAt(room, b.p[2]) * unit;
    const ex = turn(b.q, [1, 0, 0]);
    const ey = turn(b.q, [0, -BILL_H, 0]);
    const n = turn(b.q, [0, 0, 1]);
    const showsFront = n[2] > 0;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.transform(ex[0] * s * way, -ex[1] * s, ey[0] * s * way, -ey[1] * s, w / 2 + b.p[0] * s * way, h / 2 - b.p[1] * s);
    // Seen from behind or in the mirrored preview the picture would be back to front.
    if (showsFront === c.mirrored) ctx.scale(-1, 1);
    ctx.drawImage(showsFront ? front : back, -0.5, -0.5, 1, 1);
    ctx.fillStyle = `rgba(8, 10, 14, ${clamp(0.72 - 0.55 * Math.abs(n[2]) - 0.12 * n[1], 0, 0.8)})`;
    ctx.fillRect(-0.5, -0.5, 1, 1);
    ctx.restore();
  }
}
