import { useEffect, useState } from 'preact/hooks';
import type { Reaction } from '../../core/types.ts';
import type { FireAnswer, RuntimeMessage } from '../../shared/protocol.ts';
import { Icon } from '../components/Icon.tsx';
import { IconButton } from '../components/controls.tsx';
import { MemeThumb } from '../components/MemeThumb.tsx';
import { cue, howToFire, matches } from '../lib/describe.ts';
import { useLibrary } from '../lib/library.ts';
import { tell } from '../lib/messages.ts';

const HINT = 'Click a meme to show it now';
const NOT_LIVE = 'Memes show up once your camera is on in a call';
const OFF = 'Turn the extension on to show memes';
const NOBODY = 'Every film character is switched off. Turn one on in the studio.';
/** With fewer memes than this nobody has to search. */
const SEARCH_FROM = 19;
const OTHER_TAB = 'Switch to the call tab, then click again.';

/**
 * All memes to click, own ones first. The fixed line below says what fires the meme under the pointer
 * and what the last click did, so nothing jumps.
 */
export function Board({ on, live }: { on: boolean; live: boolean }) {
  const { library, error } = useLibrary();
  const [search, setSearch] = useState('');
  const [looking, setLooking] = useState<Reaction | null>(null);
  const [fired, setFired] = useState<string | null>(null);

  useEffect(() => {
    if (!fired) return;
    const timer = setTimeout(() => setFired(null), 4000);
    return () => clearTimeout(timer);
  }, [fired]);

  const all = [...(library?.reactions ?? [])].sort((a, b) => Number(b.origin === 'user') - Number(a.origin === 'user'));
  const found = all.filter((r) => matches(r, search));
  const idle = live ? HINT : on ? NOT_LIVE : OFF;
  const say = (text: string) => {
    setLooking(null); // the pointer is still on the meme, and its line would hide the message
    setFired(text);
  };
  const fire = (reaction: Reaction) => {
    if (!live) return say(idle);
    const isFilm = reaction.kind === 'effect' && reaction.effect === 'film';
    if (isFilm && !library?.characters.some((one) => one.enabled)) return say(NOBODY);
    void show({ m: 'fire', reactionId: reaction.id }, `${reaction.title} is on screen`);
  };
  const show = async (message: RuntimeMessage, done: string) => {
    const answer = await tell<FireAnswer>(message);
    say(answer?.shown ? done : answer ? OTHER_TAB : NOT_LIVE);
  };

  return (
    <section class="board" aria-label="Memes">
      <div class="board-bar">
        {all.length < SEARCH_FROM ? (
          <h2 class="board-title">Memes</h2>
        ) : (
          <label class="search">
            <span class="unseen">Search memes</span>
            <Icon name="search" size={16} />
            <input type="search" class="os-feld" placeholder="Search memes" value={search} onInput={(e) => setSearch(e.currentTarget.value)} />
          </label>
        )}
        <IconButton icon="shuffle" label="Random meme" disabled={!live} onClick={() => void show({ m: 'random' }, 'A random meme is on screen')} />
        <IconButton
          icon="clear"
          label="Clear screen"
          disabled={!live}
          onClick={() => {
            void tell({ m: 'clear' });
            say('Screen cleared');
          }}
        />
      </div>
      <ul class="board-grid" onMouseLeave={() => setLooking(null)}>
        {found.map((reaction) => (
          <li key={reaction.id}>
            <button
              type="button"
              aria-label={`${reaction.title}. ${howToFire(reaction)}${reaction.enabled ? '' : '. Switched off.'}`}
              data-off={!reaction.enabled}
              onClick={() => fire(reaction)}
              onMouseEnter={() => setLooking(reaction)}
              onFocus={() => setLooking(reaction)}
              onBlur={() => setLooking(null)}
            >
              <MemeThumb reaction={reaction} />
              <span class="board-cue">{cue(reaction)}</span>
            </button>
          </li>
        ))}
        {library && !found.length && <li class="board-empty">Nothing matches "{search}".</li>}
        {error && <li class="board-empty">The memes could not be loaded. Close this window and open it again.</li>}
      </ul>
      <p class="board-line">
        {/* Always there, because readers only notice changes in an element they already know. */}
        <span role="status">{looking ? '' : fired}</span>
        {looking ? (
          <>
            <strong>{looking.title}</strong> <span>{howToFire(looking)}</span>
          </>
        ) : (
          !fired && <span>{idle}</span>
        )}
      </p>
    </section>
  );
}
