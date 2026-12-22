/** Takes files by drop, by button and from the clipboard. */
import type { ComponentChildren } from 'preact';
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
  children?: ComponentChildren;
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
      {p.children || <Icon name="upload" size={24} />}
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

/** The arc of the empty state. It draws itself once. */
export const Horizon = () => (
  <svg class="horizon" viewBox="0 0 220 72" aria-hidden="true">
    <path class="horizon-lines" d="M20 60v8M40 60v8M60 60v8M80 60v8M100 60v8M120 60v8M140 60v8M160 60v8M180 60v8M200 60v8" />
    <path class="horizon-arc" pathLength={1} d="M10 58Q110 2 210 58" />
    <circle class="horizon-dot" cx="110" cy="30" r="3.5" />
  </svg>
);

export const pasteKey = (): string => (/Mac/.test(navigator.platform) ? '⌘V' : 'Ctrl+V');
