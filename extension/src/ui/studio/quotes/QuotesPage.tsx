import { useState } from 'preact/hooks';
import type { Character, Quote } from '../../../core/types.ts';
import { saveMutedCharacters } from '../../../shared/store.ts';
import { Switch } from '../../components/controls.tsx';
import { Icon } from '../../components/Icon.tsx';
import { toastError } from '../../components/toast.tsx';
import { PageHead, type PageProps } from '../page.tsx';

export function QuotesPage({ settings, change, library, reload }: PageProps) {
  const { characters } = library;
  const [chosenId, setChosenId] = useState(characters[0]?.id);
  const chosen = characters.find((c) => c.id === chosenId) ?? characters[0];

  const setEnabled = async (character: Character, on: boolean) => {
    const muted = characters.filter((c) => (c.id === character.id ? !on : !c.enabled)).map((c) => c.id);
    await saveMutedCharacters(muted);
    await reload();
  };

  return (
    <>
      <PageHead title="Movie quotes." more="Your camera turns into the film." />
      <p class="page-lead">
        Say "What would {chosen?.name ?? 'Gordon Gekko'} say?" and pause. For any of them, say "Give me a movie quote".
        {!settings.voice && (
          <>
            {' '}
            Speech is off.{' '}
            <button type="button" class="link" onClick={() => change({ voice: true })}>
              Turn on speech
            </button>
          </>
        )}
      </p>
      {chosen ? (
        <div class="quotes">
          <ul class="characters" aria-label="Characters">
            {characters.map((character) => (
              <li key={character.id} class="os-zeile" data-chosen={character.id === chosen.id} data-off={!character.enabled}>
                <button type="button" aria-pressed={character.id === chosen.id} onClick={() => setChosenId(character.id)}>
                  <span class="os-zeile-name">{character.name}</span>
                  <span class="os-zeile-sub">
                    {character.film}, {character.year}
                  </span>
                </button>
                <Switch label={`Quotes by ${character.name}`} checked={character.enabled} onChange={(on) => void setEnabled(character, on).catch(toastError)} />
              </li>
            ))}
          </ul>
          <section class="quote-list" aria-label={`Quotes by ${chosen.name}`}>
            {chosen.quotes.map((quote) => (
              <QuoteItem key={quote.id} quote={quote} />
            ))}
          </section>
        </div>
      ) : (
        <p class="os-leer">This build has no quotes in it.</p>
      )}
    </>
  );
}

const QuoteItem = ({ quote }: { quote: Quote }) => (
  <figure>
    <blockquote>"{quote.text}"</blockquote>
    <figcaption class="os-notiz">
      <a href={quote.sourceUrl} target="_blank" rel="noreferrer">
        Source <Icon name="external" size={14} />
      </a>
    </figcaption>
  </figure>
);
