import * as THREE from 'three';
import { clamp } from '../shared/geo';
import { alive, sewn } from './animals';
import { type Eye, Many } from './many';
import type { Props } from './props';
import { band, type Streets, turnTo, yawTo } from './streets';
import type { Sewing } from './wear';

// Crows, gulls and squirrels. Birds sit on lamps and low roofs or walk about on the ground, and fly up to another place when somebody comes near.

type V = [number, number, number];
interface Shape { /** Half the width of the body. */ r: number; long: number; /** From the shoulder to the elbow, and to the tip. */ arm: number; wing: number; chord: number; leg: number }
const CROW: Shape = { r: 0.058, long: 0.2, arm: 0.17, wing: 0.42, chord: 0.17, leg: 0.085 }, GULL: Shape = { r: 0.07, long: 0.23, arm: 0.26, wing: 0.62, chord: 0.16, leg: 0.09 };
/** Inks: 0 body, 1 wings, 2 tips of the wings, 3 beak, 4 legs, 5 eyes. Limbs: 0 body, 1 wings, 2 tail, 3 head, 4 legs. */
const bird = (s: Shape, fine: boolean) => (w: Sewing) => {
  const n = fine ? 10 : 5, L = s.long, r = s.r;
  w.joint = 0; w.tube(fine ? [[0, 0.02, -L * 0.62], [0, 0.012, -L * 0.45], [0, -0.004, -L * 0.15], [0, 0, L * 0.25], [0, 0.012, L * 0.62], [0, 0.016, L * 0.8]] : [[0, 0.02, -L * 0.62], [0, 0, -L * 0.15], [0, 0.012, L * 0.75]], fine ? (i) => r * [0.55, 0.86, 1, 0.84, 0.4, 0.05][i] : (i) => r * [0.5, 1, 0.1][i], 0, n);
  w.joint = 3; w.lump([0, 0.035, -L * 0.72], [r * 0.6, r * 0.6, r * 0.78], 0, 0.05, n, fine ? 6 : 3); w.tube([[0, 0.032, -L * 0.72 - r * 0.6], [0, 0.028, -L * 0.72 - r * 1.15], [0, 0.017, -L * 0.72 - r * 1.75]], (i) => [0.014, 0.0115, 0.002][i], 3, fine ? 6 : 3);
  if (fine) for (const e of [-1, 1]) w.lump([e * r * 0.5, 0.044, -L * 0.72 - r * 0.32], [0.004, 0.006, 0.006], 5, 0.1, 5, 3);
  // The tail is a fan; the wings are sheets, broad at the elbow, that end in a row of feathers.
  w.joint = 2; w.net([-1, -0.5, 0, 0.5, 1].map((x) => [[x * r * 0.4, 0.016, L * 0.55], [x * r * 0.75, 0.014, L * 0.95], [x * r * 1.05, 0.01, L * 1.28 - Math.abs(x) * 0.02]] as V[]), 0, (_, i) => 0.92 + 0.08 * i, false);
  w.joint = 1; const c = s.chord, m = fine ? 11 : 5;
  for (const e of [-1, 1]) {
    const rows: V[][] = Array.from({ length: m }, (_, j) => { const t = j / (m - 1), x = t * s.wing, k = x / s.arm, sweep = k < 1 ? -0.03 * k : -0.03 + 0.09 * ((x - s.arm) / (s.wing - s.arm)) ** 1.4, wide = c * (k < 1 ? 0.92 + 0.08 * k : 1 - 0.72 * ((x - s.arm) / (s.wing - s.arm)) ** 1.8), jag = fine && t > 0.6 && j % 2 ? 0.02 : 0; return [0, 0.25, 0.6, 1].map((v): V => [e * (r * 0.7 + x), 0.03 + 0.016 * Math.sin(v * 2.6) * (1 - t * 0.6), -L * 0.42 + sweep + v * (wide - jag)]); });
    w.net(rows.slice(0, Math.ceil(m * 0.78)), 1, (_, i) => 1 - 0.05 * i, false, e < 0); w.net(rows.slice(Math.ceil(m * 0.78) - 1), 2, 1, false, e < 0);
  }
  if (fine) { w.joint = 4; for (const e of [-1, 1]) { w.tube([[e * 0.024, -r * 0.5, 0.012], [e * 0.026, -r * 0.7 - s.leg * 0.5, 0.02], [e * 0.027, -r * 0.7 - s.leg, 0.006]], 0.0045, 4, 4); for (const a of [-0.5, 0, 0.5]) w.tube([[e * 0.027, -r * 0.7 - s.leg, 0.006], [e * 0.027 + Math.sin(a) * 0.032, -r * 0.7 - s.leg - 0.002, 0.006 - Math.cos(a) * 0.034]], 0.0035, 4, 3); } }
};
/** go.x: 1 with folded wings, 0 in the air. go.y: how the wings beat, or -1 for gliding. go.z: where the head turns. */
const FLAP = (s: Shape) => /* glsl */ `
  float f = go.x, up_ = .5 * f;
  if (limb > .5 && limb < 1.5) {
    float e = sign(p.x), d = abs(p.x) - ${(s.r * 0.7).toFixed(4)}, i_ = min(d, ${s.arm.toFixed(3)}), o_ = d - i_, beat = step(0., go.y), u = mix(.16, sin(go.y) * .75 + .16, beat), v = mix(-.05, u * .4 + sin(go.y - 1.1) * .7, beat);
    vec3 fly = vec3(e * (${(s.r * 0.7).toFixed(4)} + cos(u) * i_ + cos(v) * o_), p.y + sin(u) * i_ + sin(v) * o_, p.z);
    float z0 = ${(-s.long * 0.42).toFixed(4)}, t = d / ${s.wing.toFixed(3)}; vec3 rest = vec3(e * (${(s.r * 0.98).toFixed(4)} - .026 * t * t - .018 * abs(p.z - z0 - .06) / .1), .042 - (p.z - z0) * .5 * (1. - .4 * t), z0 + .01 + t * ${(s.long * 1.55).toFixed(3)});
    p = mix(fly, rest, f); n = normalize(mix(vec3(-e * sin(u) * .5, 1., 0.), vec3(e, .45, 0.), f));
  } else if (limb > 1.5 && limb < 2.5) p.x *= mix(1.5, .62, f);
  else if (limb > 2.5 && limb < 3.5) { float a = go.z, z = p.z + ${(s.long * 0.6).toFixed(3)}, c = cos(a), q = sin(a); p.xz = vec2(p.x * c - z * q, p.x * q + z * c - ${(s.long * 0.6).toFixed(3)}); turn_(p, n, vec3(0., .02, ${(-s.long * 0.6).toFixed(3)}), -up_ * .9); p.y += .012 * f; }
  if (limb < 3.5) turn_(p, n, vec3(0.), up_); else p.y = mix(.0, p.y, f);
  p.y += ${(s.r * 0.7 + s.leg + 0.002).toFixed(4)} * f;`;

const squirrel = (w: Sewing) => {
  w.joint = 0; w.tube([[0, 0.035, 0.075], [0, 0.05, 0.05], [0, 0.058, 0.0], [0, 0.066, -0.055], [0, 0.082, -0.095]], (i) => [0.012, 0.04, 0.043, 0.034, 0.022][i], 0, 9); w.lump([0, 0.098, -0.118], [0.021, 0.021, 0.032], 0, 0.1, 9, 6); w.lump([0, 0.05, -0.02], [0.03, 0.036, 0.055], 1, 0.1, 8, 5);
  for (const e of [-1, 1]) { w.lump([e * 0.013, 0.122, -0.104], [0.004, 0.011, 0.007], 0, 0.2, 5, 4); w.lump([e * 0.018, 0.103, -0.13], [0.004, 0.005, 0.005], 2, 0.1, 5, 3); w.tube([[e * 0.022, 0.055, -0.075], [e * 0.024, 0.03, -0.085], [e * 0.024, 0.006, -0.1]], 0.0085, 0, 5); w.lump([e * 0.034, 0.032, 0.035], [0.015, 0.03, 0.032], 0, 0.2, 7, 5); w.lump([e * 0.036, 0.007, 0.012], [0.009, 0.007, 0.03], 0, 0.3, 6, 3); }
  w.joint = 1; w.tube([[0, 0.045, 0.07], [0, 0.07, 0.115], [0, 0.13, 0.125], [0, 0.185, 0.115], [0, 0.21, 0.145], [0, 0.195, 0.175]], (i) => [0.012, 0.03, 0.036, 0.034, 0.026, 0.004][i], 3, 8, 0.7);
};
/** go.x: how far through a hop. go.y: 1 sits up. go.z: the tail flicks. */
const HOP = /* glsl */ `
  float h = sin(go.x * 6.2832); if (limb > .5) { float k = clamp((p.y - .045) / .15, 0., 1.); turn_(p, n, vec3(0., .05, .07), k * (.9 * (1. - go.y) * step(.001, abs(go.x)) + go.z)); }
  else { p.z += -.02 * h * (1. - smoothstep(.0, .04, p.y)) * sign(p.z); if (go.y > 0.) turn_(p, n, vec3(0., .02, .05), .75 * go.y * smoothstep(.02, .05, p.y)); }`;

interface Bird { gull: boolean; how: 'gone' | 'sit' | 'walk' | 'fly' | 'soar'; x: number; y: number; z: number; yaw: number; pitch: number; bank: number; v: number; beat: number; fold: number; wait: number; look: number; seed: number; /** The way through the air, and how far along it. */ path: number[]; t: number; secs: number; down: 'sit' | 'walk' }
interface Nut { on: boolean; x: number; y: number; z: number; yaw: number; hop: number; go: number; wait: number; up: number; tree: [number, number]; flee: boolean; seed: number }
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Wild {
  readonly group = new THREE.Group(); private birds: Bird[] = []; private nuts: Nut[] = []; private rows: [Many, Many][]; private nut: Many; private tick = 0; private lamps: V[] = []; private ledges: V[] = []; private trees: [number, number][] = []; private seek = 0; private time = 0;
  constructor(private streets: Streets, private props: Props, private eye: Eye, /** From 0 to 1: how many gulls there are. */ private sea: number) {
    this.rows = ([[CROW, 'crow', [0x15161a, 0x17181d, 0x101114, 0x0c0c0d, 0x101010, 0x030303]], [GULL, 'gull', [0xe9e9e4, 0x9aa2a8, 0x25282b, 0xd9a22e, 0xcf9a86, 0x0a0a0a]]] as [Shape, string, number[]][]).map(([s, name, inks]) => { const m = alive(FLAP(s), name, name === 'crow' ? 0.55 : 0.85), all = [true, false].map((fine) => { const q = new Many(sewn(bird(s, fine), inks), m, 40, fine, false, 'go', true); q.mesh.receiveShadow = true; if (fine) q.mesh.customDepthMaterial = m.userData.shade; return q; }); return all as [Many, Many]; });
    const m = alive(HOP, 'squirrel'); this.nut = new Many(sewn(squirrel, [0x6f6a63, 0xb9b0a2, 0x080808, 0x7d766c]), m, 12, true, false, 'go', true); this.nut.mesh.customDepthMaterial = m.userData.shade;
    this.group.add(...this.rows.flat().map((r) => r.mesh), this.nut.mesh);
    for (let i = 0; i < 34; i++) this.birds.push({ gull: i % 34 < 34 * (0.3 + 0.35 * sea), how: 'gone', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, v: 0, beat: 0, fold: 1, wait: 0, look: 0, seed: (i * 0.618) % 1, path: [], t: 0, secs: 1, down: 'sit' });
    for (let i = 0; i < 7; i++) this.nuts.push({ on: false, x: 0, y: 0, z: 0, yaw: 0, hop: 0, go: 0, wait: 0, up: 0, tree: [0, 0], flee: false, seed: (i * 0.618) % 1 });
  }
  /** Somewhere to sit or walk between these distances. */
  private place(me: { x: number; z: number }, from: number, to: number, bird: Bird): [V, 'sit' | 'walk'] | null {
    const free = (x: number, z: number, y: number) => !this.birds.some((b) => b !== bird && b.how !== 'gone' && Math.hypot(b.x - x, b.z - z) < 0.5 && Math.abs(b.y - y) < 1);
    for (let k = 0; k < 8; k++) {
      const seats = this.ledges.length && Math.random() < (bird.gull ? 0.7 : 0.4) ? this.ledges : this.lamps;
      if (Math.random() < 0.6 && seats.length) { const l = seats[Math.floor(Math.random() * seats.length)], d = Math.hypot(l[0] - me.x, l[2] - me.z), a = seats === this.lamps ? rnd(-0.2, 0.2) : 0; if (d > from && d < to && free(l[0] + a, l[2] + a, l[1])) return [[l[0] + a, l[1], l[2] + a], 'sit']; continue; }
      const l = this.streets.walks; if (!l.length) return null;
      const p = l[Math.floor(Math.random() * l.length)], [lo, hi] = band(p.road), q = this.streets.at(p, Math.random() * p.len, (p.road.rank && Math.random() < 0.5 ? -1 : 1) * rnd(lo, hi)), d = Math.hypot(q.x - me.x, q.z - me.z); if (d > from && d < to && this.streets.paved(p.road, q.x, q.z)) return [[q.x, this.streets.ground(q.x, q.z), q.z], 'walk'];
    }
    return null;
  }
  /** Corners of low roofs around here: a few of all there are, picked blindly. */
  private look(me: { x: number; z: number }) {
    const { world } = this.streets, l = this.ledges = this.ledges.filter((p) => Math.hypot(p[0] - me.x, p[2] - me.z) < 140);
    for (const { data: d, roofs } of world.tiles.values()) if (roofs && me.x > d.x - 100 && me.z > d.z - 100 && me.x < d.x + d.size + 100 && me.z < d.z + d.size + 100) for (let k = 0; k < 900 && l.length < 40; k++) {
      const i = Math.floor((Math.random() * roofs.pos.length) / 3) * 3, x = roofs.pos[i] + d.x, z = roofs.pos[i + 2] + d.z; if (Math.hypot(x - me.x, z - me.z) > 120) continue;
      const y = roofs.pos[i + 1], h = y - world.land(x, z); if (h > 3 && h < 17) l.push([x, y, z]);
    }
  }
  private fly(b: Bird, to: V, down: 'sit' | 'walk', fromX: number, fromZ: number) {
    const ax = b.x - fromX, az = b.z - fromZ, a = Math.hypot(ax, az) || 1, dx = to[0] - b.x, dz = to[2] - b.z, d = Math.hypot(dx, dz) || 1, high = Math.min(9, 2.5 + d * 0.12) + Math.max(0, to[1] - b.y);
    b.path = [b.x, b.y, b.z, b.x + (ax / a) * 4 + dx * 0.25, b.y + high, b.z + (az / a) * 4 + dz * 0.25, to[0] - (dx / d) * Math.min(6, d * 0.3), to[1] + 2.6, to[2] - (dz / d) * Math.min(6, d * 0.3), ...to]; b.t = 0; b.secs = Math.max(1.4, (d + high) / 8.5); b.how = 'fly'; b.down = down;
  }
  update(dt: number, me: { x: number; z: number; v: number }, night: boolean) {
    const { streets } = this; this.tick++; this.time += dt; if ((this.seek -= dt) < 0) { this.seek = 2; this.look(me); this.lamps = []; this.trees = []; this.props.perches(me.x, me.z, 150, (x, y, z) => this.lamps.push([x, y, z]), (x, z) => { if (streets.world.rise(x + 1, z) < 0.01 && streets.world.rise(x - 1, z) < 0.01) this.trees.push([x, z]); }); }
    for (const r of this.rows.flat()) r.n = 0; this.nut.n = 0;
    const crows = night ? 0.4 : 1;
    this.birds.forEach((b, i) => {
      const dx = b.x - me.x, dz = b.z - me.z, away = Math.hypot(dx, dz);
      if (b.how === 'gone' || away > 190) {
        b.how = 'gone'; if ((this.tick + i) % 23 || b.seed > crows) return;
        if (b.gull && b.seed < 0.45 * this.sea + 0.12) { const a = Math.random() * 6.28, d = rnd(20, 90); Object.assign(b, { how: 'soar', path: [me.x + Math.sin(a) * d, streets.world.land(me.x, me.z) + rnd(22, 48), me.z - Math.cos(a) * d, rnd(12, 30), Math.random() < 0.5 ? 1 : -1], t: Math.random() * 6.28, fold: 0, wait: rnd(20, 60) }); return; }
        const to = this.place(me, this.tick < 300 ? 8 : 60, 130, b); if (!to) return; Object.assign(b, { how: to[1], x: to[0][0], y: to[0][1], z: to[0][2], yaw: Math.random() * 6.28, fold: 1, pitch: 0, bank: 0, wait: rnd(1, 9), v: 0 }); return;
      }
      if (b.how === 'soar') {
        const [cx, cy, cz, r, way] = b.path; b.t += ((way * 9) / r) * dt; b.x = cx + Math.sin(b.t) * r; b.z = cz - Math.cos(b.t) * r; b.y = cy + Math.sin(b.t * 0.5 + b.seed * 9) * 3; b.yaw = b.t + (way * Math.PI) / 2; b.bank = -way * 0.38; b.path[0] += dt * 0.8; b.wait -= dt;
        b.beat = Math.sin(this.time * 0.5 + b.seed * 40) > 0.72 ? this.time * 16 : -1; b.look = way * 0.2; if (b.wait < 0) { const to = this.place(me, 25, 120, b); if (to) this.fly(b, ...to, b.x, b.z); else b.wait = 9; }
      } else if (b.how === 'fly') {
        const p = b.path, x = b.x, y = b.y, z = b.z; b.t = Math.min(1, b.t + dt / b.secs); const t = b.t, u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; b.x = b.y = b.z = 0; for (let j = 0; j < 4; j++) { b.x += p[j * 3] * k[j]; b.y += p[j * 3 + 1] * k[j]; b.z += p[j * 3 + 2] * k[j]; }
        const vx = b.x - x, vz = b.z - z, l = Math.hypot(vx, vz), turned = l > 1e-3 ? turnTo(b.yaw, yawTo(vx, vz)) : 0; b.yaw += turned * Math.min(1, dt * 7); b.bank += (clamp(-turned * 1.4, -0.8, 0.8) - b.bank) * Math.min(1, dt * 6);
        // It rears up before it lands.
        const nose = t > 0.86 ? 0.75 : clamp(Math.atan2(b.y - y, l + 1e-4), -0.5, 0.7); b.pitch += (nose - b.pitch) * Math.min(1, dt * 6); b.fold = Math.max(0, b.fold - dt * 7); b.beat = !b.gull || t < 0.35 || t > 0.8 || b.seed > 0.7 ? (Math.max(0, b.beat) + dt * (b.gull ? 19 : 27)) % 6283 : -1; b.look = 0;
        if (t >= 1) { b.how = b.down; b.wait = rnd(2, 8); b.bank = 0; }
      } else {
        b.fold = Math.min(1, b.fold + dt * 4.5); b.pitch += (0 - b.pitch) * Math.min(1, dt * 7); b.wait -= dt; b.v = 0; b.beat = 0;
        const shy = b.how === 'walk' ? 3.2 + Math.abs(me.v) * 0.75 + b.seed * 2 : 5.5;
        if (away < shy || (b.wait < 0 && Math.random() < dt * (b.how === 'sit' ? 0.03 : 0.012)) || (this.tick + i) % 30 === 0 && b.how === 'walk' && this.scared(b)) { const to = this.place(me, 18, 130, b); if (to) { this.fly(b, ...to, me.x, me.z); for (const o of this.birds) if (o !== b && o.how === 'walk' && Math.hypot(o.x - b.x, o.z - b.z) < 5) o.wait = -1; } }
        else if (b.how === 'walk') { // A few steps, then something to peck at.
          const s = (this.time * 0.35 + b.seed * 17) % 1, walking = s < 0.45; if (walking) { b.v = b.gull ? 0.32 : 0.42; b.yaw += Math.sin(this.time * 0.7 + b.seed * 50) * dt * 1.4; const nx = b.x + Math.sin(b.yaw) * b.v * dt, nz = b.z - Math.cos(b.yaw) * b.v * dt; if (streets.world.rise(nx, nz) > 0.1) { b.x = nx; b.z = nz; } else b.yaw += dt * 4; b.y = streets.ground(b.x, b.z) + Math.abs(Math.sin(this.time * 9)) * 0.006; } else if (b.seed < 0.8) b.pitch = -0.75 * Math.max(0, Math.sin((s - 0.45) * 34)) * (s < 0.82 ? 1 : 0);
          b.look = walking ? 0.12 * Math.sin(this.time * 18) : 0;
        } else b.look += (Math.sin(Math.floor(this.time * 0.9 + b.seed * 20) * 12.9) * 1.1 - b.look) * Math.min(1, dt * 14);
      }
      if (!this.eye.in(b.x, b.y, b.z, 0.8)) return;
      const far = Math.hypot(b.x - this.eye.at.x, b.y - this.eye.at.y, b.z - this.eye.at.z), m = this.rows[b.gull ? 1 : 0][far < 22 ? 0 : 1]; if (m.full) return;
      const n = m.add(b.x, b.y, b.z, b.yaw, b.pitch, 1, b.bank); m.own!.setXYZ(n, b.fold, b.beat < 0 ? -1 : b.beat, b.look); m.follow(n, b, b.yaw);
    });
    this.nuts.forEach((q, i) => this.scurry(q, i, dt, me, night));
    for (const r of this.rows.flat()) r.done(); this.nut.done();
  }
  /** Whether a car is about to drive over it. */
  private scared = (b: Bird) => this.props.fleet.moving.some((c) => Math.hypot(c.x - b.x, c.z - b.z) < 3.6);
  private scurry(q: Nut, i: number, dt: number, me: { x: number; z: number; v: number }, night: boolean) {
    const { world } = this.streets, away = Math.hypot(q.x - me.x, q.z - me.z);
    if (!q.on || away > 90) { q.on = false; if ((this.tick + i * 5) % 41 || !this.trees.length || night) return; const t = this.trees[Math.floor(Math.random() * this.trees.length)], d = Math.hypot(t[0] - me.x, t[1] - me.z); if (d < 9 || d > 70) return; const a = Math.random() * 6.28, r = rnd(1, 4.5); Object.assign(q, { on: true, tree: t, x: t[0] + Math.sin(a) * r, z: t[1] - Math.cos(a) * r, up: 0, flee: false, wait: rnd(1, 5), go: 0, yaw: a }); if (world.rise(q.x, q.z) > 0.01) q.on = false; return; }
    const tx = q.tree[0] - q.x, tz = q.tree[1] - q.z, d = Math.hypot(tx, tz); q.flee ||= away < 4.5 + Math.abs(me.v) * 0.6;
    if (q.flee && d < 0.38 && q.up < 5) { q.up += dt * 2.6; q.hop = (q.hop + dt * 4.5) % 1; q.yaw = yawTo(tx, tz); } // Up the trunk.
    else if (q.up >= 5) { q.wait -= dt; if (q.wait < -12 && away > 25) q.on = false; return; }
    else if (q.flee || q.go > 0) { const v = q.flee ? 3.4 : 1.1; if (q.flee) q.yaw += turnTo(q.yaw, yawTo(tx, tz)) * Math.min(1, dt * 12); q.x += Math.sin(q.yaw) * v * dt; q.z -= Math.cos(q.yaw) * v * dt; q.hop = (q.hop + (v * dt) / (q.flee ? 0.62 : 0.34)) % 1; q.go -= dt; if (!q.flee && world.rise(q.x, q.z) > 0.01) { q.yaw += Math.PI; q.go = 0.6; } }
    else if ((q.wait -= dt) < 0) { q.wait = rnd(1.5, 6); q.go = rnd(0.5, 1.6); q.yaw = d > 6 ? yawTo(tx, tz) : q.yaw + rnd(-1.6, 1.6); q.hop = 0; }
    const still = !q.flee && q.go <= 0; if (still) q.hop = 0;
    if (this.nut.full || !this.eye.in(q.x, q.y, q.z, 0.4)) { q.y = world.land(q.x, q.z); return; }
    const y = world.land(q.x, q.z) + q.up + (still || q.up ? 0 : Math.max(0, Math.sin(q.hop * 6.28)) * 0.07); q.y = y;
    const n = this.nut.add(q.x, y, q.z, q.yaw, q.up > 0 ? 1.5 : still ? 0 : 0.22 * Math.cos(q.hop * 6.28), 1.15); this.nut.follow(n, q, q.yaw); this.nut.own!.setXYZ(n, q.hop, still && q.wait > 0.4 ? 1 : 0, still ? 0.18 * Math.max(0, Math.sin(this.time * 11 + q.seed * 9)) * Math.max(0, Math.sin(this.time * 0.8 + q.seed * 30)) : 0);
  }
  close() { this.group.removeFromParent(); for (const m of [...this.rows.flat(), this.nut]) { m.mesh.geometry.dispose(); (m.mesh.material as THREE.Material).dispose(); m.mesh.dispose(); } }
}
