import { GLASS, type House } from './buildings';
import { BLOCK, LAWN, Mask, ROAD, WATER, WOOD } from './geom';
import { RELIEF } from '../shared/types';

/** Height, and how wide its crown is, of a tree of size 1, for each kind of TREE. */
const CROWN = [[7, 2.2], [12, 2.3], [12, 2.4], [12, 1.8], [19, 1.3], [10, 3], [8.2, 3], [11, 0.8]];
const short = (rgb: number) => ((rgb >> 19) & 31) * 2048 + ((rgb >> 10) & 63) * 32 + ((rgb >> 3) & 31);
/** What light needs to know about a square of the map (scene/around.ts): for every few metres how high the house or the tree there is, and the colour of its walls or of the ground.
 *  Four bytes each: height of the house (its root, so that low ones are exact), height of the tree in quarter metres, colour in 16 bits. */
export function reliefOf(houses: House[], mask: Mask, trees: number[], x0: number, z0: number, size: number, /** Of surveyed trees the crown is known: see TileData.forms. */ forms: number[] = []): Uint8Array {
  const n = RELIEF, out = new Uint8Array(n * n * 4), k = n / size, s = Mask.N / n, put = (o: number, c: number) => { out[o + 2] = c >> 8; out[o + 3] = c & 255; };
  const road = short(0x5d5b57), stone = short(0x8d8980), lawn = short(0x5f6c3e), wood = short(0x40472a), water = short(0x2c3b42), bare = short(0x77746a);
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 4) { const m = mask.a[(j * s + (s >> 1)) * Mask.N + i * s + (s >> 1)]; put(o, m & WATER ? water : m & ROAD ? road : m & WOOD ? wood : m & LAWN ? lawn : m & BLOCK ? stone : bare); }
  const xs: number[] = [];
  for (const b of houses) {
    if (b.cover) continue;
    const top = Math.min(255, Math.round(Math.sqrt(b.h / 480) * 255)), c = short(b.style === GLASS ? 0x65747d : b.rgb);
    let lo = Infinity, hi = -Infinity;
    for (const r of b.rings) for (let i = 1; i < r.length; i += 2) { lo = Math.min(lo, r[i]); hi = Math.max(hi, r[i]); }
    for (let j = Math.max(0, Math.floor(lo * k)); j <= Math.min(n - 1, Math.floor(hi * k)); j++) {
      const z = (j + 0.5) / k;
      xs.length = 0;
      for (const r of b.rings) for (let i = 0, p = r.length - 2; i < r.length; p = i, i += 2) if (r[i + 1] > z !== r[p + 1] > z) xs.push(r[i] + ((z - r[i + 1]) / (r[p + 1] - r[i + 1])) * (r[p] - r[i]));
      xs.sort((a, q) => a - q);
      for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.round(xs[q] * k)), e = Math.min(n, Math.round(xs[q + 1] * k)); i < e; i++) { const o = (j * n + i) * 4; if (top > out[o]) { out[o] = top; put(o, c); } }
    }
  }
  for (let t = 0; t < trees.length; t += 6) {
    const [high, wide] = CROWN[trees[t + 4]] ?? CROWN[0], x = (trees[t] - x0) * k, z = (trees[t + 2] - z0) * k, r = (forms.length && forms[(t / 6) * 4] >= 0 ? forms[(t / 6) * 4 + 2] * 0.85 : wide * trees[t + 3]) * k, top = Math.min(255, high * trees[t + 3] * 4);
    for (let j = Math.max(0, Math.round(z - r - 0.5)); j < Math.min(n, z + r); j++) for (let i = Math.max(0, Math.round(x - r - 0.5)); i < Math.min(n, x + r); i++) if ((i + 0.5 - x) ** 2 + (j + 0.5 - z) ** 2 < Math.max(0.51, r * r)) { const o = (j * n + i) * 4 + 1; if (top > out[o]) out[o] = top; }
  }
  return out;
}
