/**
 * The whole way, as in a call: a film from local/bench/user is the camera, the built extension watches it,
 * and this says which meme came when. Needs `npm run build:e2e` and ffmpeg.
 *
 *   node test/bench/live.mjs take-1-part-3 [from] [seconds] [--poses]
 *
 * With --poses it also says which pose was building up when. Every look is kept in local/bench/frames/live/<film>.json.
 */
import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const [film = 'take-1-part-3', from = '0', seconds = '40'] = process.argv.slice(2).filter((one) => !one.startsWith('--'));
const poses = process.argv.includes('--poses');
const root = join(import.meta.dirname, '../..');
const extension = join(root, 'dist-e2e');
const user = join(root, '../local/bench/user');
const ffmpeg = [join(homedir(), '.local/bin/ffmpeg'), 'ffmpeg'].find((path) => path === 'ffmpeg' || existsSync(path));
const folder = mkdtempSync(join(tmpdir(), 'igb-live-'));
mkdirSync(join(folder, 'profile'));
// Chromium plays such a file at 30 pictures a second.
const camera = join(folder, 'camera.mjpeg');
const made = spawnSync(ffmpeg, ['-y', '-v', 'error', '-ss', from, '-t', seconds, '-i', join(user, `${film}.mp4`), '-r', '30', '-vf', 'scale=1280:720', '-pix_fmt', 'yuvj420p', '-q:v', '5', camera]);
if (made.status !== 0) throw new Error(String(made.stderr));
const labels = JSON.parse(readFileSync(join(user, `${film}.labels.json`), 'utf8'));
const gestures = new Map(JSON.parse(readFileSync(join(root, 'pack/reactions.json'), 'utf8')).map((one) => [one.id, one.gesture]));

const page = readFileSync(join(root, 'test/e2e/meet/index.html'), 'utf8').replaceAll('__NONCE__', 'x');
const server = createServer((_, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(page));
await new Promise((done) => server.listen(0, '127.0.0.1', done));
let since = null;
const context = await chromium.launchPersistentContext(join(folder, 'profile'), {
  channel: 'chromium', headless: true, viewport: { width: 1400, height: 800 },
  args: [
    `--disable-extensions-except=${extension}`, `--load-extension=${extension}`, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
    `--use-file-for-fake-video-capture=${camera}`, '--autoplay-policy=no-user-gesture-required', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist',
  ],
});
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const id = new URL(worker.url()).host;
  const tab = await context.newPage();
  await tab.goto(`http://127.0.0.1:${server.address().port}/`);
  const looks = [];
  tab.on('console', (message) => {
    const text = message.text();
    if (since !== null && text.startsWith('look ')) looks.push(JSON.parse(text.slice(5)));
  });
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await tab.bringToFront();
  await tab.evaluate(() => window.fake.camOn());
  for (let i = 0; i < 120; i++) {
    const status = await popup.evaluate(() => chrome.runtime.sendMessage({ m: 'status?' }));
    if (status?.detector === 'ready') break;
    await tab.waitForTimeout(500);
  }
  await tab.waitForTimeout(1500);
  await tab.evaluate(() => window.fake.camOff?.());
  await tab.waitForTimeout(3500);
  const costs = [];
  const watch = setInterval(async () => {
    const status = await popup.evaluate(() => chrome.runtime.sendMessage({ m: 'status?' })).catch(() => null);
    if (status) costs.push(Math.round(status.detectMs));
  }, 1000);
  const held = [];
  const follow = poses && setInterval(async () => {
    const status = await popup.evaluate(() => chrome.runtime.sendMessage({ m: 'status?' })).catch(() => null);
    if (since === null || !status?.gesture) return;
    held.push(`${(Number(from) + (Date.now() - since) / 1000).toFixed(1)} ${status.gesture.id} ${Math.round(status.gesture.progress * 100)} %`);
  }, 100);
  // The file starts again with the camera.
  since = Date.now();
  const seen = await tab.evaluate(async (ms) => {
    const hook = () => window.__igb;
    await window.fake.camOn();
    const start = performance.now();
    const list = [];
    let last = null;
    while (performance.now() - start < ms) {
      const { active } = hook();
      if (active && active !== last) list.push({ id: active, at: (performance.now() - start) / 1000 });
      last = active;
      await new Promise((done) => setTimeout(done, 40));
    }
    return { list, error: hook().lastError };
  }, Number(seconds) * 1000);
  mkdirSync(join(user, '../frames/live'), { recursive: true });
  writeFileSync(join(user, `../frames/live/${film}.json`), JSON.stringify(looks));
  const offset = Number(from);
  for (const { id: meme, at } of seen.list) {
    const t = at + offset;
    const label = labels.find((one) => t >= one.from && t <= one.to + 0.4);
    const gesture = gestures.get(meme) ?? null;
    console.log(t.toFixed(1).padStart(6), String(meme).padEnd(22), String(gesture).padEnd(14), !label ? 'between' : label.gesture === gesture ? `right, after ${(t - label.from).toFixed(1)} s` : `WRONG, shown was ${label.gesture}`);
  }
  if (!seen.list.length) console.log('nothing came');
  clearInterval(watch);
  clearInterval(follow);
  if (held.length) console.log(`poses: ${held.join(', ')}`);
  console.log(`milliseconds per look, every second: ${costs.join(' ')}`);
  const got = new Set(seen.list.map((one) => gestures.get(one.id)));
  const wanted = [...new Set(labels.filter((one) => one.gesture && one.from >= offset && one.to <= offset + Number(seconds)).map((one) => one.gesture))];
  console.log(`${wanted.filter((one) => got.has(one)).length}/${wanted.length} signs, missing: ${wanted.filter((one) => !got.has(one)).join(' ') || '-'}${seen.error ? `, error ${seen.error}` : ''}`);
} finally {
  await context.close();
  server.close();
  rmSync(folder, { recursive: true, force: true });
}
