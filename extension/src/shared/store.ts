/** Settings and small state in chrome.storage.local. Uploads live in IndexedDB, see library.ts. */
import { gestureToday } from '../core/gestures/catalog.ts';
import { FEATURES } from '../core/gestures/features.ts';
import type { TaughtSign } from '../core/gestures/taught.ts';
import { SPEECH } from './features.ts';
import { DEFAULT_SETTINGS, type Overrides, type Settings } from './settings.ts';

interface Stored {
  settings: Partial<Settings>;
  overrides: Overrides;
  /** Signs the user has shown in their own way. */
  taught: TaughtSign[];
  /** Film characters the user switched off. */
  mutedCharacters: string[];
  onboarded: boolean;
}

type Key = keyof Stored;

const FALLBACK: Stored = { settings: {}, overrides: {}, taught: [], mutedCharacters: [], onboarded: false };

async function read<K extends Key>(key: K): Promise<Stored[K]> {
  const found = await chrome.storage.local.get(key);
  return (found[key] as Stored[K] | undefined) ?? FALLBACK[key];
}

/** Stored values may be from an older version: unknown keys are dropped, missing ones filled. */
export function withDefaults(stored: Partial<Settings>): Settings {
  const out = { ...DEFAULT_SETTINGS, meeting: { ...DEFAULT_SETTINGS.meeting } };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    if (stored[key] !== undefined && typeof stored[key] === typeof DEFAULT_SETTINGS[key]) Object.assign(out, { [key]: stored[key] });
  }
  out.meeting = { ...DEFAULT_SETTINGS.meeting, ...out.meeting };
  out.volume = Math.min(1, Math.max(0, out.volume));
  return out;
}

/** While speech is on hold, a stored "on" from an earlier version counts as off. */
const inForce = (settings: Settings): Settings => (SPEECH ? settings : { ...settings, voice: false });
export const loadSettings = async (): Promise<Settings> => inForce(withDefaults(await read('settings')));
/** A change to a gesture that has gone since is dropped, so the meme is back on its own gesture. */
export const loadOverrides = async (): Promise<Overrides> => {
  const stored = Object.entries(await read('overrides'));
  return Object.fromEntries(stored.map(([id, { gesture, ...rest }]) => {
    const today = gesture === undefined ? undefined : gestureToday(gesture);
    return [id, today || gesture === null ? { ...rest, gesture: today ?? null } : rest];
  }));
};
export const loadTaught = async (): Promise<TaughtSign[]> => (await read('taught')).filter((one) => one.features === FEATURES && gestureToday(one.gesture) === one.gesture);
export const loadMutedCharacters = (): Promise<string[]> => read('mutedCharacters');
export const loadOnboarded = (): Promise<boolean> => read('onboarded');

export async function saveSettings(change: Partial<Settings>): Promise<Settings> {
  const next = { ...withDefaults(await read('settings')), ...change };
  await chrome.storage.local.set({ settings: next });
  return inForce(next);
}
export const saveOverrides = (overrides: Overrides): Promise<void> => chrome.storage.local.set({ overrides });
export const saveTaught = (taught: TaughtSign[]): Promise<void> => chrome.storage.local.set({ taught });
export const saveMutedCharacters = (mutedCharacters: string[]): Promise<void> => chrome.storage.local.set({ mutedCharacters });
export const saveOnboarded = (): Promise<void> => chrome.storage.local.set({ onboarded: true });

/** Calls back with the key that changed. Returns a function that stops listening. */
export function onStoreChange(callback: (key: Key) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area !== 'local') return;
    for (const key of Object.keys(FALLBACK) as Key[]) if (key in changes) callback(key);
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
