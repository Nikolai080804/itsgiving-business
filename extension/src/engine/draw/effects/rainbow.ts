/**
 * "Buy high, sell low", said with full confidence: a rainbow over the head, BUY HIGH up high, SELL LOW down low.
 * The rainbow is light, not paint: it adds to the room behind it and has no hard edge anywhere.
 */
import type { ActiveScene, EffectScene } from '../types.ts';
import type { Pass } from '../pass.ts';
import { glide, posed } from '../pass.ts';
import { C, fade, RAINBOW } from '../palette.ts';
import { clamp, DEG, LEAVE_MS, lerp, outBack, outCubic, smooth } from '../motion.ts';
import { fitMeme, memeTextSprite } from '../paint.ts';
import { stamp } from '../sprites.ts';

const ARC_MS = 1100;
const BUY_AT = 420;
const SELL_AT = 1250;
/** The bow is soft, so it is painted small. */
const SMALL = 0.5;

interface Arc {
  x: number;
  y: number;
  /** Middle of the coloured band, and its width. */
  r: number;
  band: number;
}

/** High enough to clear the hair, wide enough to stand on both sides of the shoulders. Unmirrored. */
function arcAround({ w, h, u, face }: Pass): Arc {
  const band = u * 0.2;
  const highest = h * 0.03 + band / 2;
  const ground = Math.max(face.y + face.h * 1.7, h * 0.86);
  const r = Math.min(ground - highest, w * 0.44);
  // In a narrow picture the bow is small. Then it goes over the head and not through the chest.
  const top = Math.max(highest, face.y - face.h * 0.45);
  return { x: clamp(face.x + face.w / 2, w * 0.38, w * 0.62), y: Math.min(ground, top + r), r, band };
}

let paper: OffscreenCanvas | null = null;

/** The bow alone on black, to be added to the picture. */
function bow(c: Pass, arc: Arc, grown: number, cut: number): OffscreenCanvas | null {
  const [w, h] = [Math.ceil(c.w * SMALL), Math.ceil(c.h * SMALL)];
  if (!paper || paper.width !== w || paper.height !== h) paper = new OffscreenCanvas(w, h);
  const g = paper.getContext('2d');
  if (!g) return null;
  g.reset();
  g.scale(SMALL, SMALL);
  const x = c.px(arc.x);
  const [inner, outer] = [arc.r - arc.band / 2, arc.r + arc.band / 2];
  const ring = (from: number, to: number, strength: number, turned: boolean): void => {
    const light = g.createRadialGradient(x, arc.y, from, x, arc.y, to);
    const colours = turned ? [...RAINBOW].reverse() : RAINBOW;
    colours.forEach((colour, i) => light.addColorStop(i / (colours.length - 1), colour));
    g.globalAlpha = strength;
    g.fillStyle = light;
    g.beginPath();
    g.arc(x, arc.y, to, 0, 2 * Math.PI);
    g.arc(x, arc.y, from, 0, 2 * Math.PI, true);
    g.fill();
  };
  // The sky inside of a real rainbow is brighter than the sky outside of it.
  const glow = g.createRadialGradient(x, arc.y, 0, x, arc.y, inner + arc.band * 0.3);
  glow.addColorStop(0, 'rgba(150, 165, 190, 0.05)');
  glow.addColorStop(0.85, 'rgba(150, 165, 190, 0.2)');
  glow.addColorStop(1, 'rgba(150, 165, 190, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, c.w, c.h);
  g.globalCompositeOperation = 'lighter';
  ring(inner, outer, 1, false);
  // And there is a second, faint one with the colours the other way round.
  ring(outer + arc.band * 0.7, outer + arc.band * 1.9, 0.2, true);

  // It appears from one foot to the other and fades towards the ground. The angles run over the top half.
  g.globalCompositeOperation = 'destination-in';
  g.globalAlpha = 1;
  const seen = g.createConicGradient(Math.PI, x, arc.y);
  const front = 0.5 * grown * 1.2;
  const at = (turn: number): number => {
    const way = c.mirrored ? 0.5 - turn : turn;
    return smooth(-0.01, 0.075, turn) * smooth(-0.01, 0.075, 0.5 - turn) * (1 - smooth(front - 0.1, front, way));
  };
  for (let i = 0; i <= 24; i++) seen.addColorStop(i / 48, `rgba(0, 0, 0, ${at(i / 48).toFixed(3)})`);
  seen.addColorStop(0.501, 'rgba(0, 0, 0, 0)');
  seen.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = seen;
  g.fillRect(0, 0, c.w, c.h);

  // The bow stands behind the person. Where nobody knows their outline, its light gets weaker towards the head.
  g.globalCompositeOperation = 'destination-out';
  if (cut > 0.02 && c.outline) {
    g.save();
    g.globalAlpha = cut;
    if (c.mirrored) g.transform(-1, 0, 0, 1, c.w, 0);
    g.drawImage(c.outline, 0, 0, c.w, c.h);
    g.restore();
  }
  if (cut < 0.98) {
    const { face } = c;
    g.globalAlpha = 1 - cut;
    g.translate(c.px(face.x + face.w / 2), face.y + face.h * 0.4);
    g.scale(face.w * 0.95, face.h);
    const head = g.createRadialGradient(0, 0, 0.55, 0, 0, 1);
    head.addColorStop(0, 'rgba(0, 0, 0, 1)');
    head.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = head;
    g.fillRect(-1, -1, 2, 2);
  }
  return paper;
}

/** One line in meme letters, as large as the picture allows without touching the face. */
function line(c: Pass, text: string, top: number, room: number, since: number, leave: number, tilt: number): void {
  if (since <= 0) return;
  const size = fitMeme(text, c.w * 0.62, room, 1, c.u * 0.17, true).size;
  if (!size) return;
  const words = memeTextSprite(text, size, null);
  const box = { x: (c.w - words.w) / 2, y: top < 0 ? c.h + top - words.h : top, w: words.w, h: words.h };
  posed(c.ctx, box, { scale: lerp(1.35, 1, outBack(since / 240, 1.1)), alpha: clamp(since / 80) * leave, tilt }, () => stamp(c.ctx, words, box.x, box.y));
}

export function rainbow(c: Pass, _scene: EffectScene, { elapsed, remaining }: ActiveScene): void {
  const { ctx, w, h, u, face } = c;
  const leave = clamp(remaining / (LEAVE_MS * 3));
  // Fixed when it appears: a rainbow that follows every nod looks like a hat.
  const arc = (c.memo['arc'] ??= arcAround(c)) as Arc;

  ctx.save();
  // After the rain: the room goes down a little, so that the light has something to stand against.
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = smooth(0, 500, elapsed) * leave;
  const [x, y] = [c.px(face.x + face.w / 2), face.y + face.h * 0.6];
  // Less on the face: people still want to see who is talking.
  const rain = ctx.createRadialGradient(x, y, face.h * 0.35, x, y, face.h * 2.1);
  rain.addColorStop(0, fade(C.navy2, 0.16));
  rain.addColorStop(0.45, fade(C.navy2, 0.46));
  rain.addColorStop(1, fade(C.navy2, 0.6));
  ctx.fillStyle = rain;
  ctx.fillRect(0, 0, w, h);
  const [cut = 0] = glide(c.memo, 'cut', [c.hasPerson ? 1 : 0], elapsed, 130);
  const light = bow(c, arc, outCubic(elapsed / ARC_MS), cut);
  if (light) {
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = leave * (0.94 + 0.06 * Math.sin(elapsed / 420));
    ctx.drawImage(light, 0, 0, w, h);
  }
  ctx.restore();

  const margin = u * 0.045;
  const above = Math.max(u * 0.1, face.y - face.h * 0.2 - margin);
  const below = Math.max(u * 0.1, h - (face.y + face.h) - margin * 1.5);
  line(c, 'Buy high', margin, above, elapsed - BUY_AT, leave, -1.5 * DEG);
  line(c, 'Sell low', -margin, below, elapsed - SELL_AT, leave, 1.2 * DEG);
}
