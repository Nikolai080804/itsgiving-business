/**
 * Puts the business pack into the build: pack/pack.json plus media/ and sounds/.
 *
 * pack/ holds what may be shared. Most famous memes belong to somebody, so their pictures are not in
 * this repository. They live in local/ next to it, which git ignores. A build on a computer that has
 * them is complete. In every other build those memes are there without a picture: their caption stands
 * over the person's own camera picture, and the user can add a picture in the studio.
 */
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SHARED = join(ROOT, 'pack');
const LOCAL = join(ROOT, '../local');
const LOCAL_SHELVES = { media: join(LOCAL, 'memes') };

const json = async (name) => JSON.parse(await readFile(join(SHARED, name), 'utf8'));

/** @param {{ free?: boolean }} [options] free leaves out every picture that is only in local/. */
export async function loadPack({ free = false } = {}) {
  const [reactions, { characters, requestPhrases }, sounds, bills] = await Promise.all(['reactions.json', 'characters.json', 'sounds.json', 'bills.json'].map(json));
  const files = [];
  const missing = [];

  /** Turns a bare file name into a reference, or null when the file is not here. */
  const ref = (shelf, key) => {
    const places = [join(SHARED, shelf, key), !free && LOCAL_SHELVES[shelf] && join(LOCAL_SHELVES[shelf], key)];
    const from = places.find((path) => path && existsSync(path));
    if (!from) {
      missing.push(key);
      return null;
    }
    files.push({ from, to: join(shelf, key) });
    return { store: 'pack', key };
  };

  for (const { file } of bills) files.push({ from: join(SHARED, 'bills', file), to: join('bills', file) });
  const soundOf = new Map(sounds.map((one) => [one.id, { ...one, media: ref('sounds', one.media), origin: 'pack' }]));
  const pack = {
    version: 2,
    reactions: reactions.map((one) => {
      const sound = one.sound ? soundOf.get(one.sound) : null;
      if (one.sound && !sound) throw new Error(`pack/reactions.json: ${one.id} wants the sound ${one.sound}, which is not in sounds.json`);
      const full = { enabled: true, origin: 'pack', ...one, sound: sound?.media ?? null };
      // A meme without its picture shows lettering, an effect works without.
      return one.media ? { ...full, media: ref('media', one.media) ?? undefined } : full;
    }),
    characters: characters.map((one) => ({ enabled: true, ...one })),
    sounds: [...soundOf.values()].filter((one) => one.media),
    requestPhrases,
  };
  return { pack, files, missing, bills };
}

/** Returns one line for the build output. */
export async function buildPack(outDir, options) {
  const { pack, files, missing } = await loadPack(options);
  const target = join(outDir, 'pack');
  await Promise.all(['media', 'sounds', 'bills'].map((shelf) => mkdir(join(target, shelf), { recursive: true })));
  await Promise.all(files.map(({ from, to }) => cp(from, join(target, to))));
  await writeFile(join(target, 'pack.json'), JSON.stringify(pack));
  const left = missing.length ? `, ${missing.length} of them as lettering, their pictures are not in this build` : '';
  return `pack: ${pack.reactions.length} reactions, ${pack.characters.length} film characters, ${pack.sounds.length} sounds${left}`;
}
