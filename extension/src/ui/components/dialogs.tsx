/** Windows on top of the page. The browser's own dialog keeps focus inside and closes on Escape. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, IconButton } from './controls.tsx';

function useOpenDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return ref;
}

export interface Question {
  title: string;
  text: string;
  confirm: string;
  /** Label of the way back. */
  cancel?: string;
  onConfirm: () => void | Promise<void>;
}

export function Confirm({ question, onClose }: { question: Question; onClose: () => void }) {
  const ref = useOpenDialog();
  const [busy, setBusy] = useState(false);
  return (
    <dialog
      ref={ref}
      class="os-fenster confirm"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-text"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 class="os-zwischentitel" id="confirm-title">
        {question.title}
      </h2>
      <p id="confirm-text">{question.text}</p>
      <div class="actions">
        <Button look="quiet" autofocus disabled={busy} onClick={onClose}>
          {question.cancel ?? 'Cancel'}
        </Button>
        <Button
          look="delete"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await question.onConfirm();
            } finally {
              onClose();
            }
          }}
        >
          {question.confirm}
        </Button>
      </div>
    </dialog>
  );
}

/** Panel from the right. `onClose` decides whether it really closes, for unsaved changes. */
export function Drawer(p: { title: string; note?: string; onClose: () => void; footer: ComponentChildren; children: ComponentChildren }) {
  const ref = useOpenDialog();
  return (
    <dialog
      ref={ref}
      class="drawer"
      aria-label={p.title}
      onCancel={(e) => {
        e.preventDefault();
        p.onClose();
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) p.onClose();
      }}
    >
      <div class="drawer-inside">
        <header>
          {/* Gets the focus on opening, so that nothing is pressed by accident and readers start here. */}
          <h2 class="os-zwischentitel" tabIndex={-1} autofocus>
            {p.title}
          </h2>
          {p.note && <span class="os-notiz">{p.note}</span>}
          <IconButton icon="close" label="Close" onClick={p.onClose} />
        </header>
        <div class="drawer-body">{p.children}</div>
        <footer>{p.footer}</footer>
      </div>
    </dialog>
  );
}
