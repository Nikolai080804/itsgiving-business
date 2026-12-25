/**
 * The user's own memes and sounds, in IndexedDB on the extension's origin. Files are stored as blobs,
 * so nothing is uploaded anywhere. Checks on the files themselves (can it be decoded, is it too long)
 * happen in the studio before saving, see ui/studio/upload.ts. Export and import: ui/studio/settings/backup.ts.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { gestureToday } from '../core/gestures/catalog.ts';
import type { MediaRef, SoundItem, UserMeme } from '../core/types.ts';

interface Schema extends DBSchema {
  files: { key: string; value: Blob };
  memes: { key: string; value: UserMeme };
  sounds: { key: string; value: SoundItem };
}

let opened: Promise<IDBPDatabase<Schema>> | null = null;
const db = (): Promise<IDBPDatabase<Schema>> =>
  (opened ??= openDB<Schema>('its-giving-business', 1, {
    upgrade(database) {
      database.createObjectStore('files');
      database.createObjectStore('memes', { keyPath: 'id' });
      database.createObjectStore('sounds', { keyPath: 'id' });
    },
  }));

export const newId = (prefix: string): string => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

export const getFile = async (key: string): Promise<Blob | null> => (await (await db()).get('files', key)) ?? null;
/** Memes from an older version may hang on a gesture that has gone since. Then they come by click and speech only. */
export const listUserMemes = async (): Promise<UserMeme[]> =>
  (await (await db()).getAll('memes')).map((meme) => ({ ...meme, gesture: gestureToday(meme.gesture) }));
export const listUserSounds = async (): Promise<SoundItem[]> => (await db()).getAll('sounds');

/** Saves a meme. Pass the file when it is new or has changed. */
export async function saveUserMeme(meme: UserMeme, file?: Blob): Promise<void> {
  const tx = (await db()).transaction(['files', 'memes'], 'readwrite');
  if (file) await tx.objectStore('files').put(file, meme.media.key);
  await tx.objectStore('memes').put({ ...meme, origin: 'user' });
  await tx.done;
}

/** A picture the user gives to a shipped meme. The meme itself is changed by an override, see ui/lib/library.ts. */
export async function saveUserPicture(file: Blob): Promise<MediaRef> {
  const key = newId('picture');
  await (await db()).put('files', file, key);
  return { store: 'user', key };
}
export const deleteUserPicture = async ({ key }: MediaRef): Promise<void> => (await db()).delete('files', key);

export async function saveUserSound(sound: SoundItem, file?: Blob): Promise<void> {
  const tx = (await db()).transaction(['files', 'sounds'], 'readwrite');
  if (file) await tx.objectStore('files').put(file, sound.media.key);
  await tx.objectStore('sounds').put({ ...sound, origin: 'user' });
  await tx.done;
}

export async function deleteUserMeme(id: string): Promise<void> {
  const tx = (await db()).transaction(['files', 'memes'], 'readwrite');
  const meme = await tx.objectStore('memes').get(id);
  if (meme) await tx.objectStore('files').delete(meme.media.key);
  await tx.objectStore('memes').delete(id);
  await tx.done;
}

/** Memes that used the sound stay and go silent. */
export async function deleteUserSound(id: string): Promise<void> {
  const tx = (await db()).transaction(['files', 'memes', 'sounds'], 'readwrite');
  const sound = await tx.objectStore('sounds').get(id);
  if (sound) {
    await tx.objectStore('files').delete(sound.media.key);
    for (const meme of await tx.objectStore('memes').getAll()) {
      if (meme.sound?.store === 'user' && meme.sound.key === sound.media.key) {
        await tx.objectStore('memes').put({ ...meme, sound: null });
      }
    }
  }
  await tx.objectStore('sounds').delete(id);
  await tx.done;
}
