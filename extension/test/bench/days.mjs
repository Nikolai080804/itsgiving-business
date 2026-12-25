/** node test/bench/days.mjs [turns] [calm|normal|lively] [rules] [all]: see days.entry.ts. Needs train.py folds. */
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../..');
const outfile = join(mkdtempSync(join(tmpdir(), 'igb-days-')), 'days.mjs');
await esbuild.build({ entryPoints: [join(import.meta.dirname, 'days.entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile });
execFileSync('node', ['--max-old-space-size=3000', outfile, join(root, '../local/bench'), ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
