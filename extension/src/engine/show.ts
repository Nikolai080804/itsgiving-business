/** Starts and stops showings: loads the pictures, hands them to the director, sends the sound along. */
import type { Picker } from '../core/picker.ts';
import type { Person, Reaction } from '../core/types.ts';
import type { EngineMessage, EngineStatus } from '../shared/protocol.ts';
import type { Settings } from '../shared/settings.ts';
import { pickQuote } from '../voice/quotes.ts';
import { Cast } from './cast.ts';
import { SOUND_RATE } from './decode.ts';
import type { Cause, Director, Showing } from './director.ts';
import type { MediaStore } from './media.ts';

export interface ShowParts {
  director: Director;
  media: MediaStore;
  picker: Picker;
  settings(): Settings;
  /** Never throws. */
  send(message: EngineMessage, transfer: Transferable[]): void;
  now(): number;
  onProblem(error: unknown): void;
}

/** A picture that took longer than this to load no longer fits the moment. */
const TOO_LATE_MS: Record<Cause, number> = { gesture: 1500, speech: 5000, user: 8000 };
const REMEMBERED_QUOTES = 60;

export class Show {
  #o: ShowParts;
  #cast: Cast;
  /** Counts what was asked for, so that a slow load cannot replace something newer. */
  #ticket = 0;
  #loading = false;
  #soundUntil = -Infinity;
  #recentQuotes: string[] = [];
  lastShown: EngineStatus['lastShown'] = null;

  constructor(parts: ShowParts) {
    this.#o = parts;
    const startedAt = parts.now();
    this.#cast = new Cast({
      media: parts.media,
      picker: parts.picker,
      settings: parts.settings,
      callMs: () => parts.now() - startedAt,
    });
  }

  /** True between asking for a showing and its first frame. */
  get loading(): boolean {
    return this.#loading;
  }

  reaction(reaction: Reaction, cause: Cause, headline?: string): Promise<void> {
    return this.#start(cause, () => this.#cast.reaction(reaction, cause, headline));
  }

  quote(person: Person, cause: Cause, context: string, quoteId?: string): Promise<void> {
    return this.#start(cause, () => {
      const quote = person.quotes.find((one) => one.id === quoteId) ?? pickQuote(person, context, this.#recentQuotes);
      this.#recentQuotes = [...this.#recentQuotes, quote.id].slice(-REMEMBERED_QUOTES);
      return this.#cast.quote(person, quote, cause);
    });
  }

  /** Takes everything off the screen, also what is still loading, and stops the sound. */
  stop(): void {
    this.#ticket++;
    this.#loading = false;
    this.#o.director.clear(this.#o.now());
    this.silence();
  }

  silence(): void {
    this.#soundUntil = -Infinity;
    this.#o.send({ igb: 'silence' }, []);
  }

  async #start(cause: Cause, make: () => Promise<Showing>): Promise<void> {
    const { director, now, onProblem } = this.#o;
    const asked = now();
    const ticket = ++this.#ticket;
    this.#loading = true;
    try {
      const showing = await make();
      const at = now();
      const wanted = ticket === this.#ticket && this.#allowed(cause);
      if (!wanted || at - asked > TOO_LATE_MS[cause]) return showing.release();
      this.#loading = false;
      if (at < this.#soundUntil) this.silence(); // the sound of what is being replaced
      director.show(showing, at);
      this.lastShown = { id: showing.id, title: showing.title, at: Date.now() };
      await this.#play(showing);
    } catch (error) {
      onProblem(error);
    } finally {
      if (ticket === this.#ticket) this.#loading = false;
    }
  }

  /** The user may have switched this part off while the picture was loading. */
  #allowed(cause: Cause): boolean {
    const { enabled, gestures, voice } = this.#o.settings();
    return enabled && (cause !== 'gesture' || gestures) && (cause !== 'speech' || voice);
  }

  async #play(showing: Showing): Promise<void> {
    const { director, media, now, send, settings } = this.#o;
    if (!showing.sound || !settings().sounds) return;
    const pcm = await media.sound(showing.sound);
    const { sounds, volume, monitor } = settings();
    if (!pcm || !sounds || director.current !== showing) return; // switched off or replaced meanwhile
    this.#soundUntil = now() + (pcm.length / SOUND_RATE) * 1000;
    const copy = pcm.slice(); // the store keeps its own, this one leaves
    send({ igb: 'sound', pcm: copy, rate: SOUND_RATE, gain: volume, monitor }, [copy.buffer]);
  }
}
