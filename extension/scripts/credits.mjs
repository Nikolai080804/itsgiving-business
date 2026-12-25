/** Writes pack/CREDITS.md from the data, so that nobody has to keep two lists. test/unit/pack.test.ts compares. */
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadPack } from './pack.mjs';

const link = (text, url) => (url ? `[${text}](${encodeURI(decodeURI(url)).replace(/\(/g, '%28').replace(/\)/g, '%29')})` : text);
const row = (name, { author, license, licenseUrl, sourceUrl }) => `| ${name} | ${author.replace(/\|/g, '/')} | ${link(license, licenseUrl)} | ${link('source', sourceUrl)} |`;
const table = (rows) => ['| What | By | Licence | Where from |', '|---|---|---|---|', ...rows].join('\n');

export async function credits() {
  const { pack, bills } = await loadPack({ free: true });
  const memes = pack.reactions.filter((one) => one.kind === 'meme' && one.media);
  return `# Credits

Made by \`npm run credits\` from the data in this folder. Do not edit by hand.

## Memes

The memes are film stills, stock photos and drawings that belong to somebody. Their pictures are not
in this repository. \`reactions.json\` names the owner of each one, as far as we could find out.
${memes.length ? `\n${table(memes.map((one) => row(one.title, one.credit)))}\n` : ''}
## Sounds

${table(pack.sounds.map((one) => row(one.title, one.credit)))}

Tracks with a CC BY licence were cut, and "Disco" was mixed with the air horn above.

## Dollar bills

${table(bills.map((one) => row(one.title, one.credit)))}

## Quotes

Short lines from films and series, word for word. Every quote in \`characters.json\` carries the page we checked it on.
`;
}

if (import.meta.filename === process.argv[1]) {
  await writeFile(join(import.meta.dirname, '../pack/CREDITS.md'), await credits());
}
