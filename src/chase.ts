import * as THREE from 'three';
import type { Movers } from './rider';
import { clamp, smooth } from './shared/geo';
import type { Road } from './shared/types';
import type { World } from './world';

// The camera behind the rider: low and close, a little to one side, on a spring that swings out in bends.

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const near = (a: number, b: number, dt: number, rate: number) => a + (b - a) * (1 - Math.exp(-dt * rate));
/** Other ways to look at the rider when a wall is right behind, in the order they are tried. */
const SWINGS = [0, 0.55, -0.55, 1.05, -1.05, 1.6, -1.6];

/** Whom to follow. rate: radians a second to the right; knock: how hard the last kerb or landing was. */
export interface Lead { skiing?: boolean; camera: THREE.PerspectiveCamera; gazing: boolean; waiting: boolean; x: number; y: number; z: number; v: number; yaw: number; rate: number; lean: number; slope: number; knock: number; deck: boolean; tunnel?: Road['tunnel']; /** On a roof or falling from one, how fast upwards, how far above the ground, and how hard the landing after a long fall was just now. */ roof: boolean; vy: number; height: number; hard: number; look: { yaw: number; pitch: number } }

export interface Sight { x: number; z: number; movers: Movers }

export class Chase {
  /** Where the camera is and where it looks. */ readonly at = new THREE.Vector3(); readonly turn = new THREE.Quaternion();
  private snow = 0; private yaw = 0; private yawV = 0; private slope = 0; private y = 0; private free = 1; private swing = 0; private swingTo = 0; private wait = 0; private roll = 0; private off = { x: 0, z: 0 }; private over = 0; private jolt = 0; private joltV = 0; private ahead = 0; private time = 0; private fall = 0; /** How much it tilts with a street that climbs. */ private hill = 0.85; /** How hard the last long fall ended, and how long ago. */ private hit = 0; private since = 0;
  private e = new THREE.Euler(0, 0, 0, 'YXZ');

  private shot?: { x: number; z: number; aspect: number; yaw: number; pitch: number; t: number };
  private orbit = 0; private pan = 0; private lift = 0; private tilt = 0; private frame = 0;
  /** Jumps to its place at once. */
  put(r: Lead, world: World, sight?: Sight) {
    Object.assign(this, { yaw: r.yaw, yawV: 0, slope: r.slope, y: r.y, free: 1, swing: 0, roll: 0, over: 0, jolt: 0, joltV: 0, ahead: 0, wait: 0, fall: 0, hill: r.roof ? 0.5 : 0.85, hit: 0 });
    this.snow = r.skiing ? 1 : 0;
    this.off.x = this.off.z = 0;
    this.frame = sight ? 1 : 0;
    this.shot = sight && { x: sight.x, z: sight.z, aspect: r.camera.aspect, t: 1, ...r.look };
    if (sight) this.compose(r, world, sight);
    this.pick(r, world); this.swing = this.swingTo; this.free = this.room(r, world, this.swing);
    this.update(0, r, world, sight?.movers);
  }

  /** A stop can mark where to stand. Only use a model's centre if it's in front. */
  private compose(r: Lead, world: World, sight: Sight) {
    const dx = sight.x - r.x, dz = sight.z - r.z, d = Math.hypot(dx, dz), angle = wrap(Math.atan2(dx, -dz) - r.yaw - r.look.yaw);
    const known = d > 1 && Math.abs(angle) < 0.45, aim = known ? angle : 0, far = known ? d : 16;
    const width = r.camera.aspect * Math.tan(r.camera.fov * Math.PI / 360);
    // A nearby subject follows the rider across the picture. Step farther round and turn back towards it.
    const close = 1 - smooth(2, 6, far), third = Math.atan(width * 0.44 + 0.035), gap = third + 0.09 + close * 0.08;
    const arc = Math.min(0.96, gap + Math.asin(Math.min(1, 3.3 * Math.sin(gap) / far)));
    // Look over the crowd at close quarters. Leave room for the tops of towers under the controls.
    this.lift = close * 1.2;
    this.tilt = -this.lift * 0.2 + smooth(0.1, 0.42, r.look.pitch) * (r.camera.aspect < 1 ? 0.03 : 0.14);
    let best = -Infinity, side = 1;
    for (const s of [1, -1]) {
      this.orbit = s * arc - aim;
      const p = this.place(r, 0), q = { x: r.x + p.dx, z: r.z + p.dz };
      let score = this.room(r, world, 0) - world.push(q, 0.45) - sight.movers.push(q, 0.6, r.y) - Math.abs(this.orbit - r.look.yaw) * 0.1;
      // A tree beside the bicycle can hide a nearby sign from just one shoulder.
      if (known && d < 15) for (let i = 1; i < far + 2; i += 0.5) {
        const f = i / (far + 3), x = q.x + f * (sight.x - q.x), z = q.z + f * (sight.z - q.z);
        if (world.push({ x, z }, 0.45, 1.7)) { score -= 0.5; break; }
      }
      if (score > best) { best = score; side = s; }
    }
    this.orbit = side * arc - aim; this.pan = side * third;
  }

  private place(r: Lead, swing: number) {
    const fast = smooth(7, 20, Math.abs(r.v)), still = 1 - smooth(0.3, 3, Math.abs(r.v)), way = this.yaw + r.look.yaw + swing - this.orbit * this.frame, far = 3.1 + this.snow * 0.95 - still * 0.15 + fast * 0.3 + this.frame * 0.35 + (0.85 - this.hill) * Math.max(0, this.slope) * 4;
    // Looking down, the camera climbs above the rider; looking up at something tall, it sinks to the street. Behind somebody who climbs a steep roof it stays higher and farther back, to keep head and wheels in the picture.
    const high = clamp(0.02 - this.slope * (this.slope > 0 ? this.hill : 0.85) + Math.max(0, -r.look.pitch) * 0.95 - Math.max(0, r.look.pitch) * 0.5, -0.6, 1.25), aside = (1 - this.frame) * 0.36 * (left ? 1 : -1) * Math.cos(clamp(swing, -1, 1));
    const fx = Math.sin(way), fz = -Math.cos(way), d = far * Math.cos(high);
    return { way: way + this.pan * this.frame, dx: -fx * d - fz * aside, dz: -fz * d + fx * aside, up: far * Math.sin(high) + this.frame * this.lift, far };
  }
  private room(r: Lead, world: World, swing: number) {
    const p = this.place(r, swing), y = this.y + 1.4, x = r.x + p.dx, z = r.z + p.dz;
    if (r.roof) return Math.max(0, world.perch.sight(r.x, y, r.z, x, y + p.up, z) - 0.08);
    const level = r.deck ? r.y - world.land(r.x, r.z) : 0;
    if (r.tunnel && level < -1.5) {
      for (let i = 1; i <= 8; i++) if (world.confine({ x: r.x + p.dx * i / 8, z: r.z + p.dz * i / 8 }, 0.27)) return (i - 1) / 8;
      return 1;
    }
    const free = level > 3 ? 1 : world.reach(r.x, r.z, x, z, 0.27, r.waiting || world.parked);
    return r.deck ? world.screens.reduce((least, wall) => Math.min(least, wall(r.x, r.z, x, z)), free) : free;
  }
  /** Straight behind if there is room, or else from where most of the rider can be seen. */
  private pick(r: Lead, world: World) {
    let best = -9;
    for (const s of SWINGS) {
      const f = this.room(r, world, s), score = f - Math.abs(s) * 0.12 + (s === this.swingTo ? 0.06 : 0);
      if (score > best) { best = score; this.swingTo = s; }
      if (!s && f > 0.72) { this.swingTo = 0; return; }
    }
  }

  update(dt: number, r: Lead, world: World, movers?: Movers, calm = false) {
    this.time += dt;
    this.snow = near(this.snow, r.skiing ? 1 : 0, dt, 5);
    const shot = this.shot;
    if (shot) {
      if (!r.gazing || !r.waiting || shot.t < 1 || shot.yaw !== r.look.yaw || shot.pitch !== r.look.pitch) {
        shot.t = Math.max(0, shot.t - dt / 2); this.frame = smooth(0, 1, shot.t);
        if (!shot.t) this.shot = undefined;
      } else if (movers && shot.aspect !== r.camera.aspect) { shot.aspect = r.camera.aspect; this.compose(r, world, { ...shot, movers }); }
    }
    for (let n = 0; n < 2; n++) { const h = dt / 2; this.yawV += (wrap(r.yaw - this.yaw) * 46 - this.yawV * 13.5) * h; this.yaw = wrap(this.yaw + this.yawV * h); }
    this.slope = near(this.slope, r.slope, dt, r.roof ? 7 : 3.2); this.roll = near(this.roll, -r.lean * 0.13, dt, 4); this.ahead = near(this.ahead, r.rate * 0.13 * smooth(2, 7, Math.abs(r.v)), dt, 3);
    this.hill = near(this.hill, r.roof ? 0.5 : 0.85, dt, 3);
    // In a long fall it stays right behind and looks down to where it goes. Just before the ground it looks ahead again.
    this.y = r.skiing ? r.y + clamp(near(this.y, r.y, dt, 14) - r.y, -0.22, 0.38) : r.roof ? r.y + clamp(near(this.y, r.y, dt, 9) - r.y, -0.2, 0.8) : Math.abs(this.y - r.y) > 2 ? r.y : near(this.y, r.y, dt, 9);
    const fall = r.roof && r.vy < 0 ? smooth(4, 20, -r.vy) * smooth(0.25, 0.85, r.height / -r.vy) * 0.5 : 0; this.fall = near(this.fall, fall, dt, fall < this.fall ? 7 : 2.5);
    if (r.knock && !r.skiing) this.joltV -= Math.min(2.4, r.knock) * (calm ? 0.03 : 0.12);
    this.joltV += (-this.jolt * 170 - this.joltV * 15) * dt; this.jolt = clamp(this.jolt + this.joltV * dt, -0.12, 0.08);

    if ((this.wait -= dt) < 0) { this.wait = 0.2; this.pick(r, world); }
    this.swing = near(this.swing, this.swingTo, dt, 2.4);
    // In front of a wall at once, away from it again slowly.
    const f = this.room(r, world, this.swing);
    this.free = f < this.free ? Math.min(near(this.free, f, dt, 16), f + 0.05) : near(this.free, f, dt, 1.7);
    const p = this.place(r, this.swing), k = Math.max(0.16, this.free), tight = 1 - k, q = { x: r.x + p.dx * k, z: r.z + p.dz * k }, x = q.x, z = q.z;
    // Trees, posts and whoever comes by push it aside; over the roof of a car it goes up.
    const level = r.deck ? r.y - world.land(r.x, r.z) : 0;
    if (r.tunnel && level < -1.5) world.confine(q, 0.24);
    else if (!r.roof) world.push(q, 0.24, level > 3 ? 99 : 0);
    const car = movers?.push(q, 0.4, r.y) ?? 0;
    this.off.x = near(this.off.x, clamp(q.x - x, -0.9, 0.9), dt, 8); this.off.z = near(this.off.z, clamp(q.z - z, -0.9, 0.9), dt, 8); this.over = near(this.over, car > 0.12 ? 0.95 : 0, dt, car > 0.12 ? 7 : 1.6);
    this.at.set(x + this.off.x, 0, z + this.off.z);
    // The spring can lag a trunk by several metres at downhill speed.
    if (r.skiing) world.push(this.at, 0.28);
    const low = (r.roof ? world.under(this.at.x, this.at.z, r.y + 0.7) : world.floor(this.at.x, this.at.z, r.y + 0.7)).y + 0.42;
    this.at.y = Math.max(low, this.y + 1.4 - this.snow * 0.17 + p.up * k + tight * 0.75 + this.over + this.jolt);
    if (r.tunnel && level < -1.5) this.at.y = Math.min(this.at.y, low + 3.5);
    // The camera goes to its knees with the rider.
    if (r.hard) { this.hit = r.hard; this.since = 0; }
    if (this.hit) { const s = (this.since += dt / 0.7); if (s < 1) this.at.y = Math.max(low, this.at.y - this.hit * (calm ? 0.1 : 0.45) * Math.sin(Math.PI * s) * (1 - s)); else this.hit = 0; }

    const shake = calm || r.skiing ? 0 : smooth(10, 24, Math.abs(r.v)), t = this.time, hum = (a: number) => (Math.sin(t * 43 + a) * 0.5 + Math.sin(t * 71 + a * 2.3) * 0.3 + Math.sin(t * 17 + a * 4.1) * 0.6) * shake;
    this.at.y += hum(1) * 0.004; this.at.x += hum(3) * 0.003;
    this.e.set(clamp(this.slope * (this.slope > 0 ? this.hill : 0.85) - 0.118 + r.look.pitch + this.frame * this.tilt - tight * 0.42 - this.over * 0.16 - this.fall + hum(5) * 0.0016, -1.45, 1.3), -(p.way + this.ahead) + hum(7) * 0.0014, this.roll + hum(9) * 0.0022);
    this.turn.setFromEuler(this.e);
  }
}
let left = false;
/** On which side of the street people ride here: the camera is on the side of its middle. */
export const keepLeft = (on: boolean) => { left = on; };
