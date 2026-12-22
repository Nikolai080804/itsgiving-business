import type { Character, Quote } from '../core/types.ts';
import { normalize, stem } from './normalize.ts';

const stems = (text: string): string[] => normalize(text).split(' ').filter(Boolean).map(stem);

function overlap(quote: Quote, context: Set<string>): number {
  return quote.fits.filter((topic) => {
    const words = stems(topic);
    return words.length > 0 && words.every((w) => context.has(w));
  }).length;
}

/**
 * Best match between the topics of the quote and what was just said. Ties and
 * sentences without a topic go to the quote that was shown longest ago.
 *
 * @param recent ids of quotes already shown, oldest first. Ids of other characters are fine.
 */
export function pickQuote(character: Character, context: string, recent: string[]): Quote {
  const lastShown = Math.max(-1, ...character.quotes.map((q) => recent.lastIndexOf(q.id)));
  const fresh = character.quotes.filter((q) => lastShown < 0 || recent.lastIndexOf(q.id) !== lastShown);
  const said = new Set(stems(context));

  let best: { quote: Quote; fit: number; age: number } | null = null;
  for (const quote of fresh.length > 0 ? fresh : character.quotes) {
    const fit = overlap(quote, said);
    const age = recent.lastIndexOf(quote.id);
    if (!best || fit > best.fit || (fit === best.fit && age < best.age)) best = { quote, fit, age };
  }
  if (!best) throw new Error(`${character.id} has no quotes`);
  return best.quote;
}
