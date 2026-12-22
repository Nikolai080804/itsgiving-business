import { difference, expect, test } from './call.ts';

test('a gesture in front of the camera reaches the other side', async ({ call }) => {
  await call.do('camOn');
  await expect.poll(async () => (await call.hook()).engine, { timeout: 40_000 }).toBe('ready');
  const plain = await call.thumb('remote');
  await expect.poll(async () => (await call.hook()).active, { timeout: 40_000 }).not.toBeNull();
  await call.page.waitForTimeout(700);
  const { active, lastError, composed } = await call.hook();
  await call.page.screenshot({ path: 'test-results/gesture.png' });
  expect({ active, lastError }).toEqual({ active: 'merkel-rhombus', lastError: null });
  expect(composed).toBeGreaterThan(3);
  expect(difference(plain, await call.thumb('remote'))).toBeGreaterThan(5);
});
