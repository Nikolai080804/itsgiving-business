// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), src/director.js.
/**
 * Decides what is on screen and for how long. One main showing at a time, plus the bingo card.
 * Pure: every method gets the time, nothing here starts a timer.
 */
import type { MediaRef } from '../core/types.ts';
import type { BingoState } from '../shared/protocol.ts';
import type { ActiveScene, BingoScene, Scene } from './draw/types.ts';

export const TIMES = {
  minHeldMs: 1600,
  maxHeldMs: 6000,
  /** Left after the pose is gone, so the picture can leave instead of vanishing. */
  exitMs: 250,
  /** Gestures rest for this long after a showing. Speech and the popup do not wait. */
  pauseMs: 1200,
  /** No look at the hands for this long: nobody knows whether the pose is still held. */
  blindMs: 500,
  bingoTickMs: 3500,
  bingoLineMs: 6000,
} as const;

export type Cause = 'gesture' | 'speech' | 'user';

export interface Showing {
  id: string;
  title: string;
  cause: Cause;
  scene: Exclude<Scene, BingoScene>;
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

interface Card {
  scene: BingoScene;
  startedAt: number;
  until: number;
  seed: number;
}

export interface DirectorEvents {
  /** The card with the completed line has gone: deal a new one. */
  onLineShown?(): void;
  random?(): number;
}

/** Reading time for a quote. */
export const quoteDuration = (text: string): number => Math.min(8000, 2500 + 45 * text.length);

export class Director {
  #running: Running | null = null;
  #card: Card | null = null;
  #pausedUntil = 0;
  #events: DirectorEvents;

  constructor(events: DirectorEvents = {}) {
    this.#events = events;
  }

  /** What is showing, without the bingo card. */
  get current(): Showing | null {
    return this.#running?.showing ?? null;
  }

  /** Whether a gesture may start something now. */
  free(now: number): boolean {
    this.tick(now);
    return !this.#running && now >= this.#pausedUntil;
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

  /** Shows the card after a new tick. `latest` is the square ticked last. */
  bingo(state: BingoState, latest: number | null, now: number): void {
    this.tick(now);
    const until = now + (state.line ? TIMES.bingoLineMs : TIMES.bingoTickMs);
    this.#card = {
      scene: { type: 'bingo', state, latest },
      startedAt: this.#card?.startedAt ?? now,
      seed: this.#card?.seed ?? this.#seed(),
      until,
    };
  }

  /** Ends whatever has run its time. */
  tick(now: number): void {
    if (this.#running && now >= this.#endsAt(this.#running, now)) this.#end(now);
    if (this.#card && now >= this.#card.until) this.hideBingo();
  }

  /** The stop button. */
  clear(now: number): void {
    this.#end(now);
    this.hideBingo();
  }

  hideBingo(): void {
    const line = this.#card?.scene.state.line;
    this.#card = null;
    if (line) this.#events.onLineShown?.();
  }

  /** What to draw, main showing first. */
  scenes(now: number): ActiveScene[] {
    this.tick(now);
    const out: ActiveScene[] = [];
    if (this.#running) {
      const { showing, startedAt, seed } = this.#running;
      out.push({ scene: showing.scene, elapsed: now - startedAt, remaining: this.#remaining(this.#running, now), seed });
    }
    if (this.#card) {
      const { scene, startedAt, until, seed } = this.#card;
      out.push({ scene, elapsed: now - startedAt, remaining: until - now, seed });
    }
    return out;
  }

  /** Id for the page and the status, null when the camera should pass through. */
  activeId(now: number): string | null {
    this.tick(now);
    return this.#running?.showing.id ?? (this.#card ? 'bingo' : null);
  }

  #seed(): number {
    return Math.floor((this.#events.random ?? Math.random)() * 0x7fffffff);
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
