/** One sound out of the engine. The page's player and the user's own loudspeaker each start it in their own audio graph. */
import type { EngineMessage } from '../shared/protocol.ts';

export type Sound = Pick<Extract<EngineMessage, { igb: 'sound' }>, 'pcm' | 'rate' | 'gain' | 'monitor'>;

export function startSound(context: AudioContext, sound: Sound, into: AudioNode): AudioBufferSourceNode {
  const buffer = context.createBuffer(1, sound.pcm.length, sound.rate);
  buffer.copyToChannel(sound.pcm, 0);
  const source = new AudioBufferSourceNode(context, { buffer });
  const gain = new GainNode(context, { gain: Math.min(Math.max(sound.gain, 0), 1.5) });
  source.connect(gain).connect(into);
  source.start();
  return source;
}
