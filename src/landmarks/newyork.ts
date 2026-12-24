import * as THREE from 'three';
import type { Landmark } from './index';
import { box, copies, dye, Facade, flood, group, lathe, lights, made, ngon, type P2, type Parts, prism, rect, rod, shine } from './kit';

/** A rectangle whose corners are cut out, a by b metres each: how most towers of the 1930s step back. */
const notched = (w: number, d: number, a: number, b: number): P2[] => {
  const x = w / 2, z = d / 2;
  return [[-x + a, -z], [x - a, -z], [x - a, -z + b], [x, -z + b], [x, z - b], [x - a, z - b], [x - a, z], [-x + a, z], [-x + a, z - b], [-x, z - b], [-x, -z + b], [-x + a, -z + b]];
};

/** 381 metres to the roof, 443 to the tip. The setbacks are those of the map; the front is the entrance on Fifth Avenue. */
function empireState() {
  const LIME = 0xcdc3b0, walls = new Facade(), stone: Parts = [], metal: Parts = [], glass: Parts = [], lamps: Parts = [];
  const steps: [number, number, number, number, number, number][] = [
    // from, to, width, depth, and what is cut out of the corners
    [0, 24, 59.5, 129.4, 0, 0], [24, 75, 50.4, 94.2, 4.6, 7], [75, 90, 50.4, 71.3, 5.2, 6], [90, 115, 41.5, 67.9, 4.4, 6], [115, 255, 41.5, 55.9, 5.4, 6.4], [255, 290, 37.6, 51.9, 4.6, 5.6], [290, 310, 29.1, 45.4, 3, 4], [310, 320, 26.9, 43.4, 3, 4], [320, 330, 20.9, 37.3, 2, 2],
  ];
  for (const [y0, y1, w, d, a, b] of steps) {
    const p = a ? notched(w, d, a, b) : rect(w, d);
    walls.ring(p, y0 || 6.4, y1, { style: 'piers', colour: LIME, bay: 2.9, floor: 3.75, above: true, seed: 0.21 });
    // A parapet with a paler edge, and the roof behind it.
    stone.push(prism(p.map(([x, z]): P2 => [x * 1.006, z * 1.004]), y1 - 0.1, y1 + 1.1, 0xd9d1c0));
  }
  // The ground floor: shop windows between piers of granite, a band of stone above, and the tall portal.
  walls.ring(rect(59.5, 129.4), 0, 6.4, { style: 'piers', colour: 0x8d857a, bay: 5.4, floor: 6.4, shop: true, seed: 0.3 });
  stone.push(prism(rect(59.9, 129.8), 6.2, 7, 0xd9d1c0), prism(rect(59.8, 129.7), 0, 0.7, 0x5d5751));
  const front = -129.4 / 2;
  for (const s of [-1, 1]) {
    stone.push(dye(box(2.6, 19, 1.1, s * 6.4, 9.5, front - 0.45), 0xd6cdbb), dye(box(1.1, 19.8, 1.5, s * 4.4, 9.9, front - 0.65), 0xe0d8c8), dye(box(1.5, 2.2, 1.2, s * 6.4, 20, front - 0.5), 0xbdb29d));
    metal.push(dye(box(0.12, 6.5, 0.12, s * 4.4, 23, front - 1.4), 0xb8bcc0));
  }
  stone.push(dye(box(16, 1.6, 1.4, 0, 19.6, front - 0.6), 0xd9d1c0), dye(box(7.6, 4.4, 0.7, 0, 16.6, front - 0.3), 0xcbbfa9));
  glass.push(dye(box(7.6, 9.6, 0.3, 0, 9.4, front - 0.2), 0x3a4a52), dye(box(7.6, 3.4, 0.3, 0, 2, front - 0.25), 0x46565e));
  for (let i = -3; i <= 3; i++) metal.push(dye(box(0.16, 14, 0.3, i * 1.08, 7.2, front - 0.4), 0xc9c3b2));
  for (const y of [3.8, 4.9, 9.2, 13.9]) metal.push(dye(box(7.8, 0.28, 0.5, 0, y, front - 0.42), 0xc9c3b2));
  metal.push(dye(box(8.6, 0.35, 2.6, 0, 4.3, front - 1.6), 0xb9b4a6));
  // The deck of the 86th floor with its fence, and the mast: a shaft of glass and steel with four wings, then rings up to the dome.
  for (const [w, d, y] of [[26.9, 43.4, 320]]) for (const [x, z, a, l] of [[0, -d / 2, 0, w], [0, d / 2, 0, w], [-w / 2, 0, 1, d], [w / 2, 0, 1, d]]) for (let i = 0; i <= 1; i++) metal.push(dye(box(a ? 0.12 : l, 0.12, a ? l : 0.12, x, y + 1.9 + i * 1.1, z), 0xa9adaf));
  const STEEL = 0xbfc4c7;
  glass.push(prism(ngon(4.9, 16), 330, 367, 0x7e929b));
  metal.push(prism(rect(14.5, 14.5), 330, 334, STEEL), prism(rect(12.4, 12.4), 334, 338, STEEL));
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2, wing = new THREE.Shape([[4.3, 338], [8.4, 338], [8.1, 343], [6.9, 352], [6.1, 360], [5.6, 366], [4.3, 367]].map(([x, y]) => new THREE.Vector2(x, y)));
    metal.push(dye(new THREE.ExtrudeGeometry(wing, { depth: 2.2, bevelEnabled: false }).translate(0, 0, -1.1).rotateY(a), STEEL));
    for (const o of [-0.55, 0.55]) metal.push(dye(new THREE.ExtrudeGeometry(wing, { depth: 0.25, bevelEnabled: false }).translate(0, 0, o * 2.6 - 0.12).scale(1.03, 1, 1).rotateY(a), 0xd7dbdd));
  }
  metal.push(...copies(dye(box(0.22, 33, 0.3, 0, 350, 5), STEEL), Array.from({ length: 16 }, (_, i) => ({ turn: ((i + 0.5) / 16) * Math.PI * 2 }))));
  metal.push(lathe([[5.6, 366.6], [6.1, 367], [6.1, 368], [5.2, 368.4], [5.2, 371.4], [5.6, 371.6], [5.6, 372.3], [4.6, 372.8], [4.3, 375.6], [3.4, 378.4], [2, 380.4], [1.5, 381], [1.5, 386], [1.1, 386.4]], STEEL, 32));
  lamps.push(lathe([[5.25, 368.6], [5.25, 371.2]], 0xf4f0e2, 32));
  metal.push(dye(rod(1, 0.85, 21, 0, 386, 0, 10), 0xb9bdc0), dye(rod(0.62, 0.5, 20, 0, 407, 0, 8), 0xc7cacc), dye(rod(0.3, 0.1, 16, 0, 427, 0, 6), 0xb9bdc0));
  for (let y = 389; y < 426; y += 3.1) metal.push(dye(box(y < 407 ? 3 : 1.9, 0.18, 0.18, 0, y, 0).rotateY(y), 0xa7abae), dye(box(0.18, 0.18, y < 407 ? 3 : 1.9, 0, y + 0.6, 0).rotateY(y), 0xa7abae));
  lamps.push(dye(new THREE.SphereGeometry(0.4, 8, 6).translate(0, 443, 0), 0xff5a4a));
  return group(walls.mesh(), made(stone, 'stone'), made(metal, 'steel'), made(glass, 'glass'), lights(lamps, 0xfff1d6));
}

export const NEW_YORK: Landmark[] = [
  {
    name: 'Empire State Building', lat: 40.748422, lon: -73.985672, clear: 38, look: 119.2, build: empireState, body: [rect(59.5, 129.4)],
    // The crown shines white from the 72nd floor up.
    move(o, _, night) { flood(o, night, 0xfff0d8, 0.05, 900); shine(o, night, 3); },
  },
];
