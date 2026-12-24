import * as THREE from 'three';

/** How high things reach: a grid seen from above that is filled from triangles, a few at a time. */
export class Tops {
  private at: Float32Array; private w: number; private h: number;
  constructor(private x: number, private z: number, wide: number, deep: number, private cell: number) {
    this.w = Math.max(1, Math.ceil(wide / cell)); this.h = Math.max(1, Math.ceil(deep / cell));
    this.at = new Float32Array(this.w * this.h).fill(-Infinity);
  }
  /** The top at a point, or -Infinity where there is nothing. */
  get(x: number, z: number): number {
    const i = Math.floor((x - this.x) / this.cell), j = Math.floor((z - this.z) / this.cell);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -Infinity : this.at[j * this.w + i];
  }
  private put(i: number, j: number, y: number) { if (i >= 0 && j >= 0 && i < this.w && j < this.h && y > this.at[j * this.w + i]) this.at[j * this.w + i] = y; }

  /** Adds the triangles from one number to another. Without an index every three points are one. */
  fill(pos: ArrayLike<number>, idx: ArrayLike<number> | null, from: number, to: number, m?: THREE.Matrix4) {
    const p = [0, 0, 0, 0, 0, 0, 0, 0, 0], e = m?.elements, k = 1 / this.cell;
    for (let t = from; t < to; t++) {
      for (let c = 0; c < 3; c++) {
        const o = (idx ? idx[t * 3 + c] : t * 3 + c) * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2];
        p[c * 3] = ((e ? e[0] * x + e[4] * y + e[8] * z + e[12] : x) - this.x) * k; p[c * 3 + 1] = e ? e[1] * x + e[5] * y + e[9] * z + e[13] : y; p[c * 3 + 2] = ((e ? e[2] * x + e[6] * y + e[10] * z + e[14] : z) - this.z) * k;
      }
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = p, area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      // Small ones and walls fall between the middles of the cells.
      this.put(Math.floor((ax + bx + cx) / 3), Math.floor((az + bz + cz) / 3), (ay + by + cy) / 3);
      if (Math.abs(area) < 0.05) continue;
      const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), i1 = Math.min(this.w - 1, Math.floor(Math.max(ax, bx, cx))), j0 = Math.max(0, Math.floor(Math.min(az, bz, cz))), j1 = Math.min(this.h - 1, Math.floor(Math.max(az, bz, cz)));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = i + 0.5, z = j + 0.5, u = ((bx - x) * (cz - z) - (bz - z) * (cx - x)) / area, v = ((cx - x) * (az - z) - (cz - z) * (ax - x)) / area, w = 1 - u - v;
        if (u > -0.001 && v > -0.001 && w > -0.001) this.put(i, j, u * ay + v * by + w * cy);
      }
    }
  }
}

/** The same for a whole model, in the space of what it hangs on. It stops after every few thousand triangles, so that the work can be spread over many pictures. */
export function* topsOf(model: THREE.Object3D): Generator<void, Tops | null> {
  const box = new THREE.Box3().setFromObject(model);
  if (box.isEmpty()) return null;
  const wide = box.max.x - box.min.x, deep = box.max.z - box.min.z, out = new Tops(box.min.x, box.min.z, wide, deep, Math.max(0.75, Math.max(wide, deep) / 420)), m = new THREE.Matrix4();
  const all: THREE.Mesh[] = []; let left = 6000;
  model.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry.attributes.position) all.push(o); });
  yield;
  for (const o of all) {
    const g = o.geometry as THREE.BufferGeometry, pos = g.attributes.position.array, idx = g.index?.array ?? null, n = (idx ? idx.length : pos.length / g.attributes.position.itemSize) / 3;
    if (g.attributes.position.itemSize !== 3) continue;
    for (let i = 0; i < (o instanceof THREE.InstancedMesh ? o.count : 1); i++) for (let from = 0; from < n;) {
      if (o instanceof THREE.InstancedMesh) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); } else m.copy(o.matrixWorld);
      const to = Math.min(n, from + left); out.fill(pos, idx, from, to, m);
      left -= to - from; from = to;
      if (left <= 0) { left = 6000; yield; }
    }
  }
  return out;
}
