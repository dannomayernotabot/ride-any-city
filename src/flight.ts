import * as THREE from 'three';
import type { Input } from './rider';
import { clamp, smooth } from './shared/geo';
import type { World } from './world';

// The jetpack: up over the roofs, along above the city, down on a street or a roof. Let go of everything and it stays where it is in the air.

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const near = (a: number, b: number, dt: number, rate: number) => a + (b - a) * (1 - Math.exp(-dt * rate));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** No higher than this above the ground, in metres. */
const CEILING = 900;
/** How far below the feet something may still count as a step up rather than a wall. */
const STEP = 1.2;
/** Ways to look past a mast or a wall right behind, in the order they are tried. */
const SWINGS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6];

/** Whoever wears it: where they are, which way they look. */
export interface Flyer { x: number; y: number; z: number; yaw: number; look: { yaw: number; pitch: number } }

export class Flight {
  on = false;
  /** Metres a second, and radians a second to the right. */
  vx = 0; vy = 0; vz = 0; rate = 0;
  /** From 0 to 1. */ thrust = 0;
  /** How far the body leans forward and to the right. */ pitch = 0; bank = 0;
  /** Standing on something, and how much, from 0 to 1. */ landed = true; stand = 1;
  /** Metres above what is right below, and above the ground. */ high = 0; over = 0;
  wet = false;
  /** How hard it touched down or hit a wall just now. */ knock = 0;
  /** On the way down to a street by itself, to go on by bicycle. */ home: { x: number; z: number; yaw: number } | null = null;
  /** The camera. */ readonly at = new THREE.Vector3(); readonly turn = new THREE.Quaternion();
  /** How long this goes on, in seconds. */ long = 0; private lift = 0; private time = 0; private way = 0; private free = 1; private swing = 0; private swingTo = 0; private wait = 0; private push = 0; private lag = new THREE.Vector3(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private down = 0;

  get speed() { return Math.hypot(this.vx, this.vz); }
  /** Puts it on. rise: how far it takes off by itself. */
  begin(r: Flyer, v: number, rise: number) {
    Object.assign(this, { on: true, vx: Math.sin(r.yaw) * v, vz: -Math.cos(r.yaw) * v, vy: 0, rate: 0, thrust: 0, pitch: 0, bank: 0, landed: true, stand: 1, high: 0, over: 0, knock: 0, home: null, lift: rise, long: 0, way: r.yaw, free: 1, swing: 0, swingTo: 0, wait: 0, push: 0, down: 0 });
    this.lag.set(0, 0, 0);
  }

  /** The highest thing at or below the feet: ground, bridge or roof. Over water it is a little above the waves. */
  private under(r: Flyer, w: World) {
    const f = w.floor(r.x, r.z, r.y), top = w.top(r.x, r.z);
    this.wet = !f.deck && w.wet(r.x, r.z) && top < w.bed(r.x, r.z) + 0.5;
    const y = this.wet ? w.bed(r.x, r.z) + 1.1 : f.y;
    return top > y && top < r.y + STEP ? top : y;
  }

  /** Moves on. True when it has come down where the bicycle goes on. */
  update(dt: number, i: Input, r: Flyer, w: World, calm: boolean): boolean {
    this.time += dt; this.knock = 0;
    const land = w.land(r.x, r.z), busy = i.go || i.brake || i.turn || i.up || i.down;
    this.over = Math.max(0, r.y - land);
    if (busy && this.home && this.long > 0.4) this.home = null;
    if (busy) this.lift = 0;
    this.long += dt;
    let floor = this.under(r, w), done = false;

    // Faster the higher it is, for there is less in the way and more to cross.
    const cruise = mix(13, 44, smooth(4, 230, this.over)) * (i.sprint ? 2.1 : 1), climb = mix(8, 27, smooth(8, 220, this.over)) * (i.sprint ? 1.6 : 1);
    let up = i.up ? climb : i.down ? -climb * 1.5 : 0, fx = Math.sin(r.yaw), fz = -Math.cos(r.yaw), want = (i.go - i.brake * 0.5) * cruise, wx = fx * want, wz = fz * want, steer = i.turn;

    if (this.lift > 0) { up = Math.min(7, 1.5 + this.lift * 1.4); this.lift -= Math.max(0, this.vy) * dt; if (this.lift < 0.3) this.lift = 0; }
    if (this.home) {
      const dx = this.home.x - r.x, dz = this.home.z - r.z, far = Math.hypot(dx, dz), v = Math.min(55, far * 1.1);
      let safe = -Infinity;
      if (far > 2.5) for (let k = 0; k <= 8; k++) { const s = Math.min(1, (k * 14) / far); safe = Math.max(safe, w.top(r.x + dx * s, r.z + dz * s)); }
      const hold = far > 2.5 && r.y < safe + 1 ? 0.15 : 1;
      wx = far > 0.05 ? (dx / far) * v * hold : 0; wz = far > 0.05 ? (dz / far) * v * hold : 0;
      up = far > 2.5 ? clamp((safe + 5 - r.y) * 1.6, -45, 30) : -45; steer = clamp(wrap((far > 25 ? Math.atan2(dx, -dz) : this.home.yaw) - r.yaw) * 1.6, -1.4, 1.4);
      if (far <= 2.5) floor = w.floor(r.x, r.z, land + 0.3).y;
    } else {
      // Over rising ground it climbs by itself, and nobody drags their feet along the street.
      const s = this.speed;
      if (!i.down && (s > 2 || i.go)) {
        const ahead = Math.max(floor, w.bed(r.x + this.vx * 0.5, r.z + this.vz * 0.5), w.bed(r.x + this.vx * 1.3, r.z + this.vz * 1.3)) + 1;
        if (r.y < ahead) up = Math.max(up, Math.min(26, (ahead - r.y) * 2.2 + 0.4));
      }
      if (this.over > CEILING - 40) up = Math.min(up, (CEILING - this.over) * 0.6);
    }

    this.rate = near(this.rate, steer * mix(1.7, 1.05, smooth(8, 60, this.speed)), dt, 4.5);
    r.yaw += this.rate * dt;
    const grip = this.home ? 2.2 : this.landed ? 7 : want ? 1.25 : 1.7;
    this.vx = near(this.vx, wx, dt, grip); this.vz = near(this.vz, wz, dt, grip);
    this.vy = near(this.vy, up, dt, up < this.vy ? 2.6 : 3.2);
    // The last metres go gently, whatever the keys say.
    this.vy = Math.max(this.vy, -(1 + Math.max(0, r.y - floor) * 1.25));

    // Along, in short steps, not through walls that are higher than the feet.
    const x0 = r.x, z0 = r.z, n = Math.max(1, Math.ceil((this.speed * dt) / 0.45));
    let hit = 0;
    for (let k = 0; k < n; k++) {
      const p = { x: r.x + (this.vx * dt) / n, z: r.z + (this.vz * dt) / n };
      if (!w.tile(p.x, p.z)) { this.vx = this.vz = 0; break; }
      if (!this.home) hit = Math.max(hit, w.push(p, 0.55, r.y - land, r.y + STEP * 0.5));
      r.x = p.x; r.z = p.z;
    }
    if (hit > 0.004 && dt) { const v = this.speed; this.vx = (r.x - x0) / dt; this.vz = (r.z - z0) / dt; const lost = v - this.speed; if (lost > 2.5) this.knock = Math.min(4, lost * 0.25); }

    r.y += this.vy * dt;
    floor = this.home && Math.hypot(this.home.x - r.x, this.home.z - r.z) <= 2.5 ? w.floor(r.x, r.z, land + 0.3).y : this.under(r, w);
    const was = this.landed;
    this.landed = false;
    if (r.y <= floor + 0.02 && up <= 0.01) {
      if (!was && !this.wet) this.knock = Math.max(this.knock, 0.6 - this.vy * 0.4);
      r.y = floor; this.vy = Math.max(0, this.vy); this.landed = !this.wet;
      done = !!this.home;
    } else if (r.y < floor) { r.y = floor; this.vy = Math.max(this.vy, 0); }
    if (this.home && this.long > 25) done = true;
    this.high = Math.max(0, r.y - floor);

    // What it looks like: leaning into the way it goes, back upright before it lands.
    const v = this.vx * fx + this.vz * fz, air = smooth(0.1, 2.5, this.high);
    this.stand = near(this.stand, this.landed ? 1 : 0, dt, this.landed ? 9 : 4);
    this.push = near(this.push, clamp((wx * fx + wz * fz - v) * 0.03, -0.35, 0.35), dt, 3);
    this.pitch = near(this.pitch, (clamp(v / 62, -0.25, 1) * 0.95 + this.push) * air, dt, 3.2);
    this.bank = near(this.bank, clamp(this.rate * (0.16 + this.speed * 0.011), -0.65, 0.65) * air, dt, 3.6);
    const power = this.landed && up <= 0 ? 0 : 0.36 + smooth(0, 26, up) * 0.55 + Math.min(1, Math.hypot(wx, wz) / 60) * 0.34 - (up < -1 ? 0.24 : 0);
    this.thrust = near(this.thrust, clamp(power, 0, 1), dt, 5);
    this.film(dt, r, w, calm);
    return done;
  }

  /** The camera floats behind. The higher up, the more it looks down on the city. */
  film(dt: number, r: Flyer, w: World, calm: boolean) {
    const v = this.speed, t = this.time;
    this.way += wrap(r.yaw - this.way) * (1 - Math.exp(-dt * 4.2)); this.down = near(this.down, 0.08 + 0.2 * smooth(15, 170, this.over) + clamp(-this.vy * 0.007, -0.12, 0.2), dt, 1.6);
    const pitch = clamp(r.look.pitch - this.down, -1.4, 1.1), far = 3.5 + smooth(2, 30, this.high) * 0.9 + smooth(12, 80, v) * 1.7;
    // It hangs back a little when the pack pulls.
    const heavy = calm ? 0 : 0.035;
    this.lag.x = near(this.lag.x, -this.vx * heavy, dt, 2.6); this.lag.y = near(this.lag.y, clamp(-this.vy * heavy, -0.4, 0.6), dt, 2.6); this.lag.z = near(this.lag.z, -this.vz * heavy, dt, 2.6);
    const fx = r.x + this.lag.x, fy = r.y + 1.62 + this.lag.y, fz = r.z + this.lag.z, roof = w.top(r.x, r.z) > r.y + STEP, up = -Math.sin(pitch) * far, out = Math.cos(pitch) * far;
    /** How far back there is room that way, from 0.25 to 1. */
    const room = (a: number) => {
      const dx = -Math.sin(a) * out, dz = Math.cos(a) * out;
      for (let k = 0.2; k < 1.01; k += 0.1) { const x = fx + dx * k, y = fy + up * k, z = fz + dz * k; if (y < w.bed(x, z) + 0.35 || (!roof && w.top(x, z) > y - 0.2)) return Math.max(0.25, k - 0.1); }
      return 1;
    };
    const base = this.way + r.look.yaw;
    if ((this.wait -= dt) < 0) {
      this.wait = 0.2; let best = -9;
      for (const a of SWINGS) { const f = room(base + a), score = f - Math.abs(a) * 0.1 + (a === this.swingTo ? 0.06 : 0); if (score > best) { best = score; this.swingTo = a; } if (!a && f > 0.72) break; }
    }
    this.swing = near(this.swing, this.swingTo, dt, 2.4);
    const way = base + this.swing, k = room(way);
    this.free = k < this.free ? near(this.free, k, dt, 14) : near(this.free, k, dt, 1.8);
    this.at.set(fx - Math.sin(way) * out * this.free, fy + up * this.free, fz + Math.cos(way) * out * this.free);
    this.at.y = Math.max(this.at.y, w.bed(this.at.x, this.at.z) + 0.35);
    const hum = calm ? 0 : this.thrust * 0.0022;
    this.turn.setFromEuler(this.e.set(pitch + Math.sin(t * 47) * hum, -way + Math.sin(t * 39 + 1) * hum, -this.bank * 0.22 + Math.sin(t * 31 + 2) * hum));
  }
}
