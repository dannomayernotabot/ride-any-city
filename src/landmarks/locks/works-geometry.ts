import * as THREE from 'three';
import { made, type Made, type P2, type P3 } from '../kit';

export const pipe = 0xaeb3b5, yellow = 0xd9a52a, bed = -6, dry = 0x8f8a7e;

// The quays have hundreds of identical posts and thousands of narrow courses of concrete.
// Write the faces straight into the same buffers, with a colour at each corner of a weathered face.
export class Faces {
  private pos: Float32Array;
  private nor: Float32Array;
  private rgb: Float32Array;
  private colour = new THREE.Color();
  private shade = -1;
  used = 0;
  constructor(triangles: number) {
    this.pos = new Float32Array(triangles * 9);
    this.nor = new Float32Array(this.pos.length);
    this.rgb = new Float32Array(this.pos.length);
  }
  private vertex(a: P3, x: number, y: number, z: number, col: number) {
    const i = this.used * 3;
    this.pos[i] = a[0]; this.pos[i + 1] = a[1]; this.pos[i + 2] = a[2];
    this.nor[i] = x; this.nor[i + 1] = y; this.nor[i + 2] = z;
    if (col !== this.shade) this.colour.setHex(this.shade = col);
    this.colour.toArray(this.rgb, i); this.used++;
  }
  quad(a: P3, b: P3, c: P3, d: P3, bottom: number, top = bottom) {
    const u = b[0] - a[0], v = b[1] - a[1], w = b[2] - a[2], p = c[0] - a[0], q = c[1] - a[1], r = c[2] - a[2];
    const x = v * r - w * q, y = w * p - u * r, z = u * q - v * p, k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    this.vertex(a, x * k, y * k, z * k, bottom); this.vertex(b, x * k, y * k, z * k, bottom); this.vertex(c, x * k, y * k, z * k, top);
    if (c === d) return;
    this.vertex(a, x * k, y * k, z * k, bottom); this.vertex(c, x * k, y * k, z * k, top); this.vertex(d, x * k, y * k, z * k, top);
  }
  // A vertical wall panel with a different stain at each corner.
  panel(a: P3, b: P3, c: P3, d: P3, ca: number, cb: number, cc: number, cd: number) {
    const dx = b[0] - a[0], dz = b[2] - a[2], length = Math.hypot(dx, dz), x = -dz / length, z = dx / length;
    this.vertex(a, x, 0, z, ca); this.vertex(b, x, 0, z, cb); this.vertex(c, x, 0, z, cc);
    this.vertex(a, x, 0, z, ca); this.vertex(c, x, 0, z, cc); this.vertex(d, x, 0, z, cd);
  }
  top(points: P2[], y: number, col: number) {
    const p: P3[] = points.map(([x, z]) => [x, y, z]);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(points.map(([x, z]) => new THREE.Vector2(x, z)), [])) this.quad(p[c], p[b], p[a], p[a], col);
  }
  // A beam between two points, with vertical sides even on a flight of stairs.
  beam(a: P3, b: P3, width: number, height: number, col: number) {
    const dx = b[0] - a[0], dz = b[2] - a[2], k = width / (2 * (Math.hypot(dx, dz) || 1));
    const corner = ([x, y, z]: P3, i: number, j: number): P3 => [x - i * dz * k, y + j * height / 2, z + i * dx * k];
    const p = corner(a, 1, -1), q = corner(b, 1, -1), r = corner(b, -1, -1), s = corner(a, -1, -1);
    const t = corner(a, 1, 1), u = corner(b, 1, 1), v = corner(b, -1, 1), w = corner(a, -1, 1);
    this.quad(p, q, u, t, col); this.quad(r, s, w, v, col); this.quad(t, u, v, w, col);
    this.quad(s, r, q, p, col); this.quad(q, r, v, u, col); this.quad(s, p, t, w, col);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: number) {
    this.beam([x - w / 2, y, z], [x + w / 2, y, z], d, h, col);
  }
  post(x: number, z: number, y: number, high: number, r: number, col: number, n = 5, end = r, cap = false) {
    let a: P3 = [x + r, y, z], b: P3 = [x + end, high, z];
    const centre: P3 = [x, high, z];
    for (let i = 1; i <= n; i++) {
      const angle = i * Math.PI * 2 / n, u = Math.cos(angle), v = Math.sin(angle);
      const c: P3 = [x + r * u, y, z + r * v], d: P3 = [x + end * u, high, z + end * v];
      this.quad(c, a, b, d, col);
      if (cap) this.quad(d, b, centre, centre, col);
      a = c; b = d;
    }
  }
  geometry(name: string) {
    const g = new THREE.BufferGeometry(), end = this.used * 3;
    if (end > this.pos.length) throw new Error(name + ' needs ' + end / 9 + ' triangles');
    for (const [key, a] of [['position', this.pos], ['normal', this.nor], ['color', this.rgb]] as const) g.setAttribute(key, new THREE.BufferAttribute(a.subarray(0, end), 3));
    return g;
  }
  mesh(kind: Made, name: string) {
    const m = made([this.geometry(name)], kind); m.name = name;
    return m;
  }
}

// Galvanized pipe, with crossed wires below the waist rail.
export function rail(f: Faces, a: P3, b: P3, spacing = 2) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], length = Math.hypot(dx, dz);
  if (length < .03) return;
  const n = Math.ceil(length / spacing), at = (t: number, h: number, s = 0): P3 => [a[0] + dx * t - dz / length * s, a[1] + dy * t + h, a[2] + dz * t + dx / length * s];
  f.quad(at(0, .076), at(1, .076), at(1, .12), at(0, .12), pipe);
  for (const h of [1.1, .65]) {
    const r = h === 1.1 ? .034 : .021;
    for (let i = 0; i < 5; i++) {
      const p = i * Math.PI * .4, q = p + Math.PI * .4;
      const point = (t: number, angle: number) => at(t, h + r * Math.cos(angle), r * Math.sin(angle));
      f.quad(point(0, p), point(1, p), point(1, q), point(0, q), pipe);
    }
  }
  for (let i = 0; i <= n; i++) {
    const t = i / n, [x, y, z] = at(t, 0);
    f.post(x, z, y, y + 1.1, .033, pipe, 4);
    if (i) for (const h of [.105, .645]) {
      const j = (i - 1) / n, k = .75 - h;
      f.quad(at(j, h), at(t, k), at(t, k + .012), at(j, h + .012), 0x929ba0);
    }
  }
}
