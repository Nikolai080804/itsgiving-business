/**
 * What the user added or changed as one JSON file, and back. The file may come from somebody else, so
 * pictures and sounds pass the same checks as an upload, and no value is trusted to have the right type.
 */
import { gestureToday } from '../../../core/gestures/catalog.ts';
import type { Layout, MediaRef, SoundItem, UserMeme } from '../../../core/types.ts';
import { getFile, listUserMemes, listUserSounds, newId, saveUserMeme, saveUserPicture, saveUserSound } from '../../../shared/library.ts';
import type { Overrides, ReactionOverride } from '../../../shared/settings.ts';
import { loadMutedCharacters, loadOverrides } from '../../../shared/store.ts';
import { addChanges } from '../../lib/library.ts';
import { LIMITS, linesOf, newMeme } from '../memes/draft.ts';
import { openSound, type OpenedSound } from '../sounds/open.ts';
import { MAX_SECONDS } from '../sounds/wav.ts';
import { prepareImage, type PreparedImage } from '../upload.ts';

export const BACKUP_NAME = 'my-business-memes.json';
const FORMAT = 'its-giving-business/library';
const LIMIT_MB = 200;
const LIMIT_BYTES = LIMIT_MB * 1024 * 1024;
const LIMIT_ENTRIES = 500;

interface Backup {
  format: typeof FORMAT;
  /** 1 had no overrides, 2 had people instead of film characters. */
  version: 3;
  memes: UserMeme[];
  sounds: SoundItem[];
  /** Changes to shipped memes. A picture of the user's own is in `files`. */
  overrides: Overrides;
  mutedCharacters: string[];
  files: Record<string, { type: string; base64: string }>;
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

export async function exportBackup(): Promise<Blob> {
  const [memes, sounds, overrides, mutedCharacters] = await Promise.all([listUserMemes(), listUserSounds(), loadOverrides(), loadMutedCharacters()]);
  const files: Backup['files'] = {};
  const pictures = Object.values(overrides).flatMap(({ media }) => (media ? [{ media }] : []));
  for (const key of [...memes, ...sounds, ...pictures].map((item) => item.media.key)) {
    const blob = await getFile(key);
    if (blob) files[key] = { type: blob.type, base64: await toBase64(blob) };
  }
  const content: Backup = { format: FORMAT, version: 3, memes, sounds, overrides, mutedCharacters, files };
  const file = new Blob([JSON.stringify(content)], { type: 'application/json' });
  // Better no file than one that cannot be imported again.
  if (file.size > LIMIT_BYTES || memes.length + sounds.length + Object.keys(overrides).length + mutedCharacters.length > LIMIT_ENTRIES) {
    throw new Error(`Too much for one file. The limit is ${LIMIT_MB} MB and ${LIMIT_ENTRIES} entries.`);
  }
  return file;
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown, longest: number): value is string => typeof value === 'string' && value !== '' && value.length <= longest;
const LAYOUTS: readonly Layout[] = ['face', 'side', 'lower', 'full'];

function parse(text: string): Json & { memes: unknown[]; sounds: unknown[] } {
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch {
    content = null;
  }
  if (!isObject(content) || content.format !== FORMAT || !Array.isArray(content.memes) || !Array.isArray(content.sounds)) {
    throw new Error(`This is not a backup from this extension. Pick the ${BACKUP_NAME} you exported.`);
  }
  return content as Json & { memes: unknown[]; sounds: unknown[] };
}

/** Same clean-up as in the editor. Undefined when there is nothing usable, which is not the same as an empty list. */
function linesFrom(value: unknown, longest: number): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const lines = linesOf(value.filter((line) => typeof line === 'string').join('\n'), longest);
  return lines.length || !value.length ? lines : undefined;
}

/** How files are checked and opened. Tests bring their own, the real ones need a browser. */
export interface Openers {
  picture: (file: Blob) => Promise<Pick<PreparedImage, 'file'>>;
  sound: (file: Blob) => Promise<Pick<OpenedSound, 'type' | 'duration'>>;
}

export interface Imported {
  memes: number;
  sounds: number;
  /** Shipped memes with changes, and characters switched off. */
  changes: number;
  /** Entries that could not be read. */
  skipped: number;
}

/** Adds what is in a backup. Memes and sounds get new ids, so nothing existing is replaced. */
export async function importBackup(backup: Blob, open: Openers = { picture: prepareImage, sound: openSound }): Promise<Imported> {
  if (backup.size > LIMIT_BYTES) throw new Error(`This file is too large. The limit is ${LIMIT_MB} MB.`);
  const content = parse(await backup.text());
  const files = isObject(content.files) ? content.files : {};
  const changed = Object.entries(isObject(content.overrides) ? content.overrides : {});
  const characters: unknown[] = Array.isArray(content.mutedCharacters) ? content.mutedCharacters : [];
  if (content.memes.length + content.sounds.length + changed.length + characters.length > LIMIT_ENTRIES) {
    throw new Error(`This file has too many entries. The limit is ${LIMIT_ENTRIES}.`);
  }

  let skipped = 0;
  /** A reader throws when its entry is no good. */
  async function readEach<In, Out>(entries: In[], read: (entry: In) => Out | Promise<Out>): Promise<Out[]> {
    const out: Out[] = [];
    for (const entry of entries) {
      try {
        out.push(await read(entry));
      } catch {
        skipped++;
      }
    }
    return out;
  }

  function fileOf(media: unknown): { key: string; file: Blob } {
    if (!isObject(media) || !isText(media.key, 80)) throw new Error('Not a file');
    const stored = Object.hasOwn(files, media.key) ? files[media.key] : null;
    if (!isObject(stored) || typeof stored.base64 !== 'string') throw new Error('No file');
    return { key: media.key, file: new Blob([Uint8Array.from(atob(stored.base64), (c) => c.charCodeAt(0))]) };
  }

  function openEntry(entry: unknown): { entry: Json; title: string; key: string; file: Blob } {
    if (!isObject(entry) || !isText(entry.title, LIMITS.title) || !entry.title.trim()) throw new Error('Not an entry');
    return { entry, title: entry.title.trim(), ...fileOf(entry.media) };
  }

  /** Sound ids of the file and what they are called here. */
  const soundIds = new Map<string, string>();
  const sounds = await readEach(content.sounds, async (raw) => {
    const { title, key, file } = openEntry(raw);
    const { type, duration } = await open.sound(file);
    if (duration > MAX_SECONDS + 1) throw new Error('Too long');
    const id = newId('sound');
    soundIds.set(key, id);
    const item: SoundItem = { id, title, media: { store: 'user', key: id }, durationMs: Math.round(duration * 1000), origin: 'user' };
    return { item, file: file.slice(0, file.size, type) };
  });

  function soundFrom(value: unknown): MediaRef | null | undefined {
    if (value === null) return null;
    if (!isObject(value) || !isText(value.key, 80)) return undefined;
    if (value.store === 'pack') return value.key.includes('..') ? undefined : { store: 'pack', key: value.key };
    const id = value.store === 'user' ? soundIds.get(value.key) : undefined;
    return id ? { store: 'user', key: id } : undefined;
  }

  /** Only what is there and makes sense, the rest keeps its default. */
  function fieldsFrom(entry: Json): ReactionOverride {
    const out: ReactionOverride = {};
    if (typeof entry.enabled === 'boolean') out.enabled = entry.enabled;
    if (entry.gesture === null) out.gesture = null;
    // The backup may be from a version with other gestures.
    const gesture = isText(entry.gesture, 40) && gestureToday(entry.gesture);
    if (gesture) out.gesture = gesture;
    const phrases = linesFrom(entry.phrases, LIMITS.phrase);
    if (phrases) out.phrases = phrases.map((phrase) => phrase.toLowerCase());
    const captions = linesFrom(entry.captions, LIMITS.caption);
    if (captions) out.captions = captions;
    const sound = soundFrom(entry.sound);
    if (sound !== undefined) out.sound = sound;
    const layout = LAYOUTS.find((l) => l === entry.layout);
    if (layout) out.layout = layout;
    if (typeof entry.durationMs === 'number') out.durationMs = Math.min(15_000, Math.max(1000, entry.durationMs));
    return out;
  }

  const memes = await readEach(content.memes, async (raw) => {
    const { entry, title, file } = openEntry(raw);
    const picture = await open.picture(file);
    const item: UserMeme = { ...newMeme(newId('meme'), title), ...fieldsFrom(entry) };
    return { item, file: picture.file };
  });
  /** What the user has changed here already stays, so its pictures are not needed. */
  const here = await loadOverrides();
  const overrides = await readEach(changed, async ([id, raw]) => {
    if (!isObject(raw) || !/^[a-z0-9][\w-]{0,79}$/i.test(id)) throw new Error('Not a change');
    const picture = raw.media === undefined || Object.hasOwn(here, id) ? undefined : (await open.picture(fileOf(raw.media).file)).file;
    const fields = fieldsFrom(raw);
    if (!picture && !Object.keys(fields).length) throw new Error('No change');
    return { id, fields, picture };
  });
  const muted = await readEach(characters, (id) => {
    if (!isText(id, 80)) throw new Error('Not a person');
    return id;
  });

  for (const { item, file } of sounds) await saveUserSound(item, file);
  for (const { item, file } of memes) await saveUserMeme(item, file);
  const fresh: Overrides = {};
  for (const { id, fields, picture } of overrides) fresh[id] = picture ? { ...fields, media: await saveUserPicture(picture) } : fields;
  const changes = await addChanges(fresh, muted);
  return { memes: memes.length, sounds: sounds.length, changes, skipped };
}

export const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/** What the user reads after an import. */
export function importedText({ memes, sounds, changes, skipped }: Imported): string {
  const added = [memes && count(memes, 'meme'), sounds && count(sounds, 'sound'), changes && count(changes, 'change')].filter(Boolean);
  if (!added.length) return skipped ? 'Nothing could be read from this file.' : 'Nothing new in this file.';
  const list = added.length > 1 ? `${added.slice(0, -1).join(', ')} and ${added.at(-1)}` : added[0];
  return `Added ${list}.${skipped ? ` ${skipped} could not be read.` : ''}`;
}
