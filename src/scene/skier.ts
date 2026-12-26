import * as THREE from 'three';
import type { Skis } from '../ski';
import { clamp, smooth } from '../shared/geo';
import { box, dye, join, rod } from './models';
import { patch } from './materials';
import { lights, READABLE } from './readable';
import type { Ride } from './cyclist';

/** Works in the plane of the snow, along the skis. Feet and hands have the same targets as the bindings and grips. */
export class Skier {
  readonly group = new THREE.Group();
  readonly show = { value: 0 };
  private pair;
  constructor() {
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, alphaToCoverage: true }), 'skis', ['', ''], ['uniform float uShow;', 'float sRough = .48, sMetal = .16; vec3 sGlow = vec3(0.); diffuseColor = vec4(vColor.rgb, uShow);', ''], lights, { ...READABLE, uShow: this.show });
    const dark = 0x202833, red = 0xce4227;
    const ski = join([dye(box(0.115, 0.026, 1.7, 0, 0.021), dark), dye(box(0.105, 0.008, 1.67, 0, 0.036), red),
      dye(box(0.11, 0.03, 0.17).rotateX(0.4).translate(0, 0.049, -0.92), red), dye(box(0.116, 0.07, 0.35, 0, 0.069), dark)]);
    const pole = join([dye(rod(0.008, 0.012, 1.15, 0, -1.15), dark), dye(rod(0.022, 0.022, 0.16, 0, -0.08), red), dye(rod(0.055, 0.055, 0.015, 0, -1.07), dark)]);
    const mesh = (g: THREE.BufferGeometry) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; this.group.add(o); return o; };
    this.pair = [1, -1].map(() => ({ ski: mesh(ski), pole: mesh(pole) }));
  }
  pose(s: Skis, v: number, time: number, look: number) {
    const { tuck, plough, lean, crouch, push, stop } = s, stroke = Math.sin(s.phase) * push, fast = smooth(0.2, 8, v);
    const side = (e: number) => this.pair[e > 0 ? 0 : 1];
    const low = 0.135 * fast + 0.115 * tuck + 0.11 * crouch + 0.07 * stop + 0.07 * Math.abs(lean);
    const hips = new THREE.Vector3(lean * 0.48, 0.94 - low + 0.02 * stroke, 0.08 + low * 0.43);
    const bow = 0.23 + fast * 0.18 + tuck * 0.58 + stroke * 0.13;
    const leg = (e: 1 | -1) => {
      const { ski } = side(e);
      ski.position.set(e * (0.156 + 0.12 * plough), 0, -e * (lean * 0.18 + 0.105 * stroke));
      ski.rotation.y = e * 0.21 * plough;
      const to = new THREE.Vector3(0, 0.085, -0.085).applyQuaternion(ski.quaternion).add(ski.position);
      return { thigh: 0, shin: 0, out: 0, toes: 0, flat: 0, to };
    };
    const grip = (e: 1 | -1) => {
      const { pole } = side(e);
      pole.position.set(hips.x + e * (0.39 - tuck * 0.2), 1.04 - low + lean * e * -0.1, -0.32 - tuck * 0.34 + stroke * 0.28);
      pole.rotation.set(-0.85 - tuck * 0.49 + (0.13 + Math.cos(s.phase) * 0.21) * push, 0, e * 0.19);
      return { at: pole.position, along: new THREE.Vector3(0, e, 0).applyQuaternion(pole.quaternion) };
    };
    const ride: Ride = { v, tuck, time, lean: -lean * 0.34, bend: -s.skid, lookYaw: clamp(look - s.skid + lean * 0.5, -1, 1), lookPitch: -s.pitch * 0.55, side: 1, bars: 0, phase: 0, stand: 0, foot: 0, brake: 0, push: 0, give: 0, slip: 0, lift: 0, shake: 0 };
    return { ride, grip, free: { hips, bow: bow + s.pitch * 0.72, side: s.roll * -0.85 - lean * 0.24, shrug: 0, stand: 1, leg } };
  }
}
