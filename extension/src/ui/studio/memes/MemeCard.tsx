import type { Reaction } from '../../../core/types.ts';
import { Switch } from '../../components/controls.tsx';
import { MemeThumb } from '../../components/MemeThumb.tsx';
import { gestureOf } from '../../lib/describe.ts';

/** What fires a meme, in the colours of the product: blue for gestures, bordeaux for speech, green for own. */
export function Marks({ reaction }: { reaction: Reaction }) {
  const gesture = gestureOf(reaction.gesture);
  const [phrase, ...more] = reaction.phrases;
  return (
    <span class="marks">
      {reaction.origin === 'user' && (
        <span class="os-kat" data-kat="gruen">
          Mine
        </span>
      )}
      {gesture && (
        <span class="os-kat" data-kat="blau">
          {gesture.label}
        </span>
      )}
      {phrase && (
        <span class="os-kat" data-kat="bordeaux" title={reaction.phrases.join('\n')}>
          "{phrase}"{more.length > 0 && ` +${more.length}`}
        </span>
      )}
      {!gesture && !phrase && (
        <span class="os-kat" data-kat="grau">
          By click
        </span>
      )}
    </span>
  );
}

export function MemeCard(p: { reaction: Reaction; onOpen: () => void; onEnabled: (on: boolean) => void }) {
  const { reaction } = p;
  return (
    <li class="meme-card" data-off={!reaction.enabled}>
      <button type="button" class="meme-open" onClick={p.onOpen} aria-label={`Edit ${reaction.title}`}>
        <MemeThumb reaction={reaction} />
      </button>
      <div class="meme-name">
        <h2>{reaction.title}</h2>
        <Switch label={`${reaction.title} on`} checked={reaction.enabled} onChange={p.onEnabled} />
      </div>
      <Marks reaction={reaction} />
    </li>
  );
}
