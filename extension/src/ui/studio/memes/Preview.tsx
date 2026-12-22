/** Roughly what the call will see: a person, the picture where it lands, and a caption on it. */
import { useEffect, useState } from 'preact/hooks';
import type { Reaction } from '../../../core/types.ts';
import { useMediaUrl } from '../../lib/library.ts';
import { LIMITS, linesOf, type Draft } from './draft.ts';

function useBlobUrl(blob: Blob | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);
  return url;
}

export function Preview({ reaction, draft, file }: { reaction: Reaction; draft: Draft; file: Blob | undefined }) {
  const stored = useMediaUrl(reaction.kind === 'meme' && !file ? reaction.media : null, 'media');
  const url = useBlobUrl(file) ?? stored;
  const captions = linesOf(draft.captions, LIMITS.caption);
  const [turn, setTurn] = useState(0);
  const [shape, setShape] = useState(4 / 3);
  const caption = captions[turn % Math.max(captions.length, 1)] ?? '';
  return (
    <figure class="preview">
      <div class="preview-frame" data-layout={draft.layout}>
        <svg viewBox="0 0 320 180" aria-hidden="true">
          <circle cx="160" cy="72" r="30" />
          <path d="M92 180c4-44 30-62 68-62s64 18 68 62z" />
        </svg>
        {reaction.kind === 'meme' ? (
          url && (
            <div class="preview-meme">
              <div class="preview-picture" style={{ '--shape': shape }}>
                <img src={url} alt={draft.title} onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => setShape(naturalWidth / naturalHeight || 1)} />
                {caption && <p class="meme-caption">{caption.replaceAll('|', ' ')}</p>}
              </div>
            </div>
          )
        ) : (
          <p class="preview-effect">Drawn live in your picture. To see it, pick it under "Show a meme" on the Stage.</p>
        )}
      </div>
      {captions.length > 1 && (
        <figcaption>
          <span class="os-notiz os-zahl">
            Caption {(turn % captions.length) + 1} of {captions.length}
          </span>
          <button type="button" class="link" onClick={() => setTurn(turn + 1)}>
            Next caption
          </button>
        </figcaption>
      )}
    </figure>
  );
}
