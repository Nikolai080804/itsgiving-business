/** What a sentence would do, in words. Uses the same reader as a call. */
import type { Pack, Person, Reaction } from '../../../core/types.ts';
import { IntentReader, type Intent } from '../../../voice/intents.ts';

interface Known {
  people: Person[];
  reactions: Reaction[];
  pack: Pick<Pack, 'requestPhrases'>;
}

export function intentOf(sentence: string, library: Known, delayMs: number): Intent | null {
  const reader = new IntentReader({ people: library.people, reactions: library.reactions, requestPhrases: library.pack.requestPhrases, delayMs });
  reader.hear(sentence, true, 1000);
  return reader.tick(1000 + delayMs);
}

export function outcome(intent: Intent | null, library: Known): string {
  if (!intent) return 'Nothing happens. A quote needs a question with a name in it, a meme needs one of its phrases.';
  switch (intent.kind) {
    case 'quote':
      return `Shows a quote by ${library.people.find((p) => p.id === intent.personId)?.name ?? intent.personId}.`;
    case 'reaction':
      return `Shows "${library.reactions.find((r) => r.id === intent.reactionId)?.title ?? intent.reactionId}".`;
    case 'headline':
      return `Shows the breaking news banner with "${intent.text}".`;
  }
}
