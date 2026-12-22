import type { ActiveScene, EffectScene } from '../types.ts';
import { placeLower, placeNearHead, roomierSide } from '../layout.ts';
import type { Rect } from '../layout.ts';
import type { Pass } from '../pass.ts';
import { card, fitMeme, memeText, roundRect, shadowPad } from '../paint.ts';
import { C } from '../palette.ts';
import { posed } from '../pass.ts';
import { clamp, DEG, LEAVE_MS, lerp, rand, TAU } from '../motion.ts';
import { sprite, stamp } from '../sprites.ts';

const ASPECT = 2.5;
/** The card is there first, then the stamp comes down on it. */
const CARD_MS = 150;
const HIT = 330;
const SHAKE_MS = 260;

/** Red stamp with worn spots, the same ones for the whole showing. */
function stampArt(w: number, h: number, seed: number) {
  return sprite(`im-out:${seed}`, w, h, 2, (g) => {
    g.strokeStyle = C.red;
    g.lineWidth = h * 0.06;
    roundRect(g, h * 0.03, h * 0.03, w - h * 0.06, h - h * 0.06, h * 0.12);
    g.stroke();
    g.lineWidth = h * 0.016;
    roundRect(g, h * 0.095, h * 0.095, w - h * 0.19, h - h * 0.19, h * 0.07);
    g.stroke();
    const fit = fitMeme("I'm out", w - h * 0.36, h * 0.66, 1, h, false);
    memeText(g, fit, w / 2, (h - fit.height) / 2, C.red);
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = C.night;
    for (let i = 0; i < 130; i++) {
      g.globalAlpha = lerp(0.35, 0.9, rand(seed, i * 4 + 3));
      g.beginPath();
      g.arc(rand(seed, i * 4) * w, rand(seed, i * 4 + 1) * h, h * lerp(0.003, 0.013, rand(seed, i * 4 + 2) ** 2), 0, TAU);
      g.fill();
    }
  });
}

export function imOut(c: Pass, scene: EffectScene, { elapsed, remaining, seed }: ActiveScene): void {
  const { ctx, w, h, u, face } = c;
  const spot = (scene.memory['spot'] ??= ((): Rect => {
    const tilt = 7 * DEG;
    const under = placeLower(face, ASPECT, tilt, w, h);
    if (under && under.h >= u * 0.2) return under;
    const side = roomierSide(face, w, rand(seed, 1));
    return placeNearHead({ face, w, h, aspect: ASPECT, tilt, maxH: u * 0.34, side, taste: { beside: 1, lower: 1, upper: 0.9 } }).rect;
  })()) as Rect;
  const at = c.box(spot);
  const leave = clamp(remaining / LEAVE_MS);
  const tilt = (c.mirrored ? 1 : -1) * 5 * DEG;

  const since = elapsed - HIT;
  const shake = since > 0 && since < SHAKE_MS ? (1 - since / SHAKE_MS) ** 2 * Math.sin(since * 0.075) : 0;
  const arrive = clamp(elapsed / CARD_MS);

  const paper = sprite('im-out-card', spot.w, spot.h, shadowPad(u), (g) => card(g, spot.w, spot.h, u));
  posed(
    ctx,
    at,
    { alpha: arrive * leave, scale: lerp(0.86, 1, arrive) * lerp(0.92, 1, leave), tilt: tilt + shake * 0.045, dy: shake * u * 0.012 },
    () => {
      stamp(ctx, paper, at.x, at.y);
      const t = clamp((elapsed - HIT + 130) / 130);
      if (t <= 0) return;
      const m = spot.h * 0.085;
      const inner = { x: at.x + m, y: at.y + m, w: spot.w - 2 * m, h: spot.h - 2 * m };
      const art = stampArt(inner.w, inner.h, seed);
      // Falls faster and faster, as something heavy does.
      posed(ctx, inner, { scale: lerp(2.3, 1, t * t), alpha: clamp(t * 1.6), tilt: (1 - t * t) * 0.16 }, () =>
        stamp(ctx, art, inner.x, inner.y),
      );
    },
  );
}
