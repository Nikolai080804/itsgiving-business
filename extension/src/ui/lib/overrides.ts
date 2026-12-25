/**
 * Changes to shipped memes are stored as the difference to the original, so a later version of the
 * pack can still improve everything the user did not touch.
 */
import type { MediaRef, Reaction } from '../../core/types.ts';
import type { Overrides, ReactionOverride } from '../../shared/settings.ts';

const FIELDS = ['enabled', 'gesture', 'phrases', 'captions', 'media', 'sound', 'layout', 'durationMs'] as const;

/** Fields hold plain data in a fixed key order, so their JSON tells whether they are the same. */
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const idOf = (ref: MediaRef | null) => (ref ? [ref.store, ref.key] : null);

/** Only the fields that differ, null when nothing does. */
export function overrideFor(original: Reaction, edited: Reaction): ReactionOverride | null {
  const out: Record<string, unknown> = {};
  for (const field of FIELDS) {
    if (field === 'captions') {
      if (original.kind === 'meme' && edited.kind === 'meme' && !same(original.captions, edited.captions)) out.captions = edited.captions;
    } else if (field === 'media') {
      // Only the user's own files are a change. A picture of the pack may get another name in a later version.
      if (edited.kind === 'meme' && edited.media?.store === 'user') out.media = edited.media;
    } else if (field === 'sound') {
      if (!same(idOf(original.sound), idOf(edited.sound))) out.sound = edited.sound;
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
