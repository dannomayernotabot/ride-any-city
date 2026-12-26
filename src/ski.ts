import type { Input, Movers, Rider } from './rider';
import type { World } from './world';
import { clamp, smooth } from './shared/geo';

const G = 9.81, TIP = 0.9;
const near = (a: number, b: number, dt: number, rate: number) => a + (b - a) * (1 - Math.exp(-dt * rate));

/** The survey exists only in winter. Keep the snow between runs, including the clearings at the lifts. */
export function onSnow(w: World, r: Rider) {
  const { x, z } = r;
  if (!w.pistes || (!w.pistes.hill(x, z) && !w.pistes.at(x, z))) return false;
  // A manual descent can finish far from where the jetpack took off.
  if (r.flight.on) return !w.under(x, z, r.y).deck && w.surface(x, z) === 'open';
  return !r.deck && !r.roof && r.surface === 'open';
}

export class Skis {
  private since = 0; private metres = 0;
  /** A pin or a landing decides at once. On the move ignore little gaps and short cuts across a corner. */
  constructor(public on = false) {}
  change(snow: boolean, dt: number, distance: number) {
    if (snow === this.on) { this.since = this.metres = 0; return false; }
    this.since += dt; this.metres += distance;
    if (this.since < 1 && this.metres < 4) return false;
    this.since = this.metres = 0; this.on = snow;
    return true;
  }

  /** Stance for the figure. Shares from 0 to 1, lean and skid in radians to the right, phase for one push of the poles. */
  tuck = 0; plough = 0; stop = 0; push = 0; phase = 0; lean = 0; skid = 0; spray = 0; crouch = 0; impact = 0; flood = 0;
  /** The plane under both skis. */
  hill!: World; y = 0; pitch = 0; roll = 0; distance = 0;
  trail = '';
  /** How deep the snow is here, from 0 on a packed slope to 1 in the woods. */ private deep = 0;
  private held = 0; private side = 1; private climb?: number; private rest = 1.2; private slip = 0;

  fit(w: World, r: Rider) {
    this.hill = w;
    const x = Math.sin(r.yaw), z = -Math.cos(r.yaw);
    const grade = (a: number, b: number) => clamp((w.land(r.x + a, r.z + b) - w.land(r.x - a, r.z - b)) / 2, -1, 1);
    this.pitch = Math.atan(grade(x, z));
    this.roll = Math.atan(grade(-z, x) * Math.cos(this.pitch));
  }

  update(dt: number, i: Input, r: Rider, w: World, movers?: Movers) {
    const v = Math.max(0, r.v), fast = smooth(2, 12, v);
    if (i.go || i.turn || i.sprint || i.hop || v || (this.rest -= dt) <= 0) r.waiting = r.gazing = false;
    if (!r.gazing) r.lift = Math.max(0, r.lift - dt * 1.8);
    r.bump = r.knock = r.hard = 0;
    // At a fork continue the same run only until the rider carves away.
    const glide = i.go && !i.turn && !i.brake;
    const ux = Math.sin(r.yaw), uz = -Math.cos(r.yaw), run = w.pistes?.at(r.x, r.z, ux, uz, glide ? this.trail : '');
    this.trail = glide && run?.kind === 'run' ? run.name : '';
    const help = glide && !r.air && run && v > 3
      ? w.pistes!.guide(run, r.x, r.z, ux, uz, v) * i.go * smooth(3, 6, v) : 0;
    r.steer = near(r.steer, i.turn || help, dt, i.turn ? 6 : 9);
    const edge = Math.abs(r.steer), skid = smooth(0.55, 1, edge) * fast;
    r.rate = r.steer * (2.35 / (1 + v * 0.089)) * (r.air ? 0.25 : 1);
    r.lean = this.lean = near(this.lean, clamp(r.rate * v / G, -0.64, 0.64), dt, 6);
    // Across the hill the edges hold, until a hard turn lets the tails slide out.
    this.slip = near(this.slip, r.air ? this.slip : -this.roll * 0.27 * fast - r.steer * skid * 0.32, dt, 7);
    if (!i.brake && this.stop < 0.05) this.side = Math.sign(r.steer) || this.side;
    this.held = i.brake && !r.air ? this.held + dt : 0;
    this.stop = near(this.stop, smooth(0.24, 0.53, this.held) * i.brake, dt, 10);
    this.plough = near(this.plough, r.air ? 0 : i.brake * (1 - this.stop), dt, 12);
    this.skid = this.stop * this.side * 1.22 + r.steer * skid * 0.18;
    this.tuck = near(this.tuck, i.sprint && !i.brake ? 1 - skid * 0.7 : 0, dt, 4);
    this.push = near(this.push, r.air || i.brake ? 0 : i.go * (1 - smooth(3.5, 5, v)), dt, 7);
    this.phase += dt * 6.5;
    this.spray = near(this.spray, r.air ? 0 : smooth(0, 8, v) * Math.min(1, edge * 0.28 + skid * 0.72 + this.plough * 0.5 + this.stop), dt, 12);
    // The knees give over the first few frames of a landing, then extend more slowly.
    this.crouch = near(this.crouch, r.air ? .43 : this.impact, dt, this.impact > this.crouch ? 23 : 6);
    this.impact *= Math.exp(-dt*4);

    const green = run?.grade === 1 || run?.grade === 2;
    // Gravity along the skis, drag against the jacket and snow cut away in the turn.
    const drag = (green ? 0.024 : 0.013) * (1 - 0.65 * this.tuck);
    let a = -G * Math.sin(this.pitch) - 0.19 - drag * v * v - v * (0.14 * edge + 0.32 * skid);
    if (i.brake) a -= i.brake * (6.5 + 7 * this.stop);
    else if (i.go && v < 5) {
      const step = smooth(0.01, 0.12, this.pitch), pole = 2.4 + Math.sin(this.phase) * 0.8;
      a = Math.max(a + pole * (1 - smooth(2, 5, v)) * (1 - step), Math.min(pole, (1.3 - v) * 4));
    }
    r.v = r.waiting ? 0 : clamp(v + (r.air ? 0 : a * dt), 0, 27);
    // Untracked snow lies deep between the trees and sheds the glide in a few metres, less on a gladed run. The pole stroke stays.
    // Open slopes without a name are packed too: the tops of the lifts, where everybody arrives, belong to no run.
    let trunks = 0;
    if (!r.air && (!run || run.gladed)) for (const t of w.around(r.x, r.z, 60)) for (const _ of t.posts.get(r.x, r.z)) trunks++;
    this.deep = near(this.deep, trunks > 1 ? 1 : 0, dt, 2.5);
    const most = run?.gladed ? 5.5 : 2;
    if (!r.air && r.v > most) r.v = near(r.v, most, dt, 3.8 * this.deep);
    // Look only a boot length ahead for a lip. The longer average under the skis would round off a small jump.
    const x = Math.sin(r.yaw + this.slip), z = -Math.cos(r.yaw + this.slip);
    const rise = r.v * clamp((w.land(r.x + 0.3 * x, r.z + 0.3 * z) - w.land(r.x, r.z)) / 0.3, -1, 1);
    const climb = this.climb ?? rise;
    if (!r.air && (i.hop || (v > 6 && climb - rise > 1.5))) {
      r.air = true; r.vy = i.hop ? rise + 3.8 : climb;
    }
    this.climb = near(climb, rise, dt, 22);

    // Scrub off speed before the tips hit a tree or a fence. Keep enough to slide along it and turn away.
    if (r.v > 2) {
      for (let d = 0.45; d < TIP + 0.45 + r.v * 0.18; d += 0.45) {
        const p = { x: r.x + d * x, z: r.z + d * z };
        if (w.push(p, 0.46, r.height) > 0.01) {
          r.v = Math.max(1.5, r.v * Math.exp(-dt * 12)); this.crouch = Math.max(this.crouch, 0.55);
          break;
        }
      }
    }
    // Short steps even at full tuck. A glancing blow sheds the part of the speed pointing into the obstacle.
    const steps = Math.max(1, Math.ceil(r.v * dt / 0.22)), h = dt / steps;
    for (let k = 0; k < steps; k++) {
      r.yaw += r.rate * h;
      const way = r.yaw + this.slip, x = Math.sin(way), z = -Math.cos(way), d = r.v * h;
      const p = { x: r.x + x * d, z: r.z + z * d };
      // Keep the full length even at a crawl. If the tips are already beyond
      // a trunk, pushing them forwards would drag the boots into it mid-turn.
      const clear = Math.max(0, r.y - this.y), nx = p.x + TIP * x, nz = p.z + TIP * z, tips = { x: nx, z: nz };
      const front = w.push(tips, 0.35, clear);
      if ((tips.x - nx) * x + (tips.z - nz) * z < 0) { p.x += tips.x - nx; p.z += tips.z - nz; }
      const hit = Math.max(front, w.push(p, 0.52, clear), movers?.push(p, 0.52, r.y) ?? 0);
      const f = w.floor(p.x, p.z, r.y);
      if ((!f.deck && w.wet(p.x, p.z)) || this.y - f.y > 1.6 || !w.tile(p.x, p.z)) { r.v = 0; break; }
      const dx = p.x - r.x, dz = p.z - r.z;
      if (hit > 1e-7 && h > 0) {
        const lost = clamp((d - x * dx - z * dz) / h, 0, r.v);
        r.bump = Math.max(r.bump, lost); r.v -= lost;
        this.crouch = Math.max(this.crouch, smooth(1, 10, lost));
      }
      const moved = Math.hypot(dx, dz); r.ridden += moved; this.distance += moved;
      r.x = p.x; r.z = p.z; this.y = f.y; r.deck = f.deck;
    }
    if (r.air) {
      r.y += (r.vy - G * dt / 2) * dt; r.vy -= G * dt;
      if (r.y <= this.y) { r.knock = Math.max(0, rise - r.vy); this.impact = smooth(0, 4, r.knock); r.air = false; r.vy = 0; }
    }
    if (!r.air) r.y = this.y;
    this.fit(w, r);
    r.slope = near(r.slope, this.pitch, dt, 7);
  }
}
