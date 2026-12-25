import type { Reaction } from '../../../core/types.ts';
import { Switch } from '../../components/controls.tsx';
import { MemeThumb } from '../../components/MemeThumb.tsx';
import { cue } from '../../lib/describe.ts';

export function MemeCard(p: { reaction: Reaction; edited: boolean; onOpen: () => void; onEnabled: (on: boolean) => void }) {
  const { reaction } = p;
  const mark = reaction.origin === 'user' ? 'Mine' : p.edited ? 'Changed' : null;
  return (
    <li class="meme-card" data-off={!reaction.enabled}>
      <button type="button" class="meme-open" onClick={p.onOpen} aria-label={`Edit ${reaction.title}`}>
        <MemeThumb reaction={reaction} />
      </button>
      <div class="meme-name">
        {/* For the mouse only: with the keyboard the picture is the button. */}
        <h2 onClick={p.onOpen}>{reaction.title}</h2>
        <Switch label={`${reaction.title} on`} checked={reaction.enabled} onChange={p.onEnabled} />
      </div>
      <p class="meme-cue">
        <span>{cue(reaction)}</span>
        {mark && <span>{mark}</span>}
      </p>
    </li>
  );
}
