import type { GestureInfo } from '../../../core/gestures/catalog.ts';
import { GESTURES } from '../../../core/gestures/catalog.ts';
import type { EngineStatus } from '../../../shared/protocol.ts';
import { Icon } from '../../components/Icon.tsx';
import { Progress } from '../../components/controls.tsx';
import type { Library } from '../../lib/library.ts';

interface Props {
  library: Library;
  held: EngineStatus['gesture'];
  tried: ReadonlySet<string>;
}

export function GestureList({ library, held, tried }: Props) {
  const used = GESTURES.filter((g) => library.byGesture.has(g.id));
  const free = GESTURES.filter((g) => !library.byGesture.has(g.id));
  return (
    <section class="gestures" aria-label="Gestures to try">
      <header>
        <h2 class="os-zwischentitel">Try them</h2>
        <span class="os-notiz os-zahl">
          {used.filter((g) => tried.has(g.id)).length} of {used.length}
        </span>
      </header>
      <div class="gestures-list">
        <ul>
          {used.map((g) => (
            <GestureItem
              key={g.id}
              gesture={g}
              memes={(library.byGesture.get(g.id) ?? []).map((r) => r.title)}
              progress={held?.id === g.id ? held.progress : null}
              tried={tried.has(g.id)}
            />
          ))}
        </ul>
        {free.length > 0 && (
          <p class="os-notiz gestures-free">
            Free for <a href="#memes">your own memes</a>: {free.map((g) => g.label.toLowerCase()).join(', ')}.
          </p>
        )}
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
          <span class="os-notiz">{memes.join(', ')}</span>
        </p>
        <p class="os-notiz">{gesture.how}</p>
        <Progress value={progress ?? 0} label={`${gesture.label} held`} />
      </div>
    </li>
  );
}
