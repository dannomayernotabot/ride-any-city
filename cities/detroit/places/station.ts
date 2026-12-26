import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { Facade, box, copies, dye, flood, group, lathe, lights, made, plate, prism, rect, shine, type Parts } from '../../../src/landmarks/kit';

// Measure from the tower. Anchor the model 24 m forward in the waiting hall, within
// the first 200 m of the approach even on phones with the shortest draw distance.
const hallZ = 24;
const front = -38.7, stone = 0xc4b9a5, trim = 0xe5dac2, shade = 0x786d60, brick = 0xbfa986;
const bays = [-19.7, 0, 19.7], columns = [4.8, 7, 12.5, 14.7, 24.6, 26.9, 32.7, 36.3].flatMap(x => [-x, x]);
const posts = [16.5, 24.5, 32.5, 40.5];

// Stamp the many little bars and sills into one buffer per material. Zero depth is a facing only.
const block = box(1, 1, 1).toNonIndexed(), face = new THREE.PlaneGeometry().rotateY(Math.PI).toNonIndexed();
class Batch {
  parts: Parts = [];
  rows: number[][] = [];
  add(x: number, y: number, z: number, w: number, h: number, d: number, colour: number) {
    this.rows.push([x, y, z, w, h, d, colour]);
  }
  all() {
    const n = this.rows.reduce((s, r) => s + (r[5] ? block : face).attributes.position.array.length, 0);
    const g = new THREE.BufferGeometry(), c = new THREE.Color();
    const pos = new Float32Array(n), nor = new Float32Array(n), rgb = new Float32Array(n);
    let i = 0;
    for (const [x, y, z, w, h, d, colour] of this.rows) {
      const a = (d ? block : face).attributes, p = a.position.array;
      nor.set(a.normal.array, i);
      c.setHex(colour);
      for (let j = 0; j < p.length; j += 3, i += 3) {
        pos[i] = x + w * p[j]; pos[i + 1] = y + h * p[j + 1]; pos[i + 2] = z + d * p[j + 2];
        c.toArray(rgb, i);
      }
    }
    for (const [key, a] of Object.entries({ position: pos, normal: nor, color: rgb })) g.setAttribute(key, new THREE.BufferAttribute(a, 3));
    return [...this.parts, g];
  }
}

/** The lintel and the reveal above a round-headed window, open below the spring line. */
function arch(w: number, r: number, h: number, depth: number, colour: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(-r, 0); s.absarc(0, 0, r, Math.PI, 0, true);
  s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h);
  return plate(s, depth, 0, colour, 8);
}

function station() {
  const wall = new Batch(), detail = new Batch(), glass = new Batch(), metal = new Batch(), bulbs = new Batch(), sides = new Facade();
  const mass = new Batch(), hall = new Batch(), offices = new Batch(), eaves = new Batch();
  const dark = 0x2a343a, pewter = 0xe4e8dc, roof = 0x687171;

  // Eighteen bays between the two deeper end pavilions. The upper arcade spans two floors.
  for (const end of [-1, 0, 1]) {
    const x = end * 44, w = end ? 17 : 71, z = end ? -16.2 : -8.2, d = end ? 32.5 : 17;
    const top = end ? 70 : 66.4, n = end ? 3 : 18, step = end ? 3.95 : w / n, high = top - 11.8;
    const ring = rect(w, d, x, z + d / 2), head = arch(step, 1.25, 2, 0.48, stone);
    sides.ring(ring, 10, high, { style: 'brick', colour: brick, bay: 3.95, floor: 3.9, above: true, skip: end ? [0] : [0, 1, 3] });
    sides.ring(ring, high, top - 1, { style: 'hall', colour: stone, bay: 3.95, floor: 9, above: true, skip: end ? [0] : [0, 1, 3] });
    wall.add(x, 12.5, z + 0.4, w, 5, 0.8, brick);
    // Solid cores cast an unbroken shadow even where a window is lit.
    mass.add(x, (top + 8) / 2, z + d / 2, w - 0.15, top - 12, d - 1.4, shade);
    const floor = (high - 18) / 10;
    for (let i = 0; i < n; i++) {
      const u = x + (i - (n - 1) / 2) * step;
      glass.add(u, high + 4, z + 0.4, 2.54, 8, 0, 0x263e51);
      glass.add(u, high - 1.5, z + 0.4, 2.54, 3, 0, 0x324b5b);
      metal.add(u, (top + 13) / 2, z + 0.32, 0.105, top - 17, 0, pewter);
      for (let j = 0; j < 10; j++) {
        const y = 15 + j * floor;
        const pane = Math.floor(23 * Math.abs(Math.sin(74 * u + 59 * j) * 4957 % 1));
        (pane > 17 ? offices : glass).add(u, y + (floor + 1) / 2, z + 0.4, 2.54, floor - 1, 0, pane % 3 ? 0x304e62 : 0x42637a);
        detail.add(u, y + 0.5, z + 0.24, 2.55, 1, 0, 0xbdbeb2);
        metal.add(u, y + 1.95, z + 0.28, 2.5, 0.105, 0, 0xaebbc1);
      }
      wall.add(u, high - 2.85, z + 0.15, 2.55, 0.56, 0.36, stone);
      detail.add(u, high + 3.9, z + 0.22, 2.55, 0.83, 0.22, 0x979b95);
      detail.add(u, high + 0.84, z - 0.1, 2.67, 0.16, 0.42, trim);
      for (let j = -3; j <= 3; j++) detail.add(u + j * 0.36, high + 0.54, z - 0.12, 0.13, 0.5, 0, stone);
      wall.parts.push(head.clone().translate(u, top - 5.35, z - 0.06));
    }
    for (let i = 0; i <= n; i++) {
      const edge = !i || i === n, extra = edge && end ? (w - n * step) / 2 : 0;
      const u = x + (i - n / 2) * step, width = (step - 2.5) * (edge ? 0.5 : 1) + extra;
      wall.add(u + (edge ? (i ? 1 : -1) * (extra - width / 2) : 0), (top + 11.65) / 2, z + 0.35, width, top - 18.35, 0.7, brick);
      detail.add(u, high + 4.25, z - 0.22, 0.78, 8.4, 0.55, stone);
      detail.add(u, high + 8.25, z - 0.3, 1.15, 0.46, 0.72, trim);
    }
    for (const [y, h, out, colour] of [[high - 3.2, 0.24, 0.18, stone], [high, 0.64, 0.46, trim], [top - 3.3, 0.42, 0.48, trim],
      [top - 2, 2.2, 0.16, stone], [top - 0.42, 0.84, 1.45, trim]]) {
      detail.add(x, y, z + d / 2, w + out * 2, h, d + out * 2, colour);
    }
    // Warm light catches the recessed stone between the brackets under each cornice.
    eaves.add(x, top - 1.1, z + d / 2, w + 1.7, 0.72, d + 1.7, 0xab9a82);
    for (let j = 1; j < w / 1.45; j++) detail.add(x - w / 2 + j * 1.45, top - 1.24, z - 0.59, 0.36, 0.85, 1.1, stone);
  }

  // The low wings continue round to the old train shed. Leave the covered way open at both ends.
  function wing(x: number, z: number, w: number, d: number, h: number, skip: number[]) {
    const ring = rect(w, d, x, z);
    mass.add(x, h / 2 - 0.4, z, w - 0.2, h, d - 1.5, shade);
    sides.ring(ring, -1.5, h - 0.7, { style: 'hall', colour: stone, bay: 4.6, floor: 10, skip });
    detail.add(x, h - 0.38, z, w + 0.7, 0.76, d + 0.7, stone);
    detail.add(x, h + 0.03, z, w - 0.65, 0.12, d - 0.65, roof);
    if (skip.includes(2)) return;
    // Split the tall windows facing the tracks at the same spacing as the facade.
    const n = Math.round(w / 4.6), back = z + d / 2;
    detail.add(x, h - 1.25, back, w, 0.25, 0.55, trim);
    for (let i = 0; i < n; i++) {
      const u = x + w * ((i + 0.5) / n - 0.5);
      for (const s of [-1, 1]) metal.add(u + s * 0.37, (h - 2.4) / 2, back + 0.05, 0.09, h - 3.5, 0, dark);
      for (const y of [2.4, h - 4]) metal.add(u, y, back + 0.09, 2.2, 0.13, 0, dark);
    }
  }
  wing(0, 16, 105, 51, 10.7, [0]);
  wing(0, 53.25, 40, 23.5, 9, [0]);
  // Two runs of pitched glass over the former concourse, a T in plan.
  for (const [w, d, y, z, turn] of [[63, 19, 10.7, 24.5, 0], [31, 23, 9, 49.5, Math.PI / 2]]) {
    const pane = prism(rect(w, d), y, y + 3.6, 0x506879, rect(w, 0.2));
    metal.parts.push(pane.rotateY(turn).translate(0, 0, z));
    const rib = dye(box(0.16, 0.15, Math.hypot(d / 2, 3.6)), dark);
    const n = Math.round(w / 2);
    for (const s of [-1, 1]) {
      const side = rib.clone().rotateX(s * Math.atan(7.2 / d)).translate(0, y + 1.8, s * d / 4).rotateY(turn);
      for (let i = 0; i <= n; i++) {
        const u = w * (i / n - 0.5);
        metal.parts.push(side.clone().translate(turn ? 0 : u, 0, turn ? z + u : z));
      }
    }
  }
  detail.add(-61, 6, 28.5, 17, 0.7, 26, stone);
  for (const z of posts) wall.add(-68.5, 2.4, z, 0.9, 6.6, 0.9, stone);

  const heads = new Map<string, THREE.BufferGeometry>();
  // Round lights in the wings, smaller arches between the three great windows.
  function opening(x: number, z: number, r: number, spring: number, top: number, big: boolean) {
    const depth = big ? 0.94 : 0.54, back = z + depth, base = x === 0 ? 3 : 0.32, n = big ? 12 : 5;
    const key = [r, top - spring, depth].join(',');
    const lintel = heads.get(key) ?? arch(r * 2, r, top - spring, depth, stone);
    heads.set(key, lintel);
    wall.parts.push(lintel.clone().translate(x, spring, z));
    // Reflections lighten towards the crown. Light the hall as one room at night.
    (big ? hall : glass).add(x, (spring + r + base) / 2, back, 2 * r, spring + r - base, 0, big ? 0x446b81 : 0x29445a);
    wall.add(x, (base - 1.5) / 2, z + depth / 2, 2 * r, base + 1.5, depth, shade);
    // Stone archivolt, inner metal frame and the verticals clipped to the curve.
    for (const [radius, w, f, colour, parts] of [
      [r, big ? 0.48 : 0.2, z - 0.045, trim, detail],
      [r - 0.16, 0.16, back - 0.16, pewter, metal],
    ] as const) {
      parts.parts.push(dye(new THREE.RingGeometry(radius, radius + w, 24, 1, 0, Math.PI).translate(x, spring, f), colour));
      for (const s of [-1, 1]) parts.add(x + s * (radius + w / 2), (base + spring) / 2, f, w, spring - base, 0, colour);
    }
    for (let j = 1; j < n; j++) {
      const dx = r * (j * 2 / n - 1), y = spring + Math.sqrt(r * r - dx * dx);
      const main = big && (j === 3 || j === n - 3);
      metal.add(x + dx, (base + y) / 2, back - (main ? 0.19 : 0.1), main ? 0.27 : 0.115, y - base, main ? 0.18 : 0.075, main ? trim : pewter);
    }
    for (let y = spring + 1.55; y > base; y -= 1.55) {
      if (y >= spring + r) continue;
      const w = 2 * Math.sqrt(r * r - Math.max(0, y - spring) ** 2);
      metal.add(x, y, back - 0.065, w, y === spring ? 0.2 : 0.125, 0.07, pewter);
    }
    if (big) {
      // The carved stone border around the arch and the grille at the foot of the glass.
      detail.parts.push(dye(new THREE.RingGeometry(r + 0.5, r + 0.62, 28, 1, 0, Math.PI).translate(x, spring, z - 0.06), shade));
      for (let i = 0; i < 19; i++) {
        const a = Math.PI * (i + 0.5) / 19;
        detail.add(x + Math.cos(a) * (r + 0.23), spring + Math.sin(a) * (r + 0.23), z - 0.11, 0.18, 0.18, 0.14, stone);
      }
      for (const s of [-1, 1]) {
        detail.add(x + s * (r + 0.22), spring, z - 0.21, 0.87, 0.35, 0.6, trim);
        if (x) for (let k = 0; k <= 9; k++) metal.add(x + s * (0.16 + k * 0.34), 1.05, back - 0.32, 0.075, 1.5, 0.08, pewter);
      }
      if (x) metal.add(x, 1.8, back - 0.32, r * 2, 0.13, 0.12, pewter);
    }
    detail.add(x, spring + r + 0.39, z - 0.11, big ? 0.95 : 0.58, 0.88, 0.35, trim);
  }
  function arcade(x: number, z: number, w: number, top: number, centres: number[]) {
    let edge = x - w / 2;
    for (const u of centres) {
      const big = bays.includes(u), r = big ? 3.58 : 1.24;
      opening(u, z, r, big ? 9.8 : 5.55, top, big);
      wall.add((edge + u - r) / 2, (top - 1.5) / 2, z + 0.6, u - r - edge, top + 1.5, 1.2, stone);
      edge = u + r;
    }
    wall.add((edge + x + w / 2) / 2, (top - 1.5) / 2, z + 0.6, x + w / 2 - edge, top + 1.5, 1.2, stone);
  }
  for (const s of [-1, 1]) {
    const x = 45.25 * s;
    wing(x, -22.5, 14.5, 26, 10.7, [0, 2, s > 0 ? 3 : 1]);
    arcade(x, -35.5, 14.5, 10, [x - 4.2, x, x + 4.2]);
    detail.add(x, 11.47, -35.3, 14.55, 0.18, 0.6, trim);
    for (let j = -17; j <= 17; j++) detail.add(x + j * 0.41, 11.04, -35.3, j % 8 ? 0.16 : 0.45, 0.7, 0.44, stone);
    for (const y of [8.75, 9.85]) detail.add(x, y, -35.65, 14.5, 0.24, 0.66, trim);
  }
  mass.add(0, 7.4, -23.5, 75.5, 17, 28, shade);
  arcade(0, front, 76, 14.35, [-29.55, -19.7, -9.85, 0, 9.85, 19.7, 29.55]);
  for (const s of [-1, 1]) wall.add(37.65 * s, 7, -23.5, 0.7, 17, 28, stone);
  const column = lathe([[0.88, 0.5], [0.88, 0.9], [0.72, 1.1], [0.67, 1.35], [0.55, 12.12],
    [0.65, 12.25], [0.64, 12.65], [0.93, 13.48]], trim, 32);
  // Alternate ribs and grooves along the shafts. Keep the bases and capitals round.
  const shaft = column.attributes.position;
  for (let i = 0; i < shaft.count; i++) {
    const x = shaft.getX(i), y = shaft.getY(i), z = shaft.getZ(i);
    if (y > 1.3 && y < 12.2 && Math.round(Math.atan2(x, z) * 16 / Math.PI) % 2) shaft.setXYZ(i, x * 0.93, y, z * 0.93);
  }
  column.computeVertexNormals();
  detail.parts.push(...copies(column, columns.map(x => ({ x, z: front - 0.83 }))));
  for (const x of columns) {
    wall.add(x, -0.4, front - 0.83, 1.88, 2.1, 1.88, stone);
    for (const s of [-1, 1]) detail.add(x + s * 0.64, 13.18, front - 1.51, 0.42, 0.58, 0.44, stone);
    detail.add(x, 13.65, front - 0.83, 1.96, 0.4, 2, trim);
  }
  for (const [y, h, d, colour] of [[13.98, 0.34, 2.25, trim], [14.73, 1.16, 1.8, stone], [15.83, 0.56, 2.85, trim]]) {
    detail.add(0, y, front - 0.46, 76.9, h, d, colour);
  }
  eaves.add(0, 15.34, front - 0.46, 76.9, 0.46, 2.32, shade);
  for (let j = -49; j <= 49; j++) detail.add(j * 0.77, 15.36, front - 1.65, 0.29, 0.46, 0.38, stone);
  // Shallow garlands and round bosses in the panels between pairs of columns.
  const garland = dye(new THREE.TorusGeometry(1, 0.14, 6, 18, Math.PI).rotateZ(Math.PI).scale(1.55, 0.83, 1), stone);
  const boss = dye(new THREE.TorusGeometry(0.27, 0.09, 5, 12), stone);
  const leaf = dye(new THREE.OctahedronGeometry().scale(0.13, 0.25, 0.14), trim);
  for (const x of [-29.55, -9.85, 9.85, 29.55]) {
    for (const y of [8.6, 9.35, 12.74]) detail.add(x, y, front - 0.13, 6, 0.28, 0.42, stone);
    detail.add(x, 11.08, front - 0.08, 4.46, 1.78, 0.2, 0xab9d88);
    detail.parts.push(garland.clone().translate(x, 11.44, front - 0.22), boss.clone().translate(x, 11.25, front - 0.25));
    for (const dx of [-1.55, 0, 1.55]) detail.parts.push(leaf.clone().translate(x + dx, dx ? 11.47 : 11.25, front - 0.27));
    for (let i = -9; i <= 9; i++) {
      const a = i * Math.PI / 18;
      detail.parts.push(leaf.clone().rotateZ(a + (i % 2 ? 0.5 : -0.5))
        .translate(x + 1.55 * Math.sin(a), 11.44 - 0.83 * Math.cos(a), front - 0.32));
    }
  }
  detail.parts.push(prism(rect(76, 30.5, 0, -23.7), 16, 20.3, roof, rect(49, 1.7, 0, -23.7)));
  detail.add(0, 20.55, -23.7, 49.6, 0.56, 2, dark);
  const seam = dye(box(0.075, 0.11, 15).rotateX(-0.29).translate(0, 18.16, -31.75), dark);
  detail.parts.push(...copies(seam, Array.from({ length: 45 }, (_, i) => ({ x: (i - 22) * 1.1 }))));
  const rim = dye(new THREE.TorusGeometry(0.83, 0.12, 5, 20), trim);
  const gable = new THREE.Shape();
  gable.moveTo(-8.35, 0); gable.lineTo(0, 3.7); gable.lineTo(8.35, 0);
  const end = plate(gable, 14.8, front - 1.72, shade);
  for (const x of bays) {
    detail.parts.push(end.clone().translate(x, 16.1, 0), rim.clone().translate(x, 17.56, front - 2.05));
    detail.add(x, 16.07, front - 1.85, 17.62, 0.28, 0.82, trim);
    for (const s of [-1, 1]) for (let i = 1; i < 9; i++) {
      const height = 1.75 - i * 0.19;
      detail.add(x + s * (0.83 + i * 0.46), 16.28 + height / 2, front - 1.78, 0.29, height, 0.32, stone);
    }
    for (const s of [-1, 1]) {
      detail.parts.push(dye(box(9.5, 0.65, 3.65).rotateZ(-s * 0.417).translate(x + s * 4.17, 18.04, front - 0.45), trim));
      eaves.parts.push(dye(box(7.4, 0.26, 0.24).rotateZ(-s * 0.417).translate(x + s * 3.3, 17.51, front - 1.83), 0x94836b));
      for (let j = 1; j <= 9; j++) detail.add(x + s * j * 0.7, 18.98 - j * 0.31, front - 1.98, 0.23, 0.36, 0.33, stone);
    }
    detail.parts.push(dye(new THREE.CylinderGeometry(0.84, 0.84, 0.45, 16).rotateX(Math.PI / 2).translate(x, 17.56, front - 1.8), stone));
  }
  // Bronze doors sheltered by the projecting canopy. The lights follow its three exposed edges.
  for (let i = -2; i <= 2; i++) {
    const x = i * 1.3;
    offices.add(x, 1.45, front - 0.04, 1.24, 2.85, 0, dark);
    metal.add(x, 0.24, front - 0.12, 1.25, 0.48, 0.13, 0x635441);
    metal.add(x, 2.38, front - 0.15, 1.24, 0.16, 0.16, 0x695941);
    metal.add(x - 0.43, 1.25, front - 0.27, 0.06, 0.72, 0.1, 0xd3ad73);
    metal.add(x + 0.62, 1.45, front - 0.15, 0.13, 2.9, 0.19, 0xb5a17a);
    metal.add(x, 1.2, front - 0.22, 1.16, 0.08, 0.1, pewter);
  }
  for (const s of [-1, 1]) {
    metal.add(3.3 * s, 1.4, front - 0.12, 0.23, 3, 0.35, 0x665544);
    metal.add(3.65 * s, 2.85, front - 2.45, 0.18, 0.21, 4.3, dark);
  }
  metal.add(0, 3.14, front - 2.4, 8.5, 0.44, 5, 0x656964);
  metal.add(0, 3.36, front - 2.4, 8.75, 0.13, 5.15, pewter);
  for (let i = -10; i <= 10; i++) bulbs.add(i * 0.39, 2.86, front - 4.84, 0.13, 0.12, 0.13, 0xffedbe);
  for (const s of [-1, 1]) for (let i = 1; i < 12; i++) bulbs.add(3.9 * s, 2.86, front - 4.84 + i * 0.39, 0.13, 0.12, 0.13, 0xffedbe);

  const panes = lights(hall.all(), 0x2c3c4c), { color, position } = panes.geometry.attributes;
  for (let i = 0; i < color.count; i++) {
    const k = 0.33 + position.getY(i) / 10;
    color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
  }
  const shell = group(sides.mesh(), made(wall.all(), 'ashlar'), made(detail.all(), 'stone'),
    made([...glass.all(), ...metal.all()], 'paint'), panes, lights(offices.all(), 0xf3be7a));
  for (const mesh of shell.children) mesh.castShadow = false;
  const model = group(shell, made(mass.all(), 'stone'), lights(bulbs.all(), 0xfff0ba), made(eaves.all(), 'stone'));
  for (const part of model.children) part.translateZ(hallZ);
  return model;
}

// Rehearse the two finishes with the streets when there is no flight to hide their first draw.
let samples: THREE.Mesh[] | undefined;
export default [
  { name: 'Michigan Central Station', lat: 42.3290114, lon: -83.0776157, look: 16.8, clear: 45,
    spots: [[-61, 52.5, 3], [55.6, 21.5, 3], [0.4, 63.5, 3]],
    body: [rect(76, 29.2, 0, -24.1), rect(105, 51, 0, 16), rect(40, 23.5, 0, 53.25),
      ...[-45.25, 45.25].map(x => rect(14.5, 26, x, -22.5)),
      ...columns.map(x => rect(1.88, 1.88, x, front - 0.83)), ...posts.map(z => rect(0.9, 0.9, -68.5, z))]
      .map(ring => ring.map(([x, z]) => [x, z + hallZ] as [number, number])),
    frontage: { width: 76, noParking: 0, free: [[-4.5, -124, 2.1]] },
    arrive(world, x, z) {
      if (Math.hypot(x, z) > 250 || !matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (!samples) {
        const sample = dye(new THREE.PlaneGeometry(), stone);
        samples = [made([sample], 'stone'), lights([sample], 0xffcf88)];
      }
      for (const mesh of samples) world.samples.add(new THREE.Mesh(mesh.geometry, mesh.material));
    },
    build: station, move(o, _, night) {
      flood(o, night, 0xffdfb7, 0.105, 26);
      flood(o.children[3], night, 0xffb355, 1.7, 95);
      shine(o.children[0], night, 0.23);
      shine(o.children[2], night, 3);
    } },
] satisfies Landmark[];
