import { clamp, hash, mercX, mercY, mix, smooth, TILES } from '../shared/geo';
import { RISE, treeHeight } from '../shared/types';
import type { Region } from '../shared/region';
import { ASPHALT, CAST, cut, GRAVEL, gridHeight, type Ground, HOUSE, IRON, type Mask, MESH, PAINT, PATCHED, PLAIN, PLANKS, ROAD, SLABS, STAND, STREET, STRIP_LIGHT, TRACK, type Surf, WATER, within } from './geom';
import { type Approach, type Edge, inside, minus, sides, turned, without } from './kerbs';
import type { House } from './buildings';
import { inRing } from './rings';
import type { Span } from './levels';
import { lanesAt, type Highway } from './lanes';
import { between, markLanes } from './roadwork';
import { lane, type Line, lineOf, PAVE, type Put, type Occupied, spot, strip, TAR, WHITE, yawOf } from './streets';
import { buildFrames, framed, modelled } from './frames';
import { EXT, floats, hangs, lengths, RAIL, steep, toCables, type Way } from './ways';

// Draws bridges. Carriageways, footways and rails that lie side by side at one height make one deck: it has a railing only
// at its outer edges, what lies between two of them is closed, and the same piers carry all of it.

/** A straight bit of a way: its shape seen from above and where it lies. */
export interface Bit { skew?: number; id: number; /** Around everything that may belong to the same deck. */ box: number[]; poly: number[]; planes: number[]; way: number; ax: number; az: number; bx: number; bz: number; dx: number; dz: number; len: number; s: number; ya: number; yb: number; /** Half its width: at its widest, and at both ends. */ half: number; ha: number; hb: number; /** Height above the water if it floats, or 0. */ float: number }
interface Pier { x: number; z: number; dx: number; dz: number; lo: number; hi: number; y: number }
/** An open edge of a deck, with its direction to the outside. */
export interface Rim { bank?: boolean; ax: number; az: number; ay: number; bx: number; bz: number; by: number; nx: number; nz: number; s: number; rank: number; way: number; side: number; /** How far the ground lies below it. */ tall: number }
export interface Site { tx: number; ty: number; /** Metres of one map unit. */ k: number; below: (x: number, z: number) => number; mask: Mask; lines: Approach[]; ground: Ground; occupied: Occupied; region: Region; near: boolean; bigCity?: boolean; houses?: House[]; walk?: Surf; deck: Surf; roof: Surf; mark: Surf }
export interface Spans {
  /** Ends of low road bridges where a quay must fit below the roadway. */
  landings: { x: number; z: number; half: number }[];
  /** Height of the lowest underside over a point, or Infinity. */ over(x: number, z: number, pad: number): number;
  /** What closes the gaps between two decks, to ride on: x, y, z of the middle line. */ joints: { pts: number[]; half: number; raised?: boolean; frontage?: boolean }[];
  /** Walls below the ends of bridges, and piers as x, z, radius, height. */ solid: number[]; posts: number[];
  /** The lamps on highways, as in TileData. */ lamps: number[]; /** Both ends of the wires above railways, and what kind they are. */ wires: number[]; /** All open edges. */ rims: Rim[];
}

/** So far apart, in metres, two decks still belong together (rails and a road, or two decks on the same floats, may be farther apart), and so much one may lie above the other. */
const JOIN = 2.4, WIDE = 6, STEP = 1.4;
const CONCRETE = 0xa3a399, LIGHT = 0xaeada4, SHADE = 0x96968c, STEEL = 0x59615c, PALE = 0x9c9b93, DARK = 0x2c3134;
/** Cities whose elevated railways are of steel and a hundred years old. All others have built them of concrete. */
const STEEL_TOWNS = [[41.88, -87.63], [40.73, -73.95], [39.96, -75.17], [42.36, -71.06], [52.51, 13.4], [53.55, 9.99], [48.86, 2.34]];

/** Four corners in a ring, each with its pattern numbers, turned so that one looks at them from where n points. */
export function face(s: Surf, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, nx: number, ny: number, nz: number, u0: number, u1: number, va: number, vb: number, vc: number, vd: number, rgb: number, kind: number) {
  const l = Math.hypot(nx, ny, nz) || 1, X = nx / l, Y = ny / l, Z = nz / l;
  const a = s.vert(ax, ay, az, X, Y, Z, u0, va, rgb, kind), b = s.vert(bx, by, bz, X, Y, Z, u1, vb, rgb, kind), c = s.vert(cx, cy, cz, X, Y, Z, u1, vc, rgb, kind), d = s.vert(dx, dy, dz, X, Y, Z, u0, vd, rgb, kind);
  const ex = cx - ax, ey = cy - ay, ez = cz - az, fx = dx - bx, fy = dy - by, fz = dz - bz;
  if ((ey * fz - ez * fy) * nx + (ez * fx - ex * fz) * ny + (ex * fy - ey * fx) * nz > 0) s.quad(a, b, c, d); else s.quad(b, a, d, c);
}

/** Keep the kerb for posts, but end the ground sidewalk where the deck supplies
 * the walks. Return the position of the crossing to paint on the deck. */
function landing(lines: Line[], x: number[], z: number[], rank: number) {
  const profile = lengths(x.flatMap((v, i) => [v, z[i]])), len = profile.at(-1)!;
  const back = (l: Line) => Math.hypot(l.p[0] - x[0], l.p[1] - z[0]) > 1;
  const n = lines.findIndex((l) => {
    if (l.rank !== rank || l.oneway || !l.walk || l.lay || l.main || l.measured || l.piers || l.len < len - 1) return false;
    if (back(l) && Math.hypot(l.p.at(-2)! - x[0], l.p.at(-1)! - z[0]) > 1) return false;
    const q = spot(l, back(l) ? l.len - len : len);
    return Math.hypot(q.x - x.at(-1)!, q.z - z.at(-1)!) < 2;
  });
  if (n < 0) return 0;
  const l = lines[n], reverse = back(l);
  // Sample the traffic route at each change of grade. A long chord across the
  // junction could otherwise pick up the height of a ramp underneath.
  const at = [...l.s, ...profile.map((s) => reverse ? l.len - s : s)].sort((a, b) => a - b);
  const part = (a: number, b: number) => {
    const p = [a, ...at.filter((d, i) => d > a + 0.01 && d < b - 0.01 && d - at[i - 1] > 0.01), b].flatMap((d) => { const q = spot(l, d); return [q.x, q.z]; }), s = lengths(p);
    return { ...l, p, s, len: s.at(-1)!, cross: l.cross.filter((c) => c.s >= a && c.s <= b).map((c) => ({ ...c, s: c.s - a })) };
  };
  if (l.len - len >= 4) {
    const rest = reverse ? part(0, l.len - len) : part(len, l.len);
    for (const c of rest.cross) for (const o of lines[c.other].cross) if (o.other === n) o.other = lines.length;
    lines.push(rest);
    lines[n] = reverse ? part(l.len - len, l.len) : part(0, len);
  }
  lines[n].walk = 0.7; lines[n].verge = 0;
  const c = lines[n].cross;
  if (c.length !== 1) return 0;
  const s = (reverse ? lines[n].len - c[0].s : c[0].s) + c[0].half + 0.6;
  return len - s >= 13 ? s : 0;
}

/** The map draws the two kerb tracks, the road and its walks as separate
 * bridges. On a straight overpass they share both the slab and its grade. */
function tramDecks(all: Span[], { tx, ty, k, lines }: Site) {
  const joints = new Map<Span, [number, number, number]>(), fitted = new Set<Span>();
  const tracks = all.filter(w => w.tram && !w.bank);
  if (!tracks.length) return { joints, fitted };
  for (const w of all) {
    if (!w.frontage || w.bank || w.oneway || w.rank < 2 || w.rank > 5) continue;
    const [x, z] = w.p, u = w.p.at(-2)! - x, v = w.p.at(-1)! - z, l = Math.hypot(u, v);
    if (l * k < 20 || l * k > 180) continue;
    const dx = u / l, dz = v / l;
    const along = (a: number, b: number) => (a - x) * dx + (b - z) * dz;
    const side = (a: number, b: number) => ((b - z) * dx - (a - x) * dz) * k;
    if (w.p.some((a, i) => !(i % 2) && Math.abs(side(a, w.p[i + 1])) > .2)) continue;
    const beside = (o: Span) => {
      if (o.layer !== w.layer || o.bank || o.steps) return 0;
      const p = o.p, a = along(p[0], p[1]), b = along(p.at(-2)!, p.at(-1)!);
      if (Math.max(Math.abs(Math.min(a, b)), Math.abs(Math.max(a, b) - l)) * k > 2) return 0;
      const d = (side(p[0], p[1]) + side(p.at(-2)!, p.at(-1)!)) / 2;
      return p.every((a, i) => i % 2 || Math.abs(side(a, p[i + 1]) - d) < 1) ? d : 0;
    };
    const meets = (a: number, b: number) => {
      const t = along(a, b);
      return Math.abs(side(a, b)) < .2 && Math.min(Math.abs(t), Math.abs(t - l)) * k < .5;
    };
    const pair = tracks.map(o => [o, beside(o)] as const).filter(([, d]) => Math.abs(d) > w.half && Math.abs(d) < w.half + 5);
    if (pair.length !== 2 || pair[0][1] * pair[1][1] >= 0) continue;
    // Take the approach width where surveyed. Cut its kerbs square to the
    // deck so the usual round end doesn't wrap down onto the freeway.
    const reach = Math.max(...pair.map(([, d]) => Math.abs(d)));
    let half = reach + 1.2;
    const ends = new Map<Span, number[]>();
    for (const line of lines) if ((line.rank === w.rank && !line.oneway) || line.tram) for (const s of [0, line.len]) {
      const q = spot(line, s), a = q.x / k + tx * EXT, b = q.z / k + ty * EXT, t = along(a, b), dot = dx * q.dx + dz * q.dz;
      if (Math.abs(dot) < .95) continue;
      if (line.tram) {
        const match = pair.find(([, d]) => Math.abs(d - side(a, b)) < 1);
        if (!match || Math.min(Math.abs(t), Math.abs(t - l)) * k > 2) continue;
        // An embedded track needs no ballast shoulder cutting into the kerb.
        line.half = .9;
        const [o] = match, p = ends.get(o) ?? [], i = t < l / 2 ? 0 : 2;
        const r = spot(line, s ? s - 1.5 : 1.5);
        p[i] = r.x / k + tx * EXT; p[i + 1] = r.z / k + ty * EXT;
        ends.set(o, p);
      } else {
        if (!meets(a, b)) continue;
        if (line.section && line.half > reach + .9 && line.half < reach + 2) half = line.half;
      }
      line[s ? 'endDeck' : 'startDeck'] = [-dz * Math.sign(dot), dx * Math.sign(dot)];
    }
    for (const o of all) {
      if (o.bank && o.rank === w.rank && o.frontage) for (const i of [0, o.p.length - 2]) {
        if (!meets(o.p[i], o.p[i + 1])) continue;
        o.half = half; fitted.add(o);
        joints.set(o, [i / 2, -dz, dx]);
      }
      if (o.rank && !o.tram) continue;
      const d = beside(o);
      if (o.tram ? !pair.some(([p]) => p === o) : Math.abs(d) < half + 1.7 || Math.abs(d) > half + 4) continue;
      o.frontage = true;
      o.p = w.p.map((a, i) => a + (i % 2 ? dx : -dz) * d / k);
      o.y = w.y!.map(h => o.tram ? h : h + .1);
      // These already meet at the surveyed kerb. Adding the usual
      // bridge shoulders would put a step in the walk at both ends.
      o.half = o.tram ? .9 : Math.abs(d) - half;
      fitted.add(o);
      // Overlap the embedded rails at the skew joint. Carry the walks
      // over the last grid cell where a ramp cuts into the bank.
      for (const i of [0, o.p.length - 2]) {
        const p = ends.get(o), j = i ? 2 : 0, f = (i ? 1 : -1) * 3.5 / k;
        if (p?.[j] !== undefined) { o.p[i] = p[j]; o.p[i + 1] = p[j + 1]; }
        else if (!o.tram) { o.p[i] += f * dx; o.p[i + 1] += f * dz; }
      }
    }
    w.half = half; fitted.add(w);
  }
  return { joints, fitted };
}

/** A raised highway approach follows the ground line out from the span.
 * End that same road at the foot of the bank, leaving crossings underneath. */
export function endAtBanks(lines: Approach[], ways: Span[], tx: number, ty: number, k: number) {
  let changed = false;
  for (const w of ways) {
    if (!w.bank || w.lay || w.rank < 6 || w.rank === RAIL) continue;
    const p = w.p.map((v, i) => (v - (i % 2 ? ty : tx) * EXT) * k), len = lengths(p).at(-1)!;
    for (const [i, l] of lines.entries()) {
      if (l.rank < 5 || l.rank === RAIL || l.lay || l.len < len - .1) continue;
      const last = l.p.length - 2, back = l.p[last] === p[0] && l.p[last + 1] === p[1];
      if (!back && (l.p[0] !== p[0] || l.p[1] !== p[1])) continue;
      const at = back ? l.len - len : len, q = spot(l, at);
      if (Math.hypot(q.x - p.at(-2)!, q.z - p.at(-1)!) > .1) continue;
      changed = true;
      if (l.len - len < .1) lines.splice(i, 1);
      else {
        const rest = l.p.filter((_, j) => back ? l.s[j >> 1] < at - .01 : l.s[j >> 1] > at + .01);
        if (back) rest.push(q.x, q.z); else rest.unshift(q.x, q.z);
        const s = lengths(rest);
        lines[i] = { ...l, p: rest, s, len: s.at(-1)! };
        lines[i][back ? 'endDeck' : 'startDeck'] = [-q.dz, q.dx];
      }
      break;
    }
  }
  return changed;
}

/** Where a highway uses the street painter, match each carriageway before
 * joining decks. Shoulders and the gap between them carry no traffic. */
export function deckLanes(ways: Span[], roads: Highway[], tx: number, ty: number, k: number) {
  for (const w of ways) if (w.rank >= 6 && w.rank < RAIL && w.oneway && !w.ramp && !w.lay) {
    // Both banks are built out from the deck. One runs against traffic.
    const p = w.p.map((v, i) => ((w.reversed ? w.p[w.p.length - 2 - i + (i % 2) * 2] : v) - (i % 2 ? ty : tx) * EXT) * k);
    const f = lanesAt(roads, { p, rank: w.rank, ramp: false, oneway: true, bridge: !w.bank, layer: w.bank ? 0 : w.layer }, lengths(p).at(-1)! / 2);
    if (!f.known || f.back) continue;
    w.count = f.n;
    w.half = Math.min(w.half, f.n * f.wide / 2 + 1.5);
  }
}

export function buildSpans(ways: Span[], site: Site): Spans {
  const { tx, ty, k, below, mask, lines, occupied, region, near, deck, roof, mark } = site, bits: Bit[] = [], cells = new Map<number, number[]>(), C = 24, size = (EXT * k) | 0;
  const order = (w: Way) => (w.rank === RAIL ? (w.tram ? 9 : 8) : w.rank ? 7 - w.rank : 10), all = [...ways];
  for (const w of ways) if (w.approaches) all.push(...w.approaches);
  const { joints, fitted } = tramDecks(all, site);
  all.sort((a, b) => order(a) - order(b));
  const rusty = STEEL_TOWNS.some(([a, b]) => Math.hypot(mercX(b) * TILES - tx, mercY(a) * TILES - ty) * EXT * k < 25000), poured = !region.old && !region.europe;
  const landings: Spans['landings'] = [];
  // A street spanning water in one piece. Only join matching ends on the
  // same grade, never a nearby dead end or a road passing underneath.
  function meet(w: Way, x: number[], z: number[]) {
    const last = x.length - 1, y = w.y!, g = site.ground;
    if (!near || w.rank < 2 || w.rank > 5 || w.bank || w.dirt || w.lay || w.oneway || !x.some((a, i) => wet(a, z[i]))) return;
    const end = (i: number, j: number) => {
      if (Math.min(x[i], z[i], size - x[i], size - z[i]) < w.half + 1 || Math.abs(g.height(x[i], z[i]) - y[i]) > 0.2) return;
      for (let n = 0; n < lines.length; n++) {
        const l = lines[n];
        if (l.rank !== w.rank || l.half !== w.half || l.lay || l.dirt || l.oneway) continue;
        const p = l.p, s = p[0] === x[i] && p[1] === z[i] ? 0 : p[p.length - 2] === x[i] && p[p.length - 1] === z[i] ? l.len : -1;
        if (s < 0 || (s ? s - l.s[l.s.length - 2] : l.s[1]) < (l.half + l.walk) * 0.7) continue;
        const q = spot(l, s), u = x[j] - x[i], v = z[j] - z[i], d = (s ? 1 : -1) * Math.hypot(u, v);
        if ((q.dx * u + q.dz * v) / d > 0.95) return { l, s, i, dx: u / d, dz: v / d, own: (n % 5) * 0.0025 };
      }
    };
    const a = end(0, 1), b = end(last, last - 1);
    if (!a || !b || !(a.l.walk || b.l.walk)) return;
    for (const { l, s, i, dx, dz, own } of [a, b]) {
      if (l.walk) l[s ? 'endDeck' : 'startDeck'] = [-dz, dx];
      landings.push({ x: x[i], z: z[i], half: l.half });
      // Turn the last 30 cm of each stripe to meet the deck squarely.
      // The small extra lift used by paveStreets goes to zero at the joint.
      if (region.yellow && l.rank >= 3 && !l.piers && l.len > 3 && l.cross.every((c) => Math.abs(c.s - s) > c.half + 4)) {
        lane(l, s ? s - 0.3 : 0, s || 0.3, 2, (p, rgb, kind, f) => {
          for (const j of s ? [2, 4] : [0, 6]) {
            const off = (p[j + 1] - z[i]) * f.dx - (p[j] - x[i]) * f.dz;
            p[j] = x[i] - dz * off; p[j + 1] = z[i] + dx * off;
          }
          g.drape(mark, p, rgb, kind, (a, b) => RISE.road + 0.015 + own * smooth(0, 0.3, Math.abs((a - x[i]) * dx + (b - z[i]) * dz)), f);
        }, region, () => false);
      }
    }
    // The wheels still see the round pavement out to the width of the
    // approach. Clear it with a gentle crown, keeping both ends fixed.
    for (let i = 1; i < last; i++) {
      const first = Math.hypot(x[i] - x[0], z[i] - z[0]), far = Math.hypot(x[i] - x[last], z[i] - z[last]);
      if (Math.min(first, far) > 20) continue;
      const limit = (j: number) => y[j] + steep(w) * Math.hypot(x[i] - x[j], z[i] - z[j]);
      const rise = (a.l.walk && first < 10) || (b.l.walk && far < 10) ? 0.5 : 0.35;
      y[i] = Math.max(y[i], Math.min(g.height(x[i], z[i]) + rise, y[i] + 0.6, limit(i - 1), limit(i + 1)));
    }
    return true;
  }
  const local = all.map((w) => {
    const x: number[] = [], z: number[] = [];
    let room = 99;
    for (let i = 0; i < w.p.length; i += 2) { x.push((w.p[i] - tx * EXT) * k); z.push((w.p[i + 1] - ty * EXT) * k); if (w.rank) room = Math.min(room, toCables(w.p[i], w.p[i + 1], k) - 0.8); }
    // A freeway is not everywhere as wide.
    const wide = (h: number) => fitted.has(w) ? h : Math.max(1, Math.min(h, room)) + (w.rank === RAIL ? 0.8 : w.rank ? 0.5 : 0.2);
    return { w, x, z, y: w.y!, through: meet(w, x, z), half: wide(w.half), halves: x.map((_, i) => wide(w.lay ? w.lay.half[i] : w.half)), /** Its first bit, and the one after its last. */ from: 0, to: 0, /** Whether another road lies on the same deck. */ shared: false, zebra: 0 };
  });
  const out: Spans = { over, landings, joints: [], solid: [], posts: [], lamps: [], wires: [], rims: [] };
  const cellsOf = (x0: number, z0: number, x1: number, z1: number, fn: (id: number) => void) => { for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) fn(i * 4096 + j); };
  const seen: number[] = []; let turn = 0;
  /** All bits that a box touches, or that lie so close to it that they may belong together. */
  const near_ = (x0: number, z0: number, x1: number, z1: number): Bit[] => {
    const o: Bit[] = []; turn++;
    cellsOf(x0, z0, x1, z1, (id) => { const c = cells.get(id); if (c) for (const i of c) if (seen[i] !== turn) { seen[i] = turn; const b = bits[i]; if (b.box[0] <= x1 && b.box[2] >= x0 && b.box[1] <= z1 && b.box[3] >= z0) o.push(b); } });
    return o;
  };
  const holds = (planes: number[], x: number, z: number, pad = 0) => { for (let i = 0; i < planes.length; i += 3) if (planes[i] * x + planes[i + 1] * z + planes[i + 2] < -pad) return false; return true; };
  const yOf = (b: Bit, x: number, z: number) => {
    const u = (x - b.ax) * b.dx + (z - b.az) * b.dz;
    // A slant joint starts at a different distance along each edge.
    const start = b.skew ? b.skew * ((z - b.az) * b.dx - (x - b.ax) * b.dz) : 0;
    return mix(b.ya, b.yb, clamp((u - start) / (b.len - start), 0, 1));
  };
  const guided = (w: Way) => w.rank === RAIL && !!w.metro && !(w.metro === 'subway' && rusty);
  const joins = (a: Bit, b: Bit) => { const v = local[a.way].w, w = local[b.way].w; return (v.crossing && v.crossing === w.crossing) || (steel_[a.id] && steel_[b.id]) || (guided(v) && w.rank > 1) || (guided(w) && v.rank > 1) ? WIDE : JOIN; };

  local.forEach((me, way) => {
    const { w, x, z, y, half, halves } = me, n = x.length;
    if (w.bank && w.crossing) {
      // A wheel can roll a little beyond the end of each piece. Keep those
      // overruns short at a change of grade.
      const pts = [x[0], y[0], z[0]];
      for (let i = 1; i < n; i++) {
        const count = Math.ceil(Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]) / 4);
        for (let j = 1; j <= count; j++) for (const a of [x, y, z]) pts.push(mix(a[i - 1], a[i], j / count));
      }
      // The bank carries the street itself. A rider starting here cannot be underneath it.
      out.joints.push({ pts, half, raised: true, frontage: w.frontage });
      if (w.rank && !w.transverse) me.zebra = landing(lines, x, z, w.rank);
    }
    me.from = bits.length;
    // Footways, trams and trains on a road bridge lie as high as its roadway does.
    if (!w.frontage && !w.crossing && (order(w) > 8 || guided(w))) for (let i = 0; i < n; i++) {
      const far = guided(w) ? WIDE : JOIN;
      let best = far, to = y[i];
      for (const b of near_(x[i], z[i], x[i], z[i])) {
        const o = Math.abs((x[i] - b.ax) * b.dz - (z[i] - b.az) * b.dx) - b.half - half, t = (x[i] - b.ax) * b.dx + (z[i] - b.az) * b.dz, v = yOf(b, x[i], z[i]), r = local[b.way].w.rank;
        if (!r || r === RAIL || t <= -1 || t >= b.len + 1 || o >= best) continue;
        // The two profiles of a long bridge can drift apart. A parallel walk
        // overlapping the road on the same layer still belongs to that deck.
        const j = i ? i - 1 : 1, dx = x[i] - x[j], dz = z[i] - z[j];
        const along = !w.rank && !w.steps && o < 0 && w.layer === local[b.way].w.layer && Math.abs(dx * b.dz - dz * b.dx) < 0.1 * Math.hypot(dx, dz);
        // A walk over a trail passage belongs to its deck too, however steep the bank.
        const through = local[b.way].w.passage && !w.rank && o < 1;
        if (Math.abs(v - y[i]) < (along ? 8 : through ? 5 : 2.6)) { best = o; to = v + (w.rank || o < -half ? 0 : 0.14); }
      }
      y[i] = to;
    }
    const across: [number, number][] = [];
    for (let i = 0; i < n; i++) { if (w.lay) { across.push([w.lay.nx[i], w.lay.nz[i]]); continue; } const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1), dx = x[c] - x[a], dz = z[c] - z[a], l = Math.hypot(dx, dz) || 1; across.push([-dz / l, dx / l]); }
    // A turning lane can bend exactly at the bridge joint. Give its bank the
    // same end face as the deck or the walk will poke through the outside bend.
    if (w.frontage && w.transverse && w.rank && !w.lay) for (const i of [0, n - 1]) {
      for (const b of near_(x[i], z[i], x[i], z[i])) {
        const o = local[b.way].w;
        if (o.bank || !o.frontage || !!o.oneway !== !!w.oneway || o.rank !== w.rank || half !== b.half) continue;
        const d = b.ax === x[i] && b.az === z[i] ? -1 : b.bx === x[i] && b.bz === z[i] ? 1 : 0;
        const s = i ? -d : d;
        if (s * (b.dx * across[i][1] - b.dz * across[i][0]) < .9 || Math.abs(y[i] - (d > 0 ? b.yb : b.ya)) > .05) continue;
        across[i] = [-s * b.dz, s * b.dx];
        break;
      }
    }
    // Turn the first cross section of an approach to the exact edge of its deck.
    let skew = 0;
    if (w.bank && w.rank && !w.lay && !w.crossing) for (const b of near_(x[0], z[0], x[0], z[0])) {
      if (!local[b.way].w.passage || b.half !== half) continue;
      const d = b.ax === x[0] && b.az === z[0] ? -1 : b.bx === x[0] && b.bz === z[0] ? 1 : 0;
      const [nx, nz] = across[0], dot = d * (b.dx * nz - b.dz * nx);
      if (dot < 0.9) continue;
      skew = -d * (b.dx * nx + b.dz * nz) / dot;
      across[0] = [-d * b.dz, d * b.dx];
      y[0] = d > 0 ? b.yb : b.ya;
      w.passage = true;
      break;
    }
    const joint = joints.get(w);
    if (joint) {
      const [i, a, b] = joint;
      across[i] = a * across[i][0] + b * across[i][1] > 0 ? [a, b] : [-a, -b];
    }
    for (let i = 0, s = 0; i + 1 < n; i++) {
      const dx = x[i + 1] - x[i], dz = z[i + 1] - z[i], len = Math.hypot(dx, dz), h = halves[i], o = halves[i + 1];
      if (len < 0.01) continue;
      const [px, pz] = across[i], [qx, qz] = across[i + 1], p = turned([x[i] + px * h, z[i] + pz * h, x[i + 1] + qx * o, z[i + 1] + qz * o, x[i + 1] - qx * o, z[i + 1] - qz * o, x[i] - px * h, z[i] - pz * h]);
      const box = [Math.min(p[0], p[2], p[4], p[6]) - WIDE, Math.min(p[1], p[3], p[5], p[7]) - WIDE, Math.max(p[0], p[2], p[4], p[6]) + WIDE, Math.max(p[1], p[3], p[5], p[7]) + WIDE];
      const [at, high] = floats(((x[i] + x[i + 1]) / 2) / k + tx * EXT, ((z[i] + z[i + 1]) / 2) / k + ty * EXT, k);
      const id = bits.push({ skew: i ? 0 : skew, id: bits.length, box, poly: p, planes: sides(p), way, ax: x[i], az: z[i], bx: x[i + 1], bz: z[i + 1], dx: dx / len, dz: dz / len, len, s, ya: y[i], yb: y[i + 1], half: Math.max(h, o), ha: h, hb: o, float: at > 0.93 && wet((x[i] + x[i + 1]) / 2, (z[i] + z[i + 1]) / 2) ? high : 0 }) - 1;
      cellsOf(box[0], box[1], box[2], box[3], (c) => { const l = cells.get(c); if (l) l.push(id); else cells.set(c, [id]); });
      s += len;
    }
    me.to = bits.length;
  });

  /** Roads on the ground, so that no pier stands on one. In the mountains paths run under bridges too, and nothing may stand on them. */
  const paths = region.alpine || ways.some(w => w.passage);
  let lanes: Map<number, number[]> | null = null, roads: Set<number> | null = null;
  const onLane = (x: number, z: number, r: number): boolean => {
    if (occupied(x, z, r, 1)) return true;
    if (!paths) return false;
    if (!lanes) {
      lanes = new Map();
      for (const l of lines) if (!l.rank) for (let i = 2; i < l.p.length; i += 2) {
        const ax = l.p[i - 2], az = l.p[i - 1], bx = l.p[i], bz = l.p[i + 1], h = l.half + 1.6, seg = [ax, az, bx, bz, l.half];
        cellsOf(Math.min(ax, bx) - h, Math.min(az, bz) - h, Math.max(ax, bx) + h, Math.max(az, bz) + h, (id) => { const c = lanes!.get(id); if (c) c.push(...seg); else lanes!.set(id, [...seg]); });
      }
    }
    const c = lanes.get(Math.floor(x / C) * 4096 + Math.floor(z / C));
    if (c) for (let i = 0; i < c.length; i += 5) { const dx = c[i + 2] - c[i], dz = c[i + 3] - c[i + 1], t = clamp(((x - c[i]) * dx + (z - c[i + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(c[i] + dx * t - x, c[i + 1] + dz * t - z) < c[i + 4] + r) return true; }
    return false;
  };

  function over(x: number, z: number, pad: number): number {
    const c = cells.get(Math.floor(x / C) * 4096 + Math.floor(z / C));
    let low = Infinity;
    if (c) for (const i of c) { const b = bits[i], w = local[b.way].w; if (!(w.bank && w.crossing) && holds(b.planes, x, z, pad)) low = Math.min(low, yOf(b, x, z) - 1.1); }
    return low;
  }
  /** A flat shape on a deck, seen from above (up = 1) or from below. */
  const sheet = (s: Surf, p: number[], b: Bit, lift: number, up: number, rgb: number, kind: number, y: (x: number, z: number) => number = (x, z) => yOf(b, x, z)) => {
    // The joints of a concrete deck are drawn every 3.4 m from the middle of a lane. On a freeway they have to lie below the lines, however wide its lanes are.
    const { w, from, to, through } = local[b.way], lay = kind === CAST ? w.lay : undefined, i = b.id - from, one = lay ? 3.4 / lay.wide : 1;
    // The last metre of pavement and paint follows the cross slope of
    // the street at the joint, then levels out across the deck.
    if (((through || (w.passage && w.bank)) && (kind === ASPHALT || kind === PAINT)) || kind === PLANKS) {
      const join = (ax: number, az: number, dx: number, dz: number) => {
        const len = Math.min(w.bank ? 4 : w.footbridge ? 2.3 : 1, b.len * (w.bank ? 0.9 : 0.5)), c = ax * dx + az * dz + len, edge = cut(p, -dx, -dz, c);
        if (edge.length < 6) return;
        // Use one grid across the joint. Where the trail cuts into the
        // hillside the bank may rise through the edge of the asphalt.
        const grid = w.passage && site.ground.fine ? site.ground.fine : site.ground;
        const lay = (q: number[]) => grid.drape(s, q, rgb, kind, (x, z, h) => {
          const t = clamp((c - dx * x - dz * z) / len, 0, 1), up = y(x, z) - h;
          if (!w.footbridge) return lift + mix(w.passage ? Math.max(0, up) : up, RISE.road - .08, t);
          // Carry the cross slope at the landing onto the first boards,
          // without following the stream bed down under the bridge.
          const off = (z - az) * dx - (x - ax) * dz;
          const fall = site.ground.height(ax - dz * off, az + dx * off) - site.ground.height(ax, az);
          return lift + Math.max(RISE.foot - .08, up + fall * t);
        }, { x: b.ax - b.dx * b.s, z: b.az - b.dz * b.s, dx: b.dx, dz: b.dz });
        // On a long slope keep the narrow paint and the wide road on the same curve.
        if (w.passage && w.bank) {
          const mid = c - len / 2;
          lay(cut(edge, dx, dz, -mid)); lay(cut(edge, -dx, -dz, mid));
        } else lay(edge);
        p = cut(p, dx, dz, -c);
      };
      if ((through || w.footbridge) && b.id === from) join(b.ax, b.az, b.dx, b.dz);
      if (b.id === to - 1) join(b.bx, b.bz, -b.dx, -b.dz);
    }
    let first = -1, last = -1;
    for (let k = 0; k < p.length; k += 2) {
      const ex = p[k] - b.ax, ez = p[k + 1] - b.az, u = ex * b.dx + ez * b.dz, off = lay ? mix(lay.first[i], lay.first[i + 1], clamp(u / b.len, 0, 1)) + lay.wide / 2 : 0, id = s.vert(p[k], y(p[k], p[k + 1]) + lift, p[k + 1], 0, up, 0, b.s + (lay?.from ?? 0) + u, (ez * b.dx - ex * b.dz - off) * one, rgb, kind);
      if (first < 0) first = id; else if (last < 0) last = id; else { if (up > 0) s.tri(first, id, last); else s.tri(first, last, id); last = id; }
    }
  };
  /** An upright face between two points, from one height to another at each of them, that looks towards n. from: where its second pattern number begins, at the top of what hangs and at the foot of what stands. */
  const wall = (s: Surf, ax: number, az: number, a0: number, a1: number, bx: number, bz: number, b0: number, b1: number, nx: number, nz: number, u: number, rgb: number, kind = PLAIN, from = 0) => {
    const hang = kind === CAST, iron = kind === IRON;
    face(s, ax, a0, az, bx, b0, bz, bx, b1, bz, ax, a1, az, nx, 0, nz, u, u + Math.hypot(bx - ax, bz - az), hang ? from + a1 - a0 : from, hang ? from + b1 - b0 : from, iron ? 0.95 : hang ? from : from + b1 - b0, iron ? 0.95 : hang ? from : from + a1 - a0, rgb, kind);
  };
  /** A beam: its underside and both flanks, and the top if it can be seen. What hangs below a deck is darker. */
  const beam = (ax: number, az: number, ay: number, bx: number, bz: number, by: number, half: number, deep: number, rgb: number, top = false, kind = PLAIN, s = deck) => {
    const l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l, X = nx * half, Z = nz * half, v = kind === CAST ? 3 : 0;
    for (const e of [-1, 1]) wall(s, ax + X * e, az + Z * e, ay - deep, ay, bx + X * e, bz + Z * e, by - deep, by, nx * e, nz * e, 0, rgb, kind, v);
    face(s, ax + X, ay - deep, az + Z, bx + X, by - deep, bz + Z, bx - X, by - deep, bz - Z, ax - X, ay - deep, az - Z, 0, -1, 0, 0, l, 0, 0, half * 2, half * 2, rgb, kind);
    if (top) face(s, ax + X, ay, az + Z, bx + X, by, bz + Z, bx - X, by, bz - Z, ax - X, ay, az - Z, 0, 1, 0, 0, l, 0, 0, half * 2, half * 2, rgb, kind);
  };
  /** A round or square column, wider at its top by flare. */
  const column = (x: number, z: number, r: number, foot: number, top: number, n: number, a: number, rgb: number, kind: number, ground: number, flare = 1, sea = false) => {
    const neck = flare > 1 ? Math.max(foot + 0.5, top - 1.7) : top;
    for (let i = 0; i < n; i++) {
      const u = a + (i / n) * Math.PI * 2, v = u + (Math.PI * 2) / n, m = (u + v) / 2, [c, s, d, t] = [Math.cos(u), Math.sin(u), Math.cos(v), Math.sin(v)], w = (r * Math.PI * 2) / n;
      wall(deck, x + c * r, z + s * r, foot, neck, x + d * r, z + t * r, foot, neck, Math.cos(m), Math.sin(m), i * w - (sea ? 1e3 : 0), rgb, kind, foot - ground);
      if (flare > 1) { const R = r * flare; face(deck, x + c * r, neck, z + s * r, x + d * r, neck, z + t * r, x + d * R, top, z + t * R, x + c * R, top, z + s * R, Math.cos(m), -0.4, Math.sin(m), i * w, i * w + w, neck - ground, neck - ground, top - ground, top - ground, rgb, kind); }
    }
  };

  /** Two decks on one steel frame are one. */ const steel_ = bits.map((b) => b.float > 0 || framed(((b.ax + b.bx) / 2) / k + tx * EXT, ((b.az + b.bz) / 2) / k + ty * EXT, k));
  const looks = local.map(({ w, x, y, z, from, to }) => {
    // A small bridge that lies low, over a canal for instance, is thin, so that there is room below it.
    let tall = 0;
    for (let i = 0; i < x.length; i++) tall = Math.max(tall, y[i] - below(x[i], z[i]));
    const walk = !w.rank && fitted.has(w), guide = guided(w), steel = !!w.metro && !guide, slab = poured && (w.rank > 5 || w.rank > 0 && to > from && bits[from].float > 0), thick = walk ? .5 : steel ? 1.15 : guide ? 0.5 : tall < 4.4 ? 0.42 : w.rank > 1 ? 1.1 : w.rank ? 0.7 : 0.4;
    // Carry the ploughed surface and its tyre tracks up both banks and across the deck.
    const street = (w.frontage && w.rank && w.rank < 6) || (w.count && region.snow);
    return { guide, steel, thick, /** To the underside of the slab itself, between the girders. */ slab: w.rank > 1 && !guide ? Math.min(0.4, thick) : thick, top: walk ? PAVE : street ? Math.round(w.half * 8) << 8 : guide || slab ? PALE : w.rank === RAIL ? 0x6d675f : w.rank ? TAR : 0xb3aea3, kind: walk ? SLABS : street ? STREET : guide || slab ? CAST : w.rank === RAIL ? GRAVEL : w.rank ? ASPHALT : PLAIN, side: steel ? STEEL : CONCRETE, body: steel ? PLAIN : CAST };
  });
  const piers = new Map<number, Pier[]>(), rims = out.rims;
  /** What already closes a gap beside a bit, and for each side of a way the middle line of the last such piece. */
  const fills = new Map<number, { planes: number[]; poly: number[]; y: number }[]>(), runs = new Map<number, number[]>();
  const clash = (b: Bit, o: Bit) => o.way !== b.way && Math.abs((o.ya + o.yb - b.ya - b.yb) / 2) < STEP;

  bits.forEach((b) => {
    const { w } = local[b.way], look = looks[b.way], others = near_(b.box[0] + WIDE, b.box[1] + WIDE, b.box[2] - WIDE, b.box[3] - WIDE).filter((o) => clash(b, o));
    let parts = [b.poly];
    if (w.rank > 1) for (const o of others) if (local[o.way].w.rank > 1 && local[o.way].w.rank !== RAIL) local[b.way].shared = true;
    for (const o of others) if (o.id < b.id) { parts = parts.flatMap((p) => without(p, o.poly, o.planes)); if (!parts.length) break; }
    const stairs = !w.rank && Math.abs(b.yb - b.ya) / b.len > 0.28, open = look.steel && near, low = below((b.ax + b.bx) / 2, (b.az + b.bz) / 2);
    for (const p of parts) {
      if (w.footbridge) {
        // The underside of a low footbridge shades out grass at the two landings.
        if (site.walk) site.ground.drape(site.walk, p, 0x786554, PLAIN, 0.028, undefined, true);
        sheet(deck, p, b, .08, 1, 0x876e57, PLANKS);
      } else if (!stairs && !open) sheet(deck, p, b, 0.08, 1, look.top, look.kind);
      if (!open && !(b.float && b.float < 5)) sheet(deck, p, b, -look.slab, -1, SHADE, CAST);
      if (b.float >= 5) sheet(deck, p, b, 1, 1, SHADE, STAND, () => low);
    }
    const clear = Math.min(b.ya - below(b.ax, b.az), b.yb - below(b.bx, b.bz));
    if (stairs) steps(b);
    if (w.rank === RAIL && near) rails(b, open);
    if (open) for (const o of [-0.75, 0.75]) beam(b.ax - b.dz * o, b.az + b.dx * o, b.ya - 0.12, b.bx - b.dz * o, b.bz + b.dx * o, b.yb - 0.12, 0.16, 0.62, STEEL);
    else if (look.guide) box(b, clear);
    // Girders below the slab, where somebody can ride beneath it.
    else if (near && w.rank > 1 && clear > 3.4 && parts.length && !b.float && look.thick > 0.5) { const n = Math.max(2, Math.round((b.half * 2) / 3.1)); for (let i = 0; i < n; i++) { const o = mix(-b.half + 0.55, b.half - 0.55, i / (n - 1)); beam(b.ax - b.dz * o, b.az + b.dx * o, b.ya - 0.4, b.bx - b.dz * o, b.bz + b.dx * o, b.yb - 0.4, 0.26, look.thick - 0.42, SHADE, false, CAST); } }
    for (const side of [-1, 1]) flank(b, side, others, look);
    // Close the end of a raised bank against the span. Leave through lanes open.
    if (w.bank && w.frontage && w.crossing) for (const s of [-1, 1]) {
      if (s < 0 ? b.id !== local[b.way].from : b.id !== local[b.way].to - 1) continue;
      const x = s < 0 ? b.ax : b.bx, z = s < 0 ? b.az : b.bz, y = s < 0 ? b.ya : b.yb;
      if (y - below(x, z) < 1 || !others.some(o => {
        const v = local[o.way].w;
        return v.frontage && !v.bank && v.rank === w.rank && Math.abs(b.dx * o.dx + b.dz * o.dz) > 0.95 && holds(o.planes, x, z, 0.1);
      })) continue;
      const dx = -b.dz * b.half, dz = b.dx * b.half;
      if ([-1, -0.5, 0, 0.5, 1].some(t => occupied(x + dx * t, z + dz * t, 0.5, 6))) continue;
      const low = Math.min(below(x, z), below(x - dx, z - dz), below(x + dx, z + dz)) - 1;
      wall(deck, x - dx, z - dz, low, y - 0.2, x + dx, z + dz, low, y - 0.2, s * b.dx, s * b.dz, 0, CONCRETE, STAND, -1);
    }
  });
  if (near) { paint(); light(); }
  // Two carriageways on one deck have a barrier between them.
  for (const { w, y } of local) if (w.lay?.bars.length) {
    const l = lineOf({ ...w, p: w.p.map((v, i) => v - (i % 2 ? ty : tx) * EXT) }, k);
    between(l, (_x, _z, s) => { let i = 1; while (i < l.s.length - 1 && l.s[i] < s) i++; return mix(y[i - 1], y[i], clamp((s - l.s[i - 1]) / (l.s[i] - l.s[i - 1] || 1), 0, 1)) + 0.08; }, deck, near, null);
  }
  for (const i of local.keys()) { carry(i); if (near) overhead(i); }
  if (near) for (const { w, x, z, y } of local) if (w.skywalk || w.shed) {
    const last = x.length - 1;
    for (const i of [0, last]) {
      const j = i ? i - 1 : 1, a = x[i], b = z[i], h = y[i], u = x[j] - a, v = z[j] - b, len = Math.hypot(u, v);
      const dx = u / len, dz = v / len, p = (d: number, s: number) => [a + dx * d - dz * s, b + dz * d + dx * s] as const;
      // Check the actual wall on both sides of the door. The mask includes
      // buildings replaced by landmarks, whose walls can stand well back.
      const rise = h - below(a, b);
      if (rise < 2 || !site.houses?.some(o => !o.min && !o.ghost && o.h >= rise + (w.shed ? 4.5 : 3) &&
        [-1, 1].every(s => inRing(o.rings[0], ...p(-1, s)) && !inRing(o.rings[0], ...p(.9, s))))) continue;
      const across = (d: number, l: number, r: number, low: number, high: number, rgb: number, kind = PLAIN) => {
        const [ax, az] = p(d, l), [bx, bz] = p(d, r);
        wall(deck, ax, az, h + low, h + high, bx, bz, h + low, h + high, dx, dz, 0, rgb, kind);
      };
      if (w.shed) {
        // A high, shadowed opening at the end of a train shed.
        const [ax, az] = p(.5, -2.35), [bx, bz] = p(.5, 2.35);
        beam(ax, az, h + 4.5, bx, bz, h + 4.5, 1.2, .45, CONCRETE, true);
        across(.65, -2.15, 2.15, .08, 4.05, 0x10151c);
        across(.7, -1.2, 1.2, 3.8, 3.88, 0xffdfac, STRIP_LIGHT);
        for (const s of [-1, 1]) across(.8, s * 2, s * 2.35, 0, 4.05, STEEL);
        continue;
      }
      const [ax, az] = p(.5, -1.46), [bx, bz] = p(.5, 1.46);
      beam(ax, az, h + 3, bx, bz, h + 3, 1.5, .28, 0x374442, true);
      across(1, -1.23, 1.23, 0, 2.75, DARK);
      across(1.03, -.68, .68, 2.56, 2.63, 0xffdfac, STRIP_LIGHT);
      for (const s of [-1, 1]) {
        const side = (at: number, end: number, low: number, high: number, rgb: number) => {
          const [x, z] = p(-1, s * at), [u, v] = p(end, s * at);
          wall(deck, x, z, h + low, h + high, u, v, h + low, h + high, -dz * s, dx * s, 0, rgb);
        };
        side(1.46, 2, 2.72, 3, 0x374442);
        side(1.24, 1.18, 0, 2.75, 0x50595a);
        across(1.18, s * 1.04, s * 1.25, 0, 2.75, 0x83918a);
        across(1.03, s * .06, s * .99, .42, 2.46, 0x435c64);
        across(1.05, s * .13, s * .19, .95, 1.55, 0xe7c896);
      }
    }
  }
  // Reserve the landings for the trail after placing piers. Earlier
  // marking would hide the river from the pier and collision tests.
  for (const { w, from, to } of local) if (w.footbridge) for (let i = from; i < to; i++) {
    const b = bits[i];
    for (let j = 0; j <= b.len; j++) mask.disc(b.ax + b.dx * j, b.az + b.dz * j, b.half + 1.6, ROAD);
  }
  out.posts.push(...buildFrames({ tx, ty, k, size, near, deck, below, decks }));
  // The street below a raised approach still carries its traffic and furniture.
  // Place both on the new surface, leaving the freeway and its ramps alone.
  const ground = ways.find((w) => w.approaches)?.crossing?.g;
  if (ground?.junctions || ways.some(w => w.bank && w.passage)) site.ground.offBank = (poly, rgb) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < poly.length; i += 2) {
      x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]);
      z0 = Math.min(z0, poly[i + 1]); z1 = Math.max(z1, poly[i + 1]);
    }
    let parts = [poly];
    for (const b of near_(x0, z0, x1, z1)) {
      const w = local[b.way].w;
      // Cut shoulders at trail passages and at the same raised approaches as the gutters.
      if (!w.passage && !(ground?.junctions && w.bank && w.frontage && w.crossing)) continue;
      if (!w.passage && rgb !== undefined) for (const p of parts) sheet(mark, turned(within(p, b.poly)), b, 0.095, 1, rgb, PAINT);
      parts = parts.flatMap(p => without(p, b.poly, b.planes));
      if (!parts.length) break;
    }
    return parts;
  };
  if (ground) ground.fill = (x, z, y) => {
    const c = cells.get(Math.floor(x / C) * 4096 + Math.floor(z / C));
    let up = 0;
    if (c) for (const i of c) {
      const b = bits[i], w = local[b.way].w;
      if (w.bank && w.crossing && w.rank && holds(b.planes, x, z, 1.5)) {
        // Keep the vertical faces of the old kerbs below the new pavement.
        if ((x - b.ax) * b.dx + (z - b.az) * b.dz < -0.02 || (x - b.bx) * b.dx + (z - b.bz) * b.dz > 0.02) continue;
        const edge = Math.abs((x - b.ax) * b.dz - (z - b.az) * b.dx) > b.half - 0.8;
        up = Math.max(up, yOf(b, x, z) - y - (edge ? 0.3 : 0));
      }
    }
    return up && occupied(x, z, 0, 6) ? 0 : up;
  };
  return out;

  /** How far the decks that lie side by side reach to the left and to the right of a point, and whether this bit is the first of them. */
  function cluster(b: Bit, x: number, z: number, y: number): [number, number, boolean] {
    let lo = -b.half, hi = b.half, first = true;
    const beside: [number, number, number, number][] = [];
    for (const o of near_(x - 24, z - 24, x + 24, z + 24)) {
      if (o === b || Math.abs(o.dx * b.dx + o.dz * b.dz) < 0.92 || Math.abs(yOf(o, x, z) - y) > STEP) continue;
      const t = (x - o.ax) * o.dx + (z - o.az) * o.dz, c = (o.az - z) * b.dx - (o.ax - x) * b.dz;
      if (t > -0.5 && t < o.len + 0.5) beside.push([c - o.half, c + o.half, joins(b, o), o.id]);
    }
    for (let go = 0; go < 6; go++) for (const [a, c, far, id] of beside) if (a < hi + far && c > lo - far) { lo = Math.min(lo, a); hi = Math.max(hi, c); if (id < b.id) first = false; }
    return [lo, hi, first];
  }
  /** The hollow girder below the tracks of a modern elevated railway: one for all tracks that lie side by side. */
  function box(b: Bit, clear: number) {
    if (b.float || clear < 3) return;
    const x = (b.ax + b.bx) / 2, z = (b.az + b.bz) / 2, [lo, hi, first] = cluster(b, x, z, (b.ya + b.yb) / 2);
    // On a road bridge the road carries the train.
    if (!first || near_(x, z, x, z).some((o) => local[o.way].w.rank !== RAIL && local[o.way].w.rank > 1 && clash(b, o) && Math.abs(o.dx * b.dx + o.dz * b.dz) > 0.9 && joins(b, o) === WIDE && Math.abs((x - o.ax) * o.dz - (z - o.az) * o.dx) < o.half + b.half + WIDE)) return;
    const mid = (lo + hi) / 2, up = (hi - lo) * 0.33, dn = (hi - lo) * 0.21, deep = 2.1, at = (o: number, e: number): [number, number] => (e ? [b.bx - b.dz * o, b.bz + b.dx * o] : [b.ax - b.dz * o, b.az + b.dx * o]);
    for (const e of [-1, 1]) { const [ax, az] = at(mid + up * e, 0), [cx, cz] = at(mid + up * e, 1), [ex, ez] = at(mid + dn * e, 1), [gx, gz] = at(mid + dn * e, 0); face(deck, ax, b.ya - 0.5, az, cx, b.yb - 0.5, cz, ex, b.yb - deep, ez, gx, b.ya - deep, gz, -b.dz * e, -0.35, b.dx * e, b.s, b.s + b.len, 0.6, 0.6, 2.2, 2.2, CONCRETE, CAST); }
    const [ax, az] = at(mid - dn, 0), [cx, cz] = at(mid - dn, 1), [ex, ez] = at(mid + dn, 1), [gx, gz] = at(mid + dn, 0);
    face(deck, ax, b.ya - deep, az, cx, b.yb - deep, cz, ex, b.yb - deep, ez, gx, b.ya - deep, gz, 0, -1, 0, b.s, b.s + b.len, 0, 0, dn * 2, dn * 2, SHADE, CAST);
  }

  /** How far a bit reaches out over an edge of another one. What ends before that lies beside the other edge. */
  function beyond(e: Edge, o: Bit) { const x = (e.ax + e.bx) / 2, z = (e.az + e.bz) / 2, on = (x - o.ax) * o.dx + (z - o.az) * o.dz; return (o.ax + o.dx * on - x) * e.nx + (o.az + o.dz * on - z) * e.nz + o.half; }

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
      if (Math.abs(o.dx * b.dx + o.dz * b.dz) > 0.8 && beyond(e, o) > 0.05) {
        // A skew approach can point across the outside walk without reaching
        // it. Only the actual slab can take over the rail above a passage.
        if (!w.rank && local[o.way].w.passage && !o.poly.some((x, i) => !(i % 2) && (x - e.ax) * e.nx + (o.poly[i + 1] - e.az) * e.nz > .05)) continue;
        // On the approach the parapet starts where the sidewalk stops.
        // Leave room to join it sideways, not beyond its end.
        const gap = joins(b, o), planes = w.passage && !local[o.way].w.rank
          ? o.planes.map((v, i, p) => i % 3 === 2 && Math.abs(p[i - 2] * o.dx + p[i - 1] * o.dz) > .8 ? v - gap : v) : o.planes;
        const q = inside(e, planes, -gap);
        if (q) free = minus(free, q);
      }
    }
    const at = (t: number): [number, number, number] => [mix(e.ax, e.bx, t), mix(e.az, e.bz, t), mix(b.ya, b.yb, t)];
    // At a skew crossing the side street cuts the two sides of a strip at
    // different stations. Cut the entire strip once, from the road side.
    // A short walk across the bank still has to meet a turning lane that flares away from it.
    const walk = w.crossing && w.transverse && !w.rank;
    const join: [number, number][] = !w.crossing || walk ? free.reduce(minus, bare) : w.rank && !w.transverse ? [[0, 1]] : [];
    for (const [t0, t1] of join) {
      if ((t1 - t0) * len < 0.1) continue;
      const [ax, az, ay] = at(t0), [bx, bz, by] = at(t1), mx = (ax + bx) / 2, mz = (az + bz) / 2;
      // As wide as the gap is here.
      let far = WIDE + 0.3, dull = look.guide;
      for (const o of others) { if (Math.abs(o.dx * b.dx + o.dz * b.dz) < 0.8) continue; const d = ((o.ax - mx) * -o.dz + (o.az - mz) * o.dx), on = (mx - o.ax) * o.dx + (mz - o.az) * o.dz, g = Math.abs(d) - mix(o.ha, o.hb, clamp(on / o.len, 0, 1)); if (on > -3 && on < o.len + 3 && g > -0.3 && g < Math.min(far, joins(b, o) + 0.3) && ((o.ax + o.dx * on - mx) * e.nx + (o.az + o.dz * on - mz) * e.nz) > 0) { far = Math.max(0, g); dull ||= looks[o.way].guide; } }
      // Cover the full gap at the splayed end of the walk. The adjoining decks cut off the excess below.
      far = walk ? WIDE : (far > WIDE ? JOIN : far) + (w.crossing ? .45 : .06);
      const band = turned([ax, az, bx, bz, bx + e.nx * far, bz + e.nz * far, ax + e.nx * far, az + e.nz * far]);
      let rest = [band];
      for (const o of others) if (rest.length) rest = rest.flatMap((q) => without(q, o.poly, o.planes));
      for (const f of fills.get(b.id) ?? []) if (rest.length && Math.abs(f.y - (ay + by) / 2) < STEP) rest = rest.flatMap((q) => without(q, f.poly, f.planes));
      if (!rest.length) continue;
      // From the height of this deck to that of the other.
      const y = (x: number, z: number) => { const own = yOf(b, x, z), off = (x - e.ax) * e.nx + (z - e.az) * e.nz; if (off < 0.06) return own; const o = others.find((q) => holds(q.planes, x, z, 0.08)); return o ? yOf(o, x, z) : own; };
      // The walk and the infill beside a turn on the same landing are one slab.
      const foot = walk ? b : w.frontage && others.find(o => !local[o.way].w.rank && local[o.way].w.frontage && beyond(e, o) > 0);
      const slab = foot && looks[foot.way], up = w.crossing || slab ? .08 : .1;
      // Keep the landing square to the walk out to the corner of the
      // turning lane. Beyond that corner the wedge belongs to the street.
      const turn = walk && others.find(o => !local[o.way].w.bank && local[o.way].w.oneway && looks[o.way].kind === STREET && beyond(e, o) > 0 && Math.abs(o.dx * b.dx + o.dz * b.dz) > .8);
      for (const q of rest) {
        let top = q;
        if (turn) {
          const off = (i: number) => turn.poly[i] * e.nx + turn.poly[i + 1] * e.nz;
          const d = Math.max(Math.min(off(0), off(6)), Math.min(off(2), off(4))), road = cut(q, e.nx, e.nz, -d);
          if (road.length >= 6) {
            sheet(deck, road, turn, up, 1, looks[turn.way].top, STREET, y);
            top = cut(q, -e.nx, -e.nz, d);
          }
        }
        if (top.length >= 6) sheet(deck, top, b, up, 1, slab ? slab.top : dull || poured ? PALE : w.rank ? LIGHT : 0xb3aea3, slab ? slab.kind : dull || poured ? CAST : PLAIN, y);
        if (!(b.float && b.float < 5)) sheet(deck, q, b, -look.slab, -1, SHADE, CAST, y);
        // Close the exposed edges of the walk where it reaches past a bank.
        if (site.ground.fine && (w.rank || walk) && w.rank < 6) for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) {
          const x = q[j], z = q[j + 1], X = q[i], Z = q[i + 1], a = y(x, z), c = y(X, Z);
          if (Math.hypot(X - x, Z - z) < 0.01 || ((x + X) / 2 - ax) * e.nx + ((z + Z) / 2 - az) * e.nz < 0.02) continue;
          wall(deck, x, z, a - look.slab, a + up, X, Z, c - look.slab, c + up, Z - z, x - X, b.s, CONCRETE, CAST);
        }
      }
      // Between the lanes and the rails stands a wall with a fence on it.
      if (near && w.rank > 5 && w.rank !== RAIL && dull && far > 0.5) divider(t0, t1, 0.2);
      // Whoever lies beside it finds the gap closed already.
      // A continuous strip needs no extra reach onto the walk at its landing.
      const fill = { planes: sides(band), poly: band, y: (ay + by) / 2 }, o = far / 2, half = w.crossing ? o : Math.max(1.3, o + 0.6);
      for (const q of [b, ...others]) { const l = fills.get(q.id); if (l) l.push(fill); else fills.set(q.id, [fill]); }
      const p0 = [ax + e.nx * o, ay, az + e.nz * o], p1 = [bx + e.nx * o, by, bz + e.nz * o], key = b.way * 2 + (side + 1) / 2, run = runs.get(key), end = run?.length ?? 0;
      if (run && Math.hypot(run[end - 3] - p0[0], run[end - 1] - p0[2]) < 1.5) run.push(...p1);
      else { const pts = [...p0, ...p1]; runs.set(key, pts); out.joints.push({ pts, half }); }
    }
    // It stands on the edge itself where the rails lie right beside it.
    if (near && w.rank > 5 && w.rank !== RAIL) for (const o of others) {
      const [mx, mz] = at(0.5), d = Math.abs((mx - o.ax) * o.dz - (mz - o.az) * o.dx);
      if (!looks[o.way].guide || Math.abs(o.dx * b.dx + o.dz * b.dz) < 0.9 || d < 2 || d - o.half > 0.44) continue;
      const t = inside(e, o.planes, -0.5);
      if (t && (t[1] - t[0]) * len > 0.3 && !others.some((q) => local[q.way].w.rank !== RAIL && local[q.way].w.rank > 1 && holds(q.planes, mx, mz, -0.3))) divider(t[0], t[1], -0.2);
    }
    function divider(t0: number, t1: number, o: number) {
      const [ax, az, ay] = at(t0), [bx, bz, by] = at(t1), X = e.nx * o, Z = e.nz * o;
      beam(ax + X, az + Z, ay + 0.95, bx + X, bz + Z, by + 0.95, 0.13, 0.9, CONCRETE, true, CAST);
      wall(roof, ax + X, az + Z, ay + 0.9, ay + 2.85, bx + X, bz + Z, by + 0.9, by + 2.85, e.nx, e.nz, b.s, 0x8b9088, MESH, 0);
      if (b.float) out.solid.push(ax + X, az + Z, bx + X, bz + Z);
    }
    // A sidewalk may overlap a sloping deck in plan but sit above
    // its underside. Continue the slab face behind it over a passage.
    if (w.passage && w.rank) for (const [t0, t1] of free.reduce(minus, [[0, 1]] as [number, number][])) {
      const [ax, az, ay] = at(t0), [bx, bz, by] = at(t1);
      wall(deck, ax, az, ay - look.slab, ay + .08, bx, bz, by - look.slab, by + .08, e.nx, e.nz, b.s, CONCRETE, CAST);
    }
    // A footway beside a roadway is a step higher.
    if (!w.rank) for (const [t0, t1] of free.reduce(minus, [[0, 1]] as [number, number][])) { const [ax, az, ay] = at(t0), [bx, bz, by] = at(t1); wall(deck, ax, az, ay - 0.1, ay + 0.08, bx, bz, by - 0.1, by + 0.08, e.nx, e.nz, b.s, LIGHT); }
    for (const [t0, t1] of free) if ((t1 - t0) * len > 0.12) edge(b, side, look, e, at(t0), at(t1), b.s + t0 * len);
  }

  /** An open edge from one point to another: the face of the slab, what keeps one from falling off, and the wall below it where the bridge begins. */
  function edge(b: Bit, side: number, look: (typeof looks)[number], e: Edge, [ax, az, ay]: [number, number, number], [bx, bz, by]: [number, number, number], u: number) {
    const { w } = local[b.way], { nx, nz } = e, ga = below(ax + nx * 0.4, az + nz * 0.4), gb = below(bx + nx * 0.4, bz + nz * 0.4), wa = wet(ax, az), wb = wet(bx, bz), low = Math.min(ay - ga, by - gb), high = Math.max(ay - ga, by - gb);
    // A river trail can pass directly under an abutment on the steep banks. The deck and its railing stay, but the space underneath is open.
    let passage = false;
    if (paths) for (let j = 0, n = Math.ceil(Math.hypot(bx - ax, bz - az)); j <= n && !passage; j++) { const x = mix(ax, bx, j / n), z = mix(az, bz, j / n); passage = (mask.at(x, z) & ROAD) !== 0 || onLane(x, z, 0.2); }
    // Near its ends a bridge stands on solid walls, not on air. A street can pass under the low end too: there the side stays open.
    const over = !(w.bank && w.crossing) && high > 1.6 && (w.bank || low < look.thick + 2.1) && [0, 0.5, 1].some((t) => occupied(mix(ax, bx, t), mix(az, bz, t), 0.5)), thick = over && w.rank > 1 ? Math.min(0.4, look.thick) : look.thick;
    const bank = w.bank && w.frontage && !!w.crossing;
    // A retaining wall continues down through the fill, to the original hillside.
    const g = site.ground, footing = (x: number, z: number, h: number) => bank && g.fine ? Math.min(h, gridHeight(g.h, g.n, x / g.cell, z / g.cell)) : h;
    const foot = (y: number, g: number, water: boolean) => (!passage && !over && (w.bank || (y - thick - g < 2.1 && !water)) ? Math.min(y - thick, g - 0.5) : y - thick), fa = foot(ay, footing(ax, az, ga), wa), fb = foot(by, footing(bx, bz, gb), wb), solid = fa < ay - thick - 0.01 || fb < by - thick - 0.01;
    // Where a street on the ground passes, the way stays open.
    if (solid && high > 0.55 && low < 3 && ![0.1, 0.3, 0.5, 0.7, 0.9].some((t) => onLane(mix(ax, bx, t), mix(az, bz, t), -0.8))) out.solid.push(ax, az, bx, bz);
    // It rises from the street little by little, so that no wall begins in the middle of nowhere.
    // Close the exposed side of the retaining wall, keeping the turn into the street open.
    const open = w.crossing && w.bank && (!w.transverse || b.s < 9 || low < 0.6);
    const full = open ? 0.08 : look.steel ? 0.1 : look.guide ? 0.55 : w.rank > 5 ? 0.92 : w.rank ? (poured ? 0.78 : 0.3) : 0.2, rise = (tall: number, water: boolean) => (water || w.footbridge ? full : 0.08 + (full - 0.08) * smooth(0.25, 0.9, tall)), ka = rise(ay - ga, wa), kb = rise(by - gb, wb), shut = Math.max(ka, kb) > 0.1;
    // Two approaches can follow the very same edge, in different length pieces.
    if (bank && !shut && rims.some(r => {
      if (!r.bank || r.nx * nx + r.nz * nz < 0.999) return false;
      const dx = r.bx - r.ax, dz = r.bz - r.az, len = dx * dx + dz * dz;
      const covers = (x: number, z: number, y: number) => {
        const t = clamp(((x - r.ax) * dx + (z - r.az) * dz) / len, 0, 1);
        return Math.hypot(x - mix(r.ax, r.bx, t), z - mix(r.az, r.bz, t), y - mix(r.ay, r.by, t)) < 0.01;
      };
      return covers(ax, az, ay) && covers(bx, bz, by);
    })) return;
    if (look.body === CAST && solid) {
      const h = 0.5, from = Math.min(fa - ga, fb - gb);
      wall(deck, ax, az, ay - h, ay + ka, bx, bz, by - h, by + kb, nx, nz, u, look.side, CAST);
      // Only a few street-level walls near the centre of a large city have been painted over.
      // Keep a whole patch on one face. The shader centres it five metres into a ten-metre run.
      const len = Math.hypot(bx - ax, bz - az);
      const paint = site.bigCity && !region.alpine && w.rank > 1 && w.rank < RAIL && !wa && !wb && Math.abs(ga - gb) < .5 &&
        Math.min(ay - fa, by - fb) + from - h > 1.85 && len <= 10 && Math.abs((u + len / 2) % 10 - 5) + 1.1 < len / 2 &&
        hash(Math.round((ax + bx) / (2 * k)), Math.round((az + bz) / (2 * k))) < .12;
      wall(deck, ax, az, fa, ay - h, bx, bz, fb, by - h, nx, nz, u, look.side, paint ? PATCHED : STAND, from);
    } else wall(deck, ax, az, fa, ay + ka, bx, bz, fb, by + kb, nx, nz, u, look.side, look.body);
    // At an open underpass the end of a retaining wall is visible from both sides.
    if (bank && solid && w.transverse && Math.max(ay - fa, by - fb) > 2) {
      const x = nx * .48, z = nz * .48;
      wall(deck, ax - x, az - z, fa, ay - .1, bx - x, bz - z, fb, by - .1, -nx, -nz, u, CONCRETE, STAND);
      if (b.id === local[b.way].from) wall(deck, ax, az, fa, ay, ax - x, az - z, fa, ay, -b.dx, -b.dz, 0, CONCRETE, STAND);
      if (b.id === local[b.way].to - 1) wall(deck, bx, bz, fb, by, bx - x, bz - z, fb, by, b.dx, b.dz, 0, CONCRETE, STAND);
    }
    if (b.float) hull(b, ax, az, bx, bz, nx, nz, u, Math.min(ay, by) - look.thick);
    rims.push({ ax, az, ay, bx, bz, by, nx, nz, bank, s: u, rank: w.rank, way: b.way, side, tall: low });
    if (w.footbridge) {
      if (b.id === local[b.way].from) wall(deck, ax, az, ga - .4, ay + ka, ax - nx * .24, az - nz * .24, ga - .4, ay + ka, -b.dx, -b.dz, 0, CONCRETE);
      if (b.id === local[b.way].to - 1) wall(deck, bx, bz, gb - .4, by + kb, bx - nx * .24, bz - nz * .24, gb - .4, by + kb, b.dx, b.dz, 0, CONCRETE);
    }
    if (!shut) return;
    /** A strip along the edge, from so far inside and so high to so far inside and so high. */
    const ribbon = (o0: number, a0: number, b0: number, o1: number, a1: number, b1: number, up: number, rgb: number, kind: number, v0: number, v1: number) => face(deck, ax - nx * o0, ay + a0, az - nz * o0, bx - nx * o0, by + b0, bz - nz * o0, bx - nx * o1, by + b1, bz - nz * o1, ax - nx * o1, ay + a1, az - nz * o1, -nx * (1 - up), up, -nz * (1 - up), u, u + Math.hypot(bx - ax, bz - az), v0, v0, v1, v1, rgb, kind);
    if (w.rank > 5 && w.rank !== RAIL) {
      // The kind with a wide foot, along which a wheel climbs instead of hitting a wall.
      ribbon(0, ka, kb, 0.18, ka, kb, 1, look.side, CAST, 0, 0.1);
      if (!near) { ribbon(0.18, ka, kb, 0.4, 0.06, 0.06, 0.1, look.side, CAST, 0, 0.9); return; }
      ribbon(0.18, ka, kb, 0.25, ka * 0.36, kb * 0.36, 0.08, look.side, CAST, 0, 0.6); ribbon(0.25, ka * 0.36, kb * 0.36, 0.44, 0.07, 0.07, 0.5, look.side, CAST, 0.6, 0.95);
      return;
    }
    const wide = 0.24;
    ribbon(0, ka, kb, wide, ka, kb, 1, look.steel ? STEEL : look.side, look.body, 0, 0.1);
    ribbon(wide, ka, kb, wide, 0, 0, 0, look.side, look.body, 0, full);
    if (!near || w.rank === RAIL && !look.steel || Math.min(ka, kb) < full * 0.5) return;
    const X = -nx * 0.1, Z = -nz * 0.1;
    if (w.footbridge) {
      const iron = 0x483832, n = Math.ceil(b.len / 2.6);
      for (const h of [.38, .6, .82, 1.04, 1.3]) beam(ax + X, az + Z, ay + h, bx + X, bz + Z, by + h, h > 1.2 ? .07 : .025, h > 1.2 ? .09 : .04, iron, true);
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = mix(ax, bx, t) + X, z = mix(az, bz, t) + Z, y = mix(ay, by, t);
        column(x, z, .083, y + .14, y + 1.29, 4, Math.atan2(b.dz, b.dx) + Math.PI / 4, iron, PLAIN, y);
        if (i) beam(x, z, y + 1.24, x - (bx - ax) / n, z - (bz - az) / n, y - (by - ay) / n + .29, .055, .12, iron, true);
      }
    } else if (w.rank !== RAIL && poured && w.rank < 6 && low > 4 && highway(ax + nx * 2, az + nz * 2)) wall(roof, ax + X, az + Z, ay + ka, ay + ka + 1.97, bx + X, bz + Z, by + kb, by + kb + 1.97, nx, nz, u, 0x8b9088, MESH);
    else if (w.rank && w.rank !== RAIL && poured) { beam(ax + X, az + Z, ay + ka + 0.3, bx + X, bz + Z, by + kb + 0.3, 0.05, 0.09, 0x8b9088, true); for (let s = Math.ceil(u / 2.4) * 2.4 - u, l = Math.hypot(bx - ax, bz - az); s < l; s += 2.4) { const t = s / l, x = mix(ax, bx, t) + X, z = mix(az, bz, t) + Z, y = mix(ay + ka, by + kb, t); beam(x - b.dx * 0.05, z - b.dz * 0.05, y + 0.22, x + b.dx * 0.05, z + b.dz * 0.05, y + 0.22, 0.04, 0.22, 0x8b9088); } }
    else if (w.rank !== RAIL) { const h = w.rank ? 0.86 : 0.98; wall(roof, ax + X, az + Z, ay + ka, ay + ka + h, bx + X, bz + Z, by + kb, by + kb + h, nx, nz, u, DARK, IRON); beam(ax + X, az + Z, ay + ka + h + 0.05, bx + X, bz + Z, by + kb + h + 0.05, 0.035, 0.06, DARK, true); }
    // The narrow gangway beside the tracks of an old elevated railway.
    if (look.steel) { const o = 0.75, q = turned([ax, az, bx, bz, bx + nx * o, bz + nz * o, ax + nx * o, az + nz * o]); sheet(deck, q, b, 0.02, 1, 0x5d5143, PLAIN); sheet(deck, q, b, -0.06, -1, 0x4b4037, PLAIN); for (const h of [0.55, 1.05]) beam(ax + nx * o, az + nz * o, ay + h, bx + nx * o, bz + nz * o, by + h, 0.025, 0.05, STEEL, true); }
  }
  /** Whether a highway runs below a point: nobody should throw anything onto it. */
  function highway(x: number, z: number) { if (!roads) { roads = new Set(); for (const l of lines) if (l.rank > 5 && l.rank !== RAIL) for (let s = 0; s < l.len; s += 5) for (const o of [-6, 0, 6]) { const q = spot(l, s, o); roads.add(Math.floor(q.x / 8) * 4096 + Math.floor(q.z / 8)); } } return roads.has(Math.floor(x / 8) * 4096 + Math.floor(z / 8)); }
  function wet(x: number, z: number) { return (mask.at(clamp(x, 0, size - 0.01), clamp(z, 0, size - 0.01)) & (WATER | ROAD)) === WATER; }

  /** The side of the hollow concrete floats: a low one carries the deck itself, on a wide one stand the columns. */
  function hull(b: Bit, ax: number, az: number, bx: number, bz: number, nx: number, nz: number, u: number, top: number) {
    const water = below((ax + bx) / 2, (az + bz) / 2), low = b.float < 5, o = low ? 0.9 : 3.2, y = water + 1; u -= 1e4;
    if (low) wall(deck, ax, az, y, top + 0.02, bx, bz, y, top + 0.02, nx, nz, u, SHADE, STAND, 1);
    face(deck, ax, y, az, bx, y, bz, bx + nx * o, y, bz + nz * o, ax + nx * o, y, az + nz * o, 0, 1, 0, u, u + b.len, 0, 0, o, o, CONCRETE, STAND);
    wall(deck, ax + nx * o, az + nz * o, water - 1.2, y, bx + nx * o, bz + nz * o, water - 1.2, y, nx, nz, u, CONCRETE, STAND, -1.2);
  }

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
  /** Two rails, and on an old elevated railway the wooden ties that one looks up through. */
  function rails(b: Bit, open: boolean) {
    const { tram, frontage } = local[b.way].w, inset = tram && frontage, top = inset ? .108 : tram ? .095 : .2, r = inset ? .085 : .05;
    for (const o of [-0.72, 0.72]) {
      const x = -b.dz * o, z = b.dx * o, X = -b.dz * r, Z = b.dx * r;
      face(inset ? mark : deck, b.ax + x + X, b.ya + top, b.az + z + Z, b.bx + x + X, b.yb + top, b.bz + z + Z, b.bx + x - X, b.yb + top, b.bz + z - Z, b.ax + x - X, b.ya + top, b.az + z - Z, 0, 1, 0, b.s, b.s + b.len, o + r, o + r, o - r, o - r, inset ? 0x55565a : 0x8c8c8e, inset ? TRACK : PLAIN);
      if (!tram) for (const e of [-1, 1]) wall(deck, b.ax + x + X * e, b.az + z + Z * e, b.ya + 0.06, b.ya + 0.2, b.bx + x + X * e, b.bz + z + Z * e, b.yb + 0.06, b.yb + 0.2, -b.dz * e, b.dx * e, b.s, 0x5f554c);
    }
    if (!open) return;
    for (let s = Math.ceil(b.s / 0.72) * 0.72 - b.s; s < b.len; s += 0.72) {
      const x = b.ax + b.dx * s, z = b.az + b.dz * s, w = 0.14, h = b.half - 0.1, q = turned([x - b.dz * h - b.dx * w, z + b.dx * h - b.dz * w, x - b.dz * h + b.dx * w, z + b.dx * h + b.dz * w, x + b.dz * h + b.dx * w, z - b.dx * h + b.dz * w, x + b.dz * h - b.dx * w, z - b.dx * h - b.dz * w]);
      sheet(deck, q, b, 0.06, 1, 0x5d5143, PLAIN); sheet(deck, q, b, -0.12, -1, 0x4b4037, PLAIN);
    }
  }

  /** The same lines as on the ground, on every deck that no other one covers. */
  function paint() {
    local.forEach(({ w, half, from, to, shared, through, zebra }, way) => {
      // The street plan supplies the lane lines, stop bars and crossings on these banks.
      if (w.rank < 3 || w.rank === RAIL || to === from || (w.bank && w.frontage && w.crossing)) return;
      const l = lineOf({ ...w, half: fitted.has(w) ? half : half - 0.5, p: w.p.map((v, i) => v - (i % 2 ? ty : tx) * EXT) }, k);
      if (w.lay) {
        const under = (x: number, z: number) => { let best = bits[from], least = Infinity; for (let i = from; i < to; i++) { const b = bits[i], t = clamp((x - b.ax) * b.dx + (z - b.az) * b.dz, 0, b.len), d = Math.hypot(b.ax + b.dx * t - x, b.az + b.dz * t - z); if (d < least) { least = d; best = b; } } return best; };
        markLanes(l, (poly, rgb) => { let x = 0, z = 0; for (let i = 0; i < poly.length; i += 2) { x += poly[i]; z += poly[i + 1]; } sheet(mark, turned(poly), under((x * 2) / poly.length, (z * 2) / poly.length), 0.095, 1, rgb, PAINT); }, region);
        return;
      }
      if (l.len < 6) return;
      const bitAt = (s: number) => { let lo = from, hi = to - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bits[m].s <= s) lo = m; else hi = m - 1; } return bits[lo]; };
      const put: Put = (poly, rgb, _, f) => { const mid = poly.reduce((a, v, i) => a + (v - (i % 2 ? f.z : f.x)) * (i % 2 ? f.dz : f.dx), 0) / (poly.length / 2); sheet(mark, turned(poly), bitAt(mid), 0.095, 1, rgb, PAINT); };
      const taken = (q: Line, s: number, off: number) => {
        const { x, z } = spot(q, s, off), y = yOf(bitAt(s), x, z), c = cells.get(Math.floor(x / C) * 4096 + Math.floor(z / C));
        if (c) for (const i of c) { const o = bits[i], r = local[o.way].w.rank; if (o.way !== way && r > 1 && r !== RAIL && holds(o.planes, x, z, -0.35) && Math.abs(yOf(o, x, z) - y) < STEP) return true; }
        return false;
      };
      if (zebra) {
        for (let o = -l.half + 0.55; o < l.half - 0.3; o += 1.1) strip(l, zebra + 0.9, zebra + 3.7, o, 0.55, put, WHITE, PAINT);
        strip(l, zebra + 4.6, zebra + 5.05, (region.left ? 1 : -1) * l.half / 2, l.half - 0.3, put, WHITE, PAINT);
      }
      const gap = through ? 0 : 0.02;
      if (w.count) { l.oneway = w.reversed ? -1 : 1; l.section = { lanes: w.count, left: 0, right: 0, stone: false, divided: true }; }
      lane(l, zebra ? zebra + 5.35 : gap, l.len - gap, w.count ?? Math.max(1, Math.round((l.half * 2) / 3.4)), put, region, shared ? taken : () => false);
    });
  }
  /** Heights of the lowest and the highest road deck near a point. */
  function decks(x: number, z: number, reach: number): [number, number] | null {
    let lo = Infinity, hi = -Infinity;
    for (const b of near_(x - reach, z - reach, x + reach, z + reach)) if (local[b.way].w.rank > 3 && local[b.way].w.rank !== RAIL) { const y = yOf(b, x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    return hi > lo - 1 ? [lo, hi] : null;
  }
  /** Lamps along the right edge of highways. */
  function light() {
    for (const r of rims) if (r.rank > 5 && r.rank !== RAIL && (r.side > 0 || local[r.way].w.oneway === 0)) {
      const len = Math.hypot(r.bx - r.ax, r.bz - r.az);
      for (let s = Math.ceil((r.s + r.side * 12) / 52) * 52 - r.side * 12 - r.s; s < len; s += 52) if (s >= 0) { const t = s / len; if (near_(mix(r.ax, r.bx, t), mix(r.az, r.bz, t), mix(r.ax, r.bx, t), mix(r.az, r.bz, t)).some((o) => { const y = yOf(o, mix(r.ax, r.bx, t), mix(r.az, r.bz, t)) - mix(r.ay, r.by, t); return y > 2 && y < 9.5; })) continue; out.lamps.push(mix(r.ax, r.bx, t) - r.nx * 0.09, mix(r.ay, r.by, t) + 0.7, mix(r.az, r.bz, t) - r.nz * 0.09, yawOf(-r.nx, -r.nz), -2); }
    }
  }

  /** Masts and wires above a light railway. Two tracks side by side share the masts between them. */
  function overhead(way: number) {
    const { w, from, to } = local[way];
    if (!guided(w) || w.metro !== 'light_rail' || to === from) return;
    const end = bits[to - 1].s + bits[to - 1].len, stops = [bits[from].s];
    for (let s = Math.ceil((stops[0] + 1) / 42) * 42; s < end - 1; s += 42) stops.push(s);
    stops.push(end);
    let i = from, past: number[][] = [];
    stops.forEach((s, n) => {
      while (i < to - 1 && bits[i].s + bits[i].len < s) i++;
      const b = bits[i], t = s - b.s, x = b.ax + b.dx * t, z = b.az + b.dz * t, y = mix(b.ya, b.yb, t / b.len) + 0.2;
      let c = 0, own = true;
      for (const o of near_(x - 7, z - 7, x + 7, z + 7)) {
        const off = (o.az - z) * b.dx - (o.ax - x) * b.dz, along = (x - o.ax) * o.dx + (z - o.az) * o.dz;
        if (o.way === way || !guided(local[o.way].w) || Math.abs(o.dx * b.dx + o.dz * b.dz) < 0.95 || Math.abs(off) < 2.6 || Math.abs(off) > 7 || along < -1 || along > o.len + 1 || Math.abs(yOf(o, x, z) + 0.2 - y) > STEP) continue;
        c = off; own = way < o.way;
      }
      if (!own) { past = []; return; }
      const now = (c ? [0, c] : [0]).map((o) => [x - b.dz * o, z + b.dx * o]), m = c ? c / 2 : b.half - 0.25, mx = x - b.dz * m, mz = z + b.dx * m;
      if (n && n < stops.length - 1) {
        column(mx, mz, 0.12, y - 0.3, y + 6.9, 6, 0, 0x7d837f, PLAIN, y);
        for (const [px, pz] of now) { beam(mx, mz, y + 6.45, px, pz, y + 6.3, 0.035, 0.07, 0x7d837f, true); beam(mx, mz, y + 5.35, px, pz, y + 5.2, 0.03, 0.06, 0x7d837f, true); }
      }
      now.forEach(([px, pz], j) => { const q = past[j]; if (q && Math.hypot(q[0] - px, q[2] - pz) < 60) out.wires.push(q[0], q[1] + 6.2, q[2], px, y + 6.2, pz, 1, q[0], q[1] + 5.1, q[2], px, y + 5.1, pz, 2); });
      past = now.map(([px, pz]) => [px, y, pz]);
    });
  }

  /** Piers below a way and whatever lies beside it. They stand beside the streets below, not in them. */
  function carry(way: number) {
    const { w, from, to } = local[way], look = looks[way], apart = look.steel ? 16 : look.guide ? 36 : w.rank ? 32 : 20;
    if (w.bank || w.tram || to === from) return;
    const all = bits[to - 1], end = all.s + all.len;
    for (let next = Math.min(apart / 2, end / 2), tries = 0, i = from; next < end; ) {
      while (i < to - 1 && bits[i].s + bits[i].len < next) i++;
      const b = bits[i], t = next - b.s, x = b.ax + b.dx * t, z = b.az + b.dz * t, y = mix(b.ya, b.yb, t / b.len), low = below(x, z) + (b.float ? 1 : 0), tall = y - look.thick - low;
      if (tall < 2.2 || b.float && b.float < 5) { next += 6; tries = 0; continue; }
      const gap = Math.max(apart, tall * 1.7);
      let have = false;
      for (let a = -1; a <= 1 && !have; a++) for (let c = -1; c <= 1 && !have; c++) for (const p of piers.get((Math.floor(x / 64) + a) * 4096 + Math.floor(z / 64) + c) ?? []) {
        const o = (z - p.z) * p.dx - (x - p.x) * p.dz;
        if (Math.abs(p.y - y) < STEP + 0.6 && Math.abs((x - p.x) * p.dx + (z - p.z) * p.dz) < gap * 0.55 && o > p.lo - 1 && o < p.hi + 1) { have = true; break; }
      }
      if (have || hangs(x / k + tx * EXT, z / k + ty * EXT, k) || framed(x / k + tx * EXT, z / k + ty * EXT, k) || modelled(x / k + tx * EXT, z / k + ty * EXT, k)) { next += have ? gap * 0.6 : 6; tries = 0; continue; }
      if (pier(b, x, z, y, low, look) || ++tries > 2) { next += gap; tries = 0; } else next += 5;
    }
  }
  function pier(b: Bit, x: number, z: number, y: number, low: number, { steel, guide, thick }: (typeof looks)[number]): boolean {
    const [lo, hi] = cluster(b, x, z, y), wide = hi - lo, /** A tall one is thick. */ r = steel ? 0.24 : guide ? 0.8 : wide < 4 ? 0.3 : Math.max(clamp(wide * 0.055, 0.45, 0.95), Math.min(1.7, (y - low) * 0.036)), at = (o: number) => [x - b.dz * o, z + b.dx * o];
    const free = (o: number) => {
      const [px, pz] = at(o);
      if (px < 0 || pz < 0 || px >= size || pz >= size || mask.at(px, pz) & HOUSE || onLane(px, pz, r + 0.4)) return false;
      const c = cells.get(Math.floor(px / C) * 4096 + Math.floor(pz / C));
      if (c) for (const i of c) if (holds(bits[i].planes, px, pz, r + 0.3) && yOf(bits[i], px, pz) < y - STEP) return false;
      return true;
    };
    const pick = (want: number, from: number, to: number) => { for (let d = 0; d < 12; d += 0.7) for (const s of [1, -1]) { const o = want + d * s; if (o >= from && o <= to && free(o)) return o; } return null; };
    const feet: number[] = [], more = steel ? 8 : wide < 4 ? 1 : 7;
    if (wide < (steel ? 3 : guide ? 12 : 8.5)) { const c = pick((lo + hi) / 2, (lo + hi) / 2 - wide * 0.25, (lo + hi) / 2 + wide * 0.25); if (c !== null) feet.push(c); }
    if (!feet.length) {
      const a = pick(lo + Math.min(1.4, wide * 0.2), lo - more, (lo + hi) / 2 - 0.5), c = pick(hi - Math.min(1.4, wide * 0.2), (lo + hi) / 2 + 0.5, hi + more);
      if (a === null || c === null) return false;
      feet.push(a, c);
      for (let n = Math.round((c - a) / 11), i = 1; i < n; i++) { const m = pick(mix(a, c, i / n), mix(a, c, (i - 0.4) / n), mix(a, c, (i + 0.4) / n)); if (m !== null) feet.push(m); }
    }
    const cell = Math.floor(x / 64) * 4096 + Math.floor(z / 64), all = piers.get(cell), me = { x, z, dx: b.dx, dz: b.dz, lo, hi, y };
    if (all) all.push(me); else piers.set(cell, [me]);
    const one = guide && feet.length === 1, rgb = steel ? STEEL : 0x9f9f95, top = guide ? y - 2.08 : y - thick + (steel ? 0.45 : 0.02), deep = steel ? 0.75 : one ? 0.02 : wide < 4 ? 0.25 : clamp(wide * 0.08, 0.7, 1.3), kind = steel ? PLAIN : CAST, w = steel ? 0.2 : r * 1.05;
    if (!one) {
      const from = Math.min(lo + 0.3, ...feet.map((o) => o - r)), to = Math.max(hi - 0.3, ...feet.map((o) => o + r)), [ax, az] = at(from), [cx, cz] = at(to);
      beam(ax, az, top, cx, cz, top, w, deep, rgb, true, kind);
      for (const [ex, ez, e] of [[ax, az, -1], [cx, cz, 1]]) wall(deck, ex + b.dx * w, ez + b.dz * w, top - deep, top, ex - b.dx * w, ez - b.dz * w, top - deep, top, -b.dz * e, b.dx * e, 0, rgb, kind, steel ? 0 : 1);
    }
    const a = Math.atan2(b.dz, b.dx);
    for (const o of feet) {
      const [px, pz] = at(o), g = b.float ? low : below(px, pz);
      column(px, pz, steel ? r * 1.2 : r, Math.min(g, low) - 2, top - deep, steel ? 4 : near ? 10 : 6, a + (steel ? Math.PI / 4 : 0), rgb, steel ? PLAIN : STAND, g, one ? 1.75 : 1, b.float > 0 || wet(px, pz));
      // A pier in a mountain river is only reachable on its deck. It must not stick through a low wooden footbridge.
      if (!region.alpine || !wet(px, pz)) out.posts.push(px, pz, r, top - g);
    }
    return true;
  }
}

/** Takes away trees and lamps that would stick through a deck, together with the trunks and posts that one bumps into. */
export function clearBelow(over: Spans['over'], props: { trees: number[]; /** Four more numbers for each tree, or none. */ forms: number[]; lamps: number[]; signals: number[]; posts: number[] }, x0: number, z0: number) {
  const gone = new Set<number>(), key = (x: number, z: number) => Math.round(x * 100) * 2 ** 24 + Math.round(z * 100), sift = (list: number[], n: number, tall: (i: number) => number, pad: number, more: number[] = []) => {
    let to = 0;
    for (let i = 0; i < list.length; i += n) {
      if (over(list[i] - x0, list[i + 2] - z0, pad) < list[i + 1] + tall(i)) { gone.add(key(list[i], list[i + 2])); continue; }
      if (to < i) for (let k = 0; k < n; k++) list[to + k] = list[i + k];
      if (to < i && more.length) for (let k = 0; k < 4; k++) more[(to / n) * 4 + k] = more[(i / n) * 4 + k];
      to += n;
    }
    list.length = to;
    if (more.length) more.length = (to / n) * 4;
  };
  sift(props.trees, 6, (i) => (props.forms.length ? props.forms[(i / 6) * 4 + 1] : treeHeight(props.trees[i + 4], props.trees[i + 3])), 2, props.forms);
  sift(props.lamps, 5, (i) => (props.lamps[i + 4] > 0 ? 0.4 : 7.9), 1.2); // Those on walls hang from where they are.
  sift(props.signals, 5, () => 6.4, 1.2);
  if (!gone.size) return;
  let to = 0;
  for (let i = 0; i < props.posts.length; i += 4) if (!gone.has(key(props.posts[i], props.posts[i + 1]))) { for (let k = 0; k < 4; k++) props.posts[to + k] = props.posts[i + k]; to += 4; }
  props.posts.length = to;
}
