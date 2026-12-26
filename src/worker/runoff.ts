import { clamp, mix, smooth } from '../shared/geo';
import type { Frame, Ground, Surf } from './geom';
import { type Line, spot } from './streets';

/** Metres of street draining to each point, sampled at equal intervals. A hollow takes
 * water from both sides. Neither it nor a level stretch passes that water on. */
export function gather(heights: number[], step: number) {
  // An end on the map need not be the bottom of a hill.
  const water = heights.map((_, i) => ({ metres: 0, pool: i > 0 && i + 1 < heights.length ? 1 : 0 }));
  for (const way of [1, -1]) {
    let run = 0;
    for (let i = way > 0 ? 0 : heights.length - 1; i + way >= 0 && i + way < heights.length; i += way) {
      if (heights[i] - heights[i + way] > step * 0.005) {
        water[i].pool = 0;
        run += step;
        water[i + way].metres += run;
      } else run = 0;
    }
  }
  return water;
}

/** Several discs can overlap on a hairpin. Only their outside rim is a kerb. */
function radius(l: Line, bend: number, x: number, z: number) {
  let r = l.half;
  for (let i = bend; i >= 0 && l.s[bend] - l.s[i] < 2 * l.half; i--) r = Math.min(r, Math.hypot(x - l.p[i * 2], z - l.p[i * 2 + 1]));
  for (let i = bend + 1; i < l.s.length && l.s[i] - l.s[bend] < 2 * l.half; i++) r = Math.min(r, Math.hypot(x - l.p[i * 2], z - l.p[i * 2 + 1]));
  return r / l.half;
}

/** Follow the bends once per street, before the tile cuts the gutter into triangles. */
export function runoff(g: Ground, snow = false) {
  const profiles = new Map<Line, ReturnType<typeof gather>>();
  return (road: Surf, first: number, l: Line, f: Frame, gutter: boolean, bend?: number) => {
    if (snow || first === road.count || !l.len) return;
    const n = Math.ceil(l.len / 5), step = l.len / n;
    let water = profiles.get(l);
    if (!water) {
      water = gather(Array.from({ length: n + 1 }, (_, i) => {
        const { x, z } = spot(l, i * step);
        return g.bare(clamp(x, 0, g.size), clamp(z, 0, g.size));
      }), step);
      profiles.set(l, water);
    }
    for (let k = first; k < road.count; k++) {
      const x = road.pos.a[k * 3], z = road.pos.a[k * 3 + 2], s = clamp(((x - f.x) * f.dx + (z - f.z) * f.dz) / step, 0, n), i = Math.min(n - 1, Math.floor(s));
      let metres = mix(water[i].metres, water[i + 1].metres, s - i), pool = mix(water[i].pool, water[i + 1].pool, s - i);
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
