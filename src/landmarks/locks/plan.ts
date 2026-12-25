// The Ballard Locks as numbers: where every wall, gate and step is, how high the water stands and when the gates move.
// The map builder, the model, the boats, the people and the floor under the rider all read this one plan, so they cannot disagree. No three.js in here.
// The frame: u runs along the large lock toward the lake (bearing 110), v across it toward Magnolia (bearing 200), in metres from the middle.
// Outlines from OpenStreetMap, heights from the public elevation service of the USGS (NAVD 88), which is also what the game's land and water stand on.

export const LAT = 47.66565, LON = -122.3977, LOOK = 20;
const C = Math.cos((LOOK * Math.PI) / 180), S = Math.sin((LOOK * Math.PI) / 180);
/** From the plan to metres east and south of the middle, and back. */
export const outward = (u: number, v: number): [number, number] => [u * C - v * S, u * S + v * C];
export const inward = (x: number, z: number): [number, number] => [x * C + z * S, z * C - x * S];

/** The salt water, the lake, the top of the high walls, and the low guide walls and paths at the salt side. */
export const SALT = 0, LAKE = 5, TOP = 6.93, LOW = 4;
/** The floor of the room where one watches the salmon, and the square above it. */
export const ROOM = 2.6, PLAZA = 7;

export type Ring = number[];
/** Tops of walls: closed outlines, u and v by turns. The recesses take the gates when they stand open. */
export const NORTH: Ring = [-69.1, -32.3, -64.2, -32.3, -64.2, -33.7, -48.6, -33.7, -48.6, -32.3, 49.9, -32.3, 49.9, -33.7, 65.4, -33.7, 65.4, -32.3, 186.4, -32.3, 186.4, -34.9, 203.2, -34.9, 203.2, -32.3, 244, -32.3, 244, -41.5, 236, -41.5, 236, -48.5, 219, -48.5, 219, -41.5, 127, -41.5, 127, -40.2, -69.1, -40.2];
export const MIDDLE: Ring = [-70, -8, -63.7, -8, -63.7, -6.6, -48.6, -6.6, -48.6, -7.9, 49.8, -7.6, 49.8, -6.2, 65.4, -6.2, 65.4, -7.5, 186.8, -7.4, 186.8, -5.9, 203.2, -5.9, 203.2, -7.2, 238.5, -7.1, 241.8, -7.1, 242.9, -5.7, 242, -3.4, 211.6, 2.9, 106.7, 2.5, 48.2, 2.4, 48.2, 1.5, 41.4, 1.5, 41.4, 2.4, 3.6, 2.4, 3.6, 1.4, -3.2, 1.4, -3.2, 2.1, -70, 1.8];
export const SOUTH: Ring = [-6.8, 11.5, -3.2, 11.5, -3.2, 12.4, 3.6, 12.4, 3.6, 11.5, 41.2, 11.6, 41.2, 12.5, 48.2, 12.5, 48.2, 11.6, 62.6, 11.6, 133.2, 16.9, 134.4, 18.1, 132.9, 19.3, 62.4, 14.1, 50.9, 20.8, 38.7, 20.8, 38.7, 18.3, -6.8, 18];
/** The low ones: beside the north shore, before the middle wall, before the south wall. */
export const NORTH_LOW: Ring = [-177, -33.6, -93.7, -33.6, -92.3, -32.3, -69.1, -32.3, -69.1, -40.2, -92.3, -40.2, -178, -41.2];
export const MIDDLE_LOW: Ring = [-202, -8.1, -70, -8.1, -70, 1.8, -72.3, 1.8, -95.8, -2.2, -107.8, -4.3, -202, -4.4];
export const SOUTH_LOW: Ring = [-76.9, 15, -70.4, 14.3, -22.6, 11.2, -6.8, 11.5, -6.8, 18, -15.8, 17.9, -22.7, 13.6, -76.7, 17.4, -77.9, 16.1];
/** Steps between two heights: from u0 at the height a to u1 at the height b, between v0 and v1. */
export const STEPS = [
  { u0: -74.4, u1: -69.1, v0: -39.6, v1: -36, a: LOW, b: TOP, n: 17 },
  { u0: -74.4, u1: -70, v0: -6, v1: -2.6, a: LOW, b: TOP, n: 17 },
  { u0: -11.6, u1: -6.8, v0: 13.2, v1: 16.6, a: LOW, b: TOP, n: 17 },
] as const;
/** The dam: six gates between seven piers, a footbridge on the salt side and the bridge for the machines above the gates. */
export const DAM = { v0: 20.8, v1: 88.3, walk: [39.7, 42.5], works: [43.2, 47.8], sill: 48, high: 9.4, bays: 6 } as const;
/** The way from the dam to the hill, which bridges the fish ladder, and the square over the viewing room. */
export const BRIDGE: Ring = [36.5, 88.3, 48.5, 88.3, 48.5, 98, 36.5, 98];
export const SQUARE: Ring = [36.5, 98, 72.4, 98, 72.4, 103.5, 36.5, 103.5];
/** Its paving goes on over the land of the map, a hand's breadth above it. It begins early, because the water of the map ends in a rough line. */
export const APRON = { u0: 36.4, u1: 75, v0: 103.5, v1: 111 } as const;
/** The fish ladder: pools in two rows, from the salt water up to the lake. */
export const LADDER = { u0: 20, u1: 70.4, v0: 89.4, v1: 97.4, pools: 21 } as const;
/** Down to the viewing room, and the room itself. Its windows look north into the ladder. */
export const DOWN = { u0: 17, u1: 38, v0: 98, v1: 101, a: LOW, b: ROOM } as const;
/** From the square one first rides west along the hill, down to a landing at the salt water, and there turns round to the ramp. */
export const LEG = { u0: 16.5, u1: 36.5, v0: 101.5, v1: 104.7, a: LOW, b: PLAZA } as const, LANDING: Ring = [7.4, 97.8, 17, 97.8, 17, 101, 16.5, 101, 16.5, 104.7, 7.4, 104.7];
export const CHAMBER: Ring = [38, 98.2, 66, 98.2, 66, 103.8, 38, 103.8];

/** Where the model builds everything itself: the map puts only water there. */
export const BASINS: Ring[] = [
  [-207, -12, -207, -1, -70, 6, 250, 6, 250, -12],
  [-84, 9, -84, 21, 36, 24, 36, 87, -2, 87, -2, 97.2, 7, 97.2, 7, 105.1, 36.4, 105.1, 36.4, 104.6, 74.5, 104.6, 74.5, 90, 56, 86, 56, 24, 137, 22, 137, 13, 62, 9],
  [-179, -30, -179, -39, -66, -38, -66, -30],
  [-68, -30, -68, -38, 126.6, -38, 134, -43, 214, -43, 214, -50, 244.5, -50, 244.5, -30],
  // The long guide walls out in the water, west and east.
  [-174, -34, -174, -45, -382, -54, -568, -137, -572, -130, -566, -122, -380, -38], [244, -27, 244, -40, 502, -73, 505, -61],
];
/** Middle lines of those two guide walls. */
export const GUIDES: Ring[] = [[-178, -40.6, -356, -45.6, -380, -46.4, -404, -57.6, -432.5, -70.7, -503.3, -102.8, -566, -131], [244, -35, 256, -32.6, 503, -67]];

/** One pair of gates: the two hinges and where the leaves meet. They point to the lake, so its water presses them shut. */
export interface Pair { a: [number, number]; b: [number, number]; tip: [number, number] }
/** A lock: its two pairs, the second of its round at which it starts for a visitor (boats come in from the lake through the large one then, just before its gates close), and the seconds for a swing of the gates, for boats to leave and enter, and for the water. */
export interface Lock { name: 'large' | 'small'; west: Pair; east: Pair; v0: number; v1: number; swing: number; stay: number; fill: number; shift: number }
export const LARGE: Lock = { name: 'large', west: { a: [-63.2, -33.1], b: [-63.2, -7.2], tip: [-57.4, -20.1] }, east: { a: [50.9, -33.1], b: [50.9, -6.8], tip: [56.7, -20] }, v0: -32.3, v1: -7.8, swing: 14, stay: 84, fill: 62, shift: 232 };
export const SMALL: Lock = { name: 'small', west: { a: [-2.6, 1.8], b: [-2.6, 12], tip: [0.4, 6.9] }, east: { a: [41.9, 1.9], b: [41.9, 12.1], tip: [44.9, 7] }, v0: 2.4, v1: 11.55, swing: 9, stay: 52, fill: 40, shift: 56 };
/** The upper pair of the large lock stands open, because only its western half is in use. */
export const IDLE: Pair = { a: [187.4, -34.1], b: [187.4, -6.6], tip: [193.7, -20.2] };

const ease = (t: number) => t * t * (3 - 2 * t), part = (t: number, from: number, long: number) => Math.min(1, Math.max(0, (t - from) / long));
export const roundOf = (l: Lock) => 2 * (l.swing * 2 + l.stay + l.fill);
/** Seconds into the round: 0 is when the western pair begins to open; half a round later the eastern one does. */
export const clockOf = (l: Lock, t: number) => { const r = roundOf(l); return (((t + l.shift) % r) + r) % r; };
export interface State { /** Height of the water. */ level: number; /** How far each pair stands open, 0 to 1. */ west: number; east: number; /** 1 while the water rises, -1 while it falls. */ flow: number; /** Whether boats may pass that pair. */ goWest: boolean; goEast: boolean; clock: number }
/** Everything about a lock at a time in seconds. */
export function stateOf(l: Lock, time: number): State {
  const half = roundOf(l) / 2, clock = clockOf(l, time), east = clock >= half, t = east ? clock - half : clock, open = ease(part(t, 0, l.swing)) * (1 - ease(part(t, l.swing + l.stay, l.swing))), f = part(t, l.swing * 2 + l.stay, l.fill);
  // The water runs fast at first and slower as both sides become level.
  const done = 1 - (1 - f) ** 1.8, go = t > l.swing && t < l.swing + l.stay - 6;
  return { level: SALT + (LAKE - SALT) * (east ? 1 - done : done), west: east ? 0 : open, east: east ? open : 0, flow: f > 0 && f < 1 ? (east ? -1 : 1) : 0, goWest: go && !east, goEast: go && east, clock };
}
/** How far a hinge has turned: the way a leaf points, in the plan, from its hinge. 0 shut, 1 in the recess of the wall. */
export function leafOf(p: Pair, side: 'a' | 'b', open: number): { u: number; v: number; long: number; yaw: number } {
  const [u, v] = p[side], shut = Math.atan2(p.tip[1] - v, p.tip[0] - u);
  return { u, v, long: Math.hypot(p.tip[0] - u, p.tip[1] - v), yaw: shut * (1 - open) };
}

export const inside = (r: ArrayLike<number>, u: number, v: number) => {
  let is = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > v !== r[j + 1] > v && u < ((r[j] - r[i]) * (v - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) is = !is;
  return is;
};
/** How far a point is from a line, and how far along it that is. */
const beside = (a: readonly number[], b: readonly number[], u: number, v: number) => { const x = b[0] - a[0], y = b[1] - a[1], t = part((u - a[0]) * x + (v - a[1]) * y, 0, x * x + y * y); return Math.hypot(a[0] + x * t - u, a[1] + y * t - v); };
/** Half the width of the way over a gate. */
export const TREAD = 0.95;
/** Which pair of gates somebody stands on. */
export const gateAt = (u: number, v: number): Pair | undefined => v > 13.2 ? undefined : [LARGE.west, LARGE.east, SMALL.west, SMALL.east].find((p) => v > p.a[1] - 0.9 && v < p.b[1] + 0.9 && Math.min(beside(p.a, p.tip, u, v), beside(p.b, p.tip, u, v)) < TREAD);

/** All floors of the model at a spot, the highest first. `shut` says whether one may walk over that pair; `land` is the ground of the map. */
export function floorAt(u: number, v: number, y: number, shut: (p: Pair) => boolean, land: number): number | undefined {
  if (u < -205 || u > 246 || v < -50 || v > APRON.v1) return;
  let best: number | undefined;
  const is = (h: number) => { if (h < y + 1.3 && (best === undefined || h > best)) best = h; };
  for (const s of STEPS) if (u > s.u0 - 0.2 && u < s.u1 + 0.2 && v > s.v0 && v < s.v1) is(s.a + (s.b - s.a) * part(u, s.u0, s.u1 - s.u0));
  for (const r of [NORTH, MIDDLE, SOUTH]) if (inside(r, u, v)) is(TOP);
  for (const r of [NORTH_LOW, MIDDLE_LOW, SOUTH_LOW]) if (inside(r, u, v)) is(LOW);
  const gate = gateAt(u, v);
  if (gate && shut(gate)) is(TOP + 0.03);
  if (v > 20 && v < 89 && u > DAM.walk[0] + 0.25 && u < DAM.walk[1] - 0.15) is(TOP);
  if (inside(BRIDGE, u, v)) is(TOP + (PLAZA - TOP) * part(v, 88.3, 9.7));
  if (inside(SQUARE, u, v)) is(v > 101 ? PLAZA + (Math.max(land, PLAZA) - PLAZA) * part(v, 101, APRON.v0 - 101) : PLAZA);
  if (u > APRON.u0 && u < APRON.u1 && v >= APRON.v0) is(land + 0.07);
  if (inside(CHAMBER, u, v)) is(ROOM);
  if (u > DOWN.u0 && u <= DOWN.u1 && v > DOWN.v0 && v < DOWN.v1) is(DOWN.a + (DOWN.b - DOWN.a) * part(u, DOWN.u0, DOWN.u1 - DOWN.u0));
  if (inside(LANDING, u, v)) is(LOW);
  if (u > LEG.u0 && u < LEG.u1 && v > LEG.v0 && v < LEG.v1) is(LEG.a + (LEG.b - LEG.a) * part(u, LEG.u0, LEG.u1 - LEG.u0));
  // Where the land of the map comes up to a wall, the higher of the two counts.
  return best !== undefined && land > best && land < y + 1.3 && !basin(u, v) ? undefined : best;
}
/** The viewing room with the lower end of its ramp, where walls stand on both sides. */
const CELLAR: Ring = [24, 97.9, 37.8, 97.9, 37.8, 98.5, 65.7, 98.5, 65.7, 103.5, 37.8, 103.5, 37.8, 101, 24, 101];
/** How much of the way back from the rider at (u, v, y) to the camera at (a, b) is free, from 0 to 1: of the machine bridge beside the walk over the dam, and of the walls of the viewing room. */
export function behind(u: number, v: number, y: number, a: number, b: number): number {
  if (y > TOP - 1) return v > DAM.v0 && v < DAM.v1 && u < DAM.walk[1] && a > DAM.walk[1] - 0.1 ? Math.max(0, (DAM.walk[1] - 0.1 - u) / (a - u)) : 1;
  if (!inside(CELLAR, u, v)) return 1;
  for (let i = 1; i <= 16; i++) { const x = u + ((a - u) * i) / 16; if (x > 24 && !inside(CELLAR, x, v + ((b - v) * i) / 16)) return (i - 1) / 16; }
  return 1;
}
/** Whether the map holds only water here, because the model stands in it. */
export const basin = (u: number, v: number) => BASINS.some((r) => inside(r, u, v));

/** The same with the chambers between the walls, where no way of the map leads either. */
export const works = (u: number, v: number) => basin(u, v) || (u > -75 && u < 205 && v > -38 && v < 13) || (u > 10 && u < 75 && v > 86 && v < 101);

/** How high the land lies on both shores. One row for each distance from the middle, one column for each u. */
const SHORES = [
  { us: [-170, -140, -110, -90, -78, -66, -50, -25, 0, 30, 60, 90, 130], vs: [44, 49, 56, 62, 70, 80, 95], h: [
    [3.9, 3.9, 3.9, 3.9, 6.9, 6.9, 6.9, 6.9, 6.9, 6.9, 6.9, 6.9, 6.86],
    [3.9, 3.9, 3.9, 3.9, 6.9, 6.9, 6.9, 6.9, 6.9, 6.9, 6.9, 6.9, 6.86],
    [7.14, 9.13, 9.48, 9.16, 9.3, 9.5, 9.73, 9.11, 8.25, 7.5, 7.05, 7.1, 6.89],
    [9.28, 11.05, 11.27, 11.38, 11.2, 11.46, 11.25, 10.43, 9.03, 7.9, 7.17, 7.18, 6.88],
    [13.24, 14.83, 14.59, 14.28, 14.2, 14.08, 13.32, 11.48, 9.87, 7.9, 7.18, 7.08, 6.94],
    [15.61, 15.56, 15.14, 15.06, 14.8, 14.51, 13.36, 11.74, 10.05, 7.7, 7.32, 7.37, 6.91],
    [16.14, 15.6, 15.36, 15.5, 15.1, 15.18, 14.84, 13.16, 10.68, 7.94, 7.66, 7.6, 6.96]] },
  // The shore path of Commodore Park runs level behind its sea wall. The hill begins some metres behind the path and not right beside it,
  // or the wide squares of the ground would catch it here and there and throw the path into waves.
  { us: [-240, -220, -200, -180, -160, -140, -120, -100, -80, -60, -44, -28, 0, 17, 30, 40, 55, 66, 75, 95], vs: [92, 96, 101, 106, 112, 118, 126], h: [
    [9.6, 9.5, 8.4, 6.8, 5.8, 5.3, 4.95, 4.7, 4.5, 4.45, 4.35, 4.1, 4.2, 3.8, 6.6, 6.95, 6.95, 6.95, 6.6, 5],
    [9.6, 9.5, 8.4, 6.8, 5.8, 5.3, 4.95, 4.7, 4.5, 4.45, 4.35, 4.15, 4.3, 3.9, 6.6, 6.95, 6.95, 6.95, 6.6, 5],
    [9.7, 9.6, 8.5, 6.9, 5.85, 5.35, 5, 4.75, 4.55, 4.5, 4.45, 4.45, 6.2, 4.3, 6.7, 6.95, 6.95, 6.95, 6.8, 5],
    [10, 10.2, 9.4, 7.6, 6.2, 5.7, 5.3, 5.1, 5.1, 5.4, 5.6, 6.3, 9.2, 7.4, 6.95, 6.95, 6.95, 6.95, 6.95, 5],
    [10.5, 11.2, 11.5, 10, 8.1, 9.7, 9.5, 9.3, 8.8, 7.8, 8.1, 9.5, 11.2, 9.2, 6.4, 6.95, 6.95, 7, 7.4, 6.21],
    [10.7, 11.3, 12.1, 12.4, 10.5, 13.6, 13.8, 13.6, 12.9, 10.5, 10.3, 11.44, 13.81, 12.4, 8.2, 8.2, 8.4, 9.2, 11.4, 8.01],
    [12.18, 12.24, 12.2, 12.74, 13, 12.6, 13.84, 15.4, 15.2, 12.82, 12.75, 13.28, 12.91, 12.12, 12.15, 12.12, 11.74, 10.8, 12.71, 11.53]] },
];
const step = (a: number[], v: number): [number, number] => { let i = 0; while (i < a.length - 2 && a[i + 1] < v) i++; return [i, part(v, a[i], a[i + 1] - a[i])]; };
/** The true height of the land at a spot, and how much it counts against what the map measured, from 0 to 1. */
export function shoreAt(u: number, v: number): [height: number, share: number] {
  const north = v < 0, s = SHORES[north ? 0 : 1], [i, a] = step(s.us, u), k = north ? -v : v, [j, b] = step(s.vs, k), h = s.h;
  const [vs0, vs1] = north ? [14, 80] : [80, 118], share = part(k, vs0 - 14, 6) * (1 - part(k, vs1, north ? 15 : 10)) * part(u, s.us[0] - 20, 20) * (1 - part(u, s.us[s.us.length - 1], 18));
  const y = (q: number) => h[q][i] + (h[q][i + 1] - h[q][i]) * a;
  return [y(j) + (y(j + 1) - y(j)) * b, share];
}
/** How high the water of the map stands near the locks: the lake above them, the sea below, and no slope in between. The model lays its own water over the last step.
 *  The map knows heights only every 13 metres, so that step is up to 18 metres long. Beside the viewing room, which lies below the lake, it begins behind the room. */
export const waterAt = (u: number, v: number): number | undefined => (u > -260 && u < 150 && v > -52 && v < (u > 30 ? 118 : 106) ? (u < (v > 78 ? 84.5 : 72) ? SALT : LAKE) : undefined);

/** Trees that truly stand on the open lawns above the quay. The others there are taken away. */
const TREES = [-118, -70, -150, -45, -133, -43, -120, -43, -73, -61, -60, -57, -60, -44, -73, -52, -26, -44, -11, -43, 2, -50, 16, -51, 22, -51, 11, -41.5, 2, -69, 26, -62, -79, -46, -75, -45, -97, -41, -126, -43, -141, -44, -158, -61, -31, -45];
/** The mown lawns. From space they lie half under crowns, so the map takes them for the floor of a wood or for asphalt. */
export const LAWNS: Ring[] = [[-186, -40, 112, -40, 112, -80, -186, -80], [-30, 104.8, 36.3, 104.8, 36.3, 111.2, 76, 111.2, 76, 104.8, 98, 104.8, 98, 115, -30, 115]];
/** What the gardeners planted: rows from one point to another, how high, and every how many metres. A hedge is one piece. */
export const BEDS: { from: [number, number]; to: [number, number]; high: number; every: number; hedge?: boolean; up?: number }[] = [
  { from: [-63, -42.9], to: [-48, -42.9], high: 0.72, every: 1.5, hedge: true }, { from: [-34.5, -42.9], to: [-21, -42.9], high: 0.72, every: 1.5, hedge: true }, { from: [-9, -42.9], to: [1.5, -42.9], high: 0.72, every: 1.5, hedge: true },
  { from: [-11.5, -42.2], to: [1, -42.2], high: 0.42, every: 0.62 }, { from: [28, -42.4], to: [38, -42.4], high: 0.45, every: 0.62 }, { from: [66, -42.4], to: [69.5, -42.4], high: 0.45, every: 0.62 },
  // In the two round planters on the square.
  ...[45, 69].flatMap((u) => [{ from: [u - 0.95, 107.3], to: [u + 0.95, 107.3], high: 0.6, every: 0.6, up: 0.5 }, { from: [u - 0.75, 108.1], to: [u + 0.75, 108.1], high: 0.7, every: 0.7, up: 0.5 }] as { from: [number, number]; to: [number, number]; high: number; every: number; up: number }[]),
  { from: [41.6, -43.7], to: [48.2, -43.7], high: 0.95, every: 1.05 }, { from: [55.8, -43.7], to: [62.4, -43.7], high: 0.95, every: 1.05 }, { from: [40.6, -46], to: [40.6, -58], high: 1.05, every: 1.2 }, { from: [63.4, -46], to: [63.4, -58], high: 1.05, every: 1.2 },
];
/** Whether nothing may grow here: on the works, on the paths beside them, and on the lawns where one sits and watches. */
export function open(u: number, v: number): boolean {
  if (u > -207 && u < 250 && v > -42 && v < 24) return true;
  if (basin(u, v) || (u > 12 && u < 74 && v > 86 && v < 108)) return true;
  if (u < -136 || u > 40 || v < -73 || v > -30) return false;
  for (let i = 0; i < TREES.length; i += 2) if (Math.hypot(TREES[i] - u, TREES[i + 1] - v) < 3.2) return false;
  return true;
}

/** The tall lamps on the quay and on the middle wall, two rows of [v, every u], and the old round lanterns in the garden. The map lays their pools of light on the ground. */
export const MASTS: [v: number, us: number[]][] = [[-39.72, [-64, -34.5, 7, 41, 80, 115, 150, 184, 220]], [-5.32, [-66, -31, 4, 38, 73, 108, 143, 178, 214]]];
export const LANTERNS: [number, number][] = [[-66, -45], [-66, -66], [-35, -46], [-16, -44], [2, -43], [29, -44], [39, -56], [65, -53], [-17, 112], [5, 108], [27, 107]];

/** The part of the railway bridge that stands raised, so there is no deck: both tracks, between these two v. */
export const RAISED = { u0: -392, u1: -340, v0: -78, v1: 5.5 } as const;
