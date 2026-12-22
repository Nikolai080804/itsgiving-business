import { expect, test, type Call } from './call.ts';

/** Loudest moment at the other side within the time. */
async function loudest(call: Call, ms: number): Promise<number> {
  let peak = 0;
  for (const end = Date.now() + ms; Date.now() < end; ) peak = Math.max(peak, await call.do<number>('loudness'));
  return peak;
}
const FIRE = { m: 'fire', reactionId: 'money-rain' };

test.describe('sounds on', () => {
  test.use({ start: { gestures: false, sounds: true, monitor: false } });

  test('the other side hears the meme, but not while the mic is muted or sounds are off', async ({ call }) => {
    await call.join();
    expect((await call.hook()).mic).toBe('mixed');
    expect(await loudest(call, 800)).toBeLessThan(0.01);
    await call.tell(FIRE);
    expect(await loudest(call, 2500)).toBeGreaterThan(0.05);

    await call.do('muteMic', true);
    await call.tell({ m: 'clear' });
    await call.page.waitForTimeout(800);
    await call.tell(FIRE);
    expect(await loudest(call, 2500)).toBeLessThan(0.01);
    await call.do('muteMic', false);

    await call.set({ sounds: false });
    await call.tell({ m: 'clear' });
    await call.page.waitForTimeout(800);
    await call.tell(FIRE);
    expect(await loudest(call, 2500)).toBeLessThan(0.01);
    expect((await call.hook()).lastError).toBeNull();
  });
});

test.describe('sounds off', () => {
  test.use({ start: { gestures: false } });

  test('the mic is not touched', async ({ call }) => {
    await call.join();
    expect((await call.hook()).mic).toBe('raw');
    await call.tell(FIRE);
    expect(await loudest(call, 2000)).toBeLessThan(0.01);
  });
});
