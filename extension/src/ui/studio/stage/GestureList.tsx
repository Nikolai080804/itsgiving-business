import type { GestureInfo } from '../../../core/gestures/catalog.ts';
import { GESTURES } from '../../../core/gestures/catalog.ts';
import type { EngineStatus } from '../../../shared/protocol.ts';
import { Icon } from '../../components/Icon.tsx';
import { Progress } from '../../components/controls.tsx';
import type { Library } from '../../lib/library.ts';

const GROUPS: { id: GestureInfo['group']; label: string }[] = [
  { id: 'hands', label: 'Hands' },
  { id: 'face', label: 'Face' },
  { id: 'body', label: 'Body' },
];

interface Props {
  library: Library;
  held: EngineStatus['gesture'];
  tried: ReadonlySet<string>;
}

export function GestureList({ library, held, tried }: Props) {
  return (
    <section class="gestures" aria-label="Gestures to try">
      <header>
        <h2 class="os-zwischentitel">Try them</h2>
        <span class="os-notiz os-zahl">
          {GESTURES.filter((g) => tried.has(g.id)).length} of {GESTURES.length}
        </span>
      </header>
      <div class="gestures-list">
        {GROUPS.map((group) => (
          <div key={group.id}>
            <h3 class="os-notiz">{group.label}</h3>
            <ul>
              {GESTURES.filter((g) => g.group === group.id).map((g) => (
                <GestureItem
                  key={g.id}
                  gesture={g}
                  memes={(library.byGesture.get(g.id) ?? []).map((r) => r.title)}
                  progress={held?.id === g.id ? held.progress : null}
                  tried={tried.has(g.id)}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function GestureItem({ gesture, memes, progress, tried }: { gesture: GestureInfo; memes: string[]; progress: number | null; tried: boolean }) {
  return (
    <li data-held={progress !== null}>
      <span class="gesture-tick" data-on={tried}>
        {tried && <Icon name="check" size={16} />}
        <span class="unseen">{tried ? 'Tried' : 'Not tried yet'}</span>
      </span>
      <div>
        <p class="gesture-name">
          {gesture.label}
          {memes.length ? <span class="os-notiz">{memes.join(', ')}</span> : <a href="#memes">No meme yet</a>}
        </p>
        <p class="os-notiz">{gesture.how}</p>
        <Progress value={progress ?? 0} label={`${gesture.label} held`} />
      </div>
    </li>
  );
}
