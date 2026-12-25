/** What there is to try, each with a drawing of the pose. */
import { GESTURES, type GestureInfo } from '../../../core/gestures/catalog.ts';
import { Icon } from '../../components/Icon.tsx';
import type { Library } from '../../lib/library.ts';
import { PoseDrawing } from './PoseDrawing.tsx';

interface Props {
  library: Library;
  held: string | null;
  tried: ReadonlySet<string>;
  mirror: boolean;
}

export function GestureList({ library, held, tried, mirror }: Props) {
  const used = GESTURES.filter((g) => library.byGesture.has(g.id));
  const free = GESTURES.filter((g) => !library.byGesture.has(g.id));
  return (
    <section class="stage-side" aria-label="Gestures to try">
      <header>
        <h2 class="os-zwischentitel">Try them</h2>
        <span class="os-notiz os-zahl">
          {used.filter((g) => tried.has(g.id)).length} of {used.length}
        </span>
      </header>
      <div class="side-scroll">
        <ul class="gestures">
          {used.map((g) => (
            <GestureItem key={g.id} gesture={g} meme={(library.byGesture.get(g.id) ?? []).map((r) => shortTitle(r.title)).join(', ')} held={held === g.id} tried={tried.has(g.id)} mirror={mirror} />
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

/** "Michael Scott, finger guns": the part behind the comma tells memes of one person apart. Here the gesture does. */
const shortTitle = (title: string): string => title.split(',')[0]!;

function GestureItem({ gesture, meme, held, tried, mirror }: { gesture: GestureInfo; meme: string; held: boolean; tried: boolean; mirror: boolean }) {
  return (
    <li data-held={held}>
      <span class="gesture-picture">
        <PoseDrawing gesture={gesture.id} mirror={mirror} small />
        {tried && (
          <span class="gesture-tried">
            <Icon name="check" size={12} />
            <span class="unseen">Tried</span>
          </span>
        )}
      </span>
      <div>
        <p class="gesture-name">
          {gesture.label}
          <span class="os-notiz">{meme}</span>
        </p>
        <p class="os-notiz">{gesture.how}</p>
      </div>
    </li>
  );
}
