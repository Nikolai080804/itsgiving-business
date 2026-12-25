/** What every page of the studio gets, and its headline. */
import type { ComponentChildren } from 'preact';
import type { Settings } from '../../shared/settings.ts';
import type { Library } from '../lib/library.ts';
import type { ChangeSettings } from '../lib/settings.ts';

export interface PageProps {
  settings: Settings;
  change: ChangeSettings;
  library: Library;
  reload: () => Promise<void>;
}

export const PageHead = ({ title, more, children }: { title: string; more?: string; children?: ComponentChildren }) => (
  <div class="page-head">
    <h1 class="os-titel-klein os-zweiton">
      {title} {more && <span>{more}</span>}
    </h1>
    {children}
  </div>
);

export const Section = ({ title, hint, children }: { title: string; hint?: string; children: ComponentChildren }) => (
  <section class="section">
    <div>
      <h2>{title}</h2>
      {hint && <p class="os-notiz">{hint}</p>}
    </div>
    <div class="section-body">{children}</div>
  </section>
);
