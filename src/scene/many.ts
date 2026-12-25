import * as THREE from 'three';
import { back, DRIFT, DRIFTED, moving } from './film/marks';

/** Where everything that moves by itself was in the last frame. Without that the picture would smear it. */
const past = new WeakMap<object, Float64Array>(); let frame = 0;
/** Writes how far somebody has come (x, y, z) and turned since the last frame: nothing, if they were not there or have jumped. part: for what consists of several pieces. */
export function since(who: object | null, x: number, y: number, z: number, yaw: number, to: Float32Array, o: number, part = 0): boolean {
  to[o] = to[o + 1] = to[o + 2] = to[o + 3] = 0; if (!who) return false;
  let a = past.get(who); const i = part * 5; if (!a || a.length < i + 5) { const b = new Float64Array(i + 5).fill(-9); if (a) b.set(a); past.set(who, (a = b)); }
  const dx = x - a[i], dy = y - a[i + 1], dz = z - a[i + 2], on = a[i + 4] === frame - 1 && Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 3;
  if (on) { to[o] = dx; to[o + 1] = dy; to[o + 2] = dz; to[o + 3] = Math.atan2(Math.sin(yaw - a[i + 3]), Math.cos(yaw - a[i + 3])); }
  a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = yaw; a[i + 4] = frame; return on;
}
/** Lets a plain material of three.js mark the way of its copies. */
export function carried<M extends THREE.Material>(m: M): M {
  moving(m).onBeforeCompile = (s) => { Object.assign(s.uniforms, back); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${DRIFT}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${DRIFTED}`); };
  m.customProgramCacheKey = () => 'carried'; return m;
}

/** Writes a turn about y, a pitch, a size and a place straight into an instance matrix. tall: how much higher than wide. */
export function place(a: Float32Array, i: number, x: number, y: number, z: number, yaw: number, pitch = 0, size = 1, bank = 0, tall = 1) {
  const c = Math.cos(-yaw), s = Math.sin(-yaw), p = Math.cos(pitch), q = Math.sin(pitch), o = i * 16, l = Math.cos(bank), m = Math.sin(bank);
  a[o] = (c * l + s * q * m) * size; a[o + 1] = p * m * size; a[o + 2] = (c * q * m - s * l) * size; a[o + 3] = 0;
  const h = size * tall;
  a[o + 4] = (s * q * l - c * m) * h; a[o + 5] = p * l * h; a[o + 6] = (c * q * l + s * m) * h; a[o + 7] = 0;
  a[o + 8] = s * p * size; a[o + 9] = -q * size; a[o + 10] = c * p * size; a[o + 11] = 0;
  a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
}

/** Only the first count instances have been written. Send the same range for every attribute. */
export function send(a: THREE.InstancedBufferAttribute, count: number) {
  a.clearUpdateRanges();
  a.addUpdateRange(0, count * a.itemSize);
  a.needsUpdate = true;
}

export class Many {
  readonly mesh: THREE.InstancedMesh;
  /** Three numbers that each one has of its own. */ readonly own?: THREE.InstancedBufferAttribute;
  /** For what drives: how far each one has come since the last frame, and how far it has turned. */ readonly drift?: THREE.InstancedBufferAttribute;
  n = 0;
  constructor(g: THREE.BufferGeometry, m: THREE.Material, readonly max: number, shadow: boolean, coloured = false, own?: string, drifts = false) {
    this.mesh = new THREE.InstancedMesh(g, m, max);
    this.mesh.count = 0; this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (own) { this.own = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.own.setUsage(THREE.DynamicDrawUsage); g.setAttribute(own, this.own); }
    if (drifts) { this.drift = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.drift.setUsage(THREE.DynamicDrawUsage); g.setAttribute('drift', this.drift); }
    if (coloured) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
  }
  get full() { return this.n >= this.max; }
  add(x: number, y: number, z: number, yaw: number, pitch = 0, size = 1, bank = 0, tall = 1): number {
    if (this.full) return -1;
    place(this.mesh.instanceMatrix.array as Float32Array, this.n, x, y, z, yaw, pitch, size, bank, tall);
    return this.n++;
  }
  /** Tells the picture whose place number i is now, so that it knows from where they came. Nobody: it stands still. */
  follow(i: number, who: object | null, yaw: number, part = 0) { if (i < 0) return false; const m = this.mesh.instanceMatrix.array, o = i * 16 + 12; return since(who, m[o], m[o + 1], m[o + 2], yaw, this.drift!.array as Float32Array, i * 4, part); }
  tint(i: number, c: THREE.Color, k = 1) { if (i < 0) return; const a = this.mesh.instanceColor!.array as Float32Array; a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
  /** reach: how far one of them stretches from its middle. With it, the camera and the maps of the sun leave them out when none is in sight; without, they are always drawn. */
  done(reach = 0) {
    this.mesh.count = this.n = Math.min(this.n, this.max);
    if (reach && this.n) {
      const a = this.mesh.instanceMatrix.array; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let i = 12; i < this.n * 16; i += 16) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); z0 = Math.min(z0, a[i + 2]); z1 = Math.max(z1, a[i + 2]); }
      const s = (this.mesh.boundingSphere ??= new THREE.Sphere()); s.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); s.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + reach; this.mesh.frustumCulled = true;
    }
    if (this.n) {
      send(this.mesh.instanceMatrix, this.n);
      if (this.mesh.instanceColor) send(this.mesh.instanceColor, this.n);
      if (this.own) send(this.own, this.n);
      if (this.drift) send(this.drift, this.n);
    }
    this.mesh.visible = this.n > 0;
  }
}

let soft: THREE.ShaderMaterial | undefined;
/** The dark patch under whatever stands on the ground. Sun or not, hardly any light gets there. */
export class Under extends Many {
  constructor(max: number) {
    soft ??= new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -20,
      vertexShader: 'attribute vec3 go; varying vec3 q; void main() { q = vec3(position.xz * 2., go.z); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position.x * go.x, .025, position.z * go.y, 1.); }',
      fragmentShader: 'varying vec3 q; void main() { vec2 a = 1. - smoothstep(vec2(.42, .62), vec2(1.), abs(q.xy)); gl_FragColor = vec4(0., 0., 0., a.x * a.y * q.z); }',
    });
    super(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), soft, max, false, false, 'go');
  }
  put(wide: number, long: number, dark: number, x: number, y: number, z: number, yaw: number, pitch = 0, lean = 0) { if (!this.full) this.own!.setXYZ(this.add(x, y, z, yaw, pitch, 1, lean), wide, long, dark); }
}

/** What the camera sees. Things that move are drawn anew each frame, so whatever is outside can be left out. */
export class Eye {
  private f = new THREE.Frustum(); private m = new THREE.Matrix4(); private p = new THREE.Vector3(); private on = false;
  readonly at = new THREE.Vector3();
  look(c: THREE.Camera) { frame++; c.updateMatrixWorld(); this.f.setFromProjectionMatrix(this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); this.at.setFromMatrixPosition(c.matrixWorld); this.on = true; }
  /** Whether a ball of this size can be seen, however far away. */
  in(x: number, y: number, z: number, r: number): boolean {
    if (!this.on) return true;
    this.p.set(x, y, z);
    for (let i = 0; i < 4; i++) if (this.f.planes[i].distanceToPoint(this.p) < -r) return false;
    return true;
  }
}
