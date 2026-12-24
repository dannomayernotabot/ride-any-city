import { clamp, hash } from '../shared/geo';
import type { Region } from '../shared/region';
import { PLOT, RISE } from '../shared/types';
import { HOME, type House } from './buildings';
import { BLOCK, GRASS, type Ground, HOUSE, type Mask, MULCH, PLAIN, ROAD, ROCK, type Surf, WATER } from './geom';
import { type Line, spot } from './streets';
import { Trim } from './trim';
import { RAIL } from './ways';
import type { Strew } from './yards';

// Where a street is cut into a hill the gardens beside it lie higher than its sidewalk. A low wall holds them there, of
// concrete or of rough stones, and behind it the garden is level up to where the hill has reached the same height.

const EVERY = 1.5, /** As far back as a garden is levelled. */ BACK = 6, THICK = 0.2;

export interface Banks { /** How much higher than the ground a garden lies there. */ over: (x: number, z: number) => number; /** Nobody passes a wall. */ solid: number[] }

/** Walls and raised beds along the sidewalks. The way to a front door stays open. */
export function banks(lines: Line[], houses: House[], g: Ground, mask: Mask, region: Region, seed: number, walls: Surf, beds: Surf, bits: number[], lawn: number, plant: Strew): Banks {
  const raised = new Map<number, number>(), id = (x: number, z: number) => Math.floor(x) * 4096 + Math.floor(z), solid: number[] = [], out: Banks = { over: (x, z) => raised.get(id(x, z)) ?? 0, solid };
  // Whole hillsides of concrete are the custom only where the winters are wet and the plots are cut into the hill.
  const custom = region.conifer > 0.3 ? 0.78 : region.europe || region.cc === 'jp' ? 0.7 : 0.35, stony = new Trim(walls, bits), soil = new Trim(beds, bits);
  const doors = new Map<number, House[]>();
  for (const b of houses) if (b.front && b.style === HOME) { const k = Math.floor(b.front.x / 16) * 4096 + Math.floor(b.front.z / 16), l = doors.get(k); if (l) l.push(b); else doors.set(k, [b]); }
  /** Is it on the way from the sidewalk to a front door? */
  const door = (x: number, z: number) => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const { front: f } of doors.get((Math.floor(x / 16) + i) * 4096 + Math.floor(z / 16) + j) ?? []) {
      const ex = x - f!.x, ez = z - f!.z, d = ex * f!.nx + ez * f!.nz;
      if (Math.abs(ex * -f!.nz + ez * f!.nx) < 0.9 && d > 0 && d < 24) return true;
    }
    return false;
  };
  interface Post { x: number; z: number; y: number; top: number; deep: number; nx: number; nz: number }
  for (const [nth, l] of lines.entries()) if (l.rank > 1 && l.rank !== RAIL && l.walk > 0.8) for (const side of [-1, 1]) {
    let run: Post[] = [], plot = -1, look = 0;
    // What is shorter than three metres is no wall, only two ends of one.
    const done = (s: number) => {
      if (run.length > 2) for (const [i, p] of run.entries()) { if (!i || i === run.length - 1) shut(p, p.nx, p.nz, look); if (i) piece(run[i - 1], p, p.nx, p.nz, look, s - (run.length - i) * EVERY); }
      run = [];
    };
    for (let s = 0; s <= l.len; s += EVERY) {
      const q = spot(l, s, side * (l.half + l.walk + 0.05)), nx = -q.dz * side, nz = q.dx * side, k = Math.floor(s / 12.4);
      if (k !== plot) { plot = k; done(s); look = hash(seed + side, nth, k); }
      const now = look < custom ? post(q.x, q.z, nx, nz) : null;
      if (now) run.push(now); else done(s);
    }
    done(l.len);
  }
  return out;

  function post(x: number, z: number, nx: number, nz: number): Post | null {
    if (x < 1 || z < 1 || x > g.size - 1 || z > g.size - 1) return null;
    const y = g.height(x, z), climb = (g.height(x + nx * 3.5, z + nz * 3.5) - y) / 3.5;
    if (climb < 0.1 || (mask.at(x + nx * 0.7, z + nz * 0.7) | mask.at(x + nx * 1.6, z + nz * 1.6)) & (ROAD | HOUSE | WATER)) return null;
    // Only in front of a house.
    let home = 0;
    for (const d of [3, 5, 7, 9, 12, 15]) { const m = mask.at(x + nx * d, z + nz * d); if (m & ROAD) return null; if (m & HOUSE) { if (m & BLOCK) return null; home = d; break; } }
    if (!home || door(x, z)) return null;
    let top = y + RISE.walk + clamp(climb * 2.6, 0.3, 0.95), deep = 0.5;
    const most = Math.min(BACK, home - 2);
    while (deep < most && g.height(x + nx * deep, z + nz * deep) < top) deep += 0.4;
    top = Math.min(top, g.height(x + nx * deep, z + nz * deep) + 0.02);
    return top - y < 0.42 ? null : { x, z, y, top, deep, nx, nz };
  }
  function piece(a: Post, b: Post, nx: number, nz: number, look: number, s: number) {
    const rough = look > custom * 0.6, bed = (look * 57) % 1 < 0.55, high = rough ? 0 : 0.06, [tone, kind] = rough ? [0x6f6c66, ROCK] : [look < custom * 0.12 ? 0x8a5a48 : 0x9b978d, PLAIN];
    const V = (p: Post, d: number, y: number): [number, number, number] => [p.x + nx * d, y, p.z + nz * d];
    stony.face(V(a, 0, a.y - 0.1), V(b, 0, b.y - 0.1), V(b, 0, b.top + high), V(a, 0, a.top + high), [-nx, 0, -nz], tone, kind, s);
    stony.face(V(a, 0, a.top + high), V(b, 0, b.top + high), V(b, THICK, b.top + high), V(a, THICK, a.top + high), [0, 1, 0], tone, PLAIN, s);
    soil.face(V(a, THICK, a.top), V(b, THICK, b.top), V(b, b.deep, g.height(b.x + nx * b.deep, b.z + nz * b.deep) + 0.024), V(a, a.deep, g.height(a.x + nx * a.deep, a.z + nz * a.deep) + 0.024), [0, 1, 0], bed ? 0x4d3c2d : lawn, bed ? MULCH : GRASS, s);
    solid.push(a.x, a.z, b.x, b.z);
    for (let d = 0.4; d < a.deep; d += 0.7) for (const [p, t] of [[a, 0], [b, 0.5]] as const) { const x = p.x + nx * (d + t * 0.3), z = p.z + nz * (d + t * 0.3); raised.set(id(x, z), Math.max(0, p.top - g.height(x, z))); }
    if (!bed) return;
    // What grows in the bed hangs over the wall a little.
    for (const d of [0.45, 1.35]) if (d < a.deep - 0.2) {
      const r = hash(Math.round(a.x * 9), Math.round(a.z * 9), d * 10), x = a.x + nx * (d + r * 0.2) + (b.x - a.x) * r, z = a.z + nz * (d + r * 0.2) + (b.z - a.z) * r;
      if (r < 0.8) plant(x, z, r * 40, 0.42 + ((r * 13) % 1) * 0.4, (r * 31) % 1 < 0.3 ? PLOT.fern : (r * 31) % 1 < 0.42 ? PLOT.bloom : PLOT.bush, (r * 77) % 1, g.height(x, z) - a.top);
    }
  }
  /** The end of a wall, that follows the bed back into the hill. */
  function shut(p: Post, nx: number, nz: number, look: number) {
    const rough = look > custom * 0.6, V = (d: number, y: number): [number, number, number] => [p.x + nx * d, y, p.z + nz * d], end = g.height(p.x + nx * p.deep, p.z + nz * p.deep);
    for (const s of [-1, 1]) stony.face(V(0, p.y - 0.1), V(p.deep, end - 0.1), V(p.deep, end + 0.02), V(0, p.top + (rough ? 0 : 0.06)), [-nz * s, 0, nx * s], rough ? 0x6f6c66 : 0x9b978d, rough ? ROCK : PLAIN);
  }
}
