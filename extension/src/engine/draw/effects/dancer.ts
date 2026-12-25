/** The dancing man from the film as a meme card beside the person. Only on computers that have the picture. */
import type { ActiveScene, EffectScene } from '../types.ts';
import { placeNearHead, roomierSide } from '../layout.ts';
import type { Rect } from '../layout.ts';
import { frameAt, outCubic, pop, rand, tiltOf } from '../motion.ts';
import { roundRect, noShadow, shadow, shadowPad } from '../paint.ts';
import { C } from '../palette.ts';
import { posed } from '../pass.ts';
import type { Pass } from '../pass.ts';
import { sprite, stamp } from '../sprites.ts';

export function dancer(c: Pass, scene: EffectScene, { elapsed, remaining, seed }: ActiveScene, startAt: number): void {
  const since = elapsed - startAt;
  const first = scene.frames?.[0];
  if (since < 0 || !first) return;
  const frame = scene.frames?.[frameAt(scene.delays ?? [], since)] ?? first;
  const { ctx, w, h, u, face } = c;
  const aspect = first.width / first.height;
  const tilt = tiltOf(seed);
  // Stays where it came in: the bills move enough.
  const spot = (c.memo['card'] ??= placeNearHead({
    face,
    w,
    h,
    aspect,
    tilt,
    maxH: u * 0.5,
    side: roomierSide(face, w, rand(seed, 1)),
    taste: { upper: 1, beside: 0.95, lower: 0.6 },
  }).rect) as Rect;
  const at = c.box(spot);
  const border = Math.max(2, u * 0.0085);
  const paper = sprite('dancer', spot.w, spot.h, shadowPad(u) + border, (g) => {
    shadow(g, u, 1.1);
    g.fillStyle = C.white;
    roundRect(g, -border, -border, spot.w + 2 * border, spot.h + 2 * border, u * 0.012);
    g.fill();
    noShadow(g);
  });
  const { scale, alpha } = pop(since, remaining);
  const lean = tilt * (1 + 2.2 * (1 - outCubic(since / 260))) * (c.mirrored ? -1 : 1);
  posed(ctx, at, { scale, alpha, tilt: lean }, () => {
    stamp(ctx, paper, at.x, at.y);
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(frame, at.x, at.y, at.w, at.h);
  });
}
