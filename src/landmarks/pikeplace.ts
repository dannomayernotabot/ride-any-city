import * as THREE from 'three';
import type { Landmark } from './index';
import { rect, type P2, type P3 } from './kit';

// The clock in seattle.ts is the survey point. x follows First Avenue, z goes down Pike to the bay.
export const corner: P2[] = [[-40.4, -39.5], [-12, -39], [-12, -15.1], [-40.4, -6.7]];
export const sanitary: P2[] = [[-76.7, -39.5], corner[0], corner[3], [-46, -6], [-76.7, -4.8]];
export const triangle: P2[] = [[-112.6, -0.6], [-68.1, -0.3], [-67.8, 0.8], [-112.9, 14.4]];
export const economy = rect(37.8, 34.2, 35.2, -22.5);
export const theatre: P2[] = [[16.4, 0.2], [53.5, 0.2], [53.5, 9.1], [35.3, 9.1], [35.3, 21.5], [16.4, 21.5]];
// The Arcade turns sixteen degrees away from the grid.
export function frame(a: P2, b: P2) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz), c = dx / length, s = dz / length;
  const at = (x: number, z: number): P2 => [a[0] + x * c - z * s, a[1] + x * s + z * c];
  const pt = (x: number, y: number, z: number): P3 => [a[0] + x * c - z * s, y, a[1] + x * s + z * c];
  return { at, pt, length };
}
export type Frame = ReturnType<typeof frame>;
export const grid = frame([0, 0], [1, 0]), arcade = frame([0, 0], [0.96126, -0.27564]);

export const main: P2[] = [arcade.at(-99.7, 6.7), arcade.at(-5.6, 6.7), [0.6, 8.2], [13.8, 8.2], [13.8, 22.4], [5.7, 22.4], [5.7, 40.2],
  [-4.3, 40.2], [-4.3, 39.3], [-22.1, 39.3], [-22.1, 35.7], [-64, 35.7], [-64, 38], [-94, 38]];
export const north: P2[] = [[-213.8, 61.9], [-163.3, 46.5], arcade.at(-109, -0.8), arcade.at(-103, 6.7), [-94, 38], [-101.8, 38.4], [-155.5, 54.3],
  [-158.5, 69.9], [-179.8, 76.6], [-177, 60.7], [-193.6, 66], [-196.1, 64], [-212, 68.2]];
export const terrace: P2[] = [[-226, 91.3], [-123.6, 58.6], [-124.1, 111.3], [-135.5, 111.3], [-135.5, 107.5], [-152.2, 107.5], [-217.8, 120.7]];

// The open end turns out towards Virginia Street. Leave room to swing a bike around the last counter.
export const bay = (i: number) => -3 - i * 7.42;
export const width = (i: number) => i % 3 === 2 ? 4.7 : 7.35;
export const grade = (x: number) => 0.25 + 0.072 * Math.min(10, Math.max(0, -x - 5)) - 0.012 * Math.max(0, -x - 34) - 0.018 * Math.max(0, -x - 73);
const stands: P2[][] = [];
const stall = (x: number, z: number, w: number, d: number) => stands.push(rect(w, d, x, z).map(([u, v]) => arcade.at(u, v)));
stall(-0.52, 1.36, 1.55, 0.62);
for (const x of [-7.6, -3.8, 3.8, 7.6]) stands.push(rect(0.54, 0.54, x, -0.6), rect(0.42, 0.42, x, 7));
for (let i = 0; i < 13; i++) {
  const x = bay(i);
  stall(x, 5.5, 7.42, 2.44);
  if (i) stall(x, -0.49, width(i), 2.25);
  for (const z of [0.5, 4.45]) stall(x - 3.71, z, 0.36, 0.36);
}

const c = Math.cos(42 * Math.PI / 180), s = Math.sin(42 * Math.PI / 180);
export function level(x: number, z: number, street: number) {
  const f = Math.min(1, (z + 5.35) / 4, (6 - x) / 2, (x + 110) / 7);
  return street + Math.max(0, grade(x) - street) * Math.max(0, f);
}
const visit: NonNullable<Landmark['visit']> = (o, time, night, east, south, world, sound) => {
  const x = east * c + south * s, z = south * c - east * s;
  const d = Math.hypot(Math.max(0, x - 12, -x - 219), Math.max(0, -z - 15, z - 45));
  if (d > 200) { o.visible = false; return false; }
  o.visible = true;
  const state = o.userData;
  if (!state.loading) {
    state.loading = true;
    const p = o.position;
    world.walkways.push((u, v, ground) => {
      const a = u - p.x, b = v - p.z, l = a * c + b * s, w = b * c - a * s;
      if (l > -110 && l < 6 && w > -5.35 && w < 6.7) return p.y + level(l, w, ground - p.y);
    });
    const land = (l: number, w: number) => world.land(p.x + c * l - s * w, p.z + s * l + c * w) - p.y;
    import('./market/hall').then(({ build }) => { if (o.parent?.parent) state.tick = build(o, land, sound); })
      .catch((e) => { state.loading = false; console.warn('Market', e); });
  }
  state.tick?.(x, z, time, night);
  return x > -104 && x < 5 && z > -1.5 && z < 6.7;
};

// Only one district mesh. The map takes circular exclusions, so use several small ones to keep
// First & Pine, the buildings on Western and the apartments south of Post Alley.
function clearing(x: number, z: number, clear: number): Landmark {
  return { name: 'Market footprint', lat: 47.60863 - (x * 0.848048 + z * 0.529919) / 111320,
    lon: -122.34065 + (x * 0.529919 - z * 0.848048) / 75051, clear, build: () => new THREE.Group() };
}

export const PIKEPLACE: Landmark[] = [
  { name: 'Pike Place Market', lat: 47.60863, lon: -122.34065, look: 58, clear: 27,
    body: [main, economy, corner, sanitary, triangle, theatre, north, terrace, ...stands], build: () => new THREE.Group(), visit },
  clearing(26, -12, 25), clearing(-45, -1, 31), clearing(-91, 6, 21), clearing(-179, 87, 52),
];
