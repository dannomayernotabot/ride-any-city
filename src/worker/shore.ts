import { clamp, hash } from '../shared/geo';
import type { Region } from '../shared/region';
import { HOUSE, type Mask, ROAD, WATER } from './geom';
import { type Lake, levelAt, type Terrain } from './terrain';

const LOG = 3;
/** What a tile may hold at most, so that no coast full of islands takes all the time. */
const MOST = 5200;

/**
 * What lies along the water where no wall holds the shore: broken rock where a town or a park needs it held, driftwood and single stones on a beach.
 * x, y, z, turn, size, kind and a number of its own for each. Kinds: 0 to 2 are rocks, 3 is a log.
 */
export function shoreline(t: Terrain, water: Lake[], mask: Mask, region: Region, seed: number, x0: number, z0: number, out: number[], beach: (x: number, z: number) => boolean, held: (x: number, z: number) => boolean) {
  const { g } = t, S = g.size, n = g.n, wet = (x: number, z: number) => (mask.at(x, z) & WATER) !== 0;
  if (!t.level) return;
  const near = (v: number) => Math.min(n, Math.max(0, Math.round(v / g.cell))), built = (x: number, z: number) => t.built[near(z) * (n + 1) + near(x)] === 1;
  const put = (x: number, z: number, sink: number, turn: number, size: number, kind: number, r: number) => {
    if (x < 0 || z < 0 || x >= S || z >= S || mask.at(x, z) & (ROAD | HOUSE)) return;
    const water = levelAt(t, x, z), y = (wet(x, z) ? water - 0.25 : g.height(x, z)) - sink;
    out.push(x + x0, y, z + z0, turn, size, kind, r * 0.999 + Math.floor(clamp((y - water) * 20, 0, 300)));
  };
  let nth = 0;
  for (const { rings, small } of water) if (!small) for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], len = Math.hypot(dx, dz);
    if (len < 0.3) continue;
    const ux = dx / len, uz = dz / len;
    for (let s = 0; s < len && out.length < MOST * 7; s += 1.05) {
      const x = r[j] + ux * s, z = r[j + 1] + uz * s, k = nth++;
      if (x < 0 || z < 0 || x >= S || z >= S || built(x, z)) continue;
      const l = wet(x - uz * 1.3, z + ux * 1.3), o = wet(x + uz * 1.3, z - ux * 1.3);
      if (l === o) continue;
      // Towards the land.
      const nx = l ? uz : -uz, nz = l ? -ux : ux, h = (q: number) => hash(seed + q, k), turn = Math.atan2(uz, ux);
      const at = (inland: number) => [x + nx * inland, z + nz * inland] as const, soft = beach(...at(4)) || beach(...at(9));
      if (!soft && held(...at(7))) {
        for (let row = 0; row < 3; row++) {
          const [a, b] = at(-0.35 + row * 0.85 + (h(row) - 0.5) * 0.6), size = 0.42 + 0.55 * h(row + 5) ** 2, off = (h(row + 9) - 0.5) * 0.7;
          put(a + ux * off, b + uz * off, size * 0.3, h(row + 13) * 6.28, size, Math.floor(h(row + 17) * 3), h(row + 21));
        }
        continue;
      }
      // Logs lie where the highest tide has left them: side by side, mostly along the shore, in some places many and in others none.
      const many = Math.max(0, hash(seed + 71, Math.floor((x + x0) / 26), Math.floor((z + z0) / 26)) * 1.8 - 0.5);
      if (region.pebbles && h(2) < 0.3 * many) { const [a, b] = at((soft ? 6 : 2.2) + (h(3) - 0.5) * (soft ? 4.5 : 1.6)); put(a, b, 0.02, turn + (h(4) - 0.5) * (h(6) < 0.2 ? 2.6 : 0.5), 0.55 + 0.75 * h(5) ** 2, LOG, h(7)); }
      if (h(8) < (soft ? 0.1 : 0.42)) { const [a, b] = at(-0.5 + 2.6 * h(9)), size = 0.12 + 0.4 * h(10) ** 3; put(a, b, size * 0.3, h(11) * 6.28, size, Math.floor(h(12) * 3), h(14)); }
    }
  }
}
