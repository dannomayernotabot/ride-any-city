// WRI/Meta CHMv2. One zoom 10 file contains 16 by 16 game squares. Read only
// four strips of compressed blocks per square, never the whole regional image.
import { inflateSync } from 'node:zlib';
import { decodePng } from '../src/worker/png.ts';
import { inside, mx, my } from './seattle/shape.mjs';
import { Pack } from './seattle/pack.mjs';
import { treeSpots } from './seattle/trees.mjs';

const SIDE = 2048, BLOCK = 512;

async function bytes(url, start, end) {
  const r = await fetch(url, { headers: { range: `bytes=${start}-${end - 1}` }, signal: AbortSignal.timeout(30000) });
  if (r.status !== 206 || +r.headers.get('content-length') !== end - start) {
    await r.body?.cancel();
    throw Error(`Incomplete canopy data at ${url} (${r.status})`);
  }
  return Buffer.from(await r.arrayBuffer());
}

// Only the native grid of this particular elevation product. Reject other TIFF layouts.
async function grid(url) {
  const b = await bytes(url, 0, 65536), dir = b.readUInt32LE(4), tags = new Map();
  for (let i = dir + 2; i < dir + 2 + b.readUInt16LE(dir) * 12; i += 12) tags.set(b.readUInt16LE(i), b.readUInt32LE(i + 8));
  if (b.readUInt32LE() !== 0x2a4949 || tags.get(256) !== 32768 || tags.get(257) !== 32768 || tags.get(258) !== 8 || tags.get(259) !== 8 ||
      tags.get(277) !== 1 || tags.get(317) !== 1 || tags.get(322) !== BLOCK || tags.get(323) !== BLOCK || !tags.has(324) || !tags.has(325)) throw Error('Unexpected CHMv2 format');
  const offset = i => b.readUInt32LE(tags.get(324) + i * 4), length = i => b.readUInt32LE(tags.get(325) + i * 4);
  return async (tx, ty) => {
    const h = new Uint8Array(SIDE * SIDE);
    for (let y = 0; y < 4; y++) {
      const first = ((ty % 16) * 4 + y) * 64 + (tx % 16) * 4, start = offset(first), end = offset(first + 3) + length(first + 3);
      if (end <= start || end - start > 2e6) throw Error('Bad canopy strip');
      const row = await bytes(url, start, end);
      for (let x = 0; x < 4; x++) {
        const pos = offset(first + x) - start;
        const block = inflateSync(row.subarray(pos, pos + length(first + x)), { maxOutputLength: BLOCK * BLOCK });
        if (block.length !== BLOCK * BLOCK) throw Error('Short canopy block');
        for (let i = 0; i < BLOCK; i++) h.set(block.subarray(i * BLOCK, (i + 1) * BLOCK), (y * BLOCK + i) * SIDE + x * BLOCK);
      }
    }
    return h;
  };
}

// Heights are metres above ground. Find the strongest tops first, measure the
// crown to half height and suppress smaller peaks within it. No trunk survey.
function crowns(h, pixel, min) {
  const peaks = [], occupied = new Uint8Array(h.length), list = [];
  for (let z = 1; z < SIDE - 1; z++) for (let x = 1, i = z * SIDE + x; x < SIDE - 1; x++, i++) {
    if (h[i] < min || h[i] > 60 || h[i] < h[i - 1] || h[i] < h[i + 1] || h[i] < h[i - SIDE] || h[i] < h[i + SIDE]) continue;
    const score = h[i] * 4 + h[i - 1] + h[i + 1] + h[i - SIDE] + h[i + SIDE];
    peaks.push({ x, z, i, score });
  }
  for (const { x, z, i, score } of peaks.sort((a, b) => b.score - a.score)) {
    if (occupied[i] || score < h[i] * 6) continue;
    const high = h[i], limit = Math.min(9, high * 0.46) / pixel, rays = [];
    // A flat-topped crown can have dozens of equal highest pixels. Pull the
    // centre away from its edge, at most a couple of pixels in a dense stand.
    let shiftX = 0, shiftZ = 0;
    for (let a = 0; a < 8; a++) {
      const dx = Math.cos(a * Math.PI / 4), dz = Math.sin(a * Math.PI / 4);
      let d = 1;
      for (; d < limit; d++) {
        const u = x + Math.round(dx * d), v = z + Math.round(dz * d);
        if (u < 0 || u >= SIDE || !(h[v * SIDE + u] >= high / 2)) break;
      }
      rays.push(d - 0.5);
      shiftX += dx * d; shiftZ += dz * d;
    }
    rays.sort((a, b) => a - b);
    const r = (rays[2] + rays[3] + rays[4] + rays[5]) * pixel / 4;
    if (r < 1.2 || high > r * 8) continue;
    const cx = x + Math.max(-2, Math.min(2, Math.round(shiftX / 4))), cz = z + Math.max(-2, Math.min(2, Math.round(shiftZ / 4)));
    if (cx < 0 || cx >= SIDE || !(h[cz * SIDE + cx] >= high / 2) || occupied[cz * SIDE + cx]) continue;
    const gap = Math.ceil(Math.max(3, r * 1.4) / pixel);
    for (let v = -gap; v <= gap; v++) for (let u = -gap; u <= gap; u++) {
      if (u * u + v * v <= gap * gap && cx + u >= 0 && cx + u < SIDE) occupied[(cz + v) * SIDE + cx + u] = 1;
    }
    list.push({ x: (cx + 0.5) * pixel, z: (cz + 0.5) * pixel, h: high, r, name: 'broadleaf', trunk: 0 });
  }
  return list;
}

// The National Map, north up, one pixel for every two height samples.
// A low, pale patch can be grass or scrub. Darker, bluer crowns and narrow
// peaks suggest evergreens. Neither survey identifies individual species.
async function colour(url, x, y, size) {
  const half = 20037508.342789244, d = half / 8192;
  const bbox = [x * d - half, half - (y + 1) * d, (x + 1) * d - half, half - y * d].map(v => v.toFixed(3)).join(',');
  const r = await fetch(`${url}?bbox=${bbox}&bboxSR=3857&imageSR=3857&size=1024,1024&format=png24&f=image`, { signal: AbortSignal.timeout(90000) });
  const b = Buffer.from(await r.arrayBuffer());
  if (!r.ok || b.length > 6e6 || b.readUInt32BE() !== 0x89504e47 || b.readUInt32BE(16) !== 1024 || b.readUInt32BE(20) !== 1024) throw Error(`Bad aerial for ${x}/${y}`);
  const { px, ch } = await decodePng(b.buffer);
  return t => {
    const i = Math.floor(t.x * 1024 / size), j = Math.floor(t.z * 1024 / size);
    let green = 0, blue = 0, n = 0;
    for (let v = Math.max(0, j - 1); v <= Math.min(1023, j + 1); v++) for (let u = Math.max(0, i - 1); u <= Math.min(1023, i + 1); u++) {
      const k = (v * 1024 + u) * ch;
      green += px[k + 1]; blue += px[k + 2] - px[k]; n++;
    }
    if (t.h < 4 && (green > 89 * n || blue < -24 * n)) return false;
    if (t.h < 7 && (green > 126 * n || blue < -34 * n)) return false;
    if (t.h >= 6 && (blue > -4 * n && green < 102 * n || t.h > t.r * 4.2)) {
      t.name = 'conifer';
      t.r = Math.min(t.r, t.h * .27);
    }
    return true;
  };
}

export async function canopy({ url, aerial, area: [s, w, n, e] }, size, files, hills = []) {
  // The ski models already have woods with the runs and lift lines cut out.
  const skip = hills.map(h => h.boundary.map(([lat, lon]) => [mx(lon), my(lat)]));
  const grids = new Map();
  for (let x = Math.floor(mx(w)); x < mx(e); x++) for (let y = Math.floor(my(n)); y < my(s); y++) {
    let key = '';
    for (let k = 13; k >= 4; k--) key += ((x >> k) & 1) + 2 * ((y >> k) & 1);
    if (!grids.has(key)) grids.set(key, await grid(url.replace('{quadkey}', key)));
    const keep = aerial && await colour(aerial.url, x, y, size);
    const list = crowns(await grids.get(key)(x, y), size / SIDE, keep ? 3 : 4).filter(t =>
      (!keep || keep(t)) && !skip.some(r => inside(r, x + t.x / size, y + t.z / size)));
    // Count the usual four-metre tops. Low scrub alone must not displace
    // a whole square of woods, especially at the edge of a ski area.
    if (list.filter(t => t.h >= 4).length < 100) { console.log(`${x}/${y}: sparse canopy, keeping fallback`); continue; }
    const pack = new Pack(size);
    treeSpots(pack, list);
    files.set(`s-trees-${x}-${y}.bin`, pack.done());
    console.log(`${x}/${y}: ${list.length} crowns`);
  }
}
