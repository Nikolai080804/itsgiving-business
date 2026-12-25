/**
 * The technical view for a picture that is shown a moment later. By then the look after it is known, so the
 * points lie on the hand even while it moves. Live they cannot: a look is only there after the picture. Pure.
 */
import { Trace, type Look, type Traced } from './trace.ts';

const [LEAST_MS, MOST_MS] = [120, 320];
/** Nobody asks for a while when the normal view is recorded. The old looks are of no use then. */
const MOST_WAITING = 20;

/** How much later the picture has to be, so that the look after it is mostly there. */
export function delayFor(looksPerSecond: number, msPerLook: number): number {
  if (!looksPerSecond) return MOST_MS;
  return Math.round(Math.min(MOST_MS, Math.max(LEAST_MS, 1300 / looksPerSecond + msPerLook)));
}

export class Replay {
  #trace = new Trace();
  #coming: Look[] = [];
  /** When the look was taken that the points are on their way to. */
  #aim = -Infinity;
  #shown = -Infinity;

  look(look: Look): void {
    this.#coming.push(look);
    if (this.#coming.length > MOST_WAITING) this.#coming.shift();
  }

  /** What was there at a moment, by the clock of the looks. Moments have to come in order. */
  at(moment: number): Traced {
    this.#shown = Math.max(this.#shown, moment);
    while (this.#coming.length && this.#aim <= this.#shown) {
      const next = this.#coming.shift()!;
      // The way to a look starts at the one before. One that comes too late is hurried after, like live.
      if (next.frame.ts < this.#shown) this.#trace.look(next, this.#shown);
      else this.#trace.look(next, Math.max(this.#aim, 0), next.frame.ts);
      this.#aim = next.frame.ts;
    }
    return this.#trace.at(this.#shown);
  }
}
