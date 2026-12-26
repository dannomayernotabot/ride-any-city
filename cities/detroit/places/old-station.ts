import * as THREE from 'three';
import { box, dye, rod } from '../../../src/scene/models';
import { arched, group, lit } from '../../../src/landmarks/famous';
import type { Landmark } from '../../../src/landmarks/index';
import { solid } from '../../../src/landmarks/seattle';

type Parts = THREE.BufferGeometry[];

/** Rows of windows on one side of a block: dark panes that stand out a hand's breadth. z: the side they are on, w and h: size of a pane. */
function panes(p: Parts, cols: number, step: number, rows: number, floor: number, w: number, h: number, y0: number, z: number, x0 = 0, tone = 0x2b3338, turn = 0) {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) p.push(dye(box(w, h, 0.3, x0 + (i - (cols - 1) / 2) * step, y0 + j * floor + h / 2, z).rotateY(turn), tone));
}

/** The station of 1913: a waiting hall with three great arches, and eighteen floors of offices behind it. */
function central() {
  const stone = 0xcfc2a4, pale = 0xdcd1b7, brick = 0xb9a582, dark = 0x2b3338, p: Parts = [], glass: Parts = [], D = 21, F = -D / 2, W = 105;
  // The tower: a middle part between two ends that stand out a little.
  p.push(dye(box(W, 60, D, 0, 30, 0), brick));
  for (const s of [-1, 1]) p.push(dye(box(21, 63, D + 2.4, s * 42.2, 31.5, 0), brick), dye(box(22.4, 1.3, D + 4, s * 42.2, 63.6, 0), pale));
  p.push(dye(box(64, 1.3, D + 2.2, 0, 60.4, 0), pale), dye(box(W + 0.8, 1, D + 1.6, 0, 22, 0), pale), dye(box(W + 0.6, 0.9, D + 1.2, 0, 50.5, 0), pale));
  for (const [s, turn] of [[1, 0], [1, Math.PI]] as const) {
    panes(glass, 19, 3.25, 9, 3.05, 1.35, 1.95, 23.4, F * s - 0.08, 0, dark, turn);
    panes(glass, 19, 3.25, 2, 4, 1.7, 2.9, 51.6, F * s - 0.08, 0, dark, turn);
    for (const e of [-42.2, 42.2]) { panes(glass, 5, 3.5, 9, 3.05, 1.45, 1.95, 23.4, F - 1.28, e, dark, turn); panes(glass, 5, 3.5, 2, 4.4, 1.8, 3.2, 51.8, F - 1.28, e, dark, turn); }
    // Half columns in front of the top floors.
    for (let i = 0; i <= 19; i++) p.push(dye(rod(0.42, 0.36, 9, (i - 9.5) * 3.25, 51, F - 0.25, 8).rotateY(turn), pale));
  }
  for (const s of [-1, 1]) for (let j = 0; j < 9; j++) for (const z of [-6, -2, 2, 6]) glass.push(dye(box(0.3, 1.95, 1.4, s * (W / 2 + 0.25), 24.4 + j * 3.05, z), dark));
  // The hall. From the middle of the tower it reaches 39 metres to the front.
  const front = -38.6, H = 20.5;
  for (const x of [-16.4, 0, 16.4]) {
    p.push(arched(16.4, H, 3.4, 10.6, 10.2, front + 1.7, stone).translate(x, 0, 0));
    glass.push(dye(box(10.6, 15.6, 0.3, x, 7.8, front + 2.3), 0x35424a));
    for (const m of [-3.5, -1.75, 0, 1.75, 3.5]) p.push(dye(box(0.18, 15.2, 0.25, x + m, 7.6, front + 2.1), 0x565a55));
    for (const y of [4.4, 7.4, 10.4, 13]) p.push(dye(box(10.6, y === 4.4 ? 0.7 : 0.2, 0.3, x, y, front + 2.1), y === 4.4 ? 0x6b6a5f : 0x565a55));
    for (const m of [-3.5, 0, 3.5]) glass.push(dye(box(2, 3, 0.4, x + m, 1.6, front + 1.9), 0x3a2c20));
  }
  // Pairs of columns between the arches carry the cornice.
  for (const x of [-24.6, -8.2, 8.2, 24.6]) for (const e of [-1.05, 1.05]) p.push(dye(rod(0.82, 0.7, 14.2, x + e, 1.7, front - 0.8, 14), pale), dye(box(1.95, 1.7, 1.95, x + e, 0.85, front - 0.8), stone), dye(box(1.9, 0.9, 1.9, x + e, 16.2, front - 0.8), pale));
  p.push(dye(box(52.6, 1.7, 3.2, 0, 17.4, front - 0.1), pale), dye(box(54, 0.7, 4.4, 0, 18.6, front - 0.2), pale), dye(box(50, 2.2, 1.6, 0, 20.2, front + 1.2), stone), dye(box(49.2, 16, 24, 0, 8, front + 15.4), stone));
  // Its long roof, with a gable to each side.
  const s = new THREE.Shape(); s.moveTo(-12.6, 0); s.lineTo(12.6, 0); s.lineTo(0, 6.4); s.closePath();
  p.push(dye(new THREE.ExtrudeGeometry(s, { depth: 48, bevelEnabled: false }).translate(0, 0, -24).rotateY(Math.PI / 2).translate(0, 20.2, front + 15.6), 0x6f7a72));
  // Lower wings left and right of it.
  for (const e of [-1, 1]) {
    p.push(dye(box(13.6, 14.5, 25, e * 31.4, 7.25, front + 15.4), stone), dye(box(14.6, 0.8, 26, e * 31.4, 14.7, front + 15.4), pale));
    for (const x of [-4, 0, 4]) glass.push(dye(box(2.2, 4.4, 0.4, e * 31.4 + x, 4, front + 2.8), dark), dye(box(2.2, 2.4, 0.4, e * 31.4 + x, 10.2, front + 2.8), dark));
  }
  p.push(dye(box(104, 9, 46, 0, 4.5, 33), brick), dye(box(66, 0.9, 5, 0, 0.45, front - 2.4), pale), dye(box(70, 0.45, 8, 0, 0.22, front - 2.8), pale));
  return group(solid(p, 0.85, 0), solid(glass, 0.18, 0.4));
}

export default [
  { name: 'Michigan Central Station', lat: 42.328805, lon: -83.0777, clear: 70, look: 17, build: central, move: (o, _, night) => lit(o, night, 0xffc27a, 0.12) },
] satisfies Landmark[];
