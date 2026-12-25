import { clamp, mercX, mercY, mix, tileCorner, tileSize } from '../shared/geo';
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

/** From afar steep rocks lose their tops, but the map knows how high they are. x, y: where the top is, in points of the grid, which are step metres apart. */
export function raise(h: Float32Array, w: number, x: number, y: number, high: number, step: number) {
  const i = Math.round(x), j = Math.round(y), at = (a: number, b: number) => h[clamp(b, 0, w - 1) * w + clamp(a, 0, w - 1)];
  if (!(high > 20) || i < 4 || j < 4 || i > w - 5 || j > w - 5) return;
  let top = 0, foot = Infinity;
  for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { if (Math.max(Math.abs(a), Math.abs(b)) < 2) top = Math.max(top, at(i + a, j + b)); else foot = Math.min(foot, at(i + a, j + b)); }
  // Not where somebody wrote down feet instead of metres.
  const more = high - top, R = Math.max(1.6, (60 + more * 1.6) / step);
  if (more < 3 || more > (top - foot) * 1.5) return;
  for (let b = Math.ceil(y - R); b <= y + R; b++) for (let a = Math.ceil(x - R); a <= x + R; a++) if (a > 0 && b > 0 && a < w - 1 && b < w - 1) { const d = ((a - x) ** 2 + (b - y) ** 2) / (R * R), o = b * w + a; if (d < 1) h[o] = Math.max(h[o], Math.min(high, h[o] + (high - h[o]) * (1 - d) ** 2)); }
}

/** What lies beyond the streets you can reach: about 40 km of land with its water, and the mountains out to about 150 km. */
export async function buildHorizon(site: Site, /** Points along the side of the picture of the land. */ N = 2048): Promise<HorizonData> {
  const { origin, low: floor } = site, mid = new Elevation(10, floor, origin.scale, site.region.cc), far = new Elevation(8, floor);
  const corner = (z: number) => [Math.floor(origin.x * 2 ** z) - 1, Math.floor(origin.y * 2 ** z) - 1];
  const grid = async (e: Elevation, n: number, peak: boolean) => {
    const s = 2 ** e.z, [tx, ty] = corner(e.z), h = new Float32Array((n + 1) ** 2);
    await e.need((tx + 0.05) / s, (ty + 0.05) / s, (tx + 2.95) / s, (ty + 2.95) / s, 0, false, performance.now() + 1800);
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
    return { x, z, size: tileSize(origin, e.z) * 3, n, heights: h };
  };
  const [tx, ty] = corner(mid.z);

  const c = new OffscreenCanvas(N, N), g = c.getContext('2d')!, dry = site.region.dry;
  const sheet = (lush: string, bare: string) => (dry > 0.5 ? bare : lush);
  g.fillStyle = sheet('#6f7a58', '#a8946c');
  g.fillRect(0, 0, N, N);
  const css = (rgb: number) => `#${rgb.toString(16).padStart(6, '0')}`, cell = N / 3, jobs: Promise<void>[] = [], peaks: [number, number, number, number][] = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) jobs.push(site.tiles.get(mid.z, tx + i, ty + j).then((t) => {
    if (!t) return;
    if (t.layers.mountain_peak) for (let k = 0, l = t.layers.mountain_peak; k < l.length; k++) { const o = l.feature(k), [[p]] = o.loadGeometry(); peaks.push([(i + p.x / l.extent) * 256, (j + p.y / l.extent) * 256, Number(o.properties.ele), mid.step]); }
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
    paint('landcover', (q) => (q.class === 'wood' ? sheet('#46583a', '#7a7850') : q.class === 'grass' ? sheet('#73834f', '#9a9466') : q.class === 'ice' ? '#e9eef2' : q.class === 'sand' ? '#cbb78a' : q.class === 'rock' ? '#8a8074' : null));
    paint('transportation', (q) => (q.class === 'motorway' || q.class === 'trunk' || q.class === 'primary' ? '#a19f98' : null));
    // The horizon knows water by its being more blue than red, so here a river may not be as brown as it is.
    paint('water', (q) => css(q.class === 'ocean' ? site.region.sea[0] : q.class === 'lake' ? LAKE : 0x4a6664));
    g.restore();
  }).catch(() => undefined));
  const [m, f] = await Promise.all([grid(mid, 256, false), grid(far, site.region.alpine ? 160 : 320, true), Promise.all(jobs)]);
  despike(m.heights, m.n);
  // Around the city every reading counts: with one point every 400 metres a mountain is a pyramid.
  const K = 3, part = 72, start = (v: number, t: number) => clamp(Math.round(((v * 1024 - t) * 256) / K - part / 2), 0, m.n - part), near = { i: start(mercX(origin.lon), tx), j: start(mercY(origin.lat), ty), n: part, k: K, heights: new Float32Array((part * K + 1) ** 2) }, W = part * K + 1;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = near.i * K + i, y = near.j * K + j, u = Math.min(m.n - 1, Math.floor(x / K)), v = Math.min(m.n - 1, Math.floor(y / K)), a = x / K - u, b = y / K - v, o = v * (m.n + 1) + u, h = m.heights;
    let sum = 0;
    for (const q of [-1, 0]) for (const p of [-1, 0]) sum += mid.px(tx * 256 + clamp(x + p, 0, 767), ty * 256 + clamp(y + q, 0, 767));
    // At the edge it has to meet the coarse land.
    near.heights[j * W + i] = mix(mix(mix(h[o], h[o + 1], a), mix(h[o + m.n + 1], h[o + m.n + 2], a), b), sum / 4, Math.min(1, Math.min(i, j, W - 1 - i, W - 1 - j) / 6));
  }
  for (const [x, y, high, step] of peaks) raise(near.heights, W, x - near.i * K, y - near.j * K, high, step);
  return { mid: { ...m, paint: c.transferToImageBitmap(), near }, far: f };
}
