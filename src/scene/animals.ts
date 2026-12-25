import * as THREE from 'three';
import { back, DRIFT, DRIFTED, moving } from './film/marks';
import { carried, Many } from './many';
import { Sewing } from './wear';

// Animals are sewn from a few rounded sheets. Each part knows which limb it is, and the graphics card moves the limbs.

type V = [number, number, number];
/** Makes a shape from sheets: the inks become colours, the joints become limbs. */
export function sewn(make: (w: Sewing) => void, colours: number[]): THREE.BufferGeometry {
  const w = new Sewing(); make(w); const { pos, nor, joint, ink, index } = w.out, g = new THREE.BufferGeometry(), c = new THREE.Color(), rgb = new Float32Array(joint.length * 3);
  for (let i = 0; i < joint.length; i++) c.set(colours[ink[i * 2]]).multiplyScalar(ink[i * 2 + 1]).toArray(rgb, i * 3);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); g.setAttribute('limb', new THREE.Float32BufferAttribute(joint, 1)); g.setIndex(index);
  return g;
}
/** Gives each instance three numbers of its own, and moves the limbs by them. motion: a piece of shader that changes p and n, knowing limb, go and uTime. */
export function alive(motion: string, name: string, rough = 0.95): THREE.MeshStandardMaterial {
  const m = moving(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, side: THREE.DoubleSide })), patch = (s: { vertexShader: string }) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float limb; attribute vec3 go; void turn_(inout vec3 p, inout vec3 n, vec3 o, float a) { float s = sin(a), c = cos(a); p -= o; p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z); p += o; }\nvoid move_(inout vec3 p, inout vec3 n) { ${motion} }`); };
  m.onBeforeCompile = (s) => { patch(s); Object.assign(s.uniforms, back); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${DRIFT}`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 at_ = position; move_(at_, objectNormal);').replace('#include <begin_vertex>', `vec3 transformed = at_; ${DRIFTED}`); };
  m.customProgramCacheKey = () => name;
  const d = new THREE.MeshDepthMaterial(); d.onBeforeCompile = (s) => { patch(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position, n_ = vec3(0.); move_(transformed, n_);'); }; d.customProgramCacheKey = () => `${name}-shade`; m.userData.shade = d;
  return m;
}

const dog = (w: Sewing) => {
  const limb = (k: number) => { w.joint = k; };
  limb(0); w.tube([[0, 0.47, 0.33], [0, 0.475, 0.26], [0, 0.48, 0.12], [0, 0.465, -0.06], [0, 0.465, -0.19], [0, 0.5, -0.29], [0, 0.52, -0.33]], (i) => [0.03, 0.082, 0.098, 0.112, 0.122, 0.092, 0.04][i], 0, 12, 1.2);
  for (const e of [-1, 1]) {
    limb(e < 0 ? 1 : 2); w.tube([[e * 0.07, 0.47, -0.21], [e * 0.08, 0.34, -0.19], [e * 0.075, 0.2, -0.2], [e * 0.075, 0.06, -0.205], [e * 0.075, 0.03, -0.215]], (i) => [0.055, 0.042, 0.027, 0.022, 0.025][i], 0, 8); w.lump([e * 0.075, 0.018, -0.235], [0.027, 0.018, 0.042], 1, 0.4, 8, 4);
    limb(e < 0 ? 3 : 4); w.tube([[e * 0.06, 0.48, 0.22], [e * 0.085, 0.36, 0.21], [e * 0.08, 0.25, 0.19], [e * 0.075, 0.14, 0.3], [e * 0.075, 0.05, 0.275]], (i) => [0.07, 0.066, 0.036, 0.022, 0.022][i], 0, 8); w.lump([e * 0.075, 0.018, 0.25], [0.026, 0.018, 0.04], 1, 0.4, 8, 4);
  }
  limb(5); w.tube([[0, 0.51, 0.31], [0, 0.58, 0.39], [0, 0.66, 0.44], [0, 0.73, 0.45]], (i) => [0.034, 0.03, 0.024, 0.008][i], 0, 7);
  limb(6); w.tube([[0, 0.49, -0.27], [0, 0.58, -0.34], [0, 0.66, -0.39], [0, 0.7, -0.42]], (i) => [0.085, 0.07, 0.062, 0.05][i], 0, 10);
  w.lump([0, 0.715, -0.435], [0.062, 0.062, 0.08], 0, 0.15, 12, 7); w.lump([0, 0.69, -0.525], [0.033, 0.032, 0.062], 1, 0.25, 10, 6); w.lump([0, 0.708, -0.582], [0.015, 0.012, 0.011], 2, 0.2, 6, 4);
  for (const e of [-1, 1]) { w.lump([e * 0.063, 0.712, -0.41], [0.012, 0.052, 0.034], 1, 0.3, 8, 5, [0.94, e * 0.34, 0], [-e * 0.34, 0.94, 0]); w.lump([e * 0.03, 0.735, -0.5], [0.009, 0.009, 0.006], 2, 0.1, 6, 4); }
  w.lathe([0, 0.6, -0.345], [0, 0.62, -0.42], [[-0.012, 0.074], [0.012, 0.072], [0.012, 0.06]], 3, 12);
  // The lead, from the collar to the hand.
  limb(7); const a: V = [0, 0.63, -0.3], b: V = [-0.22, 1.02, 0.62]; w.tube(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 0.13 * Math.sin(t * Math.PI), a[2] + (b[2] - a[2]) * t]; }), 0.006, 3, 4);
};
const TROT = /* glsl */ `
  float w = go.x * 6.2832, a = go.y;
  if (limb > .5 && limb < 4.5) { float front = step(limb, 2.5), left = step(.5, mod(limb, 2.)), t = w + (left > .5 ? 0. : 3.1416) + (front > .5 ? 0. : 1.6), hip = p.y; vec3 o = vec3(0., .44, front > .5 ? -.2 : .22);
    float bend = a * max(0., cos(t)) * (1. - smoothstep(.1, .26, hip)); turn_(p, n, vec3(0., .2, o.z), bend * (front > .5 ? .9 : -.7)); turn_(p, n, o, a * .42 * sin(t)); }
  else if (limb > 4.5 && limb < 5.5) { float s = sin(go.x * 25. + go.z * 9.) * .5 * (p.y - .5) * 2.; p.x += s * .35; }
  else if (limb > 5.5 && limb < 6.5) turn_(p, n, vec3(0., .5, -.25), .06 * sin(w * 2.) * a - .12);
  else if (limb > 6.5) { float t = clamp((p.y - .6) / .42, 0., 1.); p.y *= mix(1., go.z, t); }
  if (limb < .5 || (limb > 4.5 && limb < 6.5)) p.y += .008 * sin(w * 2. + 1.) * a;`;
const COATS = [0xb98a55, 0x2a2624, 0xd9c9ac, 0x6b4a30, 0x8d8d8a, 0xe6e2d8, 0x4a3526].map((c) => new THREE.Color(c));
/** Dogs that are taken for a walk. */
export class Dogs extends Many {
  constructor(max: number) { const m = alive(TROT, 'dog'); super(sewn(dog, [0xffffff, 0xb8b0a4, 0x0b0a0a, 0x7a2320]), m, max, true, true, 'go', true); this.mesh.customDepthMaterial = m.userData.shade; }
  /** Beside the person who stands here and holds the lead in the right hand. */
  walk(x: number, z: number, yaw: number, seed: number, v: number, dt: number, time: number, id: number, who: object, ground: (x: number, z: number) => number) {
    if (this.full) return;
    const size = 0.62 + ((seed * 53) % 1) * 0.5, c = Math.cos(yaw), s = Math.sin(yaw), lx = 0.23 + 0.22 * size, lz = -0.33 - 0.62 * size, dx = x + c * lx - s * lz, dz = z + s * lx + c * lz; this.gone[id] = ((this.gone[id] ?? seed) + (v * dt) / (0.62 * size)) % 1;
    const way = yaw + (v < 0.2 ? 0.5 * Math.sin(time * 0.3 + seed * 30) : 0), i = this.add(dx, ground(dx, dz), dz, way, 0, size); this.follow(i, who, way); this.tint(i, COATS[Math.floor(seed * 91) % COATS.length]); this.own!.setXYZ(i, this.gone[id], Math.min(1, v / 0.9), 1 / size);
  }
  private gone: number[] = [];
}

/** Prams, to push along. They look to the front, and the handle is behind at the height of the hands. */
export function prams(max: number): Many {
  const g = sewn((w) => {
    const wheel = (x: number, z: number, r: number) => { w.lathe([x - 0.018, r, z], [1, 0, 0], [[0, 0.001], [0, r * 0.7], [0.004, r], [0.032, r], [0.036, r * 0.7], [0.036, 0.001]], 1, 14); };
    for (const e of [-1, 1]) { wheel(e * 0.27, 0.24, 0.14); wheel(e * 0.2, -0.36, 0.1); w.tube([[e * 0.24, 1.02, 0.45], [e * 0.25, 0.86, 0.34], [e * 0.24, 0.5, 0.02], [e * 0.2, 0.12, -0.36]], 0.013, 2, 6); w.tube([[e * 0.24, 0.6, 0.12], [e * 0.26, 0.14, 0.24]], 0.012, 2, 6); }
    w.tube([[-0.24, 1.02, 0.45], [0, 1.03, 0.46], [0.24, 1.02, 0.45]], 0.017, 1, 6); w.lump([0, 0.24, 0.0], [0.19, 0.07, 0.22], 1, 0.7, 10, 4);
    w.lump([0, 0.52, -0.08], [0.2, 0.09, 0.34], 0, 0.65, 14, 6); w.lump([0, 0.63, -0.2], [0.17, 0.07, 0.2], 3, 0.5, 12, 5);
    w.net(Array.from({ length: 6 }, (_, j) => { const b = (j / 5) * 1.75 - 0.1; return Array.from({ length: 11 }, (_, i): V => { const a = (i / 10) * Math.PI; return [Math.cos(a) * 0.205, 0.58 + Math.sin(a) * Math.cos(b - 0.5) * 0.36, 0.12 - Math.sin(a) * Math.sin(b - 0.5) * 0.32 + 0.02]; }); }), 0, (j) => (j % 2 ? 0.9 : 1), false);
  }, [0xffffff, 0x121314, 0x55595c, 0xcfc6b6]);
  return new Many(g, carried(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })), max, true, true, undefined, true);
}
