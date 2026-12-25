/** Takes files by drop, by button and from the clipboard. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './Icon.tsx';
import { Button } from './controls.tsx';

export interface Refused {
  name: string;
  message: string;
}

interface Props {
  title: string;
  hint: string;
  accept: string;
  button: string;
  busy: boolean;
  refused: Refused[];
  /** Files from the clipboard are taken when their type starts with this. */
  pasteType: 'image/' | 'audio/';
  onFiles: (files: File[]) => void;
}

const hasFiles = (event: DragEvent): boolean => Boolean(event.dataTransfer?.types.includes('Files'));

export function UploadZone(p: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const { onFiles, pasteType, busy } = p;

  // The whole window takes the drop, not only the zone.
  useEffect(() => {
    /** New files would take the place of those being read or edited. */
    const occupied = () => busy || document.querySelector('dialog[open]') !== null;
    const onOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (!occupied()) setOver(true);
    };
    const onLeave = (event: DragEvent) => {
      if (!event.relatedTarget) setOver(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setOver(false);
      if (!occupied()) onFiles([...(event.dataTransfer?.files ?? [])]);
    };
    const onPaste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith(pasteType));
      if (!files.length || occupied()) return;
      event.preventDefault();
      onFiles(files);
    };
    addEventListener('dragover', onOver);
    addEventListener('dragleave', onLeave);
    addEventListener('drop', onDrop);
    addEventListener('paste', onPaste);
    return () => {
      removeEventListener('dragover', onOver);
      removeEventListener('dragleave', onLeave);
      removeEventListener('drop', onDrop);
      removeEventListener('paste', onPaste);
    };
  }, [onFiles, pasteType, busy]);

  return (
    <section class="upload" data-over={over} aria-label={p.title}>
      <Icon name="upload" size={24} />
      <div class="upload-text">
        <h2>{over ? 'Drop to add' : p.title}</h2>
        <p>{p.hint}</p>
      </div>
      <Button look="main" disabled={p.busy} onClick={() => input.current?.click()}>
        {p.busy ? 'Reading' : p.button}
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept={p.accept}
        onChange={(e) => {
          onFiles([...(e.currentTarget.files ?? [])]);
          e.currentTarget.value = '';
        }}
      />
      <ul class="upload-refused" aria-live="assertive">
        {p.refused.map((r) => (
          <li key={r.name}>
            <strong>{r.name}</strong> {r.message}
          </li>
        ))}
      </ul>
    </section>
  );
}

export const pasteKey = (): string => (/Mac/.test(navigator.platform) ? '⌘V' : 'Ctrl+V');
