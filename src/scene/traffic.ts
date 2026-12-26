import { beams, bridge } from './lamps';
import * as THREE from 'three';
import { movingContact, type Probe, SHOULDER } from '../shared/cars';
import { clamp, smooth } from '../shared/geo';
import type { Road } from '../shared/types';
import { type Fleet, KINDS, kindOf, paintOf, trafficIn } from './cars';
import type { Other } from './flow';
import { flows } from './rush';
import { stand, tyres } from './stance';
import type { Eye } from './many';
import { Act, type Crowd, dress, type Dress } from './people';
import type { Props } from './props';
import { type Path, type Streets, turnTo, yawTo } from './streets';
import { type Make, MAKES, seattle, type Sort, type Transit } from './transit';
import type { Wake } from './wake';
import { TWO, type Wheels } from './wheels';

/** A bend from one street into the next: its points, and how far along it each lies. */
interface Curve { was: Path; x: number[]; z: number[]; s: number[]; len: number; to: Path; dir: number; off: number; from: number; start: number; turn: number; lights?: boolean }
/** x, z: the middle of the vehicle. fx, fz: its front axle, which follows the lane; rx, rz: the rear axle, which is dragged along. */
interface Car {
  back: number; give: number; blocked: number; still?: number; waiting?: Car; first?: { still: Map<Car, [number, number]>; room: number };
  on: Path | null; s: number; dir: number; off: number; curve: Curve | null; bend: number; next: Curve | null; asked: boolean; x: number; y: number; z: number; fx: number; fz: number; rx: number; rz: number; yaw: number; v: number; want: number; seed: number; kind: number; taxi: number; /** How far its wheels have rolled, how it steers, brakes, and how the body leans on its springs. */ rolled: number; steer: number; brake: number; dip: number; lean: number; dipV: number; leanV: number; pitch: number; roll: number; stuck: number; stop: number; blink: number;
  /** What it is besides a car: a bus or van of src/scene/coach.ts, or somebody on two wheels. */ sort: 'car' | 'bike' | 'scooter' | Sort; make: Make | null; /** Which of its sort it is: there are only so many. */ slot: number; front: number; wide: number; /** From nose to tail. */ len: number; /** Half of what lies between the axles. */ base: number;
  /** What it takes up, piece by piece: the middle, the direction and half the length. */ parts: number[]; trail: Trail | null; /** Its line, or -1. */ line: number; row: number; /** It has just turned onto a ramp, and the stream may take it over. */ joins: boolean; /** How long it still stands at a stop, and where it stood last. */ rest: number; served: [number, number]; act: Act; dress: Dress | null; colour: THREE.Color }
const LOOK = 60;
/** The stream on the freeways, see stream.ts: its cars on the ramps close by, and how it takes over a car from town. */
export interface Freeway { near: Other[]; enter(c: Car, colour: THREE.Color): boolean }
/** So many cars can come down from the freeways besides those that belong to the town. */
const DOWN = 1000;

/** Does a strip along the bend meet a box? Test each segment against both
 * sides of the box and the normal to the segment, in the box's frame. */
function sweeps(q: Curve, x: number, z: number, dx: number, dz: number, half: number, side: number) {
  let a = (q.x[0] - x) * dx + (q.z[0] - z) * dz, b = (q.z[0] - z) * dx - (q.x[0] - x) * dz;
  for (let i = 1; i < q.x.length; i++) {
    const u = (q.x[i] - x) * dx + (q.z[i] - z) * dz, v = (q.z[i] - z) * dx - (q.x[i] - x) * dz;
    if (Math.abs(a + u) <= 2 * half + Math.abs(a - u) && Math.abs(b + v) <= 2 * side + Math.abs(b - v) &&
      Math.abs(a * v - b * u) <= half * Math.abs(b - v) + side * Math.abs(a - u)) return true;
    a = u; b = v;
  }
  return false;
}

function meet(a: Curve, b: Curve, width: number) {
  for (let i = 1; i < b.x.length; i++) {
    const l = b.s[i] - b.s[i - 1]; if (!l) continue;
    if (sweeps(a, (b.x[i] + b.x[i - 1]) / 2, (b.z[i] + b.z[i - 1]) / 2,
      (b.x[i] - b.x[i - 1]) / l, (b.z[i] - b.z[i - 1]) / l, l / 2 + width, width)) return true;
  }
  return false;
}

/** An outer lane draws in where the street narrows or a ramp ends. */
function narrows(c: Car, o: Car) {
  const q = c.curve;
  if (!q || Math.abs(c.off) <= Math.abs(q.off) + 1) return false;
  if (o.len > 10 && flows(q.was.road)) return true;
  return !q.to.road.oneway && q.to.road.half < q.was.road.half && Math.abs(c.off * c.dir - q.off * q.dir) > 3;
}

/** Separating axes of both bodies, including every section of a bus. */
function touches(other: Car, x: number, z: number, u: number, v: number, half: number, wide: number) {
  const p = other.parts;
  for (let j = 0; j < p.length; j += 4) {
    const a = p[j] - x, b = p[j + 1] - z, end = p[j + 3], side = other.wide / 2;
    if (a * a + b * b > (end + half + 2) ** 2) continue;
    const f = Math.sin(p[j + 2]), g = -Math.cos(p[j + 2]), k = Math.abs(f * u + g * v), h = Math.abs(f * v - g * u);
    if (Math.abs(a * u + b * v) < half + k * end + h * side && Math.abs(b * u - a * v) < wide + h * end + k * side &&
      Math.abs(a * f + b * g) < end + k * half + h * wide && Math.abs(b * f - a * g) < side + h * half + k * wide) return true;
  }
  return false;
}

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
  private bounds: number[] = [];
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
    const c: Car = { on: null, s: 0, dir: 1, off: 0, curve: null, bend: 0, next: null, asked: false, x: 0, y: 0, z: 0, fx: 0, fz: 0, rx: 0, rz: 0, yaw: 0, v: 0, want: 0, seed, kind, taxi: 0, rolled: 0, steer: 0, brake: 0, dip: 0, lean: 0, dipV: 0, leanV: 0, pitch: 0, roll: 0, stuck: 0, blocked: 0, give: 0, back: 0, stop: 0, blink: 0,
      sort, make, slot, front: 1, wide: 1, len: 2, base: 1, parts: [], trail: null, line: -1, row: 0, joins: false, rest: 0, served: [1e9, 0], act: new Act(seed), dress: null, colour: new THREE.Color(make ? make.colours[Math.floor(seed * 89) % make.colours.length] : 0xffffff) };
    if (make) { c.wide = make.wide; c.len = make.long; c.front = make.nose; c.base = make.base / 2; } else if (two) { c.wide = 0.62; c.len = 1.8; c.front = 0.95; c.base = 0.54; } else this.fit(c);
    return c;
  }
  private fit(c: Car) { const { long, wide } = KINDS[c.kind]; c.wide = wide; c.len = long; c.front = long / 2; c.base = long * 0.29; }
  forget(alive: (p: Path) => Path | null) { for (const c of this.all) if (c.on) { c.still = 0; c.first = undefined; c.on = alive(c.on); c.asked = false; c.next = null; if (c.curve) { const to = alive(c.curve.to); if (to) c.curve.to = to; else c.on = null; } } }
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
  private lanes(r: Road, dir: number) {
    const l = r.lanes!, left = this.streets.world.region.left;
    const back = r.oneway ? 0 : left ? l.n - l.back : l.back;
    return Array.from({ length: l.n }, (_, i) => i).filter((i) => (i >= back) === (left ? dir < 0 : dir > 0) && l.kinds[i] !== 'c');
  }
  /** The lane for this direction: how far from the middle of the road. wide: for turning, from the side it comes from. */
  private lane(r: Road, dir: number, pick = Math.random()): number {
    const side = this.streets.world.region.left ? -1 : 1, { lanes } = r;
    if (lanes) { // The lanes as they are painted, without the one for turning in the middle.
      const mine = this.lanes(r, dir);
      if (mine.length) return lanes.first[lanes.first.length >> 1] + (mine[Math.min(mine.length - 1, Math.floor(pick * mine.length))] + 0.5) * lanes.wide;
    }
    if (r.oneway) {
      const n = r.count ?? Math.max(1, Math.round((r.half * 2) / 3.4)), i = Math.min(n - 1, Math.floor(pick * n));
      const edge = r.count ? Math.min(r.half - .25, n * 1.8) : r.half;
      return -edge + ((i + 0.5) * edge * 2) / n;
    }
    // On narrow streets leave enough between opposing lanes for a pair of pickups.
    return dir * side * (r.half > 5.8 && pick < 0.5 ? r.half * 0.72 : r.half > 5.8 || r.rank > 4 ? Math.min(r.half * 0.45, 2) : Math.min(r.half * 0.45, Math.max(1.4, r.half - 3.15)));
  }
  private spawn(c: Car, x: number, z: number, near: number, far: number, bustle: (x: number, z: number) => number) {
    const { streets, transit } = this, { region } = streets.world, bound = c.sort === 'trolley' || c.sort === 'rapid' || c.sort === 'tram' || c.sort === 'train', two = c.sort === 'bike' || c.sort === 'scooter', long = c.sort === 'car' ? KINDS[c.kind].long : c.len;
    const all = bound ? streets.close.filter((p) => transit.on(p).some((o) => transit.lines[o.line].kind === c.sort)) : streets.close;
    if (two && !this.crowd.cast.length) return;
    for (let go = 0; go < 6 && all.length; go++) {
      const p = all[Math.floor(Math.random() * all.length)], r = p.road;
      if (flows(r) || (!bound && (r.rank < 2 || r.half < 2.4 || (two ? r.rank > 5 : r.rank < 3 && Math.random() < (c.sort === 'garbage' ? 0 : 0.55)) || (long > 6 && c.sort !== 'garbage' && (r.rank < 3 || r.half < 4)) || (long > 10 && r.rank > 5) || p.len < Math.min(long, 14) + 4))) continue;
      const s = Math.min(p.len - 3, long / 2 + Math.random() * Math.max(0, p.len - long)), lines = bound ? transit.on(p).filter((o) => transit.lines[o.line].kind === c.sort) : [], line = lines[Math.floor(Math.random() * lines.length)], dir = line ? line.dir : r.oneway ? 1 : Math.random() < 0.5 ? 1 : -1, off = this.place(c, r, dir), q = streets.at(p, s, off), d = Math.hypot(q.x - x, q.z - z);
      // Leave room to steer into the first bend.
      if ((dir > 0 ? p.len - s : s) < 8 + long / 2 || streets.world.shut?.(q.x, q.z)) continue;
      // At a fork the two carriageways still lie on top of each other.
      // Arrive along the bend from the undivided road, never start inside it.
      if (r.oneway && r.lanes && s < 15 && streets.next(p, -1).some(({ p }) => !p.road.oneway && p.road.lanes)) continue;
      if (d < Math.max(near, c.make ? c.len + 3 : 0) || d > far || this.all.some((o) => { if (o === c || !o.on) return false; for (let k = 0; k < o.parts.length; k += 4) if (Math.hypot(o.parts[k] - q.x, o.parts[k + 1] - q.z) < 3 + o.parts[k + 3] + long / (c.make ? 1.3 : 2)) return Math.abs(o.y - q.y) < 4; return false; })) continue;
      const dx = q.dx * dir, dz = q.dz * dir, base = c.base;
      Object.assign(c, { on: p, s, dir, off, curve: null, next: null, asked: false, x: q.x, y: q.y, z: q.z, fx: q.x + dx * base, fz: q.z + dz * base, rx: q.x - dx * base, rz: q.z - dz * base, yaw: yawTo(dx, dz), want: two ? 4.2 + Math.random() * 2.4 : c.make ? c.make.wants : r.lanes?.mph ? r.lanes.mph * 0.44 + Math.random() * 2 - 1 : r.rank > 5 ? 24 : 7 + r.rank * 1.5 + Math.random() * 2.5, stuck: 0, blocked: 0, still: 0, give: 0, back: 0, first: undefined, stop: 0, blink: 0, dip: 0, lean: 0, dipV: 0, leanV: 0, steer: 0, rest: 0, served: [1e9, 0], parts: [q.x, q.z, yawTo(dx, dz), long / 2] });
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
    const narrow = (r: Road) => long > 6 && r.rank < 3 && r.half < (r.oneway ? 1.8 : 3.6);
    const lanes = p.road.lanes, lane = lanes ? Math.floor((c.off - lanes.first[c.dir > 0 ? lanes.first.length - 1 : 0]) / lanes.wide) : -1;
    const arrow = lanes?.kinds[lane], turnOnly = arrow === 'l' ? -1 : arrow === 'r' ? 1 : 0;
    let through: (typeof all)[number] | undefined;
    const ramps = all.filter((n) => n.dir < 0 && flows(n.p.road));
    for (const n of along.length ? along : all) {
      const r = n.p.road;
      if (r.rank < 2 || (r.oneway && n.dir < 0) || (c.sort !== 'car' && flows(r)) || (narrow(r) && !along.length)) continue;
      // A slip road can be mapped on top of the far half of a two-way
      // street. Do not turn head-on into the stream leaving the freeway.
      if (!r.oneway && ramps.some((b) => Math.abs(n.turn - b.turn) < 0.45)) continue;
      if (turnOnly && !along.length && n.turn * turnOnly < 0.35) { if (Math.abs(n.turn) < 0.35) through = n; continue; }
      const cost = Math.abs(n.turn) + Math.random() * 0.9 + (r.rank < 3 ? 0.35 : 0);
      if (cost < (turnOnly && !to ? 3.3 : best)) { best = cost; to = n; }
    }
    // At a T the map often carries the main road straight through, with no
    // path end here. Turn onto it instead of disappearing halfway across.
    let join = 0;
    if (!to) {
      const a = this.streets.at(p, c.dir > 0 ? p.len : 0, 0);
      for (const q of this.streets.close) {
        if (q === p || q.road.rank < 2 || flows(q.road)) continue;
        const at = this.nearest(q, a.x, a.z), b = this.streets.at(q, at, 0);
        if (at < 5 || at > q.len - 5 || Math.hypot(a.x - b.x, a.z - b.z) > 3 || Math.abs(a.y - b.y) > 2) continue;
        const dir = q.road.oneway || (a.dx * b.dz - a.dz * b.dx) * c.dir * (turnOnly || (this.streets.world.region.left ? -1 : 1)) > 0 ? 1 : -1;
        const turn = turnTo(yawTo(a.dx * c.dir, a.dz * c.dir), yawTo(b.dx * dir, b.dz * dir));
        if (Math.abs(turn) > 2.4 || turnOnly && turn * turnOnly < 0.35 || narrow(q.road) || shut?.(b.x + b.dx * dir * 10, b.z + b.dz * dir * 10)) continue;
        to = { p: q, dir, turn }; join = at; break;
      }
      // The map may split the approach before the turn itself.
      to ??= through ?? null;
      if (!to) return null;
    }
    const sharp = Math.abs(to.turn), r = to.p.road, straight = sharp < 0.35;
    // Carry parallel lanes through the junction instead of merging them in the middle.
    const same = straight && !r.pass && !p.road.pass && c.sort === 'car' && p.road.oneway === r.oneway && Math.abs(p.road.half - r.half) < 1.2 ? r.oneway ? c.off : Math.abs(c.off) * Math.sign(this.lane(r, to.dir)) : null;
    // Whoever turns to the side of the kerb comes out at the kerb.
    const inner = to.turn * (this.streets.world.region.left ? -1 : 1) < 0;
    const pick = r.oneway ? (to.turn > 0 ? 0.95 : 0.05) : inner ? 0.8 : 0.2;
    // Carry parallel lanes onto a wide one-way road, including at a fork.
    const alongLane = r.oneway && p.road.oneway && (straight ? r.lanes || lanes : r.half > 4 && p.road.half > 4) ?
      clamp(0.5 + c.off / (2 * p.road.half), 0, 1) : null;
    let off = straight && r.count && r.count === p.road.count ? c.off : same ?? this.place(c, r, to.dir, alongLane ?? (straight ? 0.3 + Math.random() * 0.4 : pick));
    // Where a divided road rejoins, its two map lines pinch together at
    // the seam. Follow the lane on the far side of that pinch.
    const split = p.road.oneway !== r.oneway && lanes && r.lanes && sharp < 0.55;
    let tangent = 0.42;
    if (split && r.lanes) {
      // Count from the median. The two through lanes keep their order
      // even where the map makes the split look like a turn.
      const through = (r: Road, dir: number) => {
        const a = this.lanes(r, dir).filter(i => r.lanes!.kinds[i] === '.');
        return dir > 0 ? a : a.reverse();
      };
      const row = through(p.road, c.dir).indexOf(lane), i = through(r, to.dir)[row];
      if (i !== undefined) off = r.lanes.first[r.lanes.first.length >> 1] + (i + 0.5) * r.lanes.wide;
      // Only the lanes beside the median bow into opposing traffic.
      // The outside lanes need the full bend to stay clear of the kerb.
      if (!straight && row === 0) tangent *= 0.25;
    }
    const merge = straight && p.road.oneway && !r.oneway && !lanes && !r.lanes && Math.abs(c.off - off * to.dir) > 1;
    // Leave a full wheelbase for each half of an articulated vehicle
    // to change offset. Otherwise the rear can still be in the narrow lane.
    const ease = c.parts.length > 4 && Math.abs(c.off * c.dir - off * to.dir) > 1 ? 12 : 5;
    const cut = Math.min(merge ? Math.max(5, Math.min(38, p.len - c.s)) : split && p.road.oneway ? 15 : straight ? ease : 3 + r.half + long * 0.25, p.len * 0.45);
    const into = Math.min(split && r.oneway ? 15 : straight ? ease : 3 + p.road.half + long * 0.25, to.p.len * 0.45);
    const from = c.dir > 0 ? p.len - cut : cut, start = join ? clamp(join + to.dir * into, 0, to.p.len) : to.dir > 0 ? into : to.p.len - into;
    const A = this.streets.at(p, from, c.off), B = this.streets.at(to.p, start, off), k = Math.hypot(B.x - A.x, B.z - A.z) * tangent, curve: Curve = { was: p, x: [], z: [], s: [0], len: 0, to: to.p, dir: to.dir, off, from, start, turn: to.turn };
    // At the town end of a ramp there may only be signals on the cross street.
    // Drivers turning off beside the ramp face the same light as those going on.
    if (flows(r) !== flows(p.road) || !straight && all.some(n => flows(n.p.road))) {
      const q = this.streets.at(p, c.dir > 0 ? p.len : 0, 0);
      this.props.signalsNear(q.x, q.z, 20, (x, z, yaw) => { if (Math.hypot(x - q.x, z - q.z) < 20 && Math.abs(Math.cos(yaw - yawTo(q.dx, q.dz))) < 0.5) curve.lights = true; });
    }
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t; curve.x.push(A.x * a + (A.x + A.dx * c.dir * k) * b + (B.x - B.dx * to.dir * k) * d + B.x * e); curve.z.push(A.z * a + (A.z + A.dz * c.dir * k) * b + (B.z - B.dz * to.dir * k) * d + B.z * e);
      if (i) curve.s.push((curve.len += Math.hypot(curve.x[i] - curve.x[i - 1], curve.z[i] - curve.z[i - 1])));
    }
    return curve;
  }
  /** Moves the front axle on along its lane. */
  private roll(c: Car, way: number, preview = false): boolean {
    if (c.curve) {
      const k = c.curve; c.bend += way;
      if (c.bend < k.len) { let i = 1; while (i < 12 && k.s[i] < c.bend) i++; const t = (c.bend - k.s[i - 1]) / (k.s[i] - k.s[i - 1] || 1); c.fx = k.x[i - 1] + (k.x[i] - k.x[i - 1]) * t; c.fz = k.z[i - 1] + (k.z[i] - k.z[i - 1]) * t; return true; }
      c.on = k.to; c.dir = k.dir; c.off = k.off; c.s = k.start + (c.bend - k.len) * c.dir; c.curve = null; c.next = null; c.asked = false; c.joins = flows(k.to.road) && (c.joins || !flows(k.was.road)); if (c.sort === 'car' && k.to.road.lanes?.mph) c.want = k.to.road.lanes.mph * 0.44;
    } else c.s += way * c.dir;
    const p = c.on!, left = c.dir > 0 ? p.len - c.s : c.s;
    if (!preview && !c.asked && left < Math.max(LOOK * 0.8, 0)) { c.asked = true; c.next = this.plan(c); }
    if (c.next && (c.dir > 0 ? c.s >= c.next.from : c.s <= c.next.from)) { c.bend = Math.abs(c.s - c.next.from); c.curve = c.next; c.next = null; return this.roll(c, 0, preview); }
    if (left < 0) return false;
    const q = this.streets.at(p, c.s, c.off);
    // A lane offset against a single segment jumps sideways at a corner.
    // Ease it round the corner over the length of a car.
    if (p.s.length > 2 && c.off) {
      const a = this.streets.at(p, Math.max(0, c.s - 2), 0), b = this.streets.at(p, Math.min(p.len, c.s + 2), 0);
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.sqrt(dx * dx + dz * dz) || 1;
      q.x += (q.dz - dz / l) * c.off; q.z += (dx / l - q.dx) * c.off;
    }
    c.fx = q.x; c.fz = q.z; return true;
  }
  /** Try the manoeuvre with the other driver standing still. Never make a
   * new route choice in a preview, or count space beyond an unknown turn. */
  private clearance(car: Car, queue: Car[]) {
    const c = { ...car, stuck: 0, parts: car.parts.slice(), trail: car.trail?.copy() ?? null };
    for (let d = 0.25; d <= 16; d += 0.25) {
      if (!this.roll(c, 0.25, true) || !c.curve && !c.asked && (c.dir > 0 ? c.on!.len - c.s : c.s) <= Math.min(38, c.on!.len * 0.45)) return d - 0.25;
      const p = c.parts;
      if (c.make) this.haul(c, 0);
      else {
        const dx = c.fx - c.rx, dz = c.fz - c.rz, k = 2 * c.base / (Math.hypot(dx, dz) || 1);
        c.rx = c.fx - k * dx; c.rz = c.fz - k * dz;
        p[0] = (c.fx + c.rx) / 2; p[1] = (c.fz + c.rz) / 2; p[2] = yawTo(dx, dz);
      }
      for (let j = 0; j < p.length; j += 4) {
        const u = Math.sin(p[j + 2]), v = -Math.cos(p[j + 2]);
        for (const o of queue) if (o !== car && Math.abs(o.y - car.y) < 3 &&
          touches(o, p[j], p[j + 1], u, v, p[j + 3] + 0.1, c.wide / 2 + 0.1)) return d - 0.25;
      }
    }
    return 16;
  }
  /** On equal room, finish a turn on green first, then favour green.
   * As at a merge, the driver's seed breaks the remaining ties. */
  private before(a: Car, b: Car) {
    const priority = (c: Car) => !this.props.go(c.yaw) ? 0 : Math.abs(c.curve?.turn ?? 0) > 0.35 ? 2 : 1;
    return (priority(a) - priority(b) || a.seed - b.seed || a.x - b.x || a.z - b.z) > 0;
  }
  /** Test both halves of each section. A single sphere as large as the
   * whole car can reach into view even when both bumpers are behind us. */
  private visible(c: Car) {
    for (let i = 0; i < c.parts.length; i += 4) {
      const x = c.parts[i], z = c.parts[i + 1], yaw = c.parts[i + 2], d = c.parts[i + 3] / 2;
      const dx = d * Math.sin(yaw), dz = -d * Math.cos(yaw), r = Math.hypot(d, c.wide / 2 + 0.2, 2);
      if (this.eye.in(x + dx, c.y + 2, z + dz, r) || this.eye.in(x - dx, c.y + 2, z - dz, r)) return true;
    }
    return false;
  }
  private distant(c: Car, me: { x: number; z: number }) {
    const a = this.eye.at;
    return Math.min(Math.hypot(c.x - a.x, c.z - a.z), Math.hypot(c.x - me.x, c.z - me.z)) > 40 + c.len;
  }
  /** Only recycle out of sight. If the whole queue is in view, the most
   * distant driver on a straight can ease back into a gap instead. */
  private makeRoom(loop: Car[], me: { x: number; z: number }) {
    const { eye } = this;
    let pick: Car | undefined, best = 0;
    for (const c of loop) {
      const away = Math.hypot(c.x - eye.at.x, c.z - eye.at.z), hidden = !this.visible(c);
      if (!hidden && (!this.distant(c, me) || c.make || c.curve || c.give || (c.dir > 0 ? c.s : c.on!.len - c.s) < c.len + 2)) continue;
      const score = away + (hidden ? 1000 : 0);
      if (score > best) { best = score; pick = c; }
    }
    if (pick && !this.visible(pick)) { pick.on = null; return true; }
    if (pick && !pick.back) { pick.first = undefined; pick.back = 1.6; }
    return false;
  }
  /** In a circle of stopped drivers, let the one with most room edge out.
   * Only waive yields inside the circle while the others stay put. */
  private untangle(me: { x: number; z: number } = this.eye.at) {
    const seen = new Set<Car>();
    for (const start of this.all) {
      if (!start.on || !start.waiting || start.stuck < 1 || seen.has(start)) continue;
      const line: Car[] = [];
      let c: Car | undefined = start;
      while (c && c.on && c.stuck >= 1 && !seen.has(c)) { line.push(c); seen.add(c); c = c.waiting; }
      if (!c || !line.includes(c)) continue;
      const loop = line.slice(line.indexOf(c));
      if (loop.every(o => o.blocked >= 45) && this.makeRoom(loop, me)) continue;
      const queue = this.all.filter((o) => o.on && o.v < 0.2);
      let best = 1, driver: Car | undefined;
      for (const a of loop) {
        const room = this.clearance(a, queue);
        if (room > best || room === best && driver && this.before(a, driver)) { best = room; driver = a; }
      }
      if (driver && !driver.back) driver.first = { still: new Map(loop.map((o) => [o, [o.x, o.z]])), room: best };
    }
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
    // Test the nearby vehicles only. Keep positions together for this inner loop,
    // and refresh each one as soon as it moves or leaves.
    const bounds = this.bounds, note = (c: Car, i: number) => {
      const h = i * 5;
      bounds[h] = c.on ? c.x : Infinity; bounds[h + 1] = c.z; bounds[h + 2] = LOOK + c.len;
      if (c.on) { bounds[h + 3] = Math.sin(c.yaw); bounds[h + 4] = -Math.cos(c.yaw); }
    };
    // Each move already leaves the last position here. Rebuild only for
    // a larger fleet or when a freeway car joined between updates.
    if (bounds.length !== this.all.length * 5) { bounds.length = this.all.length * 5; this.all.forEach(note); }
    const move = (c: Car, i: number) => {
      // Whoever has come down from a freeway goes as soon as nobody looks, so that the next one has room.
      if (c.slot >= DOWN && c.on && !flows(c.on.road) && !c.joins && Math.hypot(c.x - me.x, c.z - me.z) > 70 && !this.eye.in(c.x, c.y, c.z, 6)) c.on = null;
      if (!c.on || (c.x - me.x) ** 2 + (c.z - me.z) ** 2 > (c.make ? 280 : 250) ** 2) { c.on = null; if (c.slot < (c.sort === 'car' ? this.room : this.quota[c.sort] ?? 0) && (this.tick + i) % 9 === 0) this.spawn(c, me.x, me.z, this.tick < 200 ? 25 : 95, 215, (x, z) => streets.bustle(x, z)); if (!c.on) return; }
      const { wide, base, front } = c, long = c.make ? 11 : c.len, sx = Math.sin(c.yaw), sz = -Math.cos(c.yaw);
      if (c.back) {
        const d = Math.min(dt, c.back), x = c.x - sx * d, z = c.z - sz * d;
        const lane = streets.at(c.on, c.s - d * c.dir, c.off);
        const clear = this.distant(c, me) && (!c.stop || props.go(c.yaw)) && c.waiting?.on && c.waiting.v < 0.2 &&
          Math.hypot(lane.x - x - sx * base, lane.z - z - sz * base) < 0.05 &&
          !feet.some((a, j) => !(j % 2) && Math.hypot(a - x, feet[j + 1] - z) < front + 2) &&
          !this.freeway?.near.some(o => Math.hypot(o.x - x, o.z - z) < front + o.long / 2 + 2) &&
          !this.all.some(o => o !== c && o.on && Math.abs(o.y - c.y) < 3 && touches(o, x, z, sx, sz, front, wide / 2));
        if (clear) {
          c.back -= d; c.s -= d * c.dir; c.rolled -= d; c.v = c.still = c.blocked = c.stuck = 0;
          c.parts[0] = c.x = x; c.parts[1] = c.z = z;
          c.fx -= sx * d; c.fz -= sz * d; c.rx -= sx * d; c.rz -= sz * d;
          if (!c.dress) this.draw(c);
          return;
        }
        c.back = 0;
      }
      // What is ahead, and how fast it goes: another car, the rider, somebody on foot, a red light.
      let gap = 200, lead = 0, behind: Car | undefined, yields: Car | undefined;
      const swing = clamp(c.steer, -0.6, 0.6), ahead = (x: number, z: number, half: number, long_: number, v: number) => { const dx = x - c.x, dz = z - c.z, a = dx * sx + dz * sz; if (a <= 0 || a > LOOK) return; const b = -dx * sz + dz * sx - (swing * a * a) / (6 * base + a), g = a - front - long_; if (Math.abs(b) < half && g < gap) { gap = Math.max(0.01, g); lead = v; } };
      let crossing = 200, entry = 200, exit = 0;
      const next = c.next, x = c.x, z = c.z;
      let give = 0;
      for (let h = 0; h < bounds.length; h += 5) {
        if (Math.abs(bounds[h] - x) >= bounds[h + 2] || Math.abs(bounds[h + 1] - z) >= bounds[h + 2]) continue;
        const o = this.all[h / 5];
        if (o === c || !o.on || Math.abs(o.y - c.y) >= 3) continue;
        if (c.first && o.v < 0.2) {
          const at = c.first.still.get(o);
          if (at && Math.abs(at[0] - o.x) + Math.abs(at[1] - o.z) < 0.05) continue;
        }
        for (let j = 0; j < o.parts.length; j += 4) {
          const dx = o.parts[j] - c.x, dz = o.parts[j + 1] - c.z;
          const ox = j ? Math.sin(o.parts[j + 2]) : bounds[h + 3], oz = j ? -Math.cos(o.parts[j + 2]) : bounds[h + 4];
          const k = sx * ox + sz * oz, s = sx * oz - sz * ox, half = o.parts[j + 3];
          // A long body can cut the corner of a bend. Give the yielding
          // driver room, even if our two headings now miss one another.
          // A long vehicle can still block us at a shallow angle. On
          // opposing bends neither driver may have had to yield yet.
          if (!j && (front > 2.5 || half > 2.5) && dx * dx + dz * dz < (front + half + 5) ** 2 &&
            !c.dress && !o.dress && (k < -0.65 || o.v < 0.2 && k < (half > 2.5 ? 0.7 : 0)) &&
            (c.give || (narrows(c, o) || k < -0.65 && narrows(o, c)) && (o.waiting === c || c.waiting === o) ||
              c.curve && c.curve.to === o.on && o.curve?.to === c.on && Math.abs(c.curve.turn) > 0.35)) {
            const along = dx * sx + dz * sz, side = dz * sx - dx * sz;
            if (along >= -half && along <= front + half + 4) {
              if (c.give * side < 0) give ||= c.give;
              if (Math.abs(side) > 0.5 && touches(o, x + 2 * sx, z + 2 * sz, sx, sz, front + 2, wide / 2 + 0.45))
                give = k < -0.65 ? (left ? -1 : 1) : -1.35 * Math.sign(side);
            }
          }
          // Wait before a shared bend, or when there is no room to finish the turn.
          if (next && !j) {
            const turning = o.curve && (o.on === c.on && o.dir === c.dir && Math.abs(o.off - c.off) < (wide + o.wide) / 2 ||
              o.curve.to === c.on && o.curve.dir !== c.dir && Math.abs(o.curve.start - next.from) < 20 &&
              meet(next, o.curve, (wide + o.wide) / 2 + 0.25) || o.on === c.on && o.dir === c.dir && o.curve.to === next.to &&
              Math.abs(o.curve.off - next.off) < (wide + o.wide) / 2);
            // Across a short median, the two left turns may fill the entire link.
            // Let whoever has already entered it finish the crossing.
            const oncoming = next.turn * (left ? -1 : 1) < -0.35 && (o.on === next.to && o.dir !== next.dir &&
              (next.to.len < 20 || o.next && Math.abs(o.next.turn) < 0.35 && Math.abs(o.s - o.next.from) < 4 + o.v) ||
              next.to.len < 20 && o.curve?.to === next.to && o.curve.dir !== next.dir);
            // Going straight, follow the bumper ahead across map seams. Our tail may still be in the last crossing.
            const full = Math.abs(next.turn) >= 0.35 && o.on === next.to && o.dir === next.dir && o.v < 1 && Math.abs(next.off - o.off) < (wide + o.wide) / 2 &&
              Math.abs(o.s - next.start) < c.len + o.len;
            // On a short link two consecutive turns can meet. A car
            // turning into the same lane behind us follows us through.
            const follows = o.curve?.to === c.on && o.curve.dir === c.dir && o.curve.off === c.off &&
              (c.s - o.curve.start) * c.dir >= 0 && Math.abs(next.turn) > 0.35 && Math.abs(o.curve.turn) > 0.35;
            const across = o.curve && !follows && o.on !== c.on && (Math.abs(next.turn) > 0.35 || Math.abs(o.curve.turn) > 0.35) &&
              Math.abs(next.x[6] - o.curve.x[6]) < 15 && Math.abs(next.z[6] - o.curve.z[6]) < 15 &&
              meet(next, o.curve, (wide + o.wide) / 2 + 0.25);
            if (turning || oncoming || full || across) {
              const before = Math.abs(next.from - c.s) - front + base;
              if (before < crossing) { crossing = before; yields = o; }
            }
          }
          // A turn into the near lane never reaches the oncoming lane.
          if (c.curve?.to === o.on && c.curve.dir !== o.dir && c.curve.turn * (left ? -1 : 1) > 0.35) continue;
          if (!j && !c.curve && !o.curve && o.on === c.on && o.dir === c.dir && Math.abs(c.off - o.off) < (wide + o.wide) / 2) {
            // Follow the lane round a blind bend, even when the car ahead has turned out of sight.
            const to = (o.s - c.s) * c.dir, g = to + base - front - o.base - half;
            if (to > 0 && g < gap) { gap = Math.max(0.01, g); lead = o.v; behind = o; }
          }
          if (k > 0.7 || k < -0.85) {
            // A pair abreast on a bend must agree which is in front. Opposing lanes
            // follow the same road round the bend, even where it changes name.
            if (k < 0) {
              if (!c.curve || Math.abs(c.curve.turn) < 0.3 || c.curve.to === o.on || o.curve?.to === c.on) continue;
            } else if (dx * (sx + ox) + dz * (sz + oz) <= 0) continue;
            const sine = Math.abs(s);
            const was = gap;
            ahead(o.parts[j], o.parts[j + 1], Math.max(0.25, sine * half) + (o.wide + wide) / 2, Math.abs(k) * half + sine * o.wide / 2, Math.max(0, k) * o.v);
            if (gap < was) behind = o;
            continue;
          }
          // Where the two courses meet, measured from each bumper to the near edge of the other's lane.
          const across = (dx * sz - dz * sx) / s, along = dx * sx + dz * sz + k * across;
          const side = (wide + Math.abs(k) * o.wide) / (2 * Math.abs(s)), end = (o.wide + Math.abs(k) * wide) / (2 * Math.abs(s));
          const mine = along - front - end, theirs = across - half - side;
          if (along < 0 || across < -half - side) continue;
          // Even without a light, keep space for the cross street when the queue beyond it stops.
          let edge = 0;
          if (mine > 0 && theirs < 15 && Math.abs(c.curve?.turn ?? 0) < 0.35 && Math.abs(o.curve?.turn ?? 0) < 0.35) {
            const width = o.on.road.half / Math.abs(s);
            edge = along - front + o.off * o.dir / s - width;
            if (edge > 0 && edge < entry) { entry = edge; exit = edge + 2 * width + c.len + 2; }
          }
          if (theirs > 1.3 * o.v) continue;
          // Once in, clear the crossing first. On approach compare the distance left after braking.
          const first = theirs > 0 ? mine - c.v * c.v / 12 - (theirs - o.v * o.v / 12) : mine - theirs;
          if (first < 0 || (first === 0 && s > 0) || (theirs > 0 && (mine <= 0 || o.stop && o.stop < theirs))) continue;
          // A stopped car across the continuation of our lane can be well
          // clear of the turn. Keep watching moving traffic and the exit.
          if (next && o.v < 0.2 && mine > Math.abs(next.from - c.s) - front + base &&
            !sweeps(next, o.parts[j], o.parts[j + 1], ox, oz, half + wide / 2, (o.wide + wide) / 2 + 0.25)) continue;
          // Wait on this side of the road, not across the other lane.
          const line = edge > 0 && theirs <= 0 ? Math.min(edge, mine) : mine;
          if (line < crossing) { crossing = line; yields = o; }
        }
      }
      const bumper = gap;
      // A car on a ramp can only be ahead within sight, plus some room for steering.
      for (const o of this.freeway?.near ?? []) if (Math.abs(o.x - x) < LOOK * 1.25 && Math.abs(o.z - z) < LOOK * 1.25 && Math.abs(o.y - c.y) < 3) { const k = Math.cos(o.yaw - c.yaw); if (k > 0.5) ahead(o.x, o.z, 0.25 + (o.wide + wide) / 2, o.long / 2, k * o.v); }
      const traffic = gap;
      if (Math.abs(me.y - c.y) < 3) { ahead(me.x, me.z, wide / 2 + 0.75, 1.1, Math.max(0, Math.cos(me.yaw - c.yaw)) * Math.abs(me.v)); if (gap < traffic && gap < 3 && c.v > 3 && !this.honk) this.honk = 6; }
      for (let k = 0; k < feet.length; k += 2) ahead(feet[k], feet[k + 1], wide / 2 + 1.3, 2.2, 0);
      if (gap < traffic && gap < 3) c.blocked = 0;
      if ((this.tick + i) % 4 === 0) { c.stop = 0; if (!c.curve && c.sort !== 'train') props.signalsNear(c.x, c.z, 60, (x, z, yaw, back) => {
        const dx = x - c.x, dz = z - c.z, a = dx * sx + dz * sz, stop = a - back - 0.6 - front;
        if (Math.cos(yaw - c.yaw) >= -0.8 || Math.abs(dx * sz - dz * sx) >= 11 || stop <= -2.5 || stop >= (c.stop || 45)) return;
        // Keep the nearest line when both halves of a divided road have lights.
        // Even on green, wait before the line if our tail would still be in the junction.
        const full = stop > 0 && lead < 1 && gap < a - front + c.len + 2;
        if ((!props.go(c.yaw) || full) && (stop > (c.v * c.v) / 9 || c.v < 1)) c.stop = Math.max(0.05, stop);
      }); }
      // Wait outside both directions of traffic, even if only the far lane is blocked.
      if (next?.lights) {
        const to = (c.dir > 0 ? next.was.len - c.s : c.s) + base - front, line = to - 11;
        // On green a through driver can pull up to the actual edge of
        // the crossing. Keep the exit clear and honour the crossing gap.
        const full = Math.abs(next.turn) > 0.35 && crossing < to + 9 || (lead < 1 && gap < to + 9 + c.len);
        if (line > 0 && (!c.stop || line < c.stop) && (full || (!props.go(c.yaw) && line > c.v * c.v / 9))) c.stop = line;
      }
      if (gap < bumper) behind = undefined;
      if (lead < 1 && gap < exit && entry < crossing) { crossing = entry; yields = behind; }
      if (crossing < gap) { gap = Math.max(0, crossing); lead = 0; behind = yields; }
      c.waiting = behind;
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
      c.v = Math.min(Math.max(0, gap - 0.05) / dt, Math.max(0, c.v + a * dt)); if (c.v < 0.12 && a < 0.05) c.v = 0;
      if (c.first) {
        c.v = Math.min(c.v, 2, c.first.room / dt);
        if ((c.first.room -= c.v * dt) < 0.1 || c.stop && !props.go(c.yaw)) c.first = undefined;
      }
      const force = (c.v - was) / dt; c.brake = clamp(c.brake + (force < -0.55 || c.v < 0.1 ? 7 : -5) * dt, 0, 1);
      // After the springs settle the axles stay put. Keep watching
      // the light, the queue and anyone crossing until we pull away.
      c.still = !c.v && !was && c.sort === 'car' && !c.joins ? (c.still ?? 0) + dt : 0;
      if (c.still > 1.5) { if (!this.jammed(c, i, dt)) this.draw(c); return; }
      // Even full braking can be too late. Try the step first, including
      // the swing of the tail in a turn, before letting it move the rider.
      const near = c.v > 0 && Math.abs(c.y - me.y) <= 4 && (c.x - me.x) ** 2 + (c.z - me.z) ** 2 < ((c.make ? c.len : front) + 3 + c.v * dt) ** 2;
      const saved = near ? { ...c, parts: c.parts.slice(), trail: c.trail?.copy() ?? null } : null;
      if (!this.roll(c, c.v * dt)) { c.on = null; return; }
      if ((give || c.give) && c.sort !== 'train' && c.sort !== 'tram') {
        const step = c.v * dt * (give ? 0.38 : 0.14);
        c.give += clamp(give - c.give, -step, step);
        c.fx -= sz * c.give; c.fz += sx * c.give;
      }
      c.rolled = (c.rolled + c.v * dt) % 1e3;
      // Keep watching cross traffic until the whole car has left the junction.
      if (c.joins && c.on && !c.curve && (this.tick + i) % 5 === 0 && (c.dir > 0 ? c.s : c.on.len - c.s) > 15 && this.freeway?.enter(c, this.coat(c))) { c.on = null; return; }
      if (c.make) { this.haul(c, dt); if (saved) this.yieldTo(c, saved, me); return; }
      // The rear axle is drawn along by the front one.
      let dx = c.fx - c.rx, dz = c.fz - c.rz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; c.rx = c.fx - dx * base * 2; c.rz = c.fz - dz * base * 2; const yaw = yawTo(dx, dz), turned = turnTo(c.yaw, yaw); c.yaw = yaw;
      if (d > base * 2 + 4) { c.on = null; return; }
      c.x = (c.fx + c.rx) / 2; c.z = (c.fz + c.rz) / 2;
      const spin = c.v > 0.3 ? turned / (c.v * dt) : 0; c.steer += (clamp(Math.atan(spin * base * 2), -0.62, 0.62) - c.steer) * Math.min(1, dt * 7);
      // The body sits on springs: it dips when braking and leans out of the bend.
      const side = clamp(spin * c.v * c.v, -5, 5); c.dipV += (-force * 0.0085 * 60 - c.dip * 60 - c.dipV * 8.5) * dt; c.dip += c.dipV * dt; c.leanV += (-side * 0.011 * 55 - c.lean * 55 - c.leanV * 8) * dt; c.lean += c.leanV * dt;
      let y, pitch, roll = 0;
      if (c.dress) {
        const a = world.floor(c.rx, c.rz, c.y + .8).y, b = world.floor(c.fx, c.fz, c.y + .8).y;
        y = (a + b) / 2; pitch = Math.atan2(b - a, base * 2);
      } else {
        [y, pitch, roll] = stand(world, c.x, c.z, c.yaw, c.y + .8, tyres[c.kind])!;
      }
      c.y += clamp(y - c.y, -6 * dt, 6 * dt);
      c.pitch += (clamp(pitch, -.464, .464) - c.pitch) * Math.min(1, dt * 9);
      c.roll += (clamp(roll, -.3, .3) - c.roll) * Math.min(1, dt * 6);
      if (this.jammed(c, i, dt)) return;
      const soon = c.curve ?? (c.next && Math.abs(c.next.from - c.s) < 32 ? c.next : null); c.blink = soon && Math.abs(soon.turn) > 0.5 ? Math.sign(soon.turn) : 0;
      c.parts[0] = c.x; c.parts[1] = c.z; c.parts[2] = c.yaw; c.parts[3] = c.len / 2;
      if (saved) this.yieldTo(c, saved, me);
      if (c.dress) { // Those on two wheels lean into the bend, and put a foot down when they stop.
        const bank = clamp(-Math.atan((spin * c.v * c.v) / 9.81), -0.4, 0.4), bike = c.sort === 'bike'; c.lean += (bank - c.lean) * Math.min(1, dt * 6);
        c.act.to(bike ? (c.v < 0.5 ? 'wait' : 'ride') : 'scoot', bike ? 0.75 : 0); c.act.step(dt, force < -0.3 || c.pitch < -0.045 ? 0 : (c.v * dt) / 5.2);
        return;
      }
      this.draw(c);
    };
    this.all.forEach((c, i) => { move(c, i); note(c, i); });
    if (this.tick % 20 === 0) this.untangle(me);
    this.show();
  }
  private yieldTo(c: Car, saved: Car, me: { x: number; y: number; z: number; yaw: number }) {
    const p = { x: me.x, z: me.z, bike: me };
    if (this.touch(c, p, SHOULDER, me.y, false) > 1e-7) Object.assign(c, saved, { v: 0, brake: 1, blocked: 0 });
  }
  private draw(c: Car) { this.fleet.moving.push({ who: c, seed: c.seed, kind: c.kind, colour: this.coat(c), x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, roll: c.roll, rolled: c.rolled, brake: c.brake, driver: this.streets.world.region.left ? 1 : -1, taxi: c.taxi, dip: c.dip, lean: c.lean, steer: c.steer, blink: c.blink }); }
  private coat(c: Car) { return c.taxi ? this.coats[c.taxi - 1] : paintOf(c.kind, c.seed); }
  /** The cars on the ramps, for the stream. */
  ramps(): Other[] { const out: Other[] = []; for (const c of this.all) if (c.on && flows(c.on.road)) out.push({ x: c.x, y: c.y, z: c.z, yaw: c.yaw, v: c.v, long: c.len, wide: c.wide }); return out; }
  /** Takes over a car that comes down a ramp, right where it is. */
  take(o: Other & { kind: number; seed: number; taxi: number; rolled: number; pitch: number }): boolean {
    const c = this.all.find((c) => c.slot >= DOWN && c.sort === 'car' && !c.on), dx = Math.sin(o.yaw), dz = -Math.cos(o.yaw); if (!c || !this.fleet.ready) return false;
    // The car is already here. A follower stops 1.9 m behind and cannot make more room.
    if (this.all.some((q) => {
      const x = q.x - o.x, z = q.z - o.z;
      if (!q.on || Math.abs(q.y - o.y) >= 3 || x * x + z * z >= ((q.len + o.long) / 2 + 0.5) ** 2) return false;
      // The queue in the next lane need not move for the handover.
      return Math.abs(x * dz - z * dx) < (q.wide + o.wide + q.len * Math.abs(Math.sin(q.yaw - o.yaw))) / 2 + 0.25;
    })) return false;
    let best = 3, on: Path | null = null, s = 0, off = 0;
    for (const p of this.streets.close) if (flows(p.road)) { const e = this.nearest(p, o.x, o.z), q = this.streets.at(p, e, 0), side = (o.z - q.z) * q.dx - (o.x - q.x) * q.dz, d = Math.max(Math.hypot(o.x - q.x, o.z - q.z) - p.road.half, Math.abs(q.y - o.y) - 2, 0); if (d < best && (q.dx * dx + q.dz * dz) * (p.road.oneway ? 1 : Math.sign(q.dx * dx + q.dz * dz)) > 0.8) { best = d; on = p; s = e; off = side; } }
    if (!on) return false;
    const q = this.streets.at(on, s, 0), dir = q.dx * dx + q.dz * dz > 0 ? 1 : -1; c.kind = o.kind; c.seed = o.seed; c.taxi = o.taxi; this.fit(c); const b = c.base;
    Object.assign(c, { on, s: s + b * dir, dir, off, curve: null, next: null, asked: false, joins: false, x: o.x, y: o.y, z: o.z, fx: o.x + dx * b, fz: o.z + dz * b, rx: o.x - dx * b, rz: o.z - dz * b, yaw: o.yaw, v: o.v, want: Math.max(9, Math.min(15, o.v)), rolled: o.rolled, pitch: o.pitch, stuck: 0, blocked: 0, still: 0, give: 0, back: 0, first: undefined, stop: 0, blink: 0, dip: 0, lean: 0, dipV: 0, leanV: 0, steer: 0, rest: 0, served: [1e9, 0], parts: [o.x, o.z, o.yaw, c.len / 2] });
    this.bounds.length = 0;
    // The stream hands over after the other cars have already been drawn.
    this.draw(c); return true;
  }
  /** Recycle a stalled vehicle only when the whole of it is out of sight. */
  private jammed(c: Car, i: number, dt: number): boolean {
    c.stuck = c.v < 0.2 && (!c.stop || this.props.go(c.yaw)) && c.rest <= 0 ? c.stuck + dt : 0;
    // Red pauses the count. Otherwise a stationary loop at a light can
    // outlast any number of greens without ever reaching the limit.
    c.blocked = c.waiting && c.v < 0.2 && c.rest <= 0 ? c.blocked + (c.stuck ? dt : 0) : 0;
    if (!c.stop && c.stuck > 14 + (i % 7) && !this.eye.in(c.x, c.y, c.z, c.len)) { c.on = null; c.stuck = 0; return true; }
    return false;
  }
  /** Buses, trams and vans: every axle goes where the first one has been. */
  private haul(c: Car, dt: number) {
    const { world } = this.streets, sections = this.transit.coaches!.models[c.make!.model], t = c.trail!, y = world.floor(c.fx, c.fz, c.y + 0.8).y; c.pitch += clamp(y - c.pitch, -5 * dt, 5 * dt); if (Math.abs(c.pitch - y) > 1.5) c.pitch = y;
    t.add(c.fx, c.pitch, c.fz); c.parts.length = 0;
    sections.forEach((s, i) => { const a = t.at(s.from), b = t.at(s.to), dx = a[0] - b[0], dz = a[2] - b[2], l = Math.hypot(dx, dz) || 1, mid = (s.ends[0] + s.ends[1]) / 2, x = a[0] - (dx / l) * mid, z = a[2] - (dz / l) * mid, yaw = yawTo(dx, dz); c.parts.push(x, z, yaw, (s.ends[1] - s.ends[0]) / 2); if (!i) { const spin = turnTo(c.yaw, yaw) / Math.max(0.02, c.v * dt); c.steer += (clamp(c.v > 0.3 ? spin * 4 : 0, -0.6, 0.6) - c.steer) * Math.min(1, dt * 5); c.x = x; c.z = z; c.y = a[1]; c.yaw = yaw; } });
    if (this.jammed(c, c.slot, dt)) return;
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
