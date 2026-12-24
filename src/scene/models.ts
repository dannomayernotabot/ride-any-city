import * as THREE from 'three';
import type { Street } from '../shared/street';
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
/** A lantern on the wall of a lane: a case of glass with a hat, on a curved arm. It reaches out to the front, and its foot is at the middle of the plate on the wall. */
export function lantern(): THREE.BufferGeometry {
  const g = 0x1f2422, parts = [dye(box(0.09, 0.5, 0.03, 0, 0, -0.015), g)], arm: [number, number, number][] = [[0, -0.18, -0.03], [0, 0.02, -0.28], [0, 0.2, -0.48], [0, 0.28, -0.66], [0, 0.24, -0.78]];
  for (let i = 1; i < arm.length; i++) parts.push(dye(bar(arm[i - 1], arm[i], 0.016, 0.016, 6), g));
  parts.push(dye(bar([0, 0.19, -0.03], [0, 0.2, -0.48], 0.012, 0.012, 6), g));
  const z = -0.78, four = (r0: number, r1: number, h: number, y: number, c: number) => parts.push(dye(new THREE.CylinderGeometry(r1, r0, h, 4).rotateY(Math.PI / 4).translate(0, y + h / 2, z), c));
  four(0.03, 0.03, 0.05, 0.19, g); four(0.21, 0.05, 0.12, 0.07, g); four(0.115, 0.185, 0.34, -0.27, 0xffe2b0); four(0.1, 0.13, 0.03, -0.3, g); four(0.02, 0.05, 0.05, -0.35, g);
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) parts.push(dye(bar([a * 0.083, -0.27, z + b * 0.083], [a * 0.133, 0.07, z + b * 0.133], 0.009, 0.009, 4), g));
  return join(parts);
}
/** One case with three lights: where its middle is, how large, and whether they lie side by side. */
interface Head { x: number; y: number; z: number; size: number; flat: boolean }
/** The traffic lights of a country. They look to the front, and the arm reaches over the road: to the left of whoever comes, or to the right where people drive on the left. */
const heads = ({ light, box: rgb }: Street, left: boolean): Head[] => {
  const m = left ? -1 : 1, head = (x: number, y: number, size: number, z = 0, flat = false): Head => ({ x: x * m, y, z, size, flat });
  if (light === 'arm') return [head(4.3, 5.45, 1), head(rgb === 0xc08a14 ? 2.1 : -0.32, rgb === 0xc08a14 ? 5.3 : 3.15, 1), ...(rgb === 0xc08a14 ? [head(-0.32, 3.15, 1)] : [])];
  if (light === 'bar') return [head(3.7, 5.35, 1.05, 0, true)];
  return [head(0, 2.95, 0.92, -0.2), ...(rgb === 0x161817 && !left ? [head(0, 1.5, 0.42, -0.12)] : [])];
};
export function signal(s: Street, left: boolean): THREE.BufferGeometry {
  const m = left ? -1 : 1, g = s.post, { light } = s, parts = [dye(rod(light === 'post' ? 0.065 : 0.11, light === 'post' ? 0.055 : 0.08, light === 'post' ? 3.55 : 5.9, 0, 0, 0, 10), g), dye(rod(light === 'post' ? 0.1 : 0.19, light === 'post' ? 0.09 : 0.15, light === 'post' ? 0.5 : 0.32, 0, 0, 0, 10), g)];
  if (light === 'arm') parts.push(dye(bar([0, 5.5, 0], [4.55 * m, 5.95, 0], 0.075, 0.05), g), dye(bar([0, 5.05, 0], [1.1 * m, 5.6, 0], 0.03), g));
  if (light === 'bar') { parts.push(dye(bar([0, 5.72, 0], [4.2 * m, 5.78, 0], 0.05), g), dye(bar([0, 5.05, 0], [1.6 * m, 5.72, 0], 0.028), g)); parts.push(dye(box(0.3, 0.62, 0.2, -0.24 * m, 2.7, 0), s.box)); }
  if (light !== 'bar') parts.push(dye(box(0.27, 0.5, 0.2, light === 'post' ? 0 : -0.3 * m, 2.35 - (light === 'post' ? 0.12 : 0), light === 'post' ? -0.17 : 0), s.box));
  if (light === 'post') parts.push(dye(box(0.13, 0.17, 0.1, 0, 1.08, -0.09), s.post === 0x202325 ? 0xc79a1a : 0xb9a13a));
  for (const h of heads(s, left)) {
    const k = h.size, across = h.flat ? 1.06 : 0.34, up = h.flat ? 0.36 : 1.02, a = (w: number, hh: number, d: number, x: number, y: number, z: number, c: number) => parts.push(dye(box(w * k, hh * k, d * k, h.x + x * k, h.y + y * k, h.z + z * k), c));
    a(across, up, 0.2, 0, 0, 0, s.box);
    a(across - 0.04, up - 0.04, 0.012, 0, 0, -0.103, 0x0c0d0d);
    // The plate behind it that keeps the sun from dazzling, and what it hangs on.
    if (light === 'post' && k > 0.6) for (const e of [-0.3, 0.3]) a(0.05, 0.05, 0.16, 0, e, 0.14, g);
    if (light === 'arm' && Math.abs(h.x) > 1) a(0.05, 0.5, 0.05, 0, 0.36, 0.09, g);
    for (const i of [-1, 0, 1]) {
      const x = h.flat ? i * 0.335 : 0, y = h.flat ? 0 : i * 0.32;
      // A hood over each light.
      const hood = new THREE.CylinderGeometry(0.145 * k, 0.145 * k, 0.2 * k, 9, 1, true, -Math.PI * 0.62, Math.PI * 1.24).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(h.x + x * k, h.y + y * k, h.z - 0.2 * k);
      parts.push(dye(hood, 0x101211));
    }
  }
  return join(parts);
}
/** The lights themselves; the second number says which: 0 red, 1 amber, 2 green. Where they lie, red is the one farthest over the road. */
export function signalLights(s: Street, left: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], m = left ? -1 : 1;
  for (const h of heads(s, left)) for (const i of [0, 1, 2]) parts.push(dye(new THREE.CircleGeometry(0.118 * h.size, 14).rotateY(Math.PI).translate(h.x + (h.flat ? (1 - i) * 0.335 * m * h.size : 0), h.y + (h.flat ? 0 : (1 - i) * 0.32 * h.size), h.z - 0.112 * h.size), [0xff3020, 0xffb020, 0x30ff80][i], { name: 'which', value: i }));
  return join(parts);
}
