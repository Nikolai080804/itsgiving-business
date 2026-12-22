// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), extension/hook.js.
//
// Every track handed to the page, and every copy of one, shares one record of the real device track
// behind it. The device is released when the last of them stops, however the page stops or copies them.

export interface Owner {
  device: MediaStreamTrack;
  /** Live tracks the page holds. */
  holders: Set<MediaStreamTrack>;
  release(): void;
  /** Video only: the track a frame reader made by the page gets instead of ours. */
  feed?(): MediaStreamTrack | null;
}

const owners = new WeakMap<MediaStreamTrack, Owner>();
const proto = MediaStreamTrack.prototype;
export const nativeStop = proto.stop;
const nativeClone = proto.clone;
const nativeStreamClone = MediaStream.prototype.clone;
const nativeEnabled = Object.getOwnPropertyDescriptor(proto, 'enabled')!;

export const ownerOf = (track: MediaStreamTrack | undefined): Owner | undefined => (track ? owners.get(track) : undefined);

/** Makes `track` answer like the real device: sites read label and settings to match it to their device list. */
export function adopt(track: MediaStreamTrack, owner: Owner): MediaStreamTrack {
  owners.set(track, owner);
  owner.holders.add(track);
  for (const name of ['getSettings', 'getCapabilities', 'getConstraints', 'applyConstraints'] as const) {
    Object.defineProperty(track, name, {
      configurable: true,
      value: (...args: unknown[]) => (owner.device[name] as (...a: unknown[]) => unknown)(...args),
    });
  }
  for (const name of ['label', 'muted'] as const) {
    Object.defineProperty(track, name, { configurable: true, get: () => owner.device[name] });
  }
  return track;
}

/** The device ended by itself (unplugged, permission taken away): every copy ends and is told so. */
export function endForPage(owner: Owner): void {
  for (const track of owner.holders) {
    nativeStop.call(track);
    track.dispatchEvent(new Event('ended'));
  }
  owner.holders.clear();
}

/** The device runs while any copy the page holds is switched on. */
function syncEnabled(owner: Owner): void {
  owner.device.enabled = [...owner.holders].some((track) => nativeEnabled.get!.call(track) as boolean);
}

export function installOwnership(): void {
  proto.stop = function stop(this: MediaStreamTrack) {
    const owner = owners.get(this);
    nativeStop.call(this);
    if (!owner?.holders.delete(this)) return;
    if (owner.holders.size) syncEnabled(owner);
    else owner.release();
  };
  proto.clone = function clone(this: MediaStreamTrack) {
    const copy = nativeClone.call(this);
    const owner = owners.get(this);
    return owner && copy.readyState === 'live' ? adopt(copy, owner) : copy;
  };
  // The built-in stream copy does not go through track.clone(), so it would lose track of the copies.
  MediaStream.prototype.clone = function clone(this: MediaStream) {
    if (!this.getTracks().some((track) => owners.has(track))) return nativeStreamClone.call(this);
    return new MediaStream(this.getTracks().map((track) => track.clone()));
  };
  Object.defineProperty(proto, 'enabled', {
    ...nativeEnabled,
    set(this: MediaStreamTrack, value: boolean) {
      nativeEnabled.set!.call(this, value);
      const owner = owners.get(this);
      if (owner) syncEnabled(owner);
    },
  });
}
