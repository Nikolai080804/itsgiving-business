/** Turns a reaction or a quote into something the director can put on screen: pictures loaded, text chosen. */
import type { Picker } from '../core/picker.ts';
import type { Character, EffectReaction, Layout, MediaRef, Quote, Reaction } from '../core/types.ts';
import type { Settings } from '../shared/settings.ts';
import { quoteDuration, type Cause, type Showing } from './director.ts';
import type { MediaStore } from './media.ts';

/** Room for a caption when the picture says nothing else, share of its height. */
const CAPTION_ROOM = 0.36;

/** The picture an effect may bring along. Left out of the pack where the file is missing, see scripts/pack.mjs. */
export const pictureWith = (reaction: EffectReaction): MediaRef | null => (reaction as { media?: MediaRef }).media ?? null;

export interface CastParts {
  media: MediaStore;
  picker: Picker;
  settings(): Settings;
  /** Milliseconds since the call began. */
  callMs(): number;
}

export class Cast {
  #o: CastParts;

  constructor(parts: CastParts) {
    this.#o = parts;
  }

  /** Everything except 'film', which needs somebody to quote. */
  async reaction(reaction: Reaction, cause: Cause): Promise<Showing> {
    const base = {
      id: reaction.id,
      title: reaction.title,
      cause,
      durationMs: reaction.durationMs,
      sound: reaction.sound,
    };
    if (reaction.kind === 'effect') {
      if (reaction.effect === 'film') throw new Error('a film scene needs a line');
      const extra = pictureWith(reaction);
      const picture = extra && (await this.#o.media.picture(extra, reaction.title));
      const seen = picture && !picture.broken ? { frames: picture.frames, delays: picture.delays } : {};
      return {
        ...base,
        gesture: null, // an effect plays to its end, whatever the hands do
        scene: { type: 'effect', effect: reaction.effect, params: this.#params(reaction), memory: {}, ...seen },
        release: () => picture?.release(),
      };
    }
    const picture = reaction.media && (await this.#o.media.picture(reaction.media, reaction.title));
    const caption = this.#o.picker.caption(reaction.id, reaction.captions);
    return {
      ...base,
      gesture: cause === 'gesture' ? reaction.gesture : null,
      scene: {
        type: 'meme',
        layout: this.#layout(reaction.layout),
        frames: picture?.frames ?? [],
        delays: picture?.delays ?? [],
        // The card that stands in for a broken file already carries the title.
        caption: picture ? (picture.broken ? '' : caption) : caption || reaction.title,
        captionRoom: reaction.captionRoom ?? CAPTION_ROOM,
      },
      release: () => picture?.release(),
    };
  }

  /** `reaction` is the film effect: it gives the sound. */
  film(reaction: Reaction, { name, film, year }: Character, quote: Quote, cause: Cause): Showing {
    return {
      id: reaction.id,
      title: name,
      cause,
      durationMs: quoteDuration(quote.text),
      gesture: null,
      sound: reaction.sound,
      scene: { type: 'film', text: quote.text, name, film: `${film}, ${year}` },
      release: () => {},
    };
  }

  /** The user's choice between face and side. Memes made for the lower edge or the whole picture keep their place. */
  #layout(own: Layout): Layout {
    const { placement } = this.#o.settings();
    return placement !== 'auto' && (own === 'face' || own === 'side') ? placement : own;
  }

  #params(reaction: EffectReaction): Record<string, string | number> {
    if (reaction.effect !== 'meeting-cost') return {};
    const { people, hourly, currency } = this.#o.settings().meeting;
    return { people, hourly, currency, startedAt: this.#o.callMs() };
  }
}
