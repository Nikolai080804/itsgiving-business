// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), extension/engine.js.
/**
 * One camera picture after the other: look for a gesture, see what is due, draw it, answer.
 *
 * Rule one: every picture that comes in is closed here exactly once, and every one that goes out is
 * handed over or closed. A few leaked pictures a second use up the memory of the tab.
 */
import type { Library } from '../core/merge.ts';
import type { Picker } from '../core/picker.ts';
import type { Anchors, EngineMessage, HookMessage } from '../shared/protocol.ts';
import type { Settings } from '../shared/settings.ts';
import type { Director } from './director.ts';
import type { ActiveScene, Renderer } from './draw/types.ts';
import { gapWhileDrawing, pauseFor, type Parts } from './pace.ts';
import type { Show } from './show.ts';
import type { Sight } from './sight.ts';

type FrameMessage = Extract<HookMessage, { igb: 'frame' }>;

export interface FrameParts {
  sight: Sight;
  renderer: Renderer;
  director: Director;
  show: Show;
  picker: Picker;
  settings(): Settings;
  library(): Library;
  /** False while loading and when everything is switched off. */
  on(): boolean;
  now(): number;
  /** Starts what the speaker asked for, if anything. */
  listen(now: number): void;
  /** The first picture after a while without any. */
  onCamera(now: number): void;
  /** Returns false when the message could not be handed over. Never throws. */
  send(message: EngineMessage, transfer: Transferable[]): boolean;
  fail(error: unknown): void;
}

/** While loading or switched off. */
const PAUSE_OFF_MS = 500;
/** While only speech, or only the popup, can start something. */
const PAUSE_SPEECH_MS = 150;
const PAUSE_POPUP_MS = 250;
/** No picture for this long: the camera is off. */
const CAMERA_GONE_MS = 2500;

export class Frames {
  #o: FrameParts;
  #lastAt = -Infinity;
  #lastMaskAt = -Infinity;
  #pageError: string | null = null;
  /** A pose that fired while something else was still showing. Starts afterwards if it is still held. */
  #waiting: string | null = null;

  constructor(parts: FrameParts) {
    this.#o = parts;
  }

  /** Whether a camera is sending pictures. */
  get live(): boolean {
    return this.#o.now() - this.#lastAt < CAMERA_GONE_MS;
  }

  forgetPose(): void {
    this.#waiting = null;
  }

  take(message: FrameMessage): void {
    const { id, bitmap } = message;
    let answered = false;
    try {
      const { active, picture, scenes, anchors } = this.#answer(message);
      const pauseMs = active ? undefined : this.#pause();
      answered = this.#o.send(
        { igb: 'result', id, active, ...(picture && { bitmap: picture }), ...(pauseMs && { pauseMs }) },
        picture ? [picture] : [],
      );
      if (!answered) picture?.close();
      // The picture for the call has gone out: the one for the user's own preview must not hold it up.
      if (answered && picture && message.selfView) this.#selfView(bitmap, scenes, anchors);
    } catch (error) {
      this.#o.fail(error);
    } finally {
      if (!answered) this.#o.send({ igb: 'result', id, active: null }, []);
      bitmap.close();
    }
  }

  #answer(message: FrameMessage): { active: string | null; picture?: ImageBitmap; scenes: ActiveScene[]; anchors: Anchors } {
    const { director, listen, now: clock, on, onCamera, sight } = this.#o;
    const now = clock();
    const wasAway = !this.live;
    this.#lastAt = now;
    if (wasAway) onCamera(now);
    if (message.pageError !== this.#pageError) {
      this.#pageError = message.pageError;
      if (message.pageError) this.#o.fail(`page: ${message.pageError}`);
    }
    const anchors = sight.anchors(now);
    if (!on()) return { active: null, scenes: [], anchors };

    this.#look(message, now);
    listen(now);
    const running = director.active(now);
    const scenes = running ? [running] : [];
    const active = director.activeId(now);
    if (!active && this.#lastMaskAt > -Infinity) {
      // The cut-out person is only good for the showing it was made for.
      this.#lastMaskAt = -Infinity;
      this.#o.renderer.setMask(null, 0, 0);
    }
    if (!message.compose || !active) return { active, scenes, anchors };
    const fresh = sight.anchors(now);
    return { active, scenes, anchors: fresh, picture: this.#compose(message.bitmap, scenes, fresh, now) };
  }

  #compose(bitmap: ImageBitmap, scenes: ActiveScene[], anchors: Anchors, now: number): ImageBitmap {
    const { renderer, sight, show } = this.#o;
    try {
      if (renderer.needsPerson(scenes) && now - this.#lastMaskAt >= gapWhileDrawing(sight.averageMs, true)) {
        this.#lastMaskAt = now;
        const found = sight.person(bitmap, now, (data, width, height) => renderer.setMask(data, width, height, now));
        if (!found) renderer.setMask(null, 0, 0);
      }
      return renderer.compose(bitmap, scenes, anchors);
    } catch (error) {
      show.stop(); // it would fail again on every frame
      throw error;
    }
  }

  /** The renderer turns picture and anchors round itself. */
  #selfView(bitmap: ImageBitmap, scenes: ActiveScene[], anchors: Anchors): void {
    const { fail, renderer, send } = this.#o;
    let picture: ImageBitmap | null = null;
    try {
      picture = renderer.composeMirrored(bitmap, scenes, anchors);
    } catch (error) {
      fail(error);
    }
    // null tells the page to stop waiting and turn the preview round instead
    const sent = send({ igb: 'self-view', bitmap: picture }, picture ? [picture] : []);
    if (!sent) picture?.close();
  }

  #look(message: FrameMessage, now: number): void {
    const { director, library, picker, settings, show, sight } = this.#o;
    const read = settings().gestures && message.gestures;
    const result = sight.look(message.bitmap, now, { read, follow: this.#follows(), drawing: message.compose });
    if (!result.read) return;
    director.hold(result.held, now);
    if (result.fired) this.#waiting = result.fired;
    if (this.#waiting !== result.held) this.#waiting = null;
    if (!this.#waiting || show.loading) return;
    const reactions = library().byGesture.get(this.#waiting) ?? [];
    if (!director.free(now, reactions.map((one) => one.id))) return;
    const reaction = picker.turn(this.#waiting, reactions);
    this.#waiting = null;
    if (reaction) void show.reaction(reaction, 'gesture');
  }

  /** What the picture on screen hangs on. */
  #follows(): Omit<Parts, 'body'> | null {
    return this.#o.director.current ? { face: true, hands: false } : null;
  }

  /** How long the page may wait before the next picture. Undefined keeps its own rhythm. */
  #pause(): number | undefined {
    const { now, on, settings, sight } = this.#o;
    if (!on()) return PAUSE_OFF_MS;
    if (!settings().gestures) return settings().voice ? PAUSE_SPEECH_MS : PAUSE_POPUP_MS;
    return sight.state === 'ready' ? pauseFor(sight.averageMs, sight.attentive(now())) : PAUSE_SPEECH_MS;
  }
}
