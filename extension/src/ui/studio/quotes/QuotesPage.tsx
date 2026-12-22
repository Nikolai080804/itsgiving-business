import { useState } from 'preact/hooks';
import type { Person, Quote } from '../../../core/types.ts';
import { saveMutedPeople } from '../../../shared/store.ts';
import { Switch } from '../../components/controls.tsx';
import { Icon } from '../../components/Icon.tsx';
import { toastError } from '../../components/toast.tsx';
import { packUrl } from '../../lib/library.ts';
import { PageHead, type PageProps } from '../page.tsx';

const Portrait = ({ person }: { person: Person }) => <img class="portrait" src={packUrl(person.portrait, 'portraits')} alt="" loading="lazy" decoding="async" />;

export function QuotesPage({ settings, change, library, reload }: PageProps) {
  const { people } = library;
  const [chosenId, setChosenId] = useState(people[0]?.id);
  const chosen = people.find((p) => p.id === chosenId) ?? people[0];

  const setEnabled = async (person: Person, on: boolean) => {
    const muted = people.filter((p) => (p.id === person.id ? !on : !p.enabled)).map((p) => p.id);
    await saveMutedPeople(muted);
    await reload();
  };

  return (
    <>
      <PageHead title="Quotes." more="Real ones, with the source." />
      <p class="page-lead">
        Say "What would {chosen?.name ?? 'Christian Lindner'} say right now?" and pause. The quote appears as soon as you have finished.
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
          <ul class="people" aria-label="People">
            {people.map((person) => (
              <li key={person.id} class="os-zeile" data-chosen={person.id === chosen.id} data-off={!person.enabled}>
                <button type="button" aria-pressed={person.id === chosen.id} onClick={() => setChosenId(person.id)}>
                  <Portrait person={person} />
                  <span>
                    <span class="os-zeile-name">{person.name}</span>
                    <span class="os-zeile-sub">{person.role}</span>
                  </span>
                </button>
                <Switch label={`Quotes by ${person.name}`} checked={person.enabled} onChange={(on) => void setEnabled(person, on).catch(toastError)} />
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
    {quote.translated && quote.original && <p class="os-notiz">Our translation of "{quote.original}"</p>}
    <figcaption class="os-notiz">
      {quote.occasion}, {quote.year}
      <a href={quote.sourceUrl} target="_blank" rel="noreferrer">
        Source <Icon name="external" size={14} />
      </a>
    </figcaption>
  </figure>
);
