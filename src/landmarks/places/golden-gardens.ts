import * as THREE from 'three';
import { clamp, hash } from '../../shared/geo';
import { Many } from '../../scene/many';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { flood, group, type Made, made, type P2, type P3, rect, shine } from '../kit';

// Golden Gardens and Shilshole: the brick bathhouse, the beach with its fires, the marina behind the breakwater and its long wooden office.
// All numbers are metres east and south of one point at the south end of the beach. Outlines, courts and docks are those of OpenStreetMap,
// looks after pictures by Joe Mabel, Dicklyon and others on Wikimedia Commons.
const LAT = 47.69, LON = -122.404, EAST = 1 / 74934, SOUTH = -1 / 111309;
const pi = Math.PI, tau = pi * 2, rad = pi / 180, sides = [-1, 1];
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - 0.5) * w);
/** Whether somebody is still in room k. */
const room = (k: number) => [ROOM, ROOM, DIM, DIM, NIGHT, NIGHT, NIGHT][Math.floor(hash(k, 91) * 7)];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const spot = ([x, z]: P2) => ({ lat: LAT + z * SOUTH, lon: LON + x * EAST });

type RGB = [number, number, number];
const tones = new Map<number, RGB>(), ink = new THREE.Color();
const tone = (c: number) => { let t = tones.get(c); if (!t) { ink.set(c); tones.set(c, (t = [ink.r, ink.g, ink.b])); } return t; };

/** What shines at night: nothing, a room behind glass, a lamp, a red and a green one, a room with little light, glass with nobody behind it. */
const DARK = 0, ROOM = 1, LAMP = 2, RED = 3, GREEN = 4, DIM = 5, NIGHT = 6, W = 512, H = 512;
/** Where the words are in the picture: left, top, width, height. Its lower half shows boulders. */
const WORDS = { cafe: [0, 48, 512, 64], women: [0, 120, 160, 32], men: [168, 120, 160, 32], marina: [0, 160, 512, 48] } as const;

/** The way a face looks. */
function across(a: P3, b: P3, c: P3): P3 { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
/** Collects flat faces. Each corner knows the spot of ground that carries it. */
class Pile {
  p: number[] = []; n: number[] = []; c: number[] = []; uv: number[] = []; feet: number[] = [];
  /** What the next faces do at night. */ glow = DARK; /** All that follows stands level on this spot, or on no ground at all. */ foot: P2 | null = null;
  private x = 0; private y = 0; private z = 0; private u = 1; private v = 0;
  /** A frame of its own: moved, and with -z looking to a compass bearing. */
  at(x = 0, z = 0, look = 0, y = 0) { this.x = x; this.y = y; this.z = z; this.u = Math.cos(look * rad); this.v = Math.sin(look * rad); return this; }
  private put(q: P3, t: RGB, s: number, r: number, m: P3) {
    const x = this.x + q[0] * this.u - q[2] * this.v, z = this.z + q[0] * this.v + q[2] * this.u;
    this.p.push(x, this.y + q[1], z); this.n.push(m[0] * this.u - m[2] * this.v, m[1], m[0] * this.v + m[2] * this.u); this.c.push(t[0], t[1], t[2]); this.uv.push(s, r); this.feet.push(this.foot ? this.foot[0] : x, this.foot ? this.foot[1] : z);
  }
  face(c: number, ...q: P3[]) { const t = tone(c), s = (this.glow * 64 + 32) / W, r = 1 - 20 / H, m = across(q[0], q[1], q[2]); for (let i = 2; i < q.length; i++) { this.put(q[0], t, s, r, m); this.put(q[i - 1], t, s, r, m); this.put(q[i], t, s, r, m); } return this; }
  /** A piece of something round: four corners, each with the way it looks out. */
  soft(c: number, q: P3[], m: P3[]) {
    const t = tone(c), s = (this.glow * 64 + 32) / W, r = 1 - 20 / H, f = across(q[0], q[1], q[2]), out = f[0] * m[0][0] + f[1] * m[0][1] + f[2] * m[0][2] > 0;
    for (const i of out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) this.put(q[i], t, s, r, m[i]); return this;
  }
  /** Words on a board. a, b: its lower corners as one reads them; up: its height. */
  words(a: P3, b: P3, up: number, [x, y, w, h]: readonly number[]) {
    const t = tone(0xffffff), q: [P3, number, number][] = [[a, x, y + h], [b, x + w, y + h], [[b[0], b[1] + up, b[2]], x + w, y], [[a[0], a[1] + up, a[2]], x, y]];
    const m = across(q[0][0], q[1][0], q[2][0]); for (const i of [0, 1, 2, 0, 2, 3]) this.put(q[i][0], t, q[i][1] / W, 1 - q[i][2] / H, m); return this;
  }
  /** One stone of the heap that is seen from afar: a crooked face with some part of the picture of boulders. What lies low is wet and green. */
  heap(q: P3[], i: number, j: number) {
    const x = hash(i, j) * (W - 90), y = 258 + hash(j, i, 1) * (H - 330), at: P2[] = [[x, y], [x + 84, y], [x + 84, y + 68], [x, y + 68]], wet = tone(0x3a4034), dry = tone([0x9c978e, 0x7f7a72, 0xb0aaa0, 0x8d8372, 0x6e6a64][Math.floor(hash(i, j, 2) * 5)]);
    for (const k of hash(i, j, 3) < 0.5 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]) { const m = across(q[k[0]], q[k[1]], q[k[2]]); for (const c of k) { const d = clamp((q[c][1] + 0.1) / 1.3, 0, 1); this.put(q[c], [mix(wet[0], dry[0], d), mix(wet[1], dry[1], d), mix(wet[2], dry[2], d)], at[c][0] / W, 1 - at[c][1] / H, m); } }
  }
  box(c: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, bottom = true) {
    const a: P3 = [x0, y0, z0], b: P3 = [x1, y0, z0], d: P3 = [x1, y0, z1], e: P3 = [x0, y0, z1], f: P3 = [x0, y1, z0], g: P3 = [x1, y1, z0], h: P3 = [x1, y1, z1], i: P3 = [x0, y1, z1];
    this.face(c, a, f, g, b).face(c, b, g, h, d).face(c, d, h, i, e).face(c, e, i, f, a).face(c, f, i, h, g); return bottom ? this.face(c, a, b, d, e) : this;
  }
  /** Stands on y, with its middle at x, z. */
  block(c: number, x: number, y: number, z: number, w: number, h: number, d: number) { return this.box(c, x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, y > 0.02); }
  /** A bar between two points without ends, thinner or thicker at its end. */
  beam(c: number, a: P3, b: P3, r: number, s = r, n = 4) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, flat = Math.hypot(dx, dz) || 1e-9, steep = flat < 1e-4 * l;
    const u: P3 = steep ? [1, 0, 0] : [-dz / flat, 0, dx / flat], v: P3 = steep ? [0, 0, 1] : [(-dx * dy) / flat / l, flat / l, (-dz * dy) / flat / l];
    const on = (p: P3, k: number, q: number): P3 => { const m = Math.cos(((k + 0.5) / n) * tau) * q, w = Math.sin(((k + 0.5) / n) * tau) * q; return [p[0] + u[0] * m + v[0] * w, p[1] + u[1] * m + v[1] * w, p[2] + u[2] * m + v[2] * w]; }, o: P3 = [0, 0, 0];
    for (let k = 0; k < n; k++) { const q = [on(a, k, r), on(a, k + 1, r), on(b, k + 1, s), on(b, k, s)]; if (n > 4) this.soft(c, q, [on(o, k, 1), on(o, k + 1, 1), on(o, k + 1, 1), on(o, k, 1)]); else this.face(c, ...q); } return this;
  }
  /** What a lathe makes: pairs of radius and height. */
  turned(c: number, line: P2[], x = 0, z = 0, n = 8) {
    const on = ([r, y]: P2, k: number): P3 => [x + Math.cos((k / n) * tau) * r, y, z + Math.sin((k / n) * tau) * r];
    for (let i = 1; i < line.length; i++) for (let k = 0; k < n; k++) { const a = on(line[i - 1], k), b = on(line[i - 1], k + 1), d = on(line[i], k + 1), e = on(line[i], k); if (line[i][0] < 1e-3) this.face(c, a, b, d); else if (line[i - 1][0] < 1e-3) this.face(c, a, d, e); else { const up = line[i - 1][0] - line[i][0], h = line[i][1] - line[i - 1][1], l = Math.hypot(up, h) || 1, m = (j: number): P3 => [(Math.cos((j / n) * tau) * h) / l, up / l, (Math.sin((j / n) * tau) * h) / l]; this.soft(c, [a, b, d, e], [m(k), m(k + 1), m(k + 1), m(k)]); } }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g;
  }
  private keep(m: THREE.Mesh) { m.geometry.userData.feet = this.feet; m.geometry.userData.base = this.p.filter((_, i) => i % 3 === 1); return m; }
  of(what: Made) { return this.keep(made([this.geometry()], what)); }
  /** Paint, glass, words and lamps in one mesh that glows at night. */
  painted() {
    const g = this.geometry(), [map, emissiveMap, roughnessMap] = pictures(); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughnessMap, side: THREE.DoubleSide }));
    m.castShadow = m.receiveShadow = m.userData.lamp = true; return this.keep(m);
  }
}

/** Boulders of the breakwater, one on the other: crooked stones in brown and grey, light on top and dark below. */
function heaped(g: CanvasRenderingContext2D) {
  g.save(); g.beginPath(); g.rect(0, 256, W, 256); g.clip(); g.fillStyle = '#1d1b18'; g.fillRect(0, 256, W, 256);
  for (let i = 0; i < 190; i++) {
    const h = (k: number) => hash(i, k, 40), x = ((i % 19) + 0.2 + h(1) * 0.8) * 27.5, y = 256 + (Math.floor(i / 19) + 0.2 + h(2) * 0.8) * 26, r = 15 + 8 * h(3), c = [[139, 132, 120], [121, 115, 106], [154, 147, 132], [107, 103, 95], [133, 122, 104], [146, 112, 74]][Math.floor(h(4) * 6)], n = 7;
    const stone = (size: number, up: number, light: number) => { g.fillStyle = `rgb(${c.map((v) => Math.round(v * light)).join(',')})`; g.beginPath(); for (let k = 0; k < n; k++) { const a = (k / n) * tau + h(5) * 6, q = r * size * (0.8 + 0.35 * hash(i, k, 41)); g.lineTo(x + Math.cos(a) * q * 1.15, y - up + Math.sin(a) * q * 0.9); } g.fill(); };
    g.fillStyle = 'rgba(16,15,13,0.75)'; g.beginPath(); g.ellipse(x, y + 4, r * 1.25, r * 1.02, 0, 0, tau); g.fill(); stone(1, 0, 0.42); stone(0.8, 3, 0.68); stone(0.46, 5, 0.84);
  }
  g.restore();
}
let sheets: THREE.CanvasTexture[] | undefined;
/** Small pictures for all painted parts: their colour with the words, what shines of them, and that only glass is smooth. */
function pictures() {
  if (sheets) return sheets;
  const make = (glow: boolean) => {
    const k = document.createElement('canvas'), g = k.getContext('2d')!; k.width = W; k.height = H;
    g.fillStyle = glow ? '#000' : '#fff'; g.fillRect(0, 0, W, H);
    if (glow) ['#000', '#7a5228', '#ffdca0', '#ff2a18', '#25ff6a', '#35210f', '#050608'].forEach((s, i) => { g.fillStyle = s; g.fillRect(i * 64, 0, 64, 40); });
    const say = (text: string, [x, y, w, h]: readonly number[], back: string, front: string, dim: string, font: string) => {
      g.fillStyle = glow ? dim : back; g.fillRect(x, y, w, h); g.fillStyle = glow ? '#c9b48a' : front; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + w / 2, y + h / 2 + 2, w - 16);
    };
    if (!glow) heaped(g);
    say('THE KITE CAFÉ', WORDS.cafe, '#24508a', '#f6efda', '#0a121c', 'bold 48px Arial, sans-serif'); say('WOMEN', WORDS.women, '#4a5c74', '#f0eee6', '#000', 'bold 24px Arial, sans-serif'); say('MEN', WORDS.men, '#4a5c74', '#f0eee6', '#000', 'bold 24px Arial, sans-serif');
    say('SHILSHOLE BAY MARINA', WORDS.marina, '#8a5230', '#f3ead6', '#0c0703', '600 36px "Helvetica Neue", Arial, sans-serif');
    const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const k = document.createElement('canvas'), g = k.getContext('2d')!; k.width = k.height = 64; g.fillStyle = '#00a800'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#001c00'; for (const x of [ROOM, DIM, NIGHT]) g.fillRect(x * 8, 0, 8, 5);
  return (sheets = [make(false), make(true), new THREE.CanvasTexture(k)]);
}

const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false } as const;
let round: THREE.CanvasTexture | undefined;
/** Round soft lights: around flames and lamps, on the sand, and the smoke. */
function halo(most: number) {
  if (!round) {
    const k = document.createElement('canvas'), g = k.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.width = k.height = 64;
    for (const [at, v] of [[0, 1], [0.15, 0.78], [0.3, 0.5], [0.45, 0.29], [0.6, 0.15], [0.75, 0.06], [0.9, 0.012], [1, 0]]) { const c = Math.round(v * 255); r.addColorStop(at, `rgb(${c},${c},${c})`); } g.fillStyle = r; g.fillRect(0, 0, 64, 64); round = new THREE.CanvasTexture(k);
  }
  return new Many(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ ...add, map: round, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -40 }), most, false, true);
}

type Land = (x: number, z: number) => number | null;
/** Puts every corner as high above the ground as it was above the floor. from: the numbers of the model's own middle. */
function settle(o: THREE.Object3D, land: Land, from: P2, m: THREE.Mesh) {
  const { feet, base } = m.geometry.userData as { feet: number[]; base: number[] }, p = m.geometry.attributes.position as THREE.BufferAttribute; let a = NaN, b = NaN, y = 0;
  for (let i = 0; i < p.count; i++) {
    if (feet[i * 2] !== a || feet[i * 2 + 1] !== b) { a = feet[i * 2]; b = feet[i * 2 + 1]; const g = Number.isNaN(a) ? null : land(o.position.x + a - from[0], o.position.z + b - from[1]); y = g === null ? 0 : g - o.position.y; }
    p.setY(i, base[i] + y);
  }
  p.needsUpdate = true; m.geometry.computeBoundingSphere(); m.geometry.computeBoundingBox();
}

// ---- The bathhouse of 1930. The front looks over the beach to the west-southwest, +x is north, the café at the south end.
const BATH: P2 = [2.18, -198.3], FACE = 253.2, HALF = 21.6, MID = 8.15, DEEP = 6.05;
/** Eaves and ridge of the wings, and of the hall between them. */
const LOW: P2 = [3.35, 5.95], TALL: P2 = [4.75, 7.2];
const BRICK = 0xa84c30, SEAM = 0x8a4029, CREAM = 0xcfc5ab, SLATE = 0x74889c, NAVY = 0x35424f, METAL = 0x515e68, RIB = 0x66747e, GUTTER = 0xc3c8ca, PANE = 0x3a474f, CEMENT = 0x9c9a92;

/** An opening: its middle, its width, from where to where it reaches, and what is in it. */
type Gap = [x: number, w: number, y0: number, y1: number, what: 'pair' | 'tall' | 'light' | 'door' | 'arch' | 'milk'];
/** One long wall from x0 to x1, facing s along z, with openings that are set back into it. */
function wall(brick: Pile, paint: Pile, x0: number, x1: number, y1: number, z: number, s: number, gaps: Gap[]) {
  const xs = [x0, x1, ...gaps.flatMap(([x, w]) => [x - w / 2, x + w / 2])].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1], b = xs[i], m = (a + b) / 2; let y = -1; if (b - a < 1e-4) continue;
    for (const [, , lo, hi] of [...gaps.filter(([x, w]) => Math.abs(x - m) < w / 2).sort((p, q) => p[2] - q[2]), [0, 0, y1, y1]] as Gap[]) { if (lo > y + 1e-4) brick.face(BRICK, [a, y, z], [b, y, z], [b, lo, z], [a, lo, z]); y = hi; }
  }
  for (const [x, w, lo, hi, what] of gaps) {
    const a = x - w / 2, b = x + w / 2, r = w / 2, spring = hi - r, arch = what === 'arch', D = -s * (arch ? 0.8 : 0.2);
    for (const e of [a, b]) brick.face(SEAM, [e, lo, z], [e, lo, z + D], [e, arch ? spring : hi, z + D], [e, arch ? spring : hi, z]);
    if (lo > 0.3) paint.box(0x96482f, a - 0.06, b + 0.06, lo - 0.12, lo, Math.min(z + s * 0.05, z + D), Math.max(z + s * 0.05, z + D));
    if (arch) {
      // Bricks stand on end around the arch. Its two lower corners rest on blocks of stone, a third one closes it.
      const on = (i: number, q: number, d: number): P3 => { const t = (i / 12) * pi; return [x + Math.cos(t) * q, spring + Math.sin(t) * q, z + d]; };
      for (let i = 0; i < 12; i++) { brick.face(BRICK, [x + (i < 6 ? r : -r), hi, z], on(i, r, 0), on(i + 1, r, 0)).face(SEAM, on(i, r, 0), on(i + 1, r, 0), on(i + 1, r, D), on(i, r, D)).face(i % 2 ? 0x8d3f29 : 0x9d4a31, on(i, r, s * 0.03), on(i + 1, r, s * 0.03), on(i + 1, r + 0.36, s * 0.03), on(i, r + 0.36, s * 0.03)); }
      for (const e of sides) paint.block(CREAM, x + e * (r + 0.12), spring - 0.2, z - s * 0.1, 0.26, 0.27, 0.28); paint.box(CREAM, x - 0.07, x + 0.07, hi - 0.04, hi + 0.42, Math.min(z, z + s * 0.07), Math.max(z, z + s * 0.07)).face(CEMENT, [a, 0.05, z], [b, 0.05, z], [b, 0.05, z + D], [a, 0.05, z + D]);
    } else brick.face(SEAM, [a, hi, z], [b, hi, z], [b, hi, z + D], [a, hi, z + D]);
    fill(paint, [x, w, lo, hi, what], z + D * (arch ? 0.96 : 0.85), s);
  }
}
/** What stands in an opening: glass at the back, the frame just in front of it. */
function fill(p: Pile, [x, w, lo, hi, what]: Gap, z: number, s: number) {
  const a = x - w / 2, b = x + w / 2, frame = what === 'light' ? 0x5b6b7a : SLATE, flat = (c: number, x0: number, x1: number, y0: number, y1: number, d = 0.03) => p.face(c, [x0, y0, z + s * d], [x1, y0, z + s * d], [x1, y1, z + s * d], [x0, y1, z + s * d]);
  const r = w / 2, spring = hi - r;
  if (what === 'door') { flat(frame, a, b, lo, hi, 0); flat(0x66798d, a + 0.08, b - 0.08, lo + 0.08, hi - 0.08); p.block(0xc7c9c6, x + r - 0.17, 1, z + s * 0.06, 0.05, 0.16, 0.07); return; }
  p.glow = what === 'arch' ? ROOM : room(Math.round(x * 7) + (s > 0 ? 500 : 0)); if (what === 'arch') { flat(PANE, a, b, lo, spring, 0); p.face(PANE, ...Array.from({ length: 13 }, (_, i): P3 => [x + Math.cos((i / 12) * pi) * r, spring + Math.sin((i / 12) * pi) * r, z])); } else flat(what === 'milk' ? 0xa9b9b4 : PANE, a, b, lo, hi, 0); p.glow = DARK;
  const top = what === 'arch' ? spring : hi, leaves = what === 'pair' || what === 'arch' ? 2 : 1, wide = w / leaves, rail = what === 'pair' || what === 'arch' ? 0.34 : 0.1;
  for (let l = 0; l < leaves; l++) {
    const u = a + l * wide, v = u + wide; flat(frame, u, u + 0.09, lo, top); flat(frame, v - 0.09, v, lo, top); flat(frame, u + 0.09, v - 0.09, lo, lo + rail); flat(frame, u + 0.09, v - 0.09, top - 0.1, top);
    const across = what === 'light' ? 4 : what === 'tall' || what === 'milk' ? 3 : 2, down = what === 'light' ? 1 : 4;
    for (let i = 1; i < across; i++) { const m = mix(u + 0.09, v - 0.09, i / across); flat(frame, m - 0.018, m + 0.018, lo + rail, top - 0.1, 0.02); }
    for (let i = 1; i < down; i++) { const m = mix(lo + rail, top - 0.1, i / down); flat(frame, u + 0.09, v - 0.09, m - 0.018, m + 0.018, 0.02); }
  }
  if (leaves === 2) for (const e of sides) p.block(0xc7c9c6, x + e * 0.13, 0.98, z + s * 0.07, 0.03, 0.26, 0.06);
  if (what === 'arch') { p.box(0x8797a6, a, b, spring - 0.09, spring + 0.07, Math.min(z, z + s * 0.12), Math.max(z, z + s * 0.12)); for (const t of [0.25, 0.5, 0.75]) p.beam(frame, [x, spring, z + s * 0.03], [x + Math.cos(t * pi) * r, spring + Math.sin(t * pi) * r, z + s * 0.03], 0.024); }
}
/** One side of a roof of folded metal between x0 and x1, from the eaves (z, y) up to the ridge. */
function slope(p: Pile, x0: number, x1: number, [z0, y0]: P2, [z1, y1]: P2, every = 0.46, c = METAL) {
  const q = (x: number, t: number, up = 0): P3 => [x, mix(y0, y1, t) + up, mix(z0, z1, t)], n = Math.round((x1 - x0) / every);
  p.face(c, q(x0, 0), q(x1, 0), q(x1, 1), q(x0, 1)).face(NAVY, q(x0, 0, -0.14), q(x1, 0, -0.14), q(x1, 1, -0.14), q(x0, 1, -0.14)).face(NAVY, q(x0, 0), q(x1, 0), q(x1, 0, -0.14), q(x0, 0, -0.14));
  for (const x of [x0, x1]) p.face(NAVY, q(x, 0), q(x, 1), q(x, 1, -0.24), q(x, 0, -0.24));
  for (let i = 0; i <= n; i++) { const x = mix(x0, x1, i / n), a = i ? x - 0.045 : x, b = i < n ? x + 0.045 : x; p.face(RIB, q(a, 0), q(a, 1), q(x, 1, 0.075), q(x, 0, 0.075)).face(0x4f5b64, q(x, 0, 0.075), q(x, 1, 0.075), q(b, 1), q(b, 0)); }
}
const tilt = (z: number, [lo, hi]: P2, over = 0) => mix(hi, lo, Math.abs(z) / DEEP) + over;

function bathhouse() {
  const brick = new Pile(), p = new Pile();
  const wing = (e: number): Gap[] => [[e * 9.9, 0.86, 0.32, 2.62, 'tall'], [e * 11.5, 0.86, 0.32, 2.62, 'tall'], [e * 13.1, 0.86, 0.32, 2.62, 'tall'], [e * 15.6, 0.95, 1.52, 2.72, 'milk'], [e * 18.3, 0.95, 1.52, 2.72, 'milk'], [e * 20.35, 1.05, 0.05, 2.15, 'door']];
  for (const s of sides) {
    const z = s * DEEP;
    for (const e of sides) wall(brick, p, Math.min(e * MID, e * HALF), Math.max(e * MID, e * HALF), LOW[0], z, s, wing(e));
    wall(brick, p, -MID, MID, TALL[0], z, s, [-5.97, -3.09, 3.09, 5.97].flatMap((x): Gap[] => [[x, 1.72, 0.05, 2.4, 'pair'], [x, 1.62, 3.12, 3.98, 'light']]).concat([[0, 1.5, 0.05, 3.5, 'arch']]));
    // A foot of concrete, the gutters, the pipes that come down from them, and stones let into the corners.
    p.box(CEMENT, -HALF - 0.05, HALF + 0.05, -1, 0.2, Math.min(z, z + s * 0.06), Math.max(z, z + s * 0.06), false);
    for (const x of [-20.35, -5.97, -3.09, 0, 3.09, 5.97, 20.35]) p.box(CEMENT, x - 0.95, x + 0.95, -1, 0.05, Math.min(z, z + s * 0.5), Math.max(z, z + s * 0.5), false);
    for (const e of sides) p.beam(GUTTER, [e * MID, LOW[0] + 0.02, s * (DEEP + 0.56)], [e * (HALF + 0.3), LOW[0] + 0.02, s * (DEEP + 0.56)], 0.1).box(NAVY, Math.min(e * MID, e * HALF), Math.max(e * MID, e * HALF), LOW[0] - 0.24, LOW[0] - 0.02, Math.min(z, z + s * 0.05), Math.max(z, z + s * 0.05), false);
    p.beam(GUTTER, [-MID + 0.2, TALL[0] + 0.02, s * (DEEP + 0.5)], [MID - 0.2, TALL[0] + 0.02, s * (DEEP + 0.5)], 0.1).box(NAVY, -MID, MID, TALL[0] - 0.26, TALL[0] - 0.02, Math.min(z, z + s * 0.05), Math.max(z, z + s * 0.05), false);
    for (const [x, y] of [[-4.5, TALL[0]], [4.5, TALL[0]], [-8.55, LOW[0]], [8.55, LOW[0]], [-21.3, LOW[0]], [21.3, LOW[0]]]) p.beam(GUTTER, [x, 0.1, z + s * 0.12], [x, y - 0.4, z + s * 0.12], 0.055).beam(GUTTER, [x, y - 0.4, z + s * 0.12], [x, y - 0.02, z + s * 0.5], 0.055);
    for (const e of sides) for (let i = 0; i < 9; i++) { const w = i % 2 ? 0.25 : 0.4, d = 0.65 - w, c = [CREAM, 0xc6bca2, 0xd3cab3][i % 3]; p.block(c, e * (MID + 0.22 - w / 2), 0.2 + i * 0.472, z + s * (0.12 - d / 2), w, 0.468, d); if (i < 6) p.block(c, e * (HALF + 0.02 - w / 2), 0.2 + i * 0.483, z + s * (0.02 - d / 2), w, 0.479, d); }
    for (const e of sides) p.block(CREAM, e * MID, TALL[0] + 0.1, z + s * 0.12, 0.56, 0.5, 0.18).block(0xc6bca2, e * MID, TALL[0] - 0.3, z + s * 0.14, 0.5, 0.4, 0.24);
    for (const e of sides) { p.block(NAVY, e * 1.62, 2.5, z + s * 0.06, 0.1, 0.5, 0.1); p.glow = LAMP; p.turned(0xf2ead2, [[0.02, 2.52], [0.12, 2.6], [0.13, 2.9], [0.02, 3]], e * 1.62, z + s * 0.18, 6); p.glow = DARK; p.block(NAVY, e * 17, 2.2, z + s * 0.08, 0.16, 0.3, 0.14); }
  }
  for (const e of sides) {
    const X = e * HALF, x = e * MID, over = X + e * 0.36;
    brick.face(BRICK, [X, -1, -DEEP], [X, -1, DEEP], [X, LOW[0], DEEP], [X, LOW[1], 0], [X, LOW[0], -DEEP]);
    p.box(CEMENT, Math.min(X, X + e * 0.06), Math.max(X, X + e * 0.06), -1, 0.2, -DEEP, DEEP, false);
    for (const s of sides) slope(p, Math.min(x, over), Math.max(x, over), [s * (DEEP + 0.5), LOW[0] - 0.02], [0, LOW[1] + 0.12]);
    // The gable of the hall rises over the roofs of the wings: a coping of stone, square feet and a flat block at the top, and small windows that climb with it.
    const out = x + e * 0.2, back = x - e * 0.2, tops: P2[] = [[DEEP + 0.1, TALL[0] + 0.72], [DEEP - 0.62, TALL[0] + 0.72], [DEEP - 0.62, tilt(DEEP - 0.62, TALL, 0.42)], [1.12, tilt(1.12, TALL, 0.42)], [1.12, TALL[1] + 0.86]], line = [...tops, ...tops.map(([z, y]): P2 => [-z, y]).reverse()];
    for (const X_ of [out, back]) for (let i = 1; i < line.length; i++) { const [a, ya] = line[i - 1], [b, yb] = line[i]; if (Math.abs(a - b) > 1e-3) brick.face(BRICK, [X_, 1.5, a], [X_, 1.5, b], [X_, yb, b], [X_, ya, a]); }
    for (const s of sides) brick.face(BRICK, [out, 0, s * (DEEP + 0.1)], [back, 0, s * (DEEP + 0.1)], [back, TALL[0] + 0.72, s * (DEEP + 0.1)], [out, TALL[0] + 0.72, s * (DEEP + 0.1)]);
    for (let i = 1; i < line.length; i++) {
      const [a, ya] = line[i - 1], [b, yb] = line[i], up = 0.13, u = out + e * 0.07, v = back - e * 0.07;
      if (Math.abs(a - b) < 1e-3) { brick.face(BRICK, [out, ya, a], [back, ya, a], [back, yb, b], [out, yb, b]); continue; }
      p.face(CREAM, [u, ya + up, a], [v, ya + up, a], [v, yb + up, b], [u, yb + up, b]).face(CREAM, [u, ya, a], [u, yb, b], [u, yb + up, b], [u, ya + up, a]).face(CREAM, [v, ya, a], [v, yb, b], [v, yb + up, b], [v, ya + up, a]);
    }
    for (const s of sides) for (const z of [1.55, 2.95, 4.35]) {
      const q = (d: number, h: number): P3 => [out + e * 0.015, tilt(z + d, LOW) + h, s * (z + d)]; p.glow = DIM; p.face(0x222b33, q(0, 0.52), q(1.05, 0.52), q(1.05, 1.02), q(0, 1.02)); p.glow = DARK;
      for (const h of [0.52, 0.77, 1.02]) p.beam(NAVY, q(0, h), q(1.05, h), 0.03); for (const d of [0, 0.35, 0.7, 1.05]) p.beam(NAVY, q(d, 0.52), q(d, 1.02), 0.022);
    }
    for (const s of sides) { // vents, a pipe and a gull's favourite place
      const y = (z: number) => tilt(z, LOW, 0.1); for (const [u, z] of [[e * 12.4, 2.2], [e * 17.2, 3.4], [e * 19.4, 1.1]]) p.block(0xb8c0c2, u, y(z) - 0.1, s * z, 0.42, 0.5, 0.42).block(0xd0d5d6, u, y(z) + 0.42, s * z, 0.62, 0.12, 0.62); p.beam(0xaeb5b7, [e * 14.8, y(2.8), s * 2.8], [e * 14.8, y(2.8) + 0.6, s * 2.8], 0.05);
    }
  }
  for (const s of sides) {
    slope(p, -MID + 0.2, MID - 0.2, [s * (DEEP + 0.45), TALL[0] - 0.02], [0, TALL[1] + 0.12]);
    // The strip of milky glass along the ridge.
    const a: P2 = [1.25, tilt(1.25, TALL, 0.26)], b: P2 = [0, TALL[1] + 0.36]; p.glow = DIM; p.face(0xd3dcdc, [-MID + 0.8, a[1], s * a[0]], [MID - 0.8, a[1], s * a[0]], [MID - 0.8, b[1], 0], [-MID + 0.8, b[1], 0]); p.glow = DARK;
    p.beam(0xe7eaea, [-MID + 0.8, a[1] - 0.04, s * a[0]], [MID - 0.8, a[1] - 0.04, s * a[0]], 0.09); for (const x of row(8, 2 * MID - 1.6)) p.beam(0xe7eaea, [x, a[1] + 0.02, s * a[0]], [x, b[1] + 0.02, 0], 0.03);
  }
  p.beam(0xe7eaea, [-MID + 0.8, TALL[1] + 0.38, 0], [MID - 0.8, TALL[1] + 0.38, 0], 0.07);
  // The north end with the louvre in its gable and the doors to the yard. The south end has a square one above the café.
  const louvre = (x: number, w: number, lo: number, hi: number, round: boolean) => { const o = x + Math.sign(x) * 0.02; p.face(0x26303b, [o, lo, -w / 2], [o, lo, w / 2], [o, hi, w / 2], [o, hi, -w / 2]); if (round) p.face(0x26303b, ...Array.from({ length: 9 }, (_, i): P3 => [o, hi + Math.sin((i / 8) * pi) * (w / 2), Math.cos((i / 8) * pi) * (w / 2)])); for (let y = lo + 0.1; y < hi; y += 0.16) p.beam(0x4c5a68, [o, y, -w / 2], [o, y, w / 2], 0.045); };
  louvre(HALF, 0.95, 3.7, 4.5, true); louvre(-HALF, 1.7, 3.95, 5.15, false);
  for (const [z, w, h] of [[-2.9, 2.5, 2.4], [0.9, 1, 2.15], [2.6, 1, 2.15]]) p.box(0x232a33, HALF, HALF + 0.05, 0.05, h, z - w / 2, z + w / 2, false);
  for (const [z, c] of [[-0.9, 0x2f6a4a], [3.9, 0x2f6a4a], [5.4, 0x2c57a8]]) p.box(c, HALF + 0.7, HALF + 1.9, 0.12, 1.25, z - 0.85, z + 0.55).box(0x20262b, HALF + 0.62, HALF + 1.98, 1.25, 1.36, z - 0.9, z + 0.6);
  for (const s of sides) for (const e of sides) { const x = e * 20.35, z = s * (DEEP + 0.03); p.words([x - s * 0.5, 2.3, z], [x + s * 0.5, 2.3, z], 0.2, e > 0 ? WORDS.women : WORDS.men); }
  cafe(p);
  // The terrace towards the beach with its low wall to sit on, and what people throw away.
  p.box(0xa9a69c, -HALF - 11.5, HALF + 2.6, -0.9, 0.03, -DEEP - 4.6, -DEEP, false).box(0xa9a69c, -HALF - 11.5, -HALF, -0.9, 0.03, -DEEP, DEEP + 1.4, false);
  p.box(0xb7b4a9, -9.4, 13.6, 0, 0.46, -DEEP - 4.6, -DEEP - 4.1, false).box(0xb7b4a9, -HALF - 11.2, -HALF - 8.4, 0, 0.48, -2.6, -1.9, false);
  for (const [x, c] of [[-18.1, 0x2b5cae], [-17.2, 0x2f63b4], [-16.3, 0x3a4147]]) p.block(c, x, 0.06, -DEEP - 1, 0.72, 0.98, 0.72).block(0x23282d, x, 1.04, -DEEP - 1, 0.78, 0.24, 0.78).box(0x101418, x - 0.24, x + 0.24, 1.08, 1.2, -DEEP - 1.4, -DEEP - 1.38, false);
  return group(brick.of('brick'), p.painted());
}

/** The café of grey metal at the south end: a band of folded metal under a deep roof, and the glass set back in its shade behind posts of steel and low grilles. */
function cafe(p: Pile) {
  const x0 = -HALF, x1 = -HALF - 5.5, back = x1 + 1.15, w = 3.62, eave = 2.92, top = 4.72, wide = w + 0.95, grey = 0x9aa09f, light = 0xb2b7b5, steel = 0x6f8294, dark = 0x222c33, at = (z: number) => mix(top, eave, Math.abs(z) / wide);
  for (const s of sides) {
    slope(p, x1 - 0.55, x0, [s * wide, eave], [0, top], 0.42, 0x76828a); p.beam(GUTTER, [x0, eave - 0.02, s * (wide + 0.06)], [x1 - 0.55, eave - 0.02, s * (wide + 0.06)], 0.09);
    for (let i = 0; i < 22; i++) { const a = mix(x0, x1, i / 22), b = mix(x0, x1, (i + 1) / 22); p.face(i % 2 ? grey : light, [a, 2.32, s * (w + 0.06)], [b, 2.32, s * (w + 0.06)], [b, 2.98, s * (w + 0.06)], [a, 2.98, s * (w + 0.06)]); }
    // Metal, with a window to sell from on the side of the beach, then glass, then a grille of crossed bars.
    const solid = s < 0 ? x0 - 2.1 : x0 - 1.2, z = s * w, n = s < 0 ? 2 : 3; p.box(light, solid, x0, -0.9, 2.32, Math.min(z, z - s * 0.1), Math.max(z, z - s * 0.1), false);
    if (s < 0) { p.box(NAVY, x0 - 1.66, x0 - 0.54, 0.98, 2.12, z - 0.03, z, false); p.glow = ROOM; p.face(0x5d564a, [x0 - 1.58, 1.05, z - 0.04], [x0 - 0.62, 1.05, z - 0.04], [x0 - 0.62, 2.05, z - 0.04], [x0 - 1.58, 2.05, z - 0.04]); p.glow = LAMP; p.box(0xf2dcae, x0 - 1.3, x0 - 0.9, 1.72, 1.84, z - 0.06, z - 0.05, false); p.glow = DARK; p.block(NAVY, x0 - 1.1, 0.96, z - 0.16, 1.2, 0.06, 0.34); }
    pane(p, (u, y, d) => [u, y, z + s * (d - 0.05)], solid, back, s < 0 ? 3 : 7); for (let i = 0; i <= n; i++) p.block(NAVY, mix(solid, back, i / n), 0, z, 0.09, 2.32, 0.09);
    for (let k = -5; k < 4; k++) { const lo = Math.max(0, -k * 0.4), hi = Math.min(2.2, (1.15 - k * 0.3) / 0.75); if (hi > lo) for (const e of sides) { const q = (y: number): P3 => { const u = k * 0.3 + y * 0.75; return [x1 + (e > 0 ? u : 1.15 - u), 0.1 + y, z]; }; p.beam(0x2b353d, q(lo), q(hi), 0.014, 0.014, 3); } }
  }
  // The gable, with the same folds, and below it the ceiling of the porch.
  const n = 30; for (let i = 0; i < n; i++) { const a = mix(-w - 0.06, w + 0.06, i / n), b = mix(-w - 0.06, w + 0.06, (i + 1) / n), x = x1 - 0.06; p.face(i % 2 ? grey : light, [x, 2.32, a], [x, 2.32, b], [x, at(b) - 0.05, b], [x, at(a) - 0.05, a]); }
  p.face(0x7d858a, [x1 - 0.06, 2.33, -w], [x1 - 0.06, 2.33, w], [back, 2.33, w], [back, 2.33, -w]).box(CEMENT, x1 - 0.1, x0, -0.9, 0.1, -w - 0.08, w + 0.08, false);
  // Glass on both sides of the open door. Behind it are the counter, the machine for the coffee, a shelf and the board with the prices.
  const front = (z: number, y: number, d: number): P3 => [back - d, y, z], door: P2 = [-0.75, 1.05], wall = back + 2.5; pane(p, front, -w, door[0], 11); pane(p, front, door[1], w, 19); p.face(NAVY, front(door[0], 2.14, 0), front(door[1], 2.14, 0), front(door[1], 2.33, 0), front(door[0], 2.33, 0));
  p.glow = ROOM; p.face(0xd8c6a0, [wall, 0.1, -1.7], [wall, 0.1, 2], [wall, 2.33, 2], [wall, 2.33, -1.7]); for (const z of [-1.7, 2]) p.face(0xc9b792, [back, 0.1, z], [wall, 0.1, z], [wall, 2.33, z], [back, 2.33, z]); p.face(0xb7a888, [back, 2.32, -1.7], [back, 2.32, 2], [wall, 2.32, 2], [wall, 2.32, -1.7]).face(0x8b7a62, [back, 0.11, -1.7], [back, 0.11, 2], [wall, 0.11, 2], [wall, 0.11, -1.7]);
  p.box(0x9a6b42, back + 1.05, back + 1.65, 0.1, 1.1, -1.5, 1.3).box(0x3c332b, back + 1, back + 1.7, 1.1, 1.16, -1.55, 1.35).box(0xc3c8ca, back + 1.2, back + 1.6, 1.16, 1.58, -1.2, -0.45).box(0x1f2529, wall - 0.05, wall - 0.03, 1.35, 2.2, -0.5, 1.6); p.glow = LAMP;
  for (let k = 0; k < 10; k++) p.box(0xe9e2cf, wall - 0.07, wall - 0.06, 1.48 + 0.13 * (k % 5), 1.52 + 0.13 * (k % 5), k < 5 ? -0.4 : 0.65, (k < 5 ? 0 : 1.05) + 0.4 * hash(k, 3)); for (const z of [-0.9, 0.2, 1.1]) p.turned(0xffe2a6, [[0.02, 2.02], [0.12, 1.88], [0.02, 1.84]], back + 1.3, z, 6); p.glow = DARK;
  for (let k = 0; k < 8; k++) p.box([0x8c3b2a, 0xd9c07a, 0x3f6d5a, 0xe5ded0][k % 4], back + 1.3, back + 1.42, 1.16, 1.3 + 0.1 * hash(k, 5), -0.3 + k * 0.17, -0.2 + k * 0.17);
  p.box(SLATE, back - 0.95, back, 0.12, 2.12, door[1] - 0.02, door[1] + 0.04).box(PANE, back - 0.83, back - 0.12, 0.35, 2, door[1] - 0.03, door[1] + 0.05);
  // Four posts, a grille between the outer ones on each side, and the edge above them.
  for (const z of row(4, w * 2)) p.block(steel, x1, 0, z, 0.13, 2.34, 0.13);
  for (const s of sides) { const a = s * (w / 3 + 0.07), b = s * (w - 0.07); for (const y of [0.18, 0.95]) p.beam(dark, [x1, y, a], [x1, y, b], 0.028); for (let i = 1; i < 12; i++) p.beam(dark, [x1, 0.18, mix(a, b, i / 12)], [x1, 0.95, mix(a, b, i / 12)], 0.013, 0.013, 3); }
  const c = 0x8c8e8a, far = x1 - 1.7, y = 2.98; p.beam(c, [far, y, -3.5], [far, y, 3.5], 0.075).beam(c, [x1 - 0.1, 4.12, -0.75], [x1 - 0.1, 4.12, 0.75], 0.08);
  for (const s of sides) { p.beam(c, [x1 - 0.1, 4.12, s * 0.12], [far, y, s * 3.45], 0.05).beam(c, [x1 - 0.1, 4.12, s * 0.1], [far, y, s * 1.2], 0.05).beam(c, [x1, y, s * 3.45], [far, y, s * 3.45], 0.055).beam(c, [x1, y, s * 1.2], [far, y, s * 1.2], 0.055); p.face(0xaab0ae, [x1 - 0.05, 3.22, s * 0.05], [x1 - 0.05, 3.22, s * 3.5], [far, 3.05, s * 3.5], [far, 3.05, s * 0.05]); }
  p.box(0x24508a, far - 0.1, far - 0.06, 2.42, 2.9, -1.95, 1.95).words([far - 0.11, 2.44, -1.9], [far - 0.11, 2.44, 1.9], 0.44, WORDS.cafe);
  // The hood of the kitchen on the roof behind.
  p.block(0xc2c7c8, x0 - 1.4, 3.6, 2.6, 0.9, 1, 0.9).turned(0xd9dddd, [[0.3, 4.6], [0.3, 5], [0.46, 5.1], [0.46, 5.6], [0.3, 5.75], [0, 5.75]], x0 - 1.4, 2.6, 8);
  p.glow = LAMP; for (const z of row(4, 5.4)) p.block(0xfff0cc, x1 - 0.8, 2.78, z, 0.3, 0.05, 0.3).block(0xfff0cc, x1 + 0.6, 2.28, z, 0.22, 0.04, 0.22); p.glow = DARK;
}
/** A window of the café from a to b, seen by day as well: dark glass in frames, a bench, a few chairs and lamps behind it. at: from along, up and out to the model. */
function pane(p: Pile, at: (u: number, y: number, d: number) => P3, a: number, b: number, seed: number) {
  const flat = (c: number, u: number, v: number, lo: number, hi: number, d: number) => p.face(c, at(u, lo, d), at(v, lo, d), at(v, hi, d), at(u, hi, d)), n = Math.max(1, Math.round(Math.abs(b - a) / 0.95)), t = (k: number) => mix(a, b, k), one = 1 / Math.abs(b - a);
  p.glow = DIM; flat(0x2a353b, a, b, 0.1, 2.33, 0); p.glow = ROOM; flat(0x5b5648, a, b, 1.35, 2.2, 0.004); flat(0x6e6553, t(0.08), t(0.6), 1.5, 2.05, 0.006); p.glow = DARK; flat(0x463c30, a, b, 0.82, 0.9, 0.008);
  for (let k = 0; k * 0.7 * one < 0.85; k++) { const u = (0.35 + k * 0.7) * one; flat([0x7c5a3a, 0x37566a, 0x6d3a2c][(k + seed) % 3], t(u - 0.16 * one), t(u + 0.16 * one), 0.48, 1.02, 0.012); flat(0x1b2023, t(u - 0.14 * one), t(u - 0.1 * one), 0.1, 0.48, 0.012); flat(0x1b2023, t(u + 0.1 * one), t(u + 0.14 * one), 0.1, 0.48, 0.012); }
  p.glow = LAMP; for (let k = 0; k < n; k++) { const u = (k + 0.5) / n; flat(0xffe2a6, t(u - 0.08 * one), t(u + 0.08 * one), 1.82, 1.94, 0.014); } p.glow = DARK;
  for (let k = 0; k <= n; k++) p.beam(NAVY, at(t(k / n), 0.1, 0.03), at(t(k / n), 2.33, 0.03), 0.05); for (const y of [0.14, 2.28]) p.beam(NAVY, at(a, y, 0.03), at(b, y, 0.03), 0.05);
}

// ---- The beach: fires, driftwood, nets, tables on the lawn, the last piles of an old pier, kites, and the people of an evening.
const SAND: P2 = [-30, -205];
const FIRES: P2[] = [[-133.3, -348.2], [-128.5, -332.9], [-119.1, -310.6], [-110.8, -298.7], [-100.8, -283.7], [-89.5, -270], [-65.8, -241.5], [-49, -196], [-33, -176], [-23, -157], [-8, -137]];
/** Some burn all day, all burn in the evening. */
const early = (i: number) => i % 3 === 1;
/** The four courts: middle and the bearing of the long side. */
const COURTS: P3[] = [[-45.7, -230, 137], [-21.5, -208.4, 161.5], [-15.9, -185.5, 161.5], [-34.2, -203.9, 161.5]];
/** Where the logs lie that the tides of winter have left: along this line, a few metres to either side. */
const TIDE: P2[] = [[-122, -320], [-97, -291], [-79, -262], [-60, -238], [-50, -216], [-34, -193], [-16, -168], [-4, -146], [10, -124], [24, -99], [36, -74], [46, -46], [55, -22]];
const along = (line: P2[], t: number): [number, number, number] => { const k = clamp(t, 0, 0.9999) * (line.length - 1), i = Math.floor(k), [a, b] = [line[i], line[i + 1]], f = k - i; return [mix(a[0], b[0], f), mix(a[1], b[1], f), Math.atan2(b[0] - a[0], a[1] - b[1]) / rad]; };
const GREYS = [0x9c9181, 0x8a8073, 0xa89c8a, 0x7d7367, 0x93836f];
/** Logs with somebody on them who looks over the water. */
const PERCH = [2, 9, 15, 22, 28, 34];
const LOGS = Array.from({ length: 58 }, (_, i) => { const [x, z, b] = along(TIDE, (i + hash(i, 1)) / 58), a = (b + 90) * rad, off = (hash(i, 2) - 0.5) * 9, big = PERCH.includes(i); return { x: x + Math.sin(a) * off, z: z - Math.cos(a) * off, turn: b + (big ? 0 : (hash(i, 3) - 0.5) * (hash(i, 4) < 0.25 ? 150 : 46)), long: big ? 5.4 : 2.2 + 6.4 * hash(i, 5) ** 1.6, r: big ? 0.25 : 0.12 + 0.24 * hash(i, 6) ** 1.4, seed: i }; })
  .filter((l) => FIRES.every(([x, z]) => Math.hypot(l.x - x, l.z - z) > 4.6 + l.long / 2) && COURTS.every(([x, z]) => Math.hypot(l.x - x, l.z - z) > 9.5));

/** A log bleached by the sea, half sunk in the sand, crooked and split. Some still have the stumps of their roots. */
function log(p: Pile, x: number, z: number, turn: number, long: number, r: number, seed: number, root = false) {
  const n = 10, d: P2 = [Math.sin(turn * rad), -Math.cos(turn * rad)], cuts = Math.max(3, Math.min(6, Math.round(long / 1.1))), bend = (hash(seed, 8) - 0.5) * long * 0.14, rings: P3[][] = [], outs: P3[][] = [], at: P2[] = [];
  for (let i = 0; i <= cuts; i++) {
    const t = i / cuts, s = (t - 0.5) * long, off = bend * Math.sin(t * pi), R = r * (1.08 - 0.42 * t) * (0.93 + 0.14 * hash(seed, i, 7)), mx = x + d[0] * s - d[1] * off, mz = z + d[1] * s + d[0] * off; at.push([mx, mz]);
    // Every edge keeps to its own radius, so that knots and cracks run along the wood. The ends are splintered.
    const way = (k: number): P3 => { const a = (k / n) * tau + seed; return [-d[1] * Math.cos(a), Math.sin(a), d[0] * Math.cos(a)]; };
    outs.push(Array.from({ length: n }, (_, k) => way(k))); rings.push(Array.from({ length: n }, (_, k): P3 => { const w = way(k), q = R * (0.86 + 0.2 * hash(seed, k) + 0.05 * hash(seed, k, i)), ragged = i % cuts ? 0 : (i ? 1 : -1) * hash(seed, k, 9) * r * 0.55; return [mx + w[0] * q + d[0] * ragged, r * 0.6 + w[1] * q, mz + w[2] * q + d[1] * ragged]; }));
  }
  p.at(); p.foot = null; for (let i = 1; i <= cuts; i++) for (let k = 0; k < n; k++) { const j = (k + 1) % n; p.soft(hash(seed, k, 5) < 0.16 ? 0x5d554c : GREYS[Math.floor(hash(seed, k) * 5)], [rings[i - 1][k], rings[i - 1][j], rings[i][j], rings[i][k]], [outs[i - 1][k], outs[i - 1][j], outs[i][j], outs[i][k]]); }
  for (const [e, i] of [[-1, 0], [1, cuts]]) { const mid: P3 = [at[i][0] + d[0] * e * r * 0.12, r * 0.6, at[i][1] + d[1] * e * r * 0.12]; for (let k = 0; k < n; k++) p.face(k % 3 ? 0x92836b : 0x74664f, mid, rings[i][k], rings[i][(k + 1) % n]); }
  if (root) { p.foot = at[0]; for (let k = 0; k < 6; k++) { const a = (k / 6) * tau + seed, far = r * (1.5 + 0.9 * hash(seed, k, 3)), u = Math.cos(a) * far, v = r * 0.7 + Math.sin(a) * far, w: P3 = [at[0][0] + d[0] * 0.2, r * 0.7, at[0][1] + d[1] * 0.2]; if (v < 0) continue; p.beam(GREYS[k % 5], w, [w[0] - d[1] * u - d[0] * 0.45, v, w[2] + d[0] * u - d[1] * 0.45], r * 0.6, r * 0.16, 5); } }
  p.foot = null;
}
/** The seats around fire i: logs, by the angle at which they lie. */
const seatsAt = (i: number) => { const from = 0.6 + i * 1.7; return [0, 1, 2].map((k) => from + k * 1.75); };

function beach() {
  const p = new Pile(), rust = 0x44271b, soot = 0x211d1b;
  for (const l of LOGS) log(p, l.x, l.z, l.turn, l.long, l.r, l.seed, l.r > 0.25 && !PERCH.includes(l.seed));
  const hearth = new Pile(); FIRES.forEach(([x, z], i) => {
    const p = hearth;
    // A box of thick steel, rusty and black with soot, half full of ash, with an iron grate that folds away.
    const look = (seatsAt(i)[0] + 0.87) / rad, h = 0.5, w = 0.62; p.foot = [x, z]; p.at(x, z, look);
    for (const s of sides) p.box(i % 2 ? rust : 0x33261f, s * w - 0.03, s * w + 0.03, -0.3, h, -w, w, false).box(rust, -w, w, -0.3, h, s * w - 0.03, s * w + 0.03, false);
    p.face(0x5d5852, [-w, 0.2, -w], [w, 0.2, -w], [w, 0.2, w], [-w, 0.2, w]); for (const u of row(6, 1)) p.beam(soot, [w + 0.03, h - 0.02, u], [w + 0.66, h + 0.62, u], 0.018); for (const t of [0, 1]) p.beam(soot, [w + 0.03 + 0.63 * t, h + 0.64 * t, -0.52], [w + 0.03 + 0.63 * t, h + 0.64 * t, 0.52], 0.024);
    // Split wood in it, crossed like a hut, and more beside it.
    for (let k = 0; k < 5; k++) { const a = k * 1.256 + i; p.beam(k % 2 ? 0x3a2a20 : 0x5a4230, [Math.cos(a) * 0.42, 0.24, Math.sin(a) * 0.42], [Math.cos(a) * 0.07, 0.74, Math.sin(a) * 0.07], 0.06, 0.045); }
    for (let k = 0; k < 6; k++) p.beam(k % 2 ? 0x94724e : 0x7d5c3c, [2.8 + 0.13 * (k % 3), 0.07 + 0.12 * Math.floor(k / 3), -0.25], [2.85 + 0.13 * (k % 3), 0.07 + 0.12 * Math.floor(k / 3), 0.2], 0.062, 0.062, 5);
    p.at(); for (const [k, a] of seatsAt(i).entries()) { const r = 2.15; log(p, x + Math.cos(a) * r, z + Math.sin(a) * r, a / rad, 2.1, 0.25, i * 7 + k); }
    const a = seatsAt(i)[2] + 0.95, c = [0xa8321f, 0x2a639c, 0xd6d4ca][i % 3]; p.foot = [x, z]; p.at(x + Math.cos(a) * 2.8, z + Math.sin(a) * 2.8, i * 50); p.block(c, 0, 0, 0, 0.56, 0.32, 0.36).block(0xf0eee8, 0, 0.32, 0, 0.58, 0.07, 0.38); p.foot = null;
  });
  for (const [cx, cz, look] of COURTS) {
    // Posts, a net of blue tape and thin lines, and blue bands on the sand around the court.
    p.at(cx, cz, look); const band = 0x2f6fc4, a = look * rad, foot = (u: number, v: number) => { p.foot = [cx + u * Math.cos(a) - v * Math.sin(a), cz + u * Math.sin(a) + v * Math.cos(a)]; };
    foot(0, 0); for (const s of sides) p.beam(0x9aa1a5, [s * 4.75, -0.4, 0], [s * 4.75, 2.55, 0], 0.055, 0.05, 6);
    for (const [y, r, c] of [[2.4, 0.035, band], [1.45, 0.03, band], [1.93, 0.007, 0x2a2d30], [2.16, 0.007, 0x2a2d30], [1.69, 0.007, 0x2a2d30]]) p.beam(c, [-4.7, y, 0], [4.7, y, 0], r); for (const u of row(35, 8.4)) p.beam(0x2a2d30, [u, 1.45, 0], [u, 2.4, 0], 0.006, 0.006, 3);
    for (const s of sides) { for (const v of row(5, 12.8)) { foot(s * 4, v); p.face(band, [s * 4 - 0.035, 0.05, v - 1.6], [s * 4 + 0.035, 0.05, v - 1.6], [s * 4 + 0.035, 0.05, v + 1.6], [s * 4 - 0.035, 0.05, v + 1.6]); } foot(0, s * 8); p.face(band, [-4, 0.05, s * 8 - 0.035], [4, 0.05, s * 8 - 0.035], [4, 0.05, s * 8 + 0.035], [-4, 0.05, s * 8 + 0.035]); }
    p.foot = null;
  }
  for (const [x, z, look] of [[31, -149, 40], [39, -140, 10], [47, -130, 65], [54, -116, 20], [61, -101, 80]]) {
    p.foot = [x, z]; p.at(x, z, look); const wood = 0x8b7a62; for (const u of row(5, 0.62)) p.box(wood, -0.95, 0.95, 0.72, 0.77, u - 0.07, u + 0.07);
    for (const s of sides) { p.box(0x7d6d57, -0.95, 0.95, 0.43, 0.48, s * 0.72 - 0.13, s * 0.72 + 0.13); for (const e of sides) p.beam(0x54585a, [e * 0.7, 0, s * 0.75], [e * 0.7, 0.72, s * 0.2], 0.035); for (const e of sides) p.beam(0x54585a, [e * 0.7, 0.42, 0], [e * 0.7, 0.42, s * 0.8], 0.03); } p.foot = null;
  }
  // What is left of the piles off the northern point.
  p.at(); for (let i = 0; i < 13; i++) { if (hash(i, 31) < 0.2) continue; const x = -152 - (i >> 1) * 4.3 + hash(i, 32), z = -331 - (i % 2) * 3.6 - (i >> 1) * 1.1, h = 0.7 + 1.5 * hash(i, 33); p.foot = [x, z]; p.beam(0x3b352e, [x, -1.4, z], [x + 0.1 * (hash(i, 34) - 0.5), h, z], 0.2, 0.15, 7).face(0x57504a, ...Array.from({ length: 7 }, (_, k): P3 => [x + Math.cos((k / 7) * tau) * 0.16, h + 0.12 * hash(i, k), z + Math.sin((k / 7) * tau) * 0.16])); p.foot = null; }
  const solid = shifted(p, SAND).of('stone'), warm = shifted(hearth, SAND).of('copper');

  // One tongue of a flame: a soft leaf, bright below and red at its tip.
  const t = new Pile(), line: P2[] = [[0.1, 0], [0.2, 0.2], [0.17, 0.45], [0.08, 0.75], [0, 1]], hot = [0xffa63a, 0xff8420, 0xf4520e, 0xa81e04]; for (let i = 0; i < 4; i++) t.turned(hot[i], [line[i], line[i + 1]], 0, 0, 6);
  for (let i = 0; i < t.p.length; i += 3) { const y = t.p[i + 1]; t.p[i] += 0.09 * Math.sin(y * 5.5) * y; t.p[i + 2] += 0.05 * Math.sin(y * 8); }
  const flames = new Many(t.geometry(), new THREE.MeshBasicMaterial({ ...add, vertexColors: true, color: new THREE.Color(0.95, 0.95, 0.95) }), FIRES.length * 6, false); flames.mesh.name = 'flames';
  const haze = halo(FIRES.length * 11); haze.mesh.name = 'haze';
  // A kite: two bright wings, a keel and two long tails.
  const q = new Pile(); q.face(0xe8452c, [0, 0, -0.9], [-1.35, 0.16, 0.55], [0, 0.06, 0.3]).face(0xf2b52e, [0, 0, -0.9], [1.35, 0.16, 0.55], [0, 0.06, 0.3]).face(0x2f7fd0, [0, 0, -0.6], [0, 0.06, 0.3], [0, -0.5, 0.1]);
  for (const s of sides) for (let i = 0; i < 7; i++) { const w = (j: number): P3 => [s * 0.35 + 0.22 * Math.sin(j * 1.1 + s), 0.06 - j * 0.16, 0.35 + j * 0.62]; const a = w(i), b = w(i + 1); q.face(i % 2 ? 0xf2b52e : 0x35a06a, a, [a[0] + 0.12, a[1], a[2]], [b[0] + 0.12, b[1], b[2]], b); }
  const kites = new Many(q.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 }), 2, false); kites.mesh.name = 'kites';
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.115, 1), new THREE.MeshStandardMaterial({ color: 0xf0d24a, roughness: 0.6 })); ball.name = 'ball'; ball.castShadow = true;
  const o = group(solid, warm, flames.mesh, haze.mesh, kites.mesh, ball); ball.position.set(COURTS[1][0] - SAND[0], 2, COURTS[1][1] - SAND[1]);
  Object.assign(o.userData, { flames, haze, kites, floor: FIRES.map(() => [0, 0, 0]), eye: [0, -60] }); return o;
}
/** The same faces counted from another middle. The feet keep the numbers of the map. */
function shifted(p: Pile, [x, z]: P2) { for (let i = 0; i < p.p.length; i += 3) { p.p[i] -= x; p.p[i + 2] -= z; } return p; }

const turn = new THREE.Matrix4(), size = new THREE.Vector3(), tint = new THREE.Color();
/** Flames that lick, smoke that drifts off to the northeast, the light on the sand, and the kites. */
function burn(o: THREE.Object3D, time: number, night: number) {
  const { flames, haze, kites, floor, eye } = o.userData as { flames: Many; haze: Many; kites: Many; floor: P3[]; eye: P2 };
  flames.n = haze.n = kites.n = 0; flood(o.children[1], night, 0xff8a40, 0.2, 1.4);
  const evening = clamp(night * 1.6, 0, 1);
  const near = Math.hypot(eye[0], eye[1]) < 600; if (near) FIRES.forEach(([X, Z], i) => {
    const heat = early(i) ? mix(0.62, 1, evening) : evening; if (heat < 0.05) return;
    const x = X - SAND[0], z = Z - SAND[1], [y, gx, gz] = floor[i], face = Math.atan2(eye[0] - x, eye[1] - z), wave = 0.85 + 0.15 * Math.sin(time * 9 + i * 2) * Math.sin(time * 5.3 + i);
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + i, beat = 0.72 + 0.28 * Math.sin(time * (7 + k * 1.3) + k * 2.1 + i) + 0.14 * Math.sin(time * 17 + k * 5), r = k ? 0.24 : 0;
      flames.add(x + Math.cos(a) * r, y + 0.24, z + Math.sin(a) * r, a + time * 0.7, 0.16 * Math.sin(time * 4 + k), (k ? 0.95 : 1.25) * heat, 0.14 * Math.cos(time * 3.1 + k * 2), beat * (k ? 1.05 : 1.2));
    }
    const put = (m: THREE.Matrix4, r: number, g: number, b: number) => { m.toArray(haze.mesh.instanceMatrix.array, haze.n * 16); haze.tint(haze.n++, tint.setRGB(r, g, b)); };
    // The glow around the flames, and on the sand as soon as it gets dark.
    put(turn.makeRotationY(face).scale(size.set(2.6 * heat, 2.4 * heat, 1)).setPosition(x, y + 0.75, z), (0.1 + 0.16 * night) * wave, (0.035 + 0.055 * night) * wave, (0.006 + 0.01 * night) * wave);
    if (night > 0.03) put(turn.set(15, 0, -gx, x, 15 * gx, 15 * gz, 1, y + 0.12, 0, 15, -gz, z, 0, 0, 0, 1), 0.3 * night * wave, 0.115 * night * wave, 0.026 * night * wave);
    for (let k = 0; k < 9; k++) {
      const t = (time * 0.1 + k / 9 + i * 0.37) % 1, up = 1.1 + t * 7.5, off = t * t * 6.5, thick = Math.min(1, t * 5) * (1 - t) ** 1.7 * heat * (0.7 + 0.5 * hash(i, k)), s = 1.7 + t * 4.6, warm = night * (1 - t) ** 2;
      put(turn.makeRotationY(face).scale(size.set(s, s, 1)).setPosition(x + off * 0.72 + 0.35 * Math.sin(t * 7 + i + k), y + up, z - off * 0.7), thick * (0.075 - 0.062 * night + 0.032 * warm), thick * (0.079 - 0.065 * night + 0.013 * warm), thick * (0.086 - 0.07 * night + 0.006 * warm));
    }
  });
  if (near && night < 0.5) for (const [i, [x, z, h]] of [[-8, -178, 31], [-78, -290, 38]].entries()) { const t = time * 0.4 + i * 3; kites.add(x - SAND[0] + 5 * Math.sin(t), h + 2.4 * Math.sin(t * 2), z - SAND[1] + 1.5 * Math.cos(t), 225 * rad + 0.35 * Math.cos(t), 0.75, 1.5, 0.4 * Math.cos(t)); }
  for (const m of [flames, haze, kites]) m.done();
}

/** People who stay for a while: where, the bearing they look to, what they do in turn, how high their seat is, and whether a fire lights them. */
type Stay = [x: number, z: number, look: number, ways: Doing[], up?: number, fire?: number];
const look = (x: number, z: number, [a, b]: P2) => Math.atan2(a - x, z - b) / rad;
const STAYS: Stay[] = [
  ...FIRES.flatMap(([x, z], i) => seatsAt(i).flatMap((a, k): Stay[] => {
    if (k === 2) { const b = a + 1.35 + 0.25 * hash(i, 3), u = x + Math.cos(b) * 1.95, v = z + Math.sin(b) * 1.95; return [[u, v, look(u, v, [x, z]), [['pockets', 'drink'], ['folded', 'standR'], ['talk', 'hip'], ['strum']][i % 4] as Doing[], 0, 1]]; }
    return sides.filter((s) => hash(i, k, s + 4) < 0.86).map((s): Stay => { const u = x + Math.cos(a) * 2.08 - Math.sin(a) * s * 0.46, v = z + Math.sin(a) * 2.08 + Math.cos(a) * s * 0.46; return [u, v, look(u, v, [x, z]), (s > 0 ? ['sitTalk', 'sit'] : ['sitCup', 'sit', 'sitTalk']) as Doing[], 0, 1]; });
  })),
  ...LOGS.filter((l) => PERCH.includes(l.seed)).flatMap((l) => sides.map((s): Stay => [l.x + Math.sin(l.turn * rad) * s * 0.42, l.z - Math.cos(l.turn * rad) * s * 0.42, l.turn + 90 + (s > 0 ? 8 : -6), s > 0 ? ['sit', 'sitTalk'] : ['sitCup', 'sit']])),
  // A queue at the café, two who fly kites, and some who watch the sun go down.
  [11.2, -169.2, 343, ['standL', 'read']], [12.1, -167.7, 340, ['pockets', 'standR']], [12.9, -166.3, 350, ['talk', 'folded']], [13.7, -165.6, 260, ['hip', 'drink']],
  [-30, -160, 32, ['snap', 'standL']], [-96, -272, 30, ['hip', 'standR']], [-20, -141, 250, ['pockets', 'snap']], [-19, -140.2, 246, ['drink', 'standL']], [-88, -240, 262, ['snap', 'read']], [2, -103, 255, ['folded', 'standL']], [3.2, -102.5, 250, ['pockets']],
];
/** What a wheel runs into: the fires, the thicker logs, the posts of the nets. Middle and radius, in a row along each log. */
const BUMPS: P3[] = [...FIRES.map(([x, z]): P3 => [x, z, 0.85]), ...COURTS.flatMap(([x, z, a]) => sides.map((s): P3 => [x + s * 4.75 * Math.cos(a * rad), z + s * 4.75 * Math.sin(a * rad), 0.12])),
  ...[...LOGS.filter((l) => l.r > 0.19), ...FIRES.flatMap(([x, z], i) => seatsAt(i).map((a) => ({ x: x + Math.cos(a) * 2.15, z: z + Math.sin(a) * 2.15, turn: a / rad, long: 2.1, r: 0.25 })))].flatMap((l) => row(Math.ceil(l.long / 0.5), l.long - 0.3).map((s): P3 => [l.x + Math.sin(l.turn * rad) * s, l.z - Math.cos(l.turn * rad) * s, l.r]))];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }
/** They are drawn with all other people of the city, and nobody rides through them. */
function folk(o: THREE.Object3D, world: World) {
  const mine: World['bystanders'][number] = { x: 0, z: 0, bodies: [] }, team: { x: number; z: number; look: number; act: Act; dress: Dress }[] = []; let all: One[] = [], hit = 0, t = 0, from: P3 = [0, 1.9, 0]; world.bystanders.push(mine);
  mine.show = (dt, { crowd, chill }, me) => {
    const x0 = o.position.x - SAND[0], z0 = o.position.z - SAND[1], mx = me.x - x0, mz = me.z - z0, night = (o.userData.night as number) ?? 0; mine.bodies.length = 0; mine.x = me.x; mine.z = me.z;
    for (const [x, z, r] of BUMPS) if (Math.abs(x - mx) < 5 && Math.abs(z - mz) < 5) mine.bodies.push(x + x0, z + z0, r);
    const ball = o.getObjectByName('ball')!, [cx, cz, turned] = COURTS[1]; ball.visible = Math.hypot(mx - cx, mz - cz) < 120 && night < 0.6; if (!crowd.cast.length || !o.visible || Math.hypot(mx - SAND[0], mz - SAND[1]) > 260) return;
    const put = (d: Dress, act: Act, x: number, z: number, up: number, yaw: number, away: number, head: number, lamp: number) => { if (away < 6) mine.bodies.push(x + x0, z + z0, 0.26); crowd.put(d, act, x + x0, world.land(x + x0, z + z0) + 0.04 + up, z + z0, yaw * rad, away, head, HOLDS[act.doing] ?? 0, 0, 0, undefined, lamp); };
    if (!all.length) all = STAYS.reduce<One[]>((l, stay, i) => { const d = unlike(l.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill), act = new Act(hash(i, 11)); if (stay[3][0].startsWith('sit')) d.kit &= ~(bit('pack') | bit('purse')); if (stay[3][0] === 'strum') d.kit |= bit('guitar'); act.to(stay[3][0], hash(i, 12)); l.push({ stay, dress: d, act, next: 3 + 9 * hash(i, 13), look: 0, aim: 0 }); return l; }, []);
    for (const q of all) {
      const [x, z, yaw, ways, up = 0, fire = 0] = q.stay, away = Math.hypot(x - mx, z - mz); if (away > 105) continue;
      q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - 0.5) * 1.3; } q.look += clamp((q.aim - q.look) * 3, -2, 2) * Math.min(dt, 0.1);
      put(q.dress, q.act, x, z, up, yaw, away, q.look, fire * night * 0.7);
    }
    if (!ball.visible) return;
    // Two against two at the net: the ball goes over it in a high arc, and whoever it comes to steps under it.
    const a = turned * rad, on = (u: number, v: number): P2 => [cx + u * Math.cos(a) - v * Math.sin(a), cz + u * Math.sin(a) + v * Math.cos(a)];
    if (!team.length) for (const [i, [u, v]] of ([[-1.9, -4.6], [2, -3.4], [-2, 3.6], [1.8, 4.8]] as P2[]).entries()) { const [x, z] = on(u, v), d = unlike(team.map((q) => q.dress), crowd.cast, chill * 0.4), act = new Act(hash(i, 41)); d.kit &= ~(bit('pack') | bit('purse') | bit('scarf')); act.to('standL'); team.push({ x, z, look: turned + (v < 0 ? 180 : 0), act, dress: d }); }
    dt = Math.min(dt, 0.1); t += dt / 1.55; const goal = team[hit], base = world.land(goal.x + x0, goal.z + z0) - o.position.y + 1.95, k = Math.min(1, t);
    ball.position.set(mix(from[0], goal.x - SAND[0], k), mix(from[1], base, k) + 11 * k * (1 - k), mix(from[2], goal.z - SAND[1], k)); ball.rotation.x += dt * 4;
    if (t > 0.78) goal.act.to('throw', 0.12); if (t >= 1) { from = ball.position.toArray() as P3; t = 0; hit = Math.random() < 0.3 ? hit ^ 1 : (hit < 2 ? 2 : 0) + (Math.random() < 0.5 ? 1 : 0); }
    team.forEach((q, i) => { if (i !== hit && t > 0.35) q.act.to(i % 2 ? 'standR' : 'standL'); q.act.step(dt, 0); const away = Math.hypot(q.x - mx, q.z - mz); if (away < 105) put(q.dress, q.act, q.x, q.z, 0, q.look, away, 0, 0); });
  };
}

// ---- The marina: more than a thousand berths on long docks, sailing boats and cruisers, behind three quarters of a mile of rock.
const BASIN: P2 = [-150, 700];
/** From metres out along the docks, to the west-northwest, and metres to the north side of them. */
const berth = (u: number, v: number): P2 => [-u * 0.925 + v * 0.38, -u * 0.38 - v * 0.925];
/** A row of fingers: its first one (out, north), from finger to finger, how many, how long they are on the north side and on the south side,
 * and in degrees which way the row runs and which way its fingers point, for the docks that bend. */
type Row = [u: number, v: number, step: number, n: number, north: number, south: number, way?: number, tips?: number];
const DOCKS: Row[] = [
  [-241, -498.7, 9.05, 16, 10.6, 10.6], [-246, -534, 9, 17, 11.5, 11.5], [-248.1, -570.2, 10.63, 15, 12.8, 12.8], [-259.5, -605.8, 10.66, 16, 12.9, 12.9], [-279.2, -644.4, 10.64, 18, 14.4, 14.4], [-281.2, -687.1, 10.65, 18, 14.4, 14.4], [-282.3, -728.6, 10.64, 18, 14.4, 14.4],
  [-282.9, -774, 10.64, 18, 14.4, 14.4], [-276.6, -820.3, 11.54, 16, 14.9, 14.9], [-278.1, -866.2, 11.55, 16, 15, 15], [-279.4, -912.1, 11.6, 16, 14.1, 14.1], [-279.9, -962.9, 11.56, 16, 15.7, 15.7], [-250.3, -1036.9, 13.9, 11, 22.6, 22.6], [-257.6, -1168.5, 12.7, 16, 19.8, 19.8],
  [-258, -1239.5, 12.7, 19, 17.3, 17.3], [-259, -1298, 12.2, 18, 15.5, 15.5], [-260, -1350, 11.8, 17, 14.8, 14.8], [-259.8, -1401.2, 11.55, 15, 15.3, 15.3],
  // Two gaps between the broad platforms of W, V beside its club house, H with the fuel at its end, B and its bend, A with long berths inside and short ones at its end.
  [-138, -390.5, 13.8, 2, 0, 36], [-113, -390.5, 13.2, 2, 0, 36], [-229.3, -463.2, 8.95, 16, 0, 10.3], [-186, -463.2, 11.3, 9, 12.8, 0], [-269.3, -1102.5, 12.46, 9, 0, 17.3], [-197.3, -1452.8, 12.06, 8, 14.2, 0], [-262.6, -1434, 9.4, 5, 9.6, 0], [-225.8, -1509, 20.09, 6, 33.5, 0, -20.9, 53.9], [-71.8, -1500.6, 12.38, 5, 16.6, 0, 52.9, 143.3],
];
/** A spot on a dock: metres along the row, and along its fingers. */
const onRow = ([u, v, , , , , a = 0, f = a + 90]: Row, s: number, w: number): P2 => berth(u + Math.cos(a * rad) * s + Math.cos(f * rad) * w, v + Math.sin(a * rad) * s + Math.sin(f * rad) * w);
interface Boat { x: number; z: number; yaw: number; size: number; tall: number; sails: boolean; seed: number; /** Of the whole boat. */ tint: number; /** Of its covers. */ canvas: number; /** Of its sides, if they are not white. */ side: number }
const PAINTS = [0xffffff, 0xffffff, 0xf4efe2, 0xe4eaee, 0xf7f7f2, 0xe3e8ea, 0xefe6d2, 0xf2f2ee], CANVAS = [0x23508c, 0x23508c, 0x1c2f52, 0xb89b6e, 0xc9b48c, 0x2a5d48, 0xdcdcd4, 0x2c7f8c, 0x7a2430, 0x3c4146], SIDES = [0x1d2f55, 0x16233e, 0x1d2f55, 0x1f4a3c, 0x24272b, 0x86291f, 0x7f9fb8];
const pick = (list: number[], t: number) => list[Math.floor(t * list.length)];
const BOATS: Boat[] = DOCKS.flatMap((d, j) => {
  const [, , step, n, north, south, a = 0, f = a + 90] = d, out: Boat[] = [], lean = Math.sin((f - a) * rad), free = step * lean - 2.3;
  const add = (s: number, w: number, way: number, size: number, sails: boolean, k: number) => { const [x, z] = onRow(d, s, w), [dx, dz] = berth(Math.cos(way * rad), Math.sin(way * rad)); out.push({ x: x - BASIN[0], z: z - BASIN[1], yaw: Math.atan2(dx, -dz), size, tall: 0.86 + 0.42 * hash(j, k, 5), sails, seed: j * 100 + k, tint: pick(PAINTS, hash(j, k, 7)), canvas: pick(CANVAS, hash(j, k, 20)), side: sails && hash(j, k, 21) < 0.27 ? pick(SIDES, hash(j, k, 22)) : 0 }); };
  for (let i = 0; i < n - 1; i++) for (const e of sides) {
    const tip = e > 0 ? north : south, k = i * 4 + (e > 0 ? 2 : 0), one = hash(j, k, 1) < 0.2; if (!tip) continue;
    for (const q of one ? [0] : sides) {
      if (hash(j, k, q + 2) < 0.1) continue;
      // Two share the water between two fingers. None is wider than its half, with its fenders.
      const c = k + (q > 0 ? 1 : 0), sails = hash(j, c, 6) < 0.68, wide = sails ? 3.3 : 3.85, room = one ? free - 0.4 : free / 2 - 0.15, long = one || tip > 20 ? 1.22 + 0.5 * hash(j, c, 8) : 0.82 + 0.3 * hash(j, k, q + 9), S = Math.min((tip + 1.2) / 10, room / wide, long), bow = hash(j, k, q + 12) < 0.7 ? -e : e;
      add((i + 0.5) * step + (q * (free / 2 - 0.1 - (wide * S) / 2)) / lean, e * (2.5 + S * 5), f + (bow < 0 ? 180 : 0), S, sails, c);
    }
  }
  if (north && south && hash(j, 3) < 0.7) add((n - 1) * step + 4.2, 0, 90, 1.35 + 0.35 * hash(j, 4), hash(j, 99, 6) < 0.68, 99); return out;
});

/** Low posts with a lamp along the docks, in metres of the map. */
const POSTS: P2[] = DOCKS.flatMap((d) => Array.from({ length: Math.ceil(d[3] / 3) }, (_, i) => onRow(d, (i * 3 + 0.5) * d[2], 1.2)));
/** How high a dock lies above the water, wherever the map has it. One that floats lies at half a metre. */
const dock = (land: Land) => (x: number, z: number) => { const all = [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].map(([a, b]) => land(x + a, z + b) ?? 0); return Math.max(0.5, ...all); };
/** Many live on their boats all year: these have light in the cabin. */
const homes = BOATS.filter((b) => hash(b.seed, 17) < 0.2);

/** The long pier for everybody at the south end, high above the water, with an elbow: from the quay along its outer side and back. */
const PIER = ([[-158, -1550], [-110, -1571], [-36, -1470], [-41, -1467], [-111, -1559], [-155, -1541]] as P2[]).map(([u, v]) => berth(u, v)), FOOT = berth(-163, -1545.5);
const onPier = (x: number, z: number) => { let odd = false; PIER.forEach(([a, b], i) => { const [c, d] = PIER[(i + 1) % PIER.length]; if (b > z !== d > z && x < a + ((z - b) / (d - b)) * (c - a)) odd = !odd; }); return odd; };
/** Its tall lamps, along the inner side. */
const LAMPS = ([[-44.6, -1474.4], [-59.7, -1494.2], [-74.9, -1514.2], [-90, -1534.1], [-105.1, -1554], [-124.3, -1554.4], [-146.5, -1545.3]] as P2[]).map(([u, v]) => berth(u, v));
/** Half the width and the height of the side along a hull, from the bow back to the stern. */
type Line = [z: number, top: number, low: number, high: number][];
const YACHT: Line = [[-5, 0.05, 0.02, 1.32], [-3.9, 0.72, 0.38, 1.22], [-2.2, 1.28, 0.9, 1.1], [0, 1.54, 1.24, 1], [2.4, 1.48, 1.16, 0.96], [4.9, 1.12, 0.7, 1]];
function hull(p: Pile, line: Line, side: number, stripe: number, deck: number) {
  for (let i = 1; i < line.length; i++) { const [a, wa, la, ha] = line[i - 1], [b, wb, lb, hb] = line[i]; for (const s of sides) { const k = 0.3; p.face(stripe, [s * la, -0.25, a], [s * lb, -0.25, b], [s * mix(lb, wb, k), 0.16, b], [s * mix(la, wa, k), 0.16, a]).face(side, [s * mix(la, wa, k), 0.16, a], [s * mix(lb, wb, k), 0.16, b], [s * wb, hb, b], [s * wa, ha, a]); } p.face(deck, [-wa, ha - 0.04, a], [wa, ha - 0.04, a], [wb, hb - 0.04, b], [-wb, hb - 0.04, b]); }
  const [z, w, l, h] = line[line.length - 1]; p.face(side, [-l, -0.25, z], [l, -0.25, z], [w, h, z], [-w, h, z]);
}
/** The paint of a yacht that is not white: a skin over its sides. */
function skin() {
  const p = new Pile(), e = 0.03, up = ([, w, , h]: Line[number]) => [w + e, h - 0.07] as const, down = ([, w, l]: Line[number]) => mix(l, w, 0.3) + e;
  for (let i = 1; i < YACHT.length; i++) { const a = YACHT[i - 1], b = YACHT[i]; for (const s of sides) p.face(0xffffff, [s * down(a), 0.16, a[0] - e], [s * down(b), 0.16, b[0] + e], [s * up(b)[0], up(b)[1], b[0] + e], [s * up(a)[0], up(a)[1], a[0] - e]); }
  const c = YACHT[5], z = c[0] + e; p.face(0xffffff, [-down(c), 0.16, z], [down(c), 0.16, z], [up(c)[0], up(c)[1], z], [-up(c)[0], up(c)[1], z]); return p.geometry();
}
/** The canvas of a yacht: around the sail on its boom, and the hood over the steps to the cabin. */
function wrap() {
  const p = new Pile(), c = 0xffffff, arch = [0, 1, 2, 3, 4].map((i): P2 => { const a = (i / 4) * pi; return [Math.cos(a) * 1.02, 1.1 + Math.sin(a)]; });
  p.beam(c, [0, 2.7, -0.95], [0, 2.46, 3.5], 0.27, 0.1, 5); for (let i = 1; i < 5; i++) p.face(i === 2 || i === 3 ? c : 0xe2e2e2, [arch[i - 1][0], arch[i - 1][1], 1.3], [arch[i][0], arch[i][1], 1.3], [arch[i][0] * 0.8, 1.1 + (arch[i][1] - 1.1) * 0.55, 0.2], [arch[i - 1][0] * 0.8, 1.1 + (arch[i - 1][1] - 1.1) * 0.55, 0.2]);
  return p.geometry();
}
/** A yacht of ten metres. The bow points to -z, the water is at 0. */
function yacht() {
  const p = new Pile(), white = 0xf1efe8, steel = 0xb9bfc2, up = 13.4; hull(p, YACHT, white, 0x274a78, 0xd9d3c3);
  // The cabin with a dark strip of windows, and the well behind it.
  const roof: P2[] = [[-3.1, 0.42], [-2.2, 0.8], [1, 0.98]]; for (let i = 1; i < 3; i++) { const [a, u] = roof[i - 1], [b, v] = roof[i]; for (const s of sides) p.face(white, [s * u, 1, a], [s * v, 1, b], [s * v * 0.95, 1.16, b], [s * u * 0.95, 1.16, a]).face(0x26323a, [s * u * 0.95, 1.16, a], [s * v * 0.95, 1.16, b], [s * v * 0.88, 1.4, b], [s * u * 0.88, 1.36, a]); p.face(0xe9e5da, [-u * 0.88, 1.36 + 0.04 * (i - 1), a], [u * 0.88, 1.36 + 0.04 * (i - 1), a], [v * 0.88, 1.4 + 0.08 * (i - 1), b], [-v * 0.88, 1.4 + 0.08 * (i - 1), b]); }
  p.face(white, [-0.42, 1, -3.1], [0.42, 1, -3.1], [0.37, 1.36, -3.1], [-0.37, 1.36, -3.1]).face(0x6a5844, [-0.98, 0.99, 1], [0.98, 0.99, 1], [0.86, 1.48, 1], [-0.86, 1.48, 1]).box(0x8f8878, -0.62, 0.62, 0.98, 1.02, 1.3, 4.3, false); for (const s of sides) p.box(0xe3dfd2, s * 0.86 - 0.22, s * 0.86 + 0.22, 0.95, 1.2, 1.2, 4.4, false);
  p.beam(0xd2d5d5, [0, 1.3, -0.9], [0, up, -0.9], 0.085, 0.06, 5).beam(0xd2d5d5, [0, 2.4, -0.85], [0, 2.34, 3.6], 0.06, 0.06, 3).beam(0xd2d5d5, [-1, 7.9, -0.82], [1, 7.9, -0.82], 0.03, 0.03, 3);
  p.beam(steel, [0, up, -0.9], [0, 1.3, -4.9], 0.016, 0.016, 3).beam(0xe9e7df, [0, 9.6, -2.35], [0, 1.9, -4.68], 0.03, 0.09, 4).beam(steel, [0, up, -0.9], [0, 1, 4.9], 0.014, 0.014, 3); for (const s of sides) p.beam(steel, [0, up - 0.3, -0.9], [s, 7.9, -0.82], 0.014, 0.014, 3).beam(steel, [s, 7.9, -0.82], [s * 1.44, 1, -0.7], 0.014, 0.014, 3);
  for (const s of sides) { const rail: P3[] = [[0, 1.95, -4.9], [s * 0.68, 1.82, -3.8], [s * 1.24, 1.66, -2.1], [s * 1.48, 1.56, 0.2], [s * 1.4, 1.54, 2.6], [s * 1.06, 1.62, 4.75]]; for (let i = 1; i < 6; i++) p.beam(steel, rail[i - 1], rail[i], 0.016, 0.016, 3).beam(steel, [rail[i][0], rail[i][1] - 0.6, rail[i][2]], rail[i], 0.018, 0.018, 3); for (const z of [-1.6, 1.7]) p.beam(z > 0 ? 0xf4f2ea : 0x31527e, [s * 1.62, 0.95, z], [s * 1.58, 0.35, z], 0.12, 0.12, 5); }
  return p.geometry();
}
/** The roof of canvas over the upper wheel of a cruiser. */
const awning = () => new Pile().box(0xffffff, -1.2, 1.2, 4.7, 4.79, -0.95, 1.75).geometry();
/** A cruiser of ten metres: a high bow, a house of windows and a second wheel on its roof. */
function cruiser() {
  const p = new Pile(), white = 0xf3f1ea, glass = 0x222d35, steel = 0xbfc4c6; hull(p, [[-5, 0.06, 0.02, 1.85], [-3.8, 1.1, 0.4, 1.68], [-1.8, 1.72, 1.12, 1.44], [1.4, 1.82, 1.5, 1.2], [4.9, 1.66, 1.44, 1.12]], white, 0x7a2c28, 0xddd8ca);
  const ring = (y: number, w: number, z0: number, z1: number, nose: number): P3[] => [[-w * 0.62, y, z0 - nose], [w * 0.62, y, z0 - nose], [w, y, z0 + 0.6], [w, y, z1], [-w, y, z1], [-w, y, z0 + 0.6]], skirt = (c: number, a: P3[], b: P3[]) => a.forEach((q, i) => { const j = (i + 1) % a.length; p.face(c, q, a[j], b[j], b[i]); });
  const a = ring(1.2, 1.36, -2.6, 1.9, 0.5), b = ring(1.9, 1.34, -2.5, 1.9, 0.3), c = ring(2.72, 1.28, -1.7, 1.95, 0.1), d = ring(2.86, 1.42, -1.9, 3.1, 0.15); skirt(white, a, b); skirt(glass, b, c); skirt(white, c.map(([x, , z]): P3 => [x * 1.04, 2.72, z]), d); p.face(0xe6e3d8, ...d);
  for (const [x, z] of [[-1.3, -0.3], [1.3, -0.3], [-1.3, 0.8], [1.3, 0.8]]) p.block(white, x, 1.9, z, 0.09, 0.84, 0.1);
  // Upstairs: a low screen, two chairs and thin poles for the roof. Behind: rails and a boat on the platform.
  const e = ring(2.86, 1.2, -1.2, 1.6, 0.1), f = ring(3.42, 1.24, -1.3, 1.6, 0.15); skirt(white, e, f); for (const x of [-0.5, 0.5]) p.block(0x35506e, x, 2.9, 0.4, 0.5, 0.72, 0.5); for (const x of sides) for (const z of [-0.7, 1.5]) p.beam(steel, [x * 1.16, 3.3, z], [x * 1.05, 4.72, z], 0.025, 0.025, 3);
  p.beam(steel, [0, 4.79, 1.2], [0, 6.4, 1.3], 0.03, 0.02, 4).block(0xe8e8e2, 0, 5.2, 1.22, 0.75, 0.16, 0.3);
  for (const s of sides) { const rail: P3[] = [[0, 2.65, -5], [s * 1.02, 2.4, -3.75], [s * 1.6, 2.1, -1.7], [s * 1.7, 1.95, 1]]; for (let i = 1; i < 4; i++) p.beam(steel, rail[i - 1], rail[i], 0.02, 0.02, 3).beam(steel, [rail[i][0], rail[i][1] - 0.75, rail[i][2]], rail[i], 0.02, 0.02, 3); for (const z of [-0.8, 2.6]) p.beam(0x31527e, [s * 1.92, 1.15, z], [s * 1.88, 0.45, z], 0.14, 0.14, 5); }
  p.box(0xb8a98c, -1.3, 1.3, 0.3, 0.38, 4.9, 5.5).beam(0xd8dad6, [-1.2, 0.72, 5.3], [1.1, 0.72, 5.3], 0.3, 0.26, 6); return p.geometry();
}
/** The same two from afar, with as few faces as will do: a hull, and a mast with a rolled sail or a house. */
function shape(sails: boolean) {
  const p = new Pile(), white = 0xf1efe8, w = sails ? 1.46 : 1.8, h = sails ? 1.05 : 1.4, o: P2[] = [[0, -5], [w, -0.8], [w * 0.74, 4.9], [-w * 0.74, 4.9], [-w, -0.8]];
  o.forEach(([x, z], i) => { const [a, b] = o[(i + 1) % 5]; p.face(white, [x * 0.8, -0.2, z], [a * 0.8, -0.2, b], [a, h, b], [x, h, z]); }); p.face(sails ? 0xd9d3c3 : 0xddd8ca, ...o.map(([x, z]): P3 => [x, h, z]));
  if (!sails) { p.box(0x222d35, -1.3, 1.3, 1.4, 2.75, -2.3, 1.9, false); return p.geometry(); }
  p.face(0xd2d5d5, [-0.12, 1, -0.9], [0.12, 1, -0.9], [0, 13.4, -0.9]).face(0xd2d5d5, [0, 1, -1.02], [0, 1, -0.78], [0, 13.4, -0.9]).face(0x2f4a72, [0, 2.4, -0.9], [0, 2.9, -0.9], [0, 2.54, 3.4], [0, 2.36, 3.4]);
  for (const s of sides) p.face(0x26323a, [s * 0.8, 1, -2.6], [s * 0.95, 1, 1.1], [s * 0.8, 1.42, 1.1], [s * 0.66, 1.42, -2.5]); return p.face(0xe9e5da, [-0.66, 1.42, -2.5], [0.66, 1.42, -2.5], [0.8, 1.42, 1.1], [-0.8, 1.42, 1.1]).geometry();
}

/** The middle line of the breakwater from its north end, and the lights at both ends. */
const ROCKS: P2[] = [[-65, 247.5], [-352, 975], [-364, 996], [-455, 1067], [-589, 1169], [-639, 1286], [-603.5, 1438]], BEACONS: P2[] = [[-69.9, 258.2], [-603.1, 1426.6]];
/** Points every so many metres along it, with the direction to its left and how far the nearer end is. */
function paced(every: number) {
  const out: [x: number, z: number, nx: number, nz: number, end: number][] = [], legs = ROCKS.slice(1).map((b, i) => Math.hypot(b[0] - ROCKS[i][0], b[1] - ROCKS[i][1])), all = legs.reduce((a, b) => a + b); let gone = 0;
  legs.forEach((l, i) => { const a = ROCKS[i], b = ROCKS[i + 1], n = Math.round(l / every); for (let k = i ? 1 : 0; k <= n; k++) { const s = gone + (l * k) / n; out.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n), (b[1] - a[1]) / l, (a[0] - b[0]) / l, Math.min(s, all - s)]); } gone += l; }); return out;
}
/** How high it is so far from its middle. Both ends slope down into the water. */
const slim = (end: number) => 0.4 + 0.6 * Math.min(1, end / 9);
function rise(off: number, end: number) { const a = Math.abs(off) / slim(end), t = 1 - Math.min(1, end / 9); return (a < 1.8 ? 3.5 : a < 5 ? mix(3.5, 2.2, (a - 1.8) / 3.2) : mix(2.2, -0.9, (a - 5) / 3.8)) - 4.2 * t * t; }
/** A big stone as it comes from the quarry: a crooked block with five flat sides and a top that leans. */
function boulder() {
  const p = new Pile(), at = (k: number, up: number): P3 => { const j = k % 5, a = ((j + (up - 0.5) * 0.3) / 5) * tau + (hash(j, 1) - 0.5) * 0.7, r = (up ? 0.72 : 1.04) * (0.85 + 0.35 * hash(j, 2)); return [Math.cos(a) * r * 1.25, up ? 0.5 + 0.34 * Math.cos(a + 1) * r : -0.6, Math.sin(a) * r * 0.95]; };
  p.face(0xffffff, ...[4, 3, 2, 1, 0].map((k) => at(k, 1))); for (let k = 0; k < 5; k++) p.face([0xdcdcdc, 0xc4c4c4, 0xe8e8e8, 0xb8b8b8, 0xd0d0d0][k], at(k, 0), at(k, 1), at(k + 1, 1), at(k + 1, 0)); return p.geometry();
}
const STONES = [0x7d786f, 0x6d6963, 0x8c867b, 0x605d58, 0x756c5e, 0x80654a, 0x696661, 0x959083], STEPS = paced(1.4), ACROSS = row(13, 16.4);
/** The stones on the breakwater, one by one, but only close to the rider and on the side that faces them. From the nearest spot on to both ends. */
function boulders(o: THREE.Object3D) {
  const { stones, eye } = o.userData as { stones: Many; eye: P2 }, ex = eye[0] + BASIN[0], ez = eye[1] + BASIN[1]; let best = 1e9, mid = 0; STEPS.forEach(([x, z], i) => { const d = Math.hypot(x - ex, z - ez); if (d < best) { best = d; mid = i; } }); stones.n = 0;
  if (best < 190) for (let k = 0; k < STEPS.length && !stones.full; k++) for (const i of k ? [mid - k, mid + k] : [mid]) {
    if (!STEPS[i]) continue; const [x, z, nx, nz, end] = STEPS[i], side = (ex - x) * nx + (ez - z) * nz;
    ACROSS.forEach((off, j) => {
      const h = (n: number) => hash(i, j, n), d = off * slim(end) + (h(1) - 0.5) * 0.9, s = (h(2) - 0.5) * 0.9, X = x + nx * d + nz * s, Z = z + nz * d - nx * s, y = rise(d, end) - 0.12 + (h(3) - 0.5) * 0.4;
      if (stones.full || y < -0.7 || (Math.abs(side) > 13 && off * Math.sign(side) < -1.5) || BEACONS.some(([a, b]) => Math.hypot(X - a, Z - b) < 1.9)) return;
      stones.tint(stones.add(X - BASIN[0], y, Z - BASIN[1], h(4) * tau, (h(5) - 0.5) * 0.9, 0.62 + 0.42 * h(6), (h(7) - 0.5) * 0.9, 0.8 + 0.45 * h(8)), tint.set(pick(STONES, h(9))).lerp(moss, clamp(1.5 - y * 1.25, 0, 0.94)));
    });
  }
  stones.done();
}
const moss = new THREE.Color(0x23271f);

function marina() {
  const p = new Pile(), line = paced(2.6), offs = [-8.8, -6.6, -4.6, -2.4, 0, 2.4, 4.6, 6.6, 8.8], still: P2 = [NaN, NaN]; p.foot = still;
  // The heap below the stones: crooked faces, each as big as one of them. From afar it is the whole breakwater.
  const grid = line.map(([x, z, nx, nz, end], i) => offs.map((off, j): P3 => { const d = off * slim(end) + (hash(i, j, 1) - 0.5) * 1.1, s = (hash(i, j, 2) - 0.5) * 1.5; return [x + nx * d + nz * s, rise(d, end) - 0.25 + (hash(i, j, 3) - 0.5) * 1.3, z + nz * d - nx * s]; }));
  for (let i = 1; i < grid.length; i++) for (let j = 1; j < offs.length; j++) p.heap([grid[i - 1][j - 1], grid[i][j - 1], grid[i][j], grid[i - 1][j]], i, j);
  // The lights at its two ends, each on a slab between the stones of the crest: a red triangle in the north, a green square in the south.
  for (const [[x, z], c, glow, look] of [[BEACONS[0], 0xc8261c, RED, 60], [BEACONS[1], 0x1d8a4c, GREEN, 150]] as [P2, number, number, number][]) {
    p.at(x, z, look, 0.4).box(0x97948a, -1.7, 1.7, 1.6, 3.42, -1.7, 1.7, false).beam(0xe2e4e2, [0, 3.4, 0], [0, 9.2, 0], 0.17, 0.15, 7).block(0x4b545b, 0, 8.9, 0, 1.5, 0.08, 1.5); for (const s of sides) p.beam(0x4b545b, [s * 0.72, 8.95, -0.72], [s * 0.72, 9.9, -0.72], 0.03).beam(0x4b545b, [s * 0.72, 8.95, 0.72], [s * 0.72, 9.9, 0.72], 0.03).beam(0x4b545b, [-0.72, 9.9, s * 0.72], [0.72, 9.9, s * 0.72], 0.03).beam(0x4b545b, [-0.55, 3.4, 0.2 * s], [-0.55, 8.9, 0.2 * s], 0.02);
    for (let y = 3.8; y < 8.8; y += 0.5) p.beam(0x4b545b, [-0.55, y, -0.2], [-0.55, y, 0.2], 0.018, 0.018, 3);
    for (const s of sides) if (glow === RED) p.face(c, [-0.75, 9.05, s * 0.78], [0.75, 9.05, s * 0.78], [0, 10.35, s * 0.78]); else p.box(c, -0.55, 0.55, 9.05, 10.15, s * 0.78 - 0.01, s * 0.78 + 0.01);
    p.glow = glow; p.turned(c, [[0.13, 10], [0.16, 10.15], [0.16, 10.4], [0, 10.5]], 0, 0, 6); p.glow = DARK;
  }
  // Piles with white caps hold the docks. Along the docks stand low posts with a lamp.
  p.at(); for (const d of DOCKS) for (let i = 0; i < d[3]; i++) for (const e of sides) { const tip = e > 0 ? d[4] : d[5]; if (!tip || (i + (e > 0 ? 1 : 0)) % 3) continue; const [x, z] = onRow(d, i * d[2], e * (tip + 0.35)); p.beam(0x7f8587, [x, -0.6, z], [x, 4.6, z], 0.25).beam(0xe9e8e2, [x, 4.6, z], [x, 5.05, z], 0.3, 0.01); }
  for (const at of POSTS) { const [x, z] = at; p.foot = at; p.beam(0xd6d8d4, [x, 0, z], [x, 0.95, z], 0.15); p.glow = LAMP; p.box(0xfff1cf, x - 0.13, x + 0.13, 0.95, 1.13, z - 0.13, z + 0.13, false); p.glow = DARK; }
  // Two yellow cranes at the north end lift small boats into the water.
  for (const [x, z] of [[17.8, 428], [17.8, 441]] as P2[]) {
    const c = 0xd9a02c, dark = 0xb8841f; p.foot = [x + 1.2, z]; p.at(x, z, 281); p.beam(0x8f8d84, [0, -0.5, 0], [0, 0.5, 0], 0.62, 0.62, 8).beam(c, [0, 0.4, 0], [0, 6.4, 0], 0.3, 0.24, 8).beam(dark, [0, 6.2, 0], [0, 6.75, 0], 0.4, 0.4, 8);
    p.box(c, -0.13, 0.13, 6.1, 6.5, -4.6, 1.1).box(dark, -0.24, 0.24, 6.5, 6.58, -4.6, 1.1).box(dark, -0.24, 0.24, 6.04, 6.1, -4.6, 1.1).beam(c, [0, 4.1, -0.2], [0, 6.1, -2.4], 0.09).box(0x3f474c, -0.3, 0.3, 5.5, 6.02, -4.1, -3.5).beam(0x3f474c, [0, 5.5, -3.8], [0, 2.7, -3.8], 0.02, 0.02, 3).block(0xb03a2a, 0, 2.45, -3.8, 0.16, 0.26, 0.16).block(0x4b545b, 0.42, 1.2, 0, 0.24, 0.5, 0.4); p.at();
  }
  // The hut and the pumps of the fuel dock.
  const [hx, hz] = berth(-118, -1106.6), [ux, uz] = berth(-106, -1107.5); p.foot = [hx, hz]; p.at(hx, hz, 202.3).block(0x93a0a8, 0, 0, 0, 3.4, 1.05, 2.3).block(0x34434b, 0, 1.05, 0, 3.3, 1.05, 2.2).block(0x2c62b0, 0, 2.1, 0, 3.9, 0.28, 2.8).block(0xdfe2df, 0, 2.38, 0, 3.2, 0.5, 2.1); for (const x of [-1.66, -0.5, 1.66]) for (const z of [-1.1, 1.1]) p.block(0xe9ebe8, x, 1.05, z, 0.1, 1.05, 0.1);
  p.foot = [ux, uz]; p.at(ux, uz, 202.3); for (const x of [-1.6, 1.6]) p.block(0xe3e6e4, x, 0, 0, 0.7, 1.7, 0.5).block(0x2c62b0, x, 1.7, 0, 0.74, 0.22, 0.54).block(0x20282d, x, 1.05, 0, 0.5, 0.35, 0.53); p.at();
  pier(p);
  const quay = shifted(p, BASIN).painted(), paint = () => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.42 }), sails = BOATS.filter((b) => b.sails).length;
  const fleet = [new Many(yacht(), paint(), 14, true, true), new Many(cruiser(), paint(), 8, true, true), new Many(shape(true), paint(), sails, false, true), new Many(shape(false), paint(), BOATS.length - sails, false, true)];
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }), worn = [new Many(wrap(), cloth, 170, true, true), new Many(awning(), cloth, 80, true, true), new Many(skin(), paint(), 40, false, true)];
  const stones = new Many(boulder(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 }), 460, true, true), glim = halo(POSTS.length + LAMPS.length * 2 + homes.length);
  const o = group(quay, ...[...fleet, ...worn, stones, glim].map((m) => m.mesh)); Object.assign(o.userData, { fleet, worn, stones, glim, high: POSTS.map(() => 0.5), deck: 4, close: [], next: 0, eye: [180, -20] }); sort(o); return o;
}
/** Asphalt on a thick slab, a kerb, a railing of three pale blue bars and tall lamps. All of it lies level with the quay. */
function pier(p: Pile) {
  const on = (i: number, y: number): P3 => [PIER[i % 6][0], y, PIER[i % 6][1]], blue = 0x8fb0c6, kerb = 0xa7a59d; p.foot = FOOT;
  for (const [y, c] of [[0.03, 0x5b5956], [-0.8, 0x55534e]]) p.face(c, on(0, y), on(1, y), on(4, y), on(5, y)).face(c, on(1, y), on(2, y), on(3, y), on(4, y));
  for (let i = 1; i < 6; i++) {
    const [a, , b] = on(i - 1, 0), [c, , d] = on(i, 0), l = Math.hypot(c - a, d - b), n = Math.ceil(l / 3.2), at = (t: number, y: number): P3 => [mix(a, c, t), y, mix(b, d, t)]; p.face(0x8d8b83, on(i - 1, -0.8), on(i, -0.8), on(i, 0.03), on(i - 1, 0.03)).beam(kerb, on(i - 1, 0.2), on(i, 0.2), 0.3);
    for (const y of [0.68, 0.95, 1.22]) p.beam(blue, on(i - 1, y), on(i, y), 0.035, 0.035, 3); for (let k = 0; k < n; k++) p.beam(blue, at(k / n, 0.4), at(k / n, 1.24), 0.045, 0.045, 3);
    for (let k = 0; k < l / 14; k++) { const [x, , z] = at((k + 0.5) / (l / 14), 0); p.beam(0x6f6c65, [x, -6, z], [x, -0.8, z], 0.3); }
  }
  for (const [x, z] of LAMPS) { p.beam(0x5d676d, [x, 0, z], [x, 7.2, z], 0.1, 0.06); const [a, b] = berth(-1.2, 0.4); for (const s of sides) p.block(0x4a5257, x + a * s, 7.14, z + b * s, 0.7, 0.16, 0.7); p.beam(0x5d676d, [x - a, 7.2, z - b], [x + a, 7.2, z + b], 0.05, 0.05, 3); p.glow = LAMP; for (const s of sides) p.block(0xfff1cf, x + a * s, 7.08, z + b * s, 0.5, 0.05, 0.5); p.glow = DARK; }
}
/** One can ride along the pier, and its railing holds. */
function openPier(o: THREE.Object3D, world: World) {
  const mine: World['bystanders'][number] = { x: 0, z: 0, bodies: [] }, here = (x: number, z: number): P2 => [x - o.position.x + BASIN[0], z - o.position.z + BASIN[1]]; world.bystanders.push(mine);
  world.walkways.push((x, z, _ground, height) => { const deck = o.position.y + (o.userData.deck as number); return deck < height + 1.3 && onPier(...here(x, z)) ? deck : undefined; });
  mine.show = (_dt, _walkers, me) => {
    const [x, z] = here(me.x, me.z); mine.bodies.length = 0; mine.x = me.x; mine.z = me.z;
    for (let i = 1; i < 6; i++) { const [a, b] = PIER[i - 1], c = PIER[i][0] - a, d = PIER[i][1] - b, t = clamp(((x - a) * c + (z - b) * d) / (c * c + d * d), 0, 1), u = a + c * t, v = b + d * t; if (Math.hypot(u - x, v - z) < 4) mine.bodies.push(u - x + me.x, v - z + me.z, 0.3); }
  };
}
/** What a boat wears in colours of its own: its canvas, and the paint of its sides. */
function dress(o: THREE.Object3D, b: Boat, y = 0, pitch = 0, bank = 0) {
  const [wraps, roofs, skins] = o.userData.worn as Many[], on = (m: Many, c: number) => { if (!m.full) m.tint(m.add(b.x, y, b.z, b.yaw, pitch, b.size, bank, b.sails ? b.tall : 1), tint.set(c)); };
  on(b.sails ? wraps : roofs, b.canvas); if (b.side) on(skins, b.side);
}
/** The boats close by are drawn in full, those around them as shapes with their colours, the others only as shapes. */
function sort(o: THREE.Object3D) {
  const { fleet, worn, eye, glim, high, deck } = o.userData as { fleet: Many[]; worn: Many[]; eye: P2; glim: Many; high: number[]; deck: number }, away = (b: Boat) => Math.hypot(b.x - eye[0], b.z - eye[1]), all = BOATS.map((b) => [b, away(b)] as const).sort((a, b) => a[1] - b[1]), close: Boat[] = [], left = [fleet[0].max, fleet[1].max];
  for (const m of [...worn, fleet[2], fleet[3]]) m.n = 0;
  for (const [b, d] of all) if (d < 130 && left[b.sails ? 0 : 1]-- > 0) { close.push(b); dress(o, b); }
  const fine = new Set(close); for (const [b, d] of all) if (!fine.has(b) && d < 800) { const far = fleet[b.sails ? 2 : 3], near = d < 130; far.tint(far.add(b.x, 0, b.z, b.yaw, 0, b.size, 0, b.sails ? b.tall : 1), tint.set(near || !b.side ? b.tint : b.side)); if (near) dress(o, b); }
  for (const m of [...worn, fleet[2], fleet[3]]) m.done(); o.userData.close = close; boulders(o); glim.n = 0;
  const at = (x: number, y: number, z: number, s: number, c: number) => { glim.tint(glim.add(x, y, z, Math.atan2(eye[0] - x, z - eye[1]), 0, s), tint.set(c)); };
  POSTS.forEach(([x, z], i) => at(x - BASIN[0], high[i] + 1.05, z - BASIN[1], 4.2, 0x453620)); for (const [x, z] of LAMPS) { at(x - BASIN[0], deck + 7, z - BASIN[1], 6, 0x5c4a2c); glim.tint(glim.add(x - BASIN[0], deck + 0.05, z - BASIN[1], 0, pi / 2, 17), tint.set(0x5e4c30)); } for (const b of homes) at(b.x, (b.sails ? 1.35 : 2.3) * b.size, b.z, 2.4, 0x5c3d18); glim.done();
}
/** They roll a little, each in its own time, and what they wear with them: those come first in every list. */
function rock(o: THREE.Object3D, time: number) {
  const { fleet, worn, close } = o.userData as { fleet: Many[]; worn: Many[]; close: Boat[] }, all = worn.map((m) => m.n); fleet[0].n = fleet[1].n = 0; for (const m of worn) m.n = 0;
  for (const b of close) { const m = fleet[b.sails ? 0 : 1], s = b.seed, y = 0.035 * Math.sin(time * 1.3 + s), pitch = 0.006 * Math.sin(time * 0.9 + s * 2), bank = 0.016 * Math.sin(time * 1.15 + s * 3) + 0.007 * Math.sin(time * 2.3 + s); m.tint(m.add(b.x, y, b.z, b.yaw, pitch, b.size, bank, b.sails ? b.tall : 1), tint.set(b.tint)); dress(o, b, y, pitch, bank); }
  worn.forEach((m, i) => { m.n = all[i]; m.done(); }); fleet[0].done(); fleet[1].done();
}

// ---- The marina's office: two long roofs that fall towards each other, the high one open to the boats. The front looks west-northwest, +x is north.
const OFFICE: P2 = [-69.8, 1047.7], WEST = 281.8, LONG = 33.5;
/** From the map into the frame of the office. */
const officed = ([x, z]: P2): P2 => { const c = Math.cos(WEST * rad), s = Math.sin(WEST * rad), a = x - OFFICE[0], b = z - OFFICE[1]; return [a * c + b * s, b * c - a * s]; };
const EASTERN: P2[] = ([[-55.3, 1016.4], [-54.9, 1014.3], [-40.4, 1020], [-58.5, 1065.4], [-62.5, 1064.6]] as P2[]).map(officed);
function office() {
  const w = new Pile(), p = new Pile(), cedar = 0x8c4a24, board = 0x733a1c, honey = 0xa9713c, post = 0xd9cda8, zinc = 0x98a2a6, low = 3.9, valley = 7.6, high = (z: number) => low + (valley - z) * 0.172, east = (z: number) => low + (z - valley) * 0.1, F = -8.9;
  const roof = (ring: P3[], thick: number) => { p.face(zinc, ...ring); w.face(honey, ...ring.map(([x, y, z]): P3 => [x, y - thick, z])); ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; p.face(0x7c868b, a, b, [b[0], b[1] - thick, b[2]], [a[0], a[1] - thick, a[2]]); }); };
  roof([[-LONG - 1.6, high(-12.6), -12.6], [LONG + 1.6, high(-12.6), -12.6], [LONG + 1.6, low, valley], [-LONG - 1.6, low, valley]], 0.34);
  // Boards on the underside, and a pair of slim posts under each beam.
  for (const x of row(17, LONG * 2 - 0.8)) {
    const q = (dx: number, z: number, down: number): P3 => [x + dx, high(z) - 0.34 - down, z]; for (const s of sides) w.face(0xc79a62, q(s * 0.09, -12.2, 0), q(s * 0.09, F, 0), q(s * 0.09, F, 0.42), q(s * 0.09, -12.2, 0.3)); w.face(0xb98a55, q(-0.09, -12.2, 0.3), q(0.09, -12.2, 0.3), q(0.09, F, 0.42), q(-0.09, F, 0.42)).face(0xd3a972, q(-0.09, -12.2, 0), q(0.09, -12.2, 0), q(0.09, -12.2, 0.3), q(-0.09, -12.2, 0.3));
    for (const s of sides) p.block(post, x + s * 0.17, 0, -11, 0.12, high(-11) - 0.5, 0.2); for (const y of [2.5, 4.4]) p.block(0x8d9294, x, y, -11, 0.34, 0.08, 0.12);
  }
  for (const z of row(13, 14)) w.beam(0xa87443, [-LONG - 1.5, high(-5 + z) - 0.36, -5 + z], [LONG + 1.5, high(-5 + z) - 0.36, -5 + z], 0.03);
  // The long front: glass in bays, cedar in the middle, and more glass under the roof.
  const bays = 16, step = (LONG * 2) / bays; p.box(0x8b8a84, -LONG - 0.1, LONG + 0.1, -2.2, 0.35, F - 0.08, 9, false);
  for (let i = 0; i < bays; i++) {
    const a = -LONG + i * step, b = a + step, solid = i === 8 || i === 9 || i === 5, top = high(F) - 0.34;
    if (solid) { for (let y = 0.35; y < top - 0.1; y += 0.3) w.box(Math.round(y / 0.3) % 2 ? cedar : board, a, b, y, Math.min(top, y + 0.285), F - 0.05, F, false); }
    else { p.glow = room(i + 40); p.face(0x35434a, [a, 0.35, F], [b, 0.35, F], [b, top, F], [a, top, F]); p.glow = DARK; for (const y of [0.4, 2.45, 3.3, 4.9]) p.block(post, (a + b) / 2, y, F, step, 0.1, 0.12); for (const t of [0.33, 0.67]) p.block(0x6f7a7e, mix(a, b, t), 0.35, F, 0.06, top - 0.4, 0.09); w.box(cedar, a, b, 2.55, 3.3, F - 0.04, F, false); }
    p.block(post, a, 0.35, F, 0.14, top - 0.35, 0.16);
  }
  p.block(post, LONG, 0.35, F, 0.14, high(F) - 0.7, 0.16);
  // The sign hangs from the beam in front of the posts.
  p.box(0x6b3d22, 0.02, 8.26, 5.3, 6.02, -11.2, -11.12).words([8.2, 5.33, -11.21], [0.08, 5.33, -11.21], 0.66, WORDS.marina); for (const x of [0.17, 4.14, 8.1]) p.beam(0x59646a, [x, 6, -11.16], [x, high(-11.16) - 0.4, -11.16], 0.025);
  // The two ends: boards that follow the roof above a band of windows. The south wall and the low eastern block close the rest.
  for (const e of sides) {
    const X = e * LONG, o = X + e * 0.05, back = e > 0 ? 9 : 10.6; w.face(cedar, [X, 2.75, F], [X, 2.75, valley], [X, low - 0.3, valley], [X, high(F) - 0.34, F]); for (let y = 3; y < high(F) - 0.4; y += 0.26) w.beam(board, [o, y, F], [o, y, Math.min(valley, valley - (y + 0.34 - low) / 0.172)], 0.022);
    p.glow = ROOM; p.face(0x35434a, [X, 0.35, F], [X, 0.35, valley], [X, 2.75, valley], [X, 2.75, F]); p.glow = DARK; for (const z of row(8, valley - F)) p.block(0x59646a, o, 0.35, (valley + F) / 2 + z, 0.09, 2.4, 0.1); p.block(0x59646a, o, 2.7, (valley + F) / 2, 0.1, 0.12, valley - F); p.face(0x8b8a84, [o + e * 0.04, -1, F], [o + e * 0.04, -1, valley], [o + e * 0.04, e > 0 ? 0.35 : 0.82, valley], [o + e * 0.04, 0.35, F]); w.box(board, Math.min(X, X - e * 0.2), Math.max(X, X - e * 0.2), 0, low - 0.3, valley, back, false);
  }
  const ring: P2[] = [[-LONG, valley], [-LONG, 10.6], [EASTERN[4][0], EASTERN[4][1]], EASTERN[3], EASTERN[2], EASTERN[1], [LONG, valley]], wide = ring.map(([x, z]): P2 => [x + (x > 30 ? 1 : x < -30 ? -1 : 0), z + (z > 12 ? 1.4 : z > valley + 1 ? 0.9 : 0)]);
  // The outline has one inward corner. Cut from there, its triangles do not lie on each other.
  roof([...wide.slice(2), ...wide.slice(0, 2)].map(([x, z]): P3 => [x, east(z), z]), 0.3);
  // The ground climbs towards the street: the windows there lie above it. The end that looks north is all glass, with a door.
  ring.slice(1).forEach((b, i) => {
    const a = ring[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2.4)), at = (t: number): P2 => [mix(a[0], b[0], t), mix(a[1], b[1], t)], y = (t: number) => east(at(t)[1]) - 0.3, q = (t: number, h: number): P3 => [at(t)[0], h, at(t)[1]];
    const glass = i > 3, sill = [1.05, 1.35, 1.6, 1.78, 0.85, 0.85][i], top = glass ? 3 : sill + 1.5; w.face(cedar, q(0, top), q(1, top), q(1, y(1)), q(0, y(0))); p.face(0x8b8a84, q(0, -2), q(1, -2), q(1, sill), q(0, sill)); for (let h = top + 0.25; h < 5; h += 0.26) if (h < Math.min(y(0), y(1))) w.beam(board, q(0, h), q(1, h), 0.022);
    for (let k = 0; k < n; k++) { const door = i === 4 && k === n - 1, lo = door ? 0.15 : sill, g = (t: number, h: number): P3 => { const [x, , z] = q(t, 0); return [door ? x + 0.03 : x, h, z]; }; p.glow = !glass && k % 4 === 3 ? DARK : glass ? ROOM : room(i * 9 + k + 70); (p.glow ? p : w).face(p.glow ? 0x35434a : board, g(k / n, lo), g((k + 1) / n, lo), g((k + 1) / n, top), g(k / n, top)); p.glow = DARK; p.beam(0x59646a, q(k / n, lo), q(k / n, top), 0.05);
      // Two leaves of glass, their handles, and a light above them.
      if (door) { const f = (t: number) => (k + t) / n; for (const t of [0.1, 0.5, 0.9]) p.beam(0xeceeee, q(f(t), 0.15), q(f(t), 2.4), t === 0.5 ? 0.12 : 0.09); for (const h of [0.22, 1.02, 2.4]) p.beam(0xeceeee, q(f(0.1), h), q(f(0.9), h), h > 2 ? 0.1 : 0.08); for (const t of [0.44, 0.56]) { const [x, , z] = q(f(t), 0); p.beam(0x23292d, [x + 0.14, 0.9, z], [x + 0.14, 1.5, z], 0.03); } const [x, , z] = q(f(0.5), 0); p.glow = LAMP; p.block(0xffe6b4, x + 0.6, 2.56, z, 0.3, 0.06, 0.3); p.glow = DARK; p.block(zinc, x + 0.6, 2.62, z, 1.3, 0.1, 2.7).block(0xa3a19a, x + 0.6, 0.02, z, 1.4, 0.13, 2.6); } }
    p.beam(0x59646a, q(0, top), q(1, top), 0.06);
  });
  for (const [x, z] of [[14, 13], [18, 13.5], [-6, 10.5]]) p.block(0xb9bfc0, x, east(z) - 0.1, z, 1.8, 1.1, 1.4);
  // An old lantern from a harbour light, painted white, stands on the lawn at the corner.
  const [lx, lz] = officed([-45.5, 1010]), g = 1.15; p.turned(0xeeece4, [[0.82, 0], [0.82, 0.2], [0.62, 0.25], [0.6, g], [0.78, g + 0.05], [0.78, g + 0.16], [0.5, g + 0.18]], lx, lz, 10); p.glow = LAMP; p.turned(0xf6e9c4, [[0.42, g + 0.18], [0.42, g + 0.95]], lx, lz, 10); p.glow = DARK; p.turned(0xeeece4, [[0.62, g + 0.93], [0.56, g + 1.05], [0.2, g + 1.45], [0.16, g + 1.62], [0, g + 1.75]], lx, lz, 10); for (let k = 0; k < 5; k++) p.beam(0xeeece4, [lx + Math.cos(k * 1.256) * 0.45, g + 0.18, lz + Math.sin(k * 1.256) * 0.45], [lx + Math.cos(k * 1.256) * 0.45, g + 0.95, lz + Math.sin(k * 1.256) * 0.45], 0.03);
  for (const [x, z] of [[37.5, -7], [38.4, -3.4], [39.3, 0.2], [40.2, 3.8]]) p.beam(0x2358b8, [x, -0.6, z], [x, 1.05, z], 0.11, 0.11, 8).beam(0x2358b8, [x, 1.1, z], [x, 1.2, z], 0.12, 0.05, 8);
  p.glow = LAMP; for (const x of row(9, LONG * 2 - 6)) p.block(0xffe6b4, x, high(-10) - 0.56, -10, 0.24, 0.1, 0.24); p.glow = DARK;
  return group(w.of('wood'), p.painted());
}

/** The middle of a few readings of the ground around a model, at points of its own frame. */
function ground(o: THREE.Object3D, land: Land, look: number, points: P2[], up = 0) {
  const c = Math.cos(look * rad), s = Math.sin(look * rad), y = points.map(([u, v]) => land(o.position.x + u * c - v * s, o.position.z + u * s + v * c)).filter((v): v is number => v !== null); if (y.length) o.position.y = y.reduce((a, b) => a + b) / y.length + up;
}
const evening = (o: THREE.Object3D, night: number, power: number) => { shine(o, night, 1.9); flood(o, night, 0xffe0b8, power, 5); };

export const goldenGardens: Landmark[] = [
  { name: 'Golden Gardens Bathhouse', ...spot(BATH), look: FACE, clear: 9, build: bathhouse, move: (o, _t, night) => evening(o, night, 0.1), visit(o, _t, _night, x, z) { for (const m of o.children) m.visible = Math.hypot(x, z) < 640; return false; },
    body: [rect(HALF * 2 + 0.3, DEEP * 2 + 0.3), rect(5.7, 7.4, -HALF - 2.8, 0), rect(23, 0.5, 2.1, -DEEP - 4.35)], fit: (o, land) => ground(o, land, FACE, [[-20, -8], [0, -8], [20, -8], [-28, 0], [22, 0], [-20, 8], [0, 8], [20, 8]], 0.06) },
  { name: 'Golden Gardens Beach', ...spot(SAND), look: 0, build: beach,
    fit(o, land) { for (const m of o.children.slice(0, 2)) settle(o, land, SAND, m as THREE.Mesh); o.userData.floor = FIRES.map(([x, z], i) => { const on = (a: number, b: number) => land(o.position.x + x - SAND[0] + a, o.position.z + z - SAND[1] + b), all = [on(0, 0), on(-4, 0), on(4, 0), on(0, -4), on(0, 4)]; if (all.includes(null)) return o.userData.floor[i]; const [y, w, e, n, s] = all as number[]; return [y - o.position.y, (e - w) / 8, (s - n) / 8]; }); },
    move: burn, visit(o, _t, night, x, z, world) { o.userData.eye = [x, z]; o.children[0].visible = o.children[1].visible = Math.hypot(x, z) < 520; o.userData.night = night; if (o.userData.world !== world) { o.userData.world = world; folk(o, world); } return false; } },
  { name: 'Shilshole Bay Marina', ...spot(BASIN), look: 0, build: marina,
    fit(o, land) { const on = dock(land); settle(o, on, BASIN, o.children[0] as THREE.Mesh); o.userData.high = POSTS.map(([x, z]) => on(o.position.x + x - BASIN[0], o.position.z + z - BASIN[1])); o.userData.deck = on(o.position.x + FOOT[0] - BASIN[0], o.position.z + FOOT[1] - BASIN[1]) + 0.03 - o.position.y; sort(o); },
    move(o, time, night) { shine(o, night, 2.4); rock(o, time); const { mesh } = o.userData.glim as Many; mesh.visible = night > 0.05; (mesh.material as THREE.MeshBasicMaterial).color.setScalar(night); },
    visit(o, time, _night, x, z, world) { const e = o.userData.eye as P2; if (o.userData.world !== world) { o.userData.world = world; openPier(o, world); } if (time > o.userData.next || Math.hypot(e[0] - x, e[1] - z) > 60) { o.userData.next = time + 1.4; if (Math.hypot(e[0] - x, e[1] - z) > 5) { o.userData.eye = [x, z]; sort(o); } } return false; } },
  { name: 'Shilshole Bay Marina Office', ...spot(OFFICE), look: WEST, clear: 16, build: office, move: (o, _t, night) => evening(o, night, 0.15), visit(o, _t, _night, x, z) { for (const m of o.children) m.visible = Math.hypot(x, z) < 605; return false; },
    body: [[[-LONG, -8.9], [LONG, -8.9], [LONG, 7.6], EASTERN[1], EASTERN[2], EASTERN[3], EASTERN[4], [-LONG, 10.6]]], fit: (o, land) => ground(o, land, WEST, [[-30, -11], [-10, -11], [10, -11], [30, -11], [35, 4]], 0.05) },
];
