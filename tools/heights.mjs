// Use the very same footprints and parts that the game reads, at the same zoom.
import { originAt, tileSize } from '../src/shared/geo.ts';
import { roofKey } from '../src/worker/heights.ts';
import { areaOf, inRing } from '../src/worker/rings.ts';
import { Pack } from './seattle/pack.mjs';
import { mx, my, med } from './seattle/shape.mjs';
import { allowance, scan } from './scan.mjs';

const inside = (rings, x, z) => inRing(rings[0], x, z) && !rings.slice(1).some(r => inRing(r, x, z));

// Give the uphill and downhill sides equal weight, even across a car park.
// For each direction take the nearest patch of classified ground.
function street({ ground, width, height }, x, z, reach) {
  const near = Array.from({ length: 8 }, () => []);
  for (let j = Math.max(0, Math.floor(z - reach)); j < Math.min(z + reach, height); j += 2)
    for (let i = Math.max(0, Math.floor(x - reach)); i < Math.min(x + reach, width); i += 2) {
      const h = ground[j * width + i], a = i + .5 - x, b = j + .5 - z;
      if (h) near[Math.floor(4 * Math.atan2(a, b) / Math.PI) & 7].push({ d: a * a + b * b, h });
    }
  const levels = near.filter(r => r.length >= 3).map(r => med(r.sort((a, b) => a.d - b.d).slice(0, 8).map(p => p.h))).sort((a, b) => a - b);
  if (levels.length < 4 || levels.at(-2) - levels[1] > 60) return;
  return med(levels);
}

// A gable must have two slopes meeting over the long axis of the same
// rectangle the game draws. Fit each half independently so a shed roof,
// tree or roof with two flat steps cannot stand in for the other side.
function gable(points, plan, o, base) {
  const halves = [-1, 1].map(side => {
    const half = points.filter(([d]) => d * side > 0);
    if (half.length < 14) return;
    const x = half.reduce((s, [d]) => s + Math.abs(d), 0) / half.length;
    const spread = half.reduce((s, [d]) => s + (Math.abs(d) - x) ** 2, 0);
    if (spread < half.length * (plan.w * .16) ** 2) return;
    const slope = half.reduce((s, [d, h]) => s + (x - Math.abs(d)) * h, 0) / spread;
    const peaks = half.map(([d, h]) => h + slope * Math.abs(d)), peak = med(peaks);
    if (slope < 2.5 || slope > 13 || peaks.filter(h => Math.abs(h - peak) < 4).length < half.length * .85) return;
    return { peak, rise: slope * plan.w };
  });
  const [a, b] = halves;
  if (!a || !b || Math.abs(a.peak - b.peak) > 5 || Math.abs(a.rise - b.rise) > 6) return;
  const h = Math.round((a.peak + b.peak) / 2), rise = Math.round((a.rise + b.rise) / 2), wall = h - rise;
  if (rise < 12 || rise > 55 || wall < 27 || wall > 125 || (o.floors && (wall < 25 * o.floors || wall > 48 * o.floors))) return;
  return { h, rise, base };
}

/** Heights and roof slopes in decimetres. No answer beats a bad one. */
export function measure(grid, o, above, dx, dz, simple = false, plan) {
  const { x0, x1, z0, z1, rings, floors, lo } = o, { width, height, ground, roof } = grid;
  const w = x1 - x0, d = z1 - z0;
  if (Math.max(w, d) > 300 || Math.min(w, d) < 4 || x0 + dx < 0 || z0 + dz < 0 || x1 + dx >= width || z1 + dz >= height) return;
  const base = street(grid, (x0 + x1) / 2 + dx, (z0 + z1) / 2 + dz, Math.min(150, Math.ceil(Math.hypot(w, d) / 2) + 26));
  if (!base) return;
  const seen = [], points = [];
  let cells = 0, bare = 0;
  for (let j = Math.ceil(z0 + dz); j < z1 + dz; j++) for (let i = Math.ceil(x0 + dx); i < x1 + dx; i++) {
    const x = i + .5 - dx, z = j + .5 - dz;
    // Stay a metre off walls. A tower must not lift its podium or fill a courtyard.
    if (!inside(rings, x, z) || !inside(rings, x - 1, z) || !inside(rings, x + 1, z) ||
        !inside(rings, x, z - 1) || !inside(rings, x, z + 1) || above.some(b => inside(b.rings, x, z))) continue;
    const k = j * width + i;
    cells++;
    if (ground[k]) bare++;
    if (roof[k] >= base + 20) {
      seen.push(roof[k] - base);
      if (plan) points.push([(z - plan.z) * plan.ux - (x - plan.x) * plan.uz, roof[k] - base]);
    }
  }
  // New construction, a tree over a yard or a dark roof with few returns.
  if (bare > cells * .18 || seen.length < Math.max(10, cells * .45)) return;
  seen.sort((a, b) => a - b);
  const at = q => seen[Math.floor(seen.length * q)], h = at(.5);
  // A stepped roof needs one clear deck. Reject a tower on a broad base
  // even with a majority. A few high returns (cranes, masts) don't matter.
  if (at(.2) < h - 70 || at(.8) > h + 70 || h < lo * 10 + 20 || h > 8300) return;
  if ((at(.75) - at(.25) > 30 || at(.88) - at(.12) > 70) &&
      seen.filter(v => Math.abs(v - h) <= 10).length <= seen.length / 2) return;
  if (floors && (h < 24 * floors || h > 52 * floors + 30)) return;
  if (Math.abs(areaOf(rings[0])) < 200 && !floors && h > 135) return;
  const gap = Math.abs(h - o.hi * 10);
  if (simple && cells >= 30 && seen.length >= cells * .7 && (!o.hi || (gap > 30 && (floors || gap <= 200)))) {
    if (plan) {
      const fit = gable(points, plan, o, base);
      if (fit) return fit;
    }
    // Require one well sampled deck. Crowns, pitched roofs and trees can
    // all give a plausible median over very different surfaces.
    if ((!o.shape || o.shape === 'flat') && at(.9) - at(.1) <= 35 && at(.75) - at(.25) <= 12 && h >= 32 && h <= 600)
      return { h, base, rise: 0 };
  }
  if (!o.hi) return { h, base: 0, rise: -1 };
}

// Only revisit automatic estimates, never a height supplied by a mapper.
function estimates(layer) {
  const ids = new Set();
  for (let i = 0; i < layer?.length; i++) {
    const p = layer.feature(i).properties;
    if (p.has_parts || !p.id) continue;
    if (!p.height) { ids.add(p.id); continue; }
    let sources;
    try { sources = JSON.parse(p.sources); } catch { continue; }
    if (Array.isArray(sources) && sources.some(s =>
      s?.property === '/properties/height' && ['usgs', 'microsoft'].includes(s.provider))) ids.add(p.id);
  }
  return ids;
}

export async function heights(source, files, vite, newer) {
  const { Overture } = await vite.ssrLoadModule('/src/worker/overture.ts'), { fromOverture } = await vite.ssrLoadModule('/src/worker/facts.ts');
  const { tight } = await vite.ssrLoadModule('/src/worker/buildings.ts');
  const map = new Overture('buildings'), tiles = new Map(), budget = allowance();
  for (const area of source.areas ?? [source.area]) {
    const grid = await scan({ ...source, area }, budget);
    await district(grid, area, map, fromOverture, newer, tiles, tight);
  }
  let total = 0;
  for (const [name, list] of tiles) {
    const pack = new Pack();
    for (const [id, value] of list) {
      pack.list('roof.key').push(id);
      for (const k of ['h', 'base', 'rise']) pack.list('roof.' + k).push(value[k]);
    }
    files.set(name, pack.done());
    total += list.size;
  }
  if (!total) throw Error('No roofs could be measured. Check the survey and area.');
  console.log(`${total} roofs measured`);
}

async function district(grid, [s, w, n, e], map, fromOverture, newer, tiles, tight) {
  const size = tileSize(originAt((s + n) / 2, 0));
  for (let x = Math.floor(mx(w)); x < mx(e); x++) for (let y = Math.floor(my(n)); y < my(s); y++) {
    const tile = await map.get(14, x, y);
    if (!tile) continue;
    const raw = fromOverture(tile, size), list = new Map(), keys = new Set();
    const allowed = estimates(tile.layers.building);
    const raised = raw.filter(o => o.lo > 0);
    const dx = (x - mx(w)) * size + 150, dz = (y - my(n)) * size + 150;
    // A date on the outline applies to every part, even a wing away from its centre.
    const pins = newer.map(p => [(p.x - x) * size, (p.z - y) * size]).filter(([a, b]) => a >= 0 && a < size && b >= 0 && b < size);
    const recent = new Set(raw.filter(o => pins.some(([a, b]) => inside(o.rings, a, b))).map(o => o.group ?? o));
    for (const o of raw) {
      const cx = x + (o.x0 + o.x1) / (2 * size), cy = y + (o.z0 + o.z1) / (2 * size);
      if (o.hidden || o.span || ['cover', 'stand', 'bridge'].includes(o.use) ||
          cx < mx(w) || cx > mx(e) || cy < my(n) || cy > my(s) || recent.has(o.group ?? o)) continue;
      // A detached upper part can even belong to a different building.
      const simple = allowed.has(o.group) && !o.lo && !o.faith && o.use !== 'parking' &&
        !raised.some(b => b.x1 > o.x0 && b.x0 < o.x1 && b.z1 > o.z0 && b.z0 < o.z1);
      if (!simple && o.hi) continue;
      const id = roofKey(o, size);
      if (keys.has(id)) { list.delete(id); continue; }
      keys.add(id);
      const above = !simple && o.group ? raw.filter(b => b.group === o.group && b !== o && !b.hidden && (b.lo > o.lo || b.floors > o.floors)) : [];
      const plan = simple && (o.use === 'house' || !o.use) && (!o.shape || o.shape === 'gabled') && o.rings.length === 1 &&
        tight(o.rings[0], Math.abs(areaOf(o.rings[0])));
      const h = measure(grid, o, above, dx, dz, simple, plan && plan.fill > .84 && plan.w < 9 && plan.l > plan.w * 1.05 ? plan : null);
      if (h) list.set(id, h);
    }
    if (!list.size) continue;
    // Two disjoint districts can still share a map square.
    const name = `s-heights-${x}-${y}.bin`, saved = tiles.get(name);
    if (saved) for (const [id, h] of list) saved.set(id, h);
    else tiles.set(name, list);
  }
}
