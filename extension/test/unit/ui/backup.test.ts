import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserMeme, SoundItem } from '../../../src/core/types.ts';
import { deleteUserMeme, deleteUserPicture, deleteUserSound, getFile, listUserMemes, listUserSounds, saveUserMeme, saveUserPicture, saveUserSound } from '../../../src/shared/library.ts';
import { loadMutedCharacters, loadOverrides, saveMutedCharacters, saveOverrides } from '../../../src/shared/store.ts';
import { newMeme } from '../../../src/ui/studio/memes/draft.ts';
import { exportBackup, importBackup, importedText, type Openers } from '../../../src/ui/studio/settings/backup.ts';

const stored: Record<string, unknown> = {};
vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: async (key: string) => (key in stored ? { [key]: structuredClone(stored[key]) } : {}),
      set: async (change: Record<string, unknown>) => void Object.assign(stored, structuredClone(change)),
    },
  },
});

const meme = (change: Partial<UserMeme> = {}): UserMeme => ({ ...newMeme('meme-1', 'Stonks'), captions: ['UP'], phrases: ['to the moon'], ...change });
const boo: SoundItem = { id: 'sound-1', title: 'Boo', media: { store: 'user', key: 'sound-1' }, durationMs: 1200, origin: 'user' };

/** Stand-ins for the browser: a file is good unless it says "broken". */
const openers = (): Openers & { opened: string[] } => {
  const opened: string[] = [];
  const read = async (file: Blob) => {
    const text = await file.text();
    if (text.includes('broken')) throw new Error('This file is damaged.');
    opened.push(text);
    return text;
  };
  return {
    opened,
    picture: async (file) => ({ file: new Blob([await read(file)], { type: 'image/png' }) }),
    sound: async (file) => ({ type: 'audio/wav', duration: (await read(file)).includes('long') ? 11.5 : 1.2 }),
  };
};
const file = (text: string) => ({ type: 'image/png', base64: btoa(text) });
const backup = (content: object) => new Blob([JSON.stringify({ format: 'its-giving-business/library', version: 3, memes: [], sounds: [], files: {}, ...content })]);

async function empty() {
  for (const { id } of await listUserMemes()) await deleteUserMeme(id);
  for (const { id } of await listUserSounds()) await deleteUserSound(id);
  for (const key of Object.keys(stored)) delete stored[key];
}
beforeEach(empty);

describe('export and import', () => {
  it('brings everything back, also an own sound on a shipped meme', async () => {
    await saveUserSound(boo, new Blob(['boo'], { type: 'audio/wav' }));
    await saveUserMeme(meme({ sound: boo.media, gesture: 'thumb_up', layout: 'full' }), new Blob(['picture'], { type: 'image/png' }));
    await saveOverrides({ drake: { sound: boo.media, captions: [] }, fine: { enabled: false } });
    await saveMutedCharacters(['gordon-gekko']);
    const saved = await exportBackup();
    await empty();

    expect(await importBackup(saved, openers())).toEqual({ memes: 1, sounds: 1, changes: 3, skipped: 0 });
    const [sound] = await listUserSounds();
    const [back] = await listUserMemes();
    expect(sound).toMatchObject({ title: 'Boo', durationMs: 1200 });
    expect(sound!.id).not.toBe('sound-1');
    expect(back).toEqual({ ...meme({ sound: sound!.media, gesture: 'thumb_up', layout: 'full' }), id: back!.id, media: { store: 'user', key: back!.id } });
    expect(await loadOverrides()).toEqual({ drake: { sound: sound!.media, captions: [] }, fine: { enabled: false } });
    expect(await loadMutedCharacters()).toEqual(['gordon-gekko']);
    expect(await (await getFile(back!.id))!.text()).toBe('picture');
    expect((await getFile(sound!.id))!.type).toBe('audio/wav');
  });

  it('writes version 3 with the characters that are switched off', async () => {
    await saveMutedCharacters(['yoda']);
    const content = JSON.parse(await (await exportBackup()).text()) as Record<string, unknown>;
    expect(content).toMatchObject({ version: 3, mutedCharacters: ['yoda'] });
    expect(content).not.toHaveProperty('mutedPeople');
  });

  it.each([
    ['version 1, without changes to shipped memes', { version: 1 }, 0],
    ['version 2, with people instead of film characters', { version: 2, overrides: { fine: { enabled: false } }, mutedPeople: ['peter-drucker'] }, 1],
  ])('still reads a backup of %s', async (_, old, changes) => {
    const result = await importBackup(backup({ ...old, memes: [{ title: 'Old', media: { key: 'a' } }], files: { a: file('a') } }), openers());
    expect(result).toEqual({ memes: 1, sounds: 0, changes, skipped: 0 });
    expect((await listUserMemes()).map((one) => one.title)).toEqual(['Old']);
    expect(await loadMutedCharacters()).toEqual([]);
  });

  it('keeps what the user has changed here already', async () => {
    await saveOverrides({ drake: { enabled: false } });
    const result = await importBackup(backup({ overrides: { drake: { layout: 'full' }, fine: { layout: 'face' } } }), openers());
    expect(result.changes).toBe(1);
    expect(await loadOverrides()).toEqual({ drake: { enabled: false }, fine: { layout: 'face' } });
  });

  it('skips and counts what is broken, and takes the rest', async () => {
    const result = await importBackup(
      backup({
        memes: [null, 7, { title: 'No file', media: { key: 'gone' } }, { title: 'Bad', media: { key: 'b' } }, { title: 'Not text', media: { key: 'c' } }, { title: 'Good', media: { key: 'a' }, captions: 'x', gesture: 5, durationMs: 9e9 }],
        sounds: [{ title: 'Song', media: { key: 'd' } }, 'x'],
        overrides: { drake: null, fine: { layout: 'nowhere' }, __proto__x: 1 },
        mutedCharacters: [null, 'gordon-gekko'],
        files: { a: file('good'), b: file('broken'), c: { type: 'image/png', base64: '%%%' }, d: file('long') },
      }),
      openers(),
    );
    expect(result).toEqual({ memes: 1, sounds: 0, changes: 1, skipped: 11 });
    expect(await listUserMemes()).toMatchObject([{ title: 'Good', captions: [], gesture: null, durationMs: 15_000 }]);
  });

  it('drops empty phrases, because an empty one would match everything', async () => {
    await importBackup(backup({ memes: [{ title: 'A', media: { key: 'a' }, phrases: ['', '   ', ' Buy  Now '] }], files: { a: file('a') } }), openers());
    expect((await listUserMemes())[0]!.phrases).toEqual(['buy now']);
  });

  it('opens every file before the first one is saved', async () => {
    const open = openers();
    const before: number[] = [];
    const { picture } = open;
    open.picture = async (blob) => {
      before.push((await listUserMemes()).length + (await listUserSounds()).length);
      return picture(blob);
    };
    const files = { a: file('a'), b: file('b'), s: file('s') };
    await importBackup(backup({ memes: [{ title: 'A', media: { key: 'a' } }, { title: 'B', media: { key: 'b' } }], sounds: [{ title: 'S', media: { key: 's' } }], files }), open);
    expect(before).toEqual([0, 0]);
    expect(open.opened).toEqual(['s', 'a', 'b']);
  });

  it('refuses other files and files that are too large', async () => {
    for (const text of ['', 'hello', 'null', '[]', '{"memes":[],"sounds":[]}']) {
      await expect(importBackup(new Blob([text]), openers()), text).rejects.toThrow(/^This is not a backup from this extension\./);
    }
    await expect(importBackup(backup({ memes: Array(501).fill(null) }), openers())).rejects.toThrow('too many entries');
    await expect(importBackup({ size: 201 * 1024 * 1024 } as Blob, openers())).rejects.toThrow('The limit is 200 MB.');
  });
});

it('takes the own picture of a shipped meme along, but not over one that is already here', async () => {
  const media = await saveUserPicture(new Blob(['me'], { type: 'image/png' }));
  await saveOverrides({ stonks: { media }, fine: { media: { store: 'user', key: 'gone' } } });
  const saved = await exportBackup();
  const before = openers();
  expect(await importBackup(saved, before)).toMatchObject({ changes: 0 });
  expect(before.opened).toEqual([]);

  await empty();
  await deleteUserPicture(media);
  expect(await importBackup(saved, openers())).toMatchObject({ changes: 1, skipped: 1 });
  const { stonks } = await loadOverrides();
  expect(stonks!.media!.key).not.toBe(media.key);
  expect(await (await getFile(stonks!.media!.key))!.text()).toBe('me');
});

it('says what an import did', () => {
  const none = { memes: 0, sounds: 0, changes: 0, skipped: 0 };
  expect(importedText({ ...none, memes: 3, skipped: 2 })).toBe('Added 3 memes. 2 could not be read.');
  expect(importedText({ memes: 1, sounds: 2, changes: 1, skipped: 0 })).toBe('Added 1 meme, 2 sounds and 1 change.');
  expect(importedText({ ...none, skipped: 1 })).toBe('Nothing could be read from this file.');
  expect(importedText(none)).toBe('Nothing new in this file.');
});

describe('memes and changes from version 1', () => {
  it('move to the gesture that took over, or lose the one that has gone', async () => {
    for (const [id, gesture] of [['a', 'hands_up'], ['b', 'chest_thump'], ['c', 'money_rub'], ['d', 'heart'], ['e', null]] as const) await saveUserMeme(meme({ id, gesture }));
    expect((await listUserMemes()).map((one) => one.gesture)).toEqual(['arms_up', 'fist_on_chest', null, 'heart', null]);
    await saveOverrides({ one: { gesture: 'hands_behind_head' }, two: { gesture: 'asleep', captions: ['mine'] }, three: { gesture: null }, four: { enabled: false } });
    expect(await loadOverrides()).toEqual({ one: { gesture: 'hands_on_head' }, two: { captions: ['mine'] }, three: { gesture: null }, four: { enabled: false } });
  });

  it('are understood in a backup too', async () => {
    const entry = { title: 'Old', media: { key: 'a' }, gesture: 'hands_up' };
    await importBackup(backup({ memes: [entry, { ...entry, gesture: 'phone' }], files: { a: file('ok') } }), openers());
    expect((await listUserMemes()).map((one) => one.gesture).sort()).toEqual(['arms_up', null]);
  });
});
