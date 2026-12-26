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

/** A point for the camera, or the saddle with the direction of the bicycle. */
export interface Probe { x: number; z: number; bike?: { yaw: number; lean?: number } }
export const SHOULDER = .42;

/** Project the bicycle onto both faces of a vehicle. The rear tyre reaches
 * .88 m back. In front, the cables reach .91 m and the grips sweep out
 * nearly .40 m either side of the steering axis when turned. Keep the old
 * .42 m shoulder clearance riding straight alongside a parked car. */
export function contact(p: Probe, r: number, x: number, z: number, yaw: number, half: number, wide: number) {
  const dx = p.x - x, dz = p.z - z;
  if (dx * dx + dz * dz > (half + 3) ** 2) return;
  const fx = Math.sin(yaw), fz = -Math.cos(yaw);
  let a = dx * fx + dz * fz, b = dz * fx - dx * fz, end = half + r, side = wide / 2 + r;
  if (p.bike) {
    // A round-ended strip from -.50 to .66. Test its own side too: a
    // bumper just clear of the grips mustn't catch the rider on a slant.
    const s = Math.sin(p.bike.yaw - yaw), c = Math.cos(p.bike.yaw - yaw);
    const lean = Math.abs(p.bike.lean ?? 0);
    const across = b * c - a * s, edge = r + lean + half * Math.abs(s) + wide / 2 * Math.abs(c) - Math.abs(across);
    if (edge <= 0) return;
    a += .08 * c; b += .08 * s;
    end += .58 * Math.abs(c) + lean * Math.abs(s); side += .58 * Math.abs(s) + lean * Math.abs(c);
    if (edge < Math.min(end - Math.abs(a), side - Math.abs(b))) {
      const e = across < 0 ? -1 : 1;
      return { depth: edge, x: Math.cos(p.bike.yaw) * e, z: Math.sin(p.bike.yaw) * e };
    }
  }
  end -= Math.abs(a); side -= Math.abs(b);
  if (end <= 0 || side <= 0) return;
  const e = (end < side ? a : b) < 0 ? -1 : 1;
  return end < side ? { depth: end, x: fx * e, z: fz * e } : { depth: side, x: -fz * e, z: fx * e };
}

// Metres back from the nose and out from each side, measured on the near
// meshes. High mirrors clear the bars and shoulders unless the bike rises.
type Side = [from: number, to: number, out: number, bottom?: number];
const MIRRORS: Side[] = [
  [1.4, 1.56, .06], [1.52, 1.77, .15], [1.36, 1.58, .13], [1.72, 1.89, .18], [1.46, 1.55, .15],
  [.83, 1.1, .06], [0, 3.3, .12, 2.09], [1.32, 1.5, .14], [.9, 1.07, .09],
];
const EXTRA = {
  bus: [-.24, .25, .23, 1.79], van: [.98, 1.16, .21], lorry: [1.66, 1.84, .18, 1.93],
  garbage: [7.6, 9, .15], joint: null, other: null,
} satisfies Record<string, Side | null>;
/** Both the rider and the driver must stop at the same surface. The buses
 * in coach.ts carry a rack ahead of the nose, the dustcart a bin behind. */
export function movingContact(p: Probe, r: number, x: number, z: number, yaw: number, half: number, wide: number, model: number | keyof typeof EXTRA, rise = 0) {
  if (!p.bike) return contact(p, r * .6, x, z, yaw, half, wide);
  const front = model === 'bus' ? .27 : model === 'joint' ? 1.15 : .07, rear = model === 'garbage' ? .46 : .07, shift = (front - rear) / 2;
  const fx = Math.sin(yaw), fz = -Math.cos(yaw), bx = x + fx * shift, bz = z + fz * shift, end = half + (front + rear) / 2;
  const body = contact(p, r, bx, bz, yaw, end, wide);
  const extra = typeof model === 'number' ? MIRRORS[model] : EXTRA[model];
  if (!extra) return body;
  const [from, to, out, bottom] = extra, at = half - (from + to) / 2;
  if (bottom && rise + 1.65 < bottom) return body;
  const side = contact(p, r, x + fx * at, z + fz * at, yaw, (to - from) / 2, wide + out * 2);
  if (!side || !body) return side ?? body;
  // At the join, sliding off the end of a mirror can leave the wheel
  // inside the door. Clear both faces in one push.
  return contact(p, r, bx, bz, yaw, end, wide + out * 2);
}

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

/** Test a segment against both axes of the parked car and the segment's own normal.
 * Allow for the mirrors and bumpers before measuring the walk past them. */
export function parkedBox(cc: string, cars: Float32Array, i: number, walk = 0) {
  const x = cars[i], z = cars[i + 2], u = Math.cos(cars[i + 3]), v = Math.sin(cars[i + 3]);
  const car = parkedBody(cc, cars[i + 5]), w = car.wide / 2 + .2 + walk, h = car.long / 2 + .1 + walk;
  return (a: number, b: number, c: number, d: number) => {
    const ax = (a - x) * u + (b - z) * v, az = (b - z) * u - (a - x) * v;
    const bx = (c - x) * u + (d - z) * v, bz = (d - z) * u - (c - x) * v;
    return Math.min(ax, bx) <= w && Math.max(ax, bx) >= -w && Math.min(az, bz) <= h && Math.max(az, bz) >= -h &&
      Math.abs(ax * bz - az * bx) <= w * Math.abs(bz - az) + h * Math.abs(bx - ax);
  };
}

type Parking = Pick<Curb, 'cars' | 'solid' | 'kerb' | 'fixed'>;
function removeCars(d: Parking, remove: (i: number) => boolean) {
  const { cars, solid, fixed, kerb = 0 } = d;
  let to = 0, end = kerb;
  for (let i = 0; i < cars.length; i += 7) {
    if (remove(i)) { if (i < kerb) end -= 7; continue; }
    if (to !== i) {
      cars.copyWithin(to, i, i + 7);
      const from = fixed + i / 7 * 12;
      solid.copyWithin(fixed + to / 7 * 12, from, from + 12);
    }
    to += 7;
  }
  if (to === cars.length) return;
  d.kerb = end; d.cars = cars.subarray(0, to); d.solid = solid.subarray(0, fixed + to / 7 * 12);
}

/** Mixing a row or joining two curbs can put a longer vehicle in the same bay.
 * Check its final size against mapped walls before indexing its three lines. */
export function clearWalls(d: Parking, cc: string, walls: { get(x: number, z: number): number[] }) {
  const { cars, solid } = d;
  removeCars(d, i => {
    const near = walls.get(cars[i], cars[i + 2]);
    if (!near.length) return false;
    const hits = parkedBox(cc, cars, i);
    return near.some(j => hits(solid[j], solid[j + 1], solid[j + 2], solid[j + 3]));
  });
}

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
  if (empty) removeCars(d, i => cars[i + 5] < 0);
}
