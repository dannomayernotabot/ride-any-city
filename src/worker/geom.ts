import { clamp, standing } from '../shared/geo';
import { blocks } from '../shared/blocks';
import type { Mesh } from '../shared/types';

let lean = false;
/** Phones have no room for blocks that nobody has tidied up yet. */
export const thrifty = (on: boolean) => { lean = on; };
class Grow<T extends Float32Array | Int8Array | Uint8Array | Uint32Array> {
  n = 0;
  constructor(public a: T) {}
  room(k: number) {
    if (this.n + k <= this.a.length) return;
    const Kind = this.a.constructor as new (n: number | ArrayBuffer) => T, n = Math.max(this.a.length * 2, this.n + k), old = this.a.buffer as ArrayBuffer & { transfer?(bytes: number): ArrayBuffer };
    // Handed over where the browser can, so that the old block is free at once. Left behind, they add up to as much again as the whole list.
    if (lean && old.transfer) { this.a = new Kind(old.transfer(n * this.a.BYTES_PER_ELEMENT)); return; }
    const b = new Kind(n);
    b.set(this.a as never);
    this.a = b;
  }
  done(): T { return this.a.slice(0, this.n) as T; }
}

/** What a surface is made of. The number travels in the fourth colour byte and the shader draws from it. */
export const ASPHALT = 0, SLABS = 1, GRASS = 2, DIRT = 3, PAINT = 4, GRAVEL = 5, SHINGLE = 6, PLAIN = 7, SAND = 8, LAND = 9, KERBSTONE = 10, IRON = 11, STONE = 12, /** Setts in rows, on roadways. */ SETTS = 13, /** Smaller ones in arcs, on squares. */ ARCS = 14, /** One rail in the street. */ TRACK = 15, /** Bare rock. */ ROCK = 16;
/** Kinds within a kind, for the sixteenths between two of them. On a STREET the colour is no colour: green is half its width in eighths of a metre. A GUTTER lies along a kerb, v is how far away that is, and red says whether it is of concrete. */
export const STREET = 1 / 16, GUTTER = 2 / 16, /** A street of concrete slabs. */ PANELS = 3 / 16, /** Loose stones, and a beach of them. */ PEBBLES = DIRT + 1 / 16, /** Grass that nobody mows, and grass that is mown for games. */ MEADOW = GRASS + 1 / 16, FIELD = GRASS + 2 / 16, STRAND = SAND + 1 / 16, /** Sand that the waves reach. The first pattern number says how many metres from the water it lies. */ WASHED = SAND + 4 / 16, /** Chips of bark. */ MULCH = DIRT + 2 / 16, /** The floor of a wood. */ FOREST = DIRT + 3 / 16, /** Concrete cast between boards. */ FORMED = PLAIN + 1 / 16, /** Cleared boards laid across a trail. */ PLANKS = PLAIN + 3 / 16, /** Bricks as American towns laid them on their streets: across, one row of broad ones and one of narrow ones in turn. */ COURSES = SETTS + 1 / 16;
/** Concrete out of doors. What hangs measures its second pattern number down from its upper edge, what stands measures it up from the ground. And wire mesh. They are finer kinds of stone and of iron: there is room for such between two whole numbers. */
export const CAST = 12.25, /** An upright wall with a patch of fresh paint. */ PATCHED = 12.3125, STAND = 12.375, /** The same, overgrown with ivy. */ GROWN = 12.5, MESH = 11.25;
export const STRIP_LIGHT = PLAIN + 2 / 16;
/** Asphalt, paint or a concrete wall beneath a tunnel roof. */
export const COVERED = 7 / 16;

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
    // All four arrays start with room for 1024 vertices and double together.
    if (pos.n === pos.a.length) { pos.room(3); nor.room(4); uv.room(2); col.room(4); }
    const i = this.count++, p = i * 3, n = i * 4, t = i * 2;
    pos.a[p] = x; pos.a[p + 1] = y; pos.a[p + 2] = z;
    nor.a[n] = nx * 127; nor.a[n + 1] = ny * 127; nor.a[n + 2] = nz * 127;
    uv.a[t] = u; uv.a[t + 1] = v;
    col.a[n] = rgb >> 16; col.a[n + 1] = (rgb >> 8) & 255; col.a[n + 2] = rgb & 255; col.a[n + 3] = Math.min(255, kind * 16);
    pos.n = p + 3; nor.n = col.n = n + 4; uv.n = t + 2;
    return i;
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

export const area2 = (p: number[]) => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return a; };
export const turned = (p: number[]) => { if (area2(p) >= 0) return p; const o: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
/** The sides of a convex shape as a*x + b*z + c >= 0, with (a, b) of length one. */
export function sides(p: number[]): number[] {
  const o: number[] = [];
  for (let i = 0; i < p.length; i += 2) {
    const k = (i + 2) % p.length, ex = p[k] - p[i], ez = p[k + 1] - p[i + 1], l = Math.hypot(ex, ez);
    if (l > 1e-4) o.push(-ez / l, ex / l, (ez * p[i] - ex * p[i + 1]) / l);
  }
  return o;
}
/** What is left of p without q, in convex parts. least: twice the area of the smallest that counts. */
export function without(p: number[], q: number[], s = sides(q), least = 0.004, out: number[][] = []): number[][] {
  // Most do not even touch: then one side of the hole has all of the shape beyond it.
  for (let i = 0; i < s.length; i += 3) { let o = 0; while (o < p.length && s[i] * p[o] + s[i + 1] * p[o + 1] + s[i + 2] <= 0) o += 2; if (o >= p.length) { out.push(p); return out; } }
  const start = out.length;
  let rest = p;
  for (let i = 0; i < s.length; i += 3) {
    // A round corner has many sides. Only cut where a point reaches the other side.
    let k = 0;
    while (k < rest.length && s[i] * rest[k] + s[i + 1] * rest[k + 1] + s[i + 2] > 0) k += 2;
    if (k === rest.length) {
      if (!i && (rest.length < 6 || Math.abs(area2(rest)) < least)) { out.push(p); return out; }
      continue;
    }
    const off = cut(rest, -s[i], -s[i + 1], -s[i + 2]);
    rest = cut(rest, s[i], s[i + 1], s[i + 2]);
    if (rest.length < 6 || Math.abs(area2(rest)) < least) { out.length = start; out.push(p); return out; }
    if (off.length >= 6 && Math.abs(area2(off)) > least) out.push(off);
  }
  return out;
}
/** The part of the way from a to b, as two numbers from 0 to 1, that lies more than eps inside the shape. */
export function inside(e: { ax: number; az: number; bx: number; bz: number }, s: number[], eps: number): [number, number] | null {
  let t0 = 0, t1 = 1;
  for (let i = 0; i < s.length; i += 3) {
    const a = s[i] * e.ax + s[i + 1] * e.az + s[i + 2] - eps, b = s[i] * e.bx + s[i + 1] * e.bz + s[i + 2] - eps;
    if (a < 0 && b < 0) return null;
    if (a < 0) t0 = Math.max(t0, a / (a - b)); else if (b < 0) t1 = Math.min(t1, a / (a - b));
    if (t1 - t0 < 1e-5) return null;
  }
  return [t0, t1];
}
export function minus(l: [number, number][], [a, b]: [number, number]) {
  const out: [number, number][] = [];
  for (const pair of l) {
    const [c, d] = pair;
    if (b <= c || a >= d) out.push(pair);
    else { if (a > c) out.push([c, a]); if (b < d) out.push([b, d]); }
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

  /** Keep the outline after cutting away other paving, before splitting at every fold of the hills. */
  private paths: number[] = [];
  private crossings: { p: number[]; lift: number }[] = [];
  private nearPath = new Map<number, number[][]>();
  // Keep only street pieces that cross a path. Test the actual polygons within each cell.
  private touchesPath(p: number[], mark: boolean) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]);
    }
    for (let x = x0 >> 3; x <= x1 >> 3; x++) for (let z = z0 >> 3; z <= z1 >> 3; z++) {
      const key = x * 65536 + z, near = this.nearPath.get(key);
      if (mark) { if (near) near.push(p); else this.nearPath.set(key, [p]); }
      else if (near) for (const path of near) if (within(p, path).length >= 6) return true;
    }
    return false;
  }
  pathData() {
    if (!this.paths.length) return;
    const out = this.paths.slice();
    for (const { p, lift } of this.crossings) if (this.touchesPath(p, false)) out.push(p.length, -lift * 1000, ...turned(p));
    return new Float32Array(out);
  }
  path(out: Surf, poly: number[], rgb: number, kind: number, lift: number, f: Frame = FLAT, crossing = false) {
    let parts: number[][] | undefined;
    if (this.kept.length) {
      let x0 = Infinity, x1 = -Infinity;
      for (let i = 0; i < poly.length; i += 2) { x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]); }
      parts = this.outside(poly, x0, x1);
    }
    for (const p of parts ?? [poly]) {
      const before = out.idx.n;
      this.drape(out, p, rgb, kind, lift, f, false, true);
      if (out.idx.n === before) continue;
      if (crossing) this.crossings.push({ p, lift });
      else { const q = turned(p); this.touchesPath(q, true); this.paths.push(q.length, lift * 1000, ...q); }
    }
  }

  /** The measured hills, and what a landmark has filled up there. */
  bare(x: number, z: number) { const g = this.split?.[clamp(Math.floor(z / this.cell), 0, this.n - 1) * this.n + clamp(Math.floor(x / this.cell), 0, this.n - 1)] ? this.fine! : this; return gridHeight(g.h, g.n, x / g.cell, z / g.cell); }
  /** For foundations that cross the edge of the tile. */
  beyond?: (x: number, z: number) => number;
  fill?: (x: number, z: number, y: number) => number;
  /** Paving left on the ground after carrying the street and its paint up a bank. */
  offBank?: (poly: number[], paint?: number) => number[][];
  height(x: number, z: number) { const y = this.bare(x, z); return this.fill ? y + this.fill(x, z, y) : y; }

  /** How a car stands on its four wheels, heading (dx, dz): its height, its pitch and its lean. */
  stand(x: number, z: number, dx: number, dz: number): [number, number, number] { return standing((a, b) => this.height(x + dx * a - dz * b, z + dz * a + dx * b)); }

  // Roads, paint and pavements all interpolate the same slopes. Wait until the heights are final.
  private slopes?: Float64Array;
  resetSlopes() { this.slopes = undefined; this.refresh?.(); }

  /** Junctions with a service drive at the ends of the bridges. */
  junctions?: { x: number; y: number }[];

  // Where two streets at different heights share a grid square, split its triangles.
  // Draw only the changed squares at that detail. The rider needs one continuous grid.
  fine?: Ground;
  split?: Uint8Array;
  lowered = false;
  private refresh?: () => void;
  refine(factor: number, tops: Map<number, number>, lower = false) {
    const n = this.n * factor, w = n + 1, split = new Uint8Array(this.n ** 2);
    for (const o of tops.keys()) {
      const a = (o % w) / factor, b = Math.floor(o / w) / factor;
      // A point on a shared edge belongs to both squares. Leave shorelines alone.
      const cells = [];
      for (let j = Math.max(0, Math.ceil(b) - 1); j <= b && j < this.n; j++) for (let i = Math.max(0, Math.ceil(a) - 1); i <= a && i < this.n; i++) cells.push(j * this.n + i);
      if (!lower && cells.some((c) => this.dry.has(c))) tops.delete(o);
      else for (const c of cells) split[c] = 1;
    }
    if (!tops.size) return;
    const h = new Float32Array(w * w), fine = new Ground(n, this.size, h);
    this.fine = fine; this.split = split; this.lowered = lower;
    // The bridge planner and the ramps may still change the wider hills.
    this.refresh = () => {
      for (let j = 0, o = 0; j <= n; j++) for (let i = 0; i <= n; i++, o++) h[o] = gridHeight(this.h, this.n, i / factor, j / factor);
      for (const [o, y] of tops) h[o] = lower ? Math.min(h[o], y) : Math.max(h[o], y);
      fine.resetSlopes();
    };
    this.refresh();
  }
  /** Ground that a landmark paves itself, in convex pieces, each with its box. Nothing of the map may lie there but the bare hills. */
  private kept: { p: number[]; planes: number[]; x0: number; z0: number; x1: number; z1: number }[] = [];
  keep(pieces: number[][]) { this.kept = pieces.map((q) => { const p = turned(q), x = p.filter((_, i) => !(i % 2)), z = p.filter((_, i) => i % 2); return { p, planes: sides(p), x0: Math.min(...x), z0: Math.min(...z), x1: Math.max(...x), z1: Math.max(...z) }; }); }
  /** Most strips miss every landmark. Only split them where the boxes meet. */
  private outside(poly: number[], x0: number, x1: number) {
    let parts: number[][] | undefined, z0 = Infinity, z1 = -Infinity;
    for (const k of this.kept) {
      if (x1 <= k.x0 || x0 >= k.x1) continue;
      if (z0 === Infinity) for (let i = 1; i < poly.length; i += 2) { z0 = Math.min(z0, poly[i]); z1 = Math.max(z1, poly[i]); }
      if (z1 > k.z0 && z0 < k.z1) parts = (parts ?? [poly]).flatMap((q) => without(q, k.p, k.planes));
    }
    return parts;
  }
  /** Which parts of the way from a to b, as numbers from 0 to 1, run over it. A kerb up to twelve centimetres beside its edge counts as well: there cannot be two. */
  keeps(e: { ax: number; az: number; bx: number; bz: number }) {
    const parts: [number, number][] = [];
    for (const k of this.kept) { const t = inside(e, k.planes, -0.12); if (t) parts.push(t); }
    return parts;
  }
  private gradients() {
    const w = this.n + 1, h = this.h, out = new Float64Array(w * w * 2);
    for (let j = 0, q = 0; j < w; j++) for (let i = 0; i < w; i++, q++) {
      out[q * 2] = h[i < this.n ? q + 1 : q] - h[i ? q - 1 : q];
      out[q * 2 + 1] = h[j < this.n ? q + w : q] - h[j ? q - w : q];
    }
    return out;
  }
  private slope: [number, number, number] = [0, 0, 0];
  normal(x: number, z: number, out: [number, number, number] = [0, 0, 0]) {
    const n = this.n, u = Math.max(0, Math.min(n, x / this.cell)), v = Math.max(0, Math.min(n, z / this.cell));
    const i = Math.min(n - 1, Math.floor(u)), j = Math.min(n - 1, Math.floor(v)), a = u - i, b = v - j;
    const g = this.slopes ??= this.gradients(), p = (j * (n + 1) + i) * 2, q = p + 2 * (n + 1);
    const sx = (g[p] * (1 - a) + g[p + 2] * a) * (1 - b) + (g[q] * (1 - a) + g[q + 2] * a) * b;
    const sz = (g[p + 1] * (1 - a) + g[p + 3] * a) * (1 - b) + (g[q + 1] * (1 - a) + g[q + 3] * a) * b;
    const ny = 2 * this.cell, l = Math.sqrt(sx * sx + ny * ny + sz * sz);
    out[0] = -sx / l; out[1] = ny / l; out[2] = -sz / l;
    return out;
  }

  /**
   * Lays a flat convex shape on the hills. It is cut along the ground's own triangles, so it lies exactly on them
   * however steep the street is, and nothing pokes through. ashore: not where there is water. lift: how far above them, or what tells it from the place and the height there. own: it belongs to a landmark that paves its own ground.
   */
  drape(out: Surf, poly: number[], rgb: number, kind: number, lift: number | ((x: number, z: number, y: number) => number), f: Frame | ((x: number, z: number) => [number, number]) = FLAT, ashore = false, own = false) {
    const { cell, n, h, dry } = this, high = typeof lift === 'number' ? null : lift, grid = typeof f === 'function' ? f : null, F = grid ? FLAT : f as Frame;
    let area = 0, x0 = Infinity, x1 = -Infinity;
    for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
      area += poly[j + 1] * poly[i] - poly[j] * poly[i + 1];
      x0 = Math.min(x0, poly[i]);
      x1 = Math.max(x1, poly[i]);
    }
    if (this.kept.length && !own && kind !== LAND) {
      const parts = this.outside(poly, x0, x1);
      if (parts) { for (const p of parts) this.drape(out, p, rgb, kind, lift, f, ashore, true); return; }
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
        if (this.split?.[j * n + i]) {
          const parts = ashore && dry.get(j * n + i);
          if (parts) for (const part of parts) this.fine!.drape(out, within(box, part), rgb, kind, lift, f);
          else this.fine!.drape(out, box, rgb, kind, lift, f);
          continue;
        }
        const c = (i + j + 1) * cell, w = n + 1, o = j * w + i;
        // Flat cells use the first triangle throughout. On a fold, split only what reaches the diagonal.
        const flat = Math.abs(h[o] + h[o + w + 1] - h[o + w] - h[o + 1]) < 0.0001;
        let side = 1;
        if (!flat) {
          side = Math.sign(c - (box[0] + box[1]));
          for (let k = 2; k < box.length; k += 2) if (Math.sign(c - (box[k] + box[k + 1])) !== side) { side = 0; break; }
        }
        const parts = ashore ? dry.get(j * n + i) : undefined;
        for (let s = side || 1; s >= (side || -1); s -= 2) {
          const whole = side ? box : cut(box, -s, -s, s * c);
          if (whole.length < 6) continue;
          for (let part = 0; part < (parts ? parts.length : 1); part++) {
            const half = parts ? within(whole, parts[part]) : whole;
            if (half.length < 6) continue;
            let first = -1, last = -1;
            for (let k = 0; k < half.length; k += 2) {
              const x = half[k], z = half[k + 1], a = x / cell - i, b = z / cell - j;
              const y = s > 0
                ? h[o] + a * (h[o + 1] - h[o]) + b * (h[o + w] - h[o])
                : h[o + w + 1] + (1 - a) * (h[o + w] - h[o + w + 1]) + (1 - b) * (h[o + 1] - h[o + w + 1]);
              const normal = this.normal(x, z, this.slope);
              let nx = normal[0], ny = normal[1], nz = normal[2], up = lift as number;
              if (high) {
                // What rises or falls by itself leans that much more than the hills.
                up = high(x, z, y); const e = 0.05, a = nx / ny - (high(x + e, z, this.bare(x + e, z)) - up) / e, b = nz / ny - (high(x, z + e, this.bare(x, z + e)) - up) / e, l = Math.hypot(a, 1, b);
                nx = a / l; ny = 1 / l; nz = b / l;
              }
              let u: number, v: number;
              if (grid) [u, v] = grid(x, z);
              else { const ex = x - F.x, ez = z - F.z; u = ex * F.dx + ez * F.dz; v = ez * F.dx - ex * F.dz; }
              const id = out.vert(x, y + up, z, nx, ny, nz, u, v, rgb, kind);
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
  constructor(size: number, readonly n = Mask.N) { this.k = n / size; this.a = new Uint8Array(n * n); this.counts = new Uint32Array(n); }

  at(x: number, z: number): number {
    const i = Math.floor(x * this.k), j = Math.floor(z * this.k);
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? 0 : this.a[j * this.n + i];
  }
  /** Sets a mark on everything inside, or with `off` takes it away. */
  fill(rings: number[][], bit: number, off = false) {
    // Where each edge crosses the middle of a row, noted row by row. So an outline with thousands of corners costs no more than its length.
    const N = this.n, k = this.k, rows = this.rows, counts = this.counts;
    let low = N, high = -1;
    for (const r of rings) for (let i = 0, p = r.length - 2; i < r.length; p = i, i += 2) {
      const a = r[i + 1] * k - 0.5, b = r[p + 1] * k - 0.5, from = Math.max(0, Math.ceil(Math.min(a, b))), to = Math.min(N - 1, Math.ceil(Math.max(a, b)) - 1), step = (r[p] - r[i]) / (b - a);
      for (let j = from; j <= to; j++) (rows[j] ??= [0, 0])[counts[j]++] = (r[i] + (j - a) * step) * k;
      if (from <= to) { low = Math.min(low, from); high = Math.max(high, to); }
    }
    for (let j = low; j <= high; j++) {
      const xs = rows[j], n = counts[j];
      if (!n) continue;
      counts[j] = 0;
      // Most rows cross just two walls. Keep the space for the next house.
      if (n > 2) { xs.length = n; xs.sort((a, b) => a - b); }
      else if (n === 2 && xs[0] > xs[1]) { const t = xs[0]; xs[0] = xs[1]; xs[1] = t; }
      for (let q = 0; q + 1 < n; q += 2) {
        const a = Math.max(0, Math.round(xs[q])), b = Math.min(N, Math.round(xs[q + 1]));
        for (let i = a; i < b; i++) { if (off) this.a[j * N + i] &= ~bit; else this.a[j * N + i] |= bit; }
      }
    }
  }
  private rows: number[][] = [];
  private counts: Uint32Array;
  disc(x: number, z: number, r: number, bit: number) {
    const N = this.n, k = this.k, cx = x * k, cz = z * k, q = r * k, end = Math.min(N - 1, cz + q);
    for (let j = Math.max(0, Math.floor(cz - q)); j <= end; j++) {
      const d = q * q - (j + 0.5 - cz) ** 2;
      if (d < 0) continue;
      const w = Math.sqrt(d), row = j * N, last = row + Math.min(N - 1, Math.floor(cx + w - 0.5));
      for (let i = row + Math.max(0, Math.ceil(cx - w - 0.5)); i <= last; i++) this.a[i] |= bit;
    }
  }
}
