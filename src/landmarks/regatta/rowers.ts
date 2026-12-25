import { Color, DoubleSide, MeshStandardMaterial } from 'three';
import { hash, mix, smooth } from '../../shared/geo';
import { teach } from '../../scene/lessons';
import { carried, Many, place } from '../../scene/many';
import type { Crowd, Dress, Person } from '../../scene/people';
import { type Body, type Clip, LIMB } from '../../scene/poses';
import type { Walkers } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import { Detail } from '../corner/detail';
import type { Regatta } from './race';
import { COX_Y, COX_Z, HEEL_Y, HEEL_Z, INBOARD, onOar, pinZ, SEAT_Y, SEATS, sideOf, stroke } from './stroke';

const TURN = 2 * Math.PI, RAD = Math.PI / 180;
export const ATHLETES = [
  { id: 'm007', size: 1.035, skin: 0x85553e }, { id: 'm006', size: 1.005, skin: 0xc08a66 }, { id: 'm015', size: 1.04, skin: 0xd99d79 }, { id: 'f004', size: 0.983, skin: 0xe9b797 }, { id: 'f009', size: 0.99, skin: 0xe2a889 },
];
/** Everyone in a boat is about as tall as the others: four eights of men, and the crew in training are women. */
const crew = (team: number, j: number) => (team === 4 ? 3 + j % 2 : (team + j * (team % 2 ? 2 : 1)) % 3);
type V = [number, number, number];
const sign = (side: number) => side ? 1 : -1;

// The ankle is above the heel along the normal to the stretcher. Turn the shoe out of its splayed scan before tipping it up.
function legs(b: Body, k: number) {
  for (const side of [0, 1]) {
    const o = sign(side), l = LIMB[side], ankle = b.joints[l.foot * 3 + 1];
    b.leg(side, [o * 0.08 / k, HEEL_Y / k + ankle * Math.cos(40 * RAD), -HEEL_Z / k + ankle * Math.sin(40 * RAD)], 0, 0, [o * 0.22, 1, -0.4]);
    b.look(l.foot, o * 14); b.bow(l.foot, -40);
  }
}

const easyHips = stroke(0.62).hips;
/** pin is the hull's side. Turning aft reverses both x and z, so +1 puts the pin on the left, and the right hand at the end. */
function row(b: Body, k: number, pin: number, u: number, nod: number, easy: number, breath = 0) {
  const s = stroke(u);
  const slide = smooth(0, 1, easy);
  s.sweep = mix(s.sweep, 0.15, easy); s.dip *= 1 - easy; s.hips = mix(s.hips, easyHips, slide);
  const short = b.joints[LIMB[1].arm * 3] < 0.19, reach = smooth(0.12, 0.96, s.sweep);
  // The short rig needs a little more body angle, particularly when the seat moves ahead of the hands.
  const lean = mix(s.lean / RAD, 27 + breath * 2, easy) + (short ? 9 + 4 * reach + 64 * Math.max(0, slide - easy) : 0);
  const turn = pin * 18 * reach, tilt = -pin * (short ? 16 : 8) * reach;
  b.rest(); b.shift(0, (SEAT_Y + 0.095) / k - b.at(0)[1], -s.hips / k);
  b.bow(0, lean); b.tip(1, tilt); b.look(3, turn);
  b.look(4, -turn); b.tip(4, -tilt); b.bow(4, -lean + mix(nod * Math.sin(u * TURN + nod), 5 + breath * 3, easy));
  for (const l of LIMB) b.bow(l.thigh, -lean);
  legs(b, k);
  for (const side of [0, 1]) {
    const o = sign(side), outer = o === pin, l = LIMB[side], [x, y, z] = onOar(s, INBOARD - (outer ? 0.06 : 0.42));
    b.look(l.collar, o * (short ? (outer ? 67 : -23) : (outer ? 14 : -35)) * reach + o * (short ? 18 : 0) * (1 - reach) * smooth(-0.55, -0.13, s.sweep));
    if (easy) b.tip(l.collar, o * 8 * easy);
    const draw = smooth(-0.1, -0.57, s.sweep), pole: V = [o * mix(0.68, outer ? 0.75 : 0.1, draw), -1, mix(0.25, outer ? 1.25 : 0.65, draw)];
    // First find the elbow, then lay the hand along the forearm. The shaft passes under the middle knuckle.
    const a = s.sweep * 0.78, grip: V = [-pin * x / k, y / k + 0.032, -z / k];
    b.reach(l.arm, l.fore, l.hand, [grip[0] + pin * Math.sin(a) * 0.09, grip[1], grip[2] + Math.cos(a) * 0.09], pole);
    const e = b.at(l.fore), dx = grip[0] - e[0], dy = grip[1] - e[1], dz = grip[2] - e[2], d = Math.hypot(dx, dy, dz);
    const fingers: V = [dx / d, dy / d, dz / d], length = short ? 0.094 : 0.096, h = Math.hypot(dx, dz);
    const palm: V = [dx * dy / (d*h), -h / d, dz * dy / (d*h)];
    const wrist = grip.map((v, i) => v - fingers[i] * length - palm[i] * 0.032 - (i === 1 ? 0.032 : 0)) as V;
    b.arm(side, wrist, pole, fingers, palm);
    b.curl(side, 0.79, 0.62);
  }
}

function cox(b: Body, k: number, u: number) {
  const call = Math.cos(TURN * u), lean = 9 + 6 * call;
  b.rest(); b.shift(0, (COX_Y + 0.095) / k - b.at(0)[1], 0);
  b.bow(0, lean); b.bow(4, -lean - 7 * call);
  for (const side of [0, 1]) {
    const o = sign(side);
    b.leg(side, [o * 0.075 / k, 0.09 / k, -0.51 / k], 3, -18, [o * 0.09, 1, -0.4]);
    b.arm(side, [o * 0.19 / k, 0.205 / k, -0.21 / k], [o * 0.35, -0.35, 1], [0, -0.56, -1], [-o, 0, 0], 0.85);
  }
}

const STAFF: V = [0.42, 1.89, -0.24];
function official(b: Body, k: number, t: number, helm: boolean) {
  const sway = Math.sin(TURN * t);
  b.rest(); b.shift(0, -0.045, 0); b.bow(0, 5 + 1.5 * sway); b.bow(4, -5); b.look(4, sway * (helm ? 6 : 13));
  for (const side of [0, 1]) {
    const o = sign(side);
    b.leg(side, [o * (helm ? 0.15 : 0.22), b.joints[LIMB[side].foot * 3 + 1], o * 0.07], 7);
    if (helm) b.arm(side, [o * 0.20 / k, 1.09 / k, -0.265 / k], [o * 0.45, -1, 0.35], [0, 0, -1], [-o, 0, 0], 0.76);
    else if (side) b.arm(1, [STAFF[0] / k + 0.03, STAFF[1] / k - 0.085, STAFF[2] / k + 0.02], [1, -0.5, 0.5], [0, 1, -0.2], [-1, 0, 0], 0.84);
    else b.arm(0, [-0.23, 0.99, -0.07], [-1, 0, 1], [0.4, -0.9, -0.3], [1, 0.4, 0], 0.23);
  }
}

export function drills(k: number, nod: number) {
  const sweep = (pin: number, ease = 0): Clip => ({ n: 32, secs: 0, make: (b, u) => row(b, k, pin, u, nod, ease) });
  const easy = (pin: number): Clip => ({ n: 12, secs: 2.2, make: (b, t) => row(b, k, pin, 0.62, nod, 1, Math.sin(t * TURN)) });
  return {
    rowR: sweep(-1), rowL: sweep(1), rowEasyR: easy(-1), rowEasyL: easy(1),
    // A straight blend across the whole arc would leave the hands up to 9 cm inside the handle.
    lightR: sweep(-1, 0.2), lightL: sweep(1, 0.2), halfR: sweep(-1, 0.5), halfL: sweep(1, 0.5), glideR: sweep(-1, 0.8), glideL: sweep(1, 0.8),
    cox: { n: 32, secs: 0, make: (b, u) => cox(b, k, u) },
    helm: { n: 10, secs: 4, make: (b, t) => official(b, k, t, true) },
    umpire: { n: 12, secs: 5, make: (b, t) => official(b, k, t, false) },
  } satisfies Record<string, Clip>;
}

type Drills = ReturnType<typeof drills>;
type Job = keyof Drills;
const taught = new WeakMap<Person, { first: number; work: Generator<unknown, number> }>();
const clips = drills(1, 1), start = {} as Record<Job, number>;
let width = 0;
for (const job of Object.keys(clips) as Job[]) { start[job] = width + 0.5; width += clips[job].n + 1; }
const column = (job: Job, t: number) => start[job] + (t - Math.floor(t)) * clips[job].n;
const RIGHT: Job[] = ['rowR', 'lightR', 'halfR', 'glideR', 'rowEasyR'], LEFT: Job[] = ['rowL', 'lightL', 'halfL', 'glideL', 'rowEasyL'];

class Oarsman {
  u = 0; easy = 0; time = 0;
  readonly delay: number; readonly ways?: Job[];
  constructor(readonly dress: Dress, private first: number, private job: Job, readonly seed: number) {
    this.delay = seed * 0.001;
    this.ways = job === 'rowL' ? LEFT : job === 'rowR' ? RIGHT : undefined;
  }
  set(a: Float32Array, at: number) {
    const { job, ways, first, time, seed } = this, u = this.u - this.delay;
    // The race supplies the eased weight. Stay in step with its seat and oar even if the crew starts again halfway through.
    const k = ways ? this.easy : 0, blend = k < 0.2 ? k * 5 : k > 0.8 ? 4 - (1 - k) * 5 : 2 + (k - 0.5) / 0.3;
    const i = Math.min(3, Math.floor(blend)), from = ways ? ways[i] : job, to = ways ? ways[i+1] : job;
    a[at] = first + column(from, clips[from].secs ? time / clips[from].secs : u);
    a[at+1] = first + column(to, clips[to].secs ? time / clips[to].secs + seed : u);
    a[at+2] = blend - i;
  }
}

const WHITE = 0xf6f5ec, PURPLE = 0x5a3a9c, GREEN = 0x1d8455, NAVY = 0x192c48, RED = 0xbf2734, GREY = 0xa8adb5;
function outfit(who: number, i: number, team: number, seat: number, seed: number): Dress {
  const jacket = !seat, ink = new Float32Array(10), { size, skin } = ATHLETES[i];
  const hat = [PURPLE, GREEN, RED, WHITE, NAVY, WHITE][team], cap = jacket || !team || (team === 4 && seed < 0.6);
  const mixed = seed > 0.43, top = jacket ? (team === 5 ? NAVY : hat) : [WHITE, GREEN, RED, WHITE, mixed ? WHITE : NAVY][team];
  const legs = jacket ? NAVY : [PURPLE, 0x17181c, WHITE, WHITE, mixed ? NAVY : GREY][team];
  new Color(top).toArray(ink, 0); ink[3] = jacket ? 5 : 1;
  new Color(legs).toArray(ink, 4); ink[7] = jacket ? 3 : 5;
  ink[8] = hat; ink[9] = skin;
  return { who, size, ink, kit: (cap ? bit('cap') : 0) | (jacket ? bit('collar') : 0) };
}

function* flag(crowd: Crowd) {
  const d = new Detail(), point = (x: number, y: number): V => [x * 0.72, y - x * 0.18, x * (0.7 + 0.17 * Math.sin(x * 23 + y * 3))];
  d.tube(0x886345, [[0,-0.18,0], [0,0.6,0]], [0.012, 0.01], 6);
  for (let i = 0; i < 6; i++) {
    const a = i * 0.075, b = a + 0.075;
    d.quad(WHITE, point(a, 0.26), point(b, 0.26), point(b, 0.57), point(a, 0.57));
  }
  yield;
  const m = carried(new MeshStandardMaterial({ vertexColors: true, side: DoubleSide })), g = d.mesh(m).geometry;
  const f = new Many(g, m, 1, false, false, undefined, true);
  crowd.props.set('umpire', f); crowd.group.add(f.mesh);
}

export class Rowers {
  private all: Oarsman[] = []; private time = 0;
  private hull = new Float32Array(16);
  private work?: Generator<void>; private ready = false;
  private *prepare(crowd: Crowd) {
    const { cast } = crowd, indices = ATHLETES.map(a => cast.findIndex(p => p.id === a.id));
    for (const [i, who] of indices.entries()) {
      const p = cast[who];
      let lesson = taught.get(p);
      if (!lesson) taught.set(p, lesson = { first: 0, work: teach(p, drills(ATHLETES[i].size, 0.7 + 0.32 * i)) });
      while (!lesson.first) {
        const next = lesson.work.next();
        if (next.done) lesson.first = next.value;
        yield;
      }
    }
    for (let team = 0; team <= 5; team++) {
      for (let j = 0; j < (team === 5 ? 2 : SEATS + 1); j++) {
        const seat = team === 5 || j === SEATS ? 0 : j+1, seed = hash(team, j, 83);
        const i = team === 5 ? (j ? 2 : 0) : seat ? crew(team, j) : team === 4 ? 4 : 3, who = indices[i];
        const job = team === 5 ? (j ? 'umpire' : 'helm') : !seat ? 'cox' : sideOf(seat) === 1 ? 'rowL' : 'rowR';
        this.all.push(new Oarsman(outfit(who, i, team, seat, seed), taught.get(cast[who])!.first, job, seed));
      }
      yield;
    }
    if (!crowd.props.has('umpire')) yield* flag(crowd);
  }
  show(dt: number, walkers: Walkers, r: Regatta, me: { x: number; z: number }, ox: number, oz: number, level: (x: number, z: number) => number) {
    const { crowd } = walkers;
    this.time += Math.min(dt, 2);
    // folk() only supplies the cast after settled. Leaving the cut pauses unfinished work.
    if (!crowd.cast.length) return;
    if (!this.ready) {
      this.work ??= this.prepare(crowd);
      const until = performance.now() + 1;
      do {
        if (this.work.next().done) { this.ready = true; this.work = undefined; break; }
      } while (performance.now() < until);
      return;
    }
    // The same small pitch, roll and rise as Boats.update, including while the lesson was in progress.
    const m = this.hull;
    for (let i = 0; i < r.shells.length; i++) {
      const shell = r.shells[i];
      const x = ox + shell.x, z = oz + shell.z;
      if (shell.away || Math.hypot(x - me.x, z - me.z) > 420) continue;
      const y = level(shell.x, shell.z);
      if (!crowd.sees(x, y, z, 8)) continue;
      const t = this.time * 1.8 + 2.3 * i, pitch = 0.0052 * Math.sin(shell.u * TURN) * (1 - shell.easy), bank = 0.011 * Math.sin(0.7 * t);
      place(m, 0, 0, 0, 0, shell.yaw, pitch, 1, bank);
      for (let j = 0; j <= SEATS; j++) {
        const a = this.all[shell.livery * (SEATS + 1) + j], aft = j < SEATS, d = aft ? pinZ(j + 1) : COX_Z;
        const wx = x + m[8] * d, wz = z + m[10] * d, wy = y + Math.sin(t) * 0.01 + m[9] * d;
        a.u = shell.u; a.easy = shell.easy; a.time = this.time;
        crowd.put(a.dress, a, wx, wy, wz, shell.yaw + (aft ? Math.PI : 0), Math.hypot(wx - me.x, wz - me.z), 0, 0, aft ? -pitch : pitch, aft ? -bank : bank);
      }
    }
    const b = r.launch, x = ox + b.x, z = oz + b.z;
    if (b.away || Math.hypot(x - me.x, z - me.z) > 420) return;
    const y = level(b.x, b.z);
    if (!crowd.sees(x, y, z, 3)) return;
    const t = this.time * 1.8 + 2.3 * 5, pitch = 0.006 * b.v, bank = 0.011 * Math.sin(0.7 * t);
    place(m, 0, 0, 0, 0, b.yaw, pitch, 1, bank);
    for (let j = 0; j < 2; j++) {
      // Both stand on the 0.26 m deck. The wheel centre is (0.36, 1.35, -0.26).
      const a = this.all[5 * (SEATS + 1) + j], across = j ? -0.38 : 0.36, aft = j ? 0.82 : 0.1;
      const wx = x + m[0]*across + m[4]*0.26 + m[8]*aft, wz = z + m[2]*across + m[6]*0.26 + m[10]*aft, deck = y + Math.sin(t)*0.01 + m[1]*across + m[5]*0.26 + m[9]*aft;
      a.time = this.time;
      crowd.put(a.dress, a, wx, deck, wz, b.yaw, Math.hypot(wx - me.x, wz - me.z), 0, 0, pitch, bank);
      if (j && crowd.sees(wx, deck, wz)) {
        const f = crowd.props.get('umpire')!;
        f.n = 0;
        const [u,v,w] = STAFF;
        const at = f.add(wx + m[0]*u + m[4]*v + m[8]*w, deck + m[1]*u + m[5]*v + m[9]*w, wz + m[2]*u + m[6]*v + m[10]*w, b.yaw, pitch, 1, bank);
        f.follow(at, a, b.yaw); f.done();
      }
    }
  }
}
