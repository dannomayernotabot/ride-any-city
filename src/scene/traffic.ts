import { beams, bridge } from './lamps';
import * as THREE from 'three';
import { movingContact, type Probe, SHOULDER } from '../shared/cars';
import { clamp, smooth } from '../shared/geo';
import type { Road } from '../shared/types';
import { type Fleet, KINDS, kindOf, paintOf, trafficIn } from './cars';
import type { Other } from './flow';
import { flows } from './rush';
import type { Eye } from './many';
import { Act, type Crowd, dress, type Dress } from './people';
import type { Props } from './props';
import { type Path, type Streets, turnTo, yawTo } from './streets';
import { type Make, MAKES, seattle, type Sort, type Transit } from './transit';
import type { Wake } from './wake';
import { TWO, type Wheels } from './wheels';

/** A bend from one street into the next: its points, and how far along it each lies. */
interface Curve { was: Path; x: number[]; z: number[]; s: number[]; len: number; to: Path; dir: number; off: number; from: number; turn: number }
/** x, z: the middle of the vehicle. fx, fz: its front axle, which follows the lane; rx, rz: the rear axle, which is dragged along. */
interface Car { on: Path | null; s: number; dir: number; off: number; curve: Curve | null; bend: number; next: Curve | null; asked: boolean; x: number; y: number; z: number; fx: number; fz: number; rx: number; rz: number; yaw: number; v: number; want: number; seed: number; kind: number; taxi: number; /** How far its wheels have rolled, how it steers, brakes, and how the body leans on its springs. */ rolled: number; steer: number; brake: number; dip: number; lean: number; dipV: number; leanV: number; pitch: number; roll: number; stuck: number; stop: number; blink: number;
  /** What it is besides a car: a bus or van of src/scene/coach.ts, or somebody on two wheels. */ sort: 'car' | 'bike' | 'scooter' | Sort; make: Make | null; /** Which of its sort it is: there are only so many. */ slot: number; front: number; wide: number; /** From nose to tail. */ len: number; /** Half of what lies between the axles. */ base: number;
  /** What it takes up, piece by piece: the middle, the direction and half the length. */ parts: number[]; trail: Trail | null; /** Its line, or -1. */ line: number; row: number; /** It has just turned onto a ramp, and the stream may take it over. */ joins: boolean; /** How long it still stands at a stop, and where it stood last. */ rest: number; served: [number, number]; act: Act; dress: Dress | null; colour: THREE.Color }
const LOOK = 60;
/** The stream on the freeways, see stream.ts: its cars on the ramps close by, and how it takes over a car from town. */
export interface Freeway { near: Other[]; enter(c: Car, colour: THREE.Color): boolean }
/** So many cars can come down from the freeways besides those that belong to the town. */
const DOWN = 1000;

/** Where the leading axle has been, every half a metre, so that all that follows goes the same way. */
class Trail {
  private p: number[] = []; private x = 0; private y = 0; private z = 0;
  constructor(private long: number) {}
  copy() { const t = Object.assign(new Trail(this.long), this); t.p = this.p.slice(); return t; }
  add(x: number, y: number, z: number) { const n = this.p.length; this.x = x; this.y = y; this.z = z; if (!n || Math.hypot(x - this.p[n - 3], z - this.p[n - 1]) >= 0.5) { this.p.push(x, y, z); if (n > (this.long * 2 + 200) * 3) this.p.splice(0, 300); } }
  at(behind: number): [number, number, number] {
    let x = this.x, y = this.y, z = this.z, left = behind;
    for (let i = this.p.length - 3; i >= 0; i -= 3) { const l = Math.hypot(this.p[i] - x, this.p[i + 2] - z); if (l >= left && l > 0) { const t = left / l; return [x + (this.p[i] - x) * t, y + (this.p[i + 1] - y) * t, z + (this.p[i + 2] - z) * t]; } left -= l; x = this.p[i]; y = this.p[i + 1]; z = this.p[i + 2]; }
    return [x, y, z];
  }
}

/** Cars that drive. They only exist near the rider and start again somewhere else when left behind. */
export class Traffic {
  private all: Car[] = []; private tick = 0; room = 0; honk = 0; private coats: THREE.Color[];
  /** How many of each sort there should be, from what the streets around are like. */ private quota: Partial<Record<Car['sort'], number>> = {}; private grown = false; private time = 0;
  freeway: Freeway | null = null;
  constructor(private streets: Streets, private props: Props, private fleet: Fleet, private eye: Eye, most: number, private transit: Transit, private wheels: Wheels, private crowd: Crowd, private wake: Wake, private chill: number) {
    const { region, origin } = streets.world; trafficIn(region.street.taxis, region.cc, seattle(origin) ? 'WASHINGTON' : ''); this.coats = region.street.taxis.map((t) => new THREE.Color(t.body));
    for (let i = 0; i < most; i++) this.all.push(this.blank(i, 'car', i));
    for (let i = 0; i < 20; i++) this.all.push(this.blank(300 + i, 'car', DOWN + i));
    for (let i = 0; i < 12; i++) this.all.push(this.blank(i, i % 4 === 3 ? 'scooter' : 'bike', i >> (i % 4 === 3 ? 2 : 0)));
  }
  private blank(i: number, sort: Car['sort'], slot: number): Car {
    const seed = (i * 0.6180339 + 0.137) % 1, make = sort in MAKES ? MAKES[sort as Sort] : null, kind = kindOf(this.streets.world.region.cc, seed), two = sort === 'bike' || sort === 'scooter';
    const c: Car = { on: null, s: 0, dir: 1, off: 0, curve: null, bend: 0, next: null, asked: false, x: 0, y: 0, z: 0, fx: 0, fz: 0, rx: 0, rz: 0, yaw: 0, v: 0, want: 0, seed, kind, taxi: 0, rolled: 0, steer: 0, brake: 0, dip: 0, lean: 0, dipV: 0, leanV: 0, pitch: 0, roll: 0, stuck: 0, stop: 0, blink: 0,
      sort, make, slot, front: 1, wide: 1, len: 2, base: 1, parts: [], trail: null, line: -1, row: 0, joins: false, rest: 0, served: [1e9, 0], act: new Act(seed), dress: null, colour: new THREE.Color(make ? make.colours[Math.floor(seed * 89) % make.colours.length] : 0xffffff) };
    if (make) { c.wide = make.wide; c.len = make.long; c.front = make.nose; c.base = make.base / 2; } else if (two) { c.wide = 0.62; c.len = 1.8; c.front = 0.95; c.base = 0.54; } else this.fit(c);
    return c;
  }
  private fit(c: Car) { const { long, wide } = KINDS[c.kind]; c.wide = wide; c.len = long; c.front = long / 2; c.base = long * 0.29; }
  forget(alive: (p: Path) => Path | null) { for (const c of this.all) if (c.on) { c.on = alive(c.on); c.asked = false; c.next = null; if (c.curve) { const to = alive(c.curve.to); if (to) c.curve.to = to; else c.on = null; } } }
  /** A lone road through the desert is no place for a traffic jam. */
  count() {
    const { transit, streets } = this, q = this.quota, busy = streets.bustle(this.eye.at.x, this.eye.at.z), sum = (ok: (p: Path) => boolean) => streets.close.reduce((a, p) => a + (ok(p) ? p.len : 0), 0), side = sum((p) => p.road.rank > 1 && p.road.rank < 6 && p.road.half < 8);
    q.bike = Math.min(9, side / 420); q.scooter = busy > 3 ? Math.min(3, side / 900) : 0;
    if (transit.lines.length && transit.coaches) {
      // The buses come with their lines, which are loaded a little later.
      if (!this.grown) { this.grown = true; let i = 100; for (const [sort, n] of Object.entries({ trolley: 5, rapid: 2, hybrid: 3, short: 2, tram: 2, train: 1, van: 3, parcel: 2, garbage: 1 }) as [Sort, number][]) for (let k = 0; k < n; k++) this.all.push(this.blank(i++, sort, k)); }
      const on = (kind: string) => sum((p) => transit.on(p).some((o) => transit.lines[o.line].kind === kind)), big = sum((p) => p.road.rank > 2 && p.road.rank < 6);
      q.trolley = on('trolley') / 260; q.rapid = on('rapid') / 420; q.tram = on('tram') / 420; q.train = on('train') > 80 ? 1 : 0; q.hybrid = big / 700 - 0.3; q.short = big / 900 - 0.5; q.van = side / 900; q.parcel = side / 1500; q.garbage = side / 2200;
    }
    this.room = this.streets.close.reduce((a, p) => a + (flows(p.road) ? 0 : p.road.rank > 2 ? p.len / 38 : p.road.rank ? p.len / 110 : 0), 0);
  }
  /** Which lane it keeps to: buses drive at the kerb, trams on their rails, and those on two wheels to the side of the cars. */
  private place(c: Car, r: Road, dir: number, pick?: number): number {
    if (r.pass) {
      const side = +(dir * (this.streets.world.region.left ? -1 : 1) > 0);
      if (r.bike?.[side] && (c.sort === 'bike' || c.sort === 'scooter')) return r.bike[side];
      return r.pass[side];
    }
    if (r.count) return this.lane(r, dir, pick);
    if (c.make) return this.transit.place(r, dir, c.sort as Sort);
    if (c.sort === 'car') return this.lane(r, dir, pick);
    const side = this.streets.world.region.left ? -1 : 1; return (r.oneway ? 1 : dir) * side * Math.max(r.half * 0.4, r.half - (r.half > 5.8 ? 1.1 : r.half > 4.3 ? 2.75 : 1));
  }
  /** The lane for this direction: how far from the middle of the road. wide: for turning, from the side it comes from. */
  private lane(r: Road, dir: number, pick = Math.random()): number {
    const side = this.streets.world.region.left ? -1 : 1, { lanes } = r;
    if (lanes) { // The lanes as they are painted, without the one for turning in the middle.
      const back = r.oneway ? 0 : side > 0 ? lanes.back : lanes.n - lanes.back, mine = Array.from({ length: lanes.n }, (_, i) => i).filter((i) => i >= back === (side > 0 ? dir > 0 : dir < 0) && lanes.kinds[i] !== 'c');
      if (mine.length) return lanes.first[lanes.first.length >> 1] + (mine[Math.min(mine.length - 1, Math.floor(pick * mine.length))] + 0.5) * lanes.wide;
    }
    if (r.oneway) {
      const n = r.count ?? Math.max(1, Math.round((r.half * 2) / 3.4)), i = Math.min(n - 1, Math.floor(pick * n));
      const edge = r.count ? Math.min(r.half - .25, n * 1.8) : r.half;
      return -edge + ((i + 0.5) * edge * 2) / n;
    }
    return dir * side * (r.half > 5.8 && pick < 0.5 ? r.half * 0.72 : r.half > 5.8 || r.rank > 4 ? Math.min(r.half * 0.45, 2) : Math.min(r.half * 0.45, Math.max(0.95, r.half - 3.15)));
  }
  private spawn(c: Car, x: number, z: number, near: number, far: number, bustle: (x: number, z: number) => number) {
    const { streets, transit } = this, { region } = streets.world, bound = c.sort === 'trolley' || c.sort === 'rapid' || c.sort === 'tram' || c.sort === 'train', two = c.sort === 'bike' || c.sort === 'scooter', long = c.sort === 'car' ? KINDS[c.kind].long : c.len;
    const all = bound ? streets.close.filter((p) => transit.on(p).some((o) => transit.lines[o.line].kind === c.sort)) : streets.close;
    if (two && !this.crowd.cast.length) return;
    for (let go = 0; go < 6 && all.length; go++) {
      const p = all[Math.floor(Math.random() * all.length)], r = p.road;
      if (flows(r) || (!bound && (r.rank < 2 || r.half < 2.4 || (two ? r.rank > 5 : r.rank < 3 && Math.random() < (c.sort === 'garbage' ? 0 : 0.55)) || (long > 6 && c.sort !== 'garbage' && (r.rank < 3 || r.half < 4)) || (long > 10 && r.rank > 5) || p.len < Math.min(long, 14) + 4))) continue;
      const s = Math.min(p.len - 3, long / 2 + Math.random() * Math.max(0, p.len - long)), lines = bound ? transit.on(p).filter((o) => transit.lines[o.line].kind === c.sort) : [], line = lines[Math.floor(Math.random() * lines.length)], dir = line ? line.dir : r.oneway ? 1 : Math.random() < 0.5 ? 1 : -1, off = this.place(c, r, dir), q = streets.at(p, s, off), d = Math.hypot(q.x - x, q.z - z);
      if (streets.world.shut?.(q.x, q.z)) continue;
      if (d < Math.max(near, c.make ? c.len + 3 : 0) || d > far || this.all.some((o) => { if (o === c || !o.on) return false; for (let k = 0; k < o.parts.length; k += 4) if (Math.hypot(o.parts[k] - q.x, o.parts[k + 1] - q.z) < 3 + o.parts[k + 3] + long / (c.make ? 1.3 : 2)) return Math.abs(o.y - q.y) < 4; return false; })) continue;
      const dx = q.dx * dir, dz = q.dz * dir, base = c.base;
      Object.assign(c, { on: p, s, dir, off, curve: null, next: null, asked: false, x: q.x, y: q.y, z: q.z, fx: q.x + dx * base, fz: q.z + dz * base, rx: q.x - dx * base, rz: q.z - dz * base, yaw: yawTo(dx, dz), want: two ? 4.2 + Math.random() * 2.4 : c.make ? c.make.wants : r.lanes?.mph ? r.lanes.mph * 0.44 + Math.random() * 2 - 1 : r.rank > 5 ? 24 : 7 + r.rank * 1.5 + Math.random() * 2.5, stuck: 0, stop: 0, blink: 0, dip: 0, lean: 0, dipV: 0, leanV: 0, steer: 0, rest: 0, served: [1e9, 0], parts: [q.x, q.z, yawTo(dx, dz), long / 2] });
      c.s += base * dir; c.v = c.want * 0.6;
      if (c.make) {
        // It has come along here: that is how the parts behind the first axle know where to be.
        c.trail = new Trail(c.len); for (let k = Math.ceil(c.len * 2) + 8; k >= 0; k--) { const w = c.s - (k / 2) * dir, e = clamp(w, 0, p.len), t = streets.at(p, e, off), more = Math.abs(w - e); const X = t.x - dx * more, Z = t.z - dz * more; c.trail.add(X, streets.world.floor(X, Z, t.y + 0.8).y, Z); }
        c.line = line ? line.line : -1; c.row = transit.sign(c.line); c.colour.set(c.make.colours[(c.sort === 'tram' ? c.slot + (c.line % 2) : Math.floor(Math.random() * 9)) % c.make.colours.length]);
      } else if (two) { const who = Math.floor(Math.random() * this.crowd.cast.length), one = this.crowd.cast[who]; c.dress = dress(Math.random(), one, who, this.chill, true, one.wild || Math.random() < 0.15 ? [] : ['helmet']); c.colour.set(c.sort === 'scooter' ? 0x86b81f : BIKES[Math.floor(Math.random() * BIKES.length)]); }
      if (c.sort !== 'car') return;
      // Some are taxis: many where most is going on, hardly any between quiet homes.
      const { taxis, taxi } = region.street, was = c.taxi; c.taxi = 0;
      if (Math.random() < taxi * (r.rank > 2 ? 1 : 0.6) * (0.12 + 1.15 * smooth(1, 26, bustle(q.x, q.z)))) { const i = Math.floor(Math.random() * taxis.length); c.taxi = i + 1; c.kind = taxis[i].tall || c.seed < 0.3 ? 1 : 0; } else if (was) c.kind = kindOf(region.cc, c.seed);
      this.fit(c); return;
    }
  }
  /** Chooses where to go at the end of the street, and draws the bend that leads there. */
  private plan(c: Car): Curve | null {
    const p = c.on!, long = c.make ? 6.5 : c.len, { shut } = this.streets.world, open = (n: { p: Path; dir: number }) => { const l = Math.min(20, n.p.len / 2), q = this.streets.at(n.p, n.dir > 0 ? l : n.p.len - l, 0); return !shut!(q.x, q.z); }, all = shut ? this.streets.next(p, c.dir).filter(open) : this.streets.next(p, c.dir), along = c.line < 0 ? [] : all.filter((n) => this.transit.leads(c.line, n.dir, n.p)); let best = 1.9, to: { p: Path; dir: number; turn: number } | null = null;
    if ((c.sort === 'tram' || c.sort === 'train') && !along.length) return null;
    if (c.line >= 0) { if (along.length) c.row = c.line; else c.row = this.transit.sign(-2); }
    for (const n of along.length ? along : all) { const r = n.p.road; if (r.rank < 2 || (r.oneway && n.dir < 0) || (c.sort !== 'car' && flows(r)) || (long > 6 && r.half < 3.6 && r.rank < 3 && !along.length)) continue; const cost = Math.abs(n.turn) + Math.random() * 0.9 + (r.rank < 3 ? 0.35 : 0); if (cost < best) { best = cost; to = n; } }
    if (!to) return null;
    const sharp = Math.abs(to.turn), r = to.p.road, straight = sharp < 0.35, same = straight && !r.pass && !p.road.pass && c.sort === 'car' && p.road.oneway === r.oneway && Math.abs(p.road.half - r.half) < 1.2 ? Math.abs(c.off) * Math.sign(this.lane(r, to.dir)) : null;
    // Whoever turns to the side of the kerb comes out at the kerb.
    const off = straight && r.count && r.count === p.road.count ? c.off : same !== null && !r.oneway ? same : this.place(c, r, to.dir, straight ? 0.3 + Math.random() * 0.4 : r.oneway ? ((to.turn > 0 ? 1 : 0) ? 0.95 : 0.05) : 0.2), cut = Math.min(straight ? 5 : 3 + r.half + long * 0.25, p.len * 0.45), into = Math.min(straight ? 5 : 3 + p.road.half + long * 0.25, to.p.len * 0.45);
    const from = c.dir > 0 ? p.len - cut : cut, start = to.dir > 0 ? into : to.p.len - into, A = this.streets.at(p, from, c.off), B = this.streets.at(to.p, start, off), k = Math.hypot(B.x - A.x, B.z - A.z) * 0.42, curve: Curve = { was: p, x: [], z: [], s: [0], len: 0, to: to.p, dir: to.dir, off, from, turn: to.turn };
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t; curve.x.push(A.x * a + (A.x + A.dx * c.dir * k) * b + (B.x - B.dx * to.dir * k) * d + B.x * e); curve.z.push(A.z * a + (A.z + A.dz * c.dir * k) * b + (B.z - B.dz * to.dir * k) * d + B.z * e);
      if (i) curve.s.push((curve.len += Math.hypot(curve.x[i] - curve.x[i - 1], curve.z[i] - curve.z[i - 1])));
    }
    return curve;
  }
  /** Moves the front axle on along its lane. */
  private roll(c: Car, way: number): boolean {
    if (c.curve) {
      const k = c.curve; c.bend += way;
      if (c.bend < k.len) { let i = 1; while (i < 12 && k.s[i] < c.bend) i++; const t = (c.bend - k.s[i - 1]) / (k.s[i] - k.s[i - 1] || 1); c.fx = k.x[i - 1] + (k.x[i] - k.x[i - 1]) * t; c.fz = k.z[i - 1] + (k.z[i] - k.z[i - 1]) * t; return true; }
      c.on = k.to; c.dir = k.dir; c.off = k.off; const e = this.nearest(k.to, k.x[12], k.z[12]); c.s = e + (c.bend - k.len) * c.dir; c.curve = null; c.next = null; c.asked = false; c.joins = flows(k.to.road) && !flows(k.was.road); if (c.sort === 'car' && k.to.road.lanes?.mph) c.want = k.to.road.lanes.mph * 0.44;
    } else c.s += way * c.dir;
    const p = c.on!, left = c.dir > 0 ? p.len - c.s : c.s;
    if (!c.asked && left < Math.max(LOOK * 0.8, 0)) { c.asked = true; c.next = this.plan(c); }
    if (c.next && (c.dir > 0 ? c.s >= c.next.from : c.s <= c.next.from)) { c.bend = Math.abs(c.s - c.next.from); c.curve = c.next; c.next = null; return this.roll(c, 0); }
    if (left < 0) return false;
    const q = this.streets.at(p, c.s, c.off); c.fx = q.x; c.fz = q.z; return true;
  }
  private nearest(p: Path, x: number, z: number): number {
    const a = p.road.pts; let best = 1e9, at = 0;
    for (let i = 3; i < a.length; i += 3) { const l = p.s[i / 3] - p.s[i / 3 - 1] || 1, dx = (a[i] - a[i - 3]) / l, dz = (a[i + 2] - a[i - 1]) / l, t = clamp((x - a[i - 3]) * dx + (z - a[i - 1]) * dz, 0, l), d = Math.hypot(a[i - 3] + dx * t - x, a[i - 1] + dz * t - z); if (d < best) { best = d; at = p.s[i / 3 - 1] + t; } }
    return at;
  }
  private touch(c: Car, p: Probe, r: number, y: number, push: boolean) {
    let hit = 0;
    if (Math.abs(c.y - y) > (c.make ? 4 : 2)) return 0;
    for (let k = 0; k < c.parts.length; k += 4) {
      const x = c.parts[k], z = c.parts[k + 1], half = c.parts[k + 3];
      if ((p.x - x) ** 2 + (p.z - z) ** 2 > (half + 3) ** 2) continue;
      const bus = c.sort === 'short' || c.sort === 'rapid' || c.sort === 'trolley' || c.sort === 'hybrid';
      const model = c.sort === 'car' ? c.kind : c.sort === 'garbage' || c.sort === 'van' ? c.sort : bus ? k ? 'joint' : 'bus' : 'other';
      const h = movingContact(p, r, x, z, c.parts[k + 2], half, c.wide, model, y - c.y);
      if (!h) continue;
      if (push) { p.x += h.x * h.depth; p.z += h.z * h.depth; }
      hit = Math.max(hit, h.depth);
    }
    return hit;
  }
  /** Keeps a point out of moving cars. */
  push(p: Probe, r: number, y: number): number {
    let hit = 0;
    for (const c of this.all) if (c.on) hit = Math.max(hit, this.touch(c, p, r, y, true));
    return hit;
  }
  /** walkers: tells of everybody who is on the roadway. */
  update(dt: number, me: { x: number; y: number; z: number; yaw: number; v: number }, walkers: (fn: (x: number, z: number) => void) => void) {
    const { streets, props } = this, { world } = streets, left = world.region.left;
    this.tick++; this.time += dt; this.honk = Math.max(0, this.honk - dt); if (!this.fleet.ready || dt <= 0) { this.show(); return; }
    this.fleet.moving.length = 0;
    const feet: number[] = []; walkers((x, z) => feet.push(x, z));
    this.all.forEach((c, i) => {
      // Whoever has come down from a freeway goes as soon as nobody looks, so that the next one has room.
      if (c.slot >= DOWN && c.on && !flows(c.on.road) && !c.joins && Math.hypot(c.x - me.x, c.z - me.z) > 70 && !this.eye.in(c.x, c.y, c.z, 6)) c.on = null;
      if (!c.on || Math.hypot(c.x - me.x, c.z - me.z) > (c.make ? 280 : 250)) { c.on = null; if (c.slot < (c.sort === 'car' ? this.room : this.quota[c.sort] ?? 0) && (this.tick + i) % 9 === 0) this.spawn(c, me.x, me.z, this.tick < 200 ? 25 : 95, 215, (x, z) => streets.bustle(x, z)); if (!c.on) return; }
      const { wide, base, front } = c, long = c.make ? 11 : c.len, sx = Math.sin(c.yaw), sz = -Math.cos(c.yaw);
      // What is ahead, and how fast it goes: another car, the rider, somebody on foot, a red light.
      let gap = 200, lead = 0;
      const swing = clamp(c.steer, -0.6, 0.6), ahead = (x: number, z: number, half: number, long_: number, v: number) => { const dx = x - c.x, dz = z - c.z, a = dx * sx + dz * sz; if (a <= 0 || a > LOOK) return; const b = -dx * sz + dz * sx - (swing * a * a) / (6 * base + a), g = a - front - long_; if (Math.abs(b) < half && g < gap) { gap = Math.max(0.01, g); lead = v; } };
      for (const o of this.all) if (o !== c && o.on && Math.abs(o.y - c.y) < 3) for (let j = 0; j < o.parts.length; j += 4) { const k = Math.cos(o.parts[j + 2] - c.yaw), half = o.parts[j + 3]; if (k < -0.6 && !c.curve) continue; ahead(o.parts[j], o.parts[j + 1], Math.abs(k) > 0.7 ? 0.25 + (o.wide + wide) / 2 : wide / 2 + 0.6 + half * Math.sqrt(1 - k * k), Math.abs(k) * half + Math.sqrt(1 - k * k) * 0.9, Math.max(0, k) * o.v); }
      for (const o of this.freeway?.near ?? []) if (Math.abs(o.y - c.y) < 3) { const k = Math.cos(o.yaw - c.yaw); if (k > 0.5) ahead(o.x, o.z, 0.25 + (o.wide + wide) / 2, o.long / 2, k * o.v); }
      if (Math.abs(me.y - c.y) < 3) { const was = gap; ahead(me.x, me.z, wide / 2 + 0.75, 1.1, Math.max(0, Math.cos(me.yaw - c.yaw)) * Math.abs(me.v)); if (gap < was && gap < 3 && c.v > 3 && !this.honk) this.honk = 6; }
      for (let k = 0; k < feet.length; k += 2) ahead(feet[k], feet[k + 1], wide / 2 + 1.3, 2.2, 0);
      if ((this.tick + i) % 4 === 0) { c.stop = 0; if (!c.curve && c.sort !== 'train') props.signalsNear(c.x, c.z, 60, (x, z, yaw, back) => { const dx = x - c.x, dz = z - c.z, a = dx * sx + dz * sz, stop = a - back - 0.6 - front; if (Math.cos(yaw - c.yaw) < -0.8 && Math.abs(dx * sz - dz * sx) < 11 && stop > -2.5 && stop < 45 && !props.go(c.yaw) && (stop > (c.v * c.v) / 9 || c.v < 1)) c.stop = Math.max(0.05, stop); }); }
      if (c.make && c.line >= 0) { // At a stop it pulls up with its front door beside the sign, and lets people on.
        if (c.rest > 0) { c.rest -= dt; gap = 0.02; lead = 0; }
        else for (const o of this.transit.here) { const dx = o.x - c.x, dz = o.z - c.z, a = dx * sx + dz * sz, b = -dx * sz + dz * sx, to = a - front + 0.9; if (Math.hypot(o.x - c.served[0], o.z - c.served[1]) < 45 || b < 0.5 || b > (c.sort === 'train' ? 14 : 6.5) || to < -1.2 || to > 45 || c.curve) continue; if (to < gap) { gap = Math.max(0.01, to + 1.6); lead = 0; } if (c.v < 0.25 && to < 1.4) { c.rest = 9 + Math.random() * 7; c.served = [o.x, o.z]; } }
      }
      if (c.stop && c.stop < gap) { gap = c.stop; lead = 0; }
      if (c.stop) c.stop = Math.max(0.05, c.stop - c.v * dt);
      // How fast it may go through the bend that comes.
      let want = c.want; const bend = c.curve ?? c.next, sharp = bend ? Math.abs(bend.turn) : 0;
      if (bend && sharp > 0.3) { const slow = Math.max(3.4, 9 - sharp * 3.6), to = c.curve ? 0 : Math.abs(c.next!.from - c.s); want = Math.min(want, Math.sqrt(slow * slow + 2 * 1.5 * to)); }
      if (!c.next && !c.curve && c.asked) { const to = c.dir > 0 ? c.on.len - c.s : c.s; want = Math.min(want, Math.sqrt(2 * 2 * Math.max(0, to))); }
      // The driver keeps a distance of two metres and a second and a half, and brakes softly (Treiber's intelligent driver).
      const heavy = long > 6 ? 0.6 : c.dress ? 0.45 : 1, need = 1.9 + Math.max(0, c.v * 1.35 + (c.v * (c.v - lead)) / (2 * Math.sqrt(1.7 * heavy * 2.2))), a = clamp(1.7 * heavy * (1 - (c.v / Math.max(0.1, want)) ** 4 - (need / Math.max(0.1, gap)) ** 2), -8, 2.2), was = c.v;
      c.v = Math.max(0, c.v + a * dt); if (c.v < 0.12 && a < 0.05) c.v = 0;
      const force = (c.v - was) / dt; c.brake = clamp(c.brake + (force < -0.55 || c.v < 0.1 ? 7 : -5) * dt, 0, 1);
      // Even full braking can be too late. Try the step first, including
      // the swing of the tail in a turn, before letting it move the rider.
      const near = c.v > 0 && Math.abs(c.y - me.y) <= 4 && (c.x - me.x) ** 2 + (c.z - me.z) ** 2 < ((c.make ? c.len : front) + 3 + c.v * dt) ** 2;
      const saved = near ? { ...c, parts: c.parts.slice(), trail: c.trail?.copy() ?? null } : null;
      if (!this.roll(c, c.v * dt)) { c.on = null; return; }
      c.rolled = (c.rolled + c.v * dt) % 1e3;
      if (c.joins && c.on && !c.curve && (this.tick + i) % 5 === 0 && this.freeway?.enter(c, this.coat(c))) { c.on = null; return; }
      if (c.make) { this.haul(c, dt, me); if (saved) this.yieldTo(c, saved, me); return; }
      // The rear axle is drawn along by the front one.
      let dx = c.fx - c.rx, dz = c.fz - c.rz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; c.rx = c.fx - dx * base * 2; c.rz = c.fz - dz * base * 2; const yaw = yawTo(dx, dz), turned = turnTo(c.yaw, yaw); c.yaw = yaw;
      if (d > base * 2 + 4) { c.on = null; return; }
      c.x = (c.fx + c.rx) / 2; c.z = (c.fz + c.rz) / 2;
      const spin = c.v > 0.3 ? turned / (c.v * dt) : 0; c.steer += (clamp(Math.atan(spin * base * 2), -0.62, 0.62) - c.steer) * Math.min(1, dt * 7);
      // The body sits on springs: it dips when braking and leans out of the bend.
      const side = clamp(spin * c.v * c.v, -5, 5); c.dipV += (-force * 0.0085 * 60 - c.dip * 60 - c.dipV * 8.5) * dt; c.dip += c.dipV * dt; c.leanV += (-side * 0.011 * 55 - c.lean * 55 - c.leanV * 8) * dt; c.lean += c.leanV * dt;
      const y0 = world.floor(c.rx, c.rz, c.y + 0.8).y, y1 = world.floor(c.fx, c.fz, c.y + 0.8).y, y = (y0 + y1) / 2; c.y += clamp(y - c.y, -6 * dt, 6 * dt); c.pitch += (Math.atan2(clamp(y1 - y0, -base, base), base * 2) - c.pitch) * Math.min(1, dt * 9);
      const ox = Math.cos(c.yaw) * 0.8, oz = Math.sin(c.yaw) * 0.8; c.roll += ((Math.abs(y - world.land(c.x, c.z)) < 0.5 ? Math.atan2(world.land(c.x + ox, c.z + oz) - world.land(c.x - ox, c.z - oz), 1.6) : 0) - c.roll) * Math.min(1, dt * 6);
      // Two that block each other's way for good: one of them leaves while you look elsewhere.
      if (this.jammed(c, i, dt, me)) return;
      const soon = c.curve ?? (c.next && Math.abs(c.next.from - c.s) < 32 ? c.next : null); c.blink = soon && Math.abs(soon.turn) > 0.5 ? Math.sign(soon.turn) : 0;
      c.parts[0] = c.x; c.parts[1] = c.z; c.parts[2] = c.yaw; c.parts[3] = c.len / 2;
      if (saved) this.yieldTo(c, saved, me);
      if (c.dress) { // Those on two wheels lean into the bend, and put a foot down when they stop.
        const bank = clamp(-Math.atan((spin * c.v * c.v) / 9.81), -0.4, 0.4), bike = c.sort === 'bike'; c.lean += (bank - c.lean) * Math.min(1, dt * 6);
        c.act.to(bike ? (c.v < 0.5 ? 'wait' : 'ride') : 'scoot', bike ? 0.75 : 0); c.act.step(dt, force < -0.3 || c.pitch < -0.045 ? 0 : (c.v * dt) / 5.2);
        return;
      }
      this.fleet.moving.push({ who: c, seed: c.seed, kind: c.kind, colour: this.coat(c), x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, roll: c.roll, rolled: c.rolled, brake: c.brake, driver: left ? 1 : -1, taxi: c.taxi, dip: c.dip, lean: c.lean, steer: c.steer, blink: c.blink });
    });
    this.show();
  }
  private yieldTo(c: Car, saved: Car, me: { x: number; y: number; z: number; yaw: number }) {
    const p = { x: me.x, z: me.z, bike: me };
    if (this.touch(c, p, SHOULDER, me.y, false) > 1e-7) Object.assign(c, saved, { v: 0, brake: 1 });
  }
  private coat(c: Car) { return c.taxi ? this.coats[c.taxi - 1] : paintOf(c.kind, c.seed); }
  /** The cars on the ramps, for the stream. */
  ramps(): Other[] { return this.all.flatMap((c) => (c.on && flows(c.on.road) ? [{ x: c.x, y: c.y, z: c.z, yaw: c.yaw, v: c.v, long: c.len, wide: c.wide }] : [])); }
  /** Takes over a car that comes down a ramp, right where it is. */
  take(o: Other & { kind: number; seed: number; taxi: number; rolled: number; pitch: number }): boolean {
    const c = this.all.find((c) => c.slot >= DOWN && c.sort === 'car' && !c.on), dx = Math.sin(o.yaw), dz = -Math.cos(o.yaw); if (!c || !this.fleet.ready) return false;
    if (this.all.some((q) => q.on && Math.abs(q.y - o.y) < 3 && Math.hypot(q.x - o.x, q.z - o.z) < (q.len + o.long) / 2 + 2)) return false;
    let best = 3, on: Path | null = null, s = 0, off = 0;
    for (const p of this.streets.close) if (flows(p.road)) { const e = this.nearest(p, o.x, o.z), q = this.streets.at(p, e, 0), side = (o.z - q.z) * q.dx - (o.x - q.x) * q.dz, d = Math.max(Math.hypot(o.x - q.x, o.z - q.z) - p.road.half, Math.abs(q.y - o.y) - 2, 0); if (d < best && (q.dx * dx + q.dz * dz) * (p.road.oneway ? 1 : Math.sign(q.dx * dx + q.dz * dz)) > 0.8) { best = d; on = p; s = e; off = side; } }
    if (!on) return false;
    const q = this.streets.at(on, s, 0), dir = q.dx * dx + q.dz * dz > 0 ? 1 : -1; c.kind = o.kind; c.seed = o.seed; c.taxi = o.taxi; this.fit(c); const b = c.base;
    Object.assign(c, { on, s: s + b * dir, dir, off, curve: null, next: null, asked: false, joins: false, x: o.x, y: o.y, z: o.z, fx: o.x + dx * b, fz: o.z + dz * b, rx: o.x - dx * b, rz: o.z - dz * b, yaw: o.yaw, v: o.v, want: Math.max(9, Math.min(15, o.v)), rolled: o.rolled, pitch: o.pitch, stuck: 0, stop: 0, blink: 0, dip: 0, lean: 0, dipV: 0, leanV: 0, steer: 0, rest: 0, served: [1e9, 0], parts: [o.x, o.z, o.yaw, c.len / 2] });
    return true;
  }
  /** Two that block each other's way for good: one of them leaves while you look elsewhere. */
  private jammed(c: Car, i: number, dt: number, me: { x: number; z: number }): boolean {
    c.stuck = c.v < 0.2 && !c.stop && c.rest <= 0 ? c.stuck + dt : 0;
    if (c.stuck > 14 + (i % 7) && (!this.eye.in(c.x, c.y, c.z, c.len) || Math.hypot(c.x - me.x, c.z - me.z) > 90 + c.len)) { c.on = null; c.stuck = 0; return true; }
    return false;
  }
  /** Buses, trams and vans: every axle goes where the first one has been. */
  private haul(c: Car, dt: number, me: { x: number; z: number }) {
    const { world } = this.streets, sections = this.transit.coaches!.models[c.make!.model], t = c.trail!, y = world.floor(c.fx, c.fz, c.y + 0.8).y; c.pitch += clamp(y - c.pitch, -5 * dt, 5 * dt); if (Math.abs(c.pitch - y) > 1.5) c.pitch = y;
    t.add(c.fx, c.pitch, c.fz); c.parts.length = 0;
    sections.forEach((s, i) => { const a = t.at(s.from), b = t.at(s.to), dx = a[0] - b[0], dz = a[2] - b[2], l = Math.hypot(dx, dz) || 1, mid = (s.ends[0] + s.ends[1]) / 2, x = a[0] - (dx / l) * mid, z = a[2] - (dz / l) * mid, yaw = yawTo(dx, dz); c.parts.push(x, z, yaw, (s.ends[1] - s.ends[0]) / 2); if (!i) { const spin = turnTo(c.yaw, yaw) / Math.max(0.02, c.v * dt); c.steer += (clamp(c.v > 0.3 ? spin * 4 : 0, -0.6, 0.6) - c.steer) * Math.min(1, dt * 5); c.x = x; c.z = z; c.y = a[1]; c.yaw = yaw; } });
    if (this.jammed(c, c.slot, dt, me)) return;
    const soon = c.curve ?? (c.next && Math.abs(c.next.from - c.s) < 32 ? c.next : null); c.blink = c.rest > 0 ? (c.rest < 2.5 ? -1 : 1) : soon && Math.abs(soon.turn) > 0.5 ? Math.sign(soon.turn) : 0;
  }
  /** Draws all that is not a car: those are drawn together with the parked ones. */
  private show() {
    const { eye, wake } = this, { coaches } = this.transit; coaches?.begin();
    for (const c of this.all) {
      if (!c.on || !c.parts.length) continue;
      if (c.dress) { const away = Math.hypot(c.x - eye.at.x, c.z - eye.at.z), t = -turnTo(c.yaw, yawTo(eye.at.x - c.x, eye.at.z - c.z)); if (eye.in(c.x, c.y + 0.6, c.z, 1.3)) this.wheels.put(c.sort === 'bike' ? TWO.bike : TWO.scooter, c.colour, c.x, c.y, c.z, c.yaw, away, c.pitch, c.lean, c.rolled, c.v < 0.5 ? 0.75 : c.act.t, c.steer, c); this.crowd.put(c.dress, c.act, c.x, c.y, c.z, c.yaw, away, away < 9 && Math.abs(t) < 1.6 ? clamp(t, -0.9, 0.9) * 0.7 : 0, 0, c.pitch, c.lean); continue; }
      if (!c.dress && Math.hypot(c.parts[0] - eye.at.x, c.parts[1] - eye.at.z) < 80 && !(Math.abs(c.y - bridge.y) > 3)) beams.push(c.parts[0], c.parts[1], c.parts[2], 1);
      const p = c.parts, k = p.length - 4, pitch = c.make ? 0 : c.pitch, up = Math.tan(pitch) * p[3], end = c.make ? c.trail!.at(c.len - 2)[1] : c.y - up; if (eye.in(p[0], c.y, p[1], c.len + 12)) { wake.front(p[0] + Math.sin(p[2]) * p[3] * 0.96, c.y + up, p[1] - Math.cos(p[2]) * p[3] * 0.96, p[2], pitch, c.wide); wake.back(p[k] - Math.sin(p[k + 2]) * p[k + 3] * 0.96, end, p[k + 1] + Math.cos(p[k + 2]) * p[k + 3] * 0.96, p[k + 2], pitch, c.wide, c.v, c.brake, c.slot); }
      if (coaches && c.trail) coaches.put({ who: c, model: c.make!.model, colour: c.colour, at: (d) => c.trail!.at(d), rolled: c.rolled, brake: c.brake > 0.5, blink: c.blink, row: c.row, poles: c.sort === 'trolley' ? this.transit.trolley.shoes : undefined });
    }
    if (coaches) { this.transit.stand(coaches); coaches.done(); }
  }
}
const BIKES = [0x1c4a3a, 0x7a1f1c, 0x22262a, 0x3b5d7a, 0xb8b4a8, 0xc07a1f, 0x5a5f63];
