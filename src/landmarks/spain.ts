import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, dye, Facade, flood, group, grown, join, lathe, lights, made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from './kit';

const pi = Math.PI, tau = pi * 2, pale = 0xd9cfbb, dark = 0x352f2a;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c = pale) => dye(box(w, h, d, x, y, z), c);
const shape = (p: P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const oval = (x: number, y: number, z: number, a: number, b: number, c: number, colour: number) =>
  dye(new THREE.SphereGeometry(1, 8, 5).scale(a, b, c).translate(x, y, z), colour);
const disk = (x: number, y: number, z: number, r: number, d: number, c: number, n = 16) =>
  dye(new THREE.CylinderGeometry(r, r, d, n).rotateX(pi / 2).translate(x, y, z), c);
const beam = (a: P3, b: P3, r: number, c: number, end = r) => dye(bar(a, b, r, end, 6), c);
const row = (n: number, pitch: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * pitch);

// Lay a band of masonry over an opening. The stones follow the curve on both edges.
function arch(x: number, y: number, z: number, r: number, t: number, d: number, c: number, rise = r, n = 18) {
  const edge = (b: number, i: number): P2 => [x + (r + b) * Math.cos(i * pi / n), y + (rise + b) * Math.sin(i * pi / n)];
  const p: P2[] = [];
  for (let i = 0; i <= n; i++) p.push(edge(t, i));
  for (let i = n; i >= 0; i--) p.push(edge(0, i));
  return plate(shape(p), d, z, c);
}

function figure(c: number, pose: number, arms = true) {
  const l = 0.048 * Math.sin(pose * 3);
  // Alternating folds taper toward the waist.
  const hem = ngon(0.2, 14).map(([x, z], i): P2 => i % 2 ? [x * 0.64, z * 0.64] : [x, z]);
  const p = [
    prism(hem, 0, 0.54, c, ngon(0.105, 14, 0.45, -l)),
    beam([-l, 0.48, 0], [l, 0.79, 0], 0.105, c, 0.15),
    oval(l + 0.02 * Math.sin(pose), 0.867, -0.029, 0.08, 0.116, 0.093, c),
  ];
  if (arms) for (const s of [-1, 1]) {
    const elbow: P3 = [s * 0.19, 0.66 + Math.sin(pose + s) * 0.14, -0.055];
    p.push(beam([l + s * 0.1, 0.76, 0], elbow, 0.059, c, 0.04),
      beam(elbow, [s * (0.15 + 0.16 * Math.cos(pose)), elbow[1] + 0.16 * Math.cos(pose + s), -0.16], 0.045, c, 0.032));
  }
  return join(p);
}

// The crossing is the origin. The apse is to the left in plan, the Nativity doors face Gaudí's park.
const temple: P2[] = [[-16, 22], [-28, 22],
  [-39, 16], [-45, 6], [-45, -6], [-39, -16], [-28, -22], [-16, -22], [-16, -31], [-20, -33],
  [-20, -40], [20, -40], [20, -33], [16, -31], [16, -24], [54, -24], [54, 23], [16.5, 23], [16.5, 40], [15, 40], [15, 43], [-15, 43], [-15, 40], [-16.5, 40], [-16.5, 32], [-16, 32]];

const porch: P2[] = [[19.3, -32], [33.6, -32], [33.6, -26.4], [26.8, -26.4], [26.8, -27.8], [24, -27.8], [24, -29.5], [19.3, -29.5]];

function sagrada() {
  const p: Parts = [], tile: Parts = [], light: Parts = [], stone = 0xc2ab8a, old = 0x987754, honey = 0xc59b65;
  const gold = 0xe9b33b, blue = 0x44667a, rust = 0xb84832;
  // Slots between the ribs of each bell tower. The sloping louvres project beyond the stone.
  function bell(x: number, z: number, h: number, c: number) {
    const neck = h - 12, at = (f: number) => 23 + (neck - 23) * f, r = (f: number) => 4.32 * Math.sqrt(1 - 0.94 * f * f);
    const b: Parts = [dye(rod(4.6, 4.29, 25, 0, -2, 0, 12), c),
      lathe(Array.from({ length: 6 }, (_, i): P2 => [r(i / 5) * 0.81, at(i / 5)]), dark, 12)];
    for (let i = 0; i < 5; i++) {
      const u = i / 5, v = u + 0.2;
      const rib = prism([[-r(u) * 0.18, r(u) * 0.72], [r(u) * 0.18, r(u) * 0.72], [0, r(u) * 1.06]], at(u), at(v), c,
        [[-r(v) * 0.18, r(v) * 0.72], [r(v) * 0.18, r(v) * 0.72], [0, r(v) * 1.06]]);
      for (let j = 0; j < 10; j++) b.push(rib.clone().rotateY(tau * j / 10));
    }
    for (let j = 0; j < 8; j++) b.push(beam([0, 9, 4.27], [0, 28, 4.13], 0.55, c, 0.14).rotateY(j * pi / 4));
    for (let i = 0; i < 23; i++) {
      const f = i / 23, y = at(f), a = r(f);
      b.push(lathe([[a * 0.75, y - 0.3], [a + 0.09, y], [a + 0.09, y + 0.33], [a * 0.74, y + 0.74]], c, 10, pi / 10));
    }
    b.push(lathe([[1.2, neck - 1], [2, neck], [2.25, neck + 1], [1.4, neck + 3], [0.8, h - 6], [1.54, h - 4.5], [0.6, h - 1], [0, h]], pale, 10));
    for (const s of [-1, 1]) tile.push(dye(rod(1.26, 1.15, 1.5, x * s, h - 5, z), gold), oval(x * s, h - 0.65, z, 0.82, 0.82, 0.82, gold));
    for (let j = 0; j < 5; j++) b.push(dye(rod(0.74, 0.18, 3, 0, neck + 0.7, 1.88, 5).rotateY(j * tau / 5), [gold, rust, blue, gold, 0x64865a][j]));
    // Centres are only 7.3 m apart on the Nativity side. Leave daylight between the shafts.
    const width = z < 0 ? 0.785 : 0.826;
    const tower = join(b).scale(width, 1, width);
    p.push(tower.clone().translate(x, 0, z), tower.translate(-x, 0, z));
  }
  bell(15, -34.2, 98, old); bell(7.7, -34, 107, old); bell(14.3, 36.3, 107, stone); bell(7, 36.3, 112, stone);
  for (const s of [-1, 1]) {
    for (const z of [-34, 36]) for (const y of [42, 64]) p.push(block(8, 1.75, 2.4, s * 11, y, z, z < 0 ? old : stone));
  }

  // Faceted lanterns, each with a line of deep lozenges running up every face.
  function lantern(foot: number, top: number, radius: number, n: number, levels: number) {
    const b: Parts = [], rad = (t: number) => radius * Math.sqrt(1 - 0.955 * t * t);
    for (let i = 0; i < levels; i++) {
      const t = i / levels, u = (i + 1) / levels, a = rad(t), e = rad(u), y = foot + t * (top - foot), d = (top - foot) / levels;
      b.push(lathe([[a, y], [e, y + d]], i % 2 ? 0xcdb996 : 0xd5c2a7, n));
      const mid = (a + e) / 2, w = mid * 0.97 / n;
      // Set the four tips just inside the stone so the facets meet the sloping sides.
      const slit = dye(new THREE.OctahedronGeometry(1).scale(w, d * 0.47, 0.24)
        .applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, (e - a) / d, 0, 0)).translate(0, y + d / 2, mid + 0.015), 0x524c42);
      for (let j = 0; j < n; j++) b.push(slit.clone().rotateY(j * tau / n));
    }
    b.push(lathe([[rad(1), top], [0, top]], pale, n));
    return join(b);
  }
  p.push(lantern(50, 156, 11.6, 12, 13));
  const evangelist = lantern(48, 124, 6.2, 8, 9);
  for (const x of [-11, 11]) for (const z of [-11, 11]) {
    p.push(evangelist.clone().translate(x, 0, z));
    p.push(dye(rod(2.1, 1, 5.2, x, 123, z), pale), oval(x, 129, z, 1.85, 2, 1.85, pale));
    for (const s of [-1, 1]) p.push(beam([x, 128, z], [x + s * 3, 135, z], 1.55, pale, 0.12));
  }
  p.push(lantern(43, 118, 10.7, 14, 10).translate(-23.5, 0, 0));
  p.push(lathe([[2.5, 117], [4.3, 118], [4, 120], [1.5, 123], [0.65, 134], [0, 136]], 0x8399a2, 12).translate(-23.5, 0, 0));

  for (const s of [-1, 1]) for (const t of [-1, 1]) for (let i = 0; i < 3; i++) {
    const a = [0, s * 2, t * 3.25];
    light.push(beam([-23.5, 135, 0], [-23.5 + a[i], 135 + a[(i + 1) % 3], a[(i + 2) % 3]], 1.5, 0xf3f5ff, 0.02));
  }
  light.push(dye(rod(1.95, 1.35, 17, 0, 155.5, 0), 0xf8f6ed));
  for (const s of [-1, 1]) for (const a of [0, pi / 2]) light.push(beam([0, 165, 0], [s * 6.75, 165, 0], 1.65, 0xf8f6ed, 1.15).rotateY(a));

  const walls = new Facade();
  p.push(block(32, 47, 69, 0, 21.5, 0, stone), block(38, 29, 8, 0, 12.5, -33, old), block(33, 41, 7, 0, 18.5, 35, stone),
    block(74, 34, 45, 15, 15, 0, stone), dye(rod(22, 21, 34.2, -22, -2, 0, 20), stone),
    block(69, 17, 22, 17, 40, 0, pale), prism(rect(72, 24, 16), 48, 59, stone, rect(69, 3, 16)),
    dye(rod(19, 15, 19, 0, 43, 0, 12), stone), dye(rod(16, 11, 19, -23.5, 32, 0, 14), stone));
  // Chapels around the apse and the paired lancets of the aisles.
  const bay: Parts = [block(6.9, 34.8, 1.5, 0, 15.4, -22, stone), dye(rod(1.2, 0.7, 37, 3.4, -2, -23, 6), pale),
    dye(rod(1.05, 0.1, 6, 3.4, 35, -23, 6), pale), oval(3.4, 40, -23, 0.82, 1.5, 0.82, gold),
    disk(0, 23.6, -22.79, 2.56, 0.21, blue), prism(rect(6.6, 2, 0, -22.5), 28, 37, pale, rect(0.1, 0.1, 0, -22.5))];
  for (const x of [-1.4, 1.4]) bay.push(plate(shape([[x - 1.08, 4], [x - 1, 18], [x, 21.5], [x + 1, 18], [x + 1.08, 4]]), 0.3, -22.88, blue),
    block(0.16, 15, 0.32, x, 11.5, -23, pale));
  for (let j = 0; j < 6; j++) bay.push(block(0.15, 5.3, 0.23, 0, 0, 0, pale).rotateZ(pi * j / 6).translate(0, 23.6, -22.94));
  bay.push(block(7.1, 3.5, 2, 0, 0, -22.3, 0xa58d72), block(7.2, 0.5, 2.6, 0, 2, -22.25, pale));
  const chapel = join(bay);
  for (let j = 0; j <= 10; j++) p.push(chapel.clone().rotateY(j * pi / 10).translate(-22, 0, 0));
  for (const s of [-1, 1]) for (let j = 0; j < 5; j++) {
    const x = 19.5 + j * 7.2;
    p.push(chapel.clone().rotateY(s > 0 ? pi : 0).translate(x, 0, 0), beam([x, 30, s * 22], [x, 49, s * 10], 1.55, pale, 0.83),
      oval(x, 41, s * 11, 2.1, 5.7, 0.45, blue), dye(rod(1.1, 0.12, 10, x, 48, s * 10, 5), pale));
  }
  walls.ring(rect(3, 46, 52), 0, 32, { style: 'hall', colour: stone, bay: 5.7, floor: 10.6, above: true });
  p.push(block(3.2, 3, 46.1, 52, -0.5, 0, stone), block(4, 0.8, 46.6, 52, 32, 0), block(1.5, 18, 21, 51, 40, 0, stone));
  for (const x of [-24, 31]) {
    walls.ring(rect(x < 0 ? 18 : 30, 7.6, x, 36), 0, 14, { style: 'hall', colour: stone, bay: 3.2, floor: 7, above: true });
    for (const y of [-0.6, 14]) p.push(block(x < 0 ? 18.2 : 30.2, 2.8, 7.9, x, y, 36, stone));
  }
  p.push(block(20, 3.2, 20, -43, -0.4, 30, stone), lathe([[11, 14.6], [9, 23], [5, 31], [1, 35], [0, 37]], pale, 12).translate(-43, 0, 30));

  // Little pinnacles break up the long nave ridge and the west sacristy.
  for (const x of row(5, 7.2)) p.push(dye(rod(1.81, 0.58, 5.8, 34.4 + x, 58.1, 0, 8), pale),
    dye(rod(0.69, 0.04, 2, 34.4 + x, 63.86, 0, 6), gold));
  for (let i = 0; i < 12; i++) {
    const a = i * pi / 6;
    p.push(beam([0, 15, 10.73], [0, 23, 9.02], 0.49, stone, 0.34).rotateY(a).translate(-43, 0, 30),
      beam([0, 23, 9.02], [0, 31, 5.02], 0.34, stone, 0.24).rotateY(a).translate(-43, 0, 30));
  }
  walls.ring(rect(20.1, 20.1, -43, 30), 1.2, 14.6, { style: 'hall', colour: stone, bay: 4, floor: 13.4, above: true });
  for (const y of [1.2, 14.61]) p.push(block(20.53, 0.52, 20.53, -43, y, 30, pale));
  // The low entrance building beside the Nativity steps also lies inside the map clearance.
  walls.ring(porch, 0, 3.2, { style: 'glass', colour: 0x625345, bay: 1.6, floor: 3.2, above: true });
  p.push(prism(porch, -2, 0.3, old), prism(porch, 3.14, 3.46, stone));
  // Three grottoes under the cypress. Each has a dark bronze door deep inside.
  for (const x of [-11, 0, 11]) {
    const r = x ? 3.6 : 5.9, h = x ? 15 : 25;
    p.push(block(2 * r, 10, 0.6, x, 3, -37.1, 0x384137), arch(x, 6, -37.55, 0.01, r, 0.7, dark, 0.2, 12),
      prism(rect(2 * r + 2, 5, x, -36.4), 9, h + 10, old, rect(0.6, 1, x, -36.4)));
    p.push(arch(x, 7.9, -39, 0.02, r * 0.77, 1.6, 0x594533, (h - 9) * 0.53));
    for (let k = 0; k < 3; k++) p.push(arch(x, 4, -40.2 + k, r - k * 0.49, 0.75, 1.1, k === 1 ? honey : old, h - k * 2, 12));
    for (let i = -5; i <= 5; i++) {
      const y = 4 + h * Math.sqrt(1 - i * i / 36);
      p.push(beam([x + i * r / 6, y - 1, -39.8], [x + i * r / 6, y + 2 + 4 * Math.cos(3 * i), -39.1], 0.82, i % 2 ? old : honey, 0.13));
    }
    // Cast leaves branch from the two stems of each bronze door.
    for (const side of [-1, 1]) {
      const stem = x + side * r * 0.46;
      p.push(beam([stem, 0, -37.55], [stem, 7.22, -37.55], 0.13, 0x8b7740, 0.065));
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
        const y = 0.33 + i * 0.76 + s * 0.14, end = stem + s * r * (0.32 + 0.07 * Math.sin(i * 2));
        p.push(beam([stem, y, -37.53], [end, y + 0.68, -37.49], 0.055, 0x948050, 0.026));
        for (let j = 1; j <= 3; j++) p.push(dye(new THREE.OctahedronGeometry(1).scale(0.22, 0.53, 0.14)
          .rotateZ(-s * (0.76 + 0.41 * Math.sin(i + j))).translate(stem + (end - stem) * j / 3, y + 0.23 * j, -37.48), j % 2 ? 0x677953 : 0x526340));
      }
    }
    for (const s of [-1, 1]) p.push(beam([x + s * r, -2, -39], [x + s * r, 6, -39], 1.6, old, 0.85));
    for (let i = -2; i <= 2; i++) {
      const a = x + i * 1.1, y = 8.4 - Math.abs(i) * 0.49;
      p.push(figure(honey, i).scale(2.5, 3.1, 2.5).translate(a, y, -39.3), beam([a, y - 1.6, -37], [a, y, -39.35], 0.35, old, 0.8));
    }
    for (let i = -6; i <= 6; i++) {
      const a = x + i * r / 7, y = 10.5 + (h - 7) * (1 - Math.abs(i / 8));
      p.push(beam([a, 10.4 - Math.abs(i * 0.2), -39.08], [a, y, -39.11], 0.59, i % 2 ? honey : old, 0.2));
    }
  }
  for (const s of [-1, 1]) {
    // Carved canopies between the three portals.
    for (let i = 0; i < 6; i++) {
      const x = s * (5.6 + i * 0.51), y = 12.5 + 2.5 * Math.sin(i * 1.2);
      p.push(beam([s * 6.3, 3, -39], [x, y, -39.91], 0.33, old, 0.72), beam([x, y, -39.91], [x, y + 4.9, -38.9], 0.72, honey, 0.07));
    }
    for (let i = 0; i < 4; i++) p.push(figure(i % 2 ? old : honey, i * s).scale(2.14, 2.8, 2.2).translate(s * (1.14 + i * 0.69), 14.7 - 0.53 * i, -39.26));
  }
  for (let i = 0; i < 20; i++) tile.push(oval(Math.sin(i * 5) * (2.36 - i * 0.095), 31 + i * 0.61, -38 - Math.cos(i * 5) * (2.36 - i * 0.095), 0.32, 0.18, 0.27, pale));
  p.push(beam([0, -2, -39], [0, 31, -39], 0.48, old, 1.3), dye(rod(2.55, 0.4, 14, 0, 30, -38, 10), 0x385636),
    block(0.55, 4, 0.55, 0, 44, -38, rust), block(3, 0.55, 0.55, 0, 44.7, -38, rust));
  // The spandrels of the Nativity façade rise up into the porous shafts.
  for (const s of [-1, 1]) {
    for (const x of [7.7, 15]) for (const j of [-1, 0, 1]) {
      const a = s * (x + j * 1.42);
      p.push(beam([a, 10, -37.13], [a, 26 + Math.sin(a) * 4, -37.7], 0.65, old, 0.52),
        beam([a, 26 + Math.sin(a) * 4, -37.7], [s * x, 37, -36.74], 0.57, honey, 0.17));
    }
    for (const x of [6, 11.4, 16.6]) {
      p.push(beam([s * x, 26, -36.81], [s * x, 34.9, -37.45], 0.55, old, 0.94),
        beam([s * x, 34.86, -37.45], [s * x, 40.4, -36.08], 0.97, honey, 0.09));
    }
  }
  // The Passion porch leans out from the wall on six bone-shaped struts.
  for (const s of [-1, 1]) {
    p.push(beam([0, 28, 42], [s * 18, 14, 42], 1.35, pale), beam([0, 35, 39], [s * 18, 14, 42], 0.78, pale));
    for (let i = 0; i < 9; i++) {
      const f = i / 9;
      p.push(beam([s * 18 * f, 28 - f * 14, 42], [s * 18 * f, 35 - f * 21, 39 + f * 3], 0.37, pale));
    }
    for (const x of [3, 9, 14]) p.push(beam([s * x, -2, 41], [s * 1.24 * x, 28 - x, 42], 1.3, pale, 0.57));
  }
  for (let i = -8; i <= 8; i++) p.push(beam([i * 2, 28 - Math.abs(i) * 1.56, 42], [i * 2, 28 - Math.abs(i) * 1.56, 37], 0.7, pale));
  for (const x of [-10, 0, 10]) {
    p.push(block(6, 10, 0.7, x, 3, 38.55, dark), block(0.16, 9, 0.16, x, 3.4, 38.92, honey));
    for (const y of [1.9, 3.8, 5.7, 7.6]) p.push(block(5.97, 0.09, 0.12, x, y, 38.94, 0x816d55));
  }
  p.push(block(0.53, 8, 0.82, 0, 17, 39, dark), block(6.5, 0.6, 0.83, 0, 19.4, 39, dark),
    figure(pale, 0, false).scale(3.8, 5.1, 3.4).translate(0, 15.31, 39.59));
  for (const s of [-1, 1]) p.push(beam([0, 18.95, 39.64], [s * 2.85, 19.53, 39.55], 0.24, pale, 0.13));
  return group(walls.mesh(), made(p, 'ashlar'), made(tile, 'paint'), lights(light, 0xe5f3ff));
}

// A barrel vault above the spring line. The piers are separate so the passage stays clear.
function vault(w: number, r: number, y: number, top: number, d: number, c: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, y); s.lineTo(-r, y); s.absarc(0, y, r, pi, 0, true);
  s.lineTo(w / 2, y); s.lineTo(w / 2, top); s.lineTo(-w / 2, top); s.closePath();
  return plate(s, d, -d / 2, c, 18);
}

const brickFeet = [-1, 1].map(s => rect(9.3, 12.3, s * 9.4));
function triomf() {
  const red = 0xaa5136, umber = 0x833e2a, sand = 0xd4b389, cream = 0xe0c9a4, bronze = 0x484740;
  const brick: Parts = [vault(24.8, 4.85, 14.9, 25.7, 9.45, red)], p: Parts = [], metal: Parts = [];
  for (const s of [-1, 1]) {
    const x = s * 8.63;
    brick.push(block(7.56, 16.9, 9.45, x, 6.45, 0, red));
    for (const [y, h, w, d, c] of [[-0.32, 3.36, 8, 10, 0x998371], [1.5, 0.35, 8.1, 10.2, sand], [2, 0.7, 7.8, 9.8, 0xb6997b],
      [2.46, 0.22, 8, 10, cream], [13.8, 0.36, 7.85, 9.86, umber], [14.7, 0.42, 8.1, 10, sand]]) p.push(block(w, h, d, x, y, 0, c));
    for (const z of [-4.64, 4.64]) for (const u of [8.16, 12.48]) {
      const a = s * u;
      brick.push(lathe([[1.39, 2.2], [1.19, 3.4], [1.19, 13.5], [1.36, 14.2], [1.36, 15.2], [1.22, 15.4],
        [1.22, 21.6], [1.48, 22.1], [1.48, 22.6], [1.23, 23], [1.23, 26], [1.54, 26.6], [1.54, 27], [0, 27]], red, 12).translate(a, 0, z));
      p.push(dye(rod(1.62, 1.55, 4.4, a, -2, z, 12), 0xb5987c));
      for (const [y, r, h, c] of [[1.42, 1.68, 0.2, cream], [2.34, 1.64, 0.26, sand], [3.3, 1.28, 0.18, sand],
        [14.4, 1.46, 0.4, sand], [15, 1.45, 0.24, cream], [21.7, 1.5, 0.3, sand], [25.86, 1.38, 0.31, cream], [26.9, 1.5, 0.28, sand]])
        p.push(dye(rod(r, r, h, a, y, z, 12), c));
      for (let i = 0; i < 12; i++) {
        const turn = i * tau / 12;
        p.push(block(0.3, 1.85, 0.22, 0, 24.39, 1.22, sand).rotateY(turn).translate(a, 0, z),
          block(0.37, 0.58, 0.44, 0, 27.3, 1.32, red).rotateY(turn).translate(a, 0, z));
      }
      metal.push(lathe([[1.28, 26.99], [1.15, 27.66], [0.84, 28.21], [0.33, 28.69], [0.12, 29.34], [0, 29.7]], bronze, 16).translate(a, 0, z));
    }
  }
  for (const [y, h, w, d, c] of [[21.85, 0.3, 25.4, 10.1, umber], [22.17, 0.36, 25.6, 10.4, sand], [25.55, 0.48, 25.8, 10.6, cream],
    [26.1, 0.67, 25.3, 10, red], [26.52, 0.2, 25.6, 10.3, sand]]) p.push(block(w, h, d, 0, y, 0, c));
  const faces: Parts = [arch(0, 14.9, -5.04, 4.84, 1.39, 0.37, sand, 4.84, 32), arch(0, 14.9, -5.2, 4.85, 0.25, 0.34, cream),
    arch(0, 14.9, -5.15, 6.15, 0.22, 0.5, cream), block(15, 2.98, 0.34, 0, 23.82, -4.84, 0xb49371)];
  const shield = plate(shape([[-0.27, 0.34], [0.27, 0.34], [0.24, -0.14], [0, -0.37], [-0.24, -0.14]]), 0.2, -5.22, cream);
  for (let i = -11; i <= 11; i++) faces.push(shield.clone().translate(0, 5.66, 0).rotateZ(i * pi / 24).translate(0, 14.9, 0));
  for (const s of [-1, 1]) {
    faces.push(figure(cream, s).scale(3.7, 4.2, 3).translate(10.3 * s, 15.2, -5.14), block(2, 0.4, 1.26, 10.3 * s, 15, -5.04, sand));
    for (const x of [5.36, 6.19]) faces.push(dye(rod(0.33, 0.33, 11.6, s * x, 2.5, -4.75, 10), umber));
  }
  for (const i of row(15, 0.94)) faces.push(figure(cream, i).scale(2.2, 2.6 - 0.35 * Math.sin(i), 1.45).translate(i, 22.32, -5.04));
  for (const i of row(19, 0.79)) faces.push(block(0.53, 0.56, 0.44, i, 26.85, -4.73, red));
  for (const s of [-1, 1]) {
    // The winged heralds look out over the promenade.
    for (const t of [-1, 1]) faces.push(plate(shape([[0, 17], [0.7, 17.5], [1.44, 19.98], [0.62, 19.47], [0, 18.23]]), 0.31, -5.1, cream).scale(t, 1, 1).translate(s * 10.3, 0, 0));
    for (const x of [8.16, 12.48]) {
      for (let i = 0; i < 7; i++) faces.push(dye(rod(1.24, 1.24, 0.13, x * s, 4.41 + i * 1.29, -4.64, 12), umber));
      for (const y of [12.93, 13.24, 13.55]) faces.push(dye(rod(1.31, 1.31, 0.17, x * s, y, -4.64, 12), red));
    }
    const side = [block(8, 2.95, 0.34, 0, 23.8, -12.49, 0xb49371)];
    for (const i of row(8, 0.97)) side.push(figure(cream, i).scale(2.01, 2.4 + 0.27 * Math.sin(i), 1.36).translate(i, 22.32, -12.71));
    for (const y of [3, 13.33, 14.7, 21.54]) side.push(block(7.9, 0.33, 0.45, 0, y, -12.39, y === 14.7 ? sand : umber));
    // Recessed panels repeat on the two narrow sides.
    for (const x of [-1.47, 1.47]) {
      side.push(block(2.55, 9.54, 0.16, x, 8.18, -12.45, umber), block(2.18, 9.21, 0.14, x, 8.18, -12.55, red),
        arch(x, 16.23, -12.69, 1.06, 0.18, 0.3, umber, 3.95));
      for (const u of [-1.16, 1.16]) side.push(block(0.2, 1.63, 0.3, x + u, 15.43, -12.53, umber));
      for (let i = 0; i < 9; i++) side.push(block(0.64, 0.64, 0.14, 0, 0, 0, umber).rotateZ(pi / 4).translate(x, 4.2 + i, -12.65));
    }
    p.push(join(side).rotateY(s * pi / 2));
  }
  for (const z of [-4.55, -2.25, 0, 2.25, 4.55]) {
    p.push(arch(0, 14.9, z - 0.14, 4.73, 0.26, 0.28, umber));
    for (const s of [-1, 1]) p.push(block(0.29, 12.3, 0.33, s * 4.84, 8.6, z, umber));
  }
  faces.push(shield.clone().scale(3.2, 3, 1).translate(0, 21, -0.17));
  for (const a of [-1, 1]) faces.push(plate(shape([[0, 0], [1.6, 0.37], [1.22, -0.45], [0.5, -0.26], [0, -0.73]]), 0.23, -5.27, 0x76503d).scale(a, 1, 1).translate(0, 21.76, 0));
  for (const x of row(4, 0.32)) faces.push(block(0.13, 1.21, 0.09, x, 21.08, -5.394, 0xb67848));
  faces.push(block(1.81, 0.21, 0.4, 0, 21.99, -5.33, sand));
  for (let j = 0; j < 5; j++) faces.push(dye(rod(0.12, 0.07, 0.37, (j - 2) * 0.36, 22.04, -5.33, 6), cream));
  for (const s of [-1, 1]) {
    // Diaper brickwork between the paired turrets.
    for (const x of [9.87, 10.73]) for (let i = 0; i < 11; i++) {
      const y = 3.54 + i * 0.89;
      faces.push(block(0.55, 0.55, 0.18, 0, 0, 0, umber).rotateZ(pi / 4).translate(s * x, y, -4.73),
        block(0.25, 0.25, 0.12, 0, 0, 0, red).rotateZ(pi / 4).translate(s * x, y, -4.83));
    }
    for (const x of [5.36, 6.19]) for (const y of [2.71, 13.48]) faces.push(dye(rod(0.42, 0.42, 0.35, x * s, y - 0.13, -4.75, 10), sand));
  }
  // The shields stand on individual voussoirs.
  for (let i = -11; i <= 11; i++) {
    const turn = i * pi / 24;
    faces.push(block(0.03, 1.08, 0.14, 0, 5.62, -5.01, 0x946544).rotateZ(turn + pi / 48).translate(0, 14.9, 0));
    for (const x of [-0.09, 0.09]) faces.push(block(0.054, 0.41, 0.07, x, 5.68, -5.24, sand).rotateZ(turn).translate(0, 14.9, 0));
  }
  // Rows of corbels carry the projecting frieze.
  for (const x of row(23, 0.58)) faces.push(block(0.29, 0.45, 0.44, x, 21.74, -4.91, umber));
  // Small paired shafts under the capitals on the inside of each pier.
  for (const s of [-1, 1]) for (const z of [-2.25, 0, 2.25]) {
    for (const t of [-1, 1]) p.push(dye(rod(0.12, 0.12, 11.48, s * 4.73, 2.49, z + t * 0.19, 8), red));
    for (const y of [2.56, 13.86]) p.push(block(0.44, 0.29, 0.73, s * 4.82, y, z, sand));
  }
  const face = join(faces);
  p.push(face, face.clone().rotateY(pi));
  return group(made(brick, 'brick'), made(p, 'stone'), made(metal, 'copper'));
}

const ovalPlan = (r: number) => ngon(r, 64).map(([x, z]): P2 => [x * 0.966, z]);
function glories() {
  const walls = new Facade(), glass: Parts = [], steel: Parts = [], fins: Parts = [], silver = 0xa8b8be;
  // The glass dome continues the curve of the shaft above the observation deck.
  const radius = (y: number) => 19.25 * Math.sqrt(Math.max(0, 1 - (Math.max(0, y - 64) / 80.4) ** 2));
  const colours = [0xab3023, 0xc04530, 0xa83142, 0x733c69, 0x393a99, 0x17459f, 0x185ea1, 0x669fc0];
  walls.ring(ovalPlan(18.48), -2, 5, { style: 'glass', colour: 0x3c5565, bay: 2, floor: 7, above: true });
  for (let i = 0; i < 32; i++) {
    const y = 5 + i * 4;
    walls.ring(ovalPlan(radius(y) - 0.45), y, y + 4, { style: 'modern', colour: colours[i >> 2], bay: 1.8,
      floor: 4, above: true, seed: i * 0.17, top: ovalPlan(radius(y + 4) - 0.45) });
  }
  // Stagger the colour change from one bay to the next under the outer blinds.
  const wall = walls.mesh(), tint = wall.geometry.attributes.tint, info = wall.geometry.attributes.info;
  for (let i = 64; i < tint.count / 6; i++) {
    const v = i / 64 - 1 + 4 * Math.sin(i * 42.37) + 2 * Math.sin(i * 0.293 + i * i * 0.7);
    const c = new THREE.Color(colours[Math.max(0, Math.min(7, Math.floor(v / 4)))]).multiplyScalar(0.9 + 0.39 * Math.sin(i * 7.79)).convertLinearToSRGB();
    for (let j = i * 6; j < i * 6 + 6; j++) { tint.setXYZ(j, c.r, c.g, c.b); info.setZ(j, (i * 0.173) % 1); }
  }
  const meridian: P2[] = [];
  for (let j = 0; j <= 42; j++) {
    const y = j <= 32 ? 5 + j * 4 : 133 + (j - 32) * 1.12;
    meridian.push([radius(y), y]);
  }
  meridian.push([0, 144.4]);
  glass.push(lathe(meridian.slice(32).map(([r, y]) => [Math.max(0, r - 0.45), y]), 0x91c1d5, 64).scale(0.966, 1, 1));
  for (let i = 0; i < 64; i++) steel.push(lathe(meridian, silver, 1, i * tau / 64 - 0.003, 0.006).scale(0.966, 1, 1));
  for (let i = 0; i < 203; i++) {
    const y = 5 + i * 0.68, r = radius(y);
    const blind = lathe([[r + 0.09, y], [radius(y + 0.39) - 0.14, y + 0.39]], silver, 64);
    // Change the tint of each pane, keeping the break between red and blue irregular.
    const tint = blind.attributes.color;
    for (let j = 0; j < 64; j++) {
      const k = Math.floor((i + 12 * Math.cos(4.3 * j) + 8 * Math.sin(j + i * 0.78)) / 25);
      const c = new THREE.Color(colours[Math.max(0, Math.min(7, k))]).multiplyScalar(0.91 + 0.39 * Math.sin(i * 5.32 + j * 7.17));
      for (let t = 0; t < 6; t++) tint.setXYZ(6 * j + t, c.r, c.g, c.b);
    }
    fins.push(blind.scale(0.966, 1, 1));
  }
  steel.push(lathe([[18.4, 4.62], [19.34, 4.88], [19.34, 5.12], [18, 5.15]], silver, 64).scale(0.966, 1, 1));
  for (const x of [-1.7, 1.7]) {
    glass.push(dye(rod(1.52, 1.52, 3.5, x, -0.3, -18.1, 24), 0x526978));
    steel.push(dye(rod(1.56, 1.56, 0.18, x, 3.1, -18.1, 24), silver));
    for (const s of [-1, 1]) steel.push(block(0.09, 3.3, 0.1, x + s, 1.55, -19.24, silver));
  }
  for (let i = 0; i < 64; i++) steel.push(block(0.095, 6.94, 0.26, 0, 1.47, 18.49, silver).rotateY(tau * i / 64).scale(0.966, 1, 1));
  for (const x of [-1.7, 1.7]) for (const s of [-1, 1]) steel.push(block(0.085, 3.2, 0.13, x + s * 0.13, 1.55, -19.63, silver),
    block(0.85, 0.055, 0.18, x + s * 0.53, 1.02, -19.56, silver));
  steel.push(block(9, 0.23, 4.6, 0, 3.6, -19.2, silver));
  for (const x of [-3.8, 3.8]) steel.push(beam([x, 3.7, -21], [x, 5.4, -18], 0.07, silver));
  for (const s of [-1, 1]) {
    steel.push(block(0.18, 5.46, 0.52, s * 3.39, 0.71, -18.42, silver));
    for (const y of [0.22, 2.94]) steel.push(lathe([[1.54, y], [1.54, y + 0.092]], silver, 24).translate(1.7 * s, 0, -18.1));
  }
  const spots: Parts = [];
  for (const x of row(7, 1.28)) spots.push(block(0.45, 0.04, 0.22, x, 3.48, -20.82, 0xf5f2de));
  steel.push(block(9.06, 0.13, 0.17, 0, 3.55, -21.47, 0x56636a));
  return group(wall, made(steel, 'steel'), made(glass, 'glass'), made(fins, 'paint'), lights(spots, 0xfff0df));
}

// Gold leaf and incised lettering on a flat tablet.
function inscription(lines: string[], w: number, h: number, y: number, z: number, ink: string, radius = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = Math.round(1024 * h / w);
  const c = canvas.getContext('2d')!, step = canvas.height / lines.length;
  c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold ' + step * 0.91 + 'px Georgia';
  lines.forEach((line, i) => c.fillText(line, 512, (i + 0.55) * step, 1000));
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map, alphaTest: 0.35 });
  m.addEventListener('dispose', () => map.dispose());
  const face = new THREE.PlaneGeometry(w, h, radius ? 36 : 1);
  if (radius) {
    const pos = face.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i) / radius;
      pos.setXYZ(i, radius * Math.sin(a), pos.getY(i), radius * (Math.cos(a) - 1));
    }
  }
  const plaque = new THREE.Mesh(face, m);
  plaque.rotation.y = z < 0 ? pi : 0; plaque.position.set(0, y, z);
  return plaque;
}

function column(h: number, r: number, c: number) {
  const p = [lathe([[r * 1.36, 0], [r * 1.36, 0.21], [r, 0.39], [r * 0.86, h - 1.03], [r, h - 0.95],
    [r, h - 0.84], [r * 0.84, h - 0.81], [r * 1.37, h - 0.27]], c, 16),
    block(r * 2.85, 0.31, r * 2.85, 0, h - 0.14, 0, c)];
  for (let j = 0; j < 10; j++) p.push(beam([0, h - 0.9, r * 0.84], [0, h - 0.39, r * 1.3], r * 0.15, c, r * 0.28).rotateY(j * tau / 10));
  return join(p);
}

const gatePiers = [[2.55, 6.55, 10.5], [11.65, 14.95, 6.65], [18.65, 21.35, 6.65]];
function alcala() {
  const grey = 0xa29c95, edge = 0xbcb6ae, relief = 0xdcd3c4, deep = 0x948b81, p: Parts = [], carving: Parts = [];
  for (const s of [-1, 1]) {
    for (const [l, r, d] of gatePiers) {
      const x = s * (l + r) / 2, w = r - l;
      p.push(block(w, 14.1, d, x, 5.05, 0, grey));
      for (const [y, h, b, c] of [[-0.55, 2.9, 0.31, deep], [1.02, 0.29, 0.38, edge], [2.25, 0.36, 0.24, edge], [8.28, 0.26, 0.33, edge]])
        p.push(block(w + b, h, d + b, x, y, 0, c));
    }
    p.push(block(3.72, 5.42, 6.65, s * 16.8, 9.39, 0, grey));
  }
  for (const x of [-9.1, 0, 9.1]) {
    const d = x ? 6.65 : 10.5;
    p.push(vault(5.1, 2.55, 8.42, 12.1, d, grey).translate(x, 0, 0));
    for (const s of [-1, 1]) {
      const z = s * d / 2;
      p.push(arch(x, 8.42, z - 0.19, 2.55, 0.54, 0.38, edge), arch(x, 8.42, z - 0.23, 3.08, 0.11, 0.46, relief));
      // The three keystones carry carved masks.
      carving.push(prism(rect(0.74, 0.59, x, z), 10.88, 11.96, edge, rect(1.18, 0.66, x, z)),
        oval(x, 11.26, z + s * 0.32, 0.39, 0.51, 0.39, relief), oval(x, 11.2, z + s * 0.71, 0.11, 0.16, 0.1, relief));
      for (const i of row(9, 1)) {
        const a = i * 0.57;
        carving.push(oval(x + 0.44 * Math.sin(a), 11.26 + 0.49 * Math.cos(a), z + s * 0.41, 0.18, 0.22, 0.18, edge));
      }
      for (const u of [-1, 1]) carving.push(beam([x + u * 0.02, 11.33, z + s * 0.68], [x + u * 0.29, 11.39, z + s * 0.58], 0.058, edge));
      for (let i = -7; i <= 7; i++) p.push(block(0.026, 0.54, 0.41, 0, 2.82, 0, deep).rotateZ(i * pi / 15).translate(x, 8.42, z));
    }
  }
  for (const [y, h, b, c] of [[12.17, 0.37, 1.7, edge], [12.89, 1.16, 1.32, grey], [13.5, 0.27, 2, edge],
    [13.8, 0.34, 2.43, relief], [14.49, 1.08, 0.66, grey], [15.11, 0.25, 0.99, edge]]) {
    p.push(block(42.7 + b * 0.46, h, 6.65 + b, 0, y, 0, c), block(11.88 + b * 0.6, h + 0.018, 10.5 + b, 0, y, 0, c));
  }
  // Three courses of stone wrap around the inside of each barrel vault.
  for (const x of [-9.1, 0, 9.1]) for (const z of row(3, x ? 1.88 : 2.96)) {
    p.push(arch(x, 8.42, z - 0.11, 2.476, 0.14, 0.22, edge));
    for (const s of [-1, 1]) p.push(block(0.17, 6.11, 0.22, x + s * 2.57, 5.38, z, edge));
  }
  const shaft = column(9.66, 0.62, edge);
  for (const s of [-1, 1]) for (const side of [-1, 1]) {
    for (const u of [3.6, 5.56, 12.64, 13.99, 20.05]) {
      const x = u * s, z = side * (u < 6 ? 5.48 : 3.51);
      p.push(block(1.71, 4.36, 1.54, x, 0.18, z, grey), block(1.81, 0.33, 1.73, x, 2.31, z, edge));
      if (side < 0 || u < 6) carving.push(shaft.clone().translate(x, 2.4, z));
      else p.push(block(1.19, 9.5, 0.87, x, 7.21, z, edge), block(1.52, 0.67, 1.21, x, 11.64, z, relief));
    }
    const a = s * 16.8;
    p.push(block(4.24, 0.53, 0.72, a, 6.95, side * 3.31, edge),
      block(3.88, 1.96, 0.25, a, 9.97, side * 3.36, deep));
    for (const i of row(11, 0.31)) carving.push(oval(a + i, 9.63 + i * i * 0.29, 3.54 * side, 0.29, 0.27 + 0.13 * Math.sin(i * 15), 0.31, i > 0 ? relief : edge));
    for (const y of [7.36, 7.64, 8.34, 11.08]) p.push(block(3.99, 0.15, 0.41, a, y, side * 3.42, edge));
    for (const u of [12.9, 20]) {
      const x = s * u, z = side * 2.85;
      p.push(block(2.12, 1.5, 2, x, 14.76, z, edge));
      if (side < 0) carving.push(figure(relief, x).scale(3.4, 2.34, 3).translate(x, 15.5, z), oval(x + 0.65, 16.06, z - 0.35, 0.46, 0.66, 0.21, relief));
      else for (const t of [-1, 1]) carving.push(beam([x - t * 0.43, 15.44, z], [x + t * 0.76, 18.06, z], 0.43, edge, 0.09), oval(x + t * 0.47, 16.16, z + 0.39, 0.61, 0.82, 0.3, relief));
    }
  }
  p.push(block(11.84, 3.47, 10.54, 0, 16.92, 0, grey), block(12.47, 0.4, 11.08, 0, 18.62, 0, edge));
  for (const s of [-1, 1]) {
    for (const x of row(34, 1.22)) p.push(block(0.53, 0.32, 0.57, x, 13.23, s * (Math.abs(x) < 6 ? 6.1 : 4.16), edge));
    for (const a of row(8, 0.19)) carving.push(block(0.092, 1.13, 0.21, a, 19.75, 6.04 * s, relief));
    p.push(block(8.47, 2.58, 0.26, 0, 16.86, s * 5.35, edge), block(8.11, 2.24, 0.29, 0, 16.86, s * 5.38, grey));
    if (s < 0) p.push(plate(shape([...row(25, 1).map((i): P2 => [5.86 * Math.sin(i * pi / 24), 18.8 + 1.83 * Math.cos(i * pi / 24)])]), 2, -5.55, edge));
    else p.push(plate(shape([[-5.9, 18.8], [0, 20.77], [5.9, 18.8]]), 2, 3.52, edge));
    carving.push(oval(0, 19.77, s * 5.52, 1.28, 1.48, 0.42, relief), oval(0, 19.74, s * 5.91, 0.92, 1.07, 0.18, grey),
      lathe([[0, 20.88], [0.85, 20.88], [0.85, 21.04], [0.72, 21.06], [1, 21.45], [0.74, 21.62], [0, 21.62]], relief, 16).translate(0, 0, s * 5.41),
      oval(0, 21.72, s * 5.41, 0.18, 0.23, 0.18, relief));
    for (const t of [-1, 1]) {
      carving.push(figure(relief, t).scale(2.8, 2.38, 2.7).translate(t * 1.88, 18.8, s * 5.63));
      for (const x of row(3, 0.31)) carving.push(beam([t * 1.85, 19.56, s * 5.6], [t * (3.03 + x), 20.32 + x, s * 5.53], 0.22, relief, 0.04));
    }
    // Return the pediment moulding over the two projections.
    if (s < 0) p.push(arch(0, 18.75, -5.81, 5.78, 0.27, 0.53, relief, 1.83));
    else for (const t of [-1, 1]) p.push(beam([0, 20.77, 5.56], [t * 5.91, 18.8, 5.56], 0.2, relief));
  }
  return group(made(p, 'ashlar'), made(carving, 'stone'), ...[-1, 1].map(s => inscription(['REGE CAROLO III', 'ANNO MDCCLXXVIII'], 7.45, 1.6, 16.86, s * 5.54, '#574735')));
}

// The two streets diverge behind the rotunda. The party wall has a step at the back.
const wedge: P2[] = [[-7.45, -13.4], [8.15, -13.4], [15.75, 17.3], [-3.08, 21.4], [-4.45, 13.8], [-14.55, 15.8]];
const corner: P2[] = [[-7.45, -13.4], [-6.63, -16.1], [-5.49, -19.6], [-2.3, -22.3], [1.4, -22.55], [5.6, -20], [6.8, -16.5], [8.15, -13.4], ...wedge.slice(2)];
function metropolis() {
  const p: Parts = [], gold: Parts = [], slate: Parts = [], iron: Parts = [], walls = new Facade();
  const limestone = 0xd7cfc1, white = 0xe6e0d3, grey = 0xa99f92, lead = 0x384049, gilt = 0xefb942, z = -16;
  const drum = ngon(6.64, 16, pi / 16, 0, z);
  for (const plan of [wedge, drum]) {
    const round = plan === drum, bay = round ? 2.62 : 3.82, from = (scale: number): P2[] =>
      plan.map(([x, a]) => [x * scale, round ? z + (a - z) * scale : a * scale]);
    const opt = { bay, colour: limestone, seed: 0.39, above: true, skip: round ? undefined : [0] };
    walls.ring(plan, 0, 5.9, { ...opt, style: 'hall', floor: 6, above: false, shop: true })
      .ring(plan, 5.9, 19.6, { ...opt, style: 'plaster', floor: 4.55 })
      .ring(plan, 20.1, 24.1, { ...opt, style: 'hall', floor: 4 });
    for (const [y, h, b, c] of [[-2, 2.56, 0.02, grey], [5.6, 0.61, 0.056, white], [6.39, 0.2, 0.035, grey],
      [10.43, 0.21, 0.025, white], [14.99, 0.21, 0.025, white], [19.24, 0.52, 0.04, grey], [19.74, 0.54, 0.073, white],
      [23.79, 0.41, 0.047, limestone], [24.14, 0.37, 0.062, white]]) p.push(prism(from(1 + b), y, y + h, c));
  }
  p.push(block(15.6, 26, 0.38, 0.35, 11, -13.35, limestone));
  const top = grown(wedge, 0.78);
  slate.push(prism(wedge, 24.45, 28.2, lead, top), prism(top, 28.18, 28.4, 0x76746f));
  // Stone balconies and dormers follow the two street lines.
  for (const [a, b] of [[wedge[1], wedge[2]], [wedge[5], wedge[0]]]) {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), n = Math.round(len / 3.82), angle = -Math.atan2(dz, dx);
    const side: Parts = [];
    for (const x of row(n, len / n)) {
      for (const y of [6.15, 10.67, 15.25]) {
        side.push(block(2.68, 0.23, 1.1, x, y, -0.39, white), block(2.61, 0.12, 0.18, x, y + 1, -0.86, grey));
        for (const t of [-1, 1]) side.push(block(0.1, 0.12, 0.88, x + t * 1.23, y + 1, -0.42, grey),
          beam([x + t * 0.87, y - 0.56, 0], [x + t * 0.87, y - 0.13, -0.73], 0.12, limestone, 0.17));
        for (const u of row(9, 0.3)) side.push(block(0.088, 0.91, 0.1, x + u, y + 0.51, -0.86, 0x484542));
      }
      side.push(block(1.74, 2.22, 1.6, x, 25.51, 0.48, grey), block(1.26, 1.73, 0.18, x, 25.55, -0.36, lead),
        arch(x, 26.5, -0.59, 0.16, 0.85, 1.81, white, 0.05), block(0.69, 5.68, 0.57, x + len / n / 2, 2.83, -0.13, limestone));
    }
    p.push(join(side).rotateY(angle).translate((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2));
  }
  // Seven bronze and glass openings under the giant order.
  const entry: Parts = [block(2.22, 4.14, 0.21, 0, 1.79, -6.61, 0x34404a), arch(0, 3.84, -6.86, 0.04, 1.04, 0.28, 0x394752),
    arch(0, 3.82, -6.92, 1.04, 0.23, 0.35, white), block(2.31, 0.14, 0.25, 0, 3.27, -6.8, grey)];
  for (const x of [-1, -0.06, 0.06, 1]) entry.push(block(0.06, 3.7, 0.08, x, 1.77, -6.76, 0x987643));
  for (const x of [-0.17, 0.17]) {
    entry.push(block(0.06, 0.72, 0.08, x, 1.13, -6.86, gilt));
    for (const y of [0.82, 1.44]) entry.push(block(0.06, 0.06, 0.21, x, y, -6.78, gilt));
  }
  for (const a of row(7, 0.38)) entry.push(block(0.044, 1.07, 0.06, 0, 0.5, 0, gilt).rotateZ(a).translate(0, 3.83, -6.89));
  for (const y of [0.18, 0.43, 3.79]) entry.push(block(2.12, 0.08, 0.19, 0, y, -6.78, 0x987643));
  const door = join(entry);
  for (let i = -3; i <= 3; i++) p.push(door.clone().rotateY(i * pi / 8).translate(0, 0, z));
  // Continuous curved balcony with a wrought-iron guard.
  for (const y of [6.46, 7.25, 7.39]) iron.push(lathe([[7.38, y], [7.38, y + 0.075]], lead, 48).translate(0, 0, z));
  for (let j = -32; j <= 32; j++) iron.push(block(0.074, 1.13, 0.11, 0, 6.9, -7.38, lead).rotateY(j * pi / 54).translate(0, 0, z));
  for (const y of [6.34, 19.99]) p.push(lathe([[6.45, y - 0.37], [7.56, y - 0.21], [7.62, y], [6.44, y + 0.06]], white, 48).translate(0, 0, z));
  const shaft = column(13.28, 0.55, white);
  for (let i = -5; i <= 4; i++) {
    const a = (i + 0.5) * pi / 8;
    p.push(shaft.clone().translate(0, 6.1, -6.68).rotateY(a).translate(0, 0, z),
      block(1.01, 5.69, 0.91, 0, 2.81, -6.52, limestone).rotateY(a).translate(0, 0, z));
    if (Math.abs(i + 0.5) < 4 && Math.abs(i + 0.5) > 1.9) p.push(figure(white, i).scale(3.2, 3.4, 3).translate(0, 20.03, -7.03).rotateY(a).translate(0, 0, z));
  }
  p.push(lathe([[6.45, 24.41], [6.45, 27.28], [7.12, 27.41], [7.12, 27.81], [6.12, 28.19], [0, 28.19]], white, 48).translate(0, 0, z));
  slate.push(lathe([[6.24, 28], [6.39, 29.81], [6.18, 31.66], [5.46, 33.82], [4.28, 35.61],
    [2.74, 37.09], [1.95, 37.64], [1.43, 39.72], [1.86, 40.02], [0, 40.16]], 0x20242b, 48).translate(0, 0, z));
  for (let j = 0; j < 40; j++) p.push(block(0.38, 0.35, 0.58, 0, 27.27, -6.67, limestone).rotateY(j * tau / 40).translate(0, 0, z));
  for (let i = 0; i < 8; i++) {
    const fleur = join([oval(0, 31.12, 6.31, 0.35, 0.56, 0.2, gilt),
      ...[-1, 1].map(s => beam([0, 30, 6.48], [s * 0.59, 31.45, 6.11], 0.085, gilt, 0.18))]);
    gold.push(fleur.rotateY((i + 0.5) * tau / 8).translate(0, 0, z));
  }
  const rib = lathe([[6.26, 28], [6.46, 29.81], [6.25, 31.66], [5.53, 33.82], [4.35, 35.61], [2.8, 37.09], [2, 37.66]], gilt, 2, -0.018, 0.036);
  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16;
    gold.push(rib.clone().rotateY(a).translate(0, 0, z));
    for (const u of row(7, 0.053)) gold.push(oval(0, 33.12 + 38 * u * u, 5.89 - 15 * u * u, 0.23, 0.42, 0.22, gilt).rotateY(a + pi / 16 + u).translate(0, 0, z));
  }
  for (const [r, y] of [[6.51, 29.83], [2.83, 37.09], [1.84, 39.74]]) gold.push(dye(rod(r, r, 0.19, 0, y, z, 48), gilt));
  iron.push(figure(0x373732, 0.9).scale(3.92, 4.88, 4.2).translate(0, 40.1, z));
  for (const s of [-1, 1]) {
    // Victory's raised wings sweep back behind the shoulders.
    const wing = [plate(shape([[0, 42.56], [1.6, 44.65], [2.63, 45.22], [2.17, 43.81], [1.31, 42.85], [0, 42.29]]), 0.23, 0.14, 0x292f2e)];
    for (let j = 0; j < 7; j++) wing.push(plate(shape([[0.28, 42.32], [1.4, 42.99 + j * 0.27], [3.34 - j * 0.11, 43.1 + j * 0.49], [1.29, 42.55 + j * 0.24]]),
      0.17, 0.08 + j * 0.035, 0x393937));
    iron.push(join(wing).scale(s, 1, 1).rotateY(-s * 0.41).translate(0, 0, z));
  }
  return group(walls.mesh(), made(p, 'stone'), made(slate, 'slate'), made(gold, 'gold'), made(iron, 'copper'),
    inscription(['METROPOLIS'], 6.87, 1.24, 25.89, -22.53, '#37332b', 6.53));
}

// The prow of the bastion points into the Tagus. The square keep sits on its landward edge.
const bulwark: P2[] = [[-12.5, -14.2], [-5, -20.65], [5, -20.65], [12.5, -14.2], [12.5, 10.5], [-12.5, 10.5]];
const fort: P2[][] = [bulwark, rect(14, 10.2, 0, 15.6), rect(5.6, 5.6, -9.8, 17.9)];
function belem() {
  const warm = 0xcfc3a8, lime = 0xe0d6bf, shadow = 0x9d9078, port = 0x37332c;
  const p: Parts = [prism(grown(bulwark, 1.04), -3, 1.25, shadow, bulwark), prism(grown(bulwark, 1.017), 1.2, 1.44, lime),
    block(14, 25.4, 14, 0, 10.7, 13.7, warm), block(5.7, 5.24, 5.68, -9.8, 0.62, 17.9, warm),
    block(5.68, 4.7, 2.85, -9.8, 5.58, 19.3, warm), block(5.94, 0.3, 3.15, -9.8, 7.87, 19.3, lime)];
  for (const x of [-11.64, -10.17, -8.7]) p.push(block(0.29, 1.06, 0.14, x, 5.58, 20.73, port));
  for (const y of [1.29, 3.16, 6.87]) p.push(block(5.91, 0.23, 0.43, -9.8, y, 20.7, lime));
  const carving: Parts = [], wood: Parts = [];
  // The gun deck opens down to a courtyard, with an arcade under each side.
  const deck = shape(bulwark);
  deck.holes.push(shape(rect(6.25, 11.7, 0, -2.19)));
  p.push(plate(deck, 4.56, -7.8, warm).rotateX(pi / 2), prism(bulwark, 1.24, 3.24, warm), block(6.31, 0.12, 11.72, 0, 3.29, -2.19, 0x927962));
  for (const s of [-1, 1]) {
    p.push(block(0.47, 0.98, 12.32, s * 3.24, 8.27, -2.19, lime), block(6.68, 1, 0.44, 0, 8.26, -2.19 + s * 6.02, lime));
    for (const u of row(6, 1.94)) p.push(arch(0, 6.74, -0.15, 0.77, 0.21, 0.31, lime, 0.88).rotateY(pi / 2).translate(s * 2.96, 0, u - 2.19),
      block(0.098, 4.4, 1.65, s * 3.11, 5.52, u - 2.19, port));
    for (const u of row(7, 1.94)) p.push(dye(rod(0.23, 0.19, 3.45, s * 2.96, 3.3, u - 2.19), lime));
  }
  // Each merlon bears a flared cross of the Order of Christ.
  const tooth = join([block(1.28, 0.91, 0.57, 0, 0.42, 0, lime), prism(rect(1.35, 0.64), 0.86, 1.26, lime, rect(0.36, 0.33)),
    ...[0, pi / 2].map(a => plate(shape([[-0.17, 0.35], [0.17, 0.35], [0.065, 0], [0.17, -0.35], [-0.17, -0.35], [-0.065, 0]]), 0.044, -0.315, shadow)
      .rotateZ(a).translate(0, 0.47, a * 0.003))]);
  bulwark.forEach(([x, z], i) => {
    const [a, b] = bulwark[(i + 1) % 6], len = Math.hypot(a - x, b - z), turn = -Math.atan2(b - z, a - x);
    const side: Parts = [block(len, 0.66, 0.69, 0, 8.13, 0, lime)];
    for (const y of [6.87, 7.74]) side.push(block(len + 0.23, 0.24, 0.46, 0, y, 0, lime));
    for (const u of row(Math.round(len / 2.08), len / Math.round(len / 2.08))) side.push(tooth.clone().translate(u, 8.43, 0));
    if (i !== 4) for (const u of row(len > 20 ? 5 : i === 1 ? 3 : 2, len > 20 ? 4.35 : 3.25)) {
      side.push(block(1.74, 1.39, 0.15, u, 4.18, -0.02, shadow), block(1.44, 1.12, 0.16, u, 4.18, -0.07, port),
        disk(u, 4.04, -0.27, 0.21, 0.52, port), disk(u, 4.04, -0.51, 0.24, 0.12, 0x555247), disk(u, 4.04, -0.58, 0.15, 0.04, 0x171917),
        block(1.95, 0.2, 0.42, u, 3.46, -0.05, lime), block(1.98, 0.21, 0.36, u, 4.95, -0.07, lime));
    }
    p.push(join(side).rotateY(turn).translate((x + a) / 2, 0, (z + b) / 2));
  });
  // The watch boxes spring from a tapering corbel. Stone ribs meet under the finial.
  const turret: Parts = [lathe([[0.1, -3], [0.67, -2], [0.78, -1.23], [1.26, -0.49], [1.44, -0.3], [1.44, 0],
    [1.29, 0.16], [1.29, 3.49], [1.46, 3.64], [1.46, 3.87], [1.21, 4.02], [1.23, 4.46], [0.87, 5.11],
    [0.26, 5.61], [0.35, 5.93], [0, 6.55]], lime, 16)];
  for (let j = 0; j < 12; j++) {
    const a = j * tau / 12;
    turret.push(beam([0, 4.2, 1.23], [0, 5.21, 0.84], 0.087, pale).rotateY(a), beam([0, 5.2, 0.84], [0, 5.67, 0.24], 0.087, pale).rotateY(a));
    if (j % 3 === 0) turret.push(block(0.28, 0.83, 0.12, 0, 2.37, -1.26, port).rotateY(a),
      block(0.55, 0.12, 0.27, 0, 1.96, -1.28, warm).rotateY(a),
      arch(0, 2.72, -1.38, 0.15, 0.12, 0.21, warm, 0.17, 6).rotateY(a));
  }
  const boxTower = join(turret);
  for (const [x, z] of bulwark) carving.push(boxTower.clone().translate(x, 7.6, z));
  for (const x of [-7, 7]) for (const z of [6.7, 20.7]) carving.push(boxTower.clone().translate(x, 23.6, z));
  p.push(block(15.5, 0.57, 15.5, 0, 23.57, 13.7, lime), block(15.1, 0.83, 15.1, 0, 24.25, 13.7, warm),
    block(11.9, 5.24, 11.9, 0, 27.27, 13.7, warm), block(12.4, 0.34, 12.4, 0, 29.94, 13.7, lime));
  for (let j = 0; j < 4; j++) {
    const side: Parts = [];
    for (const y of [9.85, 10.14, 17.52]) side.push(beam([-7, y, -7], [7, y, -7], 0.16, lime));
    for (const x of row(7, 1.77)) side.push(tooth.clone().translate(x, 24.62, -7.23), tooth.clone().translate(x * 0.91, 30.06, -5.9),
      beam([x, 22.34, -6.87], [x, 23.28, -7.5], 0.23, lime, 0.38));
    if (j) {
      side.push(block(3.57, 0.37, 1.45, 0, 12.83, -7.61, lime), block(3.47, 0.74, 0.31, 0, 13.35, -8.12, warm),
        block(3.65, 0.21, 0.52, 0, 13.79, -8.12, lime), prism(rect(3.76, 1.61, 0, -7.61), 15.85, 16.94, lime, rect(3.5, 0.11, 0, -7)));
      for (const s of [-1, 1]) side.push(dye(rod(0.19, 0.15, 2.3, s * 1.42, 13.71, -8.16), lime), beam([s, 11.63, -6.89], [s, 12.71, -8.01], 0.18, lime, 0.28));
    }
    for (const [y, z] of [[19.1, -7], [26.41, -5.95], ...(j ? [[13, -7]] : [])]) {
      side.push(block(2.03, 2.46, 0.1, 0, y + 1.12, z, port), arch(0, y + 2.12, z - 0.24, 1, 0.21, 0.31, lime, 0.52),
        block(2.77, 0.26, 0.64, 0, y, z - 0.12, lime));
      for (const x of [-1.07, 0, 1.07]) side.push(block(0.19, 2.35, 0.28, x, y + 1.14, z - 0.09, lime));
    }
    p.push(join(side).rotateY(j * pi / 2).translate(0, 0, 13.7));
  }
  // The south loggia overlooks the gun deck.
  p.push(block(11.65, 0.36, 1.89, 0, 12.48, 5.98, lime), block(11.7, 0.38, 2, 0, 16.45, 5.94, lime),
    block(10.76, 3.89, 0.17, 0, 14.48, 6.67, port), block(11.4, 0.18, 0.54, 0, 13.46, 5.34, lime));
  for (const x of row(6, 2.12)) carving.push(dye(rod(0.23, 0.16, 2.7, x, 12.59, 5.38, 12), lime),
    beam([x, 11.3, 6.79], [x, 12.34, 5.46], 0.24, warm, 0.37));
  for (const x of row(5, 2.12)) carving.push(arch(x, 15.17, 5.11, 0.93, 0.24, 0.54, lime));
  for (const x of row(27, 0.42)) carving.push(dye(rod(0.12, 0.09, 0.85, x, 12.61, 5.32, 6), lime));
  for (const x of [-6.91, 6.91]) p.push(dye(rod(0.34, 0.34, 15.68, x, 7.72, 6.74, 10), lime));
  p.push(block(1.56, 2.05, 1.1, 0, 8.78, -19.95, lime), figure(lime, 1).scale(2.32, 2.43, 2.32).translate(0, 9.71, -19.95));
  // The north door is the one seen from the shore.
  for (const x of row(12, 0.188)) wood.push(block(0.015, 5.1, 0.04, x, 1.7, 20.8, port));
  for (const y of [0.61, 2.56, 3.91]) wood.push(block(2.36, 0.14, 0.09, 0, y, 20.84, port));
  for (const x of [-0.19, 0.19]) carving.push(dye(new THREE.TorusGeometry(0.11, 0.034, 5, 12).translate(x, 1.34, 20.88), shadow),
    disk(x, 1.44, 20.86, 0.07, 0.17, shadow));
  for (const x of [-1.69, 1.69]) carving.push(dye(rod(0.23, 0.2, 6.52, x, -2, 20.72, 10), pale));
  for (const y of [4.21, 4.53]) carving.push(arch(0, y, 20.65, 1.6, 0.19, 0.38, lime, 2.01));
  carving.push(disk(0, 7.53, 20.8, 1.05, 0.38, lime), disk(0, 7.53, 21.01, 0.85, 0.11, shadow));
  for (const a of [0, pi / 2]) carving.push(block(0.25, 1.46, 0.08, 0, 0, 0, lime).rotateZ(a).translate(0, 7.53, 21.1 + a * 0.01));
  wood.push(block(2.34, 5.1, 0.13, 0, 1.7, 20.73, 0x614732));
  carving.push(arch(0, 4.21, 20.58, 1.12, 0.4, 0.49, lime), disk(0, 4.19, 20.7, 1.13, 0.18, port));
  for (const x of [-1.31, 1.31]) p.push(block(0.41, 6.4, 0.54, x, 1.02, 20.78, lime));
  return group(made(p, 'ashlar'), made(carving, 'stone'), made(wood, 'wood'));
}

const ruaFeet = [-1, 1].flatMap(s => [rect(5.63, 6.1, s * 7.31, -5), rect(5.63, 4.65, s * 7.31, 5.77)]);
function augusta() {
  const lime = 0xded6c6, white = 0xebe5d6, shade = 0xbdb39e, p: Parts = [], statues: Parts = [], brass: Parts = [];
  // The arcades along the square pass right through the piers.
  const shaft = column(10.84, 0.66, white);
  for (const s of [-1, 1]) {
    const x = s * 7.31;
    for (const [z, d] of [[-4.02, 4.16], [5.8, 4.61]]) {
      p.push(block(5.63, 6.97, d, x, 1.485, z, lime), block(5.88, 3, d + 0.26, x, -0.5, z, shade),
        block(5.99, 0.32, d + 0.34, x, 1.12, z, white), block(5.9, 0.33, d + 0.31, x, 4.84, z, white));
    }
    p.push(vault(14.22, 2.72, 4.96, 9.58, 5.63, lime).rotateY(pi / 2).translate(x, 0, 0.78));
    for (const u of [5.66, 7.98, 10.07]) {
      const z = u < 9 ? -7.02 : -5.21;
      p.push(block(1.86, 5.6, 2.27, s * u, 0.8, z, lime), block(2.05, 0.41, 2.41, s * u, 3.56, z, white),
        block(2.03, 0.58, 2.45, s * u, 0.43, z, shade), shaft.clone().translate(s * u, 3.72, z));
    }
    for (const u of [5.37, 9.17]) {
      p.push(block(1.44, 16.45, 0.65, s * u, 6.22, 8.12, white));
      for (const [y, h, w] of [[0, 2.61, 1.73], [1.44, 0.29, 1.86], [4.83, 0.38, 1.75], [9.38, 0.36, 1.71], [14.19, 0.62, 1.88]])
        p.push(block(w, h, 0.89, s * u, y, 8.09, y < 1 ? shade : white));
    }
  }
  p.push(vault(20.25, 4.5, 9.56, 15, 14.2, lime).translate(0, 0, 1));
  for (const z of [-6.2, 8.16]) {
    p.push(arch(0, 9.56, z - 0.28, 4.49, 0.73, 0.56, shade), arch(0, 9.56, z - 0.34, 4.51, 0.21, 0.68, white),
      arch(0, 9.56, z - 0.39, 5.18, 0.15, 0.78, white));
    for (let i = -9; i <= 9; i++) p.push(block(0.043, 0.58, 0.61, 0, 4.91, 0, lime).rotateZ(i * pi / 19).translate(0, 9.56, z));
  }
  for (const z of row(7, 2.08)) p.push(arch(0, 9.56, z + 0.85, 4.37, 0.21, 0.31, white));
  for (const [y, h, w, d, c] of [[14.7, 0.52, 22.83, 17.07, white], [15.86, 1.89, 22.35, 16.73, lime], [16.92, 0.36, 23.1, 17.29, shade],
    [17.33, 0.54, 23.55, 17.88, white], [18.07, 1, 22.19, 16.38, lime], [18.63, 0.23, 22.36, 16.63, white],
    [21.26, 5.45, 12.35, 13.73, lime], [24.17, 0.46, 12.83, 14.06, white], [24.7, 0.61, 12.06, 13.55, lime]]) p.push(block(w, h, d, 0, y, 0.09, c));
  for (const x of row(35, 0.65)) for (const z of [-8.46, 8.59]) p.push(block(0.31, 0.34, 0.44, x, 16.66, z, white));

  // Recessed panels on the piers and a coffered soffit between the transverse ribs.
  for (const s of [-1, 1]) {
    for (const z of [-4.08, 5.81]) {
      p.push(block(0.11, 2.98, 2.78, 4.48 * s, 3.09, z, shade), block(0.12, 2.68, 2.5, 4.44 * s, 3.09, z, lime));
      for (const y of [1.58, 4.56, 8.22, 8.52, 9.32]) p.push(block(0.23, 0.14, 3.61, 4.51 * s, y, z, white));
    }
    for (const x of [4.51, 10.17]) p.push(arch(-0.78, 4.96, s * x - 0.13, 2.72, 0.33, 0.26, white).rotateY(pi / 2));
    for (let i = 0; i < 3; i++) p.push(block(0.53, 4.7, 0.48, s * (3.29 + i * 0.95), 21.32, 6.96, white));
    p.push(block(3.69, 0.58, 1, s * 4.44, 23.65, 6.89, white), block(3.69, 0.46, 0.91, s * 4.44, 19.06, 6.92, white));
  }
  for (const i of row(11, 1)) {
    const turn = i * pi / 11;
    p.push(block(0.095, 0.16, 14.22, 0, 4.48, 1, white).rotateZ(turn).translate(0, 9.56, 0));
    for (const z of row(6, 2.08)) p.push(dye(rod(0.22, 0.37, 0.16, 0, 4.36, 0.98 + z, 8).rotateZ(turn + pi / 22).translate(0, 9.56, 0), shade));
  }
  // The royal arms face the river. The clock faces up Rua Augusta.
  p.push(oval(0, 21.13, -6.96, 2.34, 2.57, 0.52, shade), oval(0, 21.13, -7.29, 2, 2.26, 0.48, white),
    dye(rod(1.16, 1.72, 0.89, 0, 23.19, -7, 12), white), disk(0, 21.31, 7.08, 2.94, 0.41, shade, 48), disk(0, 21.31, 7.29, 2.69, 0.23, 0xf4ead7, 48));
  // Roman hours are read from the street, on the north side.
  for (const [i, hour] of ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].entries()) {
    const marks: Parts = [];
    row(hour.length, 0.29).forEach((x, j) => {
      const letter = hour[j];
      if (letter === 'I') marks.push(block(0.072, 0.52, 0.06, x, 2.22, 0, dark));
      else for (const s of [-1, 1]) marks.push(beam([x + s * 0.12, 2.48, 0], [x - s * (letter === 'V' ? 0 : 0.12), 1.96, 0], 0.04, dark));
      for (const y of [1.97, 2.47]) marks.push(block(0.23, 0.04, 0.06, x, y, 0, dark));
    });
    brass.push(join(marks).rotateZ(-i * pi / 6).translate(0, 21.31, 7.43));
  }
  for (const r of [1.86, 2.68, 2.89]) p.push(dye(new THREE.TorusGeometry(r, 0.076, 6, 52).translate(0, 21.31, r > 2.8 ? 7.29 : 7.42), r < 2 ? shade : white));
  for (let i = 0; i < 60; i++) brass.push(block(0.053, 0.11, 0.07, 0, 2.57, 0, dark).rotateZ(i * pi / 30).translate(0, 21.31, 7.43));
  brass.push(disk(0, 21.31, 7.5, 0.2, 0.28, dark));
  const hands = [2.44, 1.86].map((h, i) => {
    const hand = made([block(0.13, h, 0.075, 0, h / 2, 0, dark), oval(0, h * 0.7, 0, 0.14, 0.24, 0.06, dark)], 'copper');
    hand.position.set(0, 21.31, 7.59 - i * 0.09);
    return hand;
  });
  const shield = shape([[-1, 0.99], [1, 0.99], [1, -0.31], [0.82, -0.75], [0.48, -1.01], [0, -1.14], [-0.48, -1.01], [-0.82, -0.75], [-1, -0.31]]);
  p.push(plate(shield, 0.18, -0.09, shade).scale(1.76, 1.78, 1).translate(0, 21.18, -7.66),
    plate(shield, 0.19, -0.09, white).scale(1.26, 1.29, 1).translate(0, 21.14, -7.73));
  for (const [x, y] of [[0, 0], [0, 0.79], [0, -0.79], [0.8, 0], [-0.8, 0]]) {
    p.push(plate(shield, 0.11, -7.92, shade).scale(0.28, 0.31, 1).translate(x, 21.15 + y, 0));
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.push(disk(x + a * 0.135, 21.15 + y + b * 0.15, -7.931, 0.053, 0.07, white, 6));
    p.push(disk(x, 21.15 + y, -7.931, 0.064, 0.07, white, 6));
  }
  // Seven little castles along the edge of the shield.
  for (const [x, y] of [[0, 22.69], [-1.42, 22.65], [1.42, 22.65], [-1.51, 21.27], [1.51, 21.27], [-0.98, 19.86], [0.98, 19.86]]) {
    p.push(block(0.37, 0.21, 0.17, x, y - 0.09, -7.78, white));
    for (const a of [-0.14, 0, 0.14]) p.push(block(0.09, a ? 0.19 : 0.27, 0.15, x + a, y + 0.06, -7.78, white));
  }
  for (const s of [-1, 1]) {
    for (const x of [6.62, 9.14]) {
      p.push(block(2.09, 0.41, 2.1, s * x, 18.89, -6.93, white));
      statues.push(figure(white, s * x).scale(4.05, 4.36, 4.3).rotateY(-s * 0.43).translate(s * x, 19, -6.92));
    }
    for (let i = 0; i < 6; i++) statues.push(beam([s * 1.62, 19.2, -6.94], [s * (2.74 + i * 0.53), 23.79 - i * 0.46, -6.92], 0.31, white, 0.12));
    statues.push(figure(white, s).scale(4.35, 3.53, 4).rotateY(s * 0.8).translate(s * 3.25, 25, -2.13),
      beam([0, 29.35, -2.3], [s * 3.17, 29.04, -2.33], 0.38, white, 0.22),
      dye(new THREE.TorusGeometry(0.63, 0.13, 6, 16).rotateX(pi / 2).translate(s * 3.31, 28.96, -2.31), white));
  }
  statues.push(figure(white, 2, false).scale(5.47, 5.94, 5.1).translate(0, 25, -2.1));
  // The recumbent river gods flank the royal arms.
  for (const s of [-1, 1]) {
    statues.push(oval(s * 4.1, 19.2, -7.24, 1.91, 0.58, 0.54, white), beam([s * 3.22, 19.15, -7.36], [s * 4.38, 20.41, -7.34], 0.42, white, 0.61),
      oval(s * 4.43, 21.14, -7.4, 0.38, 0.49, 0.4, white), beam([s * 4.56, 20.47, -7.44], [s * 5.23, 19.16, -7.54], 0.21, white, 0.17));
    for (let j = 0; j < 4; j++) statues.push(beam([s * (3.2 + j * 0.16), 20, -7.03], [s * (4.05 + j * 0.33), 23.57 - j * 0.39, -7.14], 0.12, white, 0.36));
  }
  return group(...hands, made(p, 'ashlar'), made(statues, 'stone'), made(brass, 'copper'),
    inscription(['VIRTVTIBVS MAIORVM VT SIT OMNIBVS DOCVMENTO', 'P.P.D.'], 18.41, 1.43, 15.84, -8.3, '#7b5933'));
}

function lisbonClock(o: THREE.Object3D, _time: number, night: number) {
  flood(o, night, 0xffe5bf, 0.85, 38);
  const minute = Math.floor(Date.now() / 60000);
  if (o.userData.minute === minute) return;
  o.userData.minute = minute;
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', minute: '2-digit' }).format().split(':').map(Number);
  o.children[0].rotation.z = -m * tau / 60;
  o.children[1].rotation.z = -(h + m / 60) * tau / 12;
}

export const SPAIN: Landmark[] = [
  { name: 'Sagrada Família', lat: 41.403588, lon: 2.17435, look: 45, clear: 57, body: [temple, porch, rect(20, 20, -43, 30), rect(16.5, 8, -24.75, 36), rect(29.5, 8, 31.25, 36)], build: sagrada,
    move(o, _, n) { flood(o, n, 0xffe5b9, 1.1, 94); shine(o, n, 1.65); } },
  { name: 'Arc de Triomf', lat: 41.39104, lon: 2.180645, look: 315, clear: 14, body: brickFeet, build: triomf,
    move(o, _, n) { flood(o, n, 0xffdfaf, 1.3, 35); } },
  { name: 'Torre Glòries', lat: 41.403516, lon: 2.189519, look: 250.6, clear: 22, body: [ngon(19.42, 24).map(([x, z]): P2 => [x * 0.966, z])], build: glories,
    move(o, _, n) { flood(o.children[0], n, 0xffffff, 2.1, 450); flood(o.children[3], n, 0xfffaff, 2.29, 500); shine(o, n, 2.3); } },
  { name: 'Puerta de Alcalá', lat: 40.419985, lon: -3.688727, look: 80.1, clear: 21,
    body: gatePiers.flatMap(([a, b, d]) => [-1, 1].map(s => rect(b - a + 0.24, d + 2, s * (a + b) / 2))), build: alcala,
    move(o, _, n) { flood(o, n, 0xffedd9, 0.92, 32); } },
  { name: 'Metropolis Building', lat: 40.418795, lon: -3.69748, look: 80, clear: 21, body: [corner], build: metropolis,
    move(o, _, n) { flood(o, n, 0xffe6c1, 1.25, 55); } },
  { name: 'Belém Tower', lat: 38.691601, lon: -9.215926, look: 189.5, clear: 28, body: fort, build: belem,
    move(o, _, n) { flood(o, n, 0xffe8c9, 0.91, 44); } },
  { name: 'Arco da Rua Augusta', lat: 38.708435, lon: -9.136814, look: 162.5, clear: 13, body: ruaFeet, build: augusta,
    move: lisbonClock },
];
