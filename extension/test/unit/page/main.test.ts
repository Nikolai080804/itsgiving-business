import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { asTrack, Device, FakeAudioContext, FakeStream, type FakeTrack } from './fakes.ts';

/** The whole hook, as it sits in the page. */
const listeners: ((event: unknown) => void)[] = [];
const posted: { igb: string; deviceId?: string | null; open?: boolean }[] = [];
let native: (constraints?: MediaStreamConstraints) => Promise<FakeStream>;
class FakeDevices {
  getUserMedia(constraints?: MediaStreamConstraints): Promise<FakeStream> {
    return native(constraints);
  }
}
Object.assign(globalThis, {
  __E2E__: false,
  MediaDevices: FakeDevices,
  location: { origin: 'https://meet.google.com' },
  addEventListener: (type: string, listener: (event: unknown) => void) => type === 'message' && listeners.push(listener),
  postMessage: (message: (typeof posted)[number]) => posted.push(message),
});
await import('../../../src/page/main.ts');
const { state } = await import('../../../src/page/state.ts');

const ask = (constraints: MediaStreamConstraints) => new FakeDevices().getUserMedia(constraints);
const sounds = (wrap: boolean) => listeners.forEach((one) => one({ source: globalThis, data: { igb: 'mic-policy', wrap } }));
const micNews = () => posted.filter((one) => one.igb === 'call-mic').at(-1);

let stream: FakeStream;
let round = 0;
beforeEach(() => {
  posted.length = 0;
  Object.assign(state, { mic: 'none', lastError: null });
  stream = new FakeStream([new Device('audio', { deviceId: `mic ${++round}` }), new Device('video')]);
  native = async () => stream;
  FakeAudioContext.starts = true;
  sounds(false);
});
// The hook lives as long as the page: a mic left open here would still count in the next test.
afterEach(() => stream.getTracks().forEach((track) => track.stop()));

it('hands out a stand-in for the camera and leaves the mic alone while sounds are off', async () => {
  const [mic, camera] = (await ask({ audio: true, video: true })).getTracks();
  expect(mic).toBe(stream.getTracks()[0]);
  expect(camera).not.toBe(stream.getTracks()[1]);
  expect(camera!.label).toBe('real video');
  expect(state.mic).toBe('raw');
  expect(posted.map((one) => one.igb)).toContain('need-engine');
});

it('passes on that the user has refused the camera', async () => {
  native = () => Promise.reject(new Error('NotAllowedError'));
  await expect(ask({ video: true })).rejects.toThrow('NotAllowed');
});

it('does not touch the old kind of screen capture', async () => {
  const constraints = { video: { mandatory: { chromeMediaSource: 'desktop' } } } as unknown as MediaStreamConstraints;
  expect(await ask(constraints)).toBe(stream);
  expect(posted).toEqual([]);
});

it('gives the plain mic, and still says which one, when the mixer cannot be built', async () => {
  sounds(true);
  const Real = FakeAudioContext;
  vi.stubGlobal('AudioContext', class {
    constructor() {
      throw new Error('no audio');
    }
  });
  const [mic] = (await ask({ audio: true })).getTracks();
  vi.stubGlobal('AudioContext', Real);
  expect(mic).toBe(stream.getTracks()[0]);
  expect(state.mic).toBe('raw');
  expect(micNews()).toMatchObject({ deviceId: `mic ${round}`, open: true });
});

it('says that no mic is in use once the mixer has given up', async () => {
  sounds(true);
  vi.useFakeTimers();
  const [mic] = (await ask({ audio: true })).getTracks() as [FakeTrack];
  expect([state.mic, micNews()!.open]).toEqual(['mixed', true]);
  await vi.advanceTimersByTimeAsync(3500); // the clock of the fake context stands still
  vi.useRealTimers();
  expect(asTrack(mic).readyState).toBe('ended');
  expect(micNews()).toMatchObject({ deviceId: null, open: false });
});
