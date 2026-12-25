import type { Region } from '../shared/region';
import { hash, mix } from '../shared/geo';
import { FOREST, GRASS, HOUSE, Mask, ROAD, Surf, WATER, WOOD, type Ground } from './geom';
import type { Overture } from './overture';
import { polygons } from './rings';
import { trim } from './buildings';

// The street map knows only the woods that somebody has drawn. What satellites see is more complete: every place on earth where trees stand
// close together, about ten metres fine. It is part of Overture's map and comes from ESA WorldCover.

const Z = 12;

export const TREES = ['forest', 'mangrove'], FIELDS = ['crop', 'grass', 'shrub', 'wetland', 'barren', 'moss', 'snow'];
/** The woods, or what else satellites see there, in one square of the map at zoom 14, in metres from its corner. Nothing if they can't be had. */
export async function woodsOf(land: Overture, tx: number, ty: number, size: number, kinds = TREES): Promise<number[][][]> {
  const deep = 2 ** (14 - Z), t = await land.get(Z, Math.floor(tx / deep), Math.floor(ty / deep)), l = t?.layers.land_cover, out: number[][][] = [];
  if (!l) return out;
  const k = (size * deep) / l.extent, dx = (((tx % deep) + deep) % deep) * size, dz = (((ty % deep) + deep) % deep) * size;
  for (let i = 0; i < l.length; i++) {
    const f = l.feature(i);
    if (f.type !== 3 || !kinds.includes(String(f.properties.subtype))) continue;
    for (const rings of polygons(f.loadGeometry(), k)) {
      // The edge must be met exactly. A clearing that sticks out of its wood by a rounding error would be lost.
      const own = (r: number[]) => trim(r.map((v, q) => v - (q % 2 ? dz : dx)), size).map((v) => (Math.abs(v) < 1e-6 ? 0 : Math.abs(v - size) < 1e-6 ? size : v)), wood = own(rings[0]);
      // What lies wholly outside is gone; so is a wood of which only a hole reaches in here.
      if (wood.length > 5) out.push([wood, ...rings.slice(1).map(own).filter((r) => r.length > 5)]);
    }
  }
  return out;
}

/** The dark ground between the trees of a wood. It is made from the mask on a fixed grid, not from the outlines: a wood can have thousands of small clearings. */
export function woodFloor(g: Ground, mask: Mask, S = 4): Surf | null {
  const n = g.n, w = n + 1, W = n * S + 1, e = g.cell / S, some = new Uint8Array(n * n), s = new Surf(), RGB = 0x3d4b26, LIFT = 0.028; // above the lawn of the park around it, below paths
  // Which squares of the ground hold any wood, and which nothing else.
  // Every row and column samples the same mask coordinates. Adjacent squares share the last sample.
  const axis = new Int32Array(n * 5 + 1);
  for (let i = 0; i < n; i++) for (let q = 0; q <= 5; q++) axis[i * 5 + q] = Math.floor((i + q / 5) * g.cell * mask.k);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let c = 0;
    for (let y = j * 5; y <= j * 5 + 5; y++) {
      const row = axis[y] * mask.n;
      if (row >= mask.a.length) continue;
      for (let x = i * 5; x <= i * 5 + 5; x++) if (axis[x] < mask.n && mask.a[row + axis[x]] & WOOD) c++;
    }
    some[j * n + i] = c === 36 ? 2 : +(c > 0);
  }
  if (!some.some(Boolean)) return null;
  const full = new Float32Array(W * W).fill(-1), at = new Int32Array(w * w).fill(-1);
  const cover = (i: number, j: number) => { const o = j * W + i; if (full[o] < 0) { let c = 0; for (let q = 0; q < 9; q++) if (mask.at(Math.min(g.size - 0.1, Math.max(0, (i + ((q % 3) - 1) * 0.4) * e)), Math.min(g.size - 0.1, Math.max(0, (j + (Math.floor(q / 3) - 1) * 0.4) * e))) & WOOD) c++; full[o] = c / 9; } return full[o]; };
  const vert = (x: number, z: number) => { const [a, b, c] = g.normal(x, z); return s.vert(x, g.height(x, z) + LIFT, z, a, b, c, x, z, RGB, FOREST); }, corner = (i: number, j: number) => { const o = j * w + i; return at[o] < 0 ? (at[o] = vert(i * g.cell, j * g.cell)) : at[o]; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const what = some[j * n + i], shore = g.dry.has(j * n + i);
    if (!what) continue;
    if (what > 1 && !shore) { const a = corner(i, j), b = corner(i, j + 1), c = corner(i + 1, j), d = corner(i + 1, j + 1); s.tri(a, b, c); s.tri(c, b, d); continue; }
    // At its edge the ground's own two triangles are cut into smaller ones, and those where the wood ends.
    for (let v = j * S; v < j * S + S; v++) for (let u = i * S; u < i * S + S; u++) for (const t of [[u, v, u, v + 1, u + 1, v], [u + 1, v, u, v + 1, u + 1, v + 1]]) {
      const poly: number[] = [];
      for (let q = 0; q < 6; q += 2) {
        const [ax, az, bx, bz] = [t[q], t[q + 1], t[(q + 2) % 6], t[(q + 3) % 6]], a = cover(ax, az) - 0.45, b = cover(bx, bz) - 0.45;
        if (a > 0) poly.push(ax * e, az * e);
        if (a > 0 !== b > 0) { const k = a / (a - b); poly.push((ax + (bx - ax) * k) * e, (az + (bz - az) * k) * e); }
      }
      if (poly.length < 6) continue;
      if (shore) { g.drape(s, poly, RGB, FOREST, LIFT, undefined, true); continue; }
      const p: number[] = [];
      for (let q = 0; q < poly.length; q += 2) p.push(vert(poly[q], poly[q + 1]));
      for (let q = 2; q < p.length; q++) s.tri(p[0], p[q - 1], p[q]);
    }
  }
  return s;
}

/** Woods from far away, where nobody can tell one tree from another: a blanket at the height of the tree tops, rough enough to catch light and shadow. tx, ty: which square of the map it is. */
export function canopy(g: Ground, mask: Mask, region: Region, tx: number, ty: number): Surf {
  const s = new Surf(), n = g.n, w = n + 1, full = new Float32Array(w * w), at = new Int32Array(w * w).fill(-1);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    // At the border only what lies right on it counts, and no houses, which only one of the two squares knows. So the next square goes on where this one ends.
    const ri = i === 0 || i === n, rj = j === 0 || j === n, not = ri || rj ? ROAD | WATER : HOUSE | ROAD | WATER;
    let c = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const m = mask.at(Math.min(g.size - 0.1, Math.max(0, (i + (ri ? 0 : a * 0.33)) * g.cell)), Math.min(g.size - 0.1, Math.max(0, (j + (rj ? 0 : b * 0.33)) * g.cell)));
      if (m & WOOD && !(m & not)) c++;
    }
    full[j * w + i] = c / 9;
  }
  const fir = region.conifer, vert = (i: number, j: number) => {
    const o = j * w + i;
    if (at[o] >= 0) return at[o];
    const r = (q: number) => hash(q, tx * n + i, ty * n + j), c = full[o], turned = r(3) < region.fall * (1 - fir) * 0.5 ? 0.35 + r(6) * 0.4 : 0, light = 0.72 + r(1) * 0.5;
    const [red, green, blue] = [mix(mix(0x47, 0x2c, fir), 0x76, turned), mix(mix(0x59, 0x41, fir), 0x62, turned), mix(mix(0x2c, 0x2a, fir), 0x2c, turned)];
    const rgb = (Math.min(255, red * light) << 16) | (Math.min(255, green * light) << 8) | Math.min(255, blue * light), a = (r(4) - 0.5) * 1.1, b = (r(5) - 0.5) * 1.1, l = Math.hypot(a, 1, b), rim = i === 0 || j === 0 || i === n || j === n;
    return (at[o] = s.vert(i * g.cell, g.h[o] + (c > 0.2 ? 4 + 7 * c + (rim ? 0 : (r(2) - 0.4) * 6) : -1), j * g.cell, a / l, 1 / l, b / l, i * 0.7, j * 0.7, rgb, GRASS));
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = j * w + i;
    if (full[o] + full[o + 1] + full[o + w] + full[o + w + 1] < 1.2) continue;
    const a = vert(i, j), b = vert(i, j + 1), c = vert(i + 1, j), d = vert(i + 1, j + 1);
    s.tri(a, b, c); s.tri(c, b, d);
  }
  return s;
}
