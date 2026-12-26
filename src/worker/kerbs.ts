import { clamp } from '../shared/geo';
import { RISE } from '../shared/types';
import { area2, CHANNEL, type Ground, GUTTER, inside, KERBSTONE, minus, PLAIN, RILL, sides, SLABS, type Surf, turned, without } from './geom';
import { drainage, fallsAcross, mouth, type Point, runoff } from './runoff';
export { area2, inside, minus, sides, turned, without };
import { type Court, type Line, type Spot, spot } from './streets';
import { RAIL } from './ways';

// Pavements stand a step above the roadway. So they must be cut out wherever any street passes, and every edge
// that is left between the two gets a kerbstone. All shapes here are convex, which keeps the cutting simple.

interface Piece { poly: number[]; f: Spot; own: number; /** What it is made of. */ of: Line }
export interface Edge { ax: number; az: number; bx: number; bz: number; /** Away from the shape it bounds. */ nx: number; nz: number; /** The way into the roadway at both ends, so that bands along a bend join. */ ins?: number[]; of?: Line; /** Along the street, not the short piece of kerb. */ street?: Spot }

// A pavement may already be in many pieces. Collect the next cut in one list.
function subtract(parts: number[][], q: number[], s: number[]) {
  const out: number[][] = [];
  for (const p of parts) without(p, q, s, undefined, out);
  return out;
}

/** Finds shapes near a place. */
export class Near {
  private cells = new Map<number, number[]>(); private seen: number[] = []; private turn = 0;
  private last = NaN; private ids?: number[];
  readonly list: Piece[] = []; private all: [Piece, number[], number][] = []; private boxes: number[] = []; /** The sides, a centimetre further in. */ private tight: number[][] = [];
  add(p: Piece) {
    this.last = NaN;
    p.poly = turned(p.poly);
    const id = this.list.push(p) - 1, [a, b, c, d] = box(p.poly);
    this.boxes.push(a, b, c, d); this.seen.push(0);
    this.all.push([p, sides(p.poly), id]);
    for (let i = a >> 4; i <= c >> 4; i++) for (let j = b >> 4; j <= d >> 4; j++) { const k = (i + 512) * 4096 + j + 512, l = this.cells.get(k); if (l) l.push(id); else this.cells.set(k, [id]); }
  }
  /** A point belongs to one cell. No list of candidates or duplicate check needed. */
  holds(x: number, z: number): boolean {
    // A front path checks the same cell every forty centimetres, often an empty one.
    const key = ((x >> 4) + 512) * 4096 + (z >> 4) + 512;
    if (key !== this.last) { this.last = key; this.ids = this.cells.get(key); }
    const ids = this.ids;
    if (!ids) return false;
    const e = this.boxes;
    for (const id of ids) {
      const k = id * 4;
      if (x < e[k] || x > e[k + 2] || z < e[k + 1] || z > e[k + 3]) continue;
      const s = this.all[id][1];
      let i = 0;
      while (i < s.length && s[i] * x + s[i + 1] * z + s[i + 2] >= 0) i += 3;
      if (i === s.length) return true;
    }
    return false;
  }
  /** What is left of a shape beside those that go before it. They reach a centimetre under each other, so that no hairline shows between them. */
  left(p: number[], before: (o: Piece, id: number) => boolean): number[][] {
    let parts = [p];
    for (const [o, s, id] of this.at(p)) if (before(o, id)) {
      // Sidewalks and snow clearances never need the inset outline.
      const tight = this.tight[id] ??= s.map((v, i) => (i % 3 === 2 ? v - 0.01 : v));
      parts = subtract(parts, o.poly, tight);
      if (!parts.length) break;
    }
    return parts;
  }
  /** What is left of a kerb. Most short edges fit in one cell, so we can stop at the first full cover. */
  open(e: Edge, eps: number, free: [number, number][] = [[0, 1]]) {
    const { ax, az, bx, bz } = e, i = ax >> 4, j = az >> 4;
    if (i === bx >> 4 && j === bz >> 4) {
      const ids = this.cells.get((i + 512) * 4096 + j + 512);
      if (!ids) return free;
      const a = Math.min(ax, bx), b = Math.min(az, bz), c = Math.max(ax, bx), d = Math.max(az, bz), box = this.boxes;
      for (const id of ids) {
        const k = id * 4;
        if (box[k] > c || box[k + 2] < a || box[k + 1] > d || box[k + 3] < b) continue;
        const t = inside(e, this.all[id][1], eps);
        if (t) free = minus(free, t);
        if (!free.length) break;
      }
    } else for (const [, s] of this.at([ax, az, bx, bz])) {
      const t = inside(e, s, eps);
      if (t) free = minus(free, t);
      if (!free.length) break;
    }
    return free;
  }
  /** All shapes that may touch the box around q, each with its sides and its number. */
  at(q: number[]): [Piece, number[], number][] {
    const [a, b, c, d] = box(q), t = ++this.turn, e = this.boxes, out: [Piece, number[], number][] = [];
    for (let i = a >> 4; i <= c >> 4; i++) for (let j = b >> 4; j <= d >> 4; j++) {
      const ids = this.cells.get((i + 512) * 4096 + j + 512);
      if (!ids) continue;
      for (const id of ids) if (this.seen[id] !== t) {
        this.seen[id] = t;
        const k = id * 4;
        if (e[k] <= c && e[k + 2] >= a && e[k + 1] <= d && e[k + 3] >= b) out.push(this.all[id]);
      }
    }
    return out;
  }
}
function box(p: number[]): [number, number, number, number] {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); }
  return [a, b, c, d];
}
export function disc(x: number, z: number, r: number, n: number): number[] {
  const p: number[] = [];
  for (let i = 0; i < n; i++) p.push(x + Math.cos((i / n) * Math.PI * 2) * r, z + Math.sin((i / n) * Math.PI * 2) * r);
  return p;
}
function round(p: number[], x: number, z: number): Edge[] {
  return Array.from({ length: p.length / 2 }, (_, i) => { const k = (i * 2 + 2) % p.length, ax = p[i * 2], az = p[i * 2 + 1], bx = p[k], bz = p[k + 1], nx = (ax + bx) / 2 - x, nz = (az + bz) / 2 - z, l = Math.hypot(nx, nz) || 1; return { ax, az, bx, bz, nx: nx / l, nz: nz / l }; });
}

/** At a bridge the walks stop square to the deck. Both vectors point across the approach. */
export interface Approach extends Line { startDeck?: [number, number]; endDeck?: [number, number] }

/** At each bend the direction across the street, longer than one so that both pieces meet along one line; null where the bend is too sharp for that. */
function bends(l: Approach): ([number, number] | null)[] {
  const n = l.p.length / 2, out: ([number, number] | null)[] = [l.startDeck ?? null], reach = l.half + l.walk;
  for (let i = 1; i < n - 1; i++) {
    const a = l.s[i] - l.s[i - 1] || 1, b = l.s[i + 1] - l.s[i] || 1, ux = (l.p[i * 2] - l.p[i * 2 - 2]) / a, uz = (l.p[i * 2 + 1] - l.p[i * 2 - 1]) / a, vx = (l.p[i * 2 + 2] - l.p[i * 2]) / b, vz = (l.p[i * 2 + 3] - l.p[i * 2 + 1]) / b;
    const cos = ux * vx + uz * vz, tan = Math.sqrt(Math.max(0, (1 - cos) / (1 + cos + 1e-6)));
    out.push(cos > 0.6 && tan * reach < Math.min(a, b) * 0.48 ? [-(uz + vz) / (1 + cos), (ux + vx) / (1 + cos)] : null);
  }
  out.push(l.endDeck ?? null);
  return out;
}

export interface Plan { lines: Line[]; roads: Near; walks: Near; kerbs: Edge[]; rims: Edge[] }

/** Works out all roadways, pavements and corners of a tile before anything is drawn. */
export function planStreets(lines: Line[], courts: Court[][] = []): Plan {
  const plan: Plan = { lines, roads: new Near(), walks: new Near(), kerbs: [], rims: [] }, rounds: Piece[] = [], more: Piece[] = [];
  lines.forEach((l, nth) => {
    // A streetcar can leave traffic and run down the median. Neither
    // sidewalk should cover the track when the carriageways part.
    if (l.rank < 2 || (l.rank === RAIL && !l.tram)) return;
    const of = l, own = (nth % 5) * 0.0025, m = bends(l), all = l.half + l.walk;
    for (let i = 1; i < l.s.length; i++) {
      const o = i * 2 - 2, d = l.s[i] - l.s[i - 1];
      if (d < 0.02) continue;
      const [ax, az, bx, bz] = l.p.slice(o, o + 4), dx = (bx - ax) / d, dz = (bz - az) / d, M = m[i - 1] ?? [-dz, dx], N = m[i] ?? [-dz, dx], f = { x: ax - dx * l.s[i - 1], z: az - dz * l.s[i - 1], dx, dz };
      const band = (a: number, b: number) => [ax + M[0] * a, az + M[1] * a, bx + N[0] * a, bz + N[1] * a, bx + N[0] * b, bz + N[1] * b, ax + M[0] * b, az + M[1] * b];
      const edge = (a: number): Edge => { const s = Math.sign(a), e = band(a, a); return { ax: e[0], az: e[1], bx: e[2], bz: e[3], nx: -dz * s, nz: dx * s, ins: [-M[0] * s, -M[1] * s, -N[0] * s, -N[1] * s], of, street: f }; };
      plan.roads.add({ poly: band(-l.half, l.half), f, own, of });
      plan.kerbs.push(edge(-l.half), edge(l.half));
      if (l.walk) for (const s of [-1, 1]) {
        const p = band(s * l.half, s * all);
        plan.walks.add({ poly: p, f, own, of }); plan.rims.push(edge(s * all));
        if (i === 1 && m[0]) plan.rims.push({ ax: p[0], az: p[1], bx: p[6], bz: p[7], nx: -dx, nz: -dz });
        if (i === m.length - 1 && m[i]) plan.rims.push({ ax: p[2], az: p[3], bx: p[4], bz: p[5], nx: dx, nz: dz });
      }
      for (const c of courts[nth] ?? []) {
        const a = Math.max(c.from, l.s[i - 1]) - l.s[i - 1], b = Math.min(c.to, l.s[i]) - l.s[i - 1], A = a > 0 ? [-dz, dx] : M, B = b < d ? [-dz, dx] : N;
        if (b - a < 0.05) continue;
        // It reaches a little under the usual pavement, so that no hairline shows between the two.
        const at = (t: number, v: number[], o: number) => [ax + dx * t + v[0] * o * c.side, az + dz * t + v[1] * o * c.side], poly = [...at(a, A, all - 0.03), ...at(b, B, all - 0.03), ...at(b, B, c.far), ...at(a, A, c.far)];
        more.push({ poly, f, own, of });
        const rim = (p: number, q: number, nx: number, nz: number) => plan.rims.push({ ax: poly[p * 2], az: poly[p * 2 + 1], bx: poly[q * 2], bz: poly[q * 2 + 1], nx, nz });
        rim(2, 3, -dz * c.side, dx * c.side);
        if (a > 0 || i === 1) rim(3, 0, -dx, -dz);
        if (b < d || i === l.s.length - 1) rim(1, 2, dx, dz);
      }
    }
    for (let i = 0; i < l.p.length / 2; i++) if (!m[i]) {
      const x = l.p[i * 2], z = l.p[i * 2 + 1], q = spot(l, l.s[i]), f = { x: x - q.dx * l.s[i], z: z - q.dz * l.s[i], dx: q.dx, dz: q.dz }, a = disc(x, z, l.half, 18);
      plan.roads.add({ poly: a, f, own, of });
      for (const e of round(a, x, z)) { e.of = of; e.street = f; plan.kerbs.push(e); }
      if (l.walk) { const b = disc(x, z, all, 18); rounds.push({ poly: b, f, own, of }); plan.rims.push(...round(b, x, z)); }
    }
    // Rounded corners: the wedge between two streets that meet, up to a circle that touches both.
    for (const c of l.cross) {
      const o = lines[c.other];
      if (c.other < nth || o.rank < 2 || o.rank === RAIL) continue;
      const t = o.cross.find((k) => k.other === nth), a = spot(l, c.s);
      if (!t) continue;
      const b = spot(o, t.s), sin = Math.abs(a.dx * b.dz - a.dz * b.dx);
      if (sin < 0.35) continue;
      // A side street may stop just short of the avenue's centre line.
      // Set the rounded corner out from the through street in that case.
      const centre = o.main && (c.s === 0 || c.s === l.len) ? b : a;
      for (const da of [-1, 1]) for (const db of [-1, 1]) {
        const ux = a.dx * da, uz = a.dz * da, vx = b.dx * db, vz = b.dz * db, cos = ux * vx + uz * vz, half = Math.sqrt((1 - cos) / (1 + cos));
        const r0 = clamp(Math.min(l.walk || 3, o.walk || 3) + 0.4, 1.2, 4), far = Math.min(r0 / half, 5.5), r = far * half, A = o.half / sin, B = l.half / sin;
        const room = (q: Line, s: number, dir: number, need: number, x: number, z: number) => { const e = s + dir * need; if (e < 0 || e > q.len) return false; const p = spot(q, e), w = spot(q, s); return Math.hypot(p.x - w.x - x * need, p.z - w.z - z * need) < 0.7; };
        if (!room(l, c.s, da, A + far, ux, uz) || !room(o, t.s, db, B + far, vx, vz)) continue;
        const cx = centre.x + ux * A + vx * B, cz = centre.z + uz * A + vz * B, bis = Math.hypot(ux + vx, uz + vz) || 1, h = Math.hypot(r, far), mx = cx + ((ux + vx) / bis) * h, mz = cz + ((uz + vz) / bis) * h;
        const from = Math.atan2(cz + uz * far - mz, cx + ux * far - mx);
        let sweep = Math.atan2(cz + vz * far - mz, cx + vx * far - mx) - from;
        sweep = Math.atan2(Math.sin(sweep), Math.cos(sweep));
        const n = 7, at = (k: number) => [mx + Math.cos(from + (sweep * k) / n) * r, mz + Math.sin(from + (sweep * k) / n) * r], f = { x: a.x - a.dx * c.s, z: a.z - a.dz * c.s, dx: a.dx, dz: a.dz };
        // The tip reaches back a little under both roadways, so that no hairline shows between them.
        const tx = cx - ((ux + vx) / bis) * 0.4, tz = cz - ((uz + vz) / bis) * 0.4;
        for (let k = 0; k < n; k++) {
          const [px, pz] = at(k), [qx, qz] = at(k + 1), nx = mx - (px + qx) / 2, nz = mz - (pz + qz) / 2, w = Math.hypot(nx, nz) || 1;
          plan.roads.add({ poly: [tx, tz, px, pz, qx, qz], f, own: own + 0.0012, of: l.stone && !o.stone ? o : l });
          plan.kerbs.push({ ax: px, az: pz, bx: qx, bz: qz, nx: nx / w, nz: nz / w, ins: [(px - mx) / r, (pz - mz) / r, (qx - mx) / r, (qz - mz) / r], of: l, street: f });
        }
      }
    }
  });
  // What comes first stays whole where pavements meet, and the others are cut.
  for (const p of rounds) plan.walks.add(p);
  for (const p of more) plan.walks.add(p);
  return plan;
}

const STONE = 0.17;
/** Upright faces that follow the ground from t0 to t1 along an edge. end: how high they are at its far end, if not as high as at the near one. u: how far the pattern has come. */
export function upright(g: Ground, out: Surf, e: Edge, t0: number, t1: number, low: number, high: number, nx: number, nz: number, rgb: number, kind: number, end = high, u = 0) {
  const dx = e.bx - e.ax, dz = e.bz - e.az, len = Math.hypot(dx, dz), c = g.cell, ts = [t0, t1];
  for (const [a, d] of [[e.ax, dx], [e.az, dz], [e.ax + e.az, dx + dz]]) if (Math.abs(d) > 1e-6) {
    const p = (a + d * t0) / c, q = (a + d * t1) / c;
    for (let k = Math.ceil(Math.min(p, q) + 1e-6); k < Math.max(p, q); k++) ts.push((k * c - a) / d);
  }
  ts.sort((a, b) => a - b);
  const keep = -dz * nx + dx * nz > 0;
  for (let i = 0; i + 1 < ts.length; i++) {
    const [s, t] = [ts[i], ts[i + 1]];
    if ((t - s) * len < 0.01) continue;
    const x0 = e.ax + dx * s, z0 = e.az + dz * s, x1 = e.ax + dx * t, z1 = e.az + dz * t, h0 = high + (end - high) * s, h1 = high + (end - high) * t;
    if (Math.min(x0, x1) < 0 || Math.min(z0, z1) < 0 || Math.max(x0, x1) > g.size || Math.max(z0, z1) > g.size) continue;
    // Match the slabs above. Only the squares split under a raised street need finer cuts.
    if (g.split?.[Math.floor((z0 + z1) / (2 * c)) * g.n + Math.floor((x0 + x1) / (2 * c))]) {
      upright(g.fine!, out, e, s, t, low, high, nx, nz, rgb, kind, end, u);
      continue;
    }
    const y0 = g.bare(x0, z0), y1 = g.bare(x1, z1), v = (x: number, y: number, z: number, k: number, w: number) => out.vert(x, y, z, nx, 0, nz, u + k * len, w, rgb, kind);
    const a = v(x0, y0 + low, z0, s, low), b = v(x1, y1 + low, z1, t, low), d = v(x1, y1 + h1, z1, t, h1), f = v(x0, y0 + h0, z0, s, h0);
    if (keep) out.quad(a, b, d, f); else out.quad(b, a, f, d);
  }
}
/** Is there pavement here and on at least three of eight sides? If not, what is left is a scrap between two roadways. */
export function belongs(plan: Plan, x: number, z: number): boolean {
  const paved = (a: number, b: number) => plan.walks.holds(a, b) && !plan.roads.holds(a, b);
  if (!paved(x, z)) return false;
  let n = 0;
  for (let i = 0; i < 8 && n < 3; i++) if (paved(x + Math.cos(i * 0.785) * 0.7, z + Math.sin(i * 0.785) * 0.7)) n++;
  return n >= 3;
}
export function layPavements(plan: Plan, g: Ground, walk: Surf, curb: Surf, pave: number, stone: number, road: Surf, snow = false) {
  const profiles = drainage(snow ? [] : plan.lines, (x, z) => g.bare(clamp(x, 0, g.size), clamp(z, 0, g.size))), drain = runoff(g, profiles);
  // Match the cut ends of the same side of a street, even when the map changes
  // lines at the crossing. A turn already has a gutter along the round kerb.
  const ends = new Map<Point, { x: number; z: number; nx: number; nz: number; down: boolean; of: Line }[]>(), w = 1.4;
  function across(l: Line, f: Spot, x: number, z: number, nx: number, nz: number, dir: number) {
    const samples = profiles.get(l);
    if (!samples) return;
    const join = mouth(samples, (x - f.x) * f.dx + (z - f.z) * f.dz, dir);
    if (!join) return;
    // A bend can cut its own kerb. Don't reach round it to a nearby junction.
    const at = spot(l, join.s);
    if (Math.hypot(at.x - f.x - join.s * f.dx, at.z - f.z - join.s * f.dz) > .7) return;
    const list = ends.get(join.point) ?? [];
    const index = list.findIndex(p => p.down !== join.down && p.nx * nx + p.nz * nz > .9 &&
      ((p.x - x) * f.dx + (p.z - z) * f.dz) * dir > .9 * Math.hypot(p.x - x, p.z - z) &&
      Math.abs((p.x - x) * nx + (p.z - z) * nz) < .7 && Math.abs((p.x - x) * p.nx + (p.z - z) * p.nz) < .7);
    if (index < 0) { list.push({ x, z, nx, nz, down: join.down, of: l }); ends.set(join.point, list); return; }
    const [a] = list.splice(index, 1);
    const dx = a.x - x, dz = a.z - z;
    // Just beyond the missing kerb there must be a street joining on this side.
    const mx = x + dx / 2 + nx * .5, mz = z + dz / 2 + nz * .5;
    if (!plan.roads.at([mx, mz]).some(([p, sides]) => p.of !== l && p.of !== a.of &&
      inside({ ax: mx, az: mz, bx: mx, bz: mz }, sides, 0) && profiles.get(p.of)?.some(s => s.point === join.point))) return;
    if (!fallsAcross(g, x - nx * w / 2, z - nz * w / 2, a.x - a.nx * w / 2, a.z - a.nz * w / 2, a.down)) return;
    const band = [x, z, a.x, a.z, a.x - w * a.nx, a.z - w * a.nz, x - w * nx, z - w * nz], first = road.count;
    // Fraction along the crossing and metres across it, even when the ends are skew.
    const grid = (u: number, v: number): [number, number] => {
      const start = Math.abs((u - x) * nz - (v - z) * nx), end = Math.abs((a.x - u) * a.nz - (a.z - v) * a.nx), t = start / Math.max(.001, start + end);
      const width = (1 - t) * (dx * nz - dz * nx) + t * (dx * a.nz - dz * a.nx);
      return [t, ((u - x) * dz - (v - z) * dx) / width];
    };
    // Keep the film close enough to the paving that it casts no speckled shadow.
    for (const p of g.offBank?.(band) ?? [band]) g.drape(road, p, 0, CHANNEL, RISE.road + .002, grid);
    drain(road, first, l, f, true);
  }
  const off = (p: number[]) => { const [a, b, c, d] = box(p); return c < 0 || d < 0 || a > g.size || b > g.size; };
  for (const [n, w] of plan.walks.list.entries()) {
    let parts = [w.poly];
    if (off(w.poly)) continue;
    for (const [r, sides] of plan.roads.at(w.poly)) { parts = subtract(parts, r.poly, sides); if (!parts.length) break; }
    // Where the pavement of another street lies already there is no second one, or their joints would cross each other.
    if (parts.length) for (const [r, sides, k] of plan.walks.at(w.poly)) if (k < n && (r.of !== w.of || Math.abs(r.f.dx * w.f.dz - r.f.dz * w.f.dx) > 0.01)) { parts = subtract(parts, r.poly, sides); if (!parts.length) break; }
    for (const p of parts) if (Math.abs(area2(p)) > 1.6 || belongs(plan, p.reduce((a, v, i) => a + (i % 2 ? 0 : v), 0) / (p.length / 2), p.reduce((a, v, i) => a + (i % 2 ? v : 0), 0) / (p.length / 2))) g.drape(walk, p, pave, SLABS, RISE.walk, w.f);
  }
  /** Which parts of an edge no roadway covers, and no landmark that paves its own ground. */
  const open = (e: Edge) => {
    let l: [number, number][] = [[0, 1]];
    for (const t of g.keeps(e)) l = minus(l, t);
    return l.length ? plan.roads.open(e, 0.02, l) : l;
  };
  const gone = (e: Edge) => Math.max(e.ax, e.bx) < 0 || Math.max(e.az, e.bz) < 0 || Math.min(e.ax, e.bx) > g.size || Math.min(e.az, e.bz) > g.size;
  for (const e of plan.kerbs) {
    if (gone(e)) continue;
    let free = open(e);
    if (!free.length) continue;
    // Only where a pavement lies behind it.
    const out: Edge = { ...e, ax: e.ax + e.nx * 0.08, az: e.az + e.nz * 0.08, bx: e.bx + e.nx * 0.08, bz: e.bz + e.nz * 0.08 };
    for (const b of plan.walks.open(out, 0)) free = minus(free, b);
    const dx = e.bx - e.ax, dz = e.bz - e.az, len = Math.hypot(dx, dz) || 1, f = { x: e.ax, z: e.az, dx: dx / len, dz: dz / len };
    for (const [a, b] of free) {
      if ((b - a) * len < 0.03 || ((b - a) * len < 1.2 && !belongs(plan, e.ax + dx * (a + b) * 0.5 + e.nx * 0.3, e.az + dz * (a + b) * 0.5 + e.nz * 0.3))) continue;
      upright(g, curb, e, a, b, 0.0, RISE.walk + 0.018, -e.nx, -e.nz, stone, KERBSTONE);
      const [x0, z0, x1, z1] = [e.ax + dx * a, e.az + dz * a, e.ax + dx * b, e.az + dz * b], [ox, oz] = [e.nx * STONE, e.nz * STONE];
      g.drape(curb, [x0, z0, x1, z1, x1 + ox, z1 + oz, x0 + ox, z0 + oz], stone, KERBSTONE, RISE.walk + 0.018, f);
      const l = e.of, q = e.ins;
      if (!l || l.dirt) continue;
      if (q && e.street && l.walk && l.cross.length && Math.abs(e.nx * e.street.dx + e.nz * e.street.dz) < .001) {
        if (a > 0) across(l, e.street, x0, z0, e.nx, e.nz, -1);
        if (b < 1) across(l, e.street, x1, z1, e.nx, e.nz, 1);
      }
      if (l.stone || !q) {
        if (!l.walk || !profiles.has(l)) continue;
        // The road pieces overlap on a hairpin. Follow only the kerb left after cutting
        // them, with room for the water to turn around either end of it.
        const u = w * f.dx, v = w * f.dz, x = w * e.nx, z = w * e.nz, first = road.count;
        const band = [x0 - u, z0 - v, x1 + u, z1 + v, x1 + u - x, z1 + v - z, x0 - u - x, z0 - v - z];
        const mid = { ...f, x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
        const span = Math.round((b - a) * len * 32); // half length in 64ths of a metre, in red and green
        for (const p of g.offBank?.(band) ?? [band]) g.drape(road, p, span << 8, RILL, RISE.road + .002, mid);
        drain(road, first, l, e.street ?? f, true);
        continue;
      }
      // Seen from the kerb the roadway lies on the side where v grows.
      const by = (t: number, i: number) => (q[i] + (q[i + 2] - q[i]) * t) * w, turn = -e.nx * -f.dz - e.nz * f.dx < 0 ? -1 : 1;
      const gutter = [x0, z0, x1, z1, x1 + by(b, 0), z1 + by(b, 1), x0 + by(a, 0), z0 + by(a, 1)];
      const first = road.count;
      for (const p of g.offBank?.(gutter) ?? [gutter]) g.drape(road, p, l.slabs ? 0xff0000 : l.pan ? 0x800000 : 0, GUTTER, RISE.road + 0.0125, turn < 0 ? { x: e.bx, z: e.bz, dx: -f.dx, dz: -f.dz } : f);
      drain(road, first, l, e.street ?? f, true);
    }
  }
  for (const e of plan.rims) if (!gone(e)) {
    let free = open(e);
    if (free.length) free = plan.walks.open(e, 0.02, free);
    for (const [a, b] of free) upright(g, walk, e, a, b, -0.05, RISE.walk, e.nx, e.nz, pave, PLAIN);
  }
  return drain;
}
