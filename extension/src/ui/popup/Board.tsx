import { useEffect, useState } from 'preact/hooks';
import type { Reaction } from '../../core/types.ts';
import { Icon } from '../components/Icon.tsx';
import { IconButton } from '../components/controls.tsx';
import { MemeThumb } from '../components/MemeThumb.tsx';
import { howToFire, matches } from '../lib/describe.ts';
import { useLibrary } from '../lib/library.ts';
import { tell } from '../lib/messages.ts';

const HINT = 'Click a meme to show it now';
const NOT_LIVE = 'Memes show up once your camera is on in a call';
const OFF = 'Turn the extension on to show memes';

/** All memes to click. What fires a meme otherwise stands in the fixed line below, so nothing jumps. */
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

  const all = library?.reactions ?? [];
  const found = all.filter((r) => matches(r, search));
  const fire = (reaction: Reaction) => {
    if (!live) return setFired(on ? NOT_LIVE : OFF);
    void tell({ m: 'fire', reactionId: reaction.id });
    setFired(`${reaction.title} is on screen`);
  };

  return (
    <section class="board" aria-label="Memes">
      <div class="board-bar">
        <label class="search">
          <span class="unseen">Search memes</span>
          <Icon name="search" size={16} />
          <input type="search" class="os-feld" placeholder="Search memes" value={search} onInput={(e) => setSearch(e.currentTarget.value)} />
        </label>
        <IconButton icon="shuffle" label="Random meme" disabled={!live} onClick={() => void tell({ m: 'random' })} />
        <IconButton
          icon="clear"
          label="Clear screen"
          disabled={!live}
          onClick={() => {
            void tell({ m: 'clear' });
            setFired('Screen cleared');
          }}
        />
      </div>
      <ul class="board-grid" onMouseLeave={() => setLooking(null)}>
        {found.map((reaction) => (
          <li key={reaction.id}>
            <button
              type="button"
              aria-label={`${reaction.title}. ${howToFire(reaction)}`}
              data-off={!reaction.enabled}
              onClick={() => fire(reaction)}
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
        {looking ? (
          <>
            <strong>{looking.title}</strong> <span>{howToFire(looking)}</span>
          </>
        ) : (
          <span aria-live="polite">{fired ?? (live ? HINT : on ? NOT_LIVE : OFF)}</span>
        )}
      </p>
    </section>
  );
}
