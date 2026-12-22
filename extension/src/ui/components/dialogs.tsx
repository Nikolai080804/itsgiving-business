/** Windows on top of the page. The browser's own dialog keeps focus inside and closes on Escape. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, IconButton } from './controls.tsx';

/**
 * Escape is handled before the browser does it: after a few in a row Chrome closes a window without asking,
 * and a question about unsaved changes would open inside a window that is gone.
 */
function useOpenDialog(onEscape: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const latest = useRef(onEscape);
  latest.current = onEscape;
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      // A question can lie on top of a drawer. Only the uppermost window answers.
      if ([...document.querySelectorAll('dialog[open]')].at(-1) !== dialog) return;
      event.preventDefault();
      latest.current();
    };
    // On the document, because a click on an empty spot takes the focus out of the window.
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      dialog?.close();
    };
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
  const [busy, setBusy] = useState(false);
  const close = () => {
    if (!busy) onClose();
  };
  const ref = useOpenDialog(close);
  return (
    <dialog
      ref={ref}
      class="os-fenster confirm"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-text"
      onCancel={(e) => {
        e.preventDefault();
        close();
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

interface DrawerProps {
  title: string;
  note?: string;
  /** Decides whether it really closes, for unsaved changes. */
  onClose: () => void;
  /** Why the last try failed. Toasts lie behind the drawer, so it is said here. */
  problem?: string | null;
  /** The content has its own `autofocus`. */
  focusInside?: boolean;
  footer: ComponentChildren;
  children: ComponentChildren;
}

/** Panel from the right. */
export function Drawer(p: DrawerProps) {
  const ref = useOpenDialog(p.onClose);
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
          {/* Usually gets the focus on opening, so that nothing is pressed by accident and readers start here. */}
          <h2 class="os-zwischentitel" tabIndex={-1} autofocus={!p.focusInside}>
            {p.title}
          </h2>
          {p.note && <span class="os-notiz">{p.note}</span>}
          <IconButton icon="close" label="Close" onClick={p.onClose} />
        </header>
        <div class="drawer-body">{p.children}</div>
        <footer>
          <p class="os-feld-fehler" role="alert">
            {p.problem}
          </p>
          {p.footer}
        </footer>
      </div>
    </dialog>
  );
}
