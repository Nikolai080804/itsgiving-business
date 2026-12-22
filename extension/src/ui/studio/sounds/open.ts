import { checkSound, HEAD_BYTES, type AudioType } from '../upload.ts';
import { mixDown } from './wav.ts';

export interface OpenedSound {
  type: AudioType;
  samples: Float32Array<ArrayBuffer>;
  rate: number;
  duration: number;
}

const RATE = 44_100;

/** Checks and decodes a sound file. Throws an Error whose message can be shown as it is. */
export async function openSound(file: Blob): Promise<OpenedSound> {
  const check = checkSound(file.size, new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer()));
  if (!check.ok) throw new Error(check.message);
  let buffer: AudioBuffer;
  try {
    buffer = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('This file is damaged and cannot be played. Export it again as MP3.');
  }
  if (buffer.duration < 0.1) throw new Error('This sound is empty.');
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  return { type: check.type, samples: mixDown(channels), rate: buffer.sampleRate, duration: buffer.duration };
}
