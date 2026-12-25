/**
 * node test/bench/judge.mjs [part ...]: how often gestures fire in the material that extract.mjs has read.
 * Parts: talking, steps, poses, films, checks, user or the name of one film of the user. They run side by side.
 */
import * as esbuild from 'esbuild';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../..');
const bench = join(root, '../local/bench');
const outfile = join(mkdtempSync(join(tmpdir(), 'igb-judge-')), 'judge.mjs');
await esbuild.build({ entryPoints: [join(import.meta.dirname, 'judge.entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile });

const user = join(bench, 'frames/user');
const films = existsSync(user) ? readdirSync(user).filter((one) => one.endsWith('.json')).map((one) => one.replace('.json', '')) : [];
const asked = process.argv.slice(2).flatMap((one) => (one === 'user' ? films : one));
const parts = asked.length ? asked : ['talking', 'steps', 'poses', 'films', ...films, 'checks'];
const texts = new Map();
let failed = 0;
const run = (part) => new Promise((done) => {
  const child = spawn('node', [outfile, bench, part], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
  let text = '';
  child.stdout.on('data', (some) => (text += some));
  child.on('close', (code) => {
    if (code) failed = code;
    texts.set(part, text);
    done();
  });
});
// Three at a time: enough to be quick, few enough to leave room on a laptop with 8 GB.
const waiting = [...parts];
await Promise.all([1, 2, 3].map(async () => {
  for (let part = waiting.shift(); part; part = waiting.shift()) await run(part);
}));
for (const part of parts) process.stdout.write(texts.get(part));
process.exit(failed);
