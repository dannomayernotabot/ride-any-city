import { basin, BASINS, BEDS, inside, inward, LANTERNS, LAT, LAWNS, LON, MASTS, open, outward, RAISED, type Ring, shoreAt, TOP, waterAt, works } from '../landmarks/locks/plan';
import { mercX, mercY, mix, TILES } from '../shared/geo';
import { PLOT } from '../shared/types';
import { type Ground, type Mask, WATER, WOOD } from './geom';
import type { Terrain } from './terrain';
import { EXT, finer, RAIL, type Way } from './ways';

// The Ballard Locks. The map knows their walls only as mud between two waters and lets the water slope from the lake down to the sea.
// So where the model stands there is nothing but water here, level on both sides, and the quays and lawns beside it get their true heights.

/** What this square has to do with the locks: nothing at all, except for the few squares around them. */
export function locksAt(tx: number, ty: number, size: number) {
  const a = (mercX(LON) * TILES - tx) * size, b = (mercY(LAT) * TILES - ty) * size;
  if (a < -700 || b < -700 || a > size + 700 || b > size + 700) return null;
  const plan = (x: number, z: number) => inward(x - a, z - b), local = (r: Ring) => { const ring: number[] = []; for (let i = 0; i < r.length; i += 2) { const [x, z] = outward(r[i], r[i + 1]); ring.push(x + a, z + b); } return ring; };
  /** Leaves out the pieces of a way that run where `gone` is true. Coordinates of the way times `k`, less the corner, are metres in this square. */
  const cut = (w: Way, k: number, ox: number, oy: number, gone: (u: number, v: number) => boolean): Way[] => {
    const at = (x: number, y: number) => gone(...plan((x - ox) * k, (y - oy) * k));
    const p = finer(w.p, 1.5 / k), n = p.length / 2;
    let any = false;
    for (let i = 0; i < n && !any; i++) any = at(p[i * 2], p[i * 2 + 1]);
    if (!any) return [w];
    // The heights run evenly between the points that carry them.
    const along = (q: number[]) => { const s = [0]; for (let i = 2; i < q.length; i += 2) s.push(s[s.length - 1] + Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1])); return s; };
    const from = along(w.p), to = along(p), out: Way[] = [];
    const high = (s: number) => { let i = 0; while (i < from.length - 2 && from[i + 1] < s) i++; return mix(w.y![i], w.y![i + 1], Math.min(1, (s - from[i]) / (from[i + 1] - from[i] || 1))); };
    let run: number[] = [], y: number[] = [];
    const end = () => { if (run.length > 3) out.push({ ...w, p: run, ...(w.y && { y }) }); run = []; y = []; };
    // Only the points of the map and the new ends stay, so a deck does not get more pieces than before.
    for (let i = 0, k = 0; i < n; i++) {
      const own = Math.abs(to[i] - from[k]) < 1e-6 * (1 + to[i]); if (own) k++;
      if (at(p[i * 2], p[i * 2 + 1])) { end(); continue; }
      const last = i === n - 1 || at(p[i * 2 + 2], p[i * 2 + 3]);
      if (own || last || !run.length) { run.push(p[i * 2], p[i * 2 + 1]); if (w.y) y.push(high(to[i])); }
    }
    end();
    return out;
  };
  const raised = (u: number, v: number) => u > RAISED.u0 && u < RAISED.u1 && v > RAISED.v0 && v < RAISED.v1;
  return {
    flood(mask: Mask) { for (const r of BASINS) mask.fill([local(r)], WATER); },
    /** Whether a meadow of the map is the park beside the locks, which is mown. */
    mown: (ring: number[]) => [[-40, -55], [-24, -44], [5, -60]].some(([u, v]) => { const [x, z] = outward(u, v); return inside(ring, x + a, z + b); }),
    /** Where the lawns are, no floor of a wood. */
    mow(mask: Mask) { for (const r of LAWNS) mask.fill([local(r)], WOOD, true); },
    /** The same for the ground up close. cover: how surely it is paved, and how dry the grass. */
    turf(cover: Uint8Array) {
      const n = Math.sqrt(cover.length / 2), k = n / size;
      for (const lawn of LAWNS) {
        const r = local(lawn), xs = r.filter((_, i) => i % 2 === 0), zs = r.filter((_, i) => i % 2), end = (v: number) => Math.min(n, Math.max(0, Math.ceil(v * k)));
        for (let j = end(Math.min(...zs)); j < end(Math.max(...zs)); j++) for (let i = end(Math.min(...xs)); i < end(Math.max(...xs)); i++) if (inside(r, (i + 0.5) / k, (j + 0.5) / k)) { const o = (j * n + i) * 2; cover[o] = 0; cover[o + 1] = Math.min(cover[o + 1], 80); }
      }
    },
    /** Hedges and roses. x0, z0: the corner of this square. */
    plant(yard: number[], g: Ground, x0: number, z0: number) {
      for (const [row, { from, to, high, every, hedge, up = 0 }] of BEDS.entries()) {
        const long = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.round(long / every), [p, q] = outward(to[0] - from[0], to[1] - from[1]);
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n, [x, z] = outward(mix(from[0], to[0], t), mix(from[1], to[1], t)), s = (row * 0.37 + i * 0.618) % 1;
          if (x + a < 0 || z + b < 0 || x + a >= size || z + b >= size) continue;
          yard.push(x + a + x0, g.height(x + a, z + b) - 0.05 + up, z + b + z0, hedge ? Math.atan2(p, -q) : s * 6.28, 0, hedge ? high : high * (0.85 + 0.3 * s), hedge ? PLOT.hedge : PLOT.bloom, hedge ? 0.3 : s);
        }
      }
    },
    /** The light of the lamps on the quays, in the garden and over the dam: where, how strong, how far, which way (0, 0: down) and its colour. */
    light(floods: number[], g: Ground, x0: number, z0: number) {
      const put = (u: number, v: number, up: number, power: number, far: number) => { const [p, q] = outward(u, v), x = p + a, z = q + b; if (x >= 0 && z >= 0 && x < size && z < size) floods.push(x + x0, Math.max(g.height(x, z), TOP) + up, z + z0, power, far, 0, 0, 1, 0.7, 0.4); };
      for (const [v, us] of MASTS) for (const u of us) { put(u - 1.5, v, 9.6, 190, 27); put(u + 1.5, v, 9.6, 190, 27); }
      for (const [u, v] of LANTERNS) put(u, v, 4.1, 34, 14);
      for (let v = 26; v < 88; v += 12) put(41, v, 4.6, 60, 17);
      put(12, 100, 2.2, 9, 13); put(45, 101, 4.4, 46, 15); put(64, 101, 4.4, 46, 15);
    },
    shape({ g, level, built }: Terrain) {
      const w = g.n + 1, high: number[] = [];
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
        const [u, v] = plan(i * g.cell, j * g.cell);
        if (u < -260 || u > 260 || v < -100 || v > 135) continue;
        const [h, share] = shoreAt(u, v), y = waterAt(u, v), o = j * w + i;
        if (level && y !== undefined) {
          // A natural bank comes down to the water, so it follows the water to its new height.
          if (level[o] === level[o] && !built[o]) g.h[o] = Math.max(y + 0.07, g.h[o] + y - level[o]);
          level[o] = y;
        }
        if (share) g.h[o] = mix(g.h[o], h, share);
        if (y !== undefined && g.h[o] > y + 0.9) high.push(i, j);
      }
      // Where the land stands high above the water, or begins to climb at once, a wall closes the edge.
      for (let k = 0; k < high.length; k += 2) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = high[k] + a, j = high[k + 1] + b; if (i >= 0 && j >= 0 && i < w && j < w) built[j * w + i] = 1; }
      g.resetSlopes();
    },
    /** Whether a pier or a square of the map is one that the model builds. */
    has(ring: number[]) { let n = 0; for (let i = 0; i < ring.length; i += 2) if (basin(...plan(ring[i], ring[i + 1]))) n++; return n > ring.length / 4; },
    /** Paths on the walls are part of the model. */ paths: (list: Way[], k: number) => list.flatMap((w) => (w.rank === RAIL ? [w] : cut(w, k, 0, 0, works))),
    /** So are the footbridges over gates and dam, and the leaf of the railway bridge, which stands open. */
    bridges: (list: Way[], k: number) => list.flatMap((w) => cut(w, k, tx * EXT, ty * EXT, w.rank === RAIL ? raised : works)),
    /** Takes away what grows on the works and on the open lawns. forms: four numbers for each tree, or none. */
    clear(x0: number, z0: number, trees: number[], forms: number[], posts: number[], yard: number[]) {
      const sift = (list: number[], n: number, z: number, more: number[] = []) => {
        let to = 0;
        for (let i = 0; i < list.length; i += n) {
          if (open(...plan(list[i] - x0, list[i + z] - z0))) continue;
          for (let k = 0; k < n; k++) list[to + k] = list[i + k];
          if (more.length) for (let k = 0; k < 4; k++) more[(to / n) * 4 + k] = more[(i / n) * 4 + k];
          to += n;
        }
        list.length = to;
        if (more.length) more.length = (to / n) * 4;
      };
      sift(trees, 6, 2, forms); sift(posts, 4, 1); sift(yard, 8, 2);
    },
  };
}
