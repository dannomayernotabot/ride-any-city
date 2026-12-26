import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, group, join, lights, shine, type Parts, type P3 } from '../../../src/landmarks/kit';

/** Glowing letters on nothing, w by h metres. They are read from the side that `turn` faces. */
function letters(text: string, w: number, h: number, colour: number, x: number, y: number, z: number, turn = 0) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.height = 128; c.width = Math.min(2048, Math.round((128 * w) / h));
  g.fillStyle = '#fff'; g.font = '700 92px Overpass, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, 70, c.width * 0.97);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: colour, transparent: true }));
  m.position.set(x, y, z); m.rotation.y = turn;
  m.userData.ownMap = true;
  return m;
}

const STEEL = 0x439899, HALF = 282, TOP = 116, ROAD = 47, SIDE = 8.6;
/** Two legs of steel lattice under a sign. */
function gate() {
  const p: Parts = [], half = (y: number) => 5.4 - (y / TOP) * 2.2;
  for (const x of [-SIDE, SIDE]) {
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.push(dye(bar([x + a * 1.35, 0, b * half(0)], [x + a * 1.1, TOP, b * half(TOP)], 0.78, 0.69, 5), STEEL));
    for (let y = 2, i = 0; y < TOP - 5; y += 6.8, i++) for (const a of [-1, 1]) { const s = i % 2 ? 1 : -1; p.push(dye(bar([x + a * 1.25, y, -s * half(y)], [x + a * 1.25, y + 6.8, s * half(y + 6.8)], 0.22, 0.22, 4), STEEL), dye(box(0.4, 0.45, half(y) * 2, x + a * 1.25, y, 0), STEEL)); }
  }
  for (const [y, h] of [[ROAD - 5, 5], [80, 3.4], [TOP - 4, 6]]) p.push(dye(box(SIDE * 2, h, 3, 0, y, 0), STEEL));
  for (const [a, b] of [[50, 78], [82, 110]]) for (const s of [-1, 1]) p.push(dye(bar([-SIDE * s, a, 0], [SIDE * s, b, 0], 0.86, 0.86, 5), STEEL));
  for (const s of [-1, 1]) p.push(dye(bar([-SIDE * s, 4, 0], [SIDE * s, 40, 0], 0.85, 0.85, 5), STEEL));
  for (const x of [-SIDE, SIDE]) p.push(dye(box(6.5, 7, 15, x, 2, 0), 0xa9a498));
  // The name of the bridge glows red between the tops of the legs.
  const sign = new THREE.Group();
  for (const side of [-1, 1]) sign.add(letters('AMBASSADOR  BRIDGE', 30, 4.45, 0xfe4128, 0, TOP + 4.4, side * 0.4, side < 0 ? Math.PI : 0));
  p.push(dye(box(31, 0.3, 0.6, 0, TOP + 2.2, 0), STEEL), dye(box(31, 0.3, 0.6, 0, TOP + 6.5, 0), STEEL));
  for (let i = -5; i <= 5; i++) p.push(dye(box(0.2, 5, 0.3, i * 3, TOP + 3.6, 0), STEEL));
  return group(lights(p, 0x52bfc4), sign);
}
/** The main cables with their hangers, straight stays down to the shore, and the truss below the road. */
function bridge() {
  const p: Parts = [], at = (z: number) => ROAD + 5 + (TOP - ROAD - 5) * (z / HALF) ** 2, road = (z: number) => ROAD - 0.6 - 6 * (z / HALF) ** 2 * 0.3, step = 9.4;
  const x = -SIDE;
  for (let i = -30; i < 30; i++) {
    const z = i * step, e = z + step, a: P3 = [x, at(z), z], b: P3 = [x, at(e), e];
    p.push(dye(bar(a, b, 0.43, 0.43, 6), STEEL), dye(bar(a, [x, road(z), z], 0.175, 0.175, 4), STEEL));
    p.push(dye(bar([x, road(z) - 5.4, z], [x, road(e), e], 0.2, 0.2, 4), STEEL), dye(bar([x, road(z) - 5.4, z], [x, road(z), z], 0.2, 0.2, 4), STEEL));
    p.push(dye(bar([x, road(z), z], [x, road(e), e], 0.4, 0.4, 4), STEEL), dye(bar([x, road(z) - 5.4, z], [x, road(e) - 5.4, e], 0.4, 0.4, 4), STEEL));
  }
  for (const s of [-1, 1]) p.push(dye(bar([x, TOP, s * HALF], [x, 26, s * (HALF + 270)], 0.43, 0.43, 6), STEEL));
  // The Detroit approach falls towards shore. Carry the lattice under the deck
  // to the anchorage. The road itself places its piers around streets below.
  const cross: Parts = [], bay = (495 - HALF) / 23, height = (z: number) => ROAD + Math.min(0, (z + 303) * .05);
  const brace = (a: P3, b: P3, r: number) => p.push(dye(bar(a, b, r, r, 4), STEEL));
  for (let i = 0; i < 23; i++) {
    const z = -HALF - i * bay, e = z - bay, y = height(z), h = height(e);
    brace([x, y, z], [x, h, e], .39);
    brace([x, y - 7.8, z], [x, h - 7.8, e], .4);
    brace([x, y - 7.8, z], [x, y, z], .23);
    brace([x, y - 7.8, z], [x, (y + h) / 2, (z + e) / 2], .27);
    brace([x, h - 7.8, e], [x, (y + h) / 2, (z + e) / 2], .27);
    cross.push(dye(bar([x, y - 7.8, z], [-x, y - 7.8, z], .19, .19, 4), STEEL));
  }
  const side = join(p);
  // Both towers stand on the same water datum as the hangers.
  const north = gate(), south = north.clone();
  north.position.z = -HALF; south.position.z = HALF;
  return group(lights([side, side.clone().translate(2 * SIDE, 0, 0), ...cross], 0x52bfc4), north, south);
}

export default [
  { name: 'Ambassador Bridge', lat: 42.312173, lon: -83.074197, look: 334.4, high: true,
    spots: [[0, -282, 14], [0, 282, 14]],
    build: bridge, move(o, _, night) { shine(o, night, .065); } },
] satisfies Landmark[];
