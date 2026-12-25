/**
 * Something to celebrate: the lamps go on, handfuls of dollar bills fly in from both sides and rain down.
 * Nothing is drawn behind the person. The room in the camera picture stays and gets the light of a disco.
 */
import type { Rect } from '../layout.ts';
import type { ActiveScene, EffectScene } from '../types.ts';
import type { Pass } from '../pass.ts';
import { glide } from '../pass.ts';
import { fly, startFlight, type Flight, type Room } from '../bills/flight.ts';
import { plainBills, plainRoom } from '../bills/plain.ts';
import type { Moment } from '../bills/stage.ts';
import { clamp, lerp, smooth } from '../motion.ts';
import { dancer } from './dancer.ts';

/** The music runs at 115 beats a minute and starts on a beat, see scripts/party-sound.py. */
export const BEAT_MS = 60_000 / 115;
/** The music and the entry in pack/reactions.json. Used when nobody says how long it lasts. */
const LASTS_MS = 8350;
const LIGHTS_OUT_MS = 900;

type Colour = readonly [number, number, number];
/** Colour filters as in front of real stage lamps, in linear light. */
const PINK: Colour = [1, 0.13, 0.4];
const AMBER: Colour = [1, 0.46, 0.1];
const BLUE: Colour = [0.12, 0.26, 1];
const VIOLET: Colour = [0.5, 0.12, 1];
/** Left and right lamp, a new pair every four beats. */
const GELS: [Colour, Colour][] = [[PINK, AMBER], [BLUE, PINK], [AMBER, VIOLET], [PINK, BLUE]];

const mix = (a: Colour, b: Colour, t: number): Colour => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function gelsAt(elapsed: number): [Colour, Colour] {
  const bar = Math.floor(elapsed / (4 * BEAT_MS));
  const since = elapsed - bar * 4 * BEAT_MS;
  const now = GELS[bar % GELS.length]!;
  const before = GELS[Math.max(0, bar - 1) % GELS.length]!;
  const t = smooth(0, 140, since);
  return [mix(before[0], now[0], t), mix(before[1], now[1], t)];
}

/** A bill is about as long as a face is wide, so the face says how large money looks where the person sits. */
function roomOf({ w, h, face }: Pass): Room {
  const wide = clamp(w / (face.w * 1.05), 5, 7) * Math.min(1, w / h / 1.5);
  const unit = w / wide;
  const at = { x: (face.x + face.w / 2 - w / 2) / unit, y: (h / 2 - face.y - face.h * 0.45) / unit, rx: (face.w * 0.6) / unit, ry: (face.h * 0.62) / unit };
  return { w: wide, h: h / unit, distance: wide * 0.8, face: at };
}

interface Memory {
  flight?: Flight;
}

export function party(c: Pass, scene: EffectScene, active: ActiveScene): void {
  const { ctx, w, h } = c;
  const { elapsed, remaining, seed } = active;
  const memory = c.memo as Memory;
  const total = Number.isFinite(remaining) ? elapsed + remaining : LASTS_MS;
  if (!memory.flight || memory.flight.seed !== seed) memory.flight = startFlight(roomOf(c), seed, total);
  const { flight } = memory;
  followFace(flight, c);
  flight.deep = c.hasPerson;
  fly(flight, elapsed);

  const since = (elapsed % BEAT_MS) / BEAT_MS;
  const [cut = 0] = glide(c.memo, 'cut', [c.hasPerson ? 1 : 0], elapsed, 130);
  const moment: Moment = {
    mirrored: c.mirrored,
    elapsed,
    on: smooth(0, 260, elapsed) * smooth(0, LIGHTS_OUT_MS, remaining),
    beat: Math.exp(-since * 3.2),
    flash: Math.exp(-elapsed / 150),
    gels: gelsAt(elapsed),
    face: c.face,
    cut: cut < 0.02 ? 0 : cut,
    person: c.outline,
  };
  // Nearly every bill has fallen out of the picture by then.
  const fade = smooth(0, 260, remaining);
  const stage = c.till.stage();
  const card = scene.frames?.length ? () => dancer(c, scene, active, BEAT_MS) : null;

  if (!stage) {
    plainRoom(c, moment);
    if (c.till.textures) plainBills(c, flight, c.till.textures, ['among'], fade);
    card?.();
    if (c.till.textures) plainBills(c, flight, c.till.textures, ['near'], fade);
    return;
  }
  const ahead = Math.max(0, elapsed / 1000 - flight.steps / 120);
  stage.room(c.frame, moment);
  stage.bills(flight, moment, card ? ['behind', 'among'] : ['behind', 'among', 'near'], ahead, fade);
  ctx.drawImage(stage.canvas, 0, 0, w, h);
  if (!card) return;
  card();
  // The bills close to the camera pass in front of the card as well.
  stage.clear();
  stage.bills(flight, moment, ['near'], ahead, fade);
  ctx.drawImage(stage.canvas, 0, 0, w, h);
}

/** The person moves, and the bills must keep off the face where it is now. */
function followFace({ room }: Flight, c: Pass): void {
  const unit = c.w / room.w;
  const { x, y, w, h }: Rect = c.face;
  room.face = { x: (x + w / 2 - c.w / 2) / unit, y: (c.h / 2 - y - h * 0.45) / unit, rx: (w * 0.6) / unit, ry: (h * 0.62) / unit };
}
