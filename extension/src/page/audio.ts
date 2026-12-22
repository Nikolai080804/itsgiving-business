// Mixes meme sounds into the microphone the site receives.
// Graph and limiter settings follow Meet Soundboard (MIT, Florian Richard), content/inject.js.
//
//   mic ──────────────────────────┐
//   sound ─ gain ─ bus ─ limiter ─┼─ destination ─ track for the site
//                                 └─ monitor ─ this computer's speakers
//
// Only used when the user has switched sounds on. Otherwise the site gets the real mic track.
import { adopt, endForPage, nativeStop, type Owner } from './owners.ts';
import { fail, state } from './state.ts';

const START_TIMEOUT_MS = 600;

const settle = (promise: Promise<unknown>, ms: number): Promise<unknown> =>
  Promise.race([promise.catch(() => {}), new Promise((resolve) => setTimeout(resolve, ms))]);

export class SoundMixer {
  #context: AudioContext | null = null;
  #bus: GainNode | null = null;
  #out: DynamicsCompressorNode | null = null;
  #playing = new Set<GainNode>();
  #live = 0;

  /** Returns the mixed track, or null when audio could not be started and the plain mic must be used. */
  async wrap(mic: MediaStreamTrack): Promise<MediaStreamTrack | null> {
    const { context, out } = this.#graph();
    await settle(context.resume(), START_TIMEOUT_MS);
    // A context that does not run would make the user silent for everybody.
    if (context.state !== 'running') return null;

    const source = context.createMediaStreamSource(new MediaStream([mic]));
    const destination = context.createMediaStreamDestination();
    source.connect(destination);
    out.connect(destination);
    const mixed = destination.stream.getAudioTracks()[0];
    if (!mixed) return null;

    let released = false;
    const gone = () => {
      released = true;
      this.#live--;
      source.disconnect();
      out.disconnect(destination);
      state.mic = this.#live ? 'mixed' : 'none';
    };
    const owner: Owner = {
      device: mic,
      holders: new Set(),
      release: () => {
        if (released) return;
        gone();
        nativeStop.call(mic);
      },
    };
    mic.addEventListener('ended', () => {
      if (!released) gone();
      endForPage(owner);
    });
    this.#live++;
    state.mic = 'mixed';
    return adopt(mixed, owner);
  }

  async play(sound: { pcm: Float32Array<ArrayBuffer>; rate: number; gain: number; monitor: boolean }): Promise<void> {
    if (!this.#live || !sound.pcm.length) return;
    const { context, bus, out } = this.#graph();
    await settle(context.resume(), 300);
    if (context.state !== 'running') return;

    const buffer = context.createBuffer(1, sound.pcm.length, sound.rate);
    buffer.copyToChannel(sound.pcm, 0);
    const source = new AudioBufferSourceNode(context, { buffer });
    const gain = new GainNode(context, { gain: Math.min(Math.max(sound.gain, 0), 1.5) });
    source.connect(gain).connect(bus);

    if (sound.monitor) {
      this.#followSpeaker(context);
      out.connect(context.destination);
    } else {
      try {
        out.disconnect(context.destination);
      } catch {
        // was not connected
      }
    }
    this.#playing.add(gain);
    source.onended = () => {
      gain.disconnect();
      this.#playing.delete(gain);
    };
    source.start();
    state.soundsPlayed++;
  }

  silence(): void {
    for (const gain of this.#playing) gain.disconnect();
    this.#playing.clear();
  }

  #graph(): { context: AudioContext; bus: GainNode; out: DynamicsCompressorNode } {
    if (!this.#context || !this.#bus || !this.#out) {
      const context = new AudioContext({ latencyHint: 'interactive' });
      const bus = new GainNode(context);
      // Catches peaks only, so two sounds at once neither clip nor drown the voice.
      const out = new DynamicsCompressorNode(context, { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.15 });
      bus.connect(out);
      // The browser can pause audio when a headset disconnects. While paused the mic would be silent.
      context.addEventListener('statechange', () => {
        if (context.state !== 'running' && this.#live) context.resume().catch(fail);
      });
      const wake = () => {
        if (context.state !== 'running' && this.#live) context.resume().catch(fail);
      };
      addEventListener('pointerdown', wake, true);
      addEventListener('keydown', wake, true);
      this.#context = context;
      this.#bus = bus;
      this.#out = out;
    }
    return { context: this.#context, bus: this.#bus, out: this.#out };
  }

  /** The call may play on another speaker than the system default. Use the one the site uses. */
  #followSpeaker(context: AudioContext): void {
    const sink = [...document.querySelectorAll<HTMLMediaElement>('audio, video')].map((e) => e.sinkId).find(Boolean);
    const target = context as AudioContext & { sinkId?: string; setSinkId?(id: string): Promise<void> };
    if (sink && target.sinkId !== sink) target.setSinkId?.(sink).catch(() => {});
  }
}
