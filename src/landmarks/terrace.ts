import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, dye, group, lights, made, type P2, type P3, type Parts, plate, prism, rod, shine } from './kit';

// The pavilion of the Olympic Sculpture Park: a long hall of glass on the edge of the upper terrace, under a roof folded from
// steel, with a passage from Western Avenue below its low wing. The land around it is built in worker/terraces.ts.

const FLOOR = 16.03, FRONT = -10.5, STEEL = 0x8d9496, DARK = 0x2c3133, GLASS = 0x5d7074;
const hall: P2[] = [[-27.3, FRONT], [27.3, FRONT], [23.7, 12.6], [-23.4, 5.8]], wing: P2[] = [[-23, -10.8], [-49.4, -9.2], [-50.6, -0.6], [-37.6, 2.9], [-23, 5.6]];
/** Where the roof is folded: along the front, its height there, and how far back along the rear wall the same fold ends. */
const FOLDS: P3[] = [[-28.6, 7.1, -24.4], [-17.5, 8.9, -14.6], [-8.2, 6.7, -6.4], [4.6, 9.2, 3.8], [13.2, 7.2, 12.4], [28.6, 8.5, 25]];
const high = (x: number) => { for (let i = 1; i < FOLDS.length; i++) if (x <= FOLDS[i][0]) { const [a, y, ] = FOLDS[i - 1], [b, z] = FOLDS[i]; return y + ((z - y) * (x - a)) / (b - a); } return 8.5; };
const rear = (x: number) => 5.8 + ((x + 23.4) / 47.1) * 6.8;

/** A slab between four corners, so thick downwards. */
function sheet(p: P3[], thick: number, colour: number): THREE.BufferGeometry {
  const q = p.map(([x, y, z]): P3 => [x, y - thick, z]), out: number[] = [], face = (a: P3, b: P3, c: P3, d: P3) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  face(p[0], p[1], p[2], p[3]); face(q[3], q[2], q[1], q[0]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(p[j], p[i], q[i], q[j]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.computeVertexNormals();
  return dye(g, colour);
}

function pavilion(): THREE.Object3D {
  const steel: Parts = [], stone: Parts = [prism(hall, -7, 0.02, 0xa8a49a)], glass: Parts = [], dark: Parts = [], glow: Parts = [];
  for (let i = 1; i < FOLDS.length; i++) {
    const [a, y, c] = FOLDS[i - 1], [b, z, d] = FOLDS[i];
    steel.push(sheet([[a, y + 0.3, FRONT - 2.6], [c, 5.2, rear(c) + 0.7], [d, 5.2, rear(d) + 0.7], [b, z + 0.3, FRONT - 2.6]], 0.34, i % 2 ? 0x9ba1a2 : 0x868d90));
  }
  // The front of glass follows the folds. Slender posts carry it.
  const s = new THREE.Shape([[27, 0.1], ...[...FOLDS].reverse().map(([x, y]) => [Math.max(-27, Math.min(27, x)), y - 0.1]), [-27, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)));
  glass.push(plate(s, 0.06, FRONT, GLASS));
  for (let x = -27; x <= 27.1; x += 1.8) dark.push(dye(box(0.07, high(x) - 0.05, 0.2, x, (high(x) - 0.05) / 2, FRONT - 0.06), DARK));
  for (const y of [0.12, 2.7, 5.3]) dark.push(dye(box(54, 0.07, 0.14, 0, y, FRONT - 0.04), DARK));
  // Both ends are of glass too, the wall to the street is closed.
  for (const [[ax, az], [bx, bz]] of [[hall[1], hall[2]], [hall[3], hall[0]]] as const) {
    const n = 11, at = (t: number): P2 => [ax + (bx - ax) * t, az + (bz - az) * t], top = (z: number, x: number) => { const t = (z - FRONT) / (rear(x) - FRONT); return high(Math.sign(x) * 27) * (1 - t) + 4.9 * t - 0.15; };
    for (let i = 0; i < n; i++) { const [x, z] = at(i / n), [u, v] = at((i + 1) / n); glass.push(sheet([[x, top(z, x), z], [u, top(v, u), v], [u, 0, v], [x, 0, z]], 0.02, GLASS)); dark.push(dye(bar([x, 0, z], [x, top(z, x), z], 0.05, 0.05, 4), DARK)); }
  }
  steel.push(prism([hall[2], hall[3], [hall[3][0], hall[3][1] - 0.3], [hall[2][0], hall[2][1] - 0.3]], -2, 5, STEEL));
  for (let i = 0; i <= 26; i++) { const x = -23.4 + (47.1 * i) / 26; steel.push(dye(box(0.06, 5, 0.12, x, 2.5, rear(x) + 0.05), 0x767d80)); }
  // The low wing over the passage.
  steel.push(prism(wing, 3.5, 3.95, 0x8f9698)); stone.push(prism(wing.map(([x, z]): P2 => [x * 0.997, z * 0.97]), 3.42, 3.5, 0xc9c4b8));
  for (const [x, z] of [[-47.5, -7.8], [-48.6, -2], [-39, -8.6], [-39, 1.6], [-30.5, -9], [-30.5, 3]]) dark.push(dye(rod(0.09, 0.09, 6.4, x, -2.9, z), DARK));
  for (const x of [-22, -12, 0, 9, 21]) glow.push(dye(box(6, 0.05, 0.12, x, Math.min(high(x - 3), high(x + 3)) - 0.42, FRONT + 0.6), 0xffe2b4));
  for (const x of [-44, -35, -27]) glow.push(dye(box(3, 0.04, 0.1, x, 3.4, -4), 0xffe2b4));
  return group(made(steel, 'steel'), made(stone, 'concrete'), made(glass, 'glass'), made(dark, 'paint'), lights(glow, 0xffc880));
}

export default [
  { name: 'Olympic Sculpture Park pavilion', lat: 47.616454, lon: -122.354250, look: 210.8, clear: 16, body: [hall, ...[[-47.5, -7.8], [-48.6, -2], [-39, -8.6], [-39, 1.6]].map(([x, z]): P2[] => [[x - 0.12, z - 0.12], [x + 0.12, z - 0.12], [x + 0.12, z + 0.12], [x - 0.12, z + 0.12]])], build: pavilion,
    fit: (o) => { o.position.y = FLOOR; }, move: (o, _, night) => shine(o, night, 3) },
] satisfies Landmark[];
