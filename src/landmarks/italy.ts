import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, dye, Facade, flood, group, join, lathe, made, ngon, type P2, type Parts, plate, prism, rect, rod } from './kit';

const pi = Math.PI, tau = 2 * pi, sides = [-1, 1];
const ivory = 0xe4dece, lime = 0xd2c4aa, shadow = 0x393437, gold = 0xffcd63, bronze = 0x50665d;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c = ivory) => dye(box(w, h, d, x, y, z), c);
const shape = (p: P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const row = (n: number, step: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * step);
const disc = (x: number, y: number, z: number, r: number, c: number, n = 24) => dye(new THREE.CircleGeometry(r, n).rotateY(pi).translate(x, y, z), c);
const roundel = (x: number, y: number, z: number, r: number, c: number, d: number, n = 24) =>
  dye(rod(r, r, d, 0, 0, 0, n).rotateX(pi / 2).translate(x, y, z), c);
const ball = (x: number, y: number, z: number, r: number, c: number) => dye(new THREE.SphereGeometry(r, 10, 7).translate(x, y, z), c);
const lit = (power: number, reach: number): Landmark['move'] => (o, _, night) => flood(o, night, 0xffe5bf, power, reach);

function around(p: Parts, part: THREE.BufferGeometry, n: number, r: number, x = 0, z = 0, offset = 0) {
  const bay = part.translate(0, 0, -r);
  for (let i = 0; i < n; i++) p.push(bay.clone().rotateY((i + offset) * tau / n).translate(x, 0, z));
}

function inscription(text: string, w: number, h: number, y: number, z: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#20150d'; ctx.textAlign = 'center'; ctx.font = '88px Georgia, serif';
  ctx.fillText(text, 1024, 79, 2030);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }));
  m.rotation.y = pi; m.position.set(0, y, z);
  return m;
}

// The outline can also be followed backwards to cut the middle out of a stone surround.
function arch(w: number, h: number, pointed = false, steps = 10): P2[] {
  const r = w / 2, base = h - (pointed ? w * 0.88 : r), points: P2[] = [[-r, 0]];
  for (let i = 0; i <= steps; i++) {
    const a = pi * i / steps;
    points.push([-r * Math.cos(a), base + (h - base) * Math.sin(a) * (pointed ? 1 - 0.4 * Math.abs(Math.cos(a)) : 1)]);
  }
  return [...points, [r, 0]];
}
function surround(w: number, h: number, t: number, d: number, c: number, point = false, n = 10) {
  return plate(shape([...arch(w + 2 * t, h + t, point, n), ...arch(w, h, point, n).reverse()]), d, -d, c);
}
function pediment(w: number, rise: number, d: number, c = lime) {
  const parts = [plate(shape([[-w / 2, 0], [0, rise], [w / 2, 0]]), d, -d, c), block(w * 1.04, w / 52, d * 1.2, 0, 0, -d / 2)];
  for (const s of sides) parts.push(block(Math.hypot(w / 2, rise) + w / 52, w / 52, d * 1.28, 0, 0, 0).rotateZ(-s * Math.atan2(rise * 2, w)).translate(s * w / 4, rise / 2, -d / 2));
  return join(parts);
}
function cross(p: Parts, x: number, y: number, z: number, h: number) {
  p.push(block(h / 13, h, h / 13, x, y + h / 2, z, gold), block(h * 0.59, h / 12, h / 12, x, y + h * 0.7, z, gold));
}
function figure(c: number, pose = 0) {
  // Folds widen to the hem. The mantle crosses from the raised shoulder to the opposite hip.
  const hem = ngon(0.172, 16).map(([x, z], i): P2 => i % 2 ? [x, z] : [x * 0.74, z * 0.74]);
  const p = [prism(hem, 0, 0.57, c, hem.map(([x, z]): P2 => [0.62 * x + pose * 0.016, 0.71 * z])),
    dye(bar([0.016 * pose, 0.49, 0], [0, 0.82, 0], 0.113, 0.142, 7), c),
    dye(bar([0.115 * pose, 0.79, -0.064], [-0.102 * pose, 0.44, -0.073], 0.068, 0.041, 6), c),
    dye(new THREE.SphereGeometry(0.086, 7, 5).scale(1, 1.25, 1.12).translate(-0.016 * pose, 0.912, -0.022), c)];
  for (const s of sides) {
    const elbow = [s * (pose ? 0.195 : 0.27), pose ? 0.64 + pose * s * 0.112 : 0.73, -0.081] as const;
    p.push(dye(bar([s * 0.103, 0.77, 0], [...elbow], 0.078, 0.059, 6), c),
      dye(bar([...elbow], [s * (pose ? 0.227 : 0.414), 0.74 + pose * s * 0.19, -0.126], 0.059, 0.041, 6), c));
  }
  return join(p);
}
function column(r: number, h: number, c = lime, n = 12) {
  const p = [block(2.9 * r, r * 0.4, 2.9 * r, 0, 0.2 * r, 0),
  lathe([[1.28 * r, 0.4 * r], [1.28 * r, 0.65 * r], [r, r], [0.86 * r, h - 2.1 * r], [r, h - 2 * r], [0.95 * r, h - 1.75 * r], [1.36 * r, h - 0.35 * r]], c, n),
  block(2.85 * r, 0.38 * r, 2.85 * r, 0, h - 0.19 * r, 0)];
  around(p, dye(rod(0.12 * r, 0.34 * r, r, 0, h - 1.54 * r, 0, 5), ivory), 8, 1.05 * r);
  return join(p);
}

const basilica: P2[] = [[-57, -111], [57, -111], [57, -93], [38, -93], [38, -23], [52, -23], [52, -1], [57, 1], [57, 7], [64, 11],
[74, 18], [78, 28], [74, 38], [65, 45], [56, 51], [55, 85], [33, 85], [22, 94], [15, 103], [7, 108], [-7, 108], [-15, 103], [-22, 94], [-33, 85],
[-55, 85], [-56, 51], [-65, 45], [-74, 38], [-78, 28], [-74, 18], [-64, 11], [-57, 7], [-57, 1], [-52, -1], [-52, -23], [-38, -23], [-38, -93], [-57, -93]];

/** The sixteen buttresses carry pairs of columns. Each rib continues over the lead dome. */
function sanPietro() {
  const p: Parts = [], lead: Parts = [], gilt: Parts = [], walls = new Facade(), grey = 0x79838a;
  const hall = { style: 'hall', colour: lime, bay: 10, floor: 15, above: true } as const;
  const apse = (x: number, z: number) => ngon(18.8, 24, 0, x, z);
  for (const [x, z] of [[0, 89], [-59, 28], [59, 28]]) {
    const plan = apse(x, z);
    walls.ring(plan, 3, 41.5, hall);
    p.push(prism(plan, -2, 3, lime), prism(plan, 41.5, 46, lime));
    lead.push(prism(ngon(19, 24, 0, x, z), 46, 53, grey, ngon(4, 24, 0, x, z)));
    around(p, join([block(1.65, 35, 1.3, 0, 20, 0), block(2.5, 2.1, 2, 0, 38, 0)]), 12, 18.9, x, z);
  }
  for (const [w, d, z, h] of [[76, 100, -45, 36], [107, 106, 31, 42], [38, 176, -3, 51], [121, 32, 28, 50]]) {
    const plan = rect(w, d, 0, z);
    walls.ring(plan, 2, h - 2, hall);
    p.push(prism(plan, -2, 2, lime), block(w + 1.6, 1, d + 1.6, 0, h - 2, z), block(w, 2, d, 0, h - 1, z, lime), block(w + 1, 1.1, d + 1, 0, h, z));
    lead.push(prism(rect(w + 0.6, d + 0.6, 0, z), h + 0.55, h + 7, grey, rect(w > d ? w - 12 : 1, w > d ? 1 : d - 12, 0, z)));
    for (const s of sides) for (const u of row(Math.round(d / 10) + 1, 10)) p.push(block(1.2, h - 5, 2, s * w / 2, (h - 3) / 2, z + u * 0.97));
  }
  // Two smaller cupolas above the chapels and the low domes behind them.
  for (const s of sides) for (const [x, z, h, r] of [[35, -8, 66, 9.7], [35, 65, 54, 9.2], [28, -63, 42, 8], [28, -37, 42, 8]]) {
    const y = h - r, a = s * x;
    p.push(lathe([[r, Math.min(34, y - 3)], [r, y - 1], [r + 0.6, y - 1], [r + 0.6, y], [r, y]], lime, 24).translate(a, 0, z));
    lead.push(lathe([[r, y], [r * 0.9, y + r * 0.43], [r * 0.65, y + r * 0.8], [r * 0.25, h], [0, h]], grey, 24).translate(a, 0, z));
    if (h > 60) {
      const seam: Parts = [];
      for (const [low, high, from, to] of [[0, 0.43, 1, 0.9], [0.43, 0.8, 0.9, 0.65], [0.8, 1, 0.65, 0.25]]) {
        seam.push(dye(bar([0, y + low * r, -from * r], [0, y + high * r, -to * r], 0.22, 0.19, 6), 0xafb5b5));
      }
      around(lead, join(seam), 10, 0, a, z);
      around(p, join([block(1.5, 11, 1, 0, 49, 0), block(2, 7, 0.9, 3.4, 49, 0.55, shadow)]), 10, r, a, z);
      p.push(dye(rod(2, 1.5, 4, a, h - 0.3, z, 12), ivory), ball(a, h + 3.6, z, 1.65, grey));
      cross(gilt, a, h + 5, z, 2);
    }
  }
  const drum: Parts = [lathe([[30, 41], [30, 55], [32, 56], [32, 59], [25, 59], [25, 74], [28, 75], [28, 77], [24, 77], [24, 81], [25, 81], [25, 82], [24.3, 82]], lime, 64)];
  const pair: Parts = [block(5, 16, 5, 0, 66.5, -1, lime), block(6.2, 1.2, 7.5, 0, 75.6, -1.6), block(4, 5, 3, 0, 79, -0.4)];
  for (const s of sides) pair.push(dye(rod(0.95, 0.82, 14, s * 1.48, 59, -4, 10), ivory), block(2.35, 1.6, 2.35, s * 1.48, 73.3, -4));
  around(drum, join(pair), 16, 24.3);
  around(drum, join([block(4.2, 9.6, 0.6, 0, 65.4, 0, shadow), block(0.23, 9.8, 0.8, 0, 65.4, 0), pediment(6.3, 1.7, 1.3).translate(0, 70.5, 0)]), 16, 24.94, 0, 0, 0.5);
  const profile: P2[] = [[24.4, 82], [24, 86], [23, 91], [21.2, 96], [18.4, 101], [15.2, 105], [11.3, 109], [6.3, 112.5]];
  lead.push(lathe(profile, grey, 64).translate(0, 0, 28));
  const rib: Parts = [];
  for (let i = 1; i < profile.length; i++) {
    const [r, y] = profile[i - 1], [t, h] = profile[i];
    rib.push(block(1.07, Math.hypot(t - r, h - y) + 0.24, 1.2, 0, 0, 0, 0xb4b5ad).rotateX(Math.atan2(r - t, h - y)).translate(0, (y + h) / 2, -(t + r) / 2));
  }
  around(drum, join(rib), 16, 0);
  for (const [r, y, w] of [[23.7, 89, 2.4], [20, 99, 1.5], [14.1, 106.5, 1]]) around(drum, join([block(w + 0.7, w + 0.8, 1.5, 0, 0, 0), block(w, w, 0.4, 0, 0, -0.7, shadow)]).rotateX(0.48).translate(0, y, 0), 16, r, 0, 0, 0.5);
  drum.push(lathe([[6.3, 112], [7.1, 113], [7.1, 114], [4.7, 114], [4.7, 121], [6.1, 121], [6, 123], [4.6, 124], [2.4, 127], [1.3, 129], [0, 129]], ivory, 32));
  around(drum, join([block(1.4, 7, 1.25, 0, 117.5, 0), block(1.1, 5.5, 0.6, 1.9, 117.5, 0.75, shadow)]), 16, 5.1);
  p.push(join(drum).translate(0, 0, 28));
  gilt.push(ball(0, 129.7, 28, 1.65, gold)); cross(gilt, 0, 131, 28, 5.5);

  // Maderno's front. The loggia stands above five deep entrance arches.
  p.push(block(114, 45, 15, 0, 20.5, -100.5, lime), block(114, 1.6, 12, 0, 43.7, -99, lime));
  for (const [y, h, d, c] of [[0.2, 4.4, 19, ivory], [15, 0.6, 17, ivory], [29.6, 1, 19, ivory], [31.8, 3.6, 18, lime], [34, 1, 20, ivory], [43, 1, 18, ivory], [44.9, 1, 17.5, ivory]]) p.push(block(115, h, d, 0, y, -101, c));
  const shaft = column(1.46, 26.7);
  for (const u of [7.6, 18.8, 30.3, 42, 54]) for (const s of sides) {
    const x = u * s;
    p.push(block(4.8, 5, 4.6, x, 0.5, -109), shaft.clone().translate(x, 2.95, -109), block(3.5, 9, 2.8, x, 38.7, -108.4));
  }
  for (const x of row(91, 1.19)) p.push(block(0.62, 0.57, 0.97, x, 33.33, -110.18));
  for (const x of row(5, 12.5)) {
    const w = x ? 7.2 : 9;
    p.push(plate(shape(arch(w, 11.7)), 0.5, -108.4, shadow).translate(x, 2.3, 0), surround(w, 11.7, 0.56, 1.1, ivory).translate(x, 2.3, -108),
      block(6.5, 10, 0.8, x, 21, -108, ivory), block(5.2, 9.5, 0.5, x, 21, -108.4, shadow), pediment(8.2, 2, 2).translate(x, 26.3, -108),
      block(8.2, 0.9, 3, x, 16, -109), block(8, 0.37, 2.8, x, 17.6, -109));
    for (const u of row(15, 0.53)) p.push(block(0.23, 1.5, 0.3, x + u, 17, -110.2));
    for (const a of row(13, pi / 13)) {
      p.push(block(0.63, 0.85, 0.46, 0, w / 2 + 0.51, 0, lime).rotateZ(a).translate(x, 14 - w / 2, -109));
    }
    for (const a of row(11, pi / 12)) p.push(block(0.09, w / 2, 0.19, 0, w / 4, 0, 0x928068).rotateZ(a).translate(x, 14 - w / 2, -108.53));
    const spring = 14 - w / 2;
    p.push(block(w, 0.16, 0.28, x, spring, -108.56, 0xa09072));
    for (const u of row(19, (w - 0.3) / 18)) p.push(block(0.074, spring - 2.3, 0.22, x + u, (spring + 2.3) / 2, -108.5, 0x776758));
    for (const y of [2.6, 3.6, 6.8, 8.4, 9.2]) p.push(block(w, 0.14, 0.24, x, y, -108.6, 0xa09072));
    for (const y of [20, 23]) p.push(block(5.2, 0.16, 0.45, x, y, -108.6, lime));
    p.push(block(0.18, 9.4, 0.5, x, 21, -108.6, lime));
    for (const s of sides) p.push(block(0.65, 9.7, 1.24, x + s * 3, 21, -108.8), block(0.35, 12, 0.65, x + s * (w / 2 + 0.7), 8, -108.35, lime));
  }
  p.push(pediment(43, 7, 3.4).translate(0, 34.5, -108));
  // The papal keys and tiara in the pediment.
  for (const s of sides) {
    p.push(block(0.35, 5.8, 0.31, 0, 0, 0).rotateZ(s * 1.07).translate(0, 36.94, -111.49),
      disc(s * 2.55, 35.72, -111.69, 0.71, ivory), disc(s * 2.55, 35.72, -111.73, 0.42, 0xb4a589),
      block(0.62, 0.87, 0.46, 2.25 * s, 38, -111.49));
  }
  p.push(dye(rod(1.15, 0.52, 1.87, 0, 37.6, -111.35, 12), ivory));
  // The attic balusters stand clear of the wall.
  for (const x of row(71, 1.19)) p.push(block(0.39, 1.72, 0.41, x, 44.03, -109.43));
  for (const x of [-48, -36, 36, 48]) {
    p.push(block(5.5, 10, 0.5, x, 7, -108, shadow), block(6, 1, 1.4, x, 12, -108.6), block(4.6, 7, 0.5, x, 21, -108, shadow), pediment(6.5, 1.8, 1.3).translate(x, 25, -108));
    for (const y of [5, 9, 21]) p.push(block(4.6, 0.15, 0.4, x, y, -108.38, lime));
    for (const u of sides) p.push(block(0.2, 7, 0.42, x + u * 0.82, 21, -108.42, lime), block(0.18, 9.8, 0.4, x + u * 1.3, 7, -108.43, bronze));
  }
  for (const x of row(13, 6.7)) {
    p.push(block(2.6, 2, 2.6, x, 45, -108.6), figure(ivory, Math.sign(x)).scale(5.6, 5.6, 5.6).translate(x, 46, -108.6));
  }
  for (const s of sides) for (const u of [24.5, 36.15, 47.5]) {
    const x = u * s;
    p.push(block(5.5, 5, 0.85, x, 38.2, -108.18), block(4.4, 4.2, 0.6, x, 38.2, -108.49, shadow),
      block(6, 0.54, 1.6, x, 40.9, -108.49), block(5.6, 0.5, 1.3, x, 35.85, -108.46));
    for (const t of sides) p.push(block(0.14, 4.2, 0.25, x + t * 0.73, 38.2, -108.85));
    p.push(block(4.4, 0.14, 0.26, x, 38.4, -108.86));
  }
  for (const s of sides) {
    const x = 49.5 * s;
    p.push(block(12, 3, 6, x, 45, -107), ball(x, 47, -107, 4.1, lime), dye(rod(3.56, 3.56, 2, 0, 0, 0, 32).rotateX(pi / 2).translate(x, 47, -111.15), ivory), roundel(x, 47, -111.24, 3.45, 0x384348, 0.18, 32), roundel(x, 47, -111.36, 2.46, ivory, 0.15, 32));
    for (const u of row(12, tau / 12)) gilt.push(block(0.28, 0.62, 0.36, 0, 2.92, 0, gold).rotateZ(u).translate(x, 47, -111.4));
    for (const u of [-1.1, 0.7]) p.push(block(0.16, 2, 0.32, 0, 0.85, 0, shadow).rotateZ(u).translate(x, 47, -111.45));
  }
  return group(walls.mesh(), made(p, 'stone'), made(lead, 'copper'), made(gilt, 'gold'), inscription('IN HONOREM PRINCIPIS APOST · PAVLVS V BVRGHESIVS ROMANVS PONT MAX AN MDCXII PONT VII', 94, 1.95, 31.9, -110.08));
}

function steps() {
  const p: Parts = [];
  for (let i = 0; i < 14; i++) p.push(block(90, 2.16 + i * 0.16, 17.8 - i, 0, -0.92 + i * 0.08, i / 2 + 0.9, i % 2 ? 0xd4c7b5 : 0xc6b7a1));
  for (const s of sides) p.push(block(5, 5.8, 6, 46 * s, 0.9, -5), block(5.6, 0.65, 6.4, 46 * s, 4, -5, lime), figure(ivory, s).scale(5.6, 5.6, 5.6).translate(46 * s, 4.3, -5), block(6, 0.6, 7, 46 * s, 0.5, -5), block(4, 2.1, 0.25, 46 * s, 2.24, -7.92, 0xaba08c));
  for (const s of sides) p.push(plate(shape([[-8, -2], [8, -2], [8, 0.58], [-8, 2.84]]), 1.45, s * 43.9 - 0.72, ivory).rotateY(pi / 2));
  for (const s of sides) {
    const x = s * 46;
    p.push(block(5.82, 0.29, 6.73, x, 0.92, -5), block(5.48, 0.19, 6.45, x, 3.55, -5));
    for (const t of sides) p.push(block(0.34, 2.56, 0.28, x + t * 2.2, 2.21, -8.06));
    p.push(block(4.5, 2.54, 0.2, x, 2.24, -8.01, ivory), block(3.93, 2, 0.24, x, 2.24, -8.06, lime));
    // Paul carries a sword and Peter the keys.
    if (s < 0) p.push(block(0.16, 3.18, 0.17, x + 1.26, 6, -5.7), block(1.12, 0.19, 0.17, x + 1.26, 7.45, -5.7));
    else for (const t of sides) p.push(block(0.14, 1.72, 0.16, x - 1.22 + t * 0.25, 6.81, -5.72), ball(x - 1.22 + t * 0.25, 7.39, -5.72, 0.26, ivory));
  }
  return made(p.map(g => g.translate(-1.78, 0, 0)), 'ashlar');
}

// The map draws the two curved roofs but drops every column below them.
const arcPoint = (s: number, r: number, a: number): P2 => [s * (28 + r * Math.cos(a)), r * Math.sin(a)];
const colonnade = sides.flatMap(s => [70.8, 76.1, 81.4, 86.7].flatMap(r => row(36, 2.43 / 35).map(a => arcPoint(s, r, a))));
function obelisk() {
  const p: Parts = [], metal: Parts = [];
  for (const [w, y, h] of [[10.8, -2, 2.3], [9.8, 0.3, 0.33], [8.8, 0.63, 0.35], [7.8, 0.98, 0.34], [6, 1.32, 1], [5.4, 2.32, 0.4], [4.8, 2.72, 4.2], [5.4, 6.92, 0.6], [4.7, 7.52, 0.48]]) p.push(block(w, h, w, 0, y + h / 2, 0, lime));
  for (const a of sides) for (const b of sides) metal.push(block(0.86, 0.94, 1.24, a * 1.17, 8.45, b * 1.17, bronze), ball(1.48 * a, 8.5, 1.48 * b, 0.4, bronze));
  p.push(prism(rect(3.1, 3.1), 8.88, 32.45, 0xb08068, rect(1.93, 1.93)), prism(rect(1.93, 1.93), 32.45, 34.38, 0xa9755f, rect(0.25, 0.25)));
  metal.push(ball(0, 34.4, 0, 0.46, bronze), dye(rod(0.34, 0.21, 1.6, 0, 34.5, 0), bronze), ball(0, 36.2, 0, 0.54, gold));
  around(p, join([block(3.6, 3.5, 0.26, 0, 4.7, 0), block(3.23, 3.18, 0.13, 0, 4.7, -0.15, 0xb8a082)]), 4, 2.41);
  for (const s of sides) for (const t of sides) {
    p.push(dye(rod(0.35, 0.24, 1.8, 4.5 * s, 0.45, 4.5 * t), lime), ball(4.5 * s, 2.35, 4.5 * t, 0.35, ivory));
  }
  cross(metal, 0, 36.4, 0, 3.6);
  const pillar = join([lathe([[0.85, -2], [0.85, 0.68], [0.8, 1], [0.72, 1.18], [0.61, 13.7], [0.74, 13.76], [0.96, 14.2]], lime, 7), block(1.96, 0.65, 1.96, 0, 14.5, 0)]);
  for (const [x, z] of colonnade) {
    const a = Math.atan2(z, Math.abs(x) - 28);
    p.push(pillar.clone().rotateY(-a * Math.sign(x)).translate(x, 0, z));
  }
  for (const s of sides) {
    const arc = (r: number) => row(37, 2.5 / 36).map(a => arcPoint(s, r, a));
    for (const [y, h, t, c] of [[14.72, 1.8, 0, lime], [16.52, 0.72, 0.55, ivory], [17.24, 0.95, -0.12, lime]]) {
      p.push(prism([...arc(69.1 - t), ...arc(88.5 + t).reverse()], y, y + h, c));
    }
    // Temple fronts mark the ends and the centre of each arm.
    for (const a of [-1.24, 0, 1.24]) {
      const [x, z] = arcPoint(s, a ? 78.8 : 88.35, a);
      const turn = a ? (a < 0 ? 1.24 : pi - 1.24) * s : -s * pi / 2;
      const front = join([block(20.6, 3.4, 2.3, 0, 16.44, 0, lime), pediment(21, 3.05, 2.3).translate(0, 18.06, 1)]);
      p.push(front.rotateY(turn).translate(x, 0, z));
    }
    for (const a of row(36, 2.43 / 35)) {
      const [x, z] = arcPoint(s, 70.8, a);
      p.push(block(1.54, 0.6, 1.54, x, 18.45, z), block(1.07, 0.42, 0.51, x, 20.54, z), dye(rod(0.57, 0.36, 2.5, x, 18.72, z, 5), ivory), dye(rod(0.32, 0.23, 0.56, x, 21.2, z, 5), ivory));
    }
  }
  // Keep the post office outside the clearance by centring it nine metres west.
  for (const g of [...p, ...metal]) g.translate(0, 0, -9);
  return group(made(p, 'stone'), made(metal, 'copper'));
}

const shaftPositions = row(8, 4.75).flatMap((x, i) => (i === 0 || i === 2 || i === 5 || i === 7 ? [-40, -35.25, -30.5] : [-40]).map((z): P2 => [x, z]));

/** The big brick cylinder is nearly six metres thick. The concrete steps give way to lead at the oculus. */
function pantheon() {
  const brick: Parts = [], p: Parts = [], roof: Parts = [], wood: Parts = [], copper: Parts = [];
  const clay = 0xb48263, edge = 0x966047, z = 8.44;
  brick.push(lathe([[28.65, -2], [28.65, 28.36], [25.6, 28.4], [25.6, 29.52], [21.5, 29.52], [21.5, 0], [0, 0]], clay, 96).translate(0, 0, z));
  for (const [y, h, r] of [[-2, 3, 29], [10.5, 0.46, 28.95], [20.4, 0.5, 29], [27.7, 0.48, 29], [28.18, 0.6, 29.35]]) {
    p.push(lathe([[28.5, y], [r, y], [r, y + h], [28.5, y + h]], lime, 96).translate(0, 0, z));
  }
  // The relieving arches are set into the curve of the brickwork.
  for (const [n, y, w, h] of [[16, 11, 9.6, 8.9], [24, 21.1, 6, 5.7], [24, 0.9, 6.6, 8.7]]) {
    const band = surround(w, h, 0.46, 0.24, edge, false, 12);
    const pos = band.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + 28.65 - Math.sqrt(28.65 ** 2 - pos.getX(i) ** 2) - 0.04);
    band.computeVertexNormals();
    around(brick, band.translate(0, y, 0), n, 28.65, 0, z, 0.5);
  }
  const shell: P2[] = [[26.6, 28.7]];
  for (let i = 0; i < 7; i++) shell.push([26.6 - 1.45 * i, 29.88 + 1.06 * i], [25.15 - 1.45 * i, 29.88 + 1.06 * i]);
  shell.push([14.6, 37.6], [12.4, 39.6], [10, 41.2], [7.6, 42.4], [4.7, 43.3], [4.45, 43.65], [4.45, 42.7], [9, 41], [14, 38], [18, 33], [21.55, 28.34]);
  roof.push(lathe(shell, 0x88837b, 96).translate(0, 0, z));
  copper.push(lathe([[4.8, 43.3], [4.85, 43.8], [4.32, 43.8], [4.32, 42.7]], bronze, 64).translate(0, 0, z));
  brick.push(block(48.5, 19.8, 17.8, 0, 7.9, 32.5, clay), block(36.2, 30.3, 13, 0, 13.15, -18.5, clay));
  for (const y of [10.8, 17.8]) p.push(block(49, 0.42, 18, 0, y, 32.6, lime));
  for (const x of row(9, 5.28)) {
    brick.push(surround(4, 11, 0.5, 0.54, edge).rotateY(pi).translate(x, 0, 41.3), block(1.3, 17.6, 1, x + 2, 8.7, 41, clay));
  }
  for (const y of [20.7, 28.32]) p.push(block(37, 0.55, 13.8, 0, y, -18.5));
  brick.push(pediment(35.8, 6.4, 0.5, clay).translate(0, 21.6, -25));
  // A deep three-aisled porch. Only the outside eight columns are grey granite.
  p.push(block(36.7, 2.2, 20.1, 0, -0.9, -31.8, 0xb3a28a));
  const grey = column(0.756, 14.14, 0x938c81, 20), pink = column(0.756, 14.14, 0xbd9078, 20);
  for (const [x, z] of shaftPositions) p.push((z === -40 ? grey : pink).clone().translate(x, 0.2, z));
  for (const x of [-16.63, -7.125, 7.125, 16.63]) p.push(block(1.9, 1.8, 16.3, x, 15.2, -33, 0xbfac90));
  for (const x of row(53, 0.68)) p.push(block(0.33, 0.31, 0.4, x, 14.26, -41.12, 0xb7a58d));
  for (const [w, y, h, d, c] of [[36.4, 14.57, 0.56, 2.45, ivory], [36, 15.9, 2.13, 2.25, lime], [36.6, 17, 0.25, 2.6, ivory], [37, 17.31, 0.36, 2.95, ivory]]) p.push(block(w, h, d, 0, y, -40, c));
  p.push(pediment(36.7, 5.9, 1.3, 0xb9a78f).translate(0, 17.58, -40));
  for (const s of sides) {
    p.push(block(2.68, 2.42, 16.3, 16.63 * s, 16.04, -33, lime), block(3.5, 0.83, 16.55, 16.63 * s, 17.59, -33));
    for (const u of row(23, 0.69)) p.push(block(0.42, 0.35, 0.39, 17.68 * s, 14.4, -33 + u));
    for (const u of row(27, 0.67)) p.push(block(0.33, 0.32, 0.4, (9.1 + u) * s, 22.92 - (9.1 + u) * 0.32, -41.38, lime));
    roof.push(block(19.7, 0.46, 16.7, 0, 0, 0, 0x867265).rotateZ(-s * 0.313).translate(9.27 * s, 20.58, -33.42));
    for (const v of row(6, 2.6)) {
      wood.push(block(0.43, 6.86, 0.47, s * 0.23, 19.54, -32.9 + v, 0x513d30),
        block(8.47, 0.41, 0.45, 0, 0, 0, 0x573e2f).rotateZ(-s * 0.67).translate(3.42 * s, 18.68, -32.9 + v));
      wood.push(block(18.44, 0.65, 0.5, 0, 0, 0, 0x513d30).rotateZ(-s * 0.313).translate(8.73 * s, 20.16, -32.9 + v), block(17.5, 0.5, 0.46, 8.75 * s, 16, -32.9 + v, 0x483325));
    }
    p.push(block(11, 16.2, 2, s * 12.35, 6.1, -26, lime), plate(shape(arch(6, 11.75)), 0.6, -27.08, 0x837563).translate(12 * s, 0, 0), surround(6, 11.75, 0.6, 0.78, ivory).translate(s * 12, 0, -27));
  }
  p.push(block(13.9, 17, 1.5, 0, 6.5, -25.7, lime), block(8.4, 13.6, 1.1, 0, 6.8, -26.6, ivory), block(7, 12.4, 0.6, 0, 6.3, -27.25, shadow), block(10, 0.64, 2, 0, 13, -27));
  copper.push(block(6.6, 8, 0.6, 0, 4.2, -27.47, 0x483d31));
  for (const x of [-1.66, 1.66]) for (const y of [2.24, 6.11]) copper.push(block(2.88, 3.5, 0.25, x, y, -27.86, 0x76634a), block(2.48, 3.12, 0.2, x, y, -28.02, 0x48392a));
  for (const x of row(13, 0.52)) copper.push(block(0.1, 4.3, 0.13, x, 10.25, -27.67, 0x896949));
  for (const y of row(8, 0.51)) copper.push(block(6.9, 0.12, 0.16, 0, 10.24 + y, -27.69, 0x896949));
  for (const s of sides) {
    for (const y of [2.21, 6.17]) {
      copper.push(disc(s * 1.65, y, -28.14, 0.31, 0x957c53, 16), ball(s * 1.65, y, -28.18, 0.17, 0xad945f));
    }
    for (const i of row(7, 0.48)) copper.push(block(0.12, 3.66, 0.14, s * 1.65 + i, 2.26, -28.04, 0x5f5141));
    p.push(block(0.5, 12.3, 1, 3.87 * s, 6.3, -27.21), block(0.58, 11.8, 0.94, 4.46 * s, 6.2, -26.66, lime));
  }
  const line: Parts = [];
  for (const [r, y, t, h] of [[16.45, 36.19, 12.4, 39.6], [12.4, 39.6, 10, 41.2], [10, 41.2, 7.6, 42.4], [7.6, 42.4, 4.75, 43.3]]) line.push(dye(bar([0, y, -r], [0, h, -t], 0.069, 0.069, 4), 0x746d68));
  around(roof, join(line), 40, 0, 0, z);
  for (const [x, z] of shaftPositions) {
    p.push(dye(rod(0.99, 0.94, 0.15, x, 0.86, z, 16), ivory), dye(rod(0.86, 0.9, 0.14, x, 12.72, z, 16), ivory));
    around(p, dye(rod(0.11, 0.24, 0.67, 0, 12.85, 0, 6), 0xcab99f), 10, 0.81, x, z, 0.5);
  }
  return group(made(p, 'stone'), made(brick, 'brick'), made(roof, 'slate'), made(wood, 'wood'), made(copper, 'copper'),
    inscription('M·AGRIPPA·L·F·COS·TERTIVM·FECIT', 32, 1.96, 15.98, -41.16));
}

const verde = 0x44645d, rosa = 0xc38779, white = 0xe7e3d9, terracotta = 0xb45737;
function rose(r: number, n = 12) {
  const steps = r >= 3 ? 32 : 20;
  const p = [roundel(0, 0, -0.04, 1.24 * r, verde, 0.26, steps), disc(0, 0, -0.067, 1.14 * r, rosa, steps),
    roundel(0, 0, -0.12, 1.08 * r, white, 0.09, steps), disc(0, 0, -0.15, r, 0x32363e, steps)];
  for (const a of row(n, tau / n)) p.push(block(r * 0.045, r, 0.16, 0, 0.5 * r, -0.2).rotateZ(a));
  p.push(roundel(0, 0, -0.31, r * 0.24, ivory, 0.17, 16), disc(0, 0, -0.34, r * 0.16, verde));
  return join(p);
}

function lancet(w: number, h: number, divisions: number, trim: number) {
  const p = [plate(shape(arch(w, h, true)), 0.24, -0.24, 0x343843), surround(w, h, w * 0.108, 0.44, trim, true)];
  const step = w / divisions, high = h - w * 0.67;
  for (const x of row(divisions - 1, step)) p.push(block(w * 0.044, high, 0.45, x, high / 2, -0.22));
  for (const x of row(divisions, step)) p.push(surround(step * 0.84, step, step * 0.08, 0.15, white, true, 6).translate(x, high - step, -0.22));
  p.push(disc(0, h - 0.43 * w, -0.28, w * 0.172, ivory, 12), disc(0, h - 0.43 * w, -0.31, w * 0.111, shadow, 8), block(1.29 * w, 0.18, 0.55, 0, 0, -0.2));
  return join(p);
}
// Each bronze leaf has raised frames and a small boss at hand height.
function door(w: number, h: number) {
  const p = [block(w, h, 0.28, 0, h / 2, -0.14, 0x3e3933)];
  for (const x of row(4, w / 4)) for (const y of row(5, h / 5)) {
    p.push(block(w * 0.227, h * 0.18, 0.16, x, h / 2 + y, -0.29, 0x887350),
      prism(rect(w * 0.204, h * 0.16), 0.36, 0.47, 0x4a4238, rect(w * 0.152, h * 0.117)).rotateX(-pi / 2).translate(x, h / 2 + y, 0));
  }
  p.push(block(Math.min(0.09, w * 0.024), h, 0.25, 0, h / 2, -0.35, 0x716047));
  if (w > 2.2) for (const s of sides) {
    p.push(dye(rod(0.17, 0.106, 0.124, 0, 0, 0, 8).rotateX(-pi / 2).translate(w * s / 8, 1.42, -0.46), 0xac8e52));
  }
  return join(p);
}
function florentineGate() {
  const p = [plate(shape(arch(6, 12.6, true)), 0.25, -0.23, 0x98724c), door(6, 7.6).translate(0, 0, -0.24), block(6.6, 0.5, 0.72, 0, 7.8, -0.4)];
  for (let i = 0; i < 6; i++) p.push(surround(6 + i * 0.65, 12.6 + i * 0.34, 0.35, 0.59 + i * 0.19, [verde, white, rosa, white, verde, white][i], true));
  p.push(pediment(10.7, 6.1, 0.83, verde).translate(0, 12, 0), plate(shape([[-3.97, 12.46], [0, 17.16], [3.97, 12.46]]), 0.15, -0.95, rosa), disc(0, 15.45, -0.97, 1.04, ivory), disc(0, 15.45, -1, 0.82, verde));
  for (const x of [-1.24, 0, 1.24]) p.push(figure(ivory, x ? 1 : 0).scale(1.54, 1.54, 1.54).translate(x, 8.12, -0.47));
  for (const s of sides) for (let k = 0; k < 9; k++) p.push(block(0.86, 0.35, 1.48, s * 5.35, 1 + k * 1.4, -0.64, k % 2 ? rosa : verde));
  for (const s of sides) p.push(block(0.85, 14, 1.4, 5.35 * s, 7, -0.62), dye(rod(0.61, 0.02, 2.8, 5.35 * s, 14, -0.66), ivory));
  return join(p);
}
const oct = (r: number, x = 0, z = 0) => ngon(r, 8, pi / 8, x, z);
const apses: P2[] = [[30, 16], [-30, 16], [0, 46]];
const tribunes = ngon(26.5, 4, pi / 4, 0, 16);
function fiore() {
  const p: Parts = [], roof: Parts = [], gilt: Parts = [];
  const nave = rect(44, 89, 0, -46.5);
  p.push(prism(nave, -2, 26, white), block(21.5, 16, 88, 0, 33, -46, white), prism(oct(30, 0, 16), -2, 44, ivory));
  for (const [y, h, c] of [[0, 2, verde], [2, 0.4, rosa], [5, 0.45, verde], [6, 0.28, verde], [20, 0.44, verde], [22, 0.76, rosa], [24.5, 0.56, verde], [26, 0.8, ivory]]) p.push(block(44.5, h, 89.4, 0, y, -46.5, c));
  roof.push(prism(rect(45, 87, 0, -46), 26.4, 31, terracotta, rect(19, 87, 0, -46)), prism(rect(22.8, 87, 0, -46), 41, 45, terracotta, rect(0.4, 87, 0, -46)));
  // Recessed stone panels continue below the tall nave windows.
  for (const s of sides) for (const z of row(4, 20.4)) {
    for (const u of row(5, 3.62)) {
      p.push(block(0.35, 2.95, 3.28, s * 22, 3.51, z - 49 + u, verde), block(0.46, 2.49, 2.81, s * 22, 3.51, z - 49 + u, white),
        block(0.53, 2.03, 2.33, s * 22, 3.51, z - 49 + u, rosa));
    }
  }
  const window = lancet(4.6, 14, 2, verde), eye = rose(2.2, 8);
  for (const s of sides) for (const z of row(4, 20.4)) {
    const at = z - 49;
    p.push(window.clone().rotateY(-s * pi / 2).translate(s * 22, 6, at), eye.clone().rotateY(-s * pi / 2).translate(s * 10.76, 35.5, at));
    for (const t of sides) {
      p.push(block(0.6, 25, 0.5, s * 22, 13, at + 9.8 * t, verde), block(0.36, 13, 3.5, s * 22, 13, at + 6 * t, rosa), block(0.45, 12.3, 2.85, s * 22, 13, at + 6 * t, white));
    }
    p.push(block(1.25, 28, 1.6, 22 * s, 12, at - 10.18), block(1.35, 11, 1.35, 10.6 * s, 35.5, at - 10.18, ivory));
  }
  // The three half domes stand on smaller octagons with chapels around the foot.
  for (const [x, z] of apses) {
    p.push(prism(oct(20, x, z), -2, 24.1, white), prism(oct(14.7, x, z), 24, 38, ivory));
    for (const y of [1, 5, 21, 23.5, 37.3]) p.push(prism(oct(y > 30 ? 15 : 20.3, x, z), y, y + 0.49, verde));
    roof.push(prism(oct(20.4, x, z), 24.1, 28.5, terracotta, oct(14, x, z)), prism(oct(15.3, x, z), 38, 43.2, terracotta, oct(3.8, x, z)), prism(oct(3.8, x, z), 43.2, 44.5, terracotta, oct(0.1, x, z)));
    const face = join([window.clone().translate(0, 6, 0), block(0.7, 23, 0.68, 6.7, 12, 0, verde), eye.clone().translate(0, 32, 4.84)]);
    for (let k = -2; k <= 2; k++) p.push(face.clone().translate(0, 0, -18.49).rotateY((x ? -Math.sign(x) * pi / 2 : pi) + k * pi / 4).translate(x, 0, z));
  }
  // The four small round tribunes fill the corners between the octagonal chapels.
  const tribune: Parts = [lathe([[5.55, -2], [5.55, 27], [5.98, 27.3], [5.98, 28], [5.16, 28], [5.16, 36.8], [5.6, 37], [5.6, 37.6], [0, 37.6]], white, 20)];
  for (const y of [1, 5, 21, 26.7, 29, 36.2]) tribune.push(lathe([[y < 28 ? 5.61 : 5.22, y], [y < 28 ? 5.61 : 5.22, y + 0.31]], verde, 20));
  for (const a of row(5, pi / 5)) {
    tribune.push(surround(2.25, 6.35, 0.2, 0.52, lime).translate(0, 29.5, -4.88).rotateY(a),
      dye(rod(0.31, 0.26, 5.36, 1.49, 29.44, -5.05, 8).rotateY(a), ivory));
  }
  around(p, join(tribune), 4, 26.5, 0, 16, 0.5);
  around(roof, lathe([[5.64, 37.51], [4.7, 39.1], [2, 40.45], [0, 40.7]], terracotta, 20), 4, 26.5, 0, 16, 0.5);
  p.push(prism(oct(28, 0, 16), 42, 55, 0xd3bb9c));
  for (const y of [44, 54.6]) p.push(prism(oct(28.65, 0, 16), y, y + 0.76, ivory));
  around(p, rose(3.2, 8).translate(0, 49.4, 0), 8, 25.89, 0, 16);
  // Each course narrows along a pointed arc. Broad white ribs cover the eight seams.
  const curve = [[28.15, 55.3], [27.6, 61], [26.3, 67], [24.1, 73], [21.3, 78], [17.6, 83], [13.4, 87], [9.6, 90], [6, 92.3]];
  for (let i = 1; i < curve.length; i++) {
    const [r, y] = curve[i - 1], [t, h] = curve[i];
    roof.push(prism(oct(r, 0, 16), y, h, terracotta, oct(t, 0, 16)));
    around(p, dye(bar([0, y - 0.15, -r], [0, h + 0.15, -t], 0.82, 0.82, 8), white), 8, 0, 0, 16, 0.5);
  }
  p.push(prism(oct(6.45, 0, 16), 92, 94, white), prism(oct(4.55, 0, 16), 94, 103, white), prism(oct(5.2, 0, 16), 103, 104, white), prism(oct(4.4, 0, 16), 104, 110, white, oct(0.78, 0, 16)));
  around(p, block(1.65, 6.8, 0.24, 0, 98, 0, shadow), 8, 4.22, 0, 16);
  around(p, prism(rect(1.25, 3.8, 0, -5.5), 93, 103, white, rect(1.25, 1.6, 0, -4.5)), 8, 0, 0, 16, 0.5);
  gilt.push(ball(0, 110.9, 16, 1.28, gold)); cross(gilt, 0, 112, 16, 2.5);
  // Three portals, the gallery and the three wheel windows on the west front.
  const front: Parts = [block(44, 30, 2, 0, 13, 1, white), block(21, 13, 2, 0, 34, 1, white), pediment(22, 6.6, 2.34, verde).translate(0, 40.5, 2), rose(4.7, 24).translate(0, 32.3, -0.12)];
  const gate = florentineGate();
  for (const s of sides) {
    for (const x of [6.38, 10.62, 19.38]) {
      const k = x < 7 ? 1.17 : 0.82;
      for (const u of row(4, 2.8)) {
        const y = (5.9 + u) * k;
        front.push(block(0.72 * k, 2.34 * k, 0.21, s * x, y, -1.449, verde), block(0.49 * k, 2.06 * k, 0.17, s * x, y, -1.51, ivory));
      }
    }
  }
  for (const x of [-15, 0, 15]) {
    const w = x ? 5.12 : 9.74, y = x ? 28.42 : 41, h = x ? 4.89 : 5.38;
    front.push(plate(shape([[-w, 0], [0, h], [w, 0]]), 0.19, -0.52, rosa).translate(x, y, 0));
    for (const u of row(9, w * 0.19)) {
      const high = (1 - Math.abs(u) / w) * h;
      front.push(block(w * 0.13, high * 0.78, 0.22, x + u, y + high * 0.47, -0.49));
    }
    front.push(disc(x, y + 1.88, -0.62, 1.51, verde), disc(x, y + 1.88, -0.65, 1.26, ivory), disc(x, y + 1.88, -0.68, 1.06, rosa));
  }
  for (const x of [-15, 0, 15]) {
    const k = x ? 0.82 : 1.17;
    front.push(gate.clone().scale(k, k, 1).translate(x, 0, -0.12));
    if (x) front.push(rose(3.17, 16).translate(x, 21.5, -0.12), pediment(12.4, 6, 2.35, verde).translate(x, 28, 2));
  }
  for (const x of [-21.4, -9, 9, 21.4]) {
    const h = Math.abs(x) > 15 ? 31 : 43;
    front.push(block(2.3, h, 1.6, x, h / 2, -0.51), block(1.5, h, 0.14, x, h / 2, -1.37, verde));
    for (const y of row(8, h / 8)) front.push(block(1.1, h / 8 - 0.62, 0.15, x, h / 2 + y, -1.48, rosa));
  }
  for (const x of row(9, 1.85)) front.push(surround(1.45, 3.35, 0.19, 0.7, verde, true).translate(x, 21.6, 0), block(1.4, 2.7, 0.2, x, 22.95, -0.09, rosa));
  for (const y of [21.4, 25.3, 39.8]) front.push(block(19, 0.5, 1, 0, y, -0.42, verde));
  for (const x of [-21.4, -9, 9, 21.4]) {
    const h = Math.abs(x) > 15 ? 31 : 43;
    for (const y of row(8, h / 8)) front.push(disc(x, h / 2 + y, -1.6, 0.51, white, 4), disc(x, h / 2 + y, -1.63, 0.31, verde, 4));
    front.push(prism(oct(1.1, x, -0.51), h - 0.2, h + 2.8, white, oct(0.15, x, -0.51)));
  }
  for (const x of [-15, 0, 15]) {
    const y = x ? 21.5 : 32.3, n = x ? 16 : 24, r = x ? 3.17 : 4.7;
    for (const a of row(n, tau / n)) {
      const u = x + r * 0.835 * Math.cos(a), v = y + r * 0.835 * Math.sin(a);
      front.push(roundel(u, v, -0.47, 0.47, white, 0.21, 12), disc(u, v, -0.49, 0.355, shadow, 12));
    }
    front.push(block(x ? 11 : 17, 0.48, 0.54, x, x ? 26.33 : 38.67, -0.23, verde));
  }
  for (const x of row(9, 1.85)) front.push(figure(white, 1).scale(1.92, 1.92, 1.92).translate(x, 21.6, -0.59));
  for (const s of sides) {
    for (const z of row(4, 20.4)) {
      p.push(block(0.62, 0.53, 20.4, 10.7 * s, 40.3, z - 49, verde), block(0.6, 0.53, 20.4, 10.7 * s, 30.5, z - 49, verde));
      for (const t of sides) p.push(block(0.78, 15, 0.28, 22 * s, 13, z - 49 + t * 8.48, verde), block(0.6, 9.8, 0.64, 10.7 * s, 35.4, z - 49 + t * 8.65, verde));
    }
  }
  p.push(join(front).translate(0, 0, -91.4));
  return group(made(p, 'stone'), made(roof, 'tiles'), made(gilt, 'gold'));
}

function giotto() {
  const p: Parts = [block(13.1, 84, 13.1, 0, 40, 0, white)];
  const face: Parts = [];
  for (const s of sides) for (const y of [38, 52.5, 66.9]) {
    face.push(block(0.21, 9.2, 0.29, s * 5.23, y + 4.32, -0.18, rosa));
  }
  for (const x of [-2.65, 2.65]) for (const y of [37, 51.5]) face.push(lancet(3.9, 11.7, 2, verde).translate(x, y, 0));
  face.push(lancet(8.3, 14.3, 3, verde).translate(0, 65.4, 0));
  for (const x of row(4, 2.57)) face.push(lancet(1.74, 7.8, 1, rosa).translate(x, 16, 0));
  for (const x of row(7, 1.51)) {
    face.push(disc(x, 4.5, -0.25, 0.77, verde, 6), disc(x, 4.5, -0.28, 0.62, ivory, 6), block(1, 1, 0.26, 0, 0, 0, rosa).rotateZ(pi / 4).translate(x, 9, -0.2));
  }
  for (const x of row(5, 2.1)) face.push(block(1.86, 6.6, 0.18, x, 30, -0.08, verde), block(1.55, 6.2, 0.18, x, 30, -0.18, white), block(1.13, 5.65, 0.13, x, 30, -0.31, rosa));
  for (const x of row(16, 0.78)) face.push(block(0.42, 1.45, 1.22, x, 81.1, -0.37));
  for (const x of row(4, 2.57)) face.push(figure(white, 1).scale(4.32, 4.32, 4.32).translate(x, 16.2, -0.57));
  for (const x of row(7, 1.51)) {
    face.push(disc(x, 4.5, -0.31, 0.47, 0xbbac94, 6), disc(x, 4.5, -0.336, 0.36, ivory, 6), disc(x, 9, -0.36, 0.45, ivory, 4), disc(x, 9, -0.39, 0.32, verde, 4));
  }
  for (const x of row(7, 1.51)) {
    // Stone settings give the reliefs and the diamonds a shadow on the tower.
    face.push(dye(rod(0.758, 0.758, 0.28, 0, 0, 0, 6).rotateX(pi / 2).translate(x, 4.5, -0.25), verde),
      block(1.05, 1.05, 0.23, 0, 0, 0, verde).rotateZ(pi / 4).translate(x, 9, -0.09));
  }
  for (const x of row(5, 2.1)) {
    for (const y of [28.37, 31.47]) face.push(disc(x, y, -0.39, 0.5, white, 4), disc(x, y, -0.41, 0.36, verde, 4));
  }
  for (const x of [-4.92, 4.92]) face.push(block(0.44, 47, 0.3, x, 56.5, -0.22, verde));
  for (const y of [3.12, 5.78, 7.7, 10.31, 15.12, 24.37, 32.97, 36.04, 49.52, 63.43, 79.23]) face.push(block(10.7, 0.21, 0.32, 0, y, -0.18, verde));
  around(p, join(face), 4, 6.56);
  for (const x of sides) for (const z of sides) {
    p.push(prism(oct(1.44, x * 5.94, z * 5.94), -2, 82, verde));
    for (let i = 0; i < 19; i++) p.push(prism(oct(1.51, x * 5.94, z * 5.94), i * 4.25, i * 4.25 + 3.77, white));
  }
  for (const y of [0, 2, 6.4, 11, 14, 25, 26, 34, 35, 50, 64, 80, 82, 84.3]) {
    const w = y >= 82 ? 15.3 : 14;
    p.push(block(w, 0.49, w, 0, y, 0, verde), block(w + 0.36, 0.44, w + 0.36, 0, y + 0.46, 0, ivory));
  }
  p.push(block(14.7, 1.74, 14.7, 0, 83.45, 0, verde), plate(shape(arch(2.1, 6.2, true)), 0.54, -7.41, shadow), door(2.1, 4.25).translate(0, 0, -7.42), surround(2.1, 6.2, 0.4, 0.97, verde, true).translate(0, 0, -6.55));
  p.push(block(2.88, 0.27, 1.04, 0, 4.31, -7.15), disc(0, 5.01, -7.47, 0.58, rosa), disc(0, 5.01, -7.5, 0.43, ivory));
  for (const s of sides) p.push(column(0.17, 4.25, rosa, 9).translate(s * 1.28, 0, -7.56));
  return made(p, 'stone');
}

/** One spandrel between two columns, with a clear opening right through it. */
function span(w: number, h: number, r: number, d: number, c: number, n = 8) {
  return plate(shape([[-w / 2, h], [-w / 2, 0], ...arch(2 * r, r, false, n).slice(1, -1), [w / 2, 0], [w / 2, h]]), d, -d / 2, c);
}
function pisa() {
  const p: Parts = [], bells: Parts = [], granite = 0xb7afa3;
  p.push(lathe([[8.3, -2], [8.3, 0.46], [8, 0.46], [8, 0.7], [7.38, 0.7], [7.38, 11.9], [5.94, 12], [5.94, 47.67], [0, 47.67]], 0xd9d1bf, 60));
  for (const y of [2.5, 4.5, 6.5, 8.5, 10.5]) p.push(lathe([[7.4, y], [7.4, y + 0.24]], granite, 60));
  const lower = join([block(1.02, 0.54, 1.02, 0, 0.94, 0), lathe([[0.46, 1.2], [0.35, 1.45], [0.29, 8.58], [0.53, 9.15]], white, 10), block(1.1, 0.25, 1.1, 0, 9.2, 0)]);
  around(p, lower, 15, 7.48, 0, 0, 0.5);
  around(p, span(3.31, 2.42, 1.31, 0.81, ivory, 12).translate(0, 9.3, 0), 15, 7.41);
  const lozenge = join([block(1.49, 1.49, 0.27, 0, 0, -0.09, ivory), block(1.17, 1.17, 0.18, 0, 0, -0.26, verde), block(0.85, 0.85, 0.15, 0, 0, -0.37, white), block(0.49, 0.49, 0.14, 0, 0, -0.47, rosa)]).rotateZ(pi / 4);
  around(p, lozenge.translate(0, 8.15, 0), 15, 7.33);
  p.push(door(2.1, 3.35).translate(0, 0.56, -7.48), plate(shape(arch(2.1, 4.7)), 0.22, -7.52, 0x846450).translate(0, 0.56, 0), surround(2.1, 4.7, 0.31, 0.77, white).translate(0, 0.56, -7.24),
    block(2.67, 0.36, 0.67, 0, 4, -7.8), block(2.73, 0.16, 0.65, 0, 4.29, -7.79, verde));
  for (const s of sides) p.push(column(0.12, 3.05, 0xaead9b, 8).translate(1.26 * s, 0.8, -7.94));
  p.push(figure(ivory, 1).scale(0.74, 0.74, 0.74).translate(0, 4.34, -7.63));
  for (let j = 0; j < 3; j++) p.push(block(3.04 - j * 0.33, 1.85 + j * 0.19, 1.67, 0, -1.075 + j * 0.095, -8.43 + j * 0.32, ivory));
  for (const s of sides) {
    p.push(block(0.17, 3.26, 0.31, s * 0.98, 2.32, -7.88, granite), disc(s * 0.26, 2.29, -7.99, 0.109, 0xd5ae73, 10));
  }
  p.push(block(2.21, 2.46, 1.25, 0, -0.77, -7.92, white));
  for (const y of [1.32, 5.4, 9.6]) p.push(lathe([[7.405, y], [7.405, y + 0.085]], 0x938a7c, 60));
  const post = lathe([[0.29, 0], [0.28, 0.28], [0.195, 0.36], [0.173, 3.87], [0.33, 4.15], [0.33, 4.29]], white, 7);
  const gallery = join([post, span(1.652, 1.09, 0.635, 0.6, ivory, 7).rotateY(pi / 30).translate(-0.795, 4.26, 0.04)]);
  for (let k = 0; k <= 6; k++) {
    const y = 12.55 + k * 5.86;
    p.push(lathe([[5.86, y - 0.9], [7.78, y - 0.9], [7.89, y - 0.56], [8.02, y - 0.47], [8.02, y - 0.14], [7.87, y], [5.86, y]], ivory, 60));
    if (k === 6) break;
    // The stone behind the sunlit arcades is in shade.
    p.push(lathe([[5.955, y - 0.1], [5.955, y + 5.2]], 0xb5aa97, 60));
    p.push(lathe([[5.98, y + 0.44], [5.98, y + 0.74]], 0x867e72, 60), lathe([[8.035, y - 0.36], [8.035, y - 0.22]], 0xbeb6a8, 60));
    around(p, gallery.clone().translate(0, y, 0), 30, 7.57, 0, 0, 0.5);
    around(p, plate(shape(arch(0.67, 2.6, false, 6)), 0.23, -0.16, shadow).translate(0, y + 0.7, 0), 6, 5.93, 0, 0, k / 4);
  }
  // The bell chamber is narrower and the builders brought it back towards the vertical.
  const crown: Parts = [], y = 47.67;
  around(crown, join([block(1.04, 5.54, 1.25, 0, 2.77, 0), block(1.42, 0.47, 1.48, 0, 5.5, 0, granite)]), 12, 5.38, 0, 0, 0.5);
  around(crown, span(3.18, 1.82, 0.96, 1.33, white).translate(0, 5.68, 0), 12, 5.2);
  crown.push(lathe([[4.4, 7.33], [6.25, 7.33], [6.36, 7.8], [6, 7.8], [6, 8.6], [5.5, 8.6], [5.5, 7.8], [4.4, 7.8], [4.4, 7.33]], ivory, 48));
  around(bells, lathe([[1, 1.25], [0.74, 1.6], [0.5, 2.65], [0.3, 2.8], [0.15, 2.8], [0.15, 7.57]], 0x63533a, 10), 7, 4.56);
  crown.push(lathe([[5, -0.24], [6.31, -0.24], [6.31, 0.19], [5, 0.19]], ivory, 48));
  for (const a of row(12, tau / 12)) {
    crown.push(block(1.19, 0.42, 1.61, 0, 0.38, -5.38, granite).rotateY(a));
  }
  p.push(join(crown).rotateX(-0.02).translate(0, y, 0));
  const tower = group(made(p, 'stone'), made([join(bells).rotateX(-0.02).translate(0, y, 0)], 'copper'));
  // With the door turned northwest, the top is almost four metres south of the foot.
  tower.rotation.set(0.044, 0, 0.053);
  return group(tower);
}

const milanPlan: P2[] = [[-33.5, -78], [33.5, -78], [33.5, -72], [31, -72], [31, 4], [43.5, 4], [43.5, 40], [31, 40], [31, 64], [20, 64], [8, 78], [-8, 78], [-20, 64], [-31, 64], [-31, 40], [-43.5, 40], [-43.5, 4], [-31, 4], [-31, -72], [-33.5, -72]];
const westPiers = [8.9, 19.6, 30.6], naveBays = row(8, 9.56).map(z => z - 34), choirPiers = [42.4, 52.1, 62];
// Follow the projecting piers as part of the same wall, so there are no interior collision edges.
function milanBody(): P2[] {
  const half: P2[] = [];
  for (const x of westPiers) half.push([x - 1.92, -78.57], [x - 1.92, -81.25], [x + 1.92, -81.25], [x + 1.92, -78.57]);
  half.push([33.5, -78.57], [33.5, -72], [31.5, -72]);
  for (const z of naveBays) {
    half.push([31.5, z + 3.1], [33.1, z + 3.1]);
    if (z + 6.46 < 4) half.push([33.1, z + 6.46], [31.5, z + 6.46]);
  }
  half.push([33.1, 4], [38.5, 4], [38.5, 2.5], [43.5, 2.5], [43.5, 41.5], [38.5, 41.5], [38.5, 40], [31, 40]);
  for (const z of choirPiers) half.push([31, z - 1.5], [32.7, z - 1.5], [32.7, z + 1.5], [31, z + 1.5]);
  half.push([31, 64], [21.2, 64], [21.2, 66.85], [17.6, 66.85], [9.2, 76.6], [9.2, 78.85]);
  return [...half, ...half.slice().reverse().map(([x, z]): P2 => [-x, z])];
}
const candoglia = 0xe2d6cc, blush = 0xc4a99a;
function pinnacle() {
  const p = [block(1.74, 4.8, 1.74, 0, 2.4, 0, candoglia), block(2.1, 0.5, 2.1, 0, 4.67, 0), prism(oct(1.04), 4.86, 12.8, white, oct(0.12)), block(0.52, 1.1, 0.5, 0, 13.17, 0)];
  for (const y of [6.2, 8.1, 10]) p.push(prism(rect(2.3 - y * 0.13, 2.3 - y * 0.13), y, y + 0.46, candoglia, rect(1.1, 1.1)));
  for (const s of sides) for (const t of sides) p.push(prism(rect(0.53, 0.53, s * 0.79, t * 0.79), 2.1, 6.7, white, rect(0.04, 0.04, s * 0.79, t * 0.79)));
  return join(p);
}
function milan() {
  const p: Parts = [prism(milanPlan, -2, 23, candoglia)], slate: Parts = [], gilt: Parts = [];
  const spire = pinnacle(), sideLight = lancet(4.85, 17.5, 3, blush), tall = lancet(6.4, 25.4, 3, ivory);
  const finial = join([block(1.8, 4.4, 1.8, 0, 2.2, 0), prism(rect(2.1, 2.1), 4.34, 13.5, ivory, rect(0.22, 0.22))]);
  const spike = (x: number, y: number, z: number, k = 1) => p.push((k < 0.8 ? finial : spire).clone().scale(k, k, k).translate(x, y, z));
  // Five aisles. Each of the eight bays has three ranks of pinnacles and two flying arches.
  for (const [w, d, h, z] of [[43, 140, 32, -5], [21, 139, 45, -6], [84, 26, 42, 22]]) {
    p.push(block(w, h - 21, d, 0, (h + 21) / 2, z, candoglia), block(w + 1.1, 1, d + 1, 0, h, z));
    slate.push(prism(rect(w + 0.8, d + 0.8, 0, z), h + 0.48, h + 5, 0xb6aaa1, rect(w > d ? w : 1, w > d ? 1 : d, 0, z)));
  }
  const buttress = plate(shape([[0, 0], [0, 2], [10, 11], [10, 5.4], [8.8, 6.9], [7.4, 7.2], [6, 6.65], [4.6, 5.3], [3.5, 3.6], [3, 1], [3, 0]]), 1.2, -0.6, candoglia);
  const flying = join([buttress, block(14.1, 0.4, 1.8, 0, 0, 0).rotateZ(0.73).translate(5, 6.65, 0)]);
  for (const s of sides) {
    for (const z of naveBays) {
      p.push(block(2.06, 2.55, 2.08, s * 21.5, 33, z + 4.78), sideLight.clone().rotateY(-s * pi / 2).translate(s * 31, 4.6, z), block(3.7, 30, 2.8, s * 31, 13, z + 4.78, ivory));
      for (const y of [1, 5, 18, 23, 26]) p.push(block(4.2, 0.55, 3.4, s * 31, y, z + 4.78, blush));
      for (const [x, y] of [[31, 27.9], [21.5, 34], [10.8, 45]]) {
        spike(x * s, y, z + 4.78);
        if (x > 11) p.push(flying.clone().rotateY(s === 1 ? pi : 0).translate(x * s, y - 1, z + 4.78));
      }
    }
    for (const [y, h, w] of [[0, 3, 63], [4, 0.72, 62.8], [22.8, 1.25, 63.4], [24.2, 1, 62.8]]) p.push(block(w / 2, h, 77, s * w / 4, y, -34.5, ivory));
    for (const z of [47, 57.5]) p.push(sideLight.clone().rotateY(-s * pi / 2).translate(31 * s, 4.7, z));
    for (const z of choirPiers) {
      p.push(block(2.06, 2.55, 2.08, s * 21, 33, z), block(3.4, 32, 3, s * 31, 14, z), flying.clone().rotateY(s === 1 ? pi : 0).translate(31 * s, 27, z));
      spike(31 * s, 29.9, z); spike(21 * s, 34, z);
    }
    // The ends of the transept project well beyond the aisles.
    p.push(block(3.6, 22, 36, 41.7 * s, 31.3, 22), block(4.4, 0.85, 37, 41.7 * s, 42.43, 22));
    for (const y of [1, 8.6, 28.5, 38.4]) p.push(block(4.7, 0.74, 36.6, 41.64 * s, y, 22, blush));
    for (const z of [15.34, 28.66]) {
      p.push(block(2.8, 43, 1.96, 42.34 * s, 20, z), block(3.28, 1.23, 2.48, 42.34 * s, 36.07, z));
      spike(42.33 * s, 41.34, z, 0.75);
    }
    for (const z of [10.6, 33.4]) p.push(sideLight.clone().rotateY(-s * pi / 2).translate(43.55 * s, 10, z));
    for (const z of [5, 39]) {
      p.push(block(5, 36, 5, 41 * s, 16, z), block(3, 10, 3, 41 * s, 38.7, z));
      spike(41 * s, 43.6, z, 1.28);
    }
    for (const z of [12, 32]) spike(41 * s, 42, z, 0.94);
    p.push(tall.clone().rotateY(-s * pi / 2).translate(s * 43.6, 10.7, 22), door(4.1, 7.8).rotateY(-s * pi / 2).translate(s * 43.5, 0, 22));
    p.push(sideLight.clone().rotateY(pi).translate(25.5 * s, 4.4, 64));
    spike(13 * s, 46.3, 62);
  }
  // Fill the choir beneath its three-sided roof.
  const choir: P2[] = [[-20, 41], [20, 41], [20, 64], [7.8, 77.9], [-7.8, 77.9], [-20, 64]];
  p.push(prism(choir, 22.6, 45.7, candoglia), prism(choir, 45.7, 46.35, white));
  slate.push(prism(choir, 46.35, 51, 0xb6aaa1, choir.map(([x, z]): P2 => [x * 0.17, 59 + (z - 59) * 0.36])));
  // The three broad stained glass windows of the choir.
  for (const s of [-1, 0, 1]) {
    const a = pi + s * 0.709;
    p.push(block(15.1, 23, 1, 0, 34, 0).rotateY(a).translate(13.43 * s, 0, s ? 70.85 : 77.6), tall.clone().scale(1.68, 1.35, 1).rotateY(a).translate(14.08 * s, 6, s ? 71.45 : 78.18));
  }
  for (const s of sides) for (const [x, z] of [[7.3, 77], [19.3, 65]]) {
    p.push(block(3.8, 48, 3.7, s * x, 22, z));
    spike(s * x, 46, z);
  }
  const niche = join([surround(1.7, 4.3, 0.23, 0.56, white, true), block(1.65, 3.37, 0.25, 0, 1.68, 0, blush), block(2.28, 0.39, 1.44, 0, 0, -0.34), figure(ivory, 1).scale(2.6, 2.6, 2.6).translate(0, 0.19, -0.54)]);
  // The flat west front is a screen in front of the sloping roofs.
  const face: P2[] = [[-33, 0], [-33, 32], [-10, 46], [0, 52], [10, 46], [33, 32], [33, 0]];
  p.push(plate(shape(face), 5, -78.12, candoglia));
  for (const s of sides) {
    p.push(block(39.6, 1, 6, 0, 0, 0).rotateZ(-s * 0.54).translate(s * 16.5, 42, -75.65), block(39.6, 0.5, 6, 0, 0, 0, blush).rotateZ(-s * 0.54).translate(s * 16.5, 40.7, -75.65));
    for (const x of westPiers) {
      const h = 52 - x * 0.58;
      p.push(block(3.4, h + 2, 4, x * s, h / 2 - 1, -77.9), block(2.25, h, 2, s * x, h / 2, -79.7, white));
      for (const y of [1, 4, 12, 17, 24, 29, h - 1]) p.push(block(3.87, 0.68, 5.5, x * s, y, -78.5, ivory));
      for (const t of sides) p.push(block(0.42, h, 0.48, x * s + t * 1.18, h / 2, -80.28, blush));
      for (const y of [2.6, 14.6]) {
        p.push(block(1.68, 2.35, 0.47, s * x, y, -80.72, blush), block(1.38, 2.04, 0.24, s * x, y, -80.87));
      }
      for (const y of [5, 18, 25]) p.push(niche.clone().translate(s * x, y, -80.78));
      for (const y of [9.4, 22.4, 29.4]) spike(s * x, y, -80.68, 0.35);
      spike(s * x, h, -78.5, 1.38);
      for (const t of sides) spike(s * x + 1.5 * t, h - 3, -78.9, 0.63);
    }
  }
  for (const x of row(33, 1.95)) {
    const y = 51 - Math.abs(x) * 0.60;
    spike(x, y - 1, -78.11, 0.36);
    p.push(block(1.12, 1.6, 0.72, x, y - 2.44, -78.38, blush));
  }
  spike(0, 51.5, -75.2, 1.05);
  for (const x of [-25, -14, 0, 14, 25]) {
    const w = x ? 4.6 : 7.2, h = x ? 8.7 : 12.4;
    for (const s of sides) {
      p.push(block(0.29, h, 0.74, x + s * (w / 2 + 0.83), h / 2, -79.02, blush),
        block(1.34, 1.53, 2.18, x + s * (w / 2 + 0.48), 0.68, -78.52),
        block(1.27, 0.41, 2.58, x + s * (w / 2 + 0.48), h - 0.5, -78.56));
    }
    p.push(block(w + 1.72, 0.84, 1.6, x, h + 0.6, -78.65, blush));
    p.push(door(w, h).translate(x, 0, -78.14), block(w + 1.8, 0.66, 2.6, x, h, -78), pediment(w + 2.6, 2.6, 1.7, blush).translate(x, h + 1, -78.12));
    for (const s of sides) p.push(block(0.68, h, 1.8, x + s * (w / 2 + 0.43), h / 2, -78.44));
    p.push(lancet(w, x ? 9 : 13, 3, ivory).translate(x, h + 4.4, -78.14), pediment(w + 1.3, 2, 1.6, blush).translate(x, h + (x ? 13.4 : 17.4), -78.12));
    if (Math.abs(x) < 20) p.push(lancet(w * 0.96, x ? 6.4 : 10.8, 3, blush).translate(x, x ? 26.2 : 33, -78.14));
  }
  for (const s of sides) for (const x of [13.95, 24.94]) {
    const y = x < 20 ? 33.84 : 25.64;
    p.push(lancet(3.37, 4.75, 2, ivory).translate(s * x, y, -78.18));
  }
  // Broad horizontal ties break up the tall windows of the apse.
  for (const s of [-1, 0, 1]) for (const y of [11.5, 17.3, 23.1, 28.9]) {
    p.push(block(10.94, 0.19, 0.36, 0, y, -0.41, blush).rotateY(pi + s * 0.709).translate(14.08 * s, 0, s ? 71.45 : 78.18));
  }
  const highLight = lancet(5.3, 8.1, 2, white);
  for (const s of sides) {
    for (const z of naveBays) {
      p.push(highLight.clone().rotateY(-s * pi / 2).translate(s * 10.49, 36, z));
      for (const u of sides) spike(s * 31.2, 24.64, z + u * 2, 0.5);
    }
  }
  around(p, highLight.clone().translate(0, 47, 0), 8, 12.04, 0, 22);
  // Octagonal crossing and the gilded Madonnina.
  p.push(prism(oct(13, 0, 22), 43, 57, white), prism(oct(13.6, 0, 22), 56, 58, ivory), prism(oct(12, 0, 22), 58, 66, candoglia, oct(5, 0, 22)),
    prism(oct(4.8, 0, 22), 65, 88, white, oct(3.2, 0, 22)), prism(oct(3.8, 0, 22), 88, 104.4, white, oct(0.86, 0, 22)));
  for (const a of row(8, pi / 4)) {
    const x = 10.6 * Math.sin(a), z = 10.6 * Math.cos(a);
    p.push(prism(oct(1.36, x, 22 + z), 55, 67, ivory), dye(bar([x, 65, z + 22], [x * 0.22, 86, z * 0.22 + 22], 1.15, 0.55, 6), white));
    spike(x, 66.9, 22 + z);
  }
  for (const y of [72, 83, 88, 92, 98, 102]) p.push(prism(oct(5 - (y - 72) * 0.09, 0, 22), y, y + 0.88, ivory));
  gilt.push(figure(gold, 1).scale(4.1, 4.1, 4.1).translate(0, 104.36, 22), dye(rod(0.07, 0.05, 5, 1, 103.3, 22), gold));
  return group(made(p, 'stone'), made(slate, 'slate'), made(gilt, 'gold'));
}

function sanMarco() {
  const stone: Parts = [], brick: Parts = [], metal: Parts = [], gilt: Parts = [];
  const red = 0xa65133, rust = 0x833d2a, copper = 0x5c907d;
  for (const [w, y, h, c] of [[13, -2, 2.6, 0xcab59f], [12.6, 0.6, 0.4, ivory], [12.15, 1, 4.45, lime], [12.42, 5.45, 0.4, ivory],
  [12.7, 54.2, 0.8, ivory], [13.2, 55, 0.5, white], [12.5, 64, 1.6, white], [13.4, 65.6, 0.8, ivory], [11.94, 66.4, 6.7, ivory], [12.6, 73.1, 0.6, white], [13.48, 73.7, 0.86, ivory]]) stone.push(block(w, h, w, 0, y + h / 2, 0, c));
  // Five shallow recesses run almost the entire height of each brick face.
  brick.push(block(11.5, 48.7, 11.5, 0, 30, 0, red));
  const face: Parts = [block(12.05, 4.9, 0.6, 0, 52.03, 0, red)];
  for (const x of row(6, 2.07)) face.push(block(Math.abs(x) > 5 ? 1.73 : 0.6, 44, 0.62, x, 27.75, 0, red));
  for (const x of row(5, 2.07)) face.push(span(2.06, 1.04, 0.735, 0.6, red).translate(x, 48.65, 0), block(1.44, 0.48, 0.21, x, 49.56, -0.26, rust));
  around(brick, join(face), 4, 5.75);
  for (let k = 0; k < 4; k++) {
    const panel: Parts = [];
    for (let j = 0; j < 7; j++) {
      const x = ((k + j) % 5 - 2) * 2.07, y = 8 + j * 6.35;
      panel.push(block(0.53, 1.6, 0.21, x, y, 0, rust), block(0.35, 1.42, 0.15, x, y, -0.09, shadow), block(0.58, 0.15, 0.28, x, y - 0.75, -0.04, lime));
    }
    brick.push(join(panel).translate(0, 0, -5.74).rotateY(k * pi / 2));
  }
  // The white belfry is open on all four sides. Five bronze bells hang from oak beams.
  const arcade: Parts = [];
  for (const x of row(6, 2.16)) arcade.push(block(0.7, 6.83, 0.94, x, 58.8, 0), block(0.95, 0.58, 1.14, x, 55.8, 0), block(1, 0.46, 1.17, x, 61.95, 0));
  for (const x of row(5, 2.16)) arcade.push(span(2.16, 1.98, 0.75, 0.98, white, 12).translate(x, 62.14, 0), surround(1.49, 0.78, 0.15, 0.18, lime).translate(x, 62.1, -0.48));
  around(stone, join(arcade), 4, 5.36);
  for (const x of [-2.5, 0, 2.5]) stone.push(block(0.73, 0.77, 11, x, 63.74, 0, 0x5e4632));
  for (const [x, z, r] of [[-2.5, 2.5, 1.1], [2.5, -2.5, 0.95], [2.5, 2.5, 0.9], [-2.5, -2.5, 0.84], [0, 0, 1.36]]) {
    metal.push(lathe([[1.12, 0], [1.17, 0.18], [0.92, 0.44], [0.73, 1], [0.64, 1.58], [0.45, 1.8], [0, 1.88]], 0x504333, 20).scale(r, r, r).translate(x, 58, z), block(0.4, 6.4, 0.4, x, 60.98, z, shadow), ball(x, 57.85, z, 0.28, shadow));
  }
  for (const s of sides) {
    const lion: Parts = [block(9.6, 4.8, 0.12, 0, 69.7, 0, 0xb4a792), block(9.16, 4.41, 0.12, 0, 69.7, -0.14, ivory)];
    for (const t of sides) lion.push(plate(shape([[0, 70.2], [3.7 * t, 71.6], [3 * t, 70.2], [0.6 * t, 69]]), 0.5, -0.6, 0xc2b9a5), block(0.62, 1.35, 0.62, 1.4 * t, 68.65, -0.54));
    lion.push(ball(0, 70, -0.53, 0.99, lime), block(3.1, 1.06, 0.72, 0, 69.17, -0.54));
    stone.push(join(lion).translate(0, 0, -5.99).rotateY(s * pi / 2), figure(white, s).scale(4.6, 4.6, 4.6).translate(0, 67.3, -6.06).rotateY(s < 0 ? 0 : pi));
  }
  metal.push(prism(rect(11.95, 11.95), 74.55, 94.1, copper, rect(0.58, 0.58)));
  for (const x of row(13, 0.89)) for (const a of [0, pi / 2, pi, -pi / 2]) metal.push(dye(bar([x, 74.56, -6], [x * 0.05, 94.1, -0.3], 0.044, 0.024, 4).rotateY(a), 0x8aa595));
  gilt.push(ball(0, 94.25, 0, 0.49, gold), figure(gold, 1).scale(3.87, 3.87, 3.87).translate(0, 94.65, 0));
  for (const s of sides) gilt.push(plate(shape([[0, 96.4], [s * 1.82, 98.52], [s * 1.94, 97.24], [s * 0.52, 95.99]]), 0.22, 0.12, gold));
  // Sansovino's Loggetta faces the Doge's Palace.
  stone.push(block(15.1, 10.25, 5.72, 0, 3.12, -8.75, 0xcaa38b), block(15.4, 2.68, 11.4, 0, -0.66, -11.7, lime));
  for (const [y, h, d] of [[1, 0.46, 6.1], [5.9, 0.34, 6.25], [6.37, 0.5, 6.68], [8.22, 0.33, 6.6], [8.57, 0.36, 6.93]]) stone.push(block(15.55, h, d, 0, y, -8.75));
  for (const x of [-5.5, 0, 5.5]) {
    stone.push(plate(shape(arch(2.35, 4.84)), 0.3, -11.88, shadow).translate(x, 0.77, 0), surround(2.35, 4.84, 0.22, 0.66, ivory).translate(x, 0.77, -11.56),
      block(4.45, 1.52, 0.42, x, 7.36, -11.5), block(4.22, 1.31, 0.38, x, 7.36, -11.69, lime));
    metal.push(door(2.23, 3.4).translate(x, 0.76, -11.95));
  }
  const shaft = column(0.19, 4.62, 0xad7b66);
  for (const s of sides) for (const x of [1.56, 3.94, 7.04]) stone.push(block(0.66, 0.65, 0.94, s * x, 1.07, -11.91), shaft.clone().translate(s * x, 1.35, -12));
  for (const x of [-2.74, 2.74]) {
    stone.push(plate(shape(arch(1.43, 3.3)), 0.2, -11.84, 0x866955).translate(x, 1.8, 0));
    metal.push(figure(bronze, Math.sign(x)).scale(2.22, 2.22, 2.22).translate(x, 1.93, -12.16));
  }
  for (const s of sides) {
    stone.push(block(0.52, 0.29, 5.3, s * 7.25, 0.77, -14.21), block(4.61, 0.24, 0.58, s * 5.17, 1.78, -16.95));
    for (const x of row(12, 0.38)) stone.push(dye(rod(0.11, 0.09, 1, 5.17 * s + x, 0.66, -16.95, 7), ivory));
  }
  for (let k = 0; k < 4; k++) stone.push(block(5.8, 2.17 + 0.17 * k, 2.5 - k * 0.46, 0, -0.915 + 0.085 * k, -17.5 + k * 0.23));
  // The reliefs on the attic sit within rectangular frames.
  for (const x of row(3, 5.38)) {
    stone.push(block(4.49, 1.42, 0.37, x, 7.37, -11.87, ivory), block(4.24, 1.21, 0.21, x, 7.37, -11.99, 0xb49c87));
    for (const offset of row(3, 0.68)) stone.push(figure(white, Math.sign(offset)).scale(0.95, 0.95, 0.46).translate(x + offset, 6.86, -12.13));
    stone.push(block(4.46, 0.75, 1.1, x, 8.7, -11.32), block(4.74, 0.24, 1.24, x, 9.1, -11.32));
  }
  for (const x of [-2.74, 2.74]) {
    stone.push(roundel(x, 7.36, -12.28, 0.57, ivory, 0.11), roundel(x, 7.36, -12.31, 0.4, lime, 0.07));
  }
  for (const s of sides) {
    stone.push(block(0.4, 1.75, 0.45, s * 2.86, 1.47, -16.94), ball(2.86 * s, 2.45, -16.94, 0.24, ivory));
    for (const z of row(3, 1.42)) stone.push(block(0.28, 4, 1.34, s * 7.55, 3.74, z - 8.72, ivory), block(0.32, 3.76, 1.06, s * 7.58, 3.74, z - 8.72, rosa));
    stone.push(block(1.1, 1.73, 0.64, s * 2.74, 1.2, -12.05, lime));
  }
  for (const s of sides) {
    for (const z of row(11, 0.43)) stone.push(dye(rod(0.1, 0.083, 0.89, 7.23 * s, 0.88, z - 14.3, 8), ivory));
    stone.push(block(0.54, 0.21, 5.31, 7.23 * s, 1.82, -14.3), block(0.71, 1.35, 0.71, 7.23 * s, 1.31, -16.86));
    for (const x of [2.71, 7.23]) stone.push(block(1.32, 1.62, 0.68, s * x, 7.35, -11.91));
  }
  // A wrought gate closes the gap between the two balustrades.
  for (const x of row(21, 0.25)) {
    metal.push(block(0.05, 1.64, 0.09, x, 1.62, -16.95, bronze),
      dye(rod(0.067, 0.015, 0.19, x, 2.42, -16.95, 6), gold));
  }
  for (const y of [0.94, 1.32, 2.06, 2.34]) metal.push(block(5.41, 0.084, 0.11, 0, y, -16.97, bronze));
  stone.push(block(1.86, 4.4, 0.64, 0, 2.33, 6.34, shadow), door(1.66, 4.1).rotateY(pi).translate(0, 0, 6.67));
  const angel = made(gilt, 'gold');
  angel.name = 'Gabriel';
  return group(made(brick, 'brick'), made(stone, 'stone'), made(metal, 'copper'), angel);
}

export const ITALY: Landmark[] = [
  { name: "St. Peter's Basilica", lat: 41.90217, lon: 12.45368, clear: 75, look: 89.3, body: [basilica], build: sanPietro, move: lit(0.72, 100) },
  // A second clearance circle over the steps spares the Sistine Chapel and the sacristy.
  { name: "St. Peter's steps", lat: 41.902169, lon: 12.455115, clear: 47.7, look: 89.3, body: [rect(90, 17.8, -1.78, 0.9), rect(5, 6, 44.22, -5), rect(5, 6, -47.78, -5)], build: steps, move: lit(0.57, 24) },
  { name: 'Vatican Obelisk and Bernini’s colonnades', lat: 41.902238, lon: 12.457151, clear: 84, look: 89.3, body: [rect(10.8, 10.8, 0, -9), ...colonnade.map(([x, z]) => ngon(0.88, 8, 0, x, z - 9))], build: obelisk, move: lit(0.68, 45) },
  {
    name: 'Pantheon', lat: 41.89863, lon: 12.47683, look: 356.45, clear: 44, build: pantheon, move: lit(0.64, 48),
    body: [ngon(28.8, 48, 0, 0, 8.44), rect(36, 19, 0, -18.46), rect(48.5, 17.8, 0, 32.5), ...shaftPositions.map(([x, z]) => rect(2.1, 2.1, x, z))]
  },
  {
    name: 'Florence Cathedral – Santa Maria del Fiore', lat: 43.773103, lon: 11.25675, clear: 51.8, look: 271.8, build: fiore, move: lit(0.68, 92),
    body: [rect(44.7, 91, 0, -47), oct(30, 0, 16), ...apses.map(([x, z]) => oct(20, x, z)), ...tribunes.map(([x, z]) => ngon(5.55, 12, 0, x, z))]
  },
  { name: 'Giotto’s Campanile', lat: 43.772851, lon: 11.255697, clear: 10, look: 1.9, body: [rect(14.3, 14.6)], build: giotto, move: lit(0.62, 84) },
  { name: 'Leaning Tower of Pisa', lat: 43.723008, lon: 10.396632, clear: 10, look: 310, body: [ngon(8.26, 16), rect(3.04, 1.24, 0, -8.63)], build: pisa, move: lit(0.66, 48) },
  { name: 'Milan Cathedral – Duomo di Milano', lat: 45.464185, lon: 9.191611, clear: 82, look: 270.4, build: milan, move: lit(0.67, 91), body: [milanBody()] },
  {
    name: "St Mark's Campanile", lat: 45.434036, lon: 12.339047, clear: 19, look: 70.3, build: sanMarco,
    move(o, time, night) {
      flood(o, night, 0xffe5bf, 0.57, 72);
      // Gabriel is a weather vane, turning on a vertical spindle.
      o.getObjectByName('Gabriel')!.rotation.y = 0.48 * Math.sin(time * 0.15) + 0.12 * Math.sin(time * 0.65);
    },
    body: [rect(12.55, 12.55), rect(15.2, 11.4, 0, -11.7), rect(5.8, 1.5, 0, -18.05)]
  },
];
