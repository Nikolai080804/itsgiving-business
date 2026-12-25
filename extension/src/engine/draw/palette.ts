/** Colours of the cards, taken from the design library's tokens.css. The only place with hex values. */
export const C = {
  white: '#ffffff',
  paper: '#f5f8fe',
  line: '#dde6f6',
  lineStrong: '#b0bfd8',

  navy: '#0d1636',
  navy2: '#3c4663',
  navy3: '#55658c',
  /** Darkest tone. Pure black is only for the bars of a film. */
  night: '#070d1f',

  /** Dims the room behind the person. */
  deep: '#0b1f57',

  lilac: '#c5d8fb',

  /** On dark ground. */
  onNight2: '#b4bdd3',
  nightGreen: '#5fcf9c',
  nightRed: '#ff8a80',
} as const;

/** Light of a rainbow from the inside out, as it adds to what is behind it. Dark at both ends: it has no edge. */
export const RAINBOW = ['#000000', '#2a0a5c', '#4a1c9e', '#1c4fd0', '#0f8f9c', '#1fae3c', '#a8b012', '#e8900c', '#e04a10', '#a81414', '#3c0404', '#000000'] as const;

export const FILM = { teal: '#0f5c66', orange: '#ff9d4a', subtitle: '#ffe066', black: '#000000' } as const;

/** '#rrggbb' with an opacity. */
export function fade(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
