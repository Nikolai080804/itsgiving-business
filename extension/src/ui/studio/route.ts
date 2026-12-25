import { useEffect, useState } from 'preact/hooks';
import { SPEECH } from '../../shared/features.ts';
import { mayLeave } from '../lib/leave.ts';

export const ROUTES = ['stage', 'memes', 'sounds', 'quotes', 'settings', 'welcome'] as const;
export type Route = (typeof ROUTES)[number];

const current = (): Route => ROUTES.find((r) => `#${r}` === location.hash && (SPEECH || r !== 'quotes')) ?? 'stage';

export function useRoute(): Route {
  const [route, setRoute] = useState(current);
  useEffect(() => {
    let shown = current();
    const onChange = () => {
      const next = current();
      if (next === shown) return;
      if (!mayLeave()) {
        history.pushState(null, '', `#${shown}`);
        return;
      }
      shown = next;
      setRoute(next);
      scrollTo(0, 0);
    };
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
