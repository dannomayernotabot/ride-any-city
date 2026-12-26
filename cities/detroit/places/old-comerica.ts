import * as THREE from 'three';
import { bar, box, dye, join } from '../../../src/scene/models';
import { group } from '../../../src/landmarks/famous';
import type { Landmark } from '../../../src/landmarks/index';
import { solid } from '../../../src/landmarks/seattle';

type Parts = THREE.BufferGeometry[];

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

/** What the map leaves out of the ballpark: the scoreboard, the lights and the gate. The stands come from the map. */
function ballpark() {
  const steel = 0x3e4a46, green = 0x23352f, p: Parts = [], lamps: Parts = [], signs = new THREE.Group(), field: [number, number] = [6, 22];
  // Everything is made looking to the north and then turned to its bearing.
  const put = (g: THREE.BufferGeometry, colour: number, x: number, z: number, look: number, to = p) => to.push(dye(g.rotateY((-look * Math.PI) / 180).translate(x, 0, z), colour));
  for (const [x, z] of [[-86, -30], [-60, -78], [0, -98], [62, -78], [96, -14], [-80, 52], [84, 58]] as const) {
    const look = (Math.atan2(field[0] - x, -(field[1] - z)) * 180) / Math.PI;
    for (const a of [-1, 1]) for (const b of [-1, 1]) put(bar([a * 1.9, 0, b * 1.9], [a * 0.9, 46, b * 0.9], 0.24, 0.18, 5), steel, x, z, look);
    for (let y = 3, i = 0; y < 44; y += 4.6, i++) for (const b of [-1, 1]) { const w = 1.9 - y / 46, s = i % 2 ? 1 : -1; put(bar([-s * w, y, b * w], [s * w, y + 4.6, b * w], 0.1, 0.1, 4), steel, x, z, look); put(bar([b * w, y, -s * w], [b * w, y + 4.6, s * w], 0.1, 0.1, 4), steel, x, z, look); }
    put(box(13, 8.4, 0.5, 0, 48, -0.6), steel, x, z, look);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) put(box(1, 1, 0.3, (i - 4) * 1.38, 44.9 + j * 1.55, -1), 0xf4f3ea, x, z, look, lamps);
  }
  const bx = 78, bz = 66, look = 318, turn = (-look * Math.PI) / 180;
  put(box(62, 15, 2.4, 0, 21, 0), green, bx, bz, look); put(box(26, 6, 2, 0, 31.4, 0), green, bx, bz, look); put(box(63, 0.7, 3, 0, 28.7, 0), 0xc9c4b4, bx, bz, look);
  for (let i = -4; i <= 4; i++) for (const z of [0, 3]) put(bar([i * 6.6, 0, z + 0.6], [i * 6.6, 14, 0.6], 0.32, 0.32, 5), steel, bx, bz, look);
  put(box(34, 11.4, 0.2, 0, 21, -1.3), 0x101a22, bx, bz, look, lamps); for (const s of [-1, 1]) put(box(11.6, 11.4, 0.2, s * 24, 21, -1.3), 0x16302a, bx, bz, look, lamps);
  const board = new THREE.Group(); board.position.set(bx, 0, bz); board.rotation.y = turn;
  board.add(letters('COMERICA PARK', 24, 3.6, 0xf3efe2, 0, 31.4, -1.1, Math.PI), letters('1  2  3  4  5  6  7  8  9    R  H  E', 31, 2, 0xf0d58a, 0, 25, -1.45, Math.PI), letters('VISITORS   0  0  1  0  0  2  0  0', 31, 2, 0xf0d58a, 0, 21, -1.45, Math.PI), letters('DETROIT    2  0  0  0  1  0  0  1', 31, 2, 0xf0d58a, 0, 17.4, -1.45, Math.PI));
  signs.add(board);
  return group(solid(p, 0.6, 0.15), new THREE.Mesh(join(lamps), new THREE.MeshBasicMaterial({ vertexColors: true })), signs);
}

export default [
  { name: 'Comerica Park', lat: 42.339116, lon: -83.048647, build: ballpark },
] satisfies Landmark[];
