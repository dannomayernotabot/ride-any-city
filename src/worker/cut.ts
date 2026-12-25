import type { VectorTile } from '@mapbox/vector-tile';
import { DECK_END, deckRise, HIGH, MASTS, SIGN, SIGN_Z } from '../landmarks/regatta/plan';
import { clamp, mercX, mercY, mix, type Origin, smooth, TILES, toLocal } from '../shared/geo';
import { SPECIES, speciesOf } from '../shared/species';
import { type Ground, gridHeight, HOUSE, type Mask, ROAD, WATER } from './geom';
import type { Tree } from './grove';
import { inRing } from './rings';
import type { Terrain } from './terrain';
import { EXT, finer, type Way } from './ways';

/**
 * The Montlake Cut in Seattle. A walk runs along both sides a step above the water, and a steep green bank rises behind it. The heights
 * were measured every thirteen metres, so they pull the bank out to the water and the walk up onto it. Here the ground is dug out again.
 * Both edges of the water, west to east: metres east and south of the middle of the bridge.
 */
const LAT = 47.647291, LON = -122.30462, NORTH = [-334, -57, -317, -53, -178, -31, -166, -24.2, 103, -23, 105, -25.4, 292, -24.2, 300, -27], SOUTH = [-335, 27.3, -176, 28.5, -168, 23.7, -56, 24.5, 105, 24.5, 108, 28.5, 140, 29.7, 231, 30.9, 282, 32.5, 300, 34];
/** The walk lies this high above the water, and level as far back as this. */
const WALK = 1.6, WIDE = 9;
const edge = (p: number[], x: number) => { let i = 2; while (i < p.length - 2 && p[i] < x) i += 2; return mix(p[i - 1], p[i + 1], clamp((x - p[i - 2]) / (p[i] - p[i - 2]), 0, 1)); };

/** Gives back how high the ground was at the two ends of the bridge. Its deck keeps to that and not to the walks below it. */
export function digCut(t: Terrain, origin: Origin, x0: number, z0: number): ((x: number, z: number) => number | null) | null {
  const { g, level, built } = t, [ox, oz] = toLocal(origin, LAT, LON), { n, cell, h } = g, S = n * cell, east = x0 - ox, south = z0 - oz;
  if (!level || east > 340 || east + S < -375 || south > 90 || south + S < -120) return null;
  const was = h.slice();
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = east + i * cell, z = south + j * cell;
    if (x < -375 || x > 340 || z < -120 || z > 90) continue;
    const k = j * (n + 1) + i, a = edge(NORTH, x), b = edge(SOUTH, x), d = Math.max(a - z, z - b), by = smooth(-375, -335, x) * (1 - smooth(292, 340, x)), water = level[k];
    if (!by || water !== water && d < 26) continue;
    const walk = (water === water ? water : 5.1) + WALK;
    if (d < 26) built[k] = by > 0.5 ? 1 : built[k];
    // The street climbs to the bridge right behind the walk, so the bank is steepest there.
    h[k] = mix(h[k], d < WIDE ? walk : clamp(h[k], walk, walk + (d - WIDE) * mix(1.35, 0.6, smooth(22, 48, Math.abs(x)))), by);
  }
  return (x, z) => (Math.abs(east + x) < 13 && Math.abs(south + z) < 60 ? gridHeight(was, n, x / cell, z / cell) : null);
}

/** The map ends the bridge right above the steepest part of the bank. The deck, its sidewalks and the streets that meet it there move seven metres back, onto firm ground. */
export function longer(t: VectorTile, z: number, x: number, y: number) {
  const ways = t.layers.transportation;
  if (z !== 14 || x !== 2625 || y !== 5719 || !ways) return t;
  const feature = ways.feature.bind(ways);
  ways.feature = (i) => {
    const f = feature(i), load = f.loadGeometry.bind(f), k = 1648 / f.extent;
    f.loadGeometry = () => { const g = load(); for (const line of g) for (const p of line) { const away = p.y * k - 367, side = Math.sign(away); if (Math.abs(p.x * k - 1286.8) < 14 && Math.abs(away * side - 43.6) < 3.4) p.y = (367 + side * 50.6) / k; } return g; };
    return f;
  };
  return t;
}

/** The middle of the bridge, in metres from the corner of the one square that holds the whole Cut. Null in all others. */
const middle = (tx: number, ty: number, size: number): [number, number] | null => (tx === 2625 && ty === 5719 ? [(mercX(LON) * TILES - tx) * size, (mercY(LAT) * TILES - ty) * size] : null);

/** On the map the stairways run on across the walk to the water. Here they end before it, so that one can ride past their foot. */
export function endStairs(ways: Way[], tx: number, ty: number, k: number): Way[] {
  const at = middle(tx, ty, EXT * k);
  if (!at) return ways;
  const clear = (u: number, v: number) => { const x = u * k - at[0], z = v * k - at[1]; return x < -335 || x > 300 || Math.max(edge(NORTH, x) - z, z - edge(SOUTH, x)) > 3.6; };
  return ways.flatMap((w) => {
    if (!w.steps || w.y) return [w];
    const p = finer(w.p, 0.5 / k), out: Way[] = [];
    let run: number[] = [], whole = true;
    const end = () => { if (run.length > 3) out.push({ ...w, p: run }); run = []; };
    for (let i = 0; i < p.length; i += 2) if (clear(p[i], p[i + 1])) run.push(p[i], p[i + 1]); else { whole = false; end(); }
    end();
    return whole ? [w] : out;
  });
}

/** The planner lifts a deck above each path below it and lets it sag in between, while the sidewalks run on straight. This bridge is level: roadway and sidewalks follow one line, side by side. */
export function levelBridge(list: Way[], tx: number, ty: number, k: number, water: (x: number, z: number) => number) {
  const at = middle(tx, ty, EXT * k);
  if (!at) return list;
  const u = tx * EXT + at[0] / k, v = ty * EXT + at[1] / k, base = water(...at);
  return list.map((w) => {
    if (!w.y || w.bank || w.p.some((q, i) => (i % 2 ? Math.abs(q - v) * k > 52 : Math.abs(q - u) * k > 14))) return w;
    const p = finer(w.p, 4 / k), y: number[] = [];
    for (let i = 0; i < p.length; i += 2) {
      const z = (p[i + 1] - v) * k, x = (p[i] - u) * k;
      if (!w.rank) p[i] = u + mix(Math.sign(x) * 8.15, x, smooth(41, DECK_END, Math.abs(z))) / k;
      y.push(base + deckRise(z));
    }
    return { ...w, p, y };
  });
}

const DOUGLAS = speciesOf('douglas fir'), SHRUB = speciesOf('shrub');
/**
 * Along the water the trees stand close beside the walks, and here boughs that hang down to the ground would hang across the walk, between the rider and the race.
 * So tall firs have lost their lower boughs, as anywhere beside a path, crowns are cut back, what is still in the way moves up the bank, and what finds no room there is gone.
 */
export function clearWalks(trees: Tree[], tx: number, ty: number, g: Ground, mask: Mask): Tree[] {
  // The yard of the shell house reaches into the next square.
  const here = middle(tx, ty, g.size), west = middle(tx - 1, ty, g.size), at = here ?? (west && [west[0] - g.size, west[1]]);
  if (!at) return trees;
  const out: Tree[] = [], close: Tree[] = [];
  for (const t of trees) {
    const x = t.x - at[0], z = t.z - at[1], side = z < 2 ? -1 : 1, off = side < 0 ? edge(NORTH, x) - z : z - edge(SOUTH, x);
    // The yard of the old shell house is open down to the water.
    if (x > 299 && x < 372 && z > -63 && z < 2) continue;
    if (x < -345 || x > 299 || off > 30 || t.s === SHRUB) { out.push(t); continue; }
    const fir = SPECIES[t.s].kind === 1, tall = fir && t.h > 15.5;
    if (tall) { t.s = DOUGLAS; t.limbed = true; }
    // How high the lowest leaves hang, and how far beyond them the camera may be.
    const hang = fir ? (tall ? 0.21 * t.h : 0) : 0.1 * t.h, pad = fir ? 3.4 : 1.6;
    const fits = (px: number, pz: number, r: number) => {
      const y = g.height(px, pz) + hang - 2.7;
      for (const e of [0, 1]) for (let i = 0; i < 8; i++) if (mask.at(px + Math.cos(i * 0.785) * e, pz + Math.sin(i * 0.785) * e) & (ROAD | HOUSE | WATER)) return false;
      for (let e = 1.5; e < r + pad; e += 1.2) for (let i = 0; i < 16; i++) { const a = px + Math.cos(i * 0.3927) * e, b = pz + Math.sin(i * 0.3927) * e; if (mask.at(a, b) & ROAD && g.height(a, b) > y) return false; }
      return !close.some((o) => Math.hypot(o.x - px, o.z - pz) < 2.4);
    };
    const slim = fir ? t.r : Math.max(t.r * 0.72, Math.min(t.r, 3));
    let to = fits(t.x, t.z, t.r) ? t : null;
    for (let d = 0; d <= 9 && !to; d++) if (fits(t.x, t.z + side * d, slim)) to = { ...t, z: t.z + side * d, r: slim };
    if (to) { out.push(to); close.push(to); }
  }
  return out;
}

/** The floodlights for the races in the evening (lamps: see TileData.floods), and the feet of their masts, which stop a rider. */
export function lightCut(tx: number, ty: number, g: Ground, x0: number, z0: number, lamps: number[], posts: number[]) {
  const at = middle(tx, ty, g.size);
  if (!at) return;
  for (const x of SIGN) lamps.push(x0 + at[0] + x, g.height(at[0] + x, at[1] - 26) + 0.9, z0 + at[1] + SIGN_Z, 30, 14, 0, -1, 1, 0.94, 0.85);
  for (const [x, z, way] of MASTS) { const u = at[0] + x, v = at[1] + z; lamps.push(x0 + u, g.height(u, v) + HIGH, z0 + v - way, 950, 82, 0, -way, 1, 0.92, 0.78); posts.push(x0 + u, z0 + v, 0.12, HIGH); }
}

const QUAY = [294, -24.8, 298, -26.1, 301, -26.6, 305, -27.6, 309, -28.6, 312, -28.95, 313.5, -28.35, 316.5, -27.9, 321.5, -26.6, 326, -25.6, 328.5, -25.6, 331, -26.1, 335, -26.75, 338, -27.8, 342, -28.75, 347, -29.95], PATH = [347, -32, 343, -31, 337, -29.6, 331, -28.4, 325, -28.6, 319, -29.8, 313, -30.6, 306, -30, 301, -29, 296, -28.4];
/** The strip between the quay below the old shell house and the path beside it. It is too narrow for a lawn: the crews carry their boats across it. */
export function quayside(tx: number, ty: number, size: number): number[] | null {
  const at = middle(tx, ty, size);
  return at && [...QUAY, ...PATH].map((v, i) => at[i % 2] + v);
}
/** No blade of grass grows on that strip, nor out of the walls of the Cut. cover: see TileData.cover. */
export function bareWalls(cover: Uint8Array, mask: Mask, tx: number, ty: number, size: number) {
  const at = middle(tx, ty, size), quay = quayside(tx, ty, size), n = Math.sqrt(cover.length / 2), k = n / size;
  if (at && quay) for (let j = Math.floor((at[1] - 64) * k); j < (at[1] + 50) * k; j++) for (let i = Math.floor((at[0] - 345) * k); i < Math.min(n, (at[0] + 352) * k); i++) {
    const x = (i + 0.5) / k, z = (j + 0.5) / k;
    if (inRing(quay, x, z) || [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([a, b]) => mask.at(x + a, z + b) & WATER)) cover[(j * n + i) * 2] = 255;
  }
}
