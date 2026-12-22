/** Roughly what the call will see: a person, the picture where it lands, and a caption on it. */
import { useEffect, useState } from 'preact/hooks';
import type { CaptionBox, Reaction } from '../../../core/types.ts';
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

/** Letters that fit: the area of the box shared by all characters, in percent of the picture's width. */
const boxedSize = (box: CaptionBox, text: string): number => Math.min(9, 78 * Math.sqrt((box.w * box.h) / Math.max(text.length, 6)));

function Caption({ text, boxes }: { text: string; boxes: CaptionBox[] }) {
  if (!text) return null;
  if (!boxes.length) return <p class="caption-top">{text.replaceAll('|', ' ')}</p>;
  const parts = text.split('|');
  return (
    <>
      {boxes.map((box, i) => {
        const part = parts[i]?.trim();
        return (
          part && (
            <p
              key={i}
              class="caption-box"
              style={{
                left: `${box.x * 100}%`,
                top: `${box.y * 100}%`,
                width: `${box.w * 100}%`,
                height: `${box.h * 100}%`,
                color: box.color,
                fontSize: `${boxedSize(box, part)}cqw`,
              }}
            >
              {part}
            </p>
          )
        );
      })}
    </>
  );
}

export function Preview({ reaction, draft, file }: { reaction: Reaction; draft: Draft; file: Blob | undefined }) {
  const stored = useMediaUrl(reaction.kind === 'meme' && !file ? reaction.media : null, 'media');
  const url = useBlobUrl(file) ?? stored;
  const captions = linesOf(draft.captions, LIMITS.caption);
  const [turn, setTurn] = useState(0);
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
              <img src={url} alt={draft.title} />
              <Caption text={caption} boxes={reaction.captionBoxes ?? []} />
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
