// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), extension/hook.js.
//
// Every track handed to the page, and every copy of one, shares one record of the real device track
// behind it. The device is released when the last of them stops, however the page stops or copies them.
import { asksForLess } from './constraints.ts';

export interface Owner {
  device: MediaStreamTrack;
  /** Live tracks the page holds. */
  holders: Set<MediaStreamTrack>;
  release(): void;
  /** Video only: a track with the frames for readers the page makes, null once the camera is off. See readerFor(). */
  feed?(): MediaStreamTrack | null;
}

const owners = new WeakMap<MediaStreamTrack, Owner>();
const proto = MediaStreamTrack.prototype;
export const nativeStop = proto.stop;
const nativeClone = proto.clone;
const nativeStreamClone = MediaStream.prototype.clone;
const nativeEnabled = Object.getOwnPropertyDescriptor(proto, 'enabled')!;

/** Copies of tracks we hand out untouched. We only look at them. */
const copies = new WeakMap<MediaStreamTrack, Set<MediaStreamTrack>>();
let changed: () => void = () => {};

/** Called whenever the page switches, copies or stops a track we know. */
export function onTrackChange(call: () => void): void {
  changed = call;
}

/** The track and every copy the page makes of it, until they stop. The track itself stays as it is. */
export function watchCopies(track: MediaStreamTrack): Set<MediaStreamTrack> {
  const family = new Set([track]);
  copies.set(track, family);
  return family;
}

const known = (track: MediaStreamTrack): boolean => owners.has(track) || copies.has(track);

export const ownerOf = (track: MediaStreamTrack | undefined): Owner | undefined => (track ? owners.get(track) : undefined);

/** What a track of ours answers with the words of the real device. */
const CALLS = ['getSettings', 'getCapabilities', 'getConstraints'] as const;
const VALUES = ['label', 'muted', 'stats'] as const;

/** Makes `track` answer like the real device: sites read label and settings to match it to their device list. */
export function adopt(track: MediaStreamTrack, owner: Owner): MediaStreamTrack {
  owners.set(track, owner);
  owner.holders.add(track);
  const device = owner.device as MediaStreamTrack & { readonly stats?: unknown };
  for (const name of CALLS) Object.defineProperty(track, name, { configurable: true, value: () => device[name]() });
  for (const name of VALUES) Object.defineProperty(track, name, { configurable: true, get: () => device[name] });
  Object.defineProperty(track, 'applyConstraints', {
    configurable: true,
    value: (wanted?: MediaTrackConstraints) => applyShared(owner, wanted),
  });
  return track;
}

/** The copies share one device. A small preview must not make the picture small for everybody in the call. */
async function applyShared({ device, holders }: Owner, wanted: MediaTrackConstraints | undefined): Promise<void> {
  if (device.kind === 'video' && holders.size > 1 && asksForLess(wanted, device.getSettings())) return;
  await device.applyConstraints(wanted);
}

/** Frame readers' own copies of the feed, by the track the page made the reader on. */
const readers = new WeakMap<MediaStreamTrack, MediaStreamTrack>();

/**
 * The track a frame reader made on `held` gets instead of it. It is switched and stopped together with `held`:
 * a reader must not go on seeing the camera only because another copy is still on.
 */
export function readerFor(held: MediaStreamTrack): MediaStreamTrack | null {
  const owner = owners.get(held);
  if (!owner?.holders.has(held)) return null;
  const made = readers.get(held);
  if (made) return made;
  const feed = owner.feed?.();
  if (!feed) return null;
  const copy = nativeClone.call(feed);
  nativeEnabled.set!.call(copy, nativeEnabled.get!.call(held));
  readers.set(held, copy);
  return copy;
}

/** Stops the track as the browser would, together with the reader's copy. Counts nothing. */
function stopOne(track: MediaStreamTrack): void {
  nativeStop.call(track);
  const reader = readers.get(track);
  if (reader) nativeStop.call(reader);
}

/** The system switched the device to silent or dark, or back: every copy says so. */
export function passOnMute({ device, holders }: Owner): void {
  for (const type of ['mute', 'unmute']) {
    device.addEventListener(type, () => {
      for (const track of [...holders]) track.dispatchEvent(new Event(type));
    });
  }
}

/** The device ended by itself (unplugged, permission taken away): every copy ends and is told so. */
export function endForPage(owner: Owner): void {
  for (const track of owner.holders) {
    stopOne(track);
    track.dispatchEvent(new Event('ended'));
  }
  owner.holders.clear();
  changed();
}

/** The device runs while any copy the page holds is switched on. */
function syncEnabled(owner: Owner): void {
  owner.device.enabled = [...owner.holders].some((track) => nativeEnabled.get!.call(track) as boolean);
}

export function installOwnership(): void {
  proto.stop = function stop(this: MediaStreamTrack) {
    const owner = owners.get(this);
    stopOne(this);
    copies.get(this)?.delete(this);
    if (owner?.holders.delete(this)) {
      if (owner.holders.size) syncEnabled(owner);
      else owner.release();
    }
    if (known(this)) changed();
  };
  proto.clone = function clone(this: MediaStreamTrack) {
    const copy = nativeClone.call(this);
    const owner = owners.get(this);
    const family = copies.get(this);
    if (owner && copy.readyState === 'live') adopt(copy, owner);
    if (family) copies.set(copy, family.add(copy));
    if (known(this)) changed();
    return copy;
  };
  // The built-in stream copy does not go through track.clone(), so it would lose track of the copies.
  MediaStream.prototype.clone = function clone(this: MediaStream) {
    if (!this.getTracks().some(known)) return nativeStreamClone.call(this);
    return new MediaStream(this.getTracks().map((track) => track.clone()));
  };
  Object.defineProperty(proto, 'enabled', {
    ...nativeEnabled,
    set(this: MediaStreamTrack, value: boolean) {
      nativeEnabled.set!.call(this, value);
      const reader = readers.get(this);
      if (reader) nativeEnabled.set!.call(reader, value);
      const owner = owners.get(this);
      if (owner) syncEnabled(owner);
      if (known(this)) changed();
    },
  });
}
