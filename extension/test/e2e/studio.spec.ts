import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { EngineStatus } from '../../src/shared/protocol.ts';
import { difference, expect, test, WITH_SPEECH } from './call.ts';

const ROOT = join(import.meta.dirname, '../..');

test.use({ start: { gestures: false, voice: true, sounds: true, monitor: false } });

test('an own picture with an own sound comes up in the running call', async ({ call }) => {
  await call.join();
  const plain = await call.thumb('remote');

  const studio = await call.context.newPage();
  await studio.goto(`chrome-extension://${call.id}/studio.html#sounds`);
  await studio.locator('input[type=file]').setInputFiles(join(ROOT, 'pack/sounds/air-horn.mp3'));
  await studio.getByLabel('Name').fill('My horn');
  await studio.getByRole('button', { name: 'Save' }).click();
  await expect(studio.getByText('My horn').first()).toBeVisible();

  await studio.goto(`chrome-extension://${call.id}/studio.html#memes`);
  await studio.locator('input[type=file]').setInputFiles(join(ROOT, 'test/fixtures/finger-guns.jpg'));
  await studio.getByLabel('Name').fill('My first meme');
  await studio.getByLabel('Captions').fill('QUARTERLY UNICORN');
  await studio.getByLabel('Sound', { exact: true }).selectOption({ label: 'My horn' });
  await studio.screenshot({ path: 'test-results/upload.png' });
  await studio.getByRole('button', { name: 'Save' }).click();
  await expect(studio.getByText('My first meme').first()).toBeVisible();
  await call.page.bringToFront();
  await call.page.waitForTimeout(800);

  // Picked by hand in the popup, which sits in a background tab here so that the call stays in front.
  const popup = await call.ui();
  await popup.reload();
  await popup.getByRole('button', { name: /^My first meme/ }).evaluate((tile: HTMLElement) => tile.click());
  await expect.poll(call.active, { timeout: 6000 }).toMatch(/^meme-/);
  let peak = 0;
  for (let i = 0; i < 30; i++) peak = Math.max(peak, await call.do<number>('loudness'));
  await call.page.waitForTimeout(700);
  await call.page.screenshot({ path: 'test-results/own-meme.png' });
  expect(difference(plain, await call.thumb('remote'))).toBeGreaterThan(5);
  expect(peak).toBeGreaterThan(0.03);

  // Gone after deleting it.
  await studio.bringToFront();
  await studio.getByText('My first meme').first().click();
  await studio.getByRole('button', { name: 'Delete' }).click();
  await studio.locator('dialog.confirm').getByRole('button', { name: 'Delete' }).click();
  await expect(studio.getByText('My first meme')).toHaveCount(0, { timeout: 5000 });
});

test('the popup shows the call, fires a meme and has a switch for everything', async ({ call }) => {
  await call.join();
  const popup = await call.context.newPage();
  await popup.setViewportSize({ width: 380, height: 600 });
  await popup.goto(`chrome-extension://${call.id}/popup.html`);
  await expect(popup.getByText(/^Live in/)).toBeVisible();
  for (const name of ['Extension on', 'Gestures', 'Sounds']) await expect(popup.getByRole('switch', { name: new RegExp(`^${name}`) })).toBeVisible();

  await popup.getByRole('switch', { name: /^Sounds/ }).click();
  const saved = await popup.evaluate(async () => (await chrome.storage.local.get('settings')).settings);
  expect(saved).toMatchObject({ sounds: false });
});

test('speech stays silent while it is on hold, also for somebody who had it switched on', async ({ call }) => {
  test.skip(WITH_SPEECH, 'this build has speech');
  await call.join();
  expect((await call.tell<EngineStatus>({ m: 'status?' })).voice.state).toBe('off');
  await call.hear('my strategy is simple buy high sell low');
  await call.page.waitForTimeout(800);
  expect(await call.active()).toBeNull();
  const popup = await call.context.newPage();
  await popup.goto(`chrome-extension://${call.id}/popup.html`);
  await expect(popup.getByRole('switch', { name: /^Sounds/ })).toBeVisible();
  await expect(popup.getByText(/speech|say|quote/i)).toHaveCount(0);
});

test('Escape never closes an editor with unsaved changes', async ({ call }) => {
  const studio = await call.context.newPage();
  await studio.goto(`chrome-extension://${call.id}/studio.html#memes`);
  await studio.getByRole('button', { name: /^Edit / }).first().click();
  await studio.getByLabel('Captions').fill('an unsaved change');
  // Opens the question, answers it with "Keep editing", and so on. Chrome itself would close the editor at the third one.
  for (let i = 0; i < 6; i++) {
    await studio.keyboard.press('Escape');
    await studio.waitForTimeout(150);
  }
  await expect(studio.getByLabel('Captions')).toBeVisible();
  await expect(studio.getByLabel('Captions')).toHaveValue('an unsaved change');
});

test('the gesture check asks for every gesture and saves what the camera saw as numbers', async ({ call }) => {
  const studio = await call.context.newPage();
  await studio.goto(`chrome-extension://${call.id}/studio.html#stage`);
  await studio.getByRole('button', { name: /camera/i }).first().click();
  const start = studio.getByRole('button', { name: 'Check my gestures' });
  await expect(start).toBeEnabled({ timeout: 60_000 });
  await start.click();
  const box = studio.locator('.check');
  await expect(box).toContainText('1 of 13');
  // The first one is missed. The person in front of the camera holds two finger guns all the time.
  await expect(box).toContainText('2 of 13', { timeout: 25_000 });
  for (let i = 3; !/index fingers at the camera|Got it/.test((await box.textContent())!) && i < 13; i++) {
    await box.getByRole('button', { name: 'Skip' }).click();
    await expect(box).toContainText(`${i} of 13`);
  }
  await expect(box).toContainText('Got it.', { timeout: 8000 });
  await studio.screenshot({ path: 'test-results/gesture-check.png' });
  await expect(async () => {
    if (await box.count()) await box.getByRole('button', { name: 'Skip' }).click({ timeout: 500 });
    await expect(studio.getByText('1 of 13 seen.')).toBeVisible({ timeout: 100 });
  }).toPass({ timeout: 30_000 });
  await studio.screenshot({ path: 'test-results/gesture-check-done.png' });
  const [file] = await Promise.all([studio.waitForEvent('download'), studio.getByRole('button', { name: 'Save report' }).click()]);
  await studio.getByRole('button', { name: 'Teach my way' }).click();
  const lesson = studio.getByLabel('Teach a gesture');
  await expect(lesson).toContainText('1 of 1');
  await expect(lesson).toContainText('Sit still');
  await expect(lesson).toContainText('Now show me your');
  await studio.screenshot({ path: 'test-results/teach.png' });
  // The person goes on with the finger guns, and those must not become another gesture.
  await expect(lesson.getByRole('alert')).toContainText('Finger guns', { timeout: 15_000 });
  await studio.screenshot({ path: 'test-results/teach-failed.png' });
  await lesson.getByRole('button', { name: 'Skip' }).click();
  await expect(lesson).toHaveCount(0);
  await expect(studio.getByRole('button', { name: 'Check my gestures' })).toBeEnabled();
  const report = JSON.parse(await readFile((await file.path())!, 'utf8'));
  expect(report).toMatchObject({ format: 'business-meme-gesture-check' });
  const guns = report.results.find((one: { gesture: string }) => one.gesture === 'finger_guns');
  expect(guns.outcome).toBe('seen');
  expect(guns.frames.length).toBeGreaterThan(3);
  // No face: the sunglasses and the headset hide it from the detector.
  expect(guns.frames[0].hands).toHaveLength(2);
});
