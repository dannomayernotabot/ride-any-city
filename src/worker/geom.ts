import { standing } from '../shared/geo';
import { blocks } from '../shared/blocks';
import type { Mesh } from '../shared/types';

class Grow<T extends Float32Array | Int8Array | Uint8Array | Uint32Array> {
  n = 0;
  constructor(public a: T) {}
  room(k: number) {
    if (this.n + k <= this.a.length) return;
    const b = new (this.a.constructor as new (n: number) => T)(Math.max(this.a.length * 2, this.n + k));
    b.set(this.a as never);
    this.a = b;
  }
  done(): T { return this.a.slice(0, this.n) as T; }
}

/** What a surface is made of. The number travels in the fourth colour byte and the shader draws from it. */
export const ASPHALT = 0, SLABS = 1, GRASS = 2, DIRT = 3, PAINT = 4, GRAVEL = 5, SHINGLE = 6, PLAIN = 7, SAND = 8, LAND = 9, KERBSTONE = 10, IRON = 11, STONE = 12, /** Setts in rows, on roadways. */ SETTS = 13, /** Smaller ones in arcs, on squares. */ ARCS = 14, /** One rail in the street. */ TRACK = 15, /** Bare rock. */ ROCK = 16;
/** Kinds within a kind, for the sixteenths between two of them. On a STREET the colour is no colour: green is half its width in eighths of a metre. A GUTTER lies along a kerb, v is how far away that is, and red says whether it is of concrete. */
export const STREET = 1 / 16, GUTTER = 2 / 16, /** A street of concrete slabs. */ PANELS = 3 / 16, /** Loose stones, and a beach of them. */ PEBBLES = DIRT + 1 / 16, /** Grass that nobody mows, and grass that is mown for games. */ MEADOW = GRASS + 1 / 16, FIELD = GRASS + 2 / 16, STRAND = SAND + 1 / 16, /** Chips of bark. */ MULCH = DIRT + 2 / 16, /** The floor of a wood. */ FOREST = DIRT + 3 / 16, /** Concrete cast between boards. */ FORMED = PLAIN + 1 / 16, /** Bricks as American towns laid them on their streets: across, one row of broad ones and one of narrow ones in turn. */ COURSES = SETTS + 1 / 16;
/** Concrete out of doors. What hangs measures its second pattern number down from its upper edge, what stands measures it up from the ground. And wire mesh. They are finer kinds of stone and of iron: there is room for such between two whole numbers. */
export const CAST = 12.25, STAND = 12.375, /** The same, overgrown with ivy. */ GROWN = 12.5, MESH = 11.25;

export class Surf {
  pos = new Grow(new Float32Array(3072));
  nor = new Grow(new Int8Array(4096));
  uv = new Grow(new Float32Array(2048));
  col = new Grow(new Uint8Array(4096));
  idx = new Grow(new Uint32Array(4096));
  info: Grow<Float32Array> | null;
  count = 0;
  constructor(info = false) { this.info = info ? new Grow(new Float32Array(4096)) : null; }

  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, rgb: number, kind: number): number {
    const { pos, nor, uv, col } = this;
    pos.room(3); nor.room(4); uv.room(2); col.room(4);
    pos.a[pos.n++] = x; pos.a[pos.n++] = y; pos.a[pos.n++] = z;
    nor.a[nor.n++] = nx * 127; nor.a[nor.n++] = ny * 127; nor.a[nor.n++] = nz * 127; nor.a[nor.n++] = 0;
    uv.a[uv.n++] = u; uv.a[uv.n++] = v;
    col.a[col.n++] = rgb >> 16; col.a[col.n++] = (rgb >> 8) & 255; col.a[col.n++] = rgb & 255; col.a[col.n++] = Math.min(255, kind * 16);
    return this.count++;
  }
  more(a: number, b: number, c: number, d: number) {
    const i = this.info!;
    i.room(4);
    i.a[i.n++] = a; i.a[i.n++] = b; i.a[i.n++] = c; i.a[i.n++] = d;
  }
  tri(a: number, b: number, c: number) {
    const i = this.idx;
    i.room(3);
    i.a[i.n++] = a; i.a[i.n++] = b; i.a[i.n++] = c;
  }
  quad(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d); }
  mesh(size = 0): Mesh | undefined {
    if (!this.idx.n) return undefined;
    const indices = this.idx.a.subarray(0, this.idx.n);
    const idx = this.count < 65536 ? new Uint16Array(indices) : indices;
    const order = size && idx.length > 30000 ? blocks(this.pos.a, idx, size, 8) : { idx: idx === indices ? idx.slice() : idx };
    return { pos: this.pos.done(), nor: this.nor.done(), uv: this.uv.done(), col: this.col.done(), ...order, info: this.info?.done() };
  }
}

/** Height on a grid of triangles, each cell split from (1,0) to (0,1). Everything that asks for a height uses this same split. */
export function gridHeight(h: Float32Array, n: number, u: number, v: number): number {
  const i = Math.min(n - 1, Math.max(0, Math.floor(u))), j = Math.min(n - 1, Math.max(0, Math.floor(v)));
  const a = u - i, b = v - j, w = n + 1, o = j * w + i;
  return a + b <= 1
    ? h[o] + a * (h[o + 1] - h[o]) + b * (h[o + w] - h[o])
    : h[o + w + 1] + (1 - a) * (h[o + w] - h[o + w + 1]) + (1 - b) * (h[o + 1] - h[o + w + 1]);
}

/** Keeps the part of a convex polygon (x, z pairs) where a*x + b*z + c >= 0. */
export function cut(p: number[], a: number, b: number, c: number): number[] {
  const out: number[] = [], n = p.length;
  let px = p[n - 2], pz = p[n - 1], pd = a * px + b * pz + c;
  for (let i = 0; i < n; i += 2) {
    const x = p[i], z = p[i + 1], d = a * x + b * z + c;
    // An endpoint on the cut is already in the polygon.
    if ((d > 0 && pd < 0) || (d < 0 && pd > 0)) {
      const t = pd / (pd - d);
      out.push(px + (x - px) * t, pz + (z - pz) * t);
    }
    if (d >= 0) out.push(x, z);
    px = x; pz = z; pd = d;
  }
  return out;
}

/** The part of one flat shape that lies in another. Both are convex, and the second runs from x to z. */
export function within(shape: number[], part: number[]): number[] {
  let out = shape;
  for (let i = 0, j = part.length - 2; i < part.length && out.length > 4; j = i, i += 2) {
    const dx = part[i] - part[j], dz = part[i + 1] - part[j + 1];
    if (Math.abs(dx) + Math.abs(dz) > 1e-6) out = cut(out, -dz, dx, dz * part[j] - dx * part[j + 1]);
  }
  return out;
}

/** Where a pattern starts and which way it runs, so slabs and wheel tracks follow the street. */
export interface Frame { x: number; z: number; dx: number; dz: number }
const FLAT: Frame = { x: 0, z: 0, dx: 1, dz: 0 };

export class Ground {
  readonly cell: number;
  /** Squares with water in them: what is left of each as flat shapes, none if it is all water. */ readonly dry = new Map<number, number[][]>();
  constructor(readonly n: number, readonly size: number, readonly h: Float32Array) { this.cell = size / n; }

  height(x: number, z: number) { return gridHeight(this.h, this.n, x / this.cell, z / this.cell); }

  /** How a car stands on its four wheels, heading (dx, dz): its height, its pitch and its lean. */
  stand(x: number, z: number, dx: number, dz: number): [number, number, number] { return standing((a, b) => this.height(x + dx * a - dz * b, z + dz * a + dx * b)); }

  // Roads, paint and pavements all interpolate the same slopes. Wait until the heights are final.
  private slopes?: Float64Array;
  resetSlopes() { this.slopes = undefined; }
  private gradients() {
    const w = this.n + 1, h = this.h, out = new Float64Array(w * w * 2);
    for (let j = 0, q = 0; j < w; j++) for (let i = 0; i < w; i++, q++) {
      out[q * 2] = h[i < this.n ? q + 1 : q] - h[i ? q - 1 : q];
      out[q * 2 + 1] = h[j < this.n ? q + w : q] - h[j ? q - w : q];
    }
    return out;
  }
  normal(x: number, z: number): [number, number, number] {
    const n = this.n, u = Math.max(0, Math.min(n, x / this.cell)), v = Math.max(0, Math.min(n, z / this.cell));
    const i = Math.min(n - 1, Math.floor(u)), j = Math.min(n - 1, Math.floor(v)), a = u - i, b = v - j;
    const g = this.slopes ??= this.gradients(), p = (j * (n + 1) + i) * 2, q = p + 2 * (n + 1);
    const sx = (g[p] * (1 - a) + g[p + 2] * a) * (1 - b) + (g[q] * (1 - a) + g[q + 2] * a) * b;
    const sz = (g[p + 1] * (1 - a) + g[p + 3] * a) * (1 - b) + (g[q + 1] * (1 - a) + g[q + 3] * a) * b;
    const ny = 2 * this.cell, l = Math.sqrt(sx * sx + ny * ny + sz * sz);
    return [-sx / l, ny / l, -sz / l];
  }

  /**
   * Lays a flat convex shape on the hills. It is cut along the ground's own triangles, so it lies exactly on them
   * however steep the street is, and nothing pokes through. ashore: not where there is water.
   */
  drape(out: Surf, poly: number[], rgb: number, kind: number, lift: number, f: Frame = FLAT, ashore = false) {
    const { cell, n, h, dry } = this;
    let area = 0, x0 = Infinity, x1 = -Infinity;
    for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
      area += poly[j + 1] * poly[i] - poly[j] * poly[i + 1];
      x0 = Math.min(x0, poly[i]);
      x1 = Math.max(x1, poly[i]);
    }
    if (Math.abs(area) < 1e-4) return;
    for (let i = Math.max(0, Math.floor(x0 / cell)); i <= Math.min(n - 1, Math.ceil(x1 / cell) - 1); i++) {
      let strip = poly;
      if (x0 < i * cell) strip = cut(strip, 1, 0, -i * cell);
      if (strip.length > 4 && x1 > (i + 1) * cell) strip = cut(strip, -1, 0, (i + 1) * cell);
      if (strip.length < 6) continue;
      let z0 = Infinity, z1 = -Infinity;
      for (let k = 1; k < strip.length; k += 2) { z0 = Math.min(z0, strip[k]); z1 = Math.max(z1, strip[k]); }
      for (let j = Math.max(0, Math.floor(z0 / cell)); j <= Math.min(n - 1, Math.ceil(z1 / cell) - 1); j++) {
        let box = strip;
        if (z0 < j * cell) box = cut(box, 0, 1, -j * cell);
        if (box.length > 4 && z1 > (j + 1) * cell) box = cut(box, 0, -1, (j + 1) * cell);
        if (box.length < 6) continue;
        const c = (i + j + 1) * cell, w = n + 1, o = j * w + i;
        // No fold in the ground, no need to split every stripe and paving stone along the diagonal.
        const flat = Math.abs(h[o] + h[o + w + 1] - h[o + w] - h[o + 1]) < 0.0001;
        for (let s = 1; s >= (flat ? 1 : -1); s -= 2) {
          const whole = flat ? box : cut(box, -s, -s, s * c), parts = ashore ? dry.get(j * n + i) : undefined;
          if (whole.length < 6) continue;
          for (const half of parts ? parts.map((p) => within(whole, p)) : [whole]) {
            if (half.length < 6) continue;
            let first = -1, last = -1;
            for (let k = 0; k < half.length; k += 2) {
              const x = half[k], z = half[k + 1], a = x / cell - i, b = z / cell - j;
              const y = s > 0
                ? h[o] + a * (h[o + 1] - h[o]) + b * (h[o + w] - h[o])
                : h[o + w + 1] + (1 - a) * (h[o + w] - h[o + w + 1]) + (1 - b) * (h[o + 1] - h[o + w + 1]);
              const [nx, ny, nz] = this.normal(x, z), ex = x - f.x, ez = z - f.z;
              const id = out.vert(x, y + lift, z, nx, ny, nz, ex * f.dx + ez * f.dz, ez * f.dx - ex * f.dz, rgb, kind);
              if (first < 0) first = id;
              else if (last < 0) last = id;
              else {
                if (area > 0) out.tri(first, last, id); else out.tri(first, id, last);
                last = id;
              }
            }
          }
        }
      }
    }
  }
}

export const ROAD = 1, HOUSE = 2, WATER = 4, WOOD = 8, LAWN = 16, YARD = 32, BLOCK = 64, DRIVE = 128;

/** What stands where, one byte for each spot of about 0.8 m: keeps trees off the streets and streets off the houses. */
export class Mask {
  static readonly N = 2048;
  readonly a: Uint8Array;
  readonly k: number;
  constructor(size: number, readonly n = Mask.N) { this.k = n / size; this.a = new Uint8Array(n * n); }

  at(x: number, z: number): number {
    const i = Math.floor(x * this.k), j = Math.floor(z * this.k);
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? 0 : this.a[j * this.n + i];
  }
  /** Sets a mark on everything inside, or with `off` takes it away. */
  fill(rings: number[][], bit: number, off = false) {
    // Where each edge crosses the middle of a row, noted row by row. So an outline with thousands of corners costs no more than its length.
    const N = this.n, k = this.k, rows = this.rows;
    let low = N, high = -1;
    for (const r of rings) for (let i = 0, p = r.length - 2; i < r.length; p = i, i += 2) {
      const a = r[i + 1] * k - 0.5, b = r[p + 1] * k - 0.5, from = Math.max(0, Math.ceil(Math.min(a, b))), to = Math.min(N - 1, Math.ceil(Math.max(a, b)) - 1), step = (r[p] - r[i]) / (b - a);
      for (let j = from; j <= to; j++) (rows[j] ??= []).push((r[i] + (j - a) * step) * k);
      if (from <= to) { low = Math.min(low, from); high = Math.max(high, to); }
    }
    for (let j = low; j <= high; j++) {
      const xs = rows[j];
      if (!xs?.length) continue;
      xs.sort((a, b) => a - b);
      for (let q = 0; q + 1 < xs.length; q += 2) {
        const a = Math.max(0, Math.round(xs[q])), b = Math.min(N, Math.round(xs[q + 1]));
        for (let i = a; i < b; i++) { if (off) this.a[j * N + i] &= ~bit; else this.a[j * N + i] |= bit; }
      }
      xs.length = 0;
    }
  }
  private rows: number[][] = [];
  disc(x: number, z: number, r: number, bit: number) {
    const N = this.n, k = this.k, cx = x * k, cz = z * k, q = r * k;
    for (let j = Math.max(0, Math.floor(cz - q)); j <= Math.min(N - 1, cz + q); j++) {
      const w = Math.sqrt(q * q - (j + 0.5 - cz) ** 2), end = Math.min(N - 1, cx + w - 0.5);
      for (let i = Math.max(0, Math.ceil(cx - w - 0.5)); i <= end; i++) this.a[j * N + i] |= bit;
    }
  }
}
