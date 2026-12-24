import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, dye, Facade, flood, group, join, lathe, lights, made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from './kit';
import { hash } from '../shared/geo';

const tau = Math.PI * 2, ivory = 0xe7e4da, white = 0xf4f3ed, iron = 0x343c40;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c = ivory) => dye(box(w, h, d, x, y, z), c);
const beam = (a: P3, b: P3, r: number, c = iron, end = r) => dye(bar(a, b, r, end, 6), c);

// For the mosaics and the ruled surfaces of the roofs. Each panel takes its own colour.
class Panels {
  private pos: number[] = [];
  private rgb: number[] = [];
  private colour = new THREE.Color();
  face(c: number, a: P3, b: P3, d: P3, e?: P3) {
    const { r, g, b: blue } = this.colour.setHex(c);
    for (const v of e ? [a, b, d, a, d, e] : [a, b, d]) { this.pos.push(...v); this.rgb.push(r, g, blue); }
  }
  // Join two sections, given in the same order around the perimeter.
  strip(c: number, a: P3[], b: P3[], closed = false) {
    for (let i = 0; i < a.length - (closed ? 0 : 1); i++) {
      const j = (i + 1) % a.length;
      this.face(c, a[i], a[j], b[j], b[i]);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3));
    g.computeVertexNormals();
    return g;
  }
}

const piers = [-135.8, -130.7, -124.3, -118, -111.6, -105.3, -98.7, -92.1, -85.8, -79.6, -73, -66.5, -60.2, -53.6, -47.1, -40.6, -34.3, -28, -21.4, -14.8, -8.6, -2.3, 4.2, 10.8, 17.2, 23.6, 30.1, 36.7, 43, 49.3, 55.9, 62.4, 68.8, 75.2, 82, 88.6, 94.9, 101.2, 107.9, 114.6, 120.9, 127.1, 133];
const feet = piers.map((x, i) => i === 0 ? rect(20, 3.8, -144.5) : i === 42 ? rect(23, 4.5, 143) : x > 12 ? rect(2.82, 4.26, x, 0.24) : rect(2.7, 3.87, x));

function lapa() {
  const lime: Parts = [], track: Parts = [], car: Parts = [], lamps: Parts = [];
  const arch = (base: number, top: number, depth: number) => {
    const s = new THREE.Shape();
    s.moveTo(-3.22, base); s.lineTo(-1.93, base); s.lineTo(-1.93, top - 2.55);
    s.absarc(0, top - 2.55, 1.93, Math.PI, 0, true);
    s.lineTo(1.93, base); s.lineTo(3.22, base); s.lineTo(3.22, top); s.lineTo(-3.22, top);
    if (base > 0) for (const x of [-2.55, 2.55]) {
      const hole = new THREE.Path(); hole.absarc(x, top - 1.03, 0.29, 0, tau); s.holes.push(hole);
    }
    return plate(s, depth, -depth / 2, ivory, 9);
  };
  const pair = join([arch(-2, 8.45, 3.72), arch(8.45, 16.8, 3.54)]);
  for (let i = 1; i < piers.length; i++) {
    const a = piers[i - 1], b = piers[i];
    lime.push(pair.clone().scale((b - a) / 6.44, 1, 1).translate((a + b) / 2, 0, 0));
  }
  // Toward Santa Teresa the backs of the mapped piers step out to the west.
  for (const x of piers) if (x > 12) {
    lime.push(prism(rect(2.82, 0.72, x, 2.02), -2, 14.55, ivory, rect(2.74, 0.7, x, 2)),
      prism(rect(2.74, 0.7, x, 2), 14.55, 15.13, ivory, rect(2.61, 0.12, x, 1.72)));
  }
  // A weathered stone course at the spring of each tier.
  for (const x of piers) for (const y of [5.86, 14.2]) {
    lime.push(block(2.6, 0.11, y < 8 ? 3.84 : 3.65, x, y, 0, 0xd5d1c5));
  }
  for (const x of piers) lime.push(block(2.71, 2.7, 3.87, x, -0.65, 0, 0xaba596), block(2.64, 0.18, 3.93, x, 0.74, 0, 0xd3cebf));
  for (const [x, w] of [[-145.15, 18.7], [143.75, 21.5]]) lime.push(block(w, 18.8, x > 0 ? 4.46 : 3.8, x, 7.4, 0));
  lime.push(block(309, 0.24, 3.84, 0, 8.44, 0), block(309, 0.29, 3.98, 0, 16.91, 0, white));
  for (const s of [-1, 1]) {
    track.push(block(309, 0.11, 0.11, 0, 17.1, s * 0.55, iron));
    for (const h of [17.25, 17.75, 18.18]) track.push(block(309, 0.06, 0.06, 0, h, s * 1.73, iron));
    const post = block(0.075, 1.16, 0.075, 0, 17.6, s * 1.73, iron);
    for (let i = -90; i <= 90; i++) track.push(post.clone().translate(i * 1.71, 0, 0));
  }
  // Traction wire hung from cantilevers on the west parapet.
  for (let i = -7; i <= 7; i++) {
    const x = i * 22;
    track.push(beam([x, 17, 1.68], [x, 22.86, 1.68], 0.084, iron, 0.057),
      beam([x, 22.47, 1.68], [x, 22.47, -0.43], 0.05), beam([x, 21.4, 1.68], [x, 22.47, 0.52], 0.043));
  }
  track.push(block(308, 0.038, 0.038, 0, 22.39, 0, iron));
  car.push(beam([-1.3, 20.6, 0], [2.24, 22.39, 0], 0.052), block(0.11, 0.08, 0.93, 2.24, 22.37, 0, iron));
  // The yellow Santa Teresa bonde, open along both sides.
  const yellow = 0xf6ae17;
  car.push(block(8.7, 0.42, 2.2, 0, 17.52, 0, iron), block(9.5, 0.23, 2.45, 0, 17.84, 0, yellow),
    block(9.9, 0.22, 2.63, 0, 20.31, 0, 0x563826), block(8.9, 0.26, 1.55, 0, 20.52, 0, 0x95633a));
  for (const s of [-1, 1]) {
    car.push(block(0.18, 1.01, 2.34, s * 4.65, 18.41, 0, yellow), block(9.5, 0.14, 0.26, 0, 17.6, s * 1.23, 0x573527));
    lamps.push(beam([s * 4.71, 18.43, 0], [s * 4.8, 18.43, 0], 0.19, 0xffedac));
    for (let i = -4; i <= 4; i++) car.push(block(0.095, 2.35, 0.095, i * 1.15, 19.07, s * 1.11, yellow));
    for (const x of [-3, 3]) car.push(beam([x, 17.45, 0], [x, 17.45, s * 0.7], 0.34));
  }
  for (let i = -3; i <= 3; i++) car.push(block(0.12, 0.82, 2.1, i * 1.15, 18.32, 0, 0x924d1b));
  return group(made(lime, 'stone'), made(track, 'paint'), group(made(car, 'paint'), lights(lamps, 0xffdf94)));
}

// Rua Manoel Carneiro. Long landings between flights, with tiled bathtubs as planters.
function selaron() {
  const tile = new Panels(), stone: Parts = [], leaves = new Panels();
  const red = [0xbc2014, 0xd62213, 0xeb371a, 0xae1915, 0xf0441e, 0xdf1e10], azulejo = [0x1758a8, 0xf7cb26, 0x188353, 0xede8d4, 0x33aeaf, 0x173f89, 0xfff5db];
  const pick = (p: number[], i: number, j: number) => p[Math.floor(hash(i, j) * p.length)];
  const w = 2.31, run = 115 / 15;
  for (let f = 0; f < 15; f++) {
    const z = -57.5 + f * run, y = -3.65 + f * 0.95, n = f < 5 ? 15 : 14, rise = f === 0 ? 2.45 : 0.95, h = rise / n;
    for (let i = 0; i < n; i++) {
      const b = z + 0.35 * i, back = i === n - 1 ? z + run : b + 0.35, t = y + 0.95 - (n - i - 1) * h;
      tile.face(0x816a54, [-w, t - h, b], [-w, t, b], [w, t, b], [w, t - h, b]);
      tile.face(0xa68972, [-w, t, b], [-w, t, back], [w, t, back], [w, t, b]);
      for (let j = 0; j < 22; j++) {
        const x = j * 0.21 - w + 0.004, u = x + 0.202, v = b - 0.004, k = i + f * 17;
        const c = i % 4 === 0 ? azulejo[f % 3] : pick(azulejo, k, j);
        tile.face(c, [x, t - h + 0.004, v], [x, t, v], [u, t, v], [u, t - h + 0.004, v]);
        tile.face(j === 0 || j === 21 ? red[2] : pick([0xdbb795, 0xc89e83, 0xe4c6a4, 0xd8ac89], k, j),
          [x, t + 0.003, b], [x, t + 0.003, back - 0.01], [u, t + 0.003, back - 0.01], [u, t + 0.003, b]);
      }
    }
    // A mosaic flag in the landing, with its blue circle set into the yellow diamond.
    if (f % 3 === 0) {
      const t = y + 0.96, m = z + 6.25;
      tile.face(0x16854a, [-1.53, t, m - 0.94], [-1.53, t, m + 0.94], [1.53, t, m + 0.94], [1.53, t, m - 0.94]);
      tile.face(0xffd21e, [-1.36, t + 0.005, m], [0, t + 0.005, m + 0.83], [1.36, t + 0.005, m], [0, t + 0.005, m - 0.83]);
      const disc = (a: number): P3 => [0.48 * Math.sin(a), t + 0.011, m + 0.48 * Math.cos(a)];
      for (let i = 0; i < 20; i++) tile.face(0x244895, [0, t + 0.011, m], disc(i * tau / 20), disc((i + 1) * tau / 20));
    }
    for (const s of [-1, 1]) {
      const x = s * w, edge = x - s * 0.008;
      for (let k = 0; k < 3; k++) {
        const a = z + run * k / 3, t = y + 1.08 + k * 0.4 + (k === 1 && f % 3 === 0 ? 0.8 : 0);
        stone.push(block(0.74, t + 7, run / 3, x + s * 0.37, (t - 7) / 2, a + run / 6, red[0]),
          block(0.79, 0.075, run / 3, x + s * 0.37, t, a + run / 6, red[4]));
        for (let j = 0; j < 12; j++) for (let l = 0; l < 7; l++) {
          const b = a + 0.213 * j + 0.005, v = t - 0.04 - l * 0.211, m = j + k * 13 + f * 41;
          const c = pick(hash(m, s * l) < 0.22 ? azulejo : red, m, l);
          tile.face(c, [edge, v, b], [edge, v, b + 0.204], [edge, v - 0.202, b + 0.204], [edge, v - 0.202, b]);
        }
      }
      const a = z + run - 1.2, x0 = x + s * 0.36, y0 = y + 1.88;
      stone.push(block(0.55, 0.05, 1.74, x0, y0 + 0.027, a, 0x473530));
      for (let k = 0; k < 27; k++) {
        const angle = k * 2.4, b = a + hash(k, f) * 1.48 - 0.74, tip = y0 + 0.2 + hash(k, 3) * 0.65;
        leaves.face(pick([0x34743c, 0x679339, 0x27592c, 0x839b39], k, f), [x0 - 0.11, y0, b], [x0 + 0.11, y0, b + 0.06],
          [x0 + 0.48 * Math.sin(angle), tip, b + 0.52 * Math.cos(angle)]);
      }
    }
  }
  // The name is set across a run of yellow tiles, read from Rua Joaquim Silva.
  const sign = lettering('ESCADARIA  SELARÓN', 0, -2.782, -52.615, 3.85, 0.178, '#162c65');
  stone.push(block(4.1, 0.183, 0.04, 0, -2.79, -52.59, 0xfbd646));
  for (const s of [-1, 1]) for (let j = 0; j < 4; j++) for (let k = 0; k < 14; k++) {
    const x = s * (w + 0.005 + j * 0.184), v = -2.64 - k * 0.19, z = -57.506;
    tile.face(pick(hash(j, k)<0.35 ? azulejo: red, k, j), [x, v, z], [x + s * 0.177, v, z], [x + s * 0.177, v - 0.181, z], [x, v - 0.181, z]);
  }
  stone.push(block(w * 2, 17.64, 0.13, 0, 1.76, 57.46, 0x8e7667));
  return group(made(stone, 'stone'), made([tile.geometry()], 'paint'), made([leaves.geometry()], 'grass'), sign);
}

const museumPlan: P2[] = [[-11, -96], [11, -96], [16, -83], [18, -48], [17, 74], [13, 110], [9, 127], [-9, 127], [-13, 110], [-17, 74], [-18, -48], [-16, -83]];

/** The comb of sunshades continues beyond both ends of the galleries. */
function tomorrow() {
  const shell: Parts = [], glazing: Parts = [], fins = new Panels(), solar = new Panels(), lamps: Parts = [], skin = new Facade();
  const core = museumPlan.map(([x, z]): P2 => [x, z * 0.966]);
  const lip = core.map(([x, z]): P2 => [x * 1.17, z * 1.025]);
  skin.ring(core, 0.25, 6.2, { style: 'glass', colour: 0x46787f, bay: 2.3, floor: 6, top: lip, above: true });
  shell.push(prism(museumPlan, -2.2, 0.34, 0xb7bcb9), prism(lip, 6.1, 7.1, white), prism(lip, 7.1, 13.5, white, core));
  const width = (z: number) => 25 - 0.00064 * (z + 10) ** 2;
  const pool: Parts = [];
  for (const s of [-1, 1]) {
    const side: P2[] = [[s * 11, -90], [s * 23, -68], [s * 26, 35], [s * 21, 104], [s * 10, 139], [s * 8, 116], [s * 15, 72], [s * 15, -40]];
    shell.push(prism(side, -2, 0.17, ivory));
    pool.push(prism(side.map(([x, z]) => [x * 0.966, z * 0.982]), 0.16, 0.24, 0x38aead));
    // Two broad white blades sweep up from the lobby to the tips of the cantilevers.
    for (const d of [-1, 1]) {
      const section = (t: number): P3[] => {
        const z = d * (168 - (d < 0 ? 80 : 47) * t), x = s * (width(z) * 0.77), y = 15.46 - 14.95 * t ** 3;
        return [[x, y, z], [x - s * (0.64 + 1.2 * t), y + 1.06, z], [x - s * (0.73 + 1.41 * t), y - 0.1, z], [x - s * 0.1, y - 0.54, z]];
      };
      for (let k = 0; k < 24; k++) fins.strip(white, section(k / 24), section((k + 1) / 24), true);
    }
  }
  for (const s of [-1, 1]) {
    // Angled ribs of the canopy and the narrow photovoltaic leaves above them.
    const end = (z: number, x: number, y: number): P3 => [s * x, y, z];
    for (let i = 0; i < 84; i++) {
      const z = i * 4 - 168, u = z + 4, w = width(z), v = width(u);
      const rib = (b: number): P3[] => [end(b, 0, 12.6), end(b, 4, 13.3), end(b, width(b) * 0.79, 15.65), end(b, width(b), 17.6)];
      fins.strip(white, rib(z), rib(z + 0.84));
      const face = rib(z), bottom = face.map(([x, y, a], k): P3 => [x, y - [1.9, 1.38, 0.78, 0.1][k], a]);
      fins.strip(ivory, face, bottom); fins.strip(white, bottom, bottom.map(([x, y, a]) => [x, y, a + 0.84]));
      fins.strip(white, rib(z + 0.84), bottom.map(([x, y, a]) => [x, y, a + 0.84]));
      for (const [k, h] of [[0.16, 13], [0.78, 15.5], [1, 17.55]]) {
        const chord = (a: number, r: number) => [end(a, r * k - 0.28, h), end(a, r * k, h + 0.14), end(a, r * k + 0.1, h - 0.3), end(a, r * k - 0.22, h - 0.63)];
        fins.strip(white, chord(z, w), chord(u, v), true);
      }
      const leaf = (a: number, r: number, h: number) => [end(a, 2.1, h), end(a, r * 0.88, h + 1.3)];
      solar.strip(white, leaf(z, w, 15.7), leaf(z + 2.25, v, 17));
      fins.strip(white, [end(z, w * 0.82, 15.58), end(z, w * 0.86, 16.98)],
        [end(z + 0.31, w * 0.82, 15.58), end(z + 0.31, w * 0.86, 16.98)]);
      solar.strip(0x355267, leaf(z + 0.19, w - 0.38, 15.85), leaf(z + 2.1, v - 0.38, 16.96));
      fins.strip(white, [end(z, 0, 10.7), end(z, 2.2, 11.1), end(z, 2.1, 15.7), end(z, 0, 16)], [end(u, 0, 10.7), end(u, 2.2, 11.1), end(u, 2.1, 15.7), end(u, 0, 16)]);
    }
    for (let j = 0; j < 14; j++) {
      const z = j * 14 - 84, r = 19.6 - 0.00042 * z ** 2;
      // Arches turned on their sides, falling to a point between each pair of windows.
      for (const d of [-1, 1]) {
        const section = (t: number): P3[] => {
          const a = z + d * 7 * (1 - Math.cos(t)), y = 0.12 + 12.65 * Math.sin(t), x = r + 2.7 * Math.sin(t);
          return [end(a, x, y), end(a, x - 3.6, y), end(a + d * 0.68, x - 3.6, y - 0.88), end(a + d * 0.68, x - 0.38, y - 0.88)];
        };
        for (let i = 0; i < 9; i++) fins.strip(white, section(i * tau / 36), section((i + 1) * tau / 36), true);
      }
    }
    const z = s < 0 ? -96 : 127;
    glazing.push(block(23, 11.9, 0.42, 0, 6, z, 0x45747d));
    for (const y of [3.52, 6.44, 9.35]) shell.push(block(23, 0.12, 0.67, 0, y, z, white));
    for (let i = -7; i <= 7; i++) shell.push(block(0.13, 12, 0.64, i * 1.55, 6, z, white));
    for (const d of [-1, 1]) {
      shell.push(beam([d * 15, -1, z - 5 * s], [d * 8, 13, z + s], 2.3, white, 1.1));
      lamps.push(block(8, 0.14, 0.6, d * 4, 3.5, z + s * 0.24, 0xfff3da));
    }
    shell.push(block(24, 0.45, 6.9, 0, 12.2, z - s * 2.7), block(23.4, 2.4, 7, 0, -1.02, z - s * 2.6));
  }
  // Frame the central bank of doors under the overhang.
  for (let i = -3; i <= 3; i++) {
    const x = i * 1.55;
    shell.push(block(0.09, 3.31, 0.3, x, 1.79, -96.42, iron), block(0.64, 0.07, 0.22, x + 0.35, 1.21, -96.57, ivory));
  }
  const leaves = made([solar.geometry()], 'paint');
  leaves.userData.open = leaves.geometry.attributes.position.array.slice();
  return group(skin.mesh(), made(shell, 'stone'), made([fins.geometry()], 'paint'), made(glazing, 'glass'), made(pool, 'paint'), lights(lamps, 0xffe3ad), leaves);
}

// As the light fades, the photovoltaic leaves fold toward the fixed ribs.
function closeLeaves(o: THREE.Object3D, night: number) {
  const leaves = o.children[6] as THREE.Mesh, g = leaves.geometry, p = g.attributes.position;
  const angle = Math.round(night * 100) * 0.004;
  if (angle === leaves.userData.angle) return;
  leaves.userData.angle = angle;
  const open = leaves.userData.open, sin = Math.sin(angle), cos = Math.cos(angle), slope = 1.3 / 2.25;
  for (let i = 0; i < p.count; i++) {
    const z = open[i * 3 + 2], dz = z - 4 * Math.floor(z / 4);
    p.setY(i, open[i * 3 + 1] + dz * ((cos - 1) * slope - sin));
    p.setZ(i, z + dz * ((cos - 1) + sin * slope));
  }
  p.needsUpdate = true; g.computeVertexNormals();
}

const oval = (a: number, b: number, n = 120): P2[] => ngon(1, n).map(([x, z]) => [x * a, z * b]);
// Follow the projecting feet of the concrete frames so the bays between remain open.
const stadium = Array.from({ length: 60 }, (_, i) => {
  const a = i * tau / 60, s = Math.sin(a), c = Math.cos(a);
  return [[-1.45, 146], [-1.45, 154], [1.45, 154], [1.45, 146]].map(([x, r]): P2 => [s * r + c * x, -c * (r - 18) + s * x]);
}).flat();
function maracana() {
  const concrete: Parts = [], steel: Parts = [], lamps: Parts = [], seats = new Panels(), bowl = new Panels(), roof = new Panels();
  const pale = 0xd8d5c8, blue = 0x82b6c6, dark = 0x344454;
  // The pitch runs along x. Draw each course as one continuous oval.
  const at = (i: number, a: number, y: number, b = a - 18): P3 => [Math.sin(i * tau / 120) * a, y, -Math.cos(i * tau / 120) * b];
  const band = (g: Panels, c: number, a: number, y: number, b: number, h: number) => {
    for (let i = 0; i < 120; i++) g.face(c, at(i, a, y), at(i + 1, a, y), at(i + 1, b, h), at(i, b, h));
  };
  for (const [a, y, b, h, c] of [[146, -2, 146, 10, 0xabb9b8], [146, 10, 150, 10, pale], [150, 10, 150, 11.4, blue], [150, 11.4, 144, 11.4, pale],
    [144, 11.4, 144, 21, dark], [144, 21, 152, 21, pale], [152, 21, 152, 22.7, blue], [152, 22.7, 143, 22.7, pale], [143, 22.7, 143, 30, dark],
    [143, 30, 158, 30, pale], [158, 30, 158, 32, white], [158, 32, 131, 32, pale], [131, 32, 129, 28, 0x55575b], [129, 28, 76, 1, blue], [76, 1, 76, -1, pale]]) band(bowl, c, a, y, b, h);
  // Sixty concrete frames carry the compression ring. Alternating high and low seams tension the fabric.
  for (let i = 0; i < 120; i++) {
    const a = -i * tau / 120;
    if (!(i % 2)) {
      const base = at(i, 150, -2), top = at(i, 156, 30);
      concrete.push(prism(rect(2.7, 8), -2, 30, pale, rect(2.7, 6, 0, -6)).rotateY(a).translate(base[0], 0, base[2]));
      steel.push(beam(at(i, 149, 32), at(i, 149, 39), 0.57, white), beam(at(i, 146, 32), at(i, 153, 39), 0.35, white),
        beam(at(i, 152, 32), at(i, 146, 39), 0.35, white), beam(top, at(i, 149, 39), 0.32, white));
    }
    const gate = (w: number, h: number, d: number, y: number, r: number, c: number) => {
      const [x, , z] = at(i + 0.5, r, 0);
      return block(w, h, d, 0, 0, 0, c).rotateY(a - tau / 240).translate(x, y, z);
    };
    concrete.push(gate(6.85, 5.8, 1.2, 2.8, 146, dark), gate(7, 0.55, 2.2, 5.9, 146, white), gate(6.8, 1.45, 1.2, 7.1, 146, [0x337292, 0x43866c, 0xe5a72b, 0x3882aa][Math.floor(i / 30)]));
    lamps.push(gate(5.6, 0.16, 0.3, 5.6, 146.7, white));
    const sail = (k: number) => [at(k, 149, 39), at(k, 128, 43 - k % 2 * 1.8), at(k, 92, 43.7 - k % 2 * 1.2), at(k, 72, 41.6, 49)];
    roof.strip(i % 2 ? 0xe5e5dd : 0xf5f5f2, sail(i), sail(i + 1));
    if (!(i % 2)) steel.push(beam(at(i, 149, 39), at(i, 72, 39, 49), 0.14, 0x939a99), beam(at(i, 72, 39, 49), at(i, 72, 41.6, 49), 0.2, white));
    for (let k = 0; k < 26; k++) {
      const r = 77 + 2 * k, y = 1.25 + k * 1.04, c = i % 5 === 0 ? pale : [0x49a5cb, 0x77b5c7, 0xf2cc46, 0xeab635, 0x8cbb81][Math.floor(k / 6)];
      seats.face(c, at(i, r, y), at(i + 1, r, y), at(i + 1, r + 2, y + 1.04), at(i, r + 2, y + 1.04));
    }
  }
  for (const h of [36.9, 39]) band(roof, white, 149, h, 149, h + 0.52);
  for (let i = 0; i < 120; i++) {
    roof.face(ivory, at(i, 72, 39, 49), at(i + 1, 72, 39, 49), at(i + 1, 72, 41.6, 49), at(i, 72, 41.6, 49));
    const next = (u: number, y: number) => at(i + u, 146.8, y);
    for (let k = 1; k < 12; k++) {
      const u = k / 12;
      bowl.face(0xa8b8bc, next(u, 0), next(u + 0.013, 0), next(u + 0.013, 5.58), next(u, 5.58));
    }
    for (const y of [12.55, 23.88]) {
      bowl.face(white, at(i, 149, y), at(i + 1, 149, y), at(i + 1, 149, y + 0.14), at(i, 149, y + 0.14));
      steel.push(beam(at(i, 149, y - 1.3), at(i, 149, y + 0.1), 0.085, white));
    }
  }
  // The floodlight banks hang inside the tension ring.
  for (let i = 0; i < 120; i += 2) {
    const [x, y, z] = at(i, 72, 39, 49), a = -i * tau / 120;
    steel.push(block(4.4, 0.89, 0.81, 0, -0.29, 0, iron).rotateY(a).translate(x, y, z));
    lamps.push(block(4.25, 0.35, 0.7, 0, -0.56, 0.18, white).rotateY(a).translate(x, y, z));
  }
  const turf: Parts = [prism(oval(77, 59), -1, 0.24, 0x53934c)];
  for (let k = -5; k <= 5; k++) turf.push(block(10, 0.05, 73, 10 * k, 0.25, 0, k % 2 ? 0x599d53 : 0x68a958));
  for (const s of [-1, 1]) {
    turf.push(block(105, 0.02, 0.22, 0, 0.29, s * 34, white), block(0.22, 0.02, 68, s * 52.5, 0.29, 0, white),
      block(0.22, 0.02, 40.3, s * 36, 0.29, 0, white));
    for (const d of [-1, 1]) turf.push(block(16.5, 0.02, 0.22, s * 44.25, 0.29, d * 20, white));
  }
  turf.push(block(0.22, 0.02, 68, 0, 0.29, 0, white), dye(new THREE.RingGeometry(9, 9.2, 48).rotateX(-tau / 4).translate(0, 0.311, 0), white));
  return group(made([bowl.geometry(), ...concrete], 'concrete'), made([seats.geometry(), roof.geometry(), ...steel], 'paint'), made(turf, 'grass'), lights(lamps, 0xffdda1));
}

function lettering(words: string, x: number, y: number, z: number, w: number, h: number, colour: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1536; canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = colour; ctx.textAlign = 'center'; ctx.font = 'bold 112px Georgia';
  ctx.fillText(words, 768, 103, 1528);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(x, y, z), new THREE.MeshStandardMaterial({ map, alphaTest: 0.36 }));
  return sign;
}

// Centre the site between the main block and the pool. The pool has its own street front.
const hotelX = -24.8, hotelZ = 11.2;
function palace() {
  const walls = new Facade(), stucco: Parts = [], rails: Parts = [], windows: Parts = [], lamps: Parts = [];
  const chalk = 0xece9e1, cream = 0xcfc6b5, bronze = 0x514b41;
  const line = (w: number, h: number, d: number, y: number, z: number, c = white) => block(w, h, d, 0, y, z, c);
  const bay = { style: 'plaster', colour: chalk, bay: 3.6, floor: 3.9, above: true } as const;
  const plan = rect(75.6, 31.8, 0, -0.4);
  walls.ring(plan, 0.55, 6.3, { ...bay, style: 'hall', floor: 6, colour: cream }).ring(plan, 6.3, 25.8, bay)
    .ring(rect(71, 27), 26, 30.2, { ...bay, style: 'hall' });
  stucco.push(prism(plan, -2, 0.65, 0xaea69b));
  for (const [y, h, b, c] of [[5.84, 0.33, 0.55, chalk], [6.21, 0.51, 1.1, white], [6.58, 0.11, 1.35, white], [10.14, 0.29, 0.62, chalk],
    [21.9, 0.32, 0.54, chalk], [25.42, 0.47, 0.56, cream], [25.82, 0.43, 1.25, white], [26.2, 0.24, 1.6, white], [26.61, 0.66, 0.42, chalk]]) {
    stucco.push(line(75.6 + b, h, 31.8 + b, y, -0.4, c));
  }
  stucco.push(line(72, 0.46, 28, 30.1, 0), line(71.4, 0.67, 27.5, 30.6, 0, chalk), line(55, 1.1, 15, 31.38, 1, cream));
  // Iron balconies alternate with pairs of full-height pilasters.
  const grille: Parts = [block(3.03, 0.075, 0.085, 0, 1, -0.91, bronze), block(3.03, 0.07, 0.08, 0, 0.22, -0.91, bronze)];
  for (let i = -6; i <= 6; i++) grille.push(block(0.043, 1, 0.052, i * 0.245, 0.52, -0.91, bronze));
  for (const s of [-1, 1]) grille.push(block(0.08, 0.08, 0.94, s * 1.47, 1, -0.46, bronze));
  const rail = join(grille);
  for (let i = -10; i <= 10; i++) {
    const x = i * 3.6;
    for (let j = 0; j < 5; j++) {
      const y = 6.39 + j * 3.9;
      stucco.push(block(2.53, 0.16, 0.38, x, y + 3.08, -16.38, white));
      if (Math.abs(i) < 7 && (j === 0 || j === 3 || (j !== 4 && [0, 1, 5].includes(Math.abs(i))))) {
        stucco.push(block(3.19, 0.24, 1.16, x, y, -16.73, white));
        rails.push(rail.clone().translate(x, y + 0.1, -16.31));
      }
    }
    if (i % 2 === 0) for (const s of [-1, 1]) {
      const u = x + s * 1.63;
      stucco.push(block(0.39, 18.9, 0.46, u, 15.95, -16.4), block(0.59, 0.68, 0.62, u, 25, -16.4, white),
        block(0.65, 5.68, 0.65, u, 3.2, -16.45), block(0.73, 0.65, 0.8, u, 0.83, -16.49, white));
    }
  }
  for (const x of [-30.6, 0, 30.6]) {
    const w = x ? 11.4 : 15;
    stucco.push(block(w, 1.43, 1.12, x, 27.12, -16.3, chalk), block(w + 0.42, 0.28, 1.34, x, 27.94, -16.31, white));
    for (const s of [-1, 1]) {
      const u = x + s * (w / 2 - 0.5);
      stucco.push(block(1, 2.1, 1.22, u, 27.23, -16.4), lathe([[0.33, 28.2], [0.4, 28.37], [0.23, 28.54], [0.46, 29.11], [0.41, 29.38], [0, 29.55]], white, 12).translate(u, 0, -16.4));
    }
  }
  // Projecting end bays wrap the corners of the ocean front.
  for (const s of [-1, 1]) {
    const x = s * 31.5;
    for (const y of [6.3, 10.2, 14.1, 18, 21.9, 25.8]) {
      stucco.push(block(12.9, 0.28, 1.73, x, y, -16.95, white));
      for (const d of [-1, 1]) {
        const u = x + d * 6.06;
        stucco.push(block(0.57, 3.86, 1.51, u, y - 1.92, -16.88, chalk), block(0.78, 0.38, 1.68, u, y - 0.34, -16.9, white));
      }
      if (y < 25) for (let k = -1.5; k <= 1.5; k++) rails.push(rail.clone().translate(x + k * 2.94, y + 0.1, -16.75));
    }
  }
  // Bronze and glass porte-cochère.
  windows.push(line(13, 5.41, 0.21, 3, -16.74, 0x394748), line(17, 0.19, 6.8, 4.63, -19.61, 0x658688));
  for (let i = -4; i <= 4; i++) {
    rails.push(block(0.14, 4.7, 0.22, i * 1.6, 2.38, -16.91, bronze), block(0.14, 0.19, 6.9, i * 2.1, 4.71, -19.65, bronze));
    lamps.push(block(0.16, 0.09, 5.4, i * 1.94, 4.49, -19.56, 0xffebbb));
  }
  rails.push(line(17.2, 0.46, 0.33, 4.62, -23, bronze));
  for (const s of [-1, 1]) {
    rails.push(dye(rod(0.2, 0.14, 6.6, s * 7.87, -2, -22.6), bronze), beam([s * 7.9, 4.66, -22.6], [s * 7.9, 6.34, -16.45], 0.068, bronze));
  }
  for (let j = 0; j < 4; j++) stucco.push(block(16.4 + j, 0.15, 2 + j * 0.76, 0, 0.54 - j * 0.14, -17.7, cream));
  const terrace: Parts = [block(30, 0.12, 45, 53.3, 0.39, -8, 0xd7c7ad)];
  stucco.push(block(30, 2.52, 45, 53.3, -0.93, -8, cream), block(32.6, 0.44, 5.8, 52.6, 4.47, -32.1, white));
  terrace.push(block(16.7, 0.18, 33.9, 53.3, 0.5, -7, white), block(16, 0.14, 33.2, 53.3, 0.54, -7, 0x399da7));
  for (let k = 0; k <= 10; k++) {
    const x = 36.7 + 3.18 * k;
    stucco.push(dye(rod(0.18, 0.145, 6.4, x, -2, -34.28), white), block(0.56, 0.47, 0.56, x, 4.17, -34.28),
      block(0.55, 0.26, 6, x, 4.79, -32, white));
  }
  for (const s of [-1, 1]) for (let j = 0; j < 7; j++) {
    const x = 53.3 + s * 11.17, z = -23 + j * 5.22;
    terrace.push(dye(rod(0.046, 0.046, 2.74, x, 0.45, z), bronze), dye(rod(1.93, 0.11, 0.71, x, 2.57, z, 10), white));
    for (const u of [-1, 1]) terrace.push(block(2.12, 0.27, 0.81, x, 0.62, z + u * 0.89, 0xc2aa83), block(1.96, 0.12, 0.74, x, 0.8, z + u * 0.89, 0xf3ede4));
  }
  const result = group(walls.mesh(), made(terrace, 'paint'), made(stucco, 'stone'), made(rails, 'paint'), made(windows, 'glass'), lights(lamps, 0xffe4ad),
    lettering('COPACABANA PALACE', 0, 27.12, -16.9, 12.9, 1.16, '#564838'));
  for (const part of result.children) part.position.set(hotelX, 0, hotelZ);
  return result;
}

// Four quadrants of concrete sun-breakers, interrupted by the arms of the glass cross.
function cathedral() {
  const stone: Parts = [], bronze: Parts = [], grid = new Panels(), glass = new Panels(), base = 0xb8afa0, rim = 0xd1c8ba;
  const colours = [[0x2c604e, 0x45694e, 0x365d53], [0x84452d, 0xa27442, 0x886046], [0x285978, 0x2e709d, 0x424780], [0x7b3335, 0x954537, 0x933b5d]];
  const radius = (y: number) => 55.9 - Math.max(4, y) * 0.53;
  for (let k = 0; k < 4; k++) {
    const a = k * tau / 4, turn = (x: number, y: number, r: number): P3 => [x * Math.cos(a) + r * Math.sin(a), y, x * Math.sin(a) - r * Math.cos(a)];
    const arc = (t: number, y: number, inset = 0): P3 => {
      const r = radius(y), cut = Math.asin(7.3 / r), u = a + cut + (tau / 4 - 2 * cut) * t;
      return [(r - inset) * Math.sin(u), y, -(r - inset) * Math.cos(u)];
    };
    const row = (y: number, inset: number, count: number) => Array.from({ length: count + 1 }, (_, i) => arc(i / count, y, inset));
    const cross = (x: number, y: number, inset: number) => turn(x, y, Math.sqrt(radius(y) ** 2 - 7.3 ** 2) - inset);
    for (let j = 0; j < 30; j++) {
      const y = 5 + j * 2.25, h = y + 2.25, n = 25 - Math.floor(j / 5) * 3;
      grid.strip(0x41413c, row(y, 1.64, n), row(h, 1.64, n));
      grid.strip(base, row(y, 1.65, n), row(y, -0.5, n));
      grid.strip(rim, row(y, -0.5, n), row(y + 0.69, -0.84, n));
      grid.strip(base, row(y + 0.69, -0.84, n), row(y + 0.69, 1.64, n));
      for (let i = 0; i <= n; i++) {
        const fin = (t: number): [P3, P3, P3, P3] => [arc(t, y, 1.65), arc(t, y, 0.11), arc(t, h, 0.1), arc(t, h, 1.65)];
        grid.strip(base, fin((i - 0.1) / n), fin((i + 0.1) / n));
        grid.face(0x928a7f, ...fin((i - 0.1) / n));
        grid.face(0x928a7f, ...fin((i + 0.1) / n));
      }
      for (const s of [-1, 1]) {
        const edge = (u: number) => [cross(s * 7.4, u, -0.16), cross(s * 6.46, u, 0), cross(s * 6.46, u, 4.25), cross(s * 7.4, u, 4.25)];
        grid.strip(rim, edge(y), edge(h), true);
      }
      // Dark leadwork surrounds a chain of coloured medallions.
      if (j === 6 || j === 15 || j === 24) {
        const at = (r: number, angle: number) => cross(r * Math.sin(angle), y + 0.5 + r * Math.cos(angle), 3.55);
        for (let l = 0; l < 24; l++) {
          const u = l * tau / 24, v = (l + 1) * tau / 24;
          glass.face(0x3b4143, at(4.43, u), at(4.43, v), at(4.76, v), at(4.76, u));
          glass.face(colours[k][l % 3], at(1.5, u), at(1.5, v), at(4.43, v), at(4.43, u));
          glass.face(l % 2 ? 0xc69549 : 0xae7242, at(0, u), at(1.5, v), at(1.5, u));
        }
      }
      for (let l = 0; l < 10; l++) {
        const x = (l - 5) * 1.3, tone = colours[k];
        const p = cross(x, y, 3.8), q = cross(x + 1.3, y, 3.8), r = cross(x + 1.3, h, 3.8), t = cross(x, h, 3.8);
        glass.face(tone[Math.floor(hash(j, l) * 3)], p, q, r);
        glass.face(tone[Math.floor(hash(l, j) * 3)], p, r, t);
        grid.face(iron, cross(x, y, 3.72), cross(x + 0.105, y, 3.72), cross(x + 0.105, h, 3.72), cross(x, h, 3.72));
      }
      grid.face(iron, cross(-6.5, y, 3.7), cross(6.5, y, 3.7), cross(6.5, y + 0.15, 3.7), cross(-6.5, y + 0.15, 3.7));
    }
    // A darker horizontal course and slit windows below the first brise-soleil.
    grid.strip(base, row(-2, 0, 28), row(3.64, 0, 28));
    grid.strip(0x635e55, row(3.64, 0, 28), row(4.52, 0, 28));
    grid.strip(base, row(4.52, 0, 28), row(5, 0, 28));
    for (let i = 0; i < 28; i++) {
      const t = i / 28;
      grid.face(base, arc(t, 3.6, -0.045), arc(t + 0.008, 3.6, -0.045), arc(t + 0.008, 4.54, -0.045), arc(t, 4.54, -0.045));
    }
    grid.strip(0x998d7e, row(-2, -0.23, 28), row(0.63, -0.23, 28));
    grid.strip(base, row(0.63, -0.23, 28), row(0.71, 0, 28));
    grid.strip(base, row(72.5, 0, 18), row(75, 0, 18));
    const door = (w: number, h: number, d: number, x: number, y: number, r: number, c: number) => block(w, h, d, x, y, -r, c).rotateY(-a);
    stone.push(door(17, 0.66, 10, 0, 5.04, 50, rim), door(15, 2.55, 8, 0, -0.78, 50, base));
    bronze.push(door(14.8, 5.2, 0.4, 0, 2.25, 47.4, 0x332a22));
    for (let i = -4; i <= 4; i++) for (let j = 0; j < 3; j++) {
      bronze.push(door(1.48, 1.23, 0.17, i * 1.6, 1.23 + 1.31 * j, 47.65, 0x775138),
        door(1.32, 1.09, 0.14, i * 1.6, 1.23 + 1.31 * j, 47.78, 0x543826));
    }
    for (let j = 0; j < 4; j++) stone.push(door(14.8, 0.16, 0.52, 0, 0.43 - 0.14 * j, 54.25 + j * 0.49, rim));
    for (let j = -3; j <= 3; j++) {
      bronze.push(door(0.055, 3.63, 0.1, j * 1.6, 2.47, 47.92, 0xa57846), door(0.07, 0.84, 0.18, j * 1.6 + 0.5, 1.67, 47.98, 0xb58b5e));
    }
    for (const s of [-1, 1]) stone.push(door(1.28, 7, 8, s * 7.38, 1.48, 50.03, rim));
  }
  stone.push(dye(rod(17.7, 16.4, 2.6, 0, 72.4, 0, 80), base), lathe([[16.6, 74.2], [16.6, 75.2], [15.9, 75.2], [15.9, 74.9]], rim, 80));
  for (let i = 0; i < 2; i++) {
    const a = i * tau / 4;
    bronze.push(block(32, 0.55, 6.5, 0, 75.16 + i * 0.025, 0, 0x5e736f).rotateY(a));
    for (let j = -7; j <= 7; j++) bronze.push(block(0.14, 0.13, 6.5, j * 2, 75.49, 0, 0x91958e).rotateY(a));
  }
  return group(made([...stone, grid.geometry()], 'concrete'), made(bronze, 'copper'), made([glass.geometry()], 'paint'));
}

function bondinho() {
  const yellow = 0xfabc24, trim = 0xeeeeea, p: Parts = [], glass: Parts = [];
  const pane = oval(2.12, 3.4, 16);
  p.push(prism(oval(1.82, 3.12, 16), -6.5, -6.29, iron, pane), prism(pane, -6.29, -5.65, yellow),
    prism(pane, -5.65, -5.55, iron), prism(pane, -3.64, -3.47, iron), prism(oval(2.18, 3.51, 16), -3.47, -3.2, trim, oval(1.84, 3.12, 16)),
    block(2.12, 0.33, 3.45, 0, -3.11, 0, ivory), block(0.72, 0.46, 4.47, 0, -0.1, 0, iron));
  glass.push(prism(pane, -5.55, -3.64, 0x476a73));
  for (const [x, z] of pane) p.push(block(0.115, 2.13, 0.11, x, -4.56, z, iron));
  for (const s of [-1, 1]) {
    p.push(beam([0, -3.12, s * 1.25], [0, -0.24, s * 0.33], 0.18, trim), beam([s * 0.76, -3.12, 0], [0, -0.29, 0], 0.14, trim));
    for (let j = -2; j <= 2; j++) p.push(beam([0, 0.19, j * 0.9], [s * 0.36, 0.19, j * 0.9], 0.23));
  }
  return group(made(p, 'paint'), made(glass, 'glass'));
}

const stops = [
  ['Praia Vermelha', -22.955827, -43.167011, 203.7466, 28, 32, 15],
  ['Morro da Urca II', -22.951756, -43.165066, 203.7466, 21.8, 19.7, 17],
  ['Morro da Urca III', -22.951082, -43.163490, 256.2086, 20.5, 22.7, 12],
  ['Pão de Açúcar', -22.949514, -43.156553, 256.2086, 16.4, 19, 9],
] as const;

function station(i: number) {
  const [name, , , , w, d] = stops[i], lower = i % 2 === 0, p: Parts = [], frame: Parts = [], lamps: Parts = [], walls = new Facade();
  const deck = 6, edge = w / 2 - 0.64, sea = 0x306878, grey = 0xb7b7ad;
  p.push(block(w - 1, 11, d - 1, 0, -2.5, 0, grey), block(w, 0.58, d, 0, deck - 0.29, 0), block(w + 1.5, 0.58, d + 2, 0, 15.77, 0, white));
  walls.ring(rect(w - 0.8, d - 0.8), 2.98, 5.44, { style: 'glass', colour: sea, bay: 2.4, floor: 2.5, above: true });
  for (const s of [-1, 1]) {
    const z = s * (d / 2 + 0.23);
    p.push(block(w + 1.4, 0.96, 0.84, 0, 15.76, z, white));
    frame.push(block(w + 1.65, 0.23, 0.96, 0, 16.28, z, sea));
    for (const r of [-1, 1]) p.push(beam([s * edge, deck, r * (d / 2 - 2)], [s * edge, 15.7, r * (d / 2 - 0.5)], 0.45, ivory, 0.62));
    for (let j = -2; j <= 2; j++) {
      const u = j * d / 5;
      frame.push(block(0.33, 9.9, 0.33, s * edge, 10.78, u, sea), block(0.11, 1.4, 0.11, s * (edge - 0.6), 6.6, u, iron));
      lamps.push(block(0.42, 0.13, 2.7, s * (edge - 1.82), 15.45, u, white));
    }
    for (const y of [6.47, 7.24]) frame.push(block(0.11, 0.085, d - 0.4, s * (edge - 0.6), y, 0, iron));
    for (const y of [12.53, 14.88]) frame.push(block(0.62, 0.45, d + 0.45, s * 3.8, y, 0, iron));
    p.push(block(2.28, 1.87, d - 0.3, s * edge, 14.76, 0));
    frame.push(block(0.28, 2.37, d / 2 - 0.84, s * 3.8, 13.91, lower ? -d / 4 : d / 4, sea));
  }
  const back = (lower ? -1 : 1) * (d / 2 - 2);
  frame.push(dye(rod(3.79, 3.79, 0.58, 0, 12.25, back * 0.48, 32), 0xe7aa35), block(w - 0.7, 0.69, 1.3, 0, 11.92, back, iron));
  p.push(block(w - 1.5, 8.7, 1, 0, 10.23, back, 0xd9d5ca), block(2.6, 0.28, d, 0, 6.12, 0));
  // Ticket windows, stair and head machinery. The open end always faces the span.
  const front = i === 2 ? -1 : 1;
  for (const s of [-1, 1]) {
    const x = 3.8 * s;
    frame.push(beam([x, 12.65, back * 0.48], [x, 12.65, (lower ? 1 : -1) * d / 2], 0.095, iron),
      block(0.5, 0.71, d * 0.8, x, 14.34, 0, sea));
    for (let j = 0; j <= 6; j++) {
      const z = (j / 6 - 0.5) * d * 0.8;
      frame.push(beam([x - 0.43, 13.1, z], [x + 0.43, 13.1, z], 0.34, iron),
        beam([x, 13.1, z], [x, 14.32, z], 0.12, grey));
    }
    for (let j = 0; j <= 12; j++) frame.push(block(0.065, 1.23, 0.065, s * (edge - 0.6), 6.62, d * (j / 12 - 0.5), iron));
    frame.push(block(0.18, 1.6, d + 0.5, s * (edge + 0.26), 14.55, 0, sea),
      block(0.2, 0.25, d + 0.53, s * (edge + 0.3), 13.86, 0, 0xe6ad32));
    for (const k of [-1, 1]) {
      const z = k * d * 0.36;
      p.push(beam([s * edge, 6, z], [s * edge, 14.2, z - k * 4.2], 0.28, white, 0.41));
    }
  }
  for (let j = -3; j <= 3; j++) {
    const x = j * 1.78;
    frame.push(block(1.6, 3.52, 0.24, x, 1.48, front * (d / 2 - 0.47), 0x29444d), block(1.6, 0.18, 0.32, x, 1.18, front * (d / 2 - 0.4), grey));
  }
  frame.push(block(w + 0.8, 0.76, 1.2, 0, 4.46, front * d / 2, sea), block(w + 0.84, 0.17, 1.27, 0, 4.05, front * d / 2, 0xf3ae2a));
  for (let j = 0; j < 8; j++) p.push(block(w * 0.62, 0.2, 0.42, 0, 0.13 - j * 0.18, front * (d / 2 - 0.34 + j * 0.41), grey));
  // The roof turns blue at the summit. At Praia Vermelha the street entrance is under the cables.
  const roof = i % 2 ? 0x1f5192 : i === 0 ? 0xd0d5d3 : 0x88a6ad;
  p.push(prism(rect(w + 1.44, d + 1.96), 16.06, 16.93, roof, rect(w * 0.72, d * 0.81)));
  for (let j = -5; j <= 5; j++) frame.push(block(0.09, 0.12, d * 0.81, j * w * 0.07, 16.96, 0, roof));
  for (const s of [-1, 1]) {
    p.push(block(0.65, 10.9, 0.79, s * (w / 2 - 0.64), 0.31, front * (d / 2 - 0.38), white));
    for (let j = 0; j < 5; j++) {
      const y = j * 0.54 + 7.17;
      frame.push(block(0.2, 0.28, d * 0.89, s * (edge + 0.1), y, 0, sea));
    }
    if (i === 0) {
      p.push(block(0.48, 12.63, 0.49, s * 8.31, -2.3, 17.38, white));
      frame.push(beam([s * 8.31, 3.93, 17.38], [s * 8.31, 3.93, 13.2], 0.14, white));
    }
  }
  if (i === 0) p.push(block(18.9, 0.44, 4.71, 0, 4.05, 15.97, white), block(17.1, 0.43, 1.73, 0, 3.61, 17.12, sea));
  if (i === 1) {
    // Praça do Bondinho displays an earlier cabin on a low plinth beside the platform.
    p.push(block(10.6, 7.8, 13.9, 13.3, -4, 7.5, grey), block(10.76, 0.45, 14.2, 13.3, 0.04, 7.5, white),
      block(4.72, 0.52, 7.6, 14.56, 0.5, 6.9, grey));
    frame.push(prism(oval(2, 3.24, 16), 0.76, 1.73, 0xf0b529).translate(14.56, 0, 6.9),
      prism(oval(2, 3.24, 16), 1.73, 3.61, 0x384c55).translate(14.56, 0, 6.9),
      prism(oval(2.14, 3.43, 16), 3.61, 3.96, white, oval(1.64, 2.85, 16)).translate(14.56, 0, 6.9));
    for (const [x, z] of oval(2, 3.24, 16)) frame.push(block(0.1, 1.94, 0.09, 14.56 + x, 2.67, 6.9 + z, ivory));
    p.push(block(5.7, 9.6, 7.85, -15.26, -1.56, -0.52, ivory), block(6.4, 0.37, 8.4, -15.26, 3.28, -0.52, sea));
    for (const s of [-1, 1]) frame.push(block(4.6, 1.74, 0.1, -15.26, 1.8, s * 3.92 - 0.52, 0x46565c));
  }
  // The return sheave hangs on a central shaft between two roof girders.
  frame.push(dye(rod(0.43, 0.43, 3.31, 0, 12.21, back * 0.48, 12), iron));
  for (const s of [-1, 1]) {
    frame.push(block(w - 0.9, 0.48, 0.53, 0, 15.18, back * 0.48 + s * 1.36, sea));
    for (let j = -3; j <= 3; j++) {
      const x = j * (w - 1.4) / 7;
      p.push(block(0.34, 9.28, 0.39, x, -1.43, s * (d / 2 - 0.49), grey));
    }
    lamps.push(block(1.24, 0.19, 0.21, s * 3.8, 14.95, (lower ? 1 : -1) * (d / 2 + 0.25), 0xffd07c));
  }
  const o = group(made([...p, ...frame], 'concrete'), walls.mesh(), lights(lamps, 0xffe0ae));
  o.name = name;
  if (lower) {
    const wire: Parts = [], length = (i ? 732.35 : 495.12) - (d + stops[i + 1][5]) / 2;
    for (const s of [-1, 1]) for (let k = 0; k < 48; k++) {
      const point = (t: number): P3 => [s * 3.8, 12.65 - 4 * (i ? 16 : 10) * t * (1 - t), length * t];
      wire.push(beam(point(k / 48), point((k + 1) / 48), 0.092, 0x2e3535));
    }
    const line = made(wire, 'paint');
    line.matrixAutoUpdate = false;
    o.add(line, bondinho(), bondinho());
    rideCable(o, i, 0);
  }
  return o;
}

// Shear the catenary to meet the other platform once its tile supplies the actual ground height.
function rideCable(o: THREE.Object3D, i: number, time: number) {
  const top = o.parent?.children.find(m => m.name === stops[i + 1][0] && m.visible);
  const length = i ? 732.35 : 495.12, rise = top ? top.position.y - o.position.y : (i ? 78 : 152);
  const span = top ? Math.hypot(top.position.x - o.position.x, top.position.z - o.position.z) : length;
  const start = stops[i][5] / 2, ends = start + stops[i + 1][5] / 2, wire = length - ends;
  const cable = o.children[3];
  cable.matrix.set(1, 0, 0, 0, 0, 1, rise / wire, 0, 0, 0, (span - ends) / wire, start, 0, 0, 0, 1);
  cable.matrixWorldNeedsUpdate = true;
  const travel = Math.max(-1, Math.min(1, 1.04 * Math.sin(time * (i ? 0.021 : 0.027) + i + 0.52)));
  for (let k = 0; k < 2; k++) {
    const z = span / 2 + (k ? 1 : -1) * travel * (span / 2 - 3.6);
    const t = Math.max(0, Math.min(1, (z - start) / (span - ends)));
    o.children[4 + k].position.set(k ? 3.8 : -3.8, 12.65 + rise * t - 4 * (i ? 16 : 10) * t * (1 - t), z);
  }
}

export const RIO: Landmark[] = [
  { name: 'Arcos da Lapa', lat: -22.913027, lon: -43.179952, look: 105.1, clear: 12, body: feet, build: lapa,
    move(o, t, night) { o.children[2].position.x = 148 * Math.sin(t * 0.04); flood(o, night, 0xffedce, 0.62); shine(o, night); } },
  { name: 'Escadaria Selarón', lat: -22.915491, lon: -43.179539, look: 62.25, body: [rect(6.1, 115)], build: selaron,
    move(o, _, night) { flood(o, night, 0xffe4bc, 0.21); } },
  { name: 'Museum of Tomorrow', lat: -22.894032, lon: -43.179411, look: 200, clear: 166, body: [museumPlan],
    build: tomorrow, move(o, _, night) { closeLeaves(o, night); flood(o, night, 0xbfe7ff, 0.52); shine(o, night); } },
  { name: 'Maracanã', lat: -22.912157, lon: -43.230187, look: 300, clear: 116, body: [stadium], build: maracana,
    move(o, _, night) { flood(o, night, 0xc6eaff, 0.65, 85); shine(o, night); } },
  { name: 'Copacabana Palace', lat: -22.96724, lon: -43.179027, look: 150.3, clear: 36.5,
    body: [rect(75.6, 31.8, hotelX, hotelZ - 0.4), rect(30, 45, hotelX + 53.3, hotelZ - 8)],
    build: palace, move(o, _, night) { flood(o, night, 0xffdfaa, 0.66, 37); shine(o, night); } },
  { name: 'Metropolitan Cathedral', lat: -22.910799, lon: -43.180692, look: 71.6, clear: 63, body: [ngon(54, 56)],
    build: cathedral, move(o, _, night) { flood(o, night, 0xffddb6, 0.52, 65); } },
  ...stops.map(([name, lat, lon, look, w, d, clear], i): Landmark => ({
    name: 'Sugarloaf · ' + name, lat, lon, look, clear, body: i === 1 ? [rect(w - 1, d - 1), rect(4.72, 7.6, 14.56, 6.9), rect(5.7, 7.85, -15.26, -0.52)] : [rect(w - 1, d - 1)], build: () => station(i),
    move(o, t, night) { if (i % 2 === 0) rideCable(o, i, t); flood(o, night, 0xffe7c4, 0.31); shine(o, night); },
  })),
];
