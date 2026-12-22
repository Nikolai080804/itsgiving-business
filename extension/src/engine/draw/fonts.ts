export type ResolveUrl = (path: string) => string;

const LATIN =
  'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const LATIN_EXT =
  'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF';

const FILES = [
  { family: 'Anton', file: 'anton-latin.woff2', weight: '400', range: LATIN },
  { family: 'Anton', file: 'anton-latin-ext.woff2', weight: '400', range: LATIN_EXT },
  { family: 'Inter', file: 'inter-latin-wght.woff2', weight: '100 900', range: LATIN },
  { family: 'Inter', file: 'inter-latin-ext-wght.woff2', weight: '100 900', range: LATIN_EXT },
];

/** Loads the bundled fonts. A missing file is reported, and text falls back to a system font. */
export async function loadFonts(resolve: ResolveUrl): Promise<void> {
  const scope = globalThis as unknown as { document?: { fonts: FontFaceSet }; fonts?: FontFaceSet };
  const set = scope.document?.fonts ?? scope.fonts;
  if (!set) return;
  await Promise.all(
    FILES.map(async ({ family, file, weight, range }) => {
      try {
        const face = new FontFace(family, `url("${resolve(`fonts/${file}`)}") format("woff2")`, { weight, unicodeRange: range });
        await face.load();
        (set as unknown as Set<FontFace>).add(face);
      } catch (error) {
        console.warn(`[this could've been a meme] font ${file} did not load`, error);
      }
    }),
  );
}
