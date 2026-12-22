/** Plays one sound at a time on this computer, so the user can hear it before the call does. */
import { useEffect, useState } from 'preact/hooks';
import type { MediaRef } from '../../core/types.ts';
import { mediaBlob } from './library.ts';

const idOf = (ref: MediaRef) => `${ref.store}:${ref.key}`;
let audio: HTMLAudioElement | null = null;
let playing: string | null = null;
let listeners: ((id: string | null) => void)[] = [];

function tellAll(id: string | null): void {
  playing = id;
  for (const listener of listeners) listener(id);
}

export function stopPlaying(): void {
  if (audio) {
    audio.pause();
    URL.revokeObjectURL(audio.src);
    audio = null;
  }
  tellAll(null);
}

async function play(ref: MediaRef, volume: number): Promise<void> {
  stopPlaying();
  tellAll(idOf(ref));
  const blob = await mediaBlob(ref, 'sounds');
  if (playing !== idOf(ref)) return; // another one was started meanwhile
  if (!blob) return stopPlaying();
  const element = new Audio(URL.createObjectURL(blob));
  element.volume = volume;
  element.onended = element.onerror = () => {
    if (audio === element) stopPlaying();
  };
  audio = element;
  await element.play().catch(() => stopPlaying());
}

/** `isPlaying(ref)` and `toggle(ref)`. Stops when the page is left. */
export function usePlayer(volume: number) {
  const [now, setNow] = useState(playing);
  useEffect(() => {
    listeners.push(setNow);
    return () => {
      listeners = listeners.filter((l) => l !== setNow);
      if (!listeners.length) stopPlaying();
    };
  }, []);
  useEffect(() => {
    if (audio) audio.volume = volume;
  }, [volume]);
  return {
    isPlaying: (ref: MediaRef) => now === idOf(ref),
    toggle: (ref: MediaRef) => (now === idOf(ref) ? stopPlaying() : void play(ref, volume)),
  };
}
