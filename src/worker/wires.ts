import { hash } from '../shared/geo';
import type { Region } from '../shared/region';
import { RISE } from '../shared/types';
import type { Wall } from './buildings';
import { BLOCK, DRIVE, type Ground, HOUSE, type Mask, WATER } from './geom';
import { type Line, type Names, type Occupied, roadways, spot, yawOf } from './streets';

// Poles with wires over the quiet streets, where they are not under the ground: in Japan, in much of Asia and Latin America, and beside American homes.

interface Pole { x: number; z: number; y: number; dx: number; dz: number; to: number[] }
/** poles: x, y, z, turn, seed. wires: both ends at the foot of the poles, and 0; or the two ends of a single wire to a house, and 1. */
export function wire(lines: Line[], g: Ground, mask: Mask, names: Names, region: Region, walls: Wall[], posts: number[], occupied: Occupied, under: (x: number, z: number) => boolean, x0: number, z0: number, seed: number): { poles: number[]; wires: number[] } {
  const poles: number[] = [], wires: number[] = [], { share, town, wood } = region.street.poles;
  if (!share) return { poles, wires };
  const C = 24, id = (x: number, z: number) => Math.floor(x / C) * 4096 + Math.floor(z / C), all: Pole[] = [], cells = new Map<number, number[]>(), held = roadways(lines, true), step = wood ? 38 : 31;
  const full = new Map<number, number[]>(); for (let i = 0; i < posts.length; i += 4) { const k = id(posts[i] - x0, posts[i + 1] - z0), c = full.get(k); if (c) c.push(posts[i] - x0, posts[i + 1] - z0); else full.set(k, [posts[i] - x0, posts[i + 1] - z0]); }
  const free = (x: number, z: number) => { for (const i of [-1, 1]) for (const j of [-1, 1]) { const c = full.get(id(x + i * 1.3, z + j * 1.3)); if (c) for (let k = 0; k < c.length; k += 2) if (Math.hypot(c[k] - x, c[k + 1] - z) < 1.3) return false; } return true; };
  lines.forEach((l, n) => {
    if (l.rank < 2 || l.rank > 3 || l.dirt || l.len < step * 0.45 || l.half > 5.5) return;
    const m = spot(l, l.len / 2), name = names.at(m.x, m.z, m.dx, m.dz);
    // A whole street has them or has none, always on the side that lies to the southeast.
    if (hash(seed * +!name, name ? [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) : n, 41) > share) return;
    const side = -m.dz * 0.92 + m.dx * 0.39 > 0 ? 1 : -1, many = Math.max(1, Math.round(l.len / step)), off = side * (l.half + (l.verge > 1.4 ? 0.8 : l.walk > 0.8 ? 0.38 : 0.3));
    for (let i = 0; i < many; i++) for (const d of [0, 2, -2, 4.5, -4.5]) {
      const s = ((i + 0.5) * l.len) / many + d, q = spot(l, s, off);
      if (s < 1 || s > l.len - 1 || q.x < 0 || q.z < 0 || q.x >= g.size || q.z >= g.size || l.cross.some((c) => Math.abs(c.s - s) < c.half + 2) || held(l, s, off, 0.35) || occupied(q.x, q.z, 0.17) || mask.at(q.x, q.z) & (HOUSE | WATER | DRIVE) || under(q.x, q.z) || !free(q.x, q.z)) continue;
      let homes = 0, blocks = 0;
      for (const o of [-1, 1]) for (let e = l.half + 3; e < l.half + 24; e += 3) { const a = mask.at(q.x - q.dz * o * e, q.z + q.dx * o * e); if (a & BLOCK) blocks++; else if (a & HOUSE) homes++; }
      if (!town && (!homes || blocks)) break;
      const k = id(q.x, q.z), c = cells.get(k);
      if (c) c.push(all.length); else cells.set(k, [all.length]);
      all.push({ x: q.x, z: q.z, y: g.height(q.x, q.z) + (l.walk > 0.8 ? RISE.walk : 0), dx: q.dx, dz: q.dz, to: [] });
      break;
    }
  });
  const clear = (a: Pole, b: Pole) => { const d = Math.hypot(b.x - a.x, b.z - a.z); for (let s = 3; s < d - 2; s += 3) { const x = a.x + ((b.x - a.x) * s) / d, z = a.z + ((b.z - a.z) * s) / d; if (mask.at(x, z) & HOUSE || under(x, z)) return false; } return true; };
  const link = (i: number, j: number) => { all[i].to.push(j); all[j].to.push(i); wires.push(all[i].x + x0, all[i].y, all[i].z + z0, all[j].x + x0, all[j].y, all[j].z + z0, 0); };
  all.forEach((p, i) => {
    // On to the next pole in either direction, also where the street goes on under another number. Now and then to one around the corner.
    for (const way of town && hash(seed, i, 5) < 0.3 ? [1, -1, 0] : [1, -1]) {
      let best = -1, least = step * 1.75;
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const j of cells.get(id(p.x + a * C, p.z + b * C)) ?? []) {
        const q = all[j], ex = q.x - p.x, ez = q.z - p.z, d = Math.hypot(ex, ez), on = ex * p.dx + ez * p.dz;
        if (j === i || d < 6 || d >= least || (way ? on * way < d * 0.94 || Math.abs(q.dx * p.dx + q.dz * p.dz) < 0.75 : Math.abs(q.dx * p.dx + q.dz * p.dz) > 0.5 || d > step)) continue;
        least = d; best = j;
      }
      if (best >= 0 && !p.to.includes(best) && all[best].to.length < 4 && clear(p, all[best])) link(i, best);
    }
  });
  // To the houses beside them.
  const fronts = new Map<number, Wall[]>(); for (const w of walls) if (w.street && w.h > 3 && w.len > 2.5) { const k = id((w.ax + w.bx) / 2, (w.az + w.bz) / 2), c = fronts.get(k); if (c) c.push(w); else fronts.set(k, [w]); }
  all.forEach((p, i) => {
    if (!p.to.length) return;
    poles.push(p.x + x0, p.y, p.z + z0, yawOf(p.dx, p.dz), hash(seed, i, 9));
    const near: [number, Wall][] = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const w of fronts.get(id(p.x + a * C, p.z + b * C)) ?? []) { const ex = p.x - (w.ax + w.bx) / 2, ez = p.z - (w.az + w.bz) / 2, d = Math.hypot(ex, ez); if (d < (wood ? 26 : 17) && (ex * w.nx + ez * w.nz) / d > 0.35) near.push([d, w]); }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, w] of near.slice(0, wood ? 1 : 2)) { const t = 0.2 + 0.6 * hash(seed, i, 13); wires.push(p.x + x0, p.y + 6.7, p.z + z0, w.ax + (w.bx - w.ax) * t + x0, w.y + Math.min(w.h - 0.35, 5.4), w.az + (w.bz - w.az) * t + z0, 1); }
  });
  return { poles, wires };
}
