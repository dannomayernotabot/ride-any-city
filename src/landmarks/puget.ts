import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, dye, Facade, flood, group, grown, join, lathe, lights, made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from './kit';

const pi = Math.PI, tau = 2 * pi;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const pipe = (a: P3, b: P3, r: number, c: number, n = 6) => dye(bar(a, b, r, r, n), c);
const row = (count: number, step: number) => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * step);
const oval = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, n = 12) => dye(new THREE.SphereGeometry(1, n, n * 2 / 3 | 0).scale(w, h, d).translate(x, y, z), c);

// Work in the plane of one shop front, even on the diagonal streets below Yesler.
function edges(p: P2[], visit: (length: number, put: (g: THREE.BufferGeometry) => THREE.BufferGeometry, i: number) => void) {
  p.forEach(([x, z], i) => {
    const [u, v] = p[(i + 1) % p.length], a = Math.atan2(z - v, u - x);
    visit(Math.hypot(u - x, v - z), g => g.rotateY(a).translate((x + u) / 2, 0, (z + v) / 2), i);
  });
}

function letters(text: string, w: number, h: number, ink: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 128;
  const c = canvas.getContext('2d')!;
  c.font = 'bold 98px Georgia'; c.textAlign = 'center'; c.fillStyle = ink;
  c.fillText(text, 512, 98, 1000);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, alphaTest: 0.35 }));
  o.rotation.y = pi;
  return o;
}

const smithBase: P2[] = [[-8.3, -18], [20, -18], [20, -4], [18.1, -4], [18.1, 2], [20, 2], [20, 18], [1.4, 18], [1.4, 16], [-4.8, 16], [-4.8, 18], [-18.7, 18], [-20.2, 1.3]];
function smith() {
  const walls = new Facade(), stone: Parts = [], brass: Parts = [], glass: Parts = [], roof: Parts = [], lamps: Parts = [];
  const ivory = 0xe2ded3, buff = 0xc0b5a4, gold = 0xc19758, bronze = 0x574330;
  const shaft = rect(19.6, 15.4, 4.4, -9.3);
  for (const [p, from, to, count] of [[smithBase, 9, 73, 19], [shaft, 73, 113, 12]] as [P2[], number, number, number][]) {
    walls.ring(p, from, to, { style: 'plaster', colour: ivory, bay: 2.45, floor: (to - from) / count, above: true });
    stone.push(prism(p, to - 0.2, to + 0.65, ivory));
    edges(p, (w, put) => {
      if (w < 3) return;
      for (const [y, h, d] of [[to - 6.8, 0.4, 0.7], [to - 1, 0.54, 0.55], [to - 0.3, 0.65, 1.5], [to + 0.6, 0.19, 1.2]]) stone.push(put(block(w + d * 0.65, h, d, 0, y, 0, ivory)));
      const n = Math.round(w / 2.45);
      for (const x of row(n * 3, w / (n * 3))) stone.push(put(block(0.34, 0.42, 1.02, x, to - 0.84, 0, ivory)));
      stone.push(put(block(w, 0.69, 0.35, 0, to + 0.89, 0, ivory)));
      for (const x of row(n + 1, w / n)) {
        stone.push(put(block(0.36, 5.8, 0.46, x, to - 4, 0, ivory)), put(block(0.56, 0.52, 0.8, x, to - 1.25, 0, buff)));
      }
    });
  }
  stone.push(prism(smithBase, -4.8, 0.43, 0x827c72), prism(grown(smithBase, 1.023), 8.45, 9.35, buff));
  edges(smithBase, (w, put, i) => {
    const n = Math.max(1, Math.round(w / 4.1)), gap = w / n;
    glass.push(put(block(w, 8.3, 0.15, 0, 4.45, 0.06, 0x485052)));
    for (const y of [4.85, 5.52]) stone.push(put(block(w, 0.11, 0.77, 0, y, 0, ivory)));
    stone.push(put(block(w, 1, 0.58, 0, 5.12, 0, buff)));
    for (const x of row(n + 1, gap)) {
      stone.push(put(block(0.92, 8.9, 0.8, x, 4.3, 0, 0xbfb9ae)), put(block(1.29, 5.5, 1.67, x, -1.79, 0, 0x938a7f)),
        put(block(1.26, 0.34, 1.1, x, 8.21, 0, ivory)), put(block(1.34, 0.27, 1.62, x, 4.56, 0, ivory)));
    }
    for (const x of row(n, gap)) {
      for (const dx of [-0.5, 0.5]) brass.push(put(block(0.09, 8.3, 0.16, x + dx, 4.44, -0.06, bronze)));
      brass.push(put(block(gap, 0.15, 0.22, x, 3.42, -0.05, bronze)));
      if (i !== 0 && i !== 12) continue;
      for (const s of [-1, 1]) stone.push(put(dye(rod(0.27, 0.23, 3.56, x + s * 1.51, 0.92, -0.43, 10), ivory)),
        put(dye(rod(0.32, 0.27, 0.17, x + s * 1.51, 0.94, -0.43, 10), buff)),
        put(dye(rod(0.24, 0.34, 0.22, x + s * 1.51, 4.21, -0.43, 10), ivory)));
    }
  });
  for (const [x, z] of [[-11, 7], [2, 11], [11, 9]]) {
    stone.push(block(6, 1.8, 4, x, 74.4, z, buff));
    brass.push(block(6.3, 0.19, 4.3, x, 75.36, z, 0x746b63));
  }
  const x = 5.85;
  for (let i = 0; i < 13; i++) stone.push(block(4.2, 4.32 - i * 0.17, 0.31, x, -2.12 - i * 0.085, -18.19 - i * 0.29, 0x959085));
  glass.push(block(3.18, 3.6, 0.24, x, 1.8, -18.24, 0x333133));
  for (const dx of row(5, 0.76)) brass.push(block(0.13, 3.4, 0.17, x + dx, 1.7, -18.4, gold));
  for (const y of [0.3, 2.73, 3.31]) brass.push(block(3.2, 0.22, 0.19, x, y, -18.42, gold));
  for (const s of [-1, 1]) {
    brass.push(block(0.065, 1.14, 0.13, x + s * 0.18, 1.35, -18.55, gold), block(0.35, 1.12, 0.45, x + s * 2, 3.2, -18.72, bronze));
    lamps.push(block(0.32, 0.93, 0.36, x + s * 2, 3.2, -18.87, 0xffe1ae));
  }
  brass.push(block(4, 0.98, 0.56, x, 3.91, -18.3, bronze));
  const sign = letters('SMITH TOWER', 3.45, 0.6, '#f8d088'); sign.position.set(x, 3.94, -18.6);
  // The observation walk wraps around the smaller Chinese Room.
  walls.ring(rect(16.4, 12.5, 4.4, -9.3), 113.6, 118, { style: 'hall', colour: ivory, floor: 4.4, bay: 2.4, above: true });
  edges(shaft, (w, put) => {
    for (const y of [114, 115.1]) brass.push(put(block(w, 0.1, 0.1, 0, y, 0, bronze)));
    for (const t of row(17, w / 16)) brass.push(put(block(0.055, 1.6, 0.055, t, 114.38, 0, bronze)));
  });
  roof.push(prism(rect(17.6, 13.7), 117.8, 118.65, ivory), prism(rect(17, 13.2), 118.6, 138.9, ivory, rect(2, 2)));
  for (let j = 0; j < 4; j++) {
    const a = j * pi / 2, slope = (j % 2 ? 7.5 : 5.6) / 20.3;
    for (let k = 0; k < 3; k++) for (const dx of row(3 - k, 2.2)) {
      const y = 121 + 5 * k, z = -1 - (138.9 - y) * slope;
      roof.push(block(1.45, 2, 1.2, dx, y, z, ivory).rotateY(a), block(0.89, 1.14, 0.1, dx, y - 0.2, z - 0.61, 0x404246).rotateY(a),
        dye(rod(0.447, 0.447, 0.15, 0, 0, 0, 16).rotateX(pi / 2).translate(dx, y + 0.36, z - 0.65), 0x404246).rotateY(a),
        block(1.6, 0.2, 1.26, dx, y - 0.92, z, buff).rotateY(a));
    }
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) roof.push(pipe([8.5 * a, 118.6, 6.6 * b], [a, 138.9, b], 0.115, buff));
  roof.push(lathe([[1.44, 138.8], [1.44, 139.3], [0.67, 139.6], [0.67, 140.1]], buff, 16));
  lamps.push(oval(4.4, 140.64, -9.3, 0.87, 0.87, 0.87, 0xfffbdf));
  return group(walls.mesh(), made(stone, 'stone'), made(brass, 'paint'), made(glass, 'glass'), made(roof.map(g => g.translate(4.4, 0, -9.3)), 'stone'), lights(lamps, 0xffd79b), sign);
}

const colBase: P2[] = [[-36.9, -36.6], [36.7, -36.6], [36.7, 17.9], [18.9, 17.9], [12.5, 18.3], [9.2, 19.1], [3.8, 22.3], [-1, 27], [-5.3, 34.7], [-7.6, 37], [-36.9, 37]];
function columbia() {
  const walls = new Facade(), black = 0x191b24, granite = 0x614846, frame: Parts = [], rock: Parts = [], glass: Parts = [], lamps: Parts = [];
  // The three scallops end at different floors. Trace only the outside wall of each storey.
  const high: P2[] = [[-2.4, -26.1], [1.3, -20], [4, -17.5], [9.6, -13.5], [16.6, -11.9], [25.5, -11.5], [25.5, 14.2], [18.9, 14.2], [13.7, 14.2], [8.4, 12.8], [1, 10.2], [-6.6, 6.4], [-14.9, -0.2], [-21.8, -8.9], [-24.3, -13.3]];
  const south: P2[] = [[-28.5, 16.4], [-25, 10], [-24, 6.8], [-23.4, -0.3], [-25.6, -7.4], [-29.9, -14.9], [-11.4, -25.6], [-9.1, -22.3]];
  const mid: P2[] = [...high.slice(0, 11), [0, 14.7], [-1.7, 19.8], [-6.6, 29.1], ...south];
  const low: P2[] = [...high.slice(0, 8), ...colBase.slice(3, 9), [-22.6, 24.3], [-20.8, 20.8], ...south];
  for (const [p, bottom, top] of [[low, 15, 160], [mid, 160, 223], [high, 223, 280]] as [P2[], number, number][]) {
    walls.ring(p, bottom, top, { style: 'bands', colour: black, floor: 3.73, bay: 1.64, above: true });
    frame.push(prism(p, top - 0.08, top, black));
    edges(p, (w, put, i) => {
      if (i >= 7 && i < (top === 160 ? 15 : top === 223 ? 13 : 15) || top === 280) lamps.push(put(block(w + 0.1, 0.55, 0.29, 0, top - 0.24, -0.08, 0x9fbbda)));
      for (const y of [bottom + 1, top - 2]) frame.push(put(block(w, 1.55, 0.16, 0, y, 0, 0x161821)));
    });
  }
  frame.push(prism(grown(high, 0.81), 279.9, 286, black));
  for (const [x, z] of [[-11, -10], [12, 0], [4, -3]]) {
    frame.push(dye(rod(0.22, 0.09, 8, x, 286, z), 0x74767c), block(4, 1.2, 3, x, 286.59, z, 0x393941));
  }
  rock.push(prism(colBase, -10, 0.2, granite), prism(grown(colBase, 1.006), 6.3, 7.7, granite), prism(grown(colBase, 1.009), 13.2, 15.06, granite));
  walls.ring(colBase, 7.6, 13.3, { style: 'glass', colour: black, floor: 5.7, bay: 2.25, above: true });
  edges(colBase, (w, put) => {
    const n = Math.max(1, Math.round(w / 7.3));
    glass.push(put(block(w, 6.4, 0.22, 0, 3.2, 0.1, 0x263342)));
    for (const x of row(n + 1, w / n)) {
      rock.push(put(block(1.36, 23, 1.47, x, 2.2, 0, granite)), put(block(1.7, 0.83, 1.7, x, 0.38, 0, 0x493b3d)));
    }
    for (const x of row(n * 4 + 1, w / (4 * n))) frame.push(put(block(0.13, 6.25, 0.24, x, 3.17, -0.08, black)));
    frame.push(put(block(w, 0.23, 0.23, 0, 3.63, -0.1, black)));
  });
  for (const x of row(4, 3.7)) {
    glass.push(dye(rod(1.35, 1.35, 3.2, x, 0, -37.18, 20), 0x354753));
    frame.push(dye(rod(1.4, 1.4, 0.36, x, 3.2, -37.18, 20), black));
    for (const dx of row(3, 0.88)) frame.push(block(0.09, 3.22, 0.11, x + dx, 1.6, -37.18 - Math.sqrt(1.83 - dx * dx), 0x988374));
  }
  for (const x of [-8.7, 8.7]) rock.push(block(0.55, 16, 1.1, x, -1.6, -37.5, granite));
  for (const x of [-26, 26]) {
    rock.push(block(14, 11, 3.7, x, -4.65, -38.4, granite), block(14.25, 0.19, 3.93, x, 0.86, -38.4, 0x413b3a));
    for (const t of row(6, 2.08)) frame.push(oval(x + t, 1, -38.32, 1.35, 0.67, 1.2, 0x37482b, 9));
  }
  // Fourth Avenue lies well below the uphill side of the block.
  rock.push(block(18, 10, 2.52, 0, -4.98, -37.5, granite));
  glass.push(block(16.5, 7.7, 0.27, 0, -4.63, -38.84, 0x354753));
  for (const x of row(11, 1.63)) {
    frame.push(block(0.15, 8.1, 0.31, x, -4.61, -39.01, black));
    if (Math.abs(x) < 5) frame.push(block(0.075, 1.16, 0.2, x + 0.16, -5.08, -39.24, 0xb69d87));
  }
  for (const y of [-3.25, -6.05]) frame.push(block(16.54, 0.19, 0.32, 0, y, -39.04, black));
  frame.push(block(18.4, 0.38, 2.56, 0, -2.77, -39.82, black));
  for (const x of row(7, 2.7)) lamps.push(block(1.25, 0.075, 0.24, x, -2.98, -40.59, 0xffefdc));
  for (const x of [-26, 26]) {
    glass.push(block(12, 6.8, 0.19, x, -4.1, -40.27, 0x34404c));
    for (const dx of row(7, 2)) frame.push(block(0.17, 6.94, 0.22, x + dx, -4.1, -40.37, black));
  }
  frame.push(block(19, 0.55, 4.2, 0, 4.36, -38.35, black));
  for (const x of row(7, 2.92)) {
    frame.push(pipe([x, 4.5, -40.3], [x, 7.1, -36.7], 0.065, black));
    lamps.push(block(1.3, 0.08, 0.16, x, 4.07, -39.8, 0xffefd2));
  }
  const sign = letters('COLUMBIA CENTER', 8.6, 0.63, '#ede2d5'); sign.position.set(0, 4.36, -40.48);
  return group(walls.mesh(), made(rock, 'stone'), made(frame, 'paint'), made(glass, 'glass'), lights(lamps, 0x8cbeff), sign);
}

const station: P2[] = [[-28, -20.7], [-5.2, -20.7], [-5.2, -12.4], [5.2, -12.4], [5.2, -3.3], [28, -3.3], [28, 20.7], [-28, 20.7]];

function kingStreet() {
  const brick: Parts = [], trim: Parts = [], tile: Parts = [], iron: Parts = [], lamps: Parts = [], walls = new Facade();
  const red = 0x984532, cornice = 0xd9c8ae, green = 0x305849, ink = 0x2a2825;
  trim.push(prism(station, -2, 0.56, 0x8e877d), prism(grown(station, 1.01), 6.1, 7, 0xbfb4a2), prism(grown(station, 1.023), 17.35, 18.1, cornice));
  for (const [x, z, w] of [[-16.6, 0, 19], [0, 8.7, 33]]) {
    tile.push(block(w === 19 ? 0.36 : w, 0.34, w === 19 ? w : 0.36, x, 24.05, z, 0x284836));
  }
  walls.ring(station, 0.4, 6.2, { style: 'hall', colour: 0xb6aea2, bay: 4.4, floor: 6, above: true });
  walls.ring(station, 6.95, 17.5, { style: 'brick', colour: red, bay: 3, floor: 5.25, above: true, seed: 0.72, skip: [2, 3] });
  edges(station, (w, put, i) => {
    if (i === 2 || i === 3) return;
    trim.push(put(block(w, 0.26, 0.42, 0, 12.75, 0, cornice)), put(block(w, 0.32, 1.64, 0, 18.1, 0, cornice)));
    for (const x of row(Math.round(w / 3) + 1, w / Math.round(w / 3))) {
      brick.push(put(block(0.55, 10.46, 0.44, x, 12.18, 0, red)));
      trim.push(put(block(0.74, 0.44, 0.7, x, 17.16, 0, cornice)));
    }
    if (![0, 4, 5].includes(i)) return;
    const n = Math.round(w / 4.4);
    for (const x of row(n, w / n)) {
      iron.push(put(block(2.45, 3.68, 0.24, x, 1.8, -0.1, 0x372c27)), put(block(2.15, 2, 0.18, x, 2.22, -0.21, 0x445258)));
      for (const dx of [-1.08, 0, 1.08]) iron.push(put(block(0.13, 3.54, 0.22, x + dx, 1.79, -0.22, 0x704935)));
      for (const y of [0.45, 0.84]) iron.push(put(block(2.19, 0.13, 0.1, x, y, -0.24, 0x815537)));
      for (const dx of [-0.14, 0.14]) iron.push(put(block(0.05, 0.54, 0.14, x + dx, 1.18, -0.36, 0xceae69)));
      iron.push(put(pipe([x, 4.12, -3.5], [x, 6.4, 0], 0.05, ink)));
      lamps.push(put(oval(x, 3.86, -2.9, 0.2, 0.24, 0.2, 0xfff5d6, 8)));
    }
    iron.push(put(block(w, 0.27, 3.65, 0, 4.17, -1.8, green)), put(block(w, 0.34, 0.16, 0, 4.18, -3.61, ink)));
  });
  // Two hipped roofs meet at the inside corner, with the campanile in the elbow.
  tile.push(prism(rect(58, 26, 0, 8.7), 18.1, 24, green, rect(33, 0.2, 0, 8.7)),
    prism(rect(24.7, 43.2, -16.6, 0), 18.15, 24.04, green, rect(0.18, 19, -16.6, 0)));
  const tower = rect(10.45, 10.37, 0, -7.3);
  brick.push(prism(tower, 6.8, 53.9, red), prism(rect(8.2, 8.2, 0, -7.3), 54, 63.7, red));
  for (const [y, w, h] of [[19, 11, 0.51], [44, 10.95, 0.54], [45, 11.5, 0.6], [52.45, 11.3, 0.45], [53.45, 11.9, 1.04], [54, 12.4, 0.3], [55, 8.8, 0.49], [62, 8.7, 0.34], [63.3, 9.3, 0.7]]) trim.push(block(w, h, w, 0, y, -7.3, cornice));
  for (let j = 0; j < 4; j++) {
    const put = (g: THREE.BufferGeometry) => g.rotateY(j * pi / 2).translate(0, 0, -7.3);
    for (const x of row(12, 0.87)) trim.push(put(block(0.34, 0.36, 0.92, x, 52.92, -5.44, cornice)));
    for (const x of row(3, 2.55)) for (const y of [10, 15.1]) {
      iron.push(put(block(1.04, 2.2, 0.16, x, y, -5.2, ink)));
      trim.push(put(block(1.32, 0.22, 0.5, x, y - 1.1, -5.25, cornice)));
    }
    for (const x of row(5, 2.22)) brick.push(put(block(0.72, 25.3, 0.6, x, 31.64, -5.06, 0xab5336)));
    for (const x of row(4, 2.22)) {
      for (const y of [24, 30, 36, 42]) iron.push(put(block(0.63, 1.54, 0.27, x, y, -5.19, ink)));
      const arch = new THREE.Shape();
      arch.moveTo(x - 0.82, 45.5); arch.lineTo(x + 0.82, 45.5); arch.absarc(x, 50.62, 0.82, 0, pi, false);
      iron.push(put(plate(arch, 0.2, -5.26, ink, 6)));
      trim.push(put(dye(new THREE.TorusGeometry(0.96, 0.15, 5, 14, pi).translate(x, 50.62, -5.34), cornice)));
    }
    for (const x of row(5, 2.22)) trim.push(put(dye(rod(0.26, 0.22, 5.28, x, 45.31, -5.3, 10), cornice)), put(block(0.65, 0.44, 0.65, x, 50.4, -5.26, cornice)));
    for (const x of [-3.67, 3.67]) trim.push(put(block(0.54, 7.3, 0.48, x, 58.6, -4, cornice)));
    lamps.push(put(dye(rod(2.19, 2.19, 0.2, 0, 0, 0, 48).rotateX(-pi / 2).translate(0, 58.55, -4.08), 0xf5efdb)));
    for (const [r, c] of [[2.46, cornice], [2.2, ink]]) trim.push(put(dye(new THREE.TorusGeometry(r, 0.14, 6, 40).translate(0, 58.55, -4.23), c)));
    for (let k = 0; k < 60; k++) {
      const hour = k % 5 === 0;
      iron.push(put(block(hour ? 0.15 : 0.052, hour ? 0.46 : 0.14, 0.07, 0, hour ? 1.79 : 1.96, 0, ink).rotateZ(k * tau / 60).translate(0, 58.55, -4.34)));
    }
  }
  tile.push(prism(rect(9.4, 9.4, 0, -7.3), 63.6, 64.65, green, rect(5.4, 5.4, 0, -7.3)), prism(rect(5.4, 5.4, 0, -7.3), 64.65, 73.4, green, rect(0.31, 0.31, 0, -7.3)));
  iron.push(dye(rod(0.16, 0.04, 1.4, 0, 73.3, -7.3), ink), oval(0, 73.76, -7.3, 0.29, 0.29, 0.29, 0xb69956));
  const hands = made(clockHands(0), 'paint');
  return group(walls.mesh(), made(trim, 'stone'), made(brick, 'brick'), made(tile, 'tiles'), made(iron, 'paint'), lights(lamps, 0xffeac1), hands);
}

function clockHands(minutes: number) {
  const p: Parts = [];
  for (let j = 0; j < 4; j++) for (const [period, length, width] of [[60, 1.8, 0.11], [720, 1.29, 0.19]]) {
    p.push(block(width, length + 0.34, 0.09, 0, length / 2 - 0.17, 0, 0x16191c).rotateZ(tau * minutes / period).translate(0, 58.55, -4.4 - width).rotateY(j * pi / 2).translate(0, 0, -7.3));
  }
  return p;
}

// The two halves of the museum meet above the monorail.
const northHall: P2[] = [[-26, -30], [-19, -29], [-14, -25], [10, -26], [15, -30], [20, -36], [28, -35], [39, -29], [40, -19], [36, 0], [48, 5], [54, 17], [52, 28], [40, 36], [34, 32], [27, 35], [13, 31], [7, 33], [-18, 31], [-26, 26]];
const southHall: P2[] = [[-41, -30], [-45, -26], [-52, -19], [-55, 8], [-53, 15], [-49, 17], [-49, 22], [-42, 26], [-39, 22], [-39, -28]];

function popCulture() {
  const skins: Parts = [], frame: Parts = [], glass: Parts = [], wall: Parts = [], lamps: Parts = [];
  // Each closed spline gives the position and height of the fold where the wall turns into roof.
  function fold(line: P3[], peak: P3, foot: number, colour: number, lean: number) {
    const rim = new THREE.CatmullRomCurve3(line.map(v => new THREE.Vector3(...v)), true);
    const peakAt = new THREE.Vector3(...peak), n = line.length * 6, m = 24;
    const vertices: number[] = [], faces: number[] = [];
    for (let j = 0; j<=m; j++) for (let i = 0; i < n; i++) {
      const a = i * tau / n, t = j / m, q = rim.getPoint(i / n), curve = Math.sin(t * pi);
      const k = t < 0.55 ? 1 - 0.06 * Math.sin(t * pi / 0.55) + 0.04 * Math.sin(t * tau / 0.55) : Math.cos((t - 0.55) * pi / 0.9);
      const wave = (Math.sin(a * 4 + t * 6) + 0.61 * Math.cos(a * 7 - t * 4)) * curve;
      const hem = foot > 8 ? foot - 9.5 * THREE.MathUtils.smoothstep(Math.abs(q.x + 32.5), 7, 14) : foot - 3 * THREE.MathUtils.smoothstep(q.x, 12, 21);
      const y = t < 0.55 ? hem + (q.y - hem) * t / 0.55 : q.y + (peak[1] - q.y) * Math.sin((t - 0.55) * pi / 0.9);
      const p = peakAt.clone().lerp(q, k + wave * 0.068);
      vertices.push(p.x + lean * (1 - t) * Math.cos(a), y + wave * 1.68, p.z + lean * (1 - t) * Math.sin(a));
      if (!j) continue;
      const b = j * n + i, c = j * n + (i + 1)%n;
      faces.push(b - n, b, c - n, b, c, c - n);
    }
    // Turn the lower edge back into the wall so the overhangs have a soffit.
    const centre = vertices.length / 3;
    vertices.push(peak[0], foot + 0.4, peak[2]);
    for (let i = 0; i < n; i++) faces.push(i, (i + 1) % n, centre);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); g.setIndex(faces); g.computeVertexNormals();
    const panel = dye(g, colour), tint = panel.attributes.color, normals = panel.attributes.normal;
    for (let i = 0; i < 6 * m * n; i += 6) {
      const tone = new THREE.Color(colour).multiplyScalar(0.97 + 0.13 * Math.sin(i * 21.713));
      for (let v = i; v < i+6; v++) {
        tint.setXYZ(v, tone.r, tone.g, tone.b);
        normals.setX(v, normals.getX(v) + 0.043 * Math.sin(i * 312.8));
      }
    }
    skins.push(panel);
  }
  const silver = 0xd2d0c9;
  fold([[8, 12, -25], [19, 10, -37], [30, 8, -34], [39, 14, -29], [41, 12, -10], [34, 11, 4], [16, 8, 2], [11, 12, -12]], [23, 21, -16], 3.6, silver, 1.2);
  fold([[22, 7, 1], [42, 15, -2], [55, 12, 15], [51, 10, 28], [40, 7, 37], [25, 14, 24], [16, 13, 12]], [41, 21, 19], 3.5, silver, -1.5);
  fold([[-14, 13, -4], [10, 10, -3], [28, 9, 8], [23, 14, 16], [30, 9, 34], [16, 8, 36], [8, 12, 33], [-9, 9, 34], [-12, 12, 18]], [9, 20, 14], 4, 0xe44523, 1.5);
  fold([[-20, 10, -29], [-7, 13, -33], [6, 7, -31], [16, 12, -26], [13, 18, -7], [3, 15, 0], [-16, 8, -4], [-21, 13, -15]], [-4, 23, -15], 4.6, 0x8a215c, -2.1);
  fold([[-39, 10, -32], [-20, 14, -31], [-16, 8, -24], [-22, 14, -9], [-35, 11, 4], [-52, 9, 10], [-54, 12, -16], [-49, 13, -26]], [-37, 20, -14], 11.5, 0x427fc8, 3);
  fold([[-47, 11, 6], [-32, 15, -4], [-13, 11, -10], [-6, 16, 6], [-7, 10, 30], [-22, 12, 31], [-30, 9, 25], [-46, 12, 25]], [-27, 19, 11], 10.8, 0xc19a72, 2);
  for (const p of [northHall, southHall]) {
    wall.push(prism(p, -2, 0.42, 0x58585a), prism(p, 4.8, 10.9, 0x393744, grown(p, 0.81)));
    glass.push(prism(p, 0.4, 4.9, 0x334254));
    edges(p, (w, put) => {
      const n = Math.ceil(w / 1.65);
      for (const x of row(n, w / n)) frame.push(put(block(0.09, 4.75, 0.21, x, 2.55, 0, 0x525054)));
      frame.push(put(block(w, 0.16, 0.25, 0, 3.52, 0, 0x696977)));
    });
  }
  wall.push(block(19, 1.5, 49, -32, 11.38, -1, 0x454450));
  for (const z of row(12, 4.1)) frame.push(block(13.6, 0.32, 0.2, -32.5, 10.55, z, 0x757985));
  for (const x of [-43.6, -21.4]) wall.push(block(10.9, 6.6, 42, x, 7.76, -1, 0x292c3e));
  frame.push(block(15, 0.36, 7, -2, 4.52, -28.4, 0x463441));
  for (const x of [-8.7, 4.7]) frame.push(pipe([x, 0, -26], [x, 4.43, -31.23], 0.18, 0xaaa8a6));
  for (const x of row(7, 1.91)) {
    frame.push(block(0.14, 3.52, 0.22, x - 2, 1.75, -25.98, 0xc4c3bd));
    lamps.push(block(1.46, 0.08, 0.23, x - 2, 4.33, -31.15, 0xfff3d8));
  }
  const sign = letters('MUSEUM OF POP CULTURE', 12, 0.92, 'white'); sign.position.set(-2, 4.12, -31.98);
  frame.push(block(15, 1, 0.24, -2, 4.15, -31.82, 0x282632));
  return group(made(skins, 'steel'), made(wall, 'concrete'), made(glass, 'glass'), made(frame, 'paint'), lights(lamps, 0xffddbb), sign);
}

const generators = [[32.6, 6.8, 14.9], [23.4, 6.8, 15], [9.2, 6.8, 14.8], [-0.35, 6.8, 14.9], [-24.5, 2.4, 20], [-32.6, 2.4, 21.7]];
const scrubbers = [[27.9, -2.7], [4.5, -3.1], [-28.5, -4.3], [16.6, -16.7], [21, -23.4], [25.7, -23.4]];
function gasWorks() {
  const rust: Parts = [], dark: Parts = [], pads: Parts = [], brown = 0x5d3023, soot = 0x332723, oxide = 0x91421d;
  function duct(points: P3[], radius: number, colour = brown) {
    const line = new THREE.CurvePath < THREE.Vector3>(), p = points.map(v => new THREE.Vector3(...v));
    let last = p[0];
    for (let i = 1; i < p.length - 1; i++) {
      const a = p[i].clone().lerp(p[i - 1], Math.min(0.43, radius * 2 / p[i].distanceTo(p[i - 1])));
      const b = p[i].clone().lerp(p[i + 1], Math.min(0.43, radius * 2 / p[i].distanceTo(p[i + 1])));
      line.add(new THREE.LineCurve3(last, a)); line.add(new THREE.QuadraticBezierCurve3(a, p[i], b)); last = b;
    }
    line.add(new THREE.LineCurve3(last, p[p.length - 1]));
    rust.push(dye(new THREE.TubeGeometry(line, points.length * 5, radius, 8), colour));
  }
  function walk(x: number, z: number, y: number, r: number) {
    dark.push(lathe([[r - 1, y - 0.24], [r, y - 0.24], [r, y], [r - 1, y]], soot, 20).translate(x, 0, z));
    for (const h of [0.53, 1.08]) rust.push(lathe([[r, y + h], [r, y + h + 0.063]], oxide, 20).translate(x, 0, z));
    for (let k = 0; k < 10; k++) dark.push(block(0.065, 1.25, 0.075, x+Math.cos(k * tau / 10) * r, y+0.51, z+Math.sin(k * tau / 10) * r, soot));
  }
  generators.forEach(([x, z, h], i) => {
    const tall = i >= 4, r = i === 4 || !i ? 2.8 : 3.15;
    pads.push(dye(rod(r + 0.4, r + 0.4, 3.05, x, -2, z, 16), 0x968878));
    rust.push(lathe([[r, 1], [r, 2.2], [r - 0.35, 2.6], [r - 0.35, h - 5.2], [r, h - 4.5], [r, h - 1], [r * 0.84, h - 0.43], [r * 0.5, h], [0, h]], i % 2 ? brown : 0x773e27, 22).translate(x, 0, z));
    for (const y of [2, 3.1, h - 5.4, h - 4.2, h - 1.7]) {
      const w = y > 2 && y < h - 5 ? r - 0.27 : r + 0.09;
      dark.push(lathe([[w - 0.18, y], [w, y], [w, y + 0.18], [w - 0.18, y + 0.18]], soot, 20).translate(x, 0, z));
    }
    walk(x, z, h - 1, r + 0.75);
    for (let j = 0; j < 8; j++) {
      const a = j * pi / 4;
      dark.push(block(0.13, 0.17, 1.2, 0, h - 1.22, r + 0.15, soot).rotateY(a).translate(x, 0, z));
    }
    if (tall) walk(x, z, 8.5, r + 0.62);
    rust.push(dye(rod(0.84, 0.84, 1.25, x, h - 0.29, z, 12), soot), dye(rod(0.58, 0.58, 2, x + 1.5, h - 0.9, z, 10), oxide));
    for (const s of [-1, 1]) {
      dark.push(dye(rod(0.22, 0.22, h + 1, x + s * 2.1, 0, z - 2.7, 8), soot));
      rust.push(pipe([x + s * 2.1, 1, z - 2.7], [x + s * 2.1, h - 1, z + 0.3], 0.09, brown));
    }
    // Each pair feeds a common scrubber through two wash boxes.
    const [u, v] = scrubbers[i >> 1], b = u + (i % 2 ? -2.3 : 2.3);
    rust.push(dye(rod(1.39, 1.39, 3.5, b, 2.3, v, 14), brown), dye(rod(1.43, 1, 0.46, b, 5.79, v, 14), oxide));
    for (const dx of [-0.79, 0.79]) for (const dz of [-0.79, 0.79]) dark.push(block(0.19, 4.36, 0.19, b + dx, 0.15, v + dz, soot));
    duct([[x, h - 2, z], [x, h - 2, v + 2.4], [b, h - 2, v], [b, 6, v]], 0.56, i % 2 ? oxide : brown);
    for (const dx of [-0.36, 0.36]) dark.push(block(0.09, h + 2.5, 0.09, x + dx, h * 0.5, z + r + 0.32, soot));
    for (let y = 0.4; y < h+1; y += 0.47) rust.push(block(0.76, 0.057, 0.09, x, y, z+r+0.32, oxide));
  });
  scrubbers.forEach(([x, z], i) => {
    const h = [14.6, 14.6, 17, 9, 12, 10][i];
    pads.push(block(3.5, 3.7, 3.5, x, -0.21, z, 0x877669));
    rust.push(lathe([[1.54, 1.6], [1.54, h - 0.85], [1.12, h - 0.27], [0.5, h], [0, h]], i < 3 ? 0x824632 : soot, 16).translate(x, 0, z));
    for (let y = 2; y < h; y += 2.25) dark.push(dye(rod(1.6, 1.6, 0.15, x, y, z, 14), soot));
    walk(x, z, h - 1.23, 1.97);
    if (i < 3) duct([[x, 5, z], [x + 1.82, 5, z - 1], [x + 1.82, h + 0.9, z - 1], [x, h + 0.9, z], [x, h - 0.4, z]], 0.24);
  });
  for (const x of [4.5, 27.9, -28.5]) {
    const z = x < 0 ? -4.3 : x > 10 ? -2.7 : -3.1;
    duct([[x, 4, z], [x, 4, -9], [x, 8, -9]], 0.27, soot);
    dark.push(pipe([x, 4.1, -9], [x, 7.97, z], 0.1, soot));
  }
  for (const z of [-9, -10.1]) {
    duct([[-28.5, 8, -4.3], [-28.5, 8, z], [27.9, 8, z], [27.9, 8, -2.7]], 0.39, z === -9 ? brown : oxide);
    for (const x of row(7, 8.8)) dark.push(block(0.17, 10, 0.17, x, 2.7, z, soot));
  }
  duct([[4.5, 9, -3.1], [4.5, 9, -16.7], [16.6, 9, -16.7], [21, 9, -23.4], [25.7, 9, -23.4]], 0.43);
  // Latticed service bridges, with guard rails along both sides.
  for (const [a, b, z, y] of [[-32.6, -24.5, 2.4, 19], [0, 32.6, 6.8, 13.8], [-28.5, 27.9, -9.55, 8.56]]) {
    const count = Math.ceil((b - a) / 3), step = (b - a) / count;
    dark.push(block(b - a, 0.19, 1.55, (a + b) / 2, y, z, soot));
    for (const s of [-1, 1]) {
      const v = z + s * 0.75;
      for (const dy of [-0.96, 0.63, 1.16]) rust.push(block(b - a, 0.086, 0.095, (a + b) / 2, y + dy, v, brown));
      for (let i = 0; i<=count; i++) {
        const x = a + i * step;
        dark.push(block(0.1, 2.23, 0.11, x, y + 0.1, v, soot));
        if (i < count) dark.push(pipe([x, y - 0.96, v], [x + step, y, v], 0.08, soot, 4));
      }
    }
  }
  return group(made(rust, 'copper'), made(dark, 'copper'), made(pads, 'concrete'));
}

const posts = row(6, 3.5).flatMap(x => [-1.92, 1.92].map(z => [x, z]));
function pergola() {
  const iron: Parts = [], panes: Parts = [], bulbs: Parts = [], black = 0x262c2c, edge = 0x434747;
  const ring = (r: number, t: number, x: number, y: number, z: number) => dye(new THREE.TorusGeometry(r, t, 4, 12).translate(x, y, z), black);
  for (const [x, z] of posts) {
    iron.push(lathe([[0.24, -2], [0.24, 0.18], [0.2, 0.23], [0.18, 0.68], [0.22, 0.74], [0.22, 0.82], [0.14, 0.9], [0.116, 1.08], [0.098, 2.89], [0.16, 2.96], [0.15, 3.1], [0.24, 3.32], [0.23, 3.48], [0, 3.49]], black, 10).translate(x, 0, z),
      block(0.52, 0.11, 0.52, x, 3.45, z, edge), block(0.46, 0.12, 0.46, x, 0.24, z, edge));
    for (const s of [-1, 1]) {
      iron.push(ring(0.09, 0.037, x + s * 0.16, 3.26, z), ring(0.075, 0.025, x + s * 0.08, 2.7, z));
      if (Math.abs(x + s * 0.85) > 9) continue;
      iron.push(ring(0.16, 0.032, x + s * 0.34, 3.24, z), ring(0.094, 0.024, x + s * 0.68, 3.36, z),
        pipe([x, 2.66, z], [x + 0.95 * s, 3.55, z], 0.052, black, 5));
    }
    iron.push(dye(rod(0.126, 0.056, 0.49, x, 3.59, z), black), oval(x, 4.08, z, 0.12, 0.16, 0.12, edge, 8));
  }
  // The glazing follows the arc of the iron ribs. Leave the whole walkway open.
  const arc = (x: number, w: number, r: number, c: number) => dye(new THREE.CylinderGeometry(r, r, w, 18, 1, true, -1.03, 2.06).rotateZ(pi / 2).rotateX(-pi / 2).translate(x, 2.06, 0), c);
  panes.push(arc(0, 18.3, 2.5, 0x9fb4b0));
  for (const x of row(31, 3.5 / 6)) iron.push(arc(x, 0.066, 2.52, black), arc(x, 0.064, 2.47, edge));
  for (const a of row(9, 1.03 / 4)) iron.push(block(18.35, 0.061, 0.061, 0, 2.06 + 2.5 * Math.cos(a), 2.5 * Math.sin(a), black));
  for (const z of [-1.92, 1.92]) {
    iron.push(block(18.3, 0.19, 0.24, 0, 3.57, z, black), block(18.4, 0.08, 0.34, 0, 3.69, z, edge));
    for (const x of row(5, 3.5)) {
      iron.push(block(0.08, 0.33, 0.08, x, 3.31, z, black), dye(rod(0.153, 0.09, 0.11, x, 3.1, z), edge));
      bulbs.push(oval(x, 2.96, z, 0.19, 0.2, 0.19, 0xffefcf, 10));
    }
  }
  for (const x of [-9.09, 9.09]) {
    iron.push(arc(x, 0.17, 2.55, black), arc(x, 0.17, 2.43, black));
    for (const s of [-1, 1]) iron.push(pipe([x, 3.56, s * 1.94], [x, 4.57, 0], 0.052, black));
  }
  for (const z of [-1.92, 1.92]) for (const x of row(5, 3.5)) {
    iron.push(ring(0.202, 0.016, x, 2.96, z), ring(0.202, 0.016, 0, 2.96, 0).rotateY(pi / 2).translate(x, 0, z), oval(x, 2.69, z, 0.084, 0.13, 0.084, black, 8));
  }
  for (const x of row(60, 0.3)) iron.push(ring(0.13, 0.023, x, 4.7, 0));
  for (const x of row(6, 3.5)) {
    iron.push(dye(rod(0.11, 0.016, 0.55, x, 4.5, 0), black), block(0.12, 0.11, 4.29, x, 3.56, 0, black));
    iron.push(block(0.083, 0.072, 3.27, x, 4.042, 0, edge));
    for (const z of row(7, 0.47)) iron.push(ring(0.205, 0.024, 0, 3.83, 0).rotateY(pi / 2).translate(x, 0, z));
  }
  const glass = made(panes, 'glass');
  Object.assign(glass.material, { transparent:true, opacity: 0.48, depthWrite:false });
  return group(made(iron, 'paint'), glass, lights(bulbs, 0xffdf9d));
}

const foot = (r: number, c: number): P2[] => [[c - r, -r], [r - c, -r], [r, c - r], [r, r - c], [r - c, r], [c - r, r], [-r, r - c], [-r, c - r]];
function rainier() {
  const walls = new Facade(), concrete: Parts = [], alloy: Parts = [], glass: Parts = [], light: Parts = [];
  const white = 0xd1cbbb, silver = 0xd3d4d1, dark = 0x363636, plan = foot(20.9, 1.28);
  // The concrete meets the underside of the offices almost horizontally.
  const flare = (t: number) => foot(10.57 + 10.31 * (1 - Math.sqrt(1 - t * t)), 0.6 + 0.68 * t);
  concrete.push(prism(foot(10.66, 0.63), -3, 0.32, 0x74706a));
  for (let i = 0; i < 24; i++) {
    const a = Math.sin(pi * i / 48), b = Math.sin(pi * (i + 1) / 48);
    concrete.push(prism(flare(a), 4.4 + 32.6 * a, 4.4 + 32.6 * b, white, flare(b)));
  }
  walls.ring(plan, 37, 154.7, { style: 'bands', colour: silver, bay: 1.46, floor: 3.8, above: true });
  alloy.push(prism(grown(plan, 1.001), 36.88, 37.7, silver), prism(grown(plan, 1.003), 154.6, 156.8, silver), prism(foot(18.6, 1), 156.7, 157, 0x777877));
  edges(plan, (w, put) => {
    if (w < 3) {
      alloy.push(put(block(w, 118, 0.15, 0, 96, 0, silver)));
      return;
    }
    for (const x of row(28, w / 27)) alloy.push(put(block(0.21, 118, 0.29, x, 96, 0, silver)));
  });
  for (const x of [-8, 8]) {
    alloy.push(block(12, 1.37, 7, x, 157.58, 2, 0x77797b));
    for (const dx of row(3, 3.74)) alloy.push(dye(rod(1.66, 1.46, 0.59, x + dx, 158.26, 2, 14), 0x43494c));
  }
  glass.push(prism(foot(10.48, 0.7), 0.28, 4.5, 0x31434d));
  for (let j = 0; j < 4; j++) {
    const put = (g: THREE.BufferGeometry) => g.rotateY(j * pi / 2);
    for (const x of row(13, 1.6)) {
      alloy.push(put(block(0.1, 4.52, 0.18, x, 2.21, -10.5, dark)));
      if (Math.abs(x) > 3.3) concrete.push(put(block(0.52, 6.55, 0.56, x, 1.18, -10.37, white)));
    }
    alloy.push(put(block(20, 0.14, 0.26, 0, 3.25, -10.54, dark)));
    if (j % 2) continue;
    for (const x of [-1.6, 1.6]) {
      glass.push(put(dye(rod(1.35, 1.35, 3.06, x, 0, -10.71, 20), 0x42515c)));
      alloy.push(put(dye(rod(1.38, 1.38, 0.2, x, 3.04, -10.71, 20), silver)));
      for (const dx of [-0.89, 0, 0.89]) alloy.push(put(block(0.085, 3, 0.08, x + dx, 1.54, -10.74 - Math.sqrt(1.83 - dx * dx), silver)));
    }
    alloy.push(put(block(9.6, 0.3, 4.2, 0, 3.7, -12.47, dark)), put(block(9.6, 0.05, 4.21, 0, 3.85, -12.47, silver)));
    for (const x of row(6, 1.65)) light.push(put(block(1, 0.06, 0.18, x, 3.54, -13.9, 0xfff2d3)));
  }
  for (const y of [40, 75, 113, 153]) alloy.push(prism(grown(plan, 1.005), y - 0.08, y + 0.08, 0x929393));
  for (const x of [-4.45, 4.45]) {
    alloy.push(pipe([x, 3.8, -14.45], [x, 5.38, -10.54], 0.054, dark));
    concrete.push(block(0.52, 5.82, 0.6, x, 0.77, -12.86, white));
  }
  for (const z of [-10.95, 10.95]) concrete.push(block(6.45, 2.3, 2.53, 0, -1.14, z, 0x847f76));
  for (const x of [-3.88, 3.88]) {
    alloy.push(block(0.4, 2.56, 0.28, x, 1.28, -10.86, dark));
    light.push(block(0.16, 2.15, 0.13, x, 1.32, -11.02, 0xffedc9));
  }
  const sign = letters('RAINIER TOWER', 6, 0.76, '#453b31'); sign.position.set(0, 5.34, -10.63);
  return group(walls.mesh(), made(concrete, 'concrete'), made(alloy, 'paint'), made(glass, 'glass'), lights(light, 0xfff2d3), sign);
}

function troll() {
  const stone: Parts = [], steel: Parts = [], car: Parts = [], windows: Parts = [];
  const grey = 0x85837c, shadow = 0x514f4a, light = 0x94938b;
  // A bent, tapering sweep for the fingers and the heavy locks of hair.
  function curl(points: P3[], r: number, tip: number, colour: number, flat = 1) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const g = new THREE.TubeGeometry(path, 12, 1, 8), a = g.attributes.position;
    for (let i = 0; i<=12; i++) {
      const t = i / 12, p = path.getPointAt(t), size = r + (tip - r) * t;
      for (let j = 0; j<=8; j++) {
        const k = i * 9 + j;
        a.setXYZ(k, p.x + size * (a.getX(k) - p.x), p.y + size * flat * (a.getY(k) - p.y), p.z + size * (a.getZ(k) - p.z));
      }
    }
    g.computeVertexNormals();
    stone.push(dye(g, colour), oval(...points[points.length - 1], tip, tip * flat, tip, colour, 8));
  }
  stone.push(oval(0.2, 0.15, 1.9, 5.56, 3.98, 3.45, grey, 30), oval(0, 2.44, 0.07, 2.71, 2.98, 2.29, grey, 36),
    oval(-0.13, 1.11, -1.21, 2.02, 1.58, 1.51, grey, 24), oval(0.28, 0.04, -2, 1.7, 0.69, 1.07, shadow, 22));
  // One bright hubcap under the low brow. The other eye disappears under the fringe.
  stone.push(oval(-0.98, 3.13, -1.95, 0.76, 0.63, 0.35, 0x494944, 22));
  steel.push(oval(-0.98, 3.12, -2.19, 0.485, 0.49, 0.315, 0xb6bbbf, 26), dye(new THREE.TorusGeometry(0.48, 0.06, 8, 28).translate(-0.98, 3.12, -2.32), 0x939a9e));
  curl([[-2.15, 3.14, -0.91], [-1.53, 3.68, -1.85], [-0.8, 3.62, -2.23], [-0.1, 3.25, -2.16]], 0.49, 0.32, grey);
  curl([[-1.97, 2.51, -1.2], [-1.28, 2.58, -2.1], [-0.84, 2.63, -2.23], [-0.12, 2.97, -2.12]], 0.35, 0.17, light, 0.7);
  curl([[0.03, 3.72, -1.51], [0, 2.95, -2.16], [-0.18, 2.09, -2.77], [-0.28, 1.57, -3.14]], 0.47, 0.66, light);
  stone.push(oval(-0.21, 1.51, -3.13, 0.94, 0.7, 0.73, light, 24));
  for (const s of [-1, 1]) {
    stone.push(oval(s * 0.7 - 0.17, 1.44, -2.96, 0.53, 0.46, 0.49, grey, 18), oval(s * 0.66 - 0.18, 1.24, -3.4, 0.19, 0.115, 0.063, 0x48443d));
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      curl([[0, 1.5, -2.45], [s * (0.78 + t * 0.5), 1.21 + t * 0.67, -2.76 + t * 0.37], [s * (1.5 + t * 0.6), 0.64 + t, -2.41 + t * 0.84], [s * (1.14 + 1.2 * t), -0.42, -2.99 + t]], 0.35, 0.15, i % 2 ? 0x85847e : grey);
    }
  }
  for (let i = 0; i < 14; i++) {
    const t = i / 13, a = 2.3 * t - 0.4;
    curl([[-1.42 + 1.81 * t, 4.45, 1.21], [-0.88 + 1.7 * t, 5.12 - t * 0.36, -0.36], [0.42 + 2.21 * t, 4.09 - t * 0.99, -1.92 + t * t * 2.69],
      [0.53 + 2.76 * t, 2.18 - 0.95 * t, -2.08 + 2.13 * t * t], [0.6 + 2.55 * t, 1.3 - 1.5 * t, -2.55 + 1.76 * t * t + 0.23 * Math.cos(a * 5)]], 0.38, 0.14, i % 2 ? grey : light);
  }
  for (let i = 0; i < 6; i++) curl([[-0.48, 4.88, 0.18], [-1.84, 4.26, -1.13+0.48 * i], [-2.71, 2.21, -0.88+0.44 * i], [-2.94, 1, -1.34+0.36 * i]], 0.41, 0.23, grey);
  // Right palm rests flat. The left reaches over the roof of the half-buried Beetle.
  curl([[2.86, 1.19, 1.84], [4.36, 1.28, 0.41], [4.75, 0.71, -1.32], [4, 0.56, -2.35]], 1.77, 1.06, grey);
  stone.push(oval(3.87, 0.42, -2.6, 1.67, 0.87, 1.3, grey, 22));
  for (const x of row(5, 0.66)) {
    const z = -4.55 + 0.53 * x * x;
    curl([[3.87 + x * 0.71, 0.55, -2.5], [3.81 + x, 0.71, -3.16 + 0.29 * x * x], [3.61 + x * 1.33, 0.24, z]], 0.47, 0.32, grey);
    stone.push(oval(3.6 + x * 1.33, 0.49, z, 0.21, 0.07, 0.23, light));
  }
  curl([[-2.71, 1.43, 2.33], [-4.61, 1.03, 0.53], [-5.06, 1.08, -1.48], [-4.15, 1.38, -2.08]], 1.81, 1.07, grey);
  stone.push(oval(-4.1, 1.38, -2.69, 1.69, 0.99, 1.41, grey, 22));
  for (const dx of row(4, 0.64)) {
    const x = -3.96 + dx;
    curl([[x, 1.49, -2.36], [x, 1.94, -3.1], [x + 0.18, 1.35, -3.74], [x + 0.32, 0.57 + 0.25 * dx * dx, -3.92]], 0.43, 0.29, light);
    stone.push(oval(x + 0.31, 0.76 + 0.25 * dx * dx, -4.19, 0.21, 0.24, 0.055, grey));
  }
  curl([[-3.61, 1.1, -1.87], [-2.3, 1.26, -2.15], [-2.27, 0.79, -2.93]], 0.54, 0.34, grey);
  const blue = 0x597279;
  car.push(oval(0, 0.37, 0, 0.86, 0.57, 2.07, blue, 24), oval(0, 1.16, 0.24, 0.73, 0.28, 0.96, blue, 20));
  windows.push(oval(0, 0.83, 0.22, 0.76, 0.55, 1.27, 0x2d363b, 20));
  for (const s of [-1, 1]) {
    car.push(oval(s * 0.65, 0.37, -1.34, 0.35, 0.42, 0.69, blue, 18), oval(s * 0.66, 0.49, -1.95, 0.172, 0.18, 0.073, 0xe2dbbb));
    steel.push(dye(new THREE.TorusGeometry(0.169, 0.035, 6, 18).translate(s * 0.66, 0.49, -1.98), 0xbdbcb4));
    car.push(dye(rod(0.335, 0.335, 0.2, 0, -0.1, 0, 16).rotateZ(pi / 2).translate(s * 0.89, 0.06, -1.26), 0x252626));
  }
  car.push(block(0.38, 0.18, 0.06, 0, 0.37, -2.081, 0xb7ac92));
  steel.push(block(1.85, 0.13, 0.17, 0, 0.21, -2.06, 0xd2d0cb));
  for (const g of [...car, ...steel.slice(2), ...windows]) g.rotateY(-0.38).translate(-3.78, 0, -3.35);
  for (let i = 0; i < 8; i++) {
    const x = i * 0.235 - 0.85;
    curl([[x, 1.02, -2.61], [x * 1.6, 0.4, -2.84], [x * 1.84, -0.25, -3.23 + Math.abs(x) * 0.25]], 0.28, 0.17, i % 2 ? grey : 0x74716c);
  }
  for (const g of stone) {
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
      pos.setXYZ(k, x + 0.029 * Math.sin(9 * y + 3 * z), y + 0.042 * Math.cos(5 * x + 7 * z), z + 0.031 * Math.sin(7 * x - 3 * y));
    }
  }
  // The approach drops about a metre in six. Bed the fingers and both wheels in it.
  stone.push(oval(0, -0.69, -0.04, 6.29, 0.83, 5.64, 0x757169, 24));
  for (const g of [...stone, ...car, ...steel, ...windows]) g.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0, 0, 0.128));
  return group(made(stone, 'concrete'), made(steel, 'steel'), made(car, 'paint'), made(windows, 'glass'));
}

export const PUGET: Landmark[] = [
  { name: 'Smith Tower', high: true, lat: 47.601965, lon: -122.331729, look: 238.4, clear: 16, body: [[smithBase[0], [3.75, -18], [3.75, -21.8], [7.95, -21.8], [7.95, -18], ...smithBase.slice(1)]], build: smith,
    move(o, _, night) { flood(o.children[4], night, 0xff8936, 1.05, 600); shine(o, night); } },
  { name: 'Columbia Center', high: true, lat: 47.604541, lon: -122.330721, look: 238, clear: 28, build: columbia, body: [[colBase[0], [-33, -36.6], [-33, -40.3], [-19, -40.3], [-19, -36.6], [-9, -36.6], [-9, -39], [9, -39], [9, -36.6], [19, -36.6], [19, -40.3], [33, -40.3], [33, -36.6], ...colBase.slice(1)]],
    move(o, _, night) { shine(o, night, 3.4); } },
  { name: 'King Street Station', lat: 47.598428, lon: -122.329954, look: 271, clear: 12, build: kingStreet, body: [station],
    move(o, _, night) {
      shine(o, night, 1.3); flood(o, night, 0xffddab, 0.48, 85);
      const minute = Math.floor(Date.now() / 60000);
      if (o.userData.minute === minute) return;
      o.userData.minute = minute;
      const [h, m] = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
      const hands = o.children[6] as THREE.Mesh;
      hands.geometry.dispose(); hands.geometry = join(clockHands(h * 60 + m));
    } },
  { name: 'Museum of Pop Culture', lat: 47.621502, lon: -122.34824, look: 270, clear: 54, body: [northHall, southHall], build: popCulture,
    move(o, _, night) { shine(o, night); flood(o, night, 0xffbbeb, 0.38, 40); } },
  { name: 'Gas Works Park', lat: 47.645134, lon: -122.33485, look: 270, clear: 37, build: gasWorks,
    body: [...generators.map(([x, z]) => ngon(3.76, 6, 0, x, z)), ...scrubbers.map(([x, z], i) => rect(i < 3 ? 7.5 : 3.5, 3.5, x, z)), ...row(7, 8.8).flatMap(x => [-9, -10.1].map(z => rect(0.21, 0.21, x, z)))] },
  { name: 'Pioneer Square Pergola', lat: 47.601861, lon: -122.333917, look: 180, build: pergola, body: posts.map(([x, z]) => rect(0.51, 0.51, x, z)),
    move(o, _, night) { shine(o, night); } },
  { name: 'Rainier Tower', high: true, lat: 47.608824, lon: -122.334367, look: 58.7, clear: 13, body: [foot(10.65, 0.61), ...[-1, 1].map(s => rect(6.04, 1.55, 0, s * 11.33))], build: rainier,
    move(o, _, night) { shine(o, night); flood(o.children[1], night, 0xffe8cf, 0.4, 50); } },
  // The game deck touches the ground at the pin. The next span south has room for the head.
  { name: 'Fremont Troll', lat: 47.650751, lon: -122.347423, look: 180, build: troll,
    body: [[[-6.2, -1.8], [-5.3, -4], [-3.9, -5.6], [-2.1, -5.1], [-1.7, -3.2], [1.9, -3], [2.6, -4.5], [4.4, -4.6], [5.9, -2.1], [6, 1.8], [3.5, 4.5], [0, 5.2], [-4.7, 4], [-6.2, 1]]] },
];
