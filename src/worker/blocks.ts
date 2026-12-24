import { hash } from '../shared/geo';
import { PLOT } from '../shared/types';
import { FORMED, type Ground, HOUSE, type Mask, MULCH, PLAIN, ROAD, type Surf, WATER } from './geom';
import { Trim } from './trim';
import type { Strew } from './yards';

// A park built of concrete, as they were around 1975: blocks of different heights that push into each other, cast
// between rough boards, with trees and ivy growing out of them. Freeway Park in Seattle is the first of its kind.

const ONE = 3.1, HIGH = [0, 0.5, 0.95, 1.55, 2.4, 3.3];

/** x, z, radius and turn of such a park. Returns the outlines nobody can pass. */
export function blocks([x, z, r, turn]: number[], g: Ground, mask: Mask, seed: number, out: Surf, beds: Surf, bits: number[], plant: Strew): number[] {
  const solid: number[] = [], stone = new Trim(out, bits), soil = new Trim(beds, bits), c = Math.cos(turn), s = Math.sin(turn), n = Math.ceil(r / ONE);
  const at = (u: number, v: number): [number, number] => [x + u * c - v * s, z + u * s + v * c];
  /** Smooth chance, so that high blocks stand together and low ones lead up to them. */
  const swell = (i: number, j: number) => { const a = i / 3.4, b = j / 3.4, p = Math.floor(a), q = Math.floor(b), f = a - p, h = b - q, k = (m: number, o: number) => hash(seed + 5, p + m, q + o); return (k(0, 0) * (1 - f) + k(1, 0) * f) * (1 - h) + (k(0, 1) * (1 - f) + k(1, 1) * f) * h; };
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const d = Math.hypot(i, j) / n, own = (k: number) => hash(seed + k, i + 300, j + 300);
    if (d > 1) continue;
    const step = Math.floor((swell(i, j) + (own(1) - 0.5) * 0.35) * 7.4 - 1.7 - d * d * 1.5);
    if (step < 1) continue;
    const u = i * ONE, v = j * ONE, a = ONE * (0.5 + own(2) * 0.16), b = ONE * (0.5 + own(3) * 0.16), ends = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([p, q]) => at(u + p, v + q));
    // Beside every path stays room.
    if (ends.some(([p, q]) => p < 1 || q < 1 || p > g.size - 1 || q > g.size - 1) || [...ends, at(u, v), at(u - a, v), at(u + a, v), at(u, v - b), at(u, v + b)].some(([p, q]) => mask.at(p, q) & (ROAD | HOUSE | WATER))) continue;
    const ground = ends.map(([p, q]) => g.height(p, q)), foot = Math.min(...ground) - 0.2, top = Math.max(...ground) + HIGH[Math.min(5, step)] + own(4) * 0.12, bed = step < 5 && own(5) < 0.62, tone = own(6) < 0.3 ? 0x8d877b : 0x989286;
    ends.forEach(([p, q], k) => {
      const [e, f] = ends[(k + 1) % 4], l = Math.hypot(e - p, f - q), nx = (f - q) / l, nz = -(e - p) / l;
      stone.face([p, foot, q], [e, foot, f], [e, top, f], [p, top, q], [nx, 0, nz], tone, FORMED, i * 7 + j * 3 + k);
      solid.push(p, q, e, f);
    });
    const V = (p: number, q: number, y: number): [number, number, number] => { const [e, f] = at(u + p, v + q); return [e, y, f]; }, up: [number, number, number] = [0, 1, 0];
    if (!bed) { stone.face(V(-a, -b, top), V(a, -b, top), V(a, b, top), V(-a, b, top), up, tone, PLAIN); continue; }
    // A rim, and soil a hand below it.
    const w = 0.24, y = top - 0.13;
    for (const [p0, q0, p1, q1] of [[-a, -b, a, -b + w], [-a, b - w, a, b], [-a, -b + w, -a + w, b - w], [a - w, -b + w, a, b - w]]) stone.face(V(p0, q0, top), V(p1, q0, top), V(p1, q1, top), V(p0, q1, top), up, tone, PLAIN);
    soil.face(V(-a + w, -b + w, y), V(a - w, -b + w, y), V(a - w, b - w, y), V(-a + w, b - w, y), up, 0x43372a, MULCH);
    for (let k = 0; k < 4; k++) { const [p, q] = at(u + (k & 1 ? 0.55 : -0.55) * a, v + (k & 2 ? 0.55 : -0.55) * b), h = own(10 + k); if (h < 0.85) plant(p, q, h * 40, 0.45 + own(20 + k) * 0.55, h < 0.3 ? PLOT.fern : PLOT.bush, own(30 + k), g.height(p, q) - y); }
  }
  return solid;
}
