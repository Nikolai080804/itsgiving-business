import type { EffectId, Layout } from '../../core/types.ts';
import type { Anchors } from '../../shared/protocol.ts';

/** What can be on screen. Built by the director, drawn by the renderer. */
export type Scene = MemeScene | FilmScene | EffectScene;

export interface MemeScene {
  type: 'meme';
  layout: Layout;
  /** One bitmap for stills, several for GIFs, none when the caption alone is the meme. Owned by the media cache: never close them here. */
  frames: ImageBitmap[];
  /** Milliseconds per frame, same length as frames. */
  delays: number[];
  /** Already chosen. "a|b" goes along the top and the bottom. */
  caption: string;
  /** Share of the picture's height that one caption may take. */
  captionRoom: number;
}

/** The camera picture as a scene from a film, with a line as the subtitle. */
export interface FilmScene {
  type: 'film';
  text: string;
  name: string;
  /** "Wall Street, 1987". */
  film: string;
}

/** 'film' is a scene of its own. */
export type DrawnEffect = Exclude<EffectId, 'film'>;

export interface EffectScene {
  type: 'effect';
  effect: DrawnEffect;
  /** meeting-cost: people, hourly, currency, startedAt (ms ago the call began). */
  params: Record<string, string | number>;
  /** Whatever an effect must remember between frames, e.g. where a card was put. Starts empty. */
  memory: Record<string, unknown>;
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
  /** The person as a flat shape in one colour, as seen `agoMs` ago. False without a mask. */
  drawShape(colour: string, agoMs: number, place: (ctx: OffscreenCanvasRenderingContext2D) => void): boolean;
  /** The camera picture again, enlarged around a point of this pass. */
  drawZoomed(scale: number, x: number, y: number): void;
}

export interface Renderer {
  /** Fonts must be loaded before the first draw. */
  init(): Promise<void>;
  /** True when one of the scenes needs the person mask. */
  needsPerson(scenes: ActiveScene[]): boolean;
  /** mask: confidence per pixel, 1 = person, or null. */
  setMask(data: Float32Array | null, width: number, height: number, now?: number): void;
  /** The picture for the call. Does not close `frame`. */
  compose(frame: ImageBitmap | OffscreenCanvas, scenes: ActiveScene[], anchors: Anchors): ImageBitmap;
  /** The picture for the user's own preview, drawn on the mirror image. Call after `compose` for the same frame. */
  composeMirrored(frame: ImageBitmap | OffscreenCanvas, scenes: ActiveScene[], anchors: Anchors): ImageBitmap;
}
