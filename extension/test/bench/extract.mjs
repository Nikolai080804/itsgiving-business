/**
 * What the detector sees in films and photos, written down once so that gesture rules can be tried
 * without a browser. Needs a test build (npm run build:e2e) and ffmpeg. Everything stays in local/bench.
 *
 *   node test/bench/extract.mjs talking     local/bench/talking/*.mp4, ten pictures a second
 *   node test/bench/extract.mjs poses       local/bench/poses/<pose>/*.jpg, each held for two seconds
 */
import { chromium } from '@playwright/test';
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';

const ROOT = join(import.meta.dirname, '../..');
const BENCH = join(ROOT, '../local/bench');
const EXTENSION = join(ROOT, 'dist-e2e');
const TYPES = { '.js': 'text/javascript', '.wasm': 'application/wasm', '.jpg': 'image/jpeg' };
const ffmpeg = [join(homedir(), '.local/bin/ffmpeg'), 'ffmpeg'].find((path) => path === 'ffmpeg' || existsSync(path));
const [what = 'talking', only] = process.argv.slice(2);
const HELD = 20;

const folder = mkdtempSync(join(tmpdir(), 'igb-bench-'));
const { outputFiles } = await esbuild.build({ entryPoints: [join(import.meta.dirname, 'extract.entry.ts')], bundle: true, write: false, format: 'iife', target: 'chrome139' });
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.startsWith('/ext/') ? join(EXTENSION, path.slice(5)) : join(folder, path.slice(1));
  if (path === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>bench</title><script src="/page.js"></script>');
  if (path === '/page.js') return res.writeHead(200, { 'content-type': 'text/javascript' }).end(outputFiles[0].text);
  if (!existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
}).listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));

const browser = await chromium.launch({ channel: 'chromium', headless: true });
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const out = join(BENCH, 'frames', what);
  mkdirSync(out, { recursive: true });
  const see = (pictures) => page.evaluate((list) => window.extract(list), pictures);

  if (what === 'talking') {
    for (const film of readdirSync(join(BENCH, 'talking')).filter((name) => name.endsWith('.mp4'))) {
      const name = basename(film, '.mp4');
      mkdirSync(join(folder, name));
      execFileSync(ffmpeg, ['-v', 'error', '-i', join(BENCH, 'talking', film), '-r', '10', '-q:v', '3', join(folder, name, '%04d.jpg')]);
      const pictures = readdirSync(join(folder, name)).sort().map((one) => `/${name}/${one}`);
      const frames = await see(pictures);
      writeFileSync(join(out, `${name}.json`), JSON.stringify(frames));
      console.log(name, frames.length, 'pictures, face in', frames.filter((one) => one.face).length, 'hands in', frames.filter((one) => one.hands.length).length, `${Math.round(await page.evaluate(() => window.averageMs()))} ms each`);
    }
  } else {
    for (const pose of readdirSync(join(BENCH, 'poses'), { withFileTypes: true }).filter((one) => one.isDirectory() && (!only || one.name === only)).map((one) => one.name)) {
      const result = {};
      for (const photo of readdirSync(join(BENCH, 'poses', pose)).filter((name) => name.endsWith('.jpg'))) {
        const target = `${pose}-${photo}`;
        const cut = (filter) => execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', join(BENCH, 'poses', pose, photo), '-vf', filter, '-frames:v', '1', '-q:v', '3', join(folder, target)]);
        // Most photos are not taken by a webcam. Cut them as if they were: the face in the middle, eyes in the upper part.
        let head = null;
        for (const part of [1, 0.6, 0.4]) {
          cut(`crop=iw:ih*${part}:0:0`);
          head ??= await page.evaluate((address) => window.locate(address), `/${target}`);
        }
        // The border is wide enough for every cut.
        const around = (faces) => {
          const [w, h, border] = [head.w * faces, (head.w * faces * 9) / 16, Math.ceil(head.w * faces)];
          return `pad=iw+${2 * border}:ih+${2 * border}:${border}:${border}:color=0xb8bcc4,crop=${Math.round(w)}:${Math.round(h)}:${Math.round(head.x + border - w / 2)}:${Math.round(head.y + border - h * 0.36)},scale=640:360`;
        };
        let best = { hands: -1, filter: 'scale=640:360:force_original_aspect_ratio=decrease,pad=640:360:(ow-iw)/2:(oh-ih)/2:color=0xb8bcc4' };
        // As close as possible with all hands in the picture: that is how people sit in front of a webcam.
        for (const faces of head ? [5.2, 7, 9.5] : []) {
          cut(around(faces));
          const hands = (await see([`/${target}`, `/${target}`])).at(-1).hands.length;
          if (hands > best.hands) best = { hands, filter: around(faces) };
        }
        cut(best.filter);
        if (!head) console.log(`  ${pose}/${photo}: nobody found, whole photo used`);
        result[photo] = await see(Array(HELD).fill(`/${target}`));
      }
      writeFileSync(join(out, `${pose}.json`), JSON.stringify(result));
      console.log(pose, Object.keys(result).length, 'photos');
    }
  }
} finally {
  await browser.close();
  server.close();
  if (process.env.KEEP) console.log(folder);
  else rmSync(folder, { recursive: true, force: true });
}
