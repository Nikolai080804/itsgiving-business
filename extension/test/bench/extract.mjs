/**
 * What the detector sees in films and photos, written down once so that gesture rules can be tried
 * without a browser. Needs a test build (npm run build:e2e) and ffmpeg. Everything stays in local/bench.
 *
 *   node test/bench/extract.mjs talking [name]   local/bench/talking/*.mp4
 *   node test/bench/extract.mjs films [pose]     local/bench/films/<pose>/*.mp4, for movements
 *   node test/bench/extract.mjs poses [pose]     local/bench/poses/<pose>/*.jpg, each held for a good second
 *   node test/bench/extract.mjs user [name]      local/bench/user/*.mp4, a run through all gestures, with <name>.labels.json
 *   node test/bench/extract.mjs unsteady [name]  the same films, each looked at four times out of step like a busy
 *                                                computer does. What the models lose and invent depends on it.
 *
 * Films are looked at as often as in a call: 14 times a second.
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
const HELD = 14;
const PER_SECOND = 14;
const PER_PAGE = 700;
/** Pictures of a camera between two looks: 70 to 130 milliseconds. */
const GAPS = [2, 3, 3, 4];
const TURNS = 4;
const folders = (path) => readdirSync(path, { withFileTypes: true }).filter((one) => one.isDirectory() && (!only || one.name === only)).map((one) => one.name);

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

const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  let page;
  /** A new page now and then: one that has looked at a few thousand pictures breaks down. */
  const openPage = async () => {
    await page?.close();
    page = await browser.newPage();
    page.on('pageerror', (error) => console.error(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
  };
  await openPage();
  const out = join(BENCH, 'frames', what);
  mkdirSync(out, { recursive: true });
  const see = (pictures, steps = 100) => page.evaluate(([list, step]) => window.extract(list, step), [pictures, steps]);
  let films = 0;
  const watch = async (file) => {
    const name = `film${films++}`;
    mkdirSync(join(folder, name));
    execFileSync(ffmpeg, ['-v', 'error', '-i', file, '-vf', "scale='if(gt(iw,ih),min(960,iw),-2)':'if(gt(iw,ih),-2,min(960,ih))'", '-r', String(PER_SECOND), '-q:v', '3', join(folder, name, '%04d.jpg')]);
    const pictures = readdirSync(join(folder, name)).sort().map((one) => `/${name}/${one}`);
    const frames = [];
    for (let i = 0; i < pictures.length; i += PER_PAGE) {
      await openPage();
      frames.push(...(await see(pictures.slice(i, i + PER_PAGE), 1000 / PER_SECOND)));
    }
    frames.forEach((one, i) => (one.ts = Math.round((i * 1000) / PER_SECOND)));
    rmSync(join(folder, name), { recursive: true });
    console.log(basename(file), frames.length, 'pictures, face in', frames.filter((one) => one.face).length, 'hands in', frames.filter((one) => one.hands.length).length, `${Math.round(await page.evaluate(() => window.averageMs()))} ms each`);
    return frames;
  };

  const watchUnsteadily = async (file) => {
    const name = `film${films++}`;
    mkdirSync(join(folder, name));
    execFileSync(ffmpeg, ['-v', 'error', '-i', file, '-vf', 'scale=640:-2', '-r', '30', '-q:v', '3', join(folder, name, '%05d.jpg')]);
    const pictures = readdirSync(join(folder, name)).sort().map((one) => `/${name}/${one}`);
    const turns = [];
    for (let turn = 1; turn <= TURNS; turn++) {
      let state = turn * 7919;
      const looks = [];
      for (let i = turn; i < pictures.length; i += GAPS[(state = (state * 48271) % 2147483647) % GAPS.length]) looks.push(i);
      const frames = [];
      for (let i = 0; i < looks.length; i += PER_PAGE) {
        await openPage();
        const some = looks.slice(i, i + PER_PAGE);
        frames.push(...(await see(some.map((one) => pictures[one]), some.map((one, k) => (k ? ((one - some[k - 1]) * 1000) / 30 : 100)))));
      }
      frames.forEach((one, i) => (one.ts = Math.round((looks[i] * 1000) / 30)));
      turns.push(frames);
      console.log(basename(file), `turn ${turn}`, frames.length, 'pictures');
    }
    rmSync(join(folder, name), { recursive: true });
    return turns;
  };

  if (what === 'unsteady') {
    for (const film of readdirSync(join(BENCH, 'user')).filter((name) => name.endsWith('.mp4') && (!only || name === `${only}.mp4`))) {
      writeFileSync(join(out, `${basename(film, '.mp4')}.json`), JSON.stringify(await watchUnsteadily(join(BENCH, 'user', film))));
    }
  } else if (what === 'talking' || what === 'user') {
    for (const film of readdirSync(join(BENCH, what)).filter((name) => name.endsWith('.mp4') && (!only || name.startsWith(only)))) {
      writeFileSync(join(out, `${basename(film, '.mp4')}.json`), JSON.stringify(await watch(join(BENCH, what, film))));
    }
  } else if (what === 'films') {
    for (const pose of folders(join(BENCH, 'films'))) {
      const result = {};
      for (const film of readdirSync(join(BENCH, 'films', pose)).filter((name) => /\.(mp4|webm|mov)$/.test(name))) result[film] = await watch(join(BENCH, 'films', pose, film));
      writeFileSync(join(out, `${pose}.json`), JSON.stringify(result));
    }
  } else {
    for (const pose of folders(join(BENCH, 'poses'))) {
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
