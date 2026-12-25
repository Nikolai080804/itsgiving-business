/**
 * The learned reader: a few small nets, trained by test/bench/train.py on recordings
 * of people who showed the signs. It knows how a sign looks as a whole, where the rules know what it has to have. Runs in far less than a
 * millisecond, without a library.
 */
import { clamp } from '../geometry.ts';

export interface Weights {
  /** 'none' comes first, then gestures. */
  classes: string[];
  mean: string;
  std: string;
  /** Each net is a list of layers. Numbers are 16 bit, times `scale`, packed as base64. */
  nets: { rows: number; cols: number; scale: number; weight: string; bias: string }[][];
}

function bytes(text: string): ArrayBuffer {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out.buffer;
}
const floats = (text: string): Float32Array => new Float32Array(bytes(text));

interface Layer {
  rows: number;
  cols: number;
  weight: Float32Array;
  bias: Float32Array;
}

export interface Opinion {
  /** How sure it is of every class, together 1. In the order of `classes`. */
  shares: Float32Array;
  /** What the nets make of the picture before they name it. Pictures of one sign lie close together. */
  look: Float32Array;
}

export class Learned {
  readonly classes: readonly string[];
  readonly #mean: Float32Array;
  readonly #std: Float32Array;
  readonly #nets: Layer[][];

  constructor(weights: Weights) {
    this.classes = weights.classes;
    this.#mean = floats(weights.mean);
    this.#std = floats(weights.std);
    this.#nets = weights.nets.map((net) => net.map(({ rows, cols, scale, weight, bias }) => (
      { rows, cols, weight: Float32Array.from(new Int16Array(bytes(weight)), (v) => v * scale), bias: floats(bias) }
    )));
    const fits = weights.nets.every((net, n) => net.every((layer, i) => (
      this.#nets[n]![i]!.weight.length === layer.rows * layer.cols && this.#nets[n]![i]!.bias.length === layer.rows && layer.cols === (net[i - 1]?.rows ?? this.inputs)
    )));
    if (!fits || !weights.nets.length) throw new Error('These weights do not fit together');
  }

  get inputs(): number {
    return this.#mean.length;
  }

  read(features: Float32Array): Opinion {
    const input = features.map((v, i) => clamp((v - this.#mean[i]!) / this.#std[i]!, -5, 5));
    const shares = new Float32Array(this.classes.length);
    const looks: number[] = [];
    for (const net of this.#nets) {
      let values: Float32Array = input;
      net.forEach((layer, depth) => {
        const last = depth === net.length - 1;
        if (last) looks.push(...unitLong(values));
        values = through(layer, values, !last);
      });
      const top = Math.max(...values);
      const powers = values.map((v) => Math.exp(v - top));
      const sum = powers.reduce((a, b) => a + b, 0);
      powers.forEach((v, i) => (shares[i]! += v / sum / this.#nets.length));
    }
    return { shares, look: Float32Array.from(looks) };
  }
}

function through({ rows, cols, weight, bias }: Layer, input: Float32Array, bend: boolean): Float32Array {
  const out = new Float32Array(rows);
  for (let r = 0; r < rows; r++) {
    let sum = bias[r]!;
    for (let c = 0, at = r * cols; c < cols; c++, at++) sum += weight[at]! * input[c]!;
    out[r] = bend ? Math.max(0, sum) : sum;
  }
  return out;
}

function unitLong(values: Float32Array): Float32Array {
  const size = Math.hypot(...values) || 1;
  return values.map((v) => v / size);
}
