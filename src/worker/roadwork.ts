import { mix, smooth } from '../shared/geo';
import type { Region } from '../shared/region';
import { ASPHALT, CAST, DIRT, type Ground, HOUSE, type Mask, PAINT, PANELS, PLAIN, STREET, type Surf, WATER } from './geom';
import type { Edge, Plan } from './kerbs';
import { face } from './spans';
import { halfAt, type Line, type Put, spot, WHITE, YELLOW } from './streets';

/** beside: the shoulder of a freeway. Whatever else is paved there goes first. */
export type Piece = Plan['roads']['list'][number] & { beside?: boolean };

// What a freeway is made of: slabs of concrete or asphalt for the lanes, dark shoulders beside them, the lines, and the barriers and rails that keep a car on it.
// How wide everything is comes from highways.ts.

const SHOULDER = 0x4e4e4f, CONCRETE = 0xa3a399, ZINC = 0x8d9492;
/** What lanes and shoulders are of: a colour and a kind. On a street the colour says how wide it is, so that the joints between slabs lie below the lines. */
export const madeOf = ({ lay }: Line, beside = false): [number, number] => (beside ? [SHOULDER, ASPHALT] : [Math.min(255, Math.round(lay!.n * lay!.wide * 4)) << 8, lay!.concrete ? PANELS : STREET]);

/** The point off metres to the right of a freeway, at s metres along the piece of it that ends at bend i. */
function corner(l: Line, i: number, s: number, off: number): [number, number] {
  const { p, lay } = l, t = (s - l.s[i - 1]) / (l.s[i] - l.s[i - 1] || 1), { nx, nz } = lay!;
  return [mix(p[i * 2 - 2] + nx[i - 1] * off, p[i * 2] + nx[i] * off, t), mix(p[i * 2 - 1] + nz[i - 1] * off, p[i * 2 + 1] + nz[i] * off, t)];
}
/** Calls put for each straight bit between two lines along a freeway, from s0 to s1. Both, and the line that the pattern follows, are given at each bend. */
function swath(l: Line, s0: number, s1: number, a: (i: number) => number, b: (i: number) => number, put: Put, rgb: number, kind: number, mid = (i: number) => (a(i) + b(i)) / 2) {
  const { s } = l;
  for (let i = 1; i < s.length; i++) {
    const from = Math.max(s0, s[i - 1]), till = Math.min(s1, s[i]), long = s[i] - s[i - 1];
    if (till - from < 0.02) continue;
    const at = (v: number, o: (i: number) => number) => corner(l, i, v, mix(o(i - 1), o(i), (v - s[i - 1]) / long)), [x, z] = at(s[i - 1], mid), [u, v] = at(s[i], mid), d = Math.hypot(u - x, v - z) || 1, dx = (u - x) / d, dz = (v - z) / d;
    put([...at(from, a), ...at(till, a), ...at(till, b), ...at(from, b)], rgb, kind, { x: x - dx * (l.lay!.from + s[i - 1]), z: z - dz * (l.lay!.from + s[i - 1]), dx, dz });
  }
}
/** How far to the right the middle of all lanes is. */
const middle = (l: Line) => (i: number) => l.lay!.first[i] + (l.lay!.n * l.lay!.wide) / 2;

/** Lanes and shoulders as flat shapes, and the outer edges of both. */
export function layers(l: Line): { roads: Piece[]; edges: Edge[] } {
  const roads: Piece[] = [], edges: Edge[] = [], { a, b, half } = l.lay!, add = (beside: boolean): Put => (poly, _, __, f) => { roads.push({ poly, f, own: 0, of: l, beside }); };
  swath(l, 0, l.len, (i) => a[i], (i) => b[i], add(false), 0, 0, middle(l));
  // The shoulders reach a little under the lanes, so that no hairline shows between them.
  swath(l, 0, l.len, (i) => -half[i], (i) => a[i] + 0.02, add(true), 0, 0);
  swath(l, 0, l.len, (i) => b[i] - 0.02, (i) => half[i], add(true), 0, 0);
  for (const side of [-1, 1]) swath(l, 0, l.len, (i) => side * half[i], (i) => side * half[i], ([ax, az, bx, bz], _, __, f) => edges.push({ ax, az, bx, bz, nx: -f.dz * side, nz: f.dx * side, of: l }), 0, 0);
  return { roads, edges };
}
/** Where a ramp ends at a street its edges swing round into those of the street. */
export function mouths(l: Line, lines: Line[]): { roads: Piece[]; edges: Edge[] } {
  const roads: Piece[] = [], edges: Edge[] = [], N = 6;
  for (const c of l.cross) {
    const o = lines[c.other], t = o.cross.find((k) => lines[k.other] === l);
    if (c.rank > 5 || o.rank < 2 || !t) continue;
    const a = spot(l, c.s), b = spot(o, t.s), sin = Math.abs(a.dx * b.dz - a.dz * b.dx), A = halfAt(l, c.s) / sin, B = o.half / sin, far = 6;
    if (sin < 0.5) continue;
    for (const da of [-1, 1]) for (const db of [-1, 1]) {
      if (c.s + da * (B + far) < 0 || c.s + da * (B + far) > l.len || t.s + db * (A + far) < 0 || t.s + db * (A + far) > o.len) continue;
      const ux = a.dx * da, uz = a.dz * da, vx = b.dx * db, vz = b.dz * db, x = a.x + ux * B + vx * A, z = a.z + uz * B + vz * A, f = { x: a.x - a.dx * c.s, z: a.z - a.dz * c.s, dx: a.dx, dz: a.dz };
      const at = (k: number) => { const q = k / N, m = far * (1 - q) ** 2, n = far * q * q; return [x + ux * m + vx * n, z + uz * m + vz * n]; }, tip = [x - (ux + vx) * 0.4, z - (uz + vz) * 0.4];
      for (let k = 0; k < N; k++) {
        const [px, pz] = at(k), [qx, qz] = at(k + 1), d = Math.hypot(qx - px, qz - pz) || 1, e = (qz - pz) * (px - x) - (qx - px) * (pz - z) > 0 ? 1 : -1;
        roads.push({ poly: [...tip, px, pz, qx, qz], f, own: 0, of: l, beside: true });
        edges.push({ ax: px, az: pz, bx: qx, bz: qz, nx: ((qz - pz) / d) * e, nz: (-(qx - px) / d) * e, of: l });
      }
    }
  }
  return { roads, edges };
}
/** From far away all of it is one strip. */
export function whole(l: Line, put: Put) { swath(l, 0, l.len, (i) => -l.lay!.half[i], (i) => l.lay!.half[i], put, ...madeOf(l), middle(l)); }
/** Stones and dry grass along the edge, where no other road or barrier is. */
export function verges(l: Line, put: Put) {
  const { half } = l.lay!;
  for (const side of [-1, 1]) for (const [a, b] of rest(l, side)) swath(l, a, b, (i) => side * (half[i] - 0.05), (i) => side * (half[i] + 0.9), put, 0x8d8468, DIRT);
}
/** Those parts of a side at which something else is not in the way. */
function rest(l: Line, side: number): [number, number][] {
  const out: [number, number][] = [];
  let from = 0;
  for (const [, a, b] of l.lay!.shut.filter((e) => e[0] === side).sort((p, q) => p[1] - q[1])) { if (a > from) out.push([from, a]); from = Math.max(from, b); }
  if (from < l.len) out.push([from, l.len]);
  return out;
}

/** A ramp ends at a street, and its lines and barriers so and so far before that. */
function clear(l: Line, room: number): [number, number][] {
  const out: [number, number][] = [];
  let from = 0;
  for (const c of l.cross) if (c.rank > 1 && c.rank < 6) { if (c.s - c.half - room > from) out.push([from, c.s - c.half - room]); from = Math.max(from, c.s + c.half + room); }
  if (from < l.len) out.push([from, l.len]);
  return out;
}

/** Lines as the American handbook for them (MUTCD) has it: yellow on the left, white on the right, ten feet of paint every forty, and short wide dots along a lane that only leaves. */
const DASH = 3.05, EVERY = 12.2, DOT = 0.92, DOTS = 3.66;
export function markLanes(l: Line, put: Put, region: Region) {
  const lay = l.lay!, { n, wide, kinds, first, a, b, from } = lay, free = clear(l, 0.6);
  const solid = (off: (i: number) => number, w: number, rgb: number, s0: number, s1: number) => { for (const [p, q] of free) swath(l, Math.max(p, s0), Math.min(q, s1), (i) => off(i) - w / 2, (i) => off(i) + w / 2, put, rgb, PAINT); };
  const broken = (off: (i: number) => number, w: number, rgb: number, s0: number, s1: number, on: number, every: number) => { for (let s = Math.ceil((from + s0) / every) * every - from; s < s1; s += every) if (s + on <= s1 + 0.1) solid(off, w, rgb, s, s + on); };
  for (const side of [-1, 1]) {
    // Just outside the lanes, so that it is not lost where another road lies beside them.
    const off = (i: number) => (side < 0 ? a[i] : b[i]) + side * 0.09, usual = side < 0 && l.oneway && region.yellow ? YELLOW : WHITE;
    let s = 0;
    for (const [, p, q, kind] of [...lay.edges.filter((e) => e[0] === side).sort((x, y) => x[1] - y[1]), [side, l.len, l.len, 0]]) {
      if (p > s) solid(off, 0.15, usual, s, p);
      const at = Math.max(p, s);
      if (q > at) { if (kind === 1) solid(off, 0.2, WHITE, at, q); else if (kind === 2) broken(off, 0.2, WHITE, at, q, DOT, DOTS); }
      s = Math.max(s, q);
    }
  }
  for (let i = 1; i < n; i++) {
    const off = (k: number) => first[k] + i * wide, [x, y] = [kinds[i - 1], kinds[i]], leaves = (c: string) => c === 'l' || c === 'r';
    for (const [p, q] of there(l, off)) {
      if (x === 'c' || y === 'c') { const o = x === 'c' ? 0.09 : -0.09; solid((k) => off(k) + o, 0.11, YELLOW, p, q); broken((k) => off(k) - o, 0.11, YELLOW, p, q, DASH, EVERY); }
      else if (i === lay.back && !l.oneway) for (const o of [-0.13, 0.13]) solid((k) => off(k) + o, 0.11, region.yellow ? YELLOW : WHITE, p, q);
      else if ((x === 'p') !== (y === 'p') || (x === 'b') !== (y === 'b')) solid(off, 0.2, WHITE, p, q);
      else if (leaves(x) !== leaves(y)) broken(off, 0.2, WHITE, p, q, DOT, DOTS);
      else broken(off, 0.12, WHITE, p, q, DASH, EVERY);
    }
  }
  // Diamonds for those who share a car.
  for (let i = 0; i < n; i++) if (kinds[i] === 'p') for (const [p, q] of there(l, (k) => first[k] + (i + 1) * wide)) for (let s = Math.ceil((from + p) / 160) * 160 - from; s < q - 4; s += 160) if (s > p) {
    const k = bend(l, s), o = mix(first[k - 1], first[k], (s - l.s[k - 1]) / (l.s[k] - l.s[k - 1] || 1)) + (i + 0.5) * wide;
    shape(l, put, [[0, 0, 1.85, 0.5], [1.85, 0.5, 3.7, 0], [3.7, 0, 1.85, -0.5], [1.85, -0.5, 0, 0]].map(([u, v, U, V]) => [s + u, o + v, s + U, o + V]), 0.13);
  }
  // Slanting stripes in the wedge before a ramp. They point toward the place where the two part.
  for (let i = 1; i < lay.gore.length; i++) {
    const [s, side, gap] = lay.gore[i], [t, other, less] = lay.gore[i - 1];
    if (other !== side || Math.min(gap, less) < 1 || Math.abs(s - t) > 9) continue;
    const k = bend(l, s), edge = side < 0 ? mix(a[k - 1], a[k], 0.5) : mix(b[k - 1], b[k], 0.5), way = Math.sign((gap - less) * (s - t)) || 1;
    if (free.some(([p, q]) => s > p + 3 && s < q - 3)) shape(l, put, [0.25, gap - 0.25].map((e) => [s, edge + side * gap * 0.5, s + way * gap * 0.45, edge + side * e]), 0.35);
  }
}
/** From where to where a line between two lanes has a lane on both sides. */
function there(l: Line, off: (i: number) => number): [number, number][] {
  const { a, b } = l.lay!, out: [number, number][] = [], room = (i: number) => Math.min(off(i) - a[i], b[i] - off(i)) - 1.6;
  for (let i = 1; i < l.s.length; i++) {
    const r = room(i - 1), q = room(i), t = r / (r - q || 1), [s0, s1] = [l.s[i - 1], l.s[i]];
    if (r < 0 && q < 0) continue;
    const from = r < 0 ? mix(s0, s1, t) : s0, till = q < 0 ? mix(s0, s1, t) : s1, last = out[out.length - 1];
    if (last && from - last[1] < 0.01) last[1] = till; else out.push([from, till]);
  }
  return out;
}
function bend(l: Line, s: number) { let i = 1; while (i < l.s.length - 1 && l.s[i] < s) i++; return i; }
/** Strips of paint from one place to another, each as metres along and metres to the right. */
function shape(l: Line, put: Put, list: number[][], w: number) {
  for (const [s, o, t, p] of list) {
    const [ax, az] = corner(l, bend(l, s), s, o), [bx, bz] = corner(l, bend(l, t), t, p), d = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / d, dz = (bz - az) / d, x = (-dz * w) / 2, z = (dx * w) / 2;
    put([ax - x, az - z, bx - x, bz - z, bx + x, bz + z, ax + x, az + z], WHITE, PAINT, { x: ax, z: az, dx, dz });
  }
}

/** Half the width of a barrier and the height there, from its foot up: a wheel climbs along the foot instead of hitting a wall. */
const FORM = [[0.3, 0], [0.14, 0.33], [0.08, 0.86]];
/** Walls of concrete with a sloping foot, seen from both sides, along points of x, y, z and height. off: how far their middle lies to the right. */
function barrier(out: Surf, pts: number[][], near: boolean, solid: number[] | null) {
  const form = near ? FORM : [FORM[0], FORM[2]], n = pts.length, ways = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [-(b[2] - a[2]) / l, (b[0] - a[0]) / l]; });
  for (let i = 1, u = 0; i < n; i++) {
    const [ax, ay, az, ah] = pts[i - 1], [bx, by, bz, bh] = pts[i], [px, pz] = ways[i - 1], [qx, qz] = ways[i], long = Math.hypot(bx - ax, bz - az), y = (h: number, top: number) => (h ? (h / 0.86) * top : -0.1);
    if (long < 0.05) continue;
    for (const e of [-1, 1]) for (let k = 1; k < form.length; k++) {
      const [w, h] = form[k - 1], [v, g] = form[k];
      face(out, ax + px * w * e, ay + y(h, ah), az + pz * w * e, bx + qx * w * e, by + y(h, bh), bz + qz * w * e, bx + qx * v * e, by + y(g, bh), bz + qz * v * e, ax + px * v * e, ay + y(g, ah), az + pz * v * e, px * e, 0.2, pz * e, u, u + long, 0.86 - h, 0.86 - h, 0.86 - g, 0.86 - g, CONCRETE, CAST);
    }
    const w = FORM[2][0];
    face(out, ax + px * w, ay + ah, az + pz * w, bx + qx * w, by + bh, bz + qz * w, bx - qx * w, by + bh, bz - qz * w, ax - px * w, ay + ah, az - pz * w, 0, 1, 0, u, u + long, 0, 0, 0.1, 0.1, CONCRETE, CAST);
    u += long;
    solid?.push(ax, az, bx, bz);
  }
}
/** Points along one side of a freeway from s0 to s1, so and so far beyond its edge, that come down to the ground at an end that is not shut. */
function along(l: Line, side: number, s0: number, s1: number, out: number, y: (x: number, z: number, s: number) => number, step: number, high: number): number[][] {
  const { half } = l.lay!, marks = [s0, s1, s0 + 5, s1 - 5, ...l.s].filter((s) => s >= s0 && s <= s1).sort((a, b) => a - b), ss: number[] = [s0];
  for (const m of marks) { const a = ss[ss.length - 1], n = Math.ceil((m - a) / step); if (m - a > 0.4 || m === s1) for (let k = 1; k <= n; k++) ss.push(mix(a, m, k / n)); }
  const down = (s: number) => Math.min(s0 > 0.2 ? smooth(0, 5, s - s0) : 1, s1 < l.len - 0.2 ? smooth(0, 5, s1 - s) : 1);
  return ss.map((s) => { const i = bend(l, s), t = (s - l.s[i - 1]) / (l.s[i] - l.s[i - 1] || 1), [x, z] = corner(l, i, s, side * (mix(half[i - 1], half[i], t) + out)); return [x, y(x, z, s), z, Math.max(0.08, high * down(s))]; });
}
/** One barrier between two carriageways, in the middle of the paving that they share. y: the height of the road there. */
export function between(l: Line, y: (x: number, z: number, s: number) => number, out: Surf, near: boolean, solid: number[] | null) {
  for (const [side, from, till] of l.lay!.bars) for (const [p, q] of clear(l, 8)) for (const [a, b] of [[Math.max(p, from), Math.min(q, till)]]) if (b - a > 0.5) barrier(out, along(l, side, a, b, 0, y, near ? 6.5 : 26, 0.86), near, solid);
}
/** Along the outer edges: a rail of steel where the ground falls away, and a barrier before a house or the water. None where another road lies beside it. */
export function guard(l: Line, g: Ground, mask: Mask, /** Whether a road, a path or a deck is in the way. */ taken: (x: number, z: number) => boolean, out: Surf, solid: number[]) {
  const { half } = l.lay!, y = (x: number, z: number) => g.height(x, z) + 0.05, step = 4;
  for (const side of [-1, 1]) for (const [p, q] of rest(l, side)) for (const [from, till] of clear(l, 8)) {
    const a = Math.max(p, from), b = Math.min(q, till);
    if (b - a < 14) continue;
    // 0 nothing, 1 a rail, 2 a barrier, -1 no room for either.
    const need = Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, n) => {
      const s = a + n * step, i = bend(l, s), t = (s - l.s[i - 1]) / (l.s[i] - l.s[i - 1] || 1), h = mix(half[i - 1], half[i], t), at = (o: number) => corner(l, i, s, side * (h + o)), [x, z] = at(0.9);
      if (x < 0 || z < 0 || x > g.size || z > g.size || taken(x, z)) return -1;
      const hard = [1.4, 2.6, 3.8].some((o) => mask.at(...at(o)) & (HOUSE | WATER));
      return hard ? 2 : g.height(x, z) - Math.min(g.height(...at(4)), g.height(...at(8))) > 1.9 ? 1 : 0;
    });
    for (let i = 0; i < need.length; i++) {
      if (need[i] < 1) continue;
      let k = i, last = i;
      while (k + 1 < need.length && need[k + 1] >= 0 && k - last < 6) { k++; if (need[k] > 0) last = k; }
      let from = i, till = last;
      for (let n = 0; n < 2; n++) { if (need[from - 1] >= 0) from--; if (need[till + 1] >= 0) till++; }
      const hard = need.slice(i, last + 1).some((v) => v === 2), s0 = a + from * step, s1 = a + till * step;
      if (s1 - s0 > 14) { if (hard) barrier(out, along(l, side, s0, s1, 0.35, y, 6.5, 0.82), true, solid); else rail(out, along(l, side, s0, s1, 0.35, y, 6.5, 0.7), side, solid); }
      i = k;
    }
  }
}
/** A beam of steel on short posts. */
function rail(out: Surf, pts: number[][], side: number, solid: number[]) {
  for (let i = 1, u = 0; i < pts.length; i++) {
    const [ax, ay, az, ah] = pts[i - 1], [bx, by, bz, bh] = pts[i], long = Math.hypot(bx - ax, bz - az);
    if (long < 0.05) continue;
    const dx = (bx - ax) / long, dz = (bz - az) / long, nx = -dz * side, nz = dx * side;
    // Bent in the middle, so that light falls on its two halves differently.
    for (const e of [-1, 1]) for (const [lo, hi, o, p] of [[0.31, 0.15, 0.04, 0], [0.15, 0, 0, 0.04]]) face(out, ax + nx * o * e, ay + ah - lo, az + nz * o * e, bx + nx * o * e, by + bh - lo, bz + nz * o * e, bx + nx * p * e, by + bh - hi, bz + nz * p * e, ax + nx * p * e, ay + ah - hi, az + nz * p * e, nx * e, lo > 0.2 ? -0.25 : 0.25, nz * e, u, u + long, lo, lo, hi, hi, ZINC, PLAIN);
    for (let s = Math.ceil(u / 3.8) * 3.8 - u; s < long; s += 3.8) {
      const t = s / long, x = mix(ax, bx, t) + nx * 0.12, z = mix(az, bz, t) + nz * 0.12, y = mix(ay, by, t), h = mix(ah, bh, t);
      for (const [X, Z, U, V] of [[dx * 0.08, dz * 0.08, nx * 0.07, nz * 0.07], [nx * 0.07, nz * 0.07, dx * 0.08, dz * 0.08]]) for (const e of [-1, 1]) face(out, x + X + U * e, y - 0.2, z + Z + V * e, x - X + U * e, y - 0.2, z - Z + V * e, x - X + U * e, y + h - 0.02, z - Z + V * e, x + X + U * e, y + h - 0.02, z + Z + V * e, U * e, 0, V * e, 0, 0.1, 0, 0, h, h, 0x6d655a, PLAIN);
    }
    u += long;
    solid.push(ax, az, bx, bz);
  }
}
