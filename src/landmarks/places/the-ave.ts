import * as THREE from 'three';
import type { Landmark } from '../index';
import { flood, group, made, type Made, type P2, type P3, rect } from '../kit';

// The Ave in the University District: two old cinemas, the bank on the corner of 45th, the school on 50th and the station.
// University Temple is left out on purpose: the church was torn down in 2021.

const pi = Math.PI, { sin, cos } = Math;
const iron = 0x23282a, mint = 0x74c6a8, navy = 0x1c3c86, brass = 0xb8964f;
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => ((i + 0.5) / n - 0.5) * w);
/** The same number for the same place, between 0 and 1. */
const luck = (a: number, b = 0) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };
/** An opening in a wall: x from, x to, y from, y to. */
type Hole = [number, number, number, number];

// ---- One small picture holds every sign, lamp and poster, so that all that shines is one draw per house. ----

const SIZE = 1024;
/** Plain colours of light. */
const LIT = { warm: 0, white: 1, mint: 2, red: 3, gold: 4, blue: 5, green: 6, dim: 7, ink: 8, sky: 9, soft: 10, cream: 11 } as const;
const SHADES = ['#ffcf8a', '#fff3dc', '#4fe6bb', '#d81608', '#ffa62e', '#2f6fd0', '#35c468', '#5d4425', '#141313', '#bfe9ee', '#a07a45', '#c4a76c'];
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
const cells = new Map<string, [number, number, number, number]>();
let sheet: THREE.MeshStandardMaterial | undefined;
function shining(): THREE.MeshStandardMaterial {
  if (sheet) return sheet;
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!; canvas.width = canvas.height = SIZE;
  let x = 0, y = 34, tall = 0;
  const cell = (name: string, w: number, h: number, draw: Draw) => {
    if (x + w > SIZE) { x = 0; y += tall + 2; tall = 0; }
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(g, w, h); g.restore();
    cells.set(name, [(x + 1) / SIZE, 1 - (y + h - 1) / SIZE, (x + w - 1) / SIZE, 1 - (y + 1) / SIZE]); x += w + 2; tall = Math.max(tall, h);
  };
  const say = (lines: string[], ink: string, font: string, back?: string): Draw => (c, w, h) => {
    if (back) { c.fillStyle = back; c.fillRect(0, 0, w, h); }
    const step = h / lines.length; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ink; c.font = font.replace('#', String(Math.round(step * 0.74)));
    lines.forEach((l, i) => c.fillText(l, w / 2, (i + 0.55) * step, w * 0.94));
  };
  SHADES.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 64, 0, 64, 32); });
  // The screen of the Neptune: rows of dots, one page after the other.
  const led = (lines: [string, string][]): Draw => (c, w, h) => {
    c.fillStyle = '#0b0c10'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach(([l, ink], i) => { c.fillStyle = ink; c.font = `bold ${Math.round((h / lines.length) * 0.72)}px Arial Narrow, Arial, sans-serif`; c.fillText(l, w / 2, ((i + 0.54) * h) / lines.length, w * 0.92); });
    c.fillStyle = 'rgba(6,7,10,.5)'; for (let k = 0; k < w; k += 4) c.fillRect(k, 0, 1, h); for (let k = 0; k < h; k += 4) c.fillRect(0, k, w, 1);
  };
  cell('page0', 336, 116, led([['LIVE TONIGHT', '#ff7a4a'], ['DOORS AT 7', '#ffffff'], ['ALL AGES', '#6ff0c4']]));
  cell('page1', 336, 116, led([['SATURDAY', '#6ff0c4'], ['TWO BANDS', '#ffd257'], ['ONE STAGE', '#ffffff']]));
  cell('page2', 336, 116, led([['COME IN', '#ffd257'], ['OUT OF', '#8ec5ff'], ['THE RAIN', '#8ec5ff']]));
  // The white boards of the Varsity: rails, and black letters hung on them.
  const board = (lines: string[]): Draw => (c, w, h) => {
    c.fillStyle = '#f6f1e2'; c.fillRect(0, 0, w, h); c.fillStyle = '#c9c2b0'; for (let k = 1; k < 9; k++) c.fillRect(0, (k * h) / 9, w, 1.5); for (let k = 1; k < 5; k++) c.fillRect((k * w) / 5, 0, 1, h);
    c.font = 'bold 40px Arial Narrow, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => { c.fillStyle = i ? '#17150f' : '#b3261c'; c.fillText(l, w / 2, 40 + i * 48, w * 0.92); });
  };
  cell('board0', 300, 190, board(['TODAY', 'MATINEE 2.15', 'EVENING 7 & 9.30']));
  cell('board1', 300, 190, board(['MONDAY', 'STUDENTS PAY LESS', 'FRESH POPCORN']));
  cell('clock', 128, 128, (c, w) => {
    const r = w / 2; c.translate(r, r); c.fillStyle = '#f3ead2'; c.beginPath(); c.arc(0, 0, r - 1, 0, 7); c.fill(); c.strokeStyle = '#4a3c22'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, r - 4, 0, 7); c.stroke();
    c.fillStyle = '#2a241a'; for (let k = 0; k < 12; k++) { c.save(); c.rotate((k * pi) / 6); c.fillRect(-2, -r + 9, 4, k % 3 ? 8 : 14); c.restore(); }
    for (const [a, l, t] of [[0.88 * pi * 2, 28, 6], [0.13 * pi * 2, 42, 4]]) { c.save(); c.rotate(a); c.fillRect(-t / 2, -l, t, l + 8); c.restore(); }
  });
  cell('checks', 128, 64, (c, w, h) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) { c.fillStyle = (i + j) % 2 ? '#8d7434' : '#2b2f29'; c.fillRect((i * w) / 16, (j * h) / 8, w / 16, h / 8); } });
  cell('link', 64, 64, (c, w) => { c.fillStyle = '#28813f'; c.beginPath(); c.arc(w / 2, w / 2, w / 2 - 2, 0, 7); c.fill(); say(['1'], '#fff', 'bold #px Arial')(c, w, w); });
  cell('school', 420, 88, say(['UNIVERSITY HEIGHTS', 'SCHOOL'], '#6d6558', 'bold #px Arial'));
  cell('centre', 560, 84, say(['UNIVERSITY HEIGHTS CENTER'], '#f3f0e2', 'bold #px Georgia, serif', '#0d5a4b'));
  cell('station', 440, 72, say(['U District Station'], '#ffffff', '#px Arial', '#2c5f9e'));
  cell('pylon', 128, 96, say(['U District', 'Station'], '#ffffff', 'bold #px Arial', '#17191c'));
  cell('meister', 330, 36, say(['MEISTER  BUILDING'], '#756d5f', 'bold #px Arial'));
  // The moving stairs as they go down: every tread narrower and darker than the one before.
  cell('steps', 64, 128, (c, w, h) => { c.fillStyle = '#050606'; c.fillRect(0, 0, w, h); let y = h, s = 22, v = 118; while (s > 2 && y > 0) { c.fillStyle = `rgb(${v},${v + 2},${v})`; c.fillRect(4, y - s * 0.78, w - 8, s * 0.78); c.fillStyle = `rgb(${v + 60},${v + 40},${Math.round(v * 0.3)})`; c.fillRect(4, y - s * 0.14, w - 8, Math.max(1, s * 0.12)); y -= s; s *= 0.84; v *= 0.8; } });
  cell('trains', 220, 104, say(['Northbound   3 min', 'Southbound   5 min'], '#ffb64a', '#px Arial', '#0c0e12'));
  cell('bank', 180, 44, say(['B A N K'], '#e8c987', 'bold #px Georgia, serif'));
  cell('deli', 220, 68, say(['DELI'], '#fff3d8', 'bold #px Georgia, serif'));
  cell('books', 240, 56, say(['BOOKS'], '#f4e7c3', 'bold #px Georgia, serif'));
  cell('coffee', 240, 56, say(['COFFEE'], '#f1ead9', 'bold #px Arial'));
  cell('noodles', 240, 56, say(['NOODLES'], '#ffe9b0', 'bold #px Arial'));
  cell('records', 240, 100, say(['RECORDS', '& TAPES'], '#171513', 'bold italic #px Georgia, serif', '#ece7da'));
  cell('tickets', 160, 36, say(['TICKETS'], '#ffe2a6', 'bold #px Arial', '#26302b'));
  // Posters of our own: a few shapes and lines, no two alike.
  for (let n = 0; n < 8; n++) cell(`poster${n}`, 72, 104, (c, w, h) => {
    const p = [['#d8472f', '#f4d9a0'], ['#1f5f77', '#f0b43c'], ['#262a3d', '#e98a7a'], ['#e2b13a', '#3a2a22'], ['#4d2f63', '#7fd8c0'], ['#e8e0cc', '#c13c2c'], ['#0f4a3f', '#f3e3b5'], ['#b9502d', '#1b2b38']][n];
    c.fillStyle = p[0]; c.fillRect(0, 0, w, h); c.fillStyle = p[1];
    if (n % 4 === 0) { c.beginPath(); c.arc(w / 2, 40, 22, 0, 7); c.fill(); } else if (n % 4 === 1) for (let k = 0; k < 6; k++) c.fillRect(8 + k * 10, 60 - k * 8, 6, k * 8 + 8);
    else if (n % 4 === 2) { c.beginPath(); c.moveTo(8, 64); c.lineTo(36, 14); c.lineTo(64, 64); c.fill(); } else for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(w / 2, 62, 40 - k * 9, pi, 0); c.lineWidth = 4; c.strokeStyle = p[1]; c.stroke(); }
    c.fillRect(8, 76, w - 16, 7); c.fillRect(14, 88, w - 28, 3); c.fillRect(20, 94, w - 40, 3);
  });
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return (sheet = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.3, alphaTest: 0.45, roughness: 0.5, side: THREE.DoubleSide }));
}

/** The slim, even bricks of the Neptune: a square metre of them, or nearly. */
const PATCH = 0.96;
let masonry: THREE.MeshStandardMaterial | undefined;
function bricks(): THREE.MeshStandardMaterial {
  if (masonry) return masonry;
  const S = 512, canvas = document.createElement('canvas'), g = canvas.getContext('2d')!, rows = 14, h = S / rows, w = S / 4; canvas.width = canvas.height = S;
  g.fillStyle = '#8f8a80'; g.fillRect(0, 0, S, S);
  for (let j = 0; j < rows; j++) for (let i = -1; i < 4; i++) {
    const v = Math.round(226 + 29 * luck(((i + 4) % 4) + 7, j)), x = i * w + (j % 2) * w * 0.5;
    g.fillStyle = `rgb(${v},${v - 2},${v - 5})`; g.fillRect(x + 2, j * h + 2.5, w - 4, h - 5); g.fillStyle = 'rgba(70,55,35,.16)'; g.fillRect(x + 2, (j + 1) * h - 6, w - 4, 3.5);
  }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  return (masonry = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffc98e, emissiveIntensity: 0, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
}

/** Where the six points of a picture lie on the sheet. */
const places = (name: string) => { const [a, b, c, d] = cells.get(name)!; return [[c, d], [c, b], [a, b], [a, d], [c, d], [a, b]]; };

const area = (p: P2[]) => p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y; }, 0);
/** The outline, run so that its faces look outwards. */
const turned = (ring: P2[]) => (area(ring) > 0 ? [...ring].reverse() : ring);
const tiles = (ring: P2[]) => THREE.ShapeUtils.triangulateShape(ring.map(([x, y]) => new THREE.Vector2(x, y)), []).map((t) => t.map((k) => ring[k])).map((t) => (area(t) > 0 ? t.reverse() : t));

// ---- Walls, frames and mouldings, gathered into one mesh per material. ----

/** Flat faces in one list. at() sets a frame of its own, so that the same lines draw every side of a house: x to the right of the wall's own front, outwards is -z. */
class Work {
  p: number[] = []; q: number[] = []; private balls: [number, number, P3][] = [];
  private x = 0; private z = 0; private u = 1; private v = 0; private tint = new THREE.Color();
  /** A lit list takes a number from LIT in place of a colour. */
  constructor(private lit = false) {}
  at(x = 0, z = 0, turn = 0) { this.x = x; this.z = z; this.u = cos(turn); this.v = sin(turn); return this; }
  private put(p: P3) { this.p.push(this.x + p[0] * this.u - p[2] * this.v, p[1], this.z + p[0] * this.v + p[2] * this.u); }
  face(col: number, a: P3, b: P3, c: P3, d?: P3) {
    for (const p of d ? [a, b, c, a, c, d] : [a, b, c]) {
      this.put(p);
      if (this.lit) this.q.push((col * 64 + 32) / SIZE, 1 - 16 / SIZE); else { const t = this.tint.setHex(col); this.q.push(t.r, t.g, t.b); }
    }
  }
  /** An upright piece of wall at depth z. */
  flat(col: number, x0: number, x1: number, y0: number, y1: number, z: number) { this.face(col, [x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z]); }
  /** A level piece, seen from above, or from below if x0 is the larger one. */
  level(col: number, x0: number, x1: number, z0: number, z1: number, y: number) { this.face(col, [x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]); }
  /** An upright piece along z, seen from +x, or from -x if z0 is the larger one. */
  cheek(col: number, x: number, y0: number, y1: number, z0: number, z1: number) { this.face(col, [x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]); }
  /** A sloping piece, turned so that it is seen from above. */
  slope(col: number, a: P3, b: P3, c: P3, d?: P3) { if ((b[2] - a[2]) * (c[0] - a[0]) < (b[0] - a[0]) * (c[2] - a[2])) this.face(col, ...((d ? [d, c, b, a] : [c, b, a]) as [P3, P3, P3])); else this.face(col, a, b, c, d); }
  /** A block, its front at z0. The side towards the wall is left out unless `back`. */
  slab(col: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, back = false) {
    this.flat(col, x0, x1, y0, y1, z0); this.level(col, x0, x1, z0, z1, y1); this.level(col, x1, x0, z0, z1, y0); this.cheek(col, x0, y0, y1, z1, z0); this.cheek(col, x1, y0, y1, z0, z1);
    if (back) this.flat(col, x1, x0, y0, y1, z1);
  }
  /** An upright shape (x, y) from z0 back to z1. */
  plate(col: number, ring: P2[], z0: number, z1: number, edge = col, back = false) {
    const way = turned(ring); for (const [a, b, c] of tiles(way)) { this.face(col, [a[0], a[1], z0], [b[0], b[1], z0], [c[0], c[1], z0]); if (back) this.face(col, [c[0], c[1], z1], [b[0], b[1], z1], [a[0], a[1], z1]); }
    way.forEach((p, i) => { const n = way[(i + 1) % way.length]; this.face(edge, [p[0], p[1], z0], [p[0], p[1], z1], [n[0], n[1], z1], [n[0], n[1], z0]); });
  }
  /** A body over an outline (x, z), which may end in another one. */
  mass(col: number, ring: P2[], y0: number, y1: number, top = ring, lid = col, foot = 0) {
    const way = turned(ring), end = way === ring ? top : [...top].reverse(), at = ([x, z]: P2, y: number): P3 => [x, y, z];
    way.forEach((p, i) => { const j = (i + 1) % way.length; this.face(col, at(p, y0), at(way[j], y0), at(end[j], y1), at(end[i], y1)); });
    for (const [a, b, c] of tiles(end)) this.face(lid, at(a, y1), at(b, y1), at(c, y1)); if (foot) for (const [a, b, c] of tiles(way)) this.face(foot, at(c, y0), at(b, y0), at(a, y0));
  }
  /** A moulding: pairs of (how far out, height), led along a line in plan. Outwards is to the left of the way. */
  sweep(col: number, path: P2[], line: P2[]) {
    const n = path.map((p, i): P2 => {
      const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]], one = (s: P2, t: P2): P2 => { const l = Math.hypot(t[0] - s[0], t[1] - s[1]) || 1; return [(t[1] - s[1]) / l, (s[0] - t[0]) / l]; };
      const c = i ? one(a, p) : one(p, b), d = i < path.length - 1 ? one(p, b) : c, m: P2 = [c[0] + d[0], c[1] + d[1]], k = 2 / Math.max(0.4, m[0] * m[0] + m[1] * m[1]);
      return [m[0] * k, m[1] * k];
    });
    const at = (i: number, [o, y]: P2): P3 => [path[i][0] + n[i][0] * o, y, path[i][1] + n[i][1] * o];
    for (let i = 1; i < path.length; i++) for (let k = 1; k < line.length; k++) this.face(col, at(i - 1, line[k - 1]), at(i - 1, line[k]), at(i, line[k]), at(i, line[k - 1]));
  }
  /** A round or (with flutes) grooved post. */
  post(col: number, x: number, z: number, y0: number, y1: number, r0: number, r1 = r0, n = 10, groove = 1) {
    const at = (i: number, r: number, y: number): P3 => { const k = i % 2 ? groove : 1, a = (i / n) * pi * 2; return [x + cos(a) * r * k, y, z + sin(a) * r * k]; };
    for (let i = 0; i < n; i++) { this.face(col, at(i, r0, y0), at(i, r1, y1), at(i + 1, r1, y1), at(i + 1, r0, y0)); this.face(col, at(i + 1, r1, y1), at(i, r1, y1), [x, y1, z]); }
  }
  ball(col: number, x: number, y: number, z: number, r: number, n = 14, m = 8) {
    this.put([x, y, z]); const c = this.p.splice(-3) as P3, from = this.count;
    const at = (i: number, j: number): P3 => { const a = (i / n) * pi * 2, b = (j / m) * pi; return [x + cos(a) * sin(b) * r, y + cos(b) * r, z + sin(a) * sin(b) * r]; };
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { if (j) this.face(col, at(i, j), at(i + 1, j), at(i, j + 1)); if (j < m - 1) this.face(col, at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)); }
    this.balls.push([from, this.count, c]);
  }
  tube(col: number, a: P3, b: P3, r: number, n = 4) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(...(Math.abs(d.y) > 0.9 ? [1, 0, 0] : [0, 1, 0])).cross(d).normalize(), t = d.clone().cross(s);
    const at = (p: P3, i: number): P3 => { const c = cos((i / n) * pi * 2) * r, e = sin((i / n) * pi * 2) * r; return [p[0] + s.x * c + t.x * e, p[1] + s.y * c + t.y * e, p[2] + s.z * c + t.z * e]; };
    for (let i = 0; i < n; i++) this.face(col, at(a, i), at(a, i + 1), at(b, i + 1), at(b, i));
  }
  /** A wall with openings, their sides `deep` metres thick. */
  wall(col: number, x0: number, x1: number, y0: number, y1: number, holes: Hole[], deep: number, side = col) {
    const ys = [...new Set([y0, y1, ...holes.flatMap((h) => [h[2], h[3]])])].filter((y) => y >= y0 && y <= y1).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++) {
      const m = (ys[i] + ys[i - 1]) / 2; let x = x0;
      for (const h of holes.filter((o) => o[2] < m && o[3] > m).sort((a, b) => a[0] - b[0])) { if (h[0] > x) this.flat(col, x, h[0], ys[i - 1], ys[i], 0); x = h[1]; }
      if (x1 > x) this.flat(col, x, x1, ys[i - 1], ys[i], 0);
    }
    for (const [a, b, c, d] of holes) {
      this.level(side, a, b, 0, deep, c); this.level(side, b, a, 0, deep, d); this.cheek(side, a, c, d, 0, deep); this.cheek(side, b, c, d, deep, 0);
    }
  }
  /** A picture from the sheet between four corners: lower left, lower right, upper right, upper left. */
  picture(name: string, ...at: [P3, P3, P3, P3]) { for (const k of [2, 1, 0, 3, 2, 0]) this.put(at[k]); this.q.push(...places(name).flat()); }
  /** The same, upright and read from the front. */
  sign(name: string, x0: number, x1: number, y0: number, y1: number, z: number) { this.picture(name, [x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]); }
  /** The same, round. */
  dial(name: string, x: number, y: number, z: number, r: number, n = 16) {
    const [a, b, c, d] = cells.get(name)!, at = (t: number, q: number) => { const u = cos(t * pi * 2) * q, v = sin(t * pi * 2) * q; this.put([x - u * r, y + v * r, z]); this.q.push((a + c) / 2 + (u * (c - a)) / 2, (b + d) / 2 + (v * (d - b)) / 2); };
    for (let i = 0; i < n; i++) { at((i + 1) / n, 1); at(i / n, 1); at(0, 0); }
  }
  get count() { return this.p.length / 3; }
  mesh(what: Made | 'glow'): THREE.Mesh {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute(this.lit ? 'uv' : 'color', new THREE.Float32BufferAttribute(this.q, this.lit ? 2 : 3)); g.computeVertexNormals();
    for (const [a, b, c] of this.balls) for (let i = a; i < b; i++) { const d = new THREE.Vector3(...(this.p.slice(i * 3, i * 3 + 3) as P3)).sub(new THREE.Vector3(...c)).normalize(); g.attributes.normal.setXYZ(i, d.x, d.y, d.z); }
    if (what === 'glow') return new THREE.Mesh(g, shining()); if (what !== 'brick') return made([g], what);
    const n = g.attributes.normal, at = (i: number) => this.p.slice(i * 3, i * 3 + 3); g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: this.count }, (_, i) => { const [x, y, z] = at(i), flat = Math.abs(n.getY(i)) > 0.7; return [(flat || Math.abs(n.getZ(i)) > 0.7 ? x : z) / PATCH, (flat ? z : y) / PATCH]; }).flat(), 2));
    const o = new THREE.Mesh(g, bricks()); o.castShadow = o.receiveShadow = true; return o;
  }
}

/** Thin shadow lines across a wall, broken by its openings: courses of brick or boards. */
function courses(w: Work, col: number, x0: number, x1: number, y0: number, y1: number, step: number, holes: Hole[], thick = 0.03, edge = 0.1) {
  for (let y = y0; y < y1; y += step) {
    let x = x0;
    for (const h of [...holes.filter((o) => o[2] - edge < y && o[3] + edge > y).sort((a, b) => a[0] - b[0]), [x1 + edge, 0, 0, 0]]) { if (h[0] - edge > x) w.flat(col, x, h[0] - edge, y, y + thick, -0.008); x = h[1] + edge; }
  }
}
/** The panes of an opening: a frame, posts between the sashes and rails across at parts of the height. fine: thin bars in the upper part, or -1 for small diamonds. Now and then a blind is down. */
function sash(trim: Work, glass: Work, col: number, h: Hole, deep: number, posts: number, rails: number[], fine = 0) {
  const [a, b, c, d] = h, w = 0.07, z = deep - 0.07, step = (b - a) / posts, id = luck(a + c * 3, d);
  glass.flat(0x5b6b70, a, b, c, d, deep);
  for (const [x0, x1, y0, y1] of [[a, a + w, c, d], [b - w, b, c, d], [a, b, d - w, d], [a, b, c, c + w * 1.3]]) trim.slab(col, x0, x1, y0, y1, z, deep);
  for (let i = 1; i < posts; i++) trim.slab(col, a + step * i - w * 0.8, a + step * i + w * 0.8, c, d, z, deep);
  for (const r of rails) trim.flat(col, a, b, c + (d - c) * r - 0.03, c + (d - c) * r + 0.03, z + 0.02);
  if (fine < 0) for (let i = 0; i < posts * 2; i++) {
    const y0 = c + (d - c) * rails[0], n = Math.max(1, Math.round((d - y0) / step)), u = step / 2, v = (d - y0) / n;
    for (let j = 0; j < n; j++) for (const s of [0, 1]) { const x = a + u * i, y = y0 + v * (j + s), e = y0 + v * (j + 1 - s); trim.face(col, [x, y - 0.013, z + 0.03], [x, y + 0.013, z + 0.03], [x + u, e + 0.013, z + 0.03], [x + u, e - 0.013, z + 0.03]); }
  }
  for (let i = 0; i < posts * fine; i++) if (i % fine) trim.flat(col, a + (step / fine) * i - 0.014, a + (step / fine) * i + 0.014, c + (d - c) * rails[0], d, z + 0.04);
  for (let i = 0; i < posts; i++) if (luck(id * 9 + i, c) > 0.62) trim.flat(0xb9b2a0, a + step * i + 0.08, a + step * (i + 1) - 0.08, d - (d - c) * (0.2 + 0.45 * luck(i, id)), d - 0.07, deep - 0.012);
}
/** Points of a bend from angle a to b, in half turns. */
const bend = (x: number, y: number, rx: number, ry: number, a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + ((b - a) * i) / n) * pi; return [x + cos(t) * rx, y + sin(t) * ry]; }).flat();
/** Capital letters: how wide they are, and their strokes, x to the right and y up, both from 0 to 1. The small e is a round capital. */
const STROKES: Record<string, [number, number[][]]> = {
  N: [1, [[0, 0, 0, 1, 1, 0, 1, 1]]], E: [0.84, [[1, 1, 0, 1, 0, 0, 1, 0], [0, 0.5, 0.85, 0.5]]], e: [1.05, [bend(0.56, 0.5, 0.56, 0.5, 0.3, 1.7, 9), [0, 0.5, 1.02, 0.5]]],
  P: [0.9, [[0, 0, 0, 1, ...bend(0.55, 0.73, 0.45, 0.27, 0.5, -0.5, 6), 0, 0.46]]], T: [0.95, [[0, 1, 1, 1], [0.5, 1, 0.5, 0]]], U: [0.95, [[0, 1, ...bend(0.5, 0.36, 0.5, 0.36, 1, 2, 7), 1, 1]]],
  V: [1.08, [[0, 1, 0.5, 0, 1, 1]]], A: [0.98, [[0, 0, ...bend(0.5, 0.62, 0.5, 0.38, 1, 0, 7), 1, 0], [0, 0.4, 1, 0.4]]], I: [0, [[0, 0, 0, 1]]],
  R: [0.92, [[0, 0, 0, 1, ...bend(0.5, 0.74, 0.5, 0.26, 0.5, -0.5, 6), 0, 0.48], [0.5, 0.48, 1, 0]]], Y: [0.98, [[0, 1, ...bend(0.5, 0.74, 0.5, 0.27, 1, 2, 6), 1, 1], [0.5, 0.47, 0.5, 0]]],
  S: [0.88, [[...bend(0.5, 0.76, 0.5, 0.24, 0.08, 1.5, 8), ...bend(0.5, 0.26, 0.5, 0.26, 0.5, -0.92, 8).slice(2)]]],
};
/** Letters of sheet metal with a tube of neon along the middle, centred on x. gap: clear space between two strokes. */
function neon(trim: Work, glow: Work, text: string, x: number, y: number, z: number, w: number, h: number, gap: number, thick: number, col: number, light: number) {
  let left = x + ([...text].reduce((n, c) => n + STROKES[c][0] * w, 0) + (text.length - 1) * (gap + thick)) / 2;
  for (const ch of text) {
    const [wide, strokes] = STROKES[ch], from = left, at = (a: number, b: number): P2 => [from - a * wide * w, y + b * h]; left -= wide * w + gap + thick;
    for (const s of strokes) for (let i = 2; i < s.length; i += 2) {
      const a = at(s[i - 2], s[i - 1]), b = at(s[i], s[i + 1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l;
      // How far a stroke runs on past a bend, so that the two close the corner.
      const past = (k: number) => { if (k < 2 || k + 2 >= s.length) return 0; const m = at(s[k - 2], s[k - 1]), v = at(s[k], s[k + 1]), o = at(s[k + 2], s[k + 3]), d: P2 = [v[0] - m[0], v[1] - m[1]], e: P2 = [o[0] - v[0], o[1] - v[1]], c = (d[0] * e[0] + d[1] * e[1]) / Math.hypot(...d) / Math.hypot(...e); return Math.min(0.6, Math.sqrt((1 - c) / (1.001 + c)) / 2); };
      const e0 = past(i - 2), e1 = past(i);
      const bar = (t: number, w0: number, w1: number): P2[] => [[a[0] - dx * w0 - dy * t, a[1] - dy * w0 + dx * t], [b[0] + dx * w1 - dy * t, b[1] + dy * w1 + dx * t], [b[0] + dx * w1 + dy * t, b[1] + dy * w1 - dx * t], [a[0] - dx * w0 + dy * t, a[1] - dy * w0 - dx * t]];
      trim.plate(col, bar(thick / 2, thick * e0, thick * e1), z, z + 0.14);
      const [p, q, r, t] = bar(thick * 0.2, thick * 0.4 * e0, thick * 0.4 * e1).map(([u, v]): P3 => [u, v, z - 0.035]); glow.face(light, p, q, r, t);
    }
  }
}
/** Bulbs under a canopy that run around. Tell it the time. */
function bulbs(glow: Work, at: P3[]) {
  const from = at.map(([x, y, z]) => { const n = glow.count, r = 0.055; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((p, i, l) => [p, l[(i + 1) % 4]])) glow.face(LIT.warm, [x + a[0] * r, y, z + a[1] * r], [x + b[0] * r, y, z + b[1] * r], [x, y - 0.1, z]); return n; });
  let was = -1;
  return (mesh: THREE.Mesh, t: number) => {
    const step = Math.floor(t * 5) % 3; if (step === was) return; was = step;
    const uv = mesh.geometry.attributes.uv as THREE.BufferAttribute;
    from.forEach((n, i) => { const u = ((i % 3 === step ? LIT.dim : LIT.warm) * 64 + 32) / SIZE; for (let k = 0; k < 12; k++) uv.setX(n + k, u); });
    uv.needsUpdate = true;
  };
}
type Live = (t: number) => void;
/** Light at night, and whatever moves. */
const lit = (colour: number, power: number, reach: number, /** For the second mesh alone: a room with its lamps on. */ room = 0) => (o: THREE.Object3D, t: number, night: number) => { flood(o, night, colour, power, reach); if (room) flood(o.children[1], Math.max(0.3, night), 0xffefd2, room, 5); shining().emissiveIntensity = 0.42 + 0.75 * night; if (masonry) masonry.emissiveIntensity = night * 0.065; (o.userData.live as Live | undefined)?.(t); };
const frames = (...all: Work[]) => (x = 0, z = 0, turn = 0) => { for (const w of all) w.at(x, z, turn); };
/** Rooms one can ride into have a floor of their own, for the wheels too. height: of that floor over the middle of the model, where the bare ground is at g. */
const walkIn = (look: number, height: (x: number, z: number, g: number) => number | undefined): Landmark['visit'] => (o, _t, _n, _x, _z, world) => {
  if (o.userData.world === world) return false; o.userData.world = world;
  const a = (look * pi) / 180, c = cos(a), s = sin(a), p = o.position;
  world.walkways.push((u, v) => { const e = u - p.x, f = v - p.z; if (Math.abs(e) > 25 || Math.abs(f) > 25) return undefined; const h = height(e * c + f * s, f * c - e * s, world.land(u, v) - p.y); return h === undefined ? undefined : p.y + h; });
  world.version++; return false;
};
const parapet = (w: Work, r: Hole, y: number, top: number, col: number, roof: number, t = 0.35, lid = w) => {
  const [a, b, c, d] = r, up = (x0: number, x1: number, z0: number, z1: number) => w.slab(col, x0, x1, top - 0.09, top, z0, z1, true); lid.level(roof, a, b, c, d, y);
  w.flat(col, b, a, y, top, c + t); w.flat(col, a, b, y, top, d - t); w.cheek(col, a + t, y, top, c, d); w.cheek(col, b - t, y, top, d, c);
  up(a - 0.04, b + 0.04, c - 0.04, c + t); up(a - 0.04, b + 0.04, d - t, d + 0.04); up(a - 0.04, a + t, c, d); up(b - t, b + 0.04, c, d);
};

// ---- The Neptune, 1921: cream brick over a marquee of mint, gold and dark blue. ----

/** How high the floor of the lobby lies, level with the pavement before it. */
const LOBBY = 0.42;
function neptune() {
  shining();
  const brick = new Work(), trim = new Work(), glass = new Work(), glow = new Work(true), on = frames(brick, trim, glass, glow);
  const L = -16.3, R = 16.45, F = -4.5, B = 27, mid = 7.2, H = 13, G = 5.55, bay = (R - L) / 7, cream = 0xe6d8b4, tan = 0xb79c6c, frame = 0xe6e0d0, deep = 0.26;
  // Two rows of windows. Each pair stands between bands of darker brick with small teeth, and over panels of upright bricks.
  const upper = (x0: number, x1: number, at: [number, number, number][], end = H) => {
    const holes: Hole[] = at.flatMap(([x, w, n]): Hole[] => n === 3 ? [[x - w, x + w, 6.75, 9], [x - w, x - w + 1, 10.25, 12], [x + w - 1, x + w, 10.25, 12]] : [[x - w, x + w, 6.75, 9], [x - w, x + w, 10.25, 12]]);
    brick.wall(cream, x0, x1, G, end, holes, deep, tan);
    for (const h of holes) { const w = h[1] - h[0]; sash(trim, glass, frame, h, deep, w > 2 ? 2 : 1, [0.56], 4); trim.slab(frame, h[0] - 0.08, h[1] + 0.08, h[2] - 0.12, h[2], -0.1, 0); }
    for (const [x, w] of at) {
      brick.slab(tan, x - w - 0.2, x + w + 0.2, 12.02, 12.18, -0.03, 0);
      for (const s of [-1, 1]) { const a = x + s * w, strip = (o: number, y0: number, y1: number, z: number) => brick.flat(tan, Math.min(a, a + s * o), Math.max(a, a + s * o), y0, y1, z); strip(0.13, 5.85, 12.02, -0.01); for (let y = 5.85; y < 11.95; y += 0.136) strip(0.25, y, y + 0.068, -0.014); }
      for (const [c, d] of [[5.95, 6.55], [9.12, 10.05]]) for (let u = x - w + 0.05; u < x + w; u += 0.105) brick.flat(0x9c8a64, u, u + 0.016, c, d, -0.008);
    }
    for (let i = 1; i < at.length; i++) if (at[i][1] > 1 && at[i - 1][1] > 1) { const x = (at[i][0] + at[i - 1][0]) / 2; for (const [a, b, c, d] of [[-0.3, -0.25, 6.1, 11.3], [0.25, 0.3, 6.1, 11.3], [-0.3, 0.3, 11.3, 11.36]]) brick.flat(0x8d7a57, x + a, x + b, c, d, -0.012); }
  };
  const crown = (x0: number, x1: number, y: number) => {
    for (let x = x0 + 0.2; x < x1; x += 0.42) brick.slab(tan, x, x + 0.2, y - 0.62, y - 0.4, -0.12, 0);
    brick.slab(tan, x0, x1, y - 0.4, y - 0.3, -0.16, 0); trim.slab(0x4c4a44, x0 - 0.3, x1 + 0.3, y - 0.12, y + 0.08, -0.42, 0.3, true); trim.slab(0x5a564d, x0 - 0.15, x1 + 0.15, y - 0.3, y - 0.12, -0.26, 0);
  };
  on(0, F);
  upper(L, R, Array.from({ length: 7 }, (_, i): [number, number, number] => [L + bay * (i + 0.5), 1.42, i === 1 ? 3 : 2])); crown(L, R, H);
  // Brooklyn Avenue: the front house with its fire stairs, then the long hall.
  const zc = (F + mid) / 2, half = (mid - F) / 2;
  on(L, zc, 1.5 * pi);
  upper(-half, half, [[3.45, 1.45, 2], [0.15, 0.6, 1], [-3.35, 1.35, 2]]); crown(-half, half, H);
  for (const y of [6.7, 10.2]) {
    trim.slab(iron, -1.1, 1.4, y - 0.08, y, -1.05, 0);
    for (const h of [0.5, 0.95]) { trim.tube(iron, [-1.1, y + h, -1.05], [1.4, y + h, -1.05], 0.022); for (const x of [-1.1, 1.4]) trim.tube(iron, [x, y + h, -1.05], [x, y + h, 0], 0.022); }
    for (let x = -1.1; x < 1.41; x += 0.25) trim.tube(iron, [x, y, -1.05], [x, y + 0.95, -1.05], 0.012, 3);
    for (const x of [-1.1, 1.4]) trim.tube(iron, [x, y - 0.05, -0.95], [x, y - 0.95, 0], 0.03);
  }
  for (const x of [-0.95, -0.5]) trim.tube(iron, [x, 3.3, -0.9], [x, H + 0.6, -0.9], 0.02); for (let y = 3.4; y < H + 0.5; y += 0.36) trim.tube(iron, [-0.95, y, -0.9], [-0.5, y, -0.9], 0.012, 3);
  // Down the steps to the record shop.
  trim.wall(cream, -half, half, -2, G, [[-2.4, 1.6, 0.1, 5.1]], 0.2, 0x8c8f90); trim.flat(0x858a8d, -2.4, 1.6, 1.4, 5.1, 0.2);
  for (const [y0, y1, c] of [[-0.6, 1.25, 0xe6e6e0], [1.25, 1.42, 0x3e6256], [0.62, 0.7, 0x3e6256]]) trim.flat(c, -2.4, 1.6, y0, y1, 0.17);
  for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) trim.plate(0x24443a, [[x - 0.4, 1], [x - 0.8, 0.68], [x - 0.4, 0.4], [x, 0.68]].map(([a, b]): P2 => [a, b]), 0.14, 0.17);
  for (const y of [0.55, 1.05]) { trim.tube(iron, [-3.3, y, -1.15], [2, y, -1.15], 0.025); trim.tube(iron, [2, y, -1.15], [2, y, 0], 0.025); } for (let x = -3.3; x < 2.1; x += 0.66) trim.tube(iron, [x, -0.6, -1.15], [x, 1.22, -1.15], 0.022);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 1.3, b = ((i + 1) / 6) * 1.3; trim.slope(0x918b7d, [-2.5, 3.6 + cos(a) * 0.95, -sin(a) * 1.2], [1.7, 3.6 + cos(a) * 0.95, -sin(a) * 1.2], [1.7, 3.6 + cos(b) * 0.95, -sin(b) * 1.2], [-2.5, 3.6 + cos(b) * 0.95, -sin(b) * 1.2]); }
  glow.sign('records', -2.5, 1.7, 2.9, 3.86, -1.17); for (const x of [-2.5, 1.7]) trim.face(0x1b1a18, [x, 2.9, -1.17], [x, 3.86, -1.17], [x, 4.4, -0.3], [x, 2.9, 0]);
  trim.slab(0x6c675c, -half, half, G - 0.12, G + 0.1, -0.3, 0); trim.slab(0x8b867b, -half, -2.5, -2, 0.55, -0.06, 0);
  trim.slab(0xa62a25, 2.2, half, 3.3, 4.2, -0.9, 0); trim.slope(0xa62a25, [2.2, 4.2, -0.9], [half, 4.2, -0.9], [half, 4.9, 0], [2.2, 4.9, 0]); trim.slab(frame, 2.3, half - 0.4, 0.5, 3.3, -0.04, 0); glass.flat(0x5c6a68, 2.5, half - 0.6, 0.8, 3.2, -0.05);
  on(L, (mid + B) / 2, 1.5 * pi);
  const hall = (B - mid) / 2, small: Hole[] = [...[8.2, 6.9, 2.4, 0.6, -1.2].map((x): Hole => [x - 0.42, x + 0.42, 8.6, 9.9]), ...[7.4, 4.6, 1.8, -1, -3.8].map((x): Hole => [x - 0.4, x + 0.4, 5.2, 6.3])];
  brick.wall(cream - 0x060606, -hall, hall, -2.5, 11.1, [...small, [-8.6, -6.6, -0.3, 2.3]], 0.2); for (const h of small) sash(trim, glass, frame, h, 0.2, 1, [0.5]);
  for (const x of [-8.6, -7.58]) trim.slab(0x8f322a, x + 0.04, x + 0.98, -0.3, 2.26, 0.12, 0.2);
  for (const x of [-hall, -5.6, 3.4, hall]) brick.slab(cream - 0x0a0a0a, x - 0.35, x + 0.35, -2.5, 10.7, -0.12, 0); brick.slab(tan, -hall, hall, 10.7, 11.1, -0.16, 0);
  // The alley and the back stay plain.
  on(R, (F + B) / 2, 0.5 * pi); const all = (B - F) / 2;
  const alley: Hole[] = [-13, -9.4, -5.8].flatMap((x): Hole[] => [[x - 0.6, x + 0.6, 6.75, 8.8], [x - 0.6, x + 0.6, 10.2, 12]]); brick.wall(cream - 0x101010, -all, -all + mid - F, -2, H, alley, 0.2); for (const h of alley) sash(trim, glass, frame, h, 0.2, 1, [0.5]);
  brick.flat(cream - 0x141410, -all + mid - F, all, -2.5, 11.1, 0); on(0, B, pi); brick.flat(cream - 0x141410, -R, -L, -2.5, 11.1, 0);
  on(); brick.flat(cream - 0x101010, R, L, 10, H, mid);
  parapet(brick, [L, R, F, mid], H - 0.7, H - 0.13, 0xcdbb91, 0x5f5e5a, 0.35, trim); parapet(brick, [L, R, mid, B], 10.5, 11.12, 0xc4b288, 0x676662, 0.35, trim);
  brick.slab(0x8d4a38, 11, 12.6, H - 0.7, H + 1.8, 5, 6.3, true); brick.slab(0x9b9583, 11, 12.6, H + 1.8, H + 1.95, 4.95, 6.35, true); for (const [x, z] of [[-9, 12], [4, 16], [9, 21]]) trim.slab(0x9da2a2, x - 0.9, x + 0.9, 10.5, 11.9, z, z + 1.6, true);

  // The shops along 45th.
  on(0, F);
  const mx = -6.6, door = mx + 5.3, end = mx - 5.3, shops: [string, number, number][] = [['books', 0x7d2a26, 0xd9d2bd], ['coffee', 0x23413a, 0xd9d2bd], ['noodles', 0x8a3420, 0xc9cbb8], ['records', 0x2a3550, 0xd9d2bd]], sw = (R - door) / 4;
  trim.slab(0x6c675c, L - 0.2, R + 0.1, G - 0.12, G + 0.1, -0.32, 0);
  // The pavement falls along the front: every door stands as high as the ground before it.
  shops.forEach(([name, sign, paint], i) => {
    const x0 = door + sw * i, x1 = x0 + sw, a = x0 + 0.3, b = x1 - 0.3, d = i % 2 ? a : b - 1.15, f = [0.32, 0.24, 0.17, 0.12][i];
    trim.wall(paint, x0, x1, -1.6, G - 0.1, [[a, b, f, 3.35]], 0.45, 0x3a3b38);
    for (const x of [x0, x1]) for (const [w, y0, y1, z] of [[0.24, -1.6, f + 0.5, -0.2], [0.18, f + 0.5, 4.9, -0.14], [0.26, 3.3, 3.5, -0.24], [0.26, 4.9, 5.3, -0.26]]) trim.slab(paint, x - w, x + w, y0, y1, z, 0);
    for (const x of row(3, sw - 1)) trim.slab(paint - 0x141410, x0 + sw / 2 + x - 0.52, x0 + sw / 2 + x + 0.52, 4.4, 5.15, -0.05, 0);
    trim.slab(sign, a - 0.05, b + 0.05, 3.45, 4.2, -0.1, 0); if (name !== 'records') glow.sign(name, (a + b) / 2 - 1.5, (a + b) / 2 + 1.5, 3.5, 4.15, -0.12);
    glass.flat(0x57645f, a, b, f, 3.35, 0.45); trim.slab(iron, d, d + 1.15, f, f + 0.3, 0.4, 0.45);
    for (const x of [d, d + 1.15]) trim.slab(iron, x - 0.05, x + 0.05, f, 3.35, 0.36, 0.45); trim.slab(iron, a, b, 2.52, 2.62, 0.36, 0.45);
    const p = i % 2 ? [d + 1.2, b] : [a, d - 0.05]; trim.slab(sign - 0x0a0a0a, p[0], p[1], -0.3, f + 0.55, 0.1, 0.45); glass.slab(0x65726c, p[0], p[1], f + 0.55, 2.52, 0.1, 0.45); for (const x of p) trim.slab(iron, x - 0.04, x + 0.04, f + 0.55, 2.56, 0.07, 0.15); trim.slab(iron, p[0], p[1], 2.5, 2.6, 0.06, 0.16);
    glow.sign(`poster${(i * 3 + 1) % 8}`, p[0] + 0.3, p[0] + 0.85, f + 0.85, f + 1.65, 0.08); if (i % 2) glow.sign(`poster${(i + 4) % 8}`, p[0] + 1.1, p[0] + 1.6, f + 0.75, f + 1.45, 0.08);
    glow.slab(LIT.warm, p[0] + 0.1, p[1] - 0.1, 2.38, 2.46, 0.2, 0.24);
  });
  // The deli on the corner has its red awning around both sides.
  trim.wall(0xd6cfbc, L, end, -1.6, G - 0.1, [[L + 0.9, end - 0.35, 0.36, 3.2]], 0.35, 0x4a4540); glass.flat(0x5c6a66, L + 0.9, end - 0.35, 0.36, 3.2, 0.35); for (const x of [L + 0.95, L + 2.1, end - 0.4]) trim.slab(frame, x - 0.05, x + 0.05, 0.36, 3.2, 0.25, 0.35);
  trim.slab(0xc9c0a8, L + 0.9, end - 0.35, 0.2, 0.9, 0.2, 0.35); trim.slab(0xa62a25, L - 0.9, end - 0.1, 3.3, 4.2, -0.9, 0); trim.slope(0xa62a25, [L - 0.9, 4.2, -0.9], [end - 0.1, 4.2, -0.9], [end - 0.1, 4.9, 0], [L, 4.9, 0]); glow.sign('deli', L + 0.5, end - 0.9, 3.4, 4.12, -0.92);

  // The way in: checkered floor, doors with round lights, the ticket box in the middle.
  const inn = mx - 4.7, out = mx + 4.7, tile = 0xa4553c, back = 3.6, f = LOBBY;
  trim.level(0xc9b98c, out, inn, -0.02, back, 3.72); trim.slab(0x4a453b, inn, out, -0.6, f - 0.03, -0.85, back);
  glow.picture('checks', [out, f, -0.85], [inn, f, -0.85], [inn, f, back], [out, f, back]);
  trim.cheek(tile, inn, 0, 3.72, 0, back); trim.cheek(tile, out, 0, 3.72, back, 0);
  for (const s of [-1, 1]) { const x = mx + s * 5; trim.slab(tile, x - 0.32, x + 0.32, -1.5, 3.72, -0.12, 0.3); trim.slab(brass, x - 0.26, x + 0.26, f + 0.8, f + 2.7, -0.18, -0.12); glow.sign(`poster${s + 2}`, x - 0.2, x + 0.2, f + 0.9, f + 2.6, -0.19); }
  trim.flat(0x26332c, inn, out, 0, 3.72, back);
  for (const x of [-3.4, -2.3, -1.2, 1.2, 2.3, 3.4]) { trim.slab(0x1c2a24, mx + x - 0.52, mx + x + 0.52, f, f + 2.5, back - 0.1, back); trim.slab(brass, mx + x - 0.38, mx + x - 0.32, f + 0.9, f + 1.5, back - 0.16, back - 0.1); for (let i = 0; i < 14; i++) { const a = (i / 14) * pi * 2, b = ((i + 1) / 14) * pi * 2; glow.face(LIT.gold, [mx + x, f + 1.8, back - 0.12], [mx + x + cos(a) * 0.15, f + 1.8 + sin(a) * 0.15, back - 0.12], [mx + x + cos(b) * 0.15, f + 1.8 + sin(b) * 0.15, back - 0.12]); } }
  for (const s of [-1, 1]) { const x = mx + s * 4.62; for (const z of [1, 2.3]) { on(x, F + z, s * -0.5 * pi); trim.slab(brass, -0.5, 0.5, f + 0.75, f + 2.55, -0.06, 0); glow.sign(`poster${(z > 2 ? 4 : 6) + (s > 0 ? 1 : 0)}`, -0.42, 0.42, f + 0.85, f + 2.45, -0.07); } } on(0, F);
  const y = f; trim.slab(tile, mx - 0.85, mx + 0.85, y, y + 1.13, 0.5, 1.7, true); trim.slab(iron, mx - 0.9, mx + 0.9, y + 1.13, y + 1.23, 0.45, 1.75, true); glow.slab(LIT.warm, mx - 0.72, mx + 0.72, y + 1.23, y + 2.18, 0.62, 1.6); for (const x of [-0.78, 0, 0.78]) trim.slab(iron, mx + x - 0.04, mx + x + 0.04, y + 1.18, y + 2.28, 0.55, 0.63); trim.slab(iron, mx - 0.9, mx + 0.9, y + 2.18, y + 2.58, 0.45, 1.75, true); glow.sign('tickets', mx - 0.75, mx + 0.75, y + 2.22, y + 2.54, 0.44);

  // The marquee, from the bottom: a dark blue band with neon, gold corrugated sheet behind mint fins, the screen, the name.
  on(mx, F);
  const bow = (w: number, d: number, r: number, n = 13): P2[] => { const o: P2[] = [[-w / 2, 0]]; for (const s of [-1, 1]) for (let i = 0; i <= n; i++) { const a = ((s < 0 ? i : n - i) / n) * pi * 0.5; o.push([s * (w / 2 - r + r * cos(a)), -(d - r) - r * sin(a)]); } o.push([w / 2, 0]); return o; };
  const band = (w: number, d: number, y0: number, y1: number) => { const p = bow(w, d, 1.5); trim.mass(navy, p, y0, y1, p, 0x33506f, 0xc9b98c); for (const y of [y0 + 0.12, y1 - 0.14]) glow.sweep(LIT.mint, p, [[0.02, y - 0.02], [0.07, y], [0.02, y + 0.025]]); trim.sweep(0x4a86b8, p, [[0.015, y0 + 0.2], [0.015, y1 - 0.22]]); };
  glow.mass(LIT.soft, bow(10.1, 2.5, 1.35, 6), 3.7, 3.715, undefined, LIT.soft, LIT.soft); glow.level(LIT.soft, 4.6, -4.6, 0, 3.6, 3.71);
  band(10.5, 2.7, 3.72, 4.32); band(10.1, 2.5, 7.12, 7.62);
  const wave: P2[] = [], core = bow(9.5, 2.15, 1.35); for (let i = 1; i < core.length; i++) { const [a, b] = [core[i - 1], core[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 0.1)); for (let k = 0; k < n; k++) { const o = (k + i) % 2 ? 0.055 : 0; wave.push([a[0] + ((b[0] - a[0]) * k) / n + ((b[1] - a[1]) / l) * o, a[1] + ((b[1] - a[1]) * k) / n - ((b[0] - a[0]) / l) * o]); } } wave.push([4.75, 0]);
  trim.sweep(0xcaa94e, wave, [[0, 4.32], [0, 7.12]]);
  const wing = bow(9.6, 2.25, 1.4), n = wing.length;
  for (const p of [wing.slice(0, 15), wing.slice(n - 15)]) for (const y of [4.76, 5.55, 6.34]) trim.sweep(mint, p, [[0, y], [0.16, y + 0.02], [0.18, y + 0.33], [0.16, y + 0.66], [0, y + 0.68]]);
  trim.slab(mint, -3.42, 3.42, 4.74, 7.08, -2.52, -2.1); const screen = glow.count; glow.sign('page0', -3.28, 3.28, 4.87, 6.97, -2.54);
  // The name stands on the very edge, its feet before the blue band, with a green bar behind it.
  trim.slab(0x2f8a72, -3.95, 3.95, 7.86, 8.06, -2.5, -2.42, true); glow.flat(LIT.mint, -3.9, 3.9, 7.94, 7.98, -2.52); for (const x of row(8, 7)) trim.slab(iron, x - 0.03, x + 0.03, 7.6, 7.9, -2.46, -2.4, true);
  neon(trim, glow, 'NEPTUNe', 0, 7.5, -2.7, 0.7, 1.1, 0.12, 0.2, 0xe4e7de, LIT.mint);
  const spots: P3[] = []; for (const z of [-2.2, -1.5, -0.8, 0.2, 1.6]) for (const x of row(z < -1 ? 13 : 11, z < -1 ? 8 : 9)) spots.push([x, 3.69, z]);
  const chase = bulbs(glow, spots), o = group(brick.mesh('brick'), trim.mesh('paint'), glass.mesh('glass'), glow.mesh('glow')), shine = o.children[3] as THREE.Mesh;
  let page = -1;
  o.userData.live = ((t) => {
    chase(shine, t); const p = Math.floor(t / 6) % 3; if (p === page) return; page = p;
    const uv = shine.geometry.attributes.uv as THREE.BufferAttribute; places(`page${p}`).forEach(([u, v], i) => uv.setXY(screen + i, u, v)); uv.needsUpdate = true;
  }) satisfies Live;
  return o;
}

// ---- The Varsity, in the Meister Building: white terracotta with steps, red letters over a green canopy. ----

function varsity() {
  shining();
  const stone = new Work(), trim = new Work(), glow = new Work(true), on = frames(stone, trim, glow);
  const F = -3.4, W = 6.12, clay = 0xdcd6c8, lilac = 0xa9a9b8, green = 0x1d6b48, gold = 0xc2913a;
  on(0, F);
  stone.wall(clay, -W, W, 3.3, 10.05, [], 0);
  for (const s of [-1, 1]) { stone.slab(clay, s > 0 ? W - 1.05 : -W - 0.03, s > 0 ? W + 0.03 : 1.05 - W, 7.75, 10.45, -0.16, 0.5, true); stone.slab(0xc9c3b4, s > 0 ? W - 1.1 : -W - 0.08, s > 0 ? W + 0.08 : 1.1 - W, 10.45, 10.62, -0.22, 0.56, true); }
  // Lines that climb towards the middle, one above the other.
  for (const [y, w, d] of [[8.35, 1.5, 0.05], [8.95, 2.1, 0.09], [9.5, 1.6, 0.07], [10.05, 2.5, 0.12]]) {
    const at = [-W + 1.05, -w - 1.5, -w, w, w + 1.5, W - 1.05], up = [0, 0.16, 0.34, 0.16, 0];
    up.forEach((u, i) => {
      stone.slab(clay, at[i], at[i + 1], y - 0.42, y + u, -d, 0.4); stone.slab(0x8d887c, at[i] - 0.02, at[i + 1] + 0.02, y + u - 0.025, y + u + 0.03, -d - 0.07, 0);
      if (i) { const e = up[i - 1]; stone.slab(0x8d887c, at[i] - 0.03, at[i] + 0.03, y + Math.min(u, e), y + Math.max(u, e), -d - 0.06, 0); }
    });
  }
  glow.sign('meister', -1.75, 1.75, 7.86, 8.12, -0.13); stone.slab(clay, -1.9, 1.9, 7.8, 8.2, -0.11, 0);
  stone.sweep(clay, [[-W, 0.2], [-W, 0], [W, 0], [W, 0.2]], [[0.05, 7.02], [0.1, 7.1], [0.14, 7.24], [0.3, 7.34], [0.48, 7.42], [0.52, 7.58], [0.42, 7.7], [0.1, 7.76]]);
  for (let x = -W + 0.12; x < W; x += 0.3) stone.slab(0xcdc7b9, x, x + 0.16, 7.12, 7.3, -0.27, 0);
  for (const y of [6.35, 6.62, 6.95]) stone.slab(0xc4beb0, -W + 0.6, W - 0.6, y, y + 0.045, -0.05, 0);
  // At street level: tiles, two ways in, posters. The pavement falls along the front, so one way in lies higher than the other.
  const up = 0.35, low = 0.1;
  trim.wall(lilac, -W, W, -1.6, 3.35, [[-4.55, -1.3, up, 3], [2.35, 4.35, low, 3]], 1.3); for (const [a, b] of [[-W, -4.55], [-1.3, 2.35], [4.35, W]]) trim.slab(0x7d7d8c, a, b, 0.95, 1.12, -0.015, 0);
  courses(trim, 0x9595a6, -W, W, 0.3, 3.1, 0.3, [[-4.55, -1.3, 0, 3], [2.35, 4.35, 0, 3]], 0.014, 0);
  trim.flat(0x231d18, -4.55, -1.3, 0, 3, 1.3); trim.flat(0x231d18, 2.35, 4.35, 0, 3, 1.3); for (const [a, b] of [[-4.45, -3.45], [-3.4, -2.4], [-2.35, -1.4], [2.45, 3.35], [3.4, 4.25]]) { const y = a < 0 ? up : low; trim.slab(0x3b2c20, a, b, y, y + 2.45, 1.2, 1.3); glow.slab(LIT.warm, a + 0.14, b - 0.14, y + 1.05, y + 2.25, 1.17, 1.2); trim.slab(brass, a + 0.1, a + 0.15, y + 0.9, y + 1.3, 1.1, 1.2); }
  for (const [x, w, n] of [[-0.45, 0.5, 7], [1.05, 0.5, 1], [5.15, 0.55, 4], [-5.3, 0.55, 2]]) { trim.slab(0x15161a, x - w, x + w, 1, 2.65, -0.09, 0); glow.sign(`poster${n}`, x - w + 0.1, x + w - 0.1, 1.1, 2.55, -0.1); }
  // The canopy comes to a flat front, and a board stands on each slanting side.
  const plan: P2[] = [[-W, 0], [-W, -0.65], [-2.95, -2.55], [2.95, -2.55], [W, -0.65], [W, 0]];
  trim.mass(green, plan, 3.32, 4.1, plan, 0x2b4a3c, green); trim.sweep(gold, plan, [[0.02, 4.02], [0.07, 4.05], [0.07, 4.14], [0, 4.16]]); trim.sweep(0x2c855c, plan, [[0.02, 3.32], [0.05, 3.36], [0.02, 3.44]]);
  trim.mass(0xb98b3d, [[-5.4, 0.9], [-5.4, -0.6], [-2.4, -2.2], [2.4, -2.2], [5.4, -0.6], [5.4, 0.9]], 3.26, 3.3, undefined, 0xb98b3d, 0xb98b3d); glow.mass(LIT.soft, [[-5.2, 0], [-5.2, -0.55], [-2.35, -2.05], [2.35, -2.05], [5.2, -0.55], [5.2, 0]], 3.245, 3.255, undefined, LIT.soft, LIT.soft);
  const slant = Math.atan2(1.9, W - 2.95), long = Math.hypot(1.9, W - 2.95) / 2 - 0.12;
  for (const s of [-1, 1]) {
    on(s * (W + 2.95) * 0.5, F - 1.6, s * slant);
    trim.slab(gold, -long, long, 4.12, 6.5, -0.1, 0.3, true); glow.sign(s > 0 ? 'board0' : 'board1', -long + 0.09, long - 0.09, 4.24, 6.38, -0.115); for (const y of [4.17, 6.44]) glow.flat(LIT.gold, -long, long, y - 0.02, y + 0.02, -0.12);
    trim.slab(green, -long, long, 6.5, 6.62, -0.14, 0.34, true); for (const k of [0, 1, 2]) trim.slab([green, gold, green][k], (s > 0 ? long - 1.1 + k * 0.2 : -long), (s > 0 ? long : -long + 1.1 - k * 0.2), 6.62 + k * 0.09, 6.71 + k * 0.09, -0.12, 0.3, true);
    on(s * 2.74, F - 2.24); for (const k of [-0.2, -0.07, 0.07, 0.2]) { trim.post(gold, k, 0, 4.1, 6.72, 0.075, 0.075, 6); glow.slab(k > 0.1 || k < -0.1 ? LIT.gold : LIT.green, k - 0.016, k + 0.016, 4.15, 6.65, -0.1, -0.07); }
  }
  on(0, F); const ribs: P2[] = Array.from({ length: 65 }, (_, i): P2 => [-2.56 + i * 0.08, -1.5 - (i % 2) * 0.05]); glow.sweep(LIT.cream, ribs, [[0, 4.1], [0, 6.1]]); trim.slab(gold, -2.6, 2.6, 6.1, 6.2, -1.62, -1.3, true); trim.flat(0xe4d3a8, 2.6, -2.6, 4.1, 6.1, -1.3);
  neon(trim, glow, 'VARSITY', 0, 4.36, -2.2, 0.47, 1.44, 0.11, 0.24, 0xb3201c, LIT.red);
  const spots: P3[] = []; for (let i = 0; i < 5; i++) { const z = -1.95 + i * 0.55, w = Math.min(10, 4.4 + i * 1.75); for (const x of row(Math.round(w / 0.62), w)) spots.push([x, 3.23, z]); }
  const chase = bulbs(glow, spots);
  // The hall behind.
  on(); stone.cheek(0x9c988f, -W, -2, 9.5, 27.8, F); stone.cheek(0x9c988f, W, -2, 9.5, F, 27.8);
  stone.flat(0x9c988f, W, -W, -2, 9.5, 27.8); parapet(stone, [-W, W, F + 0.1, 27.8], 9.1, 9.5, 0xaaa69c, 0x55544f, 0.3); stone.slab(0xd5d2c9, -3.4, 0.4, 9.1, 12, 6, 12, true); stone.slab(0x8f8c84, 2, 4, 9.1, 10.5, 15, 17, true);
  const o = group(stone.mesh('stone'), trim.mesh('paint'), glow.mesh('glow')); o.userData.live = ((t) => chase(o.children[2] as THREE.Mesh, t)) satisfies Live; return o;
}

// ---- The University National Bank, 1913: white terracotta, giant pilasters, a round corner with a clock. ----

const corner = (r: number, x: number, z: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = pi + (i / n) * pi * 0.5; return [x + cos(a) * r, z + sin(a) * r]; });
function bank() {
  shining();
  const stone = new Work(), trim = stone, glass = new Work(), glow = new Work(true), on = frames(stone, glass, glow);
  const S = -3.7, N = 20.4, F = -4.5, E = 27.5, r = 3.8, cx = S + r, cz = F + r, clay = 0xe7e3d9, shade = 0xd2cdc1, joint = 0xb7b2a6, bronze = 0x3f3529, deep = 0.32, foot = 1.35, cap = 9.7;
  const round = corner(r, cx, cz, 14), way: P2[] = [[S, E], ...round, [N, F]];
  /** A leaf that leans out and rolls over at its tip. */
  const leaf = (x: number, z: number, y: number, w: number, h: number, out: number, col = clay) => {
    const line = [[0, 0, 0.42], [0.2, 0.5, 0.55], [0.75, 0.93, 0.42], [1.1, 0.96, 0.24], [1.15, 0.8, 0.1]], at = ([o, v, u]: number[], s: number): P3 => [x + s * u * w, y + v * h, z - o * out - (s ? 0 : 0.035)];
    for (let i = 1; i < line.length; i++) for (const s of [-1, 1]) stone.face(i > 2 ? shade : col, at(line[i - 1], s), at(line[i], s), at(line[i], 0), at(line[i - 1], 0));
  };
  /** A rolled end, seen from the front. */
  const coil = (x: number, y: number, z0: number, z1: number, q: number) => {
    const p = (i: number, k: number, z: number): P3 => [x + cos((i / 12) * pi * 2) * q * k, y + sin((i / 12) * pi * 2) * q * k, z];
    for (let i = 0; i < 12; i++) { stone.face(clay, p(i, 1, z1), p(i, 1, z0), p(i + 1, 1, z0), p(i + 1, 1, z1)); stone.face(clay, p(i, 1, z0), p(i, 0.7, z0 + 0.012), p(i + 1, 0.7, z0 + 0.012), p(i + 1, 1, z0)); stone.face(shade, p(i, 0.7, z0 + 0.012), p(i, 0.38, z0 + 0.05), p(i + 1, 0.38, z0 + 0.05), p(i + 1, 0.7, z0 + 0.012)); stone.face(clay, p(i, 0.38, z0 + 0.05), p(i, 0, z0 - 0.01), p(i + 1, 0.38, z0 + 0.05)); }
  };
  // A capital: a bell with two rows of leaves, a rolled end on either side, a plate on top. Then a pilaster with grooves and a base.
  const capital = (x: number, z: number, w: number, y: number) => {
    stone.slab(clay, x - w * 0.5, x + w * 0.5, y, y + 0.08, z - 0.06, 0); stone.mass(shade, rect(w * 0.88, 0.36, x, z + 0.14), y + 0.08, y + 0.82, rect(w, 0.46, x, z + 0.12), clay);
    for (const [n, a, h, o, in_] of [[4, 0.36, 0.4, 0.13, 0.01], [5, 0.08, 0.42, 0.16, 0]]) for (const k of row(n, w * 1.02)) leaf(x + k, z - 0.03 + in_, y + a, (w / n) * 0.98, h, o);
    for (const s of [-1, 1]) coil(x + s * w * 0.43, y + 0.68, z - 0.27, z + 0.1, 0.15); leaf(x, z - 0.1, y + 0.6, 0.2, 0.26, 0.1);
    stone.slab(clay, x - w * 0.58, x + w * 0.58, y + 0.83, y + 0.95, z - 0.23, 0);
  };
  const pilaster = (x: number, w = 1.1) => {
    const line: P2[] = [[-w / 2, 0]]; for (let i = 0; i < 5; i++) { const a = -w / 2 + 0.1 + (i * (w - 0.2)) / 5, b = a + (w - 0.2) / 5; line.push([a, -0.26], [a + 0.035, -0.26], [(a + b) / 2, -0.19], [b - 0.035, -0.26]); } line.push([w / 2 - 0.1, -0.26], [w / 2, -0.26], [w / 2, 0]); line[1] = [-w / 2, -0.26];
    stone.sweep(clay, line, [[0, foot + 0.35], [0, cap - 0.95]]);
    stone.slab(clay, x0(x, -w), x0(x, w), foot, foot + 0.2, -0.38, 0); stone.slab(clay, x - w * 0.54, x + w * 0.54, foot + 0.2, foot + 0.36, -0.33, 0); capital(x, -0.24, w, cap - 0.95);
  };
  const x0 = (x: number, w: number) => x + w * 0.58;
  // One street side: n bays between pilasters.
  const side = (all: number, n: number, sill: (i: number) => number, door = -1) => {
    const len = all - 1.2, b = len / n, at = (i: number) => (i + 0.5) * b - len / 2, holes = Array.from({ length: n }, (_, i): Hole[] => [[at(i) - b / 2 + 0.62, at(i) + b / 2 - 0.62, i === door ? 0.27 : sill(i), 4.85], [at(i) - b / 2 + 0.62, at(i) + b / 2 - 0.62, 6.25, 8.95]]).flat();
    stone.wall(clay, -all / 2, all / 2, -3, cap, holes, deep, shade); courses(stone, joint, -all / 2, all / 2, foot + 0.42, cap - 0.2, 0.42, holes, 0.018, 0.06); const gap = holes[door * 2] ?? [0, 0]; for (const [u, v] of [[-all / 2, gap[0]], [gap[1], all / 2]]) { stone.slab(clay, u, v, foot - 0.16, foot, -0.12, 0); stone.slab(shade, u, v, -3, 0.25, -0.08, 0); }
    holes.forEach((h, k) => {
      sash(trim, glass, bronze, h, deep, k % 2 ? 1 : 2, k % 2 ? [0.33, 0.68] : [0.68]); const x = (h[0] + h[1]) / 2, w = (h[1] - h[0]) / 2;
      if (k % 2) {
        stone.slab(clay, h[0] - 0.05, h[1] + 0.05, 6.1, 6.25, -0.14, 0); stone.slab(shade, x - w, x + w, 5.12, 5.18, -0.06, 0); stone.slab(shade, x - w, x + w, 5.95, 6.01, -0.06, 0);
        for (let i = 0; i < 16; i++) { const a = (i / 16) * pi * 2, c = ((i + 1) / 16) * pi * 2, p = (t: number, q: number, z: number): P3 => [x + cos(t) * q, 5.56 + sin(t) * q, z]; stone.face(shade, p(a, 0.31, 0), p(c, 0.31, 0), p(c, 0.25, -0.09), p(a, 0.25, -0.09)); stone.face(shade, p(a, 0.17, -0.02), p(c, 0.17, -0.02), p(c, 0.25, -0.09), p(a, 0.25, -0.09)); }
        for (const s of [-1, 1]) stone.slab(shade, x + s * w * 0.66 - 0.2, x + s * w * 0.66 + 0.2, 5.4, 5.72, -0.04, 0);
      } else if (k / 2 !== door) stone.slab(clay, h[0] - 0.05, h[1] + 0.05, h[2] - 0.14, h[2], -0.16, 0);
    });
    for (let i = 0; i <= n; i++) stone.at(...spot(i * b - len / 2)), pilaster(0);
    on(...spot(0));
  };
  let spot: (x: number) => [number, number, number];
  const west = N - cx, south = E - cz;
  spot = (x) => [N - west / 2 + x, F, 0]; on(...spot(0)); side(west, 6, () => 1.8, 2);
  // The bronze canopy of the bank hall.
  const dx = 2.5 * ((west - 1.2) / 6) - (west - 1.2) / 2; trim.slab(bronze, dx - 1.75, dx + 1.75, 3.55, 4.05, -2, 0); trim.slab(0x6a5636, dx - 1.8, dx + 1.8, 3.98, 4.1, -2.06, 0); glow.sign('bank', dx - 0.75, dx + 0.75, 3.62, 3.94, -2.02);
  for (const s of [-1, 1]) trim.tube(bronze, [dx + s * 1.6, 4.05, -1.9], [dx + s * 1.6, 5.9, -0.1], 0.03); for (const x of row(5, 2.8)) glow.slab(LIT.warm, dx + x - 0.07, dx + x + 0.07, 3.5, 3.55, -1.2, -1.05);
  spot = (x) => [S, E - south / 2 - x, 1.5 * pi]; on(...spot(0)); side(south, 9, (i) => (i < 3 ? 2.75 : i < 5 ? 2.2 : 1.8));

  // Around the corner: a curved wall, two round columns, the door with its clock. The mouldings stop at the door.
  const mid = 1.25 * pi, bow = (a: number, b: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const e = a + ((b - a) * i) / n; return [cx + cos(e) * r, cz + sin(e) * r]; });
  on(); stone.sweep(clay, round, [[0, 3.05], [0, cap]]); for (let y = foot + 0.42; y < cap - 0.2; y += 0.42) for (const p of y < 4.9 ? [bow(pi, mid - 0.31, 7), bow(mid + 0.31, 1.5 * pi, 7)] : y > 6 && y < 9.1 ? [bow(pi, mid - 0.29, 7), bow(mid + 0.29, 1.5 * pi, 7)] : [round]) stone.sweep(joint, p, [[0.006, y], [0.006, y + 0.018]]);
  for (const p of [bow(pi, mid - 0.29, 7), bow(mid + 0.29, 1.5 * pi, 7)]) { stone.sweep(clay, p, [[0, -3], [0, 3.05]]); stone.sweep(clay, p, [[0, foot - 0.16], [0.12, foot - 0.16], [0.12, foot], [0, foot]]); stone.sweep(shade, p, [[0.08, -3], [0.08, 0.25], [0, 0.25]]); }
  for (const a of [pi + 0.24, 1.5 * pi - 0.24]) {
    on(); const x = cx + cos(a) * (r + 0.12), z = cz + sin(a) * (r + 0.12), y = cap - 0.95; stone.post(clay, x, z, foot + 0.35, y, 0.52, 0.45, 40, 0.94); stone.post(clay, x, z, foot, foot + 0.2, 0.68, 0.68, 20); stone.post(clay, x, z, foot + 0.2, foot + 0.36, 0.6, 0.56, 20); stone.post(clay, x, z, -2, foot, 0.7, 0.7, 20);
    stone.post(clay, x, z, y, y + 0.08, 0.5, 0.5, 20); stone.post(shade, x, z, y + 0.08, y + 0.82, 0.4, 0.5, 16);
    for (const [n, h, v, o, turn] of [[5, 0.4, 0.36, 0.12, 0.5], [5, 0.42, 0.08, 0.15, 0]]) for (let k = 0; k < n; k++) { const e = a + (k + turn - n / 2 + 0.25) * 0.5; on(x + cos(e) * 0.44, z + sin(e) * 0.44, e - 1.5 * pi); leaf(0, 0, y + v, 0.26, h, o); }
    on(x, z, a - 1.5 * pi); for (const s of [-1, 1]) coil(s * 0.44, y + 0.68, -0.6, -0.2, 0.16); leaf(0, -0.5, y + 0.6, 0.2, 0.26, 0.1); stone.slab(clay, -0.6, 0.6, y + 0.83, y + 0.95, -0.58, 0.2);
  }
  on(); stone.sweep(clay, bow(mid - 0.33, mid + 0.33, 10), [[0, 6.06], [0.28, 6.1], [0.33, 6.16], [0.33, 6.28], [0, 6.32]]);
  on(cx - r * Math.SQRT1_2, cz - r * Math.SQRT1_2, -0.25 * pi);
  const up: Hole = [-0.95, 0.95, 6.35, 8.9]; stone.slab(clay, -1.15, 1.15, 6.1, 9.05, -0.08, 0.3); sash(trim, glass, bronze, up, -0.09, 3, [0.7]);
  // The door lies back between its posts, over one step.
  stone.slab(clay, -1.15, -0.78, -1.5, 3.05, -0.2, 0.5); stone.slab(clay, 0.78, 1.15, -1.5, 3.05, -0.2, 0.5); stone.slab(shade, -0.78, 0.78, -1, 0.06, -0.2, 0.5); trim.slab(bronze, -0.78, 0.78, 0.06, 3.05, 0.3, 0.5); for (const s of [-1, 1]) { glass.flat(0x66736f, s * 0.35 - 0.27, s * 0.35 + 0.27, 0.45, 2.25, 0.29); trim.slab(brass, s * 0.1 - 0.02, s * 0.1 + 0.02, 1, 1.5, 0.2, 0.3); } glow.flat(LIT.warm, -0.64, 0.64, 2.38, 2.9, 0.29);
  for (const [w, y, h, o] of [[1.35, 3.05, 0.16, 0.36], [1.5, 3.21, 0.14, 0.52], [1.3, 3.35, 0.3, 0.42], [1.5, 3.65, 0.12, 0.6]]) stone.slab(clay, -w, w, y, y + h, -o, 0.3);
  stone.plate(clay, [[-1.25, 3.77], [1.25, 3.77], [1.2, 4.05], [0.95, 4.2], [0.78, 4.45], [0.72, 4.8], [0.45, 5.1], [0, 5.22], [-0.45, 5.1], [-0.72, 4.8], [-0.78, 4.45], [-0.95, 4.2], [-1.2, 4.05]], -0.3, 0.3);
  for (const s of [-1, 1]) { coil(s * 1.02, 4.02, -0.4, 0, 0.22); trim.tube(bronze, [s * 1.35, 3, -0.1], [s * 1.5, 3.1, -0.55], 0.035); trim.post(bronze, s * 1.5, -0.55, 3.05, 3.2, 0.06, 0.1, 6); glow.ball(LIT.white, s * 1.5, 3.37, -0.55, 0.19); }
  for (let i = 0; i < 28; i++) { const a = (i / 28) * pi * 2, b = ((i + 1) / 28) * pi * 2, p = (t: number, q: number, z: number): P3 => [cos(t) * q, 4.55 + sin(t) * q, z]; stone.face(shade, p(a, 0.5, -0.3), p(b, 0.5, -0.3), p(b, 0.42, -0.4), p(a, 0.42, -0.4)); }
  glow.dial('clock', 0, 4.55, -0.36, 0.43, 28);

  // The beam all around: bands, a plain frieze with panels, teeth, brackets and the cornice.
  on(); stone.sweep(clay, way, [[0.02, cap - 0.02], [0.3, cap - 0.02], [0.3, cap + 0.26], [0.35, cap + 0.28], [0.35, cap + 0.55], [0.46, cap + 0.62], [0.3, cap + 0.7], [0.3, cap + 1.32], [0.42, cap + 1.38], [0.42, cap + 1.62], [0.62, cap + 1.7], [0.62, cap + 1.84], [1.02, cap + 1.86], [1.02, cap + 2.02], [1.16, cap + 2.2], [0.2, cap + 2.32], [0.2, cap + 2.62], [-0.3, cap + 2.62], [-0.3, cap + 1.9]]);
  const teeth = (step: number, y0: number, y1: number, out: number, w: number) => { for (let i = 1; i < way.length; i++) { const [a, b] = [way[i - 1], way[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / step)); stone.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0])); for (const x of row(n, l)) stone.slab(clay, x - w / 2, x + w / 2, y0, y1, -out, -0.2); } };
  teeth(0.27, cap + 1.42, cap + 1.6, 0.52, 0.14); teeth(0.62, cap + 1.68, cap + 1.86, 0.96, 0.22);
  on(N - west / 2, F); for (const x of row(6, west - 1.2)) stone.slab(shade, x - 1.1, x + 1.1, cap + 0.82, cap + 1.2, -0.33, -0.3); on(S, E - south / 2, 1.5 * pi); for (const x of row(9, south - 1.2)) stone.slab(shade, x - 1.05, x + 1.05, cap + 0.82, cap + 1.2, -0.33, -0.3);
  on(); stone.flat(0xbdb8ac, N, S + 0.1, -3, cap + 2.4, E); stone.cheek(0xbdb8ac, N, -3, cap + 2.4, F, E); stone.mass(0x5b5b58, [[S + 0.2, E - 0.06], ...corner(r - 0.2, cx, cz, 6), [N - 0.06, F + 0.2], [N - 0.06, E - 0.06]], cap + 1.9, cap + 1.95);
  trim.slab(0xa3a7a6, 9, 12, cap + 1.9, cap + 3.4, 10, 13.5, true); trim.slab(0x8d9190, 3, 4.6, cap + 1.9, cap + 3.1, 18, 19.6, true);
  return group(stone.mesh('stone'), glass.mesh('glass'), glow.mesh('glow'));
}

// ---- University Heights, 1902: the big cream school with its curved gables. ----

/** The market on the lawn, between the garden and the car park: x, z and which way it sells, in half turns. */
const STALLS = [[-5.4, -22.2, 0.5], [5.4, -22.2, 1.5], [-5.4, -27.6, 0.5], [5.4, -27.6, 1.5], [-9.7, -27.9, 0], [9.7, -27.9, 0]];
function heights() {
  shining();
  const wood = new Work(), trim = wood, tile = new Work(), glass = new Work(), glow = new Work(true), on = frames(wood, tile, glass, glow);
  const cream = 0xd9d2bf, light = 0xf0ede2, base = 0xccc3b0, roof = 0x1a1c1f, teal = 0x1f5650, deep = 0.22, belt = 2, eave = 13.2;
  // Walls are laid in thin courses: a fine shadow line every few boards. gate: where the white belt stops for a way in.
  const face = (len: number, holes: Hole[], gate?: P2, fine = 3) => {
    const y1 = eave;
    const cellar = holes.filter((h) => h[3] <= belt), rest = holes.filter((h) => h[3] > belt);
    wood.wall(base, -len / 2, len / 2, -2, belt, cellar, deep); wood.wall(cream, -len / 2, len / 2, belt, y1, rest, deep, light); for (const [a, b] of gate ? [[-len / 2, gate[0]], [gate[1], len / 2]] : [[-len / 2, len / 2]]) trim.sweep(light, [[a, 0], [b, 0]], [[0, belt - 0.06], [0.14, belt - 0.02], [0.14, belt + 0.12], [0.05, belt + 0.2], [0, belt + 0.24]]);
    courses(wood, 0xc1b9a6, -len / 2, len / 2, belt + 0.5, y1 - 0.2, 0.32, rest);
    for (const h of holes) {
      const w = h[1] - h[0], low = h[3] <= belt; sash(trim, glass, light, h, deep, w > 4.2 ? 4 : w > 2.6 ? 3 : w > 1.6 ? 2 : 1, low ? [0.5] : [0.62], low || w > 4.2 ? 0 : fine);
      if (!low) { trim.slab(light, h[0] - 0.28, h[1] + 0.28, h[2] - 0.26, h[2] - 0.08, -0.22, 0); for (const x of [h[0] - 0.09, h[1]]) trim.slab(light, x, x + 0.09, h[2] - 0.08, h[3], -0.04, 0); trim.slab(light, h[0] - 0.12, h[1] + 0.12, h[3], h[3] + 0.12, -0.05, 0); }
    }
  };
  const group4 = (x: number): Hole[] => [[x - 2.85, x + 2.85, 3.75, 6.75], [x - 2.85, x + 2.85, 8.75, 11.75], [x - 2.4, x - 0.15, 0.25, 1.75], [x + 0.15, x + 2.4, 0.25, 1.75]];
  // The wall runs up into every gable without a break: the deep white eave, and the foot of the roof on it, lie only between them. ca, cb: how far they run on round a corner.
  const low = eave + 0.5, rise = 0.31, high = low + 1.2 * rise;
  const eaves = (a: number, b: number, ca = 0, cb = 0) => {
    cornice(a - ca, b + cb); tile.slope(roof, [a - ca * 1.09, low, -1.2], [b + cb * 1.09, low, -1.2], [b, high, 0.02], [a, high, 0.02]);
    for (const [x, c] of [[a, ca], [b, cb]]) if (!c) wood.face(light, [x, low, -1.2], [x, high, 0.02], [x, low, 0.02]);
  };
  const cornice = (a: number, b: number, y = eave) => { trim.slab(light, a, b, y, y + 0.16, -1.15, 0.2); trim.slab(light, a - 0.06, b + 0.06, y + 0.16, y + 0.5, -1.28, 0.2); trim.slab(light, a, b, y - 0.3, y, -0.12, 0); };
  /** A gable with a round head on two steps, a small window and white copings. The roof runs back from it. */
  const gable = (x: number, w: number, y: number, h: number, back: number, main = false) => {
    const a = w / 2, b = a - 0.95, ring: P2[] = [[-a, y - 0.4], [a, y - 0.4], [a, y + h * 0.42], [b, y + h * 0.42], [b, y + h * 0.66]], dome: P2[] = [];
    for (let i = 0; i <= 10; i++) { const t = -1 + i / 5; dome.push([-t * b, y + h * 0.66 + h * 0.34 * (1 - Math.abs(t) ** 2.2)]); }
    ring.push(...dome, [-b, y + h * 0.66], [-b, y + h * 0.42], [-a, y + h * 0.42]);
    wood.plate(cream, ring.map(([u, v]): P2 => [x + u, v]), -0.06, 0.6);
    const cope = (p: P2[]) => { for (let i = 1; i < p.length; i++) { const [s, t] = [p[i - 1], p[i]]; trim.plate(light, [[x + s[0], s[1] - 0.05], [x + t[0], t[1] - 0.05], [x + t[0], t[1] + 0.17], [x + s[0], s[1] + 0.17]], -0.42, 0.7); } };
    cope([[b + 0.28, dome[0][1]], ...dome.slice(1, -1), [-b - 0.28, dome[0][1]]]); for (const s of [-1, 1]) { cope([[s * (a + 0.12), y + h * 0.42], [s * (b - 0.1), y + h * 0.42]]); cope([[s * (a + 0.45), y + 0.1], [s * (a - 0.6), y + 0.1]]); }
    // The half round window, or the pair of tall ones over the main door.
    for (const [cx, r, foot] of main ? [[-0.66, 0.5, 1], [0.66, 0.5, 1]] : [[0, 0.72, 0.2]]) {
      const base_ = y + h * (main ? 0.12 : 0.3), top = base_ + foot, arc = (q: number): P2[] => [[x + cx - q, base_], [x + cx + q, base_], ...Array.from({ length: 9 }, (_, i): P2 => [x + cx + cos((i / 8) * pi) * q, top + sin((i / 8) * pi) * q])];
      trim.plate(light, arc(r + 0.13), -0.1, 0); glass.plate(0x5b6b70, arc(r), -0.11, -0.1); for (const k of [-0.5, 0, 0.5]) trim.flat(light, x + cx + k * r * 1.1 - 0.02, x + cx + k * r * 1.1 + 0.02, base_, top + r * 0.85, -0.12); trim.flat(light, x + cx - r, x + cx + r, top - 0.03, top + 0.02, -0.12);
    }
    const p = (u: number, v: number, z: number): P3 => [x + u, v, z]; for (const s of [-1, 1]) tile.slope(roof, p(0, y + h * 0.9, 0.5), p(s * (a + 0.2), y + 0.3, 0.5), p(s * (a + 0.2), y + 0.3, back), p(0, y + h * 0.9, back));
  };
  const hip = (r: Hole, y: number, top: number, d: number, long: 'x' | 'z') => {
    const [a, b, c, e] = r, mx = (a + b) / 2, mz = (c + e) / 2, P: P3[] = [[a, y, c], [b, y, c], [b, y, e], [a, y, e]], [s, t]: P3[] = long === 'z' ? [[mx, top, c + d], [mx, top, e - d]] : [[a + d, top, mz], [b - d, top, mz]];
    if (long === 'z') { tile.slope(roof, P[0], P[1], s); tile.slope(roof, P[1], P[2], t, s); tile.slope(roof, P[2], P[3], t); tile.slope(roof, P[3], P[0], s, t); } else { tile.slope(roof, P[0], P[1], t, s); tile.slope(roof, P[1], P[2], t); tile.slope(roof, P[2], P[3], s, t); tile.slope(roof, P[3], P[0], s); }
  };
  const vent = (x: number, z: number, y: number) => { wood.slab(cream, x - 1.35, x + 1.35, y - 0.9, y + 0.85, z - 1.35, z + 1.35, true); for (const k of [-1, 1]) for (const u of row(6, 2.4)) trim.slab(0x5c564d, x + u - 0.13, x + u + 0.13, y + 0.1, y + 0.68, z + k * 1.36 - 0.02, z + k * 1.36 + 0.02, true); trim.slab(light, x - 1.85, x + 1.85, y + 0.85, y + 1, z - 1.85, z + 1.85, true); tile.mass(roof, rect(3.9, 3.9, x, z), y + 1, y + 1.55, rect(1, 1, x, z)); };

  // Two wings, 19 by 33 metres, the same on both ends.
  for (const s of [-1, 1]) {
    const X = s * 23.65, a = X - 9.5, b = X + 9.5, c = -16.8, d = 16.4;
    for (const [z, turn] of [[c, 0], [d, pi]]) { on(X, z, turn); face(19, [...group4(-4.7), ...group4(4.7)]); for (const x of [-4.7, 4.7]) gable(x, 6.2, eave, 3.1, 8); eaves(-9.5, -7.78, 1.1); eaves(-1.62, 1.62); eaves(7.78, 9.5, 0, 1.1); for (const x of [-9.3, 0]) trim.post(light, x, -0.1, belt, eave, 0.06, 0.06, 5); }
    // The end of the wing: a gable on either side, and the entrance bay in the middle.
    const S = s > 0 ? 0.5 * pi : 1.5 * pi, len = d - c; on(s > 0 ? b : a, (c + d) / 2, S);
    face(len, [...group4(-11.3), ...group4(11.3)]); for (const x of [-11.3, 11.3]) gable(x, 6.2, eave, 3.1, 8); eaves(-16.6, -14.38, 1.1); eaves(-8.22, -6.25); eaves(6.25, 8.22); eaves(14.38, 16.6, 0, 1.1);
    on((s > 0 ? b : a) + s * 1.65, (c + d) / 2, S);
    const one: Hole[] = [[-1.7, 1.7, 5.9, 7.6], [-4.8, -3.8, 4.6, 6.7], [3.8, 4.8, 4.6, 6.7], [-1.7, 1.7, 9.2, 11.3], [-4.8, -3.8, 9.2, 11.3], [3.8, 4.8, 9.2, 11.3], [-1.75, 1.75, 0.45, 3.6]];
    face(12.5, one.slice(0, 6), [-3.2, 3.2], -1); wood.cheek(cream, -6.25, -2, eave + 0.3, 1.7, 0); wood.cheek(cream, 6.25, -2, eave + 0.3, 0, 1.7); cornice(-7.2, 7.2, eave + 0.25);
    { const y = eave + 0.75, a: P3 = [-7.2, y, -1.2], b: P3 = [7.2, y, -1.2], c: P3 = [5, y + 1.36, 5.6], d: P3 = [-5, y + 1.36, 5.6]; tile.slope(roof, a, b, c, d); tile.slope(roof, b, [7.2, high - 0.05, 1.7], c); tile.slope(roof, [-7.2, high - 0.05, 1.7], a, d); for (const s of [-1, 1]) trim.slab(light, s > 0 ? 6.2 : -7.26, s > 0 ? 7.26 : -6.2, y - 0.5, y, 0.1, 1.66, true); }
    // The porch: a wide arch between leaning piers, under a curved hood. The white belt runs on around the piers, and a band follows the arch.
    for (const u of [-1, 1]) trim.slab(light, u > 0 ? 1.82 : -3.32, u > 0 ? 3.32 : -1.82, belt - 0.04, belt + 0.2, -1.36, 0.05);
    for (let i = 0; i < 12; i++) { const p = (k: number, q: number): P2 => [cos((k / 12) * pi) * q, belt + 0.2 + (sin((k / 12) * pi) * (q - 0.02) * 1.65) / 1.9]; trim.plate(light, [p(i, 1.9), p(i, 2.12), p(i + 1, 2.12), p(i + 1, 1.9)], -1.33, -1.24); }
    const arch: P2[] = [[-3.3, -1], [-3.05, 4.5], [3.05, 4.5], [3.3, -1], [1.9, -1], ...Array.from({ length: 13 }, (_, i): P2 => [cos((i / 12) * pi) * 1.9, belt + 0.2 + sin((i / 12) * pi) * 1.65]), [-1.9, -1]];
    wood.plate(base, arch, -1.25, 0.1); trim.flat(0xbdb5a3, -1.9, 1.9, 0, 3.85, -0.03); for (let y = 2.75; y < 4.35; y += 0.32) { const e = 2.16 * Math.sqrt(Math.max(0, 1 - ((y - 2.2) / 1.92) ** 2)); for (const u of [-1, 1]) wood.flat(0xaaa28f, u > 0 ? e : -3.05, u > 0 ? 3.05 : -e, y, y + 0.03, -1.258); } for (const u of [-0.95, 0.95]) { trim.slab(teal, u - 0.82, u + 0.82, 0.45, 2.7, -0.12, 0); for (const v of [-0.41, 0.41]) { glow.flat(LIT.warm, u + v - 0.28, u + v + 0.28, 1.5, 2.55, -0.13); trim.flat(0x17433e, u + v - 0.28, u + v + 0.28, 0.6, 1.35, -0.13); } }
    for (const [u, h] of [[-1.05, 0.4], [-0.35, 0.62], [0.35, 0.62], [1.05, 0.4]]) glow.flat(LIT.warm, u - 0.31, u + 0.31, 2.86, 2.86 + h, -0.04); for (let i = 0; i < 3; i++) trim.slab(0x8b8780, -1.9 - i * 0.12, 1.9 + i * 0.12, -1, 0.42 - i * 0.14, -1.3 - i * 0.32, 0);
    for (let i = 0; i < 8; i++) { const t = (k: number): P2 => { const u = -1 + (2 * k) / 8; return [u * 3.35, 4.75 + 0.95 * (1 - u * u)]; }, p = t(i), q = t(i + 1); trim.plate(light, [p, q, [q[0], q[1] + 0.26], [p[0], p[1] + 0.26]], -1.55, 0); wood.face(cream, [p[0], 4.4, -1.2], [q[0], 4.4, -1.2], [q[0], q[1], -1.2], [p[0], p[1], -1.2]); }
    for (const u of [-3.1, 3.1]) trim.slab(light, u - 0.5, u + 0.5, 4.42, 4.72, -1.65, 0);
    on(); hip([a, b, c, d], high, 17, 9.5, 'z'); vent(X, 0, 17);
    // The sides towards the yard.
    const side = s > 0 ? 1.5 * pi : 0.5 * pi; on(s > 0 ? a : b, (c - 11.7) / 2, side); wood.flat(cream, -2.6, 2.6, -2, eave, 0); if (s > 0) eaves(-2.6, 2.55, 0, 1.1); else eaves(-2.55, 2.6, 1.1);
    on(s > 0 ? a : b, (9 + d) / 2, side); wood.flat(cream, -3.8, 3.8, -2, eave, 0); if (s > 0) eaves(-3.7, 3.8, 1.1); else eaves(-3.8, 3.7, 0, 1.1);
  }

  // Between the wings, set back, and the main door in the middle. On one side of it are wide classrooms, on the other a stair.
  const w3 = (x: number, n: number): Hole[] => [[x - n, x + n, 3.75, 6.75], [x - n, x + n, 8.75, 11.75], [x - n, x + n, 0.25, 1.75]];
  on(0, -11.7); face(28.3, [...w3(-9.7, 2.35), ...w3(12.1, 1.05)]); cornice(-14.1, -5.6); cornice(5.6, 14.1);
  // At the back a court lies between two short arms.
  for (const [x, n] of [[-11.3, 5.6], [11.55, 5.1]]) { on(-x, 9, pi); face(n, w3(0, 1.05)); cornice(-n / 2 - (x > 0 ? 0 : 1.1), n / 2 + (x > 0 ? 1.1 : 0)); }
  on(-0.25, 3.5, pi); face(17.5, [...w3(-5.9, 1.6), ...w3(5.9, 1.6), ...w3(0, 2.4)]); cornice(-8.75, 8.75);
  for (const [x, turn] of [[-9, 0.5 * pi], [8.5, 1.5 * pi]]) { on(x, 6.25, turn); wood.flat(cream, -2.75, 2.75, -2, eave, 0); cornice(-2.75, 2.75); }
  on(); hip([-20, 20, -12.9, 4.7], low - 0.02, 16.45, 6, 'x'); hip([-20, -7.8, -5, 10.2], low - 0.02, 15.55, 6.1, 'z'); hip([7.3, 20, -5, 10.2], low - 0.02, 15.6, 6.3, 'z'); tile.slab(0x8a4736, 6.6, 7.8, 14.5, 18.6, -5, -3.9, true); tile.slab(0x8a4736, -7.8, -6.6, 14.5, 18.2, -3.5, -2.4, true);
  on(0, -13.1); const three: Hole[] = [[-1.2, 1.2, 9, 11.4], [-4.1, -3, 9, 11.4], [3, 4.1, 9, 11.4]]; for (const s of [-1, 1]) wood.flat(cream, s > 0 ? 2.5 : -5.6, s > 0 ? 5.6 : -2.5, -2, 6, 0);
  wood.wall(cream, -5.6, 5.6, 6, eave, three, deep, light); for (const h of three) { sash(trim, glass, light, h, deep, h[0] === -1.2 ? 2 : 1, [0.62], -1); trim.slab(light, h[0] - 0.15, h[1] + 0.15, h[2] - 0.2, h[2], -0.16, 0); } wood.cheek(cream, -5.6, 0, eave, 1.4, 0); wood.cheek(cream, 5.6, 0, eave, 0, 1.4); courses(wood, 0xc1b9a6, -5.6, 5.6, 8.3, eave - 0.3, 0.32, three);
  gable(0, 9.6, eave - 0.2, 4.1, 11, true); cornice(-6.7, -4.7); cornice(4.7, 6.7);
  // The portal: leaning walls, the name in stone, the banner over the opening.
  const P = -3.7, w = 2.5; for (const s of [-1, 1]) {
    const x = (k: number, y: number) => s * (k - (y - 1.6) * 0.11), y = 7.5;
    const q: P3[] = [[s * w, 1.6, P], [x(4.95, 1.6), 1.6, P], [x(4.95, y), y, P], [s * w, y, P]], e: P3[] = [q[1], [q[1][0], 1.6, 0], [q[2][0], y, 0], q[2]]; for (const [a, b, c, d] of s > 0 ? [[q[3], q[2], q[1], q[0]], [e[3], e[2], e[1], e[0]]] : [q, e]) wood.face(cream, a, b, c, d);
    wood.slab(base, Math.min(s * (w - 0.02), s * 5.15), Math.max(s * (w - 0.02), s * 5.15), -1.8, 1.45, P - 0.22, 0); trim.slab(light, Math.min(s * (w - 0.06), s * 5.22), Math.max(s * (w - 0.06), s * 5.22), 1.42, 1.64, P - 0.3, 0);
    trim.slab(light, s > 0 ? w - 0.1 : -w - 0.45, s > 0 ? w + 0.45 : 0.1 - w, 1.6, 5, P - 0.16, P); if (s > 0) wood.cheek(base, w, 0, 6, 0, P); else wood.cheek(base, -w, 0, 6, P, 0);
  }
  wood.flat(cream, -w, w, 4.9, 7.5, P); wood.level(light, w, -w, P, 0, 4.9); wood.plate(cream, [[-4.3, 7.4], [4.3, 7.4], [4.3, 7.7], [2.6, 7.72], [1.5, 8.05], [0, 8.18], [-1.5, 8.05], [-2.6, 7.72], [-4.3, 7.7]], P, 0);
  for (const [p, q] of [[[-4.5, 7.7], [-2.6, 7.74]], [[-2.6, 7.74], [-1.5, 8.06]], [[-1.5, 8.06], [0, 8.2]], [[0, 8.2], [1.5, 8.06]], [[1.5, 8.06], [2.6, 7.74]], [[2.6, 7.74], [4.5, 7.7]]] as [P2, P2][]) trim.plate(light, [p, q, [q[0], q[1] + 0.17], [p[0], p[1] + 0.17]], P - 0.22, 0.1);
  trim.slab(light, -2.4, 2.4, 6.35, 6.42, P - 0.06, P); trim.slab(light, -2.4, 2.4, 7.2, 7.27, P - 0.06, P); glow.sign('school', -2.2, 2.2, 6.42, 7.2, P - 0.03);
  trim.slab(0x0d5a4b, -3.35, 3.35, 4.88, 6.02, P - 0.3, P - 0.2, true); glow.sign('centre', -3.25, 3.25, 4.98, 5.94, P - 0.31);
  trim.flat(0x4a443c, -w, w, 0, 4.9, -0.12); for (const u of [-1.2, 1.2]) { trim.slab(teal, u - 1.05, u + 1.05, 0.62, 3, -0.24, -0.12); for (const v of [-0.52, 0.52]) glow.flat(LIT.warm, u + v - 0.36, u + v + 0.36, 1.75, 2.85, -0.25); } glow.flat(LIT.warm, -2.2, 2.2, 3.2, 3.9, -0.14);
  for (let i = 0; i < 4; i++) trim.slab(0x8b8780, -w + 0.02, w - 0.02, -1, 0.6 - i * 0.15, P + 1.6 - i * 0.34, 0); glow.slab(LIT.white, -0.2, 0.2, 4.6, 4.85, P + 2, P + 2.4);

  // Hedges by the walk, and the market that began on this lawn: white roofs, crates of fruit, a string of lamps.
  on(0, -17); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const x = s * (4.1 + i * 1.32), h = 0.85 + luck(i, s) * 0.12; trim.mass(0x3c5a34 + Math.round(luck(i, s + 5) * 3) * 0x030502, rect(1.36, 1.15, x, -1.4 - luck(i) * 0.08), -0.6, h, rect(1.34, 0.9, x, -1.4)); }
  const fruit = [0xb8322a, 0xe0962e, 0x5f8a3a, 0xd9c24a, 0x7a3f6b, 0xd7683a, 0x8fae4c];
  STALLS.forEach(([x, z, turn], n) => {
    const i = n % 3, s = x, g = 0.3; on(x, z, turn * pi); const cloth = i === 1 ? 0x4d7f86 : 0xe9e7e0;
    for (const u of [-1.45, 1.45]) for (const v of [-1.45, 1.45]) trim.post(0xb8bcbd, u, v, -0.4, g + 2.3, 0.03, 0.03, 4);
    trim.mass(cloth, rect(3.1, 3.1), g + 2.12, g + 2.42); trim.mass(cloth, rect(3.1, 3.1), g + 2.42, g + 3.25, rect(0.12, 0.12));
    trim.slab([0x4c6f57, 0xd9d3c3, 0x8e4238][i], -1.3, 1.3, -0.2, g + 0.78, -1.35, -0.5, true); for (let k = 0; k < 5; k++) { const u = -1.02 + k * 0.51; trim.slab(0x8a6a45, u - 0.23, u + 0.23, g + 0.78, g + 0.95, -1.3, -0.65, true); trim.mass(fruit[(k * 2 + i * 3 + (s > 0 ? 1 : 0)) % 7], rect(0.42, 0.6, u, -0.97), g + 0.95, g + 1.08, rect(0.26, 0.4, u, -0.97)); }
    trim.slab(0x8a6a45, -1.2, 1.2, -0.2, g + 0.55, 0.55, 1.1, true); glow.slab(LIT.warm, -0.09, 0.09, g + 2.02, g + 2.2, -0.1, 0.08);
  });
  on(); const first = glow.count; for (let i = 0; i < 6; i++) for (const s of [-1, 1]) glow.face(LIT.ink, [0, 20, -0.24], [0, 20, 0.26], [s * 0.5, 20, 0.1]);
  const o = group(wood.mesh('paint'), tile.mesh('slate'), glass.mesh('glass'), glow.mesh('glow')), crows = o.children[3] as THREE.Mesh; crows.frustumCulled = false;
  // Crows go round over the roofs and beat their wings now and then.
  o.userData.live = ((t) => {
    const p = crows.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 6; i++) {
      const a = t * (0.16 + 0.02 * i) + i * 1.7, r = 17 + 3 * i, x = cos(a) * r, z = sin(a) * r * 0.7, y = 21 + i * 0.8 + sin(t * 0.4 + i) * 1.2, beat = sin(t * 9 + i * 2) * 0.24 * Math.max(0, sin(t * 0.7 + i)) + 0.06, dx = -sin(a), dz = cos(a) * 0.7;
      for (const [k, f, w_, up] of [[0, 0.24, 0, 0], [1, -0.26, 0, 0], [2, 0, -0.5, 1], [3, 0.24, 0, 0], [4, -0.26, 0, 0], [5, 0, 0.5, 1]]) p.setXYZ(first + i * 6 + k, x + dx * f - dz * w_, y + up * beat, z + dz * f + dx * w_);
    }
    p.needsUpdate = true;
  }) satisfies Live;
  return o;
}

// ---- The station, 2021: dark stone over an open hall, a canopy with a mint edge, a metal box on the roof. ----

function bicycle(w: Work, x: number, z: number, turn: number, col: number) {
  const p = (u: number, y: number, v = 0): P3 => [x + u * cos(turn) - v * sin(turn), y + 0.1, z + u * sin(turn) + v * cos(turn)];
  for (const c of [-0.52, 0.52]) for (let i = 0; i < 12; i++) { const a = (i / 12) * pi * 2, b = ((i + 1) / 12) * pi * 2; w.tube(0x1a1b1c, p(c + cos(a) * 0.33, 0.35 + sin(a) * 0.33), p(c + cos(b) * 0.33, 0.35 + sin(b) * 0.33), 0.02, 3); }
  for (const [a, b, c, d] of [[-0.52, 0.35, -0.1, 0.33], [-0.1, 0.33, -0.2, 0.85], [-0.2, 0.8, 0.36, 0.8], [0.36, 0.78, -0.1, 0.33], [-0.52, 0.35, -0.2, 0.78], [0.33, 0.95, 0.52, 0.35]]) w.tube(col, p(a, b), p(c, d), 0.02, 4);
  w.tube(0x1a1b1c, p(0.36, 0.98, -0.26), p(0.36, 0.98, 0.26), 0.016, 3); w.tube(0x1a1b1c, p(-0.33, 0.88), p(-0.08, 0.9), 0.045, 4);
}
/** The hall is open to two streets, one of them climbing. The floor meets both pavements and is level inside; g is the bare ground. */
const HALL = { x0: -2.2, x1: 15.9, z0: -7.3, z1: 6.5, y: 0.5 };
const tread = (x: number, z: number, g: number) => { const t = x < HALL.x0 - 0.01 ? 0 : Math.max(0, Math.min(1, (z - HALL.z0) / 5, (HALL.x1 - x) / 2.2)); return Math.max(g + 0.05 + 0.16 * Math.min(1, (1 - t) * 1.8), (g + 0.21) * (1 - t) + HALL.y * t); };
/** Lays the paving of the station on the ground of the game. */
const pave: Landmark['fit'] = (o, land) => {
  const p = (o.children[1] as THREE.Mesh).geometry.attributes.position as THREE.BufferAttribute;
  for (let i = o.userData.paving[0]; i < o.userData.paving[1]; i++) { const x = p.getX(i), z = p.getZ(i), g = land(o.position.x - x, o.position.z - z); if (g !== null) p.setY(i, tread(x, z, g - o.position.y)); }
  p.needsUpdate = true;
};
function station() {
  shining();
  // The second mesh is all that stands under the canopy and in the hall. At night its lamps make it the brightest spot of the block.
  const stone = new Work(), hall = new Work(), glow = new Work(true), on = frames(stone, hall, glow);
  const E = -15.6, W = 15.9, F = -7.3, B = 15.9, H = 7.2, C = 4.55, Y = HALL.y, bronze = 0x9a8b70, steel = 0x2b2f31, tealWall = 0x2f8f8c, solid = -11.2, open = HALL.x0, metal = 0x868e90;
  /** Dark panels in courses, no two quite the same grey. */
  const panels = (w: Work, x0: number, x1: number, y0: number, y1: number, z: number) => {
    w.flat(0x33322f, x0, x1, y0, y1, z + 0.02); const h = (y1 - y0) / Math.round((y1 - y0) / 0.8);
    for (let j = 0; y0 + j * h < y1 - 0.1; j++) { let x = x0; for (let i = 0; x < x1 - 0.01; i++) { const n = Math.min(x1, x + (i ? 1.65 : j % 2 ? 0.85 : 1.65)), g = Math.round(luck(i + j * 17, z) * 5) * 0x050505; w.flat(0x666460 + g, x + 0.012, n - 0.012, y0 + j * h + 0.012, y0 + (j + 1) * h - 0.012, z); x = n; } }
  };
  // Paving first: big slabs from the kerb to the back wall, which pave() lays on the ground. The moving stairs leave a hole.
  const lines = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n), pit = [3.05, 10.6, 3.8];
  const slabs = (xs: number[], zs: number[]) => { for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) { const x = (xs[i] + xs[i - 1]) / 2, z = (zs[j] + zs[j - 1]) / 2; if (x > pit[0] && x < pit[1] && z > pit[2]) continue; hall.level(0xa9a59b + Math.round(luck(i + xs[0], j + zs[0]) * 4) * 0x040404, xs[i - 1], xs[i], zs[j - 1], zs[j], tread(x, z, 0)); } };
  on(); const inside = [open, ...lines(-0.9, 3.05, 3), ...lines(4.56, 10.6, 4), ...lines(11.9, W, 3)];
  slabs(inside, [...lines(F, 2.6, 8), 3.8, 5.15, 6.5]); slabs(inside, lines(-9.1, F, 2)); slabs(lines(solid, open, 6), lines(-9.1, F + 1.1, 3)); slabs([W, W + 1.15, W + 2.3], lines(-9.1, 3.2, 9));
  const paved = hall.count; for (let i = 0; i < paved; i++) hall.p[i * 3 + 1] = tread(hall.p[i * 3], hall.p[i * 3 + 2], 0);

  // The house itself.
  on(0, F); panels(stone, E, solid, -1.6, C, 0); panels(stone, E, W, C, H, 0); hall.cheek(0x555350, solid, -1, C, 0, 1.1);
  stone.slab(0xc3c7c8, E - 0.06, W + 0.06, H, H + 0.16, -0.08, 0.4, true);
  on(E, (F + B) / 2, 1.5 * pi); const len = B - F; panels(stone, len / 2 - 11.2, len / 2, -1.6, H, 0); stone.flat(0x9b988e, -len / 2, len / 2 - 11.2, -2, H, 0); for (const [x, y] of [[-1.5, 5.2], [-5, 5.2], [-9, 5.2], [-1.5, 1.2], [-5, 1.2]]) for (let k = 0; k < 7; k++) stone.slab(0x5b5f60, x - 0.95, x + 0.95, y + k * 0.17, y + k * 0.17 + 0.09, -0.05, 0); stone.slab(0xc3c7c8, -len / 2, len / 2, H, H + 0.16, -0.06, 0.4, true);
  on(W, (F + B) / 2, 0.5 * pi); panels(stone, -len / 2, len / 2, C, H, 0); panels(stone, -len / 2 + 10.5, len / 2, -1.6, C, 0); hall.flat(0x5f5e5a, -len / 2 + 13.8, -len / 2 + 10.5, -1, C, 0.12); stone.slab(0xc3c7c8, -len / 2, len / 2, H, H + 0.16, -0.06, 0.4, true); on(0, B, pi); stone.flat(0x8f8c83, -W, -E, -2, H, 0);
  on(); stone.level(0x5d6162, E, W, F, B, H - 0.05);
  // The box on the roof is clad in upright ribs.
  const ribs: P2[] = [], box: P2[] = [[-13.6, -3.2], [3.4, -3.2], [3.4, 12.5], [-13.6, 12.5], [-13.6, -3.2]];
  for (let i = 1; i < box.length; i++) { const [a, b] = [box[i - 1], box[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.42), nx = (b[1] - a[1]) / l, nz = (a[0] - b[0]) / l; for (let k = 0; k < n; k++) for (const [t, o] of [[0, 0], [0.84, 0], [0.86, 0.06], [0.98, 0.06]]) ribs.push([a[0] + ((b[0] - a[0]) * (k + t)) / n + nx * o, a[1] + ((b[1] - a[1]) * (k + t)) / n + nz * o]); }
  stone.sweep(0xb4babd, ribs, [[0, H - 0.1], [0, 10.4]]); stone.mass(0xc9cdce, box.slice(0, 4), 10.4, 10.55); stone.level(0x8d9193, -13.6, 3.4, -3.2, 12.5, 10.56);

  // Under the canopy: bronze sheets with a door, then the open hall with its light panels overhead.
  on(0, F + 1.1); hall.flat(bronze, solid, open, -1, C, 0); for (let x = solid; x < open + 0.1; x += 1.5) hall.slab(0x5f5748, x - 0.02, x + 0.02, 0, C, -0.03, 0); for (const y of [1.5, 3.02]) hall.slab(0x5f5748, solid, open, y - 0.012, y + 0.012, -0.02, 0);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) hall.flat([0x9d8f75, 0x96876c, 0xa3957b][(i * 2 + j) % 3], solid + i * 1.5 + 0.04, solid + i * 1.5 + 1.46, j * 1.52 + 0.03, j * 1.52 + 1.48, -0.01); hall.slab(0x6d6d69, -10, -8.95, 0, 2.3, -0.05, 0);
  on(); hall.level(0x6f6e69, W, open, F, 6.5, C - 0.02); const cx = lines(open, W, 14), cz = lines(F, 6.5, 11); for (let i = 1; i < 15; i++) for (let j = 1; j < 12; j++) hall.level(0xd9d7cf - Math.round(luck(i, j) * 2) * 0x050505, cx[i] - 0.025, cx[i - 1] + 0.025, cz[j - 1] + 0.025, cz[j] - 0.025, C - 0.035);
  for (const i of [2, 5, 8, 11]) for (let j = 1; j < 12; j += 2) glow.level(LIT.white, cx[i] - 0.52, cx[i] - 0.77, cz[j - 1] + 0.1, cz[j] - 0.1, C - 0.045);
  hall.slab(tealWall, open - 0.35, open, 0, C, F + 0.05, 6.5, true); on(0, 6.5); panels(hall, open, W, 0, C, 0);
  // The mint portal over the moving stairs. Behind it the ceiling falls away into the depth, with two lines of light.
  on(0, 2.6); const portal = [[2.2, -0.5], [2.9, 3.9], [9.6, 3.9], [11.4, -0.5], [10.6, -0.5], [9.2, 3.35], [3.6, 3.35], [3.05, -0.5]].map(([x, y]): P2 => [x, y + Y]); hall.plate(tealWall, portal, 0, 3.85);
  const black = 0x1b1f20, side = (s: number, y: number) => (s < 0 ? 3.09 + (y + 0.5) * 0.143 : 10.56 - (y + 0.5) * 0.364);
  /** A point of the falling ceiling: s from -1 at one side to 1 at the other. */
  const down = (s: number, z: number, y = 3.33 - (z - 0.5) * 0.86, off = 0): P3 => [(side(-1, y) * (1 - s) + side(1, y) * (1 + s)) / 2, Y + y - off, z];
  hall.face(0x2c3132, down(-1, 0.5), down(1, 0.5), down(1, 3.8), down(-1, 3.8)); for (const z of [1.15, 1.8, 2.45, 3.1]) hall.face(0x15181a, down(-1, z, undefined, 0.01), down(1, z, undefined, 0.01), down(1, z + 0.05, undefined, 0.01), down(-1, z + 0.05, undefined, 0.01));
  for (const s of [-1, 1]) { glow.face(LIT.white, down(s * 0.86, 0.55, undefined, 0.02), down(s * 0.89, 0.55, undefined, 0.02), down(s * 0.6, 3.8, undefined, 0.02), down(s * 0.59, 3.8, undefined, 0.02)); hall.face(black, down(s, 0.5, -0.4), down(s, 0.5, 3.35), down(s, 3.8, 3.35), down(s, 3.8, -0.4)); }
  hall.flat(0x0b0d0e, 3.1, 10.5, Y - 0.4, Y + 0.6, 3.78);
  hall.face(0x0d0f10, [3.1, Y - 0.2, 1.2], [10.5, Y - 0.2, 1.2], [10.5, Y - 0.03, 3.8], [3.1, Y - 0.03, 3.8]); hall.face(0x555b5d, [3.1, Y, 1.2], [10.5, Y, 1.2], [10.5, Y - 0.2, 1.2], [3.1, Y - 0.2, 1.2]);
  glow.face(LIT.white, [9.16, Y + 3.32, -0.02], [10.45, Y + 0.1, -0.02], [10.37, Y + 0.1, -0.02], [9.08, Y + 3.32, -0.02]); glow.flat(LIT.white, 3.6, 9.2, Y + 3.27, Y + 3.33, -0.02);
  // Three moving stairs: comb plates, two treads that sink, and steel sides with round ends and black handrails that dive below the floor.
  for (const x of [4.85, 6.8, 8.75]) {
    on(0, 2.6); hall.slab(metal, x - 0.52, x + 0.52, Y - 0.1, Y + 0.015, 0.05, 1.25); hall.slab(0xc9a227, x - 0.5, x + 0.5, Y - 0.1, Y + 0.02, 1.2, 1.26); hall.slab(0x4b5153, x - 0.5, x + 0.5, Y - 0.3, Y - 0.01, 1.26, 1.66); hall.slab(0x3d4244, x - 0.5, x + 0.5, Y - 0.3, Y - 0.11, 1.66, 2.05);
    glow.picture('steps', [x + 0.5, Y - 0.13, 2.05], [x - 0.5, Y - 0.13, 2.05], [x - 0.42, Y + 0.02, 3.7], [x + 0.42, Y + 0.02, 3.7]);
    for (const s of [-1, 1]) {
      const end = Array.from({ length: 9 }, (_, i): P2 => { const a = (-0.5 - i / 8) * pi; return [0.55 + cos(a) * 0.48, Y + 0.5 + sin(a) * 0.48]; }), top: P2[] = [...end, [1.25, Y + 0.98], [3, Y - 0.05]];
      on(x + s * 0.62 + 0.05, 2.6, 0.5 * pi); hall.plate(metal, [[0.55, Y - 0.1], ...top, [3, Y - 0.3]], 0, 0.1, 0x9aa2a4, true); for (let i = 1; i < top.length; i++) hall.tube(0x0c0d0e, [top[i - 1][0], top[i - 1][1], 0.05], [top[i][0], top[i][1], 0.05], 0.05, 5);
    }
  }
  on(0, 2.6); for (const [a, b] of [[3.15, 4.15], [5.55, 6.1], [7.5, 8.05], [9.45, 10.45]]) hall.slab(0x697073, a, b, Y - 0.2, Y + 0.95, 1.1, 1.18, true);
  // Card readers, the machines on the back wall, signs.
  for (const x of [2.75, 5.82, 7.77, 10.85]) { hall.slab(0x2e3436, x - 0.11, x + 0.11, Y - 0.2, Y + 1.05, -0.75, -0.55, true); hall.slab(0xe9b21f, x - 0.13, x + 0.13, Y + 1.05, Y + 1.32, -0.78, -0.52, true); }
  on(0, 6.5); for (const x of [12.3, 13.4, 14.5]) { hall.slab(0x3a5f9a, x - 0.42, x + 0.42, 0, Y + 1.95, -0.72, 0); hall.slab(0x20262b, x - 0.34, x + 0.34, Y + 0.55, Y + 1.0, -0.76, -0.7); glow.flat(LIT.sky, x - 0.26, x + 0.26, Y + 1.15, Y + 1.62, -0.74); } hall.slab(0x26302b, 12.6, 14.2, Y + 2.2, Y + 2.58, -0.3, 0); glow.sign('tickets', 12.65, 14.15, Y + 2.22, Y + 2.56, -0.31);
  on(0, F); hall.slab(0x2c5f9e, 2, 7.6, 3.2, 3.98, 0.5, 0.62, true); glow.sign('station', 2.05, 7.55, 3.22, 3.96, 0.49); for (const x of [2.6, 7]) hall.tube(0xa9adae, [x, 3.98, 0.56], [x, C, 0.56], 0.025); hall.slab(0x0c0e12, 9.2, 11.2, 2.9, 3.85, 1.6, 1.75, true); glow.sign('trains', 9.25, 11.15, 2.95, 3.8, 1.59); hall.tube(0xa9adae, [10.2, 3.85, 1.7], [10.2, C, 1.7], 0.03);
  for (const z of [0.05, 10]) hall.slab(0x64625e, W - 0.75, W - 0.05, -1.5, C, z, z + 0.65, true);
  // The canopy, with a glass edge that glows.
  const rim: P2[] = [[solid - 0.2, 0], [solid - 0.2, -2.6], [W + 2.4, -2.6], [W + 2.4, 10.5], [W, 10.5]], roof = [...rim, [W, 0]] as P2[]; hall.mass(steel, roof, C - 0.1, C + 0.04, roof, 0x4c5152, 0x7e8688); hall.sweep(0x9fdcd2, rim, [[0, C - 0.2], [0.06, C - 0.2], [0.09, C + 0.36], [0, C + 0.36]]); hall.sweep(steel, rim, [[0.02, C - 0.3], [0.08, C - 0.3], [0.08, C - 0.2]]); glow.sweep(LIT.mint, rim.slice(1, 4), [[0.03, C - 0.22], [0.1, C - 0.2], [0.1, C - 0.15]]);
  for (let x = solid + 0.6; x < W + 2; x += 1.72) hall.slab(0x5d6466, x - 0.05, x + 0.05, C - 0.34, C - 0.1, -2.5, 0, true); for (const x of row(15, 25)) glow.slab(LIT.white, x + 2.5, x + 2.74, C - 0.13, C - 0.1, -1.42, -1.18);
  // Racks with a few bicycles, the black sign by the street, bushes between the seats and the trees of the map.
  for (let i = 0; i < 5; i++) { const x = -10.2 + i * 1.5; for (const z of [-0.95, -0.2]) hall.tube(0x9aa0a2, [x, 0, z], [x, 0.95, z], 0.03); hall.tube(0x9aa0a2, [x, 0.95, -0.95], [x, 0.95, -0.2], 0.03); }
  [[-9.95, 0xb23a2e], [-8.5, 0x2f6d8c], [-6.95, 0xd8d4c8], [-5.5, 0x37704a]].forEach(([x, c], i) => bicycle(hall, x, -0.5 - luck(i) * 0.15, pi / 2 + (luck(i, 3) - 0.5) * 0.25, c));
  on(-1, F - 2.2); hall.slab(0x17191c, -0.5, 0.5, 0, 2.7, -0.14, 0.14, true); hall.slab(0x3b3f42, -0.6, 0.6, -0.5, 0.12, -0.24, 0.24, true); glow.sign('pylon', -0.44, 0.44, 1.35, 2.05, -0.15); glow.sign('link', -0.2, 0.2, 2.14, 2.54, -0.15); on(-1, F - 2.2, pi); glow.sign('pylon', -0.44, 0.44, 1.35, 2.05, -0.15); glow.sign('link', -0.2, 0.2, 2.14, 2.54, -0.15);
  const bush = (x: number, z: number, r: number, a: number) => Array.from({ length: 7 }, (_, i): P2 => [x + cos(a + (i * pi) / 3.5) * r, z + sin(a + (i * pi) / 3.5) * r]);
  on(0, F - 2.4); for (const [x, n] of [[-10.4, 4], [0.5, 4], [9, 5]]) for (let i = 0; i < n; i++) {
    const u = x + i * 0.72, v = luck(i, 9) * 0.3 - 0.15, h = 0.5 + luck(i, x) * 0.35, q = 0.4 + luck(x, i) * 0.12, wide = bush(u, v, q, i);
    stone.mass(0x466238 + Math.round(luck(i, x + 3) * 3) * 0x040602, bush(u, v, q * 0.7, i), -0.4, h * 0.5, wide); stone.mass(0x527042, wide, h * 0.5, h * 0.8, bush(u, v, q * 0.92, i + 0.4)); stone.mass(0x5b7a49, bush(u, v, q * 0.92, i + 0.4), h * 0.8, h, bush(u, v, q * 0.68, i)); stone.mass(0x638450, bush(u, v, q * 0.68, i), h, h + 0.11, bush(u, v, q * 0.28, i));
  }
  const o = group(stone.mesh('stone'), hall.mesh('paint'), glow.mesh('glow')); o.userData.paving = [0, paved]; return o;
}

const market = STALLS.map(([x, z]) => rect(2.7, 2.7, x, z));
export const THE_AVE: Landmark[] = [
  { name: 'Neptune Theatre', lat: 47.661135, lon: -122.313963, look: 0, spots: [[0, 11, 9], [0, 0, 5], [0, 17, 5]], body: [[[-16.3, -4.5], [-11.3, -4.5], [-11.3, -0.9], [-1.9, -0.9], [-1.9, -4.5], [16.45, -4.5], [16.45, 27], [-16.3, 27]]], build: neptune, move: lit(0xffd2a0, 0.15, 6), visit: walkIn(0, (x, z) => (x > -11.3 && x < -1.9 && z > -5.35 && z < -0.9 ? LOBBY : undefined)) },
  { name: 'Varsity Theatre', lat: 47.660707, lon: -122.313327, look: 90, spots: [[0, 11, 5.5]], body: [rect(12.3, 31.2, 0, 12.2)], build: varsity, move: lit(0xffd39a, 0.18, 6) },
  { name: 'University National Bank Building', lat: 47.661391, lon: -122.312953, look: 270, spots: [[8.4, 11.6, 9]], body: [[[-3.7, 27.5], ...corner(3.8, 0.1, -0.7, 6), [20.4, -4.5], [20.4, 27.5]]], build: bank, move: lit(0xffe6bd, 0.13, 7) },
  { name: 'University Heights Center', lat: 47.665893, lon: -122.31364, look: 90, spots: [[0, 0, 14]], body: [[[-33.2, -16.8], [-14.1, -16.8], [-14.1, -11.7], [-5.2, -11.7], [-5.2, -17], [5.2, -17], [5.2, -11.7], [14.1, -11.7], [14.1, -16.8], [33.2, -16.8], [33.2, 16.4], [14.1, 16.4], [14.1, 9], [8.5, 9], [8.5, 3.5], [-9, 3.5], [-9, 9], [-14.1, 9], [-14.1, 16.4], [-33.2, 16.4]], ...market], build: heights, move: lit(0xffd9a4, 0.1, 6) },
  { name: 'U District Station', lat: 47.659964, lon: -122.313997, look: 180, spots: [[0, 4.2, 9]], build: station, move: lit(0xd6e6e2, 0.16, 6, 0.55), fit: pave,
    // The hall stays open to both streets: only what is solid stops a wheel.
    body: [[[-15.6, -7.3], [-11.2, -7.3], [-11.2, -8.35], [-3.9, -8.35], [-3.9, -6.2], [-2.2, -6.2], [-2.2, 6.5], [15.9, 6.5], [15.9, 15.9], [-15.6, 15.9]], [[2.2, 2.6], [11.4, 2.6], [11.4, 6.5], [2.2, 6.5]], rect(3.2, 0.8, 13.4, 6.1), rect(0.3, 3.3, 15.8, 4.85), rect(0.7, 0.7, 15.5, -6.9), rect(0.7, 0.6, 15.5, 3), rect(1.1, 0.5, -1, -9.5)],
    visit: walkIn(180, (x, z, g) => (x > HALL.x0 && x < HALL.x1 && z > HALL.z0 && z < HALL.z1 ? tread(x, z, g) : undefined)) },
];
