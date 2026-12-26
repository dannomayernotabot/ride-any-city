import type { VectorTileFeature } from '@mapbox/vector-tile';
import { clamp, mix, smooth } from '../shared/geo';
import { type Ground, HOUSE, type Mask, PLAIN, ROAD, SLABS, STONE, type Surf, turned, WATER, without } from './geom';
import type { Span } from './levels';
import { type Occupied, spot, type Spot } from './streets';
import { type Terrain, cutShore, levelAt } from './terrain';
import { Trim } from './trim';
import { clipLine, EXT, lengths, Pieces, type Way } from './ways';

// The outline is the water, not the excavation. The two lower paths tell how far back to put the walls.
type V = [number, number, number];
interface Side { edge: number; width: number; climb: number; steps: boolean; bridge?: number }
interface Section extends Spot { s: number; y: number; fade: number; sides: Side[]; ford: boolean }
type Tags = VectorTileFeature['properties'];
interface Sheet { layers: Record<string, { extent: number; length: number; feature(i: number): { type: number; properties: Tags; loadGeometry(): { x: number; y: number }[][] } }> }
interface Line { p: number[]; s: number[]; tags: Tags }
const point = (a: Spot, d: number, y: number): V => [a.x - a.dz * d, y, a.z + a.dx * d];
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
      runs.push(run);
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
      const sides = edges.map((edge, j) => ({ edge: width / 2, width: Math.max(2.2, feet[j] - edge + 1.35), climb: 0, steps: false }));
      const [x, , z] = point(q, (edges[1] - edges[0]) / 2, 0);
      if (border(q)) {
        if (Math.min(q.x, size - q.x) < .001) { q.z = z; q.dx = Math.sign(q.dx); q.dz = 0; }
        else { q.x = x; q.dz = Math.sign(q.dz); q.dx = 0; }
      } else { q.x = x; q.z = z; }
      const ground = border(q) ? g.height(Math.round(q.x / g.cell) * g.cell, Math.round(q.z / g.cell) * g.cell) : g.height(q.x, q.z);
      run.push({ ...q, s, y: ground - 4.75, fade: 1, sides, ford: false });
    }
    finish();
  }
  return runs;
}

/** Clip only the squares directly under the walks and water. The street grid stays intact for bridges. */
function dig(g: Ground, poly: number[]) {
  const x = poly.filter((_, i) => !(i % 2)), z = poly.filter((_, i) => i % 2), c = g.cell, hole = turned(poly);
  for (let j = Math.max(0, Math.floor(Math.min(...z) / c)); j < Math.min(g.n, Math.ceil(Math.max(...z) / c)); j++)
    for (let i = Math.max(0, Math.floor(Math.min(...x) / c)); i < Math.min(g.n, Math.ceil(Math.max(...x) / c)); i++) {
      const cell = j * g.n + i, u = i * c, v = j * c, parts = g.dry.get(cell) ?? [[u, v, u + c, v, u + c, v + c, u, v + c]];
      g.dry.set(cell, parts.flatMap(p => without(p, hole)));
      (g.cuts ??= new Set()).add(cell);
    }
}

export function channel(tile: Sheet, t: Terrain, mask: Mask) {
  const { g, level } = t;
  if (!level) return;
  const paths: Line[] = [], runs = reaches(tile, t, paths);
  if (!runs.length) return;
  const all = runs.flat(), index = new Pieces(all.map(a => ({ p: [a.x, a.z, a.x, a.z] })), 22, 24);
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
    return q.fade > 0 && Math.abs(dx * q.dx + dz * q.dz) < 3.5 && Math.abs(d) <= q.sides[+(d > 0)].edge + 1.8;
  };
  // Leave the ordinary sheet only where the stream doesn't supply its own surface.
  const strips: number[][] = [];
  const side = (a: Section, j: number, extra = 0) => point(a, (j ? 1 : -1) * (a.sides[j].edge + extra), a.y);
  for (const run of runs) for (let i = 1; i < run.length; i++) {
    const a = run[i - 1], b = run[i], quad = plan(side(a, 0, 1), side(a, 1, 1), side(b, 1, 1), side(b, 0, 1));
    mask.fill([quad], WATER, true);
    strips.push(plan(side(a, 0), side(a, 1), side(b, 1), side(b, 0)));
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
  const floors: number[] = [], under: number[] = [];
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
      for (let d = .4; d <= width; d += .35) {
        const [x, , z] = side(a, j, d);
        if (mask.at(x, z) & HOUSE || (b.bridge !== undefined ? d > b.bridge : occupied(x, z, .25, 1))) return d - .4;
      }
      return width;
    };
    // Turn the flight along the wall. Leave a level landing and room to walk past its foot.
    for (const { run, at, j, steps } of access) for (const sign of [1, -1]) {
      const n = steps ? 3 : 8, flight = Array.from({ length: n + 2 }, (_, k) => run[at + k * sign]);
      if (flight.some(a => !a || a.fade < .9 || a.sides[j].climb || a.sides[j].bridge !== undefined || room(a, j, 3.8) < 3.8)) continue;
      flight.forEach((a, k) => {
        const b = a.sides[j];
        b.climb = Math.min(1, k / n); b.steps = steps; b.width = Math.max(3.8, b.width);
      });
      break;
    }
    for (const run of runs) {
      for (const a of run) a.sides.forEach((b, j) => {
        const width = room(a, j, b.width * a.fade);
        b.width = width < .85 ? 0 : width;
      });
      for (let i = 1; i < run.length; i++) {
        const a = run[i - 1], b = run[i], hole = plan(side(a, 0, a.sides[0].width), side(a, 1, a.sides[1].width), side(b, 1, b.sides[1].width), side(b, 0, b.sides[0].width));
        dig(g, hole); mask.fill([hole], ROAD);
      }
      // The coarse shore leaves a sliver of land where the ordinary water takes over. Cut a little beyond the end.
      for (const [a, out] of [[run[0], -1], [run.at(-1)!, 1]] as const) if (!a.fade) {
        const past = { ...a, x: a.x + a.dx * out * g.cell * .25, z: a.z + a.dz * out * g.cell * .25 };
        dig(g, plan(side(a, 0), side(a, 1), side(past, 1), side(past, 0)));
      }
    }
  }
  function draw(wet: Surf, deck: Surf, trim: Trim, rims: number[], over: (x: number, z: number, pad: number) => number, near: boolean) {
    const stone = new Trim(deck, []), up: V = [0, 1, 0];
    const floor = (a: V, b: V, c: V, d: V, water = false, rock = false) => {
      if (!water) stone.face(a, b, c, d, up, rock ? 0x999388 : 0xb9afa1, rock ? PLAIN : SLABS);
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
        const wall = (q: Section, w: Side) => {
          const [x, , z] = side(q, j, w.width);
          return g.height(clamp(x, 0, g.size), clamp(z, 0, g.size));
        };
        const ya = wall(a, A), yb = wall(b, B), at = (d: number, y: number) => edge(a, A, A.width + d, y), to = (d: number, y: number) => edge(b, B, B.width + d, y);
        const left = a.y + .5, right = b.y + .5;
        stone.face(at(0, a.y - .6), to(0, b.y - .6), to(0, yb), at(0, ya), normal, 0x938c80, STONE, a.s);
        if (A.width || B.width) {
          floor(edge(a, A, 0, left), edge(b, B, 0, right), to(0, right), at(0, left));
          stone.face(edge(a, A, 0, a.y - .4), edge(b, B, 0, b.y - .4), edge(b, B, 0, right), edge(a, A, 0, left), normal, 0x827d71, STONE, a.s);
        }
        const p = at(0, ya), q = to(0, yb), bridge = over((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, 1) < Infinity;
        if (bridge) under.push(...plan(p, q));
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
          stone.face(end(0, low), end(-1.6, low), end(-1.6, top), end(0, top), [a.dx * out, 0, a.dz * out], 0x938c80, STONE);
          rims.push(...plan(end(0, top), end(-1.6, top)));
        }
        if (!bridge && !(A.climb === 1 && B.climb === 1)) {
          stone.face(at(-.12, ya + .14), to(-.12, yb + .14), to(.65, yb + .14), at(.65, ya + .14), up, 0xaaa79f);
          stone.face(at(-.12, ya - .2), to(-.12, yb - .2), to(-.12, yb + .14), at(-.12, ya + .14), normal, 0xaaa79f);
          if (near) trim.railing(at(.18, ya + .14), to(.18, yb + .14), 0x2c3134);
          rims.push(...plan(p, q));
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
          floor(corners[0], corners[1], corners[2], corners[3], false, true);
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
  return { covers, shape, draw, floors, under, keep };
}
