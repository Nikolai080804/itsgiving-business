import { expect, test } from './call.ts';

test.use({ start: { gestures: false, voice: true } });

test('the quote waits until the sentence is over', async ({ call }) => {
  await call.join();
  await call.hear('so what would', false);
  await call.hear('so what would christian lindner', false);
  await call.page.waitForTimeout(300);
  await call.hear('so what would Christian Lindner say right now', false);
  await call.page.waitForTimeout(300);
  expect(await call.active()).toBeNull();
  await call.hear('So what would Christian Lindner say right now?');
  await expect.poll(call.active, { timeout: 5000 }).toContain('lindner');
  await call.page.waitForTimeout(1400);
  await call.page.screenshot({ path: 'test-results/quote.png' });
  expect((await call.hook()).lastError).toBeNull();
});

test('a headline is written from what was said', async ({ call }) => {
  await call.join();
  await call.hear('breaking news the budget is gone');
  await expect.poll(call.active, { timeout: 5000 }).toBe('breaking-news');
  await call.page.waitForTimeout(1200);
  await call.page.screenshot({ path: 'test-results/headline.png' });
});

test('switched off, speech does nothing', async ({ call }) => {
  await call.join();
  await call.set({ voice: false });
  await call.page.waitForTimeout(400);
  await call.hear('What would Christian Lindner say?');
  await call.page.waitForTimeout(2000);
  expect(await call.active()).toBeNull();
});
