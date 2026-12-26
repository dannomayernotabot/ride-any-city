import { clamp, gap } from '../shared/geo';
import type { Part } from './buildings';
import type { Raw } from './facts';
import { HOUSE, type Mask, STRIP_LIGHT, WATER } from './geom';
import type { Spot, Trim } from './trim';
import type { Way } from './ways';

interface Approach { x: number; z: number; dx: number; dz: number; len: number; way: Way }

/** Nearby pieces in metres. A drive can run the whole length of a school
 * without a single vertex in front of the door. */
export function approaches(o: Raw, ways: Way[], k: number) {
  const out: Approach[] = [];
  for (const way of ways) {
    if (way.layer || way.bridge || way.tunnel || way.ramp || way.rank > 5 || way.dirt) continue;
    const p = way.p;
    for (let i = 2; i < p.length; i += 2) {
      const x = p[i - 2] * k, z = p[i - 1] * k, u = p[i] * k, v = p[i + 1] * k;
      if (Math.min(x, u) > o.x1 + 45 || Math.max(x, u) < o.x0 - 45 ||
          Math.min(z, v) > o.z1 + 45 || Math.max(z, v) < o.z0 - 45) continue;
      const len = Math.hypot(u - x, v - z);
      if (len) out.push({ x, z, dx: (u - x) / len, dz: (v - z) / len, len, way });
    }
  }
  return out;
}

function spot(p: Part, t: number): Spot {
  const { ax, az, nx, nz } = p;
  return { x: ax - nz * t, z: az + nx * t, tx: -nz, tz: nx, nx, nz };
}

function open(q: Spot, mask: Mask, depth: number, half: number) {
  for (let d = 1.5; d <= depth; d += .75) for (const t of [-half, 0, half])
    if (mask.at(q.x + q.nx * d + q.tx * t, q.z + q.nz * d + q.tz * t) & (HOUSE | WATER)) return false;
  return true;
}

/** A walk ending on the wall, then a drop-off drive, then the street.
 * A path running along a different wing must not pull the door around a corner. */
function approach(q: Spot, paths: Approach[], mask: Mask) {
  let best = 0, reach = 0, loop = 0, curb = 0, path = false;
  for (const { x, z, dx, dz, len, way } of paths) {
    const along = clamp((q.x - x) * dx + (q.z - z) * dz, 0, len);
    const u = x + dx * along - q.x, v = z + dz * along - q.z;
    const d = Math.hypot(u, v), out = u * q.nx + v * q.nz;
    if (d > 45 || out < -.6 || out < .7 * d - 1.6) continue;
    const cross = Math.abs(dx * q.nx + dz * q.nz);
    // A crossing can point at the next street just beyond the corner.
    const aligned = Math.abs(u * q.nz - v * q.nx) < 2.6;
    const walk = !way.rank && d < 4 && cross > .55 && aligned;
    const drive = way.rank === 1 && way.service !== 'parking_aisle';
    // A long driveway ending at a court points across it at the lobby.
    const court = drive && len > 10 && cross > .91 && d < 26 && aligned && (along === 0 || along === len);
    const score = (walk ? 260 : court ? 220 : drive ? 155 : !way.rank ? 95 : way.rank > 1 ? 80 : 55)
      + (drive && way.oneway ? 10 : 0) - 2 * d - 3 * (d - out);
    if (!way.rank && d < 5 && open(q, mask, out, .5)) path = true;
    if ((score <= best && (!drive || score <= loop)) || !open(q, mask, out - way.half, .5)) continue;
    if (drive && score > loop) { loop = score; curb = out - way.half; }
    if (score > best) { best = score; reach = out - way.half; }
  }
  return { score: best, reach, loop: loop && path ? loop + 20 : loop, curb };
}

type Walk = (x: number, z: number) => number;
export interface Entry { part: Part; bay: number; ground: number; reach: number }
export function publicDoor(parts: Part[], paths: Approach[], mask: Mask, top: number, walk: Walk, campus: boolean) {
  let best: Entry | null = null, drop: Entry | null = null, high = -Infinity, drive = 115;
  for (const p of parts) {
    if (!p.outer || p.len < 2.4) continue;
    for (let bay = 0; bay < p.bays; bay++) {
      if (p.engines?.some(e => e.bay === bay)) continue;
      const t = (bay + .5) * p.len / p.bays, q = spot(p, t);
      if (!open(q, mask, 3, .95)) continue;
      let ground = walk(q.x, q.z);
      for (const s of [-1, 1]) for (const d of [.1, 1.2])
        ground = Math.max(ground, walk(q.x + s * q.tx + d * q.nx, q.z + s * q.tz + d * q.nz));
      if (top - ground < 2.5) continue;
      const { score, reach, loop, curb } = approach(q, paths, mask);
      const room = Math.min(8, t, p.len - t) * 2 + (p.street ? 6 : 0) - Math.abs(.5 - t / p.len);
      // The office faces the apron unless a connected walk or drive points to another door.
      const rank = (p.engines ? Math.max(170, score) : score) + room;
      if (rank > high) {
        const lane = p.engines && (bay < p.engines[0].bay ? p.engines[0] : p.engines[p.engines.length - 1]);
        high = rank; best = { part: p, bay, ground: ground + .035, reach: lane ? Math.min(reach, lane.depth) : reach };
      }
      if (campus && loop + room > drive) { drive = loop + room; drop = { part: p, bay, ground: ground + .035, reach: curb }; }
    }
  }
  if (best) best.part.street = true;
  // Large schools can have separate doors for walkers and the bus loop.
  if (best && drop && best.part !== drop.part && high > 235) {
    const at = ({ part, bay }: Entry) => spot(part, (bay + .5) * part.len / part.bays);
    const a = at(best), b = at(drop);
    if (Math.hypot(a.x - b.x, a.z - b.z) > 20) {
      drop.part.street = true;
      drop.part.drop = { bay: drop.bay, ground: drop.ground, reach: drop.reach };
    }
  }
  return best;
}

export function canopy(trim: Trim, p: Part, bay: number, y: number, top: number, walk: Walk, mask: Mask, paths: Approach[], kind: Raw['civic']) {
  const t = (bay + .5) * p.len / p.bays, q = spot(p, t);
  const school = kind === 'school' && !p.drop, stone = kind === 'public';
  // Keep the office hood and landing inside one bay, clear of the engine lanes.
  let half = Math.min(p.engines ? 2.1 : stone ? 2.3 : school ? 3.3 : 4.4, t - .08, p.len - t - .08);
  if (half > 2.4 && (!open(q, mask, 3.3, half) || [-1, 1].some(sign => {
    const u = sign * (half - .36), x = q.x + q.tx * u + q.nx * 2.5, z = q.z + q.tz * u + q.nz * 2.5;
    return paths.some(a => a.way.rank && gap(x, z, a.x, a.z, a.x + a.dx * a.len, a.z + a.dz * a.len) < a.way.half + .4);
  }))) half = 2.3;
  const step = Math.min(half, 2.1), head = Math.min(top - .4, y + 3.18), out = half > 2.4 ? 3.15 : 1.2;
  const edge = { ...q, x: q.x + q.nx * 1.2, z: q.z + q.nz * 1.2 };
  const foot = walk(edge.x + q.nx * .42, edge.z + q.nz * .42);
  trim.box(q, -step, step, Math.min(foot, y) - .45, y, -.02, 1.2, 0xb6afa1);
  if (foot < y - .1) trim.streetSteps(edge, y, foot, 2 * step, 0xb6afa1);
  if (head > y + 2.3) {
    // Only the centre meets the wall. Leave daylight at the classroom windows.
    const join = Math.min(half, p.len / p.bays * .5);
    const paint = p.engines ? 0xa73329 : stone ? 0xc8bba3 : school ? 0xc6883d : 0x35565b;
    trim.box(q, -join, join, head, head + .4, -.08, .5, paint);
    trim.box(q, -half, half, head, head + .31, .5, out, paint);
    trim.box(q, -half, half, head + .31, head + .4, .5, out + .07, stone || school ? 0x454e51 : 0xd3c5ae);
    for (const sign of [-1, 1]) {
      const u = sign * (half - .36), j = sign * 1.22;
      if (half > 1.45) trim.box(q, j - .09, j + .09, y - .15, head, 0, .22, 0xc8bba3);
      if (out < 2) continue;
      const x = q.x + q.tx * u + q.nx * 2.5, z = q.z + q.tz * u + q.nz * 2.5;
      const base = walk(x, z);
      trim.box(q, u - .15, u + .15, base - .32, head, 2.35, 2.65, school ? 0x454e51 : 0xd3c5ae);
      trim.box(q, u - .2, u + .2, base - .32, base + .55, 2.3, 2.7, 0x616260);
      trim.box(q, u - .31, u + .31, head - .16, head, 2.2, 2.8, paint);
    }
  }
  return q;
}

export interface Engine { bay: number; wide: number; depth: number; y: number; head: number }

/** A drive straight out of the station, a forecourt between two street
 * ends, or the first lane across a clear apron. The lane can serve parking. */
export function station(parts: Part[], paths: Approach[], mask: Mask, top: number, walk: Walk) {
  let best = 0, front: Part | undefined, count = 0, doors: Engine[] = [];
  for (const p of parts) {
    if (!p.outer || p.len < 4.5) continue;
    const n = Math.min(Math.floor(p.len / 4.5), Math.max(1, Math.round(p.len / 5.35)));
    const pitch = p.len / n, wide = Math.min(4.3, pitch - 1), limit = Math.min(4, n > 2 ? n - 1 : n);
    const lanes = paths.filter(a => a.way.rank).map(({ x, z, dx, dz, len, way }) => {
      const t = (z - p.az) * p.nx - (x - p.ax) * p.nz, d = (x - p.ax) * p.nx + (z - p.az) * p.nz;
      const across = dz * p.nx - dx * p.nz, out = dx * p.nx + dz * p.nz;
      return { t, d, across, out, len, way };
    });
    // A street interrupted by a plaza has no centreline across the doors.
    const end = (edge: number, sign: number) => lanes.some(a => [0, a.len].some(s => {
      const t = (a.t + a.across * s - edge) * sign, d = a.d + a.out * s;
      return Math.abs(a.across) > .9 && t > 0 && t < 19 && d > 4 && d < 19;
    }));
    const court = end(0, -1) && end(p.len, 1);
    // Keep the end beside a footway for the office where the apron allows it.
    const walkEnd = (t: number) => {
      const q = spot(p, t);
      return paths.some(a => {
        if (a.way.rank) return false;
        const x = q.x - a.x, z = q.z - a.z, s = clamp(x * a.dx + z * a.dz, 0, a.len);
        return Math.hypot(x - a.dx * s, z - a.dz * s) < 12;
      });
    };
    const left = walkEnd(0), right = walkEnd(p.len);
    let run: Engine[] = [], scores: number[] = [];
    for (let bay = 0; bay < n; bay++) {
      const t = (bay + .5) * pitch, q = spot(p, t), y = walk(q.x, q.z), head = Math.min(top - .32, y + 4.25);
      let depth = 30, drive = false, service = false;
      for (const a of lanes) {
        const s = Math.abs(a.across) > .05 ? clamp((t - a.t) / a.across, 0, a.len) : a.out > 0 ? 0 : a.len;
        const d = a.d + a.out * s, gap = Math.abs(t - a.t - a.across * s);
        if (gap > a.way.half || d < 0 || d - a.way.half >= depth) continue;
        depth = Math.max(1, d - a.way.half);
        service = a.way.rank === 1;
        drive = service && Math.abs(a.out) > .75 && a.way.service !== 'parking_aisle';
      }
      const plaza = court && depth === 30;
      if (plaza) depth = 13;
      if (head - y < 3.55 || depth === 30 || !open(q, mask, Math.max(4, depth), wide / 2) ||
          Math.abs(walk(q.x + q.nx * depth, q.z + q.nz * depth) - y) > .16 * depth + .4) {
        run = []; scores = []; continue;
      }
      run.push({ bay, wide, depth, y, head });
      scores.push((drive ? 85 : plaza ? 65 : service ? 36 : 22) + Math.min(13, depth) - Math.abs(14 - depth) * .45);
      if (run.length > limit) { run.shift(); scores.shift(); }
      const score = Math.max(...scores) + run.length * 8 + (left && run[0].bay ? 4 : 0) + (right && bay < n - 1 ? 4 : 0);
      if (score > best) { best = score; front = p; count = n; doors = run.slice(); }
    }
  }
  if (front) { front.bays = count; front.engines = doors; }
}

/** Sectional steel leaves, a glazed strip at eye level and protection for the jambs. */
export function engines(trim: Trim, p: Part, drives: number[][], entrances: number[][], lights: number[][]) {
  const pitch = p.len / p.bays;
  for (const { bay, wide, y, head, depth } of p.engines!) {
    const q = spot(p, (bay + .5) * pitch), { x, z, nx, nz } = q, r = wide / 2, h = (head - y) / 8;
    const a = spot(p, bay * pitch), b = spot(p, (bay + 1) * pitch);
    drives.push([a.x, a.z, b.x, b.z, b.x + nx * depth, b.z + nz * depth, a.x + nx * depth, a.z + nz * depth]);
    entrances.push([x, z, x + nx * depth, z + nz * depth]);
    lights.push([x + nx, head - .2, z + nz]);
    trim.box(q, -r - .1, r + .1, y - .25, head + .08, -.04, .08, 0x2d3030);
    trim.box(q, -r, r, y + .06, head - .06, .07, .15, 0xa73329);
    for (let i = 1; i < 8; i++) trim.box(q, -r, r, y + i * h - .038, y + i * h, .14, .185, 0x692821);
    for (let i = 0; i < 4; i++) {
      const t = (i - 1.5) * r * .47, w = r * .21;
      trim.box(q, t - w, t + w, y + 3 * h + .04, y + 4 * h - .07, .15, .18, 0x233134);
      trim.box(q, t - w + .05, t + w - .05, y + 3 * h + .1, y + 4 * h - .12, .18, .19, 0x59717d);
    }
    trim.box(q, -r - .31, r + .31, head, head + .23, -.06, .4, 0xcaac8d);
    trim.box(q, -.51, .51, head - .11, head, .15, .52, 0x303637);
    const lens = (t: number, y: number): [number, number, number] => [x - nz * t + nx * .53, y, z + nx * t + nz * .53];
    trim.face(lens(-.44, head - .1), lens(.44, head - .1), lens(.44, head - .02), lens(-.44, head - .02), [nx, 0, nz], 0xffe4b0, STRIP_LIGHT);
    for (const sign of [-1, 1]) {
      const t = sign * (r + .2);
      trim.box(q, t - .11, t + .11, y - .32, head, -.06, .34, 0xbda58a);
      trim.box(q, t - .085, t + .085, y - .36, y + .91, .67, .84, 0xf3ae39);
      trim.box(q, t - .09, t + .09, y + .65, y + .76, .66, .85, 0x403735);
    }
  }
}
