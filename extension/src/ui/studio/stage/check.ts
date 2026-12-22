/** The gesture check without a page: which gesture is next, what was seen, and the report for later. */
import type { GestureId, GestureInfo } from '../../../core/gestures/catalog.ts';
import { toSmall, type SmallFrame } from '../../../core/recording.ts';
import type { RawFrame } from '../../../core/types.ts';

export const REPORT_FORMAT = 'business-meme-gesture-check';
/** Enough to read one line, pick up a glass and hold the pose. */
export const TRY_MS = 10_000;
/** Time to enjoy the meme before the next one is asked for. */
export const REST_MS = 1600;
/** A pose may be held already when it is asked for. It counts, and gets into the report, after this many looks. */
const LOOKS = 5;
/** The last seven seconds are enough to see why a pose was missed. */
const KEEP = 100;

export type Outcome = 'seen' | 'missed' | 'skipped';
export interface Result {
  gesture: GestureId;
  outcome: Outcome;
  /** How long it took, in milliseconds. */
  ms: number;
  /** Other gestures that were read instead. */
  instead: string[];
  frames: SmallFrame[];
}

export interface Report {
  format: typeof REPORT_FORMAT;
  version: string;
  made: string;
  settings: Record<string, string | number | boolean>;
  results: Result[];
}

export type Now =
  | { name: 'trying'; gesture: GestureInfo; number: number; left: number }
  | { name: 'resting'; gesture: GestureInfo; number: number; outcome: Outcome }
  | { name: 'done' };

export class GestureCheck {
  readonly results: Result[] = [];
  #at = 0;
  #since: number;
  #restSince: number | null = null;
  #frames: RawFrame[] = [];
  #instead = new Set<string>();

  constructor(readonly gestures: readonly GestureInfo[], now: number) {
    this.#since = now;
  }

  /** Every look at the camera. */
  look(frame: RawFrame): void {
    if (this.#restSince !== null || !this.gestures[this.#at]) return;
    this.#frames.push(frame);
    if (this.#frames.length > KEEP) this.#frames.shift();
  }

  /** Called a few times a second with the gesture that has just been held long enough. */
  step(fired: string | null, now: number): Now {
    const gesture = this.gestures[this.#at];
    if (!gesture) return { name: 'done' };
    if (this.#restSince !== null) {
      if (now - this.#restSince < REST_MS) return this.#resting(gesture);
      this.#next(now);
      return this.step(null, now);
    }
    if (fired === gesture.id && this.#frames.length >= LOOKS) return this.#end('seen', now);
    if (fired && fired !== gesture.id) this.#instead.add(fired);
    const left = TRY_MS - (now - this.#since);
    return left > 0 ? { name: 'trying', gesture, number: this.#at + 1, left } : this.#end('missed', now);
  }

  skip(now: number): void {
    if (this.#restSince !== null || !this.gestures[this.#at]) return;
    this.#end('skipped', now);
    this.#next(now);
  }

  get missed(): GestureInfo[] {
    return this.gestures.filter((_, i) => this.results[i]?.outcome === 'missed');
  }

  #end(outcome: Outcome, now: number): Now {
    const gesture = this.gestures[this.#at]!;
    const frames = outcome === 'skipped' ? [] : this.#frames.map(toSmall);
    this.results.push({ gesture: gesture.id, outcome, ms: Math.round(now - this.#since), instead: [...this.#instead], frames });
    this.#restSince = now;
    return this.#resting(gesture);
  }

  #resting(gesture: GestureInfo): Now {
    return { name: 'resting', gesture, number: this.#at + 1, outcome: this.results.at(-1)!.outcome };
  }

  #next(now: number): void {
    this.#at += 1;
    this.#since = now;
    this.#restSince = null;
    this.#frames = [];
    this.#instead = new Set();
  }
}
