import * as THREE from 'three';
import { bar, box, dye, group, join, lights, made, prism, rect, rod, shine, type P2, type P3, type Parts } from '../kit';
import { HOUSES, type Builder } from '.';
import { weld } from './weld';

const pi = Math.PI, teal = 0x3f7470, oak = 0x9a6230, bronze = 0x584434, iron = 0x394245, silver = 0xaab4b8, milk = 0xffefcc;
const stone = 0x8a8471, trim = 0xa19a83, brick = 0x8e3a30, rust = 0x95503f;
let cube: THREE.BufferGeometry;
function block(p: Parts, c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  cube ??= box(1, 1, 1).toNonIndexed();
  const g = new THREE.BufferGeometry(), a = cube.attributes.position.array.slice();
  for (let i = 0; i < a.length; i += 3) { a[i] = x + a[i] * w; a[i + 1] = y + a[i + 1] * h; a[i + 2] = z + a[i + 2] * d; }
  g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('normal', cube.attributes.normal);
  p.push(dye(g, c));
}
const pipe = (p: Parts, c: number, a: P3, b: P3, r: number, end = r) => p.push(dye(bar(a, b, r, end, 8), c));

// A whole building, or one face of it looking out towards +z.
class Pieces {
  wall: Parts = []; frame: Parts = []; glass: Parts = []; fine: Parts = []; lamp: Parts = []; tile: Parts = [];
  put(part: Pieces, x: number, y: number, z: number, angle = 0) {
    for (const k of ['wall', 'frame', 'glass', 'fine', 'lamp', 'tile'] as const) {
      const p = part[k];
      if (!p.length) continue;
      const g = join(p);
      if (angle) g.rotateY(angle);
      if (x || y || z) g.translate(x, y, z);
      this[k].push(g);
    }
  }
}

// Flat metal strips across a pane.
function grille(p: Parts, c: number, z: number, draw: (line: (x: number, y: number, u: number, v: number, w: number) => void) => void) {
  const a: number[] = [];
  draw((x, y, u, v, w) => {
    const k = w / (2 * Math.hypot(u - x, v - y)), dx = (y - v) * k, dy = (u - x) * k;
    a.push(x - dx, y - dy, z, u - dx, v - dy, z, u + dx, v + dy, z, x - dx, y - dy, z, u + dx, v + dy, z, x + dx, y + dy, z);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.computeVertexNormals(); p.push(dye(g, c));
}
function lattice(b: Pieces, x: number, y: number, z: number, w: number, h: number, nx: number, ny: number, c = teal, thick = 0.022) {
  grille(b.fine, c, z, (line) => {
    const dx = w / nx, dy = h / ny;
    for (let i = 0; i <= nx; i++) line(x + i * dx, y, x + i * dx, y + h, thick);
    for (let j = 0; j <= ny; j++) line(x, y + dy * j, x + w, y + dy * j, thick);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const a = x + i * dx, d = y + dy * j;
      line(a, d, a + dx, d + dy, thick); line(a, d + dy, a + dx, d, thick);
    }
  });
}
function pane(b: Pieces, x: number, y: number, w: number, h: number, c: number, tint = 0x253b40) {
  block(b.glass, tint, x, y, 0.022, w, h, 0.052);
  for (const s of [-1, 1]) {
    block(b.frame, c, x + s * (w / 2 + 0.025), y, 0.04, 0.06, h + 0.12, 0.107);
    block(b.frame, c, x, y + s * (h / 2 + 0.03), 0.045, w + 0.005, 0.06, 0.111);
  }
}
function door(b: Pieces, x: number, c: number, glazed = true) {
  block(b.wall, 0x948e7e, x, -0.14, 0.14, 1.46, 0.52, 0.46);
  block(b.frame, bronze, x, 1.29, 0.024, 1.22, 2.34, 0.078);
  block(b.frame, c, x, 1.26, 0.067, 1.09, 2.26, 0.045);
  if (glazed) {
    block(b.glass, 0x202d2d, x, 1.49, 0.095, 0.46, 1.49, 0.02);
    lattice(b, x - 0.23, 0.75, 0.11, 0.46, 1.48, 2, 6);
  } else {
    block(b.frame, bronze, x, 1.76, 0.099, 0.32, 0.7, 0.031);
    block(b.glass, 0x1c2f30, x, 1.76, 0.119, 0.24, 0.62, 0.019);
    block(b.fine, silver, x, 1.398, 0.142, 0.34, 0.024, 0.104);
  }
  block(b.fine, 0xb1894c, x - 0.42, 1.08, 0.14, 0.049, 0.26, 0.11);
  block(b.frame, iron, x, 2.49, 0.31, 1.49, 0.12, 0.67);
  block(b.lamp, milk, x, 2.416, 0.31, 0.48, 0.04, 0.14);
  for (const s of [-1, 1]) pipe(b.fine, silver, [x + s * 0.69, 2.95, 0], [x + s * 0.69, 2.54, 0.56], 0.018);
}
function horn(b: Pieces, x: number, y: number, z: number, s: number) {
  pipe(b.frame, iron, [x, y - 0.33, z], [x, y, z], 0.04);
  pipe(b.frame, silver, [x, y, z], [x, y - 0.08, z + s * 0.34], 0.065, 0.18);
  pipe(b.frame, 0x292a28, [x, y - 0.08, z + s * 0.34], [x, y - 0.084, z + s * 0.357], 0.154);
}

function* tower(b: Pieces, w: number, d: number) {
  block(b.wall, 0xa59f8c, 0, 1.52, 0, w, 3.04, d);
  yield;
  const foot = new Pieces();
  door(foot, -2.35, 0xbe9a78, false);
  yield;
  block(foot.frame, 0xb64032, -0.95, 0.92, 0.18, 1.36, 1.35, 0.38);
  for (const s of [-1, 1]) {
    block(foot.frame, iron, -0.95 + s * 0.49, 0.13, 0.22, 0.08, 0.26, 0.08);
    for (let i = 0; i < 6; i++) block(foot.fine, 0x792f24, -0.95 + s * 0.32, 1.3 + i * 0.04, 0.375, 0.42, 0.016, 0.02);
    yield;
    pipe(foot.frame, 0x827f73, [2 + s * 0.22, 0.04, 0.08], [2 + s * 0.22, 3, 0.08], 0.055);
  }
  block(foot.frame, 0xbab5a6, 2, 1.35, 0.12, 0.71, 0.89, 0.26);
  pipe(foot.frame, 0x55544c, [-1.95, 0.14, 0.19], [3.58, 0.14, 0.19], 0.09);
  b.put(foot, 0, 0, d / 2);
  yield;
  const west = new Pieces(); door(west, 0.82, 0xb99b7b, false);
  for (const x of [-1.86, -1.61, -0.25]) {
    pipe(west.frame, 0x777873, [x, 0, 0.069], [x, 3, 0.069], 0.034);
    for (const y of [0.5, 2.26]) block(west.fine, iron, x, y, 0.062, 0.148, 0.053, 0.122);
  }
  block(west.frame, 0xa9a48f, -1.73, 1.43, 0.095, 0.6, 0.57, 0.227);
  block(west.frame, 0x4f5453, -1.73, 1.48, 0.214, 0.39, 0.2, 0.017);
  b.put(west, -w / 2, 0, 0, -pi / 2);
  yield;

  // The observation room widens by half a metre from the sill to the eaves.
  const reach = (h: number) => 0.46 + (h - 3) * 0.127, ring = (h: number, lip = 0) => rect(w + 2 * (reach(h) + lip), d + 2 * (reach(h) + lip));
  const rows = [3.08, 4.45, 6.12, 7.19];
  for (let j = 0; j < 3; j++) {
    const a = rows[j], t = rows[j + 1];
    b.glass.push(prism(ring(a), a, t, [0x19282e, 0x526361, 0x1d292d][j], ring(t)));
  }
  yield;
  for (const h of rows) b.frame.push(prism(ring(h, 0.093), h - 0.05, h + 0.05, rust));
  block(b.frame, 0x4e4039, 0, 3.025, 0, w + 1.11, 0.08, d + 1.11);
  block(b.frame, rust, 0, 7.36, 0, w + 2.4, 0.38, d + 2.4);
  block(b.frame, 0xc1bcb0, 0, 7.58, 0, w + 2.37, 0.065, d + 2.37);
  yield;
  for (let i = 0; i < 4; i++) {
    const face = new Pieces(), width = i % 2 ? d : w, depth = i % 2 ? w : d, n = i % 2 ? 5 : 6;
    for (let j = 0; j < n; j++) {
      const post = (y: number) => rect(0.123, 0.133, (width / 2 + reach(y)) * (1 - 2 * j / n), reach(y) + 0.018);
      face.frame.push(prism(post(3.07), 3.07, 7.2, 0x995440, post(7.2)));
    }
    // The roller blinds sit just outside the middle row of panes.
    for (let j = 0; j < n; j++) {
      const l = (width + 2 * reach(6)) / n, x = (j + 0.5 - n / 2) * l;
      const h = 0.23 + 0.12 * ((j + i) % 3);
      face.frame.push(dye(box(l - 0.104, h, 0.023).rotateX(0.126).translate(x, 6.097 - h / 2, reach(6.097 - h / 2) + 0.019), 0x707266));
    }
    for (const s of [-1, 1]) {
      block(face.frame, iron, s * 1.9, 2.87, 0.22, 0.38, 0.22, 0.27);
      block(face.lamp, milk, s * 1.9, 2.84, 0.36, 0.32, 0.13, 0.03);
    }
    const a = i * pi / 2; b.put(face, Math.sin(a) * depth / 2, 0, Math.cos(a) * depth / 2, a);
    yield;
  }
  horn(b, -1.5, 7.85, 1.9, 1);
  horn(b, -w / 2 - 0.77, 4.62, 1.02, 1);
  block(b.frame, iron, -w / 2 - 0.66, 4.45, 1.02, 0.34, 0.12, 0.15);
  for (const s of [-1, 1]) {
    block(b.frame, 0x77746b, s * 2.48, 7.78, -1.53, 1.07, 0.41, 0.76);
    for (let j = 0; j < 4; j++) block(b.fine, iron, s * 2.48, 7.68 + j * 0.067, -1.145, 0.92, 0.034, 0.038);
  }
  yield;
  for (const x of [-1, 0.8]) {
    block(b.frame, 0x99968b, x, 7.74, 0, 0.68, 0.27, 0.68);
    pipe(b.frame, silver, [x, 7.8, 0], [x, 9.65 + x * 0.36, 0], 0.043, 0.015);
    for (const s of [-1, 1]) pipe(b.fine, iron, [x, 8.97, 0], [x, 7.6, s * 0.64], 0.015);
  }
}

// Rounded corners continue through the sill, glass, cornice and the bell of the roof.
function* operating(b: Pieces, w: number, d: number) {
  function ring(extra: number, r = 0.31): P2[] {
    const points: P2[] = [];
    for (const [x, z, start] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 4; i++) {
      const a = (start + i / 4) * pi / 2;
      points.push([x * (w / 2 + extra - r) + r * Math.cos(a), z * (d / 2 + extra - r) + r * Math.sin(a)]);
    }
    return points;
  }
  b.wall.push(prism(ring(0), -0.14, 0.77, 0x7d7970), prism(ring(0.055), 0.7, 0.82, 0x908d82));
  yield;
  b.glass.push(prism(ring(0), 0.8, 2.95, 0x203336));
  b.frame.push(prism(ring(0.04), 2.5, 2.56, bronze), prism(ring(0.045), 2.89, 2.96, bronze));
  b.wall.push(prism(ring(0), 2.95, 3.18, 0x7d7970), prism(ring(0.145, 0.4), 3.15, 3.32, 0x534f47), prism(ring(0.21, 0.45), 3.31, 3.4, 0x77736a));
  yield;
  const curve = [[3.39, 0.16, 0.44], [3.54, 0.055, 0.44], [3.88, -0.09, 0.57], [4.12, -0.29, 0.69], [4.31, -0.6, 0.78], [4.43, -1, 0.68], [4.48, -1.46, 0.47]];
  for (let i = 1; i < curve.length; i++) {
    const [a, x, r] = curve[i - 1], [t, u, s] = curve[i];
    b.wall.push(prism(ring(x, r), a, t, i < 3 ? 0x625f58 : 0x6a675f, ring(u, s)));
    for (const sign of [-1, 1]) pipe(b.fine, 0x55524b, [sign * 1.5, a, d / 2 + x], [sign * 1.5, t, d / 2 + u], 0.017);
  }
  yield;
  for (let i = 0; i < 14; i++) {
    const x = 1.35 * Math.sin(i * 4.5), z = 0.46 * Math.cos(i * 1.5);
    b.fine.push(dye(rod(0.14, 0.12, 0.025, x, 4.462 + i * 0.0006, z, 6), i % 3 ? 0x828065 : 0x77765b));
  }
  for (const s of [-1, 1]) {
    horn(b, s * 2.53, 4.34, 1.7, 1);
    block(b.frame, iron, s * 2.53, 4.015, 1.69, 0.2, 0.14, 0.33);
  }
  pipe(b.frame, iron, [0.72, 3.8, 1.89], [0.72, 3.8, 2.12], 0.129);
  pipe(b.lamp, milk, [0.72, 3.8, 2.11], [0.72, 3.8, 2.139], 0.076);
  yield;
  for (let i = 0; i < 4; i++) {
    const face = new Pieces(), side = i % 2, span = (side ? d : w) - 0.62, depth = side ? w : d, a = i * pi / 2;
    const center = side ? 0.36 : 2.55;
    block(face.wall, 0x7d7970, 0, 1.55, -0.037, center, 3.04, 0.15);
    for (const s of [-1, 1]) {
      const x = s * (span + center) / 4, l = (span - center) / 2;
      for (const edge of [span, center]) block(face.frame, bronze, s * edge / 2, 1.86, 0.025, 0.056, 2.08, 0.055);
      lattice(face, x - l / 2, 2.57, 0.034, l, 0.31, 6, 1, teal, 0.027);
      const drop = i === 0 ? 0.63 : 0.81 + s * 0.26;
      block(face.frame, 0x949d98, x, 2.51 - drop / 2, 0.013, l - 0.05, drop, 0.02);
      grille(face.fine, 0x697577, 0.028, (line) => {
        for (let j = 0; j < drop; j += 0.048) line(x - l / 2 + 0.023, 2.5 - j, x + l / 2 - 0.023, 2.5 - j, 0.008);
      });
    }
    if (!side) {
      block(face.glass, 0x1c3030, 0, 2.72, 0.06, 1.16, 0.33, 0.032);
      lattice(face, -0.56, 2.57, 0.082, 1.12, 0.3, 4, 1);
      if (!i) door(face, 0, oak);
      else pane(face, 0, 1.67, 1.05, 1.53, bronze);
    } else pipe(face.frame, 0x626662, [0, 0, 0.083], [0, 3.22, 0.083], 0.043);
    yield;
    b.put(face, Math.sin(a) * depth / 2, 0, Math.cos(a) * depth / 2, a);
    yield;
  }
}
function numberPlate(b: Pieces, n: number, z: number) {
  block(b.frame, 0x382e27, 0.93, 1.87, z + 0.07, 0.37, 0.193, 0.04);
  grille(b.fine, milk, z + 0.096, (line) => {
    line(0.8, 1.91, 0.93, 1.91, 0.016); line(0.8, 1.87, 0.92, 1.87, 0.009);
    const segments = [[0, 2, 1, 2], [1, 2, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1], [0, 1, 0, 2], [0, 1, 1, 1]];
    for (const j of ['12', '01643', '01623', '5612'][n - 1]) {
      const [x, y, u, v] = segments[+j];
      line(0.987 + x * 0.059, 1.81 + y * 0.059, 0.987 + u * 0.059, 1.81 + v * 0.059, 0.014);
    }
  });
}

// Semicircular fanlights and the deep entrance vault.
function arch(p: Parts, c: number, x: number, y: number, z: number, r: number, inner: number, depth: number) {
  const line: P2[] = [], n = r > 1 ? 28 : 14;
  for (let i = 0; i <= n; i++) line.push([r * Math.cos(pi * i / n), -r * Math.sin(pi * i / n)]);
  if (inner) for (let i = n; i >= 0; i--) line.push([inner * Math.cos(pi * i / n), -inner * Math.sin(pi * i / n)]);
  p.push(prism(line, 0, depth, c).rotateX(pi / 2).translate(x, y, z));
}
function officeBay(b: Pieces, x: number) {
  block(b.wall, 0x746f60, x, 0.96, 0.035, 1.14, 0.68, 0.09);
  block(b.wall, stone, x, 0.96, 0.084, 1.04, 0.58, 0.036);
  block(b.wall, trim, x, 1.31, 0.069, 1.49, 0.13, 0.24);
  pane(b, x, 2.39, 1.07, 1.94, brick);
  block(b.frame, brick, x, 2.39, 0.071, 0.06, 1.94, 0.067);
  grille(b.fine, 0xad6751, 0.082, (line) => {
    for (const s of [-1, 1]) line(x + s * 0.27, 1.42, x + s * 0.27, 3.36, 0.021);
    for (let j = 1; j <= 4; j++) line(x - 0.54, 1.42 + j * 0.388, x + 0.54, 1.42 + j * 0.388, 0.025);
  });
  arch(b.frame, 0xd5caa9, x, 3.42, 0.006, 0.55, 0, 0.046);
  arch(b.frame, brick, x, 3.42, 0.01, 0.6, 0.53, 0.1);
  arch(b.wall, trim, x, 3.42, 0.009, 0.698, 0.6, 0.114);
  arch(b.fine, bronze, x, 3.42, 0.054, 0.29, 0.265, 0.018);
  grille(b.fine, bronze, 0.071, (line) => {
    for (let i = 1; i <= 7; i++) {
      const a = pi * i / 8, u = Math.cos(a), v = Math.sin(a);
      line(x + u * 0.288, 3.42 + v * 0.288, x + u * 0.54, 3.42 + v * 0.54, 0.019);
    }
  });
}
function upper(b: Pieces, x: number) {
  block(b.wall, trim, x, 6.24, 0.006, 0.95, 1.16, 0.035);
  pane(b, x, 6.24, 0.66, 0.86, bronze);
  lattice(b, x - 0.33, 5.81, 0.068, 0.66, 0.86, 3, 4, 0xb4b4a1, 0.016);
  block(b.wall, trim, x, 5.75, 0.056, 0.86, 0.09, 0.18);
}
function* portico(b: Pieces) {
  const r = 1.78, spring = 4.2;
  // The front wall is set back inside the arch.
  block(b.frame, 0x30251c, 0, 2.29, 0.008, 3.59, 3.82, 0.036);
  arch(b.frame, 0x36241d, 0, spring, 0.005, r + 0.02, 0, 0.025);
  yield;
  const head: P2[] = [[-r, -6.9], [r, -6.9]];
  for (let j = 0; j <= 28; j++) head.push([r * Math.cos(j * pi / 28), -spring - r * Math.sin(j * pi / 28)]);
  b.wall.push(prism(head, 0, 0.84, stone).rotateX(pi / 2));
  arch(b.wall, trim, 0, spring, 0.83, 1.94, r, 0.096);
  block(b.wall, stone, 0, 7.28, 0.41, 6.05, 0.76, 0.86);
  block(b.wall, trim, 0, 6.85, 0.87, 4.03, 0.12, 0.2);
  block(b.wall, trim, 0, 6.04, 0.9, 0.32, 0.55, 0.19);
  yield;
  block(b.wall, 0x786f5e, 0, -0.16, 0.69, 4.56, 0.34, 1.39);
  for (let i = 0; i < 3; i++) block(b.wall, i === 1 ? 0x918b77 : trim, 0, 0.085 + i * 0.16, 0.67 - i * 0.16, 4.56, 0.18, 1.46 - i * 0.32);
  for (const s of [-1, 1]) {
    block(b.wall, stone, s * (r + 3.025) / 2, 3.4, 0.393, 3.025 - r, 7, 0.894);
    block(b.wall, trim, s * 1.86, 2.31, 0.862, 0.16, 3.79, 0.128);
    block(b.wall, 0xb4ab91, s * 1.88, spring, 0.874, 0.26, 0.1, 0.19);
    block(b.wall, 0x716c5c, s * 2.8, 0.32, 0.443, 0.57, 0.68, 0.986);
    block(b.frame, 0x804226, s * 1.2, 2.36, 0.062, 1.13, 3.79, 0.089);
    block(b.glass, 0x243435, s * 1.18, 2.01, 0.12, 0.76, 2.09, 0.06);
    lattice(b, s * 1.18 - 0.38, 0.965, 0.159, 0.76, 2.08, 3, 8, 0xadbaa6, 0.018);
    block(b.frame, 0x5e2e1a, s * 0.714, 2.05, 0.152, 0.13, 3.16, 0.2);
    b.frame.push(dye(box(0.96, 0.11, 0.24).rotateZ(-s * 0.37).translate(s * 0.422, 3.66, 0.237), 0x632f1e));
  }
  block(b.frame, 0x91502c, 0, 2.34, 0.089, 1.32, 3.72, 0.105);
  block(b.frame, 0x562b1a, 0, 1.99, 0.155, 0.69, 1.66, 0.06);
  block(b.glass, 0x233129, 0, 1.99, 0.187, 0.53, 1.43, 0.025);
  lattice(b, -0.265, 1.275, 0.205, 0.53, 1.43, 2, 5, 0xbabfa6, 0.02);
  block(b.frame, 0xb6944c, 0.49, 1.56, 0.184, 0.056, 0.38, 0.112);
  for (const x of [-1.21, 0, 1.21]) {
    const h = x ? 0.57 : 1.03;
    block(b.glass, 0x34231c, x, 4.22 + h / 2, 0.046, 0.87, h, 0.06);
    lattice(b, x - 0.435, 4.22, 0.083, 0.87, h, 3, x ? 2 : 3, 0xc18152, 0.021);
  }
  pipe(b.frame, iron, [0, 4.08, 0.51], [0, 6, 0.51], 0.022);
  b.lamp.push(dye(rod(0.065, 0.173, 0.36, 0, 3.84, 0.51), milk));
  yield;
  for (const s of [-1, 1]) {
    const x = s * 2.61, z = 1.23;
    b.wall.push(dye(rod(0.32, 0.26, 0.26, x, -0.03, z, 16), stone), dye(rod(0.221, 0.19, 0.68, x, 0.22, z, 16), trim), dye(rod(0.255, 0.24, 0.105, x, 0.89, z, 16), stone));
    for (let j = 0; j < 12; j++) {
      const a = j * pi / 6, u = Math.cos(a), v = Math.sin(a);
      pipe(b.fine, 0x7a745f, [x + u * 0.22, 0.22, z + v * 0.22], [x + u * 0.19, 0.89, z + v * 0.19], 0.017);
    }
    yield;
    b.lamp.push(dye(new THREE.SphereGeometry(0.242, 14, 10).translate(x, 1.205, z), milk));
    for (const a of [0, pi / 2]) b.fine.push(dye(new THREE.TorusGeometry(0.245, 0.011, 4, 16).rotateY(a).translate(x, 1.205, z), iron));
    b.fine.push(dye(new THREE.TorusGeometry(0.245, 0.013, 4, 16).rotateX(pi / 2).translate(x, 1.205, z), iron));
    yield;
  }
}

function* office(b: Pieces, w: number, d: number, bottom: number) {
  const back = d / 2 - 0.76;
  block(b.wall, stone, 0, (bottom + 7.66) / 2, -0.38, w, 7.66 - bottom, d - 0.76);
  for (const s of [-1, 1]) block(b.wall, stone, s * (w / 4 + 1.5), (bottom + 7.66) / 2, back + 0.375, w / 2 - 3, 7.66 - bottom, 0.77);
  for (const s of [-1, 1]) {
    block(b.wall, 0x786f5e, s * (w / 4 + 1.43), 0.26, 0, w / 2 - 2.72, 0.61, d + 0.14);
    block(b.wall, trim, s * (w / 4 + 1.43), 0.56, 0, w / 2 - 2.67, 0.11, d + 0.19);
  }
  yield;
  const front = new Pieces(); yield* portico(front); b.put(front, 0, 0, back);
  const bay = new Pieces(), small = new Pieces();
  officeBay(bay, 0); upper(small, 0);
  yield;
  for (let i = 0; i < 4; i++) {
    const face = new Pieces(), side = i % 2, width = side ? d : w, depth = side ? w : d, a = i * pi / 2;
    for (const s of [-1, 1]) {
      yield;
      const center = s * (side ? 4.17 : 6.2);
      for (const j of side ? [-0.5, 0.5] : [-1, 0, 1]) {
        face.put(bay, center + j * 1.51, 0, 0);
        face.put(small, center + j * 1.71, 0, 0);
      }
      block(face.wall, trim, center, 4.35, 0.039, side ? 3.06 : 4.57, 0.083, 0.102);
      block(face.wall, 0x756f5d, s * (width / 2 - 1), 3.87, 0.012, 0.05, 6.58, 0.068);
      block(face.wall, trim, s * (width / 4 + 1), 7.13, 0.031, width / 2 - 3.95, 0.078, 0.09);
      block(face.frame, 0x744b2b, s * (width / 2 - 0.47), 1.21, 0.023, 0.4, 0.33, 0.061);
      if (side) pipe(face.frame, 0x676756, [s * (width / 2 - 0.22), 0, 0.076], [s * (width / 2 - 0.22), 7.67, 0.076], 0.062);
    }
    if (i) {
      door(face, 0, 0x754123); face.put(small, 0, 0, 0);
      for (const s of [-1, 1]) {
        block(face.wall, trim, s * 0.82, 1.46, 0.092, 0.18, 2.95, 0.22);
        face.wall.push(dye(box(1.21, 0.16, 0.34).rotateZ(-s * 0.42).translate(s * 0.51, 3.14, 0.135), trim));
      }
    }
    yield;
    // Open slots under the coping stones.
    block(face.wall, stone, 0, 8.38, -0.148, width, 0.125, 0.27);
    for (const s of [-1, 1]) {
      for (const x of [width / 2 - 0.41, 2.65]) block(face.wall, stone, s * x, 8.24, -0.16, 0.74, 0.63, 0.31);
      const n = side ? 14 : 28;
      for (let k = 1; k < n; k++) block(face.wall, trim, s * (3 + k * (width / 2 - 3.76) / n), 8.17, -0.14, 0.112, 0.38, 0.23);
    }
    block(face.wall, stone, 0, 8.24, -0.14, 4.6, 0.665, 0.33);
    block(face.wall, trim, 0, 8.575, -0.141, 3.14, 0.154, 0.32);
    yield;
    b.put(face, Math.sin(a) * depth / 2, 0, Math.cos(a) * depth / 2, a);
    yield;
  }
  block(b.wall, 0x645e50, 0, 7.635, 0, w + 0.39, 0.132, d + 0.39);
  block(b.wall, trim, 0, 7.847, 0, w + 0.78, 0.3, d + 0.78);
  b.tile.push(prism(rect(w - 1.05, d - 1.03), 7.97, 9.95, 0xa8452f, rect(w - 10.1, d - 10.08)));
  for (const s of [-1, 1]) for (const t of [-1, 1]) pipe(b.tile, 0xbc573d, [s * (w / 2 - 0.53), 7.99, t * (d / 2 - 0.52)], [s * (w / 2 - 5.05), 9.95, t * (d / 2 - 5.04)], 0.083);
  block(b.wall, 0x716a5c, -4.1, 10.14, 0.73, 0.59, 0.61, 0.63);
  block(b.wall, trim, -4.1, 10.44, 0.73, 0.72, 0.124, 0.75);
  block(b.frame, 0x806e5a, 0, 10.08, 0, 1.6, 0.33, 1.31);
  b.glass.push(prism(rect(1.84, 1.53), 10.23, 10.64, 0xbfc8c2, rect(0.64, 0.25)));
}
function* utility(b: Pieces, w: number, d: number, rest: boolean) {
  block(b.wall, 0x888475, 0, 1.58, 0, w, 3.2, d);
  block(b.wall, 0x665f55, 0, 0.24, 0, w + 0.11, 0.59, d + 0.11);
  block(b.frame, 0x504e46, 0, 3.15, 0, w + 0.56, 0.17, d + 0.56);
  b.tile.push(prism(rect(w + 0.59, d + 0.59), 3.23, 4.26, 0x6e6153, rect(w - d + 0.58, 0.58)));
  for (let i = 0; i < 4; i++) {
    yield;
    const face = new Pieces(), a = i * pi / 2, depth = (i % 2 ? w : d) / 2;
    if (!(i % 2)) {
      for (const s of [-1, 1]) {
        pipe(face.frame, iron, [s * (w / 2 - 0.21), 0.05, 0.11], [s * (w / 2 - 0.21), 3.13, 0.11], 0.052);
        if (rest && !i) door(face, s * 6.1, 0x715036);
        for (let j = 0; j < (rest ? 3 : 1); j++) pane(face, s * (rest ? 0.9 + 1.65 * j : 1.8), rest ? 2.28 : 1.7, 1.23, rest ? 0.59 : 1.47, teal);
      }
      if (!rest) door(face, 0, oak);
    } else for (const s of [-1, 1]) pane(face, s * 0.8, 2.14, 1.19, 0.81, teal);
    b.put(face, Math.sin(a) * depth, 0, Math.cos(a) * depth, a);
  }
}

function* crane(b: Pieces, folded: boolean) {
  const white = 0xd5dad5, yellow = 0xedb223, drum = folded ? 1.73 : 3, pivot = drum + 1.49;
  b.wall.push(dye(rod(0.97, 0.97, 0.41, 0, -0.23, 0, 20), 0x948d80));
  b.frame.push(dye(rod(0.8, 0.8, drum, 0, 0, 0, 24), white));
  for (const y of [0.18, drum - 0.25, drum]) b.frame.push(dye(rod(0.87, 0.87, 0.115, 0, y, 0, 24), y === drum ? iron : silver));
  yield;
  const bolt = dye(rod(0.039, 0.039, 0.09, 0, drum + 0.11, 0, 6), silver);
  for (let j = 0; j < 16; j++) b.fine.push(bolt.clone().translate(0.824 * Math.cos(j * pi / 8), 0, 0.824 * Math.sin(j * pi / 8)));
  block(b.frame, silver, 0, drum + 0.78, 0, 0.8, 1.37, 0.94);
  block(b.frame, 0x676f71, -0.55, pivot, 0, 0.59, 0.71, 0.74);
  const beam = (x: number, y: number, u: number, v: number, h: number, d: number, c: number) =>
    b.frame.push(dye(box(Math.hypot(u - x, v - y), h, d).rotateZ(Math.atan2(v - y, u - x)).translate((u + x) / 2, (v + y) / 2, 0), c));
  const end = folded ? 3.1 : 6.85, high = pivot + (folded ? 3.1 : 2.68);
  beam(0, pivot, end, high, 0.72, 0.65, silver);
  const ram = (t: number): P3 => [0.19 + (end * 0.65 - 0.19) * t, drum + 0.51 + (0.98 + (high - pivot) * 0.65) * t, 0];
  pipe(b.frame, 0x667078, ram(0), ram(0.66), 0.164);
  pipe(b.frame, white, ram(0.64), ram(1), 0.09);
  for (const s of [-1, 1]) {
    pipe(b.fine, iron, [-0.58, pivot, 0.31 * s], [-0.67, drum + 0.38, 0.42 * s], 0.033);
    pipe(b.fine, iron, [-0.67, drum + 0.38, 0.42 * s], [-0.42, drum, 0.42 * s], 0.033);
  }
  yield;
  const x = folded ? -1.32 : end, y = folded ? pivot + 1.32 : high;
  if (folded) {
    beam(end, high + 0.54, x, y, 0.46, 0.51, 0xbac3c3);
    block(b.frame, iron, end, high + 0.28, 0, 0.38, 0.56, 0.43);
  }
  for (const [u, v] of [[0, pivot], [end, high], ...(folded ? [[x, y]] : [])]) {
    pipe(b.frame, 0x788289, [u, v, -0.43], [u, v, 0.43], 0.346);
    pipe(b.frame, 0x444a4c, [u, v, -0.45], [u, v, 0.45], 0.17);
  }
  yield;
  for (const s of [-1, 1]) pipe(b.frame, iron, [x + s * 0.102, y, 0], [x + s * 0.061, y - 1.31, 0], 0.022);
  block(b.frame, yellow, x, y - 1.49, 0, 0.34, 0.4, 0.26);
  b.frame.push(dye(new THREE.TorusGeometry(0.17, 0.057, 6, 12, pi * 1.55).rotateZ(pi / 2).translate(x, y - 1.83, 0), yellow));
  if (!folded) return;
  for (const s of [-1, 1]) {
    block(b.frame, white, 4.6, 0.22, 1.93 + 0.71 * s, 6.41, 0.29, 0.14);
    for (const t of [2, 4.6, 7.2]) block(b.frame, white, t, 0.88, 1.93 + 0.71 * s, 0.16, 1.76, 0.16);
  }
  for (let i = 0; i < 5; i++) block(b.frame, i % 2 ? 0x768183 : 0x626a6b, 4.6, 0.98, 1.43 + i * 0.25, 6.02, 1.32, 0.175);
}

export const houses: Builder = function* (place) {
  const all = new Pieces(), hut = new Pieces();
  for (const key of Object.keys(HOUSES) as (keyof typeof HOUSES)[]) {
    const outline = HOUSES[key], [[x, z], , [u, v]] = outline, w = u - x, d = v - z;
    const levels = outline.map(([a, b]) => place.ground(a, b)), y = (levels[2] + levels[3]) / 2, bottom = Math.min(...levels) - y - 1;
    const b = new Pieces();
    if (key === 'office') yield* office(b, w, d, bottom);
    else {
      block(b.wall, 0x645f55, 0, (bottom + 0.09) / 2, 0, w - 0.04, 0.09 - bottom, d - 0.04);
      if (key === 'tower') yield* tower(b, w, d);
      else if (key === 'hoist' || key === 'rest') yield* utility(b, w, d, key === 'rest');
      else {
        if (key === 'house1') yield* operating(hut, w, d);
        b.put(hut, 0, 0, 0); numberPlate(b, Number(key.slice(-1)), d / 2);
      }
    }
    yield;
    all.put(b, x + w / 2, y, z + d / 2);
    yield;
  }
  const cranes = [[214, -37.5, true], [49.8, 17, false]] as const;
  for (const [x, z, folded] of cranes) {
    const b = new Pieces(); yield* crane(b, folded); all.put(b, x, place.ground(x, z), z); yield;
  }
  const detail = weld(made(all.fine, 'paint'), 'fine'), glass = made(all.glass, 'glass'); glass.castShadow = false; yield;
  const object = group(detail, weld(made(all.wall, 'concrete'), 'concrete'), made(all.tile, 'tiles')); yield;
  object.add(weld(made(all.frame, 'paint'), 'steel'), glass, weld(lights(all.lamp, 0xffdb9a), 'lamps'));
  return { object, move(now) {
    detail.visible = now.away < 260; shine(object, now.night);
    if (now.away < 50) for (let i = 0; i < cranes.length; i++) place.solid(cranes[i][0], cranes[i][1], 0.85);
  } };
};
