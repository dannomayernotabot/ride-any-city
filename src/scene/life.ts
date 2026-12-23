import * as THREE from 'three';
import { clamp, hash } from '../shared/geo';
import type { Road } from '../shared/types';
import type { World } from '../world';
import { world as shared } from './materials';
import { CAR_COLOURS, person } from './models';
import { carMaterial, carShapes, Many, place, type Props } from './props';

interface Path { road: Road; len: number; s: number[] }
interface Mover { on: Path | null; s: number; dir: number; x: number; y: number; z: number; yaw: number; v: number; want: number; off: number; seed: number; pitch: number }

const yawTo = (dx: number, dz: number) => Math.atan2(dx, -dz);
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Traffic and people. They only exist near the rider and start again somewhere else when left behind. */
export class Life {
  readonly group = new THREE.Group();
  private cars: Mover[] = []; private folk: Mover[] = [];
  private shapes: Many[]; private crowd: THREE.InstancedMesh; private looks: THREE.InstancedBufferAttribute[];
  private paths: Path[] = []; private close: Path[] = []; private ends = new Map<number, [Path, number][]>();
  private seen = -1; private wait = 0; private tick = 0; private room = 0;
  honk = 0;

  constructor(private world: World, private props: Props, cars = 60, folk = 110) {
    const paint = carMaterial();
    this.shapes = carShapes().map((g) => new Many(g, paint, cars, true, true));
    for (const s of this.shapes) this.group.add(s.mesh);
    const blank = (i: number): Mover => ({ on: null, s: 0, dir: 1, x: 0, y: 0, z: 0, yaw: 0, v: 0, want: 0, off: 0, seed: hash(i, 77), pitch: 0 });
    for (let i = 0; i < cars; i++) this.cars.push(blank(i));
    for (let i = 0; i < folk; i++) this.folk.push(blank(i + 500));

    const g = person(), m = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    this.looks = ['skin', 'top', 'legs', 'hair', 'gait'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(folk * 3), 3); g.setAttribute(n, a); return a; });
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = shared.time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; attribute vec2 swing; attribute vec3 skin, top, legs, hair, gait; varying vec3 vLook; uniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vLook = part < .5 ? skin : part < 1.5 ? top : part < 2.5 ? legs : part < 3.5 ? hair : vec3(.05);
          { float a = sin(uTime * gait.x + gait.y) * .5 * swing.x * gait.z, y = transformed.y - swing.y, z = transformed.z; transformed.y = swing.y + y * cos(a) - z * sin(a); transformed.z = y * sin(a) + z * cos(a);
            transformed.y += abs(cos(uTime * gait.x + gait.y)) * .03 * gait.z; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLook;').replace('#include <color_fragment>', 'diffuseColor.rgb = vLook;');
    };
    this.crowd = new THREE.InstancedMesh(g, m, folk);
    this.crowd.frustumCulled = false; this.crowd.castShadow = true;
    this.group.add(this.crowd);
    const c = new THREE.Color(), list = (l: number[], i: number, k: number) => c.set(l[Math.floor(hash(i, k) * l.length)]);
    const SKIN = [0xf0cba8, 0xd9a47c, 0xb57f58, 0x8a5a3c, 0x5f3d2a, 0xe8bd98], TOP = [0xf2b21b, 0x2f4858, 0x7a2e2e, 0x3c5f46, 0x1f2226, 0xd8d4c8, 0x5b6f8f, 0x8f5f7a, 0x9a9384, 0x35524e], LEGS = [0x23262d, 0x36445c, 0x5a5246, 0x1b1c1f, 0x7b7466], HAIR = [0x1a1412, 0x3a2618, 0x6d4a2a, 0x9a9288, 0xb58a52, 0x2a4a5a];
    for (let i = 0; i < folk; i++) {
      list(SKIN, i, 1).toArray(this.looks[0].array, i * 3); list(TOP, i, 2).toArray(this.looks[1].array, i * 3);
      list(LEGS, i, 3).toArray(this.looks[2].array, i * 3); list(HAIR, i, 4).toArray(this.looks[3].array, i * 3);
    }
  }

  private learn() {
    this.seen = this.world.version;
    this.paths = []; this.ends.clear();
    for (const t of this.world.tiles.values()) if (!t.data.lod) for (const road of t.data.roads) {
      if (road.rank < 2) continue;
      const s = [0], p = road.pts;
      for (let i = 3; i < p.length; i += 3) s.push(s[s.length - 1] + Math.hypot(p[i] - p[i - 3], p[i + 2] - p[i - 1]));
      const path = { road, s, len: s[s.length - 1] };
      if (path.len < 4) continue;
      this.paths.push(path);
      for (const e of [0, 1]) { const i = e ? p.length - 3 : 0, k = this.cell(p[i], p[i + 2]), l = this.ends.get(k); if (l) l.push([path, e]); else this.ends.set(k, [[path, e]]); }
    }
    const alive = new Set(this.paths);
    for (const m of [...this.cars, ...this.folk]) if (m.on && !alive.has(m.on)) m.on = null;
  }
  private cell = (x: number, z: number) => Math.round(x / 6) * 65536 + Math.round(z / 6);
  private at(p: Path, s: number, off: number): { x: number; y: number; z: number; dx: number; dz: number } {
    let i = 1;
    while (i < p.s.length - 1 && p.s[i] < s) i++;
    const a = p.road.pts, o = i * 3 - 3, l = p.s[i] - p.s[i - 1] || 1, t = clamp((s - p.s[i - 1]) / l, -0.5, 1.5), dx = (a[o + 3] - a[o]) / l, dz = (a[o + 5] - a[o + 2]) / l;
    return { x: a[o] + dx * t * l - dz * off, y: a[o + 1] + (a[o + 4] - a[o + 1]) * t, z: a[o + 2] + dz * t * l + dx * off, dx, dz };
  }
  private spawn(m: Mover, x: number, z: number, near: number, far: number, walks: boolean) {
    for (let go = 0; go < 6 && this.close.length; go++) {
      const p = this.close[Math.floor(Math.random() * this.close.length)], r = p.road;
      if (walks ? r.walk < 0.9 || r.bridge : r.half < 2.4 || (r.rank < 3 && Math.random() < 0.55)) continue;
      const s = Math.random() * p.len, dir = !walks && r.oneway ? 1 : Math.random() < 0.5 ? 1 : -1;
      const off = walks ? (Math.random() < 0.5 ? 1 : -1) * (r.half + 0.5 + r.walk * (0.35 + Math.random() * 0.45)) : this.lane(r, dir);
      const q = this.at(p, s, off), d = Math.hypot(q.x - x, q.z - z);
      if (d < near || d > far) continue;
      Object.assign(m, { on: p, s, dir, off, x: q.x, y: q.y, z: q.z, yaw: yawTo(q.dx * dir, q.dz * dir), v: 0, want: walks ? 1.05 + Math.random() * 0.55 : 7 + r.rank * 1.6 + Math.random() * 2.5 });
      if (r.rank > 5 && !walks) m.want = 24;
      return;
    }
  }
  private lane(r: Road, dir: number): number {
    const side = this.world.region.left ? -1 : 1;
    if (r.oneway) { const n = Math.max(1, Math.round((r.half * 2) / 3.4)), i = Math.floor(Math.random() * n); return -r.half + ((i + 0.5) * r.half * 2) / n; }
    return dir * side * (r.half > 5.8 && Math.random() < 0.5 ? r.half * 0.72 : Math.min(r.half * 0.45, 2));
  }
  /** At the end of a street: go on along whichever street leads most nearly straight ahead. */
  private onward(m: Mover): boolean {
    const p = m.on!, e = m.dir > 0 ? p.road.pts.length - 3 : 0, x = p.road.pts[e], z = p.road.pts[e + 2], here = this.at(p, m.dir > 0 ? p.len : 0, 0);
    let best = 1.9, next: [Path, number] | null = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [q, end] of this.ends.get(this.cell(x + i * 6, z + j * 6)) ?? []) {
      if (q === p || (q.road.oneway && end === 1)) continue;
      const o = end ? q.road.pts.length - 3 : 0;
      if (Math.hypot(q.road.pts[o] - x, q.road.pts[o + 2] - z) > 5) continue;
      const a = this.at(q, end ? q.len : 0, 0), k = end ? -1 : 1, turn = Math.abs(turnTo(yawTo(here.dx * m.dir, here.dz * m.dir), yawTo(a.dx * k, a.dz * k))) + Math.random() * 0.7;
      if (turn < best) { best = turn; next = [q, k]; }
    }
    if (!next) return false;
    m.on = next[0]; m.dir = next[1]; m.s = m.dir > 0 ? 0 : m.on.len; m.off = this.lane(m.on.road, m.dir);
    return true;
  }

  update(dt: number, me: { x: number; y: number; z: number; yaw: number; v: number }) {
    if (this.seen !== this.world.version) { this.learn(); this.wait = 0; }
    if ((this.wait -= dt) <= 0) {
      this.wait = 1;
      this.close = this.paths.filter((p) => { const a = p.road.pts; for (let i = 0; i < a.length; i += 3) if (Math.hypot(a[i] - me.x, a[i + 2] - me.z) < 260) return true; return false; });
      // A lone road through the desert is no place for a traffic jam.
      this.room = this.close.reduce((a, p) => a + (p.road.rank > 2 ? p.len / 38 : p.len / 110), 0);
    }
    this.tick++;
    this.honk = Math.max(0, this.honk - dt);
    for (const s of this.shapes) s.n = 0;
    this.cars.forEach((c, i) => {
      if (!c.on || Math.hypot(c.x - me.x, c.z - me.z) > 250) { c.on = null; if (i < this.room && (this.tick + i) % 9 === 0) this.spawn(c, me.x, me.z, this.tick < 200 ? 25 : 95, 215, false); if (!c.on) return; }
      // Keep a gap to whatever is ahead: other cars, the rider, a red light.
      const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw);
      let free = 60;
      const ahead = (x: number, z: number, wide: number, long: number) => { const dx = x - c.x, dz = z - c.z, a = dx * fx + dz * fz, b = Math.abs(dx * fz - dz * fx); if (a > 0 && a < free + long && b < wide) free = Math.max(0, a - long); };
      for (const o of this.cars) if (o !== c && o.on && Math.abs(o.y - c.y) < 3) ahead(o.x, o.z, 1.7, 5.6);
      if (Math.abs(me.y - c.y) < 3) { const was = free; ahead(me.x, me.z, 1.5, 4.2); if (free < was && free < 3 && c.v > 2 && !this.honk) this.honk = 6; }
      if ((this.tick + i) % 4 === 0) { c.pitch = 0; this.props.signalsNear(c.x, c.z, 34, (x, z, yaw) => { const dx = x - c.x, dz = z - c.z, a = dx * fx + dz * fz; if (Math.cos(yaw - c.yaw) < -0.8 && Math.abs(dx * fz - dz * fx) < 11 && a > 15 && a < 32 && !this.props.go(c.yaw)) c.pitch = Math.max(0.01, a - 18); }); }
      if (c.pitch) free = Math.min(free, c.pitch);
      const goal = Math.min(c.want, Math.max(0, free - 1) * 0.9);
      c.v += clamp(goal - c.v, -9 * dt, 2.4 * dt);
      c.s += c.v * dt * c.dir;
      if ((c.s > c.on.len || c.s < 0) && !this.onward(c)) { c.on = null; return; }
      const reach = 4 + c.v * 0.35, q = this.at(c.on, clamp(c.s + reach * c.dir, 0, c.on.len), c.off);
      const dx = q.x - c.x, dz = q.z - c.z, d = Math.hypot(dx, dz);
      if (d > 45) { c.on = null; return; }
      const turn = turnTo(c.yaw, yawTo(dx, dz));
      if (d > 0.5) c.yaw += clamp(turn, -1.6 * dt, 1.6 * dt) * Math.min(1, c.v / 3);
      const go = c.v * dt * (d > reach * 1.4 ? 1.12 : d < reach * 0.6 ? 0.8 : 1);
      c.x += Math.sin(c.yaw) * go; c.z -= Math.cos(c.yaw) * go;
      const y0 = this.world.floor(c.x, c.z, c.y + 0.6).y, y1 = this.world.floor(c.x + fx * 1.5, c.z + fz * 1.5, c.y + 0.9).y;
      c.y += clamp(y0 - c.y, -6 * dt, 6 * dt);
      const k = c.seed < 0.5 ? 0 : c.seed < 0.88 ? 1 : 2, m = this.shapes[k];
      m.tint(m.add(c.x, c.y + 0.05, c.z, c.yaw, Math.atan2(clamp(y1 - y0, -0.6, 0.6), 1.5)), PAINTS[Math.floor(c.seed * 991) % PAINTS.length]);
    });
    for (const s of this.shapes) s.done();

    const mat = this.crowd.instanceMatrix.array as Float32Array, gait = this.looks[4];
    let n = 0;
    this.folk.forEach((f, i) => {
      if (!f.on || Math.hypot(f.x - me.x, f.z - me.z) > 135) { f.on = null; if ((this.tick + i) % 7 === 0) this.spawn(f, me.x, me.z, this.tick < 200 ? 8 : 45, 125, true); }
      if (!f.on) { place(mat, i, 0, -999, 0, 0, 0, 0.001); return; }
      const near = Math.hypot(f.x - me.x, f.z - me.z) < 2.2;
      f.v = near ? 0 : f.want;
      f.s += f.v * dt * f.dir;
      if (f.s < 1 || f.s > f.on.len - 1) f.dir *= -1;
      const q = this.at(f.on, clamp(f.s, 0, f.on.len), f.off);
      f.x = q.x; f.z = q.z; f.y = this.world.land(q.x, q.z);
      f.yaw += turnTo(f.yaw, yawTo(q.dx * f.dir, q.dz * f.dir)) * Math.min(1, dt * 6);
      place(mat, i, f.x, f.y + 0.03, f.z, f.yaw, 0, 0.94 + f.seed * 0.14);
      gait.setXYZ(i, f.want * 4.6, f.seed * 40, near ? 0 : 1);
      n = i + 1;
    });
    this.crowd.count = Math.max(1, n);
    this.crowd.instanceMatrix.needsUpdate = true;
    gait.needsUpdate = true;
  }
  close_() { this.group.removeFromParent(); this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); o.dispose(); } }); }
}
const PAINTS = CAR_COLOURS.map((c) => new THREE.Color(c));
