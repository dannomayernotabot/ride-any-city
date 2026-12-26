import * as THREE from 'three';
import { box, dye, join } from '../../../src/scene/models';
import { arched, group, lit } from '../../../src/landmarks/famous';
import type { Landmark } from '../../../src/landmarks/index';
import { solid } from '../../../src/landmarks/seattle';

type Parts = THREE.BufferGeometry[];

/** Rows of windows on one side of a block: dark panes that stand out a hand's breadth. z: the side they are on, w and h: size of a pane. */
function panes(p: Parts, cols: number, step: number, rows: number, floor: number, w: number, h: number, y0: number, z: number, x0 = 0, tone = 0x2b3338, turn = 0) {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) p.push(dye(box(w, h, 0.3, x0 + (i - (cols - 1) / 2) * step, y0 + j * floor + h / 2, z).rotateY(turn), tone));
}

/** Glowing letters on nothing, w by h metres. They are read from the side that `turn` faces. */
function letters(text: string, w: number, h: number, colour: number, x: number, y: number, z: number, turn = 0) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.height = 128; c.width = Math.min(2048, Math.round((128 * w) / h));
  g.fillStyle = '#fff'; g.font = '700 92px Overpass, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, 70, c.width * 0.97);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: colour, transparent: true }));
  m.position.set(x, y, z); m.rotation.y = turn;
  return m;
}

/** Ten floors of offices in cream terracotta on Woodward Avenue, the windowless hall behind them, and a sign as high as the house. */
function fox() {
  const cream = 0xd2c09c, pale = 0xe2d5b8, brick = 0x9a7a5c, dark = 0x2b3338, red = 0xa8281f, p: Parts = [], glass: Parts = [], front = -51, W = 61, H = 37;
  p.push(dye(box(W, H, 20, 0, H / 2, front + 10), cream), dye(box(W - 1, 30, 82, 0, 15, 10), brick), dye(box(34, 7, 22, 0, 33, 32), brick));
  p.push(dye(box(W + 1.4, 1.2, 21.6, 0, H + 0.2, front + 10), pale), dye(box(W + 0.7, 0.8, 20.8, 0, 8.6, front + 10), pale), dye(box(W + 0.5, 0.6, 20.6, 0, 29.4, front + 10), pale));
  // Pillars from the second floor to the top, with an arch over the last two floors between each pair.
  for (let i = 0; i <= 12; i++) p.push(dye(box(1.1, 28, 0.7, -W / 2 + 0.6 + (i * (W - 1.2)) / 12, 23, front - 0.2), pale));
  for (let i = 0; i < 12; i++) {
    const x = -W / 2 + 0.6 + ((i + 0.5) * (W - 1.2)) / 12;
    for (let j = 0; j < 6; j++) for (const s of [-0.95, 0.95]) glass.push(dye(box(1.35, 2.1, 0.3, x + s, 10.8 + j * 3.15, front - 0.05), dark));
    p.push(arched(3.9, 6.6, 0.4, 2.9, 4.2, 0, pale).translate(x, 30, front - 0.15));
    glass.push(dye(box(2.9, 5.6, 0.25, x, 32.8, front - 0.05), dark));
    if (Math.abs(x) > 9) glass.push(dye(box(4, 5, 0.3, x, 3.1, front - 0.05), 0x34424a));
  }
  panes(glass, 5, 3.6, 7, 3.6, 1.5, 2.1, 10.6, W / 2 + 0.05, -front - 10, dark, Math.PI / 2);
  panes(glass, 5, 3.6, 7, 3.6, 1.5, 2.1, 10.6, W / 2 + 0.05, front + 10, dark, -Math.PI / 2);
  // The canopy over the doors, with its rows of bulbs, and the upright sign above it.
  p.push(dye(box(17, 3.4, 6.2, 0, 6.6, front - 3), red), dye(box(17.6, 0.35, 6.8, 0, 8.4, front - 3), 0xd9a83a), dye(box(17.6, 0.35, 6.8, 0, 4.9, front - 3), 0xd9a83a), dye(box(2.6, 25, 3.6, 0, 22, front - 2.4), red));
  for (const s of [-1, 1]) for (const z of [-0.6, -4.2]) p.push(dye(box(0.35, 25.4, 0.35, s * 1.35, 22, front + z), 0xd9a83a));
  glass.push(dye(box(14, 4.4, 0.3, 0, 2.4, front - 0.1), 0x4a3a28));
  const bulbs: Parts = [];
  for (let i = 0; i < 24; i++) for (const y of [5.4, 7.9]) bulbs.push(dye(box(0.22, 0.22, 0.12, -8.05 + i * 0.7, y, front - 6.18), 0xffe2a0));
  for (let i = 0; i < 34; i++) for (const s of [-1, 1]) bulbs.push(dye(box(0.12, 0.22, 0.22, s * 1.36, 10 + i * 0.72, front - 4.3), 0xffe2a0));
  const lights = new THREE.Group();
  lights.add(new THREE.Mesh(join(bulbs), new THREE.MeshBasicMaterial({ vertexColors: true })), letters('FOX', 9, 2.7, 0xfff0c8, 0, 6.65, front - 6.2, Math.PI));
  // One letter above the other on both sides of the sign, for those who come along the avenue.
  for (const s of [-1, 1]) ['F', 'O', 'X'].forEach((c, i) => lights.add(letters(c, 3.4, 6.4, 0xfff0c8, s * 1.36, 30 - i * 7.6, front - 2.4, (s * Math.PI) / 2)));
  return group(solid(p, 0.75, 0), solid(glass, 0.18, 0.4), lights);
}

export default [
  { name: 'Fox Theatre', lat: 42.338329, lon: -83.052679, clear: 20, look: 60, build: fox, move: (o, _, night) => lit(o, night, 0xffc890, 0.12) },
] satisfies Landmark[];
