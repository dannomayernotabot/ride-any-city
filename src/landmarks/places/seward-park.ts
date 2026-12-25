import * as THREE from 'three';
import { hash } from '../../shared/geo';
import { Many, place } from '../../scene/many';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { flood, group, type Made, made, type P2, type P3, rect, shine } from '../kit';

// The shore of Lake Washington: the gate, the lantern and the old inn of Seward Park, the marina of Leschi, the bathhouses of Madison Park and Mount Baker with their rafts, and the pier.
// Outlines and docks are those of OpenStreetMap, looks after pictures by Joe Mabel, Another Believer and others on Wikimedia Commons.
const pi = Math.PI, tau = pi * 2, rad = pi / 180, sides = [-1, 1];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - 0.5) * w);

type RGB = [number, number, number];
const tones = new Map<number, RGB>(), ink = new THREE.Color();
const tone = (c: number) => { let t = tones.get(c); if (!t) { ink.set(c); tones.set(c, (t = [ink.r, ink.g, ink.b])); } return t; };
/** A little lighter or darker. */
const shade = (c: number, k: number) => { const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))); return (f(c >> 16) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255); };

/** What shines at night: nothing, a room behind glass, a lamp, a room with little light, glass with nobody behind it. */
const DARK = 0, ROOM = 1, LAMP = 2, DIM = 3, NIGHT = 4, W = 1024, H = 768;
/** Where things are in the picture: left, top, width, height. */
const AREA = { lead: [0, 64, 128, 128], leadDim: [128, 64, 128, 128], leadOff: [256, 64, 128, 128], sash: [384, 64, 128, 128], sashOff: [512, 64, 128, 128], inn: [0, 208, 512, 96], gate: [512, 208, 512, 176], map: [768, 64, 192, 128], leschi: [0, 320, 512, 64], madison: [0, 400, 256, 112], planks: [512, 392, 512, 112], her: [272, 400, 64, 64], him: [344, 400, 64, 64], shingle: [8, 520, 496, 240], shake: [520, 520, 496, 240] } as const;
type Area = readonly number[];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** A point some way along up to three directions. */
const go = (o: P3, a: P3, i: number, b: P3 = o, j = 0, c: P3 = o, k = 0): P3 => [o[0] + a[0] * i + b[0] * j + c[0] * k, o[1] + a[1] * i + b[1] * j + c[1] * k, o[2] + a[2] * i + b[2] * j + c[2] * k];

/** The way a face looks. */
const across = (a: P3, b: P3, c: P3) => unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
interface Heap { p: number[]; n: number[]; c: number[]; uv: number[]; feet: number[] }
const heap = (): Heap => ({ p: [], n: [], c: [], uv: [], feet: [] });
/** Collects flat faces. Each corner knows the spot of ground that carries it. */
class Pile {
  /** Plain paint, and all that has a piece of the picture or shines. */ private plain = heap(); private shown = heap();
  /** What the next faces do at night. */ glow = DARK; /** All that follows stands level on this spot. */ foot: P2 | null = null;
  private x = 0; private y = 0; private z = 0; private u = 1; private v = 0;
  /** A frame of its own: moved, and with -z looking to a compass bearing. */
  at(x = 0, z = 0, look = 0, y = 0) { this.x = x; this.y = y; this.z = z; this.u = Math.cos(look * rad); this.v = Math.sin(look * rad); return this; }
  private put(q: P3, t: RGB, s: number, r: number, m: P3, to = this.glow ? this.shown : this.plain) {
    const x = this.x + q[0] * this.u - q[2] * this.v, z = this.z + q[0] * this.v + q[2] * this.u;
    to.p.push(x, this.y + q[1], z); to.n.push(m[0] * this.u - m[2] * this.v, m[1], m[0] * this.v + m[2] * this.u); to.c.push(t[0], t[1], t[2]); to.uv.push(s, r); to.feet.push(this.foot ? this.foot[0] : x, this.foot ? this.foot[1] : z);
  }
  face(c: number, ...q: P3[]) { const t = tone(c), s = (this.glow * 64 + 32) / W, r = 1 - 20 / H, m = across(q[0], q[1], q[2]); for (let i = 2; i < q.length; i++) { this.put(q[0], t, s, r, m); this.put(q[i - 1], t, s, r, m); this.put(q[i], t, s, r, m); } return this; }
  /** A piece of something round: four corners, each with the way it looks out. */
  soft(c: number, q: P3[], m: P3[]) {
    const t = tone(c), s = (this.glow * 64 + 32) / W, r = 1 - 20 / H, f = across(q[0], q[1], q[2]), out = f[0] * m[0][0] + f[1] * m[0][1] + f[2] * m[0][2] > 0;
    for (const i of out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) this.put(q[i], t, s, r, m[i]); return this;
  }
  /** A piece of the picture: a leaded window, words. a, b: its lower corners as one reads them; up: from there to the top. */
  tile(a: P3, b: P3, up: number | P3, [x, y, w, h]: Area, c = 0xffffff) {
    const t = tone(c), v: P3 = typeof up === 'number' ? [0, up, 0] : up, add = (p: P3): P3 => [p[0] + v[0], p[1] + v[1], p[2] + v[2]], q: [P3, number, number][] = [[a, x, y + h], [b, x + w, y + h], [add(b), x + w, y], [add(a), x, y]];
    const m = across(q[0][0], q[1][0], q[2][0]); for (const i of [0, 1, 2, 0, 2, 3]) this.put(q[i][0], t, q[i][1] / W, 1 - q[i][2] / H, m, this.shown); return this;
  }
  /** Covers a flat, bulging outline with one piece of the picture after the other, w metres wide and h high. Its rows run level. */
  lay(c: number, poly: P3[], [x, y, w_, h_]: Area, w = 4.96, h = 2.4) {
    const t = tone(c), m = across(poly[0], poly[1], poly[2]), l = Math.hypot(m[0], m[2]), a: P3 = l < 1e-3 ? [1, 0, 0] : [m[2] / l, 0, -m[0] / l], b = cross(m, a), d = dot(poly[0], m), flat = poly.map((q): P2 => [dot(q, a), dot(q, b)]), us = flat.map((q) => q[0]), vs = flat.map((q) => q[1]);
    const side = (q: P2[], k: 0 | 1, at: number, s: number) => q.flatMap((e, i): P2[] => { const f = q[(i + 1) % q.length], g = (e[k] - at) * s, n = (f[k] - at) * s, r = g / (g - n), z: P2 = [mix(e[0], f[0], r), mix(e[1], f[1], r)]; return g >= 0 ? (n >= 0 ? [e] : [e, z]) : n >= 0 ? [z] : []; });
    for (let j = Math.floor(Math.min(...vs) / h); j * h < Math.max(...vs); j++) { const s = (j & 1) * 0.375 * w, band = side(side(flat, 1, j * h, 1), 1, (j + 1) * h, -1); for (let i = Math.floor((Math.min(...us) - s) / w); i * w + s < Math.max(...us); i++) { const u = i * w + s, q = side(side(band, 0, u, 1), 0, u + w, -1), put = ([e, f]: P2) => this.put([a[0] * e + b[0] * f + m[0] * d, a[1] * e + b[1] * f + m[1] * d, a[2] * e + b[2] * f + m[2] * d], t, (x + ((e - u) / w) * w_) / W, 1 - (y + (1 - (f - j * h) / h) * h_) / H, m, this.shown); for (let k = 2; k < q.length; k++) { put(q[0]); put(q[k - 1]); put(q[k]); } } }
    return this;
  }
  /** A leaf of three or four corners, dark where it grows. g: the way it looks. m: the way the whole bush looks there, so that the light goes softly around it. */
  leaf(c: number, q: P3[], m: P3, g: P3) { const a = tone(shade(c, 0.5)), b = tone(c), f = dot(across(q[0], q[1], q[2]), g) > 0; for (const i of q.length > 3 ? (f ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) : f ? [0, 1, 2] : [0, 2, 1]) this.put(q[i], (q.length > 3 ? i > 0 : i > 1) ? b : a, 0, 0, m, this.shown); }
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
  private build(h: Heap) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(h.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(h.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(h.c, 3)); return g; }
  private keep(m: THREE.Mesh, h: Heap) { m.geometry.userData.feet = h.feet; return m; }
  geometry() { return this.build(this.plain); }
  of(what: Made, h = this.plain) { return this.keep(made([this.build(h)], what), h); }
  /** Paint, glass, words and lamps in one mesh that glows at night. */
  painted(h: Heap = { p: this.plain.p.concat(this.shown.p), n: this.plain.n.concat(this.shown.n), c: this.plain.c.concat(this.shown.c), uv: this.plain.uv.concat(this.shown.uv), feet: this.plain.feet.concat(this.shown.feet) }) {
    const g = this.build(h), [map, emissiveMap, roughnessMap] = pictures(); g.setAttribute('uv', new THREE.Float32BufferAttribute(h.uv, 2));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughnessMap, side: THREE.DoubleSide }));
    m.castShadow = m.receiveShadow = m.userData.lamp = true; return this.keep(m, h);
  }
  /** The same as two meshes, so that the light at night falls on the plain paint too. */
  both(what: Made = 'paint') { return [this.of(what), this.painted(this.shown)]; }
  /** Hearts of bushes, which throw the shadow, and their leaves, which would only speckle each other with it. */
  bushes() { const leaves = this.of('grass', this.shown); leaves.castShadow = false; return [this.of('grass'), leaves]; }
}

let sheets: THREE.CanvasTexture[] | undefined;
/** Small pictures for all painted parts: their colour with the words, what shines of them, and that only glass is smooth. */
function pictures() {
  if (sheets) return sheets;
  const make = (glow: boolean) => {
    const k = document.createElement('canvas'), g = k.getContext('2d')!; k.width = W; k.height = H;
    g.fillStyle = glow ? '#000' : '#fff'; g.fillRect(0, 0, W, H);
    if (glow) ['#000', '#8a5c2c', '#ffdca0', '#33200f', '#050608'].forEach((s, i) => { g.fillStyle = s; g.fillRect(i * 64, 0, 64, 40); });
    // Leaded panes, and windows with white bars.
    const panes = ([x, y, w, h]: Area, nx: number, ny: number, bar: number, light: string, line: string) => {
      g.fillStyle = glow ? light : '#2b363c'; g.fillRect(x, y, w, h);
      if (!glow) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const v = 34 + Math.floor(hash(i, j, x) * 26); g.fillStyle = `rgb(${v},${v + 9},${v + 14})`; g.fillRect(x + (i * w) / nx, y + (j * h) / ny, w / nx, h / ny); }
      g.fillStyle = glow ? '#0a0704' : line; for (let i = 0; i <= nx; i++) g.fillRect(x + (i * w) / nx - bar / 2, y, bar, h); for (let j = 0; j <= ny; j++) g.fillRect(x, y + (j * h) / ny - bar / 2, w, bar);
    };
    panes(AREA.lead, 4, 6, 4, '#8f6230', '#c9c4b4'); panes(AREA.leadDim, 4, 6, 4, '#3a2511', '#c9c4b4'); panes(AREA.leadOff, 4, 6, 4, '#050608', '#c9c4b4'); panes(AREA.sash, 3, 2, 9, '#7a5a38', '#eef1f4'); panes(AREA.sashOff, 3, 2, 9, '#050608', '#eef1f4');
    const board = ([x, y, w, h]: Area, back: string) => { g.fillStyle = glow ? '#060504' : back; g.fillRect(x, y, w, h); }, say = (text: string, x: number, y: number, w: number, font: string, c = '#f4ecd8') => { g.fillStyle = glow ? '#3a3122' : c; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y, w); };
    board(AREA.inn, '#4a2f22'); say('SEWARD PARK', 256, 236, 480, '600 40px Georgia, serif'); say('AUDUBON CENTER', 256, 278, 480, '600 34px Georgia, serif');
    board(AREA.gate, '#34383d'); say('Seward Park Torii', 768, 250, 440, '500 34px "Helvetica Neue", Arial, sans-serif', '#e6e8ea'); g.fillStyle = glow ? '#141414' : '#a9aeb3'; for (let i = 0; i < 6; i++) g.fillRect(600, 288 + i * 13, [330, 318, 336, 210, 326, 250][i], 4);
    board(AREA.leschi, '#1f3f5c'); say('LESCHI MARINA', 256, 354, 470, '600 40px "Helvetica Neue", Arial, sans-serif');
    { const [x, y, w] = AREA.madison; ['#e9dfc2', '#b3432b', '#b3432b', '#2c5d43', '#24426b'].forEach((c, i) => { g.fillStyle = glow ? '#050505' : c; g.fillRect(x, y + i * 22.4, w, 21); g.fillStyle = glow ? '#1c1a16' : i ? '#f4ecd8' : '#2b2a28'; g.font = `${i ? 500 : 700} 17px Arial, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(['Madison Park', 'play area', 'tennis courts', 'bathing beach', 'Park closed 11:30 PM - 4 AM'][i], x + 10, y + i * 22.4 + 11, w - 20); }); }
    for (const [a, skirt] of [[AREA.her, true], [AREA.him, false]] as [Area, boolean][]) { const [x, y] = a; board(a, '#2a5f9e'); g.fillStyle = glow ? '#333' : '#fff'; g.beginPath(); g.arc(x + 32, y + 15, 6, 0, 7); g.fill(); if (skirt) { g.beginPath(); g.moveTo(x + 32, y + 20); g.lineTo(x + 46, y + 46); g.lineTo(x + 18, y + 46); g.fill(); } else g.fillRect(x + 23, y + 23, 18, 20); g.fillRect(x + 25, y + 42, 6, 15); g.fillRect(x + 33, y + 42, 6, 15); }
    { const [x, y, w, h] = AREA.map; board(AREA.map, '#e8e2cf'); if (!glow) { g.fillStyle = '#9cc3d6'; g.fillRect(x + 8, y + 8, w - 16, h - 40); g.fillStyle = '#5d8a4c'; g.beginPath(); g.ellipse(x + 100, y + 46, 34, 30, -0.4, 0, 7); g.fill(); g.fillRect(x + 78, y + 66, 26, 22); g.strokeStyle = '#d9c58c'; g.lineWidth = 2; g.beginPath(); g.ellipse(x + 100, y + 46, 27, 23, -0.4, 0, 7); g.stroke(); g.fillStyle = '#6d675a'; for (let i = 0; i < 4; i++) g.fillRect(x + 10, y + h - 27 + i * 6, [150, 130, 164, 90][i], 2); } }
    if (!glow) { const [x, y, w, h] = AREA.planks, n = 24; for (let i = 0; i < n; i++) { const v = 118 + hash(i, 1) * 52, fresh = hash(i, 2) < 0.07, a = x + (i * w) / n; g.fillStyle = fresh ? '#b48a5c' : `rgb(${v},${v - 8},${v - 20})`; g.fillRect(a, y, w / n, h); for (let j = 0; j < 7; j++) { g.fillStyle = `rgba(${hash(i, j, 3) < 0.5 ? '40,34,28' : '225,215,200'},.16)`; g.fillRect(a + hash(i, j, 4) * 18, y + hash(i, j, 5) * h * 0.5, 1 + hash(i, j, 6) * 2, h * (0.2 + 0.4 * hash(i, j, 7))); } g.fillStyle = '#2a251f'; g.fillRect(a, y, 2.5, h); g.fillStyle = 'rgba(40,36,32,.8)'; for (const q of [6, 14]) for (const e of [0.12, 0.5, 0.88]) g.fillRect(a + q, y + h * e, 2, 2); } }
    // Flat shingles of asphalt, a hand high, each a little lighter or darker. Shakes split from cedar. Both go on at their edges where they began.
    if (!glow) {
      const N = 16; for (let j = -1; j < 17; j++) for (let i = -1; i <= N; i++) { const r = (j + 16) % 16, q = (i + N) % N, v = 158 + hash(q, r, 11) * 66, a = 8 + i * 31 + (r % 2) * 15.5 + 5 * hash(r, 12), y = 520 + j * 15; g.fillStyle = `rgb(${v},${v - 3 * hash(q, r, 13)},${v - 12 * hash(q, r, 14)})`; g.fillRect(a, y, 31, 15); g.fillStyle = 'rgba(20,18,16,.34)'; g.fillRect(a, y + 3, 1, 12); g.fillStyle = 'rgba(16,14,12,.5)'; g.fillRect(a, y, 31, 1.6); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(a, y + 11, 31, 3); }
      g.save(); g.beginPath(); g.rect(512, 512, 512, 256); g.clip(); for (let j = -1; j < 11; j++) { const r = (j + 10) % 10, y = 520 + j * 24; let a = 520 - 14 * hash(r, 21); const from = a; for (let i = 0; a < from + 495; i++) { const w = Math.min(from + 496 - a, 9 + 17 * hash(i, r, 22)), v = 132 + hash(i, r, 23) * 92; for (const s of [-496, 0, 496]) if (a + s + w > 510 && a + s < 1024) { g.fillStyle = `rgb(${v},${v - 7 - 8 * hash(i, r, 24)},${v - 15 - 14 * hash(i, r, 24)})`; g.fillRect(a + s, y, w, 24); for (let e = 0; e < 3; e++) { g.fillStyle = `rgba(${e ? '40,32,24' : '240,232,220'},.14)`; g.fillRect(a + s + hash(i, r, 25 + e) * w, y, 1.4, 24); } g.fillStyle = 'rgba(18,14,10,.6)'; g.fillRect(a + s, y, 1.5, 24); g.fillRect(a + s, y, w, 2 + 2.4 * hash(i, r, 29)); } a += w; } } g.restore();
    }
    const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const k = document.createElement('canvas'), g = k.getContext('2d')!; k.width = 128; k.height = 96; g.fillStyle = '#00b000'; g.fillRect(0, 0, 128, 96); g.fillStyle = '#002000'; for (const x of [ROOM, DIM, NIGHT]) g.fillRect(x * 8, 0, 8, 5); g.fillStyle = '#003800'; g.fillRect(0, 8, 80, 16);
  return (sheets = [make(false), make(true), new THREE.CanvasTexture(k)]);
}

type Land = (x: number, z: number) => number | null;
/** Puts every corner as high above the ground as it was above the floor. look: how the model is turned. */
function settle(o: THREE.Object3D, land: Land, look: number, m: THREE.Mesh) {
  const { feet } = m.geometry.userData as { feet: number[] }, p = m.geometry.attributes.position as THREE.BufferAttribute, base = (m.geometry.userData.base ??= Float32Array.from({ length: p.count }, (_, i) => p.getY(i))) as Float32Array, c = Math.cos(look * rad), s = Math.sin(look * rad); let a = NaN, b = NaN, y = 0;
  for (let i = 0; i < p.count; i++) {
    if (feet[i * 2] !== a || feet[i * 2 + 1] !== b) { a = feet[i * 2]; b = feet[i * 2 + 1]; const g = Number.isNaN(a) ? null : land(o.position.x + a * c - b * s, o.position.z + a * s + b * c); y = g === null ? 0 : g - o.position.y; }
    p.setY(i, base[i] + y);
  }
  p.needsUpdate = true; m.geometry.computeBoundingSphere(); m.geometry.computeBoundingBox();
}
/** All of a model that knows its spots of ground. */
const lower = (o: THREE.Object3D, land: Land, look: number) => { for (const m of o.children as THREE.Mesh[]) if (m.geometry.userData.feet) settle(o, land, look, m); };
/** Stays as high as the floor of the model. */
const STAY: P2 = [NaN, NaN];
/** The heights of the ground at points of the model's own frame. */
const heights = (o: THREE.Object3D, land: Land, look: number, points: P2[]) => { const c = Math.cos(look * rad), s = Math.sin(look * rad); return points.map(([u, v]) => land(o.position.x + u * c - v * s, o.position.z + u * s + v * c)).filter((v): v is number => v !== null); };

/** A leaf that grows out of a surface at a point. m: the way the whole bush looks there, g: the surface itself. hang: a twig of yew, which droops. a, b: chance. */
function sprout(p: Pile, c: number, at: P3, m: P3, s: number, a: number, b: number, hang = false, g = m) {
  const e = unit(cross(Math.abs(g[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0], g)), f = cross(g, e), r = pi * (hang ? 1.5 : 0.5) + (a - 0.5) * 5, t = unit(go(g, g, b * 0.45 - 0.75, e, Math.cos(r), f, Math.sin(r))), w = unit(cross(t, g)), k = s * (hang ? 0.3 : 0.4), o = go(at, g, -0.02);
  p.leaf(c, hang ? [go(o, w, k), go(o, w, -k), go(o, t, s * 2.5)] : [o, go(o, t, s * 0.8, w, k), go(o, t, s * 1.75), go(o, t, s * 0.8, w, -k)], m, g);
}
/** A bush: a green heart, and leaves that grow out of it all over, with a few flowers on top. yew: taller, ragged, with hanging twigs. */
function bush(p: Pile, x: number, z: number, r: number, h: number, n: number, green: number, flower = 0, seed = 0, yew = false) {
  const K = 10, up = [0, 0.24, 0.54, 0.82, 1], rings = up.map((u, j) => Array.from({ length: K }, (_, k): P3 => { const a = (k / K) * tau, q = r * [0.74, 0.94, 0.86, 0.52, 0][j] * (yew ? 0.66 + 0.55 * hash(k, j, seed) : 0.84 + 0.26 * hash(k, j, seed)); return [x + Math.cos(a) * q, j ? h * (j < 4 ? u * (0.92 + 0.16 * hash(k, j, seed + 1)) : 1) : -0.3, z + Math.sin(a) * q]; }));
  const out = (q: P3) => unit([(q[0] - x) / r, ((q[1] - h * 0.32) / h) * 1.2, (q[2] - z) / r]), on = (k: number, j: number) => rings[j][k % K];
  for (let j = 0; j < 4; j++) for (let k = 0; k < K; k++) { const q = [on(k, j), on(k + 1, j), on(k + 1, j + 1), on(k, j + 1)]; p.soft(shade(green, [0.42, 0.5, 0.58, 0.66][j]), q, q.map(out)); }
  for (let i = 0; i < n; i++) {
    const k = Math.floor(hash(i, seed, 1) * K), v = hash(i, seed, 2), j = v < 0.24 ? 0 : v < 0.58 ? 1 : v < 0.87 ? 2 : 3, s = hash(i, seed, 3), t = hash(i, seed, 4), a = on(k, j), b = on(k + 1, j), c = on(k + 1, j + 1), d = on(k, j + 1), y = (e: 0 | 1 | 2) => mix(mix(a[e], b[e], s), mix(d[e], c[e], s), t), at: P3 = [y(0), Math.max(0.04, y(1)), y(2)];
    const blossom = flower > 0 && j > 1 && hash(i, seed, 5) < 0.3, m = out(at), e = hash(i, seed, 6), n = unit(cross([c[0] - a[0], c[1] - a[1], c[2] - a[2]], [d[0] - b[0], d[1] - b[1], d[2] - b[2]])), g = dot(n, m) < 0 ? go([0, 0, 0], n, -1) : n;
    sprout(p, blossom ? flower : shade(green, (0.66 + (0.5 * at[1]) / h) * (0.78 + 0.5 * e)), at, m, yew ? 0.13 + 0.09 * e : Math.min(0.13, 0.055 + r * 0.045) * (0.75 + 0.6 * e) * (blossom ? 0.8 : 1), hash(i, seed, 7), hash(i, seed, 8), yew, g);
  }
}
/** A stone as the ice left it. */
function boulder(p: Pile, c: number, x: number, z: number, r: number, h: number, seed: number) {
  const on = (k: number, j: number): P3 => { const a = ((k % 8) / 8) * tau + seed, q = r * [1.06, 1, 0.6][j] * (0.8 + 0.4 * hash(k % 8, seed, j > 1 ? 1 : 0)); return [x + Math.cos(a) * q, [-0.4, 0.55, 0.95][j] * (j ? h * (0.85 + 0.3 * hash(k % 8, seed, 2 + j)) : 1), z + Math.sin(a) * q * 0.85]; };
  for (let j = 0; j < 2; j++) for (let k = 0; k < 8; k++) p.face(shade(c, 0.94 + 0.12 * hash(k, j, seed)), on(k, j), on(k, j + 1), on(k + 1, j + 1)).face(shade(c, 0.94 + 0.12 * hash(k, j, seed + 1)), on(k, j), on(k + 1, j + 1), on(k + 1, j));
  p.face(shade(c, 1.05), ...Array.from({ length: 8 }, (_, k) => on(7 - k, 2)));
}
/** A gull at rest. */
function gull(p: Pile, x: number, y: number, z: number, look: number) {
  p.at(x, z, look, y).beam(0xf2f1ec, [0, 0.17, -0.11], [0, 0.17, 0.12], 0.075, 0.03, 6).beam(0x9aa1a6, [0, 0.21, -0.05], [0, 0.19, 0.22], 0.06, 0.015, 5).beam(0xf2f1ec, [0, 0.21, -0.1], [0, 0.31, -0.15], 0.04, 0.04, 5).beam(0xf2f1ec, [0, 0.33, -0.1], [0, 0.32, -0.19], 0.045, 0.03, 5).beam(0xdca432, [0, 0.32, -0.19], [0, 0.31, -0.25], 0.014, 0.006, 3).beam(0xd08d7a, [0, 0.1, 0], [0, 0, 0], 0.01, 0.01, 3).at();
}

/** Geese that graze, on lawns and beaches all around the lake. */
function goose() {
  const p = new Pile(), brown = 0x7d6c58, pale = 0xcbbfa9, black = 0x1d1b1a, ring = (z: number, y: number, r: number, h: number): P3[] => Array.from({ length: 6 }, (_, k): P3 => [Math.cos((k / 6) * tau) * r, y + Math.sin((k / 6) * tau) * h, z]);
  const line = [ring(-0.28, 0.4, 0.05, 0.05), ring(-0.17, 0.38, 0.13, 0.12), ring(0.05, 0.36, 0.16, 0.13), ring(0.26, 0.39, 0.09, 0.07), ring(0.4, 0.42, 0.03, 0.02)];
  for (let i = 1; i < line.length; i++) for (let k = 0; k < 6; k++) p.face(i > 3 ? black : k > 2 ? pale : brown, line[i - 1][k], line[i - 1][(k + 1) % 6], line[i][(k + 1) % 6], line[i][k]);
  p.beam(black, [0, 0.42, -0.24], [0, 0.6, -0.33], 0.05, 0.035, 5).beam(black, [0, 0.6, -0.33], [0, 0.76, -0.33], 0.035, 0.035, 5).beam(black, [0, 0.77, -0.3], [0, 0.76, -0.43], 0.05, 0.03, 5).beam(black, [0, 0.76, -0.43], [0, 0.745, -0.5], 0.025, 0.012, 4).beam(0xeeeae0, [0, 0.725, -0.31], [0, 0.735, -0.36], 0.055, 0.05, 5);
  for (const s of sides) p.beam(black, [s * 0.05, 0.27, 0.04], [s * 0.05, 0, 0.02], 0.014, 0.014, 3); return p.geometry();
}
function flock(n: number) { const m = new Many(goose(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), n, true); m.mesh.name = 'geese'; return m; }
/** They take a few steps, stop and peck. at: where each one is, and how high the ground is there. */
function graze(m: Many, at: P3[], time: number) {
  m.n = 0;
  at.forEach(([x, y, z], i) => { const t = time * 0.05 + hash(i, 1) * 40, k = Math.floor(t), f = Math.min(1, (t - k) * 3), way = (j: number): P2 => [(hash(i, j, 2) - 0.5) * 3, (hash(i, j, 3) - 0.5) * 3], a = way(k), b = way(k + 1), walks = f < 1, look = Math.atan2(b[0] - a[0], a[1] - b[1]); m.add(x + mix(a[0], b[0], f), y, z + mix(a[1], b[1], f), look, walks ? 0 : -0.35 * Math.max(0, Math.sin(time * 1.1 + i * 2)), 0.95 + 0.2 * hash(i, 4), walks ? 0.06 * Math.sin(time * 9 + i) : 0); });
  m.done();
}

const STONE = 0x958e84, CREAM = 0xfaf1d6, TIMBER = 0x433830, SHINGLE = 0x5f6062;
let soft: THREE.CanvasTexture | undefined;
/** Smoke, and the soft light around lamps: a round spot that fades to its edge. */
function spotted() {
  if (soft) return soft; const k = document.createElement('canvas'), g = k.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.width = k.height = 64;
  for (const [at, v] of [[0, 1], [0.2, 0.75], [0.4, 0.42], [0.6, 0.18], [0.8, 0.05], [1, 0]]) r.addColorStop(at, `rgba(255,255,255,${v})`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return (soft = new THREE.CanvasTexture(k));
}
const puffs = (n: number) => new Many(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ map: spotted(), transparent: true, opacity: 0.15, depthWrite: false, side: THREE.DoubleSide }), n, false);
const halo = (n: number) => new Many(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: spotted(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }), n, false, true);
const tint = new THREE.Color();
/** A lamp: where it hangs, how far its light goes, and how high the floor under it lies. */
type Lamp = [x: number, y: number, z: number, wide: number, floor?: number];
interface Glim { many: Many; lamps: Lamp[]; look: number }
/** The light around the lamps of a model, and the warm pools below them. */
function glimmer(o: THREE.Object3D, lamps: Lamp[], look: number) { const many = halo(lamps.length * 2); o.add(many.mesh); o.userData.glim = { many, lamps, look } satisfies Glim; aim(o, 0, 0); return o; }
/** Turns it to who looks from there, metres east and south of the model. */
function aim(o: THREE.Object3D, x: number, z: number) {
  const { many, lamps, look } = o.userData.glim as Glim, c = Math.cos(look * rad), s = Math.sin(look * rad), far = x || z, u = far ? x * c + z * s : 0, v = far ? z * c - x * s : -20; many.n = 0;
  for (const [a, y, b, w, floor] of lamps) { many.tint(many.add(a, y, b, Math.atan2(u - a, b - v), 0, w), tint.set(0x7a5c34)); if (floor !== undefined) many.tint(many.add(a, floor, b, 0, -pi / 2, w * 2.6), tint.set(0x94703c)); } many.done();
}

// ---- The gate of 2020: two columns of basalt from eastern Washington, two beams of red cedar. Its front looks over the meadow to the bay, the path comes from behind.
const GATE = 347.5, APART = 2.84, PLACE: P2 = [6.45, 3.45];
function torii() {
  const floor = new Pile(), stone = new Pile(), p = new Pile(), green = new Pile();
  // The paving follows the ground: slabs with thin joints, and the path to the road.
  const slab = (x0: number, x1: number, z0: number, z1: number, k: number) => { const n = Math.max(1, Math.round((x1 - x0) / 1.1)), m = Math.max(1, Math.round((z1 - z0) / 1.1)), g = 0.012, c = shade(STONE, 0.96 + 0.09 * hash(k, 5)), at = (i: number, j: number): P3 => [mix(x0 + g, x1 - g, i / n), 0.07, mix(z0 + g, z1 - g, j / m)]; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) floor.face(c, at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)); const edge = [at(0, 0), at(n, 0), at(n, m), at(0, m)]; edge.forEach((a, i) => { const b = edge[(i + 1) % 4]; floor.face(shade(c, 0.7), a, b, [b[0], -0.3, b[2]], [a[0], -0.3, a[2]]); }); };
  const [px, pz] = PLACE; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) slab(-px + (i * px) / 2, -px + ((i + 1) * px) / 2, -pz + j * pz, -pz + (j + 1) * pz, i * 2 + j);
  for (let i = 0; i < 9; i++) slab(-1, 1, pz + i * 2.15, pz + (i + 1) * 2.15, i + 20);
  // Columns as nature broke them, rubbed smooth, with some of the brown crust left near the ground.
  for (const s of sides) {
    const x = s * APART, z = -1.9, n = 18, m = 14; stone.foot = [x, z];
    const at = (k: number, j: number): P3 => { const a = ((k % n) / n) * tau, y = (j / m) * 5.62, r = mix(0.395, 0.31, j / m) * (1 + 0.012 * Math.cos(6 * a + s) + 0.018 * Math.sin(a * 2 + y * 0.8 + s)); return [x + Math.cos(a) * r, y - 0.35, z + Math.sin(a) * r]; };
    const out = (k: number): P3 => { const a = ((k % n) / n) * tau; return [Math.cos(a), 0.01, Math.sin(a)]; };
    for (let j = 0; j < m; j++) for (let k = 0; k < n; k++) { const crust = j < 4 && ((k + (s > 0 ? 1 : 10)) % n) < 4 - j, c = crust ? shade(0x8a765a, 0.85 + 0.3 * hash(j, k, 3)) : shade(0x5d6266, 0.97 + 0.06 * hash(j, k, s + 4)); stone.soft(c, [at(k, j), at(k + 1, j), at(k + 1, j + 1), at(k, j + 1)], [out(k), out(k + 1), out(k + 1), out(k)]); }
  }
  // The great beam: straight above, cut square at both ends, and below it bends like a boat. All level on the point between the columns.
  const cedar = 0xcaa27a, mid: P2 = [0, -1.9]; p.foot = mid; stone.foot = null;
  const N = 16, BANDS = 9, TOP = 5.88, HALF = 0.33, at = (i: number, k: number, z: number): P3 => { const t = (i / N) * 2 - 1; return [t * 4.35, mix(5.08 + 0.32 * t * t, TOP, k / BANDS), -1.9 + z]; };
  // The grain runs along the beam. The upper edge has gone dark in the rain, under a thin board that keeps it dry.
  for (const z of [-HALF, HALF]) for (let k = 0; k < BANDS; k++) for (let i = 0; i < N; i++) p.face(shade(cedar, (k > BANDS - 3 ? 0.8 : 1) * (0.9 + 0.16 * hash(k, z > 0 ? 2 : 3) + 0.05 * hash(i, k, 5))), at(i, k, z), at(i + 1, k, z), at(i + 1, k + 1, z), at(i, k + 1, z));
  for (let i = 0; i < N; i++) p.face(shade(cedar, 0.82), at(i, 0, -HALF), at(i + 1, 0, -HALF), at(i + 1, 0, HALF), at(i, 0, HALF)); p.box(0x6b4c38, -4.38, 4.38, TOP, TOP + 0.045, -1.9 - HALF - 0.025, -1.9 + HALF + 0.025);
  for (const i of [0, N]) { p.face(shade(cedar, 1.06), at(i, 0, -HALF), at(i, 0, HALF), at(i, BANDS, HALF), at(i, BANDS, -HALF)); const [x, y, z] = at(i, 4, 0), e = i ? 0.004 : -0.004; for (const q of [0.06, 0.12, 0.18]) for (let k = 0; k < 10; k++) { const a = (k / 10) * tau, b = ((k + 1) / 10) * tau, v = (r: number, c: number): P3 => [x + e, y + Math.sin(c) * r * 1.1, z + Math.cos(c) * r]; p.face(shade(cedar, 0.8), v(q, a), v(q, b), v(q + 0.014, b), v(q + 0.014, a)); } }
  for (let k = 0; k < 5; k++) p.box(shade(cedar, 0.88 + 0.16 * hash(k, 8)), -APART + 0.2, APART - 0.2, 4.12 + k * 0.084, 4.204 + k * 0.084, -2.05, -1.75);
  // A flat stone tells its story to those who stand on the paving, two benches of concrete stand by the path.
  p.foot = [4.6, 4.35]; p.at(4.6, 4.35, 180); const lid: P3[] = [[-0.82, 0.2, 0.34], [0.8, 0.17, 0.36], [0.86, 0.36, -0.3], [-0.78, 0.38, -0.33]]; lid.forEach((a, i) => { const b = lid[(i + 1) % 4]; p.face(0x54585c, a, b, [b[0] * 1.03, -0.3, b[2] * 1.05], [a[0] * 1.03, -0.3, a[2] * 1.05]); }); p.tile([-0.82, 0.21, 0.34], [0.8, 0.18, 0.36], [0.03, 0.18, -0.67], AREA.gate); p.at();
  for (const s of sides) { floor.foot = [s * 2.7, 9.6]; floor.box(shade(STONE, 0.86), s * 2.7 - 0.28, s * 2.7 + 0.28, -0.3, 0.46, 8.6, 10.6, false); } floor.foot = null;
  // Two thin lamps. Two old yews frame the view from the path, lower shrubs stand beside the paving.
  for (const [x, , z] of TORCHES) { p.foot = [x, z]; p.beam(0x2d3130, [x, -0.2, z], [x, 2.6, z], 0.045, 0.04, 6).turned(0x2d3130, [[0.2, 2.92], [0.17, 2.98], [0, 3.02]], x, z, 10); p.glow = LAMP; p.turned(0xfff0cc, [[0.06, 2.6], [0.13, 2.68], [0.15, 2.92]], x, z, 10); p.glow = DARK; }
  for (const [i, [x, z, r, h, n]] of ([[-5.7, 5.8, 1.85, 4.6, 2600], [-3.7, 6.5, 1.05, 1.3, 620], [6.9, 5.8, 1.8, 4.1, 2400], [-7.9, 4.2, 1.2, 1.5, 700], [7.6, 3.7, 0.9, 1, 480], [-4.3, 12.8, 1.5, 2.4, 1400], [4.4, 13.6, 1.4, 2, 900], [-6.2, 8.8, 1.4, 1.9, 850]] as number[][]).entries()) { green.foot = [x, z]; bush(green, x, z, r, h, n, h > 2.2 ? 0x3c5a34 : h > 1.8 ? 0x46643a : 0x5d7a40, i === 3 ? 0xe7d25a : 0, i + 3, h > 2.2); }
  const geese = flock(9), o = group(floor.of('concrete'), stone.of('stone'), ...p.both(), ...green.bushes(), geese.mesh); o.userData = { geese, lawn: GEESE.map(([x, z]): P3 => [x, 0, z]) }; return glimmer(o, TORCHES.map(([x, y, z, w, f]): Lamp => [x, y, z, w, f]), GATE);
}
const TORCHES: Lamp[] = [[3.4, 2.8, 8, 1.7, 0.13], [-2.5, 2.8, 15.6, 1.7, 0.13]];
const GEESE: P2[] = [[-5, -9], [-8, -11.5], [-3.2, -12.6], [1.5, -10.4], [4.4, -13.2], [-10.8, -8.2], [-6.4, -15], [7.6, -16.4], [0.4, -16.6]];

// ---- The lantern that Yokohama gave in 1930, on the island in the road: a round one, its light sits in the shape of a drum.
function lantern() {
  const s = new Pile(), p = new Pile(), green = new Pile(), g = 0x9b978e, n = 20;
  for (let k = 0; k < 12; k++) { const a = (k / 12) * tau + 0.2 * hash(k, 9), r = 1.58 + 0.2 * hash(k, 1); boulder(s, shade(0x827d74, 0.82 + 0.3 * hash(k, 5)), Math.cos(a) * r, Math.sin(a) * r, 0.36 + 0.16 * hash(k, 3), 0.24 + 0.3 * hash(k, 2), k + 1); }
  s.turned(shade(g, 0.86), [[1.42, -0.4], [1.42, 0.22], [1.36, 0.28], [0, 0.28]], 0, 0, 12).turned(shade(g, 0.95), [[0.98, 0.28], [0.98, 0.5], [0.93, 0.55], [0, 0.55]], 0, 0, 12);
  s.turned(g, [[0.66, 0.55], [0.66, 0.66], [0.54, 0.8], [0.37, 0.88], [0.31, 0.98], [0.3, 1.3], [0.37, 1.34], [0.39, 1.41], [0.37, 1.48], [0.3, 1.52], [0.31, 1.86], [0.38, 1.95], [0.6, 2.06], [0.74, 2.2], [0.74, 2.34], [0.66, 2.36], [0.5, 2.37]], 0, 0, n);
  // The drum with its rows of studs, open to the front and the back.
  s.turned(shade(g, 0.98), [[0.45, 2.37], [0.5, 2.44], [0.53, 2.68], [0.5, 2.92], [0.45, 2.99]], 0, 0, n);
  for (let k = 0; k < 18; k++) for (const y of [2.43, 2.93]) { const a = (k / 18) * tau; s.block(shade(g, 1.08), Math.cos(a) * 0.5, y - 0.025, Math.sin(a) * 0.5, 0.05, 0.05, 0.05); }
  for (const e of sides) { s.box(shade(g, 0.8), -0.21, 0.21, 2.49, 2.87, e * 0.5 - 0.03, e * 0.5 + 0.045); p.glow = LAMP; p.face(0x6a5a40, [-0.15, 2.54, e * 0.552], [0.15, 2.54, e * 0.552], [0.15, 2.82, e * 0.552], [-0.15, 2.82, e * 0.552]); p.glow = DARK; for (const x of [-0.05, 0.05]) p.block(0x4c4a45, x, 2.53, e * 0.56, 0.02, 0.3, 0.02); }
  for (const e of sides) { const v = (r: number, k: number): P3 => [e * (0.545 - r * 0.05), 2.68 + Math.sin((k / 12) * tau) * r, Math.cos((k / 12) * tau) * r]; p.glow = LAMP; p.face(0x6a5a40, ...Array.from({ length: 12 }, (_, k) => v(0.115, k))); p.glow = DARK; for (let k = 0; k < 12; k++) s.face(shade(g, 0.85), v(0.115, k), v(0.115, k + 1), v(0.16, k + 1), v(0.16, k)); }
  s.turned(shade(g, 0.93), [[0.4, 2.97], [1.02, 3.0], [1.1, 3.06], [1.08, 3.14], [0.82, 3.27], [0.5, 3.4], [0.26, 3.5], [0.2, 3.54], [0.3, 3.58], [0.31, 3.64], [0.18, 3.68], [0.2, 3.74], [0.24, 3.84], [0.18, 3.95], [0.05, 4.05], [0, 4.08]], 0, 0, n);
  // A plate on a low stone, and azaleas.
  s.at(3.1, 0.3, 20).box(0x77736a, -0.42, 0.42, -0.3, 0.34, -0.2, 0.2, false).face(0x4d5a4e, [-0.32, 0.35, -0.14], [0.32, 0.35, -0.14], [0.32, 0.35, 0.14], [-0.32, 0.35, 0.14]).at(); for (const [i, [x, z]] of ([[-2.6, 1.4], [-2.2, 2.7], [2.4, 2.4], [0.6, 3]] as P2[]).entries()) bush(green, x, z, 0.75, 0.75, 520, 0x4c6b3c, i % 2 ? 0 : 0xc8506e, i + 30);
  return glimmer(group(s.of('stone'), p.painted(), ...green.bushes()), [[0, 2.68, -0.62, 1.5, 0.3], [0, 2.68, 0.62, 1.5]], 270);
}

// ---- The inn of 1927, now the house of the bird people: brick below, dark timber and cream plaster above, a steep roof that sweeps down to a porch on either side.
// The front looks west to the road, +x is north. All outlines after the map, heights after pictures.
const BRICK = 0xc47c66, TRIM = 0xe9dfc3, WX = 6.2, WZ = 6.5;
/** The line of the porch roofs across, from the ridge out and down, with the soft bend at the foot. */
const SWEEP: P2[] = [[0, 5.6], [1.05, 4.3], [2.05, 3.2], [2.75, 2.76]], RIDGE = 6.45;
const sweep = (d: number) => { const a = Math.abs(d); for (let i = 1; i < SWEEP.length; i++) if (a <= SWEEP[i][0]) return mix(SWEEP[i - 1][1], SWEEP[i][1], (a - SWEEP[i - 1][0]) / (SWEEP[i][0] - SWEEP[i - 1][0])); return SWEEP[3][1]; };
type Gap = [x: number, w: number, y0: number, y1: number, what: 'french' | 'lead' | 'door'];
/** A wall that looks to -z at a distance from the middle, with openings set back into it. */
function wall(b: Pile, p: Pile, half: number, z: number, y0: number, y1: number, c: number, gaps: Gap[]) {
  const xs = [-half, half, ...gaps.flatMap(([x, w]) => [x - w / 2, x + w / 2])].sort((a, d) => a - d), D = 0.18;
  for (let i = 1; i < xs.length; i++) { const a = xs[i - 1], d = xs[i]; if (d - a < 1e-3) continue; const g = gaps.find(([x, w]) => (a + d) / 2 > x - w / 2 && (a + d) / 2 < x + w / 2), q = (u: number, v: number) => b.face(c, [d, u, z], [a, u, z], [a, v, z], [d, v, z]); if (!g) q(y0, y1); else { if (g[2] > y0) q(y0, g[2]); q(g[3], y1); } }
  for (const [n, [x, w, a, e, what]] of gaps.entries()) {
    const l = x - w / 2, r = x + w / 2, f = z + D; b.face(shade(c, 0.8), [l, a, z], [l, a, f], [l, e, f], [l, e, z]).face(shade(c, 0.8), [r, a, z], [r, a, f], [r, e, f], [r, e, z]).face(shade(c, 0.7), [l, e, z], [r, e, z], [r, e, f], [l, e, f]);
    // Bricks on end above, a sill below.
    for (let k = 0; k < w / 0.12; k++) b.box(shade(c, 0.82 + 0.25 * hash(k, n, 3)), l + k * 0.12 + 0.006, Math.min(r, l + (k + 1) * 0.12) - 0.006, e, e + 0.22, z - 0.018, z, false);
    if (what === 'lead') { p.tile([r, a, f], [l, a, f], e - a, [AREA.lead, AREA.leadDim, AREA.leadOff][Math.floor(hash(x, z, n) * 3)]); p.box(TRIM, l - 0.03, r + 0.03, a - 0.09, a, z - 0.07, f); for (const q of [l + 0.03, x, r - 0.03]) p.box(TRIM, q - 0.03, q + 0.03, a, e, f - 0.05, f + 0.01, false); p.box(TRIM, l, r, e - 0.06, e, f - 0.05, f, false); }
    else if (what === 'french') { p.glow = ROOM; p.face(0x38444a, [r, a + 0.1, f], [l, a + 0.1, f], [l, e, f], [r, e, f]); p.glow = DARK; for (const s of sides) { const m = x + (s * w) / 4, h = w / 4 - 0.015; for (const q of [m - h + 0.06, m + h - 0.06]) p.box(TRIM, q - 0.06, q + 0.06, a, e, f - 0.06, f, false); p.box(TRIM, m - h, m + h, a, a + 0.34, f - 0.06, f, false).box(TRIM, m - h, m + h, e - 0.13, e, f - 0.06, f, false); } p.block(0x6d6458, x + 0.07, 1.05, f - 0.08, 0.03, 0.16, 0.04); }
    else p.face(0x5b3a2a, [r, a, f], [l, a, f], [l, e, f], [r, e, f]).box(TRIM, l, l + 0.09, a, e, f - 0.06, f, false).box(TRIM, r - 0.09, r, a, e, f - 0.06, f, false).tile([x + 0.3, 1.25, f - 0.01], [x - 0.3, 1.25, f - 0.01], 0.6, AREA.leadDim);
  }
}
/** Posts and rails, split from cedar. */
function rails(p: Pile, a: P2, b: P2, n: number, h = 1.05) { const c = 0xb29c7c, on = (t: number, y: number): P3 => [mix(a[0], b[0], t), y, mix(a[1], b[1], t)]; for (let i = 0; i <= n; i++) { const [x, , z] = on(i / n, 0); p.block(shade(c, 0.8 + 0.2 * hash(i, x)), x, -0.2, z, 0.13, h + 0.25, 0.13); if (i) for (const y of [0.42, 0.84]) p.beam(shade(c, 0.9 + 0.25 * hash(i, y, x)), on((i - 1) / n, y + 0.04 * (hash(i, y) - 0.5)), on(i / n, y), 0.06, 0.05); } }
/** The low edge of split laths around the beds. */
function laths(p: Pile, a: P2, b: P2) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.115), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = mix(a[0], b[0], t), z = mix(a[1], b[1], t), h = 0.33 + 0.07 * hash(i, x), w = 0.035, c = shade(0xb98d5e, 0.8 + 0.4 * hash(i, z, 2)); p.face(c, [x - dx * w, 0, z - dz * w], [x + dx * w, 0, z + dz * w], [x + dx * w, h, z + dz * w], [x - dx * w, h, z - dz * w]); } for (const y of [0.1, 0.25]) p.beam(0x8a8578, [a[0], y, a[1]], [b[0], y, b[1]], 0.008, 0.008, 3); }

const FLUE: P3 = [-5.76, 11.75, -3.73];
/** The notch in each side slope: from where to where it goes, how far out its lip lies, and how high its lip, the foot of its wall and its head are. */
const NOTCH = { z0: -2.5, z1: 3.05, lip: 1.5, y: 3.805, foot: 4.1, head: 5.6 };
function inn() {
  const b = new Pile(), p = new Pile(), green = new Pile();
  // Four walls of brick. Behind the porches there are more doors and windows.
  b.at(0, 0, 0); p.at(0, 0, 0); wall(b, p, WX, -WZ, -1, 2.72, BRICK, [[-5.3, 0.9, 1, 2.1, 'lead'], [-3.05, 1.36, 0.08, 2.32, 'french'], [0, 1.36, 0.08, 2.32, 'french'], [3.05, 1.36, 0.08, 2.32, 'french'], [5.3, 0.9, 1, 2.1, 'lead']]);
  for (const s of sides) { b.at(0, 0, 90 * s); p.at(0, 0, 90 * s); wall(b, p, WZ, -WX, -1, 2.9, BRICK, [[s * -4.6, 1, 0.08, 2.2, 'door'], [s * -2, 1.5, 1, 2.1, 'lead'], [s * 1, 1.5, 1, 2.1, 'lead']]); }
  b.at(0, 0, 180); p.at(0, 0, 180); wall(b, p, WX, -WZ, -1, 2.72, BRICK, [[-3.4, 1.4, 1, 2.1, 'lead'], [0.6, 1, 0.08, 2.2, 'door'], [3.6, 1.4, 1, 2.1, 'lead']]);
  // The upper floor stands out a little over the lower one: plaster between dark timbers.
  const Z = WZ + 0.26;
  for (const [look, back] of [[0, false], [180, true]] as [number, boolean][]) {
    p.at(0, 0, look); p.box(TIMBER, -WX - 0.12, WX + 0.12, 2.62, 2.9, -Z - 0.1, -WZ + 0.05).box(CREAM, -WX, WX, 2.9, 5.2, -Z, -Z + 0.2, false).box(TIMBER, -WX, WX, 4.98, 5.2, -Z - 0.05, -Z, false);
    const holes: [number, number][] = back ? [[-3.4, 1.5], [3.4, 1.5]] : [[-3.8, 1.2], [0, 1.46], [3.8, 1.2]], y0 = 3.72, y1 = 4.96, stile = (x: number, a = 2.9, e = 5) => p.box(TIMBER, x - 0.13, x + 0.13, a, e, -Z - 0.05, -Z, false);
    for (const x of back ? [6.1, 5.3, 4.5, 2.35, 1.6, 0.8] : [6.1, 5.35, 4.55, 3.05, 2.3, 1.42]) for (const s of sides) stile(x * s); if (back) stile(0); for (const [x, w] of holes) { for (const k of w > 1.3 ? [-0.38, 0.38] : [0]) stile(x + k, 2.9, 3.6); p.box(TIMBER, x - w / 2 - (back || x ? 0.12 : 0.62), x + w / 2 + (back || x ? 0.12 : 0.62), 3.56, 3.68, -Z - 0.06, -Z, false); }
    for (const [i, [x, w]] of holes.entries()) {
      const f = -Z - 0.045, l = x - w / 2, q = x + w / 2; p.box(TRIM, l - 0.07, q + 0.07, y0 - 0.06, y1 + 0.02, f, -Z, false).tile([q, y0, f - 0.012], [l, y0, f - 0.012], y1 - y0, back || i ? AREA.lead : AREA.leadDim); for (const m of w > 1.3 ? [x] : [x]) p.box(TRIM, m - 0.03, m + 0.03, y0, y1, f - 0.03, f, false);
      // On a warm day the casements stand open.
      if (!back && i) for (const s of i === 1 ? sides : [-1]) { const h = x + (s * w) / 2, d = i === 1 ? 0.55 : 0.5, u = h + s * d * 0.62, v = f - d * 0.72; p.tile(s > 0 ? [u, y0, v] : [h, y0, f], s > 0 ? [h, y0, f] : [u, y0, v], y1 - y0, AREA.leadOff); for (const [a, e] of [[h, f], [u, v]]) p.beam(TRIM, [a, y0 - 0.02, e], [a, y1 + 0.02, e], 0.035); for (const y of [y0, y1]) p.beam(TRIM, [h, y, f], [u, y, v], 0.035); }
    }
  }
  p.at(); b.at();
  // The roof: a high ridge, two long slopes, and two steep ones that run on over the porches, to a plain edge at the rear.
  const top = 10.5, e = 6.6, tile = (k: number) => shade(SHINGLE, k), hips: [P3, P3][] = [], roof = (k: number, ...q: P3[]) => p.lay(tile(k), q, AREA.shingle), { z0, z1, lip, y: yl, foot, head } = NOTCH;
  for (const s of sides) {
    roof(1, [-WX - 0.15, 5.15, s * 7.2], [WX + 0.15, 5.15, s * 7.2], [RIDGE, head, s * e], [2.4, top, 0], [-2.4, top, 0], [-RIDGE, head, s * e]); roof(0.97, [s * RIDGE, head, -e], [s * RIDGE, head, e], [s * 2.4, top, 0]);
    for (const z of sides) hips.push([[s * 2.4, top, 0], [s * RIDGE, head, z * e]]);
    p.beam(0x33291f, [-WX - 0.1, 5.1, s * 7.24], [WX + 0.1, 5.1, s * 7.24], 0.08).box(0x4b3b30, -WX, WX, 5.1, 5.13, s > 0 ? Z : -7.2, s > 0 ? 7.2 : -Z);
    // The porch gables: outside they run back along the house, inside they end at its wall.
    const x = (d: number) => s * (RIDGE + d), line: P2[] = [SWEEP[0], SWEEP[1], [lip, yl], SWEEP[2], SWEEP[3]];
    for (let i = 1; i < line.length; i++) { const [a, ya] = line[i - 1], [d, yd] = line[i]; for (const [u, v] of d <= lip ? [[-9.65, z0], [z1, e]] : [[-9.65, e]]) roof(1, [x(a), ya, u], [x(d), yd, u], [x(d), yd, v], [x(a), ya, v]); }
    for (let i = 1; i < SWEEP.length; i++) { const [a, ya] = SWEEP[i - 1], [d, yd] = SWEEP[i]; roof(0.98, [s * (RIDGE - a), ya, -9.65], [s * (RIDGE - d), yd, -9.65], [s * (RIDGE - d), yd, -6.5], [s * (RIDGE - a), ya, -6.5]); }
    p.beam(0x33291f, [s * 9.24, 2.68, -9.6], [s * 9.24, 2.68, e], 0.075).beam(0x33291f, [s * 3.66, 2.68, -9.6], [s * 3.66, 2.68, -6.7], 0.075); hips.push([[s * RIDGE, head + 0.02, -9.65], [s * RIDGE, head + 0.02, -e]]);
    // Behind, the slope ends in a board over a wall of cedar shingles.
    for (let i = 1; i < SWEEP.length; i++) { const [a, ya] = SWEEP[i - 1], [d, yd] = SWEEP[i]; p.face(0x4b3b30, [x(a), ya + 0.02, e], [x(d), yd + 0.02, e], [x(d), yd - 0.17, e], [x(a), ya - 0.19, e]).lay(0x8d8a84, [[x(a), 2.66, e - 0.08], [x(d), 2.66, e - 0.08], [x(d), yd - 0.02, e - 0.08], [x(a), ya - 0.02, e - 0.08]], AREA.shake); } p.lay(0x8d8a84, [[s * WX, 2.66, e - 0.08], [x(0), 2.66, e - 0.08], [x(0), head - 0.02, e - 0.08], [s * WX, head - 0.02, e - 0.08]], AREA.shake);
    // The notch: windows stand back in a dark wall, the lower roof runs up to their sill, and shingles cover its cheeks.
    roof(0.96, [x(lip), yl, z0], [x(0), foot, z0], [x(0), foot, z1], [x(lip), yl, z1]); p.face(0x3a302a, [x(0), foot - 0.05, z0], [x(0), foot - 0.05, z1], [x(0), head, z1], [x(0), head, z0]);
    for (const [z, k] of [[z0, 1], [z1, -1]]) { p.lay(0x8d8a84, [[x(0), foot, z], [x(lip), yl, z], [x(1.05), 4.3, z], [x(0), head, z]], AREA.shake); for (const [[a, ya], [d, yd]] of [[line[0], line[1]], [line[1], line[2]]]) p.face(TRIM, [x(a), ya + 0.02, z + k * 0.02], [x(d), yd + 0.02, z + k * 0.02], [x(d) - s * 0.09, yd - 0.09, z + k * 0.02], [x(a) - s * 0.05, ya - 0.13, z + k * 0.02]); p.box(TRIM, Math.min(x(0), x(0.06)), Math.max(x(0), x(0.06)), foot, head - 0.06, Math.min(z, z + k * 0.09), Math.max(z, z + k * 0.09), false); }
    roof(0.99, [x(0), head, z0], [x(0), head, z1], [x(0.16), head - 0.19, z1], [x(0.16), head - 0.19, z0]); p.face(0x33291f, [x(0.16), head - 0.18, z0], [x(0.16), head - 0.18, z1], [x(0.15), head - 0.27, z1], [x(0.15), head - 0.27, z0]).face(0x4b3b30, [x(0.15), head - 0.27, z0], [x(0.15), head - 0.27, z1], [x(0), head - 0.27, z1], [x(0), head - 0.27, z0]);
    for (const [i, z] of [-1.72, 0.22, 2.1].entries()) {
      const y0 = foot + 0.16, y1 = head - 0.3, h = 0.6, X = (d: number) => [Math.min(x(0), x(d)), Math.max(x(0), x(d))] as const, [a, c] = X(0.05), [f, g] = X(0.08); p.box(TRIM, a, c, y0 - 0.07, y1 + 0.03, z - h - 0.06, z + h + 0.06, false).box(TRIM, f, g, y0 - 0.1, y0 - 0.05, z - h - 0.1, z + h + 0.1, false).box(TRIM, f, g, y0, y1, z - 0.045, z + 0.045, false);
      for (const m of sides) { const u = z + (m * h) / 2, w = h / 2 - 0.05; p.glow = i === 1 ? ROOM : NIGHT; p.face(0x2c363b, [x(0.055), y0 + 0.04, u - w], [x(0.055), y0 + 0.04, u + w], [x(0.055), y1 - 0.04, u + w], [x(0.055), y1 - 0.04, u - w]); p.glow = DARK; p.box(TRIM, ...X(0.065), (y0 + y1) / 2 - 0.015, (y0 + y1) / 2 + 0.015, u - w, u + w, false); }
    }
    // Plaster and timber in the gable, on a heavy beam, on posts that stand in threes on piers of brick.
    const g = -9.36; for (const k of sides) for (let i = 1; i < SWEEP.length; i++) { const [a, ya] = SWEEP[i - 1], [d, yd] = SWEEP[i], x = s * RIDGE; p.face(CREAM, [x + k * a, 2.7, g], [x + k * d, 2.7, g], [x + k * d, yd - 0.02, g], [x + k * a, ya - 0.02, g]); }
    for (const d of row(6, 3.9)) p.box(TIMBER, s * RIDGE + d - 0.125, s * RIDGE + d + 0.125, 2.7, sweep(Math.abs(d) + 0.125) - 0.06, g - 0.05, g, false);
    p.box(TIMBER, s * RIDGE - 2.72, s * RIDGE + 2.72, 2.44, 2.76, g - 0.09, g + 0.13).box(TIMBER, s * 8.62 - 0.11, s * 8.62 + 0.11, 2.42, 2.66, -9.3, 6.45).box(TIMBER, s * 4.1 - 0.11, s * 4.1 + 0.11, 2.42, 2.66, -9.3, -WZ).face(0x5d5044, [s * RIDGE - 2.6, 2.7, -9.3], [s * RIDGE + 2.6, 2.7, -9.3], [s * RIDGE + 2.6, 2.7, -6.5], [s * RIDGE - 2.6, 2.7, -6.5]);
    for (const [x, q] of [[8.62, -1], [4.1, 1]]) { b.box(BRICK, s * x + s * (q > 0 ? 0.23 : -0.23) - 0.42, s * x + s * (q > 0 ? 0.23 : -0.23) + 0.42, -0.6, 0.72, -9.58, -8.74, false); p.box(0x8d8575, s * x + s * q * 0.23 - 0.46, s * x + s * q * 0.23 + 0.46, 0.72, 0.8, -9.62, -8.7, false); for (const [u, v] of [[0, 0], [0.46, 0], [0, 0.46]]) p.block(TIMBER, s * (x + q * u), 0.8, -9.38 + v, 0.19, 1.66, 0.19); }
    for (const z of [-6.2, -3, 0.2, 3.3, 6.3]) { for (const v of [-0.13, 0.13]) p.block(TIMBER, s * 8.62, 0, z + v, 0.17, 2.45, 0.17); p.beam(TIMBER, [s * 8.62, 1.9, z + 0.1], [s * 8.62, 2.45, z + 0.75], 0.06).beam(TIMBER, [s * 8.62, 1.9, z - 0.1], [s * 8.62, 2.45, z - 0.75], 0.06); } for (const [a, d] of [[-5.9, -3.3], [-2.7, -0.1], [0.5, 3], [3.6, 6]]) rails(p, [s * 8.62, a], [s * 8.62, d], 1);
    p.box(0xa19b90, Math.min(s * 3.5, s * 9), Math.max(s * 3.5, s * 9), -0.5, 0.08, -9.7, -WZ, false).box(0xa19b90, Math.min(s * WX, s * 9), Math.max(s * WX, s * 9), -0.5, 0.08, -WZ, 6.6, false).box(0x5d5044, Math.min(s * WX, s * (WX - 0.1)), Math.max(s * WX, s * (WX - 0.1)), 2.85, head - 0.1, -WZ, WZ, false); { const a = s * 6.4 - 1, d = s * 6.4 + 1; p.face(0xa8a297, [a, 0.075, -9.7], [d, 0.075, -9.7], [d, -0.3, -13.7], [a, -0.3, -13.7]); for (const x of [a, d]) p.face(0x8d877c, [x, 0.075, -9.7], [x, -0.3, -13.7], [x, -0.6, -13.7], [x, -0.6, -9.7]); }
    // A lamp under each porch.
    p.beam(0x2a2623, [s * RIDGE, 2.7, -8], [s * RIDGE, 2.45, -8], 0.015, 0.015, 3); p.glow = LAMP; p.block(0xffe9bd, s * RIDGE, 2.17, -8, 0.2, 0.26, 0.2); p.glow = DARK; p.block(0x2a2623, s * RIDGE, 2.43, -8, 0.27, 0.05, 0.27);
  }
  for (const [a, d] of [...hips, [[-2.4, top, 0], [2.4, top, 0]] as [P3, P3]]) p.beam(shade(SHINGLE, 0.78), [a[0], a[1] - 0.01, a[2]], [d[0], d[1] - 0.01, d[2]], 0.085, 0.085, 4);
  // The chimney, held by two iron rods.
  const [cx, ch, cz] = FLUE, slope = (x: number) => top - ((Math.abs(x) - 2.4) * (top - head)) / (RIDGE - 2.4), steel = 0x5c6062; b.box(BRICK, cx - 0.36, cx + 0.36, 5.4, ch - 0.6, cz - 0.4, cz + 0.4, false); for (const [y, h, w] of [[ch - 0.6, 0.14, 0.05], [ch - 0.46, 0.14, 0.09]]) b.box(0xb26a55, cx - 0.36 - w, cx + 0.36 + w, y, y + h, cz - 0.4 - w, cz + 0.4 + w); for (const y of [10.24, 8.54]) p.box(steel, cx - 0.375, cx + 0.375, y, y + 0.1, cz - 0.415, cz + 0.415);
  p.box(0xc06a44, cx - 0.2, cx + 0.2, ch - 0.32, ch, cz - 0.2, cz + 0.2); for (const [q, k] of [[cz - 0.41, 0.24], [cz + 0.41, 0.24]]) p.face(0x80827f, [cx + 0.38, slope(cx + 0.38) - 0.04, q], [cx - 0.38, slope(cx - 0.38) - 0.04, q], [cx - 0.38, slope(cx - 0.38) + k, q], [cx + 0.38, slope(cx + 0.38) + k, q]); p.box(0x80827f, cx - 0.375, cx - 0.36, slope(cx - 0.4) - 0.1, slope(cx - 0.38) + 0.24, cz - 0.41, cz + 0.41, false).face(0x80827f, [cx - 0.37, slope(cx - 0.37) + 0.03, cz - 0.5], [cx - 0.56, slope(cx - 0.56) + 0.025, cz - 0.5], [cx - 0.56, slope(cx - 0.56) + 0.025, cz + 0.5], [cx - 0.37, slope(cx - 0.37) + 0.03, cz + 0.5]);
  for (const [x, z, y] of [[-1.8, -5.56, 10.29], [-3.83, -4.87, 8.59]]) { const h = top + (z * (top - 5.15)) / 7.2; p.beam(0x2d2a28, [cx + 0.38, y, cz - 0.3], [x, h + 0.12, z], 0.022, 0.022, 4).beam(0x2d2a28, [x, h - 0.05, z], [x, h + 0.14, z], 0.03, 0.03, 5); } p.block(0x4c4740, 1.6, 8.2, -2.95, 0.35, 0.3, 0.35);
  // The garden of native plants: beds in a low edge of laths, a rail fence, and the name on a board.
  for (const [x0, x1, z0, z1] of [[-5.1, 5.1, -12.7, -10], [7.7, 12.4, -12.7, -10.2], [-12.4, -7.7, -12.7, -10.2]]) { p.face(0x5b4635, [x0, 0.05, z0], [x1, 0.05, z0], [x1, 0.05, z1], [x0, 0.05, z1]); const c: P2[] = [[x0, z1], [x0, z0], [x1, z0], [x1, z1]]; for (let i = 1; i < 4; i++) laths(p, c[i - 1], c[i]); }
  rails(p, [-3.6, -9.7], [3.6, -9.7], 4); rails(p, [9.4, -9.6], [13, -9.6], 2); rails(p, [-9.4, -9.6], [-13, -9.6], 2); p.box(0xa19b90, -3.6, 3.6, -0.5, 0.06, -9.4, -WZ, false);
  const plants: [number, number, number, number, number][] = [[-4.4, -10.7, 0.5, 0.9, 1], [-3.2, -11.6, 0.42, 0.6, 0], [-2.3, -10.6, 0.5, 1.1, 2], [-1.1, -11.9, 0.38, 0.5, 3], [0.2, -10.7, 0.45, 0.8, 0], [1.5, -11.8, 0.4, 0.6, 2], [2.5, -10.7, 0.5, 1.2, 1], [3.7, -11.7, 0.45, 0.7, 0], [4.5, -10.7, 0.45, 0.9, 3], [8.5, -11.6, 0.5, 0.9, 2], [9.7, -10.8, 0.5, 1, 1], [11.2, -11.7, 0.5, 0.8, 0], [-8.6, -11.4, 0.5, 0.9, 1], [-10, -11.7, 0.5, 0.7, 0], [-11.4, -10.9, 0.5, 1, 2]];
  plants.forEach(([x, z, w, h, k], i) => bush(green, x, z, w, h, 330, [0x5c7a3e, 0x476537, 0x6b7f45, 0x7c8a5c][k], [0, 0xe58ba6, 0xf2efe6, 0xa583c4][k], i + 50)); for (let i = 0; i < 26; i++) p.beam(shade(0x4d6b35, 0.8 + 0.4 * hash(i, 9)), [s4(i, 3.98), 0.1 + i * 0.09, -9.28], [s4(i + 1, 3.98), 0.19 + i * 0.09, -9.24], 0.09, 0.08, 4);
  p.at(0, -12.35, 0); for (const x of sides) p.block(0x4f3828, x * 1.12, -0.2, 0, 0.13, 1.35, 0.13); p.box(0x4f3828, -1.2, 1.2, 0.42, 1.02, -0.04, 0.05).tile([1.08, 0.52, -0.05], [-1.08, 0.52, -0.05], 0.4, AREA.inn).at();
  // The board with the map under its own little roof, and the feeder for the birds.
  p.at(11.4, -9.1, 20); for (const x of sides) p.block(0x6b4e37, x * 0.72, -0.2, 0, 0.13, 2.3, 0.13); p.box(0x6b4e37, -0.68, 0.68, 0.85, 1.85, -0.03, 0.04).tile([0.62, 0.9, -0.045], [-0.62, 0.9, -0.045], 0.9, AREA.map); for (const k of sides) p.face(0x5e574a, [-0.95, 2.42, 0], [0.95, 2.42, 0], [0.95, 2.05, k * 0.5], [-0.95, 2.05, k * 0.5]); p.at();
  const [fx, fz] = FEEDER; p.beam(0x35302b, [fx, -0.2, fz], [fx, 2.2, fz], 0.03, 0.03, 5).block(0xb08a5e, fx, 1.72, fz, 0.4, 0.04, 0.4).block(0xd9c9a0, fx, 1.76, fz, 0.18, 0.24, 0.18); for (const k of sides) p.face(0x7c4a35, [fx - 0.25, 2.2, fz], [fx + 0.25, 2.2, fz], [fx + 0.25, 1.98, fz + k * 0.25], [fx - 0.25, 1.98, fz + k * 0.25]);
  // The lamp by the kerb.
  p.beam(0x857d70, [-1.4, -0.2, -13.1], [-1.4, 6.3, -13.1], 0.085, 0.06, 8).box(0x5b5850, -1.72, -1.08, 6.25, 6.45, -13.5, -12.75); p.glow = LAMP; p.box(0xfff0cc, -1.64, -1.16, 6.2, 6.25, -13.4, -12.85); p.glow = DARK;
  const smoke = puffs(16), birds = new Many(chickadee(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), 5, false), o = group(b.of('brick'), ...p.both(), ...green.bushes(), smoke.mesh, birds.mesh); o.userData = { smoke, birds, eye: [0, -20] }; return glimmer(o, [...sides.map((s): Lamp => [s * RIDGE, 2.3, -8, 2.1, 0.11]), ...[-3.05, 0, 3.05].map((x): Lamp => [x, 1.3, -WZ - 0.75, 1.5, 0.115]), [-1.4, 6.15, -13.1, 2.2, 0.06]], 270);
}
/** A stem that winds around a post. */
const s4 = (i: number, x: number) => -x + 0.12 * Math.sin(i * 1.1);
const FEEDER: P2 = [4.6, -12.0];
/** A small grey bird with a black cap, wings half open. */
function chickadee() { const p = new Pile(); p.beam(0xcfc6b4, [0, 0.045, -0.035], [0, 0.05, 0.05], 0.034, 0.02, 5).beam(0x1f1d1c, [0, 0.075, -0.06], [0, 0.075, -0.015], 0.02, 0.026, 5).beam(0x6d6f70, [0, 0.055, 0.05], [0, 0.06, 0.13], 0.016, 0.02, 4); for (const s of sides) p.face(0x6d6f70, [s * 0.02, 0.07, -0.02], [s * 0.1, 0.075, 0], [s * 0.09, 0.07, 0.05], [s * 0.02, 0.06, 0.05]); return p.geometry(); }
function innLife(o: THREE.Object3D, time: number) {
  const { smoke, birds, eye } = o.userData as { smoke: Many; birds: Many; eye: P2 }, [x, y, z] = FLUE; smoke.n = birds.n = 0;
  for (let i = 0; i < smoke.max; i++) { const t = (time * 0.07 + i / smoke.max) % 1, r = 0.8 + t * 3.4, a = x + t * t * 4 + 0.3 * Math.sin(i * 7 + time * 0.3) * t, b = z + t * 1.7; smoke.add(a, y + t * 5.4, b, Math.atan2(eye[0] - a, b - eye[1]), 0, r * Math.min(1, 0.35 + t * 5) * Math.min(1, (1 - t) * 4 + 0.02)); } smoke.done();
  // Each bird sits on the feeder for a while, then whirs to the roof edge and back.
  for (let i = 0; i < birds.max; i++) { const t = (time * 0.11 + hash(i, 3)) % 1, up = t < 0.5 ? 0 : t < 0.58 ? (t - 0.5) / 0.08 : t < 0.92 ? 1 : (1 - t) / 0.08, a = (i / birds.max) * tau, s = up * up * (3 - 2 * up), fly = up > 0 && up < 1; birds.add(mix(FEEDER[0] + Math.cos(a) * 0.15, 1 + i * 0.7, s), mix(1.76, 5.2, s) + (fly ? 0.5 * Math.sin(up * pi) + 0.04 * Math.sin(time * 40) : 0), mix(FEEDER[1] + Math.sin(a) * 0.15, -7.24, s), a + (fly ? 1.5 : 0.4 * Math.sin(time * 2 + i)), fly ? 0.3 : -0.2 * Math.max(0, Math.sin(time * 5 + i)), 1.25); } birds.done();
}

// ---- Leschi: small yachts side by side under blue covers, old wooden docks, a floating breakwater against the waves of the lake.
type Dock = [a: P2, b: P2, wide: number, step: number, long: number, sides: number[]];
const DOCKS: Dock[] = [
  // South, in front of the park: two long docks and the way across from the shore.
  [[2.9, -33.9], [-11.3, 14], 2.6, 3.75, 7.4, [-1]], [[-11.3, 14], [-31.8, 85.8], 2.6, 3.75, 7.4, [-1, 1]], [[39.1, -36.7], [21.7, 23.7], 2.4, 3.75, 7.8, [-1, 1]], [[21.7, 23.7], [6.5, 76.3], 2.4, 3.75, 7.4, [-1, 1]], [[-44.1, 4.3], [-11.3, 14], 2, 0, 0, []], [[-11.3, 14], [21.7, 23.7], 1.8, 0, 0, []],
  // North, behind the houses on the water.
  [[41, -113.8], [58.5, -113.8], 1.8, 4.4, 7, [1]], [[59.1, -155.5], [89.5, -143.1], 1.9, 4.2, 7.6, [-1, 1]], [[67.2, -185.4], [102.8, -172.1], 1.9, 4.2, 7.6, [-1, 1]], [[40.5, -190], [68.5, -190.2], 1.9, 4.2, 7, [-1]], [[68.5, -190.2], [55.7, -142.7], 1.9, 0, 0, []], [[41, -214.3], [118.1, -213.1], 2.2, 4.5, 8.6, [-1, 1]], [[43, -249.5], [93.5, -250.5], 2, 4.5, 8.8, [-1, 1]],
  [[70, -308.2], [131, -279.5], 2, 4.7, 9, [-1, 1]], [[85.4, -346.8], [141, -322.5], 2, 4.7, 9, [-1, 1]], [[97.5, -375.8], [157.9, -351.5], 2.2, 4.7, 7.5, [1]], [[112.6, -369.3], [117.3, -439.5], 1.8, 3.9, 6.2, [-1, 1]], [[130, -362.4], [137, -440.3], 1.8, 3.9, 6.4, [-1, 1]], [[153.3, -353.3], [161.2, -432.3], 1.8, 3.9, 6.6, [-1, 1]],
];
/** The breakwater, piece by piece, and its short arm in the south. */
const BREAK: [P2, P2][] = [[[73.9, -50.2], [69.1, -31.1]], [[68.6, -28.8], [62.2, -10.3]], [[57, 9.8], [50.8, 30.1]], [[50.2, 32.4], [44, 52.8]], [[42.9, 56.1], [36.7, 76.5]], [[36.1, 77.9], [30.8, 96.7]], [[10.8, 93.1], [-14, 88.9]], [[-14, 88.9], [-40.1, 84.4]], [[83.3, -119.1], [76, -99.4]], [[119.1, -246.5], [133.1, -245.5]], [[133.1, -245.5], [151, -290.6]], [[151, -290.6], [170.7, -340.4]], [[170, -346], [172.8, -369.6]], [[173.7, -377.2], [175.4, -401.2]], [[176.5, -409.8], [180.6, -433.8]], [[173, -439.9], [151.8, -446.4]], [[133, -453], [112.7, -444.5]]];
const WHITE = 0xf4f2ea, HULLS = [WHITE, WHITE, 0xf0ede2, WHITE, 0xe8ecec, WHITE, 0xe3b92c, WHITE, 0x35557e, WHITE, 0xb9cdb4, WHITE, WHITE, 0xb23a35, WHITE, WHITE, 0x7d2c2e, WHITE, 0xf0ede2, WHITE], MASTS = [0xd4d7d6, 0xd4d7d6, 0xf0efe9, 0x24262a, 0xb4b9bb, 0x24262a, 0xd4d7d6, 0x9a6b42], CANVAS = [0x2a5fae, 0x2a5fae, 0x3f86c6, 0x24488c, 0x1d1f24, 0x24488c, 0x6d3436, 0x2f7a5a, 0x3b9aa6, 0x2a5fae];
interface Boat { x: number; z: number; yaw: number; size: number; tall: number; sails: boolean; hull: number; canvas: number; mast: number; tent: boolean; seed: number }
const along = ([a, b]: readonly [P2, P2, ...unknown[]]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { l, d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] as P2, n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as P2 }; };
const pick = <T,>(a: T[], k: number) => a[Math.floor(k * a.length)];
const BOATS: Boat[] = DOCKS.flatMap(([a, b, wide, step, long, which], k) => {
  const out: Boat[] = []; if (!step) return out; const { l, d, n } = along([a, b]), count = Math.floor((l - 1.5) / step);
  for (const s of which) for (let i = 0; i < count; i++) {
    const r = (q: number) => hash(k * 7 + s, i, q); if (r(1) < 0.09) continue;
    const south = k < 6, L = long * (0.8 + 0.22 * r(2)), t = 1.2 + (i + 0.5) * step + (i % 2 ? -0.18 : 0.18), off = s * (wide / 2 + 0.55 + L / 2), out_ = r(3) < 0.72 ? -1 : 1;
    out.push({ x: a[0] + d[0] * t + n[0] * off, z: a[1] + d[1] * t + n[1] * off, yaw: Math.atan2(n[0] * s * out_, -n[1] * s * out_), size: L / 8, tall: 0.88 + 0.26 * r(4), sails: r(5) < (south ? 0.88 : 0.55), hull: pick(HULLS, r(6)), canvas: pick(CANVAS, r(7)), mast: pick(MASTS, r(9)), tent: r(8) < 0.3, seed: k * 100 + i * 2 + (s > 0 ? 1 : 0) });
  }
  return out;
});
type Line = [z: number, top: number, low: number, high: number][];
/** The sides of a hull with the darker paint under water, and the deck. */
function shell(side: Pile, p: Pile, line: Line, under: number, deck: number) {
  const k = 0.32, at = (i: number, s: number): P3[] => { const [z, w, l, h] = line[i]; return [[s * l, -0.3, z], [s * mix(l, w, k), 0.14, z], [s * w, h, z]]; };
  for (let i = 1; i < line.length; i++) { for (const s of sides) { const a = at(i - 1, s), b = at(i, s); p.face(under, a[0], b[0], b[1], a[1]); side.face(0xffffff, a[1], b[1], b[2], a[2]); p.beam(0x6b5a45, a[2], b[2], 0.035, 0.035, 3); } const [a, wa, , ha] = line[i - 1], [b, wb, , hb] = line[i]; p.face(deck, [-wa, ha, a], [wa, ha, a], [wb, hb, b], [-wb, hb, b]); }
  const [z, w, l, h] = line[line.length - 1]; side.face(0xffffff, [-mix(l, w, k), 0.14, z], [mix(l, w, k), 0.14, z], [w, h, z], [-w, h, z]); p.face(under, [-l, -0.3, z], [l, -0.3, z], [mix(l, w, k), 0.14, z], [-mix(l, w, k), 0.14, z]);
}
const SLOOP: Line = [[-4, 0.04, 0.01, 1.06], [-3.3, 0.5, 0.26, 0.99], [-2.2, 0.94, 0.64, 0.91], [-0.6, 1.25, 0.98, 0.84], [1.4, 1.25, 0.98, 0.8], [2.9, 1.05, 0.76, 0.81], [3.9, 0.84, 0.5, 0.84]], CRUISER: Line = [[-4, 0.05, 0.02, 1.55], [-3, 0.95, 0.34, 1.4], [-1.4, 1.42, 0.95, 1.2], [1.2, 1.5, 1.24, 1.02], [3.9, 1.36, 1.18, 0.96]];
/** A yacht of eight metres. The bow points to -z, the water is at 0. Its sides are a drawing of their own, because each has another colour. */
function sloop(side: Pile) {
  const p = new Pile(), white = 0xf1efe7, steel = 0xb9bfc2, mast = 0xd4d7d6, up = 10.4, my = -0.75; shell(side, p, SLOOP, 0x8d3a34, 0xdedacd);
  // The cabin with its long windows, the hatch, the well with its seats.
  const roof: P2[] = [[-2.5, 0.34], [-1.7, 0.66], [1.15, 0.8]]; for (let i = 1; i < 3; i++) { const [a, u] = roof[i - 1], [b, v] = roof[i], h = i > 1 ? 1.32 : 1.26; for (const s of sides) { const o = (x: number, z: number, y: number, k: number): P3 => [s * x * k, y, z]; p.face(white, o(u, a, 0.86, 1), o(v, b, 0.8, 1), o(v, b, 1.38, 0.9), o(u, a, h - 0.02, 0.9)); if (i > 1) for (const [c, d] of [[-1.4, -0.35], [-0.1, 0.85]]) p.face(0x222b32, [s * (mix(u, v, (c - a) / (b - a)) * 0.965 + 0.012), 1.04, c], [s * (mix(u, v, (d - a) / (b - a)) * 0.965 + 0.012), 1.04, d], [s * (mix(u, v, (d - a) / (b - a)) * 0.92 + 0.012), 1.25, d - 0.08], [s * (mix(u, v, (c - a) / (b - a)) * 0.92 + 0.012), 1.24, c + 0.14]); } p.face(0xe9e6dc, [-u * 0.9, h - 0.02, a], [u * 0.9, h - 0.02, a], [v * 0.9, 1.38, b], [-v * 0.9, 1.38, b]); }
  p.face(white, [-0.34, 0.88, -2.5], [0.34, 0.88, -2.5], [0.31, 1.24, -2.5], [-0.31, 1.24, -2.5]).face(0x6a5138, [-0.8, 0.8, 1.15], [0.8, 0.8, 1.15], [0.72, 1.38, 1.15], [-0.72, 1.38, 1.15]).box(0x9d958a, -0.28, 0.28, 1.4, 1.47, 0.2, 1.1, false).box(0x7e776b, -0.5, 0.5, 0.815, 0.83, 1.2, 3.5, false); for (const s of sides) p.box(0xe9e6dc, s * 0.72 - 0.17, s * 0.72 + 0.17, 0.8, 1.04, 1.2, 3.6, false); p.beam(0x8a6a48, [0, 1.12, 3.75], [0, 1.2, 2.7], 0.025, 0.02);
  // Boom, spreaders and the wires that hold them, the rails at both ends, fenders and the small motor at the stern.
  p.beam(mast, [0, 2.05, my], [0, 1.98, 2.7], 0.05).beam(mast, [-0.75, 6, my], [0.75, 6, my], 0.022).beam(0x2d2f31, [0, up, my], [0, up + 0.3, my], 0.008, 0.008, 3).beam(steel, [0, up, my], [0, 1.06, -3.95], 0.012, 0.012, 3).beam(steel, [0, up, my], [0, 0.9, 3.85], 0.012, 0.012, 3); for (const s of sides) p.beam(steel, [0, up - 0.2, my], [s * 0.75, 6, my], 0.011, 0.011, 3).beam(steel, [s * 0.75, 6, my], [s * 1.18, 0.85, my + 0.1], 0.011, 0.011, 3);
  for (const s of sides) { const bow: P3[] = [[0, 1.62, -3.95], [s * 0.5, 1.58, -3.2], [s * 0.86, 1.5, -2.3]], aft: P3[] = [[s * 1.1, 1.4, 2.5], [s * 0.86, 1.44, 3.75], [s * 0.3, 1.44, 3.85]]; for (const q of [bow, aft]) for (let i = 1; i < 3; i++) p.beam(steel, q[i - 1], q[i], 0.014, 0.014, 3).beam(steel, [q[i][0], q[i][1] - 0.58, q[i][2]], q[i], 0.014, 0.014, 3); p.beam(steel, bow[2], aft[0], 0.007, 0.007, 3); for (const z of [-1.1, 1.3]) p.beam(z > 0 ? 0xeceae2 : 0x2f4f86, [s * 1.35, 0.72, z], [s * 1.33, 0.2, z], 0.1, 0.1, 5); }
  p.box(0x1c1e20, -0.62, -0.32, 0.66, 1.12, 3.95, 4.35).box(0x33373a, -0.53, -0.41, -0.2, 0.66, 4.02, 4.2, false); return p.geometry();
}
/** A cruiser of eight metres: high bow, a house of windows, a roof of canvas behind it. */
function cruiser() {
  const p = new Pile(), white = 0xf2f0e8, glass = 0x222d35, steel = 0xbfc4c6; shell(p, p, CRUISER, 0x2c3f5c, 0xddd8ca);
  const ring = (y: number, w: number, z0: number, z1: number, nose: number): P3[] => [[-w * 0.55, y, z0 - nose], [w * 0.55, y, z0 - nose], [w, y, z0 + 0.5], [w, y, z1], [-w, y, z1], [-w, y, z0 + 0.5]], skirt = (c: number, a: P3[], b: P3[]) => a.forEach((q, i) => { const j = (i + 1) % a.length; p.face(c, q, a[j], b[j], b[i]); });
  const a = ring(1.05, 1.12, -2, 1.3, 0.6), b = ring(1.62, 1.1, -1.7, 1.3, 0.35), c = ring(2.3, 1.02, -1.1, 1.3, 0.05), d = ring(2.4, 1.15, -1.3, 2.7, 0.1); skirt(white, a, b); skirt(glass, b, c); skirt(white, c.map(([x, , z]): P3 => [x * 1.05, 2.3, z]), d); p.face(0xe6e3d8, ...d); for (const x of sides) { for (const z of [-0.2, 0.6]) p.block(white, x * 1.07, 1.62, z, 0.07, 0.7, 0.08); p.beam(steel, [x * 1.05, 1, 2.6], [x * 1.05, 2.32, 2.6], 0.025, 0.025, 4); }
  p.beam(steel, [0, 2.4, 0.4], [0, 3.9, 0.55], 0.025, 0.015, 4).box(0xeceae2, -0.35, 0.35, 2.62, 2.76, 0.25, 0.55).box(0x35506e, -1.1, 1.1, 0.98, 1.35, 3.1, 3.6, false); for (const s of sides) { const rail: P3[] = [[0, 2.2, -4], [s * 0.88, 2, -3], [s * 1.33, 1.78, -1.5]]; for (let i = 1; i < 3; i++) p.beam(steel, rail[i - 1], rail[i], 0.018, 0.018, 3).beam(steel, [rail[i][0], rail[i][1] - 0.62, rail[i][2]], rail[i], 0.018, 0.018, 3); for (const z of [-0.7, 2]) p.beam(0x2f4f86, [s * 1.6, 0.95, z], [s * 1.56, 0.35, z], 0.12, 0.12, 5); }
  return p.geometry();
}
/** From afar all have the same hull, and one of two tops. */
function afar(what: 'hull' | 'sails' | 'house') {
  const p = new Pile(), w = 1.3, h = 0.9, o: P2[] = [[0, -4], [w * 0.75, -2.2], [w, 0.4], [w * 0.7, 3.9], [-w * 0.7, 3.9], [-w, 0.4], [-w * 0.75, -2.2]], y = (z: number) => h + (z < -2 ? 0.16 : 0);
  if (what === 'hull') { o.forEach(([x, z], i) => { const [a, b] = o[(i + 1) % 7]; p.face(0xffffff, [x * 0.8, -0.2, z], [a * 0.8, -0.2, b], [a, y(b), b], [x, y(z), z]); }); return p.geometry(); }
  p.face(0xdedacd, ...o.map(([x, z]): P3 => [x, y(z), z]));
  if (what === 'sails') { for (const s of sides) p.face(0x59636a, [s * 0.62, 0.85, -1.8], [s * 0.76, 0.85, 1.1], [s * 0.68, 1.36, 1.1], [s * 0.56, 1.28, -1.7]); p.face(0xf1efe7, [-0.56, 1.28, -1.7], [0.56, 1.28, -1.7], [0.68, 1.36, 1.1], [-0.68, 1.36, 1.1]).face(0xe9e6dc, [-0.6, 0.9, -1.8], [0.6, 0.9, -1.8], [0.56, 1.28, -1.7], [-0.56, 1.28, -1.7]).face(0x6a5138, [-0.76, 0.9, 1.1], [0.76, 0.9, 1.1], [0.68, 1.36, 1.1], [-0.68, 1.36, 1.1]); }
  else p.box(0xf2f0e8, -1.08, 1.08, 0.9, 1.55, -2.3, 1.3, false).box(0x26313a, -1.05, 1.05, 1.55, 2.2, -1.8, 1.3, false).box(0xf2f0e8, -1.12, 1.12, 2.2, 2.34, -1.4, 2.7, false);
  return p.geometry();
}
/** Canvas: one metre long, one to either side and one high. Thin it is a rolled sail, wide it is a tent over the deck. */
function canvas() { const p = new Pile(), a: P2[] = [[-1, 0], [-0.62, 0.66], [0, 1], [0.62, 0.66], [1, 0]], on = ([x, y]: P2, z: number): P3 => [z ? x * 0.7 : x, z ? y * 0.72 : y, z]; for (let i = 1; i < 5; i++) p.face(i === 2 || i === 3 ? 0xffffff : 0xe6e6e6, on(a[i - 1], 0), on(a[i], 0), on(a[i], 1), on(a[i - 1], 1)); for (const z of [0, 1]) p.face(0xdedede, ...a.map((q) => on(q, z))); return p.geometry(); }
const ROLL = new THREE.Matrix4().makeScale(0.2, 0.5, 3.35).setPosition(0, 2.02, -0.75), MAST = new THREE.Matrix4().makeRotationX(-pi / 2).scale(new THREE.Vector3(0.062, 0.12, 9.1)).setPosition(0, 1.3, -0.69), TENTS = [new THREE.Matrix4().makeScale(1.1, 1.02, 2.9).setPosition(0, 1.05, 0.9), new THREE.Matrix4().makeScale(0.95, 0.72, 3.5).setPosition(0, 1.02, -2.1)];

/** Posts with a small lamp along the docks. */
const POSTS: P2[] = DOCKS.flatMap((q, k) => { const { l, d, n } = along(q), many = q[3] ? Math.round(l / 15) : 0; return Array.from({ length: many }, (_, i): P2 => { const t = ((i + 0.5) / many) * l, s = (i + k) % 2 ? 1 : -1; return [q[0][0] + d[0] * t + n[0] * s * (q[2] / 2 - 0.16), q[0][1] + d[1] * t + n[1] * s * (q[2] / 2 - 0.16)]; }); });
const HERON: P3 = [28.6, 1.75, 101.6];
/** Planks across a straight dock, a beam along either edge. low: how far down its sides go, piece: how long each piece is, open: where the edge beams begin. */
function boardwalk(p: Pile, a: P2, b: P2, wide: number, y: number, seed: number, low = -0.25, piece = 3.6, open = 0) {
  const { l, d, n } = along([a, b]), m = Math.max(1, Math.round(l / piece)), [px, py, pw, ph] = AREA.planks, half = piece < 3, at = (t: number, s: number, h: number): P3 => [a[0] + d[0] * t + n[0] * s * wide / 2, h, a[1] + d[1] * t + n[1] * s * wide / 2], over: P3 = [-n[0] * wide, 0, -n[1] * wide];
  for (let i = 0; i < m; i++) { const u = (i / m) * l, v = ((i + 1) / m) * l; p.tile(at(u, 1, y), at(v, 1, y), over, half ? [px + (i % 2) * (pw / 2), py, pw / 2, ph] : AREA.planks, shade(0xffffff, 0.84 + 0.16 * hash(i, seed, 2))); if (half || !i) { const e = half ? v : l; for (const s of sides) p.face(0x574d42, at(u, s, y - 0.02), at(e, s, y - 0.02), at(e, s, low), at(u, s, low)); if (u >= open) for (const s of sides) p.beam(0x877c6d, at(u, s * 0.97, y + 0.06), at(e, s * 0.97, y + 0.06), 0.075); } }
  for (const t of [0, l]) p.face(0x574d42, at(t, -1, y - 0.02), at(t, 1, y - 0.02), at(t, 1, low), at(t, -1, low));
}
function marina() {
  const p = new Pile(), Y = 0.5;
  const planks = (a: P2, b: P2, wide: number, y: number, seed: number) => boardwalk(p, a, b, wide, y, seed);
  const pile = (x: number, z: number, h = 2.1) => { p.beam(0x54483b, [x, -0.6, z], [x, h, z], 0.17, 0.16, 6).turned(0xeceae2, [[0.2, h - 0.04], [0.2, h + 0.05], [0, h + 0.32]], x, z, 6); };
  for (const [k, [a, b, wide, step, long, which]] of DOCKS.entries()) {
    const { l, d, n } = along([a, b]); planks(a, b, wide, Y, k);
    if (step) for (const s of which) for (let i = 0; i <= Math.floor((l - 1.5) / step); i += 2) { const t = 1.2 + i * step, on = (o: number): P2 => [a[0] + d[0] * t + n[0] * s * o, a[1] + d[1] * t + n[1] * s * o]; planks(on(wide / 2), on(wide / 2 + long * 0.78), 0.72, Y - 0.06, k * 50 + i + s); if ((i / 2 + k) % 2 === 0) pile(...on(wide / 2 + long * 0.78 + 0.2)); }
    else for (const s of sides) pile(a[0] + d[0] * l * 0.5 + n[0] * s * (wide / 2 + 0.2), a[1] + d[1] * l * 0.5 + n[1] * s * (wide / 2 + 0.2));
  }
  for (const [i, [a, b]] of BREAK.entries()) { planks(a, b, 2.3, 0.62, 900 + i); const { l, d, n } = along([a, b]); for (const t of [1.2, l - 1.2]) for (const s of sides) pile(a[0] + d[0] * t + n[0] * s * 1.35, a[1] + d[1] * t + n[1] * s * 1.35, 1.6); }
  for (const [x, z] of POSTS) { p.block(0xdfe0da, x, Y, z, 0.2, 0.9, 0.2); p.glow = LAMP; p.block(0xfff1cf, x, Y + 0.9, z, 0.24, 0.16, 0.24); p.glow = DARK; p.block(0x5c6468, x, Y + 1.06, z, 0.27, 0.04, 0.27); }
  // The first long dock carries small boats on its landward side: turned over, or under a cover. Lockers, a red box for the fire hose, a shed.
  { const [a, b] = DOCKS[0], { l, d, n } = along([a, b]), at = (t: number, s: number): P2 => [a[0] + d[0] * t + n[0] * s, a[1] + d[1] * t + n[1] * s], turn = Math.atan2(n[0], -n[1]) / rad; planks(at(1, 3.1), at(l - 3, 3.1), 3.6, Y - 0.03, 77);
    for (let i = 0; i < 12; i++) { const [x, z] = at(6.4 + i * 3.35, 3.3 + 0.3 * hash(i, 6)), c = pick([0xf1efe7, 0xf1efe7, 0x2a5fae, 0x9a3a34, 0xe9d9a6, 0x55606a, 0x3b9aa6], hash(i, 5)), k = 0.9 + 0.25 * hash(i, 7), up: P2[] = [[-2.1, 0.04], [-1.2, 0.62], [0.5, 0.74], [2, 0.5]]; p.at(x, z, turn + 8 * (hash(i, 8) - 0.5), Y); for (let j = 1; j < 4; j++) for (const s of sides) { const [q, e] = up[j - 1], [r, f] = up[j]; p.face(c, [s * e * k, 0.08, q], [s * f * k, 0.08, r], [s * f * 0.62 * k, 0.42, r], [s * e * 0.62 * k, 0.4, q]).face(shade(c, 1.05), [s * e * 0.62 * k, 0.4, q], [s * f * 0.62 * k, 0.42, r], [0, 0.52, r], [0, 0.48, q]); } p.face(shade(c, 0.85), [-0.5 * k, 0.08, 2], [0.5 * k, 0.08, 2], [0.31 * k, 0.42, 2], [0, 0.52, 2], [-0.31 * k, 0.42, 2]); if (hash(i, 9) < 0.4) p.beam(0xd4d7d6, [0, 0.5, -0.6], [0, 5.4, -0.6], 0.035, 0.025, 4); }
    p.at(...at(2.7, 3.3), turn, Y).box(0xe7e5dc, -1.3, 1.3, 0, 1.9, -0.8, 0.8, false).face(0xcfccc2, [-1.4, 1.95, -0.9], [1.4, 1.95, -0.9], [1.4, 2.2, 0], [-1.4, 2.2, 0]).face(0xcfccc2, [-1.4, 1.95, 0.9], [1.4, 1.95, 0.9], [1.4, 2.2, 0], [-1.4, 2.2, 0]).block(0xb9b6ac, -0.35, 0.05, -0.82, 0.8, 1.7, 0.04).at(); }
  for (const [i, k] of [1, 2, 2, 3, 7, 11, 13].entries()) { const [a, b, wide] = DOCKS[k], { l, d, n } = along([a, b]), t = l * (0.22 + 0.19 * (i % 4)), x = a[0] + d[0] * t + n[0] * (wide / 2 - 0.3), z = a[1] + d[1] * t + n[1] * (wide / 2 - 0.3); p.at(x, z, Math.atan2(d[0], -d[1]) / rad, Y); if (i % 3 === 0) p.box(0xb2271f, -0.18, 0.18, 0, 1.25, -0.24, 0.24, false); else p.box(0xe9e7de, -0.28, 0.28, 0, 0.6, -0.65, 0.65, false).box(0xd5d3c9, -0.31, 0.31, 0.6, 0.66, -0.68, 0.68, false); p.at(); }
  // The shore stands high above the lake: a gate with the name, and a gangway of steel down to the docks.
  { const a: P3 = [-44, 3.92, 4.33], b: P3 = [-31.6, Y + 0.05, 8], l = Math.hypot(b[0] - a[0], b[2] - a[2]), d: P2 = [(b[0] - a[0]) / l, (b[2] - a[2]) / l], on = (t: number, s: number, h: number): P3 => [mix(a[0], b[0], t) - d[1] * s, mix(a[1], b[1], t) + h, mix(a[2], b[2], t) + d[0] * s], n = 9, steel = 0xaab1b3;
    for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n; p.face(shade(0x8f9698, 0.94 + 0.1 * hash(i, 4)), on(t, -0.8, 0), on(u, -0.8, 0), on(u, 0.8, 0), on(t, 0.8, 0)); for (const s of sides) p.beam(steel, on(t, s * 0.82, -0.05), on(t, s * 0.82, 1.05), 0.035).beam(steel, on(t, s * 0.82, i % 2 ? 1.05 : 0), on(u, s * 0.82, i % 2 ? 0 : 1.05), 0.028); }
    for (const s of sides) for (const h of [-0.02, 0.55, 1.05]) p.beam(steel, on(0, s * 0.82, h), on(1, s * 0.82, h), h === 0.55 ? 0.02 : 0.045);
    p.at(a[0] - d[0] * 0.5, a[2] - d[1] * 0.5, Math.atan2(-d[0], d[1]) / rad, a[1]); for (const x of sides) p.block(0x47525a, x * 1.2, -0.6, 0, 0.13, 3.55, 0.13); p.box(0x1f3f5c, -1.75, 1.75, 2.5, 2.98, -0.05, 0.05).tile([1.62, 2.55, -0.06], [-1.62, 2.55, -0.06], 0.38, AREA.leschi).tile([-1.62, 2.55, 0.06], [1.62, 2.55, 0.06], 0.38, AREA.leschi); for (let i = 0; i < 8; i++) p.beam(0x5d6a72, [1.1, 0.1, 0.05 + i * 0.13], [1.1, 1.9, 0.05 + i * 0.13], 0.012, 0.012, 3); for (const y of [0.1, 1.05, 1.9]) p.beam(0x5d6a72, [1.1, y, 0], [1.1, y, 1], 0.02); for (const x of sides) p.beam(0x2a2e30, [x * 1.2, 2.95, 0], [x * 1.2, 3.35, 0], 0.03); p.glow = LAMP; for (const x of sides) p.block(0xfff1cf, x * 1.2, 3.35, 0, 0.22, 0.24, 0.22); p.glow = DARK; p.at(); }
  for (const [x, z, y, a] of [[70.5, -36.6, 0.62, 80], [71.1, -39.4, 0.62, 130], [53.9, 20, 0.62, 260], [47, 43, 0.62, 100], [46.6, 44.6, 0.62, 60], [-13.6, 89.3, 0.62, 10], [-15.9, 88.7, 0.62, 330], [40.2, 66.1, 0.62, 45], [140, -262, 0.62, 200], [144.4, -274, 0.62, 90]]) gull(p, x, y, z, a);
  // A heron stands on the last pile, as one always does.
  { const [x, y, z] = HERON, g = 0x7f8b97; pile(x, z, y - 0.3); p.at(x, z, 200, y); for (const s of sides) p.beam(0x5a5236, [s * 0.05, 0, 0], [s * 0.05, 0.42, 0.02], 0.012, 0.014, 3); p.beam(g, [0, 0.52, -0.12], [0, 0.44, 0.32], 0.12, 0.04, 6).beam(0x3b434c, [0, 0.5, 0.05], [0, 0.4, 0.36], 0.1, 0.03, 5).beam(0xa9adb0, [0, 0.58, -0.14], [0, 0.78, -0.24], 0.055, 0.035, 5).beam(0xa9adb0, [0, 0.78, -0.24], [0, 0.98, -0.12], 0.035, 0.03, 5).beam(0xe4e5e2, [0, 0.98, -0.1], [0, 1, -0.24], 0.042, 0.028, 5).beam(0xc99a3c, [0, 1, -0.24], [0, 0.97, -0.44], 0.02, 0.006, 4).beam(0x22262b, [0, 1.02, -0.16], [0, 0.98, 0.06], 0.016, 0.006, 3).at(); }
  const paint = () => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.45 }), flanks = new Pile(), body = sloop(flanks), yachts = BOATS.filter((b) => b.sails).length;
  const fleet = [new Many(body, paint(), 22, true), new Many(flanks.geometry(), paint(), 22, true, true), new Many(cruiser(), paint(), 8, true), new Many(afar('sails'), paint(), yachts, false), new Many(afar('house'), paint(), BOATS.length - yachts, false), new Many(canvas(), paint(), yachts * 3, false, true), new Many(afar('hull'), paint(), BOATS.length, false, true)], glim = halo(POSTS.length * 2), o = group(p.painted(), ...fleet.map((m) => m.mesh), glim.mesh); o.userData = { fleet, glim, close: [], next: 0, near: true, eye: [-30, 40] }; sort(o); return o;
}
const boat = new THREE.Matrix4(), piece = new THREE.Matrix4(), spare = new Float32Array(16);
/** The canvas of a boat goes where the boat goes. */
function dress(m: Many, b: Boat) { for (const local of b.tent ? [MAST, ROLL, TENTS[b.seed % 2]] : [MAST, ROLL]) { if (m.full) return; piece.multiplyMatrices(boat, local).toArray(m.mesh.instanceMatrix.array, m.n * 16); m.tint(m.n++, tint.set(local === MAST ? b.mast : b.canvas)); } }
/** The boats close by are drawn in full, the others only as shapes. */
function sort(o: THREE.Object3D) {
  const { fleet, eye, glim } = o.userData as { fleet: Many[]; eye: P2; glim: Many }, near = BOATS.map((b) => [Math.hypot(b.x - eye[0], b.z - eye[1]), b] as const).sort((a, b) => a[0] - b[0]), close: Boat[] = [], room = [fleet[0].max, fleet[2].max];
  fleet[3].n = fleet[4].n = fleet[6].n = 0; for (const [far, b] of near) { const k = b.sails ? 0 : 1; if (far < 120 && room[k] > 0) { room[k]--; close.push(b); } }
  o.userData.close = close; o.userData.rest = near.map(([, b]) => b).filter((b) => !close.includes(b));
  for (const b of o.userData.rest as Boat[]) { fleet[b.sails ? 3 : 4].add(b.x, 0, b.z, b.yaw, 0, b.size, 0, b.tall); fleet[6].tint(fleet[6].add(b.x, 0, b.z, b.yaw, 0, b.size, 0, b.tall), tint.set(b.sails ? b.hull : WHITE)); } for (const k of [3, 4, 6]) fleet[k].done();
  rock(o, 0); const m = fleet[5]; for (const b of o.userData.rest as Boat[]) if (b.sails) { place(spare, 0, b.x, 0, b.z, b.yaw, 0, b.size, 0, b.tall); boat.fromArray(spare); dress(m, b); } m.done();
  glim.n = 0; for (const [x, z] of POSTS) { glim.tint(glim.add(x, 1.5, z, Math.atan2(eye[0] - x, z - eye[1]), 0, 3.6), tint.set(0x9a7848)); glim.tint(glim.add(x, 0.66, z, 0, -pi / 2, 9), tint.set(0x8a6834)); } glim.done();
}
/** They roll a little, each in its own time. */
function rock(o: THREE.Object3D, time: number) {
  const { fleet, close } = o.userData as { fleet: Many[]; close: Boat[] }, all = fleet[5].n; fleet[0].n = fleet[1].n = fleet[2].n = fleet[5].n = 0;
  for (const b of close) {
    const s = b.seed, y = 0.03 * Math.sin(time * 1.3 + s), pitch = 0.007 * Math.sin(time * 0.9 + s * 2), bank = 0.02 * Math.sin(time * 1.15 + s * 3) + 0.008 * Math.sin(time * 2.3 + s);
    if (!b.sails) { fleet[2].add(b.x, y, b.z, b.yaw, pitch, b.size, bank * 0.7, b.tall); continue; }
    fleet[0].add(b.x, y, b.z, b.yaw, pitch, b.size, bank, b.tall); fleet[1].tint(fleet[1].add(b.x, y, b.z, b.yaw, pitch, b.size, bank, b.tall), tint.set(b.hull)); place(spare, 0, b.x, y, b.z, b.yaw, pitch, b.size, bank, b.tall); boat.fromArray(spare); dress(fleet[5], b);
  }
  for (const k of [0, 1, 2]) fleet[k].done(); if (!time) return;
  // A longer list that still waits for the graphics card must not become shorter.
  const m = fleet[5].mesh.instanceMatrix; if (!m.updateRanges.length) m.addUpdateRange(0, fleet[5].n * 16); m.needsUpdate = true; fleet[5].n = all;
}
/** The game lays plain landing stages in the bay at Leschi. Lines across the open water keep them out, because the real docks are here. */
const BOOMS: P2[][] = [[-34, 58, -43.6], [-40.5, 58, -2.6], [-48.5, 58, 39.4], [-58, 58, 81.4]].map(([a, b, z]) => rect(b - a, 0.2, (a + b) / 2, z));

// ---- Madison Park: the white bathhouse above the beach. The front looks east over the lake, +x is south.
const HX = 6.85, HZ = 10.05, BOARD = 0xf6f5f0, NAVY = 0x2c3848;
/** Boards that lap over each other. from: a corner, d: along the wall, right to left as one sees it from outside. at: which parts of the wall there are at a height. */
function siding(p: Pile, from: P2, d: P2, y0: number, y1: number, c: number, at: (y: number) => P2[], high = 0.22) {
  const n: P2 = [-d[1], d[0]], q = (t: number, k: number, h: number): P3 => [from[0] + d[0] * t + n[0] * k, h, from[1] + d[1] * t + n[1] * k];
  for (let y = y0; y < y1 - 0.01; y += high) { const u = Math.min(y1, y + high), low = at(y + 0.001), up = at(u - 0.001); low.forEach(([a, b], i) => { const [e, f] = up[i] ?? [(a + b) / 2, (a + b) / 2]; p.face(shade(c, 0.97 + 0.05 * hash(Math.round(y * 10), Math.round(b * 7))), q(a, 0.04, y + 0.014), q(b, 0.04, y + 0.014), q(f, 0.005, u), q(e, 0.005, u)).face(shade(c, 0.68), q(a, 0.04, y + 0.014), q(b, 0.04, y + 0.014), q(b, 0.002, y), q(a, 0.002, y)); }); }
}
/** The same for a wall without gaps. a, b: its ends, right to left. */
function boards(p: Pile, a: P2, b: P2, y0: number, y1: number, c = BOARD, high = 0.22) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); siding(p, a, [(b[0] - a[0]) / l, (b[1] - a[1]) / l], y0, y1, c, () => [[0, l]], high); }
/** A frame that stands out from a wall at z which looks to -z. */
function frame(p: Pile, c: number, x: number, y0: number, y1: number, h: number, z: number, wide = 0.09, deep = 0.07) { p.box(c, x - h - wide, x + h + wide, y1, y1 + wide, z - deep, z, true).box(c, x - h - wide, x + h + wide, y0 - wide, y0, z - deep - 0.02, z, true); for (const s of sides) p.box(c, x + s * (h + wide / 2) - wide / 2, x + s * (h + wide / 2) + wide / 2, y0, y1, z - deep, z, false); }
/** White slats over a dark hole, in a frame. h: half its width. */
function louvre(p: Pile, x: number, y0: number, y1: number, h: number, z: number, c = 0xf6f7f8) {
  frame(p, c, x, y0, y1, h, z, 0.09, 0.11); p.face(0x2b3138, [x - h, y0, z - 0.012], [x + h, y0, z - 0.012], [x + h, y1, z - 0.012], [x - h, y1, z - 0.012]);
  const n = Math.max(2, Math.round((y1 - y0) / 0.135)), k = (y1 - y0) / n; for (let i = 0; i < n; i++) { const y = y0 + i * k; p.face(c, [x - h, y + k * 0.08, z - 0.09], [x + h, y + k * 0.08, z - 0.09], [x + h, y + k * 0.66, z - 0.04], [x - h, y + k * 0.66, z - 0.04]).face(shade(c, 0.5), [x - h, y + k * 0.08, z - 0.09], [x + h, y + k * 0.08, z - 0.09], [x + h, y + k * 0.02, z - 0.07], [x - h, y + k * 0.02, z - 0.07]); }
}
function bathhouse() {
  const p = new Pile(), green = new Pile(), E = 3.2, bay = 2.42, B = -HZ + 0.75;
  const outline: P2[] = [[bay, B], [bay, -HZ], [HX, -HZ], [HX, HZ], [-HX, HZ], [-HX, -HZ], [-bay, -HZ], [-bay, B]]; for (let i = 1; i < outline.length; i++) boards(p, outline[i], outline[i - 1], -0.1, E); boards(p, [bay, B], [-bay, B], -0.1, E); p.box(0x9b978d, -HX - 0.03, HX + 0.03, -2.2, -0.08, -HZ - 0.03, HZ + 0.03, false);
  for (const [x, z] of [[HX, -HZ], [-HX, -HZ], [bay, -HZ], [-bay, -HZ], [HX, HZ], [-HX, HZ]]) p.block(0xf3f5f6, x, -0.1, z, 0.14, E + 0.1, 0.14);
  // The roof: four slopes to a flat top. In front the bay cuts into it, with a band of windows at the back of the cut.
  const o = 0.5, e = E + 0.06, k = 2.9, T = 5.75, tx = HX + o - k, tz = HZ + o - k, pitch = (T - e) / k, grey = 0x73797f, roof = (k: number, ...q: P3[]) => p.lay(shade(grey, k), q, AREA.shingle), y = (z: number) => e + pitch * (z + HZ + o), zh = B - 0.24, X = 2.04;
  const low4: P3[] = [[HX + o, e, -HZ - o], [HX + o, e, HZ + o], [-HX - o, e, HZ + o], [-HX - o, e, -HZ - o]], high: P3[] = [[tx, T, -tz], [tx, T, tz], [-tx, T, tz], [-tx, T, -tz]];
  for (let i = 0; i < 3; i++) { const a = low4[i], b = low4[i + 1]; roof(0.97 + 0.03 * i, a, b, high[i + 1], high[i]); p.beam(NAVY, [a[0], a[1] - 0.05, a[2]], [b[0], b[1] - 0.05, b[2]], 0.09).face(0xd9dcdc, [a[0], E - 0.02, a[2]], [b[0], E - 0.02, b[2]], [Math.sign(b[0]) * HX, E - 0.02, Math.sign(b[2]) * HZ], [Math.sign(a[0]) * HX, E - 0.02, Math.sign(a[2]) * HZ]); }
  for (let i = 0; i < 4; i++) p.beam(shade(grey, 0.74), low4[i], high[i], 0.08).beam(shade(grey, 0.74), high[i], high[(i + 1) % 4], 0.08); p.face(shade(grey, 0.6), ...high); roof(1, [-X, y(zh), zh], [X, y(zh), zh], [X, T, -tz], [-X, T, -tz]);
  for (const s of sides) {
    const u = bay + 0.1; roof(1, [s * X, y(zh), zh], [s * X, T, -tz], [s * tx, T, -tz], [s * u, e, -HZ - o]); roof(1, [s * (HX + o), e, -HZ - o], [s * u, e, -HZ - o], [s * tx, T, -tz]); p.beam(NAVY, [s * (HX + o), e - 0.05, -HZ - o], [s * u, e - 0.05, -HZ - o], 0.09).beam(NAVY, [s * u, e - 0.03, -HZ - o], [s * X, y(zh) - 0.03, zh], 0.06).face(0xd9dcdc, [s * (HX + o), E - 0.02, -HZ - o], [s * u, E - 0.02, -HZ - o], [s * bay, E - 0.02, -HZ], [s * HX, E - 0.02, -HZ]);
    for (let i = 0; i < 5; i++) { const at = (t: number, v: number): P3 => { const z = mix(-HZ, B, t); return [s * mix(bay, X, t), mix(E - 0.05, y(z) - 0.05, v), z]; }, q = i / 5; p.face(shade(BOARD, 0.96), at(0, q), at(1, q), at(1, q + 0.17), at(0, q + 0.17)).face(0xa9afb6, at(0, q + 0.17), at(1, q + 0.17), at(1, q + 0.2), at(0, q + 0.2)); } p.beam(0xf1f3f3, [s * (bay + 0.16), 0, -HZ - 0.08], [s * (bay + 0.16), E, -HZ - 0.08], 0.045, 0.045, 6);
  }
  p.beam(NAVY, [-X - 0.1, y(zh) - 0.04, zh], [X + 0.1, y(zh) - 0.04, zh], 0.07).box(0xf3f5f6, -bay, bay, E, y(B) - 0.02, B, B + 0.08, false).box(NAVY, -bay, bay, E - 0.02, E + 0.08, B - 0.1, B, false); for (const x of row(6, 3.25)) p.tile([x + 0.3, E + 0.2, B - 0.012], [x - 0.3, E + 0.2, B - 0.012], 0.62, hash(x, 4) < 0.6 ? AREA.sash : AREA.sashOff);
  // Between the wings: a double door, a louvre above it, and windows in pairs.
  const f = B - 0.04; p.box(0xf6f7f8, -0.98, 0.98, 0, 2.2, f - 0.04, B, false); for (const s of sides) p.box(0xc9c1af, s * 0.445 - 0.43, s * 0.445 + 0.43, 0.02, 2.1, f - 0.07, f - 0.03, false); p.box(0x85888a, -0.09, 0.05, 0.98, 1.08, f - 0.12, f - 0.07).beam(0x4b4f52, [0.02, 0, f - 0.08], [0.02, 2.1, f - 0.08], 0.012, 0.012, 3); louvre(p, 0, 2.38, 2.86, 0.76, B); p.box(0xf6f7f8, -bay + 0.1, bay - 0.1, 2.24, 2.32, B - 0.07, B, false);
  for (const s of sides) for (const [y, h] of [[1.1, 0.82], [2.36, 0.54]]) for (const k of [-0.29, 0.29]) { const x = s * 1.66 + k; p.box(0xf6f7f8, x - 0.31, x + 0.31, y - 0.06, y + h + 0.06, B - 0.05, B, false).tile([x + 0.25, y, B - 0.062], [x - 0.25, y, B - 0.062], h, hash(x, y) < 0.5 ? AREA.sash : AREA.sashOff); }
  // The wings: a door for each, a louvre, a strip of light above the door.
  for (const s of sides) { const x = s * 5.55, F = -HZ; p.box(0xf6f7f8, x - 0.62, x + 0.62, 0, 2.22, F - 0.05, F, false).box(0xcfc8b8, x - 0.5, x + 0.5, 0.02, 2.1, F - 0.08, F - 0.04, false).block(0x85888a, x + s * 0.38, 0.95, F - 0.11, 0.05, 0.16, 0.06).tile([x + 0.17, 1.42, F - 0.095], [x - 0.17, 1.42, F - 0.095], 0.34, s > 0 ? AREA.her : AREA.him); louvre(p, s * 3.5, 1.45, 2.42, 0.52, F); p.box(0xdfe3e5, s * 4.95 - 1.1, s * 4.95 + 1.1, 2.5, 2.6, F - 0.22, F, false); p.glow = LAMP; p.box(0xfff4dc, s * 4.95 - 1.04, s * 4.95 + 1.04, 2.44, 2.5, F - 0.2, F - 0.05); p.glow = DARK; }
  // On the other sides small windows high up. The vent on the roof, two hatches.
  for (const s of sides) for (const z of [-6.5, -2.2, 2.2, 6.5]) { const x = s * HX; p.box(0xf6f7f8, Math.min(x, x + s * 0.06), Math.max(x, x + s * 0.06), 2.05, 2.8, z - 0.72, z + 0.72, false).tile([x + s * 0.07, 2.12, z + s * 0.64], [x + s * 0.07, 2.12, z - s * 0.64], 0.6, hash(z, s) < 0.4 ? AREA.sash : AREA.sashOff); } p.at(0, 0, 180); for (const x of [-4, 0, 4]) louvre(p, x, 2.2, 2.75, 0.7, -HZ); p.at();
  p.beam(0xb4babc, [3.4, y(-HZ + 2) - 0.1, -HZ + 2], [3.4, T + 0.6, -HZ + 2], 0.09, 0.09, 7).beam(0xb4babc, [3.4, T + 0.6, -HZ + 2], [3.4, T + 0.72, -HZ + 2], 0.13, 0.13, 7); for (const x of [4.1, -3.2]) p.face(0x24282b, [x - 0.3, y(-HZ + 1.5) + 0.14, -HZ + 1.5], [x + 0.3, y(-HZ + 1.5) + 0.14, -HZ + 1.5], [x + 0.3, y(-HZ + 2) + 0.1, -HZ + 2], [x - 0.3, y(-HZ + 2) + 0.1, -HZ + 2]).box(0x3a3f42, x - 0.3, x + 0.3, y(-HZ + 1.5) - 0.05, y(-HZ + 1.5) + 0.14, -HZ + 1.48, -HZ + 1.52);
  // Ramps along the front rise from both ends behind a hedge, and steps lead down between them to the lawn.
  const pave = 0x9f9b92, G = SILL, hz = -HZ - 2.25; for (const s of sides) { p.face(pave, [s * 1.1, -0.02, -HZ], [s * HX, -0.02, -HZ], [s * HX, -0.02, hz + 0.3], [s * 1.1, -0.02, hz + 0.3]).face(shade(pave, 0.8), [s * 1.1, -0.02, hz + 0.3], [s * HX, -0.02, hz + 0.3], [s * HX, G - 0.8, hz + 0.3], [s * 1.1, G - 0.8, hz + 0.3]).face(shade(pave, 0.8), [s * 1.1, -0.02, -HZ], [s * 1.1, -0.02, hz + 0.3], [s * 1.1, G - 0.8, hz + 0.3], [s * 1.1, G - 0.8, -HZ]).face(pave, [s * HX, -0.02, -HZ], [s * HX, -0.02, hz + 0.3], [s * (HX + 4), G, hz + 0.3], [s * (HX + 4), G, -HZ]).face(shade(pave, 0.8), [s * HX, -0.02, hz + 0.3], [s * (HX + 4), G, hz + 0.3], [s * HX, G - 0.8, hz + 0.3]); for (const y of [0.45, 0.88]) p.beam(0xc3c8ca, [s * 1.15, y, hz + 0.42], [s * HX, y, hz + 0.42], 0.022, 0.022, 5).beam(0xc3c8ca, [s * HX, y, hz + 0.42], [s * (HX + 3.9), y + G, hz + 0.42], 0.022, 0.022, 5); for (let i = 0; i < 6; i++) p.beam(0xc3c8ca, [s * (1.15 + i * 1.14), 0, hz + 0.42], [s * (1.15 + i * 1.14), 0.88, hz + 0.42], 0.022, 0.022, 5); p.beam(0xc3c8ca, [s * (HX + 3.9), G - 0.4, hz + 0.42], [s * (HX + 3.9), G + 0.88, hz + 0.42], 0.022, 0.022, 5).beam(0xc3c8ca, [s * 1.15, 0.88, hz + 0.42], [s * 1.15, G + 0.9, hz - 1.6], 0.025, 0.025, 5).beam(0xc3c8ca, [s * 1.15, G + 0.9, hz - 1.6], [s * 1.15, G - 0.3, hz - 1.6], 0.025, 0.025, 5); }
  p.face(pave, [-1.1, -0.02, B], [1.1, -0.02, B], [1.1, -0.02, hz + 0.3], [-1.1, -0.02, hz + 0.3]); for (let i = 0; i < 6; i++) p.box(shade(pave, 0.94 + (i % 2) * 0.07), -1.05, 1.05, G - 0.8, -0.02 - ((i + 1) * (-G - 0.06)) / 6, hz + 0.3 - (i + 1) * 0.31, hz + 0.3 - i * 0.31, false); 
  // The hedge, clipped flat, with leaves all over.
  const leaf = 0x5b8349; for (const s of sides) {
    const x0 = s > 0 ? 1.3 : -8, x1 = s > 0 ? 8 : -1.3, a0 = hz - 1, a1 = hz + 0.15, y1 = 0.72; green.box(shade(leaf, 0.7), x0, x1, G - 0.8, y1, a0, a1, false).face(shade(leaf, 0.66), [x0, y1 + 0.004, a0], [x0, y1 + 0.004, a1], [x1, y1 + 0.004, a1], [x1, y1 + 0.004, a0]);
    for (let i = 0; i < 2300; i++) { const u = hash(i, 1, s), v = hash(i, 2, s), k = hash(i, 3, s), up = k < 0.38, front = !up && k < 0.86, m: P3 = up ? [0, 1, 0] : front ? [0, 0, -1] : [u < 0.5 ? -1 : 1, 0, 0], y = up ? y1 : mix(G, y1, v); sprout(green, shade(leaf, (up ? 0.95 : 0.85 + 0.2 * v) * (0.75 + 0.6 * hash(i, 4, s))), [up || front ? mix(x0, x1, u) : u < 0.5 ? x0 : x1, y, up ? mix(a0, a1, v) : front ? a0 : mix(a0, a1, (u * 2) % 1)], m, 0.05 + 0.03 * hash(i, 5, s), hash(i, 6, s), hash(i, 7, s)); }
  }
  // The board of the park stands by the path.
  p.at(4.4, hz - 2.6, 14, G); for (const x of sides) p.block(0xa79b84, x * 0.72, -0.4, 0, 0.12, 1.95, 0.12); p.box(0xa79b84, -0.78, 0.78, 0.62, 1.5, -0.04, 0.04).tile([0.68, 0.68, -0.05], [-0.68, 0.68, -0.05], 0.76, AREA.madison).tile([-0.68, 0.68, 0.05], [0.68, 0.68, 0.05], 0.76, AREA.madison).at();
  const geese = flock(7), O = group(...p.both(), ...green.bushes(), geese.mesh); O.userData = { geese, lawn: SHORE.map(([x, z]): P3 => [x, G, z]) }; return glimmer(O, sides.map((s): Lamp => [s * 4.95, 2.4, -HZ - 0.3, 1.9, 0.02]), 90);
}
/** How far the lawn in front lies below the floor. */
const SILL = -1.4;
const SHORE: P2[] = [[6, -17.5], [8.4, -16.4], [10, -18.6], [12.6, -17.2], [-7.4, -18.2], [14.4, -19.6], [-10, -17.6]];

// ---- The rafts off the bathing beaches. Gulls rest on them all winter.
function raft() {
  const p = new Pile(), h = 5, wide = 5.8, n = 20; for (let i = 0; i < n; i++) p.box(shade(0xb7b2a4, 0.86 + 0.2 * hash(i, 3)), -wide + (i * 2 * wide) / n + 0.02, -wide + ((i + 1) * 2 * wide) / n - 0.02, 0.42, 0.52, -h, h); p.box(0x55606a, -wide + 0.15, wide - 0.15, -0.3, 0.42, -h + 0.15, h - 0.15, false); for (const s of sides) p.box(0xe9e7de, s * wide - 0.07, s * wide + 0.07, 0.34, 0.54, -h, h).box(0xe9e7de, -wide, wide, 0.34, 0.54, s * h - 0.07, s * h + 0.07);
  // A stand near the edge with a board to dive from, a ladder out of the water.
  const t = 0xdfe3e2, d = 1.55, back = -1.45, fore = -3.35; for (const x of sides) p.beam(t, [x * 0.55, 0.5, back + 0.25], [x * 0.45, 2.5, back], 0.035, 0.035, 6).beam(t, [x * 0.55, 0.5, fore], [x * 0.45, d, fore], 0.035, 0.035, 6).beam(t, [x * 0.46, 2.45, back], [x * 0.46, 2.45, fore - 0.3], 0.03, 0.03, 5).beam(t, [x * 0.46, 2.45, fore - 0.3], [x * 0.46, d, fore - 0.3], 0.03, 0.03, 5).beam(t, [x * 0.24 - 3.6, -0.6, -h - 0.12], [x * 0.24 - 3.6, 1.25, -h - 0.12], 0.028, 0.028, 5).beam(t, [x * 0.24 - 3.6, 1.25, -h - 0.12], [x * 0.24 - 3.6, 1.25, -h + 0.5], 0.028, 0.028, 5);
  p.box(0x9fb2ba, -0.5, 0.5, d - 0.09, d, fore - 0.35, back + 0.05).box(0x4f9db8, -0.25, 0.25, d + 0.03, d + 0.08, -6.65, -1.75).box(0x9fb2ba, -0.3, 0.3, d, d + 0.03, -3.3, -3.1).box(0x9fb2ba, -0.3, 0.3, d, d + 0.03, -2, -1.8); for (const y of [0.85, 1.2]) p.beam(t, [-0.5, y, back + 0.12], [0.5, y, back + 0.12], 0.02, 0.02, 4); for (const y of [-0.1, 0.2]) p.beam(t, [-3.84, y, -h - 0.12], [-3.36, y, -h - 0.12], 0.02, 0.02, 4);
  for (const [x, z, a, y] of [[-2.8, -3.1, 40, 0.52], [-1.9, 1.6, 80, 0.52], [2.6, -3.3, 10, 0.52], [3.2, 0.6, 300, 0.52], [-3.1, 2.4, 200, 0.52], [0, -6.3, 5, d + 0.08], [0.46, -2.4, 150, 2.48]]) gull(p, x, y, z, a);
  return group(p.painted());
}
const swim = (o: THREE.Object3D, time: number) => { const m = o.children[0]; m.position.y = 0.05 * Math.sin(time * 1.1); m.rotation.set(0.012 * Math.sin(time * 0.8), 0, 0.014 * Math.sin(time * 0.95 + 1)); };

// ---- Mount Baker: the boathouse of 1949, since 1964 the bathhouse. No free picture shows it, so its shape follows the outline of the map and the words of the city's register of historic sites:
// one storey of wide cedar boards under a low roof of shakes, an open way through its middle in line with the pier, a gable on top over that way with a large opening in either face,
// small windows high up in pairs, four big ones and a door for the lifeguards in the north, a wing in the south with a large door at its end. Heights and colours are a guess.
// The front looks to the lake, +x is south.
const BAKER = 48.4, BX = 11.5, BZ = 3.97, WAY = 1.75, CEDAR = 0xb2ab9b, PALE = 0xefece2, SHAKE = 0x6d6b67;
function boathouse() {
  const p = new Pile(), s = new Pile(), E = 2.78, R = 4.12, m = (R - 2.81) / BZ, y = (z: number) => R - m * Math.abs(z), shakes = (k: number, ...q: P3[]) => p.lay(shade(SHAKE, k), q, AREA.shake), wide = 0.26, grey = 0x9b978d;
  p.foot = s.foot = STAY;
  // Two halves on a wall of concrete, with their gable ends.
  for (const k of sides) {
    const wall = (a: P2, b: P2, y0: number, y1: number) => (k > 0 ? boards(p, b, a, y0, y1, CEDAR, wide) : boards(p, a, b, y0, y1, CEDAR, wide));
    s.box(grey, Math.min(k * (WAY - 0.03), k * (BX + 0.03)), Math.max(k * (WAY - 0.03), k * (BX + 0.03)), -3, 0, -BZ - 0.03, BZ + 0.03, false);
    wall([k * WAY, -BZ], [k * BX, -BZ], 0, E); wall([k * BX, -BZ], [k * BX, BZ], 0, E); wall([k * BX, BZ], [k * WAY, BZ], 0, E); wall([k * WAY, BZ], [k * WAY, -BZ], 0, 4.45);
    siding(p, [k * BX, 0], [0, k > 0 ? -1 : 1], E, R - 0.06, CEDAR, (h) => { const w = Math.max(0, (R - h) / m); return [[-w, w]]; }, wide);
    const a = k * (WAY + 0.12), b = k * (BX + 0.42); for (const e of sides) { shakes(0.98 + 0.03 * e, [a, y(0) + 0.05, 0], [b, y(0) + 0.05, 0], [b, y(4.52) + 0.05, e * 4.52], [a, y(4.52) + 0.05, e * 4.52]); p.face(0x8b8374, [a, y(BZ) - 0.1, e * BZ], [b, y(BZ) - 0.1, e * BZ], [b, y(4.52) - 0.1, e * 4.52], [a, y(4.52) - 0.1, e * 4.52]).face(PALE, [a, y(4.52) + 0.04, e * 4.53], [b, y(4.52) + 0.04, e * 4.53], [b, y(4.52) - 0.14, e * 4.53], [a, y(4.52) - 0.14, e * 4.53]).face(PALE, [b, y(0) + 0.05, 0], [b, y(4.52) + 0.05, e * 4.52], [b, y(4.52) - 0.14, e * 4.52], [b, y(0) - 0.14, 0]).beam(0x6d6a63, [a, y(4.52) + 0.01, e * 4.6], [b, y(4.52) + 0.01, e * 4.6], 0.055, 0.055, 6); p.beam(0x6d6a63, [k * (BX - 0.25), y(4.52), e * 4.58], [k * (BX - 0.25), 2.45, e * (BZ + 0.06)], 0.035, 0.035, 5).beam(0x6d6a63, [k * (BX - 0.25), 2.45, e * (BZ + 0.06)], [k * (BX - 0.25), -0.6, e * (BZ + 0.06)], 0.035, 0.035, 5); }
    p.beam(shade(SHAKE, 1.1), [a, R + 0.06, 0], [b, R + 0.06, 0], 0.1, 0.1, 4); for (const e of sides) for (const x of [k * (WAY + 0.05), k * BX]) p.block(PALE, x, 0, e * (BZ + 0.02), 0.14, E, 0.14);
  }
  // The gable over the way: it sits on the ridge, and one sees the sky through it.
  const A = WAY + 0.1, top = 5.5, u = 0.52, edge = A + 0.42, hole = 1.2;
  for (const e of sides) {
    siding(p, [0, e * BZ], [e, 0], 2.86, top - 0.12, CEDAR, (h) => { const w = h < 4.45 ? A : Math.max(0, (top - h) / u - 0.06); return h > 3.12 && h < 4.16 ? [[-w, -hole], [hole, w]] : [[-w, w]]; }, wide); p.box(PALE, -A, A, 2.56, 2.86, e * BZ - 0.09, e * BZ + 0.09);
    p.at(0, 0, e > 0 ? 180 : 0); frame(p, PALE, 0, 3.12, 4.16, hole, -BZ, 0.11, 0.08); for (const k of sides) p.box(PALE, k * A - 0.07, k * A + 0.07, 2.86, 4.5, -BZ - 0.06, -BZ + 0.04, false).face(PALE, [0, top + 0.05, -4.46], [k * edge, top - u * edge + 0.05, -4.46], [k * edge, top - u * edge - 0.13, -4.46], [0, top - 0.14, -4.46]); p.at();
    // Its cheeks stand on the roof, from the shakes up to its own.
    for (const f of sides) siding(p, [e * A, 0], [0, -e], y(BZ), 4.55, CEDAR, (h) => { const w = Math.max(0, (R - h) / m), a = f * w, b = f * BZ; return [a < b ? [a, b] : [b, a]]; }, wide);
    shakes(1 + 0.04 * e, [0, top + 0.06, -4.46], [0, top + 0.06, 4.46], [e * edge, top - u * edge + 0.06, 4.46], [e * edge, top - u * edge + 0.06, -4.46]); p.face(0x9a8a72, [0, top - 0.05, -4.4], [0, top - 0.05, 4.4], [e * edge, top - u * edge - 0.05, 4.4], [e * edge, top - u * edge - 0.05, -4.4]).beam(PALE, [e * edge, top - u * edge, -4.46], [e * edge, top - u * edge, 4.46], 0.07);
    for (const z of row(5, 7)) p.beam(0x7f715c, [0, top - 0.12, z], [e * A, top - u * A - 0.12, z], 0.06);
  }
  p.beam(shade(SHAKE, 1.1), [0, top + 0.08, -4.46], [0, top + 0.08, 4.46], 0.1); for (const z of [-2.4, 2.4]) p.beam(0x7f715c, [-A, 4.42, z], [A, 4.42, z], 0.075); p.beam(0x2d2f31, [0, 5.4, 0], [0, 4.62, 0], 0.012, 0.012, 3); p.glow = LAMP; p.block(0xffedc8, 0, 4.4, 0, 0.24, 0.2, 0.24); p.glow = DARK; p.block(0x3b3f41, 0, 4.6, 0, 0.32, 0.05, 0.32);
  // Pairs of small windows high up: behind screens, and with a louvre in the outer pairs.
  const screen = (x: number, lit: boolean) => { frame(p, PALE, x, 1.92, 2.44, 0.29, -BZ, 0.07, 0.07); p.glow = lit ? DIM : NIGHT; p.face(0x3a4144, [x - 0.29, 1.92, -BZ - 0.045], [x + 0.29, 1.92, -BZ - 0.045], [x + 0.29, 2.44, -BZ - 0.045], [x - 0.29, 2.44, -BZ - 0.045]); p.glow = DARK; for (let i = 1; i < 4; i++) p.box(0x59605f, x - 0.29 + i * 0.145 - 0.008, x - 0.29 + i * 0.145 + 0.008, 1.92, 2.44, -BZ - 0.06, -BZ - 0.045, false); };
  const pairs = (x0: number) => [0, 1, 2].forEach((i) => { const x = x0 + (i - 1) * 3.2; for (const e of sides) if (i !== 1 && e === (i ? 1 : -1)) louvre(p, x + e * 0.37, 1.92, 2.44, 0.28, -BZ, PALE); else screen(x + e * 0.37, i === 1); });
  const M = (WAY + BX) / 2; p.at(0, 0, 180); pairs(M); pairs(-M); p.at(); pairs(M);
  // The lifeguards' side: four large windows and between them their door, with steps along the wall.
  for (const [i, x] of [-10.2, -8.45, -5.15, -3.35].entries()) { frame(p, PALE, x, 0.92, 2.2, 0.68, -BZ, 0.09, 0.08); p.tile([x + 0.68, 0.92, -BZ - 0.05], [x - 0.68, 0.92, -BZ - 0.05], 1.28, i % 2 ? AREA.sash : AREA.sashOff).box(PALE, x - 0.85, x + 0.85, 0.78, 0.83, -BZ - 0.16, -BZ); }
  { const x = -6.8, z = -BZ - 1.15; frame(p, PALE, x, 0.09, 2.12, 0.48, -BZ, 0.1, 0.07); p.box(0x4d6672, x - 0.48, x + 0.48, 0.04, 2.12, -BZ - 0.05, -BZ, false).tile([x + 0.28, 1.25, -BZ - 0.06], [x - 0.28, 1.25, -BZ - 0.06], 0.62, AREA.sashOff).box(0xc9ccca, x - 0.41, x - 0.35, 0.98, 1.08, -BZ - 0.12, -BZ - 0.05); s.box(grey, x - 0.68, x + 0.68, -3, 0.03, z, -BZ, false); for (let i = 0; i < 8; i++) s.box(shade(grey, 0.96 + 0.06 * (i % 2)), x + 0.68 + i * 0.28, x + 0.96 + i * 0.28, -3, 0.03 - (i + 1) * 0.17, z, -BZ, false);
    const rail = 0x8c9294, on = (k: number, h: number): P3 => [x + 0.68 + k * 2.24, h - k * 1.36, z + 0.06]; p.beam(rail, [x - 0.62, 0.95, z + 0.06], on(0, 0.95), 0.024, 0.024, 5).beam(rail, on(0, 0.95), on(1, 0.95), 0.024, 0.024, 5).beam(rail, [x - 0.62, 0.95, z + 0.06], [x - 0.62, 0.95, -BZ - 0.05], 0.024, 0.024, 5); p.beam(rail, [x - 0.62, 0, z + 0.06], [x - 0.62, 0.95, z + 0.06], 0.024, 0.024, 5); for (const k of [0, 0.5, 1]) p.beam(rail, on(k, -0.05), on(k, 0.95), 0.024, 0.024, 5); }
  p.at(0, 0, 270); { const z = -BX; frame(p, PALE, 2.55, 1.1, 2.2, 0.5, z, 0.09, 0.08); p.tile([3.05, 1.1, z - 0.05], [2.05, 1.1, z - 0.05], 1.1, AREA.sash); } p.at();
  // The wing for the boats: lower, blank, with a door that rolls up at its end.
  { const x0 = BX, x1 = 15.65, z0 = -BZ, z1 = 0.63, c = (z0 + z1) / 2, h = (z1 - z0) / 2, e = 2.4, r = e + (h + 0.4) * m, over = h + 0.4; s.box(grey, x0, x1 + 0.03, -3, 0, z0 - 0.03, z1 + 0.03, false); boards(p, [x1, z0], [x0, z0], 0, e, CEDAR, wide); boards(p, [x0, z1], [x1, z1], 0, e, CEDAR, wide); siding(p, [x1, c], [0, -1], 0, r - 0.08, CEDAR, (q) => { const w = q < e ? h : Math.max(0, (r - q) / m); return q < 2.08 ? [[-w, -1.45], [1.45, w]] : [[-w, w]]; }, wide);
    for (const k of sides) { const z = c + k * over; shakes(1 + 0.03 * k, [x0, r + 0.05, c], [x1 + 0.38, r + 0.05, c], [x1 + 0.38, e + 0.05, z], [x0, e + 0.05, z]); p.face(PALE, [x0, e + 0.04, z], [x1 + 0.38, e + 0.04, z], [x1 + 0.38, e - 0.13, z], [x0, e - 0.13, z]).face(PALE, [x1 + 0.38, r + 0.05, c], [x1 + 0.38, e + 0.05, z], [x1 + 0.38, e - 0.13, z], [x1 + 0.38, r - 0.14, c]).face(0x8b8374, [x0, e - 0.02, c + k * h], [x1 + 0.38, e - 0.02, c + k * h], [x1 + 0.38, e - 0.12, z], [x0, e - 0.12, z]).block(PALE, x1, 0, c + k * h, 0.14, e, 0.14); }
    p.at(0, 0, 90); const f = -x1; for (let i = 0; i < 5; i++) p.box(shade(0xb9bab2, 0.96 + 0.05 * (i % 2)), c - 1.4, c + 1.4, i * 0.42 + 0.01, i * 0.42 + 0.405, f - 0.01, f + 0.05, false); p.box(PALE, c - 1.5, c + 1.5, 2.08, 2.2, f - 0.07, f, true); for (const k of sides) p.box(PALE, c + k * 1.45 - 0.06, c + k * 1.45 + 0.06, 0, 2.1, f - 0.06, f, false); p.box(0x3a3e40, c - 0.12, c + 0.12, 0.5, 0.56, f - 0.05, f - 0.01).at(); }
  // In the way: a window and a door for the lifeguards on one side, the doors of the changing rooms on the other. They stand on the ground as it falls to the lake.
  const door = (x: number, h: number, c: number, sign?: Area) => { frame(p, PALE, x, 0.08, 2.06, h, -WAY, 0.09, 0.05); p.box(c, x - h, x + h, 0.05, 2.06, -WAY - 0.05, -WAY + 0.02, false); if (sign) p.tile([x + 0.15, 1.42, -WAY - 0.06], [x - 0.15, 1.42, -WAY - 0.06], 0.3, sign); else p.box(0xc9ccca, x + h - 0.12, x + h - 0.07, 0.95, 1.05, -WAY - 0.12, -WAY - 0.05); };
  p.at(-2 * WAY, 0, 90); p.foot = [-WAY, 1.3]; door(1.3, 0.46, 0x4d6672); p.foot = [-WAY, -1.6]; frame(p, PALE, -1.6, 1.05, 2.1, 0.8, -WAY, 0.09, 0.06); p.tile([-0.8, 1.05, -WAY - 0.045], [-2.4, 1.05, -WAY - 0.045], 1.05, AREA.sash);
  p.at(2 * WAY, 0, 270); for (const [z, h, c, sign] of [[0, 0.44, 0x4d6672], [-2.3, 0.5, 0x5e6a66, AREA.her], [2.3, 0.5, 0x5e6a66, AREA.him]] as [number, number, number, Area?][]) { p.foot = [WAY, -z]; door(z, h, c, sign); } p.at();
  // Slabs through the way and a little out on either side, lying on the ground.
  s.foot = p.foot = null; const L = 12, x = (i: number) => mix(-WAY + 0.01, WAY - 0.01, i / 2), z = (j: number) => mix(-BZ - 1.6, BZ + 1.4, j / L); for (let j = 0; j < L; j++) for (let i = 0; i < 2; i++) s.face(shade(grey, 0.98 + 0.06 * hash(i, j, 4)), [x(i), 0.09, z(j)], [x(i), 0.09, z(j + 1) - 0.015], [x(i + 1), 0.09, z(j + 1) - 0.015], [x(i + 1), 0.09, z(j)]);
  // The water tap by the way, and the lifeguard's high chair on the beach.
  p.foot = [2.6, 5.2]; p.block(0x8c9294, 2.6, 0, 5.2, 0.34, 0.92, 0.34).block(0xb9bfc0, 2.6, 0.92, 5.2, 0.46, 0.08, 0.42);
  { const [a, b] = CHAIR; p.foot = CHAIR; p.at(a, b, 18); for (const i of sides) for (const j of sides) p.beam(PALE, [i * 0.62, -0.3, j * 0.62], [i * 0.42, 1.75, j * 0.34], 0.055); for (const h of [0.45, 0.95, 1.4]) p.box(PALE, -0.58 + h * 0.08, 0.58 - h * 0.08, h, h + 0.07, 0.56 - h * 0.13, 0.64 - h * 0.13); p.box(PALE, -0.5, 0.5, 1.75, 1.82, -0.42, 0.42).box(PALE, -0.5, 0.5, 1.95, 2.55, 0.36, 0.42); for (const i of sides) p.box(PALE, i * 0.48 - 0.05, i * 0.48 + 0.05, 2.08, 2.14, -0.36, 0.4).block(PALE, i * 0.48, 1.8, -0.32, 0.06, 0.3, 0.06); p.at(); }
  p.foot = STAY; for (const [a, b, h, l] of [[-8.6, 0, R + 0.12, 60], [-7.9, 0, R + 0.12, 300], [0, -3.1, top + 0.14, 20]]) gull(p, a, h, b, l);
  return glimmer(group(s.of('concrete'), ...p.both()), [[0, 4.4, 0, 2.6, 0.4], [0, 2.7, -BZ - 0.3, 1.4]], BAKER);
}
const CHAIR: P2 = [-37.9, -16.8];

/** The pier of Mount Baker, shaped like a Y: a long stem out from the bathhouse, one arm to the north, one to the south. Its middle is the fork. */
const FORK: [a: P2, b: P2, wide: number, y: number][] = [[[-0.06, 49.9], [0.15, 0.6], 1.95, 0.1], [[0.3, 1.0], [-10.6, -8.95], 3.15, 0.115], [[-0.9, 0.08], [14.9, 0.12], 3.1, 0.13]];
function ypier() {
  const p = new Pile(), pile = (x: number, z: number, h = 0.5) => { p.foot = [x, z]; p.beam(0x54483b, [x, -6, z], [x, h, z], 0.17, 0.16, 6).turned(0x8f8a7e, [[0.19, h - 0.03], [0.19, h + 0.03], [0, h + 0.12]], x, z, 6); };
  for (const [k, [a, b, wide, y]] of FORK.entries()) {
    p.foot = null; boardwalk(p, a, b, wide, y, 700 + k, -0.8, 1.8, k ? 2.4 : 0); const { l, d, n } = along([a, b]), many = Math.round(l / 5), from = k ? 1 : 0;
    for (let i = from; i <= many; i++) for (const s of sides) if (k || i < many) pile(a[0] + d[0] * (i / many) * l + n[0] * s * (wide / 2 + 0.14), a[1] + d[1] * (i / many) * l + n[1] * s * (wide / 2 + 0.14), i === many ? 1.05 : 0.42);
    // A ladder into the water at the end of each arm, cleats along the edge, and a place to sit.
    if (!k) continue; const turn = Math.atan2(d[0], -d[1]) / rad, on = (t: number, s: number): P2 => [a[0] + d[0] * t + n[0] * s, a[1] + d[1] * t + n[1] * s];
    { const [x, z] = on(l, 0.6); p.foot = [x, z]; p.at(x, z, turn, y); for (const s of sides) p.beam(0xb9bfc2, [s * 0.24, -4.6, -0.1], [s * 0.24, 0.95, -0.1], 0.025, 0.025, 5).beam(0xb9bfc2, [s * 0.24, 0.95, -0.1], [s * 0.24, 0.95, 0.45], 0.025, 0.025, 5).beam(0xb9bfc2, [s * 0.24, 0.95, 0.45], [s * 0.24, 0, 0.45], 0.025, 0.025, 5); for (let i = 0; i < 15; i++) p.beam(0xb9bfc2, [-0.24, -4.4 + i * 0.3, -0.1], [0.24, -4.4 + i * 0.3, -0.1], 0.018, 0.018, 4); }
    { const [x, z] = on(l * 0.58, k > 1 ? 1 : -1); p.foot = [x, z]; p.at(x, z, turn + 90, y); for (const e of [-0.12, 0.12]) p.box(0x9a8468, -0.9, 0.9, 0.42, 0.47, e - 0.1, e + 0.1); for (const e of [-0.7, 0.7]) p.box(0x5d5347, e - 0.07, e + 0.07, 0, 0.42, -0.2, 0.2, false); }
    for (const t of [0.3, 0.75]) for (const s of sides) { const [x, z] = on(l * t, s * (wide / 2 - 0.25)); p.foot = [x, z]; p.at(x, z, turn, y).box(0x33383a, -0.03, 0.03, 0.06, 0.1, -0.16, 0.16).block(0x33383a, 0, 0, 0, 0.05, 0.07, 0.1); } p.at();
  }
  for (const [x, z, a] of [[12.9, -0.7, 70], [-9.2, -7.2, 320], [6.1, 0.9, 200], [-0.4, 14, 100]]) { p.foot = [x, z]; gull(p, x, 0.13, z, a); } return group(p.painted());
}

/** The map lifts the ground under the arms, so the arms lie level above all of it, and the stem climbs to them evenly from the shore. That height at a point of the pier's own frame. */
function deckOf(o: THREE.Object3D, land: Land) {
  const high = Math.max(...FORK.slice(1).flatMap(([a, b]) => heights(o, land, BAKER, [0.15, 0.3, 0.45, 0.6, 0.75].map((t): P2 => [mix(a[0], b[0], t), mix(a[1], b[1], t)])))), [low] = heights(o, land, BAKER, [FORK[0][0]]);
  if (low === undefined || high < 0) return; o.userData.low = low; o.userData.high = high + 0.1;
}
const deckAt = (o: THREE.Object3D, v: number) => mix(o.userData.high, o.userData.low, Math.min(1, Math.max(0, (v - 1.2) / 48.7)));
/** One can ride on it. */
function openPier(o: THREE.Object3D, world: World) {
  o.userData.world = world; const c = Math.cos(BAKER * rad), s = Math.sin(BAKER * rad); world.walkways.push((x, z, _ground, height) => {
    const e = x - o.position.x, f = z - o.position.z; if (Math.hypot(e, f) > 60) return undefined; const u = e * c + f * s, v = f * c - e * s, y = deckAt(o, v) + 0.12;
    return y < height + 1.3 && FORK.some(([a, b, wide]) => { const { l, d } = along([a, b]), t = (u - a[0]) * d[0] + (v - a[1]) * d[1]; return t > -0.3 && t < l + 0.1 && Math.abs((u - a[0]) * d[1] - (v - a[1]) * d[0]) < wide / 2 + 0.1; }) ? y : undefined;
  });
}

const evening = (o: THREE.Object3D, night: number, power: number, reach = 5) => { shine(o, night, 1.9); flood(o, night, 0xffdcae, power, reach); const g = o.userData.glim as Glim | undefined; if (g) { (g.many.mesh.material as THREE.MeshBasicMaterial).color.setScalar(night); g.many.mesh.visible = night > 0.05; } };
/** What floats lies as high as the lake, once the map around it is there. */
const afloat = (o: THREE.Object3D, world: World) => { const { x, z } = o.position; if (world.tile(x, z)?.data.level) o.position.y = world.bed(x, z); };
/** Leaves out what is too far away to be seen well, and turns the light around the lamps to who looks. */
const within = (reach: number) => (o: THREE.Object3D, _t: number, night: number, x: number, z: number) => { const near = Math.hypot(x, z) < reach, g = o.userData.glim as Glim | undefined; for (const m of o.children) m.visible = near; if (g && near) { if (night > 0.05) aim(o, x, z); else g.many.mesh.visible = false; } return false; };
const lawn = (o: THREE.Object3D, land: Land, look: number, at: P2[]) => { o.userData.lawn = at.map(([x, z]): P3 => { const [y] = heights(o, land, look, [[x, z]]); return [x, (y ?? o.position.y) - o.position.y, z]; }); };

export const sewardPark: Landmark[] = [
  { name: 'Seward Park Torii', lat: 47.550097, lon: -122.25723, look: GATE, clear: 4, build: torii, body: [...sides.map((s) => rect(0.72, 0.72, s * APART, -1.9)), ...sides.map((s) => rect(0.56, 2, s * 2.7, 9.6))],
    fit(o, land) { lower(o, land, GATE); lawn(o, land, GATE, GEESE); (o.userData.glim as Glim).lamps.forEach((l, i) => { const [y] = heights(o, land, GATE, [[l[0], l[2]]]), up = (y ?? o.position.y) - o.position.y; l[1] = TORCHES[i][1] + up; l[4] = TORCHES[i][4]! + up; }); },
    move(o, time, night) { evening(o, night, 0.32, 7); graze(o.userData.geese as Many, o.userData.lawn as P3[], time); }, visit: within(900) },
  { name: 'Seward Park Stone Lantern', lat: 47.54958, lon: -122.25732, look: 270, build: lantern, body: [rect(2.9, 2.9)], move: (o, _t, night) => evening(o, night, 0.25, 3), visit: within(450) },
  { name: 'Seward Park Audubon Center', lat: 47.549637, lon: -122.256277, look: 270, clear: 11, build: inn, body: [rect(WX * 2 + 0.1, WZ * 2 + 0.4), ...sides.flatMap((s) => [rect(0.9, 0.9, s * 8.4, -9.15), rect(0.9, 0.9, s * 4.33, -9.15), rect(0.35, 12.7, s * 8.62, 0.1)]), rect(10.2, 3.2, 0, -11.3)],
    fit(o, land) { const y = heights(o, land, 270, [[-7, -12], [0, -13], [7, -12], [-6, -9], [6, -9], [0, -9]]); if (y.length) o.position.y = y.reduce((a, b) => a + b) / y.length + 0.03; },
    move(o, time, night) { evening(o, night, 0.12); innLife(o, time); }, visit(o, t, night, x, z) { o.userData.eye = [-z, x]; return within(900)(o, t, night, x, z); } },
  { name: 'Leschi Marina', lat: 47.601, lon: -122.2845, look: 0, build: marina, body: BOOMS,
    move(o, time, night) { shine(o, night, 2.4); if (o.userData.near) rock(o, time + 0.01); const { mesh } = o.userData.glim as Many; mesh.visible = night > 0.05 && o.userData.near; (mesh.material as THREE.MeshBasicMaterial).color.setScalar(night); },
    visit(o, time, _n, x, z, world) { const e = o.userData.eye as P2, far = Math.hypot(e[0] - x, e[1] - z); if (far > 60 || (time > o.userData.next && far > 5)) { o.userData.next = time + 1.2; o.userData.eye = [x, z]; afloat(o, world); sort(o); } o.userData.near = Math.abs(x) < 1300 && Math.abs(z + 170) < 1500; for (const m of o.children) if (m !== (o.userData.glim as Many).mesh) m.visible = o.userData.near; return false; } },
  { name: 'Madison Park Bathhouse', lat: 47.636105, lon: -122.276802, look: 90, clear: 8, build: bathhouse, body: [rect(HX * 2 + 0.2, HZ * 2 + 0.2), ...sides.map((s) => rect(6.2, 1.2, s * 4.36, -HZ - 2.65))],
    fit(o, land) { const front = heights(o, land, 90, [[-4, -13], [0, -13], [4, -13]]); if (front.length) o.position.y = front.reduce((a, b) => a + b) / front.length - SILL; lawn(o, land, 90, SHORE); },
    move(o, time, night) { evening(o, night, 0.14); graze(o.userData.geese as Many, o.userData.lawn as P3[], time); }, visit: within(900) },
  { name: 'Madison Park Swim Raft', lat: 47.63608, lon: -122.27569, look: 270, build: raft, move: swim, visit(o, _t, _n, x, z, world) { if ((o.visible = Math.hypot(x, z) < 700)) afloat(o, world); return false; } },
  { name: 'Mount Baker Bathhouse', lat: 47.58311, lon: -122.28736, look: BAKER, clear: 7, build: boathouse, body: [...sides.map((s) => rect(BX - WAY, BZ * 2, (s * (BX + WAY)) / 2, 0)), rect(4.15, 4.6, 13.57, -1.67), rect(3.6, 1.15, -5.68, -4.54)],
    fit(o, land) { const y = [-10, -5, 5, 10].flatMap((x) => heights(o, land, BAKER, [[x, -5], [x, 4.5]])); if (y.length) o.position.y = y.reduce((a, b) => a + b) / y.length + 0.25; lower(o, land, BAKER); const [f] = heights(o, land, BAKER, [[0, 0]]); if (f !== undefined) (o.userData.glim as Glim).lamps[0][4] = f - o.position.y + 0.35; },
    move: (o, _t, night) => evening(o, night, 0.16), visit: within(900) },
  { name: 'Mount Baker Beach Pier', lat: 47.583453, lon: -122.286787, look: BAKER, build: ypier, visit(o, t, night, x, z, world) { if (o.userData.high !== undefined && o.userData.world !== world) openPier(o, world); return within(900)(o, t, night, x, z); },
    fit(o, land) { deckOf(o, land); if (o.userData.high === undefined) return; const c = Math.cos(BAKER * rad), s = Math.sin(BAKER * rad); lower(o, (x, z) => deckAt(o, (z - o.position.z) * c - (x - o.position.x) * s), BAKER); } },
  { name: 'Mount Baker Swim Raft', lat: 47.58364, lon: -122.28706, look: 257, build: raft, move: swim, visit(o, _t, _n, x, z, world) { if ((o.visible = Math.hypot(x, z) < 700)) afloat(o, world); return false; } },
];
