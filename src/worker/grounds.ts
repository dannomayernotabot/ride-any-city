import { mix, smooth } from '../shared/geo';
import type { Stadium } from '../shared/types';
import type { Ground } from './geom';
import { inRing } from './rings';

/** A stadium can straddle a tile edge. Both halves use the same reading at midfield.
 * Blend the edge back into the slope under the bleachers. Return the same
 * fraction of the slope for any finer grading done later. */
export function level(g: Ground, m: Pick<Stadium, 'floor' | 'look'>, x: number, z: number, y: number, brim = g.cell * 1.42, ramp = 22) {
  const a = m.look * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), [w, d] = m.floor;
  const reach = Math.hypot(w, d) + brim + ramp + g.cell, { cell, n, h } = g;
  const slope = (px: number, pz: number, pad = brim) => {
    const u = px - x, v = pz - z;
    return smooth(pad, pad + ramp, Math.max(Math.abs(u * c + v * s) - w, Math.abs(v * c - u * s) - d));
  };
  for (let j = Math.max(0, Math.floor((z - reach) / cell)); j <= n && j * cell < z + reach; j++) {
    for (let i = Math.max(0, Math.floor((x - reach) / cell)); i <= n && i * cell < x + reach; i++) {
      const k = i + j * (n + 1);
      h[k] = mix(y, h[k], slope(i * cell, j * cell));
    }
  }
  return slope;
}

/** Keep the outside of a stadium free too, even where the building has a hole. */
export function reserved(fields: number[][][], holes = false) {
  const boxes = fields.map((rings) => {
    const r = rings[0];
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); c = Math.min(c, r[i + 1]); d = Math.max(d, r[i + 1]); }
    return { a, b, c, d, r, rings };
  });
  return (x: number, z: number) => boxes.some((p) => x >= p.a && x <= p.b && z >= p.c && z <= p.d && inRing(p.r, x, z) && (!holes || !p.rings.some((r, i) => i && inRing(r, x, z))));
}
