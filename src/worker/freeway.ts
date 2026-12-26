import type { Board } from '../shared/types';
import { clamp, hash, latOf, lonOf, mercX, mercY, mix, TILES } from '../shared/geo';
import { broad, DOWN, LEFT, LOOK, type Mark, POLE, RIGHT, SHIELD } from '../shared/roadside';
import { GANTRIES, KNOWN, METERS, MILES } from './gantries';
import { CAST, DIRT, GRAVEL, GROWN, type Ground, HOUSE, type Mask, MESH, PAINT, PLAIN, ROAD, STAND, type Surf, WATER, WOOD } from './geom';
import type { Highway } from './lanes';
import type { Walks } from './lots';
import { face, type Rim, type Spans } from './spans';
import { halfAt, type Line, lineOf, type Names, type Spot, spot, WHITE, yawOf } from './streets';
import { EXT, RAIL, type Way } from './ways';

// What stands along American highways and below them: sign bridges with the exits, black boards over each lane, tall lamps, the noses between road and ramp,
// noise walls, walls with ivy where the road lies in a cut, the mouths of tunnels; cars and fences in the shade of a viaduct.
// All of it is measured from the edge of the road as the line has it, and nothing is set down before it is clear that no road runs there.

export interface Exit { x: number; z: number; /** Its number, like 164A. */ ref: string }
export interface Route { /** Like I-5. */ name: string; no: number; pts: number[] }
/** The end of a tunnel, and the way into it. */
export interface Mouth { x: number; z: number; dx: number; dz: number; half: number }
interface Site {
  walks: Walks;
  lines: Line[]; bridges: Way[]; rims: Rim[]; spans: Spans; exits: Exit[]; routes: Route[]; mouths: Mouth[]; names: Names; g: Ground; mask: Mask;
  tx: number; ty: number; k: number; x0: number; z0: number; size: number; seed: number; deck: Surf; roof: Surf; use: Surf;
  props: { cars: number[]; lamps: number[]; posts: number[] };
  /** What the map knows of the freeways, among it where their ramps lead: see lanes.ts. */ freeways?: Highway[] | null;
}
interface High { l: Line; ramp: boolean; y(s: number): number; deck: boolean }
/** A straight piece of any road. At both ends: half its width, from where to where there are lanes, and how high a deck lies; none for a road on the ground. */
interface Bit { of: Line; rank: number; high: High | null; ax: number; az: number; dx: number; dz: number; len: number; s: number; half: [number, number]; a: [number, number]; b: [number, number]; y: [number, number] | null }
/** A road at some point: how far that is from its middle, from its edge and from its lanes, the last two below 0 on them; where along the road, and how high it lies there. */
interface Near { b: Bit; c: number; d: number; lane: number; s: number; y: number }
/** One green board: its lines from top to bottom, and the side to which one leaves, 0 if it is for those who stay. */
interface Sign { rows: string[]; side: number }
/** Where a post can stand: so far from the middle of the road, and the height of its foot. */
interface Foot extends Spot { o: number; y: number }

const GREEN = 0x0c5a3c, YELLOW = 0xf5b800, BLACK = 0x0d0f10, INK = 0xf4f7f2, GREY = 0x8b9088, BACK = 0x9aa09c, WALL = 0xa5a498, BAY = 2.7;

/** A box: the middle of its foot, the direction of its length, and its length, width and height. front: the colour of the side that looks to the right of that. */
function box(s: Surf, x: number, y: number, z: number, dx: number, dz: number, l: number, w: number, h: number, rgb: number, kind = PLAIN, front = rgb) {
  const X = (dx * l) / 2, Z = (dz * l) / 2, P = (-dz * w) / 2, Q = (dx * w) / 2;
  for (const e of [-1, 1]) {
    face(s, x - X + P * e, y, z - Z + Q * e, x + X + P * e, y, z + Z + Q * e, x + X + P * e, y + h, z + Z + Q * e, x - X + P * e, y + h, z - Z + Q * e, P * e, 0, Q * e, 0, l, 0, 0, h, h, e > 0 ? front : rgb, kind);
    face(s, x + X * e - P, y, z + Z * e - Q, x + X * e + P, y, z + Z * e + Q, x + X * e + P, y + h, z + Z * e + Q, x + X * e - P, y + h, z + Z * e - Q, dx * e, 0, dz * e, 0, w, 0, 0, h, h, rgb, kind);
    const v = e > 0 ? y + h : y;
    face(s, x - X - P, v, z - Z - Q, x + X - P, v, z + Z - Q, x + X + P, v, z + Z + Q, x - X + P, v, z - Z + Q, 0, e, 0, 0, l, 0, 0, w, w, rgb, kind);
  }
}
const SHORT: [RegExp, string][] = [[/^North(?=east |west )/, 'N'], [/^South(?=east |west )/, 'S'], [/^(N|S)east /, '$1E '], [/^(N|S)west /, '$1W '], [/^(N|S|E|W)(orth|outh|ast|est) /, '$1 '], [/ Street\b/, ' St'], [/ Avenue\b/, ' Ave'], [/ Boulevard\b/, ' Blvd'], [/ Parkway\b/, ' Pkwy'], [/ Drive\b/, ' Dr'], [/ Road\b/, ' Rd']];
const short = (name: string) => SHORT.reduce((s, [from, to]) => s.replace(from, to), name);
const ROUTE = /^(TO )?(I-|US |SR )(\d+)\b/, arrows = (t: string) => t.replace(/v/g, DOWN).replace(/</g, LEFT).replace(/>/g, RIGHT);
/** One line of a board as gantries.ts has it: what it says, how high it is and how it looks. */
interface Row { text: string; h: number; rgb: number; ink: number; look: number; shield?: { no: string; look: number; ahead: number } }
function rowOf(t: string): Row {
  const plain = { rgb: GREEN, ink: INK, look: LOOK.row };
  if (t[0] === '#') return { ...plain, text: `EXIT ${t.slice(1)}`, h: 0.76, look: LOOK.row + 4 };
  if (t[0] === '!') return { text: `EXIT ${arrows(t.slice(1))} ONLY`, h: 0.86, rgb: YELLOW, ink: BLACK, look: LOOK.row };
  if (t[0] === '*' || t[0] === '+') return { text: t.slice(1), h: 0.8, rgb: BLACK, ink: t[0] === '+' ? 0xffa21c : 0x3fe07a, look: LOOK.lamps };
  if (/^[v<> ]+$/.test(t)) return { ...plain, text: arrows(t), h: 0.8 };
  const r = ROUTE.exec(t);
  if (r) return { ...plain, text: t.replace(ROUTE, `${r[1] ?? ''}${SHIELD}`), h: 1.12, shield: { no: r[3], look: r[2] === 'I-' ? LOOK.inter : r[2] === 'US ' ? LOOK.us : LOOK.state, ahead: broad(r[1] ?? '') } };
  return { ...plain, text: t, h: /MILES?$|^USE/.test(t) ? 0.66 : 0.72 };
}

export function furnishFreeways(site: Site): { boards: Board[]; solid: number[] } {
  const { lines, bridges, rims, spans, exits, routes, mouths, names, g, mask, tx, ty, k, x0, z0, size, seed, deck, roof, use, props, freeways = null } = site, boards: Mark[] = [], solid: number[] = [];
  const high = (r: number) => r > 5 && r !== RAIL, all: High[] = [];
  for (const l of lines) if (high(l.rank) && l.len > 1) all.push({ l, ramp: l.ramp ?? l.half < 3.3, deck: false, y: (s) => { const q = spot(l, s); return g.height(q.x, q.z) + 0.06; } });
  const decks: [Way, Line][] = bridges.filter((w) => w.y).map((w) => [w, lineOf({ ...w, p: w.p.map((v, i) => v - (i % 2 ? ty : tx) * EXT) }, k)]);
  for (const [w, l] of decks) if (high(w.rank)) {
    const y = w.y!;
    all.push({ l, ramp: w.ramp ?? w.half < 3.3, deck: true, y: (s) => { let i = 1; while (i < l.s.length - 1 && l.s[i] < s) i++; const t = clamp((s - l.s[i - 1]) / (l.s[i] - l.s[i - 1] || 1), 0, 1); return y[i - 1] + (y[i] - y[i - 1]) * t + 0.08; } });
  }
  if (!all.length) return { boards, solid };
  const inside = (x: number, z: number) => x > 0 && z > 0 && x < size && z < size, id = (x: number, z: number, c: number) => Math.floor(x / c) * 65536 + Math.floor(z / c);

  // Every road close to a freeway, on the ground and above it, and the freeways themselves.
  const bits: Bit[] = [], cells = new Map<number, number[]>(), zone = new Set<number>(), C = 24, FAR = 26, of = new Map(all.map((h) => [h.l, h]));
  for (const { l } of all) for (let s = 0; s <= l.len; s += 12) for (const o of [-1, 0, 1]) { const q = spot(l, s, o * (l.half + 24)); for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) zone.add(id(q.x + a * C, q.z + b * C, C)); }
  // A deck is a little wider than its road.
  const add = (l: Line, more: number, y?: number[]) => {
    const own = of.get(l) ?? null, pad = l.half + (own ? FAR : 2), left = l.lay?.first, at = (v: number[] | undefined, i: number, other: number): [number, number] => (v ? [v[i - 1], v[i]] : [other, other]);
    for (let i = 1; i < l.s.length; i++) {
      const o = i * 2 - 2, ax = l.p[o], az = l.p[o + 1], bx = l.p[o + 2], bz = l.p[o + 3], len = l.s[i] - l.s[i - 1];
      if (!len) continue;
      const n = bits.push({ of: l, rank: l.rank, high: own, ax, az, dx: (bx - ax) / len, dz: (bz - az) / len, len, s: l.s[i - 1], half: at(l.lay?.half, i, l.half).map((v) => v + more) as [number, number], a: at(left, i, -l.half), b: at(left?.map((v) => v + l.lay!.n * l.lay!.wide), i, l.half), y: y ? [y[i - 1], y[i]] : null }) - 1;
      for (let a = Math.floor((Math.min(ax, bx) - pad) / C); a <= Math.floor((Math.max(ax, bx) + pad) / C); a++) for (let b = Math.floor((Math.min(az, bz) - pad) / C); b <= Math.floor((Math.max(az, bz) + pad) / C); b++) { const at = a * 65536 + b, c = cells.get(at); if (c) c.push(n); else if (zone.has(at)) cells.set(at, [n]); }
    }
  };
  for (const l of lines) add(l, 0);
  for (const [w, l] of decks) add(l, 0.5, w.y);
  /** The roads whose edge is less than pad metres from a point. */
  function near(x: number, z: number, pad: number): Near[] {
    const out: Near[] = [];
    for (const i of cells.get(id(x, z, C)) ?? []) {
      const b = bits[i], ex = x - b.ax, ez = z - b.az, u = ex * b.dx + ez * b.dz, t = clamp(u, 0, b.len), v = t / b.len, c = Math.hypot(ex - b.dx * t, ez - b.dz * t), d = c - mix(b.half[0], b.half[1], v), off = ez * b.dx - ex * b.dz;
      if (d < pad) out.push({ b, c, d, lane: Math.max(mix(b.a[0], b.a[1], v) - off, off - mix(b.b[0], b.b[1], v), u === t ? -Infinity : Math.abs(u - t)), s: b.s + t, y: b.y ? mix(b.y[0], b.y[1], v) : g.height(x, z) });
    }
    return out;
  }
  /** No road between two heights comes closer than pad. */
  const clear = (x: number, z: number, low: number, top: number, pad: number) => !near(x, z, pad).some((r) => r.y > low && r.y < top);
  /** The same for lanes: what stands on a shoulder is not in the way. */
  const open = (x: number, z: number, low: number, top: number, pad: number) => !near(x, z, pad).some((r) => r.lane < pad && r.y > low && r.y < top);
  /** Where barriers stand between two carriageways, and walls along the edges of decks. */
  const bars = new Set<number>(), edged = new Set<number>(), by = (set: Set<number>, x: number, z: number) => [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => set.has(id(x + a, z + b, 1))));
  for (const { l } of all) for (const [side, a, b] of l.lay?.bars ?? []) for (let s = a; s <= b; s += 0.5) { const q = spot(l, s, side * halfAt(l, s)); bars.add(id(q.x, q.z, 1)); }
  for (const r of rims) if (high(r.rank)) for (let n = Math.ceil(Math.hypot(r.bx - r.ax, r.bz - r.az) * 2), i = 0; i <= n; i++) edged.add(id(mix(r.ax, r.bx, i / n), mix(r.az, r.bz, i / n), 1));
  /** Whether one of those barriers stands at a point, and no lane beside it. */
  const barred = (q: Spot, y: number) => by(bars, q.x, q.z) && open(q.x, q.z, y - 2, y + 13, 0.25);
  /** Whether a deck hangs over a point, less than tall metres above a road that lies at y. */
  const covered = (x: number, z: number, y: number, tall: number, pad: number) => { const o = spans.over(x, z, pad); return (o < y + tall && o > y + 1.5) || near(x, z, pad).some((r) => r.b.y && r.y > y + 2 && r.y < y + tall + 1.5); };

  /** Goes so far along the road from a place on it, also onto the pieces before and after. */
  function along(h: High, s: number): { h: High; s: number } | null {
    for (let n = 0; n < 30; n++) {
      if (s >= 0 && s <= h.l.len) return { h, s };
      // Where a lane begins or ends the middle jumps to the side.
      const back = s < 0, q = spot(h.l, back ? 0 : h.l.len);
      let next: High | null = null, least = 4;
      for (const o of all) { const e = spot(o.l, back ? o.l.len : 0), d = Math.hypot(e.x - q.x, e.z - q.z); if (o !== h && o.ramp === h.ramp && d < least && e.dx * q.dx + e.dz * q.dz > 0.8 && Math.abs((e.x - q.x) * q.dx + (e.z - q.z) * q.dz) < 1.5) { least = d; next = o; } }
      if (!next) return null;
      s = back ? s + next.l.len : s - h.l.len; h = next;
    }
    return null;
  }
  /** The freeway through a point that runs the way (dx, dz). */
  function roadAt(x: number, z: number, dx: number, dz: number, reach: number): { h: High; s: number } | null {
    let best: { h: High; s: number } | null = null, least = Infinity;
    for (const { b, c, s, y } of near(x, z, reach)) if (b.high && !b.high.ramp && b.dx * dx + b.dz * dz > 0.25 && c < reach) {
      // Of two decks one above the other, the upper one.
      const d = c + (covered(x, z, y, 14, 0) ? reach : 0);
      if (d < least) { least = d; best = { h: b.high, s }; }
    }
    return best;
  }
  const point = (lat: number, lon: number): [number, number] => [(mercX(lon) * TILES - tx) * size, (mercY(lat) * TILES - ty) * size];
  const known = (x: number, z: number) => { const lat = latOf((z / size + ty) / TILES), lon = lonOf((x / size + tx) / TILES); return lat > KNOWN[0] && lon > KNOWN[1] && lat < KNOWN[2] && lon < KNOWN[3]; };
  /** The lanes there: how many, how wide, where the first one begins, and from where to where there are any. All in metres to the right of the line. */
  function lanes({ l }: High, s: number): { n: number; w: number; first: number; a: number; b: number } {
    const h = halfAt(l, s), n = Math.max(1, Math.floor((h * 2) / 3.6)), q = l.lay;
    if (!q) return { n, w: (h * 2) / n, first: -h, a: -h, b: h };
    let i = 1; while (i < l.s.length - 1 && l.s[i] < s) i++;
    const t = clamp((s - l.s[i - 1]) / (l.s[i] - l.s[i - 1] || 1), 0, 1), at = (v: number[]) => mix(v[i - 1], v[i], t);
    return { n: q.n, w: q.wide, first: at(q.first), a: at(q.a), b: at(q.b) };
  }
  /** Where a road begins on the map. Its lanes begin beside that. */
  const start = ({ l }: High): [number, number] => (l.lay ? [l.lay.ends[0], l.lay.ends[1]] : [l.p[0], l.p[1]]);
  /** What the map says of the sign over a ramp. */
  const said = (h: High) => { const [x, z] = start(h); return freeways?.find((r) => r.ramp && Math.hypot(r.p[0] - x, r.p[1] - z) < 3)?.facts; };
  /** Something that is drawn as a board: its middle, and the road it speaks to. */
  const mark = (x: number, y: number, z: number, q: Spot, w: number, h: number, look: number, rgb: number, ink = INK, text = '') => { boards.push({ x: x + x0, y, z: z + z0, nx: -q.dx, nz: -q.dz, w, h, text, look, rgb, ink }); };
  /** A post for whoever rides into it. One on a bridge must not stop those who pass below. */
  const firm = (p: { x: number; z: number; y: number }, r: number) => { if (p.y - g.height(p.x, p.z) < 1) props.posts.push(p.x + x0, p.z + z0, r, 8); };

  /** Where a post can stand beside the road, not farther than far from its edge: on the ground behind the rail, on the edge of a bridge or on the barrier in the middle, and on no road. */
  function foot({ l, y: up, deck: bridge }: High, s: number, side: number, far: number, tall = 9): Foot | null {
    const y = up(s), half = halfAt(l, s), mid = spot(l, s, side * half);
    if (barred(mid, y)) return inside(mid.x, mid.z) && !covered(mid.x, mid.z, y, tall, 0.4) ? { ...mid, o: half, y } : null;
    for (let o = half + (bridge ? 0.95 : 1.25); o < half + far; o += 0.5) {
      const q = spot(l, s, side * o), low = g.height(q.x, q.z);
      if (!inside(q.x, q.z)) return null;
      const held = Math.abs(y - low) < 3 && !(mask.at(q.x, q.z) & (HOUSE | WATER)) ? low : bridge && by(edged, q.x, q.z) ? y - 1.1 : NaN;
      if (!Number.isNaN(held) && clear(q.x, q.z, held - 2.5, Math.max(y, held) + tall, 0.45) && !covered(q.x, q.z, y, tall, 0.4)) return { ...q, o, y: held };
    }
    return null;
  }

  // The lamps of town streets do not stand on freeways.
  { let to = 0; for (let i = 0; i < props.lamps.length; i += 5) if (props.lamps[i + 4] !== -2) { if (i !== to) props.lamps.copyWithin(to, i, i + 5); to += 5; } props.lamps.length = to; }
  signs();
  /** Where a wall stands, so that nothing is set down in front of it, and where the lamps are. */ const walled = new Set<number>(), lit: number[] = [], soft: [number, number][] = [];
  for (const noise of [false, true]) for (const h of all) if (!h.deck && !h.ramp) for (const side of [-1, 1]) walls(h, side, noise);
  for (const ramp of [false, true]) for (const h of all) if (h.ramp === ramp) { lamps(h); if (!h.deck) edges(h); gore(h); }
  meters(); miles();
  for (const m of mouths) mouth(m);
  shade();
  return { boards, solid };

  /** The name of the highway that runs through a point, and the way one goes on it. */
  function routeAt(x: number, z: number, dx: number, dz: number, reach = 12): string {
    let best = reach, out = '';
    for (const r of routes) for (let i = 2; i < r.pts.length; i += 2) {
      const ax = r.pts[i - 2], az = r.pts[i - 1], ux = r.pts[i] - ax, uz = r.pts[i + 1] - az, l = Math.hypot(ux, uz) || 1;
      if (Math.abs(ux * dx + uz * dz) < 0.8 * l) continue;
      const t = clamp(((x - ax) * ux + (z - az) * uz) / (l * l), 0, 1), d = Math.hypot(ax + ux * t - x, az + uz * t - z);
      // Odd numbers run north and south, even ones east and west. With three digits an even one can go anywhere.
      if (d < best) { best = d; out = r.name + (r.no % 2 ? (dz < 0 ? ' NORTH' : ' SOUTH') : r.no > 99 ? '' : dx > 0 ? ' EAST' : ' WEST'); }
    }
    return out;
  }
  /** Follows a ramp to the street or the highway it leads to. Only what cars drive on counts. */
  function leads(from: High, own: string): string {
    const seen = new Set([from]), next = [from], no = (r: string) => ROUTE.exec(r)?.[0];
    for (let n = 0; next.length && n < 14; n++) {
      const { l } = next.shift()!, q = spot(l, l.len - 0.01);
      for (const { b, s } of near(q.x, q.z, 1)) if (!b.high && b.rank > 1 && b.rank < 6) { const e = spot(b.of, s), road = names.at(e.x, e.z, e.dx, e.dz, 6); if (road) return road; }
      for (const h of all) {
        if (!h.ramp || seen.has(h)) continue;
        // It goes on at the end of this one or leaves it halfway.
        const [x, z] = start(h);
        if (near(x, z, 0.5).some((r) => r.b.of === l)) { seen.add(h); next.push(h); }
      }
      const r = routeAt(q.x, q.z, q.dx, q.dz, 9);
      if (r && no(r) !== no(own)) return r;
    }
    return '';
  }

  function signs() {
    for (const t of GANTRIES.trim().split('\n')) {
      const [at, ...rest] = t.split('|'), [lat, lon, way] = at.split(','), [x, z] = point(+lat, +lon);
      if (!inside(x, z)) continue;
      const on = roadAt(x, z, +(way === 'E') - +(way === 'W'), +(way === 'S') - +(way === 'N'), 14);
      if (on) hang(on, rest.map((b) => (b[0] === '<' ? { side: -1, rows: b.slice(1).split('/') } : { side: /\/v[v ]*$|^[+@]/.test(b) ? 0 : 1, rows: b.split('/') })));
    }
    const done = new Set<number>();
    for (const e of exits) {
      if (!inside(e.x, e.z) || known(e.x, e.z) || done.has(id(e.x, e.z, 40))) continue;
      const ramp = all.find((h) => { const [x, z] = start(h); return h.ramp && Math.hypot(x - e.x, z - e.z) < 3; });
      // The carriageway that ends or goes on at the exit.
      let best: { h: High; s: number } | null = null, least = 9;
      for (const h of all) if (!h.ramp && h.l.oneway) for (let i = 0; i < h.l.s.length; i++) { const d = Math.hypot(h.l.p[i * 2] - e.x, h.l.p[i * 2 + 1] - e.z) - h.l.s[i] * 1e-4; if (d < least) { least = d; best = { h, s: h.l.s[i] }; } }
      if (!best || !ramp) continue;
      const c = spot(best.h.l, best.s), own = routeAt(c.x, c.z, c.dx, c.dz), { to = [], refs = [] } = said(ramp) ?? {}, rows = [...refs, ...to].slice(0, 3).map(short), r = spot(ramp.l, Math.min(60, ramp.l.len));
      if (!rows.length) { const name = leads(ramp, own); if (name) rows.push(short(name)); }
      // A board without a name tells nobody anything.
      if (!rows.length) continue;
      done.add(id(e.x, e.z, 40));
      const side = (r.z - c.z) * c.dx - (r.x - c.x) * c.dz < 0 ? -1 : 1, me = [`#${e.ref}`, ...rows], here = along(best.h, best.s - 15), before = along(best.h, best.s - 800), stay: Sign[] = own ? [{ side: 0, rows: [own, 'v   v'] }] : [];
      if (here) hang(here, side < 0 ? [{ side, rows: [...me, '<'] }, ...stay] : [...stay, { side, rows: [...me, '>'] }]);
      if (before) hang(before, [{ side, rows: [...me, '½ MILE'] }]);
    }
  }

  /** Hangs boards over a road, near the place where they belong and where posts can stand. */
  function hang(at: { h: High; s: number }, list: Sign[]) {
    // Best where no bridge before it hides it, and not where one has just come out of a tunnel.
    const seen = ({ h, s }: { h: High; s: number }) => ![8, 18, 30, 45, 60].some((d) => { const on = along(h, s - d); if (!on) { const p = spot(h.l, s); return Math.min(p.x, p.z, size - p.x, size - p.z) > 70; } const q = spot(on.h.l, on.s); return covered(q.x, q.z, on.h.y(on.s), 11, 0); });
    for (const free of [true, false]) for (const off of [0, -8, 8, -16, 16, -26, 26, -38, 38, -52, 55, -70, 75, -95, -120, -150]) { const on = along(at.h, at.s + off); if (on && (!free || seen(on)) && span(on.h, on.s, list)) return; }
  }
  function span(h: High, s: number, list: Sign[]): boolean {
    const { l } = h, q = spot(l, s), y = h.y(s), ax = -q.dz, az = q.dx, half = halfAt(l, s), { n, w, first, a: begin, b: till } = lanes(h, s), speed = list[0].rows[0][0] === '@' ? list[0].rows[0].slice(1) : '';
    if (!inside(q.x, q.z)) return false;
    // Each board above the lanes it speaks of: first those of the exits at both sides, then the others in between.
    const put: { sign: Sign; rows: Row[]; o: number; w: number; h: number }[] = [];
    if (speed) { for (let i = 0; i < n; i++) { const o = first + (i + 0.5) * w; if (o > begin + 1 && o < till - 1) put.push({ sign: list[0], rows: [], o, w: 1.5, h: 1.4 }); } }
    else {
      const made = list.map((sign) => { const rows = sign.rows.map(rowOf); rows[0].h += 0.1; rows[rows.length - 1].h += 0.16; return { sign, rows, o: 0, w: Math.max(2.6, ...rows.map((r) => broad(r.text) + 0.9)), h: rows.reduce((a, r) => a + r.h, 0) }; });
      let lo = Math.max(begin - 0.9, 0.1 - half), hi = Math.min(till + 0.9, half - 0.1);
      // Too much for this road: those who stay can do without.
      while (made.length > 1 && made.reduce((a, b) => a + b.w + 0.35, 0) > hi - lo + 2.4) { const i = made.findIndex((b) => !b.sign.side); made.splice(i >= 0 ? i : made[0].sign.side < 0 ? made.length - 1 : 0, 1); }
      for (const b of made) if (b.sign.side < 0) { b.o = lo + b.w / 2; lo += b.w + 0.35; put.push(b); }
      for (const b of made.toReversed()) if (b.sign.side > 0) { b.o = hi - b.w / 2; if (b.sign.rows.at(-1) === '!v') b.o = Math.min(b.o, till - w / 2); hi = b.o - b.w / 2 - 0.35; put.push(b); }
      const rest = made.filter((b) => !b.sign.side);
      let o = (lo + hi - rest.reduce((a, b) => a + b.w + 0.35, -0.35)) / 2; for (const b of rest) { b.o = o + b.w / 2; o += b.w + 0.35; put.push(b); }
    }
    if (!put.length) return false;
    const a = Math.min(...put.map((b) => b.o - b.w / 2)), e = Math.max(...put.map((b) => b.o + b.w / 2)), need = 5.8 + Math.max(...put.map((b) => b.h)), L = foot(h, s, -1, 9, need), R = foot(h, s, 1, 9, need);
    // On two posts, or on one with an arm.
    const arm = !L || (R && put.length === 1 && a > -half * 0.4), legs = [...(L && !arm ? [L] : []), ...(R ? [R] : [])], x = Math.min(a, arm ? a : -L.o), X = Math.max(e, R ? R.o : e), beam = X - x, m = (x + X) / 2;
    if (!legs.length || beam > (legs.length < 2 ? 23 : 44)) return false;
    const at = (o: number, d: number): [number, number] => [q.x + ax * o + q.dx * d, q.z + az * o + q.dz * d];
    let top = y;
    for (let o = x; o <= X; o += 2) { const [px, pz] = at(o, 0); for (const r of near(px, pz, 0)) if (r.y < y + 3.5) top = Math.max(top, r.y); if (!clear(px, pz, y + 3.5, y + need + 1, -0.8) || covered(px, pz, y, need, 0.3) || g.height(px, pz) > y + 4.5) return false; }

    const low = top + 5.5, mid = low + (speed ? 0.7 : Math.min(...put.map((b) => b.h)) / 2), old = legs.length > 1 && !speed && hash(Math.round(q.x + x0), Math.round(q.z + z0)) < 0.6, thick = old ? 0.34 : 0.5;
    for (const f of legs) { box(deck, f.x, f.y - 0.4, f.z, q.dx, q.dz, thick, thick, mid - f.y + 1, GREY); const slim = Math.abs(f.o - half) < 0.1; box(deck, f.x, f.y - 0.4, f.z, q.dx, q.dz, slim ? 1.8 : 0.9, slim ? 0.6 : 0.9, slim ? 1.42 : 0.9, WALL, STAND); firm(f, slim ? 0.3 : 0.45); }
    if (old) {
      for (const u of [-0.55, 0.6]) for (const d of [0.05, 0.85]) { const [px, pz] = at(m, d); box(deck, px, mid + u, pz, ax, az, beam, 0.1, 0.1, GREY); }
      for (let o = x, up = 0; o < X; o += 1.5, up ^= 1) for (const d of [0.05, 0.85]) { const [px, pz] = at(o, d), [rx, rz] = at(Math.min(X, o + 1.5), d); strut(px, mid + (up ? -0.5 : 0.6), pz, rx, mid + (up ? 0.6 : -0.5), rz); }
    } else { const [px, pz] = at(m, 0.35); box(deck, px, mid - 0.25, pz, ax, az, beam, 0.5, 0.5, GREY); }
    const plate = (o: number, y0: number, W: number, H: number, rgb: number, back = BACK) => { const [px, pz] = at(o, -0.12); box(deck, px, y0, pz, ax, az, W, 0.1, H, back, PLAIN, rgb); };
    for (const b of put) {
      const [fx, fz] = at(b.o, -0.3);
      if (speed) { plate(b.o, low, b.w, b.h, BLACK, 0x2a2d2e); mark(fx, low + 0.7, fz, q, 1.4, 1.3, LOOK.lamps, BLACK, 0xf2f4ee, speed); continue; }
      if (b.rows[0].look === LOOK.lamps) plate(b.o, low, b.w, b.h, BLACK, 0x2a2d2e); else plate(b.o, low, b.w, b.h, GREEN);
      let top = low + b.h;
      b.rows.forEach((r, i) => {
        mark(fx, top - r.h / 2, fz, q, b.w, r.h, r.look === LOOK.lamps ? r.look : r.look + (i ? 0 : 1) + (i === b.rows.length - 1 ? 2 : 0), r.rgb, r.ink, r.text);
        if (r.shield) { const { no, look, ahead } = r.shield, [hx, hz] = at(b.o - broad(r.text) / 2 + ahead + 0.5, -0.5), blue = look === LOOK.inter; mark(hx, top - r.h / 2, hz, q, no.length > 2 ? 1.1 : 0.96, 0.96, look, blue ? 0x14468c : INK, blue ? INK : BLACK, no); }
        top -= r.h;
      });
      // Whoever has to leave to the left is told so.
      if (b.sign.side < 0 && b.rows[0].look & 4) { const o = b.o - b.w / 2 + 0.95, [tx_, tz_] = at(o, -0.3); plate(o, low + b.h + 0.04, 1.9, 0.56, YELLOW); mark(tx_, low + b.h + 0.32, tz_, q, 1.9, 0.56, LOOK.row + 3, YELLOW, BLACK, 'LEFT'); }
    }
    // Beside some of them a camera on a mast.
    const f = hash(Math.round(q.x), Math.round(q.z), 3) < 0.4 && foot(h, s + 6 <= l.len ? s + 6 : s - 6, 1, 7, 14);
    if (f) { box(deck, f.x, f.y - 0.2, f.z, q.dx, q.dz, 0.2, 0.2, 13.4, GREY); box(deck, f.x - ax * 0.5, f.y + 12.9, f.z - az * 0.5, ax, az, 1.1, 0.08, 0.08, GREY); box(deck, f.x - ax * 0.95, f.y + 12.45, f.z - az * 0.95, q.dx, q.dz, 0.42, 0.2, 0.24, 0xd8dad6); firm(f, 0.14); }
    return true;
  }
  /** A thin slanting bar. */
  function strut(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const l = Math.hypot(bx - ax, bz - az) || 1, px = (-(bz - az) / l) * 0.03, pz = ((bx - ax) / l) * 0.03;
    for (const e of [-1, 1]) face(deck, ax + px * e, ay - 0.03, az + pz * e, bx + px * e, by - 0.03, bz + pz * e, bx + px * e, by + 0.05, bz + pz * e, ax + px * e, ay + 0.05, az + pz * e, px * e, 0, pz * e, 0, l, 0, 0, 0.08, 0.08, GREY, PLAIN);
  }

  /** The gap between this road and the one that runs against it on its left, if both lie at one height: how far away its middle is, and how wide it is. */
  function median(h: High, s: number): { o: number; gap: number } | null {
    const { l } = h, y = h.y(s), half = halfAt(l, s), q = spot(l, s, -half);
    let best: { o: number; gap: number } | null = null;
    for (const r of near(q.x, q.z, 9)) if (r.b.high && !r.b.high.ramp && r.b.dx * q.dx + r.b.dz * q.dz < -0.9 && Math.abs(r.y - y) < 1 && r.d > 1 && (!best || r.d < best.gap)) best = { o: half + r.d / 2, gap: r.d };
    return best;
  }
  function lamps(h: High) {
    const { l } = h, tall = POLE.up + 1;
    for (let s = 24; s < l.len - 4; s += 58) {
      const q = spot(l, s), y = h.y(s), half = halfAt(l, s), wall = spot(l, s, -half), on = !h.ramp && barred(wall, y), m = h.ramp || on ? null : median(h, s);
      if (!inside(q.x, q.z)) continue;
      const free = (x: number, z: number) => { for (let i = 0; i < lit.length; i += 2) if (Math.hypot(lit[i] - x, lit[i + 1] - z) < 24) return false; return !covered(x, z, y, tall, 1); };
      const pole = (x: number, z: number, up: number, ...arms: [number, number][]) => { lit.push(x, z); for (const [nx, nz] of arms) boards.push({ x: x + x0, y: up, z: z + z0, nx, nz, w: 0, h: POLE.up, text: '', look: h.deck ? LOOK.aloft : LOOK.pole, rgb: 0, ink: 0 }); firm({ x, z, y: up }, 0.17); };
      // On a bridge it stands on the wall at the edge.
      const edge = (side: number) => { const p = spot(l, s, side * (half + 0.4)); return by(edged, p.x, p.z) && open(p.x, p.z, y - 1.5, y + tall, 0.2) ? { ...p, y: y + 0.7 } : null; };
      if (on || (m && m.gap < (h.deck ? 2.6 : 9))) {
        // Two arms, one over each road, on the barrier or between the two roads.
        const p = m ? spot(l, s, -m.o) : wall, f = on ? { ...wall, y: y + 0.8 } : h.deck ? edge(-1) : clear(p.x, p.z, y - 2, y + tall, 0.25) ? { ...p, y: g.height(p.x, p.z) } : null;
        if (f && free(f.x, f.z)) pole(f.x, f.z, f.y, [-q.dz, q.dx], [q.dz, -q.dx]);
        continue;
      }
      for (const side of l.oneway ? [1] : [-1, 1]) { const f = h.deck ? edge(side) : foot(h, s, side, 4, tall); if (f && free(f.x, f.z)) pole(f.x, f.z, f.y, [q.dz * side, -q.dx * side]); }
    }
  }
  /** Short white posts along the right edge. */
  function edges(h: High) {
    for (let s = 12; s < h.l.len; s += h.ramp ? 24 : 48) { const f = foot(h, s, 1, 2.2, 3); if (f && f.o > halfAt(h.l, s) + 0.5 && !walled.has(id(f.x, f.z, 4))) mark(f.x, f.y + 0.5, f.z, f, 0.1, 1.05, LOOK.post, 0xe9ebe6); }
  }
  /** Where a road has left another one: something soft on the paved wedge between them for whoever drives into it, and the sign of the exit behind. */
  function gore(h: High) {
    const { l } = h, list = l.lay?.gore ?? [], on = (x: number, z: number, y: number) => (h.deck ? near(x, z, -0.4).some((r) => r.b.y && Math.abs(r.y - y) < 0.8) : true);
    for (let i = 1; i < list.length; i++) {
      const [s, side, gap] = list[i], [t, , less] = list[i - 1], q = spot(l, s), y = h.y(s);
      // The first place with room enough. Where a ramp joins, the wedge grows narrower along the road, and nobody has to choose.
      if (s <= t || s - t > 9 || gap <= less || gap < 3) continue;
      const { a, b } = lanes(h, s), p = spot(l, s, (side < 0 ? a : b) + (side * gap) / 2), low = h.deck ? y : g.height(p.x, p.z);
      if (!inside(p.x, p.z) || !on(p.x, p.z, y) || !open(p.x, p.z, y - 2, y + 4, 0.7) || soft.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 40)) continue;
      soft.push([p.x, p.z]);
      box(deck, p.x + q.dx * 2.4, low - 0.1, p.z + q.dz * 2.4, q.dx, q.dz, 4.4, 0.62, 0.85, 0x8d918c); box(deck, p.x, low - 0.1, p.z, q.dx, q.dz, 0.5, 0.86, 1.05, 0x24272a);
      mark(p.x - q.dx * 0.3, low + 0.45, p.z - q.dz * 0.3, q, 0.84, 0.96, LOOK.stripes, YELLOW, BLACK);
      firm({ ...p, y: low }, 0.5);
      for (let d = 9; h.ramp && s + d < l.len && d < 40; d += 4) {
        const e = spot(l, s + d), up = h.y(s + d), own = lanes(h, s + d), edge = side < 0 ? -own.a : own.b, next = near(e.x, e.z, 14).filter((r) => r.b.of !== l && r.b.high && Math.abs(r.y - up) < 1.6 && r.b.dx * e.dx + r.b.dz * e.dz > 0.75 && ((r.b.az - e.z) * e.dx - (r.b.ax - e.x) * e.dz) * side > 0).sort((a, b) => a.lane - b.lane)[0];
        if (!next || next.lane - edge < 3.4) continue;
        const m = spot(l, s + d, side * (edge + Math.min(4, (next.lane - edge) / 2))), foot = h.deck ? up : g.height(m.x, m.z);
        if (!inside(m.x, m.z) || !on(m.x, m.z, up) || !open(m.x, m.z, up - 2, up + 4, 1.4) || covered(m.x, m.z, up, 5, 1)) continue;
        exitSign(m, foot, exits.find((e) => { const [x, z] = start(h); return Math.hypot(e.x - x, e.z - z) < 20; })?.ref ?? said(h)?.exit, side);
        break;
      }
      return;
    }
  }
  /** EXIT, its number and the way it goes. */
  function exitSign(p: Spot, y: number, no: string | undefined, side: number) {
    const rows: [string, number][] = [['EXIT', 0.6], ...(no ? [[no, 0.65] as [string, number]] : []), [side > 0 ? LEFT : RIGHT, 0.7]], tall = rows.reduce((t, r) => t + r[1], 0);
    for (const o of [-0.55, 0.55]) box(deck, p.x - p.dz * o, y - 0.2, p.z + p.dx * o, p.dx, p.dz, 0.09, 0.09, 2.5, GREY);
    box(deck, p.x - p.dx * 0.1, y + 2.1, p.z - p.dz * 0.1, -p.dz, p.dx, 1.9, 0.06, tall, BACK, PLAIN, GREEN);
    let top = y + 2.1 + tall; rows.forEach(([t, r], i) => { mark(p.x - p.dx * 0.24, top - r / 2, p.z - p.dz * 0.24, p, 1.9, r, LOOK.row + (i ? 0 : 1) + (i === rows.length - 1 ? 2 : 0), GREEN, INK, t); top -= r; });
    firm({ ...p, y }, 0.6);
  }
  /** A light on both sides of a ramp, and the line before which one waits. */
  function meters() {
    for (let i = 0; i < METERS.length; i += 2) {
      const [x, z] = point(METERS[i], METERS[i + 1]), on = inside(x, z) && near(x, z, 12).filter((r) => r.b.high?.ramp).sort((a, b) => a.c - b.c)[0];
      if (!on) continue;
      const h = on.b.high!, { l } = h, q = spot(l, on.s), { a: lo, b: hi } = lanes(h, on.s), y = h.y(on.s) + 0.03, c = [[lo, -0.25], [lo, 0.25], [hi, 0.25], [hi, -0.25]].flatMap(([o, d]) => [q.x - q.dz * o + q.dx * d, q.z + q.dx * o + q.dz * d]);
      if (h.deck) face(deck, c[0], y, c[1], c[2], y, c[3], c[4], y, c[5], c[6], y, c[7], 0, 1, 0, 0, 0.5, 0, 0, hi - lo, hi - lo, WHITE, PLAIN); else g.drape(use, c, WHITE, PAINT, 0.1);
      for (const side of [-1, 1]) {
        const f = foot(h, clamp(on.s + 2.5, 0, l.len), side, 3.5, 5), front = 0.3;
        if (!f) continue;
        box(deck, f.x, f.y - 0.2, f.z, q.dx, q.dz, 0.12, 0.12, 3.5, GREY); box(deck, f.x - q.dx * 0.16, f.y + 2.5, f.z - q.dz * 0.16, q.dx, q.dz, 0.2, 0.34, 0.8, BLACK);
        mark(f.x - q.dx * front, f.y + 2.7, f.z - q.dz * front, q, 0.2, 0.2, LOOK.glass, 0x2fd07a); mark(f.x - q.dx * front, f.y + 3.08, f.z - q.dz * front, q, 0.2, 0.2, LOOK.plain, 0x3a0d0a); firm(f, 0.1);
      }
    }
  }
  function miles() {
    for (const [first, at] of MILES) for (let i = 0; i < at.length; i += 2) {
      const [x, z] = point(at[i], at[i + 1]), seen: Bit[] = [];
      if (!inside(x, z)) continue;
      // One for each way.
      for (const r of near(x, z, 22).filter((r) => r.b.high && !r.b.high.ramp).sort((a, b) => a.d - b.d)) {
        const f = !seen.some((b) => b.dx * r.b.dx + b.dz * r.b.dz > 0) && foot(r.b.high!, r.s, 1, 3, 3);
        if (!f) continue;
        seen.push(r.b); box(deck, f.x, f.y - 0.2, f.z, f.dx, f.dz, 0.07, 0.07, 2.3, GREY);
        for (const [t, up, tall] of [['MILE', 1.98, 0.3], [String(first + i / 2), 1.6, 0.46]] as const) mark(f.x - f.dx * 0.1, f.y + up, f.z - f.dz * 0.1, f, 0.8, tall, LOOK.row + (t === 'MILE' ? 1 : 2), GREEN, INK, t);
      }
    }
  }

  /** Beside homes a wall against the noise, and in a cut one that holds the hill, right behind the shoulder; none between two roads that lie level. */
  function walls(h: High, side: number, noise: boolean) {
    const { l } = h, D = noise ? 3.66 : 4, run: { x: number; z: number; y: number; h: number; dx: number; dz: number }[] = [];
    const end = () => {
      if (run.length > (noise ? 10 : 6)) for (let i = 1; i < run.length; i++) {
        const a = run[i - 1], b = run[i], n = [-a.dz * side, a.dx * side], ivy = hash(seed + Math.floor(i / 11), Math.round(l.len) + side) < (noise ? 0.3 : 0.6), kind = ivy ? GROWN : STAND, top = Math.max(a.y + a.h, b.y + b.h), rgb = noise ? 0xa39d8d : WALL, X = n[0] * 0.15, Z = n[1] * 0.15;
        for (const [e, o] of [[-1, 0], [1, 0.3]]) face(deck, a.x + n[0] * o, a.y - 0.6, a.z + n[1] * o, b.x + n[0] * o, b.y - 0.6, b.z + n[1] * o, b.x + n[0] * o, top, b.z + n[1] * o, a.x + n[0] * o, top, a.z + n[1] * o, n[0] * e, 0, n[1] * e, i * D, i * D + D, -0.6, -0.6, top - b.y, top - a.y, rgb, kind);
        face(deck, a.x, top, a.z, b.x, top, b.z, b.x + n[0] * 0.3, top, b.z + n[1] * 0.3, a.x + n[0] * 0.3, top, a.z + n[1] * 0.3, 0, 1, 0, i * D, i * D + D, 0, 0, 0.3, 0.3, rgb, CAST);
        // A post between two panels. Above a cut a fence keeps people from the edge.
        if (noise || !(i % 3)) box(deck, a.x + n[0] * 0.12, a.y - 0.6, a.z + n[1] * 0.12, a.dx, a.dz, 0.36, 0.5, top - a.y + (noise ? 0.72 : 0.6), 0x9b9a8f, STAND);
        if (!noise && a.h > 3) face(roof, a.x + X, top, a.z + Z, b.x + X, top, b.z + Z, b.x + X, top + 1.97, b.z + Z, a.x + X, top + 1.97, a.z + Z, -n[0], 0, -n[1], i * D, i * D + D, 0, 0, 1.97, 1.97, GREY, MESH);
        solid.push(a.x, a.z, b.x, b.z); walled.add(id(a.x, a.z, 4)).add(id((a.x + b.x) / 2, (a.z + b.z) / 2, 4));
      }
      run.length = 0;
    };
    for (let s = 2; s < l.len - 2; s += D) {
      const off = halfAt(l, s) + (noise ? 4.4 : 2.6), q = spot(l, s, side * off), far = (o: number) => spot(l, s, side * (off + o)), y = g.height(q.x, q.z), road = h.y(s);
      let tall = 0;
      if (inside(q.x, q.z) && spans.over(q.x, q.z, 1) > y + 9 && clear(q.x, q.z, y - 4, y + 9, 2.2) && ![0.4, 1].some((o) => { const p = far(o); return mask.at(p.x, p.z) & (ROAD | HOUSE | WATER); })) {
        const in_ = far(-1.8);
        if (!noise) { const rise = Math.max(...[3, 6, 9].map((o) => { const p = far(o); return g.height(p.x, p.z); })) - road, even = [2, 5, 8].some((o) => { const p = far(o); return near(p.x, p.z, 0).some((r) => r.b.high && Math.abs(r.y - road) < 1.8); }); if (rise > 1.8 && !even) tall = Math.min(8, Math.ceil((rise - (y - road) + 0.7) / 0.6) * 0.6); }
        // Not where another highway lies beyond it.
        else if (!walled.has(id(in_.x, in_.z, 4))) { let homes = false, shut = false; for (const o of [6, 12, 20, 28, 38]) { const p = far(o); shut ||= near(p.x, p.z, 2).some((r) => r.b.high); homes ||= [-14, 0, 14].some((t) => { const p = spot(l, clamp(s + t, 0, l.len), side * (off + o)); return mask.at(p.x, p.z) & HOUSE; }); } if (homes && !shut) tall = 4.2; }
      }
      if (tall > 1) run.push({ x: q.x, z: q.z, y, h: tall, dx: q.dx, dz: q.dz }); else end();
    }
    end();
  }

  /** Where a highway goes below ground: a frame of concrete around the dark, with a planter on top, and lamps that lead into it. */
  function mouth({ x, z, dx, dz, half }: Mouth) {
    if (!inside(x, z)) return;
    const own = near(x, z, 0).filter((r) => r.b.high && Math.abs(r.b.dx * dx + r.b.dz * dz) > 0.9 && r.c < 5).sort((a, b) => a.c - b.c)[0];
    if (own) ({ x, z } = spot(own.b.of, own.s));
    const y = g.height(x, z), full = (own ? halfAt(own.b.of, own.s) : half) + 0.9, px = -dz, pz = dx, at = (o: number, d: number): [number, number] => [x + px * o + dx * d, z + pz * o + dz * d], H = 5.6;
    // Not across a freeway beside it that stays outside, and only as deep as there is no street above.
    const [lo, hi] = [-1, 1].map((e) => { let o = full; while (o > 0 && [1.4, 6, 11].some((d) => near(...at(o * e, d), 1).some((r) => r.b.high && r.lane < 1 && Math.abs(r.y - y) < 3))) o -= 0.5; return o * e; }), w = (hi - lo) / 2, m = (lo + hi) / 2;
    let deep = 11;
    for (let o = lo; o <= hi; o += 2) for (let d = 0; d < deep; d++) for (const r of near(...at(o, d), 0.6)) if (!r.b.high && r.y < y + H + 2) deep = Math.min(deep, r.b.rank && !r.b.y ? d : Math.max(d, 4));
    if (hi < 1.8 || lo > -1.8 || deep < 2) return;
    const mid = (deep - 1) / 2;
    for (const e of [-1, 1]) { const [ax, az] = at(m + (w + 0.45) * e, mid); box(deck, ax, y - 1, az, dx, dz, deep + 1, 0.9, H + 1, WALL, GROWN); }
    { const [ax, az] = at(m, mid); box(deck, ax, y + H, az, dx, dz, deep + 1, w * 2 + 1.8, 1.7, WALL, CAST); box(deck, ax, y + H + 1.7, az, dx, dz, deep, w * 2 + 1.2, 0.5, 0x4c5a33, PLAIN); }
    { const [ax, az] = at(lo, 1.4), [bx, bz] = at(hi, 1.4); face(deck, ax, y - 0.5, az, bx, y - 0.5, bz, bx, y + H, bz, ax, y + H, az, -dx, 0, -dz, 0, w * 2, 0, 0, H, H, 0x0b0b0a, PLAIN); solid.push(ax, az, bx, bz); }
    // Closed behind, for whoever stands in the park above.
    { const [ax, az] = at(hi, deep - 0.1), [bx, bz] = at(lo, deep - 0.1); face(deck, ax, y - 0.5, az, bx, y - 0.5, bz, bx, y + H, bz, ax, y + H, az, dx, 0, dz, 0, w * 2, 0, 0, H, H, WALL, GROWN); }
    // They grow smaller toward the middle, so that the dark seems deep.
    for (const far of [1.6, 2.4, 3.6, 5.5]) for (const e of [-1, 1]) { const [ax, az] = at(m + (e * w * 1.3) / far, 1.25); mark(ax, y + 2.4 + (H - 2.7) / far, az, { x, z, dx, dz }, 0.9 / far, 0.3 / far, LOOK.glass, 0xff9a3c); }
  }

  /** Parked cars, their bays and wire fences below the decks, where the ground is level and nothing else is there. */
  function shade() {
    const full = new Set<number>(), piers = new Set<number>(), bad = HOUSE | WATER | ROAD | WOOD;
    // The mask can miss the edge of a narrowed street. For surveyed widths
    // check the full bay with three discs that meet along both long sides.
    const surveyed = lines.some(l => l.section), pad = Math.hypot(BAY / 2, 1.25);
    for (let i = 0; i < spans.posts.length; i += 4) for (const a of [-1.6, 0, 1.6]) for (const b of [-1.6, 0, 1.6]) piers.add(id(spans.posts[i] + a, spans.posts[i + 1] + b, 1.6));
    const line = (ax: number, az: number, bx: number, bz: number) => { const l = Math.hypot(bx - ax, bz - az), X = (-(bz - az) / l) * 0.05, Z = ((bx - ax) / l) * 0.05; g.drape(use, [ax + X, az + Z, ax - X, az - Z, bx - X, bz - Z, bx + X, bz + Z], WHITE, PAINT, 0.02); };
    const rough = (x: number, z: number) => hash(seed + 9, Math.floor(x / 90) * 977 + Math.floor(z / 90)) < 0.3;
    all.forEach(({ l, y, deck: up, ramp }, n) => {
      if (!up || ramp) return;
      // The photo shows the deck, not what lies below it: bare earth on slopes, and gravel along some stretches.
      for (let s = 0; s < l.len; s += 14) {
        const e = Math.min(l.len, s + 14), w = halfAt(l, s) + 4, [a, b, c, d] = [spot(l, s, -w), spot(l, e, -w), spot(l, e, w), spot(l, s, w)], hs = [a, b, c, d].map((p) => g.height(p.x, p.z)), steep = Math.max(Math.abs(hs[0] - hs[3]) / (w * 2), Math.abs(hs[0] - hs[1]) / 14) > 0.07;
        if ((steep || rough(a.x, a.z)) && y(s) - hs[0] > 2.5) g.drape(use, [a.x, a.z, b.x, b.z, c.x, c.z, d.x, d.z], steep ? 0x6e6552 : 0x7d7a70, steep ? DIRT : GRAVEL, 0.03, undefined, true);
      }
      for (const side of [-1, 1]) {
        const at = (s: number, o: number) => spot(l, s, side * (Math.max(2.9, halfAt(l, s) - 3.2) + o));
        let first = true;
        for (let s = 3; s + BAY < l.len - 2; s += BAY) {
          const q = at(s + BAY / 2, 0), h = g.height(q.x, q.z), a = at(s + BAY / 2, -2.5), b = at(s + BAY / 2, 2.5);
          const open = hash(seed + n * 3 + side, Math.floor(s / 38)) < 0.62 && inside(q.x, q.z) && !rough(q.x, q.z) && y(s) - h > 4.2 && [q, a, b].every((p) => !(mask.at(p.x, p.z) & bad) && !full.has(id(p.x, p.z, 2.2))) && !piers.has(id(q.x, q.z, 1.6)) && !piers.has(id(a.x, a.z, 1.6)) && !piers.has(id(b.x, b.z, 1.6)) && Math.abs(g.height(a.x, a.z) - g.height(b.x, b.z)) < 0.5 && Math.abs(g.height(at(s, 0).x, at(s, 0).z) - g.height(at(s + BAY, 0).x, at(s + BAY, 0).z)) < 0.3;
          if (!open || site.walks.bay(q) || (surveyed && [q, a, b].some(p => near(p.x, p.z, pad).some(r => !r.b.y && r.b.of.section)))) { first = true; continue; }
          for (const p of [q, a, b]) full.add(id(p.x, p.z, 2.2));
          for (const e of first ? [0, BAY] : [BAY]) {
            const c = at(s + e, -2.5), d = at(s + e, 2.5);
            if (!site.walks.stripe(c.x, c.z, d.x, d.z)) line(c.x, c.z, d.x, d.z);
          }
          first = false;
          const r = hash(seed + n, Math.round(s * 10) + side);
          if (r > 0.6) continue;
          const nose = r < 0.42 ? 1 : -1, dx = -q.dz * side * nose, dz = q.dx * side * nose, S = Math.sin(yawOf(dx, dz)), C_ = -Math.cos(yawOf(dx, dz));
          props.cars.push(q.x + x0, h + 0.01, q.z + z0, yawOf(dx, dz) + (r - 0.3) * 0.08, Math.atan2(g.height(q.x + S * 1.4, q.z + C_ * 1.4) - g.height(q.x - S * 1.4, q.z - C_ * 1.4), 2.8), hash(seed + n * 7, Math.round(s) * 2 + side), Math.atan2(g.height(q.x - C_ * 0.8, q.z + S * 0.8) - g.height(q.x + C_ * 0.8, q.z - S * 0.8), 1.6));
        }
      }
    });
    // On a street that crosses above a viaduct stands a fence that keeps things from being thrown down. Above roads on the ground spans.ts has set one.
    for (const r of rims) if (r.rank > 0 && r.rank < 6 && r.tall > 4 && inside(r.ax, r.az) && near((r.ax + r.bx) / 2 + r.nx * 2, (r.az + r.bz) / 2 + r.nz * 2, 0).some((q) => q.b.high?.deck && r.ay - q.y > 3.5)) face(roof, r.ax, r.ay + 0.78, r.az, r.bx, r.by + 0.78, r.bz, r.bx, r.by + 2.75, r.bz, r.ax, r.ay + 2.75, r.az, r.nx, 0, r.nz, r.s, r.s + Math.hypot(r.bx - r.ax, r.bz - r.az), 0, 0, 1.97, 1.97, GREY, MESH);
    // A fence below the edge of the deck, along some stretches and never across a street.
    for (const r of rims) if (high(r.rank) && r.tall > 4) {
      const len = Math.hypot(r.bx - r.ax, r.bz - r.az), n = Math.max(1, Math.round(len / 3));
      for (let i = 0; i < n; i++) {
        const ax = r.ax + ((r.bx - r.ax) * i) / n, az = r.az + ((r.bz - r.az) * i) / n, bx = r.ax + ((r.bx - r.ax) * (i + 1)) / n, bz = r.az + ((r.bz - r.az) * (i + 1)) / n;
        if (hash(seed + 5, Math.floor(ax / 70) * 977 + Math.floor(az / 70)) > 0.45 || !inside(ax, az) || !inside(bx, bz) || [[ax, az], [bx, bz], [(ax + bx) / 2, (az + bz) / 2]].some(([x, z]) => mask.at(x, z) & (HOUSE | WATER | ROAD) || near(x, z, 0.5).some((q) => !q.b.y && q.b.rank) || spans.over(x + r.nx * 3, z + r.nz * 3, 0) < g.height(x, z) + 3)) continue;
        const u = r.s + (len * i) / n, ya = g.height(ax, az), yb = g.height(bx, bz);
        face(roof, ax, ya, az, bx, yb, bz, bx, yb + 1.97, bz, ax, ya + 1.97, az, r.nx, 0, r.nz, u, u + len / n, 0, 0, 1.97, 1.97, GREY, MESH); solid.push(ax, az, bx, bz);
      }
    }
  }
}
