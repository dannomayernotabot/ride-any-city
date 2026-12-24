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
