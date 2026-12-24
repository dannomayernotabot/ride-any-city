import { clamp, mix } from '../shared/geo';
import { treeHeight } from '../shared/types';
import type { Region } from '../shared/region';
import { ASPHALT, GRAVEL, HOUSE, IRON, type Mask, PAINT, PLAIN, ROAD, type Surf, WATER } from './geom';
import { type Edge, inside, minus, sides, turned, without } from './kerbs';
import { lane, type Line, lineOf, type Put, type Occupied, spot, TAR } from './streets';
import { EXT, hangs, RAIL, toCables, type Way } from './ways';

// Draws bridges. Carriageways, footways and rails that lie side by side at one height make one deck: it has a railing only
// at its outer edges, what lies between two of them is closed, and the same piers carry all of it.

/** A straight bit of a way: its shape seen from above, the same shape made wider on both sides, and where it lies. */
interface Bit { id: number; /** Around the wide shape. */ box: number[]; poly: number[]; wide: number[]; planes: number[]; reach: number[]; way: number; ax: number; az: number; bx: number; bz: number; dx: number; dz: number; len: number; s: number; ya: number; yb: number; half: number }
interface Pier { x: number; z: number; dx: number; dz: number; lo: number; hi: number; y: number }
export interface Site { tx: number; ty: number; /** Metres of one map unit. */ k: number; below: (x: number, z: number) => number; mask: Mask; lines: Line[]; occupied: Occupied; region: Region; near: boolean; deck: Surf; roof: Surf; mark: Surf }
export interface Spans {
  /** Height of the lowest underside over a point, or Infinity. */ over(x: number, z: number, pad: number): number;
  /** What closes the gaps between two decks, to ride on: x, y, z of the middle line. */ joints: { pts: number[]; half: number }[];
  /** Walls below the ends of bridges, and piers as x, z, radius, height. */ solid: number[]; posts: number[];
}

/** So far apart, in metres, two decks still belong together, and so much one may lie above the other. */
const JOIN = 2.4, STEP = 1.4;
const CONCRETE = 0xa9a69e, LIGHT = 0xb5b2aa, SHADE = 0x8d8a83, STEEL = 0x59615c;

export function buildSpans(ways: Way[], site: Site): Spans {
  const { tx, ty, k, below, mask, lines, occupied, region, near, deck, roof, mark } = site, bits: Bit[] = [], cells = new Map<number, number[]>(), C = 24;
  const order = (w: Way) => (w.rank === RAIL ? (w.tram ? 9 : 8) : w.rank ? 7 - w.rank : 10), all = [...ways].sort((a, b) => order(a) - order(b));
  const local = all.map((w) => ({ w, x: w.p.filter((_, i) => i % 2 === 0).map((v) => (v - tx * EXT) * k), z: w.p.filter((_, i) => i % 2).map((v) => (v - ty * EXT) * k), y: w.y!, half: Math.max(1, Math.min(w.half, w.rank ? w.p.reduce((m, v, i) => (i % 2 ? m : Math.min(m, toCables(v, w.p[i + 1], k) - 0.8)), 99) : 99)) + (w.rank === RAIL ? 0.8 : w.rank ? 0.5 : 0.2) }));
  const out: Spans = { over, joints: [], solid: [], posts: [] };
  const cellsOf = (x0: number, z0: number, x1: number, z1: number, fn: (id: number) => void) => { for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) fn(i * 4096 + j); };
  const seen: number[] = []; let turn = 0;
  /** All bits whose wide shape may touch a box. */
  const near_ = (x0: number, z0: number, x1: number, z1: number): Bit[] => {
    const o: Bit[] = []; turn++;
    cellsOf(x0, z0, x1, z1, (id) => { const c = cells.get(id); if (c) for (const i of c) if (seen[i] !== turn) { seen[i] = turn; const b = bits[i]; if (b.box[0] <= x1 && b.box[2] >= x0 && b.box[1] <= z1 && b.box[3] >= z0) o.push(b); } });
    return o;
  };
  const holds = (planes: number[], x: number, z: number, pad = 0) => { for (let i = 0; i < planes.length; i += 3) if (planes[i] * x + planes[i + 1] * z + planes[i + 2] < -pad) return false; return true; };
  const yOf = (b: Bit, x: number, z: number) => mix(b.ya, b.yb, clamp(((x - b.ax) * b.dx + (z - b.az) * b.dz) / b.len, 0, 1));

  local.forEach(({ w, x, z, y, half }, way) => {
    const n = x.length;
    // Footways and trams on a road bridge lie as high as its roadway does.
    if (order(w) > 8) for (let i = 0; i < n; i++) {
      let best = 3, to = y[i];
      for (const b of near_(x[i], z[i], x[i], z[i])) {
        const o = Math.abs((x[i] - b.ax) * b.dz - (z[i] - b.az) * b.dx) - b.half - half, t = (x[i] - b.ax) * b.dx + (z[i] - b.az) * b.dz, v = yOf(b, x[i], z[i]);
        if (local[b.way].w.rank && t > -1 && t < b.len + 1 && o < best && o < JOIN && Math.abs(v - y[i]) < 2.6) { best = o; to = v + (w.rank || o < -half ? 0 : 0.14); }
      }
      y[i] = to;
    }
    const across: [number, number][] = [];
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1), dx = x[c] - x[a], dz = z[c] - z[a], l = Math.hypot(dx, dz) || 1; across.push([-dz / l, dx / l]); }
    for (let i = 0, s = 0; i + 1 < n; i++) {
      const dx = x[i + 1] - x[i], dz = z[i + 1] - z[i], len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      const [px, pz] = across[i], [qx, qz] = across[i + 1], ring = (h: number) => turned([x[i] + px * h, z[i] + pz * h, x[i + 1] + qx * h, z[i + 1] + qz * h, x[i + 1] - qx * h, z[i + 1] - qz * h, x[i] - px * h, z[i] - pz * h]), poly = ring(half), wide = ring(half + JOIN), box = [Math.min(wide[0], wide[2], wide[4], wide[6]), Math.min(wide[1], wide[3], wide[5], wide[7]), Math.max(wide[0], wide[2], wide[4], wide[6]), Math.max(wide[1], wide[3], wide[5], wide[7])];
      const id = bits.push({ id: bits.length, box, poly, wide, planes: sides(poly), reach: sides(wide), way, ax: x[i], az: z[i], bx: x[i + 1], bz: z[i + 1], dx: dx / len, dz: dz / len, len, s, ya: y[i], yb: y[i + 1], half }) - 1;
      cellsOf(box[0], box[1], box[2], box[3], (c) => { const l = cells.get(c); if (l) l.push(id); else cells.set(c, [id]); });
      s += len;
    }
  });

  /** In the mountains paths run under bridges too, and nothing may stand on them. */
  const lanes = new Set<number>(), G = 1.6, cell = (x: number, z: number) => Math.floor(x / G) * 8192 + Math.floor(z / G);
  if (bits.length && region.alpine) for (const l of lines) if (l.rank !== RAIL) for (let s = 0; s <= l.len; s += 1.4) { const q = spot(l, s); for (let o = -l.half; o <= l.half; o += 1.4) lanes.add(cell(q.x - q.dz * o, q.z + q.dx * o)); }

  function over(x: number, z: number, pad: number): number {
    let low = Infinity;
    for (const b of near_(x - pad, z - pad, x + pad, z + pad)) if (holds(b.planes, x, z, pad)) low = Math.min(low, yOf(b, x, z) - 1.1);
    return low;
  }
  /** A flat shape on a deck, seen from above (up = 1) or from below. */
  const sheet = (s: Surf, p: number[], b: Bit, lift: number, up: number, rgb: number, kind: number, y: (x: number, z: number) => number = (x, z) => yOf(b, x, z)) => {
    let first = -1, last = -1;
    for (let i = 0; i < p.length; i += 2) {
      const ex = p[i] - b.ax, ez = p[i + 1] - b.az, id = s.vert(p[i], y(p[i], p[i + 1]) + lift, p[i + 1], 0, up, 0, b.s + ex * b.dx + ez * b.dz, ez * b.dx - ex * b.dz, rgb, kind);
      if (first < 0) first = id; else if (last < 0) last = id; else { if (up > 0) s.tri(first, id, last); else s.tri(first, last, id); last = id; }
    }
  };
  /** An upright face between two points, from one height to another at each of them, that looks towards n. */
  const wall = (s: Surf, ax: number, az: number, a0: number, a1: number, bx: number, bz: number, b0: number, b1: number, nx: number, nz: number, u: number, rgb: number, kind = PLAIN) => {
    const l = Math.hypot(bx - ax, bz - az), v = [s.vert(ax, a0, az, nx, 0, nz, u, 0, rgb, kind), s.vert(bx, b0, bz, nx, 0, nz, u + l, 0, rgb, kind), s.vert(bx, b1, bz, nx, 0, nz, u + l, kind === IRON ? 0.95 : b1 - b0, rgb, kind), s.vert(ax, a1, az, nx, 0, nz, u, kind === IRON ? 0.95 : a1 - a0, rgb, kind)];
    if ((bx - ax) * nz - (bz - az) * nx > 0) s.quad(v[0], v[1], v[2], v[3]); else s.quad(v[1], v[0], v[3], v[2]);
  };
  /** A beam: its underside and both flanks, and the top if it can be seen. */
  const beam = (ax: number, az: number, ay: number, bx: number, bz: number, by: number, half: number, deep: number, rgb: number, top = false, s = deck) => {
    const l = Math.hypot(bx - ax, bz - az) || 1, nx = (-(bz - az) / l) * half, nz = ((bx - ax) / l) * half;
    for (const e of [-1, 1]) wall(s, ax + nx * e, az + nz * e, ay - deep, ay, bx + nx * e, bz + nz * e, by - deep, by, (nx / half) * e, (nz / half) * e, 0, rgb);
    for (const up of top ? [-1, 1] : [-1]) { const o = up < 0 ? -deep : 0, v = [[ax + nx, ay, az + nz], [ax - nx, ay, az - nz], [bx - nx, by, bz - nz], [bx + nx, by, bz + nz]].map(([x, y, z], i) => s.vert(x, y + o, z, 0, up, 0, i > 1 ? l : 0, i % 3 ? 0 : half * 2, rgb, PLAIN)); if (up > 0) s.quad(v[0], v[3], v[2], v[1]); else s.quad(v[0], v[1], v[2], v[3]); }
  };

  const looks = local.map(({ w, x, y, z }) => {
    // A small bridge that lies low, over a canal for instance, is thin, so that there is room below it.
    let tall = 0;
    for (let i = 0; i < x.length; i++) tall = Math.max(tall, y[i] - below(x[i], z[i]));
    const metro = !!w.metro, thick = metro ? 1.15 : tall < 4.4 ? 0.42 : w.rank > 1 ? 1.1 : w.rank ? 0.7 : 0.4;
    return { metro, thick, top: w.rank === RAIL ? 0x6d675f : w.rank ? TAR : 0xb3aea3, kind: w.rank === RAIL ? GRAVEL : w.rank ? ASPHALT : PLAIN, side: metro ? STEEL : CONCRETE };
  });
  const piers: Pier[] = [];
  /** What already closes a gap beside a bit, and for each side of a way the middle line of the last such piece. */
  const fills = new Map<number, { planes: number[]; poly: number[]; y: number }[]>(), runs = new Map<number, number[]>();
  const clash = (b: Bit, o: Bit) => o.way !== b.way && Math.abs((o.ya + o.yb - b.ya - b.yb) / 2) < STEP;

  bits.forEach((b) => {
    const { w } = local[b.way], look = looks[b.way], others = near_(b.box[0], b.box[1], b.box[2], b.box[3]).filter((o) => clash(b, o));
    let parts = [b.poly];
    for (const o of others) if (o.id < b.id) { parts = parts.flatMap((p) => without(p, o.poly, o.planes)); if (!parts.length) break; }
    const stairs = !w.rank && Math.abs(b.yb - b.ya) / b.len > 0.28, open = look.metro && near;
    for (const p of parts) {
      if (!stairs && !open) sheet(deck, p, b, 0.08, 1, look.top, look.kind);
      if (!open) sheet(deck, p, b, w.rank > 1 ? -0.4 : -look.thick, -1, SHADE, PLAIN);
    }
    const ground = [[b.ax, b.az], [b.bx, b.bz]].map(([x, z]) => below(x, z)), clear = Math.min(b.ya - ground[0], b.yb - ground[1]);
    if (stairs) steps(b);
    if (w.rank === RAIL && near) rails(b, open);
    if (open) for (const o of [-0.75, 0.75]) beam(b.ax - b.dz * o, b.az + b.dx * o, b.ya - 0.12, b.bx - b.dz * o, b.bz + b.dx * o, b.yb - 0.12, 0.16, 0.62, STEEL);
    // Girders below the slab, where somebody can ride beneath it.
    else if (near && w.rank > 1 && clear > 3.4 && parts.length) { const n = Math.max(2, Math.round((b.half * 2) / 3.1)); for (let i = 0; i < n; i++) { const o = mix(-b.half + 0.55, b.half - 0.55, i / (n - 1)); beam(b.ax - b.dz * o, b.az + b.dx * o, b.ya - 0.4, b.bx - b.dz * o, b.bz + b.dx * o, b.yb - 0.4, 0.26, look.thick - 0.42, 0x9a978f); } }
    for (const side of [-1, 1]) flank(b, side, others, look);
  });
  if (near) paint();
  for (const i of local.keys()) carry(i);
  return out;

  /** One side of a bit: closed toward the deck beside it, or with an edge and a railing where there is none. */
  function flank(b: Bit, side: number, others: Bit[], look: (typeof looks)[number]) {
    const { w } = local[b.way], p = b.poly;
    // The two corners on that side.
    const c: number[] = [];
    for (let i = 0; i < 8; i += 2) if (((p[i + 1] - b.az) * b.dx - (p[i] - b.ax) * b.dz) * side > 0) c.push(p[i], p[i + 1]);
    if (c.length < 4) return;
    if ((c[2] - c[0]) * b.dx + (c[3] - c[1]) * b.dz < 0) c.push(...c.splice(0, 2));
    const e: Edge = { ax: c[0], az: c[1], bx: c[2], bz: c[3], nx: -b.dz * side, nz: b.dx * side }, len = Math.hypot(e.bx - e.ax, e.bz - e.az);
    if (len < 0.05) return;
    let free: [number, number][] = [[0, 1]], bare: [number, number][] = [[0, 1]];
    for (const o of others) {
      const t = inside(e, o.planes, 0.02);
      if (t) { free = minus(free, t); bare = minus(bare, t); }
      if (Math.abs(o.dx * b.dx + o.dz * b.dz) > 0.8) { const q = inside(e, o.reach, 0.02); if (q) free = minus(free, q); }
    }
    const at = (t: number): [number, number, number] => [mix(e.ax, e.bx, t), mix(e.az, e.bz, t), mix(b.ya, b.yb, t)];
    for (const [t0, t1] of free.reduce(minus, bare)) {
      if ((t1 - t0) * len < 0.1) continue;
      const [ax, az, ay] = at(t0), [bx, bz, by] = at(t1), far = JOIN + 0.05, band = turned([ax, az, bx, bz, bx + e.nx * far, bz + e.nz * far, ax + e.nx * far, az + e.nz * far]);
      let rest = [band];
      for (const o of others) if (rest.length) rest = rest.flatMap((q) => without(q, o.poly, o.planes));
      const mine = fills.get(b.id) ?? [];
      for (const f of mine) if (rest.length && Math.abs(f.y - (ay + by) / 2) < STEP) rest = rest.flatMap((q) => without(q, f.poly, f.planes));
      if (!rest.length) continue;
      // From the height of this deck to that of the other.
      const y = (x: number, z: number) => { const own = yOf(b, x, z), off = (x - e.ax) * e.nx + (z - e.az) * e.nz; if (off < 0.06) return own; const o = others.find((q) => holds(q.planes, x, z, 0.06)); return o ? yOf(o, x, z) : own; };
      for (const q of rest) { sheet(deck, q, b, 0.1, 1, w.rank ? LIGHT : 0xb3aea3, PLAIN, y); sheet(deck, q, b, -0.4, -1, SHADE, PLAIN, y); }
      // Whoever lies beside it finds the gap closed already.
      const fill = { planes: sides(band), poly: band, y: (ay + by) / 2 };
      for (const o of [b, ...others]) { const l = fills.get(o.id); if (l) l.push(fill); else fills.set(o.id, [fill]); }
      const p0 = [ax + e.nx * 0.8, ay, az + e.nz * 0.8], p1 = [bx + e.nx * 0.8, by, bz + e.nz * 0.8], run = runs.get(b.way * 2 + (side + 1) / 2), end = run?.length ?? 0;
      if (run && Math.hypot(run[end - 3] - p0[0], run[end - 1] - p0[2]) < 0.6) run.push(...p1);
      else { const pts = [...p0, ...p1]; runs.set(b.way * 2 + (side + 1) / 2, pts); out.joints.push({ pts, half: 1.3 }); }
    }
    // A footway beside a roadway is a step higher.
    if (!w.rank) for (const [t0, t1] of free.reduce(minus, [[0, 1]] as [number, number][])) { const [ax, az, ay] = at(t0), [bx, bz, by] = at(t1); wall(deck, ax, az, ay - 0.1, ay + 0.08, bx, bz, by - 0.1, by + 0.08, e.nx, e.nz, b.s, LIGHT); }
    for (const [t0, t1] of free) {
      if ((t1 - t0) * len < 0.12) continue;
      const [ax, az, ay] = at(t0), [bx, bz, by] = at(t1), u = b.s + t0 * len, ga = below(ax + e.nx * 0.4, az + e.nz * 0.4), gb = below(bx + e.nx * 0.4, bz + e.nz * 0.4), wetA = wet(ax, az), wetB = wet(bx, bz);
      // A river trail can pass directly under an abutment on the steep banks.
      // Keep the deck and its railing, but leave the space underneath open.
      let passage = false;
      if (region.alpine) for (let j = 0, n = Math.ceil(len * (t1 - t0)); j <= n; j++) {
        const x = mix(ax, bx, j / n), z = mix(az, bz, j / n);
        if ((mask.at(x, z) & ROAD) || lanes.has(cell(x, z))) { passage = true; break; }
      }
      // Near its ends a bridge stands on solid walls, not on air.
      // A street can pass under the low end too. Leave the side open there.
      const low = Math.min(ay - ga, by - gb), high = Math.max(ay - ga, by - gb);
      const overRoad = high > 1.6 && (w.bank || low < look.thick + 2.1) && [0, 0.5, 1].some((t) => occupied(mix(ax, bx, t), mix(az, bz, t), 0.5));
      const thick = overRoad && w.rank > 1 ? 0.4 : look.thick;
      const foot = (y: number, g: number, water: boolean) => (!passage && !overRoad && (w.bank || (y - thick - g < 2.1 && !water)) ? Math.min(y - thick, g - 0.5) : y - thick);
      const fa = foot(ay, ga, wetA), fb = foot(by, gb, wetB), solid = fa < ay - thick - 0.01 || fb < by - thick - 0.01;
      if (solid && high > 0.55 && low < 3) out.solid.push(ax, az, bx, bz);
      const street = low < 0.4 && !wetA && !wetB, kerb = street ? 0.08 : look.metro ? 0.1 : w.rank > 5 ? 0.92 : w.rank ? 0.3 : 0.2, wide = street ? 0 : w.rank > 5 ? 0.28 : 0.24;
      wall(deck, ax, az, fa, ay + kerb, bx, bz, fb, by + kerb, e.nx, e.nz, u, look.side);
      if (!wide) continue;
      const [ix, iz, jx, jz] = [ax - e.nx * wide, az - e.nz * wide, bx - e.nx * wide, bz - e.nz * wide];
      sheet(deck, turned([ax, az, bx, bz, jx, jz, ix, iz]), b, kerb, 1, look.metro ? STEEL : LIGHT, PLAIN);
      if (kerb > 0.1) wall(deck, ix, iz, ay, ay + kerb, jx, jz, by, by + kerb, -e.nx, -e.nz, u, look.side);
      if (near && w.rank < 6 && w.rank !== RAIL) { const o = -0.1, h = w.rank ? 0.86 : 0.98; wall(roof, ax + e.nx * o, az + e.nz * o, ay + kerb, ay + kerb + h, bx + e.nx * o, bz + e.nz * o, by + kerb, by + kerb + h, e.nx, e.nz, u, 0x2c3134, IRON); beam(ax + e.nx * o, az + e.nz * o, ay + kerb + h + 0.05, bx + e.nx * o, bz + e.nz * o, by + kerb + h + 0.05, 0.035, 0.06, 0x2c3134, true); }
      // The narrow gangway beside the tracks of an elevated railway.
      if (near && look.metro) { const o = 0.75; sheet(deck, turned([ax, az, bx, bz, bx + e.nx * o, bz + e.nz * o, ax + e.nx * o, az + e.nz * o]), b, 0.02, 1, 0x5d5143, PLAIN); sheet(deck, turned([ax, az, bx, bz, bx + e.nx * o, bz + e.nz * o, ax + e.nx * o, az + e.nz * o]), b, -0.06, -1, 0x4b4037, PLAIN); for (const h of [0.55, 1.05]) beam(ax + e.nx * o, az + e.nz * o, ay + h, bx + e.nx * o, bz + e.nz * o, by + h, 0.025, 0.05, STEEL, true); }
    }
  }
  function wet(x: number, z: number) { return (mask.at(x, z) & (WATER | ROAD)) === WATER; }

  /** Treads and risers up a steep path. */
  function steps(b: Bit) {
    const n = Math.max(1, Math.round(Math.abs(b.yb - b.ya) / 0.17)), up = Math.sign(b.yb - b.ya) || 1, px = -b.dz * b.half, pz = b.dx * b.half, h = (b.yb - b.ya) / n;
    if (!near) { sheet(deck, b.poly, b, 0.08, 1, 0xb3aea3, PLAIN); return; }
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, y = b.ya + h * (i + (up > 0 ? 1 : 0)) + 0.02, [ax, az, cx, cz] = [mix(b.ax, b.bx, t0), mix(b.az, b.bz, t0), mix(b.ax, b.bx, t1), mix(b.az, b.bz, t1)];
      sheet(deck, turned([ax + px, az + pz, cx + px, cz + pz, cx - px, cz - pz, ax - px, az - pz]), b, 0, 1, i % 2 ? 0xb3aea3 : 0xaba69b, PLAIN, () => y);
      const [rx, rz] = up > 0 ? [ax, az] : [cx, cz];
      wall(deck, rx + px, rz + pz, y - Math.abs(h), y, rx - px, rz - pz, y - Math.abs(h), y, -b.dx * up, -b.dz * up, 0, 0x9b978d);
    }
  }
  /** Two rails, and on an elevated railway the wooden ties that one looks up through. */
  function rails(b: Bit, open: boolean) {
    for (const o of [-0.72, 0.72]) { const x = -b.dz * o, z = b.dx * o, w = 0.05; sheet(deck, turned([b.ax + x - b.dz * w, b.az + z + b.dx * w, b.bx + x - b.dz * w, b.bz + z + b.dx * w, b.bx + x + b.dz * w, b.bz + z - b.dx * w, b.ax + x + b.dz * w, b.az + z - b.dx * w]), b, local[b.way].w.tram ? 0.095 : 0.2, 1, 0x8c8c8e, PLAIN); if (!local[b.way].w.tram) for (const e of [-1, 1]) wall(deck, b.ax + x - b.dz * w * e, b.az + z + b.dx * w * e, b.ya + 0.06, b.ya + 0.2, b.bx + x - b.dz * w * e, b.bz + z + b.dx * w * e, b.yb + 0.06, b.yb + 0.2, -b.dz * e, b.dx * e, b.s, 0x5f554c); }
    if (!open) return;
    for (let s = Math.ceil(b.s / 0.72) * 0.72 - b.s; s < b.len; s += 0.72) {
      const x = b.ax + b.dx * s, z = b.az + b.dz * s, w = 0.14, h = b.half - 0.1, q = turned([x - b.dz * h - b.dx * w, z + b.dx * h - b.dz * w, x - b.dz * h + b.dx * w, z + b.dx * h + b.dz * w, x + b.dz * h + b.dx * w, z - b.dx * h + b.dz * w, x + b.dz * h - b.dx * w, z - b.dx * h - b.dz * w]);
      sheet(deck, q, b, 0.06, 1, 0x5d5143, PLAIN); sheet(deck, q, b, -0.12, -1, 0x4b4037, PLAIN);
    }
  }

  /** The same lines as on the ground, on every deck that no other one covers. */
  function paint() {
    local.forEach(({ w, half }, way) => {
      if (w.rank < 3 || w.rank === RAIL) return;
      const mine = bits.filter((b) => b.way === way), l = lineOf({ ...w, half: half - 0.5, p: w.p.map((v, i) => v - (i % 2 ? ty : tx) * EXT) }, k);
      if (l.len < 6) return;
      const bitAt = (s: number) => { let lo = 0, hi = mine.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (mine[m].s <= s) lo = m; else hi = m - 1; } return mine[lo]; };
      const put: Put = (poly, rgb, _, f) => { const mid = poly.reduce((a, v, i) => a + (v - (i % 2 ? f.z : f.x)) * (i % 2 ? f.dz : f.dx), 0) / (poly.length / 2); sheet(mark, turned(poly), bitAt(mid), 0.095, 1, rgb, PAINT); };
      const taken = (q: Line, s: number, off: number) => { const { x, z } = spot(q, s, off), b = bitAt(s), y = yOf(b, x, z); return near_(x, z, x, z).some((o) => o.way !== way && local[o.way].w.rank > 1 && local[o.way].w.rank !== RAIL && Math.abs(yOf(o, x, z) - y) < STEP && holds(o.planes, x, z, -0.35)); };
      lane(l, 0.02, l.len - 0.02, Math.max(1, Math.round((l.half * 2) / 3.4)), put, region, taken);
    });
  }

  /** Piers below a way and whatever lies beside it. They stand beside the streets below, not in them. */
  function carry(way: number) {
    const { w } = local[way], look = looks[way], apart = look.metro ? 16 : w.rank ? 32 : 20;
    if (w.bank || w.tram) return;
    const mine = bits.filter((b) => b.way === way);
    if (!mine.length) return;
    const all = mine.at(-1)!;
    for (let next = Math.min(apart / 2, (all.s + all.len) / 2), tries = 0; next < all.s + all.len; ) {
      const b = mine.find((q) => next <= q.s + q.len) ?? all, t = next - b.s, x = b.ax + b.dx * t, z = b.az + b.dz * t, y = mix(b.ya, b.yb, t / b.len), low = below(x, z), tall = y - look.thick - low, gap = Math.max(apart, tall * 1.7);
      const have = piers.find((p) => Math.abs(p.y - y) < STEP + 0.6 && Math.abs((x - p.x) * p.dx + (z - p.z) * p.dz) < gap * 0.55 && ((o) => o > p.lo - 1 && o < p.hi + 1)((z - p.z) * p.dx - (x - p.x) * p.dz));
      if (tall < 2.2 || have || hangs(x / k + tx * EXT, z / k + ty * EXT, k)) { next += have ? gap * 0.6 : 6; tries = 0; continue; }
      if (pier(b, x, z, y, low, look.metro, look.thick) || ++tries > 2) { next += gap; tries = 0; } else next += 5;
    }
  }
  function pier(b: Bit, x: number, z: number, y: number, low: number, metro: boolean, thick: number): boolean {
    // How far the decks that lie side by side here reach to the left and to the right.
    let lo = -b.half, hi = b.half;
    const beside = near_(x - 30, z - 30, x + 30, z + 30).filter((o) => Math.abs(o.dx * b.dx + o.dz * b.dz) > 0.92 && Math.abs(yOf(o, x, z) - y) < STEP && ((t) => t > -1 && t < o.len + 1)((x - o.ax) * o.dx + (z - o.az) * o.dz)).map((o) => { const c = (o.az - z) * b.dx - (o.ax - x) * b.dz; return [c - o.half, c + o.half]; });
    for (let go = 0; go < 6; go++) for (const [a, c] of beside) if (a < hi + JOIN && c > lo - JOIN) { lo = Math.min(lo, a); hi = Math.max(hi, c); }
    const wide = hi - lo, r = metro ? 0.24 : wide < 4 ? 0.3 : clamp(wide * 0.055, 0.45, 0.95), at = (o: number) => [x - b.dz * o, z + b.dx * o];
    const free = (o: number) => {
      const [px, pz] = at(o);
      if (px < 0 || pz < 0 || px >= mask.k ** -1 * 2048 || pz >= mask.k ** -1 * 2048 || mask.at(px, pz) & HOUSE) return false;
      if (occupied(px, pz, r + 0.4, 1)) return false;
      if (lanes.size) for (const e of [-r - 0.4, 0, r + 0.4]) for (const f of [-r - 0.4, 0, r + 0.4]) if (lanes.has(cell(px + e, pz + f))) return false;
      return !near_(px, pz, px, pz).some((q) => holds(q.planes, px, pz, r + 0.3) && yOf(q, px, pz) < y - 2);
    };
    const pick = (want: number, from: number, to: number) => { for (let d = 0; d < 12; d += 0.7) for (const s of [1, -1]) { const o = want + d * s; if (o >= from && o <= to && free(o)) return o; } return null; };
    const feet: number[] = [], more = metro ? 8 : wide < 4 ? 1 : 7;
    if (wide < (metro ? 3 : 8.5)) { const c = pick((lo + hi) / 2, (lo + hi) / 2 - wide * 0.25, (lo + hi) / 2 + wide * 0.25); if (c !== null) feet.push(c); }
    if (!feet.length) {
      const a = pick(lo + Math.min(1.4, wide * 0.2), lo - more, (lo + hi) / 2 - 0.5), c = pick(hi - Math.min(1.4, wide * 0.2), (lo + hi) / 2 + 0.5, hi + more);
      if (a === null || c === null) return false;
      feet.push(a, c);
      for (let n = Math.round((c - a) / 11), i = 1; i < n; i++) { const m = pick(mix(a, c, i / n), mix(a, c, (i - 0.4) / n), mix(a, c, (i + 0.4) / n)); if (m !== null) feet.push(m); }
    }
    piers.push({ x, z, dx: b.dx, dz: b.dz, lo, hi, y });
    const rgb = metro ? STEEL : 0x9d9a92, top = y - thick + (metro ? 0.45 : 0.02), deep = metro ? 0.75 : wide < 4 ? 0.25 : clamp(wide * 0.08, 0.7, 1.3), from = Math.min(lo + 0.3, ...feet.map((o) => o - r)), to = Math.max(hi - 0.3, ...feet.map((o) => o + r)), [ax, az] = at(from), [cx, cz] = at(to);
    beam(ax, az, top, cx, cz, top, metro ? 0.2 : r * 1.05, deep, rgb, true);
    for (const e of [[ax, az, -1], [cx, cz, 1]]) { const w = metro ? 0.2 : r * 1.05; wall(deck, e[0] + b.dx * w, e[1] + b.dz * w, top - deep, top, e[0] - b.dx * w, e[1] - b.dz * w, top - deep, top, -b.dz * e[2], b.dx * e[2], 0, rgb); }
    for (const o of feet) {
      const [px, pz] = at(o), g = below(px, pz), n = metro ? 4 : 8, turn = metro ? Math.PI / 4 : Math.PI / 8, R = metro ? r * 1.2 : r;
      for (let i = 0; i < n; i++) {
        const u = Math.atan2(b.dz, b.dx) + turn + (i / n) * Math.PI * 2, v = u + (Math.PI * 2) / n, m = (u + v) / 2;
        wall(deck, px + Math.cos(u) * R, pz + Math.sin(u) * R, Math.min(g, low) - 2, top - deep, px + Math.cos(v) * R, pz + Math.sin(v) * R, Math.min(g, low) - 2, top - deep, Math.cos(m), Math.sin(m), i * 0.4, rgb);
      }
      // A pier in the river is only reachable on its deck. Don't let
      // its collision cylinder stick through a low wooden footbridge.
      if (!region.alpine || !wet(px, pz)) out.posts.push(px, pz, r, 30);
    }
    return true;
  }
}

/** Takes away trees and lamps that would stick through a deck, together with the trunks and posts that one bumps into. */
export function clearBelow(over: Spans['over'], props: { trees: number[]; /** Four more numbers for each tree, or none. */ forms: number[]; lamps: number[]; signals: number[]; posts: number[] }, x0: number, z0: number) {
  const gone = new Set<string>(), sift = (list: number[], n: number, tall: (i: number) => number, pad: number, more: number[] = []) => {
    let to = 0;
    for (let i = 0; i < list.length; i += n) {
      if (over(list[i] - x0, list[i + 2] - z0, pad) < list[i + 1] + tall(i)) { gone.add(`${list[i]},${list[i + 2]}`); continue; }
      for (let k = 0; k < n; k++) list[to + k] = list[i + k];
      if (more.length) for (let k = 0; k < 4; k++) more[(to / n) * 4 + k] = more[(i / n) * 4 + k];
      to += n;
    }
    list.length = to;
    if (more.length) more.length = (to / n) * 4;
  };
  sift(props.trees, 6, (i) => (props.forms.length ? props.forms[(i / 6) * 4 + 1] : treeHeight(props.trees[i + 4], props.trees[i + 3])), 2, props.forms);
  sift(props.lamps, 5, (i) => (props.lamps[i + 4] ? 0.4 : 7.9), 1.2); // Those on walls hang from where they are.
  sift(props.signals, 5, () => 6.4, 1.2);
  if (!gone.size) return;
  let to = 0;
  for (let i = 0; i < props.posts.length; i += 4) if (!gone.has(`${props.posts[i]},${props.posts[i + 1]}`)) { for (let k = 0; k < 4; k++) props.posts[to + k] = props.posts[i + k]; to += 4; }
  props.posts.length = to;
}
