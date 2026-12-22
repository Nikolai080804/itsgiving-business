import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asTrack, Device, FakeStream, FakeTrack } from './fakes.ts';
import { adopt, endForPage, installOwnership, nativeStop, onTrackChange, passOnMute, readerFor, watchCopies, type Owner } from '../../../src/page/owners.ts';

installOwnership();

let camera: Device;
let owner: Owner;
let released: number;
let feed: FakeTrack;
/** What the page got instead of the camera. */
let held: MediaStreamTrack;

beforeEach(() => {
  onTrackChange(() => {});
  camera = new Device('video', { width: 1280, height: 720, frameRate: 30 });
  released = 0;
  feed = new FakeTrack();
  owner = {
    device: asTrack(camera),
    holders: new Set(),
    release: () => {
      released++;
      nativeStop.call(owner.device);
    },
    feed: () => asTrack(feed),
  };
  held = adopt(asTrack(new FakeTrack()), owner);
});

const heard = (track: MediaStreamTrack, type: string) => {
  const listener = vi.fn();
  track.addEventListener(type, listener);
  return listener;
};

describe('stopping', () => {
  it('switches the camera off with the last copy, in whatever order they stop', () => {
    const copy = held.clone();
    const third = copy.clone();
    held.stop();
    third.stop();
    expect([camera.readyState, copy.readyState, released]).toEqual(['live', 'live', 0]);
    copy.stop();
    expect([camera.readyState, released]).toEqual(['ended', 1]);
  });

  it('counts a copy once, also when it is stopped twice or through the prototype', () => {
    const copy = held.clone();
    MediaStreamTrack.prototype.stop.call(copy);
    copy.stop();
    expect(released).toBe(0);
    held.stop();
    expect(released).toBe(1);
  });

  it('counts the copies in a copied stream', () => {
    const [copy] = (new FakeStream([held as unknown as FakeTrack]) as unknown as MediaStream).clone().getTracks();
    held.stop();
    expect(released).toBe(0);
    copy!.stop();
    expect(released).toBe(1);
  });

  it('does not count a copy of a track that has already stopped', () => {
    held.stop();
    held.clone().stop();
    expect(released).toBe(1);
  });

  it('leaves tracks alone that are not ours', () => {
    const other = asTrack(new FakeTrack());
    other.clone().stop();
    expect(other.readyState).toBe('live');
  });
});

describe('switching off and on', () => {
  it('keeps the camera on while any copy is on', () => {
    const copy = held.clone();
    held.enabled = false;
    expect(camera.enabled).toBe(true);
    copy.enabled = false;
    expect(camera.enabled).toBe(false);
    held.enabled = true;
    expect([camera.enabled, copy.enabled]).toEqual([true, false]);
  });

  it('no longer counts a copy that has stopped', () => {
    const copy = held.clone();
    held.enabled = false;
    copy.stop();
    expect(camera.enabled).toBe(false);
  });
});

describe('answers of the real device', () => {
  it('passes on name, settings, state and numbers', () => {
    for (const track of [held, held.clone()]) {
      expect(track.label).toBe('real video');
      expect(track.getSettings().width).toBe(1280);
      expect((track as unknown as { stats: unknown }).stats).toEqual({ deliveredFrames: 7 });
    }
  });

  it('does what the only copy asks for', async () => {
    await held.applyConstraints({ width: 320 });
    expect(camera.applied).toEqual([{ width: 320 }]);
  });

  it('does not make the picture smaller for the others', async () => {
    const copy = held.clone();
    await copy.applyConstraints({ width: { ideal: 320 } });
    await held.applyConstraints({ frameRate: { max: 10 } });
    expect(camera.applied).toEqual([]);
    await copy.applyConstraints({ width: 1920 });
    expect(camera.applied).toEqual([{ width: 1920 }]);
    copy.stop();
    await held.applyConstraints({ width: 320 });
    expect(camera.applied).toHaveLength(2);
  });

  it('lets the site know that the camera refused', async () => {
    camera.applyConstraints = () => Promise.reject(new Error('OverconstrainedError'));
    await expect(held.applyConstraints({ width: 9999 })).rejects.toThrow('Overconstrained');
  });
});

describe('news from the device', () => {
  it('every copy hears that the system muted it', () => {
    passOnMute(owner);
    const copy = held.clone();
    const listeners = [heard(held, 'mute'), heard(copy, 'mute'), heard(copy, 'unmute')];
    camera.dispatchEvent(new Event('mute'));
    expect(listeners.map((one) => one.mock.calls.length)).toEqual([1, 1, 0]);
  });

  it('every copy ends with it and says so once, also when the page stops it in reply', () => {
    const copy = held.clone();
    held.addEventListener('ended', () => held.stop());
    const listeners = [heard(held, 'ended'), heard(copy, 'ended')];
    endForPage(owner);
    expect([held.readyState, copy.readyState]).toEqual(['ended', 'ended']);
    expect(listeners.map((one) => one.mock.calls.length)).toEqual([1, 1]);
    expect(owner.holders.size).toBe(0);
  });

  it('reports the end to whoever watches the tracks', () => {
    const changed = vi.fn();
    onTrackChange(changed);
    endForPage(owner);
    expect(changed).toHaveBeenCalled();
  });
});

describe('frame readers the page makes', () => {
  it('see what their own track may see', () => {
    const copy = held.clone();
    const reader = readerFor(held)!;
    const other = readerFor(copy)!;
    expect(readerFor(held)).toBe(reader);
    expect(other).not.toBe(reader);

    held.enabled = false;
    expect([reader.enabled, other.enabled]).toEqual([false, true]);
    held.enabled = true;
    expect(reader.enabled).toBe(true);

    held.stop();
    expect([reader.readyState, other.readyState, feed.readyState]).toEqual(['ended', 'live', 'live']);
  });

  it('start dark on a track that is off', () => {
    held.enabled = false;
    expect(readerFor(held)!.enabled).toBe(false);
  });

  it('end with the device', () => {
    const reader = readerFor(held)!;
    endForPage(owner);
    expect(reader.readyState).toBe('ended');
  });

  it('get nothing from us on a stopped track or one that is not ours', () => {
    expect(readerFor(asTrack(new FakeTrack()))).toBeNull();
    held.stop();
    expect(readerFor(held)).toBeNull();
  });
});

it('only watches the copies of a track it hands out untouched', () => {
  const mic = new Device('audio');
  const family = watchCopies(asTrack(mic));
  const copy = asTrack(mic).clone();
  expect(family.size).toBe(2);
  asTrack(mic).stop();
  expect([mic.readyState, copy.readyState, family.size]).toEqual(['ended', 'live', 1]);
});
