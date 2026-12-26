import { clamp } from '../shared/geo';
import { DIRT, type Ground, PLAIN, type Surf } from './geom';
import { type Line, spot } from './streets';
import { Trim } from './trim';
import { RAIL } from './ways';

// Steps on the ground. The ground itself knows only slopes, so the steps lie on top of it: every flight starts on the
// ground, climbs faster than the hill does, and waits on a landing until the hill has caught up.

const RISER = 0.165, TREAD = 0.34, STEEP = RISER / TREAD, /** How far a landing may stand above the hill. */ HIGH = 0.34;
/** Above the ground: a little more than anything else that lies there. */
const LIFT = 0.06, CHEEK = 0.16, IRON = 0x7d8183;

export interface Flights { /** The way over each stairway, x, y and z of its bends, and half its width. */ ways: { pts: number[]; half: number }[]; /** Its railings, that nobody can pass. */ solid: number[] }

/** How far a point is away from the middle of a street. */
function apart(l: Line, x: number, z: number): number {
  let d = Infinity;
  for (let i = 2; i < l.p.length; i += 2) {
    const ax = l.p[i - 2], az = l.p[i - 1], ex = l.p[i] - ax, ez = l.p[i + 1] - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
    d = Math.min(d, Math.hypot(ax + ex * t - x, az + ez * t - z));
  }
  return d;
}

/** Lays steps wherever the map has a stairway and the ground climbs, and on the way to front doors. under: whether something passes above, for then the stairs belong to a bridge. */
export function stairs(lines: Line[], doors: Line[], g: Ground, under: (x: number, z: number) => boolean, out: Surf, bits: number[]): Flights {
  const made: Flights = { ways: [], solid: [] }, trim = new Trim(out, bits), streets = lines.filter((l) => l.rank > 1 && l.rank !== RAIL).map((l) => ({ l, x: l.p.filter((_, i) => i % 2 === 0), z: l.p.filter((_, i) => i % 2) })).map(({ l, x, z }) => ({ l, x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z), wide: l.half + l.walk + 0.05 }));
  for (const [n, l] of [...lines, ...doors].entries()) {
    if (!l.steps || l.len < 1) continue;
    // A single step needs no stairway around it.
    if (Math.abs(g.height(l.p[0], l.p[1]) - g.height(l.p[l.p.length - 2], l.p[l.p.length - 1])) < 0.4) continue;
    const own = n >= lines.length;
    const mid = spot(l, l.len / 2), close = streets.filter((o) => { const r = l.len / 2 + o.wide + 2; return mid.x > o.x0 - r && mid.x < o.x1 + r && mid.z > o.z0 - r && mid.z < o.z1 + r && apart(o.l, mid.x, mid.z) < r; });
    const free = (x: number, z: number) => x > 0 && z > 0 && x < g.size && z < g.size && !under(x, z) && !close.some((o) => apart(o.l, x, z) < o.wide);
    const w = l.half - CHEEK, tread = l.dirt ? 0x8a7459 : l.stone ? 0x98948a : 0xa9a69f, front = l.dirt ? 0x54432f : l.stone ? 0x827e75 : 0x8f8c84;
    for (let i = 1; i < l.s.length; i++) {
      // Always uphill.
      const L = l.s[i] - l.s[i - 1], o = i * 2, down = g.height(l.p[o], l.p[o + 1]) < g.height(l.p[o - 2], l.p[o - 1]), [ax, az, bx, bz] = down ? [l.p[o], l.p[o + 1], l.p[o - 2], l.p[o - 1]] : [l.p[o - 2], l.p[o - 1], l.p[o], l.p[o + 1]];
      if (L < 0.7) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, at = (s: number, off: number): [number, number] => [ax + dx * s - dz * off, az + dz * s + dx * off];
      const top = (s: number) => Math.max(...[-w, 0, w].map((e) => g.height(...at(s, e)))) + LIFT, V = (s: number, off: number, y: number): [number, number, number] => { const [x, z] = at(s, off); return [x, y, z]; };
      let pts: number[] = [];
      const end = () => { if (pts.length > 3) made.ways.push({ pts, half: w }); pts = []; };
      for (let s = 0, e = 0; s < L - 0.3; s = e) {
        const look = Math.min(L, s + 4), climb = (top(look) - top(s)) / (look - s);
        if (climb < 0.07) { e = s + 1; end(); continue; }
        const many = clamp(Math.floor(HIGH / (RISER * Math.max(0.05, 1 - climb / STEEP))), 3, 11), run = (many * RISER) / climb;
        e = L - s < run * 1.4 ? L : s + run;
        const y0 = top(s), y1 = top(e), n = Math.round((y1 - y0) / RISER);
        if (n < 1 || !free(...at(s, 0)) || !free(...at(e, 0))) { e = s + 0.3; end(); continue; }
        const first = !pts.length, h = (y1 - y0) / n, deep = Math.min(TREAD, (e - s) / n), full = s + n * deep;
        for (let k = 0; k < n; k++) {
          const a = s + k * deep, b = k === n - 1 ? e : a + deep, y = y0 + (k + 1) * h;
          const base = own && first && !k ? Math.min(g.height(...at(a, -w)), g.height(...at(a, w))) - .15 : y - h - .02;
          trim.face(V(a, -w, base), V(a, w, base), V(a, w, y), V(a, -w, y), [-dx, 0, -dz], front);
          trim.face(V(a, -w, y), V(a, w, y), V(b, w, y), V(b, -w, y), [0, 1, 0], tread, l.dirt ? DIRT : PLAIN, a);
        }
        if (first) pts.push(...V(s, 0, y0 - LIFT));
        pts.push(...V(full, 0, y1 - LIFT));
        if (e - full > 0.05) pts.push(...V(e, 0, y1 - LIFT));
        // Low walls along both sides hold the steps, and most carry a railing.
        for (const side of [-1, 1]) {
          const n0: [number, number, number] = [-dz * side, 0, dx * side], n1: [number, number, number] = [dz * side, 0, -dx * side], p = w * side, q = l.half * side, more = l.dirt ? 0 : 0.2;
          const rail = !own || (side > 0 && y1 - y0 >= .6), r = q - (CHEEK / 2) * side;
          // Close the end of each garden wall at the walk, even on a cross slope.
          if (own && first) {
            const foot = Math.min(g.height(...at(s, p)), g.height(...at(s, q))) - .15;
            trim.face(V(s, p, foot), V(s, q, foot), V(s, q, y0 + more), V(s, p, y0 + more), [-dx, 0, -dz], tread);
          }
          for (const [a, b, ya, yb] of [[s, full, y0, y1], [full, e, y1, y1]]) {
            if (b - a < 0.05) continue;
            const foot = (t: number) => g.height(...at(t, q)) - 0.15;
            trim.face(V(a, q, Math.min(foot(a), ya)), V(b, q, Math.min(foot(b), yb)), V(b, q, yb + more), V(a, q, ya + more), n0, l.dirt ? front : tread);
            trim.face(V(a, p, ya + more), V(b, p, yb + more), V(b, q, yb + more), V(a, q, ya + more), [0, 1, 0], l.dirt ? front : tread);
            if (l.dirt) continue;
            trim.face(V(a, p, ya - 0.05), V(b, p, yb - 0.05), V(b, p, yb + more), V(a, p, ya + more), n1, tread);
            if (!rail) continue;
            for (const up of [0.62, 0.95]) trim.bar(V(a, r, ya + up), V(b, r, yb + up), 0.024, IRON);
            trim.bar(V(a, r, ya + 0.1), V(a, r, ya + 0.95), 0.026, IRON);
          }
          if (!l.dirt) {
            made.solid.push(...at(s, q), ...at(e, q));
            if (rail && L - e < 0.05) trim.bar(V(e, r, y1 + 0.1), V(e, r, y1 + 0.95), 0.026, IRON);
          }
        }
      }
      end();
    }
  }
  return made;
}
