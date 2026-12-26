// The whole game runs in metres around the place you start from: x is east, z is south, y is up.
// Web Mercator keeps angles, so one scale factor for the starting latitude is enough for a city.

export const Z = 14;
export const TILES = 2 ** Z;
const EARTH = 40075016.68557849;

export interface Origin { lat: number; lon: number; x: number; y: number; scale: number }

export const mercX = (lon: number) => (lon + 180) / 360;
export const mercY = (lat: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
export const lonOf = (x: number) => x * 360 - 180;
export const latOf = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

export function originAt(lat: number, lon: number): Origin {
  return { lat, lon, x: mercX(lon), y: mercY(lat), scale: EARTH * Math.cos((lat * Math.PI) / 180) };
}
export const toLocal = (o: Origin, lat: number, lon: number): [number, number] =>
  [(mercX(lon) - o.x) * o.scale, (mercY(lat) - o.y) * o.scale];
export const toLatLon = (o: Origin, x: number, z: number): [number, number] =>
  [latOf(z / o.scale + o.y), lonOf(x / o.scale + o.x)];

export const tileSize = (o: Origin, z = Z) => o.scale / 2 ** z;
export const tileCorner = (o: Origin, tx: number, ty: number, z = Z): [number, number] =>
  [(tx / 2 ** z - o.x) * o.scale, (ty / 2 ** z - o.y) * o.scale];
export const tileAt = (o: Origin, x: number, z: number): [number, number] =>
  [Math.floor((x / o.scale + o.x) * TILES), Math.floor((z / o.scale + o.y) * TILES)];

export function hash(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** A colour between two others. */
export function tint(a: number, b: number, t: number): number {
  const c = (s: number) => Math.round(mix((a >> s) & 255, (b >> s) & 255, t)) << s;
  return c(16) | c(8) | c(0);
}

/** Metres between two points, good enough within a city. */
export const distance = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) * 111320;

/** Distance to a segment, including its ends. */
export function gap(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}

/**
 * Lays a car on the ground. at: how high the ground is so far ahead and so far to the right of its middle. The body follows both axles, and is lifted
 * until no wheel is in the ground and the floor of the car clears the crest of a hill.
 */
export function standing(at: (ahead: number, right: number) => number, axle = 1.35, side = 0.75): [y: number, pitch: number, lean: number] {
  const a = at(axle, -side), b = at(axle, side), c = at(-axle, -side), d = at(-axle, side), mean = (a + b + c + d) / 4;
  // Four points hardly ever lie in one plane: two wheels opposite each other stand higher than the plane by this much.
  return [Math.max(mean + Math.abs(a - b - c + d) / 4, at(0, 0) - 0.12), Math.atan2((a + b - c - d) / 2, axle * 2), Math.atan2((b + d - a - c) / 2, side * 2)];
}
