import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, dye, Facade, flood, group, join, lathe, lights, made, ngon, plate, prism, rect, rod, shine, type P2, type P3, type Parts } from './kit';

const tau = 2 * Math.PI, white = 0xe5e3da, pewter = 0x909695, ink = 0x283539;
// One template for all the mullions. Avoid rebuilding the indices and UVs for every bar.
const unit = box(1, 1, 1).toNonIndexed();
unit.deleteAttribute('uv');
function block(w: number, h: number, d: number, x: number, y: number, z: number, c = white) {
  const g = unit.clone(), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, x + w * pos.getX(i), y + h * pos.getY(i), z + d * pos.getZ(i));
  return dye(g, c);
}
const shape = (p: P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const row = (n: number, span: number) => Array.from({ length: n }, (_, i) => span * (i / (n - 1) - 0.5));
const beam = (a: P3, b: P3, w: number, c = white, d = w) => {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), mid = p.clone().lerp(q, 0.5);
  return block(w, d, p.distanceTo(q), 0, 0, 0, c).lookAt(q.sub(p)).translate(mid.x, mid.y, mid.z);
};

// Continuous strips between successive cross sections, with sharp folds at the seams.
function skin(rows: P3[][], c: number, closed = true) {
  const pos: number[] = [], n = rows[0].length;
  for (let i = 1; i < rows.length; i++) for (let j = 0; j < (closed ? n : n - 1); j++) {
    const k = (j + 1) % n, a = rows[i - 1], b = rows[i];
    pos.push(...a[j], ...a[k], ...b[k], ...a[j], ...b[k], ...b[j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return dye(g, c);
}

// The glass shader lights random rooms at night. Use a continuous reflection on water.
function pool(parts: Parts) {
  const m = new THREE.Mesh(join(parts), new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.16, metalness: 0.34, side: THREE.DoubleSide, envMapIntensity: 1.35,
    emissive: 0x285265, emissiveIntensity: 0,
  }));
  m.receiveShadow = true; m.userData.lamp = true;
  return m;
}

function letters(text: string, w: number, h: number, x: number, y: number, z: number, colour = '#fff5db') {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = colour; ctx.font = '600 108px sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText(text, 512, 66, 1010);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, alphaTest: 0.42 }));
  sign.position.set(x, y, z); sign.rotation.y = Math.PI;
  sign.material.addEventListener('dispose', () => map.dispose());
  return sign;
}

function doors(frame: Parts, glass: Parts, x: number, z: number, count: number, bottom = 0, colour = ink) {
  glass.push(block(count * 2.2, 3.25, 0.14, x, bottom + 1.55, z, 0x45606a));
  for (const h of [0.1, 2.47, 3.18]) frame.push(block(count * 2.2 + 0.08, 0.11, 0.23, x, bottom + h, z, colour));
  for (let i = -count; i <= count; i++) {
    frame.push(block(0.085, 3.24, 0.21, x + 1.1 * i, bottom + 1.58, z, colour));
    if ((i + count) % 2) for (const s of [-1, 1]) frame.push(block(0.79, 0.054, 0.14, x + i * 1.1 + s * 0.5, bottom + 1.08, z - 0.14, 0xd8cbb1));
  }
}

const thirds = [0, tau / 3, -tau / 3];
const shoes = thirds.flatMap(a => [-2.05, 2.05].map(x => rect(1.97, 2.15, x, 15.55).map(([u, v]): P2 => [u * Math.cos(a) + v * Math.sin(a), v * Math.cos(a) - u * Math.sin(a)])));

/** Six built - up legs. At the waist the pairs nearly touch, then fork to carry the ring girder. */
function needle() {
  const steel: Parts = [], glass: Parts = [], base: Parts = [], glow: Parts = [], lifts: THREE.Mesh[] = [];
  const profile: P2[] = [[-2, 16], [0, 15.55], [15, 12.9], [30.48, 10.55], [45, 8.77], [61, 7.1], [76, 5.95],
    [91, 5.1], [106, 4.68], [114, 4.62], [122, 4.8], [130, 5.3], [137, 6.36], [143, 7.92], [147, 9.76], [150.6, 12.3]];
  const half = (y: number) => 1.27 + Math.max(0, 1 - y / 100) * 0.78 + Math.max(0, y - 125) * 0.14;
  steel.push(prism(ngon(2.99, 6), -2, 151, 0x858983));
  for (const a of thirds) {
    const leg: Parts = [];
    for (const s of [-1, 1]) {
      const path = (dx: number, dz: number): P3[] => profile.map(([y, r]) => [s * (half(y) + dx), y, r + dz]);
      const edges = [path(-0.9, 0.66), path(0.9, 0.66), path(0, -1)];
      leg.push(skin(profile.map((_, i) => edges.map(e => e[i])), white));
      for (const edge of edges) leg.push(skin(edge.map(([x, y, z]) => rect(0.2, 0.2, x, z).map(([u, v]): P3 => [u, y, v])), 0xf1efe7));
      leg.push(block(1.9, 0.96, 2, 2.05 * s, 0.56, 15.55, pewter), block(2, 0.19, 2.14, 2.05 * s, 1.09, 15.55));
      for (const u of [-0.72, 0, 0.72]) for (const z of [14.71, 16.4]) leg.push(dye(rod(0.086, 0.086, 0.15, 2.05 * s + u, 1.18, z, 6), ink));
      leg.push(block(0.27, 146, 0.65, s * 1.41, 78, -2.75), block(0.12, 146, 0.18, s * 1.23, 78, -3.08, ink));
    }
    for (const [y, r] of profile.slice(2, 13)) {
      const w = half(y);
      leg.push(block(2 * w, 0.64, 0.53, 0, y, r - 0.16));
      if (y !== 15 && y !== 45 && y !== 76 && y !== 106 && y !== 122) for (const s of [-1, 1])
        leg.push(beam([s * w, y, r], [s * 1.35, y, 2], 0.66, white, 1.43));
    }
    // The three wings at the 100-foot level fit between the legs.
    for (const x of row(13, 16)) leg.push(block(0.085, 3.5, 0.14, x, 33.7, -14.08, ink));
    for (const s of [-1, 1]) for (const z of row(7, 7)) leg.push(block(0.11, 3.5, 0.085, s * 8.08, 33.7, z - 10.5, ink));
    const car = made([block(2.52, 3.58, 1.91, 0, 0, -3.84, 0xe8a834), block(2.57, 1.68, 1.82, 0, 0.32, -3.96, ink),
      block(0.08, 1.71, 0.1, 0, 0.32, -4.88), block(2.52, 0.18, 1.95, 0, 1.81, -3.86)], 'paint');
    car.rotation.y = a; lifts.push(car);
    steel.push(join(leg).rotateY(a));
  }
  const wing = (k: number): P2[] => [0, -tau / 3, tau / 3].flatMap(a => [[-8.06, -6.36], [-8.06, -14.06], [8.06, -14.06], [8.06, -6.36]].map(([x, z]): P2 => [k * (x * Math.cos(a) + z * Math.sin(a)), k * (z * Math.cos(a) - x * Math.sin(a))]));
  steel.push(prism(wing(1.022), 30.42, 31.07, white), prism(wing(1.009), 31.06, 32, 0xb7bbb0),
    prism(wing(1.016), 35.39, 35.99, pewter), prism(wing(1.035), 35.92, 36.48, white));
  glass.push(prism(wing(1), 31.98, 35.44, 0x39505b));
  // The glass drum is smaller than the three canopies.
  base.push(lathe([[9.5, -2], [9.5, 0.39], [9.24, 0.45]], 0x848580));
  for (const p of shoes) base.push(prism(p, -2, 0.41, 0xa39e90));
  glass.push(lathe([[9.29, 0.39], [9.29, 5.69]], 0x49636a, 64));
  steel.push(lathe([[2.4, 5.55], [10.32, 5.55], [10.32, 6.03], [9.1, 6.38], [2.5, 7.5]], white, 64));
  for (let i = 0; i < 40; i++) steel.push(block(0.11, 5.33, 0.21, 0, 2.98, -9.32, ink).rotateY(i * tau / 40));
  for (const a of thirds) {
    const p: Parts = [], g: Parts = [];
    doors(p, g, 0, -9.47, 3);
    p.push(block(8, 0.52, 5.65, 0, 3.53, -11.28, 0x41484a), block(8.25, 0.16, 5.89, 0, 3.86, -11.28));
    for (const x of [-3.64, 3.64]) p.push(dye(bar([x, 5.9, -9.25], [x, 3.8, -13.62], 0.065), pewter));
    p.push(block(7.08, 0.23, 0.28, 0, 3.14, -9.64, pewter));
    for (const x of row(4, 6.6)) {
      p.push(block(0.16, 3.3, 0.2, x, 1.58, -9.64, 0xb4b4ac), block(0.38, 0.36, 0.32, x, 0.25, -9.65, ink));
      glow.push(block(0.56, 0.07, 0.31, x, 3.24, -11.17, white).rotateY(a));
    }
    steel.push(join(p).rotateY(a)); glass.push(join(g).rotateY(a));
    glow.push(block(6.8, 0.06, 0.19, 0, 3.26, -13.78, 0xffedc1).rotateY(a));
  }
  // Loupe, halo, observation deck and the nested shells of the roof.
  steel.push(lathe([[2.5, 146.5], [8, 148.7], [13.2, 150], [16.35, 151.67], [16.42, 152.24], [14.69, 152.43]], white, 80),
    lathe([[15.5, 155.79], [16.47, 156.35], [16.65, 157.64], [16.61, 158.13], [12.2, 158.13]], white, 96),
    lathe([[20.55, 157.25], [21.02, 157.45], [21.02, 157.93], [20.7, 158.1], [20.43, 158.04], [20.55, 157.25]], white, 96),
    lathe([[16.31, 160.69], [16.38, 160.88], [16.22, 160.94]], 0xabb4b4, 96),
    lathe([[11.9, 161.17], [14.63, 161.28], [14.7, 161.64], [12.95, 162.7], [10.1, 164.33], [9.52, 164.63], [9.4, 166.92], [7.1, 167.1], [7, 167.88], [1.74, 168]], 0xe2dfd2, 80),
    lathe([[1.79, 167.8], [1.79, 170.3], [1.02, 170.55], [0.29, 182], [0.17, 184.12], [0, 184.2]], white, 24));
  glass.push(lathe([[14.65, 152.41], [15.74, 155.93]], 0x38505a, 80), lathe([[12.37, 158], [12.93, 161.31]], 0x324952, 80));
  for (let i = 0; i < 72; i++) {
    const a = i * tau / 72;
    steel.push(beam([0, 158.11, 15.77], [0, 160.87, 16.33], 0.057, 0xbcccca).rotateY(a),
      beam([0, 155.58, 15.52], [0, 157.6, 20.89], 0.21, white, 0.36).rotateY(a),
      beam([0, 152.31, 14.7], [0, 155.86, 15.8], 0.088, ink).rotateY(a),
      beam([0, 158, 12.42], [0, 161.24, 13], 0.085, pewter).rotateY(a));
  }
  for (const [r, y] of [[16.43, 152.11], [21.02, 157.85], [14.7, 161.52]]) glow.push(lathe([[r, y - 0.1], [r, y + 0.09]], 0xfff1d8, 96));
  for (let i = 0; i < 36; i++) {
    const a = i * tau / 36;
    steel.push(beam([0, 161.64, 14.69], [0, 164.62, 9.5], 0.078, 0xb3b2a9).rotateY(a),
      beam([0, 147.44, 5.9], [0, 151.64, 16.28], 0.16, 0xb4bab5, 0.24).rotateY(a));
  }
  steel.push(lathe([[9.51, 164.91], [9.48, 166.5]], 0x717977, 64));
  // Tapered equipment cap, radio whips and a segmented service rail.
  for (let i = 0; i < 24; i++) {
    const a = i * tau / 24;
    steel.push(block(0.078, 1.17, 0.08, 0, 168.43, 6.88, pewter).rotateY(a));
    if (i % 4 === 1) steel.push(dye(rod(0.082, 0.034, 2.9, 0, 167.7, 4.36, 6).rotateY(a), white));
  }
  steel.push(lathe([[6.89, 168.9], [6.89, 169.02]], pewter, 48));
  const beacon = lights([dye(new THREE.SphereGeometry(0.31, 10, 6).translate(0, 184.1, 0), 0xff4232)], 0xff2210);
  // Low granite steps connect the level sill to the falling ground on the north.
  for (let i = 0; i < 5; i++) base.push(block(7.2 + i * 0.26, 2.12 - i * 0.157, 0.38, 0, -1 - i * 0.0785, -9.76 - 0.36 * i, 0x9c9990));
  return group(made(steel, 'paint'), made(base, 'concrete'), made(glass, 'glass'), lights(glow, 0xffdeb3), beacon, ...lifts);
}

const tower: Landmark = {
  name: 'Space Needle', lat: 47.620508, lon: -122.349307, look: 0, clear: 20, body: [ngon(9.62, 16), ...shoes], build: needle,
  move(o, time, night) {
    flood(o.children[0], night, 0xfff4e6, 0.86, 260); shine(o, night, 2.1);
    for (let i = 0; i < 3; i++) {
      const t = Math.min(1, Math.max(0, (Math.abs((time + i * 34) % 102 - 51) - 6) / 39));
      o.children[5 + i].position.y = 4 + 147 * t;
    }
  },
};

const pavilion: P2[] = [[-72, -48], [-43, -48], [-43, -31], [-39, -31], [-39, 6], [-58, 6], [-58, 49], [-19, 49], [-19, 64], [21, 64],
  [21, 6], [8, 6], [8, -31], [39, -31], [39, -48], [73, -48], [73, 75], [21, 75], [21, 87], [-19, 87], [-19, 79], [-52, 79], [-52, 59], [-84, 59], [-84, 6], [-72, 6]];
const vaults = [[-16, -14], [-28.2, -26.2], [-3.8, -26.2], [-28.2, -1.8], [-3.8, -1.8]];
// Split the collision rim at the footbridge. The entrance and the space under the vaults stay open.
const pools = [rect(19.5, 9, -28.25, -39), rect(19.5, 9, -3.75, -39), rect(51, 35, -16, 24)];
const columns = vaults.flatMap(([x, z]) => rect(11.14, 11.14, x, z).map(([u, v]) => rect(1.14, 1.14, u, v)));

/** The Pacific Science Center. Five square vaults standing corner to corner over the pools. */
function science() {
  const water: Parts = [], stone: Parts = [], trim: Parts = [], pane: Parts = [], jets: Parts = [], bulbs: Parts = [];
  const ivory = 0xe2ded2;
  // Ribbed precast panels, with a much smaller version of the arch in each reveal.
  for (const [x, z, w, d, h] of [[-55.5, -12.5, 33, 37, 14], [-57.5, -39.5, 29, 17, 8], [-71, 32.5, 26, 53, 10],
    [-55, 54, 6.1, 10, 9.9], [-35.5, 64, 33, 30, 14], [1, 75.5, 40, 23, 10], [38, 40.5, 34, 69, 10.1], [64, 40.5, 18, 69, 8],
    [23.5, -12.5, 31, 37, 14], [56, -21, 34, 54, 8.1]]) {
    stone.push(block(w, h + 6, d, x, h / 2 - 3, z, 0xb7b6af), block(w + 0.54, 0.48, d + 0.54, x, h, z, ivory),
      block(w - 1, 0.17, d - 1, x, h + 0.24, z, 0x939795));
    for (let i = 0; i < 4; i++) {
      const len = i % 2 ? d : w, n = Math.round(len / 1.54), step = len / n, r = (i % 2 ? w : d) / 2;
      const branch = (s: number) => skin([[0, h - 1.52], [0.23, h - 0.68], [step / 2, h - 0.22]].map(([x, y]) => [[s * x - 0.11, y, -r - 0.27], [s * x + 0.11, y, -r - 0.27]]), ivory, false);
      const pair = join([skin([0, h - 1.48].map(y => [[-0.11, y, -r], [-0.11, y, -r - 0.27], [0.11, y, -r - 0.27], [0.11, y, -r]]), ivory, false), branch(1), branch(-1)]);
      const face = join(row(n + 1, len).map(u => pair.clone().translate(u, 0, 0)));
      stone.push(face.rotateY(i * tau / 4).translate(x, 0, z));
    }
  }
  // The curved theatre wall and the Laser Dome.
  stone.push(dye(rod(17.5, 17.5, 14, 65, -2, -20, 48), ivory), lathe([[17.9, 11.9], [17.9, 12.42], [0, 12.42]], 0x858887).translate(65, 0, -20),
    lathe([[13, 10], [12.45, 13], [11, 16], [8, 19], [4.2, 20.7], [0, 21.3]], 0xc0c5c1).translate(-70, 0, 31));
  for (const [w, d, x, z] of [[44, 9, -16, -39], [51, 35, -16, 24]]) {
    stone.push(block(w + 1.4, 2.4, d + 1.4, x, z < 0 ? -0.03 : -0.8, z, 0xb3ada1));
    water.push(block(w, 0.12, d, x, z < 0 ? 1.21 : 0.44, z, 0x3ba8ac));
    for (const s of [-1, 1]) stone.push(block(w + 1, 0.27, 0.52, x, z < 0 ? 1.27 : 0.5, z + s * d / 2, ivory), block(0.56, 0.29, d, x + s * w / 2, z < 0 ? 1.27 : 0.5, z, ivory));
  }
  for (const [x, z] of [[-31, 18], [-11, 32], [1, 15], [-5, -39], [-28, -39]]) {
    const level = z < 0 ? 0.77 : 0;
    stone.push(dye(rod(0.89, 0.44, 0.84, x, 0.45 + level, z, 12), ivory));
    for (let i = 0; i < 6; i++) stone.push(dye(rod(0.18, 0.68, 0.58, 0, 0, 0, 6).rotateX(0.94).translate(0, 1, 0.4).rotateY(i * tau / 6).translate(x, level, z), white));
    jets.push(dye(rod(0.23, 0.07, 2.65, x, 1.2 + level, z, 7), 0xb2e0e5));
  }
  for (const [x, z] of vaults) for (const [u, v] of rect(11.14, 11.14)) {
    stone.push(block(1.26, 0.35, 1.26, x + u, 0.55, z + v, 0xbfc1ba));
    bulbs.push(block(0.59, 0.07, 0.12, x + u, 0.74, z + v - 0.52, white));
  }
  const arch: Parts = [];
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    arch.push(prism(rect(0.95, 0.95, s * 5.57, t * 5.57), 0, 23, white, rect(0.52, 0.52, s * 5.57, t * 5.57)));
    // A fan springs from each pier. The end ribs trace a pointed arch on all four faces.
    const fan = (i: number, u: number): P3 => {
      const k = 1 - Math.cos(u * Math.PI / 2), v = Math.sin(u * 1.32);
      return [s * 5.57 * (1 - k * Math.min(1, i / 4)), 22.8 + 7.85 * v + 1.3 * k * Math.sin(i * Math.PI / 8), t * 5.57 * (1 - k * Math.min(1, (8 - i) / 4))];
    };
    for (let i = 0; i <= 8; i++) {
      const b = i % 4 ? 0.14 : 0.33;
      arch.push(skin(Array.from({ length: 7 }, (_, j) => {
        const [x, y, z] = fan(i, j / 6);
        return [[x - s * b / 2, y - b / 2, z + t * b / 2], [x + s * b / 2, y - b / 2, z - t * b / 2], [x + s * b / 2, y + b / 2, z - t * b / 2], [x - s * b / 2, y + b / 2, z + t * b / 2]];
      }), white));
      if (i < 8) for (const u of [0.6, 0.84, 1]) arch.push(beam(fan(i, u), fan(i + 1, u), 0.105));
    }
    arch.push(beam([s * 5.57, 22.8, t * 5.57], [0, 22.52, 0], 0.054, pewter), beam([s * 5.57, 22.8, t * 5.57], [s * 5.57, 22.8, 0], 0.065, pewter));
  }
  arch.push(dye(rod(0.08, 0.08, 2, 0, 20.55, 0), ink), dye(rod(1.12, 0.35, 0.46, 0, 20.35, 0, 12), pewter));
  const web = join(arch);
  for (const [x, z] of vaults) {
    trim.push(web.clone().translate(x, 0, z)); bulbs.push(dye(rod(0.58, 1.08, 0.37, x, 20, z, 12), 0xffefd5));
    stone.push(block(12.18, 2.55, 12.18, x, -0.78, z, ivory));
  }
  for (const x of [-18, -14]) {
    for (const y of [1.67, 2.26]) trim.push(block(0.066, 0.066, 16, x, y, -40, pewter));
    for (const z of row(9, 16)) trim.push(block(0.064, 1.04, 0.064, x, 1.78, z - 40, pewter));
  }
  stone.push(block(5, 3.4, 16, -16, -0.35, -40, ivory));
  for (let i = 0; i < 5; i++) stone.push(block(5, 3.22 - 0.17 * i, 0.39, -16, -0.26 - 0.085 * i, -31.81 + 0.37 * i, ivory));
  for (let i = 0; i < 4; i++) stone.push(block(5, 3.29 - 0.17 * i, 0.37, -16, -0.34 - 0.085 * i, -48.21 - 0.36 * i, ivory));
  for (const x of [-32, 0]) {
    pane.push(block(19, 6.5, 4, x, 0.75, -49, 0x36656c));
    for (const u of row(13, 18.8)) trim.push(block(0.11, 5.98, 0.18, x + u, 0.98, -51, 0x647e7e));
    for (const u of [-9.45, 9.45]) trim.push(block(0.35, 6.1, 4.27, x + u, 1, -49, 0x416468));
    trim.push(block(23.8, 0.26, 6.98, x, 3.83, -50, 0x485953), block(24.1, 0.094, 7.14, x, 4.62, -50, 0xb4ceca));
    for (const u of row(7, 21)) bulbs.push(block(0.74, 0.07, 0.29, x + u, 3.68, -52.8, 0xffe7bb));
    trim.push(block(24, 0.67, 7, x, 4.27, -50, 0x387c83));
    doors(trim, pane, x, -51.21, 4, 0.76);
  }
  return group(made(stone, 'concrete'), made(trim, 'paint'), made(pane, 'glass'), lights(bulbs, 0xffe5bb),
    pool(jets), pool(water), letters('PACIFIC SCIENCE CENTER', 18, 1.04, -32, 4.25, -53.54));
}
const pacific: Landmark = {
  name: 'Pacific Science Center', lat: 47.6196, lon: -122.3514, look: 0, clear: 84, build: science,
  body: [pavilion, ngon(17.5, 24, 0, 65, -20), ...pools, ...columns, rect(19, 4, -32, -49), rect(19, 4, 0, -49)],
  move(o, time, night) {
    flood(o.children[1], night, 0x95dfff, 1.95, 85); shine(o, night);
    o.children[4].scale.y = 0.95 + 0.15 * Math.sin(time * 2.1); o.children[4].position.y = 1.2 * (1 - o.children[4].scale.y);
  },
};

const atrium: P2[] = [[-54.4, -81.6], [0, -91.5], [54.4, -81.6], [54.4, -57.5], [-54.4, -57.5]];
const arenaFeet = [rect(115.6, 116.6), atrium, rect(4.6, 15, 0, 69.5), ...[-69, 69].map(x => rect(14, 4.6, x, 0))];

/** The old Coliseum. Each quarter of the roof sags away from two crossing trusses. */
function arena() {
  const stone: Parts = [], steel: Parts = [], roof: Parts = [], glow: Parts = [], glass: Parts = [], walls = new Facade();
  const zinc = 0xd4d6d1, cast = 0xc3bcae;
  const curtain = { style:'glass', colour: 0x415660, bay: 1.88, floor: 3.7, above: true } as const;
  walls.ring(rect(115.6, 116.6), 0.28, 8.1, curtain).ring(atrium, 0.26, 10.6, { ...curtain, colour: 0x456573, bay: 1.55 });
  stone.push(block(116, 3.5, 117, 0, -1.36, 0, 0x696a67), prism(atrium, -3, 0.34, 0x706f68));
  for (let i = 0; i < 4; i++) {
    const a = i * tau / 4;
    const point = (u: number, v: number, h = 0): P3 => {
      const x = 61.6 * u, z = -61.6 * v, y = 8.25 + 22.5 * (1 - u) * (1 - v) - 13 * u * v * (1 - u) * (1 - v);
      return [x * Math.cos(a) + z * Math.sin(a), y + h, z * Math.cos(a) - x * Math.sin(a)];
    };
    const grid = Array.from({ length: 19 }, (_, j) => Array.from({ length: 19 }, (_, k) => point(j / 18, k / 18)));
    roof.push(skin(grid, zinc, false));
    for (let j = 1; j < 24; j++) {
      const line = Array.from({ length: 10 }, (_, k) => [point((j - 0.035) / 24, k / 9, 0.03), point(j / 24, k / 9, 0.16), point((j + 0.035) / 24, k / 9, 0.03)]);
      roof.push(skin(line, j % 3 ? 0xbec1bd : 0x9da3a0, false));
    }
    const fin: P2[] = [[-76, -3], [-68, -3], [-53, 7.5], [-1, 27.2], [0, 33], [-52, 12], [-69, 8]];
    stone.push(plate(shape(fin), 4.52, -2.26, cast).rotateY(a - Math.PI / 2));
    steel.push(beam(point(0, 0, 2.31), point(0, 52 / 61.6, 0.25), 4.82, 0xb0b6b3, 0.37),
      block(123.5, 0.88, 4.3, 0, 7.84, -59.62, 0x626866).rotateY(a), block(123.6, 0.55, 0.4, 0, 8.09, -61.64, zinc).rotateY(a));
    for (const x of row(6, 105)) {
      if (i === 0) continue;
      stone.push(prism(rect(1.54, 1.51, x, -59.88), -3, 4.4, cast, rect(1.12, 1.23, x, -60.3)).rotateY(a));
      for (const s of [-1, 1]) stone.push(prism(rect(1, 1.2, x, -60.3), 3.86, 7.73, cast, rect(0.91, 1.35, x + s * 4.19, -60.3)).rotateY(a));
    }
    for (const x of row(35, 115.6)) steel.push(block(0.115, 7.69, 0.24, x, 4.11, i % 2 ? -57.8 : -58.3, ink).rotateY(a));
    if (i) for (const x of [-32, 32]) {
      const p: Parts = [], g: Parts = [];
      doors(p, g, x, i === 2 ? -58.54 : -58.01, 5);
      p.push(block(14, 0.32, 4.2, x, 3.54, -60.3, ink)); glow.push(block(12, 0.08, 0.19, x, 3.36, -62.17, white).rotateY(a));
      steel.push(join(p).rotateY(a)); glass.push(join(g).rotateY(a));
    }
  }
  steel.push(block(12.7, 2.2, 4.8, 0, 33.52, 0, pewter), block(4.82, 2.25, 12.76, 0, 33.55, 0, pewter),
    block(8.85, 0.62, 8.85, 0, 34.91, 0, ink), prism(atrium, 10.32, 10.92, 0x63696b));
  for (const s of [-1, 1]) {
    const a = -s * Math.atan(9.9 / 54.4), x = s * 27.2;
    const p: Parts = [], g: Parts = [];
    for (const u of row(10, 49)) {
      p.push(block(0.22, 0.55, 17, u, 11.13, 7, 0x737d7c), block(0.15, 5, 0.19, u, 8.28, -0.18, 0x6b7675));
      p.push(block(0.28, 0.43, 0.36, u, 5.58, -0.23, ink));
    }
    for (const u of row(17, 55.3)) p.push(block(0.17, 10.5, 0.3, u, 5.3, 0, 0x4b5350));
    for (const h of [3.56, 6.98, 10.68]) p.push(block(55.4, 0.23, 0.38, 0, h, 0, ink));
    p.push(block(55.48, 0.54, 3.7, 0, 10.96, -1.45, 0x525d5b), block(42, 0.32, 5.5, 0, 3.51, -2.43, ink));
    for (const u of [-13, 0, 13]) doors(p, g, u, -0.29, 5, 0, 0x8a9088);
    for (const u of row(15, 41)) p.push(block(0.089, 0.1, 4.93, u, 3.31, -2.47, 0x8d9793));
    for (const u of row(7, 40)) p.push(dye(bar([u, 3.59, -4.9], [u, 6.88, 0], 0.047), pewter));
    steel.push(join(p).rotateY(a).translate(x, 0, -86.55)); glass.push(join(g).rotateY(a).translate(x, 0, -86.55));
    glow.push(block(41, 0.08, 0.18, 0, 3.33, -4.8, white).rotateY(a).translate(x, 0, -86.55));
  }
  for (let i = 0; i < 4; i++) {
    const a = i * tau / 4;
    for (const x of row(8, 7.4)) steel.push(block(0.22, 1.55, 0.35, x, 33.95, -5.18, 0x545b5c).rotateY(a));
    steel.push(block(9.36, 0.28, 0.69, 0, 34.69, -5.15, 0x909795).rotateY(a));
    glow.push(block(8.65, 0.13, 0.1, 0, 34.53, -5.42, white).rotateY(a));
  }
  return group(walls.mesh(), made(stone, 'concrete'), made(roof, 'paint'), made(steel, 'paint'), made(glass, 'glass'), lights(glow, 0xb0ffd4));
}
const coliseum: Landmark = {
  name: 'Climate Pledge Arena', lat: 47.6221, lon: -122.35399, look: 180.35, clear: 78, body: arenaFeet, build: arena,
  move(o, _, night) { flood(o.children[1], night, 0xffe3be, 0.51); flood(o.children[2], night, 0xbad9fa, 0.59, 52); shine(o, night); },
};

// The centre of the bowl stays just above the map surface. The wide, dry apron is rideable.
function international() {
  const bowl: Parts = [], steel: Parts = [], lamps: Parts = [];
  const floor = (r: number) => 0.14 + 0.00055 * r * r;
  bowl.push(lathe([[0, 0.13], [6, floor(6)], [14, floor(14)], [25, floor(25)], [33.5, floor(33.5)], [33.5, -3]], 0x968f82, 112));
  for (const r of [5.3, 7.5, 12, 17, 22, 27, 32.8]) {
    const h = floor(r) + 0.055;
    bowl.push(lathe([[r - 0.13, h], [r + 0.13, h]], r < 8 ? 0x515859 : 0xc5beaf, 112));
  }
  for (let i = 0; i < 56; i++) {
    const a = tau * i / 56;
    bowl.push(skin([5, 14, 25, 33.5].map(r => [[-0.035, floor(r) + 0.041, r], [0.035, floor(r) + 0.041, r]]), 0x575858, false).rotateY(a));
  }
  const dome = (t: number) => 0.24 + 3.05 * Math.cos(t);
  steel.push(lathe(Array.from({ length: 21 }, (_, i) => {
    const t = (1 - i / 20) * tau / 4;
    return [4.12 * Math.sin(t), dome(t)];
  }), 0xcad1d0, 96));
  const paths: number[] = [], data: number[] = [], index: number[] = [];
  // The arc is described by flight time. A pressure wave changes both the apex and the landing point.
  function jet(x: number, y: number, z: number, a: number, reach: number, rise: number, width: number, kind: number) {
    const n = kind === 0 ? 6 : 18;
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) {
      const j = paths.length / 3;
      paths.push(x, y, z); data.push(a, reach, rise, width * s, i / n, kind);
      if (i && s === 1) index.push(j - 3, j - 2, j, j - 3, j, j - 1);
    }
  }
  for (const [count, t, reach, h, kind] of [[77, 0.94, 17, 5.25, 1], [56, 0.58, 13, 9, 2], [69, 1.19, 6, 1.2, 0], [68, 1.41, 4, 0.65, 0], [4, 0.21, 5.1, 29, 3]]) {
    const y = dome(t), r = 4.12 * Math.sin(t);
    const nozzle = dye(rod(0.134, 0.098, 0.11, 0, -0.04, 0, 7).rotateX(t * 0.83).translate(0, y, r), 0x252f33);
    for (let i = 0; i < count; i++) {
      const a = tau * i / count + t;
      steel.push(nozzle.clone().rotateY(a));
      jet(r * Math.sin(a), y, r * Math.cos(a), a, reach, h, kind === 3 ? 0.17 : kind === 0 ? 0.037 : 0.056, kind);
    }
  }
  for (let i = 0; i < 28; i++) lamps.push(dye(rod(0.17, 0.16, 0.13, 0, 0.17, 4.75, 8).rotateY(tau * i / 28), 0xa4caec));
  const g = new THREE.BufferGeometry(), info = new THREE.InterleavedBuffer(new Float32Array(data), 6);
  g.setAttribute('position', new THREE.Float32BufferAttribute(paths, 3));
  g.setAttribute('jet', new THREE.InterleavedBufferAttribute(info, 4, 0));
  g.setAttribute('flight', new THREE.InterleavedBufferAttribute(info, 2, 4)); g.setIndex(index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 12, 0), 38);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-22, 0, -22), new THREE.Vector3(22, 32, 22));
  const water = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, night: { value: 0 }}, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader:`
      uniform float time;
      attribute vec4 jet;
      attribute vec2 flight;
      varying vec3 flow;
      void main(){
        float t=flight.x, type=flight.y, a=jet.x;
        float phase = time - t*(.8 + jet.z*.09);
        float p=.8+.17*sin(phase*1.35+type*2.+a*3.)+.04*cos(phase*4.-a);
        if(type>2.5) p=.16+.84*smoothstep(.24,.8,cos(phase*.49));
        float y = mix(position.y,.14,t)+4.*jet.z*p*p*t*(1.-t);
        float r = jet.y*t*p, f=sin(phase*29.+a*93.);
        vec3 at = vec3(position.x+r*sin(a), y, position.z+r*cos(a));
        vec4 v=modelViewMatrix*vec4(at,1.);
        vec3 axis=mat3(modelViewMatrix)*vec3(jet.y*p*sin(a),.14-position.y+4.*jet.z*p*p*(1.-2.*t),jet.y*p*cos(a));
        v.xy+=normalize(vec2(-axis.y,axis.x)+vec2(.0001))*jet.w*(.67+2.9*t*t+f*t);
        v.xy+=vec2(f,cos(a*21.+phase*25.))*t*.12;
        flow=vec3(t,phase*12.+a*47.,sign(jet.w)); gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      uniform float time,night;
      varying vec3 flow;
      void main(){
        float fleck=.5+.5*cos(flow.y*8.1+sin(flow.y*3.));
        vec3 c=mix(vec3(.74,1.,1.14),vec3(1.7),fleck);
        c=mix(c,vec3(.64,.68,1.45)+.52*cos(vec3(1.,3.,5.)+time*.64+flow.x*2.),night);
        gl_FragColor=vec4(c,(.49+fleck*.41)*(1.-.7*abs(flow.z))*(1.-flow.x*.49));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const splash: Parts = [];
  splash.push(lathe([[4.13, 0.27], [5.36, 0.24], [8, 0.25], [13, 0.3], [17, 0.34]], 0x638387, 96));
  for (const r of [4.6, 5.8, 7.15, 9.7, 12.8, 15.5]) {
    const h = 0.245 + 0.00039 * r * r;
    splash.push(lathe([[r - 0.18, h], [r, h + 0.035], [r + 0.12, h]], 0xadc3c4, 84));
  }
  // Terrain rises faster towards the Armory. Match the eight measured radial profiles
  // so the rider can still reach the dome on the game's own ground.
  const grades = [[0.13, 0.46, 0.94], [0.24, 0.89, 1.69], [0.38, 1.11, 2.13], [0.39, 1.19, 2.15],
    [0.26, 1, 1.8], [0.15, 0.7, 1.24], [0.06, 0.47, 0.82], [0.05, 0.41, 0.72]];
  for (const part of [...bowl, ...splash]) {
    const pos = part.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j), z = pos.getZ(j), r = Math.hypot(x, z);
      const a = (8 + Math.atan2(z, x) * 8 / tau) % 8, k = Math.floor(a);
      const grade = (h: number[]) => r < 10 ? h[0] * r / 10 : r < 20 ? h[0] + (h[1] - h[0]) * (r - 10) / 10 : h[1] + (h[2] - h[1]) * (r - 20) / 10;
      const ground = THREE.MathUtils.lerp(grade(grades[k]), grade(grades[(k + 1) % 8]), a - k);
      pos.setY(j, pos.getY(j) + ground - 0.00055 * r * r + 0.04);
    }

  }
  return group(made(bowl, 'concrete'), made(steel, 'steel'), lights(lamps, 0x7abdff), water, pool(splash));
}
const fountain: Landmark = {
  name: 'International Fountain', lat: 47.622519, lon: -122.352027, look: 0, clear: 10, body: [ngon(4.31, 8)], build: international,
  move(o, time, night) {
    const u = (o.children[3] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms;
    u.time.value = time; u.night.value = night; shine(o, night); flood(o.children[1], night, 0x809ddd, 0.75);
  },
};

const drill: P2[] = [[-37.7, -50.5], [-8, -50.5], [-8, -52.2], [8, -52.2], [8, -50.5], [37.7, -50.5], [37.7, -28],
  [35.8, -28], [35.8, 40], [49.8, 40], [49.8, 51.5], [18, 51.5], [18, 50.5], [-19, 50.5], [-19, 52], [-40, 52], [-40, 41], [-35.9, 41], [-35.9, -28], [-37.7, -28]];

/** The drill hall rises above the low ranges of offices on the north and south. */
function arsenal() {
  const stone: Parts = [], metal: Parts = [], glass: Parts = [], lamps: Parts = [], brick: Parts = [], walls = new Facade();
  const buff = 0xdedbd1, trim = 0xede9db, dark = 0x405454;
  const band = { style:'bands', colour: buff, bay: 2.48, floor: 4.3, above: true } as const;
  stone.push(prism(drill, -6, 0.69, 0x89847c), prism(drill, 9.35, 10.13, buff), prism(drill, 10.13, 10.35, trim));
  walls.ring(drill, 0.53, 9.42, band);
  // Recessed brick spandrels and long projecting sills run right round the corners.
  for (const y of [0.76, 5.05, 9.25]) stone.push(prism(drill.map(([x, z]): P2 => [x * 1.009, z * 1.006]), y, y + 0.26, trim));
  const high = rect(59, 68, 0, 6);
  brick.push(prism(high, 10, 14.04, 0x754b41));
  walls.ring(high, 14, 18.3, { ...band, style:'loft', colour: 0x754b40, bay: 3.7 });
  stone.push(block(59.92, 0.8, 69, 0, 18.49, 6, buff));
  const top: P2[] = [[-29.6, 18.75], [29.6, 18.75], [26, 20.22], [19, 21.95], [10, 22.9], [0, 23.18], [-10, 22.9], [-19, 21.95], [-26, 20.22]];
  metal.push(plate(shape(top), 68, -28, 0x858985));
  for (const z of row(19, 67)) for (let k = 2; k < top.length; k++) {
    const [u, v] = top[k - 1], [x, y] = top[k];
    metal.push(beam([u, v, z + 6], [x, y, z + 6], 0.12, 0xacaea6));
  }
  for (const s of [-1, 1]) {
    for (const z of row(10, 66)) stone.push(block(0.48, 8.27, 0.64, s * 29.48, 14.47, z + 6, buff), block(0.64, 12, 0.97, s * 35.86, 3.27, z + 6, buff));
    brick.push(block(0.25, 1.32, 68, s * 35.86, 4.23, 6, 0x6f4037));
    for (const x of row(6, 26)) {
      const u = s * (x + 23.1);
      stone.push(block(0.57, 13, 0.69, u, 2.88, -50.55, buff));
      brick.push(block(4.59, 0.91, 0.22, u - s * 0.07, 4.54, -50.6, 0x6e4037));
    }
    // Rounded, banded pilasters with cast eagles.
    const x = 9 * s;
    stone.push(dye(rod(2.07, 2.07, 16, x, -5, -51, 24), buff), dye(rod(2.23, 2.23, 0.37, x, 10.98, -51, 24), trim));
    for (let j = 0; j < 11; j++) stone.push(dye(rod(2.15, 2.15, 0.14, x, 3.03 + j * 0.44, -51, 24), trim));
    const wing: P2[] = [[0, 8.4], [0.36, 8.7], [2.23, 10.5], [2.18, 11.28], [0.65, 10.68], [0, 10.05]];
    for (const side of [-1, 1]) {
      stone.push(plate(shape(wing.map(([u, v]): P2 => [x + side * u, v])), 0.47, -53.43, trim));
      for (let j = 1; j < 6; j++) stone.push(beam([x + side * 0.22, 8.58 + j * 0.23, -53.44], [x + side * (1.23 + j * 0.19), 9.28 + j * 0.36, -53.44], 0.096, buff));
    }
    stone.push(dye(new THREE.SphereGeometry(1, 10, 7).scale(0.44, 1.17, 0.48).translate(x, 9.28, -53.33), trim),
      dye(rod(0.29, 0.33, 0.65, x, 10, -53.4), trim), prism(rect(0.34, 0.54, x, -53.67), 10.31, 10.57, trim, rect(0.21, 0.25, x + s * 0.17, -53.99)));
    for (const u of [7.85, 10.13]) {
      metal.push(block(0.43, 2.9, 0.38, s * u, 2.82, -52.85, dark));
      lamps.push(block(0.26, 2.56, 0.33, s * u, 2.82, -53.05, 0xffdfb3));
    }
  }
  stone.push(block(14.4, 5.72, 6, 0, 10.65, -50, buff), block(14.86, 0.41, 6.42, 0, 13.55, -50, trim));
  glass.push(block(13.6, 9, 0.42, 0, 3.4, -52.43, 0x405965));
  for (const u of row(13, 13.2)) metal.push(block(0.11, 8.7, 0.26, u, 3.63, -52.71, dark));
  doors(metal, glass, 0, -52.95, 6, -1.65, dark);
  // The entry stair descends to the lower end of the forecourt.
  for (let i = 0; i < 13; i++) {
    const h = -1.63 - 0.166 * i;
    stone.push(block(13.2, 6 + h, 0.39, 0, (h - 6) / 2, -53.12 - i * 0.38, 0xb5afa3));
  }
  for (const x of [-6.29, -2.17, 2.17, 6.29]) {
    metal.push(beam([x, -0.66, -53.23], [x, -2.64, -57.75], 0.06, ink));
    for (const j of [0, 6, 12]) metal.push(block(0.054, 1.08, 0.054, x, -1.16 - j * 0.166, -53.17 - j * 0.38, ink));
  }
  for (const x of row(8, 12.46)) {
    stone.push(block(0.24, 5.21, 0.26, x, 10.45, -53.08, trim), block(0.36, 0.33, 0.32, x, 13.09, -53.11, buff));
    lamps.push(block(0.46, 0.079, 0.17, x, 1.77, -55.9, 0xffe3b5));
  }
  metal.push(block(14.2, 0.41, 4.42, 0, 2, -54.06, 0x394749), block(13.9, 1.38, 0.39, 0, 6.99, -52.94, dark));
  for (const x of row(5, 12.5)) metal.push(beam([x, 2, -56], [x, 5, -52.64], 0.068, pewter));
  // The south plaza is several metres higher.
  const p: Parts = [], g: Parts = [];
  for (let i = 0; i < 9; i++) {
    const h = 4.35 - 0.165 * i;
    stone.push(block(17.2, h + 2, 0.39, 0, h / 2 - 1, 51 + 0.38 * i, 0xbdb8ac));
  }
  doors(p, g, 0, -50.77, 7, 4.3); metal.push(join(p).rotateY(Math.PI), block(19, 0.43, 4, 0, 7.8, 52, dark)); glass.push(join(g).rotateY(Math.PI));
  return group(walls.mesh(), made(stone, 'concrete'), made(brick, 'brick'), made(metal, 'paint'), made(glass, 'glass'),
    lights(lamps, 0xffd5a2), letters('A R M O R Y', 18, 1.41, 0, 7, -53.16));
}
const armory: Landmark = {
  name: 'Seattle Center Armory', lat: 47.62149, lon: -122.35087, look: 0, clear: 44, body: [drill], build: arsenal,
  move(o, _, night) { flood(o.children[1], night, 0xffdaa5, 0.66); shine(o, night); },
};

/** Chihuly's Glasshouse. The sculpture can be seen right through the conservatory. */
function conservatory() {
  const frame: Parts = [], footing: Parts = [], panes: Parts = [], flowers: Parts = [], reeds: Parts = [];
  const black = 0x253034, bronze = 0x52605f;
  const section: P2[] = [[-7.25, 0.32], [-7.25, 5.6], [-6.85, 7.29], [-5.65, 9.56], [0, 12.18], [5.65, 9.56], [6.85, 7.29], [7.25, 5.6], [7.25, 0.32]];
  const arch = (x: number): P3[] => section.map(([z, y]) => [x, y, z]);
  footing.push(block(32, 3.45, 14.85, 0, -1.38, 0, 0x79746b), block(31.82, 0.21, 14.65, 0, 0.42, 0, black));
  panes.push(skin([arch(-15.8), arch(15.8)], 0xb7dbdf, false));
  for (const s of [-1, 1]) {
    panes.push(plate(shape(section), 0.04, -0.02, 0xb4d0d1).rotateY(-tau / 4).translate(s * 15.8, 0, 0));
    for (const z of row(13, 13.9)) {
      const h = 12.1 - 0.46 * Math.abs(z) - Math.max(0, Math.abs(z) - 5.55) * 1.97;
      frame.push(block(0.15, h, 0.071, s * 15.82, h / 2, z, black));
    }
    for (const y of [2.9, 5.6]) frame.push(block(0.18, 0.16, 14.6, s * 15.8, y, 0, black), block(32, 0.14, 0.17, 0, y, s * 7.23, black));
  }
  for (const [z, y] of section) frame.push(block(32, 0.13, 0.16, 0, y, z, black));
  for (const [i, u] of row(25, 31.7).entries()) {
    const q = arch(u), w = i % 3 ? 0.063 : 0.155;
    for (let k = 1; k < q.length; k++) frame.push(beam(q[k - 1], q[k], w, black, w * 1.21));
    if (i % 3 === 0) {
      frame.push(block(0.2, 0.17, 14.45, u, 5.55, 0, bronze), block(0.14, 6.55, 0.13, u, 8.81, 0, black));
      for (const s of [-1, 1]) frame.push(beam([u, 5.6, s * 1.7], [u, 9.57, s * 5.65], 0.084, bronze), beam([u, 4.3, s * 7.26], [u, 5.58, s * 5.85], 0.124, black));
    }
  }
  for (const x of row(25, 31.7)) frame.push(dye(rod(0.083, 0.012, 0.36, x, 12.19, 0, 6), black));
  // Each fluted lip folds back over a narrow throat.
  const colours = [0xffaf15, 0xf4500c, 0xd7270f, 0xf68c07, 0xffcd2a, 0xb92a1b];
  const bloom = (seed: number, c: number) => {
    const edge = (r: number, y: number): P3[] => Array.from({ length: 14 }, (_, j) => {
      const a = j * tau / 14, d = r * (0.85 + 0.17 * Math.cos(a * 3 + seed));
      return [d * Math.cos(a), y + 0.29 * r * Math.sin(5 * a + seed), d * Math.sin(a)];
    });
    return skin([edge(0.08, -0.68), edge(0.37, -0.19), edge(0.94, 0.04), edge(1, 0.23)], c);
  };
  const stem = (x: number): P3 => [x, 6.7 + 1.59 * Math.cos(x * 0.29), 1.45 * Math.sin(x * 0.4)];
  for (const x of row(9, 28)) frame.push(beam([x, 11.45, stem(x)[2]], stem(x), 0.029, black));
  const bouquet = colours.map((c, i) => bloom(i, c));
  for (let i = 0; i < 182; i++) {
    const x = i * 28.8 / 181 - 14.4, a = i * 2.4, [u, y, z] = stem(x), r = 0.82 + 0.36 * Math.cos(i * 17);
    flowers.push(bouquet[i % 6].clone().scale(r, r, r).rotateY(i * 0.19).rotateZ(Math.cos(i) * 0.68).rotateX(a)
      .translate(u, y + Math.cos(a) * r, z + Math.sin(a) * r));
    if (i) frame.push(beam(stem(x - 28.8 / 181), stem(x), 0.21, 0x6f3620));
  }
  for (const x of [-11.8, 11.8]) {
    footing.push(block(6.6, 3.4, 2.1, x, -1.25, -8.67, 0x454945), block(6.3, 0.12, 1.9, x, 0.47, -8.67, 0x454837));
    for (let i = 0; i < 31; i++) {
      const u = x + Math.sin(i * 13) * 2.7, z = -8.68 + 0.66 * Math.cos(i * 7), h = 1.77 + 0.97 * Math.sin(i * 3) + 0.88 * Math.cos(i * 0.47);
      reeds.push(dye(bar([u, 0.45, z], [u + 0.54 * Math.cos(i), 0.76 + h, z + 0.44 * Math.sin(i)], 0.091, 0.012, 6), i % 3 ? 0x963426 : 0xf29821));
    }
  }
  // Double doors and a shallow fanlight on the garden elevation.
  for (const x of [-1.29, -0.075, 0.075, 1.29]) {
    frame.push(block(0.076, 3.21, 0.13, x, 2.02, -7.35, black));
    if (Math.abs(x) < 1) frame.push(block(0.044, 0.78, 0.15, x * 2.7, 1.52, -7.47, 0xaa8961));
  }
  for (const y of [0.59, 2.89, 3.64]) frame.push(block(2.68, 0.092, 0.16, 0, y, -7.36, black));
  const fan = new THREE.Path();
  fan.absarc(0, 3.63, 1.31, 0, Math.PI, false);
  const curve = fan.getPoints(12);
  for (let i = 1; i < curve.length; i++) {
    const p = curve[i - 1], q = curve[i];
    frame.push(beam([p.x, p.y, -7.33], [q.x, q.y, -7.33], 0.064, black));
    if (i % 4 === 0) frame.push(beam([0, 3.63, -7.33], [q.x, q.y, -7.33], 0.044, black));
  }
  for (const x of [-14.9, -8.69, 8.69, 14.9]) frame.push(block(0.15, 5.58, 0.23, x, 2.89, -7.37, bronze));
  for (const s of [-1, 1]) {
    frame.push(block(32, 0.14, 0.3, 0, 5.73, s * 7.39, black));
    footing.push(block(6.7, 0.12, 2.19, s * 11.8, 0.49, -8.67, 0x3f4734));
    for (let i = 0; i < 42; i++) {
      const a = i * 2.4, x = s * 11.8 + 2.93 * Math.cos(i * 0.7), z = -8.66 + 0.72 * Math.cos(i * 5.31), h = 0.32 + 0.25 * Math.cos(i * 4.2);
      reeds.push(dye(rod(0.14, 0.012, h + 0.15, 0, 0, 0, 5).rotateZ(0.76).rotateY(a).translate(x, 0.5, z), i % 2 ? 0x52613c : 0x375043));
    }
  }
  const glass = new THREE.Mesh(join(panes), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.13, metalness: 0.28, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
  glass.material.forceSinglePass = true;
  return group(made(footing, 'concrete'), made(frame, 'paint'), glass, made([...flowers, ...reeds], 'paint'));
}
const garden: Landmark = {
  name: 'Chihuly Garden and Glass – Glasshouse', lat: 47.620625, lon: -122.350018, look: 72.3, clear: 17, body: [rect(32, 14.85), rect(6.6, 2.1, -11.8, -8.67), rect(6.6, 2.1, 11.8, -8.67)], build: conservatory,
  move(o, _, night) { flood(o.children[1], night, 0xc5cee2, 0.37); flood(o.children[3], night, 0xffdfaa, 1.8, 20); },
};

// Fifth Avenue changes direction twice. Survey stations are east and south of the Needle,
// with rail heights relative to the road at the middle of the line.
const route = new THREE.CatmullRomCurve3([
  [-11, 6.3, -79], [23, 6.2, -79], [47, 6, -79], [80, 5.8, -78], [101, 5.7, -70], [117, 5.7, -54],
  [126, 5.7, -33], [128, 5.8, -13], [127, 6.6, 41], [126, 7.24, 85], [126, 8.35, 167], [128, 8.55, 202],
  [138, 8.62, 218], [164, 8.62, 233], [208, 8.55, 272], [300, 8.1, 352], [368, 7.95, 412], [469, 7.52, 501],
  [562, 7.14, 583], [605, 6.96, 619], [669, 6.4, 662], [756, 6, 758], [856, 3.94, 840], [882, 3.94, 865],
  [903, 5.57, 894], [920, 7.04, 920], [935.5, 8.28, 945], [941, 8.48, 954],
].map(([x, y, z]) => new THREE.Vector3(x - 469, y, z - 501)));
route.arcLengthDivisions = 600;
const length = route.getLength();
function guide(d: number, side = 0) {
  const t = THREE.MathUtils.clamp(d / length, 0, 1), p = route.getPointAt(t), f = route.getTangentAt(t);
  const a = Math.atan2(f.x, f.z), c = Math.cos(a), s = Math.sin(a), offset = side * (2.26 - 0.55 * THREE.MathUtils.smoothstep(d, length - 112, length - 48));
  const at = (x: number, y: number, z = 0): P3 => [p.x + (x + offset) * c + z * s, p.y + y, p.z - (x + offset) * s + z * c];
  return { a, at, p };
}
// Keep the columns away from intersections. The first span passes through the museum.
const junctions = [[128, -20], [126, 85], [127, 215], [164, 233], [208, 272], [300, 352], [368, 412],
  [469, 501], [562, 583], [605, 619], [669, 662], [756, 758], [856, 840], [882, 865]];
const supports = Array.from({ length: 57 }, (_, i) => {
  const d = i * length / 56;
  if (i <= 4 || i === 56) return d;
  // Move a column by a few metres if the nominal spacing lands it on a crosswalk.
  const { p } = guide(d), [x, z] = [p.x + 469, p.z + 501];
  for (const [u, v] of junctions) {
    const r = Math.hypot(x - u, z - v);
    if (r < 10) return d + (z > v ? 1 : -1) * (10 - r);
  }
  return d;
});
const piers = supports.map(d => rect(1.44, 1.55).map(([x, z]): P2 => {
  const [u, , v] = guide(d).at(x, 0, z); return [u, v];
}));

function coach(end: boolean) {
  const parts: Parts = [], enamel = 0xdedbcf, red = 0xbe3027, window = 0x213c49;
  // Each section straddles the beam. The outer cabins have a swept windscreen and a rounded nose.
  const profile: P2[] = [[-1.26, -1.04], [-1.53, -0.45], [-1.56, 0.54], [-1.44, 2.28], [-1.23, 2.64], [-0.8, 2.83],
    [0.8, 2.83], [1.23, 2.64], [1.44, 2.28], [1.56, 0.54], [1.53, -0.45], [1.26, -1.04], [0.61, -1.04], [0.61, 0.18], [-0.61, 0.18], [-0.61, -1.04]];
  parts.push(plate(shape(profile), end ? 7.89 : 9.04, -4.52, enamel));
  const mid = end ? -0.59 : 0, w = end ? 7.96 : 9.09;
  for (const s of [-1, 1]) {
    parts.push(block(0.09, 1.01, w, s * 1.538, -0.01, mid, red), block(0.088, 0.095, w, s * 1.55, -0.69, mid, 0x8d918b),
      block(0.107, 1.47, w, s * 1.491, 1.43, mid, window), block(0.09, 0.12, w, s * 1.531, 0.6, mid, ink));
    for (const z of row(6, w - 0.15)) parts.push(block(0.15, 1.59, 0.098, s * 1.503, 1.43, mid + z, enamel));
    for (const z of [-2.95, -1.46]) parts.push(block(0.1, 2.21, 0.056, s * 1.561, 1.04, z, ink));
    for (const z of row(5, w * 0.82)) parts.push(block(0.04, 0.08, w * 0.16, s * 1.556, 2.06, mid + z, 0x8cabad));
  }
  parts.push(block(1.24, 0.22, 4.9, 0, 2.91, -0.51, 0x858784));
  // Bellows bridge the outside of each joint on the curves.
  for (const s of end ? [-1] : [-1, 1]) {
    parts.push(block(2.56, 2.34, 0.51, 0, 1.41, s * 4.52, 0x3a4244));
    for (const z of [4.55, 4.64, 4.73]) parts.push(block(2.65, 2.39, 0.047, 0, 1.41, z * s, 0x606361));
  }
  if (end) {
    const wrap = (y: number, z: number, w: number): P3[] => [[-w, y, 3.3], [-w * 0.93, y, z - 0.31], [-w * 0.65, y, z - 0.04], [0, y, z], [w * 0.65, y, z - 0.04], [w * 0.93, y, z - 0.31], [w, y, 3.3]];
    const low = wrap(-0.96, 4.17, 1.32), belt = wrap(-0.45, 4.76, 1.56), sill = wrap(0.55, 4.83, 1.57), rim = wrap(2.29, 4.03, 1.43);
    parts.push(skin([low, belt], enamel, false), skin([belt, sill], red, false), skin([sill, rim], window, false),
      skin([rim, wrap(2.67, 3.77, 1.16), wrap(2.81, 3.39, 0.81)], enamel, false));
    for (const j of [1, 3, 5]) parts.push(beam(sill[j], rim[j], 0.074, enamel));
    for (const s of [-1, 1]) parts.push(dye(bar([s * 0.86, 0.23, 4.68], [s * 0.86, 0.23, 4.94], 0.18, 0.14, 10), 0xffe9b7));
    parts.push(block(1.86, 0.19, 0.22, 0, -0.62, 4.52, ink));
  }
  return made(parts, 'paint');
}

function monorail() {
  const concrete: Parts = [], fittings: Parts = [];
  for (const side of [-1, 1]) {
    const q = Array.from({ length: 281 }, (_, i) => guide(i * length / 280, side));
    concrete.push(skin(q.map(({ at }) => [at(-0.46, 0), at(0.46, 0), at(0.46, -1.51), at(-0.46, -1.51)]), 0xb2aea4));
    for (const s of [-1, 1]) fittings.push(skin(q.map(({ at }) => [at(0.466 * s, -0.32), at(0.466 * s, -0.47), at(0.51 * s, -0.47)]), 0x474844, false));
    for (const d of [0, length]) {
      const { a, p, at } = guide(d, side), [x, , z] = at(0, 0);
      concrete.push(block(0.93, 1.52, 0.24, 0, -0.76, 0, 0x787873).rotateY(a).translate(x, p.y, z));
      fittings.push(block(0.99, 0.66, 0.34, 0, 0.24, 0, 0xb1432b).rotateY(a).translate(x, p.y, z));
    }
  }
  for (const d of supports) {
    const { a, p } = guide(d);
    const pier = shape([[-0.76, -11], [-0.66, -3.7], [-1, -3.18], [-2.87, -2.12], [-2.87, -1.69], [2.87, -1.69], [2.87, -2.12], [1, -3.18], [0.66, -3.7], [0.76, -11]]);
    concrete.push(plate(pier, 1.48, -0.74, 0x9e9c93).rotateY(a).translate(p.x, p.y, p.z));
    const collar = block(1.55, 0.31, 1.63, 0, -3.84, 0, 0x8a8982);
    concrete.push(collar.rotateY(a).translate(p.x, p.y, p.z));
    for (const s of [-1, 1]) {
      const [x, y, z] = guide(d, s).at(0, 0);
      fittings.push(block(1.13, 0.23, 1.17, 0, -1.59, 0, ink).rotateY(a).translate(x, y, z));
    }
  }
  // Short platform extensions. The map supplies the enclosed parts at both stations.
  for (const [d, span] of [[16, 32], [length - 18, 36]]) {
    const { a, p } = guide(d);
    for (const s of [-1, 1]) {
      const x = s * (d < 40 ? 5.29 : 4.74);
      concrete.push(block(2.65, 0.63, span, x, 0.07, 0, 0x898983).rotateY(a).translate(p.x, p.y, p.z));
      fittings.push(block(0.17, 0.054, span, x - 1.13 * s, 0.41, 0, 0xe2b943).rotateY(a).translate(p.x, p.y, p.z));
      fittings.push(block(0.44, 0.52, span, s * 0.38, -2.16, 0, 0x4c5354).rotateY(a).translate(p.x, p.y, p.z));
      for (const z of row(6, span - 1)) {
        fittings.push(block(0.17, 3.89, 0.26, x, 0.93 + 1.39, z, 0x526362).rotateY(a).translate(p.x, p.y, p.z),
          block(3.14, 0.15, 0.26, x, 4.12, z, 0x405455).rotateY(a).translate(p.x, p.y, p.z));
        concrete.push(beam([s * 0.38, -2.18, z], [x, -0.24, z], 0.45, 0x97948d, 0.47).rotateY(a).translate(p.x, p.y, p.z));
      }
      fittings.push(block(3.24, 0.21, span, x, 4.3, 0, 0x678585).rotateY(a).translate(p.x, p.y, p.z));
    }
  }
  const cap = coach(true), body = coach(false);
  const train = [cap, body, new THREE.Mesh(body.geometry, body.material), new THREE.Mesh(cap.geometry, cap.material)];
  for (const car of train) car.castShadow = car.receiveShadow = true;
  const headlights = [-1, 1].map(s => dye(rod(0.145, 0.134, 0.065, 0, 0, 0, 10).rotateX(tau / 4).translate(s * 0.86, 0.23, 4.955), 0xffe1ac));
  train[0].add(lights(headlights, 0xffebb9));
  train[3].add(lights(headlights, 0xff6746));
  const o = group(made(concrete, 'concrete'), made(fittings, 'paint'), ...train);
  ride(o, 0, 0); return o;
}
// Measure spacing on the beam itself. Stations on the centreline bunch up on inside bends.
const trainPath = new THREE.CatmullRomCurve3(Array.from({ length: 281 }, (_, i) => new THREE.Vector3(...guide(i * length / 280, 1).at(0, 0))));
trainPath.arcLengthDivisions = 800;
const travel = trainPath.getLength();
function ride(o: THREE.Object3D, time: number, night: number) {
  // Ten seconds at each terminus. Ease into the run over the first and last ten seconds.
  const t = THREE.MathUtils.clamp(Math.abs((time + 105) % 220 - 110) - 5, 0, 100);
  const run = t < 10 ? t * t / 20 : t > 90 ? 90 - (100 - t) ** 2 / 20 : t - 5;
  const d = 19.3 + (travel - 38.6) * run / 90;
  const forward = (time + 105) % 220 > 110;
  for (const i of [0, 3]) {
    const end = o.children[i + 2].children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    end.material.emissive.setHex((i === 0) === forward ? 0xffebb9 : 0xff4736);
    end.material.emissiveIntensity = 0.24 + night * 2.6;
  }
  for (let i = 0; i < 4; i++) {
    const p = d + 13.69 - 9.13 * i, car = o.children[i + 2];
    trainPath.getPointAt(p / travel, car.position);
    const heading = trainPath.getPointAt((p + 3.8) / travel).sub(trainPath.getPointAt((p - 3.8) / travel));
    if (i === 3) heading.negate();
    car.rotation.set(-Math.atan2(heading.y, Math.hypot(heading.x, heading.z)), Math.atan2(heading.x, heading.z), 0, 'YXZ');
    if (i < 2) flood(car, night, 0xffe4c6, 0.48);
  }
}
const rail: Landmark = {
  name: 'Seattle Center Monorail', lat: 47.616007, lon: -122.343057, look: 0, build: monorail, rail: route.points.map((p) => [p.x, p.z]), body: piers, move: ride,
};

// Facing west into the promenade. In these coordinates Mercer Street runs down the right end.
const lobby: P2[] = [[ -34, -42], [-21, -40.7], [-8, -39.9], [6, -40.8], [22, -43.8], [28, -44.1], [34, -43], [39, -41], [43, -37.8], [46, -33.8], [40.5, -23.8]];
const opera: P2[] = [...lobby, [40.5, -13.4], [49, -13.4], [49, 16], [56, 16], [56, 41], [34, 41], [34, 43.8], [-56, 43.8], [-56, 20.5], [-37, 20.5], [-37, -18.5], [-53, -18.5], [-53, -35.4], [-34, -35.4]];
function mccaw() {
  const stone: Parts = [], frame: Parts = [], glass: Parts = [], lamps: Parts = [], nets: Parts = [], walls = new Facade();
  const silver = 0xb4b9bb, blue = 0x566475;
  stone.push(prism(opera, -6, 0.23, 0x5c5e63), prism(opera, 17.96, 18.8, 0x9a9993));
  walls.ring(opera, 0.11, 18.12, { style:'bands', colour: 0xa39d94, bay: 3, floor: 4.6, above: true, skip: lobby.slice(1).map((_, i) => i)});
  for (let i = 1; i < lobby.length; i++) {
    const [x, z] = lobby[i - 1], [u, v] = lobby[i], n = Math.round(Math.hypot(u - x, v - z) / 1.22);
    const at = (t: number, y: number, d = 0): P3 => [x + (u - x) * t, y, z + (v - z) * t - d];
    glass.push(skin([[at(0, 0.12), at(1, 0.12)], [at(0, 18.16), at(1, 18.16)]], 0x456879, false));
    for (let j = 0; j < n; j++) frame.push(beam(at(j / n, 0.12), at(j / n, 18), j % 4 ? 0.066 : 0.125, silver));
    for (let j = 1; j <= 5; j++) frame.push(beam(at(0, j * 3.36), at(1, j * 3.36), 0.09, silver));
    frame.push(beam(at(0, 18.64), at(1, 18.64), 0.51, 0xcad1d0), beam(at(0, 17.92), at(1, 17.92), 0.46, blue));
  }
  // The auditorium and the tall, windowless fly tower behind it.
  for (const [x, z, w, d, h] of [[0, 5, 71, 64, 24], [-4, -5, 54, 50, 29.5], [0, 24, 49, 36, 44.1], [37, 27, 20, 29, 26], [-42, 32, 26, 21, 23]]) {
    stone.push(block(w, h - 18, d, x, h / 2 + 9, z, 0x99978f), block(w + 0.5, 0.52, d + 0.5, x, h, z, 0x6e7678));
    for (const s of [-1, 1]) {
      for (const u of row(Math.ceil(w / 3), w - 0.3)) frame.push(block(0.085, h - 18, 0.18, x + u, h / 2 + 9, z + s * d / 2, silver));
      for (const v of row(Math.ceil(d / 3), d - 0.3)) frame.push(block(0.18, h - 18, 0.085, x + s * w / 2, h / 2 + 9, z + v, silver));
    }
  }
  for (const x of [-16, 8, 25]) {
    const z = x < 0 ? -41.17 : x === 8 ? -42.08 : -44.21;
    doors(frame, glass, x, z, 4, 3.33, 0x8a999f);
    frame.push(block(11, 0.32, 3.5, x, 6.88, z - 1.49, 0x444e5a));
    lamps.push(block(10, 0.07, 0.12, x, 6.72, z - 3.12, 0xfde1b4));
  }
  // Nine curved wire scrims strung across the passage, each with its own light wash.
  for (let i = 0; i < 9; i++) {
    const x = -29 + i * 8.27, end = -58.94, start = -38.8 - 3.16 * Math.sin(i * 0.52);
    const at = (t: number, y: number): P3 => [x + 2.35 * Math.sin(t * Math.PI) - 2 * t, y, start + (end - start) * t];
    const colour = [0x7e9fbc, 0x8184b7, 0xa07f95, 0x82b2b3][i % 4];
    const mesh = Array.from({ length: 13 }, (_, k) => [at(k / 12, 5.49), at(k / 12, 14.64)]);
    nets.push(skin(mesh, colour, false));
    for (let j = 0; j < 12; j++) for (const h of [5.47, 14.69]) frame.push(beam(at(j / 12, h), at((j + 1) / 12, h), 0.14, blue));
    for (let k = 0; k <= 8; k++) frame.push(beam(at(k / 8, 5.49), at(k / 8, 14.71), 0.047, pewter));
    frame.push(beam(at(1, -5), at(1, 16), 0.29, silver), beam(at(0, 14.72), at(0, 15.15), 0.15, silver));
    lamps.push(beam(at(0.31, 14.88), at(0.7, 14.88), 0.1, 0xd8e8f3));
  }
  for (const x of row(7, 12.8)) {
    frame.push(block(0.16, 0.52, 0.49, x + 2, 7.36, -42.43, blue));
    lamps.push(block(0.53, 0.09, 0.14, x + 2, 7.22, -42.68, white));
  }
  const mesh = made(nets, 'steel');
  const m = mesh.material as THREE.MeshStandardMaterial;
  m.transparent = true; m.depthWrite = false; m.opacity = 0.44; m.forceSinglePass = true;
  for (let i = 0; i < 9; i++) {
    const x = -29 + i * 8.27;
    frame.push(beam([x, 14.72, -37], [x - 2, 15.84, -59], 0.16, silver),
      beam([x - 2, 15.8, -59], [x - 2, 14.6, -55], 0.09, silver), block(0.63, 5.85, 0.63, x - 2, -2.11, -58.94, blue));
  }
  for (const x of [-16, 8, 25]) {
    const z = x < 0 ? -41.17 : x === 8 ? -42.08 : -44.21;
    for (const u of [-4.2, 4.2]) frame.push(beam([x + u, 6.97, z - 3.1], [x + u, 9.95, z + 1], 0.053, silver));
    frame.push(block(10.7, 0.29, 0.18, x, 6.84, z - 3.23, silver));
  }
  frame.push(block(17, 2.02, 0.41, 2, 8.22, -42.45, ink));
  return group(walls.mesh(), made(stone, 'concrete'), made(frame, 'paint'), made(glass, 'glass'), mesh, lights(lamps, 0xffe2c7),
    letters('M c C A W   H A L L', 16.4, 1.54, 2, 8.25, -42.68));
}
const hall: Landmark = {
  name: 'McCaw Hall', lat: 47.623957, lon: -122.350407, look: 270, clear: 36, body: [opera], build: mccaw,
  move(o, t, night) {
    shine(o, night); flood(o.children[1], night, 0xffe9da, 0.39); flood(o.children[4], night, new THREE.Color(0x869bff).lerp(new THREE.Color(0xff85c2), 0.5 + 0.5 * Math.sin(t * 0.21)).getHex(), 4.5);
  },
};

export const CENTER: Landmark[] = [tower, pacific, coliseum, fountain, armory, garden, rail, hall];
