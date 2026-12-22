/**
 * Contact sheet of everything the renderer can draw.
 *
 *   node test/storyboard/storyboard.mjs [main|shapes|large] [--time] [--gpu]
 *
 * Needs local/storyboard/person.json (photo, mask, face and palms as shares of the photo) and the
 * pictures in local/memes and local/portraits. Nothing of that is part of the repository.
 * The browser is started once, without a window, and stopped after 45 seconds at the latest.
 */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const local = join(root, '../local');
const args = process.argv.slice(2);
const set = args.find((a) => !a.startsWith('--')) ?? 'main';
const out = join(local, 'storyboard', `${set}.png`);
const LIMIT_MS = 45_000;

if (process.platform === 'darwin') {
  const free = Number(/(\d+)%/.exec(execFileSync('memory_pressure').toString().trim().split('\n').at(-1) ?? '')?.[1] ?? 100);
  console.log(`free memory: ${free}%`);
  if (free < 25) {
    console.error('Too little free memory for a browser, try again later.');
    process.exit(2);
  }
}

const bundle = await build({
  entryPoints: [join(here, 'board.ts')],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'chrome130',
  logLevel: 'error',
});
const script = bundle.outputFiles[0]?.text ?? '';

const folders = { '/public/': join(root, 'public'), '/person/': join(local, 'storyboard'), '/memes/': join(local, 'memes'), '/portraits/': join(local, 'portraits') };
const types = { '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2' };

async function serve(route) {
  const path = decodeURIComponent(new URL(route.request().url()).pathname);
  if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>Storyboard</title>' });
  const prefix = Object.keys(folders).find((p) => path.startsWith(p));
  if (!prefix) return route.fulfill({ status: 404, body: '' });
  try {
    const file = normalize(join(folders[prefix], path.slice(prefix.length)));
    return await route.fulfill({ contentType: types[extname(file)] ?? 'application/octet-stream', body: await readFile(file) });
  } catch {
    return route.fulfill({ status: 404, body: '' });
  }
}

let browser;
const watchdog = setTimeout(() => {
  console.error('Took too long, stopping the browser.');
  // Playwright's own process only, never another browser.
  void browser?.close();
  setTimeout(() => process.exit(3), 1500);
}, LIMIT_MS);

try {
  const started = Date.now();
  browser = await chromium.launch({
    headless: true,
    timeout: 20_000,
    args: args.includes('--gpu') ? ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] : [],
  });
  const page = await browser.newPage();
  page.on('console', (m) => console.log(`[page] ${m.text()}`));
  page.on('pageerror', (e) => console.error(`[page] ${e.message}`));
  await page.route('**/*', serve);
  await page.goto('http://storyboard.test/');
  await page.addScriptTag({ content: script });
  const result = await page.evaluate((o) => window.storyboard(o), { set, time: args.includes('--time') });
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, Buffer.from(result.sheet.split(',')[1] ?? '', 'base64'));
  if (result.errors.length) console.error('Scenes that failed:', result.errors);
  if (Object.keys(result.times).length) console.table(result.times);
  console.log(`${out} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
} finally {
  clearTimeout(watchdog);
  await browser?.close();
}
