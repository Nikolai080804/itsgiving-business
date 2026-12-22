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
const WEIGHT = 0.12; // of the newest look in the average

export class Pace {
  #rest: number | null = null;
  #body: number | null = null;
  #skipped = false;

  /** bodyMs is null when the body was left out of this look. */
  add(restMs: number, bodyMs: number | null): void {
    this.#rest = this.#rest === null ? restMs : this.#rest + (restMs - this.#rest) * WEIGHT;
    if (bodyMs !== null) this.#body = this.#body === null ? bodyMs : this.#body + (bodyMs - this.#body) * WEIGHT;
  }

  /** With face, hands and body, even when the body is only looked at every second time. */
  get averageMs(): number {
    return (this.#rest ?? 0) + (this.#body ?? 0);
  }

  /** Every time on a fast computer, every second time on a slow one. */
  bodyIsDue(): boolean {
    this.#skipped = this.averageMs > SLOW_MS && !this.#skipped;
    return !this.#skipped;
  }
}

/** Pause the hook is asked for while nothing is shown. Undefined keeps its own rhythm. */
export const pauseFor = (averageMs: number): number | undefined =>
  averageMs > SLOW_MS ? Math.min(400, Math.round(averageMs * 2.5)) : undefined;

/** Time between two looks while something is drawn. `follows`: the picture hangs on the face or the hands. */
export function gapWhileDrawing(averageMs: number, follows: boolean): number {
  if (!follows) return 90;
  return averageMs > 20 ? Math.min(250, averageMs * 1.5) : 0;
}
