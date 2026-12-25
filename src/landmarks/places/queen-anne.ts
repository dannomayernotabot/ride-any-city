import * as THREE from 'three';
import type { Landmark } from '../index';
import { flood, group, made, type Made, type P2, type P3, rect } from '../kit';

// Queen Anne Hill: the old high school on the crest, the Willcox Walls on the west slope, the walls and hedges along the climb of the
// Counterbalance, and the bend at its top: Galer Crest Apartments, and the two low houses on the corner of Galer Street.
// Everything is written down in metres to the east (x) and to the south (z), the way it lies on the map.

const { abs, asin, ceil, cos, hypot, max, min, PI: pi, round, sin, sqrt } = Math, tau = pi * 2, sides = [-1, 1];
const mix = (a: number, b: number, t: number) => a + (b - a) * t, luck = (a: number, b = 0) => { const v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** A value read off a line of points. */
const along = (line: P2[], at: number) => {
  let i = 1; while (i < line.length - 1 && line[i][0] < at) i++; const [a, u] = line[i - 1], [b, v] = line[i]; return mix(u, v, max(0, min(1, (at - a) / (b - a))));
};

/** A point on a line, by how much of its pieces lie behind it. */
const trace = (line: P2[], t: number): P2 => { const v = min(1, max(0, t)) * (line.length - 1), i = min(line.length - 2, Math.floor(v)), [a, b] = [line[i], line[i + 1]]; return [mix(a[0], b[0], v - i), mix(a[1], b[1], v - i)]; };

/** An opening in a wall: from, to, sill, top, and how far its head is arched. */
type Hole = [number, number, number, number, number?];
/** How high an opening is at x. */
const head = ([a, b, , top, rise = 0]: Hole, x: number) => {
  if (!rise) return top; const w = (b - a) / 2, r = (w * w + rise * rise) / (2 * rise); return top - r + sqrt(max(0, r * r - (x - (a + b) / 2) ** 2));
};
const bow = (h: Hole, n = (h[4] ?? 0) > 1 ? 10 : (h[4] ?? 0) > 0.42 ? 5 : 3): P2[] => {
  const [a, b, , , rise = 0] = h; if (!rise) return [[a, h[3]], [b, h[3]]]; const w = (b - a) / 2, r = (w * w + rise * rise) / (2 * rise), e = asin(min(1, w / r));
  return Array.from({ length: n + 1 }, (_, i) => { const x = (a + b) / 2 + r * sin(mix(-e, e, i / n)); return [x, head(h, x)]; });
};

const tones = new Map<number, THREE.Color>(), tint = (c: number) => tones.get(c) ?? tones.set(c, new THREE.Color(c)).get(c)!;
const shade = (c: number, k: number) => [16, 8, 0].reduce((a, b) => a | (min(255, round((((c >> b) & 255) * round(k * 10)) / 10)) << b), 0);
interface Frame { x: number; y: number; z: number; c: number; s: number }

/** The points of one material, written straight into the lists of the model. In the frame of a wall x runs along it, y is up, and the front looks to -z. */
class Ink {
  private pos = new Float32Array(48000); private nor = new Float32Array(48000); private col = new Float32Array(48000); n = 0; /** How bright: only for lights. */ gain = 1;
  constructor(private f: Frame) {}
  point(x: number, y: number, z: number, u: number, v: number, w: number, t: THREE.Color) {
    const i = this.n++ * 3, { f } = this;
    if (i + 3 > this.pos.length) [this.pos, this.nor, this.col] = [this.pos, this.nor, this.col].map((a) => { const b = new Float32Array(a.length * 2); b.set(a); return b; });
    this.pos[i] = f.x + x * f.c - z * f.s; this.pos[i + 1] = f.y + y; this.pos[i + 2] = f.z + x * f.s + z * f.c;
    this.nor[i] = u * f.c - w * f.s; this.nor[i + 1] = v; this.nor[i + 2] = u * f.s + w * f.c;
    this.col[i] = t.r * this.gain; this.col[i + 1] = t.g * this.gain; this.col[i + 2] = t.b * this.gain;
  }
  /** A flat face, its corners running clockwise for whoever looks at it. */
  face(c: number, ...p: P3[]) {
    let u = 0, v = 0, w = 0; const t = tint(c);
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; u += (a[1] - b[1]) * (a[2] + b[2]); v += (a[2] - b[2]) * (a[0] + b[0]); w += (a[0] - b[0]) * (a[1] + b[1]); }
    const l = hypot(u, v, w); if (l < 1e-7) return; u /= l; v /= l; w /= l;
    for (let i = 2; i < p.length; i++) for (const [x, y, z] of [p[0], p[i - 1], p[i]]) this.point(x, y, z, u, v, w, t);
  }
  flat(c: number, x0: number, x1: number, y0: number, y1: number, z = 0) { if (x1 - x0 > 1e-3 && y1 - y0 > 1e-3) this.face(c, [x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z]); }
  /** A block of which only the front and two sides show. */
  rib(c: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) { this.slab(c, x0, x1, y0, y1, z0, z1, false, false, undefined, false); }
  level(c: number, x0: number, x1: number, z0: number, z1: number, y: number) { this.face(c, [x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]); }
  /** A block. rise: how its height follows a slope along x. */
  slab(c: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, back = false, under = true, rise = (_: number) => 0, over = true) {
    const a = rise(x0), b = rise(x1);
    this.face(c, [x0, y0 + a, z0], [x0, y1 + a, z0], [x1, y1 + b, z0], [x1, y0 + b, z0]); if (over) this.face(c, [x0, y1 + a, z0], [x0, y1 + a, z1], [x1, y1 + b, z1], [x1, y1 + b, z0]);
    if (under) this.face(c, [x0, y0 + a, z0], [x1, y0 + b, z0], [x1, y0 + b, z1], [x0, y0 + a, z1]); if (back) this.face(c, [x1, y0 + b, z1], [x1, y1 + b, z1], [x0, y1 + a, z1], [x0, y0 + a, z1]);
    this.face(c, [x0, y0 + a, z0], [x0, y0 + a, z1], [x0, y1 + a, z1], [x0, y1 + a, z0]); this.face(c, [x1, y0 + b, z0], [x1, y1 + b, z0], [x1, y1 + b, z1], [x1, y0 + b, z1]);
  }
  /** What is left of a band of wall between openings. */
  band(c: number, x0: number, x1: number, y0: number, y1: number, holes: Hole[], z = 0) {
    let x = x0; const m = (y0 + y1) / 2;
    for (const h of holes.filter((h) => h[2] < m && h[3] > m).sort((a, b) => a[0] - b[0])) { this.flat(c, x, h[0], y0, y1, z); x = h[1]; } this.flat(c, x, x1, y0, y1, z);
  }
  /** A wall with openings in it, and the sides of these openings. */
  wall(c: number, x0: number, x1: number, y0: number, y1: number, holes: Hole[], deep = 0.35, inner = c) {
    const cuts = [...new Set([y0, y1, ...holes.flatMap((h) => [h[2], h[3]])])].filter((y) => y >= y0 && y <= y1).sort((a, b) => a - b), who = (i: number) => holes.map((h, n) => (h[2] < (cuts[i] + cuts[i + 1]) / 2 && h[3] > (cuts[i] + cuts[i + 1]) / 2 ? n : '')).join();
    for (let i = 0, from = 0; i < cuts.length - 1; i++) if (i === cuts.length - 2 || who(i) !== who(i + 1)) {
      this.band(c, x0, x1, cuts[from], cuts[i + 1], holes.filter((h) => h[2] < cuts[i + 1] - 1e-4 && h[3] > cuts[from] + 1e-4 && h[2] < (cuts[i] + cuts[i + 1]) / 2 && h[3] > (cuts[i] + cuts[i + 1]) / 2));
      from = i + 1;
    }
    for (const h of holes) {
      const [a, b, y, top, rise = 0] = h, up = top - rise, p = bow(h);
      if (deep) { this.face(inner, [a, y, 0], [a, up, 0], [a, up, deep], [a, y, deep]); this.face(inner, [b, y, 0], [b, y, deep], [b, up, deep], [b, up, 0]); this.level(inner, a, b, 0, deep, y); }
      for (let i = 1; i < p.length; i++) {
        const [u, v] = p[i - 1], [w, q] = p[i]; if (rise) this.face(c, [u, v, 0], [u, top, 0], [w, top, 0], [w, q, 0]); if (deep) this.face(inner, [u, v, 0], [w, q, 0], [w, q, deep], [u, v, deep]);
      }
    }
  }
  /** The whole of an opening as one face. low: how much darker it gets towards the sill. */
  fill(c: number, h: Hole, z: number, low = 1) {
    const p: P2[] = [[h[0], h[2]], ...bow(h), [h[1], h[2]]], t = tint(c), full = this.gain;
    for (let i = 2; i < p.length; i++) for (const [x, y] of [p[0], p[i - 1], p[i]]) { this.gain = full * mix(low, 1, (y - h[2]) / (h[3] - h[2])); this.point(x, y, z, 0, 0, -1, t); } this.gain = full;
  }
  /** A turned body: radius and height from the bottom up. Few sides give an edged one. */
  turned(c: number, x: number, z: number, line: P2[], n = 10, edged = n < 9) {
    const t = tint(c);
    for (let j = 1; j < line.length; j++) {
      const [r, y] = line[j - 1], [q, h] = line[j], l = hypot(r - q, h - y) || 1, v = (r - q) / l, k = (h - y) / l;
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * tau, b = ((i + 1.5) / n) * tau, C = cos(a), S = sin(a), D = cos(b), T = sin(b);
        if (edged) { this.face(c, [x + r * C, y, z + r * S], [x + q * C, h, z + q * S], [x + q * D, h, z + q * T], [x + r * D, y, z + r * T]); continue; }
        const put = (e: number, g: number, m: number, o: number) => this.point(x + e * m, g, z + e * o, m * k, v, o * k, t);
        if (q > 1e-4) { put(r, y, C, S); put(q, h, C, S); put(q, h, D, T); } if (r > 1e-4) { put(r, y, C, S); put(q, h, D, T); put(r, y, D, T); }
      }
    }
  }
  /** An egg: urns, bushes, shields. */
  blob(c: number, x: number, y: number, z: number, a: number, b: number, d: number, n = 6, m = ceil(n * 0.6)) {
    const t = tint(c), at = (i: number, j: number): [number, number, number] => { const e = (i / n) * tau, f = (j / m - 0.5) * pi; return [cos(e) * cos(f), sin(f), sin(e) * cos(f)]; };
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (const [u, v] of j === 0 ? [[0, 0], [0, 1], [1, 1]] : j === m - 1 ? [[0, 0], [0, 1], [1, 0]] : [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
      const [p, q, r] = at(i + u, j + v), l = hypot(p / a, q / b, r / d); this.point(x + p * a, y + q * b, z + r * d, p / a / l, q / b / l, r / d / l, t);
    }
  }
  /** Leaves: a skin over at(u, v), seen from where u runs to the right and v up, that swells and dips, every corner in a green of its own, and loose leaves on top. whole: it closes in u, like a ball. deep: how dark it is between the leaves. */
  leafy(c: number, n: number, m: number, at: (u: number, v: number) => P3, seed: number, leaves = 0, bump = 0.12, big = 0.13, whole = false, deep = 1) {
    const out = (u: number, v: number): P3 => {
      const e = 0.3 / n, f = 0.3 / m, [a, b, d] = at(whole ? u - e : max(0, u - e), v), [p, q, r] = at(whole ? u + e : min(1, u + e), v), [g, h, i] = at(u, max(0, v - f)), [j, k, l] = at(u, min(1, v + f));
      const x = (q - b) * (l - i) - (r - d) * (k - h), y = (r - d) * (j - g) - (p - a) * (l - i), z = (p - a) * (k - h) - (q - b) * (j - g), w = hypot(x, y, z); return w < 1e-9 ? [0, 1, 0] : [x / w, y / w, z / w];
    };
    const spot = (i: number, j: number) => {
      const o = whole ? i % n : i, p = at(i / n, j / m), q = out(i / n, j / m), l = (luck(o + seed, j) - 0.45) * bump * 2, w = [0, 1, 2].map((k) => q[k] + (luck(o * 3 + k, j + seed) - 0.5) * 0.4), h = hypot(w[0], w[1], w[2]);
      return { p: p.map((v, k) => v + q[k] * l) as P3, q: w.map((v) => v / h) as P3, t: tint(shade(c, deep * (0.72 + 0.3 * luck(j + seed, o) + 0.2 * max(0, q[1])))) };
    };
    const grid = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => spot(i, j)));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const { p, q, t } = grid[i + u][j + v]; this.point(...p, ...q, t); }
    for (let i = 0; i < leaves; i++) {
      const u = mix(0.02, 0.98, luck(i, seed + 0.3)), v = mix(0.03, 0.97, luck(seed + 0.7, i)), p = at(u, v), q = out(u, v), o = bump * (0.3 + 0.9 * luck(i, seed + 2)), turn = luck(seed + 3, i) * tau, r = big * (0.7 + 0.7 * luck(i, seed + 4)), t = tint(shade(c, 0.75 + 0.6 * luck(i, seed + 1))), w = [0, 1, 2].map((k) => q[k] + (luck(i * 3 + k, seed + 5) - 0.4) * 1.1), h = hypot(w[0], w[1], w[2]) || 1;
      const l = hypot(q[0], q[2]) || 1, a: P3 = [-q[2] / l, 0, q[0] / l], b: P3 = [q[1] * a[2], q[2] * a[0] - q[0] * a[2], -q[1] * a[0]];
      for (const k of [0, 1, 2]) { const g = turn + k * 2.1, m = cos(g) * r, n = sin(g) * r, d = o + (k ? 0 : r * 0.7); this.point(p[0] + a[0] * m + b[0] * n + q[0] * d, p[1] + b[1] * n + q[1] * d, p[2] + a[2] * m + b[2] * n + q[2] * d, w[0] / h, w[1] / h, w[2] / h, t); }
    }
  }
  /** A bush. n: how finely it is cut. */
  bush(c: number, x: number, y: number, z: number, a: number, b: number, seed: number, n = 6) {
    this.leafy(c, n, n < 7 ? 3 : 5, (u, v) => { const e = -u * tau, f = mix(-0.32, 0.5, v) * pi, r = cos(f) * a * 0.9; return [x + cos(e) * r, y + sin(f) * b * 0.92, z + sin(e) * r]; }, seed, 0, min(a, b) * 0.14, 0, true, 0.75);
    this.spray(shade(c, 1.12), x, y, z, a, b, seed, round(n * n * 1.3), min(a, b) * (n < 7 ? 0.19 : 0.11), 0.86);
  }
  /** An airy crown of single leaves, denser towards the outside. from: how close to its middle they start. */
  spray(c: number, x: number, y: number, z: number, a: number, b: number, seed: number, n: number, big = 0.08, from = 0.35) {
    for (let i = 0; i < n; i++) {
      const h = 1 - (1.7 * (i + 0.5)) / n, e = i * 2.4 + seed, q = sqrt(1 - h * h), d = from + (1.02 - from) * sqrt(luck(i, seed)), u = cos(e) * q, w = sin(e) * q, t = tint(shade(c, 0.5 + 0.35 * d + 0.45 * luck(seed, i))), p = luck(i, seed + 1) * tau, l = luck(i, seed + 2) * 2 - 1;
      // A leaf turned any way round, its good side out.
      const g = luck(seed + 4, i) * tau, C = cos(g), S = sin(g), m = 1.2 - abs(l), f = 1.2 * l, v = h * 0.6 + 0.5, way = -S * f * u - m * v + C * f * w < 0 ? -2.1 : 2.1;
      for (const k of [0, 1, 2]) { const o = cos(p + k * way) * big, n = sin(p + k * way) * big; this.point(x + u * a * d + C * o - S * m * n, y + h * b * d + f * n, z + w * a * d + S * o + C * m * n, u, v, w, t); }
    }
  }
  tube(c: number, [x, y, z]: P3, [u, v, w]: P3, r: number, q = r, n = 5) {
    const d = new THREE.Vector3(u - x, v - y, w - z).normalize(), a = new THREE.Vector3(abs(d.y) > 0.9 ? 1 : 0, abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), b = d.clone().cross(a), t = tint(c);
    const put = (i: number, end: boolean) => {
      const C = cos((i / n) * tau), S = sin((i / n) * tau), m = a.x * C + b.x * S, o = a.y * C + b.y * S, e = a.z * C + b.z * S, k = end ? q : r;
      this.point((end ? u : x) + m * k, (end ? v : y) + o * k, (end ? w : z) + e * k, m, o, e, t);
    };
    for (let i = 0; i < n; i++) for (const [e, end] of [[i, 0], [i + 1, 1], [i, 1], [i, 0], [i + 1, 0], [i + 1, 1]]) put(e, !!end);
  }
  /** A moulding that runs around an outline: how far out and how high, from the bottom up. */
  moulding(c: number, ring: P2[], line: P2[], leave: number[] = []) {
    const n = ring.length, out = ring.map(([x, z], i): P2 => { const [u, v] = ring[(i + n - 1) % n], [p, q] = ring[(i + 1) % n], a = hypot(x - u, z - v), b = hypot(p - x, q - z), e = [(z - v) / a, (u - x) / a], f = [(q - z) / b, (x - p) / b], k = 1 + e[0] * f[0] + e[1] * f[1]; return [(e[0] + f[0]) / k, (e[1] + f[1]) / k]; });
    const at = (i: number, [o, y]: P2): P3 => [ring[i % n][0] + out[i % n][0] * o, y, ring[i % n][1] + out[i % n][1] * o];
    for (let i = 0; i < n; i++) if (!leave.includes(i)) for (let j = 1; j < line.length; j++) this.face(c, at(i, line[j - 1]), at(i, line[j]), at(i + 1, line[j]), at(i + 1, line[j - 1]));
  }
  /** A level surface with any outline. */
  cap(c: number, ring: P2[], y: number) {
    for (const t of THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
      const p = t.map((i): P3 => [ring[i][0], y, ring[i][1]]), [a, b, d] = p; this.face(c, ...((b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]) > 0 ? p : p.reverse()));
    }
  }
  /** Plain letters of straight strokes. x is the middle of the word. */
  text(c: number, word: string, h: number, x: number, y: number, z: number, thick = 0.15) {
    const k = h / 6, lines: number[][] = []; let u = 0;
    for (const l of word) {
      for (const s of GLYPH[l]?.split(',') ?? []) { const p = s.split(' ').map((q) => [u + +q[0], +q[1]]); for (let i = 1; i < p.length; i++) lines.push([...p[i - 1], ...p[i]]); } u += l === ' ' ? 3 : l === 'I' ? 2.2 : 5.8;
    }
    const wide = (u - 1.8) * k, t = (h * thick) / 2;
    for (const [a, b, d, e] of lines) {
      const l = hypot(d - a, e - b), p = ((d - a) / l) * t, q = ((e - b) / l) * t, X = (v: number) => x + wide / 2 - v * k;
      this.face(c, [X(d) - p * 0.8 - q, y + e * k + q * 0.8 - p, z], [X(d) - p * 0.8 + q, y + e * k + q * 0.8 + p, z], [X(a) + p * 0.8 + q, y + b * k - q * 0.8 + p, z], [X(a) + p * 0.8 - q, y + b * k - q * 0.8 - p, z]);
    }
  }
  done(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(), put = (n: string, a: Float32Array) => g.setAttribute(n, new THREE.BufferAttribute(a.slice(0, this.n * 3), 3)); put('position', this.pos); put('normal', this.nor); put('color', this.col); return g; }
}
const GLYPH: Record<string, string> = {
  A: '00 26 40,12 32', B: '00 06 36 45 44 33 42 41 30 00,03 33', C: '45 36 16 05 01 10 30 41', D: '00 06 26 44 42 20 00', E: '46 06 00 40,03 33', F: '46 06 00,03 33', G: '45 36 16 05 01 10 30 41 43 23', H: '00 06,40 46,03 43', I: '00 06', L: '06 00 40', N: '00 06 40 46',
  O: '10 01 05 16 36 45 41 30 10', P: '00 06 36 45 44 33 03', Q: '10 01 05 16 36 45 41 30 10,22 40', R: '00 06 36 45 44 33 03,23 40', S: '45 36 16 05 04 13 33 42 41 30 10 01', T: '20 26,06 46', U: '06 01 10 30 41 46', Y: '06 23 46,23 20', Z: '06 46 00 40', '5': '46 06 04 34 43 41 30 10 01', '2': '05 16 36 45 44 00 40', '0': '10 01 05 16 36 45 41 30 10', '1': '15 26 20',
};

/** Things that stand on ground of their own height: where that is looked up, and how high the ground was when this was drawn. */
interface Seat { at: P3[]; from: number[]; up: number }
/** All materials of a model and the frame they share. */
class Work {
  private f: Frame = { x: 0, y: 0, z: 0, c: 1, s: 0 }; private seats: Seat[] = [];
  brick = new Ink(this.f); stone = new Ink(this.f); glass = new Ink(this.f); /** Everything that shines at night, laid over what is there by day. */ lit = new Ink(this.f);
  private inks: [Ink, Made | 'lit'][] = [[this.brick, 'brick'], [this.stone, 'stone'], [this.glass, 'glass'], [this.lit, 'lit']];
  constructor(private mid: P2 = [0, 0], private look = 0) {}
  /** The frame of a wall that looks to a bearing, with the middle of its foot at x, z. */
  at(x = 0, z = 0, turn = 0, y = 0) {
    const { f, look, mid } = this, k = (look * pi) / 180, a = ((turn - look) * pi) / 180, u = x - mid[0], v = z - mid[1]; f.x = u * cos(k) + v * sin(k); f.z = v * cos(k) - u * sin(k); f.y = y;
    f.c = cos(a); f.s = sin(a);
  }
  /** The frame of the wall from a to b. Its front is on the left of whoever walks from b to a. */
  from(a: P2, b: P2, y = 0) { this.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / pi, y); return hypot(b[0] - a[0], b[1] - a[1]); }
  seat(...at: P3[]) { this.seats.push({ at, from: this.inks.map(([i]) => i.n), up: 0 }); }
  /** A lamp: its body by day in the first colour, and its light at night in the second. */
  lamp(ink: Ink, c: number, light: number, gain: number, draw: (i: Ink, c: number) => void) { draw(ink, c); this.lit.gain = gain; draw(this.lit, light); }
  /** A room behind a window. A window is lit as a whole or not at all. */
  room(h: Hole, z: number, share = 0.4, seed = this.f.x * 1.3 + this.f.z * 0.7 + h[0] * 3.1 + h[2] * 5.7) {
    if (luck(seed, 3) > share) return; this.lit.gain = 0.12 + 0.2 * luck(seed, 5); this.lit.fill([0xffb060, 0xffbf78, 0xffa552, 0xffc98a][Math.floor(luck(seed, 8) * 4)], h, z, 0.4);
  }
  /** bricks: how much finer they are than those of the kit. */
  done(bricks = 1) {
    const o = group(...this.inks.filter(([i]) => i.n).map(([i, what]) => {
      const m = what === 'lit' ? new THREE.Mesh(i.done(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })) : made([i.done()], what), k = this.inks.findIndex(([j]) => j === i);
      if (what === 'lit') { m.userData.lit = true; m.visible = false; }
      // The glass of the kit lights up in cells of 3 by 3.7 m, whatever windows are there. Drawn a hundred times smaller, all of it lies in one cell that stays dark, and room() makes the light.
      if (what === 'glass') { const p = m.geometry.attributes.position, by = [1.5, 1.85, 1.5]; m.scale.setScalar(100); m.position.set(-150, -185, -150); for (let n = 0; n < p.count; n++) p.setXYZ(n, p.getX(n) / 100 + by[0], p.getY(n) / 100 + by[1], p.getZ(n) / 100 + by[2]); }
      if (what === 'brick') { m.geometry.scale(bricks, bricks, bricks); m.scale.setScalar(1 / bricks); }
      m.userData.seats = this.seats.map((s, n) => [s.from[k], this.seats[n + 1]?.from[k] ?? i.n]); return m;
    }));
    o.userData.seats = this.seats; o.userData.mid = this.mid; return o;
  }
}
/** The lights of a model at night: lamps, windows, and floodlight from the ground, whatever scale its parts are drawn in. */
function shine(o: THREE.Object3D, night: number, colour: number, power: number, reach: number) {
  flood(o, night, colour, power, reach);
  for (const m of o.children as THREE.Mesh[]) { const f = m.userData.flood as { value: THREE.Vector4 } | undefined; if (f) f.value.w = reach / m.scale.y; if (m.userData.lit) { m.visible = night > 0.02; (m.material as THREE.MeshBasicMaterial).color.setScalar(night); } }
}
/** Sets everything down on the ground of the game. */
const settle: NonNullable<Landmark['fit']> = (o, land) => {
  const [mx, mz] = o.userData.mid as P2;
  (o.userData.seats as Seat[]).forEach((s, n) => {
    const d = s.at.map(([x, z, y]) => (land(o.position.x + x - mx, o.position.z + z - mz) ?? NaN) - y - o.position.y).filter((v) => v === v); if (!d.length) return;
    const up = d.reduce((a, b) => a + b, 0) / d.length, by = up - s.up; if (abs(by) < 0.004) return; s.up = up;
    for (const m of o.children as THREE.Mesh[]) {
      const r = (m.userData.seats as P2[] | undefined)?.[n]; if (!r || r[0] === r[1]) continue; const p = m.geometry.attributes.position;
      for (let i = r[0]; i < r[1]; i++) p.setY(i, p.getY(i) + by / m.scale.y); p.needsUpdate = true; m.geometry.computeBoundingSphere();
    }
  });
};

/** Frame and bars of a window. up and cross: where bars stand (as parts of the width and the height), how thick, and from where to where. */
type Bar = [number, number, number?, number?];
function sash(k: Work, c: number, h: Hole, deep: number, up: Bar[], cross: Bar[], pane = 0x66767e, edge = 0.09, share = 0.4) {
  const [a, b, y, top] = h, z = deep - 0.05, p = bow(h), w = b - a, t = top - y; const ink = k.stone; k.glass.fill(pane, h, deep); k.room(h, deep - 0.012, share);
  ink.flat(c, a, a + edge, y, head(h, a + edge) - edge * 0.5, z); ink.flat(c, b - edge, b, y, head(h, b - edge) - edge * 0.5, z); ink.flat(c, a, b, y, y + edge, z);
  for (let i = 1; i < p.length; i++) ink.face(c, [p[i - 1][0], p[i - 1][1] - edge, z], [...p[i - 1], z], [...p[i], z], [p[i][0], p[i][1] - edge, z]);
  for (const [x, q, from = 0, to = 1] of up) { const m = a + x * w; ink.flat(c, m - q / 2, m + q / 2, y + from * t, to < 1 ? y + to * t : head(h, m), z - (q > 0.1 ? 0.03 : 0)); }
  for (const [v, q, from = 0, to = 1] of cross) ink.flat(c, a + from * w, a + to * w, y + v * t - q / 2, y + v * t + q / 2, z - 0.01);
}

// ---- Queen Anne High School, 1909: three floors of pale brick on a stone base, terracotta, a temple front, balls on the attic. ----

const CREAM = 0xbeb5a5, BASE = 0xb3a58e, TRIM = 0xc4b19f, DARK = 0x43343a, SHADE = 0x9d9484, ROOF = 0x77736c;
const HIGH: P2[] = [[-35.5, -29.9], [-22.5, -29.9], [-22.5, -21.8], [-8.9, -21.8], [-8.9, -23.9], [8.9, -23.9], [8.9, -21.8], [22.5, -21.8], [22.5, -29.9], [35.5, -29.9], [35.5, -19.2], [37.4, -19.2], [37.4, -2.7], [35.5, -2.7], [35.5, 8.2], [22.5, 8.2], [22.5, 0.2], [-22.5, 0.2], [-22.5, 8.2], [-35.5, 8.2], [-35.5, -2.7], [-37.4, -2.7], [-37.4, -19.2], [-35.5, -19.2]];
const WEST = rect(22.8, 48.4, -25.4, 32.4), EAST = rect(16.2, 17.1, 31, 16.75), HALL: P2[] = [[-13.5, 0.2], [13, 0.2], [13, 12.2], [8, 12.2], [8, 20.5], [-8.6, 20.5], [-8.6, 12.2], [-13.5, 12.2]], GYM = rect(25, 46.6, -25.5, 84.7);

/** Four rows of windows, one above the other. bays: middle and width. court: seen from far away only, so they lie flat on the wall. */
function storeys(k: Work, len: number, bays: P2[], plain = false, foot = -7, court = false) {
  const e = len / 2, at = (y: number, top: number, rise: number) => bays.map(([x, w]): Hole => [x - w / 2, x + w / 2, y, top, w > 2.4 ? (plain && rise ? 0.4 : rise) : 0]), low = [...at(0.75, 2.85, 0), ...(foot < -8 ? at(-3.4, -1, 0) : [])], rows = [at(4, 7, 0.5), at(8.9, 11.7, 0), at(13.4, 16.15, 0.45)], all = rows.flat();
  const deep = court ? -0.02 : 0.36; k.stone.wall(BASE, -e, e, foot, 3.2, court ? [] : low, 0.4, SHADE); k.brick.wall(CREAM, -e, e, 3.2, 17, court ? [] : all, 0.36);
  for (const h of [...low, ...all]) {
    const [a, b, y, top] = h, wide = b - a > 2.4, m = (a + b) / 2, base = y < 3;
    if (plain && wide) {
      k.stone.fill(DARK, h, deep); const f = b - a, t = top - (h[4] ?? 0), at = luck(m + len, y);
      const p: Hole = [a + 0.03 * f, b - 0.03 * f, y + 0.09, t - 0.04]; k.glass.fill(0x66767e, p, deep - 0.03); k.room(p, deep - 0.04, 0.4, at * 50); for (const u of [0.25, 0.75]) k.stone.flat(DARK, a + (u - 0.03) * f, a + (u + 0.03) * f, y, t, deep - 0.05);
      k.stone.flat(DARK, a, b, y + 0.48 * (t - y), y + 0.52 * (t - y), deep - 0.055);
    }
    else sash(k, DARK, h, base && !court ? 0.4 : deep, wide ? [[0.25, 0.15], [0.75, 0.15], ...(plain || base ? [] : [[0.5, 0.045, 0.5], [0.125, 0.045, 0.5], [0.875, 0.045, 0.5]] as Bar[])] : [[0.5, 0.05]], base ? [] : plain || !wide ? [[0.5, 0.1]] : [[0.5, 0.1], [0.75, 0.04]]);
    if (base) continue;
    k.stone.face(TRIM, [a - 0.12, y - 0.2, -0.12], [a - 0.12, y, -0.12], [b + 0.12, y, -0.12], [b + 0.12, y - 0.2, -0.12]); if (plain) continue; k.stone.level(TRIM, a - 0.12, b + 0.12, -0.12, 0, y); k.stone.level(SHADE, a - 0.12, b + 0.12, -0.12, 0, y - 0.2);
    // A keystone between two shorter ones.
    k.stone.rib(TRIM, m - 0.2, m + 0.2, top - 0.08, top + 0.74, -0.17, 0); for (const s of sides) k.stone.flat(TRIM, m + s * 0.38 - 0.18, m + s * 0.38 + 0.18, top - 0.02, top + 0.56, -0.05);
  }
  if (!plain) for (const y of [3.95, 4.55, 5.15, 5.75, 6.35, 6.95]) k.stone.band(SHADE, -e, e, y, y + 0.07, rows[0], -0.012);
}
/** A gable with its cornice, a round opening, and the roof behind it. */
function gable(k: Work, half: number, y: number, rise: number, back: number, blocks: number, wide = 0.95, z = -0.12) {
  k.brick.face(CREAM, [-half, y, z], [0, y + rise, z], [half, y, z]);
  for (const s of sides) {
    const p = (u: number, o: number, v: number): P3 => [s * half * (1 - u), y + rise * u + o, v], put = (c: number, a: P3, b: P3, d: P3, e: P3, ink = k.stone) => (s < 0 ? ink.face(c, a, b, d, e) : ink.face(c, e, d, b, a)), out = z - wide;
    put(TRIM, p(-0.06, -0.05, out), p(-0.06, 0.55, out - 0.2), p(1, 0.55, out - 0.2), p(1, -0.05, out)); put(SHADE, p(-0.06, -0.05, z), p(-0.06, -0.05, out), p(1, -0.05, out), p(1, -0.05, z));
    put(TRIM, p(0, -0.55, z - 0.12), p(0, -0.05, z - 0.12), p(1, -0.05, z - 0.12), p(1, -0.55, z - 0.12));
    put(ROOF, p(-0.06, 0.55, out - 0.2), p(-0.06, 0.55, back), p(1, 0.55, back - half), p(1, 0.55, out - 0.2));
    for (let i = 0; i < blocks; i++) { const u = (i + 0.6) / blocks, x = s * half * (1 - u), h = y + rise * u - 0.05; k.stone.slab(TRIM, x - 0.17, x + 0.17, h - 0.34, h, z - wide + 0.2, z, false, true); }
  }
  k.stone.face(ROOF, [half * 1.06, y + 0.55 - rise * 0.06, back], [0, y + rise + 0.55, back - half], [-half * 1.06, y + 0.55 - rise * 0.06, back]);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * tau, b = ((i + 1) / 14) * tau, h = y + rise * 0.4, q = (e: number, r: number, v: number): P3 => [cos(e) * r, h + sin(e) * r, v];
    k.stone.face(TRIM, q(b, 0.46, z - 0.14), q(b, 0.8, z - 0.1), q(a, 0.8, z - 0.1), q(a, 0.46, z - 0.14)); k.stone.face(0x2a2627, q(b, 0.47, z - 0.05), q(a, 0.47, z - 0.05), [0, h, z - 0.05]);
  }
}
/** The shields of terracotta under the cornice. */
const shield = (k: Work, x: number, y: number, z = -0.2, s = 1) => {
  k.stone.blob(0xb7a98f, x, y, z, 0.4 * s, 0.58 * s, 0.26 * s, 6, 3); k.stone.rib(TRIM, x - 0.62 * s, x + 0.62 * s, y + 0.32 * s, y + 0.62 * s, z - 0.12, z + 0.2);
  k.stone.blob(0xa99b82, x, y - 0.72 * s, z, 0.26 * s, 0.24 * s, 0.2 * s, 5, 2);
};

/** A gull that sits on the roof. */
function gull(k: Work, y: number) {
  k.stone.blob(0xe9e8e2, 0, y, 0, 0.1, 0.1, 0.25, 6, 3); k.stone.blob(0xf1f0ea, 0, y + 0.15, -0.24, 0.065, 0.07, 0.08, 5, 3); k.stone.face(0xd9a02f, [-0.02, y + 0.15, -0.3], [0.02, y + 0.15, -0.3], [0, y + 0.12, -0.4]);
  for (const s of sides) { const p: P3[] = [[s * 0.07, y + 0.05, -0.12], [s * 0.07, y + 0.05, 0.12], [s * 0.11, y - 0.01, 0.3], [s * 0.11, y - 0.01, -0.08]]; k.stone.face(0xa3a7ab, ...(s > 0 ? p : p.reverse())); }
}
function portico(k: Work) {
  const wall = 1.15, cols = [-5.7, -1.9, 1.9, 5.7], doors = [-3.8, 0, 3.8];
  // The wall behind the columns: three double doors, each under a fan and a low window.
  const fans = doors.map((x): Hole => [x - 1.15, x + 1.15, 1.15, 5.35, 1.15]), over = doors.map((x): Hole => [x - 1.45, x + 1.45, 5.95, 7.15]);
  k.stone.wall(0xc4b498, -6.6, 6.6, 0, 7.6, [...fans, ...over], 0.3); over.forEach((h) => sash(k, DARK, h, 0.3, [[0.5, 0.05]], [], 0x8a8268, 0.09, 1));
  fans.forEach((h, i) => {
    const x = doors[i], y = 4.12; k.glass.fill(0x6b7a80, h, 0.3); k.room([h[0], h[1], 4.2, h[3], h[4]], 0.28, 1, 1); k.stone.flat(0x1c1618, x - 1.15, x + 1.15, 1.15, 3.95, 0.23); k.stone.slab(DARK, x - 1.15, x + 1.15, 3.95, 4.2, 0.12, 0.3); k.stone.slab(TRIM, x - 0.17, x + 0.17, 5.25, 5.8, -0.12, 0);
    for (let j = 0; j <= 8; j++) {
      const a = (j / 8) * pi, b = ((j + 1) / 8) * pi, q = (e: number, r: number): P3 => [x + cos(e) * r, y + sin(e) * r, 0.24];
      if (j < 8) for (const [r, d] of [[1.05, 1.17], [0.5, 0.57]]) k.stone.face(DARK, q(b, r), q(b, d), q(a, d), q(a, r));
      if (j % 2 === 0 && j % 8) {
        const c = cos(a), s = sin(a), e = 0.03;
        k.stone.face(DARK, [x + c * 0.55 + s * e, y + s * 0.55 - c * e, 0.23], [x + c * 0.55 - s * e, y + s * 0.55 + c * e, 0.23], [x + c * 1.1 - s * e, y + s * 1.1 + c * e, 0.23], [x + c * 1.1 + s * e, y + s * 1.1 - c * e, 0.23]);
      }
    }
    for (const s of sides) {
      const m = x + s * 0.575, d: Hole = [m - 0.33, m + 0.33, 2.15, 3.7]; k.stone.flat(DARK, m - 0.565, m + 0.565, 1.15, 3.95, 0.2); k.stone.flat(0x35282d, m - 0.37, m + 0.37, 2.11, 3.74, 0.185); k.glass.fill(0x66767e, d, 0.17); k.room(d, 0.158, 1, 1);
      k.stone.flat(0x35282d, m - 0.36, m + 0.36, 1.35, 1.95, 0.17); k.stone.tube(0xa88f55, [m - s * 0.47, 2.05, 0.11], [m - s * 0.47, 2.5, 0.11], 0.022, 0.022, 4);
    }
  });
  for (const x of cols) k.stone.slab(TRIM, x - 0.42, x + 0.42, wall, 7.4, -0.16, 0);
  // The porch, its steps and rails.
  k.stone.slab(0x9d988c, -6.9, 6.9, -1, wall, -3.7, 0, false, false); for (let i = 0; i < 4; i++) k.stone.slab(0xa6a195, -5.1, 5.1, -1, wall - 0.122 * (i + 1), -4.05 - i * 0.34, -3.6, false, false);
  for (const x of cols) {
    k.stone.slab(0xaaa493, x - 0.68, x + 0.68, -1, wall - 0.05, -4.5, -3.6, false, false); if (abs(x) < 5) for (const [a, b] of [[[0.6, wall + 0.85, -3.75], [0.6, 1.45, -5.4]], [[0.6, wall, -3.75], [0.6, wall + 0.86, -3.75]], [[0.6, 0.4, -5.4], [0.6, 1.46, -5.4]]] as [P3, P3][]) for (const s of sides) k.stone.tube(0x2c2528, [x + a[0] * s, a[1], a[2]], [x + b[0] * s, b[1], b[2]], 0.025, 0.025, 4);
  }
  for (const x of cols) {
    k.stone.turned(TRIM, x, -3, [[0.66, wall], [0.66, wall + 0.2], [0.6, wall + 0.24], [0.6, wall + 0.42], [0.53, wall + 0.46], [0.485, 6.85], [0.55, 6.92], [0.55, 7], [0.49, 7.04], [0.52, 7.18], [0.68, 7.36]], 14);
    k.stone.slab(TRIM, x - 0.72, x + 0.72, 7.36, 7.56, -3.72, -2.28);
    // The joints between the drums.
    for (const y of [2.4, 3.4, 4.4, 5.4, 6.3]) { const q = along([[1.6, 0.53], [6.85, 0.485]], y) + 0.004; k.stone.turned(0x8f8172, x, -3, [[q, y], [q, y + 0.03]], 14); }
  }
  // Architrave, the name, teeth, cornice, and four small crests on top.
  k.stone.slab(TRIM, -6.5, 6.5, 7.56, 7.95, -3.6, 0); k.stone.slab(0xc4b498, -6.44, 6.44, 7.95, 8.75, -3.54, 0, false, false);
  k.stone.text(0x3d3634, 'QUEEN ANNE HIGH SCHOOL', 0.42, 0, 8.14, -3.56, 0.17);
  for (let x = -6.4; x < 6.5; x += 0.32) k.stone.rib(TRIM, x - 0.09, x + 0.09, 8.75, 8.93, -3.72, -3.5);
  for (const s of sides) for (let z = -3.4; z < 0; z += 0.4) k.stone.slab(TRIM, s * 6.5 - 0.12, s * 6.5 + 0.12, 8.75, 8.93, z, z + 0.2);
  k.stone.slab(TRIM, -6.95, 6.95, 8.93, 9.1, -4.05, 0); k.stone.slab(TRIM, -7.15, 7.15, 9.1, 9.38, -4.25, 0); k.stone.slab(0xb9ab92, -6.4, 6.4, 9.38, 9.85, -3.5, 0);
  for (const x of cols) { k.stone.slab(TRIM, x - 0.42, x + 0.42, 9.38, 10.05, -3.62, -2.9, true); k.stone.blob(0xb3a58c, x, 10.2, -3.26, 0.44, 0.4, 0.3, 7, 4); }
  for (const [x, y, z, t] of [[-2.9, 9.85, -3.2, 40], [2.4, 9.85, -3.3, 300], [3.3, 9.85, -3.1, 20], [0.25, 24.55, -0.5, 70]]) { k.at(x, z - 23.9, t); gull(k, y + 0.16); } k.at(0, -23.9);
  for (const x of doors) {
    k.stone.tube(0x231e20, [x, 7.5, -1.7], [x, 7.05, -1.7], 0.02, 0.02, 3); k.lamp(k.stone, 0xe9dcc0, 0xffc987, 2.4, (i, c) => i.turned(c, x, -1.7, [[0.05, 6.62], [0.13, 6.72], [0.13, 6.98]], 6));
    k.stone.turned(0x231e20, x, -1.7, [[0.18, 6.98], [0.02, 7.12]], 6);
  }
}

function school() {
  const k = new Work(); k.seat([0, -31, 0], [-24, -32, 0], [24, -32, 0]);
  const wing: P2[] = [[-3.15, 3.9], [3.15, 3.9]], three: P2[] = [[-4.45, 3.5], [0, 3.5], [4.45, 3.5]], two: P2[] = [[-2.55, 3], [2.55, 3]], bays: Record<number, P2[]> = { 0: wing, 1: [[0, 3.2]], 2: three, 6: three, 7: [[0, 3.2]], 8: wing, 9: two, 13: two, 15: [[0, 2]], 16: [[-19.2, 3], [-15.6, 2], [15.6, 2], [19.2, 3]], 17: [[0, 2]], 19: two, 23: two };
  HIGH.forEach((a, i) => {
    const b = HIGH[(i + 1) % HIGH.length], len = k.from(a, b), back = i > 13 && i < 19;
    if (i !== 4 && i !== 11 && i !== 21) storeys(k, len, bays[i] ?? [], back, -7, back);
    if (back) return;
    // The blocks that carry the cornice, and shields above the piers.
    for (let n = max(1, round(len / 1.1)), j = 0; j < n; j++) {
      const x = ((j + 0.5) / n - 0.5) * len; k.stone.slab(TRIM, x - 0.18, x + 0.18, 17.82, 18.22, -0.88, -0.2, false, true, undefined, false);
    }
    if (bays[i] === wing) for (const x of [-5.9, 0, 5.9]) shield(k, x, 17.35); if (bays[i] === two) for (const x of [-4.8, 4.8]) shield(k, x, 17.35);
    if (bays[i] === three) for (const x of [-2.2, 2.2]) shield(k, x, 17.35, -0.2, 0.85);
  });
  // The middle of the front.
  k.at(0, -23.9); {
    const narrow = [-6.75, 6.75], wide = [-3.4, 0, 3.4], holes: Hole[] = [...narrow.flatMap((x): Hole[] => [[x - 0.62, x + 0.62, 9.2, 11.9], [x - 0.62, x + 0.62, 13.7, 16.45]]), ...wide.flatMap((x): Hole[] => [[x - 1, x + 1, 9.95, 11.9], [x - 1, x + 1, 13.7, 16.45]])], low = sides.map((s): Hole => [s * 7.6 - 0.6, s * 7.6 + 0.6, 4.3, 6.9]);
    k.stone.wall(BASE, -8.9, 8.9, -7, 3.2, [[-6.6, 6.6, 0, 3.2]], 0); k.brick.wall(CREAM, -8.9, 8.9, 7.6, 17, holes, 0.36); for (const s of sides) k.brick.wall(CREAM, s > 0 ? 6.6 : -8.9, s > 0 ? 8.9 : -6.6, 3.2, 7.6, low.filter((h) => h[0] * s > 0), 0.36);
    for (const s of sides) k.stone.slab(TRIM, s * 7.75 - 1.2, s * 7.75 + 1.2, 3.2, 3.6, -0.16, 0);
    for (const y of [3.95, 4.55, 5.15, 5.75, 6.35, 6.95]) for (const s of sides) k.stone.band(SHADE, s > 0 ? 6.7 : -8.9, s > 0 ? 8.9 : -6.7, y, y + 0.07, low.filter((h) => h[0] * s > 0), -0.012);
    for (const h of [...holes, ...low]) {
      const [a, b, y, top] = h, m = (a + b) / 2, w = b - a > 1.5; sash(k, DARK, h, 0.36, w ? [[0.5, 0.06], [0.25, 0.04], [0.75, 0.04]] : [[0.5, 0.05]], [[0.5, 0.1], [0.75, 0.04]]);
      k.stone.slab(TRIM, a - 0.1, b + 0.1, y - 0.2, y, -0.12, 0); k.stone.rib(TRIM, m - 0.18, m + 0.18, top - 0.06, top + 0.62, -0.16, 0);
      for (const s of sides) k.stone.rib(TRIM, m + s * 0.34 - 0.16, m + s * 0.34 + 0.16, top, top + 0.46, -0.08, 0);
    }
    for (const x of [-5.05, -1.7, 1.7, 5.05]) { k.brick.slab(CREAM, x - 0.42, x + 0.42, 8.3, 16.55, -0.16, 0, false, false); k.stone.slab(TRIM, x - 0.52, x + 0.52, 16.5, 16.95, -0.3, 0); shield(k, x, 17.4, -0.32, 0.9); } for (const x of [-8.3, 8.3]) shield(k, x, 17.4);
    portico(k); k.at(0, -23.9);
    // The attic: a gable between two piers, each with a shield and a ball.
    k.brick.wall(CREAM, -8.7, 8.7, 19.1, 21.75, [], 0); k.stone.slab(TRIM, -4.6, 4.6, 19.12, 19.6, -0.1, 0); gable(k, 4.75, 21.7, 1.85, 13, 6, 0.6);
    k.stone.slab(TRIM, -0.45, 0.45, 23.7, 24.55, -0.95, 0.2, true);
    for (const s of sides) {
      const x = s * 6.6; k.brick.slab(CREAM, x - 2.1, x + 2.1, 19.1, 21.6, -0.4, 2.6, true, false); k.stone.slab(TRIM, x - 2.18, x + 2.18, 19.1, 19.5, -0.5, 2.6, false, false); k.stone.slab(TRIM, x - 2.2, x + 2.2, 21.6, 21.8, -0.55, 2.7, true); k.stone.slab(TRIM, x - 2.38, x + 2.38, 21.8, 22.08, -0.8, 2.9, true);
      shield(k, x, 20.65, -0.46, 1.3); k.stone.slab(TRIM, x - 1, x + 1, 22.08, 22.3, 0, 1.9, true); k.stone.turned(TRIM, x, 0.95, [[0.78, 22.3], [0.78, 22.42], [0.52, 22.5], [0.74, 22.68], [0.87, 22.98], [0.8, 23.3], [0.52, 23.6], [0.2, 23.7], [0, 23.72]], 16);
      for (const q of sides) { k.stone.turned(TRIM, x + q * 1.62, 0.1, [[0.3, 22.08], [0.3, 22.2], [0.16, 22.26]], 8, false); k.stone.blob(TRIM, x + q * 1.62, 22.52, 0.1, 0.3, 0.34, 0.3, 8); }
    }
  }
  // Both sides have a gable too, over three tall arches.
  for (const i of [11, 21]) {
    const len = k.from(HIGH[i], HIGH[i + 1]), xs = [-4.9, 0, 4.9], low = xs.map((x): Hole => [x - 1.7, x + 1.7, 0.75, 2.85]), mid = xs.map((x): Hole => [x - 1.7, x + 1.7, 4, 6.9]), arch = xs.map((x): Hole => [x - 1.75, x + 1.75, 8.5, 11.9, 1.75]), top = xs.map((x): Hole => [x - 1.6, x + 1.6, 13.6, 16.4]);
    k.stone.wall(BASE, -len / 2, len / 2, -7, 3.2, low, 0.4, SHADE); k.brick.wall(CREAM, -len / 2, len / 2, 3.2, 17, [...mid, ...arch, ...top], 0.36);
    for (const y of [3.95, 4.55, 5.15, 5.75, 6.35, 6.95]) k.stone.band(SHADE, -len / 2, len / 2, y, y + 0.07, mid, -0.012);
    for (const h of [...low, ...mid, ...top]) sash(k, DARK, h, 0.36, [[0.24, 0.14], [0.76, 0.14], [0.5, 0.045]], h[2] < 3 ? [] : [[0.5, 0.1]]);
    arch.forEach((h, n) => { const x = xs[n], y = 10.15; sash(k, DARK, h, 0.36, [[0.5, 0.12, 0.7], [0.3, 0.1, 0, 0.485], [0.7, 0.1, 0, 0.485], [0.5, 0.05, 0, 0.7]], [[0.485, 0.1, 0, 0.3], [0.485, 0.1, 0.7, 1], [0.2, 0.04, 0.3, 0.7]]); for (let j = 0; j < 12; j++) { const a = (j / 12) * pi, b = ((j + 1) / 12) * pi, q = (e: number, r: number): P3 => [x + cos(e) * r, y + sin(e) * r, -0.05]; k.stone.face(TRIM, q(b, 1.75), q(b, 2.15), q(a, 2.15), q(a, 1.75)); if (j < 6) k.stone.face(DARK, ...[q((j + 1) * pi / 6, 0.64), q((j + 1) * pi / 6, 0.76), q(j * pi / 6, 0.76), q(j * pi / 6, 0.64)].map(([u, v]): P3 => [u, v, 0.29])); }
      // Two slanted spokes from the little arch to the edge.
      for (const s of sides) { const c = s * sqrt(0.5), e = 0.035, d = sqrt(0.5) * e; k.stone.face(DARK, ...([[0.7, -1], [0.7, 1], [1.74, 1], [1.74, -1]] as P2[]).map(([r, o]): P3 => [x + c * r + s * o * d, y + sqrt(0.5) * r - o * d, 0.3])); } k.stone.slab(TRIM, x - 0.2, x + 0.2, 11.8, 12.6, -0.18, 0); });
    for (const x of xs) { k.stone.slab(TRIM, x - 1.75, x + 1.75, 13.4, 13.6, -0.12, 0); k.stone.slab(TRIM, x - 0.2, x + 0.2, 16.35, 17, -0.16, 0); }
    for (const x of [-7.6, -2.45, 2.45, 7.6]) { k.brick.slab(CREAM, x - 0.5, x + 0.5, 8.3, 16.55, -0.18, 0, false, false); k.stone.slab(TRIM, x - 0.6, x + 0.6, 16.5, 16.95, -0.32, 0); }
    gable(k, 8.2, 19.1, 3.9, 14, 9);
  }
  k.at(); k.stone.moulding(TRIM, HIGH, [[0, 3.15], [0.16, 3.22], [0.16, 3.56], [0, 3.68]], [4]);
  k.stone.moulding(TRIM, HIGH, [[0, 7.5], [0.16, 7.58], [0.16, 7.84], [0.42, 8], [0.42, 8.16], [0, 8.3]]);
  k.stone.moulding(TRIM, HIGH, [[0, 16.92], [0.14, 17], [0.14, 17.22], [0.05, 17.26], [0.05, 17.78], [0.2, 17.82], [0.2, 18.2], [0.98, 18.22], [0.98, 18.46], [1.24, 18.9], [1.24, 19.02], [-0.1, 19.14], [-0.1, 20.2], [0.06, 20.24], [0.06, 20.42], [-0.5, 20.42], [-0.5, 19.1]]);
  k.stone.cap(ROOF, HIGH, 19.12);
  // The wings of 1929 behind it, the assembly hall between them, and the long gymnasium down the street.
  for (const [ring, edges] of [[WEST, { 0: 0, 1: 5, 2: 4, 3: 10 }], [EAST, { 0: 0, 1: 3, 2: 3, 3: 2 }]] as [P2[], Record<number, number>][]) {
    for (const [i, n] of Object.entries(edges)) {
      const a = ring[+i], b = ring[(+i + 1) % 4], len = k.from(a, b); storeys(k, len, Array.from({ length: n }, (_, j): P2 => [((j + 0.5) / n - 0.5) * len, 3.1]), true, ring === EAST ? -9 : -7, +i === (ring === EAST ? 3 : 1));
    }
    k.at(); k.stone.moulding(TRIM, ring, [[0, 7.5], [0.2, 7.6], [0.2, 7.95], [0, 8.1]]);
    k.stone.moulding(TRIM, ring, [[0, 16.95], [0.14, 17.05], [0.14, 17.4], [0.6, 17.6], [0.6, 17.9], [0, 18], [0, 18.8], [0.08, 18.84], [0.08, 19], [-0.4, 19], [-0.4, 18]]);
    k.stone.cap(ROOF, ring, 18.02);
  }
  for (const [ring, foot, top, c] of [[HALL, -6, 13.4, CREAM], [GYM, -9, 5.4, 0xb9b0a0]] as [P2[], number, number, number][]) {
    ring.forEach((a, i) => { const len = k.from(a, ring[(i + 1) % ring.length]), n = round(len / (ring === GYM ? 7 : 5)); (ring === GYM ? k.stone : k.brick).flat(c, -len / 2, len / 2, foot, top); if (len > 7 && (ring === GYM || i)) for (let j = 0; j < n; j++) { const x = ((j + 0.5) / n - 0.5) * len, h: Hole = [x - 1.5, x + 1.5, top - 3.4, top - 1.2]; k.glass.fill(0x66767e, h, -0.02); for (const u of [-1.5, -0.5, 0.5, 1.5]) k.stone.flat(DARK, x + u - 0.05, x + u + 0.05, h[2], h[3], -0.04); k.stone.slab(TRIM, x - 1.65, x + 1.65, h[2] - 0.2, h[2], -0.1, 0); } });
    k.at(); k.stone.moulding(TRIM, ring, [[0, top - 0.6], [0.2, top - 0.5], [0.2, top - 0.1], [-0.3, top]]); k.stone.cap(ROOF, ring, top - 0.02);
  }
  // Glass houses and stairs of the flats on the roof, and a chimney.
  for (const [x, z, w, d, h] of [[-15.6, -10, 5.5, 5, 2.2], [15.6, -10, 5.5, 5, 2.2], [-29, 2, 4, 4, 2.4], [29, 2, 4, 4, 2.4], [-26, 30, 5, 8, 2.2]]) { k.stone.slab(0x8d8880, x - w / 2, x + w / 2, 18, 19.1 + h, z - d / 2, z + d / 2, true, false); k.glass.flat(0x66767e, x - w / 2 + 0.4, x + w / 2 - 0.4, 20, 19.1 + h - 0.4, z - d / 2 - 0.02); } k.stone.slab(0x9a7a66, 17, 19, 17, 25, -3.4, -1.6, true, false);
  k.stone.slab(TRIM, 16.8, 19.2, 25, 25.3, -3.6, -1.4, true);
  // The flag pole stands on the lawn.
  k.at(0, -34.6); k.stone.turned(0xdadad6, 11, 5.1, [[0.11, -0.3], [0.06, 12.2], [0.14, 12.24], [0.14, 12.44], [0, 12.5]], 7);
  // The forecourt lies level across a sloping street: two steps up from the pavement between low walls with the address.
  const P = 0.37; k.seat([-6.75, -37.6, 0], [0, -37.6, 0], [6.75, -37.6, 0]); k.at(0, -34.6); k.stone.slab(0xa9a59b, -6.4, 6.4, -1.2, P, -2.2, 7, false, false);
  for (let i = 0; i < 2; i++) k.stone.slab(0xb0aca2, -5.6, 5.6, -1.2, P - 0.12 * (i + 1), -2.55 - i * 0.36, -2, false, false);
  for (const x of [-4.27, -2.13, 0, 2.13, 4.27]) k.stone.level(0x8a867d, x - 0.012, x + 0.012, -2.2, 5.6, P + 0.004); for (const z of [-0.4, 1.6, 3.6]) k.stone.level(0x8a867d, -6.4, 6.4, z - 0.012, z + 0.012, P + 0.004);
  // Urns with flowers and a small tree in each, one before every pier.
  for (const x of [-5.7, -1.9, 1.9, 5.7]) {
    k.stone.turned(0x7d7568, x, 5.2, [[0.3, P], [0.22, P + 0.1], [0.46, P + 0.46], [0.55, P + 0.84], [0.47, P + 0.88], [0, P + 0.86]], 12);
    for (const [i, [u, y, w]] of ([[0.02, 2.2, 0], [-0.26, 1.95, 0.14], [0.24, 2, -0.12]] as P3[]).entries()) { k.stone.tube(0x4d3b2c, [x + u * 0.2, P + 0.85, 5.2], [x + u, P + y, 5.2 + w], 0.022, 0.012, 3); k.stone.spray([0x5a7336, 0x6b8440, 0x4c6530][i], x + u, P + y - 0.12, 5.2 + w, 0.42, 0.48, x + i, 72, 0.052); }
    k.stone.bush(0x57803a, x, P + 0.92, 5.2, 0.56, 0.2, x + 7, 7); for (const [i, c] of [0xd4447e, 0xe06c9a, 0xc23268].entries()) k.stone.spray(c, x, P + 0.95, 5.2, 0.6, 0.26, x + i, 26, 0.05);
  }
  for (const s of sides) {
    const x = s * 6.75; k.stone.slab(TRIM, x - 1.15, x + 1.15, -1.2, P + 0.36, -3, -1.3, true, false); k.stone.slab(TRIM, x - 0.75, x + 0.75, P + 0.36, P + 0.58, -2.65, -1.65, true); k.stone.turned(0x9a9080, x, -2.15, [[0.32, P + 0.58], [0.3, P + 0.66], [0.2, P + 0.74], [0.26, P + 0.82]], 18);
    k.stone.blob(0x9a9080, x, P + 1.18, -2.15, 0.42, 0.42, 0.42, 16, 8); k.stone.text(0x4a413c, s > 0 ? '201' : 'GALER', 0.32, x, P - 0.04, -3.02, 0.17);
    // A clipped hedge beside the plaza.
    k.stone.leafy(0x4d6e34, 9, 5, (u, v) => { const [o, y] = trace([[0.42, -0.5], [0.46, 0.25], [0.38, 0.6], [0, 0.68], [-0.38, 0.6], [-0.44, 0]], v); return [x + s * 0.2 - o, P + y, mix(-1, 5.9, u)]; }, s + 4, 70, 0.05, 0.09);
  }
  // On each side a bed with flowers, a lamp with a bell, and evergreens before the wall: every one on its own ground.
  for (const s of sides) {
    k.seat([s * 11.4, -34, 0]); k.at(s * 11.4, -34); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = sqrt((i + 0.5) / 9), u = 0.38 + 0.14 * luck(i, s); k.stone.bush([0x45602d, 0x5b4a3e, 0x54703a][i % 3], cos(a) * q * 2.7, u * 0.5, sin(a) * q * 1.15, u * 1.4, u, i + s, 5); }
    for (let i = 0; i < 6; i++) k.stone.spray([0xc65a9a, 0xb23c7c, 0xd98bb8][i % 3], (i - 2.5) * 0.95, 0.42, -0.75 + 0.3 * luck(i, s), 0.62, 0.32, i + s, 26, 0.055);
    k.seat([s * 9, -26.6, 0]); k.at(s * 9, -26.6); for (let i = 0; i < 5; i++) k.stone.bush([0x3f5a2c, 0x557036][i % 2], s * [-0.7, 0.5, -0.25, 0.2, -0.1][i], [0.7, 0.55, 1.5, 1.75, 2.45][i], 0.2 - 0.3 * (i % 2), [1, 0.9, 0.85, 0.72, 0.58][i], [0.9, 0.8, 0.9, 0.8, 0.8][i], i * 3 + s);
    k.seat([s * 8.7, -34.6, 0]); k.at(s * 8.7, -34.6); const iron = 0x24282a; k.stone.turned(iron, 0, 0, [[0.2, -0.3], [0.2, 0.3], [0.09, 0.45], [0.06, 3.5]], 7, false); let was: P3 = [0, 3.5, 0];
    for (let i = 1; i <= 8; i++) { const a = pi - (i / 8) * pi, now: P3 = [-s * (0.55 + 0.55 * cos(a)), 3.5 + 0.62 * sin(a), 0]; k.stone.tube(iron, was, now, 0.045, 0.045, 5); was = now; }
    k.stone.turned(iron, -s * 1.1, 0, [[0.27, 3.12], [0.16, 3.36], [0.06, 3.52]], 9); k.lamp(k.stone, 0xe9e4d6, 0xffdfae, 2.6, (i, c) => i.blob(c, -s * 1.1, 3.02, 0, 0.2, 0.22, 0.2, 8));
  }
  const o = k.done(3), cloth = new THREE.Group(), f = new Work(), at = (u: number, v: number, q = 0): P3 => [-u * 2.6, v * 1.4 - u * u * 0.2, 0.24 * sin(u * 5.4 + v * 0.7) * sqrt(u) + q];
  // The flag.
  for (let i = 0; i < 6; i++) { const u = i / 6, w = (i + 1) / 6; for (let j = 0; j < 7; j++) f.stone.face(j % 2 ? 0xe9e5da : 0xa82630, at(u, j / 7), at(u, (j + 1) / 7), at(w, (j + 1) / 7), at(w, j / 7)); if (i < 3) for (const q of [-0.015, 0.015]) f.stone.face(0x24315c, at(u * 0.84, 3 / 7, q), at(u * 0.84, 1, q), at(w * 0.84, 1, q), at(w * 0.84, 3 / 7, q)); }
  cloth.add(f.done().children[0]); cloth.name = 'flag'; cloth.position.set(10.92, 10.7, -29.5); o.add(cloth); return o;
}

// ---- The Willcox Walls, 1916: rough concrete with diamonds of brick, a parapet with slots, globes on green posts, a stair through an arch. ----

const ROUGH = 0x9c978c, WORN = 0x858076, RED = [0x7f3d30, 0x70342a, 0x8b4839], MOSS = [0x88846f, 0x918c80, 0x7f7c66, 0x96917f], GREEN = 0x243b33, ZERO = 98.7;
/** South to north: where the parapet stands, and how high the walk behind it is. The hill of the game falls less steeply than the real one, so the walk lies higher above the upper street than it should. */
const TOP: P2[] = [[-24, 100.15], [-9, 100.25], [2, 100.15], [15, 100.1], [36, 99.95], [37.8, 98.65], [41, 97.35]], RAILS: P2[] = [[-24, 100.1], [-19, 101.1], [-17, 101.3], [-11, 101.45], [-8, 101.25], [-5, 100.95], [15, 100.8], [18, 100.45], [24, 100.4]];
const top = (z: number) => along(TOP, z) - ZERO;
const NORTH: P3[] = [[-17.7, -24, 100.15], [-18.5, -32, 99.75], [-19.4, -46, 100.75], [-19.6, -56, 101.25], [-19.75, -80, 103.15], [-19.8, -104, 104.75], [-20.1, -128, 106.15], [-20.3, -152, 107.35], [-20.4, -166, 108.3]];
const SOUTH: P3[] = [[26.2, 82, 99.2], [19.8, 71, 98.45], [13.4, 61, 97.35], [7.7, 51, 97], [2.1, 41, 97.35], [-3, 37.8, 98.65], [-8.4, 36, 99.95]];
/** The foot of the wall in the north. The map lays a footbridge along its top, and that has to stay inside. */
const FACE: P2[] = [[-11.5, 16.3], [-12.2, 13.3], [-12.65, 9.2], [-14.15, 2.2], [-15.4, -2.6], [-17.5, -8.6]], /** How high the bank is just behind the upper street: over the railing of that bridge. */ BANK: P2[] = [[-24, 99.8], [-20, 100], [-18, 101.4], [-9, 101.5], [-7, 100.7], [-5, 100.2], [2, 99.6], [8, 100.1], [10, 100.3], [16, 100], [19, 99.6], [21, 98.9], [24, 98.4]], BACK: P2[] = [[-24, -12.4], [-19, -12.1], [-14, -11.3], [-8, -10.3], [-2, -9.2], [4, -7.8], [10, -6.1], [13, -5.2], [16, -4.4], [19, -3.5], [24, -3.4]];

/** A piece of parapet: a coping on short posts with bricks hung over them. It follows a slope, and reaches down as far as low, or to a level foot. */
function parapet(k: Work, a: P3, b: P3, low: number, foot?: number, far = false) {
  const len = k.from([a[0], a[1]], [b[0], b[1]]), e = len / 2, rise = (x: number) => mix(a[2], b[2], x / len + 0.5) - ZERO, n = max(1, round(len / 1.65)), w = len / n, i = k.stone;
  i.slab(ROUGH, -e, e, 0.94, 1.16, -0.21, 0.21, true, true, rise); if (foot === undefined) i.slab(ROUGH, -e, e, -low, 0.7, -0.14, 0.14, true, false, rise);
  else for (const s of sides) { const p: P3[] = [[-e, foot, s * 0.14], [-e, rise(-e) + 0.7, s * 0.14], [e, rise(e) + 0.7, s * 0.14], [e, foot, s * 0.14]]; i.face(ROUGH, ...(s < 0 ? p : p.reverse())); }
  for (let j = 0; j <= n; j++) {
    const x = -e + j * w, u = max(-e, x - 0.23), v = min(e, x + 0.23), y = rise(x); i.slab(ROUGH, u, v, 0.7, 0.94, -0.14, 0.14, true, false, rise, false); if (j === n) continue;
    for (const s of sides) {
      const q = (z0: number, z1: number, x0: number, x1: number, y0: number, y1: number, c: number, whole = true) => {
        const [n, f] = s < 0 ? [z0, z1] : [-z0, -z1], P = (x: number, y_: number, z: number): P3 => [x, y + y_, z], g = (...p: P3[]) => i.face(c, ...(s < 0 ? p : p.reverse()));
        g(P(x0, y0, n), P(x0, y1, n), P(x1, y1, n), P(x1, y0, n)); if (!whole) return; g(P(x0, y0, n), P(x0, y0, f), P(x0, y1, f), P(x0, y1, n)); g(P(x1, y0, n), P(x1, y1, n), P(x1, y1, f), P(x1, y0, f));
      };
      q(far ? -0.145 : -0.185, -0.13, x - 0.15, x + 0.15, 0.55, 0.9, RED[j % 3], !far); q(far ? -0.145 : -0.17, -0.13, x - 0.085, x + 0.085, 0.34, 0.54, RED[(j + 1) % 3], false);
    }
  }
}
/** A post with a globe, on a pier that stands out of the parapet. */
function globe(k: Work, x: number, z: number, y: number, low: number, turn = 0, near = true) {
  k.at(x, z, turn); const i = k.stone, h = y - ZERO; i.slab(ROUGH, -0.28, 0.28, h - low, h + 1.24, -0.28, 0.28, true, false); i.slab(WORN, -0.33, 0.33, h + 1.24, h + 1.33, -0.33, 0.33, true);
  const b = h + 1.33; i.slab(GREEN, -0.25, 0.25, b, b + 0.1, -0.25, 0.25, true, false); if (near) i.slab(GREEN, -0.19, 0.19, b + 0.1, b + 0.2, -0.19, 0.19, true, false);
  i.turned(GREEN, 0, 0, near ? [[0.17, b + 0.2], [0.13, b + 0.32], [0.085, b + 1.02], [0.125, b + 1.07], [0.095, b + 1.15], [0.13, b + 1.24]] : [[0.15, b + 0.1], [0.085, b + 1.02], [0.13, b + 1.24]], near ? 6 : 5);
  k.lamp(i, 0xf6f1e4, 0xffe6bd, 2.6, (i, c) => i.blob(c, 0, b + 1.4, 0, 0.2, 0.2, 0.2, near ? 8 : 5, near ? 5 : 3));
}
/** Diamonds of brick on a wall: eight bricks each, laid in pairs that turn with each other. They hang from a line, or below a steep one on a level grid, and stop above another line. */
function diamonds(i: Ink, x0: number, x1: number, high: (x: number) => number, low: (x: number) => number, z = -0.022, fine = true) {
  const r = 0.27, step = 0.365, m = Math.floor((x1 - x0) / step), from = (x0 + x1 - m * step) / 2, w = fine ? 0.45 : 0.95, g = r / 4 - 0.007, steep = abs(high(x0) - high(x1)) > 1;
  for (let c = 0; c <= m; c++) for (let x = from + c * step, up = Math.floor((high(x) - r) / step), y = steep ? (up - ((up + c) & 1)) * step : high(x) - r - (c % 2) * step; y > low(x) + r; y -= step * 2) {
    for (const [u, v, t] of [[0, 1, 0], [1, 0, 1], [0, -1, 0], [-1, 0, 1]]) for (const s of fine ? sides : [0]) {
      const a = 0.94 * g, b = (s * 0.5 - w) * g, d = (s * 0.5 + w) * g, p = (o: number, q: number): P3 => { const [e, f] = t ? [o, q] : [q, o]; return [x + (u * r) / 2 + e - f, y + (v * r) / 2 + e + f, z]; };
      i.face(RED[Math.floor(luck(x + u + s, y + v) * 3)], ...(t ? [p(-a, b), p(-a, d), p(a, d), p(a, b)] : [p(-a, b), p(a, b), p(a, d), p(-a, d)]));
    }
  }
}
/** The big faces: a ledge, piers with bars of brick, and between them the lattice of diamonds. down, seen: how far they reach, and how much of them stands free at both ends. */
function lattice(k: Work, a: P2, b: P2, down: number, seen: P2, ledge = true, fine = true, hidden = (_: number) => -99) {
  const len = k.from(a, b), e = len / 2, rise = (x: number) => top(mix(a[1], b[1], x / len + 0.5)), i = k.stone, n = max(1, round(len / 7)), w = len / n;
  i.slab(ROUGH, -e, e, -down, -0.42, 0, 0.3, false, false, rise);
  if (ledge) {
    i.slab(ROUGH, -e, e, -0.5, -0.32, -0.2, 0, false, true, rise, false);
    for (let j = 0, m = max(1, round(len / 1.1)); j < m; j++) {
      const u = -e + (j / m) * len, v = u + len / m;
      i.face(MOSS[Math.floor(luck(j, a[1]) * 4)], [u, rise(u) - 0.32, -0.2], [u, rise(u) - 0.1, 0.02], [v, rise(v) - 0.1, 0.02], [v, rise(v) - 0.32, -0.2]);
    }
  }
  const free = (x: number) => mix(seen[0], seen[1], x / len + 0.5);
  for (let j = 0; j <= n; j++) {
    const x = max(-e + 0.32, min(e - 0.32, -e + j * w)), y = rise(x); i.slab(ROUGH, x - 0.32, x + 0.32, y - down, y - 0.42, -0.07, 0, false, false);
    for (let v = 1; v < free(x); v += 0.45) i.rib(RED[round(v * 4) % 3], x - 0.2, x + 0.2, y - v - 0.05, y - v + 0.05, -0.1, -0.07);
  }
  for (let j = 0; j < n; j++) diamonds(i, -e + j * w + 0.68, -e + (j + 1) * w - 0.68, (x) => rise(x) - 0.68, (x) => max(rise(x) - free(x), hidden(x)), -0.022, fine);
}
/** A curved bracket under something that hangs over: x, its upper edge y, how far down and how far out. */
function bracket(i: Ink, x: number, y: number, drop: number, out: number, half = 0.17, n = 6) {
  const q = (j: number, s: number): P3 => { const a = (j / n) * (pi / 2); return [x + s * half, y - drop * (1 - sin(a)), -out * (1 - cos(a)) - 0.02]; };
  for (const s of sides) { const f: P3[] = [[x + s * half, y, 0], ...Array.from({ length: n + 1 }, (_, j) => q(j, s))]; i.face(ROUGH, ...(s > 0 ? f : f.reverse())); }
  for (let j = 0; j < n; j++) i.face(WORN, q(j, -1), q(j + 1, -1), q(j + 1, 1), q(j, 1));
}
function walls() {
  const k = new Work(), i = k.stone; k.seat([-15, -14, 98 - ZERO], [-19, 4, 96.65 - ZERO], [-9, 26, 96 - ZERO], [6, 41, 98 - ZERO], [0, -2, 99.1 - ZERO]);
  // The long parapet between the upper and the lower street, and the one that follows 8th Place down to Highland Drive.
  for (const [line, low, gap] of [[NORTH, 1.3, 13], [SOUTH, 3.2, 12.5]] as [P3[], number, number][]) for (let n = 1; n < line.length; n++) {
    const a = line[n - 1], b = line[n]; parapet(k, a, b, low, undefined, line === NORTH && n > 4); const len = hypot(b[0] - a[0], b[1] - a[1]), m = max(1, round(len / gap));
    for (let j = 0; j < m; j++) {
      const t = (j + (line === NORTH ? 1 : 0)) / m; if (line === SOUTH && n === line.length - 1) break;
      globe(k, mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t), low + 0.4, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / pi, false);
    }
  }
  // The stair: its place, its steps, and how high its walk, its landing and its foot lie.
  const X = -10.2, M = 24.3, go = 0.28, head = 18.8, h = top(18), foot = 96.17 - ZERO, riser = (h - foot) / 24, mid = h - 15 * riser, low = foot - 1.1, D = top(M);
  // The high wall. In the north the walk hangs over it on brackets.
  lattice(k, [-16.55, -9], [-16.7, -24], 3.4, [2.7, 1.9], false, false); const over = k.from([-16.55, -9], [-16.7, -24]) / 2; i.slab(ROUGH, -over, over, top(-15) - 0.34, top(-15) + 0.02, -1.1, 0.4);
  for (let n = 0; n < 6; n++) bracket(i, -over + 0.35 + (n / 5) * (2 * over - 0.7), top(-15) - 0.34, 1.15, 1.02);
  k.from([-17.6, -8.75], [-16.4, -8.75]); i.slab(ROUGH, -0.6, 0.6, top(-9) - 4, top(-9) - 0.3, 0, 0.3, false, false);
  const deck = (x: number, z: number): P3 => [x, z, along(TOP, z)]; parapet(k, deck(-17.5, -9), deck(-17.65, -24), 0.3);
  for (const z of [-9.4, -16.4, -23.6]) globe(k, -17.6, z, along(TOP, z), 0.5, 270, false);
  for (let n = 1; n < FACE.length; n++) {
    const [a, b] = [FACE[n - 1], FACE[n]]; lattice(k, a, b, 4, [3, 3], true, false); parapet(k, deck(a[0] + 0.3, a[1]), deck(b[0] + 0.3, b[1]), 0.3);
    if (n !== 2) globe(k, a[0] + 0.32, a[1] - (n === 1 ? 0.35 : 0), along(TOP, a[1]), 0.6, 270);
  }
  lattice(k, [-8.4, 16.3], [-11.5, 16.3], 4, [3, 3], true, false); parapet(k, deck(-8.4, 16.6), deck(-11.2, 16.6), 0.3); lattice(k, [-8.4, 36], [-8.4, 16.3], 5.6, [4.75, 3.2], true, true, (x) => along([[17, -99], [17.1, h], [head, h], [23, mid], [25.6, mid], [28.1, foot], [28.2, -99]], 26.15 - x));
  lattice(k, [-3.1, 38.1], [-8.5, 36.3], 5.2, [2.5, 4.5], true, false); lattice(k, [1.9, 41.3], [-3.1, 38.1], 3.6, [0.8, 2.4], true, false);
  // The stair along the wall: fifteen steps down from the walk, an arch under a balcony, and nine more to the lower street. All its heights are counted from the walk.
  for (const [a, b] of [[35.9, M + 1.7], [M - 1.7, head]]) parapet(k, deck(-8.1, a), deck(-8.1, b), 0.3); globe(k, -8.1, 31, along(TOP, 31), 0.6, 270);
  k.at(-9.3, 18.05, 270); i.slab(0x9a958b, -0.75, 0.75, low, h, -1.04, 1, false, false); for (let v = 1; v < 3.6; v += 0.45) i.slab(RED[round(v * 4) % 3], -0.3, 0.3, h - v - 0.05, h - v + 0.05, -1.08, -1.04, false, false);
  parapet(k, [X, head, h + ZERO], [X, 17.3, h + ZERO], 0, low); parapet(k, [X, 17.35, h + ZERO], [-8.4, 17.35, h + ZERO], 0, low); globe(k, X, 17.4, h + ZERO, 0.6, 270); globe(k, X, head, h + ZERO, 0.6, 270);
  for (const [z0, y0, n] of [[head, h, 15], [M + 1.3, mid, 9]]) {
    k.at(-9.24, z0, 180); for (let j = 0; j < n; j++) { const y = y0 - riser * (j + 1), z = -go * (j + 1); i.level(ROUGH, -0.86, 0.86, z, z + go, y); i.flat(WORN, -0.86, 0.86, y, y + riser, z + go); i.flat(0x6f6a61, -0.86, 0.86, y + riser - 0.035, y + riser, z + go - 0.006); }
    const z1 = z0 + go * n, y1 = y0 - riser * n; parapet(k, [X, z1, y1 + ZERO], [X, z0, y0 + ZERO], 0, low);
    // Diamonds on the street side too, below the slope.
    k.at(X - 0.14, (z0 + z1) / 2, 270); const e = (z1 - z0) / 2; diamonds(i, -e + 0.3, e - 0.3, (x) => mix(y1, y0, x / (2 * e) + 0.5) - 0.35, () => foot + 0.15 + (n > 9 ? 0.35 : 0));
  }
  globe(k, X, M + 1.3 + go * 9 + 0.25, foot + ZERO, 1.2, 270); k.at(-9.3, 28.1, 180); i.slab(0xa7a298, -1, 1, foot - 1, foot, -0.75, 0.1, false, false); i.slab(0xa7a298, -1, 1, foot - 1, foot - 0.17, -1.35, -0.7, false, false);
  // The arch: two walls across the stair and one to the street, on a landing.
  const arch = (w: number, rise: number, y: number): Hole => [-w, w, y, D - 0.62, rise];
  k.at(-9.3, M, 270); i.slab(0x9a958b, -1.3, 1.3, low, mid, -0.9, 0.9, false, false);
  for (const [z, t] of [[M - 1.3, 0], [M + 1.3, 180]]) {
    k.at(-9.3, z, t); i.wall(ROUGH, -1.03, 1.03, low, D - 0.3, [arch(0.7, 0.55, mid)], 0.3); k.at(-9.3, z + (t ? -0.3 : 0.3), 180 - t); i.wall(ROUGH, -1.03, 1.03, low, D - 0.3, [arch(0.7, 0.55, mid)], 0);
    k.at(-9.3, z, t); for (const s of sides) i.slab(RED[1], s * 0.86 - 0.08, s * 0.86 + 0.08, D - 1.4, D - 0.7, -0.03, 0);
  }
  k.at(X - 0.15, M, 270); i.wall(ROUGH, -1.3, 1.3, low, D - 0.3, [[-0.92, 0.92, mid + 1.05, D - 0.7, 0.5]], 0.3); for (const s of sides) for (let v = 1.6; v < 3.6; v += 0.45) i.slab(RED[round(v * 4) % 3], s * 1.11 - 0.15, s * 1.11 + 0.15, D - v - 0.05, D - v + 0.05, -0.03, 0, false, false);
  k.at(X + 0.15, M, 90); i.wall(ROUGH, -1.3, 1.3, low, D - 0.3, [[-0.92, 0.92, mid + 1.05, D - 0.7, 0.5]], 0);
  // The balcony hangs over the kerb on two curved brackets.
  k.at(X - 0.15, M, 270); for (const s of sides) bracket(i, s * 1.1, D - 0.32, 1.5, 0.82, 0.18, 8); k.at(-9.6, M, 270); i.slab(ROUGH, -1.75, 1.75, D - 0.32, D, -1.65, 1.4); i.slab(ROUGH, -1.68, 1.68, D - 0.42, D - 0.32, -1.58, 1.4, false, true, undefined, false);
  parapet(k, deck(-8.2, M + 1.62), deck(-11.08, M + 1.62), 0.3); parapet(k, deck(-11.08, M + 1.62), deck(-11.08, M - 1.62), 0.3); parapet(k, deck(-11.08, M - 1.62), deck(-8.2, M - 1.62), 0.3);
  for (const s of sides) globe(k, -11.05, M + s * 1.58, along(TOP, M), 0.5, 270);
  // The walk behind the high wall, and broad steps down to the upper street.
  k.at(-6.4, 20.4, 90); i.slab(0x9a958b, -3.2, 3.2, h - 2.5, h, 0.1, 1.9, false, false); i.slab(WORN, -3.2, 3.2, h - 0.2, h + 0.42, -0.1, 0.12, true); k.at(-7.3, 17.15, 0); i.slab(WORN, -1, 1, h - 0.2, h + 0.42, -0.1, 0.1, true);
  k.at(-6.4, 29.8, 90); const T = top(30); i.slab(0x9a958b, -6.2, 6.2, T - 4, T, -1, 1.8, false, false);
  for (let j = 0; j < 14; j++) i.slab(ROUGH, -4.6, 4.6, T - 4, T - 0.19 * (j + 1), -1 - 0.29 * (j + 1), -0.9, false, false);
  for (const s of sides) {
    i.slab(ROUGH, s * 5.4 - 0.8, s * 5.4 + 0.8, T - 4, T + 0.3, -2.7, -0.8, true, false); i.slab(ROUGH, s * 5.4 - 0.8, s * 5.4 + 0.8, T - 4, T - 1.1, -5.1, -2.7, false, false);
    for (let j = 0; j < 7; j++) k.stone.bush([0x6d9448, 0x5a8040, 0x8a9c50][j % 3], s * 5.4 + (luck(j, s) - 0.5) * 0.6, (j > 2 ? T - 1.1 : T + 0.3) + 0.12, -1.25 - j * 0.6, 0.5, 0.36 + 0.2 * luck(s, j), j + s, 5);
    i.slab(0x6c5238, s * 2.4 - 0.9, s * 2.4 + 0.9, T + 0.42, T + 0.5, 0.75, 1.2, true); for (const q of sides) i.slab(WORN, s * 2.4 + q * 0.7 - 0.08, s * 2.4 + q * 0.7 + 0.08, T, T + 0.42, 0.8, 1.15, true, false);
  }
  // The bank between the walls: a low kerb on the upper street, ivy and heather above it.
  const edge = (v: number) => along(BACK, v), west = (v: number) => (v > 17 ? -6.3 : v > 16.2 ? -8 : v < -9 ? -17.2 : along([...FACE].reverse().map(([x, w]): P2 => [w, x + 0.5]), v)), curb = (v: number) => along([[-24, 99.75], [-14, 99.1], [-2, 98.55], [10, 98.05], [24, 97.6]], v) - ZERO;
  for (let r = 1; r < BACK.length; r++) { const [b, y] = BACK[r - 1], [a, x] = BACK[r], len = k.from([y, b], [x, a]), rise = (u: number) => curb(mix(b, a, u / len + 0.5)); i.slab(ROUGH, -len / 2, len / 2, -1.6, 0, 0, 0.35, true, false, rise); i.slab(WORN, -len / 2, len / 2, 0, 0.12, -0.05, 0.4, true, true, rise); } k.at(-15, -24, 0);
  i.slab(ROUGH, -2.6, 2.6, -1.2, top(-24), 0, 0.3, true, false); k.at(-5.7, 23.6, 180); i.slab(ROUGH, -2.4, 2.3, -3.4, top(23) + 0.1, 0, 0.35, true, false);
  k.at();
  const lawn = (u: number, w: number): P3 => {
    const v = mix(-23.8, 23.4, u), a = west(v), b = edge(v) - 0.3, high = min(along(RAILS, v) - ZERO, top(v) + (w < 0.1 ? 0.7 : 9)), near = along(BANK, v) - ZERO, [t, y] = trace([[0, high], [0.17, high], [0.4, high + 0.15], [0.72, max(high, near)], [0.93, near], [1, curb(v) + 0.08]], w); return [mix(a, b, t), y, v];
  };
  k.stone.leafy(0x5a7638, 30, 4, (u, w) => lawn(u, w * 0.8), 2, 120, 0.12, 0.11); k.stone.leafy(0x587a3a, 44, 2, (u, w) => lawn(u, 0.8 + 0.2 * w), 6, 520, 0.12, 0.11, false, 0.75);
  for (let j = 0; j < 13; j++) {
    const s = 0.5 + 0.5 * luck(j, 9), [x, y, v] = lawn(luck(j), 0.12 + 0.76 * luck(j, 5)); k.stone.bush([0x587f3c, 0x7a9a44, 0x93a55a, 0x8a5a5e, 0x628c44][j % 5], x, y + s * 0.2, v, s, s * 0.8, j);
  }
  return k.done();
}
const ribbon = (line: P2[], half: number): P2[][] => line.slice(1).map((b, n) => { const a = line[n], l = hypot(b[0] - a[0], b[1] - a[1]), u = ((b[1] - a[1]) / l) * half, v = ((a[0] - b[0]) / l) * half; return [[a[0] - u, a[1] - v], [b[0] - u, b[1] - v], [b[0] + u, b[1] + v], [a[0] + u, a[1] + v]]; });

// ---- The top of the Counterbalance: Galer Crest Apartments, the 5 Spot and the pizza house on the corner of Galer Street. ----

const MID: P2 = [18, 4], CREST = rect(24.2, 39.6, 36.7, 19.1), SPOT: P2[] = [[-2.4, -45.7], [17.7, -46.2], [19.1, -33.1], [1.55, -32.8], [-2.3, -40.6]], PIZZA: P2[] = [[1.55, -32.8], [19.1, -33.1], [19.1, -25], [6.6, -25.4]];

/** An iron post with a lantern, as they stand along the bend. */
function lantern(k: Work, x: number, z: number) {
  k.seat([x, z, 0]); k.at(x, z); const c = 0x1b1e20; k.stone.turned(c, 0, 0, [[0.2, -0.3], [0.2, 0.12], [0.08, 0.5], [0.055, 3.5], [0.1, 3.58], [0.19, 3.74]], 6);
  k.lamp(k.stone, 0xf0e6cc, 0xffd79a, 2.4, (i, c) => i.turned(c, 0, 0, [[0.15, 3.74], [0.21, 4.12]], 6)); k.stone.turned(c, 0, 0, [[0.3, 4.12], [0.22, 4.26], [0.04, 4.4], [0, 4.55]], 6);
}
const plants = (k: Work, r: number, n: number, seed: number) => {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, q = r * sqrt((i + 0.4) / n), s = 0.44 + 0.22 * luck(i, seed), y = 0.24 + s * 0.5, x = cos(a) * q, z = sin(a) * q;
    k.stone.bush([0x4f6f33, 0x6b8a3c, 0x3f5d31, 0x7b8d5a][i % 4], x, y, z, s * 1.25, s * 0.95, i + seed, 6);
    if (i % 2) k.stone.spray([0x7a64b4, 0xd9c23a, 0xb8432f, 0x8d78c2][(i + seed) % 4], x, y + s * 0.45, z, s * 1.2, s * 0.9, i * 3 + seed, 20, 0.035);
  }
};
/** A front door in a glass front: leaf, pane, frame and handle. */
function door(k: Work, c: number, a: number, b: number, y: number, top: number, z: number) {
  k.stone.flat(c, a, b, y, top, z); k.stone.flat(shade(c, 0.7), a + 0.1, b - 0.1, y + 0.14, y + 0.62, z - 0.01); const p: Hole = [a + 0.14, b - 0.14, y + 0.78, top - 0.16]; k.stone.flat(shade(c, 0.7), a + 0.1, b - 0.1, y + 0.74, top - 0.12, z - 0.01); k.glass.fill(0x5d6a6c, p, z - 0.02); k.room(p, z - 0.03, 1);
  k.stone.tube(0xb9a469, [b - 0.09, y + 0.95, z - 0.06], [b - 0.09, y + 1.3, z - 0.06], 0.018, 0.018, 4);
}

function crest(k: Work) {
  const red = 0x864f41, buff = 0xcda465, frame = 0xb9ab90, dark = 0x2a2422; k.seat([26, 8, 0.45], [26, 20, 0], [26, 32, -0.35]);
  const pane = (x: number, y: number, w = 0.62): Hole => [x - w, x + w, y, y + 1.85], rows = [5.9, 9, 12.1], north = [17.9, 15.4, 12.6, 10.2], mid = [7.6, 5.95, 3.7, 2.05, -0.2, -2.45, -4.1, -6.35, -8], south = [-11.4, -13.6, -16, -18.2];
  const glazed = (h: Hole, seed: number) => {
    const [a, b, y, t] = h; sash(k, frame, h, 0.2, [[0.5, 0.035, 0.5]], [[0.5, 0.08]], 0x74858c, 0.08); k.brick.slab(0x6a372f, a - 0.1, b + 0.1, y - 0.16, y, -0.07, 0);
    if (luck(seed, y) > 0.35) k.stone.flat(0xd9d5c8, a + 0.08, b - 0.08, mix(t, y, 0.2 + 0.3 * luck(y, seed)), t - 0.08, 0.17);
  };
  // Avenue. x runs to the north here.
  k.at(24.6, 19.1, 270); const up = [...north, ...south, ...mid].flatMap((x) => rows.map((y) => pane(x, y, mid.includes(x) ? 0.55 : 0.64))); k.brick.wall(red, -19.8, 19.8, 5, 14.6, up, 0.2);
  up.forEach((h, i) => glazed(h, i));
  // Two ends with steps in their parapets and half moons over the top windows, a roof of red tiles between them.
  for (const [a, b, list] of [[9, 19.8, north], [-19.8, -10.2, south]] as [number, number, number[]][]) {
    const w = b - a, m = (a + b) / 2, line: P2[] = [[a, 15.7], [a + w * 0.2, 15.7], [a + w * 0.2, 16.2], [m - w * 0.12, 16.2], [m, 16.9], [m + w * 0.12, 16.2], [b - w * 0.2, 16.2], [b - w * 0.2, 15.7], [b, 15.7]];
    for (let i = 1; i < line.length; i++) {
      const [x, y] = line[i - 1], [u, v] = line[i]; if (u - x < 0.01) continue; k.brick.face(red, [x, 14.6, 0], [x, y, 0], [u, v, 0], [u, 14.6, 0]);
      k.brick.face(red, [u, 14.6, 0.35], [u, v, 0.35], [x, y, 0.35], [x, 14.6, 0.35]); k.brick.slab(0x8d5146, x, u, -0.02, 0.1, -0.06, 0.4, true, true, (q) => mix(y, v, (q - x) / (u - x)));
    }
    for (const x of list) { const y = rows[2] + 1.85; for (let j = 0; j < 8; j++) { const p = (e: number, r: number, z: number): P3 => [x + cos((e / 8) * pi) * r, y + sin((e / 8) * pi) * r, z]; k.brick.face(buff, [x, y, -0.03], p(j + 1, 0.62, -0.03), p(j, 0.62, -0.03)); k.brick.face(0xdcb981, p(j + 1, 0.6, -0.07), p(j + 1, 0.74, -0.07), p(j, 0.74, -0.07), p(j, 0.6, -0.07)); } } for (const x of [m - w * 0.3, m, m + w * 0.3]) k.brick.slab(buff, x - 0.14, x + 0.14, 15.05, 15.6, -0.05, 0);
  }
  k.brick.slab(buff, -10.2, 9, 14.05, 14.6, -0.1, 0); for (let x = -10; x < 9; x += 0.6) k.brick.rib(0xdcb981, x, x + 0.3, 14.2, 14.45, -0.16, -0.1);
  k.brick.face(0xa8452f, [-10.2, 14.6, -0.5], [-10.2, 15.5, 0.5], [9, 15.5, 0.5], [9, 14.6, -0.5]); k.brick.flat(0x7d3222, -10.2, 9, 14.5, 14.6, -0.5);
  for (let x = -10; x < 9; x += 0.4) k.brick.face(0xc4634a, [x, 14.62, -0.54], [x, 15.55, 0.48], [x + 0.17, 15.55, 0.48], [x + 0.17, 14.62, -0.54]);
  // Shops: buff terracotta around the first, then awnings, then the way into the garage.
  const shops: Hole[] = [[14.9, 18.9, 0.2, 3.7], [9.8, 14, 0.2, 3.7], [5.2, 9.2, 0.2, 3.7], [1.4, 4.6, -0.6, 3.7], [-3.6, 0.8, -0.6, 3.7], [-8.6, -4.2, -0.8, 3.7], [-13.8, -9.2, -0.9, 3.7], [-19, -14.4, -0.9, 3.7]];
  k.brick.wall(red, -19.8, 19.8, -4, 4.3, shops, 0.6, 0x5c312a);
  // Smooth buff terracotta: a band with a moulded edge, and piers around the first shop.
  k.stone.slab(buff, -19.85, 19.85, 4.36, 4.92, -0.1, 0); k.stone.slab(0xdcb981, -19.9, 19.9, 4.92, 5.04, -0.2, 0); k.stone.slab(0xdcb981, -19.88, 19.88, 4.28, 4.38, -0.16, 0); for (let x = -19.5; x < 19.5; x += 0.9) k.stone.flat(0xb98d52, x, x + 0.5, 4.54, 4.74, -0.105);
  for (const x of [14.65, 19.2]) { k.stone.slab(buff, x - 0.28, x + 0.28, -1, 4.3, -0.14, 0); k.stone.slab(0xdcb981, x - 0.34, x + 0.34, 3.5, 3.72, -0.2, 0); k.stone.slab(0xb98d52, x - 0.34, x + 0.34, -1, 0.5, -0.2, 0); } k.stone.slab(buff, 14.4, 19.45, 3.72, 4.3, -0.16, 0);
  shops.forEach((h, i) => {
    const [a, b, y] = h, m = (a + b) / 2;
    if (i > 4) {
      const low = [-0.3, -0.52, -0.76][i - 5];
      // A bay of the garage, four metres deep, with a wooden front at its back and a lamp.
      k.stone.face(0x4a3a33, [a, y, 0.6], [a, 3.7, 0.6], [a, 3.7, 4.6], [a, y, 4.6]); k.stone.face(0x4a3a33, [b, y, 0.6], [b, y, 4.6], [b, 3.7, 4.6], [b, 3.7, 0.6]); k.stone.face(0x5e524a, [a, 3.7, 0.6], [b, 3.7, 0.6], [b, 3.7, 4.6], [a, 3.7, 4.6]); k.stone.face(0x6f6a63, [a, low, 0], [a, low + 0.5, 4.6], [b, low + 0.5, 4.6], [b, low, 0]); k.stone.flat(0x33211a, a, b, y, 3.7, 4.6);
      for (let j = 0; j < 4; j++) { const u = mix(a, b, (j + 0.12) / 4), v = mix(a, b, (j + 0.88) / 4), p: Hole = [u, v, 1.3, 2.9]; k.stone.flat(0x4c2f22, u - 0.04, v + 0.04, low + 0.52, 3.1, 4.57); k.glass.fill(0x4a4a44, p, 4.54); k.room(p, 4.52, 1, i); k.stone.flat(0x33211a, (u + v) / 2 - 0.03, (u + v) / 2 + 0.03, 1.3, 2.9, 4.5); k.stone.flat(0x33211a, u, v, 2.05, 2.11, 4.5); }
      k.stone.slab(buff, a, a + 0.14, y, 3.7, 0.3, 0.6); k.lamp(k.stone, 0xe8dfc8, 0xffd9a0, 2.2, (i, c) => i.slab(c, m - 0.6, m + 0.6, 3.6, 3.66, 2.4, 2.6)); k.lit.gain = 0.16; k.lit.face(0xffc37a, [a, 3.68, 0.7], [b, 3.68, 0.7], [b, 3.68, 4.5], [a, 3.68, 4.5]); k.lit.level(0xffc37a, a, b, 0.7, 4.5, low + 0.52); return;
    }
    const wood = i ? 0x3a2824 : 0xb98d52, u = mix(a, b, 0.34), v = u + 1.05; sash(k, i ? dark : 0xb98d52, h, 0.4, [[0.345, 0.09], [0.62, 0.09]], [[0.76, 0.09]], 0x5d6a6c, 0.12, 1); k.stone.flat(wood, a, u, y, 0.7, 0.36); k.stone.flat(wood, v, b, y, 0.7, 0.36); door(k, i ? 0x5a2a24 : 0x8f6a3a, u, v, max(y, 0.02), 2.75, 0.34);
  });
  for (const [a, b, word] of [[5, 14.2, 'BARBER'], [-3.8, 4.8, 'CLEANERS'], [-13.9, -4, ''], [-19.4, -14.2, '']] as [number, number, string][]) {
    const f: P3[] = [[a, 4.25, -0.14], [a, 3.05, -1.5], [b, 3.05, -1.5], [b, 4.25, -0.14]]; k.stone.face(0x7d7369, f[1], f[0], f[3], f[2]);
    for (const x of [a, b]) k.stone.face(0x6f665d, ...((x === b ? [[x, 4.25, -0.14], [x, 3.05, -1.5], [x, 3.05, -0.14]] : [[x, 4.25, -0.14], [x, 3.05, -0.14], [x, 3.05, -1.5]]) as P3[]));
    k.stone.slab(0x6e2028, a, b, 2.78, 3.05, -1.52, -1.48, true); if (word) k.stone.text(0xefe8d8, word, 0.17, mix(a, b, 0.75), 2.83, -1.53, 0.2);
  }
  for (const x of [14.65, 9.5, 4.9, -3.9]) { k.stone.turned(0xb5654a, x, -0.55, [[0.2, -0.6], [0.3, 0.45], [0.24, 0.46]], 7); k.stone.bush(0x5f8440, x, 0.82, -0.55, 0.38, 0.46, x); }
  // The other three sides.
  for (const [i, xs] of [[0, [-9, -5, 5, 9]], [1, [-15, -11, -5, 0, 5, 11, 15]], [2, [-9, -6.5, -2, 2, 6.5, 9]]] as [number, number[]][]) {
    const len = k.from(CREST[i], CREST[(i + 1) % 4]), g = xs.flatMap((x) => rows.map((y) => pane(x, y))); k.brick.wall(0x85493c, -len / 2, len / 2, -4, 15.7, i === 1 ? [] : g, 0.15);
    g.forEach((h) => sash(k, frame, h, i === 1 ? -0.01 : 0.15, [], [[0.5, 0.08]], 0x74858c, 0.08));
  }
  k.at(); k.stone.cap(0x6b6660, CREST, 14.9); k.brick.moulding(0x8d5146, CREST, [[0, 15.6], [0.06, 15.62], [0.06, 15.76], [-0.3, 15.76], [-0.3, 14.9]], [3]);
  k.brick.slab(0x85493c, 30, 34, 14.8, 17.4, 6, 10, true, false); k.stone.tube(0x8c8c88, [38, 14.9, 22], [38, 19, 22], 0.04);
  for (const y of [17.4, 18.1, 18.7]) k.stone.tube(0x8c8c88, [37.2, y, 22], [38.8, y, 22], 0.025, 0.025, 3);
}

/** Just below Galer Crest: a stair, and a laurel hedge on a white wall. */
function hedge(k: Work) {
  k.seat([25.8, 42, 0.35], [25.8, 56, -0.45]); k.at(25.8, 49, 270); const white = 0xd4d2ca;
  for (const [a, b, y] of [[-8, -1.2, 0.95], [-1.2, 5.4, 1.35]]) { k.stone.slab(white, a, b, -2, y, 0, 0.3, false, false); k.stone.slab(0xbdbab0, a, b, y, y + 0.08, -0.04, 0.34, true); }
  const skin: P2[] = [[-0.12, 0.7], [-0.36, 1.5], [-0.3, 3], [-0.1, 3.75], [0.9, 3.95], [1.5, 3.6], [1.6, 1.2]];
  k.stone.leafy(0x7da341, 24, 8, (u, v) => { const [z, y] = trace(skin, v), e = sqrt(min(1, min(u, 1 - u) * 8)), x = mix(5.4, -8, u); return [x, mix(2.2, y, 0.75 + 0.25 * e) + (x > -1.2 ? 0.35 : x > -1.8 ? (x + 1.8) * 0.58 : 0), mix(0.6, z, e)]; }, 11, 1050, 0.09, 0.105, false, 0.62);
  // The stair between the hedge and the house.
  for (let j = 0; j < 12; j++) k.stone.slab(0xa39f95, 5.7, 7.5, -2, 0.45 + 0.17 * (j + 1), 0.2 + j * 0.3, 0.6 + j * 0.3, false, false); k.stone.slab(white, 5.4, 5.7, -2, 1.5, 0, 4, true, true, undefined, true); k.stone.slab(white, 5.4, 5.7, 1.5, 2.6, 1.8, 4, true, false);
  for (const x of [5.85, 7.4]) k.stone.tube(0x3a3d3e, [x, 1.45, 0.2], [x, 3.45, 3.7], 0.022, 0.022, 4);
}

function corner(k: Work) {
  const buff = 0xc09455, black = 0x24211f, brown = 0x5f554c, pink = 0xd9b8a8; k.seat([-2.5, -38, 0], [4, -29, 0.15], [-3, -44, 0.1]);
  // The 5 Spot: buff brick, two flat arches with a black band, a red door, white over black tiles.
  const spot = (len: number, w: Hole, door: boolean) => {
    const e = len / 2, [a, b] = w, m = (a + b) / 2; k.brick.wall(buff, -e, e, -2, 4.35, [w], 0.3, 0x8f6c3e); const line = bow(w, 8);
    for (let i = 1; i < line.length; i++) { const [x, y] = line[i - 1], [u, v] = line[i]; k.stone.face(black, [x, y, -0.05], [x, y + 0.42, -0.05], [u, v + 0.42, -0.05], [u, v, -0.05]); } for (const x of [-e, e]) k.stone.slab(black, max(-e, x - 0.12), min(e, x + 0.12), -1, 4.35, -0.06, 0);
    k.stone.slab(black, -e - 0.1, e + 0.1, 4.35, 4.75, -0.22, 0); k.stone.slab(pink, -e, e, 4.75, 5.25, -0.1, 0.3, true); k.stone.slab(black, -e - 0.06, e + 0.06, 5.25, 5.42, -0.18, 0.4, true);
    const n = door ? 4 : 3; sash(k, black, w, 0.28, Array.from({ length: n - 1 }, (_, i): Bar => [(i + 1) / n, 0.13]), [[0.72, 0.13], [0.62, 0.06]], 0x6e7a76, 0.13, 1);
    // Curtains above, blinds below, tiles at the foot.
    for (let i = 0; i < n; i++) {
      const p = mix(b, a, (i + 0.1) / n), q = mix(b, a, (i + 0.9) / n), y0 = w[2], t = w[3] - y0; k.stone.flat(0xe9e2d2, q, p, y0 + 0.75 * t, y0 + 0.75 * t + 0.42, 0.24); k.lit.gain = 0.22; k.lit.flat(0xffcf94, q, p, y0 + 0.75 * t, y0 + 0.75 * t + 0.42, 0.235);
      k.stone.flat(0xe4ded0, q, p, y0 + 0.64 * t, y0 + 0.69 * t, 0.24); if (!door || i) for (let j = 0; j < 7; j++) k.stone.flat(0x6d4638, q, p, y0 + 0.72 + j * 0.17, y0 + 0.83 + j * 0.17, 0.23);
    }
    for (let x = a + 0.05; x < (door ? mix(b, a, 1 / n) : b) - 0.05; x += 0.36) { k.stone.slab(black, x, min(x + 0.36, door ? mix(b, a, 1 / n) : b), -1, w[2] + 0.62, 0.02, 0.28, false, false); for (let j = 0; j < 3; j++) k.stone.flat(0x3a3734, x + 0.04, x + 0.32, w[2] + 0.02 + j * 0.17, w[2] + 0.16 + j * 0.17, 0.012); } k.stone.flat(0xe4ded0, a, door ? mix(b, a, 1 / n) : b, w[2] + 0.55, w[2] + 0.64, 0.005);
    if (!door) return;
    const p = b - 0.08, q = mix(b, a, 1 / n) + 0.08; k.stone.slab(0xb3202a, q, p, 0.02, 2.35, 0.12, 0.25);
    for (const s of sides) { const d = (p + q) / 2 + (s * (p - q)) / 4; { const w: Hole = [d - 0.27, d + 0.27, 0.5, 2.1]; k.glass.fill(0x6e6a4e, w, 0.112); k.room(w, 0.1, 1, 2); k.stone.tube(0xc9b06a, [d - s * 0.36, 0.95, 0.09], [d - s * 0.36, 1.35, 0.09], 0.02, 0.02, 4); } k.stone.flat(0x9a9a94, d - 0.44, d + 0.44, 0.04, 0.26, 0.11); } k.stone.text(black, 'FOOD', 0.24, mix(b, a, 3.5 / n), w[2] + 0.62 * (w[3] - w[2]) - 0.34, 0.2, 0.16);
    for (const x of [mix(b, a, 0.62), mix(b, a, 0.3)]) if (x < m) {
      for (let j = 0; j < 3; j++) k.stone.slab(0xb3353a, x - 0.8, x + 0.8, 0.44, 0.49, -0.75 + j * 0.14, -0.63 + j * 0.14, true);
      for (let j = 0; j < 3; j++) k.stone.slab(0xb3353a, x - 0.8, x + 0.8, 0.6 + j * 0.13, 0.7 + j * 0.13, -0.3, -0.26, true);
      for (const s of sides) k.stone.slab(0x26282a, x + s * 0.7 - 0.03, x + s * 0.7 + 0.03, 0, 0.9, -0.7, -0.27, true);
    }
  };
  spot(k.from(SPOT[4], SPOT[0]), [-2.05, 2.05, 0.05, 3.5, 0.5], false); spot(k.from(SPOT[3], SPOT[4]), [-3.8, 3.8, 0.05, 3.65, 0.65], true);
  // Its sign on the edge between the two fronts: a plain red board, the name in upright letters on both sides.
  k.at(-3.25, -40.75, 334); k.stone.slab(0x8c1f26, -0.44, 0.44, 3.2, 7.5, -0.12, 0.12, true); for (const y of [3.14, 7.46]) k.stone.slab(0x2a1c1c, -0.5, 0.5, y, y + 0.1, -0.16, 0.16, true); k.stone.slab(0x2a1c1c, -0.3, -0.1, 3.7, 3.8, -0.05, 0.05); k.at(); for (const y of [3.8, 5]) k.stone.tube(black, [-3, y, -40.7], [-2.1, y, -40.55], 0.05);
  for (const t of [334, 154]) { k.at(-3.25, -40.75, t); '5SPOT'.split('').forEach((l, i) => k.lamp(k.stone, 0xf3e3c0, 0xffe2ae, 1.5, (n, c) => n.text(c, l, i ? 0.5 : 0.72, 0, i ? 5.95 - i * 0.66 : 6.45, -0.13, 0.2))); }
  // The pizza house: brown plaster, a curved gable to the south, black awnings, tables under umbrellas.
  {
    const up = 0.28, e = k.from(PIZZA[3], PIZZA[0]) / 2, w: Hole = [-1.9, 3.2, 0.95 + up, 3.5 + up, 0.35]; k.stone.wall(brown, -e, e, -2, 5.1, [w], 0.3);
    sash(k, black, w, 0.28, [[0.33, 0.09], [0.67, 0.09]], [[0.66, 0.12]], 0x667075, 0.12, 1); k.stone.slab(black, -e, e, 5.1, 5.2, -0.05, 0.35, true); k.stone.slab(black, -e, -2.3, 3.2, 3.75, -0.75, 0); k.stone.slab(0x9a958b, -4.1, -2.5, -1, up, -0.35, 0, false, false); door(k, 0x7d2228, -3.85, -2.75, up, 2.75, -0.03);
  }
  {
    // The gable to the south. The ground climbs along it, so its floor and the terrace lie as high as the ground at the third window.
    const F = 0.68, len = k.from(PIZZA[2], PIZZA[3]), e = len / 2, holes = [-0.1, 2.35, 4.8].map((x): Hole => [x - 1.1, x + 1.1, F + 0.55, F + 3]), line = bow([-e, e, 0, 6.95, 1.8], 14); k.stone.wall(brown, -e, e, -2, 5.15, holes, 0.3);
    for (let i = 1; i < line.length; i++) { const [x, y] = line[i - 1], [u, v] = line[i]; k.stone.face(brown, [x, 5.15, 0], [x, y, 0], [u, v, 0], [u, 5.15, 0]); k.stone.face(0x4a423b, [u, 4.5, 0.4], [u, v, 0.4], [x, y, 0.4], [x, 4.5, 0.4]); k.stone.slab(black, x, u, 0, 0.12, -0.08, 0.45, true, true, (q) => mix(y, v, (q - x) / (u - x))); }
    for (const h of holes) {
      const [a, b] = h, m = (a + b) / 2; sash(k, black, h, 0.28, [[0.5, 0.07]], [[0.72, 0.06]], 0x667075, 0.1, 1); k.lit.gain = 1.6; for (const x of [a + 0.55, b - 0.55]) k.lit.flat(0xffd08a, x - 0.1, x + 0.1, F + 1.75, F + 1.95, 0.2);
      const f: P3[] = [[a - 0.1, F + 2.72, -1.05], [a - 0.1, F + 3.45, -0.02], [b + 0.1, F + 3.45, -0.02], [b + 0.1, F + 2.72, -1.05]]; k.stone.face(0x2a2625, ...f); k.stone.flat(0x2a2625, a - 0.1, b + 0.1, F + 2.5, F + 2.72, -1.05);
      for (const x of [a - 0.1, b + 0.1]) { const t: P3[] = [[x, F + 2.72, -1.05], [x, F + 3.45, -0.02], [x, F + 2.72, -0.02]]; k.stone.face(0x1d1a19, ...(x > m ? t : t.reverse())); }
      k.stone.tube(black, [m, 4.62, 0], [m, 4.78, -0.6], 0.025, 0.025, 4); k.stone.turned(0xcfc9ba, m, -0.6, [[0.2, 4.5], [0.05, 4.72]], 8); k.lamp(k.stone, 0xeee6d2, 0xffd9a0, 2.4, (i, c) => i.blob(c, m, 4.52, -0.6, 0.09, 0.07, 0.09, 6));
    }
    k.lamp(k.stone, 0xb6342f, 0xff6a52, 0.7, (i, c) => i.text(c, 'PIZZA', 0.62, 0, 5.4, -0.04, 0.2));
    // The terrace: level, with a kerb, two steps, a railing between planters, and a wall that holds back the slope on its east side.
    const A = 0.3, B = 7.5, S = -4.7, pave = 0xaaa59a; k.stone.slab(pave, A, B, -0.8, F, S, 0, false, false); k.stone.slab(0xbab5aa, A, B, F - 0.14, F + 0.01, S - 0.06, S + 0.24, false, false); for (const x of [2, 3.8, 5.6]) k.stone.level(0x8a867d, x - 0.012, x + 0.012, S + 0.24, 0, F + 0.006); k.stone.level(0x8a867d, A, B, -2.3, -2.276, F + 0.006);
    k.stone.slab(pave, 5.7, 7.2, -0.8, F - 0.17, S - 0.36, S, false, false); k.stone.slab(0x8d877b, -0.05, A, -0.8, F + 0.95, S - 0.1, 0, true, false); k.stone.slab(0xa39d90, -0.1, A + 0.05, F + 0.95, F + 1.05, S - 0.15, 0, true);
    for (const [i, x] of [1.75, 3.95, 6.2].entries()) {
      const z = -2 - (i % 2) * 0.55; k.stone.tube(0xd9d6cc, [x, F, z], [x, F + 2.5, z], 0.03); const c = i % 2 ? 0xe9e0d4 : 0xd9958f; k.stone.turned(c, x, z, [[1.24, F + 2.02], [1.27, F + 2.14], [0.05, F + 2.62], [0, F + 2.68]], 8); k.stone.turned(shade(c, 0.7), x, z, [[0.05, F + 2.56], [1.24, F + 2.08]], 8);
      k.stone.turned(0x3a3a38, x, z, [[0.44, F + 0.72], [0.44, F + 0.76], [0, F + 0.77]], 10); k.stone.turned(0x3a3a38, x, z, [[0.26, F], [0.24, F + 0.04], [0, F + 0.05]], 8);
      for (const s of sides) {
        const c = x + s * 0.74; k.stone.slab(0x2b2b2b, c - 0.2, c + 0.2, F + 0.42, F + 0.46, z - 0.2, z + 0.2, true); for (let j = 0; j < 3; j++) k.stone.slab(0x2b2b2b, c + s * 0.18 - 0.012, c + s * 0.18 + 0.012, F + 0.56 + j * 0.13, F + 0.63 + j * 0.13, z - 0.2, z + 0.2, true);
        for (const q of sides) { k.stone.tube(0x2b2b2b, [c + s * 0.18, F, z + q * 0.19], [c + s * 0.18, F + 0.92, z + q * 0.19], 0.014, 0.014, 3); k.stone.tube(0x2b2b2b, [c - s * 0.17, F, z + q * 0.17], [c - s * 0.17, F + 0.44, z + q * 0.17], 0.014, 0.014, 3); }
      }
    }
    for (const x of [0.75, 3.1, 5.4]) { k.stone.turned(0xa39c90, x, S + 0.45, [[0.3, F], [0.34, F + 0.62], [0.27, F + 0.63], [0, F + 0.6]], 10, false); k.stone.bush(0x668a45, x, F + 0.72, S + 0.45, 0.36, 0.3, x); }
    for (const x of [0.75, 3.1]) { for (let j = 1; j < 8; j++) k.stone.tube(0x26282a, [x + j * 0.29, F, S + 0.3], [x + j * 0.29, F + 0.88, S + 0.3], 0.011, 0.011, 3); k.stone.tube(0x26282a, [x, F + 0.89, S + 0.3], [x + 2.35, F + 0.89, S + 0.3], 0.022, 0.022, 4); }
    // Laurel on the slope, up to where the wall has no windows.
    for (const [x, y, z, a, b] of [[-1.35, 1.7, -1.1, 1.15, 1.5], [-3.1, 2.55, -1.2, 1.4, 1.7], [-5, 3.3, -1.1, 1.5, 1.6], [-2, 1.6, -3, 0.9, 0.8], [-4, 2.5, -3.2, 1.1, 1]]) k.stone.bush([0x6c9440, 0x5d8438, 0x769a48][round(abs(x)) % 3], x, y, z, a, b, x, 10);
  }
  // What the hill hides: plain backs and flat roofs with a vent.
  for (const [ring, c, list, h] of [[SPOT, 0x8d6c48, [0, 1], 5.3], [PIZZA, brown, [1], 5]] as [P2[], number, number[], number][]) { for (const i of list) { const len = k.from(ring[i], ring[(i + 1) % ring.length]); k.brick.flat(c, -len / 2, len / 2, -2, h); } k.at(); k.stone.cap(0x65605a, ring, h - 0.5); } k.stone.slab(0x9a9a94, 8, 9.6, 4.6, 5.9, -41, -39.6, true, false);
  k.stone.turned(0x9a9a94, 12, -42, [[0.22, 4.6], [0.22, 6.2], [0.36, 6.3], [0, 6.6]], 8);
}
function crown() {
  const k = new Work(MID, 270); crest(k); hedge(k); corner(k);
  for (const [x, z] of [[-3.6, -34.6], [2.6, -23.6], [9.8, -14.6], [21.5, -7.2], [22.3, 5.5], [22.6, 15], [22.9, 24.5], [22.8, 34], [6.2, 11.6], [7.1, 31], [-0.9, 1.4]]) lantern(k, x, z);
  // Beds at the kerb, kept by the neighbours.
  for (const [n, [x, z, r]] of [[-4.6, -26.4, 1.25], [-3.8, -22.6, 1.35], [-0.6, -19.4, 1.2], [6.2, -12.7, 1.2], [15.6, -9, 1.4], [20.7, -5.1, 1.1]].entries()) {
    k.seat([x, z, 0]); k.at(x, z); k.stone.turned(0x857d72, 0, 0, [[r + 0.25, -0.2], [r + 0.25, 0.3], [r + 0.06, 0.32], [r + 0.06, 0.2]], 14, false); k.stone.turned(0x3d2f25, 0, 0, [[r + 0.07, 0.24], [0, 0.32]], 14, false); plants(k, r, 4, n);
  }
  return k.done();
}

// ---- The climb of the Counterbalance between Highland Drive and Prospect Street: ivy, hedges and a cream wall in steps. ----

/** How high the pavement lies along both sides, from north to south, and where the model stands between them. */
const LEFT: P2[] = [[300, 105.7], [308, 105.2], [316, 103.8], [324, 102.2], [332, 101], [340, 99.5], [348, 97.9]], RIGHT: P2[] = [[244, 110.55], [252, 109.8], [260, 109.1], [268, 108.2], [276, 107.4], [284, 106.7], [300, 106], [308, 105.45], [316, 103.95], [324, 102.3], [332, 101], [340, 99.5]], HALF: P2 = [11.5, 296], LEVEL = 106.1;
const STEEP = { ivy: [[303.4, 323.2], [327, 346.6]] as P2[], cream: [[302.8, 308.2], [308.2, 313.6], [313.6, 318.6], [321.4, 326.6], [326.6, 332], [332, 337.4]] as P2[], bank: [246.4, 283] as P2 };
function climb() {
  const k = new Work(HALF), i = k.stone, left = (z: number) => along(LEFT, z) - LEVEL, right = (z: number) => along(RIGHT, z) - LEVEL;
  // West: a bank under ivy with a clipped top, on a low rough wall, and a stair to the house in the middle.
  for (const [n, [a, b]] of STEEP.ivy.entries()) {
    k.seat([-0.3, a, left(a)], [-0.3, (a + b) / 2, left((a + b) / 2)], [-0.3, b, left(b)]); const len = k.from([-0.15, a], [-0.15, b]); i.slab(ROUGH, -len / 2, len / 2, -1.2, 0.42, 0, 0.3, false, false, (x) => left((a + b) / 2 + x)); k.at();
    k.stone.leafy(0x648543, 18, 7, (u, v) => { const z = mix(b, a, u), [x, y] = trace([[0.02, 0.3], [0.1, 0.9], [-0.2, 1.75], [-0.35, 2.5], [-0.8, 2.75], [-1.2, 2.5], [-1.4, 1.2], [-1.45, -0.5]], v), e = sqrt(min(1, min(u, 1 - u) * 9)); return [mix(-0.7, x, e), min(left(z) + mix(1.1, y, 0.7 + 0.3 * e) + 0.12 * sin(z * 0.9), z > 312.6 ? (z < 326.8 ? 104.8 - LEVEL : 9) : 9), z]; }, n + 3, 620, 0.1, 0.075, false, 0.8);
  }
  { const z = 325.1, y = left(z); k.seat([-0.3, z, y]); k.at(-0.15, z, 90); for (let j = 0; j < 5; j++) i.slab(ROUGH, -1.25, 1.25, y - 1.2, y + 0.17 * (j + 1), j * 0.3, j * 0.3 + 0.32, false, false); for (const s of sides) { i.slab(WORN, s * 1.6 - 0.3, s * 1.6 + 0.3, y - 1.6, y + 1.35, -0.1, 0.5, true, false); i.slab(ROUGH, s * 1.6 - 0.36, s * 1.6 + 0.36, y + 1.35, y + 1.47, -0.16, 0.56, true); i.tube(0x25282a, [s * 1.15, y + 1.02, 0.1], [s * 1.15, y + 1.8, 1.45], 0.022, 0.022, 4); } }
  // East, below Highland Drive: the cream wall in steps with planting behind it, a railing on top, shrubs at its foot.
  for (const [n, [a, b]] of STEEP.cream.entries()) {
    const m = (a + b) / 2, y = right(a) + 0.75, cream = 0xcdbf9a; k.seat([23.4, a, right(a)], [23.4, m, right(m)], [23.4, b, right(b)]); k.from([23.4, b], [23.4, a]); const e = (b - a) / 2;
    i.slab(cream, -e, e, y - 3.4, y, 0, 2.1, false, false); i.slab(0xb5a884, -e - 0.02, e + 0.02, y, y + 0.09, -0.05, 0.33, true); for (const x of [-e / 3, e / 3]) i.flat(0xa89b78, x - 0.012, x + 0.012, y - 3, y, -0.004);
    for (let j = 0; j <= 12; j++) { const x = mix(-e + 0.08, e - 0.08, j / 12); i.tube(0x1f2224, [x, y + 0.09, 0.14], [x, y + 0.95, 0.14], j % 6 ? 0.012 : 0.026, j % 6 ? 0.012 : 0.026, 3); } i.tube(0x1f2224, [-e, y + 0.95, 0.14], [e, y + 0.95, 0.14], 0.024, 0.024, 4);
    k.stone.leafy([0x55733a, 0x47662f][n % 2], 6, 3, (u, v) => [mix(-e + 0.12, e - 0.12, u), y - 0.05 + min(1, min(u, 1 - u) * 6) * (0.42 * sin(v * pi) + 0.1 * sin(u * 9 + n)), mix(2, 0.4, v)], n, 40, 0.08, 0.1);
    for (let j = 0; j < 2; j++) { const x = mix(-e, e, (j + 0.25 + 0.5 * luck(j, n)) / 2), s = 0.4 + 0.18 * luck(n, j); k.stone.bush([0x4c6b33, 0x6d8a3e, 0x3f5b30][(j + n) % 3], x, right(m - x) + s * 0.5, -0.3, s * 0.95, s, n * 3 + j); }
  }
  { const z = 320, y = right(z); k.seat([23.4, z, y]); k.at(23.4, z, 270); for (let j = 0; j < 4; j++) i.slab(0xa39f95, -1.4, 1.4, y - 1.2, y + 0.17 * (j + 1), j * 0.3, j < 3 ? j * 0.3 + 0.32 : 2.1, false, false); for (const s of sides) i.tube(0x1f2224, [s * 1.3, y + 0.95, 0.05], [s * 1.3, y + 1.5, 1.1], 0.022, 0.022, 4); }
  // East, above Highland Drive: a bank of clipped ivy with round shrubs on it.
  {
    const [a, b] = STEEP.bank; k.seat([23.8, a, right(a)], [23.8, 258, right(258)], [23.8, 270, right(270)], [23.8, b, right(b)]); k.at();
    k.stone.leafy(0x5b7d3b, 30, 6, (u, v) => { const z = mix(a, b, u), wide = z < 259 ? 2.6 : 1.05, e = min(1, min(u, 1 - u) * 14), [x, y] = trace([[23.7, -0.3], [23.78, 0.45], [24.05, 0.95], [24.3, 1.12], [23.8 + wide, 1.2], [23.9 + wide, -0.3]], v); return [x, right(z) + max(-0.3, y * e), z]; }, 21, 420, 0.07, 0.08, false, 0.8);
    for (const [z, x, s, c] of [[248.6, 25.2, 1.05, 0x466a34], [252, 25.4, 0.75, 0x9aa83c], [255.6, 25.1, 1.25, 0x3f5f2f], [266, 24.5, 0.55, 0x5d8038], [274.5, 24.6, 0.7, 0x4b6d33], [280.5, 24.4, 0.6, 0x8c9c3e]]) k.stone.bush(c, x, right(z) + 1.05 + s * 0.55, z, s, s * 0.95, z, s > 0.7 ? 9 : 7);
  }
  return k.done();
}

const place = (lat: number, lon: number, [x, z]: P2) => ({ lat: lat - z / 111195, lon: lon + x / (111320 * cos((lat * pi) / 180)) });
/** From the map into the frame of a model that is turned. */
const turned = (ring: P2[], [mx, mz]: P2, look: number) => {
  const c = cos((look * pi) / 180), s = sin((look * pi) / 180); return ring.map(([x, z]): P2 => [(x - mx) * c + (z - mz) * s, (z - mz) * c - (x - mx) * s]);
};

export default [
  { name: 'Queen Anne High School', lat: 47.6319, lon: -122.35199, look: 0, build: school, fit: settle, spots: [[-5, 0, 14], [-10, 14, 14], [-10, 27, 14], [-25.5, 84, 10]],
    body: [HIGH, WEST, EAST, HALL, GYM, rect(13.8, 5.4, 0, -26.6), ...sides.map((s) => rect(2.4, 1.8, s * 6.75, -36.7)), rect(0.4, 0.4, 11, -29.5)],
    move: (o, time, night) => { shine(o, night, 0xffd9a0, 0.22, 9); const f = o.getObjectByName('flag')!; f.rotation.y = 0.35 + 0.2 * sin(time * 0.9) + 0.06 * sin(time * 4.3); f.scale.z = 1 + 0.5 * sin(time * 3.1); } },
  { name: 'Willcox Walls', lat: 47.6307, lon: -122.3675, look: 0, build: walls, fit: settle,
    body: [...ribbon(NORTH.map(([x, z]): P2 => [x, z]), 0.3), ...ribbon(SOUTH.map(([x, z]): P2 => [x, z]), 0.3), [[-8.4, 36], [-8.4, 15.2], ...FACE, [-17.7, -9], [-17.8, -24.1], ...BACK.map(([z, x]): P2 => [x, z]), [-1.2, 24], [-1.2, 35.6]], [[-8.4, 28.6], [-10.5, 28.6], [-10.5, 17.1], [-8.4, 17.1]]],
    move: (o, _, night) => { shine(o, night, 0xffd6a0, 0.1, 5); } },
  { name: 'Top of the Counterbalance', ...place(47.6322, -122.3568, MID), look: 270, build: crown, fit: settle,
    spots: [[36, 19], [9, -40], [11, -29]].map(([x, z], i): [number, number, number] => [...turned([[x, z]], MID, 270)[0], i ? 5 : 9]), body: [CREST, SPOT, PIZZA, rect(7.6, 5, 9.2, -22.8), rect(2, 15.6, 26.7, 49.2)].map((r) => turned(r, MID, 270)),
    move: (o, _, night) => { shine(o, night, 0xffc98a, 0.12, 6); } },
  { name: 'The Counterbalance', ...place(47.6322, -122.3568, HALF), look: 0, build: climb, fit: settle,
    body: [...STEEP.ivy.map(([a, b]) => rect(1.5, b - a, -0.75, (a + b) / 2)), ...STEEP.cream.map(([a, b]) => rect(2.2, b - a, 24.4, (a + b) / 2)), rect(1.4, STEEP.bank[1] - STEEP.bank[0], 24.4, (STEEP.bank[0] + STEEP.bank[1]) / 2)].map((r) => r.map(([x, z]): P2 => [x - HALF[0], z - HALF[1]])) },
] satisfies Landmark[];
