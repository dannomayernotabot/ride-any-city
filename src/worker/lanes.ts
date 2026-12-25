import type { VectorTile } from '@mapbox/vector-tile';
import { again, pull } from './pull';
import { type Sheet, unpack } from './survey';

// How many lanes a freeway has. The tiles of the map do not say, but OpenStreetMap knows. tools/seattle/freeways.mjs makes one small file of it for Seattle.
// Anywhere else the class of the road and its direction have to do.

/** How wide a lane usually is, in metres. */
export const LANE = 3.6;
/** Bit of TileData.missing: the list of lanes did not come in time. */
export const LANES = 131072;

/** What lies side by side at one place of a road. */
export interface Lanes {
  /** All lanes, and how many of them, on the left, run against the line. */ n: number; back: number;
  /** One letter for each lane, from left to right along the line: p for carpools, b for buses, l and r only leave to that side, o leaves or goes straight on, m ends, c is for left turns from both sides, a dot is any other. */ kinds: string;
  /** Carpool lanes, and the side they are on: -1 left, 1 right, 0 if there are none. */ pool: number; side: number;
  /** Which lanes only leave, counted from 0 on the left. */ only: number[];
  /** All of it changes direction during the day, like the express lanes of I-5. */ flips: boolean;
  /** What the sign over a ramp says: places and streets, highways like I-5 NORTH, and the number of the exit. */ to: string[]; refs: string[]; exit: string;
  /** Metres: each lane, and the shoulders beyond them. The line of the map runs down the middle of the lanes. */ wide: number; left: number; right: number;
  /** Miles an hour, 0 if nobody knows. */ mph: number; concrete: boolean;
  /** The number of lanes is from the list, not from the rule. */ known: boolean;
  /** From where to where along the line all this holds, in metres. */ from: number; till: number;
}
/** A line of the map, in metres from the corner of its square. */
export interface Stretch { p: number[]; rank: number; ramp: boolean; oneway: number | boolean; bridge: boolean; layer?: number }
type Facts = Omit<Lanes, 'from' | 'till'>;
/** One road of the list, and the box it lies in. */
export interface Highway { p: number[]; box: number[]; ramp: boolean; bridge: boolean; layer: number; facts: Partial<Facts> }

/** What lies beside the lanes, on the left and on the right. Usual for American freeways; at a kerb there is only a gutter. */
function shoulders(rank: number, ramp: boolean, bridge: boolean, n: number): [number, number] {
  if (rank < 7) return [0.6, 0.6];
  if (ramp) return [0.6, bridge ? 1.2 : 1.8];
  return bridge ? [1.2, 2.4] : [n > 2 ? 2.4 : 1.2, 3];
}
function counted(kinds: string) {
  const pool = kinds.split('p').length - 1;
  return { n: kinds.length, kinds, pool, side: !pool ? 0 : kinds.indexOf('p') * 2 + pool <= kinds.length ? -1 : 1, only: [...kinds].flatMap((c, i) => (c === 'l' || c === 'r' ? [i] : [])) };
}
/** Where nobody knows more. */
function usual({ rank, ramp, oneway, bridge }: Stretch): Facts {
  const kinds = ramp ? (oneway ? '.' : '..') : oneway ? '...' : rank > 6 ? '....' : '..c..', [left, right] = shoulders(rank, ramp, bridge, kinds.length);
  return { ...counted(kinds), back: oneway ? 0 : ramp ? 1 : 2, flips: false, to: [], refs: [], exit: '', wide: LANE, left, right, mph: 0, concrete: false, known: false };
}

/** Where there is such a list: south, west, north, east; and the square its points are counted from, 2048 to a square. */
const TOWN = [47.475, -122.445, 47.75, -122.18], CORNER = [2618, 5710], STEPS = 2048;
let list: Promise<Highway[]> | null = null;
/** The roads of the list near a square of the map. None where there is no list, and nobody asks for it where the map shows no freeway. */
export async function roadsNear(tile: VectorTile | null, { lat, lon }: { lat: number; lon: number }, tx: number, ty: number, size: number): Promise<Highway[]> {
  if (lat < TOWN[0] - 0.05 || lon < TOWN[1] - 0.05 || lat > TOWN[2] + 0.05 || lon > TOWN[3] + 0.05) return [];
  const map = tile?.layers.transportation;
  let any = false;
  for (let i = 0; map && !any && i < map.length; i++) { const c = map.feature(i).properties.class; any = c === 'motorway' || c === 'trunk'; }
  if (!any) return [];
  list ??= again(() => pull({ url: new URL(`${import.meta.env.BASE_URL}seattle/lanes.bin`, self.location.origin).href, ms: 20000 }), 3).then(async (r) => { if (!r.body) throw new Error(`lanes: ${r.status}`); return readRoads(await unpack(r.body)); });
  list.catch(() => { list = null; });
  return nearSquare(await list, tx, ty, size);
}
export function readRoads(s: Sheet): Highway[] {
  const [n, kind, sign, left, right, thin, xs, zs] = ['n', 'kind', 'sign', 'left', 'right', 'thin', 'x', 'z'].map((k) => s.list(k)), [kinds, signs] = JSON.parse(new TextDecoder().decode(Uint8Array.from(s.list('text')))) as string[][];
  let k = 0, sx = 0, sz = 0;
  return Array.from(n, (count, i) => {
    const p: number[] = [], [lanes, ...rest] = kinds[kind[i]].split(','), [back, bits, layer, bare, mph] = rest.map(Number), [exit, to, refs] = signs[sign[i]].split('|'), ramp = (bits & 1) > 0, bridge = (bits & 2) > 0;
    for (let j = 0, x = sx, z = sz; j < count; j++, k++) { p.push((x += xs[k]), (z += zs[k])); if (!j) { sx = x; sz = z; } }
    // The usual shoulder, unless there is none, or the next carriageway leaves less room.
    const [l, r] = shoulders(bits & 16 ? 7 : 6, ramp, bridge, lanes.length);
    const facts: Partial<Facts> = { flips: (bits & 4) > 0, concrete: (bits & 8) > 0, mph, exit, to: to ? to.split(';') : [], refs: refs ? refs.split(';') : [], wide: LANE - thin[i] / 10, left: bare & 1 ? 0.3 : Math.min(l, left[i] * 0.6 || l), right: bare & 2 ? 0.3 : Math.min(r, right[i] * 0.6 || r) };
    return { p, box: boxOf(p), ramp, bridge, layer, facts: lanes ? { ...facts, ...counted(lanes), back, known: true } : facts };
  });
}
/** Those that touch a square, in metres from its corner. */
export function nearSquare(all: Highway[], tx: number, ty: number, size: number): Highway[] {
  const k = size / STEPS, x = (tx - CORNER[0]) * STEPS, z = (ty - CORNER[1]) * STEPS, pad = 100;
  return all.filter(({ box: b }) => b[2] > x - pad && b[0] < x + STEPS + pad && b[3] > z - pad && b[1] < z + STEPS + pad).map((r) => { const p = r.p.map((v, i) => (v - (i % 2 ? z : x)) * k); return { ...r, p, box: boxOf(p) }; });
}
function boxOf(p: number[]) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 1]); b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 1]); }
  return b;
}

const followed = new WeakMap<number[], { roads: Highway[] | null; runs: Lanes[] }>();
/** What lies side by side on a line of the map, s metres along it. roads: those of its square, from roadsNear. Without them it is what is usual for such a road. */
export function lanesAt(roads: Highway[] | null, line: Stretch, s: number): Lanes {
  let f = followed.get(line.p);
  if (!f || f.roads !== roads) followed.set(line.p, (f = { roads, runs: follow(roads ?? [], line) }));
  return f.runs.find((r) => s < r.till) ?? f.runs[f.runs.length - 1];
}

/** Metres: so far from a road of the list a line can still be that road, and how often to look. */
const REACH = 4, STEP = 6;
/**
 * Finds the roads that a line runs on, one after the other. A single point says little: where a ramp leaves, two roads begin on top of each other, and a deck can hang right above a street.
 * So the line as a whole takes the way that stays closest, and it changes to another road best where one ends and the next begins.
 */
function follow(roads: Highway[], line: Stretch): Lanes[] {
  const { p } = line, b = boxOf(p), at: { x: number; z: number; dx: number; dz: number; s: number }[] = [], rule = usual(line);
  let all = 0;
  for (let i = 2; i < p.length; i += 2) {
    const ex = p[i] - p[i - 2], ez = p[i + 1] - p[i - 1], l = Math.hypot(ex, ez), n = Math.ceil(l / STEP);
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; at.push({ x: p[i - 2] + ex * t, z: p[i - 1] + ez * t, dx: ex / l, dz: ez / l, s: all + l * t }); }
    all += l;
  }
  const close = roads.filter((r) => r.box[2] > b[0] - REACH && r.box[0] < b[2] + REACH && r.box[3] > b[1] - REACH && r.box[1] < b[3] + REACH);
  // Where traffic goes both ways, the map may have drawn the line from the other end.
  if (!line.oneway) close.push(...close.filter((r) => r.facts.back || r.facts.flips).map(turned));
  const none = close.length, runs: Lanes[] = [];
  if (!none) return [{ ...rule, from: 0, till: all }];
  // How dear each road is at each step, and where the cheapest way to it came from. The last one is no road at all.
  const wrong = close.map((r) => (r.ramp !== line.ramp ? 1.5 : 0) + (r.bridge !== line.bridge ? 1 : 0) + (line.layer !== undefined && r.layer !== line.layer ? 1 : 0));
  const goesOn = close.map((a) => close.map((c) => Math.hypot(a.p[a.p.length - 2] - c.p[0], a.p[a.p.length - 1] - c.p[1]) < 2));
  let cost = new Array<number>(none + 1).fill(0);
  const came = at.map((q) => {
    const here = close.map((r, i) => { const d = away(r.p, q); return d < REACH ? d + wrong[i] : 1e6; }), back: number[] = [];
    here.push(REACH);
    cost = here.map((c, i) => {
      let least = Infinity;
      cost.forEach((v, j) => { const w = v + (i === j ? 0 : i < none && j < none && goesOn[j][i] ? 0.5 : 6); if (w < least) { least = w; back[i] = j; } });
      return least + c;
    });
    return back;
  });
  let on = cost.indexOf(Math.min(...cost)), till = all;
  for (let k = at.length - 1; k >= 0; k--) {
    const before = came[k][on];
    if (k && before === on) continue;
    // It changes right where the next road begins.
    const road = close[on], from = !k ? 0 : !road ? (at[k - 1].s + at[k].s) / 2 : Math.min(at[k].s, Math.max(at[k - 1].s, at[k].s + (road.p[0] - at[k].x) * at[k].dx + (road.p[1] - at[k].z) * at[k].dz));
    runs.unshift({ ...rule, ...road?.facts, from, till });
    till = from; on = before;
  }
  return runs;
}
/** The same road as seen from its other end. */
function turned(r: Highway): Highway {
  const p: number[] = [], { kinds = '', back = 0, flips, left, right } = r.facts;
  for (let i = r.p.length - 2; i >= 0; i -= 2) p.push(r.p[i], r.p[i + 1]);
  return { ...r, p, facts: { ...r.facts, ...counted([...kinds].reverse().join('')), back: flips ? 0 : kinds.replace(/c/g, '').length - back, left: right, right: left, to: [], refs: [], exit: '' } };
}
/** How far a point is from a road that runs the same way there. */
function away(p: number[], q: { x: number; z: number; dx: number; dz: number }): number {
  let least = Infinity;
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], az = p[i - 1], ex = p[i] - ax, ez = p[i + 1] - az, l = ex * ex + ez * ez || 1;
    if (ex * q.dx + ez * q.dz < 0.7 * Math.sqrt(l)) continue;
    const t = Math.min(1, Math.max(0, ((q.x - ax) * ex + (q.z - az) * ez) / l));
    least = Math.min(least, Math.hypot(ax + ex * t - q.x, az + ez * t - q.z));
  }
  return least;
}
