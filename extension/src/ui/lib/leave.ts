/** Keeps unsaved changes from getting lost when the page is left, by tab or by the back button. */
import { useEffect } from 'preact/hooks';

let ask: (() => void) | null = null;

/** While `dirty`, leaving calls `onLeave`, which shows the question. */
export function useLeaveGuard(dirty: boolean, onLeave: () => void): void {
  useEffect(() => {
    if (!dirty) return;
    ask = onLeave;
    const stop = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener('beforeunload', stop);
    return () => {
      ask = null;
      removeEventListener('beforeunload', stop);
    };
  }, [dirty, onLeave]);
}

/** True when the page may change. Otherwise the open editor has been told to ask. */
export function mayLeave(): boolean {
  ask?.();
  return ask === null;
}
