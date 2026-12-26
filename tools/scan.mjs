// USGS Entwine Point Tiles. The hierarchy, LAS headers and projected coordinates
// are build inputs only. Keep two one-metre grids, never the cloud itself.
import { mercX, mercY, originAt } from '../src/shared/geo.ts';
import { laz } from './laz.mjs';

export const allowance = () => ({ cells: 100e6, bytes: 4.9e9 });

export async function scan({ project, area: [s, w, n, e] }, budget = allowance()) {
  const start = performance.now(), earth = originAt(0, 0).scale, k = Math.cos((s + n) * Math.PI / 360);
  const west = (mercX(w) - .5) * earth - 150 / k, north = (.5 - mercY(n)) * earth + 150 / k;
  const width = Math.ceil((mercX(e) - mercX(w)) * earth * k) + 300, height = Math.ceil((mercY(s) - mercY(n)) * earth * k) + 300;
  if ((budget.cells -= width * height) < 0) throw Error('Use a smaller height survey (under 100 square km).');
  const ground = new Uint16Array(width * height), roof = new Uint16Array(width * height);
  let bytes = 0;
  async function get(path) {
    for (let i = 0; ; i++) try {
      const r = await fetch(`https://s3-us-west-2.amazonaws.com/usgs-lidar-public/${project}/${path}`, { signal: AbortSignal.timeout(45000) });
      const size = Number(r.headers.get('content-length'));
      if (!r.ok || !(size > 0 && size <= 32e6)) { await r.body?.cancel(); throw Error(`Bad USGS tile ${path} (${r.status})`); }
      bytes += size;
      if ((budget.bytes -= size) < 0) { await r.body.cancel(); throw Error('USGS transfer limit. Reduce the survey area.'); }
      const b = Buffer.from(await r.arrayBuffer());
      if (b.length !== size) throw Error(`Incomplete USGS tile ${path}`);
      return b;
    } catch (err) {
      if (i >= 2 || budget.bytes < 0) throw err;
      await new Promise(ok => setTimeout(ok, 1000 * (i + 1)));
    }
  }
  const meta = JSON.parse(await get('ept.json')), [left, bottom,, right] = meta.bounds;
  if (+meta.srs.horizontal !== 3857 || meta.dataType !== 'laszip' || !(right > left && meta.span > 0)) throw Error('Expected a USGS Web Mercator LAZ survey.');
  // Stop at roughly one point per metre in each direction. A parent contains
  // points of its own, so every level contributes to the same roof.
  const depth = Math.ceil(Math.log2((right - left) * k / meta.span)), files = new Map(), todo = new Set(['0-0-0-0']);
  for (const page of todo) {
    const list = JSON.parse(await get(`ept-hierarchy/${page}.json`));
    for (const [key, count] of Object.entries(list)) {
      if (!/^\d+-\d+-\d+-\d+$/.test(key) || !Number.isInteger(count)) throw Error('Invalid USGS hierarchy');
      const [level, a, b] = key.split('-').map(Number), side = (right - left) / 2 ** level;
      const x = (left + a * side - west) * k, y = (north - bottom - b * side) * k;
      if (level > depth || x >= width || x + side * k <= 0 || y <= 0 || y - side * k >= height) continue;
      if (count === -1) todo.add(key);
      else if (count > 0) files.set(key, count);
    }
  }
  if (!files.size) throw Error('No laser coverage here. Check the USGS project.');
  console.log(`${project} — ${files.size} pieces through level ${depth}`);
  const queue = [...files];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const [key, count] = queue.pop(), b = await get(`ept-data/${key}.laz`);
      const sx = b.readDoubleLE(131) * k, sy = b.readDoubleLE(139) * k, sz = b.readDoubleLE(147);
      const x0 = (b.readDoubleLE(155) - west) * k, y0 = (north - b.readDoubleLE(163)) * k, z0 = b.readDoubleLE(171);
      laz(b, count, (x, y, z, flags, pulse) => {
        const cls = flags & 31;
        // Ground, buildings, or single returns where buildings were not
        // classified. A pulse split by leaves is poor evidence of a roof.
        if ((flags & 128) || !(cls === 2 || cls === 6 || (cls === 1 && (pulse & 63) === 9))) return;
        const i = Math.floor(x0 + sx * x), j = Math.floor(y0 - sy * y), h = Math.round((z0 + sz * z + 500) * 10);
        if (i < 0 || j < 0 || i >= width || j >= height || !(h > 0 && h < 65536)) return;
        const grid = cls === 2 ? ground : roof, t = j * width + i;
        if (!grid[t] || grid[t] > h) grid[t] = h;
      });
    }
  })).catch(err => { queue.length = 0; throw err; });
  console.log(`USGS — ${bytes} bytes, ${Math.round((performance.now() - start) / 1000)} seconds`);
  return { ground, roof, width, height };
}
