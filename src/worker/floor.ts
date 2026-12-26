import { type Bed, bedAt, filling, type Floor, lift, pattern, type Slab } from '../shared/floor';
import { cut, type Ground, KERBSTONE, PAINT, SETTS, sides, type Surf, turned, within, without } from './geom';
import { upright } from './kerbs';

/** Which floors of landmarks reach into a square, in its own metres. */
export function floorsIn(all: Floor[], x0: number, z0: number, size: number): Floor[] {
  const at = (p: number[]) => p.map((v, i) => v - (i % 2 ? z0 : x0)), hits = (p: number[]) => { const q = at(p), x = q.filter((_, i) => !(i % 2)), z = q.filter((_, i) => i % 2); return Math.max(...x) > 0 && Math.min(...x) < size && Math.max(...z) > 0 && Math.min(...z) < size; };
  return all.filter((f) => f.own.some(hits)).map((f) => ({ x: f.x - x0, z: f.z - z0, own: f.own.map(at), slabs: f.slabs.map((s) => ({ ...s, p: at(s.p), f: { ...s.f, x: s.f.x - x0, z: s.f.z - z0 } })), kerbs: f.kerbs.map((k) => ({ ...k, p: at(k.p) })), bed: f.bed && { ...f.bed, f: { ...f.bed.f, x: f.bed.f.x - x0, z: f.bed.f.z - z0 } } }));
}

/** Levels the hills under a street of a landmark, before anything lies on them. Uphill of it they may rise again, the more the farther away; downhill they stay, because other streets lie there, and what is missing is filled up. The place has to lie within one square. */
export function layBed({ x, z, bed }: Floor, g: Ground) {
  const { cell, n, h } = g, size = n * cell;
  if (!bed || x < 0 || z < 0 || x > size || z > size) return;
  const { f, at, wide: [w0, w1] } = bed, base = g.bare(x, z), on = pattern(f), end = at[at.length - 1], to = new Map<number, number>();
  const strip = turned([[0, w0], [end, w0], [end, w1], [0, w1]].flatMap(([s, w]) => [f.x + f.dx * s - f.dz * w, f.z + f.dz * s + f.dx * w])), xs = strip.filter((_, i) => !(i % 2)), zs = strip.filter((_, i) => i % 2);
  // The corners at the very edge belong to the next square as well, so they stay.
  const first = (l: number[]) => Math.max(1, Math.floor(Math.min(...l) / cell)), last = (l: number[]) => Math.min(n - 2, Math.floor(Math.max(...l) / cell));
  for (let j = first(zs); j <= last(zs); j++) for (let i = first(xs); i <= last(xs); i++) for (const t of [[0, 0, 1, 0, 0, 1], [1, 0, 1, 1, 0, 1]]) {
    if (within(strip, t.map((v, k) => (v + (k % 2 ? j : i)) * cell)).length < 6) continue;
    for (let k = 0; k < 6; k += 2) {
      const o = (j + t[k + 1]) * (n + 1) + i + t[k], [s, w] = on((i + t[k]) * cell, (j + t[k + 1]) * cell), y = base + bedAt(bed, s);
      if (w <= w1) to.set(o, w < w0 ? Math.min(h[o], y + (w0 - w) ** 3 / 900) : y);
    }
  }
  for (const [o, y] of to) h[o] = y;
  g.resetSlopes();
  const fill = filling(bed), low = g.bare(x, z);
  g.fill = (a, b, y) => fill(a, b, y, () => low);
}

/** Cuts a piece into small ones where the hills are filled up, because it bends with them there. Only what lies on its own height does not. */
function chopped(p: number[], { f, at, fill }: Bed): number[][] {
  const size = 1.5, side = [Math.min(...fill.map((b) => b[2])), Math.max(...fill.map((b) => b[3]))];
  let parts = [p];
  for (const [a, b, lo, hi] of [[f.dx, f.dz, 0, at[at.length - 1]], [-f.dz, f.dx, side[0], side[1]]]) parts = parts.flatMap((q) => {
    const c = f.x * a + f.z * b, d = q.flatMap((v, i) => (i % 2 ? [] : [v * a + q[i + 1] * b - c])), out: number[][] = [];
    let rest = q;
    for (let k = Math.floor(Math.max(lo, Math.min(...d)) / size) + 1; k * size < Math.min(hi, Math.max(...d)); k++) { const one = cut(rest, -a, -b, c + k * size); if (one.length > 5) out.push(one); rest = cut(rest, a, b, -c - k * size); }
    return rest.length > 5 ? [...out, rest] : out;
  });
  return parts;
}

/** Lays the ground that a landmark paves itself. land: the height of the hills, also outside of this square. */
export function layFloor(f: Floor, g: Ground, land: (x: number, z: number) => number, out: { walk: Surf; curb: Surf; road: Surf; mark: Surf }) {
  // A piece reaches a centimetre under a higher one, or into its twin, so that no hairline shows between them. All others end exactly where the next begins, or they would stick out of it.
  const base = land(f.x, f.z), laid: { s: Slab; low: number; p: number[]; edges: number[]; tight?: number[]; x0: number; z0: number; x1: number; z1: number }[] = [];
  for (const s of f.slabs) {
    const p = turned(s.p), x = p.filter((_, i) => !(i % 2)), z = p.filter((_, i) => i % 2), x0 = Math.min(...x), x1 = Math.max(...x), z0 = Math.min(...z), z1 = Math.max(...z), up = lift(s), ups = typeof s.up === 'number' ? [s.up] : s.up, top = Math.max(...ups);
    const grid = s.f.r ? pattern(s.f) : { ...s.f, x: s.f.x - s.f.dx * (s.f.u ?? 0), z: s.f.z - s.f.dz * (s.f.u ?? 0) };
    // Paint lies on top of all, and cuts nothing out.
    if (s.kind === PAINT) { g.drape(out.mark, p, s.rgb, s.kind, s.up as number, grid, false, true); continue; }
    let parts = [p];
    for (const o of laid) if (o.x0 < x1 && o.x1 > x0 && o.z0 < z1 && o.z1 > z0) {
      // All pieces cut against the same slab use the same outline.
      const inset = !s.share && !o.s.share && (top < o.low - 0.005 || (s.kind === o.s.kind && s.up === o.s.up));
      const edges = inset ? o.tight ??= o.edges.map((v, i) => i % 3 === 2 ? v - 0.01 : v) : o.edges;
      const left: number[][] = [];
      for (const q of parts) without(q, o.p, edges, 1e-4, left);
      parts = left;
      if (!parts.length) break;
    }
    laid.push({ s, low: Math.min(...ups), p, edges: sides(p), x0, z0, x1, z1 });
    const to = s.kind >= SETTS ? out.road : s.kind === KERBSTONE ? out.curb : out.walk, down = s.under ?? 0, fill = f.bed && g.fill, high = typeof s.up === 'number' && !s.share && !fill ? s.up - down : (x: number, z: number, y: number) => { const e = fill ? fill(x, z, y) : 0; return up(x, z, y + e, base) - down + e; };
    for (const q of fill && !s.share?.every((v) => v === 1) ? parts.flatMap((p) => chopped(p, f.bed!)) : parts) g.drape(to, q, s.rgb, s.kind, high, grid, false, true);
  }
  for (const k of f.kerbs) for (let i = 2, u = 0; i < k.p.length; i += 2) {
    const [ax, az, bx, bz] = k.p.slice(i - 2, i + 2), l = Math.hypot(bx - ax, bz - az);
    // The face looks to the right of the way.
    if (l > 0.01) upright(g, out.curb, { ax, az, bx, bz, nx: 0, nz: 0 }, 0, 1, 0, k.up[i / 2 - 1], -(bz - az) / l, (bx - ax) / l, k.rgb, KERBSTONE, k.up[i / 2], u);
    u += l;
  }
}
