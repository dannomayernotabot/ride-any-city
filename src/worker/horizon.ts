import { mercX, mercY, tileCorner, tileSize } from '../shared/geo';
import type { HorizonData } from '../shared/types';
import type { Site } from './build';
import { LAKE } from '../shared/region';
import { Elevation } from './sources';

/** The height data has a few false readings: single needles hundreds of metres high on level land. A real peak has slopes around it. */
export function despike(h: Float32Array, n: number) {
  const w = n + 1;
  for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) {
    let hi = -Infinity, lo = Infinity;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (a || b) { const v = h[(j + b) * w + i + a]; hi = Math.max(hi, v); lo = Math.min(lo, v); }
    const up = h[j * w + i] - hi;
    if (up > 200 && hi - lo < up * 0.35) h[j * w + i] = hi;
  }
}

/** What lies beyond the streets you can reach: about 40 km of land with its water, and the mountains out to about 150 km. */
export async function buildHorizon(site: Site): Promise<HorizonData> {
  const { origin, low: floor } = site, mid = new Elevation(10, floor, origin.scale, site.region.cc), far = new Elevation(8, floor);
  const grid = async (e: Elevation, n: number, peak: boolean) => {
    const s = 2 ** e.z, tx = Math.floor(mercX(origin.lon) * s) - 1, ty = Math.floor(mercY(origin.lat) * s) - 1, h = new Float32Array((n + 1) ** 2);
    await e.need((tx + 0.05) / s, (ty + 0.05) / s, (tx + 2.95) / s, (ty + 2.95) / s, 0);
    const step = 768 / n;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = Math.min(767, i * step), y = Math.min(767, j * step);
      let v = -Infinity, sum = 0, k = 0;
      for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
        const q = e.px(tx * 256 + Math.min(767, Math.floor(x + (a * step) / 2)), ty * 256 + Math.min(767, Math.floor(y + (b * step) / 2)));
        v = Math.max(v, q); sum += q; k++;
      }
      h[j * (n + 1) + i] = peak ? v : sum / k;
    }
    if (peak) despike(h, n);
    const [x, z] = tileCorner(origin, tx, ty, e.z);
    return { x, z, size: tileSize(origin, e.z) * 3, n, heights: h, tx, ty };
  };
  const [m, f] = await Promise.all([grid(mid, 256, false), grid(far, 320, true)]);

  const N = 2048, c = new OffscreenCanvas(N, N), g = c.getContext('2d')!, dry = site.region.dry;
  const sheet = (lush: string, bare: string) => (dry > 0.5 ? bare : lush);
  g.fillStyle = sheet('#6f7a58', '#a8946c');
  g.fillRect(0, 0, N, N);
  const css = (rgb: number) => `#${rgb.toString(16).padStart(6, '0')}`, cell = N / 3, jobs: Promise<void>[] = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) jobs.push(site.tiles.get(10, m.tx + i, m.ty + j).then((t) => {
    if (!t) return;
    g.save();
    g.beginPath();
    g.rect(i * cell, j * cell, cell + 1, cell + 1);
    g.clip();
    const paint = (name: string, colour: (q: Record<string, unknown>) => string | null) => {
      const l = t.layers[name];
      if (l) for (let k = 0; k < l.length; k++) {
        const o = l.feature(k), s = cell / l.extent, fill = colour(o.properties);
        if (!fill) continue;
        g.beginPath();
        for (const r of o.loadGeometry()) { r.forEach((p, q) => (q ? g.lineTo(i * cell + p.x * s, j * cell + p.y * s) : g.moveTo(i * cell + p.x * s, j * cell + p.y * s))); if (o.type === 3) g.closePath(); }
        if (o.type === 3) { g.fillStyle = fill; g.fill('evenodd'); } else if (o.type === 2) { g.strokeStyle = fill; g.lineWidth = 0.7; g.stroke(); }
      }
    };
    paint('landuse', (q) => (q.class === 'residential' || q.class === 'suburb' || q.class === 'neighbourhood' ? sheet('#8f9087', '#b1a184') : q.class === 'industrial' || q.class === 'commercial' ? '#9b9a93' : null));
    paint('landcover', (q) => (q.class === 'wood' ? sheet('#46583a', '#7a7850') : q.class === 'grass' ? sheet('#73834f', '#9a9466') : q.class === 'ice' ? '#e9eef2' : q.class === 'sand' ? '#cbb78a' : null));
    paint('transportation', (q) => (q.class === 'motorway' || q.class === 'trunk' || q.class === 'primary' ? '#a19f98' : null));
    // The horizon knows water by its being more blue than red, so here a river may not be as brown as it is.
    paint('water', (q) => css(q.class === 'ocean' ? site.region.sea[0] : q.class === 'lake' ? LAKE : 0x4a6664));
    g.restore();
  }).catch(() => undefined));
  await Promise.all(jobs);
  const strip = ({ x, z, size, n, heights }: typeof m) => ({ x, z, size, n, heights });
  return { mid: { ...strip(m), paint: c.transferToImageBitmap() }, far: strip(f) };
}
