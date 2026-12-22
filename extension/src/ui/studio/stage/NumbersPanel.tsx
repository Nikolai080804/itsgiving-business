import type { EngineStatus } from '../../../shared/protocol.ts';
import type { Numbers } from './local-engine.ts';

const shown = (value: number | boolean | string): string => (typeof value === 'number' ? String(Math.round(value * 100) / 100) : String(value));

/** For tuning. Closed for everybody else. */
export function NumbersPanel({ status, numbers }: { status: EngineStatus | null; numbers: Numbers }) {
  const rows: [string, number | boolean | string][] = [
    ['detector', status?.detector ?? 'off'],
    ['ms per look', status?.detectMs ?? 0],
    ...Object.entries(numbers),
  ];
  return (
    <details class="numbers">
      <summary>Detection numbers</summary>
      <dl>
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{shown(value)}</dd>
          </div>
        ))}
      </dl>
      {status?.error && <p class="os-notiz">Last problem: {status.error}</p>}
    </details>
  );
}
