import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Small things made of simple shapes. Every part carries its colour in the points, so a whole object is one draw.

export function dye(g: THREE.BufferGeometry, colour: number, extra?: { name: string; value: number }): THREE.BufferGeometry {
  const n = g.attributes.position.count, c = new THREE.Color(colour), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  const out = g.index ? g.toNonIndexed() : g;
  const m = out.attributes.position.count;
  out.setAttribute('color', new THREE.BufferAttribute(m === n ? a : new Float32Array(m * 3).map((_, i) => a[i % 3]), 3));
  out.deleteAttribute('uv');
  if (extra) out.setAttribute(extra.name, new THREE.BufferAttribute(new Float32Array(m).fill(extra.value), 1));
  return out;
}
export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export const rod = (r0: number, r1: number, h: number, x = 0, y = 0, z = 0, n = 8) => new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z);
/** A round bar between two points. */
export function bar(a: [number, number, number], b: [number, number, number], r0: number, r1 = r0, n = 10) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p);
  return new THREE.CylinderGeometry(r1, r0, d.length(), n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
}
export const join = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts)!;

/** Cars point to -z. White parts take the colour of the car. */
export function car(kind: number): THREE.BufferGeometry {
  const L = [4.4, 4.7, 5.1][kind], H = [1.42, 1.68, 1.95][kind], W = [1.78, 1.88, 1.96][kind], l = L / 2;
  const hood = [0.86, 1, 1.16][kind];
  const shape = (p: number[][]) => { const s = new THREE.Shape(); p.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return s; };
  const solid = (p: number[][], w: number, b: number) => new THREE.ExtrudeGeometry(shape(p), { depth: w - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2 }).translate(0, 0, -(w - b * 2) / 2).rotateY(Math.PI / 2);
  // Side view: x runs to the front.
  const lower = solid([[-l + 0.06, 0.34], [l - 0.1, 0.32], [l - 0.04, 0.62], [l - 0.22, hood - 0.12], [l * 0.42, hood], [-l * 0.86, hood + 0.06], [-l + 0.05, hood - 0.12]], W, 0.07);
  const back = kind === 0 ? [[-l * 0.9, hood], [-l * 0.52, H - 0.1]] : [[-l * 0.95, hood], [-l * 0.86, H - 0.08]];
  const cabin = solid([[l * 0.44, hood - 0.02], [l * 0.1, H - 0.08], ...back.reverse()], W - 0.26, 0.05);
  const roof = solid([[l * 0.08, H - 0.1], [l * 0.04, H], [back[0][0] + 0.12, H - 0.01], [back[0][0] + 0.02, H - 0.1]], W - 0.3, 0.05);
  const parts = [dye(lower, 0xffffff), dye(cabin, 0x10161a), dye(roof, 0xffffff)];
  for (const s of [-1, 1]) {
    for (const z of [-l * 0.62, l * 0.6]) {
      parts.push(dye(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 18).rotateZ(Math.PI / 2).translate(s * (W / 2 - 0.1), 0.33, z), 0x141414));
      parts.push(dye(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 12).rotateZ(Math.PI / 2).translate(s * (W / 2 + 0.03), 0.33, z), 0x9a9ea2));
    }
    parts.push(dye(box(0.42, 0.13, 0.08, s * (W / 2 - 0.36), hood - 0.2, -l - 0.01), 0xfdf6e0), dye(box(0.4, 0.13, 0.07, s * (W / 2 - 0.34), hood - 0.14, l + 0.02), 0xb01c1c));
    parts.push(dye(box(0.2, 0.13, 0.1, s * (W / 2 + 0.06), hood + 0.08, -l * 0.3), 0x222222));
    parts.push(dye(box(0.03, 0.5, 0.05, s * (W / 2 - 0.1), hood + 0.18, l * 0.08), 0xffffff));
  }
  parts.push(dye(box(0.5, 0.13, 0.03, 0, 0.62, l + 0.04), 0xe8e8e2), dye(box(W * 0.62, 0.16, 0.06, 0, 0.56, -l - 0.02), 0x1b1c1e));
  parts.push(dye(box(W - 0.1, 0.2, 0.1, 0, 0.36, l + 0.02), 0x2a2c2e), dye(box(W - 0.1, 0.16, 0.1, 0, 0.34, -l), 0x2a2c2e));
  return join(parts);
}
export const CAR_COLOURS = [0xe8e8e6, 0x1c1e21, 0x8c9196, 0x5a6066, 0xb9bdc0, 0x7a1f1f, 0x23395a, 0x2f4a40, 0xa39a86, 0x3a3d42, 0x9c2b25, 0x3d5f86];

export function lamp(): THREE.BufferGeometry {
  const g = 0x4a5450;
  return join([dye(rod(0.1, 0.06, 7.2), g), dye(rod(0.17, 0.13, 0.7), g), dye(bar([0, 7.1, 0], [0, 7.6, -1.9], 0.045), g), dye(box(0.24, 0.09, 0.62, 0, 7.58, -2.1), 0x3c4442), dye(box(0.17, 0.03, 0.46, 0, 7.52, -2.1), 0xfff0cf)]);
}
export function signal(): THREE.BufferGeometry {
  const g = 0x3d4a45, parts = [dye(rod(0.11, 0.08, 5.9), g), dye(bar([0, 5.6, 0], [2.6, 5.95, 0], 0.06), g)];
  for (const [x, y] of HEADS) parts.push(dye(box(0.34, 0.98, 0.24, x, y, 0), 0x1c1d1c));
  return join(parts);
}
/** The three lights of a signal; the second number says which. */
export function signalLights(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, y] of HEADS) for (const i of [0, 1, 2]) parts.push(dye(new THREE.CircleGeometry(0.115, 14).rotateY(Math.PI).translate(x, y + 0.3 - i * 0.3, -0.13), [0xff3020, 0xffb020, 0x30ff80][i], { name: 'which', value: i }));
  return join(parts);
}
/** Where the two heads of a signal hang: over the street and on the post. */
const HEADS = [[2.4, 5.6], [-0.3, 3.1]];

/** People: 0 skin, 1 top, 2 trousers, 3 hair, 4 shoes. swing says how much a point moves with the steps. */
export function person(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, part: number, swing: number, from = 0) => {
    const o = dye(g, 0xffffff, { name: 'part', value: part }), n = o.attributes.position.count, s = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { s[i * 2] = swing; s[i * 2 + 1] = from; }
    o.setAttribute('swing', new THREE.BufferAttribute(s, 2));
    parts.push(o);
  };
  for (const s of [-1, 1]) {
    add(bar([0.095 * s, 0.93, 0], [0.09 * s, 0.09, 0], 0.095, 0.06, 7), 2, s, 0.93);
    add(box(0.1, 0.09, 0.27, 0.09 * s, 0.045, -0.05), 4, s, 0.93);
    add(bar([0.21 * s, 1.42, 0], [0.27 * s, 0.98, -0.03], 0.062, 0.046, 6), 1, -s * 0.8, 1.42);
    add(new THREE.SphereGeometry(0.052, 6, 5).translate(0.275 * s, 0.93, -0.03), 0, -s * 0.8, 1.42);
  }
  add(new THREE.CapsuleGeometry(0.17, 0.42, 3, 9).scale(1.12, 1, 0.72).translate(0, 1.18, 0), 1, 0);
  add(rod(0.055, 0.05, 0.12, 0, 1.46, 0, 6), 0, 0);
  add(new THREE.SphereGeometry(0.108, 9, 8).scale(0.92, 1.18, 1).translate(0, 1.66, 0), 0, 0);
  add(new THREE.SphereGeometry(0.118, 9, 6, 0, Math.PI * 2, 0, 1.75).scale(0.95, 1.12, 1.05).translate(0, 1.69, 0.018), 3, 0);
  return join(parts);
}

