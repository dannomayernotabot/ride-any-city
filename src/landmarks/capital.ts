import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, copies, dye, Facade, flood, group, join, lathe, lights, made, ngon, type P2, type Parts, plate, prism, rect, rod, shine } from './kit';

const TAU = 2 * Math.PI, marble = 0xe4e0d6, trim = 0xeeeae1, shade = 0xbcb5a7;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c = marble) => dye(box(w, h, d, x, y, z), c);
const shape = (points: P2[]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
const row = (n: number, span: number) => Array.from({ length: n }, (_, i) => (i / (n - 1) - 0.5) * span);
const ring = (n: number, r: number, offset = 0) => Array.from({ length: n }, (_, i) => {
  const turn = (i + offset) * TAU / n;
  return { x: r * Math.sin(turn), z: r * Math.cos(turn), turn };
});
const oval = (x: number, y: number, z: number, w: number, h: number, d: number, c: number) => dye(new THREE.SphereGeometry(1, 10, 7).scale(w, h, d).translate(x, y, z), c);

/** A stair in section, with solid cheeks either side. */
function flight(p: Parts, w: number, z: number, run: number, low: number, high: number, n: number, cheek: number, c = marble) {
  const side: P2[] = [[-z, -2], [-z - run, -2]];
  for (let i = n; i > 0; i--) {
    const y = low + (high - low) * i / n;
    side.push([-z - run * i / n, y], [-z - run * (i - 1) / n, y]);
  }
  p.push(plate(shape(side), w, -w / 2, c).rotateY(Math.PI / 2));
  for (const s of [-1, 1]) {
    const edge = shape([[-z, -2], [-z - run, -2], [-z - run, high + 0.6], [-z, low + 0.8]]);
    p.push(plate(edge, cheek, s * (w + cheek) / 2 - cheek / 2, c).rotateY(Math.PI / 2));
  }
}

/** The tympanum is set back from both sloping cornices. */
function pediment(p: Parts, w: number, y: number, rise: number, z: number, deep: number, relief = false) {
  const a = w / 2, t = w * 0.017;
  p.push(plate(shape([[-a, y], [0, y + rise], [a, y]]), deep, z, relief ? 0xcfc8bb : marble),
    block(w + t, t, deep + t, 0, y, z + deep / 2, trim));
  for (const s of [-1, 1]) {
    for (const [h, d, c] of [[t, t, marble], [t * 0.48, t * 1.7, trim]]) {
      p.push(dye(box(Math.hypot(a, rise) + h, h, deep + d).rotateZ(-s * Math.atan2(rise, a)).translate(s * a / 2, y + rise / 2 + (c === trim ? t * 0.55 : 0), z + deep / 2), c));
    }
  }
  if (relief) for (let i = -6; i <= 6; i++) {
    const x = i * w / 16.4, h = (rise - t) * (1 - Math.abs(x) / a) * (i % 2 ? 0.7 : 0.85);
    const lean = x + Math.sin(i) * t * 0.75, shoulder = y + h * 0.76, waist = y + h * 0.48;
    p.push(prism(rect(w / 21, t, x, z), y + t * 0.44, waist, marble, rect(t * 1.2, t, x, z)),
      dye(bar([x, waist, z], [lean, shoulder, z], t * 0.62, t * 0.86, 7), marble),
      dye(new THREE.SphereGeometry(1, 7, 5).scale(t * 0.52, t * 0.65, t * 0.63).translate(lean, shoulder + t * 0.64, z - t * 0.14), trim));
    for (const s of [-1, 1]) p.push(dye(bar([lean + s * t * 0.56, shoulder, z - 0.09],
      [x + s * t * 1.55, waist + Math.sin(i + s) * h * 0.23, z - 0.14], t * 0.35, t * 0.21, 5), trim));
  }
}

function flag(x: number, y: number, z: number, h: number) {
  const p: Parts = [], w = h * 0.45, step = w / 1.9 / 13;
  for (let i = 0; i < 13; i++) {
    const start = i < 7 ? 0.4 : 0;
    p.push(dye(new THREE.PlaneGeometry(w * (1 - start), step, i < 7 ? 12 : 20).translate(w * (1 + start) / 2, -(i + 0.5) * step, 0), i % 2 ? 0xffffff : 0xb52237));
  }
  p.push(dye(new THREE.PlaneGeometry(w * 0.4, step * 7, 8, 7).translate(w * 0.2, -step * 3.5, 0), 0x223761));
  for (let i = 0; i < 9; i++) for (let j = 0; j < (i % 2 ? 5 : 6); j++) {
    for (const side of [-1, 1]) p.push(dye(new THREE.CircleGeometry(step * 0.21, 5).translate((j + 0.5 + (i % 2) * 0.5) * w / 15, -step * (0.7 + i * 0.7), side * 0.025), 0xffffff));
  }
  const cloth = made(p, 'paint');
  cloth.userData.sewn = cloth.geometry.attributes.position.array.slice(); cloth.rotation.y = Math.PI; cloth.name = 'flag'; cloth.position.set(x, y + h - 0.24, z);
  return group(made([dye(rod(0.085, 0.047, h, x, y, z), trim), oval(x, y + h, z, 0.12, 0.12, 0.12, 0xd2a049)], 'paint'), cloth);
}
function breeze(o: THREE.Object3D, time: number, night: number) {
  flood(o, night, 0xffefd6, 0.85, 95); shine(o, night);
  o.traverse((m) => {
    if (m.name !== 'flag') return;
    const g = (m as THREE.Mesh).geometry, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setZ(i, m.userData.sewn[i * 3 + 2] + x * (0.14 * Math.sin(x * 2.3 - time * 4) + 0.045 * Math.sin(x * 4 - time * 6 + p.getY(i))));
    }
    p.needsUpdate = true; g.computeVertexNormals();
  });
}

function capitol() {
  const walls = new Facade(), p: Parts = [], iron: Parts = [], roofs: Parts = [], bronze: Parts = [], grey = 0x778187;
  const bay = { style: 'plaster', colour: marble, bay: 4.15, floor: 6, above: true, seed: 0.018 } as const;
  function wing(x: number, z: number, w: number, d: number, top: number) {
    const plan = rect(w, d, x, z);
    walls.ring(plan, 0.4, 7.5, { ...bay, style: 'hall', colour: 0xcfc8ba }).ring(plan, 7.5, top - 2.2, bay);
    for (const [y, h, b, c] of [[-0.6, 2.8, 0.55, shade], [6.95, 0.5, 0.45, marble], [7.5, 0.6, 1, trim], [top - 2, 0.6, 0.48, marble], [top - 1.25, 1, 0.3, 0xd8d3c8], [top - 0.58, 0.45, 1.25, trim], [top, 0.8, 0.28, marble]]) p.push(block(w + b, h, d + b, x, y, z, c));
  }
  // The old chambers, their links to the new wings, and the projecting centre of the west front.
  wing(0, 1.5, 53, 65, 21.2);
  wing(0, 35, 32, 5, 21);
  for (const s of [-1, 1]) {
    wing(s * 39.8, -6.3, 27, 47.8, 21.18);
    wing(s * 60.5, -8.2, 15, 31, 20.9);
    roofs.push(dye(rod(11.3, 2.9, 3.65, s * 39.5, 21.45, 0, 24), grey), dye(rod(2.9, 2.6, 2, s * 39.5, 25, 0), 0x9fa7a6));
    const x = s * 89.5;
    wing(x, -2, 44, 68, 21.3);
    for (const dx of row(6, 15.6)) roofs.push(block(0.17, 0.31, 30.6, x + dx, 24.65, -2, 0x566364));
    roofs.push(prism(rect(43, 67, x, -2), 21.65, 24.2, grey, rect(31, 53, x, -2)), block(17, 0.65, 31, x, 24.35, -2, 0x99a7aa));
  }
  const column = join([block(1.85, 0.48, 1.85, 0, 8.16, 0), lathe([[0.9, 8.38], [0.9, 8.63], [0.71, 8.8], [0.6, 18.1], [0.85, 18.8]], trim, 10), block(1.84, 0.44, 1.84, 0, 18.96, 0)]);
  function porch(x: number, z: number, turn: number, w: number, d: number, n: number, gable: boolean, run = 0) {
    const q = [block(w, 10, d, 0, 3, d / 2, 0xd2cbbc), block(w + 0.8, 0.45, d + 0.5, 0, 7.82, d / 2, trim),
      block(w, 1.82, d, 0, 20, d / 2), block(w + 0.5, 0.38, d + 0.3, 0, 19.54, d / 2, trim), block(w + 1, 0.46, d + 0.7, 0, 21, d / 2, trim)];
    q.push(...copies(column, row(n, w - 2.5).map((x) => ({ x, z: 1.25 }))));
    if (run) {
      const back = d - (x ? 1 : 0);
      for (const dx of [-6.15, 0, 6.15]) {
        q.push(block(3.8, 6.05, 0.5, dx, 11, back - 0.13), block(4.3, 0.42, 0.96, dx, 13.92, back - 0.3, trim));
        bronze.push(block(2.75, 5.4, 0.28, dx + x, 10.72, z + back - 0.45, 0x534434));
        for (const side of [-1, 1]) for (let j = 0; j < 3; j++) bronze.push(block(1.06, 1.46, 0.12, dx + x + side * 0.68, 9 + j * 1.75, z + back - 0.63, 0x766045));
      }
      q.push(...copies(column, [-1, 1].map(s => ({ x: s * (w / 2 - 1.25), z: d - 2.3 }))));
    }
    if (gable) pediment(q, w, 21.25, 3.75, 0, d, true);
    if (run) {
      flight(q, w - 3, -run, run, 0, 8, 46, 1.5);
      for (const sign of [-1, 1]) q.push(block(2, 1.65, 2.3, sign * (w / 2 - 0.72), 0.68, -run + 0.6));
    }
    p.push(join(q).rotateY(turn).translate(x, 0, z));
  }
  porch(0, -38, 0, 24, 7, 8, true, 14.5);
  porch(0, 43.5, Math.PI, 32.5, 6.2, 10, false);
  for (const [x, w, z] of [[0, 32.5, 43.5], [89.5, 33.4, 39.3], [-89.5, 33.4, 39.3]]) {
    walls.ring(rect(w, 0.24, x, z), 0.5, 7.65, { ...bay, style: 'hall', colour: 0xd2cbbc, bay: 3.68, skip: [0, 1, 3] });
    p.push(block(w + 0.34, 0.82, 0.54, x, 0.27, z, shade));
  }
  // Small piers, coping and rails break up the long roof line.
  for (const s of [-1, 1]) {
    for (const [x, z, w] of [[39.8, -29.9, 26.8], [39.8, 17.3, 26.8], [89.5, 38.9, 33], [19.4, -31, 14.5], [8, 43.1, 15.6]]) {
      p.push(block(w, 0.23, 0.62, x * s, 22.64, z, trim), block(w, 0.31, 0.6, x * s, 21.45, z));
      for (const dx of row(Math.round(w / 0.65), w - 0.45)) p.push(block(0.25, 1, 0.3, (x + dx) * s, 22.05, z));
      for (const dx of row(Math.round(w / 4) + 1, w - 0.45)) p.push(block(0.7, 1.48, 0.71, (x + dx) * s, 21.98, z));
    }
    for (const [x, z, w, n] of [[39.8, -30.2, 27, 7], [39.8, 17.6, 27, 7], [0, -31, 53, 13], [0, 34, 53, 13], [89.5, -36, 44, 11]]) {
      for (const dx of row(n, w - w / n)) {
        const u = x + dx;
        if ((!x && u < 12) || (x > 80 && Math.abs(dx) < 12)) continue;
        p.push(block(2.53, 0.31, 0.67, s * u, 12.31, z, trim), block(2, 0.23, 0.48, s * u, 8.17, z), block(2, 0.25, 0.47, s * u, 13.85, z));
      }
    }
  }
  for (const s of [-1, 1]) {
    const x = s * 89.5;
    porch(x, -44, 0, 25, 9, 8, true, 20);
    porch(x, 39.3, Math.PI, 33.4, 8, 10, false);
    porch(s * 114.5, -1, -s * Math.PI / 2, 38, 4, 10, false);
  }
  // The drum is two storeys. Its lower colonnade stands clear of the window wall.
  p.push(prism(ngon(22.4, 8, Math.PI / 8), 21.5, 26.9, marble));
  walls.ring(ngon(15.1, 36), 26.8, 39, { ...bay, style: 'hall', floor: 12 }).ring(ngon(15.65, 36), 40, 49.4, { ...bay, style: 'hall', floor: 10 });
  const post = join([lathe([[0.86, 27], [0.84, 27.6], [0.66, 28], [0.54, 37.4], [0.77, 38.1]], trim, 10), block(1.6, 0.5, 1.6, 0, 38.3, 0)]);
  iron.push(...copies(post, ring(36, 17.7)), ...copies(block(0.76, 8.5, 0.73, 0, 44.7, 0, trim), ring(36, 15.85)));
  for (const [r, y, h, c] of [[19.5, 26.4, 0.8, trim], [19, 38.4, 1, marble], [19.45, 39.4, 0.55, trim], [18.8, 39.95, 0.72, marble], [16.38, 40.5, 1.9, marble], [16.62, 42.4, 0.32, trim], [16.55, 48.8, 1.2, marble], [16.92, 50, 0.53, trim], [15, 50.5, 1.4, marble]]) iron.push(dye(rod(r, r, h, 0, y, 0, 48), c));
  // Raised seams follow the curve all the way up to the lantern.
  const curve: P2[] = [[14.45, 51.8], [14.1, 54.5], [13.35, 57], [12.15, 59.55], [10.45, 62], [8.35, 64.1], [5.65, 66], [3.5, 67]];
  iron.push(lathe(curve, 0xd9d9d4, 72));
  const rib = new THREE.Shape();
  curve.forEach(([r, y], i) => i ? rib.lineTo(r + 0.34, y + 0.22) : rib.moveTo(r + 0.34, y));
  for (const [r, y] of [...curve].reverse()) rib.lineTo(r - 0.12, y - 0.12);
  iron.push(...copies(plate(rib, 0.34, -0.17, trim), ring(36, 0)),
    lathe([[4.8, 65.9], [5.4, 66.5], [5.4, 67.3], [3.6, 67.5], [3.6, 69.5], [4, 69.8], [4, 70.4], [1.85, 70.4], [1.85, 74.8], [3.8, 74.8], [3.8, 75.5], [3.4, 76], [3.3, 76.6], [2.8, 78], [1.6, 79], [1.5, 80.6], [0, 80.6]], trim, 32),
    ...copies(dye(rod(0.29, 0.26, 4.5, 0, 70.35, 0, 8), marble), ring(12, 2.94)));
  iron.push(...copies(block(0.61, 0.42, 1.1, 0, 39.2, 0, trim), ring(72, 18.92)),
    ...copies(block(0.58, 0.54, 1.3, 0, 49.78, 0, trim), ring(72, 16.34)));
  const patina = 0x434c49;
  bronze.push(dye(rod(1.45, 1.1, 1.35, 0, 80.5, 0, 16), patina), lathe([[1.04, 81.7], [0.68, 84.6], [0.84, 85.5], [0.33, 85.85], [0.49, 86.4], [0.42, 86.9], [0.14, 87.6], [0, 87.6]], patina, 10),
    oval(0.82, 83.66, -0.32, 0.53, 1.22, 0.28, patina), dye(bar([-0.6, 85.5, 0], [-1, 84, -0.45], 0.28), patina), dye(bar([-1, 84.3, -0.45], [-0.88, 81.8, -0.5], 0.1), patina));
  return group(walls.mesh(), made(p, 'stone'), made(iron, 'paint'), made(roofs, 'copper'), made(bronze, 'copper'), flag(0, 23.6, -35.7, 10));
}

/** Cut the hollows into the shaft itself so that the flutes catch the light from either side. */
function shaft(r: number, y: number, h: number, flutes: number, c: number) {
  const edge: P2[] = [];
  for (let i = 0; i < flutes * 3; i++) {
    const a = i * TAU / (flutes * 3), d = r * (i % 3 ? 0.957 : 1);
    edge.push([Math.cos(a) * d, Math.sin(a) * d]);
  }
  return prism(edge, y, y + h, c, edge.map(([x, z]) => [x * 0.82, z * 0.82]));
}

function seatedLincoln() {
  const p: Parts = [], c = 0xfffcf1, folds = 0xdad5c8, seat = 0xe7e1d6;
  // The high chair back and the bundles of rods under the arms.
  p.push(block(3.8, 2.1, 2.35, 0, 1.07, 0.78, seat), block(3.95, 4.16, 0.57, 0, 2.09, 1.72, seat),
    block(4.08, 0.23, 2.4, 0, 2.06, 0.76, c));
  for (const s of [-1, 1]) {
    const a = s * 1.54, k = s * 0.88, foot = s > 0 ? -1.92 : -1.38;
    p.push(block(0.75, 3.39, 2.62, a, 1.71, 0.32, seat), block(0.85, 0.16, 2.8, a, 3.41, 0.27, c));
    for (const u of row(5, 0.56)) p.push(dye(rod(0.08, 0.08, 3.24, a + u, 0.14, -1, 8), c));
    for (const y of [0.29, 1.64, 3.17]) p.push(block(0.84, 0.12, 0.32, a, y, -1, seat));
    // One foot drawn under the knee, the other one extended.
    p.push(dye(bar([s * 0.51, 2.41, 0.94], [k, 2.31, -1.15], 0.57, 0.47), c),
      oval(k, 2.26, -1.18, 0.47, 0.46, 0.46, c), dye(bar([k, 2.3, -1.16], [s, 0.36, foot], 0.46, 0.34), c),
      oval(s, 0.22, foot - 0.26, 0.36, 0.25, 0.66, folds), oval(s, 0.41, foot, 0.33, 0.34, 0.44, c),
      dye(bar([k, 2.17, -1.59], [s, 0.5, foot - 0.3], 0.075, 0.045), folds));
    p.push(dye(bar([s * 0.91, 4.23, 0.61], [a, 3.7, 0.62], 0.41, 0.315), c),
      oval(a, 3.72, 0.63, 0.33, 0.31, 0.37, c), dye(bar([a, 3.73, 0.6], [a, 3.7, -0.81], 0.3, 0.21), c),
      oval(a, 3.65, -0.94, 0.24, 0.21, 0.32, c));
    for (const u of row(4, 0.3)) p.push(oval(a + u, 3.53, -1.17, 0.066, s > 0 ? 0.24 : 0.14, 0.12, c));
    p.push(dye(bar([s * 0.77, 4.46, 0.29], [0, 3.12, -0.24], 0.18, 0.08), folds), oval(s * 0.18, 4.38, 0, 0.22, 0.12, 0.11, folds));
  }
  p.push(oval(0, 3.32, 0.59, 1.11, 1.23, 0.86, c), oval(0, 4.12, 0.63, 1.16, 0.54, 0.62, c),
    dye(rod(0.37, 0.26, 0.61, 0, 4.32, 0.42), c), oval(0, 5.16, 0.32, 0.42, 0.58, 0.45, c),
    oval(0, 5.42, 0.44, 0.47, 0.39, 0.46, folds), oval(0, 4.89, 0.03, 0.32, 0.31, 0.23, folds),
    oval(0, 5.11, -0.126, 0.085, 0.17, 0.115, c));
  for (const s of [-1, 1]) p.push(oval(s * 0.42, 5.09, 0.25, 0.085, 0.14, 0.08, c),
    oval(s * 0.17, 5.25, -0.07, 0.166, 0.055, 0.084, c), oval(s * 0.17, 5.17, -0.089, 0.085, 0.027, 0.028, shade),
    oval(s * 0.32, 5.02, 0.16, 0.084, 0.24, 0.19, folds));
  return join(p);
}

function dedication() {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!;
  canvas.width = 1024; canvas.height = 512;
  ctx.fillStyle = '#514a40'; ctx.font = '44px Georgia'; ctx.textAlign = 'center';
  ['IN THIS TEMPLE', 'AS IN THE HEARTS OF THE PEOPLE', 'FOR WHOM HE SAVED THE UNION', 'THE MEMORY OF ABRAHAM LINCOLN', 'IS ENSHRINED FOREVER'].forEach((line, i) => ctx.fillText(line, 512, 112 + i * 80));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(9, 4.36).rotateY(Math.PI).translate(0, 18.28, 11.88), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}

function lincolnMemorial() {
  const p: Parts = [], base: Parts = [], hall: Parts = [], pink = 0xbca99b;
  // The terrace and three very deep courses below the colonnade are cut back for the stairs.
  for (const [w, d, low, high, c] of [[78.3, 57, -2, 4.5, pink], [78.6, 57.3, 4.5, 4.9, 0xd1c2b5], [61.6, 40.35, 4.9, 5.7, shade], [60, 39, 5.7, 6.5, marble], [58.4, 37.6, 6.5, 7.3, marble]]) {
    const a = w / 2, b = d / 2;
    base.push(prism([[-a, -b], [-14, -b], [-14, -18.4], [14, -18.4], [14, -b], [a, -b], [a, b], [-a, b]], low, high, c));
  }
  flight(base, 25, -38, 13.5, 0, 4.9, 32, 1.5, 0xd3c1b3);
  base.push(block(28, 6.9, 1.5, 0, 1.45, -23.75, 0xd3c1b3));
  flight(p, 25, -23, 4.6, 4.9, 7.3, 15, 1.5);
  for (const s of [-1, 1]) {
    const x = s * 15.9;
    base.push(block(3.8, 7.6, 8, x, 1.8, -30, pink), block(4.1, 0.4, 8.3, x, 5.7, -30, 0xd1bbae));
    p.push(lathe([[1.33, 5.88], [1.33, 6.21], [0.58, 6.28], [0.43, 7.77], [1.03, 8], [1.24, 8.6], [1.38, 8.73], [1.38, 8.98], [0, 9.02]], 0xd5beb0, 24).translate(x, 0, -31.9));
    for (const a of ring(3, 1)) p.push(dye(bar([x + a.x, 6.1, -31.9 + a.z], [x + a.x * 1.23, 8.9, -31.9 + a.z * 1.23], 0.16, 0.22), pink));
  }
  const doric = join([shaft(1.13, 7.28, 12.34, 20, marble),
    lathe([[0.92, 19.48], [1.01, 19.55], [1.01, 19.74], [1.2, 19.94], [1.29, 20.23]], marble, 24), block(2.64, 0.52, 2.64, 0, 20.45, 0, trim)]);
  for (const s of [-1, 1]) {
    p.push(...copies(doric, row(12, 54).map(x => ({ x, z: s * 16.96 }))), ...copies(doric, row(8, 33.92).slice(1, -1).map(z => ({ x: s * 27, z }))),
      doric.clone().translate(s * 2.46, 0, -12.94));
    hall.push(block(14.8, 13.5, 1.75, s * 14.46, 14, -12.8, 0xcfc6b4), block(1.6, 13.5, 25.6, s * 21.05, 14, 0, 0xcfc6b4));
    for (const z of row(4, 16)) hall.push(dye(rod(0.86, 0.72, 13.5, s * 9, 7.25, z, 16), 0xc5bca9), block(2.3, 0.77, 2.3, s * 9, 20.3, z, marble));
  }
  hall.push(block(43.7, 13.5, 1.7, 0, 14, 12.8, 0xcfc6b4), block(14.2, 1.8, 1.75, 0, 19.85, -12.8, shade),
    block(7.3, 0.45, 6, 0, 7.51, 4.5, pink), block(6.3, 2.5, 5.6, 0, 8.95, 4.5, 0xbda99b), block(6.75, 0.42, 5.94, 0, 10.34, 4.5, trim));
  for (const [w, d, y, h, c] of [[57.3, 37.1, 21.15, 1, marble], [57.8, 37.6, 21.68, 0.19, trim], [57.25, 37, 22.63, 1.79, 0xd7d1c6], [58.3, 38, 23.6, 0.35, marble], [59, 38.7, 24, 0.54, trim], [44, 27.6, 26.05, 3.7, marble], [44.7, 28.3, 27.96, 0.44, trim]]) p.push(block(w, h, d, 0, y, 0, c));
  for (const [n, w, z, turn] of [[12, 54, 18.54, 0], [8, 33.9, 28.66, Math.PI / 2]]) {
    const panel: Parts = [];
    for (const x of row(n, w)) {
      for (const dx of [-0.36, 0, 0.36]) panel.push(block(0.29, 1.76, 0.22, x + dx, 22.6, z, trim));
      panel.push(block(1.2, 0.22, 0.35, x, 23.4, z, marble));
    }
    for (const x of row(n * 4, w + 2.6)) panel.push(block(0.45, 0.28, 0.45, x, 23.35, z + 0.15, trim));
    const frieze = join(panel).rotateY(turn);
    p.push(frieze, frieze.clone().rotateY(Math.PI));
  }
  // Wreaths and garlands on the attic.
  for (const [n, w, z, turn] of [[11, 40, 13.82, 0], [7, 24, 22.02, Math.PI / 2]]) {
    const q: Parts = [];
    for (const x of row(n, w)) {
      q.push(dye(new THREE.TorusGeometry(0.46, 0.115, 5, 12).translate(x, 26.87, z), 0xd3cbbd));
      if (x < w / 2) for (const s of [-1, 1]) q.push(dye(bar([x + 2, 26.11, z], [x + 2 + s * 1.8, 26.68, z], 0.16, 0.09, 5), 0xd3cbbd));
    }
    const swags = join(q).rotateY(turn);
    p.push(swags, swags.clone().rotateY(Math.PI));
  }
  p.push(block(44.25, 0.21, 27.85, 0, 25, 0, trim), block(44.48, 0.22, 28.08, 0, 27.56, 0, trim));
  hall.push(block(13.2, 12.8, 0.32, 0, 13.74, 12.08, 0xb4a996));
  for (const s of [-1, 1]) hall.push(block(0.52, 12.9, 0.55, s * 6.63, 13.76, 11.94, marble));
  const statue = made([seatedLincoln().translate(0, 10.54, 4.7)], 'stone');
  (statue.material as THREE.MeshStandardMaterial).emissive.setHex(0x746d61);
  const roof: Parts = [];
  for (const x of [-13.6, 0, 13.6]) roof.push(prism(rect(12.8, 23, x), 28.1, x ? 29.38 : 30, 0x84908b, rect(0.32, 22.5, x)));
  return group(made(base, 'stone'), made(p, 'stone'), made(roof, 'copper'), made(hall, 'stone'), statue, dedication());
}

function ionic(r: number, y: number, h: number, flutes: number) {
  const top = y + h;
  const p = [block(2.85 * r, 0.35 * r, 2.85 * r, 0, y + 0.165 * r, 0, trim),
    lathe([[1.35 * r, y + 0.3 * r], [1.37 * r, y + r * 0.59], [1.12 * r, y + r * 0.71], [1.18 * r, y + r * 0.9], [r, y + r]], marble, 12),
    shaft(r, y + r, h - 2.2 * r, flutes, trim), lathe([[0.81 * r, top - r * 1.3], [1.01 * r, top - r], [1.12 * r, top - r * 0.84], [1.12 * r, top - r * 0.36]], marble, 12),
    block(2.77 * r, 0.42 * r, 2.56 * r, 0, top - r * 0.2, 0, trim)];
  for (const s of [-1, 1]) {
    p.push(dye(new THREE.CylinderGeometry(0.43 * r, 0.43 * r, 2.58 * r, 12).rotateX(Math.PI / 2).translate(s * r, top - 0.77 * r, 0), marble));
    for (const k of [-1, 1]) p.push(dye(new THREE.CircleGeometry(r * 0.24, 10).translate(s * r, top - 0.77 * r, k * 1.31 * r), shade));
  }
  return join(p);
}

function whiteHouse() {
  const p: Parts = [], metal: Parts = [], lamps: Parts = [], walls = new Facade(), white = 0xf1eee7, slate = 0x777e80;
  const bay = { style: 'plaster', bay: 4.73, floor: 6, above: true, colour: white, seed: 0.018 } as const;
  const main = rect(52.1, 26.5);
  walls.ring(main, 0.1, 3.72, { ...bay, colour: 0xd4cfc4 }).ring(main, 3.72, 10.38, bay).ring(main, 10.38, 15.52, bay);
  for (const [y, h, e, c] of [[-0.7, 2.6, 0.45, shade], [3.33, 0.3, 0.46, marble], [3.68, 0.42, 0.8, white], [10.36, 0.21, 0.26, white], [15.77, 0.7, 0.42, marble], [16.3, 0.44, 1.24, trim], [16.64, 0.25, 1.7, white]]) p.push(block(52.1 + e, h, 26.5 + e, 0, y, 0, c));
  // Alternate segmental and triangular hoods over the tall State Floor windows.
  for (const [n, w, z, a] of [[11, 52.1, 13.25, 0], [11, 52.1, 13.25, Math.PI], [6, 26.5, 26.05, Math.PI / 2], [6, 26.5, 26.05, -Math.PI / 2]]) {
    const q: Parts = [];
    row(n, w - w / n).forEach((x, i) => {
      if (n === 11 && i === 5) return;
      q.push(block(2.35, 0.22, 0.53, x, 4.55, -z, trim), block(2.62, 0.25, 0.72, x, 9.35, -z, trim), block(2.21, 0.2, 0.47, x, 11, -z, white),
        block(2.17, 0.19, 0.4, x, 14.68, -z, white));
      for (const s of [-1, 1]) q.push(block(0.22, 4.79, 0.22, x + s * 0.98, 6.95, -z, trim), block(0.26, 0.45, 0.42, x + s * 0.97, 9.04, -z, marble));
      const hood = i % 2 ? shape([[-1.29, 0], [0, 0.56], [1.29, 0]]) : new THREE.Shape();
      if (!(i % 2)) {
        hood.moveTo(-1.29, 0); hood.quadraticCurveTo(0, 1, 1.29, 0); hood.closePath();
      }
      q.push(plate(hood, 0.43, -z - 0.39, trim).translate(x, 9.43, 0));
    });
    q.push(block(w, 0.24, 0.52, 0, 17.97, -z, white), block(w, 0.21, 0.48, 0, 16.83, -z, trim));
    for (const x of row(n * 9, w - 0.4)) q.push(block(0.18, 0.96, 0.23, x, 17.4, -z, white), block(0.2, 0.25, 0.56, x, 15.99, -z - 0.19, white));
    for (const x of row(n + 1, w - 0.6)) q.push(block(0.63, 1.41, 0.64, x, 17.44, -z, white));
    p.push(join(q).rotateY(a));
  }
  metal.push(prism(rect(45.1, 19.5), 16.73, 21, slate, rect(33, 7.5)));
  for (const s of [-1, 1]) for (const [dx, z] of [[6.7, -8], [12.9, -8], [4.6, 6.9], [12.9, 6.9]]) {
    const x = s * dx;
    p.push(block(1.86, 5.34, 2.09, x, 19.34, z, white), block(2.16, 0.25, 2.39, x, 22, z, trim), block(1.78, 0.92, 2.07, x, 22.47, z, white),
      block(2.04, 0.18, 2.35, x, 22.93, z, trim));
    metal.push(block(1.58, 0.23, 1.73, x, 22.48, z, 0x434849));
  }
  // The drive passes under the north portico, between the front pair of rows.
  const north = ionic(0.59, 1.76, 12.85, 20);
  p.push(block(16.35, 1.53, 12.64, 0, 15.35, -19.54, white), block(16.72, 0.32, 12.98, 0, 15.17, -19.54, trim),
    block(17.14, 0.43, 13.03, 0, 16.24, -19.54, trim));
  pediment(p, 16.92, 16.58, 3.44, -26, 12.9);
  for (const x of [-6.98, -2.41, 2.41, 6.98]) {
    p.push(north.clone().translate(x, 0, -24.86), block(1.84, 3.84, 1.84, x, -0.1, -24.86, marble), block(2, 0.21, 2, x, 1.7, -24.86, trim));
  }
  for (const s of [-1, 1]) for (const z of [-18.55, -15.32]) p.push(north.clone().translate(s * 6.98, 0, z), block(1.88, 3.8, 1.88, s * 6.98, -0.1, z, marble));
  p.push(block(12.45, 5.82, 2.15, 0, 0.91, -14.25, marble));
  flight(p, 10.4, -20.22, 4.9, 0, 3.82, 22, 0.65);
  const fan = shape([[-1.48, 3.8], [1.48, 3.8], [1.48, 7.34]]);
  fan.absarc(0, 7.34, 1.48, 0, Math.PI, false);
  p.push(block(4.08, 9.42, 0.41, 0, 5.46, -13.4, white), block(4.35, 0.38, 1, 0, 9.49, -13.42, trim),
    block(2.06, 3.5, 0.12, 0, 5.54, -13.84, white));
  metal.push(plate(fan, 0.18, -13.76, 0x313335));
  for (let i = 0; i <= 10; i++) {
    const a = i * Math.PI / 10;
    p.push(dye(bar([0, 7.34, -13.81], [1.48 * Math.cos(a), 7.34 + 1.48 * Math.sin(a), -13.81], 0.026, 0.026, 6), trim));
  }
  for (const s of [-1, 1]) for (const y of [4.53, 6.36]) metal.push(block(0.75, 1.39, 0.06, s * 0.5, y, -13.94, 0x292827));
  for (const x of [-4.68, 0, 4.68]) {
    metal.push(dye(rod(0.035, 0.035, 2.3, x, 12.36, -21, 6), 0x36322f), dye(rod(0.42, 0.07, 0.41, x, 12.1, -21, 8), 0x36322f));
    lamps.push(dye(rod(0.31, 0.38, 0.81, x, 11.32, -21), 0xffebbb));
  }
  // South lawn. The two balconies wrap around the bow of the Blue Room.
  const arc = row(7, 2.72).map(((a: number): P2 => [Math.sin(a) * 5.1, 12.38 + Math.cos(a) * 4.05]));
  walls.ring(arc, 3.67, 15.5, { ...bay, bay: 2.5, skip: [6] });
  const bow = row(33, Math.PI).map((a): P2 => [Math.sin(a) * 9.57, 13.15 + Math.cos(a) * 7.56]);
  p.push(prism(bow, -2, 3.76, marble), prism(bow, 14.61, 16.69, white), prism(bow.map(([x, z]) => [x * 0.79, z * 0.97]), 9.93, 10.42, marble));
  const foot = row(10, Math.PI).map((a): P2 => [Math.sin(a) * 9.85, 13.18 + Math.cos(a) * 7.75]);
  walls.ring(foot, 0, 3.66, { ...bay, bay: 3.4, style: 'hall', skip: [9] });
  p.push(prism(foot, 3.47, 3.74, trim));
  const south = ionic(0.55, 3.74, 10.9, 20);
  for (const a of row(6, 2.78)) p.push(south.clone().rotateY(a).translate(Math.sin(a) * 8.45, 0, 13.16 + Math.cos(a) * 6.53));
  for (const s of [-1, 1]) {
    const steps: Parts = [];
    flight(steps, 2.62, -8.38, 8.38, 0, 3.76, 22, 0.32);
    p.push(join(steps).rotateY(-s * 2.23).translate(s * 6.65, 0, 17.9));
  }
  for (const [rx, rz, y] of [[7.4, 6.74, 10.41], [9.33, 7.37, 16.67], [9.37, 7.38, 3.76]]) {
    const arcs = y === 3.76 ? [[-Math.PI / 2, 0.53], [-0.65, 1.3], [1.04, Math.PI / 2 - 1.04]] : [[-Math.PI / 2, Math.PI]];
    for (const [from, sweep] of arcs) {
      const count = Math.ceil(sweep * 16);
      for (const a of row(count + 1, sweep).map(t => t + from + sweep / 2)) p.push(block(0.15, 1, 0.15, Math.sin(a) * rx, y + 0.49, 13.15 + Math.cos(a) * rz, trim));
      p.push(lathe([[0.98, y + 0.92], [1.02, y + 0.92], [1.02, y + 1.09], [0.98, y + 1.09], [0.98, y + 0.92]], trim, count, from, sweep).scale(rx, 1, rz).translate(0, 0, 13.15));
    }
  }
  for (const s of [-1, 1]) {
    metal.push(block(0.075, 1.05, 0.075, s * 4.58, 0.68, -20.02, 0x302d2a), block(0.075, 1.12, 0.075, s * 4.58, 4.34, -15.38, 0x302d2a),
      dye(bar([s * 4.58, 1.16, -20.05], [s * 4.58, 4.87, -15.36], 0.052), 0x302d2a));
  }
  for (const x of row(31, 16)) p.push(block(0.26, 0.26, 0.37, x, 15.94, -25.93, trim));
  return group(walls.mesh(), made(p, 'stone'), made(metal, 'paint'), lights(lamps, 0xffe2a3), flag(0, 20.9, 0, 10.8));
}

function jeffersonMemorial() {
  const p: Parts = [], base: Parts = [], metal: Parts = [], inner: Parts = [], c = 0xe5dfd2;
  // The north stair meets three circular terraces, each with a square extension under the portico.
  for (const [r, half, front, y, h, colour] of [[29.05, 21.4, 32.1, -2, 3.3, 0xc3bab0], [27.65, 19.75, 31.9, 3.28, 3.65, 0xd9d1c5], [25.8, 17.9, 30.4, 3.63, 4, marble]]) {
    const a = Math.PI - Math.asin(half / r);
    const outline = row(65, a * 2).map((t): P2 => [r * Math.sin(t), r * Math.cos(t)]);
    base.push(prism([[-half, -front], ...outline, [half, -front]], y, h, colour));
  }
  flight(base, 30.6, -41.5, 9.44, 0, 3.3, 21, 1.12, 0xd4cabc);
  for (const s of [-1, 1]) base.push(block(2.28, 2.67, 2.64, s * 16.45, 0.04, -40.27, shade),
    block(2.57, 0.31, 2.85, s * 16.45, 1.45, -40.27, trim));
  const col = ionic(0.8, 3.98, 12.57, 12);
  for (const t of row(26, 4.99)) p.push(col.clone().rotateY(t).translate(22.58 * Math.sin(t), 0, 22.58 * Math.cos(t)));
  p.push(...copies(col, row(8, 26.7).map(x => ({ x, z: -28.66 }))));
  for (const s of [-1, 1]) for (const z of [-24.41, -20.83]) p.push(col.clone().translate(s * 13.35, 0, z));
  // Four inscribed walls leave the axes open through to the bronze.
  const inside = ionic(0.71, 3.98, 12.57, 10);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    inner.push(lathe([[15.88, 3.94], [17, 3.94], [17, 16.56], [15.88, 16.56], [15.88, 3.94]], 0xd0c7b6, 16, a - 0.48, 0.96));
    for (const t of [a - 0.48, a + 0.48]) inner.push(block(1.16, 12.56, 1.21, 0, 10.25, 16.43, marble).rotateY(t));
    for (const t of [a - 0.57, a - 0.39, a + 0.39, a + 0.57]) p.push(inside.clone().rotateY(t).translate(Math.sin(t) * 18.75, 0, Math.cos(t) * 18.75));
  }
  // Open underneath. The flat ceiling of the ambulatory stops at the inner cornice.
  p.push(lathe([[14.75, 16.47], [24.08, 16.47], [24.08, 17.45], [24.46, 17.53], [24.46, 17.89], [24.06, 17.89], [24.06, 20.18], [24.6, 20.45], [24.6, 20.96], [25.05, 21.17], [25.05, 21.61], [24.55, 21.7], [24.55, 22.37], [18.74, 24.04], [18.74, 26.87], [19.23, 26.99], [19.23, 27.54], [17.4, 27.65]], c, 72),
    lathe([[14.78, 16.49], [14.78, 19.9], [14.46, 19.99], [14.46, 20.55], [15.31, 20.63], [15.31, 25.6], [14.9, 27.65], [14.3, 29.4], [12.55, 31.6], [10, 33.45], [7.35, 34.76], [4.24, 35.45], [0, 35.73]], 0xcac1af, 64));
  const dome = lathe([[17.78, 27.56], [17.73, 28.28], [17.18, 28.51], [16.49, 30.27], [15.42, 32], [13.91, 33.6], [12, 35.13], [9.57, 36.49], [7.2, 37.47], [4.56, 38.17], [1.35, 38.55], [1.15, 38.92], [0, 39]], 0xc9c4b8, 80);
  p.push(dome, block(30.14, 4.62, 14, 0, 18.82, -23, c), block(30.84, 0.39, 14.5, 0, 17.66, -23, trim),
    block(31.2, 0.6, 14.8, 0, 20.97, -23, trim));
  pediment(p, 31.1, 21.5, 5.92, -30.38, 15.47, true);
  // Carry the dentils of the portico around the circular cornice.
  p.push(...copies(block(0.35, 0.45, 0.55, 0, 20.12, 0, trim), ring(216, 24.22).filter(({ z }) => z > -18.7)));
  for (const x of row(48, 30.3)) p.push(block(0.34, 0.47, 0.88, x, 20.56, -30.1, trim));
  const bronze = 0x414840;
  inner.push(block(4.66, 0.42, 4.66, 0, 4.2, 0, 0x58524e), block(3.72, 2.18, 3.72, 0, 5.43, 0, 0x474139), block(3.94, 0.32, 3.94, 0, 6.61, 0, 0x625952));
  metal.push(lathe([[0.78, 8.24], [0.76, 8.75], [0.62, 9.55], [0.57, 10.79], [0.68, 11.3], [0.22, 11.56], [0.19, 11.83]], bronze, 14).scale(1, 1, 0.7),
    oval(0, 12.07, -0.04, 0.34, 0.49, 0.36, bronze), oval(0, 12.2, 0.15, 0.38, 0.39, 0.33, bronze));
  for (const s of [-1, 1]) metal.push(dye(bar([s * 0.41, 6.76, -s * 0.22], [s * 0.31, 9.65, 0], 0.21, 0.34), bronze),
    oval(s * 0.41, 6.89, -0.22 - s * 0.22, 0.225, 0.18, 0.48, bronze),
    dye(bar([s * 0.52, 11.17, 0], [s * 0.79, 10.22, 0], 0.25, 0.19), bronze),
    dye(bar([s * 0.79, 10.25, 0], [s * 0.72, 9.38, -0.36], 0.2, 0.14), bronze));
  for (const s of [-1, 1]) metal.push(oval(s * 0.72, 9.33, -0.36, 0.16, 0.24, 0.15, bronze),
    oval(s * 0.31, 12.17, 0.03, 0.095, 0.24, 0.17, bronze));
  metal.push(dye(bar([-0.74, 9.54, -0.29], [-0.9, 8.63, -0.52], 0.12), 0x677168));
  metal.push(dye(bar([0.39, 11.24, -0.25], [0, 10.14, -0.46], 0.12, 0.045, 6), 0x69716a),
    dye(bar([-0.39, 11.24, -0.25], [0, 10.14, -0.46], 0.12, 0.045, 6), 0x69716a), oval(0, 12, -0.38, 0.075, 0.12, 0.08, bronze));
  const statue = made(metal, 'copper');
  statue.name = 'Jefferson';
  return group(made(base, 'stone'), made(p, 'stone'), made(inner, 'stone'), statue);
}

export const CAPITAL: Landmark[] = [
  {
    name: 'United States Capitol', lat: 38.889805, lon: -77.009072, look: 90, clear: 116, build: capitol, move: breeze,
    body: [rect(106, 47.8, 0, -6.3), rect(53, 65, 0, 1.5), rect(32, 10, 0, 38.5), rect(24, 18, 0, -43.5), rect(136, 31, 0, -8.2),
      ...[-1, 1].flatMap((s) => [rect(44, 68, s * 89.5, -2), rect(25, 28, s * 89.5, -50), rect(33.4, 7.3, s * 89.5, 35.65), rect(3, 38, s * 113, -1)])],
  },
  {
    name: 'Lincoln Memorial', lat: 38.889271, lon: -77.050171, look: 90, clear: 35, build: lincolnMemorial,
    body: [rect(78.6, 57.3), rect(28, 10, 0, -33), ...[-1, 1].map(s => rect(4, 6, s * 15.9, -31))],
    move(o, _, night) { flood(o, night, 0xffebce, 0.85, 50); },
  },
  {
    name: 'White House', lat: 38.897678, lon: -77.036551, look: 0, clear: 30, build: whiteHouse, move: breeze,
    body: [rect(52.1, 26.5), rect(15.84, 6.97, 0, -16.735), rect(15, 7, 0, 16.75),
      ...[-6.98, -2.41, 2.41, 6.98].map(x => rect(1.84, 1.84, x, -24.86)),
      ...[-1, 1].map((s): P2[] => [[s * 5.6, 19], [s * 7.7, 16.5], [s * 14.3, 21.65], [s * 12.2, 24.15]])],
  },
  {
    name: 'Jefferson Memorial', lat: 38.881383, lon: -77.036554, look: 0, clear: 35, build: jeffersonMemorial,
    body: [ngon(29.05, 48), rect(42.8, 12.8, 0, -25.7), rect(32.84, 9.5, 0, -36.75), ...[-1, 1].map(s => rect(2.28, 2.64, s * 16.45, -40.27))],
    move(o, _, night) { flood(o, night, 0xffedd2, 0.88, 50); flood(o.getObjectByName('Jefferson')!, night, 0xffe6bf, 3.1, 35); },
  },
];
