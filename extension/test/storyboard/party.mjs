/**
 * The effects over real footage, with the real models.
 *
 *   node test/storyboard/party.mjs <picture or film> [options]
 *     --out=folder      where the pictures go (default ../local/storyboard/party). Never into the repository.
 *     --name=text       file name of the sheet
 *     --effect=party    party or rainbow
 *     --from=40         second of the film at which the showing starts
 *     --at=200,900      moments in milliseconds, or 0-2000/33 for a row of them
 *     --columns=4  --width=640  --seed=5  --lasts=8350
 *     --film            also writes an mp4 of these moments
 *     --no-card  --no-outline  --mirrored  --soft (no graphics card)
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const ROOT = join(import.meta.dirname, '../..');
const args = process.argv.slice(2);
const source = resolve(args.find((a) => !a.startsWith('--')) ?? '');
const option = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const flag = (name) => args.includes(`--${name}`);
const ffmpeg = [join(homedir(), '.local/bin/ffmpeg'), 'ffmpeg'].find((path) => path === 'ffmpeg' || existsSync(path));
const out = resolve(option('out', join(ROOT, '../local/storyboard/party')));
const name = option('name', 'party');
const lastsMs = Number(option('lasts', 8350));
const moments = option('at', '200,600,1100,1900,3200,4700,6300,7900').split(',').flatMap((part) => {
  const [, from, to, step] = /^(\d+)-(\d+)\/([\d.]+)$/.exec(part) ?? [];
  return from ? Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => Number(from) + i * Number(step)) : [Number(part)];
});

const work = mkdtempSync(join(tmpdir(), 'igb-party-'));
mkdirSync(out, { recursive: true });
let browser;
const watchdog = setTimeout(() => {
  console.error('Took too long, stopping the browser.');
  void browser?.close();
  setTimeout(() => process.exit(3), 1500);
}, 110_000);
try {
  const isFilm = /\.(mp4|mov|webm)$/i.test(source);
  const fit = 'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720';
  if (isFilm) execFileSync(ffmpeg, ['-v', 'error', '-ss', option('from', '0'), '-t', String(Math.max(...moments) / 1000 + 0.3), '-i', source, '-vf', `fps=30,${fit}`, '-q:v', '3', join(work, '%04d.jpg')]);
  else execFileSync(ffmpeg, ['-v', 'error', '-i', source, '-vf', fit, '-q:v', '2', join(work, '0001.jpg')]);
  const pictures = readdirSync(work).sort().map((file) => `/work/${file}`);

  const { outputFiles } = await build({ entryPoints: [join(import.meta.dirname, 'party.ts')], bundle: true, write: false, format: 'iife', target: 'chrome139', logLevel: 'error' });
  const MODELS = [join(ROOT, 'models'), join(ROOT, '../models')];
  const folders = {
    '/public/': [join(ROOT, 'public')],
    '/pack/': [join(ROOT, 'pack')],
    '/memes/': [join(ROOT, '../local/memes')],
    '/work/': [work],
    '/ext/models/': MODELS,
    '/ext/wasm/': [join(ROOT, 'node_modules/@mediapipe/tasks-vision/wasm')],
  };
  const types = { '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.js': 'text/javascript', '.wasm': 'application/wasm' };
  const serve = (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>party</title>' });
    const prefix = Object.keys(folders).find((p) => path.startsWith(p));
    const file = prefix && folders[prefix].map((folder) => normalize(join(folder, path.slice(prefix.length)))).find((one) => existsSync(one));
    if (!file) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: types[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
  };

  browser = await chromium.launch({ channel: 'chromium', headless: true, args: flag('soft') ? ['--disable-gpu'] : ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(`[page] ${e.message}`));
  page.on('console', (m) => m.type() === 'warning' && !/GL Driver Message|OpenGL error checking/.test(m.text()) && console.warn(`[page] ${m.text()}`));
  await page.route('**/*', serve);
  await page.goto('http://localhost/');
  await page.addScriptTag({ content: outputFiles[0].text });
  const result = await page.evaluate((o) => window.party(o), {
    effect: option('effect', 'party'),
    pictures,
    moments,
    startMs: 0,
    lastsMs,
    seed: Number(option('seed', 5)),
    card: !flag('no-card'),
    outline: !flag('no-outline'),
    mirrored: flag('mirrored'),
    slowIsFine: false,
  });
  await browser.close();
  const folder = join(work, 'out');
  mkdirSync(folder);
  result.pictures.forEach((data, i) => writeFileSync(join(folder, `${String(i + 1).padStart(4, '0')}.jpg`), Buffer.from(data, 'base64')));
  const columns = Number(option('columns', 4));
  const rows = Math.ceil(result.pictures.length / columns);
  const sheet = join(out, `${name}.jpg`);
  execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', join(folder, '%04d.jpg'), '-vf', `scale=${option('width', 640)}:-1:flags=lanczos,tile=${columns}x${rows}:padding=4`, '-frames:v', '1', '-q:v', '2', sheet]);
  if (flag('film')) execFileSync(ffmpeg, ['-v', 'error', '-y', '-framerate', '30', '-i', join(folder, '%04d.jpg'), '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', join(out, `${name}.mp4`)]);
  const verdicts = result.log.filter((line) => !line.startsWith('ERROR'));
  for (const line of result.log.filter((one) => one.startsWith('ERROR'))) console.error(line);
  if (flag('outline')) console.log(verdicts.join('\n'));
  else console.log(`outline good ${verdicts.filter((v) => v.includes(':ok')).length} of ${verdicts.length}`);
  console.log(`${sheet}  party ${result.ms.party.toFixed(2)} ms, first ${result.ms.first.toFixed(0)} ms, plain picture ${result.ms.plain.toFixed(2)} ms  (${result.card})`);
} finally {
  clearTimeout(watchdog);
  await browser?.close();
  rmSync(work, { recursive: true, force: true });
}
