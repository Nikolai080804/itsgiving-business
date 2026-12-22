/** Colours of the cards, taken from the design library's tokens.css. The only place with hex values. */
export const C = {
  white: '#ffffff',
  paper: '#f5f8fe',
  mist: '#ecf1fa',
  line: '#dde6f6',
  lineFirm: '#cdd8ea',
  lineStrong: '#b0bfd8',

  navy: '#0d1636',
  navy2: '#3c4663',
  navy3: '#55658c',
  /** Darkest tone. Pure black is never used. */
  night: '#070d1f',

  /** Dims the room behind the person. */
  deep: '#0b1f57',

  blue: '#1f5eff',
  blueDeep: '#1746c4',
  ice: '#eaf1ff',
  lilac: '#c5d8fb',

  green: '#0f7a55',
  greenSoft: '#e3f4ec',
  amber: '#8a5300',
  amberSoft: '#fdf0d5',
  bordeaux: '#8c1d2f',
  bordeauxSoft: '#f9e9ec',
  red: '#cf383e',
  redSoft: '#fdecea',

  /** The same meanings on dark ground. */
  onNight: '#eef2fa',
  onNight2: '#b4bdd3',
  nightBlue: '#8db9ff',
  nightGreen: '#5fcf9c',
  nightAmber: '#f0c36a',
  nightBordeaux: '#e87d8c',
  nightRed: '#ff8a80',
} as const;

/** Paper and ink of the drawn euro notes, by denomination. */
export const NOTE_COLOURS: Record<number, { paper: string; mid: string; ink: string }> = {
  5: { paper: '#e9ecec', mid: '#b9c2c1', ink: '#5d6b6a' },
  10: { paper: '#f8e3dd', mid: '#e3a597', ink: '#a63a2c' },
  20: { paper: '#dfe9f8', mid: '#98b6e2', ink: '#24509b' },
  50: { paper: '#fbe9cf', mid: '#edba74', ink: '#b3630e' },
  100: { paper: '#def0dc', mid: '#96cb93', ink: '#2d7a3a' },
  200: { paper: '#f8f0c9', mid: '#dfc862', ink: '#857012' },
};

/** '#rrggbb' with an opacity. */
export function fade(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
