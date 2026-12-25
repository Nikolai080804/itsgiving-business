import type { EngineStatus } from '../../src/shared/protocol.ts';
import { expect, test, WITH_SPEECH, type Call } from './call.ts';

test.skip(!WITH_SPEECH, 'speech is on hold');
// With the recogniser on this computer the missing speech pack would hide what we want to see.
test.use({ start: { gestures: false, voice: true, voiceEngine: 'cloud' } });
const voice = async (call: Call) => (await call.tell<EngineStatus>({ m: 'status?' })).voice.state;
/** The test browser has no recogniser. What counts is whether we would start one. */
const mayListen = (call: Call) => expect.poll(async () => ['muted', 'no-mute-button', 'off'].includes(await voice(call))).toBe(false);

test('nobody is listened to while the user is muted in the call', async ({ call }) => {
  await call.join();
  await mayListen(call);
  await call.do('muteMic', true);
  await expect.poll(() => voice(call)).toBe('muted');
  await call.do('muteMic', false);
  await mayListen(call);
  // Meet keeps the track open and only its button tells.
  await call.do('muteButton', true);
  await expect.poll(() => voice(call)).toBe('muted');
  await call.do('muteButton', false);
  await mayListen(call);
});

test('nobody is listened to when we cannot see whether the user is muted', async ({ call }) => {
  await call.join();
  await mayListen(call);
  await call.do('removeMuteButton');
  await expect.poll(() => voice(call)).toBe('no-mute-button');
});

test('switching speech off works at once', async ({ call }) => {
  await call.join();
  await mayListen(call);
  await call.set({ voice: false });
  await expect.poll(() => voice(call)).toBe('off');
});
