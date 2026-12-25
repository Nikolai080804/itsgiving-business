/** Small controls used by popup and studio. */
import type { ComponentChildren, JSX } from 'preact';
import { useId } from 'preact/hooks';
import { Icon, type IconName } from './Icon.tsx';

export function Switch(p: { label: string; checked: boolean; onChange: (on: boolean) => void; describedBy?: string; id?: string }) {
  return (
    <input
      type="checkbox"
      role="switch"
      class="os-schalter"
      id={p.id}
      checked={p.checked}
      aria-label={p.label}
      aria-describedby={p.describedBy}
      onChange={(e) => p.onChange(e.currentTarget.checked)}
    />
  );
}

/** A switch with its name and, where the name does not say it all, one line about what it does. The whole row can be clicked. */
export function SwitchRow(p: { title: string; hint?: string; checked: boolean; onChange: (on: boolean) => void; children?: ComponentChildren }) {
  const id = useId();
  return (
    <div class="switch-row">
      <label class="switch-row-main" for={id}>
        <span>
          <span class="switch-row-title">{p.title}</span>
          {p.hint && (
            <span class="os-notiz" id={`${id}-hint`}>
              {p.hint}
            </span>
          )}
        </span>
        <Switch id={id} label={p.title} checked={p.checked} onChange={p.onChange} describedBy={p.hint && `${id}-hint`} />
      </label>
      {p.children}
    </div>
  );
}

export function Slider(p: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  shown: string;
  onChange: (value: number) => void;
  hideLabel?: boolean;
}) {
  const id = useId();
  const filled = ((p.value - p.min) / (p.max - p.min)) * 100;
  return (
    <div class="slider">
      <label for={id} class={p.hideLabel ? 'unseen' : 'os-text-klein'}>
        {p.label}
      </label>
      <input
        id={id}
        type="range"
        min={p.min}
        max={p.max}
        step={p.step}
        value={p.value}
        aria-valuetext={p.shown}
        style={{ '--filled': `${filled}%` }}
        onInput={(e) => p.onChange(Number(e.currentTarget.value))}
      />
      <output class="os-notiz os-zahl" for={id}>
        {p.shown}
      </output>
    </div>
  );
}

type ButtonLook = 'main' | 'second' | 'quiet' | 'delete';
const LOOKS: Record<ButtonLook, string> = {
  main: 'os-knopf',
  second: 'os-knopf os-knopf--zweit',
  quiet: 'os-knopf os-knopf--still',
  delete: 'os-knopf os-knopf--loeschen',
};

export function Button({
  look = 'second',
  icon,
  children,
  ...rest
}: { look?: ButtonLook; icon?: IconName; children: ComponentChildren } & Omit<JSX.IntrinsicElements['button'], 'icon'>) {
  return (
    <button type="button" class={LOOKS[look]} {...rest}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

/** Only an icon to see, so the label is read out and shown on hover. */
export function IconButton({ icon, label, ...rest }: { icon: IconName; label: string } & Omit<JSX.IntrinsicElements['button'], 'icon' | 'label'>) {
  return (
    <button type="button" class="icon-button" aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={18} />
    </button>
  );
}

/** One out of a few, all visible. */
export function Choice<T extends string>(p: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void }) {
  const name = useId();
  return (
    <div class="choice" role="radiogroup" aria-label={p.label}>
      {p.options.map((option) => (
        <label key={option.value}>
          <input type="radio" name={name} checked={option.value === p.value} onChange={() => p.onChange(option.value)} />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}

export function Field(p: { label: string; hint?: ComponentChildren; error?: string | null; children: (id: string, describedBy: string | undefined) => ComponentChildren }) {
  const id = useId();
  const note = p.error || p.hint ? `${id}-note` : undefined;
  return (
    <div class="field">
      <label for={id}>{p.label}</label>
      {p.children(id, note)}
      {p.error ? (
        <p class="os-feld-fehler" id={note}>
          {p.error}
        </p>
      ) : (
        p.hint && (
          <p class="os-notiz" id={note}>
            {p.hint}
          </p>
        )
      )}
    </div>
  );
}

export const Progress = ({ value, label }: { value: number; label: string }) => (
  <div class="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
    <i style={{ transform: `scaleX(${value})` }} />
  </div>
);
