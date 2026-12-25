import * as THREE from 'three';
import { clamp, toLocal } from '../shared/geo';
import { RISE } from '../shared/types';
import { GRASS, PLAIN, ROCK, STONE, Surf } from '../worker/geom';
import { Trim } from '../worker/trim';
import { geometry, type World } from '../world';
import { surface } from './materials';
import { unpack } from './pack';

type V = [number, number, number];
interface Wall { kind: number; h: number; p: [number, number][] }
const LOOK: [rgb: number, kind: number][] = [[0x6f6c64, ROCK], [0x99968d, PLAIN], [0x8d877b, STONE], [0x66523d, PLAIN]];

/** The walls that hold up the slopes of a hilly town, where the city has written them all down. Each square of the map gets its walls once it stands. */
export class Shoring {
  readonly group = new THREE.Group();
  private stone = surface(0, THREE.DoubleSide); private lawn = surface(1, THREE.DoubleSide); private made = new Map<string, THREE.Group | null>(); private version = -1;
  private constructor(private w: World, private all: Wall[]) {}
  static async load(w: World, file: string) {
    const { head } = await unpack<{ walls: number[][] }>(import.meta.env.BASE_URL + file);
    return new Shoring(w, head.walls.map(([kind, h, ...d]) => {
      const p: [number, number][] = [];
      for (let i = 0, a = 0, b = 0; i < d.length; i += 2) { a += d[i]; b += d[i + 1]; p.push(toLocal(w.origin, a / 1e6, b / 1e6)); }
      return { kind, h: h / 100, p };
    }));
  }
  update() {
    if (this.version === this.w.version) return;
    // One square in each frame.
    for (const { data: d } of this.w.tiles.values()) if (d.lod === 0 && !this.made.has(d.key)) { const g = this.square(d.x, d.z, d.size); this.made.set(d.key, g); if (g) this.group.add(g); return; }
    for (const [k, g] of this.made) if (![...this.w.tiles.values()].some((t) => t.data.key === k && t.data.lod === 0)) { if (g) { this.group.remove(g); g.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); } this.made.delete(k); }
    this.version = this.w.version;
  }
  private square(x0: number, z0: number, size: number): THREE.Group | null {
    const face = new Surf(), grass = new Surf(), rails = new Surf(), trim = new Trim(rails, []), w = this.w, land = (x: number, z: number) => w.land(x, z);
    for (const { kind, h, p } of this.all) for (let i = 1, u = 0; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 4)), dx = (bx - ax) / (len || 1), dz = (bz - az) / (len || 1);
      if (Math.abs((ax + bx) / 2 - x0 - size / 2) > size || Math.abs((az + bz) / 2 - z0 - size / 2) > size) continue;
      let last: [V, V] | null = null;
      for (let q = 0; q < n; q++) {
        const at = (k: number): [number, number] => [ax + (bx - ax) * k / n, az + (bz - az) * k / n], [cx, cz] = at(q), [ex, ez] = at(q + 1), mx = (cx + ex) / 2, mz = (cz + ez) / 2;
        // Each piece belongs to the square its middle lies in.
        const mine = mx >= x0 && mz >= z0 && mx < x0 + size && mz < z0 + size, left = land(mx + dz * 7, mz - dx * 7), right = land(mx - dz * 7, mz + dx * 7), s = left > right ? 1 : -1, step = Math.abs(left - right);
        // The heights of the ground know no steps, only a steep slope where the wall is. So the wall stands out of the slope with its upper part and the rest is filled up behind it.
        const tall = Math.min((h || step * 0.8) * 0.62, step * 0.5 + 0.55);
        if (!mine || tall < 0.35 || [0, 1.5, 3].some((r) => w.paves(mx - dz * r, mz + dx * r) || w.paves(mx + dz * r, mz - dx * r)) || w.wet(mx, mz) || w.rise(mx, mz) === RISE.road || w.rise(mx - dz * s * 0.8, mz + dx * s * 0.8) === RISE.road && w.rise(mx + dz * s * 0.8, mz - dx * s * 0.8) === RISE.road) { last = null; continue; }
        // It never rises above the ground it holds.
        const nx = -dz * s, nz = dx * s, up = (x: number, z: number) => Math.min(tall, Math.max(land(x - nx * 4, z - nz * 4), land(x - nx * 7, z - nz * 7)) + 0.12 - land(x, z)), top = (x: number, z: number): V => [x, land(x, z) + Math.max(0, up(x, z)), z], a = last ? last[0] : top(cx, cz), b = top(ex, ez), [rgb, look] = LOOK[kind], T = 0.35, L = len / n, high = up(mx, mz);
        // The lawn behind it ends where a street, a walk or a path begins. Without room for one the wall holds up the walk itself, and shows its back above it.
        const wide = clamp(high * 3.2, 3, 8); let deep = 0; while (deep < wide && !w.rise(mx - nx * (deep + 0.5), mz - nz * (deep + 0.5)) && !w.rise(ex - nx * (deep + 0.5), ez - nz * (deep + 0.5)) && !w.rise(cx - nx * (deep + 0.5), cz - nz * (deep + 0.5))) deep += 0.5;
        if (high < 0.35 || w.rise(mx, mz)) { last = null; u += L; continue; }
        const put = (out: Surf, v: V[], m: V, uv: [number, number][], c: number, k: number) => { const id = v.map((e, j) => out.vert(e[0] - x0, e[1], e[2] - z0, m[0], m[1], m[2], uv[j][0], uv[j][1], c, k)); if (s > 0) out.quad(id[0], id[1], id[2], id[3]); else out.quad(id[3], id[2], id[1], id[0]); };
        const foot = (e: V): V => [e[0] + nx * 0.12 * high, Math.min(e[1] - high - 0.6, land(e[0] + nx * 2, e[2] + nz * 2) - 0.2), e[2] + nz * 0.12 * high], back = (e: V, r: number, y: number): V => [e[0] - nx * r, e[1] + y, e[2] - nz * r];
        put(face, [foot(a), foot(b), b, a], [nx, 0, nz], [[u, 0], [u + L, 0], [u + L, high + 0.6], [u, high + 0.6]], rgb, look);
        put(face, [a, b, back(b, T, 0), back(a, T, 0)], [0, 1, 0], [[u, 0], [u + L, 0], [u + L, T], [u, T]], rgb, look === ROCK ? ROCK : PLAIN);
        const rest = (e: V): V => { const x = e[0] - nx * deep, z = e[2] - nz * deep; return [x, land(x, z) - 0.05, z]; };
        if (deep < 1.5) { const down = (e: V): V => { const x = e[0] - nx * T, z = e[2] - nz * T; return [x, Math.min(e[1], land(x, z)) - 0.05, z]; }; put(face, [back(a, T, 0), back(b, T, 0), down(b), down(a)], [-nx, 0, -nz], [[u, high], [u + L, high], [u + L, 0], [u, 0]], rgb, look); }
        else put(grass, [back(a, T, -0.08), back(b, T, -0.08), rest(b), rest(a)], [0, 1, 0], [[a[0], a[2]], [b[0], b[2]], [rest(b)[0], rest(b)[2]], [rest(a)[0], rest(a)[2]]], 0x6b7d49, GRASS);
        if (high > 1.25 && kind !== 0) trim.railing([a[0] - nx * 0.18 - x0, a[1], a[2] - nz * 0.18 - z0], [b[0] - nx * 0.18 - x0, b[1], b[2] - nz * 0.18 - z0], 0x4a4f50);
        last = [b, b]; u += L;
      }
    }
    if (!face.count) return null;
    const g = new THREE.Group();
    g.position.set(x0, 0, z0);
    for (const [s, m] of [[face, this.stone], [grass, this.lawn], [rails, this.stone]] as const) if (s.count) { const o = new THREE.Mesh(geometry(s.mesh()!, true), m); o.receiveShadow = true; o.castShadow = s === face; g.add(o); }
    return g;
  }
  close() { this.group.removeFromParent(); this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.stone.dispose(); this.lawn.dispose(); }
}
