import * as THREE from 'three';
import { waterMaterial } from '../../scene/water';
import type { Landmark } from '../index';
import { bar, box, dye, Facade, flood, group, join, lathe, lights, made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from '../kit';

const pi = Math.PI, tau = 2 * pi, ochre = 0xd8ac68, seam = 0x59636b, zincs = 0x87929b, frost = 0x8fc7bb, iron = 0x24292b, cream = 0xd8d0bd;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - .5) * w);
/** The same line with rounder corners. */
const soft = (p: P2[], k = 3): P2[] => new THREE.SplineCurve(p.map(([a, b]) => new THREE.Vector2(a, b))).getPoints((p.length - 1) * k).map((v): P2 => [v.x, v.y]);
/** The height of a curve given as points from left to right. */
const along = (p: P2[], x: number) => { const i = Math.max(1, p.findIndex(([a]) => a >= x)), [a, y] = p[i - 1], [b, v] = p[i]; return y + (v - y) * Math.min(1, Math.max(0, (x - a) / (b - a))); };

const mesh3 = (pos: Float32Array, nor: Float32Array, col: Float32Array) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; };

/** Many small leaves in one part. put: where the i-th leaf sits, which way it faces, how large it is and its colour. slim: their width as a share of their length. */
function leaves(n: number, put: (i: number, u: (f: number) => number) => [P3, P3, number, number], slim = .7) {
  const pos = new Float32Array(n * 18), nor = new Float32Array(n * 18), col = new Float32Array(n * 18), N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), c = new THREE.Color(); let k = 0;
  for (let i = 0; i < n; i++) {
    const [p, out, r, colour] = put(i, (f) => ((i + 1) * f) % 1), a = i * 2.4;
    N.set(...out).normalize(); T.set(Math.cos(a), Math.sin(a * 1.3), Math.sin(a)).cross(N).normalize(); B.crossVectors(N, T).multiplyScalar(slim); c.set(colour).multiplyScalar(.8 + .4 * ((i * .37) % 1));
    for (const [t, b] of [[1, 0], [0, 1], [-1, 0], [1, 0], [-1, 0], [0, -1]]) {
      pos[k] = p[0] + r * (T.x * t + B.x * b); pos[k + 1] = p[1] + r * (T.y * t + B.y * b); pos[k + 2] = p[2] + r * (T.z * t + B.z * b);
      nor[k] = N.x; nor[k + 1] = N.y; nor[k + 2] = N.z; col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; k += 3;
    }
  }
  return mesh3(pos, nor, col);
}
/** Always the same number between 0 and 1 for the same i and k. */
const luck = (i: number, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
/** An open plant: stems lean out from one foot and end in loose tufts of leaves, some with a flower above. So there are gaps, and no two look alike.
 * w: how far it reaches, h: how high, stems, n: leaves on each, r: their length, loose: how far they stand off the stems, round: how round they are, bloom: the size of the flowers, every: how many stems have one. */
interface Plant { w: number; h: number; stems: number; n: number; r: number; tones: number[]; bloom: number; every: number; heads: number[]; bark: number; low?: number; loose?: number; round?: number }
function plant(x: number, y: number, z: number, s: number, k: Plant): Parts {
  const out: Parts = [], tips = Array.from({ length: k.stems }, (_, i) => {
    const a = i * 2.4 + 6 * luck(s, 1), q = k.w * Math.sqrt((i + .4) / k.stems) * (.62 + .55 * luck(s + i, 2)), h = k.h * (1.02 - .42 * (q / k.w) ** 2) * (.7 + .42 * luck(s + i, 3));
    return [x + Math.cos(a) * q, y + h, z + Math.sin(a) * q] as P3;
  });
  for (const t of tips) out.push(dye(new THREE.CylinderGeometry(k.bloom * .06, k.bloom * .13, 1, 3, 1, true).translate(0, .5, 0).applyMatrix4(lean3(x + (t[0] - x) * .18, y - .05, z + (t[2] - z) * .18, t)), k.bark));
  out.push(leaves(k.stems * k.n, (i, u) => {
    // Along the upper part of the stem, turned every which way and only a little outwards.
    const t = tips[i % k.stems], v = 1 - (1 - (k.low ?? .35)) * u(.618) ** .8, a = tau * u(.7548), b = 2 * u(.5698) - 1, q = Math.sqrt(1 - b * b), d = k.r * (1 + (k.loose ?? 3) * u(.4142));
    const p: P3 = [x + (t[0] - x) * (.18 + .82 * v) + Math.cos(a) * q * d, y + (t[1] - y) * v + b * d * .7, z + (t[2] - z) * (.18 + .82 * v) + Math.sin(a) * q * d];
    return [p, [Math.cos(a * 3 + i) + (p[0] - x) / k.w * .7, .55 + b, Math.sin(a * 3 + i) + (p[2] - z) / k.w * .7], k.r * (.7 + .7 * u(.37)), k.tones[i % k.tones.length]];
  }, k.round ?? .55));
  // Each bloom is a small dome of eight petals.
  out.push(leaves(Math.ceil(k.stems / k.every) * 8, (i) => {
    const m = i >> 3, j = i & 7, t = tips[m * k.every], r = k.bloom * (.75 + .5 * luck(s + m, 4)), a = j * 2.4 + m, b = j / 7 * 1.45, q = Math.sin(b), v = Math.cos(b);
    return [[t[0] + Math.cos(a) * q * r * .62, t[1] + r * (.15 + .55 * v), t[2] + Math.sin(a) * q * r * .62], [Math.cos(a) * q, v + .25, Math.sin(a) * q], r * .62, k.heads[(m + (j >> 2)) % k.heads.length]];
  }, .9));
  return out;
}
/** What brings a rod of one metre from its foot to its tip. */
const lean3 = (x: number, y: number, z: number, t: P3) => { const d = new THREE.Vector3(t[0] - x, t[1] - y, t[2] - z), l = d.length(); return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l)), new THREE.Vector3(1, l, 1)); };

/** What shines at night in one mesh: parts in full colour, and soft patches that fade: [four corners, colour, strength at each corner]. */
type Patch = [[P3, P3, P3, P3], number, [number, number, number, number]];
function shining(parts: Parts, haze: Patch[]) {
  const g = join(parts), n = g.attributes.position.count, all = n + haze.length * 6, pos = new Float32Array(all * 3), col = new Float32Array(all * 4), from = g.attributes.color, c = new THREE.Color(); pos.set(g.attributes.position.array);
  for (let i = 0; i < n; i++) col.set([from.getX(i), from.getY(i), from.getZ(i), 1], i * 4);
  let k = n; for (const [p, colour, a] of haze) { c.set(colour); for (const j of [0, 1, 2, 0, 2, 3]) { pos.set(p[j], k * 3); col.set([c.r, c.g, c.b, a[j]], k++ * 4); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const m = new THREE.Mesh(o, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.name = 'night'; return m;
}
/** The light of a lamp on a wall, from a0 to a1 and y0 to y1, strongest at [a, y] and fading within about r metres. */
function halo(on: Side, [a0, a1, y0, y1]: [number, number, number, number], out: number, [a, y]: P2, r: number, c: number, power: number, nx = 5, ny = 5): Patch[] {
  const at = (i: number, j: number): P2 => [a0 + (a1 - a0) * i / nx, y0 + (y1 - y0) * j / ny], k = ([u, v]: P2) => power * Math.exp(-((u - a) ** 2 + (v - y) ** 2) / r / r);
  return Array.from({ length: nx * ny }, (_, n) => { const i = n % nx, j = Math.floor(n / nx), p = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; return [p.map(([u, v]) => on.spot(u, v, out)), c, p.map(k)] as Patch; });
}
function glowing(o: THREE.Object3D, night: number, power = .55) { const n = o.getObjectByName('night') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; n.visible = night > .02; n.material.opacity = Math.min(1, night * 1.1); n.material.color.setScalar(.3 + power * night); }

// The Chapel of St. Ignatius. Steven Holl put "seven bottles of light in a stone box": 21 stained slabs of concrete and curved roofs of zinc, each with its own coloured light.
// Plan: e metres from the west wall to the east, d metres from the south front to the north.
const wide = 16, deep = 35.9, X = (e: number) => wide / 2 - e, Z = (d: number) => d - deep / 2, at = (e: number, d: number): P2 => [X(e), Z(d)];

/** One flat side of a building: a runs along it, y up or up the slope. "out" is how far something sticks out of it. */
class Side {
  private m = new THREE.Matrix4();
  constructor(o: P3, u: P3, up: P3, readonly s: number) { const U = new THREE.Vector3(...u).normalize(), V = new THREE.Vector3(...up).normalize(); this.m.makeBasis(U, V, U.clone().cross(V)).setPosition(...o); }
  put(g: THREE.BufferGeometry) { return g.applyMatrix4(this.m); }
  slab(p: P2[], out: number, thick: number, c: number, holes: P2[][] = []) {
    const to = (q: P2[]) => q.map(([a, y]) => new THREE.Vector2(this.s * a, y)), f = new THREE.Shape(to(p));
    for (const h of holes) f.holes.push(new THREE.Path(to(h)));
    return this.put(plate(f, thick, -out, c));
  }
  box(a: number, y: number, w: number, h: number, out: number, thick: number, c: number) { return this.put(block(w, h, thick, this.s * a, y, thick / 2 - out, c)); }
  /** Many flat pieces with four corners each, as light as they can be: [corners from the lower left on, out, colour]. */
  tiles(list: [P2, P2, P2, P2, number, number][]) {
    const e = this.m.elements, k = new THREE.Color(), order = this.s < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2], n = list.length * 18, pos = new Float32Array(n), nor = new Float32Array(n), col = new Float32Array(n); let i = 0;
    for (const q of list) {
      const z = -q[4]; k.set(q[5]);
      for (const c of order) {
        const [a, y] = q[c] as P2, x = this.s * a;
        for (const j of [0, 1, 2]) { pos[i + j] = e[j] * x + e[4 + j] * y + e[8 + j] * z + e[12 + j]; nor[i + j] = -e[8 + j]; }
        col[i] = k.r; col[i + 1] = k.g; col[i + 2] = k.b; i += 3;
      }
    }
    return mesh3(pos, nor, col);
  }
  /** A point on this side, as a place in the model. */
  spot(a: number, y: number, out: number): P3 { const v = new THREE.Vector3(this.s * a, y, -out).applyMatrix4(this.m); return [v.x, v.y, v.z]; }
  /** Light behind a pane: one colour below, one above. */
  wash(a0: number, a1: number, y0: number, y1: number, out: number, low: number, high = low) {
    const g = dye(new THREE.PlaneGeometry(a1 - a0, y1 - y0), low), p = g.attributes.position, c = g.attributes.color, k = new THREE.Color(high);
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) c.setXYZ(i, k.r, k.g, k.b);
    return this.put(g.translate(this.s * (a0 + a1) / 2, (y0 + y1) / 2, -out));
  }
  /** Joints between sheets of metal, row by row. */
  clad(p: P2[], y0: number, out = .012, dy = .93, da = 1.9): Parts {
    const q: Parts = [], cut = (k: 0 | 1, v: number) => {
      const c: number[] = [];
      p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (a[k] < v !== b[k] < v) c.push(a[1 - k] + (v - a[k]) / (b[k] - a[k]) * (b[1 - k] - a[1 - k])); });
      return c.sort((a, b) => a - b);
    };
    const top = Math.max(...p.map((a) => a[1])), left = Math.min(...p.map((a) => a[0])), right = Math.max(...p.map((a) => a[0]));
    for (let y = y0, j = 0; y < top; y += dy, j++) {
      const l = cut(1, y + .001);
      if (j) for (let i = 0; i + 1 < l.length; i += 2) q.push(this.box((l[i] + l[i + 1]) / 2, y, l[i + 1] - l[i], .028, out, .02, seam));
      for (let a = left + da * (j % 2 ? .75 : .25); a < right; a += da) {
        const v = cut(0, a + .001);
        for (let i = 0; i + 1 < v.length; i += 2) { const lo = Math.max(v[i], y), hi = Math.min(v[i + 1], y + dy); if (hi - lo > .1) q.push(this.box(a, (lo + hi) / 2, .028, hi - lo, out, .02, seam)); }
      }
    }
    return q;
  }
}
const south = (d: number) => new Side([X(0), 0, Z(d)], [1, 0, 0], [0, 1, 0], -1), north = (d: number) => new Side([X(0), 0, Z(d)], [-1, 0, 0], [0, 1, 0], 1);
const west = (e: number) => new Side([X(e), 0, Z(0)], [0, 0, 1], [0, 1, 0], 1), east = (e: number) => new Side([X(e), 0, Z(0)], [0, 0, -1], [0, 1, 0], -1);

/** Metal bent over a curve of [d, height], from e0 to e1, with standing seams. begin: a slanted edge instead of the first point. */
function bent(p: P2[], e0: number, e1: number, begin?: (e: number) => number): Parts {
  const last = p[p.length - 1][0], line = (e: number): P2[] => begin ? Array.from({ length: 13 }, (_, i) => { const d = begin(e) + (last - begin(e)) * (i / 12) ** 2; return [d, along(p, d)]; }) : p;
  const n = begin ? 8 : 1, pos: number[] = [], nor: number[] = [];
  const lines = Array.from({ length: n + 1 }, (_, i) => { const e = e0 + (e1 - e0) * i / n; return { e, l: line(e) }; });
  const slope = (l: P2[], j: number): P3 => { const a = l[Math.max(0, j - 1)], b = l[Math.min(l.length - 1, j + 1)], k = Math.hypot(b[0] - a[0], b[1] - a[1]), s = Math.sign(last - p[0][0]); return [0, s * (b[0] - a[0]) / k, -s * (b[1] - a[1]) / k]; };
  for (let i = 0; i < n; i++) for (let j = 1; j < lines[0].l.length; j++) {
    for (const [k, m] of [[i, j - 1], [i + 1, j - 1], [i + 1, j], [i, j - 1], [i + 1, j], [i, j]]) { const { e, l } = lines[k]; pos.push(X(e), l[m][1], Z(l[m][0])); nor.push(...slope(l, m)); }
  }
  const skin = (q: number[], v: number[], c: number) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v, 3)); return dye(g, c); };
  const rib: number[] = [], up: number[] = [];
  for (let e = e0 + .56; e < e1 - .2; e += .56) {
    const l = line(e);
    for (let j = 1; j < l.length; j++) for (const s of [-1, 1]) for (const [m, o] of [[j - 1, 0], [j, 0], [j, 1], [j - 1, 0], [j, 1], [j - 1, 1]]) { const n = slope(l, m); rib.push(X(e) + s * .028 * (1 - o), l[m][1] + n[1] * .05 * o, Z(l[m][0]) + n[2] * .05 * o); up.push(s * .8, n[1] * .6, n[2] * .6); }
  }
  return [skin(pos, nor, zincs), skin(rib, up, 0x6b757d)];
}
/** The dark metal strip on top of a slab. */
const cap = (p: P2[], e: number): Parts => p.slice(1).map((b, i) => { const a = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return dye(box(.36, .05, l + .03).rotateX(-Math.atan2(b[1] - a[1], b[0] - a[0])).translate(X(e), (a[1] + b[1]) / 2 + .02, Z((a[0] + b[0]) / 2)), seam); });

/** The curves of the roofs from the south to the north, measured from photographs of the west side. */
const sail = soft([[6.9, 10.86], [8.34, 10.45], [9.98, 9.77], [11.8, 8.67], [13.5, 7.38], [14.9, 6.05], [15.9, 4.92], [16.4, 4.1], [16.74, 3.3]], 2);
const nave = soft([[18, 3.3], [18.05, 5], [18.2, 5.8], [18.8, 7.2], [19.7, 8.15], [21.1, 8.75], [22.6, 9], [24.3, 9.05], [26.1, 8.9], [27.9, 8.7], [29.3, 8.5]], 2);
const cell = soft([[30.4, 3.4], [30.42, 4.4], [30.6, 5.2], [30.9, 5.95], [31.5, 6.7], [32.24, 7.3], [32.9, 7.65], [33.85, 7.8]], 2);
const choir = soft([[30.4, 3.4], [30.45, 4.2], [30.8, 5.1], [31.5, 6], [32.4, 6.6], [33.9, 6.9]], 2);
const slant = (e: number) => 18 + 3.6 * e / wide, flat = 4.78, skirt = -2.6;
const oblong = (a0: number, a1: number, y0: number, y1: number): P2[] => [[a0, y0], [a1, y0], [a1, y1], [a0, y1]];

/** A roof light: a leaning face with a framed window between two sides of zinc. panes: across, up, width, height as shares of the window, day and night colour. */
type Pane = [number, number, number, number, number, number];
interface Light { p: P2[]; foot: P2; e0: number; e1: number; north?: boolean; base: number; win: [number, number, number, number]; panes: Pane[]; open: boolean; frame?: number }

/** The seven lenses in the doors: middle, half width and height, turn, and how far the glass sits aside in its slanted hole. */
const LENSES: [number, number, number, number, number, number, number][] = [[1.38, 2.57, .115, .205, .2, -.035, 0], [2.71, 2.46, .11, .185, -.28, .022, .022], [2, 1.83, .145, .2, -.06, .04, .012], [.84, 1.37, .21, .125, .25, .022, .032], [2.36, 1.26, .24, .068, -.12, .012, .018], [3.39, .98, .235, .12, -.25, .024, .032], [1.25, .49, .1, .27, -.3, .042, .02]];
const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
/** The wall of narrow cedar boards with a small and a large door in it. */
function cedar(wood: Parts, zinc: Parts, glass: Parts, glow: Parts) {
  const D = south(1.5), n = 58, w = 3.8 / n, honey = 0xd8965a, list: Parameters<Side['tiles']>[0] = [];
  // Where a lens cuts the upright line at a: the lower and the upper end.
  const cut = ([e, h, p, q, turn]: number[], a: number): P2 => {
    const c = Math.cos(turn), s = Math.sin(turn), far = Math.hypot(p * c, q * s), u = Math.max(-far, Math.min(far, a - e)), A = (s / p) ** 2 + (c / q) ** 2, B = 2 * u * s * c * (1 / p ** 2 - 1 / q ** 2), C = u * u * ((c / p) ** 2 + (s / q) ** 2) - 1, r = Math.sqrt(Math.max(0, B * B - 4 * A * C));
    return [h + (-B - r) / 2 / A, h + (-B + r) / 2 / A];
  };
  for (let i = 0; i < n; i++) {
    const a = i * w, tone = shade(honey, .93 + .1 * luck(i) + (i % 11 === 4 ? -.07 : 0));
    for (const [l, r, c] of [[a, a + .004, shade(tone, .62)], [a + .004, a + w / 2, tone], [a + w / 2, a + w, tone]]) {
      let lo: P2 = [.0, .0];
      for (const o of LENSES.filter(([e, , p, q, t]) => { const f = Math.hypot(p * Math.cos(t), q * Math.sin(t)); return l < e + f && r > e - f; }).sort((x, y) => x[1] - y[1])) { const x = cut(o, l), y = cut(o, r); list.push([[l, lo[0]], [r, lo[1]], [r, y[0]], [l, x[0]], 0, c]); lo = [x[1], y[1]]; }
      list.push([[l, lo[0]], [r, lo[1]], [r, 3.36], [l, 3.36], 0, c]);
    }
  }
  wood.push(D.tiles(list), D.box(1.9, 1.68, 3.8, 3.36, -.13, .04, 0x3b2616));
  for (const [e, h, p, q, turn, de, dh] of LENSES) {
    const c = Math.cos(turn), s = Math.sin(turn), rim = (a: number, k: number, u: number, v: number): P2 => { const x = Math.cos(a) * p * k, y = Math.sin(a) * q * k; return [e + u + x * c - y * s, h + v + x * s + y * c]; }, pos: number[] = [];
    // A thin lip on the boards, then the slanted wood down to the glass.
    for (const [k0, z0, k1, z1, m] of [[1.07, .004, .985, .004, 0], [.985, .004, .8, -.095, 1]]) for (let i = 0; i < 22; i++) {
      const at = (j: number, k: number, z: number, m: number) => D.spot(...rim(tau * j / 22, k, de * m, dh * m), z), [x, y, v, u] = [at(i, k0, z0, 0), at(i + 1, k0, z0, 0), at(i + 1, k1, z1, m), at(i, k1, z1, m)];
      pos.push(...x, ...y, ...v, ...x, ...v, ...u);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); wood.push(dye(g, 0xd59a5f));
    const pane = (z: number, k: number) => D.put(dye(new THREE.CircleGeometry(1, 16).scale(p * .82, q * .82, 1).rotateZ(-turn).translate(-(e + de), h + dh, -z), k));
    glass.push(pane(-.09, 0x6f8288)); glow.push(pane(-.085, 0xffcf8e));
  }
  // The gaps around both doors, the copper along the foot, and the two hammered handles.
  for (const [a, y, b, v] of [[.46, 1.07, .012, 2.13], [1.72, 1.36, .012, 2.71], [3.73, 1.36, .012, 2.71], [1.09, 2.13, 1.27, .012], [2.725, 2.71, 2.01, .012]]) wood.push(D.box(a, y, b, v, .016, .03, 0x2e1c10));
  for (const [a, b] of [[0, .45], [.47, 1.71], [1.73, 3.72], [3.74, 3.8]]) wood.push(D.box((a + b) / 2, .12, b - a, .24, .012, .03, 0x7d4230));
  for (const s of [-1, 1]) zinc.push(D.put(block(.17, .19, .018, 0, 0, 0, 0x74604a).rotateZ(s * .42).rotateY(s * .5).translate(-1.72 + s * .16, 1.04, -.11)), D.box(1.72 - s * .1, 1.08, .13, .1, .07, .06, 0x8a5b41));
}

function chapel(stone: Parts, zinc: Parts, paint: Parts, glass: Parts, wood: Parts, glow: Parts) {
  const W = west(0), S = south(0), N = north(deep), E = east(wide);
  // The west side: three slabs with doors of glass between them.
  const c: P2[] = [[1.5, skirt], [1.5, 3.35], [0, 3.35], [0, flat], [5.2, flat], ...sail.map(([d, h]): P2 => [d, h + .02]), [16.74, skirt]];
  const small: P2[][] = [oblong(6.76, 7.68, 1.37, 2.3), oblong(8.65, 9, .56, 2.1), oblong(11.9, 13.3, 1.37, 2), oblong(11.15, 11.45, 4.35, 6.1)], big = oblong(23.3, 28.4, 3.55, 7.6);
  stone.push(W.slab(c, 0, .3, ochre, small), W.slab([[18, skirt], ...nave.map(([d, h]): P2 => [d, h + .02]), [29.3, skirt]], 0, .3, ochre, [big]),
    W.slab([[30.4, skirt], ...cell, [deep, 4.5], [deep, skirt]], 0, .3, ochre));
  zinc.push(...cap([[0, flat], [5.2, flat]], .15), ...cap(sail, .15), ...cap(nave.slice(1), .15), ...cap([...cell, [deep, 4.5]], .15), ...cap([[0, flat], [18, flat]], wide - .15), ...cap(nave.filter(([d]) => d > 21.5), wide - .15), ...cap([[29.3, 3.4], [deep, 3.4]], wide - .15));
  for (const [i, h] of small.entries()) {
    const [[a, y], , [b, v]] = h; glass.push(W.slab(h, -.2, .05, 0x51696b)); paint.push(W.box((a + b) / 2, y, b - a + .12, .05, .05, .3, cream));
    glow.push(W.wash(a, b, y, v, -.18, [0xffc46a, 0xffd9a0, 0xffb765, 0x7f9cff][i], [0xffe3ae, 0xffe9c4, 0xffe0a4, 0xb9c6ff][i]));
  }
  // The great clear window beside the altar has a blue field with a yellow pane.
  glass.push(W.slab(big, -.16, .06, 0x5f8683));
  for (const d of [23.33, 25.3, 27.4, 28.37]) zinc.push(W.box(d, 5.575, .09, 4.05, -.06, .14, 0x4d5a5c));
  for (const h of [3.58, 4.5, 5.9, 6.72, 7.57]) zinc.push(W.box(25.85, h, 5.1, h === 6.72 ? .05 : .09, -.06, .14, 0x4d5a5c));
  stone.push(W.box(25.85, 3.5, 5.3, .09, .07, .36, 0x9d8357));
  for (const [a, b, l, h, lo, hi] of [[23.4, 25.25, 4.55, 7.5, 0x4f7dff, 0x8fb0ff], [25.35, 27.35, 4.55, 7.5, 0x5f8bff, 0xa3bfff], [27.45, 28.3, 5.95, 7.5, 0xffb80f, 0xffd24a], [27.45, 28.3, 4.55, 5.85, 0x4f7dff, 0x86a8ff], [23.4, 28.3, 3.65, 4.45, 0x3f66d8, 0x5f86e8]])
    glow.push(W.wash(a, b, l, h, -.14, lo, hi));
  for (const [d, w] of [[17.37, 1.26], [29.85, 1.1]]) {
    const a = d - w / 2, b = d + w / 2;
    glass.push(west(.5).slab(oblong(a, b, .08, 2.95), 0, .05, 0x6f9b95)); glow.push(west(.5).wash(a, b, .1, 2.9, .02, 0xffcf8a, 0xffe9bd));
    // Jambs and a sill of stone, so that nobody looks past the glass into the empty house.
    for (const j of [a - .06, b + .06]) stone.push(W.box(j, .35, .16, 5.9, -.24, .42, 0xb08a52)); stone.push(W.box(d, -1.26, w + .1, 2.68, .02, .7, 0x9b8a68));
    paint.push(west(.45).box(d, 2.2, w, .07, .02, .08, 0x9aa39f), west(.45).box(a + .05, 1.5, .07, 3, .02, .08, 0x9aa39f), west(.45).box(b - .05, 1.5, .07, 3, .02, .08, 0x9aa39f), west(.4).box(a + .22, 1.15, .04, .5, .05, .04, 0xd3d8d6));
    zinc.push(prism([at(-.42, a - .06), at(-.42, b + .06), at(.7, b + .06), at(.7, a - .06)], 2.95, 3.2, 0x77828b, [at(-.3, a - .06), at(-.3, b + .06), at(.7, b + .06), at(.7, a - .06)]),
      prism([at(-.3, a - .06), at(-.3, b + .06), at(.7, b + .06), at(.7, a - .06)], 3.2, 3.5, zincs, [at(.5, a - .06), at(.5, b + .06), at(.7, b + .06), at(.7, a - .06)]), west(.66).slab(oblong(a, b, 3.2, flat), 0, .1, zincs));
  }
  // The seat along the foot of the walls.
  for (const [a, b] of [[1.5, 16.74], [18, 29.2], [30.5, deep]]) {
    stone.push(W.box((a + b) / 2, -.92, b - a, 2.72, .45, .45, 0xc2a271), W.box((a + b) / 2, .47, b - a + .04, .08, .5, .5, 0xb5a684));
    for (let d = a + 1.1; d < b; d += 1.1) zinc.push(W.box(d, .49, .035, .06, .51, .4, 0x6c5a3e));
  }
  stone.push(S.box(11.2, -1.1, 9.9, 3, .45, .45, 0xc2a271), S.box(11.2, .43, 9.95, .08, .5, .5, 0xb5a684));
  for (let e = 7.2; e < 16; e += 1.1) zinc.push(S.box(e, .45, .035, .06, .51, .4, 0x6c5a3e));

  // The south front. The long lintel hangs free over the corner with the doors.
  stone.push(S.slab([[6.25, skirt], [wide, skirt], [wide, flat], [6.72, flat], [6.72, 3.35], [6.25, 3.35]], 0, .3, ochre, [oblong(8.5, 9.1, .45, 3.42)]), S.box(3.35, 4.065, 6.7, 1.43, 0, .3, ochre),
    block(.3, 3.4, 1.5, X(.15), 5.05, Z(.75), ochre).scale(1, .42, 1).translate(0, 1.94, 0));
  paint.push(block(3.75, .06, 1.2, X(2.18), 3.36, Z(.9), 0xe2dccd));
  zinc.push(S.box(8, flat + .02, 16.02, .05, .02, .36, seam), S.box(6.71, 4.06, .03, 1.42, .006, .02, 0x5b4a30), S.box(9.1, 4.1, .03, 1.36, .006, .02, 0x5b4a30), S.box(15.86, 1.75, .28, .03, .006, .02, 0x5b4a30), S.box(15.72, .9, .03, 1.7, .006, .02, 0x5b4a30),
    W.box(5.2, 2.4, .03, 4.76, .006, .02, 0x5b4a30), W.box(24.6, 1.8, .03, 3.4, .006, .02, 0x6b5636), N.box(.42, 3.1, .035, 2.8, .006, .02, 0x4c3e2a), N.box(.21, 1.7, .42, .035, .006, .02, 0x4c3e2a));
  glass.push(S.slab(oblong(8.5, 9.1, .45, 3.42), -.18, .05, 0x3c4a4c), west(3.9).slab(oblong(.1, 1.5, .02, 3.33), 0, .05, 0x7aa7a1));
  paint.push(S.box(5.08, -.2, 2.44, .44, -.03, .14, 0x8c9894), west(3.9).box(.8, -.2, 1.6, .44, .04, .14, 0x8c9894), block(.12, 3.36, .16, X(3.85), 1.67, Z(1.52), 0xb9c4c2), S.box(5.05, .18, 2.36, .36, -.09, .06, 0xa9bdb8), S.box(4.36, 1.67, .07, 3.34, -.05, .09, 0xdfe4e2), S.box(3.9, 1.67, .05, 3.34, -.08, .06, 0xb9c4c2), S.box(6.23, 1.67, .05, 3.34, -.05, .09, 0xb9c4c2), S.box(5.3, 3.31, 1.9, .05, -.05, .09, 0xb9c4c2));
  // Behind it a cedar screen, a counter with flowers and a round lamp, in the half dark.
  const room = south(2.2);
  paint.push(room.box(5.1, 1.7, 2.6, 3.4, 0, .06, 0x2b2620), room.box(5.62, 1.45, .95, 2.9, .06, .05, 0x5b3d25), west(6.32).box(1.2, 1.7, 2.1, 3.4, 0, .05, 0x3a342b), block(2.4, .05, 2.1, X(5.1), .03, Z(1.2), 0x4a4640), room.box(4.85, .5, .7, 1, .5, .4, 0x6a4a2e));
  for (const e of [5.2, 5.44, 5.68, 5.92]) paint.push(room.box(e, 1.45, .02, 2.9, .075, .03, 0x33241a));
  paint.push(dye(new THREE.SphereGeometry(.17, 10, 7).translate(X(4.95), 2.35, Z(1.5)), 0xe9dcc2), dye(rod(.008, .008, .9, X(4.95), 2.5, Z(1.5), 4), 0x1d1c1a), ...plant(X(4.8), 1, Z(1.65), 3, { w: .22, h: .45, stems: 6, n: 5, r: .05, tones: [0x51703a, 0x456130], bloom: .045, every: 1, heads: [0xf2ede0], bark: 0x51703a }));
  glow.push(S.wash(8.5, 9.1, .45, 3.42, -.16, 0xffc57a, 0xffe6b4), west(3.88).wash(.12, 1.48, .1, 3.3, .02, 0xffce92, 0xffedc6));
  cedar(wood, zinc, glass, glow);
  glow.push(south(1.45).wash(.15, 3.8, 3.27, 3.33, 0, 0xffc478));
  // Boards that say when Mass is.
  for (const [e, d, a, k] of [[.6, -1.1, .3, 0xc0532d], [6.9, -1.4, -.2, 0xe9e8e2]]) for (const s of [-1, 1]) paint.push(block(.62, 1.02, .035, 0, 0, 0, k).rotateX(-s * .2).translate(0, .5, s * .13).rotateY(a).translate(X(e), 0, Z(d)), block(.5, .7, .01, 0, .06, s * .022, s > 0 ? 0x4f7484 : 0xf0efe9).rotateX(-s * .2).translate(0, .5, s * .13).rotateY(a).translate(X(e), 0, Z(d)));

  // East and north.
  stone.push(E.slab([[0, skirt], [0, flat], [21.6, flat], [21.6, along(nave, 21.6)], ...nave.filter(([d]) => d > 21.7), [29.3, 3.4], [deep, 3.4], [deep, skirt]], 0, .3, ochre, [oblong(24.6, 27.4, 3.4, 6.6), oblong(9, 9.5, 1, 3)]),
    N.slab([[0, skirt], [0, 4.5], [5.5, 4.5], [5.5, 3.4], [wide, 3.4], [wide, skirt]], 0, .3, ochre, [oblong(3.25, 3.85, 1, 2.05), oblong(11, 12.6, 1, 2.05)]));
  glass.push(E.slab(oblong(24.6, 27.4, 3.4, 6.6), -.16, .05, 0x66877f), E.slab(oblong(9, 9.5, 1, 3), -.18, .05, 0x4a5c5c), N.slab(oblong(3.25, 3.85, 1, 2.05), -.2, .05, 0x55696a), N.slab(oblong(11, 12.6, 1, 2.05), -.2, .05, 0x55696a));
  for (const d of [24.6, 26, 27.4]) zinc.push(E.box(d, 5, .08, 3.2, -.06, .12, 0x4d5a5c));
  zinc.push(E.box(26, 4.5, 2.8, .08, -.06, .12, 0x4d5a5c));
  glow.push(E.wash(24.65, 27.35, 4.55, 6.55, -.14, 0xffc030, 0xffdc6a), E.wash(24.65, 27.35, 3.45, 4.45, -.14, 0x2f55ff, 0x5577ff), E.wash(9, 9.5, 1, 3, -.16, 0xffc983, 0xffe5b5), N.wash(3.25, 3.85, 1, 2.05, -.18, 0xffc983, 0xffe5b5), N.wash(11, 12.6, 1, 2.05, -.18, 0xffc983, 0xffe5b5));
  // Ivy climbs the south end of the east wall.
  paint.push(leaves(760, (i, u) => {
    const v = u(.7548), h = u(.5698);
    return [[X(wide) - .03 - .07 * u(.81), -.9 + (5.5 - 3.1 * v ** 1.6 - .5 * Math.sin(9 * v)) * h, Z(.05 + 5.2 * v)], [-1, .45, .5 * Math.sin(i)], .1 + .07 * u(.37), [0x3f5a2c, 0x4d6a33, 0x34502a, 0x5b7a3b][i % 4]];
  }));
  // Bronze caps over the holes by which the slabs were lifted.
  const caps: [Side, P2[]][] = [[S, [[7.3, 3.2], [8.05, 3.2], [9.75, 3.2], [11.6, 3.2], [13.2, 3.2], [15.2, 3.2]]], [N, [[1.3, 2.6], [4, 2.6], [6.4, 2.6], [9, 2.6], [12.5, 2.6], [14.8, 2.6]]],
    [W, [[2.6, 2.9], [4.4, 2.9], [6.3, 5.6], [8.2, 9], [8.2, 5.6], [10.2, 2.6], [10.4, 8.2], [12.6, 6.3], [14.3, 5.2], [14.9, 2.6], [19.6, 6.9], [19.6, 4.4], [19.6, 2.2], [22, 7.9], [22.2, 5.2], [22.2, 2.2], [25.2, 8.3], [25.6, 2.6], [28.2, 8.1], [28.4, 2.6], [31.5, 2.9], [31.6, 5.6], [34.3, 2.9], [34.1, 6.3]]],
    [E, [[2, 3.2], [5, 3.2], [8, 3.2], [11, 3.2], [14, 3.2], [17, 3.2], [23, 7.4], [28.6, 7.2], [23, 3.2], [28.6, 3.2]]]];
  for (const [s, l] of caps) for (const [a, h] of l) zinc.push(s.put(dye(new THREE.SphereGeometry(1, 7, 3).scale(.055, .095, .05).translate((s === S || s === E ? -1 : 1) * a, h, 0), 0x6b4a36)));

  // Roofs. A pale flat one between the bottles.
  paint.push(block(15.5, .1, 22, 0, flat - .28, Z(11.2), 0xb9bdba), block(15.5, .1, 6.8, 0, 3.12, Z(32.4), 0xb9bdba));
  zinc.push(...bent(sail, .05, 3.5), ...bent(nave, .05, wide - .05, slant), ...bent(cell, .05, 5.5), ...bent(choir, 9, 14.4));
  // The wall under the edge of the nave roof runs aslant, so its top rises and falls with the curve.
  const cut = new Side([X(.3), 0, Z(slant(.3))], [15.7, 0, -3.53], [0, 1, 0], -1), run = Math.hypot(15.7, 3.53), brow: P2[] = [[0, 4.3], ...Array.from({ length: 13 }, (_, i): P2 => [run * i / 12, along(nave, slant(.3 + 15.7 * i / 12))]), [run, 4.3]];
  zinc.push(cut.slab(brow, 0, .12, 0x7f8a92), ...cut.clad(brow, 4.4), north(29.3).slab(oblong(.3, wide - .3, 3, 8.5), 0, .1, zincs), ...north(29.3).clad(oblong(.3, wide - .3, 3, 8.5), 3.3));
  glass.push(cut.slab(oblong(run - .95, run - .1, 5.3, 8.3), .03, .05, 0x6e9da6)); glow.push(cut.wash(run - .95, run - .1, 6.2, 8.3, .05, 0xffc433, 0xffdf78), cut.wash(run - .95, run - .1, 5.3, 6.15, .05, 0x2f55ff));
  for (const a of [run - 1, run - .06]) paint.push(cut.box(a, 6.8, .07, 3.1, .06, .1, 0xe4e7e6));
  for (const h of [5.27, 6.17, 8.33]) paint.push(cut.box(run - .53, h, 1, .07, .06, .1, h === 6.17 ? 0x39464a : 0xe4e7e6));

  const mist = 0xb4d3cd, pale = 0xc9d2d3;
  const all: Light[] = [
    { p: sail, foot: [5.1, flat], e0: .02, e1: 3.5, base: flat - .3, win: [.19, .72, .05, .88], frame: 0xb4bbbd, open: true, panes: [[0, 0, 1, .17, frost, 0xffd98a], [0, .17, 1, .49, frost, 0xffe5a8], [0, .66, 1, .34, frost, 0xffeebf]] },
    { p: soft([[7.2, 8.2], [8.5, 8.12], [10, 7.8], [11.5, 7.2], [13, 6.35], [14.2, 5.45], [15.2, 4.5]], 2), foot: [6.9, flat - .3], e0: 7.4, e1: 12.1, base: flat - .3, win: [.13, .88, .16, .85], open: false, panes: [[0, .29, .24, .71, mist, 0xffab66], [0, 0, .24, .29, 0x23584a, 0x1fae55], [.24, 0, .49, 1, mist, 0xffb877], [.73, 0, .27, 1, mist, 0xffab66]] },
    { p: [[17, 6.95], [18.4, 6.9], [21.4, 6.2]], foot: [16.7, flat - .3], e0: 11.2, e1: 15.65, base: flat - .3, win: [.02, .62, .1, .82], open: false, panes: [[0, .5, 1, .5, mist, 0xff9a35], [0, 0, .55, .5, mist, 0xff8a22], [.55, 0, .45, .5, 0x9c3b3f, 0x8a2dff]] },
    { p: cell.slice().reverse(), foot: [deep, 4.5], e0: .02, e1: 5.5, base: 3.2, north: true, win: [.16, .82, .14, .86], open: true, panes: [[0, 0, .38, .42, 0x4a3f55, 0xff7d14], [0, .42, .38, .58, pale, 0x9d6dff], [.38, 0, .62, .42, 0xc7c4c0, 0x8a5cf5], [.38, .42, .62, .58, pale, 0xa67bff]] },
    { p: choir.slice().reverse(), foot: [deep - .3, 3.4], e0: 9, e1: 14.4, base: 3.2, north: true, win: [.12, .88, .2, .84], open: false, panes: [[0, 0, .28, .55, 0xb98583, 0xff2f22], [0, .55, .28, .45, pale, 0x5fd868], [.28, 0, .72, 1, pale, 0x74e079]] },
  ];
  for (const { p, foot, e0, e1, north: n, base, win, panes, open, frame = 0xe8ebea } of all) {
    const w = e1 - e0, [d1, h1] = p[0], rise = Math.hypot(d1 - foot[0], h1 - foot[1]);
    const face = new Side([X(0), foot[1], Z(foot[0])], [n ? -1 : 1, 0, 0], [0, h1 - foot[1], d1 - foot[0]], n ? 1 : -1), whole = oblong(e0, e1, 0, rise);
    zinc.push(face.slab(whole, .1, .12, zincs), ...face.clad(whole, .02, .112, .95, w / 2.6), ...cap([[d1 - .05, h1], [d1 + .05, h1]], (e0 + e1) / 2).map((g) => g.scale(1, 1, 1)));
    if (!n || !open) zinc.push(...bent(p, e0, e1).slice(0, n ? 0 : undefined));
    // Both sides, or only the one to the east where a slab of concrete closes the other.
    const flank: P2[] = [[foot[0], base], [foot[0], foot[1]], ...p, [p[p.length - 1][0], base]];
    for (const s of open ? [east(e1)] : [east(e1), west(e0)]) zinc.push(s.slab(flank, 0, .08, 0x7c878f), ...s.clad(flank, base + .45));
    const a0 = e0 + w * win[0], a1 = e0 + w * win[1], y0 = rise * win[2], y1 = rise * win[3], ww = a1 - a0, hh = y1 - y0;
    for (const [a, y, b, h, day, dark] of panes) {
      const l = a0 + a * ww, r = l + b * ww, lo = y0 + y * hh, hi = lo + h * hh;
      paint.push(face.box((l + r) / 2, (lo + hi) / 2, r - l, hi - lo, .13, .04, day)); glow.push(face.wash(l + .02, r - .02, lo + .02, hi - .02, .14, dark, new THREE.Color(dark).lerp(new THREE.Color(0xffffff), .16).getHex()));
      if (a) paint.push(face.box(l, (lo + hi) / 2, .05, hi - lo, .15, .04, 0x2f3a3d)); if (y) paint.push(face.box((l + r) / 2, lo, r - l, .05, .15, .04, 0x2f3a3d));
    }
    for (const a of [a0, a1]) paint.push(face.box(a, (y0 + y1) / 2, .07, hh + .07, .17, .08, frame)); for (const y of [y0, y1]) paint.push(face.box((a0 + a1) / 2, y, ww + .07, .07, .17, .08, frame));
  }
  zinc.push(dye(bar([X(-.05), 4.5, Z(deep + .1)], [X(5.62), 4.5, Z(deep + .1)], .14, .14, 9), 0x5f6b70));
  // The thin cross.
  zinc.push(dye(rod(.028, .02, 2.05, X(2.95), 10.7, Z(7.2), 5), 0x4c5559), block(.78, .035, .035, X(2.95), 12.2, Z(7.2), 0x4c5559));
}

/** Feather grass: green blades below, thin stalks with golden plumes above them. */
function tuft(x: number, y: number, z: number, r: number, k: number, n: number, seed: number) {
  const pos: number[] = [], col: number[] = [], green = new THREE.Color(0x5f6d35), straw = new THREE.Color(0xb39a5c), gold = new THREE.Color(0xd9a868), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const u = (f: number) => ((i + 1 + seed * 71) * f) % 1, a = i * 2.39996 + seed, q = r * Math.sqrt(u(.618)), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, leaf = i % 3 === 0, h = k * (leaf ? .55 + .35 * u(.7548) : 1.1 + .62 * u(.7548)), lean = (leaf ? .5 : .16) * (.3 + q / r) * k;
    const lx = Math.cos(a) * lean, lz = Math.sin(a) * lean, wx = -Math.sin(a * 1.7), wz = Math.cos(a * 1.7), shade = .72 + .45 * u(.37);
    const at = (t: number, w: number): P3 => [px + lx * t * t + wx * w, y + h * t * (leaf ? 1.25 - .35 * t : 1), pz + lz * t * t + wz * w];
    const strip = (t0: number, w0: number, t1: number, w1: number, c0: THREE.Color, c1: THREE.Color) => { for (const [t, w, v] of [[t0, -w0, 0], [t0, w0, 0], [t1, w1, 1], [t0, -w0, 0], [t1, w1, 1], [t1, -w1, 1]]) { pos.push(...at(t, w)); c.copy(v ? c1 : c0).multiplyScalar(shade); col.push(c.r, c.g, c.b); } };
    if (leaf) { strip(0, .012, .55, .01, green, green); strip(.55, .01, 1, .001, green, straw); } else { strip(0, .005, .72, .004, green, straw); strip(.7, .003, .82, .021, straw, gold); strip(.82, .021, 1, .002, gold, gold); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => [0, .9, -.4][i % 3]), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
// The pool, the bell tower at its corner and the long bench.
const mid = [10.5, -12.6], tower = { w: 16.65, e: 18.45, n: -22.1, s: -24 };
function court(stone: Parts, zinc: Parts, paint: Parts, glow: Parts, reeds: Parts, haze: Patch[]) {
  const [e0, e1, n, s] = [4.65, 16.35, -3.6, -21.6], rim = 0xbcb4a0, wall = 0x9a978d;
  for (const [a, b, c, d] of [[e0, e1, n - .5, n], [e0, e1, s, s + .5], [e0, e0 + .5, s + .5, n - .5], [e1 - .5, e1, s + .5, n - .5]]) {
    const w = b - a, l = d - c, x = X((a + b) / 2), z = Z((c + d) / 2);
    stone.push(block(w - .08, 3, l - .08, x, -1.2, z, wall), block(w, .13, l, x, .355, z, rim));
    const long = Math.max(w, l), k = Math.round(long / 2.1);
    for (const u of row(k + 1, long).slice(1, -1)) stone.push(w > l ? block(.02, .135, l + .01, x + u, .357, z, 0x7d7667) : block(w + .01, .135, .02, x, .357, z + u, 0x7d7667));
  }
  // The rock and the square of tall grass.
  const rock = new THREE.IcosahedronGeometry(1, 3), p = rock.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (1 + .07 * Math.sin(4 * x + 2 * y + 1) * Math.cos(3 * z + 2 * y) + .03 * Math.sin(9 * z - 7 * x)) / (x ** 4 + y ** 4 + z ** 4) ** .25; p.setXYZ(i, x * k * (1.05 + .12 * z), Math.min(.4 + .1 * x + .03 * Math.sin(5 * z), y * .5 * k), z * k * (.52 + .09 * x)); }
  rock.deleteAttribute('normal'); rock.computeVertexNormals(); const rn = rock.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(rn, i).addScaledVector(w.fromBufferAttribute(p, i).normalize(), .9).normalize(); rn.setXYZ(i, v.x, v.y, v.z); }
  stone.push(dye(rock.rotateY(.35).translate(X(7.05), .4, Z(-17.4)), 0x57534c));
  const gx = X(13.7), gz = Z(-16.3);
  for (const t of [-1, 1]) paint.push(block(2.3, .42, .06, gx, .36, gz + t * 1.12, 0x33383a), block(.06, .42, 2.3, gx + t * 1.12, .36, gz, 0x33383a));
  stone.push(block(2.2, .3, 2.2, gx, .37, gz, 0x7a7467));
  reeds.push(...[[-.45, .4], [.5, .35], [.05, -.5]].map(([x, z], i) => tuft(gx + x, .5, gz + z, .5, 1, 150, i)));
  // Pots where the plaza ends.
  for (const [e, d, i] of [[10, -.75, 3], [10, -1.8, 4], [10, -2.85, 5], [10.3, -22.3, 6], [10.3, -23.3, 7]]) { stone.push(lathe([[.3, -.4], [.33, .1], [.42, .6], [.37, .6], [.35, .5], [0, .5]], 0x8e8b82, 14).translate(X(e), 0, Z(d))); reeds.push(tuft(X(e), .48, Z(d), .3, .5, 46, i)); }

  // The wall towards the parking lot, and the short one that catches the tower.
  stone.push(block(.3, 3.7, 20.1, X(18.2), -.75, Z(-12.05), wall), block(3.45, 3.7, .3, X(14.95), -.75, Z(-23.75), wall), block(6.7, 2.62, .3, X(13.35), -1.29, Z(-23.86), wall));
  for (const d of [-6.5, -11, -15.5, -20]) stone.push(block(.31, 1.5, .02, X(18.2), .36, Z(d), 0x6f6d66));
  // Ten steps along the east wall down to the parking lot.
  for (let i = 0; i < 10; i++) stone.push(block(1.95, 1.5, .43, X(17.08), -.75 - .16 * (i + .06), Z(.2 + i * .4), i % 2 ? 0xa29f95 : 0xaaa79c));
  const down = (d: number, y: number): P3 => [X(18.2), y - .4 * Math.max(0, d), Z(d)];
  stone.push(dye(new THREE.ExtrudeGeometry(new THREE.Shape([[2, 1.1], [0, 1.1], [-4.25, -.6], [-4.25, -3.4], [2, -3.4]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: .3, bevelEnabled: false }).rotateY(pi / 2).translate(X(18.35), 0, Z(0)), wall));
  zinc.push(dye(bar(down(-.3, 1.4), down(4.2, 1.28), .024, .024, 6), 0x4a5256)); for (const d of [-.25, 2, 4.1]) zinc.push(dye(bar(down(d, .2), down(d, 1.29), .02, .02, 5), 0x4a5256));
  // The bench of slats: thirteen metres long.
  const bx = X(18.05), bz = Z(-9.8), len = 13;
  for (let i = 0; i < 6; i++) paint.push(block(.075, .045, len, bx + .16 + i * .095, .47 - .012 * i * (5 - i), bz, i % 2 ? 0x8a7350 : 0x957d59));
  for (let i = 0; i < 5; i++) paint.push(block(.04, .078, len, bx + .1 - .015 * i, .56 + i * .1, bz, i % 2 ? 0x8f7855 : 0x826b49));
  for (const u of row(9, len - 1)) paint.push(block(.62, .06, .05, bx + .32, .42, bz + u, iron), block(.05, .62, .05, bx + .07, .74, bz + u, iron), block(.06, 1, .05, bx + .12, -.06, bz + u, iron));
  // Lamps low under the bench, and the black crook lamps along the mall.
  const long = [-len / 2 + .3, -len / 2 + 1.8, len / 2 - 1.8, len / 2 - .3];
  for (let i = 0; i < 3; i++) {
    const a = bz + long[i], b = bz + long[i + 1], u = i ? 1 : 0, v = i < 2 ? 1 : 0;
    haze.push([[[bx + .07, .36, a], [bx + .07, .36, b], [bx + .07, .03, b], [bx + .07, .03, a]], 0xffd9a0, [.75 * u, .75 * v, .12 * v, .12 * u]], [[[bx + .07, .042, a], [bx + .07, .042, b], [bx + .62, .042, b], [bx + .62, .042, a]], 0xe0a765, [.6 * u, .6 * v, .42 * v, .42 * u]],
      [[[bx + .62, .042, a], [bx + .62, .042, b], [bx + 1.65, .042, b], [bx + 1.65, .042, a]], 0xe0a765, [.42 * u, .42 * v, 0, 0]]);
  }
  for (const d of [13, -2.5, -19]) {
    const x = X(-6.6), z = Z(d); paint.push(dye(rod(.13, .1, 4, x, -1, z, 8), iron), dye(rod(.075, .055, 4.4, x, 0, z, 7), iron), dye(new THREE.TorusGeometry(.34, .035, 5, 10, pi).translate(x - .34, 4.4, z), iron), lathe([[.05, 4.4], [.09, 4.22], [.24, 4.06], [.27, 3.9], [.2, 3.9]], iron, 10).translate(x - .68, 0, z));
    glow.push(dye(new THREE.SphereGeometry(.17, 8, 6).translate(x - .68, 3.9, z), 0xffe2a8));
  }

  // The tower: two walls of zinc in a corner. The southern one bends over the bells, and a fin and a shelf make a cross when you come from the mall.
  const o = tower, hood = soft([[o.s, 13.2], [o.s + .1, 13.8], [o.s + .35, 14.35], [o.s + .8, 14.9], [o.s + 1.4, 15.35], [o.s + 2.2, 15.85]]), inner = soft([[o.s + 2.36, 15.6], [o.s + 1.55, 15.08], [o.s + 1, 14.66], [o.s + .6, 14.15], [o.s + .38, 13.65], [o.s + .3, 13.2]]);
  const T = west(o.w), grey = 0x8d969a, dim = 0x838d92;
  zinc.push(T.slab([[o.s, skirt], ...hood, ...inner, [o.s + .3, skirt]], 0, o.e - o.w, grey), west(o.e - .3).slab([[o.n, skirt], [o.n, 15.35], [o.s + 1.55, 15.08], [o.s + 1, 14.66], [o.s + .6, 14.15], [o.s + .38, 13.65], [o.s + .3, 13.2], [o.s + .3, skirt]], 0, .3, dim));
  const joints: [Side, number, number, number][] = [[south(o.s), o.w, o.e, 13.2], [north(o.s + .3), o.w, o.e - .3, 13.2], [east(o.e), o.s, o.n, 15], [west(o.e - .3), o.s + .3, o.n, 15], [T, o.s, o.s + .3, 13.2], [north(o.n), o.e - .3, o.e, 15]];
  for (const [side, a, b, h] of joints) for (let y = 1.2; y < h; y += 1.42) zinc.push(side.box((a + b) / 2, y, b - a, .022, .008, .012, seam));
  for (const [side, a] of [[south(o.s), o.e - .33], [east(o.e), o.s + .33]] as [Side, number][]) zinc.push(side.box(a, 6.6, .02, 13.2, .008, .012, seam));
  for (let i = 3; i < hood.length - 1; i += 4) zinc.push(block(o.e - o.w + .01, .02, .02, X((o.w + o.e) / 2), hood[i][1], Z(hood[i][0]), seam));
  const fin = o.s + 1.32;
  zinc.push(south(fin).box(17.1, 12.2, .8, 4.9, 0, .14, 0x939ca0), west(17.45).box((fin + o.s + .3) / 2 + .07, 10.45, fin - o.s - .16, 1.4, 0, .1, 0x9aa3a6), block(1.62, .13, 1.15, X(17.34), 13.3, Z(fin + .07), 0x9aa3a6),
    prism([at(o.e - .3, o.n - .1), at(o.w + .1, o.s + .3), at(o.e - .3, o.s + .3)], 2.35, 3.1, 0x969fa2), dye(rod(.022, .022, 6.7, X(17.9), 3.1, Z(o.s + .5), 5), 0xcfc8b2));
}
/** Two bronze bells with their wheels, hung on one point each. */
function bells() {
  const p: Parts = [lathe([[.0, .02], [.07, .02], [.1, -.05], [.16, -.12], [.19, -.35], [.24, -.52], [.33, -.66], [.35, -.68], [.31, -.68], [.22, -.5]], 0x6f7f6b, 20), dye(rod(.035, .05, .16, 0, -.76, 0, 7), 0x2c2c28), block(.86, .07, .09, 0, .05, 0, 0x2b2f30),
    dye(new THREE.TorusGeometry(.4, .025, 5, 20).rotateY(pi / 2).translate(.33, .02, 0), 0x2b2f30), block(.03, .78, .03, .36, .02, 0, 0x2b2f30), block(.03, .03, .78, .36, .02, 0, 0x2b2f30)];
  const one = made([join(p).rotateY(pi / 2)], 'copper'), o = new THREE.InstancedMesh(one.geometry, one.material, 2); o.castShadow = true; o.name = 'bells'; ring(o, 0); return o;
}
const swing = new THREE.Matrix4(), size = new THREE.Vector3(), spot = new THREE.Vector3(), spin = new THREE.Quaternion(), axis = new THREE.Vector3(0, 0, 1);
function ring(o: THREE.InstancedMesh, time: number) {
  // Rung for a quarter of a minute, every two minutes.
  const t = time % 120, loud = Math.max(0, Math.min(1, t / 3, (17 - t) / 6));
  for (const i of [0, 1]) o.setMatrixAt(i, swing.compose(spot.set(X(17.12), [12.75, 11.75][i], Z(tower.s + .82)), spin.setFromAxisAngle(axis, .42 * loud * Math.sin(t * [3.5, 3.1][i])), size.setScalar([.82, 1][i])));
  o.instanceMatrix.needsUpdate = true;
}
/** Still water, as calm as the game has it. */
function pond() {
  const g = new THREE.PlaneGeometry(10.8, 17.1, 6, 9).rotateX(-pi / 2).translate(X(mid[0]), .335, Z(mid[1])), n = g.attributes.position.count, tint = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) tint.set([.17, .22, .22, .25], i * 4);
  g.setAttribute('tint', new THREE.BufferAttribute(tint, 4)); g.setAttribute('grid', new THREE.BufferAttribute(new Float32Array(n * 2).fill(99), 2));
  const m = waterMaterial(), compile = m.onBeforeCompile;
  m.customProgramCacheKey = () => 'chapel pool';
  m.onBeforeCompile = (s, r) => { compile.call(m, s, r); s.fragmentShader = '#ifndef USE_FOG\nconst vec3 fogColor = vec3(.34, .43, .51);\n#endif\n' + s.fragmentShader; };
  return new THREE.Mesh(g, m);
}
/** Paving that follows the ground as far as one can ride, and is level behind the pool. */
const paved: [number, number, number, number][] = [[.05, 4, 0, 1.6], [-.1, 4.7, -24, 0], [3.9, 18.1, 0, .12], [4.7, 18.1, -3.65, 0], [16.3, 18.1, -21.6, -3.65], [4.7, 18.1, -24, -21.55]];
/** A square of eight courses of pavers, 2.4 metres wide. */
function pavers(tone: number) {
  const canvas = document.createElement('canvas'), n = 512; canvas.width = canvas.height = n;
  const c = canvas.getContext('2d')!; c.fillStyle = '#232527'; c.fillRect(0, 0, n, n);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) for (const x of [i * 128 + (j % 2) * 64 - 0, ...(i === 3 && j % 2 ? [-64] : [])]) { const k = tone + ((i * 37 + j * 53) % 17) - 8; c.fillStyle = `rgb(${k},${k + 2},${k + 4})`; c.fillRect(x + 1.5, j * 64 + 1.5, 125, 61); }
  for (let i = 0; i < 900; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; c.fillRect((i * 197.3) % n, (i * 91.7) % n, 2 + i % 4, 2 + i % 3); }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: .9 });
}
/** Flat pieces [x0, x1, z0, z1] in one mesh, laid out with the pavers above. */
function lay(all: [number, number, number, number][], y: number, tone: number) {
  const g = join(all.map(([a, b, c, d]) => new THREE.PlaneGeometry(b - a, d - c, Math.max(1, Math.round((b - a) / 1.7)), Math.max(1, Math.round((d - c) / 1.7))).rotateX(-pi / 2).translate((a + b) / 2, y, (c + d) / 2))), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2.4, p.getZ(i) / 2.4);
  const o = new THREE.Mesh(g, pavers(tone)); o.receiveShadow = true; o.name = 'floor'; return o;
}
/** Plain letters cut into a wall. */
function words(text: string, w: number, h: number, colour: string) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 64;
  const c = canvas.getContext('2d')!; c.font = '600 54px Georgia'; c.fillStyle = colour; c.textAlign = 'center'; c.fillText(text, 512, 51, 1010);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: .6 }));
}
/** Two mallards, a drake and a duck, on the pool. */
function ducks() {
  const egg = (x: number, y: number, z: number, a: number, b: number, c: number, k: number) => dye(new THREE.SphereGeometry(1, 9, 6).scale(a, b, c).translate(x, y, z), k);
  const one = (body: number, breast: number, head: number, ring_: number): Parts => [egg(0, .05, 0, .1, .075, .19, body), egg(0, .06, -.12, .085, .075, .09, breast), dye(bar([0, .08, .14], [0, .13, .27], .05, .008, 6), 0xd8d2c2), dye(bar([0, .1, -.15], [0, .2, -.19], .035, .035, 7), ring_), egg(0, .235, -.2, .044, .046, .058, head), dye(box(.036, .014, .06), 0xc9a23a).translate(0, .225, -.27)];
  const o = made([...one(0x9b9a94, 0x6a4433, 0x1f5a3c, 0xe8e6de), ...one(0x8a6f4d, 0x8f7550, 0x7b6345, 0x7b6345).map((g) => g.rotateY(-.25).translate(.42, -.004, .5))], 'paint');
  o.name = 'ducks'; paddle(o, 0); return o;
}
function paddle(o: THREE.Object3D, time: number) {
  // A slow round that keeps clear of the rock and the grass.
  const at = (t: number): P2 => [X(9.6 + 2.7 * Math.sin(t) + .5 * Math.sin(3 * t)), Z(-9 + 3.4 * Math.cos(t))], t = time * .045, [x, z] = at(t), [u, v] = at(t + .01);
  o.position.set(x, .335 + .006 * Math.sin(time * 2), z); o.rotation.y = Math.atan2(x - u, z - v);
}
/** The part of a flat piece on the good side of a line. */
function cut(p: number[][], side: (a: number[]) => number) {
  const q: number[][] = [];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], u = side(a), v = side(b); if (u >= 0) q.push(a); if (u >= 0 !== v >= 0) q.push(a.map((k, j) => k + (b[j] - k) * u / (u - v))); });
  return q;
}
/** What stands around the pool shows in it upside down. The large flat pieces are thrown onto the water as seen from the camera: [e, height, d], the side they are seen from, and their colours by day and by night. Later ones lie a hair higher and are drawn first, so nothing shines through them. */
function mirror() {
  const top = .34, basin = [5.2, 15.8, -21.05, -4.15], all: { p: number[][]; n: P2; y: number; day: THREE.Color; dark: THREE.Color }[] = []; let level = top;
  const add = (p: number[][], n: P2, day: number, dark: number) => {
    // In rows, so that the edges can waver.
    level += .0005;
    for (let y = top; y < Math.max(...p.map((a) => a[1])); y += .5) { const q = cut(cut(p, (a) => a[1] - y), (a) => y + .5 - a[1]); if (q.length > 2) all.unshift({ p: q, n, y: level, day: new THREE.Color(day), dark: new THREE.Color(dark) }); }
  };
  const front = (a0: number, a1: number, y0: number, y1: number, day: number, dark: number, d = 0, n = -1) => add([[a0, y0, d], [a1, y0, d], [a1, y1, d], [a0, y1, d]], [0, n], day, dark);
  const flank = (e: number, p: P2[], day: number, dark: number, n = 1) => add(p.map(([d, y]) => [e, y, d]), [n, 0], day, dark);
  const bottle = (p: P2[], foot: P2, e0: number, e1: number, [l, r, lo, hi]: number[], bars: number[]) => {
    const [d1, h1] = p[0], face = (a0: number, a1: number, s0: number, s1: number, day: number, dark: number) => add([[a0, s0], [a1, s0], [a1, s1], [a0, s1]].map(([a, s]) => [a, foot[1] + (h1 - foot[1]) * s, foot[0] + (d1 - foot[0]) * s]), [0, -1], day, dark), w = e1 - e0;
    flank(e1, [[foot[0], 4.4], foot, ...p, [p[p.length - 1][0], 4.4]], 0x59626a, 0x0b0c10); face(e0, e1, 0, 1, 0x727c84, 0x101116); face(e0 + w * l, e0 + w * r, lo, hi, 0x9fcbc3, 0xffe2a4);
    for (const b of bars) face(e0 + w * (l + (r - l) * b) - .03, e0 + w * (l + (r - l) * b) + .03, lo, hi, 0x59666a, 0x40301c);
  };
  bottle([[7.2, 8.2], [8.5, 8.12], [10, 7.8], [11.5, 7.2], [13, 6.35], [15.2, 4.5]], [6.9, 4.48], 7.4, 12.1, [.13, .88, .16, .85], [.24, .73]);
  bottle(sail.filter((_, i) => i % 2 === 0), [5.1, flat], .02, 3.5, [.19, .72, .05, .88], []);
  front(0, wide, 0, flat, 0xb98f52, 0x2c1a0b); front(0, wide, 4.72, flat + .05, 0x4d555b, 0x08080a); front(6.3, wide, 0, .47, 0xa08a62, 0x24170c);
  front(.1, 3.9, 0, 3.33, 0xb8793f, 0xc9843c); front(.1, 3.8, 0, .24, 0x74402c, 0x5c2f1c); front(3.95, 6.25, .3, 3.33, 0x2b302e, 0xffe6b8); front(4.32, 4.4, .3, 3.33, 0xc9cfcc, 0x7c6a50); front(8.5, 9.1, .45, 3.42, 0x2e3a3b, 0xffd08a);
  for (const [e, h, w, t] of LENSES) add([[-1, 0], [-.6, .8], [.6, .8], [1, 0], [.6, -.8], [-.6, -.8]].map(([a, b]) => [e + a * w, h + b * t, 0]), [0, -1], 0x1b1e1e, 0xffc98a);
  // The wall behind the bench, and the tower: two walls in a corner with the bent top.
  const { w, e, n, s } = tower, hood: P2[] = [[s, 13.2], [s + .35, 14.35], [s + 1.4, 15.35], [s + 2.2, 15.85]], under: P2[] = [[s + .3, 13.2], [s + .6, 14.15], [s + 1.55, 15.08], [s + 2.36, 15.6]];
  flank(18.05, [[s, 0], [-2, 0], [-2, 1.1], [s, 1.1]], 0x77756d, 0x14100c, -1); flank(18, [[-16.3, .45], [-3.3, .45], [-3.3, 1], [-16.3, 1]], 0x6a563a, 0x241808, -1);
  front(w, e, 0, 13.2, 0x6c757a, 0x0e1014, s + .3, 1);
  for (let i = 1; i < 4; i++) add([[w, under[i - 1][1], under[i - 1][0]], [e, under[i - 1][1], under[i - 1][0]], [e, under[i][1], under[i][0]], [w, under[i][1], under[i][0]]], [0, 1], 0x4b5256, 0x0a0b0e);
  flank(e - .3, [[s + .3, 0], [n, 0], [n, 15.35], [s + 1.55, 15.08], [s + .6, 14.15], [s + .3, 13.2]], 0x7e888d, 0x111318, -1);
  front(16.7, 17.5, 9.75, 14.65, 0x7a8387, 0x101216, s + 1.46, 1); flank(16.7, [[s, 13.24], [s + 1.9, 13.24], [s + 1.9, 13.37], [s, 13.37]], 0x8d969a, 0x121418, -1);
  flank(w, [[s, 0], [s + .3, 0], [s + .3, 13.2], [s, 13.2]], 0x949da1, 0x14161b, -1);
  for (let i = 1; i < 4; i++) flank(w, [hood[i - 1], under[i - 1], under[i], hood[i]], 0x949da1, 0x14161b, -1);
  // The rock and the grass in its box.
  for (const k of [-1, 1]) {
    add([[5.92, top], [8.2, top], [8.16, .68], [7.9, .86], [6.4, .78], [5.96, .62]].map(([a, y]) => [a, y, -17.4]), [0, k], 0x37352f, 0x0d0b09);
    for (let i = 0; i < 26; i++) { const a = 12.72 + i * .077, y = 1.6 + .55 * ((i * .618) % 1); add([[a - .022, .5, -16.3], [a + .022, .5, -16.3], [a + .07 * Math.sin(i * 9), y, -16.3]], [0, k], [0x6f6238, 0x7f683f, 0x565a30][i % 3], 0x0f0c08); }
    front(12.55, 14.85, top, .57, 0x2b3032, 0x07080a, -16.3 + k * 1.15, k); flank(13.7 + k * 1.15, [[-17.45, top], [-15.15, top], [-15.15, .57], [-17.45, .57]], 0x2b3032, 0x07080a, k);
  }
  const seen: number[] = [], sides = [(b: number[]) => b[0] - basin[0], (b: number[]) => basin[1] - b[0], (b: number[]) => b[1] - basin[2], (b: number[]) => basin[3] - b[1]];
  const most = 6000, g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(most * 3), 3).setUsage(THREE.DynamicDrawUsage), col = new THREE.BufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage), eye = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < most; i++) pos.setXYZ(i, X(mid[0]), top, Z(mid[1]));
  g.setAttribute('position', pos); g.setAttribute('color', col); g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(X(mid[0]), top, Z(mid[1])), 11);
  const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -30 }));
  o.name = 'mirror'; o.userData = { time: 0, night: 0 };
  o.onBeforeRender = (_r, _s, camera) => {
    o.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld)); const { time, night } = o.userData, e = wide / 2 - eye.x, d = eye.z + deep / 2, up = eye.y - top; let k = 0;
    if (up > .1) for (const a of all) {
      const [x0, , z0] = a.p[0]; if ((e - x0) * a.n[0] + (d - z0) * a.n[1] <= 0) continue;
      // Most pieces fall wholly beside the basin or wholly into it. Only the others have to be cut.
      let beside = 15, some = 0;
      a.p.forEach(([x, y, z], i) => {
        const t = up / (up + y - top), v = d + (z - d) * t, u0 = e + (x - e) * t, u = u0 + .016 * Math.sin(v * 3.7 + time * 1.3) + .007 * Math.sin(v * 8 - u0 * 2 - time * 2.1), m = (u < basin[0] ? 1 : 0) | (u > basin[1] ? 2 : 0) | (v < basin[2] ? 4 : 0) | (v > basin[3] ? 8 : 0);
        seen[i * 2] = u; seen[i * 2 + 1] = v; beside &= m; some |= m;
      });
      if (beside) continue;
      let n = a.p.length;
      if (some) {
        let q: number[][] = a.p.map((_, i) => [seen[i * 2], seen[i * 2 + 1]]);
        sides.forEach((side, i) => { if (some & 1 << i) q = cut(q, side); });
        n = q.length; q.forEach(([u, v], i) => { seen[i * 2] = u; seen[i * 2 + 1] = v; });
      }
      if (n < 3 || k + n * 3 > most) continue;
      c.copy(a.day).lerp(a.dark, night).multiplyScalar(1 - .15 * night);
      for (let i = 2; i < n; i++) for (let j = 0; j < 3; j++) { const m = j ? i - 2 + j : 0, u = seen[m * 2], v = seen[m * 2 + 1]; pos.setXYZ(k, X(u), a.y, Z(v)); col.setXYZW(k++, c.r, c.g, c.b, .06 + .8 * (1 - up / Math.hypot(up, e - u, d - v)) ** 4); }
    }
    g.setDrawRange(0, k); pos.needsUpdate = col.needsUpdate = true;
  };
  return o;
}
function ignatius() {
  const stone: Parts = [], zinc: Parts = [], paint: Parts = [], glass: Parts = [], glow: Parts = [], reeds: Parts = [], haze: Patch[] = [];
  chapel(stone, zinc, paint, glass, paint, glow); court(stone, zinc, paint, glow, reeds, haze);
  // Lamps in the ceiling before the doors light the wood and the paving.
  const D = south(1.5), lit = (e: number, d: number): P3 => [X(e), .045, Z(d)];
  haze.push(...halo(south(2.2), [3.92, 6.28, 0, 3.35], .1, [4.95, 2.35], 1.9, 0xd98f45, .52), ...halo(west(6.32), [.15, 2.15, 0, 3.35], .06, [1.5, 2.35], 1.9, 0xd98f45, .5), ...halo(south(1.69), [4.5, 5.2, .05, 1], .02, [4.95, 1.6], 1.2, 0xc27a38, .7, 2, 3)); glow.push(dye(new THREE.SphereGeometry(.175, 10, 7).translate(X(4.95), 2.35, Z(1.5)), 0xfff2d0));
  haze.push([[D.spot(.05, 3.3, .03), D.spot(3.75, 3.3, .03), D.spot(3.75, 0, .03), D.spot(.05, 0, .03)], 0xb8621f, [.62, .62, .3, .3]], [[lit(.3, 1.4), lit(6.2, 1.4), lit(5.8, -1), lit(.3, -1)], 0x9a5f28, [.5, .5, .28, .28]], [[lit(.3, -1), lit(5.8, -1), lit(4.9, -3.4), lit(-.4, -3.4)], 0x9a5f28, [.28, .28, 0, 0]]);
  // Nothing but a dark floor within.
  paint.push(block(15.3, .05, 30, X(8), .0, Z(19), 0x24211e));
  const grass = made(reeds, 'grass'), night = shining(glow, haze);
  const name = words('CHAPEL OF ST. IGNATIUS', 3.9, .24, '#5d4a33'); name.rotation.y = pi / 2; name.position.set(X(4.625), .1, Z(-19.2));
  for (const o of [grass, name]) o.castShadow = false;
  name.name = 'name'; grass.name = 'grass';
  const slabs = made(stone, 'stone'); slabs.name = 'slabs';
  const site = group(slabs, made(zinc, 'copper'), made(paint, 'paint'), made(glass, 'glass'), pond(), night, grass, bells(), lay(paved.map(([a, b, c, d]) => [X(b), X(a), Z(c), Z(d)]), .03, 62), name, ducks(), mirror());
  site.name = 'site';
  return group(site);
}
function evening(o: THREE.Object3D, time: number, night: number) {
  glowing(o, night); flood(o.getObjectByName('slabs')!, night, 0xffb870, .032, 5);
  ring(o.getObjectByName('bells') as THREE.InstancedMesh, time); paddle(o.getObjectByName('ducks')!, time); Object.assign(o.getObjectByName('mirror')!.userData, { time, night });
  // The grass leans in the wind, from its foot up.
  const g = o.getObjectByName('grass')!, k = .018 * Math.sin(time * 1.3) + .012 * Math.sin(time * 2.9 + 1);
  g.matrixAutoUpdate = false; g.matrix.set(1, k, 0, -k * .5, 0, 1, 0, 0, 0, k * .6, 1, -k * .3, 0, 0, 0, 1); g.matrixWorldNeedsUpdate = true;
}
/** The plaza stands level with the mall to its west. The paving follows the ground there, and is flat where the ground drops behind the pool. */
function settle(o: THREE.Object3D, land: (x: number, z: number) => number | null) {
  const { x, y, z } = o.position, ground = (e: number, d: number) => { const h = land(x - X(e), z - Z(d)); return h === null ? null : h - y; }, near = [ground(-2, -2), ground(-2, 5), ground(2, -2.5)].filter((h): h is number => h !== null);
  if (!near.length) return;
  const site = o.children[0], lift = near.reduce((a, b) => a + b) / near.length; site.position.y = lift;
  const g = (o.getObjectByName('floor') as THREE.Mesh).geometry, p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const e = wide / 2 - p.getX(i), h = ground(e, p.getZ(i) + deep / 2), k = Math.min(1, Math.max(0, (e - 8) / 2)); p.setY(i, .03 + (h === null ? 0 : (h - lift) * (1 - k))); }
  p.needsUpdate = true; g.computeBoundingSphere();
}
/** Small things are left out from afar. */
const nearby = (names: string[], reach: number) => (o: THREE.Object3D, _t: number, _n: number, x: number, z: number) => { const near = Math.hypot(x, z) < reach; for (const n of names) o.getObjectByName(n)!.visible = near; return false; };

// St. Mark's Cathedral, "the holy box" of 1931. It was to become a great church with a nave and a tower. The money ran out, and only the crossing was ever built.
// Measured from four free photographs taken from different sides, on the outline of the open map. x runs to the south, z to the west, y is up from the terrace before the doors.
const lime = 0xd8c8a6, grey = 0xcfccc7, blush = 0xcbb59c, bronze = 0x2a2725, brown = 0x44322a, tin = 0x8d8779, deepest = -13;
const F = (z: number) => new Side([0, 0, z], [1, 0, 0], [0, 1, 0], 1), B = (z: number) => new Side([0, 0, z], [-1, 0, 0], [0, 1, 0], -1), L = (x: number) => new Side([x, 0, 0], [0, 0, 1], [0, 1, 0], 1), R = (x: number) => new Side([x, 0, 0], [0, 0, -1], [0, 1, 0], -1);
/** A pointed arch around x: w wide, from y up, its curves begin at s and meet at h. */
function ogive(x: number, w: number, y: number, s: number, h: number, n = 7): P2[] {
  const a = w / 2, r = h - s, q = (a * a + r * r) / 2 / a, end = Math.acos((a - q) / q), half = Array.from({ length: n + 1 }, (_, i): P2 => { const t = pi + (end - pi) * i / n; return [q - a + q * Math.cos(t), s + q * Math.sin(t)]; });
  return [[x - a, y], ...half.map(([u, v]): P2 => [x + u, v]), ...half.slice(0, -1).reverse().map(([u, v]): P2 => [x - u, v]), [x + a, y]];
}
/** The band of stone around such an arch, t wide. */
const hood = (x: number, w: number, y: number, s: number, h: number, t: number): P2[] => [...ogive(x, w + 2 * t, y, s, h + 1.3 * t), ...ogive(x, w, y, s, h).reverse()];
/** Points to both sides of a middle line, from half of them. */
const twin = (p: P2[], x = 0): P2[] => [...p.map(([a, y]): P2 => [x - a, y]), ...p.slice().reverse().filter(([a]) => a).map(([a, y]): P2 => [x + a, y])];

interface Yard { stone: Parts; metal: Parts; glass: Parts; glow: Parts; haze: Patch[]; deco: Parts }
const SKY = [0x6a9cc2, 0x5a8cb8, 0x7fb0c8, 0x4f7fa8, 0x79a7a6, 0x8fb79a, 0xb9b77c, 0x5f8f9c], LIT = [0xffd08a, 0xf2b563, 0xffdfa8, 0xc9d6b0, 0x9fc0d8, 0xe8a24f, 0xffc878, 0xd8c48a];
/** Glass in small panes behind an opening, each with a colour of its own, and the bars before it. nx, ny: how many. at: the heights of the strong bars. */
function panes(y: Yard, side: Side, a0: number, a1: number, y0: number, y1: number, nx: number, ny: number, deep: number, at: number[], seed: number, day = SKY, dark = LIT, bars = bronze) {
  const w = (a1 - a0) / nx, h = (y1 - y0) / ny, one: Parameters<Side['tiles']>[0] = [], two: typeof one = [], net: typeof one = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const a = a0 + i * w, b = y0 + j * h, k = luck(i + 31 * j, seed), p: [P2, P2, P2, P2] = [[a, b], [a + w, b], [a + w, b + h], [a, b + h]];
    // Mostly quiet colours, now and then a strong one.
    const c = Math.floor(k * k * day.length); one.push([...p, -deep, day[c]]);
    // At night two panes shine as one.
    if (j % 2 === 0) two.push([p[0], p[1], [a + w, Math.min(y1, b + 2 * h)], [a, Math.min(y1, b + 2 * h)], .1 - deep, shade(dark[c], .62 + .5 * luck(j * 17 + i, seed + 1))]);
  }
  const strip = (a: number, b: number, c: number, d: number, out: number) => net.push([[a, c], [b, c], [b, d], [a, d], out, bars]);
  for (let i = 0; i <= nx; i++) { const a = a0 + i * w, t = i === 0 || i === nx ? .05 : i % 4 ? .014 : .032; strip(a - t, a + t, y0, y1, .16 - deep); }
  for (let j = 1; j < ny; j++) strip(a0, a1, y0 + j * h - .014, y0 + j * h + .014, .165 - deep);
  y.glass.push(side.tiles(one)); y.glow.push(side.tiles(two)); y.metal.push(side.tiles(net), ...at.map((v) => side.box((a0 + a1) / 2, v, a1 - a0, .13, .26 - deep, .12, bars)));
}
/** One of the twelve tall windows: its glass, its hood of stone, a sloping sill and the two buttresses beside it. */
const sill = 4.35, spring = 13.7, tip = 17.38, tall = 3.62;
function great(y: Yard, side: Side, a: number, w: number, seed: number, low = sill) {
  const n = low > sill ? 16 : 22;
  panes(y, side, a - w / 2, a + w / 2, low, tip, 8, n, .8, [7.62, 10.81, 14.08].filter((v) => v > low + 1), seed);
  y.stone.push(side.slab(hood(a, w, spring - .1, spring, tip, .42), .1, .2, blush), side.put(dye(box(w, .12, .95).rotateX(-.4).translate(side.s * a, low + .1, .42), blush)));
}
/** A buttress with a sloping head: from the ground to y, its head slopes back over `rise`. */
function prop(side: Side, a: number, w: number, y: number, out: number, rise: number, c: number, y0 = deepest) {
  const s = new THREE.Shape([[0, y0], [-out, y0], [-out, y], [0, y + rise]].map(([u, v]) => new THREE.Vector2(u, v)));
  return side.put(dye(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).rotateY(-pi / 2).translate(side.s * a + w / 2, 0, 0), c));
}
const box4 = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number) => block(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c);

/** Smooth blocks of limestone on a wall: the joints of the courses, and every third block in a tone of its own. holes: middle, half width, from, where the arch begins, its top. */
const TONES = [0xcebd99, 0xe0d3b6, 0xcab792, 0xdccdac, 0xc4b390, 0xded0ae];
function courses(y: Yard, side: Side, a0: number, a1: number, y0: number, y1: number, holes: number[][] = [], seed = 0) {
  const list: Parameters<Side['tiles']>[0] = [], tall = .62, put = (a: number, b: number, v: number, w: number, out: number, c: number) => list.push([[a, v], [b, v], [b, w], [a, w], out, c]);
  const half = ([, w, low, s, h]: number[], v: number, u: number) => u < low || v > h ? 0 : w * Math.sqrt(1 - Math.min(1, Math.max(0, (v - s) / (h - s)))) + .5;
  for (let j = 0, v = y0; v < y1 - .1; v += tall, j++) {
    const top = Math.min(y1, v + tall), gaps = holes.map((o) => [o[0], half(o, v, top)]).filter(([, w]) => w > .51 || w === 0 ? w : 0).sort((p, q) => p[0] - q[0]); let from = a0;
    for (const [a, w] of [...gaps, [a1 + 1, 1]]) { if (a - w > from) put(from, Math.min(a1, a - w), v, v + .026, .028, 0xbfae8a); from = Math.max(from, a + w); }
    for (let a = a0 - luck(j, seed), i = 0; a < a1; i++) {
      const l = .75 + .75 * luck(i * 7 + j, seed + 1), p = Math.max(a0, a), q = Math.min(a1, a + l); a += l;
      if (q - p > .2 && luck(i + 13 * j, seed + 2) > .6 && !gaps.some(([g, w]) => q > g - w && p < g + w)) put(p, q, v + .026, top, .03, TONES[Math.floor(luck(i * 3 + j * 5, seed + 3) * 6)]);
    }
  }
  y.stone.push(side.tiles(list));
}
/** Standing seams on a hipped roof, straight up from the eaves to the hips. */
function seams(y: Yard, low: P2[], y0: number, high: P2[], y1: number, gap = 1.15) {
  low.forEach((a, i) => {
    const j = (i + 1) % low.length, b = low[j], c = high[i], d = high[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]), e = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], u = (c[0] - a[0]) * e[0] + (c[1] - a[1]) * e[1], v = (b[0] - d[0]) * e[0] + (b[1] - d[1]) * e[1], n = [c[0] - a[0] - e[0] * u, c[1] - a[1] - e[1] * u];
    for (let s = gap / 2; s < l; s += gap) { const k = Math.min(1, u > .1 ? s / u : 1, v > .1 ? (l - s) / v : 1); if (k < .06) continue; const p = [a[0] + e[0] * s, a[1] + e[1] * s]; y.metal.push(dye(new THREE.CylinderGeometry(.045, .045, 1, 3, 1, true).translate(0, .5, 0).applyMatrix4(lean3(p[0], y0 + .02, p[1], [p[0] + n[0] * k, y0 + .02 + (y1 - y0) * k, p[1] + n[1] * k])), 0x79736a)); }
  });
}

/** The box itself: four walls with twelve windows, the arms of the crossing and the roofs. */
function holyBox(y: Yard) {
  const { stone, metal } = y, w = 17.2, e = -20.95, b = 13.3, m = -3.82, off = 12.5, mid = 3.02, broad = 4;
  const wall = (side: Side, a0: number, a1: number, holes: P2[][]) => stone.push(side.slab(oblong(a0, a1, deepest, 18.85), 0, 1, lime, holes));
  const eye = (a: number, k = tall, low = sill) => ogive(a, k, low, spring, tip);
  wall(F(e), -w, w, [eye(off), eye(-off)]); wall(B(b), -w, w, [eye(off, tall, 7), eye(-off, tall, 7)]);
  for (const s of [L(w), R(-w)]) wall(s, e, b, [eye(m - 13.05), eye(m - mid, broad), eye(m + mid, broad), eye(m + 13.05)]);
  const bays = (low: number) => [-off, off].map((a) => [a, tall / 2, low, spring, tip]), long = [[m - 13.05, tall], [m - mid, broad], [m + mid, broad], [m + 13.05, tall]].map(([a, k]) => [a, k / 2, sill, spring, tip]);
  for (const s of [-1, 1]) { const [a0, a1] = s > 0 ? [9.2, w] : [-w, -9]; courses(y, F(e), a0, a1, s > 0 ? -1 : 11.7, 18.85, bays(sill), s + 1); courses(y, B(b), a0, a1, 3.5, 18.85, bays(7), s + 5); }
  courses(y, L(w), e, b, -4, 18.85, long, 9); courses(y, R(-w), e, b, -4, 18.85, long, 14);
  courses(y, F(-23.2), 5.92, 9.2, 3.3, 20.05, [], 21); courses(y, F(-23.2), -9, -5.6, 11.6, 20.05, [], 22); courses(y, B(16.4), 6.1, 9.2, 5.5, 20.05, [], 23); courses(y, B(16.4), -9, -5.5, 5.5, 20.05, [], 24);
  for (const [side, a0, a1, i] of [[L(9.2), -23.2, e, 0], [R(-9), -23.2, e, 1], [L(9.2), b, 16.4, 2], [R(-9), b, 16.4, 3]] as [Side, number, number, number][]) courses(y, side, a0, a1, i === 1 ? 11.7 : 5.5, 20.05, [], 25 + i);
  for (const [side, i] of [[F(e), 0], [B(b), 1]] as [Side, number][]) for (const s of [-1, 1]) great(y, side, s * off, tall, 3 + i * 2 + s, i ? 7 : sill);
  for (const [side, i] of [[L(w), 0], [R(-w), 1]] as [Side, number][]) for (const [k, a] of [m - 13.05, m - mid, m + mid, m + 13.05].entries()) great(y, side, a, k % 3 ? broad : tall, 11 + i * 4 + k);
  // The pale parapet stands a little back above a dark drip.
  metal.push(box4(-w - .12, w + .12, 18.85, 18.97, e - .12, b + .12, brown));
  for (const [x0, x1, z0, z1] of [[-16.9, 16.9, e + .32, e + .9], [-16.9, 16.9, b - .9, b - .32], [-16.9, -16.3, e + .32, b - .32], [16.3, 16.9, e + .32, b - .32]]) { stone.push(box4(x0, x1, 18.9, 20.5, z0, z1, grey)); metal.push(box4(x0 - .06, x1 + .06, 20.5, 20.62, z0 - .06, z1 + .06, 0x57534c)); }
  metal.push(box4(-16.5, 16.5, 19.4, 19.6, e + .6, b - .6, tin));
  // Buttresses with sloping heads on both sides of the corner windows, and at the corners a second one round the edge.
  for (const [side, dir] of [[F(e), -1], [B(b), 1]] as [Side, number][]) for (const s of [-1, 1]) {
    stone.push(prop(side, s * 15.4, 1.75, 13.9, .95, 1, lime), prop(side, s * 9.95, .9, 14.05, .8, .9, lime), box4(s * 15.4 - .98, s * 15.4 + .98, deepest, 2.7, dir < 0 ? e - 1.1 : b, dir < 0 ? e : b + 1.1, lime));
    stone.push(prop(side, s * 15.4, 1.8, 13.92, .98, 1.02, grey, 13.72), prop(side, s * 9.95, .95, 14.07, .83, .92, grey, 13.88));
  }
  for (const [side, x] of [[L(w), w], [R(-w), -w]] as [Side, number][]) {
    const s = Math.sign(x), out = (v: number) => (s > 0 ? [w, w + v] : [-w - v, -w]) as P2;
    for (const z of [e + .95, b - .95]) { stone.push(prop(side, z, 1.8, 13.4, .92, .9, grey)); stone.push(prop(side, z, 1.86, 7.9, 1.22, .5, grey)); }
    // The four stubs where the arms were to go on, stepped back twice.
    for (const z of [m - 7.55, m + 7.5]) {
      stone.push(box4(...out(1.35), 0, 21.7, z - 1.65, z + 1.65, lime)); metal.push(box4(...out(1.45), 21.7, 21.86, z - 1.75, z + 1.75, 0x57534c));
      stone.push(prop(side, z, 2.9, 15.9, 2, 1.1, lime), prop(side, z, 3.2, 8.2, 2.5, .9, lime), prop(side, z, 3.4, -1.6, 2.75, .4, lime));
      const near = (v: number) => (s > 0 ? L(w + v) : R(-w - v)); courses(y, near(2), z - 1.45, z + 1.45, 9.2, 15.9, [], 31 + z); courses(y, near(2.5), z - 1.6, z + 1.6, -1.2, 8.2, [], 35 + z); courses(y, near(1.35), z - 1.65, z + 1.65, 17, 21.7, [], 39 + z);
    }
    stone.push(prop(side, m, 1.5, 14, .55, .7, grey), prop(side, m, 1.6, 8.6, .95, .5, grey));
    // Between them the brown gutter of the low roof.
    const [x0, x1] = s > 0 ? [w - .5, w + .5] : [-w - .5, -w + .5]; for (const [y0, y1, k] of [[19.3, 19.75, 0], [19.75, 20.5, .16], [20.5, 21, .34]]) metal.push(box4(x0 - (s < 0 ? k : 0), x1 + (s > 0 ? k : 0), y0, y1, m - 5.85, m + 5.85, y0 > 20 ? brown : 0x4d382e));
  }
  // The arms to the front and the back, and the low hipped roofs over all four.
  stone.push(box4(-9, 9.2, deepest, 20.05, -23.2, e, lime), box4(-9, 9.2, deepest, 20.05, b, 16.4, lime));
  metal.push(box4(-9.15, 9.35, 20.05, 20.3, -23.35, e + .4, brown), box4(-9.15, 9.35, 20.05, 20.3, b - .4, 16.55, brown));
  const roof = (low: P2[], y0: number, high: P2[], y1: number) => { metal.push(prism(low, y0, y1, tin, high)); seams(y, low, y0, high, y1); };
  roof([[-9.1, -23.3], [9.3, -23.3], [9.3, -12], [-9.1, -12]], 20.3, [[-3.2, -17], [3.4, -17], [3.4, -12], [-3.2, -12]], 23); roof([[-9.1, 16.5], [9.3, 16.5], [9.3, 5], [-9.1, 5]], 20.3, [[-3.2, 10], [3.4, 10], [3.4, 5], [-3.2, 5]], 23);
  for (const s of [-1, 1]) roof([[w + .4, -12], [w + .4, 4.4], [8, 4.4], [8, -12]].map(([a, c]) => [a * s, c]), 21, [[11.5, -7], [11.5, -.6], [8, -.6], [8, -7]].map(([a, c]) => [a * s, c]), 23);
  // The crossing: a brown box with higher corners, a flat pyramid and the ringed cross.
  const x0 = -8.95, x1 = 9.15, z0 = -13.1, z1 = 5.5;
  metal.push(box4(x0, x1, 20, 24.9, z0, z1, brown), box4(x0 - .14, x1 + .14, 24.9, 25.2, z0 - .14, z1 + .14, 0x3d2b22), box4(x0 - .06, x1 + .06, 23.7, 23.82, z0 - .06, z1 + .06, 0x3d2b22));
  for (const x of [x0, x1]) for (const z of [z0, z1]) { const u = x === x0 ? 1 : -1, v = z === z0 ? 1 : -1; for (const [p, q] of [[2.3, .55], [.55, 2.3]]) { const a = [x, x + u * p].sort((i, j) => i - j), c = [z, z + v * q].sort((i, j) => i - j); metal.push(box4(a[0] - .05, a[1] + .05, 25.2, 26.25, c[0] - .05, c[1] + .05, brown), box4(a[0] - .16, a[1] + .16, 26.25, 26.45, c[0] - .16, c[1] + .16, 0x3d2b22)); } }
  const top: P2 = [.1, -3.8]; roof([[x0 + .3, z0 + .3], [x1 - .3, z0 + .3], [x1 - .3, z1 - .3], [x0 + .3, z1 - .3]], 25.2, rect(.5, .5, ...top), 30.5);
  const c = 0x3b4a45, at = (g: THREE.BufferGeometry) => dye(g.translate(top[0], 0, top[1]), c);
  metal.push(lathe([[.62, 30.2], [.55, 30.6], [.3, 30.9], [.22, 31.6], [.3, 31.7], [.13, 31.9]], c, 10).translate(top[0], 0, top[1]), at(box(.2, 2.7, .16, 0, 33.1, 0)), at(box(1.74, .2, .16, 0, 33.62, 0)), at(new THREE.TorusGeometry(.62, .065, 5, 24).translate(0, 33.62, 0)));
  for (const [u, v] of [[-.87, 33.62], [.87, 33.62], [0, 34.42]]) metal.push(at(box(u ? .1 : .3, u ? .3 : .1, .2, u, v, 0)));
  // The chimney on the stub by the parking lot.
  stone.push(...[[.88, .78, 21.7, 24.5], [.8, 1.02, 24.5, 24.72], [1.02, 1.02, 24.72, 25.12], [.8, .74, 25.12, 25.6]].map(([a, b, c, d]) => dye(new THREE.CylinderGeometry(b, a, d - c, 8).rotateY(pi / 8).toNonIndexed().translate(17.3, (c + d) / 2, -11.3), 0xc9c5bd)));
}

/** The front of 1997: a bare wall with a wheel of thin steel, three deep doorways below. */
function eastFront(y: Yard) {
  const { stone, metal, glass, glow, haze } = y, x0 = -5.6, x1 = 5.92, z = -27.15, mid = .13, W = F(z);
  stone.push(box4(x0, x1, deepest, 20.7, z, -20, grey), box4(x0 - .1, x1 + .14, deepest, 5.62, z - .14, -23, grey)); metal.push(box4(x0 - .1, x1 + .1, 20.7, 20.82, z - .1, -20, 0x8b8781));
  // Strips from top to bottom divide the wall.
  for (const a of [4.44, 1.6, -1.19, -3.99]) { stone.push(W.box(a, 13.1, .3, 15.1, .07, .1, 0xdad7d2)); metal.push(W.box(a - .17, 13.1, .07, 15.1, .03, .06, 0x4f4b47), W.box(a + .165, 13.1, .03, 15.1, .03, .06, 0x8b8781)); }
  // Faint courses of the painted brick.
  stone.push(W.tiles(Array.from({ length: 36 }, (_, i) => { const v = 6 + i * .41; return [[x0, v], [x1, v], [x1, v + .022], [x0, v + .022], .022, 0xc0bcb6]; })));
  const ring = (r: number, t: number, n: number) => dye(new THREE.TorusGeometry(r, t, 5, n).translate(mid, 15.02, z - .46), bronze);
  metal.push(ring(3.46, .085, 60), ring(2.34, .06, 44), ring(.74, .1, 28), W.box(mid, 9.95, .25, 8.7, .62, .22, bronze), W.box(mid, 18.25, .25, 5, .62, .22, bronze), W.box((x0 + mid - .72) / 2, 15.02, mid - .72 - x0, .3, .6, .2, bronze), W.box((x1 + mid + .72) / 2, 15.02, x1 - mid - .72, .3, .6, .2, bronze));
  for (let i = 0; i < 12; i++) if (i % 3) { const a = i * pi / 6, at = (r: number): P3 => [mid + Math.cos(a) * r, 15.02 + Math.sin(a) * r, z - .46]; metal.push(dye(bar(at(.74), at(3.46), .05, .05, 5), bronze)); }
  for (let i = 0; i < 8; i++) { const a = (i + .5) * pi / 4; metal.push(dye(bar([mid + Math.cos(a) * 3.46, 15.02 + Math.sin(a) * 3.46, z - .46], [mid + Math.cos(a) * 3.46, 15.02 + Math.sin(a) * 3.46, z], .035, .035, 4), bronze)); }

  // The porch: a slab on four pairs of piers, and doors far back in its shade.
  const p0 = -4.28, p1 = 4.72, pz = -30.72, back = -28.3, P = F(pz), door = 0x43261b;
  stone.push(box4(p0, p1, 4.31, 5.46, pz, z, 0xc4b9a6), box4(p0, p1, 4.2, 4.31, pz + .3, z, 0xd9d5cc), box4(p0, p1, 0, 4.31, back, z, 0xd9d5cc), box4(p1 - .35, p1, 0, 4.31, pz + .2, z, 0xc4b9a6), box4(p0, p0 + .35, 0, 4.31, pz + .2, z, 0xc4b9a6)); metal.push(box4(p0 - .08, p1 + .08, 5.46, 5.58, pz - .1, z, 0x5d5850));
  for (const a of [4.38, 1.57, -1.15, -3.95]) { stone.push(box4(a - .32, a + .32, 0, 4.4, pz - .04, pz + .85, 0xbfb29c), box4(a - .15, a + .15, 0, 5.3, pz - .36, pz + .1, 0xc9bda9), box4(a - .15, a + .15, 0, 2.7, back - .5, back, 0xc9bda9)); metal.push(P.box(a - .165, 2.65, .02, 5.3, .18, .1, 0x6a6154), P.box(a + .165, 2.65, .02, 5.3, .18, .1, 0x6a6154)); }
  for (const a of [2.975, .21, -2.55]) {
    const D = F(back); metal.push(D.box(a, 1.36, 2.05, 2.72, .07, .1, door), D.box(a, 2.74, 2.15, .08, .1, .1, 0x2b1a12), D.box(a, 1.36, .025, 2.72, .08, .02, 0x1d110b));
    for (let i = 0; i < 8; i++) if (i !== 4) metal.push(D.box(a - 1.02 + i * .255, 1.36, .014, 2.7, .076, .02, 0x2d180f));
    for (const s of [-1, 1]) metal.push(D.box(a + s * .1, 1.12, .035, .42, .13, .05, 0x9a8560)); stone.push(D.box(a + .5, 1.55, .2, .28, .085, .02, 0xefece4));
    // A lantern hangs in each doorway.
    const lx = a, lz = -29.7; metal.push(dye(rod(.012, .012, .3, lx, 4.05, lz, 4), bronze), box4(lx - .13, lx + .13, 4, 4.07, lz - .13, lz + .13, bronze), box4(lx - .1, lx + .1, 3.52, 3.56, lz - .1, lz + .1, bronze)); for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) metal.push(box4(lx + u * .11 - .012, lx + u * .11 + .012, 3.54, 4.02, lz + v * .11 - .012, lz + v * .11 + .012, bronze));
    stone.push(box4(lx - .085, lx + .085, 3.57, 4, lz - .085, lz + .085, 0xf3e6c8)); glow.push(box4(lx - .09, lx + .09, 3.57, 4, lz - .09, lz + .09, 0xffe7b4));
    haze.push([[D.spot(a - 1.1, 4.2, .02), D.spot(a + 1.1, 4.2, .02), D.spot(a + 1.1, 2.78, .02), D.spot(a - 1.1, 2.78, .02)], 0xd98a3e, [.7, .7, .6, .6]], [[D.spot(a - 1.02, 2.7, .15), D.spot(a + 1.02, 2.7, .15), D.spot(a + 1.02, 0, .15), D.spot(a - 1.02, 0, .15)], 0x7a3a16, [.6, .6, .3, .3]]);
  }
  const lit = (a: number, b: number): P3 => [a, .02, b]; haze.push([[lit(p1, back), lit(p0, back), lit(p0, pz - .4), lit(p1, pz - .4)], 0xd29450, [.6, .6, .42, .42]], [[lit(p1, pz - .4), lit(p0, pz - .4), lit(p0 - 1.5, -37), lit(p1 + 1, -37)], 0xc08444, [.42, .42, 0, 0]]);

  haze.push(...halo(W, [x0, x1, 5.7, 20.7], .09, [6.2, 5.2], 8.5, 0xe6c79c, .42, 5, 6), ...halo(W, [x0, x1, 5.7, 20.7], .095, [-5.9, 5.2], 8.5, 0xe6c79c, .42, 5, 6), ...halo(F(-23.2), [5.95, 9.2, 3.4, 20], .05, [7.2, 3.6], 9, 0xe6c79c, .4, 2, 6));

  // The two low walls: left the one with the name, right the one with the notice board.
  stone.push(box4(4.85, 9.65, deepest, 3.2, -34.2, -23, grey), box4(-7.95, p0 + .02, deepest, 3.28, -33.95, -23, grey)); metal.push(box4(4.79, 9.71, 3.2, 3.3, -34.26, -23, 0x6f6a63), box4(-7.95, p0 + .08, 3.28, 3.38, -34.01, -23, 0x6f6a63));
  const N = F(-33.95); metal.push(N.box(-5.6, 1.53, 1.62, .95, .07, .07, 0x1f1e1d)); stone.push(N.box(-5.6, 1.53, 1.44, .77, .085, .03, 0xf0efec)); metal.push(N.tiles(Array.from({ length: 7 }, (_, i) => { const v = 1.76 - i * .075, r = [.4, .55, .5, .3, .52, .45, .25][i]; return [[-5.6 - r, v], [-5.6 + r, v], [-5.6 + r, v + .022], [-5.6 - r, v + .022], .09, i ? 0x8a8883 : 0x2a4a68]; })));
  // A side door by the porch under a small roof.
  const S = R(4.85); glass.push(S.slab(oblong(-33.2, -31.2, .1, 2.5), .02, .05, 0x35403f)); metal.push(S.box(-32.2, 2.6, 2.3, .1, .75, .8, 0x55504a), S.box(-32.2, 1.3, .05, 2.4, .05, .05, bronze));
  for (const [a, b] of [[7.2, -33.9], [-7.1, -33.7]]) { metal.push(box4(a - .1, a + .1, 3.3, 3.42, b - .1, b + .1, bronze)); stone.push(dye(new THREE.SphereGeometry(.13, 8, 6).translate(a, 3.52, b), 0xf0eee8)); glow.push(dye(new THREE.SphereGeometry(.135, 8, 6).translate(a, 3.52, b), 0xfff0cf)); }
}

/** The Thomsen Chapel at the northern end: a pointed window over a pointed door, both in pale stone. */
function wing(y: Yard) {
  const { stone, metal, glow, haze, deco } = y, x0 = -16.45, x1 = -7.92, z = -36.46, back = -20.9, top = 11.45, c = -12.2, f = z + .3, W = F(f), S = L(x1), N = R(x0);
  const gold = [0xe4d49a, 0xf0e6bd, 0xc9b87c, 0xb9a565, 0xd8a64a, 0x8f86b0, 0xcf8a34], warm = [0xffe0a0, 0xffedc4, 0xf0c878, 0xe8b860, 0xffb84a, 0xb0a0e0, 0xff9a3c];
  const front = [ogive(c, 2.62, 5.3, 7.6, 9.6), ogive(c, 2.5, .2, 2, 4.15)], lancets: [number, number][] = [[-28.7, 2.5], [-32.7, 1.35]];
  const side = (s: Side) => stone.push(s.slab(oblong(z + .02, back, deepest, top), 0, .55, grey, lancets.map(([a, w]) => ogive(a, w, 3.75, 7.3, 9.3))));
  side(S); side(N);
  stone.push(W.slab(oblong(x0 + 2.3, x1 - 2.3, deepest, top), 0, .7, grey, [ogive(c, 3.1, .02, 8.3, 10.2)]), F(z).box(x1 - 1.2, (top + deepest) / 2, 2.4, top - deepest, 0, .9, grey), F(z).box(x0 + 1.2, (top + deepest) / 2, 2.4, top - deepest, 0, .9, grey), box4(x0 + .2, x1 - .2, 10.6, 10.9, z + .5, back, 0x9b968c), box4(x0 + .1, x1 - .1, deepest, .02, z + .1, back, grey));
  for (const [a, b, u, v, h] of [[x0 - .05, x0 + 2.45, z - .05, z + .5, 11.6], [x1 - 2.45, x1 + .05, z - .05, z + .5, 11.6], [x0 + 2.3, x1 - 2.3, f - .05, f + .4, 11.55], [x0 - .05, x0 + .5, z, -31.7, 11.6], [x1 - .5, x1 + .05, z, -31.7, 11.6], [x0 - .05, x0 + .5, -31.1, back, 11.75], [x1 - .5, x1 + .05, -31.1, back, 11.75], [x0 - .07, x0 + .55, -31.75, -31.05, 12.15], [x1 - .55, x1 + .07, -31.75, -31.05, 12.15]]) { stone.push(box4(a + .05, b - .05, 11.3, h - .12, u + .05, v - .05, grey)); metal.push(box4(a, b, h - .12, h, u, v, 0x5a554e)); }
  stone.push(box4(-14.3, -13.5, 11, 12.4, -34.6, -33.8, 0xaaa59b)); metal.push(prism(rect(5, 5, c, -30), 10.9, 12, tin, rect(.6, .6, c, -30)));
  // The stone frame of the front, with blocks that bite into the wall on both sides.
  stone.push(W.slab(ogive(c, 3.55, .02, 8.35, 10.45), .13, .3, blush, front));
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) if (i % 2 === 0) stone.push(W.box(c + s * 1.86, .7 + i * .88, .3, .78, .125, .2, i % 4 ? blush : 0xd6c3ad));
  // The tracery: two lights and a fourfold leaf above them.
  const leaf: P2[] = twin([[0, 7.78], [.28, 8.06], [.5, 8.3], [.5, 8.56], [.36, 8.7], [.24, 8.72], [.27, 8.92], [.17, 9.12], [0, 9.2]], c).filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > .01);
  const light = (x: number): P2[] => [...twin([[.49, 5.32], [.49, 7.35], [.4, 7.55], [.27, 7.58], [.24, 7.8], [0, 8.12]], x)], spandrel = (s: number): P2[] => [[c + s * .62, 8.48], [c + s * .98, 8.02], [c + s * 1.04, 8.22], [c + s * .72, 8.86], [c + s * .62, 8.92]];
  const net = (s: Side, a0: number, a1: number, y0: number, y1: number, deep: number) => {
    panes(y, s, a0, a1, y0, y1, Math.round((a1 - a0) / .26), Math.round((y1 - y0) / .3), deep, [], a0 * 3, gold, warm, 0x6e675a);
    // Leading in diamonds.
    const q: Parameters<Side['tiles']>[0] = [], w = a1 - a0, h = y1 - y0, t = .016; for (let v = -w * 1.5; v < h; v += .3) for (const d of [0, 1]) { const lo = Math.max(0, -v), hi = Math.min(w * 1.5, h - v); if (hi <= lo) continue; const at = (u: number): P2 => [d ? a1 - u / 1.5 : a0 + u / 1.5, y0 + v + u], [p, r] = [at(lo), at(hi)]; q.push([p, [p[0] + t, p[1]], [r[0] + t, r[1]], r, .15 - deep, 0x3a3630]); }
    metal.push(s.tiles(q));
  };
  stone.push(W.slab(ogive(c, 2.66, 5.26, 7.6, 9.64), -.3, .16, 0xc2ab92, [light(c - .6), light(c + .6), leaf, spandrel(-1), spandrel(1)]), W.slab(hood(c, 2.34, 5.3, 7.6, 9.36, .13), -.16, .2, blush), W.box(c, 5.12, 3.5, .1, .34, .5, blush), W.box(c, 4.9, 3.36, .34, .24, .4, 0xbda68d));
  net(W, c - 1.34, c + 1.34, 5.3, 9.6, .52);
  // The doorway: mouldings that step back, a hood that sweeps up into a leaf, golden planks with scrolls of iron.
  for (const [w, d, t, k] of [[2.24, -.02, .14, blush], [2, -.14, .13, 0xbda68d], [1.78, -.26, .12, blush]]) stone.push(W.slab(hood(c, w, .02, 2, 2 + (w / 2) * 1.93, t), d, .14, k));
  const sweep: P2[] = [[1.78, 2.45], [1.74, 3], [1.56, 3.6], [1.2, 4.18], [.72, 4.64], [.34, 5.02], [.14, 5.42], [.07, 5.8], [0, 5.86]], under: P2[] = [[1.56, 2.45], [1.52, 2.95], [1.36, 3.48], [1.02, 4], [.5, 4.42], [0, 4.7]];
  stone.push(W.slab([...twin(sweep, c), ...twin(under, c).reverse()], .34, .36, blush));
  for (const s of [-1, 1]) stone.push(lathe([[0, 1.98], [.08, 2.02], [.13, 2.14], [.2, 2.3], [.24, 2.46], [0, 2.46]], 0xb79f86, 8).translate(c + s * 1.67, 0, f - .2), dye(new THREE.IcosahedronGeometry(.13, 1).scale(1, 1.25, .8).translate(c + s * .6, 5.0, f - .32), 0xb79f86));
  for (const [u, v, r] of [[0, 6.12, .15], [-.19, 5.86, .14], [.19, 5.86, .14], [0, 5.8, .13], [0, 6.32, .07]]) stone.push(dye(new THREE.IcosahedronGeometry(r, 1).scale(1, 1, .75).translate(c + u, v, f - .24), blush));
  const D = W, planks = [0xc98a3c, 0xbf7f33, 0xd09345, 0xb97a30];
  deco.push(D.slab(ogive(c, 1.7, .02, 2, 3.62), -.42, .1, 0xc4853a)); for (let i = 0; i < 9; i++) deco.push(D.box(c - .8 + i * .2, 1.22, .19, 2.4, -.405, .02, planks[i % 4]));
  metal.push(D.box(c, 1.33, .02, 2.62, -.39, .02, 0x3a2410), D.box(c, 2.45, 1.7, .03, -.39, .02, 0x3a2410), D.box(c, 3.42, .13, .16, .1, .5, bronze)); glow.push(D.box(c, 3.33, .1, .04, .1, .1, 0xfff0c8));
  for (const v of [.62, 1.95]) for (const s of [-1, 1]) {
    metal.push(D.box(c + s * .44, v, .74, .05, -.38, .02, bronze));
    for (const u of [-1, 1]) for (const [a, r] of [[.66, .12], [.4, .075]]) metal.push(D.put(dye(new THREE.TorusGeometry(r, .014, 3, 9, 5).rotateZ(u * s).translate(c + s * a, v + u * (r + .03), .37), bronze)));
  }
  for (const s of [-1, 1]) metal.push(D.put(dye(new THREE.TorusGeometry(.07, .016, 4, 10).translate(c + s * .13, 1.3, .365), bronze)));
  haze.push([[D.spot(c - .85, 3.5, -.36), D.spot(c + .85, 3.5, -.36), D.spot(c + .85, 0, -.36), D.spot(c - .85, 0, -.36)], 0xe0923c, [.65, .65, .2, .2]], [[[c + 1.2, .2, f], [c - 1.2, .2, f], [c - 1.8, .2, f - 1.6], [c + 1.8, .2, f - 1.6]], 0xc88a44, [.5, .5, 0, 0]]);
  // Windows along the sides, the wide one with a mullion.
  for (const s of [S, N]) for (const [a, w] of lancets) {
    net(s, a - w / 2, a + w / 2, 3.75, 9.3, .42); stone.push(s.slab(hood(a, w, 3.75, 7.3, 9.3, .22), .06, .16, blush), s.box(a, 3.68, w + .5, .16, .12, .5, blush));
    if (w > 2) stone.push(s.box(a, 5.6, .15, 3.7, -.22, .16, 0xc2ab92), s.slab(ogive(a, w + .02, 6.6, 7.3, 9.3), -.22, .14, 0xc2ab92, [-1, 1].map((k) => ogive(a + k * .62, 1.02, 6.62, 6.75, 7.75, 4)).concat([twin([[0, 7.85], [.3, 8.1], [.34, 8.35], [.2, 8.6], [0, 8.8]], a).filter((_, i) => i !== 5)])));
  }
}

/** Six broad steps around the terrace, their northern corner cut off, one more before the chapel, and rails of black iron. */
function terrace(y: Yard) {
  const { stone, metal } = y, edge = (d: number): P2[] => [[11.2 + d, -27], [11.2 + d, -39.9 - d], [-13.4 - .414 * d, -39.9 - d], [-16.75 - 1.414 * d, -36.55], [-16.75 - 1.414 * d, -35], [-9, -34], [-9, -27]];
  for (let i = 0; i < 9; i++) stone.push(prism(edge(i * .36), i > 7 ? -6 : -.15 * i - .5, -.15 * i, i % 2 ? 0xa3a19b : 0xaaa8a2), prism(edge(i * .36 + .012), -.15 * i - .035, -.15 * i - .004, 0x8b8983));
  stone.push(prism([[-10.4, -36], [-10.4, -38.1], [-13.5, -38.1], [-14.9, -36.8], [-14.9, -36]], -.2, .16, 0xb3b1ab), box4(-10.5, -5.1, 0, .46, -38.75, -38.45, 0xaeaba4));
  const rail = (a: P3, b: P3) => { metal.push(dye(bar(a, b, .026, .026, 6), 0x17181a)); for (const p of [a, b]) metal.push(dye(rod(.02, .02, .95, p[0], p[1] - .95, p[2], 5), 0x17181a)); };
  for (const [a, h] of [[1.65, .95], [-1.06, .95], [-10.45, 1.05], [-13.2, 1.05]]) rail([a, h, -39.4], [a, h - .92, -41.95]);
  rail([-7.5, 1.02, -38.6], [-10.2, 1.02, -38.6]); rail([11.1, .95, -33.5], [11.1, .95, -38.5]); rail([10.2, .95, -39.4], [10.2, .03, -41.95]);
}

/** The west end: the rose over the roofs of Bloedel Hall, whose curved wall looks out over Lake Union. The hall reaches down to the ground of the game there. */
function westEnd(y: Yard) {
  const { stone, metal, haze } = y, z = 19.2, h = 13.98, c = .2, W = B(z), foot = -10.2, roof = -.2, hall = new Facade(), cream = 0xb9ab82;
  const round = (r: number, n = 40): P2[] => ngon(r, n, 0, c, h);
  stone.push(W.slab(oblong(-5.5, 6.1, deepest, 19.75), 0, 1.4, lime, [round(3.2)]), box4(-5.5, 6.1, deepest, 19.75, 16, z - 1.4, lime)); metal.push(box4(-5.6, 6.2, 19.75, 19.9, 16, z + .1, 0x8b8781));
  stone.push(W.slab(round(4.95), .06, .1, 0xd9c7b4, [round(3.18)]), W.put(dye(new THREE.TorusGeometry(5.1, .13, 5, 48).translate(-c, h, 0), blush)));
  // Plain glass of our own in the rose: twelve fields in three rings.
  const day = [0x2c3f52, 0x35495a, 0x263848, 0x46545c], dark = [0x3f6fd0, 0x7aa8ff, 0xffc566, 0x5a86e0], one: Parameters<Side['tiles']>[0] = [], two: typeof one = [];
  for (const [j, [r, q]] of [[0, .68], [.68, 2.05], [2.05, 3.2]].entries()) for (let i = 0; i < 24; i++) {
    const at = (k: number, u: number): P2 => [c - Math.cos(k * tau / 24) * u, h + Math.sin(k * tau / 24) * u], p: [P2, P2, P2, P2] = [at(i, r), at(i, q), at(i + 1, q), at(i + 1, r)], k = ((i >> 1) + j) % 4;
    one.push([...p, -.62, day[k]]); two.push([...p, -.5, j ? dark[k] : 0xffe2a0]);
  }
  metal.push(W.tiles(one)); y.glow.push(W.tiles(two));
  for (const [r, t] of [[.68, .07], [2.05, .035], [3.16, .06]]) metal.push(W.put(dye(new THREE.TorusGeometry(r, t, 4, 36).translate(-c, h, .42), 0xd4cdc0)));
  for (let i = 0; i < 12; i++) { const a = i * pi / 6, t = i % 3 ? .03 : .1; metal.push(dye(bar(W.spot(c + Math.cos(a) * .68, h + Math.sin(a) * .68, -.42), W.spot(c + Math.cos(a) * 3.2, h + Math.sin(a) * 3.2, -.42), t, t, 4), 0xd4cdc0)); }
  stone.push(box4(-10.4, 10.4, deepest, 5.4, 12, 23.5, 0xa5a098), box4(-16.7, 16.7, deepest, 3.4, 12, 22.9, 0xc2b5a0)); metal.push(box4(-10.5, 10.5, 5.4, 5.52, 12, 23.6, 0xe4e1da), box4(-16.7, 16.7, 3.4, 3.52, 12, 23, 0xe4e1da));
  const bow = Array.from({ length: 13 }, (_, i): P2 => { const a = pi * i / 12; return [15.2 * Math.cos(a), 22.4 + 15.2 * Math.sin(a)]; });
  hall.ring([...bow], foot, roof, { style: 'bands', colour: cream, bay: 1.35, floor: 5, above: true, skip: [12] });
  stone.push(prism(bow, foot - 4, foot + .5, 0x8d6a55), prism(bow, roof, roof + .35, cream)); metal.push(prism(bow.map(([a, b]): P2 => [a * 1.012, 22.4 + (b - 22.4) * 1.012]), roof + .35, roof + .47, 0xe4e1da));
  for (let i = 0; i <= 8; i++) { const a = pi * (i + .02) / 8.04, g = block(.75, roof + 1.2 - foot + 4, 1.1, 0, (roof + 1.2 + foot - 4) / 2, 0, 0xc0b28a), cap_ = block(.9, .16, 1.25, 0, roof + 1.28, 0, 0xe4e1da); for (const o of [g, cap_]) stone.push(o.rotateY(pi / 2 - a).translate(15.3 * Math.cos(a), 0, 22.4 + 15.3 * Math.sin(a))); }
  for (const s of [-1, 1]) {
    const p = [[16.7, 12], [23.5, 12], [23.5, 23], [16.7, 23]].map(([a, b]): P2 => [a * s, b]); hall.ring(p, foot + 2.8, 4.3, { style: 'brick', colour: 0x7a4334, bay: 3.2, floor: 3.9, above: true, seed: .2 });
    stone.push(prism(p, foot - 4, foot + 2.8, 0xb5a98f), prism(p, 4.3, 4.5, 0xe4e1da));
  }
  // The way in from the lower parking lot, under a folded roof.
  for (const [a, b, q] of [[-7.4, -3, .5], [-3, 1.4, -.5]]) metal.push(dye(box(4.5, .16, 3.4).rotateZ(q * .22).translate((a + b) / 2, foot + 3.9, 38.4), 0xe4e1da));
  const G = B(37.62); metal.push(G.box(-3, foot + 1.6, 5, 3.2, .1, .3, 0x2c1d15));
  for (let i = 0; i < 6; i++) { const a = -5.1 + i * .84; metal.push(G.box(a, foot + 1.45, .76, 2.9, .13, .06, i % 2 ? 0x553021 : 0x4d2b1d), G.box(a + (i % 2 ? -.28 : .28), foot + 1.2, .04, .4, .18, .05, 0xb9b4a8)); for (const v of [.6, 1.35, 2.1]) metal.push(G.box(a, foot + v + .1, .5, .55, .145, .02, 0x43251a)); }
  const post = (a: number): P3 => [a, foot + 1.05, 40.6 - .012 * (a + 6) ** 2]; for (let a = -10; a < 6; a += 2) { metal.push(dye(bar(post(a), post(a + 2), .03, .03, 4), 0xdedbd3)); for (let u = 0; u < 2; u += .5) metal.push(block(.025, 1.25, .025, a + u, foot + .43, post(a + u)[2], 0xdedbd3)); } haze.push([[[-6, foot + .1, 37.6], [0, foot + .1, 37.6], [1, foot + .1, 41], [-7, foot + .1, 41]], 0xc88a44, [.4, .4, 0, 0]]);
  return hall.mesh();
}
/** Plain letters on the low wall. */
function nameOnWall() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const c = canvas.getContext('2d')!; c.fillStyle = '#1d1b1a'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  const line = (text: string, y: number, big: number, small: number, bold: string, wide: number) => {
    // Capitals of two sizes, spread over the whole width.
    const set = text.split('').map((l, i) => { c.font = `${bold} ${!i || text[i - 1] === ' ' ? big : small}px Georgia, serif`; return [l, c.font, c.measureText(l).width] as [string, string, number]; }), k = (wide - set.reduce((a, [, , w]) => a + w, 0)) / (set.length - 1); let x = (1024 - wide) / 2;
    for (const [l, f, w] of set) { c.font = f; c.fillText(l, x, y); x += w + k; }
  };
  line('SAINT MARK\u2019S', 132, 150, 118, '400', 1000); line('EPISCOPAL CATHEDRAL', 212, 62, 62, '700', 880);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(3.05, .76).rotateY(pi).translate(7.23, 2.13, -34.225), new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: .6 })); o.receiveShadow = true; return o;
}
// Six steps show; the seventh lies just below the drive.
const rise = .87;
function cathedral() {
  const y: Yard = { stone: [], metal: [], glass: [], glow: [], haze: [], deco: [] };
  holyBox(y); eastFront(y); wing(y); terrace(y); const hall = westEnd(y), walls = made([...y.stone, ...y.deco], 'stone');
  const site = group(walls, made(y.metal, 'copper'), made(y.glass, 'glass'), shining(y.glow, y.haze), nameOnWall(), hall); site.position.y = rise;
  return group(site);
}
/** The lowest step lies on the drive before the front. */
function terraceOn(o: THREE.Object3D, land: (x: number, z: number) => number | null) {
  const { x, y, z } = o.position, h = [-13, -7, 0, 6, 11].map((a) => land(x + 42.4, z + a)).filter((v): v is number => v !== null);
  if (h.length) o.children[0].position.y = Math.max(...h) - y + rise;
}
function vespers(o: THREE.Object3D, _time: number, night: number) { glowing(o, night, .5); flood(o, night, 0xffd6a8, .1, 13); }
const wall2 = (s: number): P2[] => [[17.3, -20.95], [18.4, -20.95], [18.4, -13], [19.95, -13], [19.95, -9.7], [17.3, -9.7], [17.3, 2], [19.95, 2], [19.95, 5.4], [17.3, 5.4], [17.3, 12], [23.5, 12], [23.5, 23], [15.7, 23]].map(([a, b]) => [a * s, b]);
const holyPlan: P2[] = [[13.4, -27], [13.4, -42.1], [-14.35, -42.1], [-19.9, -36.55], [-17, -35], ...wall2(-1), ...Array.from({ length: 9 }, (_, i): P2 => { const a = pi - pi * (i + 1) / 10; return [15.9 * Math.cos(a), 22.4 + 15.9 * Math.sin(a)]; }), ...wall2(1).reverse(), [9.65, -22], [9.65, -27]];

// The paved labyrinth in the lawn before St. Mark's Cathedral, between beds of red geraniums.
// Eleven rings, 1 outside. The path turns back wherever two neighbours are joined: at three axes, and on both sides of the way in, which faces the cathedral.
const round = 5.75, lane = .4, joined = [[2, 5, 9], [1, 4, 7, 10], [2, 6, 9]], foot = [[1, 3, 6, 8, 10], [1, 3, 5, 8, 10]];
function maze() {
  const canvas = document.createElement('canvas'), n = 1024, k = n / 2 / round; canvas.width = canvas.height = n;
  const c = canvas.getContext('2d')!, light = '#a9aba8', dark = '#4b4e50', at = (j: number) => round - j * lane, front = pi / 2;
  const arc = (r: number, a: number, b: number, w: number, ink: string) => { c.strokeStyle = ink; c.lineWidth = w * k; c.beginPath(); c.arc(n / 2, n / 2, r * k, a, b); c.stroke(); };
  const line = (x0: number, y0: number, x1: number, y1: number) => { c.strokeStyle = dark; c.lineWidth = .06 * k; c.beginPath(); c.moveTo(n / 2 + x0 * k, n / 2 + y0 * k); c.lineTo(n / 2 + x1 * k, n / 2 + y1 * k); c.stroke(); };
  c.fillStyle = dark; c.fillRect(0, 0, n, n);
  for (let j = 1; j <= 11; j++) { const r = at(j - .5), m = Math.round(tau * r / .29); for (let i = 0; i < m; i++) { const g = 160 + ((i * 31 + j * 17) % 23); arc(r, tau * i / m, tau * (i + .94) / m, lane - .06, `rgb(${g},${g + 2},${g})`); } }
  c.fillStyle = '#b2b3ae'; c.beginPath(); c.arc(n / 2, n / 2, (at(11) - .03) * k, 0, tau); c.fill();
  for (let i = -6; i <= 6; i++) { const h = Math.sqrt(Math.max(0, 1.3 ** 2 - (i * .2) ** 2)); c.strokeStyle = 'rgba(60,64,66,.55)'; c.lineWidth = .8; c.beginPath(); c.moveTo(n / 2 + i * .2 * k, n / 2 - h * k); c.lineTo(n / 2 + i * .2 * k, n / 2 + h * k); c.stroke(); }
  joined.forEach((pairs, q) => { for (const j of pairs) { const r = at(j), a = pi + q * pi / 2; arc(r, a - lane / r, a + lane / r, .075, light); line(Math.cos(a) * at(j - 1), Math.sin(a) * at(j - 1), Math.cos(a) * at(j + 1), Math.sin(a) * at(j + 1)); } });
  foot.forEach((pairs, q) => { const s = q ? -1 : 1; for (const j of pairs) { const r = at(j), a = front + s * .5 * lane / r, b = front + s * 1.45 * lane / r; arc(r, Math.min(a, b), Math.max(a, b), .075, light); } });
  for (const j of [0, 1, 2, 3, 4, 7, 8, 9, 10, 11]) arc(at(j), front - .5 * lane / at(j), front + .5 * lane / at(j), .075, light);
  for (const [s, a, b] of [[-1, 0, 4], [-1, 5, 11], [1, 0, 6], [1, 7, 11]]) line(s * lane / 2, at(a), s * lane / 2, at(b));
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const g = new THREE.CircleGeometry(round, 72).rotateX(-pi / 2).translate(0, .06, 0), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / round / 2 + .5, .5 - p.getZ(i) / round / 2);
  const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: .9 })); o.receiveShadow = true; return o;
}
const pole: P2 = [3.1, -7.7], seats: P2[] = [[-5.4, 6.3], [5.4, 6.3]];
function forecourt() {
  const stone: Parts = [], beds: Parts = [], half = Math.asin(1.5 / 6.4);
  for (const s of [0, pi]) {
    beds.push(dye(new THREE.RingGeometry(round + .02, 6.95, 40, 1, s - pi / 2 + half, pi - 2 * half).rotateX(-pi / 2).translate(0, .05, 0), 0x2b2019));
    // Geraniums, thin on the dark soil: a few round leaves low down and red heads on bare stems.
    let turn = s - pi / 2 + half + .08;
    for (let i = 0; turn < s + pi / 2 - half - .06; i++) {
      const k = i + (s ? 60 : 0), r = 6.4 + .42 * (luck(k) - .5) * 1.9, big = .7 + .6 * luck(k, 7), red = [[0xd8223f, 0xe64a63], [0xc81f3a, 0xd8223f], [0xe8577a, 0xf07f98]][Math.floor(luck(k, 9) * 2.6)];
      beds.push(...plant(Math.cos(turn) * r, .05, -Math.sin(turn) * r, k, { w: .17 * big, h: .24 * big, stems: 6, n: 4, r: .05, tones: [0x4f7034, 0x5e803f, 0x415f2b], bloom: .06, every: luck(k, 5) > .25 ? 2 : 4, heads: red, bark: 0x5c7a40, low: .1, loose: .9, round: .92 }));
      turn += (.24 + .3 * luck(k, 3) + (luck(k, 6) > .82 ? .35 : 0)) / 6.4;
    }
  }
  // Roses and lavender between the lawn and the drive.
  for (const s of [-1, 1]) for (const [i, [at, w, kind]] of ([[2.7, .62, 0], [4.15, .5, 1], [5.2, .72, 2], [7.1, .66, 0], [8.05, .45, 3], [9.9, .7, 1]] as P3[]).entries()) {
    const k = 200 + i * 5 + s, x = s * at + .5 * (luck(k) - .5), z = 11.7 + 1.1 * (luck(k, 2) - .5);
    if (!i) beds.push(dye(new THREE.ShapeGeometry(new THREE.Shape(Array.from({ length: 28 }, (_, j) => { const u = tau * j / 28; return new THREE.Vector2(s * 6.3 + 4.75 * Math.sign(Math.cos(u)) * Math.abs(Math.cos(u)) ** .5 + .16 * Math.sin(j * 2.3), -11.7 + (1.02 + .17 * Math.sin(j * 1.7 + s)) * Math.sign(Math.sin(u)) * Math.abs(Math.sin(u)) ** .6); }))).rotateX(-pi / 2).translate(0, .035, 0), 0x2b2019));
    if (kind === 2) beds.push(...plant(x, 0, z, k, { w: w * 1.1, h: .62, stems: 24, n: 6, r: .07, tones: [0x7d8a72, 0x6c7a63, 0x8a9580, 0x7469ac], bloom: .045, every: 1, heads: [0x7c6fb8, 0x8f82c8, 0x6a5ea6], bark: 0x7b8a70, low: .05, loose: 1.6 }));
    else beds.push(...plant(x, 0, z, k, { w, h: .85 + .45 * luck(k, 4), stems: 16, n: 15, r: .07, tones: [0x3f5f2f, 0x527440, 0x34502a, 0x63854a], bloom: .085, every: 2, heads: [[0xf6f2e8, 0xefe6d4], [0xf3efe4, 0xf0d9c4], [], [0xc4263d, 0xd64257]][kind], bark: 0x4a4a30, low: .12, loose: 2.1, round: .68 }));
  }
  for (const [x, z] of seats) { const a = Math.atan2(x, z); for (const g of [block(2.2, .13, .5, 0, .47, 0, 0xc4beb0), block(.22, 1, .4, -.78, -.06, 0, 0xaca696), block(.22, 1, .4, .78, -.06, 0, 0xaca696)]) stone.push(g.rotateY(a).translate(x, 0, z)); }
  stone.push(block(1.1, .5, 1.1, pole[0], -.17, pole[1], 0x8d8b84), dye(rod(.26, .2, .16, pole[0], .08, pole[1], 14), 0x1d2022), dye(rod(.1, .085, 7.6, pole[0], .1, pole[1], 12), 0x1d2022), block(.34, .1, .9, pole[0], 7.7, pole[1] + .5, 0x1d2022));
  const walk = lay([[-1.45, 1.45, 5.6, 14.4], [-1.45, 1.45, -13.2, -5.6]], .045, 128), lamp = lights([block(.26, .03, .7, pole[0], 7.64, pole[1] + .55, 0xfff1d0)], 0xffe3b4);
  return group(group(maze(), walk, made(stone, 'concrete'), made(beds, 'grass'), lamp));
}
/** The lawn is as good as a plane, so all of it leans with the ground. */
function lean(o: THREE.Object3D, land: (x: number, z: number) => number | null) {
  const { x, y, z } = o.position, at = (a: number, b: number) => (land(x - b, z + a) ?? y) - y, site = o.children[0], a = (at(6, 0) - at(-6, 0)) / 12, b = (at(0, 10) - at(0, -10)) / 20;
  site.position.y = (at(6, 0) + at(-6, 0) + at(0, 6) + at(0, -6) + at(0, 0)) / 5; site.rotation.set(-Math.atan(b), 0, Math.atan(a));
}

export const PLACES_ST_MARKS: Landmark[] = [
  { name: 'Chapel of St. Ignatius', lat: 47.611337, lon: -122.317955, look: 180, clear: 9, spots: [[...at(17.5, -23), 3]], build: ignatius, move: evening, fit: settle, visit: nearby(['grass', 'name', 'ducks', 'bells', 'mirror'], 220),
    body: [[at(-.45, 1.5), at(3.9, 1.5), at(3.9, 0), at(6.3, 0), at(6.3, -.45), at(wide, -.45), at(wide, deep), at(-.45, deep)], ...[13, -2.5, -19].map((d) => rect(.3, .3, X(-6.6), Z(d))), rect(.6, .5, X(.6), Z(-1.1)), rect(.6, .5, X(6.9), Z(-1.4)), [at(4.65, -21.6), at(4.65, -3.6), at(9.6, -3.6), at(9.6, 0), at(16, 0), at(16, 4.3), at(18.35, 4.3), at(18.35, -24), at(10, -24), at(10, -21.6)]] },
  { name: "St Mark's Cathedral", near: 3000, lat: 47.631934, lon: -122.321324, look: 90, clear: 26, body: [holyPlan], build: cathedral, fit: terraceOn, move: vespers },
  { name: 'Labyrinth of St. Mark\u2019s Cathedral', lat: 47.631934, lon: -122.32053, look: 90, build: forecourt, fit: lean, move: (o, _, night) => shine(o, night, 3), visit: (o, _t, _n, x, z) => { o.children[0].visible = Math.hypot(x, z) < 400; return false; },
    body: [rect(.5, .5, ...pole), ...seats.map(([x, z]) => { const a = Math.atan2(x, z), c = Math.cos(a), s = Math.sin(a); return rect(2.2, .5).map(([u, v]): P2 => [x + u * c + v * s, z - u * s + v * c]); })] },
];
