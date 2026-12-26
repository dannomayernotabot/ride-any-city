import * as THREE from 'three';
import { phone } from '../machine';
import { clamp, hash, smooth } from '../shared/geo';
import { THING } from '../shared/types';
import { Dogs, prams } from './animals';
import type { Eye } from './many';
import { world as shared } from './materials';
import { Act, Crowd, dress, type Dress, unlike } from './people';
import { type Doing, KID, STRIDE } from './poses';
import type { Props } from './props';
import type { Station } from './skiwear';
import { band, type Path, pivot, sideOf, type Streets, turnTo, yawTo } from './streets';
import { bit } from './wear';

/** job: walks, runs, stands somewhere, or stands in a group and talks. */
interface Walker { on: Path | null; job: 'walk' | 'run' | 'stand' | 'talk'; /** How they walk, and how they stand when they have to wait. */ way: Doing; rest: Doing; s: number; dir: number; x: number; y: number; z: number; yaw: number; v: number; want: number; off: number; seed: number; /** How far they still step to the side, out of your way. */ aside: number; halt: boolean; act: Act; dress: Dress; more: number; look: number; /** On which side they pass the cyclist, and for how many seconds they have found no way. */ side: number; stuck: number; /** How the ground slopes to the front and to the right. */ slope: [number, number]; slab?: number; /** Whom they stand with, and which one of them they are. */ mates: Walker[] }
/** Somebody on a bench or a chair. They come with the seat, and go with it. */
interface Sitter { x: number; y: number; z: number; yaw: number; act: Act; dress: Dress; more: number; look: number; seen: number; /** Who sits across the table. */ to?: Sitter; table: boolean; seed: number }
/** A place where people wait for something, and what they look at. */
export interface Spot { x: number; z: number; yaw: number; many: number }
export interface Me { x: number; y: number; z: number; yaw: number; v: number; /** On a bridge. */ deck?: boolean }

const CARRY = bit('skis') | bit('board');
const BOOTS: Partial<Record<Doing, Doing>> = { walk: 'bootWalk', stroll: 'bootStroll', sip: 'bootSip', text: 'bootText' };
const inBoots = (m: Walker) => m.dress.ink[3] > 7;
const pose = (m: Walker, doing: Doing) => inBoots(m) ? BOOTS[doing] ?? doing : doing;
const REST: Partial<Record<Doing, Doing[]>> = { walk: ['standL', 'standR', 'standL', 'folded'], stroll: ['pockets'], sip: ['drink'], text: ['read'], leash: ['standL'], push: ['push'], shelter: ['brolly'], run: ['standR'] };
export const HOLDS: Partial<Record<Doing, number>> = { sip: bit('cup'), drink: bit('cup'), sitCup: bit('cup'), curb: bit('cup'), text: bit('phone'), read: bit('phone'), sitText: bit('phone'), snap: bit('phone'), shelter: bit('umbrella'), brolly: bit('umbrella') };
const one = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];

/** Everybody on foot. They only exist near the rider and start again somewhere else when left behind. */
export class Walkers {
  readonly group = new THREE.Group(); readonly crowd: Crowd;
  all: Walker[] = []; private sitters = new Map<string, Sitter>(); private dogs = new Dogs(24); private prams = prams(24);
  private tick = 0; private here = 0; private many = 0; private wait = 0; private time = 0;
  /** Where people wait: src/scene/transit.ts puts its stops here. */ spots: Spot[] = [];
  private snow?: typeof import('./skiwear'); private lifts: Station[] = []; private paths: Path[] = [];
  private banks: { p: Path; i: number }[] = []; private places = 0;
  private queue: Omit<Spot, 'many'>[] = [];
  private night = false; private lastX = 0; private lastZ = 0;
  constructor(private streets: Streets, private props: Props, eye: Eye, private most: number, /** How many wear a jacket. */ readonly chill: number) {
    const winter = !!streets.world.region.snow;
    if (winter && most) void import('./skiwear').then(s => { this.snow = s; this.lifts = s.stations(streets.world.origin); });
    this.crowd = new Crowd(most + 120, eye, () => { for (let i = 0; i < most; i++) this.all.push(this.blank(i)); }, winter);
    this.group.add(this.crowd.group, this.dogs.mesh, this.prams.mesh);
  }
  private blank(i: number): Walker { const seed = hash(i, 77); return { on: null, job: 'walk', way: 'walk', rest: 'standL', s: 0, dir: 1, x: 0, y: 0, z: 0, yaw: 0, v: 0, want: 0, off: 0, seed, aside: 0, halt: false, side: 0, stuck: 0, act: new Act(hash(i, 78)), dress: dress(seed, this.crowd.cast[i % this.crowd.cast.length], i % this.crowd.cast.length, this.chill), more: 0, look: 0, slope: [0, 0], mates: [] }; }
  forget(alive: (p: Path) => Path | null) { for (const m of this.all) if (m.on) m.on = alive(m.on); }
  private resort(x: number, z: number) {
    let d = 260 ** 2;
    for (const [a, b] of this.lifts) d = Math.min(d, (x - a) ** 2 + (z - b) ** 2);
    return 1 - smooth(145, 260, Math.sqrt(d));
  }
  /** How many there should be: once a second, when the streets have been counted. */
  count(busy: number, x: number, z: number) {
    this.paths = this.streets.walks;
    // At small hills the last stretch from the car park is a service lane without a sidewalk.
    if (this.snow && !phone && !this.paths.length && this.resort(x, z)) {
      this.paths = [];
      for (const { data } of this.streets.world.around(x, z, 130)) for (const road of data.roads) {
        if (road.rank !== 1 || road.bridge) continue;
        const p = road.pts, s = [0]; let near = false;
        for (let i = 3; i < p.length; i += 3) {
          s.push(s[s.length - 1] + Math.hypot(p[i] - p[i - 3], p[i + 2] - p[i - 1]));
          if (Math.hypot(p[i] - x, p[i + 2] - z) < 125 && this.resort(p[i], p[i + 2])) near = true;
        }
        if (near && s[s.length - 1] > 8) this.paths.push({ road, s, len: s[s.length - 1] });
      }
    }
    if (this.snow && !phone) this.queue = this.snow.entrance(this.streets.world, this.lifts, x, z);
    // A bank can go on for a kilometre. Count only the part in sight, not
    // the whole path, and give it a share of the same people as the streets.
    this.banks = [];
    let closest = Infinity, length = 0;
    for (const p of this.streets.banks) {
      const a = p.road.pts;
      for (let i = 1; i < p.s.length; i++) {
        const d = Math.hypot(a[i * 3] - x, a[i * 3 + 2] - z);
        if (d > 145) continue;
        closest = Math.min(closest, d);
        this.banks.push({ p, i }); length += p.s[i] - p.s[i - 1];
      }
    }
    const share = 1 - smooth(24, 105, closest), limit = this.most * (.5 + .5 * busy);
    this.places = Math.floor(share * Math.min(limit * .7, length / 7.2) * (shared.night.value > .5 ? .36 : 1));
    this.many = this.paths.reduce((a, p) => a + Math.min(p.len, 260) / (p.road.verge ? 45 : p.road.rank === 1 && !p.road.walk ? 18 : p.road.walk > 2.4 || !p.road.rank ? 5 : 9), 0) * (0.7 + 2.3 * busy);
  }
  private stroll(m: Walker, index: number, me: Me) {
    const last = this.all[index - 1], pair = index % 2 && m.seed < .7 && last.on?.bank && last.job === 'walk' ? last : null;
    for (let go = 0; go < 8; go++) {
      const { p, i } = one(this.banks), b = p.bank!, k = 4 * i;
      const friend = go === 0 ? pair : null, on = friend?.on ?? p;
      const s = friend?.s ?? p.s[i - 1] + (.1 + .8 * Math.random()) * (p.s[i] - p.s[i - 1]);
      const dir = friend?.dir ?? (Math.random() < .5 ? 1 : -1);
      const rest = !friend && b[k - 1] && b[k + 3] && Math.random() < .12, sit = rest && Math.random() < .6;
      const room = Math.min(1.2, Math.min(b[k - 2], b[k + 2]) - .55);
      const off = friend ? (friend.off > 0 ? Math.min(-.24, friend.off - .74) : Math.max(.24, friend.off + .74))
        : rest ? (sit ? -.1 : .23) : (Math.random() * 2 - 1) * room;
      const q = this.streets.at(on, s, off, !!rest), d = Math.hypot(q.x - me.x, q.z - me.z);
      if (d < 6 || d > 145 || !this.free(q.x, q.z, m, friend ? .56 : 1.9)) continue;
      const child = !!friend && Math.random() < .4;
      m.dress = unlike(friend ? [friend.dress] : [], this.crowd.cast, this.chill, [], child);
      if (child) { m.dress.size = KID; m.dress.head = .26; m.dress.kit &= ~bit('purse'); }
      m.mates = []; m.more = m.side = m.stuck = m.aside = 0; m.halt = false; m.slope = [0, 0];
      m.on = on; m.x = q.x; m.y = q.y; m.z = q.z; m.s = s; m.dir = dir; m.off = off;
      if (rest) {
        m.job = 'stand'; m.yaw = yawTo(-q.dz, q.dx); m.v = m.want = 0;
        m.rest = sit ? 'curb' : one<Doing>(['snap', 'pockets', 'drink']);
        if (sit) { m.y -= .14 * m.dress.size; m.dress.kit &= ~(bit('pack') | bit('purse')); }
        m.act = new Act(m.seed, m.rest);
      } else {
        m.job = 'walk'; m.yaw = yawTo(q.dx * dir, q.dz * dir); m.v = m.want = friend?.want ?? .88 + Math.random() * .5;
        m.way = child ? 'walk' : one<Doing>(['walk', 'walk', 'stroll', 'stroll', 'sip']);
        m.rest = one(REST[m.way]!); m.act = new Act(m.seed, m.way);
      }
      return;
    }
  }
  /** Put the load in the same hand through every step, stop and turn. */
  private wrap(m: Walker) {
    const { who } = m.dress, p = this.crowd.cast[who], walk = m.job === 'walk', here = this.resort(m.x, m.z), seed = m.seed;
    if (!walk) {
      m.way = 'walk';
      if (m.rest === 'skisWait' || m.rest === 'boardWait') m.rest = 'pockets';
    }
    // The skirt and pointed shoes are part of the scan. Keep them in town clothes.
    const ski = !this.night && !p.wild && p.id !== 'f018' && m.way !== 'leash' && hash(seed * 1e6, 40) < .89 * here;
    if (walk && (ski || inBoots(m))) m.v = m.want = ski ? .76 + seed * .23 : 1.15;
    m.dress = dress(seed, p, who, 1);
    this.snow!.outfit(m.dress, p, seed, ski, hash(seed * 1e6, 41) < (walk ? .59 : .42));
    if (m.dress.kit & CARRY) {
      const board = !!(m.dress.kit & bit('board'));
      m.way = board ? 'board' : 'skis'; m.rest = board ? 'boardWait' : 'skisWait';
    } else if (m.way === 'skis' || m.way === 'board') {
      m.way = 'stroll'; m.rest = 'pockets';
    }
    m.slab = undefined; m.act = new Act(m.act.t, walk ? pose(m, m.way) : m.rest);
  }

  private spawn(m: Walker, i: number, me: Me, near: number, far: number, busy: number) {
    const { streets, snow } = this, rain = !snow && shared.wet.value > 0.8;
    m.mates = []; m.more = 0; if (m.dress.head) m.dress = this.blank(i).dress;
    // A station can load after the first street walkers. Fill empty places by
    // the ramp even then, keeping the rider and the gates clear.
    while (this.queue.length && this.paths.length) {
      const { x, z, yaw } = this.queue.pop()!, d = Math.hypot(x - me.x, z - me.z), w = streets.world;
      if (d < 3 || d > Math.min(far, 85) || !this.free(x, z, m, 1.6)) continue;
      if (w.wet(x, z) || w.indoors(x, z) || w.surface(x, z) === 'road' || w.push({ x, z }, 1)) continue;
      this.post(m, x, z, yaw, one<Doing>(['standL', 'pockets', 'read', 'folded']), this.paths[0]); return;
    }
    // Some wait for the bus.
    const spot = this.spots.length && Math.random() < (snow && this.resort(me.x, me.z) ? .48 : .2) ? one(this.spots) : null, there = spot && Math.hypot(spot.x - me.x, spot.z - me.z);
    if (spot && this.paths.length && there! > near && there! < far && this.all.filter((o) => o.on && Math.hypot(o.x - spot.x, o.z - spot.z) < 4).length < spot.many) {
      const a = (Math.random() - 0.5) * 5, b = Math.random() * 1.1, x = spot.x + Math.cos(spot.yaw) * a - Math.sin(spot.yaw) * b, z = spot.z + Math.sin(spot.yaw) * a + Math.cos(spot.yaw) * b;
      if (this.free(x, z, m, snow ? 1.15 : 0.6)) { this.post(m, x, z, spot.yaw + (Math.random() - 0.5) * 1.2, rain && Math.random() < 0.6 ? 'brolly' : one<Doing>(['read', 'read', 'standL', 'pockets', 'drink', 'folded']), this.paths[0]); return; }
    }
    for (let go = 0; go < 6 && this.paths.length; go++) {
      const p = one(this.paths), r = p.road, lane = snow && r.rank === 1 && !r.walk;
      // Where homes stand behind lawns few people are about.
      if (r.verge && Math.random() < 0.8) continue;
      const s = Math.random() * p.len, dir = Math.random() < 0.5 ? 1 : -1, [lo, hi] = band(r), off = !r.rank ? lo + Math.random() * (hi - lo) : (Math.random() < 0.5 ? 1 : -1) * (r.half + (r.verge ? r.verge + 0.35 + Math.random() * 0.8 : 0.5 + r.walk * (0.28 + Math.random() * (0.4 + 0.12 * busy)))), q = streets.at(p, s, off), d = Math.hypot(q.x - me.x, q.z - me.z);
      if (d < near || d > far || (!lane && !streets.paved(r, q.x, q.z))) continue;
      const base = snow && this.resort(q.x, q.z) > .25;
      if (snow && (!this.free(q.x, q.z, m, base ? 1.45 : .8) || streets.world.push({ x: q.x, z: q.z }, .46))) continue;
      if (lane && (streets.world.wet(q.x, q.z) || streets.world.indoors(q.x, q.z))) continue;
      const k = Math.random(), quiet = !base && (r.verge > 0 || busy < 0.12), side = Math.sign(off) || 1;
      if (!quiet && k < (base ? .22 : .13) && (r.walk > 2 || (base && !r.rank))) { // Friends who have met: they stand in a ring.
        const n = 2 + (Math.random() < 0.45 ? 1 : 0) + (Math.random() < 0.15 ? 1 : 0), turn = Math.random() * 6.28, group: Walker[] = [m];
        for (let j = i + 1; group.length < n && j < (snow ? Math.min(this.all.length, this.many, this.most * (.5 + .5 * busy)) : this.all.length); j++) if (!this.all[j].on) group.push(this.all[j]);
        const R = (base ? .68 : .36) + .1 * group.length;
        const room = group.every((_, j) => {
          const a = turn + (j / group.length) * 6.28, x = q.x + Math.sin(a) * R, z = q.z - Math.cos(a) * R;
          return streets.paved(r, x, z) && (!base || (this.free(x, z, m, 1.25) && !streets.world.push({ x, z }, .55)));
        });
        if (room && (!snow || group.length > 1)) { group.forEach((w, j) => { const a = turn + (j / group.length) * 6.28 + (Math.random() - 0.5) * 0.3; w.more = 0; this.post(w, q.x + Math.sin(a) * R, q.z - Math.cos(a) * R, a + Math.PI, one<Doing>(rain ? ['brolly', 'pockets'] : ['standL', 'standR', 'pockets', 'folded', 'drink']), p); w.job = 'talk'; w.mates = group; }); return; }
      }
      if (!quiet && k < (base ? .34 : .24)) { // Someone who stands at the wall or at the kerb.
        const wall = Math.random() < 0.7, o = r.rank ? side * (wall ? r.half + r.walk - 0.35 : r.half + r.verge + 0.55) : off, at = streets.at(p, s, o), face = yawTo(at.dz * side, -at.dx * side) + (Math.random() - 0.5) * 1.4;
        if (streets.paved(r, at.x, at.z) && this.free(at.x, at.z, m, base ? 1.3 : .7) && (!base || !streets.world.push({ x: at.x, z: at.z }, .46))) { this.post(m, at.x, at.z, face, rain && Math.random() < 0.5 ? 'brolly' : one<Doing>(['read', 'read', 'drink', 'pockets', 'folded', 'standR']), p); return; }
      }
      const run = !snow && !rain && Math.random() < (quiet ? 0.2 : 0.045), t = Math.random(), [a, b] = quiet ? [0.24, 0.31] : [0.05, 0.08];
      m.way = run ? 'run' : t < (snow ? .065 : a) ? 'leash' : !snow && t < b ? 'push' : rain && t < 0.55 ? 'shelter' : t < 0.32 ? 'stroll' : t < 0.42 ? 'sip' : t < 0.53 ? 'text' : 'walk'; m.job = run ? 'run' : 'walk'; m.rest = one(REST[m.way]!);
      const who = i % this.crowd.cast.length; if (Math.random() < 0.6) m.seed = Math.random(); m.dress = dress(m.seed, this.crowd.cast[who], who, this.chill, run);
      Object.assign(m, { on: p, s, dir, off, x: q.x, z: q.z, y: streets.ground(q.x, q.z), yaw: yawTo(q.dx * dir, q.dz * dir), aside: 0, halt: false, want: run ? 2.5 + Math.random() * 0.8 : (m.way === 'text' ? 0.9 : 1.1) + Math.random() * 0.5 }); m.v = m.want; m.act.to(m.way); return;
    }
  }
  private free = (x: number, z: number, m: Walker, r: number) => !this.all.some((o) => o !== m && o.on && Math.hypot(o.x - x, o.z - z) < r);
  /** Puts somebody somewhere to stay. */
  private post(m: Walker, x: number, z: number, yaw: number, rest: Doing, on: Path) { Object.assign(m, { on, job: 'stand', x, z, y: this.streets.ground(x, z), yaw, v: 0, want: 0, rest, aside: 0, halt: false }); m.act.to(rest, Math.random()); }
  /** How far somebody is from the cyclist, who is as long as the bike, and which way leads away from it. */
  private off = (me: Me, x: number, z: number) => {
    const s = Math.sin(me.yaw), c = -Math.cos(me.yaw), k = clamp((x - me.x) * s + (z - me.z) * c, -0.7, 0.8), dx = x - me.x - s * k, dz = z - me.z - c * k, d = Math.hypot(dx, dz);
    return d > 1e-3 ? { d, x: dx / d, z: dz / d } : { d, x: -c, z: s };
  };
  /** Walks on around the cyclist, or waits when there is no room. dx, dz: the way of the street here. Gives back how fast one may go, as a share. */
  private round(f: Walker, me: Me, dx: number, dz: number, dt: number): number {
    const r = f.on!.road, s = Math.sin(me.yaw), c = -Math.cos(me.yaw); let near = Infinity, far = -Infinity, low = Infinity, high = -Infinity;
    // The bike as it lies in their way: how far ahead it begins and ends, and from where to where it reaches across.
    for (const k of [-0.7, 0.8]) { const x = me.x + s * k - f.x, z = me.z + c * k - f.z, a = (x * dx + z * dz) * f.dir, b = z * dx - x * dz; near = Math.min(near, a); far = Math.max(far, a); low = Math.min(low, b); high = Math.max(high, b); }
    const room = 0.74, ahead = near - room, lies = low - room < 0 && high + room > 0, sees = 2.6 + f.want * 0.7;
    if (far < -0.35 || ahead > sees || !lies) { if (far < -0.35 || ahead > sees) f.side = 0; f.stuck = 0; return 1; }
    const [w, e] = band(r), side = sideOf(r, f.off), fits = (by: number) => { const to = side * (f.off + by), q = this.streets.at(f.on!, clamp(f.s + f.dir * Math.max(0, near), 0, f.on!.len), f.off + by); return f.on!.bank ? Math.abs(to) <= .56 : to > w - 0.25 && to < Math.max(w, e) + 0.3 && this.streets.paved(r, q.x, q.z); };
    const ways = [low - room, high + room], [a, b] = ways.map(fits);
    if (!f.side || !(f.side < 0 ? a : b)) f.side = a && (!b || -ways[0] < ways[1]) ? -1 : b ? 1 : 0;
    // So fast that they can still stop in front of it. Nowhere to go: they do stop, and after a while they turn back.
    const brake = Math.min(1, Math.sqrt(5 * Math.max(0, ahead - 0.12)) / f.want);
    if (!f.side) { if (ahead < 0.35 && (f.stuck += dt) > 2.5 + f.seed * 3) { f.stuck = 0; f.dir *= -1; } return brake; }
    f.aside = ways[f.side < 0 ? 0 : 1]; f.stuck = 0;
    // Close by they first step to the side and only then go on.
    return Math.min(brake, clamp((ahead - 0.1) / Math.max(0.25, Math.abs(f.aside) * f.want * 0.85), 0, 1));
  }
  /** Goes along with somebody, side by side. */
  private join(m: Walker, o: Walker) {
    if (o.job !== 'walk' || !o.on || o.on.bank || m.dress.head || o.way === 'leash' || o.way === 'push' || o.way === 'shelter') return false;
    const r = o.on.road, s = sideOf(r, o.off), [a, b] = band(r), space = this.snow ? .96 : .72, way = s * o.off + space < b ? 1 : -1, off = o.off + s * way * space;
    if (s * o.off + way * space < a) return false;
    const q = this.streets.at(o.on, o.s, off);
    if (this.snow && (!this.free(q.x, q.z, m, .68) || this.streets.world.push({ x: q.x, z: q.z }, .46))) return false;
    Object.assign(m, { on: o.on, job: 'walk', way: one<Doing>(['walk', 'walk', 'stroll', 'sip']), s: o.s, dir: o.dir, off, x: q.x, y: o.y, z: q.z, yaw: o.yaw, v: o.v, want: o.want, aside: 0, halt: false, more: 0, mates: [m, o] });
    m.rest = one(REST[m.way]!); m.act.to(m.way); return true;
  }
  /** Somebody who comes out of a door goes on along the street like everybody else. Says whether there is a way for them. */
  adopt(who: Dress, act: Act, way: Doing, rest: Doing, x: number, y: number, z: number, yaw: number, v: number): boolean {
    const on = (p: Path) => {
      const a = p.road.pts, [lo, hi] = band(p.road);
      for (let i = 3; i < a.length; i += 3) {
        const k = i / 3, l = p.s[k] - p.s[k - 1] || 1, dx = (a[i] - a[i - 3]) / l, dz = (a[i + 2] - a[i - 1]) / l, ex = x - a[i - 3], ez = z - a[i - 1], t = ex * dx + ez * dz, off = ez * dx - ex * dz, s = sideOf(p.road, off), dir = dx * Math.sin(yaw) - dz * Math.cos(yaw);
        if (t >= 0 && t <= l && s * off > lo - 0.8 && s * off < hi + 1.6 && Math.abs(dir) > 0.7) return { on: p, s: p.s[k - 1] + t, off, aside: s * clamp(s * off, lo, Math.max(lo, hi)) - off, dir: dir > 0 ? 1 : -1 };
      }
      return null;
    };
    const m = this.all.find((o, i) => i >= this.places && !o.on), at = m && this.streets.walks.map(on).find((q) => q); if (!m || !at) return false;
    Object.assign(m, at, { job: 'walk', way, rest, x, y, z, yaw, v, want: 1.15, halt: false, more: 0, look: 0, mates: [], dress: who, act }); return true;
  }
  /** Go around people waiting on the way to the lift. Leave room for the tail behind their shoulder too. */
  private pass(f: Walker) {
    const p = f.on!, r = p.road, [lo, hi] = band(r);
    if (hi <= lo || Math.abs(f.aside) > .1) return;
    const q = this.streets.at(p, f.s, 0), side = sideOf(r, f.off);
    let nearest = 2.7, move = 0;
    for (const o of this.all) {
      if (!o.on || o === f) continue;
      const x = o.x - f.x, z = o.z - f.z;
      if (Math.abs(x) > 3 || Math.abs(z) > 3) continue;
      const d = (x * q.dx + z * q.dz) * f.dir, off = z * q.dx - x * q.dz;
      if (d < 0 || d >= nearest || Math.abs(off) > .82) continue;
      const out = Math.abs(off) < .2 ? f.dir : off < 0 ? 1 : -1;
      for (const sign of [out, -out]) {
        const by = off + sign * .99, at = side * (f.off + by);
        if (at < lo || at > hi) continue;
        nearest = d; move = by; break;
      }
    }
    f.aside = move;
  }
  /** At the end of a street: go on along whichever leads most nearly straight ahead. */
  private onward(m: Walker): boolean {
    const p = m.on!; let best = 0.6, to: { p: Path; dir: number } | null = null;
    for (const n of this.streets.next(p, m.dir)) if (!n.p.road.bridge && !n.p.road.rank === !p.road.rank && !(n.p.road.rank > 0 && n.p.road.walk < 0.9) && Math.abs(n.turn) < best) { best = Math.abs(n.turn); to = n; }
    if (!to) return false;
    const r = to.p.road, same = to.dir === m.dir ? 1 : -1;
    m.on = to.p; m.dir = to.dir; m.s = m.dir > 0 ? 0 : m.on.len;
    if (!r.rank) { m.off = clamp(m.off * same, ...band(r)); return true; }
    // They change over to the sidewalk of the new street step by step, if it lies farther from the kerb or closer to it.
    const s = Math.sign(m.off) * same, now = r.half + Math.abs(m.off) - p.road.half, least = r.half + r.verge + 0.4;
    m.off = s * now; m.aside = s * (clamp(now, least, Math.max(least, r.half + r.walk - 0.3)) - now); return true;
  }
  /** Goes over from a street without cars to the sidewalk that lies across its end, or from a sidewalk into such a street. */
  private turnOff(m: Walker): boolean {
    const from = m.on!.road.rank;
    for (const p of this.streets.walks) if (p !== m.on && !p.road.rank !== !from) {
      const a = p.road.pts, [lo, hi] = band(p.road);
      for (let i = 3; i < a.length; i += 3) {
        const k = i / 3, l = p.s[k] - p.s[k - 1] || 1, dx = (a[i] - a[i - 3]) / l, dz = (a[i + 2] - a[i - 1]) / l, ex = m.x - a[i - 3], ez = m.z - a[i - 1], t = ex * dx + ez * dz, off = ez * dx - ex * dz, s = sideOf(p.road, off);
        if (t < 0 || t > l || s * off < lo - 0.8 || s * off > hi + 1.6) continue;
        const along = p.s[k - 1] + t;
        // Into the street, not back out of it onto the road.
        Object.assign(m, { on: p, s: along, off, aside: s * clamp(s * off, lo, Math.max(lo, hi)) - off, dir: from ? (along < p.len / 2 ? 1 : -1) : Math.random() < 0.5 ? 1 : -1 }); return true;
      }
    }
    return false;
  }
  /** At the kerb: cross if the pavement goes on over there and the light is green, or else turn back. */
  private kerb(f: Walker) {
    const { streets } = this, r = f.on!.road, left = f.dir > 0 ? f.on!.len - f.s : f.s, paved = (s: number) => { const a = streets.at(f.on!, clamp(f.s + f.dir * s, 0, f.on!.len), f.off); return streets.paved(r, a.x, a.z); };
    f.halt = false;
    if (paved(0) && !paved(0.9)) {
      let over = false; for (let s = 3; s < (r.rank ? 24 : left) && !over; s += 1.5) over = streets.paved(r, f.x + Math.sin(f.yaw) * s, f.z - Math.cos(f.yaw) * s);
      if (over) this.props.signalsNear(f.x, f.z, 24, () => { if (!this.props.go(f.yaw)) f.halt = true; }); else if (!r.rank) { if (!this.turnOff(f)) f.dir *= -1; } else if (f.s > 3 && left > 3) f.dir *= -1;
    } else if (r.rank && Math.random() < 0.006) this.turnOff(f);
  }
  /** Where somebody on foot is on the roadway or about to step on it, so that cars wait. */
  crossing(fn: (x: number, z: number) => void) { for (const f of this.all) if (f.on && f.v > 0.4 && f.y - this.streets.world.land(f.x, f.z) < 0.12 && f.on.road.rank) fn(f.x, f.z); }

  update(dt: number, me: Me, busy: number) {
    const { streets, crowd } = this, cast = crowd.cast;
    if (this.snow) {
      if (Math.hypot(me.x - this.lastX, me.z - this.lastZ) > 100) this.here = 0;
      this.lastX = me.x; this.lastZ = me.z;
      if (this.night !== (shared.night.value > .5)) {
        this.night = shared.night.value > .5;
        for (const f of this.all) if (f.on && !f.on.bank && (inBoots(f) || (!this.night && this.resort(f.x, f.z)))) this.wrap(f);
      }
    }
    this.tick++; this.time += dt; this.dogs.n = 0; this.prams.n = 0;
    if (cast.length && this.paths.length) this.here++;
    const mx = Math.sin(me.yaw), mz = -Math.cos(me.yaw), riding = Math.abs(me.v) > 1.5;
    /** People look at whoever comes riding along, some longer than others. */
    const glance = (f: { x: number; z: number; yaw: number; seed: number }, away: number) => { if (away > 11 || (f.seed * 7) % 1 > 0.7) return 0; const t = -turnTo(f.yaw, yawTo(me.x - f.x, me.z - f.z)); return Math.abs(t) < 1.75 ? clamp(t, -1.15, 1.15) : 0; };
    this.all.forEach((f, i) => {
      const bx = f.x - me.x, bz = f.z - me.z;
      // Whoever you have left behind turns up again farther ahead.
      const bank = i < this.places;
      if (!f.on || bank !== !!f.on.bank || Math.hypot(bx, bz) > (bank ? 150 : bx * mx + bz * mz < 0 ? 85 : 135)) {
        // Bring both members of a pair out on the same tick.
        f.on = null; if (i >= Math.min(this.many + this.places, this.most * (0.5 + 0.5 * busy)) || (this.tick + (bank ? i >> 1 : i)) % 7) return;
        const o = this.all[i - 1], least = this.here < 60 ? 6 : 62;
        if (bank) this.stroll(f, i, me);
        else if (!(i % 2 && f.seed < 0.45 && o.on && Math.hypot(o.x - me.x, o.z - me.z) > least && this.join(f, o))) this.spawn(f, i, me, least, i % 3 && busy > 0.2 && this.here < 60 ? 70 : 125, busy);
        if (!f.on) return;
        if (this.snow && !bank) { if (f.job === 'talk') f.mates.forEach(w => this.wrap(w)); else this.wrap(f); }
      }
      const px = f.x - me.x, pz = f.z - me.z, away = Math.hypot(px, pz), over = px * -mz + pz * mx, ahead = px * mx + pz * mz, coming = riding && ahead > 0 && ahead < 5.5 && Math.abs(over) < 1;
      let look = glance(f, away), doing = f.rest;
      if (f.job === 'stand' || f.job === 'talk') {
        let steps = false; const o = this.off(me, f.x, f.z), level = Math.abs(f.y - me.y) < 1.3;
        if (!bank && level && (o.d < 0.72 || coming)) {
          // Away from the bike, or else to its other side: wherever there is pavement.
          const [x, z] = coming ? [over < 0 ? mz : -mz, over < 0 ? -mx : mx] : [o.x, o.z], to = [[x, z], [-z, x], [z, -x], [-x, -z]].find(([a, b]) => streets.paved(f.on!.road, f.x + a * 0.5, f.z + b * 0.5)), k = dt * (coming ? 1.3 : 0.9);
          if (to) { f.x += to[0] * k; f.z += to[1] * k; steps = true; f.act.step(0, k / (inBoots(f) ? STRIDE : cast[f.dress.who].stride) / f.dress.size); }
        }
        if (f.job === 'talk') { const n = f.mates.length, says = Math.floor(this.time / 5.5 + f.mates[0].seed * 9) % n, who = f.mates[says]; if (who === f) doing = 'talk'; else if (!look || f.seed < 0.5) look = clamp(-turnTo(f.yaw, yawTo(who.x - f.x, who.z - f.z)), -0.9, 0.9); if (who.on !== f.on) { f.on = null; return; } }
        else if (!look) look = 0.5 * Math.sin(this.time * 0.21 + f.seed * 40) * (doing === 'read' ? 0.1 : 1);
        if (f.dress.kit & CARRY) {
          if (steps || (away < 32 && f.slab === undefined)) this.snow!.clearLoad(streets.world, f);
          doing = steps ? f.way : f.rest;
        }
        else if (steps) doing = 'walk';
      } else {
        const slow = !riding && away < 6.5 && Math.abs(f.y - me.y) < 1.3;
        if (!bank && (this.tick + i) % 8 === 0) {
          this.kerb(f);
          if (this.snow && !coming && away < 24 && (!f.on.road.rank || f.on.road.walk > 2)) this.pass(f);
        }
        // People see you coming and make room.
        if (away < 5.5 && coming && Math.abs(f.aside) < 0.05) { const r = f.on.road, [w, e] = band(r), h = streets.at(f.on, clamp(f.s, 0, f.on.len), 0), way = (-h.dz * -mz + h.dx * mx) * (over < 0 ? -1 : 1) > 0 ? 1 : -1, s = sideOf(r, f.off); f.aside = s * clamp(s * (f.off + way * 0.9), w, Math.max(w, e)) - f.off; if (Math.abs(f.aside) < 0.3) f.aside = -way * 0.8; }
        const h = slow ? streets.at(f.on, clamp(f.s, 0, f.on.len), f.off) : null, go = h ? this.round(f, me, h.dx, h.dz, dt) : 1, most = (h ? 0.95 : 1.5) * dt, move = clamp(f.aside, -most, most), was = f.v, stop = f.halt || go === 0, across = Math.abs(move) > 0.25 * dt;
        f.aside -= move; f.off += move; f.v = stop ? Math.max(0, f.v - 3.2 * dt) : Math.min(Math.max(f.want * go, f.v - 3.2 * dt), f.v + 2 * dt); f.s += f.v * dt * f.dir;
        if ((f.dir < 0 ? f.s < 0.5 : f.s > f.on.len - 0.5) && !this.onward(f)) f.dir *= -1;
        const q = streets.at(f.on, clamp(f.s, 0, f.on.len), f.off), x0 = f.x, z0 = f.z; f.x = q.x; f.z = q.z;
        // Whoever steps to the side turns there a little, so that the feet go where the body goes.
        const lean = f.v > 0.3 || across ? clamp(Math.atan2(move / dt, Math.max(h ? 0.35 : 0.8, f.v)), h ? -1.25 : -0.6, h ? 1.25 : 0.6) * f.dir : 0;
        const [by, feet] = pivot(f.yaw, yawTo(q.dx * f.dir, q.dz * f.dir) + lean, dt); f.yaw += by;
        // A line of people can stretch past the usual range for keeping clear of trees and walls.
        if (bank) f.y = q.y;
        else if (away < 60 || streets.world.bystanders.some((g) => g.bodies.length && Math.abs(g.x - q.x) < 40 && Math.abs(g.z - q.z) < 40)) {
          streets.world.push(f, .3);
          if (f.dress.kit & CARRY) this.snow!.clearLoad(streets.world, f);
          f.off += clamp((f.x - q.x) * -q.dz + (f.z - q.z) * q.dx, -1.5 * dt, 1.5 * dt);
        }
        if (f.v > 0.25 || across || feet > 0.12 * dt || (!stop && was <= f.v)) doing = f.way; else if (stop && !look) look = 0.7 * Math.sin(this.time * 0.6 + f.seed * 40);
        f.act.step(0, Math.min(0.2, Math.max(Math.hypot(f.x - x0, f.z - z0), feet)) / (f.way === 'run' ? 2.03 : inBoots(f) ? STRIDE : cast[f.dress.who].stride) / f.dress.size);
      }
      // A sidewalk can spill past the end of a street onto the snow. Leave the village approaches open.
      const pistes = streets.world.pistes;
      if (streets.world.onField(f.x, f.z) || pistes?.at(f.x, f.z)?.kind === 'run') { f.on = null; return; }
      const y = bank ? f.y : streets.ground(f.x, f.z);
      if (!bank && this.snow && away < 32) {
        // A promenade slab can stand a step above a mapped path. Ignore roofs and furniture.
        const w = streets.world;
        if (f.slab === undefined || (this.tick + i) % 6 === 0) {
          const top = f.on.road.rank ? w.floor(f.x, f.z, y).y : w.marks?.(f.x, f.z) ?? -Infinity;
          f.slab = top > y && top < y + (f.on.road.rank ? .8 : .23) ? top - y : 0;
        }
        f.y = y + f.slab;
      } else f.y = Math.abs(f.y - y) > 1 ? y : f.y + (y - f.y) * Math.min(1, dt * 12);
      if (!bank && away < 40 && (this.tick + i) % 6 === 0) { const l = streets.world, a = Math.sin(f.yaw), b = -Math.cos(f.yaw), h = l.land(f.x, f.z); f.slope = [(l.land(f.x + a * 0.4, f.z + b * 0.4) - h) / 0.4, (l.land(f.x - b * 0.3, f.z + a * 0.3) - h) / 0.3]; }
      f.act.to(pose(f, doing), doing === 'talk' ? f.seed : undefined); f.act.step(dt, 0);
      f.look += clamp(look - f.look, -2.6 * dt, 2.6 * dt);
      const kept = HOLDS[f.job === 'talk' ? f.rest : doing] ?? 0;
      crowd.put(f.dress, f.act, f.x, f.y, f.z, f.yaw, away, f.look, kept, 0, 0, f.slope);
      if (away < 80 && f.job === 'walk') {
        if (f.way === 'leash') { const l = streets.world; this.dogs.walk(f.x, f.z, f.yaw, f.seed, f.v, dt, this.time, i, f, (x, z) => l.land(x, z) + l.rise(x, z)); }
        else if (f.way === 'push' && !this.prams.full) { const x = f.x + Math.sin(f.yaw) * 0.86, z = f.z - Math.cos(f.yaw) * 0.86; const n = this.prams.add(x, streets.ground(x, z), z, f.yaw, Math.atan(f.slope[0])); this.prams.follow(n, f, f.yaw, 1); this.prams.tint(n, PRAM[Math.floor(f.seed * 97) % PRAM.length]); }
      }
    });
    if (cast.length) this.sit(dt, me, busy, glance);
    this.dogs.done(); this.prams.done();
  }
  /** Those on the benches and at the tables. */
  private sit(dt: number, me: Me, busy: number, glance: (f: Sitter, away: number) => number) {
    if ((this.wait -= dt) < 0) {
      this.wait = 0.7; const rain = shared.wet.value > 0.8, night = shared.night.value > 0.5;
      this.props.seatsNear(me.x, me.z, 90, (kind, x, y, z, yaw, seed) => {
        const bench = kind === THING.bench.id, share = bench ? (rain ? 0.05 : 0.22 + 0.3 * busy) : (rain ? 0.12 : night ? 0.45 : 0.3 + 0.5 * busy), pair: Sitter[] = [];
        for (const e of [-1, 1]) {
          const k = `${x.toFixed(1)},${z.toFixed(1)},${e}`, h = (n: number) => hash(Math.floor(Math.abs(x * 13.7 + z * 7.3)) + (e > 0 ? 7919 : 0), n); let s = this.sitters.get(k);
          if (h(1) > share) continue;
          if (!s) {
            const lx = e * (bench ? 0.44 : 0.715), lz = bench ? 0.03 : 0, i = Math.floor(h(2) * this.crowd.cast.length), doing = one<Doing>(bench ? ['sit', 'sit', 'sitText', 'sitText'] : ['sitCup', 'sitCup', 'sitText']);
            s = { x: x + Math.cos(yaw) * lx - Math.sin(yaw) * lz, y, z: z + Math.sin(yaw) * lx + Math.cos(yaw) * lz, yaw: yaw + (bench ? 0 : (-e * Math.PI) / 2), act: new Act(h(3)), dress: dress(h(4) + seed * 1e-3, this.crowd.cast[i], i, this.chill), more: HOLDS[doing] ?? 0, look: 0, seen: 0, table: !bench, seed: h(5) };
            // Nobody leans back against their bag.
            s.dress.kit &= ~(bit('pack') | bit('purse')); s.act.to(doing, h(3)); this.sitters.set(k, s);
          }
          s.seen = this.tick; pair.push(s);
        }
        if (pair.length === 2 && !bench) { pair[0].to = pair[1]; pair[1].to = pair[0]; } else for (const s of pair) s.to = undefined;
      });
      for (const [k, s] of this.sitters) if (s.seen !== this.tick) this.sitters.delete(k);
    }
    for (const s of this.sitters.values()) {
      const away = Math.hypot(s.x - me.x, s.z - me.z), g = glance(s, away);
      if (s.to) { const first = s.seed > s.to.seed, now = Math.floor(this.time / 6.5 + (first ? s.seed : s.to.seed) * 9) % 2 === (first ? 0 : 1); s.act.to(now ? 'sitTalk' : 'sitCup', s.seed); }
      s.act.step(dt, 0); s.look += clamp(g - s.look, -2.2 * dt, 2.2 * dt);
      this.crowd.put(s.dress, s.act, s.x, s.y, s.z, s.yaw, away, s.look, s.act.doing === 'sitTalk' ? bit('cup') : s.more);
    }
  }
  /** Keeps a point out of people. */
  push(p: { x: number; z: number }, r: number, y: number): number {
    let hit = 0;
    for (const f of this.all) {
      const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz), k = 0.24 + r * 0.6 - d;
      if (!f.on || k <= 0 || Math.abs(f.y - y) > 1.2) continue;
      p.x += d ? (dx / d) * k : k; p.z += d ? (dz / d) * k : 0; hit = Math.max(hit, k);
    }
    return hit;
  }
  close() { this.crowd.close_(); for (const m of [this.dogs, this.prams]) { m.mesh.geometry.dispose(); (m.mesh.material as THREE.Material).dispose(); m.mesh.dispose(); } }
}
const PRAM = [0x22262b, 0x3a4a5c, 0x5b5f62, 0x4a3a34, 0x2f4a44].map((c) => new THREE.Color(c));
