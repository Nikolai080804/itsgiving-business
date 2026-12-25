/** node test/bench/rows.mjs [variants]: writes local/bench/model/rows.bin for train.py. */
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../..');
const outfile = join(mkdtempSync(join(tmpdir(), 'igb-rows-')), 'rows.mjs');
await esbuild.build({ entryPoints: [join(import.meta.dirname, 'rows.entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile });
execFileSync('node', ['--max-old-space-size=3000', outfile, join(root, '../local/bench'), ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
