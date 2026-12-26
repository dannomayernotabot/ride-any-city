import type { TileData } from './types';

/** What drives around. size: across, and along with up; the same body makes a small car and a tall one. */
export const KINDS: { body: string; size: [number, number]; long: number; wide: number }[] = [
  { body: 'saloon', size: [0.97, 1], long: 4.6, wide: 1.85 },
  { body: 'hatchback', size: [0.99, 1.13], long: 4.55, wide: 1.85 },
  { body: 'hatchback', size: [0.92, 1], long: 4.05, wide: 1.75 },
  { body: 'pickup', size: [0.95, 1], long: 5.75, wide: 2.05 },
  { body: 'offroad', size: [0.92, 0.97], long: 4.75, wide: 2.05 },
  { body: 'truck', size: [0.94, 1], long: 6.3, wide: 2.3 },
  { body: 'bus', size: [1, 0.97], long: 11.8, wide: 2.6 },
  { body: 'ambulance', size: [0.92, 0.97], long: 6.8, wide: 2.3 },
  { body: 'fire', size: [0.9, 0.95], long: 9.9, wide: 2.5 },
];

/** How many of a thousand cars are of each kind. Americans drive tall cars and pickups, Europeans and Japanese small ones. */
const STREETS: Record<string, number[]> = { us: [270, 370, 100, 170, 35, 35, 14, 4, 2], ca: [260, 370, 140, 150, 25, 35, 14, 4, 2], au: [240, 330, 210, 130, 30, 40, 14, 4, 2], mx: [340, 240, 260, 80, 15, 40, 20, 4, 1], br: [300, 220, 370, 50, 5, 30, 20, 4, 1], cn: [440, 330, 150, 8, 7, 40, 20, 4, 1], in: [280, 220, 420, 8, 12, 35, 20, 4, 1], jp: [300, 210, 410, 0, 0, 60, 15, 4, 1], '': [270, 260, 380, 6, 9, 50, 20, 4, 1] };
/** Which kind a car is, from a number between 0 and 1 that belongs to it. Buses, ambulances and fire engines don't stand parked along the street, and seldom does a lorry. */
export function kindOf(cc: string, seed: number, parked = false): number {
  const s = STREETS[cc] ?? STREETS[''], n = parked ? 5 : s.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += s[i];
  let v = seed * sum, k = 0;
  while (k < n - 1 && (v -= s[k]) >= 0) k++;
  return k;
}
export const parkedBody = (cc: string, seed: number) => KINDS[kindOf(cc, Math.fround(seed), true)];

export const COLOURS = [0xe4e5e3, 0xe4e5e3, 0xe4e5e3, 0xdcdedd, 0xdedbd2, 0x101113, 0x101113, 0x15171a, 0x121416, 0x4b4f53, 0x4b4f53, 0x5d6165, 0x393c40, 0xa3a7aa, 0xa3a7aa, 0x8b9093, 0x1b2a40, 0x24374f, 0x3f566d, 0x5c1518, 0x7b1a1c, 0x2c3a33, 0x6f6759];
export const paintIndex = (seed: number) => Math.floor(seed * 997 % COLOURS.length);

/** Keep the same one-number description for the wheels, paint and collision lines.
 * Every US body spans at least one full turn through the colours. */
export const PARKED = STREETS.us.slice(0, 5);
const total = PARKED.reduce((a, b) => a + b);
const first = PARKED.map((_, k) => Math.ceil(PARKED.slice(0, k).reduce((a, b) => a + b, 0) * 997 / total));
export function parkedSeed(kind: number, paint: number, seed: number) {
  const start = first[kind];
  return Math.fround((start + (paint - start % COLOURS.length + COLOURS.length) % COLOURS.length + .1 + .8 * seed) / 997);
}

/** Both sides and the centre, from bumper to bumper. The rider tests the whole box. */
export function parkedLines(cc: string, cars: ArrayLike<number>, i: number, out: number[] | Float32Array, at: number, x0 = 0, z0 = 0) {
  const x = cars[i] - x0, z = cars[i + 2] - z0, s = Math.sin(cars[i + 3]), c = Math.cos(cars[i + 3]);
  const { long, wide } = parkedBody(cc, cars[i + 5]), h = long / 2;
  for (const o of [-wide / 2, 0, wide / 2]) {
    out[at++] = x + c * o - s * h; out[at++] = z + s * o + c * h;
    out[at++] = x + c * o + s * h; out[at++] = z + s * o - c * h;
  }
}

type Curb = Pick<TileData, 'tx' | 'ty' | 'x' | 'z' | 'size' | 'kerb' | 'cars' | 'solid' | 'fixed'>;
export const SPACING = 40;

/** Workers build squares independently. Only change the incoming cars, before
 * indexing their collision lines, so an occupied street never changes under the rider. */
export function joinCurbs(d: Curb, tile: (x: number, y: number) => Curb | undefined) {
  const { cars, solid, fixed, kerb = 0 } = d, near: number[] = [];
  const edge = (x: number, z: number) => Math.max(d.x - x, d.z - z, x - d.x - d.size, z - d.z - d.size);
  const body = (seed: number) => {
    const k = kindOf('us', seed, true);
    return k === 1 || k === 2 ? (1 << 1) | (1 << 2) : 1 << k;
  };
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if (x || z) {
    const q = tile(d.tx + x, d.ty + z);
    if (!q?.kerb) continue;
    for (let j = 0; j < q.kerb; j += 7) if (edge(q.cars[j], q.cars[j + 2]) < SPACING)
      near.push(q.cars[j], q.cars[j + 2], body(q.cars[j + 5]));
  }
  if (!near.length) return;
  // Resolve the closest spaces first. Cars farther inland are fixed too.
  const order: number[] = [];
  for (let i = 0; i < kerb; i += 7) {
    const depth = -edge(cars[i], cars[i + 2]);
    if (depth < SPACING) order.push(i);
    else if (depth < 2 * SPACING) near.push(cars[i], cars[i + 2], body(cars[i + 5]));
  }
  order.sort((a, b) => edge(cars[b], cars[b + 2]) - edge(cars[a], cars[a + 2]));
  let empty = false;
  for (const i of order) {
    const x = cars[i], z = cars[i + 2], seed = cars[i + 5];
    let used = 0;
    for (let j = 0; j < near.length; j += 3) if ((near[j] - x) ** 2 + (near[j + 1] - z) ** 2 < SPACING ** 2) used |= near[j + 2];
    if (used & body(seed)) {
      const kind = PARKED.findIndex((_, k) => !(used & (1 << k)));
      if (kind < 0) { cars[i + 5] = -1; empty = true; continue; }
      cars[i + 5] = parkedSeed(kind, paintIndex(seed), seed);
      parkedLines('us', cars, i, solid, fixed + i / 7 * 12);
    }
    near.push(x, z, body(cars[i + 5]));
  }
  if (!empty) return;
  let end = kerb;
  for (let i = kerb - 7; i >= 0; i -= 7) if (cars[i + 5] < 0) {
    const at = fixed + i / 7 * 12;
    cars.copyWithin(i, i + 7); solid.copyWithin(at, at + 12); end -= 7;
  }
  const removed = (kerb - end) / 7;
  d.kerb = end; d.cars = cars.subarray(0, cars.length - removed * 7); d.solid = solid.subarray(0, solid.length - removed * 12);
}
