/** Keeps the bill pictures and the graphics card's canvas, opened when the first party starts. */
import type { ResolveUrl } from '../fonts.ts';
import { Stage } from './stage.ts';
import { loadBills, type BillTextures } from './textures.ts';

export class Till {
  #textures: BillTextures | null = null;
  #stage: Stage | null = null;
  #tried = false;
  readonly #slowIsFine: boolean;

  constructor(slowIsFine = false) {
    this.#slowIsFine = slowIsFine;
  }

  async load(resolveUrl: ResolveUrl): Promise<void> {
    this.#textures = await loadBills(resolveUrl);
  }

  get textures(): BillTextures | null {
    return this.#textures;
  }

  /** Null without a graphics card. Then the party is drawn in a simpler way, see plain.ts. */
  stage(): Stage | null {
    if (this.#stage?.lost) {
      // The browser takes the card away under pressure. One new try, it often works again.
      this.#stage = null;
      this.#tried = false;
    }
    if (this.#tried || !this.#textures) return this.#stage;
    this.#tried = true;
    try {
      this.#stage = Stage.open(this.#textures, this.#slowIsFine);
    } catch (error) {
      console.warn(`[party] drawn without the graphics card: ${String(error)}`);
    }
    return this.#stage;
  }

  newFrame(): void {
    this.#stage?.newFrame();
  }
}
