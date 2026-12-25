import { hash } from '../shared/geo';
import type { Region } from '../shared/region';
import { PLOT, RISE, TREE } from '../shared/types';
import { HOME, type House } from './buildings';
import { cut, type Ground, HOUSE, type Mask, MULCH, ROAD, SLABS, type Surf, WATER, WOOD, YARD } from './geom';
import type { Near } from './kerbs';
import { inRing } from './rings';
import { type Line, lineOf } from './streets';

// No map knows what grows in the gardens. So this follows the customs of each country: which shrubs stand along the walls,
// and whether a hedge, a fence or a wall divides one plot from the next.

/** Shares. front: a hedge, pickets or a wall along the street. side: a hedge, a fence or a wall between neighbours; what is left has nothing. */
interface Custom { shrubs: number; bloom: number; fern: number; agave: number; /** Size of the shrubs. */ big: number; front: [number, number, number]; side: [number, number, number]; /** How high hedges and walls are in front. */ hedge: number; wall: number }
function customOf(r: Region): Custom {
  const c = r.cc, american = c === 'us' || c === 'ca';
  // Rhododendrons, laurel, sword ferns and cedar boards.
  if (american && r.conifer > 0.3) return { shrubs: 0.9, bloom: 0.14, fern: 0.24, agave: 0, big: 1.3, front: [0.2, 0.04, 0.02], side: [0.34, 0.5, 0], hedge: 1.35, wall: 0.7 };
  if (american && r.dry > 0.6) return { shrubs: 0.55, bloom: 0.12, fern: 0, agave: 0.34, big: 0.9, front: [0.16, 0.02, 0.12], side: [0.25, 0.12, 0.5], hedge: 1.2, wall: 0.9 };
  if (american) return { shrubs: 0.75, bloom: 0.16, fern: 0, agave: 0, big: 0.95, front: [0.07, 0.09, 0], side: [0.14, 0.42, 0], hedge: 0.95, wall: 0.7 };
  if (c === 'au' || c === 'nz') return { shrubs: 0.7, bloom: 0.15, fern: 0.05, agave: 0.06, big: 1, front: [0.2, 0.2, 0.25], side: [0.08, 0.86, 0], hedge: 1.1, wall: 0.9 };
  if (r.europe && r.brick > 0.15) return { shrubs: 0.7, bloom: 0.2, fern: 0, agave: 0, big: 0.9, front: [0.42, 0.05, 0.3], side: [0.36, 0.52, 0.05], hedge: 1.15, wall: 0.85 };
  if (r.europe) return { shrubs: 0.65, bloom: 0.24, fern: 0, agave: 0.04, big: 0.95, front: [0.32, 0, 0.42], side: [0.36, 0.08, 0.45], hedge: 1.4, wall: 1.25 };
  return { shrubs: 0.6, bloom: 0.2, fern: 0.05, agave: r.dry > 0.6 ? 0.25 : 0.04, big: 0.9, front: [0.2, 0, 0.5], side: [0.12, 0, 0.72], hedge: 1.3, wall: c === 'jp' || c === 'kr' ? 1.35 : 1.8 };
}
const LONG = { [PLOT.hedge]: 1.5, [PLOT.fence]: 2.4, [PLOT.picket]: 2.4, [PLOT.wall]: 2 } as Record<number, number>, MOST = 16000;

export interface Plots { /** See `yard` in TileData. */ out: number[]; /** What the rider can't pass. */ solid: number[] }

/** Reserve paths before placing any retaining walls, shrubs or fences. */
export function approaches(list: House[], g: Ground, mask: Mask, paths: Surf, steps: Line[], verges: Near, clear?: (poly: number[]) => void) {
  for (const { front: f } of list) if (f?.path?.d) {
    const { nx, nz } = f, { d, side } = f.path, x = f.x + nx * f.out, z = f.z + nz * f.out;
    const a = x + (nx - nz * side) * d, b = z + (nz + nx * side) * d, len = Math.hypot(a - x, b - z);
    if (len > 1.2 && g.height(x, z) - g.height(a, b) > .09 * len) steps.push(lineOf({ p: [a, b, x, z], rank: 0, half: .76, oneway: 0, bridge: false, dirt: false, tram: false, steps: true }, 1));
    const u = nz * .6, v = -nx * .6, poly = [x + u, z + v, x - u, z - v, a - u, b - v, a + u, b + v];
    g.drape(paths, poly, 0xaaa69c, SLABS, .034, { x: x + nz * .75, z: z - nx * .75, dx: nx, dz: nz });
    // Where a path crosses a verge the slab must clear the grass on top of the sidewalk.
    if (f.path.grass) for (const [, sides] of verges.at(poly)) {
      let slab = poly;
      for (let i = 0; i < sides.length && slab.length; i += 3) slab = cut(slab, sides[i], sides[i + 1], sides[i + 2]);
      if (slab.length >= 6) g.drape(paths, slab, 0xaaa69c, SLABS, RISE.walk + .008, { x, z, dx: nx, dz: nz });
    }
    mask.fill([poly], ROAD);
    // Leave the way from the door through the snowbank open, including the steps.
    const p = (a - x) / len, q = (b - z) / len, at = (t: number, d: number) => [x + p * d - q * t, z + q * d + p * t];
    if (len > .6) clear?.([...at(-.8, -.2), ...at(.8, -.2), ...at(.8, len + 2), ...at(-.8, len + 2)]);
  }
}

/** Shrubs, beds, front paths, hedges and fences. Drives are on the mask as roads, and nothing stands on them or before a door. */
export function gardens(list: House[], g: Ground, mask: Mask, region: Region, x0: number, z0: number, beds: Surf, paved: ((x: number, z: number) => boolean) | null, /** How much higher than the ground a raised bed is. */ over: (x: number, z: number) => number): Plots {
  const out: number[] = [], solid: number[] = [], custom = customOf(region);
  const put = (x: number, z: number, turn: number, pitch: number, size: number, kind: number, seed: number) => out.push(x + x0, g.height(x, z) + over(x, z) - 0.04, z + z0, turn, pitch, size, kind, seed);
  const inside = (x: number, z: number) => x > 0 && z > 0 && x < g.size && z < g.size;
  const taken = (x: number, z: number, r: number) => ((mask.at(x, z) | mask.at(x + r, z) | mask.at(x - r, z) | mask.at(x, z + r) | mask.at(x, z - r)) & (ROAD | HOUSE | WATER)) !== 0;
  for (const b of list) {
    if (b.style !== HOME || b.area < 45 || b.area > 900 || b.ghost || b.min > 1 || b.use === 'small' || out.length > MOST * 8) continue;
    const ring = b.rings[0], f = b.front, id = Math.floor(b.seed * 1e6), r = (k: number, s = 0) => hash(id, k, Math.round(s * 10));
    /** One piece of a row from one point to the next. */
    const piece = (kind: number, ax: number, az: number, bx: number, bz: number, size: number, shift = 0, /** It begins at a wall of the house. */ joins = false) => {
      const l = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / l, dz = (bz - az) / l, x = (ax + bx) / 2 - dz * shift, z = (az + bz) / 2 + dx * shift, h = LONG[kind] / 2, rise = g.height(x + dx * h, z + dz * h) - g.height(x - dx * h, z - dz * h);
      if (!inside(x, z) || Math.abs(rise) > h || (joins ? [0, 0.8] : [-0.8, 0, 0.8]).some((t) => taken(x + dx * h * t, z + dz * h * t, 0.45)) || paved?.(x, z) || over(x, z) > 0.15) return;
      put(x, z, Math.atan2(dx, -dz), Math.atan2(rise, h * 2), size, kind, b.seed);
      solid.push(x - dx * h, z - dz * h, x + dx * h, z + dz * h);
    };
    /** Along the front and away from it, counted from the door. */
    const across = (x: number, z: number) => (f ? (x - f.x) * -f.nz + (z - f.z) * f.nx : 99), ahead = (x: number, z: number) => (f ? (x - f.x) * f.nx + (z - f.z) * f.nz : 0);
    let t0 = 0, t1 = 0, back = 0;
    for (let i = 0; i < ring.length; i += 2) { const t = across(ring[i], ring[i + 1]); t0 = Math.min(t0, t); t1 = Math.max(t1, t); back = Math.min(back, ahead(ring[i], ring[i + 1])); }

    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const ax = ring[j], az = ring[j + 1], len = Math.hypot(ring[i] - ax, ring[i + 1] - az);
      if (len < 1.6) continue;
      const tx = (ring[i] - ax) / len, tz = (ring[i + 1] - az) / len, flip = inRing(ring, ax + (tx * len) / 2 + tz * 0.3, az + (tz * len) / 2 - tx * 0.3) ? -1 : 1, nx = tz * flip, nz = -tx * flip, facing = f ? nx * f.nx + nz * f.nz : -1, share = custom.shrubs * (facing > 0.7 ? 1 : facing > -0.3 ? 0.5 : 0.12);
      // In groups, with gaps between them.
      let bed = -1;
      for (let s = 0.5; ; s += 0.95 + r(3, s + i) * 0.5) {
        let grows = s < len - 0.3 && r(4 + i, Math.floor(s / 3.1)) < share, x = ax + tx * s + nx * (0.62 + r(5, s + i) * 0.22), z = az + tz * s + nz * (0.62 + r(5, s + i) * 0.22), out_ = 0;
        if (grows && f && facing > 0.7) {
          const t = across(x, z), d = ahead(x, z);
          // Before a porch they stand at its foot, but not where the steps are.
          if (Math.abs(t + f.mid) < f.wide + .4 && d < Math.max(1.5, f.out) + .6) { if (f.wide > 2 && Math.abs(t) > 1.35) { out_ = f.out + .55 - d; x += nx * out_; z += nz * out_; } else grows = false; }
        }
        grows &&= inside(x, z) && !(mask.at(x, z) & (ROAD | WATER)) && !((mask.at(x + nx * 0.8, z + nz * 0.8) | mask.at(x + nx * 0.8 + tx * 0.5, z + nz * 0.8 + tz * 0.5) | mask.at(x + nx * 0.8 - tx * 0.5, z + nz * 0.8 - tz * 0.5)) & (ROAD | HOUSE | WATER)) && !inRing(ring, x, z) && !paved?.(x + nx, z + nz);
        if (facing > 0.7 && !out_) { // a bed of bark and soil under them
          if (grows && bed < 0) bed = Math.max(0, s - 0.6);
          if (!grows && bed >= 0) { const e = Math.min(len, s - 0.5); if (e > bed + 0.5) g.drape(beds, [ax + tx * bed, az + tz * bed, ax + tx * e, az + tz * e, ax + tx * (e - 0.2) + nx * 1.4, az + tz * (e - 0.2) + nz * 1.4, ax + tx * (bed + 0.2) + nx * 1.4, az + tz * (bed + 0.2) + nz * 1.4], 0x4d3c2d, MULCH, 0.024); bed = -1; }
        }
        if (s >= len - 0.3) break;
        if (!grows) continue;
        const what = r(6, s + i), corner = s < 1.3 || s > len - 1.6, kind = what < custom.bloom ? PLOT.bloom : what < custom.bloom + custom.fern ? PLOT.fern : what < custom.bloom + custom.fern + custom.agave ? PLOT.agave : PLOT.bush;
        put(x, z, what * 40, 0, custom.big * (kind > PLOT.bloom ? 0.5 + r(7, s) * 0.3 : corner ? 1.05 + r(7, s) * 0.5 : 0.65 + r(7, s) * 0.4), kind, r(8, s + i));
      }
    }
    if (!f) continue;

    // How far is it to the street?
    const at = (t: number, d: number): [number, number] => [f.x - f.nz * t + f.nx * d, f.z + f.nx * t + f.nz * d], open = (t: number, from: number, to: number) => { for (let d = from; d < to; d += 0.4) { const m = mask.at(...at(t, d)); if (m & (HOUSE | WATER)) return 0; if (m & ROAD) return d; } return 0; };
    const far = open(1.2, f.out + .6, 26);
    /** Half the way to the neighbour on one side, or 0. */
    const room = (side: number, from: number) => { for (let q = 1.2; q < 24; q += 0.4) { const m = mask.at(...at(from + side * q, back / 2)); if (m & (ROAD | WATER)) return 0; if (m & HOUSE) return q / 2; } return 0; };
    const right = room(1, t1), left = room(-1, t0), pick = (l: number[], v: number) => { let k = 0; for (; k < l.length; k++) { if (v < l[k]) return k; v -= l[k]; } return -1; };
    const between = [PLOT.hedge, PLOT.fence, PLOT.wall][pick(custom.side, r(11))] ?? -1, high = between === PLOT.hedge ? 1.5 + r(12) * 0.5 : between === PLOT.wall ? 1.7 : 1;
    if (between >= 0) {
      const L = LONG[between], shut = -Math.min(2.4, -back * 0.4);
      // The line to the neighbour on the right. The one on the left draws its own.
      if (right > 1) for (let d = shut, n = 0; d > back - 9 && n < 12; d -= L, n++) piece(between, ...at(t1 + right, d), ...at(t1 + right, d - L), high);
      // From the wall of the house to that line, so that nobody sees the back garden.
      if (between !== PLOT.hedge) for (const [side, from, wide] of [[1, t1, right], [-1, t0, left]]) if (wide > 1 && r(13 + side) < 0.7) for (let k = 0, n = Math.ceil((wide - 0.2) / L); k < n; k++) { const w = Math.max(L, wide) / n, q = from + side * (0.05 + w * k); piece(between, ...at(q, shut), ...at(q + side * w, shut), high, (k % 2) * 0.012, !k); }
    }
    const before = [PLOT.hedge, PLOT.picket, PLOT.wall][pick(custom.front, r(15))] ?? -1;
    if (before < 0 || far < f.out + 2.2) continue;
    const L = LONG[before], a = t0 - (left || 2.5), b1 = t1 + (right || 2.5), tall = before === PLOT.hedge ? custom.hedge * (0.75 + r(16) * 0.5) : before === PLOT.wall ? custom.wall * (0.85 + r(16) * 0.3) : 1;
    let was: [number, number] | null = null, last = 0;
    for (let k = 0, n = Math.max(1, Math.round((b1 - a) / L)); k <= n; k++) {
      const t = a + ((b1 - a) * k) / n, d = open(t, Math.max(1, far - 5), far + 5), p = d ? at(t, d - 0.75) : null, mid = t - (b1 - a) / n / 2;
      if (p && was && Math.abs(d - last) < 1.1 && Math.abs(mid) > 0.9 + L / 2) piece(before, ...was, ...p, tall);
      was = p; last = d;
    }
  }
  return { out, solid };
}

/** Ferns and bushes between the trees of a wood, where a rider can see them. trees: see TileData; only those from `from` on. */
export function undergrowth(trees: number[], from: number, g: Ground, mask: Mask, region: Region, x0: number, z0: number, seed: number, deep: (x: number, z: number) => boolean, paved: ((x: number, z: number) => boolean) | null, out: number[], /** So many numbers there are elsewhere already. */ had = 0) {
  if (region.dry > 0.6) return;
  const ferny = region.conifer > 0.3 ? 0.7 : 0.18;
  for (let i = from; i < trees.length && had + out.length < MOST * 8; i += 6) {
    const kind = trees[i + 4], x = trees[i] - x0, z = trees[i + 2] - z0;
    if ((kind !== TREE.leaf && kind !== TREE.fir && kind !== TREE.tall) || mask.at(x, z) & YARD) continue;
    let near = false, home = false;
    for (let a = 0; a < 6.2 && !home; a += 0.785) home = (mask.at(x + Math.cos(a) * 9, z + Math.sin(a) * 9) & HOUSE) !== 0;
    if (home) continue;
    for (const r of [7, 15, 24]) for (let a = 0; a < 6.2 && !near; a += 0.785) near = (mask.at(x + Math.cos(a) * r, z + Math.sin(a) * r) & ROAD) !== 0;
    if (!near || !deep(x, z)) continue;
    for (let k = 0; k < 3; k++) {
      const r = (q: number) => hash(seed + q, i, k), a = r(1) * 6.283, d = (kind === TREE.fir ? 2.6 : 0.8) + r(2) * 2.6, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (px < 0 || pz < 0 || px > g.size || pz > g.size || (mask.at(px, pz) | mask.at(px + 0.9, pz) | mask.at(px - 0.9, pz) | mask.at(px, pz + 0.9) | mask.at(px, pz - 0.9)) & (ROAD | HOUSE | WATER) || paved?.(px, pz)) continue;
      const fern = r(3) < ferny;
      out.push(px + x0, g.height(px, pz) - 0.05, pz + z0, r(4) * 6.28, 0, fern ? 0.55 + r(5) * 0.35 : 0.5 + r(5) * 0.7, fern ? PLOT.fern : PLOT.bush, r(6));
    }
  }
}
export const inWood = (mask: Mask) => (x: number, z: number) => (mask.at(x, z) & WOOD) !== 0;
