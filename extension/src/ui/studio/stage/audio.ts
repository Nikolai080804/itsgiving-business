/** Plays meme sounds on this computer and hands them, with the voice if wanted, to a recording. */
import type { StageSound } from './local-engine.ts';

export class StageAudio {
  #context: AudioContext | null = null;
  #speakers: GainNode | null = null;
  /** What goes into a recording, as late as its picture. */
  #recording: DelayNode | null = null;
  #playing = new Set<AudioBufferSourceNode>();
  #mic: MediaStream | null = null;

  /** Call from a click, browsers only start audio then. */
  start(): void {
    const context = (this.#context ??= new AudioContext({ latencyHint: 'interactive' }));
    this.#speakers ??= new GainNode(context);
    this.#speakers.connect(context.destination);
    void context.resume();
  }

  play(sound: StageSound): void {
    if (!this.#context || !this.#speakers || !sound.pcm.length) return;
    const context = this.#context;
    const buffer = context.createBuffer(1, sound.pcm.length, sound.rate);
    buffer.copyToChannel(sound.pcm, 0);
    const source = new AudioBufferSourceNode(context, { buffer });
    const gain = new GainNode(context, { gain: sound.gain });
    source.connect(gain);
    gain.connect(this.#speakers);
    if (this.#recording) gain.connect(this.#recording);
    source.onended = () => this.#playing.delete(source);
    this.#playing.add(source);
    source.start();
  }

  silence(): void {
    for (const source of this.#playing) source.stop();
    this.#playing.clear();
  }

  /** The sound track for a recording. The mic is only opened when `voice` is wanted. */
  async record(voice: boolean, delayMs = 0): Promise<MediaStreamTrack> {
    this.start();
    const context = this.#context!;
    const track = context.createMediaStreamDestination();
    this.#recording = new DelayNode(context, { delayTime: delayMs / 1000, maxDelayTime: 1 });
    this.#recording.connect(track);
    if (voice) {
      this.#mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      context.createMediaStreamSource(this.#mic).connect(this.#recording);
    }
    return track.stream.getAudioTracks()[0]!;
  }

  endRecording(): void {
    for (const track of this.#mic?.getTracks() ?? []) track.stop();
    this.#mic = null;
    this.#recording = null;
  }

  close(): void {
    this.silence();
    this.endRecording();
    void this.#context?.close();
    this.#context = null;
    this.#speakers = null;
  }
}
