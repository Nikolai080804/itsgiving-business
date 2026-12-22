/** node test/bench/judge.mjs: how often gestures fire in the material that extract.mjs has read. */
import * as esbuild from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../..');
const outfile = join(mkdtempSync(join(tmpdir(), 'igb-judge-')), 'judge.mjs');
await esbuild.build({ entryPoints: [join(import.meta.dirname, 'judge.entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile });
process.exit(spawnSync('node', [outfile, join(root, '../local/bench')], { stdio: 'inherit', cwd: root }).status ?? 1);
