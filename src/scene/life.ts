import * as THREE from 'three';
import { clamp, hash, smooth } from '../shared/geo';
import type { Road } from '../shared/types';
import { BUSY, forFeet, RISE } from '../shared/types';
import type { World } from '../world';
import { folk as folkOf, outfit, OWN, type Person } from './people';
import { Fleet, KINDS, kindOf, paintOf, taxisOf } from './cars';
import { place, Under } from './many';
import { beams } from './lamps';
import { small } from './pack';
import type { Props } from './props';

interface Path { road: Road; len: number; s: number[] }
interface Mover { on: Path | null; s: number; dir: number; x: number; y: number; z: number; yaw: number; v: number; want: number; off: number; seed: number; pitch: number; /** How far a person still steps to the side, out of your way. */ aside: number; /** Where in the walk a person is, and how much they walk: 0 stands. For a car, how far its wheels have turned. */ step: number; walk: number; /** Which kind of car. */ kind: number; /** Whether it slows down. */ brake: number; /** Which of the city's taxis it is, from 1 on, or 0. */ taxi: number }

const yawTo = (dx: number, dz: number) => Math.atan2(dx, -dz);
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** Where people walk, measured from the middle of the street: on the sidewalk, or all over a street that has no cars. */
const band = (r: Road): [number, number] => (r.rank ? [r.half + r.verge + 0.4, r.half + r.walk - 0.35] : [0.4 - r.half, r.half - 0.4]);
const sideOf = (r: Road, off: number) => (r.rank ? Math.sign(off) || 1 : 1);

/** Traffic and people. They only exist near the rider and start again somewhere else when left behind. */
export class Life {
  readonly group = new THREE.Group();
  private cars: Mover[] = []; private folk: Mover[] = [];
  private fleet: Fleet; private feet: Under; private dress = new Float32Array(0); private crowds: { mesh: THREE.InstancedMesh; own: THREE.InstancedBufferAttribute[] }[] = []; private cast: Person[] = []; private cancel: () => void;
  private paths: Path[] = []; private close: Path[] = []; private walks: Path[] = []; private ends = new Map<number, [Path, number][]>();
  private seen = -1; private wait = 0; private tick = 0; private room = 0; private crowd = 0; private here = 0; /** From 0 to 1: how much is going on around the rider. */ private busy = 0; private coats: THREE.Color[];
  honk = 0;
  /** How much traffic there is around here, from 0 to 1. */ get traffic() { return Math.min(1, this.room / 40); }

  constructor(private world: World, private props: Props, cars = 60, folk = small() ? 160 : 340) {
    this.fleet = new Fleet(this.group, cars, 24, undefined, true);
    taxisOf(world.region.street.taxis); this.coats = world.region.street.taxis.map((t) => new THREE.Color(t.body));
    this.feet = new Under(folk); this.group.add(this.feet.mesh);
    const blank = (i: number): Mover => ({ on: null, s: 0, dir: 1, x: 0, y: 0, z: 0, yaw: 0, v: 0, want: 0, off: 0, seed: hash(i, 77), pitch: 0, aside: 0, step: hash(i, 78), walk: 1, kind: kindOf(world.region.cc, hash(i, 77)), brake: 0, taxi: 0 });
    for (let i = 0; i < cars; i++) this.cars.push(blank(i));
    for (let i = 0; i < folk; i++) this.folk.push(blank(i + 500));

    this.cancel = folkOf((all) => this.invite(all, folk));
  }

  /** Everyone is one of a few people, in clothes of other colours. From farther off they are drawn with fewer triangles. */
  private invite(all: Person[], n: number) {
    this.cast = all;
    const max = Math.ceil(n / all.length);
    for (const p of all) for (const [far, shape] of p.shapes.entries()) {
      const g = shape.clone(), own = OWN.map((name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; }), mesh = new THREE.InstancedMesh(g, p.look, max);
      mesh.frustumCulled = false; mesh.castShadow = far < 2; mesh.receiveShadow = true; mesh.customDepthMaterial = p.shade; mesh.count = 0; mesh.visible = false;
      this.crowds.push({ mesh, own });
      this.group.add(mesh);
    }
    this.dress = new Float32Array(this.folk.flatMap((_, i) => outfit(i, all[i % all.length])));
  }
  private learn() {
    this.seen = this.world.version;
    const alive = new Map<Road, Path>();
    this.paths = []; this.ends.clear();
    for (const t of this.world.tiles.values()) if (!t.data.lod) for (const road of t.data.roads) {
      if (road.rank < 2 && !forFeet(road)) continue;
      const s = [0], p = road.pts;
      for (let i = 3; i < p.length; i += 3) s.push(s[s.length - 1] + Math.hypot(p[i] - p[i - 3], p[i + 2] - p[i - 1]));
      const path = { road, s, len: s[s.length - 1] };
      if (path.len < 4) continue;
      this.paths.push(path); alive.set(road, path);
      for (const e of [0, 1]) { const i = e ? p.length - 3 : 0, k = this.cell(p[i], p[i + 2]), l = this.ends.get(k); if (l) l.push([path, e]); else this.ends.set(k, [[path, e]]); }
    }
    // Paths are new on every arrival. Keep the traffic on roads that are still here.
    for (const m of [...this.cars, ...this.folk]) if (m.on) m.on = alive.get(m.on.road) ?? null;
  }
  private cell = (x: number, z: number) => Math.round(x / 6) * 65536 + Math.round(z / 6);
  private at(p: Path, s: number, off: number): { x: number; y: number; z: number; dx: number; dz: number } {
    let i = 1;
    while (i < p.s.length - 1 && p.s[i] < s) i++;
    const a = p.road.pts, o = i * 3 - 3, l = p.s[i] - p.s[i - 1] || 1, t = clamp((s - p.s[i - 1]) / l, -0.5, 1.5), dx = (a[o + 3] - a[o]) / l, dz = (a[o + 5] - a[o + 2]) / l;
    return { x: a[o] + dx * t * l - dz * off, y: a[o + 1] + (a[o + 4] - a[o + 1]) * t, z: a[o + 2] + dz * t * l + dx * off, dx, dz };
  }
  private spawn(m: Mover, x: number, z: number, near: number, far: number, walks: boolean) {
    const all = walks ? this.walks : this.close;
    for (let go = 0; go < 6 && all.length; go++) {
      const p = all[Math.floor(Math.random() * all.length)], r = p.road;
      if (!walks && (r.rank < 2 || r.half < 2.4 || (r.rank < 3 && Math.random() < 0.55) || (KINDS[m.kind].long > 6 && (r.rank < 3 || r.half < 4)))) continue;
      // Where homes stand behind lawns few people are about.
      if (walks && r.verge && Math.random() < 0.8) continue;
      const s = Math.random() * p.len, dir = !walks && r.oneway ? 1 : Math.random() < 0.5 ? 1 : -1;
      const [lo, hi] = band(r), off = !walks ? this.lane(r, dir) : !r.rank ? lo + Math.random() * (hi - lo) : (Math.random() < 0.5 ? 1 : -1) * (r.half + (r.verge ? r.verge + 0.35 + Math.random() * 0.8 : 0.5 + r.walk * (0.28 + Math.random() * (0.4 + 0.12 * this.busy))));
      const q = this.at(p, s, off), d = Math.hypot(q.x - x, q.z - z);
      if (d < near || d > far || (walks ? !this.paved(r, q.x, q.z) : this.cars.some((o) => o !== m && o.on && Math.abs(o.y - q.y) < 4 && Math.hypot(o.x - q.x, o.z - q.z) < 2 + (KINDS[o.kind].long + KINDS[m.kind].long) / 2))) continue;
      Object.assign(m, { on: p, s, dir, off, x: q.x, y: q.y, z: q.z, yaw: yawTo(q.dx * dir, q.dz * dir), v: 0, want: walks ? 1.05 + Math.random() * 0.55 : 7 + r.rank * 1.6 + Math.random() * 2.5 });
      if (r.rank > 5 && !walks) m.want = 24;
      if (!walks) this.hire(m, r);
      // Some just stand there and look at the street.
      if (walks) { m.pitch = 0; if (Math.random() < 0.1) { m.want = 0; m.pitch = -Math.sign(off) * dir * (1.2 + Math.random() * 0.6); m.walk = 0; } }
      return;
    }
  }
  /** Makes some of the cars taxis: many where most is going on, hardly any between quiet homes. */
  private hire(m: Mover, r: Road) {
    const { taxis, taxi } = this.world.region.street, was = m.taxi;
    m.taxi = 0;
    if (Math.random() < taxi * (r.rank > 2 ? 1 : 0.6) * (0.12 + 1.15 * smooth(1, 26, this.bustle(m.x, m.z)))) { const i = Math.floor(Math.random() * taxis.length); m.taxi = i + 1; m.kind = taxis[i].tall || m.seed < 0.3 ? 1 : 0; }
    else if (was) m.kind = kindOf(this.world.region.cc, m.seed);
  }
  /** How many shops are close by. */
  private bustle(x: number, z: number): number {
    const d = this.world.tile(x, z)?.data, at = (v: number) => clamp(Math.floor((v / d!.size) * BUSY), 0, BUSY - 1);
    return d ? d.busy[at(z - d.z) * BUSY + at(x - d.x)] / 2 : 0;
  }
  private paved(r: Road, x: number, z: number) { const up = this.world.rise(x, z); return up === RISE.walk || (!r.rank && up === RISE.foot); }
  /** Goes over from a street without cars to the sidewalk that lies across its end, or from a sidewalk into such a street. */
  private turnOff(m: Mover): boolean {
    const from = m.on!.road.rank;
    for (const p of this.walks) if (p !== m.on && !p.road.rank !== !from) {
      const a = p.road.pts, [lo, hi] = band(p.road);
      for (let i = 3; i < a.length; i += 3) {
        const k = i / 3, l = p.s[k] - p.s[k - 1] || 1, dx = (a[i] - a[i - 3]) / l, dz = (a[i + 2] - a[i - 1]) / l, ex = m.x - a[i - 3], ez = m.z - a[i - 1], t = ex * dx + ez * dz, off = ez * dx - ex * dz, s = sideOf(p.road, off);
        if (t < 0 || t > l || s * off < lo - 0.8 || s * off > hi + 1.6) continue;
        const along = p.s[k - 1] + t;
        // Into the street, not back out of it onto the road.
        Object.assign(m, { on: p, s: along, off, aside: s * clamp(s * off, lo, Math.max(lo, hi)) - off, dir: from ? (along < p.len / 2 ? 1 : -1) : Math.random() < 0.5 ? 1 : -1 });
        return true;
      }
    }
    return false;
  }
  /** Goes along with somebody, side by side, or stands and talks. */
  private join(m: Mover, o: Mover) {
    const r = o.on!.road, s = sideOf(r, o.off), [a, b] = band(r), way = s * o.off + 0.72 < b ? 1 : -1;
    if (s * o.off + way * 0.72 < a) return false;
    const talk = Math.random() < 0.3, off = o.off + s * way * 0.72, q = this.at(o.on!, o.s, off), side = s * way * o.dir * 1.45;
    Object.assign(m, { on: o.on, s: o.s, dir: o.dir, off, x: q.x, y: q.y, z: q.z, yaw: o.yaw, v: o.v, want: o.want, aside: 0, pitch: 0, walk: o.walk });
    if (talk || !o.want) { o.want = m.want = 0; o.walk = m.walk = 0; o.pitch = side; m.pitch = -side; }
    return true;
  }
  private lane(r: Road, dir: number): number {
    const side = this.world.region.left ? -1 : 1;
    if (r.oneway) { const n = Math.max(1, Math.round((r.half * 2) / 3.4)), i = Math.floor(Math.random() * n); return -r.half + ((i + 0.5) * r.half * 2) / n; }
    return dir * side * (r.half > 5.8 && Math.random() < 0.5 ? r.half * 0.72 : r.half > 5.8 || r.rank > 4 ? Math.min(r.half * 0.45, 2) : Math.min(r.half * 0.45, Math.max(0.95, r.half - 3.15)));
  }
  /** At the end of a street: go on along whichever street leads most nearly straight ahead. */
  private onward(m: Mover, walks = false): boolean {
    const p = m.on!, e = m.dir > 0 ? p.road.pts.length - 3 : 0, x = p.road.pts[e], z = p.road.pts[e + 2], here = this.at(p, m.dir > 0 ? p.len : 0, 0);
    let best = walks ? 0.6 : 1.9, next: [Path, number] | null = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [q, end] of this.ends.get(this.cell(x + i * 6, z + j * 6)) ?? []) {
      if (q === p || (walks ? q.road.bridge || !q.road.rank !== !p.road.rank || (q.road.rank > 0 && q.road.walk < 0.9) : q.road.rank < 2 || (q.road.oneway && end === 1))) continue;
      const o = end ? q.road.pts.length - 3 : 0;
      if (Math.hypot(q.road.pts[o] - x, q.road.pts[o + 2] - z) > 5) continue;
      const a = this.at(q, end ? q.len : 0, 0), k = end ? -1 : 1, turn = Math.abs(turnTo(yawTo(here.dx * m.dir, here.dz * m.dir), yawTo(a.dx * k, a.dz * k))) + (walks ? 0 : Math.random() * 0.7);
      if (turn < best) { best = turn; next = [q, k]; }
    }
    if (!next) return false;
    const r = next[0].road, same = next[1] === m.dir ? 1 : -1;
    m.on = next[0]; m.dir = next[1]; m.s = m.dir > 0 ? 0 : m.on.len;
    if (!walks) { m.off = this.lane(r, m.dir); return true; }
    if (!r.rank) { m.off = clamp(m.off * same, ...band(r)); return true; }
    // They change over to the sidewalk of the new street step by step, if it lies farther from the kerb or closer to it.
    const s = Math.sign(m.off) * same, now = r.half + Math.abs(m.off) - p.road.half, least = r.half + r.verge + 0.4;
    m.off = s * now; m.aside = s * (clamp(now, least, Math.max(least, r.half + r.walk - 0.3)) - now);
    return true;
  }

  /** Keeps a point out of moving cars and people, as World.push does for whatever stands still. */
  push(p: { x: number; z: number }, r: number, y: number): number {
    let hit = 0;
    for (const c of this.cars) {
      const dx = p.x - c.x, dz = p.z - c.z;
      if (!c.on || dx * dx + dz * dz > 60 || Math.abs(c.y - y) > 2) continue;
      const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), a = dx * fx + dz * fz, b = -dx * fz + dz * fx, A = KINDS[c.kind].long / 2 + r * 0.6 - Math.abs(a), B = KINDS[c.kind].wide / 2 + r * 0.6 - Math.abs(b);
      if (A <= 0 || B <= 0) continue;
      if (B < A) { const k = b < 0 ? -B : B; p.x -= fz * k; p.z += fx * k; } else { const k = a < 0 ? -A : A; p.x += fx * k; p.z += fz * k; }
      hit = Math.max(hit, Math.min(A, B));
    }
    for (const f of this.folk) {
      const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz) || 1, k = 0.24 + r * 0.6 - d;
      if (!f.on || k <= 0 || Math.abs(f.y - y) > 1.2) continue;
      p.x += (dx / d) * k; p.z += (dz / d) * k;
      hit = Math.max(hit, k);
    }
    return hit;
  }

  update(dt: number, me: { x: number; y: number; z: number; yaw: number; v: number }) {
    if (this.seen !== this.world.version) { this.learn(); this.wait = 0; }
    if ((this.wait -= dt) <= 0) {
      this.wait = 1;
      this.close = this.paths.filter((p) => { const a = p.road.pts; for (let i = 0; i < a.length; i += 3) if (Math.hypot(a[i] - me.x, a[i + 2] - me.z) < 260) return true; return false; });
      // A lone road through the desert is no place for a traffic jam.
      this.room = this.close.reduce((a, p) => a + (p.road.rank > 2 ? p.len / 38 : p.road.rank ? p.len / 110 : 0), 0);
      this.busy = smooth(6, 62, this.bustle(me.x, me.z));
      this.walks = this.close.filter((p) => { const a = p.road.pts; if ((p.road.rank && p.road.walk < 0.9) || p.road.bridge) return false; for (let i = 0; i < a.length; i += 3) if (Math.hypot(a[i] - me.x, a[i + 2] - me.z) < 130) return true; return false; });
      this.crowd = this.walks.reduce((a, p) => a + Math.min(p.len, 260) / (p.road.verge ? 45 : p.road.walk > 2.4 || !p.road.rank ? 5 : 9), 0) * (0.7 + 2.3 * this.busy);
    }
    this.tick++;
    this.honk = Math.max(0, this.honk - dt);
    this.fleet.clear();
    beams.length = 0; beams.push(me.x, me.z, me.yaw, this.world.region.snow ? 0.17 : 0.4);
    if (this.fleet.ready) this.cars.forEach((c, i) => {
      if (!c.on || Math.hypot(c.x - me.x, c.z - me.z) > 250) { c.on = null; if (i < this.room && (this.tick + i) % 9 === 0) this.spawn(c, me.x, me.z, this.tick < 200 ? 25 : 95, 215, false); if (!c.on) return; }
      const bx = c.x, by = c.y, bz = c.z, turned = c.yaw;
      // Keep a gap to whatever is ahead: other cars, the rider, a red light.
      const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw);
      let free = 60;
      const ahead = (x: number, z: number, wide: number, long: number) => { const dx = x - c.x, dz = z - c.z, a = dx * fx + dz * fz, b = Math.abs(dx * fz - dz * fx); if (a > 0 && a < free + long && b < wide) free = Math.max(0, a - long); };
      for (const o of this.cars) if (o !== c && o.on && Math.abs(o.y - c.y) < 3) ahead(o.x, o.z, Math.cos(o.yaw - c.yaw) > 0.3 ? 0.2 + (KINDS[o.kind].wide + KINDS[c.kind].wide) / 2 : 1.7, 1 + (KINDS[o.kind].long + KINDS[c.kind].long) / 2);
      if (Math.abs(me.y - c.y) < 3) { const was = free; ahead(me.x, me.z, 1.5, 1.9 + KINDS[c.kind].long / 2); if (free < was && free < 3 && c.v > 2 && !this.honk) this.honk = 6; }
      if ((this.tick + i) % 4 === 0) { c.pitch = 0; this.props.signalsNear(c.x, c.z, 52, (x, z, yaw, back) => { const dx = x - c.x, dz = z - c.z, a = dx * fx + dz * fz, stop = back + 0.5 + KINDS[c.kind].long / 2; if (Math.cos(yaw - c.yaw) < -0.8 && Math.abs(dx * fz - dz * fx) < 11 && a > stop - 3 && a < stop + 15 && !this.props.go(c.yaw)) c.pitch = Math.max(0.01, a - stop); }); }
      if (c.pitch) free = Math.min(free, c.pitch);
      const goal = Math.min(c.want, Math.max(0, free - 1) * 0.9);
      const was = c.v;
      c.v += clamp(goal - c.v, -9 * dt, 2.4 * dt);
      c.brake = clamp(c.brake + (was - c.v > 0.6 * dt || c.v < 0.15 ? 8 : -5) * dt, 0, 1); c.step = (c.step + c.v * dt) % 1e3;
      // Two that block each other's way for good: one of them leaves while you look elsewhere.
      c.aside = c.v < 0.2 && !c.pitch ? c.aside + dt : 0;
      if (c.aside > 12 + (i % 7) && ((c.x - me.x) * Math.sin(me.yaw) - (c.z - me.z) * Math.cos(me.yaw) < -6 || Math.hypot(c.x - me.x, c.z - me.z) > 80)) { c.on = null; c.aside = 0; return; }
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
      const rx = Math.cos(c.yaw) * 0.8, rz = Math.sin(c.yaw) * 0.8, l = this.world, lean = Math.abs(c.y - l.land(c.x, c.z)) < 0.5 ? Math.atan2(l.land(c.x + rx, c.z + rz) - l.land(c.x - rx, c.z - rz), 1.6) : 0;
      this.fleet.add(c.kind, Math.hypot(c.x - me.x, c.z - me.z), c.taxi ? this.coats[c.taxi - 1] : paintOf(c.kind, c.seed), c.x, c.y, c.z, c.yaw, Math.atan2(clamp(y1 - y0, -0.6, 0.6), 1.5), lean, c.step, c.brake, this.world.region.left ? 1 : -1, c.taxi, [c.x - bx, c.y - by, c.z - bz, c.yaw - turned]);
      if (Math.hypot(c.x - me.x, c.z - me.z) < 75) beams.push(c.x, c.z, c.yaw, 1);
    });
    this.fleet.done();

    for (const c of this.crowds) c.mesh.count = 0;
    this.feet.n = 0;
    if (this.cast.length && this.walks.length) this.here++;
    if (this.cast.length) this.folk.forEach((f, i) => {
      // Whoever you have left behind turns up again farther ahead.
      const bx = f.x - me.x, bz = f.z - me.z;
      if (!f.on || Math.hypot(bx, bz) > (bx * Math.sin(me.yaw) - bz * Math.cos(me.yaw) < 0 ? 85 : 135)) {
        f.on = null;
        const o = this.folk[i - 1], least = this.here < 60 ? 6 : 62;
        if (i < Math.min(this.crowd, 170 + 170 * this.busy) && (this.tick + i) % 7 === 0 && !(i % 2 && f.seed < 0.45 && o.on && Math.hypot(o.x - me.x, o.z - me.z) > least && this.join(f, o))) this.spawn(f, me.x, me.z, least, i % 3 && this.busy > 0.2 && this.here < 60 ? 70 : 125, true);
      }
      if (!f.on) return;
      const ox = f.x, oy = f.y, oz = f.z, turned = f.yaw, stepped = f.step;
      const px = f.x - me.x, pz = f.z - me.z, away = Math.hypot(px, pz), near = (away < 1.6 && Math.abs(me.v) < 1.5) || f.brake > 0;
      // At the kerb: cross if the pavement goes on over there and the light is green, or else turn back.
      if ((this.tick + i) % 8 === 0) {
        f.brake = 0;
        const paved = (s: number) => { const a = this.at(f.on!, clamp(f.s + f.dir * s, 0, f.on!.len), f.off); return this.paved(f.on!.road, a.x, a.z); };
        if (f.want && paved(0) && !paved(0.9)) {
          let over = false; const r = f.on.road, left = f.dir > 0 ? f.on.len - f.s : f.s;
          for (let s = 3; s < (r.rank ? 24 : left) && !over; s += 1.5) over = this.paved(r, f.x + Math.sin(f.yaw) * s, f.z - Math.cos(f.yaw) * s);
          if (over) this.props.signalsNear(f.x, f.z, 24, () => { if (!this.props.go(f.yaw)) f.brake = 1; }); else if (!r.rank) { if (!this.turnOff(f)) f.dir *= -1; } else if (f.s > 3 && left > 3) f.dir *= -1;
        } else if (f.want && f.on.road.rank && Math.random() < 0.006) this.turnOff(f);
      }
      // People see you coming and make room.
      if (away < 4.5 && Math.abs(me.v) > 1.5 && Math.abs(f.aside) < 0.05) {
        const a = Math.sin(me.yaw), b = -Math.cos(me.yaw), over = -px * b + pz * a;
        if (px * a + pz * b > 0 && Math.abs(over) < 0.95) { const r = f.on.road, [w, e] = band(r), h = this.at(f.on, clamp(f.s, 0, f.on.len), 0), way = (-h.dz * -b + h.dx * a) * (over < 0 ? -1 : 1) > 0 ? 1 : -1, s = sideOf(r, f.off); f.aside = s * clamp(s * (f.off + way * 0.9), w, Math.max(w, e)) - f.off; if (Math.abs(f.aside) < 0.3) f.aside = -way * 0.8; }
      }
      const move = clamp(f.aside, -2.6 * dt, 2.6 * dt);
      f.aside -= move; f.off += move;
      f.v += clamp((near ? 0 : f.want) - f.v, -4 * dt, 3 * dt); f.walk += clamp((near || !f.want ? 0 : 1) - f.walk, -3.5 * dt, 3 * dt);
      f.s += f.v * dt * f.dir;
      if ((f.dir < 0 ? f.s < 0.5 : f.s > f.on.len - 0.5) && !this.onward(f, true)) f.dir *= -1;
      const q = this.at(f.on, clamp(f.s, 0, f.on.len), f.off);
      f.x = q.x; f.z = q.z;
      // A line can stretch past the usual range for avoiding trees and walls.
      const avoid = away < 60 || this.world.bystanders.some((g) => g.bodies.length && Math.abs(g.x - q.x) < 40 && Math.abs(g.z - q.z) < 40);
      if (avoid && this.world.push(f, 0.3)) f.off += clamp((f.x - q.x) * -q.dz + (f.z - q.z) * q.dx, -1.5 * dt, 1.5 * dt);
      const y = this.world.land(q.x, q.z) + this.world.rise(q.x, q.z);
      f.y = Math.abs(f.y - y) > 1 ? y : f.y + (y - f.y) * Math.min(1, dt * 14);
      f.yaw += turnTo(f.yaw, yawTo(q.dx * f.dir, q.dz * f.dir) + f.pitch) * Math.min(1, dt * 6);
      const who = i % this.cast.length, size = 0.94 + f.seed * 0.1;
      const idle = (1 - f.walk) * Math.sin(this.tick * 0.011 + i * 2.4); // nobody stands quite still
      f.step = (f.step + (f.v * dt) / (this.cast[who].stride * size)) % 1;
      const distance = this.world.region.alpine ? away * 1.7 : away;
      const { mesh, own } = this.crowds[who * 3 + (distance < 13 ? 0 : distance < 42 ? 1 : 2)], at = mesh.count++;
      place(mesh.instanceMatrix.array as Float32Array, at, f.x, f.y, f.z, f.yaw + idle * 0.09, 0, size, idle * 0.012);
      if (away < 45) this.feet.put(0.8, 0.8, 0.5, f.x, f.y, f.z, f.yaw);
      own[0].setXYZW(at, f.step, f.walk, f.seed, away < 24 && f.step > stepped ? f.step - stepped : 0);
      own[3].setXYZW(at, f.x - ox, f.y - oy, f.z - oz, f.yaw - turned);
      for (const k of [0, 1]) (own[k + 1].array as Float32Array).set(this.dress.subarray(i * 8 + k * 4, i * 8 + k * 4 + 4), at * 4);
    });
    this.feet.done();
    for (const { mesh, own } of this.crowds) { mesh.visible = mesh.count > 0; if (mesh.visible) { mesh.instanceMatrix.needsUpdate = true; for (const o of own) o.needsUpdate = true; } }
  }
  close_() {
    this.cancel(); this.fleet.close(); this.feet.mesh.geometry.dispose(); this.feet.mesh.dispose(); this.group.removeFromParent();
    // Shapes and materials stay: the next city has the same people.
    for (const { mesh } of this.crowds) { mesh.geometry.dispose(); mesh.dispose(); }
  }
}
