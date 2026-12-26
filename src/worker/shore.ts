import { clamp, hash } from '../shared/geo';
import type { Region } from '../shared/region';
import { BLOCK, HOUSE, type Mask, ROAD, WATER } from './geom';
import { type Lake, levelAt, type Terrain } from './terrain';

const LOG = 3;
/** What a tile may hold at most, so that no coast full of islands takes all the time. */
const MOST = 12000;

/**
 * What lies along the water where no wall holds the shore: broken rock where a town or a park needs it held, driftwood and single stones on a beach.
 * x, y, z, turn, size, kind and a number of its own for each. Kinds: 0 to 2 are rocks, 3 is a log.
 */
export function shoreline(t: Terrain, water: Lake[], mask: Mask, region: Region, seed: number, x0: number, z0: number, out: number[], beach: (x: number, z: number) => boolean, held: (x: number, z: number) => boolean, resort = false) {
  const { g } = t, S = g.size, n = g.n, wet = (x: number, z: number) => (mask.at(x, z) & WATER) !== 0;
  if (!t.level) return;
  const near = (v: number) => Math.min(n, Math.max(0, Math.round(v / g.cell))), built = (x: number, z: number) => t.built[near(z) * (n + 1) + near(x)] === 1;
  const put = (x: number, z: number, sink: number, turn: number, size: number, kind: number, r: number) => {
    if (x < 0 || z < 0 || x >= S || z >= S || mask.at(x, z) & (ROAD | HOUSE)) return;
    const water = levelAt(t, x, z), y = (wet(x, z) ? water - 0.25 : g.height(x, z)) - sink;
    out.push(x + x0, y, z + z0, turn, size, kind, r * 0.999 + Math.floor(clamp((y - water) * 20, 0, 300)));
  };
  // A hotel right at the sea stands behind rock as well, even with a strip of grass in front of it. Where there are beaches, that strip can be a whole garden.
  const front = resort ? [4, 10, 13, 19, 25, 31, 37, 43, 49, 55, 61] : [4, 10, 13], sides = resort ? [0, -20, 20, -45, 45] : [0], large = resort ? BLOCK | HOUSE : BLOCK;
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
      // A sandbar or a spit that the map draws out over the water: this is not where the land ends.
      if (beach(...at(-3))) continue;
      if (!soft && (held(...at(7)) || front.some((d) => sides.some((a) => mask.at(x + nx * d + ux * a, z + nz * d + uz * a) & large)))) {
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

/** How far a beach may end from the water and still be meant to reach it, and how far up the waves keep it wet, in metres. */
const GAP = 14, WASH = 5.5;
/**
 * On the map a beach often ends a few metres before the water, or its outline cuts across a bay of it. What lies between is sand too, not lawn.
 * Hands out triangles from the water up to the beach, with how far each corner is from the water, and rows of points for the slope on which the sand goes on below the water.
 */
export function strand(t: Terrain, water: Lake[], mask: Mask, beach: (x: number, z: number) => boolean, lay: (triangle: number[], far: number[]) => void, foot?: (row: [number, number, number][]) => void) {
  const S = t.g.size, n = t.g.n, near = (v: number) => clamp(Math.round(v / t.g.cell), 0, n), wet = (x: number, z: number) => (mask.at(x, z) & WATER) !== 0;
  if (!t.level) return;
  for (const { rings, small } of water) if (!small) for (const r of rings) {
    // Points along the shore, each with the way inland and how wide the strip is there: 0 where there is no shore or no beach.
    const line: { x: number; z: number; nx: number; nz: number; far: number; out: boolean }[] = [];
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], len = Math.hypot(dx, dz), parts = Math.ceil(len / 3);
      if (len < 0.01 || Math.max(r[i], r[j]) < -GAP || Math.max(r[i + 1], r[j + 1]) < -GAP || Math.min(r[i], r[j]) > S + GAP || Math.min(r[i + 1], r[j + 1]) > S + GAP) continue;
      for (let q = 0; q < parts; q++) {
        const f = (q + 0.5) / parts, x = r[j] + dx * f, z = r[j + 1] + dz * f, l = wet(x - (dz / len) * 1.4, z + (dx / len) * 1.4), o = wet(x + (dz / len) * 1.4, z - (dx / len) * 1.4), e = l ? 1 : -1, nx = (dz / len) * e, nz = (-dx / len) * e;
        const out = x < 1.4 || z < 1.4 || x > S - 1.4 || z > S - 1.4;
        let far = 0;
        if (l !== o && !t.built[near(z) * (n + 1) + near(x)]) for (let d = 0.5, sand = false; d <= GAP; d += 0.75) {
          const u = x + nx * d, v = z + nz * d, on = beach(u, v);
          if (on) { sand = true; far = Math.max(d + 0.8, WASH); }
          if (sand ? !on || d > WASH : mask.at(u, v) & (ROAD | HOUSE) || (d > 2 && wet(u, v))) { if (sand && !on) far = Math.min(far, d); break; }
        }
        line.push({ x, z, nx, nz, far, out });
      }
    }
    // Beyond the edge of the tile nobody knows what is wet. There the strip goes on as it was, so that it meets the one of the next tile.
    for (const way of [1, -1]) for (let i = way > 0 ? 1 : line.length - 2; i >= 0 && i < line.length; i += way) {
      const a = line[i - way], b = line[i];
      if (b.out && !b.far && a.far && Math.hypot(a.x - b.x, a.z - b.z) < 5) Object.assign(b, { nx: a.nx, nz: a.nz, far: a.far });
    }
    for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
      const a = line[j], b = line[i];
      if ((!a.far && !b.far) || Math.hypot(a.x - b.x, a.z - b.z) > 12) continue;
      // It begins a little out in the water, which is cut away, so that no hairline of green is left.
      const at = (p: typeof a, d: number) => [p.x + p.nx * d, p.z + p.nz * d], p = at(a, -1.5), q = at(b, -1.5), u = at(b, b.far), v = at(a, a.far);
      lay([...p, ...q, ...u], [-1.5, -1.5, b.far]); lay([...p, ...u, ...v], [-1.5, b.far, a.far]);
      // The land ends a hand or two above the water. Without a slope one could look in under it. It starts as high as the wet sand lies, or a line of green shows between them.
      if (foot) for (const [from, to] of [[1, 0], [0, -1]]) foot([[a, from], [b, from], [b, to], [a, to]].map(([o, d]) => {
        const e = o as typeof a, k = d as number, w = levelAt(t, e.x, e.z), y = t.g.height(clamp(e.x + e.nx * Math.max(0, k), 0, S), clamp(e.z + e.nz * Math.max(0, k), 0, S)), out = k < 0 ? -1 - 4 * Math.max(0, y - w) : k;
        return [clamp(e.x + e.nx * out, 0, S), k < 0 ? w - 0.2 : y + (k ? 0.02 : 0.03), clamp(e.z + e.nz * out, 0, S)];
      }));
    }
  }
}
