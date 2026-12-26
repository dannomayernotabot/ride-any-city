import { Color } from 'three';
import type { World } from '../world';
import type { Dress, Person } from './people';
import { hash, type Origin, toLocal } from '../shared/geo';
import { type Body, HEAD, LIMB, type V } from './poses';
import { bit, WINTER_KIT, type Sewing, type Skull } from './wear';

// Only the lines from the same open maps the lifts use. No new request for the map or its woods.
const maps = import.meta.glob<{ name: string; kind: string; points: [number, number][] }[]>('/public/*/lifts.json', { import: 'lines', eager: true });
export const liftLines = Object.values(maps).flat();
export type Station = [number, number, number?];
export function stations(o: Origin) {
  return liftLines.flatMap(l => {
    const stops: Station[] = l.points.map(([lat, lon]) => toLocal(o, lat, lon));
    if (l.kind === 'gondola' && stops.length > 1) {
      const [[x, z], [a, b]] = stops;
      stops[0][2] = Math.atan2(a - x, z - b);
    }
    return stops;
  }).filter(([x, z]) => Math.hypot(x, z) < 30000);
}

// Some gondolas have no adjoining footpath. Use the same six 1.45 m lanes as
// the lift model, with friends meeting to either side of the ramp.
export function entrance(world: World, lifts: Station[], mx: number, mz: number) {
  for (const [x, z, yaw] of lifts) {
    if (yaw === undefined || Math.hypot(mx - x, mz - z) > 110 || !world.tile(x, z)) continue;
    if (world.bystanders.some(g => Math.hypot(g.x - x, g.z - z) < 3)) continue;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return [[.725, 15.4, 0], [-2.175, 16.5, .06], [6.5, 11.8, .43], [7.45, 10, -2.8], [-8, 4.25, .05], [-7.55, 2.3, 3.66]]
      .map(([u, v, turn]) => ({ x: x + c * u - s * v, z: z + s * u + c * v, yaw: yaw + turn }));
  }
  return [];
}

// The hand, bindings and ends swing round with the walker. Only test the length of
// the load near an obstacle. World.push uses three quarters of the radius at posts.
export function clearLoad(world: World, p: { x: number; z: number; yaw: number; dress: Dress }) {
  const { x, z, yaw, dress } = p;
  if (!world.push({ x, z }, 1.55)) return;
  const c = Math.cos(yaw) * dress.size, s = Math.sin(yaw) * dress.size, side = dress.kit & bit('board') ? .29 : .21;
  for (const d of [0, -.4, .4, -.8, .8]) {
    const a = p.x + c * side - s * d, b = p.z + s * side + c * d, q = { x: a, z: b };
    if (world.push(q, .36)) { p.x += q.x - a; p.z += q.z - b; }
  }
}

const SHELL = 0, BLACK = 3, WHITE = 4, METAL = 6, LENS = 9, EDGE = 10, PRINT = 11;
export function sew(w: Sewing, head: Skull, b: Body, fine: boolean) {
  // A hard shell, lower behind the ears. The goggle lens follows the curve of the forehead.
  w.joint = HEAD; w.zone = WINTER_KIT.indexOf('goggles') + 3;
  const { x, z, brim, reach } = head, width = Math.max(.103, reach(1.57, brim) + .018, reach(-1.57, brim) + .018),
    front = Math.max(.123, reach(0, brim) + .024), back = Math.min(.15, Math.max(.12, reach(Math.PI, brim) + .02));
  const ring = (h: number, r: number, n = fine ? 18 : 8): V[] => Array.from({ length: n }, (_, i) => {
    const a = i * 2 * Math.PI / n, c = Math.cos(a);
    return [x + Math.sin(a) * width * r, brim + h - (1 - c) * r * .019, z - c * r * (c > 0 ? front : back)];
  });
  w.net((fine ? [[-.006, .9], [-.004, 1], [.044, 1.015], [.083, .92], [.112, .71], [.13, .39], [.136, 0]] : [[0, 1], [.075, 1], [.128, .5], [.136, 0]]).map(([y, r]) => ring(y, r)), SHELL, i => i ? 1 : .34, true, true);
  if (fine) {
    w.net([ring(.023, 1.023), ring(.056, 1.024)], BLACK, 1, true, true);
    for (const s of [-1, 1]) {
      for (const u of [.025, .051]) {
        const top = (v: number) => brim + .136 - (u * u + v * v) * 3.2;
        w.tube([-.041, -.014, .013].map(v => [x + s * u, top(v), z + v]), .004, BLACK, 4, .7);
      }
      w.lump([x + s * (width - .014), brim - .041, z], [.019, .056, .042], BLACK, .32, 8, 4);
      w.tube([[x + s * (width - .014), brim - .061, z], [x + s * .063, brim - .116, z - .038], [x, brim - .144, z - .052]], .006, BLACK, 4);
    }
  }
  const lens = (rim: boolean) => [-1, 1].map(v => Array.from({ length: fine ? 13 : 6 }, (_, i): V => {
    const t = 2 * i / (fine ? 12 : 5) - 1, a = t * (rim ? 1.28 : 1.2), edge = t ** 6, nose = v < 0 ? .012 * Math.max(0, 1 - Math.abs(t) * 4) : 0;
    return [x + (width + .008) * Math.sin(a), brim + .039 + v * ((rim ? .042 : .035) - .013 * edge) + nose - .009 * t * t, z - (front + (rim ? .01 : .017)) * Math.cos(a)];
  }));
  if (fine) w.net(lens(true), BLACK, 1, false, true);
  w.net(lens(false), LENS, j => j ? .47 : 1.45, false, true);

  // The equipment is rigid in the gloved hand. Local axes point out, up and back in the carrying pose.
  const h = b.rest().hand(1);
  w.joint = LIMB[1].hand;
  for (const board of [false, true]) {
    w.zone = WINTER_KIT.indexOf(board ? 'board' : 'skis') + 3;
    const sign = board ? -1 : 1;
    const at = (u: number, v: number, d: number): V => h.at.map((p, i) =>
      p + h.palm[i] * (.041 - u) + sign * (h.fingers[i] * ((board ? .044 : .047) + v + .16 * d) + h.thumb[i] * d)) as V;
    const side = h.palm, up = h.fingers;
    const block = (u: number, v: number, d: number, a: number, c: number, l: number, ink: number) =>
      w.lump(at(u, v, d), [a, c, l], ink, .9, 4, 3, side, up);
    const mid = board ? .065 : .41, length = board ? .765 : .855;
    for (const s of board ? [1] : [-1, 1]) {
      // Sidecut, a round shovel and turned up ends. The bases of the paired skis face each other.
      const rows = (fine ? [-1, -.994, -.979, -.949, -.91, -.82, -.32, .32, .82, .91, .949, .979, .994, 1] : [-1, -.91, 0, .91, 1]).map(t => {
        const e = Math.abs(t), d = mid + t * length, half = (board ? .127 : .042) * (1 + .22 * e * e) * Math.sqrt(1 - .94 * Math.max(0, (e - .91) / .09) ** 2);
        const u = (board ? 0 : s * .009) + s * Math.max(0, e - .88) ** 2 * (board || t > 0 ? 3.6 : 1.4);
        return [-1, 1].map(v => at(u, v * half, d));
      });
      w.net(rows, PRINT, j => j * 2 / rows.length, false);
      if (!fine) continue;
      const base = rows.map(row => row.map(p => p.map((v, i) => v + side[i] * s * .012) as V));
      w.net(base, BLACK, 1, false, true);
      for (const i of [0, 1]) w.net(rows.map((row, j) => [row[i], base[j][i]]), EDGE, 1, false);
      for (const i of [0, rows.length - 1]) w.net([rows[i], base[i]], EDGE, .85, false);
      for (const e of [-1, 1]) {
        const d = mid + e * (board ? .26 : .162);
        if (board) {
          // Toe cap and ankle straps arch over the footbed, open below.
          block(.018, 0, d, .014, .115, .056, BLACK);
          for (const v of [-.074, .041]) {
            const r = v > 0 ? .103 : .072;
            w.tube([at(.021, v, d - .048), at(r * .8, v, d - .05), at(r, v, d), at(r * .8, v, d + .05), at(.021, v, d + .048)], .011, BLACK, 6, 1.7);
            block(r * .71, v, d - .052, .018, .018, .008, METAL);
          }
          w.net([.02, .08, .16].map(u => [-1, 0, 1].map(v => at(u, .116 - .026 * v * v, d + .059 * v))), BLACK, 1.65, false);
        } else {
          // Low, forked toe jaws and a heel lever kicked up behind the boot.
          const toe = e > 0;
          const shell = (u: number, r: number, shift: number) => [[-1, -.6], [-.65, -1], [.65, -1], [1, -.6], [.85, 1], [-.85, 1]]
            .map(([v, a]) => at(s * u, .04 * v * r, d + e * (.061 * a * r + shift)));
          w.net([shell(.009, 1, 0), shell(toe ? .041 : .061, .76, toe ? .003 : -.015), shell(toe ? .052 : .074, 0, 0)], BLACK, 1, true, s === e);
          if (toe) for (const v of [-1, 1]) w.tube([at(s * .034, v * .032, d - .04), at(s * .052, v * .022, d - .019), at(s * .048, v * .008, d + .025)], .012, WHITE, 3);
          else w.tube([at(s * .062, 0, d + .014), at(s * .069, 0, d - .02), at(s * .096, 0, d - .067)], i => i === 1 ? .017 : .011, METAL, 6, 1.85, up);
        }
      }
    }
    if (!board && fine) for (const e of [-1, 1]) {
      // The straps hold the handles behind the knuckles.
      const pole = (d: number) => at(.018 * e, .06, d);
      w.tube([pole(.12), pole(1.245)], .007, METAL, 5);
      w.tube([pole(.086), pole(.212)], .016, BLACK, 6);
      w.lathe(pole(1.165), h.thumb, [[0, .006], [.003, .038], [.009, .038]], BLACK, 7);
      block(0, .014, e < 0 ? .146 : .815, .032, .06, .012, BLACK);
    }
  }
}

const dye = new Color();
const JACKETS = [0xcd3725, 0xe26a1f, 0xf4b82d, 0x018880, 0x2367b6, 0xb83467, 0x7eb7ca, 0x55518c, 0x28445a, 0x9aaf39, 0xeee6d7];
const BIBS = [0x202630, 0x23394e, 0x394042, 0xbc782b, 0x155974, 0x942e31, 0x292535, 0x363b46];
const HELMETS = [0x1c2129, 0xecebe4, 0x364352, 0x222631, 0xd85429, 0x72a0a7];
const PAIRS = [0x168bd2, 0xed5821, 0xffb510, 0x54be9a, 0xededda, 0xe8364b];

export function outfit(d: Dress, person: Person, seed: number, ski: boolean, carry: boolean) {
  const h = (j: number) => hash(Math.floor(seed * 1e6), j), pick = (p: number[], j: number) => p[Math.floor(h(j) * p.length)];
  const { ink } = d;
  if (!ski) {
    if (!person.wild && h(20) < .92) d.kit |= bit('beanie');
    if (person.wild) d.kit = (d.kit & ~bit('collar')) | bit('scarf');
    else if (!(d.kit & bit('scarf'))) d.kit |= bit('collar');
    if (ink[3] === 7) ink[3] = 3;
    return;
  }
  d.kit = bit('collar') | (h(21) < .72 ? bit('goggles') : bit('beanie'));
  dye.set(pick(JACKETS, 22)).toArray(ink, 0); ink[3] = h(23) < .48 ? 9 : 11;
  dye.set(pick(BIBS, 24)).toArray(ink, 4); ink[7] = 3;
  if (d.kit & bit('goggles')) ink[8] = pick(HELMETS, 25);
  ink[9] = pick(PAIRS, 26);
  // Keep shoulder loads clear of high collars and long hair.
  if (carry) d.kit |= person.id === 'f004' || h(27) < .22 ? bit('board') : bit('skis');
}
