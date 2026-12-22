/**
 * Shared vocabulary of the extension. Pure types and constants, no browser APIs.
 *
 * Coordinates: everything the detector reports is in pixels of the detection
 * frame, unmirrored, origin top left. Anchors sent to the stage are normalised
 * to 0..1 so they fit the full-size video.
 */

export interface Pt {
  x: number;
  y: number;
}

/** MediaPipe's built-in hand shapes. 'None' means a hand is there but matches no shape. */
export type HandShape =
  | 'None'
  | 'Closed_Fist'
  | 'Open_Palm'
  | 'Pointing_Up'
  | 'Thumb_Down'
  | 'Thumb_Up'
  | 'Victory'
  | 'ILoveYou';

export interface RawHand {
  /** 21 landmarks, MediaPipe order (0 wrist, 4 thumb tip, 8 index tip, 12 middle tip, 16 ring tip, 20 pinky tip). */
  pts: Pt[];
  side: 'Left' | 'Right';
  shape: HandShape;
  shapeScore: number;
}

export interface RawFace {
  /** 478 landmarks. */
  pts: Pt[];
  /** 52 blendshapes, name to 0..1. */
  shapes: Record<string, number>;
}

export interface RawBody {
  /** 33 landmarks. 11/12 shoulders, 13/14 elbows, 15/16 wrists. */
  pts: Pt[];
  visibility: number[];
}

/** Everything MediaPipe saw in one camera frame. */
export interface RawFrame {
  /** Milliseconds, strictly increasing. */
  ts: number;
  w: number;
  h: number;
  face: RawFace | null;
  hands: RawHand[];
  body: RawBody | null;
}

export type Sensitivity = 'calm' | 'normal' | 'lively';

/** Where a meme goes. 'auto' lets each meme use its own default. */
export type Placement = 'auto' | 'face' | 'side';
export type Layout = 'face' | 'side' | 'lower' | 'full';

export type EffectId =
  | 'money-rain'
  | 'air-chart'
  | 'breaking-news'
  | 'bcg-matrix'
  | 'meeting-cost'
  | 'im-out';

export interface CaptionBox {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Text colour, default black on a blank area. */
  color?: string;
}

export interface MediaRef {
  /** 'pack' = file shipped in the extension under pack/, 'user' = blob in IndexedDB. */
  store: 'pack' | 'user';
  /** File name below pack/media (or pack/sounds), or the IndexedDB key. */
  key: string;
}

export interface Credit {
  author: string;
  license: string;
  licenseUrl?: string;
  sourceUrl?: string;
}

interface ReactionBase {
  id: string;
  title: string;
  /** Gesture that fires it, null when it is speech only. */
  gesture: string | null;
  /** Spoken phrases that fire it, lower case. */
  phrases: string[];
  /** Sound played with it, null for silent. */
  sound: MediaRef | null;
  layout: Layout;
  /** How long it stays when nobody holds the pose. */
  durationMs: number;
  enabled: boolean;
  origin: 'pack' | 'user';
  credit?: Credit;
}

export interface MemeReaction extends ReactionBase {
  kind: 'meme';
  media: MediaRef;
  /** One is picked at random, never the same twice in a row. Empty = no caption. "a|b" fills two boxes. */
  captions: string[];
  /** Blank areas of the picture that take the caption, 0..1 of the image. Without them it goes on top. */
  captionBoxes?: CaptionBox[];
}

export interface EffectReaction extends ReactionBase {
  kind: 'effect';
  effect: EffectId;
}

export type Reaction = MemeReaction | EffectReaction;

export interface Quote {
  id: string;
  /** English text shown on the card. */
  text: string;
  /** Wording in the original language when `translated`. */
  original?: string;
  translated: boolean;
  year: string;
  occasion: string;
  sourceUrl: string;
  /** Topic words that make this quote the better pick, e.g. 'budget', 'delay'. */
  fits: string[];
}

export interface Person {
  id: string;
  name: string;
  role: string;
  portrait: MediaRef;
  credit: Credit;
  /** Spellings a speech recogniser may output. Lower case. */
  aliases: string[];
  /** Aliases that are also normal words. Only valid inside a request phrase. */
  riskyAliases: string[];
  quotes: Quote[];
  enabled: boolean;
}

export interface SoundItem {
  id: string;
  title: string;
  media: MediaRef;
  durationMs: number;
  origin: 'pack' | 'user';
  credit?: Credit;
}

/** pack.json, built by scripts/build.mjs from pack/ and, if present, the local folder. */
export interface Pack {
  version: 1;
  reactions: Reaction[];
  people: Person[];
  sounds: SoundItem[];
  requestPhrases: string[];
  buzzwords: string[];
}
