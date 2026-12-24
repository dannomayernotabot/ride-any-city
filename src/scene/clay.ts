import * as THREE from 'three';

type V = [number, number, number];
/** A round bar from a to b, r0 thick at one end and r1 at the other. */
export interface Bit { a: V; b: V; r0: number; r1: number; /** Below zero it takes away instead of adding. */ sign?: number }

export const bit = (a: V, b: V, r0: number, r1 = r0, sign = 1): Bit => ({ a, b, r0, r1, sign });
const far = (q: Bit, x: number, y: number, z: number) => {
  const { a, b } = q, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = dx * dx + dy * dy + dz * dz;
  const t = l ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l)) : 0;
  const u = x - a[0] - dx * t, v = y - a[1] - dy * t, w = z - a[2] - dz * t;
  return Math.sqrt(u * u + v * v + w * w) - (q.r0 + (q.r1 - q.r0) * t);
};
const melt = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

/**
 * Melts bars together like clay and returns the skin around them, smooth all over.
 * cell is the size of the smallest detail, fuse how far neighbours flow into each other, crinkle may push the skin in or out.
 */
export function* sculpt(bits: Bit[], cell: number, fuse: number, crinkle?: (x: number, y: number, z: number) => number): Generator<void, THREE.BufferGeometry> {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const q of bits) if ((q.sign ?? 1) > 0) for (const [p, r] of [[q.a, q.r0], [q.b, q.r1]] as const) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - r - fuse); hi[k] = Math.max(hi[k], p[k] + r + fuse); }
  const n = lo.map((l, k) => Math.ceil((hi[k] - l) / cell) + 2), at = (i: number, j: number, k: number) => (k * n[1] + j) * n[0] + i;
  const field = (x: number, y: number, z: number) => {
    let d = 1e3;
    for (const q of bits) d = (q.sign ?? 1) > 0 ? melt(d, far(q, x, y, z), fuse) : -melt(-d, far(q, x, y, z), fuse * 0.6);
    return d + (crinkle?.(x, y, z) ?? 0);
  };
  const f = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) {
    yield;
    for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) f[at(i, j, k)] = field(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  }
  // One point in every small cube that the skin passes through, in the middle of where it crosses the edges.
  const id = new Int32Array(f.length).fill(-1), pos: number[] = [], nor: number[] = [], idx: number[] = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8), offset = Array.from(v, (_, c) => at(c & 1, (c >> 1) & 1, c >> 2));
  for (let k = 0; k + 1 < n[2]; k++) for (let j = 0; j + 1 < n[1]; j++) for (let i = 0; i + 1 < n[0]; i++) {
    if (!i && !j) yield;
    const start = at(i, j, k);
    let inside = 0;
    for (let c = 0; c < 8; c++) { v[c] = f[start + offset[c]]; if (v[c] < 0) inside++; }
    if (!inside || inside === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++; }
    id[at(i, j, k)] = pos.length / 3;
    const p = [lo[0] + (i + x / m) * cell, lo[1] + (j + y / m) * cell, lo[2] + (k + z / m) * cell], e = cell * 0.4;
    const g = new THREE.Vector3(field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]), field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]), field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e)).normalize();
    pos.push(...p); nor.push(g.x, g.y, g.z);
  }
  const face = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k + 1 < n[2]; k++) for (let j = 1; j + 1 < n[1]; j++) for (let i = 1; i + 1 < n[0]; i++) {
    if (i === 1 && j === 1) yield;
    const v = f[at(i, j, k)] < 0;
    if (v !== f[at(i + 1, j, k)] < 0) face(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !v);
    if (v !== f[at(i, j + 1, k)] < 0) face(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !v);
    if (v !== f[at(i, j, k + 1)] < 0) face(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !v);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
