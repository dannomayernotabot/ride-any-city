import * as THREE from 'three';
import { Many } from '../../scene/many';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import { hash } from '../../shared/geo';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { flood, group, type Made, made, ngon, type P2, type P3, rect, shine } from '../kit';
import { fell } from '../fell';

// Mercer Island: the boiler house and the old school of Luther Burbank Park, the white stacks and courts on the lid over Interstate 90,
// the light rail station in the trench of the freeway, the Roanoke Inn, 78th Avenue in the town center, and Mercerdale Park.
// Outlines are those of OpenStreetMap, in metres east and south of one point; looks after pictures by Joe Mabel, SounderBruce, Steven Pavlov,
// Robert Ashworth and Spicypepper999 on Wikimedia Commons; the park was checked against the free aerial picture of the USGS (NAIP).
const LAT = 47.5905, LON = -122.2345, EAST = 1 / 75081, SOUTH = -1 / 111320;
const pi = Math.PI, tau = pi * 2, rad = pi / 180, sides = [-1, 1];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const row = (n: number, from: number, to: number) => Array.from({ length: n }, (_, i) => mix(from, to, n === 1 ? 0.5 : i / (n - 1)));
const turned = ([x, z]: P2, look: number): P2 => [x * Math.cos(look * rad) - z * Math.sin(look * rad), x * Math.sin(look * rad) + z * Math.cos(look * rad)];

/** The middle of each model on the map, and the bearing its -z looks to. */
interface Site { mid: P2; look: number }
const LAKE: Site = { mid: [746.4, -47.1], look: 82.4 }, LID: Site = { mid: [-785, -176], look: 258.9 }, TRAIN: Site = { mid: [95.5, 256.7], look: 207.5 }, INN: Site = { mid: [-666.5, -388.7], look: 90 }, TOWN: Site = { mid: [90, 850], look: 0 }, LAWN: Site = { mid: [-30, 1050], look: 0 };
const spot = ({ mid, look }: Site) => ({ lat: LAT + mid[1] * SOUTH, lon: LON + mid[0] * EAST, look });
/** A place on the map in the numbers of a model. */
const local = ({ mid, look }: Site, x: number, z: number) => turned([x - mid[0], z - mid[1]], -look);

type RGB = [number, number, number];
const tones = new Map<number, RGB>(), ink = new THREE.Color();
const tone = (c: number) => { let t = tones.get(c); if (!t) { ink.set(c); tones.set(c, (t = [ink.r, ink.g, ink.b])); } return t; };
/** The same colour, a little lighter or darker. */
const shade = (c: number, k: number) => [16, 8, 0].reduce((a, s) => a | (Math.min(255, Math.round(((c >> s) & 255) * k)) << s), 0);
let seed = 1;
/** The same dice in every build. */
const dice = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const one = <T>(a: readonly T[]) => a[Math.floor(dice() * a.length)];

/** What shines at night: nothing, a room behind glass, a lamp, a room with little light, glass with nobody behind it, the neon of the inn. */
const DARK = 0, ROOM = 1, LAMP = 2, DIM = 3, NIGHT = 4, NEON = 5, W = 1024, H = 512;
/** Parts of the picture: left, top, width, height. */
const PLAIN = [400, 4, 360, 120], STATION = [0, 132, 480, 250], CHAIN = [496, 132, 128, 128], HOLES = [632, 132, 128, 128], ROANOKE = [768, 0, 150, 64], TAVERN = [768, 72, 256, 62], BURBANK = [768, 160, 256, 104], DAVIS = [768, 272, 256, 104], FLAG = [496, 270, 133, 70], NUMBER = [640, 270, 64, 32], NAME = [496, 350, 200, 34], LEAVES = [[4, 392, 112, 112], [128, 392, 112, 112]], THICK = [252, 392, 112, 112];
/** Behind the glass of the station and of the shops, the board of Mercerdale Park, the names of the shops, and the numbers of the boats. */
const HALL = [376, 392, 188, 116], SHELF = [572, 392, 94, 116], STORE = [670, 392, 94, 116], DALE = [772, 392, 252, 104], SHOPS = ['Island Books', 'L\u2019Experience Paris', 'Island Cats Veterinary', 'Terra Bella', 'Mercer Island Florist', 'Corry\u2019s Dry Cleaners'], shopSign = (i: number) => [4 + (i % 2) * 196, 38 + Math.floor(i / 2) * 30, 190, 26], DIGIT = (i: number) => [200 + i * 24, 4, 24, 28];
const lit = () => one([ROOM, ROOM, DIM, NIGHT, NIGHT]);

/** Where the next faces go: a frame that is moved and turned, and the spot of ground that carries them. */
class Frame {
  x = 0; y = 0; z = 0; u = 1; v = 0; /** Nothing gets a ground of its own. */ held = false; /** null: each corner stands on its own ground. */ foot: P2 | ((x: number, z: number) => P2) | null = null;
  to(x: number, z: number): P2 { return [this.x + x * this.u - z * this.v, this.z + x * this.v + z * this.u]; }
  /** Builds something in a frame within this one, its -z turned to `look`. stands: on the ground of its own middle. */
  on(x: number, z: number, look: number, y: number, make: () => void, stands = false) {
    const { x: a, y: b, z: c, u, v, foot } = this, [p, q] = this.to(x, z), k = Math.cos(look * rad), s = Math.sin(look * rad);
    if (stands && !this.held) this.foot = [p, q]; this.x = p; this.z = q; this.y = b + y; this.u = u * k - v * s; this.v = v * k + u * s; make(); Object.assign(this, { x: a, y: b, z: c, u, v, foot });
  }
}
/** The way a face looks. */
function across(a: P3, b: P3, c: P3): P3 { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }

/** Collects faces of one material. */
class Pile {
  p: number[] = []; n: number[] = []; c: number[] = []; uv: number[] = []; feet: number[] = []; /** What the next faces do at night. */ glow = DARK;
  constructor(private f: Frame) {}
  private put(q: P3, t: RGB, [s, r]: P2, m: P3) {
    const { f } = this, x = f.x + q[0] * f.u - q[2] * f.v, z = f.z + q[0] * f.v + q[2] * f.u, k = typeof f.foot === 'function' ? f.foot(x, z) : f.foot;
    this.p.push(x, f.y + q[1], z); this.n.push(m[0] * f.u - m[2] * f.v, m[1], m[0] * f.v + m[2] * f.u); this.c.push(t[0], t[1], t[2]); this.uv.push(s, r); this.feet.push(k ? k[0] : x, k ? k[1] : z);
  }
  /** Where a face lies in the picture: what shines on its swatch, the rest somewhere on the weathered patch, upright if it stands. */
  private weather(q: P3[], m: P3): P2[] {
    if (this.glow) { const s: P2 = [(this.glow * 32 + 16) / W, 1 - 16 / H]; return q.map(() => s); }
    const l = Math.hypot(m[0], m[2]), up = l > 0.3, tx = up ? m[2] / l : 1, tz = up ? -m[0] / l : 0, [X, Y, w, h] = PLAIN, out: P2[] = []; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const o of q) { const a = (o[0] * tx + o[2] * tz) * 36, b = (up ? o[1] / l : o[2]) * 36; out.push([a, b]); if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b; }
    const da = a1 - a0, db = b1 - b0, ka = Math.min(1, w / (da || 1)), kb = Math.min(1, h / (db || 1)), i = X + dice() * Math.max(0, w - da), j = Y + h - dice() * Math.max(0, h - db); for (const s of out) { s[0] = (i + (s[0] - a0) * ka) / W; s[1] = 1 - (j - (s[1] - b0) * kb) / H; } return out;
  }
  face(c: number, ...q: P3[]) { const t = tone(c), m = across(q[0], q[1], q[2]), s = this.weather(q, m); for (let i = 2; i < q.length; i++) { this.put(q[0], t, s[0], m); this.put(q[i - 1], t, s[i - 1], m); this.put(q[i], t, s[i], m); } return this; }
  /** Four corners, each with the way it looks out. */
  soft(c: number, q: P3[], m: P3[], s?: P2[]) {
    const t = tone(c), f = across(q[0], q[1], q[2]), out = f[0] * m[0][0] + f[1] * m[0][1] + f[2] * m[0][2] > 0, e: P2 = [(this.glow * 32 + 16) / W, 1 - 16 / H];
    for (const i of out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) this.put(q[i], t, s ? s[i] : e, m[i]); return this;
  }
  /** A piece of the picture. a, b: its lower corners as one reads it; up: its height. */
  words(a: P3, b: P3, up: number, [x, y, w, h]: readonly number[], c = 0xffffff) {
    const t = tone(c), q: [P3, P2][] = [[a, [x, y + h]], [b, [x + w, y + h]], [[b[0], b[1] + up, b[2]], [x + w, y]], [[a[0], a[1] + up, a[2]], [x, y]]];
    const m = across(q[0][0], q[1][0], q[2][0]); for (const i of [0, 1, 2, 0, 2, 3]) this.put(q[i][0], t, [q[i][1][0] / W, 1 - q[i][1][1] / H], m); return this;
  }
  box(c: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, bottom = true) {
    const a: P3 = [x0, y0, z0], b: P3 = [x1, y0, z0], d: P3 = [x1, y0, z1], e: P3 = [x0, y0, z1], f: P3 = [x0, y1, z0], g: P3 = [x1, y1, z0], h: P3 = [x1, y1, z1], i: P3 = [x0, y1, z1];
    this.face(c, a, f, g, b).face(c, b, g, h, d).face(c, d, h, i, e).face(c, e, i, f, a).face(c, f, i, h, g); return bottom ? this.face(c, a, b, d, e) : this;
  }
  /** Stands on y, with its middle at x, z. */
  block(c: number, x: number, y: number, z: number, w: number, h: number, d: number) { return this.box(c, x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, y > 0.02); }
  /** A thin bar on a wall: its front at z0 and the two long sides back to z1. */
  strip(c: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.face(c, [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]);
    return y1 - y0 > x1 - x0 ? this.face(c, [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]).face(c, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]) : this.face(c, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]).face(c, [x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]);
  }
  /** A bar between two points without ends. */
  beam(c: number, a: P3, b: P3, r: number, s = r, n = 4) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, flat = Math.hypot(dx, dz) || 1e-9, steep = flat < 1e-4 * l;
    const u: P3 = steep ? [1, 0, 0] : [-dz / flat, 0, dx / flat], v: P3 = steep ? [0, 0, 1] : [(-dx * dy) / flat / l, flat / l, (-dz * dy) / flat / l];
    const on = (p: P3, k: number, q: number): P3 => { const m = Math.cos(((k + 0.5) / n) * tau) * q, w = Math.sin(((k + 0.5) / n) * tau) * q; return [p[0] + u[0] * m + v[0] * w, p[1] + u[1] * m + v[1] * w, p[2] + u[2] * m + v[2] * w]; }, o: P3 = [0, 0, 0];
    for (let k = 0; k < n; k++) { const q = [on(a, k, r), on(a, k + 1, r), on(b, k + 1, s), on(b, k, s)]; if (n > 4) this.soft(c, q, [on(o, k, 1), on(o, k + 1, 1), on(o, k + 1, 1), on(o, k, 1)]); else this.face(c, ...q); } return this;
  }
  /** Through several points. */
  bent(c: number, q: P3[], r: number, n = 4) { for (let i = 1; i < q.length; i++) this.beam(c, q[i - 1], q[i], r, r, n); return this; }
  /** What a lathe makes: pairs of radius and height. flat: with edges; worn: with the weathered patch wrapped around it. */
  turned(c: number, line: P2[], x = 0, z = 0, n = 8, how: 'round' | 'flat' | 'worn' | 'leafy' = 'round') {
    const o = how === 'flat' ? 0.5 : 0, on = ([r, y]: P2, k: number): P3 => [x + Math.cos(((k + o) / n) * tau) * r, y, z + Math.sin(((k + o) / n) * tau) * r], [X, Y, w, h] = how === 'leafy' ? THICK : PLAIN, y0 = line[0][1], y1 = line[line.length - 1][1];
    for (let i = 1; i < line.length; i++) for (let k = 0; k < n; k++) {
      const [p, q] = [line[i - 1], line[i]], a = on(p, k), b = on(p, k + 1), d = on(q, k + 1), e = on(q, k);
      if (q[0] < 1e-3) this.face(c, a, b, d); else if (p[0] < 1e-3) this.face(c, a, d, e); else if (how === 'flat') this.face(c, a, b, d, e);
      else { const up = p[0] - q[0], g = q[1] - p[1], l = Math.hypot(up, g) || 1, m = (j: number): P3 => [(Math.cos((j / n) * tau) * g) / l, up / l, (Math.sin((j / n) * tau) * g) / l], s = (j: number, y: number): P2 => (how === 'leafy' ? [(X + 1 + (j % 2) * (w - 2)) / W, 1 - (Y + 1 + (y === p[1] ? h - 2 : 0)) / H] : [(X + (j / n) * w) / W, 1 - (Y + h - ((y - y0) / (y1 - y0)) * h) / H]); this.soft(c, [a, b, d, e], [m(k), m(k + 1), m(k + 1), m(k)], how === 'worn' || how === 'leafy' ? [s(k, p[1]), s(k + 1, p[1]), s(k + 1, q[1]), s(k, q[1])] : undefined); }
    }
    return this;
  }
  /** An upright or level carpet of leaves: a corner, and its two sides. */
  carpet(c: number, o: P3, a: P3, b: P3) {
    const n = Math.max(1, Math.round(Math.hypot(...a) / 1.15)), m = Math.max(1, Math.round(Math.hypot(...b) / 1.15)), at = (s: number, t: number): P3 => [o[0] + a[0] * s + b[0] * t, o[1] + a[1] * s + b[1] * t, o[2] + a[2] * s + b[2] * t], [x, y, w, h] = THICK, k = tone(c), q = across(o, at(1, 0), at(1, 1));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const e = dice() > 0.5, g = dice() > 0.5; for (const [s, u] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) this.put(at((i + s) / n, (j + u) / m), k, [(x + 1 + (e ? s : 1 - s) * (w - 2)) / W, 1 - (y + 1 + (g ? u : 1 - u) * (h - 2)) / H], q); } return this;
  }
  /** Bunches of leaves on a surface. at: a place on it and the way it looks out there. */
  leaves(n: number, size: number, colours: readonly number[], at: () => [P3, P3]) {
    for (let i = 0; i < n; i++) {
      const [o, m] = at(), t = across([0, 0, 0], [m[0] + (dice() - 0.5) * 0.8, m[1] + (dice() - 0.5) * 0.8, m[2] + (dice() - 0.5) * 0.8], [dice() - 0.5, dice() - 0.5, dice() - 0.5]), b = across([0, 0, 0], m, t), s = size * (0.75 + dice() * 0.5), [x, y, w, h] = one(LEAVES);
      const on = (j: number, k: number): P3 => [o[0] + (t[0] * j + b[0] * k) * s, o[1] + (t[1] * j + b[1] * k) * s, o[2] + (t[2] * j + b[2] * k) * s], c = (j: number, k: number): P2 => [(x + 3 + j * (w - 6)) / W, 1 - (y + 3 + k * (h - 6)) / H];
      this.soft(one(colours), [on(-1, -1), on(1, -1), on(1, 1), on(-1, 1)], [m, m, m, m], [c(0, 0), c(1, 0), c(1, 1), c(0, 1)]);
    }
    return this;
  }
  geometry(pictured = false) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (pictured) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); return g;
  }
  private keep(m: THREE.Mesh) { m.geometry.userData.feet = this.feet; m.geometry.userData.base = this.p.filter((_, i) => i % 3 === 1); return m; }
  of(what: Made) { return this.keep(made([this.geometry()], what)); }
  painted(m: THREE.Material) { const o = new THREE.Mesh(this.geometry(true), m); o.castShadow = o.receiveShadow = o.userData.lamp = true; return this.keep(o); }
}

let sheets: THREE.CanvasTexture[] | undefined;
/** Pictures for all painted parts: their colour with words, fences and wear, what shines of them, and that only glass is smooth. */
function pictures() {
  if (sheets) return sheets;
  const make = (glow: boolean) => {
    const k = document.createElement('canvas'), g = k.getContext('2d')!; k.width = W; k.height = H; g.fillStyle = glow ? '#000' : '#fff'; g.fillRect(0, 0, W, H); if (!glow) g.clearRect(0, 384, 370, 128);
    if (glow) ['#000', '#8a6236', '#ffe2ac', '#3a2714', '#050608', '#1f6f6a'].forEach((s, i) => { g.fillStyle = s; g.fillRect(i * 32, 0, 32, 32); });
    const part = ([x, y, w, h]: readonly number[], draw: (w: number, h: number) => void) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.clearRect(x, y, w, h); g.translate(x, y); draw(w, h); g.restore(); };
    const fill = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    /** Words that fill a box. */
    const say = (text: string, x: number, y: number, w: number, h: number, c: string, font: string) => { g.save(); g.font = `${font.replace('*', '100px')}`; g.textBaseline = 'alphabetic'; const m = g.measureText(text); g.translate(x, y + h); g.scale(w / m.width, h / 72); g.fillStyle = c; g.fillText(text, 0, 0); g.restore(); };
    if (!glow) part(PLAIN, (w, h) => { // Rain, dust and moss: soft spots and streaks that run down, the same on the left and the right edge.
      fill('#f3f1ec', 0, 0, w, h);
      for (let i = 0; i < 260; i++) { const x = hash(i, 1) * w, y = hash(i, 2) * h, r = 4 + hash(i, 3) * 26, d = hash(i, 4) > 0.45; for (const e of [-w, 0, w]) { if (x + e + r < 0 || x + e - r > w) continue; const q = g.createRadialGradient(x + e, y, 0, x + e, y, r); q.addColorStop(0, d ? 'rgba(120,116,100,.075)' : 'rgba(255,255,255,.12)'); q.addColorStop(1, d ? 'rgba(120,116,100,0)' : 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x + e - r, y - r, r * 2, r * 2); } }
      for (let i = 0; i < 90; i++) { const x = hash(i, 5) * w, l = h * (0.2 + 0.7 * hash(i, 6)), q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, `rgba(96,92,78,${0.05 + 0.1 * hash(i, 7)})`); q.addColorStop(1, 'rgba(96,92,78,0)'); g.fillStyle = q; g.fillRect(x, 0, 1 + 3 * hash(i, 8), l); }
    });
    const sans = 'bold * "Arial Narrow", "Helvetica Neue Condensed", Arial, sans-serif', serif = '600 * Palatino, "Palatino Linotype", "Book Antiqua", Georgia, serif';
    part(STATION, () => {
      if (glow) fill('#000', 0, 0, 480, 250); const c = glow ? '#8e8f8c' : '#c3c9ce'; say('MERCER', 20, 2, 452, 74, c, sans); say('ISLAND', 104, 88, 368, 74, c, sans); say('STATION', 4, 174, 468, 74, c, sans);
      if (!glow) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#7b8288'; g.beginPath(); for (let y = 8; y < 250; y += 17) for (let x = 6; x < 480; x += 17) { g.moveTo(x + 1.7, y); g.arc(x, y, 1.7, 0, 7); } g.fill(); g.globalCompositeOperation = 'source-over'; }
    });
    // Every fourth wire is thicker: from afar only those are left, and one still looks through.
    if (!glow) part(CHAIN, (w) => { g.strokeStyle = '#fff'; for (let i = -16; i <= 32; i++) for (const s of sides) { g.lineWidth = i % 4 ? 0.95 : 1.7; g.beginPath(); g.moveTo(i * 8 - s * 4, -4); g.lineTo(i * 8 + s * (w + 4), w + 4); g.stroke(); } });
    if (!glow) [...LEAVES, THICK].forEach((at, v) => part(at, (w) => { if (v > 1) fill('#4a4a42', 0, 0, w, w); for (let i = 0; i < (v > 1 ? 240 : 62); i++) { const a = hash(i, 21 + v) * tau, d = v > 1 ? (0.75 * w * i) / 240 : Math.sqrt(hash(i, 31 + v)) * w * 0.41, k = Math.round((v > 1 ? 105 + 0.33 * i : 150) + 90 * hash(i, 41 + v)); g.save(); g.translate(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d); g.rotate(hash(i, 51 + v) * tau); g.fillStyle = `rgb(${k},${k},${k})`; g.beginPath(); g.moveTo(-10, 0); g.quadraticCurveTo(0, -6.5, 10, 0); g.quadraticCurveTo(0, 6.5, -10, 0); g.fill(); g.strokeStyle = 'rgba(60,60,50,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke(); g.restore(); } }));
    part(HOLES, (w, h) => { fill(glow ? '#2a2114' : '#8d949a', 0, 0, w, h); g.fillStyle = glow ? '#6b4f2c' : '#3b4046'; g.beginPath(); for (let j = 0; j < 22; j++) for (let i = 0; i < 22; i++) { const x = (i + (j % 2 ? 0.75 : 0.25)) * (w / 22), y = (j + 0.5) * (h / 22); g.moveTo(x + 1.9, y); g.arc(x, y, 1.9, 0, 7); } g.fill(); });
    const teal = glow ? '#0a3432' : '#2f9c9a', cream = glow ? '#fff2d8' : '#f7f5ec', heavy = 'bold * Arial, Helvetica, sans-serif';
    part(ROANOKE, (w, h) => { fill(teal, 0, 0, w, h); say('ROANOKE', 9, 6, w - 18, 24, cream, heavy); say('INN', 48, 37, 54, 22, cream, heavy); }); part(TAVERN, (w, h) => { fill(teal, 0, 0, w, h); say('TAVERN', 12, 8, w - 24, 46, cream, heavy); });
    SHOPS.forEach((name, i) => part(shopSign(i), (w, h) => { fill(glow ? '#000' : ['#24382f', '#2b2f45', '#e9e6dc', '#5a2f35', '#2f4a34', '#e9e6dc'][i], 0, 0, w, h); g.font = 'bold 72px Georgia, serif'; const long = Math.min(w - 16, g.measureText(name).width * 0.27); say(name, (w - long) / 2, 6, long, h - 13, i === 2 || i === 5 ? (glow ? '#3a3428' : '#27303a') : glow ? '#ffe9c0' : '#f4efe0', 'bold * Georgia, serif'); }));
    for (let i = 0; i < 8; i++) part(DIGIT(i), (w, h) => { fill(glow ? '#000' : '#f1efe6', 0, 0, w, h); say(String(i + 1), 7, 4, w - 14, h - 8, glow ? '#33312a' : '#20262b', heavy); });
    part(HALL, (w, h) => { // A tall hall behind glass: a bright floor, stairs that climb, lamps, and the dark under the roof.
      const q = g.createLinearGradient(0, 0, 0, h); (glow ? ['#0d0a07', '#2c1e10', '#6d4d2a', '#8f6a3c'] : ['#8fa5ad', '#6d838c', '#56676f', '#4a585e']).forEach((c, i) => q.addColorStop([0, 0.4, 0.75, 1][i], c)); g.fillStyle = q; g.fillRect(0, 0, w, h);
      if (!glow) for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(214,226,230,${0.05 + 0.09 * hash(i, 61)})`; g.beginPath(); g.ellipse(hash(i, 62) * w, hash(i, 63) * h * 0.6, 14 + 26 * hash(i, 64), 3 + 6 * hash(i, 65), 0, 0, 7); g.fill(); }
      const dark = glow ? '#120c07' : '#36434a'; fill(dark, 0, h - 9, w, 9); fill(dark, 0, h * 0.42, w * 0.3, 5); fill(dark, w * 0.72, h * 0.42, w * 0.28, 5); g.strokeStyle = dark; for (const [y, l] of [[0, 9], [-13, 2]]) { g.lineWidth = l; g.beginPath(); g.moveTo(w * 0.76, h * 0.42 + y); g.lineTo(w * 0.24, h - 8 + y); g.stroke(); } for (const x of [0.12, 0.38, 0.63, 0.88]) fill(dark, w * x, 0, 3, h);
      for (const [x, y] of [[0.06, 0.3], [0.25, 0.27], [0.5, 0.3], [0.77, 0.28], [0.94, 0.3], [0.18, 0.62], [0.82, 0.62], [0.57, 0.86]]) fill(glow ? '#fff3d6' : '#c4d0d2', x * w, y * h, 7, 3);
    });
    // What lies on the glass by day.
    const sheen = (w: number, h: number) => { if (glow) return; const q = g.createLinearGradient(0, 0, w * 0.5, h); q.addColorStop(0, 'rgba(176,196,206,.55)'); q.addColorStop(0.55, 'rgba(120,138,148,.2)'); q.addColorStop(1, 'rgba(40,48,54,.25)'); g.fillStyle = q; g.fillRect(0, 0, w, h); };
    part(STORE, (w, h) => { // A shop of any kind: a pale back wall with two boards, a counter, hanging lamps, a plant.
      const [wall, wood, dark] = glow ? ['#84643a', '#5a3d20', '#24180c'] : ['#7d786c', '#6d5a42', '#35322c']; fill(wall, 0, 0, w, h); fill(dark, 0, 0, w, 9); fill(wood, 8, 34, 44, 3); fill(wood, 8, 52, 44, 3); for (let i = 0; i < 14; i++) fill(['#b9ad94', '#7a5236', '#8f8672', '#3f5a43', '#a58a52'][i % 5], 10 + (i % 7) * 6, (i < 7 ? 34 : 52) - 5 - 6 * hash(i, 66), 4, 5 + 6 * hash(i, 66)); fill(dark, 62, 26, 24, 62); fill(glow ? '#c79a5c' : '#98a0a0', 64, 28, 20, 30);
      fill(wood, 4, h - 40, 58, 6); fill(dark, 6, h - 34, 54, 20); fill(glow ? '#2f2011' : '#4b463c', 0, h - 14, w, 14); for (const x of [20, 44, 74]) { fill(dark, x, 0, 1.5, 17); fill(glow ? '#fff0cc' : '#e0dac8', x - 4, 16, 9, 5); } g.fillStyle = glow ? '#26301a' : '#40583a'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(76 + 9 * (hash(i, 67) - 0.5), h - 30 - 16 * hash(i, 68), 6, 2.4, hash(i, 69) * 6, 0, 7); g.fill(); } fill(dark, 71, h - 24, 11, 12); sheen(w, h);
    });
    part(SHELF, (w, h) => { // The book shop: boards full of spines, a table, two lamps.
      const spines = ['#6e2f2a', '#2f4560', '#a58a52', '#3f5a43', '#8f8672', '#4a3350', '#2f2e2c', '#7a5236', '#b9ad94'], some = (a: number, b: number) => { g.globalAlpha = 0.75 + 0.25 * hash(a, b + 1); g.fillStyle = spines[Math.floor(hash(a, b) * 9)]; }; fill(glow ? '#5c4122' : '#4c463b', 0, 0, w, h); for (let j = 0; j < 3; j++) { const y = 14 + j * 24; for (let x = 4, i = 0; x < w - 6; i++) { const b = 2.5 + 3.5 * hash(i, 71 + j), t = 12 + 8 * hash(i, 75 + j); some(i, 81 + j); if (hash(i, 89 + j) > 0.1) g.fillRect(x, y + 21 - t, b, t); x += b + 0.6; } g.globalAlpha = 1; fill(glow ? '#7a5a34' : '#83745a', 0, y + 21, w, 2.5); }
      fill(glow ? '#2a1c0e' : '#39342b', 0, h - 24, w, 24); for (const [x, l] of [[8, 70]]) { fill(glow ? '#8a6236' : '#a08c6c', x, h - 31, l, 6); for (let i = 0; i < 6; i++) { some(i, 95 + x); g.fillRect(x + 4 + i * (l / 6.4), h - 37 - 5 * hash(i, 97), l / 8, 6 + 5 * hash(i, 97)); } g.globalAlpha = 1; } for (const x of [16, 60]) fill(glow ? '#fff0cc' : '#d8d2c0', x, 3, 16, 4); sheen(w, h);
    });
    for (const [at, a, b, x] of [[BURBANK, 'Luther Burbank', 'Park', 196], [DAVIS, 'Aubrey Davis', 'Park', 180], [DALE, 'Mercerdale', 'Park', 160]] as const) part(at, (w, h) => { fill(glow ? '#000' : '#8fa19e', 0, 0, w, h); if (glow) return; for (const y of [12, h - 14]) fill('#2f5a50', 14, y, w - 28, 2); say(a, 30, 28, x, 21, '#1f262c', serif); say(b, 30, 62, 62, 21, '#1f262c', serif); });
    part(FLAG, (w, h) => { for (let i = 0; i < 13; i++) fill(glow ? '#000' : i % 2 ? '#f1efe9' : '#a81e2c', 0, (i * h) / 13, w, h / 13 + 0.5); if (glow) return; const cw = w * 0.4, ch = (h * 7) / 13; fill('#26305e', 0, 0, cw, ch); g.fillStyle = '#f1efe9'; for (let j = 0; j < 9; j++) for (let i = 0; i < (j % 2 ? 5 : 6); i++) { g.beginPath(); g.arc(((i + (j % 2 ? 1 : 0.5)) * cw) / 6, ((j + 0.5) * ch) / 9, 1.15, 0, 7); g.fill(); } });
    part(NUMBER, (w, h) => { fill(glow ? '#000' : '#26282e', 0, 0, w, h); say('1825', 8, 7, w - 16, h - 14, glow ? '#6a5a3a' : '#f3f0e6', sans); });
    part(NAME, (w, h) => { fill(glow ? '#04101c' : '#1d2f45', 0, 0, w, h); say('Mercer Island', 16, 8, w - 32, h - 17, glow ? '#e8e4d4' : '#f4f3ee', 'bold * Arial, Helvetica, sans-serif'); });
    const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const k = document.createElement('canvas'), g = k.getContext('2d')!; k.width = 128; k.height = 64; g.fillStyle = '#00a600'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#001a00'; for (const x of [ROOM, DIM, NIGHT, NEON]) g.fillRect(x * 4, 0, 4, 4); for (const [x, y, w, h] of [HALL, SHELF, STORE]) g.fillRect(x / 8, y / 8, w / 8, h / 8);
  return (sheets = [make(false), make(true), new THREE.CanvasTexture(k)]);
}
const paint = () => { const [map, emissiveMap, roughnessMap] = pictures(); return new THREE.MeshStandardMaterial({ vertexColors: true, map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughnessMap, side: THREE.DoubleSide, alphaTest: 0.4 }); };

/** An opening in a wall: its middle, its width, from where to where it reaches, and its panes across and up. */
type Gap = [x: number, w: number, a: number, b: number, panes?: P2 | 'door' | 'roll' | 'hole' | 'shop' | 'books'];
const GLASS = 0x3e4c55, IRON = 0x2a2b2c, LEAF = [0x476a2c, 0x3c5a28, 0x55762f, 0x35502a], IVY = [0x4a6a2a, 0x3b5a26, 0x5d7d30, 0x6f8c36], TIMBER = 0x9a8a72;

/** The materials of one model and what is built of them again and again. */
class Works {
  readonly f = new Frame(); readonly p = new Pile(this.f); private solid = new Map<Made, Pile>();
  constructor() { seed = 77; }
  of(what: Made) { let q = this.solid.get(what); if (!q) this.solid.set(what, (q = new Pile(this.f))); return q; }
  done(...more: THREE.Object3D[]) { return group(...[...this.solid].map(([what, q]) => q.of(what)), this.p.painted(paint()), ...more); }
  /** Glass in the plane z with a frame around it and bars between. */
  pane(x: number, w: number, a: number, b: number, z: number, [cols, rows]: P2, c: number, glow = lit(), tint = GLASS) {
    const { p } = this, l = x - w / 2, r = x + w / 2, e = 0.07; p.glow = glow; p.face(shade(tint, 0.85 + dice() * 0.3), [l, a, z], [l, b, z], [r, b, z], [r, a, z]); p.glow = DARK;
    p.strip(c, l, l + e, a, b, z - 0.06, z).strip(c, r - e, r, a, b, z - 0.06, z).strip(c, l, r, a, a + e, z - 0.055, z).strip(c, l, r, b - e, b, z - 0.055, z);
    for (let i = 1; i < cols; i++) { const m = mix(l, r, i / cols); p.face(c, [m - 0.022, a, z - 0.03], [m - 0.022, b, z - 0.03], [m + 0.022, b, z - 0.03], [m + 0.022, a, z - 0.03]); } for (let j = 1; j < rows; j++) { const m = mix(a, b, j / rows); p.face(c, [l, m - 0.02, z - 0.032], [l, m + 0.02, z - 0.032], [r, m + 0.02, z - 0.032], [r, m - 0.02, z - 0.032]); }
  }
  /** A shop window: one looks into the room behind it. */
  shop(x: number, w: number, a: number, b: number, z: number, c: number, room: readonly number[]) {
    const { p } = this, l = x - w / 2, r = x + w / 2, part = Math.min(1, w / 3.6), n = Math.max(1, Math.round(w / 1.4)); p.words([r, a, z], [l, a, z], b - a, [room[0] + 1 + dice() * (1 - part) * (room[2] - 2), room[1] + 1, part * (room[2] - 2), room[3] - 2], shade(0xffffff, 0.86 + 0.14 * dice()));
    for (let i = 0; i <= n; i++) { const m = mix(l, r, i / n); p.strip(c, m - 0.035, m + 0.035, a, b, z - 0.07, z); } for (const y of [a + 0.04, b - 0.04, b - 0.55]) p.strip(c, l, r, y - 0.035, y + 0.035, z - 0.06, z);
  }
  /** A wall in the plane z = 0, seen from -z, with openings set back into it. top: its height at x, for gables. board: the height of clapboards. */
  wall(skin: Pile, c: number, x0: number, x1: number, y0: number, y1: number | [peak: number, high: number, low: number], gaps: Gap[] = [], o: { deep?: number; frame?: number; sill?: number; head?: number; board?: number; glow?: number } = {}) {
    const { p } = this, { deep = 0.18, frame = 0x33312e, board = 0 } = o, top = (x: number) => (typeof y1 === 'number' ? y1 : mix(y1[2], y1[1], 1 - Math.abs(x - y1[0]) / Math.max(x1 - y1[0], y1[0] - x0))), xs = [x0, x1, ...(typeof y1 === 'number' ? [] : [y1[0]]), ...gaps.flatMap(([x, w]) => [x - w / 2, x + w / 2])].sort((a, b) => a - b);
    const quad = (l: number, r: number, a: number, bl: number, br: number) => {
      if (!board) { skin.face(c, [l, a, 0], [l, bl, 0], [r, br, 0], [r, a, 0]); return; }
      // Dark behind the boards. Each board ends where the slope cuts it: at another place below than above.
      skin.face(shade(c, 0.6), [l, a, 0.012], [l, bl, 0.012], [r, br, 0.012], [r, a, 0.012]);
      const slope = br - bl, reach = (h: number) => (Math.abs(slope) < 1e-6 ? 0 : Math.max(0, Math.min(1, (h - bl) / slope))), low = Math.min(bl, br), high = Math.max(bl, br), up = slope >= 0;
      for (let k = Math.floor((a - y0) / board + 1e-6), y = a; y < high - 1e-4; k++) {
        const e = Math.min(high, Math.max(y + 1e-3, y0 + (k + 1) * board)), at = (t: number, h: number): P3 => [mix(l, r, t), h, -0.028 * (1 - (h - y) / (e - y))], q: P3[] = [at(up ? reach(y) : 0, y)];
        if (e <= low) q.push(at(0, e), at(1, e)); else if (up) { if (y < bl) q.push(at(0, bl)); q.push(at(reach(e), e)); if (reach(e) < 1) q.push(at(1, e)); } else { if (reach(e) > 0) q.push(at(0, e)); q.push(at(reach(e), e)); if (y < br) q.push(at(1, br)); }
        q.push(at(up ? 1 : y < br ? 1 : reach(y), y)); skin.face(shade(c, 0.98 + 0.015 * ((k * 7) % 4)), ...q); y = e;
      }
    };
    for (let i = 1; i < xs.length; i++) { const l = xs[i - 1], r = xs[i], m = (l + r) / 2; if (r - l < 1e-4) continue; let y = y0; for (const [, , a, b] of gaps.filter(([x, w]) => Math.abs(m - x) < w / 2).sort((a, b) => a[2] - b[2])) { if (a > y + 1e-4) quad(l, r, y, a, a); y = b; } quad(l, r, y, top(l), top(r)); }
    for (const [x, w, a, b, n = [2, 1] as P2] of gaps) {
      const l = x - w / 2, r = x + w / 2, z = deep, k = shade(c, 0.8); skin.face(k, [l, a, 0], [l, a, z], [l, b, z], [l, b, 0]).face(k, [r, a, 0], [r, b, 0], [r, b, z], [r, a, z]).face(k, [l, b, 0], [l, b, z], [r, b, z], [r, b, 0]).face(k, [l, a, 0], [r, a, 0], [r, a, z], [l, a, z]);
      if (o.head && n !== 'hole') p.strip(o.head, l - 0.12, r + 0.12, b, b + 0.24, -0.02, 0); if (n === 'hole') continue;
      if (n === 'door') { p.box(frame, l, r, a, b, z, z + 0.04, false); p.glow = lit(); p.face(GLASS, [l + 0.2, a + 1.2, z - 0.01], [l + 0.2, b - 0.25, z - 0.01], [r - 0.2, b - 0.25, z - 0.01], [r - 0.2, a + 1.2, z - 0.01]); p.glow = DARK; continue; }
      if (n === 'roll') { p.face(0x5d605f, [l, a, z + 0.02], [l, b, z + 0.02], [r, b, z + 0.02], [r, a, z + 0.02]); for (let q = 0; q < 14; q++) p.face(0xdcdedb, [l, mix(a, b, q / 14), z - 0.035], [l, mix(a, b, (q + 0.93) / 14), z], [r, mix(a, b, (q + 0.93) / 14), z], [r, mix(a, b, q / 14), z - 0.035]); continue; }
      if (n === 'shop' || n === 'books') { this.shop(x, w, a, b, z, frame, n === 'shop' ? STORE : SHELF); continue; }
      this.pane(x, w, a, b, z, n, frame, o.glow ?? lit()); if (o.sill) p.box(o.sill, l - 0.1, r + 0.1, a - 0.12, a, -0.07, z, true);
    }
  }
  /** Two slopes over a rectangle with the ridge along x. ends: which gables stand free. */
  gable(skin: Pile, c: number, x0: number, x1: number, z0: number, z1: number, eave: number, ridge: number, trim: number, ends = [true, true], over = 0.35, holes: [number[], number[]] = [[], []], gutter = 0) {
    const { p } = this, m = (z0 + z1) / 2, k = (ridge - eave) / ((z1 - z0) / 2), a = x0 - (ends[0] ? over * 0.7 : 0), b = x1 + (ends[1] ? over * 0.7 : 0), t = 0.13;
    for (const s of sides) {
      const z = s < 0 ? z0 - over : z1 + over, y = eave - over * k, xs = [a, ...holes[s < 0 ? 0 : 1].flatMap((x) => [x - 0.88, x + 0.88]).sort((i, j) => i - j), b];
      for (let i = 1; i < xs.length; i++) { const l = xs[i - 1], r = xs[i], cut = i % 2 === 0, u = cut ? z - s * (over + 0.2) : z, v = cut ? eave + 0.2 * k : y; skin.face(c, [l, v + t, u], [l, ridge + t, m], [r, ridge + t, m], [r, v + t, u]); if (cut) continue; p.face(trim, [l, y, z], [l, ridge, m], [r, ridge, m], [r, y, z]).box(trim, l, r, y - 0.02, y + t, z - 0.05, z + 0.05); if (gutter) p.box(gutter, l, r, y + 0.02, y + 0.13, z + s * 0.05 - 0.06, z + s * 0.05 + 0.06); } ends.forEach((on, i) => { if (on) { const x = i ? b : a; p.face(trim, [x, y - 0.06, z], [x, y + t, z], [x, ridge + t, m], [x, ridge - 0.06, m]); } }); }
    p.box(shade(c, 0.85), a, b, ridge + t - 0.03, ridge + t + 0.06, m - 0.11, m + 0.11);
  }
  /** A bush of leaves around a dark heart. */
  bush(x: number, z: number, r: number, high: number, n = 36, colours: readonly number[] = LEAF, y = 0) {
    this.p.turned(shade(colours.find((c) => ((c >> 8) & 255) > (c >> 16)) ?? LEAF[0], 1.25), [[r * 0.62, y], [r * 0.92, y + high * 0.32], [r * 0.82, y + high * 0.62], [r * 0.5, y + high * 0.85], [0.02, y + high * 0.95]], x, z, 7, 'leafy');
    this.p.leaves(n, 0.2 + r * 0.17, colours, () => { const a = dice() * tau, h = dice(), e = Math.sqrt(1 - Math.min(0.98, (h * 1.25 - 0.25) ** 2 * (h > 0.2 ? 1 : 0.1))), k = 0.9 + dice() * 0.18, c = Math.cos(a), s = Math.sin(a); return [[x + c * r * e * k, y + high * (0.06 + 0.94 * h) * k, z + s * r * e * k], across([0, 0, 0], [-s, 0, c], [-c * h, e, -s * h])]; });
  }
  /** A clipped hedge, or ivy: leaves on the sides of a box. */
  hedge(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, n: number, colours: readonly number[] = LEAF, size = 0.34) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, c = shade(colours[0], 1.15); this.p.carpet(c, [x0, y0, z0], [w, 0, 0], [0, h, 0]).carpet(c, [x0, y0, z1], [w, 0, 0], [0, h, 0]).carpet(c, [x0, y0, z0], [0, 0, d], [0, h, 0]).carpet(c, [x1, y0, z0], [0, 0, d], [0, h, 0]).carpet(c, [x0, y1, z0], [w, 0, 0], [0, 0, d]); const all = [w * h, w * h, d * h, d * h, w * d], sum = all.reduce((a, b) => a + b);
    this.p.leaves(n, size, colours, () => { let k = dice() * sum, i = 0; while (i < 4 && k > all[i]) k -= all[i++]; const x = x0 + dice() * w, y = y0 + dice() * h, z = z0 + dice() * d; return i === 0 ? [[x, y, z0], [0, 0.25, -0.97]] : i === 1 ? [[x, y, z1], [0, 0.25, 0.97]] : i === 2 ? [[x0, y, z], [-0.97, 0.25, 0]] : i === 3 ? [[x1, y, z], [0.97, 0.25, 0]] : [[x, y1, z], [0, 1, 0]]; });
  }
  /** Ivy that hangs down a wall from x0 to x1 in uneven tongues. top: the edge it comes over; most: how far down the longest reaches; out: the side of the wall; on: where the wall is at a height. */
  ivy(x0: number, x1: number, top: number, most: number, out: number, on: (y: number) => number = () => 0) {
    const { p } = this, [X, Y, w, h] = THICK, look: P3 = [0, 0.3, out * 0.95];
    for (let x = x0, i = 0; x < x1 - 0.3; i++) {
      const wide = Math.min(x1 - x, 0.5 + 1.3 * dice()), long = most * (i % 3 === 1 ? 0.75 + 0.25 * dice() : 0.22 + 0.45 * dice()), m = x + wide / 2, n = Math.max(1, Math.round(long / 0.8)), sway = (dice() - 0.5) * 0.7, half = (t: number) => (wide / 2) * (1 - 0.8 * t ** 1.5) * (0.85 + 0.15 * Math.sin(t * 9 + i)), at = (t: number, s: number): P3 => [m + sway * t * t + s * half(t), top - long * t, on(top - long * t) + out * 0.05];
      for (let k = 0; k < n; k++) p.soft(shade(IVY[1], 1.1), [at(k / n, -1), at(k / n, 1), at((k + 1) / n, 1), at((k + 1) / n, -1)], [look, look, look, look], [[X + 2, Y + 2], [X + w - 2, Y + 2], [X + w - 2, Y + h - 2], [X + 2, Y + h - 2]].map(([a, b]): P2 => [a / W, 1 - b / H]));
      p.leaves(Math.round(4 + long * wide * 4 + long * 2.5), 0.29, IVY, () => { const t = Math.min(1.08, dice() ** 0.8 * 1.1), [a, y] = at(Math.min(1, t), (dice() * 2 - 1) * 1.15); return [[a, y - Math.max(0, t - 1) * long, on(y) + out * (0.1 + dice() * 0.14)], look]; });
      p.leaves(Math.round(wide * 3), 0.27, IVY, () => [[x + dice() * wide, top + 0.06 + 0.1 * dice(), on(top) + (dice() - 0.4) * 0.35 * out], [0, 1, 0.2 * out]]); x += wide * (0.7 + 0.75 * dice());
    }
  }
  /** A rough rock, partly in the ground. a, b: how far it reaches to both sides; h: its height. */
  rock(x: number, z: number, look: number, a: number, b: number, h: number, c: number, y = 0) {
    this.f.on(x, z, look, y, () => {
      const n = 6, ring = (k: number, h: number): P3[] => row(n + 1, 0, tau).slice(0, n).map((e) => { const r = k * (0.8 + 0.4 * dice()), g = e + (dice() - 0.5) * 0.5; return [Math.cos(g) * a * r, h * (0.85 + 0.3 * dice()), Math.sin(g) * b * r]; }), l = [ring(1, -0.2), ring(1.02, h * 0.5), ring(0.62, h)], tip: P3 = [(dice() - 0.5) * a * 0.4, h * 1.06, (dice() - 0.5) * b * 0.4];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; for (const k of [0, 1]) this.p.face(shade(c, 0.86 + 0.24 * dice()), l[k][i], l[k + 1][i], l[k + 1][j], l[k][j]); this.p.face(shade(c, 1.05), l[2][i], tip, l[2][j]); }
    }, true);
  }
  /** Leaves around a round heart: its lowest point, its radius and its height. */
  crown(x: number, y: number, z: number, r: number, high: number, n: number, sides: number, colours: readonly number[]) {
    this.p.turned(shade(colours[0], 1.1), [[0.02, y + high * 0.04], [r * 0.6, y + high * 0.16], [r * 0.84, y + high * 0.42], [r * 0.64, y + high * 0.72], [0.02, y + high * 0.95]], x, z, sides, 'leafy');
    this.p.leaves(n, 0.17 + r * 0.15, colours, () => { const a = dice() * tau, h = dice() * 2 - 1, e = Math.sqrt(1 - h * h), k = 0.86 + dice() * 0.22, c = Math.cos(a), t = Math.sin(a); return [[x + c * r * e * k, y + high * (0.5 + 0.5 * h * k), z + t * r * e * k], across([0, 0, 0], [-t, 0, c], [-c * h, e, -t * h])]; });
  }
  /** A young street tree: three crowns that grow into each other. */
  tree(x: number, z: number, high: number, r: number, colours: readonly number[] = LEAF) {
    this.f.on(x, z, dice() * 360, 0, () => { const { p } = this, y = high * 0.34, t = high - y; p.turned(0x5b4c3e, [[0.13, -0.2], [0.09, 0.4], [0.07, y + 0.6]], 0, 0, 6); this.crown(0, y, 0, r, t, 56, 8, colours); this.crown(r * 0.5, y + t * 0.02, r * 0.2, r * 0.72, t * 0.56, 16, 6, colours); this.crown(-r * 0.42, y + t * 0.2, -r * 0.32, r * 0.74, t * 0.6, 16, 6, colours); }, true);
  }
  /** A low plant of a flower bed. */
  tuft(x: number, z: number, r: number, high: number, colours: readonly number[]) {
    this.f.on(x, z, dice() * 360, 0, () => { this.p.turned(shade(colours[0], 0.95), [[r, 0.05], [r * 0.7, high * 0.7], [0.01, high * 0.9]], 0, 0, 5, 'leafy').leaves(9, 0.13 + r * 0.2, colours, () => { const a = dice() * tau, k = r * (0.5 + 0.6 * dice()); return [[Math.cos(a) * k, high * (0.35 + 0.75 * dice()), Math.sin(a) * k], [Math.cos(a) * 0.5, 0.85, Math.sin(a) * 0.5]]; }); }, true);
  }
  /** A bench, its back to +z. */
  bench(x: number, z: number, look: number, w = 1.7, c = TIMBER, iron = IRON) {
    this.f.on(x, z, look, 0, () => { const { p } = this; for (let i = 0; i < 4; i++) p.box(shade(c, 0.9 + 0.05 * i), -w / 2, w / 2, 0.42, 0.46, -0.22 + i * 0.115, -0.13 + i * 0.115); for (let i = 0; i < 3; i++) p.box(shade(c, 0.95), -w / 2, w / 2, 0.55 + i * 0.13, 0.64 + i * 0.13, 0.25 + i * 0.03, 0.28 + i * 0.03); for (const s of sides) { const e = s * (w / 2 - 0.12); p.beam(iron, [e, 0, -0.2], [e, 0.42, -0.18], 0.03).beam(iron, [e, 0, 0.3], [e, 0.9, 0.33], 0.03).beam(iron, [e, 0.41, -0.22], [e, 0.41, 0.28], 0.025); } }, true);
  }
  /** A picnic table on a pad, its benches along x. */
  table(x: number, z: number, look: number, c = 0x8f8069, pad = true) {
    this.f.on(x, z, look, 0, () => {
      const { p } = this; if (pad) p.box(0xa7a49b, -1.35, 1.35, -0.2, 0.05, -1.15, 1.15, false);
      for (let i = 0; i < 6; i++) p.box(shade(c, 0.88 + 0.05 * ((i * 5) % 4)), -0.95, 0.95, 0.74, 0.79, -0.4 + i * 0.134, -0.28 + i * 0.134); for (const s of sides) for (const k of [0, 1]) p.box(shade(c, 0.9 + k * 0.08), -0.95, 0.95, 0.42, 0.47, s * 0.78 - 0.14 + k * 0.145, s * 0.78 - 0.01 + k * 0.145);
      p.beam(IRON, [0, 0, 0], [0, 0.74, 0], 0.07).beam(IRON, [0, 0.36, -0.85], [0, 0.36, 0.85], 0.045);
    }, true);
  }
  /** A black post that holds its lamp out over the path, towards -z. */
  lantern(x: number, z: number, look: number, high = 4.9) {
    this.f.on(x, z, look, 0, () => { const { p } = this; p.turned(IRON, [[0.2, -0.2], [0.21, 0.18], [0.13, 0.3], [0.13, 0.55], [0.06, 0.7], [0.05, high - 0.7]], 0, 0, 6).bent(IRON, [0, 1, 2, 3, 4, 5].map((i): P3 => [0, high - 0.7 + Math.sin((i / 5) * pi) * 0.62 + (i === 5 ? -0.1 : 0), -0.32 + Math.cos((i / 5) * pi) * 0.32]), 0.032, 4).turned(IRON, [[0.05, high - 0.75], [0.1, high - 0.95], [0.3, high - 1.12], [0.31, high - 1.17]], 0, -0.64, 8); p.glow = LAMP; p.turned(0xfff4dc, [[0.27, high - 1.15], [0.16, high - 1.27], [0, high - 1.3]], 0, -0.64, 7); p.glow = DARK; }, true);
  }
  /** A board of the parks department between two posts with dark bands. */
  board(x: number, z: number, look: number, what: readonly number[]) {
    this.f.on(x, z, look, 0, () => { const { p } = this, c = 0x9aaaa8; for (const s of sides) { p.box(c, s * 1.12 - 0.075, s * 1.12 + 0.075, -0.3, 1.95, -0.075, 0.075, false).turned(c, [[0.106, 1.95], [0, 2.03]], s * 1.12, 0, 4, 'flat'); for (const y of [1.66, 1.72, 1.78]) p.box(0x22282a, s * 1.12 - 0.08, s * 1.12 + 0.08, y, y + 0.022, -0.08, 0.08); } p.box(c, -1.05, 1.05, 0.7, 1.56, -0.035, 0.035); p.words([1.05, 0.7, -0.04], [-1.05, 0.7, -0.04], 0.86, what).words([-1.05, 0.7, 0.04], [1.05, 0.7, 0.04], 0.86, what); p.box(c, -0.95, 0.95, 0.42, 0.56, -0.025, 0.025); for (const s of sides) p.beam(IRON, [s * 0.8, 0.55, 0], [s * 0.8, 0.7, 0], 0.01); }, true);
  }
  litter(x: number, z: number) { this.f.on(x, z, 0, 0, () => this.p.turned(0x242526, [[0.24, 0], [0.27, 0.8], [0.33, 0.9], [0.3, 0.92], [0.24, 0.8], [0, 0.6]], 0, 0, 10), true); }
}

type Land = (x: number, z: number) => number | null;
/** Puts every corner as high above the ground as it was above the floor. */
function settle(o: THREE.Object3D, land: Land, look: number) {
  o.traverse((q) => {
    const g = (q as THREE.Mesh).geometry as THREE.BufferGeometry | undefined, { feet, base } = (g?.userData ?? {}) as { feet?: number[]; base?: number[] }; if (!g || !feet || !base) return;
    const p = g.attributes.position as THREE.BufferAttribute; let a = NaN, b = NaN, y = 0;
    for (let i = 0; i < p.count; i++) { if (feet[i * 2] !== a || feet[i * 2 + 1] !== b) { a = feet[i * 2]; b = feet[i * 2 + 1]; const [u, v] = turned([a, b], look), h = land(o.position.x + u, o.position.z + v); if (h !== null) y = h - o.position.y; } p.setY(i, base[i] + y); }
    p.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox();
  });
}

/** Who stands where: x, z, the way they look, what they do by turns, how high above the ground, and the spot whose ground counts. */
type Stay = [x: number, z: number, way: number, ways: Doing[], up?: number, foot?: P2];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number; y: number; seen: number }
/** People of the game that stay with a model. weeds: circles where the survey from the air took something else for a tree. */
function folk(look: number, stays: Stay[], weeds: [number, number, number][] = []): NonNullable<Landmark['visit']> {
  return (o, _time, _night, _x, _z, world: World) => {
    if (weeds.length) weed(o, look, weeds, world); if (o.userData.world === world) return false;
    o.userData.world = world; const mine: World['bystanders'][number] = { x: 0, z: 0, bodies: [] }; let all: One[] = []; world.bystanders.push(mine);
    mine.show = (dt, { crowd, chill }, me) => {
      mine.bodies.length = 0; mine.x = me.x; mine.z = me.z; if (!crowd.cast.length || !o.visible || Math.hypot(me.x - o.position.x, me.z - o.position.z) > 210) return;
      if (!all.length) stays.forEach((stay, i) => { const d = unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill), act = new Act(hash(i, 11)); if (stay[3][0].startsWith('sit')) d.kit &= ~(bit('pack') | bit('purse')); act.to(stay[3][0], hash(i, 12)); all.push({ stay, dress: d, act, next: 3 + 9 * hash(i, 13), look: 0, aim: 0, y: 0, seen: -1 }); });
      for (const q of all) {
        const [x, z, way, ways, up = 0, foot] = q.stay, [a, b] = turned([x, z], look), X = o.position.x + a, Z = o.position.z + b, away = Math.hypot(X - me.x, Z - me.z); if (away > 120) continue;
        if (q.seen !== world.version) { q.seen = world.version; if (foot) { const [c, d] = turned(foot, look); q.y = world.land(o.position.x + c, o.position.z + d) + up; } else q.y = world.land(X, Z) + Math.max(up, world.rise(X, Z)); }
        q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - 0.5) * 1.2; }
        q.look += Math.max(-2, Math.min(2, (q.aim - q.look) * 3)) * Math.min(dt, 0.1); if (away < 6) mine.bodies.push(X, Z, 0.26);
        crowd.put(q.dress, q.act, X, q.y, Z, (way + look) * rad, away, q.look, HOLDS[q.act.doing] ?? 0);
      }
    };
    return false;
  };
}
/** Takes the trees out that stand inside a model. Several models may share a tile, so each remembers for itself which lists it has seen. */
function weed(o: THREE.Object3D, look: number, weeds: [number, number, number][], world: World) {
  const seen = (o.userData.weeded ??= new WeakSet()) as WeakSet<object>; for (const [x, z] of weeds) {
    const [a, b] = turned([x, z], look), t = world.tile(o.position.x + a, o.position.z + b)?.data; if (!t || seen.has(t.trees)) continue;
    const at = weeds.map(([u, v, r]) => { const [c, d] = turned([u, v], look); return [o.position.x + c, o.position.z + d, r]; }), keep = Array.from({ length: t.trees.length / 6 }, (_, i) => i).filter((i) => !at.some(([u, v, r]) => Math.hypot(t.trees[i * 6] - u, t.trees[i * 6 + 2] - v) < r));
    if (keep.length < t.trees.length / 6) fell(t, keep); seen.add(t.trees);
  }
}

// ---- Luther Burbank Park: the boiler house of 1928 by the lake, x to the south. Its chimney is 21 m tall.
const BRICK = 0x8a5042, BRICK2 = 0x975742, MOSS = 0x45443a, CONCRETE = 0xb3aea2, SLATE = 0x837d74, PIPE = 0xa9685a, STONE = 0xcdb283;
/** The water by the plaza lies 4.6 m lower in the game's ground. */
const PLAZA: P2 = [8, -6.4];
const EDGE = -9.35, POSTS = row(11, -5.2, 18.2);

function boiler(w: Works) {
  const { f, p } = w, b = w.of('brick'), look = { frame: 0x26302c, head: 0x7d3e31 }; f.foot = PLAZA;
  const tall: Gap[] = [2.75, 0.1, -2.65].map((x): Gap => [x, 1.45, 1.6, 5, [3, 4]]);
  f.on(0, -6.85, 0, 0, () => { w.wall(b, BRICK, -5.55, 5.55, -1.5, 7, tall, { ...look, sill: 0xb9b2a0, glow: ROOM }); for (const x of [4.6, 1.42, -1.28, -4.5]) p.box(IRON, x - 0.1, x + 0.1, 2.55, 2.75, -0.03, 0).box(IRON, x - 0.02, x + 0.02, 2.45, 2.85, -0.05, 0); });
  f.on(5.55, 0, 90, 0, () => { w.wall(b, BRICK, -6.85, 6.75, -1.5, 7, [[-4.55, 1.7, 0, 2.4, 'roll'], [-4.55, 1.55, 2.78, 5, [2, 3]], [2.4, 0.9, 3.1, 4.7, [1, 2]]], look); const r = 0x6b2b2a; p.box(r, -5.46, -3.64, 2.4, 2.52, -0.04, 0.1).strip(r, -5.46, -5.38, 0, 2.4, -0.03, 0.1).strip(r, -3.72, -3.64, 0, 2.4, -0.03, 0.1); });
  f.on(-5.55, 0, 270, 0, () => w.wall(b, BRICK, -6.75, 6.85, -1.5, 7, [[4.2, 1.45, 1.6, 5, [3, 4]], [0.4, 1.45, 1.6, 5, [3, 4]], [-3.6, 1.2, 2.6, 4.7, [2, 2]]], { ...look, sill: 0xb9b2a0 })); f.on(0, 6.75, 180, 0, () => w.wall(b, BRICK, -5.55, 5.55, -1.5, 7, [[2.4, 1.2, 3.4, 4.8, [2, 2]]], look));
  // The flat roof behind its parapet, with moss on the coping.
  b.face(shade(BRICK, 0.8), [-5.2, 6.35, -6.5], [-5.2, 7, -6.5], [5.2, 7, -6.5], [5.2, 6.35, -6.5]).face(shade(BRICK, 0.8), [-5.2, 6.35, 6.4], [-5.2, 7, 6.4], [5.2, 7, 6.4], [5.2, 6.35, 6.4]); for (const s of sides) b.face(shade(BRICK, 0.8), [s * 5.2, 6.35, -6.5], [s * 5.2, 7, -6.5], [s * 5.2, 7, 6.4], [s * 5.2, 6.35, 6.4]);
  p.face(0x6a6a63, [-5.3, 6.38, -6.6], [-5.3, 6.38, 6.5], [5.3, 6.38, 6.5], [5.3, 6.38, -6.6]).box(MOSS, -5.63, 5.63, 7, 7.13, -6.93, -6.45).box(MOSS, -5.63, 5.63, 7, 7.13, 6.35, 6.83).box(MOSS, -5.63, -5.15, 7, 7.125, -6.45, 6.35).box(MOSS, 5.15, 5.63, 7, 7.125, -6.45, 6.35).turned(0x8d9290, [[0.2, 6.4], [0.2, 7.3], [0.34, 7.35], [0.34, 7.5], [0, 7.6]], -2.4, 2.6, 8);
  // The chimney: square below, eight sides above, bound with iron.
  f.on(6.2, -0.93, 0, 0, () => {
    const q = 1.24, R = 1 / Math.cos(pi / 8), corner = (k: number, r: number, y: number): P3 => [Math.cos((k + 0.5) * 45 * rad) * r * R, y, Math.sin((k + 0.5) * 45 * rad) * r * R], foot = (k: number): P3 => [Math.cos(k * 90 * rad + pi / 4) * q * Math.SQRT2, 7.7, Math.sin(k * 90 * rad + pi / 4) * q * Math.SQRT2];
    b.box(BRICK, -q, q, -1.5, 7.7, -q, q, false); for (let k = 0; k < 4; k++) b.face(BRICK, foot(k + 3), foot(k), corner(k * 2, 1.05, 9), corner(k * 2 - 1, 1.05, 9)).face(shade(BRICK, 0.85), foot(k), corner(k * 2, 1.05, 9), corner(k * 2 + 1, 1.05, 9));
    const oct = (l: P2[]): P2[] => l.map(([r, y]) => [r * R, y]); b.turned(BRICK, oct([[1.05, 9], [1.04, 11.1]]), 0, 0, 8, 'flat').turned(BRICK, oct([[0.99, 11.3], [0.86, 19.4]]), 0, 0, 8, 'flat').turned(0x7a4438, oct([[0.8, 19.55], [0.78, 21], [0.55, 21]]), 0, 0, 8, 'flat'); p.turned(0x15120f, oct([[0.56, 21], [0.5, 19.8], [0, 19.8]]), 0, 0, 8, 'flat');
    p.turned(0x6f6b5e, oct([[1.03, 11.08], [1.13, 11.12], [1.12, 11.26], [0.98, 11.34]]), 0, 0, 8, 'flat').turned(0x4d3d36, oct([[0.86, 19.38], [0.93, 19.42], [0.92, 19.52], [0.8, 19.58]]), 0, 0, 8, 'flat');
    for (const y of [9.3, 10.2, 12.4, 14.3, 16.2, 18, 20.3]) { const r = (y < 11 ? 1.05 : y > 19.6 ? 0.79 : mix(0.99, 0.86, (y - 11.3) / 8.1)) + 0.018; p.turned(0x4a3a35, oct([[r, y], [r, y + 0.07]]), 0, 0, 8, 'flat'); }
    for (let y = 8.9; y < 20.8; y += 0.6) { const r = (y < 11 ? 1.05 : y > 19.6 ? 0.79 : mix(0.99, 0.86, (y - 11.3) / 8.1)) * R + 0.02, a = 22.5 * rad, c = Math.cos(a), s = Math.sin(a), x = c * (r + 0.13), z = s * (r + 0.13); p.bent(0x3a302c, [[c * r - s * 0.17, y, s * r + c * 0.17], [x - s * 0.17, y, z + c * 0.17], [x + s * 0.17, y, z - c * 0.17], [c * r + s * 0.17, y, s * r - c * 0.17]], 0.013, 3); }
    f.on(q, 0.45, 90, 1.55, () => { for (let k = 0; k < 14; k++) { const a = (k / 14) * tau, e = ((k + 1) / 14) * tau; p.face(0xa8322c, [0, 0, -0.09], [Math.cos(a) * 0.33, Math.sin(a) * 0.33, -0.07], [Math.cos(e) * 0.33, Math.sin(e) * 0.33, -0.07]).face(0x8c2a26, [Math.cos(a) * 0.33, Math.sin(a) * 0.33, -0.07], [Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0], [Math.cos(e) * 0.36, Math.sin(e) * 0.36, 0], [Math.cos(e) * 0.33, Math.sin(e) * 0.33, -0.07]); } }); p.box(0xa8322c, q, q + 0.12, 0.25, 0.55, 0.3, 0.75);
    for (const z of [-q - 0.12, q + 0.14]) p.turned(CONCRETE, [[0.17, -0.3], [0.15, 0.55], [0.08, 0.72], [0, 0.76]], q + 0.12, z, 7);
  });
  // The changing rooms: flat arches of concrete on brick piers, with a bench behind them.
  const bays = row(5, 7.3, 16.7), z0 = 0.47, back = 2.5, arch = (t: number) => 2.08 + 0.36 * (1 - (2 * t - 1) ** 2), pale = 0xc2beb1; for (const x of bays) { b.box(BRICK, x - 0.2, x + 0.2, -0.3, 1.95, z0 + 0.02, z0 + 0.44, false); p.box(pale, x - 0.25, x + 0.25, 1.95, 2.1, z0 - 0.03, z0 + 0.49); }
  for (let i = 0; i < 4; i++) for (let k = 0; k < 8; k++) { const a = mix(bays[i], bays[i + 1], k / 8), e = mix(bays[i], bays[i + 1], (k + 1) / 8), ya = arch(k / 8), ye = arch((k + 1) / 8); p.face(pale, [a, ya, z0], [a, 2.72, z0], [e, 2.72, z0], [e, ye, z0]).face(shade(pale, 0.8), [a, ya, z0], [e, ye, z0], [e, ye, back], [a, ya, back]); }
  p.box(pale, 6.9, 16.95, 2.7, 2.86, z0 - 0.18, 6.8); f.on(0, back, 0, 0, () => w.wall(b, BRICK, 7.1, 16.7, -0.3, 2.45, [[15.3, 0.95, 0, 2, 'door'], [13.3, 0.95, 0, 2, 'door']], { frame: 0x4c5a5e, deep: 0.1 })); f.on(16.7, 0, 90, 0, () => w.wall(b, BRICK, z0, 6.6, -1.2, 2.7)); f.on(0, 6.6, 180, 0, () => w.wall(b, BRICK, -16.7, -5.5, -1.2, 2.7)); w.bench(9, 2.1, 0, 2.2, 0x8a857b); w.bench(11.3, 2.1, 0, 2, 0x8a857b);
  p.glow = LAMP; for (const x of [8.5, 13.2]) p.box(0xfff0d0, x - 0.15, x + 0.15, 2.36, 2.42, 1.4, 1.6); p.glow = DARK;
  // Slabs of concrete under the path, which lies a little higher in the game.
  f.foot = (x, z) => [x, Math.max(z, -6.4)]; for (const [x0, x1, z0, z1] of [[-5.4, 19.4, EDGE, -6.8], [5.6, 19.4, -6.8, 0.6]]) { const n = Math.round((x1 - x0) / 1.55), m = Math.round((z1 - z0) / 1.5), at = (i: number, j: number): P3 => { const z = mix(z0, z1, j / m); return [mix(x0, x1, i / n), 0.025 - 0.1 * Math.max(0, -6.4 - z), z]; }; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) p.face(shade(0xa39d90, 0.94 + 0.1 * dice()), at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)); }
  // The plaza: brick along the quay, iron posts with a chain, square lamps.
  w.bench(-0.2, -7.35, 0, 2.3, 0x9a9b98, 0x4a4c4c); const down = (x: number) => { f.foot = [x, -6.2]; }; POSTS.forEach((x, i) => { down(x); const y = -0.32; p.turned(0x3a2f2c, [[0.105, y - 0.1], [0.105, y + 0.72], [0.125, y + 0.76], [0.08, y + 0.87], [0, y + 0.9]], x, EDGE, 7); const n = POSTS[i + 1]; if (n) p.bent(0x4d4a46, [0, 1, 2, 3, 4, 5, 6].map((k): P3 => { const t = k / 6; return [mix(x, n, t), y + 0.76 - 0.3 * (1 - (2 * t - 1) ** 2), EDGE]; }), 0.02, 3); if (n) b.box(BRICK2, x, n, y - 0.35, y + 0.05, EDGE - 0.3, EDGE - 0.04, false); });
  for (const [x, z] of [[-7.4, -8.7], [18.9, -8.1]]) f.on(x, z, 0, 0, () => { p.box(0x7e8483, -0.07, 0.07, -0.4, 4.1, -0.07, 0.07, false).box(0x5f6564, -0.16, 0.16, 4.1, 4.2, -0.16, 0.16).box(0x5f6564, -0.21, 0.21, 4.42, 4.56, -0.21, 0.21); p.glow = LAMP; p.box(0xe9e6da, -0.17, 0.17, 4.2, 4.42, -0.17, 0.17); p.glow = DARK; }, true);
  w.board(20.6, -6.6, 25, BURBANK); w.litter(-3.9, -7.3);
}

// ---- The docks, after their outline on the map: concrete between beams of timber, half a metre above the lake. x and z as in the model.
/** Open water: whatever floats or stands in the lake takes its height from here. */
const WATER: P2 = [6, -50], LOW = 0.55;
const DOCK: P2[] = [[18.9, -22.4], [19.1, -26.4], [18.3, -26.8], [16.8, -26.4], [13.7, -21.9], [12.4, -22.5], [15.1, -26.9], [14.9, -28.8], [-3.8, -40], [-3.1, -66.9], [-4.3, -68.9], [-3.1, -70.8], [-0.9, -72.5], [1.9, -70.8], [1.8, -68.3], [-0.8, -66.9], [-1, -41.8], [23.6, -26.6], [30.6, -29.9], [31.3, -32.5], [28.4, -36.8], [29.7, -37.7], [32.3, -33.2], [35, -32.6], [37, -33.6], [37.4, -36.1], [35, -40.2], [36.3, -41.1], [38.9, -36.7], [41.2, -36.2], [47.3, -39.6], [47.7, -42.6], [22.6, -88.2], [24, -90.5], [26.8, -90.5], [28.1, -88.2], [26.7, -86.3], [50.4, -43.6], [53, -42], [85, -41.1], [86.3, -38.9], [84.9, -36.6], [82.2, -36.8], [80.8, -38.6], [79.9, -38.8], [78.9, -37.8], [78.5, -32.2], [76.9, -32.4], [77.2, -37.5], [76.2, -38.8], [72.6, -39.2], [71.2, -38], [71.1, -32.3], [69.6, -32.3], [69.6, -37.1], [68.6, -39], [53, -39.9], [48.9, -37.7], [48.5, -34.8], [51.1, -30.8], [49.6, -29.9], [46.9, -34.2], [44.6, -34.8], [42.4, -33.8], [42.1, -31.6], [44.5, -27.1], [42.8, -26.2], [40.2, -30.7], [38.3, -31.2], [36.4, -30.2], [35.8, -27.7], [38.1, -23.8], [36.4, -23], [34, -27.6], [32, -28.2], [21.6, -22.4]];
/** The fingers between the boats, from the dock to the tip. */
const FINGERS: [P2, P2][] = [[[15.9, -26.7], [13.05, -22.2]], [[34.9, -27.65], [37.25, -23.4]], [[41.15, -31.15], [43.65, -26.65]], [[47.7, -34.5], [50.35, -30.35]], [[31.8, -32.85], [29.05, -37.25]], [[38.15, -36.4], [35.65, -40.65]], [[77.9, -37.6], [77.7, -32.3]], [[70.4, -37.6], [70.35, -32.3]]];
/** The low float beside the long arm: its middle, how it is turned, half its length and width. */
const BARGE: [number, number, number, number, number] = [59.3, -33.9, 7.6, 7.7, 2.1];
function docks(w: Works) {
  const { f, p } = w, y = LOW, c = 0xa39c8e, beam = 0x5f5343, plank = (i: number) => shade(TIMBER, 0.8 + 0.3 * hash(i, 5)); f.foot = WATER;
  for (const t of THREE.ShapeUtils.triangulateShape(DOCK.map(([x, z]) => new THREE.Vector2(x, z)), [])) p.face(c, ...t.map((i): P3 => [DOCK[i][0], y, DOCK[i][1]]));
  // Joints between the slabs, and slabs of slightly different grey.
  for (const [a, b, half] of [[[13.6, -30.2], [-1, -39], 1.3], [[-2.4, -43], [-1.95, -66], 1.02], [[24, -25], [31, -28.6], 0.95], [[48.4, -44.6], [25.4, -86], 1.05], [[54.5, -40.9], [80, -40.1], 0.85]] as [P2, P2, number][]) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 2.4); f.on(a[0], a[1], Math.atan2(b[1] - a[1], b[0] - a[0]) / rad, y, () => { for (let i = 0; i < n; i++) { const x = (i * l) / n, e = ((i + 1) * l) / n; p.face(shade(c, 0.9 + 0.2 * dice()), [x + 0.02, 0.012, -half], [x + 0.02, 0.012, half], [e - 0.02, 0.012, half], [e - 0.02, 0.012, -half]).face(0x5d574c, [e - 0.03, 0.014, -half], [e - 0.03, 0.014, half], [e + 0.03, 0.014, half], [e + 0.03, 0.014, -half]); } });
  }
  // A beam of timber along every edge, and piles with pale caps outside of it.
  let gone = 3; DOCK.forEach((a, i) => {
    const b = DOCK[(i + 1) % DOCK.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (i === DOCK.length - 1) return;
    f.on((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(dz, dx) / rad, 0, () => p.box(shade(beam, 0.9 + 0.2 * hash(i, 9)), -l / 2 - 0.06, l / 2 + 0.06, 0.12, y + 0.12, -0.11, 0.11, false));
    for (gone += l; gone > 6.4; gone -= 6.4) { const t = 1 - (gone - 6.4) / l, x = a[0] + dx * t + (dz / l) * 0.27, z = a[1] + dz * t - (dx / l) * 0.27, h = 1.75 + 0.5 * hash(i, 8); p.turned(0x4b4036, [[0.17, -3], [0.16, h]], x, z, 6).turned(0xdedacd, [[0.2, h - 0.02], [0.18, h + 0.12], [0, h + 0.22]], x, z, 6); }
  });
  FINGERS.forEach(([a, b], i) => { // Planks, cleats, and a small post with the number of the slip.
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.21); f.on(a[0], a[1], Math.atan2(b[1] - a[1], b[0] - a[0]) / rad, y, () => {
      for (let k = 0; k < n; k++) p.face(plank(k + i * 7), [(k * l) / n + 0.01, 0.02, -0.68], [(k * l) / n + 0.01, 0.02, 0.68], [((k + 1) * l) / n - 0.01, 0.02, 0.68], [((k + 1) * l) / n - 0.01, 0.02, -0.68]);
      for (const s of sides) for (const x of [l * 0.35, l * 0.85]) p.box(0x2f3234, x - 0.15, x + 0.15, 0.17, 0.21, s * 0.76 - 0.03, s * 0.76 + 0.03).box(0x2f3234, x - 0.05, x + 0.05, 0.1, 0.18, s * 0.76 - 0.03, s * 0.76 + 0.03);
      p.box(beam, -0.06, 0.06, 0, 1.05, -0.06, 0.06, false); p.words([-0.07, 0.72, -0.13], [-0.07, 0.72, 0.13], 0.3, DIGIT(i)).words([0.07, 0.72, 0.13], [0.07, 0.72, -0.13], 0.3, DIGIT(i)); p.glow = LAMP; p.box(0xf4ecd4, -0.07, 0.07, 1.05, 1.13, -0.07, 0.07); p.glow = DARK;
    });
  });
  // The float for small boats, with its ramp.
  f.on(BARGE[0], BARGE[1], BARGE[2], 0, () => { const [, , , l, b] = BARGE; for (let i = 0; i < 44; i++) p.face(plank(i), [mix(-l, l, i / 44) + 0.01, 0.4, -b], [mix(-l, l, i / 44) + 0.01, 0.4, b], [mix(-l, l, (i + 1) / 44) - 0.01, 0.4, b], [mix(-l, l, (i + 1) / 44) - 0.01, 0.4, -b]); p.box(beam, -l, l, -0.1, 0.37, -b, b); for (const x of [-6, -2, 2.4, 6.4]) p.box(0x2f3234, x - 0.15, x + 0.15, 0.46, 0.51, b - 0.2, b - 0.13); for (const [x, z] of [[-l, b + 0.2], [0, b + 0.2], [l, b + 0.2]]) p.turned(0x4b4036, [[0.17, -3], [0.16, 2]], x, z, 7).turned(0xdedacd, [[0.2, 1.98], [0.2, 2.08], [0, 2.22]], x, z, 7); f.on(0, 0, 0, 0.4, () => { f.held = true; w.bench(-3.6, -1.2, 180, 1.8); f.held = false; }); });
  p.face(0x9a9d9b, [58.6, y + 0.03, -39.5], [59.9, y + 0.03, -39.5], [59.9, 0.42, -35.6], [58.6, 0.42, -35.6]);
  // The way down from the plaza: girders and rails that hang between the quay and the dock.
  const shore: P2 = [20, -8.6], steel = 0x6a7073; f.foot = (_x, z) => (z > -12 ? shore : WATER); const end = (x: number, up: number, s: number): P3 => (s ? [x, y + up + 0.02, -22.6] : [x, up + 0.03, -9.9]);
  p.face(0x8d8c86, end(18.95, 0, 0), end(18.95, 0, 1), end(21.45, 0, 1), end(21.45, 0, 0)); for (const x of [18.95, 21.45]) { p.beam(steel, end(x, -0.12, 0), end(x, -0.12, 1), 0.13); for (const h of [0.5, 1.02]) p.beam(steel, end(x, h, 0), end(x, h, 1), h > 1 ? 0.035 : 0.02, undefined, 5); for (const e of [0, 1]) p.beam(steel, end(x, 0, e), end(x, 1.04, e), 0.035); }
}

/** The lower part of the windows that reach through the eaves, cut into the wall below. */
const cuts = (xs: number[]) => xs.map((x): Gap => [x, 1.12, 5.05, 5.5, 'hole']);
/** Little roofs over the windows that reach through the eaves: their middles along the wall, which stands in z = 0. rise: how steep the big roof is. */
function dormers(w: Works, xs: number[], eave: number, rise: number) {
  const { p } = w, b = w.of('brick'), s = w.of('slate'), h = 1.15, top = eave + h, r = 0.86, o = 0.17, peak = top + 0.85, k = (y: number) => (y - eave) / rise;
  for (const x of xs) {
    w.f.on(x, 0, 0, 0, () => w.wall(b, BRICK2, -r, r, eave - 0.25, top, [[0, 1.12, eave - 0.45, top - 0.24, [2, 1]]], { sill: 0x7d4234, deep: 0.12 }));
    for (const e of sides) { b.face(BRICK2, [x + e * r, eave - 0.2, 0], [x + e * r, top, 0], [x + e * r, top, k(top)], [x + e * r, eave - 0.2, 0.1]); s.face(SLATE, [x + e * (r + o), top - 0.05, -o], [x, peak, 0.75], [x, peak, k(peak) + 0.05], [x + e * (r + o), top - 0.05, k(top) + 0.1]); p.box(0x54483f, x + e * (r + o) - 0.04, x + e * (r + o) + 0.04, top - 0.14, top - 0.03, -o, k(top)); }
    s.face(SLATE, [x - r - o, top - 0.05, -o], [x, peak, 0.75], [x + r + o, top - 0.05, -o]); p.box(0x54483f, x - r - o, x + r + o, top - 0.14, top - 0.03, -o - 0.04, -o + 0.03);
  }
}

// ---- The brick dormitory of the old school, 1928. x to the east, z to the south, y = 0 at its floor. The parks department works in it.
const SCHOOL = local(LAKE, 690, -113);
function school(w: Works) {
  const { f, p } = w, b = w.of('brick'), s = w.of('slate'), look = { sill: 0x7d4234, head: 0x8a4332 }, rise = 1.1, eave = 5.5, ridge = 8.8, pipe = (x: number, top = eave) => p.box(PIPE, x - 0.05, x + 0.05, -3, top - 0.1, -0.12, -0.02, false).box(PIPE, x - 0.09, x + 0.09, top - 0.35, top - 0.1, -0.16, 0);
  const gutter = (x0: number, x1: number, y: number) => p.box(PIPE, x0, x1, y - 0.02, y + 0.09, -0.36, -0.24);
  // The block with the hipped roof.
  f.on(0, -10.5, 0, 0, () => { w.wall(b, BRICK2, -9.25, 2.45, -1.5, 6.6, [[-6.6, 2.1, 4.95, 6.2, [2, 1]], [-7, 2, 1.3, 2.85, [3, 1]]], look); gutter(-9.6, 2.8, 6.5); pipe(-9.1, 6.5); });
  f.on(-9.25, 0, 270, 0, () => { w.wall(b, BRICK2, 1.5, 10.5, -1.5, 6.6, [[6.5, 1.1, 5.1, 6.2, [2, 1]], [5.1, 1.1, 5.1, 6.2, [2, 1]], [3.1, 1.1, 1.2, 2.6, [2, 1]], [7.8, 1.9, 1.2, 2.7, [3, 1]]], look); gutter(1.2, 10.8, 6.5); pipe(1.8, 6.5); pipe(9.9, 6.5); });
  f.on(0, -1.5, 180, 0, () => { w.wall(b, BRICK2, 6.87, 9.25, -1.5, 6.6, [[8.1, 0.6, 5, 6.2, [1, 1]]], look); gutter(6.6, 9.6, 6.5); }); f.on(2.45, 0, 90, 0, () => w.wall(b, BRICK2, -10.5, -1.5, 4.5, 6.6));
  { const [x0, x1, z0, z1] = [-9.6, 2.8, -10.85, -1.15], y = 6.5, t = 9.7, a: P3 = [-5.3, t, -6], e: P3 = [-1.5, t, -6]; s.face(SLATE, [x0, y, z0], a, e, [x1, y, z0]).face(SLATE, [x1, y, z1], e, a, [x0, y, z1]).face(SLATE, [x0, y, z1], a, [x0, y, z0]).face(SLATE, [x1, y, z0], e, [x1, y, z1]); p.face(0x54483f, [x0, y - 0.03, z0], [x1, y - 0.03, z0], [x1, y - 0.03, z1], [x0, y - 0.03, z1]).beam(0x6d675e, a, e, 0.09); for (const [q, m] of [[[x0, y, z0], a], [[x0, y, z1], a], [[x1, y, z0], e], [[x1, y, z1], e]] as [P3, P3][]) p.beam(0x746e65, q, m, 0.06); }
  // The gable with the stone door.
  f.on(0, -12.2, 0, 0, () => {
    w.wall(b, BRICK2, -2.93, 2.45, -1, [-0.24, 8.2, 5.35], [[-0.24, 1.15, 4.45, 5.8, [2, 1]], [-0.24, 1.3, 0, 2.55, 'hole']], { ...look, deep: 0.35 });
    f.on(-0.24, 0, 0, 0, () => {
      for (const e of sides) for (let i = 0; i < 6; i++) { const l = 0.62, r = i % 2 ? 0.98 : 1.2; p.box(shade(STONE, 0.93 + 0.12 * hash(i, 31 + e)), Math.min(e * l, e * r), Math.max(e * l, e * r), i * 0.41, i * 0.41 + 0.4, -0.09, 0.2); }
      p.box(STONE, -1.2, 1.2, 2.47, 3, -0.09, 0.2).box(shade(STONE, 1.08), -1.28, 1.28, 3, 3.1, -0.16, 0.05); for (let i = 0; i < 8; i++) { const a = -0.66 + i * 0.165, y = (x: number) => 2.47 - 0.42 * Math.abs(x / 0.66) ** 2.6; p.face(shade(STONE, 0.95), [a, y(a), -0.07], [a, 2.48, -0.07], [a + 0.165, 2.48, -0.07], [a + 0.165, y(a + 0.165), -0.07]); }
      for (let i = 0; i < 6; i++) p.box(shade(0x7a3b33, 0.9 + 0.2 * hash(i, 6)), -0.65 + i * 0.217, -0.44 + i * 0.217, 0, 2.5, 0.3, 0.34); p.glow = ROOM; p.box(0x4a4a40, -0.18, 0.18, 1.5, 1.95, 0.27, 0.31); p.glow = DARK;
      p.bent(IRON, [[0, 4.1, 0], [0, 4.25, -0.25], [0, 4.2, -0.6], [0, 4, -0.72]], 0.025, 4).turned(0x6a5e50, [[0.06, 4.02], [0.2, 3.86], [0.27, 3.72]], 0, -0.72, 9); p.glow = LAMP; p.turned(0xffefcc, [[0.2, 3.76], [0, 3.72]], 0, -0.72, 7); p.glow = DARK; for (let i = 0; i < 3; i++) p.box(CONCRETE, -1.5 - i * 0.05, 1.5 + i * 0.05, -1, -0.02 - i * 0.16, -0.75 - i * 0.34, -0.05, false);
    }); pipe(2.3, 5.3); p.box(0x3c3f42, -2.2, -1.62, 1.2, 1.75, -0.04, 0);
  });
  f.on(-2.93, 0, 270, 0, () => w.wall(b, BRICK2, 10.5, 12.2, -1, 5.35)); f.on(2.45, 0, 90, 0, () => w.wall(b, BRICK2, -12.2, -8.65, -2.5, 5.35)); f.on(-0.24, 0, 90, 0, () => w.gable(s, SLATE, -12.2, -7.6, -2.69, 2.69, 5.35, 8.2, 0x54483f, [true, false], 0.3));
  // The wing to the east: the ground falls away under it.
  const east = [15.2, 11.75, 8.3, 4.85]; f.on(0, -8.65, 0, 0, () => { w.wall(b, BRICK2, 2.45, 17.4, -4.2, eave, [...cuts(east), ...east.map((x): Gap => [x, 1.65, 2, 3.6, [3, 1]]), ...[15.9, 12.3, 8.7].map((x): Gap => [x, 1.1, 0.05, 0.65, [2, 1]])], look); for (const x of [13.5, 10.05, 6.6]) pipe(x); dormers(w, east, eave, rise); });
  f.on(17.4, 0, 90, 0, () => { w.wall(b, BRICK2, -8.65, -2.65, -4.4, [-5.65, ridge, eave], [[-5.65, 2.1, 4.4, 5.95, [2, 1]], [-5.65, 2.6, 1.6, 3.2, [3, 1]], [-5.65, 0.22, 7.1, 7.9, 'hole'], [-5.65, 1.6, -1.1, 0, [2, 1]]], look); p.box(0x1a1613, -5.76, -5.54, 7.1, 7.9, 0.1, 0.14); });
  f.on(0, -2.65, 180, 0, () => { w.wall(b, BRICK2, -17.4, -6.4, -4.2, eave, [...cuts([-7.7, -10.9, -14.6]), ...[-7.7, -10.9, -14.6].map((x): Gap => [x, 1.6, 1.8, 3.4, [2, 1]])], look); dormers(w, [-7.7, -10.9, -14.6], eave, rise); pipe(-9.3); pipe(-12.8); pipe(-16.9); w.f.on(-10.9, 0, 0, 0, () => rail(p, -0.95, 0.95, 4.95, -0.75)); });
  w.gable(s, SLATE, -1, 17.4, -8.65, -2.65, eave, ridge, 0x54483f, [false, true], 0.35, [east, [7.7, 10.9, 14.6]], PIPE); b.box(BRICK2, 2.7, 3.8, 8, 9.55, -6.15, -5.2, false); p.box(0x6d4a3c, 2.62, 3.88, 9.55, 9.66, -6.23, -5.12);
  // The wing to the south, with the tall chimney.
  const west = [0.3, 3.2, 6.6, 10.6]; f.on(-6.87, 0, 270, 0, () => { w.wall(b, BRICK2, -12.3, 1.5, -1.2, eave, [...cuts(west.map((z) => -z)), ...west.map((z): Gap => [-z, z > 6 ? 1.5 : 1.2, 1.35, 2.95, [2, 1]])], look); dormers(w, west.map((z) => -z), eave, rise * 0.85); for (const x of [-1.8, -4.9, -12.1]) pipe(x); });
  f.on(0.2, 0, 90, 0, () => { w.wall(b, BRICK2, -1.5, 12.3, -1.2, eave, [...cuts([10.9, 7.6]), [10.9, 1.4, 1.35, 2.95, [2, 1]], [7.6, 1.1, 1.35, 2.95, [2, 1]]], look); dormers(w, [10.9, 7.6], eave, rise * 0.85); pipe(12); pipe(9.3); });
  f.on(0, 12.3, 180, 0, () => {
    w.wall(b, BRICK2, -0.2, 6.87, -1.2, [3.335, ridge - 0.15, eave], [[3.1, 2.2, 4.3, 5.8, [3, 1]], [3, 3.35, 1.4, 2.8, [3, 1]], [3.335, 0.2, 6.9, 7.8, 'hole']], look); p.box(0x1a1613, 3.235, 3.435, 6.9, 7.8, 0.1, 0.14); f.on(3.1, 0, 0, 0, () => rail(p, -1.45, 1.45, 4, -0.8)); pipe(6.75); pipe(0);
    p.bent(IRON, [[3, 6.55, 0], [3, 6.8, -0.3], [3, 6.65, -0.62]], 0.025).turned(0x8a8a82, [[0.06, 6.66], [0.2, 6.5], [0.27, 6.36]], 3, -0.62, 9); p.glow = LAMP; p.turned(0xffefcc, [[0.2, 6.4], [0, 6.36]], 3, -0.62, 7); p.glow = DARK;
  });
  f.on(-3.335, 0, 90, 0, () => w.gable(s, SLATE, -5, 12.3, -3.535, 3.535, eave, ridge - 0.15, 0x54483f, [false, true], 0.35, [[7.6, 10.9], west], PIPE));
  f.on(-7.12, 8.55, 0, 0, () => { b.box(BRICK2, -0.42, 0.6, -1.2, 6.3, -1.02, 1.02, false).box(BRICK2, -0.3, 0.5, 6.42, 10.3, -0.88, 0.88, false); p.box(MOSS, -0.52, 0.66, 6.28, 6.44, -1.12, 1.12); for (const e of [-0.6, 0, 0.6]) { for (const x of [-0.38, 0.58]) b.box(shade(BRICK2, 0.94), x - 0.09, x + 0.09, 6.42, 10.15, e - 0.17, e + 0.17, false); b.box(BRICK2, -0.5, 0.7, 10.12, 10.42, e - 0.26, e + 0.26); } for (const e of sides) b.box(shade(BRICK2, 0.94), -0.1, 0.3, 6.42, 10.15, e * 0.95 - 0.08, e * 0.95 + 0.08, false); b.box(BRICK2, -0.44, 0.64, 10.3, 10.55, -1.02, 1.02); p.box(0x5b4338, -0.38, 0.58, 10.55, 10.62, -0.95, 0.95); });
  // Two smaller blocks in the angle, under steep skirts of slate.
  const inner = (x0: number, x1: number, z0: number, z1: number, east_: Gap[], south: Gap[]) => {
    f.on(x1, 0, 90, 0, () => { w.wall(b, BRICK2, z0, z1, -2, 5.9, east_, look); p.box(PIPE, z0 + 0.1, z0 + 0.2, -2, 5.8, -0.12, -0.02, false); }); f.on(0, z1, 180, 0, () => w.wall(b, BRICK2, -x1, -x0, -2, 5.9, south, look));
    const t = 7.55, i = 0.95, o = 0.22, A: P3 = [x1 + o, 5.8, z0], B: P3 = [x1 + o, 5.8, z1 + o], C: P3 = [x0 - o, 5.8, z1 + o], a: P3 = [x1 - i, t, z0], e: P3 = [x1 - i, t, z1 - i], c: P3 = [x0, t, z1 - i]; s.face(SLATE, A, a, e, B).face(SLATE, B, e, c, C).face(shade(SLATE, 0.9), a, e, c, [x0, t, z0]); p.beam(0x746e65, B, e, 0.06).beam(0x6d675e, a, e, 0.07).beam(0x6d675e, e, c, 0.07).face(0x54483f, A, B, [x1 - 0.2, 5.78, z1 - 0.2], [x1 - 0.2, 5.78, z0]);
  };
  inner(-0.5, 6.4, -2.65, 2.07, [[0.2, 1.8, 4.2, 5.6, [2, 1]], [0.2, 1.8, 1.6, 3.1, [2, 1]]], [[-5.4, 0.6, 4.3, 5.6, [1, 1]], [-5.4, 0.6, 1.5, 2.9, [1, 1]]]); inner(-0.5, 4.28, 2.07, 5.6, [[3.3, 0.55, 4.3, 5.5, [1, 1]], [4.4, 0.95, -0.4, 1.7, 'door']], [[-3, 0.7, 4.2, 5.5, [1, 1]], [-1.6, 0.7, 4.2, 5.5, [1, 1]]]);
  p.turned(0xc9ced0, [[0.13, 0.6], [0.13, 7.6], [0.2, 7.65], [0.2, 7.85], [0, 7.95]], 3.4, 6.05, 8).beam(0xc9ced0, [3.4, 0.7, 6.05], [3, 0.1, 6.6], 0.13, 0.13, 8);
}
/** A railing of iron in front of a window, on a small ledge. */
function rail(p: Pile, x0: number, x1: number, y: number, z: number) {
  p.box(PIPE, x0, x1, y - 0.06, y, z, 0); for (const h of [0.45, 0.92]) p.beam(PIPE, [x0, y + h, z], [x1, y + h, z], 0.02).beam(PIPE, [x0, y + h, z], [x0, y + h, 0], 0.02).beam(PIPE, [x1, y + h, z], [x1, y + h, 0], 0.02);
  for (let x = x0; x <= x1 + 1e-3; x += 0.16) p.strip(PIPE, x - 0.011, x + 0.011, y, y + 0.92, z - 0.01, z + 0.01); for (const x of [x0, x1]) p.beam(PIPE, [x, y, z], [x, y - 0.75, 0], 0.025);
}
/** Around the school: hedges, benches, and the long pergola of dark steel with its baskets. */
function garden(w: Works) {
  const { f, p } = w; f.foot = null;
  const wild = (x0: number, x1: number, h: number, z0: number, z1: number, n: number, c: readonly number[]) => f.on((x0 + x1) / 2, (z0 + z1) / 2, 0, 0, () => w.hedge(-(x1 - x0) / 2, (x1 - x0) / 2, -0.7, h, -(z1 - z0) / 2, (z1 - z0) / 2, n, c), true), light = [0x6c8c34, 0x7a9a3a, 0x5a7c2e, 0x4c6e2a], bush = (x: number, z: number, r: number, h: number, n = 40, c: readonly number[] = LEAF) => f.on(x, z, 0, 0, () => w.bush(0, 0, r, h, n, c, -0.2), true);
  wild(-12.4, -10.1, 3, -10.6, -4.2, 150, LEAF); wild(-10.4, -8.2, 1.35, 0.6, 5, 70, light); bush(-9.2, 6.4, 1.3, 2.6, 64, light); bush(-8.9, 11.2, 1.2, 1.9, 52, light); bush(-9.6, 12.9, 0.7, 1.1, 24);
  for (const [x, z, r, h] of [[4.2, -10.6, 1.2, 1.7], [6.6, -10.4, 1.4, 1.8], [9.4, -10.5, 1.5, 1.6], [12.4, -10.6, 1.6, 1.9], [15.6, -10.8, 1.5, 1.6], [-5, -12.4, 1.3, 2.3], [-8.2, -12.2, 1.5, 1.9], [19.4, -7.6, 1.6, 2], [9.4, 1, 1.5, 1.6], [14.2, -0.4, 1.7, 1.9], [6, 9.6, 1.2, 1.3]]) bush(x, z, r, h);
  for (let z = -2.6, i = 0; z < 13; i++) { const a = 0.34 + 0.42 * dice(); w.rock(-11.4 + (dice() - 0.5) * 0.35, z + a, dice() * 40 - 20 + 90, a, 0.3 + 0.22 * dice(), 0.2 + 0.38 * dice(), i % 3 ? 0x77797a : 0x8a8479); z += a * 2; }
  w.lantern(-13.2, 9.3, 270); w.lantern(-13.6, -8.4, 270); w.lantern(-18.4, 19.8, 180); w.bench(-1.6, -13.4, 0, 1.6); w.table(-13.6, 16.6, 80, 0x5c5e5e, false); terrace(w);
  // The pergola: gabled frames, slats along them, hanging flowers.
  const flowers = [0xd8486a, 0xe8872c, 0xf0b63a, 0xd83a3a, 0x4d6b2c, 0x5f7d33, 0xe06a94], steel = 0x47494b;
  for (const [x0, x1, z, wide, y] of [[-31.9, -20, 15.6, 4.9, 3.1], [-42.4, -32.2, 19.45, 5.1, 3.1], [-53.1, -42.7, 19.45, 5.1, 3.1], [-60.3, -53.5, 21.5, 6.3, 3.3]]) f.on((x0 + x1) / 2, z, 0, 0, () => {
    const l = (x1 - x0) / 2, h = wide / 2, n = Math.max(2, Math.round((2 * l) / 3.7)), top = y + h * 0.52; for (let i = 0; i <= n; i++) { const x = mix(-l + 0.1, l - 0.1, i / n); for (const s of sides) { p.box(steel, x - 0.07, x + 0.07, -0.6, y, s * h - 0.07, s * h + 0.07, false).beam(steel, [x, y, s * h], [x, top, 0], 0.09); if (i % 2 === 0) p.box(0xb0aa9c, x - 0.3, x + 0.3, -0.5, 0.75, s * h - 0.3, s * h + 0.3, false); if (i < n) { const m = x + (2 * l - 0.2) / n / 2; p.beam(IRON, [m, y - 0.05, s * h], [m, y - 0.4, s * h], 0.012, 0.012, 3); p.leaves(15, 0.24, flowers, () => { const a = dice() * tau, q = dice() * 2 - 1, r = Math.sqrt(1 - q * q); return [[m + Math.cos(a) * r * 0.3, y - 0.62 + q * 0.26, s * h + Math.sin(a) * r * 0.3], [Math.cos(a) * r, q, Math.sin(a) * r]]; }); } } }
    p.box(steel, -l, l, top - 0.08, top + 0.08, -0.07, 0.07); for (const s of sides) { p.box(0x6b4034, -l, l, y - 0.02, y + 0.16, s * h - 0.05, s * h + 0.05); for (let k = 1; k < 9; k++) { const t = k / 9, a = s * h * (1 - t), e = mix(y, top, t) + 0.14; p.face(steel, [-l, e + 0.05, a - 0.02], [l, e + 0.05, a - 0.02], [l, e + 0.05, a + 0.02], [-l, e + 0.05, a + 0.02]).face(steel, [-l, e - 0.07, a], [-l, e + 0.05, a], [l, e + 0.05, a], [l, e - 0.07, a]); } }
    p.glow = LAMP; for (const x of [-l / 2, l / 2]) p.turned(0xffefd0, [[0.13, top - 0.45], [0.09, top - 0.58], [0, top - 0.6]], x, 0, 7); p.glow = DARK; for (const x of [-l / 2, l / 2]) p.turned(steel, [[0.02, top - 0.08], [0.03, top - 0.3], [0.2, top - 0.46]], x, 0, 8);
  }, true);
  w.board(-63.4, 17.2, 285, BURBANK);
}
/** The ground of the terrace, and how high its slabs lie above that. */
const FLAT: P2 = [-3, 15], slab = (x: number) => mix(0.47, 0.2, (x + 8.5) / 11);
/** The terrace before the south gable: slabs of concrete, five broad steps of brick towards the lake, an iron handrail at the far corner. */
function terrace(w: Works) {
  const { f, p } = w, c = 0xbdb8ac, [x0, x1, z0, z1] = [-8.5, 2.5, 12.32, 18.4]; f.foot = f.to(...FLAT); f.held = true;
  p.face(0x77736a, [x0, slab(x0) - 0.02, z0], [x0, slab(x0) - 0.02, z1], [x1, slab(x1) - 0.02, z1], [x1, slab(x1) - 0.02, z0]).face(shade(c, 0.85), [x0, -1, z1], [x0, slab(x0), z1], [x1, slab(x1), z1], [x1, -1, z1]).face(shade(c, 0.85), [x0, -1, z0], [x0, slab(x0), z0], [x0, slab(x0), z1], [x0, -1, z1]);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const a = mix(x0, x1, i / 6) + 0.012, b = mix(x0, x1, (i + 1) / 6) - 0.012, d = mix(z0, z1, j / 3) + 0.012, e = mix(z0, z1, (j + 1) / 3) - 0.012; p.face(shade(c, 0.92 + 0.14 * dice()), [a, slab(a), d], [a, slab(a), e], [b, slab(b), e], [b, slab(b), d]); }
  for (let i = 0; i < 5; i++) { const x = x1 + i * 0.42, y = slab(x1) - (i + 1) * 0.175, e = z1 + 0.12 + i * 0.05; p.box(shade(BRICK2, 0.9 + 0.12 * dice()), x, x + 0.42, -1.6, y, z0 - 0.2, e, false); for (let z = z0; z < e; z += 0.24) p.face(shade(BRICK2, 0.72), [x, y + 0.004, z], [x, y + 0.004, z + 0.016], [x + 0.42, y + 0.004, z + 0.016], [x + 0.42, y + 0.004, z]); }
  p.box(0xe4e0d4, -6.9, 0.24, -0.6, 0.78, 12.28, 12.36, false); const iron = 0x5a4034, up = (x: number, y: number): P3 => [x, y, z1 - 0.1]; p.bent(iron, [up(x1 - 0.5, slab(x1)), up(x1 - 0.5, slab(x1) + 0.92), up(x1, slab(x1) + 0.92), up(x1 + 2.05, -0.68 + 0.92), up(x1 + 2.05, -0.68)], 0.028, 6).beam(iron, up(x1, slab(x1) + 0.46), up(x1 + 2.05, -0.22), 0.018).beam(iron, up(x1 + 1, slab(x1) - 0.5), up(x1 + 1, slab(x1) + 0.5), 0.022);
  f.on(0, 0, 0, slab(-7), () => { w.bench(-7.2, 14.1, 180, 1.9, 0x2c2d2e); w.litter(-5.4, 13.2); }); f.on(0, 0, 0, slab(-1), () => w.table(-1, 16.2, 20, 0x5c5e5e, false)); f.held = false; f.foot = null;
}

/** A small boat on y = 0 with its bow to -z. */
function hull(p: Pile, long: number, wide: number, high: number, c: number, trim: number, deck: number, open: number) {
  const N = 9, at = (i: number) => { const t = i / N; return { z: -long / 2 + t * long, b: (wide / 2) * Math.sin((Math.min(1, t * 1.7 + 0.015) * pi) / 2) ** 0.8 * (1 - 0.12 * Math.max(0, t - 0.6)), y: high * (1 + 0.32 * (1 - t) ** 2) }; };
  for (let i = 0; i < N; i++) {
    const a = at(i), e = at(i + 1); for (const s of sides) {
      const k = (q: ReturnType<typeof at>, j: number): P3 => (j === 0 ? [s * q.b * 0.3, -0.25, q.z] : j === 1 ? [s * q.b * 0.86, 0.06, q.z] : j === 2 ? [s * q.b * 0.975, q.y * 0.78, q.z] : [s * q.b, q.y, q.z]);
      for (const [j, col] of [[0, 0x35302e], [1, c], [2, trim]] as P2[]) p.face(col, k(a, j), k(a, j + 1), k(e, j + 1), k(e, j)); const r = i < open ? 0 : 0.17, y = (q: ReturnType<typeof at>) => q.y - 0.01; if (r) p.face(deck, [s * a.b, y(a), a.z], [s * (a.b - r), y(a), a.z], [s * (e.b - r), y(e), e.z], [s * e.b, y(e), e.z]).face(shade(deck, 0.8), [s * (a.b - r), y(a), a.z], [s * (a.b - r), 0.18, a.z], [s * (e.b - r), 0.18, e.z], [s * (e.b - r), y(e), e.z]);
    }
    if (i < open) p.face(deck, [-a.b, a.y - 0.01, a.z], [a.b, a.y - 0.01, a.z], [e.b, e.y - 0.01, e.z], [-e.b, e.y - 0.01, e.z]); else p.face(shade(deck, 0.7), [-a.b, 0.18, a.z], [a.b, 0.18, a.z], [e.b, 0.18, e.z], [-e.b, 0.18, e.z]);
  }
  const s = at(open), t = at(N); p.face(shade(deck, 0.85), [-s.b, s.y, s.z], [s.b, s.y, s.z], [s.b, 0.18, s.z], [-s.b, 0.18, s.z]).box(c, -t.b, t.b, -0.2, t.y, t.z - 0.06, t.z);
}
/** A boat beside a finger, its bow to the dock. s: on which side; far: how far out. */
const moor = (i: number, s: number, c: number, far = 2.7): [number, number, number, number] => { const [a, b] = FINGERS[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (b[0] - a[0]) / l, z = (b[1] - a[1]) / l; return [a[0] + x * far + z * s * 2.15, a[1] + z * far - x * s * 2.15, Math.atan2(x, z) / rad, c]; };
const RUN = [moor(1, 1, 0xffffff), moor(2, 1, 0xbfd3e6), moor(4, 1, 0xf3e6cc), moor(5, 1, 0xffffff), moor(7, 1, 0xe7eef2), moor(0, -1, 0xd9dfe2, 3.6), [0.62, -52, 4, 0xf0f0ea]], SAIL = [moor(1, -1, 0xffffff, 3.4), moor(6, -1, 0xdfe9f2, 3.4), moor(5, -1, 0xffffff, 3.6), [58.9, -30.4, 82, 0xfff3dc]];
/** Boats that lie at the docks. */
function fleet() {
  const f = new Frame(), a = new Pile(f), b = new Pile(f), m = paint();
  hull(a, 5.6, 2.1, 0.72, 0xf2f3f1, 0x24405e, 0xe6e4dc, 4); a.glow = NIGHT; for (const s of sides) a.face(0x6d8590, [s * 0.86, 0.82, -0.2], [s * 0.72, 1.3, 0.12], [s * 0.84, 1.24, 0.75], [s * 0.96, 0.78, 0.7]); a.face(0x6d8590, [-0.86, 0.82, -0.2], [-0.72, 1.3, 0.12], [0.72, 1.3, 0.12], [0.86, 0.82, -0.2]); a.glow = DARK; for (const s of sides) a.box(0xcfc7b4, s * 0.5 - 0.24, s * 0.5 + 0.24, 0.2, 0.55, 0.35, 0.8).box(0xcfc7b4, s * 0.5 - 0.24, s * 0.5 + 0.24, 0.55, 1, 0.74, 0.85); a.box(0xcfc7b4, -0.8, 0.8, 0.2, 0.52, 1.9, 2.4).box(0x1f2224, -0.2, 0.2, 0.45, 1.15, 2.72, 3.12).box(0x1f2224, -0.08, 0.08, -0.5, 0.5, 2.85, 3.05).beam(0xc6cacc, [-0.86, 1, -1.6], [0.86, 1, -1.6], 0.018).beam(0x3a4550, [0.86, 1, -1.6], [0.3, 1.02, -2.7], 0.018).beam(0x3a4550, [-0.86, 1, -1.6], [-0.3, 1.02, -2.7], 0.018); for (const [x, z] of [[1.02, -0.6], [1.06, 1.4], [-1.02, -0.6], [-1.06, 1.4]]) a.turned(0xe9e9e4, [[0.05, 0.62], [0.11, 0.5], [0.11, 0.15], [0.05, 0.05]], x, z, 6);
  hull(b, 6.8, 2.25, 0.8, 0xf4f4f0, 0x7a2a2a, 0xe9e6dc, 6); b.box(0xf0efe8, -0.62, 0.62, 0.8, 1.22, -1.5, 0.9, false); b.glow = DIM; for (const s of sides) b.box(0x33424c, s * 0.6 - 0.04, s * 0.6 + 0.04, 0.95, 1.1, -1.1, 0.5); b.glow = DARK; b.beam(0xd5d8d8, [0, 1, -0.9], [0, 8.6, -0.8], 0.055, 0.035, 6).beam(0xd5d8d8, [0, 1.75, -0.86], [0, 1.72, 2], 0.045, 0.045, 5); b.beam(0x274b7c, [0, 1.92, -0.8], [0, 1.82, 1.95], 0.16, 0.07, 6); for (const q of [[0, 1, -3.35], [0, 0.85, 3.3], [1, 0.85, -0.7], [-1, 0.85, -0.7]] as P3[]) b.beam(0x9aa0a2, q, [0, 8.4, -0.8], 0.008, 0.008, 3); b.beam(0xd5d8d8, [-0.62, 5.1, -0.82], [0.62, 5.1, -0.82], 0.02).box(0x6b4a30, -0.03, 0.03, 0.5, 0.95, 2.4, 3.3).turned(0xb8543a, [[0.3, 0.2], [0.3, 0.3]], 0, 2.6, 6);
  const run = new Many(a.geometry(true), m, RUN.length, true, true), sail = new Many(b.geometry(true), m, SAIL.length, true, true); for (const q of [run, sail]) q.mesh.userData.lamp = true;
  return [run, sail];
}
/** The boats rock, each in its own time. */
function rock(o: THREE.Object3D, time: number) {
  const [run, sail] = o.userData.fleet as Many[], y = (o.userData.level as number | undefined) ?? 0;
  [[run, RUN], [sail, SAIL]].forEach(([many, list], k) => { const m = many as Many; m.n = 0; (list as number[][]).forEach(([x, z, yaw, c], i) => { const t = time + i * 2.7 + k; m.tint(m.add(x + 0.06 * Math.sin(t * 0.37), y + 0.045 * Math.sin(t * 1.15), z, yaw * rad + 0.02 * Math.sin(t * 0.31), 0.014 * Math.sin(t * 1.02 + 1), 1, (k ? 0.045 : 0.03) * Math.sin(t * (k ? 0.95 : 1.4))), ink.set(c)); }); m.done(); });
}
function burbank() {
  const w = new Works(); boiler(w); docks(w); const { f } = w; f.foot = [SCHOOL[0] + turned([-0.26, -13.1], 270)[0], SCHOOL[1] + turned([-0.26, -13.1], 270)[1]]; f.on(SCHOOL[0], SCHOOL[1], 270, 0.45, () => school(w)); f.on(SCHOOL[0], SCHOOL[1], 270, 0, () => garden(w));
  const boats = fleet(), o = w.done(...boats.map((b) => b.mesh)); o.userData.fleet = boats; rock(o, 0); return o;
}
/** Something of the school in the numbers of the whole model. */
const atSchool = (x: number, z: number): P2 => { const [a, b] = turned([x, z], 270); return [SCHOOL[0] + a, SCHOOL[1] + b]; }, yard = (x0: number, x1: number, z0: number, z1: number): P2[] => [atSchool(x0, z0), atSchool(x1, z0), atSchool(x1, z1), atSchool(x0, z1)], long = (x0: number, x1: number, z0: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const there = (x: number, z: number, way: number, ways: Doing[], up?: number): Stay => [...atSchool(x, z), way + 270, ways, up, up === undefined ? undefined : atSchool(...FLAT)];
const PARK: Stay[] = [[-0.6, -7.3, 0, ['sitCup', 'sit']], [0.3, -7.3, 0, ['sitTalk', 'sit']], [9.4, 1.9, 0, ['sitText', 'sit']], [13.4, -8.6, 350, ['snap', 'standL', 'pockets']], [12.2, -8.4, 30, ['pockets', 'talk']], [62, -33.2, 20, ['standR', 'hip'], 0.41, WATER], [61, -32.9, 80, ['talk', 'standL'], 0.41, WATER], [55.8, -35.4, 187, ['sit', 'sitText'], 0.4, WATER], [43.2, -27.6, 330, ['pockets', 'snap'], LOW + 0.03, WATER], there(-1.4, -13.45, 0, ['sitText', 'sit']), there(-6.8, 14.15, 180, ['sitCup', 'sit'], slab(-7)), there(-0.75, 15.45, 200, ['sitTalk', 'sitCup'], slab(-1)), there(-1.25, 16.95, 20, ['sitTalk', 'sit'], slab(-1)), there(-24, 15.2, 90, ['stroll', 'talk', 'pockets']), there(-22.8, 15.6, 270, ['talk', 'clap', 'standR'])];

// ---- The lid of Interstate 90, Aubrey Davis Park: nine white stacks for the air of the tunnel, courts for tennis and basketball, and the big wall between them. x to the north, -z to the west.
const STACKS: P2[] = [[30.6, 47.2], [-25.1, 23.7], [-26.1, 41.3], [-22.7, 58.3], [-10.6, 60.9], [7.5, 63], [10.3, 44], [27.5, 64.6], [34.9, 32.8]], NETS = [-39.6, -25.9, -12.3, 1.5], FENCE = [-24.1, 13, -47.4, 9.3], WALL = [-25.3, 31.5, -53.6], HOOPS: [number, number, number][] = [[29.1, -62.6, 270], [5.9, -62.2, 90], [1.9, -62.1, 270], [-21.5, -61.7, 90]];
const TABLES: [number, number, number][] = [[-15, 32, 20], [-13, 48.5, 75], [-1, 54, 10], [18.5, 54, 50], [20.5, 37, 100], [0.5, 36, 160]], WHITE = 0xf0f1ee;
function lid() {
  const w = new Works(), { f, p } = w, k = w.of('concrete');
  for (const [x, z] of STACKS) f.on(x, z, 0, 0, () => {
    p.turned(WHITE, [[2.3, -1.2], [2.3, 2.95], [2.26, 3], [2.12, 3.02], [2.12, 8]], 0, 0, 22, 'worn').turned(WHITE, [[2.12, 7.94], [2.3, 8], [2.3, 8.12], [2.21, 8.16], [2.02, 8.3]], 0, 0, 22).turned(0x4c5052, [[2.02, 8.3], [1.98, 7.3], [0, 7.1]], 0, 0, 14);
    for (const y of [0.3, 2.8]) for (let i = 0; i < 20; i++) f.on(0, 0, i * 18 + 5, 0, () => p.face(0x2e3032, [-0.036, y, -2.306], [-0.036, y + 0.072, -2.306], [0.036, y + 0.072, -2.306], [0.036, y, -2.306]));
  }, true);
  for (const [x, z, a] of TABLES) w.table(x, z, a); for (const [x, z, a] of [[-12.2, 34.6, 40], [16.4, 51, 300], [2.8, 38.6, 200]]) f.on(x, z, a, 0, () => { const c = 0x4a342c; p.turned(0x3a3230, [[0.055, -0.2], [0.05, 0.8]], 0, 0, 7).box(c, -0.3, 0.3, 0.8, 0.84, -0.22, 0.22).box(c, -0.3, -0.27, 0.84, 1.12, -0.22, 0.22).box(c, 0.27, 0.3, 0.84, 1.12, -0.22, 0.22).box(c, -0.3, 0.3, 0.84, 1.12, 0.19, 0.22); for (let i = 0; i < 7; i++) p.beam(0x2a2422, [-0.27, 1.04, -0.2 + i * 0.06], [0.27, 1.04, -0.2 + i * 0.06], 0.009); }, true);
  // The tall green fence around the four courts, each post on its own ground.
  const [x0, x1, z0, z1] = FENCE, green = 0x2f4a3c, posts = (a: P2, b: P2) => { const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.05); return Array.from({ length: n }, (_, i): [P2, P2] => [[mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)], [mix(a[0], b[0], (i + 1) / n), mix(a[1], b[1], (i + 1) / n)]]); }, high = 3.05;
  f.foot = null; for (const [a, b] of [[[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, z0]]] as [P2, P2][]) posts(a, b).forEach(([q, r], i) => {
    f.on(q[0], q[1], 0, 0, () => p.turned(green, [[0.045, -0.5], [0.045, high + 0.06], [0, high + 0.1]], 0, 0, 6), true); if (b[1] === z1 && a[1] === z1 && i === 5) return;
    for (const y of [0.08, high]) p.beam(green, [q[0], y, q[1]], [r[0], y, r[1]], 0.028); for (let j = 0; j < 2; j++) for (let e = 0; e < 2; e++) { const s = mix(q[0], r[0], j / 2), t = mix(q[1], r[1], j / 2); p.words([s, 0.08 + e * 1.485, t], [mix(q[0], r[0], (j + 1) / 2), 0.08 + e * 1.485, mix(q[1], r[1], (j + 1) / 2)], 1.485, CHAIN, 0x4c6658); }
  });
  for (const z of NETS) for (const s of sides) { f.on(-5.55, z + s * 6.35, 0, 0, () => p.turned(0x23392f, [[0.05, -0.2], [0.05, 1.08], [0, 1.12]], 0, 0, 7), true); for (let i = 0; i < 5; i++) { const a = z + s * i * 1.27, b = a + s * 1.27, sag = (t: number) => 0.92 + 0.15 * (Math.abs(t - z) / 6.35) ** 1.6; for (const y of [0, 0.42]) p.words([-5.55, 0.06 + y, a], [-5.55, 0.06 + y, b], 0.42, CHAIN, 0x2a2e2c); p.face(0xf4f4f0, [-5.565, sag(a) - 0.07, a], [-5.565, sag(a), a], [-5.565, sag(b), b], [-5.565, sag(b) - 0.07, b]).face(0xf4f4f0, [-5.535, sag(a) - 0.07, a], [-5.535, sag(a), a], [-5.535, sag(b), b], [-5.535, sag(b) - 0.07, b]); } }
  for (const [x, z, a] of [[8.8, -32.8, 270], [8.8, -5.4, 270], [-20.4, -19, 90]]) w.bench(x, z, a, 2, 0x6f7a70);
  for (const [x, z] of [[-24.6, -20], [13.5, -20], [-5.6, -48], [-5.6, 9.9]]) f.on(x, z, 0, 0, () => { p.turned(0x5c6462, [[0.13, -0.4], [0.09, 8.6]], 0, 0, 8).box(0x4c5452, -0.9, 0.9, 8.55, 8.65, -0.06, 0.06); for (const s of sides) { p.box(0x4c5452, s * 0.8 - 0.3, s * 0.8 + 0.3, 8.32, 8.55, -0.24, 0.24); p.glow = LAMP; p.face(0xf4f2e6, [s * 0.8 - 0.25, 8.31, -0.19], [s * 0.8 + 0.25, 8.31, -0.19], [s * 0.8 + 0.25, 8.31, 0.19], [s * 0.8 - 0.25, 8.31, 0.19]); p.glow = DARK; } }, true);
  // The big wall: smooth panels, above them a leaning lattice of concrete, and wings that come down at both ends.
  const [a0, a1, zw] = WALL, C = 0xaea99c, mid = 3.9, top = 5.5, lean = 1.15; f.foot = [5, -57.5];
  k.face(C, [a0, -2, zw], [a0, mid, zw], [a1, mid, zw], [a1, -2, zw]).box(C, a0 - 0.1, a1 + 0.1, mid - 0.02, mid + 0.22, zw - 0.16, zw + 0.3).face(shade(C, 0.62), [a0, mid + 0.2, zw + 0.22], [a0, top, zw + 0.22 + lean], [a1, top, zw + 0.22 + lean], [a1, mid + 0.2, zw + 0.22]).box(C, a0 - 0.1, a1 + 0.1, top - 0.02, top + 0.22, zw + lean - 0.12, zw + lean + 0.6).face(shade(C, 0.85), [a0, -2, zw + 1.6], [a0, top, zw + 1.6], [a1, top, zw + 1.6], [a1, -2, zw + 1.6]);
  const slope = (x: number, r: number, y0: number, y1: number) => { const z = (y: number) => zw + ((y - mid - 0.2) / (top - mid - 0.2)) * lean, a = [y0, y1].map((y): P3[] => [[x - r, y, z(y)], [x + r, y, z(y)], [x + r, y, z(y) + 0.24], [x - r, y, z(y) + 0.24]]); k.face(C, a[0][0], a[1][0], a[1][1], a[0][1]).face(C, a[0][1], a[1][1], a[1][2], a[0][2]).face(C, a[0][3], a[1][3], a[1][0], a[0][0]); };
  for (const x of row(29, a0 + 0.16, a1 - 0.16)) slope(x, 0.16, mid + 0.2, top); { const y = (mid + 0.2 + top) / 2, z = zw + lean / 2; k.box(C, a0, a1, y - 0.11, y + 0.11, z - 0.02, z + 0.24); }
  for (const x of row(20, a0, a1).slice(1, -1)) p.face(0x6b675d, [x - 0.02, -2, zw - 0.004], [x - 0.02, mid - 0.02, zw - 0.004], [x + 0.02, mid - 0.02, zw - 0.004], [x + 0.02, -2, zw - 0.004]); for (const x of row(39, a0 + 0.7, a1 - 0.7)) for (const y of [0.9, 2.7]) p.face(0x7a766b, [x - 0.03, y, zw - 0.005], [x - 0.03, y + 0.06, zw - 0.005], [x + 0.03, y + 0.06, zw - 0.005], [x + 0.03, y, zw - 0.005]);
  for (const [x, s] of [[a0, -1], [a1, 1]]) { const o = x + s * 0.4, q: P2[] = [[-2, zw + 1.6], [top + 0.2, zw + 1.6], [top + 0.2, zw + lean - 0.1], [1.1, zw - 8], [-2, zw - 8]], on = (e: number): P3[] => q.map(([y, z]) => [e, y, z]); k.face(C, ...on(x)).face(C, ...on(o)); for (let i = 1; i < 4; i++) { const [a, b] = [q[i], q[i + 1]]; k.face(shade(C, 1.05), [x, a[0], a[1]], [o, a[0], a[1]], [o, b[0], b[1]], [x, b[0], b[1]]); } }
  for (const [x, l, d] of [[-22, 4.4, 3.4], [-13.5, 3, 2.2], [3, 3.8, 3.9], [12, 2.6, 2], [21.5, 5, 3.6]]) w.ivy(x - l / 2, x + l / 2, top + 0.2, d, -1, (y) => (y > mid + 0.2 ? zw + ((Math.min(y, top) - mid - 0.2) / (top - mid - 0.2)) * lean - 0.12 : zw - 0.16));
  p.glow = LAMP; for (const x of row(6, a0 + 4, a1 - 4)) p.box(0xeae6d8, x - 0.28, x + 0.28, mid - 0.32, mid - 0.2, zw - 0.14, zw - 0.02); p.glow = DARK;
  // Hoops for two games side by side.
  for (const [x, z, a] of HOOPS) f.on(x, z, a, 0, () => { const c = 0x5b6466; p.turned(c, [[0.09, -0.4], [0.08, 2.9]], 0, 0.7, 8).bent(c, [[0, 2.9, 0.7], [0, 3.35, 0.45], [0, 3.35, -0.25]], 0.06, 6).beam(c, [0, 2.6, 0.7], [0, 3.05, -0.25], 0.035).box(0xe9eae6, -0.91, 0.91, 2.9, 3.97, -0.32, -0.27); for (const [l, r, y, e] of [[-0.3, 0.3, 3.15, 3.2], [-0.3, 0.3, 3.55, 3.6], [-0.3, -0.25, 3.15, 3.6], [0.25, 0.3, 3.15, 3.6]]) p.box(0x9c3228, l, r, y, e, -0.33, -0.31); const ring = (r: number, y: number): P3[] => Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * tau) * r, y, -0.6 + Math.sin((i / 12) * tau) * r]); p.bent(0xd2562a, ring(0.23, 3.05), 0.012, 4); const [u, v] = [ring(0.23, 3.05), ring(0.14, 2.65)]; for (let i = 0; i < 12; i += 2) p.beam(0xeeeeea, u[i], v[i + 1], 0.008, 0.008, 3).beam(0xeeeeea, u[i + 2], v[i + 1], 0.008, 0.008, 3); }, true);
  for (const [x, z, r, h] of [[-31, 33, 1.5, 1.6], [-32, 49, 1.8, 2], [39.5, 41, 1.6, 1.7], [39, 56, 1.9, 2.1], [17, 71, 1.7, 1.8], [-2, 70.5, 1.6, 1.7]]) f.on(x, z, 0, 0, () => w.bush(0, 0, r, h, 40, [0x9a4a30, 0x7d6a2c, 0x4f6b2c, 0x3f5c28, 0xa8632e], -0.2), true); w.board(...LIDSIGN, 101, DAVIS); w.litter(-16.8, 45.5); w.litter(22, 50.8);
  return w.done();
}
const LIDSIGN = local(LID, -769, -131.5);
const COURTS: Stay[] = [[-15.5, -26.8, 90, ['standR', 'hip', 'clap']], [5, -25, 270, ['standL', 'throw', 'hip']], [-16, 0.4, 90, ['throw', 'standR']], [4.6, 2.6, 270, ['standL', 'clap']], [24.8, -61.4, 100, ['throw', 'hip']], [22, -64.5, 60, ['catch', 'standL']], [19, -60.4, 80, ['clap', 'standR', 'hip']], [-16, -60.6, 270, ['throw', 'standL']], [-13.4, -63, 280, ['hip', 'catch']], [-15.3, 31.2, 200, ['sitTalk', 'sitCup']], [-14.7, 32.8, 20, ['sitCup', 'sit']], [18, 54.7, 50, ['sitTalk', 'sit']], [18.9, 53.3, 230, ['sit', 'sitText']], [-11.7, 35.4, 220, ['standL', 'pockets']]];

// ---- The station of the light rail between the lanes of the freeway. x along the platform to the west-northwest, y = 0 at the ballast.
const STEEL = 0xb4babd, DUSK = 0x5b636a, RED = 0xb5392a, PANEL = 0xa7a9ab, ROOF = 0x7f868b, SHINE = 0x55707c;
/** A wall of glass in the plane z = 0: panes of slightly different glass between bars. top: its height at both ends. */
function curtain(w: Works, x0: number, x1: number, y0: number, t0: number, t1: number, step: number, rise: number, c = STEEL) {
  const { p } = w, n = Math.max(1, Math.round((x1 - x0) / step)), top = (x: number) => mix(t0, t1, (x - x0) / (x1 - x0));
  // The picture of the hall is 14 m wide and as high as the glass.
  const out: P3 = [0, 0, -1], see = (s: number, y: number): P2 => [(HALL[0] + 2 + s * (HALL[2] - 4)) / W, 1 - (HALL[1] + 2 + (1 - Math.min(1, (y - y0) / Math.max(4.5, Math.max(t0, t1) - y0))) * (HALL[3] - 4)) / H];
  for (let i = 0; i < n; i++) { const l = mix(x0, x1, i / n), r = mix(x0, x1, (i + 1) / n), e = (r - l) / 14, s = Math.min(1 - e, ((l - x0) / 14) % 1); for (let y = y0; y < Math.max(top(l), top(r)) - 0.05; y += rise) { const a = Math.max(y, Math.min(y + rise, top(l))), b = Math.max(y, Math.min(y + rise, top(r))); if (a <= y && b <= y) break; p.soft(shade(0xffffff, 0.8 + 0.2 * dice()), [[l, y, 0], [l, a, 0], [r, b, 0], [r, y, 0]], [out, out, out, out], [see(s, y), see(s, a), see(s + e, b), see(s + e, y)]); } }
  for (let i = 0; i <= n; i++) { const x = mix(x0, x1, i / n); p.strip(c, x - 0.04, x + 0.04, y0, top(x), -0.09, 0); } for (let y = y0; y < Math.min(t0, t1); y += rise) p.strip(c, x0, x1, y - 0.03, y + 0.03, -0.07, 0); p.face(c, [x0, t0 - 0.1, -0.08], [x0, t0, -0.08], [x1, t1, -0.08], [x1, t1 - 0.1, -0.08]);
}
/** Grey sheets with standing seams. */
const sheet = (p: Pile, c: number, x0: number, x1: number, y0: number, y1: number, step = 0.62) => { p.face(c, [x0, y0, 0], [x0, y1, 0], [x1, y1, 0], [x1, y0, 0]); for (let x = x0 + step; x < x1 - 0.1; x += step) p.strip(shade(c, 0.86), x - 0.016, x + 0.016, y0, y1, -0.035, 0); };
/** A leaning roof from x0 to x1, high towards -z. */
function leaning(p: Pile, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) {
  const t = 0.3, q = (y: number): P3[] => [[x0, y0 + y, z0], [x1, y0 + y, z0], [x1, y1 + y, z1], [x0, y1 + y, z1]], [a, b] = [q(0), q(t)]; p.face(ROOF, ...b).face(shade(PANEL, 0.9), ...a); for (let i = 0; i < 4; i++) p.face(DUSK, a[i], b[i], b[(i + 1) % 4], a[(i + 1) % 4]);
  for (let x = x0 + 0.6; x < x1; x += 0.75) p.face(shade(ROOF, 0.82), [x, y0 + t + 0.05, z0], [x, y1 + t + 0.05, z1], [x, y1 + t, z1], [x, y0 + t, z0]); for (const x of row(Math.max(2, Math.round((x1 - x0) / 3.4)), x0 + 0.5, x1 - 0.5)) p.face(DUSK, [x, y0 - 0.32, z0 + 0.3], [x, y0, z0 + 0.3], [x, y1, z1 - 0.3], [x, y1 - 0.32, z1 - 0.3]).face(DUSK, [x - 0.1, y0 - 0.32, z0 + 0.3], [x + 0.1, y0 - 0.32, z0 + 0.3], [x + 0.1, y1 - 0.32, z1 - 0.3], [x - 0.1, y1 - 0.32, z1 - 0.3]);
}
/** A red cowl with a turning ball of tin on it. */
function cowl(p: Pile, x: number, z: number, y: number, s: number) {
  const a = 1.15, b = 0.8, h = 2.3, lo: P3[] = [[x - a, y - 0.4, z - b], [x + a, y - 0.4, z - b], [x + a, y - 0.4, z + b], [x - a, y - 0.4, z + b]], hi: P3[] = [[x - (s < 0 ? a : 0.55), y + h, z - 0.6], [x + (s < 0 ? 0.55 : a), y + h, z - 0.6], [x + (s < 0 ? 0.55 : a), y + h, z + 0.6], [x - (s < 0 ? a : 0.55), y + h, z + 0.6]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; p.face(RED, lo[i], hi[i], hi[j], lo[j]); for (const t of [0.2, 0.4, 0.6, 0.8]) p.beam(shade(RED, 0.8), [mix(lo[i][0], lo[j][0], t), lo[i][1], mix(lo[i][2], lo[j][2], t)], [mix(hi[i][0], hi[j][0], t), hi[i][1], mix(hi[i][2], hi[j][2], t)], 0.018, 0.018, 3); } p.face(shade(RED, 0.9), ...hi);
  const c = (hi[0][0] + hi[1][0]) / 2, m = y + h; p.turned(0xb9bfc3, [[0.42, m], [0.42, m + 0.2]], c, z, 10); for (let i = 0; i < 18; i++) { const e = (i / 18) * tau, g = e + 0.26, l: P2[] = [[0.4, 0.2], [0.62, 0.42], [0.66, 0.6], [0.55, 0.84], [0.22, 1]]; for (let j = 1; j < l.length; j++) { const [r0, y0] = l[j - 1], [r1, y1] = l[j]; p.face(i % 2 ? 0xd3d8db : 0x9aa1a6, [c + Math.cos(e) * r0, m + y0, z + Math.sin(e) * r0], [c + Math.cos(e) * r1, m + y1, z + Math.sin(e) * r1], [c + Math.cos(g) * r1 * 0.97, m + y1, z + Math.sin(g) * r1 * 0.97], [c + Math.cos(g) * r0 * 0.97, m + y0, z + Math.sin(g) * r0 * 0.97]); } } p.turned(0xc6cbce, [[0.24, m + 0.98], [0, m + 1.04]], c, z, 9);
}
/** One of the two halls that stand on the platform's end and reach up to the bridge. In its own frame the street is at x = 27.4 and the platform at 0; its porch reaches the bridge of 77th or 80th Avenue. */
function hall(w: Works, west: boolean) {
  const { f, p } = w, S = -5.6, N = 4.1, m = 13.6, E = 27.4, hiS = 11.7, hiN = 9.9, loS = 10.3, loN = 8.7, DECK = west ? 6.35 : 5.65, end = E + (west ? 16.2 : 18.6);
  // The face to the south: glass towards the platform, a screen of pierced steel at the street, braces below.
  f.on(0, S, 0, 0, () => {
    curtain(w, 0, m, 0.9, loS - 0.1, loS - 0.1, 1.25, 1.55); if (west) {
      const n = 7, dy = (hiS - 3.6) / 5; for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) p.words([mix(E, m, i / n), 3.6 + j * dy, 0], [mix(E, m, (i + 1) / n), 3.6 + j * dy, 0], dy, HOLES); for (let i = 0; i <= n; i++) p.strip(0xc9ced1, mix(E, m, i / n) - 0.05, mix(E, m, i / n) + 0.05, 3.6, hiS, -0.1, 0); for (let j = 0; j <= 5; j++) p.strip(0xc9ced1, m, E, 3.55 + j * dy, 3.65 + j * dy, -0.09, 0);
      for (const [z, c] of [[-0.2, 0x70777c], [-0.26, 0x9aa1a6], [-0.32, 0xffffff]] as P2[]) p.words([E - 2.5, 4.75, z], [E - 11.4, 4.75, z], 4.9, STATION, c);
    } else curtain(w, m, E, 3.6, hiS, hiS, 1.25, 1.6);
    f.on(0, 0.35, 0, 0, () => sheet(p, PANEL, m, E, -1.2, 3.6, 2.3)); for (const x of row(4, m + 0.2, E - 0.2)) p.box(shade(PANEL, 0.86), x - 0.14, x + 0.14, -1.2, 3.55, -0.02, 0.35, false); for (const [a, b] of [[m + 1.5, m + 6], [m + 8, m + 12.4]]) p.beam(0x1f2224, [a, -0.6, 0.1], [b, 3.4, 0.1], 0.13).beam(0x1f2224, [b, -0.6, 0.12], [a, 3.4, 0.12], 0.13);
  });
  // The face to the north: sheets, a box of glass above, the red shaft of the lift.
  f.on(0, N, 180, 0, () => { curtain(w, -m, 0, 0.9, loN - 0.1, loN - 0.1, 1.35, 1.35); sheet(p, PANEL, -E + 7, -m, -1.2, hiN); f.on(0, -0.9, 0, 0, () => { curtain(w, -E + 2.6, -E + 9, 4.4, hiN - 0.2, hiN - 0.2, 1.6, 1.4); }); p.box(PANEL, -E + 2.6, -E + 9, 4.2, 4.4, -0.95, 0).box(PANEL, -E + 2.6, -E + 9, hiN - 0.25, hiN, -0.95, 0); });
  p.box(PANEL, 13.9, E - 4, -1.2, 4.1, N, N + 3.4, false); p.box(RED, E - 4.2, E - 1.2, -1.2, hiN + 0.1, N - 0.1, N + 3.3, false); for (let y = 0.6; y < hiN; y += 1.55) p.box(shade(RED, 0.82), E - 4.22, E - 1.18, y, y + 0.03, N - 0.1, N + 3.32); p.glow = ROOM; p.box(SHINE, E - 1.24, E - 1.14, DECK, DECK + 2.3, N + 0.9, N + 2.4); p.glow = DARK;
  // Towards the platform, and the open porch towards the street.
  f.on(0, 0, 270, 0, () => curtain(w, -N, -S, 3.7, loN - 0.1, loS - 0.1, 1.4, 1.55)); f.on(m, 0, 270, 0, () => sheet(p, DUSK, -N, -S, loN - 0.3, hiN - 0.2)); f.on(E - 3.6, 0, 90, 0, () => { p.face(RED, [-5.5, DECK, 0], [-5.5, hiS - 0.4, 0], [1.5, 10.2, 0], [1.5, DECK, 0]); p.glow = ROOM; p.face(SHINE, [1.5, DECK, 0], [1.5, 10.2, 0], [4, hiN - 0.2, 0], [4, DECK, 0]); p.glow = DARK; p.box(0x2a2d30, -3.9, -2.2, DECK, DECK + 2.2, -0.06, 0); const at = west ? [0.9, -2.4] : [-2.4, 0.9]; p.words([at[0], DECK + 2.4, -0.05], [at[1], DECK + 2.4, -0.05], 0.56, NAME); for (const x of [2.1, 3.1]) p.box(0x3d4650, x - 0.35, x + 0.35, DECK, DECK + 1.75, -0.55, 0); });
  p.box(CONCRETE, E - 4.4, end, DECK - 0.45, DECK, S + 0.6, N + 1.4); for (const x of row(3, E + 5, end - 1.2)) for (const z of [S + 1.6, N + 0.4]) p.box(shade(CONCRETE, 0.9), x - 0.25, x + 0.25, -1, DECK - 0.45, z - 0.25, z + 0.25, false); for (const [x, z] of [[E - 0.2, S + 0.3], [E - 0.2, N - 0.3], [E + 1.6, S + 0.3], [E + 1.6, N - 0.3]]) p.box(DUSK, x - 0.13, x + 0.13, DECK, z < 0 ? hiS : hiN, z - 0.13, z + 0.13, false);
  for (const z of [S + 0.7, N + 1.3]) { p.beam(0x3a3f42, [E - 0.1, DECK + 1.1, z], [end, DECK + 1.1, z], 0.035); for (let x = E; x < end; x += 0.42) p.strip(0x3a3f42, x - 0.012, x + 0.012, DECK, DECK + 1.1, z - 0.012, z + 0.012); }
  leaning(p, m - 0.4, E + 2.6, S - 1.3, N + 1.4, hiS + 0.05, hiN - 0.25); leaning(p, -1.4, m - 0.4, S - 1.1, N + 1.2, loS + 0.05, loN - 0.25); for (const [a, y] of [[S, loS], [N, loN]]) p.beam(0x3c4247, [-0.1, y - 3.4, a], [-1.3, y - 0.1, a], 0.12); [E - 3.5, E - 9, E - 14.6].forEach((x, i) => cowl(p, x, -3.4, (i < 2 ? hiS : loS) - 0.15, -1));
  p.glow = LAMP; for (const x of [E - 1.5, E + 1.2]) p.box(0xfff3da, x - 0.5, x + 0.5, hiN - 0.42, hiN - 0.36, -0.4, 0); p.glow = DARK;
  // The low room of glass at the platform, and the stairs that come out of it.
  f.on(0, -4.1, 0, 0, () => curtain(w, -13, 0, 0.5, 3.35, 3.35, 1.45, 1.42, DUSK)); f.on(0, 1.4, 180, 0, () => curtain(w, 0, 13, 0.5, 3.35, 3.35, 1.45, 1.42, DUSK)); f.on(-13, 0, 270, 0, () => curtain(w, -1.4, 4.1, 0.5, 3.35, 3.35, 1.4, 1.42, DUSK)); p.box(DUSK, -13.6, 0, 3.35, 3.75, -4.7, 2); for (let x = -13; x < -0.2; x += 0.9) p.box(ROOF, x, x + 0.5, 3.75, 3.86, -4.4, 1.7);
}
const BRIM = [-54, 57.5, -3.7, 3.9], MASTS = row(24, -52, 54), CLEAR = [-51.5, 4.5];
/** Walls of concrete between the tracks and the lanes, with the ivy that hangs on them: from, to. */
const WALLS: [P2, P2][] = [[[-100, -8.3], [-30, -9.2]], [[-30.3, -11.8], [-9.4, -8.5]], [[-8.9, -11.8], [11.8, -8.9]], [[12.4, -11.9], [34.2, -8.8]], [[34.2, -8.8], [79.8, -8.8]], [[-92.8, 9.9], [-20.7, 9]], [[-11.9, 8.3], [3, 10.6]], [[3.4, 8.2], [23.5, 11.5]], [[23.9, 8.6], [44, 11.2]], [[44.1, 8.8], [84, 8.7]]];
/** Where the two tracks lie, how far the ballast is seen, and the train that waits. */
const TRACKS = [5.45, -5.25], BED = [-68, 71], CARS = [-48.6, 5.4];
/** Ballast, rails, dark poles with pale arms, two wires over each track, and a white train of our own. */
function tracks(w: Works) {
  const { f, p } = w, [a, b] = BED, spans = row(6, a + 5, b - 5); f.foot = null;
  for (const z of TRACKS) {
    for (let x = a; x < b - 1; x += 5.56) { const e = x + 5.56; p.face(0x857f76, [x, 0.07, z - 1.5], [x, 0.07, z + 1.5], [e, 0.07, z + 1.5], [e, 0.07, z - 1.5]); for (const s of sides) { const r = z + s * 0.72; p.face(0x938e88, [x, 0.2, r - 0.035], [x, 0.2, r + 0.035], [e, 0.2, r + 0.035], [e, 0.2, r - 0.035]); for (const q of [r - 0.035, r + 0.035]) p.face(0x6d5a4c, [x, 0.07, q], [x, 0.2, q], [e, 0.2, q], [e, 0.07, q]); } for (let i = 0; i < 5; i++) p.face(0xa6a097, [x + i * 1.11, 0.1, z - 1.2], [x + i * 1.11, 0.1, z + 1.2], [x + i * 1.11 + 0.26, 0.1, z + 1.2], [x + i * 1.11 + 0.26, 0.1, z - 1.2]); }
    const o = Math.sign(z), q = z + o * 2.15; f.foot = [0, 0];
    for (const x of spans) { p.turned(0x33383b, [[0.2, -0.4], [0.2, 0.25], [0.13, 0.3], [0.1, 7.1]], x, q, 8).beam(0xc4c8c8, [x, 5.7, q], [x, 5.42, z - o * 0.25], 0.035, 0.035, 5).beam(0xc4c8c8, [x, 6.7, q], [x, 5.5, z + o * 0.5], 0.035, 0.035, 5).beam(0x33383b, [x, 6.85, q], [x, 6.3, z], 0.03); }
    p.beam(0x2b2f31, [a, 5.3, z], [b, 5.3, z], 0.014, 0.014, 3); spans.slice(1).forEach((x, i) => { const from = spans[i], hang = (t: number): P3 => [mix(from, x, t), 6.3 - 2.2 * t * (1 - t), z]; for (let k = 0; k < 6; k++) { p.beam(0x2b2f31, hang(k / 6), hang((k + 1) / 6), 0.014, 0.014, 3); if (k) p.beam(0x2b2f31, hang(k / 6), [mix(from, x, k / 6), 5.3, z], 0.007, 0.007, 3); } }); f.foot = null;
  }
  const [from, to] = CARS, half = (to - from) / 4; for (const s of sides) f.on((from + to) / 2 + s * half, TRACKS[0], s > 0 ? 0 : 180, 0.2, () => coach(p, half - 0.25), true);
}
/** One car: its nose at +l, its coupling at -l. */
function coach(p: Pile, l: number) {
  const white = 0xf0f1ee, sea = 0x1f6b80, glass = 0x2c3a42, side: P2[] = [[1.18, 0.28], [1.31, 0.75], [1.31, 1.4], [1.28, 2.45], [1.16, 2.86], [0.7, 3.12], [0, 3.16]], ink = [0x474e53, white, glass, white, 0xd4d8d6, 0xb4b9b8];
  /** Along the car: how far, how wide, how much the roof has come down, how much the foot has gone back. */
  const at: [number, number, number][] = [[-l, 1, 0], [l - 2.3, 1, 0], [l - 1, 0.94, 0.04], [l - 0.25, 0.8, 0.2], [l, 0.62, 0.42]], on = (i: number, j: number, s: number): P3 => { const [x, k, d] = at[i], [z, y] = side[j]; return [x - (j > 2 && i > 2 ? (j - 2) * 0.17 * (i - 2) : 0), y - (j > 2 ? d * (j - 2) * 0.45 : 0), s * z * k]; };
  for (let i = 1; i < at.length; i++) for (let j = 1; j < side.length; j++) for (const s of sides) p.face(ink[j - 1], on(i - 1, j - 1, s), on(i - 1, j, s), on(i, j, s), on(i, j - 1, s));
  for (const i of [0, at.length - 1]) for (let j = 1; j < side.length; j++) p.face(i ? (j === 2 ? white : ink[j - 1]) : 0x3a4043, on(i, j - 1, -1), on(i, j, -1), on(i, j, 1), on(i, j - 1, 1));
  for (const s of sides) {
    const z = s * 1.32, doors = [-l + 3.4, -l + 9.6, l - 10.2, l - 4.4]; for (let x = -l + 0.5; x < l - 2.6; x += 1.55) { p.glow = one([ROOM, ROOM, DIM]); p.face(0x3f525c, [x, 1.46, s * 1.316], [x, 2.38, s * 1.29], [x + 1.4, 2.38, s * 1.29], [x + 1.4, 1.46, s * 1.316]); p.glow = DARK; }
    p.box(sea, -l, l - 2.3, 0.98, 1.2, Math.min(z, z - s * 0.02), Math.max(z, z - s * 0.02)); for (const x of doors) { p.box(0xdfe2df, x - 0.72, x + 0.72, 0.42, 2.58, Math.min(z * 1.012, z - s * 0.06), Math.max(z * 1.012, z - s * 0.06)); p.glow = ROOM; for (const e of sides) p.face(0x3f525c, [x + e * 0.36 - 0.27, 0.95, z * 1.016], [x + e * 0.36 - 0.27, 2.4, z * 1.016], [x + e * 0.36 + 0.27, 2.4, z * 1.016], [x + e * 0.36 + 0.27, 0.95, z * 1.016]); p.glow = DARK; p.strip(0x33393c, x - 0.012, x + 0.012, 0.42, 2.58, z * 1.018, z); }
    p.glow = LAMP; p.box(0xfff6df, l - 0.16, l - 0.02, 0.92, 1.06, s * 0.6 - 0.12, s * 0.6 + 0.12); p.glow = DARK;
  }
  for (const x of [-l + 3, 0, l - 5]) p.box(0x2c3032, x - 1.1, x + 1.1, -0.08, 0.36, -0.95, 0.95); for (const [x, e] of [[-l + 3.5, 1.7], [-1.5, 2.2], [l - 6, 1.6]]) p.box(0xc7cbc9, x - e, x + e, 3.08, 3.4, -0.72, 0.72, false); p.box(0x25292b, -l - 0.3, -l, 0.5, 2.8, -1.05, 1.05);
  p.bent(0x3b4144, [[2.4, 3.15, 0], [3.5, 4.1, 0], [2.7, 5.05, 0]], 0.035).beam(0x3b4144, [2.7, 5.06, -0.75], [2.7, 5.06, 0.75], 0.03);
}
function station() {
  const w = new Works(), { f, p } = w, [x0, x1, z0, z1] = BRIM, top = 0.56; tracks(w); f.foot = [0, 0];
  p.box(0xb9b6ad, x0, x1, -0.7, top, z0, z1, false); for (const [a, b] of [[z0, 1], [z1, -1]]) { p.box(0xe3e1da, x0, x1, top, top + 0.006, Math.min(a, a + b * 0.12), Math.max(a, a + b * 0.12)).box(0xd9b23a, x0, x1, top, top + 0.012, Math.min(a + b * 0.14, a + b * 0.76), Math.max(a + b * 0.14, a + b * 0.76)); }
  // Two rows of posts. Half of the platform lies under a roof of blue-green glass, the rest under bare beams.
  const Z = 2.15, h = top + 3.05, grey = 0xaab0b3; for (const x of MASTS) { for (const s of sides) p.box(grey, x - 0.09, x + 0.09, top, h, s * Z - 0.09, s * Z + 0.09, false); p.box(grey, x - 0.06, x + 0.06, h - 0.02, h + 0.2, -3.5, 3.5); if (x > CLEAR[1]) { p.beam(grey, [x, h + 0.15, -Z], [x + 2.2, h + 0.62, 0.4], 0.06).beam(grey, [x + 2.2, h + 0.15, Z], [x, h + 0.62, -0.4], 0.06); } }
  for (const z of [-Z, Z, -3.45, 3.45]) p.box(grey, x0 + 1, x1 - 1.5, h + 0.2, h + 0.36, z - 0.05, z + 0.05); const [g0, g1] = CLEAR, n = 24, ridge = h + 1.55, lip = 3.75; p.glow = NIGHT;
  for (let i = 0; i < n; i++) for (const s of sides) { const a = mix(g0, g1, i / n), b = mix(g0, g1, (i + 1) / n); p.face(shade(0x8fc6c4, 0.9 + 0.14 * dice()), [a, h + 0.42, s * lip], [a, ridge, 0], [b, ridge, 0], [b, h + 0.42, s * lip]); } p.glow = DARK;
  for (let i = 0; i <= n; i++) for (const s of sides) p.beam(0xc3ccce, [mix(g0, g1, i / n), h + 0.45, s * lip], [mix(g0, g1, i / n), ridge + 0.03, 0], 0.035); for (const x of [g0, g1]) p.face(0x9fc9c8, [x, h + 0.42, -lip], [x, ridge, 0], [x, h + 0.42, lip]); p.box(0xc3ccce, g0, g1, ridge, ridge + 0.1, -0.09, 0.09); for (const s of sides) p.box(0xc3ccce, g0, g1, h + 0.32, h + 0.46, s * lip - 0.06, s * lip + 0.06);
  p.glow = LAMP; for (const x of MASTS) if (x < g1) p.box(0xfff6e4, x - 0.55, x + 0.55, h - 0.1, h - 0.04, -0.09, 0.09); else for (const s of sides) p.box(0xfff6e4, x - 0.12, x + 0.12, h - 0.08, h - 0.02, s * (Z + 0.55) - 0.09, s * (Z + 0.55) + 0.09); p.glow = DARK;
  f.on(0, 0, 0, top, () => {
    for (const x of [-46, -32, -18, -4, 12, 26, 40]) { p.box(DUSK, x - 0.05, x + 0.05, 2.2, 3.05, -0.05, 0.05); for (const s of sides) p.words([x + s * 1.7, 2.1, -s * 0.06], [x - s * 1.7, 2.1, -s * 0.06], 0.56, NAME); f.on(x + 4.6, 0, 0, 0, () => { p.glow = NIGHT; p.box(0x86a3a6, -1.9, 1.9, 0.25, 2.15, -0.03, 0.03); p.glow = DARK; for (const e of [-1.95, 0, 1.95]) p.box(DUSK, e - 0.04, e + 0.04, 0, 2.25, -0.05, 0.05, false); }); for (const s of sides) for (const e of [-1, 1]) p.box(0x6e767a, x + 4.6 + e * 0.95 - 0.75, x + 4.6 + e * 0.95 + 0.75, 0.4, 0.47, s * 0.55 - 0.2, s * 0.55 + 0.2).box(DUSK, x + 4.6 + e * 0.95 - 0.05, x + 4.6 + e * 0.95 + 0.05, 0, 0.4, s * 0.55 - 0.12, s * 0.55 + 0.12, false); p.turned(0x4b5256, [[0.25, 0], [0.27, 0.95], [0, 1]], x - 1.2, 0, 9); }
  });
  f.on(70.5, 0, 0, 0, () => hall(w, true)); f.on(-67.2, 0, 180, 0, () => mirrored(w));
  // The walls beside the tracks.
  f.foot = null; WALLS.forEach(([a, b], i) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), south = i < 5; f.on((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0]) / rad, 0, () => {
      const high = [2.6, 3, 3.2, 3, 2.5, 2.4, 3, 3, 3, 2.7][i], c = 0xb7b3aa; p.box(c, -l / 2, l / 2, -0.8, high, -0.13, 0.13, false).box(shade(c, 1.08), -l / 2 - 0.05, l / 2 + 0.05, high, high + 0.14, -0.19, 0.19); for (let x = -l / 2 + 0.7; x < l / 2; x += 1.2) for (const s of sides) p.face(0x8d897f, [x - 0.02, -0.6, s * 0.135], [x - 0.02, high, s * 0.135], [x + 0.02, high, s * 0.135], [x + 0.02, -0.6, s * 0.135]);
      if (l < 40 || i === 0) { const o = south ? -1 : 1, e = i === 0 ? 11 : l * 0.4; for (const m of i === 0 ? [-24, -6, 15] : [l * 0.1]) w.ivy(m - e / 2, m + e / 2, high + 0.14, high * 0.95, o, (y) => o * (y > high - 0.05 ? 0.22 : 0.15)); }
    }, true);
  });
  return w.done();
}
/** The hall in the east is the mirror image of the one in the west: its high side looks south too. */
function mirrored(w: Works) {
  const { p } = w, from = p.p.length / 3, { x, z, u, v } = w.f; hall(w, false);
  // Mirrored at its own long axis, which turning had swapped.
  for (let i = from; i < p.p.length / 3; i++) { const o = i * 3, dx = p.p[o] - x, dz = p.p[o + 2] - z, b = -dx * v + dz * u, nb = -p.n[o] * v + p.n[o + 2] * u; p.p[o] += 2 * b * v; p.p[o + 2] -= 2 * b * u; p.n[o] += 2 * nb * v; p.n[o + 2] -= 2 * nb * u; }
  for (let i = from; i < p.p.length / 3; i += 3) for (const [a, n] of [[p.p, 3], [p.n, 3], [p.c, 3], [p.uv, 2]] as [number[], number][]) for (let j = 0; j < n; j++) { const s = a[(i + 1) * n + j]; a[(i + 1) * n + j] = a[(i + 2) * n + j]; a[(i + 2) * n + j] = s; }
}
const RIDERS: Stay[] = ([[-40, -2.6, 0, ['text', 'standL', 'pockets']], [-26.5, 2.5, 180, ['standR', 'text']], [-27.6, 2.7, 160, ['talk', 'pockets']], [-9, -2.4, 340, ['pockets', 'standL']], [-0.35, -0.55, 0, ['sitText', 'sit']], [-14.4, 0.55, 180, ['sit', 'sitText']], [17.4, -0.55, 0, ['sitCup', 'sit']], [21, 2.6, 190, ['standL', 'text']], [33, -2.7, 10, ['hip', 'text']], [47, 2.2, 90, ['pockets', 'standR']]] as Stay[]).map(([x, z, way, ways]): Stay => [x, z, way, ways, 0.56, [0, 0]]);

// ---- The Roanoke Inn, a tavern since 1914. The street is to the east, x runs south.
const CLAP = 0x8d9aa3, TRIM = 0xf2f1ec, SHINGLE = 0x7c8178, AWN = [0xf0ece2, 0x2c3350, 0xf0ece2, 0x9c2c34];
/** Striped cloth between two edges. */
function cloth(p: Pile, a: P3, b: P3, c: P3, d: P3, n: number) { const on = (q: P3, r: P3, t: number): P3 => [mix(q[0], r[0], t), mix(q[1], r[1], t), mix(q[2], r[2], t)]; for (let i = 0; i < n; i++) p.face(AWN[i % 4], on(a, b, i / n), on(d, c, i / n), on(d, c, (i + 1) / n), on(a, b, (i + 1) / n)); }
/** Pickets from a to b, each on its own ground. */
function pickets(w: Works, a: P2, b: P2, high: number) {
  const { f, p } = w, l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.155), parts = Math.max(1, Math.round(l / 2.2));
  for (let q = 0; q < parts; q++) f.on(mix(a[0], b[0], (q + 0.5) / parts), mix(a[1], b[1], (q + 0.5) / parts), Math.atan2(b[1] - a[1], b[0] - a[0]) / rad, 0, () => { const m = l / parts / 2, c = Math.round(n / parts); for (let i = 0; i < c; i++) { const x = -m + ((i + 0.5) * m * 2) / c; p.face(shade(TRIM, 0.93 + 0.08 * dice()), [x - 0.045, 0.06, 0], [x - 0.045, high - 0.08, 0], [x, high, 0], [x + 0.045, high - 0.08, 0], [x + 0.045, 0.06, 0]); } for (const y of [0.25, high - 0.35]) p.box(shade(TRIM, 0.9), -m, m, y, y + 0.08, 0.01, 0.05); p.box(TRIM, -m - 0.05, -m + 0.05, -0.4, high + 0.05, 0, 0.1, false); }, true);
}
const POLE: P2 = [-1, -10.2];
function roanoke() {
  const w = new Works(), { f, p } = w, s = w.of('slate'), side = { board: 0.17, deep: 0.05, frame: TRIM }, casing = (x: number, wide: number, a: number, b: number) => { p.box(TRIM, x - wide / 2 - 0.13, x - wide / 2, a - 0.1, b + 0.14, -0.05, 0).box(TRIM, x + wide / 2, x + wide / 2 + 0.13, a - 0.1, b + 0.14, -0.05, 0).box(TRIM, x - wide / 2 - 0.18, x + wide / 2 + 0.18, b, b + 0.16, -0.07, 0).box(TRIM, x - wide / 2 - 0.18, x + wide / 2 + 0.18, a - 0.14, a, -0.09, 0); }; f.foot = [2, -8.4];
  const X0 = -6.2, X1 = 8.2, Z0 = -3.3, Z1 = 6.4, eave = 4.45, ridge = 9.1, m = 1.55, over = 0.5, r = (ridge - eave) / (m - Z0), wall = (x0: number, x1: number, y0: number, y1: number | [number, number, number], gaps: Gap[]) => { w.wall(p, CLAP, x0, x1, y0, y1, gaps, side); for (const [x, wide, a, b, n] of gaps) if (n !== 'hole') casing(x, wide, a, b); };
  // The house: gables to the south and the north, the porch along the street.
  f.on(0, Z0, 0, 0, () => wall(X0, X1, -1, eave, [[6.4, 1.5, 0.95, 2.3, [2, 2]], [3.4, 1.8, 0.95, 2.3, [3, 2]], [0.4, 1.8, 0.95, 2.3, [3, 2]], [-4.5, 1.05, 0, 2.15, 'door'], [-2.3, 1.2, 0.95, 2.3, [2, 2]]])); f.on(X1, 0, 90, 0, () => wall(Z0, Z1, -1, [m, ridge, eave], [[0.55, 0.95, 5.3, 6.7, [2, 2]], [2.35, 0.95, 5.3, 6.7, [2, 2]], [1.5, 0.5, 7.4, 8, [1, 1]], [-1.2, 1.1, 1, 2.3, [2, 2]], [3.6, 1.1, 0, 2.15, 'door']])); f.on(X0, 0, 270, 0, () => wall(-Z1, -Z0, -1, [-m, ridge, eave], [[-0.6, 0.95, 5.3, 6.7, [2, 2]], [-2.5, 0.95, 5.3, 6.7, [2, 2]], [-3.6, 1.2, 1, 2.3, [2, 2]], [0.6, 1.2, 1, 2.3, [2, 2]]])); f.on(0, Z1, 180, 0, () => wall(-X1, -X0, -1, eave, [[-7, 0.9, 1.1, 2.2, [2, 1]]]));
  w.gable(s, SHINGLE, X0, X1, Z0, Z1, eave, ridge, TRIM, [true, true], over, undefined, TRIM); for (const x of [X0 - 0.33, X1 + 0.33]) for (const t of [0.02, 0.5, 0.98]) for (const q of sides) { const z = m + q * (m - Z0) * t, y = ridge - Math.abs(z - m) * r - 0.1; if (t < 0.1 && q > 0) continue; const i = x < 0 ? 0.42 : -0.42; p.beam(TRIM, [x, y - 0.03, z], [x + i, y - 0.03, z], 0.055).beam(TRIM, [x, y - 0.08, z], [x + i, y - 0.55, z], 0.045).beam(TRIM, [x + i, y, z], [x + i, y - 0.62, z], 0.05); }
  { const z = Z0 - over, y = eave - over * r; for (let x = X0 - 0.2; x < X1 + 0.3; x += 0.62) p.box(TRIM, x - 0.035, x + 0.035, y - 0.02, y + 0.1, z + 0.02, Z0 + 0.02); p.box(TRIM, X0 - 0.35, X1 + 0.35, y + 0.02, y + 0.15, z - 0.17, z - 0.03); for (const x of [X1 - 0.15, X0 + 0.15]) p.bent(TRIM, [[x, y + 0.04, z - 0.1], [x, y - 0.12, z - 0.02], [x, y - 0.2, Z0 - 0.07], [x, 3.24, Z0 - 0.07]], 0.045, 6); }
  // The long dormer with its two awnings.
  const D: P2 = [-3.1, 4.5], dz = -2.35, dy = eave + (dz - Z0) * r, dt = 7.4; f.on(0, dz, 0, 0, () => { wall(D[0], D[1], dy, dt, [[2.55, 1.65, 5.75, 6.85, [4, 2]], [-1.1, 1.65, 5.75, 6.85, [4, 2]]]); for (const x of D) p.box(TRIM, x - 0.09, x + 0.09, dy, dt, -0.05, 0.05); f.on(0, 0, 0, 0.7, () => { for (const x of [2.55, -1.1]) { cloth(p, [x + 1, 6.42, -0.02], [x - 1, 6.42, -0.02], [x - 1, 5.98, -0.72], [x + 1, 5.98, -0.72], 1); for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6, q = (t: number, e: number): P3 => [x + e, mix(6.44, 5.99, t), mix(-0.02, -0.73, t)]; p.face(AWN[(i + 1) % 4], q(a, 1), q(a, -1), q(b, -1), q(b, 1)); } p.face(AWN[1], [x + 1, 5.99, -0.73], [x - 1, 5.99, -0.73], [x - 1, 5.86, -0.74], [x + 1, 5.86, -0.74]); for (const e of sides) p.face(AWN[0], [x + e, 6.44, -0.02], [x + e, 5.99, -0.73], [x + e, 5.86, -0.74], [x + e, 5.95, -0.02]); } }); });
  { const back = 0.95, hb = ridge - (m - back) * r + 0.18, k = (hb - dt) / (back - dz), z0 = dz - 0.6, y0 = dt - 0.6 * k + 0.1, a = D[0] - 0.4, b = D[1] + 0.4; s.face(SHINGLE, [a, y0 + 0.1, z0], [a, hb + 0.05, back], [b, hb + 0.05, back], [b, y0 + 0.1, z0]); p.box(TRIM, a, b, y0 - 0.08, y0 + 0.09, z0 - 0.05, z0 + 0.04).face(TRIM, [a, y0, z0], [a, hb, back], [b, hb, back], [b, y0, z0]); for (const x of D) { p.face(CLAP, [x, dy, dz], [x, dt + 0.05, dz], [x, hb - 0.1, back]); const o = x < 0 ? a : b; p.face(TRIM, [o, y0 - 0.1, z0], [o, y0 + 0.1, z0], [o, hb + 0.06, back], [o, hb - 0.14, back]); } }
  // Cupola, weathervane and chimney.
  f.on(0.7, m, 0, 0, () => { p.box(CLAP, -0.7, 0.7, ridge - 0.7, ridge + 0.85, -0.7, 0.7, false); for (const x of [-0.72, 0.72]) for (const z of [-0.72, 0.72]) p.box(TRIM, x - 0.07, x + 0.07, ridge - 0.7, ridge + 0.85, z - 0.07, z + 0.07, false); w.gable(s, SHINGLE, -0.72, 0.72, -0.72, 0.72, ridge + 0.85, ridge + 1.35, TRIM, [true, true], 0.25); const y = ridge + 1.45; p.beam(IRON, [0, y, 0], [0, y + 1.15, 0], 0.018).beam(IRON, [-0.35, y + 0.42, 0], [0.35, y + 0.42, 0], 0.012).beam(IRON, [0, y + 0.42, -0.35], [0, y + 0.42, 0.35], 0.012).face(IRON, [-0.42, y + 0.8, 0], [-0.1, y + 0.72, 0], [0.4, y + 0.78, 0], [0.3, y + 0.86, 0], [-0.3, y + 0.86, 0]).face(IRON, [-0.05, y + 0.88, 0], [-0.02, y + 1.28, 0], [0.28, y + 0.9, 0]).face(IRON, [-0.09, y + 0.9, 0], [-0.07, y + 1.2, 0], [-0.3, y + 0.9, 0]); });
  p.box(0x93493a, 3.4, 4.1, ridge - 1, ridge + 0.95, m - 0.1, m + 0.6, false).box(0x6d3a30, 3.33, 4.17, ridge + 0.95, ridge + 1.1, m - 0.17, m + 0.67).box(0xc8c6bf, 3.32, 4.18, ridge - 0.25, ridge - 0.02, m - 0.18, m + 0.68);
  // The low rooms behind.
  f.on(5.8, 0, 90, 0, () => wall(Z1, 13.9, -1, 3, [[8.6, 1.1, 1, 2.2, [2, 1]], [11.8, 1.1, 1, 2.2, [2, 1]]])); f.on(-3.3, 0, 270, 0, () => wall(-13.9, -Z1, -1, 3, [[-9.5, 1.1, 1, 2.2, [2, 1]]])); f.on(0, 13.9, 180, 0, () => wall(-5.8, 3.3, -1, 3, [[-2, 1.05, 0, 2.1, 'door']])); p.box(TRIM, -3.6, 6.1, 3, 3.22, Z1, 14.2); s.face(SHINGLE, [-3.6, 3.23, 14.2], [-3.6, 3.7, Z1], [6.1, 3.7, Z1], [6.1, 3.23, 14.2]);
  for (const [x, z, y] of [[X0, Z0, eave], [X1, Z0, eave], [X0, Z1, eave], [X1, Z1, eave], [5.8, 13.9, 3], [-3.3, 13.9, 3]]) p.box(TRIM, x - 0.075, x + 0.075, -1, y, z - 0.075, z + 0.075, false);
  // The porch: a flat roof on white posts, lattice at the north end, the door under a striped canopy that reaches the kerb.
  const pz = -6.5, py = 2.75; p.box(TRIM, -9.1, 9, py, py + 0.34, pz - 0.35, Z0 + 0.1).face(0x5f5049, [-9, py + 0.355, pz - 0.25], [-9, py + 0.52, Z0], [8.9, py + 0.52, Z0], [8.9, py + 0.355, pz - 0.25]).box(0x9b9588, -9, 8.8, -1, 0.02, pz, Z0, false); for (const x of [8.6, 5.6, 2.6, -0.4, -3.3, -5.8, -8.8]) p.box(TRIM, x - 0.09, x + 0.09, 0, py, pz - 0.05, pz + 0.13, false);
  for (const [a, b] of [[8.5, 5.7], [5.5, 2.7], [2.5, -0.3], [-0.5, -3.2]]) { p.box(TRIM, b, a, 0.88, 0.95, pz, pz + 0.08); for (let x = b + 0.1; x < a; x += 0.16) p.strip(TRIM, x - 0.02, x + 0.02, 0.1, 0.88, pz + 0.02, pz + 0.06); f.on((a + b) / 2, pz - 0.2, 0, 0, () => { const e = (a - b) / 2 - 0.1; for (let i = 0; i < 5; i++) p.face(AWN[(i + 1) % 4], [-e, py - i * 0.07, -i * 0.12], [-e, py - (i + 1) * 0.07, -(i + 1) * 0.12], [e, py - (i + 1) * 0.07, -(i + 1) * 0.12], [e, py - i * 0.07, -i * 0.12]); }); }
  for (let i = 0; i < 17; i++) { const x = -8.75 + i * 0.18; if (x < -5.9) p.strip(TRIM, x - 0.02, x + 0.02, 0.1, py, pz + 0.02, pz + 0.05); } for (let i = 0; i < 15; i++) p.strip(TRIM, -8.8, -5.85, 0.2 + i * 0.18, 0.24 + i * 0.18, pz + 0.05, pz + 0.07);
  f.on(-4.55, 0, 0, 0, () => { const a = 0.95, z = -9.6, y = 2.35; cloth(p, [a, y + 1, pz + 0.2], [-a, y + 1, pz + 0.2], [-a, y + 0.32, pz - 1], [a, y + 0.32, pz - 1], 13); const arc = (t: number): P2 => [mix(a, -a, t), y + 0.12 + 0.24 * Math.sin(t * pi)]; for (let i = 0; i < 9; i++) { const [xa, ya] = arc(i / 9), [xb, yb] = arc((i + 1) / 9); p.face(AWN[i % 2 ? 1 : 0], [xa, ya, z], [xb, yb, z], [xb, yb, pz - 1], [xa, ya, pz - 1]).face(AWN[i % 2 ? 1 : 0], [xa, y - 0.2, z], [xa, ya, z], [xb, yb, z], [xb, y - 0.2, z]); } for (const e of sides) { for (const [h0, h1, c] of [[-0.2, -0.13, AWN[1]], [-0.13, -0.03, AWN[0]], [-0.03, 0.03, AWN[3]], [0.03, 0.13, AWN[0]]]) p.face(c, [e * a, y + h0, z], [e * a, y + h1, z], [e * a, y + h1, pz - 1], [e * a, y + h0, pz - 1]); for (const q of [z + 0.1, pz - 1.1]) { p.beam(TRIM, [e * a, -0.3, q], [e * a, y, q], 0.02).beam(TRIM, [e * (a - 0.24), -0.3, q], [e * (a - 0.24), y, q], 0.02); for (let i = 0; i < 8; i++) p.beam(TRIM, [e * (a - (i % 2 ? 0 : 0.24)), i * 0.29, q], [e * (a - (i % 2 ? 0.24 : 0)), (i + 1) * 0.29, q], 0.011, 0.011, 3); } } p.words([0.24, y - 0.1, z - 0.02], [-0.24, y - 0.1, z - 0.02], 0.24, NUMBER); p.glow = LAMP; p.box(0xffeccb, -0.12, 0.12, y - 0.02, y + 0.06, -8.2, -8); p.glow = DARK; });
  p.glow = LAMP; for (const x of [7, 4, 1, -2]) p.turned(0xffeccb, [[0.1, py - 0.02], [0.13, py - 0.12], [0, py - 0.2]], x, -4.9, 7); p.glow = DARK;
  // The sign of 1950 or so on its pole, both sides alike.
  f.on(-1.6, -5.3, 0, 0, () => { const c = 0x2f9c9a, y = 3.75; p.beam(c, [0, py + 0.3, 0.12], [0, y + 2.1, 0.12], 0.045, 0.045, 6); for (const e of sides) p.beam(0x55595a, [0, y + 1.9, 0.12], [e * 1.6, py + 0.4, 0.9], 0.008, 0.008, 3); const q: P2[] = [[0, -0.42], [0, 1.3], [-0.5, 1.5], [-1.2, 1.5], [-1.42, 1.34], [-1.42, 0.76], [-2.45, 0.7], [-2.45, 0.04], [-1.05, -0.02], [-0.6, -0.3]]; for (const e of sides) p.face(c, ...q.map(([z, h]): P3 => [e * 0.13, y + h, z])); for (let i = 0; i < q.length; i++) { const [a, b] = [q[i], q[(i + 1) % q.length]]; p.face(shade(c, 0.85), [-0.13, y + a[1], a[0]], [0.13, y + a[1], a[0]], [0.13, y + b[1], b[0]], [-0.13, y + b[1], b[0]]); }
    for (const e of sides) for (const [a, b, h, l, what] of [[-1.36, -0.06, 0.74, 0.55, ROANOKE], [-2.4, -0.05, 0.09, 0.57, TAVERN]] as [number, number, number, number, number[]][]) p.words([e * 0.14, y + h, e < 0 ? a : b], [e * 0.14, y + h, e < 0 ? b : a], l, what); p.glow = NEON; for (const h of [0.6, 0.2]) p.beam(0xe9f3ee, [0, y + h, -2.45], [0, y + h, -2.75], 0.025, 0.025, 5); p.glow = DARK; });
  // The terrace in the south: pergola, tables under green umbrellas.
  f.foot = null; pickets(w, [13.4, -7.4], [13.4, 2.4], 1.55); pickets(w, [9.2, -7.4], [13.4, -7.4], 1.55); pickets(w, [9.2, -9.2], [9.2, -7.4], 1.1); pickets(w, [-3.2, -9.2], [9.2, -9.2], 1.1); pickets(w, [-9.2, -9.2], [-6, -9.2], 1.1);
  f.on(11.3, -2.5, 0, 0, () => { for (const x of [-2, 1.95]) { for (const z of [-4.8, -1.6, 1.6, 4.8]) p.box(TRIM, x - 0.07, x + 0.07, -0.5, 2.6, z - 0.07, z + 0.07, false); p.box(TRIM, x - 0.05, x + 0.05, 2.6, 2.78, -5.2, 5.2); } for (const z of row(17, -4.9, 4.9)) p.box(TRIM, -2.4, 2.35, 2.78, 2.9, z - 0.03, z + 0.03); for (const [x, z] of [[-0.6, -3.4], [0.5, -0.3], [-0.5, 2.9]]) { p.turned(0xd9d6cc, [[0.03, 0], [0.03, 2.3]], x, z, 6).turned(0x2f7a63, [[1.35, 1.95], [0, 2.45]], x, z, 8, 'flat').turned(0xe6e3da, [[0.5, 0.7], [0.5, 0.74], [0, 0.745]], x, z, 12); for (const a of [0.4, 2.5, 4.6]) p.box(0xe6e3da, x + Math.cos(a) * 0.85 - 0.2, x + Math.cos(a) * 0.85 + 0.2, 0.4, 0.45, z + Math.sin(a) * 0.85 - 0.2, z + Math.sin(a) * 0.85 + 0.2).box(0xcfccc2, x + Math.cos(a) * 0.85 - 0.03, x + Math.cos(a) * 0.85 + 0.03, 0, 0.4, z + Math.sin(a) * 0.85 - 0.03, z + Math.sin(a) * 0.85 + 0.03, false); } }, true);
  // Rhododendrons and roses behind the fence, the rock border, the flagpole.
  const bloom = [0xc98a6a, 0xd99a78, 0x5b7a33, 0x4c6b2c, 0xb86a58, 0x6a8638], rose = [0xd8486a, 0xe8e0d8, 0x4c6b2c, 0x5b7a33, 0x3f5c28, 0xc23a50]; for (const [x, z, a, h, c, n] of [[1.3, -7.9, 1.35, 2.7, bloom, 74], [-1.2, -7.8, 1.1, 2.3, bloom, 54], [-7.3, -7.9, 1.3, 2, bloom, 56], [5.7, -8.2, 1.15, 1.75, [0x46642a, 0x3c5826, 0x54742f], 66], [8.2, -8.4, 0.8, 1.7, rose, 34], [3.6, -8.4, 0.7, 1.3, rose, 28], [-2.8, -8.5, 0.6, 1, rose, 22], [-10.6, -6.6, 1.3, 1.5, LEAF, 36]] as [number, number, number, number, number[], number][]) f.on(x, z, 0, 0, () => w.bush(0, 0, a, h, n, c, -0.1), true);
  for (const up of [0, 1]) for (let x = up ? 8 : 9.2; x > (up ? 1.6 : 0.2);) { const a = (up ? 0.24 : 0.32) + 0.26 * dice(), t = (9.2 - x) / 9; w.rock(x - a, -10 - Math.sin(t * pi) * 0.7 + up * 0.22 + (dice() - 0.5) * 0.12, dice() * 40 - 20, a * 1.08, 0.28 + 0.16 * dice(), (up ? 0.24 : 0.3) + 0.2 * dice(), one([0x8a7868, 0x9a8f82, 0x786c60]), up * 0.3); x -= a * (up ? 2.3 : 1.95); }
  f.on(POLE[0], POLE[1], 0, 0, () => p.turned(0xc9cdcf, [[0.09, -0.3], [0.045, 9.1]], 0, 0, 8).turned(0xd9b33c, [[0.02, 9.1], [0.09, 9.18], [0.09, 9.26], [0, 9.32]], 0, 0, 8), true);
  const o = w.done(); hoist(o, POLE); return o;
}
/** A flag near the top of a pole at a place of the model. */
function hoist(o: THREE.Object3D, [x, z]: P2) {
  const g = new THREE.PlaneGeometry(1.9, 1, 14, 5).translate(0.95, 0, 0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (FLAG[0] + 1 + uv.getX(i) * (FLAG[2] - 2)) / W, 1 - (FLAG[1] + 1 + (1 - uv.getY(i)) * (FLAG[3] - 2)) / H);
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(uv.count * 3).fill(1), 3)); const flag = new THREE.Mesh(g, (o.children[o.children.length - 1] as THREE.Mesh).material); flag.castShadow = true; flag.position.set(x, 8.4, z); o.userData.flag = flag; o.add(flag);
}
/** Puts a model on its ground, and its flag to the top of the pole there. */
function flagged(o: THREE.Object3D, land: Land, look: number) { settle(o, land, look); const f = o.userData.flag as THREE.Mesh, [x, z] = turned([f.position.x, f.position.z], look), y = land(o.position.x + x, o.position.z + z); if (y !== null) f.position.y = 8.4 + y - o.position.y; }
/** The flag swings around the pole and waves more the further out. */
function wave(o: THREE.Object3D, time: number) {
  const m = o.userData.flag as THREE.Mesh, p = m.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = (i % 15) / 14, y = 0.5 - Math.floor(i / 15) / 5; p.setXYZ(i, x * 1.82, y - 0.32 * x * x, (0.04 + 0.13 * x) * Math.sin(x * 7 - time * 4.6 + y * 0.8) * Math.min(1, x * 4)); }
  p.needsUpdate = true; m.geometry.computeVertexNormals(); m.rotation.y = 0.5 + 0.28 * Math.sin(time * 0.23);
}
const GUESTS: Stay[] = [[11.6, -5.3, 200, ['sitTalk', 'sitCup']], [10.1, -5.2, 160, ['sitCup', 'sit']], [12.5, -2.5, 230, ['sitCup', 'sitTalk']], [10.2, 1.1, 130, ['sitTalk', 'sit']], [6.4, -5.4, 0, ['drink', 'talk']], [5.4, -5.5, 60, ['drink', 'standL']], [-4.2, -10.5, 20, ['pockets', 'talk', 'text']], [-5.2, -10.8, 60, ['talk', 'standR']]];

/** Builds in metres of the map, east and south, and not in the numbers of a model that looks north. */
const mapped = (w: Works, { mid }: Site, make: () => void) => w.f.on(-mid[0], -mid[1], 0, 0, make);
/** Builds along a line, with its length: the frame stands in its middle, x along it. */
const span = (w: Works, a: P2, b: P2, make: (l: number) => void, y = 0, stands = false) => w.f.on((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0]) / rad, y, () => make(Math.hypot(b[0] - a[0], b[1] - a[1])), stands);

// ---- 78th Avenue SE, the main street of the town center: the planted strip in its middle, and two rows of shops. Outlines and names are those of the map;
// nobody has given away a picture of the fronts, so they are plain. The town shows sculptures here: on the plinths stand simple shapes of our own.
/** The middle of the street, which leans a little. */
const middle = (z: number) => 63.8 - (z - 876) * 0.0088, STRIP = [888.5, 953.5], PLINTHS = [895.45, 910.45, 925.45, 940.45];
/** The fronts of the long row, which looks west over its car park: which shop, from where to where. */
const FRONTS: [number, number, number][] = [[0, 771.6, 797.4], [1, 798.2, 812.5], [2, 813.5, 829.5], [3, 830.5, 841]];
function avenue() {
  const w = new Works(), { f, p } = w;
  mapped(w, TOWN, () => {
    // The strip: kerbs, earth, low plants, young trees. Narrow enough for the cars on both sides.
    f.foot = null; const half = 0.74, [z0, z1] = STRIP, curb = 0xc9c5ba, n = 14; for (let i = 0; i < n; i++) { const a = mix(z0, z1, i / n), b = mix(z0, z1, (i + 1) / n), at = (z: number, s: number, y: number): P3 => [middle(z) + s, y, z]; for (const s of sides) p.face(curb, at(a, s * half, -0.05), at(a, s * half, 0.17), at(b, s * half, 0.17), at(b, s * half, -0.05)).face(shade(curb, 1.06), at(a, s * half, 0.17), at(a, s * (half - 0.16), 0.17), at(b, s * (half - 0.16), 0.17), at(b, s * half, 0.17)); p.face(i % 2 ? 0x4c4433 : 0x544a36, at(a, 0.16 - half, 0.14), at(a, half - 0.16, 0.14), at(b, half - 0.16, 0.14), at(b, 0.16 - half, 0.14)); }
    for (const [z, s] of [[z0, -1], [z1, 1]]) f.on(middle(z), z, 0, 0, () => { for (let i = 0; i < 6; i++) { const a = (i / 6) * pi, b = ((i + 1) / 6) * pi, at = (e: number, y: number, r = half): P3 => [Math.cos(e) * r, y, Math.sin(e) * r * s]; p.face(curb, at(a, -0.05), at(a, 0.17), at(b, 0.17), at(b, -0.05)).face(shade(curb, 1.06), at(a, 0.17), at(b, 0.17), [0, 0.17, 0]); } }, true);
    const blooms = [[0x5d7a34, 0x6f8c3c, 0x4c6b2c], [0x8a6a9a, 0x5d7a34, 0x9a7cae], [0xc9a23c, 0x5d7a34, 0x6f8c3c], [0x47602c, 0x3f5a2a, 0x5b7a33]];
    for (let z = z0 + 3.2, i = 0; z < z1 - 1; z += 7.5, i++) w.tree(middle(z), z, 6.2 + 0.9 * dice(), 1.5 + 0.25 * dice(), [[0x5a7a30, 0x4b6a2b, 0x6a8a38, 0x7c8f3a], [0x4b6a2b, 0x5a7a30, 0x41602a, 0x8a8a3a]][i % 2]);
    for (let z = z0 + 0.8, i = 0; z < z1 - 0.4; z += 1.25, i++) if (!PLINTHS.some((q) => Math.abs(q - z) < 0.75)) w.tuft(middle(z) + (dice() - 0.5) * 0.3, z, 0.34 + 0.14 * dice(), 0.42 + 0.26 * dice(), blooms[Math.floor(i / 6) % 4]);
    PLINTHS.forEach((z, i) => f.on(middle(z), z, 0, 0, () => { // A ball on a bent leaf, three stacked stones, a ring, a twisted column.
      p.box(0xc4bfb3, -0.42, 0.42, -0.2, 0.62, -0.42, 0.42, false).box(0xd2cdc1, -0.46, 0.46, 0.62, 0.7, -0.46, 0.46); const y = 0.7, bronze = 0x6e5a3e, m = (c: number, l: P2[], k = 12) => p.turned(c, l, 0, 0, k);
      if (i === 0) { m(bronze, row(9, -pi / 2, pi / 2).map((a): P2 => [Math.max(0.001, Math.cos(a) * 0.36), y + 0.86 + Math.sin(a) * 0.36])); for (const s of sides) p.bent(0x4f6f68, [[s * 0.34, y, 0], [s * 0.42, y + 0.4, 0], [s * 0.36, y + 0.8, 0]], 0.05, 6); }
      if (i === 1) for (const [h, r, a] of [[0, 0.36, 10], [0.42, 0.29, 60], [0.78, 0.22, 130]]) w.rock(0.03 * a / 60, 0, a, r, r * 0.8, r * 1.15, 0x8d8b86, y + h);
      if (i === 2) p.bent(0xa84a34, row(17, -pi / 2, pi * 1.5).map((a): P3 => [0, y + 0.68 + Math.sin(a) * 0.6, Math.cos(a) * 0.6]), 0.075, 7);
      if (i === 3) for (let k = 0; k < 9; k++) f.on(0, 0, k * 11, y + k * 0.17, () => p.box(k % 2 ? 0x5e8b94 : 0x4e7780, -0.2, 0.2, 0, 0.165, -0.2, 0.2));
    }, true));
    // Benches, lamps and bins along both pavements.
    for (const [z, s] of [[893, -1], [921, -1], [949, -1], [893, 1], [935, 1], [777, 1], [856, -1]]) w.bench(middle(z) + s * 9.3, z, s < 0 ? 90 : 270, 1.8, 0x7a5a3e); for (const [z, s] of [[771.5, 1], [800.8, 1], [884, -1], [907, 1], [907, -1], [931, -1], [952, 1]]) w.lantern(middle(z) + s * 6.4, z, s < 0 ? 90 : 270, 4.4); for (const [z, s] of [[895.4, -1], [774.6, 1], [937.4, 1]]) w.litter(middle(z) + s * 9.2, z);
    corner(w); books(w);
  });
  return w.done();
}
/** The house at the corner of SE 30th Street: a dry cleaner and a florist under a flat roof. */
function corner(w: Works) {
  const { f, p } = w, c = 0xb9ab97, low = 0x8a5a48, top = 4.6, x0 = 75.3, x1 = 95.2, look = { frame: 0x2b2f31, deep: 0.2 }; f.foot = f.to(77, 785);
  const wall = (x: number, z: number, way: number, a: number, b: number, gaps: Gap[] = []) => f.on(x, z, way, 0, () => { w.wall(p, c, a, b, 0.55, top, gaps, look); w.wall(p, low, a, b, -1.2, 0.55, gaps.map(([x, w_, , , n]): Gap => [x, w_, n === 'door' ? 0 : 0.5, 0.55, 'hole'])); });
  const row1: Gap[] = [[-780.6, 3.2, 0.55, 2.95, 'shop'], [-783.6, 1.1, 0.55, 2.95, 'shop'], [-787.4, 3.4, 0.55, 2.95, 'shop'], [-791.4, 3.2, 0.55, 2.95, 'shop'], [-794, 1.1, 0.55, 2.95, 'shop'], [-796.4, 2.6, 0.55, 2.95, 'shop']];
  wall(x0, 0, 270, -798, -778.4, row1); wall(x0 + 0.7, 0, 270, -778.4, -769.4, [[-773.6, 5, 0.55, 2.95, 'shop']]); wall(0, 769.4, 0, x0 + 0.7, 85.4, [[80.2, 4, 0.55, 2.95, 'shop']]); wall(85.4, 0, 90, 769.4, 778.2); wall(0, 778.2, 0, 85.4, x1); wall(x1, 0, 90, 778.2, 798); wall(0, 798, 180, -x1, -x0, [[-78.6, 2.4, 0.55, 2.95, 'shop']]); p.box(c, x0, x0 + 0.72, -1.2, top, 778.38, 778.42, false);
  p.box(0x6f6e69, x0 + 0.3, x1 - 0.3, 4.05, 4.15, 778.5, 797.7).box(0x6f6e69, x0 + 1, 85.1, 4.05, 4.15, 769.7, 778.6); const cap = (a: number, b: number, d: number, e: number) => p.box(0x5a5147, a - 0.08, b + 0.08, top, top + 0.12, d - 0.08, e + 0.08); cap(x0, x0 + 0.3, 778.4, 798); cap(x0 + 0.7, x0 + 1, 769.4, 778.4); cap(x0 + 0.7, 85.4, 769.4, 769.7); cap(85.1, 85.4, 769.4, 778.2); cap(85.4, x1, 778.2, 778.5); cap(x1 - 0.3, x1, 778.2, 798); cap(x0, x1, 797.7, 798); for (const [x, z] of [[82, 788], [89, 792], [90, 784]]) p.box(0xa9aca9, x - 0.9, x + 0.9, 4.15, 5.15, z - 0.7, z + 0.7);
  // Cloth over the windows, a board with the name over each door.
  f.on(x0, 0, 270, 0, () => { for (const [a, b, green] of [[-785, -778.7, 0], [-797.8, -785.6, 1]]) { const k = green ? 0x3d5f48 : 0x33425c; p.face(k, [a, 3.35, -0.04], [a, 2.85, -1.05], [b, 2.85, -1.05], [b, 3.35, -0.04]).face(shade(k, 0.8), [a, 2.85, -1.05], [a, 2.62, -1.06], [b, 2.62, -1.06], [b, 2.85, -1.05]); for (const e of [a, b]) p.face(shade(k, 0.9), [e, 3.35, -0.04], [e, 2.85, -1.05], [e, 2.62, -1.06], [e, 2.7, -0.04]); } for (const [m, i, l] of [[-781.8, 5, 4.6], [-791.6, 4, 5.2]]) { p.box(0x2c2f30, m - l / 2 - 0.06, m + l / 2 + 0.06, 3.5, 4.24, -0.1, 0); p.words([m + l / 2, 3.55, -0.11], [m - l / 2, 3.55, -0.11], 0.64, shopSign(i)); } p.glow = LAMP; for (const x of [-783.6, -794]) p.box(0xfff0d0, x - 0.3, x + 0.3, 2.58, 2.62, -0.7, -0.5); p.glow = DARK; });
  // Buckets of flowers on steps before the florist's window.
  const flowers = [0xd8486a, 0xe8872c, 0xf0b63a, 0xb04a9a, 0xf2efe6, 0x5f7d33, 0x4d6b2c]; for (const z of [787.4, 791.4]) f.on(x0 - 0.75, z, 270, 0, () => { for (const [i, y] of [[0, 0.22], [1, 0.46]]) { p.box(0x7b6248, -1.3, 1.3, y - 0.05, y, 0.1 + i * 0.32 - 0.16, 0.1 + i * 0.32 + 0.16); for (let k = 0; k < 6; k++) { const x = -1.1 + k * 0.44, o = 0.1 + i * 0.32, c = flowers[(k * 3 + i) % 5]; p.turned(0x8f9a9c, [[0.1, y], [0.13, y + 0.24]], x, o, 7); p.leaves(7, 0.13, [c, c, 0x5f7d33], () => [[x + (dice() - 0.5) * 0.28, y + 0.3 + 0.18 * dice(), o + (dice() - 0.5) * 0.26], [0, 0.8, -0.6]]); } } }, true);
}
/** The long row with the book shop: one storey, a covered walk on posts, a flat pale roof. */
function books(w: Works) {
  const { f, p } = w, c = 0xcfc4b0, X = 128.9, XE = 161, top = 4.9, trim = 0x4d5b55, brick = 0x94604c; f.foot = (_x, z) => [125.5 - TOWN.mid[0], z];
  f.on(X, 0, 270, 0, () => {
    const gaps: Gap[] = []; for (const [shop, a, b] of FRONTS) { const room = shop ? 'shop' : 'books', l = b - a, n = Math.max(1, Math.round((l - 1.6) / 4.2)), door = -(a + l * 0.62); for (let i = 0; i < n; i++) { const m = -(a + 0.9 + ((i + 0.5) * (l - 1.8)) / n), wide = (l - 1.8) / n - 0.7; if (Math.abs(m - door) < wide / 2 + 0.9) { gaps.push([door, 1.7, 0.02, 2.75, room]); const l0 = m - wide / 2, r0 = m + wide / 2, dl = door - 1.05, dr = door + 1.05; if (dl - l0 > 0.7) gaps.push([(l0 + dl) / 2, dl - l0, 0.5, 2.75, room]); if (r0 - dr > 0.7) gaps.push([(dr + r0) / 2, r0 - dr, 0.5, 2.75, room]); } else gaps.push([m, wide, 0.5, 2.75, room]); } }
    w.wall(p, brick, -841.6, -771.1, -1.5, 3.15, gaps, { frame: 0x2f3335, deep: 0.16 }); w.wall(p, c, -841.6, -771.1, 3.15, top, []);
    for (const [i, a, b] of FRONTS) { const m = -(a + b) / 2, l = [5.6, 6.2, 6, 4.6][i]; p.box(0x2c2f30, m - l / 2 - 0.07, m + l / 2 + 0.07, 3.72, 4.62, -2.98, -2.84); p.words([m + l / 2, 3.79, -2.99], [m - l / 2, 3.79, -2.99], 0.76, shopSign(i)); }
  });
  f.on(0, 771.1, 0, 0, () => w.wall(p, c, X, XE, -1.5, top)); f.on(XE, 0, 90, 0, () => w.wall(p, shade(c, 0.95), 771.1, 841.6, -1.5, top, [780, 792, 806, 820, 834].map((z): Gap => [z, 1.1, 0, 2.1, 'door']))); f.on(0, 841.6, 180, 0, () => w.wall(p, c, -XE, -X, -1.5, top));
  p.box(0xdad9d3, X + 0.3, XE - 0.3, 4.4, 4.5, 771.4, 841.3); const cap = (a: number, b: number, d: number, e: number) => p.box(trim, a - 0.06, b + 0.06, top, top + 0.12, d - 0.06, e + 0.06); cap(X, X + 0.3, 771.1, 841.6); cap(XE - 0.3, XE, 771.1, 841.6); cap(X, XE, 771.1, 771.4); cap(X, XE, 841.3, 841.6); for (const [x, z] of [[138, 779], [147, 788], [140, 803], [150, 812], [139, 826], [149, 834]]) p.box(0xb3b6b3, x - 1.1, x + 1.1, 4.5, 5.6, z - 0.8, z + 0.8);
  // The covered walk: slab, posts, a deep band that carries the names, lamps under it.
  for (let z = 771.1; z < 841; z += 7.05) p.box(0xa9a59a, 126, X, -0.8, 0.02, z, z + 7.05, false); for (let i = 0; i < 17; i++) { const z = 771.6 + i * 4.34; p.box(brick, 126.25, 126.7, 0, 0.9, z - 0.22, z + 0.22, false).box(0xe2dccc, 126.36, 126.59, 0.9, 3.2, z - 0.115, z + 0.115, false); }
  for (let z = 771.1; z < 841; z += 7.05) p.box(0xe2dccc, 126.24, X, 3.15, 3.3, z, z + 7.05).box(trim, 126, 126.24, 3.1, 4.75, z, z + 7.05).box(0x5b5f5b, 126.2, X, 4.4, 4.5, z, z + 7.05); for (const z of [771.1, 841.6]) p.box(trim, 126.02, X, 3.1, 4.74, z - 0.1, z + 0.1);
  p.glow = LAMP; for (let z = 774; z < 841; z += 4.34) p.box(0xfff0d0, 127.3, 127.75, 3.11, 3.15, z - 0.22, z + 0.22); p.glow = DARK;
  // Before the shops: tables of the cafe, planters, a rack of books.
  for (const z of [801.4, 804.6, 809.4]) { p.turned(0x2f3234, [[0.2, 0.03], [0.03, 0.08], [0.03, 0.7], [0.32, 0.72], [0.32, 0.75], [0, 0.755]], 127.5, z, 9); for (const s of sides) p.box(0x2f3234, 127.32, 127.68, 0.42, 0.46, z + s * 0.62 - 0.18, z + s * 0.62 + 0.18).box(0x2f3234, 127.32, 127.68, 0.46, 0.86, z + s * 0.8 - 0.02, z + s * 0.8 + 0.02).box(0x2f3234, 127.36, 127.64, 0.02, 0.42, z + s * 0.62 - 0.14, z + s * 0.62 + 0.14, false); } for (const z of [779.6, 797.4, 813, 830]) f.on(126.9, z, 0, 0.02, () => { p.turned(0x8a6a52, [[0.24, 0], [0.34, 0.5], [0.28, 0.5], [0, 0.44]], 0, 0, 9); w.bush(0, 0, 0.36, 0.6, 18, [0x5a7a30, 0x4b6a2b, 0xb8543a], 0.42); });
  f.on(128.3, 785.6, 270, 0, () => { for (let k = 0; k < 2; k++) for (let i = 0; i < 16; i++) p.box(one([0x8a3a34, 0x33506e, 0xc9b26a, 0x4a6a4c, 0xd9d2c0, 0x6a4a6e]), -0.8 + i * 0.1, -0.72 + i * 0.1, 0.46 + k * 0.34, 0.66 + k * 0.34, -0.06 + k * 0.14, 0.1 + k * 0.14); for (const k of [0, 1]) p.box(0x6e543c, -0.86, 0.86, 0.42 + k * 0.34, 0.46 + k * 0.34, -0.1 + k * 0.14, 0.14 + k * 0.14); for (const s of sides) p.box(0x6e543c, s * 0.86 - 0.03, s * 0.86 + 0.03, 0.02, 1.05, -0.1, 0.3); });
}
const town = (x: number, z: number, way: number, ways: Doing[], up?: number): Stay => [x - TOWN.mid[0], z - TOWN.mid[1], way, ways, up], SHOPPERS: Stay[] = [town(54.2, 893, 90, ['sitCup', 'sit']), town(54.1, 921.4, 90, ['sitText', 'sit']), town(72.7, 893.3, 270, ['sitTalk', 'sit']), town(72.7, 892.5, 270, ['sitCup', 'sitText']), town(73.2, 783.6, 90, ['stroll', 'read']), town(73.6, 790.6, 60, ['hip', 'sell', 'standL']), town(73, 792.4, 300, ['talk', 'offer']), town(125.4, 786, 90, ['read', 'standR']), town(127.4, 788.4, 300, ['talk', 'pockets'], 0.02), town(127.5, 800.78, 180, ['sitCup', 'sitTalk'], 0.05), town(127.5, 802.02, 0, ['sitTalk', 'sit'], 0.05), town(127.5, 810.02, 0, ['sitText', 'sitCup'], 0.05), town(71.4, 914, 270, ['snap', 'standR']), town(56, 929, 95, ['snap', 'pockets'])];

// ---- Mercerdale Park: the big lawn south of the town with its loop path (both drawn by the map), and what stands around it: the plaza in the northeast with
// its open roof, the skate park, the playground with the train, the stairs into the wood, and tents of a market. All places are those of the map and of a free picture from the air.
const SKATE = [-93.2, -71.2, 1055.9, 1089.2], PLAY: P2[] = [[14, 1102.8], [11.9, 1102.8], [6.6, 1104.6], [4.8, 1105.8], [3.6, 1107], [2.7, 1109], [2.3, 1111.1], [3, 1113.9], [4.9, 1116.5], [7.8, 1118.3], [9.5, 1119.1], [9.5, 1121.3], [9.3, 1126.2], [11.7, 1126.6], [13.8, 1126.6], [16.7, 1126.2], [19.4, 1125.3], [21.5, 1124.2], [23.6, 1122.5], [25.3, 1121.1], [27.3, 1119.4], [29, 1117.3], [30.3, 1115.6], [28.4, 1114.6], [29.1, 1112.8], [24.8, 1111], [25.1, 1109.5], [24.9, 1107.2], [24.3, 1105.1], [23.2, 1103.2], [21.1, 1101.3], [18.6, 1100.2], [16, 1099.8], [13.5, 1100]];
const CLIMB: P2[] = [[-85.3, 969.6], [-93, 963.4], [-102.5, 957.3], [-108.1, 954.7], [-114.7, 956.9], [-119.6, 957.3], [-123.2, 954.3], [-126.6, 953], [-130.8, 956.4], [-136.1, 962.6], [-144, 970.7], [-149.7, 979.6]], TENTS = [-24, -18.5, -13, -7.5, -2], STAFF: P2 = [-65, 977];
function lawn() {
  const w = new Works(), { f, p } = w;
  mapped(w, LAWN, () => { plaza(w); skate(w); play(w); f.foot = null;
    // The stairs up the slope: beams beside the steps of the map, posts and a rail of timber.
    for (let i = 1; i < CLIMB.length; i++) { const a = CLIMB[i - 1], b = CLIMB[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, n = Math.max(1, Math.round(l / 3.1)); for (const s of sides) { const at = (t: number, y: number): P3 => [mix(a[0], b[0], t) + nx * s * 1.4, y, mix(a[1], b[1], t) + nz * s * 1.4]; for (let k = 0; k < n; k++) { const [t, e] = [k / n, (k + 1) / n]; p.beam(0x6e5a42, at(t, 0.1), at(e, 0.1), 0.15).beam(0x80694c, at(t, 1), at(e, 1), 0.06); p.face(0x80694c, at(t, 0.52), at(t, 0.61), at(e, 0.61), at(e, 0.52)); f.on(at(t, 0)[0], at(t, 0)[2], 0, 0, () => p.box(0x6e5a42, -0.06, 0.06, -0.3, 1.06, -0.06, 0.06, false), true); } } }
    // Along the loop: benches, lamps, bins. The market of the summer Sundays.
    for (const [x, z, a] of [[-20, 989.4, 180], [12, 984.6, 180], [-51.6, 1006, 90], [-59, 1031, 60], [41.4, 1036, 270], [22, 1083, 315], [-59.4, 1071, 20]]) w.bench(x, z, a, 1.8, 0x6b5642); for (const [x, z, a] of [[37.5, 990.6, 225], [4, 988.6, 0], [-34.6, 988, 0], [-55.4, 1017, 90], [-67.6, 1052, 90], [43.4, 1046, 270], [30, 1072, 315], [1.2, 1096.4, 200]]) w.lantern(x, z, a, 4.4); w.litter(17, 985.4); w.litter(-61.6, 1069.6); w.litter(2, 1101.6);
    TENTS.forEach((x, i) => f.on(x, 978.6, 0, 0, () => { for (const a of sides) for (const b of sides) p.box(0xd8dad8, a * 1.42 - 0.03, a * 1.42 + 0.03, -0.1, 2.2, b * 1.42 - 0.03, b * 1.42 + 0.03, false); const c = [0xf3f2ec, 0xf3f2ec, 0x4b7a63, 0xf3f2ec, 0xc9853c][i], q: P2[] = [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]; q.forEach(([a, b], k) => { const [d, e] = q[(k + 1) % 4]; p.face(c, [a, 2.3, b], [0, 3.1, 0], [d, 2.3, e]).face(shade(c, 0.93), [a, 2.02, b], [a, 2.3, b], [d, 2.3, e], [d, 2.02, e]); });
      p.box(0xe9e6da, -1.3, 1.3, 0.3, 0.78, 0.7, 1.35).box(0x8a6d4c, -1.3, 1.3, 0.78, 0.82, 0.68, 1.37); const goods = [[0xc23a2c, 0xe0a030, 0x5f8a34], [0xe8872c, 0xd8486a, 0xf0b63a], [0x7a4a8a, 0x5f8a34, 0xd8d0a0], [0xb87a3c, 0xd9b06a, 0x9a5a30], [0xe0c23c, 0xc23a2c, 0x4d6b2c]][i]; for (let k = 0; k < 5; k++) { const m = -1.05 + k * 0.52; p.box(0x9a7a52, m - 0.22, m + 0.22, 0.82, 0.92, 0.78, 1.26); p.leaves(8, 0.1, [goods[k % 3], goods[k % 3], shade(goods[k % 3], 0.85)], () => [[m + (dice() - 0.5) * 0.36, 0.95 + 0.05 * dice(), 1.02 + (dice() - 0.5) * 0.4], [0, 0.9, 0.4]]); } }, true));
    f.on(...STAFF, 0, 0, () => p.turned(0xc9cdcf, [[0.09, -0.3], [0.045, 9.1]], 0, 0, 8).turned(0xd9b33c, [[0.02, 9.1], [0.09, 9.18], [0.09, 9.26], [0, 9.32]], 0, 0, 8), true); w.board(46.6, 983.6, 45, DALE);
  });
  const o = w.done(); hoist(o, [STAFF[0] - LAWN.mid[0], STAFF[1] - LAWN.mid[1]]); return o;
}
/** The plaza at the corner of the town: warm slabs, the open roof over its tables, the rail beside the six steps. */
function plaza(w: Works) {
  const { f, p } = w; f.foot = null; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const a = 9 + i * 2.9, b = 987.8 + j * 2.9; if (i + j < 2 || (i < 3 && j > 6)) continue; p.face(shade(0xb9a183, 0.9 + 0.16 * dice()), [a + 0.02, 0.05, b + 0.02], [a + 0.02, 0.05, b + 2.88], [a + 2.88, 0.05, b + 2.88], [a + 2.88, 0.05, b + 0.02]); }
  f.on(13, 1007.15, 45, 0, () => { // The open roof, 12 m by 3.7 m.
    const wood = 0x7a5c40; for (const x of [-5.2, -1.75, 1.75, 5.2]) { for (const s of sides) p.box(0x8f8a80, x - 0.2, x + 0.2, -0.4, 0.6, s * 1.35 - 0.2, s * 1.35 + 0.2, false).box(wood, x - 0.09, x + 0.09, 0.6, 2.7, s * 1.35 - 0.09, s * 1.35 + 0.09, false).beam(wood, [x, 2.1, s * 1.35], [x + (x < 0 ? 0.6 : -0.6), 2.68, s * 1.35], 0.05); p.box(wood, x - 0.07, x + 0.07, 2.86, 3.02, -1.7, 1.7).beam(wood, [x, 2.9, -1.7], [x, 3.6, 0], 0.07).beam(wood, [x, 2.9, 1.7], [x, 3.6, 0], 0.07); } for (const s of sides) p.box(wood, -6, 6, 2.7, 2.88, s * 1.35 - 0.08, s * 1.35 + 0.08).face(0x4c6a5e, [-6.05, 2.86, s * 1.95], [-6.05, 3.68, 0], [6.05, 3.68, 0], [6.05, 2.86, s * 1.95]).face(wood, [-6.05, 2.8, s * 1.93], [-6.05, 3.62, 0], [6.05, 3.62, 0], [6.05, 2.8, s * 1.93]).box(0x3d574d, -6.08, 6.08, 2.78, 2.9, s * 1.95 - 0.05, s * 1.95 + 0.05); p.box(0x3d574d, -6.08, 6.08, 3.64, 3.74, -0.09, 0.09); for (const x of [-3.4, 0, 3.4]) p.beam(wood, [x, 2.5, 0], [x, 3.6, 0], 0.015); p.glow = LAMP; for (const x of [-3.4, 0, 3.4]) p.box(0xfff0d0, x - 0.5, x + 0.5, 2.42, 2.52, -0.09, 0.09); p.glow = DARK; f.held = true; w.table(-3.4, 0, 0, 0x7f7460); w.table(3.4, 0, 0, 0x7f7460); f.held = false;
  }, true);
  const n = Math.hypot(5.7, 5.8), ux = 5.7 / n, uz = -5.8 / n; f.foot = null; for (const s of sides) { const at = (t: number, y: number): P3 => [39.3 + 5.7 * t - uz * s * 1.6, y, 993 - 5.8 * t + ux * s * 1.6]; p.beam(IRON, at(0.1, 0.95), at(0.95, 0.95), 0.025, 0.025, 6).beam(IRON, at(0.1, 0.5), at(0.95, 0.5), 0.016); for (const t of [0.1, 0.52, 0.95]) p.beam(IRON, at(t, -0.2), at(t, 0.95), 0.022); }
}
/** The skate park: a slab of pale concrete with quarter pipes at its ends, a table in the middle, a ledge, banks and rails. */
function skate(w: Works) {
  const { f, p } = w, [x0, x1, z0, z1] = SKATE, c = 0xc3c0b6, edge = 0x8c9294; f.foot = null;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) { const a = mix(x0, x1, i / 5), b = mix(x0, x1, (i + 1) / 5), d = mix(z0, z1, j / 7), e = mix(z0, z1, (j + 1) / 7); p.face(shade(c, 0.93 + 0.12 * dice()), [a + 0.015, 0.07, d + 0.015], [a + 0.015, 0.07, e - 0.015], [b - 0.015, 0.07, e - 0.015], [b - 0.015, 0.07, d + 0.015]); }
  f.foot = f.to(-82, 1072); f.held = true; const y = 0.12;
  /** A quarter pipe that rises towards -z. */
  const pipe = (x: number, z: number, look: number, wide: number, high: number) => f.on(x, z, look, y, () => { const h = wide / 2, r = high * 1.5, q = (t: number): P2 => [-Math.sin(t * 1.17) * r, r - Math.cos(t * 1.17) * r]; const k = high / q(1)[1], pts = row(8, 0, 1).map(q).map(([a, b]): P2 => [a, b * k]), [ez, ey] = pts[7]; for (let i = 1; i < 8; i++) { const [a, b] = pts[i - 1], [d, e] = pts[i]; p.soft(shade(c, 0.98), [[-h, b, a], [h, b, a], [h, e, d], [-h, e, d]], [0, 0, 1, 1].map((u): P3 => { const t = ((i - 1 + u) / 7) * 1.17; return [0, Math.cos(t), Math.sin(t)]; }), [[PLAIN[0] / W, 1 - PLAIN[1] / H], [(PLAIN[0] + 200) / W, 1 - PLAIN[1] / H], [(PLAIN[0] + 200) / W, 1 - (PLAIN[1] + 12) / H], [PLAIN[0] / W, 1 - (PLAIN[1] + 12) / H]]); for (const s of sides) p.face(shade(c, 0.8), [s * h, -0.4, a], [s * h, b, a], [s * h, e, d], [s * h, -0.4, d]); } p.box(shade(c, 0.95), -h, h, -0.6, ey, ez - 1.5, ez, false).beam(0xb9bec0, [-h, ey + 0.02, ez], [h, ey + 0.02, ez], 0.035, 0.035, 6); for (const x of [-h, h]) p.beam(edge, [x, ey, ez - 1.45], [x, ey + 1.05, ez - 1.45], 0.03); for (const u of [0.55, 1.05]) p.beam(edge, [-h, ey + u, ez - 1.45], [h, ey + u, ez - 1.45], 0.024); });
  pipe(-85.2, 1060.2, 0, 11, 1.25); pipe(-78.6, 1085, 180, 12, 1.1); pipe(-89.4, 1080.4, 235, 5, 0.9);
  // The table with a bank on each side and a ledge along it.
  f.on(-82.6, 1072.4, 8, y, () => { const h = 2.1, t = 0.62; p.face(shade(c, 1.04), [-h, t, -1.5], [-h, t, 1.5], [h, t, 1.5], [h, t, -1.5]); for (const s of sides) { p.face(shade(c, 0.96), [-h, 0, s * 4], [-h, t, s * 1.5], [h, t, s * 1.5], [h, 0, s * 4]).face(shade(c, 0.84), [s * h, -0.3, -4], [s * h, 0, -4], [s * h, t, -1.5], [s * h, t, 1.5], [s * h, 0, 4], [s * h, -0.3, 4]).beam(0xb9bec0, [-h, t + 0.01, s * 1.5], [h, t + 0.01, s * 1.5], 0.025); } p.box(0xa8a49a, h - 0.55, h - 0.1, t - 0.1, t + 0.38, -1.7, 1.7).beam(0xb9bec0, [h - 0.55, t + 0.38, -1.7], [h - 0.55, t + 0.38, 1.7], 0.025); });
  f.on(-75.2, 1068.6, 12, y, () => p.box(0xa8a49a, -0.4, 0.4, -0.3, 0.42, -2.6, 2.6, false).beam(0xb9bec0, [-0.4, 0.42, -2.6], [-0.4, 0.42, 2.6], 0.025).beam(0xb9bec0, [0.4, 0.42, -2.6], [0.4, 0.42, 2.6], 0.025)); f.on(-89, 1069.6, -10, y, () => { p.beam(0x9aa1a4, [0, 0.4, -2.6], [0, 0.4, 2.6], 0.04, 0.04, 6); for (const z of [-2.3, 0, 2.3]) p.box(0x9aa1a4, -0.03, 0.03, -0.1, 0.4, z - 0.03, z + 0.03, false); });
  // A low pyramid.
  f.on(-76, 1077.6, 0, y, () => { const h = 0.55; for (let k = 0; k < 4; k++) f.on(0, 0, k * 90, 0, () => p.face(shade(c, 0.9 + k * 0.05), [-2.1, 0, -2.1], [-0.6, h, -0.6], [0.6, h, -0.6], [2.1, 0, -2.1])); p.face(shade(c, 1.05), [-0.6, h, -0.6], [-0.6, h, 0.6], [0.6, h, 0.6], [0.6, h, -0.6]); }); f.held = false; f.foot = null;
  for (const [x, z, a] of [[-69.4, 1066, 270], [-69.4, 1074, 270]]) w.bench(x, z, a, 2, 0x8a8f8c); w.lantern(-70, 1057, 270, 5.2); w.lantern(-94.4, 1087, 60, 5.2);
}
/** A wheel in the plane of x and y. */
function wheel(p: Pile, x: number, y: number, z: number, r: number, c: number) { const n = 12, at = (i: number, k: number, d: number): P3 => [x + Math.cos((i / n) * tau) * r * k, y + Math.sin((i / n) * tau) * r * k, z + d]; p.beam(c, [x, y, z - 0.06], [x, y, z + 0.06], r, r, n); for (const d of [-0.06, 0.06]) { p.face(shade(c, 1.3), ...row(n + 1, 0, n).slice(0, n).map((i) => at(i, 0.98, d))); p.face(0xd9b33c, ...row(n + 1, 0, n).slice(0, n).map((i) => at(i, 0.3, d * 1.15))); } }
/** The playground: warm rubber with rails set into it, a train of timber to climb on, a tower on green turf, swings, monkey bars, and seats of concrete in arcs. */
function play(w: Works) {
  const { f, p } = w, warm = 0xb9774a, mid: P2 = [16, 1112.5]; f.foot = null;
  const half = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], cut = (a: P2, b: P2, c: P2) => { const [i, j, k] = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1])], l = Math.max(i, j, k); if (l < 4.5) p.face(warm, [a[0], 0.06, a[1]], [b[0], 0.06, b[1]], [c[0], 0.06, c[1]]); else if (l === i) { const m = half(a, b); cut(a, m, c); cut(m, b, c); } else if (l === j) { const m = half(b, c); cut(a, b, m); cut(a, m, c); } else { const m = half(c, a); cut(a, b, m); cut(m, b, c); } };
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(PLAY.map(([x, z]) => new THREE.Vector2(x, z)), [])) cut(PLAY[i], PLAY[j], PLAY[k]); PLAY.forEach((a, i) => { const b = PLAY[(i + 1) % PLAY.length]; span(w, a, b, (l) => p.box(0xbdb8ac, -l / 2, l / 2, -0.2, 0.12, -0.12, 0.12, false)); });
  const patch = (c: number, x: number, z: number, a: number, b: number, y: number, n = 16) => { const at = (i: number, k: number): P3 => { const e = (i / n) * tau; return [x + Math.cos(e) * a * k * (1 + 0.08 * Math.sin(e * 3)), y, z + Math.sin(e) * b * k * (1 + 0.08 * Math.cos(e * 2))]; }; for (let i = 0; i < n; i++) p.face(c, [x, y, z], at(i, 0.5), at(i + 1, 0.5)).face(c, at(i, 0.5), at(i, 1), at(i + 1, 1), at(i + 1, 0.5)); }; patch(0x5d8a3c, 17.6, 1104.8, 5.2, 3.6, 0.1); patch(0x8c4f36, 12.6, 1121.6, 2.9, 4, 0.1); patch(0xd09a5e, 24.4, 1116.4, 3.2, 3.6, 0.1);
  // The rails in the rubber: a big bow with its sleepers.
  const bow = (r: number, t: number): P2 => [mid[0] + 1 + Math.cos(t) * r, mid[1] + 1.4 + Math.sin(t) * r * 0.78], [t0, t1, nt] = [0.35, 4.25, 30]; for (let i = 0; i < nt; i++) { const a = mix(t0, t1, i / nt), b = mix(t0, t1, (i + 1) / nt), m = (a + b) / 2, u = bow(7.3, m), v = bow(9.3, m); span(w, u, v, (l) => p.face(0x4a3a30, [-l / 2, 0.12, -0.13], [-l / 2, 0.12, 0.13], [l / 2, 0.12, 0.13], [l / 2, 0.12, -0.13])); for (const r of [7.8, 8.8]) { const [q, s] = [bow(r, a), bow(r, b)]; span(w, q, s, (l) => p.face(0xc2c6c6, [-l / 2, 0.135, -0.045], [-l / 2, 0.135, 0.045], [l / 2, 0.135, 0.045], [l / 2, 0.135, -0.045])); } }
  // Seats in arcs above the west side.
  for (const [r, h] of [[14.6, 0.35], [15.7, 0.7]]) for (let i = 0; i < 12; i++) { const a = mix(3.05, 4.3, i / 12), b = mix(3.05, 4.3, (i + 1) / 12), at = (t: number): P2 => [mid[0] + 0.6 + Math.cos(t) * r, mid[1] + Math.sin(t) * r * 0.92]; span(w, at(a), at(b), (l) => p.box(shade(0xb9b4a8, 0.94 + 0.1 * dice()), -l / 2, l / 2, -0.3, h, -0.55, 0.45, false)); }
  // The train: an engine with a round boiler, and two open cars with seats, on the bow of the rails.
  const on = (t: number, make: () => void) => { const [x, z] = bow(8.3, t), [a, b] = bow(8.3, t + 0.02); f.on(x, z, Math.atan2(b - z, a - x) / rad, 0.1, make, true); }, green = 0x2f6a52, red = 0xa8382c, wood = 0xa88458;
  on(2.98, () => { p.box(0x33383a, -1.5, 1.55, 0.32, 0.52, -0.55, 0.55).beam(green, [-0.35, 1.02, 0], [1.5, 1.02, 0], 0.46, 0.46, 12).face(0x26302c, ...row(13, 0, tau).slice(0, 12).map((e): P3 => [1.5, 1.02 + Math.sin(e) * 0.45, Math.cos(e) * 0.45])).turned(0x26302c, [[0.13, 1.4], [0.13, 1.85], [0.22, 2.02], [0.2, 2.02]], 1.05, 0, 10).turned(0xd9b33c, [[0.17, 1.42], [0.16, 1.58], [0, 1.68]], 0.35, 0, 9); for (const s of sides) { p.box(red, -1.5, -0.35, 0.52, 1.15, s * 0.55 - 0.04, s * 0.55 + 0.04); for (const x of [-1.46, -0.4]) p.box(red, x - 0.05, x + 0.05, 1.15, 1.95, s * 0.55 - 0.05, s * 0.55 + 0.05, false); for (const [x, r] of [[-0.95, 0.42], [0.35, 0.3], [1.1, 0.3]]) wheel(p, x, r - 0.02, s * 0.64, r, 0x2a2c2d); } p.box(0x26302c, -1.65, -0.2, 1.95, 2.05, -0.75, 0.75).box(red, -0.4, -0.32, 0.52, 1.2, -0.55, 0.55).face(red, [1.55, 0.5, -0.5], [2.05, 0.1, 0], [1.55, 0.1, -0.5]).face(red, [1.55, 0.5, 0.5], [2.05, 0.1, 0], [1.55, 0.1, 0.5]).face(red, [1.55, 0.5, -0.5], [1.55, 0.5, 0.5], [2.05, 0.1, 0]); });
  [2.5, 2.06].forEach((t, i) => on(t, () => { const c = i ? 0xc9862c : 0x33587a; p.box(0x33383a, -1.35, 1.35, 0.32, 0.45, -0.55, 0.55); for (const s of sides) { p.box(c, -1.35, 1.35, 0.45, 0.85, s * 0.58 - 0.04, s * 0.58 + 0.04); for (const x of [-0.85, 0.85]) wheel(p, x, 0.28, s * 0.66, 0.3, 0x2a2c2d); } for (const x of [-0.8, 0.8]) p.box(wood, x - 0.2, x + 0.2, 0.68, 0.74, -0.5, 0.5); if (i) { for (const x of [-1.3, 1.3]) for (const s of sides) p.box(0x33383a, x - 0.04, x + 0.04, 0.85, 1.9, s * 0.58 - 0.04, s * 0.58 + 0.04, false); p.box(c, -1.5, 1.5, 1.9, 1.98, -0.75, 0.75); } }));
  // The tower on the turf: two platforms, a bridge, a slide, a net.
  f.on(18.4, 1104.6, -14, 0, () => { const roof = (x: number, c: number) => { for (const s of sides) p.face(c, [x - 0.95, 2.95, s * 0.95], [x - 0.95, 3.65, 0], [x + 0.95, 3.65, 0], [x + 0.95, 2.95, s * 0.95]); for (const e of sides) p.face(wood, [x + e * 0.85, 2.95, -0.85], [x + e * 0.85, 3.58, 0], [x + e * 0.85, 2.95, 0.85]); }; for (const [x, h, c] of [[-2, 1.5, red], [1.7, 1.15, 0x33587a]]) { for (const a of sides) for (const b of sides) p.box(wood, x + a * 0.75 - 0.06, x + a * 0.75 + 0.06, -0.2, 3, b * 0.75 - 0.06, b * 0.75 + 0.06, false); p.box(shade(wood, 0.85), x - 0.8, x + 0.8, h - 0.08, h, -0.8, 0.8); for (const s of sides) for (let k = 0; k < 7; k++) if (s > 0 || x < 0) p.box(shade(wood, 1.08), x - 0.66 + k * 0.2, x - 0.54 + k * 0.2, h + 0.08, h + 0.8, s * 0.75 - 0.02, s * 0.75 + 0.02); roof(x, c); }
    for (let k = 0; k < 9; k++) p.box(shade(wood, 0.9 + 0.02 * (k % 3)), -1.2 + k * 0.24, -0.98 + k * 0.24, mix(1.46, 1.11, k / 8) - 0.16 * Math.sin((k / 8) * pi), mix(1.5, 1.15, k / 8) - 0.16 * Math.sin((k / 8) * pi), -0.5, 0.5); for (const s of sides) p.bent(0xc9b48a, row(5, 0, 1).map((t): P3 => [mix(-1.25, 0.95, t), mix(2.2, 1.9, t) - 0.25 * Math.sin(t * pi), s * 0.55]), 0.025, 5);
    const slide = row(6, 0, 1).map((t): P2 => [-2.8 - t * 2.5, 1.48 - 1.28 * Math.sin((t * pi) / 2) ** 1.2]); for (let k = 1; k < 6; k++) { const [a, b] = [slide[k - 1], slide[k]]; p.face(0xd8b23a, [a[0], a[1], -0.32], [b[0], b[1], -0.32], [b[0], b[1], 0.32], [a[0], a[1], 0.32]); for (const s of sides) p.face(0xc29a2c, [a[0], a[1], s * 0.32], [a[0], a[1] + 0.22, s * 0.36], [b[0], b[1] + 0.22, s * 0.36], [b[0], b[1], s * 0.32]); }
    for (let k = 0; k < 4; k++) p.box(wood, 1.2, 2.2, k * 0.27 + 0.1, k * 0.27 + 0.16, -1.65 + k * 0.24, -1.42 + k * 0.24); for (const s of sides) p.beam(wood, [1.7 + s * 0.5, 0, -1.7], [1.7 + s * 0.5, 1.15, -0.78], 0.05); }, true);
  // Swings with four seats, and bars to hang from.
  const steel = 0x3f6f86; f.on(12.4, 1121.8, 80, 0, () => { p.beam(steel, [-3.4, 2.45, 0], [3.4, 2.45, 0], 0.055, 0.055, 7); for (const x of [-3.4, 0, 3.4]) for (const s of sides) p.beam(steel, [x, 2.45, 0], [x, -0.1, s * 1.15], 0.045, 0.045, 6); [-2.45, -1, 1, 2.45].forEach((x, i) => { const g = [0.12, -0.3, 0.02, 0.4][i]; for (const s of sides) p.beam(0x9aa1a4, [x + s * 0.22, 2.42, 0], [x + s * 0.22, 0.52 + Math.abs(g) * 0.2, g], 0.009, 0.009, 3); p.box(0x22262a, x - 0.24, x + 0.24, 0.48 + Math.abs(g) * 0.2, 0.52 + Math.abs(g) * 0.2, g - 0.09, g + 0.09); }); }, true);
  f.on(24.6, 1117.2, 52, 0, () => { for (const s of sides) { const q = row(9, 0, pi).map((t): P3 => [-Math.cos(t) * 1.9, Math.min(2.05, 0.1 + Math.sin(t) * 2.4), s * 0.5]); p.bent(red, q, 0.04, 6); } for (let i = 0; i < 8; i++) { const x = -1.35 + i * 0.386; p.beam(0xd9dbd8, [x, 2.05, -0.5], [x, 2.05, 0.5], 0.022, 0.022, 5); } }, true);
  f.on(8.4, 1101.4, 0, 0, () => p.turned(0x7d8a86, [[0.2, -0.1], [0.16, 0.8], [0.24, 0.86], [0.24, 0.95], [0, 0.9]], 0, 0, 9), true);
}
const park = (x: number, z: number, way: number, ways: Doing[], up?: number): Stay => [x - LAWN.mid[0], z - LAWN.mid[1], way, ways, up], NEIGHBOURS: Stay[] = [park(-24.4, 978.2, 180, ['sell', 'standL']), park(-12.7, 978.3, 180, ['sell', 'offer']), park(-1.8, 978.2, 180, ['sell', 'hip']), park(-23.8, 981.4, 10, ['talk', 'pockets', 'offer']), park(-17.6, 981.6, 350, ['read', 'standR']), park(-12, 981.8, 20, ['straps', 'talk']), park(-6.6, 981.5, 0, ['drink', 'text']), park(-20.4, 989.7, 180, ['sitCup', 'sit']), park(-19.6, 989.7, 180, ['sitTalk', 'sit']), park(22.2, 1083.2, 315, ['sitText', 'sit']), park(-69.7, 1066.4, 270, ['sit', 'sitCup']), park(-72.8, 1064.4, 250, ['snap', 'standL']), park(10.8, 1112.4, 200, ['clap', 'snap', 'standR']), park(13.6, 1118.6, 170, ['push', 'clap']), park(20.8, 1110.6, 340, ['hip', 'pockets']), park(-14, 1036, 80, ['throw', 'clap']), park(-3.4, 1034, 260, ['catch', 'standR'])];

export const MERCER_ISLAND: Landmark[] = [
  { name: 'Luther Burbank Park', ...spot(LAKE), build: burbank, spots: [[0, 0, 7], [11.3, 3.2, 6], [-75.3, 45.8, 9], [-54.4, 87.2, 9]],
    body: [long(-5.55, 5.55, -6.85, 6.75), long(4.96, 7.44, -2.17, 0.31), long(7.1, 16.9, 0.45, 6.6), long(-5.4, 18.3, EDGE - 0.12, EDGE + 0.12), yard(-9.25, 2.45, -12.2, -1.5), yard(2.45, 17.4, -8.65, -2.65), yard(-7.6, 0.2, -1.5, 12.3), yard(0.2, 6.4, -2.65, 5.6), yard(-12.3, -10.2, -10.5, -4.3)],
    fit: (o, land) => { settle(o, land, LAKE.look); const [x, z] = turned(WATER, LAKE.look), y = land(o.position.x + x, o.position.z + z); if (y !== null) o.userData.level = y - o.position.y; }, move: (o, time, night) => { shine(o, night, 1.7); flood(o, night, 0xffa45c, 0.08, 7); rock(o, time); }, visit: folk(LAKE.look, PARK, [[0, 0, 6.5], [12, 4, 4], ...([[-4, -6], [8, -5.6], [14, -5.6], [-3.3, 4], [-3.3, 10], [3, 1], [-11, -7], [-0.5, -14.5]] as P2[]).map(([x, z]): [number, number, number] => [...atSchool(x, z), 4])]) },
  { name: 'Aubrey Davis Park', ...spot(LID), build: lid, spots: STACKS.map(([x, z]) => [x, z, 3]), body: [...STACKS.map(([x, z]) => ngon(2.35, 12, 0, x, z)), long(WALL[0] - 0.4, WALL[1] + 0.4, WALL[2] - 0.1, WALL[2] + 1.6), long(FENCE[0], FENCE[1], FENCE[2] - 0.08, FENCE[2] + 0.08), long(FENCE[0] - 0.08, FENCE[0] + 0.08, FENCE[2], FENCE[3]), long(FENCE[1] - 0.08, FENCE[1] + 0.08, FENCE[2], FENCE[3]), long(FENCE[0], -5.5, FENCE[3] - 0.08, FENCE[3] + 0.08), long(-2.5, FENCE[1], FENCE[3] - 0.08, FENCE[3] + 0.08), ...TABLES.map(([x, z]) => rect(1.6, 1.6, x, z)), ...HOOPS.map(([x, z, a]) => rect(0.3, 0.3, x + (a === 270 ? 0.7 : -0.7), z))],
    fit: (o, land) => settle(o, land, LID.look), move: (o, _time, night) => { shine(o, night, 1.7); flood(o, night, 0xffd09a, 0.12, 5); }, visit: folk(LID.look, COURTS, [...STACKS.map(([x, z]): [number, number, number] => [x, z, 4]), ...row(8, -22, 28).map((x): [number, number, number] => [x, -54, 4.5]), ...NETS.flatMap((z) => [-18, -10, -2, 7].map((x): [number, number, number] => [x, z, 7])), ...HOOPS.map(([x, z]): [number, number, number] => [x, z, 9])]) },
  { name: 'Mercer Island Station', ...spot(TRAIN), build: station, spots: [[80.3, -0.9, 12], [-75.8, 2.4, 14]], body: [long(57.5, 97.9, -5.6, 4.1), long(-94.6, -54.2, -5.6, 4.1)], fit: (o, land) => settle(o, land, TRAIN.look), move: (o, _time, night) => { shine(o, night, 1.6); flood(o, night, 0xffe0b8, 0.08, 3); }, visit: folk(TRAIN.look, RIDERS, row(15, -66, 71).flatMap((x) => [-6.5, 6.5].map((z): [number, number, number] => [x, z, 5]))) },
  { name: 'Roanoke Inn', ...spot(INN), build: roanoke, spots: [[2.9, 5.5, 9]], body: [long(-6.2, 8.2, -3.3, 6.4), long(-3.3, 5.8, 6.4, 13.9), long(-9, 8.9, -6.6, -3.3), long(-3.2, 9.2, -9.3, -9.1), long(9.2, 13.5, -7.5, 2.4)],
    fit: (o, land) => flagged(o, land, INN.look), move: (o, time, night) => { shine(o, night, 1.8); wave(o, time); }, visit: folk(INN.look, GUESTS) },
  { name: '78th Avenue Southeast', ...spot(TOWN), build: avenue, spots: [[85.5 - TOWN.mid[0], 785.5 - TOWN.mid[1], 6], [144 - TOWN.mid[0], 806.5 - TOWN.mid[1], 9]], body: [[75.2, 95.3, 778.2, 798.1], [75.9, 85.5, 769.3, 778.3], [128.7, 161.1, 771, 841.7], ...PLINTHS.map((z) => [middle(z) - 0.46, middle(z) + 0.46, z - 0.46, z + 0.46])].map(([a, b, c, d]) => long(a - TOWN.mid[0], b - TOWN.mid[0], c - TOWN.mid[1], d - TOWN.mid[1])),
    fit: (o, land) => settle(o, land, TOWN.look), move: (o, _time, night) => { shine(o, night, 1.7); flood(o, night, 0xffc98a, 0.07, 4); }, visit: folk(TOWN.look, SHOPPERS) },
  { name: 'Mercerdale Park', ...spot(LAWN), build: lawn, spots: [[13 - LAWN.mid[0], 1007.2 - LAWN.mid[1], 2.5]], body: [[-91, -79.6, 1055.2, 1058.6], [-84.6, -72.6, 1086.4, 1089.4]].map(([a, b, c, d]) => long(a - LAWN.mid[0], b - LAWN.mid[0], c - LAWN.mid[1], d - LAWN.mid[1])),
    fit: (o, land) => flagged(o, land, LAWN.look), move: (o, time, night) => { shine(o, night, 1.7); flood(o, night, 0xffc98a, 0.07, 4); wave(o, time); }, visit: folk(LAWN.look, NEIGHBOURS, ([[9.8, 1003.9, 5.6], [16.2, 1010.4, 5.6], [16, 1106, 8], [12, 1118, 9], [23, 1115, 8], [-82, 1062, 9], [-82, 1074, 10], [-82, 1084, 9], ...TENTS.map((x): [number, number, number] => [x, 978.6, 3.6]), [-65, 977, 3], [46.6, 983.6, 3]] as [number, number, number][]).map(([x, z, r]) => [x - LAWN.mid[0], z - LAWN.mid[1], r])) },
];
