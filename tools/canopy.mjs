// WRI/Meta CHMv2. One zoom 10 file contains 16 by 16 game squares. Read only
// four strips of compressed blocks per square, never the whole regional image.
import { readFileSync } from 'node:fs';
import { gunzipSync, inflateSync } from 'node:zlib';
import { hash, originAt, tileSize } from '../src/shared/geo.ts';
import { decodePng } from '../src/worker/png.ts';
import { inside, mx, my, Near, off, piece } from './seattle/shape.mjs';
import { Pack } from './seattle/pack.mjs';
import { treeSpots } from './seattle/trees.mjs';

const SIDE = 2048, BLOCK = 512, GROUP = 8;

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
  return (t, gap) => {
    const i = Math.floor(t.x * 1024 / size), j = Math.floor(t.z * 1024 / size);
    let red = 0, green = 0, blue = 0, n = 0, light = 0, dark = 255;
    for (let v = Math.max(0, j - 1); v <= Math.min(1023, j + 1); v++) for (let u = Math.max(0, i - 1); u <= Math.min(1023, i + 1); u++) {
      const k = (v * 1024 + u) * ch;
      red += px[k]; green += px[k + 1]; blue += px[k + 2] - px[k]; n++;
      light = Math.max(light, px[k + 1]); dark = Math.min(dark, px[k + 1]);
    }
    if (gap === 'brush') {
      // Low brush on a surveyed bank can be grey between the green tops.
      t.r = t.h * .61;
      return green <= 119*n && green+5*n > red && green > red+blue+4*n;
    }
    // Infill needs stronger evidence than an existing low top. Look for
    // broken shade and reject lawns and the blue shadows of buildings.
    if (gap === 'clump' || gap === 'thicket') {
      if (gap === 'clump') {
        if (green > 110*n || green < red+blue-6*n) return false;
      } else if (green > 100*n || green-red < 4*n || green < red+blue || light-dark < 13) return false;
      const deep = green < 84*n;
      t.h = Math.max(t.h, (deep ? 6 : 4) + Math.floor(hash(i,j,6)*4));
      if (deep && blue > -4*n && hash(i,j,7) < .25) t.name = 'conifer';
      t.r = t.h * (t.name === 'conifer' ? .28 : .56);
      return true;
    }
    // In mapped woods include the russet patches and cool shadows that
    // could be roofs on a bank in town. Dark stands are mostly conifers.
    if (gap === 'forest') {
      if (green < 71 * n && blue > -12 * n) {
        t.name = 'conifer';
        t.r = Math.min(t.r, t.h * .23);
      }
      return green < 105 * n && green + 7 * n > red && green + 4 * n > red + blue;
    }
    if (gap) return green <= 109 * n && green - red > 6 * n && green > red + blue;
    if (t.h < 4 && (green > 89 * n || blue < -24 * n)) return false;
    if (t.h < 7 && (green > 126 * n || blue < -34 * n)) return false;
    if (t.h >= 6 && (blue > -4 * n && green < 102 * n || t.h > t.r * 4.2)) {
      t.name = 'conifer';
      t.r = Math.min(t.r, t.h * .27);
    }
    return true;
  };
}

// Measure clearances around the mountain survey. Away from streets and
// trails, only fill mapped forest backed by both aerials and heights.
async function trails({ area, date, reserve, licence, banks = [], woods, thickets }, size, pistes, stops) {
  if (licence !== 'ODbL-1.0' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(date) ||
      !Array.isArray(area) || area.length !== 4 || !area.every(Number.isFinite)) throw Error('Check the mountain survey date, bounds and licence');
  if (thickets !== undefined && !(Number.isFinite(thickets) && thickets > 0 && thickets <= 105)) throw Error('Keep thickets within 105 metres of streets');
  const lots = thickets ? 'way[building];way[amenity=parking];way[leisure=pitch];' : '';
  const land = woods ? 'way[natural~"^(cliff|water|bare_rock|scree)$"];way[water];way[landuse=reservoir];' : '';
  const data = `[out:json][timeout:90][date:"${date}"][bbox:${area}];(way[highway];way[aerialway];${lots}${land});out tags geom;`;
  const r = await fetch('https://overpass-api.de/api/interpreter?' + new URLSearchParams({ data }),
    { headers: { 'user-agent': 'open-source-city-game/1.0' }, signal: AbortSignal.timeout(100000) });
  if (!r.ok) throw Error(`OpenStreetMap answered ${r.status}`);
  const { elements, remark } = await r.json();
  if (remark || !elements?.length) throw Error(remark || 'Missing mountain ways');
  const { at: [lat, lon], runs } = JSON.parse(gunzipSync(pistes)), x0 = mx(lon), z0 = my(lat);
  const local = (x, z) => [(x - x0) * size, (z - z0) * size];
  // The reserve already has individually placed trees around the jumps.
  const roads = new Near(64), lanes = new Near(32), clear = [reserve.map(([a,b]) => local(mx(b), my(a)))];
  // Leave the approaches to stops alone. Allow room around roofs for
  // shadows, drives and unmapped parking at the edge of a building.
  const open = new Near(32), fringe = new Near(140), bareGround = new Near(64), bare = [];
  for (const { lat, lon } of stops) {
    const [ax, az] = local(mx(lon), my(lat));
    open.add({ ax, az, bx: ax, bz: az, pad: 95 }, 95);
  }
  for (const { tags, geometry } of elements) {
    const lift = tags.aerialway, points = geometry.map(p => local(mx(p.lon), my(p.lat)));
    if (!points.flat().every(Number.isFinite)) throw Error('Bad mountain way');
    if (tags.natural === 'cliff') {
      for (let i = 1; i < points.length; i++) bareGround.add(piece(points[i-1], points[i], { pad: 2 }), 16);
    } else if (/^(water|bare_rock|scree)$/.test(tags.natural) || tags.water || tags.landuse === 'reservoir') bare.push(points);
    if (tags.building || tags.amenity === 'parking' || tags.leisure === 'pitch') {
      const u = points.map(p => p[0]), v = points.map(p => p[1]);
      open.add({ ax: Math.min(...u), az: Math.min(...v), bx: Math.max(...u), bz: Math.max(...v), pad: 8 }, 8);
    }
    const path = /^(path|track|steps|cycleway|footway|service)$/.test(tags.highway);
    for (let i = 1; i < points.length; i++) {
      const edge = piece(points[i-1], points[i]);
      if (lift) lanes.add({ ...edge, width: lift === 'gondola' ? 10 : 6 }, 20);
      // Group existing tops only in the blocks seen from a street.
      if (thickets && tags.highway && !path) fringe.add(edge, 420);
      if (tags.highway) roads.add({ ...edge, width: path ? 1.8 : 5, path }, 105);
    }
  }
  // The packed ski survey uses decimetres relative to its own latitude.
  const k = size / tileSize(originAt(lat, lon)) / 10;
  for (const { line, area, gladed } of runs) {
    if (gladed) continue;
    const p = [];
    for (let i = 0; i < line.length; i += 3) {
      const q = [line[i]*k, line[i+1]*k];
      if (i && !area) {
        const width = Math.max(line[i-1], line[i+2])*k;
        lanes.add(piece(p.at(-1), q, { width, piste: true }), width+10);
      }
      p.push(q);
    }
    if (area) clear.push(p);
  }
  // Keep an entire grouped crown outside the edges of these areas, even
  // after the centre and radius have been rounded to the survey grid.
  for (const p of [...clear, ...bare]) for (let i = 0; i < p.length; i++) {
    const edge = piece(p[i], p[(i+1)%p.length], { pad: 0 });
    if (edge.l) bareGround.add(edge, 14);
  }
  // A way crossing the edge can run on for miles beyond the other
  // mapped clearances. Keep new estimates inside the surveyed box.
  const [west, north] = local(mx(area[1]), my(area[2])), [east, south] = local(mx(area[3]), my(area[0]));
  const beside = (u, v, t, hill, gap) => {
    const [x, z] = local(u, v);
    const low = gap === 'thicket' || gap === 'clump' || gap === 'brush';
    if (gap === 'clump' && !fringe.at(x,z).length) return false;
    if (low && hill) return false;
    let close = false;
    if (hill || gap) for (const e of roads.at(x, z)) {
      const d = off(e, x, z).d;
      if (d < e.width + (gap ? t.r : 0) + (t.clump ? .25 : 0)) return false;
      if (gap === 'thicket' ? !e.path && d < thickets : d < 105) close = true;
    }
    if (gap === 'thicket' && !close) return false;
    if (hill && !close) {
      if (gap !== 'forest') return false;
      // One wider crown for a group of tops, spaced after the individual ones.
      t.group = true;
      t.r = Math.max(t.r, t.h * (t.name === 'conifer' ? .32 : .38));
      if (bare.some(r => inside(r,x,z)) || bareGround.at(x,z).some(e => off(e,x,z).d < e.pad + t.r + .25)) return false;
    }
    if (low || t.group) {
      if (Math.min(x-west, east-x, z-north, south-z) < 12) return false;
      if (open.at(x,z).some(p => Math.max(p.ax-x, x-p.bx, p.az-z, z-p.bz) < p.pad)) return false;
    }
    for (const e of lanes.at(x, z)) {
      // Keep the full width for groups. Near trails leave at least a cat
      // track between individual trees. Winter clears the groomed width.
      const width = gap !== 'forest' ? e.width : e.piste && !t.group ? Math.min(e.width, 4) : e.width + .25;
      if (off(e, x, z).d < width + t.r) return false;
    }
    return !(low || hill) || !clear.some(r => inside(r, x, z));
  };
  // Follow the same forest edges and holes used to measure the ski runs.
  const stands = [...banks];
  if (woods) {
    if (!/^[a-z0-9-]+\/[a-z0-9-]+\.json$/.test(woods.file)) throw Error('Use forest rings from a public city file');
    for (const [ring, ...holes] of JSON.parse(readFileSync('public/' + woods.file)).woods)
      stands.push({ at: [lat, lon], ring, holes, scale: 10*k, gap: 'forest', height: woods.height, pine: woods.pine });
  }
  return { beside, stands };
}

// On these banks the height image drops to zero in patches of continuous
// canopy. Space estimates between measured tops, only over dark foliage.
// Rings are metres east and south of the pin.
function bank({ at: [lat, lon], ring, holes, scale = 1, gap = 'bank', height, pine }, tx, ty, size, plant) {
  const a = (mx(lon) - tx) * size, b = (my(lat) - ty) * size;
  const u = ring.map(p => p[0]), v = ring.map(p => p[1]);
  const left = Math.min(...u), right = Math.max(...u), top = Math.min(...v), end = Math.max(...v);
  if (a + left*scale >= size || a + right*scale < 0 || b + top*scale >= size || b + end*scale < 0) return;
  const step = gap === 'forest' ? 6 : gap === 'brush' ? 2.6 / scale : 5, spacing = gap === 'brush' ? 2.4 : 3.7;
  for (let i = left; i < right; i += step) for (let j = top; j < end; j += step) {
    const dx = i + step * hash(i,j,1), dz = j + step * hash(i,j,2);
    const x = a + dx*scale, z = b + dz*scale;
    if (x < 0 || x >= size || z < 0 || z >= size || !inside(ring, dx, dz) || holes?.some(p => inside(p, dx, dz))) continue;
    const h = height * (.64 + .54 * hash(i,j,3)), fir = hash(i,j,4) < pine;
    const r = h * ((fir ? .19 : .27) + .08 * hash(i,j,5));
    const t = { x, z, h, r, clump: gap === 'clump', name: fir ? 'conifer' : 'broadleaf', trunk: 0 };
    plant(t, gap, spacing);
  }
}

// Low continuous canopy often has flat three-metre tops, then zeros all
// the way to the verge. Use the photograph to join the tops into clumps.
function thickets(list, size, keep, heights) {
  const near = new Near(10);
  const add = ({ x, z, r }) => near.add({ ax: x, az: z, bx: x, bz: z, r }, Math.max(6, r+1));
  const full = (x,z,d) => near.at(x,z).some(p => Math.hypot(x-p.ax, z-p.az) < Math.max(d, p.r+1));
  const tops = list.filter(t => {
    if (t.h <= 6) {
      const q = { ...t };
      if (keep(q, 'clump')) {
        if (full(t.x,t.z,5.6)) return false;
        Object.assign(t, q);
      }
    }
    add(t);
    return true;
  });
  const pixel = size / SIDE;
  for (let i = 0; i < SIDE; i += 5) for (let j = 0; j < SIDE; j += 5) {
    const a = i + Math.floor(hash(i,j,1)*5), b = j + Math.floor(hash(i,j,2)*5);
    const x = (a+.5)*pixel, z = (b+.5)*pixel;
    if (x >= size || z >= size || full(x,z,5.4)) continue;
    const t = { x, z, h: 0, name: 'broadleaf', trunk: 0 };
    if (!keep(t, 'thicket')) continue;
    // Only extend low stands within about eleven metres. Avoid filling
    // open pasture or planting a second storey under tall forest.
    const at = b*SIDE+a;
    let high = 0;
    for (let v = -12; v <= 12; v+=3) for (let u = -12; u <= 12; u+=3)
      if (a+u >= 0 && a+u < SIDE && b+v >= 0 && b+v < SIDE) high = Math.max(high, heights[at+v*SIDE+u]);
    if (high < 1 || high > 10) continue;
    tops.push(t); add(t);
  }
  return tops;
}

export async function canopy({ url, aerial, rides, area }, size, files, hills = [], stops = []) {
  const skip = hills.map(h => h.boundary.map(([lat, lon]) => [mx(lon), my(lat)]));
  const paths = rides && await trails(rides, size, files.get('pistes.bin'), stops);
  const grids = new Map(), squares = new Map();
  for (const [s, w, n, e] of [area, rides?.extension].filter(Boolean)) {
    if (![s, w, n, e].every(Number.isFinite) || s < -85 || n > 85 || w < -180 || e > 180 || s >= n || w >= e) throw Error('Bad canopy bounds');
    for (let x = Math.floor(mx(w)); x < mx(e); x++) for (let y = Math.floor(my(n)); y < my(s); y++) squares.set(`${x}/${y}`, [x, y]);
  }
  for (const [x, y] of squares.values()) {
    let key = '';
    for (let k = 13; k >= 4; k--) key += ((x >> k) & 1) + 2 * ((y >> k) & 1);
    if (!grids.has(key)) grids.set(key, await grid(url.replace('{quadkey}', key)));
    const shade = aerial && await colour(aerial.url, x, y, size);
    const heights = await grids.get(key)(x, y);
    const keep = (t, gap) => {
      if (shade && !shade(t, gap)) return false;
      const u = x + t.x / size, v = y + t.z / size, hill = skip.some(r => inside(r, u, v));
      if (gap === 'forest' && !hill) return false;
      if (!paths) return !hill;
      if (!paths.beside(u, v, t, hill, gap)) return false;
      if (!t.group) return true;
      if (!shade) return false;
      // A dark patch must also have measured branches within a crown's reach.
      const a = Math.floor(t.x * SIDE / size), b = Math.floor(t.z * SIDE / size);
      for (let j = b-6; j <= b+6; j += 3) for (let i = a-6; i <= a+6; i += 3)
        if (i >= 0 && i < SIDE && j >= 0 && j < SIDE && heights[j*SIDE+i] >= 5) return true;
      return false;
    };
    const measured = crowns(heights, size / SIDE, shade ? 3 : 4).filter(t => keep(t));
    const list = rides?.thickets && shade ? thickets(measured, size, keep, heights) : measured;
    const near = new Near(10), groups = [];
    const add = ({ x, z, r }) => near.add({ ax: x, az: z, bx: x, bz: z, r }, Math.max(GROUP, r));
    const space = (t, gap) => {
      if (!near.cells.size) for (const top of list) add(top);
      if (near.at(t.x,t.z).some(p => Math.hypot(t.x-p.ax, t.z-p.az) < Math.max(gap, p.r))) return;
      list.push(t); add(t);
    };
    for (const b of paths?.stands ?? []) bank(b, x, y, size, (t, gap, spacing) => {
      if (keep(t, gap)) { if (t.group) groups.push(t); else space(t, spacing); }
    });
    for (const t of groups) space(t, GROUP);
    // Count the usual four-metre tops. Low scrub alone must not displace
    // a whole square of woods, especially at the edge of a ski area.
    if (list.filter(t => t.h >= 4).length < 100) { console.log(`${x}/${y}: sparse canopy, keeping fallback`); continue; }
    const pack = new Pack(size);
    treeSpots(pack, list);
    files.set(`s-trees-${x}-${y}.bin`, pack.done());
    console.log(`${x}/${y}: ${list.length} crowns`);
  }
}
