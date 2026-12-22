/** Writes pack/CREDITS.md from the data, so that nobody has to keep two lists. test/unit/pack.test.ts compares. */
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadPack } from './pack.mjs';

const link = (text, url) => (url ? `[${text}](${encodeURI(decodeURI(url)).replace(/\(/g, '%28').replace(/\)/g, '%29')})` : text);
const row = (name, { author, license, licenseUrl, sourceUrl }) => `| ${name} | ${author.replace(/\|/g, '/')} | ${link(license, licenseUrl)} | ${link('source', sourceUrl)} |`;
const table = (rows) => ['| What | By | Licence | Where from |', '|---|---|---|---|', ...rows].join('\n');

export async function credits() {
  const { pack } = await loadPack({ free: true });
  const all = (await loadPack()).pack;
  const shared = new Set(pack.people.map((one) => one.id));
  const memes = pack.reactions.filter((one) => one.kind === 'meme');
  const { people } = pack;
  return `# Credits

Made by \`npm run credits\` from the data in this folder. Do not edit by hand.

## Memes in this repository

${table(memes.map((one) => row(one.title, one.credit)))}

The other memes the extension knows are film stills, stock photos and drawings that belong to somebody.
Their pictures are not here. \`reactions.json\` names the owner of each one, as far as we could find out.

## Portraits

${table(people.map((one) => row(one.name, one.credit)))}
${all.people.length > shared.size ? '\nPortraits without a clear licence are left out here as well.\n' : ''}
"cropped" means that we cut the photo to 480 x 600. Nothing else was changed.
Cropped CC BY-SA photos stay under the licence named in their row.

## Sounds

${table(pack.sounds.map((one) => row(one.title, one.credit)))}

## Quotes

Every quote in \`people.json\` carries the page we checked it on, and says so when it is a translation.
`;
}

if (import.meta.filename === process.argv[1]) {
  await writeFile(join(import.meta.dirname, '../pack/CREDITS.md'), await credits());
}
