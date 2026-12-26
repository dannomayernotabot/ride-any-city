import { clamp, mix, smooth } from '../shared/geo';
import type { Frame, Ground, Surf } from './geom';
import { type Line, spot } from './streets';

const LEVEL = 0.005;

/** Metres of street draining to each point, sampled at equal intervals. A hollow takes
 * water from both sides. Neither it nor a level stretch passes that water on. */
export function gather(heights: number[], step: number) {
  // An end on the map need not be the bottom of a hill.
  const water = heights.map((_, i) => ({ metres: 0, pool: i > 0 && i + 1 < heights.length ? 1 : 0 }));
  for (const way of [1, -1]) {
    let run = 0;
    for (let i = way > 0 ? 0 : heights.length - 1; i + way >= 0 && i + way < heights.length; i += way) {
      if (heights[i] - heights[i + way] > step * LEVEL) {
        water[i].pool = 0;
        run += step;
        water[i + way].metres += run;
      } else run = 0;
    }
  }
  return water;
}

export interface Point {
  y: number; metres: number; pool: number; ways: number;
  down: { to: Point; length: number; grade: number }[];
}
interface Sample { s: number; point: Point }

/** Sample between crossings, so all the streets at a junction share one height and one count. */
export function drainage(lines: Line[], height: (x: number, z: number) => number) {
  const profiles = new Map<Line, Sample[]>(), points: Point[] = [];
  const joins = new Map<number, { x: number; z: number; crossing: boolean; point: Point }[]>();
  function at(l: Line, s: number, join: boolean) {
    const { x, z } = spot(l, s), key = Math.floor(x / 2) * 8192 + Math.floor(z / 2);
    // A crossing can fall just past the mapped end. Straight pieces without
    // a crossing must actually share their end, not just come close.
    const crossing = join && l.cross.some(c => Math.abs(c.s - s) < 1.5);
    if (join) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const near = joins.get(key + i * 8192 + j);
      if (near) for (const q of near) if (Math.hypot(q.x - x, q.z - z) < (crossing && q.crossing ? 1.5 : .01)) return q.point;
    }
    const point: Point = { y: height(x, z), metres: 0, pool: 0, ways: 0, down: [] };
    points.push(point);
    if (join) {
      const cell = joins.get(key) ?? [];
      cell.push({ x, z, crossing, point }); joins.set(key, cell);
    }
    return point;
  }
  for (const l of lines) {
    if (!l.len || l.rank < 2 || l.rank > 5 || l.dirt || l.lay) continue;
    const samples = [{ s: 0, point: at(l, 0, true) }];
    profiles.set(l, samples);
    for (const end of [...l.cross.map(c => c.s), l.len]) {
      const start = samples[samples.length - 1].s;
      if (end <= start || (end < l.len && (end < 1.5 || l.len - end < 1.5))) continue;
      const n = Math.ceil((end - start) / 5), length = (end - start) / n;
      for (let i = 1; i <= n; i++) {
        const s = i === n ? end : start + i * length, a = samples[samples.length - 1].point, b = at(l, s, i === n);
        samples.push({ s, point: b });
        const grade = Math.abs(a.y - b.y) / length;
        a.ways++; b.ways++;
        if (grade > LEVEL) (a.y > b.y ? a : b).down.push({ to: a.y > b.y ? b : a, length, grade });
      }
    }
  }
  // Only downhill links: even around a block, nothing can come back for a second pass.
  for (const p of points.sort((a, b) => b.y - a.y)) {
    if (!p.down.length) { p.pool = +(p.ways > 1); continue; }
    const total = p.down.reduce((sum, d) => sum + d.grade, 0);
    for (const d of p.down) d.to.metres += d.length + p.metres * (d.grade / total);
  }
  return profiles;
}

/** Crossings make the sample spacing different on each block. */
function before(samples: Sample[], s: number) {
  let lo = 0, hi = samples.length - 1;
  while (hi > lo + 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].s <= s) lo = mid; else hi = mid;
  }
  return lo;
}

/** The junction ahead of a cut kerb, and whether this arm takes water away from it. */
export function mouth(samples: Sample[], s: number, dir: number) {
  for (let i = before(samples, s) + (dir > 0 ? 1 : 0); i >= 0 && i < samples.length; i += dir) {
    const { s: at, point } = samples[i];
    if (Math.abs(at - s) > 24) break;
    if (point.ways < 3) continue;
    const arm = samples[i - dir]?.point;
    if (!arm || !point.metres || !point.down.length) return;
    const down = point.down.some(d => d.to === arm);
    if (down || arm.down.some(d => d.to === point)) return { point, down };
    return;
  }
}

/** Several discs can overlap on a hairpin. Only their outside rim is a kerb. */
function radius(l: Line, bend: number, x: number, z: number) {
  let r = l.half;
  for (let i = bend; i >= 0 && l.s[bend] - l.s[i] < 2 * l.half; i--) r = Math.min(r, Math.hypot(x - l.p[i * 2], z - l.p[i * 2 + 1]));
  for (let i = bend + 1; i < l.s.length && l.s[i] - l.s[bend] < 2 * l.half; i++) r = Math.min(r, Math.hypot(x - l.p[i * 2], z - l.p[i * 2 + 1]));
  return r / l.half;
}

/** Follow the bends once per street, before the tile cuts the gutter into triangles. */
export function runoff(g: Ground, profiles: Map<Line, Sample[]>) {
  return (road: Surf, first: number, l: Line, f: Frame, gutter: boolean, bend?: number) => {
    const water = profiles.get(l);
    if (!water || first === road.count) return;
    for (let k = first; k < road.count; k++) {
      const x = road.pos.a[k * 3], z = road.pos.a[k * 3 + 2], s = clamp((x - f.x) * f.dx + (z - f.z) * f.dz, 0, l.len);
      const i = before(water, s), a = water[i], b = water[i + 1], t = (s - a.s) / (b.s - a.s);
      let metres = mix(a.point.metres, b.point.metres, t), pool = mix(a.point.pool, b.point.pool, t);
      // The map cuts the same road at different places on neighbouring tiles. At the
      // join both read the same forty metres of hill each way, including beyond the cut.
      const edge = Math.min(x, z, g.size - x, g.size - z);
      if (g.around && edge < 24) {
        const hill = g.around, share = smooth(0, 24, edge);
        const both = gather(Array.from({ length: 17 }, (_, j) => hill(x + (j - 8) * 5 * f.dx, z + (j - 8) * 5 * f.dz)), 5)[8];
        metres = mix(both.metres, metres, share); pool = mix(both.pool, pool, share);
      }
      // Blue counts what came from uphill. Red on a gutter already says concrete,
      // green on a road is its width. At a sharp bend red measures the radius.
      const c = road.col.a, j = k * 4;
      c[j + 2] = Math.round(255 * metres / (metres + 60));
      if (gutter) c[j + 1] = Math.round(pool * 255);
      else {
        c[j + 1] = Math.round(l.half * 8);
        c[j] = Math.round(255 * (bend === undefined ? pool : radius(l, bend, x, z)));
        c[j + 3] += (l.stone ? 2 : 0) + (bend === undefined ? 0 : 4);
      }
    }
  };
}
