import { difference, expect, test, WITH_SPEECH } from './call.ts';

test.skip(!WITH_SPEECH, 'speech is on hold');
test.use({ start: { gestures: false, voice: true } });

test('the quote waits until the sentence is over', async ({ call }) => {
  await call.join();
  await call.hear('so what would', false);
  await call.hear('so what would gordon gekko', false);
  await call.page.waitForTimeout(300);
  await call.hear('so what would Gordon Gekko say right now', false);
  await call.page.waitForTimeout(300);
  expect(await call.active()).toBeNull();
  await call.hear('So what would Gordon Gekko say right now?');
  await expect.poll(call.active, { timeout: 5000 }).toBe('movie-quote');
  await call.page.waitForTimeout(1400);
  await call.page.screenshot({ path: 'test-results/quote.png' });
  expect((await call.hook()).lastError).toBeNull();
});

test('buy high, sell low puts a rainbow around the speaker', async ({ call }) => {
  await call.join();
  const plain = await call.thumb('remote');
  await call.hear('my strategy is simple buy high sell low');
  await expect.poll(call.active, { timeout: 5000 }).toBe('rainbow');
  await call.page.waitForTimeout(1200);
  expect(difference(plain, await call.thumb('remote'))).toBeGreaterThan(5);
  await call.page.screenshot({ path: 'test-results/rainbow.png' });
});

test('switched off, speech does nothing', async ({ call }) => {
  await call.join();
  await call.set({ voice: false });
  await call.page.waitForTimeout(400);
  await call.hear('What would Gordon Gekko say?');
  await call.page.waitForTimeout(2000);
  expect(await call.active()).toBeNull();
});
