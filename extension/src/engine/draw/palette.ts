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
  /** Darkest tone. Pure black is only for the bars of a film. */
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

/** Disco lights and dancers. */
export const NEON = ['#ff2e93', '#19d3ff', '#ffd92e', '#8f5bff', '#38f28b'] as const;

/** The wall of a dark disco, multiplied onto the picture. */
export const ROOM = { top: '#1b1240', bottom: '#3a1a5e' } as const;

/** Bull and bear in their suits. */
export const DANCERS = {
  bull: { fur: '#c9763a', dark: '#8c4a1f', muzzle: '#f0c9a0', suit: '#19b56b', tie: '#ffd92e' },
  bear: { fur: '#8a5a3c', dark: '#5f3a24', muzzle: '#d9b18c', suit: '#e23b55', tie: '#19d3ff' },
} as const;

/** From the outside in. */
export const RAINBOW = ['#ff4d4d', '#ff9a3d', '#ffe14d', '#4fd97a', '#45a6ff', '#7a6bff', '#d06bff'] as const;

export const FILM = { teal: '#0f5c66', orange: '#ff9d4a', subtitle: '#ffe066', black: '#000000' } as const;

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
