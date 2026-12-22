// Mixes meme sounds into the microphone the site receives.
// Limiter settings follow Meet Soundboard (MIT, Florian Richard), content/inject.js.
//
//   mic ───────────────────┐
//   sound ─ gain ─ limiter ┴─ track for the site
//   sound ─ monitor.ts, in a context of its own ─ this computer's speakers
//
// Only used when the user has switched sounds on. Otherwise the site gets the real mic track.
//
// The voice runs through here, so silence is the worst that can happen: the site shows an open mic
// and nobody hears anything. The context therefore depends on no loudspeaker, and if it stops
// anyway the tracks end. The site then shows the mic as off, and the next one it asks for is the plain mic.
import { Monitor } from './monitor.ts';
import { adopt, endForPage, nativeStop, passOnMute, type Owner } from './owners.ts';
import { startSound, type Sound } from './sound.ts';
import { fail, state } from './state.ts';
import { Watchdog } from './watchdog.ts';

const START_TIMEOUT_MS = 600;
const RATE = 48_000; // Without it the voice gets the rate of the default speaker, which is 16 or 24 kHz on some headsets.

const settle = (promise: Promise<unknown>, ms: number): Promise<unknown> =>
  Promise.race([promise.catch(() => {}), new Promise((resolve) => setTimeout(resolve, ms))]);

interface Graph {
  context: AudioContext;
  limiter: DynamicsCompressorNode;
  watchdog: Watchdog;
}

export class SoundMixer {
  #graph: Graph | null = null;
  #broken = false;
  #live = new Set<Owner>();
  #playing = new Set<AudioBufferSourceNode>();
  #monitor = new Monitor();

  /** Returns the mixed track, or null when audio could not be started and the plain mic must be used. */
  async wrap(mic: MediaStreamTrack): Promise<MediaStreamTrack | null> {
    if (this.#broken) return null;
    const { context, limiter, watchdog } = (this.#graph ??= this.#build());
    await settle(context.resume(), START_TIMEOUT_MS);
    // A context that does not run would make the user silent for everybody.
    if (context.state !== 'running') return null;

    const source = context.createMediaStreamSource(new MediaStream([mic]));
    const destination = context.createMediaStreamDestination();
    source.connect(destination);
    limiter.connect(destination);
    const mixed = destination.stream.getAudioTracks()[0];
    if (!mixed) return null;

    const gone = () => {
      if (!this.#live.delete(owner)) return;
      source.disconnect();
      limiter.disconnect(destination);
      state.mic = this.#live.size ? 'mixed' : 'none';
      if (!this.#live.size) watchdog.stop();
    };
    const owner: Owner = {
      device: mic,
      holders: new Set(),
      release: () => {
        gone();
        nativeStop.call(mic);
      },
    };
    mic.addEventListener('ended', () => {
      gone();
      endForPage(owner);
    });
    passOnMute(owner);
    this.#live.add(owner);
    watchdog.start();
    state.mic = 'mixed';
    return adopt(mixed, owner);
  }

  play(sound: Sound): void {
    if (!this.#graph || !this.#live.size || !sound.pcm.length) return;
    const { context, limiter } = this.#graph;
    if (context.state !== 'running') return; // being woken, and by then the moment is over
    const source = startSound(context, sound, limiter);
    this.#playing.add(source);
    source.onended = () => this.#playing.delete(source);
    state.soundsPlayed++;
    if (sound.monitor) this.#monitor.play(sound);
  }

  silence(): void {
    for (const source of this.#playing) source.stop();
    this.#playing.clear();
    this.#monitor.silence();
  }

  #build(): Graph {
    const context = new AudioContext({ latencyHint: 'interactive', sampleRate: RATE, sinkId: { type: 'none' } });
    // Catches peaks only, so two sounds at once neither clip nor drown the voice.
    const limiter = new DynamicsCompressorNode(context, { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.15 });
    const wake = () => {
      if (context.state !== 'running' && this.#live.size) context.resume().catch(fail);
    };
    context.addEventListener('statechange', wake);
    addEventListener('pointerdown', wake, true);
    addEventListener('keydown', wake, true);
    return { context, limiter, watchdog: new Watchdog(context, () => this.#giveUp()) };
  }

  /** Once is enough: from here on every call gets the plain mic, without sounds. */
  #giveUp(): void {
    this.#broken = true;
    fail('The sound mixer stopped. The plain microphone is used until this page is reloaded.');
    this.silence();
    for (const owner of [...this.#live]) {
      owner.release();
      endForPage(owner);
    }
    this.#graph?.context.close().catch(() => {});
    this.#graph = null;
  }
}
