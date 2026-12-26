import { COLOURS, PARKED, SPACING, paintIndex, parkedSeed } from '../shared/cars';
import { hash } from '../shared/geo';
import { inside } from './geom';
import { type Line, spot, type Spot, type Taken, yawOf } from './streets';
import { Pieces } from './ways';

/** A parking bay is this wide and this deep, in metres. */
const WIDE = 2.7, DEEP = 5.1, GAP = 0.2;
// The back corners are the first to run off the asphalt or into the next aisle.
const depths = [DEEP - 0.3, 0.4, DEEP / 2, 1.5, 3.7], across = [0.3, WIDE - 0.3, WIDE / 2];
export interface Bay { /** The middle of the bay. */ x: number; z: number; /** Which way it points, away from the lane. */ dx: number; dz: number; /** A car stands here, with this number for its kind and colour, or -1. */ car: number; yaw: number }

// A service loop comes back out towards the street. A driveway into a lot can cross the sidewalk too.
function loop(l: Line) {
  if (l.service === 'parking_aisle' || l.s.length < 4) return false;
  const a = spot(l, 0), b = spot(l, l.len);
  return a.dx * b.dx + a.dz * b.dz < -0.7;
}

// The map may put a point on either line at a crossing. For clipping, keep only
// the bends and ends, with their original distances along the line.
function bends(l: Line) {
  const { p, s } = l;
  if (s.length < 3) return l;
  const keep = [0];
  for (let i = 1; i < s.length - 1; i++) {
    const k = 2 * i, dx = p[k] - p[k - 2], dz = p[k + 1] - p[k - 1], u = p[k + 2] - p[k], v = p[k + 3] - p[k + 1];
    if (Math.abs(dx * v - dz * u) > 1e-7 || dx * u + dz * v <= 0) keep.push(i);
  }
  keep.push(s.length - 1);
  return keep.length === s.length ? l : { ...l, p: keep.flatMap((i) => [p[2 * i], p[2 * i + 1]]), s: keep.map((i) => s[i]) };
}

// The road test ignores the aisle itself, including the next leg of a turn.
// Stop each inside row where the backs of the two rows would meet.
function turns({ p, s, half }: Line) {
  const gaps: [number, number, number][] = [];
  const last = p.length - 2, end = p[0] === p[last] && p[1] === p[last + 1] ? last + 2 : last;
  for (let i = 2; i < end; i += 2) {
    const j = i === last ? 2 : i + 2, dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], u = p[j] - p[i], v = p[j + 1] - p[i + 1];
    const angle = Math.atan2(dx * v - dz * u, dx * u + dz * v);
    if (Math.abs(angle) < Math.PI / 4) continue;
    // On a hairpin the rows can overlap for most of the shorter leg.
    // Its last bay reaches at most one row depth beyond the end.
    const far = half + GAP + DEEP, shorter = Math.min(s[i / 2] - s[i / 2 - 1], s[j / 2] - s[j / 2 - 1]);
    const side = Math.sign(angle), reach = Math.min(shorter + far, far * Math.tan(Math.abs(angle) / 2));
    gaps.push([side, s[i / 2] - reach, s[i / 2] + reach]);
    if (i === last) gaps.push([side, 0, reach]);
  }
  return gaps;
}

/** Clip the walks to each strip of bays. Keep their full width at the ends too, where
 * a path can stop just short of the lane or catch only one corner of a bay. */
function walks(l: Line, paths: Line[], pieces: Pieces) {
  const gaps: [number, number, number][] = [], off = l.half + GAP, far = off + DEEP;
  let across = false, steps = false;
  for (let i = 1; i < l.s.length; i++) {
    const k = i * 2, x = l.p[k - 2], z = l.p[k - 1], u = l.p[k], v = l.p[k + 1], len = l.s[i] - l.s[i - 1];
    if (!len) continue;
    const dx = (u - x) / len, dz = (v - z) / len, near = pieces.along(x, z, u, v), middle = i > 1 && i < l.s.length - 1;
    for (let j = 0; j < near.length; j += 2) {
      const path = paths[near[j]], p = path.p, a = near[j + 1], r = path.half + 0.05;
      const ax = p[a] - x, az = p[a + 1] - z, bx = p[a + 2] - x, bz = p[a + 3] - z;
      const s = ax * dx + az * dz, t = bx * dx + bz * dz;
      if (Math.max(s, t) < -r || Math.min(s, t) > len + r) continue;
      // A walk must cross both rows between the bends. A sidewalk across the mouths alone says little.
      const c = az * dx - ax * dz, d = bz * dx - bx * dz;
      if (middle && Math.min(c, d) <= -far && Math.max(c, d) >= far) {
        const at = s + (t - s) * c / (c - d);
        if (at > DEEP && at < len - DEEP) across = true;
      }
      for (const side of [-1, 1]) {
        const nx = -dz * side, nz = dx * side;
        const hit = inside({ ax, az, bx, bz }, [nx, nz, -off, -nx, -nz, far], -r);
        if (!hit) continue;
        const lo = s + (t - s) * hit[0], hi = s + (t - s) * hit[1];
        const from = Math.max(0, Math.min(lo, hi) - r), to = Math.min(len, Math.max(lo, hi) + r);
        if (to <= from) continue;
        if (middle && path.steps) steps = true;
        gaps.push([side, l.s[i - 1] + from, l.s[i - 1] + to]);
      }
    }
  }
  if (!across) return [];
  // A driveway across the walk at entrance steps is a drop-off, including its turns.
  return steps && l.service === 'driveway' ? null : gaps;
}

/** Parking bays on both sides of the lanes in a car park, where there is open asphalt beside them. The map knows the lanes, the aerial photo the asphalt.
 * Returns the bays and the lines between them, each from the lane outwards. */
export function baysOf(lines: Line[], open: (x: number, z: number) => boolean, taken: Taken, seed: number, reserved?: (x: number, z: number) => boolean): { bays: Bay[]; marks: [number, number, number, number][] } {
  const bays: Bay[] = [], marks: [number, number, number, number][] = [], full = new Set<number>(), cell = (q: Spot) => Math.floor(q.x / 1.6) * 65536 + Math.floor(q.z / 1.6);
  let paths: Line[] = [], pieces: Pieces | undefined;
  function gapsAlong(l: Line) {
    if (!pieces) {
      paths = lines.filter((p) => !p.rank).map(bends);
      pieces = new Pieces(paths, 8, 32);
    }
    return walks(l, paths, pieces);
  }
  lines.forEach((l, n) => {
    if (l.rank !== 1 || l.dirt || l.len < 12) return;
    const simple = bends(l), gaps = loop(l) ? gapsAlong(simple) : [];
    if (!gaps) return;
    const corners = turns(simple);
    for (const side of [-1, 1]) {
      const off = (d: number) => side * (l.half + GAP + d), at = (s: number, d: number) => spot(l, s, off(d));
      const corner = (s: number, d: number) => {
        const q = at(s, d);
        return open(q.x, q.z) && !taken(l, s, off(d), 0, 1, true);
      };
      const free = (s: number) => {
        // At an entrance, check both tips of both stripes as well as the inset paving samples.
        if (gaps.length && (gaps.some(([dir, a, b]) => dir === side && s < b && s + WIDE > a) ||
          ![s, s + WIDE].every((t) => corner(t, 0) && corner(t, DEEP)))) return false;
        for (const d of depths) for (const e of across) {
          const q = at(s + e, d);
          if (full.has(cell(q)) || !open(q.x, q.z) || taken(l, s + e, off(d), 0.3, 1, true)) return false;
        }
        return true;
      };
      const row: { s: number; q: Spot }[] = [], busy = 0.25 + 0.6 * hash(seed + n, side + 5);
      const end = () => {
        let first = true;
        // Two or three free spots are a driveway or a corner, not a row to park in.
        if (row.length > 3) for (const [i, { s, q }] of row.entries()) {
          // Reserve the turn against neighbouring aisles too. Keep the bay numbers
          // so trimming the end doesn't shuffle the rest of the cars.
          for (const d of [0.4, 2, 3.4, DEEP - 0.3]) for (const e of [0.4, WIDE / 2, WIDE - 0.4]) full.add(cell(at(s + e, d)));
          if (reserved?.(q.x, q.z) || (corners.length && corners.some(([dir, a, b]) => dir === side && s < b && s + WIDE > a))) { first = true; continue; }
          const dx = -q.dz * side, dz = q.dx * side, r = hash(seed + n * 7 + side, i), nose = hash(seed + n, i * 3 + side) < 0.78 ? 1 : -1;
          bays.push({ x: q.x, z: q.z, dx, dz, car: r < busy ? hash(seed + i, n * 5 + side) : -1, yaw: yawOf(dx * nose, dz * nose) + (hash(seed + i * 3, n + side) - 0.5) * 0.06 });
          for (const e of first ? [0, WIDE] : [WIDE]) { const a = at(s + e, 0), b = at(s + e, DEEP); marks.push([a.x, a.z, b.x, b.z]); }
          first = false;
        }
        row.length = 0;
      };
      for (let s = 1; s + WIDE < l.len - 1; s += WIDE) {
        const q = at(s + WIDE / 2, DEEP / 2);
        // Neighbours share cells even on a straight row. On a bend their centres come too close.
        if (free(s) && !row.some((b) => (q.x - b.q.x) ** 2 + (q.z - b.q.z) ** 2 < 2.4 ** 2)) row.push({ s, q });
        else end();
      }
      end();
    }
  });
  return { bays, marks };
}

// Group the whites, blacks and greys as the eye sees them.
const shade = (p: number) => p < 5 ? 0 : p < 9 ? 1 : p < 13 ? 2 : p < 16 ? 3 : p < 19 ? 4 : p < 21 ? 5 : p;

/** Both curbs share one pool. On a packed block leave a space instead
 * of repeating the same car. In marked lots keep every occupied bay. */
export function mixParking(cars: number[], shares = PARKED, lot?: number) {
  const curb = lot === undefined, from = lot ?? 0, reach = curb ? SPACING : 8, cells = new Map<number, number[]>();
  const order: number[] = [];
  for (let i = from; i < cars.length; i += 7) order.push(i);
  // Draw spaces from both curbs. Fill gaps before parking nose to tail.
  if (curb) order.sort((a, b) => cars[a + 5] * 17 % 1 - cars[b + 5] * 17 % 1);
  const count = order.length;
  const hatch = shares[1] + shares[2] < shares[0] ? reach : reach * .7;
  const distance = new Float32Array(5);
  for (let n = 0; n < order.length; n++) {
    const i = order[n];
    const x = cars[i], z = cars[i + 2], seed = cars[i + 5], key = Math.floor(x / reach) * 4096 + Math.floor(z / reach);
    distance.fill(reach * reach);
    let used = 0;
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
      const row = cells.get(key + u * 4096 + v);
      if (!row) continue;
      for (let j = 0; j < row.length; j += 4) {
        const d = (x - row[j]) ** 2 + (z - row[j + 1]) ** 2, k = row[j + 2];
        if (d >= reach * reach) continue;
        distance[k] = Math.min(distance[k], d);
        // Even the two sizes of hatchback look alike side by side.
        if ((k === 1 || k === 2) && d < hatch * hatch) distance[3 - k] = Math.min(distance[3 - k], d);
        used |= 1 << row[j + 3];
      }
    }
    const far = Math.max(distance[0], distance[1], distance[2], distance[3], distance[4]);
    if (curb && far < reach * reach) { cars[i + 5] = -1; continue; }
    if (curb && n < count && distance.some(d => d < 10 * 10)) { order.push(i); continue; }
    let sum = 0, kind = 0;
    for (let k = 0; k < 5; k++) if (distance[k] === far) sum += shares[k];
    let pick = seed * sum;
    for (let k = 0; k < 5; k++) if (distance[k] === far && (pick -= shares[k]) <= 0) { kind = k; break; }
    let paint = paintIndex(seed);
    for (let j = 0; j < COLOURS.length && used & (1 << shade(paint)); j++) paint = (paint + 7) % COLOURS.length;
    cars[i + 5] = parkedSeed(kind, paint, seed);
    let row = cells.get(key);
    if (!row) cells.set(key, row = []);
    row.push(x, z, kind, shade(paint));
  }
  if (!curb) return;
  let end = from;
  for (let i = from; i < cars.length; i += 7) if (cars[i + 5] >= 0) {
    if (i !== end) cars.copyWithin(end, i, i + 7);
    end += 7;
  }
  cars.length = end;
}
