// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), src/director.js.
/**
 * Decides what is on screen and for how long. One showing at a time.
 * Pure: every method gets the time, nothing here starts a timer.
 */
import type { MediaRef } from '../core/types.ts';
import type { ActiveScene, Scene } from './draw/types.ts';

export const TIMES = {
  minHeldMs: 1600,
  maxHeldMs: 6000,
  /** Left after the pose is gone, so the picture can leave instead of vanishing. */
  exitMs: 250,
  /** Gestures rest for this long after a showing. Speech and the popup do not wait. */
  pauseMs: 1200,
  /** A scene that runs by itself gives way to another gesture from here on. Seven seconds of not reacting feel broken. */
  yieldMs: 4000,
  /** No look at the hands for this long: nobody knows whether the pose is still held. */
  blindMs: 500,
} as const;

export type Cause = 'gesture' | 'speech' | 'user';

export interface Showing {
  id: string;
  title: string;
  cause: Cause;
  scene: Scene;
  durationMs: number;
  /** The pose that keeps it on screen. Null when it runs for durationMs whatever the hands do. */
  gesture: string | null;
  sound: MediaRef | null;
  /** Lets go of the pictures. Called once, by the director. */
  release(): void;
}

interface Running {
  showing: Showing;
  startedAt: number;
  seed: number;
  lastLookAt: number;
  releasedAt: number | null;
}

/** Reading time for a quote. */
export const quoteDuration = (text: string): number => Math.min(8000, 2500 + 45 * text.length);

export class Director {
  #running: Running | null = null;
  #pausedUntil = 0;
  #random: () => number;

  constructor(random: () => number = Math.random) {
    this.#random = random;
  }

  /** What is showing. */
  get current(): Showing | null {
    return this.#running?.showing ?? null;
  }

  /** Whether a gesture may start one of these now. */
  free(now: number, next: readonly string[] = []): boolean {
    this.tick(now);
    if (!this.#running) return now >= this.#pausedUntil;
    const { showing, startedAt } = this.#running;
    const scene = showing.cause === 'gesture' && showing.gesture === null;
    return scene && now - startedAt >= TIMES.yieldMs && next.length > 0 && !next.includes(showing.id);
  }

  /** Starts a showing and ends the one before it. */
  show(showing: Showing, now: number): void {
    this.#end(now);
    this.#running = { showing, startedAt: now, seed: this.#seed(), lastLookAt: now, releasedAt: null };
  }

  /** The result of a look at the hands: the pose being held, or null. */
  hold(gesture: string | null, now: number): void {
    const running = this.#running;
    if (!running?.showing.gesture) return;
    running.lastLookAt = now;
    if (gesture === running.showing.gesture) running.releasedAt = null;
    else running.releasedAt ??= now;
  }

  /** Ends whatever has run its time. */
  tick(now: number): void {
    if (this.#running && now >= this.#endsAt(this.#running, now)) this.#end(now);
  }

  /** The stop button. */
  clear(now: number): void {
    this.#end(now);
  }

  /** What to draw, null when the camera should pass through. */
  active(now: number): ActiveScene | null {
    this.tick(now);
    if (!this.#running) return null;
    const { showing, startedAt, seed } = this.#running;
    return { scene: showing.scene, elapsed: now - startedAt, remaining: this.#remaining(this.#running, now), seed };
  }

  /** Id for the page and the status, null when the camera should pass through. */
  activeId(now: number): string | null {
    this.tick(now);
    return this.#running?.showing.id ?? null;
  }

  #seed(): number {
    return Math.floor(this.#random() * 0x7fffffff);
  }

  #end(now: number): void {
    const ended = this.#running;
    if (!ended) return;
    this.#running = null;
    this.#pausedUntil = now + TIMES.pauseMs;
    ended.showing.release();
  }

  #endsAt(running: Running, now: number): number {
    const { showing, startedAt, lastLookAt, releasedAt } = running;
    if (!showing.gesture) return startedAt + showing.durationMs;
    const longest = startedAt + TIMES.maxHeldMs;
    if (releasedAt !== null) return Math.min(longest, Math.max(startedAt + TIMES.minHeldMs, releasedAt + TIMES.exitMs));
    // Behind a site's own background blur the hands cannot be read. Then the meme runs its normal time.
    if (now - lastLookAt > TIMES.blindMs) {
      return Math.min(longest, Math.max(startedAt + showing.durationMs, lastLookAt + TIMES.blindMs + TIMES.exitMs));
    }
    return longest;
  }

  #remaining(running: Running, now: number): number {
    const left = this.#endsAt(running, now) - now;
    const held = running.showing.gesture !== null && running.releasedAt === null && now - running.lastLookAt <= TIMES.blindMs;
    return held && left > TIMES.exitMs ? Infinity : left;
  }
}
