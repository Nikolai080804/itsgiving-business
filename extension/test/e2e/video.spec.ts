import { difference, expect, test } from './call.ts';

/** Memes come only on request here, so the pose in the photo does not get in the way. */
const QUIET = { gestures: false };
const FIRE = { m: 'fire', reactionId: 'michael-scott' };

test('a pose in front of the camera puts its meme into the call, once', async ({ call }) => {
  await call.do('camOn');
  await expect.poll(async () => (await call.hook()).engine).toBe('ready');
  const plain = await call.thumb('remote');
  const before = await call.thumb('local');
  await expect.poll(call.active, { timeout: 60_000 }).toBe('michael-scott');
  await call.page.waitForTimeout(700);
  await call.page.screenshot({ path: 'test-results/gesture.png' });
  expect(difference(plain, await call.thumb('remote'))).toBeGreaterThan(5);
  // Our own mirrored picture gets a second drawing that reads the right way round.
  expect(await call.do('cover', 'local')).toEqual({ sameBox: true, mirrored: false, painted: true });
  expect(await call.do('cover', 'remote')).toBeNull();
  // The photo holds the pose for ever.
  await expect.poll(call.active, { timeout: 30_000 }).toBeNull();
  await call.page.waitForTimeout(4000);
  expect(await call.active()).toBeNull();
  // Not the remote picture: the connection changes its sharpness by itself.
  expect(difference(before, await call.thumb('local'))).toBeLessThan(1);
  expect(await call.do('cover', 'local')).toBeNull();
});

test.describe('on request', () => {
  test.use({ start: QUIET });

  test('camera off and on again, nothing leaves the computer, no rule of the page is broken', async ({ call }) => {
    await call.join();
    for (let round = 0; round < 2; round++) {
      await call.tell(FIRE);
      await expect.poll(call.active).toBe('michael-scott');
      await call.do('camOff');
      await expect.poll(async () => (await call.hook()).liveCameras).toBe(0);
      await call.do('camOn');
      const { frames } = await call.hook();
      await call.page.waitForTimeout(1000);
      const now = await call.hook();
      expect(now.liveCameras).toBe(1);
      expect(now.frames - frames).toBeGreaterThan(10);
    }
    expect((await call.hook()).lastError).toBeNull();
    expect(call.errors).toEqual([]);
    expect(await call.page.evaluate(() => (window as unknown as { fake: { violations: string[] } }).fake.violations)).toEqual([]);
    const outside = call.requests.filter((url) => !/^(chrome-extension|blob|data|http):/.test(url) || (/^http:/.test(url) && !url.startsWith('http://127.0.0.1:')));
    expect(outside).toEqual([]);
  });

  test('switched off, the camera passes through and nothing can be fired', async ({ call }) => {
    await call.join();
    await call.set({ enabled: false });
    await call.page.waitForTimeout(500);
    await call.tell(FIRE);
    const { frames } = await call.hook();
    await call.page.waitForTimeout(1500);
    const now = await call.hook();
    expect(now.active).toBeNull();
    expect(now.frames - frames).toBeGreaterThan(15);
  });

  test('the call goes on when our frame disappears in the middle of a meme', async ({ call }) => {
    await call.join();
    const plain = await call.thumb('remote');
    await call.tell(FIRE);
    await expect.poll(call.active).toBe('michael-scott');
    await call.page.evaluate(() => document.getElementById('igb-engine')!.remove());
    await expect.poll(call.active).toBeNull();
    await call.page.waitForTimeout(800);
    const shown = await call.do<number>('framesShown', 'remote');
    await call.page.waitForTimeout(1000);
    expect((await call.do<number>('framesShown', 'remote')) - shown).toBeGreaterThan(10);
    expect(difference(plain, await call.thumb('remote'))).toBeLessThan(3);
  });

  for (const [name, effect, direct] of [
    ['with its background effect', true, false],
    ['without a background effect', false, false],
    ['sending the camera itself', false, true],
  ] as const) {
    test(`a page that handles the camera like Meet, ${name}`, async ({ call }) => {
      await call.join('camOnLikeMeet', effect, direct);
      await call.do('otherTrackOn');
      await call.page.waitForTimeout(1500);
      const before = { remote: await call.thumb('remote'), local: await call.thumb('local'), other: await call.thumb('other') };
      await call.tell(FIRE);
      await expect.poll(call.active).toBe('michael-scott');
      await call.page.waitForTimeout(900);
      await call.page.screenshot({ path: `test-results/meet-${effect}-${direct}.png` });
      expect(difference(before.remote, await call.thumb('remote'))).toBeGreaterThan(5);
      expect(difference(before.other, await call.thumb('other'))).toBeLessThan(1);
      expect(await call.do('cover', 'local')).toMatchObject({ sameBox: true, painted: true });
      await call.tell({ m: 'clear' });
      await expect.poll(call.active).toBeNull();
      await call.page.waitForTimeout(700);
      expect(difference(before.remote, await call.thumb('remote'))).toBeLessThan(3);
      expect(call.errors).toEqual([]);
      expect((await call.hook()).lastError).toBeNull();
    });
  }
});
