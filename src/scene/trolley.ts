import { clamp, mix } from '../shared/geo';
import type { Road } from '../shared/types';
import type { Many } from './many';
import type { Transit } from './transit';

type V = [number, number, number];
type Pair = [V, V];
type Wire = (a: number[], b: number[], kind: number) => void;
interface Lane { x: number; z: number; dx: number; dz: number; pair: Pair; next: Lane[]; incoming: number; anchors?: Pair }
type Across = [Lane | null, Lane | null];
const HIGH = 5.5, GAUGE = 0.3;
const between = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** The two shoes travel together, even where a bus swings wide or the road changes grade. */
export class Trolley {
  private spans: [Lane, Lane][] = [];
  shoes = (p: V, dx: number, dz: number): Pair | null => {
    let best = 9, hit: [Lane, Lane] | null = null, at = 0;
    for (const span of this.spans) {
      const [a, b] = span;
      if (Math.abs(p[0] - a.x) > 45 || Math.abs(p[2] - a.z) > 45) continue;
      const u = b.x - a.x, v = b.z - a.z, l = u * u + v * v, along = u * dx + v * dz;
      if (along <= 0 || along * along < 0.45 * l) continue;
      const x = p[0] - a.x, z = p[2] - a.z, t = clamp((x * u + z * v) / l, 0, 1), h = p[1] + HIGH - mix(a.pair[0][1], b.pair[0][1], t);
      const cost = (x - u * t) ** 2 + (z - v * t) ** 2 + h * h + 2 * (1 - along * along / l);
      if (cost < best) { best = cost; hit = span; at = t; }
    }
    if (!hit) return null;
    const [a, b] = hit;
    return [between(a.pair[0], b.pair[0], at), between(a.pair[1], b.pair[1], at)];
  };

  hang(transit: Transit, x: number, z: number, masts: Many, wire: Wire) {
    const { streets } = transit, { world } = streets, runs = new Map<string, Across[]>(), supports: number[] = [];
    this.spans.length = 0;
    const lane = (x: number, z: number, dx: number, dz: number, y: number): Lane => {
      const at = (e: number): V => [x - dz * e, y, z + dx * e];
      return { x, z, dx, dz, pair: [at(-GAUGE), at(GAUGE)], next: [], incoming: 0 };
    };
    const suspend = (q: Lane): V => {
      const top: V = [q.x, q.pair[0][1] + 0.37, q.z];
      for (const shoe of q.pair) { const clip = between(shoe, top, 0.26); wire(top, clip, 4); wire(clip, shoe, 5); }
      return top;
    };
    // Find each carriageway separately. One map way can cover many blocks, including a turn off the line.
    const cross = (x: number, z: number, dx: number, dz: number, hold: boolean): Across => {
      const both: Across = [null, null], best = [14, 14], roads: { r: Road; x: number; z: number; y: number; dx: number; dz: number }[] = [];
      // On divided streets the other side can be in the next cell.
      for (const tile of world.around(x, z, 15)) for (const off of [0, -7, 7]) {
        if (off && best[off < 0 ? 1 : 0] < 5) continue;
        for (const deck of [false, true]) for (const id of (deck ? tile.decks : tile.lanes).get(x - dz * off, z + dx * off)) {
          const { road: r, i } = (deck ? tile.deckSegs : tile.laneSegs)[id]; if (r.rank < 2 || r.rank > 5 || r.dirt) continue;
          const p = r.pts, u = p[i + 3] - p[i], v = p[i + 5] - p[i + 2], l = Math.sqrt(u * u + v * v), dot = u * dx + v * dz;
          if (!l || Math.abs(dot) < 0.8 * l) continue;
          const t = clamp(((x - p[i]) * u + (z - p[i + 2]) * v) / (l * l), 0, 1), a = p[i] + u * t, b = p[i + 2] + v * t;
          const d = Math.sqrt((a - x) ** 2 + (b - z) ** 2) + 10 * (1 - Math.abs(dot) / l) + (r.rank === 2 ? 3 : 0);
          for (let k = 0; k < 2; k++) {
            const dir = (k ? -1 : 1) * Math.sign(dot);
            if (d >= best[k] || (r.oneway && dir < 0)) continue;
            best[k] = d; roads[k] = { r, x: a, z: b, y: mix(p[i + 1], p[i + 4], t), dx: u / l, dz: v / l };
          }
        }
      }
      if (!roads.length) return both;
      roads.forEach(({ r, x, z, y, dx: u, dz: v }, k) => {
        const dir = (k ? -1 : 1) * Math.sign(dx * u + dz * v), off = transit.place(r, dir, 'trolley'), X = x - v * off, Z = z + u * off;
        both[k] = lane(X, Z, dir * u, dir * v, world.floor(X, Z, y + 0.8).y + HIGH);
      });
      if (!hold || masts.n + 2 > masts.max) return both;
      // Find both sidewalks before planting either mast. Slide past driveways and kerb ramps.
      const mast = (side: number): V | null => {
        const { r, x, z, y, dx: u, dz: v } = roads[side > 0 ? 0 : 1] ?? roads[0] ?? roads[1], sign = side * Math.sign(dx * u + dz * v);
        if (r.bridge) return [x - v * sign * r.half, y + 6.9, z + u * sign * r.half];
        for (const s of [0, 3, -3, 6, -6, 9, -9]) for (let d = r.half + 0.55; d < r.half + 5; d += 0.8) {
          const a = x + u * s - v * sign * d, b = z + v * s + u * sign * d;
          if (transit.mastSite(r, a, b) && !world.push({ x: a, z: b }, 0.26)) return [a, streets.ground(a, b) + 6.85, b];
        }
        return null;
      };
      const left = mast(-1), right = left && mast(1);
      if (left && right) {
        for (const p of [left, right]) masts.add(p[0], p[1] - 6.9, p[2], 0);
        supports.push(x, z);
        let last = left;
        for (const q of [both[1], both[0]]) if (q) {
          const top = suspend(q); q.anchors = [left, right]; wire(last, top, 4); last = top;
        }
        wire(last, right, 4);
      }
      return both;
    };
    // Sample between named corners, independent of road splits and tile boundaries.
    const run = (ax: number, az: number, bx: number, bz: number): Across[] => {
      if (Math.min(ax, bx) > x + 290 || Math.max(ax, bx) < x - 290 || Math.min(az, bz) > z + 290 || Math.max(az, bz) < z - 290) return [];
      const key = `${ax},${az},${bx},${bz}`, have = runs.get(key); if (have) return have;
      const l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l, n = Math.max(1, Math.round(l / 30)), out: Across[] = [];
      for (let i = 1; i < 2 * n; i++) {
        const s = i * l / (2 * n), u = ax + dx * s, v = az + dz * s;
        if ((u - x) ** 2 + (v - z) ** 2 < 290 ** 2) out.push(cross(u, v, dx, dz, !!(i % 2)));
      }
      runs.set(key, out); runs.set(`${bx},${bz},${ax},${az}`, out.map(([a, b]): Across => [b, a]).reverse());
      return out;
    };
    const span = (a: Lane, b: Lane) => { this.spans.push([a, b]); for (const i of [0, 1]) wire(a.pair[i], b.pair[i], 2); };
    // A switch has a long shoe guide on each wire and a tie between the two.
    const fork = (q: Lane, d: number) => {
      const tips = q.pair.map((p): V => [p[0] + q.dx * d, p[1] + 0.08, p[2] + q.dz * d]);
      wire(tips[0], tips[1], 5);
      for (const i of [0, 1]) wire(q.pair[i], tips[i], 5);
    };
    const join = (a: Lane, b: Lane) => {
      if (a.next.includes(b)) return;
      const l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 0.1 || l > 42) return;
      a.next.push(b); b.incoming++;
      if (a.next.length === 2) fork(a, -1.1);
      if (b.incoming === 2) fork(b, 1.1);
      if (a.dx * b.dx + a.dz * b.dz > 0.94) {
        // The crown of an intersection can be well above the chord on a hill.
        if (l > 22) {
          const X = (a.x + b.x) / 2, Z = (a.z + b.z) / 2, h = (a.pair[0][1] + b.pair[0][1]) / 2, y = world.floor(X, Z, h - HIGH + 0.8).y + HIGH;
          if (Math.abs(y - h) > 0.1) { const mid = lane(X, Z, (b.x - a.x) / l, (b.z - a.z) / l, y); span(a, mid); span(mid, b); return; }
        }
        span(a, b); return;
      }
      // The same tangents as the bus takes through the bend. Each shoe has its own radius.
      let last = a;
      for (let i = 1; i < 8; i++) {
        const t = i / 8, u = 1 - t, k = l * 0.42;
        const curve = (p: number, q: number, d: number, e: number) => mix(p, q, t * t * (1 + 2 * u)) + 3 * u * t * k * (u * d - t * e);
        const tangent = (p: number, q: number, d: number, e: number) => 2 * u * t * (q - p) + k * (u * (1 - 3 * t) * d + t * (1 - 3 * u) * e);
        const X = curve(a.x, b.x, a.dx, b.dx), Z = curve(a.z, b.z, a.dz, b.dz), dx = tangent(a.x, b.x, a.dx, b.dx), dz = tangent(a.z, b.z, a.dz, b.dz), len = Math.hypot(dx, dz) || 1;
        const next = lane(X, Z, dx / len, dz / len, world.floor(X, Z, mix(a.pair[0][1], b.pair[0][1], t) - HIGH + 0.8).y + HIGH);
        if (i === 4 && a.anchors && b.anchors) {
          // Pull the bend towards the corner from both sides of the crossing.
          const top = suspend(next), far = (p: V) => (p[0] - X) ** 2 + (p[2] - Z) ** 2;
          for (const [p, q] of [a.anchors, b.anchors]) wire(far(p) < far(q) ? p : q, top, 4);
        }
        span(last, next); last = next;
      }
      span(last, b);
    };
    for (const l of transit.lines) if (l.kind === 'trolley') {
      const prev: Across = [null, null];
      for (let i = 1; i < l.x.length; i++) for (const q of run(l.x[i - 1], l.z[i - 1], l.x[i], l.z[i])) {
        if (prev[0] && q[0]) join(prev[0], q[0]);
        if (prev[1] && q[1]) join(q[1], prev[1]);
        if (q[0]) prev[0] = q[0];
        if (q[1]) prev[1] = q[1];
      }
    }
    // Trams can share these masts for just part of a street.
    return (x: number, z: number) => {
      for (let i = 0; i < supports.length; i += 2) if ((x - supports[i]) ** 2 + (z - supports[i + 1]) ** 2 < 20 ** 2) return true;
      return false;
    };
  }
}
