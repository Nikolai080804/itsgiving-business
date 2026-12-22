/**
 * Looks at popup and studio without Chrome's extension system: bundles them, serves the files from
 * memory and puts the pictures on one contact sheet.
 *
 *   node test/preview/shoot.mjs <out folder> <scene set> [first] [count]      sets: see scenes.mjs
 *
 * One browser, closed at once, killed after 35 seconds. The laptop is in use at the same time.
 */
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { previewPack } from './pack.mjs';
import { SETS } from './scenes.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [out, setName, first = '0', count = '99'] = process.argv.slice(2);
const set = SETS[setName];
if (!out || !set) throw new Error(`usage: shoot.mjs <out folder> <${Object.keys(SETS).join('|')}>`);
mkdirSync(out, { recursive: true });

const free = Number(/(\d+)%/.exec(execFileSync('memory_pressure', { encoding: 'utf8' }).split('\n').at(-2) ?? '')?.[1]);
if (free < 25) throw new Error(`only ${free} % memory free`);

const bundles = new Map();
const built = await build({
  entryPoints: { popup: 'src/ui/popup/main.tsx', studio: 'src/ui/studio/main.tsx' },
  absWorkingDir: root,
  bundle: true,
  format: 'esm',
  write: false,
  outdir: '/',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  logLevel: 'error',
});
for (const file of built.outputFiles) bundles.set(path.basename(file.path), file.contents);
bundles.set('pack/pack.json', JSON.stringify(previewPack(root)));

const TYPES = { wasm: 'application/wasm', html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', png: 'image/png', jpg: 'image/jpeg', mp3: 'audio/mpeg' };
function fileFor(name) {
  if (bundles.has(name)) return Buffer.from(bundles.get(name));
  const found = lookUp(name);
  if (found) bundles.set(name, found);
  return found;
}
function lookUp(name) {
  const places = [
    path.join(root, 'public', name),
    path.join(root, name),
    path.join(root, '../local', name.replace(/^pack\/media\//, 'memes/').replace(/^pack\//, '')),
    // Detection needs a lot of time without a graphics card, so only the sets that ask for it get the models.
    ...(set.detect ? [path.join(root, '..', name), path.join(root, 'node_modules/@mediapipe/tasks-vision', name)] : []),
  ];
  const found = places.find((p) => existsSync(p));
  return found && readFileSync(found);
}

const started = performance.now();
const seconds = () => ((performance.now() - started) / 1000).toFixed(1);
const NO_NEW_SCENE_AFTER_S = 24;

const browser = await chromium.launch({
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    ...(set.detect ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : []),
    ...(set.camera ? [`--use-file-for-fake-video-capture=${path.resolve(out, set.camera)}`] : []),
  ],
});
const killer = setTimeout(() => {
  console.error('too slow, browser killed');
  void browser.close();
  setTimeout(() => process.exit(1), 2000).unref();
}, 35_000);

const shots = [];
try {
  console.log(`browser up after ${seconds()} s`);
  for (const scene of set.scenes.slice(Number(first), Number(first) + Number(count))) {
    if (seconds() > NO_NEW_SCENE_AFTER_S) {
      console.error(`no time left for: ${scene.name}`);
      continue;
    }
    const context = await browser.newContext({
      viewport: scene.size,
      colorScheme: scene.dark ? 'dark' : 'light',
      reducedMotion: 'reduce',
      deviceScaleFactor: set.scale ?? 1,
    });
    await context.addInitScript(`window.__preview = ${JSON.stringify(scene.setup ?? {})};`);
    await context.addInitScript({ path: path.join(root, 'test/preview/fake-chrome.js') });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => console.error(`${scene.name}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && console.error(`${scene.name}: ${m.text().slice(0, 300)}`));
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
      const name = decodeURIComponent(url.pathname.slice(1));
      const body = url.hostname === 'localhost' ? fileFor(name) : undefined;
      if (!body) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ body, contentType: TYPES[name.split('.').pop()] ?? 'application/octet-stream' });
    });
    try {
      await page.goto(`http://localhost/${scene.url}`);
      await page.waitForTimeout(scene.wait ?? 400);
      if (scene.act) await scene.act(page, { root, out });
      shots.push({ name: scene.name, ...scene.size, png: await page.screenshot() });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 0) console.error(`${scene.name}: ${overflow} px too wide`);
    } catch (error) {
      console.error(`${scene.name}: ${String(error).split('\n')[0]}`);
    }
    await context.close();
    console.log(`${seconds()} s  ${scene.name}`);
  }
  const sheet = await browser.newPage({ viewport: { width: set.width, height: 100 } });
  await sheet.setContent(
    `<body style="margin:0;padding:12px;background:#777;display:grid;gap:12px;grid-template-columns:repeat(${set.columns},1fr);align-items:start">` +
      shots.map((s) => `<img style="width:100%;display:block" alt="" src="data:image/png;base64,${s.png.toString('base64')}">`).join(''),
  );
  await sheet.waitForTimeout(200);
  const file = path.join(out, `${setName}-${first}.png`);
  writeFileSync(file, await sheet.screenshot({ fullPage: true }));
  console.log(`${file} after ${seconds()} s`);
} finally {
  clearTimeout(killer);
  await browser.close();
}
