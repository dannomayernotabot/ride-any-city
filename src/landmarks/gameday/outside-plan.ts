import { hash } from '../../shared/geo';
import { yawTo } from '../../scene/streets';
import type { P3 } from '../kit';
import type { Spot, Way } from './outside-fans';
import type { Floor, Stuff } from './outside-kit';
import type { Pic } from './outside-print';
import * as M from './outside-stands';
import { COLOURS } from './types';

// Where everything is around the stadium, in metres from the middle of the field. All of it stays off the lanes of Occidental
// Avenue (x -124 to -116.5), which is closed for cars, and of King Street (z -353 to -344), and off the way into the tunnel (x 7 to 22 in front of the north wall).

const { navy: NAVY, green: GREEN, grey: GREY, white: WHITE } = COLOURS, PI = Math.PI, WEST = -PI / 2, EAST = PI / 2, NORTH = 0, SOUTH = PI;

/** Where a gate is, which way it opens, how many go in side by side and how far apart. */
interface Gate { x: number; z: number; yaw: number; lanes: number; name: string }
const APART = 0.86, out = (g: Gate, d: number): [number, number] => [g.x + Math.sin(g.yaw) * d, g.z - Math.cos(g.yaw) * d];
// Each in the middle of a bay of the wall, between two of its pillars.
const GATES = {
  north: { x: -12.4, z: -128, yaw: NORTH, lanes: 4, name: 'northA' }, tower: { x: 28.9, z: -128, yaw: NORTH, lanes: 3, name: 'northB' }, east: { x: 50.9, z: -123.75, yaw: Math.atan2(18, 31), lanes: 4, name: 'northeast' },
  west: { x: -93, z: -93.6, yaw: Math.atan2(-23, 24), lanes: 4, name: 'northwest' }, lawn: { x: -87, z: -99.4, yaw: Math.atan2(-23, 24), lanes: 3, name: 'northwest' }, south: { x: -95.1, z: 85.9, yaw: -0.75 * PI, lanes: 3, name: 'southwest' },
  club: { x: -114.6, z: -57, yaw: WEST, lanes: 3, name: 'west' },
} satisfies Record<string, Gate>;
const into = (g: Gate, from: [number, number][], up = false): Way => ({ at: [...from, out(g, 17), out(g, 9), out(g, -0.3)], lanes: g.lanes, wide: APART, slow: 13, gate: 4.5, up });
export const WAYS: Way[] = [
  // From Pioneer Square down the wide pavement, under the arch, through the fair and past the white house.
  into(GATES.north, [[-32, -334.6], [-31, -339], [-12, -340.4], [-3.2, -338], [-3.4, -280], [-3.7, -267], [-3.7, -241], [0.2, -228], [0.2, -205], [0.2, -196], [-5.2, -186], [-5.2, -174], [-4.2, -166], [-6, -157]]),
  // From King Street Station along King Street and down the other side of the same street.
  into(GATES.tower, [[104, -342], [84, -342.7], [14, -342.7], [10.4, -339], [10.4, -284], [9.9, -270], [8.9, -256], [8.7, -241], [4.4, -228], [4.4, -204], [3.2, -195], [2.8, -187.4], [8, -184.2], [20, -184.2], [22.4, -181], [22.4, -168], [26, -153]]),
  // Down Occidental Avenue, out of a bar at the corner.
  into(GATES.west, [[-107.6, -318], [-114.2, -315], [-114.2, -262], [-109.4, -250], [-109.2, -180], [-107.6, -140]]),
  // From the light rail over the bridge, along the lot and across the lawn.
  into(GATES.east, [[183, -272], [173.9, -272.8], [116.2, -273.5], [101.7, -273.6], [96.2, -266], [96.4, -178], [96, -168.6], [92.6, -164.8], [86, -164], [72, -163], [61, -147]], true),
  // From the south.
  into(GATES.south, [[-113.4, 238], [-113.4, 113], [-107.4, 105]]),
  // Out of the big tent on the lot.
  into(GATES.lawn, [[-60.2, -191.2], [-60.2, -185.4], [-66, -184.2], [-70.2, -182.4], [-70.2, -175], [-88, -174.2], [-91.2, -166], [-91.2, -130]]),
  // In the middle of the closed street, straight to the west gate.
  { at: [[-124.1, -339], [-124.1, -80], [-122.6, -68], [-120.2, -59.5], out(GATES.club, 3.4), out(GATES.club, -0.3)], lanes: 3, wide: APART, slow: 6, gate: 4.5, spread: 7 },
  // The drummers.
  { at: [[-30.5, -151.5], [-38, -151.5], [-38, -139.5], [-23, -139.5], [-23, -151.5], [-30.5, -151.5]], lanes: 3, wide: 1.25, slow: 0, gate: 0, march: 12 },
];
/** The two who throw a ball, on empty places at the edge of the lot. */
export const THROW: { x: number; z: number; kid?: boolean }[][] = [[{ x: 30.5, z: -179.3 }, { x: 45.5, z: -179.1 }], [{ x: -58.6, z: -234.4, kid: true }, { x: -49, z: -235, kid: true }], [{ x: -117.3, z: -221, kid: true }, { x: -117.6, z: -211.4, kid: true }]];
/** Where Occidental Avenue is closed for cars. */
export const shut = (x: number, z: number) => x > -128 && x < -114.5 && z > -344 && z < -41;
/** The three who drum on Occidental. */
export const TRIO = { x: -114.6, z: -128 };
export const SCREEN = { x: -72.5, z: -121.5, yaw: 0.12, w: 7.6, h: 4.3 };
export const LIGHTS: [number, number][] = [[-43.5, -133.5], [42.6, -133], [-101, -118], [79.6, -169.8]];

export interface Plan { spots: Spot[]; puffs: M.Puff[]; /** x, z and radius of what nobody can ride through. */ solid: [number, number, number][] }
type Tools = { lot: Stuff; fair: Stuff; plaza: Stuff; west: Stuff; cloth: Stuff; floor: Floor; pic: (name: string) => Pic; small: boolean };

export function* plan({ lot, fair, plaza, west, cloth, floor, pic, small }: Tools): Generator<void, Plan> {
  const spots: Spot[] = [], puffs: M.Puff[] = [], solid: Plan['solid'] = [];
  /** A corner of its own: what stands there is placed to the right and to the front of its middle. */
  const near = (x: number, z: number, yaw: number) => { const c = Math.cos(yaw), q = Math.sin(yaw); return (a: number, b: number): [number, number] => [x + c * a - q * b, z + q * a + c * b]; };
  const who = (x: number, z: number, yaw: number, does: number, up?: number) => { spots.push({ x, z, yaw, does, up }); };
  /** Friends in a ring who look at each other. */
  const ring = (x: number, z: number, n: number, seed: number, does = 1, r = 0.42 + n * 0.09) => { for (let i = 0; i < n; i++) { const a = ((i + 0.3 * hash(i, 1, seed)) / n) * PI * 2 + seed, k = hash(i, 2, seed); who(x + Math.cos(a) * r, z + Math.sin(a) * r, yawTo(-Math.cos(a), -Math.sin(a)) + 0.4 * (k - 0.5), k < 0.55 ? does : k < 0.72 ? 0 : 3); } };
  /** They wait along the front of a stand, not across the way. */
  const queue = (at: (a: number, b: number) => [number, number], a: number, b: number, n: number, seed: number) => { for (let i = 0; i < n; i++) { const [x, z] = at(a - 0.79 * i, b - 0.16 * Math.sin(i * 1.9 + seed) - (i ? 0.25 : 0)), [u, v] = i ? at(a, b) : at(a, b + 1.4); who(x, z, yawTo(u - x, v - z) + 0.9 * (hash(i, 4, seed) - 0.5) * (i ? 1 : 0.2), hash(i, 5, seed) < 0.35 ? 1 : 0); } };
  const flagOn = (s: Stuff, x: number, z: number, h: number, w: number, name: string, seed: number) => { s.at(x, z); M.pole(s, 0, 0, h); cloth.at(x, z); M.flies(cloth, h - 0.05, w, w * 0.66, pic(name), 0.55 + 0.3 * hash(seed, 3)); solid.push([x, z, 0.16]); };

  /** Friends who came early with half of their kitchen. They look to where yaw says. */
  const camp = function* (x: number, z: number, yaw: number, seed: number): Generator<void> {
    const s = x < 24 ? lot : fair, at = near(x, z, yaw), h = (k: number) => hash(seed, k, 5), side = h(1) < 0.5 ? 1 : -1, [tx, tz] = at(side * 1.25, 0.5), colour = [NAVY, GREEN, NAVY, WHITE, GREY][Math.floor(h(2) * 5)], top = h(3);
    if (top < 0.8) { s.at(tx, tz, yaw); M.tent(s, 3, 3, colour, { edge: colour === GREEN ? NAVY : GREEN, trim: h(4) < 0.45 ? pic(h(4) < 0.2 ? 'lot' : 'mark') : undefined, back: h(5) < 0.3 ? colour : undefined }); floor.dark(tx, tz, yaw, 3.6, 3.6, 0.42); floor.glow(tx, tz, 3.6, 1); }
    else { s.at(tx, tz, yaw); M.parasol(s, 0, 0, 1.45, 2.25); s.dye(0x2a2d31, 'rubber'); s.box(0, 0, 0, 0.5, 0.9, 0.5, 0.1); floor.dark(tx, tz, yaw, 3, 3, 0.34); floor.glow(tx, tz, 2.4, 0.5); } yield;
    s.at(tx, tz, yaw); M.table(s, 0, 0.55, 1.83, 0.76, 0.8, h(6) < 0.75 ? WHITE : undefined, pic(h(6) < 0.4 ? 'plumes' : 'plumesG'), 0.5); M.feast(s, 0, 0.758, 0.55, 1.7, 0.7, 0.8, seed); yield; solid.push([tx, tz, 0.9]); M.cooler(s, -1.05 * side, -0.75, 0.3 * side, h(7) < 0.5 ? GREEN : NAVY, 0.6); if (h(8) < 0.6) M.cooler(s, 1.1 * side, 0.4, 1.5, h(8) < 0.3 ? 0xb8321f : 0x2a5fa8, 0.7);
    const [gx, gz] = at(-side * 1.6, 0.9); s.at(gx, gz, yaw + 0.3 * side); if (h(9) < 0.55) { M.grill(s, 0, 0, 0); puffs.push({ x: gx, z: gz, up: 0.95, much: 0.7 + 0.5 * h(10) }); } else { M.kettle(s, 0, 0, h(9) < 0.8 ? 0x101214 : 0x6f1c14); puffs.push({ x: gx, z: gz, up: 0.85, much: 0.8 + 0.5 * h(10) }); } floor.dark(gx, gz, yaw, 1.1, 0.9, 0.6); floor.glow(gx, gz, 1.5, 0.6); solid.push([gx, gz, 0.5]); yield;
    { const [a, b] = at(-side * 1.6, 1.72); who(a, b, yaw + 0.2 * side, 6); }
    // Chairs in a half ring, open to the way, and whoever is on their feet.
    const n = 3 + Math.floor(h(11) * 3); for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * 2.5, [cx, cz] = at(-side * 0.35 + Math.sin(a) * 1.75, -0.35 - Math.cos(a) * -0.5 - 1.2), face = yaw - a * 0.75 + 0.2 * (hash(i, 6, seed) - 0.5); s.at(cx, cz, face); M.chair(s, 0, 0, 0, [NAVY, GREEN, 0x3a4046, GREY][Math.floor(hash(i, 7, seed) * 4)], 0.25); floor.dark(cx, cz, face, 0.8, 0.8, 0.5); if (hash(i, 8, seed) < 0.72) who(cx, cz, face, 4); }
    { const [a, b] = at(side * 1.3, -1.55); ring(a, b, 2 + Math.floor(h(12) * 3), seed, 1); } if (h(13) < 0.6) { const [a, b] = at(-side * 3, -0.7); who(a, b, yaw + side * 1.1, 3); who(a + 0.1 + 0.7 * Math.cos(yaw), b + 0.7 * Math.sin(yaw), yaw - side * 1.6, 1); }
    if (h(14) < 0.75) { const [a, b] = at(side * 2.95, 1.7); flagOn(s, a, b, 4.2 + 1.6 * h(15), 1.7, ['flag', 'flagG', 'flagW'][Math.floor(h(16) * 3)], seed); }
  };
  const camps: [number, number, number][] = [[-42.6, -258.2, SOUTH], [-36, -258.2, SOUTH], [44.4, -258.2, SOUTH], [-63.4, -248, NORTH], [-25, -248, NORTH], [56.4, -248, NORTH], [-54.4, -231.2, NORTH], [47.4, -231.2, NORTH], [54, -231.2, NORTH], [-58.4, -224, SOUTH], [-12.6, -214, NORTH], [70, -214, NORTH], [78, -214, NORTH], [-80, -206.6, SOUTH], [-41, -206.6, SOUTH], [23.4, -206.6, SOUTH], [31.6, -206.6, SOUTH], [52, -206.6, SOUTH], [37.4, -197, NORTH], [-89, -189.4, SOUTH], [-82.6, -189.4, SOUTH], [-66.2, -189.4, SOUTH], [20.4, -189.6, SOUTH], [-101.5, -179.2, NORTH], [-93.6, -179.2, NORTH], [-77.4, -179.2, NORTH], [66.6, -179.2, NORTH], [74.4, -179.2, NORTH]];
  lot.at(-60.2, -189.8, SOUTH); M.marquee(lot, pic, 4.6, 4.4); floor.dark(-60.2, -189.8, 0, 5, 4.8, 0.5); floor.glow(-60.2, -186.4, 3.4, 1.2); for (const q of [-1, 1]) solid.push([-60.2 + q * 2.2, -189.8, 0.4]); yield;
  for (const [i, [x, z, yaw]] of camps.entries()) { if (small && i % 3) continue; yield* camp(x, z, yaw, i + 3); yield; }

  /** Tent, cart or truck with those who sell and those who wait. */
  const trade = function* (s: Stuff, what: 'shop' | 'cart' | 'truck', x: number, z: number, yaw: number, seed: number, wait = 5, look: [string, string, number, number] = ['smoke', 'menu1', 0x23211f, 0xc8452a]): Generator<void> {
    const at = near(x, z, yaw); s.at(x, z, yaw);
    if (what === 'shop') { const w = 4.5; M.shop(s, pic, w, seed); yield; floor.dark(x, z, yaw, w + 0.5, 3.5, 0.5); floor.glow(...at(0, -0.8), 5, 1.5); for (const a of [-1.2, 1.1]) { const [u, v] = at(a, 0.15); who(u, v, yaw + 0.3 * (hash(seed, a) - 0.5), 6); } for (let i = 0; i < wait; i++) { const a = -1.9 + (i * 3.8) / Math.max(1, wait - 1), [u, v] = at(a, -2.05 - 0.75 * hash(i, 3, seed)); who(u, v, yaw + PI + 0.5 * (hash(i, 4, seed) - 0.5), i % 3 === 1 ? 1 : 0); } for (const a of [-1.5, 0, 1.5]) solid.push([...at(a, -0.6), 0.8] as [number, number, number]); return; }
    if (what === 'cart') { M.cart(s, pic); floor.dark(x, z, yaw, 2.3, 1.4, 0.62); floor.glow(...at(0, -0.6), 3.4, 1.2); { const [u, v] = at(0.2, 0.85); who(u, v, yaw, 6); } queue(at, 0.5, -1.1, wait, seed); { const [u, v] = at(0.35, 0.05); puffs.push({ x: u, z: v, up: 1.1, much: 0.4 }); } for (const a of [-0.6, 0.6]) solid.push([...at(a, 0), 0.6] as [number, number, number]); return; }
    M.truck(s, pic(look[0]), pic(look[1]), look[2], look[3]); yield; floor.dark(...at(-0.7, 0), yaw, 6.9, 2.5, 0.85); floor.glow(...at(-0.3, -2.2), 5.4, 1.7); for (const a of [-1.1, 0.5]) { const [u, v] = at(a, 0.1); who(u, v, yaw, 6, 0.5); } queue(at, 0.6, -1.85, wait, seed); { const [u, v] = at(1.7, -2.4); ring(u, v, 3, seed, 3); } for (const a of [-3.2, -1.6, 0, 1.6]) solid.push([...at(a, 0), 1.25] as [number, number, number]); if (look[0] === 'smoke') { const [u, v] = at(-1.7, 0.4); puffs.push({ x: u, z: v, up: 3.4, much: 1.5 }); }
  };
  const TACOS: [string, string, number, number] = ['tacos', 'menu2', 0x1f6b62, 0xf08a3a], DOGS: [string, string, number, number] = ['dogs', 'menu3', 0xe9e4d6, 0x8c2a1c], CORN: [string, string, number, number] = ['corn', 'menu3', 0xf0b63a, 0x4a2412], COCOA: [string, string, number, number] = ['cocoa', 'menu3', 0x4c2a1a, 0xd59a5a];
  // The fair in the middle of the lot begins under an arch.
  fair.at(3, -256.6); M.arch(fair, pic, 17, 7.1); solid.push([-6.1, -256.6, 0.7], [12.1, -256.6, 0.7]); yield; floor.dark(-6.1, -256.6, 0, 2.2, 2.2, 0.7); floor.dark(12.1, -256.6, 0, 2.2, 2.2, 0.7);
  yield* trade(fair, 'truck', -7.4, -247, EAST, 41, 5); yield; yield* trade(fair, 'truck', 13, -248, WEST, 42, 5, TACOS); yield; yield* trade(fair, 'shop', -8.6, -235.6, EAST, 43, 5); yield; yield* trade(fair, 'cart', 12.8, -236.4, WEST, 44, 3); yield;
  yield* trade(fair, 'shop', -7.6, -318, EAST, 45, 4); yield; yield* trade(fair, 'cart', -7.4, -291, EAST, 46, 3); yield;
  { const [sx, sz] = [-9.2, -255.1]; fair.at(sx, sz, 0.12); M.smoker(fair, 0, 0, 0); puffs.push({ x: sx - 0.92, z: sz - 0.1, up: 2.6, much: 1.9 }); floor.dark(sx, sz, 0.12, 3.2, 1.4, 0.7); solid.push([sx - 0.7, sz, 0.8], [sx + 0.8, sz, 0.8]); who(sx + 0.1, sz - 1.15, SOUTH, 6); yield; }
  for (const [x, z, yaw] of [[-51.8, -196.6, 0.5], [62, -188, 0.1], [-24.5, -189.5, PI / 2 + 0.05]] as const) { const s = x < -14 ? lot : fair; s.at(x, z, yaw); M.toss(s, 0, 0, 0, pic); const at = near(x, z, yaw); for (const [a, b, f] of [[0.7, -3.3, PI], [-0.75, -3.2, PI], [0.7, 3.3, 0], [-0.8, 3.2, 0]] as const) { const [u, v] = at(a, b); who(u, v, yaw + f, b < 0 ? 0 : 3); } floor.dark(...at(0, -3.4), yaw, 0.9, 1.5, 0.5); floor.dark(...at(0, 3.4), yaw, 0.9, 1.5, 0.5); }
  yield;
  // In front of the north wall: food on the grass, a shop, the drummers' ring, the football and barriers that keep the tunnel open.
  yield* trade(plaza, 'truck', -36.5, -163.6, SOUTH, 51, 6, DOGS); yield; yield* trade(plaza, 'truck', -26.8, -163.6, SOUTH, 52, 7); yield; yield* trade(plaza, 'truck', -17.2, -163.6, SOUTH, 53, 5, COCOA); yield; yield* trade(plaza, 'truck', 58, -170.6, NORTH, 54, 5, CORN); yield;
  yield* trade(plaza, 'shop', 38.5, -134.5, NORTH, 55, 6); yield; yield* trade(plaza, 'cart', 50.5, -153, -0.3, 56, 4); yield; yield* trade(plaza, 'shop', -56.5, -169.6, NORTH, 57, 4); yield;
  plaza.at(43, -143, -0.3); M.balloon(plaza, 1.35); floor.dark(43, -143, -0.3, 4.2, 3, 0.7); solid.push([41.9, -142.7, 1.2], [44.1, -143.3, 1.2]); ring(39.6, -148.4, 3, 61, 2, 0.9); who(42, -145.4, 0.1, 5); who(42.8, -145.7, -0.1, 5); yield;
  for (const g of Object.values(GATES)) {
    const s = g.x < -80 ? west : plaza, n = g.lanes as number, first = n > 3 ? 1 : 0, lanes = Array.from({ length: n - first }, (_, i) => ((n - 1) / 2 - i - first) * APART), at = near(g.x, g.z, g.yaw); // Whoever comes sees it from the other side, so left and right change places.
    s.at(g.x, g.z, g.yaw); M.gate(s, pic, g.name, lanes, APART, g === GATES.club); yield; const w = (lanes.length * APART + 1.6) / 2; floor.glow(...at(0, -4), 8.5, 1.3); floor.dark(...at(0, -0.6), g.yaw, w * 2 + 0.6, 2.4, 0.35); for (const q of [-1, 1]) solid.push([...at(q * w, -0.7), 0.5] as [number, number, number]);
    for (const [a, b, f] of [[-w - 0.1, -6.2, 0.5], [w - 0.05, -7.7, -0.6], [-w + 0.2, -9.4, 0.3]] as const) { if (g === GATES.club && b < -7) continue; const [u, v] = at(a, g === GATES.club ? -3.4 : b); who(u, v, g.yaw + f, 7); }
    if (g !== GATES.club) for (let i = 0; i < 4; i++) for (const q of [-1, 1]) { const [u, v] = at(q * (n * APART * 0.5 + 0.55), -7.6 - i * 2.26); if ((g === GATES.south && i > 1) || (g === GATES.lawn && q < 0) || (g === GATES.west && q > 0 && i > 2)) continue; M.barrier(s, u, v, g.yaw + EAST); solid.push([u, v, 0.35]); } yield;
    for (const q of [-1, 1]) { const [u, v] = at(q * (w + 1.5), -2.6); if ((g === GATES.west ? q < 0 : g === GATES.lawn ? q > 0 : true)) { M.banner(s, cloth, u, v, g.yaw + (q > 0 ? 0 : PI), pic(q > 0 ? 'tall' : 'tallG'), 4.4); solid.push([u, v, 0.2]); } } yield;
  }
  for (const [i, z] of [-131.4, -138, -144.6, -151.2].entries()) for (const [x, q] of [[6.4 - i * 0.35, 1], [23.4 + i * 0.2, -1]] as const) { M.banner(plaza, cloth, x, z, NORTH, pic((i + (q > 0 ? 0 : 1)) % 2 ? 'tallG' : 'tall'), 4.2); solid.push([x, z, 0.2]); M.cone(plaza, x + q * 0.55, z - 3.2); }
  for (const [i, z] of [-133.4, -138.4, -143.6].entries()) for (const x of [7.1, 22.8]) { M.barrier(plaza, x, z, EAST + 0.03 * (i - 1)); solid.push([x, z, 0.4], [x, z - 0.8, 0.3], [x, z + 0.8, 0.3]); } who(6.1, -139.8, 0.6, 7); who(24, -140.6, -0.7, 7); yield;
  // Whoever stands around the drummers.
  for (let i = 0; i < 104; i++) { const a = (i / 52) * PI * 2 + 0.08 * hash(i, 1, 9) + (i > 51 ? 0.06 : 0), r = (i > 51 ? 1.13 : 1) + 0.07 * hash(i, 2, 9), x = -30.5 + Math.cos(a) * 11 * r, z = -145.5 + Math.sin(a) * 9.6 * r; if (hash(i, 3, 9) < (i > 51 ? 0.45 : 0.12) || z < -155.6 || x > -17.9 || x < -41.6) continue; who(x, z, yawTo(-30.5 - x, -145.5 - z) + 0.5 * (hash(i, 4, 9) - 0.5), [5, 5, 2, 0, 3, 5, 1][Math.floor(hash(i, 5, 9) * 7)]); }
  plaza.at(14.5, -128.5, NORTH); M.portal(plaza, pic); floor.glow(14.5, -132, 9, 1.1); for (let i = 0; i < 6; i++) solid.push([20.2 + i * 0.85, -129, 0.6]); solid.push([8.5, -129, 0.7]); yield;
  // The little white house on the square sells shirts today.
  for (const [x, z, yaw, w, kind] of [[3.45, -171.3, 0.062, 13.1, 2], [3.25, -167.5, PI + 0.032, 12.7, 1], [-3, -169.7, WEST, 4.3, 0], [9.7, -169.1, EAST + 0.11, 3.9, 0]] as const) { plaza.at(x, z, yaw); M.clad(plaza, pic, w, kind); yield; } floor.glow(3.4, -174, 8, 1.4);
  for (const [x, z, yaw, does] of [[6.6, -173.4, PI + 0.2, 0], [7.5, -173.5, PI - 0.3, 2], [0.2, -173.3, PI + 0.1, 5], [-1.2, -173.6, PI - 0.2, 0], [3.6, -173.3, 0, 6]] as const) who(x, z, yaw, does); ring(8.8, -176.4, 4, 320, 1); ring(1.6, -177.2, 3, 321, 2); yield;
  // A lawn with a screen for those without a ticket.
  { const { x, z, yaw, w, h } = SCREEN, at = near(x, z, yaw); plaza.at(x, z, yaw); M.screen(plaza, w, h); floor.dark(x, z, yaw, w + 3, 2.4, 0.7); floor.glow(...at(0, -7), 10, 0.5, 0x9fc4ff); for (let i = -2; i <= 2; i++) solid.push([...at(i * 2, 0), 1] as [number, number, number]); yield; for (let i = 0; i < 64; i++) { const a = (hash(i, 1, 21) - 0.5) * 17, b = -7.5 - 15 * hash(i, 2, 21), [u, v] = at(a, b); const sits = b > -14; who(u, v, yaw + PI + Math.atan2(a, -b) * -0.8, sits ? 4 : [5, 0, 3, 1][i % 4], sits ? -0.02 : 0); if (sits && hash(i, 3, 21) < 0.45) { plaza.at(u, v, yaw + PI); M.chair(plaza, 0, 0, 0, i % 2 ? NAVY : GREEN); } else if (sits) { spots.pop(); } } }
  yield;
  // The street is closed at King Street and before the first side street. Bicycles pass between the barriers.
  for (const [z, q] of [[-341.4, 1], [-43.4, -1]] as const) {
    for (const x of [-126.6, -124.3, -122.2, -116.4, -114.2]) { M.barrier(west, x, z, 0.04 * Math.sin(x)); solid.push([x - 0.6, z, 0.35], [x + 0.6, z, 0.35]); } for (const x of [-120.7, -117.9]) { M.cone(west, x, z + 0.3 * q); solid.push([x, z + 0.3 * q, 0.2]); }
    for (const x of [-124.3, -116.4]) { west.at(x, z - 0.06 * q, q > 0 ? NORTH : SOUTH); west.dye(WHITE, 'print'); M.face(west, 0, 0.42, 0, 1.9, 0.36, pic('closed')); } who(-121.7, z + 1.1 * q, q > 0 ? 0.3 : PI - 0.3, 7); who(-117.2, z + 1.3 * q, q > 0 ? -0.2 : PI + 0.2, 7); yield;
  }
  // On the road and on the pavements beside it: something to eat, friends, a game, and three who drum. The middle stays free for bicycles.
  yield* trade(west, 'shop', -128.8, -296, EAST, 81, 5); yield; yield* trade(west, 'cart', -127.6, -250, EAST, 82, 4); yield; yield* trade(west, 'cart', -127.6, -150, EAST, 83, 4); yield; yield* trade(west, 'shop', -128.8, -96, EAST, 84, 5); yield;
  for (const [i, [x, z, n]] of ([[-116.3, -325, 4], [-116.8, -308, 3], [-116.4, -289, 4], [-116.7, -272, 3], [-116.2, -254, 4], [-116.8, -236, 3], [-116.5, -196, 4], [-116.9, -181, 3], [-116.4, -164, 4], [-116.6, -106, 3], [-116.2, -90, 4], [-116.5, -72, 3], [-126.6, -318, 3], [-127, -274, 4], [-126.8, -222, 3], [-126.7, -190, 4], [-127, -168, 3], [-126.8, -128, 4], [-126.6, -70, 3]] as const).entries()) { if (small && i % 3) continue; ring(x, z, n, i + 200, i % 4 === 2 ? 2 : i % 4 === 3 ? 3 : 1); if (i % 3 === 0) yield; }
  { const { x, z } = TRIO; for (const [i, drum] of (['snare', 'bass', 'plates'] as const).entries()) spots.push({ x: x + 0.35 * Math.abs(i - 1), z: z + (i - 1) * 1.35, yaw: WEST + (i - 1) * 0.12, does: 0, drum }); solid.push([x, z, 1]); for (let i = 0; i < 11; i++) { const a = PI + ((i - 5) / 5) * 1.32, r = 3 + 0.9 * (i % 2) + 0.4 * hash(i, 8); if (Math.abs(i - 5) < 2 && i % 2) continue; who(x + Math.cos(a) * r * 0.9, z + Math.sin(a) * r * 1.5, yawTo(-Math.cos(a), -Math.sin(a) * 1.5) + 0.3 * (hash(i, 9) - 0.5), [5, 5, 2, 0, 5][i % 5]); } floor.glow(x - 1.5, z, 4.5, 0.8); } yield;
  // Along the west wall of the stadium.
  for (const [i, z] of [-36, -16, 4, 24, 44, 64].entries()) { M.banner(west, cloth, -115, z, SOUTH, pic(i % 2 ? 'tallG' : 'tall'), 4.4); solid.push([-115, z, 0.2]); ring(-116.1, z + 8.5, 3 + (i % 2), i + 230, i % 3 === 1 ? 2 : 1); if (i % 2) flagOn(west, -114.8, z + 4, 6.2, 2.2, i % 4 === 1 ? 'flag' : 'flagW', i + 90); yield; }
  yield* trade(west, 'cart', -115.2, 16.5, WEST, 85, 4); yield;
  // Occidental Avenue: flags on strings high above the street, banners, stands on the paved ground beside it.
  for (const [i, z] of [-292, -262, -232, -202, -172, -142].entries()) { const a: P3 = [-115.9, 6.6, 0], b: P3 = [-126.6, 6.6, 1.2]; west.at(a[0], z); M.pole(west, 0, 0, 6.7, 0.05, false); west.at(b[0], z + b[2]); M.pole(west, 0, 0, 6.7, 0.05, false); solid.push([a[0], z, 0.12], [b[0], z + b[2], 0.12]); cloth.at(a[0], z); M.string(cloth, [0, 6.6, 0], [b[0] - a[0], 6.6, b[2]], 0.75, 'flags'); if (i % 2) { cloth.at(a[0], z); M.flies(cloth, 6, 1.5, 1, pic('flag'), 0.4); } } yield;
  yield* trade(west, 'shop', -100.6, -243, WEST, 71, 5); yield; yield* trade(west, 'cart', -102.4, -234.6, WEST, 72, 3); yield; yield* trade(west, 'cart', -104.4, -160, WEST, 73, 4); yield; yield* trade(west, 'truck', -80.6, -159.4, NORTH + 0.05, 74, 5, TACOS); yield;
  for (const [i, z] of [-248, -224, -200, -176, -152].entries()) { M.banner(west, cloth, i % 2 ? -105.4 : -105.9, z, SOUTH, pic(i % 2 ? 'tallG' : 'tall'), 3.6); solid.push([-105.6, z, 0.2]); } yield;
  if (!small) for (let i = 0; i < 7; i++) { M.loo(west, -102.6 + i * 1.32, -172.4, SOUTH, i % 3 === 1 ? GREEN : NAVY); solid.push([-102.6 + i * 1.32, -172.4, 0.7]); } if (!small) floor.dark(-98.6, -172.4, 0, 9.8, 1.7, 0.8); for (const [i, x] of [-101.2, -98.6, -96].entries()) who(x, -170.2 + 0.4 * i, NORTH, 0); yield;
  west.at(-99, -146, 0.12); M.twelve(west); floor.dark(-99, -146, 0.12, 3.8, 1.7, 0.75); floor.glow(-99, -147.6, 4, 0.8, 0xcfe8b0); solid.push([-100, -146, 0.7], [-98, -146, 0.7]); who(-99.3, -147.4, 0, 5); who(-98.6, -147.5, 0.1, 5); who(-97.9, -147.2, -0.1, 5); who(-99, -151.8, PI, 2); ring(-101.6, -152.6, 3, 75, 2, 0.8); yield;
  // Flags and lights over the lot and the plaza.
  for (const [x, z, h, w, name] of [[-8.6, -227.6, 7, 2.6, 'flag'], [14.4, -258.6, 7.5, 2.8, 'flagG'], [-9.6, -260, 7.5, 2.8, 'flag'], [-40.9, -161.6, 7, 2.6, 'flagG'], [64, -168.4, 7, 2.6, 'flag'], [-86, -152, 8.5, 3.6, 'flag'], [36.8, -139.5, 7, 2.6, 'flagW']] as const) flagOn(x < -80 ? west : z < -178 ? fair : plaza, x, z, h, w, name, Math.floor(h * 9 + x)); yield;
  { const rows: [Stuff, P3, P3][] = [[fair, [-10.6, 0, -252.4], [11.5, 0, -243.6]], [fair, [11.5, 0, -243.6], [-11.6, 0, -238.2]], [fair, [-11.6, 0, -238.2], [8.6, 0, -229.4]], [plaza, [-41.5, 0, -160.6], [-31.6, 0, -160.6]], [plaza, [-31.6, 0, -160.6], [-21.9, 0, -160.6]], [plaza, [-21.9, 0, -160.6], [-12.3, 0, -160.6]]], up = new Set<string>(); for (const [s, a, b] of rows) { for (const p of [a, b]) { const k = `${p[0]},${p[2]}`; if (up.has(k)) continue; up.add(k); s.at(p[0], p[2]); M.pole(s, 0, 0, 4.3, 0.035); solid.push([p[0], p[2], 0.15]); } s.at(a[0], a[2]); M.string(s, [0, 4.25, 0], [b[0] - a[0], 4.25, b[2] - a[2]], 0.045 * Math.hypot(b[0] - a[0], b[2] - a[2]), 'bulbs'); floor.glow((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, 6.5, 0.7); } } yield;
  for (const [x, z] of LIGHTS) { const s = x < -80 ? west : plaza; s.at(x, z); M.searchlight(s); floor.dark(x, z, 0, 1.6, 1.6, 0.7); solid.push([x, z, 0.75]); }
  // The aisle in the west of the lot: chairs in a ring behind the cars, coolers, children with a ball. One can still ride through.
  for (const [x, z, seed] of [[-53, -243.4, 300], [-30.6, -235.5, 301], [-68.6, -235.6, 302], [-39.4, -232.4, 303], [-77, -232.4, 304]] as const) {
    const n = 4 + (seed % 2); for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + seed, cx = x + Math.cos(a) * 1.25, cz = z + Math.sin(a) * 1.05, yaw = yawTo(-Math.cos(a), -Math.sin(a)); lot.at(cx, cz, yaw); M.chair(lot, 0, 0, 0, [NAVY, GREEN, GREY, 0x3a4046][(i + seed) % 4], 0.2); floor.dark(cx, cz, yaw, 0.8, 0.8, 0.5); if (hash(i, 3, seed) < 0.8) who(cx, cz, yaw, 4); }
    lot.at(x, z, seed); M.cooler(lot, 0, 0, 0, seed % 2 ? GREEN : NAVY, 0.4); solid.push([x, z, 0.4]); ring(x + 3.1, z + 0.4, 3, seed, seed % 2 ? 3 : 1); yield;
  }
  ring(-44.6, -236.4, 3, 310, 1); ring(-62.6, -236.6, 3, 311, 2); ring(-22, -232.6, 4, 312, 1); yield;
  // Everywhere else friends meet, wait for others and take pictures of each other.
  const meet: [number, number, number][] = [[-2.4, -150.4, 4], [1.8, -145, 3], [-1.6, -139.4, 4], [2.6, -138.4, 3], [-3.6, -133.4, 3], [33.4, -150.4, 4], [34.6, -157, 3], [46.6, -147.4, 4], [-65.6, -156, 4], [-53, -134, 4], [-56.4, -141.4, 3], [-62.4, -170.4, 3], [27.4, -164, 3], [-49, -152, 4], [-47.6, -166, 3], [32, -158, 4], [17.4, -154, 3], [2.4, -132.6, 3], [-101, -128, 4], [-98.4, -136, 3], [-85.5, -129, 4], [-83.5, -168.4, 3], [15, -174.4, 3], [36.4, -145, 3], [66.2, -170.2, 3], [-3.2, -211, 2], [8.6, -218.6, 3], [15.2, -262, 4], [-8.6, -268, 3], [-7.8, -276, 4], [-8.4, -305, 3], [-8, -331, 4], [18.6, -262.6, 3], [90.4, -268, 4], [-107, -270, 0], [-105, -211, 3], [-103.6, -186, 4], [-103.4, 104, 3], [-13, -157.6, 0], [44, -160, 3], [8, -160.5, 3], [-66, -165, 3]];
  for (const [i, [x, z, n]] of meet.entries()) if (n) { ring(x, z, n, i + 100, i % 4 === 1 ? 2 : 1); if (i % 4 === 1) who(x + 2.4, z - 1.1, yawTo(-2.4, 1.1), 2); }
  for (const [x, z, yaw] of [[-106.4, -256, WEST], [-105.6, -178.5, WEST], [-5.4, -341, 0], [15.4, -262.4, 0], [-8.4, -176.4, EAST], [19.8, -176.6, EAST], [100.8, -268.6, WEST], [-108.4, 110.8, WEST]] as const) who(x, z, yaw, 7);
  return { spots: small ? spots.filter((s, i) => s.does === 6 || s.does === 7 || s.drum || i % 3 === 0) : spots, puffs, solid };
}
