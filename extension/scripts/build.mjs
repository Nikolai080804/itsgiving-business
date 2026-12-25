/**
 * Builds the extension into dist/, ready for "Load unpacked".
 *
 *   node scripts/build.mjs           dist/
 *   node scripts/build.mjs --e2e     dist-e2e/, also runs on localhost and exposes test counters
 *   node scripts/build.mjs --watch   builds again when a source file changes
 *   node scripts/build.mjs --free    dist-free/, for giving away: without the pictures that are only in local/
 *   ... --speech                     with speech, which is on hold, see src/shared/features.ts
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join, relative } from 'node:path';
import * as esbuild from 'esbuild';
import { buildPack } from './pack.mjs';

const ROOT = join(import.meta.dirname, '..');
const E2E = process.argv.includes('--e2e');
const WATCH = process.argv.includes('--watch');
const FREE = process.argv.includes('--free');
const SPEECH = process.argv.includes('--speech');
const OUT = join(ROOT, E2E ? 'dist-e2e' : FREE ? 'dist-free' : 'dist');
const MEDIAPIPE = join(ROOT, 'node_modules/@mediapipe/tasks-vision');

/** Content scripts cannot import anything, so they are one closed file each. */
const SCRIPTS = { page: 'src/page/main.ts', bridge: 'src/bridge/main.ts' };
const MODULES = {
  background: 'src/background/main.ts',
  engine: 'src/engine/main.ts',
  popup: 'src/ui/popup/main.tsx',
  studio: 'src/ui/studio/main.tsx',
};
const MODELS = [
  '../models/face_landmarker.task',
  '../models/pose_landmarker_lite.task',
  'models/gesture_recognizer.task',
  'models/selfie_segmenter.tflite',
];
/** Both scripts in the meeting page run outside our own content security policy. Neither may use the network. */
const NETWORK = [/\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /WebSocket/, /EventSource/, /\bimport\s*\(/];
/** page.js also runs with the rights of the site, so it must not even try to reach the extension. */
const FORBIDDEN = { 'page.js': [/\bchrome\s*[.[]/, ...NETWORK], 'bridge.js': NETWORK };

const stop = (message) => {
  throw new Error(message);
};

function present(entries) {
  return Object.entries(entries).flatMap(([out, file]) => {
    if (existsSync(join(ROOT, file))) return [{ out, in: join(ROOT, file) }];
    console.warn(`WARNING  ${file} does not exist yet, ${out}.js is missing from this build`);
    return [];
  });
}

/** Runs after every bundle, also while watching. */
const checkScripts = {
  name: 'check-scripts',
  setup(build) {
    build.onEnd(async ({ errors }) => {
      if (errors.length) return;
      const found = await Promise.all(
        Object.entries(FORBIDDEN).map(async ([file, patterns]) => {
          const source = await readFile(join(OUT, file), 'utf8');
          return patterns.filter((pattern) => pattern.test(source)).map((pattern) => ({ text: `${file} contains ${pattern}, which must stay out of the meeting page` }));
        }),
      );
      if (found.flat().length) return { errors: found.flat() };
    });
  },
};

const common = {
  bundle: true,
  outdir: OUT,
  target: 'chrome139',
  charset: 'utf8',
  define: { __E2E__: String(E2E), __SPEECH__: String(SPEECH) },
  minifySyntax: true, // drops what only the test build needs
  sourcemap: E2E || WATCH ? 'inline' : false,
  loader: { '.svg': 'text', '.json': 'json' },
  logLevel: 'warning',
};

async function writeManifest() {
  const manifest = JSON.parse(await readFile(join(ROOT, 'public/manifest.json'), 'utf8'));
  const sites = JSON.parse(await readFile(join(ROOT, 'src/shared/sites.json'), 'utf8'));
  if (!SPEECH) delete manifest.commands['toggle-voice'];
  if (E2E) sites.push('http://localhost/*', 'http://127.0.0.1/*');
  for (const entry of [...manifest.content_scripts, ...manifest.web_accessible_resources]) entry.matches = sites;
  const policy = manifest.content_security_policy?.extension_pages ?? '';
  const connect = policy.split(';').map((part) => part.trim().split(/\s+/)).find(([name]) => name === 'connect-src');
  const open = connect?.slice(1).filter((source) => !["'self'", 'blob:', 'data:'].includes(source));
  if (!connect?.includes("'self'") || open.length) stop("manifest.json: the policy must say connect-src 'self' and name no other site");
  await writeFile(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

async function copyModels() {
  const sums = new Map(
    (await readFile(join(ROOT, 'models/SHA256SUMS'), 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((line) => line.split(/\s+/).reverse()),
  );
  await mkdir(join(OUT, 'models'), { recursive: true });
  for (const model of MODELS) {
    const bytes = await readFile(join(ROOT, model));
    const name = basename(model);
    const sum = createHash('sha256').update(bytes).digest('hex');
    if (sums.get(name) !== sum) stop(`${model} does not match models/SHA256SUMS (it is ${sum})`);
    await writeFile(join(OUT, 'models', name), bytes);
  }
}

async function copyStatic() {
  await cp(join(ROOT, 'public'), OUT, { recursive: true });
  await writeManifest();
  await copyModels();
  // The plain pair. The "module" pair is for workers, the mask tracker is a task we do not use.
  await mkdir(join(OUT, 'wasm'), { recursive: true });
  for (const file of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) await cp(join(MEDIAPIPE, 'wasm', file), join(OUT, 'wasm', file));
  await cp(join(ROOT, 'licenses'), join(OUT, 'licenses'), { recursive: true });
  for (const file of ['LICENSE', 'NOTICE']) await cp(join(MEDIAPIPE, file), join(OUT, 'licenses', `mediapipe-${file}.txt`));
  for (const name of ['preact', 'idb']) await cp(join(ROOT, 'node_modules', name, 'LICENSE'), join(OUT, 'licenses', `${name}.txt`));
  console.log(await buildPack(OUT, { free: FREE }));
}

async function report() {
  const sizeOf = async (path) => {
    const info = await stat(path);
    if (!info.isDirectory()) return info.size;
    const sizes = await Promise.all((await readdir(path)).map((name) => sizeOf(join(path, name))));
    return sizes.reduce((sum, size) => sum + size, 0);
  };
  const kb = (bytes) => `${(bytes / 1024).toFixed(0).padStart(7)} kB`;
  for (const name of (await readdir(OUT)).sort()) console.log(`${kb(await sizeOf(join(OUT, name)))}  ${name}`);
  console.log(`${kb(await sizeOf(OUT))}  ${relative(ROOT, OUT)}/ in all`);
}

try {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await copyStatic();
  const scripts = { ...common, entryPoints: present(SCRIPTS), format: 'iife', plugins: [checkScripts] };
  const modules = { ...common, entryPoints: present(MODULES), format: 'esm', jsx: 'automatic', jsxImportSource: 'preact' };
  if (WATCH) {
    for (const options of [scripts, modules]) await (await esbuild.context(options)).watch();
    console.log(`Watching. Files in public/, pack/ and models/ are copied only at the start. Output: ${relative(ROOT, OUT)}/`);
  } else {
    for (const options of [scripts, modules]) await esbuild.build(options);
    await report();
  }
} catch (error) {
  // esbuild has already printed its own errors, but not those of a plugin's last check
  const reasons = (error.errors ?? []).filter((one) => one.pluginName === checkScripts.name).map((one) => one.text);
  console.error(`Build failed${error.errors ? '' : `: ${error.message}`}${reasons.length ? `: ${reasons.join(', ')}` : ''}`);
  process.exit(1);
}
