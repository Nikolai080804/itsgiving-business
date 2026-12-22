/**
 * Messages between the three parts:
 *
 *   stage  (page, MAIN world)      owns camera, mic and drawing
 *   engine (extension iframe)      sees, decides, loads media
 *   bridge (page, isolated world)  connects the two and listens to speech
 *
 * Stage and engine talk over one MessagePort. Popup, studio and shortcuts talk
 * to the engine through chrome.runtime messages (see RuntimeMessage).
 */
import type { EffectId, Layout } from '../core/types.ts';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where things are in the picture, 0..1 of the video, unmirrored. */
export interface Anchors {
  ts: number;
  face: Box | null;
  /** Tip of the first index finger. */
  index: { x: number; y: number } | null;
  /** Both palms, for effects that come out of the hands. */
  palms: { x: number; y: number }[];
}

export interface MemeContent {
  type: 'meme';
  /** One bitmap for stills, several for GIFs. */
  frames: ImageBitmap[];
  /** Milliseconds per frame, same length as frames. */
  delays: number[];
  caption: string;
}

export interface QuoteContent {
  type: 'quote';
  portrait: ImageBitmap;
  text: string;
  name: string;
  /** "Bundestag, 2017" or "Bundestag, 2017, translated". */
  source: string;
}

export interface EffectContent {
  type: 'effect';
  effect: EffectId;
  /** Text for breaking-news, numbers for meeting-cost, empty otherwise. */
  params: Record<string, string | number>;
}

export type ShowContent = MemeContent | QuoteContent | EffectContent;

export interface ShowSpec {
  /** Unique per showing. */
  showId: number;
  reactionId: string;
  layout: Layout;
  content: ShowContent;
  /** The stage removes it by itself after this time unless `hide` comes first. */
  maxMs: number;
}

export interface SoundData {
  /** Mono PCM. */
  pcm: Float32Array;
  rate: number;
}

export interface BingoState {
  words: string[];
  hit: boolean[];
  /** Index list of the completed line, null while running. */
  line: number[] | null;
}

export type StageToEngine =
  | { t: 'video'; live: boolean; w: number; h: number }
  | { t: 'audio'; mode: 'mixed' | 'raw' | 'none' }
  | { t: 'frame'; bitmap: ImageBitmap; ts: number }
  | { t: 'ended'; showId: number }
  | { t: 'error'; where: string; message: string };

export type EngineToStage =
  | { t: 'ready'; fonts: { family: string; data: ArrayBuffer; weight: string }[] }
  | { t: 'config'; active: boolean; detectFps: number; sounds: boolean; volume: number; monitor: boolean }
  | { t: 'anchors'; anchors: Anchors }
  | { t: 'show'; spec: ShowSpec }
  | { t: 'hide'; showId?: number }
  | { t: 'sound'; sound: SoundData }
  | { t: 'bingo'; state: BingoState | null };

/** What the engine tells popup and studio. */
export interface EngineStatus {
  tabTitle: string;
  host: string;
  video: 'live' | 'waiting';
  audio: 'mixed' | 'raw' | 'none';
  detector: 'loading' | 'ready' | 'failed';
  voice: VoiceStatus;
  gesture: string | null;
  lastShown: string | null;
  detectMs: number;
}

export type VoiceStatus =
  | { state: 'off' }
  | { state: 'listening'; where: 'device' | 'cloud' }
  | { state: 'needs-language-pack' }
  | { state: 'blocked'; reason: string }
  | { state: 'unsupported' };

export type RuntimeMessage =
  /** Popup or studio asks every engine for its status. Engines answer with 'status'. */
  | { m: 'status?' }
  | { m: 'status'; status: EngineStatus }
  | { m: 'fire'; reactionId: string }
  | { m: 'fire-quote'; personId: string; quoteId?: string }
  | { m: 'random' }
  | { m: 'clear' }
  /** Bridge to engine: speech. `final` once the recogniser has settled on the words. */
  | { m: 'heard'; text: string; final: boolean }
  | { m: 'voice-status'; status: VoiceStatus }
  | { m: 'library-changed' };

/** First message on window that hands the port to the stage. */
export const STAGE_HANDSHAKE = 'igb:stage-port';
export const ENGINE_HANDSHAKE = 'igb:engine-port';
