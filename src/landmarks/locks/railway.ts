import * as THREE from 'three';
import { bar, box, dye, group, join, lights, made, prism, rect, shine, type P2, type P3, type Parts } from '../kit';
import type { Builder } from '.';
import { RAISED, SALT } from './plan';

const black = 0x2b2725, rust = 0x5a3826, iron = 0x3a3330, timber = 0x373633, stone = 0x726f65, warm = 0xffb964;
const deck = 18.9, turn = 80 * Math.PI / 180;

// One bay of the railway. The tracks run along +z, y is height above the rails.
class Steel {
  main: Parts = []; fine: Parts = []; bulbs: Parts = [];
  private cube = box(1, 1, 1).toNonIndexed();
  block(x: number, y: number, z: number, w: number, h: number, d: number, c = black, p = this.main) {
    const g = new THREE.BufferGeometry(), a = this.cube.attributes.position.array.slice();
    for (let i = 0; i < a.length; i += 3) { a[i] = x + w * a[i]; a[i + 1] = y + h * a[i + 1]; a[i + 2] = z + d * a[i + 2]; }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('normal', this.cube.attributes.normal);
    p.push(dye(g, c));
  }
  brace(a: P3, b: P3, width: number, c = iron, p = this.main) {
    const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), length = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const g = this.cube.clone().scale(width, length, width).applyQuaternion(q);
    p.push(dye(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), c));
  }
  place(span: Steel, x: number, z: number, yaw: number, tilt = 0) {
    for (const k of ['main', 'fine', 'bulbs'] as const) {
      if (!span[k].length) continue;
      const g = join(span[k]);
      if (tilt) g.rotateX(-tilt);
      this[k].push(g.rotateY(yaw).translate(x, deck, z));
    }
  }
}

// The two outer chords, triangular end portals and overhead wind bracing.
function* truss(b: Steel, length: number, leaf: boolean) {
  const count = leaf ? 8 : 6, pitch = length / count, h = leaf ? 9.48 : 8.86;
  for (const s of [-1, 1]) {
    const x = s * 4.51;
    b.block(x, -0.61, length / 2, 0.69, 1.56, length);
    b.block(x, 0.15, length / 2, 0.82, 0.14, length, rust);
    b.block(x, -1.38, length / 2, 0.81, 0.16, length, iron);
    b.block(x, h, length / 2, 0.72, 0.75, length - pitch * 2, black);
    b.block(x, h + 0.39, length / 2, 0.79, 0.08, length - pitch * 2, 0x514841);
    for (let i = 0; i < count; i++) {
      const z = pitch * i, up = i % 2 === 0;
      b.brace([x, up ? 0 : h, z], [x, up ? h : 0, z + pitch], i === 0 || i === count - 1 ? 0.76 : 0.56, i % 3 ? iron : black);
      if (i > 0) {
        b.block(x, h / 2, z, 0.41, h, 0.43, i % 3 ? black : rust);
        b.block(x, h - 0.37, z, 0.77, 1.32, 1.05, iron);
        b.block(x, 0.43, z, 0.74, 1.48, 1.16, iron);
        for (const y of [0.84, h - 0.74]) for (const t of [-1, 1]) b.block(x + s * 0.39, y, z + t * 0.33, 0.1, 0.135, 0.135, 0x735242, b.fine);
      }
      if (i % 4 === 3) yield;
    }
    if (leaf) for (const rail of [1.42, 2.86]) b.block(rail * s, -0.01, length / 2, 0.144, 0.18, length, 0x69625a);
  }
  for (let i = 0; i <= count; i++) {
    const z = pitch * i;
    b.block(0, -0.87, z, 9.12, 0.91, 0.52, iron);
    if (i > 0 && i < count) b.block(0, h - 0.16, z, 9.08, 0.51, 0.42);
    for (const s of [-1, 1]) {
      if (i > 0 && i < count - 1) b.brace([4.43 * s, h, z], [-4.43 * s, h, z + pitch], 0.18, rust);
      if (i < count) b.brace([4.43 * s, -1.19, z], [-4.43 * s, -1.19, z + pitch], 0.22, iron);
      if (i === 1 || i === count - 1) b.brace([4.45 * s, h - 3.1, z], [1.86 * s, h, z], 0.32, iron);
    }
    if (i % 3 === 0) yield;
  }
  if (leaf) {
    for (const x of [-3.42, -1.09, 1.09, 3.42]) b.block(x, -0.77, length / 2, 0.39, 0.98, length);
    for (let j = 0; j < 80; j++) {
      b.block(0, -0.18, (j + 0.5) * length / 80, 8.51, 0.19, 0.314, j % 4 ? 0x44362d : timber);
      if (j % 24 === 23) yield;
    }
    for (const s of [-1, 1]) b.block(s * 4.53, 0.44, length, 0.51, 0.55, 0.46, 0xff4331, b.bulbs);
  }
}

// The fixed tower carries the walking beam. With the leaf up, the weight hangs low over the northern approach.
function* tower(b: Steel, approach: number) {
  const top = 21.3, rear = -18.5, foot = SALT - deck;
  b.block(0, -0.77, -approach / 2, 9.38, 1.14, approach, iron);
  for (const s of [-1, 1]) {
    for (const x of [1.42, 2.86]) b.block(x * s, -0.1, -approach / 2, 0.143, 0.22, approach, 0x69625a);
    const x = s * 5.19;
    for (const z of [-12.4, 0]) {
      b.block(x, (top + foot) / 2, z, 0.97, top - foot, 1.04, iron);
      b.block(x, -0.14, z, 1.27, 2.44, 1.45, black);
      b.block(x, 10.8, z, 1.43, 1.74, 1.57, rust);
      b.block(x, top, z, 1.49, 1.46, 1.59, iron);
      b.block(x, foot + 1.7, z, 2.08, 4.1, 2.48, stone);
    }
    for (const [a, d] of [[foot + 2.8, -1.3], [0.7, 10.8], [10.8, top]]) {
      b.brace([x, a, -12.4], [x, d, 0], 0.63, iron);
      b.brace([x, d, -12.4], [x, a, 0], 0.57, black);
      b.block(x, d, -6.2, 0.86, 0.94, 12.8, iron);
    }
    yield;
    // Link plates stand outside the moving truss.
    const out = s * 6.04, wrist = 15.5;
    b.brace([out, top, 0], [out, 13.7, rear], 0.93, black);
    b.brace([out, 13.7, rear], [out, top, -12.4], 0.85, iron);
    b.brace([out, 13.7, rear], [out, 10.8, -12.4], 0.78, rust);
    b.brace([out, top, 0], [out, wrist * Math.sin(turn), wrist * Math.cos(turn)], 0.85, rust);
    b.brace([out, 10.8, -12.4], [out, 10.8, 0], 0.82, black);
    yield;
    for (const [y, z] of [[0, 0], [top, 0], [13.7, rear], [top, -12.4], [wrist * Math.sin(turn), wrist * Math.cos(turn)]]) {
      b.main.push(dye(bar([s * 4.17, y, z], [s * 6.65, y, z], 0.72, 0.72, 10), 0x52483e));
      b.block(s * 6.72, y, z, 0.19, 0.45, 0.45, rust);
    }
    yield;
    b.block(s * 5.89, 10.76, -6.48, 1.99, 0.29, 14.12, 0x615c53);
    for (let j = 0; j <= 8; j++) b.block(s * 6.79, 11.34, -13.4 + j * 1.71, 0.081, 1.2, 0.081, 0xa79f90, b.fine);
    for (const y of [11.37, 11.89]) b.block(s * 6.79, y, -6.56, 0.072, 0.071, 13.76, 0xa79f90, b.fine);
    for (const z of [-12.4, 0]) b.block(s * 6.55, 10.48, z, 0.39, 0.3, 0.48, warm, b.bulbs);
  }
  for (const z of [0, -12.4]) {
    for (const s of [-1, 1]) {
      b.brace([s * 5.19, foot + 2.8, z], [-s * 5.19, -1.8, z], 0.63);
      if (z < 0) b.brace([s * 5.19, 10.8, z], [-s * 5.19, top, z], 0.47);
    }
    for (const y of z < 0 ? [-1.66, 10.8, top] : [-1.66]) b.block(0, y, z, 10.68, 0.813, 0.84);
  }
  yield;
  // Tie the two sides together behind the sweep of the leaf.
  for (const s of [-1, 1]) {
    b.brace([s * 5.19, top, -12.4], [-s * 5.19, 13.7, rear], 0.34, rust);
    b.brace([s * 5.19, top, -12.4], [-s * 5.19, top, -7.6], 0.28, iron);
  }
  b.block(0, top, -7.6, 10.68, 0.7, 0.7);
  b.block(0, 9.55, rear, 9, 8, 6, 0x6d675e);
  b.block(0, 13.68, rear, 12.21, 0.85, 6.28, black);
  b.block(0, 5.64, rear, 9.24, 0.52, 6.11, iron);
  for (const s of [-1, 1]) {
    b.block(s * 4.51, 9.56, rear, 0.2, 7.78, 5.89, 0x50382c);
    for (const j of [-2.62, 0, 2.62]) b.block(s * 4.66, 9.52, rear + j, 0.19, 7.57, 0.21, iron);
    b.block(s * 5.19, foot - 2, -6.2, 2.99, 8, 16.15, 0x5d5a51);
  }
  // A projecting cabin with windows on three sides.
  b.block(7.19, -0.65, -4.88, 4.46, 0.57, 6.6, iron);
  b.block(7.46, 0.79, -4.88, 3.42, 2.34, 4.58, 0xc1b9a4);
  b.block(7.46, 2.52, -4.88, 3.4, 1.17, 4.56, 0x38464a);
  b.block(7.46, 3.22, -4.88, 3.89, 0.32, 5, 0x64574a);
  for (const s of [-1, 1]) for (let j = 0; j < 5; j++) b.block(7.46 + s * 1.66, 2.51, -7.11 + 1.115 * j, 0.129, 1.21, 0.12, 0xc1b9a4);
  b.block(9.25, 3.03, -4.88, 0.34, 0.17, 0.63, warm, b.bulbs);
}

function pier(b: Steel, z: number) {
  const foot = SALT - 6 - deck;
  for (const s of [-1, 1]) {
    b.main.push(prism(rect(4.03, 5.54, s * 3.76, z), foot, -2.61, stone, rect(2.88, 4.37, s * 3.76, z)));
    b.block(s * 3.76, SALT - deck, z, 4.21, 4.34, 5.72, 0x464640);
    b.block(s * 3.76, -2.85, z, 3.42, 0.49, 4.84, 0x878071);
  }
  b.block(0, -2.1, z, 11.01, 1.28, 4.99, 0x787265);
  b.block(0, -4.32, z, 6.21, 3.32, 3.79, stone);
  for (const s of [-1, 1]) b.brace([s * 2.99, -8.91, z], [0, -5.02, z], 1.51, stone);
}
function* fender(b: Steel, z: number, side: number) {
  const y = SALT - deck;
  for (let i = -18; i <= 18; i++) {
    const x = i * 1.07, end = Math.max(0, Math.abs(i) - 13);
    b.block(x, y - 0.81, z + side * end * 0.29, 0.59, 8.01, 0.68, i % 3 ? timber : 0x504b43);
    if (i % 6 === 0) b.block(x, y + 3.17, z + side * end * 0.29, 0.69, 0.16, 0.77, 0x756f64);
  }
  yield;
  for (let i = 0; i < 6; i++) {
    const h = y + 0.18 + i * 0.51, d = z - side * 0.361;
    b.block(0, h, d, 28.16, 0.311, 0.249, i % 2 ? 0x484740 : timber);
    for (const s of [-1, 1]) b.brace([s * 13.94, h, d], [s * 19.55, h, d + side * 1.52], 0.315, timber);
  }
  if (side < 0) for (const s of [-1, 1]) {
    const x = 5.19 * s;
    for (let j = 1; j <= 12; j++) b.block(x, y - 0.61, z * j / 13, 0.81, 6.4, 0.83, timber);
    for (const h of [0.48, 1.3, 2.12]) b.block(x + 0.37 * s, y + h, z / 2, 0.25, 0.39, z, 0x4e4841);
  }
  for (const x of [-12.84, 12.84]) {
    b.block(x, y + 3.59, z, 0.21, 1.38, 0.21, iron);
    b.block(x, y + 4.34, z, 0.43, 0.53, 0.43, side < 0 ? 0xff1704 : 0x0aff65, b.bulbs);
  }
}

export const railway: Builder = function* () {
  const bridge = new Steel(), line: P2[] = [[-430.5, -178.8], [-404.9, -133.4], [-382, -79], [-348.5, 6.4], [-331.4, 48], [-317, 80.8], [-298, 112.6]];
  const angle = Math.atan2(line[3][0] - line[2][0], line[3][1] - line[2][1]), hinge = -72;
  const along = (v: number) => (v - hinge) / Math.cos(angle), u = (v: number) => line[2][0] + (v - line[2][1]) * Math.tan(angle);
  yield;
  const leaf = new Steel(); yield* truss(leaf, 61, true); yield;
  bridge.place(leaf, u(hinge), hinge, angle, turn);
  yield;
  const carrier = new Steel();
  yield* tower(carrier, -along(RAISED.v0) + 1.32);
  yield* fender(carrier, along(-45), -1);
  yield* fender(carrier, along(RAISED.v1), 1);
  yield;
  bridge.place(carrier, u(hinge), hinge, angle);
  yield;
  for (let i = 0; i + 1 < line.length; i++) {
    if (i === 2) continue;
    const [x, z] = line[i], [a, v] = line[i + 1], length = Math.hypot(a - x, v - z), span = new Steel();
    if (i === 3) {
      yield* truss(span, length, false);
      pier(span, 0);
      for (const s of [-1, 1]) span.block(s * 4.9, -0.19, 0.16, 0.36, 0.36, 0.43, warm, span.bulbs);
    } else {
      const bays = Math.ceil(length / 31);
      for (let j = 0; j < bays; j++) pier(span, length * j / bays);
      yield;
      for (const s of [-1, 1]) {
        const end = i === 1 ? length - along(v) : length;
        span.block(s * 4.27, -1.09, end / 2, 0.435, 1.77, end, iron);
        span.block(s * 4.27, -1.98, end / 2, 0.63, 0.16, end, black);
        for (let j = 1; j < end / 2; j++) span.block(s * 4.52, -1.1, j * 2, 0.146, 1.83, 0.14, rust);
      }
      span.block(0, -1.11, length / 2, 8.42, 0.86, length);
      if (i === line.length - 2) pier(span, length);
    }
    yield;
    bridge.place(span, x, z, Math.atan2(a - x, v - z));
    yield;
  }
  const detail = made(bridge.fine, 'paint'), lamps = lights(bridge.bulbs, 0xffffff); detail.castShadow = false;
  // Signal lenses and amber work lamps share a draw but keep their colours at night.
  (lamps.material as THREE.MeshStandardMaterial).onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;');
  };
  const object = group(made(bridge.main, 'paint'), detail, lamps);
  return { object, move(now) { detail.visible = now.away < 260; shine(object, now.night, 3.5); } };
};
