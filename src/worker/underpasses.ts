import { mix } from '../shared/geo';
import { RISE, type Road } from '../shared/types';
import { ASPHALT, CAST, COVERED, type Ground, type Mask, PAINT, ROAD, STAND, STONE, STRIP_LIGHT, type Surf, turned, WATER, without } from './geom';
import { SQUARE } from './soil';
import { face } from './spans';
import { lineOf, spot, TAR, WHITE, YELLOW } from './streets';
import type { Way } from './ways';

// In the same way as along the shore, leave a hole in the land. Keep the grid
// itself intact: both the square and the walls beside the cut follow its slope.
function dig(g: Ground, poly: number[]) {
  const x = poly.filter((_, i) => !(i % 2)), z = poly.filter((_, i) => i % 2), c = g.cell;
  for (let j = Math.floor(Math.min(...z) / c); j < Math.max(...z) / c; j++)
    for (let i = Math.floor(Math.min(...x) / c); i < Math.max(...x) / c; i++) {
      const k = j * g.n + i, a = i * c, b = j * c;
      const parts = g.dry.get(k) ?? [[a, b, a + c, b, a + c, b + c, a, b + c]];
      g.dry.set(k, parts.flatMap(p => without(p, poly)));
    }
}

// Allow for the foundations of small buildings on the plaza.
const DEPTH = 5.85, TOP = DEPTH + 0.75, WALL = .44;
type Point = [number, number, number];

/** Two ends of the same street under a pedestrian square. Only build the
 * passage when both approaches are in hand and there's room to descend. */
export function underpasses(tunnels: Way[], streets: Way[], k: number, g: Ground, soil: Mask, mask: Mask, deck: Surf, solid: number[], roads: Road[], x0: number, z0: number, yellow: boolean) {
  const cuts: number[][] = [], clear: number[][][] = [];
  for (const w of tunnels) {
    const l = lineOf(w, k), half = l.half, last = l.p.length - 2;
    if (l.len < 10 || l.len > 300 || w.ramp || l.p.some(v => v < 10 || v > g.size - 10)) continue;
    let covered = 0;
    for (let d = 2; d < l.len; d += 4) {
      const q = spot(l, d);
      if (mask.at(q.x, q.z) & WATER) { covered = 0; break; }
      if (soil.at(q.x, q.z) & SQUARE) covered += 4;
    }
    if (covered < l.len / 2) continue;
    const approach = (i: number, step: number) => {
      const x = l.p[i], z = l.p[i + 1], u = x - l.p[i + step], v = z - l.p[i + step + 1];
      for (const o of streets) if (o.rank === w.rank && !o.oneway && !o.layer) for (const j of [0, o.p.length - 2]) {
        if (Math.hypot(o.p[j] * k - x, o.p[j + 1] * k - z) > 0.6) continue;
        const a = j ? j - 2 : 2, dx = o.p[a] * k - x, dz = o.p[a + 1] * k - z, len = Math.hypot(dx, dz);
        if (len < 38 || dx * u + dz * v < 0.95 * len * Math.hypot(u, v)) continue;
        const t = Math.min(48, len - 2) / len, ax = x + t * dx, az = z + t * dz;
        if (Math.min(ax, az, g.size - ax, g.size - az) < 10 || mask.at(ax, az) & WATER) continue;
        if (Math.abs(g.height(ax, az) + DEPTH - g.height(x, z)) > 0.18 * t * len) continue;
        return { o, j, ax, az };
      }
    };
    const a = approach(0, 2), b = approach(last, -2);
    if (!a || !b || a.o === b.o) continue;

    // The road and the underside of the ceiling follow the same bends.
    // Mitre each corner so that neighbouring panels share their vertices.
    const p = [a.ax, a.az, ...l.p, b.ax, b.az], n = p.length / 2 - 1;
    const direction = (i: number) => {
      const dx = p[i * 2 + 2] - p[i * 2], dz = p[i * 2 + 3] - p[i * 2 + 1], len = Math.hypot(dx, dz);
      return { x: dx / len, z: dz / len, len };
    };
    const section = (i: number) => {
      const x = p[2 * i], z = p[2 * i + 1], u = direction(Math.max(i - 1, 0)), v = direction(Math.min(i, n - 1));
      const f = 1 / (1 + u.x * v.x + u.z * v.z), nx = -(u.z + v.z) * f, nz = (u.x + v.x) * f;
      const top = g.height(x, z), y = i && i < n ? top - DEPTH : top + RISE.road;
      return { x, z, nx, nz, y };
    };
    const sections = Array.from({ length: n + 1 }, (_, i) => section(i));
    if (!sections.every(s => Math.hypot(s.nx, s.nz) < 1.04)) continue;
    for (const { o, j, ax, az } of [a, b]) { o.p[j] = ax / k; o.p[j + 1] = az / k; }
    for (let i = 0; i < n; i++) {
      const a = sections[i], b = sections[i + 1], ramp = !i || i === n - 1, { x: dx, z: dz, len } = direction(i);
      const at = (t: number, off: number, h: number): Point => [mix(a.x, b.x, t) + off * mix(a.nx, b.nx, t), mix(a.y, b.y, t) + h, mix(a.z, b.z, t) + off * mix(a.nz, b.nz, t)];
      const strip = (lo: number, hi: number, h: number, rgb: number, kind: number, start = 0, end = 1) =>
        face(deck, ...at(start, lo, h), ...at(end, lo, h), ...at(end, hi, h), ...at(start, hi, h), 0, h > 3 ? -1 : 1, 0, 0, len, lo, lo, hi, hi, rgb, kind);
      const cover = ramp ? 0 : COVERED;
      strip(-half, half, 0, ramp ? TAR : 0x434141, ASPHALT + cover);
      if (!ramp) strip(-half, half, 4.25, 0x585854, CAST);
      for (const e of [-1, 1]) {
        const o = half * e, [x, y, z] = at(0, o, 0), [u, v, w] = at(1, o, 0);
        const ha = ramp ? g.height(x, z) + 0.75 : y + 4.3, hb = ramp ? g.height(u, w) + 0.75 : v + 4.3;
        face(deck, x, y, z, u, v, w, u, hb, w, x, ha, z, dz * e, 0, -dx * e, -len, 0, 0, 0, hb - v, ha - y, 0xaba698, ramp ? STAND : STONE + COVERED);
        if (ramp) {
          solid.push(x, z, u, w);
          parapet(deck, x, z, ha, u, w, hb, -dz * e, dx * e);
        } else for (let s = 2; s < len - 1.5; s += 9) strip(e * 2 - .14, e * 2 + .14, 4.21, 0xffedbc, STRIP_LIGHT, s / len, (s + 1.5) / len);
        strip(e * .12 - .045, e * .12 + .045, .012, yellow ? YELLOW : WHITE, PAINT + cover);
        strip(o - e * .65 - .06, o - e * .65 + .06, .012, WHITE, PAINT + cover);
      }
      if (!ramp) continue;
      const opening = (r: number, s: number) => turned([[-s, -r], [-s, r], [1 + s, r], [1 + s, -r]].flatMap(([t, o]) => { const [x,, z] = at(t, o, 0); return [x, z]; }));
      // End the paving inside the parapet so its bright edge can't show through the wall.
      const hole = opening(half + WALL - .12, 0);
      // Leave room for the nose of a parked car beyond its centre.
      clear.push([opening(half + 3.2, 3.2 / len)]);
      dig(g, hole); cuts.push(hole); mask.fill([hole], ROAD);
      const e = i ? 1 : -1, [x, y, z] = at(i ? 0 : 1, -half, 0), [u,, w] = at(i ? 0 : 1, half, 0);
      face(deck, x, y + 4.25, z, u, y + 4.25, w, u, y + TOP, w, x, y + TOP, z, dx * e, 0, dz * e, 0, half * 2, 0, 0, TOP - 4.25, TOP - 4.25, 0xb8b3a9, CAST);
      parapet(deck, x, z, y + TOP, u, w, y + TOP, -dx * e, -dz * e);
      solid.push(x, z, u, w);
    }
    for (const [from, to] of [[0, 1], [1, n - 1], [n - 1, n]]) {
      const pts = new Float32Array(sections.slice(from, to + 1).flatMap(({ x, y, z }) => [x + x0, y, z + z0]));
      roads.push({ pts, half, rank: w.rank, walk: 0, verge: 0, oneway: 0, bridge: true, tunnel: from && to < n ? 'covered' : 'ramp' });
    }
  }
  return { cuts, clear };
}

// Back, cap and ends of the concrete barrier at street level.
function parapet(s: Surf, x: number, z: number, h: number, u: number, w: number, k: number, dx: number, dz: number) {
  const a = x + dx * WALL, b = z + dz * WALL, c = u + dx * WALL, d = w + dz * WALL, len = Math.hypot(u - x, w - z);
  face(s, a, h - 1.4, b, c, k - 1.4, d, c, k, d, a, h, b, dx, 0, dz, 0, len, 0, 0, 1.4, 1.4, 0xaaa698, CAST);
  face(s, x, h, z, u, k, w, c, k, d, a, h, b, 0, 1, 0, 0, len, 0, 0, WALL, WALL, 0xc8c5b9, CAST);
  for (const [p, q, y, r, t, e] of [[x, z, h, a, b, -1], [u, w, k, c, d, 1]])
    face(s, p, y - 1.4, q, r, y - 1.4, t, r, y, t, p, y, q, (u - x) * e, 0, (w - z) * e, 0, WALL, 0, 0, 1.4, 1.4, 0xaaa698, CAST);
}
