import { held, P, type Pose, type Squad, WIDE, type Who } from './figure';
import { arms, blend, ease, gait, idle, STAND, stride } from './moves';
import type { Rider } from './types';

/** Writes a posture. t: seconds since it began. */
export type Act = (p: Pose, t: number) => void;
const { hypot, max, min, sin, cos, PI } = Math;
export const turn = (from: number, to: number) => { const d = (to - from) % (2 * PI); return d > PI ? d - 2 * PI : d < -PI ? d + 2 * PI : d; };

/** A way that is known from the beginning: one place every twentieth of a second. */
export class Track {
  readonly at: number[] = []; static readonly STEP = 0.05;
  /** Runs once through the points, rounds the corners and slows down for sharp ones. from: when it begins. stop: comes to rest at the end. */
  constructor(readonly from: number, x: number, z: number, vx: number, vz: number, points: [number, number][], top: number, stop = false, push = 8.5) {
    let v = hypot(vx, vz), yaw = v > 0.3 ? Math.atan2(vx, -vz) : Math.atan2(points[0][0] - x, z - points[0][1]); this.at.push(x, z);
    for (let i = 0, n = 0; i < points.length && n < 400; n++) {
      const [px, pz] = points[i], d = hypot(px - x, pz - z), last = i === points.length - 1, off = turn(yaw, Math.atan2(px - x, z - pz)), sharp = last ? 0 : Math.abs(turn(Math.atan2(px - x, z - pz), Math.atan2(points[i + 1][0] - px, pz - points[i + 1][1])));
      if (d < (last ? max(0.12, v * Track.STEP * 0.6) : 0.35 + v * 0.07)) { i++; continue; }
      const want = min(top, last && stop ? 0.5 + Math.sqrt(2 * 5 * d) : top, sharp > 0.7 ? 2.6 + 1.6 * d : top) * (1 - 0.6 * min(1, Math.abs(off) / 1.6));
      v += max(-13 * Track.STEP, min(push * Track.STEP * (1 - (0.75 * v) / 9.6), want - v)); v = max(0.4, v); yaw += max(-7 * Track.STEP, min(7 * Track.STEP, off)) * (v < 2 ? 2 : 1);
      x += sin(yaw) * v * Track.STEP; z -= cos(yaw) * v * Track.STEP; this.at.push(x, z);
    }
  }
  get ends() { return this.from + (this.at.length / 2 - 1) * Track.STEP; }
  /** The place at a time. After the end it stays at the last one. */
  x(t: number, k = 0) { const a = this.at, n = a.length / 2 - 1, f = max(0, min(n, (t - this.from) / Track.STEP)), i = min(n - 1, Math.floor(f)); return n < 1 ? a[k] : a[i * 2 + k] + (a[i * 2 + 2 + k] - a[i * 2 + k]) * (f - i); }
  z(t: number) { return this.x(t, 1); }
}

/** Somebody who runs, stands, falls and cheers on the turf. */
export class Man {
  x = 0; z = 0; yaw = 0; vx = 0; vz = 0; phase = Math.random();
  /** Where they want to go, how fast at most, and when they have to be there. */ gx = 0; gz = 0; top = 5; due = 0;
  /** A way they keep to, and how far they are off it because of the rider. */ track: Track | null = null; private ox = 0; private oz = 0;
  /** What they look at. NaN: where they go. */ fx = NaN; fz = NaN;
  /** How they stand when they stand, and what their arms do besides. */ rest: Pose = STAND; sway = 1; hands: Pose | null = null; crouch = 0; /** The legs work although the body hardly moves. */ churn = 0;
  /** What they do right now, since when and until when. */ act: Act | null = null; private began = 0; private ends = 0;
  /** Somebody else says where they are. */ tied = false; /** 1: lies on the chest, -1 on the back. */ lies = 0; /** Somebody lies under them. */ lift = 0;
  /** Where both hands reach, in the metres of the field, and how much. */ reach = 0; rx = 0; ry = 0; rz = 0;
  /** Waiting at the side: their place there. */ sx = 0; sz = 0; on = false;
  readonly p: Pose = new Float32Array(P.size); private g: Pose = new Float32Array(P.size); private was: Pose = new Float32Array(P.size); private fade = 1; private soft = 0.2; private arm: Pose = new Float32Array(P.size); private armed = 0; private ax = 0; private az = 0; private low = 0;
  private seed = Math.random() * 99;
  constructor(readonly who: Who, readonly row: number) { this.arm.set(STAND); this.p.set(STAND); }
  /** Begins to do something. secs: for how long. */
  start(act: Act, t: number, secs = Infinity, soft = 0.2) { this.stand(); this.blur(soft); this.act = act; this.began = t; this.ends = t + secs; }
  stop(soft = 0.25) { this.stand(); if (this.act) { this.blur(soft); this.act = null; } }
  /** From here on the posture changes softly to a new one. */
  blur(soft = 0.2) { this.was.set(this.p); this.fade = 0; this.soft = soft; }
  /** Stands somewhere at once. */
  drop(x: number, z: number, yaw: number) { this.x = this.gx = x; this.z = this.gz = z; this.yaw = yaw; this.vx = this.vz = this.ox = this.oz = 0; }
  go(x: number, z: number, top: number, due = 0) { this.gx = x; this.gz = z; this.top = top; this.due = due; this.track = null; }
  look(x: number, z: number) { this.fx = x; this.fz = z; }
  follow(track: Track) { this.track = track; this.ox = this.x - track.x(track.from); this.oz = this.z - track.z(track.from); }
  /** How much longer they lie there. */ nap = 0;
  /** Is getting up. Nobody works out postures far from the rider, so the end of it must not depend on them. */ rising = false;
  private stand() { if (this.rising) { this.rising = this.tied = false; this.lies = this.lift = 0; } }
  /** Lies on the ground and has not begun to get up. */
  get down() { return this.lies !== 0 && !this.rising; }
  away(x: number, z: number) { return hypot(this.x - x, this.z - z); }

  move(dt: number, t: number, me: Rider) {
    if (this.act && t > this.ends) this.stop();
    let vx = this.vx, vz = this.vz; const heavy = this.who.bulk;
    if (!this.tied && dt > 0) {
      if (this.track) {
        const a = this.track, k = Math.exp(-1.4 * dt); this.ox *= k; this.oz *= k;
        const x = a.x(t) + this.ox, z = a.z(t) + this.oz; vx = (x - this.x) / dt; vz = (z - this.z) / dt; const v = hypot(vx, vz); if (v > 11) { vx *= 11 / v; vz *= 11 / v; }
        this.x += vx * dt; this.z += vz * dt; if (t > a.ends) { this.track = null; this.gx = this.x; this.gz = this.z; }
      } else {
        const dx = this.gx - this.x, dz = this.gz - this.z, d = hypot(dx, dz), v = this.due > t ? min(9.4, d / max(0.05, this.due - t)) : d < 0.06 ? 0 : min(this.top, Math.sqrt(2 * 4.5 * d)), wx = d ? (dx / d) * v - vx : -vx, wz = d ? (dz / d) * v - vz : -vz, w = hypot(wx, wz), most = (this.due > t ? 16 : 8.5 - 3 * heavy) * dt, k = w > most ? most / w : 1;
        vx += wx * k; vz += wz * k; this.x += vx * dt; this.z += vz * dt;
      }
      // Out of the rider's way: to the side on which they are already.
      if (me.inside && me.y < 2 && Math.abs(me.x - this.x) < 7 && Math.abs(me.z - this.z) < 7 && !this.lies) {
        const dx = this.x - me.x, dz = this.z - me.z, wx = sin(me.yaw) * me.v - vx, wz = -cos(me.yaw) * me.v - vz, w = wx * wx + wz * wz, s = w > 0.05 ? max(0, min(1, (dx * wx + dz * wz) / w)) : 0; let cx = dx - wx * s, cz = dz - wz * s, c = hypot(cx, cz);
        if (c < 1.35) {
          if (c < 0.05) { cx = -wz; cz = wx; c = hypot(cx, cz) || 1; }
          const far = hypot(dx, dz) || 1, step = min((1.35 - min(c, 1.35)) * 7, 5) * dt; let px = (cx / c) * step, pz = (cz / c) * step; if (far < 0.95) { px += (dx / far) * (0.95 - far) * min(1, dt * 14); pz += (dz / far) * (0.95 - far) * min(1, dt * 14); }
          this.x += px; this.z += pz; this.ox += px; this.oz += pz; vx += px / dt; vz += pz / dt;
        }
      }
      const k = min(1, dt * 9); this.ax += ((vx - this.vx) / dt - this.ax) * k; this.az += ((vz - this.vz) / dt - this.az) * k;
    } else this.ax = this.az = 0;
    this.vx = vx; this.vz = vz;
    const v = hypot(vx, vz), to = this.fx === this.fx ? Math.atan2(this.fx - this.x, this.z - this.fz) : v > 0.6 ? Math.atan2(vx, -vz) : this.yaw;
    const d = turn(this.yaw, to); this.yaw += Math.sign(d) * min(Math.abs(d) * min(1, dt * 11), 9 * dt);
  }
  /** Works out the posture and the bones. */
  bend(squad: Squad, dt: number, t: number) {
    const { p, g } = this, s = sin(this.yaw), c = cos(this.yaw), f = this.vx * s - this.vz * c, r = this.vx * c + this.vz * s, v = hypot(f, r), work = max(v, this.churn);
    this.phase = (this.phase + (dt * work) / stride(work, v > 0.4 ? f * (work / v) : work)) % 1; this.low += (this.crouch - this.low) * min(1, dt * 7);
    if (this.act) this.act(p, t - this.began);
    else {
      const k = this.churn ? 0 : 1 - ease(0.15, 0.8, v);
      if (k < 1) { if (v < 0.4 && this.churn) gait(g, this.phase, 0.9, 0, this.low); else gait(g, this.phase, f, r, this.low); }
      if (k > 0) { p.set(this.rest); if (this.sway) idle(p, t + this.seed, this.sway); if (k < 1) blend(p, g, p, k); } else p.set(g);
      p[P.lean] += max(-0.16, min(0.2, (this.ax * s - this.az * c) * 0.022)); p[P.side] += max(-0.3, min(0.3, (this.ax * c + this.az * s) * 0.03)) * (1 - k);
      // The arms go over to what they hold and back again.
      const on = this.hands ? 1 : 0; if (this.hands) { const j = this.armed < 0.02 ? 1 : min(1, dt * 13); for (let i: number = P.left; i < P.footL; i++) this.arm[i] += (this.hands[i] - this.arm[i]) * j; }
      this.armed += (on - this.armed) * min(1, dt * 11); if (this.armed > 0.01) arms(p, this.arm, this.armed);
    }
    if (this.reach > 0.01) {
      const x = (this.rx - this.x) / this.who.size, z = (this.rz - this.z) / this.who.size, u = x * c + z * s, w = -x * s + z * c, y = this.ry / this.who.size;
      for (const e of [-1, 1]) { const q = e < 0 ? P.left : P.right, k = this.reach; p[q] += (u + e * 0.09 - p[q]) * k; p[q + 1] += (y - 0.02 - p[q + 1]) * k; p[q + 2] += (w + 0.1 - p[q + 2]) * k; p[q + 3] += (1 - p[q + 3]) * k; p[q + 4] += (0.8 - p[q + 4]) * k; }
      if (y > 1.9 && !this.act) p[P.rise] += min(0.55, (y - 1.9) * 0.8) * this.reach; p[P.nod] -= max(0, y - 1.3) * 0.35 * this.reach;
    }
    if (this.fade < 1) { this.fade = min(1, this.fade + dt / this.soft); blend(p, this.was, p, this.fade * this.fade * (3 - 2 * this.fade)); }
    p[P.rise] += this.lift; squad.bend(this.row, p); p[P.rise] -= this.lift;
  }
  /** Where a point held by a bone is in the metres of the field. */
  point(squad: Squad, bone: number, x: number, y: number, z: number, to: { x: number; y: number; z: number }, ground: number) {
    held(squad.data, this.row * WIDE * 4, bone, x, y, z, to); const s = sin(this.yaw), c = cos(this.yaw), k = this.who.size, u = to.x * k, w = to.z * k;
    to.x = this.x + u * c - w * s; to.z = this.z + u * s + w * c; to.y = to.y * k + ground;
  }
}
