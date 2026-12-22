/**
 * Packs the extension for giving away: this-couldve-been-a-meme-<version>.zip, without the memes that
 * belong to somebody. A zip of dist/ would contain them.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { loadPack } from './pack.mjs';

const ROOT = join(import.meta.dirname, '..');
const FOLDER = join(ROOT, 'dist-free');
const { version } = JSON.parse(readFileSync(join(ROOT, 'public/manifest.json'), 'utf8'));
const target = join(ROOT, `this-couldve-been-a-meme-${version}.zip`);

execFileSync('node', [join(ROOT, 'scripts/build.mjs'), '--free'], { stdio: 'inherit' });

// The build has already left them out. This looks at the folder itself, because a mistake here is public.
const { files } = await loadPack({ free: true });
const allowed = new Set(files.map((one) => one.to));
const extra = ['media', 'portraits', 'sounds'].flatMap((shelf) => readdirSync(join(FOLDER, 'pack', shelf)).map((name) => join(shelf, name))).filter((name) => !allowed.has(name));
if (extra.length) {
  console.error(`Not packed. These files may not be given away: ${extra.join(', ')}`);
  process.exit(1);
}

if (existsSync(target)) rmSync(target);
execFileSync('zip', ['-rqX', target, '.', '-x', '.DS_Store', '-x', '*/.DS_Store'], { cwd: FOLDER });
console.log(target);
