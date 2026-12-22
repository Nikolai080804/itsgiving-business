/**
 * The user's own memes and sounds, in IndexedDB on the extension's origin. Files are stored as blobs,
 * so nothing is uploaded anywhere. Checks on the files themselves (can it be decoded, is it too long)
 * happen in the studio before saving, see ui/studio/upload.ts.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { MemeReaction, SoundItem } from '../core/types.ts';

interface Schema extends DBSchema {
  files: { key: string; value: Blob };
  memes: { key: string; value: MemeReaction };
  sounds: { key: string; value: SoundItem };
}

const EXPORT_FORMAT = 'its-giving-business/library';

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
export const listUserMemes = async (): Promise<MemeReaction[]> => (await db()).getAll('memes');
export const listUserSounds = async (): Promise<SoundItem[]> => (await db()).getAll('sounds');

/** Saves a meme. Pass the file when it is new or has changed. */
export async function saveUserMeme(meme: MemeReaction, file?: Blob): Promise<void> {
  const tx = (await db()).transaction(['files', 'memes'], 'readwrite');
  if (file) await tx.objectStore('files').put(file, meme.media.key);
  await tx.objectStore('memes').put({ ...meme, origin: 'user' });
  await tx.done;
}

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

interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: 1;
  memes: MemeReaction[];
  sounds: SoundItem[];
  files: Record<string, { type: string; base64: string }>;
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/** One JSON file with everything the user added, to back up or hand to a friend. */
export async function exportLibrary(): Promise<Blob> {
  const [memes, sounds] = await Promise.all([listUserMemes(), listUserSounds()]);
  const files: ExportFile['files'] = {};
  for (const key of [...memes, ...sounds].map((item) => item.media.key)) {
    const blob = await getFile(key);
    if (blob) files[key] = { type: blob.type, base64: await toBase64(blob) };
  }
  const content: ExportFile = { format: EXPORT_FORMAT, version: 1, memes, sounds, files };
  return new Blob([JSON.stringify(content)], { type: 'application/json' });
}

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const ALLOWED_FILE = /^(image\/(png|jpeg|webp|gif|avif)|audio\/[\w.+-]+)$/;

/** Adds memes and sounds from an export. Everything gets a new id, so nothing existing is replaced. */
export async function importLibrary(file: Blob): Promise<{ memes: number; sounds: number }> {
  let content: ExportFile;
  try {
    content = JSON.parse(await file.text()) as ExportFile;
  } catch {
    throw new Error('This is not a library file.');
  }
  if (content?.format !== EXPORT_FORMAT || !Array.isArray(content.memes) || !Array.isArray(content.sounds)) {
    throw new Error('This is not a library file.');
  }
  const blobOf = (key: string): Blob | null => {
    const entry = Object.hasOwn(content.files ?? {}, key) ? content.files[key] : undefined;
    if (!entry || !isText(entry.type, 60) || !ALLOWED_FILE.test(entry.type)) return null;
    return new Blob([Uint8Array.from(atob(entry.base64), (c) => c.charCodeAt(0))], { type: entry.type });
  };
  const soundKeys = new Map<string, string>();
  let memes = 0;
  let sounds = 0;
  for (const sound of content.sounds) {
    const blob = blobOf(sound.media?.key);
    if (!blob || !isText(sound.title, 80)) continue;
    const id = newId('sound');
    soundKeys.set(sound.media.key, id);
    await saveUserSound({ id, title: sound.title, media: { store: 'user', key: id }, durationMs: Number(sound.durationMs) || 0, origin: 'user' }, blob);
    sounds++;
  }
  for (const meme of content.memes) {
    const blob = blobOf(meme.media?.key);
    if (!blob || !isText(meme.title, 80)) continue;
    const id = newId('meme');
    const soundKey = meme.sound?.store === 'user' ? soundKeys.get(meme.sound.key) : undefined;
    await saveUserMeme(
      {
        id,
        kind: 'meme',
        title: meme.title,
        media: { store: 'user', key: id },
        captions: (Array.isArray(meme.captions) ? meme.captions : []).filter((c) => isText(c, 120)).slice(0, 12),
        gesture: isText(meme.gesture, 40) ? meme.gesture : null,
        phrases: (Array.isArray(meme.phrases) ? meme.phrases : []).filter((p) => isText(p, 80)).slice(0, 12),
        sound: soundKey ? { store: 'user', key: soundKey } : meme.sound?.store === 'pack' && isText(meme.sound.key, 80) ? meme.sound : null,
        layout: (['face', 'side', 'lower', 'full'] as const).find((l) => l === meme.layout) ?? 'side',
        durationMs: Math.min(15_000, Math.max(1000, Number(meme.durationMs) || 3500)),
        enabled: meme.enabled !== false,
        origin: 'user',
      },
      blob,
    );
    memes++;
  }
  return { memes, sounds };
}
