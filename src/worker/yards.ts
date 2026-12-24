import { hash } from '../shared/geo';
import { PLOT } from '../shared/types';
import { DIRT, type Ground, HOUSE, type Mask, ROAD, type Surf, WATER } from './geom';
import type { Trim } from './trim';

/** Adds one plant: x and z on the tile, turn, size, kind of PLOT and a number of its own. */
export type Strew = (x: number, z: number, turn: number, size: number, kind: number, r: number, sink?: number) => void;

/** A garden that neighbours share: raised beds in rows, with bark on the paths between them. Seattle calls them P-patches. */
export function patches(rings: number[][], g: Ground, mask: Mask, seed: number, inside: (x: number, z: number) => boolean, use: Surf, trim: Trim, strew: Strew) {
  const r = rings[0];
  let dx = 1, dz = 0, most = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const a = r[i] - r[j], b = r[i + 1] - r[j + 1], l = Math.hypot(a, b); if (l > most) { most = l; dx = a / l; dz = b / l; } }
  for (let i = 0; i < r.length; i += 2) { const u = r[i] * dx + r[i + 1] * dz, v = r[i + 1] * dx - r[i] * dz; x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v); }
  let n = 0;
  for (let v = z0 + 1; v + 1.2 < z1; v += 2.1) for (let u = x0 + 0.9; u + 3 < x1; u += 4) {
    if (n > 420) return;
    const at = (a: number, b: number): [number, number] => [(u + a) * dx - (v + b) * dz, (u + a) * dz + (v + b) * dx], ends = [at(0, 0), at(3, 0), at(3, 1.2), at(0, 1.2)], k = n++, h = (i: number) => hash(seed + i, k);
    if (ends.some(([x, z]) => x < 1 || z < 1 || x > g.size - 1 || z > g.size - 1 || !inside(x, z) || mask.at(x, z) & (ROAD | HOUSE | WATER))) continue;
    const y = Math.max(...ends.map(([x, z]) => g.height(x, z))) + 0.26, wood = [0x7a6650, 0x8c7a62, 0x665646][Math.floor(h(1) * 3)];
    g.drape(use, ends.flat(), 0x4a3826, DIRT, 0.2);
    ends.forEach(([x, z], i) => { const [a, b] = ends[(i + 1) % 4]; trim.bar([x, y - 0.17, z], [a, y - 0.17, b], 0.1, wood); });
    if (h(2) < 0.86) for (let i = 0; i < 4; i++) { const [x, z] = at(0.45 + i * 0.7, 0.4 + 0.4 * h(i + 3)); strew(x, z, h(i + 9) * 6.28, 0.3 + 0.35 * h(i + 13), h(i + 17) < 0.25 ? PLOT.bush : PLOT.fern, h(i + 21), -0.16); }
  }
}

/** Bushes on heaths, in flower beds and at the edge of woods: about one for every so many square metres. */
export function bushes(rings: number[][], g: Ground, mask: Mask, seed: number, inside: (x: number, z: number) => boolean, every: number, strew: Strew) {
  const r = rings[0], one = Math.sqrt(every);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, n = 0;
  for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
  for (let i = Math.floor(Math.max(0, x0) / one); i * one < Math.min(g.size, x1); i++) for (let j = Math.floor(Math.max(0, z0) / one); j * one < Math.min(g.size, z1); j++) {
    const x = (i + hash(seed, i, j)) * one, z = (j + hash(seed + 1, i, j)) * one, k = hash(seed + 2, i, j);
    if (n > 1200) return;
    if (x >= g.size || z >= g.size || !inside(x, z) || mask.at(x, z) & (ROAD | HOUSE | WATER)) continue;
    n++; strew(x, z, k * 40, 0.45 + 0.75 * hash(seed + 3, i, j) ** 2, k < 0.6 ? PLOT.bush : PLOT.fern, hash(seed + 4, i, j));
  }
}
