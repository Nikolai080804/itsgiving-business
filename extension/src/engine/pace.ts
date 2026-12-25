/** How often to look. Slow computers look less often instead of making the call stutter. Pure. */
import type { RawFrame } from '../core/types.ts';

/** Which models a look needs. */
export interface Parts {
  face: boolean;
  hands: boolean;
  body: boolean;
}

/** The camera's eyes, see detector.ts. An interface so that unit tests need no MediaPipe. */
export interface Detector {
  readonly state: 'idle' | 'loading' | 'ready' | 'failed';
  /** Average time of a look at everything, in milliseconds. */
  readonly averageMs: number;
  load(): Promise<void>;
  look(source: ImageBitmap | OffscreenCanvas, now: number, parts: Parts): RawFrame;
  person(
    source: ImageBitmap | OffscreenCanvas,
    now: number,
    use: (mask: Float32Array, width: number, height: number) => void,
  ): boolean;
  close(): void;
}

const SLOW_MS = 45;
/** How long after a hand was seen another one is expected. Clapping hands blur and are lost again and again. */
export const HANDS_LAST_MS = 1200;
const WEIGHT = 0.12; // of the newest look in the average

export class Pace {
  #rest: number | null = null;
  #body: number | null = null;
  #skipped = false;
  #handsAt = -Infinity;

  /** bodyMs is null when the body was left out of this look. */
  add(restMs: number, bodyMs: number | null): void {
    this.#rest = this.#rest === null ? restMs : this.#rest + (restMs - this.#rest) * WEIGHT;
    if (bodyMs !== null) this.#body = this.#body === null ? bodyMs : this.#body + (bodyMs - this.#body) * WEIGHT;
  }

  /** With face, hands and body, even when the body is only looked at every second time. */
  get averageMs(): number {
    return (this.#rest ?? 0) + (this.#body ?? 0);
  }

  /** Every time on a fast computer or while hands are around, otherwise every second time. `hands`: seen in this picture. */
  bodyIsDue(hands: boolean, now: number): boolean {
    if (hands) this.#handsAt = now;
    const needed = now - this.#handsAt <= HANDS_LAST_MS;
    this.#skipped = !needed && this.averageMs > SLOW_MS && !this.#skipped;
    return !this.#skipped;
  }
}

/**
 * Pause the hook is asked for while nothing is shown. Undefined keeps its own rhythm.
 * `attentive`: hands are in the picture, so a gesture may be on its way. A clap lasts a third of a second, and
 * at five looks a second nobody sees it. That costs power, but only for as long as the hands are there.
 */
export function pauseFor(averageMs: number, attentive = false): number | undefined {
  if (attentive) return Math.round(Math.min(200, Math.max(25, averageMs * 0.8)));
  return averageMs > SLOW_MS ? Math.min(400, Math.round(averageMs * 2.5)) : undefined;
}

/** Time between two looks while something is drawn. `follows`: the picture hangs on the face or the hands. */
export function gapWhileDrawing(averageMs: number, follows: boolean): number {
  if (!follows) return 90;
  return averageMs > 20 ? Math.min(250, averageMs * 1.5) : 0;
}
