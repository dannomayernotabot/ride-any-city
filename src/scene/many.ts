import * as THREE from 'three';

/** Writes a turn about y, a pitch, a size and a place straight into an instance matrix. tall: how much higher than wide. */
export function place(a: Float32Array, i: number, x: number, y: number, z: number, yaw: number, pitch = 0, size = 1, bank = 0, tall = 1) {
  const c = Math.cos(-yaw), s = Math.sin(-yaw), p = Math.cos(pitch), q = Math.sin(pitch), o = i * 16, l = Math.cos(bank), m = Math.sin(bank);
  a[o] = (c * l + s * q * m) * size; a[o + 1] = p * m * size; a[o + 2] = (c * q * m - s * l) * size; a[o + 3] = 0;
  const h = size * tall;
  a[o + 4] = (s * q * l - c * m) * h; a[o + 5] = p * l * h; a[o + 6] = (c * q * l + s * m) * h; a[o + 7] = 0;
  a[o + 8] = s * p * size; a[o + 9] = -q * size; a[o + 10] = c * p * size; a[o + 11] = 0;
  a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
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
  add(x: number, y: number, z: number, yaw: number, pitch = 0, size = 1, bank = 0, tall = 1): number { place(this.mesh.instanceMatrix.array as Float32Array, this.n, x, y, z, yaw, pitch, size, bank, tall); return this.n++; }
  tint(i: number, c: THREE.Color, k = 1) { const a = this.mesh.instanceColor!.array as Float32Array; a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
  done() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.addUpdateRange(0, this.n * 16);
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    if (this.own) this.own.needsUpdate = true;
    if (this.drift) this.drift.needsUpdate = true;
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
  look(c: THREE.Camera) { c.updateMatrixWorld(); this.f.setFromProjectionMatrix(this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); this.at.setFromMatrixPosition(c.matrixWorld); this.on = true; }
  /** Whether a ball of this size can be seen, however far away. */
  in(x: number, y: number, z: number, r: number): boolean {
    if (!this.on) return true;
    this.p.set(x, y, z);
    for (let i = 0; i < 4; i++) if (this.f.planes[i].distanceToPoint(this.p) < -r) return false;
    return true;
  }
}
