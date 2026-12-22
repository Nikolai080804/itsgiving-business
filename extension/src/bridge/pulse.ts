/**
 * Tells whether the engine frame is still there. Chrome says nothing when a frame that holds the other
 * end of a MessagePort goes away, and a crashed frame stays in the page. So we look and ask.
 */

/** Beats without an answer. Loading the models can keep the engine busy for many seconds. */
export const MAX_MISSED = 30;

export class Pulse {
  #frame: { readonly isConnected: boolean };
  #ask: () => void;
  #missed = 0;
  #started = false;

  constructor(frame: { readonly isConnected: boolean }, ask: () => void) {
    this.#frame = frame;
    this.#ask = ask;
  }

  answered(): void {
    this.#started = true;
    this.#missed = 0;
  }

  /** Counts beats, not time: after the computer has slept, a frame is not late but only waking up. */
  beat(): 'alive' | 'lost' {
    if (!this.#frame.isConnected || this.#missed >= MAX_MISSED) return 'lost';
    if (this.#started) this.#missed += 1;
    this.#ask();
    return 'alive';
  }
}
