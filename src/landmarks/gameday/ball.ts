import * as THREE from 'three';
import { carried, Many } from '../../scene/many';
import { lamplit, type Squad } from './figure';
import type { Man } from './men';
import { FIELD, type Game } from './types';

const G = 9.81, { hypot, max, min, PI } = Math;
/** A leather egg with laces, its long axis along z. */
function shape(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 18, 14).rotateX(PI / 2), p = g.attributes.position as THREE.BufferAttribute, rgb = new Float32Array(p.count * 3), brown = new THREE.Color(0x7a3d1f), dark = new THREE.Color(0x55290f), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), r = hypot(p.getX(i), p.getY(i)) || 1, wide = 0.086 * (1 - z * z) ** 0.72; p.setXYZ(i, (p.getX(i) / r) * wide, (p.getY(i) / r) * wide, z * 0.142); c.copy(brown).lerp(dark, Math.abs(z) > 0.86 ? 1 : 0); rgb.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); g.computeVertexNormals();
  // The laces: one long stitch and six across, as thin boxes on the leather.
  const boxes = [new THREE.BoxGeometry(0.006, 0.006, 0.088).translate(0, 0.0855, 0), ...[-5, -3, -1, 1, 3, 5].map((k) => new THREE.BoxGeometry(0.03, 0.006, 0.006).translate(0, 0.0855 - 0.0009 * Math.abs(k) / 2, k * 0.0075))];
  const pos = [...p.array], nor = [...(g.attributes.normal as THREE.BufferAttribute).array], col = [...rgb], index = [...g.index!.array];
  for (const b of boxes) { const n = pos.length / 3; pos.push(...b.attributes.position.array); nor.push(...b.attributes.normal.array); for (let i = 0; i < b.attributes.position.count; i++) col.push(0.8, 0.79, 0.75); index.push(...[...b.index!.array].map((i) => i + n)); b.dispose(); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); out.setIndex(index); g.dispose(); return out;
}

/** The ball: it lies, somebody has it, it flies its curve, or it bounces about. */
export class Ball {
  x = 0; y = 0.17; z = 0; vx = 0; vy = 0; vz = 0; state: 'lies' | 'held' | 'flies' | 'loose' = 'lies'; by: Man | null = null; how: 'tuck' | 'hands' | 'right' = 'tuck';
  private yaw = 0; private pitch = 0; private spin = 0; private tumble = 0; private end = 0; private then: (() => void) | null = null; private tmp = { x: 0, y: 0, z: 0 }; private near = 1;
  readonly many: Many;
  constructor() { const m = lamplit(carried(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }))); this.many = new Many(shape(), m, 1, true, false, undefined, true); }
  /** On the ground along the field, or upright on a tee. */
  lie(x: number, z: number, upright = false) { this.state = 'lies'; this.by = null; this.x = x; this.z = z; this.y = FIELD.turf + (upright ? 0.15 : 0.09); this.yaw = 0; this.pitch = upright ? 1.35 : 0; this.vx = this.vy = this.vz = 0; }
  give(m: Man, how: Ball['how'] = 'tuck') { if (this.by !== m) this.near = 0; this.state = 'held'; this.by = m; this.how = how; this.then = null; }
  /** Flies to a place in so many seconds. tumble: turns a second end over end, otherwise it spins like a bullet. */
  fly(t: number, secs: number, x: number, y: number, z: number, tumble: number, then: () => void) { this.state = 'flies'; this.by = null; this.vx = (x - this.x) / secs; this.vz = (z - this.z) / secs; this.vy = (y - this.y) / secs + (G * secs) / 2; this.end = t + secs; this.tumble = tumble; this.then = then; this.yaw = Math.atan2(this.vx, -this.vz); }
  loose(vx = 0, vy = 0, vz = 0) { this.state = 'loose'; this.by = null; this.vx = vx; this.vy = vy; this.vz = vz; this.tumble = 2.5; this.then = null; }
  update(dt: number, t: number, squad: Squad, ground: number) {
    const { tmp } = this, x = this.x, y = this.y, z = this.z;
    if (this.state === 'held' && this.by) {
      const m = this.by; this.near = min(1, this.near + dt / 0.14);
      // It lies in the bend of his right arm and goes along with the forearm, also when he falls.
      if (this.how === 'tuck') { m.point(squad, 7, 0.17, 1.12, -0.085, tmp, ground); const a = tmp.x, b = tmp.y, c = tmp.z; m.point(squad, 7, 0.18, 0.86, -0.1, tmp, ground); const u = tmp.x - a, v = tmp.y - b, w = tmp.z - c; tmp.x = (tmp.x + a) / 2; tmp.y = max(ground + 0.08, (tmp.y + b) / 2); tmp.z = (tmp.z + c) / 2; this.yaw = Math.atan2(u, -w); this.pitch = Math.atan2(v, hypot(u, w)); }
      else if (this.how === 'right') { m.point(squad, 7, 0.15, 0.78, -0.02, tmp, ground); this.yaw = m.yaw; this.pitch = 0.35; }
      else { m.point(squad, 7, 0.19, 0.79, -0.02, tmp, ground); const a = tmp.x, b = tmp.y, c = tmp.z; m.point(squad, 5, -0.19, 0.79, -0.02, tmp, ground); tmp.x = (tmp.x + a) / 2; tmp.y = (tmp.y + b) / 2; tmp.z = (tmp.z + c) / 2; this.yaw = m.yaw + 1.1; this.pitch = 0.2; }
      const k = this.near >= 1 ? 1 : min(1, dt * 14 + this.near * this.near); this.x += (tmp.x - x) * k; this.y += (tmp.y - y) * k; this.z += (tmp.z - z) * k;
      if (dt > 0) { this.vx = (this.x - x) / dt; this.vy = (this.y - y) / dt; this.vz = (this.z - z) / dt; }
    } else if (this.state === 'flies' || this.state === 'loose') {
      this.x += this.vx * dt; this.y += this.vy * dt - (G * dt * dt) / 2; this.z += this.vz * dt; this.vy -= G * dt;
      if (this.tumble) this.pitch += this.tumble * 2 * PI * dt; else { this.pitch = Math.atan2(this.vy, hypot(this.vx, this.vz)); this.spin += 9.5 * 2 * PI * dt; }
      const low = ground + 0.09;
      if (this.y < low && this.state === 'loose') {
        // An egg never bounces straight.
        this.y = low; if (this.vy < -0.8) { const v = hypot(this.vx, this.vz); this.vy *= -0.32 - 0.25 * Math.random(); this.vx = this.vx * 0.55 + (Math.random() - 0.5) * (0.6 + v * 0.3); this.vz = this.vz * 0.55 + (Math.random() - 0.5) * (0.6 + v * 0.3); this.tumble = min(4, 0.4 + v * 0.4); } else { this.vy = 0; const k = Math.exp(-2.6 * dt); this.vx *= k; this.vz *= k; this.tumble *= k; this.pitch *= k; }
      }
      if (this.state === 'flies' && t >= this.end) { const f = this.then; this.then = null; this.state = 'loose'; f?.(); }
    }
  }
  /** Tells the others and the picture where it is. */
  show(game: Game, dt: number) {
    const b = game.ball; b.flies = this.state === 'flies'; if (dt > 0) { b.vx = (this.x - b.x) / dt; b.vy = (this.y - b.y) / dt; b.vz = (this.z - b.z) / dt; if (hypot(b.vx, b.vz) > (b.flies ? 45 : 14)) b.vx = b.vy = b.vz = 0; } b.x = this.x; b.y = this.y; b.z = this.z;
    this.many.n = 0; const i = this.many.add(this.x, this.y, this.z, this.yaw, this.pitch, 1.12, this.spin); this.many.follow(i, this, this.yaw); this.many.done();
  }
}
