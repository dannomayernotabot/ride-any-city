import { clamp } from '../shared/geo';
import { RISE } from '../shared/types';
import { cut, type Ground, GUTTER, KERBSTONE, PLAIN, SLABS, type Surf } from './geom';
import { type Court, type Line, type Spot, spot } from './streets';
import { RAIL } from './ways';

// Pavements stand a step above the roadway. So they must be cut out wherever any street passes, and every edge
// that is left between the two gets a kerbstone. All shapes here are convex, which keeps the cutting simple.

interface Piece { poly: number[]; f: Spot; own: number; /** What it is made of. */ of: Line }
export interface Edge { ax: number; az: number; bx: number; bz: number; /** Away from the shape it bounds. */ nx: number; nz: number; /** The way into the roadway at both ends, so that bands along a bend join. */ ins?: number[]; of?: Line }

export const area2 = (p: number[]) => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return a; };
export const turned = (p: number[]) => { if (area2(p) >= 0) return p; const o: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
/** The sides of a convex shape as a*x + b*z + c >= 0, with (a, b) of length one. */
export function sides(p: number[]): number[] {
  const o: number[] = [];
  for (let i = 0; i < p.length; i += 2) {
    const k = (i + 2) % p.length, ex = p[k] - p[i], ez = p[k + 1] - p[i + 1], l = Math.hypot(ex, ez);
    if (l > 1e-4) o.push(-ez / l, ex / l, (ez * p[i] - ex * p[i + 1]) / l);
  }
  return o;
}
/** What is left of p without q, in convex parts. */
export function without(p: number[], q: number[], s = sides(q)): number[][] {
  const out: number[][] = [];
  let rest = p;
  // Most do not even touch: then one side of the hole has all of the shape beyond it.
  for (let i = 0; i < s.length; i += 3) { let o = 0; while (o < p.length && s[i] * p[o] + s[i + 1] * p[o + 1] + s[i + 2] <= 0) o += 2; if (o >= p.length) return [p]; }
  for (let i = 0; i < s.length; i += 3) {
    const off = cut(rest, -s[i], -s[i + 1], -s[i + 2]);
    rest = cut(rest, s[i], s[i + 1], s[i + 2]);
    if (rest.length < 6 || Math.abs(area2(rest)) < 0.004) return [p];
    if (off.length >= 6 && Math.abs(area2(off)) > 0.004) out.push(off);
  }
  return out;
}
/** The part of the way from a to b, as two numbers from 0 to 1, that lies more than eps inside the shape. */
export function inside(e: Edge, s: number[], eps: number): [number, number] | null {
  let t0 = 0, t1 = 1;
  for (let i = 0; i < s.length; i += 3) {
    const a = s[i] * e.ax + s[i + 1] * e.az + s[i + 2] - eps, b = s[i] * e.bx + s[i + 1] * e.bz + s[i + 2] - eps;
    if (a < 0 && b < 0) return null;
    if (a < 0) t0 = Math.max(t0, a / (a - b)); else if (b < 0) t1 = Math.min(t1, a / (a - b));
    if (t1 - t0 < 1e-5) return null;
  }
  return [t0, t1];
}
export function minus(l: [number, number][], [a, b]: [number, number]) {
  const out: [number, number][] = [];
  for (const pair of l) {
    const [c, d] = pair;
    if (b <= c || a >= d) out.push(pair);
    else { if (a > c) out.push([c, a]); if (b < d) out.push([b, d]); }
  }
  return out;
}

/** Finds shapes near a place. */
export class Near {
  private cells = new Map<number, number[]>(); private seen: number[] = []; private turn = 0;
  readonly list: Piece[] = []; private all: [Piece, number[], number][] = []; private boxes: number[][] = []; /** The sides, a centimetre further in. */ private tight: number[][] = [];
  add(p: Piece) {
    p.poly = turned(p.poly);
    const id = this.list.push(p) - 1, all = box(p.poly), [a, b, c, d] = all;
    this.all.push([p, sides(p.poly), id]); this.boxes.push(all); this.tight.push(this.all[id][1].map((v, i) => (i % 3 === 2 ? v - 0.01 : v)));
    for (let i = a >> 4; i <= c >> 4; i++) for (let j = b >> 4; j <= d >> 4; j++) { const k = (i + 512) * 4096 + j + 512, l = this.cells.get(k); if (l) l.push(id); else this.cells.set(k, [id]); }
  }
  /** A point belongs to one cell. No list of candidates or duplicate check needed. */
  holds(x: number, z: number): boolean {
    const ids = this.cells.get(((x >> 4) + 512) * 4096 + (z >> 4) + 512);
    if (!ids) return false;
    for (const id of ids) {
      const e = this.boxes[id];
      if (x < e[0] || x > e[2] || z < e[1] || z > e[3]) continue;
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
    for (const [o, , id] of this.at(p)) if (before(o, id)) { parts = parts.flatMap((q) => without(q, o.poly, this.tight[id])); if (!parts.length) break; }
    return parts;
  }
  /** All shapes that may touch the box around q, each with its sides and its number. */
  at(q: number[]): [Piece, number[], number][] {
    const [a, b, c, d] = box(q), t = ++this.turn, out: [Piece, number[], number][] = [];
    for (let i = a >> 4; i <= c >> 4; i++) for (let j = b >> 4; j <= d >> 4; j++) for (const id of this.cells.get((i + 512) * 4096 + j + 512) ?? []) if (this.seen[id] !== t) { this.seen[id] = t; const e = this.boxes[id]; if (e[0] <= c && e[2] >= a && e[1] <= d && e[3] >= b) out.push(this.all[id]); }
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

/** At each bend the direction across the street, longer than one so that both pieces meet along one line; null where the bend is too sharp for that. */
function bends(l: Line): ([number, number] | null)[] {
  const n = l.p.length / 2, out: ([number, number] | null)[] = [null], reach = l.half + l.walk;
  for (let i = 1; i < n - 1; i++) {
    const a = l.s[i] - l.s[i - 1] || 1, b = l.s[i + 1] - l.s[i] || 1, ux = (l.p[i * 2] - l.p[i * 2 - 2]) / a, uz = (l.p[i * 2 + 1] - l.p[i * 2 - 1]) / a, vx = (l.p[i * 2 + 2] - l.p[i * 2]) / b, vz = (l.p[i * 2 + 3] - l.p[i * 2 + 1]) / b;
    const cos = ux * vx + uz * vz, tan = Math.sqrt(Math.max(0, (1 - cos) / (1 + cos + 1e-6)));
    out.push(cos > 0.6 && tan * reach < Math.min(a, b) * 0.48 ? [-(uz + vz) / (1 + cos), (ux + vx) / (1 + cos)] : null);
  }
  out.push(null);
  return out;
}

export interface Plan { roads: Near; walks: Near; kerbs: Edge[]; rims: Edge[] }

/** Works out all roadways, pavements and corners of a tile before anything is drawn. */
export function planStreets(lines: Line[], courts: Court[][] = []): Plan {
  const plan: Plan = { roads: new Near(), walks: new Near(), kerbs: [], rims: [] }, rounds: Piece[] = [], more: Piece[] = [];
  lines.forEach((l, nth) => {
    if (l.rank < 2 || l.rank === RAIL) return;
    const of = l, own = (nth % 5) * 0.0025, m = bends(l), all = l.half + l.walk;
    for (let i = 1; i < l.s.length; i++) {
      const o = i * 2 - 2, d = l.s[i] - l.s[i - 1];
      if (d < 0.02) continue;
      const [ax, az, bx, bz] = l.p.slice(o, o + 4), dx = (bx - ax) / d, dz = (bz - az) / d, M = m[i - 1] ?? [-dz, dx], N = m[i] ?? [-dz, dx], f = { x: ax - dx * l.s[i - 1], z: az - dz * l.s[i - 1], dx, dz };
      const band = (a: number, b: number) => [ax + M[0] * a, az + M[1] * a, bx + N[0] * a, bz + N[1] * a, bx + N[0] * b, bz + N[1] * b, ax + M[0] * b, az + M[1] * b];
      const edge = (a: number): Edge => { const s = Math.sign(a), e = band(a, a); return { ax: e[0], az: e[1], bx: e[2], bz: e[3], nx: -dz * s, nz: dx * s, ins: [-M[0] * s, -M[1] * s, -N[0] * s, -N[1] * s], of }; };
      plan.roads.add({ poly: band(-l.half, l.half), f, own, of });
      plan.kerbs.push(edge(-l.half), edge(l.half));
      if (l.walk) for (const s of [-1, 1]) { plan.walks.add({ poly: band(s * l.half, s * all), f, own, of }); plan.rims.push(edge(s * all)); }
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
      plan.kerbs.push(...round(a, x, z));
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
      for (const da of [-1, 1]) for (const db of [-1, 1]) {
        const ux = a.dx * da, uz = a.dz * da, vx = b.dx * db, vz = b.dz * db, cos = ux * vx + uz * vz, half = Math.sqrt((1 - cos) / (1 + cos));
        const r0 = clamp(Math.min(l.walk || 3, o.walk || 3) + 0.4, 1.2, 4), far = Math.min(r0 / half, 5.5), r = far * half, A = o.half / sin, B = l.half / sin;
        const room = (q: Line, s: number, dir: number, need: number, x: number, z: number) => { const e = s + dir * need; if (e < 0 || e > q.len) return false; const p = spot(q, e), w = spot(q, s); return Math.hypot(p.x - w.x - x * need, p.z - w.z - z * need) < 0.7; };
        if (!room(l, c.s, da, A + far, ux, uz) || !room(o, t.s, db, B + far, vx, vz)) continue;
        const cx = a.x + ux * A + vx * B, cz = a.z + uz * A + vz * B, bis = Math.hypot(ux + vx, uz + vz) || 1, h = Math.hypot(r, far), mx = cx + ((ux + vx) / bis) * h, mz = cz + ((uz + vz) / bis) * h;
        const from = Math.atan2(cz + uz * far - mz, cx + ux * far - mx);
        let sweep = Math.atan2(cz + vz * far - mz, cx + vx * far - mx) - from;
        sweep = Math.atan2(Math.sin(sweep), Math.cos(sweep));
        const n = 7, at = (k: number) => [mx + Math.cos(from + (sweep * k) / n) * r, mz + Math.sin(from + (sweep * k) / n) * r], f = { x: a.x - a.dx * c.s, z: a.z - a.dz * c.s, dx: a.dx, dz: a.dz };
        // The tip reaches back a little under both roadways, so that no hairline shows between them.
        const tx = cx - ((ux + vx) / bis) * 0.4, tz = cz - ((uz + vz) / bis) * 0.4;
        for (let k = 0; k < n; k++) {
          const [px, pz] = at(k), [qx, qz] = at(k + 1), nx = mx - (px + qx) / 2, nz = mz - (pz + qz) / 2, w = Math.hypot(nx, nz) || 1;
          plan.roads.add({ poly: [tx, tz, px, pz, qx, qz], f, own: own + 0.0012, of: l.stone && !o.stone ? o : l });
          plan.kerbs.push({ ax: px, az: pz, bx: qx, bz: qz, nx: nx / w, nz: nz / w, ins: [(px - mx) / r, (pz - mz) / r, (qx - mx) / r, (qz - mz) / r], of: l });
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
/** Is there pavement here and on at least three of eight sides? If not, what is left is a scrap between two roadways. */
export function belongs(plan: Plan, x: number, z: number): boolean {
  const paved = (a: number, b: number) => plan.walks.holds(a, b) && !plan.roads.holds(a, b);
  if (!paved(x, z)) return false;
  let n = 0;
  for (let i = 0; i < 8 && n < 3; i++) if (paved(x + Math.cos(i * 0.785) * 0.7, z + Math.sin(i * 0.785) * 0.7)) n++;
  return n >= 3;
}
export function layPavements(plan: Plan, g: Ground, walk: Surf, curb: Surf, pave: number, stone: number, road: Surf, snow = 0) {
  const off = (p: number[]) => { const [a, b, c, d] = box(p); return c < 0 || d < 0 || a > g.size || b > g.size; };
  for (const [n, w] of plan.walks.list.entries()) {
    let parts = [w.poly];
    if (off(w.poly)) continue;
    for (const [r, sides] of plan.roads.at(w.poly)) { parts = parts.length === 1 ? without(parts[0], r.poly, sides) : parts.flatMap((p) => without(p, r.poly, sides)); if (!parts.length) break; }
    // Where the pavement of another street lies already there is no second one, or their joints would cross each other.
    if (parts.length) for (const [r, sides, k] of plan.walks.at(w.poly)) if (k < n && (r.of !== w.of || Math.abs(r.f.dx * w.f.dz - r.f.dz * w.f.dx) > 0.01)) { parts = parts.length === 1 ? without(parts[0], r.poly, sides) : parts.flatMap((p) => without(p, r.poly, sides)); if (!parts.length) break; }
    for (const p of parts) if (Math.abs(area2(p)) > 1.6 || belongs(plan, p.reduce((a, v, i) => a + (i % 2 ? 0 : v), 0) / (p.length / 2), p.reduce((a, v, i) => a + (i % 2 ? v : 0), 0) / (p.length / 2))) g.drape(walk, p, pave, SLABS, RISE.walk, w.f);
  }
  /** Upright faces that follow the ground from t0 to t1 along an edge. */
  const upright = (out: Surf, e: Edge, t0: number, t1: number, low: number, high: number, nx: number, nz: number, rgb: number, kind: number) => {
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
      const x0 = e.ax + dx * s, z0 = e.az + dz * s, x1 = e.ax + dx * t, z1 = e.az + dz * t;
      if (Math.min(x0, x1) < 0 || Math.min(z0, z1) < 0 || Math.max(x0, x1) > g.size || Math.max(z0, z1) > g.size) continue;
      const y0 = g.height(x0, z0), y1 = g.height(x1, z1), v = (x: number, y: number, z: number, u: number, w: number) => out.vert(x, y, z, nx, 0, nz, u, w, rgb, kind);
      const a = v(x0, y0 + low, z0, s * len, low), b = v(x1, y1 + low, z1, t * len, low), d = v(x1, y1 + high, z1, t * len, high), f = v(x0, y0 + high, z0, s * len, high);
      if (keep) out.quad(a, b, d, f); else out.quad(b, a, f, d);
    }
  };
  /** Which parts of an edge no roadway covers. */
  const open = (e: Edge) => {
    let l: [number, number][] = [[0, 1]];
    for (const [, s] of plan.roads.at([e.ax, e.az, e.bx, e.bz])) { const t = inside(e, s, 0.02); if (t) l = minus(l, t); if (!l.length) break; }
    return l;
  };
  const gone = (e: Edge) => off([e.ax, e.az, e.bx, e.bz]);
  for (const e of plan.kerbs) {
    if (gone(e)) continue;
    let free = open(e);
    if (!free.length) continue;
    // Only where a pavement lies behind it.
    const out: Edge = { ...e, ax: e.ax + e.nx * 0.08, az: e.az + e.nz * 0.08, bx: e.bx + e.nx * 0.08, bz: e.bz + e.nz * 0.08 };
    let bare: [number, number][] = [[0, 1]];
    for (const [, s] of plan.walks.at([out.ax, out.az, out.bx, out.bz])) { const t = inside(out, s, 0); if (t) bare = minus(bare, t); if (!bare.length) break; }
    for (const b of bare) free = minus(free, b);
    const dx = e.bx - e.ax, dz = e.bz - e.az, len = Math.hypot(dx, dz) || 1, f = { x: e.ax, z: e.az, dx: dx / len, dz: dz / len };
    for (const [a, b] of free) {
      if ((b - a) * len < 0.03 || ((b - a) * len < 1.2 && !belongs(plan, e.ax + dx * (a + b) * 0.5 + e.nx * 0.3, e.az + dz * (a + b) * 0.5 + e.nz * 0.3))) continue;
      // The snowplough leaves a scalloped ridge along the exposed kerb, never across a junction.
      if (snow && (b - a) * len > 1.4) {
        const steps = Math.ceil((b - a) * len / 2.8), flip = dz * e.nx < dx * e.nz;
        for (let i = 0; i <= steps; i++) {
          const t = a + (b - a) * i / steps, x = e.ax + dx * t, z = e.az + dz * t;
          const deep = snow * (.92 + .25 * Math.sin(x * .53 + z * .71) + .17 * Math.cos(z - x * 1.8)) * (i && i < steps ? 1 : .38);
          for (let j = 0; j <= 4; j++) {
            const u = (j - 2) * .5, d = .12 + u * (.35 + deep * .65), X = x + d * e.nx, Z = z + d * e.nz;
            const v = curb.vert(X, g.height(X, Z) + (1 - u * u) * (deep + .14), Z, e.nx * u, Math.sqrt(1 - u * u), e.nz * u, t * len, u, 0xbcc2c8, KERBSTONE);
            if (j && i) { if (flip) curb.quad(v - 6, v - 5, v, v - 1); else curb.quad(v - 6, v - 1, v, v - 5); }
          }
        }
      }
      upright(curb, e, a, b, 0.0, RISE.walk + 0.018, -e.nx, -e.nz, stone, KERBSTONE);
      const [x0, z0, x1, z1] = [e.ax + dx * a, e.az + dz * a, e.ax + dx * b, e.az + dz * b], [ox, oz] = [e.nx * STONE, e.nz * STONE];
      g.drape(curb, [x0, z0, x1, z1, x1 + ox, z1 + oz, x0 + ox, z0 + oz], stone, KERBSTONE, RISE.walk + 0.018, f);
      const l = e.of, q = e.ins;
      if (!l || !q || l.stone || l.dirt) continue;
      // Seen from the kerb the roadway lies on the side where v grows.
      const w = 1.4, by = (t: number, i: number) => (q[i] + (q[i + 2] - q[i]) * t) * w, turn = -e.nx * -f.dz - e.nz * f.dx < 0 ? -1 : 1;
      g.drape(road, [x0, z0, x1, z1, x1 + by(b, 0), z1 + by(b, 1), x0 + by(a, 0), z0 + by(a, 1)], l.slabs ? 0xff0000 : l.pan ? 0x800000 : 0, GUTTER, RISE.road + 0.0125, turn < 0 ? { x: e.bx, z: e.bz, dx: -f.dx, dz: -f.dz } : f);
    }
  }
  for (const e of plan.rims) if (!gone(e)) {
    let free = open(e);
    if (free.length) for (const [, s] of plan.walks.at([e.ax, e.az, e.bx, e.bz])) { const t = inside(e, s, 0.02); if (t) free = minus(free, t); if (!free.length) break; }
    for (const [a, b] of free) upright(walk, e, a, b, -0.05, RISE.walk, e.nx, e.nz, pave, PLAIN);
  }
}
