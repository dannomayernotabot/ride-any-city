import * as THREE from 'three';
import { bar, box, dye, join, rod } from '../../src/scene/models';
import { arched, group, lit } from '../../src/landmarks/famous';
import type { Landmark } from '../../src/landmarks/index';
import { solid } from '../../src/landmarks/seattle';

type P3 = [number, number, number];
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

/** The "Cathedral of Finance" of 1929: orange brick with bands of coloured tile, stepped at the top. */
function guardian() {
  const brick = 0xb4683f, light = 0xc98352, p: Parts = [], glass: Parts = [], tile = [0xd9cda8, 0x2f7f74, 0xc9512f, 0xe0b04a];
  // x runs along the street, 83 metres; the taller end, to the north, is at positive x.
  const block = (x: number, w: number, d: number, y0: number, y1: number) => {
    p.push(dye(box(w, y1 - y0, d, x, (y0 + y1) / 2, 0), brick));
    const n = Math.max(2, Math.round(w / 3.3)), m = Math.max(2, Math.round(d / 3.3)), rows = Math.floor((y1 - y0 - 1) / 3.75);
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) p.push(dye(box(0.95, y1 - y0 + 0.8, 0.6, x - w / 2 + (i * w) / n, (y0 + y1) / 2 + 0.4, (s * d) / 2 + s * 0.22), light));
    for (let i = 0; i <= m; i++) for (const s of [-1, 1]) p.push(dye(box(0.6, y1 - y0 + 0.8, 0.95, x + (s * w) / 2 + s * 0.22, (y0 + y1) / 2 + 0.4, -d / 2 + (i * d) / m), light));
    // Build one storey of windows and lift copies into place. Thousands of separate boxes stalled the ride.
    const panes: Parts = [];
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) panes.push(dye(box((w / n) * 0.56, 2.1, 0.2, x - w / 2 + ((i + 0.5) * w) / n, 0, (s * d) / 2 + s * 0.06), 0x2d3439));
    for (let i = 0; i < m; i++) for (const s of [-1, 1]) panes.push(dye(box(0.2, 2.1, (d / m) * 0.56, x + (s * w) / 2 + s * 0.06, 0, -d / 2 + ((i + 0.5) * d) / m), 0x2d3439));
    const row = join(panes);
    for (let j = 0; j < rows; j++) glass.push(row.clone().translate(0, y0 + 1 + j * 3.75 + 1.1, 0));
    // A crown of tiles.
    tile.forEach((c, i) => p.push(dye(box(w + 0.5, 0.42, d + 0.5, x, y1 - 2.6 + i * 0.62, 0), c)));
  };
  block(0, 83, 25, 9, 88); block(3, 72, 22.5, 88, 104); block(24, 32, 25.4, 9, 122); block(24, 25, 20, 122, 136); block(24, 17, 14.5, 136, 146); block(-28, 18, 20, 88, 117); block(-28, 12, 14, 117, 124);
  p.push(dye(box(84, 9, 26, 0, 4.5, 0), 0x8d6a5c), dye(box(84.6, 0.7, 26.6, 0, 9.1, 0), tile[0]), dye(rod(0.16, 0.06, 26, 24, 146, 0, 6), 0xc7cbcc));
  // The entrance on Griswold Street: a stepped arch filled with tile.
  for (let i = 0; i < 4; i++) p.push(arched(15 - i * 1.7, 19 - i * 1.7, 0.7, 9.6 - i * 1.1, 9 - i * 0.5, -13.9 + i * 0.35, [light, tile[1], tile[0], tile[2]][i]).translate(24, 0, 0));
  glass.push(dye(box(6.6, 11.4, 0.3, 24, 5.7, -13.1), 0x26343a));
  for (let i = -6; i <= 6; i++) if (Math.abs(i * 6.2 - 24) > 9) glass.push(dye(box(4.2, 5.4, 0.3, i * 6.2, 4, -13.1), 0x2a3338));
  return group(solid(p, 0.8, 0), solid(glass, 0.2, 0.35));
}

const STEEL = 0x46554f, HALF = 282, TOP = 116, ROAD = 47, SIDE = 8.6;
/** Two legs of steel lattice under a sign. */
function gate() {
  const p: Parts = [], half = (y: number) => 5.4 - (y / TOP) * 2.2;
  for (const x of [-SIDE, SIDE]) {
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.push(dye(bar([x + a * 1.35, 0, b * half(0)], [x + a * 1.1, TOP, b * half(TOP)], 0.55, 0.42, 5), STEEL));
    for (let y = 2, i = 0; y < TOP - 5; y += 6.8, i++) for (const a of [-1, 1]) { const s = i % 2 ? 1 : -1; p.push(dye(bar([x + a * 1.25, y, -s * half(y)], [x + a * 1.25, y + 6.8, s * half(y + 6.8)], 0.22, 0.22, 4), STEEL), dye(box(0.4, 0.45, half(y) * 2, x + a * 1.25, y, 0), STEEL)); }
  }
  for (const [y, h] of [[ROAD - 5, 5], [80, 3.4], [TOP - 4, 6]]) p.push(dye(box(SIDE * 2, h, 3, 0, y, 0), STEEL));
  for (const [a, b] of [[50, 78], [82, 110]]) for (const s of [-1, 1]) p.push(dye(bar([-SIDE * s, a, 0], [SIDE * s, b, 0], 0.5, 0.5, 5), STEEL));
  for (const s of [-1, 1]) p.push(dye(bar([-SIDE * s, 4, 0], [SIDE * s, 40, 0], 0.55, 0.55, 5), STEEL));
  for (const x of [-SIDE, SIDE]) p.push(dye(box(6.5, 7, 15, x, 2, 0), 0xa9a498));
  // The name of the bridge glows red between the tops of the legs.
  const sign = new THREE.Group();
  for (const side of [-1, 1]) sign.add(letters('AMBASSADOR  BRIDGE', 30, 3.75, 0xe2432f, 0, TOP + 4.4, side * 0.4, side < 0 ? Math.PI : 0));
  p.push(dye(box(31, 0.3, 0.6, 0, TOP + 2.2, 0), STEEL), dye(box(31, 0.3, 0.6, 0, TOP + 6.5, 0), STEEL));
  for (let i = -5; i <= 5; i++) p.push(dye(box(0.2, 5, 0.3, i * 3, TOP + 3.6, 0), STEEL));
  return group(solid(p, 0.6, 0.15), sign);
}
/** The main cables with their hangers, straight stays down to the shore, and the truss below the road. */
function ropes() {
  const p: Parts = [], at = (z: number) => ROAD + 5 + (TOP - ROAD - 5) * (z / HALF) ** 2, road = (z: number) => ROAD - 0.6 - 6 * (z / HALF) ** 2 * 0.3, step = 9.4;
  for (const x of [-SIDE, SIDE]) {
    for (let i = -30; i < 30; i++) {
      const z = i * step, e = z + step, a: P3 = [x, at(z), z], b: P3 = [x, at(e), e];
      p.push(dye(bar(a, b, 0.3, 0.3, 6), STEEL), dye(bar(a, [x, road(z), z], 0.07, 0.07, 4), STEEL));
      p.push(dye(bar([x, road(z) - 5.4, z], [x, road(e), e], 0.2, 0.2, 4), STEEL), dye(bar([x, road(z) - 5.4, z], [x, road(z), z], 0.2, 0.2, 4), STEEL));
      p.push(dye(bar([x, road(z), z], [x, road(e), e], 0.4, 0.4, 4), STEEL), dye(bar([x, road(z) - 5.4, z], [x, road(e) - 5.4, e], 0.4, 0.4, 4), STEEL));
    }
    for (const s of [-1, 1]) p.push(dye(bar([x, TOP, s * HALF], [x, 26, s * (HALF + 270)], 0.3, 0.3, 6), STEEL));
  }
  return group(solid(p, 0.6, 0.15));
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

/** Hitsville U.S.A.: a white house with a studio in the garage, and its neighbour. */
function hitsville() {
  const white = 0xf0eee6, blue = 0x2c62a8, slate = 0x55585c, dark = 0x2b3338, p: Parts = [], glass: Parts = [], front = -8;
  for (const [x, wall] of [[-6.6, white], [6.8, 0x9a5a44]] as const) {
    p.push(dye(box(10.4, 6.6, 15, x, 3.3, 0), wall), dye(box(10.9, 0.3, 15.5, x, 6.7, 0), white));
    const s = new THREE.Shape(); s.moveTo(-5.6, 0); s.lineTo(5.6, 0); s.lineTo(0, 4.1); s.closePath();
    p.push(dye(new THREE.ExtrudeGeometry(s, { depth: 15.8, bevelEnabled: false }).translate(x, 6.8, -7.9), slate));
    const g = new THREE.Shape(); g.moveTo(-5, 0); g.lineTo(5, 0); g.lineTo(0, 3.6); g.closePath();
    p.push(dye(new THREE.ExtrudeGeometry(g, { depth: 0.2, bevelEnabled: false }).translate(x, 6.8, front - 0.02), wall), dye(box(1.3, 2.2, 1.3, x + 2.6, 10.4, 3), 0x8a4a38));
    glass.push(dye(box(1.4, 1.1, 0.2, x, 8.6, front - 0.06), dark));
    for (const e of [-3, 3]) { glass.push(dye(box(1.7, 1.7, 0.2, x + e, 5.2, front + 0.45), dark)); p.push(dye(box(2, 0.16, 0.3, x + e, 4.25, front + 0.42), white)); }
  }
  // The large window with its blue frame, the door beside it, and three steps.
  p.push(dye(box(5.6, 2.9, 0.4, -8.4, 1.95, front + 0.4), blue), dye(box(1.7, 2.8, 0.4, -3.6, 1.7, front + 0.4), blue), dye(box(3, 0.5, 2, -3.6, 0.25, front - 0.6), 0xb9b4a8), dye(box(10.6, 0.25, 1.5, -6.6, 3.55, front), blue));
  glass.push(dye(box(5.1, 2.4, 0.3, -8.4, 1.95, front + 0.3), 0x3c4a54), dye(box(1.1, 2.2, 0.3, -3.6, 1.6, front + 0.3), 0x3a2c20), dye(box(3.4, 1.9, 0.3, 6.8, 1.9, front + 0.35), dark), dye(box(1.1, 2.2, 0.3, 9.6, 1.3, front + 0.35), 0x3a2c20));
  return group(solid(p, 0.8, 0), solid(glass, 0.2, 0.3), letters('Hitsville U.S.A.', 9.4, 1.45, 0x1f58a6, -6.6, 6.95, front - 0.3, Math.PI));
}

export default [
  { name: 'Fox Theatre', lat: 42.338329, lon: -83.052679, clear: 20, look: 60, build: fox, move: (o, _, night) => lit(o, night, 0xffc890, 0.12) },
  { name: 'Hitsville U.S.A.', lat: 42.364091, lon: -83.088407, clear: 12, look: 334, build: hitsville },
  { name: 'Comerica Park', lat: 42.339116, lon: -83.048647, build: ballpark },
  { name: 'Michigan Central Station', lat: 42.328805, lon: -83.0777, clear: 70, look: 17, build: central, move: (o, _, night) => lit(o, night, 0xffc27a, 0.12) },
  { name: 'Guardian Building', lat: 42.32956, lon: -83.046094, clear: 26, look: 240, build: guardian, move: (o, _, night) => lit(o, night, 0xffa860, 0.14) },
  { name: 'Ambassador Bridge, north tower', lat: 42.314459, lon: -83.075675, clear: 14, look: 334.4, build: gate },
  { name: 'Ambassador Bridge, south tower', lat: 42.309887, lon: -83.072719, clear: 14, look: 334.4, build: gate },
  { name: 'Ambassador Bridge', lat: 42.312173, lon: -83.074197, look: 334.4, build: ropes },
] satisfies Landmark[];
