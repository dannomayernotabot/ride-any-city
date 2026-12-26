import type { Section, Turn } from './sections';
import type { House } from './buildings';
import type { Measured } from './local';
import type { Photo } from './aerial';
import { LANTERN } from '../../cities/steamboat-springs/lincoln';
import { hash, clamp, smooth } from '../shared/geo';
import { standing } from '../shared/street';
import type { Region } from '../shared/region';
import { RISE, THING, TREE, type Corner, type Named } from '../shared/types';
import { ARCS, ASPHALT, BLOCK, COURSES, DIRT, DRIVE, GRASS, Ground, HOUSE, LAWN, Mask, PAINT, PLAIN, ROAD, SETTS, SLABS, Surf, TRACK, WATER, WOOD, YARD, PANELS, PEBBLES, STREET } from './geom';
import { type Approach, belongs, layPavements, Near, type Plan, planStreets, without } from './kerbs';
import type { Lay } from './highways';
import { lanesAt, type Highway } from './lanes';
import type { Near as Posts } from './outside';
import { layers, madeOf, markLanes, mouths, type Piece, verges as shoulders, whole } from './roadwork';
import { lengths, Pieces, RAIL, type Way } from './ways';

export interface Cross { s: number; half: number; rank: number; other: number; bars?: number }
/** A street in metres from the corner of its tile. */
export interface Line { section?: Section; bike?: [number, number]; tunnel?: boolean; service?: Way['service']; pavedAisle?: boolean; measured?: Measured; gravel?: number; p: number[]; s: number[]; len: number; rank: number; half: number; walk: number; /** How much of the pavement, from the kerb on, is lawn. */ verge: number; oneway: number; dirt: boolean; tram: boolean; steps: boolean; cross: Cross[]; piers?: { s: number; off: number }[]; pass?: [number, number]; /** How far from the middle the houses stand, and whether they line most of it on both sides. */ clear: number; lined: boolean; /** Paved with setts or bricks; with slabs of concrete; with a gutter of concrete. */ stone: boolean; slabs: boolean; pan: boolean; /** Of asphalt: ways for bicycles, and paths in parks. */ tar?: boolean; /** Bicycles go both ways on it. */ trail?: boolean; pathLight?: Way['pathLight']; /** Set on the main street of a town. */ main?: Main; /** Leads onto a freeway or off it. */ ramp?: boolean; /** The lanes of a freeway. half is then the widest place. */ lay?: Lay }
/** What is known about a main street beyond the map, in metres from the corner of the tile: the corners with traffic lights, the bus stops, trees that the city itself plants, and the block paved with bricks, with a point on that side of the street. */
export interface Main { narrow?: [number, number][]; lights: [number, number][]; stops: [number, number][]; trunks: [number, number][]; bricks?: { from: [number, number]; to: [number, number]; by: [number, number] } }
export interface Spot { x: number; z: number; dx: number; dz: number }

export function lineOf(w: Way, k: number): Line {
  const p = w.p.map((v) => v * k), s = lengths(p);
  // Keep the same fields on surveyed and ordinary streets in the hot searches.
  return { p, s, len: s[s.length - 1], section: undefined, bike: undefined, pass: undefined, rank: w.rank, tunnel: w.tunnel, service: w.service, pavedAisle: w.pavedAisle, half: w.half, walk: 0, verge: 0, oneway: w.oneway, dirt: w.dirt, tram: w.tram, steps: w.steps, cross: [], clear: Infinity, lined: false, stone: false, slabs: false, pan: false, tar: w.trail, trail: w.trail && !w.oneway, pathLight: w.pathLight, ramp: w.ramp, lay: w.lay };
}

/** The point at s metres along, off metres to the right of it. */
export function spot(l: Pick<Line, 'p' | 's'>, s: number, off = 0): Spot {
  let i = 1;
  while (i < l.s.length - 1 && l.s[i] < s) i++;
  const a = i * 2 - 2, d = l.s[i] - l.s[i - 1] || 1, dx = (l.p[a + 2] - l.p[a]) / d, dz = (l.p[a + 3] - l.p[a + 1]) / d, t = s - l.s[i - 1];
  return { x: l.p[a] + dx * t - dz * off, z: l.p[a + 1] + dz * t + dx * off, dx, dz };
}
/** Half its width at s metres along: a freeway is not everywhere as wide. */
export function halfAt(l: Line, s: number): number {
  if (!l.lay) return l.half;
  let i = 1;
  while (i < l.s.length - 1 && l.s[i] < s) i++;
  const h = l.lay.half;
  return h[i - 1] + (h[i] - h[i - 1]) * clamp((s - l.s[i - 1]) / (l.s[i] - l.s[i - 1] || 1), 0, 1);
}
export const yawOf = (dx: number, dz: number) => Math.atan2(dx, -dz);

/** How far along a street a point is, and how far beside it, to the right above 0. */
function beside(l: Line, x: number, z: number): [number, number] {
  let best = Infinity, at: [number, number] = [0, 0];
  for (let i = 1; i < l.s.length; i++) {
    const o = i * 2 - 2, d = l.s[i] - l.s[i - 1] || 1, dx = (l.p[o + 2] - l.p[o]) / d, dz = (l.p[o + 3] - l.p[o + 1]) / d, u = x - l.p[o], v = z - l.p[o + 1], t = clamp(u * dx + v * dz, 0, d), far = Math.hypot(u - dx * t, v - dz * t);
    if (far < best) { best = far; at = [l.s[i - 1] + t, v * dx - u * dz]; }
  }
  return at;
}
/** Whether the map has traffic lights where another street meets the main street. */
const lit = (m: Main, q: { x: number; z: number }) => m.lights.some(([x, z]) => Math.hypot(x - q.x, z - q.z) < 15);

/**
 * The map draws a highway through a town and far out of it as one line, on which houses are rare. It is cut behind the last corner of the town at either end,
 * so that fitWidth judges the main street by what stands along it, and the open road by itself.
 */
export function mainStreet(l: Line, lines: Line[], mask: Mask, main: Main): Line[] {
  const D = 14, W = 9, n = Math.floor(l.len / D), all = mask.n / mask.k, near = Array.from({ length: n }, (_, i) => {
    const q = spot(l, (i + 0.5) * D);
    if (q.x < 0 || q.z < 0 || q.x > all || q.z > all) return -1;
    for (let d = l.half; d < 24; d += 0.8) if ((mask.at(q.x - q.dz * d, q.z + q.dx * d) | mask.at(q.x + q.dz * d, q.z - q.dx * d)) & HOUSE) return 1;
    return 0;
  });
  const town = near.map((v, i) => { const a = near.slice(Math.max(0, i - W), i + W + 1).filter((v) => v >= 0); return v > 0 && a.filter(Boolean).length > a.length * 0.2; });
  if (!town.includes(true)) return [l];
  // Where other streets meet it: how far along, and how wide they are.
  const corners = lines.flatMap((o) => (o.rank < 2 || o.rank > 5 ? [] : o.s.flatMap((_, i) => {
    for (let k = 1; k < l.s.length; k++) {
      const x = o.p[i * 2] - l.p[k * 2 - 2], z = o.p[i * 2 + 1] - l.p[k * 2 - 1], d = l.s[k] - l.s[k - 1] || 1, dx = (l.p[k * 2] - l.p[k * 2 - 2]) / d, dz = (l.p[k * 2 + 1] - l.p[k * 2 - 1]) / d, t = x * dx + z * dz;
      if (t >= 0 && t <= d && Math.abs(x * dz - z * dx) < 1.5) return [[l.s[k - 1] + t, o.half + 12]];
    }
    return [];
  })));
  let from = town.indexOf(true) * D, to = (town.lastIndexOf(true) + 1) * D;
  const before = corners.filter(([s]) => s <= from && s > from - 110).sort((a, b) => b[0] - a[0])[0], behind = corners.filter(([s]) => s >= to && s < to + 110).sort((a, b) => a[0] - b[0])[0];
  if (before) from = before[0] - before[1];
  if (behind) to = behind[0] + behind[1];
  // A short end is not worth a joint.
  if (from < 200) from = 0;
  if (to > l.len - 200) to = l.len;
  const at = [0, from, to, l.len].filter((v, i, a) => !i || v > a[i - 1]);
  return at.length < 3 ? [{ ...l, main }] : at.slice(1).map((b, i) => {
    const a = at[i];
    return { ...partOf(l, a, b), main: a >= from && b <= to ? main : undefined };
  });
}

function partOf(l: Line, a: number, b: number): Line {
  const q = spot(l, a), r = spot(l, b), p = [q.x, q.z, ...l.p.filter((_, k) => l.s[k >> 1] > a + .5 && l.s[k >> 1] < b - .5), r.x, r.z], s = lengths(p);
  return { ...l, p, s, len: s[s.length - 1], cross: [] };
}

/** The highway through town uses the street painter. Don't cut the main
 * street at a change of paint: parking, bus stops and lamps run along it. */
export function trunkLanes(l: Line, roads: Highway[], left: boolean): Line[] {
  if (l.ramp || l.section) return [l];
  const line = { p: l.p, rank: l.rank, ramp: false, oneway: l.oneway, bridge: false }, parts: Line[] = [], turns: Turn[] = [];
  let from = 0;
  for (let s = 0; s < l.len - .05;) {
    const f = lanesAt(roads, line, s + .05);
    s = Math.max(s + .1, f.till);
    const { n, back, kinds } = f;
    if (!f.known || (l.oneway ? back : !back)) continue;
    const shared = kinds[back] === 'c', dir = back * 2 === n - 1 && kinds[back] === 'l' ? 1 : back * 2 === n + 1 && kinds[back - 1] === 'l' ? -1 : 0;
    const turn = n >= 3 && (shared || dir) ? { from: f.from, till: f.till, n, back: back - +(dir < 0), dir } : undefined;
    if (l.main && !l.oneway) { if (turn) turns.push(turn); continue; }
    if (!turn && n !== 2 && (n !== 3 || l.oneway)) continue;
    if (f.from > from + .05) parts.push(partOf(l, from, f.from));
    const part = partOf(l, f.from, f.till);
    part.section = { lanes: n, left: 0, right: 0, stone: false, divided: !!l.oneway };
    if (turn) part.section.turns = [{ ...turn, from: 0, till: part.len }];
    if (n === 3) part.section.third = (back === 1) !== left ? f.wide : -f.wide;
    part.half = Math.min(l.half, f.wide * n / 2 + 1.5);
    parts.push(part);
    from = f.till;
  }
  if (turns.length) l.section = { lanes: turns[0].n, left: 0, right: 0, stone: false, turns };
  if (!parts.length) return [l];
  if (from < l.len - .05) parts.push(partOf(l, from, l.len));
  return parts;
}

/** A projecting corner can fall between width samples. Take parking space
 * out of that stretch only. A wall on the centre line is a map error. */
export function clearCorners(lines: Line[], houses: House[]) {
  const roads = lines.filter(l => l.rank >= 2 && l.rank <= 5 && !l.main && !l.measured && !l.section && !l.ramp && !l.tunnel && !l.dirt && !l.lay);
  if (!roads.length || !houses.length) return false;
  const parts = new Pieces(roads, 8, 32), cuts = new Map<Line, [number, number][]>();
  for (const b of houses) if (b.min < 2.4) for (let i = 0, r = b.rings[0]; i < r.length; i += 2) {
    const x = r[i], z = r[i + 1], c = parts.at(x, z);
    for (let j = 0; j < c.length; j += 2) {
      const l = roads[c[j]], k = c[j + 1], p = l.p, dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], u = x - p[k], v = z - p[k + 1];
      const t = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1), 0, 1), d = (u - t * dx) ** 2 + (v - t * dz) ** 2;
      if (d >= l.half ** 2 || d < Math.max(l.half - 1.8, l.oneway ? 1.7 : l.rank === 2 ? 2.35 : 3.1) ** 2) continue;
      const list = cuts.get(l) ?? [];
      list.push([l.s[k / 2] + t * (l.s[k / 2 + 1] - l.s[k / 2]), Math.sqrt(d) - .3]);
      cuts.set(l, list);
    }
  }
  for (const [l, list] of cuts) {
    list.sort((a, b) => a[0] - b[0]);
    const pieces: Line[] = [];
    let from = 0;
    for (let i = 0; i < list.length; i++) {
      const [s, d] = list[i], a = s - from < 32 ? from : s - 16;
      let half = d;
      while (i + 1 < list.length && list[i + 1][0] - list[i][0] < 48) half = Math.min(half, list[++i][1]);
      const end = list[i][0], b = end > l.len - 32 ? l.len : end + 16;
      if (a > from) pieces.push(partOf(l, from, a));
      pieces.push({ ...partOf(l, a, b), half, walk: l.walk ? l.walk + l.half - half : 0 });
      from = b;
    }
    if (from < l.len) pieces.push(partOf(l, from, l.len));
    lines[lines.indexOf(l)] = pieces[0];
    lines.push(...pieces.slice(1));
  }
  return cuts.size > 0;
}

/** Streets are as wide as their class usually is, unless the houses beside them say otherwise. */
export function fitWidth(l: Line, mask: Mask) {
  if (l.rank === RAIL || (l.rank < 1 && l.half < 2)) return;
  const found: number[] = [];
  // Nobody knows what stands beyond the edge of the tile.
  let looks = 0, blind = 0;
  for (let s = 6; s < l.len; s += 14) for (const side of [-1, 1]) {
    const q = spot(l, s), x = q.x - q.dz * 8 * side, z = q.z + q.dx * 8 * side, all = mask.n / mask.k;
    looks++;
    if (x < 0 || z < 0 || x > all || z > all) blind++;
    for (let d = 1.2; d < 24; d += 0.8) if (mask.at(q.x - q.dz * d * side, q.z + q.dx * d * side) & HOUSE) { found.push(d); break; }
  }
  if (!found.length || found.length < looks * 0.2) return;
  found.sort((a, b) => a - b);
  const clear = (l.clear = found[Math.floor(found.length * 0.22)]);
  l.lined = found.length > (looks - blind) * 0.55;
  // A street for walking goes from wall to wall.
  if (!l.rank) { if (l.lined && clear < 5.5) l.half = clear + 0.8; return; }
  if (l.rank < 6) l.half = Math.min(l.half, Math.max(1.5, l.section && !l.main ? clear - 1.8 : clear * 0.7));
  if (l.rank < 2 || l.rank > 5) return;
  const most = l.rank > 2 ? 4.2 : 2.4;
  l.walk = clear < 12 ? clamp(clear - l.half + 0.8, 0, 5) : most;
  if (l.walk < 0.7) l.walk = 0;
}

/**
 * In the suburbs of America many quiet streets have no sidewalk, only grass beside the road. Where there is one, the map mostly shows it as a path beside the street,
 * and between it and the kerb lies a strip of lawn with trees on it. The pavement of such a street is made as wide as that path is far away, and the strip becomes its verge.
 */
export function onlyGrass(lines: Line[], mask: Mask) {
  const C = 15, cells = new Map<number, number[]>(), id = (x: number, z: number) => Math.floor(x / C) * 4096 + Math.floor(z / C);
  for (const l of lines) if (l.rank === 0 && !l.steps) for (let s = 1; s < l.len; s += 3) { const q = spot(l, s), c = cells.get(id(q.x, q.z)); if (c) c.push(q.x, q.z, q.dx, q.dz); else cells.set(id(q.x, q.z), [q.x, q.z, q.dx, q.dz]); }
  const seen = new Map<Line, number[]>();
  for (const l of lines) if (l.rank > 1 && l.rank < 6 && (l.walk || (l.rank === 2 && !Number.isFinite(l.clear))) && l.len > 15) {
    let n = 0, on = 0, town = 0, close = 0;
    const away: number[] = [];
    for (let s = 3; s < l.len; s += 5) {
      const q = spot(l, s), side = [Infinity, Infinity];
      n++;
      // Wide avenues have their fronts farther from the kerb.
      for (let d = l.half + 3; d < l.half + 16; d += 3) if ((mask.at(q.x - q.dz * d, q.z + q.dx * d) | mask.at(q.x + q.dz * d, q.z - q.dx * d)) & BLOCK) { town++; break; }
      // Only the through streets use house proximity to decide whether to omit a walk.
      if (l.rank > 2) for (let d = l.half + 1; d < l.half + 8.5; d += 1.5) if ((mask.at(q.x - q.dz * d, q.z + q.dx * d) | mask.at(q.x + q.dz * d, q.z - q.dx * d)) & HOUSE) { close++; break; }
      const cell = id(q.x, q.z);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const c = cells.get(cell + i * 4096 + j);
        if (!c) continue;
        for (let k = 0; k < c.length; k += 4) {
          const ox = c[k] - q.x, oz = c[k + 1] - q.z, a = ox * q.dx + oz * q.dz, o = oz * q.dx - ox * q.dz, e = +(o > 0);
          if (Math.abs(a) < 3 && Math.abs(o) > 2.5 && Math.abs(o) < 14 && Math.abs(c[k + 2] * q.dx + c[k + 3] * q.dz) > 0.9) side[e] = Math.min(side[e], Math.abs(o));
        }
      }
      if (Math.min(...side) < 12) on++;
      if (side[0] < Infinity) away.push(side[0]);
      if (side[1] < Infinity) away.push(side[1]);
    }
    // At a tile edge the next houses can be out of sight. Two mapped walks
    // still carry the raised pavement through to the next block.
    if (!l.walk && away.length < 1.5 * n) continue;
    seen.set(l, [n, on, town, close]);
    if (town >= n * 0.3) continue;
    const far = away.sort((a, b) => a - b)[away.length >> 1] - l.half;
    if (away.length > n * 0.5 && far > 2.1 && far < 9) { l.walk = far + 0.8; l.verge = l.walk - SLAB; }
  }
  // The roads between the quarters have none either where the map shows none and the homes stand far back. The map cuts them into pieces, and all pieces of one road are judged together.
  const all = [...seen.keys()], roads = [...all.filter((l) => l.rank === 2).map((l) => [l]), ...chains(all.filter((l) => l.rank === 3 || l.rank === 4))];
  for (const road of roads) {
    const [n, on, town, close] = road.reduce<number[]>((a, l) => a.map((v, i) => v + seen.get(l)![i]), [0, 0, 0, 0]);
    if (town >= n * 0.3 || on >= n * 0.25 || (road[0].rank > 2 && close >= n * 0.3)) continue;
    for (const l of road) { l.walk = l.verge = 0; if (l.rank === 3 && !l.section) l.half = Math.min(l.half, 3.7); }
  }
}
/** Pieces of the same kind of road that go on where another one ends. */
function chains(lines: Line[]): Line[][] {
  const ends = new Map<string, [number, number, number][]>(), to = lines.map((_, i) => i), top = (i: number): number => (to[i] === i ? i : (to[i] = top(to[i])));
  lines.forEach((l, i) => {
    for (const out of [-1, 1]) {
      const q = spot(l, out > 0 ? l.len : 0), key = `${l.rank}/${Math.round(q.x)}/${Math.round(q.z)}`, at = ends.get(key) ?? [];
      for (const [k, dx, dz] of at) if ((dx * q.dx + dz * q.dz) * out < -0.7) to[top(k)] = top(i);
      at.push([i, q.dx * out, q.dz * out]);
      ends.set(key, at);
    }
  });
  const all = new Map<number, Line[]>();
  lines.forEach((l, i) => { const t = top(i), have = all.get(t); if (have) have.push(l); else all.set(t, [l]); });
  return [...all.values()];
}
/** Width of a sidewalk that lies behind a strip of lawn. */
const SLAB = 1.6;

const lanesOn = (w: number) => Math.max(1, Math.floor(Math.abs(w) / 3));

/** Leave the kerb strip for parked cars or the surveyed bike lane. Paint
 * and traffic both measure from the same edge of the remaining pavement. */
function middleLane(l: Line, t: Turn, left: boolean) {
  if (l.section?.third && l.pass) return { mid: 0, w: l.pass[1], before: 1 };
  const edge = (side: number) => l.half - (l.bike ? Math.abs(side < 0 ? l.section!.left : l.section!.right) / 10 : l.main ? 2.1 : 0);
  const a = edge(-1), w = (a + edge(1)) / t.n, before = left ? t.n - 1 - t.back : t.back;
  return { w, mid: (before + .5) * w - a, before };
}
const turnAt = (l: Line, s: number) => l.section?.turns?.find(t => s >= t.from && s < t.till);
const openRoad = (l: Line) => !l.main && !l.oneway && !l.bike && !l.stone && !l.walk && l.rank >= 4 && (l.section?.lanes === 2 || (l.section?.lanes === 0 && !Number.isFinite(l.clear)));

/** Which streets of a town are not of asphalt. Old quarters are known by their narrow streets: see setts in region.ts. */
export function settle(lines: Line[], region: Region, seed: number, bricked: (x: number, z: number, rank: number) => boolean) {
  // America pours some of its streets of concrete, and gutters along many of the others.
  if (region.yellow && !region.dry) for (const l of lines) { const m = spot(l, l.len / 2), h = hash(seed, Math.floor(m.x / 260), Math.floor(m.z / 260)); l.slabs = l.rank < 6 && !l.dirt && h < region.slabs; l.pan = h * 7 % 1 < 0.45; }
  if (region.bricked) for (const l of lines) if (l.rank < 6 && !l.dirt && !l.steps) { const m = spot(l, l.len / 2); if (bricked(m.x, m.z, l.rank)) { l.stone = true; l.slabs = false; } }
  for (const l of lines) if (l.section) {
    const { stone, left, right, third } = l.section;
    if (third) {
      const w = Math.min(Math.abs(third), (l.half - .25) / 1.5);
      l.pass = [-w, w];
      continue;
    }
    if (stone) { l.stone = true; l.slabs = false; }
    if ((left || right) && l.half * 2 >= (Math.abs(left) + Math.abs(right)) / 10 + (l.oneway ? 2.6 : 4.8)) {
      l.bike = [left ? .85 - l.half : 0, right ? l.half - .85 : 0];
      const a = -l.half + Math.abs(left) / 10, b = l.half - Math.abs(right) / 10;
      const n = Math.max(1, Math.round((b - a) / 3.3)), mid = a + (Math.floor(n / 2) + .5) * (b - a) / n;
      l.pass = l.oneway ? [mid, mid] : [a / (2 * lanesOn(a)), b / (2 * lanesOn(b))];
    }
    if (l.section.turns) {
      const { mid, w } = middleLane(l, l.section.turns[0], region.left);
      l.pass = [mid - w, mid + w];
    } else if (openRoad(l)) {
      l.half = Math.min(l.half, 5.1);
      const off = Math.min(1.8, l.half / 2);
      l.pass = [-off, off];
    }
  }
  if (!region.setts) return;
  const [narrow, wide, share] = region.setts;
  // Neighbouring streets are mostly alike.
  for (const l of lines) if (l.rank < 6 && !l.dirt && !l.steps && !l.section?.stone && l.lined) { const m = spot(l, l.len / 2); l.stone = l.clear < narrow || (l.rank < 3 && l.clear < wide && hash(seed, Math.floor(m.x / 350), Math.floor(m.z / 350)) < share); }
}

/** Pavement that goes on from its usual edge up to the wall of a house: on which side of the street, from where to where along it, and how far from the middle of the street it ends. */
export interface Court { side: number; from: number; to: number; far: number }
/**
 * In a town the pavement reaches the walls, however far back a house stands and whatever is on the other side of the street. Not where a lawn or another street lies between,
 * and more than a few metres only over ground that is paved anyway. paved: how surely it is, from 0 to 255.
 */
export function courtsOf(l: Line, mask: Mask, taken: Taken, paved: (x: number, z: number) => number): Court[] {
  // On a main street nobody steps out of a shop into a hole: there it looks closely, and what little is left before a wall is paved whatever the photo shows.
  const out: Court[] = [], D = l.main ? 0.5 : 2, edge = l.half + l.walk, most = l.rank > 2 ? 12 : 8, n = Math.floor(l.len / D);
  if (!l.walk || l.rank < 2 || l.rank > 5 || n < 2) return out;
  for (const side of [-1, 1]) {
    // How far the wall is away, 0 where there is none.
    const d = Array.from({ length: n + 1 }, (_, i) => {
      const s = i * D, q = spot(l, s), x = (e: number) => q.x - q.dz * e * side, z = (e: number) => q.z + q.dx * e * side;
      let e = edge - 0.8, m = 0;
      for (; e < edge + most; e += 0.7) { m = mask.at(x(e), z(e)); if (m & (HOUSE | WATER | LAWN | WOOD)) break; }
      if (!(m & BLOCK)) return 0;
      const gap = e - edge;
      if (gap < 0.2) return edge + 0.2;
      const hard = (paved(x(edge + gap * 0.25), z(edge + gap * 0.25)) + paved(x(edge + gap * 0.5), z(edge + gap * 0.5)) + paved(x(edge + gap * 0.8), z(edge + gap * 0.8))) / 3;
      return hard < (l.main && gap < 3.4 ? 0 : gap < 4.5 ? 60 : 140) || (gap > 1.5 && (taken(l, s, side * (edge + gap * 0.4), 0.2) || taken(l, s, side * (edge + gap * 0.9), 0.2))) ? 0 : e;
    });
    // Across the gaps between two houses, and at a corner on to the pavement of the other street.
    for (let i = 1; i < n; i++) if (!d[i] && d[i - 1]) { let k = i; while (k <= n && !d[k] && k - i < 6 / D) k++; if (d[k]) while (i < k) d[i++] = Math.min(d[k], d[i - 2]); }
    for (const dir of [1, -1]) for (let i = dir > 0 ? 0 : n; i >= 0 && i <= n; i += dir) if (d[i] > edge + 0.5 && d[i + dir] === 0) {
      let k = i + dir;
      while (k >= 0 && k <= n && !d[k] && Math.abs(k - i) < 16 / D && !taken(l, k * D, side * (edge + 0.8), 0, 2, true)) k += dir;
      if (k >= 0 && k <= n && !d[k] && Math.abs(k - i) < 16 / D) for (let j = i + dir; j !== k + dir; j += dir) d[j] = d[i];
      i = k;
    }
    for (let i = 0; i < n; ) {
      if (!d[i] || !d[i + 1]) { i++; continue; }
      let k = i + 1, lo = Math.min(d[i], d[k]), hi = Math.max(d[i], d[k]);
      while (k < n && d[k + 1] && Math.max(hi, d[k + 1]) - Math.min(lo, d[k + 1]) < 0.9) { k++; lo = Math.min(lo, d[k]); hi = Math.max(hi, d[k]); }
      // The wall ends somewhere before the next point, and a door can be right there.
      const more = (j: number, by: number) => (l.main && !d[j + by] && !taken(l, (j + by) * D, side * hi, 0.3, 2) ? D : 0);
      if (hi > edge + 0.25) out.push({ side, from: Math.max(0, i * D - more(i, -1)), to: k === n ? l.len : k * D + more(k, 1), far: hi + 0.5 });
      i = k;
    }
  }
  return out;
}

/** At a steep T junction keep the through road level across its lanes.
 * Run the climb back along the side street, tapering into the hillside. */
export function levelJunctions(lines: Line[], g: Ground) {
  const { cell, size, n, h } = g;
  for (const l of lines) if (l.rank === 5 && !l.main && !l.oneway && !l.ramp) for (const { s, other } of l.cross) {
    const arm = lines[other], reach = Math.min(120, arm.len);
    if (arm.rank >= l.rank || reach < 40 || Math.min(s, l.len - s) < 40) continue;
    const { x, z, dx, dz } = spot(l, s), end = Math.hypot(x - arm.p[0], z - arm.p[1]) < 2 ? 0 : arm.len;
    const a = spot(arm, end), sign = end ? -1 : 1;
    if (Math.hypot(a.x - x, a.z - z) > 2 || Math.abs(dx * a.dx + dz * a.dz) > .5 || Math.min(x, z, size - x, size - z) < 40) continue;
    const y = (d: number) => g.height(x - dz * d, z + dx * d);
    if (Math.abs(y(l.half) - y(-l.half)) < .14 * l.half) continue;
    const far = spot(arm, end + sign * reach), top = y(0), rise = g.height(far.x, far.z) - top;
    const grade = (g.height(x + dx * 36, z + dz * 36) - g.height(x - dx * 36, z - dz * 36)) / 72;
    const flat = l.half + cell * .65;
    for (let j = Math.max(1, Math.ceil((z - reach) / cell)); j < n && j * cell < z + reach; j++)
      for (let i = Math.max(1, Math.ceil((x - reach) / cell)); i < n && i * cell < x + reach; i++) {
        const u = i * cell - x, v = j * cell - z, along = u * dx + v * dz, across = Math.abs(u * dz - v * dx);
        const t = sign * (u * a.dx + v * a.dz), side = Math.abs(u * a.dz - v * a.dx);
        const road = (1 - smooth(24, 55, Math.abs(along))) * (1 - smooth(flat, flat + 18, across));
        const ramp = t > 0 ? (1 - smooth(cell, cell * 2, side)) * (1 - smooth(reach - cell, reach, t)) : 0;
        const w = Math.max(road, ramp) * smooth(0, 28, Math.min(x + u, z + v, size - x - u, size - z - v));
        if (!w) continue;
        const o = j * (n + 1) + i, target = top + grade * along + rise * clamp((t - flat) / (reach - flat), 0, 1);
        h[o] += w * (target - h[o]);
      }
    g.resetSlopes();
  }
}

/** Finds where streets meet. The map often leaves out the shared point on a straight street, so this looks at the lines themselves. */
export function findCrossings(lines: Line[]) {
  const cells = new Map<number, [number, number][]>(), C = 48, key = (i: number, j: number) => (i + 512) * 4096 + j + 512;
  lines.forEach((l, n) => {
    if (l.rank < 2 || l.rank === RAIL) return;
    for (let k = 0; k + 3 < l.p.length; k += 2) {
      const [ax, az, bx, bz] = [l.p[k], l.p[k + 1], l.p[k + 2], l.p[k + 3]];
      for (let i = Math.floor((Math.min(ax, bx) - 1) / C); i <= Math.floor((Math.max(ax, bx) + 1) / C); i++)
        for (let j = Math.floor((Math.min(az, bz) - 1) / C); j <= Math.floor((Math.max(az, bz) + 1) / C); j++) {
          const id = key(i, j), c = cells.get(id);
          if (c) c.push([n, k]); else cells.set(id, [[n, k]]);
        }
    }
  });
  const add = (l: Line, s: number, o: Line, t: number, other: number) => {
    const have = l.cross.find((c) => Math.abs(c.s - s) < 3);
    if (!have) l.cross.push({ s, half: halfAt(o, t), rank: o.rank, other });
    else if (o.rank > have.rank) Object.assign(have, { half: Math.max(have.half, halfAt(o, t)), rank: o.rank, other });
  };
  for (const c of cells.values()) for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) {
    const [m, a] = c[i], [n, b] = c[j];
    if (m === n) continue;
    const A = lines[m], B = lines[n];
    const ux = A.p[a + 2] - A.p[a], uz = A.p[a + 3] - A.p[a + 1], vx = B.p[b + 2] - B.p[b], vz = B.p[b + 3] - B.p[b + 1];
    const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz), det = ux * vz - uz * vx, wx = B.p[b] - A.p[a], wz = B.p[b + 1] - A.p[a + 1];
    if (!lu || !lv) continue;
    let sa: number, sb: number;
    if (Math.abs(det) < 0.12 * lu * lv) continue;
    sa = ((wx * vz - wz * vx) / det) * lu;
    sb = ((wx * uz - wz * ux) / det) * lv;
    if (sa < -1.2 || sa > lu + 1.2 || sb < -1.2 || sb > lv + 1.2) continue;
    sa = clamp(A.s[a / 2] + sa, 0, A.len);
    sb = clamp(B.s[b / 2] + sb, 0, B.len);
    // Two pieces of one bending street, end to end, are not a junction.
    const ends = (sa < 1.5 || sa > A.len - 1.5) && (sb < 1.5 || sb > B.len - 1.5);
    if (ends && Math.abs(ux * vx + uz * vz) > 0.8 * lu * lv) continue;
    add(A, sa, B, sb, n);
    add(B, sb, A, sa, m);
  }
  for (const l of lines) l.cross.sort((a, b) => a.s - b.s);
}

/** The model knows where its columns stand. Find lanes that pass them all, including where the tracks change sides. */
export function underRail(lines: Line[], rails: number[][], x0: number, z0: number, size: number) {
  if (!rails.some((p) => p.some((x, i) => !(i % 2) && x >= x0 - 8 && x <= x0 + size + 8 && p[i + 1] >= z0 - 8 && p[i + 1] <= z0 + size + 8))) return;
  const roads = lines.filter((l) => l.rank > 1 && l.rank < 6), parts = new Pieces(roads, 8, 32);
  for (const rail of rails) for (let i = 0; i < rail.length; i += 2) {
    const x = rail[i] - x0, z = rail[i + 1] - z0;
    if (x < -8 || x > size + 8 || z < -8 || z > size + 8) continue;
    const c = parts.at(x, z);
    for (let j = 0; j < c.length; j += 2) {
      const l = roads[c[j]], k = c[j + 1], p = l.p, len = l.s[k / 2 + 1] - l.s[k / 2];
      const dx = (p[k + 2] - p[k]) / len, dz = (p[k + 3] - p[k + 1]) / len, u = x - p[k], v = z - p[k + 1], d = u * dx + v * dz, off = v * dx - u * dz;
      if (d < 0 || d > len || Math.abs(off) > l.half - 0.7) continue;
      (l.piers ??= []).push({ s: l.s[k / 2] + d, off });
    }
  }
  for (const l of roads) if (l.piers) {
    const offsets = [-l.half - 1, ...l.piers.map((p) => p.off).sort((a, b) => a - b), l.half + 1];
    const gaps = offsets.slice(1).map((b, i) => ({ width: b - offsets[i] - 2, mid: (b + offsets[i]) / 2 }));
    const best = gaps.reduce((a, b) => a.width > b.width ? a : b), open = gaps.filter((g) => g.width >= 2.6);
    l.pass = open.length > 1 ? [open[0].mid, open[open.length - 1].mid] : [best.mid, best.mid];
  }
}

export type Occupied = ReturnType<typeof roadbed>;
/** Where a ramp and a one-way street merge they share the same pavement.
 * Carry the grade back along the ramp, clear of all other fast lanes. */
export function approachFill(lines: Line[], size: number, road: Occupied) {
  const streets = lines.filter(l => l.oneway && l.rank > 1 && l.rank < 6 && !l.dirt);
  const joins: { x: number; z: number; other: Occupied }[] = [];
  for (const lane of lines) if (lane.lay?.ramp && lane.len > 120) for (const end of [false, true]) {
    const at = (l: Line, s: number) => spot(l, end ? l.len - s : s);
    const { x, z } = at(lane, 0);
    if (Math.min(x, z, size - x, size - z) < 110) continue;
    if (!streets.some(l => {
      const i = end ? l.p.length - 2 : 0;
      if (l.len < 40 || Math.hypot(l.p[i] - x, l.p[i + 1] - z) > 1) return false;
      return [20, 40].every(s => {
        const a = at(l, s), b = at(lane, s);
        return Math.hypot(a.x - b.x, a.z - b.z) < l.half;
      });
    })) continue;
    joins.push({ x, z, other: roadbed(lines.filter(l => l.rank >= 6 && l !== lane), size) });
  }
  // Carry the landing across the pavement too. Kerbs are fitted after grading.
  return { road(x: number, z: number, pad: number, least: number) {
    return road(x, z, pad, least, undefined, pad * Math.SQRT2 + 4.2);
  }, fill(x: number, z: number, pad: number) {
    if (!road(x, z, pad, 6)) return 1;
    for (const j of joins) {
      const d = Math.hypot(j.x - x, j.z - z);
      if (d < 100 && !j.other(x, z, pad, 6)) return 1 - smooth(45, 100, d);
    }
    return 0;
  } };
}

/** Space for a solid object. Count the round ends and every bend, even in the street it belongs to. */
export function roadbed(lines: Line[], size: number, original?: Map<Line, number>) {
  // Pieces keeps this order in each cell. A search for streets can skip all the parking aisles at once.
  const roads = lines.filter((l) => l.rank && (l.rank !== RAIL || l.tram)).sort((a, b) => b.rank - a.rank);
  const widths = roads.map((l) => original?.get(l) ?? l.half);
  let parts: Pieces | undefined;
  return function occupied(x: number, z: number, pad = 0, least = 2, parked?: Line, avenuePad = pad) {
    const c = (parts ??= new Pieces(roads, 17, 32)).at(x, z);
    for (let i = 0; i < c.length; i += 2) {
      const l = roads[c[i]];
      if (l.rank < least) break;
      // Trams keep parked cars away, but never count as freeways beneath a bridge.
      if (l.tram && least >= 6) continue;
      const k = c[i + 1], p = l.p, width = widths[c[i]], h = l.lay?.half;
      const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], u = x - p[k], v = z - p[k + 1];
      const t = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1), 0, 1);
      // The next tile may not have narrowed this street. Leave room for its round end.
      if (width > l.half && Math.min(x, z, size - x, size - z) < width + pad) {
        for (const s of [-p[k] / dx, (size - p[k]) / dx, -p[k + 1] / dz, (size - p[k + 1]) / dz])
          if (s >= 0 && s <= 1 && (u - dx * s) ** 2 + (v - dz * s) ** 2 < (width + pad) ** 2) return true;
      }
      // Allow for the walk on unsurveyed streets when grading grid cells.
      // A point test at the end of a footbridge still needs the actual kerb.
      const extra = avenuePad !== pad && !l.main && l.rank > 2 && l.rank < 6 && (l.section || (pad > 0 && !l.ramp)) ? avenuePad : pad;
      // Along its own kerb a car may stand in the outer strip.
      const r = (h ? h[k / 2] + (h[k / 2 + 1] - h[k / 2]) * t : l.half) + (l === parked ? -1.5 : extra);
      if ((u - dx * t) ** 2 + (v - dz * t) ** 2 < r * r) return true;
    }
    return false;
  };
}

/** Whether the point off metres to the right of a street lies in the roadway of another one. Streets also run side by side, merge and part, without ever crossing. */
export type Taken = (l: Line, s: number, off: number, pad?: number, least?: number, /** Its pavements count as well. */ walks?: boolean) => boolean;
export function roadways(lines: Line[], paths = false): Taken {
  type Cell = { points: number[]; x0: number; z0: number; x1: number; z1: number; walk: number; only: Line | null };
  const C = 14, cells = new Map<number, Cell>(), key = (i: number, j: number) => (i + 512) * 4096 + j + 512;
  lines.forEach((l, n) => {
    if ((!paths && !l.rank) || l.rank === RAIL) return;
    const last = paths ? Math.ceil(l.len / 1.5) : Math.floor(l.len / 1.5);
    for (let i = 0; i <= last; i++) {
      const s = Math.min(l.len, i * 1.5), q = spot(l, s), h = halfAt(l, s), k = key(Math.floor(q.x / C), Math.floor(q.z / C));
      // Bound the whole cell, including the 0.8 m along the street. A zero-length segment has no direction.
      const r = q.dx * q.dx + q.dz * q.dz > .9999 ? h + 1 : Infinity;
      let c = cells.get(k);
      if (!c) cells.set(k, c = { points: [], x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity, walk: 0, only: l });
      else if (c.only !== l) c.only = null;
      c.x0 = Math.min(c.x0, q.x - r); c.z0 = Math.min(c.z0, q.z - r);
      c.x1 = Math.max(c.x1, q.x + r); c.z1 = Math.max(c.z1, q.z + r);
      c.walk = Math.max(c.walk, l.walk);
      c.points.push(q.x, q.z, q.dx, q.dz, n, h);
    }
  });
  // Successive checks along a verge usually have the same nine neighbours.
  const near: Cell[] = [];
  let last = NaN, count = 0;
  return (l, s, off, pad = 0, least = 1, walks = false) => {
    const outside = paths && Math.abs(off) > l.half;
    const m = spot(l, s), x = m.x - m.dz * off, z = m.z + m.dx * off, u = Math.floor(x / C), v = Math.floor(z / C);
    const id = key(u, v);
    if (id !== last) {
      last = id; count = 0;
      for (let i = u - 1; i <= u + 1; i++) for (let j = v - 1; j <= v + 1; j++) {
        const cell = cells.get(key(i, j));
        if (cell) near[count++] = cell;
      }
    }
    for (let i = 0; i < count; i++) {
      const cell = near[i];
      if (!outside && cell.only === l) continue;
      const reach = Math.max(0, pad) + (walks ? cell.walk : 0);
      if (x < cell.x0 - reach || x > cell.x1 + reach || z < cell.z0 - reach || z > cell.z1 + reach) continue;
      const c = cell.points;
      for (let k = 0; k < c.length; k += 6) {
        const ex = x - c[k], ez = z - c[k + 1], dx = c[k + 2], dz = c[k + 3], half = c[k + 5];
        const o = lines[c[k + 4]];
        // A post can stand in the rounded end of a street, or on the next bend of its own.
        if (outside && o.rank >= 2 && ex * ex + ez * ez < (half + 0.18) ** 2) return true;
        if (Math.abs(ex * dx + ez * dz) > 0.8) continue;
        if (o === l || o.rank < least || Math.abs(ex * dz - ez * dx) > half + pad + (walks ? o.walk : 0)) continue;
        // A path along the street is mostly its own sidewalk. There only the middle has to stay free.
        if (!o.rank && Math.abs(m.dx * dx + m.dz * dz) > 0.9 && Math.abs(ex * dz - ez * dx) > pad + 0.45) continue;
        // The same street going on under another number is no other street.
        if (Math.abs(m.dx * dx + m.dz * dz) > 0.94 && Math.abs((c[k] - m.x) * m.dz - (c[k + 1] - m.z) * m.dx) < 0.8) continue;
        return true;
      }
    }
    return false;
  };
}

export type Put = (poly: number[], rgb: number, kind: number, f: Spot) => void;

/** Calls put for each straight bit of the strip between s0 and s1, off metres to the right, w wide. */
export function strip(l: Line, s0: number, s1: number, off: number, w: number, put: Put, rgb: number, kind: number) {
  for (let i = 1; i < l.s.length; i++) {
    const a = Math.max(s0, l.s[i - 1]), b = Math.min(s1, l.s[i]);
    if (b - a < 0.02) continue;
    const o = i * 2 - 2, d = l.s[i] - l.s[i - 1], dx = (l.p[o + 2] - l.p[o]) / d, dz = (l.p[o + 3] - l.p[o + 1]) / d;
    const x0 = l.p[o] - dx * l.s[i - 1], z0 = l.p[o + 1] - dz * l.s[i - 1], r = off + w / 2, q = off - w / 2;
    put([x0 + dx * a - dz * q, z0 + dz * a + dx * q, x0 + dx * b - dz * q, z0 + dz * b + dx * q, x0 + dx * b - dz * r, z0 + dz * b + dx * r, x0 + dx * a - dz * r, z0 + dz * a + dx * r], rgb, kind, { x: x0, z: z0, dx, dz });
  }
}
function round(x: number, z: number, r: number): number[] {
  const p: number[] = [];
  for (let i = 0; i < 10; i++) p.push(x + Math.cos((i / 10) * Math.PI * 2) * r, z + Math.sin((i / 10) * Math.PI * 2) * r);
  return p;
}
/** The whole width of a street, with round ends and bends so that pieces join without gaps. */
function ribbon(l: Approach, half: number, put: Put, rgb: number, kind: number, squareAtDeck = false) {
  strip(l, 0, l.len, 0, half * 2, put, rgb, kind);
  for (let i = 0; i < l.p.length; i += 2) {
    // A rounded snow shoulder shows through the ploughed bank.
    if (squareAtDeck && ((!i && l.startDeck) || (i === l.p.length - 2 && l.endDeck))) continue;
    if (i > 0 && i < l.p.length - 2) {
      const ax = l.p[i] - l.p[i - 2], az = l.p[i + 1] - l.p[i - 1], bx = l.p[i + 2] - l.p[i], bz = l.p[i + 3] - l.p[i + 1];
      if (Math.abs(ax * bz - az * bx) < 0.05 * Math.hypot(ax, az) * Math.hypot(bx, bz)) continue;
    }
    const q = spot(l, l.s[i / 2]);
    put(round(l.p[i], l.p[i + 1], half), rgb, kind, { x: l.p[i] - q.dx * l.s[i / 2], z: l.p[i + 1] - q.dz * l.s[i / 2], dx: q.dx, dz: q.dz });
  }
}

export const BRICK = 0x7f5243, /** Lighter ones, for walking. */ PAVERS = 0x94604f, TAR = 0x5a5957, SLAB_GREY = 0x9f9b91, PAVE = 0xa9a69f, KERB = 0xc4c1b8, WHITE = 0xe9e8e2, YELLOW = 0xe0ab2e;

/** What a street hands to the shader instead of a colour. */
const wide = (l: Line) => Math.min(255, Math.round(l.half * 8)) << 8;

export interface StreetSurfs { walk: Surf; curb: Surf; road: Surf; mark: Surf; /** The colour of lawns. */ lawn: number }

export function paveStreets(lines: Line[], g: Ground, s: StreetSurfs, region: Region, near: boolean, taken: Taken | null = null, courts: Court[][] = [], laid: ((x: number, z: number) => boolean) | null = null, mask?: Mask) {
  // Far away the cards of streets that overlap lie a few millimetres apart: at exactly the same height they would flicker. Close by they are cut.
  let own = 0;
  const into = (out: Surf, lift: number): Put => (poly, rgb, kind, f) => g.drape(out, poly, rgb, kind, lift + own, f);
  const edge = 0.045, walk = into(s.walk, 0.038), curb = into(s.curb, edge), road = into(s.road, RISE.road), mark = into(s.mark, RISE.road + 0.015);
  const off = g.offBank;
  const street = (put: Put): Put => !off ? put : (p, rgb, kind, f) => {
    for (const q of off(p, put === mark ? rgb : undefined)) put(q, rgb, kind, f);
  };
  const crossing = (out: Surf, lift: number): Put => !near ? into(out, lift) : (p, rgb, kind, f) => g.path(out, p, rgb, kind, lift + own, f, true);
  const surface = street(crossing(s.road, RISE.road)), stripes = street(mark), shoulder = street(crossing(s.curb, edge)), symbol = street(into(s.mark, RISE.road + .019));
  let nth = 0;
  // A freeway has no pavements, and its lanes and shoulders come from its own plan.
  const rail = (p: number[], f: Spot, h: number) => g.drape(s.mark, p, 0x55565a, TRACK, RISE.road + .028 + h, f);
  const plan = near ? planStreets(lines.map((l) => (l.lay ? { ...l, rank: 1 } : l)), courts, rail) : null, stone = region.setts?.[3] ?? BRICK, setts = region.setts ? SETTS : COURSES;
  if (plan) {
    for (const l of lines) if (l.lay) for (const { roads, edges } of [layers(l), mouths(l, lines)]) { for (const p of roads) plan.roads.add(p); plan.kerbs.push(...edges); }
    layPavements(plan, g, s.walk, s.curb, PAVE, KERB, s.road);
    // Where streets cross, one goes on and the others end at it: asphalt before setts, setts before earth, then the larger one.
    const goes = new Map(lines.map((l) => [l, l.tram ? -1 : (l.dirt ? 0 : l.stone ? 100 : 200) + l.rank * 5 + l.half / 10])), order = (p: Piece) => (p.beside ? 150 : p.of.lay?.ramp ? 201 : goes.get(p.of)!);
    for (const [n, p] of (plan.roads.list as Piece[]).entries()) {
      const mine = order(p);
      for (const q of plan.roads.left(p.poly, (o: Piece, id) => { const v = order(o); return v > mine || (v === mine && id < n); })) if (p.of.lay) g.path(s.road, q, ...madeOf(p.of, p.beside), RISE.road, p.f, true); else surface(q, p.of.dirt ? 0x8f7b5e : p.of.stone ? stone : wide(p.of), p.of.dirt ? DIRT : p.of.stone ? setts : p.of.slabs ? PANELS : STREET, p.f);
    }
  }
  // The same for lanes, which end at the streets, and for paths: the paved ones first, then the wide ones.
  const all = () => true, once = (seen: Near, lay: Put): Put => (poly, rgb, kind, f) => { for (const q of seen.left(poly, all)) lay(q, rgb, kind, f); seen.add({ poly, f, own: 0, of: lines[0] }); };
  const paths = new Near(), lanes = new Near(), verges = new Near();
  // Paint already has its own depth offset. It isn't a step under the wheel.
  const dash: Put = (poly, rgb, kind, f) => g.drape(s.mark, poly, rgb, kind, RISE.foot, f);
  const path = once(paths, (poly, rgb, kind, f) => g.path(s.walk, poly, rgb, kind, RISE.foot, f));
  // The path that gave a grass verge its width is already on the raised pavement.
  // Cut away the lower copy, including its wider shoulders, but keep paths across it.
  const foot: Put = !lines.some(l => l.verge) ? path : (poly, rgb, kind, f) => {
    let parts = [poly];
    if (kind === PLAIN) for (const [{ of, f: q, poly: p }, planes] of plan!.walks.at(poly)) {
      if (!of.verge || Math.abs(q.dx * f.dx + q.dz * f.dz) < .97) continue;
      const wide = planes.map((v, i) => i % 3 === 2 && Math.abs(planes[i-2] * q.dz - planes[i-1] * q.dx) > .98 ? v + 1 : v);
      parts = parts.flatMap(a => without(a, p, wide));
      if (!parts.length) return;
    }
    for (const p of parts) path(p, rgb, kind, f);
  };
  const lane_ = once(lanes, (poly, rgb, kind, f) => { for (const q of plan!.roads.left(poly, all)) g.path(s.road, q, rgb, kind, RISE.road, f, true); });
  if (near) for (const l of lines.filter((l) => l.rank === 0).sort((a, b) => +a.dirt - +b.dirt || b.half - a.half)) {
    // Ways for bicycles have a line along their middle, but not where a street crosses them.
    if (l.trail && !region.snow) for (let s = 1.5; s + 1.5 < l.len; s += 3.7) { const q = spot(l, s + 0.5); if (!plan!.roads.holds(q.x, q.z) && !plan!.walks.holds(q.x, q.z)) strip(l, s, s + 1, 0, 0.1, dash, region.yellow ? YELLOW : WHITE, PAINT); }
    const rgb = l.dirt ? 0x9c8767 : l.tar ? 0x5e5e60 : l.stone ? stone : SLAB_GREY, kind = l.dirt ? DIRT : l.tar ? ASPHALT : l.stone ? ARCS : l.half > 2 ? SLABS : PLAIN;
    // A paved underpass continues beneath the kerb and footway above it.
    if (l.tunnel && !l.dirt) { ribbon(l, l.half, (p, rgb, kind, f) => g.path(s.walk, p, rgb, kind, 0.085, f), TAR, ASPHALT); continue; }
    // Cleared paths still stand out when the surrounding paving is snowed in.
    if (region.snow && !l.dirt && !l.steps) { ribbon(l, l.half, foot, 0x99938a, SLABS); continue; }
    if (l.half > 2 || !laid || !l.p.some((_, i) => i % 2 && laid(l.p[i - 1], l.p[i]))) { ribbon(l, l.half, foot, rgb, kind); continue; }
    // Over ground that is paved already a path cannot be seen.
    for (let s = 0, from = -1; ; s += 2) {
      const q = s < l.len ? spot(l, s) : null, bare = !!q && !laid(q.x, q.z);
      if (bare && from < 0) from = s;
      if (!bare && from >= 0) { strip(l, from, Math.min(s, l.len), 0, l.half * 2, foot, rgb, kind); from = -1; }
      if (!q) break;
    }
  }
  for (const l of lines) {
    own = (nth++ % 5) * 0.0025;
    if (l.rank === 0) continue;
    if (l.rank === RAIL) {
      if (!near || l.tram) continue;
      ribbon(l, 1.9, walk, 0x6d675f, PEBBLES);
      for (const o of [-0.72, 0.72]) strip(l, 0, l.len, o, 0.1, curb, 0x8c8c8e, PLAIN);
      continue;
    }
    if (!near && l.rank < 3) continue;
    if (l.lay) {
      if (near) { shoulders(l, crossing(s.curb, edge)); markLanes(l, mark, region); } else whole(l, road);
      continue;
    }
    if (l.measured) { l.gravel = edge + own; ribbon(l, l.half + .75, crossing(s.curb, edge), 0x948b7a, PEBBLES); }
    else if (near && !l.dirt && !l.walk && l.rank > 1) ribbon(l, l.half + 0.35, shoulder, 0x8d8778, DIRT, !!region.snow);
    if (!near || l.rank < 2) ribbon(l, l.half, plan ? lane_ : road, l.dirt ? 0x8f7b5e : l.stone ? stone : l.rank === 1 ? 0x626265 : wide(l), l.dirt ? DIRT : l.stone ? setts : l.rank === 1 ? ASPHALT : l.slabs ? PANELS : STREET);
    if (taken && l.rank > 1 && !l.measured) paint(l, stripes, symbol, q => marker(g, s.curb, q), region, taken, (c) => { const m = l.main ?? lines[c.other].main; return m && lit(m, spot(l, c.s)) ? m : undefined; });
    const m = l.measured;
    if (m?.crossings) for (const q of l.cross) {
      const p = spot(l, q.s), at = (p.x - m.x) * m.c + (p.z - m.z) * m.s;
      if (m.crossings.some(x => Math.abs(x - at) < 3)) for (const side of [-1, 1]) zebra(l, q.s + side * (q.half + 2.9) - 1.4, mark);
    }
    if (taken && l.verge) lawns(l, (poly, rgb, kind, f) => { g.drape(s.walk, poly, rgb, kind, RISE.walk + 0.004, f); verges.add({ poly, f, own: 0, of: l }); }, s.lawn, taken, mask);
    if (taken && l.main?.bricks) bricks(l, l.main.bricks, (poly, rgb, kind, f) => g.drape(s.walk, poly, rgb, kind, RISE.walk + 0.004, f), taken);
  }
  // A map tile carries the parking aisle but only a point for the lot.
  // Without a photo allow one row of bays on either side, even around a bend.
  let parking: Near | undefined;
  if (near && laid) for (const l of lines) if (l.pavedAisle) {
    const put = once(parking ??= new Near(), (p, rgb, kind) => {
      g.drape(s.road, p, rgb, kind, 0.01);
      mask?.fill([p], ROAD);
    });
    ribbon(l, l.half + 5.6, put, 0x626265, ASPHALT);
  }
  // Keep both ends of each crosswalk open, even on the closed side of a T. The stripes reach 4.3 m past the side street.
  const kept = new Near(), cleared = region.snow && plan ? { areas: [paths, lanes, kept], keep: (poly: number[]) => kept.add({ poly, f: { x: 0, z: 0, dx: 1, dz: 0 }, own: 0, of: lines[0] }) } : null;
  if (parking && cleared) cleared.areas.push(parking);
  if (cleared) for (const l of lines) for (const c of l.cross) strip(l, c.s - c.half - 4.5, c.s + c.half + 4.5, 0, 2 * (l.half + 1.5), cleared.keep, 0, 0);
  // And the kerb where people get on a bus.
  if (cleared) for (const l of lines) for (const [x, z] of l.main?.stops ?? []) { const [s, off] = beside(l, x, z); if (s > 0 && s < l.len && Math.abs(off) < l.half + 9) strip(l, s - 2.4, s + 2.4, Math.sign(off) * (l.half + 0.7), 1.8, cleared.keep, 0, 0); }
  return { onRoad: inside(plan?.roads), plan, paths, lanes, verges, cleared, parking };
}
/** Out here, so that whoever keeps it for later does not keep all that was built as well. */
const inside = (roads?: Near) => (x: number, z: number) => !!roads && roads.holds(x, z);

/** The strips of lawn between kerb and sidewalk. They end before other streets, lanes and corners. */
function lawns(l: Line, put: Put, rgb: number, taken: Taken, mask?: Mask) {
  const w = l.verge - 0.2, free = (s: number, side: number) => ![0, 0.5, 1].some((k) => [-1.4, 0, 1.4].some((e) => taken(l, Math.min(l.len, Math.max(0, s + e)), side * (l.half + 0.2 + w * k), 0.3, 1, true)));
  for (const side of [-1, 1]) for (let s = 0, from = -1; ; s += 1.5) {
    // Keep a full slab clear on this side, even where the opposite garden is deep.
    let ok = s < l.len && free(s, side);
    if (ok && mask) {
      const q = spot(l, s, side * (l.half + l.verge + SLAB));
      for (let e = -1.5; e <= 1.5; e += .75) if (mask.at(q.x + q.dx * e, q.z + q.dz * e) & HOUSE) { ok = false; break; }
    }
    if (ok && from < 0) from = s;
    if (!ok && from >= 0) { const to = Math.min(s, l.len); if (to - from > 2) strip(l, from, to, side * (l.half + 0.2 + w / 2), w, put, rgb, GRASS); from = -1; }
    if (s >= l.len) break;
  }
}

/** The block of a main street with bricks before its houses. A metre of concrete stays along the kerb. */
function bricks(l: Line, { from, to, by }: NonNullable<Main['bricks']>, put: Put, taken: Taken) {
  const ends = [beside(l, ...from), beside(l, ...to)], a = Math.min(ends[0][0], ends[1][0]), b = Math.max(ends[0][0], ends[1][0]), side = Math.sign(beside(l, ...by)[1]), w = l.walk - 1.05;
  if (w < 1 || ends.some(([, off]) => Math.abs(off) > 20)) return;
  const free = (s: number) => [1.05, l.walk].every((d) => !taken(l, s, side * (l.half + d), 0.1, 2, true));
  for (let s = a, start = -1; ; s += 0.5) {
    const ok = s < b && free(s);
    if (ok && start < 0) start = s;
    if (!ok && start >= 0) { if (s - start > 2) strip(l, start, Math.min(s, b), side * (l.half + 1.05 + w / 2), w, put, PAVERS, SETTS); start = -1; }
    if (s >= b) break;
  }
}

/** Whether there is a zebra on this side of a crossing. The stop line lies behind it. */
function striped(l: Line, i: number, side: number, taken: Taken): boolean {
  if (l.main && !lit(l.main, spot(l, l.cross[i].s))) return false;
  const c = l.cross[i], from = c.s + side * (c.half + 0.6), next = l.cross[i + side], room = side < 0 ? from - (next ? next.s + next.half : 0) : (next ? next.s - next.half : l.len) - from;
  return Math.max(l.rank, c.rank) >= 3 && l.walk > 0 && c.rank >= 2 && room >= 13 && ![-0.7, 0, 0.7].some((k) => taken(l, from + side * 2.3, k * l.half, 0, 2));
}
/** A flexible white marker, with a dark rubber foot and a reflective collar.
 * In the kerb mesh, so a row costs no extra draw. Keep driveways open. */
function marker(g: Ground, out: Surf, { x, z }: Spot) {
  if (x < 0 || z < 0 || x >= g.size || z >= g.size) return;
  const y = g.height(x, z) + RISE.road;
  const band = (a: number, b: number, r: number, rgb: number) => {
    const first = out.count;
    for (let j = 0; j < 5; j++) {
      const t = j * Math.PI * .4, u = Math.cos(t), v = Math.sin(t);
      for (const h of [a, b]) out.vert(x + u * r, y + h, z + v * r, u, 0, v, 0, h, rgb, PLAIN);
      const i = first + j * 2, k = j === 4 ? first : i + 2;
      out.quad(i, i + 1, k + 1, k);
    }
    out.tri(first + 1, first + 5, first + 3); out.tri(first + 1, first + 7, first + 5); out.tri(first + 1, first + 9, first + 7);
  };
  band(0, .055, .14, 0x393736); band(.055, .65, .052, 0xd9d5ca);
  band(.65, .75, .052, 0x999b91); band(.75, .88, .052, 0xfaf9ef);
}

function paint(l: Line, put: Put, symbol: Put, post: (q: Spot) => void, region: Region, taken: Taken, /** Whether the zebras there are of bricks. */ red: (c: Cross) => Main | undefined) {
  // Where the paint stops: at every crossing, and before the zebra if there is one.
  const stops: [number, number][] = [[-1, 0]];
  l.cross.forEach((c, i) => {
    const r = c.half + 0.6;
    let a = c.s - r, b = c.s + r;
    for (const side of [-1, 1]) {
      const from = c.s + side * r, to = from + side * 4.6;
      if (!striped(l, i, side, taken)) continue;
      const brick = red(c), at = spot(l, from + side * .4);
      if (brick?.narrow?.some(([x, z]) => Math.hypot(at.x - x, at.z - z) < 3)) crosswalk(l, from + side * .4 - .9, put, 1.8);
      else if (brick) crosswalk(l, Math.min(from + side * 0.3, from + side * 4.05), put);
      else zebra(l, Math.min(from + side * 0.9, from + side * 3.7), put);
      const enters = side < 0 || !l.oneway;
      if (enters && l.half > 2.6) {
        if (side < 0 ? l.len - c.s < 1 : c.s < 1) c.bars = -side;
        const sgn = (side < 0 ? 1 : -1) * (region.left ? -1 : 1);
        const turn = turnAt(l, to);
        let edge = 0;
        if (turn) {
          const { mid, w } = middleLane(l, turn, region.left);
          edge = mid + sgn * (turn.dir === -side ? -.5 : .5) * w;
        }
        const w = l.oneway ? l.half * 2 - 0.5 : l.half - sgn * edge - 0.3;
        strip(l, Math.min(to, to + side * 0.45), Math.max(to, to + side * 0.45), l.oneway ? 0 : (sgn * l.half + edge) / 2, w, put, WHITE, PAINT);
      }
      if (side < 0) a = to - 0.45; else b = to + 0.45;
    }
    stops.push([a, b]);
  });
  stops.push([l.len, l.len + 1]);
  if (l.main) for (const t of l.section?.turns ?? []) stops.push([t.from, t.from], [t.till, t.till]);
  stops.sort((a, b) => a[0] - b[0]);
  const lanes = Math.max(1, Math.round((l.half * 2) / 3.4));
  let end = 0;
  for (const [a, b] of stops) {
    if (a - end > 3) lane(l, end + 0.3, a - 0.3, lanes, put, region, taken, symbol, post);
    end = Math.max(end, b);
  }
}
export function lane(l: Line, a: number, b: number, lanes: number, put: Put, region: Region, taken: Taken, symbol = put, post?: (q: Spot) => void) {
  // Only the stretches that no other street covers.
  const line = (off: number, w: number, rgb: number, start = a, end = b) => {
    let from = start;
    for (let s = start; s < end + 2; s += 2) { const e = Math.min(s + 2, end); if (s >= end || taken(l, (s + e) / 2, off, 0, 2)) { if (s > from) strip(l, from, Math.min(s, end), off, w, put, rgb, PAINT); from = e; } }
  };
  const dashes = (off: number, w: number, rgb = WHITE, start = a, end = b) => { for (let s = start + 1; s + 3 < end; s += 9) if (!taken(l, s + 1.5, off, 0, 2)) strip(l, s, s + 3, off, w, put, rgb, PAINT); };
  if (l.piers) {
    for (const p of l.piers) {
      const from = Math.max(a, p.s - 12), to = Math.min(b, p.s + 12);
      if (to <= from) continue;
      for (const side of [-1, 1]) if (Math.abs(p.off + side) < l.half) strip(l, from, to, p.off + side, 0.16, put, l.oneway || !region.yellow ? WHITE : YELLOW, PAINT);
    }
    return;
  }
  if (l.bike && l.section) {
    const { left, right } = l.section;
    for (const side of [-1, 1]) {
      const off = l.bike[+(side > 0)], width = side < 0 ? left : right;
      if (!off) continue;
      const buffer = Math.abs(width) / 10 - 1.7, edge = off - side * .85;
      line(edge, .15, WHITE);
      if (buffer > .25) line(edge - side * buffer, .13, WHITE);
      if (width > 0 && post) for (let s = a + 2; s < b - 1; s += 7) {
        const d = edge - side * buffer / 2;
        if (!taken(l, s, d, 1)) post(spot(l, s, d));
      }
      // Green at the approaches, with a white directional arrow after the crossing.
      const dir = side * (region.left ? -1 : 1);
      const n = Math.ceil((b - a - 5) / 48);
      for (let i = 0; i <= n && b - a > 11; i++) {
        const start = a + 1 + (b - a - 5) * i / n;
        if (taken(l, start + 1.5, off, 1.5)) continue;
        if (width > 0 && (!i || i === n)) strip(l, start, start + 3, off, 1.48, put, 0x328768, PAINT);
        if (dir > 0 ? i === n : !i) continue;
        const q = spot(l, start + 1.5, off);
        const arrow = (p: number[]) => symbol(p.map((v, i) => i % 2 ? q.z + dir * (q.dz * p[i - 1] + q.dx * v) : q.x + dir * (q.dx * v - q.dz * p[i + 1])), WHITE, PAINT, q);
        arrow([-.94, -.09, .21, -.09, .21, .09, -.94, .09]);
        arrow([.21, -.42, 1.05, 0, .21, .42]);
      }
    }
    if (l.oneway) {
      const low = -l.half + Math.abs(left) / 10, high = l.half - Math.abs(right) / 10;
      lanes = Math.max(1, Math.round((high - low) / 3.3));
      for (let i = 1; i < lanes; i++) dashes(low + (high - low) * i / lanes, .12);
      return;
    }
  }
  if (l.rank === 7 && !l.section?.divided) for (const e of [-1, 1]) line(e * (l.half - 0.5), 0.15, e < 0 && l.oneway && region.yellow ? YELLOW : WHITE);
  if (l.oneway) {
    let edge = l.half;
    if (l.section?.divided) {
      lanes = l.section.lanes;
      edge = Math.min(l.half - .25, lanes * 1.8);
      for (const side of [-1, 1]) line(side * edge, .14, side * l.oneway < 0 && region.yellow ? YELLOW : WHITE);
    }
    if (l.rank > 2) for (let i = 1; i < lanes; i++) dashes(-edge + (edge * 2 * i) / lanes, 0.12);
    return;
  }
  if (l.rank < 3) return;
  // Three-lane highways keep their shoulders even where the middle lane serves turns.
  if (l.section?.third && l.pass) for (const side of [-1, 1]) line(side * l.pass[1] * 1.5, .14, WHITE);
  const turns = l.section?.turns, layout = l.main ? turnAt(l, (a + b) / 2) : turns?.[0];
  if (layout && turns) {
    const { mid, w, before } = middleLane(l, layout, region.left), colour = region.yellow ? YELLOW : WHITE;
    // The dividers and cycle tracks continue past changes of use in the middle.
    for (let i = 1; i < layout.n; i++) if (i !== before && i !== before + 1) dashes(mid + (i - before - .5) * w, .12);
    if (l.main) return pocket(layout, a, b);
    let end = -Infinity;
    for (const t of turns) {
      if (t.till <= a) { end = t.till; continue; }
      if (t.from > a) island(end, t.from);
      if (t.from >= b) return;
      pocket(t, Math.max(a, t.from), Math.min(b, t.till));
      end = t.till;
      if (end >= b) return;
    }
    island(end, Infinity);
    return;

    // A short painted island separates back-to-back pockets. On a longer
    // stretch the two yellow edges taper to a double line over 24 metres.
    function island(from: number, to: number) {
      const half = (s: number) => .12 + w / 2 * (to - from < 48 ? 1 : 1 - smooth(0, 24, Math.min(s - from, to - s)));
      const stripe = (s: number, u: number, e: number, v: number, width: number) => {
        const p = spot(l, s, mid + u), q = spot(l, e, mid + v);
        if (taken(l, (s + e) / 2, mid + (u + v) / 2, 0, 2)) return;
        const x = q.x - p.x, z = q.z - p.z, k = width / (2 * Math.hypot(x, z) || 1);
        put([p.x + z * k, p.z - x * k, q.x + z * k, q.z - x * k, q.x - z * k, q.z + x * k, p.x - z * k, p.z + x * k], colour, PAINT, p);
      };
      for (let s = Math.max(a, from); s < Math.min(b, to); s += 3) {
        const e = Math.min(s + 3, b, to);
        for (const side of [-1, 1]) stripe(s, side * half(s), e, side * half(e), .12);
        if (e - s > 2 && Math.min(half(s), half(e)) > .6) stripe(s + .5, half(s) - .3, e - .5, .3 - half(e), .22);
      }
    }
    function pocket(turn: Turn, a: number, b: number) {
      for (const side of [-1, 1]) {
        const edge = mid + side * w / 2;
        if (turn.dir === side * (region.left ? -1 : 1)) line(edge, .15, WHITE, a, b);
        else {
          line(edge + side * .12, .12, colour, a, b);
          if (turn.dir) line(edge - side * .12, .12, colour, a, b);
          else dashes(edge - side * .12, .12, colour, a, b);
        }
      }
      const arrow = (s: number, dir: number) => {
        if (taken(l, s, mid, 2.5)) return;
        const q = spot(l, s, mid), scale = Math.min(1, w / 2.9) * (region.left ? -1 : 1), extra = region.snow ? .08 : 0;
        const part = (p: number[]) => symbol(p.map((v, i) => i % 2 ? q.z + dir * (q.dz * p[i - 1] + q.dx * v * scale) : q.x + dir * (q.dx * v - q.dz * p[i + 1] * scale)), region.snow ? 0xffffff : WHITE, PAINT, q);
        part([-2.3, .32 - extra, .5, .32 - extra, .5, .64 + extra, -2.3, .64 + extra]);
        part([.5, .32 - extra, 1 - extra, .19, 1.34 + extra, .47, .5, .64 + extra]);
        part([1 - extra, .19, 1.24 - extra, -.26, 1.66 + extra, -.26, 1.34 + extra, .47]);
        part([.51, -.26, 1.46, -1.12, 2.36, -.26]);
      };
      if (turn.dir && b - a > 7) arrow(turn.dir > 0 ? b - Math.min(8, (b - a) / 2) : a + Math.min(8, (b - a) / 2), turn.dir);
      if (!turn.dir && b - a > 17) {
        const n = Math.ceil((b - a) / 120);
        for (let i = 0; i < n; i++) for (const dir of [-1, 1]) arrow(a + (i + .5) * (b - a) / n - dir * 3.6, dir);
      }
    }
  }
  if (l.section?.third && l.pass) {
    const w = l.pass[1], mid = Math.sign(l.section.third) * w / 2;
    if (region.yellow) for (const e of [-.13, .13]) line(e - mid, .11, YELLOW);
    else line(-mid, .13, WHITE);
    dashes(mid, .12);
    return;
  }
  if (region.yellow) for (const e of [-0.13, 0.13]) line(e, 0.11, YELLOW);
  else dashes(0, 0.13);
  if (openRoad(l)) {
    for (const side of [-1, 1]) line(side * Math.min(3.6, l.half - .25), .14, WHITE);
  } else if (l.section && !l.main) {
    for (const side of [-1, 1]) {
      const gap = l.bike ? Math.abs(side < 0 ? l.section.left : l.section.right) / 10 : 0;
      const w = l.half - gap, n = lanesOn(w);
      for (let i = 1; i < n; i++) dashes(side * w * i / n, .12);
    }
  } else if (l.half > 6) for (const e of [-0.5, 0.5]) dashes(e * l.half, 0.12);
}
function zebra(l: Line, s: number, put: Put) {
  for (let o = -l.half + 0.55; o < l.half - 0.3; o += 1.1) strip(l, s, s + 2.8, o, 0.55, put, WHITE, PAINT);
}

/** The crosswalks of a main street: red bricks between two bands of darker ones, with a pale edge. */
function crosswalk(l: Line, s: number, put: Put, width = 3.75) {
  for (const [at, long, rgb, kind] of [[0, 0.16, WHITE, PAINT], [0.16, 0.62, 0x6f3b30, SETTS], [0.78, 2.19, 0x96594a, SETTS], [2.97, 0.62, 0x6f3b30, SETTS], [3.59, 0.16, WHITE, PAINT]]) strip(l, s + at * width / 3.75, s + (at + long) * width / 3.75, 0, l.half * 2 - 0.5, put, rgb, kind);
}

/** Looks up which street a point is on. */
export class Names {
  private cells = new Map<number, [Named, number][]>();
  constructor(readonly list: Named[]) {
    for (const n of list) for (let k = 0; k + 3 < n.pts.length; k += 2) {
      const [ax, az, bx, bz] = n.pts.subarray(k, k + 4);
      for (let i = Math.floor((Math.min(ax, bx) - 14) / 64); i <= Math.floor((Math.max(ax, bx) + 14) / 64); i++)
        for (let j = Math.floor((Math.min(az, bz) - 14) / 64); j <= Math.floor((Math.max(az, bz) + 14) / 64); j++) {
          const id = i * 65536 + j, c = this.cells.get(id);
          if (c) c.push([n, k]); else this.cells.set(id, [[n, k]]);
        }
    }
  }
  /** along: how well the street has to lie in the direction asked for, from 0 to 1. */
  at(x: number, z: number, dx: number, dz: number, reach = 14, along = 0.75): string {
    let best = reach, name = '';
    for (const [n, k] of this.cells.get(Math.floor(x / 64) * 65536 + Math.floor(z / 64)) ?? []) {
      const [ax, az, bx, bz] = n.pts.subarray(k, k + 4), ux = bx - ax, uz = bz - az, l = Math.hypot(ux, uz) || 1;
      if (Math.abs(ux * dx + uz * dz) < along * l) continue;
      const t = clamp(((x - ax) * ux + (z - az) * uz) / (l * l), 0, 1), d = Math.hypot(ax + ux * t - x, az + uz * t - z);
      if (d < best) { best = d; name = n.name; }
    }
    return name;
  }

  /** Named alleys and forks can meet without a crossing in the traffic plan.
   * Look only near the rider. Two through streets need a shared map point,
   * otherwise one could be a bridge. A straight alley often has no bend there. */
  junction(x: number, z: number, street: string) {
    const near = this.cells.get(Math.floor(x / 64) * 65536 + Math.floor(z / 64));
    if (!near) return '';
    let best = 9 ** 2, name = '';
    for (const [a, i] of near) if (a.road && a.name === street) {
      const p = a.pts, dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1];
      for (const [b, j] of near) if (b.road && b.name !== street) {
        const q = b.pts, ux = q[j + 2] - q[j], uz = q[j + 3] - q[j + 1], det = dx * uz - dz * ux;
        if (det * det <= 0.02 * (dx * dx + dz * dz) * (ux * ux + uz * uz)) continue;
        const h = q[j] - p[i], v = q[j + 1] - p[i + 1], s = (h * uz - v * ux) / det, t = (h * dz - v * dx) / det;
        const d = (p[i] + s * dx - x) ** 2 + (p[i + 1] + s * dz - z) ** 2;
        if (d >= best) continue;
        // Straightening a line and rounding it to the map grid can move the join a metre.
        const m = Math.min(s, 1 - s) * Math.hypot(dx, dz), n = Math.min(t, 1 - t) * Math.hypot(ux, uz);
        if (m < -1 || n < -1 || (m > 1 && n > 1 && a.road === 'street' && b.road === 'street')) continue;
        name = b.name; best = d;
      }
    }
    return name;
  }
}

export interface Props { trees: number[]; cars: number[]; lamps: number[]; signals: number[]; things: number[]; posts: number[]; corners: Corner[] }

/** How far apart the fronts on both sides of a street are, how much of it runs between large buildings rather than homes, and whether there is water beyond the left or the right side. */
function canyon(l: Line, mask: Mask): { gap: number; town: number; shore: [boolean, boolean] } {
  const gaps: number[] = [], wet = [0, 0];
  let town = 0;
  for (let s = Math.min(6, l.len / 2); s <= l.len; s += 11) {
    const q = spot(l, s), at = (d: number, side: number) => mask.at(q.x - q.dz * d * side, q.z + q.dx * d * side);
    let sum = 0, large = 0;
    for (const [k, side] of [-1, 1].entries()) {
      let d = 1.2, m = 0;
      while (d < 24 && !((m = at(d, side)) & HOUSE)) d += 0.8;
      sum += d; if (d < 24 && m & BLOCK) large = 1;
      if (d >= 24 && [32, 45, 60, 80, 105].some((e) => at(e, side) & WATER)) wet[k]++;
    }
    gaps.push(sum); town += large;
  }
  const n = gaps.length;
  return { gap: gaps.sort((a, b) => a - b)[n >> 1], town: town / n, shore: [wet[0] > n * 0.6, wet[1] > n * 0.6] };
}
/** Which palm grows there. In the dry west of America it is the tall fan palm, in its southeast a short one; by a warm sea the one that leans over the beach. */
const palmOf = (r: Region, shore: boolean, dice: number) => (r.cc === 'us' && (r.dry > 0.3 || (r.dry > 0 && r.dry < 0.2)) ? (dice < 0.85 ? TREE.fan : TREE.palm) : shore && !r.europe && r.dry > 0 && r.dry < 0.6 && dice < 0.75 ? TREE.coco : TREE.palm);
const palmSize = (r: Region, kind: number, dice: number) => (kind === TREE.fan ? (r.dry > 0.3 ? 0.78 + dice * 0.52 : 0.4 + dice * 0.22) : (r.europe || (r.dry > 0.6 && r.cc !== 'us') || r.dry === 0 ? 0.55 : 0.8) + dice * 0.4);
/** How thick a trunk is, for whoever rides into it. */
export const trunkOf = (kind: number, size: number) => (kind === TREE.fir || kind === TREE.tall ? 0.17 * size : 0.2);
const word = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };

/** Everything that stands along the streets. */
export function furnish(lines: Line[], g: Ground, mask: Mask, names: Names, region: Region, x0: number, z0: number, seed: number, floor: Surf, occupied: Occupied, held: Taken, photo: Photo | null = null, /** Whether there is tar at a point where lawn or a pavement should be. */ tar: (x: number, z: number, lawn: boolean) => boolean = () => false, /** All trees are known, so none is made up here. */ known = false): Props {
  const out: Props = { trees: [], cars: [], lamps: [], signals: [], things: [], posts: [], corners: [] };
  // A map line can end at the crossing. Its stop bar belongs to the
  // light on the continuation, across the junction.
  const bars = new Map<string, Spot[]>(), key = (q: Spot) => Math.round(q.x) + '/' + Math.round(q.z);
  for (const l of lines) for (const c of l.cross) if (c.bars) {
    const q = spot(l, c.s), at = key(q);
    q.dx *= c.bars; q.dz *= c.bars;
    const list = bars.get(at);
    if (list) list.push(q); else bars.set(at, [q]);
  }
  const continued = (l: Line, c: Cross, dir: number) => {
    if ((dir > 0 ? c.s : l.len - c.s) >= 1) return false;
    const q = spot(l, c.s);
    return bars.get(key(q))?.some(b => dir * (q.dx * b.dx + q.dz * b.dz) > .95);
  };
  const inside = (q: Spot) => q.x >= 0 && q.z >= 0 && q.x < g.size && q.z < g.size && !(mask.at(q.x, q.z) & HOUSE);
  const put = (list: number[], q: Spot, ...more: number[]) => list.push(q.x + x0, g.height(q.x, q.z) + RISE.walk, q.z + z0, ...more);
  const post = (q: Spot, r: number, h: number) => out.posts.push(q.x + x0, q.z + z0, r, h);
  const near = (l: Line, s: number, pad: number) => l.cross.some((c) => Math.abs(c.s - s) < c.half + pad);
  const drive = region.left ? -1 : 1;
  // Where a bend takes the spot, try a little farther along the same kerb.
  const foot = (l: Line, s: number, off: number, light = 0, /** It may stand beyond the end of the street. */ over = false) => {
    for (const d of light ? [0, light, 2 * light, 3 * light] : [0, 2, -2, 4, -4]) {
      const at = s + d, q = spot(l, at, off);
      if ((!over && (at < 0 || at > l.len)) || !inside(q) || (!light && (near(l, at, 2) || mask.at(q.x, q.z) & DRIVE)) || held(l, at, off, light ? 0.2 : 0.3, light ? 1 : 0)) {
        if (!d) return;
        continue;
      }
      if (!occupied(q.x, q.z, 0.17) && !tar(q.x, q.z, false)) return { q, at };
    }
  };
  /** Whether one of these places beside the street is within pad metres along it, on this side. */
  const by = (l: Line, at: [number, number][], side: number, s: number, pad: number) => at.some(([x, z]) => { const [a, off] = beside(l, x, z); return off * side > 0 && off * side < l.half + 9 && Math.abs(a - s) < pad; });
  const narrow = (l: Line, side: number, s: number) => l.main?.narrow && by(l, l.main.narrow, side, s, 23);
  /** Hydrants, bins, benches and so on, in the strip along the kerb. Where people live there are few, between shops and offices many. */
  const furniture = (l: Line, side: number, taken: number[], r: (k: number, s: number) => number, hydrants?: number[]) => {
    if (l.walk < 1.6) return;
    // Behind the snow that lies at the kerb.
    const back = region.snow && l.walk > 3 ? 0.45 : 0;
    for (let s = 4 + r(20 + side, 1) * 4; s < l.len - 4; s += 5.2) {
      const p = r(22 + side, s), at = (off: number) => spot(l, s, side * off), q = at(l.half + 0.62 + back);
      if (narrow(l, side, s) || near(l, s, 5.5) || (l.main && by(l, l.main.stops, side, s, 4.2)) || !inside(q) || [-1, 0, 1].some((e) => held(l, s + e, side * (l.half + 0.75), 0.5)) || taken.some((t) => Math.abs(t - s) < 2) || mask.at(q.x, q.z) & (HOUSE | WATER)) continue;
      const reach = l.half + l.walk + 2, w = at(reach), town = (mask.at(w.x, w.z) & BLOCK) !== 0, k = town ? 1 : 0.22, street = yawOf(q.dz * side, -q.dx * side);
      const add = (t: { id: number; r: number; h: number }, o: Spot, turn: number, long = 0) => {
        // The feet of a rack or bench can reach past the kerb on a bend.
        for (const e of long ? [-long, 0, long] : [0]) {
          const x = o.x + o.dx * e, z = o.z + o.dz * e;
          if (mask.at(x, z) & (HOUSE | WATER) || occupied(x, z, t.r) || tar(x, z, false)) return;
        }
        put(out.things, o, turn, t.id, r(24 + side, s));
        if (t === THING.hydrant) hydrants?.push(s);
        for (let e = -long; e <= long + 0.01; e += Math.max(0.45, t.r)) post({ ...o, x: o.x + o.dx * e, z: o.z + o.dz * e }, t.r, t.h);
        taken.push(s);
      };
      if (p < (region.old ? 0.012 : 0.05)) add(THING.hydrant, at(l.half + 0.62), street);
      else if (p < 0.05 + 0.09 * k) add(THING.bin, q, street);
      else if (p < 0.05 + 0.17 * k && l.walk - l.verge > 2.2) add(THING.bench, at(l.half + 0.75 + back), street, 0.75);
      else if (p < 0.05 + 0.3 * k) { if (town && !l.verge) add(THING.planter, q, street); }
      else if (p < 0.05 + 0.39 * k && l.walk - l.verge > 2.8) add(THING.rack, at(l.half + 1.2 + back), street, 0.9);
      else if (p < 0.05 + 0.41 * k) add(THING.cabinet, q, street + Math.PI, 0.3);
      else if (p < 0.05 + 0.47 * k && region.old) for (let e = -2; e <= 2; e += 1.3) { const b = spot(l, s + e, side * (l.half + 0.35)); if (!inside(b) || occupied(b.x, b.z, THING.bollard.r) || tar(b.x, b.z, false)) continue; put(out.things, b, street, THING.bollard.id, 0.5); post(b, THING.bollard.r, THING.bollard.h); }
      else if (p < 0.05 + 0.54 * k && town && !region.snow && l.walk - l.verge > 3.4 && !(mask.at(at(reach - 1.7).x, at(reach - 1.7).z) & HOUSE)) add(THING.cafe, at(l.half + l.walk - 0.95), street + 1.57 * Math.round(p * 97), 0.4);
    }
  };

  lines.forEach((l, n) => {
    if (l.rank < 2 || l.rank > 5) return;
    const r = (k: number, s: number) => hash(seed + n * 131 + k, Math.round(s * 10));
    const { gap, town, shore } = canyon(l, mask), old = region.old, mid = spot(l, l.len / 2);
    // Cars park where there is room beside the houses. Nobody parks at the kerb in the lanes of an old town, in Japan, or on a road that passes homes at a distance; and before homes with drives there are few.
    const few = region.cc === 'jp' ? 0.04 : town > 0.35 ? 0.6 : old ? 0.5 : 0.17, lane = gap < (old ? 13.5 : 11) || (!old && l.rank > 2 && town < 0.3 && gap > 36);
    // On a highway only the surveyed, built-up part through town gets kerb parking.
    const main = l.rank === 5 && l.half >= 8 && !l.oneway && !l.ramp && !l.lay && (!l.pass || l.section?.turns) && l.main;
    let from = Infinity, to = -Infinity;
    if (main) for (const [x, z] of main.stops) {
      const [s, d] = beside(l, x, z);
      if (s > 0 && s < l.len && Math.abs(d) < l.half + 9) { from = Math.min(from, s); to = Math.max(to, s); }
    }
    const before = out.cars.length, kerb = l.half - (main ? 1.2 : 1.05);
    const park = (side: number, hydrants?: number[]) => {
      if (l.bike?.[+(side > 0)]) return;
      if ((l.rank > 4 && !main) || l.half < 3.3 || lane) return;
      if (!main && (r(1 + side, 0) < (l.rank === 2 ? 0.12 : 0.4) || (old && gap < 17 && side === (r(31, 0) < 0.5 ? 1 : -1)))) return;
      if (l.pass?.some((off) => side * off > l.half - 3.4)) return;
      // The two sides have nothing to do with each other: other cars, in other places.
      for (let s = 8 + r(15 + side, 1) * 3; s < l.len - 6; s += main ? 6.2 + r(33 + side, s) * 0.8 : 6.3) {
        if (r(3 + side, s) > (main ? 0.7 : few) || near(l, s, main ? 12 : 9)) continue;
        if (main && (s < from || s > to || by(l, main.stops, side, s, 16))) continue;
        const off = side * kerb, q = spot(l, s, off);
        // On a narrow two-way approach leave room for both traffic lanes.
        if (!l.oneway && l.half < 5 && g.junctions?.some((p) => (q.x - p.x) ** 2 + (q.z - p.y) ** 2 < 120 ** 2)) continue;
        if (!inside(q) || [-2, 0, 2].some((e) => held(l, s + e, off, 0.9, 0))) continue;
        if (main) {
          // Leave 4.6 m clear even beyond the bumper of a pickup. The next tile places its own hydrants.
          if (hydrants?.some((at) => Math.abs(at - s) < 7.6) || Math.min(q.x, q.z, g.size - q.x, g.size - q.z) < 8) continue;
          if ([-3, -1.5, 0, 1.5, 3].some((e) => { const a = spot(l, s + e, side * (l.half + 0.4)); return mask.at(a.x, a.z) & DRIVE; })) continue;
          // A coach cuts across the inside of a bend. Leave the kerb clear through the turn.
          if ([-9, -3, 3, 9].some((e) => { const a = spot(l, s + e, off); return Math.abs((a.x - q.x) * q.dz - (a.z - q.z) * q.dx) > 0.1; })) continue;
        }
        if (l.piers?.some((p) => Math.abs(p.s - s) < 5 && side * p.off > l.half - 3.4)) continue;
        // The car is straight even where the kerb turns.
        if ([-2.8, -1.4, 0, 1.4, 2.8].some((e) => occupied(q.x + q.dx * e, q.z + q.dz * e, 1.2, 2, l))) continue;
        const ahead = side === drive || l.oneway ? 1 : -1, yaw = yawOf(q.dx * ahead, q.dz * ahead);
        const [y, pitch, lean] = g.stand(q.x, q.z, q.dx * ahead, q.dz * ahead);
        out.cars.push(q.x + x0, y + RISE.road, q.z + z0, yaw + (r(51 + side, s) - 0.5) * 0.05, pitch, r(61 + side, s), lean);
      }
    };
    // A street without pavements only gets the lights where it meets the main street.
    if (!l.walk && !l.cross.some((c) => { const m = lines[c.other].main; return m && lit(m, spot(l, c.s)); })) return;
    // A street has trees or it has none, along all of its length, and they are of one kind. So its name decides. Between fronts that stand close there is no room for any.
    const name = names.at(mid.x, mid.z, mid.dx, mid.dz), same = name ? word(name) : seed + n, dice = (k: number) => hash(same, k);
    const lined = dice(41) < (gap < 15 ? 0 : gap < 18 ? 0.22 : gap < 24 ? 0.6 : 0.88) * region.trees * (1 - region.dry * 0.35), thin = region.cc === 'us' && region.dry > 0.3;
    for (const side of l.walk ? [-1, 1] : []) {
      const taken: number[] = [], sea = shore[side < 0 ? 0 : 1] && region.palm > 0.1, palms = gap >= 18 && dice(42) < (sea ? 0.9 : region.palm * (l.rank > 2 ? 0.8 : 0.4)), kind = palms ? palmOf(region, sea, dice(43)) : TREE.leaf, step = palms ? 9.5 + dice(44) * 4 : photo ? 8.5 : 8 + dice(44) * 3.5;
      if (!known && l.walk > 1.5 && (photo ? gap > 10 : lined || palms) && !(!photo && gap < 18 && side === (dice(45) < 0.5 ? 1 : -1))) for (let s = 5 + r(7, side) * (palms ? 2 : 6); s < l.len - 3; s += step + (photo && !palms ? r(8 + side, s) * 4 : 0)) {
        // The heads of palms are too small for the photo.
        const off = l.half + (l.verge ? l.verge / 2 + 0.1 : 0.95), q = spot(l, s, side * off), crown = photo ? photo.wooded(q.x, q.z, 4) : 0;
        if ((palms ? r(10 + side, s) > (thin && crown > 0.6 ? 0.4 : 0.92) : photo ? crown < 0.35 : r(10 + side, s) > 0.92) || near(l, s, 6) || held(l, s, side * off, 0.6) || tar(q.x, q.z, l.verge > 0)) continue;
        const room = [1.4, 2.6, 3.8, 5].findIndex((d) => mask.at(q.x - q.dz * side * d, q.z + q.dx * side * d) & HOUSE), wall = !room, size = palms ? palmSize(region, kind, dice(46) * 0.6 + r(12, s) * 0.4) : room === 1 ? 0.8 + r(12, s) * 0.3 : crown > 0.8 && room !== 2 ? 1.5 + r(12, s) * 0.7 : room === 2 ? 1 + r(12, s) * 0.45 : 1.15 + r(12, s) * 0.7;
        if (!inside(q) || wall || mask.at(q.x, q.z) & (HOUSE | WATER | DRIVE)) continue;
        put(out.trees, q, size, kind, r(14, s) * 6.28);
        post(q, 0.2, 9);
        taken.push(s);
        if (l.verge) continue;
        // The square of soil that a street tree grows in.
        const e = Math.min(0.75, l.walk * 0.32), a = { x: q.x - q.dx * e - q.dz * e, z: q.z - q.dz * e + q.dx * e }, b = { x: q.x + q.dx * e - q.dz * e, z: q.z + q.dz * e + q.dx * e };
        for (const [k, rgb, kind, up] of [[1, 0x77746d, PLAIN, 0.012], [0.86, 0x6b5642, DIRT, 0.016]]) {
          const f = (p: { x: number; z: number }) => [q.x + (p.x - q.x) * k, q.z + (p.z - q.z) * k];
          g.path(floor, [...f(a), ...f(b), ...f({ x: 2 * q.x - a.x, z: 2 * q.z - a.z }), ...f({ x: 2 * q.x - b.x, z: 2 * q.z - b.z })], rgb, kind, RISE.walk + up, q, true);
        }
      }
      // The city itself draws the lanterns of its main street, one every seventeen metres and a tall one after each corner. It finds them by the height of the post.
      if (l.main) for (let s = 6, corner = true; s < l.len - 2;) {
        const lamp = narrow(l, side, s) || near(l, s, 4.5) || by(l, l.main.stops, side, s, 3.6) || by(l, l.main.trunks, side, s, 2) ? undefined : foot(l, s, side * (l.half + 0.55));
        if (!lamp) { corner ||= l.cross.some((c) => Math.abs(c.s - s) < c.half + 4.5 && lines[c.other].rank > 1 && !lines[c.other].main); s += 1; continue; }
        post(lamp.q, 0.13, corner ? LANTERN.tall : LANTERN.low);
        taken.push(lamp.at);
        corner = false; s = lamp.at + 17;
      }
      else for (let s = 12 + (side > 0 ? 17 : 0); s < l.len; s += 34) {
        // Those of the main street light its corners.
        if (l.cross.some((c) => lines[c.other].main && Math.abs(c.s - s) < 26)) continue;
        const lamp = foot(l, s, side * (l.half + 0.45));
        if (!lamp) continue;
        const { q, at } = lamp;
        put(out.lamps, q, yawOf(q.dz * side, -q.dx * side), 0);
        post(q, 0.17, 9);
        taken.push(at);
      }
      const hydrants: number[] | undefined = main ? [] : undefined;
      furniture(l, side, taken, r, hydrants);
      park(side, hydrants);
    }
    // Where cars occupy the outer strip, keep even a passing coach inside the dashes.
    if (main && !l.pass && out.cars.length > before) {
      const pass = l.half / 2 - 1.5;
      l.pass = [-pass, pass];
    }
    for (const [i, c] of l.cross.entries()) {
      const o = lines[c.other], main = l.main ?? o.main;
      if (main ? lit(main, spot(l, c.s)) : Math.min(l.rank, o.rank) >= 3 || (Math.max(l.rank, o.rank) >= 4 && hash(seed, Math.min(n, c.other), Math.max(n, c.other)) < 0.5)) for (const dir of l.oneway ? [1] : [1, -1]) {
        // Beyond the crossing, or beside the stop line. Where people drive on the left and it stands beside the line, there is a second one beyond.
        const wait = c.half + (striped(l, i, -dir, held) || continued(l, c, dir) ? 5.65 : 1), side = dir * drive * (l.half + 0.7), { light } = region.street;
        for (const far of light !== 'post' ? [true] : region.left ? [false, true] : [false]) {
          const s = c.s + dir * (far ? c.half + 1.6 : -wait - 0.2);
          // A street that ends at the main street has its light on the far side of that.
          const past = s < 0 || s > l.len, ends = past && far && !!o.main && !lines.some((p) => p !== l && p !== o && p.rank > 1 && p.cross.some((k) => { const q = spot(p, k.s), a = spot(l, c.s); return lines[k.other] === o && Math.hypot(q.x - a.x, q.z - a.z) < 8; }));
          if (past && !ends) continue;
          const offset = narrow(l, Math.sign(side), s) ? side + Math.sign(side) * 2.8 : side;
          const signal = foot(l, s, offset, far ? dir : -dir, ends);
          if (!signal) continue;
          const { q, at } = signal;
          put(out.signals, q, yawOf(-q.dx * dir, -q.dz * dir), Math.abs(at - c.s) * (far ? 1 : -1) + wait);
          post(q, 0.13, 9);
        }
      }
    }
  });
  // Either street can have the sidewalk for a post. The rider gets both names even without one.
  lines.forEach((l, n) => {
    if (l.rank < 2 || l.rank > 5) return;
    for (const c of l.cross) {
      const o = lines[c.other], a = spot(l, c.s);
      if (a.x < 0 || a.z < 0 || a.x >= g.size || a.z >= g.size) continue;
      // At a fork only the main arm may have been kept on the other street.
      const t = o.cross.find(k => {
        if (k.other !== n) return false;
        const q = spot(o, k.s);
        return Math.hypot(q.x - a.x, q.z - a.z) < 3;
      });
      if (t && n > c.other) continue;
      const s = t?.s ?? beside(o, a.x, a.z)[0], b = spot(o, s);
      const an = names.at(a.x, a.z, a.dx, a.dz), bn = names.at(b.x, b.z, b.dx, b.dz);
      if (!an || !bn || an === bn) continue;
      // Where the name changes across the street, use one centre and one post.
      // Otherwise tiny differences in position make the two names trade places.
      const at = out.corners.find(k => (k.x - x0 - a.x) ** 2 + (k.z - z0 - a.z) ** 2 < 9);
      if (at && out.corners.some(k => k.x === at.x && k.z === at.z && ((k.a === an && k.b === bn) || (k.a === bn && k.b === an)))) continue;
      const x = at?.x ?? a.x + x0, z = at?.z ?? a.z + z0, reach = at?.reach ?? Math.min(16, Math.hypot(l.half, c.half) + 2);
      out.corners.push({ x, z, reach, px: x, pz: z, y: 0, noPost: !!at, a: an, b: bn, ax: a.dx, az: a.dz, bx: b.dx, bz: b.dz, plates: [] });
    }
  });
  return out;
}

/** Try the sidewalks of each street after the lamps and trees are in place. */
export function namePosts(out: Props, plan: Plan, g: Ground, mask: Mask, region: Region, x0: number, z0: number, taken: Taken, posts: Posts, under: (x: number, z: number) => boolean) {
  const free = (x: number, z: number) => {
    // A road in the next tile can reach seven metres past its centre line.
    if (Math.min(x, z, g.size - x, g.size - z) < 7.6 || mask.at(x, z) & (HOUSE | DRIVE | WATER) || under(x, z) || posts.hit(x, z, 1.35)) return false;
    return !about(mask, x, z, 1.3, HOUSE | DRIVE | WATER) && belongs(plan, x, z) && !ROUND.some(([a, b]) => plan.roads.holds(x + a * 0.5, z + b * 0.5));
  };
  next: for (const c of out.corners) {
    const feet: number[][] = [], x = c.x - x0, z = c.z - z0;
    standing(c, region.street.plate, (px, pz, h) => feet.push([px - c.x, pz - c.z, h]));
    if (!feet.length) continue;
    // At a bend or a change of width, follow the actual kerb past the crossing.
    const arms = new Set(plan.roads.at([x, z]).map(([p]) => p.of));
    for (const l of arms) if (l.walk >= 0.9) for (const [i, k] of l.cross.entries()) {
      const a = spot(l, k.s);
      if (Math.hypot(a.x - x, a.z - z) > 2 || Math.max(Math.abs(a.dx * c.ax + a.dz * c.az), Math.abs(a.dx * c.bx + a.dz * c.bz)) < 0.94) continue;
      for (const extra of [2.8, 5.2, 6.8]) for (const dir of [1, -1]) for (const side of [-1, 1]) {
        const s = k.s + dir * (k.half + extra), off = side * (l.half + 0.6);
        if (s < 0 || s > l.len || (extra < 5 && striped(l, i, dir, taken)) || taken(l, s, off, 0.5)) continue;
        if (l.verge && !taken(l, s - dir * 1.4, off, 0.3, 1, true)) continue;
        const q = spot(l, s, off);
        if (!feet.every(([dx, dz]) => free(q.x + dx, q.z + dz))) continue;
        c.px = q.x + x0; c.pz = q.z + z0; c.y = g.height(q.x, q.z) + RISE.walk;
        for (const [dx, dz, h] of feet) { out.posts.push(c.px + dx, c.pz + dz, 0.06, h); posts.add(q.x + dx, q.z + dz, 0.06); }
        continue next;
      }
    }
    c.noPost = true;
  }
}

type Paved = ((x: number, z: number) => boolean) | null;
/** Keeps trunks apart by as much as their crowns need. */
class Spread {
  private cells = new Map<number, number[]>();
  free(x: number, z: number, r: number): boolean {
    const i = Math.floor(x / 8), j = Math.floor(z / 8);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const c = this.cells.get(a * 4096 + b); if (c) for (let k = 0; k < c.length; k += 3) if ((c[k] - x) ** 2 + (c[k + 1] - z) ** 2 < (r + c[k + 2]) ** 2) return false; }
    return true;
  }
  add(x: number, z: number, r: number) { const k = Math.floor(x / 8) * 4096 + Math.floor(z / 8), c = this.cells.get(k); if (c) c.push(x, z, r); else this.cells.set(k, [x, z, r]); }
}
const ROUND = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [Math.cos(q * 0.785), Math.sin(q * 0.785)]);
const about = (mask: Mask, x: number, z: number, r: number, bits: number) => ROUND.some(([a, b]) => mask.at(x + a * r, z + b * r) & bits);
/** Where umbrella pines and cypresses grow instead of firs. */
const southern = (r: Region) => r.europe && r.hip >= 0.7 && r.conifer < 0.1;
/** A conifer that suits its place. Beside streets and homes and deep in a wood it has a bare trunk, in the open it is green down to the grass. */
function firFor(mask: Mask, region: Region, x: number, z: number, size: number, deep: boolean, dice: number): [number, number] {
  if (southern(region)) return dice < 0.5 ? [TREE.pine, 0.95 + dice * 0.9] : [TREE.cypress, 0.5 + dice * 0.65];
  if (deep ? dice < 0.8 : [0.8, 1.6, 2.4, 3.2].some((r) => about(mask, x, z, size * r, ROAD | HOUSE))) return [TREE.tall, Math.max(1.15, size)];
  return [TREE.fir, size];
}
/** Palms at the beach stand in the sand, in small groups. */
function beachPalms(g: Ground, mask: Mask, region: Region, out: number[], x0: number, z0: number, seed: number, paved: Paved, fence: Spread) {
  if (region.palm < 0.2) return;
  for (let j = 0; j * 13 < g.size; j++) for (let i = 0; i * 13 < g.size; i++) {
    const x = (i + 0.5) * 13, z = (j + 0.5) * 13;
    if (hash(seed + 21, i, j) > 0.42 || mask.at(x, z) & (ROAD | HOUSE | WATER | WOOD) || !about(mask, x, z, 75, WATER) || about(mask, x, z, 13, WATER) || !(about(mask, x, z, 14, ROAD) || about(mask, x, z, 26, ROAD))) continue;
    for (let k = 0, n = 1 + Math.floor(hash(seed + 22, i, j) * 3); k < n; k++) {
      const r = (q: number) => hash(seed + 23 + q, i * 8 + k, j), px = x + (r(1) - 0.5) * 9, pz = z + (r(2) - 0.5) * 9, kind = palmOf(region, true, r(3));
      if (px < 0 || pz < 0 || px >= g.size || pz >= g.size || mask.at(px, pz) & (ROAD | HOUSE | WATER) || about(mask, px, pz, 1.6, ROAD | HOUSE | WATER) || paved?.(px, pz) || !fence.free(px, pz, 0.55)) continue;
      out.push(px + x0, g.height(px, pz), pz + z0, palmSize(region, kind, r(4)), kind, r(5) * 6.28);
    }
  }
}

/** Trees where the photo shows them. All of those that can be seen from a street, and as many of the others as can be drawn. */
function plantSeen(g: Ground, mask: Mask, region: Region, out: number[], x0: number, z0: number, seed: number, photo: Photo, paved: Paved, soil: Surf | null, fence: Spread) {
  const step = 5.6, most = 9000, n = Math.floor(g.size / step), close: number[] = [], rest: number[] = [], fir = region.conifer > 0.3, spread = new Spread();
  const road = (x: number, z: number) => [9, 20, 34].some((r) => about(mask, x, z, r, ROAD));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let x = (i + 0.1 + hash(seed, i, j) * 0.8) * step, z = (j + 0.1 + hash(seed + 1, i, j) * 0.8) * step, pit = false;
    if (photo.wooded(x, z, 3) < 0.45) continue;
    // A crown reaches over the pavement, a drive or a roof, its trunk stands beside it.
    const clear = (px: number, pz: number) => !(mask.at(px, pz) & (ROAD | HOUSE | WATER)) && fence.free(px, pz, 0.55) && ![[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].some(([a, b]) => mask.at(px + a, pz + b) & (ROAD | HOUSE | WATER)), free = (px: number, pz: number) => clear(px, pz) && !paved?.(px, pz);
    // Between houses and streets stand street trees. Those are planted along the curb, where the photo shows them too.
    let town = 0;
    for (const r of [5, 9, 14]) for (const [a, b] of ROUND) if (mask.at(x + a * r, z + b * r) & (ROAD | HOUSE)) town++;
    if (town > 13 && about(mask, x, z, 4, ROAD)) continue;
    if (!free(x, z)) {
      const to = [3.6, 5.4].flatMap((r) => ROUND.map(([a, b]) => [x + a * r, z + b * r])).find(([a, b]) => free(a, b) && photo.wooded(a, b, 2) > 0.5);
      // On a wide paved square or in a car park it has a pit of its own.
      if (to) [x, z] = to; else if (clear(x, z) && !about(mask, x, z, 7, HOUSE | ROAD) && ROUND.every(([a, b]) => paved?.(x + a * 4, z + b * 4))) pit = true; else continue;
    }
    if (!spread.free(x, z, 0.5)) continue; // not even the smallest one fits
    const r = (q: number) => hash(seed + q, Math.round(x * 10), Math.round(z * 10)), deep = photo.wooded(x, z, 9), dark = photo.shade(x, z), chance = town > 11 && deep < 0.8 ? 0 : fir ? (dark < 52 ? 0.8 : dark < 70 ? 0.55 : 0.2) : region.conifer * (dark < 45 ? 1.6 : 0.6);
    // Where the crowns close there stand grown trees, and few in the open.
    let kind = r(3) < region.palm * (deep > 0.6 ? 0.08 : 0.3) && region.palm > 0.15 ? palmOf(region, false, r(7)) : !pit && r(4) < chance ? TREE.fir : TREE.leaf, size = kind === TREE.fir ? (fir ? 1.35 : 0.9) + deep * (fir ? 0.8 : 0.4) + r(5) * 0.6 : kind ? palmSize(region, kind, r(5)) : 0.85 + deep * 0.75 + r(5) * 0.6;
    if (kind === TREE.fir) [kind, size] = firFor(mask, region, x, z, size, deep > 0.8 && town < 6, r(8));
    const own = kind === TREE.leaf ? size * 1.35 : kind === TREE.fir || kind === TREE.tall ? size * 1.02 : 1.6;
    if (!spread.free(x, z, own)) continue;
    spread.add(x, z, own);
    if (pit && soil) g.drape(soil, ROUND.flatMap(([a, b]) => [x + a * 1.15, z + b * 1.15]), 0x5b4937, DIRT, 0.021);
    (road(x, z) ? close : rest).push(x, z, size, kind);
  }
  const room = Math.max(0, most - close.length / 4), keep = Math.min(1, room / Math.max(1, rest.length / 4)), thin = Math.min(1, most / Math.max(1, close.length / 4));
  for (const [list, share] of [[close, thin], [rest, keep]] as const) for (let k = 0; k < list.length; k += 4) {
    const x = list[k], z = list[k + 1], r = (q: number) => hash(seed + q, Math.round(x * 10), Math.round(z * 10));
    if (r(2) <= share) out.push(x + x0, g.height(x, z), z + z0, list[k + 2], list[k + 3], r(6) * 6.28);
  }
}
/** Trees everywhere but in the rows along the streets. paved: where nothing grows without a pit; soil: takes the pits. */
export function plant(g: Ground, mask: Mask, region: Region, out: number[], x0: number, z0: number, seed: number, photo: Photo | null = null, paved: Paved = null, soil: Surf | null = null, fences: number[] = []) {
  // A panel is at most 2.4 m long. Five points keep the trunk half a metre away.
  const fence = new Spread();
  for (let i = 0; i < fences.length; i += 4) for (let t = 0; t <= 1; t += 0.25) fence.add(fences[i] * (1 - t) + fences[i + 2] * t, fences[i + 1] * (1 - t) + fences[i + 3] * t, 0);
  beachPalms(g, mask, region, out, x0, z0, seed, paved, fence);
  if (photo) { plantSeen(g, mask, region, out, x0, z0, seed, photo, paved, soil, fence); return; }
  const step = 7.5, most = 9000, n = Math.ceil(g.size / step);
  const chance = (m: number) => (!(m & (WOOD | LAWN | YARD)) || m & (ROAD | HOUSE | WATER) ? 0 : (m & WOOD ? 0.75 : m & YARD ? 0.13 * (1 - region.dry) : 0.085) * region.trees);
  // A tile full of forest has room for more trees than can be drawn. Then they stand thinner, but everywhere.
  let all = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) all += chance(mask.at((i + 0.5) * step, (j + 0.5) * step));
  const keep = Math.min(1, most / Math.max(1, all)), wide = Math.min(1.7, keep ** -0.42); // fewer trees need wider crowns to close the wood
  for (let j = 0; j * step < g.size; j++) for (let i = 0; i * step < g.size; i++) {
    const x = (i + hash(seed, i, j)) * step, z = (j + hash(seed + 1, i, j)) * step, m = mask.at(x, z);
    if (hash(seed + 2, i, j) >= chance(m) * keep || !fence.free(x, z, 0.55)) continue;
    if ((mask.at(x + 2, z) | mask.at(x - 2, z) | mask.at(x, z + 2) | mask.at(x, z - 2)) & (HOUSE | ROAD)) continue;
    const r = hash(seed + 3, i, j), q = hash(seed + 6, i, j), wood = (m & WOOD) !== 0;
    let size = ((wood ? 0.95 : 0.7) + hash(seed + 4, i, j) * 0.65) * (wood ? wide : 1), kind = r < region.palm * (wood ? 0.1 : 0.45) ? palmOf(region, about(mask, x, z, 60, WATER), q) : r > 1 - (southern(region) ? 0.25 : region.conifer) ? TREE.fir : TREE.leaf;
    if (kind === TREE.fir) [kind, size] = firFor(mask, region, x, z, size * 1.15, wood && !about(mask, x, z, 12, ROAD), q); else if (kind) size = palmSize(region, kind, q);
    out.push(x + x0, g.height(x, z), z + z0, size, kind, hash(seed + 5, i, j) * 6.28);
  }
}
