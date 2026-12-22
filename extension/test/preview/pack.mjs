/** A pack for the previews, from whatever pack files exist so far. Quotes are placeholders on purpose. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const nameOf = (file) =>
  file
    .replace(/\.\w+$/, '')
    .split('-')
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');

export function previewPack(root) {
  const local = path.join(root, '../local');
  const list = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => !f.startsWith('.')) : []);
  const sounds = list(path.join(local, 'sounds')).map((file) => ({
    id: file.replace(/\.\w+$/, ''),
    title: nameOf(file).replace(/ (\w)/g, (m) => m.toLowerCase()),
    media: { store: 'pack', key: file },
    durationMs: 1800,
    origin: 'pack',
  }));
  const soundOf = (id) => sounds.find((s) => s.id === id)?.media ?? null;
  const reactions = JSON.parse(readFileSync(path.join(root, 'pack/reactions.json'), 'utf8')).map((r) => ({
    captions: [],
    ...r,
    ...(r.kind === 'meme' && { media: { store: 'pack', key: r.media } }),
    sound: soundOf(r.sound),
    enabled: true,
    origin: 'pack',
  }));
  const people = list(path.join(local, 'portraits')).map((file) => ({
    id: file.replace(/\.\w+$/, ''),
    name: nameOf(file),
    role: 'Role from the pack',
    portrait: { store: 'pack', key: file },
    credit: { author: 'Photographer', license: 'CC BY 4.0', sourceUrl: 'https://example.org' },
    aliases: [],
    riskyAliases: [],
    enabled: true,
    quotes: [1, 2, 3].map((n) => ({
      id: `${file}-${n}`,
      text: '[Quote from the pack, one or two sentences long, to check the layout.]',
      translated: n === 2,
      original: n === 2 ? '[Wording in the original language]' : undefined,
      year: '2017',
      occasion: '[Occasion]',
      sourceUrl: 'https://example.org',
      fits: [],
    })),
  }));
  return { version: 1, reactions, people, sounds, requestPhrases: ['what would x say'], buzzwords: ['synergy'] };
}
