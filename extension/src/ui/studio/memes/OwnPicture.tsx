/** Lets the user give a shipped meme their own picture. Many come without one, because it belongs to somebody. */
import { useRef, useState } from 'preact/hooks';
import type { MediaRef, MemeReaction } from '../../../core/types.ts';
import { Button } from '../../components/controls.tsx';
import { Icon } from '../../components/Icon.tsx';
import { reasonOf } from '../../components/toast.tsx';
import { prepareImage } from '../upload.ts';

interface Props {
  meme: MemeReaction;
  /** What is stored, without a file that was just picked. */
  media: MediaRef | null;
  picked: Blob | null;
  onPick: (file: Blob) => void;
  /** Back to how the meme was shipped. */
  onRemove: () => void;
}

export function OwnPicture({ meme, media, picked, onPick, onRemove }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const own = picked !== null || media?.store === 'user';
  const none = !own && !media;
  const source = meme.credit?.sourceUrl;

  const take = async (file: File) => {
    setProblem(null);
    try {
      onPick((await prepareImage(file)).file);
    } catch (error) {
      setProblem(reasonOf(error));
    }
  };

  return (
    <div class="own-picture">
      {none && <p>The original picture is copyrighted, so it is not included. Until you add one, the caption stands over your camera picture.</p>}
      <div class="buttons">
        <Button icon="upload" onClick={() => input.current?.click()}>
          {own ? 'Replace your picture' : none ? 'Add your picture' : 'Use your own picture'}
        </Button>
        {own && (
          <Button look="quiet" onClick={onRemove}>
            Remove your picture
          </Button>
        )}
        {none && source && (
          <a class="link" href={source} target="_blank" rel="noreferrer">
            See the original
            <Icon name="external" size={16} />
          </a>
        )}
      </div>
      <p class="os-feld-fehler" role="alert">
        {problem}
      </p>
      <input
        ref={input}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp,image/avif,image/gif,.heic"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (file) void take(file);
        }}
      />
    </div>
  );
}
