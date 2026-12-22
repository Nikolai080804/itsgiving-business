/**
 * The page's side of the engine, for an engine that runs on the same page. The frame code is the one
 * from meeting pages; only the link differs: messages go to an object instead of an iframe.
 */
import type { Engine } from '../../../engine/engine.ts';
import { EngineLink } from '../../../page/engine-link.ts';
import type { EngineMessage, HookMessage } from '../../../shared/protocol.ts';

const REPLY_TIMEOUT_MS = 500;

type Result = Extract<EngineMessage, { igb: 'result' }>;

export class LocalLink extends EngineLink {
  #engine: Engine | null = null;
  #up = false;
  #lastId = 0;
  #waiting = new Map<number, (reply: Result | null) => void>();

  attach(engine: Engine): void {
    this.#engine = engine;
  }

  override get ready(): boolean {
    return this.#up;
  }

  override forget(): void {
    this.#up = false;
  }

  override send(message: HookMessage): boolean {
    this.#engine?.receive(message);
    return this.#engine !== null;
  }

  override ask(bitmap: ImageBitmap, o: { compose: boolean; gestures: boolean; selfView: boolean }): Promise<Result | null> {
    return new Promise((resolve) => {
      const id = ++this.#lastId;
      const done = (reply: Result | null) => {
        clearTimeout(timer);
        this.#waiting.delete(id);
        resolve(reply);
      };
      const timer = setTimeout(() => done(null), REPLY_TIMEOUT_MS);
      this.#waiting.set(id, done);
      if (!this.send({ igb: 'frame', id, bitmap, ...o, pageError: null })) {
        bitmap.close();
        done(null);
      }
    });
  }

  deliver(message: EngineMessage): void {
    switch (message.igb) {
      case 'ready':
        this.#up = true;
        this.onReady();
        break;
      case 'result': {
        const done = this.#waiting.get(message.id);
        if (done) done(message);
        else message.bitmap?.close();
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
  }

  close(): void {
    this.#engine = null;
    this.#up = false;
    for (const done of [...this.#waiting.values()]) done(null);
  }
}
