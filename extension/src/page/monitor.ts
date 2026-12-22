/**
 * Lets the user hear their own sounds. Has nothing to do with the mic on purpose: this part follows
 * the loudspeaker, and loudspeakers get switched and unplugged. A context that was told to use one
 * speaker stops for good when that speaker goes. So every sound gets a context of its own.
 */
import { startSound, type Sound } from './sound.ts';

/** For a context that never starts or never says that the sound is over. */
const SPARE_MS = 2000;

/** The call may play on another speaker than the system's default. Undefined when it uses that one. */
const siteSpeaker = (): string | undefined =>
  [...document.querySelectorAll<HTMLMediaElement>('audio, video')].map((element) => element.sinkId).find(Boolean);

export class Monitor {
  #sounding = new Set<AudioContext>();

  play(sound: Sound): void {
    const sinkId = siteSpeaker();
    const context = new AudioContext(sinkId ? { sinkId } : {});
    this.#sounding.add(context);
    const over = () => this.#close(context);
    context.addEventListener('error', over);
    setTimeout(over, (sound.pcm.length / sound.rate) * 1000 + SPARE_MS);
    startSound(context, sound, context.destination).onended = over;
  }

  silence(): void {
    for (const context of [...this.#sounding]) this.#close(context);
  }

  #close(context: AudioContext): void {
    if (this.#sounding.delete(context)) context.close().catch(() => {});
  }
}
