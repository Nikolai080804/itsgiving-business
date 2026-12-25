/** A stand-in call: Chromium with the built extension, a page that treats the camera like Meet, and a photo as the camera. */
import { chromium, test as base, type BrowserContext, type Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { EngineStatus } from '../../src/shared/protocol.ts';

const ROOT = join(import.meta.dirname, '../..');
const EXTENSION = join(ROOT, 'dist-e2e');
/** Speech is on hold. Its tests only make sense in a build with it: npm run e2e:speech */
export const WITH_SPEECH = existsSync(join(EXTENSION, 'manifest.json')) && 'toggle-voice' in JSON.parse(readFileSync(join(EXTENSION, 'manifest.json'), 'utf8')).commands;
const PAGE = readFileSync(join(import.meta.dirname, 'meet/index.html'), 'utf8');
/**
 * A pilot with two finger guns. Public domain, Staff Sgt. Madeline Herzog, U.S. Air Force:
 * https://commons.wikimedia.org/wiki/File:230313-F-ZB805-0703_-_Shaw_performs_as_core_wing_during_Red_Flag-Nellis_23-2.jpg
 */
const PERSON = join(ROOT, 'test/fixtures/finger-guns.jpg');

/** What meet.google.com sent with a call page in December 2026. */
const headers = (nonce: string): Record<string, string | string[]> => ({
  'content-type': 'text/html',
  'content-security-policy': [
    `script-src 'report-sample' 'nonce-${nonce}' 'unsafe-inline' 'unsafe-eval' 'strict-dynamic' https: http:;object-src 'none';base-uri 'self'`,
    "script-src 'unsafe-inline' 'unsafe-eval' blob: data: 'self' https://apis.google.com https://ssl.gstatic.com https://www.google.com https://www.gstatic.com",
    "require-trusted-types-for 'script'",
  ],
  'document-isolation-policy': 'isolate-and-require-corp',
});

const ffmpeg = [join(homedir(), '.local/bin/ffmpeg'), 'ffmpeg'].find((path) => path === 'ffmpeg' || existsSync(path))!;

function makeClip(folder: string, photo: string): string {
  const file = join(folder, 'camera.mjpeg');
  const fit = 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=0xb8bcc4';
  const { status, stderr } = spawnSync(ffmpeg, ['-y', '-v', 'error', '-loop', '1', '-i', photo, '-t', '2', '-r', '20', '-vf', fit, '-pix_fmt', 'yuvj420p', '-q:v', '3', file]);
  if (status !== 0) throw new Error(`ffmpeg is needed for the fake camera: ${String(stderr)}`);
  return file;
}

/** Half a second of silence, so every sound at the other side comes from us. */
function makeSilence(folder: string): string {
  const file = join(folder, 'mic.wav');
  const rate = 48_000;
  const wav = Buffer.alloc(44 + rate);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + rate, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(rate, 40);
  writeFileSync(file, wav);
  return file;
}

export interface Hook {
  engine: string;
  frames: number;
  composed: number;
  timeouts: number;
  liveCameras: number;
  active: string | null;
  mic: string;
  soundsPlayed: number;
  lastError: string | null;
}

export class Call {
  constructor(readonly context: BrowserContext, readonly page: Page, readonly id: string, readonly requests: string[], readonly errors: string[]) {}

  hook = () => this.page.evaluate(() => ({ ...(window as unknown as { __igb: Hook }).__igb }));
  /** Runs a function of the stand-in page. */
  do = <T = unknown>(name: string, ...args: unknown[]) =>
    this.page.evaluate(([fn, list]) => (window as unknown as { fake: Record<string, (...a: unknown[]) => unknown> }).fake[fn as string]!(...(list as unknown[])), [name, args] as const) as Promise<T>;
  /** Says something, as the recogniser would report it. */
  hear = (text: string, final = true) => this.page.evaluate((m) => window.postMessage(m, '*'), { igb: 'e2e-heard', text, final });
  active = async () => (await this.hook()).active;
  /** Camera on and models loaded. */
  async join(fn = 'camOn', ...args: unknown[]): Promise<void> {
    await this.do(fn, ...args);
    await test.expect.poll(async () => (await this.tell<EngineStatus | undefined>({ m: 'status?' }))?.detector, { timeout: 60_000 }).toBe('ready');
  }
  thumb = (which: 'remote' | 'local' | 'other') => this.do<number[]>('thumb', which);

  /** Settings are saved the way popup and studio save them. */
  async set(settings: Record<string, unknown>): Promise<void> {
    const ui = await this.ui();
    await ui.evaluate(async (change) => {
      const { settings: before } = await chrome.storage.local.get('settings');
      await chrome.storage.local.set({ settings: { ...(before as object), ...change } });
    }, settings);
  }
  /** Sends what popup and shortcuts send. */
  async tell<T>(message: object): Promise<T> {
    return (await this.ui()).evaluate((m) => chrome.runtime.sendMessage(m), message) as Promise<T>;
  }

  #ui: Page | null = null;
  async ui(): Promise<Page> {
    if (!this.#ui) {
      this.#ui = await this.context.newPage();
      this.#ui.on('crash', () => (this.#ui = null)); // it shares a process with the engine frame
      await this.#ui.goto(`chrome-extension://${this.id}/popup.html`);
      await this.page.bringToFront();
    }
    return this.#ui;
  }
}

/** How different two thumbnails are, 0..255 per pixel on average. */
export const difference = (a: number[], b: number[]) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]!), 0) / a.length;

interface Options {
  photo: string;
  start: Record<string, unknown>;
}

export const test = base.extend<{ call: Call } & Options, { server: string }>({
  photo: [PERSON, { option: true }],
  /** Settings before the page opens. */
  start: [{}, { option: true }],
  server: [
    async ({}, use) => {
      const server: Server = createServer((_, res) => {
        const nonce = randomBytes(16).toString('base64');
        res.writeHead(200, headers(nonce)).end(PAGE.replace('__NONCE__', nonce));
      });
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const address = server.address();
      await use(`http://127.0.0.1:${typeof address === 'object' ? address!.port : 0}/`);
      server.close();
    },
    { scope: 'worker' },
  ],
  call: async ({ server, photo, start }, use) => {
    if (!existsSync(join(EXTENSION, 'manifest.json'))) throw new Error('Run "npm run build:e2e" first');
    const folder = mkdtempSync(join(tmpdir(), 'igb-e2e-'));
    mkdirSync(join(folder, 'profile'));
    const context = await chromium.launchPersistentContext(join(folder, 'profile'), {
      channel: 'chromium',
      headless: true,
      viewport: { width: 1400, height: 800 },
      timeout: 90_000,
      args: [
        `--disable-extensions-except=${EXTENSION}`,
        `--load-extension=${EXTENSION}`,
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        `--use-file-for-fake-video-capture=${makeClip(folder, photo)}`,
        `--use-file-for-fake-audio-capture=${makeSilence(folder)}`,
        '--autoplay-policy=no-user-gesture-required',
      ],
    });
    const requests: string[] = [];
    const errors: string[] = [];
    context.on('request', (request) => requests.push(request.url()));
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    const call = new Call(context, page, new URL(worker.url()).host, requests, errors);
    if (Object.keys(start).length) await call.set(start);
    await page.goto(server);
    await page.bringToFront();
    await use(call);
    await context.close();
    rmSync(folder, { recursive: true, force: true });
  },
});

export const expect = test.expect;
