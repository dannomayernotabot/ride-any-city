import type { Region } from '../shared/region';
import { middle, pull } from './pull';

// What the aerial photo of a square shows: where trees stand and what colour the roofs have. So far there is an open one for the United States.
// The pictures come from the USGS National Map. Everything here is optional: without a photo the trees are scattered by chance.

const URL = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/16';
/** Pictures along one side of a square of the map, and points along one side of all of them together. */
const Q = 4, N = 256 * Q;

/** Finds crowns: green, darker than lawn, and rough, because light and shadow change from one step to the next. */
export function crownsIn(a: Uint8ClampedArray, n: number): Uint8Array {
  const light = new Float32Array(n * n), first = new Uint8Array(n * n), out = new Uint8Array(n * n);
  for (let k = 0; k < n * n; k++) light[k] = 0.3 * a[k * 4] + 0.59 * a[k * 4 + 1] + 0.11 * a[k * 4 + 2];
  for (let y = 2; y < n - 2; y++) for (let x = 2; x < n - 2; x++) {
    const k = y * n + x, r = a[k * 4], g = a[k * 4 + 1], b = a[k * 4 + 2];
    if (light[k] >= 125 || g < b - 4 || g < r - 6) continue;
    let s = 0, s2 = 0, green = 0;
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const o = k + v * n + u, l = light[o]; s += l; s2 += l * l; green += 2 * a[o * 4 + 1] - a[o * 4] - a[o * 4 + 2]; }
    s /= 25;
    if (green > 100 && s < 105 && s2 / 25 - s * s > 25) first[k] = 1;
  }
  // The dark gaps between crowns belong to the wood, single points on a lawn do not.
  // Move the five by five count along a column at a time.
  const columns = new Uint8Array(n);
  for (let y = 2; y < n - 2; y++) {
    let c = 0;
    for (let x = 0, k = y * n; x < n; x++, k++) {
      columns[x] = first[k - 2 * n] + first[k - n] + first[k] + first[k + n] + first[k + 2 * n];
      c += columns[x];
      if (x >= 5) c -= columns[x - 5];
      if (x >= 4) out[k - 2] = +(c >= (first[k - 2] ? 5 : 11));
    }
  }
  return out;
}

/** What roads look like in a photo: how green, how warm, how red against green, and how light. Every photo has a cast of its own, but where the roads are is on the map. */
export interface Asphalt { green: number; warm: number; red: number; light: number }
/** Sums over squares of 2r + 1 points a side. */
function around(from: Float32Array, n: number, r: number, out: Float32Array) {
  // Keep just the rows in the sum. Round each horizontal sum before adding it to the column.
  const rows = 2 * r + 1, mid = new Float32Array(n * rows), run = new Float64Array(n);
  for (let y = -r; y < n; y++) {
    const row = (y + r) * n, at = ((y + r) % rows) * n;
    if (y + r < n) {
      let s = 0;
      for (let x = 0; x < Math.min(r, n); x++) s += from[row + x];
      for (let x = 0; x < n; x++) {
        if (x + r < n) s += from[row + x + r];
        if (x > r) s -= from[row + x - r - 1];
        const old = mid[at + x];
        mid[at + x] = s;
        run[x] = run[x] + mid[at + x] - old;
      }
    } else if (y > r) for (let x = 0; x < n; x++) run[x] -= mid[at + x];
    if (y >= 0) out.set(run, y * n);
  }
  return out;
}
/** What covers the open ground. Two numbers for each point: how surely it is paved (0 to 255), and how light the paving is (128 is like the roads) or how dry the grass.
 * hidden says which points don't show the ground. Those, and what lies under trees, take after their neighbours. */
export function coverIn(a: Uint8ClampedArray, n: number, crowns: Uint8Array, road: Asphalt, hidden?: (k: number) => boolean): Uint8Array<ArrayBuffer> {
  const pave = new Float32Array(n * n), tone = new Float32Array(n * n), sure = new Float32Array(n * n), clamp = (v: number) => Math.min(1, Math.max(0, v));
  for (let k = 0; k < n * n; k++) {
    if (crowns[k] || hidden?.(k)) continue;
    const r = a[k * 4], g = a[k * 4 + 1], b = a[k * 4 + 2], light = (0.3 * r + 0.59 * g + 0.11 * b) / road.light, green = 2 * g - r - b - road.green * light, warm = r - b - road.warm * light;
    // What has the colour of the roads is paved, green and brown is not. In deep shadow everything is grey, so that counts for little.
    const grey = clamp((21 - green) / 14) * clamp((30 - warm) / 14), w = light < 0.45 ? 0.03 : light < 0.62 ? 0.25 : 1;
    sure[k] = w; pave[k] = grey * w; tone[k] = clamp(grey > 0.5 ? light / 2 : (r - g - road.red * light + 14) / 34) * w;
  }
  // The second pass writes behind the last row read.
  const out = new Uint8Array(n * n * 2), wide = [pave, tone, sure];
  const [hard, shade, seen] = wide.map((f) => around(f, n, 1, new Float32Array(n * n)));
  for (const f of wide) around(f, n, 7, f);
  for (let k = 0; k < n * n; k++) {
    // As much as can be seen from close by, the rest from farther around. Where nothing can be seen it is just short of paved.
    const c = seen[k], w = sure[k], own = Math.min(1, c / 4);
    if (c >= 4) {
      out[k * 2] = 255 * clamp(hard[k] / c);
      out[k * 2 + 1] = 255 * clamp(shade[k] / c);
    } else {
      out[k * 2] = 255 * clamp(own * (c > 0.01 ? hard[k] / c : 0) + (1 - own) * (w > 6 ? pave[k] / w : 0.43));
      out[k * 2 + 1] = 255 * clamp(own * (c > 0.01 ? shade[k] / c : 0) + (1 - own) * (w > 6 ? tone[k] / w : 0.45));
    }
  }
  return out;
}

export class Photo {
  private k: number;
  /** a: red, green, blue and one more for each of n by n points. size: metres along one side. */
  constructor(private a: Uint8ClampedArray, private n: number, size: number, private crowns = crownsIn(a, n)) { this.k = n / size; }
  /** How much of the ground around a point lies under trees, from 0 to 1. */
  wooded(x: number, z: number, reach: number): number {
    const r = Math.max(1, Math.round(reach * this.k)), i = Math.floor(x * this.k), j = Math.floor(z * this.k);
    let c = 0, all = 0;
    for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) {
      if (u * u + v * v > r * r || i + u < 0 || j + v < 0 || i + u >= this.n || j + v >= this.n) continue;
      all++; c += this.crowns[(j + v) * this.n + i + u];
    }
    return all ? c / all : 0;
  }
  /** How dark the crowns are there, from 0 (black) to 255. Conifers are the darkest. */
  shade(x: number, z: number): number {
    const i = Math.min(this.n - 2, Math.max(1, Math.floor(x * this.k))), j = Math.min(this.n - 2, Math.max(1, Math.floor(z * this.k)));
    let s = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const o = ((j + v) * this.n + i + u) * 4; s += 0.3 * this.a[o] + 0.59 * this.a[o + 1] + 0.11 * this.a[o + 2]; }
    return s / 9;
  }
  /** What covers the ground: see coverIn. streets: points along the middle of the streets, with how far their edge is seen in the photo; thin: paths, that say nothing about the colour of asphalt. hidden: where a roof is in the way.
   * air: keep the strip of ground itself visible on the photo. town: from 0 among single houses to 1 between shops and offices, or -1 on open land with no sign of paving on the map. */
  cover(streets: { x: number; z: number; r: number; thin?: boolean; air?: boolean }[], hidden: (x: number, z: number) => boolean, town: (x: number, z: number) => number): Uint8Array<ArrayBuffer> {
    const { a, n, k } = this, seen: number[][] = [[], [], [], []], near = new Uint8Array(n * n);
    // Centres lie on whole pixels. Every sample along a street paints the same disc, row by row.
    const widths: number[] = [];
    let last = NaN;
    for (let q = 0; q < streets.length; q++) {
      const { x, z, r, thin, air } = streets[q], i = Math.floor(x * k), j = Math.floor(z * k), o = j * n + i, w = Math.floor(r * k);
      if (r !== last) {
        last = r;
        const limit = (r * k) ** 2;
        for (let v = 0, u = w; v <= w; v++) {
          while (u * u + v * v > limit) u--;
          widths[v] = u;
        }
      }
      for (let v = Math.max(0, j - w); v <= Math.min(n - 1, j + w); v++) {
        const d = widths[Math.abs(v - j)], end = Math.min(n - 1, i + d);
        for (let u = Math.max(0, i - d); u <= end; u++) near[v * n + u] = air ? 2 : 1;
      }
      if (thin || q % 5 || i < 0 || j < 0 || i >= n || j >= n || this.crowns[o]) continue;
      const [red, green, blue] = [a[o * 4], a[o * 4 + 1], a[o * 4 + 2]];
      for (const [m, v] of [2 * green - red - blue, red - blue, red - green, 0.3 * red + 0.59 * green + 0.11 * blue].entries()) seen[m].push(v);
    }
    const mid = (v: number[], or: number) => (v.length < 40 ? or : v.sort((p, q) => p - q)[v.length >> 1]);
    const out = coverIn(a, n, this.crowns, { green: mid(seen[0], 4), warm: mid(seen[1], 6), red: mid(seen[2], 0), light: Math.max(40, mid(seen[3], 130)) }, (o) => near[o] === 1 || hidden(((o % n) + 0.5) / k, (Math.floor(o / n) + 0.5) / k));
    // Asked for at every sixteenth point and blended in between, so that no edges show.
    const B = 16, w = Math.ceil(n / B) + 1, more = new Float32Array(w * w);
    for (let v = 0; v < w; v++) for (let u = 0; u < w; u++) more[v * w + u] = 125 * town((u * B) / k, (v * B) / k) - 75;
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u += B) {
      const o = Math.floor(v / B) * w + u / B, h = (v % B) / B, end = Math.min(B, n - u);
      const left = more[o] * (1 - h) + more[o + w] * h, right = more[o + 1] * (1 - h) + more[o + w + 1] * h;
      for (let i = 0, q = (v * n + u) * 2; i < end; i++, q += 2) {
        let bias = left + (right - left) * (i / B);
        // Keep the photo on the runway itself, down to the nearest pixel.
        if (bias < -75 && near[q >> 1] === 2) bias = 125 * .5 - 75;
        // A pale patch in open country is dry grass or earth. Keep the
        // variation in brightness and use it for the straw colour.
        if (bias < -128) out[q + 1] = Math.min(255, out[q + 1] + out[q] * (-128 - bias) / 180);
        out[q] = Math.min(255, Math.max(0, out[q] + bias));
      }
    }
    return out;
  }
  /** The usual colour of what lies inside a ring and not under a tree, or null when too little of it can be seen. */
  colour(ring: number[], inside: (x: number, z: number) => boolean): number | null {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); }
    const seen: [number, number][] = [];
    for (let v = 1; v < 7; v++) for (let u = 1; u < 7; u++) {
      const x = x0 + ((x1 - x0) * u) / 7, z = z0 + ((z1 - z0) * v) / 7, i = Math.floor(x * this.k), j = Math.floor(z * this.k);
      if (i < 0 || j < 0 || i >= this.n || j >= this.n || this.crowns[j * this.n + i] || !inside(x, z)) continue;
      const o = (j * this.n + i) * 4;
      seen.push([this.a[o] * 0.3 + this.a[o + 1] * 0.59 + this.a[o + 2] * 0.11, o]);
    }
    if (seen.length < 4) return null;
    seen.sort((p, q) => p[0] - q[0]);
    const o = seen[Math.floor(seen.length * 0.6)][1];
    return (this.a[o] << 16) | (this.a[o + 1] << 8) | this.a[o + 2];
  }
}

export class Aerial {
  /** Whether there are photos of this country. */ on: boolean; private quiet = 0;
  constructor(region: Region) { this.on = region.cc === 'us' || region.cc === 'pr'; }
  private part(x: number, y: number) { return pull({ url: `${URL}/${y}/${x}`, ms: 7000, extra: true, at: middle(16, x, y) }); }
  /** Has the pictures of a square fetched before they are needed. */
  async warm(tx: number, ty: number) { await Promise.all(Array.from({ length: Q * Q }, (_, i) => this.part(tx * Q + (i % Q), ty * Q + Math.floor(i / Q)))); }
  /** The photo of one square of the map at zoom 14, or null where there is none. It never holds up a ride for long. */
  async get(tx: number, ty: number, size: number): Promise<Photo | null> {
    if (!this.on || typeof OffscreenCanvas === 'undefined') return null;
    if (Date.now() < this.quiet) throw new Error('Waiting to retry photos');
    try {
      const c = new OffscreenCanvas(N, N), g = c.getContext('2d', { willReadFrequently: true })!;
      const parts = await Promise.all(Array.from({ length: Q * Q }, async (_, i) => {
        const x = i % Q, y = Math.floor(i / Q), r = await this.part(tx * Q + x, ty * Q + y);
        if (r.status === 404 || r.status === 204) return false;
        if (!r.body) throw new Error(`${r.status} for an aerial photo`);
        const b = await createImageBitmap(new Blob([r.body]));
        g.drawImage(b, x * 256, y * 256, 256, 256);
        b.close();
        return true;
      }));
      if (!parts.every(Boolean)) return null;
      return new Photo(g.getImageData(0, 0, N, N).data, N, size);
    } catch (e) {
      this.quiet = Date.now() + 8000;
      throw e;
    }
  }
}
