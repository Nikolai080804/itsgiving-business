import type { Placement, Sensitivity } from '../core/types.ts';

export interface Settings {
  /** Master switch. Off means the camera goes through unchanged and nobody listens. */
  enabled: boolean;
  gestures: boolean;
  /** Speech recognition. Off until the user turns it on. */
  voice: boolean;
  /** Mixes meme sounds into the outgoing mic. Off when the call asks for the mic means the mic is never touched. */
  sounds: boolean;
  /** 0..1, loudness of meme sounds for everybody. */
  volume: number;
  /** Also play the sound on this computer. */
  monitor: boolean;
  sensitivity: Sensitivity;
  placement: Placement;
  /** Pause after the last word before a spoken request fires. */
  voiceDelayMs: number;
  /** Only English: all names, requests and phrases are read in English. */
  voiceLang: 'en-US' | 'en-GB';
  /** 'device' never sends audio anywhere. 'cloud' allows the browser's online recogniser. */
  voiceEngine: 'device' | 'cloud';
  meeting: { people: number; hourly: number; currency: string };
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  gestures: true,
  voice: false,
  sounds: false,
  volume: 0.6,
  monitor: true,
  sensitivity: 'normal',
  placement: 'auto',
  voiceDelayMs: 700,
  voiceLang: 'en-US',
  voiceEngine: 'device',
  meeting: { people: 6, hourly: 85, currency: '€' },
};

/** Per-reaction changes the user made to shipped memes, keyed by reaction id. */
export interface ReactionOverride {
  enabled?: boolean;
  gesture?: string | null;
  phrases?: string[];
  captions?: string[];
  /** The user's own picture for a shipped meme. */
  media?: import('../core/types.ts').MediaRef;
  sound?: import('../core/types.ts').MediaRef | null;
  layout?: import('../core/types.ts').Layout;
  durationMs?: number;
}
export type Overrides = Record<string, ReactionOverride>;

/** The user's resting face, see core/baseline.ts. */
export interface StoredBaseline {
  version: 1;
  made: string;
  samples: number;
  mean: Record<string, number>;
  sigma: Record<string, number>;
}
