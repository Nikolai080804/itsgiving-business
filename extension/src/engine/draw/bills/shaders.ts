/**
 * The two programs of the party. `ROOM` lights the camera picture, `BILL` draws the money. Both take
 * their light from the same functions, which is what makes the bills belong to the room.
 *
 * All light is added up in linear light, as a camera sees it, and turned back into picture values at the end.
 */

const HEAD = `#version 300 es
precision highp float;
uniform vec2 uSize;       // picture in pixels
uniform float uMirror;    // -1 in the user's own mirrored preview
uniform float uTime;      // seconds
uniform float uOn;        // 0 to 1, how much party there is
uniform float uBeat;      // 1 on the beat, falling
uniform float uFlash;     // the first moment
uniform vec3 uGelA;       // light from the upper left
uniform vec3 uGelB;       // light from the upper right
uniform vec4 uFace;       // middle and half size, 0 to 1, y down, unmirrored
uniform sampler2D uFrame;
`;

const LIGHT = `
const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
vec3 linear(vec3 c) { return c * c * (c * 0.305 + 0.682) + c * 0.0125; }
vec3 screen(vec3 c) { return max(1.055 * pow(max(c, 0.0), vec3(0.41666)) - 0.055, 0.0); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// Light on this place of the picture before the party, without the detail of what stands there.
vec3 around(vec2 uv, float lod) {
  vec2 d = exp2(lod) / uSize * 0.6;
  vec3 c = textureLod(uFrame, uv, lod).rgb * 2.0;
  c += textureLod(uFrame, uv + vec2(d.x, d.y), lod).rgb + textureLod(uFrame, uv + vec2(-d.x, d.y), lod).rgb;
  c += textureLod(uFrame, uv + vec2(d.x, -d.y), lod).rgb + textureLod(uFrame, uv - d, lod).rgb;
  return linear(c / 6.0);
}

// Two coloured lamps under the ceiling. p: picture heights from the middle, y up.
vec3 lamps(vec2 p) {
  float wide = uSize.x / uSize.y * 0.5;
  float sway = sin(uTime * 0.9) * 0.18;
  float a = exp(-dot(p - vec2(-wide * 0.95 + sway, 0.42), p - vec2(-wide * 0.95 + sway, 0.42)) * 1.25);
  float b = exp(-dot(p - vec2(wide * 0.95 + sway, 0.36), p - vec2(wide * 0.95 + sway, 0.36)) * 1.25);
  return uGelA * a * (0.62 + 0.55 * uBeat) + uGelB * b * (1.05 - 0.4 * uBeat);
}

// What a turning mirror ball throws on the wall: rows of small patches that all travel the same way,
// slower and longer the further they are from the ball. The ball hangs above the picture, out of sight.
vec3 patches(vec2 p, float deep) {
  vec3 d = normalize(vec3(p.x - 0.12, p.y - 0.78, deep));
  float lat = asin(d.y) * 9.5;
  float row = floor(lat);
  float around = max(5.0, floor(58.0 * cos((row + 0.5) / 9.5)));
  float lon = (atan(d.x, d.z) / 6.2832 + uTime * 0.021 + hash(vec2(row, 3.0))) * around;
  vec2 cell = vec2(floor(lon), row);
  vec2 q = vec2(fract(lon), fract(lat)) - 0.5 - (vec2(hash(cell), hash(cell + 7.0)) - 0.5) * 0.34;
  float luck = hash(cell + 19.0);
  // A mirror is a small square, the light has blurred it.
  float r = length(max(abs(q) - 0.03, 0.0)) / mix(0.13, 0.26, hash(cell + 31.0));
  float spot = 1.0 - smoothstep(0.15, 1.0, r);
  float shine = luck < 0.42 ? 0.0 : mix(0.35, 1.0, hash(cell + 43.0));
  shine *= 0.85 + 0.15 * sin(uTime * 7.0 + luck * 40.0);
  vec3 tint = luck > 0.86 ? uGelA * 1.5 : luck > 0.74 ? uGelB * 1.5 : vec3(1.0, 0.93, 0.8);
  return tint * spot * shine;
}
`;

export const ROOM_VERTEX = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.999, 1.0);
}`;

export const ROOM_FRAGMENT = `${HEAD}${LIGHT}
in vec2 vUv;
out vec4 outColour;
void main() {
  vec2 uv = vec2(uMirror < 0.0 ? 1.0 - vUv.x : vUv.x, 1.0 - vUv.y);
  vec3 seen = linear(texture(uFrame, uv).rgb);
  vec2 p = vec2((uv.x - 0.5) * uSize.x / uSize.y, 0.5 - uv.y);

  // How much light falls here now decides how much a new lamp changes. Partly the whole room, partly this corner.
  float whole = dot(around(vec2(0.5), 9.0), LUM);
  float here = dot(around(uv, 6.0), LUM);
  float lit = clamp(2.1 * sqrt((whole + 0.012) * (here + 0.012)), 0.05, 1.0);

  // A bright office gets darker, a dark room hardly: there the lamps do the work.
  float dim = mix(0.76, 0.36, smoothstep(0.02, 0.24, whole));
  float edge = 1.0 - 0.38 * smoothstep(0.35, 1.05, length(p * vec2(0.8, 1.0)));
  vec3 lamp = lamps(p) * mix(0.21, 0.46, smoothstep(0.02, 0.3, whole));
  vec3 spots = patches(p, 1.25) * mix(0.34, 0.66, smoothstep(0.02, 0.3, whole));

  // A patch that crosses the eyes should not blind anybody.
  vec2 off = (uv - uFace.xy) / (uFace.zw * vec2(1.05, 1.15) + 0.001);
  spots *= mix(0.45, 1.0, smoothstep(0.55, 1.1, length(off)));

  vec3 light = lamp + spots;
  vec3 gain = vec3(dim * edge) + min(light / lit, vec3(4.2));
  vec3 made = seen * gain;
  // Air is never quite clear: the lamps show in it, a little more where it swirls.
  float smoke = 0.55 + 0.9 * noise(p * 2.3 + vec2(uTime * 0.16, -uTime * 0.05)) * noise(p * 4.1 - vec2(uTime * 0.1, 0.0));
  made += lamp * smoke * 0.05 + light * 0.012;
  made *= 1.0 + 0.7 * uFlash;
  // Bright places run into white softly instead of being cut off.
  made = mix(made, 0.62 + 0.38 * (1.0 - exp(-(made - 0.62) / 0.38)), step(0.62, made));

  vec3 result = mix(texture(uFrame, uv).rgb, screen(made), uOn);
  // Hides the steps between dark tones.
  result += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;
  outColour = vec4(result, 1.0);
}`;

export const BILL_VERTEX = `${HEAD}
layout(location = 0) in vec2 aAt;      // 0 to 1 over the bill
layout(location = 1) in vec4 aPlace;   // where, and how much of it is there
layout(location = 2) in vec4 aTurn;
layout(location = 3) in vec4 aSpeed;   // and the bend
layout(location = 4) in vec4 aSpin;    // and the wave
layout(location = 5) in vec4 aExtra;   // direction of the bend, seed, 1 = behind the person
uniform vec3 uRoom;                    // picture at the person in bills, distance of the camera
uniform float uShutter;                // seconds
uniform float uLens;                   // pixels of blur per share of the distance

out vec2 vUv;
out vec3 vNormal;
out vec3 vAt;
out vec2 vMove;       // pixels during the exposure
out float vSoft;      // pixels
flat out vec2 vPer;   // share of the bill per pixel, seen from the front
flat out vec4 vExtra;
out float vHere;

const vec2 BILL = vec2(1.0, 0.425);
vec3 turn(vec4 q, vec3 v) { vec3 t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
vec4 seen(vec3 p) {
  float w = uRoom.z - p.z;
  return vec4(p.x * uMirror * uRoom.z * 2.0 / uRoom.x, p.y * uRoom.z * 2.0 / uRoom.y, 0.0, w);
}

void main() {
  float away = uRoom.z - aPlace.z;
  float perPixel = away / uRoom.z * uRoom.x / uSize.x;   // bills per pixel here
  float off = aPlace.z / away;
  float soft = 0.75 + uLens * (off > 0.0 ? off * (1.0 + 0.45 * off) : -off);
  float fast = length(aSpeed.xyz) * uShutter / perPixel;
  // The sheet is larger than the paper, so that its blurred edge has somewhere to go.
  vec2 margin = min(vec2(0.6), (soft * 1.6 + fast * 0.55 + 1.5) * perPixel / BILL);
  vec2 uv = mix(-margin, 1.0 + margin, aAt);
  vec2 flat2 = (uv - 0.5) * BILL * vec2(1.0, -1.0);

  // Paper bends but does not stretch: walk along the bend and add up the steps.
  vec2 along = vec2(cos(aExtra.x), sin(aExtra.x));
  float s = dot(flat2, along);
  float across = dot(flat2, vec2(-along.y, along.x));
  float x = 0.0, z = 0.0, angle = 0.0;
  for (int i = 0; i < 6; i++) {
    float at = s * (float(i) + 0.5) / 6.0;
    angle = aSpeed.w * at + aSpin.w * sin(at * 6.3 + aExtra.y * 6.0);
    x += cos(angle); z += sin(angle);
  }
  angle = aSpeed.w * s + aSpin.w * sin(s * 6.3 + aExtra.y * 6.0);
  x *= s / 6.0; z *= s / 6.0;
  // One corner that has been folded in a pocket.
  float corner = max(0.0, abs(across) * 1.6 + s * sign(aExtra.y - 0.5) - 0.36);
  z += corner * corner * 1.5 * (aExtra.y - 0.4);
  vec3 body = vec3(along * x + vec2(-along.y, along.x) * across, z);
  vec3 normal = vec3(-along * sin(angle), cos(angle));

  vec3 arm = turn(aTurn, body);
  vec3 p = aPlace.xyz + arm;
  vec3 before = p - (aSpeed.xyz + cross(aSpin.xyz, arm)) * uShutter;
  vec4 now = seen(p), then = seen(before);
  vMove = (now.xy / now.w - then.xy / max(then.w, 0.05)) * 0.5 * uSize;
  float longest = length(vMove);
  vMove *= min(1.0, 0.06 * uSize.y / max(longest, 0.001));
  vUv = uv;
  vNormal = turn(aTurn, normal);
  vAt = p;
  vSoft = soft;
  vPer = perPixel / BILL;
  vExtra = aExtra;
  vHere = aPlace.w;
  now.z = (clamp(1.0 - now.w / (uRoom.z * 2.4), 0.0, 1.0) * -1.9 + 0.95) * now.w;
  gl_Position = now;
}`;

export const BILL_FRAGMENT = `${HEAD}${LIGHT}
uniform sampler2D uFront;
uniform sampler2D uBack;
uniform sampler2D uPerson;
uniform float uCut;        // 1 when the person's outline can be trusted
uniform vec3 uRoom;
uniform float uCore;       // 1 draws the solid part of the bills, 0 the soft fringe around it
in vec2 vUv;
in vec3 vNormal;
in vec3 vAt;
in vec2 vMove;
in float vSoft;
flat in vec2 vPer;
flat in vec4 vExtra;
in float vHere;
out vec4 outColour;

const int TAPS = 7;

void main() {
  vec2 dx = dFdx(vUv), dy = dFdy(vUv);
  vec2 pixel = vec2(length(vec2(dx.x, dy.x)), length(vec2(dx.y, dy.y)));
  // Where the paper turns away from the camera these numbers explode.
  pixel = min(pixel, vPer * 8.0);
  vec2 blur = pixel * vSoft + 1e-5;
  vec2 smear = dx * vMove.x + dy * vMove.y;
  smear *= min(1.0, 0.5 / max(length(smear), 1e-4));

  vec3 look = normalize(vec3(0.0, 0.0, uRoom.z) - vAt);
  vec3 n = normalize(vNormal);
  float facing = dot(n, look);
  bool front = facing > 0.0;
  // The outline of a bend is as soft as the edge of the paper.
  float turned = smoothstep(0.0, 1.0, abs(facing) / (fwidth(facing) * (vSoft + 0.5) + 1e-5));
  // Used money is never flat: soft dents all over and the fold in the middle.
  vec2 dent = vec2(noise(vUv * vec2(7.0, 3.0) + vExtra.y * 90.0), noise(vUv * vec2(6.0, 3.4) + vExtra.y * 50.0 + 9.0)) - 0.5;
  dent += (vec2(noise(vUv * vec2(23.0, 10.0) + vExtra.y * 30.0), noise(vUv * vec2(21.0, 11.0) - vExtra.y * 70.0)) - 0.5) * 0.45;
  float fold = exp(-pow((vUv.x - 0.5) * 34.0, 2.0)) * sign(vUv.x - 0.5) * step(0.45, vExtra.y);
  n = normalize(n + vec3(dent.x + fold * 0.5, dent.y, 0.0) * 0.34);
  if (!front) n = -n;

  // Everything that crossed this pixel while the shutter was open.
  float cover = 0.0;
  vec3 ink = vec3(0.0);
  float start = hash(gl_FragCoord.xy + vExtra.y * 100.0) - 0.5;
  bool swap = front == (uMirror < 0.0);
  vec2 gx = dx * (0.8 + vSoft * 0.8), gy = dy * (0.8 + vSoft * 0.8);
  for (int i = 0; i < TAPS; i++) {
    vec2 at = vUv + smear * ((float(i) + 0.5 + start * 0.8) / float(TAPS) - 0.5);
    vec2 inside = clamp((at + blur) / (2.0 * blur), 0.0, 1.0) * clamp((1.0 - at + blur) / (2.0 * blur), 0.0, 1.0);
    inside = inside * inside * (3.0 - 2.0 * inside);
    float c = inside.x * inside.y;
    vec2 t = clamp(at, 0.004, 0.996);
    if (swap) t.x = 1.0 - t.x;
    vec3 seen = front ? textureGrad(uFront, t, gx, gy).rgb : textureGrad(uBack, t, gx, gy).rgb;
    ink += linear(seen) * c;
    cover += c;
  }
  float solid = cover / float(TAPS) * turned;
  if (solid < 0.01 || (solid > 0.92) != (uCore > 0.5)) discard;
  vec3 paper = ink / cover;
  float alpha = solid * vHere;

  // The light the camera picture already has, first of all on the face: that is what stands next to the bills.
  vec2 uv = gl_FragCoord.xy / uSize;
  uv = vec2(uMirror < 0.0 ? 1.0 - uv.x : uv.x, 1.0 - uv.y);
  vec3 whole = around(vec2(0.5), 9.0), here = around(uv, 7.0), skin = around(uFace.xy, 5.0);
  float bright = dot(whole, LUM);
  float room = clamp(max(dot(skin, LUM) * 2.2, bright * 1.9), 0.09, 0.95);
  room = mix(room, room * clamp(dot(here, LUM) / (bright + 0.004), 0.45, 1.5), 0.45);
  vec3 hue = whole + here * 0.5 + 0.01;
  hue = mix(vec3(1.0), hue / dot(hue, LUM), 0.3);

  vec2 p = vec2((uv.x - 0.5) * uSize.x / uSize.y, 0.5 - uv.y);
  float some = smoothstep(0.02, 0.3, bright);
  float dim = mix(0.86, 0.5, smoothstep(0.02, 0.24, bright));
  vec3 fromFront = normalize(vec3(0.15, 0.25, 1.0));
  vec3 fromA = normalize(vec3(-0.8, 0.75, 0.35)), fromB = normalize(vec3(0.8, 0.7, 0.3));
  // Paper lets some light through, so the side turned away is dark but not black.
  float key = max(dot(n, fromFront), 0.0) + 0.22 * max(-dot(n, fromFront), 0.0);
  float a = max(dot(n, fromA), 0.0) + 0.3 * max(-dot(n, fromA), 0.0);
  float b = max(dot(n, fromB), 0.0) + 0.3 * max(-dot(n, fromB), 0.0);
  vec3 light = hue * room * dim * (0.34 + 0.2 * n.y + 1.0 * key);
  vec3 lamp = lamps(p);
  float strength = mix(0.5, 0.66, some);
  light += (lamp * 0.3 + (mix(uGelA, vec3(dot(uGelA, LUM)), 0.3) * a * (0.62 + 0.55 * uBeat) + mix(uGelB, vec3(dot(uGelB, LUM)), 0.3) * b * (1.05 - 0.4 * uBeat)) * 0.42) * strength * uOn;
  light += patches(p * 1.15 + vAt.z * 0.11, 1.25) * mix(0.32, 0.5, some) * (0.35 + 0.65 * key) * uOn;
  vec3 made = paper * light * (1.0 + 0.7 * uFlash);
  // A faint sheen when a light grazes the ink.
  float sheen = pow(max(dot(n, normalize(look + fromA)), 0.0), 24.0) * uGelA.r + pow(max(dot(n, normalize(look + fromFront)), 0.0), 30.0);
  made += hue * room * dim * sheen * 0.05;
  made = mix(made, 0.62 + 0.38 * (1.0 - exp(-(made - 0.62) / 0.38)), step(0.62, made));

  if (vExtra.z > 0.5) alpha *= uCut * (1.0 - texture(uPerson, uv).a);
  if (alpha < 0.01) discard;
  outColour = vec4(screen(made) * alpha, alpha);
}`;
