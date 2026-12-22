/**
 * Changes to shipped memes are stored as the difference to the original, so a later version of the
 * pack can still improve everything the user did not touch.
 */
import type { Reaction } from '../../core/types.ts';
import type { Overrides, ReactionOverride } from '../../shared/settings.ts';

const FIELDS = ['enabled', 'gesture', 'phrases', 'captions', 'sound', 'layout', 'durationMs'] as const;

/** Fields hold plain data in a fixed key order, so their JSON tells whether they are the same. */
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Only the fields that differ, null when nothing does. */
export function overrideFor(original: Reaction, edited: Reaction): ReactionOverride | null {
  const out: Record<string, unknown> = {};
  for (const field of FIELDS) {
    if (field === 'captions') {
      if (original.kind === 'meme' && edited.kind === 'meme' && !same(original.captions, edited.captions)) out.captions = edited.captions;
    } else if (field === 'sound') {
      const key = (r: Reaction) => (r.sound ? [r.sound.store, r.sound.key] : null);
      if (!same(key(original), key(edited))) out.sound = edited.sound;
    } else if (!same(original[field], edited[field])) {
      out[field] = edited[field];
    }
  }
  return Object.keys(out).length ? (out as ReactionOverride) : null;
}

/** Whether the user edited it. Only switching it off does not count, the switch shows that. */
export const isEdited = (all: Overrides, id: string): boolean => Object.hasOwn(all, id) && Object.keys(all[id]!).some((field) => field !== 'enabled');

/** A copy of all overrides with the one for `id` replaced, or removed when it is null. */
export function withOverride(all: Overrides, id: string, change: ReactionOverride | null): Overrides {
  const { [id]: _old, ...rest } = all;
  return change ? { ...rest, [id]: change } : rest;
}
