import type { VectorTileFeature } from '@mapbox/vector-tile';
import { clamp, hash, mix, smooth } from '../shared/geo';
import type { Region } from '../shared/region';
import { PLOT } from '../shared/types';
import { DRIVE, GRANITE, type Ground, HOUSE, type Mask, PLAIN, ROAD, sides, SLABS, type Surf, turned, WATER, without } from './geom';
import type { Span } from './levels';
import { Near } from './outside';
import { type Occupied, type Props, spot, type Spot, streetTree, trunkOf } from './streets';
import { type Terrain, cutShore, levelAt } from './terrain';
import { Trim } from './trim';
import { clipLine, EXT, lengths, Pieces, type Way } from './ways';
import type { Strew } from './yards';

type V = [number, number, number];
// From the centre out: water to edge, width to the wall (including the two treads), bed to the street.
interface Side { edge: number; width: number; tread: number; bed: number; rise: number; climb: number; steps: boolean; flight: boolean; bridge?: number }
interface Section extends Spot { s: number; y: number; fade: number; sides: Side[]; ford: boolean }
const LEDGE = .9, RISE = 1 / 6;
type Tags = VectorTileFeature['properties'];
interface Sheet { layers: Record<string, { extent: number; length: number; feature(i: number): { type: number; properties: Tags; loadGeometry(): { x: number; y: number }[][] } }> }
interface Line { p: number[]; s: number[]; tags: Tags }
const point = (a: Spot, d: number, y: number): V => [a.x - a.dz * d, y, a.z + a.dx * d];
const side = (a: Section, j: number, extra = 0) => point(a, (j ? 1 : -1) * (a.sides[j].edge + extra), a.y);
const across = (a: Section, b: Section, extra = 0) => plan(side(a, 0, extra), side(a, 1, extra), side(b, 1, extra), side(b, 0, extra));
const plan = (...p: V[]) => p.flatMap(([x, , z]) => [x, z]);
const distance = (a: Spot, b: Spot) => Math.hypot(b.x - a.x, b.z - a.z);

function lines(tile: Sheet, size: number, layer: string, type: number, want: (p: Tags) => boolean) {
  const l = tile.layers[layer], out: Line[] = [];
  for (let i = 0; i < l?.length; i++) {
    const f = l.feature(i);
    if (f.type !== type || !want(f.properties)) continue;
    for (const path of f.loadGeometry()) if (path.length > 1) {
      const p = path.flatMap(a => [a.x * size / l.extent, a.y * size / l.extent]);
      out.push({ p, s: lengths(p), tags: f.properties });
    }
  }
  return out;
}

/** Cut across the stream. The simplified centre line can stray just outside a bend,
 * so tell the banks apart by the winding of the outline. Ignore paths that cross it. */
function banks(lines: Line[], paths: boolean) {
  if (!paths) for (const line of lines) line.p = turned(line.p);
  const index = new Pieces(lines, 32, 48);
  return (a: Spot) => {
    const c = index.at(a.x, a.z), found = [Infinity, Infinity];
    for (let j = 0; j < c.length; j += 2) {
      const { p } = lines[c[j]], i = c[j + 1], x = p[i] - a.x, z = p[i + 1] - a.z, dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1];
      const along = dx * a.dx + dz * a.dz, t = -(x * a.dx + z * a.dz) / along;
      if (!along || t < 0 || t > 1 || (paths && Math.abs(along) < .8 * Math.hypot(dx, dz))) continue;
      const d = (z + dz * t) * a.dx - (x + dx * t) * a.dz, side = paths ? +(d > 0) : +(along < 0);
      const off = side ? d : -d;
      if (off > -3 && Math.abs(off) < Math.abs(found[side])) found[side] = off;
    }
    return found;
  };
}

/** Pool neighbouring readings that run uphill, then round the changes of grade. The two tiles
 * sharing a crossing must not need one another's inland heights to decide its level. */
function grade(y: number[], start: boolean, end: boolean) {
  const last = y.length - 1, high = start ? y[0] : Infinity, low = end ? y[last] : -Infinity;
  const pools: { n: number; sum: number }[] = [];
  for (const h of y) {
    const a = { n: 1, sum: h };
    while (pools.length) {
      const b = pools[pools.length - 1];
      if (b.sum * a.n >= a.sum * b.n) break;
      a.n += b.n; a.sum += b.sum; pools.pop();
    }
    pools.push(a);
  }
  const levels = pools.flatMap(a => Array<number>(a.n).fill(clamp(a.sum / a.n, low, high)));
  return levels.map((_, i) => {
    let sum = 0;
    const r = Math.min(10, i, last - i);
    for (let j = i - r; j <= i + r; j++) sum += levels[j];
    return sum / (2 * r + 1);
  });
}

/** Keep the survey and the tests for a sustained pair at their original spacing.
 * Round the bends and halve the interval only on accepted runs. */
function refine(run: Section[]) {
  const fine: Section[] = [];
  for (let i = 0; i < run.length; i++) {
    const q = run[i], p = run[i - 1], r = run[i + 1];
    if (p) {
      const dx = p.dx + q.dx, dz = p.dz + q.dz, l = Math.hypot(dx, dz) || 1;
      const sides = q.sides.map((b, j) => ({ ...b, edge: (p.sides[j].edge + b.edge) / 2, width: (p.sides[j].width + b.width) / 2 }));
      fine.push({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, dx: dx / l, dz: dz / l, s: (p.s + q.s) / 2, y: (p.y + q.y) / 2, fade: (p.fade + q.fade) / 2, sides, ford: false });
    }
    fine.push(p && r ? { ...q, x: (p.x + 6 * q.x + r.x) / 8, z: (p.z + 6 * q.z + r.z) / 8 } : q);
  }
  return fine;
}

function reaches(tile: Sheet, t: Terrain, paths: Line[]) {
  const { g } = t, { size } = g, runs: Section[][] = [];
  const river = (p: Tags) => (p.class === 'river' || p.class === 'stream') && p.brunnel !== 'tunnel';
  const flows = lines(tile, size, 'waterway', 2, river);
  if (!flows.length) return runs;
  const water = lines(tile, size, 'water', 3, river);
  if (!water.length) return runs;
  paths.push(...lines(tile, size, 'transportation', 2, p => p.class === 'path' && p.brunnel !== 'bridge' && (p.subclass === 'footway' || p.subclass === 'steps' || p.brunnel === 'ford')));
  const lower = paths.filter(l => l.tags.subclass === 'footway' && l.tags.layer === -1);
  if (lower.length < 2) return runs;
  const shore = banks(water, false), walk = banks(lower, true);
  const border = (a: Spot) => Math.min(a.x, a.z, size - a.x, size - a.z) < .001;
  for (const flow of flows) for (const p of clipLine(flow.p, 0, 0, size, size)) {
    const line = { p, s: lengths(p) }, length = line.s.at(-1)!, n = Math.ceil(length / 3);
    let run: Section[] = [], together = 0, longest = 0, lastClose = 0;
    function finish() {
      if (run.length < 2) return;
      let a = run[0], b = run.at(-1)!;
      if (longest < 36 || b.s - a.s < 36) return;
      // The order of a waterway normally gives the current. Only overturn it on a clear climb,
      // not for a bump in the survey at the end of a clipped line.
      if (b.y > a.y && ((border(a) && border(b)) || (!border(a) && !border(b) && b.y - a.y > 2))) {
        run.reverse();
        for (const q of run) { q.dx *= -1; q.dz *= -1; q.sides.reverse(); q.s = length - q.s; }
        [a, b] = [b, a];
      }
      const levels = grade(run.map(q => {
        q.fade = smooth(0, 24, Math.min(border(a) ? Infinity : q.s - a.s, border(b) ? Infinity : b.s - q.s));
        return mix(levelAt(t, q.x, q.z), q.y, q.fade);
      }), border(a), border(b));
      run.forEach((q, i) => { q.y = levels[i]; });
      runs.push(refine(refine(run)));
    }
    for (let i = 0; i <= n && n; i++) {
      const s = i * length / n, q = spot(line, s), a = spot(line, s - 12), b = spot(line, s + 12), d = distance(a, b);
      if (d < 12) { finish(); run = []; longest = together = 0; continue; }
      q.dx = (b.x - a.x) / d; q.dz = (b.z - a.z) / d;
      const edges = shore(q), feet = walk(q), width = edges[0] + edges[1];
      // Allow for simplification on a bend, but require a sustained close pair before using any of it.
      const far = Math.max(feet[0] - edges[0], feet[1] - edges[1]);
      if (width < 1 || width > 16 || far > 15 || (far > 12 && (!run.length || s - lastClose > 100)) || feet.some((v, j) => v < edges[j] - 1.5)) {
        finish(); run = []; longest = together = 0; continue;
      }
      if (far <= 12) lastClose = s;
      together = far <= 12 ? together + length / n : 0;
      longest = Math.max(longest, together);
      const sides = edges.map((edge, j) => ({ edge: width / 2, width: Math.max(2 + LEDGE, feet[j] - edge + 1.35), climb: 0, steps: false, flight: false, bed: 0, rise: 0, tread: 0 }));
      const [x, , z] = point(q, (edges[1] - edges[0]) / 2, 0);
      if (border(q)) {
        // Measure on the cut itself. The tangent of the clipped line differs on the other tile.
        if (Math.min(q.x, size - q.x) < .001) { q.dx = Math.sign(q.dx); q.dz = 0; }
        else { q.dz = Math.sign(q.dz); q.dx = 0; }
        const rim = shore(q), span = rim[0] + rim[1];
        if (Number.isFinite(span)) {
          // Clipping simplifies the two footways independently. Join on the map grid
          // with a common pavement section instead of following two different offsets.
          const unit = size / EXT, snap = (v: number) => Math.round(v / unit) * unit;
          const transverse = q.z * q.dx - q.x * q.dz, lo = snap(transverse - rim[0]), hi = snap(transverse + rim[1]);
          const [u, , v] = point(q, (lo + hi) / 2 - transverse, 0);
          q.x = u; q.z = v;
          for (const b of sides) { b.edge = (hi - lo) / 2; b.width = 4 + LEDGE; }
        }
      } else { q.x = x; q.z = z; }
      const ground = border(q) ? g.height(Math.round(q.x / g.cell) * g.cell, Math.round(q.z / g.cell) * g.cell) : g.height(q.x, q.z);
      run.push({ ...q, s, y: ground - 4.75, fade: 1, sides, ford: false });
    }
    finish();
  }
  return runs;
}

/** A level river passing through a bump in the elevation survey would leave either a
 * parapet or a pit. Ease just the bank back towards the grade, before laying the streets. */
function settle(g: Ground, closest: (x: number, z: number, reach: number) => Section | undefined) {
  const reach = 18 + 2 * g.cell;
  for (let i = 0; i < g.h.length; i++) {
    const x = i % (g.n + 1) * g.cell, z = Math.floor(i / (g.n + 1)) * g.cell;
    const rim = Math.min(x, z, g.size - x, g.size - z);
    if (rim < .001) continue;
    const q = closest(x, z, reach);
    if (!q) continue;
    const d = Math.hypot(x - q.x, z - q.z), weight = (1 - smooth(18, reach, d)) * q.fade;
    g.h[i] = mix(g.h[i], clamp(g.h[i], q.y + 4.35, q.y + 5.15), weight);
  }
  g.resetSlopes();
}

/** Carry a limit in both directions, easing it by so much per metre. */
function spread(run: Section[], values: number[], slope: number) {
  for (let i = 1; i < run.length; i++) values[i] = Math.max(values[i], values[i - 1] - slope * (run[i].s - run[i - 1].s));
  for (let i = run.length - 2; i >= 0; i--) values[i] = Math.max(values[i], values[i + 1] - slope * (run[i + 1].s - run[i].s));
}

/** Keep the wall still as the water swings from side to side. Spend spare width on
 * the treads first. Each bank may give up at most its share of the last four metres. */
function profile(run: Section[], room: (a: Section, j: number, width: number) => number) {
  for (const j of [0, 1]) {
    const fixed = run.map(a => a.ford || a.sides[j].flight || a.sides[j].bridge !== undefined ? 10 : 0);
    // Let a short abutment borrow from the river before losing both treads.
    // Carry the setback through the crossing and ease into it on either side.
    const inset = run.map(a => {
      const b = a.sides[j];
      return b.bridge === undefined ? 0 : Math.max(0, 2 + LEDGE - Math.floor(b.bridge * 4) / 4);
    });
    for (let i = 0; i < run.length;) {
      if (run[i].sides[j].bridge === undefined) { i++; continue; }
      const start = i;
      let most = 0;
      while (i < run.length && run[i].sides[j].bridge !== undefined) most = Math.max(most, inset[i++]);
      inset.fill(most, start, i);
    }
    spread(run, inset, .15);
    fixed[0] = fixed[run.length - 1] = 10;
    spread(run, fixed, 1);
    run.forEach((a, i) => {
      const b = a.sides[j], need = b.flight ? 3.8 : 2;
      const end = Math.min(a.s - run[0].s, run.at(-1)!.s - a.s);
      const want = clamp(mix(4 + LEDGE, b.width, smooth(0, 10, end)), need + LEDGE + Math.max(0, 2 - b.edge), 8 + LEDGE);
      const space = room(a, j, want + 2.5), wall = Math.min(space, want);
      const wave = j ? 1.65 * Math.sin(a.s * .105 + 2) + .55 * Math.sin(a.s * .21)
        : 1.8 * Math.sin(a.s * .091) + .55 * Math.sin(a.s * .176 + 1);
      const swing = (1 - smooth(0, 8, fixed[i])) * (wave - .35) - inset[i] * smooth(0, 5, end);
      const shift = Math.max(2 - b.edge, Math.min(wall - need, swing, Math.max(0, wall - need - LEDGE)));
      b.edge += shift;
      b.width = clamp(wall - shift, need, 8 + LEDGE);
      b.tread = b.width >= need + .8 ? Math.min(LEDGE, b.width - need) : 0;
      if (b.flight || b.bridge !== undefined || a.fade < 1) return;
      const outside = space - shift - b.width, bed = Math.min(2.1, outside + Math.max(0, b.width - b.tread - 4));
      if (bed >= 1.2) { b.bed = bed; b.width -= Math.max(0, bed - outside); }
    });
    // Start climbing before the bed ends, not all in the last slab.
    const rise = run.map(a => a.sides[j].bed ? 0 : 1);
    spread(run, rise, .1);
    run.forEach((a, i) => {
      const b = a.sides[j], end = Math.min(a.s - run[0].s, run.at(-1)!.s - a.s);
      b.rise = b.bed ? smooth(0, 1, rise[i]) * smooth(0, 6, end) : 1;
    });
  }
}

/** Both sides of the clear pavement, in pairs. Keep the foot of a flight out
 * of the path as well as the stairs themselves. A gap ends the walk. */
function walks(run: Section[], out: Float32Array[]) {
  for (const j of [0, 1]) {
    const path: number[] = [];
    const end = () => { if (path.length >= 12) out.push(new Float32Array(path)); path.length = 0; };
    // The water is always on a walker's right going forward along the line.
    for (const a of j ? run.toReversed() : run) {
      const b = a.sides[j], width = b.width - (b.flight ? 1.6 : 0);
      if (a.fade < .9) { end(); continue; }
      const [x, , z] = side(a, j, b.tread), [u, , v] = side(a, j, width);
      path.push(x, a.y + .5, z, u, v, a.ford || b.flight || b.bridge !== undefined ? 0 : b.tread);
    }
    end();
  }
}

/** Clip only the squares directly under the walks and water. The street grid stays intact for bridges. */
function dig(g: Ground, poly: number[]) {
  const x = poly.filter((_, i) => !(i % 2)), z = poly.filter((_, i) => i % 2), c = g.cell, hole = turned(poly), planes = sides(hole);
  for (let j = Math.max(0, Math.floor(Math.min(...z) / c)); j < Math.min(g.n, Math.ceil(Math.max(...z) / c)); j++)
    for (let i = Math.max(0, Math.floor(Math.min(...x) / c)); i < Math.min(g.n, Math.ceil(Math.max(...x) / c)); i++) {
      const cell = j * g.n + i, u = i * c, v = j * c, parts = g.dry.get(cell) ?? [[u, v, u + c, v, u + c, v + c, u, v + c]];
      g.dry.set(cell, parts.flatMap(p => without(p, hole, planes)));
      g.cutBank(cell, planes);
    }
}

export function channel(tile: Sheet, t: Terrain, mask: Mask) {
  const { g, level } = t;
  if (!level) return;
  const paths: Line[] = [], runs = reaches(tile, t, paths);
  if (!runs.length) return;
  const all = runs.flat(), index = new Pieces(all.map(a => ({ p: [a.x, a.z, a.x, a.z] })), 18 + 2 * g.cell, 24);
  function closest(x: number, z: number, reach = 22) {
    const c = index.at(x, z);
    let best: Section | undefined;
    for (let i = 0; i < c.length; i += 2) {
      const a = all[c[i]], d = Math.hypot(x - a.x, z - a.z);
      if (d < reach) { reach = d; best = a; }
    }
    return best;
  }
  const covers = (x: number, z: number) => {
    const q = closest(x, z);
    if (!q) return false;
    const dx = x - q.x, dz = z - q.z, d = dz * q.dx - dx * q.dz;
    const b = q.sides[+(d > 0)];
    return q.fade > 0 && Math.abs(dx * q.dx + dz * q.dz) < 3.5 && Math.abs(d) <= b.edge + b.width;
  };
  settle(g, closest);
  // Leave the ordinary sheet only where the stream doesn't supply its own surface.
  const strips: number[][] = [];
  for (const run of runs) for (let i = 1; i < run.length; i++) {
    const a = run[i - 1], b = run[i];
    mask.fill([across(a, b, 1)], WATER, true);
    strips.push(across(a, b));
  }
  cutShore(t, mask);
  for (const strip of strips) mask.fill([strip], WATER);
  for (let i = 0; i < level.length; i++) if (Number.isFinite(level[i])) {
    const x = (i % (g.n + 1)) * g.cell, z = Math.floor(i / (g.n + 1)) * g.cell, q = closest(x, z);
    if (q) level[i] = q.y;
  }
  const replaced = new Set<string>();
  const key = (p: number[], k = 1) => p.slice(0, 4).map(v => Math.round(v * k * 100)).join(',');
  for (const l of paths) if (l.tags.brunnel === 'ford') {
    const m = spot(l, l.s.at(-1)! / 2), q = closest(m.x, m.z, 6);
    if (q && Math.abs(m.dx * q.dx + m.dz * q.dz) < .6) { q.ford = true; replaced.add(key(l.p)); }
  }
  const access: { run: Section[]; at: number; j: number; steps: boolean }[] = [];
  for (const l of paths) {
    const steps = l.tags.subclass === 'steps';
    if (l.tags.brunnel || l.tags.layer === 1 || (!steps && l.tags.layer === -1)) continue;
    const len = l.s.at(-1)!;
    if (len < 2 || len > 65) continue;
    for (const s of [0, len]) {
      const p = spot(l, s), q = closest(p.x, p.z);
      if (!q || Math.abs(p.dx * q.dz - p.dz * q.dx) < .45) continue;
      const d = (p.z - q.z) * q.dx - (p.x - q.x) * q.dz, j = +(d > 0), bank = q.sides[j];
      if (Math.abs(d) < bank.edge - 1 || Math.abs(d) > bank.edge + bank.width || q.fade < .9) continue;
      const run = runs.find(r => r.includes(q))!;
      access.push({ run, at: run.indexOf(q), j, steps });
      if (steps) replaced.add(key(l.p));
      break;
    }
  }
  const floors: number[] = [], under: number[] = [], promenades: Float32Array[] = [];
  function shape(occupied: Occupied, spans: Span[], tx: number, ty: number, unit: number) {
    for (const b of spans) {
      if (!b.y || b.bank || b.rank > 5 || b.layer !== 1) continue;
      const p = b.p.map((v, i) => (v - (i % 2 ? ty : tx) * EXT) * unit), s = lengths(p), len = s.at(-1)!;
      const mid = spot({ p, s }, len / 2), q = closest(mid.x, mid.z);
      if (!len || len > 85 || !q || !covers(mid.x, mid.z) || Math.abs(q.dx * mid.dx + q.dz * mid.dz) > .7) continue;
      const start = g.height(p[0], p[1]), end = g.height(p.at(-2)!, p.at(-1)!);
      b.y = s.map(v => mix(start, end, v / len));
      b.passage = true; b.footbridge = false; b.clear = len < 45;
      // The round end of a road on the map overhangs the trail. Put the abutment at
      // the actual end of the deck and continue the walk beneath it.
      for (const a of all) {
        if (Math.abs((a.x - mid.x) * mid.dz - (a.z - mid.z) * mid.dx) > b.half + 2 || distance(a, mid) > len) continue;
        for (const i of [0, p.length - 2]) {
          const d = (p[i + 1] - a.z) * a.dx - (p[i] - a.x) * a.dz, bank = a.sides[+(d > 0)];
          bank.bridge = Math.max(bank.bridge ?? 0, Math.abs(d) - bank.edge - .15);
        }
      }
    }
    const room = (a: Section, j: number, width: number) => {
      const b = a.sides[j];
      for (let d = .25; d < width + .25; d += .25) {
        const [x, , z] = side(a, j, d);
        if (mask.at(x, z) & HOUSE || (b.bridge !== undefined ? d > b.bridge : occupied(x, z, .25, 1))) return d - .25;
      }
      return width;
    };
    // Turn the flight along the wall. Leave a level landing and room to walk past its foot.
    for (const { run, at, j, steps } of access) for (const sign of [1, -1]) {
      const n = steps ? 12 : 32, flight = Array.from({ length: n + 5 }, (_, k) => run[at + k * sign]);
      if (flight.some(a => !a || a === run[0] || a === run.at(-1) || a.fade < .9 || a.sides[j].flight || a.sides[j].bridge !== undefined || room(a, j, 3.8) < 3.8)) continue;
      flight.forEach((a, k) => {
        const b = a.sides[j];
        b.climb = Math.min(1, k / n); b.steps = steps; b.flight = true;
      });
      break;
    }
    for (const strip of strips) mask.fill([strip], WATER, true);
    const rim = (a: Section, j: number) => side(a, j, a.sides[j].width + a.sides[j].bed);
    for (const run of runs) {
      profile(run, room);
      for (let i = 1; i < run.length; i++) {
        const a = run[i - 1], b = run[i], hole = plan(rim(a, 0), rim(a, 1), rim(b, 1), rim(b, 0));
        mask.fill([across(a, b)], WATER);
        dig(g, hole); mask.fill([hole], ROAD);
      }
      // The coarse shore leaves a sliver of land where the ordinary water takes over. Cut a little beyond the end.
      for (const [a, out] of [[run[0], -1], [run.at(-1)!, 1]] as const) if (!a.fade) {
        const past = { ...a, x: a.x + a.dx * out * g.cell * .25, z: a.z + a.dz * out * g.cell * .25 };
        dig(g, plan(side(a, 0), side(a, 1), side(past, 1), side(past, 0)));
      }
    }
  }
  const wall = (a: Section, j: number) => {
    const w = a.sides[j], [x, , z] = side(a, j, w.width + w.bed);
    const street = g.height(clamp(x, 0, g.size), clamp(z, 0, g.size));
    return { street, top: mix(Math.min(street, a.y + 3.25), street, w.rise) };
  };
  function plant(strew: Strew, rocks: number[], props: Props, posts: Near, region: Region, x0: number, z0: number,
    occupied: Occupied, over: (x: number, z: number, pad: number) => number, near: boolean, listed: boolean) {
    const trees = new Near();
    for (let i = 0; i < props.trees.length; i += 6) trees.add(props.trees[i] - x0, props.trees[i + 2] - z0, 0);
    for (const run of runs) for (const j of [0, 1]) {
      let next = 0;
      const kind = streetTree(region, hash(j, 7) < region.palm * .6, false, hash(j, 8));
      for (let i = 2; i < run.length; i += 2) {
        const a = run[i - 2], b = run[i], A = a.sides[j], B = b.sides[j];
        if (A.flight || B.flight || A.bridge !== undefined || B.bridge !== undefined || Math.min(a.fade, b.fade) < .5 || (!near && i % 4)) continue;
        const r = (n: number) => hash(Math.round(a.x * 10), Math.round(a.z * 10), n + j * 71);
        const here = (t: number, u: number, v: number) => {
          const p = side(a, j, u), q = side(b, j, v);
          return [mix(p[0], q[0], t), mix(p[2], q[2], t)] as const;
        };
        const { top: ha, street: ya } = wall(a, j), { top: hb, street: yb } = wall(b, j);
        const put = (x: number, z: number, y: number, size: number, kind: number, seed: number) => {
          if (!(mask.at(x, z) & HOUSE) && over(x, z, .8) === Infinity) strew(x, z, seed * 33, size, kind, seed, g.height(x, z) - y);
        };
        // Let the foliage spill over the lip, not the flat root of the shrub.
        const t = .3 + .4 * r(0), f = .19 + .35 * r(1), h = mix(ha, hb, t);
        const [u, v] = here(t, A.width + f * A.bed, B.width + f * B.bed);
        put(u, v, mix(h, mix(ya, yb, t), f) - .14, 1.04 + .74 * r(2), PLOT.bush, r(3));
        if (near && r(4) < .8 && h > mix(a.y, b.y, t) + 3) {
          const [x, z] = here(.94, A.width + .22, B.width + .22);
          put(x, z, mix(ha, hb, .94) - .34 - .29 * r(5), .85 + r(6) * .48, PLOT.fern, r(8));
        }
        if (near && !a.ford && !b.ford && r(46) < .12) {
          const [x, z] = here(.5, -.19, -.19), y = mix(a.y, b.y, .5);
          if (r(47) < .3 && !(mask.at(x, z) & HOUSE) && over(x, z, .8) === Infinity) rocks.push(x + x0, y - .12, z + z0, r(48) * 6, .5 + .32 * r(49), Math.floor(r(50) * 3), r(51));
          for (let k = 0; k < 3; k++) {
            const [u, v] = here(.3 + .4 * r(52 + k), -.08, -.08);
            put(u, v, y - .05, .32 + .36 * r(55 + k), PLOT.fern, r(58 + k));
          }
        }
        if (listed || !region.trees || a.s < next) continue;
        const [x, z] = here(.5, A.width + A.bed + .72, B.width + B.bed + .72);
        if (Math.min(x, z, g.size - x, g.size - z) < .5 || mask.at(x, z) & (HOUSE | DRIVE | WATER) ||
          occupied(x, z, .6, 1) || posts.hit(x, z, .85) || trees.hit(x, z, 4) || over(x, z, 2) < Infinity) continue;
        const size = kind ? .7 + r(62) * .4 : 1.13 + .52 * r(62), trunk = trunkOf(kind, size);
        props.trees.push(x + x0, g.height(x, z), z + z0, size, kind, r(63) * 6.28);
        props.posts.push(x + x0, z + z0, trunk, 9); posts.add(x, z, trunk);
        trees.add(x, z, 0); next = a.s + (near ? 5.4 : 12) + r(64) * 2;
      }
    }
  }
  function draw(wet: Surf, deck: Surf, trim: Trim, rims: number[], over: (x: number, z: number, pad: number) => number, near: boolean) {
    const stone = new Trim(deck, []), up: V = [0, 1, 0];
    if (near) for (const run of runs) walks(run, promenades);
    const floor = (a: V, b: V, c: V, d: V, water = false, rgb = 0xaaaeb0, kind = SLABS) => {
      if (!water) stone.face(a, b, c, d, up, rgb, kind);
      floors.push(+water, ...a, ...b, ...c, +water, ...a, ...c, ...d);
    };
    for (const run of runs) for (let i = 1; i < run.length; i++) {
      const a = run[i - 1], b = run[i];
      const vertex = (q: Section, j: number) => wet.vert(...side(q, j), 0, 1, 0, q.dx, q.dz, q === a && a.ford ? 0xfc9983 : 0x559983, 5 + j);
      wet.quad(vertex(a, 0), vertex(a, 1), vertex(b, 1), vertex(b, 0));
      floor(side(a, 0), side(a, 1), side(b, 1), side(b, 0), true);
      for (const j of [0, 1]) {
        const sign = j ? 1 : -1, normal: V = [a.dz * sign, 0, -a.dx * sign], A = a.sides[j], B = b.sides[j];
        const edge = (q: Section, w: Side, d: number, h: number) => point(q, sign * (w.edge + d), h);
        const { street: ya, top: ha } = wall(a, j), { street: yb, top: hb } = wall(b, j);
        const at = (d: number, y: number) => edge(a, A, A.width + d, y), to = (d: number, y: number) => edge(b, B, B.width + d, y);
        const left = a.y + .5, right = b.y + .5;
        stone.face(at(0, a.y - .6), to(0, b.y - .6), to(0, hb), at(0, ha), normal, 0xe0d6c3, GRANITE, a.s);
        if (A.bed || B.bed) stone.face(at(0, ha), to(0, hb), to(B.bed, yb), at(A.bed, ya), up, 0x4c5934);
        if (A.width || B.width) {
          // Never taper the two heights into one vertex. End the whole flight
          // square against the next piece of pavement, including its exposed end.
          const n = A.tread && B.tread ? 2 : 0;
          const inner = edge(a, A, n ? A.tread : 0, left), next = edge(b, B, n ? B.tread : 0, right);
          floor(inner, next, to(0, right), at(0, left));
          if (!n && (A.tread || B.tread)) {
            const q = A.tread ? a : b, w = q.sides[j], out = A.tread ? -1 : 1;
            for (let k = 0; k < 2; k++) {
              const u = w.tread * k / 2, v = u + w.tread / 2, top = q.y + .5, low = top - (2 - k) * RISE;
              stone.face(edge(q, w, u, low), edge(q, w, v, low), edge(q, w, v, top), edge(q, w, u, top), [q.dx * out, 0, q.dz * out], 0x888881);
            }
          }
          if (near && i % 20 === j * 6) {
            const band = (u: V, v: V, t: number): V => [mix(u[0], v[0], t), mix(u[1], v[1], t) + .008, mix(u[2], v[2], t)];
            stone.face(band(inner, next, .2), band(inner, next, .72), band(at(0, left), to(0, right), .72), band(at(0, left), to(0, right), .2), up, 0x777d83, SLABS);
          }
          for (let k = 0; k <= n; k++) {
            const u = A.tread * k / 2, v = B.tread * k / 2, h = (n - k) * RISE;
            const l = edge(a, A, u, left - h), r = edge(b, B, v, right - h);
            stone.face(edge(a, A, u, k ? l[1] - RISE : a.y - .4), edge(b, B, v, k ? r[1] - RISE : b.y - .4), r, l, normal, 0x888881, PLAIN, a.s);
            if (k < n) floor(l, r, edge(b, B, v + B.tread / 2, r[1]), edge(a, A, u + A.tread / 2, l[1]), false, k ? 0xbdbcb5 : 0xa8a8a1);
          }
        }
        const p = at(0, ya), q = to(0, yb), bridge = over((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, 1) < Infinity;
        if (bridge || A.bed || B.bed) under.push(...plan(p, q));
        const climb = A.climb + B.climb > 0 && Math.abs(A.climb - B.climb) < .5;
        if (climb) {
          const h = mix(left, ya + .12, A.climb), k = mix(right, yb + .12, B.climb);
          const n = A.steps || B.steps ? Math.max(1, Math.round(Math.abs(h - k) / .17)) : 1;
          const step = (u: number, d: number, y: number): V => [mix(at(d, y)[0], to(d, y)[0], u), y, mix(at(d, y)[2], to(d, y)[2], u)];
          for (let m = 0; m < n; m++) {
            const u = m / n, v = (m + 1) / n, lo = mix(h, k, u), hi = mix(h, k, v), top = n > 1 ? hi : lo;
            floor(step(u, 0, top), step(v, 0, hi), step(v, -1.6, hi), step(u, -1.6, top));
            stone.face(step(u, -1.6, a.y), step(v, -1.6, b.y), step(v, -1.6, hi), step(u, -1.6, top), normal, 0x999388);
            if (n > 1) stone.face(step(u, 0, lo), step(u, -1.6, lo), step(u, -1.6, hi), step(u, 0, hi), [-a.dx * Math.sign(k - h), 0, -a.dz * Math.sign(k - h)], 0x868075);
          }
          if (near) trim.railing(at(-1.6, h), to(-1.6, k), 0x333739);
          rims.push(...plan(at(-1.6, h), to(-1.6, k)));
        } else if (A.climb === 1 || B.climb === 1) {
          const end = A.climb ? at : to, top = A.climb ? ya : yb, low = A.climb ? left : right, out = A.climb ? 1 : -1;
          stone.face(end(0, low), end(-1.6, low), end(-1.6, top), end(0, top), [a.dx * out, 0, a.dz * out], 0xe0d6c3, GRANITE);
          rims.push(...plan(end(0, top), end(-1.6, top)));
        }
        if (!bridge && !(A.climb === 1 && B.climb === 1)) {
          const l = at(A.bed, ya), r = to(B.bed, yb);
          if (near) trim.railing(l, r, 0x2c3134);
          rims.push(...plan(l, r));
        }
      }
      if (a.ford) {
        const w = a.sides[0].edge + a.sides[1].edge, n = Math.max(1, Math.round(w / .88)), r = .38 * w / n;
        for (let k = 0; k < n; k++) {
          const d = (k + .5) * w / n - a.sides[0].edge;
          const corner = (u: number, v: number): V => {
            const [x, y, z] = point(a, d + v, a.y + .14);
            return [x + u * a.dx, y, z + u * a.dz];
          };
          const corners = [corner(-r, -r), corner(-r, r), corner(r, r), corner(r, -r)];
          floor(corners[0], corners[1], corners[2], corners[3], false, 0x999388, PLAIN);
          corners.forEach((p, j) => {
            const q = corners[(j + 1) % 4];
            stone.face(p, q, [q[0], a.y - .3, q[2]], [p[0], a.y - .3, p[2]], [(p[2] - q[2]) / (2 * r), 0, (q[0] - p[0]) / (2 * r)], 0x736f62);
          });
        }
      }
    }
  }
  function keep(w: Way) {
    if (w.rank) return true;
    if (replaced.has(key(w.p, g.size / EXT))) return false;
    if (w.layer !== -1) return true;
    const p = w.p.map(v => v * g.size / EXT), s = lengths(p), m = spot({ p, s }, s.at(-1)! / 2);
    return !closest(m.x, m.z, 16);
  }
  return { covers, shape, draw, plant, floors, under, keep, promenades };
}
