import * as THREE from 'three';
import { hash } from '../shared/geo';
import { letters, type Plate, sizeOf } from '../shared/street';
import type { World } from '../world';
import { patch } from './materials';
import { dye, rod } from './models';
import { small } from './pack';

// Every name is written into one layer of a single large picture, 512 by 64 dots. So all signs of a street are one draw:
// boards over the shops, light boxes on the walls, the names of the streets and the screens of the entertainment districts.

const W = 512, H = 64, BYTES = W * H * 4, MOST = 2200;
/** What a board is: a painted one, one with a lamp inside, a screen, a plate with a pointed end. */
const PAINTED = 0, LIT = 1, SCREEN = 2, POINTED = 3;
type Look = { plate: Plate } | { colours: [string, string]; face: string } | 'bare';
interface Board { x: number; y: number; z: number; /** The way its front looks. */ nx: number; nz: number; w: number; h: number; deep: number; kind: number; text: string; look: Look; seed: number; /** How far away it is, less for what matters more. */ d: number; /** The shape of its writing: how wide and how high. */ shape: [number, number]; tone: THREE.Color; ink: THREE.Color; key: string }

const tint = new Map<string, THREE.Color>(), tone = (s: string) => { let c = tint.get(s); if (!c) tint.set(s, (c = new THREE.Color(s))); return c; };
const BOARDS: [string, string][] = [['#1f2a2c', '#f4ead2'], ['#f4eee0', '#22302b'], ['#7d2a22', '#fbf1dc'], ['#214a6b', '#ffffff'], ['#f2b21b', '#1c1a14'], ['#2c5b49', '#f6f1df'], ['#ffffff', '#b3261e'], ['#3a2b45', '#f3e6f6']];
const LAMPS: [string, string][] = [['#f6f4ec', '#c01f1c'], ['#c51d1a', '#ffffff'], ['#f3c313', '#17150f'], ['#f7f5ee', '#1a1c1e'], ['#1348a6', '#ffffff'], ['#0d7a45', '#ffffff'], ['#15171b', '#ffd23a'], ['#f5f3ea', '#12489c'], ['#e4610f', '#ffffff'], ['#c51d1a', '#ffe14a'], ['#17181d', '#54e0f0'], ['#b01668', '#ffffff'], ['#f3c313', '#b3170f'], ['#17181d', '#ff5fa0']];
const FACE = ['Georgia, serif', '"Overpass Variable", sans-serif', '"Trebuchet MS", sans-serif', 'Futura, "Century Gothic", sans-serif', '"Gill Sans", Optima, sans-serif'];
const HAN = /[\u3040-\u30fa\u3400-\u9fff\uac00-\ud7af\uff10-\uff5a]/;

/** The large picture. Names that are no longer needed stay in it until their layer is wanted. */
class Names {
  readonly map: THREE.DataArrayTexture; readonly most = small() ? 112 : 240;
  private g: CanvasRenderingContext2D; private at = new Map<string, number>(); private used: number[] = []; private keys: string[] = []; private turn = 0; private fresh = 0;
  constructor() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    this.g = c.getContext('2d', { willReadFrequently: true })!;
    this.map = new THREE.DataArrayTexture(new Uint8Array(BYTES * this.most), W, H, this.most);
    Object.assign(this.map, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  }
  /** The layer that holds this text, or -1. */
  find(key: string) { const i = this.at.get(key); if (i === undefined) return -1; this.used[i] = this.turn; return i; }
  next() { this.turn++; }
  /** Writes a text into the layer that has not been wanted for the longest time. */
  put(b: Board): boolean {
    let i = this.keys.length;
    if (i >= this.most) { i = 0; for (let k = 1; k < this.most; k++) if (this.used[k] < this.used[i]) i = k; if (this.used[i] === this.turn) return false; this.at.delete(this.keys[i]); }
    this.keys[i] = b.key; this.at.set(b.key, i); this.used[i] = this.turn;
    this.draw(b);
    (this.map.image.data as Uint8Array).set(this.g.getImageData(0, 0, W, H).data, i * BYTES);
    this.map.addLayerUpdate(i); this.fresh++;
    return true;
  }
  /** Sends what was written to the graphics card. */
  send() { if (!this.fresh) return false; this.fresh = 0; this.map.needsUpdate = true; return true; }
  private draw({ text, shape: [w, h], look, seed }: Board) {
    const g = this.g, wide = across(w, h) * W, plate = look !== 'bare' && 'plate' in look ? look.plate : null, [back, ink] = look === 'bare' ? ['#000000', '#ffffff'] : 'plate' in look ? [look.plate.back, look.plate.ink] : look.colours;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = back; g.fillRect(0, 0, W, H);
    let edge = 13;
    if (plate) {
      g.strokeStyle = plate.rim; edge = 16;
      if (plate.on === 'wall' && plate.rim !== plate.ink && !plate.cut) { g.fillStyle = plate.rim; g.fillRect(0, 0, wide, H); g.fillStyle = back; g.fillRect(5, 5, wide - 10, H - 10); g.strokeStyle = ink; g.lineWidth = 1.6; g.strokeRect(6, 6, wide - 12, H - 12); }
      else { g.lineWidth = plate.on === 'blade' ? 3 : 2.4; g.strokeRect(4, 4, wide - 8, H - 8); }
      if (plate.point) edge = 26;
    }
    const face = !plate ? (look === 'bare' ? '"Overpass Variable", sans-serif' : (look as { face: string }).face) : plate.cut ? '"Times New Roman", Georgia, serif' : plate.ink === '#16181a' ? '"Helvetica Neue", Arial, sans-serif' : '"Overpass Variable", Overpass, sans-serif';
    const font = (size: number) => { g.font = `${plate ? 700 : 600} ${size}px ${face}`; }, name = plate?.cut ? text.toUpperCase() : text;
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (h > w * 1.5) { this.upright(name, wide, font); return; }
    // Two lines on a short board.
    const lines = w < h * 3.4 && letters(name) > 9 ? halves(name) : [name], room = (H - (plate ? 14 : 8)) / lines.length;
    let size = Math.min(plate ? 40 : 44, room * (lines.length > 1 ? 0.92 : 0.84));
    do { font(size); size -= 1.5; } while (size > 9 && lines.some((l) => g.measureText(l).width > wide - edge * 2));
    lines.forEach((l, i) => g.fillText(l, wide / 2, H / 2 + (i - (lines.length - 1) / 2) * room + 3, wide - edge * 1.4));
    if (seed > 0.72 && !plate && look !== 'bare') { g.strokeStyle = ink; g.lineWidth = 2; g.strokeRect(4, 4, wide - 8, H - 8); }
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
  close() { this.map.dispose(); }
}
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
  'vHow = how; vTone = tone; vInk = ink; vSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); vAt = vec2(normal.z < 0. ? -position.x : position.x, position.y) + .5; vFace = abs(normal.z); vSide = position.x + .5;',
];
/** What runs on a screen: colours and simple shapes that move, never a picture of anything. m: metres from its middle. */
const SHOW = /* glsl */ `
uniform sampler2DArray uNames; varying vec4 vHow; varying vec3 vTone, vInk; varying vec2 vAt, vSize; varying float vFace, vSide;
vec3 neon_(float k) { vec3 v = .5 + .5 * cos(6.2832 * (k + vec3(0., .33, .67))); return v * v * 1.15 + .01; }
vec3 show_(vec2 m, float seed, float name) {
  float t = uTime / (6. + 5. * seed) + seed * 41., n = floor(t), f = fract(t), r = h21(vec2(n, seed * 91.)), hue = h21(vec2(n * 1.7, seed * 37.)), s = uTime * (.6 + .5 * r), what = floor(h21(vec2(n + 9., seed * 53.)) * 8.), k = min(vSize.x, vSize.y);
  vec2 p = m / k, q; vec3 a = neon_(hue), b = neon_(hue + .28 + .3 * r), c = mix(a, b, .5);
  if (name > .5) c = mix(a * .75, b * .35, smoothstep(-.7, .7, p.y + .3 * sin(p.x * 2. + s * .5)));
  else if (what < 1.) { c = mix(a, vec3(.95), .15 * p.y + .1); for (int i = 0; i < 4; i++) { float h = .28 - .2 * float(i) + .1 * sin(p.x * (2.2 + float(i)) + s * (.5 + .3 * float(i)) + float(i) * 2.); c = mix(c, mix(b, a * .25, float(i) / 4.), smoothstep(.012, -.012, p.y - h)); } }
  else if (what < 2.) c = mix(a, b, smoothstep(-.04, .04, sin((p.x + p.y) * 9. - s * 2.)));
  else if (what < 3.) { float d = length(p - vec2(.2 * sin(s * .4), .1 * cos(s * .5))); c = mix(a, b, smoothstep(-.05, .05, sin(d * 17. - s * 2.6))) * (1.1 - .5 * d); }
  else if (what < 4.) { q = p * 5.; vec2 i = floor(q); float o = h21(i + n), w = .5 + .5 * sin(s * 1.6 + o * 6.28); q = fract(q) - .5; c = mix(a * .16, mix(b, a, o), smoothstep(.02, -.02, max(abs(q.x), abs(q.y)) - .44 * w)); }
  else if (what < 5.) { c = mix(vec3(.02, .02, .05), a * .5, smoothstep(.6, -.5, p.y)); for (int i = 0; i < 5; i++) { float j = float(i), x = fract(h21(vec2(j, n)) + s * .05 * (1. + j)) * 1.6 - .8; float d = length(p - vec2(x * vSize.x / k, .32 * sin(s * .7 + j * 2.1))); c = mix(c, neon_(hue + j * .13), smoothstep(.012, -.012, d - .09 - .1 * h21(vec2(j, 4.)))); } }
  else if (what < 6.) { float v = fbm(p * 2.2 + vec2(s * .22, -s * .13)), w = fbm(p * 2.6 + v * 2.5 + 7.); c = mix(mix(a, b, smoothstep(.3, .65, v)), vec3(.96), smoothstep(.55, .7, w) * .8); }
  else if (what < 7.) { float x = m.x / vSize.x + .5; c = mix(b * .12, mix(a, b, x), step(m.y / vSize.y + .5, .12 + .75 * vnoise(vec2(floor(x * 14.) * 3.1, s * 1.3)))); }
  else { float d = abs(p.x) + abs(p.y) * 1.2; c = neon_(hue + floor(d * 5. - s * .7) * .11) * .9; }
  return c * smoothstep(0., .03, f) * smoothstep(1., .975, f);
}`;
const FACES = /* glsl */ `
  float sRough = .5, sMetal = 0.; vec3 sGlow = vec3(0.); float kind = floor(vHow.z + .5), layer = floor(vHow.x + .5), seed = vHow.w, face = step(.5, vFace), dist = length(vViewPosition);
  bool tall = vSize.y > vSize.x * 1.5; vec2 m = (vAt - .5) * vSize, uv = tall ? vec2((1. - vAt.y) * vHow.y, 1. - vAt.x) : vec2(vAt.x * vHow.y, 1. - vAt.y); float on = 1.;
  if (kind > 1.5 && kind < 2.5) { // the name on a screen, as wide as fits
    float shape = vHow.y * ${W / H}., s = min(vSize.x * .84 / shape, vSize.y * .4); vec2 b = m / vec2(s * shape, s); on = step(max(abs(b.x), abs(b.y)), .5); uv = vec2((clamp(b.x, -.5, .5) + .5) * vHow.y, .5 - clamp(b.y, -.5, .5));
  }
  vec4 text = texture(uNames, vec3(uv, max(layer, 0.))); vec3 c = vTone;
  if (kind > 1.5 && kind < 2.5) {
    vec2 e = vSize * .5 - abs(m); float rim = min(e.x, e.y); c = vec3(.012); sRough = .35;
    if (face > .5 && rim > .1) {
      float says = layer > -.5 && h21(vec2(floor(uTime / (6. + 5. * seed) + seed * 41.), seed * 13.)) < .5 ? 1. : 0.; vec3 s = show_(m, seed, says);
      s = mix(s, vec3(.97), text.r * on * says); vec2 g = abs(fract(m / .07) - .5); s *= 1. - .5 * (1. - smoothstep(6., 22., dist)) * smoothstep(.3, .46, max(g.x, g.y));
      sGlow = s * mix(1.25, 1.75, uNight);
    }
  } else if (face > .5 && kind < 3.5) {
    if (layer > -.5) c = text.rgb;
    else { // too far off to read: strokes that look like writing
      vec2 g = tall ? vec2(m.y, m.x) : m; float s = min(vSize.x, vSize.y), one = s * .8; vec2 p = vec2(g.x / one, g.y / s), i = vec2(floor(p.x), 1.), q = vec2(fract(p.x), p.y + .5); float half_ = max(vSize.x, vSize.y) / one * .5 - .6;
      float px = fwidth(p.x) * 5., in_ = step(abs(p.x), half_) * step(.12, q.x) * step(q.x, .88) * step(.2, q.y) * step(q.y, .8), dots = step(.46, h21(floor(q * 5.5) + i * 7. + floor(seed * 99.)));
      c = mix(vTone, vInk, in_ * mix(dots, .5, clamp(px - .4, 0., 1.)));
    }
    if (kind > 2.5 && (1. - vSide) * vSize.x < abs(m.y)) discard;
  }
  if (kind > .5 && kind < 1.5) { float l = dot(c, vec3(.3, .59, .11)); sGlow = c * (uNight * mix(1.1, 1.9, smoothstep(.05, .7, l)) * (face > .5 ? 1. : .35) + .05); sRough = .3; }
  else if (kind < .5) sGlow = c * uNight * (seed > 0. ? .55 : .1) * face;
  diffuseColor.rgb = c;
`;

/** Signs of shops and streets, and screens. Up close with their names, farther off only as shapes. */
export class Signs {
  readonly group = new THREE.Group();
  private names = new Names(); private mesh: THREE.InstancedMesh; private how: THREE.InstancedBufferAttribute; private tone: THREE.InstancedBufferAttribute; private ink: THREE.InstancedBufferAttribute;
  private posts: THREE.InstancedMesh; private all: Board[] = []; private todo: Board[] = []; private wait = 0; private hold = 0; private first = true;
  constructor(private world: World) {
    const g = new THREE.BoxGeometry(1, 1, 1), own = (name: string, n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.how = own('how', 4); this.tone = own('tone', 3); this.ink = own('ink', 3);
    this.mesh = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ envMapIntensity: 0.6 }), 'signs', VERTEX, [SHOW, FACES, ''], undefined, { uNames: { value: this.names.map } }), MOST);
    this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.count = 0;
    this.posts = new THREE.InstancedMesh(dye(rod(1, 1, 1, 0, 0, 0, 9), 0x7f8784), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.5 }), 160);
    this.posts.frustumCulled = false; this.posts.castShadow = true; this.posts.count = 0;
    this.group.add(this.mesh, this.posts);
  }
  update(dt: number, x: number, z: number) {
    if ((this.wait -= dt) <= 0) { this.wait = 0.45; this.look(x, z); }
    // A few names in each frame, sent to the graphics card together.
    for (let n = this.first ? 60 : 3; n > 0 && this.todo.length; n--) { const b = this.todo.shift()!; if (this.names.find(b.key) < 0 && !this.names.put(b)) this.todo.length = 0; }
    if ((this.hold -= dt) <= 0 || !this.todo.length) { this.hold = 0.2; if (this.names.send()) { this.first = false; this.fill(); } }
  }
  /** Finds everything around. */
  private look(x: number, z: number) {
    const all: Board[] = [], { plate } = this.world.region.street, posts: [number, number, number, number][] = [];
    const add = (b: Omit<Board, 'key' | 'tone' | 'ink' | 'deep' | 'shape'> & { deep?: number }) => { const l = b.look, shape: [number, number] = b.kind === SCREEN ? [Math.min(8, Math.max(2.2, letters(b.text) * 0.6)), 1] : [b.w, b.h], two = l === 'bare' ? ['#000000', '#ffffff'] : 'plate' in l ? [l.plate.back, l.plate.ink] : l.colours; all.push({ deep: 0.05, ...b, shape, tone: tone(two[0]), ink: tone(two[1]), key: b.text && `${b.text}|${two[0]}${two[1]}|${across(...shape).toFixed(2)}${shape[1] > shape[0] ? 'u' : ''}` }); };
    for (const t of this.world.around(x, z, 460)) {
      for (const s of t.data.shops) {
        const d = Math.hypot(s.x - x, s.z - z), seed = hash(Math.round(s.x * 10), Math.round(s.z * 10));
        if (d < 95) add({ ...s, h: 0.66, deep: 0.06, kind: PAINTED, text: s.name, look: { colours: BOARDS[Math.floor(hash(Math.floor(seed * 1e6), 5) * BOARDS.length)], face: FACE[Math.floor(seed * 91) % FACE.length] }, seed: 0.05 + seed * 0.9, d });
      }
      for (const s of t.data.hangs) {
        const d = Math.hypot(s.x - x, s.z - z);
        if (d > (s.screen ? 460 : 280)) continue;
        if (s.screen) add({ ...s, kind: SCREEN, text: s.name, look: 'bare', d: d * 0.4 });
        else add({ ...s, kind: s.dull ? PAINTED : LIT, text: s.name, look: { colours: (s.dull ? BOARDS : LAMPS)[Math.floor(((s.seed * 71) % 1) * (s.dull ? BOARDS : LAMPS).length)], face: FACE[1 + (Math.floor(s.seed * 91) % 4)] }, d: d * (s.h > 2 ? 0.85 : 1.1) });
      }
      for (const c of t.data.corners) {
        const d = Math.hypot(c.px - x, c.pz - z);
        if (d > 110) continue;
        for (const p of c.plates) add({ x: p.x, y: p.y, z: p.z, nx: p.nx, nz: p.nz, ...sizeOf(p.name), deep: 0.03, kind: PAINTED, text: p.name, look: { plate }, seed: 0, d: d * 0.75 });
        [[c.a, c.ax, c.az], [c.b, c.bx, c.bz]].forEach(([name, dx, dz], i) => {
          if (c.plates.some((p) => p.name === name)) return;
          // On a post, along the street that it names. A plate for a wall that found none hangs on a post of its own.
          const n = name as string, vx = dx as number, vz = dz as number, legs = plate.on === 'legs' || (plate.on === 'wall' && plate.back === '#f3f2ec'), size = plate.on === 'blade' ? { w: Math.min(2.6, 0.6 + letters(n) * 0.105), h: 0.32 } : sizeOf(n), away = legs ? (i ? 1.6 : 0) : 0;
          const px = c.px + vx * away * (i ? 1 : 0), pz = c.pz + vz * away * (i ? 1 : 0), top = legs ? 0.72 : plate.on === 'blade' ? (i ? 2.85 : 3.2) : i ? 1.95 : 2.5;
          add({ x: px, y: c.y + top, z: pz, nx: -vz, nz: vx, ...size, deep: 0.035, kind: plate.point ? POINTED : PAINTED, text: n, look: { plate }, seed: 0, d: d * 0.75 });
          if (legs) for (const s of [-0.4, 0.4]) posts.push([px + vx * size.w * s, c.y, pz + vz * size.w * s, 0.9]);
        });
        if (plate.on === 'blade' || (plate.on === 'wall' && plate.back !== '#f3f2ec' && c.plates.length < 2 && !(c.plates.some((p) => p.name === c.a) && c.plates.some((p) => p.name === c.b)))) posts.push([c.px, c.y, c.pz, plate.on === 'blade' ? 3.4 : 2.8]);
      }
    }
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
  }
  private fill() {
    const m = this.mesh.instanceMatrix.array as Float32Array, how = this.how.array as Float32Array;
    let n = 0;
    for (const b of this.all) {
      const layer = b.key && b.d < 125 ? this.names.find(b.key) : -1, o = n * 16;
      // A board over a shop says nothing without its name.
      if (layer < 0 && (b.kind === PAINTED || b.kind === POINTED)) continue;
      m[o] = b.nz * b.w; m[o + 1] = 0; m[o + 2] = -b.nx * b.w; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = b.h; m[o + 6] = 0; m[o + 7] = 0; m[o + 8] = b.nx * b.deep; m[o + 9] = 0; m[o + 10] = b.nz * b.deep; m[o + 11] = 0; m[o + 12] = b.x; m[o + 13] = b.y; m[o + 14] = b.z; m[o + 15] = 1;
      how[n * 4] = layer; how[n * 4 + 1] = across(...b.shape); how[n * 4 + 2] = b.kind; how[n * 4 + 3] = b.seed;
      b.tone.toArray(this.tone.array, n * 3); b.ink.toArray(this.ink.array, n * 3);
      n++;
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    for (const a of [this.mesh.instanceMatrix, this.how, this.tone, this.ink]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
  close() { this.group.removeFromParent(); this.names.close(); for (const m of [this.mesh, this.posts]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } }
}
