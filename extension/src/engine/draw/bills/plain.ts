/**
 * The party without a graphics card: the same flight and the same lamps, but no blur. Every bill is a row
 * of narrow strips, enough to see it bend. Bills close to the camera are left out: sharp, they look like posters.
 */
import { clamp, DEG, rand, TAU } from '../motion.ts';
import type { Pass } from '../pass.ts';
import { BILL_H, seenAt, turn, type Bill, type Flight, type Vec3 } from './flight.ts';
import type { Moment } from './stage.ts';
import type { BillTextures } from './textures.ts';

const css = ([r, g, b]: readonly [number, number, number], alpha: number): string =>
  `rgba(${[r, g, b].map((x) => Math.round(255 * Math.sqrt(x))).join()}, ${alpha})`;

export function plainRoom(c: Pass, m: Moment): void {
  const { ctx, w, h } = c;
  ctx.save();
  // A dark room is dark enough.
  ctx.fillStyle = `rgba(6, 6, 16, ${0.34 * Math.min(1, brightness(c) * 2.4) * m.on})`;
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

const STRIPS = 7;

interface Strip {
  /** Number of the strip, along the bill. */
  i: number;
  start: Vec3;
  end: Vec3;
  normal: Vec3;
}

/** Paper bends but does not stretch: along the bend strip by strip, each one starts where the last one ends. */
function stripsOf(b: Bill): Strip[] {
  const edges: [number, number][] = [[0, 0]];
  const angles: number[] = [];
  for (let i = 0; i < STRIPS; i++) {
    const at = (i + 0.5) / STRIPS - 0.5;
    const angle = b.bend * at + b.wave * Math.sin(at * 6.3 + b.seed * 6);
    const [x, z] = edges[i]!;
    angles.push(angle);
    edges.push([x + Math.cos(angle) / STRIPS, z + Math.sin(angle) / STRIPS]);
  }
  const middle = edges[Math.floor(STRIPS / 2)]!;
  const points = edges.map(([x, z]) => turn(b.q, [x - middle[0], 0, z - middle[1]]).map((d, k) => d + b.p[k]!) as Vec3);
  return angles
    .map((angle, i) => ({ i, start: points[i]!, end: points[i + 1]!, normal: turn(b.q, [-Math.sin(angle), 0, Math.cos(angle)]) }))
    .sort((one, other) => one.start[2] + one.end[2] - other.start[2] - other.end[2]);
}

let probe: OffscreenCanvasRenderingContext2D | null = null;

/** How bright the camera picture was when the party began, 0 to 1. Paper is never brighter than its room. */
const brightness = (c: Pass): number => (c.memo['bright'] ??= measured(c)) as number;

function measured(c: Pass): number {
  probe ??= new OffscreenCanvas(8, 8).getContext('2d', { willReadFrequently: true });
  if (!probe) return 0.5;
  probe.drawImage(c.frame, 0, 0, 8, 8);
  const { data } = probe.getImageData(0, 0, 8, 8);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += 0.3 * data[i]! + 0.6 * data[i + 1]! + 0.1 * data[i + 2]!;
  return sum / 64 / 255;
}

export function plainBills(c: Pass, flight: Flight, { front, back }: BillTextures, fade: number): void {
  const { ctx, w, h } = c;
  const { room } = flight;
  const unit = w / room.w;
  const way = c.mirrored ? -1 : 1;
  const dark = 0.42 * (1 - Math.min(1, brightness(c) * 1.8));
  const list = flight.bills.filter((b) => b.depth === 'among').sort((a, b) => a.p[2] - b.p[2]);
  ctx.save();
  ctx.globalAlpha = fade;
  const seen = (p: Vec3): [number, number] => {
    const s = seenAt(room, p[2]) * unit;
    return [w / 2 + p[0] * s * way, h / 2 - p[1] * s];
  };
  for (const b of list) {
    const down = turn(b.q, [0, -BILL_H, 0]);
    for (const { i, start, end, normal } of stripsOf(b)) {
      const s = seenAt(room, (start[2] + end[2]) / 2) * unit;
      const [x0, y0] = seen(start);
      const [x1, y1] = seen(end);
      const showsFront = normal[2] > 0;
      const picture = showsFront ? front : back;
      // Seen from behind or in the mirrored preview the picture would be back to front.
      const turned = showsFront === c.mirrored;
      const wide = picture.width / STRIPS;
      ctx.save();
      // One strip is 1 wide and 1 high here, a little wider so that no gap shows between two of them.
      ctx.transform(x1 - x0, y1 - y0, down[0] * s * way, -down[1] * s, (x0 + x1) / 2, (y0 + y1) / 2);
      if (turned) ctx.scale(-1, 1);
      ctx.drawImage(picture, (turned ? STRIPS - 1 - i : i) * wide, 0, wide, picture.height, -0.53, -0.5, 1.06, 1);
      ctx.fillStyle = `rgba(8, 10, 14, ${clamp(0.66 - 0.55 * Math.abs(normal[2]) - 0.12 * normal[1] + dark, 0, 0.85)})`;
      ctx.fillRect(-0.53, -0.5, 1.06, 1);
      ctx.restore();
    }
  }
  ctx.restore();
}
