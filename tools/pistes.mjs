import { gzipSync } from 'node:zlib';
import { clamp, originAt, toLocal } from '../src/shared/geo.ts';
import { inside, Near } from './seattle/shape.mjs';

// Measure both sides of the opening on a normal to the trail. Ignore isolated
// trees in the middle and stop at 30 m even where several runs flow together.
function clearing(woods) {
  const edges = new Near(64);
  for (const rings of woods) for (const ring of rings) {
    let [ax, az] = ring.at(-1);
    for (const [bx, bz] of ring) {
      edges.add({ ax, az, bx, bz }, 31);
      ax = bx; az = bz;
    }
  }
  return ([x, z], [a, b], [c, d], fallback) => {
    const len = Math.hypot(c - a, d - b) || 1, u = (b - d) / len, v = (c - a) / len;
    let left = 31, right = 31;
    for (const { ax, az, bx, bz } of edges.at(x, z)) {
      const dx = bx - ax, dz = bz - az, k = dx * v - dz * u;
      if (!k) continue;
      const t = ((x - ax) * v - (z - az) * u) / k;
      if (t < 0 || t > 1) continue;
      const r = ((x - ax) * dz - (z - az) * dx) / k;
      if (r > 5) right = Math.min(right, r);
      if (r < -5) left = Math.min(left, -r);
    }
    return left === 31 && right === 31 ? fallback : clamp((left + right) / 2, 12.5, 30);
  };
}

// Ski ways often meet at the centre of a lift wheel. Move the shared point
// once for every arm. Between vertices carry the width through the detour.
// Each entry is x, z, east and south in metres in the survey frame.
// A surveyed half-width can narrow the trail where the clearing includes steep banks.
export function pass(line, via) {
  const points = [];
  for (let i = 0; i < line.length; i += 3) {
    const x = line[i], z = line[i+1], r = line[i+2];
    const move = via.find(([a,b]) => Math.round(10*a) === x && Math.round(10*b) === z);
    points.push(x + (move ? Math.round(10*move[2]) : 0), z + (move ? Math.round(10*move[3]) : 0), move?.[4] ? Math.round(10*move[4]) : r);
    if (i+3 === line.length) break;
    const dx = line[i+3]-x, dz = line[i+4]-z, length = Math.hypot(dx,dz), bends = [];
    if (length <= 2) continue;
    for (const [a,b,u,v,half] of via) {
      const along = ((10*a-x)*dx + (10*b-z)*dz) / length;
      if (along > 1 && along < length-1 && Math.abs((10*a-x)*dz - (10*b-z)*dx) < length)
        bends.push([along, Math.round(10*(a+u)), Math.round(10*(b+v)), Math.round(half ? 10*half : r+(line[i+5]-r)*along/length)]);
    }
    for (const [,a,b,w] of bends.sort((a,b) => a[0]-b[0])) points.push(a,b,w);
  }
  return points;
}

const grades = ['novice', 'easy', 'intermediate', 'advanced', 'expert'];
const label = s => typeof s === 'string' ? s.replace(/[\p{C}]/gu, '').trim().slice(0, 70) : '';
export function pistes({ hills, woods, via }, ways, forest) {
  const at = woods?.at ?? hills[0].boundary[0], origin = originAt(...at), width = clearing(forest);
  const zones = hills.map(h => h.boundary.map(p => toLocal(origin, ...p)));
  const named = new Map(), runs = [], dm = p => p.map(v => Math.round(v * 10));
  for (const { tags: t } of ways) if (t?.name && grades.includes(t['piste:difficulty'])) named.set(t.name, t['piste:difficulty']);
  for (const { tags: t, geometry } of ways) {
    if (!t || !geometry || geometry.length < 2 || !geometry.every(p => Number.isFinite(p?.lat) && Number.isFinite(p.lon))) continue;
    const p = geometry.map(q => toLocal(origin, q.lat, q.lon)), mid = p[p.length >> 1];
    const zone = zones.findIndex(r => inside(r, ...mid) || p.some(q => inside(r, ...q)));
    if (zone < 0) continue;
    const type = t['piste:type'], road = /^(service|track)$/.test(t.highway);
    const kind = type === 'downhill' ? 'run' : type === 'nordic' ? 'nordic' : type === 'ski_jump' ? 'jump' : type === 'snow_park' ? 'park' :
      type === 'yes' || (road && !t.service) ? 'track' : '';
    if (!kind) continue;
    const area = t.area === 'yes', grade = grades.indexOf(t['piste:difficulty'] ?? named.get(t.name)) + 1;
    const name = label(t['piste:name'] || t.name), fallback = grade >= 4 ? 16 : grade === 3 ? 26 : 21;
    const half = kind === 'track' ? 4 : kind === 'nordic' ? 3 : kind === 'jump' ? 6 : 0;
    const line = [];
    for (const [i, q] of p.entries()) {
      const r = area ? 0 : half || width(q, p[i - 1] ?? q, p[i + 1] ?? q, road ? 12.5 : fallback);
      line.push(...dm([...q, r]));
    }
    const gladed = area && kind === 'run' && t.gladed === 'yes';
    runs.push({ name, zone, kind, grade, area, gladed: gladed || undefined, line: via && kind === 'run' && !area ? pass(line, via) : line });
  }
  if (!runs.some(r => r.kind === 'run' || r.kind === 'nordic')) throw Error('No ski runs within these boundaries.');
  console.log(runs.length, 'ski ways');
  return gzipSync(JSON.stringify({ at, hills: hills.map((h, i) => ({ name: h.name, ring: dm(zones[i].flat()) })), runs }));
}
