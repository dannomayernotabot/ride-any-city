import * as THREE from 'three';
import type { Input, Movers } from './rider';
import { landing, spot, type Landing } from './landing';
import type { Start } from './shared/start';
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
/** The hardest pull in metres a second squared, along and up. More would look like a thing on a string rather than like somebody with weight. */
const MOST = 24, CLIMB = 20;
/** Ways to look past a mast or a wall right behind, in the order they are tried. */
const SWINGS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6];

/** Whoever wears it: where they are, which way they look. */
export interface Flyer { x: number; y: number; z: number; yaw: number; look: { yaw: number; pitch: number } }

export class Flight {
  on = false;
  /** Metres a second, and radians a second to the right. */
  vx = 0; vy = 0; vz = 0; rate = 0;
  /** From 0 to 1. */ thrust = 0;
  /** How far the body leans forward and to the right. */ pitch = 0; bank = 0; private pitchV = 0; private bankV = 0;
  /** What the body feels: how fast the speed changes, in metres a second squared. */ gx = 0; gy = 0; gz = 0;
  /** How far the knees give, in metres, when it jumps off and when it lands. */ crouch = 0; private crouchV = 0;
  /** Feet reach for the ground, from 0 to 1. */ ready = 0;
  /** Steps taken while running out a landing: half a turn is one step. */ run = 0;
  /** Standing on something, and how much, from 0 to 1. */ landed = true; stand = 1;
  /** Metres above what is right below, and above the ground. */ high = 0; over = 0;
  wet = false;
  /** How hard it touched down or hit a wall just now. */ knock = 0;
  /** On the way down. Wait for the nearby roofs before choosing a spot. */
  home: Start | Landing | null = null;
  private launch!: Start;
  private roofs = false;
  private check = 0;
  /** The camera. */ readonly at = new THREE.Vector3(); readonly turn = new THREE.Quaternion();
  /** How long this goes on, in seconds. */ long = 0; private lift = 0; private spool = 0; private rest = 0; private ax = 0; private ay = 0; private az = 0; private time = 0; private way = 0; private free = 1; private swing = 0; private swingTo = 0; private wait = 0; private push = 0; private lag = new THREE.Vector3(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private down = 0;

  get speed() { return Math.hypot(this.vx, this.vz); }
  /** Puts it on. rise: how far it takes off by itself. From a standstill the legs push off, out of a ride it lifts you off the saddle. */
  begin(r: Flyer, v: number, rise: number) {
    const still = v < 1.5;
    Object.assign(this, { on: true, vx: Math.sin(r.yaw) * v, vz: -Math.cos(r.yaw) * v, vy: 0, rate: 0, thrust: 0, pitch: 0, bank: 0, pitchV: 0, bankV: 0, ax: 0, ay: 0, az: 0, gx: 0, gy: 0, gz: 0, crouch: 0, crouchV: 0, ready: 0, run: 0, rest: 0, landed: still, stand: still ? 1 : 0, high: 0, over: 0, knock: 0, home: null, lift: rise, spool: rise ? (still ? 0.34 : 0.16) : 0, long: 0, way: r.yaw, free: 1, swing: 0, swingTo: 0, wait: 0, push: 0, down: 0 });
    this.lag.set(0, 0, 0);
    this.launch = { x: r.x, z: r.z, yaw: r.yaw };
  }

  /** Press again on a roof to go all the way down to the bicycle. */
  come(r: Flyer) {
    this.home = { x: r.x, z: r.z, yaw: r.yaw };
    this.roofs = !this.landed;
    this.check = this.rest = this.long = this.lift = this.spool = 0;
  }

  private approach(dt: number, r: Flyer, w: World, movers?: Movers): Start {
    const q = this.home!;
    this.check -= dt;
    if ('y' in q) {
      // A car or a pedestrian may have arrived during the descent.
      if (this.check > 0 || r.y > q.y + 5 || Math.hypot(q.x - r.x, q.z - r.z) > 3) return q;
      this.check = 0.1;
      if (spot(w, q.x, q.z, q.yaw, r.y, this.roofs, movers)) return q;
      this.come(r);
    }
    const from = this.home!, t = w.tile(from.x, from.z);
    if (t?.roofs && (!t.tops || t.topped)) return from;
    if (this.check <= 0) {
      const hit = landing(w, from, r.y, this.roofs, movers);
      if (hit) { this.home = hit; return hit; }
      this.check = 0.4;
    }
    // Beyond sight of land, head back towards takeoff while the shore loads.
    from.x = r.x; from.z = r.z;
    return this.launch;
  }

  /** The highest thing at or below the feet: ground, bridge or roof. Over water it is a little above the waves. */
  private under(r: Flyer, w: World) { return this.level(r.x, r.z, r.y, w, (wet) => { this.wet = wet; }); }
  level(x: number, z: number, feet: number, w: World, wet?: (on: boolean) => void) {
    const f = w.floor(x, z, feet), top = w.top(x, z), sea = !f.deck && w.wet(x, z) && top < w.bed(x, z) + 0.5, y = sea ? w.bed(x, z) + 1.1 : f.y;
    wet?.(sea);
    return top > y && top < feet + STEP ? top : y;
  }

  /** Moves on. True when it has come down where the bicycle goes on. */
  update(dt: number, i: Input, r: Flyer, w: World, calm: boolean, movers?: Movers): boolean {
    this.time += dt; this.knock = 0;
    const land = w.land(r.x, r.z), busy = i.go || i.brake || i.turn || i.up || i.down;
    this.over = Math.max(0, r.y - land);
    if (busy && this.home && this.long > 0.4 && !this.rest) this.home = null;
    if (i.up || i.down) this.lift = 0;
    this.long += dt; this.spool = Math.max(0, this.spool - dt);
    const x00 = this.vx, y00 = this.vy, z00 = this.vz;
    let floor = this.under(r, w), done = false;

    // Faster the higher it is, for there is less in the way and more to cross.
    const cruise = mix(13, 44, smooth(4, 230, this.over)) * (i.sprint ? 2.1 : 1), climb = mix(8, 27, smooth(8, 220, this.over)) * (i.sprint ? 1.6 : 1);
    let up = i.up ? climb : i.down ? -climb * 1.5 : 0, fx = Math.sin(r.yaw), fz = -Math.cos(r.yaw), want = (i.go - i.brake * 0.5) * cruise, wx = fx * want, wz = fz * want, steer = i.turn;

    if (this.lift > 0) { up = Math.min(7, 1.5 + this.lift * 1.4); this.lift -= Math.max(0, this.vy) * dt; if (this.lift < 0.3) this.lift = 0; }
    if (this.home) {
      const to = this.approach(dt, r, w, movers);
      const dx = to.x - r.x, dz = to.z - r.z, far = Math.hypot(dx, dz);
      let safe = floor, room = Infinity;
      // Look far enough ahead to clear the first buildings ashore without diving towards the water first.
      const steps = clamp(Math.ceil(far / 8), 8, 32), reach = Math.min(far, 256);
      if (far > 0.4) for (let k = 1; k <= steps; k++) {
        const d = k * reach / steps, h = w.top(r.x + dx * d / far, r.z + dz * d / far);
        safe = Math.max(safe, h);
        if (h > r.y - 0.5) room = Math.min(room, d);
      }
      const v = Math.min(80, far * 1.9, Math.sqrt(40 * far), Math.sqrt(40 * Math.max(0, room - 6)));
      wx = far > 0 ? (dx / far) * v : 0; wz = far > 0 ? (dz / far) * v : 0;
      const dy = safe + Math.min(5, far + 1) - r.y;
      up = far > 0.4 ? clamp(dy * 1.6, -45, Math.min(30, Math.sqrt(32 * Math.max(0, dy)))) : 'y' in to ? -45 : 0;
      steer = clamp(wrap((far > 25 ? Math.atan2(dx, -dz) : to.yaw) - r.yaw) * 1.6, -1.4, 1.4);
    } else {
      // Over rising ground it climbs by itself, and nobody drags their feet along the street.
      const s = this.speed;
      if (!i.down && (i.go || (s > 2 && !this.landed))) {
        const ahead = Math.max(floor, w.bed(r.x + this.vx * 0.5, r.z + this.vz * 0.5), w.bed(r.x + this.vx * 1.3, r.z + this.vz * 1.3)) + 1.3;
        if (r.y < ahead) up = Math.max(up, Math.min(26, (ahead - r.y) * 2.2 + 0.4));
      }
      if (this.over > CEILING - 40) up = Math.min(up, (CEILING - this.over) * 0.6);
    }

    // The turbines need a moment to spin up. Until then the feet stay down.
    if (this.spool > 0) up = 0;
    this.rate = near(this.rate, steer * mix(1.7, 1.05, smooth(8, 60, this.speed)), dt, 4.5);
    r.yaw += this.rate * dt;
    // Off the saddle it goes on as fast as the bicycle went, until a key says otherwise.
    const grip = this.home ? 4.8 : this.landed ? 4.5 : want ? 1.25 : this.lift > 0 ? 0.3 : 1.7, soft = this.landed ? 16 : 9, most = this.home ? 38 : MOST;
    let ax = (wx - this.vx) * grip, az = (wz - this.vz) * grip; const pull = Math.hypot(ax, az); if (pull > most) { ax *= most / pull; az *= most / pull; }
    // Pull itself comes and goes smoothly: that is what makes it feel heavy, and not slow.
    this.ax = near(this.ax, ax, dt, soft); this.az = near(this.az, az, dt, soft); this.ay = near(this.ay, clamp((up - this.vy) * (up < this.vy ? 2.6 : 3.2), -CLIMB * 1.4, CLIMB), dt, 11);
    this.vx += this.ax * dt; this.vz += this.az * dt; this.vy += this.ay * dt;
    // The last metres go gently, whatever the keys say: at first with one steady pull, then slower and slower.
    const left = Math.max(0, r.y - floor), least = -Math.min(1.1 + left * 2.1, Math.sqrt(1.2 + left * 32));
    if (this.vy < least) { this.vy = least; this.ay = Math.max(this.ay, 0); }

    // Along, in short steps, not through walls that are higher than the feet.
    const x0 = r.x, z0 = r.z, n = Math.max(1, Math.ceil((this.speed * dt) / 0.45));
    let hit = 0;
    for (let k = 0; k < n; k++) {
      const p = { x: r.x + (this.vx * dt) / n, z: r.z + (this.vz * dt) / n };
      if (!w.tile(p.x, p.z)) { this.vx = this.vz = this.ax = this.az = 0; break; }
      hit = Math.max(hit, w.push(p, 0.55, r.y - land, r.y + STEP * 0.5));
      r.x = p.x; r.z = p.z;
    }
    // A tree can block the last few metres even when the spot itself is clear.
    if (this.home && hit > 0.004 && r.y - floor < 6) this.come(r);
    if (hit > 0.004 && dt) { this.ax = this.az = 0; const v = this.speed; this.vx = (r.x - x0) / dt; this.vz = (r.z - z0) / dt; const lost = v - this.speed; if (lost > 2.5) this.knock = Math.min(4, lost * 0.25); }

    r.y += this.vy * dt;
    floor = this.under(r, w);
    const was = this.landed;
    this.landed = false;
    if (r.y <= floor + 0.02 && up <= 0.01) {
      if (!was && !this.wet) { this.knock = Math.max(this.knock, 0.6 - this.vy * 0.4); this.crouchV += clamp(1.5 - this.vy * 1.7, 1.5, 5); }
      r.y = floor; this.vy = Math.max(0, this.vy); this.ay = Math.max(0, this.ay); this.landed = !this.wet;
      // The knees take up the landing first, then the bicycle is there.
      const q = this.home;
      if (q && 'y' in q && this.landed && Math.hypot(q.x - r.x, q.z - r.z) < 0.12 && this.speed < 0.4 && (this.rest += dt) > 0.3) {
        const there = spot(w, r.x, r.z, r.yaw, r.y, this.roofs, movers);
        if (there && Math.abs(there.y - r.y) < 0.09) {
          done = !there.roof;
          this.home = null;
        } else this.come(r);
      }
    } else if (r.y < floor) { r.y = floor; this.vy = Math.max(this.vy, 0); }
    this.high = Math.max(0, r.y - floor);
    if (dt > 1e-4) { this.gx = near(this.gx, clamp((this.vx - x00) / dt, -40, 40), dt, 14); this.gy = near(this.gy, clamp((this.vy - y00) / dt, -40, 40), dt, 14); this.gz = near(this.gz, clamp((this.vz - z00) / dt, -40, 40), dt, 14); }
    // Half a second before it touches down the feet go forward and the knees bend a little.
    this.ready = near(this.ready, this.landed ? 1 : this.wet || this.vy > -0.25 ? 0 : 1 - smooth(0.35, 1.15, this.high / Math.max(0.8, -this.vy)), dt, this.vy > 0.2 ? 4 : 9);
    this.crouchV += ((this.spool > 0 && this.landed ? 0.2 : 0) - this.crouch) * 150 * dt; this.crouchV *= Math.exp(-dt * 17); this.crouch = clamp(this.crouch + this.crouchV * dt, -0.02, 0.3);
    if (this.landed) this.run = (this.run + (this.speed * dt * Math.PI) / 0.64) % (Math.PI * 2);

    // What it looks like: leaning into the way it goes, back upright before it lands.
    const v = this.vx * fx + this.vz * fz, air = smooth(0.1, 2.5, this.high);
    this.stand = near(this.stand, this.landed ? 1 : 0, dt, this.landed ? 13 : 7);
    this.push = near(this.push, clamp((wx * fx + wz * fz - v) * 0.03, -0.42, 0.35), dt, 4);
    // It swings a little past where it wants to be, as anything does that hangs from a strap.
    const lean = (clamp(v / 62, -0.25, 1) * 0.95 + this.push) * air + Math.sin(this.time * 0.9) * 0.018 * air, side = clamp(this.rate * (0.16 + this.speed * 0.011), -0.65, 0.65) * air + Math.sin(this.time * 0.63 + 2) * 0.02 * air;
    this.pitchV += ((lean - this.pitch) * 21 - this.pitchV * 5.6) * dt; this.pitch += this.pitchV * dt; this.bankV += ((side - this.bank) * 24 - this.bankV * 6.4) * dt; this.bank += this.bankV * dt;
    const power = this.spool > 0 ? 0.8 : this.landed && up <= 0 ? 0 : 0.36 + smooth(0, 26, up) * 0.55 + Math.min(1, Math.hypot(wx, wz) / 60) * 0.34 - (up < -1 ? 0.24 : 0);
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
