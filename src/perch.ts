import * as THREE from 'three';
import { Cells } from './world';

/** Triangles and where they lie. house: solid from its roof down to the ground, as all houses of the map are. */
export interface Sheet { pos: ArrayLike<number>; idx: ArrayLike<number> | null; at: THREE.Matrix4; house?: boolean }

/** How far around a point things are gathered, how far one gets from there before it is done anew, and how many triangles are looked at with each picture. */
export const REACH = 40;
const AWAY = 12, MANY = 60000;
/** What ends below the knee can be ridden up. Walls are felt at the height of the knee and of the chest. */
export const KNEE = 0.4;
const CHEST = 1.2;
/** Numbers for each triangle: three corners, and how level it lies, from 0 to 1. */
const N = 10;

/** The roofs and models close by as they really are, triangle by triangle: to stand on, to ride on, to bump into. */
export class Perch {
  private x = NaN; private z = NaN; private all: number[] = []; private cells = new Cells(4); private sheets: Sheet[] = [];
  /** Houses come first, up to this triangle. */ private houses = 0;
  private wait = 0;
  private job: { x: number; z: number; sheets: Sheet[]; n: number; from: number; all: number[]; cells: Cells; houses: number } | null = null;

  /** Whether everything around a point has been gathered. */
  has(x: number, z: number) { return Math.max(Math.abs(x - this.x), Math.abs(z - this.z)) < REACH - 6; }
  /** Gathers what is around a point, a little with each picture. find: what there is, houses first, or null while some of it is still on its way. */
  gather(x: number, z: number, find: () => Sheet[] | null): boolean {
    const here = Math.max(Math.abs(x - this.x), Math.abs(z - this.z)) < AWAY;
    if (!this.job) {
      if (here && this.wait-- > 0) return true;
      const sheets = find();
      if (!sheets) return false;
      this.wait = 20;
      // Parts of models come, go and move, as the cabins of a big wheel do.
      if (here && sheets.length === this.sheets.length && sheets.every((s, i) => s.pos === this.sheets[i].pos && s.at.equals(this.sheets[i].at))) return true;
      this.job = { x, z, sheets, n: 0, from: 0, all: [], cells: new Cells(4), houses: 0 };
    }
    const j = this.job;
    for (let left = MANY; left > 0 && j.n < j.sheets.length;) {
      const s = j.sheets[j.n], many = (s.idx ? s.idx.length : s.pos.length / 3) / 3, to = Math.min(many, j.from + left);
      this.add(s, j.from, to);
      left -= to - j.from; j.from = to;
      if (to < many) break;
      j.n++; j.from = 0;
      if (s.house) j.houses = j.all.length / N;
    }
    if (j.n < j.sheets.length) return false;
    Object.assign(this, { x: j.x, z: j.z, sheets: j.sheets, all: j.all, cells: j.cells, houses: j.houses, job: null });
    return Math.max(Math.abs(x - j.x), Math.abs(z - j.z)) < AWAY;
  }
  private add({ pos, idx, at }: Sheet, from: number, to: number) {
    const { x, z, all, cells } = this.job!, e = at.elements, p = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let t = from * 3; t < to * 3; t += 3) {
      for (let c = 0; c < 3; c++) {
        const o = (idx ? idx[t + c] : t + c) * 3, a = pos[o], b = pos[o + 1], d = pos[o + 2];
        p[c * 3] = e[0] * a + e[4] * b + e[8] * d + e[12]; p[c * 3 + 1] = e[1] * a + e[5] * b + e[9] * d + e[13]; p[c * 3 + 2] = e[2] * a + e[6] * b + e[10] * d + e[14];
      }
      const x0 = Math.min(p[0], p[3], p[6]), x1 = Math.max(p[0], p[3], p[6]), z0 = Math.min(p[2], p[5], p[8]), z1 = Math.max(p[2], p[5], p[8]);
      if (x0 > x + REACH || x1 < x - REACH || z0 > z + REACH || z1 < z - REACH) continue;
      const ux = p[3] - p[0], uy = p[4] - p[1], uz = p[5] - p[2], vx = p[6] - p[0], vy = p[7] - p[1], vz = p[8] - p[2], ny = uz * vx - ux * vz, l = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx);
      if (!l) continue;
      // Half a metre more on each side, for shoulders and handlebars. What reaches far out counts only as far as the edge.
      cells.add(all.length / N, Math.max(x0, x - REACH), Math.max(z0, z - REACH), Math.min(x1, x + REACH), Math.min(z1, z + REACH), 0.5);
      all.push(...p, Math.abs(ny) / l);
    }
  }

  /** How high a triangle is at a point, or NaN beside it. */
  private height(i: number, x: number, z: number) {
    const t = this.all, o = i * N, ax = t[o] - x, az = t[o + 2] - z, bx = t[o + 3] - x, bz = t[o + 5] - z, cx = t[o + 6] - x, cz = t[o + 8] - z;
    const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), u = (bx * cz - bz * cx) / area, v = (cx * az - cz * ax) / area, w = 1 - u - v;
    return u > -1e-4 && v > -1e-4 && w > -1e-4 ? u * t[o + 1] + v * t[o + 4] + w * t[o + 7] : NaN;
  }
  /** The highest thing to stand on that is not above y, or -Infinity. */
  under(x: number, z: number, y: number): number {
    let best = -Infinity;
    for (const i of this.cells.get(x, z)) if (this.all[i * N + 9] > 0.3) { const h = this.height(i, x, z); if (h <= y && h > best) best = h; }
    return best;
  }
  /** The top of the house that stands here, or -Infinity. */
  house(x: number, z: number): number {
    let best = -Infinity;
    for (const i of this.cells.get(x, z)) if (i < this.houses) { const h = this.height(i, x, z); if (h > best) best = h; }
    return best;
  }

  /** Moves a point out of the walls it touches when its feet are at y. Returns how hard it touched. */
  push(p: { x: number; z: number }, r: number, y: number): number {
    let hit = 0;
    for (let go = 0; go < 3; go++) {
      let deep = 0, nx = 0, nz = 0;
      const t = this.all;
      for (const i of this.cells.get(p.x, p.z)) {
        const o = i * N;
        if (t[o + 9] > 0.6) continue;
        // Cut the wall at the height of the knee and of the chest, and keep away from the line where it is cut.
        for (const h of [y + KNEE, y + CHEST]) {
          let n = 0, ax = 0, az = 0, bx = 0, bz = 0;
          for (let a = 0, b = 6; a < 9; b = a, a += 3) {
            const s = t[o + a + 1] - h, q = t[o + b + 1] - h;
            if (s > 0 === q > 0) continue;
            const k = s / (s - q), x = t[o + a] + (t[o + b] - t[o + a]) * k, z = t[o + a + 2] + (t[o + b + 2] - t[o + a + 2]) * k;
            if (n++) { bx = x; bz = z; } else { ax = x; az = z; }
          }
          if (n < 2) continue;
          const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, k = Math.min(1, Math.max(0, ((p.x - ax) * dx + (p.z - az) * dz) / l)), ex = p.x - ax - dx * k, ez = p.z - az - dz * k, d = Math.hypot(ex, ez);
          if (r - d > deep) { deep = r - d; nx = d ? ex / d : 1; nz = d ? ez / d : 0; }
        }
      }
      // The walls of the map's houses are not among the triangles, but their roofs tell where they stand. Looking all round shows the way out.
      let sx = 0, sz = 0;
      for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, x = Math.cos(a), z = Math.sin(a); if (this.house(p.x + x * r, p.z + z * r) > y + KNEE + r) { sx -= x; sz -= z; } }
      const l = Math.hypot(sx, sz);
      if (l > 0.01) {
        sx /= l; sz /= l;
        let a = 0, b = r;
        for (let n = 0; n < 5; n++) { const m = (a + b) / 2; if (this.house(p.x - sx * m, p.z - sz * m) > y + KNEE + m) b = m; else a = m; }
        if (r - b > deep) { deep = r - b; nx = sx; nz = sz; }
      }
      if (deep <= 0) break;
      p.x += nx * deep; p.z += nz * deep; hit = Math.max(hit, deep);
    }
    return hit;
  }

  /** How far one sees from a to b, from 0 to 1, before something is in the way. */
  sight(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) / 0.3), t = this.all, dx = (bx - ax) / n, dy = (by - ay) / n, dz = (bz - az) / n;
    for (let s = 0; s < n; s++) {
      const x = ax + dx * s, y = ay + dy * s, z = az + dz * s;
      if (this.house(x + dx, z + dz) > y + dy) return s / n;
      for (const i of this.cells.get(x + dx / 2, z + dz / 2)) {
        // Which side of the triangle both ends are on, and whether the line between them goes through it.
        const o = i * N, ux = t[o + 3] - t[o], uy = t[o + 4] - t[o + 1], uz = t[o + 5] - t[o + 2], vx = t[o + 6] - t[o], vy = t[o + 7] - t[o + 1], vz = t[o + 8] - t[o + 2];
        const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz;
        if (Math.abs(det) < 1e-9) continue;
        const wx = x - t[o], wy = y - t[o + 1], wz = z - t[o + 2], u = (wx * px + wy * py + wz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = wy * uz - wz * uy, qy = wz * ux - wx * uz, qz = wx * uy - wy * ux, v = (dx * qx + dy * qy + dz * qz) / det, k = (vx * qx + vy * qy + vz * qz) / det;
        if (v >= 0 && u + v <= 1 && k >= 0 && k <= 1) return s / n;
      }
    }
    return 1;
  }
}
