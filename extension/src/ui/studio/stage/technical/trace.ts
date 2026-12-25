/**
 * What the technical view draws, between two looks of the detector. Pure.
 *
 * The detector looks 5 to 14 times a second, the picture runs at 30. Points glide from where they were
 * drawn to where they were seen last. They never run ahead: a hand that is gone stays where it was and
 * fades out, because nobody knows where it went.
 */
import { boxOf } from '../../../../core/geometry.ts';
import type { Reading } from '../../../../core/gestures/classify.ts';
import { headFromBody } from '../../../../core/gestures/head.ts';
import type { HandShape, Pt, RawFrame, RawHand } from '../../../../core/types.ts';
import { CHIN, EYE_CORNERS } from './bones.ts';

/** One look at the camera: what was seen and what the reader made of it. */
export interface Look {
  frame: RawFrame;
  reading: Reading;
}

const FADE_IN_MS = 80;
export const FADE_OUT_MS = 200;
/** Without a new look for this long, what is drawn is no longer true. */
const STALE_MS = 1200;
const PACE_MS = 4000;
/** A hand this far from every known one, in shares of the picture, is a new one. */
const NEAR = 0.3;
const VOTES = 4;
/** Points this close to the border count as cut off: the model rarely puts a point outside. */
const EDGE = 0.012;

export type Side = 'Left' | 'Right';
export type Edge = 'top' | 'bottom' | 'side';

/** The border of the picture that cuts the hand off, null when all of it is in the picture. */
export function cutOff(pts: readonly Pt[], w: number, h: number): Edge | null {
  const { x, y, w: width, h: height } = boxOf(pts as Pt[]);
  const out: [Edge, number][] = [
    ['bottom', (y + height) / h - (1 - EDGE)],
    ['top', EDGE - y / h],
    ['side', Math.max(EDGE - x / w, (x + width) / w - (1 - EDGE))],
  ];
  const [edge, by] = out.sort((a, b) => b[1] - a[1])[0]!;
  return by > 0 ? edge : null;
}

/** Points on their way from one look to the next. x and y in turn, in shares of the picture. */
class Gliding {
  readonly at: Float32Array;
  #from: Float32Array;
  #to: Float32Array;

  constructor(pts: readonly Pt[], w: number, h: number) {
    this.#to = shares(pts, w, h);
    this.at = this.#to.slice();
    this.#from = this.#to.slice();
  }

  aim(pts: readonly Pt[], w: number, h: number): void {
    this.#from.set(this.at);
    this.#to = shares(pts, w, h);
  }

  move(k: number): void {
    for (let i = 0; i < this.at.length; i++) this.at[i] = this.#from[i]! + (this.#to[i]! - this.#from[i]!) * k;
  }
}

function shares(pts: readonly Pt[], w: number, h: number): Float32Array {
  const out = new Float32Array(pts.length * 2);
  pts.forEach((p, i) => {
    out[2 * i] = p.x / w;
    out[2 * i + 1] = p.y / h;
  });
  return out;
}

/** Comes in quickly, goes out in 200 ms. */
class Presence {
  #since: number;
  #lost: number | null = null;

  constructor(now: number) {
    this.#since = now;
  }
  seen(now: number): void {
    if (this.#lost !== null) this.#since = now - FADE_IN_MS * this.alpha(now);
    this.#lost = null;
  }
  gone(now: number): void {
    this.#lost ??= now;
  }
  over(now: number): boolean {
    return this.#lost !== null && this.alpha(now) === 0;
  }
  alpha(now: number): number {
    const shown = Math.min(1, Math.max(0, now - this.#since) / FADE_IN_MS);
    return this.#lost === null ? shown : Math.max(0, 1 - (now - this.#lost) / FADE_OUT_MS);
  }
}

interface Part {
  points: Gliding;
  presence: Presence;
}
interface HandPart extends Part {
  side: Side;
  /** Looks that said left minus those that said right. The model changes its mind for single looks. */
  votes: number;
  shape: HandShape;
  score: number;
  cut: Edge | null;
}

export interface TracedHand {
  /** The person's own left or right. */
  side: Side;
  at: Float32Array;
  alpha: number;
  shape: HandShape;
  /** How sure the hand model is of the shape, 0..1. */
  score: number;
  cut: Edge | null;
}

export interface Traced {
  hands: TracedHand[];
  face: { at: Float32Array; alpha: number } | null;
  /** The ruler of every rule: eye, eye, chin, and both ends of the face width. `live` is false while the face is hidden. */
  ruler: { at: Float32Array; live: boolean; alpha: number } | null;
  body: { at: Float32Array; seen: readonly number[]; alpha: number } | null;
  fits: Reading['fits'];
  looksPerSecond: number;
}

/** From the face, or guessed from the shoulders like in the rules. */
function rulerOf({ face, body }: RawFrame): Pt[] | null {
  if (!face) {
    const head = body && headFromBody(body);
    if (!head) return null;
    const { eyes, w } = head;
    const down = eyes.y + 0.8 * w;
    return [{ x: eyes.x - 0.3 * w, y: eyes.y }, { x: eyes.x + 0.3 * w, y: eyes.y }, { x: eyes.x, y: down }, { x: eyes.x - w / 2, y: down }, { x: eyes.x + w / 2, y: down }];
  }
  const box = boxOf(face.pts);
  const half = Math.max(box.w, 0.7 * box.h) / 2; // the same width as in core/gestures/head.ts
  const [centre, bottom] = [box.x + box.w / 2, box.y + box.h];
  return [face.pts[EYE_CORNERS[0]]!, face.pts[EYE_CORNERS[1]]!, face.pts[CHIN]!, { x: centre - half, y: bottom }, { x: centre + half, y: bottom }];
}

const middle = (pts: readonly Pt[], w: number, h: number): Pt => ({ x: pts[9]!.x / w, y: pts[9]!.y / h });

export class Trace {
  #hands: HandPart[] = [];
  #face: Part | null = null;
  #body: (Part & { seen: readonly number[] }) | null = null;
  #ruler: Part | null = null;
  #rulerLive = false;
  #fits: Reading['fits'] = [];
  #nextFits: Reading['fits'] = [];
  #looks: number[] = [];
  #lookAt = -Infinity;
  #glide = { from: 0, ms: 1, even: false };

  /**
   * One look at the camera. Live, the points hurry to where they were seen, most of the way to the next look
   * but never so slow that they trail behind the picture. With `arrive` the moment is known at which they
   * have to be there, and they go evenly.
   */
  look({ frame, reading }: Look, now: number, arrive?: number): void {
    const { w, h, face, body } = frame;
    this.#move(now);
    const there = Math.max(now, arrive ?? now);
    this.#glide = { from: now, ms: arrive === undefined ? Math.min(90, Math.max(50, 0.5 * (now - this.#lookAt))) : Math.max(1, there - now), even: arrive !== undefined };
    if (this.#lookAt <= now) this.#fits = this.#nextFits;
    this.#nextFits = reading.fits;
    this.#lookAt = there;
    this.#looks = [...this.#looks.filter((at) => there - at <= PACE_MS), there];
    this.#seeHands(frame.hands, w, h, now, there);
    this.#face = follow(this.#face, face?.pts ?? null, w, h, now, there);
    const part = follow(this.#body, body?.pts ?? null, w, h, now, there);
    this.#body = part && { ...part, seen: body?.visibility ?? this.#body?.seen ?? [] };
    const ruler = rulerOf(frame);
    this.#rulerLive = face !== null;
    // While the face is hidden the rules go on with the last one for a second. So does the ruler, dashed.
    if (ruler || reading.debug.head !== 'recent') this.#ruler = follow(this.#ruler, ruler, w, h, now, there);
  }

  at(now: number): Traced {
    if (now - this.#lookAt > STALE_MS) this.#loseAll(this.#lookAt + STALE_MS);
    this.#move(now);
    if (now >= this.#lookAt) this.#fits = this.#nextFits;
    this.#hands = this.#hands.filter((one) => !one.presence.over(now));
    const shown = <P extends Part>(part: P | null) => (part && part.presence.alpha(now) > 0 ? part : null);
    const [face, body, ruler] = [shown(this.#face), shown(this.#body), shown(this.#ruler)];
    return {
      hands: this.#hands.filter((one) => one.presence.alpha(now) > 0).map(({ side, shape, score, cut, points, presence }) => ({ side, shape, score, cut, at: points.at, alpha: presence.alpha(now) })),
      face: face && { at: face.points.at, alpha: face.presence.alpha(now) },
      ruler: ruler && { at: ruler.points.at, live: this.#rulerLive, alpha: ruler.presence.alpha(now) },
      body: body && { at: body.points.at, seen: body.seen, alpha: body.presence.alpha(now) },
      fits: this.#fits,
      looksPerSecond: this.#pace(now),
    };
  }

  #parts(): Part[] {
    return [...this.#hands, this.#face, this.#body, this.#ruler].filter((part) => part !== null);
  }

  #pace(now: number): number {
    const looks = this.#looks.filter((at) => now - at <= PACE_MS);
    return looks.length < 2 ? 0 : ((looks.length - 1) * 1000) / (looks.at(-1)! - looks[0]!);
  }

  #move(now: number): void {
    const { from, ms, even } = this.#glide;
    const t = Math.min(1, Math.max(0, now - from) / ms);
    const k = even ? t : 1 - (1 - t) ** 2;
    for (const part of this.#parts()) part.points.move(k);
  }

  /** The detector lists hands in no fixed order, so they are followed by place. */
  #seeHands(hands: readonly RawHand[], w: number, h: number, now: number, there: number): void {
    const free = new Set(this.#hands);
    const taken = new Set<Side>();
    for (const hand of hands) {
      const at = middle(hand.pts, w, h);
      let known: HandPart | null = null;
      let nearest = NEAR;
      for (const part of free) {
        const away = Math.hypot(part.points.at[18]! - at.x, part.points.at[19]! - at.y);
        if (away < nearest) [known, nearest] = [part, away];
      }
      const votes = Math.max(-VOTES, Math.min(VOTES, (known?.votes ?? 0) + (hand.side === 'Left' ? 1 : -1)));
      let side: Side = votes === 0 ? known!.side : votes > 0 ? 'Left' : 'Right';
      if (taken.has(side)) side = side === 'Left' ? 'Right' : 'Left';
      taken.add(side);
      const seen = { side, votes, shape: hand.shape, score: hand.shapeScore, cut: cutOff(hand.pts, w, h) };
      if (known) {
        free.delete(known);
        known.points.aim(hand.pts, w, h);
        known.presence.seen(now);
        Object.assign(known, seen);
      } else this.#hands.push({ ...seen, points: new Gliding(hand.pts, w, h), presence: new Presence(there) });
    }
    for (const part of free) part.presence.gone(now);
  }

  #loseAll(at: number): void {
    for (const part of this.#parts()) part.presence.gone(at);
    this.#fits = this.#nextFits = this.#nextFits.map(({ id }) => ({ id, share: 0 }));
  }
}

function follow<P extends Part>(part: P | null, pts: readonly Pt[] | null, w: number, h: number, now: number, there: number): Part | null {
  if (!pts) {
    part?.presence.gone(now);
    return part;
  }
  if (!part || part.presence.over(now)) return { points: new Gliding(pts, w, h), presence: new Presence(there) };
  part.points.aim(pts, w, h);
  part.presence.seen(now);
  return part;
}
