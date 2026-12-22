/** Line icons on a 20 px grid, 1.5 px stroke, one colour. */
const PATHS = {
  stage: 'M2.5 5.5h9.5v9H2.5zM12 9l5.5-3v8L12 11',
  memes: 'M3 3.5h14v13H3zM3 13l4-4 3.5 3.5L13 10l4 4M12.5 7.2h.01',
  sounds: 'M3 8v4h3l4 3.5v-11L6 8zM13 7.5a3.5 3.5 0 0 1 0 5M15.3 5a7 7 0 0 1 0 10',
  mute: 'M3 8v4h3l4 3.5v-11L6 8zM13.5 8l4 4M17.5 8l-4 4',
  quotes: 'M8 6H3.5v5H8zm0 5c0 2-1 3-3 3.5M16.5 6H12v5h4.5zm0 5c0 2-1 3-3 3.5',
  settings: 'M3 6h7M14 6h3M3 14h3M10 14h7M12 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 12a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  search: 'M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM13 13l3.5 3.5',
  close: 'M5 5l10 10M15 5L5 15',
  play: 'M6.5 4.5v11l9-5.5z',
  stop: 'M5.5 5.5h9v9h-9z',
  upload: 'M10 13V4M6.5 7.5L10 4l3.5 3.5M3.5 13v3.5h13V13',
  download: 'M10 4v9M6.5 9.5L10 13l3.5-3.5M3.5 13v3.5h13V13',
  trash: 'M4 6h12M8 6V4h4v2M5.5 6l.8 10.5h7.4L14.5 6M8.5 9v5M11.5 9v5',
  edit: 'M4 16l.8-3.5L13 4.3l2.7 2.7-8.2 8.2zM11.5 5.8l2.7 2.7',
  check: 'M4.5 10.5l3.5 3.5 7.5-8',
  shuffle: 'M3 6h3l8 8h3M14.5 11.5L17 14l-2.5 2.5M3 14h3l2-2M12 8l2-2h3M14.5 3.5L17 6l-2.5 2.5',
  clear: 'M3.5 4.5h13v11h-13zM7.5 7.5l5 5M12.5 7.5l-5 5',
  face: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM7.5 8.5h.01M12.5 8.5h.01M7.5 12.5h5',
  record: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  external: 'M8 4H4v12h12v-4M11.5 4H16v4.5M16 4l-7 7',
  back: 'M12 4.5L6.5 10l5.5 5.5',
  party: 'M3 17l3.8-9.5 5.7 5.7zM11 7.5c0-2 1-3.5 3-4M13.5 10c1.5-1 3-1 4 0M15.5 6.2h.01M9.5 3.5h.01M17 14h.01',
  rainbow: 'M2.5 15a7.5 7.5 0 0 1 15 0M5.5 15a4.5 4.5 0 0 1 9 0M8.5 15a1.5 1.5 0 0 1 3 0',
  film: 'M3 4h14v12H3zM6.5 4v12M13.5 4v12M3 8h3.5M3 12h3.5M13.5 8H17M13.5 12H17',
  clock: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 6v4l2.5 2',
  exit: 'M11 4H4v12h7M8.5 10H17M14 7l3 3-3 3',
} as const;

export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg class="icon" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
