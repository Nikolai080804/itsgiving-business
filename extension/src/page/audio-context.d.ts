/** Chrome's way to pick where an AudioContext plays. TypeScript does not ship it. */
interface AudioContextOptions {
  sinkId?: string | { type: 'none' };
}
