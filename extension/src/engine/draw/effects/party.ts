/**
 * Something to celebrate: the lights go down, a mirror ball comes down, bull and bear dance, and behind
 * them two coloured shapes of the person dance along. Those are cut from the last second of the picture,
 * so arms in the air stay in the air and every move comes back a moment later.
 */
import type { ActiveScene, EffectScene } from '../types.ts';
import type { Pass } from '../pass.ts';
import { noteCannons, noteRain } from '../notes.ts';
import { C, fade, NEON, ROOM } from '../palette.ts';
import { clamp, DEG, LEAVE_MS, lerp, outBack, outCubic, rand, smooth, TAU } from '../motion.ts';
import { sprite, stamp } from '../sprites.ts';
import { drawDancer, type Animal } from './dancers.ts';

/** The sound that comes with it runs at the same speed, see scripts/sounds.py. */
export const BEAT_MS = 60_000 / 124;
const CONFETTI = 70;

interface Shape {
  /** Where the middle goes, from the middle of the picture, in picture widths. */
  x: number;
  scale: number;
  colour: string;
  agoMs: number;
  /** Hops on this beat, 0 or 1. */
  turn: number;
}

const SHAPES: Shape[] = [
  { x: -0.2, scale: 0.84, colour: NEON[3], agoMs: 380, turn: 1 },
  { x: 0.2, scale: 0.84, colour: NEON[0], agoMs: 240, turn: 0 },
];

/** 1 on the beat, falling to 0 before the next one. */
const pulse = (elapsed: number): number => (1 - (elapsed % BEAT_MS) / BEAT_MS) ** 2;

function lights(c: Pass, elapsed: number, on: number): void {
  const { ctx, w, h } = c;
  ctx.save();
  // Multiplied, so that a white wall gets dark as well.
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = on;
  const night = ctx.createLinearGradient(0, 0, 0, h);
  night.addColorStop(0, ROOM.top);
  night.addColorStop(1, ROOM.bottom);
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'lighter';
  const beat = Math.floor(elapsed / BEAT_MS);
  const reach = Math.hypot(w, h);
  for (let i = 0; i < 6; i++) {
    const colour = NEON[(i + beat) % NEON.length]!;
    const x = c.px(w * (0.08 + i * 0.168));
    const swing = Math.sin(elapsed / 620 + i * 1.7) * 26 * DEG;
    const width = lerp(5, 9, pulse(elapsed)) * DEG;
    const ray = ctx.createLinearGradient(x, 0, x + Math.sin(swing) * h, h);
    ray.addColorStop(0, fade(colour, 0.5 * on));
    ray.addColorStop(1, fade(colour, 0));
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(x, -h * 0.04);
    ctx.lineTo(x + Math.sin(swing - width) * reach, Math.cos(swing - width) * reach);
    ctx.lineTo(x + Math.sin(swing + width) * reach, Math.cos(swing + width) * reach);
    ctx.fill();
  }
  // Spots thrown by the mirror ball wander over the wall.
  for (let i = 0; i < 34; i++) {
    const drift = (elapsed / 9000 + rand(7, i)) % 1;
    const x = c.px((drift * 1.2 - 0.1) * w);
    const y = (rand(7, i + 100) * 0.95 + 0.03 * Math.sin(elapsed / 500 + i)) * h;
    const size = c.u * lerp(0.008, 0.02, rand(7, i + 200));
    ctx.fillStyle = fade(i % 3 ? C.white : NEON[i % NEON.length]!, lerp(0.2, 0.55, rand(7, i + 300)) * on);
    ctx.beginPath();
    ctx.ellipse(x, y, size * 1.5, size, 0.3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function mirrorBall(c: Pass, elapsed: number): void {
  const { ctx, w, u, face } = c;
  const r = u * 0.12;
  // On the side with more room, so that it does not hang into the hair.
  const left = face.x + face.w / 2 > w / 2;
  const x = c.px(w * (left ? 0.2 : 0.8));
  const y = lerp(-r * 1.4, u * 0.2, outBack(elapsed / 500, 1.2));
  ctx.save();
  ctx.strokeStyle = fade(C.white, 0.6);
  ctx.lineWidth = Math.max(1, u * 0.004);
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, y - r);
  ctx.stroke();
  const step = Math.floor(elapsed / 90) % 6;
  const ball = sprite(`ball:${step}`, 2 * r, 2 * r, u * 0.02, (g) => {
    g.beginPath();
    g.arc(r, r, r, 0, TAU);
    g.clip();
    g.fillStyle = C.navy3;
    g.fillRect(0, 0, 2 * r, 2 * r);
    const rows = 9;
    for (let row = 0; row < rows; row++) {
      const lat = ((row + 0.5) / rows - 0.5) * Math.PI;
      const ring = Math.cos(lat) * r;
      const cells = Math.max(4, Math.round(15 * Math.cos(lat)));
      for (let cell = 0; cell < cells; cell++) {
        const lon = ((cell + step / 6) / cells - 0.5) * Math.PI;
        const px = r + Math.sin(lon) * ring;
        const py = r + Math.sin(lat) * r;
        const glint = rand(3, row * 40 + cell + step * 7);
        g.fillStyle = glint > 0.86 ? C.white : glint > 0.6 ? NEON[(row + cell) % NEON.length]! : fade(C.lilac, 0.25 + glint * 0.7);
        const cw = (Math.cos(lon) * ring * Math.PI) / cells;
        const ch = (r * Math.PI * Math.cos(lat * 0.55)) / rows;
        g.fillRect(px - cw * 0.44, py - ch * 0.42, cw * 0.88, ch * 0.84);
      }
    }
    const shade = g.createRadialGradient(r * 0.65, r * 0.55, r * 0.1, r, r, r);
    shade.addColorStop(0, fade(C.white, 0.35));
    shade.addColorStop(0.45, fade(C.white, 0));
    shade.addColorStop(1, fade(C.night, 0.62));
    g.fillStyle = shade;
    g.fillRect(0, 0, 2 * r, 2 * r);
  });
  stamp(ctx, ball, x - r, y - r);
  ctx.restore();
}

function shapes(c: Pass, elapsed: number, on: number): void {
  const { w, h, face } = c;
  const middle = face.x + face.w / 2;
  const half = Math.floor(elapsed / BEAT_MS);
  const phase = (elapsed % BEAT_MS) / BEAT_MS;
  SHAPES.forEach((d, i) => {
    const come = outBack((elapsed - 200 - i * 110) / 420, 1.3);
    if (come <= 0) return;
    const hopping = half % 2 === d.turn;
    const hop = hopping ? Math.sin(phase * Math.PI) : 0;
    // Squashed a little on landing, which is what makes a hop look heavy.
    const squash = hopping ? 1 : 1 - 0.05 * Math.sin(phase * Math.PI);
    const lean = (hopping ? 1 : -1) * Math.sin(phase * Math.PI) * 7 * DEG * (d.turn ? 1 : -1) * (c.mirrored ? -1 : 1);
    const faces = Math.floor(half / 2) % 2 === 0 ? 1 : -1;
    const x = c.px(clamp(middle + d.x * w, w * 0.1, w * 0.9));
    const drop = (1 - come) * h * 0.7 + h * 0.05;
    c.drawShape(d.colour, d.agoMs, (g) => {
      g.globalAlpha = on;
      g.translate(x, h + drop - hop * h * 0.075);
      g.rotate(lean);
      g.scale(d.scale * faces, d.scale * squash);
      g.translate(-c.px(middle), -h);
    });
  });
}

/** One on each side of the person, in the middle of the space there is. */
function dancers(c: Pass, elapsed: number, on: number): void {
  const { ctx, w, h, face } = c;
  const room = { left: face.x - face.w * 0.35, right: w - face.x - face.w * 1.35 };
  const dance = (animal: Animal, x: number, space: number, late: number) => {
    const come = outBack((elapsed - late) / 450, 1.2);
    if (come <= 0) return;
    const tall = clamp(space * 1.9, h * 0.5, h * 0.8);
    ctx.save();
    ctx.globalAlpha = on;
    ctx.translate(c.px(x), h * 0.985 + (1 - come) * tall * 1.2);
    // The bear dances the mirror image of the bull, and the preview is a mirror image as a whole.
    ctx.scale(tall * ((animal === 'bear') === c.mirrored ? 1 : -1), tall);
    drawDancer(ctx, animal, elapsed / BEAT_MS);
    ctx.restore();
  };
  dance('bull', room.left / 2, room.left, 120);
  dance('bear', w - room.right / 2, room.right, 260);
}

function confetti(c: Pass, seed: number, elapsed: number): void {
  const { ctx, w, h, u } = c;
  for (let i = 0; i < CONFETTI; i++) {
    const id = 7000 + i * 9;
    const fall = lerp(1900, 3400, rand(seed, id));
    const time = elapsed - rand(seed, id + 1) * fall;
    if (time < 0) continue;
    const p = (time % fall) / fall;
    const x = c.px((rand(seed, id + 2 + Math.floor(time / fall)) + Math.sin(p * 9 + i) * 0.02) * w);
    const size = u * lerp(0.012, 0.022, rand(seed, id + 3));
    ctx.save();
    ctx.translate(x, lerp(-0.05, 1.05, p) * h);
    ctx.rotate(p * 9 + i);
    ctx.scale(1, Math.cos(p * 22 + i));
    ctx.fillStyle = i % 6 ? NEON[i % NEON.length]! : C.white;
    ctx.fillRect(-size / 2, -size, size, size * 2);
    ctx.restore();
  }
}

export function party(c: Pass, _scene: EffectScene, { elapsed, remaining, seed }: ActiveScene): void {
  const { ctx, w, h } = c;
  const leave = clamp(remaining / (LEAVE_MS * 2.5));
  const on = outCubic(elapsed / 260) * leave;
  // Without a mask the lights would lie over the face, so they stay dim.
  lights(c, elapsed, c.hasPerson ? on : on * 0.45);
  ctx.globalAlpha = leave;
  mirrorBall(c, elapsed);
  shapes(c, elapsed, leave);
  dancers(c, elapsed, leave);
  ctx.globalAlpha = leave;
  noteRain(c, seed, elapsed, { count: 9, from: 500, size: [0.36, 0.52], fallMs: [2300, 3300], offset: 0, front: false });
  c.drawPerson();
  ctx.globalAlpha = leave;
  confetti(c, seed, elapsed);
  noteRain(c, seed, elapsed, { count: 4, from: 900, size: [0.6, 0.85], fallMs: [1600, 2200], offset: 40000, front: true });
  if (elapsed < 2400) {
    noteCannons(c, seed, elapsed, [
      { x: 0.04, y: 1.02, lean: 0.3 },
      { x: 0.96, y: 1.02, lean: -0.3 },
    ]);
  }
  const flash = 0.7 * (1 - smooth(0, 240, elapsed));
  if (flash > 0) {
    ctx.globalAlpha = flash;
    ctx.fillStyle = C.white;
    ctx.fillRect(0, 0, w, h);
  }
}
