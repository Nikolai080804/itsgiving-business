/** node test/bench/trace.mjs <film> <session> <from> <to>: see trace.entry.ts. Needs live.mjs and train.py folds. */
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../..');
const outfile = join(mkdtempSync(join(tmpdir(), 'igb-trace-')), 'trace.mjs');
await esbuild.build({ entryPoints: [join(import.meta.dirname, 'trace.entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile });
execFileSync('node', ['--max-old-space-size=3000', outfile, join(root, '../local/bench'), ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
