import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Settings } from '../../shared/settings.ts';
import { loadSettings, onStoreChange, saveSettings } from '../../shared/store.ts';

export type ChangeSettings = (change: Partial<Settings>) => void;

/** Settings that follow changes from everywhere. A change shows at once and is written in order. */
export function useSettings(): [Settings | null, ChangeSettings] {
  const [settings, setSettings] = useState<Settings | null>(null);
  const writes = useRef({ queue: Promise.resolve() as Promise<unknown>, open: 0 });

  useEffect(() => {
    const read = () => void loadSettings().then(setSettings);
    read();
    return onStoreChange((key) => {
      // While our own writes run, their echo would make a slider jump back.
      if (key === 'settings' && writes.current.open === 0) read();
    });
  }, []);

  const change = useCallback<ChangeSettings>((next) => {
    setSettings((now) => now && { ...now, ...next });
    const w = writes.current;
    w.open++;
    w.queue = w.queue
      .then(() => saveSettings(next))
      .finally(() => {
        w.open--;
      })
      .catch(() => loadSettings().then(setSettings));
  }, []);

  return [settings, change];
}
