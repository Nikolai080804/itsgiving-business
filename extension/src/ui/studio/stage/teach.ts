/** Teaching one sign, without a page: sit still, take the pose, hold it. What was seen becomes a TaughtSign. */
import type { GestureInfo } from '../../../core/gestures/catalog.ts';
import { FEATURES } from '../../../core/gestures/features.ts';
import type { TaughtSign } from '../../../core/gestures/taught.ts';
import { gestureOf } from '../../lib/describe.ts';
import type { Look } from './technical/trace.ts';

export const REST_MS = 3000;
/** Enough to read one line and pick up a glass. */
export const POSE_MS = 5000;
export const HOLD_MS = 3000;
/** The first moments of holding still have the way there in them. */
const SETTLE_MS = 500;
/** And the first moments of sitting still the sign before. */
const REST_SETTLE_MS = 1000;
const HELD_LOOKS = 24;
const REST_LOOKS = 10;
const ENOUGH = 6;
const ENOUGH_REST = 3;

export type Part = 'rest' | 'pose' | 'hold';
export type Lesson =
  | { name: 'showing'; part: Part; /** 0..1 of this part that is left. */ left: number }
  | { name: 'learned'; sign: TaughtSign }
  | { name: 'failed'; why: string };

export class Teaching {
  readonly #held: number[][] = [];
  readonly #rest: number[][] = [];
  readonly #others = new Map<string, number>();

  #possible = 0;

  /** `again`: which share of the sign's own pictures would be known again. */
  constructor(readonly gesture: GestureInfo, private readonly since: number, private readonly again: (sign: TaughtSign) => number) {}

  look({ reading }: Look, now: number): void {
    const at = now - this.since;
    if (!reading.row) return;
    const row = Array.from(reading.row, (v) => Math.round(v * 1000) / 1000);
    if (at >= REST_SETTLE_MS && at < REST_MS) this.#rest.push(row);
    const holding = at - REST_MS - POSE_MS;
    if (holding < SETTLE_MS || holding >= HOLD_MS) return;
    this.#held.push(row);
    if (reading.possible.has(this.gesture.id)) this.#possible += 1;
    const { gesture } = reading;
    if (gesture && gesture !== this.gesture.id) this.#others.set(gesture, (this.#others.get(gesture) ?? 0) + 1);
  }

  step(now: number): Lesson {
    const at = now - this.since;
    const parts: [Part, number][] = [['rest', REST_MS], ['pose', POSE_MS], ['hold', HOLD_MS]];
    let start = 0;
    for (const [part, ms] of parts) {
      if (at < start + ms) return { name: 'showing', part, left: 1 - (at - start) / ms };
      start += ms;
    }
    return this.#result();
  }

  #result(): Lesson {
    if (this.#rest.length < ENOUGH_REST) return { name: 'failed', why: 'I could not see you sitting still. Keep your face in the picture.' };
    if (this.#held.length < ENOUGH) return { name: 'failed', why: 'I lost sight of you. Keep your face in the picture.' };
    const [other, looks] = [...this.#others].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    // It would take the meme away from the other sign.
    if (other && looks > this.#held.length / 2) return { name: 'failed', why: `That looks like ${gestureOf(other)!.label}. Show it a little differently.` };
    if (this.#possible < this.#held.length / 2) return { name: 'failed', why: `That was too far from it. ${this.gesture.how}` };
    const sign: TaughtSign = { gesture: this.gesture.id, made: new Date().toISOString(), features: FEATURES, held: spread(this.#held, HELD_LOOKS), rest: spread(this.#rest, REST_LOOKS) };
    // The pose was there from the start, or never.
    if (this.again(sign) < 0.5) return { name: 'failed', why: 'I saw no difference. Sit still first, then show it.' };
    return { name: 'learned', sign };
  }
}

/** Evenly chosen. */
function spread<T>(list: readonly T[], most: number): T[] {
  if (list.length <= most) return [...list];
  return Array.from({ length: most }, (_, i) => list[Math.floor((i * list.length) / most)]!);
}

/** A sign shown again replaces the one from before. */
export const withSign = (signs: readonly TaughtSign[], sign: TaughtSign): TaughtSign[] => [...signs.filter((one) => one.gesture !== sign.gesture), sign];
