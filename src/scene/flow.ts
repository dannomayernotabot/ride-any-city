import type * as THREE from 'three';
import { movingContact, type Probe, SHOULDER } from '../shared/cars';
import { clamp } from '../shared/geo';
import type { Road } from '../shared/types';
import { type Link, network, type Piece, spot, type Twin } from './carriageways';
import { flows } from './rush';

// Who drives on a freeway, and where. Unlike the cars in town (traffic.ts) these know their lane and only look at whoever is next in it, so hundreds
// cost less than a few dozen there. Nothing here draws: see stream.ts.

/** How far ahead a driver looks, and from how far before a merge two lanes let each other in. */
const LOOK = 190, ZIP = 170;
/** How many metres of road a car needs to steer out from behind something, and a long lorry. */
const berth = (c: Car | null) => (c && c.long > 9 ? 20 : 8);
const Q = spot(), W = spot();

/** A car, lorry or bus on the freeway. It has all that Fleet wants to know of a vehicle. */
export class Car {
  p!: Piece; /** How far along the piece its middle is. */ s = 0; v = 0; a = 0; lane = 0; /** The lane it is just leaving, or -1. */ was = -1;
  /** How far it still is to the right of the middle of its lane, and how fast that changes. */ shift = 0; slide = 0;
  /** Where it goes at the end of the piece, and where it came from, in which lane. */ to: Link | null = null; from: Piece | null = null; row0 = 0; /** The lane it would like to have, or -1, and how long its lamp has been blinking for that. */ ask = -1; asked = 0; think = 0;
  /** Its driver: seconds to the car ahead, how much faster than others, and whether carpool lanes are open to it. */ head = 1.3; keen = 0; pools = false;
  long = 4.6; wide = 1.85; /** Lorries and buses are slow to gather speed and keep to the right. */ heavy = false; /** Which model it is: 0 a car of Fleet, 1 a lorry with a trailer, 2 a bus, 3 a van. */ model = 0; row = 0;
  tick = 0; /** Where it was beside the rider last time: ahead or behind. */ past = 0;
  kind = 0; seed = 0; colour!: THREE.Color; x = 0; y = NaN; z = 0; yaw = 0; pitch = 0; roll = 0; rolled = 0; brake = 0; driver = -1; taxi = 0; dip = 0; lean = 0; steer = 0; blink = 0; readonly who: object = this;
}

export function freewayContact(c: Car, p: Probe, r: number, y: number) {
  if (Math.abs(c.y - y) > (c.model ? 4 : 2) || (p.x - c.x) ** 2 + (p.z - c.z) ** 2 > (c.long / 2 + 3) ** 2) return;
  return movingContact(p, r, c.x, c.z, c.yaw, c.long / 2, c.wide, c.model === 1 ? 'lorry' : c.model === 2 ? 'bus' : c.model ? 'other' : c.kind, y - c.y);
}

export interface Other { x: number; y: number; z: number; yaw: number; v: number; long: number; wide: number }
/** What the stream has to know about the world at this moment. */
export interface Scene {
  x: number; y: number; z: number; yaw: number; v: number; lean?: number; /** Traffic keeps to the left. */ left: boolean;
  /** Up to where there are cars at all, and how many there may be. */ reach: number; most: number;
  /** Whether somebody could see a car appear there. */ seen(x: number, y: number, z: number): boolean;
  /** How fast traffic flows at a place, in m/s, and how many share the road: 1 by day. */ flow(x: number, z: number): number; busy: number;
  /** Who else is on the road, besides the rider: cars from town on a ramp. */ others: Other[];
  /** A car comes to the end of a ramp in town. True if somebody has taken it over. */ leave(c: Car): boolean;
}

/** The box around a road: from x and z to x and z. */
const boxOf = ({ pts, half }: Road) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < pts.length; i += 3) { b[0] = Math.min(b[0], pts[i] - half); b[1] = Math.min(b[1], pts[i + 2] - half); b[2] = Math.max(b[2], pts[i] + half); b[3] = Math.max(b[3], pts[i + 2] + half); } return b; };

/** All cars on all freeways around. */
export class Flow {
  pieces: Piece[] = []; readonly cars: Car[] = []; private free: Car[] = []; private known = new Set<Road>(); private tick = 0; private wait = 0; private near: Piece[] = []; /** Where the rider was a moment ago. */ private was = [NaN, NaN];
  /** Where on the freeway the rider and the cars from town are, on every piece that lies there. half, wide: what they take up; me: the rider. */ private riders: { p: Piece; s: number; off: number; /** How fast they move to the side. */ drift: number; v: number; half: number; wide: number; me: boolean }[] = []; private beside: Piece[] = [];
  /** Up to where there are cars now, and up to where there could be. */ reach = 0; private goal = 0; /** Somebody has sounded the horn at the rider. */ horn = false;
  constructor(/** Gives a new car its looks and manners. */ private make: (c: Car, p: Piece, lane: number) => void, private random = Math.random) {}

  /** Learns the roads around. Whoever drives on one that has been replaced goes on on the new one. */
  learn(roads: Road[], left = false) {
    const mine = roads.filter(flows); if (mine.length === this.known.size && mine.every((r) => this.known.has(r))) return;
    this.pieces = network(mine, left); this.wait = 0; this.beside = []; this.riders = [];
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i], on = this.find(c.x, c.y, c.z, Math.sin(c.yaw), -Math.cos(c.yaw), 3); if (!on) { this.drop(c, i); continue; }
      this.settle(c, on.p, on.s, on.off); this.enlist(c);
    }
    for (const p of this.pieces) p.fresh = p.roads.filter((r) => !this.known.has(r));
    this.known = new Set(mine);
    // Which of them end in town: where a street is close by and just as high. A ramp with one lane does so even if the street is farther away; a large road goes into a tunnel.
    for (const p of this.pieces) { p.starts = p.n < 2 && !p.prev.length; p.stops = p.n < 2 && !p.next.length; }
    const ends = this.pieces.filter((p) => p.n === 2 && p.mph < 45).flatMap((p) => [0, p.x.length - 1].filter((k) => !(k ? p.next : p.prev).length).map((k) => ({ p, k, x: p.x[k], y: p.y[k], z: p.z[k] })));
    for (const r of roads) if (r.rank > 0 && !flows(r)) for (let i = 3, { pts } = r; i < pts.length; i += 3) for (const e of ends) {
      const x = pts[i - 3], y = pts[i - 2], z = pts[i - 1], u = e.x - x, v = e.z - z; if (Math.abs(u) + Math.abs(v) > 300) continue;
      const dx = pts[i] - x, dz = pts[i + 2] - z, t = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(u - dx * t, v - dz * t) < 22 && Math.abs(y + (pts[i + 1] - y) * t - e.y) < 3) { if (e.k) e.p.stops = true; else e.p.starts = true; }
    }
  }
  /** The piece that lies at a place and runs that way. */
  find(x: number, y: number, z: number, dx: number, dz: number, reach: number): { p: Piece; s: number; off: number } | null {
    let best = reach, on: { p: Piece; s: number; off: number } | null = null;
    for (const p of this.pieces) for (let i = 0; i < p.x.length - 1; i++) {
      if (Math.abs(p.x[i] - x) + Math.abs(p.z[i] - z) > 60) continue;
      const ex = p.x[i + 1] - p.x[i], ez = p.z[i + 1] - p.z[i], l = Math.hypot(ex, ez) || 1, t = ((x - p.x[i]) * ex + (z - p.z[i]) * ez) / l;
      if (t < 0 || t > l || (ex * dx + ez * dz) / l < 0.7 || Math.abs((p.high[i] || p.y[i]) - y) > 3) continue;
      const off = ((z - p.z[i]) * ex - (x - p.x[i]) * ez) / l, s = i * p.step + t, from = p.off(0, s), d = Math.max(from - off, off - from - (p.n - 1) * p.wide, 0);
      if (d < best) { best = d; on = { p, s, off }; }
    }
    return on;
  }
  /** Puts a car on a piece, into the lane that is closest to where it is. */
  private settle(c: Car, p: Piece, s: number, off: number, lane = clamp(Math.round((off - p.off(0, s)) / p.wide), 0, p.n - 1)) { c.p = p; c.s = s; c.lane = lane; c.was = -1; c.ask = -1; c.shift = off - p.off(lane, s); c.think = this.random(); this.choose(c); }
  private enlist(c: Car) { const l = c.p.cars; let i = l.length; while (i && l[i - 1].s > c.s) i--; l.splice(i, 0, c); }
  private drop(c: Car, i = this.cars.indexOf(c)) { const l = c.p.cars, k = l.indexOf(c); if (k >= 0) l.splice(k, 1); this.cars[i] = this.cars[this.cars.length - 1]; this.cars.pop(); c.from = null; this.free.push(c); }
  /** A new car, if there is room for it. */
  private add(p: Piece, lane: number, s: number, v: number, bold: boolean, off = p.off(lane, s)): Car | null {
    const c = this.free.pop() ?? new Car(); Object.assign(c, { v, a: 0, slide: 0, brake: 0, dip: 0, pitch: 0, roll: 0, blink: 0, steer: 0, lean: 0, yaw: NaN, y: NaN, past: 0, taxi: 0, row: 0, model: 0, heavy: false, pools: p.kinds[lane] === 'p', asked: 0 });
    // Nor where another road crosses.
    this.make(c, p, lane); p.at(s, off, W); if (p.n > 1 && (c.heavy ? p.tall : p.ends)[lane] < s + 1200) { this.free.push(c); return null; }
    if (!this.room(p, lane, s, v, c.long, bold) || this.cars.some((o) => Math.abs(o.x - W.x) + Math.abs(o.z - W.z) < 8 && Math.abs(o.y - W.y) < 3)) { this.free.push(c); return null; }
    c.head = 1.15 + this.random() * 0.5; c.keen = (this.random() - 0.5) * 2.4; this.settle(c, p, s, off, lane); this.cars.push(c); this.enlist(c); return c;
  }
  /** Somebody comes up a ramp from town. */
  enter(x: number, y: number, z: number, dx: number, dz: number, v: number): Car | null {
    const on = this.find(x, y, z, dx, dz, 3); if (!on) return null;
    const c = this.add(on.p, clamp(Math.round((on.off - on.p.off(0, on.s)) / on.p.wide), 0, on.p.n - 1), on.s, v, true, on.off);
    // The first step on the ramp must be able to stop at the last position in town.
    if (c) Object.assign(c, { x, y, z, yaw: Math.atan2(dx, -dz) });
    return c;
  }

  /** How fast somebody would like to go: the lanes farther from the exits are faster. */
  private wish(c: Car, scene: Scene): number {
    const { p } = c, inner = p.n > 1 ? (scene.left ? c.lane : p.n - 1 - c.lane) / (p.n - 1) : 0, free = p.n < 2 ? (p.mph ? p.mph * 0.447 + 2 : 19) : p.mph ? clamp(p.mph * 0.447 + 1.6, 15, 28.5) : 26.5;
    return Math.max(6, Math.min(c.heavy ? 25.5 : 40, free + inner * 3 - (p.n > 2 ? 1.2 : 0) + c.keen, scene.flow(c.x, c.z) + inner * 1.5 + c.keen * 0.5));
  }
  /** Decides at the beginning of a piece where to go at its end. Most stay on the road, and those who leave are already on that side. */
  private choose(c: Car) {
    const { next, len } = c.p; c.to = next[0] ?? null; if (next.length < 2) return;
    let all = 0, best = -1; const left = len - c.s, open = (l: Link) => this.open(c, l);
    const w = next.map(({ map }, k) => { let d = 9; map.forEach((m, i) => { if (m >= 0) d = Math.min(d, Math.abs(i - c.lane)); }); return !open(next[k]) || (d && left < d * 220) ? 0 : (k ? (c.heavy ? 0.06 : 0.3) : 1) / (d ? 4 * d * d : 1); });
    for (const v of w) all += v; if (!all) { const mine = (l: Link) => l.map[c.lane] >= 0; c.to = next.find((l) => open(l) && mine(l)) ?? (left > 150 ? next.find(open) : null) ?? next.find(mine) ?? next[0]; return; }
    let v = this.random() * all; w.forEach((u, k) => { if (best < 0 && u && (v -= u) <= 0) best = k; }); if (best >= 0) c.to = next[best];
  }

  private open(c: Car, { to }: Link) { return !to.shut && !(c.heavy && to.low); }

  private gap = 0; private lead = 0; /** How much of a gap one keeps on purpose to be able to steer out: behind the rider, and where a lane ends. */ private spare = 0; private soft = 0; private softLead = 0; /** How hard to brake for those who come in from beside, in m/s2. */ private yields = 9;
  /** Looks for whoever is next in a lane, across the ends of pieces too. from: how far the place is from the beginning of the piece. Sets gap (from middle to middle, less both halves) and lead (how fast that one goes); soft and softLead: the same for somebody whom one lets in. */
  private ahead(c: Car | null, p: Piece, lane: number, from: number, index: number, half: number) {
    this.gap = this.soft = LOOK; this.lead = this.softLead = this.spare = 0; this.yields = 9; let base = -from, l = lane, w = c?.was ?? -1, to = c?.to ?? p.next[0];
    for (let hop = 0; hop < 6 && base < LOOK; hop++) {
      const at = -base, { cars } = p; let found = false;
      for (const r of this.riders) if (r.p === p && r.s > at && this.meets(r, p.off(l, r.s) + (c ? this.still(c, r.s + base - half - r.half) : 0), c)) this.take(r.s + base - half - r.half, r.v, r.me ? 2 + berth(c) / 2 : 0);
      for (let i = hop ? 0 : index; i < cars.length; i++) {
        const o = cars[i]; if (o === c || o.s <= at) continue; if (o.s + base > LOOK) break;
        if (o.lane === l || o.was === l) { this.take(o.s + base - half - o.long / 2, o.v); found = true; break; }
        // Still half in the old lane one can touch whoever is ahead there.
        if (c && o.lane === w) { const g = o.s + base - half - o.long / 2; if (p.wide - Math.abs(this.still(c, g)) < (c.wide + o.wide) / 2 + 0.2) this.take(g, o.v); }
        // Lets in whoever blinks to come over, if there is still time to make room.
        const g = o.s + base - half - o.long / 2; if (o.ask === l && !hop && o.asked > 0.4 && g > 1 && g < 55 && g < this.soft) { this.soft = g; this.softLead = o.v; }
      }
      for (const t of p.forks[l]) if (at + t.mine < t.upto) for (const o of t.p.cars) { const g = o.s + t.his - at - t.mine; if (g > 0 && (o.lane === t.l || o.was === t.l)) { if (o.s + t.his < t.upto) { this.take(g - half - o.long / 2, o.v); found = true; } break; } }
      base += p.len; if (p.over[l]) this.take(base - p.over[l] - half, 0, berth(c));
      for (const t of p.merges[l]) if (base + t.mine < t.upto + ZIP) this.zip(c, base + t.mine, half, t);
      if (found) return;
      if (!to) { if (p.stops) this.take(base - half - 2, 0); return; }
      const m = to.map[l]; if (m < 0) { this.take(base - half, 0, berth(c)); return; }
      l = m; w = w < 0 ? -1 : to.map[w]; p = to.to; to = p.next[0];
    }
  }
  /** Whether a car at such a place across the road would touch a rider, now or in the next second. */
  private meets(r: Flow['riders'][number], off: number, c: Car | null) { return Math.abs(off - r.off - clamp(off - r.off, Math.min(0, r.drift), Math.max(0, r.drift))) < (c?.wide ?? 2) / 2 + r.wide; }
  private take(gap: number, v: number, spare = 0) { if (gap - spare < this.gap) { this.gap = gap - spare; this.lead = v; this.spare = spare; } }
  /** How far beside its new lane a car still is when it has gone so many metres on. It needs its time, and nobody can go over steeper than they steer. */
  private still(c: Car, way: number) { const w = Math.max(0, way), a = Math.abs(c.shift), t = (1.15 * w) / Math.max(1, c.v); return Math.sign(c.shift) * Math.max(0, a - (2.4 / berth(c)) * w, a * (1 + t) * Math.exp(-t)); }
  /** Of two lanes that become one, whoever will be there first goes first, and the other falls back in time. mine: how far it still is to where they have become one. */
  private zip(c: Car | null, mine: number, half: number, t: Twin) {
    // Who is slow has a chance too, unless the other one could not brake any more.
    const v = c?.v ?? 20, seed = c?.seed ?? 0, here = mine < t.upto, turn = (d: number, v: number) => (v * v > 6 * d ? -1e3 : 0) + d / (10 + v / 2), when = turn(mine - t.upto, v);
    // The rider goes first wherever they are ahead.
    for (const r of this.riders) if (r.p === t.p && this.meets(r, r.p.off(t.l, r.s), c)) { const his = t.p.len - r.s + t.his; if (his < mine && his < t.upto + ZIP) this.take(mine - his - half - r.half, r.v, r.me ? 2 + berth(c) / 2 : 0); }
    for (const o of t.p.cars) {
      const his = t.p.len - o.s + t.his; if (o === c || (o.lane !== t.l && o.was !== t.l) || his > t.upto + ZIP) continue;
      const there = his < t.upto, then = turn(his - t.upto, o.v), later = here !== there ? there : here ? his < mine || (his === mine && o.seed > seed) : then < when || (then === when && o.seed > seed);
      if (!later) continue;
      const g = mine - his - half - o.long / 2; this.take(there ? g : Math.max(g, mine - t.upto - half), o.v);
      if (!here) this.yields = Math.min(this.yields, Math.max(-2.2, 0.08 * (g - 3 - v * 0.9) + 0.6 * (o.v - v)));
    }
  }
  /** Whether another lane lies on top of this one here. */
  private tight(p: Piece, l: number, s: number, more: number) { return p.forks[l].some((t) => s + t.mine < t.upto + more) || p.merges[l].some((t) => t.p !== p && p.len - s + t.mine < t.upto + more); }
  /** Whether there is room for a car in a lane: ahead of it, and for whoever comes from behind. */
  private room(p: Piece, l: number, s: number, v: number, long: number, bold: boolean): boolean {
    if (this.tight(p, l, s, 6)) return false;
    let i = 0; while (i < p.cars.length && p.cars[i].s <= s) i++;
    this.ahead(null, p, l, s, i, long / 2); if (Math.min(this.gap, this.soft) < 3 + v * (bold ? 0.12 : 0.35) + Math.max(0, v - this.lead) * (bold ? 1 : 2.5)) return false;
    return this.behind(p, l, s, v, long, bold, 90);
  }
  private behind(p: Piece, l: number, s: number, v: number, long: number, bold: boolean, far: number): boolean {
    // Whoever stands there to let somebody in stands close: that has to do, or both would wait for ever.
    const free = (o: Car, d: number) => d - (long + o.long) / 2 > (bold && o.v < 1 ? 1.5 : 3) + o.v * (bold ? 0.12 : 0.35) + Math.max(0, o.v - v) * (bold ? 1.3 : 2.5);
    for (let i = p.cars.length - 1; i >= 0; i--) { const o = p.cars[i]; if (o.s > s || (o.lane !== l && o.was !== l && (o.ask !== l || o.v < 5))) continue; if (s - o.s > far) return true; if (!free(o, s - o.s)) return false; if (o.ask !== l) return true; }
    for (const r of this.riders) if (r.p === p && r.s <= s && s - r.s < long / 2 + 6 && Math.abs(r.off - p.off(l, r.s)) < 2) return false;
    if (s < far) for (const { from, map } of p.prev) for (let k = 0; k < from.n; k++) if (map[k] === l && !this.behind(from, k, s + from.len, v, long, bold, far)) return false;
    return true;
  }
  /** How hard to brake for the one ahead (Treiber's intelligent driver). */
  private follow(c: Car, gap: number, lead: number) { const a = c.heavy ? 0.8 : 1.6, need = 2.6 + Math.max(0, c.v * c.head + (c.v * (c.v - lead)) / (2 * Math.sqrt(a * 2))); return -a * (need / Math.max(0.3, gap)) ** 2; }

  private drive(c: Car, i: number, dt: number, scene: Scene) {
    const { p } = c; let want = this.wish(c, scene);
    // Bends, also those that come, and the end of a ramp in town.
    let q = p, s = c.s, to = c.to;
    for (let d = 0; d <= 120; d += 30) { while (s > q.len && to) { s -= q.len; q = to.to; to = q.next[0]; } const v = q.bend[clamp(Math.round(s / q.step), 0, q.bend.length - 1)]; want = Math.min(want, Math.sqrt(v * v + 3 * d)); s += 30; }
    if (p.stops) want = Math.min(want, Math.sqrt(100 + 3 * Math.max(0, p.len - c.s - 40)));
    this.ahead(c, p, c.lane, c.s, i + 1, c.long / 2);
    const { gap, lead, soft, softLead, yields, spare } = this, best = c.heavy ? 0.8 : 1.6, free = best * (1 - Math.min(4, (c.v / want) ** 4));
    c.a = clamp(free + this.follow(c, gap, lead), -8, best);
    // Behind somebody one lets in it is enough to be a little slower than they are.
    if (soft < LOOK) c.a = Math.min(c.a, c.v < softLead - 1.5 ? 0.3 : Math.max(-1.6, free + this.follow(c, soft, softLead)));
    c.a = Math.min(c.a, yields);
    if (this.riders[0]?.me && gap + spare < 4 && c.v > 4 && lead < c.v - 2) this.horn = true;
    this.steer(c, gap, lead, want, dt, scene, (gap + spare) * Math.max(1, c.v) > (berth(c) - 0.5) * (Math.max(1, c.v) - lead));
  }
  /** Another lane: because this one goes elsewhere or ends, or because it is slow here. */
  private steer(c: Car, gap: number, lead: number, want: number, dt: number, scene: Scene, /** Whether one can get round whoever is ahead. */ round: boolean) {
    const { p } = c, left = p.len - c.s - p.over[c.lane], lost = !!c.to && c.to.map[c.lane] < 0, must = lost || p.into[c.lane] >= 0, ask = (l: number) => { c.ask = l; c.asked = 0; };
    if (c.ask >= 0) {
      c.asked += dt;
      if (c.asked > 0.9 && round && this.room(p, c.ask, c.s, c.v, c.long, (must && left < 400) || c.v < 5)) { c.was = c.lane; c.shift += p.off(c.lane, c.s) - p.off(c.ask, c.s); c.lane = c.ask; c.ask = -1; c.think = must ? 0.6 : 6 + this.random() * 8; }
      else if (c.asked > (lost ? 1e9 : must ? 2 : c.v < 5 ? 15 : 4)) { c.ask = -1; c.think = 4 + this.random() * 4; }
      // Too late: takes the other way then.
      else if (lost && left < 60) { const o = p.next.find((n) => n.map[c.lane] >= 0 && this.open(c, n)); if (o) { c.to = o; c.ask = -1; } }
      return;
    }
    if ((c.think -= dt) > 0 || c.was >= 0) return;
    c.think = 0.5 + this.random() * 0.5;
    if (lost) {
      const { map } = c.to!; let d = 0; for (let k = 1; !d && k < p.n; k++) d = (map[c.lane - k] ?? -1) >= 0 ? -1 : (map[c.lane + k] ?? -1) >= 0 ? 1 : 0;
      if (d) ask(c.lane + d); else c.to = p.next.find((n) => n.map[c.lane] >= 0) ?? c.to;
      return;
    }
    // A lane that leads only to a closed ramp is left in good time.
    const ends = c.heavy ? p.tall : p.ends;
    if (ends[c.lane] < c.s + 1000) for (let k = 1; k < p.n; k++) for (const d of [-k, k]) if ((ends[c.lane + d] ?? 0) > ends[c.lane] + 50 && (!c.to || c.to.map[c.lane + Math.sign(d)] >= 0)) return ask(c.lane + Math.sign(d));
    // Whoever finds no gap goes on to where the lane ends, and there it is one by one.
    if (must) { const l = c.lane + Math.sign(p.into[c.lane] - c.lane); if (left < 300 && left > 30 && this.room(p, l, c.s, c.v, c.long, false)) ask(l); return; }
    if (p.n < 2 || this.tight(p, c.lane, c.s, 30)) return;
    // Those who come from a ramp find room if one moves over in time.
    const polite = left < 420 && p.merges[c.lane].some((t) => t.p.cars.some((o) => t.p.len - o.s + t.his < 260 && (t.p !== p || o.lane === t.l)));
    if (!polite && (lead > want - 3 || gap > 25 + c.v * 2.4)) return;
    for (const d of scene.left ? [1, -1] : [-1, 1]) {
      const l = c.lane + d; if (l < 0 || l >= p.n || (p.kinds[l] === 'p' && !c.pools) || p.into[l] >= 0 || (c.to && c.to.map[l] < 0) || (c.heavy && !c.pools && (scene.left ? l > 1 : l < p.n - 2))) continue;
      this.ahead(null, p, l, c.s, 0, c.long / 2); if (polite ? this.gap < 20 + c.v || this.lead < c.v - 3 : this.gap < gap + 15 || (this.gap < 90 && this.lead < lead + 1.5) || this.soft < 40) continue;
      // Whoever stands behind a rider would wait for ever. The next lane lets them in.
      if (c.v < 5 || this.room(p, l, c.s, c.v, c.long, false)) return ask(l);
    }
  }
  /** False if there is no road any more. */
  private move(c: Car, dt: number): boolean {
    c.v = Math.max(0, c.v + c.a * dt); if (c.v < 0.1 && c.a < 0.05) c.v = 0; const way = c.v * dt; c.s += way; c.rolled = (c.rolled + way) % 1e3;
    // It swings over like a door with a good spring: never past the middle of the lane.
    const k = 1.15; c.slide += (-k * k * c.shift - 2 * k * c.slide) * dt; const most = (c.v * 2.8) / berth(c); c.slide = clamp(c.slide, -most, most); c.shift += c.slide * dt; if (c.was >= 0 && Math.abs(c.shift) < 1) c.was = -1;
    const { p, to, lane, think } = c; if (c.s <= p.len) return true;
    if (!to) return c.s < p.len + 12;
    // Over to the next piece, without a jump to the side.
    const near = to.map.reduce((a, m, i) => (m >= 0 && (a < 0 || Math.abs(i - lane) < Math.abs(a - lane)) ? i : a), -1), q = to.to, was = c.was < 0 ? -1 : to.map[c.was];
    p.at(c.s, p.off(lane, p.len) + c.shift, Q); const s = Math.max(0, (Q.x - q.x[0]) * q.dx[0] + (Q.z - q.z[0]) * q.dz[0]), off = (Q.z - q.z[0]) * q.dx[0] - (Q.x - q.x[0]) * q.dz[0];
    p.cars.splice(p.cars.indexOf(c), 1); this.settle(c, q, Math.min(s, c.s - p.len + 6), off, near < 0 ? 0 : to.map[near]); c.think = think; c.was = was; c.from = p; c.row0 = lane; this.enlist(c);
    return true;
  }

  /** Moves everybody on, and lets cars come and go where nobody sees it. */
  step(dt: number, scene: Scene, floor: (x: number, y: number, z: number) => number) {
    this.tick++; this.horn = false; if (!this.pieces.length) return;
    // Whoever has just arrived from somewhere else finds the road full.
    if (Math.hypot(scene.x - this.was[0], scene.z - this.was[1]) > 60) { while (this.cars.length) this.drop(this.cars[0], 0); for (const p of this.pieces) p.fresh = p.roads; this.wait = 0; this.tick = 1; }
    this.was = [scene.x, scene.z];
    if ((this.wait -= dt) < 0) { this.wait = 1; this.survey(scene); }
    this.reach += this.cars.length ? clamp(this.goal - this.reach, -30 * dt, 60 * dt) : this.goal - this.reach;
    if (this.tick % 15 === 1) this.cover(scene);
    this.meet(scene);
    for (const p of this.pieces) for (let i = 0; i < p.cars.length; i++) {
      const c = p.cars[i], close = Math.abs(c.x - scene.x) + Math.abs(c.z - scene.z) < 260; if (close || (this.tick + i) % 4 === 0) this.drive(c, i, close ? dt : dt * 4, scene);
    }
    for (const p of this.pieces) for (let i = p.cars.length - 1; i >= 0; i--) {
      const c = p.cars[i]; if (!c || c.tick === this.tick) continue; c.tick = this.tick;
      const close = (c.x - scene.x) ** 2 + (c.z - scene.z) ** 2 < (c.long / 2 + 3 + c.v * dt) ** 2;
      const saved = close && Number.isFinite(c.y) ? { ...c } : null;
      if (!this.move(c, dt)) { this.drop(c); continue; }
      this.put(c, dt, scene, floor);
      if (saved) {
        const hit = freewayContact(c, { x: scene.x, z: scene.z, bike: scene }, SHOULDER, scene.y);
        if (hit && hit.depth > 1e-7) {
          const changed = c.p !== p;
          if (changed) c.p.cars.splice(c.p.cars.indexOf(c), 1);
          Object.assign(c, saved, { v: 0, slide: 0, brake: 1 });
          if (changed) this.enlist(c);
        }
      }
    }
    for (const { cars } of this.pieces) for (let i = 1; i < cars.length; i++) { const c = cars[i]; let j = i; while (j && cars[j - 1].s > c.s) { cars[j] = cars[j - 1]; j--; } cars[j] = c; }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i], left = c.p.len - c.s;
      if (Math.hypot(c.x - scene.x, c.z - scene.z) > this.reach + 25 || (c.p.stops && !c.to && left < 55 && (scene.leave(c) || (left < 20 && !scene.seen(c.x, c.y, c.z))))) this.drop(c, i);
    }
  }
  /** How high the road lies at a step of a piece. */
  private high(p: Piece, j: number, floor: (x: number, y: number, z: number) => number) { if (Number.isNaN(p.high[j])) { const o = p.off((p.n - 1) / 2, j * p.step); p.high[j] = floor(p.x[j] - p.dz[j] * o, p.y[j] + 0.8, p.z[j] + p.dx[j] * o); } return p.high[j]; }
  /** Where something is that follows its front axle, so many metres behind it: the way the car has come, back over the last joint too. */
  trail(c: Car, nose: number, behind: number): [number, number, number] {
    let { p } = c, s = c.s + c.long / 2 - nose - behind, off = c.shift - (c.slide * (behind - c.long / 2 + nose)) / Math.max(5, c.v); const l = c.lane; if (s < 0 && c.from) { p = c.from; s += p.len; off += p.off(c.row0, s); } else off += p.off(l, s);
    p.at(s, off, Q); const k = clamp(s / p.step, 0, p.x.length - 1), i = Math.min(p.x.length - 2, Math.floor(k)), a = p.high[i] || p.y[i], b = p.high[i + 1] || p.y[i + 1]; return [Q.x, a + (b - a) * (k - i), Q.z];
  }
  /** Where the car is in the world, and how it sits on the road. */
  private put(c: Car, dt: number, { x, z }: Scene, floor: (x: number, y: number, z: number) => number) {
    const { p, s } = c, off = p.off(c.lane, s) + c.shift, near = Math.abs(c.x - x) + Math.abs(c.z - z) < 130; p.at(s, off, Q); c.x = Q.x; c.z = Q.z;
    const drift = c.v > 1 ? Math.atan((c.slide + ((p.off(c.lane, s + 4) - p.off(c.lane, s - 4)) / 8) * c.v) / c.v) : 0, yaw = Math.atan2(Q.dx, -Q.dz) + drift, turn = Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)), fresh = Number.isNaN(c.yaw) || Math.abs(turn) > 1;
    const by = fresh ? 0 : turn * Math.min(1, dt * 7); c.yaw = fresh ? yaw : c.yaw + by; const spin = c.v > 0.5 ? by / (c.v * dt) : 0; c.steer += (clamp(spin * c.long * 0.58, -0.5, 0.5) - c.steer) * Math.min(1, dt * 6);
    // Far away the height of the road every few metres will do. Beyond its ends, in the mouth of a tunnel, nobody asks how high the hill is.
    const k = clamp(s / p.step, 0, p.x.length - 1), i = Math.min(p.x.length - 2, Math.floor(k)), high = (j: number) => this.high(p, j, floor);
    let y0 = high(i), y1 = high(i + 1), run = p.step; const flat = y0 + (y1 - y0) * (k - i); let y = flat;
    if (near && s > 3 && s < p.len - 3) { const b = c.long * 0.29, sx = Math.sin(c.yaw) * b, sz = -Math.cos(c.yaw) * b, was = Number.isNaN(c.y) ? flat : c.y; y0 = floor(c.x - sx, was + 0.8, c.z - sz); y1 = floor(c.x + sx, was + 0.8, c.z + sz); if (Math.abs(y0 - flat) > 1.5) y0 = flat; if (Math.abs(y1 - flat) > 1.5) y1 = flat; y = (y0 + y1) / 2; run = b * 2; }
    c.y = Math.abs(c.y - y) < 4 ? c.y + clamp(y - c.y, -6 * dt, 6 * dt) : y; const pitch = Math.atan2(clamp(y1 - y0, -run / 2, run / 2), run); c.pitch = fresh ? pitch : c.pitch + (pitch - c.pitch) * Math.min(1, dt * 8);
    c.brake = clamp(c.brake + (c.a < -0.7 || c.v < 0.1 ? 7 : -5) * dt, 0, 1); c.dip += (clamp(-c.a * 0.008, -0.02, 0.05) - c.dip) * Math.min(1, dt * 5); c.lean += (clamp(-spin * c.v * c.v * 0.009, -0.04, 0.04) - c.lean) * Math.min(1, dt * 5);
    c.blink = c.ask >= 0 ? Math.sign(c.ask - c.lane) : c.was >= 0 ? Math.sign(c.lane - c.was) : c.to && p.next[0] !== c.to && p.len - s < 110 && c.to.map[c.lane] >= 0 ? Math.sign(c.lane * 2 + 1 - p.n) : 0;
  }

  /** Once a second: which roads are near, and how far there can be cars so that there are not too many. */
  private survey(scene: Scene) {
    const bins = new Float64Array(12), size = scene.reach / 12, away = new Map<Piece, number>(); this.near = [];
    for (const p of this.pieces) {
      let any = Infinity;
      for (let i = 0; i < p.x.length; i++) { const d = Math.hypot(p.x[i] - scene.x, p.z[i] - scene.z); if (d > scene.reach + 40) continue; any = Math.min(any, d); if (i % 4 === 0 && d < scene.reach) bins[Math.floor(d / size)] += ((p.step * 4 * p.n) / (7 + (Math.min(scene.flow(p.x[i], p.z[i]), 27) * 2.83) / scene.busy)) * (p.n < 2 ? 0.35 : 1); }
      if (any < Infinity) { this.near.push(p); away.set(p, any); }
    }
    // The closest roads get their cars first.
    this.near.sort((a, b) => away.get(a)! - away.get(b)!);
    let all = 0, k = 0; while (k < 12 && all + bins[k] < scene.most) all += bins[k++]; this.goal = Math.max(size * 3, k * size);
    this.beside = this.near.filter((p) => p.x.some((x, i) => Math.abs(x - scene.x) + Math.abs(p.z[i] - scene.z) < (p.starts || p.stops ? 300 : 90)));
  }
  /** Cars come from beyond the edge of what one can see, from ramps and out of tunnels. */
  private cover(scene: Scene) {
    const R = this.reach, room = () => this.cars.length < scene.most * 1.15;
    for (const p of this.near) {
      const m = p.x.length - 1, out = (k: number) => Math.hypot(p.x[k] - scene.x, p.z[k] - scene.z) > R; let i = 0, j = m; while (i <= m && out(i)) i++; while (j > i && out(j)) j--; if (i > m) continue;
      const start = p.fresh.length > 0, fresh = p.fresh.length === p.roads.length ? null : p.fresh.map(boxOf), source = !i && !p.prev.length, mouth = source && !p.starts, a = mouth ? -10 : i * p.step, b = j * p.step; if (p.shut || (!i && !source && !start && j === m)) continue; if (room()) p.fresh = [];
      for (let l = 0; l < p.n && room(); l++) {
        // The one farthest behind, and the one farthest ahead.
        let back = Infinity, front = -Infinity, first = 0, last = 0; for (const c of p.cars) if ((c.lane === l || c.was === l) && c.s > a - 40 && c.s < b + 40) { if (c.s < back) { back = c.s; first = c.seed; } if (c.s > front) { front = c.s; last = c.seed; } }
        const lone = p.kinds[l] === 'p' ? 1.7 : p.n < 2 ? 3.2 : p.n < 3 ? 2 : 1;
        // How much room it leaves belongs to each car. Were it thrown anew each time, the shortest throw would win.
        const some = (seed: number) => (5 + (this.pace(p, scene, a) * (1.7 + 3.4 * ((seed * 91.7) % 1) ** 2)) / scene.busy) * lone;
        const put = (s: number): Car | null => { p.at(s, p.off(l, s), W); const d = Math.hypot(W.x - scene.x, W.z - scene.z); return d > 13 && ((start && (!fresh || fresh.some((b) => W.x > b[0] && W.z > b[1] && W.x < b[2] && W.z < b[3]))) || d > R - 70 || (mouth && s < 0) || (d > 60 && !scene.seen(W.x, W.y, W.z))) ? this.add(p, l, s, this.pace(p, scene, s) * 0.96, false) : null; };
        if (start) { for (let s = b - this.random() * 40; s >= a && room(); s -= some(this.random())) put(s); continue; }
        if (back === Infinity) { if (i || source) { this.ahead(null, p, l, a, 0, 2.3); if (this.gap > Math.min(LOOK - 5, some(0.005))) put(a + (mouth ? 0 : this.random() * 5)); } continue; }
        if (i || source) for (let go = 0, s = back - some(first); s > a && go < 9 && room(); go++) { const c = put(mouth ? a : s); if (!c) break; s -= some(c.seed); }
        if (j < m) for (let go = 0, s = front + some(last) * 1.7; s < b && go < 9 && room(); go++) { const c = put(s); if (!c) break; s += some(c.seed); }
      }
    }
  }
  private pace(p: Piece, scene: Scene, s: number) { const i = clamp(Math.round(s / p.step), 0, p.x.length - 1); return Math.min(scene.flow(p.x[i], p.z[i]), p.bend[i], p.n < 2 ? 18 : p.mph ? p.mph * 0.447 : 26); }
  /** Finds the rider on the road, and the cars from town. */
  private meet(scene: Scene) {
    this.riders.length = 0; const find = (o: { x: number; y: number; z: number; yaw: number; v: number }, half: number, wide: number, me: boolean) => {
      for (const p of this.beside) for (let i = 0; i < p.x.length - 1; i++) {
        if (Math.abs(p.x[i] - o.x) + Math.abs(p.z[i] - o.z) > 50) continue;
        const ex = p.x[i + 1] - p.x[i], ez = p.z[i + 1] - p.z[i], l = Math.hypot(ex, ez) || 1, t = ((o.x - p.x[i]) * ex + (o.z - p.z[i]) * ez) / l; if (t < 0 || t >= l) continue;
        const off = ((o.z - p.z[i]) * ex - (o.x - p.x[i]) * ez) / l; if (Math.abs(off) > 30 || Math.abs((p.high[i] || p.y[i]) - o.y) > 2.5) continue;
        this.riders.push({ p, s: i * p.step + t, off, drift: clamp(((-Math.cos(o.yaw) * ex - Math.sin(o.yaw) * ez) / l) * Math.abs(o.v), -3, 3), v: Math.max(0, ((Math.sin(o.yaw) * ex - Math.cos(o.yaw) * ez) / l) * Math.abs(o.v)), half, wide, me });
      }
    };
    find(scene, 1, 0.85, true); for (const o of scene.others) find(o, o.long / 2, o.wide / 2 + 0.3, false);
  }
}
