/**
 * Messages between the parts:
 *
 *   hook   (page, MAIN world)      owns camera and mic tracks, never draws
 *   engine (extension iframe)      sees, decides, draws, loads media
 *   bridge (page, isolated world)  inserts the iframe, listens to speech
 *
 * Hook and engine use window.postMessage and check origins. Bridge and engine
 * share a private MessagePort, so transcripts never reach the page. Popup,
 * studio and shortcuts use chrome.runtime messages.
 */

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

export const ENGINE_FRAME_ID = 'igb-engine';

/** Hook to engine. */
export type HookMessage =
  | { igb: 'hello' }
  | {
      igb: 'frame';
      id: number;
      bitmap: ImageBitmap;
      /** Draw the running overlay on this frame and send it back. */
      compose: boolean;
      /** False when the site has already processed the picture: draw, but do not read gestures from it. */
      gestures: boolean;
      /** Also send a second picture for the user's own mirrored preview. */
      selfView: boolean;
      pageError: string | null;
    }
  | { igb: 'stop' }
  | { igb: 'mic'; mode: MicMode };

/** Engine to hook. */
export type EngineMessage =
  | { igb: 'ready' }
  | {
      igb: 'result';
      id: number;
      /** Id of what is on screen, null when the camera should pass through. */
      active: string | null;
      bitmap?: ImageBitmap;
      /** Ask again only after this time. Sent while loading or switched off. */
      pauseMs?: number;
    }
  | { igb: 'self-view'; bitmap: ImageBitmap | null }
  | { igb: 'sound'; pcm: Float32Array<ArrayBuffer>; rate: number; gain: number; monitor: boolean }
  | { igb: 'silence' };

/** Bridge to hook, on the same window. Decides whether the mic is wrapped at the next getUserMedia. */
export interface MicPolicyMessage {
  igb: 'mic-policy';
  wrap: boolean;
}

/** 'mixed' = our sounds can reach the call, 'raw' = mic untouched, 'none' = no mic asked for yet. */
export type MicMode = 'mixed' | 'raw' | 'none';

/** Bridge to engine, over the private port. */
export type BridgeMessage =
  | { b: 'heard'; text: string; final: boolean }
  | { b: 'voice-status'; status: VoiceStatus }
  | { b: 'page'; host: string; title: string };

/** Engine to bridge, over the private port. */
export type BridgeCommand =
  | { b: 'listen'; lang: string; engine: 'device' | 'cloud'; hints: string[] }
  | { b: 'quiet' };

export type VoiceStatus =
  | { state: 'off' }
  | { state: 'listening'; where: 'device' | 'cloud' }
  | { state: 'needs-language-pack' }
  | { state: 'installing' }
  | { state: 'blocked'; reason: string }
  | { state: 'unsupported' };

export interface BingoState {
  words: string[];
  hit: boolean[];
  /** Index list of the completed line, null while running. */
  line: number[] | null;
}

/** What the engine tells popup and studio. */
export interface EngineStatus {
  title: string;
  host: string;
  video: 'live' | 'waiting';
  mic: MicMode;
  detector: 'idle' | 'loading' | 'ready' | 'failed';
  voice: VoiceStatus;
  /** Gesture being held right now and how far its hold time has run, 0..1. */
  gesture: { id: string; progress: number } | null;
  lastShown: { id: string; title: string; at: number } | null;
  /** Last words the recogniser heard. In memory only. */
  lastHeard: string;
  detectMs: number;
  error: string | null;
}

/** chrome.runtime messages. Every engine receives them, only visible tabs with a live camera act. */
export type RuntimeMessage =
  /** Answered with an EngineStatus. */
  | { m: 'status?' }
  /** To one tab. The bridge answers with true when it is connected to this version of the extension. */
  | { m: 'here?' }
  | { m: 'fire'; reactionId: string }
  | { m: 'fire-quote'; personId: string; quoteId?: string }
  | { m: 'random' }
  | { m: 'clear' }
  /** Uploads or overrides changed: reload the library. */
  | { m: 'library-changed' };
