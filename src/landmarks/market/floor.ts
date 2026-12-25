import { type Bed, type Floor, holds, type Kerb, type Slab, type Way } from '../../shared/floor';
import { RISE } from '../../shared/types';
import { COURSES, KERBSTONE, PAINT, PLAIN, SETTS, SLABS, turned, within } from '../../worker/geom';
import type { P2 } from '../kit';
import { arcade, grade } from '../pikeplace';

// All the ground around the pig, in one drawing: Pike Street from First Avenue down, the bend, Pike Place as far as the last stall, the walks along them and the way into Post Alley.
// The map lays nothing here. Pike Street runs along z with x across it, as in the plans of the city; along Pike Place the arcade's own frame is used, through `m`.
// Real life has Post Alley at the foot of a ramp four metres deep. The hills of the game have no such hole, so its setts lie level with the street.

const BRICK = 0x7f5243, PAVE = 0xa9a69f, KERB = 0xc4c1b8, RED = 0xb0665e, STONE = 0x84867f, PLATE = 0xb8923c, WHITE = 0xe9e8e2;
const { road: LOW, walk: HIGH } = RISE, TOP = HIGH + 0.018, WIDE = 0.17, BAND = 0.56;
const m = (x: number, z: number): P2 => arcade.at(x, z), back = ([x, z]: P2): P2 => [x * 0.96126 - z * 0.27564, z * 0.96126 + x * 0.27564];
/** The kerbs of Pike Place, a hand wider than the lanes of the map, so that its lamps, bins and parked cars stand where they should. */
export const near = (x: number) => -5.68 + 0.00615 * (3.1 - x), far = (x: number) => -12.83 + 0.0073 * (3.1 - x);
const WEST = -3.1, EAST = 4.05, FIRST = -47.67, /** As far along First Avenue. */ SIDE = -14.5, END = -114, HALL = -110;
/** Where the tiles of the hall begin: behind the fronts of the stalls, and at the entrance along the line of its posts. */
export const front = (x: number) => x < -7 ? -1.9 : (0.27564 * x - 0.6) / 0.96126;
/** And where they end, at the wall. */
export const wall = (x: number) => 6.7 + 0.345 * Math.max(0, x + 5.6);

const line = (x: number, z: number, dx: number, dz: number, u = 0): Way => ({ x, z, dx, dz, u });
/** Slabs and setts along Pike Place, and along Pike Street. */
const alongPlace = (x: number, z: number): Way => { const [a, b] = m(x, z); return line(a, b, 0.96126, -0.27564); }, alongStreet = (x: number, z: number) => line(x, z, 0, -1);

interface Arc { x: number; z: number; r: number; /** Half way along it. */ at: number; /** The roadway lies around its middle. */ round: boolean }
/** A kerb as a way with the roadway to its right. */
interface Path { p: P2[]; up: number[]; arc: (Arc | null)[] }
const less = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]], size = (a: P2) => Math.hypot(a[0], a[1]);
/** Rounds the corners of a way: x, z and the radius of each. */
function path(corners: [number, number, number][]): Path {
  const out: Path = { p: [], up: [], arc: [] }, add = (p: P2, arc: Arc | null) => { out.p.push(p); out.up.push(TOP); if (out.p.length > 1) out.arc.push(arc); };
  corners.forEach(([x, z, r], i) => {
    if (!r) return add([x, z], null);
    const a = less([corners[i - 1][0], corners[i - 1][1]], [x, z]), b = less([corners[i + 1][0], corners[i + 1][1]], [x, z]), A = size(a), B = size(b), u: P2 = [a[0] / A, a[1] / A], v: P2 = [b[0] / B, b[1] / B];
    const cos = u[0] * v[0] + u[1] * v[1], t = r * Math.sqrt((1 + cos) / (1 - cos)), h = r / Math.sqrt((1 - cos) / 2) / Math.hypot(u[0] + v[0], u[1] + v[1]), c: P2 = [x + (u[0] + v[0]) * h, z + (u[1] + v[1]) * h];
    const from = Math.atan2(z + u[1] * t - c[1], x + u[0] * t - c[0]), to = Math.atan2(z + v[1] * t - c[1], x + v[0] * t - c[0]), turn = Math.atan2(Math.sin(to - from), Math.cos(to - from)), n = Math.ceil(Math.abs(turn) * Math.max(r, 2) / 0.45);
    for (let k = 0; k <= n; k++) add([c[0] + Math.cos(from + turn * k / n) * r, c[1] + Math.sin(from + turn * k / n) * r], k ? { x: c[0], z: c[1], r, at: from + turn / 2, round: turn > 0 } : null);
  });
  return out;
}
/** To the right of each point, long enough that the pieces on both sides meet in one line. */
function across({ p }: Path): P2[] {
  const side = (i: number): P2 => { const d = less(p[i + 1], p[i]), l = size(d) || 1; return [-d[1] / l, d[0] / l]; };
  return p.map((_, i) => { const a = side(Math.max(0, i - 1)), b = side(Math.min(p.length - 2, i)), k = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / k, (a[1] + b[1]) / k]; });
}
const beside = (p: P2, n: P2, d: number): P2 => [p[0] + n[0] * d, p[1] + n[1] * d], mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Lowers the kerb for wheels at a place on a straight stretch, and slopes the walk behind it down to the street. */
function ramp(w: Path, x: number, z: number, half: number, wing: number, plate = true): Slab[] {
  let at = 0, best = Infinity, s = 0;
  for (let i = 0; i + 1 < w.p.length; i++) {
    const d = less(w.p[i + 1], w.p[i]), l = size(d), t = ((x - w.p[i][0]) * d[0] + (z - w.p[i][1]) * d[1]) / l, off = Math.hypot(w.p[i][0] + d[0] * t / l - x, w.p[i][1] + d[1] * t / l - z);
    if (t - half - wing > 0 && t + half + wing < l && off < best) { best = off; at = i; s = t; }
  }
  const a = w.p[at], d = less(w.p[at + 1], a), l = size(d), u: P2 = [d[0] / l, d[1] / l], n: P2 = [-u[1], u[0]], low = LOW + 0.015, deep = 1.35;
  const pt = (t: number, o: number): P2 => [a[0] + u[0] * (s + t) - n[0] * o, a[1] + u[1] * (s + t) - n[1] * o], cuts = [-half - wing, -half, half, half + wing];
  w.p.splice(at + 1, 0, ...cuts.map((t) => pt(t, 0))); w.up.splice(at + 1, 0, TOP, low, low, TOP); w.arc.splice(at, 0, null, null, null, null);
  const f = line(...pt(-half, WIDE), ...u), go = (o: number) => mix(low, HIGH, (o - WIDE) / (deep - WIDE)), out: Slab[] = [];
  if (plate) out.push({ p: [pt(0.1 - half, 0.27), pt(half - 0.1, 0.27), pt(half - 0.1, 0.87), pt(0.1 - half, 0.87)].flat(), rgb: PLATE, kind: PLAIN, f, up: [0.27, 0.27, 0.87, 0.87].map(go) });
  out.push({ p: [pt(-half, WIDE), pt(half, WIDE), pt(half, deep), pt(-half, deep)].flat(), rgb: PAVE, kind: PLAIN, f, up: [low, low, HIGH, HIGH] });
  for (const e of [-1, 1]) out.push({ p: [pt(e * (half + wing), WIDE), pt(e * half, WIDE), pt(e * half, deep)].flat(), rgb: PAVE, kind: PLAIN, f, up: [HIGH, low, HIGH] });
  return out;
}
/** The stones on top of a kerb, their faces, and beside it the rows of brick that run along every kerb of Pike Street and Pike Place. */
function edge(w: Path, band: (p: P2) => boolean, red: (p: P2) => boolean): { slabs: Slab[]; kerbs: Kerb[] } {
  const n = across(w), stones: Slab[] = [], rows: Slab[] = [], kerbs: Kerb[] = [];
  for (let i = 0, u = 0; i + 1 < w.p.length; i++) {
    const a = w.p[i], b = w.p[i + 1], d = less(b, a), l = size(d), mid: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], arc = w.arc[i], quad = (o: number) => [a, b, beside(b, n[i + 1], o), beside(a, n[i], o)].flat();
    if (l < 1e-3) continue;
    const rgb = red(mid) ? RED : KERB;
    stones.push({ p: quad(-WIDE), rgb, kind: KERBSTONE, f: line(...a, d[0] / l, d[1] / l, u), up: [w.up[i], w.up[i + 1], w.up[i + 1], w.up[i]] });
    // Its back stands a little above the walk.
    kerbs.push({ p: [...a, ...b], up: [w.up[i], w.up[i + 1]], rgb }, { p: [...beside(b, n[i + 1], -WIDE), ...beside(a, n[i], -WIDE)], up: [w.up[i + 1], w.up[i]], rgb });
    if (band(mid)) rows.push({ p: quad(BAND), rgb: BRICK, kind: COURSES, up: LOW, clear: mid[0] < -7, f: arc ? { x: arc.x, z: arc.z, dx: Math.cos(arc.at), dz: Math.sin(arc.at), r: arc.r, edge: arc.round ? -1 : 1 } : line(...a, -d[1] / l, d[0] / l) });
    u += l;
  }
  return { slabs: [...stones, ...rows], kerbs };
}
const box = (x0: number, z0: number, x1: number, z1: number) => [x0, z0, x1, z0, x1, z1, x0, z1];
/** Along Pike Place kerbs and walks are laid in pieces of two metres, because the ground bends there. */
const stops = [END - 0.14, END + 2, HALL]; for (let x = HALL; x < -8.1; stops.push(x)) x = Math.min(x + 2, ...[-103, -73, -34, -15, -8].filter((v) => v > x + 0.01));

function draw(): Floor {
  // The corners where the lines of the kerbs would meet.
  const meet = (x: number, z: (x: number) => number): P2 => { let l = 0; for (let i = 0; i < 9; i++) l = (x - z(l) * 0.27564) / 0.96126; return m(l, z(l)); };
  const inner = meet(WEST, far), outer = meet(EAST, near);
  // They reach a hand under the kerbs of the map, which stop a little before this ground.
  const past = 0.14, along = (z: (x: number) => number) => stops.filter((x) => x < -20).map((x): [number, number, number] => [...m(x, z(Math.max(END, x))), 0]), north = path([...along(far), [...inner, 3.5], [WEST, FIRST, 2.5], [SIDE - past, FIRST - 0.03, 0]]);
  const south = path([[16.6 + past, FIRST + 0.04, 0], [EAST, FIRST, 2.5], [...outer, 5], ...along(near).reverse()]);
  // Post Alley: the kerb of the walk along Pike Street, and that of the narrow one along the Economy Market.
  const alley = path([[16.4, 0.2, 0], [12.5, 0.2, 1.5], [12.5, -40.5, 0], [12.5, -42.65, 0]]), shops = path([[15.2, -42.65, 0], [15.2, -40.5, 0], [15.2, -5.5, 1.1], [16.35, -5.5, 0]]);
  alley.up[alley.up.length - 1] = shops.up[0] = HIGH + 0.002;
  const zebra = -43.95, sloped = [...ramp(north, WEST, zebra, 0.75, 0.4), ...ramp(south, EAST, zebra, 0.75, 0.4), ...ramp(north, ...m(-7.2, far(-7.2)), 0.7, 0.5), ...ramp(south, ...m(-5.2, near(-5.2)), 0.7, 0.5), ...ramp(alley, 12.5, -3.1, 1.1, 0.5, false)];
  const pike = ([, z]: P2) => z > FIRST + 0.45, edges = [edge(north, pike, () => false), edge(south, pike, (p) => back(p)[0] > -3.9 && p[1] > -17 && p[0] < EAST + 1), edge(alley, () => false, () => false), edge(shops, () => false, () => false)];
  const slabs: Slab[] = [...edges.flatMap((e) => e.slabs), ...sloped], own: number[][] = [];
  const pave = (p: number[], f: Way, up = HIGH) => slabs.push({ p, rgb: PAVE, kind: SLABS, f, up });

  // Around the Corner Market. The two walks meet on the line from the kerb to the corner of the house.
  const house: P2 = [-12, -15.1], bend = north.p.findIndex((_, i) => north.arc[i]?.r === 3.5) + Math.round(north.arc.filter((a) => a?.r === 3.5).length / 2), a = m(-37, far(-37)), first = north.p.findIndex((p) => back(p)[0] > -37);
  pave([a, ...north.p.slice(first, bend + 1), house, m(-37, -18.2)].flat(), alongPlace(-8, far(-8) - WIDE));
  // Farther along Pike Place it reaches the shops as well. Between the two houses there it slopes down to the alley.
  const mouth = -65.4, step = m(mouth, -17.95), end = m(-59.57, -23.5), upper = [m(-58.5, -22.4), m(-64.33, -16.85)];
  const rim = (x: number) => m(x, far(x) - WIDE), fronts = [[rim(-42.6), rim(-37), m(-37, -18.2), m(-42.6, -18.6)], [rim(mouth), rim(-42.6), m(-42.6, -18.6), end, step], [rim(END), rim(mouth), step, m(END, -17.45)]].map((p) => p.flat());
  slabs.push({ p: [step, end, ...upper].flat(), rgb: PAVE, kind: SLABS, f: alongPlace(-8, far(-8) - WIDE), up: [RISE.foot, RISE.foot, HIGH, HIGH] });
  slabs.push({ p: [step, upper[1], m(-66.9, -17.85)].flat(), rgb: PAVE, kind: SLABS, f: alongPlace(-8, far(-8) - WIDE), up: [RISE.foot, HIGH, HIGH] });
  for (const p of fronts) pave(p, alongPlace(-8, far(-8) - WIDE));
  for (const p of [[house, ...north.p.slice(bend, -1), [-12.3, FIRST - 0.03]].flat(), box(SIDE, FIRST - 0.03, -12.2, -38.9)]) pave(p, alongStreet(WEST - WIDE, -20));

  // And the corner across the street, as far as the alley. The rest of it follows below, around the setts.
  pave([[12.5, FIRST + 0.03], ...south.p.filter((p) => p[1] < -11 && p[0] < 12.5), [EAST, -11], [12.5, -11]].flat(), alongStreet(EAST + WIDE, -20));

  // The roadway. The rows lie across it, and in the bend they turn like a fan around a point in the Corner Market.
  const bricks = (p: number[], f: Way, clear = false) => slabs.push({ p, rgb: BRICK, kind: COURSES, f, up: LOW, clear });
  const R = 14, mid = m(-7.4, -23.2), top = mid[1], turn = 1.2915, high = (EAST + WEST) / 2;
  slabs.push({ p: box(-5.7, FIRST - 0.03, 6.65, FIRST + 0.32), rgb: KERB, kind: KERBSTONE, f: line(-5.7, FIRST, 1, 0), up: LOW + 0.002 });
  bricks(box(-5.7, FIRST + 0.3, 6.7, -45), line(high, top, 0, -1, R * turn)); bricks(box(WEST, -45, EAST, top), line(high, top, 0, -1, R * turn));
  for (let x = -2.4; x < 3.4; x += 1.1) slabs.push({ p: box(x, -45.35, x + 0.55, -42.55), rgb: WHITE, kind: PAINT, f: line(x, -45.35, 0, 1), up: LOW + 0.012 });
  const hull = turned([m(-7.4, near(-7.4)), ...south.p.filter((p) => p[1] > top && back(p)[0] > -7.4).reverse(), [EAST, top] as P2, [WEST, top] as P2, m(-7.4, far(-7.4))].flat()), A = Math.atan2(m(-7.4, -9)[1] - mid[1], m(-7.4, -9)[0] - mid[0]), N = 20;
  for (let i = 0; i < N; i++) {
    const at = (k: number) => [mid[0] + 40 * Math.cos(A - turn * k / N), mid[1] + 40 * Math.sin(A - turn * k / N)], p = within(hull, turned([...mid, ...at(i), ...at(i + 1)]));
    if (p.length > 5) bricks(p, { x: mid[0], z: mid[1], dx: Math.cos(A), dz: Math.sin(A), r: -R }, true);
  }
  const place = m(-7.4, (near(-7.4) + far(-7.4)) / 2);
  bricks([m(END, near(END)), m(-7.4, near(-7.4)), m(-7.4, far(-7.4)), m(END, far(END))].flat(), line(...place, 0.96126, -0.27564), true);

  // The alley: grey setts from the walk of First Avenue down to the gate, a doorstep, and on under the market.
  pave([...shops.p, [16.6, -5.5], [16.6, -42.65]].flat(), alongStreet(15.2 + WIDE, -20));
  const setts = (p: number[], f: Way, up: number | number[] = LOW) => slabs.push({ p, rgb: STONE, kind: SETTS, f, up }), down = line(13.85, -20, 0, 1), gate = alley.p.filter((p) => p[0] < 14.05 && p[1] > -2);
  setts([12.5, -42.65, 15.2, -42.65, 15.2, -40.5, 12.5, -40.5], down, [HIGH, HIGH, LOW, LOW]);
  slabs.push({ p: box(15.85, -5.5, 16.15, 0.25), rgb: KERB, kind: KERBSTONE, f: line(16, -5.4, 0, 1), up: LOW + 0.002 });
  setts(box(12.5, -40.5, 15.9, -5.5), down); setts([15.9, 0.2, ...gate.flat(), 12.5, -5.5, 15.9, -5.5], down); setts(box(16.1, -5.5, 54, 0.25), line(16, -2.6, 1, 0));

  // The tiles of the hall, which it draws itself. Under them lies a rough floor, for the moments when it is not there.
  for (const [x0, x1] of [[HALL, -108.25], [-108.25, -106.5], [-106.5, -104.75], [-104.75, -103], [-103, -73], [-73, -34], [-34, -15], [-15, -7], [-7, -5.6], [-5.6, -5], [-5, 6]]) {
    const e = x0 < -5 ? 1e-6 : 0, xs = [x0, x1 - e, x1 - e, x0], share = xs.map((x) => Math.min(1, (x - HALL) / 7));
    const p = [m(x0, front(x0)), m(x1, front(x1 - e)), m(x1, wall(x1)), m(x0, wall(x0))].flat(), strip = (q: number[], v: number[]) => slabs.push({ p: q, rgb: KERB, kind: KERBSTONE, f: x0 < -7 ? alongPlace(0, -1.9) : line(0, -0.6, 1, 0), up: HIGH, share: v.map((x) => Math.min(1, (x - HALL) / 7)), level: v.map((x) => grade(x) + 0.004) });
    strip([m(x0, front(x0) - 0.27), m(x1, front(x1 - e) - 0.27), m(x1, front(x1 - e)), m(x0, front(x0))].flat(), xs);
    slabs.push({ p, rgb: 0x7d685a, kind: PLAIN, f: alongPlace(0, 0), up: HIGH, share, level: xs.map(grade), under: 0.1 });
  }
  slabs.push({ p: [m(-7.27, front(-7) - 0.27), m(-7, front(-7) - 0.27), m(-7, -1.9), m(-7.27, -1.9)].flat(), rgb: KERB, kind: KERBSTONE, f: alongPlace(0, 0), up: HIGH, share: [1, 1, 1, 1], level: [-7.27, -7, -7, -7.27].map((x) => grade(x) + 0.004) });
  slabs.push({ p: [m(6, front(6) - 0.27), m(6.27, front(6) - 0.2), m(6.27, wall(6.27)), m(6, wall(6))].flat(), rgb: KERB, kind: KERBSTONE, f: { ...alongPlace(6, 0), dx: 0.27564, dz: 0.96126 }, up: HIGH, share: [1, 1, 1, 1], level: [1, 1, 1, 1].map(() => grade(6) + 0.004) });

  pave([[16.6, FIRST + 0.04], ...south.p.filter((p) => p[1] < -11 && p[0] < 16.6), [EAST, -11], [16.6, -11]].flat(), alongStreet(EAST + WIDE, -20));

  // Between the kerb and the tiles the walk leaves the street, which rises and falls with the hill, for the floor of the hall, which does not.
  const apron = (p: P2[], share: number[]) => slabs.push({ p: p.flatMap((q) => m(...q)), rgb: PAVE, kind: SLABS, f: alongPlace(0, near(0) + WIDE), up: HIGH, share, level: p.map(([x]) => grade(x)) });
  for (let k = 2; k + 1 < stops.length; k++) {
    const x = stops[k], e = stops[k + 1], part = (u: number) => Math.min(1, (u - HALL) / 7);
    const rows: [(u: number) => number, number][] = [[(u) => near(u) + WIDE + 0.01, 0], [() => -2.2, 1], [() => -1.88, 1]];
    for (const [[o, s], [i, t]] of [[rows[0], rows[1]], [rows[1], rows[2]]]) {
      apron([[x, o(x)], [e, o(e)], [e, i(e)]], [s * part(x), s * part(e), t * part(e)]);
      apron([[x, o(x)], [e, i(e)], [x, i(x)]], [s * part(x), t * part(e), t * part(x)]);
    }
  }
  // At the entrance it does so in all directions, the more the closer the tiles are.
  const to = (p: P2, w: P2[]) => { let d = Infinity; for (let i = 0; i + 1 < w.length; i++) { const a = w[i], e = less(w[i + 1], a), t = Math.min(1, Math.max(0, ((p[0] - a[0]) * e[0] + (p[1] - a[1]) * e[1]) / (e[0] ** 2 + e[1] ** 2 || 1))); d = Math.min(d, Math.hypot(a[0] + e[0] * t - p[0], a[1] + e[1] * t - p[1])); } return d; };
  const tiles: P2[] = [m(-20, -1.9), m(-7, -1.9), m(-7, front(-7)), m(6, front(6)), m(6, wall(6))], inside = ([x, z]: P2) => x <= 6 && z >= front(x), ramps = sloped.filter((s) => s.p.length > 6 && s.rgb === PAVE).map(({ p }) => [0, 2, 4, 6, 0].map((i): P2 => [p[i], p[i + 1]])), roads = [hull, box(12.5, -43, 17, 0.2)];
  const share = (x: number, z: number) => {
    const g = m(x, z);
    if (inside([x, z])) return 1;
    if (g[0] > 14 || roads.some((r) => holds(r, ...g)) || ramps.some((r) => holds(r.slice(0, 4).flat(), ...g))) return 0;
    // Three quarters of a metre is as far as a triangle can reach across an edge.
    const a = Math.max(0, Math.min(to(g, south.p) - WIDE, to(g, alley.p) - WIDE, 14 - g[0], ...ramps.map((r) => to(g, r) - 0.4)) - 0.6), b = Math.max(0, to(g, tiles) - 0.6);
    return a / (a + b || 1);
  };
  const D = 0.7175, all = [m(-8, -11), [16.6, -11], [16.6, 8.25], [-8, 8.25]] as P2[], around = all.flat();
  for (let i = 0; i < 37; i++) for (let j = -9; j < 26; j++) {
    const x = -8 + i * D, z = -5.17 + j * D, q: P2[] = [[x, z], [x + D, z], [x + D, z + D], [x, z + D]], s = q.map((p) => share(...p));
    if (s.every((v) => !v) || q.every(inside) || !q.some((p) => holds(around, ...m(...p)))) continue;
    apron([q[0], q[1], q[2]], [s[0], s[1], s[2]]); apron([q[0], q[2], q[3]], [s[0], s[2], s[3]]);
  }

  // At the corner of the Economy Market it goes on along the shop front to where the slabs of the map begin.
  const corner = box(16.5, -42.8, 17.3, -39.3); pave(corner, alongStreet(EAST + WIDE, -20));

  own.push(corner, ...fronts, [-12.3, FIRST - 0.03, 16.6, FIRST + 0.04, 16.6, -5.2, -12.3, -5.2], box(SIDE, FIRST - 0.03, -12.2, -38.9), [m(-37, -18.1), m(6, -18.1), m(6, 6.7), m(-37, 6.7)].flat(), [m(HALL, far(HALL) - WIDE), m(-37, far(-37) - WIDE), m(-37, 6.7), m(HALL, 6.7)].flat(),
    [m(END, far(END) - WIDE), m(HALL, far(HALL) - WIDE), m(HALL, -0.6), m(END, -0.6)].flat(), box(-4, -5.2, 16.4, 8.25), box(13.8, 8.2, 16.4, 22.4), box(16.3, -5.5, 54, 0.25));
  // Whatever is left is walk.
  for (const p of own) pave(p, alongPlace(0, near(0) + WIDE));
  // Pike Place runs level from side to side, so far below the floor of the hall that the walk between them needs no slope. Behind the last stall it goes over into the street of the map.
  const at = [[END - 0.14, -0.3], [-103, grade(-103) - 0.15], ...[-73, -34, -20].map((x) => [x, grade(x) - 0.2])], from = (x: number) => x - at[0][0];
  const bed: Bed = { f: line(...m(at[0][0], -7.7), 0.96126, -0.27564), at: at.map(([x]) => from(x)), up: at.map(([, y]) => y), wide: [-5.5, 3], fill: [[0, from(-20), -10.4, 5.82], [0, from(-103), 5.8, 14.4]] };
  return { x: 0, z: 0, own, slabs, bed, kerbs: [...edges.flatMap((e) => e.kerbs), { p: [13.8, 22.4, 16.4, 22.4], up: [HIGH, HIGH], rgb: PAVE }] };
}
let made: Floor | undefined;
export const floor = () => (made ??= draw());
