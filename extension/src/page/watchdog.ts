/** Watches that an audio context really runs. Tries to wake it, and says so when that does not help. */

const LOOK_EVERY_MS = 1000;
const GIVE_UP_AFTER = 3; // looks in a row without any progress

export class Watchdog {
  #context: Pick<AudioContext, 'state' | 'currentTime' | 'resume'>;
  #giveUp: () => void;
  #timer: ReturnType<typeof setInterval> | undefined;
  #seenTime = 0;
  #stuck = 0;

  constructor(context: Pick<AudioContext, 'state' | 'currentTime' | 'resume'>, giveUp: () => void) {
    this.#context = context;
    this.#giveUp = giveUp;
  }

  start(): void {
    if (this.#timer !== undefined) return;
    this.#stuck = 0;
    this.#seenTime = this.#context.currentTime;
    this.#timer = setInterval(() => this.#look(), LOOK_EVERY_MS);
  }

  stop(): void {
    clearInterval(this.#timer);
    this.#timer = undefined;
  }

  #look(): void {
    const { state, currentTime } = this.#context;
    // The clock counts too: a context can say "running" while nothing comes out of it.
    const flows = state === 'running' && currentTime > this.#seenTime;
    this.#seenTime = currentTime;
    this.#stuck = flows ? 0 : this.#stuck + 1;
    if (this.#stuck >= GIVE_UP_AFTER) {
      this.stop();
      this.#giveUp();
    } else if (state !== 'running') {
      this.#context.resume().catch(() => {}); // the next look tells
    }
  }
}
