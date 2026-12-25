import type { Ride } from './scene/cyclist';
import type { Input } from './rider';
import { clamp, smooth } from './shared/geo';

// How somebody rides: which gear, when to stand up, where the feet are, how far the bicycle leans. Only what is seen and heard comes from here;
// where the bicycle goes is worked out in rider.ts.

/** The wheels: how large they are, and how far behind and before the middle they stand. */
export const WHEELS = { wheel: 0.345, rear: 0.53, front: -0.585 };
const G = 9.81, TURN = Math.PI * 2;
/** Metres for one turn of the pedals, gear by gear. */
const GEARS = [2.1, 2.7, 3.4, 4.3, 5.4, 6.8, 8.6, 10.8];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const near = (a: number, b: number, dt: number, rate: number) => a + (b - a) * (1 - Math.exp(-dt * rate));

/** What the ride looks like from outside. rate: how fast it turns, in radians a second. ground: how high the bicycle stands. */
export interface Going { v: number; steer: number; rate: number; slope: number; air: boolean; ground: number; rough: number; look: { yaw: number; pitch: number }; gazing: boolean; keen?: boolean; /** Rain on the face. */ wet?: boolean; /** A menu is open, or less motion is wanted. */ still?: boolean; /** Falling from high up, and the landing after that, from 0 to 1. */ fall?: number; hard?: number }

export class Manner {
  readonly ride: Ride = { side: 1, v: 0, bars: 0, phase: Math.PI / 2, stand: 0, tuck: 0, foot: 1, brake: 0, push: 0, lean: 0, bend: 0, lookYaw: 0, lookPitch: 0, give: 0, slip: 0, lift: 0, shake: 0, time: 0, wait: { weight: 0, hand: 0, wipe: 0 } };
  /** Turns of the pedals a second. */ pace = 0;
  /** How hard it is, from 0 to 1. It takes a while to get out of breath, and to get it back. */ effort = 0;
  private gear = 1; private hill = 0; private leanV = 0; private body = 0; private bodyV = 0; private was = 0; private pace_ = 0; private glance = 0; private up = 0; private glanceIn = 2; private step = 0; private from = 0; private to = -0.24; private deep = 0;
  /** Seconds since the bicycle came to rest, until something else is done, and until the next wipe; what the body moves towards. */
  private rest = 0; private next = 0; private wipeIn = 0; private shift = 0; private free = 0; private warm = false;

  constructor(/** The foot that goes down: 1 for the right one. */ private side: () => 1 | -1) {}

  /** Begins standing still. */
  still(ground: number) {
    Object.assign(this.ride, { side: this.side(), v: 0, bars: 0, phase: this.side() > 0 ? -Math.PI / 2 : Math.PI / 2, stand: 0, tuck: 0, foot: 1, brake: 0, push: 0, lean: 0.1 * this.side(), bend: 0, lookYaw: 0, lookPitch: 0, give: 0, slip: 0, lift: 0, shake: 0 });
    this.ride.wait = { weight: 0, hand: 0, wipe: 0 }; this.rest = this.shift = this.free = 0;
    this.pace = this.effort = this.hill = this.leanV = this.bodyV = this.step = 0; this.gear = 1; this.body = this.was = ground;
  }

  update(dt: number, g: Going, i: Input) {
    const r = this.ride, speed = Math.abs(g.v), go = i.go > 0 && g.v > -0.2;
    // Then whoever waits does not move at all, not even to breathe, as soon as the foot is down and the body at rest.
    if (g.still) { this.glance = this.up = 0; if (this.rest > 1 && speed < 0.05 && !go) dt = 0; }
    r.time += dt; r.v = g.v;
    // Gears: the legs keep going round at the speed that legs like. Whoever stands up pushes slower and harder, in a sprint they fly.
    const steep = g.slope > 0.085, up = r.stand > 0.5 && !i.sprint ? 1.2 : i.sprint ? 1.95 : 1.55, down = r.stand > 0.5 && !i.sprint ? 0.72 : i.sprint ? 1.3 : 1.02;
    if (speed / GEARS[this.gear] > up && this.gear < GEARS.length - 1) this.gear++; else if (speed / GEARS[this.gear] < down && this.gear > 0) this.gear--;
    if (go) this.pace_ = Math.max(speed / GEARS[this.gear], r.foot > 0.5 ? 0 : 0.42);
    else {
      // Rolling along, the pedals are level; in a bend the inner one is up, or it would scrape.
      const tight = Math.abs(g.steer) > 0.4 && speed > 3, want = tight ? (g.steer > 0 ? 0 : Math.PI) : Math.sin(r.phase) > 0 ? Math.PI / 2 : -Math.PI / 2, home = r.foot > 0.5 ? (this.side() > 0 ? -Math.PI / 2 : Math.PI / 2) : want;
      this.pace_ = clamp(wrap(home - r.phase) * 0.9, -0.7, 0.7);
    }
    this.pace = near(this.pace, this.pace_, dt, go ? 5 : 9);
    r.phase = (r.phase + this.pace * TURN * dt) % TURN;
    r.push = near(r.push, go ? clamp(0.55 + g.slope * 4 + (i.sprint ? 0.45 : 0) + (speed < 5 ? 0.3 : 0), 0.35, 1) : 0, dt, 6);
    this.effort = near(this.effort, go ? clamp(0.12 + g.slope * 6 + (i.sprint ? 0.6 : 0), 0, 1) : 0, dt, go ? 0.22 : 0.12);

    // Out of the saddle where it is steep, but nobody does that all the way up; and to get a sprint going.
    this.hill = steep && go ? this.hill + dt : 0;
    const stands = g.keen && speed > 1.3 ? 1 : go && speed > 1.3 && ((i.sprint && speed < 15) || (this.hill > 0.6 && this.hill % 17 < 11)) ? 1 : g.air ? 0.45 + 0.55 * (g.fall ?? 0) : g.rough > 0.5 && speed > 5 && !go ? 0.3 : 0;
    r.stand = near(r.stand, stands, dt, 3.6);
    r.tuck = near(r.tuck, smooth(8, 18, speed) * (i.brake ? 0.25 : 1) * (1 - Math.abs(r.bend) * 0.35), dt, 2);
    r.brake = near(r.brake, i.brake && g.v > 0.2 ? 1 : 0, dt, i.brake ? 14 : 8);

    // One foot down when standing. It stays where it was put; when the bicycle rolls on, it takes a step.
    r.foot = clamp(r.foot + (go || speed > 1.7 || g.air ? -2.6 : speed < 0.5 ? 2.4 : 0) * dt, 0, 1);
    if (r.foot === 0) r.slip = 0; else if (r.foot > 0.5) r.slip += g.v * dt; else r.slip = clamp(r.slip + g.v * dt, -0.7, 0.7);
    if (this.step > 0) { this.step = Math.max(0, this.step - dt / 0.3); const k = smooth(0, 1, 1 - this.step); r.slip = this.from * (1 - k) + this.to * k; r.lift = Math.sin(this.step * Math.PI) * 0.055; if (!this.step) r.lift = 0; }
    else if (r.foot > 0.95 && Math.abs(r.slip) > 0.3) { this.step = 1; this.from = r.slip; this.to = -Math.sign(r.slip) * 0.24; }
    this.wait(dt, g, go || speed > 0.4 || g.air);

    // The lean that holds the balance in the bend, reached with a small swing. Beyond about 35 degrees a town tyre lets go.
    const bend = Math.atan((g.rate * g.v) / G), want = 0.62 * Math.tanh(bend / 0.62) * (1 - r.foot) + 0.1 * this.side() * r.foot;
    for (let n = 0; n < 2; n++) { this.leanV += ((want - r.lean) * 62 - this.leanV * 13) * dt * 0.5; r.lean += this.leanV * dt * 0.5; }
    r.bend = near(r.bend, g.steer * smooth(2, 7, speed), dt, 5);
    const wobble = Math.sin(r.phase) * 0.035 * (1 - smooth(1.5, 5, speed)) * r.push;
    r.bars = near(r.bars, clamp(Math.atan((1.115 * g.rate) / Math.max(speed, 1.1)), -0.6, 0.6) + wobble - (this.leanV * 0.05) / (1 + speed * 0.2) + r.foot * 0.12 * this.side(), dt, 12);

    // The body is heavy and hangs on arms and legs: what the wheels jump over, it takes more gently.
    const v = dt ? (g.ground - this.was) / dt : 0; this.was = g.ground;
    if (Math.abs(this.body - g.ground) > 0.6) { this.body = g.ground; this.bodyV = v; }
    // After a long fall arms and legs fold up as far as they go.
    if (g.hard) { this.body = g.ground; this.bodyV = -3 - 4 * g.hard; this.deep = g.hard; } else if (this.deep) this.deep = Math.max(0, this.deep - dt);
    this.bodyV += (-(this.body - g.ground) * 210 - (this.bodyV - v) * 19) * dt; this.body += this.bodyV * dt;
    r.give = clamp(this.body - g.ground, -0.13 - 0.11 * this.deep, 0.1);
    r.shake = (Math.sin(r.time * 61) * 0.6 + Math.sin(r.time * 97 + 1) * 0.4) * g.rough * smooth(1, 7, speed) * 0.012;

    // Eyes go to where the bend leads. Standing still, one looks about.
    const w = r.wait!.wipe, wiping = smooth(0.02, 0.2, w) * (1 - smooth(0.5, 0.75, w));
    if ((this.glanceIn -= dt) < 0 && !g.still) { this.glance = this.glance ? 0 : (Math.random() - 0.5) * (r.foot > 0.9 ? 2.3 : 1.5); this.up = this.glance && Math.random() < 0.4 ? 0.28 : 0; this.glanceIn = this.glance ? 1.2 + Math.random() * 1.6 : 2.5 + Math.random() * 5; }
    r.lookYaw = near(r.lookYaw, clamp((g.gazing ? g.look.yaw * 0.6 : g.steer * 0.62 * smooth(0.5, 4, speed)) + this.glance * (r.foot > 0.9 ? 1 - wiping : g.gazing ? 0 : 0.22), -1.15, 1.15), dt, 4.5);
    r.lookPitch = near(r.lookPitch, clamp((g.gazing ? g.look.pitch * 0.7 : 0) - g.slope * 0.4 - 0.05 + this.up * r.foot * (1 - wiping) - wiping * 0.22, -0.5, 0.45), dt, 4);
  }

  /** Nobody waits like a statue: the weight goes from one leg to the other, the foot finds a better spot, a hand lets go of the bicycle, and wipes the rain or the sweat off the face. */
  private wait(dt: number, g: Going, off: boolean) {
    const r = this.ride, w = r.wait!;
    if (off) { this.rest = this.shift = this.free = 0; this.warm = this.effort > 0.35; }
    else {
      if (!this.rest) { this.next = 1.6; this.wipeIn = g.wet || this.warm ? 4 + Math.random() * 3 : Infinity; }
      if (g.wet && this.wipeIn === Infinity) this.wipeIn = 3 + Math.random() * 5; // it begins to rain
      this.rest += dt;
      if (!w.wipe && (this.wipeIn -= dt) < 0) { w.wipe = 1e-3; this.wipeIn = g.wet ? 11 + Math.random() * 12 : Infinity; }
      if (!w.wipe && (this.next -= dt) < 0) {
        const what = Math.random(); this.next = 2.8 + Math.random() * 3.6;
        if (this.rest < 3 || what < 0.25) this.free = this.free ? 0 : 1;
        else if (what < 0.45 && !this.step && r.foot > 0.95) { this.step = 1; this.from = r.slip; this.to = (Math.random() - 0.5) * 0.24; }
        else this.shift = this.shift > 0.4 ? -0.3 - Math.random() * 0.5 : 0.6 + Math.random() * 0.4;
      }
    }
    // Setting off, the hand must be back before the first push on the pedals. It goes there straight from the face.
    if (off) { if (w.hand < 0.02) w.wipe = 0; } else if (w.wipe) { w.wipe += dt / 2.7; if (w.wipe >= 1) w.wipe = 0; }
    w.weight = near(w.weight, this.shift, dt, off ? 7 : 2.2); w.hand = near(w.hand, off ? 0 : w.wipe ? 1 : this.free, dt, off ? 11 : 3.4); if (w.hand < 0.002) w.hand = 0;
  }
}
