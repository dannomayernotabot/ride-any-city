import { hash } from '../shared/geo';
import { type Line, spot, type Spot, type Taken, yawOf } from './streets';

/** A parking bay is this wide and this deep, in metres. */
const WIDE = 2.7, DEEP = 5.1;
export interface Bay { /** The middle of the bay. */ x: number; z: number; /** Which way it points, away from the lane. */ dx: number; dz: number; /** A car stands here, with this number for its kind and colour, or -1. */ car: number; yaw: number }

/** Parking bays on both sides of the lanes in a car park, where there is open asphalt beside them. The map knows the lanes, the aerial photo the asphalt.
 * Returns the bays and the lines between them, each from the lane outwards. */
export function baysOf(lines: Line[], open: (x: number, z: number) => boolean, taken: Taken, seed: number): { bays: Bay[]; marks: [number, number, number, number][] } {
  const bays: Bay[] = [], marks: [number, number, number, number][] = [], full = new Set<number>(), cell = (q: Spot) => Math.floor(q.x / 1.6) * 65536 + Math.floor(q.z / 1.6);
  lines.forEach((l, n) => {
    if (l.rank !== 1 || l.dirt || l.len < 12) return;
    for (const side of [-1, 1]) {
      const at = (s: number, d: number) => spot(l, s, side * (l.half + 0.2 + d));
      const free = (s: number) => [0.4, 1.5, DEEP / 2, 3.7, DEEP - 0.3].every((d) => [0.3, WIDE / 2, WIDE - 0.3].every((e) => { const q = at(s + e, d); return open(q.x, q.z) && !full.has(cell(q)) && !taken(l, s + e, side * (l.half + 0.2 + d), 0.3, 1, true); }));
      const row: { s: number; q: Spot }[] = [], busy = 0.25 + 0.6 * hash(seed + n, side + 5);
      const end = () => {
        // Two or three free spots are a driveway or a corner, not a row to park in.
        if (row.length > 3) for (const [i, { s, q }] of row.entries()) {
          const dx = -q.dz * side, dz = q.dx * side, r = hash(seed + n * 7 + side, i), nose = hash(seed + n, i * 3 + side) < 0.78 ? 1 : -1;
          bays.push({ x: q.x, z: q.z, dx, dz, car: r < busy ? hash(seed + i, n * 5 + side) : -1, yaw: yawOf(dx * nose, dz * nose) + (hash(seed + i * 3, n + side) - 0.5) * 0.06 });
          for (const e of i ? [WIDE] : [0, WIDE]) { const a = at(s + e, 0), b = at(s + e, DEEP); marks.push([a.x, a.z, b.x, b.z]); }
          for (const d of [0.4, 2, 3.4, DEEP - 0.3]) for (const e of [0.4, WIDE / 2, WIDE - 0.4]) full.add(cell(at(s + e, d)));
        }
        row.length = 0;
      };
      for (let s = 1; s + WIDE < l.len - 1; s += WIDE) {
        const q = at(s + WIDE / 2, DEEP / 2);
        // Neighbours share cells even on a straight row. On a bend their centres come too close.
        if (free(s) && !row.some((b) => (q.x - b.q.x) ** 2 + (q.z - b.q.z) ** 2 < 2.4 ** 2)) row.push({ s, q });
        else end();
      }
      end();
    }
  });
  return { bays, marks };
}
