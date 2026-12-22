/**
 * Tells our content script which microphone the call uses and whether it is open, so that speech
 * recognition listens to the same one and stops while the user is muted.
 */
import type { CallMicMessage } from '../shared/protocol.ts';
import { onTrackChange, ownerOf, watchCopies } from './owners.ts';

const isOn = (track: MediaStreamTrack): boolean => track.readyState === 'live' && track.enabled;

export class CallMic {
  /** Every microphone in use and what the page holds of it, the newest last. Sites open a new one when the user picks another. */
  #mics: { device: MediaStreamTrack; held: Set<MediaStreamTrack> }[] = [];
  #last = '';

  constructor() {
    onTrackChange(() => this.#report());
  }

  /** `handed` is what the page got: the device itself, or our mix of it. */
  follow(device: MediaStreamTrack, handed: MediaStreamTrack): void {
    this.#mics.push({ device, held: ownerOf(handed)?.holders ?? watchCopies(device) });
    device.addEventListener('ended', () => this.#report());
    this.#report();
  }

  #report(): void {
    this.#mics = this.#mics.filter(({ device, held }) => device.readyState === 'live' && [...held].some((track) => track.readyState === 'live'));
    const newest = this.#mics.at(-1);
    const settings: MediaTrackSettings = newest?.device.getSettings() ?? {};
    const message: CallMicMessage = {
      igb: 'call-mic',
      deviceId: settings.deviceId || null,
      open: newest !== undefined && [...newest.held].some(isOn),
      processing: {
        echoCancellation: Boolean(settings.echoCancellation),
        noiseSuppression: Boolean(settings.noiseSuppression),
        autoGainControl: Boolean(settings.autoGainControl),
      },
    };
    const text = JSON.stringify(message);
    if (text === this.#last) return;
    this.#last = text;
    window.postMessage(message, location.origin);
  }
}
