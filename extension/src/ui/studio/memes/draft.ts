/** A meme while it is being edited. Lists are plain text with one entry per line. Pure. */
import type { Layout, MediaRef, Reaction, UserMeme } from '../../../core/types.ts';

export interface Draft {
  title: string;
  /** Null for effects, and for memes that come without a picture. */
  media: MediaRef | null;
  captions: string;
  gesture: string | null;
  phrases: string;
  sound: MediaRef | null;
  layout: Layout;
  durationMs: number;
}

/** An imported file is cut to the same limits, see settings/backup.ts. */
export const LIMITS = { title: 80, entries: 12, caption: 120, phrase: 80 } as const;

export const draftOf = (reaction: Reaction): Draft => ({
  title: reaction.title,
  media: reaction.kind === 'meme' ? reaction.media : null,
  captions: reaction.kind === 'meme' ? reaction.captions.join('\n') : '',
  gesture: reaction.gesture,
  phrases: reaction.phrases.join('\n'),
  sound: reaction.sound,
  layout: reaction.layout,
  durationMs: reaction.durationMs,
});

export function linesOf(text: string, longest: number): string[] {
  const lines = text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim().slice(0, longest))
    .filter(Boolean);
  return [...new Set(lines)].slice(0, LIMITS.entries);
}

/** Said before saving, because the rest would be gone without a word. Null when everything fits. */
export function tooMuch(text: string, longest: number): string | null {
  const lines = text.split('\n').map((line) => line.replace(/\s+/g, ' ').trim());
  const fits = new Set(lines.filter(Boolean)).size <= LIMITS.entries && lines.every((line) => line.length <= longest);
  return fits ? null : `Only the first ${LIMITS.entries} lines are kept, ${longest} characters each.`;
}

export function applyDraft<T extends Reaction>(reaction: T, draft: Draft): T {
  const out: Reaction = {
    ...reaction,
    title: draft.title.trim().slice(0, LIMITS.title),
    gesture: draft.gesture,
    phrases: linesOf(draft.phrases.toLowerCase(), LIMITS.phrase),
    sound: draft.sound,
    layout: draft.layout,
    durationMs: draft.durationMs,
  };
  if (out.kind === 'meme') {
    out.captions = linesOf(draft.captions, LIMITS.caption);
    out.media = draft.media;
  }
  return out as T;
}

export const isChanged = (reaction: Reaction, draft: Draft): boolean => JSON.stringify(draftOf(reaction)) !== JSON.stringify(draft);

/** What keeps the draft from being saved, null when nothing does. */
export function problemWith(draft: Draft): string | null {
  return draft.title.trim() ? null : 'Give it a name.';
}

/** One common word would go off in the middle of normal talk. */
export const riskyPhrases = (draft: Draft): string[] => linesOf(draft.phrases.toLowerCase(), LIMITS.phrase).filter((p) => !p.includes(' '));

export const newMeme = (id: string, title: string): UserMeme => ({
  id,
  kind: 'meme',
  title,
  media: { store: 'user', key: id },
  captions: [],
  gesture: null,
  phrases: [],
  sound: null,
  layout: 'side',
  durationMs: 3500,
  enabled: true,
  origin: 'user',
});
