/** Chooses captions and reactions without showing the same one twice in a row. Pure, seedable. */
import type { Character, Reaction } from './types.ts';

export type Random = () => number;

/** Small repeatable random generator (mulberry32). */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Picker {
  #random: Random;
  #last = new Map<string, string>();

  constructor(random: Random = Math.random) {
    this.#random = random;
  }

  /** A caption for this reaction, '' when it has none. */
  caption(reactionId: string, captions: readonly string[]): string {
    return this.#pick(`caption:${reactionId}`, captions, (caption) => caption) ?? '';
  }

  /** The reactions on one gesture in turn, so each of them is seen. */
  turn(gesture: string, sharing: readonly Reaction[]): Reaction | null {
    const last = this.#last.get(`gesture:${gesture}`);
    const next = sharing[(sharing.findIndex((reaction) => reaction.id === last) + 1) % sharing.length];
    if (!next) return null;
    this.#last.set(`gesture:${gesture}`, next.id);
    return next;
  }

  /** Any of them, not the one from last time. */
  any(reactions: readonly Reaction[]): Reaction | null {
    return this.#pick('any', reactions, (reaction) => reaction.id);
  }

  /** Somebody to quote, not the one from last time. */
  character(characters: readonly Character[]): Character | null {
    return this.#pick('character', characters, (one) => one.id);
  }

  #pick<T>(slot: string, from: readonly T[], key: (item: T) => string): T | null {
    const last = this.#last.get(slot);
    const fresh = from.length > 1 ? from.filter((item) => key(item) !== last) : from;
    const chosen = fresh[Math.floor(this.#random() * fresh.length)];
    if (chosen === undefined) return null;
    this.#last.set(slot, key(chosen));
    return chosen;
  }
}
