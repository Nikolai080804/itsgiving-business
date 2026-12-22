/** Type a sentence and see what saying it would do. Uses the same reader as a call. */
import { useMemo, useState } from 'preact/hooks';
import type { Settings } from '../../../shared/settings.ts';
import { IntentReader, type Intent } from '../../../voice/intents.ts';
import { Button, Field } from '../../components/controls.tsx';
import type { Library } from '../../lib/library.ts';

export function intentOf(sentence: string, library: Library, delayMs: number): Intent | null {
  const reader = new IntentReader({ people: library.people, reactions: library.reactions, requestPhrases: library.pack.requestPhrases, delayMs });
  reader.hear(sentence, true, 1000);
  return reader.tick(1000 + delayMs);
}

export function outcome(intent: Intent | null, library: Library): string {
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

export function SpeechTest({ library, settings, onSay }: { library: Library; settings: Settings; onSay: ((text: string) => void) | null }) {
  const person = library.people.find((p) => p.enabled)?.name ?? 'Christian Lindner';
  const example = `What would ${person} say right now?`;
  const [sentence, setSentence] = useState('');
  const [tested, setTested] = useState<string | null>(null);
  const result = useMemo(() => tested && outcome(intentOf(tested, library, settings.voiceDelayMs), library), [tested, library, settings.voiceDelayMs]);
  const test = () => {
    const text = sentence.trim() || example;
    setSentence(text);
    setTested(text);
    onSay?.(text);
  };
  return (
    <div class="speech-test">
      <Field label="Speech test" hint={onSay ? 'Type what you would say. It appears in the picture above.' : 'Type what you would say. Start the camera to see it in the picture.'}>
        {(id, note) => (
          <div class="with-button">
            <input
              id={id}
              class="os-feld"
              placeholder={example}
              maxLength={200}
              value={sentence}
              aria-describedby={note}
              onInput={(e) => setSentence(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') test();
              }}
            />
            <Button onClick={test}>Test it</Button>
          </div>
        )}
      </Field>
      <p class="os-text-klein speech-result" role="status">
        {result}
      </p>
    </div>
  );
}
