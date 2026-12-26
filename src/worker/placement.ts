import { RUN } from '../shared/blocks';
import { tileCorner, tileSize, type Origin } from '../shared/geo';
import { BIT, FIT, type Late, type TileData } from '../shared/types';
import type { Site } from './build';

// Build in the square's own metres. Even a small change of scale can put a
// sample on the next pixel of the aerial photo, or fit one more car in a row.
// Only the finished positions travel into the rider's frame, never the seeds.
export function placement(site: Site, origin: Origin, tx: number, ty: number) {
  const [x, z] = tileCorner(site.origin, tx, ty), [a, b] = tileCorner(origin, tx, ty), size = tileSize(site.origin);
  const k = site.origin.scale / origin.scale, dx = x - a * k, dz = z - b * k;
  // Bring the landmarks into the same frame as the map.
  const east = (v: number) => (v - dx) / k, south = (v: number) => (v - dz) / k;
  const point = <T extends { x: number; z: number }>(p: T) => ({ ...p, x: east(p.x), z: south(p.z) });
  const line = <T extends number[]>(p: T) => p.map((v, i) => i % 2 ? south(v) : east(v)) as T;
  const spot = ([x, z, r]: [number, number, number]): [number, number, number] => [east(x), south(z), r];
  const here: Site = {
    ...site, origin, clear: site.clear.map(spot), known: site.known.map(([x, z, ...rest]) => [east(x), south(z), ...rest]),
    rails: site.rails.map(line), plain: site.plain?.map(line),
    stadiums: site.stadiums?.map(m => ({ ...point(m), outline: line(m.outline) })),
    frontages: site.frontages?.map(m => ({ ...point(m), level: m.level && point(m.level), free: m.free?.map(spot),
      wall: m.wall && line(m.wall), unlit: m.unlit?.map(line), lights: m.lights?.map(([x, y, z, ...l]) => [east(x), y, south(z), ...l]) })),
    floors: site.floors?.map(f => ({ ...point(f), own: f.own.map(line), bed: f.bed && { ...f.bed, f: point(f.bed.f) },
      slabs: f.slabs.map(s => ({ ...s, p: line(s.p), f: point(s.f) })), kerbs: f.kerbs.map(c => ({ ...c, p: line(c.p) })) })),
  };

  // Positions measured from the tile corner only need the scale. Those
  // measured from the origin also need the offset. Heights are always metres.
  function move(p: Float32Array | undefined, stride: number, gap = 2, start = 0, local = false) {
    if (!p || (local && k === 1)) return;
    const u = local ? 0 : dx, v = local ? 0 : dz;
    for (let i = start; i < p.length; i += stride) { p[i] = p[i] * k + u; p[i + gap] = p[i + gap] * k + v; }
  }
  const local = (p: Float32Array | undefined, stride: number, gap = 2, start = 0) => move(p, stride, gap, start, true);
  function meshes({ meshes }: Pick<TileData, 'meshes'>) {
    for (const m of Object.values(meshes)) if (m) {
      local(m.pos, 3); local(m.runs, RUN); local(m.runs, RUN, 2, 3);
    }
  }
  function plants(d: Pick<TileData, 'trees' | 'yard' | 'posts' | 'groves'>) {
    // The simple trees and the detailed ones both choose their colours later.
    const p = d.trees, groves = d.groves = new Float32Array(p.length / 3);
    for (let i = 0; i < p.length; i += 6) { groves[i / 3] = p[i]; groves[i / 3 + 1] = p[i + 2]; }
    move(p, 6); move(d.yard, 8); move(d.posts, 4, 1);
  }
  function place(p: { x: number; z: number }) { p.x = p.x * k + dx; p.z = p.z * k + dz; }
  function tile(d: TileData) {
    d.x = x; d.z = z; d.size = size;
    meshes(d);
    if (d.lod === 2) return d;
    plants(d);
    local(d.faces, 12, 1); local(d.faces, 12, 1, 2); local(d.fits, FIT, 1); local(d.fits, FIT, 1, 2);
    local(d.bits, BIT); local(d.bits, BIT, 2, 3); local(d.flues, 3); local(d.drifts?.pos, 3);
    // Late trees still need the original rings.
    if (d.fields) d.fields = d.fields.map(field => field.map(ring => ring.map(v => v * k)));
    move(d.cars, 7); move(d.lamps, 5); move(d.glows, 5); move(d.signals, 5); move(d.things, 6); move(d.floods, 10);
    move(d.solid, 2, 1); move(d.tall, 2, 1); move(d.strewn, 7); move(d.poles, 5); move(d.wires, 7); move(d.wires, 7, 2, 3);
    move(d.courts, 5, 1); move(d.courts, 5, 1, 2);
    for (const r of d.roads) {
      move(r.pts, 3);
      if (r.lanes) r.lanes.ends = r.lanes.ends.map((v, i) => v * k + (i % 2 ? dz : dx));
    }
    for (const s of d.streets) move(s.pts, 2, 1);
    for (const list of [d.shops, d.hangs, d.boards, d.emblems, d.locals, d.areas]) for (const p of list) place(p);
    for (const c of d.corners) { place(c); c.px = c.px * k + dx; c.pz = c.pz * k + dz; c.plates.forEach(place); }
    return d;
  }
  function late(d: Late) { meshes(d); if (d.grown) plants(d.grown); return d; }
  return { here, tile, late };
}
