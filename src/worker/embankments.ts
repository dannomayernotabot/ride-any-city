import { CAST, GRASS, Ground, STAND, type Surf } from './geom';
import { face, type Rim, type Spans } from './spans';
import type { Occupied } from './streets';

/** The grid under the two roads must keep every corner that can support a wheel.
 * Give the exposed earth its own grade, with the same edges as the adjoining hills. */
export function gradeBanks(g: Ground, road: Occupied, paths: Occupied | null) {
  // A cut for a trail already follows its paving. Only grade raised banks.
  if (!g.fine || !g.split || g.lowered) return g;
  const { n, cell, h } = g.fine, w = n + 1, factor = n / g.n;
  const hills = new Ground(g.n, g.size, g.h), y = h.slice(), work: number[] = [];
  const split = g.split;
  hills.split = split;
  hills.fine = new Ground(n, g.size, y);
  for (const [k, p] of g.dry) hills.dry.set(k, p);
  // Only the raised ground can change. Keep every edge shared with the coarser grid.
  for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) {
    const p = Math.floor(j / factor) * g.n + Math.floor(i / factor);
    const a = i % factor ? 0 : 1, b = j % factor ? 0 : g.n;
    if (!split[p] || !split[p - a] || !split[p - b] || !split[p - a - b]) continue;
    const x = i * cell, z = j * cell;
    // A path across the grass needs the earth beneath it even on the high side.
    if (!road(x, z, cell * Math.SQRT2, 6) && !paths?.(x, z, 1, 1)) work.push(j * w + i);
  }
  // Cut back high points towards a plane. Leave the gentle crown of a street alone.
  for (let pass = 0; pass < 6; pass++) for (const k of work) {
    const plane = (y[k + 1] + y[k - 1] + y[k + w] + y[k - w]) / 4;
    if (h[k] - plane > 0.08) y[k] = plane;
  }
  return hills;
}

export function retainBanks(g: Ground, road: Occupied, spans: Spans, out: Surf, lawn: number) {
  if (!g.fine) return;
  const caps = new Map<string, () => void>();
  const bank = (r: Rim) => retain(r, g, road, spans.solid, out, lawn, caps);
  const walls: Rim[] = [];
  for (const r of spans.rims) if (r.bank && bank(r)) walls.push(r);
  // The upper street can touch the ground for one short section between two raised parts.
  const starts = walls.slice().sort((a, b) => a.ax - b.ax);
  let first = 0;
  for (const r of walls.sort((a, b) => a.bx - b.bx)) {
    while (first < starts.length && starts[first].ax < r.bx - 6) first++;
    let next: Rim | undefined, gap = 6;
    for (let i = first; i < starts.length && starts[i].ax < r.bx + 6; i++) {
      const q = starts[i], x = q.ax - r.bx, z = q.az - r.bz;
      if (r.side !== q.side || r.nx * q.nx + r.nz * q.nz < 0.999 || Math.abs(q.ay - r.by) > 0.3) continue;
      const d = (x * r.nz - z * r.nx) * r.side;
      if (d < -0.05 || d >= gap || Math.abs(x * r.nx + z * r.nz) > 0.1) continue;
      gap = d; next = q;
    }
    if (next && gap > 0.1) bank({ ...r, ax: r.bx, az: r.bz, ay: r.by, bx: next.ax, bz: next.az, by: next.ay, s: r.s + Math.hypot(r.bx - r.ax, r.bz - r.az) });
  }
  for (const cap of caps.values()) cap();
}

/** Carry the earth up to the raised drive. Where the shoulder comes too close, a slab retains it. */
function retain({ ax, az, ay, bx, bz, by, nx, nz, s }: Rim, g: Ground, road: Occupied, solid: number[], out: Surf, lawn: number, caps: Map<string, () => void>) {
  const end = (x: number, z: number, y: number) => {
    let d = 0;
    while (d < 14 && !road(x + nx * d, z + nz * d, 2.8, 6)) d += 0.25;
    const top = y - 0.14, h = g.bare(x + nx * d, z + nz * d);
    if (d >= 14 || d < 0.5 || top - h < 1.5) return;
    // As the strip widens, trade the wall for a slope without a step at the change.
    const lip = Math.max(h, top - Math.max(0, d - (top - h) * 1.6));
    return { x: x + nx * d, z: z + nz * d, d, h: lip, top, foot: h - 1 };
  };
  const a = end(ax, az, ay), b = end(bx, bz, by);
  // At a sharp bend a wall across the widening gap becomes a projecting block.
  if (!a || !b || Math.abs(a.d - b.d) > 0.25 + Math.hypot(bx - ax, bz - az) * 0.4) return;
  if (road((a.x + b.x) / 2, (a.z + b.z) / 2, 1.5, 6)) return;
  const to = s + Math.hypot(bx - ax, bz - az), slope = (ay + by - 0.28 - a.h - b.h) / (a.d + b.d);
  const stone = 0xa3a399, narrow = Math.max(a.d, b.d) < 1;
  face(out, ax, ay - 0.14, az, bx, by - 0.14, bz, b.x, b.h, b.z, a.x, a.h, a.z, nx * slope, 1, nz * slope, s, to, 0, 0, b.d, a.d, narrow ? stone : lawn, narrow ? CAST : GRASS);
  face(out, a.x, a.foot, a.z, b.x, b.foot, b.z, b.x, b.h, b.z, a.x, a.h, a.z, nx, 0, nz, -s, -to, -1, -1, b.h - b.foot - 1, a.h - a.foot - 1, stone, STAND);
  if (Math.max(a.h - a.foot, b.h - b.foot) < 1.3) return;
  for (const [e, x, z, p] of [[-1, ax, az, a], [1, bx, bz, b]] as const) {
    // A shared end is inside the bank. Its two coincident faces shine through the joint.
    const key = [x, z, p.x, p.z, p.top, p.h].map(v => v.toFixed(2)).join();
    if (!caps.delete(key)) caps.set(key, () => face(out, x, p.foot, z, p.x, p.foot, p.z, p.x, p.h, p.z, x, p.top, z, e * (bx - ax), 0, e * (bz - az), -p.d, 0, -1, -1, p.h - p.foot - 1, p.top - p.foot - 1, stone, STAND));
  }
  face(out, a.x, a.h, a.z, b.x, b.h, b.z, b.x + nx * 0.07, b.h - 0.18, b.z + nz * 0.07, a.x + nx * 0.07, a.h - 0.18, a.z + nz * 0.07, nx, 0.3, nz, s, to, 0, 0, 0.18, 0.18, stone, CAST);
  if (!road((a.x + b.x) / 2, (a.z + b.z) / 2, 1)) solid.push(a.x, a.z, b.x, b.z);
  return true;
}
