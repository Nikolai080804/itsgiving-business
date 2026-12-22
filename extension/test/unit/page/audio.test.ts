import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asTrack, Device, FakeAudioContext, FakeSound, site } from './fakes.ts';
import { SoundMixer } from '../../../src/page/audio.ts';
import { installOwnership } from '../../../src/page/owners.ts';
import { state } from '../../../src/page/state.ts';

installOwnership();

let mixer: SoundMixer;
let mic: Device;
const sound = (monitor = false) => ({ pcm: new Float32Array(48_000), rate: 48_000, gain: 0.5, monitor });
const contexts = () => FakeAudioContext.all;
const playing = () => FakeSound.all.filter((one) => one.playing && one.context.state !== 'closed').map((one) => one.context);
/** Lets time pass, with or without the audio clock. */
async function pass(seconds: number, flows = true): Promise<void> {
  for (let i = 0; i < seconds; i++) {
    for (const context of contexts()) if (flows && context.state === 'running') context.currentTime += 1;
    await vi.advanceTimersByTimeAsync(1000);
  }
}
async function wrap(): Promise<MediaStreamTrack | null> {
  const wrapped = mixer.wrap(asTrack(mic));
  await vi.advanceTimersByTimeAsync(700);
  return wrapped;
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeAudioContext.all = [];
  FakeAudioContext.starts = true;
  FakeSound.all = [];
  site.sinkId = '';
  Object.assign(state, { mic: 'none', lastError: null });
  mixer = new SoundMixer();
  mic = new Device('audio');
});
afterEach(() => void vi.useRealTimers());

describe('the voice', () => {
  it('goes through a context that depends on no loudspeaker, also after sounds on another speaker', async () => {
    const track = await wrap();
    expect(track!.label).toBe('real audio');
    expect(state.mic).toBe('mixed');
    site.sinkId = 'headset';
    mixer.play(sound(true));
    site.sinkId = '';
    mixer.play(sound(true));
    expect(contexts().map((one) => one.options.sinkId)).toEqual([{ type: 'none' }, 'headset', undefined]);
    expect(contexts()[0]!.state).toBe('running');
  });

  it('stays plain when the context does not start', async () => {
    FakeAudioContext.starts = false;
    expect(await wrap()).toBeNull();
    expect(mic.readyState).toBe('live');
  });

  it('hears of a mute by the system', async () => {
    const track = await wrap();
    const muted = vi.fn();
    track!.addEventListener('mute', muted);
    mic.dispatchEvent(new Event('mute'));
    expect(muted).toHaveBeenCalledOnce();
  });

  it('releases the mic with the last copy', async () => {
    const track = await wrap();
    const copy = track!.clone();
    track!.stop();
    expect(mic.readyState).toBe('live');
    copy.stop();
    expect([mic.readyState, state.mic]).toEqual(['ended', 'none']);
  });
});

describe('the watchdog', () => {
  it('leaves a running mic alone, for an hour', async () => {
    const track = await wrap();
    await pass(3600);
    expect(track!.readyState).toBe('live');
  });

  it('wakes a context that was paused', async () => {
    const track = await wrap();
    contexts()[0]!.become('suspended');
    await pass(5);
    expect([contexts()[0]!.state, track!.readyState]).toEqual(['running', 'live']);
  });

  it.each([
    ['cannot be woken', () => Object.assign(contexts()[0]!, { wakes: false }).become('suspended')],
    ['says it runs but stands still', () => {}],
  ])('ends the mic when the context %s, and the next one is the plain mic', async (_, breakIt) => {
    const track = await wrap();
    const copy = track!.clone();
    const ended = [vi.fn(), vi.fn()];
    track!.addEventListener('ended', ended[0]!);
    copy.addEventListener('ended', ended[1]!);
    breakIt();
    await pass(2, false);
    expect(track!.readyState).toBe('live');
    await pass(1, false);
    expect([track!.readyState, copy.readyState, mic.readyState]).toEqual(['ended', 'ended', 'ended']);
    expect(ended.map((one) => one.mock.calls.length)).toEqual([1, 1]);
    expect([state.mic, contexts()[0]!.state]).toEqual(['none', 'closed']);
    expect(state.lastError).toContain('plain microphone');

    mic = new Device('audio');
    expect(await wrap()).toBeNull();
    expect(mic.readyState).toBe('live');
    expect(contexts()).toHaveLength(1);
  });

  it('does not look any more once the call has let go of the mic', async () => {
    (await wrap())!.stop();
    await pass(10, false);
    expect(state.lastError).toBeNull();
    // and the next call gets sounds again
    mic = new Device('audio');
    expect(await wrap()).not.toBeNull();
    expect(contexts()).toHaveLength(1);
  });
});

describe('sounds', () => {
  it('go into the call, and to the user only when wanted', async () => {
    await wrap();
    mixer.play(sound());
    expect(playing()).toEqual([contexts()[0]]);
    mixer.play(sound(true));
    expect(contexts()).toHaveLength(2);
    expect(playing()).toHaveLength(3);
    mixer.silence();
    expect(playing()).toEqual([]);
    expect(contexts().map((one) => one.state)).toEqual(['running', 'closed']);
  });

  it('do not start without a mic or while the context sleeps', async () => {
    mixer.play(sound(true));
    await wrap();
    Object.assign(contexts()[0]!, { wakes: false }).become('suspended');
    mixer.play(sound(true));
    expect(playing()).toEqual([]);
  });

  it('let go of the loudspeaker when over, when it is gone, and when they never start', async () => {
    await wrap();
    for (let i = 0; i < 3; i++) mixer.play(sound(true));
    const [voice, first, second, third] = contexts();
    FakeSound.all.find((one) => one.context === first)!.stop();
    second!.dispatchEvent(new Event('error'));
    expect([voice, first, second, third].map((one) => one!.state)).toEqual(['running', 'closed', 'closed', 'suspended']);
    await pass(4);
    expect(third!.state).toBe('closed');
  });
});
