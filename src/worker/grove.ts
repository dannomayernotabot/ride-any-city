import { hash, mercX, mercY, TILES } from '../shared/geo';
import { FORM, SPECIES, speciesOf } from '../shared/species';
import { PLOT, RISE, TREE } from '../shared/types';
import { DIRT, Ground, HOUSE, LAWN, Mask, PLAIN, ROAD, Surf, WATER, WOOD, YARD } from './geom';
import type { Near } from './outside';
import { clearBelow } from './spans';
import type { Sheet } from './survey';

/** One surveyed tree: where its trunk stands, how high and how wide it is, how thick its trunk, all in metres; which species, whether somebody measured it on foot, as all trees along the streets, and whether it grows in a pit in the pavement. */
export interface Tree { x: number; z: number; h: number; r: number; trunk: number; s: number; known: boolean; pit: boolean; /** Its lower boughs are gone, wherever it stands. */ limbed?: boolean }

export function treesOf(sheet: Sheet, size: number): Tree[] {
  const at = sheet.spots('tree', size, 8), h = sheet.list('tree.h'), r = sheet.list('tree.r'), s = sheet.list('tree.s'), t = sheet.list('tree.t'), p = sheet.list('tree.p');
  // Measured from the air, a bridge or a crane above a small tree looks like the top of that tree. No broad crown is as slim as that.
  return Array.from(h, (_, i) => { const k = SPECIES[s[i]] ? s[i] : 0, high = Math.min(h[i] / 4, SPECIES[k].kind ? Infinity : Math.min(35, 6 + r[i] * 0.5)); return { x: at[i * 2], z: at[i * 2 + 1], h: high, r: r[i] / 10, trunk: t[i] ? t[i] / 50 : Math.max(0.06, high * SPECIES[k].trunk), s: k, known: t[i] > 0, pit: p[i] === 1 }; });
}

/** Keeps street trees out of the house behind them: a gardener cuts the crown back, and a trunk that stands too close moves up to 65 cm towards the kerb. */
export function cutBack(trees: Tree[], ax: number, az: number, bx: number, bz: number) {
  const ux = bx - ax, uz = bz - az, l2 = ux * ux + uz * uz;
  for (const t of trees) {
    const k = ((t.x - ax) * ux + (t.z - az) * uz) / l2, dx = t.x - ax - ux * k, dz = t.z - az - uz * k, d = Math.hypot(dx, dz);
    // The outer twigs reach a hand or two past the measured crown.
    if (!t.known || d < 0.3 || d > t.r + 0.35 || k * Math.sqrt(l2) < -t.r || (1 - k) * Math.sqrt(l2) < -t.r) continue;
    const by = Math.min(0.65, t.r + 0.35 - d); t.x += (dx / d) * by; t.z += (dz / d) * by; t.r = Math.min(t.r, Math.max(1, d + by - 0.35));
  }
}

/** Marks as wood where crowns cover at least this share of the ground around them. A row along a street or single trees on a lawn are no wood. past: how far leaves lie beyond a crown, so that a wood has one floor and not a patch below each tree. */
export function shade(trees: Tree[], mask: Mask, size: number, share: number, past = 0) {
  const C = 12, n = Math.ceil(size / C) + 2, sum = new Float32Array(n * n), cell = (v: number) => Math.min(n - 2, Math.max(1, Math.floor(v / C) + 1)), high = trees.filter((t) => t.h > 4.5);
  for (const t of high) sum[cell(t.z) * n + cell(t.x)] += Math.PI * t.r * t.r;
  for (const t of high) {
    let c = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) c += sum[(cell(t.z) + j) * n + cell(t.x) + i];
    if (c > share * 9 * C * C) mask.disc(t.x, t.z, t.r * 1.05 + past, WOOD);
  }
}

const SHRUB = speciesOf('shrub');
/** What a tree is drawn as. */
export function kindOf(t: Tree, mask: Mask): number {
  const k = SPECIES[t.s].kind;
  if (k !== 1) return k ? TREE.palm : TREE.leaf;
  if (t.limbed) return TREE.tall;
  if (t.r < t.h * 0.13) return TREE.cypress;
  // Among others, or close to a street or a house, a fir has lost its lower boughs.
  return t.h > 9 && (mask.at(t.x, t.z) & WOOD || [0, 1, 2, 3].some((q) => mask.at(t.x + [1, -1, 0, 0][q] * t.r * 0.8, t.z + [0, 0, 1, -1][q] * t.r * 0.8) & (ROAD | HOUSE))) ? TREE.tall : TREE.fir;
}
/** Plants what the survey knows, and nothing else. forms: see TileData; onRoad: where cars drive, without the pavements. */
export function plantTrue(trees: Tree[], g: Ground, mask: Mask, out: { trees: number[]; posts: number[] }, forms: number[], x0: number, z0: number, floor: Surf, onRoad: (x: number, z: number) => boolean, playing: (x: number, z: number) => boolean, avoid?: Near, paved?: ((x: number, z: number) => boolean) | null, aisle?: (x: number, z: number) => boolean) {
  for (const t of trees) {
    let { x, z } = t;
    if (playing(x, z)) continue;
    // From the air one sees only the crown. If its middle lies above a roof, a path or a street, the trunk stands beside that. Trees along a street are where they were measured, unless a car would hit them.
    const radius = Math.max(0.09, t.trunk / 2), e = t.trunk / 2 + 0.65, open = (px: number, pz: number) => {
      // The four corners of the iron rim must clear the kerb as well as the trunk.
      if (t.known) {
        if (mask.at(px, pz) & (HOUSE | WATER) || onRoad(px, pz)) return false;
        const w = PIT + .14;
        return !t.pit || !(onRoad(px - w, pz - w) || onRoad(px + w, pz - w) || onRoad(px + w, pz + w) || onRoad(px - w, pz + w));
      }
      // An unmarked drive can still show up in the aerial beside the house.
      if (mask.at(px, pz) & YARD && paved?.(px, pz)) return false;
      // At the edge a wider street on the next tile can reach beyond the mask.
      if (Math.min(px, pz, g.size - px, g.size - pz) < 11 && onRoad(px, pz)) return false;
      return ![[0, 0], [e, 0], [-e, 0], [0, e], [0, -e]].some(([a, b]) => mask.at(px + a, pz + b) & (HOUSE | WATER | ROAD));
    };
    const free = (px: number, pz: number) => open(px, pz) && !avoid?.hit(px, pz, radius);
    if (!free(x, z)) {
      let to: [number, number] | null = null;
      const step = t.known && t.pit ? .3 : .8;
      for (let q = step; q <= t.r + 1.2 && !to; q += step) for (let a = 0; a < 8 && !to; a++) { const px = x + Math.cos(a * 0.785) * q, pz = z + Math.sin(a * 0.785) * q; if (free(px, pz)) to = [px, pz]; }
      if (!to || playing(...to)) continue;
      [x, z] = to;
    }
    if (x < 0 || z < 0 || x >= g.size || z >= g.size) continue;
    // Between the houses and the kerb the ground lies a step higher.
    const raised = t.known && (mask.at(x, z) & ROAD) !== 0 && [0, 1, 2, 3, 4, 5, 6, 7].some((a) => onRoad(x + Math.cos(a * 0.785) * 3.5, z + Math.sin(a * 0.785) * 3.5));
    setTree(t, kindOf(t, mask), x + x0, g.height(x, z) + (raised ? RISE.walk : 0), z + z0, out, forms);
    if (raised) soil(x, z, g, floor, t.pit, RISE.walk);
    else if (aisle?.(x, z) && !(mask.at(x, z) & (ROAD | WOOD | YARD | LAWN))) soil(x, z, g, floor, true, 0);
  }
}

export function setTree(t: Tree, kind: number, x: number, y: number, z: number, out: { trees: number[]; posts: number[] }, forms: number[]) {
  out.trees.push(x, y, z, t.h / FORM[kind][0], kind, hash(Math.round(t.x * 10), Math.round(t.z * 10), 5) * 6.28);
  forms.push(t.s, t.h, t.r, t.trunk);
  if (t.s !== SHRUB && t.h > 2.6) out.posts.push(x, z, Math.max(0.09, t.trunk / 2), 9);
}

const PIT = .72;
/** The open soil around a street tree: downtown a square with a rim around it, elsewhere a round patch in the pavement or the grass. */
function soil(x: number, z: number, g: Ground, floor: Surf, pit: boolean, rise: number) {
  if (!pit) { g.path(floor, [0, 1, 2, 3, 4, 5, 6].flatMap((a) => [x + Math.cos(a * 0.8976) * 0.58, z + Math.sin(a * 0.8976) * 0.58]), 0x57483a, DIRT, rise + 0.014, undefined, true); return; }
  for (const [e, rgb, kind, up] of [[PIT, 0x6d6a63, PLAIN, 0.012], [PIT - .1, 0x57483a, DIRT, 0.016]]) g.path(floor, [x - e, z - e, x + e, z - e, x + e, z + e, x - e, z + e], rgb, kind, rise + up, undefined, true);
}

// Keep the view from Kerry Park open from the Needle to the bay. The whole slope fits in one tile.
export function kerryView(tx: number, ty: number, g: Ground, x0: number, z0: number, trees: number[], forms: number[], posts: number[], yard: number[]) {
  const u = mercX(-122.35992) * TILES - tx, v = mercY(47.62946) * TILES - ty;
  if (u < 0 || u >= 1 || v < 0 || v >= 1) return;
  const x = u * g.size, z = v * g.size, wall = g.height(x, z) + 0.45;
  // Bearings 120 to 200 degrees, allowing for branches at the edges. Keep low crowns down the hill.
  const limit = (a: number, b: number, r: number) => {
    const dx = a - x, dz = b - z;
    if (dz < 0 || dx * 0.5 - dz * 0.866 > r || -dx * 0.94 - dz * 0.342 > r) return Infinity;
    return wall - Math.min(9, Math.hypot(dx, dz) * 0.045);
  };
  clearBelow((a, b) => limit(a, b, 4), { trees, forms, posts, lamps: [], signals: [] }, x0, z0);
  for (let i = 0; i < yard.length; i += 8) if (yard[i + 6] <= PLOT.hedge) {
    const room = limit(yard[i] - x0, yard[i + 2] - z0, 1) - yard[i + 1];
    yard[i + 5] = Math.min(yard[i + 5], Math.max(0.15, room / 1.4));
  }
}
