import { hash } from '../shared/geo';
import { PLOT, THING, TREE } from '../shared/types';
import { BLOCK, DIRT, GRASS, type Ground, HOUSE, LAWN, type Mask, MEADOW, PLAIN, ROAD, type Surf, WATER, WOOD, YARD } from './geom';
import { HARD, OPEN_GRASS, OTHER, RESIDENTIAL, SQUARE } from './soil';
import { type Line, type Props, spot } from './streets';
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

/** Gaps in a row of homes. Leave a mown edge along the street and a mix
 * of tended lots and tall grass. The boundaries are estimates. */
export function vacant(lines: Line[], g: Ground, mask: Mask, soil: Mask, seed: number, green: Surf, x0: number, z0: number, props: Props, listed: boolean, plots: number[], fences: number[], tall: number[], kept: (x: number, z: number) => boolean) {
  const taken = HOUSE | ROAD | WATER | WOOD | BLOCK, used = HARD | SQUARE | OTHER;
  for (const [i, l] of lines.entries()) {
    if (l.rank !== 2 || l.dirt || l.main || l.measured || l.len < 32) continue;
    for (const side of [-1, 1]) for (let s = 16; s < l.len - 12; s += 15) {
      const q = spot(l, s, side * (l.half + l.walk)), u = -side * q.dz, v = side * q.dx;
      const x = q.x + u * 11, z = q.z + v * 11;
      const land = soil.at(x, z), field = land & OPEN_GRASS, avoid = field ? taken : taken | LAWN;
      if (Math.min(x, z, g.size - x, g.size - z) < 17 || mask.at(x, z) & (avoid | YARD) || land & used) continue;
      const at = (t: number, d: number): [number, number] => [q.x + q.dx * t + u * d, q.z + q.dz * t + v * d];
      if (!(land & (RESIDENTIAL | OPEN_GRASS)) && ![-26, 26, -45, 45].some(t => mask.at(...at(t, 12)) & YARD)) continue;
      const r = (k: number) => hash(seed + i, side * s, k), w = 5.7 + r(1) * 1.5, back = 14 + 7 * r(2);
      if (kept(x, z) || l.cross.some(c => Math.abs(c.s - s) < c.half + 9)) continue;
      let clear = true;
      const level = g.height(x, z);
      for (let d = 1.2; d <= back + 1 && clear; d += 2) for (let t = -w; t <= w + .1; t += w / 3) {
        const a = q.x + q.dx * t + u * d, b = q.z + q.dz * t + v * d;
        if (mask.at(a, b) & avoid || soil.at(a, b) & used || Math.abs(g.height(a, b) - level) > 1.3 || (Math.abs(t) > w - .1 && kept(a, b))) { clear = false; break; }
      }
      if (!clear) continue;
      const mown = field ? r(7) < .4 : r(3) < .31, edge = .65 + r(4) * 2, cut = r(5) * 3;
      // Mapped grass can grow long at the edges without implying a former house.
      if (field && mown) continue;
      const poly = [...at(-w, edge + cut + 1), ...at(1 - w, edge), ...at(-1, edge + 3 * r(60)), ...at(w - cut, edge + .4),
        ...at(w, edge + 2), ...at(w - r(61) * 2, back), ...at(0, back - 3 * r(62)), ...at(-w, back - 1)];
      g.drape(green, poly, mown ? 0x71884c : r(6) < .6 ? 0x8e9559 : 0x95935b, mown ? GRASS : MEADOW, .03);
      if (!mown) tall.push(x + x0 - 14, z + z0 - 14, x + x0 + 14, z + z0 + 14);
      // Reserve it against the cross street without seeding another stand of trees.
      soil.fill([[...at(1 - w, edge), ...at(w - 1, edge), ...at(w - 1, back), ...at(1 - w, back)]], OTHER);
      // A few sections of a walk, or the two wheel strips of a drive.
      const drive = r(7) < .23, mid = drive ? w - 1.7 : r(8) * 3 - 1.5;
      if (!field && (drive || r(7) < .57)) for (const t of drive ? [mid - .82, mid + .82] : [mid]) {
        const h = drive ? .26 : .51;
        for (let j = 0; j < (drive ? 8 : 5); j++) if (!j || r(10 + j) > .34) {
          const d = j * 1.32;
          g.drape(green, [...at(t - h, d), ...at(t + h, d), ...at(t + h, d + 1.28), ...at(t - h, d + 1.24)], r(20 + j) < .5 ? 0x928d7a : 0xa39e89, PLAIN, .041);
        }
      }
      if (!mown) for (let j = 0; j < r(29) * 3; j++) {
        const [a, b] = at(-w + .8 + j * .85, back - 3 - r(30 + j) * 4);
        plots.push(a + x0, g.height(a, b) - .06, b + z0, r(35 + j) * 6, 0, .5 + r(40 + j) * .9, PLOT.bush, r(45 + j));
      }
      if (field) continue;
      if (r(50) < .22) for (let j = 0; j < 3; j++) {
        const d = 5 + j * 2.4, [a, b] = at(-w, d), start = at(-w, d - 1.2), end = at(-w, d + 1.2);
        plots.push(a + x0, g.height(a, b) - .06, b + z0, Math.atan2(u, -v), Math.atan2(g.height(...end) - g.height(...start), 2.4) + (j - 1) * .045, .68, PLOT.fence, r(51));
        fences.push(...start, ...end);
      }
      if (!listed && r(52) < .28) {
        const [a, b] = at(2 * r(57) - 1, back - 2);
        props.trees.push(a + x0, g.height(a, b), b + z0, .85 + r(53), TREE.leaf, 6 * r(54));
        props.posts.push(a + x0, b + z0, .2, 9);
      }
      // Sidewalks already get hydrants with the other street furniture.
      if (!l.walk && r(55) < .09) {
        const [a, b] = at(-4, 1.2);
        props.things.push(a + x0, g.height(a, b), b + z0, Math.atan2(-u, v), THING.hydrant.id, r(56));
        props.posts.push(a + x0, b + z0, THING.hydrant.r, THING.hydrant.h);
      }
    }
  }
}
