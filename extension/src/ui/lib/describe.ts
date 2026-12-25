/** How memes are fired, in words. */
import type { Reaction } from '../../core/types.ts';
import { SPEECH } from '../../shared/features.ts';
import { GESTURES, type GestureInfo } from '../../core/gestures/catalog.ts';

export const gestureOf = (id: string | null): GestureInfo | null => GESTURES.find((g) => g.id === id) ?? null;

/** While speech is on hold, nobody is told to say something. */
export const spoken = (phrases: readonly string[]): readonly string[] => (SPEECH ? phrases : []);

/** 'Thumb up', or what to say when no gesture belongs to it. Short enough for a small picture. */
export const cue = ({ gesture, phrases }: Pick<Reaction, 'gesture' | 'phrases'>): string =>
  gestureOf(gesture)?.label ?? (spoken(phrases)[0] ? `"${phrases[0]}"` : 'By click');

/** 'Thumb up or say "stonks"' */
export function howToFire(reaction: Pick<Reaction, 'gesture' | 'phrases'>): string {
  const gesture = gestureOf(reaction.gesture)?.label;
  const phrase = spoken(reaction.phrases)[0] && `say "${reaction.phrases[0]}"`;
  if (gesture && phrase) return `${gesture} or ${phrase}`;
  if (gesture) return gesture;
  return phrase ? phrase.charAt(0).toUpperCase() + phrase.slice(1) : 'By click';
}

/** Finds memes by title, gesture, phrase or caption. */
export function matches(reaction: Reaction, search: string): boolean {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [
    reaction.title,
    gestureOf(reaction.gesture)?.label ?? '',
    ...spoken(reaction.phrases),
    ...(reaction.kind === 'meme' ? reaction.captions : []),
  ]
    .join(' ')
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

export const seconds = (ms: number): string => `${(ms / 1000).toFixed(1).replace(/\.0$/, '')} s`;
export const percent = (value: number): string => `${Math.round(value * 100)} %`;
