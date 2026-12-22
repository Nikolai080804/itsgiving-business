import { tokenize } from './normalize.ts';

const MAX = 70;
/** Words that look unfinished at the end of a shortened headline. */
const LOOSE = /(?:\s+(?:a|an|the|this|that|our|my|in|on|at|of|to|for|with|and|or|but|is|are|we|by|from|as))+$/i;
const EDGE = /^[^\p{L}\p{N}€$£]+|[^\p{L}\p{N}%€$£]+$/gu;

function firstSentence(text: string): string {
  return text.split(/(?<=[\p{L}\p{N}]{2,}[.!?])\s+/u)[0] ?? '';
}

function withoutFillers(text: string): string {
  return tokenize(text)
    .filter((t) => !t.filler)
    .map((t) => t.raw)
    .filter(Boolean)
    .join(' ');
}

function cut(text: string): string {
  if (text.length <= MAX) return text;
  const end = text.lastIndexOf(' ', MAX);
  return text.slice(0, end > 0 ? end : MAX).replace(LOOSE, '');
}

/** Speech to a banner headline. Empty when there was nothing but noise. */
export function toHeadline(text: string): string {
  const clean = withoutFillers(firstSentence(text.trim().replace(/\s+/g, ' ')));
  const short = cut(clean.replace(EDGE, '')).replace(EDGE, '');
  return short.charAt(0).toUpperCase() + short.slice(1);
}
