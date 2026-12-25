import { useState } from 'preact/hooks';
import type { Reaction } from '../../core/types.ts';
import type { FireAnswer } from '../../shared/protocol.ts';
import { Icon } from '../components/Icon.tsx';
import { MemeThumb } from '../components/MemeThumb.tsx';
import { howToFire, matches } from '../lib/describe.ts';
import { useLibrary } from '../lib/library.ts';
import { tell } from '../lib/messages.ts';

const NOT_LIVE = 'First turn on your camera in a call';
const OTHER_TAB = 'Switch to the call tab, then click again';
const NOBODY = 'Every film character is switched off. Turn one on in the studio.';
/** Up to here all tiles are visible at once. With more they scroll, and a search is worth its line. */
const ALL_VISIBLE = 20;

interface Props {
  live: boolean;
  /** What the last click did. */
  note: string | null;
  say: (text: string) => void;
}

/** All memes to click, own ones first. One fixed line below names the one under the pointer. */
export function Board({ live, note, say }: Props) {
  const { library, error } = useLibrary();
  const [search, setSearch] = useState('');
  const [looking, setLooking] = useState<Reaction | null>(null);

  const all = [...(library?.reactions ?? [])].sort((a, b) => Number(b.origin === 'user') - Number(a.origin === 'user'));
  const many = all.length > ALL_VISIBLE;
  const found = many ? all.filter((r) => matches(r, search)) : all;
  const tellUser = (text: string) => {
    setLooking(null); // the pointer is still on the meme, and its line would hide the message
    say(text);
  };
  const fire = async (reaction: Reaction) => {
    if (!live) return tellUser(NOT_LIVE);
    const isFilm = reaction.kind === 'effect' && reaction.effect === 'film';
    if (isFilm && !library?.characters.some((one) => one.enabled)) return tellUser(NOBODY);
    const answer = await tell<FireAnswer>({ m: 'fire', reactionId: reaction.id });
    tellUser(answer?.shown ? `${reaction.title} is on screen` : answer ? OTHER_TAB : NOT_LIVE);
  };

  return (
    <section class="board" aria-label="Memes">
      {many && (
        <label class="search">
          <span class="unseen">Search memes</span>
          <Icon name="search" size={16} />
          <input type="search" class="os-feld" placeholder="Search" value={search} onInput={(e) => setSearch(e.currentTarget.value)} />
        </label>
      )}
      <ul class="board-grid" data-many={many} onMouseLeave={() => setLooking(null)}>
        {found.map((reaction) => (
          <li key={reaction.id}>
            <button
              type="button"
              aria-label={`${reaction.title}. ${howToFire(reaction)}${reaction.enabled ? '' : '. Switched off.'}`}
              data-off={!reaction.enabled}
              onClick={() => void fire(reaction)}
              onMouseEnter={() => setLooking(reaction)}
              onFocus={() => setLooking(reaction)}
              onBlur={() => setLooking(null)}
            >
              <MemeThumb reaction={reaction} />
            </button>
          </li>
        ))}
        {library && !found.length && <li class="board-empty">Nothing matches "{search}".</li>}
        {error && <li class="board-empty">The memes could not be loaded. Close this window and open it again.</li>}
      </ul>
      <p class="board-line">
        {/* Always there, because readers only notice changes in an element they already know. */}
        <span role="status">{looking ? '' : note}</span>
        {looking && (
          <>
            <strong>{looking.title}</strong>
            <span>{looking.enabled ? howToFire(looking) : 'Switched off'}</span>
          </>
        )}
      </p>
    </section>
  );
}
