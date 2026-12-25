import { clamp, hash, mix, smooth, tint } from '../shared/geo';
import type { Terraced } from '../shared/region';
import { type Ground, GRASS, LAWN, type Mask, MEADOW, PEBBLES, PLAIN, ROAD, type Surf } from './geom';
import { lengths } from './ways';
import { Trim } from './trim';

// Land that was built: long strips of lawn and meadow between leaning walls of concrete slabs, that run on over a street
// and a railway as if nothing was there, and one broad path that goes down over them in a zigzag. The Olympic Sculpture
// Park in Seattle is such a place. The ground below stays as it is, so whatever drives there goes on driving there.

type V = [number, number, number];
/** A strip lies level from side to side and runs evenly from one end to the other. */
interface Strip { ax: number; az: number; ya: number; bx: number; bz: number; yb: number; half: number; len: number; dx: number; dz: number; meadow: boolean; /** Nothing holds it up but its ends. */ over: boolean }

/** Slabs of the walls: how long and how high one is. How thick a strip is that spans something. */
const LONG = 4.6, HIGH = 1.5, THICK = 1.1, /** Two strips this close in height belong together. */ SAME = 1.3;
const STONE = 0xaaa69c, STEEL = 0x6d7274;

/** Lays the streets below such a place as low as they are. x and z: where its middle lies in the tile. */
export function sink(t: Terraced, g: Ground, x: number, z: number) {
  for (const [half, ...p] of t.streets) {
    const flat = half + g.cell * 0.7, out = flat + 10, c = g.cell, n = g.n + 1;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let far = out, y = 0;
      for (let k = 3; k < p.length; k += 3) {
        const ax = p[k - 3] + x, az = p[k - 2] + z, dx = p[k] + x - ax, dz = p[k + 1] + z - az, u = clamp(((i * c - ax) * dx + (j * c - az) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(ax + dx * u - i * c, az + dz * u - j * c);
        if (d < far) { far = d; y = mix(p[k - 1], p[k + 2], u); }
      }
      if (far < out) g.h[j * n + i] = Math.min(g.h[j * n + i], mix(y, g.h[j * n + i], smooth(flat, out, far)));
    }
  }
  g.resetSlopes();
}

export class Terraces {
  private strips: Strip[]; /** Around all of it, with room to spare: most of the tile lies outside, and whoever asks for that gets a quick answer. */ private box: number[];
  /** The same rounded bends as the paving, for the lamps along it. */
  readonly paths: { p: number[]; s: number[]; half: number }[] = [];
  readonly bases: number[][][] = [];
  /** What nobody can pass, in the tile. */ readonly solid: number[] = [];
  constructor(private t: Terraced, private x: number, private z: number) {
    this.strips = t.strips.map(([a, b, ya, c, d, yb, half, what = 0]) => { const len = Math.hypot(c - a, d - b); return { ax: a + x, az: b + z, ya, bx: c + x, bz: d + z, yb, half, len, dx: (c - a) / len, dz: (d - b) / len, meadow: what === 1, over: what === 2 }; });
    const all = this.strips.map((s) => this.ring(s)).flat(), xs = all.filter((_, i) => i % 2 === 0), zs = all.filter((_, i) => i % 2); this.box = [Math.min(...xs) - 4, Math.min(...zs) - 4, Math.max(...xs) + 4, Math.max(...zs) + 4];
  }
  /** Corners of a strip as seen from above. */
  private ring({ ax, az, bx, bz, dx, dz, half: h }: Strip): number[] { return [ax - dz * h, az + dx * h, bx - dz * h, bz + dx * h, bx + dz * h, bz - dx * h, ax + dz * h, az - dx * h]; }
  private at(s: Strip, x: number, z: number, pad: number): number {
    const u = (x - s.ax) * s.dx + (z - s.az) * s.dz, v = Math.abs((z - s.az) * s.dx - (x - s.ax) * s.dz);
    return u < -pad || u > s.len + pad || v > s.half + pad ? -Infinity : mix(s.ya, s.yb, clamp(u / s.len, 0, 1));
  }
  private far(x: number, z: number) { const b = this.box; return x < b[0] || z < b[1] || x > b[2] || z > b[3]; }
  /** The highest strip at a place, and how high it lies there. */
  private high(x: number, z: number, but?: Strip, among = this.strips): [number, Strip | null] {
    let y = -Infinity, on: Strip | null = null;
    if (!this.far(x, z)) for (const s of among) if (s !== but) { const h = this.at(s, x, z, 0); if (h > y) { y = h; on = s; } }
    return [y, on];
  }
  top(x: number, z: number) { return this.high(x, z)[0]; }
  /** Tells what is built where: lawn, with a way over it. */
  mark(mask: Mask) {
    for (const s of this.strips) if (!s.over) mask.fill([this.ring(s)], LAWN);
    for (const [half, ...p] of this.t.paths) for (let i = 2; i < p.length; i += 2) { const l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); for (let d = 0; d <= l; d += 1.2) mask.disc(mix(p[i - 2], p[i], d / l) + this.x, mix(p[i - 1], p[i + 1], d / l) + this.z, half + 0.6, ROAD); }
  }
  /** Does most of a way from the map lie here? Then it is the way that is built here anew. */
  has(at: (t: number) => { x: number; z: number }) { return [0.2, 0.5, 0.8].filter((t) => { const q = at(t); return this.top(q.x, q.z) > -Infinity; }).length > 1; }
  /** The underside of what spans a street there, like that of the bridges. Nor does anything tall stand right in front of a wall. */
  over(x: number, z: number, pad: number): number {
    let y = Infinity;
    if (this.far(x, z)) return y;
    for (const s of this.strips) { const h = this.at(s, x, z, s.over ? pad : 1.6); if (h > -Infinity) { if (s.over) y = Math.min(y, h - THICK); else if (this.top(x, z) === -Infinity) return -Infinity; } }
    return y;
  }
  /** Sets on the lawn what was planted on the ground below it. list: n numbers for each thing, of which the first three are its place. */
  lift(list: number[], n: number, x0: number, z0: number) {
    for (let i = 0; i < list.length; i += n) { const [y, on] = this.high(list[i] - x0, list[i + 2] - z0); if (on && !on.over && y > list[i + 1]) list[i + 1] = y - 0.03; }
  }
  /** Where the meadows are: two corners of each. */
  get tall(): number[][] { return this.strips.filter((s) => s.meadow).map((s) => { const r = this.ring(s), x = r.filter((_, i) => i % 2 === 0), z = r.filter((_, i) => i % 2); return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)]; }); }
  /** To ride on: x, y, z of the middle line. */
  get ways() { return this.strips.map((s) => ({ pts: [s.ax, s.ya, s.az, s.bx, s.yb, s.bz], half: s.half, raised: !s.over })); }

  build(g: Ground, seed: number, lawn: number, wild: number, out: { green: Surf; walk: Surf; stone: Surf }, bits: number[]) {
    const trim = new Trim(out.stone, bits);
    for (const [n, s] of this.strips.entries()) {
      const [px, pz, qx, qz, rx, rz, tx, tz] = this.ring(s), pieces = Math.ceil(s.len / 14), on = (a: number, b: number, t: number) => mix(a, b, t);
      for (let i = 0; i < pieces; i++) {
        const a = i / pieces, b = (i + 1) / pieces, id = ([[px, pz, qx, qz, a], [px, pz, qx, qz, b], [tx, tz, rx, rz, b], [tx, tz, rx, rz, a]] as const).map(([e, f, u, v, k]) => { const x = on(e, u, k), z = on(f, v, k); return out.green.vert(x, on(s.ya, s.yb, k), z, 0, 1, 0, x, z, s.meadow ? wild : lawn, s.meadow ? MEADOW : GRASS); });
        out.green.quad(id[0], id[1], id[2], id[3]);
      }
      if (s.over) trim.face([px, s.ya - THICK, pz], [qx, s.yb - THICK, qz], [rx, s.yb - THICK, rz], [tx, s.ya - THICK, tz], [0, -1, 0], 0x8f8b82, PLAIN);
      this.edge(s, trim, g, px, pz, s.ya, qx, qz, s.yb, -s.dz, s.dx, false, seed + n * 7);
      this.edge(s, trim, g, rx, rz, s.yb, tx, tz, s.ya, s.dz, -s.dx, false, seed + n * 7 + 1);
      this.edge(s, trim, g, qx, qz, s.yb, rx, rz, s.yb, s.dx, s.dz, true, seed + n * 7 + 2);
      this.edge(s, trim, g, tx, tz, s.ya, px, pz, s.ya, -s.dx, -s.dz, true, seed + n * 7 + 3);
    }
    for (const p of this.t.paths) this.path(p, g, out.walk);
    for (const [x, z, w, d, h, turn] of this.t.plinths) this.plinth(x + this.x, z + this.z, w / 2, d / 2, h, (turn * Math.PI) / 180, g, trim);
  }

  /** One side of a strip, from a to b, looking towards n. */
  private edge(s: Strip, trim: Trim, g: Ground, ax: number, az: number, ya: number, bx: number, bz: number, yb: number, nx: number, nz: number, end: boolean, seed: number) {
    const len = Math.hypot(bx - ax, bz - az), many = Math.max(1, Math.round(len / LONG)), dx = (bx - ax) / len, dz = (bz - az) / len, foot = (x: number, z: number) => g.height(clamp(x, 0, g.size), clamp(z, 0, g.size)) - 0.3;
    for (let i = 0; i < many; i++) {
      const a = (i / many) * len, b = ((i + 1) / many) * len, y0 = mix(ya, yb, i / many), y1 = mix(ya, yb, (i + 1) / many), m = (a + b) / 2, mx = ax + dx * m + nx * 0.4, mz = az + dz * m + nz * 0.4, [next, on] = this.high(mx, mz, s);
      const at = (u: number, off: number, y: number): V => [ax + dx * u + nx * off, y, az + dz * u + nz * off], tone = tint(STONE, hash(seed, i, 2) < 0.5 ? 0x8f8a7f : 0xbdb8ac, hash(seed, i) * 0.45);
      const joined = on && Math.abs(next - (y0 + y1) / 2) < SAME;
      if (on && (next > y0 + SAME || (joined && (s.over || !on.over)))) continue;
      // Below something that spans a street the wall goes on, up to its underside.
      const less = joined ? THICK : 0, t0 = y0 - less, t1 = y1 - less;
      let f0 = foot(ax + dx * a + nx, az + dz * a + nz), f1 = foot(ax + dx * b + nx, az + dz * b + nz);
      if (s.over && !end) { f0 = t0 - THICK; f1 = t1 - THICK; }
      if (Math.max(t0 - f0, t1 - f1) < 0.55) continue;
      if (!s.over || end) { this.solid.push(ax + dx * a, az + dz * a, ax + dx * b, az + dz * b); }
      // Each slab leans, and laps over the next one like a scale.
      const rows = Math.max(1, Math.round((t0 + t1 - f0 - f1) / 2 / HIGH));
      for (let r = 0; r < rows; r++) {
        const p = r / rows, q = (r + 1) / rows, lap = 0.13, o = (k: number, y: number, t: number) => 0.02 + (t - y) * 0.055 + r * 0.035 + k * lap, a0 = mix(t0, f0, p), a1 = mix(t0, f0, q), b0 = mix(t1, f1, p), b1 = mix(t1, f1, q);
        trim.face(at(a, o(0, a1, t0), a1), at(b, o(1, b1, t1), b1), at(b, o(1, b0, t1), b0), at(a, o(0, a0, t0), a0), [nx, 0.06, nz], tone, PLAIN, i * LONG + r * 1.7);
        trim.face(at(b, 0, b1), at(b, o(1, b1, t1), b1), at(b, o(1, b0, t1), b0), at(b, 0, b0), [dx, 0, dz], tone, PLAIN);
        if (r) trim.face(at(a, o(0, a0, t0) - 0.035, a0), at(b, o(1, b0, t1) - 0.035, b0), at(b, o(1, b0, t1), b0), at(a, o(0, a0, t0), a0), [0, 1, 0], tone, PLAIN);
      }
      // Seen from below the span as well.
      if (s.over && end) trim.face(at(a, -0.4, f0), at(b, -0.4, f1), at(b, -0.4, t1 - THICK), at(a, -0.4, t0 - THICK), [-nx, 0, -nz], 0x8f8b82, PLAIN, i * LONG);
      if (less) continue;
      const c = end ? 0.015 : 0.12; // The path runs over the ends.
      trim.face(at(a, -0.34, t0 + c), at(b, -0.34, t1 + c), at(b, 0.17, t1 + c), at(a, 0.17, t0 + c), [0, 1, 0], STONE, PLAIN, i * LONG);
      trim.face(at(a, 0.17, t0 - 0.1), at(b, 0.17, t1 - 0.1), at(b, 0.17, t1 + c), at(a, 0.17, t0 + c), [nx, 0, nz], STONE, PLAIN, i * LONG);
      trim.face(at(a, -0.34, t0 - 0.05), at(b, -0.34, t1 - 0.05), at(b, -0.34, t1 + c), at(a, -0.34, t0 + c), [-nx, 0, -nz], STONE, PLAIN, i * LONG);
      if (Math.max(t0 - f0, t1 - f1) < 1.5) continue;
      trim.bar(at(a, -0.1, t0 + c), at(a, -0.1, t0 + 1.06), 0.022, STEEL);
      for (const h of [0.45, 0.75, 1.05]) trim.bar(at(a, -0.1, t0 + h), at(b, -0.1, t1 + h), h > 1 ? 0.02 : 0.006, STEEL);
    }
  }

  /** The path: on its right poured concrete, on its left fine gravel, and an edge of steel between them. */
  private path([half, ...p]: number[], g: Ground, walk: Surf) {
    // Bends are round.
    const line: [number, number][] = [], P = (i: number): [number, number] => [p[i * 2] + this.x, p[i * 2 + 1] + this.z], n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const b = P(i);
      if (!i || i === n - 1) { line.push(b); continue; }
      const a = P(i - 1), c = P(i + 1), la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), cut = Math.min(half * 2.6, la * 0.48, lc * 0.48);
      const u = [b[0] + ((a[0] - b[0]) / la) * cut, b[1] + ((a[1] - b[1]) / la) * cut], v = [b[0] + ((c[0] - b[0]) / lc) * cut, b[1] + ((c[1] - b[1]) / lc) * cut];
      for (let k = 0; k <= 8; k++) { const t = k / 8; line.push([(1 - t) ** 2 * u[0] + 2 * t * (1 - t) * b[0] + t * t * v[0], (1 - t) ** 2 * u[1] + 2 * t * (1 - t) * b[1] + t * t * v[1]]); }
    }
    const fine: [number, number][] = [line[0]];
    for (const q of line.slice(1)) { const [x, z] = fine[fine.length - 1], d = Math.hypot(q[0] - x, q[1] - z), m = Math.ceil(d / 1.2); if (d > 0.05) for (let k = 1; k <= m; k++) fine.push([mix(x, q[0], k / m), mix(z, q[1], k / m)]); }
    const points = fine.flat();
    this.paths.push({ p: points, s: lengths(points), half });
    // Where one strip lies a little higher than the next the path lies on the higher one.
    const lie = (x: number, z: number, dx: number, dz: number, on: Strip[]) => Math.max(...(on.length ? [this.high(x, z, undefined, on)[0], this.high(x + dx, z + dz, undefined, on)[0], this.high(x - dx, z - dz, undefined, on)[0]] : []), g.height(clamp(x, 0, g.size), clamp(z, 0, g.size)) + 0.06);
    const here = fine.map(([x, z]) => this.strips.filter((s) => this.at(s, x, z, half + 1.5) > -Infinity));
    // All of it goes into the layer of the pavements: from far away the lawn would win against anything in a lower one.
    for (const [from, to, lift, rgb, kind] of [[-half, -half * 0.06, 0.036, 0xb1ada3, PLAIN], [-half * 0.06, half, 0.022, 0xa0988a, PEBBLES], [-half * 0.06 - 0.03, -half * 0.06 + 0.03, 0.044, 0x4c4a47, PLAIN]]) {
      let s = 0, was: number[] | null = null;
      for (const [i, [x, z]] of fine.entries()) {
        const a = fine[Math.max(0, i - 1)], b = fine[Math.min(fine.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
        if (i) s += Math.hypot(x - fine[i - 1][0], z - fine[i - 1][1]);
        const many = Math.ceil((to - from) / 0.7), now = Array.from({ length: many + 1 }, (_, k) => { const o = mix(from, to, k / many), u = x + nx * o, v = z + nz * o; return walk.vert(u, lie(u, v, nz * 1.6, -nx * 1.6, here[i]) + lift, v, 0, 1, 0, s, o, rgb, kind); });
        if (was) for (let k = 0; k < many; k++) walk.quad(was[k], was[k + 1], now[k + 1], now[k]);
        was = now;
      }
    }
  }

  /** An empty base of concrete, or a low wall to sit on. */
  private plinth(x: number, z: number, w: number, d: number, h: number, turn: number, g: Ground, trim: Trim) {
    const c = Math.cos(turn), s = Math.sin(turn), at = (u: number, v: number) => [x + u * c - v * s, z + u * s + v * c], ends = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => at(u, v)), lie = ends.map(([u, v]) => Math.max(this.top(u, v), g.height(u, v)));
    this.bases.push([ends.flat()]);
    const top = Math.max(...lie) + h, foot = Math.min(...lie) - 0.2;
    for (const [i, [u, v]] of ends.entries()) { const [p, q] = ends[(i + 1) % 4], l = Math.hypot(p - u, q - v); trim.face([u, foot, v], [p, foot, q], [p, top, q], [u, top, v], [(q - v) / l, 0, -(p - u) / l], STONE, PLAIN, i * 3); this.solid.push(u, v, p, q); }
    trim.face([ends[0][0], top, ends[0][1]], [ends[1][0], top, ends[1][1]], [ends[2][0], top, ends[2][1]], [ends[3][0], top, ends[3][1]], [0, 1, 0], 0xb4b0a6, PLAIN);
  }
}
