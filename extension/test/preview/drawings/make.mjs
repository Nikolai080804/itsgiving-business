/** Writes src/ui/studio/stage/pose-data.ts from specs.ts:   node test/preview/drawings/make.mjs */
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const here = import.meta.dirname;
const folder = mkdtempSync(join(tmpdir(), 'drawings-'));
const outfile = join(folder, 'make.mjs');
await build({ entryPoints: [join(here, 'make.entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'error' });
const { status } = spawnSync(process.execPath, [outfile, join(here, '../../../src/ui/studio/stage/pose-data.ts')], { stdio: 'inherit' });
rmSync(folder, { recursive: true });
process.exitCode = status ?? 1;
