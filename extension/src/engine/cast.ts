/** Turns a reaction or a quote into something the director can put on screen: pictures loaded, text chosen. */
import type { Picker } from '../core/picker.ts';
import type { EffectReaction, Layout, Person, Quote, Reaction } from '../core/types.ts';
import type { Settings } from '../shared/settings.ts';
import { quoteDuration, type Cause, type Showing } from './director.ts';
import type { MediaStore } from './media.ts';

export interface CastParts {
  media: MediaStore;
  picker: Picker;
  settings(): Settings;
  /** Milliseconds since the call began. */
  callMs(): number;
}

/** For the news banner when nobody said a headline, for example when it was started from the popup. */
const HEADLINES = [
  'Meeting could have been an email, sources confirm',
  'Area man says "let\'s take this offline", never does',
  'Q4 numbers strong if you squint, says CFO',
  'Synergies found, nobody knows where',
  'Consultant borrows watch, charges to tell time',
] as const;

export class Cast {
  #o: CastParts;

  constructor(parts: CastParts) {
    this.#o = parts;
  }

  /** `headline` is what the speaker said for the news banner. */
  async reaction(reaction: Reaction, cause: Cause, headline = ''): Promise<Showing> {
    const base = {
      id: reaction.id,
      title: reaction.title,
      cause,
      durationMs: reaction.durationMs,
      sound: reaction.sound,
    };
    if (reaction.kind === 'effect') {
      return {
        ...base,
        gesture: null, // an effect plays to its end, whatever the hands do
        scene: { type: 'effect', effect: reaction.effect, params: this.#params(reaction, headline), memory: {} },
        release: () => {},
      };
    }
    const picture = await this.#o.media.picture(reaction.media, reaction.title);
    return {
      ...base,
      gesture: cause === 'gesture' ? reaction.gesture : null,
      scene: {
        type: 'meme',
        layout: this.#layout(reaction.layout),
        frames: picture.frames,
        delays: picture.delays,
        // The card that stands in for a broken file already carries the title.
        caption: picture.broken ? '' : this.#o.picker.caption(reaction.id, reaction.captions),
        captionBoxes: picture.broken ? [] : (reaction.captionBoxes ?? []),
      },
      release: () => picture.release(),
    };
  }

  async quote(person: Person, quote: Quote, cause: Cause): Promise<Showing> {
    const picture = await this.#o.media.picture(person.portrait, person.name, 'portraits');
    const source = [quote.occasion, quote.occasion.includes(quote.year) ? '' : quote.year, quote.translated ? 'translated' : ''];
    return {
      id: `quote:${person.id}`,
      title: person.name,
      cause,
      durationMs: quoteDuration(quote.text),
      gesture: null,
      sound: null,
      scene: {
        type: 'quote',
        portrait: picture.frames[0]!,
        text: quote.text,
        name: person.name,
        source: source.filter(Boolean).join(', '),
      },
      release: () => picture.release(),
    };
  }

  /** The user's choice between face and side. Memes made for the lower edge or the whole picture keep their place. */
  #layout(own: Layout): Layout {
    const { placement } = this.#o.settings();
    return placement !== 'auto' && (own === 'face' || own === 'side') ? placement : own;
  }

  #params(reaction: EffectReaction, headline: string): Record<string, string | number> {
    switch (reaction.effect) {
      case 'breaking-news':
        return { headline: headline || this.#o.picker.line('headline', HEADLINES) };
      case 'meeting-cost': {
        const { people, hourly, currency } = this.#o.settings().meeting;
        return { people, hourly, currency, startedAt: this.#o.callMs() };
      }
      default:
        return {};
    }
  }
}
