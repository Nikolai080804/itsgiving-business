import type { Credit, Pack } from '../../../core/types.ts';
import { Section } from '../page.tsx';

interface Entry {
  title: string;
  credit: Credit;
}

/** Programs and fonts inside this extension. */
const PARTS: Entry[] = [
  { title: "it's giving, the original", credit: { author: 'gazijarin', license: 'MIT', sourceUrl: 'https://github.com/gazijarin/itsgiving' } },
  { title: 'Overreact', credit: { author: 'Taradepan R and contributors', license: 'MIT', sourceUrl: 'https://github.com/taradepan/overreact' } },
  { title: 'Meet Gesture Reactions', credit: { author: 'geekofycoder', license: 'MIT', sourceUrl: 'https://github.com/geekofycoder/meet-gesture-reactions' } },
  { title: 'Meeting Soundboard', credit: { author: 'Noah Schechter', license: 'MIT', sourceUrl: 'https://github.com/nschechter/meeting-soundboard' } },
  { title: 'Meet Soundboard', credit: { author: 'Florian Richard', license: 'MIT', sourceUrl: 'https://github.com/fricha05/meet-soundboard' } },
  { title: 'Preact', credit: { author: 'Jason Miller', license: 'MIT', sourceUrl: 'https://github.com/preactjs/preact' } },
  { title: 'idb', credit: { author: 'Jake Archibald', license: 'ISC', sourceUrl: 'https://github.com/jakearchibald/idb' } },
  { title: 'MediaPipe', credit: { author: 'Google', license: 'Apache 2.0', sourceUrl: 'https://github.com/google-ai-edge/mediapipe' } },
  { title: 'Inter', credit: { author: 'The Inter Project Authors', license: 'OFL 1.1', sourceUrl: 'https://github.com/rsms/inter' } },
  { title: 'JetBrains Mono', credit: { author: 'The JetBrains Mono Project Authors', license: 'OFL 1.1', sourceUrl: 'https://github.com/JetBrains/JetBrainsMono' } },
  { title: 'Anton', credit: { author: 'The Anton Project Authors', license: 'OFL 1.1' } },
];

export function creditsOf(pack: Pack): { title: string; entries: Entry[] }[] {
  const withCredit = (items: { title: string; credit?: Credit }[]): Entry[] =>
    items.flatMap(({ title, credit }) => (credit ? [{ title, credit }] : []));
  return [
    { title: 'Memes', entries: withCredit(pack.reactions) },
    { title: 'Portraits', entries: pack.people.map((p) => ({ title: p.name, credit: p.credit })) },
    { title: 'Sounds', entries: withCredit(pack.sounds) },
    { title: 'Software and fonts', entries: PARTS },
  ].filter((group) => group.entries.length > 0);
}

/** Only web addresses become links, whatever a pack file says. */
const Link = ({ url, children }: { url: string | undefined; children: string }) =>
  url && /^https?:\/\//.test(url) ? (
    <a href={url} target="_blank" rel="noreferrer">
      {children}
    </a>
  ) : (
    <>{children}</>
  );

export const Credits = ({ pack }: { pack: Pack }) => (
  <Section title="Credits">
    {creditsOf(pack).map((group) => (
      <details key={group.title} class="credits">
        <summary>
          {group.title} <span class="os-anzahl os-zahl">{group.entries.length}</span>
        </summary>
        <ul>
          {group.entries.map(({ title, credit }) => (
            <li key={title}>
              <Link url={credit.sourceUrl}>{title}</Link>
              <span class="os-notiz">
                {credit.author}, <Link url={credit.licenseUrl}>{credit.license}</Link>
              </span>
            </li>
          ))}
        </ul>
      </details>
    ))}
  </Section>
);
