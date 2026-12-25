import { useEffect } from 'preact/hooks';
import { SPEECH } from '../../shared/features.ts';
import { Switch } from '../components/controls.tsx';
import { Icon, type IconName } from '../components/Icon.tsx';
import { Toasts } from '../components/toast.tsx';
import { useLibrary } from '../lib/library.ts';
import { useSettings } from '../lib/settings.ts';
import { MemesPage } from './memes/MemesPage.tsx';
import { QuotesPage } from './quotes/QuotesPage.tsx';
import { useRoute, type Route } from './route.ts';
import { SettingsPage } from './settings/SettingsPage.tsx';
import { SoundsPage } from './sounds/SoundsPage.tsx';
import { StagePage } from './stage/StagePage.tsx';
import { Welcome } from './welcome/Welcome.tsx';

const NAV: { route: Route; label: string; icon: IconName }[] = [
  { route: 'stage', label: 'Stage', icon: 'stage' },
  { route: 'memes', label: 'Memes', icon: 'memes' },
  { route: 'sounds', label: 'Sounds', icon: 'sounds' },
  ...(SPEECH ? [{ route: 'quotes', label: 'Quotes', icon: 'quotes' } as const] : []),
  { route: 'settings', label: 'Settings', icon: 'settings' },
];

/** A file dropped anywhere else would replace the page, with everything unsaved on it. */
function useNoFileDrops() {
  useEffect(() => {
    const keepPage = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
    };
    addEventListener('dragover', keepPage);
    addEventListener('drop', keepPage);
    return () => {
      removeEventListener('dragover', keepPage);
      removeEventListener('drop', keepPage);
    };
  }, []);
}

export function Studio() {
  const route = useRoute();
  const [settings, change] = useSettings();
  const { library, error, reload } = useLibrary();
  useNoFileDrops();

  useEffect(() => {
    const page = NAV.find((n) => n.route === route)?.label ?? 'Welcome';
    document.title = `${page} | Meme Business`;
  }, [route]);

  if (error) {
    return (
      <main class="os-leer whole-page">
        <h1 class="os-zwischentitel">The memes could not be loaded</h1>
        <p>{error}</p>
        <button type="button" class="os-knopf os-knopf--zweit" onClick={() => void reload()}>
          Try again
        </button>
      </main>
    );
  }
  if (!settings || !library) return <Loading />;
  const page = { settings, change, library, reload };
  if (route === 'welcome') return <Welcome {...page} />;

  return (
    <div class="studio">
      <header class="studio-head">
        <a class="os-wortmarke" href="#stage">
          Meme Business
        </a>
        <label class="studio-master">
          <span class="os-text-klein">{settings.enabled ? 'On in your calls' : 'Off in your calls'}</span>
          <Switch label="Extension on" checked={settings.enabled} onChange={(enabled) => change({ enabled })} />
        </label>
      </header>
      <nav aria-label="Studio">
        {NAV.map(({ route: to, label, icon }) => (
          <a key={to} href={`#${to}`} aria-current={to === route ? 'page' : undefined}>
            <Icon name={icon} />
            {label}
          </a>
        ))}
      </nav>
      <main>
        {route === 'stage' && <StagePage {...page} />}
        {route === 'memes' && <MemesPage {...page} />}
        {route === 'sounds' && <SoundsPage {...page} />}
        {route === 'quotes' && <QuotesPage {...page} />}
        {route === 'settings' && <SettingsPage {...page} />}
      </main>
      <Toasts />
    </div>
  );
}

function Loading() {
  return (
    <div class="studio" aria-busy="true">
      <header class="studio-head">
        <span class="os-wortmarke">Meme Business</span>
      </header>
      <nav aria-hidden="true" />
      <main>
        <div class="os-skelett" style={{ width: '320px', height: '38px' }} />
      </main>
    </div>
  );
}
