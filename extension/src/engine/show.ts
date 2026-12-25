/** Starts and stops showings: loads the pictures, hands them to the director, sends the sound along. */
import type { Library } from '../core/merge.ts';
import type { Picker } from '../core/picker.ts';
import type { Character, MediaRef, Reaction } from '../core/types.ts';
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
  library(): Library;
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

  reaction(reaction: Reaction, cause: Cause): Promise<void> {
    if (reaction.kind === 'effect' && reaction.effect === 'film') return this.#anyQuote(cause);
    return this.#start(cause, () => this.#cast.reaction(reaction, cause));
  }

  /** A line from this character, by default the one that fits best to what was just said. */
  async quote(character: Character, cause: Cause, context: string, quoteId?: string): Promise<void> {
    const film = this.#o.library().reactions.find((one) => one.kind === 'effect' && one.effect === 'film');
    // Switched off means no film scenes, unless the user clicks on one.
    if (!film || (!film.enabled && cause !== 'user')) return;
    await this.#start(cause, () => {
      const quote = character.quotes.find((one) => one.id === quoteId) ?? pickQuote(character, context, this.#recentQuotes);
      this.#recentQuotes = [...this.#recentQuotes, quote.id].slice(-REMEMBERED_QUOTES);
      return Promise.resolve(this.#cast.film(film, character, quote, cause));
    });
  }

  async #anyQuote(cause: Cause): Promise<void> {
    const { library, picker } = this.#o;
    const character = picker.character(library().characters.filter((one) => one.enabled && one.quotes.length > 0));
    if (character) await this.quote(character, cause, '');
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

  /** A sound of its own, over whatever is on screen. */
  async sound(ref: MediaRef): Promise<void> {
    try {
      await this.#sendSound(ref, () => true);
    } catch (error) {
      this.#o.onProblem(error);
    }
  }

  async #play(showing: Showing): Promise<void> {
    const { director, settings } = this.#o;
    if (!showing.sound || !settings().sounds) return;
    await this.#sendSound(showing.sound, () => director.current === showing);
  }

  /** `wanted` is asked again once the file is read: it may have been switched off or replaced meanwhile. */
  async #sendSound(ref: MediaRef, wanted: () => boolean): Promise<void> {
    const { media, now, send, settings } = this.#o;
    const pcm = await media.sound(ref);
    const { sounds, volume, monitor } = settings();
    if (!pcm || !sounds || !wanted()) return;
    this.#soundUntil = now() + (pcm.length / SOUND_RATE) * 1000;
    const copy = pcm.slice(); // the store keeps its own, this one leaves
    send({ igb: 'sound', pcm: copy, rate: SOUND_RATE, gain: volume, monitor }, [copy.buffer]);
  }
}
