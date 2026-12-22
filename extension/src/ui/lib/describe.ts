/** How memes are fired, in words. */
import type { Reaction } from '../../core/types.ts';
import { GESTURES, type GestureInfo } from '../../core/gestures/catalog.ts';

export const gestureOf = (id: string | null): GestureInfo | null => GESTURES.find((g) => g.id === id) ?? null;

/** 'Thumbs up or say "stonks"' */
export function howToFire(reaction: Pick<Reaction, 'gesture' | 'phrases'>): string {
  const gesture = gestureOf(reaction.gesture)?.label;
  const phrase = reaction.phrases[0] && `say "${reaction.phrases[0]}"`;
  if (gesture && phrase) return `${gesture} or ${phrase}`;
  if (gesture) return gesture;
  return phrase ? phrase.charAt(0).toUpperCase() + phrase.slice(1) : 'Only by click or at random';
}

/** Finds memes by title, gesture, phrase or caption. */
export function matches(reaction: Reaction, search: string): boolean {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [
    reaction.title,
    gestureOf(reaction.gesture)?.label ?? '',
    ...reaction.phrases,
    ...(reaction.kind === 'meme' ? reaction.captions : []),
  ]
    .join(' ')
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

export const seconds = (ms: number): string => `${(ms / 1000).toFixed(1).replace(/\.0$/, '')} s`;
export const percent = (value: number): string => `${Math.round(value * 100)} %`;
