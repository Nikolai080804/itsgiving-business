/** Where the engine reads the user's choices and memes from, and what it decodes ahead. */
import { mergeLibrary, type Library } from '../core/merge.ts';
import type { MediaRef, MemeReaction, Pack, SoundItem } from '../core/types.ts';
import type { Overrides, Settings, StoredBaseline } from '../shared/settings.ts';
import type { Shelf } from './media.ts';

export interface Source {
  settings(): Promise<Settings>;
  overrides(): Promise<Overrides>;
  baseline(): Promise<StoredBaseline | null>;
  mutedPeople(): Promise<string[]>;
  pack(): Promise<Pack>;
  userMemes(): Promise<MemeReaction[]>;
  userSounds(): Promise<SoundItem[]>;
}

export const EMPTY_PACK: Pack = { version: 1, reactions: [], people: [], sounds: [], requestPhrases: [], buzzwords: [] };

export async function readLibrary(source: Source, pack: Pack): Promise<Library> {
  const [overrides, memes, sounds, muted] = await Promise.all([
    source.overrides(),
    source.userMemes(),
    source.userSounds(),
    source.mutedPeople(),
  ]);
  return mergeLibrary(pack, overrides, memes, sounds, muted);
}

/** The files that will be needed, most urgent first: a gesture wants its picture at once, speech has a pause before it. */
export function filesAhead(library: Library, settings: Settings): { ref: MediaRef; title: string; shelf: Shelf }[] {
  const active = library.reactions.filter((one) => one.enabled);
  const byGesture = settings.gestures ? active.filter((one) => one.gesture) : [];
  const rest = active.filter((one) => !byGesture.includes(one));
  const files: { ref: MediaRef; title: string; shelf: Shelf }[] = [];
  for (const { title, sound, ...one } of [...byGesture, ...rest]) {
    if (one.kind === 'meme') files.push({ ref: one.media, title, shelf: 'media' });
    if (sound && settings.sounds) files.push({ ref: sound, title, shelf: 'sounds' });
  }
  if (settings.voice) {
    for (const one of library.people) if (one.enabled) files.push({ ref: one.portrait, title: one.name, shelf: 'portraits' });
  }
  return files;
}
