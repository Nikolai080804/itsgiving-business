import type { CaptionBox, EffectId, Layout } from '../../core/types.ts';
import type { Anchors, BingoState } from '../../shared/protocol.ts';

/** What can be on screen. Built by the director, drawn by the renderer. */
export type Scene = MemeScene | QuoteScene | EffectScene | BingoScene;

export interface MemeScene {
  type: 'meme';
  layout: Layout;
  /** One bitmap for stills, several for GIFs. Owned by the media cache: never close them here. */
  frames: ImageBitmap[];
  /** Milliseconds per frame, same length as frames. */
  delays: number[];
  /** Already chosen. "a|b" fills two boxes. */
  caption: string;
  captionBoxes: CaptionBox[];
}

export interface QuoteScene {
  type: 'quote';
  portrait: ImageBitmap;
  text: string;
  name: string;
  /** "Bundestag, 2017" or "Bundestag, 2017, translated". */
  source: string;
}

export interface EffectScene {
  type: 'effect';
  effect: EffectId;
  /** breaking-news: headline. meeting-cost: people, hourly, currency, startedAt (ms ago the call began). */
  params: Record<string, string | number>;
  /** Whatever an effect must remember between frames, e.g. the drawn chart line. Starts empty. */
  memory: Record<string, unknown>;
}

export interface BingoScene {
  type: 'bingo';
  state: BingoState;
  /** Index of the square ticked last, for the highlight. */
  latest: number | null;
}

export interface ActiveScene {
  scene: Scene;
  /** Milliseconds since it appeared. */
  elapsed: number;
  /** Milliseconds until it goes, Infinity while a pose is held. */
  remaining: number;
  /** Same number for the whole showing, so both passes and all frames make the same random choices. */
  seed: number;
}

export interface DrawContext {
  ctx: OffscreenCanvasRenderingContext2D;
  w: number;
  h: number;
  /** 0..1 of the picture. Already mirrored when drawing the user's own mirrored preview. */
  anchors: Anchors;
  /** Puts the person back on top of what has been drawn. Does nothing without a mask. */
  drawPerson(): void;
  hasPerson: boolean;
}

export interface Renderer {
  /** Fonts must be loaded before the first draw. */
  init(): Promise<void>;
  /** True when one of the scenes needs the person mask. */
  needsPerson(scenes: ActiveScene[]): boolean;
  /** mask: confidence per pixel, 1 = person, or null. */
  setMask(data: Float32Array | null, width: number, height: number): void;
  /** The picture for the call. Does not close `frame`. */
  compose(frame: ImageBitmap | OffscreenCanvas, scenes: ActiveScene[], anchors: Anchors): ImageBitmap;
  /** The picture for the user's own preview, drawn on the mirror image. Call after `compose` for the same frame. */
  composeMirrored(frame: ImageBitmap | OffscreenCanvas, scenes: ActiveScene[], anchors: Anchors): ImageBitmap;
}
