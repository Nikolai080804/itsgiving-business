/** What a site or the computer may do to camera and mic in the middle of a call. */
import { expect, test, type Call } from './call.ts';

const FIRE = { m: 'fire', reactionId: 'money-rain' };

interface Info {
  label: string;
  width: number;
  state: string;
  mic: string;
  /** How often the mic told the site that it ended by itself. */
  micEnds: number;
}
const info = (call: Call) => call.do<Info>('info');
const cameras = async (call: Call) => (await call.hook()).liveCameras;
const brightness = async (call: Call, which: 'local' | 'remote') => (await call.do<{ brightness: number }>('probe', which, 0, 0, 1, 1)).brightness;

test.describe('camera', () => {
  test.use({ start: { gestures: false } });

  test('goes on for a copy after the original has stopped, and off with the last copy', async ({ call }) => {
    await call.do('camOn');
    expect(await call.do('cloneThenStopOriginal')).toBe(true);
    expect(await cameras(call)).toBe(1);
    await call.do('stopClone');
    await expect.poll(() => cameras(call)).toBe(0);
    expect((await call.hook()).lastError).toBeNull();
  });

  test('goes off when the page stops it in an unusual way, and the reader behind it hears of it', async ({ call }) => {
    await call.do('camOnLikeMeet');
    await expect.poll(() => brightness(call, 'remote')).toBeGreaterThan(20);
    await call.do('stopViaPrototype');
    await expect.poll(() => cameras(call)).toBe(0);
    await expect.poll(() => call.do('workerSawCameraEnd')).toBe(true);
    expect((await info(call)).micEnds).toBe(0);
  });

  test('is dark while switched off and comes back', async ({ call }) => {
    await call.do('camOn');
    await expect.poll(() => brightness(call, 'local')).toBeGreaterThan(20);
    await call.do('setVideoEnabled', false);
    await expect.poll(() => brightness(call, 'local')).toBeLessThan(5);
    await call.do('setVideoEnabled', true);
    await expect.poll(() => brightness(call, 'local')).toBeGreaterThan(20);
    expect((await info(call)).state).toBe('live');
  });

  test('is dark for the call when only a preview copy is still on', async ({ call }) => {
    await call.do('camOnLikeMeet');
    await expect.poll(() => brightness(call, 'remote')).toBeGreaterThan(20);
    expect(await call.do<number>('muteOriginalKeepCopy')).toBeGreaterThan(20);
    await expect.poll(() => brightness(call, 'remote')).toBeLessThan(5);
  });

  test('keeps its size when the site makes a small preview', async ({ call }) => {
    await call.do('camOn');
    await expect.poll(async () => (await info(call)).width).toBe(1280);
    expect(await call.do('shrinkCopy')).toEqual({ call: 1280, says: 1280 });
  });
});

test.describe('mic with sounds on', () => {
  // Playwright's headless browser is silent, so nobody at this computer hears the monitor.
  test.use({ start: { gestures: false, sounds: true, monitor: true } });

  /** A meme sound that arrives at the other side proves that the mic's way into the call is open. */
  async function arrives(call: Call): Promise<void> {
    await call.tell({ m: 'clear' });
    await call.page.waitForTimeout(800);
    await call.tell(FIRE);
    expect(await call.do<number>('loudest', 2500)).toBeGreaterThan(0.05);
  }

  test('stays open while the user changes the loudspeaker, also in the middle of a sound', async ({ call }) => {
    await call.join();
    await arrives(call);
    const picked = await call.do<string | null>('speaker', 0);
    test.skip(picked === null, 'this computer has only its default loudspeaker');
    await arrives(call);
    await call.tell({ m: 'clear' });
    await call.page.waitForTimeout(800);
    await call.tell(FIRE);
    await call.do('speaker', 1);
    await arrives(call);
    const hook = await call.hook();
    expect([hook.mic, hook.lastError]).toEqual(['mixed', null]);
    expect(await info(call)).toMatchObject({ mic: 'live', micEnds: 0 });
  });

  test('ends for the site when the mixer breaks, and the next one is the plain mic', async ({ call }) => {
    await call.join();
    expect((await call.hook()).mic).toBe('mixed');
    await call.do('breakMixer');
    await expect.poll(async () => (await info(call)).mic).toBe('ended');
    expect((await info(call)).micEnds).toBe(1);
    expect((await info(call)).state).toBe('live'); // the camera has nothing to do with it
    await call.do('camOff');
    await call.do('camOn');
    expect((await call.hook()).mic).toBe('raw');
    expect((await info(call)).mic).toBe('live');
  });
});
