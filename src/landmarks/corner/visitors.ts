import { clamp } from '../../shared/geo';
import { world as shared } from '../../scene/materials';
import { Act, type Dress, type Person, unlike } from '../../scene/people';
import { type Doing, HAND, KID } from '../../scene/poses';
import { pivot, turnTo, yawTo } from '../../scene/streets';
import { HOLDS, type Me, type Walkers } from '../../scene/walkers';
import { bit, type Item } from '../../scene/wear';
import type { Site } from '.';

/** What people do who wait or look at something. Each has two or three of these ways and changes between them now and then. */
const WAYS: Doing[][] = [['read', 'read', 'standR'], ['pockets', 'standL', 'pockets'], ['folded', 'folded', 'standL'], ['drink'], ['clasp', 'standR'], ['straps', 'standL'], ['hip', 'read', 'hip'], ['snap', 'standL', 'read'], ['standR', 'clasp', 'pockets']];
/** The same on the way. */
const WALK: Partial<Record<Doing, Doing>> = { read: 'text', drink: 'sip', pockets: 'stroll', brolly: 'shelter', lead: 'leadWalk', led: 'ledWalk' }, GOES = new Set<Doing>(['walk', ...Object.values(WALK)]);
const some = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];

interface Here { x: number; z: number }
/** Somebody who stands here for a while. */
export interface Guest {
  x: number; y: number; z: number; yaw: number; dress: Dress; act: Act; ways: Doing[]; rest: Doing; /** How they turn away from where all others look to. */ turn: number;
  /** Who belongs to them, and who of the two speaks first. */ mate: Guest | null; first: boolean; seed: number; /** How far the head is turned, where to, and until when. */ look: number; aim: number; until: number; change: number; slope: [number, number]; /** Something they stand on. */ lift: number; lamp: number;
}
/** x, z, where to, what they do, and whether they belong to the one before. */
export type Stand = [x: number, z: number, yaw: number, ways: Doing[], mate?: boolean, lift?: number];

/** People who stay in one place, drawn together with everybody else in the city: only those in view, and with as many triangles as one can see from there. */
export class Visitors {
  readonly all: Guest[] = []; protected time = 0; protected cast: Person[] = []; protected chill = 0; protected walkers!: Walkers;
  constructor(protected site: Site, private stands: Stand[], /** From how far away one sees them. */ private far = 70) { site.folk((dt, walkers, me) => this.show(dt, walkers, me)); }
  /** So that nobody walks or rides through them. */
  solid() { for (const g of this.all) this.site.solid(g.x, g.z, 0.24 * g.dress.size); }
  protected guest(d: Dress, ways: Doing[], turn = 0): Guest {
    const g: Guest = { x: 0, y: 0, z: 0, yaw: 0, dress: d, act: new Act(Math.random()), ways, rest: ways[0], turn, mate: null, first: false, seed: Math.random(), look: 0, aim: 0, until: 0, change: 4 + Math.random() * 14, slope: [0, 0], lift: 0, lamp: 0 };
    if (ways.includes('straps')) { d.kit |= bit('pack'); d.kit &= ~bit('purse'); } g.act.to(g.rest, g.seed); this.all.push(g); return g;
  }
  protected pair(a: Guest, b: Guest) { a.mate = b; b.mate = a; a.first = true; b.seed = a.seed; }
  /** Puts everybody in their place, as soon as there are people. */
  protected fill() {
    for (const [x, z, yaw, ways, mate, lift = 0] of this.stands) {
      if (!this.site.clear(x, z, 0.16)) continue;
      const before = this.all[this.all.length - 1], g = this.guest(unlike(this.all.map((o) => o.dress).reverse(), this.cast, this.chill), ways);
      Object.assign(g, { x, z, yaw, lift }); this.stand(g); if (mate && before) this.pair(before, g);
    }
  }
  /** The feet go where the ground is. */
  protected stand(g: Guest) {
    const { site } = this, s = Math.sin(g.yaw) * 0.3, c = Math.cos(g.yaw) * 0.3, y = site.ground(g.x, g.z), k = (x: number, z: number) => { const d = site.ground(g.x + x, g.z + z) - y; return Math.abs(d) > 0.08 ? 0 : d / 0.3; };
    g.y = y + g.lift; g.slope = [k(s, -c), k(c, s)];
  }
  protected live(_dt: number, _me: Here) {}
  private show(dt: number, walkers: Walkers, me: Me) {
    const { at, near } = this.site, me_ = near(me.x, me.z), away = this.stands.length ? Math.hypot(me_.x - this.stands[0][0], me_.z - this.stands[0][1]) : Math.hypot(me_.x, me_.z);
    if (away > this.far || !walkers.crowd.cast.length) return;
    if (!this.cast.length) { this.cast = walkers.crowd.cast; this.chill = walkers.chill; this.walkers = walkers; this.fill(); }
    this.time += dt; this.live(Math.min(dt, 0.1), me_);
    const p = at(), c = Math.cos(p.turn), s = Math.sin(p.turn);
    for (const g of this.all) {
      this.idle(g, dt, me_);
      const x = p.x + c * g.x - s * g.z, z = p.z + s * g.x + c * g.z;
      walkers.crowd.put(g.dress, g.act, x, p.y + g.y, z, g.yaw + p.turn, Math.hypot(x - me.x, z - me.z), g.look, HOLDS[g.act.doing] ?? 0, 0, 0, g.slope, g.lamp);
    }
  }
  /** What the hands and the head do while somebody waits. Everybody looks somewhere of their own, and now and then somewhere else. */
  private idle(g: Guest, dt: number, me: Here) {
    const to = (o: { x: number; z: number }) => -turnTo(g.yaw, yawTo(o.x - g.x, o.z - g.z)), walks = GOES.has(g.act.doing);
    if ((g.change -= dt) < 0) { g.change = 7 + Math.random() * 16; g.rest = some(g.ways); }
    if (!walks) {
      const says = g.mate && g.rest !== 'lead' && g.rest !== 'led' && (Math.floor(this.time / 5.2 + g.seed * 9) % 2 === 0) === g.first; g.act.to(says ? 'talk' : g.rest, says ? g.seed : undefined); g.act.step(dt, 0);
    }
    if ((g.until -= dt) < 0) {
      const k = Math.random(), reads = g.rest === 'read' || g.rest === 'snap'; g.until = 1.4 + Math.random() * (g.mate ? 3 : 6);
      g.aim = reads && k < 0.75 ? (Math.random() - 0.5) * 0.12 : g.mate && k < 0.72 ? clamp(to(g.mate), -1, 1) : k < 0.4 ? (Math.random() - 0.5) * 0.4 : (Math.random() - 0.5) * 2.1;
      // One in a few looks at whoever has come so close.
      const you = to(me); if (k > 0.86 && Math.hypot(me.x - g.x, me.z - g.z) < 9 && Math.abs(you) < 1.6) g.aim = clamp(you, -1.1, 1.1);
    }
    const left = g.aim * (walks ? 0.4 : 1) - g.look; g.look += clamp(left * 4, -2.2, 2.2) * Math.min(dt, 0.1);
  }
}

/** A way on the ground through a row of points. */
export class Rail {
  private s = [0];
  constructor(private p: [number, number][]) { for (let i = 1; i < p.length; i++) this.s.push(this.s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); }
  get long() { return this.s[this.s.length - 1]; }
  at(d: number) {
    const { s, p } = this; let i = 1; while (i < s.length - 1 && s[i] < d) i++;
    const l = s[i] - s[i - 1] || 1, k = (d - s[i - 1]) / l, dx = (p[i][0] - p[i - 1][0]) / l, dz = (p[i][1] - p[i - 1][1]) / l;
    return { x: p[i - 1][0] + dx * l * k, z: p[i - 1][1] + dz * l * k, dx, dz };
  }
}

/** Somebody alone, two friends, or a grown-up with a child: they move together. off: how far each is to the front and to the right. */
interface Party { on: Rail; at: number; to: number; v: number; /** Seconds until they notice that there is room. */ wait: number; pace: number; long: number; yaw: number; all: Guest[]; off: [number, number][] }

/** People one behind the other. Whoever is first goes in, gets a cup, comes out and walks away; all others move up, one after the other. */
export class Line extends Visitors {
  private line: Party[] = []; private inside: Party | null = null; private out: Party[] = []; private calm = 5; private served = false; private last = -1;
  /** way: from the counter through the door and along the line. first: how far down that way the first one waits. leave: from the counter to the street. gap: where the line leaves room for others to pass, and how much. */
  constructor(site: Site, private way: Rail, private leave: Rail, private first: number, private gap: [number, number], private most: number, private short?: { few?: number; from?: number }) {
    super(site, [], 125);
    if (short) this.calm = 1 + Math.random() * 6;
  }
  private get many() { return this.line.reduce((a, p) => a + p.all.length, 0); }
  protected fill() { while (this.many < this.most && this.join()); this.order(); for (const p of this.line) p.at = p.to; }
  /** One more party at the end. */
  private join(): boolean {
    // One at a time in the narrow lanes between windows.
    const near = this.line.slice(-7).reverse().flatMap((p) => p.all.map((g) => g.dress)), k = this.line.length && !this.short ? Math.random() : 1, wear = (has?: Item[], child = false) => { const d = unlike(near, this.cast, this.chill, has, child); near.unshift(d); return d; };
    const habit = () => { let i = this.last; while (i === this.last) i = Math.floor(Math.random() * WAYS.length); this.last = i; return !this.short && shared.wet.value > 0.8 && Math.random() < 0.4 ? ['brolly' as const] : WAYS[i]; };
    const p: Party = { on: this.way, at: 0, to: 0, v: 0, wait: 0, pace: 0.85 + Math.random() * 0.35, long: 0, yaw: 0, all: [], off: [] };
    if (k < 0.1 && !this.line.slice(-5).some((o) => o.all[1]?.dress.head)) {
      const a = wear(), b = wear(Math.random() < 0.5 ? ['beanie'] : ['pack'], true); a.size = 1; b.size = KID; b.head = 0.26; b.kit &= ~bit('purse'); a.kit &= ~bit('purse');
      this.pair(this.guest(a, ['lead']), this.guest(b, ['led'])); p.long = 0.95; p.off = [[0.02, HAND * 0.48], [0, -HAND * 0.52]];
    } else if (k < 0.36) {
      // Side by side, or one has turned round to the other.
      const round = Math.random() < 0.45, e = Math.random() < 0.5 ? 1 : -1; this.pair(this.guest(wear(), habit(), round ? e * 2.5 : 0.8), this.guest(wear(), habit(), round ? e * -0.2 : -0.8));
      p.long = round ? 1.3 : 0.95; p.off = round ? [[0.36, e * -0.12], [-0.34, e * 0.1]] : [[0.05, -0.3], [-0.08, 0.3]];
    } else {
      const away = Math.random() < 0.22; this.guest(wear(), habit(), away ? 1 + Math.random() * 0.5 : (Math.random() - 0.5) * 0.9); p.long = 0.66 + Math.random() * 0.26; p.off = [[0, (Math.random() - 0.5) * 0.3]];
    }
    p.all = this.all.slice(-p.off.length); if (p.all.some((g) => g.dress.kit & bit('pack') && !g.dress.head)) p.long += 0.2; this.line.push(p); this.order(); p.at = p.to; const q = p.on.at(p.at); p.yaw = yawTo(-q.dx, -q.dz); for (const g of p.all) g.yaw = p.yaw + g.turn;
    return p.to < this.way.long - 12;
  }
  /** Says where each has to stand now. */
  private order() { let d = this.first, late = 0; for (const p of this.line) { const to = d + p.long / 2; if (to < p.to - 0.05) p.wait = late += 0.12 + Math.random() * 0.32; p.to = to > this.gap[0] ? to + this.gap[1] : to; d += p.long; } }
  protected live(dt: number, me: Here) {
    const { line } = this, few = this.short?.few ?? this.most - 5;
    // At a walk-up window leave a queue at the counter even while the next arrival is still a block away.
    const last = line[Math.max(0, few)];
    const ready = !this.short || (last && last.at < last.to + .1 && !this.out.some(p => p.at < 1.3));
    // The next one goes in, once the door is free.
    if ((this.calm -= dt) < 0) {
      if (ready && !this.inside && line.length && this.many > few) { const p = (this.inside = line.shift()!); p.to = 0; p.wait = 0; p.pace = 0.9; this.order(); this.calm = 6.5 + Math.random() * 4; this.served = false; }
      else if (this.inside && !this.served && this.inside.at < 0.02) { const p = this.inside; this.served = true; Object.assign(p, { on: this.leave, at: 0, to: this.leave.long, v: 0, wait: 0.6, pace: 1.15 }); if (p.all[1] && !p.all[1].dress.head) p.off = [[0.05, -0.34], [-0.1, 0.34]]; p.all.forEach((g) => { g.turn = 0; if (!g.dress.head) { g.ways = g.rest === 'lead' ? ['lead'] : ['drink']; g.rest = g.ways[0]; } }); this.out.push(p); this.calm = 3.4; }
      else if (this.served) { this.inside = null; this.served = false; this.calm = 0.5; }
    }
    // Others come and join the end, but nobody appears where one can see it.
    if (this.many < this.most && (!this.short || this.all.length <= this.most)) {
      const end = line[line.length - 1], d = Math.min(this.way.long, (end ? end.to : this.first) + (this.short?.from ?? 11)), q = this.way.at(d), { site } = this, w = site.far(q.x, q.z);
      if ((!this.short || !end || end.at < d - 1.3) && (Math.hypot(q.x - me.x, q.z - me.z) > 48 || !this.walkers.crowd.sees(w.x, w.y + site.ground(q.x, q.z), w.z))) { this.join(); const p = line[line.length - 1]; p.at = d; p.wait = 0; }
    }
    for (const p of [...line, ...(this.inside && !this.served ? [this.inside] : []), ...this.out]) this.move(p, dt, me);
    // Outside they are walkers like all others.
    this.out = this.out.filter((p) => {
      if (p.to - p.at > 0.03) return true;
      const { site, walkers } = this, turn = site.at().turn, stays = p.all.map((g) => {
        const w = site.far(g.x, g.z), y = w.y + g.y; if (!walkers.adopt(g.dress, g.act, WALK[g.rest] ?? 'walk', g.rest, w.x, y, w.z, g.yaw + turn, 1.1) && (!this.short || Math.hypot(g.x - me.x, g.z - me.z) <= 48) && walkers.crowd.sees(w.x, y, w.z)) return true;
        this.all.splice(this.all.indexOf(g), 1); return false;
      });
      p.all = p.all.filter((_, i) => stays[i]); p.off = p.off.filter((_, i) => stays[i]); return p.all.length > 0;
    });
  }
  private move(p: Party, dt: number, me: Here) {
    // They wait while the cyclist stands where they want to go.
    const left = p.to - p.at, far = Math.abs(left), next = p.on.at(p.at + Math.sign(left) * Math.min(far, 0.5)), now = p.on.at(p.at), gap = Math.hypot(next.x - me.x, next.z - me.z), shut = gap < 0.95 && gap < Math.hypot(now.x - me.x, now.z - me.z);
    const row = p.on === this.way ? this.line : this.out, ahead = this.short && row[row.indexOf(p) - 1];
    const goes = far > 0.02 && (!ahead || Math.abs(p.at - ahead.at) > .68) && !shut && (p.wait -= dt) < 0;
    p.v = goes ? Math.min(p.v + 1.6 * dt, p.pace, Math.sqrt(2.4 * far) + 0.04) : 0; p.at += Math.sign(left) * Math.min(far, p.v * dt);
    const q = p.on.at(p.at), way = p.on === this.leave ? 1 : -1, yaw = yawTo(q.dx * way, q.dz * way); p.yaw += turnTo(p.yaw, yaw) * Math.min(1, dt * 5);
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), slow = far < 0.02 || !goes;
    p.all.forEach((g, i) => {
      const [a, b] = p.off[i], x = q.x + s * a + c * b, z = q.z - c * a + s * b, gone = Math.hypot(x - g.x, z - g.z), to = p.yaw + (slow ? g.turn : 0);
      const [by, feet] = pivot(g.yaw, to, dt, slow ? 2.6 : 5); g.yaw += by;
      if (gone > 1e-4 || !g.y) { g.x = x; g.z = z; this.stand(g); }
      if (goes) { g.act.to(WALK[g.rest] ?? 'walk'); g.act.step(dt, Math.min(0.2, gone) / this.cast[g.dress.who].stride / g.dress.size); } else if (feet) { g.act.to(WALK[g.rest] ?? 'walk'); g.act.step(dt, feet / this.cast[g.dress.who].stride / g.dress.size); } else if (GOES.has(g.act.doing)) g.act.to(g.rest);
    });
  }
}
