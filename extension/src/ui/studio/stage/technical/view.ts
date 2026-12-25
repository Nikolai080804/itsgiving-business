/** Normal: the picture as others see it. Technical: with what the detector sees. The choice is remembered. */
import { useState } from 'preact/hooks';

export type View = 'normal' | 'technical';
const KEY = 'stage-view';

export function useView(): [View, (view: View) => void] {
  const [view, setView] = useState<View>(() => (localStorage.getItem(KEY) === 'technical' ? 'technical' : 'normal'));
  return [
    view,
    (next) => {
      localStorage.setItem(KEY, next);
      setView(next);
    },
  ];
}
