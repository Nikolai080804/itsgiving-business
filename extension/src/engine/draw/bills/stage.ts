/** Draws the party's room and bills with the graphics card, on a canvas of its own. */
import type { Rect } from '../layout.ts';
import { seenAt, type Bill, type Depth, type Flight } from './flight.ts';
import { BILL_FRAGMENT, BILL_VERTEX, ROOM_FRAGMENT, ROOM_VERTEX } from './shaders.ts';
import type { BillTextures } from './textures.ts';

type GL = WebGL2RenderingContext;
type Picture = ImageBitmap | OffscreenCanvas;
type Colour = readonly [number, number, number];

export interface Moment {
  mirrored: boolean;
  /** Milliseconds since the start. */
  elapsed: number;
  /** 0 to 1: how much party there is, how close the last beat is, the first moment. */
  on: number;
  beat: number;
  flash: number;
  gels: readonly [Colour, Colour];
  face: Rect;
  /** How well the person's outline can be trusted, and the outline: opacity in the alpha channel. */
  cut: number;
  person: OffscreenCanvas | null;
}

const COLUMNS = 22;
const ROWS = 9;
const FLOATS = 20;
/** Seconds the shutter is open. Shorter than a real camera's in the dark, so that one can read the money. */
const SHUTTER = 0.22 / 30;

function program(gl: GL, vertex: string, fragment: string): { use: WebGLProgram; at: (name: string) => WebGLUniformLocation | null } {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('no shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(made)?.map((one) => gl.getShaderInfoLog(one)).join(' ');
    throw new Error(`party shader: ${gl.getProgramInfoLog(made) ?? ''} ${logs ?? ''}`.slice(0, 400));
  }
  const known = new Map<string, WebGLUniformLocation | null>();
  return {
    use: made,
    at: (name) => {
      if (!known.has(name)) known.set(name, gl.getUniformLocation(made, name));
      return known.get(name) ?? null;
    },
  };
}

function texture(gl: GL, mips: boolean): WebGLTexture {
  const made = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, made);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return made;
}

export class Stage {
  readonly canvas: OffscreenCanvas;
  #gl: GL;
  #room: ReturnType<typeof program>;
  #bill: ReturnType<typeof program>;
  #frame: WebGLTexture;
  #person: WebGLTexture;
  #front: WebGLTexture;
  #back: WebGLTexture;
  #sheet: WebGLVertexArrayObject;
  #nothing: WebGLVertexArrayObject;
  #list: WebGLBuffer;
  #data = new Float32Array(FLOATS * 128);
  #holds: Picture | null = null;

  /** Null when there is no graphics card to use: software would be far too slow for a call. */
  static open(textures: BillTextures, slowIsFine = false): Stage | null {
    const canvas = new OffscreenCanvas(16, 16);
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: true, failIfMajorPerformanceCaveat: !slowIsFine });
    return gl ? new Stage(canvas, gl, textures) : null;
  }

  private constructor(canvas: OffscreenCanvas, gl: GL, { front, back }: BillTextures) {
    this.canvas = canvas;
    this.#gl = gl;
    this.#room = program(gl, ROOM_VERTEX, ROOM_FRAGMENT);
    this.#bill = program(gl, BILL_VERTEX, BILL_FRAGMENT);
    this.#frame = texture(gl, true);
    this.#person = texture(gl, false);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    const side = (image: ImageBitmap): WebGLTexture => {
      const made = texture(gl, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      return made;
    };
    this.#front = side(front);
    this.#back = side(back);
    this.#nothing = gl.createVertexArray();
    this.#sheet = gl.createVertexArray();
    this.#list = gl.createBuffer();
    this.#makeSheet();
  }

  get lost(): boolean {
    return this.#gl.isContextLost();
  }

  #makeSheet(): void {
    const gl = this.#gl;
    const at: number[] = [];
    const corners: number[] = [];
    for (let y = 0; y <= ROWS; y++) for (let x = 0; x <= COLUMNS; x++) at.push(x / COLUMNS, y / ROWS);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLUMNS; x++) {
        const i = y * (COLUMNS + 1) + x;
        corners.push(i, i + 1, i + COLUMNS + 1, i + 1, i + COLUMNS + 2, i + COLUMNS + 1);
      }
    }
    gl.bindVertexArray(this.#sheet);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(at), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(corners), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#list);
    gl.bufferData(gl.ARRAY_BUFFER, this.#data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 5; i++) {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(i + 1, 1);
    }
    gl.bindVertexArray(null);
  }

  /** A new camera picture. Both passes of one frame share the upload. */
  #take(frame: Picture): void {
    const gl = this.#gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.#frame);
    if (this.#holds === frame) return;
    this.#holds = frame;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** The next picture may be the same object with new content. */
  newFrame(): void {
    this.#holds = null;
  }

  #common(p: ReturnType<typeof program>, m: Moment, w: number, h: number): void {
    const gl = this.#gl;
    gl.useProgram(p.use);
    gl.uniform2f(p.at('uSize'), w, h);
    gl.uniform1f(p.at('uMirror'), m.mirrored ? -1 : 1);
    gl.uniform1f(p.at('uTime'), m.elapsed / 1000);
    gl.uniform1f(p.at('uOn'), m.on);
    gl.uniform1f(p.at('uBeat'), m.beat);
    gl.uniform1f(p.at('uFlash'), m.flash);
    gl.uniform3fv(p.at('uGelA'), m.gels[0]);
    gl.uniform3fv(p.at('uGelB'), m.gels[1]);
    gl.uniform4f(p.at('uFace'), (m.face.x + m.face.w / 2) / w, (m.face.y + m.face.h / 2) / h, m.face.w / 2 / w, m.face.h / 2 / h);
    gl.uniform1i(p.at('uFrame'), 0);
  }

  /** The camera picture in party light, filling the canvas. */
  room(frame: Picture, m: Moment): void {
    const gl = this.#gl;
    const { width: w, height: h } = frame;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    this.#take(frame);
    this.#common(this.#room, m, w, h);
    gl.bindVertexArray(this.#nothing);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** A clear canvas, for bills that go over something drawn elsewhere. */
  clear(): void {
    this.#gl.clearColor(0, 0, 0, 0);
    this.#gl.clear(this.#gl.COLOR_BUFFER_BIT);
  }

  /** The bills at these depths, furthest first. `ahead` is the time since the flight's last step, in seconds. */
  bills(flight: Flight, m: Moment, depths: readonly Depth[], ahead: number, fade: number): void {
    const gl = this.#gl;
    const { width: w, height: h } = this.canvas;
    const { room } = flight;
    const list = flight.bills.filter((b) => depths.includes(b.depth) && (b.depth !== 'behind' || m.cut > 0) && inPicture(b, flight));
    if (!list.length) return;
    list.sort((a, b) => a.p[2] - b.p[2]);
    if (this.#data.length < list.length * FLOATS) this.#data = new Float32Array(list.length * FLOATS * 2);
    list.forEach((b, i) => {
      const { p, v, q, w: spin } = b;
      this.#data.set([p[0] + v[0] * ahead, p[1] + v[1] * ahead, p[2] + v[2] * ahead, fade, ...q, ...v, b.bend, ...spin, b.wave, b.axis, b.seed, b.depth === 'behind' ? 1 : 0, 0], i * FLOATS);
    });

    this.#common(this.#bill, m, w, h);
    const { at } = this.#bill;
    gl.uniform3f(at('uRoom'), room.w, room.h, room.distance);
    gl.uniform1f(at('uShutter'), SHUTTER);
    gl.uniform1f(at('uLens'), h * 0.0068);
    gl.uniform1f(at('uCut'), m.cut);
    const units: [string, WebGLTexture][] = [['uFront', this.#front], ['uBack', this.#back], ['uPerson', this.#person]];
    units.forEach(([name, one], i) => {
      gl.activeTexture(gl.TEXTURE1 + i);
      gl.bindTexture(gl.TEXTURE_2D, one);
      gl.uniform1i(at(name), 1 + i);
    });
    const outline = m.cut > 0 ? m.person : null;
    if (outline) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, outline);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // Paper that rolls over itself: first what is solid, which hides what is behind it. Then the soft edges,
    // which hide nothing. In one go an edge would cut a hole into the paper behind it.
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(this.#sheet);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#list);
    gl.bufferData(gl.ARRAY_BUFFER, this.#data.subarray(0, list.length * FLOATS), gl.DYNAMIC_DRAW);
    for (const core of [true, false]) {
      gl.uniform1f(at('uCore'), core ? 1 : 0);
      gl.depthMask(core);
      gl.drawElementsInstanced(gl.TRIANGLES, COLUMNS * ROWS * 6, gl.UNSIGNED_SHORT, 0, list.length);
    }
    gl.depthMask(true); // otherwise the next clear would leave the depth as it is
    gl.bindVertexArray(null);
  }
}

function inPicture({ p }: Bill, { room }: Flight): boolean {
  const s = seenAt(room, p[2]);
  return Math.abs(p[0] * s) < room.w / 2 + s && Math.abs(p[1] * s) < room.h / 2 + s && p[2] < room.distance * 0.92;
}
