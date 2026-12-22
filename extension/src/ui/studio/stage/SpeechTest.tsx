/** Type a sentence and see what saying it would do. Uses the same reader as a call. */
import { useMemo, useState } from 'preact/hooks';
import type { Settings } from '../../../shared/settings.ts';
import { Button, Field } from '../../components/controls.tsx';
import type { Library } from '../../lib/library.ts';
import { intentOf, outcome } from './speech.ts';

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
