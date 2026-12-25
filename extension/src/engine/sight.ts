/** From camera picture to "this pose is being held": runs the detector, reads the gesture, times the hold. */
import { toSmall } from '../core/recording.ts';
import { Arming } from '../core/arming.ts';
import type { GestureId } from '../core/gestures/catalog.ts';
import type { TaughtSign } from '../core/gestures/taught.ts';
import type { Pt, RawFrame, Sensitivity } from '../core/types.ts';
import type { Anchors } from '../shared/protocol.ts';
import { gapWhileDrawing, HANDS_LAST_MS, type Detector, type Parts } from './pace.ts';

/** The part of core/gestures that this file needs. */
export interface Reader {
  setTaught(signs: readonly TaughtSign[]): void;
  setSensitivity(sensitivity: Sensitivity): void;
  setWanted(gestures: ReadonlySet<string>): void;
  read(frame: RawFrame): { gesture: GestureId | null };
}

export interface SightParts {
  detector: Detector;
  reader: Reader;
  anchorsOf(frame: RawFrame): Anchors;
  onProblem(error: unknown): void;
}

export interface LookResult {
  /** False when nothing was looked at, or only for the anchors. */
  read: boolean;
  fired: GestureId | null;
  held: GestureId | null;
}

const NOTHING: LookResult = { read: false, fired: null, held: null };
const EVERYTHING: Parts = { face: true, hands: true, body: true };
/** Anchors older than this no longer say where the face is. */
const ANCHORS_LAST_MS = 1000;
const GIVE_UP_AFTER = 3;
const RETRY_MS = 15_000;

const READING_WIDTH = 640;

/**
 * The same look at a picture 640 pixels wide. The page sends small pictures while nothing is shown and
 * full ones while something is. Without this, every hand would seem to jump at each change.
 */
export function atReadingWidth(frame: RawFrame): RawFrame {
  if (frame.w === READING_WIDTH) return frame;
  const k = READING_WIDTH / frame.w;
  const scaled = <T extends { pts: Pt[] }>(part: T): T => ({ ...part, pts: part.pts.map(({ x, y }) => ({ x: x * k, y: y * k })) });
  return {
    ts: frame.ts,
    w: READING_WIDTH,
    h: frame.h * k,
    face: frame.face && scaled(frame.face),
    hands: frame.hands.map(scaled),
    body: frame.body && scaled(frame.body),
  };
}

export const noAnchors = (ts: number): Anchors => ({ ts, face: null });

declare const __E2E__: boolean;

export class Sight {
  #o: SightParts;
  #arming = new Arming('normal');
  #anchors: Anchors = noAnchors(0);
  #lastLookAt = -Infinity;
  #handsAt = -Infinity;
  #failures = 0;
  #failed = false;
  #retryAt = -Infinity;
  /** The pose building up or being held, for the popup. */
  gesture: { id: string; progress: number } | null = null;

  constructor(parts: SightParts) {
    this.#o = parts;
  }

  get state(): Detector['state'] {
    return this.#failed ? 'failed' : this.#o.detector.state;
  }

  get averageMs(): number {
    return this.#o.detector.averageMs;
  }

  /** Hands are in the picture, or were a moment ago. */
  attentive(now: number): boolean {
    return now - this.#handsAt <= HANDS_LAST_MS;
  }

  configure(sensitivity: Sensitivity): void {
    this.#o.reader.setSensitivity(sensitivity);
    this.#arming.setSensitivity(sensitivity);
  }

  /** Signs the user has shown in their own way. */
  teach(signs: readonly TaughtSign[]): void {
    this.#o.reader.setTaught(signs);
  }

  /** Gestures that belong to a meme. Others are not looked for. */
  want(gestures: ReadonlySet<string>): void {
    this.#o.reader.setWanted(gestures);
  }

  /** Loads the models when they are not there yet. Safe to call on every frame. */
  wake(now: number): void {
    const { detector } = this.#o;
    if (detector.state === 'ready' || detector.state === 'loading' || now < this.#retryAt) return;
    this.#retryAt = now + RETRY_MS;
    detector.load().then(
      () => {
        this.#failed = false;
        this.#failures = 0;
      },
      (error: unknown) => {
        this.#failed = true;
        this.#o.onProblem(error);
      },
    );
  }

  /**
   * One look, if one is due.
   * `read`: gestures are wanted and this picture may be read for them.
   * `follow`: what the picture on screen hangs on, null when it hangs on nothing.
   * Throws what the detector throws.
   */
  look(source: ImageBitmap, now: number, o: { read: boolean; follow: Omit<Parts, 'body'> | null; drawing: boolean }): LookResult {
    if (!o.read) this.gesture = null;
    if (this.state !== 'ready' || (!o.read && !o.follow)) return NOTHING;
    if (o.drawing && now - this.#lastLookAt < gapWhileDrawing(this.averageMs, o.follow !== null)) return NOTHING;
    this.#lastLookAt = now;
    let frame: RawFrame;
    try {
      frame = this.#o.detector.look(source, now, o.read ? EVERYTHING : { ...o.follow!, body: false });
      this.#failures = 0;
    } catch (error) {
      // Usually the graphics card dropped the page's context: every further look fails too.
      if (++this.#failures >= GIVE_UP_AFTER) {
        this.#failed = true;
        this.#retryAt = now + RETRY_MS;
        this.#o.detector.close();
      }
      throw error;
    }
    this.#anchors = this.#o.anchorsOf(frame);
    if (frame.hands.length) this.#handsAt = now;
    // For test/bench/live.mjs. Not in the build people get.
    if (typeof __E2E__ !== 'undefined' && __E2E__) console.debug('look', JSON.stringify(toSmall(frame)));
    if (!o.read) return NOTHING;
    const { fired, held, progress } = this.#arming.update(this.#o.reader.read(atReadingWidth(frame)).gesture, frame.ts);
    this.gesture = held && { id: held, progress };
    return { read: true, fired, held: progress >= 1 ? held : null };
  }

  /** Hands the person mask of this picture to `use`. False when there is none. */
  person(source: ImageBitmap, now: number, use: (mask: Float32Array, width: number, height: number) => void): boolean {
    return this.state === 'ready' && this.#o.detector.person(source, now, use);
  }

  /** Where the face was last seen, or nowhere when that is too long ago. */
  anchors(now: number): Anchors {
    return now - this.#lastLookAt <= ANCHORS_LAST_MS ? this.#anchors : noAnchors(now);
  }

  close(): void {
    this.#o.detector.close();
  }
}
