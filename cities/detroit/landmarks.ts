import * as THREE from 'three';
import { bar, box, dye, join, rod } from '../../src/scene/models';
import { arched, group, lit } from '../../src/landmarks/famous';
import type { Landmark } from '../../src/landmarks/index';
import { solid } from '../../src/landmarks/seattle';
import later, { from } from './later';

type P3 = [number, number, number];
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

export default [
  ...later,
  // Woodward Avenue.
  ...from(() => import('./places/old-fox'), 1600, { name: 'Fox Theatre', lat: 42.338329, lon: -83.052679, clear: 20, look: 60 }),
  // West Grand Boulevard.
  ...from(() => import('./places/old-motown'), 900, { name: 'Hitsville U.S.A.', lat: 42.364091, lon: -83.088407, clear: 12, look: 334 }),
  // The ballpark.
  ...from(() => import('./places/old-comerica'), 1700, { name: 'Comerica Park', lat: 42.339116, lon: -83.048647 }),
  // Roosevelt Park.
  ...from(() => import('./places/old-station'), 2600, { name: 'Michigan Central Station', lat: 42.328805, lon: -83.0777, clear: 70, look: 17 }),
  // The Guardian and the bridge.
  { name: 'Guardian Building', lat: 42.32956, lon: -83.046094, clear: 26, look: 240, build: guardian, move: (o, _, night) => lit(o, night, 0xffa860, 0.14) },
  { name: 'Ambassador Bridge, north tower', lat: 42.314459, lon: -83.075675, clear: 14, look: 334.4, build: gate },
  { name: 'Ambassador Bridge, south tower', lat: 42.309887, lon: -83.072719, clear: 14, look: 334.4, build: gate },
  { name: 'Ambassador Bridge', lat: 42.312173, lon: -83.074197, look: 334.4, build: ropes },
] satisfies Landmark[];
