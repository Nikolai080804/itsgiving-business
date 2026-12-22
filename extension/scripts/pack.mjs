/**
 * Puts the business pack into the build: pack/pack.json plus media/, portraits/ and sounds/.
 *
 * pack/ holds what may be shared. Most famous memes belong to somebody, so their pictures are not in
 * this repository. They live in local/ next to it, which git ignores. A build on a computer that has
 * them is complete, every other build leaves those entries out.
 */
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SHARED = join(ROOT, 'pack');
const LOCAL = join(ROOT, '../local');
const LOCAL_SHELVES = { media: join(LOCAL, 'memes'), portraits: join(LOCAL, 'pack/portraits') };

const json = async (name) => JSON.parse(await readFile(join(SHARED, name), 'utf8'));

/** @param {{ free?: boolean }} [options] free leaves out everything that is only in local/. */
export async function loadPack({ free = false } = {}) {
  const [reactions, { people, requestPhrases }, sounds, buzzwords] = await Promise.all([json('reactions.json'), json('people.json'), json('sounds.json'), json('buzzwords.json')]);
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

  const soundOf = new Map(sounds.map((one) => [one.id, { ...one, media: ref('sounds', one.media), origin: 'pack' }]));
  const pack = {
    version: 1,
    reactions: reactions.flatMap((one) => {
      const sound = one.sound ? soundOf.get(one.sound) : null;
      if (one.sound && !sound) throw new Error(`pack/reactions.json: ${one.id} wants the sound ${one.sound}, which is not in sounds.json`);
      const full = { enabled: true, origin: 'pack', ...one, sound: sound?.media ?? null };
      if (one.kind !== 'meme') return [full];
      const media = ref('media', one.media);
      return media ? [{ ...full, media }] : [];
    }),
    people: people.flatMap((one) => {
      const portrait = ref('portraits', one.portrait);
      return portrait ? [{ ...one, portrait }] : [];
    }),
    sounds: [...soundOf.values()].filter((one) => one.media),
    requestPhrases,
    buzzwords,
  };
  return { pack, files, missing };
}

/** Returns one line for the build output. */
export async function buildPack(outDir, options) {
  const { pack, files, missing } = await loadPack(options);
  const target = join(outDir, 'pack');
  await Promise.all(['media', 'portraits', 'sounds'].map((shelf) => mkdir(join(target, shelf), { recursive: true })));
  await Promise.all(files.map(({ from, to }) => cp(from, join(target, to))));
  await writeFile(join(target, 'pack.json'), JSON.stringify(pack));
  const left = missing.length ? `, left out ${missing.length} whose picture is not on this computer` : '';
  return `pack: ${pack.reactions.length} reactions, ${pack.people.length} people, ${pack.sounds.length} sounds${left}`;
}
