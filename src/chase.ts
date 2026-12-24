import * as THREE from 'three';
import type { Movers } from './rider';
import { clamp, smooth } from './shared/geo';
import type { World } from './world';

// The camera behind the rider: low and close, a little to one side, on a spring that swings out in bends.

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const near = (a: number, b: number, dt: number, rate: number) => a + (b - a) * (1 - Math.exp(-dt * rate));
/** Other ways to look at the rider when a wall is right behind, in the order they are tried. */
const SWINGS = [0, 0.55, -0.55, 1.05, -1.05, 1.6, -1.6];

/** Whom to follow. rate: radians a second to the right; knock: how hard the last kerb or landing was. */
export interface Lead { x: number; y: number; z: number; v: number; yaw: number; rate: number; lean: number; slope: number; knock: number; deck: boolean; look: { yaw: number; pitch: number } }

export class Chase {
  /** Where the camera is and where it looks. */ readonly at = new THREE.Vector3(); readonly turn = new THREE.Quaternion();
  private yaw = 0; private yawV = 0; private slope = 0; private y = 0; private free = 1; private swing = 0; private swingTo = 0; private wait = 0; private roll = 0; private off = { x: 0, z: 0 }; private over = 0; private jolt = 0; private joltV = 0; private ahead = 0; private time = 0;
  private e = new THREE.Euler(0, 0, 0, 'YXZ');

  /** Jumps to its place at once. */
  put(r: Lead, world: World) {
    Object.assign(this, { yaw: r.yaw, yawV: 0, slope: r.slope, y: r.y, free: 1, swing: 0, roll: 0, over: 0, jolt: 0, joltV: 0, ahead: 0, wait: 0 });
    this.off.x = this.off.z = 0;
    this.pick(r, world); this.swing = this.swingTo; this.free = this.room(r, world, this.swing);
    this.update(0, r, world);
  }

  private place(r: Lead, swing: number) {
    const fast = smooth(7, 20, Math.abs(r.v)), still = 1 - smooth(0.3, 3, Math.abs(r.v)), way = this.yaw + r.look.yaw + swing, far = 3.1 - still * 0.15 + fast * 0.3;
    // Looking down, the camera climbs above the rider; looking up at something tall, it sinks to the street.
    const high = clamp(0.02 - this.slope * 0.85 + Math.max(0, -r.look.pitch) * 0.95 - Math.max(0, r.look.pitch) * 0.5, -0.6, 1.25), aside = 0.36 * (left ? 1 : -1) * Math.cos(clamp(swing, -1, 1));
    const fx = Math.sin(way), fz = -Math.cos(way), d = far * Math.cos(high);
    return { way, dx: -fx * d - fz * aside, dz: -fz * d + fx * aside, up: far * Math.sin(high), far };
  }
  private room(r: Lead, world: World, swing: number) { const p = this.place(r, swing); return r.deck && r.y > world.land(r.x, r.z) + 3 ? 1 : world.reach(r.x, r.z, r.x + p.dx, r.z + p.dz, 0.27); }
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
    for (let n = 0; n < 2; n++) { const h = dt / 2; this.yawV += (wrap(r.yaw - this.yaw) * 46 - this.yawV * 13.5) * h; this.yaw = wrap(this.yaw + this.yawV * h); }
    this.slope = near(this.slope, r.slope, dt, 3.2); this.roll = near(this.roll, -r.lean * 0.13, dt, 4); this.ahead = near(this.ahead, r.rate * 0.13 * smooth(2, 7, Math.abs(r.v)), dt, 3);
    this.y = Math.abs(this.y - r.y) > 2 ? r.y : near(this.y, r.y, dt, 9);
    if (r.knock) this.joltV -= Math.min(2.4, r.knock) * (calm ? 0.03 : 0.12);
    this.joltV += (-this.jolt * 170 - this.joltV * 15) * dt; this.jolt = clamp(this.jolt + this.joltV * dt, -0.12, 0.08);

    if ((this.wait -= dt) < 0) { this.wait = 0.2; this.pick(r, world); }
    this.swing = near(this.swing, this.swingTo, dt, 2.4);
    // In front of a wall at once, away from it again slowly.
    const f = this.room(r, world, this.swing);
    this.free = f < this.free ? Math.min(near(this.free, f, dt, 16), f + 0.05) : near(this.free, f, dt, 1.7);
    const p = this.place(r, this.swing), k = Math.max(0.16, this.free), tight = 1 - k, q = { x: r.x + p.dx * k, z: r.z + p.dz * k }, x = q.x, z = q.z;
    // Trees, posts and whoever comes by push it aside; over the roof of a car it goes up.
    world.push(q, 0.24, r.deck && r.y > world.land(r.x, r.z) + 3 ? 99 : 0);
    const car = movers?.push(q, 0.4, r.y) ?? 0;
    this.off.x = near(this.off.x, clamp(q.x - x, -0.9, 0.9), dt, 8); this.off.z = near(this.off.z, clamp(q.z - z, -0.9, 0.9), dt, 8); this.over = near(this.over, car > 0.12 ? 0.95 : 0, dt, car > 0.12 ? 7 : 1.6);
    this.at.set(x + this.off.x, 0, z + this.off.z);
    const low = world.floor(this.at.x, this.at.z, r.y + 0.7).y + 0.42;
    this.at.y = Math.max(low, this.y + 1.4 + p.up * k + tight * 0.75 + this.over + this.jolt);

    const shake = calm ? 0 : smooth(10, 24, Math.abs(r.v)), t = this.time, hum = (a: number) => (Math.sin(t * 43 + a) * 0.5 + Math.sin(t * 71 + a * 2.3) * 0.3 + Math.sin(t * 17 + a * 4.1) * 0.6) * shake;
    this.at.y += hum(1) * 0.004; this.at.x += hum(3) * 0.003;
    this.e.set(clamp(this.slope * 0.85 - 0.118 + r.look.pitch - tight * 0.42 - this.over * 0.16 + hum(5) * 0.0016, -1.45, 1.3), -(p.way + this.ahead) + hum(7) * 0.0014, this.roll + hum(9) * 0.0022);
    this.turn.setFromEuler(this.e);
  }
}
let left = false;
/** On which side of the street people ride here: the camera is on the side of its middle. */
export const keepLeft = (on: boolean) => { left = on; };
