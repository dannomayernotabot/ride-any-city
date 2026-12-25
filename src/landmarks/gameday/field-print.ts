import * as THREE from 'three';
import { patch } from '../../scene/materials';
import { BLANK, type Glyph, HIGH, INK, type Ink, LINE, type Spot, WIDE } from './field-ink';

// Everything flat with colours on it: the padded wall, banners, boards. All of it is one mesh of rectangles that never lie over
// each other. Each has three colours for the picture of field-ink.ts: the ground, the rim of a letter and its inside.

export type P3 = [number, number, number];
/** What a rectangle does. print: painted. led: shines. flash: stripes run through its ground. track: the field with the ball. run: a line of words that runs around. feed: the picture of the camera. lamp: floodlights. meter: how loud it is. */
export const FX = { print: 0, led: 1, flash: 2, track: 3, run: 4, feed: 5, lamp: 6, meter: 7 } as const;
export interface Paint { base: number; trim: number; fill: number; fx: number }
/** An upright plane: its upper left corner as seen by whoever looks at it, the way to the right and the way down. */
export interface Face { o: P3; r: P3; d: P3 }

const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (p: P3, q: P3, k: number): P3 => [p[0] + q[0] * k, p[1] + q[1] * k, p[2] + q[2] * k];
export const DOWN: P3 = [0, -1, 0];
/** The plane from a to b, both at the height top, seen from the side where a is on the left. */
export function between(a: P3, b: P3): { face: Face; long: number } {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); return { face: { o: a, r: [(b[0] - a[0]) / long, (b[1] - a[1]) / long, (b[2] - a[2]) / long], d: DOWN }, long };
}

export class Sheet {
  n = 0; readonly pos: Float32Array; readonly nor: Float32Array; readonly uv: Float32Array; readonly dye: Uint8Array[];
  constructor(readonly max: number, private ink: Ink) { this.pos = new Float32Array(max * 12); this.nor = new Float32Array(max * 12); this.uv = new Float32Array(max * 8); this.dye = [0, 1, 2].map(() => new Uint8Array(max * 16)); }
  /** One rectangle, x to the right and y down on its plane. spot: what is written on it, from its left edge to its right. bend: how far its edges turn away, as if it were stuffed. */
  put({ o, r, d }: Face, x: number, y: number, w: number, h: number, paint: Paint, [u, v, u2, v2]: number[] = [BLANK.x / WIDE, BLANK.y / HIGH, BLANK.x / WIDE, BLANK.y / HIGH], bend: [number, number] = [0, 0]) {
    if (this.n >= this.max || w < 1e-4 || h < 1e-4) return;
    const { pos, nor, uv, dye } = this, i = this.n++, n = cross(d, r), a = along(along(o, r, x), d, y);
    for (let k = 0; k < 4; k++) {
      const right = k === 1 || k === 2, low = k > 1, p = along(right ? along(a, r, w) : a, d, low ? h : 0), b = bend[right ? 1 : 0], c = Math.sqrt(1 - b * b), at = i * 12 + k * 3;
      pos.set(p, at); nor[at] = n[0] * c + r[0] * b; nor[at + 1] = n[1] * c + r[1] * b; nor[at + 2] = n[2] * c + r[2] * b;
      uv[i * 8 + k * 2] = right ? u2 : u; uv[i * 8 + k * 2 + 1] = low ? v2 : v;
      for (const [j, q] of [paint.base, paint.trim, paint.fill].entries()) { const s = i * 16 + k * 4; dye[j][s] = q >> 16; dye[j][s + 1] = (q >> 8) & 255; dye[j][s + 2] = q & 255; dye[j][s + 3] = j === 1 ? paint.fx : 0; }
    }
  }
  /** A whole picture in a rectangle. flip: the other way around. */
  picture(f: Face, x: number, y: number, w: number, h: number, { x: u, y: v, w: a, h: b }: Spot, paint: Paint, flip = false) { this.put(f, x, y, w, h, paint, flip ? [(u + a) / WIDE, v / HIGH, u / WIDE, (v + b) / HIGH] : [u / WIDE, v / HIGH, (u + a) / WIDE, (v + b) / HIGH]); }
  /** A line of text in the middle of a rectangle, and the rectangle around it. high: how high a capital is. */
  line(f: Face, x: number, y: number, w: number, h: number, s: string, high: number, paint: Paint) {
    const all = [...s].map((c) => this.ink.glyph.get(c)).filter((g): g is Glyph => !!g), wide = all.reduce((a, g) => a + (g.w / g.high) * high, 0), k = Math.min(1, (w * 0.96) / (wide || 1)), side = (w - wide * k) / 2;
    if (!all.length) { this.put(f, x, y, w, h, paint); return; }
    this.put(f, x, y, side, h, paint); this.put(f, x + w - side, y, side, h, paint);
    // The letters bring their own room above and below. What is left of the rectangle stays empty, what is too much is cut off.
    let u = x + side; const tall = (all[0].h / all[0].high) * high, room = Math.max(0, (h - tall) / 2), cut = Math.max(0, (tall - h) / 2 / tall);
    this.put(f, u, y, wide * k, room, paint); this.put(f, u, y + h - room, wide * k, room, paint);
    for (const g of all) { const q = (g.w / g.high) * high * k; if (g.x === BLANK.x) this.put(f, u, y + room, q, h - 2 * room, paint); else this.picture(f, u, y + room, q, h - 2 * room, { x: g.x, y: g.y + cut * g.h, w: g.w, h: g.h * (1 - 2 * cut) }, paint); u += q; }
  }
  /** A round pipe along some points. */
  pipe(at: P3[], thick: number, paint: Paint, sides = 8) {
    const ring = at.map((p, i): [P3, P3][] => {
      const a = at[Math.max(0, i - 1)], b = at[Math.min(at.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), t: P3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l], u: P3 = Math.abs(t[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1], v = cross(t, u);
      return Array.from({ length: sides }, (_, j) => { const w = (j * Math.PI * 2) / sides, n: P3 = [u[0] * Math.cos(w) + v[0] * Math.sin(w), u[1] * Math.cos(w) + v[1] * Math.sin(w), u[2] * Math.cos(w) + v[2] * Math.sin(w)]; return [along(p, n, thick), n]; });
    });
    for (let i = 0; i + 1 < ring.length; i++) for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides, four = [ring[i][j], ring[i][k], ring[i + 1][k], ring[i + 1][j]], q = this.n; this.put({ o: [0, 0, 0], r: [1, 0, 0], d: DOWN }, 0, 0, 1, 1, paint);
      if (this.n > q) four.forEach(([p, n], m) => { this.pos.set(p, q * 12 + m * 3); this.nor.set(n, q * 12 + m * 3); });
    }
  }
}

/** What the boards and the lines around the stands need to know. */
export interface Signs { uRow: { value: number }; uRun: { value: THREE.Color[] }; uPlay: { value: THREE.Vector4 }; uDown: { value: THREE.Vector4 }; uFeed: { value: THREE.Texture | null } }
export const signs = (): Signs => ({ uRow: { value: LINE.calm }, uRun: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] }, /** The ball, x and z, how loud it is, and whether the camera has a picture. */ uPlay: { value: new THREE.Vector4(0, 0, 0, 0) }, /** Where the play began, the line to reach, which way, and who. */ uDown: { value: new THREE.Vector4() }, uFeed: { value: null } });

const LOOK = /* glsl */ `
  float fx = floor(vTrim.a * 255. + .5), sRough = .62, sMetal = 0.; vec3 sGlow = vec3(0.), base = pow(vBase.rgb, vec3(2.2)), trim = pow(vTrim.rgb, vec3(2.2)), fill = pow(vFill.rgb, vec3(2.2)), c;
  vec2 uv = vInk, gx = dFdx(uv), gy = dFdy(uv), k = vec2(0.);
  if (fx == 4.) { base = uRun[0]; trim = uRun[1]; fill = uRun[2]; float turn_ = uTime * .16; /* whoever rides in below it sees it from behind */ uv = vec2(fract((gl_FrontFacing ? uv.x : -uv.x) + .2 * (floor(turn_) + smoothstep(.8, 1., fract(turn_)))), (${LINE.y}. + (uRow + clamp(uv.y, .03, .97)) * ${LINE.h}.) / ${HIGH}.); gx.y *= ${(LINE.h / HIGH).toFixed(6)}; gy.y *= ${(LINE.h / HIGH).toFixed(6)}; }
  if (fx == 2.) base = mix(base, base * 3.2 + .02, smoothstep(.45, .55, abs(fract((vAt.x + vAt.z) * .11 + vAt.y * .16 - uTime * .9) - .5) * 2.));
  if (fx == 3. || (fx == 5. && uPlay.w < .5)) { // the field from above, north on the left
    vec2 q = vec2((uv.x - .5) * 124., (uv.y - .5) * 60.), f = vec2(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y)))) + 1e-4; vec2 a = abs(q);
    float in_ = line_(q.x, 54.9, f.x) * line_(q.y, 24.4, f.y), play_ = line_(q.x, 45.72, f.x), way = uDown.z; c = mix(vec3(.004, .012, .03), mix(vec3(.02, .15, .03), vec3(.03, .2, .04), step(.5, fract(q.x / 9.144))), in_ * play_); c = mix(c, q.x < 0. ? vec3(.01, .05, .16) : vec3(.12, .4, .02), in_ * (1. - play_));
    c = mix(c, vec3(.5, .55, .5), in_ * play_ * line_(mod(q.x + 2.286, 4.572) - 2.286, .16, f.x) * .8);
    c += vec3(.0, .07, .16) * in_ * step(min(uDown.x, uDown.y), q.x) * step(q.x, max(uDown.x, uDown.y)); c = mix(c, vec3(.1, .35, 1.), in_ * line_(q.x - uDown.x, .35, f.x)); c = mix(c, vec3(1., .75, .02), in_ * line_(q.x - uDown.y, .35, f.x));
    vec2 b = q - vec2(uPlay.y, uPlay.x); float ring = length(b); c = mix(c, vec3(1.), 1. - smoothstep(1.7, 1.7 + f.x * 2., ring)); c = mix(c, vec3(.5, .13, .02), 1. - smoothstep(1.25, 1.25 + f.x * 2., length(b * vec2(.8, 1.5)))); c += vec3(.8) * exp(-pow((ring - 2. - fract(uTime * .8) * 5.) * 1.6, 2.)) * (1. - fract(uTime * .8)) * in_;
    vec2 g = vec2((uDown.x - q.x) * -way - 3.5, q.y - 27.2); float tip = step(0., g.x) * step(g.x, 9.) * step(abs(g.y), 1.3 * (1. - g.x / 9.)); c = mix(c, uDown.w > 0. ? vec3(.17, .49, .026) : vec3(.7, .05, .04), tip);
  } else if (fx == 5.) { // the picture of the camera, and a red light that says so
    c = 1. - exp(-texture(uFeed, vec2(uv.x, 1. - uv.y)).rgb * mix(.95, 1.3, uNight)); c = mix(c, c * c * (3. - 2. * c), .3); vec2 q = (uv - vec2(.05, .085)) * vec2(1.8, 1.); c = mix(c, vec3(.9, .02, .02) * (.55 + .45 * step(.5, fract(uTime * .7))), 1. - smoothstep(.02, .026, length(q)));
  }
  else if (fx == 7.) { float i = floor(uv.x * 30.), on = step(i / 30., uPlay.z + .06 * sin(uTime * 17. + i)), gap = step(.16, fract(uv.x * 30.)) * step(abs(uv.y - .5), .2 + .22 * i / 30.); c = base + mix(vec3(.12, .45, .02), mix(vec3(.9, .7, .02), vec3(.9, .06, .02), step(24., i)), step(16., i)) * gap * (.05 + .95 * on); }
  else { k = inkAt(uv, gx, gy); if (fx == 4.) k *= mix(1., .35, smoothstep(5.5, 11., max(length(gx * vec2(${WIDE}., ${HIGH}.)), length(gy * vec2(${WIDE}., ${HIGH}.))))); /* too small to read, words would shine as one white bar */ c = mix(mix(base, trim, k.y), mix(base, fill, k.y), k.x); }
  float led = step(.5, fx), dot_ = 1.;
  if (fx == 6.) { diffuseColor.rgb = vec3(.8); vec2 q = vec2(vAt.z * 1.1, vInk.y * 2.); sGlow = vec3(.92, .97, 1.) * (5. + 6. * uNight) * smoothstep(.5, .3, abs(fract(q.x) - .5)); }
  else if (led > .5) { // small lights, seen as such only from close by
    vec2 q = vec2(vAt.x + vAt.z, vAt.y) * 14.; float f = max(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y)))); vec2 a = abs(fract(q) - .5); dot_ = mix(1.5 * smoothstep(.5, .3, max(a.x, a.y)), 1., smoothstep(.15, .5, f));
    diffuseColor.rgb = vec3(.012); sRough = .4; sGlow = c * dot_ * mix(2.1, 1.05, uNight);
  } else { float dirt = .94 + .1 * vnoise(vec2(vAt.x + vAt.z, vAt.y) * 1.7); c *= dirt; diffuseColor.rgb = c; sGlow = c * mix(.14, .3, uNight); }
`;

export function printing(ink: Ink, s: Signs): THREE.MeshStandardMaterial {
  // The old boards are pulled towards the eye like the old field, so these have to come further.
  return patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -60 }), 'gameprint', ['attribute vec4 base, trim, fill; varying vec4 vBase, vTrim, vFill; varying vec2 vInk; varying vec3 vAt;', 'vBase = base; vTrim = trim; vFill = fill; vInk = uv; vAt = position;'],
    [/* glsl */ `${INK} varying vec4 vBase, vTrim, vFill; varying vec2 vInk; varying vec3 vAt; uniform float uRow; uniform vec3 uRun[3]; uniform vec4 uPlay, uDown; uniform sampler2D uFeed;
      float line_(float d, float w, float f) { return clamp((w - abs(d)) / f + .5, 0., 1.); }`, LOOK, ''], undefined, { uInk: { value: ink.map }, ...s });
}

/** The mesh for a sheet. What is written later goes behind what is there now: from tells where. */
export function hang(sheet: Sheet, m: THREE.Material): { mesh: THREE.Mesh; from: number; send(): void } {
  const g = new THREE.BufferGeometry(), index = new Uint32Array(sheet.max * 6), from = sheet.n, all: THREE.BufferAttribute[] = [];
  for (let i = 0; i < sheet.max; i++) index.set([0, 3, 2, 0, 2, 1].map((k) => i * 4 + k), i * 6);
  const add = (name: string, data: Float32Array | Uint8Array, size: number) => { const a = new THREE.BufferAttribute(data, size, data instanceof Uint8Array); g.setAttribute(name, a); all.push(a); };
  add('position', sheet.pos, 3); add('normal', sheet.nor, 3); add('uv', sheet.uv, 2); for (const [i, name] of ['base', 'trim', 'fill'].entries()) add(name, sheet.dye[i], 4);
  g.setIndex(new THREE.BufferAttribute(index, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 30, 0), 150);
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'signs';
  const send = () => { g.setDrawRange(0, sheet.n * 6); for (const a of all) { a.clearUpdateRanges(); a.addUpdateRange(from * 4 * a.itemSize, (sheet.n - from) * 4 * a.itemSize); a.needsUpdate = true; } };
  send(); return { mesh, from, send };
}
