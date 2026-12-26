import { frost } from './snow';
import * as THREE from 'three';
import { hash } from '../shared/geo';
import { broad, LEFT, LOOK, type Mark, POLE, RIGHT, SHIELD } from '../shared/roadside';
import { letters, type Plate, sizeOf, standing } from '../shared/street';
import type { World } from '../world';
import { Emblems } from './emblems';
import { patch } from './materials';
import { bar, box, dye, join, rod } from './models';
import { small } from './pack';

// Every name is written into one layer of a single large picture, 512 by 64 dots. So all signs of a street are one draw:
// boards over the shops, light boxes on the walls, the names of the streets and the screens of the entertainment districts.
// The picture only says where there is ink. The colours belong to the boards. What stands beside freeways is drawn with them, see shared/roadside.ts.

const W = 512, H = 64, BYTES = W * H, MOST = 2200, TALL = 260;
/** What a board is: a painted one, one with a lamp inside, a screen, a plate with a pointed end, one with a green border. Those of freeways have the numbers of LOOK. */
const PAINTED = 0, LIT = 1, SCREEN = 2, POINTED = 3, FRAMED = 4;
interface Board { x: number; y: number; z: number; /** The way its front looks. */ nx: number; nz: number; w: number; h: number; deep: number; kind: number; text: string; /** Which letters: a number for shops, or the plate that it is. */ face: number | Plate; seed: number; /** How far away it is, less for what matters more. */ d: number; /** The shape of its writing: how wide and how high. */ shape: [number, number]; tone: THREE.Color; ink: THREE.Color; key: string }

const tint = new Map<string | number, THREE.Color>(), tone = (s: string | number) => { let c = tint.get(s); if (!c) tint.set(s, (c = new THREE.Color(s))); return c; };
const BOARDS: [string, string][] = [['#1f2a2c', '#f4ead2'], ['#f4eee0', '#22302b'], ['#7d2a22', '#fbf1dc'], ['#214a6b', '#ffffff'], ['#f2b21b', '#1c1a14'], ['#2c5b49', '#f6f1df'], ['#ffffff', '#b3261e'], ['#3a2b45', '#f3e6f6']];
const LAMPS: [string, string][] = [['#f6f4ec', '#c01f1c'], ['#c51d1a', '#ffffff'], ['#f3c313', '#17150f'], ['#f7f5ee', '#1a1c1e'], ['#1348a6', '#ffffff'], ['#0d7a45', '#ffffff'], ['#15171b', '#ffd23a'], ['#f5f3ea', '#12489c'], ['#e4610f', '#ffffff'], ['#c51d1a', '#ffe14a'], ['#17181d', '#54e0f0'], ['#b01668', '#ffffff'], ['#f3c313', '#b3170f'], ['#17181d', '#ff5fa0']];
const FACE = ['Georgia, serif', '"Overpass Variable", sans-serif', '"Trebuchet MS", sans-serif', 'Futura, "Century Gothic", sans-serif', '"Gill Sans", Optima, sans-serif'];
const BADGE = FACE.length;
const HAN = /[\u3040-\u30fa\u3400-\u9fff\uac00-\ud7af\uff10-\uff5a]/;

/** The large picture. Names that are no longer needed stay in it until their layer is wanted. */
class Names {
  readonly map: THREE.DataArrayTexture; readonly most = small() ? 112 : 240;
  private g: CanvasRenderingContext2D; private at = new Map<string, number>(); private used: number[] = []; private keys: string[] = []; private turn = 0; private fresh = 0;
  constructor() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    this.g = c.getContext('2d', { willReadFrequently: true })!;
    this.map = new THREE.DataArrayTexture(new Uint8Array(BYTES * this.most), W, H, this.most);
    Object.assign(this.map, { format: THREE.RedFormat, type: THREE.UnsignedByteType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  }
  /** The layer that holds this text, or -1. */
  layer(key: string) { return this.at.get(key) ?? -1; }
  find(key: string) { const i = this.at.get(key); if (i === undefined) return -1; this.used[i] = this.turn; return i; }
  next() { this.turn++; }
  /** Writes a text into the layer that has not been wanted for the longest time. */
  put(b: Board): boolean {
    let i = this.keys.length;
    if (i >= this.most) { i = 0; for (let k = 1; k < this.most; k++) if (this.used[k] < this.used[i]) i = k; if (this.used[i] === this.turn) return false; this.at.delete(this.keys[i]); }
    this.keys[i] = b.key; this.at.set(b.key, i); this.used[i] = this.turn;
    this.draw(b);
    const from = this.g.getImageData(0, 0, W, H).data, to = this.map.image.data as Uint8Array;
    for (let k = 0, o = i * BYTES; k < BYTES; k++) to[o + k] = from[k * 4];
    this.map.addLayerUpdate(i); this.fresh++;
    return true;
  }
  /** Sends what was written to the graphics card. */
  send() { if (!this.fresh) return false; this.fresh = 0; this.map.needsUpdate = true; return true; }
  private draw({ text, shape: [w, h], face: of, seed, kind }: Board) {
    const g = this.g, wide = across(w, h) * W, plate = typeof of === 'number' ? null : of, edge = plate?.point ? 26 : plate ? 16 : 13;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.fillStyle = g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (kind >= LOOK.row) { this.road(text, w, h, kind, wide); return; }
    if (of === BADGE) {
      const grade = Number(text);
      g.beginPath();
      if (grade <= 2) g.arc(32, 32, 23, 0, Math.PI*2);
      else if (grade === 3) g.rect(11, 11, 42, 42);
      else for (const x of grade === 4 ? [32] : [17,47]) {
        const w = grade === 4 ? 25 : 14;
        g.moveTo(x, 5); g.lineTo(x+w, 32); g.lineTo(x, 59); g.lineTo(x-w, 32); g.closePath();
      }
      g.fill(); return;
    }
    if (plate && !plate.cut) { const e = plate.framed ? 6 : 4; g.lineWidth = plate.framed ? 1.6 : plate.on === 'blade' ? 3 : 2.4; g.strokeRect(e, e, wide - e * 2, H - e * 2); }
    const face = !plate ? FACE[of as number] : plate.cut ? '"Times New Roman", Georgia, serif' : plate.ink === '#16181a' ? '"Helvetica Neue", Arial, sans-serif' : '"Overpass Variable", Overpass, sans-serif';
    const font = (size: number) => { g.font = `${plate ? 700 : 600} ${size}px ${face}`; }, name = plate?.cut ? text.toUpperCase() : text;
    if (h > w * 1.5) { this.upright(name, wide, font); return; }
    // Two lines on a short board.
    const lines = w < h * 3.4 && letters(name) > 9 ? halves(name) : [name], room = (H - (plate ? 14 : 8)) / lines.length;
    let size = Math.min(plate ? 40 : 44, room * (lines.length > 1 ? 0.92 : 0.84));
    do { font(size); size -= 1.5; } while (size > 9 && lines.some((l) => g.measureText(l).width > wide - edge * 2));
    lines.forEach((l, i) => g.fillText(l, wide / 2, H / 2 + (i - (lines.length - 1) / 2) * room + 3, wide - edge * 1.4));
    if (seed > 0.72 && !plate && kind !== SCREEN) { g.lineWidth = 2; g.strokeRect(4, 4, wide - 8, H - 8); }
  }
  /** A line of a freeway sign, with letters as large as on the road; the number in a shield; letters of small lamps. */
  private road(text: string, w: number, h: number, kind: number, wide: number) {
    const g = this.g, m = H / h, font = (size: number, weight = 700) => { g.font = `${weight} ${size}px "Overpass Variable", sans-serif`; };
    // The longest lines are narrower in the picture than on the board.
    g.setTransform(wide / w / m, 0, 0, 1, wide / 2, H / 2);
    if (kind >= LOOK.inter) {
      let size = kind === LOOK.lamps ? (h > 1 ? 60 : 46) : text.length > 2 ? 31 : 37; const room = (w - (kind !== LOOK.lamps ? 0.24 : w > 3 ? 0.7 : 0.12)) * m;
      do { font(size, kind === LOOK.lamps ? 600 : 700); size -= 1; } while (size > 9 && g.measureText(text).width > room);
      g.fillText(text, 0, kind === LOOK.inter ? 8 : 3);
      return;
    }
    // Words in capitals are smaller, but the first letter of a direction is not.
    const size = Math.min(56, 0.585 * m), parts: { t: string; k: number; w: number }[] = [];
    for (const word of text.match(/[\u2190-\u25ff]|\s+|[^\s\u2190-\u25ff]+/g) ?? []) {
      const add = (t: string, k: number) => { font(size * k); parts.push({ t, k, w: t === SHIELD ? 1.15 * m : /[\u2190-\u25ff]/.test(t) ? 0.7 * m : g.measureText(t).width }); };
      if (/^(NORTH|SOUTH|EAST|WEST)$/.test(word)) { add(word[0], 1); add(word.slice(1), 0.8); } else add(word, /^(TO|[A-Z]{4,})$/.test(word) ? 0.8 : 1);
    }
    const sum = parts.reduce((a, p) => a + p.w, 0), at = parts.findIndex((p) => p.t === SHIELD), fit = Math.min(1, ((w - 0.3) * m) / sum);
    // The worker has set the shield: what is written stands to the left and right of it.
    let x = at < 0 ? -sum / 2 : -(broad(text) / 2) * m + broad(text.slice(0, text.indexOf(SHIELD))) * m - parts.slice(0, at).reduce((a, p) => a + p.w, 0);
    if (at < 0) g.scale(fit, 1);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    for (const { t, k, w: long } of parts) {
      if (/[\u2190-\u21ff]/.test(t)) {
        g.save(); g.translate(x + long / 2, 0); g.rotate(t === LEFT ? Math.PI * 0.75 : t === RIGHT ? -Math.PI * 0.75 : 0); g.scale(m, m);
        g.beginPath(); for (const [a, b] of [[-0.06, -0.31], [0.06, -0.31], [0.06, 0.06], [0.2, -0.08], [0.2, 0.09], [0, 0.31], [-0.2, 0.09], [-0.2, -0.08], [-0.06, 0.06]]) g.lineTo(a, b); g.fill(); g.restore();
      } else if (t !== SHIELD) { font(size * k); g.fillText(t, x, size * 0.36); }
      x += long;
    }
  }
  /** From top to bottom, which is from left to right in the picture. Chinese characters stand upright, words lie on their side. */
  private upright(text: string, wide: number, font: (size: number) => void) {
    const g = this.g, parts: string[] = [];
    if (HAN.test(text)) for (const c of text) { const last = parts.length - 1; if (HAN.test(c) || last < 0 || HAN.test(parts[last][0])) { if (c.trim()) parts.push(c); } else parts[last] += c; } else parts.push(text);
    let size = 50, long: number[];
    do { font(size); long = parts.map((p) => (HAN.test(p[0]) ? size * 1.06 : g.measureText(p).width + size * 0.2)); size -= 1.5; } while (size > 10 && long.reduce((a, b) => a + b, 0) > wide - 18);
    const sum = long.reduce((a, b) => a + b, 0), gap = parts.length > 1 ? Math.min(size * 0.5, (wide - 18 - sum) / parts.length) : 0;
    let x = (wide - sum - gap * (parts.length - 1)) / 2;
    parts.forEach((p, i) => {
      if (HAN.test(p[0])) { g.save(); g.translate(x + long[i] / 2, H / 2); g.rotate(-Math.PI / 2); g.fillText(p, 0, 2); g.restore(); } else g.fillText(p, x + long[i] / 2, H / 2 + 3);
      x += long[i] + gap;
    });
  }
}
/** Kept from city to city. */
let written: Names | undefined;
/** How much of a layer a board of this shape fills. */
const across = (w: number, h: number) => Math.min(1, ((h > w * 1.5 ? h / w : w / h) * H) / W);
/** A name in two lines of about the same length. */
function halves(s: string): string[] {
  let best = -1;
  for (let i = 1; i < s.length - 1; i++) if ((s[i] === ' ' || (s[i] === '-' && i > 2)) && Math.abs(i - s.length / 2) < Math.abs(best - s.length / 2)) best = i;
  if (best < 0 && HAN.test(s) && s.length > 5) return [s.slice(0, Math.ceil(s.length / 2)), s.slice(Math.ceil(s.length / 2))];
  return best < 0 ? [s] : [s.slice(0, best + (s[best] === '-' ? 1 : 0)), s.slice(best + 1)];
}

const VERTEX: [string, string] = [
  'attribute vec4 how; attribute vec3 tone, ink; varying vec4 vHow; varying vec3 vTone, vInk; varying vec2 vAt, vSize; varying float vFace, vSide;',
  'vHow = how; vTone = tone; vInk = ink; vSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); vAt = vec2(normal.z < 0. ? -position.x : position.x, position.y) + .5; vFace = normal.z; vSide = position.x + .5;',
];
/** What runs on a screen: colours and simple shapes that move, never a picture of anything. m: metres from its middle. */
const SHOW = /* glsl */ `
uniform sampler2DArray uNames; varying vec4 vHow; varying vec3 vTone, vInk; varying vec2 vAt, vSize; varying float vFace, vSide;
vec3 neon_(float k) { vec3 v = .5 + .5 * cos(6.2832 * (k + vec3(0., .33, .67))); return v * v * 1.15 + .01; }
vec3 show_(vec2 m, float seed, float name) {
  float t = uTime / (6. + 5. * seed) + seed * 41., n = floor(t), f = fract(t), r = h21(vec2(n, seed * 91.)), hue = h21(vec2(n * 1.7, seed * 37.)), s = uTime * (.6 + .5 * r), what = floor(h21(vec2(n + 9., seed * 53.)) * 8.), k = min(vSize.x, vSize.y);
  vec2 p = m / k, q; vec3 a = neon_(hue), b = neon_(hue + .28 + .3 * r), c = mix(a, b, .5);
  if (name > .5) c = mix(a * .75, b * .35, smoothstep(-.7, .7, p.y + .3 * sin(p.x * 2. + s * .5)));
  else if (what < 1.) { c = mix(a, vec3(.95), .15 * p.y + .1); for (int i = 0; i < 4; i++) { float h = .28 - .2 * float(i) + .1 * sin(p.x * (2.2 + float(i)) + s * (.5 + .3 * float(i)) + float(i) * 2.); c = mix(c, mix(b, a * .25, float(i) / 4.), (1. - smoothstep(-.012, .012, p.y - h))); } }
  else if (what < 2.) c = mix(a, b, smoothstep(-.04, .04, sin((p.x + p.y) * 9. - s * 2.)));
  else if (what < 3.) { float d = length(p - vec2(.2 * sin(s * .4), .1 * cos(s * .5))); c = mix(a, b, smoothstep(-.05, .05, sin(d * 17. - s * 2.6))) * (1.1 - .5 * d); }
  else if (what < 4.) { q = p * 5.; vec2 i = floor(q); float o = h21(i + n), w = .5 + .5 * sin(s * 1.6 + o * 6.28); q = fract(q) - .5; c = mix(a * .16, mix(b, a, o), (1. - smoothstep(-.02, .02, max(abs(q.x), abs(q.y)) - .44 * w))); }
  else if (what < 5.) { c = mix(vec3(.02, .02, .05), a * .5, (1. - smoothstep(-.5, .6, p.y))); for (int i = 0; i < 5; i++) { float j = float(i), x = fract(h21(vec2(j, n)) + s * .05 * (1. + j)) * 1.6 - .8; float d = length(p - vec2(x * vSize.x / k, .32 * sin(s * .7 + j * 2.1))); c = mix(c, neon_(hue + j * .13), (1. - smoothstep(-.012, .012, d - .09 - .1 * h21(vec2(j, 4.))))); } }
  else if (what < 6.) { float v = fbm(p * 2.2 + vec2(s * .22, -s * .13)), w = fbm(p * 2.6 + v * 2.5 + 7.); c = mix(mix(a, b, smoothstep(.3, .65, v)), vec3(.96), smoothstep(.55, .7, w) * .8); }
  else if (what < 7.) { float x = m.x / vSize.x + .5; c = mix(b * .12, mix(a, b, x), step(m.y / vSize.y + .5, .12 + .75 * vnoise(vec2(floor(x * 14.) * 3.1, s * 1.3)))); }
  else { float d = abs(p.x) + abs(p.y) * 1.2; c = neon_(hue + floor(d * 5. - s * .7) * .11) * .9; }
  return c * smoothstep(0., .03, f) * (1. - smoothstep(.975, 1., f));
}`;
const FACES = /* glsl */ `
  float sRough = .5, sMetal = 0.; vec3 sGlow = vec3(0.); float kind = floor(vHow.z + .5), layer = floor(vHow.x + .5), seed = vHow.w, face = step(.5, abs(vFace)), dist = length(vViewPosition);
  bool tall = vSize.y > vSize.x * 1.5; vec2 m = (vAt - .5) * vSize, uv = tall ? vec2((1. - vAt.y) * vHow.y, 1. - vAt.x) : vec2(vAt.x * vHow.y, 1. - vAt.y); float on = 1.;
  if (kind > 1.5 && kind < 2.5) { // the name on a screen, as wide as fits
    float shape = vHow.y * ${W / H}., s = min(vSize.x * .84 / shape, vSize.y * .4); vec2 b = m / vec2(s * shape, s); on = step(max(abs(b.x), abs(b.y)), .5); uv = vec2((clamp(b.x, -.5, .5) + .5) * vHow.y, .5 - clamp(b.y, -.5, .5));
  }
  float text = texture(uNames, vec3(uv, max(layer, 0.))).r; vec3 c = vTone;
  if (kind > 4.5) { // beside a freeway, see LOOK: lines of signs, shields, small lamps, stripes, plain ones, glass, posts
    float px = length(fwidth(m)) * .7 + 1e-4, above = vSize.y * .5 - m.y, below = vSize.y * .5 + m.y, aside = vSize.x * .5 - abs(m.x); if (layer < -.5) text = 0.;
    if (kind < 12.5) {
      float bits = kind - 5., k = min(vSize.x * .5, 1.), d = .24 * k - length(max(vec2(.24 * k) - vec2(aside, min(mod(bits, 2.) > .5 ? above : 9., mod(bits, 4.) > 1.5 ? below : 9.)), 0.));
      float line = smoothstep(.03 * k - px, .03 * k + px, d) * (1. - smoothstep(.09 * k - px, .09 * k + px, d)); if (bits > 3.5) line = max(line, 1. - smoothstep(.05 - px, .05 + px, below));
      c = mix(vTone, vInk, max(text, line)); if (vFace < .5) c = vec3(.32); sGlow = c * uNight * .5 * face;
    } else if (kind < 15.5) {
      vec2 p = vec2(abs(m.x) / vSize.x, m.y / vSize.y); float d;
      if (kind > 14.5) d = (.5 - length(p * vec2(1., 1.08))) * vSize.y;
      else { float side = p.y > .1 ? .5 - .4 * (p.y - .1) * (p.y - .1) : .5 * sqrt(max(1. - pow((.1 - p.y) / .6, 1.8), 0.)); d = min((side - p.x) * vSize.x, (.47 - .05 * sin(min(p.x / .44, 1.) * 3.1416) - p.y) * vSize.y); }
      if (vFace < .5 || d < 0.) discard;
      if (kind < 13.5) { float red = smoothstep(.2 - px, .2 + px, p.y), white = max(1. - smoothstep(.03 - px, .03 + px, d), 1. - smoothstep(.012, .012 + px, abs(p.y - .2) * vSize.y)); c = mix(mix(vTone, vec3(.42, .015, .02), red), vec3(.88), max(white, text * (1. - red))); }
      else c = mix(vTone, vInk, max(text, kind < 14.5 ? smoothstep(.02 - px, .02 + px, d) * (1. - smoothstep(.04 - px, .04 + px, d)) : 0.));
      sGlow = c * uNight * .5;
    } else if (kind < 16.5) {
      vec2 g = m / .055, q = (floor(g) + .5) * .055 / vSize; float dots = textureLod(uNames, vec3((q.x + .5) * vHow.y, .5 - q.y, max(layer, 0.)), 1.).r * step(-.5, layer) * smoothstep(.5, .3, length(fract(g) - .5)) * 1.7;
      float on_ = mix(dots, text, smoothstep(.012, .04, px)); c = vec3(.012); sRough = .4; if (vFace > .5) sGlow = vInk * on_ * 1.6;
    } else if (kind < 17.5) { c = mix(vTone, vInk, smoothstep(-px, px, .075 - abs(fract((m.y + abs(m.x)) / .3) - .5) * .3)); sGlow = c * uNight * .4 * face; }
    else if (kind < 19.5) { if (face > .5 && abs(vSize.x - vSize.y) < .01 && length(m) > vSize.x * .5) discard; if (kind > 18.5) sGlow = c * mix(.5, 3., uNight); }
    else sGlow = c * uNight * (above > .08 && above < .32 ? .7 : .05);
  } else if (kind > 1.5 && kind < 2.5) {
    vec2 e = vSize * .5 - abs(m); float rim = min(e.x, e.y); c = vec3(.012); sRough = .35;
    if (face > .5 && rim > .1) {
      float says = layer > -.5 && h21(vec2(floor(uTime / (6. + 5. * seed) + seed * 41.), seed * 13.)) < .5 ? 1. : 0.; vec3 s = show_(m, seed, says);
      s = mix(s, vec3(.97), text * on * says); vec2 g = abs(fract(m / .07) - .5); s *= 1. - .5 * (1. - smoothstep(6., 22., dist)) * smoothstep(.3, .46, max(g.x, g.y));
      sGlow = s * mix(1.25, 1.75, uNight);
    }
  } else if (face > .5) {
    if (layer > -.5) { c = mix(vTone, vInk, text); vec2 e = vSize * .5 - abs(m); if (kind > 3.5) c = mix(vec3(.013, .147, .06), c, step(.032, min(e.x, e.y))); }
    else { // too far off to read: strokes that look like writing
      vec2 g = tall ? vec2(m.y, m.x) : m; float s = min(vSize.x, vSize.y), one = s * .8; vec2 p = vec2(g.x / one, g.y / s), i = vec2(floor(p.x), 1.), q = vec2(fract(p.x), p.y + .5); float half_ = max(vSize.x, vSize.y) / one * .5 - .6;
      float px = fwidth(p.x) * 5., in_ = step(abs(p.x), half_) * step(.12, q.x) * step(q.x, .88) * step(.2, q.y) * step(q.y, .8), dots = step(.46, h21(floor(q * 5.5) + i * 7. + floor(seed * 99.)));
      c = mix(vTone, vInk, in_ * mix(dots, .5, clamp(px - .4, 0., 1.)));
    }
    if (kind > 2.5 && kind < 3.5 && (1. - vSide) * vSize.x < abs(m.y)) discard;
  }
  if (kind > .5 && kind < 1.5) { float l = dot(c, vec3(.3, .59, .11)); sGlow = c * (uNight * mix(1.1, 1.9, smoothstep(.05, .7, l)) * (face > .5 ? 1. : .35) + .05); sRough = .3; }
  else if (kind < .5) sGlow = c * uNight * (seed > 0. ? .55 : .1) * face;
  diffuseColor.rgb = c;
`;

/** Signs of shops and streets, and screens. Up close with their names, farther off only as shapes. */
export class Signs {
  readonly group = new THREE.Group();
  readonly emblems = new Emblems();
  private names = (written ??= new Names()); private mesh: THREE.InstancedMesh; private how: THREE.InstancedBufferAttribute; private tone: THREE.InstancedBufferAttribute; private ink: THREE.InstancedBufferAttribute;
  private posts: THREE.InstancedMesh; private tall: THREE.InstancedMesh; private all: Board[] = []; private todo: Board[] = []; private wait = 0; private hold = 0; private first = true;
  constructor(private world: World) {
    const g = new THREE.BoxGeometry(1, 1, 1), own = (name: string, n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.how = own('how', 4); this.tone = own('tone', 3); this.ink = own('ink', 3);
    this.mesh = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ envMapIntensity: 0.6 }), 'signs', VERTEX, [SHOW, FACES, ''], undefined, { uNames: { value: this.names.map } }), MOST);
    if (world.region.snow) frost(this.mesh.material as THREE.Material);
    this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.count = 0;
    this.posts = new THREE.InstancedMesh(dye(rod(1, 1, 1, 0, 0, 0, 9), 0x7f8784), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.5 }), 160);
    this.posts.frustumCulled = false; this.posts.castShadow = true; this.posts.count = 0;
    // The lamps of freeways are half as tall again as those of streets.
    this.tall = new THREE.InstancedMesh(join([rod(0.13, 0.07, 11.7, 0, 0, 0, 7), rod(0.24, 0.2, 0.5, 0, 0, 0, 7), bar([0, 11.6, 0], [0, POLE.up + 0.04, 0.4 - POLE.out], 0.05, 0.04, 5), box(0.32, 0.14, 0.8, 0, POLE.up + 0.04, -POLE.out)].map((p) => dye(p, 0xa4aaa7))), this.posts.material, TALL);
    this.tall.frustumCulled = false; this.tall.castShadow = true; this.tall.count = 0;
    this.group.add(this.mesh, this.posts, this.tall, this.emblems.group);
  }
  update(dt: number, x: number, z: number) {
    if ((this.wait -= dt) <= 0) { this.wait = 0.45; this.look(x, z); }
    this.emblems.update(this.world);
    // A few names in each frame, sent to the graphics card together.
    for (let n = this.first ? 60 : 3; n > 0 && this.todo.length; n--) { const b = this.todo.shift()!; if (this.names.find(b.key) < 0 && !this.names.put(b)) this.todo.length = 0; }
    if ((this.hold -= dt) <= 0 || !this.todo.length) { this.hold = 0.2; if (this.names.send()) { this.first = false; this.fill(); } }
  }
  /** Finds everything around. */
  private look(x: number, z: number) {
    this.emblems.look(this.world, x, z);
    const all: Board[] = [], { plate } = this.world.region.street, posts: [number, number, number, number][] = [];
    const style = 'p' + [plate.cut, plate.point, plate.framed, plate.on === 'blade', plate.ink === '#16181a'].map((v) => +!!v).join('');
    const add = (b: Omit<Board, 'key' | 'tone' | 'ink' | 'deep' | 'shape'> & { deep?: number }, [back, ink]: [string | number, string | number]) => {
      const shape: [number, number] = b.kind === SCREEN ? [Math.min(8, Math.max(2.2, letters(b.text) * 0.6)), 1] : [b.w, b.h];
      all.push({ deep: 0.05, ...b, shape, tone: tone(back), ink: tone(ink), key: b.text && `${b.text}|${typeof b.face === 'number' ? b.face : style}${b.seed > 0.72 && b.kind !== SCREEN ? 'r' : ''}|${across(...shape).toFixed(2)}${shape[1] > shape[0] ? 'u' : ''}${b.kind >= LOOK.row ? shape.map((v) => v.toFixed(1)) : ''}` });
    };
    const name: [string, string] = [plate.back, plate.ink], sort = plate.point ? POINTED : plate.framed ? FRAMED : PAINTED;
    for (const { x: a, z: b, nx, nz, boards } of this.world.pistes?.forks ?? []) {
      const d = Math.hypot(a-x, b-z);
      if (d > 105) continue;
      const ground = this.world.land(a,b), top = ground + 1.5 + (boards.length-1)*.51;
      posts.push([a, ground-.35, b, top-ground+.5]);
      boards.forEach(({ name, grade, side }, i) => {
        const plate = { y: top-i*.51, nx, nz, h: .46, kind: PAINTED, seed: .32, d };
        const text = side < -.25 ? '↖  ' + name : name + (side > .25 ? '  ↗' : '  ↑');
        add({ ...plate, x: a+.23*nz+.08*nx, z: b-.23*nx+.08*nz, w: 2.65, face: 1, text }, [0x103450, 0xffffff]);
        add({ ...plate, x: a-1.325*nz+.08*nx, z: b+1.325*nx+.08*nz, w: .46, face: BADGE, text: String(grade) }, [0xffffff, grade <= 2 ? 0x008341 : grade === 3 ? 0x0064c1 : 0x090e19]);
      });
    }
    for (const t of this.world.around(x, z, 460)) {
      for (const s of t.data.shops) {
        const d = Math.hypot(s.x - x, s.z - z), { seed } = s;
        if (d < 95) add({ ...s, deep: 0.06, kind: PAINTED, text: s.name, face: Math.floor(seed * 91) % FACE.length, seed: 0.05 + seed * 0.9, d }, BOARDS[Math.floor(hash(Math.floor(seed * 1e6), 5) * BOARDS.length)]);
      }
      for (const s of t.data.hangs) {
        const d = Math.hypot(s.x - x, s.z - z);
        if (d > (s.screen ? 460 : 280)) continue;
        const from = s.dull ? BOARDS : LAMPS;
        if (s.screen) add({ ...s, kind: SCREEN, text: s.name, face: 1, d: d * 0.4 }, ['#000000', '#ffffff']);
        else add({ ...s, kind: s.dull ? PAINTED : LIT, text: s.name, face: 1 + (Math.floor(s.seed * 91) % 4), d: d * (s.h > 2 ? 0.85 : 1.1) }, from[Math.floor(((s.seed * 71) % 1) * from.length)]);
      }
      for (const c of t.data.corners) {
        const d = Math.hypot(c.px - x, c.pz - z);
        if (d > 110) continue;
        for (const p of c.plates) add({ ...p, ...sizeOf(p.name), deep: 0.03, kind: sort, text: p.name, face: plate, seed: 0, d: d * 0.75 }, name);
        // The others hang on a post, along the street that they name, or stand low on two legs.
        const base = this.world.floor(c.px, c.pz, c.y).y;
        standing({ ...c, y: base }, plate, (px, pz, h) => {
          const y = this.world.floor(px, pz, base).y;
          posts.push([px, y, pz, h + base - y]);
        }, (text, x, y, z, nx, nz, size) => {
          add({ x, y, z, nx, nz, ...size, deep: 0.035, kind: sort, text, face: plate, seed: 0, d: d * 0.75 }, name);
        });
      }
    }
    // The signs of freeways are large and can be read from far away. Their backs are bare.
    const tall: [Mark, number][] = [];
    for (const t of this.world.around(x, z, 750)) for (const b of t.data.boards as Mark[]) {
      const d = Math.hypot(b.x - x, b.z - z), { look } = b;
      if (look >= LOOK.pole) { if (d < 750) tall.push([b, d]); continue; }
      if (d > (look === LOOK.post ? 170 : look === LOOK.stripes ? 200 : 420) || (look !== LOOK.post && look !== LOOK.glass && (x - b.x) * b.nx + (z - b.z) * b.nz < 0)) continue;
      add({ ...b, deep: b.w > 1.2 ? 0.14 : 0.04, kind: look, face: 9, seed: 0, d: d * 0.27 }, [b.rgb, b.ink]);
    }
    if (tall.length > TALL) { tall.sort((a, b) => a[1] - b[1]); tall.length = TALL; }
    for (const [b, d] of tall) add({ x: b.x + b.nx * POLE.out, y: b.y + POLE.up - 0.06, z: b.z + b.nz * POLE.out, nx: b.nx, nz: b.nz, w: 0.26, h: 0.08, deep: 0.55, kind: LOOK.glass, text: '', face: 9, seed: 0, d: d * 0.27 }, [0xffcd95, 0]);
    all.sort((a, b) => a.d - b.d);
    this.all = all.length > MOST ? all.slice(0, MOST) : all;
    this.names.next();
    // Those that have a layer keep it.
    const seen = new Set<string>(); this.todo = [];
    for (const b of this.all) { if (!b.key || seen.has(b.key) || b.d > 115) continue; if (seen.size >= this.names.most) break; seen.add(b.key); if (this.names.find(b.key) < 0) this.todo.push(b); }
    this.fill();
    const m = this.posts.instanceMatrix.array as Float32Array;
    this.posts.count = Math.min(160, posts.length);
    for (let i = 0; i < this.posts.count; i++) { const [px, py, pz, h] = posts[i]; m.fill(0, i * 16, i * 16 + 16); m[i * 16] = m[i * 16 + 10] = 0.033; m[i * 16 + 5] = h; m[i * 16 + 12] = px; m[i * 16 + 13] = py; m[i * 16 + 14] = pz; m[i * 16 + 15] = 1; }
    this.posts.instanceMatrix.needsUpdate = true;
    const l = this.tall.instanceMatrix.array as Float32Array;
    tall.forEach(([{ x, y, z, nx, nz }], i) => l.set([-nz, 0, nx, 0, 0, 1, 0, 0, -nx, 0, -nz, 0, x, y, z, 1], i * 16));
    this.tall.count = tall.length; this.tall.visible = tall.length > 0; this.tall.instanceMatrix.needsUpdate = true;
  }
  private fill() {
    const m = this.mesh.instanceMatrix.array as Float32Array, how = this.how.array as Float32Array;
    let n = 0;
    for (const b of this.all) {
      const layer = b.key && b.d < 125 ? this.names.layer(b.key) : -1, o = n * 16;
      // A board over a shop says nothing without its name.
      if (layer < 0 && b.kind !== LIT && b.kind !== SCREEN && b.kind < LOOK.row) continue;
      m[o] = b.nz * b.w; m[o + 1] = 0; m[o + 2] = -b.nx * b.w; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = b.h; m[o + 6] = 0; m[o + 7] = 0; m[o + 8] = b.nx * b.deep; m[o + 9] = 0; m[o + 10] = b.nz * b.deep; m[o + 11] = 0; m[o + 12] = b.x; m[o + 13] = b.y; m[o + 14] = b.z; m[o + 15] = 1;
      how[n * 4] = layer; how[n * 4 + 1] = across(...b.shape); how[n * 4 + 2] = b.kind; how[n * 4 + 3] = b.seed;
      b.tone.toArray(this.tone.array, n * 3); b.ink.toArray(this.ink.array, n * 3);
      n++;
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    for (const a of [this.mesh.instanceMatrix, this.how, this.tone, this.ink]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
  close() { this.group.removeFromParent(); this.emblems.close(); for (const m of [this.mesh, this.posts, this.tall]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } }
}
