/** What a sentence would do, in words. Uses the same reader as a call. */
import type { Character, Pack, Reaction } from '../../../core/types.ts';
import { IntentReader, type Intent } from '../../../voice/intents.ts';

interface Known {
  characters: Character[];
  reactions: Reaction[];
  pack: Pick<Pack, 'requestPhrases'>;
}

export function intentOf(sentence: string, library: Known, delayMs: number): Intent | null {
  const reader = new IntentReader({ characters: library.characters, reactions: library.reactions, requestPhrases: library.pack.requestPhrases, delayMs });
  reader.hear(sentence, true, 1000);
  return reader.tick(1000 + delayMs);
}

export function outcome(intent: Intent | null, library: Known): string {
  if (!intent) return 'Nothing happens. A quote needs a question with a character in it, a meme needs one of its phrases.';
  switch (intent.kind) {
    case 'quote':
      return `Shows a quote by ${library.characters.find((c) => c.id === intent.characterId)?.name ?? intent.characterId}.`;
    case 'reaction':
      return `Shows "${library.reactions.find((r) => r.id === intent.reactionId)?.title ?? intent.reactionId}".`;
  }
}
