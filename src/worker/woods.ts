import type { Region } from '../shared/region';
import { hash, mix } from '../shared/geo';
import { GRASS, HOUSE, Mask, ROAD, Surf, WATER, WOOD, type Ground } from './geom';
import type { Overture } from './overture';
import { polygons } from './rings';
import { trim } from './buildings';

// The street map knows only the woods that somebody has drawn. What satellites see is more complete: every place on earth where trees stand
// close together, about ten metres fine. It is part of Overture's map and comes from ESA WorldCover.

const Z = 12;

export const TREES = ['forest', 'mangrove'], FIELDS = ['crop', 'grass', 'shrub', 'wetland', 'barren', 'moss', 'snow'];
/** The woods, or what else satellites see there, in one square of the map at zoom 14, in metres from its corner. Nothing if they can't be had. */
export async function woodsOf(land: Overture, tx: number, ty: number, size: number, kinds = TREES): Promise<number[][][]> {
  const deep = 2 ** (14 - Z), t = await land.get(Z, Math.floor(tx / deep), Math.floor(ty / deep)).catch(() => null), l = t?.layers.land_cover, out: number[][][] = [];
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

/** Woods from far away, where nobody can tell one tree from another: a blanket at the height of the tree tops, rough enough to catch light and shadow. */
export function canopy(g: Ground, mask: Mask, region: Region, seed: number): Surf {
  const s = new Surf(), n = g.n, w = n + 1, full = new Float32Array(w * w), at = new Int32Array(w * w).fill(-1);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    let c = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const m = mask.at(Math.min(g.size - 0.1, Math.max(0, (i + a * 0.33) * g.cell)), Math.min(g.size - 0.1, Math.max(0, (j + b * 0.33) * g.cell)));
      if (m & WOOD && !(m & (HOUSE | ROAD | WATER))) c++;
    }
    full[j * w + i] = c / 9;
  }
  const fir = region.conifer, vert = (i: number, j: number) => {
    const o = j * w + i;
    if (at[o] >= 0) return at[o];
    const r = (q: number) => hash(seed + q, i, j), c = full[o], turned = r(3) < region.fall * (1 - fir) * 0.5, light = 0.72 + r(1) * 0.5;
    const [red, green, blue] = turned ? [0x8a, 0x64, 0x2c] : [mix(0x47, 0x2c, fir), mix(0x59, 0x41, fir), mix(0x2c, 0x2a, fir)];
    const rgb = (Math.min(255, red * light) << 16) | (Math.min(255, green * light) << 8) | Math.min(255, blue * light), a = (r(4) - 0.5) * 1.1, b = (r(5) - 0.5) * 1.1, l = Math.hypot(a, 1, b);
    // Not displaced at the border, so that the next square goes on where this one ends.
    const rim = i === 0 || j === 0 || i === n || j === n;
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
