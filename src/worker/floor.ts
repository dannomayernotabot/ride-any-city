import { type Floor, lift, pattern, type Slab } from '../shared/floor';
import { type Ground, KERBSTONE, PAINT, SETTS, sides, type Surf, turned, without } from './geom';
import { upright } from './kerbs';

/** Which floors of landmarks reach into a square, in its own metres. */
export function floorsIn(all: Floor[], x0: number, z0: number, size: number): Floor[] {
  const at = (p: number[]) => p.map((v, i) => v - (i % 2 ? z0 : x0)), hits = (p: number[]) => { const q = at(p), x = q.filter((_, i) => !(i % 2)), z = q.filter((_, i) => i % 2); return Math.max(...x) > 0 && Math.min(...x) < size && Math.max(...z) > 0 && Math.min(...z) < size; };
  return all.filter((f) => f.own.some(hits)).map((f) => ({ x: f.x - x0, z: f.z - z0, own: f.own.map(at), slabs: f.slabs.map((s) => ({ ...s, p: at(s.p), from: s.from && at(s.from), f: { ...s.f, x: s.f.x - x0, z: s.f.z - z0 } })), kerbs: f.kerbs.map((k) => ({ ...k, p: at(k.p) })) }));
}

/** Lays the ground that a landmark paves itself. land: the height of the hills, also outside of this square. */
export function layFloor(f: Floor, g: Ground, land: (x: number, z: number) => number, out: { walk: Surf; curb: Surf; road: Surf; mark: Surf }) {
  // A piece reaches a centimetre under a higher one, or into its twin, so that no hairline shows between them. All others end exactly where the next begins, or they would stick out of it.
  const base = land(f.x, f.z), laid: { s: Slab; low: number; p: number[]; tight: number[]; x0: number; z0: number; x1: number; z1: number }[] = [];
  for (const s of f.slabs) {
    const p = turned(s.p), x = p.filter((_, i) => !(i % 2)), z = p.filter((_, i) => i % 2), x0 = Math.min(...x), x1 = Math.max(...x), z0 = Math.min(...z), z1 = Math.max(...z), up = lift(s, land), ups = typeof s.up === 'number' ? [s.up] : s.up, top = Math.max(...ups);
    const grid = s.f.r ? pattern(s.f) : { ...s.f, x: s.f.x - s.f.dx * (s.f.u ?? 0), z: s.f.z - s.f.dz * (s.f.u ?? 0) };
    // Paint lies on top of all, and cuts nothing out.
    if (s.kind === PAINT) { g.drape(out.mark, p, s.rgb, s.kind, s.up as number, grid, false, true); continue; }
    let parts = [p];
    for (const o of laid) if (o.x0 < x1 && o.x1 > x0 && o.z0 < z1 && o.z1 > z0) { parts = parts.flatMap((q) => without(q, o.p, !s.share && !o.s.share && (top < o.low - 0.005 || (s.kind === o.s.kind && s.up === o.s.up)) ? o.tight : undefined, 1e-4)); if (!parts.length) break; }
    laid.push({ s, low: Math.min(...ups), p, tight: sides(p).map((v, i) => (i % 3 === 2 ? v - 0.01 : v)), x0, z0, x1, z1 });
    const to = s.kind >= SETTS ? out.road : s.kind === KERBSTONE ? out.curb : out.walk, down = s.under ?? 0, high = typeof s.up === 'number' && !s.share ? s.up - down : (x: number, z: number, y: number) => up(x, z, y, base) - down;
    for (const q of parts) g.drape(to, q, s.rgb, s.kind, high, grid, false, true);
  }
  for (const k of f.kerbs) for (let i = 2, u = 0; i < k.p.length; i += 2) {
    const [ax, az, bx, bz] = k.p.slice(i - 2, i + 2), l = Math.hypot(bx - ax, bz - az);
    // The face looks to the right of the way.
    if (l > 0.01) upright(g, out.curb, { ax, az, bx, bz, nx: 0, nz: 0 }, 0, 1, 0, k.up[i / 2 - 1], -(bz - az) / l, (bx - ax) / l, k.rgb, KERBSTONE, k.up[i / 2], u);
    u += l;
  }
}
