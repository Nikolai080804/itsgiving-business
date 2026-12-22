// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), extension/hook.js.
import { ENGINE_FRAME_ID, type EngineMessage, type HookMessage } from '../shared/protocol.ts';
import { fail, state } from './state.ts';

const REPLY_TIMEOUT_MS = 300; // engine silent this long: use the plain frame

type Result = Extract<EngineMessage, { igb: 'result' }>;

/** The page's side of the conversation with the engine frame. */
export class EngineLink {
  #engine: { window: Window; origin: string } | null = null;
  #nextId = 1;
  #pending = new Map<number, (reply: Result) => void>();

  onReady: () => void = () => {};
  onSelfView: (bitmap: ImageBitmap | null) => void = (bitmap) => bitmap?.close();
  onSound: (sound: Extract<EngineMessage, { igb: 'sound' }>) => void = () => {};
  onSilence: () => void = () => {};

  constructor() {
    addEventListener('message', (event) => this.#receive(event));
  }

  get ready(): boolean {
    return this.#engine !== null;
  }

  forget(): void {
    this.#engine = null;
    state.engine = 'waiting';
  }

  send(message: HookMessage): boolean {
    const target = this.#engine?.window ?? this.#window();
    if (!target) return false;
    // '*' only before the engine has answered; hello, stop and mic carry nothing private.
    target.postMessage(message, this.#engine?.origin ?? '*');
    return true;
  }

  /** Sends one frame. Resolves with the reply, or null when the engine does not answer in time. */
  ask(bitmap: ImageBitmap, o: { compose: boolean; gestures: boolean; selfView: boolean }): Promise<Result | null> {
    return new Promise((resolve) => {
      const engine = this.#engine;
      if (!engine || this.#window() !== engine.window) {
        this.forget(); // frame removed or reloaded
        bitmap.close();
        resolve(null);
        return;
      }
      const id = this.#nextId++;
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        state.timeouts++;
        resolve(null);
      }, REPLY_TIMEOUT_MS);
      this.#pending.set(id, (reply) => {
        clearTimeout(timer);
        resolve(reply);
      });
      const message: HookMessage = { igb: 'frame', id, bitmap, ...o, pageError: state.lastError };
      engine.window.postMessage(message, engine.origin, [bitmap]);
    });
  }

  #window(): Window | null {
    const frame = document.getElementById(ENGINE_FRAME_ID);
    return frame instanceof HTMLIFrameElement ? frame.contentWindow : null;
  }

  #receive(event: MessageEvent): void {
    const message = event.data as EngineMessage | undefined;
    if (!message?.igb || event.source !== this.#window()) return;
    if (!event.origin.startsWith('chrome-extension://')) return; // before it loads, the frame is the page itself
    try {
      switch (message.igb) {
        case 'ready':
          this.#engine = { window: event.source as Window, origin: event.origin };
          state.engine = 'ready';
          this.onReady();
          break;
        case 'result': {
          const resolve = this.#pending.get(message.id);
          this.#pending.delete(message.id);
          if (resolve) resolve(message);
          else message.bitmap?.close(); // too late, free the picture
          break;
        }
        case 'self-view':
          this.onSelfView(message.bitmap);
          break;
        case 'sound':
          this.onSound(message);
          break;
        case 'silence':
          this.onSilence();
          break;
      }
    } catch (error) {
      fail(error);
    }
  }
}
