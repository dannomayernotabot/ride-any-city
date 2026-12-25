import * as THREE from 'three';
import { clamp, hash } from '../../shared/geo';
import { carried, Many } from '../../scene/many';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { flood, lights, made, type P2, type P3, rect, shine } from '../kit';

// Magnuson Park, the naval air station at Sand Point until 1970: the hangars, the fire house with its tall tower, the brick barracks,
// then the hill where kites fly and the boat launch. All numbers are metres east and south of one point in the park.
// Outlines are those of OpenStreetMap, looks after pictures on Wikimedia Commons and the city's list of the historic buildings.
const LAT = 47.6825, LON = -122.256, EAST = 1 / 74945, SOUTH = -1 / 111195;
const tau = Math.PI * 2, rad = Math.PI / 180, sides = [-1, 1];
const spot = ([x, z]: P2) => ({ lat: LAT + z * SOUTH, lon: LON + x * EAST });
const row = (n: number, gap: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Stuff = 'brick' | 'paint' | 'glass' | 'lamp';
type RGB = [number, number, number];
interface Heap { pos: number[]; nor: number[]; col: number[]; runs: number[] }
/** Left, right, bottom and top of an opening in a wall. */
type Hole = [number, number, number, number];
const brick = 0x66453b, stone = 0xcfc9b8, white = 0xe2e1d8, pane = 0x43525a, dark = 0x2b2e30, grey = 0x80868a, shade = 0x4d4640;

/** Straight strokes for the few letters and numbers on these walls, each in a square of one by one. */
const GLYPHS: Record<string, P2[][]> = {
  1: [[[0.2, 0.8], [0.55, 1], [0.55, 0]]], 2: [[[0, 0.8], [0.25, 1], [0.75, 1], [1, 0.8], [1, 0.6], [0, 0], [1, 0]]], 3: [[[0, 0.84], [0.25, 1], [0.75, 1], [0.97, 0.84], [0.97, 0.66], [0.72, 0.53], [0.4, 0.53]], [[0.72, 0.53], [1, 0.36], [1, 0.17], [0.75, 0], [0.25, 0], [0, 0.17]]], 7: [[[0, 1], [1, 1], [0.35, 0]]],
  8: [[[0.27, 0.53], [0.04, 0.69], [0.04, 0.86], [0.27, 1], [0.73, 1], [0.96, 0.86], [0.96, 0.69], [0.73, 0.53], [0.27, 0.53], [0, 0.35], [0, 0.15], [0.27, 0], [0.73, 0], [1, 0.15], [1, 0.35], [0.73, 0.53]]],
  A: [[[0, 0], [0, 0.8], [0.25, 1], [0.75, 1], [1, 0.8], [1, 0]], [[0, 0.45], [1, 0.45]]], B: [[[0, 0], [0, 1], [0.8, 1], [1, 0.8], [0.8, 0.52], [1, 0.25], [0.8, 0], [0, 0]], [[0, 0.52], [0.8, 0.52]]], C: [[[1, 1], [0, 1], [0, 0], [1, 0]]],
  D: [[[0, 0], [0, 1], [0.7, 1], [1, 0.75], [1, 0.25], [0.7, 0], [0, 0]]], H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]], I: [[[0.5, 0], [0.5, 1]]], L: [[[0, 1], [0, 0], [1, 0]]], M: [[[0, 0], [0, 1], [0.5, 0.4], [1, 1], [1, 0]]],
  N: [[[0, 0], [0, 1], [1, 0], [1, 1]]], O: [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]], R: [[[0, 0], [0, 1], [1, 1], [1, 0.5], [0, 0.5]], [[0.45, 0.5], [1, 0]]], S: [[[1, 1], [0, 1], [0, 0.5], [1, 0.5], [1, 0], [0, 0]]], T: [[[0, 1], [1, 1]], [[0.5, 0], [0.5, 1]]], U: [[[0, 1], [0, 0], [1, 0], [1, 1]]],
};

/** Collects all faces of several buildings, one mesh for each stuff. Every building stands level on its own piece of ground. */
class Site {
  private heaps = {} as Record<Stuff, Heap>; private tones = new Map<number, RGB>(); private f = { x: 0, y: 0, z: 0, c: 1, s: 0 };
  readonly feet: P2[] = [];
  constructor(private mid: P2) {}
  /** Everything drawn in here is given in metres of the park. foot: the spot whose ground carries it. */
  building(foot: P2, draw: () => void) {
    const from = Object.fromEntries(Object.entries(this.heaps).map(([k, h]) => [k, h.pos.length / 3]));
    this.f = { x: -this.mid[0], y: 0, z: -this.mid[1], c: 1, s: 0 }; draw();
    for (const [k, h] of Object.entries(this.heaps)) if (h.pos.length / 3 > (from[k] ?? 0)) h.runs.push(from[k] ?? 0, h.pos.length / 3, this.feet.length);
    this.feet.push([foot[0] - this.mid[0], foot[1] - this.mid[1]]);
  }
  /** Draws in a frame of its own: moved, and with its front, which is -z, to a compass bearing. Seen from the front, +x is on the left. */
  at(x: number, z: number, look: number, draw: () => void, y = 0) {
    const o = this.f, c = Math.cos(look * rad), s = Math.sin(look * rad);
    this.f = { x: o.x + x * o.c - z * o.s, y: o.y + y, z: o.z + x * o.s + z * o.c, c: o.c * c - o.s * s, s: o.s * c + o.c * s }; draw(); this.f = o;
  }
  private tone(c: number, k: number): RGB { const id = c * 256 + Math.round(k * 100); let t = this.tones.get(id); if (!t) { const q = new THREE.Color(c); this.tones.set(id, (t = [q.r * k, q.g * k, q.b * k])); } return t; }
  /** A flat face through its corners. The first two may be darker or lighter than the rest. */
  face(w: Stuff, q: P3[], colour: number, k = 1, k2 = k) {
    const h = (this.heaps[w] ??= { pos: [], nor: [], col: [], runs: [] }), { x, y, z, c, s } = this.f, n = q.length, d = q[2], a = q[0], b = q[1], e = q[3] ?? d;
    const ux = d[0] - a[0], uy = d[1] - a[1], uz = d[2] - a[2], vx = e[0] - b[0], vy = e[1] - b[1], vz = e[2] - b[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const mx = nx * c - nz * s, mz = nx * s + nz * c, low = this.tone(colour, k), high = this.tone(colour, k2);
    for (let i = 2; i < n; i++) for (const j of [0, i - 1, i]) { const p = q[j], t = j < 2 ? low : high; h.pos.push(x + p[0] * c - p[2] * s, y + p[1], z + p[0] * s + p[2] * c); h.nor.push(mx, ny, mz); h.col.push(t[0], t[1], t[2]); }
  }
  /** An upright rectangle in the plane of a wall. */
  flat(w: Stuff, colour: number, u0: number, u1: number, y0: number, y1: number, z: number, k = 1, k2 = k) { this.face(w, [[u1, y0, z], [u0, y0, z], [u0, y1, z], [u1, y1, z]], colour, k, k2); }
  /** The same with a round head, whose middle is at the height y1. */
  arch(w: Stuff, colour: number, r: number, y0: number, y1: number, z: number, n = 8) { this.face(w, [[r, y0, z], [-r, y0, z], ...Array.from({ length: n + 1 }, (_, i): P3 => { const a = (i / n) * Math.PI; return [-Math.cos(a) * r, y1 + Math.sin(a) * r, z]; })], colour); }
  /** What stands in the ground needs no lower side. */
  box(w: Stuff, colour: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, back = true, ends = true) {
    const a: P3 = [x0, y0, z0], b: P3 = [x1, y0, z0], c: P3 = [x1, y1, z0], d: P3 = [x0, y1, z0], e: P3 = [x0, y0, z1], f: P3 = [x1, y0, z1], g: P3 = [x1, y1, z1], h: P3 = [x0, y1, z1];
    this.face(w, [b, a, d, c], colour); this.face(w, [a, e, h, d], colour); this.face(w, [f, b, c, g], colour); if (ends) { this.face(w, [d, h, g, c], colour); if (y0 > -2.5) this.face(w, [a, b, f, e], colour); } if (back) this.face(w, [e, f, g, h], colour);
  }
  /** A bar between two points with three sides. */
  beam(colour: number, a: P3, b: P3, r: number, w: Stuff = 'paint') {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u);
    const on = (p: P3, i: number): P3 => { const c = Math.cos((i * tau) / 3) * r, s = Math.sin((i * tau) / 3) * r; return [p[0] + u.x * c + v.x * s, p[1] + u.y * c + v.y * s, p[2] + u.z * c + v.z * s]; };
    for (let i = 0; i < 3; i++) this.face(w, [on(a, i), on(a, i + 1), on(b, i + 1), on(b, i)], colour);
  }
  /** Something round and upright: pairs of radius and height. */
  turned(colour: number, line: P2[], x: number, z: number, n = 8, w: Stuff = 'paint') {
    const on = ([r, y]: P2, i: number): P3 => [x + Math.cos((i * tau) / n) * r, y, z + Math.sin((i * tau) / n) * r];
    for (let k = 1; k < line.length; k++) for (let i = 0; i < n; i++) this.face(w, [on(line[k - 1], i + 1), on(line[k - 1], i), on(line[k], i), on(line[k], i + 1)], colour);
  }
  /** A wall with real openings: the pieces between them, and the depth of the wall inside each. */
  wall(w: Stuff, colour: number, u0: number, u1: number, y0: number, y1: number, holes: Hole[] = [], deep = 0.22) {
    const ys = [...new Set([y0, y1, ...holes.flatMap((h) => [h[2], h[3]])])].sort((a, b) => a - b), e = 0.006;
    for (let i = 1; i < ys.length; i++) {
      let u = u0;
      for (const h of [...holes.filter((q) => q[2] <= ys[i - 1] && q[3] >= ys[i]).sort((p, q) => p[0] - q[0]), [u1, u1]]) { if (h[0] > u + 1e-3) this.flat(w, colour, u, h[0], ys[i - 1] - e, ys[i] + e, 0); u = h[1]; }
    }
    for (const [a, b, p, q] of holes) { this.face(w, [[a, p, 0], [a, p, deep], [a, q, deep], [a, q, 0]], colour, 0.8); this.face(w, [[b, p, deep], [b, p, 0], [b, q, 0], [b, q, deep]], colour, 0.8); this.face(w, [[a, q, 0], [a, q, deep], [b, q, deep], [b, q, 0]], colour, 0.55); }
  }
  /** Thin lines across a surface, where its boards or panels meet. */
  lines(colour: number, u0: number, u1: number, y0: number, y1: number, z: number, cols: number, rows: number, t = 0.045) {
    for (let i = 1; i < cols; i++) { const u = mix(u0, u1, i / cols); this.flat('paint', colour, u - t / 2, u + t / 2, y0, y1, z); }
    for (let i = 1; i < rows; i++) { const y = mix(y0, y1, i / rows); this.flat('paint', colour, u0, u1, y - t / 2, y + t / 2, z - 0.004); }
  }
  /** Factory windows: thin steel bars, several frames side by side. */
  steel([a, b, p, q]: Hole, units: number, cols: number, rows: number, colour: number, z = 0.2, glass = pane) {
    this.flat('glass', glass, a, b, p, q, z); this.lines(colour, a, b, p, q, z - 0.03, units * cols, rows);
    for (let i = 0; i <= units; i++) { const u = mix(a, b, i / units), t = 0.07; this.flat('paint', colour, Math.max(a, u - t), Math.min(b, u + t), p, q, z - 0.05); }
    this.flat('paint', colour, a, b, p, p + 0.09, z - 0.05); this.flat('paint', colour, a, b, q - 0.09, q, z - 0.05);
  }
  /** A house window with two sashes, a sill, and a keystone if it has one. */
  sash([a, b, p, q]: Hole, key = false, z = 0.15, sill = stone) {
    const t = 0.085, m = (p + q) / 2; this.flat('paint', white, a, b, p, q, z); this.flat('glass', pane, a + t, b - t, p + t, m - 0.045, z - 0.03); this.flat('glass', pane, a + t, b - t, m + 0.045, q - t, z - 0.03);
    this.face('paint', [[b + 0.1, p, -0.1], [a - 0.1, p, -0.1], [a - 0.1, p + 0.02, z], [b + 0.1, p + 0.02, z]], sill); this.flat('paint', sill, a - 0.1, b + 0.1, p - 0.16, p, -0.1);
    if (key) { const u = (a + b) / 2; this.face('paint', [[u + 0.13, q - 0.04, -0.05], [u - 0.13, q - 0.04, -0.05], [u - 0.22, q + 0.42, -0.05], [u + 0.22, q + 0.42, -0.05]], stone); }
  }
  door(u: number, y: number, w: number, h: number, colour: number, z = -0.04) {
    this.flat('paint', shade, u - w / 2 - 0.08, u + w / 2 + 0.08, y, y + h + 0.08, z); this.flat('paint', colour, u - w / 2, u + w / 2, y, y + h, z - 0.02); this.flat('glass', pane, u - w * 0.32, u + w * 0.32, y + h * 0.52, y + h * 0.9, z - 0.04);
  }
  /** Letters as one reads them, their middle at u and their foot on y. bold: how thick the strokes are. */
  say(text: string, u: number, y: number, h: number, z: number, colour: number, gap = 1.45, wide = 0.62, bold = 1) {
    const t = h * 0.075 * bold, step = h * wide * gap;
    [...text].forEach((ch, i) => { const left = u + (text.length * step) / 2 - i * step - (step - h * wide) / 2;
      for (const line of GLYPHS[ch] ?? []) for (let k = 1; k < line.length; k++) {
        const [a, b] = [line[k - 1], line[k]].map(([p, q]): P2 => [left - p * h * wide, y + q * h]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = ((b[0] - a[0]) / l) * t, dy = ((b[1] - a[1]) / l) * t;
        this.face('paint', [[a[0] - dx + dy, a[1] - dy - dx, z], [a[0] - dx - dy, a[1] - dy + dx, z], [b[0] + dx - dy, b[1] + dy + dx, z], [b[0] + dx + dy, b[1] + dy - dx, z]], colour);
      } });
  }
  lantern(u: number, y: number, z: number, r = 0.14) { this.box('lamp', 0xffe7bd, u - r, u + r, y - r * 1.6, y + r * 1.6, z - r, z + r); this.box('paint', dark, u - r * 1.25, u + r * 1.25, y + r * 1.6, y + r * 2, z - r * 1.25, z + 0.3); }
  meshes(): THREE.Group {
    const o = new THREE.Group(); o.userData.feet = this.feet; o.userData.down = this.feet.map(() => 0);
    for (const [k, h] of Object.entries(this.heaps) as [Stuff, Heap][]) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(h.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(h.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(h.col, 3));
      const m = k === 'lamp' ? lights([g], 0xffc987) : made([g], k === 'paint' ? 'stone' : k); m.name = k; m.userData.runs = h.runs; o.add(m);
    }
    return o;
  }
}
type Land = (x: number, z: number) => number | null;
/** Lets every building down, or up, to the ground at its foot. */
function settle(o: THREE.Object3D, land: Land) {
  const down = o.userData.down as number[], by = (o.userData.feet as P2[]).map(([x, z], i) => { const y = land(o.position.x + x, o.position.z + z), d = y === null ? 0 : y - o.position.y - down[i]; if (Math.abs(d) < 0.02) return 0; down[i] += d; return d; });
  if (!by.some(Boolean)) return;
  for (const m of o.children as THREE.Mesh[]) {
    const runs = m.userData.runs as number[] | undefined; if (!runs) continue; const p = m.geometry.attributes.position as THREE.BufferAttribute, a = p.array as Float32Array;
    for (let i = 0; i < runs.length; i += 3) for (let k = runs[i], d = by[runs[i + 2]]; d && k < runs[i + 1]; k++) a[k * 3 + 1] += d;
    p.needsUpdate = true; m.geometry.computeBoundingSphere(); m.geometry.boundingBox = null;
  }
}
const frame = (x0: number, x1: number, z0: number, z1: number, mid: P2): P2[] => rect(x1 - x0, z1 - z0, (x0 + x1) / 2 - mid[0], (z0 + z1) / 2 - mid[1]);

// ---------------------------------------------------------------- The hangars

const APRON: P2 = [-426, -316];
const steelWhite = 0xc9cac5, panel = 0xb9bab6, concrete = 0xd3d1c8, cream = 0xe6e0cd;

/** Building 2: the great hangar with its concrete towers and glass doors, a low brick hall to the south, and the shop of 1929 to the north. */
function assembly(s: Site) {
  const E = -441.3, W = -508.1, N = -348.4, S = -284.9, mid = (N + S) / 2, half = 31.75, open = 25.25, eave = 17.6, ridge = 20.6, lintel = 14.75;
  /** The doors: eight leaves of glass that slide behind each other. */
  const doors = () => {
    for (let i = 0; i < 8; i++) {
      const w = open / 4, a = -open + i * w, b = a + w, z = i % 2 ? 0.55 : 0.2;
      s.flat('glass', pane, a, b, 2.9, 13.2, z + 0.1); s.flat('paint', grey, a, b, -1.5, 2.95, z); s.box('paint', 0x6d7377, a, b, -1.5, 0.25, z - 0.06, z, false);
      s.flat('paint', steelWhite, a, b, 13.05, lintel + 0.3, z - 0.02); for (const y of [2.95, 6.3, 9.75]) s.box('paint', steelWhite, a, b, y - 0.1, y + 0.1, z - 0.04, z, false);
      for (const [y0, y1] of [[2.95, 6.3], [6.3, 9.75], [9.75, 13.05]]) for (let k = 1; k < 6; k++) { const y = mix(y0, y1, k / 6); s.flat('paint', 0x5b6164, a, b, y - 0.03, y + 0.03, z + 0.05); }
      for (let k = 0; k <= 4; k++) { const u = mix(a, b, k / 4), t = k % 4 ? 0.13 : 0.17; s.box('paint', steelWhite, Math.max(a, u - t), Math.min(b, u + t), 2.95, 13.05, z - 0.06, z + 0.1, false, false); }
      s.face('paint', [[b, -1.5, 0.2], [b, -1.5, 0.55], [b, lintel, 0.55], [b, lintel, 0.2]], 0x55595b);
      if (i === 0 || i === 7) { const u = (a + b) / 2 + (i ? 1.4 : -1.4); s.door(u, 0.15, 0.95, 2.1, 0x94999b, z - 0.02); s.flat('paint', white, u + (i ? -1.6 : 1), u + (i ? -1 : 1.6), 1.6, 2.1, z - 0.05); }
    }
  };
  s.at(E, mid, 90, () => {
    doors();
    // The panels above them step up in the middle, where two wings of steel are the only ornament.
    s.box('paint', panel, -open, open, lintel, 20, -0.4, 0.5); s.box('paint', panel, -10.55, 10.55, 19.9, 21.4, -0.4, 0.5); s.box('paint', concrete, -10.7, 10.7, 21.4, 21.55, -0.48, 0.58);
    for (const e of sides) s.box('paint', concrete, Math.min(e * 10.55, e * open), Math.max(e * 10.55, e * open), 20, 20.15, -0.48, 0.58);
    s.lines(0x9c9e9a, -open, open, lintel + 0.1, 20, -0.41, 40, 1); s.lines(0x9c9e9a, -10.55, 10.55, 20, 21.4, -0.41, 17, 1); for (const y of [17.3, 19.35]) s.flat('paint', 0x8b8d89, -open, open, y - 0.04, y + 0.04, -0.415);
    s.flat('paint', 0x4e5152, -open, open, lintel, lintel + 0.16, -0.42);
    for (const e of sides) for (let k = 0; k < 4; k++) { const y = 21.25 - k * 0.42, a = 0.75 - k * 0.12, b = 3.35 - k * 0.55; s.box('paint', 0xcfd0cb, Math.min(e * a, e * b), Math.max(e * a, e * b), y - 0.3, y, -0.62, -0.4, false); s.face('paint', [[e * b, y - 0.3, -0.62], [e * (b - 0.4), y - 0.3, -0.62], [e * b, y, -0.62], [e * (b + 0.4), y, -0.62]], 0xcfd0cb); }
    s.face('paint', [[0, 19.75, -0.66], [-0.62, 21.4, -0.66], [0.62, 21.4, -0.66]], 0xdadbd6);
    // The towers take in the doors when they are open. Rain has stained their tops.
    for (const e of sides) {
      const a = e > 0 ? open : -half, b = a + 6.5; s.box('paint', concrete, a, b, -2.5, 21.4, -0.9, 5);
      for (const [z, k] of [[-0.915, 1], [5.015, 0.9]]) s.flat('paint', 0x8a897f, a, b, 19.6, 21.4, z, 1.5 * k, 0.75 * k); s.box('paint', 0x8f8e84, a - 0.05, b + 0.05, 21.3, 21.45, -0.95, 5.05);
      for (let y = 1.8; y < 19; y += 1.8) s.flat('paint', 0xb7b5ab, a, b, y - 0.025, y + 0.025, -0.91); for (const x of [a, b]) { s.face('paint', [[x + (x === b ? 0.012 : -0.012), 19.4, -0.9], [x + (x === b ? 0.012 : -0.012), 19.4, 5], [x + (x === b ? 0.012 : -0.012), 21.4, 5], [x + (x === b ? 0.012 : -0.012), 21.4, -0.9]], 0x8a897f, 1.45, 0.8); }
    }
    s.box('paint', dark, 17.9, 18.3, 17.6, 17.75, -1.1, -0.4); s.box('lamp', 0xf4ffd0, 17.8, 18.4, 17.2, 17.6, -1.3, -0.95); s.box('lamp', 0xf4ffd0, -18.4, -17.8, 17.2, 17.6, -1.3, -0.95); s.box('paint', dark, -18.3, -17.9, 17.6, 17.75, -1.1, -0.4);
  });
  // The other end has no towers and shows the low gable.
  s.at(W, mid, 270, () => {
    doors(); s.face('paint', [[half, lintel, -0.3], [-half, lintel, -0.3], [-half, eave, -0.3], [0, ridge, -0.3], [half, eave, -0.3]], panel); s.box('paint', 0x5b5d5d, -half, half, lintel - 0.12, lintel, -0.36, 0.5);
    s.lines(0x9c9e9a, -half, half, lintel, eave, -0.31, 50, 2); for (const e of sides) { s.box('paint', concrete, Math.min(e * open, e * half), Math.max(e * open, e * half), -2.5, eave, -0.32, 0.4); s.beam(0x8f918d, [e * half, eave, -0.35], [0, ridge, -0.35], 0.16); }
  });
  // Its long sides, with a strip of windows, and the roof.
  for (const [z, look] of [[S, 180], [N, 0]]) s.at((E + W) / 2, z, look, () => { const l = (E - W) / 2 - 1, holes = row(11, 5.6).map((u): Hole => [u - 2.1, u + 2.1, 12.6, 15.4]); s.wall('paint', panel, -l - 1, l, 6, eave, holes); for (const h of holes) s.steel(h, 2, 4, 4, 0x9ea19d); s.lines(0x9c9e9a, -l, l, 9, 12.5, -0.012, 50, 1); });
  const tar = (x0: number, x1: number, z0: number, z1: number, colour: number, up = 0) => { const y = (z: number) => ridge - ((ridge - eave) * Math.abs(z - mid)) / (half + 0.4) + up; s.face('paint', [[x0, y(z1), z1], [x1, y(z1), z1], [x1, y(z0), z0], [x0, y(z0), z0]], colour); };
  for (let i = 0; i < 12; i++) for (const e of [-1, 0]) tar(mix(W - 0.3, E - 0.4, i / 12), mix(W - 0.3, E - 0.4, (i + 1) / 12), mid + e * (half + 0.4), mid + (e + 1) * (half + 0.4), i % 2 ? 0x3b4046 : 0x43494f);
  // Pale pieces where it has been mended.
  for (const [x, z, w, d] of [[-486, -313, 5, 4], [-478, -311, 9, 5], [-466, -308, 6, 9], [-492, -325, 7, 3]]) tar(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 0xb3b2aa, 0.03);
  /** A brick hall wall with tall factory windows. high: the first rows are boarded and painted. */
  const hall = (len: number, top: number, n: number, gap: number, w: number, y0: number, y1: number, boarded = 1.3) => {
    const holes = row(n, gap).map((u): Hole => [u - w / 2, u + w / 2, y0, y1]); s.wall('brick', brick, -len / 2, len / 2, 0.55, top, holes, 0.2); s.box('paint', concrete, -len / 2 - 0.05, len / 2 + 0.05, -2.5, 0.6, -0.07, 0, false);
    for (const h of holes) { if (boarded) s.flat('paint', 0xd8d8d0, h[0], h[1], y0, y0 + boarded + 0.1, 0.12); s.steel([h[0], h[1], y0 + boarded, y1], 3, 4, 7, 0xc7c8c0); s.box('paint', stone, h[0] - 0.08, h[1] + 0.08, y0 - 0.16, y0, -0.1, 0.12, false); }
  };
  const cap = (x0: number, x1: number, z0: number, z1: number, y: number) => s.box('paint', 0xb9b5aa, x0, x1, y, y + 0.16, z0, z1);
  for (const [x, look] of [[-444, 90], [-505.5, 270]]) { s.at(x, (S - 269) / 2, look, () => { hall(15.9, 10.2, 3, 4.75, 3.9, 0.95, 6.2); s.wall('brick', brick, -7.95, 7.95, 8, 10.2); s.flat('brick', brick, -7.95, 7.95, 7.9, 10.2, 0.4, 0.85); }); cap(x - 0.5, x + 0.5, S, -268.9, 10.2); }
  s.at(-474.75, -269, 180, () => {
    hall(61.5, 8.3, 10, 6.05, 4.2, 0.95, 6.3); for (const e of sides) { const u = e * 30.75; s.face('brick', [[u, 8.3, 0], [u - e * 0.4, 8.3, 0], [u - e * 0.4, 10.2, 0], [u, 10.2, 0]], brick); }
    for (const u of row(6, 12.1)) { s.box('paint', 0x4c4a47, u - 0.09, u + 0.09, 0.6, 8.2, -0.18, 0, false); } s.box('paint', 0x5a5751, -30.4, 30.4, 8.2, 8.42, -0.22, 0.1);
    for (const u of [row(10, 6.05)[2], row(10, 6.05)[7]]) { for (const e of sides) s.door(u + e * 0.85, 0.3, 1.6, 3, 0xdcdcd4, -0.1); s.lantern(u, 4, -0.35); }
  });
  s.face('paint', [[-505.3, 8.35, -269.1], [-444.2, 8.35, -269.1], [-444.2, 10, S], [-505.3, 10, S]], 0x4e545a);
}
/** The older half of building 2. */
function shop(s: Site) {
  const top = 10, E = -443.6, W = -525.3, N = -402.7, S = -348.4;
  const cap = (len: number, y: number) => s.box('paint', 0xb9b5aa, -len / 2, len / 2, y, y + 0.16, -0.08, 0.42);
  const base = (a: number, b: number) => s.box('paint', concrete, a, b, -2.5, 0.75, -0.07, 0, false);
  const both = (us: number[], w = 4.3): Hole[] => us.flatMap((u): Hole[] => [[u - w / 2, u + w / 2, 1.05, 4.15], [u - w / 2, u + w / 2, 5.6, 8.6]]);
  const fill = (holes: Hole[]) => { for (const h of holes) { s.steel(h, h[1] - h[0] > 3 ? 3 : 2, 4, 5, 0xc7c8c0); s.box('paint', stone, h[0] - 0.08, h[1] + 0.08, h[2] - 0.16, h[2], -0.1, 0.12, false); } };
  s.at(E, (N + S) / 2, 90, () => {
    const north = both([-24.4, -20.6], 2.7), room: Hole = [21.8, 24.8, 5.3, 7]; s.wall('brick', brick, -27.15, -0.7, 0.7, top, north); s.wall('brick', brick, 20.6, 27.15, 0.7, top, [room]); fill([...north, room]); base(-27.15, -0.7); base(20.6, 27.15);
    s.flat('brick', brick, -27.15, 27.15, 8, top, 0.4, 0.8); for (const e of [[-27.15, -0.7], [20.6, 27.15]]) s.box('paint', 0xb9b5aa, e[0], e[1], top, top + 0.16, -0.08, 0.42);
    // The first hangar, for the planes of the twenties: a white front that steps up, above doors of small panes.
    s.box('paint', 0xdcdcd6, -0.7, 20.6, 6.8, 10.4, -0.25, 0.4); s.box('paint', 0xdcdcd6, 4, 16, 10.4, 11.6, -0.25, 0.4); s.lines(0xb4b5af, -0.7, 20.6, 6.9, 10.4, -0.26, 17, 2); s.flat('paint', 0x5d605f, -0.7, 20.6, 6.72, 6.86, -0.27);
    for (let i = 0; i < 4; i++) { const a = -0.7 + i * 5.325, b = a + 5.325, z = i % 2 ? 0.45 : 0.15; s.flat('paint', 0xcdd4d8, a, b, -1.5, 1.35, z); s.steel([a, b, 1.35, 6.8], 4, 2, 9, 0xb9beba, z + 0.08); s.face('paint', [[b, -1.5, 0.15], [b, -1.5, 0.45], [b, 6.8, 0.45], [b, 6.8, 0.15]], 0x5d615f); }
    for (const u of [-0.7, 20.6]) s.face('brick', [[u, -1.5, 0], [u, -1.5, 0.5], [u, 6.8, 0.5], [u, 6.8, 0]], brick, 0.6);
    s.box('paint', white, 22, 25.6, 3.15, 3.35, -1.5, 0); s.flat('paint', dark, 22.3, 25.3, 0, 3.1, -0.03); s.flat('glass', pane, 22.5, 23.7, 0.1, 2.9, -0.06); s.flat('glass', pane, 23.9, 25.1, 0.1, 2.9, -0.06); s.lantern(26.2, 3.1, -0.35); s.lantern(-2.4, 4.6, -0.35);
  });
  s.at((E + W) / 2, N, 0, () => {
    const all = both(row(13, 6.1)).filter((_, i) => i !== 6 && i !== 18); s.wall('brick', brick, -40.85, 40.85, 0.7, top, all); fill(all); base(-40.85, 40.85); cap(81.7, top); s.box('brick', brick, -9, 9, top, 11.2, -0.12, 0.4); s.box('paint', 0xb9b5aa, -9, 9, 11.2, 11.34, -0.2, 0.46);
    for (const u of [row(13, 6.1)[3], row(13, 6.1)[9]]) { s.box('paint', 0x8d9091, u - 1.7, u + 1.7, 0, 3.7, -0.06, 0, false); s.lines(0x74787a, u - 1.7, u + 1.7, 0, 3.7, -0.075, 1, 12); s.lantern(u, 4.75, -0.35); }
    for (const u of row(5, 18.3)) s.box('paint', 0x4c4a47, u - 3.14, u - 2.96, 0.7, top, -0.18, 0, false);
  });
  s.at(W, (N + S + 7.8) / 2, 270, () => { const all = both(row(9, 6.6)).filter((_, i) => i !== 8 && i !== 9); s.wall('brick', brick, -31.05, 31.05, 0.7, top, all); fill(all); base(-31.05, 31.05); cap(62.1, top); const tall: Hole = [-1.7, 1.7, 5.2, 9.6]; s.box('brick', brick, -4.4, 4.4, 0, 11.4, -0.3, 0.3); s.steel(tall, 3, 3, 8, 0xd2d2ca, -0.28); s.flat('paint', 0x8d9091, -1.7, 1.7, 0, 4.2, -0.33); s.beam(0xd2d2ca, [0, 10.4, -0.3], [0, 10.4, -3], 0.16); s.beam(0xd2d2ca, [0, 11.3, -0.3], [0, 10.5, -2.8], 0.07); });
  s.at(-516.7, -340.6, 180, () => { const all = both([-4.4, 4.4], 4); s.wall('brick', brick, -8.6, 8.6, 0.7, top, all); fill(all); base(-8.6, 8.6); cap(17.2, top); });
  // Flat roofs around a low gable, with a row of windows along its top.
  s.face('paint', [[W, 9.6, -340.6], [W, 9.6, N], [E - 0.4, 9.6, N], [E - 0.4, 9.6, -340.6]], 0x5a5f62);
  const zc = -365.6; for (const e of sides) { s.face('paint', [[W + 14, 9.7, zc + e * 11.5], [E - 0.3, 9.7, zc + e * 11.5], [E - 0.3, 12, zc + e * 2.4], [W + 14, 12, zc + e * 2.4]], 0x7d7c77); s.at((W + 14 + E) / 2, zc + e * 2.4, e > 0 ? 180 : 0, () => { s.steel([-33, 33, 12, 13.2], 14, 3, 2, 0xb9bab4, 0); }); s.face('paint', [[W + 14, 13.2, zc + e * 2.7], [E - 0.6, 13.2, zc + e * 2.7], [E - 0.6, 13.8, zc], [W + 14, 13.8, zc]], 0xb5b4ac); }
  for (const x of [W + 14, E - 0.5]) s.face('paint', [[x, 12, zc - 2.4], [x, 12, zc + 2.4], [x, 13.2, zc + 2.4], [x, 13.8, zc], [x, 13.2, zc - 2.4]], panel);
}

/** The three hangars of the thirties: white panels under two low gables side by side, ten dark brown doors to the west and to the east, a tower of four storeys at each corner. turn: how much they stand askew. tones: the strips of the roof. */
function sheds(s: Site, x: number, z: number, turn: number, name: string, wings: [number, number], tones: number[], band?: number) {
  const W = 56.05, D = 38.1, IN = 6, T = 7.7, skin = 0xd9d8cf, seam = 0xb0afa5, trim = 0x857f70, bars = 0x453b35, leaf = 0x564f4d;
  const high = (u: number) => { const a = Math.abs(u); return a < 28 ? 11 + (a / 28) * 2.4 : 13.4 - ((a - 28) / 28) * 1.7; }, bends = [-W, -28, 0, 28, W];
  /** The board along a slanting edge of the roof, and its lower side. */
  const edge = (a: number, ya: number, b: number, yb: number, z: number) => { s.face('paint', [[b, yb - 0.32, z], [a, ya - 0.32, z], [a, ya + 0.05, z], [b, yb + 0.05, z]], trim); s.face('paint', [[a, ya - 0.32, z], [b, yb - 0.32, z], [b, yb - 0.32, 0], [a, ya - 0.32, 0]], trim, 0.7); };
  const front = (look: number) => {
    for (let i = 0; i < 10; i++) s.at((i - 4.5) * 8.3, i % 2 ? 0.5 : 0.16, 0, () => {
      // Windows of three lights with a bar across, behind fine dark bars. A small door in one leaf goes down to wherever the ground is.
      const [a, b, p, q]: Hole = [-2.65, 2.65, 2.95, 7.75]; s.wall('paint', leaf, -4.15, 4.15, -2.5, 8.6, [[a, b, p, q]], 0.16); s.flat('glass', 0x343d40, a, b, p, q, 0.15); s.lines(bars, a, b, p, q, 0.13, 13, 8, 0.045);
      for (const e of sides) { s.flat('paint', leaf, e * 1.33 - 0.1, e * 1.33 + 0.1, p, q, 0.08); s.flat('paint', 0x463b36, e * 4.15 - 0.07, e * 4.15 + 0.07, -2.5, 8.6, -0.012); } s.flat('paint', leaf, a, b, 5.35, 5.5, 0.075);
      if (i < 9) s.face('paint', [[4.15, -2.5, i % 2 ? -0.34 : 0], [4.15, -2.5, i % 2 ? 0 : 0.34], [4.15, 8.6, i % 2 ? 0 : 0.34], [4.15, 8.6, i % 2 ? -0.34 : 0]], leaf, 0.4);
      if (band) s.flat('paint', band, -4.15, 4.15, -2.5, 2.8, -0.01); s.flat('paint', 0x4a403b, -4.15, 4.15, -2.5, 0.16, -0.015); if (i === 7) s.flat('paint', 0x37302d, -0.6, 0.6, -2.5, 2.25, -0.03);
    });
    for (const e of sides) {
      const a = Math.min(e * 41.5, e * W), b = a + 14.55; s.wall('paint', skin, a, b, -2.5, 8.6); s.flat('paint', band ?? 0xa8a69c, a, b, -2.5, band ? 2.8 : 0.35, -0.012); s.lines(seam, a, b, 0.35, 8.4, -0.014, 12, 4, 0.035); s.face('paint', [[e * 41.5, -2.5, 0], [e * 41.5, -2.5, 0.6], [e * 41.5, 8.6, 0.6], [e * 41.5, 8.6, 0]], skin, 0.7);
    }
    for (let i = 1; i < 5; i++) { const a = bends[i - 1], b = bends[i]; s.face('paint', [[b, 8.4, 0], [a, 8.4, 0], [a, high(a), 0], [b, high(b), 0]], skin); edge(a, high(a), b, high(b), -0.32); }
    for (let i = 1; i < 88; i++) { const u = -W + (i * 2 * W) / 88; s.flat('paint', seam, u - 0.018, u + 0.018, 8.9, high(u) - 0.1, -0.012); }
    // The narrow roof over the doors, on slanting struts.
    s.flat('paint', 0xe4e3dc, -W, W, 8.5, 8.95, -1.35); s.face('paint', [[W, 8.95, -1.35], [-W, 8.95, -1.35], [-W, 9.1, 0], [W, 9.1, 0]], 0x8f8d86); s.face('paint', [[W, 8.5, -1.35], [-W, 8.5, -1.35], [-W, 7.95, 0], [W, 7.95, 0]], 0x57504a); for (const e of sides) s.face('paint', [[e * W, 8.5, -1.35], [e * W, 7.95, 0], [e * W, 9.1, 0], [e * W, 8.95, -1.35]], skin);
    for (const u of row(5, 16.6)) s.box('lamp', 0xffe7bd, u - 0.22, u + 0.22, 8.12, 8.3, -0.95, -0.6);
    // Its number on a white plate in the valley, and once more, large, on the wall towards the lake.
    s.flat('paint', 0xefeee8, -0.75, 0.75, 9.5, 10.35, -0.03); s.say(name, 0, 9.64, 0.56, -0.045, 0x26282a, 1.6); if (look && !band) s.say(name, -45.2, 1.9, 1.45, -0.03, 0x3a3d40, 1.5, 0.5);
  };
  const flank = (storeys: number) => {
    const L = D - T, low = storeys === 2 ? 6.4 : 3.3, tall = storeys < 2;
    for (const e of sides) {
      const a = Math.min(e * L, e * D), b = a + T, m = (a + b) / 2 - e * 0.5, holes = [1.1, 4, 6.7, 9.25].slice(storeys || e < 0 ? 0 : 1).map((y): Hole => [m - 1.25, m + 1.25, y, y + 1.65]); // One would stand in the slope.
     
      s.wall('paint', skin, a, b, -2.5, high(W), holes, 0.12); for (const h of holes) s.steel(h, 2, 2, 3, bars, 0.11, 0x3a4447); s.lines(seam, a, b, 0.35, 11.4, -0.012, 6, 1, 0.035); s.flat('paint', band ?? 0xa8a69c, a, b, -2.5, band ? 0.95 : 0.35, -0.012);
      s.face('paint', [[e * L, -2.5, 0], [e * L, -2.5, IN], [e * L, high(W - IN), IN], [e * L, high(W), 0]], skin, 0.86); edge(a, high(W), b, high(W), -0.2);
    }
    if (storeys) {
      const n = tall ? 14 : 22, holes = row(n, (2 * L) / n).flatMap((u, i): Hole[] => (tall ? (i % 3 === 1 ? [] : [[u - 0.9, u + 0.9, 1, 2.5]]) : [[u - 0.88, u + 0.88, 1.1, 2.75], [u - 0.88, u + 0.88, 4, 5.65]]));
      s.wall('paint', skin, -L, L, -2.5, low, holes, 0.12); for (const h of holes) s.steel(h, 2, 1, 3, bars, 0.11, 0x3a4447); s.flat('paint', band ?? 0xa8a69c, -L, L, -2.5, band ? 0.95 : 0.35, -0.012); s.lines(seam, -L, L, 2.95, low - 0.1, -0.012, 44, 1, 0.03); s.flat('paint', seam, -L, L, 3.32, 3.37, -0.014);
      s.face('paint', [[L, low, -0.2], [-L, low, -0.2], [-L, low + 0.75, IN], [L, low + 0.75, IN]], 0xb9b6ac); s.flat('paint', trim, -L, L, low - 0.16, low + 0.02, -0.2); s.box('paint', 0x57504a, -L, L, low - 0.18, low - 0.16, -0.2, 0, false, true);
    }
    s.at(0, IN, 0, () => {
      const y0 = storeys ? low + 0.5 : -2.5, n = tall ? 12 : 15, holes = row(n, (2 * L) / n).map((u): Hole => (tall ? [u - 1.35, u + 1.35, 4.3, 7.8] : [u - 0.95, u + 0.95, 8.7, 9.9])), top = high(W - IN);
      s.wall('paint', skin, -L, L, y0, top, holes, 0.12); for (const h of holes) s.steel(h, 2, 2, tall ? 5 : 2, bars, 0.11, 0x3a4447); s.lines(seam, -L, L, tall ? 8 : 10.1, top, -0.012, 44, 1, 0.03); edge(-L, top, L, top, -0.2); if (band && !storeys) s.flat('paint', band, -L, L, -2.5, 2.8, -0.012);
    });
  };
  s.at(x, z, 270 + turn, () => {
    for (const look of [0, 180]) s.at(0, 0, look, () => s.at(0, -D, 0, () => front(look)));
    wings.forEach((w, i) => s.at(i ? -W : W, 0, i ? 270 : 90, () => flank(w)));
    const D2 = D + 0.3; let n = 0; const cover = (a: number, b: number, c: number, d: number) => s.face('paint', [[a, high(a), d], [b, high(b), d], [b, high(b), c], [a, high(a), c]], tones[n++ % tones.length]);
    const cuts = [-W + IN, -43, -36, -28, -18.7, -9.3, 0, 9.3, 18.7, 28, 36, 43, W - IN]; for (let i = 1; i < cuts.length; i++) cover(cuts[i - 1], cuts[i], -D2, D2);
    for (const e of sides) for (const f of sides) { n = 0; cover(Math.min(e * W, e * (W - IN)), Math.max(e * W, e * (W - IN)), Math.min(f * D2, f * (D - T)), Math.max(f * D2, f * (D - T))); }
    for (const u of [-28, 28]) for (const v of row(4, 17)) { s.box('paint', 0x8b8a83, u - 0.7, u + 0.7, 13.2, 14.3, v - 0.7, v + 0.7, true, false); s.box('paint', 0x77766f, u - 0.95, u + 0.95, 14.3, 14.5, v - 0.95, v + 0.95); }
  });
}

function hangars() {
  const s = new Site(APRON);
  s.building([-441, -316], () => assembly(s)); s.building([-443, -375], () => shop(s));
  const rust = [0x8b6954, 0x83634f, 0x927159, 0x7e6050];
  s.building([-411, -339], () => sheds(s, -372.4, -339, -0.6, '32', [2, 2], rust)); s.building([-411, -186], () => sheds(s, -373, -186, 0.25, '33', [2, 2], rust.slice(1))); s.building([-507, -494], () => sheds(s, -545, -494, -0.3, '27', [1, 0], [0x50555a, 0x494d52, 0x565b5f], 0x9c9a94));
  return s.meshes();
}

// ---------------------------------------------------------------- The barracks, the fire house, the offices

const YARD: P2 = [-450, 130];
const roof = 0x563f37, attic = 12.4;

/** One wing of the barracks after another: two storeys of brick, white cornices with small blocks, gables to both sides. */
function barracks(s: Site) {
  const eave = 8, base = 1.3;
  const cornice = (a: number, b: number) => {
    s.flat('paint', white, a, b, eave - 0.05, eave + 0.22, -0.5); s.face('paint', [[b, eave - 0.05, -0.5], [a, eave - 0.05, -0.5], [a, eave - 0.05, 0], [b, eave - 0.05, 0]], white, 0.75); s.flat('paint', white, a, b, eave - 0.55, eave - 0.05, -0.03);
    for (let u = a + 0.3; u < b - 0.2; u += 0.62) { s.flat('paint', white, u, u + 0.24, eave - 0.27, eave - 0.05, -0.3); s.face('paint', [[u, eave - 0.27, -0.3], [u + 0.24, eave - 0.27, -0.3], [u + 0.24, eave - 0.27, -0.03], [u, eave - 0.27, -0.03]], white, 0.6); }
  };
  // Both ends reach a little farther, so that two walls meet at the corner.
  const skirt = (a: number, b: number) => { s.flat('paint', 0xc2beb1, a - 0.05, b + 0.05, -4, base - 0.28, -0.05); s.box('paint', white, a - 0.12, b + 0.12, base - 0.28, base, -0.12, 0, false); };
  const fill = (holes: Hole[]) => { for (const h of holes) s.sash(h, true, 0.15, white); };
  /** Low windows in the pale base, where the ground falls away towards the lake. */
  const cellar = (us: number[]) => { for (const u of us) { s.flat('paint', white, u - 0.62, u + 0.62, -0.42, 0.52, -0.06); s.flat('glass', pane, u - 0.52, u - 0.04, -0.3, 0.42, -0.075); s.flat('glass', pane, u + 0.04, u + 0.52, -0.3, 0.42, -0.075); s.flat('paint', stone, u - 0.7, u + 0.7, -0.54, -0.42, -0.09); } };
  /** us: where its windows are, if not evenly spaced. */
  const side = (len: number, door = false, low = false, us = row(Math.max(1, Math.floor((len - 0.8) / 2.75)), 2.75)) => {
    const mid = us.length >> 1, holes = us.flatMap((u, i): Hole[] => [...(door && i === mid ? [] : [[u - 0.55, u + 0.55, 2.15, 4] as Hole]), [u - 0.55, u + 0.55, 5.35, 7.1]]);
    s.wall('brick', brick, -len / 2, len / 2, base, eave - 0.3, holes, 0.15); fill(holes); skirt(-len / 2, len / 2); cornice(-len / 2, len / 2); if (low) cellar(us.filter((_, i) => !door || Math.abs(i - mid) > 0));
    if (door) { const u = us[mid]; s.door(u, base, 1.1, 2.25, 0x7d8078); s.flat('glass', pane, u - 0.55, u + 0.55, base + 2.35, base + 2.8, -0.03); for (let k = 0; k < 11; k++) s.box('paint', stone, u - 1, u + 1, -4, base - 0.05 - k * 0.24, -0.9 - (k + 1) * 0.3, -0.9 - k * 0.3, false); s.box('paint', stone, u - 1, u + 1, -4, base, -0.9, 0, false); for (const e of sides) { s.beam(dark, [u + e, base + 0.95, -0.1], [u + e, base + 0.9, -0.9], 0.03); s.beam(dark, [u + e, base + 0.9, -0.9], [u + e, base - 1.74, -4.2], 0.03); for (const k of [0, 4, 8]) s.beam(dark, [u + e, base - 0.1 - k * 0.24, -1 - k * 0.3], [u + e, base + 0.82 - k * 0.24, -1 - k * 0.3], 0.025); s.lantern(u + e * 0.95, base + 2.2, -0.3, 0.1); } }
  };
  const gable = (w: number, five = false, low = false) => {
    const h = w / 2, us = row(five ? 5 : 3, five ? 2.6 : w / 3.9), holes = us.flatMap((u): Hole[] => [[u - 0.58, u + 0.58, 2.1, 4.05], [u - 0.58, u + 0.58, 5.3, 7.2]]), rise = attic - eave, up = (u: number) => eave + rise * (1 - Math.abs(u) / h);
    s.wall('brick', brick, -h, h, base, eave, holes, 0.15); s.face('brick', [[h, eave - 0.01, 0], [-h, eave - 0.01, 0], [0, attic, 0]], brick); fill(holes); skirt(-h, h); if (low) cellar(us);
    // The window with a round head in the attic, then the slanting cornice with its blocks and the two short returns.
    s.arch('paint', white, 0.62, 8.72, 9.8, -0.05); s.arch('glass', pane, 0.48, 8.86, 9.8, -0.08); s.flat('paint', white, -0.48, 0.48, 9.74, 9.83, -0.09); s.flat('paint', white, -0.03, 0.03, 8.86, 9.74, -0.09); s.box('paint', white, -0.75, 0.75, 8.57, 8.73, -0.14, 0, false); s.flat('paint', stone, -0.14, 0.14, 10.36, 10.72, -0.06);
    for (const e of sides) {
      const o = h + 0.5, lo = up(h) - (0.5 * rise) / h, q = (y: number, z: number): P3[] => (e > 0 ? [[o, lo + y, z], [0, attic + y, z]] : [[0, attic + y, z], [-o, lo + y, z]]);
      const strip = (y0: number, y1: number, z: number, k = 1) => { const [a, b] = q(y0, z), [c, d] = q(y1, z); s.face('paint', [a, b, d, c], white, k); }; strip(-0.42, 0.06, -0.5); strip(-0.85, -0.3, -0.04);
      const [a, b] = q(-0.42, -0.5), [c, d] = q(-0.42, 0); s.face('paint', [a, b, d, c], white, 0.72);
      for (let u = 0.5; u < h - 0.3; u += 0.75) { const y = up(u) - 0.42; s.face('paint', [[e * u + 0.13, y - 0.24, -0.3], [e * u - 0.13, y - 0.24, -0.3], [e * u - 0.13, y, -0.3], [e * u + 0.13, y, -0.3]], white); s.face('paint', [[e * u + 0.13, y - 0.24, -0.3], [e * u - 0.13, y - 0.24, -0.3], [e * u - 0.13, y - 0.24, 0], [e * u + 0.13, y - 0.24, 0]], white, 0.6); }
      s.box('paint', white, Math.min(e * o, e * (h - 1.5)), Math.max(e * o, e * (h - 1.5)), eave - 0.5, eave + 0.05, -0.5, 0, false); s.face('paint', [[e * o, eave + 0.05, -0.5], [e * (h - 1.5), eave + 0.05, -0.5], [e * (h - 1.5), eave + 0.35, 0], [e * o, eave + 0.35, 0]], roof);
    }
  };
  /** A roof over a wing. long: half its length, wide: half its width. */
  const top = (long: number, wide: number) => { const o = wide + 0.5, lo = attic - ((attic - eave) * o) / wide + 0.07; for (const e of sides) { s.face('paint', [[-long, lo, e * o], [long, lo, e * o], [long, attic + 0.07, 0], [-long, attic + 0.07, 0]], roof, e > 0 ? 1 : 0.94, 1.08); } s.beam(0x4a352e, [-long, attic + 0.08, 0], [long, attic + 0.08, 0], 0.11); };
  /** A window under a small gable of its own that sits on the roof. */
  const dormer = () => {
    s.flat('paint', white, -0.87, 0.87, 8.55, 10.36, 0); s.face('paint', [[1.08, 10.32, -0.14], [-1.08, 10.32, -0.14], [0, 11.08, -0.14]], white); s.arch('glass', pane, 0.5, 8.98, 9.7, -0.02, 6); s.flat('paint', white, -0.5, 0.5, 9.62, 9.71, -0.035); s.flat('paint', white, -0.03, 0.03, 8.98, 9.62, -0.035); s.box('paint', white, -0.68, 0.68, 8.87, 8.98, -0.08, 0, false);
    for (const e of sides) { s.face('paint', [[e * 0.87, 8.55, 0], [e * 0.87, 10.36, 0], [e * 0.87, 10.36, 2.6]], roof, 0.85); s.face('paint', [[e * 1.1, 10.2, -0.16], [e * 1.1, 10.34, -0.16], [e * 1.1, 10.34, 2.6], [e * 1.1, 10.2, 2.4]], white); s.face('paint', [[e * 1.12, 10.34, -0.18], [0, 11.13, -0.18], [0, 11.13, 3.85], [e * 1.12, 10.34, 2.6]], roof, 1.1); }
  };
  const W1 = -531.8, W0 = -516.7, E0 = -502.7, E1 = -494.7, mid = (W0 + E0) / 2;
  /** Several cross wings along one long house, from north to south. */
  const block = (z0: number, z1: number, west: P2[], east: P2[], ends: [boolean, boolean]) => {
    s.at(mid, (z0 + z1) / 2, 90, () => { top((z1 - z0) / 2 + 0.45, 7); });
    if (ends[0]) s.at(mid, z0, 0, () => gable(14, true)); else s.at(mid, z0, 0, () => { s.wall('brick', brick, -7, 7, 5, eave); s.face('brick', [[7, eave, 0], [-7, eave, 0], [0, attic, 0]], brick); });
    if (ends[1]) s.at(mid, z1, 180, () => gable(14, true)); else s.at(mid, z1, 180, () => { s.wall('brick', brick, -7, 7, 5, eave); s.face('brick', [[7, eave, 0], [-7, eave, 0], [0, attic, 0]], brick); });
    for (const [list, x0, x1, look] of [[west, W0, W1, 270], [east, E0, E1, 90]] as [P2[], number, number, number][]) {
      const d = Math.abs(x1 - x0); let z = z0;
      for (const [a, b] of [...list, [z1, z1] as P2]) {
        // Towards the lake the ground is lower and shows the cellar. At the south end the hill stands higher than a door would.
        const west = look === 270, low = !west && z < 285;
        if (a - z > 1) { s.at(x0, (z + a) / 2, look, () => side(a - z, a - z > 8 && !(west && z > 315), low)); s.at(x0 - Math.sign(x1 - x0) * 1.15, (z + a) / 2, look, () => { for (const u of row(Math.max(1, Math.floor((a - z) / 5.4)), 5)) s.at(u, 0, 0, dormer); }); } z = b; if (a === b) continue;
        // The windows of a wing stand in pairs, counted from its gable. Between them two more look out of the roof.
        s.at(x1, (a + b) / 2, look, () => gable(b - a, false, low));
        for (const [v, turn, e] of [[a, 0, west ? -1 : 1], [b, 180, west ? 1 : -1]]) { s.at((x0 + x1) / 2, v, turn, () => side(d, false, low, (west ? [2.2, 4.1, 7.5, 9.4, 12.7] : [2.2, 4.1]).map((u) => e * (d / 2 - u)))); if (west) for (const u of [5.8, 11.1]) s.at(x1 + u, v + (turn ? -1.15 : 1.15), turn, dormer); }
        s.at((x1 + mid) / 2, (a + b) / 2, 0, () => top(Math.abs(x1 - mid) / 2 + 0.45, (b - a) / 2));
      }
    }
    for (const z of [z0 + (z1 - z0) * 0.31, z0 + (z1 - z0) * 0.72]) { s.box('brick', brick, mid + 2, mid + 3.3, 10, 14.3, z - 0.5, z + 0.5, true, false); s.box('paint', stone, mid + 1.9, mid + 3.4, 14.3, 14.5, z - 0.6, z + 0.6); }
  };
  s.building([-517, 124],() => block(89.1, 184.8, [[104.3, 118.8], [130.4, 145.5], [156.6, 171.5]], [[104.5, 119.1], [156.6, 171.8]], [true, false]));
  s.building([-522, 263], () => block(244, 332.7, [[255.3, 270.3], [281.6, 295.2], [304.9, 320.5]], [[255.3, 270.5], [281.5, 293.5], [304.4, 319.9]], [false, true]));
  // The mess hall in the middle: brick towards the hill, white wood with two porches towards the street.
  s.building([-518, 214],() => {
    const zc = 214.4, len = 59.2, h = 5.7, us = row(4, 12.4).flatMap((u) => row(3, 1.55).map((v) => u + v)), holes = us.map((u): Hole => [u - 0.55, u + 0.55, 2.4, 4.2]);
    s.at(W1, zc, 270, () => { s.wall('brick', brick, -len / 2, len / 2, base, h, holes, 0.15); fill(holes); s.box('paint', 0xc2beb1, -len / 2, len / 2, -4, base, -0.05, 0, false); s.box('paint', stone, -len / 2, len / 2, h, h + 0.18, -0.08, 0.4); s.door(0, base, 1.8, 2.2, 0xd8d7cf); });
    s.at(E1, zc, 90, () => {
      const wins = row(18, 3.2).filter((_, i) => i !== 4 && i !== 13).map((u): Hole => [u - 0.75, u + 0.75, 2, 4.4]); s.wall('paint', 0xdddcd3, -len / 2, len / 2, base, h, wins, 0.12); for (const w of wins) { s.sash(w, false, 0.12, white); s.flat('paint', white, (w[0] + w[1]) / 2 - 0.03, (w[0] + w[1]) / 2 + 0.03, w[2], w[3], 0.06); }
      s.box('paint', 0xc2beb1, -len / 2, len / 2, -4, base, -0.05, 0, false); s.box('paint', white, -len / 2, len / 2, h - 0.1, h + 0.3, -0.35, 0.3); s.box('paint', white, -len / 2, len / 2, h - 0.6, h - 0.45, -0.08, 0, false); for (const u of row(19, 3.2)) s.box('paint', white, u - 0.2, u + 0.2, base, h - 0.5, -0.12, 0, false, false);
      for (const u of [row(18, 3.2)[4], row(18, 3.2)[13]]) { s.box('paint', stone, u - 1.7, u + 1.7, base, 4.6, -0.3, 0, false); s.face('paint', [[u + 2, 4.6, -0.4], [u - 2, 4.6, -0.4], [u, 5.75, -0.4]], stone); for (const e of sides) s.face('paint', [[u + e * 2, 4.6, -0.4], [u, 5.75, -0.4], [u, 5.75, 0], [u + e * 2, 4.6, 0]], stone, 0.9); s.door(u, base, 1.7, 2.6, 0x5c6b62, -0.33); for (const e of sides) s.lantern(u + e * 1.35, 3.8, -0.6, 0.12); for (let k = 0; k < 6; k++) s.box('paint', stone, u - 1.7, u + 1.7, -4, base - k * 0.3, -0.7 - k * 0.32, -0.35 - k * 0.32, false); }
    });
    for (const [z, look] of [[184.8, 0], [244, 180]]) { for (const [a, b] of [[W1, W0], [E0, E1]]) s.at((a + b) / 2, z, look, () => s.wall('brick', brick, (a - b) / 2, (b - a) / 2, -4, h)); }
    s.face('paint', [[W1, h, 244], [E1, h, 244], [E1, h, 184.8], [W1, h, 184.8]], 0x8f8d86); for (const v of row(3, 15)) { s.box('paint', 0xb1b1aa, mid - 1.6, mid + 1.6, h, h + 1.5, zc + v - 1.2, zc + v + 1.2); } s.box('brick', brick, mid - 6, mid - 4, h, h + 3.2, zc - 20, zc - 18.6, true, false); s.box('paint', stone, mid - 6.1, mid - 3.9, h + 3.2, h + 3.4, zc - 20.1, zc - 18.5);
  });
}

/** The fire house. Hoses were hung up to dry in its tower, and its loudspeakers played the calls of the day for the whole base. */
function firehouse(s: Site) {
  const X0 = -443.7, X1 = -410.7, Z0 = 52.2, Z1 = 73.7, h = 8.5, trim = 0xa9a498;
  const cap = (x0: number, x1: number, z0: number, z1: number, y: number) => { s.face('paint', [[x0, y - 0.35, z1], [x1, y - 0.35, z1], [x1, y - 0.35, z0], [x0, y - 0.35, z0]], 0x8f8d86); for (const [a, b, c, d] of [[x0 - 0.06, x1 + 0.06, z0 - 0.06, z0 + 0.35], [x0 - 0.06, x1 + 0.06, z1 - 0.35, z1 + 0.06], [x0 - 0.06, x0 + 0.35, z0, z1], [x1 - 0.35, x1 + 0.06, z0, z1]]) s.box('paint', trim, a, b, y - 0.4, y + 0.13, c, d); };
  const roll = ([a, b, p, q]: Hole) => { s.flat('paint', cream, a, b, p - 2, q, 0.2); for (let k = 1; k < 7; k++) { const y = mix(p, q, k / 7); s.flat('paint', 0xb9b29c, a, b, y - 0.02, y + 0.02, 0.19); } for (const u of row(7, (b - a) / 7.4)) s.flat('glass', pane, (a + b) / 2 + u - 0.27, (a + b) / 2 + u + 0.27, mix(p, q, 3.15 / 7), mix(p, q, 3.85 / 7), 0.185); };
  const triple = (h_: Hole) => { s.steel(h_, 3, 1, 3, 0xcfcfc8, 0.16); s.box('paint', stone, h_[0] - 0.1, h_[1] + 0.1, h_[2] - 0.17, h_[2], -0.08, 0.1, false); };
  /** Tall windows whose lower part was boarded up long ago. */
  const boarded = (h_: Hole, units = 1) => { const m = mix(h_[2], h_[3], 0.52); s.flat('paint', cream, h_[0], h_[1], h_[2], m, 0.12); s.steel([h_[0], h_[1], m, h_[3]], units, 3, 2, 0xcfcfc8, 0.16); s.box('paint', stone, h_[0] - 0.08, h_[1] + 0.08, h_[2] - 0.15, h_[2], -0.08, 0.1, false); };
  s.at((X0 + X1) / 2, Z0, 0, () => {
    const us = row(5, 6.35), doors = us.map((u): Hole => [u - 2.6, u + 2.6, 0, 3.75]), wins = us.map((u): Hole => [u - 1.6, u + 1.6, 5.55, 6.95]); s.wall('brick', brick, -16.5, 16.5, 0, h, [...doors, ...wins], 0.22); doors.forEach(roll); wins.forEach(triple); s.flat('brick', brick, -16.5, 16.5, -2.5, 0, 0.21, 0.7);
    for (const u of row(4, 6.35)) { s.box('paint', 0x4c4a47, u - 0.07, u + 0.07, 0, 8.1, -0.16, 0, false, false); s.lantern(u, 4.4, -0.35); } s.flat('paint', stone, -0.7, 0.7, 4.2, 4.65, -0.02); s.say('18', 0, 4.27, 0.3, -0.04, 0x33302c);
  });
  s.at(X0, (Z0 + Z1) / 2, 270, () => { const low = ([[7, 3.4], [2.6, 1.5], [-0.6, 1.5], [-4.6, 2.8]] as P2[]).map(([u, w]): Hole => [u - w / 2, u + w / 2, 1.2, 3.5]), up = row(5, 4).map((u): Hole => [u - 0.75, u + 0.75, 5.55, 6.95]); s.wall('brick', brick, -10.75, 10.75, -2.5, h, [...low, ...up], 0.2); low.forEach((q, i) => boarded(q, i % 3 ? 1 : 2)); for (const q of up) { s.steel(q, 1, 1, 3, 0xcfcfc8, 0.16); s.box('paint', stone, q[0] - 0.08, q[1] + 0.08, q[2] - 0.17, q[2], -0.08, 0.1, false); } });
  s.at((X0 + X1) / 2, Z1, 180, () => { const low = [-14, -10.8, -7.6, 8, 10.7].map((u): Hole => [u - 1.1, u + 1.1, 1.2, 3.1]), up = [-12.6, -4.6, 9.4].map((u): Hole => [u - 1.7, u + 1.7, 5.4, 6.9]); s.wall('brick', brick, -16.5, 16.5, -2.5, h, [...low, ...up], 0.2); low.forEach((q) => boarded(q)); up.forEach(triple); for (const u of [-2.6, 14.4]) { s.door(u, 0.1, 1.7, 2.3, 0x6f7a72); s.lantern(u, 3.1, -0.5); } s.box('paint', white, -16.5, 0.3, 3.5, 3.76, -1.5, 0); s.box('paint', white, 12.4, 16.5, 3.5, 3.76, -2, 0); for (const u of [12.7, 13.2]) s.beam(0xcfcfc8, [u, -1.5, -1.85], [u, 3.5, -1.85], 0.06); });
  s.at(X1, (Z0 + Z1) / 2, 90, () => { s.wall('brick', brick, -10.75, 10.75, -2.5, h); for (const u of [-7, 7.8]) { const q: Hole = [u - 1.2, u + 1.2, 5.55, 6.95]; s.flat('glass', pane, q[0], q[1], q[2], q[3], -0.02); s.lines(0xcfcfc8, q[0], q[1], q[2], q[3], -0.03, 3, 3, 0.07); } });
  cap(X0, X1, Z0, Z1, h);
  // The low part to the east.
  s.at(-405.65, 55.6, 0, () => { const d: Hole = [-1.9, 1.9, 0, 3.4]; s.wall('brick', brick, -5.05, 5.05, -2.5, 4.9, [d], 0.22); roll(d); s.lantern(0, 4.1, -0.35); }); s.at(-400.6, 62.65, 90, () => s.wall('brick', brick, -7.05, 7.05, -2.5, 4.9)); s.at(-405.65, 69.7, 180, () => { const w = [-2.6, 1.4].map((u): Hole => [u - 1.2, u + 1.2, 1.2, 3.1]); s.wall('brick', brick, -5.05, 5.05, -2.5, 4.9, w, 0.2); w.forEach((q) => boarded(q)); }); cap(-410.7, -400.6, 55.6, 69.7, 4.9);
  // The tower.
  const tx = -430, tz = 71.7, r = 2.5, top = 18.4;
  for (const look of [0, 90, 180, 270]) s.at(tx, tz, look, () => s.at(0, -r, 0, () => {
    const holes = look === 180 ? [5.2, 8.6, 12, 15.2].map((y): Hole => [-0.65, 0.65, y, y + 2]) : []; s.wall('brick', brick, -r, r, look ? -2.5 : 4, top, holes, 0.45); for (const q of holes) { s.flat('paint', 0x17181a, q[0], q[1], q[2], q[3], 0.44); s.box('paint', stone, q[0] - 0.1, q[1] + 0.1, q[2] - 0.16, q[2], -0.08, 0.1, false); s.beam(0x8d8a80, [-0.65, q[2] + 1, 0.1], [0.65, q[2] + 1, 0.1], 0.03); }
    s.box('paint', trim, -r - 0.07, r + 0.07, top, top + 0.17, -0.07, 0.4); for (const x of [-0.75]) { const y = top + 1.5, q = (k: number, a: number, z: number): P3 => [x + Math.cos((a * tau) / 6) * k, y + Math.sin((a * tau) / 6) * k, z]; for (let a = 0; a < 6; a++) s.face('paint', [q(0.09, a, 1.6), q(0.09, a + 1, 1.6), q(0.36, a + 1, 0.8), q(0.36, a, 0.8)], 0x8a8d8c); }
  }));
  s.face('paint', [[tx - r, top, tz + r], [tx + r, top, tz + r], [tx + r, top, tz - r], [tx - r, top, tz - r]], 0x77756e); s.beam(0x8a8d8c, [tx, top, tz], [tx, top + 5.4, tz], 0.05); s.beam(0x8a8d8c, [tx - 0.7, top + 4, tz], [tx + 0.7, top + 4, tz], 0.03); s.box('paint', 0x6f7271, tx - 0.5, tx + 0.5, top, top + 1.1, tz - 0.5, tz + 0.5);
  s.box('lamp', 0xff5a3c, tx - 0.09, tx + 0.09, top + 5.4, top + 5.65, tz - 0.09, tz + 0.09);
}

/** Building 30: two houses of brick for the officers, with a white hangar between them. */
function offices(s: Site) {
  const h = 9.7, base = 1.6, zc = -38.5, len = 61.6;
  const pairs = (us: number[]): Hole[] => us.flatMap((u): Hole[] => sides.flatMap((e): Hole[] => [[u + e * 0.68 - 0.55, u + e * 0.68 + 0.55, 2.5, 4.5], [u + e * 0.68 - 0.55, u + e * 0.68 + 0.55, 6.1, 8.1]]));
  /** A window of the cellar in the pale base. */
  const cellar = (u: number, z = -0.1) => { s.flat('paint', cream, u - 0.6, u + 0.6, 0.28, 1.36, z); s.flat('glass', pane, u - 0.5, u + 0.5, 0.4, 0.74, z - 0.015); s.flat('glass', pane, u - 0.5, u + 0.5, 0.82, 1.26, z - 0.015); s.flat('paint', stone, u - 0.66, u + 0.66, 0.18, 0.28, z - 0.03); };
  const front = (l: number, us: number[], gap = 0) => { const holes = pairs(us); s.wall('brick', brick, -l / 2, l / 2, base, h, gap ? [...holes, [-gap, gap, base, h]] : holes, 0.15); for (const q of holes) s.sash(q, false, 0.15, cream); for (const u of us) for (const e of sides) cellar(u + e * 0.68); s.box('paint', 0xd5cfbb, -l / 2, l / 2, -3, base, -0.09, 0, false); s.box('paint', 0xc9c3b0, -l / 2, l / 2, h, h + 0.2, -0.1, 0.4); s.flat('brick', brick, -l / 2, l / 2, h - 0.62, h - 0.56, -0.01, 0.6); };
  s.at(-411.4, zc, 270, () => {
    front(len, sides.flatMap((e) => row(5, 4.8).map((u) => e * 18.4 + u)), 6.3);
    // On both sides of the entrance the brick steps forward and rises above the roof, with one narrow row of windows and two grooves.
    for (const e of sides) s.at(e * 4.3, -0.45, 0, () => {
      const u = e * 0.35, top = h + 0.55, q: Hole[] = [[u - 0.5, u + 0.5, 2.5, 4.5], [u - 0.5, u + 0.5, 6.1, 8.1]]; s.wall('brick', brick, -2, 2, base, h - 0.1, q, 0.2); for (const w of q) s.sash(w, false, 0.18, cream); s.box('brick', brick, -2, 2, h - 0.1, top, 0, 1.3, true, false); s.box('paint', 0xc9c3b0, -2.05, 2.05, top, top + 0.42, -0.06, 1.36);
      for (const x of [-2, 2]) s.face('brick', [[x, base, 0.45], [x, base, 0], [x, h, 0], [x, h, 0.45]], brick); for (const x of [e * -1.05, e * 1.72]) s.flat('brick', brick, x - 0.07, x + 0.07, base, top, -0.012, 0.35); s.box('paint', 0xd5cfbb, -2.03, 2.03, -3, base, -0.06, 0.45, false); cellar(u, -0.07);
    });
    // Between them pale stone with upright flutes, and a flat roof of metal with round corners over the door.
    const top = h + 0.8, lines = 0xa9a28e; s.box('paint', 0xdcd6c4, -2.3, 2.3, base - 0.2, top, -0.08, 1.2); for (let y = 5.5; y < top; y += 0.86) s.flat('paint', 0xbdb6a3, -2.3, 2.3, y - 0.015, y + 0.015, -0.085);
    for (const [u, y0, y1] of [...row(5, 0.17).flatMap((u) => [[u, 8.45, top], [u, 4.7, 5.8]]), ...sides.flatMap((e) => [1.62, 1.8, 1.98].map((u) => [e * u, base, top]))]) { s.flat('paint', lines, u - 0.045, u + 0.045, y0, y1, -0.095); s.flat('paint', 0xefe9d8, u + 0.045, u + 0.09, y0, y1, -0.095); }
    s.flat('glass', pane, -1.2, 1.2, 6, 8.25, -0.1); for (const [a, b, y0, y1] of [[-1.28, -1.17, 5.95, 8.32], [1.17, 1.28, 5.95, 8.32], [-0.45, -0.35, 6, 8.25], [0.35, 0.45, 6, 8.25], [-1.2, 1.2, 5.95, 6.08], [-1.2, 1.2, 6.76, 6.86], [-1.2, 1.2, 8.2, 8.32]]) s.flat('paint', 0xeceae2, a, b, y0, y1, -0.13); s.box('paint', stone, -1.4, 1.4, 5.82, 5.95, -0.24, -0.08, false);
    s.flat('paint', 0x2f2b27, -1.3, 1.3, base, 4.05, -0.1); for (const e of sides) { s.flat('glass', pane, e * 0.62 - 0.5, e * 0.62 + 0.5, base + 0.12, 3.62, -0.13); s.beam(0xc9ccca, [e * 0.2, base + 0.85, -0.2], [e * 0.2, base + 1.35, -0.2], 0.025); } s.flat('glass', pane, -1.12, 1.12, 3.72, 3.98, -0.13);
    const rim: P2[] = [[2.75, -0.08], ...Array.from({ length: 5 }, (_, i): P2 => { const a = (i / 8) * Math.PI; return [2 + Math.cos(a) * 0.75, -1.3 - Math.sin(a) * 0.75]; })], roofLine: P2[] = [...rim, ...rim.map(([x, z]): P2 => [-x, z]).reverse()], [low, high] = [4.22, 4.56];
    s.face('paint', roofLine.map(([x, z]): P3 => [x, high, z]), 0xa9aba7); s.face('paint', roofLine.map(([x, z]): P3 => [x, low, z]).reverse(), 0xd9d5c6, 0.8); for (let i = 1; i < roofLine.length; i++) { const [[a, b], [c, d]] = [roofLine[i - 1], roofLine[i]]; for (const [y0, y1, k] of [[low, low + 0.1, 0.8], [low + 0.1, high - 0.05, 1], [high - 0.05, high, 1.25]]) s.face('paint', [[a, y0, b], [c, y0, d], [c, y1, d], [a, y1, b]], 0xb4b8b6, k); }
    for (const u of row(4, 1.05)) s.face('paint', [[u - 0.03, low - 0.004, -0.1], [u + 0.03, low - 0.004, -0.1], [u + 0.03, low - 0.004, -2], [u - 0.03, low - 0.004, -2]], 0x8d8a7e); s.box('lamp', 0xffe7bd, -0.8, 0.8, low - 0.06, low - 0.01, -1.15, -0.85);
    s.say('ADMINISTRATION', 0, high + 0.03, 0.41, -1.97, 0x2b2f32, 1.32, 0.58, 2); s.say('ADMINISTRATION', 0, high + 0.03, 0.41, -2, 0xf1f1ec, 1.32, 0.58, 0.9);
    // The steps, between walls that slope down to two posts with tall lanterns.
    for (let k = 0; k < 8; k++) s.box('paint', stone, -2.1, 2.1, -3, base - 0.05 - k * 0.2, -1.9 - (k + 1) * 0.32, -1.9 - k * 0.32, false); s.box('paint', stone, -2.1, 2.1, -3, base, -1.9, 0, false);
    for (const e of sides) {
      const a = e > 0 ? 2.1 : -2.55, b = a + 0.45, wall = 0xc4bda9, y = base + 0.95; s.box('paint', wall, a, b, -3, y, -1.9, -0.45); for (const x of [a, b]) s.face('paint', [[x, -3, -1.9], [x, -3, -4.5], [x, 0.75, -4.5], [x, y, -1.9]], wall, 0.9); s.face('paint', [[a, 0.75, -4.5], [b, 0.75, -4.5], [b, y, -1.9], [a, y, -1.9]], wall, 1.08);
      const x = (a + b) / 2, z = -4.75; s.box('paint', wall, x - 0.33, x + 0.33, -3, 0.95, z - 0.33, z + 0.33); s.box('paint', 0x6d6a5e, x - 0.07, x + 0.07, 0.95, 1.5, z - 0.07, z + 0.07, true, false); s.box('lamp', 0xffe7bd, x - 0.15, x + 0.15, 1.5, 2.2, z - 0.15, z + 0.15); s.turned(0x6d6a5e, [[0.27, 2.2], [0.16, 2.32], [0, 2.42]], x, z, 4);
    }
  });
  s.at(-336.2, zc, 90, () => front(len, row(12, 5)));
  for (const [z, look] of [[-69.3, 0], [-7.7, 180]]) { s.at(-404.45, z, look, () => front(13.9, row(3, 4.3))); s.at(-349.95, z, look, () => front(27.5, row(5, 5.2)));
    s.at(-380.6, z + (look ? -0.6 : 0.6), look, () => {
      const W = 16.9, peak = 10.9, side_ = 8.6; for (let i = 0; i < 6; i++) { const w = (2 * W) / 6, a = -W + i * w, zz = i % 2 ? 0.45 : 0.15; s.flat('paint', 0xb5b8b4, a, a + w, -3, 1.3, zz); s.steel([a, a + w, 1.3, 6.6], 4, 1, 6, 0xc7c9c4, zz + 0.05); if (i) s.face('paint', [[a, -3, 0.15], [a, -3, 0.45], [a, 6.6, 0.45], [a, 6.6, 0.15]], 0x3c3f3e); }
      for (const e of sides) s.face('brick', [[e * W, -3, -0.6], [e * W, -3, 0.5], [e * W, h, 0.5], [e * W, h, -0.6]], brick, 0.8);
      s.face('paint', [[W, 6.5, 0], [-W, 6.5, 0], [-W, side_, 0], [0, peak, 0], [W, side_, 0]], 0xdcdbd4); s.lines(0xb7b6ad, -W, W, 6.6, side_, -0.012, 28, 2, 0.035); for (const e of sides) s.beam(0x8d8f8a, [e * W, side_, -0.1], [0, peak, -0.1], 0.14); s.flat('paint', 0x5d605f, -W, W, 6.42, 6.56, -0.02); for (const u of [-8, 8]) s.box('lamp', 0xffe7bd, u - 0.2, u + 0.2, 6.9, 7.2, -0.35, -0.02);
    }); }
  for (const e of sides) s.face('paint', [[-380.6, 10.9, -8.4], [-380.6, 10.9, -68.7], [-380.6 + e * 16.9, 8.6, -68.7], [-380.6 + e * 16.9, 8.6, -8.4]], 0x9f9d95, e > 0 ? 1 : 0.94);
  for (const [a, b] of [[-411.4, -397.5], [-363.7, -336.2]]) { s.face('paint', [[a, h - 0.2, -7.7], [b, h - 0.2, -7.7], [b, h - 0.2, -69.3], [a, h - 0.2, -69.3]], 0x8f8d86); s.box('brick', brick, (a + b) / 2 - 2, (a + b) / 2 + 2, h - 0.2, h + 2.6, zc - 3, zc + 3, true, false); s.box('paint', stone, (a + b) / 2 - 2.1, (a + b) / 2 + 2.1, h + 2.6, h + 2.8, zc - 3.1, zc + 3.1); }
  for (const [x, look] of [[-397.5, 90], [-363.7, 270]]) s.at(x, zc, look, () => s.wall('brick', brick, -len / 2, len / 2, 8, h + 0.1));
}
function station() {
  const s = new Site(YARD);
  barracks(s); s.building([-430, 54], () => firehouse(s)); s.building([-411, -38], () => offices(s));
  return s.meshes();
}

// ---------------------------------------------------------------- People who stay for a while

/** Where somebody stands, to which bearing they look, what they do, how high above the ground, and whether they go home at night. */
type Stay = [x: number, z: number, look: number, ways: Doing[], up?: number, day?: boolean];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }
function folk(mid: P2, stays: Stay[], far = 110) {
  return (o: THREE.Object3D, _time: number, night: number, _x: number, _z: number, world: World) => {
    o.userData.night = night; if (o.userData.world === world) return false;
    o.userData.world = world; const mine: World['bystanders'][number] = { x: 0, z: 0, bodies: [] }, all: One[] = []; world.bystanders.push(mine);
    mine.show = (dt, { crowd, chill }, me) => {
      const mx = me.x - o.position.x + mid[0], mz = me.z - o.position.z + mid[1], dusk = o.userData.night as number; mine.bodies.length = 0; mine.x = me.x; mine.z = me.z; if (!crowd.cast.length || Math.hypot(mx - mid[0], mz - mid[1]) > far + 80) return;
      if (!all.length) stays.forEach((stay, i) => { const act = new Act(hash(i, 21)); act.to(stay[3][0], hash(i, 22)); all.push({ stay, dress: unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill), act, next: 3 + 9 * hash(i, 23), look: 0, aim: 0 }); });
      for (const q of all) {
        const [x, z, look, ways, up = 0, day] = q.stay, away = Math.hypot(x - mx, z - mz); if (away > far || (day && dusk > 0.6)) continue;
        q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - 0.5) * 1.2; } q.look += clamp((q.aim - q.look) * 3, -2, 2) * Math.min(dt, 0.1);
        const u = o.position.x + x - mid[0], v = o.position.z + z - mid[1]; if (away < 6) mine.bodies.push(u, v, 0.26); crowd.put(q.dress, q.act, u, world.land(u, v) + 0.05 + up, v, look * rad, away, q.look, day ? 0 : HOLDS[q.act.doing] ?? 0, 0, 0, undefined, 0);
      }
    };
    return false;
  };
}
/** One piece, drawn like a building, for things that come in numbers. */
const single = (draw: (s: Site) => void) => { const s = new Site([0, 0]); s.building([0, 0], () => draw(s)); return (s.meshes().getObjectByName('paint') as THREE.Mesh).geometry; };
const cloth = () => carried(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }));

// ---------------------------------------------------------------- Kite Hill

const HILL: P2 = [522, 26], LINE = 46;
/** Who flies what: where they stand, which kind, its colour, how long the string is and how far to the side it pulls. */
const KITES: { at: P2; kind: 0 | 1; colour: number; size: number; aside: number; high: number }[] = [
  { at: [509, 14], kind: 0, colour: 0xe8412f, size: 1.15, aside: -10, high: 47 }, { at: [523, 20], kind: 1, colour: 0xf4b81f, size: 0.92, aside: 6, high: 56 }, { at: [536, 13], kind: 0, colour: 0x2f7fd6, size: 0.86, aside: -20, high: 41 }, { at: [541, 33], kind: 1, colour: 0x38a85a, size: 1.05, aside: 14, high: 45 },
  { at: [512, 37], kind: 0, colour: 0x8a3fb8, size: 1.3, aside: 2, high: 60 }, { at: [528, 47], kind: 0, colour: 0xf07a1c, size: 0.95, aside: 24, high: 50 }, { at: [499, 27], kind: 1, colour: 0xd9327f, size: 1.12, aside: -28, high: 52 },
];
const WIND = 48;
const flying: Stay[] = KITES.map((k): Stay => [k.at[0], k.at[1], WIND + k.aside, ['snap'], 0, true]);
const RUGS: [number, number, number, number][] = [[517, 30, 20, 0xb8433a], [532, 26, 75, 0x3c6f8f], [505, 42, -35, 0xd0a942]];
/** Cool boxes: where, and their colour. */
const COOL: [number, number, number][] = [[518.4, 30.9, 0x2f6f9f], [531.1, 27.2, 0xc9402f], [506, 41.4, 0x3f7d4e]];
/** Everybody goes home when it gets dark, and takes rugs and boxes along. */
const resting = ([
  [516.6, 30.3, 70, ['sitTalk', 'sit']], [517.6, 29.5, 95, ['sit', 'sitTalk']], [531.8, 26.4, 60, ['sit', 'sitTalk']], [532.5, 25.4, 110, ['sitCup', 'sit']], [505, 42.2, 80, ['sitTalk', 'sit']], [521.4, 23.4, 60, ['standL', 'hip']], [510.6, 16.4, 40, ['hip', 'standR']], [530.4, 45, 65, ['folded', 'standL']], [526, 32, 95, ['snap', 'hip']], [527, 32.8, 70, ['pockets', 'standL']],
] as [number, number, number, Doing[]][]).map(([x, z, look, ways]): Stay => [x, z, look, ways, 0, true]);
/** The sail stands across the string, its nose up. */
const kite = (kind: number) => single((s) => {
  const w = 0xffffff, pale = 0xb9b9b9, deep = 0x8c8c8c, back = -0.18;
  if (kind) { const top: P3 = [0, 1.1, 0.12], low: P3 = [0, -1.75, 0.05], l: P3 = [-1.15, 0.3, back], r: P3 = [1.15, 0.3, back], m: P3 = [0, 0.3, 0]; s.face('paint', [top, l, m], w); s.face('paint', [top, m, r], deep); s.face('paint', [l, low, m], deep); s.face('paint', [m, low, r], w); s.beam(deep, l, r, 0.02); s.beam(deep, top, low, 0.02); }
  else { const nose: P3 = [0, 1, 0.15], keel: P3 = [0, -0.75, 0]; for (const e of sides) { const tip: P3 = [e * 2.1, -0.85, -0.42], a: P3 = [e * 0.75, 0.34, -0.06], b: P3 = [e * 0.7, -0.75, -0.12], c: P3 = [e * 1.35, -0.2, -0.24], d: P3 = [e * 1.3, -0.68, -0.26]; s.face('paint', [nose, a, b, keel], w); s.face('paint', [a, c, d, b], deep); s.face('paint', [c, tip, d], w); s.beam(deep, nose, tip, 0.022); } s.face('paint', [[0, 0.75, 0.1], [0, -0.5, 0], [0, -0.1, 0.62]], pale); }
  // Tails: ribbons that wave behind.
  for (const [x, long, phase] of kind ? [[0, 5.2, 0]] : [[-0.6, 3.6, 0], [0.6, 3.6, 2]]) { const p = (i: number, e: number): P3 => { const k = i / 12, y = kind ? -1.75 : -0.75; return [x + Math.sin(k * 9 + phase) * 0.28 * k + e * 0.075, y - k * long * 0.72 + Math.cos(k * 8 + phase) * 0.14 * k, -0.05 - k * long * 0.66]; }; for (let i = 0; i < 12; i++) s.face('paint', [p(i, -1), p(i, 1), p(i + 1, 1), p(i + 1, -1)], i % 2 ? deep : w); }
});
/** From the kite to the hand at +z. Finer than a pixel it would break into dots, so it is pale like the sky and grows wider with the distance from the hand. */
const string = () => single((s) => {
  const p = (k: number): P3 => [0, -Math.sin((k / 8) * Math.PI) * 0.9, mix(0.5, LINE, k / 8)], wide = (k: number) => mix(0.045, 0.016, k / 8);
  for (let i = 0; i < 8; i++) { const [, y, z] = p(i), [, v, w] = p(i + 1), t = wide(i), q = wide(i + 1); s.face('paint', [[-t, y, z], [t, y, z], [q, v, w], [-q, v, w]], 0xffffff); s.face('paint', [[0, y - t, z], [0, y + t, z], [0, v + q, w], [0, v - q, w]], 0xffffff); }
});
function hill() {
  const o = new THREE.Group(), s = new Site(HILL);
  // A bench on each side of the top.
  for (const [x, z, look] of [[523.5, 35.5, 90], [513, 24, 60]]) s.building([x, z], () => s.at(x, z, look, () => { for (const y of [0, 1, 2]) s.box('paint', 0x8c6a4b, -0.9, 0.9, 0.44, 0.49, -0.45 + y * 0.16, -0.31 + y * 0.16); for (const y of [0.62, 0.8]) s.box('paint', 0x8c6a4b, -0.9, 0.9, y, y + 0.13, 0.06, 0.1); for (const e of sides) { s.box('paint', 0x3b3f41, e * 0.7 - 0.04, e * 0.7 + 0.04, -0.4, 0.44, -0.4, 0.04); s.beam(0x3b3f41, [e * 0.7, 0.4, 0.06], [e * 0.7, 0.95, 0.14], 0.035); } }));
  o.add(...s.meshes().children); o.userData.feet = s.feet; o.userData.down = s.feet.map(() => 0);
  // What people have carried up: rugs that follow the ground, and boxes on them. over: how high each corner is above the grass.
  const n = 6, pos: number[] = [], col: number[] = [], idx: number[] = [], over: number[] = [], hue = new THREE.Color();
  RUGS.forEach(([x, z, turn, c], k) => { const a = turn * rad; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = (i / n - 0.5) * 2.3, v = (j / n - 0.5) * 1.8; pos.push(x - HILL[0] + u * Math.cos(a) - v * Math.sin(a), 0.04, z - HILL[1] + u * Math.sin(a) + v * Math.cos(a)); over.push(0.05); hue.set((i + j) % 2 ? c : 0xe6dfcd); col.push(hue.r, hue.g, hue.b); if (i < n && j < n) { const q = k * (n + 1) ** 2 + j * (n + 1) + i; idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); } } });
  const slab = (x: number, z: number, turn: number, w: number, d: number, y0: number, y1: number, c: number) => {
    const at = (i: number): P2 => { const u = (i === 1 || i === 2 ? w : -w) / 2, v = (i > 1 ? d : -d) / 2; return [x - HILL[0] + u * Math.cos(turn) - v * Math.sin(turn), z - HILL[1] + u * Math.sin(turn) + v * Math.cos(turn)]; }; hue.set(c);
    for (const q of [...[0, 1, 2, 3].map((i): [number, number][] => [[i, y0], [i, y1], [(i + 1) % 4, y1], [(i + 1) % 4, y0]]), [0, 3, 2, 1].map((i): [number, number] => [i, y1])]) { const o = pos.length / 3; for (const [i, y] of q) { const [u, v] = at(i); pos.push(u, y, v); over.push(y); col.push(hue.r, hue.g, hue.b); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  };
  for (const [x, z, c] of COOL) { slab(x, z, x * 0.12, 0.54, 0.34, 0, 0.32, c); slab(x, z, x * 0.12, 0.58, 0.38, 0.32, 0.4, 0xe9e8e2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.userData.over = over; const rugs = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })); rugs.name = 'rugs'; rugs.receiveShadow = true; o.add(rugs);
  const m = cloth(), many = [kite(0), kite(1), string()].map((g, k) => new Many(k < 2 ? g.scale(1.4, 1.4, 1.4) : g, m, KITES.length, k < 2, true, undefined, true)); for (const q of many) o.add(q.mesh); o.userData.many = many; o.userData.hands = KITES.map(() => 0); return o;
}
/** Light shines through the cloth, so it is brighter than anything solid. */
const tones = KITES.map((k) => new THREE.Color(k.colour).multiplyScalar(3)), thread = new THREE.Color(0xb9c3cb);
function fly(o: THREE.Object3D, time: number, night: number) {
  const many = o.userData.many as Many[], hands = o.userData.hands as number[]; for (const m of many) m.n = 0; o.getObjectByName('rugs')!.visible = night < 0.6;
  if (night < 0.6) KITES.forEach((k, i) => {
    // The whole thing swings about the hand of the one who holds it.
    const t = time + i * 7.3, side = (WIND + k.aside + 7 * Math.sin(t * 0.23) + 3 * Math.sin(t * 0.61)) * rad, up = (k.high + 5 * Math.sin(t * 0.31 + 1) + 1.5 * Math.sin(t * 1.3)) * rad, long = LINE * k.size;
    const dx = Math.sin(side), dz = -Math.cos(side), hx = k.at[0] - HILL[0] + dx * 0.42, hz = k.at[1] - HILL[1] + dz * 0.42, yaw = -Math.atan2(-dx, -dz);
    for (const [m, c] of [[many[k.kind], tones[i]], [many[2], thread]] as const) { const j = m.add(hx + dx * Math.cos(up) * long, hands[i] + 1.5 + Math.sin(up) * long, hz + dz * Math.cos(up) * long, yaw, up, k.size, 0.22 * Math.sin(t * 0.9) + 0.06 * Math.sin(t * 3.7)); m.tint(j, c); m.follow(j, k, yaw, m === many[2] ? 1 : 0); }
  });
  for (const m of many) m.done();
}
function lay(o: THREE.Object3D, land: Land) {
  settle(o, land); const at = (x: number, z: number) => land(o.position.x + x, o.position.z + z);
  KITES.forEach((k, i) => { const y = at(k.at[0] - HILL[0], k.at[1] - HILL[1]); if (y !== null) (o.userData.hands as number[])[i] = y - o.position.y; });
  const g = (o.getObjectByName('rugs') as THREE.Mesh).geometry, p = g.attributes.position as THREE.BufferAttribute, over = g.userData.over as number[]; for (let i = 0; i < p.count; i++) { const y = at(p.getX(i), p.getZ(i)); if (y !== null) p.setY(i, y - o.position.y + over[i]); } p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
}

// ---------------------------------------------------------------- The boat launch

const LAUNCH: P2 = [470, 632], OUT = 109.3, DECK = 0.5;
/** Docks in the frame of the launch: how far to the right as one looks to the lake, and where they end. The one to the north has a bend. */
const DOCKS: { u: number; to: number; bend?: boolean }[] = [{ u: -8.9, to: -16.5, bend: true }, { u: 3.5, to: -15.4 }, { u: 15.8, to: -15.4 }];
/** Boats: middle of the hull in the same frame, turn, colour. */
const HULLS: [number, number, number, number][] = [[-11.6, 2.6, 0, 0xffffff], [-11.7, -4.8, 180, 0xe6d9bd], [6.2, -9.5, 0, 0xbfd3dc], [18.5, -8.6, 180, 0xf4efe2], [-18.4, -29.6, -45, 0xcfe0d2]];
const CRUISE: { r: P2; at: P2; pace: number; start: number; sail: boolean; colour: number }[] = [{ at: [640, 690], r: [62, 36], pace: 0.055, start: 0, sail: false, colour: 0xf4f3ee }, { at: [580, 684], r: [38, 24], pace: 0.026, start: 2, sail: true, colour: 0xffffff }, { at: [655, 660], r: [40, 34], pace: -0.024, start: 4, sail: true, colour: 0xffffff }, { at: [600, 760], r: [52, 28], pace: 0.021, start: 5.2, sail: true, colour: 0xffffff }];
const hull = (s: Site, line: [z: number, beam: number, keel: number, sheer: number][], side: number, low: number) => {
  for (let i = 1; i < line.length; i++) { const [z0, b0, k0, y0] = line[i - 1], [z1, b1, k1, y1] = line[i], ring = (z: number, b: number, k: number, y: number, e: number): P3[] => [[0, k, z], [e * b * 0.82, mix(k, y, 0.42), z], [e * b, y, z]]; for (const e of sides) { const a = ring(z0, b0, k0, y0, e), c = ring(z1, b1, k1, y1, e); s.face('paint', [a[0], c[0], c[1], a[1]], low); s.face('paint', [a[1], c[1], c[2], a[2]], side); } }
  const [z, b, k, y] = line[line.length - 1]; s.face('paint', [[b, y, z], [b * 0.82, mix(k, y, 0.42), z], [0, k, z], [-b * 0.82, mix(k, y, 0.42), z], [-b, y, z]], side);
};
/** An open motor boat with a windscreen. The bow is at -z, the water at 0. */
const runabout = () => single((s) => {
  const L: [number, number, number, number][] = [[-2.9, 0.04, 0.35, 0.92], [-2.4, 0.5, 0.02, 0.84], [-1.6, 0.86, -0.2, 0.75], [-0.4, 1.06, -0.28, 0.68], [1.2, 1.08, -0.28, 0.64], [2.6, 0.98, -0.25, 0.64]]; hull(s, L, 0xffffff, 0x8f3b33);
  // A dark stripe along both sides.
  for (let i = 1; i < L.length; i++) for (const e of sides) { const on = ([z, b, k, y]: [number, number, number, number], h: number): P3 => [e * (mix(b * 0.82, b, h) + 0.012), mix(mix(k, y, 0.42), y, h), z]; s.face('paint', [on(L[i - 1], 0.5), on(L[i], 0.5), on(L[i], 0.82), on(L[i - 1], 0.82)], 0x26405f); }
  for (let i = 1; i < 4; i++) { const [z0, b0, , y0] = L[i - 1], [z1, b1, , y1] = L[i]; s.face('paint', [[-b0, y0, z0], [b0, y0, z0], [b1, y1, z1], [-b1, y1, z1]], 0xf3f2ee); } const y = 0.66; for (const e of sides) { s.face('paint', [[e * 1.06, 0.68, -0.4], [e * 0.84, 0.68, -0.4], [e * 0.84, y, 2.6], [e * 1, y, 2.6]], 0xf3f2ee); s.face('paint', [[e * 0.84, 0.05, -0.4], [e * 0.84, 0.05, 2.4], [e * 0.84, y, 2.4], [e * 0.84, 0.68, -0.4]], 0xc9c7c0); }
  s.face('paint', [[-0.84, 0.08, -0.4], [0.84, 0.08, -0.4], [0.84, 0.08, 2.4], [-0.84, 0.08, 2.4]], 0x8f8d86); s.box('paint', 0xd8d6cf, -0.9, 0.9, 0.05, y, 2.35, 2.6); s.face('paint', [[0.84, 0.06, -0.4], [-0.84, 0.06, -0.4], [-0.84, 0.68, -0.4], [0.84, 0.68, -0.4]], 0xb5b3ac);
  s.face('paint', [[0.8, 0.68, -0.75], [-0.8, 0.68, -0.75], [-0.66, 1.12, -0.35], [0.66, 1.12, -0.35]], 0x86979c); s.beam(0xd6d8d5, [-0.68, 1.13, -0.35], [0.68, 1.13, -0.35], 0.025); for (const e of sides) { s.face('paint', [[e * 0.8, 0.68, -0.75], [e * 0.9, 0.68, 0.1], [e * 0.66, 1.12, -0.35]], 0x86979c); s.beam(0xd6d8d5, [e * 0.8, 0.68, -0.75], [e * 0.66, 1.13, -0.35], 0.022); }
  for (const u of [-0.45, 0.45]) { s.box('paint', 0xb0563f, u - 0.25, u + 0.25, 0.08, 0.5, 0.35, 0.85); s.box('paint', 0xb0563f, u - 0.25, u + 0.25, 0.5, 0.95, 0.75, 0.87); } s.box('paint', 0xb0563f, -0.8, 0.8, 0.08, 0.5, 1.75, 2.3); s.box('paint', 0x26282a, -0.2, 0.2, 0.55, 1.2, 2.62, 3.05); s.box('paint', 0x26282a, -0.07, 0.07, -0.5, 0.55, 2.7, 2.9); s.beam(0xc9ccca, [-0.35, 0.9, -2.2], [0.35, 0.9, -2.2], 0.02);
});
/** A sailing dinghy like those of the club at the north end of the park, with its sailor. */
const dinghy = () => single((s) => {
  hull(s, [[-2.1, 0.03, 0.1, 0.5], [-1.5, 0.4, -0.05, 0.45], [-0.3, 0.7, -0.12, 0.4], [1, 0.72, -0.12, 0.4], [2, 0.6, -0.08, 0.42]], 0xffffff, 0xe0e0e0); s.face('paint', [[0, 0.42, -2], [0.66, 0.41, -0.6], [0.7, 0.4, 1], [0.58, 0.42, 2], [-0.58, 0.42, 2], [-0.7, 0.4, 1], [-0.66, 0.41, -0.6]], 0xd9d8d2); s.beam(0xb9bcba, [0, 0.4, -0.9], [0.12, 5.6, -0.8], 0.035); s.beam(0xb9bcba, [0, 1, -0.85], [0.95, 0.95, 1.65], 0.03);
  const luff = (k: number): P3 => [0.12 * k, mix(1.05, 5.55, k), mix(-0.86, -0.79, k)], leech = (k: number): P3 => [0.95 * (1 - k) + 0.12 * k, mix(1, 5.5, k), mix(1.6, -0.72, k ** 1.25)], belly = (k: number): P3 => { const a = luff(k), b = leech(k); return [mix(a[0], b[0], 0.42) + 0.32 * (1 - k), mix(a[1], b[1], 0.42), mix(a[2], b[2], 0.42)]; };
  for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6; s.face('paint', [luff(a), belly(a), belly(b), luff(b)], 0xf5f4ee); s.face('paint', [belly(a), leech(a), leech(b), belly(b)], 0xf5f4ee, i === 4 ? 0.8 : 1); }
  s.turned(0xd8642c, [[0.2, 0.42], [0.24, 0.6], [0.2, 1], [0.05, 1.08]], -0.45, 0.8, 7); s.turned(0x3a3a3c, [[0.02, 1.04], [0.11, 1.12], [0.12, 1.25], [0.02, 1.36]], -0.45, 0.8, 6); s.box('paint', 0x3b4a5c, -0.5, -0.1, 0.42, 0.58, 0.6, 1);
});
const outward = (u: number, z: number): P2 => { const a = OUT * rad; return [LAUNCH[0] + u * Math.cos(a) - z * Math.sin(a), LAUNCH[1] + u * Math.sin(a) + z * Math.cos(a)]; };
/** Where the lake begins, in the frame of the launch. */
const SHORE = 14.2;
function launch() {
  const o = new THREE.Group(), s = new Site(LAUNCH), wood = 0x8d8375, pale = 0xa39a8b, rise = 1.75;
  // Everything on the lake stands on the water; land and water are 1.75 m apart here.
  s.building(outward(0, -10), () => s.at(LAUNCH[0], LAUNCH[1], OUT, () => {
    const float = (x0: number, x1: number, z0: number, z1: number) => { s.box('paint', pale, x0, x1, DECK - 0.09, DECK, z0, z1); s.box('paint', 0x55504a, x0 + 0.08, x1 - 0.08, -0.35, DECK - 0.09, z0 + 0.08, z1 - 0.08, true, false); const wide = x1 - x0 > z1 - z0, n = Math.round((wide ? x1 - x0 : z1 - z0) / 0.6); for (let i = 1; i < n; i++) { if (wide) { const x = mix(x0, x1, i / n); s.face('paint', [[x - 0.015, DECK + 0.004, z1], [x + 0.015, DECK + 0.004, z1], [x + 0.015, DECK + 0.004, z0], [x - 0.015, DECK + 0.004, z0]], 0x6b645a); } else { const z = mix(z0, z1, i / n); s.face('paint', [[x0, DECK + 0.004, z + 0.015], [x1, DECK + 0.004, z + 0.015], [x1, DECK + 0.004, z - 0.015], [x0, DECK + 0.004, z - 0.015]], 0x6b645a); } } };
    const pile = (x: number, z: number) => { s.turned(0x6a5a4b, [[0.17, -2.5], [0.17, 2.6]], x, z, 8); s.turned(0xe8e7e1, [[0.21, 2.55], [0.2, 2.7], [0, 3.05]], x, z, 8); s.turned(0x3c4a3a, [[0.178, -0.3], [0.178, 0.25]], x, z, 8); };
    for (const m of [-2.7, 9.7]) for (let k = 0; k < 4; k++) { const z = SHORE + 3.4 - k * 1.05, y = rise + 0.02 + clamp((SHORE + 4 - z) * 0.05, 0, 0.17); s.face('paint', [[m + 4.7, y, z + 0.03], [m - 4.7, y, z + 0.03], [m - 4.7, y, z - 0.03], [m + 4.7, y, z - 0.03]], 0x85827a); }
    for (const { u, to, bend } of DOCKS) {
      const w = 1.15, z0 = 7.6, top = SHORE + 0.7, land = rise + 0.17;
      // A slab on land, then the ramp down to the first float, with its rails.
      s.face('paint', [[u + 0.95, rise - 0.04, 22], [u - 0.95, rise - 0.04, 22], [u - 0.95, land, top - 0.6], [u + 0.95, land, top - 0.6]], 0xb1aea4); for (const e of sides) s.face('paint', [[u + e * 0.95, rise - 0.6, 22], [u + e * 0.95, rise - 0.04, 22], [u + e * 0.95, land, top - 0.6], [u + e * 0.95, rise - 1, top - 0.6]], 0x8f8c83); s.face('paint', [[u + 0.95, rise - 1, top - 0.6], [u - 0.95, rise - 1, top - 0.6], [u - 0.95, land, top - 0.6], [u + 0.95, land, top - 0.6]], 0x8f8c83); s.face('paint', [[u + 0.75, land + 0.03, top], [u - 0.75, land + 0.03, top], [u - 0.75, DECK + 0.05, z0 - 0.3], [u + 0.75, DECK + 0.05, z0 - 0.3]], 0x9ba09f);
      for (const e of sides) { const a: P3 = [u + e * 0.78, land, top], b: P3 = [u + e * 0.78, DECK + 0.05, z0 - 0.3]; for (const y of [0, 0.55, 1.05]) s.beam(0xb4b9b8, [a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], y ? 0.03 : 0.08); for (let k = 0; k <= 5; k++) { const p = k / 5; s.beam(0xb4b9b8, [a[0], mix(a[1], b[1], p), mix(a[2], b[2], p)], [a[0], mix(a[1], b[1], p) + 1.05, mix(a[2], b[2], p)], 0.025); } }
      const n = Math.round((z0 + 0.6 - to) / 6), step = (z0 + 0.6 - to) / n; for (let i = 0; i < n; i++) { const b = z0 + 0.6 - i * step; float(u - w, u + w, b - step + 0.08, b); }
      for (const e of sides) { s.box('paint', wood, u + e * (w - 0.08) - 0.07, u + e * (w - 0.08) + 0.07, DECK + 0.1, DECK + 0.23, to + 0.3, z0 + 0.3); for (let z = to + 1; z < z0; z += 3) { s.box('paint', wood, u + e * (w - 0.08) - 0.06, u + e * (w - 0.08) + 0.06, DECK, DECK + 0.1, z - 0.15, z + 0.15); s.box('paint', 0x34383a, u + e * (w - 0.3) - 0.04, u + e * (w - 0.3) + 0.04, DECK, DECK + 0.13, z + 1.3, z + 1.55); } }
      for (let i = 0; i <= n; i += 1) pile(u + (i % 2 ? 1 : -1) * (w + 0.22), mix(z0 - 1, to + 0.5, i / n));
      if (bend) s.at(u, to, -45, () => { for (let i = 0; i < 4; i++) float(-w, w, -(i + 1) * 6 + 0.08, -i * 6); for (const i of [1, 2, 3]) pile(w + 0.22, -i * 6); pile(-w - 0.22, -23.4); for (const e of sides) s.box('paint', wood, e * (w - 0.08) - 0.07, e * (w - 0.08) + 0.07, DECK + 0.1, DECK + 0.23, -23.7, -0.6); });
      s.box('paint', dark, u - 0.06, u + 0.06, DECK, DECK + 0.9, to + 0.35, to + 0.47); s.box('lamp', 0xfff0cc, u - 0.1, u + 0.1, DECK + 0.9, DECK + 1.1, to + 0.31, to + 0.51);
    }
    // The two lanes of concrete that run down into the lake, with grooves for the wheels. They begin gently, because the roads of the map end a little beyond the shore.
    for (const [a, b] of [[-7.4, 2], [5, 14.4]]) { const z0 = SHORE + 4, z1 = z0 - 19, y = (z: number) => rise + 0.01 + clamp((z0 - z) * 0.05, 0, 0.17) - clamp(z0 - 4 - z, 0, 2.9) * 0.055 - Math.max(0, z0 - 6.9 - z) * 0.2; const zs = [z0, z0 - 4, z0 - 6.9, z1]; for (let i = 1; i < 4; i++) s.face('paint', [[b, y(zs[i - 1]), zs[i - 1]], [a, y(zs[i - 1]), zs[i - 1]], [a, y(zs[i]), zs[i]], [b, y(zs[i]), zs[i]]], 0xb1aea4, 1, i === 3 ? 0.55 : 1); for (let z = z0 - 4.4; z > z1 + 4; z -= 0.5) s.face('paint', [[b, y(z) + 0.006, z + 0.05], [a, y(z) + 0.006, z + 0.05], [a, y(z - 0.1) + 0.006, z - 0.05], [b, y(z - 0.1) + 0.006, z - 0.05]], 0x85827a); for (const x of [a, b]) s.face('paint', [[x, y(z0), z0], [x, y(zs[1]), zs[1]], [x, y(zs[2]), zs[2]], [x, y(z1), z1], [x, y(z1) - 2, z1], [x, -1, z0]], 0x8f8c83); }
  }));
  // On land: the sign, a rack of rules without words, two lamps.
  const sign = outward(20.5, 25); s.building(sign, () => s.at(sign[0], sign[1], OUT + 160, () => { for (const e of sides) s.box('paint', 0x6a5a4b, e * 1.6 - 0.1, e * 1.6 + 0.1, -0.5, 2.15, -0.1, 0.1); s.box('paint', 0x4a3426, -1.95, 1.95, 1.05, 1.9, -0.07, 0.07); s.say('BOAT', 0, 1.52, 0.27, -0.085, 0xefe6c8); s.say('LAUNCH', 0, 1.14, 0.27, -0.085, 0xefe6c8); }));
  for (const u of [3.5, 19.5]) { const p = outward(u, 24.5); s.building(p, () => s.at(p[0], p[1], OUT, () => { s.turned(0x4a5052, [[0.09, -0.5], [0.06, 6]], 0, 0, 7); s.beam(0x4a5052, [0, 5.95, 0], [0, 6.1, -1.3], 0.04); s.box('paint', 0x4a5052, -0.17, 0.17, 6.06, 6.18, -1.75, -1.15); s.box('lamp', 0xfff0cc, -0.14, 0.14, 6, 6.06, -1.7, -1.2); })); }
  o.add(...s.meshes().children); o.userData.feet = s.feet; o.userData.down = s.feet.map(() => 0);
  const m = cloth(), boats = new Many(runabout(), m, HULLS.length + 1, true, true, undefined, true), sails = new Many(dinghy(), m, 3, true, true, undefined, true); o.add(boats.mesh, sails.mesh); o.userData.many = [boats, sails]; return o;
}
const berths = HULLS.map(([u, z, turn, c]) => ({ at: outward(u, z), yaw: (OUT + turn) * rad, c: new THREE.Color(c) }));
const fleet = CRUISE.map((c) => ({ ...c, c: new THREE.Color(c.colour) }));
function rock(o: THREE.Object3D, time: number, night: number) {
  shine(o, night, 2.4); const [boats, sails] = o.userData.many as Many[], y = (o.userData.down as number[])[0]; boats.n = sails.n = 0;
  berths.forEach((b, i) => { const t = time + i * 2.1, j = boats.add(b.at[0] - LAUNCH[0], y + 0.03 * Math.sin(t * 1.1), b.at[1] - LAUNCH[1], b.yaw, 0.014 * Math.sin(t * 0.9), 1, 0.035 * Math.sin(t * 1.35)); boats.tint(j, b.c); boats.follow(j, b, b.yaw); });
  for (const b of fleet) {
    if (night > 0.6) continue; const a = b.start + time * b.pace, m = b.sail ? sails : boats, dx = -Math.sin(a) * b.r[0] * Math.sign(b.pace), dz = Math.cos(a) * b.r[1] * Math.sign(b.pace), yaw = Math.atan2(dx, -dz);
    const j = m.add(b.at[0] + Math.cos(a) * b.r[0] - LAUNCH[0], y + 0.05 * Math.sin(time * 0.8 + b.start), b.at[1] + Math.sin(a) * b.r[1] - LAUNCH[1], yaw, 0.02 * Math.sin(time * 1.1 + b.start) + (b.sail ? 0 : -0.05), 1, (b.sail ? 0.16 : 0) + 0.04 * Math.sin(time * 0.7 + b.start)); m.tint(j, b.c); m.follow(j, b, yaw);
  }
  boats.done(); sails.done();
}
const stand = (u: number, z: number, look: number, ways: Doing[], up = 0): Stay => { const [x, y] = outward(u, z); return [x, y, OUT + look, ways, up]; };
const sailors: Stay[] = [stand(-9.4, 2.4, -80, ['hip', 'standL'], DECK), stand(-8.9, 0.9, -40, ['talk', 'standR'], DECK), stand(3.6, -13.2, 20, ['snap', 'pockets'], DECK), stand(15.9, -13.6, 0, ['folded', 'standL'], DECK), stand(-21, -28.2, -45, ['standL', 'hip'], DECK), stand(4, 19, 5, ['hip', 'talk']), stand(3.2, 18.5, 60, ['standR', 'talk']), stand(16.4, 20.5, 0, ['drink', 'standL'])];

const lit = (o: THREE.Object3D, _time: number, night: number) => { shine(o, night, 2.6); flood(o, night, 0xffe6bd, 0.1, 14); };
const hole = ([x, z]: P2, r: number, mid: P2): [number, number, number] => [x - mid[0], z - mid[1], r];
export const magnusonPark: Landmark[] = [
  { name: 'Sand Point Hangars', ...spot(APRON), spots: [hole([-483, -336], 12, APRON), hole([-372, -339], 10, APRON), hole([-373, -186], 10, APRON), hole([-545, -494], 10, APRON)], build: hangars, fit: settle, move: lit,
    body: [frame(-508.1, -441.3, -348.4, -284.9, APRON), frame(-505.5, -444, -284.9, -269, APRON), frame(-525.3, -443.6, -402.7, -348.4, APRON), frame(-411, -334, -395, -283, APRON), frame(-411.3, -334.9, -242.2, -129.9, APRON), frame(-583, -507.2, -550.4, -438, APRON)] },
  { name: 'Sand Point Barracks and Fire House', ...spot(YARD), spots: [hole([-513, 174], 14, YARD), hole([-513, 293], 14, YARD), hole([-425, 63], 8, YARD), hole([-374, -38], 10, YARD), hole([-404.5, -38.5], 8, YARD), hole([-350, -38.5], 8, YARD)], build: station, fit: settle, move: lit,
    body: [frame(-516.7, -502.7, 89.1, 332.7, YARD), frame(-531.8, -494.7, 184.8, 244, YARD), ...[[104.3, 118.8], [130.4, 145.5], [156.6, 171.5], [255.3, 270.3], [281.6, 295.2], [304.9, 320.5]].map(([a, b]) => frame(-531.8, -516, a, b, YARD)), ...[[104.5, 119.1], [156.6, 171.8], [255.3, 270.5], [281.5, 293.5], [304.4, 319.9]].map(([a, b]) => frame(-503, -494.7, a, b, YARD)), frame(-443.7, -410.7, 52.2, 73.7, YARD), frame(-411, -400.6, 55.6, 69.7, YARD), frame(-411.4, -336.2, -69.3, -7.7, YARD), frame(-416.6, -411, -41.4, -35.6, YARD)] },
  { name: 'Kite Hill', ...spot(HILL), build: hill, fit: lay, move: fly, visit: folk(HILL, [...flying, ...resting]) },
  { name: 'Magnuson Park Boat Launch', ...spot(LAUNCH), spots: [hole(outward(4, SHORE), 12, LAUNCH)], build: launch, fit: settle, move: rock, visit: folk(LAUNCH, sailors) },
];
