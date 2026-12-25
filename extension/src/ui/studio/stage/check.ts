/** The gesture check without a page: which gesture is next, what was seen, and the report for later. */
import type { GestureId, GestureInfo } from '../../../core/gestures/catalog.ts';
import { toSmall, type SmallFrame } from '../../../core/recording.ts';
import { HintKeeper, hintFor, Reasons } from './hints.ts';
import type { Look } from './technical/trace.ts';

export const REPORT_FORMAT = 'business-meme-gesture-check';
/** Enough to read one line, pick up a glass and hold the pose. */
export const TRY_MS = 10_000;
/** A gesture that is just being held when the time is up gets this much more. */
const GRACE_MS = 1500;
/** No look at the camera for this long: the computer is busy, and nobody can show it anything. */
const STALLED_MS = 500;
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
  /** How close it came at best, 0..1, where 1 fires. */
  closest: number;
  /** The most likely reason why it was missed, in words. */
  why: string | null;
  /** Average brightness of the picture, 0..255. */
  light: number | null;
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
  | { name: 'trying'; gesture: GestureInfo; number: number; left: number; hint: string | null }
  | { name: 'resting'; gesture: GestureInfo; number: number; outcome: Outcome; why: string | null }
  | { name: 'done' };

/** Everything that belongs to one gesture, from the moment it is asked for. */
class Try {
  readonly frames: SmallFrame[] = [];
  readonly instead = new Set<string>();
  readonly hints = new HintKeeper();
  readonly reasons = new Reasons();
  closest = 0;
  light: number | null = null;
  /** What was already held at the start: the last gesture, still in the air. Undefined until the first step. */
  carried: string | null | undefined;

  /** When the gesture itself was last in the picture. */
  fitAt = -Infinity;
  lookAt: number | null = null;
  /** Time in which no picture came. It does not count, up to a limit: a camera that is gone must not stop everything. */
  stalled = 0;

  constructor(readonly since: number) {}

  /** Beyond the usual pause between two looks. */
  waiting(now: number): number {
    return this.lookAt === null ? 0 : Math.max(0, now - this.lookAt - STALLED_MS);
  }
}

export class GestureCheck {
  readonly results: Result[] = [];
  #at = 0;
  #restSince: number | null = null;
  #try: Try;

  constructor(readonly gestures: readonly GestureInfo[], now: number) {
    this.#try = new Try(now);
  }

  /** Every look at the camera. `light` is the brightness of the picture, when it is known. */
  look(look: Look, now: number, light: number | null = null): void {
    const gesture = this.gestures[this.#at];
    if (this.#restSince !== null || !gesture) return;
    const { frames, hints, reasons } = this.#try;
    const mine = this.#try;
    mine.stalled += mine.waiting(now);
    mine.lookAt = now;
    if (look.reading.gesture === gesture.id) mine.fitAt = now;
    frames.push(toSmall(look.frame));
    if (frames.length > KEEP) frames.shift();
    this.#try.light = light ?? this.#try.light;
    this.#try.closest = Math.max(this.#try.closest, look.reading.fits.find((fit) => fit.id === gesture.id)?.share ?? 0);
    const hint = hintFor(gesture.id, look, light);
    // The gesture from before is still in the air. That says nothing about this one.
    const { carried } = this.#try;
    if (hint.id === 'other' && (carried === undefined || carried === look.reading.gesture)) return;
    hints.add(hint, now);
    reasons.add(hint);
  }

  /** Called a few times a second with the gesture that has just been held long enough. */
  step(fired: string | null, now: number): Now {
    if (this.#restSince !== null) {
      if (now - this.#restSince < REST_MS) return this.#resting();
      this.#next(now);
    }
    const gesture = this.gestures[this.#at];
    if (!gesture) return { name: 'done' };
    const mine = this.#try;
    if (mine.carried === undefined) mine.carried = fired;
    else if (fired !== mine.carried) mine.carried = null;
    if (fired === gesture.id && mine.frames.length >= LOOKS) return this.#end('seen', now);
    if (fired && fired !== gesture.id && fired !== mine.carried) mine.instead.add(fired);
    const spent = now - mine.since - Math.min(TRY_MS, mine.stalled + mine.waiting(now));
    const left = Math.max(0, TRY_MS - spent);
    const nearly = now - mine.fitAt <= STALLED_MS && spent < TRY_MS + GRACE_MS;
    return left > 0 || nearly ? { name: 'trying', gesture, number: this.#at + 1, left, hint: mine.hints.shown } : this.#end('missed', now);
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
    const { since, instead, closest, reasons, light, frames } = this.#try;
    this.results.push({
      gesture: this.gestures[this.#at]!.id,
      outcome,
      ms: Math.round(now - since),
      instead: [...instead],
      closest,
      why: outcome === 'missed' ? reasons.best : null,
      light: light === null ? null : Math.round(light),
      frames: outcome === 'skipped' ? [] : frames,
    });
    this.#restSince = now;
    return this.#resting();
  }

  #resting(): Now {
    const { outcome, why } = this.results.at(-1)!;
    return { name: 'resting', gesture: this.gestures[this.#at]!, number: this.#at + 1, outcome, why };
  }

  #next(now: number): void {
    this.#at += 1;
    this.#restSince = null;
    this.#try = new Try(now);
  }
}
