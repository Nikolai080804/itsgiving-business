/**
 * Pictures and sounds, decoded and ready. Holds about 150 MB and drops what was not used for longest.
 *
 * Bitmaps are shared: the store and every showing hold a picture, and it is closed when the last of
 * them lets go. So neither a full store nor a library change can pull a picture away from a running meme.
 */
import type { MediaRef } from '../core/types.ts';
import type { Codec } from './decode.ts';

export type Shelf = 'media' | 'portraits' | 'sounds';

export class Picture {
  readonly frames: ImageBitmap[];
  readonly delays: number[];
  readonly bytes: number;
  /** True for the card that replaces a file that cannot be read. */
  readonly broken: boolean;
  #holders = 0;
  #closed = false;

  constructor(frames: ImageBitmap[], delays: number[], broken = false) {
    this.frames = frames;
    this.delays = delays;
    this.broken = broken;
    this.bytes = frames.reduce((sum, frame) => sum + frame.width * frame.height * 4, 0);
  }

  get closed(): boolean {
    return this.#closed;
  }

  hold(): this {
    this.#holders++;
    return this;
  }

  release(): void {
    if (--this.#holders > 0 || this.#closed) return;
    this.#closed = true;
    for (const frame of this.frames) frame.close();
  }
}

export interface MediaSources {
  codec: Codec;
  /** Address of a file in the extension. */
  url(path: string): string;
  /** A file the user added. */
  userFile(key: string): Promise<Blob | null>;
  onProblem(message: string): void;
  fetch?(url: string): Promise<Response>;
  budgetBytes?: number;
}

interface Entry {
  user: boolean;
  bytes: number;
  picture?: Picture;
  pcm?: Float32Array<ArrayBuffer>;
}

const BUDGET_BYTES = 150 * 1024 * 1024;

export class MediaStore {
  #from: MediaSources;
  /** Least recently used first. */
  #entries = new Map<string, Entry>();
  #loading = new Map<string, Promise<Entry>>();
  #bytes = 0;
  /** Goes up when the user's files change, so that a load that was under way is not kept. */
  #edition = 0;
  #closed = false;
  /** Set when preloading found no more room. */
  #full = false;

  constructor(from: MediaSources) {
    this.#from = from;
  }

  get bytes(): number {
    return this.#bytes;
  }

  /** Never fails: a file that cannot be read gives a card with the title. The caller must release() the picture. */
  picture(ref: MediaRef, title: string, shelf: 'media' | 'portraits' = 'media'): Promise<Picture> {
    return this.#picture(ref, title, shelf, true);
  }

  async #picture(ref: MediaRef, title: string, shelf: 'media' | 'portraits', makeRoom: boolean): Promise<Picture> {
    const decode = async (blob: Blob) => {
      const { frames, delays } = await this.#from.codec.picture(blob);
      return new Picture(frames, delays);
    };
    const card = () => new Picture([this.#from.codec.card(title)], [0], true);
    let picture: Picture;
    // The store may have let go of it between the end of loading and this line: load it again.
    do picture = (await this.#get(ref, shelf, decode, card, makeRoom)).picture!;
    while (picture.closed);
    return picture.hold();
  }

  /** Samples to keep reading from, never to transfer. Null when the file cannot be read. */
  async sound(ref: MediaRef): Promise<Float32Array<ArrayBuffer> | null> {
    const entry = await this.#get(ref, 'sounds', (blob) => this.#from.codec.sound(blob), () => null);
    return entry.pcm ?? null;
  }

  /** Decodes ahead in this order, one file at a time, until the store is full. */
  async preload(wanted: { ref: MediaRef; title: string; shelf: Shelf }[]): Promise<void> {
    const edition = this.#edition;
    this.#full = false;
    for (const { ref, title, shelf } of wanted) {
      if (edition !== this.#edition || this.#full) return;
      if (shelf === 'sounds') await this.sound(ref);
      else (await this.#picture(ref, title, shelf, false)).release();
    }
  }

  /** The user changed memes or sounds: read their files again next time. */
  forgetUserFiles(): void {
    this.#edition++;
    for (const [id, entry] of [...this.#entries]) if (entry.user) this.#drop(id);
    for (const id of [...this.#loading.keys()]) if (id.startsWith('user:')) this.#loading.delete(id);
  }

  close(): void {
    this.#closed = true;
    this.#edition++;
    this.#loading.clear();
    for (const id of [...this.#entries.keys()]) this.#drop(id);
  }

  get #budget(): number {
    return this.#from.budgetBytes ?? BUDGET_BYTES;
  }

  #get(
    ref: MediaRef,
    shelf: Shelf,
    decode: (blob: Blob) => Promise<Picture | Float32Array<ArrayBuffer>>,
    fallback: () => Picture | null,
    makeRoom = true,
  ): Promise<Entry> {
    const id = `${ref.store}:${shelf}/${ref.key}`;
    const known = this.#entries.get(id);
    if (known) {
      this.#entries.delete(id);
      this.#entries.set(id, known);
      return Promise.resolve(known);
    }
    const under = this.#loading.get(id);
    if (under) return under;
    const edition = this.#edition;
    const loading: Promise<Entry> = (async () => {
      let made: Picture | Float32Array<ArrayBuffer> | null;
      try {
        made = await decode(await this.#read(ref, shelf));
      } catch (error) {
        this.#from.onProblem(`${shelf}/${ref.key}: ${String(error)}`);
        made = fallback();
      }
      const entry: Entry =
        made instanceof Picture
          ? { user: ref.store === 'user', bytes: made.bytes, picture: made }
          : { user: ref.store === 'user', bytes: made?.byteLength ?? 0, pcm: made ?? undefined };
      const fits = this.#bytes + entry.bytes <= this.#budget;
      if (!makeRoom && !fits) this.#full = true;
      else if (!this.#closed && (edition === this.#edition || !entry.user)) this.#keep(id, entry);
      return entry;
    })();
    this.#loading.set(id, loading);
    void loading.finally(() => {
      if (this.#loading.get(id) === loading) this.#loading.delete(id);
    });
    return loading;
  }

  #keep(id: string, entry: Entry): void {
    entry.picture?.hold();
    this.#entries.set(id, entry);
    this.#bytes += entry.bytes;
    for (const old of [...this.#entries.keys()]) {
      if (this.#bytes <= this.#budget || old === id) break;
      this.#drop(old);
    }
  }

  #drop(id: string): void {
    const entry = this.#entries.get(id);
    if (!entry) return;
    this.#entries.delete(id);
    this.#bytes -= entry.bytes;
    entry.picture?.release();
  }

  async #read(ref: MediaRef, shelf: Shelf): Promise<Blob> {
    if (ref.store === 'user') {
      const blob = await this.#from.userFile(ref.key);
      if (!blob) throw new Error('file is missing');
      return blob;
    }
    const path = ref.key.split('/');
    if (path.includes('..')) throw new Error('not a file name');
    const url = this.#from.url(`pack/${shelf}/${path.map(encodeURIComponent).join('/')}`);
    const response = await (this.#from.fetch ?? fetch)(url);
    if (!response.ok) throw new Error(`status ${response.status}`);
    return response.blob();
  }
}
