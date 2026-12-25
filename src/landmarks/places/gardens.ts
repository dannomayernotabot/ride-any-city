import * as THREE from 'three';
import { clamp, hash, mix } from '../../shared/geo';
import { place } from '../../scene/many';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { waterMaterial } from '../../scene/water';
import { bit } from '../../scene/wear';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { flood, group, lights, type Made, made, type P2, type P3, rect } from '../kit';
import { fell } from '../fell';

// The Japanese Garden in the Arboretum with its gatehouse, pond, plank bridge and tea house, the Graham Visitors Center up the road, and
// Kubota Garden with the red Moon Bridge, the Heart Bridge and the timber gate. The ponds keep the numbers of their garden: metres east
// and south of one point, outlines and paths as OpenStreetMap shows them. The buildings have a frame of their own, with the front towards -z.
const pi = Math.PI, tau = pi * 2, rad = pi / 180, sides = [-1, 1];
const JAPANESE: P2 = [47.6288, -122.2963], ARBORETUM: P2 = [47.6398, -122.2945], KUBOTA: P2 = [47.5124, -122.265];
const spot = ([lat, lon]: P2, [x, z]: P2) => ({ lat: lat - z / 111319.5, lon: lon + x / (111319.5 * Math.cos(lat * rad)) });
/** Posts, beams, trunks and old walls: only rough. The boards in the grain of 'wood' lie flat, so that is for floors and cladding. */
const TIMBER: Made = 'grass';
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - 0.5) * w);

type RGB = [number, number, number];
type Colour = number | RGB;
const tones = new Map<number, RGB>(), ink = new THREE.Color();
const tone = (c: Colour): RGB => { if (typeof c !== 'number') return c; let t = tones.get(c); if (!t) { ink.set(c); tones.set(c, (t = [ink.r, ink.g, ink.b])); } return t; };
/** Two colours mixed, then darker or lighter. */
const blend = (a: Colour, b: Colour, t: number, l = 1): RGB => { const p = tone(a), q = tone(b); return [mix(p[0], q[0], t) * l, mix(p[1], q[1], t) * l, mix(p[2], q[2], t) * l]; };
const some = <T,>(list: readonly T[], a: number, b = 0) => list[Math.floor(hash(a, b, 7) * list.length)];
const smooth = (t: number) => t * t * (3 - 2 * t);
const between = (p: P3, q: P3, t: number): P3 => [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)];

// ---- How things stand on the land ----

/** The land around a model, in its own numbers and above its own height. */
interface Ground { at(x: number, z: number): number }
/** What a part stands on: a height that is known only once the land is there. */
type Foot = (g: Ground) => number;
const LEVEL: Foot = () => 0;
const on = (x: number, z: number, up = 0): Foot => (g) => g.at(x, z) + up;
/** A corner of a skin: where it is, and what it stands on if not on the foot of all. */
type Corner = [x: number, y: number, z: number, foot?: Foot];

/** A long list of numbers. For so many corners it is much quicker than an array. */
class Numbers {
  a = new Float32Array(12288); n = 0;
  add(x: number, y: number, z: number) { if (this.n + 3 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = x; this.a[this.n++] = y; this.a[this.n++] = z; }
  get all() { return this.a.slice(0, this.n); }
  /** Every third of them: the heights. */
  get heights() { const y = new Float32Array(this.n / 3); for (let i = 0; i < y.length; i++) y[i] = this.a[i * 3 + 1]; return y; }
}

/** Collects faces of one material. Each corner knows the foot that carries it. Skins are smooth, everything else has sharp edges. */
class Pile {
  p = new Numbers(); c = new Numbers(); which: number[] = []; node: number[] = []; feet: Foot[] = []; private ids = new Map<Foot, number>(); private last: Foot | null = null; private lastId = 0; private nodes = 0;
  foot: Foot = LEVEL; private x = 0; private y = 0; private z = 0; private u = 1; private v = 0;
  /** A frame of its own: moved, and with -z looking to a compass bearing. It stays until the next call, so whoever moves it for one part has to move it back. */
  at(x = 0, z = 0, look = 0, y = 0) { this.x = x; this.y = y; this.z = z; this.u = Math.cos(look * rad); this.v = Math.sin(look * rad); return this; }
  stand(foot: Foot) { this.foot = foot; return this; }
  /** Draws something in the frame of another pile and keeps its own. */
  like(q: Pile, draw: (p: Pile) => void) { const { x, y, z, u, v, foot } = this; this.x = q.x; this.y = q.y; this.z = q.z; this.u = q.u; this.v = q.v; this.foot = q.foot; draw(this); this.x = x; this.y = y; this.z = z; this.u = u; this.v = v; this.foot = foot; return this; }
  private put(q: Corner, t: RGB, node = -1) {
    const f = q[3] ?? this.foot; if (f !== this.last) { let i = this.ids.get(f); if (i === undefined) { i = this.feet.push(f) - 1; this.ids.set(f, i); } this.last = f; this.lastId = i; }
    this.p.add(this.x + q[0] * this.u - q[2] * this.v, this.y + q[1], this.z + q[0] * this.v + q[2] * this.u); this.c.add(t[0], t[1], t[2]); this.which.push(this.lastId); this.node.push(node);
  }
  face(c: Colour, ...q: Corner[]) { const t = tone(c); for (let i = 2; i < q.length; i++) { this.put(q[0], t); this.put(q[i - 1], t); this.put(q[i], t); } return this; }
  box(c: Colour, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    const a: P3 = [x0, y0, z0], b: P3 = [x1, y0, z0], d: P3 = [x1, y0, z1], e: P3 = [x0, y0, z1], f: P3 = [x0, y1, z0], g: P3 = [x1, y1, z0], h: P3 = [x1, y1, z1], i: P3 = [x0, y1, z1];
    return this.face(c, a, f, g, b).face(c, b, g, h, d).face(c, d, h, i, e).face(c, e, i, f, a).face(c, f, i, h, g).face(c, a, b, d, e);
  }
  /** Stands on y, with its middle at x, z. */
  block(c: Colour, x: number, y: number, z: number, w: number, h: number, d: number) { return this.box(c, x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2); }
  /** A board on edge between two points, which hangs h below them and is t thick. */
  plank(c: Colour, a: P3, b: P3, h: number, t: number) {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, u = ((b[2] - a[2]) / l) * (t / 2), v = ((a[0] - b[0]) / l) * (t / 2), q = (p: P3, s: number, y: number): P3 => [p[0] + u * s, p[1] - y, p[2] + v * s];
    for (const s of sides) this.face(c, q(a, s, 0), q(b, s, 0), q(b, s, h), q(a, s, h));
    for (const y of [0, h]) this.face(c, q(a, -1, y), q(b, -1, y), q(b, 1, y), q(a, 1, y)); for (const p of [a, b]) this.face(c, q(p, -1, 0), q(p, 1, 0), q(p, 1, h), q(p, -1, h)); return this;
  }
  /** A bar between two points, thinner or thicker at its end. */
  beam(c: Colour, a: P3, b: P3, r: number, s = r, n = 4) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u);
    const ring = (p: P3, q: number) => Array.from({ length: n }, (_, k): Corner => { const m = Math.cos(((k + 0.5) / n) * tau) * q, l = Math.sin(((k + 0.5) / n) * tau) * q; return [p[0] + u.x * m + v.x * l, p[1] + u.y * m + v.y * l, p[2] + u.z * m + v.z * l]; }), A = ring(a, r), B = ring(b, s);
    if (n > 4) return this.net([[...A, A[0]], [...B, B[0]]], () => c).face(c, ...B);
    for (let k = 0; k < n; k++) this.face(c, A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]); return this;
  }
  /** A stem or a branch through some points: one round skin, whole at every bend. */
  stem(c: Colour, line: P3[], r: (t: number) => number, n = 6) {
    const m = line.length - 1; let u: P3 = [1, 0.01, 0.02];
    const rows = line.map((p, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(m, i + 1)], d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; u = unit([u[0] - d[0] * k, u[1] - d[1] * k, u[2] - d[2] * k]); const v = cross(d, u), s = r(i / m);
      const q = Array.from({ length: n }, (_, j): Corner => { const e = (j / n) * tau, x = Math.cos(e) * s, y = Math.sin(e) * s; return [p[0] + u[0] * x + v[0] * y, p[1] + u[1] * x + v[1] * y, p[2] + u[2] * x + v[2] * y]; }); return [...q, q[0]];
    });
    return this.net(rows, (i, k) => blend(c, c, 0, 0.82 + 0.36 * hash(i, k % n, 3)), true, true);
  }
  /** What a lathe makes: pairs of radius and height. */
  turned(c: Colour, line: P2[], x = 0, z = 0, n = 12, turn = 0, soft = n > 8) {
    const rows = line.map(([r, y]): Corner[] => { if (!r) { const m: Corner = [x, y, z]; return Array.from({ length: n + 1 }, () => m); } const q = Array.from({ length: n }, (_, k): Corner => [x + Math.cos(turn + (k / n) * tau) * r, y, z + Math.sin(turn + (k / n) * tau) * r]); return [...q, q[0]]; });
    return this.net(rows, () => c, soft);
  }
  /** A skin over rows of corners. The same corner twice is one corner, so that a ring closes without a seam. each: a colour for every corner instead of every face. */
  net(rows: Corner[][], colour: (row: number, k: number) => Colour, soft: boolean | 'stone' = true, each = false) {
    const ids = new Map<Corner, number>(), id = (q: Corner) => { if (!soft) return -1; let i = ids.get(q); if (i === undefined) ids.set(q, (i = this.nodes++ + (soft === 'stone' ? 0.5 : 0))); return i; }, own = each ? rows.map((r, i) => r.map((_, k) => tone(colour(i, k)))) : null;
    for (let i = 1; i < rows.length; i++) for (let k = 1; k < rows[i].length; k++) {
      const a = rows[i - 1][k - 1], b = rows[i][k - 1], d = rows[i][k], e = rows[i - 1][k], t = own ? own[i][k] : tone(colour(i - 1, k - 1)), ta = own ? own[i - 1][k - 1] : t, A = id(a), D = id(d);
      if (b !== d) { this.put(a, ta, A); this.put(b, own ? own[i][k - 1] : t, id(b)); this.put(d, t, D); }
      if (a !== e) { this.put(a, ta, A); this.put(d, t, D); this.put(e, own ? own[i - 1][k] : t, id(e)); }
    }
    return this;
  }
  /** A boulder, more than half of it above the ground: a few flat sides, worn round, with moss where the rain stays. */
  rock(x: number, y: number, z: number, r: number, h: number, k: number, c: Colour, moss: Colour = 0x5a6330, foot = this.foot) {
    const n = r > 0.8 ? 12 : r > 0.62 ? 10 : r > 0.3 ? 7 : 6, shape = r > 0.62 ? [[0.92, -0.35], [1.02, 0.08], [1, 0.38], [0.84, 0.7], [0.5, 0.93]] : r > 0.4 ? [[0.95, -0.35], [1.04, 0.2], [0.8, 0.72]] : [[1, -0.3], [0.9, 0.55]];
    const m = 3 + Math.floor(hash(k, 9) * 3), e = tau / m, turn = hash(k, 8) * tau, lx = (hash(k, 1) - 0.5) * r * 0.4, lz = (hash(k, 2) - 0.5) * r * 0.3, wet = 0.35 + 0.65 * hash(k, 4);
    const rows = shape.map(([w, up], j) => { const q = Array.from({ length: n }, (_, i): Corner => { const a = (i / n) * tau, b = (((a + turn) % e) + e) % e - e / 2, s = r * w * (0.42 + (0.6 * Math.cos(e / 2) + 0.12) / Math.cos(b)) * (0.96 + 0.08 * hash(k, i, j)); return [x + Math.cos(a) * s * 1.18 + lx * up, y + h * up * (0.95 + 0.1 * hash(k, i, j + 5)), z + Math.sin(a) * s * 0.9 + lz * up, foot]; }); return [...q, q[0]]; });
    const top: Corner = [x + lx, y + h, z + lz, foot];
    return this.net([...rows, rows[0].map(() => top)], (j, i) => { const up = shape[j]?.[1] ?? 1, q = hash(k, i % n, j + 11); return blend(c, moss, clamp((up - 0.42) * 1.9 * wet + (q - 0.5) * 0.7, 0, 0.88), up < 0 ? 0.45 : 0.72 + 0.2 * up + 0.24 * q); }, 'stone', true);
  }
  /** A bar of any section along x whose height follows a line: slabs, rails and kerbs of a bridge. */
  strip(c: Colour, n: number, line: (t: number) => [x: number, foot: Foot], z0: number, z1: number, y0: number, y1: number) {
    const rows = Array.from({ length: n + 1 }, (_, i) => { const [x, f] = line(i / n); return [[x, y0, z0, f], [x, y1, z0, f], [x, y1, z1, f], [x, y0, z1, f], [x, y0, z0, f]] as Corner[]; });
    return this.net(rows, () => c, false).face(c, ...rows[0].slice(0, 4)).face(c, ...rows[n].slice(0, 4));
  }
  /** A roof plane of flat slates or shingles, from the eaves a-b up to d-e. Each row lies a little proud of the next one, and beside each slate is a thin joint. */
  courses(c: number, a: P3, b: P3, d: P3, e: P3, n: number, wide = 0.7, lip = 0.028) {
    const line = (t: number) => { const p = between(a, d, t), q = between(b, e, t); return { m: between(p, q, 0.5), h: Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / 2 }; }, u = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), seed = Math.round(a[0] * 7 + a[2] * 3), dark = blend(c, c, 0, 0.42), butt = blend(c, c, 0, 0.6);
    const at = (r: { m: P3 }, x: number, y: number): P3 => [r.m[0] + u[0] * x, r.m[1] + u[1] * x + y, r.m[2] + u[2] * x]; this.face(dark, a, b, e, d);
    for (let i = 0; i < n; i++) {
      const lo = line(i / n), hi = line((i + 1) / n); this.face(butt, at(lo, -lo.h, 0), at(lo, lo.h, 0), at(lo, lo.h, lip), at(lo, -lo.h, lip));
      for (let x = -lo.h - wide * hash(i, seed, 1), j = 0; x < lo.h; j++) {
        const w = wide * (0.72 + 0.56 * hash(i, j, seed)), p = Math.max(x, -lo.h) + 0.006, q = Math.min(x + w, lo.h) - 0.006; x += w; if (q - p < 0.03) continue;
        this.face(blend(c, c, 0, 0.84 + 0.32 * hash(i, j, seed + 5)), at(lo, p, lip), at(lo, q, lip), at(hi, clamp(q, -hi.h, hi.h), 0.007), at(hi, clamp(p, -hi.h, hi.h), 0.007));
      }
    }
    return this;
  }
  /** A hipped roof over w by d with its ridge along x, `long` metres of it. The boards below it go to another pile. */
  hip(boards: Pile, c: number, w: number, d: number, y: number, rise: number, long: number, n: number, board: number, x = 0, z = 0, wide = 0.7) {
    const X = w / 2, Z = d / 2, L = long / 2, q = (u: number, h: number, v: number): P3 => [x + u, y + h, z + v], cap = blend(c, c, 0, 0.75);
    for (const s of sides) this.courses(c, q(-X, 0, s * Z), q(X, 0, s * Z), q(-L, rise, 0), q(L, rise, 0), n, wide).courses(c, q(s * X, 0, -Z), q(s * X, 0, Z), q(s * L, rise, 0), q(s * L, rise, 0), n, wide);
    for (const s of sides) for (const e of sides) this.beam(cap, q(s * X, 0.02, e * Z), q(s * L, rise + 0.03, 0), 0.07); this.beam(cap, q(-L - 0.1, rise + 0.05, 0), q(L + 0.1, rise + 0.05, 0), 0.1);
    boards.like(this, (p) => { p.face(board, q(-X, -0.1, -Z), q(X, -0.1, -Z), q(X, -0.1, Z), q(-X, -0.1, Z)); for (const s of sides) p.plank(board, q(-X, -0.02, s * (Z - 0.03)), q(X, -0.02, s * (Z - 0.03)), 0.13, 0.05).plank(board, q(s * (X - 0.03), -0.02, -Z), q(s * (X - 0.03), -0.02, Z), 0.13, 0.05); });
    return this;
  }
  /** Two planes with the ridge along x over a room of w by d. The boards at the eaves end below the slates, those of the gable stand outside them, so that no two lie in one plane. */
  gable(boards: Pile, c: number, w: number, d: number, y: number, rise: number, n: number, board: number, x = 0, z = 0, wide = 0.7, under = board) {
    const X = w / 2, Z = d / 2, q = (u: number, h: number, v: number): P3 => [x + u, y + h, z + v];
    for (const s of sides) this.courses(c, q(-X, 0, s * Z), q(X, 0, s * Z), q(-X, rise, 0), q(X, rise, 0), n, wide); this.box(blend(c, c, 0, 0.7), x - X, x + X, y + rise - 0.03, y + rise + 0.06, z - 0.1, z + 0.1);
    boards.like(this, (p) => { for (const s of sides) { p.face(under, q(-X, -0.11, s * Z), q(X, -0.11, s * Z), q(X, rise - 0.11, 0), q(-X, rise - 0.11, 0)).plank(board, q(-X, -0.015, s * (Z - 0.03)), q(X, -0.015, s * (Z - 0.03)), 0.17, 0.05); for (const e of sides) p.plank(board, q(e * (X + 0.03), 0.045, s * (Z + 0.03)), q(e * (X + 0.03), rise + 0.07, 0), 0.25, 0.055); } });
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), put = (n: string, a: Float32Array) => g.setAttribute(n, new THREE.BufferAttribute(a, 3));
    put('position', this.p.all); put('color', this.c.all); put('normal', new Float32Array(this.p.n));
    g.userData = { feet: this.feet, which: this.which, y: this.p.heights, node: this.node, nodes: this.nodes, now: null }; return g;
  }
}

interface Laid { feet: Foot[]; which: number[]; y: ArrayLike<number>; node?: number[]; nodes: number; now: number[] | null }
/** Light on the faces: sharp ones have their own direction, the corners of a skin share theirs. Stones lie between the two (a half behind the number of the corner), or the shadow on a side that turns from the sun would show its triangles. */
function shade(g: THREE.BufferGeometry, { node, nodes }: Laid) {
  if (!node) return;
  const p = g.attributes.position.array as Float32Array, n = g.attributes.normal.array as Float32Array, sum = new Float32Array(nodes * 3);
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
    for (let k = 0; k < 3; k++) { const j = i + k * 3, e = node[i / 3 + k], q = Math.floor(e) * 3; if (q >= 0) { sum[q] += x; sum[q + 1] += y; sum[q + 2] += z; } if (q < 0 || e % 1) { n[j] = x / l; n[j + 1] = y / l; n[j + 2] = z / l; } }
  }
  for (let i = 0; i < node.length; i++) { const q = Math.floor(node[i]) * 3; if (q < 0) continue; const l = Math.hypot(sum[q], sum[q + 1], sum[q + 2]) || 1, own = node[i] % 1 ? 1 : 0; for (let k = 0; k < 3; k++) n[i * 3 + k] = (own * n[i * 3 + k] + sum[q + k] / l) / (1 + own); }
  g.attributes.normal.needsUpdate = true;
}
/** Puts everything on the land, and again only when the land has changed. */
function settle(o: THREE.Object3D, ground: Ground) {
  o.traverse((m) => {
    const g = (m as THREE.Mesh).geometry as THREE.BufferGeometry | undefined, l = g?.userData as Laid | undefined; if (!g || !l?.feet) return;
    const now = l.feet.map((f) => f(ground)), old = l.now; if (old && now.every((v, i) => Math.abs(v - old[i]) < 0.005)) return; l.now = now;
    const p = g.attributes.position, a = p.array as Float32Array; for (let i = 0; i < p.count; i++) a[i * 3 + 1] = l.y[i] + now[l.which[i]];
    p.needsUpdate = true; shade(g, l); g.computeBoundingSphere(); g.computeBoundingBox();
  });
}
const groundOf = (o: THREE.Object3D, land: (x: number, z: number) => number | null, [mx, mz]: P2 = [0, 0], look = 0): Ground => {
  const c = Math.cos(look * rad), s = Math.sin(look * rad), { x: X, y: Y, z: Z } = o.position;
  return { at: (x, z) => (land(X + (x - mx) * c - (z - mz) * s, Z + (x - mx) * s + (z - mz) * c) ?? Y) - Y };
};
/** All piles of a model, one mesh for each material. */
class Works {
  private piles = new Map<Made, Pile>(); lit = new Pile(); /** Lawn: the lamps of a house do not reach it, and its soft slopes throw no hard shadows on themselves. */ lawn = new Pile(); green = new Sown(); more: THREE.Object3D[] = [];
  of(what: Made) { let p = this.piles.get(what); if (!p) this.piles.set(what, (p = new Pile())); return p; }
  /** The parts keep the numbers of the garden, the model stands at its middle. */
  done([x, z]: P2 = [0, 0], rest = 0) {
    const mesh = (p: Pile, what: Made) => { const one = new THREE.BoxGeometry(1, 1, 1); one.setAttribute('color', new THREE.BufferAttribute(new Float32Array(72), 3)); const m = made([one], what); m.geometry = p.geometry(); m.name = what; return m as THREE.Object3D; }, all = [...this.piles].map(([what, p]) => mesh(p, what));
    if (this.lawn.p.n) { const m = mesh(this.lawn, 'grass'); delete m.userData.flood; m.castShadow = false; all.push(m); }
    if (this.lit.p.n) { const m = lights([new THREE.BoxGeometry(1, 1, 1)], 0xffc983); m.geometry = this.lit.geometry(); all.push(m); }
    if (this.green.p.n) all.push(this.green.mesh());
    const g = group(...all, ...this.more); g.position.set(-x, 0, -z); const o = group(g); settle(o, { at: () => rest }); return o;
  }
}

// ---- What grows ----

/** Where each thing is in the picture of plants. All are grey, the plant gives them their colour. */
const ART = { leaf: [0, 0, 256, 256], spray: [256, 0, 256, 256], needle: [512, 0, 256, 256], bloom: [768, 0, 256, 256], blade: [0, 256, 256, 256], fern: [256, 256, 256, 256], strand: [512, 256, 256, 256], pad: [768, 256, 128, 128], lily: [896, 256, 128, 128], iris: [768, 384, 128, 128], plain: [952, 440, 16, 16], maple: [0, 512, 512, 512], lace: [512, 512, 512, 512] };
type Art = keyof typeof ART;
let drawn: THREE.CanvasTexture | undefined;
function plants() {
  if (drawn) return drawn;
  const k = document.createElement('canvas'); k.width = 1024; k.height = 1024; const c = k.getContext('2d')!, grey = (l: number, s = 0, h = 80) => `hsl(${h} ${s}% ${l}%)`;
  const at = (x: number, y: number, a: number, draw: () => void) => { c.save(); c.translate(x, y); c.rotate(a); draw(); c.restore(); };
  /** Somewhere in a round patch, the first ones deep inside and the last ones on top. */
  const patch = (n: number, k: number, x: number, r: number, draw: (i: number, x: number, y: number, a: number, t: number) => void, y = 128) => { for (let i = 0; i < n; i++) { const a = hash(i, k, 1) * tau, d = Math.sqrt(hash(i, k, 2)) * r * (0.8 + 0.2 * hash(Math.floor(a * 2.3), k, 3)); draw(i, x + Math.cos(a) * d, y + Math.sin(a) * d, a, i / n); } };
  c.lineCap = 'round';
  patch(230, 1, 128, 104, (i, x, y, a, t) => at(x, y, a + (hash(i, 4) - 0.5) * 2.2, () => { for (const e of sides) { c.fillStyle = grey(30 + 48 * t + e * 5 + 8 * hash(i, 5), 14); c.beginPath(); c.moveTo(-14, 0); c.quadraticCurveTo(0, e * 12, 16, 0); c.fill(); } }));
  // Leaves of the maple: small hands of seven fingers. The kind with cut leaves is nothing but fingers, long and thin, and hangs.
  const hand = new Path2D(); for (let q = -3; q < 4; q++) { const l = 23 - Math.abs(q) * 3.6, s = Math.sin(q * 0.54), d = Math.cos(q * 0.54); hand.moveTo(s * 2, -d * 2); hand.lineTo(d * l * 0.45 + s * 3.4, s * l * 0.45 - d * 3.4); hand.lineTo(d * l, s * l); hand.lineTo(d * l * 0.45 - s * 3.4, s * l * 0.45 + d * 3.4); hand.lineTo(-s * 2, d * 2); }
  patch(330, 2, 256, 226, (i, x, y, a, t) => at(x, y, a + (hash(i, 6) - 0.5) * 2.6, () => { c.fillStyle = grey(36 + 46 * t + 10 * hash(i, 7), 8); c.fill(hand); }), 768);
  const cut = new Path2D(); for (let q = -3; q < 4; q++) { const s = Math.sin(q * 0.4), d = Math.cos(q * 0.4), l = 46 - Math.abs(q) * 7; cut.moveTo(0, 0); cut.quadraticCurveTo(d * l * 0.6 + s * 2, s * l * 0.6, d * l, s * l * 0.86); }
  patch(330, 21, 768, 218, (i, x, y, a, t) => at(x, y - 10, pi / 2 + Math.cos(a) * -0.7 + (hash(i, 22) - 0.5) * 1.3, () => { c.strokeStyle = grey(34 + 46 * t + 14 * hash(i, 23), 8); c.lineWidth = 4.6; c.stroke(cut); }), 768);
  // Wisteria: bare twisted twigs, and thin clusters that hang from them.
  c.strokeStyle = grey(27, 10, 30); for (let i = 0; i < 9; i++) { c.lineWidth = 5 - (i % 3) * 1.3; c.beginPath(); c.moveTo(262, 26 + 8 * i); c.bezierCurveTo(330, 8 + 60 * hash(i, 31), 420, 90 * hash(i, 32), 506, 22 + 70 * hash(i, 33)); c.stroke(); }
  for (let i = 0; i < 26; i++) { const x = 268 + 232 * ((i + 0.5 * hash(i, 34)) / 26), y0 = 14 + 62 * hash(i, 35), l = 78 + 96 * hash(i, 36); for (let q = 0; q < 26; q++) { const t = q / 26, r = 10 * (1 - t) ** 0.8 + 1.5, s = hash(i, q, 37); c.fillStyle = grey(66 + 30 * s, 6, 270); c.beginPath(); c.ellipse(clamp(x + (hash(i, q, 38) - 0.5) * 2 * r, 262, 506), y0 + t * l, 3.4, 2.6, s * 3, 0, tau); c.fill(); } }
  patch(170, 3, 640, 106, (i, x, y, a, t) => { for (let q = 0; q < 15; q++) { const b = a * 0.35 - pi / 2 + (q / 14 - 0.5) * 3.4, l = 13 + 8 * hash(i, q, 8); c.strokeStyle = grey(24 + 48 * t + 18 * hash(i, q, 9), 12, 90); c.lineWidth = 2.1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke(); } });
  patch(120, 4, 896, 106, (i, x, y, a, t) => at(x, y, a, () => { if (i % 3 === 0 && t < 0.7) { c.fillStyle = grey(24 + 14 * t, 20, 100); c.beginPath(); c.ellipse(0, 0, 15, 7, 0, 0, tau); c.fill(); return; } for (let q = 0; q < 5; q++) { c.fillStyle = grey(66 + 26 * t + 6 * (q % 2)); c.beginPath(); c.ellipse(Math.cos(q * 1.257) * 8, Math.sin(q * 1.257) * 8, 8, 6, q * 1.257, 0, tau); c.fill(); } c.fillStyle = grey(52); c.beginPath(); c.arc(0, 0, 2.6, 0, tau); c.fill(); }));
  for (let i = 0; i < 26; i++) { const a = (hash(i, 10) - 0.5) * 1.5, l = 150 + 96 * hash(i, 11), x = 128 + a * 24, u = x + Math.sin(a) * l * 0.62, y = 511 - Math.cos(a * 0.7) * l; c.fillStyle = grey(40 + i * 1.7, 12); c.beginPath(); c.moveTo(x - 6, 511); c.quadraticCurveTo(x - 6 + a * 10, 511 - l * 0.6, u, y); c.quadraticCurveTo(x + 8 + a * 10, 511 - l * 0.55, x + 6, 511); c.fill(); }
  for (let i = 0; i < 7; i++) { const a = ((i + 0.5) / 7 - 0.5) * 2.5, bend = (t: number): P2 => [384 + Math.sin(a) * t * 122, 508 - Math.cos(a) * t * 215 + Math.abs(Math.sin(a)) * t * t * 80]; for (let q = 2; q < 26; q++) { const t = q / 26, [x, y] = bend(t), [u, v] = bend(t + 0.03), b = Math.atan2(v - y, u - x), l = 34 * Math.sin(pi * Math.min(1, t * 0.92 + 0.12)); for (const e of sides) { c.fillStyle = grey(48 + 26 * t + (e > 0 ? 8 : 0) + i, 14); at(x, y, b + e * 1.15, () => { c.beginPath(); c.ellipse(l / 2, 0, l / 2, 4, 0, 0, tau); c.fill(); }); } } }
  for (let i = 0; i < 15; i++) { const x = 524 + i * 16.4, l = 190 + 62 * hash(i, 12); for (let y = 258; y < 258 + l; y += 7) { const s = Math.sin(y / 34 + i) * 5; for (const e of sides) { c.fillStyle = grey(50 + 36 * hash(i, y, 13), 10); at(x + s, y, pi / 2 - e * 0.5, () => { c.beginPath(); c.ellipse(8, 0, 9, 3, 0, 0, tau); c.fill(); }); } } }
  c.fillStyle = grey(70, 12); c.beginPath(); c.moveTo(832, 320); c.arc(832, 320, 60, 0.25, tau - 0.12); c.fill(); c.strokeStyle = grey(58, 12); c.lineWidth = 2; for (let i = 1; i < 11; i++) { c.beginPath(); c.moveTo(832, 320); c.lineTo(832 + Math.cos(i * 0.57) * 54, 320 + Math.sin(i * 0.57) * 54); c.stroke(); }
  for (let q = 0; q < 3; q++) for (let i = 0; i < 10; i++) at(960, 320, ((i + q / 2) / 10) * tau, () => { c.fillStyle = grey(82 + q * 7); c.beginPath(); c.ellipse(38 - q * 11, 0, 22 - q * 4, 8, 0, 0, tau); c.fill(); }); c.fillStyle = '#e8c23a'; c.beginPath(); c.arc(960, 320, 9, 0, tau); c.fill();
  for (let i = 0; i < 3; i++) { at(832, 440, -pi / 2 + (i - 1) * 0.55, () => { c.fillStyle = grey(86); c.beginPath(); c.ellipse(30, 0, 24, 11, 0, 0, tau); c.fill(); }); at(832, 446, pi / 2 + (i - 1) * 1.1, () => { c.fillStyle = grey(68); c.beginPath(); c.ellipse(24, 0, 26, 13, 0, 0, tau); c.fill(); }); }
  c.fillStyle = '#fff'; c.fillRect(936, 424, 48, 48);
  drawn = new THREE.CanvasTexture(k); drawn.colorSpace = THREE.SRGBColorSpace; drawn.anisotropy = 4; return drawn;
}
const unit = ([x, y, z]: P3): P3 => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Plants out of cards with that picture on them, all in one mesh. */
class Sown {
  p = new Numbers(); private n = new Numbers(); private t: number[] = []; private c = new Numbers(); private which: number[] = []; private feet: Foot[] = []; private seed = 1;
  private r() { return hash(this.seed++, 41); }
  foot(f: Foot) { if (this.feet.at(-1) !== f) this.feet.push(f); return this; }
  private put(x: number, y: number, z: number, n: P3, u: number, v: number, c: RGB, l: number) { this.p.add(x, y, z); this.n.add(n[0], n[1], n[2]); this.t.push(u / 1024, 1 - v / 1024); this.c.add(c[0] * l, c[1] * l, c[2] * l); this.which.push(this.feet.length - 1); }
  /** One card: its middle, half of its width and of its height, and the way the light falls on it. */
  card(art: Art, m: P3, r: P3, u: P3, n: P3, colour: Colour, light = 1, both = false, low = light) {
    const [x, y, w, h] = ART[art], c = tone(colour);
    for (const i of both ? [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { const a = i === 1 || i === 2 ? 1 : -1, b = i > 1 ? 1 : -1; this.put(m[0] + r[0] * a + u[0] * b, m[1] + r[1] * a + u[1] * b, m[2] + r[2] * a + u[2] * b, n, a < 0 ? x + 1 : x + w - 1, b < 0 ? y + h - 1 : y + 1, c, b < 0 ? low : light); }
  }
  /** Half a ball, dark, so that nobody looks through a bush. */
  private core(m: P3, [a, h, b]: P3, colour: Colour, light: number, low = 0) {
    const [x, y] = ART.plain, c = tone(colour), N = 7, at = (i: number, k: number): P3 => { const e = low + ((pi / 2 - low) * i) / 2, q = (k / N) * tau; return [Math.cos(e) * Math.cos(q), Math.sin(e), Math.cos(e) * Math.sin(q)]; };
    for (let i = 0; i < 2; i++) for (let k = 0; k < N; k++) for (const [j, l] of i ? [[0, 0], [1, 0], [0, 1]] : [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) { const d = at(i + j, k + l); this.put(m[0] + d[0] * a, m[1] + d[1] * h, m[2] + d[2] * b, unit([d[0], d[1] + 0.8, d[2]]), x + 8, y + 8, c, light * (0.6 + 0.4 * d[1])); }
  }
  /** A clipped bush or a cushion of a tree: size is that of its cards, low where it ends below (0 at the middle, less for a whole ball). */
  mound(x: number, y: number, z: number, [a, h, b]: P3, colour: Colour, { art = 'leaf', n = 22, size = 0.62, low = 0, core = 0.5, shade: dark = 0.55, under = colour }: { art?: Art; n?: number; size?: number; low?: number; core?: number; shade?: number; under?: Colour } = {}) {
    if (core) this.core([x, y, z], [a * 0.86, h * 0.86, b * 0.86], under, core, low);
    const turn = this.r() * tau, s = size * Math.min(a, b);
    for (let i = 0; i < n; i++) {
      const up = Math.sin(low) + (1 - Math.sin(low)) * ((i + 0.6) / n), c = Math.sqrt(Math.max(0, 1 - up * up)), q = turn + i * 2.4, d: P3 = [c * Math.cos(q), up, c * Math.sin(q)], face = unit([d[0] / a + (this.r() - 0.5) * 0.4 / a, d[1] / h * 0.8 + 0.15, d[2] / b + (this.r() - 0.5) * 0.4 / b]);
      const r = unit(cross([0.05, 1, 0.02], face)), u = cross(face, r), w = s * (0.8 + 0.45 * this.r()), light = dark + (1 - dark) * Math.max(0, up) + 0.16 * (this.r() - 0.5);
      this.card(art, [x + d[0] * a * 0.88, y + d[1] * h * 0.9, z + d[2] * b * 0.88], [r[0] * w, r[1] * w, r[2] * w], [u[0] * w, u[1] * w, u[2] * w], unit([d[0], d[1] * 0.8 + 0.8, d[2]]), colour, light);
    }
  }
  /** Cards that stand upright and cross each other: reeds, irises, ferns. */
  tuft(art: Art, x: number, y: number, z: number, w: number, h: number, n: number, colour: Colour, light = 1) { const t = this.r() * pi; for (let i = 0; i < n; i++) { const a = t + (i / n) * pi; this.card(art, [x, y + h / 2, z], [(Math.cos(a) * w) / 2, 0, (Math.sin(a) * w) / 2], [0, h / 2, 0], [0.2 * Math.sin(a), 0.95, 0.2 * Math.cos(a)], colour, light, true, light * 0.6); } }
  /** Lies flat on the water. */
  flat(art: Art, x: number, y: number, z: number, r: number, colour: Colour) { const a = this.r() * tau, c = Math.cos(a) * r, s = Math.sin(a) * r; this.card(art, [x, y, z], [c, 0, s], [s, 0, -c], [0, 1, 0], colour, 0.85 + 0.3 * this.r()); }
  mesh() {
    const g = new THREE.BufferGeometry(); for (const [name, a] of [['position', this.p], ['normal', this.n], ['color', this.c]] as const) g.setAttribute(name, new THREE.BufferAttribute(a.all, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2));
    g.userData = { feet: this.feet, which: this.which, y: this.p.heights, nodes: 0, now: null } satisfies Laid;
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: plants(), alphaTest: 0.42, vertexColors: true, roughness: 0.88 })); m.name = 'green'; m.castShadow = m.receiveShadow = true; return m;
  }
}
const bark = 0x5b4a3b;
/** A pine that somebody has clipped into clouds for sixty years. lean: which way, and how far. */
function pine(w: Works, x: number, z: number, foot: Foot, h: number, k: number, lean = 0.9, colour = 0x5c7c42) {
  const wood = w.of(TIMBER).at().stand(foot), a = hash(k, 1) * tau, u = Math.cos(a) * lean, v = Math.sin(a) * lean, thick = Math.sqrt(h / 3), line = (t: number): P3 => [x + u * (Math.sin(t * 2.6) * 0.6 + t * 0.5) + 0.12 * Math.sin(t * 9 + k), t * h * 0.9 - 0.15, z + v * (Math.sin(t * 2.6) * 0.6 + t * 0.5) + 0.12 * Math.cos(t * 8 + k)];
  wood.stem(bark, Array.from({ length: 9 }, (_, i) => line(i / 8)), (t) => 0.17 * (1.12 - 0.85 * t) * thick, 7);
  w.green.foot(foot); const n = Math.round(4 + h * 1.1);
  for (let i = 0; i < n; i++) {
    const t = 0.42 + (0.58 * i) / (n - 1), p = line(t), b = i * 2.35 + k, out = i < n - 1 ? (1.12 - t) * h * 0.62 : 0, r = i === n - 1 ? h * 0.25 : h * (0.2 + 0.09 * hash(k, i, 2)), X = p[0] + Math.cos(b) * out, Z = p[2] + Math.sin(b) * out, Y = p[1] + 0.06 * h * (hash(k, i, 3) - 0.3);
    if (out) { const s = line(t - 0.07); wood.stem(bark, [s, [mix(s[0], X, 0.45), mix(s[1], Y, 0.3) - 0.02 * h, mix(s[2], Z, 0.45)], [X, Y, Z]], (q) => (0.055 - 0.032 * q) * thick, 5); }
    w.green.mound(X, Y - 0.05, Z, [r * 1.15, r * 0.42, r], blend(colour, colour, 0, 0.9 + 0.2 * hash(k, i, 4)), { art: 'needle', n: 18, size: 0.54, core: 0.34, shade: 0.5, low: -0.25 });
  }
}
/** A maple: a few stems and layers of small leaves. round: the kind with cut leaves, an umbrella that hangs almost down to the moss over grey twisted stems. */
function maple(w: Works, x: number, z: number, foot: Foot, h: number, k: number, colour: number, round = false) {
  const wood = w.of(TIMBER).at().stand(foot), tops: P3[] = []; w.green.foot(foot);
  for (let i = 0; i < (round ? 5 : 4); i++) {
    const a = i * (round ? 1.26 : 1.7) + k, r = h * (round ? 0.5 : 0.3), wild = round ? 0.9 : 0.3, line = Array.from({ length: 7 }, (_, j): P3 => { const t = j / 6, b = a + wild * Math.sin(t * 5 + i * 2 + k), d = 0.03 * h + r * t ** 1.15; return [x + Math.cos(b) * d, h * (round ? 0.52 : 0.68) * t ** 0.8 - 0.1, z + Math.sin(b) * d]; });
    wood.stem(round ? 0x6b6053 : 0x54483d, line, (t) => (round ? 0.034 : 0.027) * h * (1.15 - 0.85 * t), 7); tops.push(line[5]);
    if (!round) { const s = line[3], b = a + 0.9; wood.stem(0x54483d, [s, [s[0] + Math.cos(b) * h * 0.09, s[1] + h * 0.12, s[2] + Math.sin(b) * h * 0.09], [s[0] + Math.cos(b + 0.3) * h * 0.2, s[1] + h * 0.2, s[2] + Math.sin(b + 0.3) * h * 0.2]], (t) => 0.013 * h * (1.1 - 0.7 * t), 5); }
  }
  if (round) {
    w.green.mound(x, h * 0.44, z, [h * 0.95, h * 0.54, h * 0.88], colour, { art: 'lace', n: 44, size: 0.42, core: 0.42, shade: 0.6, low: -0.1 });
    for (let i = 0; i < 9; i++) { const a = (i * tau) / 9 + k, d = h * (0.62 + 0.12 * hash(k, i, 6)); w.green.mound(x + Math.cos(a) * d * 1.06, h * (0.36 + 0.1 * hash(k, i, 7)), z + Math.sin(a) * d, [h * 0.36, h * 0.3, h * 0.34], blend(colour, colour, 0, 0.88 + 0.26 * hash(k, i, 8)), { art: 'lace', n: 9, size: 0.86, core: 0, shade: 0.66, low: -0.35 }); } return;
  }
  for (let i = 0; i < 10; i++) { const a = i * 2.4 + k, d = i ? h * (0.24 + 0.16 * hash(k, i)) : 0, y = h * (i ? 0.56 + 0.3 * hash(k, i, 4) : 0.8), r = h * (0.24 + 0.08 * hash(k, i, 5)); w.green.mound(x + Math.cos(a) * d, y, z + Math.sin(a) * d, [r * 1.15, r * 0.6, r], blend(colour, colour, 0, 0.88 + 0.24 * hash(k, i, 6)), { art: 'maple', n: 17, size: 0.64, core: 0.3, shade: 0.52, low: -0.55 }); }
}
/** Low posts with a rope between them, as along nearly every path of the Japanese Garden. line: the middle of the path; off: how far beside it. */
function ropes(w: Works, line: P2[], off: number) {
  const p = w.of(TIMBER).at(), edge = line.map(([x, z], i): P2 => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x + ((b[1] - a[1]) / l) * off, z - ((b[0] - a[0]) / l) * off]; });
  const posts = edge.slice(1).flatMap((b, i): P2[] => { const a = edge[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.2)); return Array.from({ length: n }, (_, j) => [mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)]); }); posts.push(edge[edge.length - 1]);
  posts.forEach(([x, z], i) => {
    p.stand(on(x, z)).beam(0x4b4238, [x, -0.25, z], [x, 0.46, z], 0.05, 0.046, 6); if (!i) return;
    const [u, v] = posts[i - 1], at = (t: number, y: number): Corner[] => { const a = mix(u, x, t), b = mix(v, z, t), f = on(a, b, y), q: Corner = [a, 0.012, b, f]; return [q, [a - 0.01, -0.008, b - 0.01, f], [a + 0.01, -0.008, b + 0.01, f], q]; }; p.net([at(0, 0.38), at(0.5, 0.27), at(1, 0.38)], () => 0xa39a86);
  });
}

// ---- Ponds ----

/** One edge of the water: the shore around it, or that of an island. out: at each point the way to the land. */
interface Shore { ring: P2[]; out: P2[]; /** How far the bank reaches into the water. */ deep: number[]; /** How much of the lawn behind it there is room for, up to 1: a tongue of land has water on its other side too. */ room: number[]; isle: boolean; mid: P2 }
const area = (p: P2[]) => p.reduce((a, [x, z], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * z; }, 0) / 2;
/** Splits long sides of a ring. */
const fine = (p: P2[], most: number) => p.flatMap((a, i): P2[] => { const b = p[(i + 1) % p.length], k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / most)); return Array.from({ length: k }, (_, j) => [mix(a[0], b[0], j / k), mix(a[1], b[1], j / k)]); });
/** How a bank falls from the lawn to the water, 0 to 1: round at the edge and flat at its foot. */
const fall = (t: number) => 0.4 * t + 0.6 * smooth(t);
/** From this part of a bank on it lies below the water. */
const WET = 0.76;
/** The lawn behind the shore: metres back from it, how far below the land it ends, and how much it still follows the edge. */
const LAWN = [[4.6, -0.28, 0], [3.6, -0.1, 0.18], [2.6, -0.05, 0.6], [1.6, 0, 1]];
/**
 * A pond with planted banks. Its outline runs smoothly between that of OpenStreetMap and the shore of the map, which goes in steps of three metres.
 * The map cuts its ponds two metres deep into the land. So this water stands higher, close
 * below the lowest bank, and a soft bank leads down to it from wherever the land ends.
 */
class Pond {
  shores: Shore[]; private seen = new WeakMap<Ground, { water: number; top: number[][] }>();
  constructor(line: P2[], isles: P2[][], private low: number, wide: (x: number, z: number, out: P2) => number) {
    // Corners are rounded, but not where the shore is a wall.
    const rings = [line, ...isles].map((p, i) => { const r = fine(p, i ? 1.5 : 2), n = r.length; return r.map(([x, z], k): P2 => { if (wide(x, z, [0, 0]) < 1.5) return [x, z]; const a = r[(k + n - 1) % n], b = r[(k + 1) % n]; return [x / 2 + (a[0] + b[0]) / 4, z / 2 + (a[1] + b[1]) / 4]; }); }), walls = rings.flatMap((r) => r.map((a, i): [P2, P2] => [a, r[(i + 1) % r.length]]));
    this.shores = rings.map((ring, s) => {
      const n = ring.length, flip = area(ring) > 0 === !s ? 1 : -1, side = ring.map(([x, z], i): P2 => { const [u, v] = ring[(i + 1) % n], l = Math.hypot(u - x, v - z) || 1; return [(flip * (v - z)) / l, (flip * (x - u)) / l]; });
      const out = side.map(([x, z], i): P2 => { const [u, v] = side[(i + n - 1) % n], k = Math.max(0.75, 1 + x * u + z * v); return [(x + u) / k, (z + v) / k]; });
      const reach = (x: number, z: number, ox: number, oz: number) => {
        let far = 30;
        for (const [[ax, az], [bx, bz]] of walls) { const ex = bx - ax, ez = bz - az, d = -ox * ez + oz * ex; if (Math.abs(d) < 1e-6) continue; const t = ((ax - x) * ez - (az - z) * ex) / d, q = ((ax - x) * -oz + (az - z) * ox) / d; if (t > 0.3 && t < far && q >= 0 && q <= 1) far = t; }
        return far;
      }, deep = ring.map(([x, z], i) => Math.min(wide(x, z, out[i]), reach(x, z, out[i][0], out[i][1]) * 0.36)), // In a bend the lawn ends before its lines would cross.
      bend = ring.map(([x, z], i) => { const j = (i + 1) % n, u = ring[j][0] - x, v = ring[j][1] - z, l = Math.hypot(u, v) || 1, c = ((out[i][0] - out[j][0]) * u + (out[i][1] - out[j][1]) * v) / l; return c > 0 ? (l * 0.8) / c / LAWN[0][0] : 1; }), room = ring.map(([x, z], i) => Math.min(1, reach(x, z, -out[i][0], -out[i][1]) * 0.1, bend[i], bend[(i + n - 1) % n]));
      return { ring, out, room: room.map((r, i) => Math.min(r, room[(i + 1) % n], room[(i + n - 1) % n])), deep: deep.map((d, i) => Math.min(d, (deep[(i + 1) % n] + deep[(i + n - 1) % n]) / 2 + 0.3)), isle: s > 0, mid: [ring.reduce((a, p) => a + p[0], 0) / n, ring.reduce((a, p) => a + p[1], 0) / n] };
    });
  }
  /** Heights of the water and of the banks. Right at the shore the map answers with land or with water, so it is read a little way off. */
  known(g: Ground) {
    let k = this.seen.get(g); if (k) return k;
    const [main, ...isles] = this.shores, wet = Math.min(...main.ring.map(([x, z], i) => g.at(x - main.out[i][0] * 1.6, z - main.out[i][1] * 1.6))) + 0.7;
    const raw = main.ring.map(([x, z], i) => { let h = 0; for (const d of [1, 1.7, 2.5, 3.4]) { h = g.at(x + main.out[i][0] * d, z + main.out[i][1] * d); if (h > wet) break; } return h; }), n = raw.length, water = [...raw].sort((a, b) => a - b)[Math.floor(n * this.low)] - 0.2;
    k = { water, top: [raw.map((h, i) => Math.max(water + 0.16, 0.25 * raw[(i + n - 1) % n] + 0.5 * h + 0.25 * raw[(i + 1) % n]) + 0.06), ...isles.map(({ ring, mid: [x, z] }) => { const h = Math.max(...[0, 0.35, 0.6].flatMap((t) => ring.map(([u, v]) => g.at(mix(x, u, t), mix(z, v, t))))) ; return ring.map(() => Math.max(water + 0.3, h) + 0.08); })] };
    this.seen.set(g, k); return k;
  }
  water = (g: Ground) => this.known(g).water;
  /** The land d metres behind point i of the shore, or the nearest behind that which is not under water. */
  private behind(g: Ground, i: number, d: number) { const { ring, out } = this.shores[0], low = this.known(g).water - 1.2; let h = 0; for (let q = d; q < d + 3; q += 0.7) { h = g.at(ring[i][0] + out[i][0] * q, ring[i][1] + out[i][1] * q); if (h > low) return h; } return this.known(g).top[0][i]; }
  /** So far the bank stays level: the shore of the map goes in steps and must not look out from under it. */
  private lip(s: number, i: number) { return Math.min(1.15, this.shores[s].deep[i] * 0.72); }
  /** The point of the outer shore that is nearest to a place, as bank() counts them. */
  near(x: number, z: number) { let i = 0, d = Infinity; this.shores[0].ring.forEach(([u, v], j) => { const q = (u - x) ** 2 + (v - z) ** 2; if (q < d) { d = q; i = j; } }); return i; }
  /** A place on a bank. at: along the shore, counted in its points; f: 0 where the land ends, 1 at the foot of the bank below the water, less than 0 for metres back from the edge. */
  bank(s: number, at: number, f: number): Corner {
    const { ring, out, deep, room } = this.shores[s], n = ring.length, i = ((Math.floor(at) % n) + n) % n, j = (i + 1) % n, t = at - Math.floor(at), d = (q: number) => (f < 0 ? -f * room[q] : -mix(this.lip(s, q), deep[q], f)), dry = fall(clamp(f / WET, 0, 1)), wet = clamp((f - WET) / (1 - WET), 0, 1);
    return [mix(ring[i][0] + out[i][0] * d(i), ring[j][0] + out[j][0] * d(j), t), 0, mix(ring[i][1] + out[i][1] * d(i), ring[j][1] + out[j][1] * d(j), t), (g) => { const { water, top } = this.known(g); return mix(mix(top[s][i], top[s][j], t), water + 0.06, dry) - 0.42 * wet; }];
  }
  /** How high one stands on the bank, for those who leave the path. Nothing where the lawn of the map is the higher one. */
  over = (x: number, z: number, g: Ground) => {
    const { ring, out, deep, room } = this.shores[0]; let i = -1, near = 30; for (let j = 0; j < ring.length; j++) { const q = (ring[j][0] - x) ** 2 + (ring[j][1] - z) ** 2; if (q < near) { near = q; i = j; } } if (i < 0) return undefined;
    const { water, top } = this.known(g), e = (x - ring[i][0]) * out[i][0] + (z - ring[i][1]) * out[i][1], d = e > 0 ? e / room[i] : e, land = g.at(x, z), lip = this.lip(0, i); let h = top[0][i];
    if (d > 1.6) { const k = LAWN.findIndex(([q]) => d > q); if (k < 1) return undefined; const [a, y, m] = LAWN[k], [b, v, l] = LAWN[k - 1], t = (d - a) / (b - a); h = mix(land > water - 1.2 ? land : this.behind(g, i, d * room[i]), h, mix(m, l, t)) + mix(y, v, t); }
    else if (d < -lip) { const f = (-d - lip) / (deep[i] - lip) / WET; if (f > 1) return undefined; h = mix(h, water + 0.06, fall(f)); }
    return h > land + 0.03 ? h : undefined;
  };
  /** The banks themselves, and the sheet of water. */
  lay(w: Works, grass: number, slope: number, mud: number, tint: RGB) {
    const soil = w.lawn.at(), falls = [0, 0.1, 0.22, 0.36, 0.5, 0.63, WET, 0.88, 1];
    this.shores.forEach(({ ring, isle, mid: [x, z] }, s) => {
      const n = ring.length, top: Corner = [x, 0.3, z, this.bank(s, 0, 0)[3]], close = (r: Corner[]) => [...r, r[0]], line = (f: number) => close(ring.map((_, i) => this.bank(s, i, f)));
      const rows = isle ? [close(ring.map(() => top)), close(ring.map(([u, v], i): Corner => [mix(x, u, 0.55), 0.22, mix(z, v, 0.55), this.bank(s, i, 0)[3]]))] : LAWN.map(([d, y, k]) => k === 1 ? line(-d) : close(ring.map((_, i): Corner => { const q = this.bank(s, i, -d), top = q[3]!; return [q[0], y, q[2], (g) => mix(this.behind(g, i, d * this.shores[s].room[i]), top(g), k)]; }))), from = rows.length;
      soil.net([...rows, ...falls.map(line)], (i, k) => { const f = falls[i - from] ?? 0, l = 0.86 + 0.3 * hash(i, k % n, s + 2); return f < 0.6 ? blend(grass, slope, clamp(f * 2 + (hash(i, k % n, 9) - 0.5) * 0.9, 0, 1), l) : f < 0.8 ? blend(slope, mud, 0.45, l) : tone(mud); }, true, true);
    });
    const main = this.shores[0], ring = main.ring.map((_, i) => this.bank(0, i, 0.3)), pos: number[] = [], pile = new Pile();
    for (const t of THREE.ShapeUtils.triangulateShape(ring.map(([x, , z]) => new THREE.Vector2(x, z)), [])) { const q = t.map((i): Corner => [ring[i][0], 0, ring[i][2], this.water]), up = (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]) - (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) > 0; pile.face(0, ...(up ? q : [q[0], q[2], q[1]])); pos.push(0); }
    const g = pile.geometry(), n = g.attributes.position.count, colour = new THREE.BufferAttribute(new Float32Array(n * 4), 4); for (let i = 0; i < n; i++) colour.setXYZW(i, ...tint, 0.2);
    g.setAttribute('tint', colour); g.setAttribute('grid', new THREE.BufferAttribute(new Float32Array(n * 2).fill(99), 2));
    // The same program as in the lock at Ballard, which also draws where there is no haze.
    const m = waterMaterial(), compile = m.onBeforeCompile; m.customProgramCacheKey = () => 'lock water';
    m.onBeforeCompile = (s, r) => { compile.call(m, s, r); s.fragmentShader = '#ifndef USE_FOG\nconst vec3 fogColor = vec3(.34, .43, .51);\n#endif\n' + s.fragmentShader; };
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.name = 'water'; w.more.push(o);
  }
  /** A close row of low stones where the lawn ends at the water: worn ones, or, where cut says so, longer ones with a flat top. */
  hem(w: Works, s: number, seed: number, stones: number[], cut: (x: number, z: number) => boolean) {
    const n = this.shores[s].ring.length, p = w.of('stone');
    for (let a = 0, i = 0; a < n; i++) {
      const h = (k: number) => hash(i, k, seed), q = this.bank(s, a, 0.74), e = this.bank(s, a + 0.2, 0.74), per = Math.max(0.6, Math.hypot(e[0] - q[0], e[2] - q[2]) * 5), flat = cut(q[0], q[2]), long = flat ? 0.6 + 0.55 * h(1) : 0.48 + 0.7 * h(1) ** 1.6, high = 0.15 + 0.15 * h(2) + 0.1 * long; a += (long * (flat ? 1.02 : 0.98)) / per;
      p.at(q[0], q[2], Math.atan2(e[2] - q[2], e[0] - q[0]) / rad + (flat ? 5 : 24) * (h(4) - 0.5)).stand(this.water);
      if (flat) { const c = some(stones, i, 5), l = long / 2, r = 0.32 + 0.12 * h(6), y = 0.3 + 0.08 * h(7), at = (m: number, u: number): Corner[] => { const k = ([[-l, -r], [-l * 0.2, -r - 0.05 * h(8)], [l, -r], [l, r], [l * 0.3, r + 0.05 * h(9)], [-l, r]] as P2[]).map(([x, z]): Corner => [x * m, u, z * m]); return [...k, k[0]]; }, top: Corner = [0, y + 0.01, 0]; p.net([at(1, -0.5), at(1, y - 0.05), at(0.93, y), at(0.93, y).map(() => top)], (k) => blend(c, 0x59622f, k > 1 ? 0.3 * h(10) : 0, k > 1 ? 1.08 : 0.85), 'stone', true); continue; }
      if (h(3) < 0.05) continue; p.rock(0, -0.03, 0.1 * (h(5) - 0.5), long * 0.5, high, i * 3 + seed, some(stones, i, 5), 0x59622f);
    }
    p.at();
  }
}
/** Rafts of lily pads around some points, with a flower here and there. */
function lilies(w: Works, pond: Pond, rafts: [x: number, z: number, r: number, n: number][]) {
  w.green.foot(pond.water);
  rafts.forEach(([x, z, r, n], k) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + k, d = r * Math.sqrt((i + 0.5) / n), u = x + Math.cos(a) * d * 1.4 + hash(i, k) * 0.3, v = z + Math.sin(a) * d + hash(i, k, 2) * 0.3; w.green.flat('pad', u, 0.014 + (i % 7) * 0.002, v, 0.19 + 0.13 * hash(i, k, 3), some([0x6f8c46, 0x5f8040, 0x84934e, 0x86683f], i, k)); if (i % 13 === 5) w.green.flat('lily', u + 0.1, 0.05, v, 0.12, i % 2 ? 0xffffff : 0xf6c3d2); } });
}

// ---- Lanterns, fish and birds ----

const granite = 0x9a968a, worn = 0x86837a;
/** The tall kind: foot, shaft, table, fire box and a roof with curled corners. */
function lantern(w: Works, x: number, z: number, foot: Foot, k = 1, y = 0) {
  const p = w.of('stone').at(x, z, 20, y).stand(foot), t = (c: number, l: P2[], n = 6) => p.turned(c, l.map(([r, h]): P2 => [r * k, h * k]), 0, 0, n, 0, n > 8);
  t(worn, [[0, 0], [0.44, 0], [0.44, 0.1], [0.36, 0.2], [0.26, 0.3], [0, 0.3]]); t(granite, [[0.19, 0.28], [0.17, 0.74], [0.215, 0.78], [0.215, 0.88], [0.17, 0.92], [0.18, 1.4]], 10); t(granite, [[0.2, 1.36], [0.42, 1.52], [0.42, 1.62], [0, 1.62]]);
  t(worn, [[0.2, 1.62], [0.2, 2.02], [0, 2.02]]); t(granite, [[0, 1.98], [0.5, 1.98], [0.58, 2.1], [0.4, 2.17], [0.2, 2.32], [0.1, 2.36], [0, 2.36]]); t(worn, [[0.09, 2.34], [0.12, 2.42], [0.16, 2.5], [0.13, 2.6], [0.03, 2.74], [0, 2.76]], 9);
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) * (tau / 6); p.beam(granite, [Math.cos(a - 0.52) * 0.54 * k, 2.08 * k, Math.sin(a - 0.52) * 0.54 * k], [Math.cos(a - 0.52) * 0.6 * k, 2.2 * k, Math.sin(a - 0.52) * 0.6 * k], 0.045 * k, 0.03 * k); if (i % 3) w.lit.stand(foot).at(x + 0, z, 20 + (a / rad) + 90, y).box(0x2c2720, -0.065 * k, 0.065 * k, 1.7 * k, 1.94 * k, -0.18 * k, -0.176 * k); }
}
/** The low kind with a wide roof that carries the snow, on four bent legs. */
function snowy(w: Works, x: number, z: number, foot: Foot, k = 1, y = 0) {
  const p = w.of('stone').at(x, z, 30, y).stand(foot), t = (c: number, l: P2[], n = 6) => p.turned(c, l.map(([r, h]): P2 => [r * k, h * k]), 0, 0, n, 0, n > 8);
  for (let i = 0; i < 4; i++) { const a = (i * pi) / 2 + 0.4, c = Math.cos(a), s = Math.sin(a); p.beam(granite, [c * 0.42 * k, -0.05, s * 0.42 * k], [c * 0.4 * k, 0.24 * k, s * 0.4 * k], 0.09 * k, 0.09 * k).beam(granite, [c * 0.4 * k, 0.22 * k, s * 0.4 * k], [c * 0.18 * k, 0.44 * k, s * 0.18 * k], 0.1 * k, 0.1 * k); }
  t(granite, [[0, 0.4], [0.38, 0.4], [0.42, 0.5], [0, 0.52]]); t(worn, [[0.25, 0.5], [0.25, 0.8], [0, 0.8]]); t(0x6b6b5c, [[0, 0.78], [0.78, 0.78], [0.8, 0.84], [0.56, 0.98], [0.2, 1.08], [0, 1.1]], 12); t(granite, [[0.08, 1.06], [0.13, 1.14], [0.03, 1.28], [0, 1.3]], 8);
  for (let i = 0; i < 6; i++) if (i % 2) w.lit.stand(foot).at(x, z, 30 + (i + 0.5) * 60 + 90, y).box(0x2c2720, -0.09 * k, 0.09 * k, 0.56 * k, 0.75 * k, -0.225 * k, -0.22 * k);
}
/** A black post with a small lantern, as along the paths of the Arboretum. */
function pathLamp(w: Works, x: number, z: number, foot: Foot) {
  w.of(TIMBER).at(x, z).stand(foot).beam(0x17191a, [0, -0.3, 0], [0, 2.7, 0], 0.07, 0.055, 6).turned(0x17191a, [[0.05, 2.68], [0.1, 2.76], [0.13, 2.8], [0, 2.8]], 0, 0, 6).turned(0x17191a, [[0, 3.1], [0.2, 3.1], [0.06, 3.28], [0.03, 3.42], [0, 3.42]], 0, 0, 6);
  w.lit.at(x, z).stand(foot).turned(0xd8cfb4, [[0.1, 2.8], [0.16, 3.1]], 0, 0, 6);
}
/** A pile as one coloured geometry for what comes in many copies or moves. */
const solid = (draw: (p: Pile) => void) => { const p = new Pile(); draw(p); const g = p.geometry(); shade(g, g.userData as Laid); g.userData = {}; return g; };
const ball = (p: Pile, c: number, x: number, y: number, z: number, a: number, h: number, b: number, n = 7) => { const rows = [-1, -0.6, 0, 0.6, 1].map((u) => { const r = Math.sqrt(1 - u * u), q = Array.from({ length: n }, (_, i): Corner => [x + Math.cos((i / n) * tau) * a * r, y + u * h, z + Math.sin((i / n) * tau) * b * r]); return [...q, q[0]]; }); return p.net(rows, () => c); };
/** The head looks towards -z. */
const koi = () => solid((p) => { const skin = (i: number) => [0xb4451c, 0xc8b89a, 0xb4451c, 0x9c3a18, 0xc8b89a][i % 5], rows = [[-0.3, 0.02], [-0.2, 0.07], [-0.05, 0.085], [0.12, 0.062], [0.27, 0.022]].map(([z, r]): Corner[] => [[-r, 0, z], [0, r * 0.12, z], [r, 0, z]]); p.net(rows, (i) => skin(i)).face(0xb4451c, [0, 0.004, 0.25], [-0.1, 0.002, 0.4], [0, 0.003, 0.36], [0.1, 0.002, 0.4]); for (const s of sides) p.face(0xb9a98c, [s * 0.07, 0.002, -0.1], [s * 0.18, 0.001, -0.02], [s * 0.08, 0.002, 0.02]); });
const duck = () => solid((p) => { ball(p, 0x8c8275, 0, 0.07, 0, 0.1, 0.085, 0.19); ball(p, 0x5b3a28, 0, 0.1, -0.13, 0.065, 0.075, 0.07); ball(p, 0x24503d, 0, 0.23, -0.17, 0.048, 0.055, 0.06); ball(p, 0x2f2b28, 0, 0.12, 0.18, 0.045, 0.035, 0.08, 5); p.beam(0xc2a03c, [0, 0.22, -0.22], [0, 0.215, -0.29], 0.022, 0.014); });
/** A great blue heron that waits for a fish, a bird of one metre. Its neck and head follow in move(). */
function heron(w: Works, x: number, z: number, look: number, foot: Foot) {
  const p = w.of('stone').at(x, z, look).stand(foot); for (const s of sides) p.beam(0x5d5138, [s * 0.05, -0.05, 0.02], [s * 0.05, 0.42, 0], 0.012, 0.014); ball(p, 0x7d8c99, 0, 0.55, 0.03, 0.11, 0.12, 0.24); p.beam(0x5f6d7a, [0, 0.58, 0.1], [0, 0.44, 0.36], 0.09, 0.02, 6);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), head = new THREE.Mesh(solid((p) => { p.beam(0x9aa3aa, [0, 0, 0], [0, 0.17, -0.12], 0.05, 0.03, 6).beam(0x9aa3aa, [0, 0.16, -0.12], [0, 0.34, -0.04], 0.03, 0.026, 6); ball(p, 0xe9e7e0, 0, 0.37, -0.07, 0.034, 0.036, 0.06, 6); p.beam(0x23272b, [0, 0.4, -0.06], [0, 0.38, 0.1], 0.016, 0.004).beam(0xc99a3a, [0, 0.365, -0.12], [0, 0.35, -0.27], 0.014, 0.003); }), m);
  head.position.set(0, 0.6, -0.13); head.name = 'neck'; head.castShadow = true; const o = group(head); o.position.set(x, 0, z); o.rotation.y = -look * rad; o.name = 'heron'; return o;
}
/** Fish and ducks, each on its own round about a point of the pond. */
type Round = [x: number, z: number, a: number, b: number];
function swimmers(name: string, g: THREE.BufferGeometry, rounds: Round[], n: number) {
  // The water lets nothing through, so the fish lie on it as a thin, half clear picture.
  const fish = name === 'koi', m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, ...(fish && { transparent: true, opacity: 0.6, depthWrite: false, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -20 }) }), rounds.length * n);
  m.name = name; m.frustumCulled = false; m.castShadow = !fish; m.userData.rounds = rounds; return m;
}
function swim(o: THREE.Object3D, t: number) {
  const y = (o.userData.water as number) ?? 0;
  for (const [name, speed, size, up] of [['koi', 0.13, 0.8, 0.006], ['ducks', 0.045, 1.25, 0]] as const) {
    const m = o.getObjectByName(name) as THREE.InstancedMesh | undefined; if (!m) continue; const rounds = m.userData.rounds as Round[], n = m.count / rounds.length;
    for (let i = 0; i < m.count; i++) { const [x, z, A, B] = rounds[i % rounds.length], q = Math.floor(i / rounds.length), s = speed * (q % 2 && name === 'koi' ? -1 : 1), a = t * s + (q / n) * 2.6 + i, b = t * s * 1.31 + (q / n) * 2.2 + i * 1.7, k = 0.75 + 0.25 * hash(i, 3); place(m.instanceMatrix.array as Float32Array, i, x + Math.sin(a) * A * k, y + up + (name === 'ducks' ? 0.01 * Math.sin(t * 1.9 + i) : 0), z + Math.sin(b) * B * k, Math.atan2(Math.cos(a) * A * s, -Math.cos(b) * B * s * 1.31) + (name === 'koi' ? 0.22 * Math.sin(t * 5 + i) : 0), 0, size * (0.8 + 0.4 * hash(i, 4))); }
    m.instanceMatrix.needsUpdate = true;
  }
  const h = o.getObjectByName('heron'), neck = h?.getObjectByName('neck'); if (h && neck) { h.position.y = ((o.userData.perch as number) ?? 0); neck.rotation.set(0.1 * Math.sin(t * 0.37), 0.7 * Math.sin(t * 0.23) * Math.abs(Math.sin(t * 0.11)), 0); }
}

// ---- Everybody ----

/** Who stays in one place: where, which way they look in degrees, what they do, and what they stand on if it is not the land. */
type Stay = [x: number, z: number, look: number, ways: Doing[], foot?: Foot];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }
/** Draws them with everybody else in the city, and lets riders onto a bridge. Trees that the survey put where a building stands are taken out. */
function visit(stays: Stay[], [mx, mz]: P2 = [0, 0], turn = 0, floor?: (x: number, z: number, g: Ground) => number | undefined, felled: P3[] = []): Landmark['visit'] {
  const c = Math.cos(turn * rad), s = Math.sin(turn * rad), met = new WeakMap<THREE.Object3D, World>(), cleared = new WeakMap<World, Float32Array>();
  return (o, _t, _n, _x, _z, world) => {
    const { x: X, y: Y, z: Z } = o.position, out = (x: number, z: number): P2 => [X + (x - mx) * c - (z - mz) * s, Z + (x - mx) * s + (z - mz) * c], ground = () => o.userData.ground as Ground | undefined;
    const t = felled.length ? world.tile(X, Z)?.data : undefined;
    if (t && t.trees !== cleared.get(world)) {
      const holes = felled.map(([x, z, r]) => [...out(x, z), r]), keep = Array.from({ length: t.trees.length / 6 }, (_, i) => i).filter((i) => !holes.some(([x, z, r]) => Math.hypot(t.trees[i * 6] - x, t.trees[i * 6 + 2] - z) < r));
      if (keep.length < t.trees.length / 6) fell(t, keep); cleared.set(world, t.trees);
    }
    if (met.get(o) === world) return false; met.set(o, world);
    if (floor) world.walkways.push((u, v, _g, height) => { const g = ground(); if (!g || Math.abs(u - X) > 60 || Math.abs(v - Z) > 60) return undefined; const h = floor((u - X) * c + (v - Z) * s + mx, (v - Z) * c - (u - X) * s + mz, g); return h === undefined || Y + h > height + 1.3 ? undefined : Y + h; });
    const mine: World['bystanders'][number] = { x: 0, z: 0, bodies: [] }; let all: One[] = []; if (stays.length) world.bystanders.push(mine);
    mine.show = (dt, walkers, me) => {
      const { crowd, chill } = walkers, g = ground(); mine.bodies.length = 0; mine.x = me.x; mine.z = me.z; if (!crowd.cast.length || Math.hypot(X - me.x, Z - me.z) > 220) return;
      if (!all.length) stays.forEach((stay, i) => { const d = unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill); if (stay[3][0].startsWith('sit')) d.kit &= ~(bit('pack') | bit('purse')); const act = new Act(hash(i, 11)); act.to(stay[3][0], hash(i, 12)); all.push({ stay, dress: d, act, next: 3 + 9 * hash(i, 13), look: 0, aim: 0 }); });
      for (const q of all) {
        const [x, z, look, doing, foot] = q.stay, [u, v] = out(x, z), away = Math.hypot(u - me.x, v - me.z); if (away > 120) continue;
        q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(doing[Math.floor(Math.random() * doing.length)]); q.aim = (Math.random() - 0.5) * 1.3; } q.look += clamp((q.aim - q.look) * 3, -2, 2) * Math.min(dt, 0.1);
        if (away < 6) mine.bodies.push(u, v, 0.26); crowd.put(q.dress, q.act, u, foot && g ? Y + foot(g) : world.land(u, v) + 0.04, v, (look + turn) * rad, away, q.look, HOLDS[q.act.doing] ?? 0, 0);
      }
    };
    return false;
  };
}
/** Two or three who talk to each other. */
const chat = (x: number, z: number, n: number, r = 0.55): Stay[] => Array.from({ length: n }, (_, i): Stay => { const a = (i / n) * 360 + x * 40; return [x + Math.sin(a * rad) * r, z - Math.cos(a * rad) * r, a + 180, i % 2 ? ['standL', 'talk', 'drink'] : ['talk', 'standR', 'clasp']]; });
/** What fit() does for all of them. */
const stand = (mid: P2 = [0, 0], look = 0, more?: (o: THREE.Object3D, g: Ground) => void): Landmark['fit'] => (o, land) => { const g = groundOf(o, land, mid, look); o.userData.ground = g; settle(o, g); more?.(o, g); };
/** Lamps and windows. By day they do not shine at all, or the dark glass would look brown. */
const glow = (o: THREE.Object3D, night: number, power: number) => o.traverse((m) => { if (m.userData.lamp) ((m as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = night * power; });
const evening = (o: THREE.Object3D, night: number, power: number, reach: number) => { glow(o, night, 0.55); flood(o, night, 0xffcf96, power, reach); };

// ---- The pond of the Japanese Garden ----

/** Where the shore is no lawn: the landing in the northwest with its wall, and the north end, where the arbour stands in the water. */
const LANDING = (x: number, z: number) => x < -86 && z > -190.4 && z < -178.2, NORTHEND = (x: number, z: number) => z < -193.4 && x > -89.4;
const ARBOUR: P2 = [-85, -193.95];
const POND = new Pond([[-85.5, -195], [-84.5, -195.1], [-82, -194.5], [-80.5, -193.6], [-79.7, -192.5], [-79.3, -190.5], [-79.5, -181.5], [-79, -180.3], [-77.1, -178.5], [-76.9, -177.5], [-77.1, -176.5], [-78.7, -174.5], [-79.5, -172.4], [-82.5, -172.7], [-84, -172.2], [-85, -171.4], [-85.4, -170], [-84.9, -167], [-84, -165.6], [-82, -163.5], [-81, -163.1], [-80.5, -163.2], [-79.4, -164.5], [-79.5, -167], [-79, -169], [-78.5, -169.5], [-78, -169.4], [-75.5, -166], [-70, -161.6], [-66.6, -158], [-66.3, -157], [-66.2, -152.5], [-65.8, -151], [-62.8, -147], [-60.5, -144.8], [-59.2, -141], [-57.5, -139], [-56, -135.4], [-54.5, -133.6], [-54.2, -132.5], [-54.5, -129], [-55.5, -128.4], [-59.5, -130.8], [-61, -132.2], [-62, -132.5], [-62.5, -132], [-62.7, -131], [-62.3, -128.5], [-61.5, -126.9], [-57.5, -123.2], [-56.2, -121.5], [-54, -120], [-50.7, -117], [-49.7, -115], [-47.3, -112.5], [-46.5, -103.5], [-46.7, -102.5], [-48, -101.4], [-49.5, -101.2], [-52, -102.1], [-54, -104], [-58, -106.6], [-64.5, -108.4], [-65.5, -109], [-67.5, -115.8], [-68.5, -116.7], [-71.5, -117.8], [-72.4, -118.5], [-73.5, -120.3], [-75.3, -122], [-76.7, -126], [-78.6, -129], [-79.3, -132.5], [-79, -137], [-79.4, -141.5], [-78.7, -142.5], [-76.5, -144], [-75.1, -145.5], [-73, -146.7], [-71.5, -148.4], [-69.4, -150], [-69.4, -152.5], [-70.5, -154.9], [-71.5, -155.5], [-73.5, -155.4], [-75, -155], [-76.1, -154], [-77.5, -153.4], [-80, -153.1], [-81.5, -153.2], [-87, -158.1], [-91.5, -159.8], [-93, -161.7], [-95, -163], [-97, -164.9], [-100, -166.3], [-101.2, -167.5], [-101.1, -170.5], [-100.3, -172], [-98, -174.3], [-96, -175.7], [-94.4, -177.5], [-92.3, -179], [-91.8, -183.5], [-89.7, -186.5], [-90, -187.5], [-91.6, -189.5], [-91.7, -190.5], [-88, -194]], [], 0.2, (x, z, [ox]) => (NORTHEND(x, z) ? 1.8 : LANDING(x, z) ? 3.9 : ox > 0.25 ? 4.4 : 3.1));
const MIDST: P2 = [-74, -149];
/** The plank bridge crosses the narrow part in three steps to the side, as such bridges do. It covers the footbridge of the map. */
const PLANKS: Foot = (g) => Math.max(g.at(-73.6, -152.4), g.at(-61.4, -151.2)) + 0.12;
const LEGS: { x0: number; x1: number; z: number; w: number; y: (x: number) => Foot }[] = [
  { x0: -75.6, x1: -70.3, z: -152.3, w: 1.9, y: (x) => (g) => mix(g.at(-76, -152.3) + 0.05, PLANKS(g), clamp((x + 75.6) / 3.4, 0, 1)) }, { x0: -71.1, x1: -63.9, z: -151.75, w: 2.7, y: () => PLANKS }, { x0: -64.7, x1: -60, z: -150.75, w: 1.9, y: (x) => (g) => mix(PLANKS(g), g.at(-59.8, -150.75) + 0.05, clamp((x + 62) / 2, 0, 1)) }];
const planked = (x: number, z: number, g: Ground) => { const l = LEGS.find((q) => x > q.x0 - 0.2 && x < q.x1 + 0.2 && Math.abs(z - q.z) < q.w / 2 + 0.1); return l && l.y(x)(g) + 0.06; };
const grey = [0x8d877b, 0x979184, 0x827c70, 0x9d9789];
function plankBridge(w: Works) {
  const p = w.of(TIMBER).at(), floor = w.of('wood').at();
  LEGS.forEach(({ x0, x1, z, w: b, y }, k) => {
    const n = Math.round((x1 - x0) / 0.3); for (let i = 0; i < n; i++) { const x = mix(x0, x1, (i + 0.5) / n); floor.stand(y(x)).block(some(grey, i, k), x, -0.02 + 0.012 * hash(i, k), z, (x1 - x0) / n - 0.025, 0.07, b); }
    const line = (t: number): [number, Foot] => { const x = mix(x0, x1, t); return [x, y(x)]; };
    for (const s of sides) {
      const e = z + s * (b / 2 - 0.09); p.strip(0x6f6a5e, 6, line, e - 0.07, e + 0.07, -0.3, 0.2).strip(0x7d7769, 6, line, e - 0.055, e + 0.055, 0.86, 0.97);
      const m = Math.max(3, Math.round((x1 - x0) / 1.75) + 1); for (let i = 0; i < m; i++) { const x = mix(x0 + 0.1, x1 - 0.1, i / (m - 1)); p.stand(y(x)).block(0x75705f, x, -0.4, e, 0.13, 1.32, 0.13); if (x > -73 && x < -62) p.beam(0x55503f, [x, -4, e], [x, -0.1, e], 0.1, 0.1, 5); }
    }
  });
}
/** The platform for looking at the moon, on the west shore. */
const DECK = { x0: -82.7, x1: -76.2, z0: -138.4, z1: -134 }, decks = new WeakMap<Ground, number>();
/** Its floor: above the highest place of the land and of the bank below it. */
const MOONLIT: Foot = (g) => { let y = decks.get(g); if (y === undefined) decks.set(g, (y = Math.max(...[0, 0.33, 0.66, 1].flatMap((a) => [0, 0.5, 1].map((b) => { const x = mix(DECK.x0, DECK.x1, a), z = mix(DECK.z0, DECK.z1, b); return Math.max(g.at(x, z), POND.over(x, z, g) ?? -1e3); }))) + 0.12)); return y; };
function platform(w: Works) {
  const p = w.of(TIMBER).at().stand(MOONLIT), { x0, x1, z0, z1 } = DECK;
  for (let i = 0; i < 15; i++) w.of('wood').at().stand(MOONLIT).block(some(grey, i, 9), (x0 + x1) / 2, -0.07, mix(z0, z1, (i + 0.5) / 15), x1 - x0, 0.07, (z1 - z0) / 15 - 0.025);
  for (const s of [z0 + 0.1, z1 - 0.1]) p.box(0x5f5a4c, x0, x1, -0.3, -0.07, s - 0.07, s + 0.07); p.box(0x5f5a4c, x1 - 0.2, x1 - 0.06, -0.3, -0.07, z0, z1);
  const posts: P2[] = [...row(4, 5).map((q): P2 => [q - 78.75, z0 + 0.1]), ...row(4, 5).map((q): P2 => [q - 78.75, z1 - 0.1]), ...row(2, 1.4).map((q): P2 => [x1 - 0.1, (z0 + z1) / 2 + q])];
  for (const [x, z] of posts) p.block(0x6f6958, x, -0.35, z, 0.12, 1.35, 0.12).beam(0x4d4839, [x, -4, z], [x, -0.2, z], 0.1, 0.1, 5);
  for (const y of [0.52, 0.92]) { for (const s of [z0 + 0.1, z1 - 0.1]) p.box(0x7d7769, -81.3, x1 - 0.04, y, y + 0.1, s - 0.05, s + 0.05); p.box(0x7d7769, x1 - 0.15, x1 - 0.05, y, y + 0.1, z0 + 0.1, z1 - 0.1); }
  for (const z of [-137.3, -135.1]) { p.block(0x857f70, -79.6, 0.36, z, 1.9, 0.08, 0.42); for (const x of [-80.3, -78.9]) p.block(0x6b6657, x, 0, z, 0.1, 0.36, 0.36); }
}
/** The arbour with wisteria at the north end. It looks south over the pond, and its front posts stand in the water. */
function arbour(w: Works) {
  const f = on(ARBOUR[0], ARBOUR[1] - 2, -0.08), p = w.of(TIMBER).at(...ARBOUR).stand(f), old = 0x6f675b;
  for (const x of row(3, 5.2)) { p.beam(old, [x, -3.4, 1.35], [x, 2.36, 1.35], 0.1, 0.085, 7).beam(old, [x, -0.5, -1.35], [x, 2.36, -1.35], 0.1, 0.085, 7).box(0x5a5040, x - 0.06, x + 0.06, 2.42, 2.54, -1.9, 1.9); }
  for (const z of sides) p.box(0x51483a, -3.2, 3.2, 2.3, 2.43, z * 1.35 - 0.06, z * 1.35 + 0.06); for (const x of row(11, 6.2)) p.box(0x5d5343, x - 0.03, x + 0.03, 2.54, 2.6, -1.95, 1.95);
  // The bench, and the old stems that climb up behind it and lie twisted over the beams.
  p.box(0x6d675a, -1.3, 1.3, 0.4, 0.47, -1.02, -0.62); for (const x of sides) p.block(0x5f594d, x, 0, -0.82, 0.12, 0.4, 0.34);
  for (const [x, a, b] of [[-2.45, 1, 0.9], [2.4, -1, -0.8], [0.15, 1, 1.2]]) p.stem(0x5e5245, Array.from({ length: 21 }, (_, i): P3 => { const t = i / 20; return t < 0.45 ? [x + 0.13 * Math.sin(t * 21), t * 5.7 - 0.1, -1.22 + 0.13 * Math.cos(t * 21)] : [x + a * (t - 0.45) * 5.4, 2.62 + 0.09 * Math.sin(t * 26), -1.1 + (t - 0.45) * 3.6 * b + 0.25 * Math.sin(t * 13)]; }), (t) => 0.085 * (1.15 - 0.85 * t), 6);
  for (let i = 0; i < 9; i++) { const x = (hash(i, 51) - 0.5) * 6.6, z = (hash(i, 52) - 0.5) * 3.4, a = hash(i, 53) * tau; p.stem(0x64584a, [[x, 2.62, z], [x + Math.cos(a) * 0.5, 2.78, z + Math.sin(a) * 0.4], [x + Math.cos(a + 0.7) * 1.1, 2.66, z + Math.sin(a + 0.7) * 0.8]], (t) => 0.026 * (1.2 - t), 4); }
  // A thin veil of pale clusters around the edge and below the beams, with the twigs showing.
  const g = w.green.foot(f), pale = [0xe8d6e0, 0xdcc8d8, 0xf0e4e8, 0xd6c0d0];
  for (let i = 0; i < 74; i++) {
    const rim = i < 50, side = i % 5, t = hash(i, 1) - 0.5, u = rim ? (side < 4 ? t * 6.9 : (i % 2 ? 1 : -1) * 3.35) : t * 6.2, v = rim ? (side < 4 ? (side < 3 ? 1.75 : -1.75) + 0.3 * (hash(i, 2) - 0.5) : (hash(i, 2) - 0.5) * 3.4) : (hash(i, 2) - 0.5) * 3, a = (rim && side < 4 ? 0 : hash(i, 3) * pi) + (hash(i, 4) - 0.5) * 0.9, h = 0.3 + 0.16 * hash(i, 5);
    g.card('spray', [ARBOUR[0] + u, 2.72 - h * 0.8 + 0.14 * hash(i, 6), ARBOUR[1] + v], [Math.cos(a) * 0.62, 0.05 * (hash(i, 7) - 0.5), Math.sin(a) * 0.62], [0.06 * (hash(i, 8) - 0.5), h, 0.12 * (hash(i, 9) - 0.5)], [0, 1, 0.1], some(pale, i), 1.08, true, 0.86);
  }
  for (let i = 0; i < 22; i++) { const a = hash(i, 11) * tau, x = ((i % 11) / 10 - 0.5) * 6.4, z = (i < 11 ? 0.8 : -0.8) + 0.5 * (hash(i, 12) - 0.5); g.card(i % 4 ? 'spray' : 'leaf', [ARBOUR[0] + x, 2.74 + 0.08 * hash(i, 13), ARBOUR[1] + z], [Math.cos(a) * 0.66, 0.1, Math.sin(a) * 0.66], [Math.sin(a) * 0.6, 0.16, -Math.cos(a) * 0.6], [0, 1, 0], i % 4 ? some(pale, i, 3) : 0x7f8f52, 1, true); }
}
/** The wall of dark split stone above the landing in the northwest, with the long hedge of azaleas on it and the steps through it. s: metres along it, d: metres behind its face. */
const WALL = { x: -106.3, z: -179, long: 11.9, look: -37.2, top: 1.16, gap: 8.4 }, WALLU = Math.cos(WALL.look * rad), WALLV = Math.sin(WALL.look * rad);
const onWall = (s: number, d: number): P2 => [WALL.x + s * WALLU + d * WALLV, WALL.z + s * WALLV - d * WALLU];
/** The two halves of the wall beside the steps. */
const HALVES: P2[] = [[0, WALL.gap - 1.02], [WALL.gap + 1.02, WALL.long]];
/** How high one stands on the steps and on the way down behind them. */
const climb = (x: number, z: number, g: Ground) => {
  const a = x - WALL.x, b = z - WALL.z, s = a * WALLU + b * WALLV, d = a * WALLV - b * WALLU; if (Math.abs(s - WALL.gap) > 1.05 || d < -0.62 || d > 4.4) return undefined;
  const h = g.at(...onWall(WALL.gap, 0)) + WALL.top; return d < 1.5 ? mix(g.at(...onWall(WALL.gap, -0.7)), h, (d + 0.62) / 2.12) : mix(h, g.at(...onWall(WALL.gap, 4.5)), smooth(clamp((d - 2.2) / 2.2, 0, 1)));
};
const FLOWERS = [0xdb3a30, 0xc42c3a, 0xe05a34, 0xbd2852, 0xdd7a48, 0xcf4c72];
function stoneWall(w: Works) {
  const p = w.of('stone').at(WALL.x, WALL.z, WALL.look), rocks = [0x65645e, 0x74726a, 0x595853, 0x7e7b71, 0x6b665b], foot = (s: number) => on(...onWall(s, 0));
  /** One stone of the face: it bulges, and its edges go back behind those beside it. */
  const fitted = (s0: number, s1: number, y0: number, y1: number, k: number) => {
    const X = (s0 + s1) / 2, Y = (y0 + y1) / 2, c = some(rocks, k, 3), rows = [[1.04, -0.08], [0.95, 0.05], [0.72, 0.12]].map(([m, out], j) => { const q = Array.from({ length: 9 }, (_, i): Corner => { const a = ((i + 0.5) / 9) * tau, e = m * (0.95 + 0.1 * hash(k, i, 2)), u = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.55 * e * (s1 - s0) / 2, v = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.55 * e * (y1 - y0) / 2; return [X + u, Y + v, out + (j === 2 ? 0.045 * Math.cos(a - hash(k, 5) * tau) : 0) - (Y + v) * 0.13]; }); return [...q, q[0]]; }), m: Corner = [X, Y, 0.125 - Y * 0.13];
    p.stand(foot(X)).net([...rows, rows[0].map(() => m)], (r, i) => (r > 1 ? blend(c, 0x5d6436, 0.08, 0.94 + 0.1 * hash(k, r, 9)) : r ? blend(c, 0x5d6436, hash(k, i % 9, 4) < 0.3 ? 0.55 : 0.1, 0.78 + 0.2 * hash(k, i % 9, r)) : blend(0x2b2c23, c, 0.15)), 'stone', true);
  };
  HALVES.forEach(([a, b], e) => {
    p.stand(foot((a + b) / 2)).face(0x2a2b22, [a, -0.4, -0.04], [b, -0.4, -0.04], [b, WALL.top, -0.2], [a, WALL.top, -0.2]);
    for (let r = 0; r < 3; r++) { const n = Math.max(2, Math.round((b - a) / [1, 0.84, 0.92][r])), edge = (i: number) => mix(a, b, i <= 0 ? 0 : i >= n ? 1 : (i + (r % 2 ? 0.32 : 0) + 0.34 * (hash(i, r, e) - 0.5)) / n), at = (i: number, q: number) => [-0.28, 0.46, 0.86, 1.2][q] + (q % 3 ? 0.09 * (hash(i, q, 8) - 0.5) : 0); for (let i = 0; i < n; i++) fitted(edge(i), edge(i + 1), at(i, r), at(i, r + 1), i + r * 17 + e * 60); }
  });
  // The earth behind it, which runs out towards the upper path.
  const soil = w.of('grass').at(WALL.x, WALL.z, WALL.look), back = [[0.12, 1.12], [0.9, 1.17], [1.9, 1.1], [2.8, 0.68], [3.6, 0.22], [4.4, -0.16]];
  const lawn = (from: number, list: number[], first = 0.12) => soil.net(back.map(([d, y]) => list.map((s): Corner => { const q = Math.max(d, first), t = smooth(clamp((q - 1) / 3.4, 0, 1)), A = onWall(s, 0), B = onWall(s, q), end = s < 0 || s > WALL.long; return [s, end ? y * 0.05 - 0.05 : y, -q, (g) => mix(g.at(...A), g.at(...B), t)]; })), (i, k) => blend(0x4a5a2a, 0x5a6a30, hash(i, k, from), 0.9 + 0.2 * hash(i, k, 4)), true, true);
  const run = (a: number, b: number) => Array.from({ length: 6 }, (_, i) => mix(a, b, i / 5)); lawn(1, [-0.9, -0.05, ...run(...HALVES[0])]); lawn(2, [HALVES[0][1], HALVES[1][0]], 1.45); lawn(3, [...run(...HALVES[1]), WALL.long + 0.05, WALL.long + 0.9]);
  // Broad steps between two cheeks of rock, and a gravel path over the top.
  const up = foot(WALL.gap); for (let i = 0; i < 7; i++) p.stand(up).box(some([0x8d8b83, 0x99968d, 0x83817a], i, 6), WALL.gap - 1 - 0.05 * hash(i, 61), WALL.gap + 1 + 0.05 * hash(i, 62), ((i + 1) / 7) * WALL.top - 0.21, ((i + 1) / 7) * WALL.top, -(-0.62 + (i + 1) * 0.303 + 0.07), 0.62 - i * 0.303);
  soil.net([1.48, 2.2, 3, 3.8, 4.5].map((d) => [-0.92, 0, 0.92].map((q): Corner => { const [x, z] = onWall(WALL.gap + q, d); return [WALL.gap + q, 0.035, -d, (g) => climb(...onWall(WALL.gap, Math.min(d, 4.39)), g) ?? g.at(x, z)]; })), () => 0x8a8577); soil.at();
  for (const e of sides) [[-0.35, 0.34, 0.42], [0.2, 0.66, 0.5], [0.75, 0.98, 0.46], [1.3, 1.22, 0.42]].forEach(([d, h, r], i) => { const [x, z] = onWall(WALL.gap + e * 1.42, d); p.at(x, z, WALL.look).stand(on(x, z)).rock(0, 0, 0, r, h, i * 5 + e + 90, some(rocks, i, e + 4), 0x5d6436); if (i % 2) w.green.foot(on(x, z)).tuft('fern', x - e * 0.2 * WALLU, h * 0.8, z - e * 0.2 * WALLV, 0.9, 0.5, 3, 0x7ea04c); });
  for (const s of [-0.3, WALL.long + 0.3]) { const [x, z] = onWall(s, 0.35); p.at(x, z).stand(on(x, z)).rock(0, 0, 0, 0.72, 1.02, s < 0 ? 71 : 72, rocks[0], 0x5d6436); } p.at();
  // The hedge: one long cushion, red and green in turns, which hangs over the edge.
  for (const [a, b] of HALVES) for (let s = a + 0.2, i = Math.round(a); s < b; s += 0.5, i++) for (const [d, y, R, H, low] of [[0.1, 1.2, 0.55, 0.42, -0.45], [0.75, 1.32, 0.66, 0.5, -0.3]]) {
    const [x, z] = onWall(s + 0.24 * (d > 0.5 ? 1 : 0), d), red = hash(Math.floor((s + d) / 1.3), 5, 2) < 0.72; if (d < 0.5 && i % 5 === 4) { w.green.foot(foot(s)).tuft('fern', x, 0.5, z, 0.8, 0.5, 2, 0x86a34c); continue; }
    w.green.foot(foot(s)).mound(x, y, z, [R * 1.1, H * (0.9 + 0.25 * hash(i, 6)), R], red ? some(FLOWERS, Math.floor(s / 1.7), 1) : some([0x7f9440, 0x92a04a, 0x6d8a3a], i), { art: red ? 'bloom' : 'leaf', n: 16, size: 0.62, core: 0.5, under: 0x3f5524, low });
  }
}
/** A flat stone. Each of its corners lies on the land. */
function lying(p: Pile, c: Colour, q: P2[], up: number) { const top = q.map(([x, z]): Corner => [x, 0, z, on(x, z, up)]), low = top.map(([x, , z, f]): Corner => [x, -0.22, z, f]), edge = blend(c, c, 0, 0.72); p.face(c, ...top); top.forEach((_, i) => { const k = (i + 1) % top.length; p.face(edge, low[i], low[k], top[k], top[i]); }); }
/** Broad flat stones in the lawn down to the landing. */
function slabs(p: Pile, a: P2, b: P2, n: number, w = 1.5) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / l, v = (b[1] - a[1]) / l; p.at();
  for (let i = 0; i < n; i++) { const e = (k: number) => 0.03 * hash(i, k, n), h = (w / 2) * (0.92 + 0.14 * hash(i, 7)), at = (s: number, d: number): P2 => [a[0] + u * s - v * d, a[1] + v * s + u * d], s0 = (i / n) * l + 0.03, s1 = ((i + 1) / n) * l - 0.03; lying(p, blend(some([0x8f8f8a, 0x999893, 0x85857f], i, n), 0x8a8a84, 0.4), [at(s0 + e(1), -h), at(s0 + e(2), h), at(s1 - e(3), h), at(s1 - e(4), -h)], 0.09); }
}

/** What grows along a shore. rocks, flowers: how much of it; the rest are cushions of green, ferns and irises. */
interface Bed { rocks: number; flowers: number; hues: number[]; greens: number[]; stone: number[]; free: [number, number, number][]; /** Where the lawn ends at cut stones, with nothing on it. */ cut?: (x: number, z: number) => boolean }
function border(w: Works, pond: Pond, s: number, step: number, seed: number, bed: Bed) {
  const n = pond.shores[s].ring.length, stone = w.of('stone').at(), clear = ([x, , z]: Corner, r: number) => !bed.free.some(([u, v, q]) => Math.hypot(x - u, z - v) < q + r) && !bed.cut?.(x, z);
  pond.hem(w, s, seed, bed.stone, (x, z) => !!bed.cut?.(x, z)); stone.at();
  /** Planting comes in groups: how dense it is here. */
  const wave = (a: number, k: number) => { const q = a / 7, i = Math.floor(q), t = q - i; return mix(hash(i, k, seed), hash(i + 1, k, seed), t * t * (3 - 2 * t)); };
  for (let a = 0, i = seed; a < n - step / 2; a += step, i++) {
    const h = (k: number) => hash(i, k, seed), deep = pond.shores[s].deep[Math.floor(a)], big = clamp(deep / 3, 0.35, 1), thick = wave(a, 1), wet = wave(a, 2), rock = pond.bank(s, a, 0.62 + 0.2 * h(1));
    // Where two shores come close to each other the bank is steep, and rocks hold it.
    if (deep < 1.7 && !bed.cut?.(rock[0], rock[2])) for (const f of [0.26, 0.6]) { const q = pond.bank(s, a + 0.3 * h(3), f); stone.rock(q[0], -0.12, q[2], 0.5 + 0.2 * h(4), 0.5, i * 7 + f * 10, some(bed.stone, i, 9), 0x59622f, q[3]); }
    else if (h(2) < bed.rocks * (1.25 - 0.5 * thick) && clear(rock, 0.4)) { const r = (0.44 + 0.5 * h(3) ** 1.5) * (0.6 + 0.4 * big); stone.rock(rock[0], -0.05, rock[2], r, r * (0.62 + 0.4 * h(4)), i * 3 + seed, some(bed.stone, i, 3), 0x59622f, rock[3]); }
    if (wet > 0.52) { const q = pond.bank(s, a + 0.5, 0.7), H = 0.75 + 0.45 * h(7); if (clear(q, 0.3)) { w.green.foot(q[3]!).tuft('blade', q[0], 0, q[2], 1.1, H, 3, some([0x7d9d50, 0x6d8f48, 0x8da552], i)); if (h(6) < 0.6) for (let e = 0; e < 3; e++) w.green.card('iris', [q[0] + 0.5 * (h(8 + e) - 0.5), H * 0.84 + 0.09 * e, q[2] + 0.5 * (h(12 + e) - 0.5)], [0.1, 0, 0.06], [0, 0.11, 0], [0, 1, 0], some([0x8f72dc, 0xf4f0ff, 0xf0d45a], Math.floor(a / 9), seed), 1.2, true); } }
    else if (h(6) < 0.25 && deep > 1.7) { const q = pond.bank(s, a + 0.4, 0.45); if (clear(q, 0.3)) w.green.foot(q[3]!).tuft('fern', q[0], -0.03, q[2], 1.35, 0.78, 3, 0x7ea04c); }
    for (let r = 0; r < (deep > 2.4 ? 2 : 1) + (thick > 0.6 ? 1 : 0); r++) {
      if (h(20 + r) > 0.3 + 1.1 * thick) continue; const q = pond.bank(s, a + h(22 + r), r > 1 ? -0.9 : r ? 0.42 : deep > 1.2 ? 0.08 : -0.5), flower = h(24 + r) < bed.flowers, R = (0.4 + 0.3 * h(26 + r) + 0.35 * thick) * (0.7 + 0.3 * big); if (!clear(q, R)) continue;
      w.green.foot(q[3]!).mound(q[0], -0.08, q[2], [R * 1.2, R * (0.72 + 0.3 * h(28 + r)), R * 1.05], flower ? some(bed.hues, Math.floor(i / 2), r) : some(bed.greens, i, r), { art: flower ? 'bloom' : h(30 + r) < 0.2 ? 'needle' : 'leaf', n: 16, size: 0.62, core: 0.46, under: flower ? 0x3f5524 : undefined });
    }
  }
}
const STONE = [0x74726a, 0x827e73, 0x62605a, 0x8a8577], GREENS = [0x67873c, 0x557838, 0x7d9c44, 0x486c36, 0x8a9e50];
const GRIPS: Foot = (g) => PLANKS(g) + 0.06;
/** On the land or on the bank, whichever is higher. */
const lawnOf = (pond: Pond) => (x: number, z: number, up = 0): Foot => (g) => Math.max(g.at(x, z), pond.over(x, z, g) ?? -1e3) + up;
/** A stone that lies in the water. */
const wetStone = (w: Works, pond: Pond, x: number, z: number, r: number, h: number, k: number) => w.of('stone').at().rock(x, 0, z, r, h, k, STONE[k % 4], 0x6a6c34, pond.water);
/** Where the heron waits, and the big flat stone with the lantern at the south end. */
const PERCH = POND.bank(0, POND.near(-84.2, -165.8), 0.66), FLATROCK = POND.bank(0, POND.near(-59.4, -107.2), 0.86);
function japanese() {
  const w = new Works(), { water } = POND, land = lawnOf(POND);
  POND.lay(w, 0x55672e, 0x4a5b29, 0x2e2d25, [0.19, 0.215, 0.135]);
  plankBridge(w); platform(w); arbour(w); stoneWall(w);
  const stone = w.of('stone'); slabs(stone, [-107.2, -175.5], [-92.8, -186.2], 24, 2.1); slabs(stone, [-96.2, -181.4], [-93.9, -178.9], 5, 1.5);
  const free: Bed['free'] = [[-79.5, -136.2, 3.4], [-75, -152.3, 1.6], [-60.6, -150.9, 1.6], [-67.5, -151.8, 4.4], [-92.4, -180.4, 2.6], [-60.6, -129.8, 3.6], [FLATROCK[0], FLATROCK[2], 1.4], [-85, -194, 1.4]];
  border(w, POND, 0, 1.18, 3, { rocks: 0.24, flowers: 0.27, hues: [...FLOWERS, 0xe9e6dc, 0xdc86a6, 0xa8479e], greens: GREENS, stone: STONE, free, cut: LANDING });
  // The white beach of round stones on the spit, with its pines.
  const from = POND.near(-58, -129.9), to = POND.near(-61.5, -126.9), many = 36; for (let i = 0; i < many * 5; i++) { const q = POND.bank(0, mix(from, to, (Math.floor(i / 5) + 0.8 * hash(i, 1)) / many), 0.4 + 0.095 * ((i % 5) + 0.8 * hash(i, 2))); stone.rock(q[0], -0.02, q[2], 0.17 + 0.09 * hash(i, 3), 0.1 + 0.05 * hash(i, 4), i + 200, some([0xb9b4a6, 0xa5a093, 0xc8c3b6, 0x948f83], i), 0x9b978b, q[3]); }
  for (const [x, z, h, k] of [[-82.4, -170.6, 2.5, 3], [-81.6, -166.2, 2.1, 8], [-83.4, -167.8, 1.8, 15]]) pine(w, x, z, land(x, z), h, k, 1);
  for (const [x, z, h, k] of [[-57.4, -126.2, 2.9, 5], [-54.2, -122.4, 3.3, 12], [-50.8, -130.9, 3.7, 21], [-82.6, -127.9, 3, 27], [-79.4, -146.4, 2.8, 33], [-95.7, -174.4, 1.9, 41], [-72.4, -159.1, 3.4, 47], [-88.6, -144.6, 3.4, 53]]) pine(w, x, z, land(x, z), h, k, 0.9, k % 2 ? 0x5c7c42 : 0x68864a);
  for (const [x, z, h, k, c] of [[-61.8, -144.2, 5.2, 2, 0x86a544], [-74.4, -181.2, 4.8, 6, 0x95ad4a], [-57.4, -97.8, 4.4, 9, 0xb24a33], [-76.6, -110.3, 4.6, 11, 0x86a544]] as const) maple(w, x, z, land(x, z), h, k, c);
  for (const [x, z, h, k, c] of [[-66.2, -170.4, 1.9, 4, 0xa63d3a], [-86.6, -121.2, 1.7, 7, 0x9c3240], [-60.6, -98.4, 1.7, 14, 0xc8553a]] as const) maple(w, x, z, land(x, z), h, k, c, true);
  // The weeping willow on the east shore.
  const tree: P2 = [-75.7, -174.4], f = land(...tree), trunk = w.of(TIMBER).at(...tree).stand(f); trunk.stem(0x5d5344, [[0, -0.3, 0], [0.06, 0.8, -0.05], [0.22, 1.5, 0.08], [0.2, 2.1, 0.1]], (t) => 0.27 - 0.08 * t, 8); for (let i = 0; i < 6; i++) { const a = i * 1.05; trunk.stem(0x5d5344, [[0.2, 1.8, 0.1], [0.2 + Math.cos(a) * 0.7, 2.7, 0.1 + Math.sin(a) * 0.7], [Math.cos(a) * 1.6, 3.6, Math.sin(a) * 1.6]], (t) => 0.12 - 0.08 * t, 5); }
  w.green.foot(f); const lobes: [number, number, number, number][] = [[0, 3.5, 0, 1.5], [1.3, 3, 0.5, 1.15], [-1.1, 3.1, 0.9, 1.2], [-0.7, 2.8, -1.2, 1.15], [0.8, 2.9, -1.1, 1.05]];
  lobes.forEach(([x, y, z, r], k) => {
    w.green.mound(tree[0] + x, y, tree[1] + z, [r, r * 0.62, r], some([0x93a748, 0x879c42], k), { n: 11, size: 0.6, core: 0.42, shade: 0.7 });
    for (let i = 0; i < 13; i++) { const a = i * 2.4 + k, q = r * (0.7 + 0.35 * hash(i, k, 3)), l = 0.5 + (0.35 * y - 0.4) * hash(i, k, 4), t = a + pi / 2 + (hash(i, k, 6) - 0.5) * 0.8, h = 0.4 + 0.2 * hash(i, k, 5); w.green.card('strand', [tree[0] + x + Math.cos(a) * q, y + 0.25 - l, tree[1] + z + Math.sin(a) * q], [Math.cos(t) * h, 0, Math.sin(t) * h], [-Math.cos(a) * 0.12, l, -Math.sin(a) * 0.12], unit([Math.cos(a), 1.1, Math.sin(a)]), some([0x9fb14c, 0x8fa444, 0xabb954], i, k), 1.05, true, 0.7); }
  });
  // Lanterns: on its flat rock at the south end, on a post in the water, by the bridge and on the hill.
  const [rx, , rz] = FLATROCK; stone.at().rock(rx, -0.05, rz, 1.3, 0.5, 77, 0x7d796d, 0x6a6c34, water); snowy(w, rx, rz, water, 0.95, 0.42);
  stone.at(-85.2, -183.6).stand(water).beam(granite, [0, -1, 0], [0, 0.75, 0], 0.17, 0.16, 8); snowy(w, -85.2, -183.6, water, 0.62, 0.74); wetStone(w, POND, -86.1, -183.1, 0.55, 0.22, 5);
  lantern(w, -45.4, -97.2, land(-45.4, -97.2)); lantern(w, -77.2, -154.9, on(-77.2, -156.2, 0.02), 0.72); snowy(w, -93.3, -190.6, on(-93.5, -190.6, 0.04), 0.8);
  for (const [x, z, r, h, k] of [[-57, -112.5, 0.8, 0.5, 2], [-55.4, -110.9, 0.45, 0.3, 9], [-68.6, -127.3, 0.9, 0.62, 7], [-67.2, -128.2, 0.4, 0.3, 12], [-90.6, -166.3, 0.7, 0.5, 16], [-86.4, -178.2, 0.6, 0.4, 19]]) wetStone(w, POND, x, z, r, h, k);
  lilies(w, POND, [[-70.6, -124.4, 2.7, 90], [-61.4, -113.6, 2.2, 60], [-92.4, -169.6, 2.6, 84], [-86.2, -188.2, 1.8, 44], [-66, -139.4, 2, 50], [-73.6, -139.4, 1.6, 30]]);
  for (const [x, z] of [[-89.6, -128.6], [-88.8, -151.6], [-99.6, -158.9], [-76.2, -108.6], [-54.6, -143.2], [-42, -108.6]]) pathLamp(w, x, z, on(x, z));
  // Along the paths, on the side of the pond, with openings where one goes to the platform and to the bridge.
  for (const line of [[[-101.5, -158.9], [-95.5, -151.7], [-89.5, -149.6], [-86.4, -148]], [[-84.3, -144.6], [-83.1, -140.6]], [[-84.3, -136.6], [-86.7, -130.3], [-86.7, -127.9], [-83.2, -121.9], [-79.8, -115.8], [-75, -111.6], [-70.2, -107.4], [-64.1, -103], [-57.7, -100.5], [-54.6, -98.7]], [[-46.4, -131.5], [-48.4, -133.1], [-51.9, -141.2], [-55.4, -149.2]], [[-60.4, -160.3], [-61.7, -162.9], [-66.9, -167.2], [-71.4, -170.8]], [[-72.1, -173.4], [-71.8, -180.2], [-69.6, -185.2]]] as P2[][]) ropes(w, line, 1.5);
  w.more.push(swimmers('koi', koi(), [[-60, -111, 2.6, 2.2], [-66.5, -141.6, 2, 3.4], [-88, -175.2, 2.2, 2.4]], 5), swimmers('ducks', duck(), [[-69.5, -134, 3.4, 4.6], [-89.5, -166.2, 2.4, 1.4]], 3), heron(w, PERCH[0], PERCH[2], 330, PERCH[3]!));
  const o = w.done(MIDST, 0.9); o.userData.water = 0.7; o.userData.perch = 0.8; swim(o, 0); return o;
}
const afloat = (pond: Pond, perch: (g: Ground) => number) => (o: THREE.Object3D, g: Ground) => { o.userData.water = pond.water(g); o.userData.perch = perch(g); };
const GUESTS: Stay[] = [[-68.4, -152.4, 175, ['snap', 'standL'], GRIPS], [-66.2, -151.1, 5, ['clasp', 'standR'], GRIPS], [-65.4, -151.1, 350, ['talk', 'standL'], GRIPS], [-79.9, -137.3, 95, ['sit', 'sitTalk'], (g) => MOONLIT(g) + 0.02], [-79.2, -137.3, 88, ['sitTalk', 'sit'], (g) => MOONLIT(g) + 0.02], [-77.1, -135.3, 120, ['snap', 'clasp'], (g) => MOONLIT(g)],
  ...chat(-87.4, -139.4, 2), [-98.4, -180.6, 70, ['snap', 'standR']], [-99.3, -181.3, 60, ['hip', 'standL']], [-56.2, -98.7, 340, ['snap', 'clasp']], [-47.7, -132.6, 285, ['read', 'standR']], [-56.7, -151.4, 268, ['pockets', 'standL']]];

// ---- The gatehouse ----

const GATE: P2 = [0, -29], GATEWAY = 159.8, plaster = 0xe6cf98, cedar = 0x6b5038, dark = 0x3a332c, slate = 0x6c6d6b, weathered = 0x8a7a64;
const PASS: Foot = (g) => g.at(0, 0) + 0.04, WEST: Foot = (g) => g.at(3.4, -8) + 0.06, EAST: Foot = (g) => g.at(-7, -2.4) + 0.02;
/** A wall of smooth yellow plaster on a low row of blocks, w long and h high, that looks towards -z. On top a band of boards and a flat dark cap. */
function plastered(w: Works, x: number, z: number, long: number, h: number, look: number, foot: Foot) {
  const s = w.of('stone').at(x, z, look).stand(foot), n = Math.max(1, Math.round(long / 0.62)), L = long / 2; s.box(0x64625c, -L, L, -1.6, 0.03, -0.1, 0.1); for (let i = 0; i < n; i++) s.block(some([0x85837c, 0x77756e, 0x8f8d85], i, n), ((i + 0.5) / n) * long - L, 0.03, 0, long / n - 0.016, 0.19, 0.2);
  s.box(plaster, -L, L, 0.2, h - 0.28, -0.07, 0.07); w.of(TIMBER).at(x, z, look).stand(foot).box(cedar, -L, L, h - 0.29, h, -0.09, 0.09).box(dark, -L - 0.16, L + 0.16, h, h + 0.07, -0.26, 0.26).box(weathered, -L, L, h - 0.42, h - 0.35, -0.15, -0.06);
}
/** How high the flags of the court lie above the land, so that the path of the map stays below them. */
const COURT = 0.15;
const courtFloor = (x: number, z: number, g: Ground) => (z > -13.6 && z < 2.95 && x < (z < -1.6 ? 3.98 : 1.78) && x > (z < -5.3 ? -2.6 : z < -2.5 ? -4 : -1.78) ? g.at(x, z) + COURT : undefined);
/** Large flags in rows with thin joints, from the drive to the garden. Each corner lies on the land, so that together they follow it like one skin. */
function flags(p: Pile, rows: [z0: number, z1: number, x0: number, x1: number][]) {
  const feet = new Map<string, Foot>(), foot = (x: number, z: number): Foot => { const k = `${x.toFixed(2)},${z.toFixed(2)}`; let f = feet.get(k); if (!f) feet.set(k, (f = on(x, z, z < -13.5 ? 0.06 : COURT))); return f; }, at = (x: number, z: number, y = 0): Corner => [x, y, z, foot(x, z)]; p.at();
  rows.forEach(([z0, z1, x0, x1], r) => {
    for (let x = x0, i = 0; x < x1 - 0.01; i++) {
      let u = x + (0.85 + 0.8 * hash(r, i, 31)) * (i ? 1 : 0.6); if (x1 - u < 0.5) u = x1; const e = 0.008, m = blend(some(x > 1.7 && z0 < -2.4 ? [0x8b877e, 0x949087, 0x827e76] : [0x8b8d8d, 0x7c7f80, 0x979997, 0x72767a], i, r), 0xffffff, 0, 0.92 + 0.16 * hash(r, i, 32));
      p.face(0x3b3a37, at(x, z0, -0.012), at(u, z0, -0.012), at(u, z1, -0.012), at(x, z1, -0.012)); const q = (a: number, b: number, c: number, d: number): Corner => [a, 0, b, foot(c, d)]; p.face(m, q(x + e, z0 + e, x, z0), q(u - e, z0 + e, u, z0), q(u - e, z1 - e, u, z1), q(x + e, z1 - e, x, z1)); x = u;
    }
    for (const x of [x0, x1]) p.face(0x6b6963, at(x, z0, -0.2), at(x, z1, -0.2), at(x, z1), at(x, z0));
  });
  for (const [r, k] of [[0, 0], [rows.length - 1, 1]]) { const [, , x0, x1] = rows[r], z = rows[r][k]; p.face(0x6b6963, at(x0, z, -0.2), at(x1, z, -0.2), at(x1, z), at(x0, z)); }
}
function gatehouse() {
  const w = new Works(), wood = w.of(TIMBER), stone = w.of('stone'), POSTS = [-2.3, 1.8], MID = -0.25;
  // The gate: round posts, beams that reach past them, and slatted doors pushed aside.
  wood.at().stand(PASS); for (const x of sides) for (const z of POSTS) { wood.beam(weathered, [x * 1.72, -0.4, z], [x * 1.72, 2.74, z], 0.155, 0.14, 10); stone.at().stand(PASS).turned(0x9a978d, [[0.28, -0.3], [0.26, 0.1], [0.2, 0.13], [0, 0.13]], x * 1.72, z, 10); }
  for (const x of sides) wood.box(weathered, x * 1.72 - 0.09, x * 1.72 + 0.09, 2.68, 2.9, MID - 3.12, MID + 3.12); for (const z of POSTS) { wood.box(weathered, -3.95, 3.95, 2.42, 2.62, z - 0.08, z + 0.08); for (const x of sides) wood.beam(weathered, [x * 1.66, 2.05, z], [x * 0.95, 2.44, z], 0.05); }
  // Its roof is a gable whose long ridge runs across the way, with a small block at each end.
  const W = 6.5, D = 6.6, Y = 3, RISE = 1.72; stone.at().stand(PASS).gable(wood, slate, W, D, Y, RISE, 9, dark, 0, MID, 0.72, 0x6b5a45);
  for (const s of sides) { wood.box(weathered, -W / 2 + 0.12, W / 2 - 0.12, 2.9, 3.07, MID + s * 2.96 - 0.07, MID + s * 2.96 + 0.07); for (const x of row(9, W - 0.5)) wood.beam(0x8a7760, [x, Y - 0.14, MID + s * (D / 2 - 0.1)], [x, Y + RISE - 0.17, MID], 0.045); wood.block(0x5a4636, s * (W / 2 - 0.02), Y + RISE - 0.02, MID, 0.12, 0.36, 0.34); }
  wood.box(0x6a4e3a, -W / 2 - 0.02, W / 2 + 0.02, Y + RISE + 0.05, Y + RISE + 0.14, MID - 0.13, MID + 0.13).box(weathered, -W / 2 + 0.1, W / 2 - 0.1, Y + RISE - 0.42, Y + RISE - 0.2, MID - 0.07, MID + 0.07); for (const z of POSTS) wood.box(weathered, -1.72, 1.72, 2.9, 3.04, z - 0.07, z + 0.07).block(weathered, 0, 3.04, z, 0.14, z < MID ? 0.4 : 0.42, 0.12);
  for (const s of sides) {
    const x = s * 2.95; wood.box(0x57422f, x - 1.05, x + 1.05, 0.08, 2.42, -1.72, -1.66); for (const q of row(9, 1.9)) wood.box(0x49372a, x + q - 0.008, x + q + 0.008, 0.08, 2.4, -1.735, -1.72); for (const e of [-1.05, 1.05]) wood.block(dark, x + e, -0.2, -1.95, 0.13, 2.62, 0.16);
    for (let i = 0; i < 12; i++) wood.face(0x34312e, [x - 1.05, 0.2 + i * 0.187, -2.04], [x + 1.05, 0.2 + i * 0.187, -2.04], [x + 1.05, 0.27 + i * 0.187, -1.9], [x - 1.05, 0.27 + i * 0.187, -1.9]).face(0x2a2725, [x - 1.05, 0.155 + i * 0.187, -2.04], [x + 1.05, 0.155 + i * 0.187, -2.04], [x + 1.05, 0.2 + i * 0.187, -2.04], [x - 1.05, 0.2 + i * 0.187, -2.04]); wood.box(0x57422f, s * 1.9 - 0.05, s * 1.9 + 0.05, 0.05, 2.42, -1.6, 2.2);
  }
  // East of it a low wing behind plaster, with the notice case; west of it the community room and the tickets.
  plastered(w, -6.95, -1.6, 5.8, 2.62, 0, EAST); plastered(w, -9.85, 0.3, 3.8, 2.62, 90, EAST); plastered(w, -6.95, 2.2, 5.8, 2.62, 180, EAST); wood.at().stand(EAST).box(0x46423b, -9.9, -3.95, 2.56, 2.66, -1.6, 2.2);
  wood.box(dark, -7.1, -5.3, 0.95, 2.1, -1.74, -1.62); w.lit.at().stand(EAST).box(0x171c20, -7, -5.4, 1.05, 2, -1.76, -1.73); wood.box(dark, -6.23, -6.17, 1.05, 2, -1.78, -1.7); for (let i = 0; i < 12; i++) wood.box(dark, -7.05 + i * 0.158, -7.0 + i * 0.158, 0.42, 0.92, -1.74, -1.66);
  const [x0, x1, z0, z1] = [4.1, 12.2, -16.7, 3.5], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  plastered(w, mx, z0, x1 - x0, 2.7, 0, WEST); plastered(w, mx, z1, x1 - x0, 2.7, 180, WEST); plastered(w, x1, mz, z1 - z0, 2.7, 270, WEST); plastered(w, x0, mz, z1 - z0, 2.7, 90, WEST);
  stone.at(mx, 0, 90).stand(WEST).hip(wood, slate, 14.3, 10.4, 2.9, 1.85, 6.6, 12, dark, -10.2, 0, 0.85); stone.at(mx, 0, 90).hip(wood, slate, 7.6, 9.6, 2.84, 1.5, 3, 9, dark, 0.7, 0, 0.85);
  // Windows with wooden bars towards the courtyard, and the ticket window under its own little roof.
  for (const [x, z, look, l] of [[x0, -13.4, 90, 3.2], [mx, z0, 0, 4.6], [x1, -11, 270, 3.4], [x1, -4, 270, 3], [mx, z1, 180, 3.4]] as const) { w.lit.at(x, z, look).stand(WEST).box(0x171c20, -l / 2, l / 2, 0.85, 2.12, -0.1, -0.075); wood.at(x, z, look).stand(WEST).box(dark, -l / 2 - 0.08, l / 2 + 0.08, 0.75, 0.86, -0.2, 0).box(dark, -l / 2 - 0.08, l / 2 + 0.08, 2.1, 2.2, -0.17, 0); for (const q of row(Math.round(l / 0.8) + 1, l)) wood.box(dark, q - 0.035, q + 0.035, 0.8, 2.12, -0.15, -0.07); }
  wood.at(x0, -7, 90).stand(WEST).box(cedar, -1.9, 1.9, 0, 1, -0.62, 0).box(0x8a6d4c, -2, 2, 1, 1.07, -0.78, 0).box(dark, -1.75, 1.75, 2.1, 2.22, -0.62, 0); for (const q of row(11, 3.6)) wood.box(0x553f2d, q - 0.008, q + 0.008, 0, 0.98, -0.635, -0.62); for (const q of [-1.8, 0, 1.8]) wood.block(cedar, q, 1, -0.56, 0.1, 1.2, 0.1); w.lit.at(x0, -7, 90).stand(WEST).box(0x1b2227, -1.7, 1.7, 1.1, 2.08, -0.5, -0.46);
  stone.at(x0, -7, 90).stand(WEST).courses(slate, [-2.2, 2.26, -1.05], [2.2, 2.26, -1.05], [-2.2, 2.62, -0.12], [2.2, 2.62, -0.12], 3); wood.plank(dark, [-2.22, 2.25, -1.03], [2.22, 2.25, -1.03], 0.1, 0.04);
  wood.at(x0 - 0.12, -10.6, 90).stand(WEST).block(0x7d6a50, 0, 0.4, -0.35, 2.2, 0.08, 0.46).block(dark, -0.8, 0, -0.35, 0.12, 0.4, 0.4).block(dark, 0.8, 0, -0.35, 0.12, 0.4, 0.4);
  // The court from the drive right through the gate, and before the opening one rough natural stone.
  flags(stone, [[-13.6, 0], [-12.7, 0], [-11.75, 0], [-10.8, 0], [-9.9, 0], [-8.95, 0], [-8, 0], [-7.1, 0], [-6.15, 0], [-5.2, -4], [-4.3, -4], [-3.35, -4], [-2.45, -1.78], [-1.6, -1.78], [-0.7, -1.78], [0.25, -1.78], [1.15, -1.78], [2.05, -1.78], [2.95, -1.78]].map(([z, x], i, all) => [z, all[i + 1]?.[0] ?? 3.85, x || -2.5 - 0.35 * hash(i, 33), x > -2 ? 1.78 : 3.98]));
  const rough = (m: number, up: number, k: number) => { const q = Array.from({ length: 13 }, (_, i): Corner => { const a = (i / 13) * tau, e = m * (0.86 + 0.26 * hash(i, 3, 34)), x = 0.15 + Math.cos(a) * 1.35 * e, z = -3.7 + Math.sin(a) * 0.78 * e; return [x, 0, z, on(x, z, COURT + up - 0.05 + 0.012 * hash(i, k, 35))]; }); return [...q, q[0]]; }, middle: Corner = [0.15, 0, -3.7, on(0.15, -3.7, COURT + 0.08)]; stone.at().net([rough(1.03, 0.06, 0), rough(0.97, 0.115, 1), rough(0.6, 0.14, 2), rough(1, 0, 3).map(() => middle)], (i, k) => blend(0xaaa497, 0x8c887c, hash(i, k % 13, 36), i ? 1 : 0.7), true, true);
  // A low wall of cut stone, a clipped hedge and the maple in the court.
  for (const [x, z, l, look] of [[-6.4, -14.6, 5.2, 6], [-9.1, -13.2, 3.2, 84]] as const) { const p = stone.at(x, z, look).stand(on(x, z)), n = Math.round(l / 0.9); p.block(0x77776f, 0, -0.6, 0, l - 0.03, 1, 0.46); for (let i = 0; i < n; i++) for (const [y, h, d] of [[-0.02, 0.4, 0.5], [0.4, 0.14, 0.6]]) p.block(some([0x93938a, 0x86867e, 0x9d9c93], i, h * 10), ((i + 0.5) / n - 0.5) * l, y, 0, l / n - 0.018, h, d); }
  for (let i = 0; i < 9; i++) { const x = -9.6 + i * 0.72, z = -9.4 + 0.1 * Math.sin(i); w.green.foot(on(x, z)).mound(x, 0, z, [0.56, 0.72, 0.52], 0x6f9240, { n: 15, size: 0.6 }); }
  for (const [x, z, r, c, art] of [[-8.6, -4, 0.9, 0x587a3a, 'leaf'], [-6.4, -3.6, 0.7, 0xf0637a, 'bloom'], [-5, -4.2, 0.6, 0x7b9a44, 'leaf'], [3.3, -15, 0.7, 0x67873c, 'leaf'], [2.6, -16.2, 0.55, 0xffffff, 'bloom'], [13.4, -12, 0.9, 0x4a6d38, 'leaf'], [13.6, -7.2, 0.8, 0x67873c, 'leaf']] as const) w.green.foot(on(x, z)).mound(x, -0.05, z, [r * 1.1, r * 0.85, r], c, { art, n: 20, under: 0x3f5524 });
  maple(w, 2, -14.9, on(2, -14.9), 4.6, 3, 0x9cb84c); maple(w, -5.2, 5.6, on(-5.2, 5.6), 5.4, 8, 0xa63d3a); pine(w, -8.2, -6.4, on(-8.2, -6.4), 2.6, 17);
  for (const [x, z] of [[-3.7, -9.6], [-10.9, -5.4]]) pathLamp(w, x, z, on(x, z)); lantern(w, 3.1, 6.2, on(3.1, 6.2), 0.86);
  for (const x of sides) w.lit.at().stand(PASS).block(0xd8cfb4, x * 1.5, 2.1, -2.3, 0.18, 0.3, 0.18);
  for (const [x, z, look, c, d] of [[-2.3, -3.6, 8, 0x2f6fae, 0xe9e9e4], [-4.6, -5.6, 352, 0xe9e7de, 0x8a8a86]] as const) { const p = wood.at(x, z, look).stand(on(x, z, COURT)), edge = c === 0x2f6fae ? 0xe9e9e4 : 0x6b4a30; for (const s of sides) p.beam(edge, [s * 0.36, 0, -0.18], [s * 0.36, 1.12, 0], 0.03).beam(edge, [s * 0.36, 0, 0.2], [s * 0.36, 1.12, 0], 0.03); p.face(c, [-0.34, 0.2, -0.165], [0.34, 0.2, -0.165], [0.34, 1.08, -0.02], [-0.34, 1.08, -0.02]).box(edge, -0.4, 0.4, 1.08, 1.14, -0.05, 0.05); for (let i = 0; i < 6; i++) { const y = 0.94 - i * 0.11, q = -0.165 + ((y - 0.2) / 0.88) * 0.145 - 0.012, l = 0.13 + 0.13 * hash(i, 9); p.face(d, [-l, y, q], [l, y, q], [l, y + 0.035, q + 0.006], [-l, y + 0.035, q + 0.006]); } }
  // The board fence that begins here and hides the garden from the boulevard.
  for (let i = 0; i < 6; i++) { const z = 3.6 + i * 2.36, x = -10.1 - i * 0.62, f = on(x, z + 1.18), p = wood.at(x, z + 1.18, 104.7).stand(f); p.box(0x65594a, -1.2, 1.2, 0.05, 1.98, -0.03, 0.03).block(0x51473a, -1.2, -0.3, 0, 0.13, 2.42, 0.13).box(0x51473a, -1.25, 1.25, 1.98, 2.06, -0.09, 0.09); for (const q of row(9, 2.2)) p.box(0x4a4136, q - 0.012, q + 0.012, 0.05, 1.98, -0.04, 0.04); }
  return w.done();
}
const QUEUE = ([[3, -7.4, 95, ['standL', 'talk']], [2.4, -6.2, 100, ['read', 'standR']], ...chat(-0.6, -9.6, 3), [0.7, -1.2, 190, ['standR', 'clasp']]] as Stay[]).map(([x, z, look, ways]): Stay => [x, z, look, ways, on(x, z, COURT + 0.01)]);

// ---- The tea house ----

const TEA: P2 = [-64.4, -92.4], TEAWAY = 138.8;
/** The floor lies level with the highest lawn beside it. From there moss runs down to the land on the side of the pond. */
const MAT: Foot = (g) => Math.max(g.at(0, 0), g.at(3.4, 0), g.at(-3.4, 0), g.at(3.4, 5.2), g.at(-3.4, -5.2), g.at(3.4, -5.2), g.at(-3.4, 5.2), g.at(0, -5.2)) + 0.03;
const HALF: P2 = [3.42, 5.22], REACH = 4.3;
const mossAt = (x: number, z: number, g: Ground) => { const t = clamp((Math.hypot(Math.max(0, Math.abs(x) - HALF[0]), Math.max(0, Math.abs(z) - HALF[1])) - 0.4) / (REACH - 0.4), 0, 1), land = g.at(x, z); return mix(MAT(g) - 0.06, land - 0.05, 0.45 * t + 0.55 * smooth(t)); };
const onMoss = (x: number, z: number, up = 0): Foot => (g) => Math.max(g.at(x, z), mossAt(x, z, g)) + up;
/** How high one stands around and below the tea house. */
const teaFloor = (x: number, z: number, g: Ground) => { const u = Math.abs(x) - HALF[0], v = Math.abs(z) - HALF[1]; if (Math.hypot(Math.max(0, u), Math.max(0, v)) > REACH) return undefined; const h = u < 0.1 && v < 0.1 ? MAT(g) + 0.02 : mossAt(x, z, g); return h > g.at(x, z) + 0.02 ? h : undefined; };
function teaHouse() {
  const w = new Works(), wood = w.of(TIMBER).at().stand(MAT), stone = w.of('stone').at().stand(MAT), log = 0xb39a68, clay = 0xab8f5c, board = 0x5e4630, pebble = 0x5b5a54;
  // A floor of dark pebbles with a gravel channel around it, then the moss.
  const rim: { p: P2; d: P2 }[] = []; for (const [sx, sz] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) { const turn = Math.atan2(sz, sx), next = turn + pi / 4; for (let i = 0; i < 4; i++) { const a = turn - pi / 4 + (i / 3) * (pi / 2); rim.push({ p: [sx * HALF[0], sz * HALF[1]], d: [Math.cos(a), Math.sin(a)] }); } const [ex, ez] = [Math.round(Math.cos(next)), Math.round(Math.sin(next))]; for (let i = 1; i < 6; i++) { const t = i / 6; rim.push({ p: ex ? [ex * HALF[0], sz * HALF[1] * (1 - 2 * t)] : [sx * HALF[0] * (1 - 2 * t), ez * HALF[1]], d: [ex, ez] }); } }
  const ring = (d: number, y: number, foot?: Foot) => { const q = rim.map(({ p, d: [u, v] }): Corner => { const x = p[0] + u * d, z = p[1] + v * d; return [x, y, z, foot ?? ((g) => mossAt(x, z, g))]; }); return [...q, q[0]]; };
  wood.box(pebble, -HALF[0], HALF[0], -0.4, 0.02, -HALF[1], HALF[1]).net([ring(0.01, -0.055, MAT), ring(0.38, -0.05, MAT)], (_, k) => some([0x8a877d, 0x77746b, 0x9a968b, 0x6a6860], k), false);
  for (let i = 0; i < 52; i++) { const { p, d: [u, v] } = rim[i % rim.length], q = rim[(i + 1) % rim.length], t = hash(i, 71), e = 0.04 + 0.32 * hash(i, 72); stone.rock(mix(p[0] + u * e, q.p[0] + q.d[0] * e, t), -0.05, mix(p[1] + v * e, q.p[1] + q.d[1] * e, t), 0.07 + 0.05 * hash(i, 73), 0.06, i, some([0x8f8c83, 0x76736b, 0xa19d92], i), 0x8f8c83, MAT); }
  w.lawn.net([ring(0.38, -0.05, MAT), ring(0.55, 0.01), ...[1.1, 1.8, 2.6, 3.4, REACH].map((d) => ring(d, 0))], (i, k) => blend(0x66752f, 0x525f2a, hash(i, k % rim.length, 74), 0.9 + 0.26 * hash(i, k % rim.length, 75)), true, true);
  // The room on the left, clay above boards, with papered windows; around it the open porch on posts of peeled cedar.
  const [x0, x1, z0, z1] = [-0.35, 2.85, -2.7, 4.5], wall = (x: number, z: number, l: number, look: number, top: number, gaps: [number, number, number, number, 'paper' | 'door' | 'bars'][]) => {
    wood.at(x, z, look).box(board, -l / 2, l / 2, 0, 0.75, -0.05, 0.05); stone.at(x, z, look).stand(MAT).box(clay, -l / 2, l / 2, 0.75, top, -0.045, 0.045); for (const q of row(Math.round(l / 1.7) + 1, l)) wood.block(log, q, 0, 0, 0.13, top, 0.2); wood.box(log, -l / 2, l / 2, 2.0, 2.1, -0.09, 0.09);
    for (const [u, v, b, h, kind] of gaps) { wood.box(0x3d2f22, u - b / 2 - 0.05, u + b / 2 + 0.05, v - 0.05, v + h + 0.05, -0.105, 0); if (kind === 'door') wood.box(0x6f5337, u - b / 2, u + b / 2, v, v + h, -0.12, -0.09); else w.lit.at(x, z, look).stand(MAT).box(kind === 'paper' ? 0xcfc6ad : 0x3a352b, u - b / 2, u + b / 2, v, v + h, -0.115, -0.1); const n = Math.round(b / (kind === 'bars' ? 0.1 : 0.3)); for (let i = 0; i <= n; i++) wood.box(0x4a3827, u - b / 2 + (i / n) * b - 0.011, u - b / 2 + (i / n) * b + 0.011, v, v + h, -0.135, -0.115); if (kind === 'paper') for (const y of [0.33, 0.67]) wood.box(0x4a3827, u - b / 2, u + b / 2, v + h * y - 0.01, v + h * y + 0.01, -0.135, -0.115); }
  };
  const X = 4.15, Z = 6.35, u = 1.95, v = 3.7, y0 = 2.58, y1 = 3.42, peak = 4.55, tile = 0x5a5b59, under = (x: number, z: number) => mix(y0, y1, Math.min(1, (X - Math.abs(x)) / (X - u), (Z - Math.abs(z)) / (Z - v))) - 0.1;
  wall((x0 + x1) / 2, z0, x1 - x0, 0, under(x1, z0), [[0.75, 0.05, 1.3, 1.85, 'door'], [-0.75, 1, 1.1, 0.8, 'bars']]); wall(x0, (z0 + z1) / 2, z1 - z0, 90, under(0, z1), [[-2.2, 0.35, 1.7, 1.6, 'paper'], [-0.3, 0.35, 1.7, 1.6, 'paper'], [2.4, 0.3, 0.75, 0.75, 'door']]); wall(x1, (z0 + z1) / 2, z1 - z0, 270, under(x1, 0), [[1.4, 0.9, 1.6, 0.95, 'bars'], [-1.8, 1.1, 1, 0.7, 'bars']]); wall((x0 + x1) / 2, z1, x1 - x0, 180, under(0, z1), [[0, 0.9, 1.4, 0.95, 'paper']]);
  stone.at().stand(MAT).box(clay, x0 - 0.045, x0 + 0.045, 2.9, y1 - 0.08, z0, 3.6).box(clay, x0, 1.8, 2.9, y1 - 0.08, z0 - 0.045, z0 + 0.045);
  wood.at(); for (const [x, z] of [[-3.05, -4.85], [-1.05, -4.85], [0.95, -4.85], [2.9, -4.85], [-3.05, -2.5], [-3.05, -0.1], [-3.05, 2.3], [-3.05, 4.6], [2.9, -2.75]]) { wood.beam(log, [x, 0.02, z], [x, 2.8, z], 0.08, 0.07, 8); stone.turned(0x7d7b72, [[0.17, 0], [0.15, 0.1], [0.1, 0.12], [0, 0.12]], x, z, 9); }
  for (const z of [-4.85, 4.6]) wood.box(log, -3.35, 3.2, 2.76, 2.89, z - 0.06, z + 0.06); for (const x of [-3.05, 2.9]) wood.box(log, x - 0.06, x + 0.06, 2.76, 2.89, -5.15, 4.9); wood.box(log, -2.95, -1.1, 2.24, 2.34, -4.89, -4.81);
  // A platform to sit on, and benches.
  wood.box(0x5b4c3b, -2.35, -0.7, 0.36, 0.46, -4.3, -2.9); for (const x of [-2.25, -0.8]) for (const z of [-4.2, -3]) wood.block(0x4a3d2f, x, 0, z, 0.1, 0.36, 0.1); wood.box(0x6d5b45, -2.9, -2.5, 0.38, 0.44, -1.8, 1.6); for (const z of [-1.6, 1.4]) wood.block(0x4a3d2f, -2.7, 0, z, 0.32, 0.38, 0.08);
  // The roof: hipped below, with a gable on top whose end looks to the front. From the bench one sees its boards and rafters.
  for (const s of sides) stone.courses(tile, [s * X, y0, -Z], [s * X, y0, Z], [s * u, y1, -v], [s * u, y1, v], 8, 0.62).courses(tile, [-X, y0, s * Z], [X, y0, s * Z], [-u, y1, s * v], [u, y1, s * v], 8, 0.62).courses(tile, [s * (u + 0.05), y1 - 0.02, -v - 0.45], [s * (u + 0.05), y1 - 0.02, v + 0.45], [0, peak, -v - 0.45], [0, peak, v + 0.45], 6, 0.62);
  for (const s of sides) for (const e of sides) stone.beam(0x4a4f53, [s * X, y0 + 0.03, e * Z], [s * u, y1 + 0.03, e * v], 0.07); stone.beam(0x4c5054, [0, peak + 0.05, -v - 0.6], [0, peak + 0.05, v + 0.6], 0.13).box(0x4c5054, -0.17, 0.17, peak + 0.1, peak + 0.2, -v - 0.55, v + 0.55);
  const ceiling = 0x75613f, lathe = 0x927c54; wood.face(ceiling, [-u, y1 - 0.06, -v], [u, y1 - 0.06, -v], [u, y1 - 0.06, v], [-u, y1 - 0.06, v]); for (const z of row(12, 7)) wood.box(lathe, -u, u, y1 - 0.11, y1 - 0.065, z - 0.03, z + 0.03);
  for (const s of sides) {
    wood.face(ceiling, [s * X, y0 - 0.04, -Z], [s * X, y0 - 0.04, Z], [s * u, y1 - 0.06, v], [s * u, y1 - 0.06, -v]).face(ceiling, [-X, y0 - 0.04, s * Z], [X, y0 - 0.04, s * Z], [u, y1 - 0.06, s * v], [-u, y1 - 0.06, s * v]).plank(0x54432f, [s * (X - 0.02), y0 - 0.012, -Z], [s * (X - 0.02), y0 - 0.012, Z], 0.08, 0.04).plank(0x54432f, [-X, y0 - 0.012, s * (Z - 0.02)], [X, y0 - 0.012, s * (Z - 0.02)], 0.08, 0.04);
    for (const q of row(27, 12.2)) { const t = Math.min(1, (Z - Math.abs(q)) / (Z - v)); wood.beam(lathe, [s * (X - 0.05), y0 - 0.08, q], [s * mix(X, u, t), mix(y0, y1, t) - 0.1, q], 0.035); } for (const q of row(17, 7.8)) { const t = Math.min(1, (X - Math.abs(q)) / (X - u)); wood.beam(lathe, [q, y0 - 0.08, s * (Z - 0.05)], [q, mix(y0, y1, t) - 0.1, s * mix(Z, v, t)], 0.035); }
    for (const e of sides) wood.beam(lathe, [s * (X - 0.04), y0 - 0.1, e * (Z - 0.04)], [s * u, y1 - 0.12, e * v], 0.055);
    wood.face(0x54432f, [-u, y1, s * v], [u, y1, s * v], [0, peak - 0.05, s * v]); for (const e of sides) wood.beam(0x3f3225, [e * (u + 0.08), y1 - 0.05, s * (v + 0.42)], [0, peak + 0.02, s * (v + 0.42)], 0.09); for (const q of row(9, 2.6)) wood.box(0x3f3225, q - 0.02, q + 0.02, y1, y1 + 0.95 - Math.abs(q) * 0.56, s * (v + 0.03) - 0.02, s * (v + 0.03) + 0.02);
  }
  w.lit.at().stand(MAT).block(0xd8cfb4, -1.6, 1.95, -3.6, 0.3, 0.42, 0.3); wood.at().beam(0x2e261d, [-1.6, 2.35, -3.6], [-1.6, y1 - 0.08, -3.6], 0.012); for (const y of [1.93, 2.37]) wood.block(0x2e261d, -1.6, y, -3.6, 0.33, 0.025, 0.33);
  // The garden of the tea house: stepping stones, a basin with a bamboo spout, a lantern, boulders on the slope and a fence of bamboo.
  for (let i = 0; i < 15; i++) { const x = -3.9 - i * 0.62, z = -5.9 - 0.5 * Math.sin(i * 0.8) + i * 0.1, f = onMoss(x, z); stone.stand(f).turned(some([0x8c8a82, 0x7a7973, 0x98958b], i), [[0, 0.075], [0.3 + 0.09 * hash(i, 1), 0.07], [0.33 + 0.09 * hash(i, 1), -0.1]], x, z, 8, i, false); }
  const spring: P2 = [5.1, -4.6], sf = onMoss(...spring); stone.at().stand(sf).turned(0x85837a, [[0.42, -0.2], [0.46, 0.4], [0.4, 0.52], [0.24, 0.52], [0.2, 0.42], [0, 0.42]], ...spring, 10, 0.3); wood.at().stand(sf).beam(0x9fa063, [5.8, -0.1, -4.6], [5.8, 0.86, -4.6], 0.045, 0.045, 6).beam(0x9fa063, [5.86, 0.8, -4.6], [5.25, 0.7, -4.6], 0.03, 0.03, 6);
  for (let i = 0; i < 9; i++) { const x = 5.1 + Math.cos(i * 0.7) * 0.95, z = -4.6 + Math.sin(i * 0.7) * 0.95; stone.stand(onMoss(x, z)).rock(x, 0, z, 0.28, 0.3, i + 40, some(STONE, i), 0x5a6330); }
  for (const [x, z, r, k] of [[-5.1, 3.2, 0.8, 3], [-4.3, 6.6, 0.95, 7], [-1.6, 7.2, 0.6, 12], [1.7, 7, 0.85, 18], [4.6, 6, 0.7, 25], [5.6, 3.8, 0.55, 31], [-6.2, 1.4, 0.5, 38]]) stone.rock(x, -0.08, z, r, r * 0.72, k, STONE[k % 4], 0x5f6c2e, onMoss(x, z));
  lantern(w, 6.1, -6.4, onMoss(6.1, -6.4), 0.78); snowy(w, -6.4, 4.4, onMoss(-6.4, 4.4), 0.7);
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 6.3 + 2.9 * hash(i, 2), x = Math.cos(a) * r * 0.92, z = Math.sin(a) * r * 1.12; if ((z < -4.4 && x < 0.5 && x > -10) || z > 7.8) continue; const R = 0.42 + 0.5 * hash(i, 3), flower = i % 5 === 2; w.green.foot(onMoss(x, z)).mound(x, -0.06, z, [R * 1.15, R * 0.75, R], flower ? some(FLOWERS, i) : some(GREENS, i), { art: flower ? 'bloom' : 'leaf', n: 18, under: flower ? 0x3f5524 : undefined }); if (i % 4 === 1) w.green.tuft('fern', x + 0.8, -0.03, z + 0.5, 1.2, 0.7, 3, 0x7ea04c); }
  maple(w, -5.6, -1.2, onMoss(-5.6, -1.2), 4.9, 5, 0x86a340); maple(w, 6.1, 1.4, onMoss(6.1, 1.4), 4.6, 12, 0xb24a33);
  for (let i = 0; i < 7; i++) { const a = (152 + i * 17) * rad, x = Math.sin(a) * 9.4, z = -Math.cos(a) * 9.4, p = wood.at(x, z, a / rad).stand(onMoss(x, z)); for (const q of row(12, 2.6)) p.beam(0xb7a468, [q, -0.2, 0], [q, 1.32 + 0.03 * hash(i, q * 9), 0], 0.035, 0.035, 5); for (const y of [0.32, 0.8, 1.16]) p.box(0x9d8a55, -1.41, 1.41, y, y + 0.06, -0.075, -0.035); p.beam(0x5b4c38, [-1.4, -0.4, 0], [-1.4, 1.5, 0], 0.06, 0.06, 6); }
  return w.done();
}
const TAKING_TEA: Stay[] = [[-1.2, -3.1, 10, ['sitCup', 'sit'], (g) => MAT(g) + 0.02], [-1.9, -3.1, 355, ['sitTalk', 'sitCup'], (g) => MAT(g) + 0.02], [-4.8, -7, 100, ['snap', 'standL'], onMoss(-4.8, -7, 0.04)]];

// ---- The Graham Visitors Center ----

/** Words in plain letters on boards, all on one picture. */
function boards(list: { x: number; z: number; y: number; w: number; h: number; look: number; foot: Foot; art: [number, number, number, number] }[], draw: (c: CanvasRenderingContext2D) => void) {
  const k = document.createElement('canvas'); k.width = k.height = 512; draw(k.getContext('2d')!); const map = new THREE.CanvasTexture(k); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const p: number[] = [], uv: number[] = [], nor: number[] = [], which: number[] = [], y: number[] = [];
  list.forEach((b, i) => { const c = Math.cos(b.look * rad), s = Math.sin(b.look * rad), [ax, ay, aw, ah] = b.art; for (const [u, v] of [[1, 0], [0, 0], [0, 1], [1, 0], [0, 1], [1, 1]]) { const q = (u - 0.5) * b.w; p.push(b.x + q * c, 0, b.z + q * s); y.push(b.y + v * b.h); nor.push(s, 0, -c); uv.push((ax + (1 - u) * aw) / 512, 1 - (ay + (1 - v) * ah) / 512); which.push(i); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.userData = { feet: list.map((b) => b.foot), which, y, nodes: 0, now: null } satisfies Laid; const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.7, alphaTest: 0.5 })); m.receiveShadow = true; return m;
}
const GRAHAM: P2 = [2.5, -4.6], EASTWARD = 90.5, NORTH: Foot = (g) => g.at(-11, -8.6) + 0.12, SOUTH: Foot = (g) => g.at(4, -9) + 0.1;
/** The sign and the white barrier stand down the drive, in the wedge of lawn between the two roads. */
const SIGN: P2 = [-37.6, 7.6], ARM: P2 = [-31.4, 12.2];
function graham() {
  const w = new Works(), skin = w.of('paint'), wood = w.of(TIMBER), stone = w.of('stone'), board = 0x5f655e, frame = 0x2b2e2c, trim = 0xb4b7af, eaves = 0x8e928b, shingle = 0x3d4041;
  /** A window in a wall that looks towards -z of the frame: a slim dark frame, bars and what shines behind it. */
  const window_ = (x: number, z: number, look: number, foot: Foot, u: number, y: number, b: number, h: number, n: number) => { w.lit.at(x, z, look).stand(foot).box(0x161b1e, u - b / 2, u + b / 2, y, y + h, -0.1, -0.08); const p = skin.at(x, z, look).stand(foot); for (const v of [y - 0.06, y + h]) p.box(frame, u - b / 2 - 0.06, u + b / 2 + 0.06, v, v + 0.06, -0.15, -0.04); for (let i = 0; i <= n; i++) { const q = u - b / 2 + (i / n) * b, e = i % n ? 0.022 : 0.05; p.box(frame, q - e, q + e, y, y + h, -0.14, -0.04); } };
  /** Boards of 20 cm, one over the other, between two heights. half: how far the wall reaches to both sides at a height. */
  const clad = (x: number, z: number, look: number, foot: Foot, y0: number, y1: number, from: (y: number) => number, to: (y: number) => number) => {
    const p = skin.at(x, z, look).stand(foot), n = Math.round((y1 - y0) / 0.2);
    for (let i = 0; i < n; i++) {
      const a = mix(y0, y1, i / n), b = mix(y0, y1, (i + 1) / n), l0 = from(a), r0 = to(a), l1 = from(b), r1 = to(b), cut = 0.25 + 0.5 * hash(i, Math.round(x * 3 + z), 81); p.face(0x23272a, [l0, a, -0.078], [r0, a, -0.078], [r0, a - 0.012, -0.05], [l0, a - 0.012, -0.05]);
      for (const [s, t] of r0 - l0 > 3 ? [[0, cut], [cut, 1]] : [[0, 1]]) p.face(blend(board, 0xffffff, 0, 0.92 + 0.16 * hash(i, s * 9, Math.round(x + z))), [mix(l0, r0, s), a, -0.078], [mix(l0, r0, t), a, -0.078], [mix(l1, r1, t), b, -0.052], [mix(l1, r1, s), b, -0.052]);
    }
  }, flat = (l: number) => [() => -l / 2, () => l / 2] as const;
  // Two halls, each a high nave between lower aisles, with the gables to the north and the south.
  for (const [x0, x1, z0, z1, foot, end] of [[-17.9, -4.4, -7.8, 9.3, NORTH, -1], [1.25, 17.9, -8.6, 6.05, SOUTH, 1]] as [number, number, number, number, Foot, number][]) {
    const l = x1 - x0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, nave = 4.1, side = (z1 - z0) / 2;
    stone.at().stand(foot).box(0x6d6b66, x0 + 0.05, x1 - 0.05, -1.7, 0.18, z0 + 0.05, z1 - 0.05);
    clad(mx, z0, 0, foot, 0.1, 2.9, ...flat(l)); clad(mx, z1, 180, foot, 0.1, 2.9, ...flat(l)); for (const s of sides) { clad(mx, mz + s * nave, s < 0 ? 0 : 180, foot, 3.6, 4.6, ...flat(l)); for (const q of row(5, l - 3)) window_(mx, mz + s * nave, s < 0 ? 0 : 180, foot, q, 3.95, 1.7, 0.48, 2); }
    for (const e of sides) {
      const x = e < 0 ? x0 : x1, look = e < 0 ? 270 : 90; clad(x, mz, look, foot, 0.1, 2.9, ...flat(z1 - z0)); clad(x, mz, look, foot, 2.9, 4.9, ...flat(nave * 2)); clad(x, mz, look, foot, 4.9, 6.7, (y) => -nave * (1 - (y - 4.9) / 1.95), (y) => nave * (1 - (y - 4.9) / 1.95));
      const slope = (y: number) => side - ((y - 2.9) / 0.88) * (side - nave); clad(x, mz, look, foot, 2.9, 3.72, () => nave, slope); clad(x, mz, look, foot, 2.9, 3.72, (y) => -slope(y), () => -nave);
      skin.at(x, mz, look).stand(foot); for (const s of sides) skin.box(eaves, s * side - 0.07, s * side + 0.07, 0.1, 2.75, -0.1, 0.08);
      if (e === end) { window_(x, mz, look, foot, 0, 0.75, 4.4, 1.7, 4); window_(x, mz, look, foot, 0, 3.7, 3.2, 1.2, 3); for (const s of sides) window_(x, mz, look, foot, s * 5.6, 0.95, 1.6, 1.3, 2); }
      // Bracketed eaves: purlins that stick out below the gable, each on a strut.
      skin.at(x, mz, look).stand(foot); for (const [q, y] of [[-nave - 0.4, 4.42], [-nave / 2, 5.4], [0, 6.42], [nave / 2, 5.4], [nave + 0.4, 4.42]]) skin.box(trim, q - 0.08, q + 0.08, y - 0.17, y, -1.24, 0).beam(trim, [q, y - 1, -0.08], [q, y - 0.16, -0.95], 0.055);
    }
    wood.at().stand(foot).gable(skin, shingle, l + 2.6, nave * 2 + 1.9, 4.45, 2.35, 13, trim, mx, mz, 0.9, eaves);
    for (const s of sides) {
      const z = mz + s * (side + 0.9), a = x0 - 0.9, b = x1 + 0.9, n = mz + s * nave; wood.courses(shingle, [a, 2.72, z], [b, 2.72, z], [a, 3.9, n], [b, 3.9, n], 9, 0.9);
      skin.at().stand(foot).face(eaves, [a, 2.62, z], [b, 2.62, z], [b, 3.78, n], [a, 3.78, n]).plank(trim, [a, 2.705, z - s * 0.03], [b, 2.705, z - s * 0.03], 0.19, 0.05); for (const x of [a - 0.03, b + 0.03]) skin.plank(trim, [x, 2.77, z + s * 0.03], [x, 3.95, n], 0.24, 0.055);
    }
    for (const [z, look] of [[z0, 0], [z1, 180]] as const) for (const q of row(4, l - 4)) window_(mx, z, look, foot, q, 0.95, 1.9, 1.35, 2);
  }
  // The link with glass doors on both sides, and a porch of heavy posts towards the drive.
  wood.at(-1.6, -0.2, 90).stand(SOUTH).gable(skin, shingle, 13.4, 7.4, 3.2, 1.75, 10, trim, 0, 0, 0.9, eaves); stone.at().stand(SOUTH).box(0x77756f, -4.4, 1.3, -1.5, 0.06, -8.9, 6);
  for (const [z, look] of [[-4.4, 0], [4.1, 180]] as const) { window_(-1.55, z, look, SOUTH, 0, 0.12, 5.3, 2.25, 6); clad(-1.55, z, look, SOUTH, 2.45, 3.05, () => -2.9, () => 2.9); clad(-1.55, z, look, SOUTH, 3.05, 4.65, (y) => -2.9 * (1 - (y - 3.05) / 1.65), (y) => 2.9 * (1 - (y - 3.05) / 1.65)); wood.at(-1.55, z, look).stand(SOUTH).box(0x4f3d2e, -0.95, 0.95, 0.12, 2.3, -0.18, -0.12); w.lit.at(-1.55, z, look).stand(SOUTH); for (const s of sides) w.lit.box(0x161b1e, s * 0.48 - 0.36, s * 0.48 + 0.36, 0.35, 2.15, -0.2, -0.185); }
  wood.at(-1.6, 0).stand(SOUTH); for (const x of [-2.3, 2.3]) for (const z of [-6.5, 6]) wood.block(0x6d5b48, x, 0, z, 0.26, 3, 0.26).beam(0x6d5b48, [x, 2.2, z], [x - Math.sign(x) * 0.9, 2.95, z], 0.08); for (const z of [-6.5, 6]) wood.box(0x6d5b48, -3.1, 3.1, 2.9, 3.14, z - 0.12, z + 0.12);
  for (const z of [-6.5, 6]) w.lit.at().stand(SOUTH).block(0xd8cfb4, -1.6, 2.5, z, 0.26, 0.34, 0.26);
  // Benches, two flagpoles, tubs, and beds along the walls.
  for (const x of [5.6, 9.6, 13.2]) { const f = on(x, 7.2); wood.at(x, 7.2, 180).stand(f).box(0x8b7354, -0.9, 0.9, 0.42, 0.48, -0.25, 0.22).box(0x8b7354, -0.9, 0.9, 0.62, 0.9, 0.22, 0.27); for (const s of sides) wood.block(0x5e4d3a, s * 0.75, 0, 0, 0.09, 0.44, 0.44); }
  for (let i = 0; i < 2; i++) { const x = -20.3, z = -14.6 - i * 1.7; w.of(TIMBER).at(x, z).stand(on(x, z)).beam(0xd9dcdd, [0, -0.3, 0], [0, 8.4, 0], 0.055, 0.035, 6).turned(0xc9a54a, [[0, 8.4], [0.08, 8.46], [0, 8.54]], 0, 0, 8); }
  for (let i = 0; i < 46; i++) { const south = i % 2, t = hash(i, 1), long = south ? 16 : 13, x = south ? 1.6 + t * long : -17.6 + t * long, z = i % 4 < 2 ? (south ? -9.7 : -9) : (south ? 7 : 10.4), R = 0.4 + 0.45 * hash(i, 2), flower = hash(i, 3) < 0.25; if (z < 0 && south) continue; if (z > 6 && south && [5.6, 9.6, 13.2].some((q) => Math.abs(q - x) < 1.6)) continue; w.green.foot(on(x, z)); if (i % 5 === 0) w.green.tuft('fern', x, 0, z, 1.3, 0.8, 3, 0x7ea04c); else w.green.mound(x, -0.05, z, [R * 1.1, R, R], flower ? some([0xffffff, 0xf7a8c4, 0xe8385c], i) : some(GREENS, i), { art: flower ? 'bloom' : 'leaf', n: 18, under: flower ? 0x3f5524 : undefined }); }
  for (const [x, z, h, k, c] of [[-20.6, 4.4, 4.6, 2, 0x7b9a44], [25, -9.6, 4.2, 5, 0xb24a33]] as const) maple(w, x, z, on(x, z), h, k, c);
  // The slope below the north gable is planted high.
  for (let i = 0; i < 13; i++) { const x = -19.6 - 2.6 * hash(i, 21), z = -8.4 + i * 1.45, R = 0.8 + 0.6 * hash(i, 22); w.green.foot(on(x, z)).mound(x, -0.1, z, [R * 1.1, R * 0.85, R], i % 5 === 3 ? 0xdc86a6 : some(GREENS, i, 5), { art: i % 5 === 3 ? 'bloom' : 'leaf', n: 24, size: 0.5, under: i % 5 === 3 ? 0x3f5524 : undefined }); }
  // The sign: a grey panel in a wall of dark slate, with flowers around it, and the white arm that keeps cars off Arboretum Drive.
  const [sx, sz] = SIGN, sf = on(sx, sz), look = 262, away: P2 = [Math.sin(look * rad), -Math.cos(look * rad)]; stone.at(sx, sz, look).stand(sf).box(0x47484a, -1.55, 1.55, -0.5, 1.32, -0.2, 0.28).box(0x5b5c5d, -1.65, 1.65, 1.32, 1.46, -0.26, 0.34);
  for (let r = 0; r < 6; r++) for (let i = 0; i < 6; i++) { const u = -1.4 + i * 0.52 + (r % 2) * 0.2; if (r > 0 && r < 5 && i > 0 && i < 5) continue; stone.box(some([0x3d3e40, 0x545658, 0x4a4b4c, 0x616364], r, i), u - 0.24, u + 0.24, 0.02 + r * 0.215, 0.21 + r * 0.215, -0.235, -0.19); }
  w.more.push(boards([{ x: sx + away[0] * 0.25, z: sz + away[1] * 0.25, y: 0.3, w: 2.15, h: 0.8, look, foot: sf, art: [0, 0, 512, 190] }, { x: ARM[0] - 0.12, z: ARM[1] - 1.05, y: 0.62, w: 0.62, h: 0.62, look: 270, foot: on(...ARM), art: [0, 200, 200, 200] }], (c) => {
    c.fillStyle = '#b9bdbb'; c.fillRect(0, 0, 512, 190); c.strokeStyle = '#5b5f60'; c.lineWidth = 5; c.strokeRect(8, 8, 496, 174); c.fillStyle = '#26292b'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 44px Helvetica, Arial, sans-serif'; c.fillText('DONALD G. GRAHAM', 256, 66); c.fillText('VISITORS CENTER', 256, 118); c.font = '600 19px Helvetica, Arial, sans-serif'; c.fillText('WASHINGTON PARK ARBORETUM', 256, 158);
    c.fillStyle = '#b81f28'; c.beginPath(); for (let i = 0; i < 8; i++) c.lineTo(100 + Math.cos((i + 0.5) * pi / 4) * 104, 300 + Math.sin((i + 0.5) * pi / 4) * 104); c.fill(); c.fillStyle = '#fff'; c.font = '700 66px Helvetica, Arial, sans-serif'; c.fillText('STOP', 100, 304);
  }));
  const arm = w.of(TIMBER).at(...ARM).stand(on(...ARM)); arm.block(0xe6e3d9, 0, -0.3, 0, 0.17, 1.62, 0.17).box(0xe6e3d9, -0.06, 0.06, 0.88, 1, -3.4, 0).beam(0xe6e3d9, [0, 0.3, -0.05], [0, 0.88, -1.5], 0.04).block(0xe6e3d9, 0, -0.3, -3.35, 0.1, 1.2, 0.1);
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 1.3 + 1.5 * hash(i, 5), x = sx + Math.cos(a) * r * 0.8 + 0.7, z = sz + Math.sin(a) * r * 1.35; if (x < sx - 0.3 && Math.abs(z - sz) < 1.4) continue; w.green.foot(on(x, z)); if (i % 3 === 0) w.green.tuft('blade', x, 0, z, 0.9, 0.7, 3, 0x7d9d50); else w.green.mound(x, -0.05, z, [0.5, 0.42 + 0.3 * hash(i, 6), 0.46], i % 3 === 1 ? some([0xffc63a, 0xf5a91f], i) : 0x9fb48a, { art: i % 3 === 1 ? 'bloom' : 'leaf', n: 14, under: 0x3f5524 }); }
  return w.done();
}
const CALLERS: Stay[] = [...chat(-1.2, -11.2, 3), [6, 7, 268, ['sit', 'sitText'], on(5.6, 7.2, 0.02)], [-4.6, 8.6, 300, ['read', 'standL']]];

// ---- Kubota Garden ----

const red = 0x98181b, cast = 0xa9a498;
/** A bridge between two banks: height above them along the way, from 0 at the one end to 1 at the other. */
class Span {
  readonly long: number; readonly look: number; readonly mid: P2; private c: number; private s: number; /** What the ends stand on: the land a metre behind them, for right at the shore it may be water. */ readonly from: Foot; readonly to: Foot;
  constructor(readonly a: P2, readonly b: P2, private rise: (t: number) => number) { const u = b[0] - a[0], v = b[1] - a[1]; this.long = Math.hypot(u, v); this.look = Math.atan2(v, u) / rad; this.c = u / this.long; this.s = v / this.long; this.mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const end = ([x, z]: P2, e: number): Foot => (g) => Math.max(...[-0.8, 0, 0.8].map((q) => g.at(x + this.c * e - this.s * q, z + this.s * e + this.c * q))); this.from = end(a, -1.1); this.to = end(b, 1.1); }
  /** A little beyond both ends as well, for rails that run on. */
  y(t: number): Foot { const h = this.rise(clamp(t, -0.1, 1.1)), k = clamp(t, 0, 1); return (g) => mix(this.from(g), this.to(g), k) + h; }
  /** Along x of a frame in the middle. */
  line = (from: number, to: number) => (k: number): [number, Foot] => { const t = mix(from, to, k); return [(t - 0.5) * this.long, this.y(t)]; };
  frame(p: Pile) { return p.at(...this.mid, this.look); }
  /** A place in the garden as metres along the bridge from its middle, and beside it. */
  along(x: number, z: number): P2 { const u = x - this.mid[0], v = z - this.mid[1]; return [u * this.c + v * this.s, v * this.c - u * this.s]; }
  over = (half: number) => (x: number, z: number, g: Ground) => { const [u, v] = this.along(x, z), t = u / this.long + 0.5; return t < -0.02 || t > 1.02 || Math.abs(v) > half ? undefined : this.y(t)(g); };
  rail(z: number, w = 0.14): P2[] { const l = this.long / 2; return ([[-l, z - w], [l, z - w], [l, z + w], [-l, z + w]] as P2[]).map(([u, v]) => [this.mid[0] + u * this.c - v * this.s, this.mid[1] + u * this.s + v * this.c]); }
}
const KGREENS = [0x64843a, 0x4a6e36, 0x7f9c45, 0x557843, 0x939b4a, 0x6d8a84], KHUES = [0xc9345a, 0xe9e6dc, 0xc066ac, 0x9c48a4, 0xd4503c, 0xdc86a6], KSTONE = [0x757167, 0x64615a, 0x837d72, 0x6e6458];
/** The steep bridge: hard to walk up and hard to walk down, like a good life. At its lower end two steps lead to a round place of pebbles. */
const MOON = new Span([-179.95, -113.93], [-184.35, -117.39], (t) => 0.1 + 0.32 * t + 0.98 * (1 - (2 * t - 1) ** 2)), ROUND: P2 = [-185.88, -118.6], STEP = 0.36;
const nearMoon = (x: number, z: number) => Math.hypot(x - MOON.mid[0], z - MOON.mid[1]) < 3.4;
const moonFloor = (x: number, z: number, g: Ground) => {
  const h = MOON.over(0.98)(x, z, g); if (h !== undefined) return h; const [u, v] = MOON.along(x, z), d = u - MOON.long / 2;
  if (d > 0 && d < 2 * STEP && Math.abs(v) < 1.05) return MOON.to(g) + (d < STEP ? 0.28 : 0.14); return Math.hypot(x - ROUND[0], z - ROUND[1]) < 1.4 ? g.at(x, z) + 0.05 : MOONPOOL.over(x, z, g);
};
const MOONPOOL = new Pond([[-171.7, -131.5], [-166.5, -131.2], [-165, -130.8], [-164.2, -129.5], [-164.3, -126], [-165.5, -122], [-168.8, -118.5], [-171, -117.7], [-176.5, -117.5], [-180.3, -114], [-180.9, -112.5], [-180.4, -110.5], [-179.5, -109.5], [-175.3, -108], [-174.7, -107], [-174.3, -105], [-174.4, -103.5], [-175.1, -102.5], [-176.5, -102.2], [-179, -102.5], [-180, -102.9], [-183.5, -105.5], [-184.6, -107.5], [-186.5, -109.1], [-187.1, -110.5], [-187.1, -113], [-186.5, -114.2], [-184.5, -115.5], [-183, -117.7], [-180, -120.6], [-178.5, -121.4], [-176, -121.8], [-175, -122.4], [-174.5, -123.5], [-173.6, -130], [-172.8, -131]], [], 0.1, (x, z) => (nearMoon(x, z) ? 1.55 : 2.5));
const MOONMID: P2 = [-176, -117];
function moonBridge() {
  const w = new Works(), { water } = MOONPOOL, stone = w.of('stone'), paint = w.of('paint'), land = lawnOf(MOONPOOL), L = MOON.long / 2, W = 0.94, n = 24; MOONPOOL.lay(w, 0x55672e, 0x4a5b29, 0x2c2b24, [0.105, 0.125, 0.085]);
  // One curved slab with a thicker edge, on two footings.
  MOON.frame(stone).strip(cast, n, MOON.line(-0.01, 1.01), -W, W, -0.17, 0); for (const s of sides) stone.strip(0x969084, n, MOON.line(-0.015, 1.015), s * W - 0.09, s * W + 0.09, -0.34, 0.035); for (let i = 1; i < 12; i++) stone.stand(MOON.y(i / 12)).block(0x7f7a6f, (i / 12 - 0.5) * MOON.long, 0, 0, 0.018, 0.005, W * 2 - 0.2);
  stone.stand(MOON.y(0)).block(0x8d887c, -L - 0.12, -1.5, 0, 0.72, 1.485, 2.2); stone.stand(MOON.to).block(0x8d887c, L - 0.05, -1.3, 0, 0.5, 1.4, 2.15);
  for (const [d, y] of [[0, 0.28], [STEP, 0.14]]) stone.box(some([0x9b968a, 0x8f8a7e], d * 9), L + d, L + d + STEP + 0.04, -0.7, y, -1.05 + d * 0.1, 1.05 - d * 0.1);
  // The round place of pebbles in a ring of longer stones.
  const disc = (r: number, up: number): Corner[] => { const q = Array.from({ length: 20 }, (_, i): Corner => { const a = (i / 20) * tau, x = ROUND[0] + Math.cos(a) * r, z = ROUND[1] + Math.sin(a) * r; return [x, 0, z, on(x, z, up)]; }); return [...q, q[0]]; }, heart: Corner = [ROUND[0], 0, ROUND[1], on(...ROUND, 0.045)];
  w.of(TIMBER).at().net([disc(0, 0).map(() => heart), disc(0.7, 0.045), disc(1.32, 0.04), disc(1.36, -0.2)], (i, k) => blend(0x6f6c64, 0x8a867b, hash(i, k % 20, 3)), true, true);
  stone.at(); for (let i = 0; i < 19; i++) { const a = (i / 19) * tau, x = ROUND[0] + Math.cos(a) * 1.4, z = ROUND[1] + Math.sin(a) * 1.4; stone.rock(x, 0, z, 0.2 + 0.05 * hash(i, 4), 0.09, i, some(KSTONE, i, 6), 0x7b776c, on(x, z)); }
  for (let i = 0; i < 90; i++) { const a = i * 2.4, r = 1.24 * Math.sqrt((i + 0.5) / 90), x = ROUND[0] + Math.cos(a) * r, z = ROUND[1] + Math.sin(a) * r; stone.rock(x, 0.035, z, 0.06 + 0.035 * hash(i, 5), 0.03, i + 300, some([0x8f8b80, 0x77736a, 0xa29d91, 0x696660], i, 7), 0x8f8b80, on(x, z)); }
  // Red posts, and one rail that follows the curve and runs on past the last post.
  MOON.frame(paint); for (const s of sides) { const z = s * (W + 0.02); for (const t of [0.07, 0.285, 0.5, 0.715, 0.93]) paint.stand(MOON.y(t)).block(red, (t - 0.5) * MOON.long, -0.05, z, 0.115, 1.03, 0.115).turned(red, [[0.095, 0.98], [0.095, 1.02], [0, 1.09]], (t - 0.5) * MOON.long, z, 4, pi / 4); paint.strip(red, n, MOON.line(-0.07, 1.07), z - 0.05, z + 0.05, 0.8, 0.88).strip(blend(red, red, 0, 1.12), n, MOON.line(-0.08, 1.08), z - 0.085, z + 0.085, 0.88, 0.925); }
  const free: Bed['free'] = [[MOON.a[0], MOON.a[1], 1.35], [MOON.b[0], MOON.b[1], 1.35], [...ROUND, 1.6], [...MOON.mid, 1.7], [-186.9, -119.3, 1]];
  border(w, MOONPOOL, 0, 0.8, 11, { rocks: 0.3, flowers: 0.22, hues: KHUES, greens: KGREENS, stone: KSTONE, free });
  for (const [x, z, h, k] of [[-193.6, -114.3, 2, 3], [-170.2, -112.6, 1.8, 9]]) maple(w, x, z, land(x, z), h, k, k === 3 ? 0xb03a48 : 0x9c3240, true);
  for (const [x, z, h, k, q] of [[-191.6, -105.4, 4.4, 6, 0x86a044], [-182.6, -128.2, 4.2, 14, 0xd0563a]] as const) maple(w, x, z, land(x, z), h, k, q); pine(w, -171.2, -121.9, land(-171.2, -121.9), 2.2, 8); pine(w, -186.6, -124.6, land(-186.6, -124.6), 3.1, 19, 1, 0x64806c);
  for (const [x, z, r, h, k] of [[-186.6, -115.4, 0.8, 0.75, 4], [-177.6, -111.6, 0.6, 0.45, 14], [-167.4, -115.4, 1.1, 0.9, 15], [-178.6, -115.7, 0.55, 0.42, 23], [-183.4, -119.5, 0.7, 0.55, 31]]) stone.at().rock(x, -0.05, z, r, h, k, KSTONE[k % 4], 0x59622f, land(x, z)); for (const [x, z, r, h, k] of [[-169.6, -125.6, 0.9, 0.42, 3], [-180.4, -106, 0.55, 0.35, 8]]) wetStone(w, MOONPOOL, x, z, r, h, k);
  lantern(w, -173.4, -114.2, land(-173.4, -114.2, 0.02), 0.95); lilies(w, MOONPOOL, [[-170.2, -121.6, 1.4, 30], [-183.4, -108.6, 1.1, 24]]);
  // Fallen leaves on the water, as every autumn.
  w.green.foot(water); for (let i = 0; i < 60; i++) { const a = hash(i, 1) * tau, r = 2 * Math.sqrt(hash(i, 2)); w.green.flat('iris', -179.6 + Math.cos(a) * r, 0.02, -118.2 + Math.sin(a) * r * 0.6, 0.055, some([0xd0563a, 0xe08a3a, 0xc9a24a], i)); }
  w.more.push(swimmers('ducks', duck(), [[-169.4, -124, 2, 2.4]], 2)); const o = w.done(MOONMID, 0.9); o.userData.water = 0.7; swim(o, 0); return o;
}
/** The gentle one, of planks: two nearly straight halves that lean on a pier in the middle of the pond. */
const HEART = new Span([-162.14, -160.09], [-168.86, -156.11], (t) => 0.17 + 0.36 * (1 - Math.abs(2 * t - 1) ** 1.15)), nearHeart = (x: number, z: number) => Math.hypot(x - HEART.mid[0], z - HEART.mid[1]) < 4.4;
const HEARTPOOL = new Pond([[-175, -179], [-172.5, -178.8], [-171, -177.5], [-170.5, -171.5], [-169.5, -169.8], [-168, -169.3], [-163, -169.9], [-162, -169.4], [-161.4, -168.5], [-161.3, -166.5], [-161.6, -165], [-162.1, -164], [-163.8, -162.5], [-164.1, -161.5], [-163.5, -160.2], [-162.1, -159], [-161, -157.5], [-159.5, -156.8], [-158.7, -156], [-158.3, -155], [-158.3, -152.5], [-158.4, -151.5], [-159, -150.5], [-162, -148], [-163.5, -148], [-164.5, -149], [-165.2, -152.5], [-167, -155], [-168.1, -159], [-170.6, -161.5], [-172.1, -165.5], [-176, -167.3], [-177, -168.5], [-177.6, -171.5], [-177.4, -177], [-176.5, -178.4]], [], 0.42, (x, z) => (nearHeart(x, z) ? 1.55 : 2.4));
const HEARTMID: P2 = [-167, -162], WADER = HEARTPOOL.bank(0, HEARTPOOL.near(-171.4, -163.6), 0.7);
function heartBridge() {
  const w = new Works(), stone = w.of('stone'), paint = w.of('paint'), W = 0.98, L = HEART.long, land = lawnOf(HEARTPOOL); HEARTPOOL.lay(w, 0x55672e, 0x4a5b29, 0x2c2b24, [0.12, 0.14, 0.095]);
  const wood = HEART.frame(w.of(TIMBER)), floor = HEART.frame(w.of('wood')), n = 40; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; floor.stand(HEART.y(t)).block(some(grey, i, 4), (t - 0.5) * L, -0.06, 0, L / n - 0.02, 0.06, W * 2 + 0.12); }
  for (const s of sides) wood.strip(0x6d6558, 16, HEART.line(0, 1), s * W - 0.12, s * W + 0.03, -0.36, -0.065);
  // The pier: a thick round leg with a haunch that carries the middle.
  HEART.frame(stone).stand(HEART.y(0.5)).turned(0x8f8a7e, [[0.36, -4], [0.34, -0.95], [0.38, -0.8], [0, -0.8]], 0, 0, 12); stone.face(0x99948a, [-0.7, -0.38, -W], [0.7, -0.38, -W], [0.26, -0.84, -W * 0.8], [-0.26, -0.84, -W * 0.8]).face(0x99948a, [-0.7, -0.38, W], [0.7, -0.38, W], [0.26, -0.84, W * 0.8], [-0.26, -0.84, W * 0.8]).face(0x7d786c, [-0.26, -0.84, -W * 0.8], [0.26, -0.84, -W * 0.8], [0.26, -0.84, W * 0.8], [-0.26, -0.84, W * 0.8]); for (const s of sides) stone.face(0x8c877b, [s * 0.7, -0.38, -W], [s * 0.7, -0.38, W], [s * 0.26, -0.84, W * 0.8], [s * 0.26, -0.84, -W * 0.8]);
  for (const [t, x] of [[0, -1], [1, 1]]) stone.stand(HEART.y(t)).block(0x8d887a, x * (L / 2 + 0.02), -1.6, 0, 0.6, 1.53, 2.35);
  // Rails at the top and in the middle, thick posts with a dark cap at the ends and over the pier, thinner ones between.
  HEART.frame(paint); for (const s of sides) {
    const z = s * (W - 0.02); [0.02, 0.26, 0.5, 0.74, 0.98].forEach((t, i) => { const x = (t - 0.5) * L, thick = i % 2 === 0; paint.stand(HEART.y(t)).block(red, x, -0.36, z, thick ? 0.17 : 0.11, thick ? 1.36 : 1.18, thick ? 0.17 : 0.11); if (thick) paint.turned(0x4a443b, [[0.105, 0.97], [0.11, 1.05], [0.075, 1.08], [0.06, 1.12], [0.095, 1.19], [0.085, 1.25], [0.035, 1.31], [0, 1.35]], x, z, 10); });
    for (const [y0, y1, d] of [[0.76, 0.86, 0.05], [0.36, 0.44, 0.03]]) paint.strip(red, 16, HEART.line(0.02, 0.98), z - d, z + d, y0, y1);
  }
  const free: Bed['free'] = [[...HEART.a, 1.5], [...HEART.b, 1.5], [...HEART.mid, 1.9]];
  border(w, HEARTPOOL, 0, 0.8, 29, { rocks: 0.3, flowers: 0.26, hues: KHUES, greens: KGREENS, stone: KSTONE, free });
  for (const [x, z, h, k, c] of [[-171.9, -158.4, 2.1, 3, 0xc05058], [-159.2, -166, 1.7, 8, 0xc8606a]]) maple(w, x, z, land(x, z), h, k, c, true); for (const [x, z, h, k, c] of [[-156.4, -157.4, 4.8, 12, 0xc2595c], [-181.2, -168.4, 4.6, 16, 0x86a044], [-168.2, -146.2, 4.2, 21, 0x7b9a44]]) maple(w, x, z, land(x, z), h, k, c);
  pine(w, -158.9, -169.8, land(-158.9, -169.8), 2.6, 6); pine(w, -155.6, -150, land(-155.6, -150), 3, 13, 1, 0x64806c); lantern(w, -159.6, -161.9, land(-159.6, -161.9, 0.02), 0.9);
  for (const [x, z, r, h, k] of [[-173.4, -161.4, 1, 0.8, 4], [-159.4, -147.4, 1.1, 0.9, 10], [-179.8, -176, 1.2, 1, 17]]) stone.at().rock(x, -0.05, z, r, h, k, KSTONE[k % 4], 0x59622f, land(x, z)); wetStone(w, HEARTPOOL, -161.6, -153.4, 0.6, 0.4, 6);
  lilies(w, HEARTPOOL, [[-173.6, -173.2, 1.5, 34], [-161.6, -151.6, 0.9, 16]]);
  w.more.push(swimmers('ducks', duck(), [[-173.4, -172, 1.6, 2.4]], 2), heron(w, WADER[0], WADER[2], 120, WADER[3]!)); const o = w.done(HEARTMID, 0.9); o.userData.water = 0.7; o.userData.perch = 0.7; swim(o, 0); return o;
}
/** The gate of 2004: two trunks of cedar, a heavy roof, low walls. Its doors stand open. Their pattern is plain here, the real ones are a work of art. */
const ENTRY: P2 = [-51.4, -45.4], SILL: Foot = (g) => g.at(0, 0) + 0.03;
function kubotaGate() {
  const w = new Works(), wood = w.of(TIMBER), stone = w.of('stone').at().stand(SILL), log = 0xa8602f, beam = 0x8c4f28, tile = 0x613c30, edge = 0x4a2e1f;
  for (const s of sides) {
    // The doors move the frame of the wood, so every side begins with setting it back.
    wood.at().stand(SILL).beam(log, [s * 2.45, -0.4, 0], [s * 2.45, 3.3, 0], 0.24, 0.22, 12); stone.turned(0x8f8c83, [[0.42, -0.4], [0.38, 0.12], [0, 0.12]], s * 2.45, 0, 10); for (const z of sides) wood.box(log, s * 3.15 - 0.64, s * 3.15 + 0.34, 3.12, 3.3, z * 0.42 - 0.08, z * 0.42 + 0.08).beam(log, [s * 2.45, 2.7, z * 0.1], [s * 2.45, 3.4, z * 1.25], 0.07);
    const x = s * 4.65; stone.box(0x8c8980, x - 1.95, x + 1.95, -0.7, 0.15, -0.16, 0.16).box(0xcfccc0, s * 5.7 - 0.9, s * 5.7 + 0.9, 0.15, 2.3, -0.1, 0.1); wood.block(log, s * 6.55, -0.4, 0, 0.18, 2.8, 0.32).box(beam, x - 2.1, x + 2.1, 2.3, 2.47, -0.12, 0.12).gable(wood, tile, 4.3, 1.9, 2.5, 0.52, 4, edge, x, 0, 0.6);
    // The door leaf: a black frame with a row of plain bars.
    wood.at(s * 3.72, -0.3); for (const e of sides) wood.box(0x1c1b1a, e * 1.02 - 0.05, e * 1.02 + 0.05, 0.12, 2.25, -0.04, 0.04); for (const y of [0.12, 2.17]) wood.box(0x1c1b1a, -1.02, 1.02, y, y + 0.09, -0.04, 0.04);
    for (let i = 1; i < 9; i++) wood.beam(0x1c1b1a, [-0.97 + i * 0.215, 0.18, 0], [-0.97 + i * 0.215, 2.2, 0], 0.024);
  }
  wood.at().stand(SILL).box(log, -3.7, 3.7, 3.3, 3.54, -0.14, 0.14).box(beam, -2.4, 2.4, 2.62, 2.82, -0.09, 0.09); for (const z of [-1.3, 1.3]) wood.box(beam, -3.75, 3.75, 3.38, 3.54, z - 0.08, z + 0.08); for (const x of row(9, 7.2)) for (const s of sides) wood.beam(0x9a5a2e, [x, 3.47, s * 1.95], [x, 4.52, 0], 0.05);
  wood.gable(wood, tile, 8, 4.4, 3.56, 1.18, 9, edge, 0, 0, 0.6, 0x7c5231).box(0x5a382d, -4.05, 4.05, 4.8, 4.93, -0.17, 0.17); wood.box(beam, -3.95, 3.95, 4.4, 4.6, -0.07, 0.07); for (const s of sides) wood.block(log, s * 3.2, 3.54, 0, 0.16, 0.9, 0.16);
  for (const s of sides) w.lit.at().stand(SILL).block(0xd8cfb4, s * 1.95, 2.24, -0.1, 0.2, 0.34, 0.2);
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, x = s * (3.2 + 5 * hash(i, 1)), z = (i % 4 < 2 ? -1 : 1) * (1.3 + 1.7 * hash(i, 2)), R = 0.4 + 0.5 * hash(i, 3), flower = hash(i, 4) < 0.3; w.green.foot(on(x, z)); if (i % 6 === 0) w.green.tuft('fern', x, 0, z, 1.3, 0.8, 3, 0x7ea04c); else w.green.mound(x, -0.05, z, [R * 1.1, R * 0.85, R], flower ? some(KHUES, i) : some(KGREENS, i), { art: flower ? 'bloom' : 'leaf', n: 18, under: flower ? 0x3f5524 : undefined }); }
  for (const [x, z, r, h, k] of [[7.8, -3.2, 1, 0.8, 4], [6.5, -2.6, 0.6, 0.5, 9], [-4.6, 4.8, 1.2, 0.7, 12]]) stone.at().rock(x, 0, z, r, h, k, STONE[k % 4], 0x5a6330, on(x, z));
  maple(w, -6.4, 3.6, on(-6.4, 3.6), 1.9, 5, 0x9c3240, true); return w.done();
}
const post = (x: number, z: number, r = 0.45) => rect(r, r, x, z), shift = (p: P2[], [x, z]: P2): P2[] => p.map(([a, b]) => [a - x, b - z]);
const inDeck = (x: number, z: number) => x > DECK.x0 && x < DECK.x1 && z > DECK.z0 && z < DECK.z1;

export const GARDENS: Landmark[] = [
  { name: 'Seattle Japanese Garden', ...spot(JAPANESE, GATE), look: GATEWAY, spots: [[0, 0, 5], [-3, 0, 4], [6, -6, 6]], build: gatehouse, body: [rect(8.3, 20.4, 8.15, -6.6), rect(2.3, 0.5, 2.95, -1.85), rect(7.1, 4.1, -5.4, 0.3), rect(0.4, 3.9, 1.9, 0.3), rect(0.4, 3.9, -1.9, 0.3)],
    fit: stand(undefined, GATEWAY), move: (o, _t, night) => evening(o, night, 0.15, 4), visit: visit(QUEUE, undefined, GATEWAY, courtFloor, [[4.4, 4.6, 2.5], [-4.2, 7.8, 1]]) },
  { name: 'Seattle Japanese Garden Pond', ...spot(JAPANESE, MIDST), look: 0, spots: [[-80.9 - MIDST[0], -135.8 - MIDST[1], 2.5]], build: japanese, body: HALVES.map(([a, b]) => shift([onWall(a, -0.1), onWall(b, -0.1), onWall(b, 0.75), onWall(a, 0.75)], MIDST)),
    fit: stand(MIDST, 0, afloat(POND, PERCH[3]!)), move(o, time, night) { glow(o, night, 2.4); swim(o, time); }, visit: visit(GUESTS, MIDST, 0, (x, z, g) => planked(x, z, g) ?? (inDeck(x, z) ? MOONLIT(g) : climb(x, z, g) ?? POND.over(x, z, g)), [[-61.7, -148.4, 1], [-79.6, -138.4, 1]]) },
  { name: 'Shoseian Tea House', ...spot(JAPANESE, TEA), look: TEAWAY, clear: 5, build: teaHouse, body: [rect(3.4, 7.4, 1.25, 0.9), ...[[-3.05, -4.85], [-1.05, -4.85], [0.95, -4.85], [2.9, -4.85], [-3.05, -0.1], [-3.05, 4.6]].map(([x, z]) => post(x, z, 0.25)), rect(1.7, 1.5, -1.5, -3.6)],
    fit: stand(undefined, TEAWAY), move: (o, _t, night) => evening(o, night, 0.17, 4), visit: visit(TAKING_TEA, undefined, TEAWAY, teaFloor, [[-1.2, 7.4, 1], [-5.4, 0.2, 1], [6.4, 3.9, 1]]) },
  { name: 'Graham Visitors Center', ...spot(ARBORETUM, GRAHAM), look: EASTWARD, clear: 11, build: graham, body: [rect(13.6, 17.2, -11.15, 0.75), rect(16.8, 14.8, 9.6, -1.27), rect(5.8, 8.7, -1.6, -0.2), rect(0.7, 3.3, ...SIGN), rect(0.3, 3.6, ARM[0], ARM[1] - 1.7)],
    fit: stand(undefined, EASTWARD), move: (o, _t, night) => evening(o, night, 0.13, 5), visit: visit(CALLERS, undefined, EASTWARD, undefined, [[-20, 5, 1.5]]) },
  { name: 'Kubota Garden Moon Bridge', ...spot(KUBOTA, MOONMID), look: 0, build: moonBridge, body: sides.map((s) => shift(MOON.rail(s * 1.06), MOONMID)),
    fit: stand(MOONMID, 0, afloat(MOONPOOL, () => 0)), move(o, time, night) { glow(o, night, 2.4); swim(o, time); }, visit: visit([[-182.2, -116.05, 38, ['snap', 'standL'], MOON.y(0.55)], [-182.15, -115.3, 218, ['clasp', 'standR'], MOON.y(0.46)], ...chat(-172.2, -105.8, 2), [-187.4, -120.6, 60, ['snap', 'hip']]], MOONMID, 0, moonFloor, [[-174.4, -127.6, 1]]) },
  { name: 'Kubota Garden Heart Bridge', ...spot(KUBOTA, HEARTMID), look: 0, build: heartBridge, body: sides.map((s) => shift(HEART.rail(s * 1.1), HEARTMID)),
    fit: stand(HEARTMID, 0, afloat(HEARTPOOL, WADER[3]!)), move(o, time, night) { glow(o, night, 2.4); swim(o, time); }, visit: visit([[-164.6, -158.1, 149, ['clasp', 'standL'], HEART.y(0.4)], [-166.5, -158, 329, ['snap', 'standR'], HEART.y(0.62)], ...chat(-171.6, -153.4, 2)], HEARTMID, 0, (x, z, g) => HEART.over(1.03)(x, z, g) ?? HEARTPOOL.over(x, z, g)) },
  { name: 'Kubota Garden', ...spot(KUBOTA, ENTRY), look: 90, clear: 3, build: kubotaGate, body: sides.map((s) => rect(4.4, 0.7, s * 4.4, 0)),
    fit: stand(undefined, 90), move: (o, _t, night) => evening(o, night, 0.14, 4), visit: visit([...chat(-1, -5.4, 2), [1.3, 4.6, 165, ['read', 'standL']]], undefined, 90) },
];
