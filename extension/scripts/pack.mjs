/** Puts the business pack into the build: pack/pack.json plus media/, portraits/ and sounds/. */
import { cp, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');

const effect = (id, title, gesture, durationMs) => ({
  id,
  kind: 'effect',
  effect: id,
  title,
  gesture,
  phrases: [],
  sound: null,
  layout: 'full',
  durationMs,
  enabled: true,
  origin: 'pack',
});

/** Enough to try the extension while the real pack is not there: effects drawn by us, no files. */
const TINY = {
  version: 1,
  reactions: [effect('money-rain', 'Money rain', 'money_rub', 6000), effect('im-out', "I'm out", 'crossed_arms', 4000)],
  people: [],
  sounds: [],
  requestPhrases: ['what would x say'],
  buzzwords: ['synergy', 'leverage', 'alignment', 'bandwidth', 'deep dive', 'circle back', 'low hanging fruit', 'stakeholder', 'roadmap'],
};

/** Returns one line for the build output. */
export async function buildPack(outDir) {
  const source = join(ROOT, 'pack');
  const target = join(outDir, 'pack');
  if (existsSync(join(source, 'pack.json'))) {
    await cp(source, target, { recursive: true });
    return 'pack: copied from pack/';
  }
  await mkdir(target, { recursive: true });
  await writeFile(join(target, 'pack.json'), JSON.stringify(TINY));
  return 'pack: no pack/pack.json, wrote a tiny one with two effects';
}
