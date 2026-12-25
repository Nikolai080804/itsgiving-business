/** Everything that can be shown: the shipped pack, the user's changes to it and the user's own files. */
import { useCallback, useEffect, useState } from 'preact/hooks';
import { mergeLibrary, type Library as Merged } from '../../core/merge.ts';
import type { MediaRef, Pack, Reaction, SoundItem } from '../../core/types.ts';
import { deleteUserPicture, deleteUserSound, getFile, listUserMemes, listUserSounds, saveUserPicture } from '../../shared/library.ts';
import { offered } from '../../shared/features.ts';
import type { RuntimeMessage } from '../../shared/protocol.ts';
import type { Overrides } from '../../shared/settings.ts';
import { loadMutedCharacters, loadOverrides, onStoreChange, saveMutedCharacters, saveOverrides } from '../../shared/store.ts';
import { tell } from './messages.ts';
import { overrideFor, withOverride } from './overrides.ts';

export interface Library extends Merged {
  /** As shipped, without the user's changes. */
  original: Map<string, Reaction>;
  overrides: Overrides;
  pack: Pack;
}

let pack: Promise<Pack> | null = null;
export const loadPack = (): Promise<Pack> =>
  (pack ??= fetch(chrome.runtime.getURL('pack/pack.json'))
    .then((r) => r.json() as Promise<Pack>)
    .then((shipped) => offered(shipped)));

export async function loadLibrary(): Promise<Library> {
  const [shipped, overrides, memes, sounds, muted] = await Promise.all([
    loadPack(),
    loadOverrides(),
    listUserMemes(),
    listUserSounds(),
    loadMutedCharacters(),
  ]);
  return {
    ...mergeLibrary(shipped, overrides, memes, sounds, muted),
    pack: shipped,
    overrides,
    original: new Map(shipped.reactions.map((r) => [r.id, r])),
  };
}

/** Running calls load the library again, and so do other open pages of the extension. */
export const libraryChanged = (): Promise<unknown> => tell({ m: 'library-changed' });

/** Saves are read, change, write. One after the other, so that two quick clicks do not undo each other. */
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => {});
  return next;
}

/** `picture` is a file the user gives to this meme. The one it replaces is deleted. */
export const saveShipped = (edited: Reaction, picture?: Blob): Promise<void> =>
  inTurn(async () => {
    const original = (await loadPack()).reactions.find((r) => r.id === edited.id);
    if (!original) return;
    const overrides = await loadOverrides();
    const next: Reaction = picture && edited.kind === 'meme' ? { ...edited, media: await saveUserPicture(picture) } : edited;
    await saveOverrides(withOverride(overrides, edited.id, overrideFor(original, next)));
    const before = overrides[edited.id]?.media;
    if (before && !(next.kind === 'meme' && isSame(before, next.media))) await deleteUserPicture(before);
  });

/** The library itself silences own memes. Shipped memes with the sound need it done here. */
export const removeSound = (sound: SoundItem): Promise<void> =>
  inTurn(async () => {
    await deleteUserSound(sound.id);
    const overrides = await loadOverrides();
    const next = Object.fromEntries(
      Object.entries(overrides).map(([id, o]) => [id, o.sound && isSame(o.sound, sound.media) ? { ...o, sound: null } : o]),
    );
    await saveOverrides(next);
  });

/** Adds changes from a backup, returns how many are new. What the user has changed here already stays. */
export const addChanges = (overrides: Overrides, characters: string[]): Promise<number> =>
  inTurn(async () => {
    const [current, muted] = await Promise.all([loadOverrides(), loadMutedCharacters()]);
    const added = Object.keys(overrides).filter((id) => !Object.hasOwn(current, id));
    const more = [...new Set(characters)].filter((id) => !muted.includes(id));
    if (added.length) await saveOverrides({ ...overrides, ...current });
    if (more.length) await saveMutedCharacters([...muted, ...more]);
    return added.length + more.length;
  });

export const isSame = (a: MediaRef | null, b: MediaRef | null): boolean => a?.store === b?.store && a?.key === b?.key;

export function useLibrary(): { library: Library | null; error: string | null; reload: () => Promise<void> } {
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setLibrary(await loadLibrary());
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, []);
  useEffect(() => {
    void reload();
    const onMessage = (message: RuntimeMessage) => {
      if (message.m === 'library-changed') void reload();
    };
    chrome.runtime.onMessage.addListener(onMessage);
    const stop = onStoreChange((key) => {
      if (key === 'overrides' || key === 'mutedCharacters') void reload();
    });
    return () => {
      chrome.runtime.onMessage.removeListener(onMessage);
      stop();
    };
  }, [reload]);
  return { library, error, reload };
}

export type MediaKind = 'media' | 'sounds';

export async function mediaBlob(ref: MediaRef, kind: MediaKind): Promise<Blob | null> {
  if (ref.store === 'user') return getFile(ref.key);
  return (await fetch(packUrl(ref, kind))).blob();
}

export const packUrl = (ref: MediaRef, kind: MediaKind): string => chrome.runtime.getURL(`pack/${kind}/${ref.key.split('/').map(encodeURIComponent).join('/')}`);

/** Address for an <img>. Own files get a temporary one that is given back when the element goes. */
export function useMediaUrl(ref: MediaRef | null, kind: MediaKind): string | null {
  const [own, setOwn] = useState<string | null>(null);
  const store = ref?.store;
  const key = ref?.key;
  useEffect(() => {
    if (store !== 'user' || !key) return;
    let url: string | null = null;
    let gone = false;
    void getFile(key).then((blob) => {
      if (!blob || gone) return;
      url = URL.createObjectURL(blob);
      setOwn(url);
    });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
      setOwn(null);
    };
  }, [store, key]);
  if (!ref) return null;
  return ref.store === 'pack' ? packUrl(ref, kind) : own;
}
