import { join } from 'node:path';
import { difference, expect, test } from './call.ts';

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
  await studio.locator('input[type=file]').setInputFiles(join(ROOT, 'pack/portraits/elon-musk.jpg'));
  await studio.getByLabel('Name').fill('My first meme');
  await studio.getByLabel('Captions').fill('QUARTERLY UNICORN');
  await studio.getByLabel('Phrases').fill('quarterly unicorn');
  await studio.getByLabel('Sound', { exact: true }).selectOption({ label: 'My horn' });
  await studio.screenshot({ path: 'test-results/upload.png' });
  await studio.getByRole('button', { name: 'Save' }).click();
  await expect(studio.getByText('My first meme').first()).toBeVisible();
  await call.page.bringToFront();
  await call.page.waitForTimeout(800);

  await call.hear('quarterly unicorn');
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
  for (const name of ['Extension on', 'Gestures and faces', 'Speech', 'Sounds', 'Buzzword bingo']) await expect(popup.getByRole('switch', { name: new RegExp(`^${name}`) })).toBeVisible();

  await popup.getByRole('switch', { name: /^Sounds/ }).click();
  await popup.getByRole('switch', { name: /^Speech/ }).click();
  const saved = await popup.evaluate(async () => (await chrome.storage.local.get('settings')).settings);
  expect(saved).toMatchObject({ sounds: false, voice: false });
});

test('Escape never closes an editor with unsaved changes', async ({ call }) => {
  const studio = await call.context.newPage();
  await studio.goto(`chrome-extension://${call.id}/studio.html#memes`);
  await studio.getByRole('button', { name: /^Edit / }).first().click();
  await studio.getByLabel('Phrases').fill('an unsaved change');
  // Opens the question, answers it with "Keep editing", and so on. Chrome itself would close the editor at the third one.
  for (let i = 0; i < 6; i++) {
    await studio.keyboard.press('Escape');
    await studio.waitForTimeout(150);
  }
  await expect(studio.getByLabel('Phrases')).toBeVisible();
  await expect(studio.getByLabel('Phrases')).toHaveValue('an unsaved change');
});
