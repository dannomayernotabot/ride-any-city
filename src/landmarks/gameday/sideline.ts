import * as THREE from 'three';
import { carried, Many } from '../../scene/many';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HAS, type Kit, lamplit, P, type Pose, type Squad, type Who } from './figure';
import { Act, dress, type Dress } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import type { Walkers } from '../../scene/walkers';
import { hash } from '../../shared/geo';
import { bit } from '../../scene/wear';
import { Man } from './men';
import * as M from './moves';
import { COLOURS, edge, FIELD, type Site, zOf } from './types';

// Everybody around the field: benches full of players, coaches, the crew with the chain, photographers, guards and dancers. Most of
// them share a few postures, so they cost a place in a list and nothing else.

const { sin, cos, PI, max, min, hypot } = Math, rnd = (a: number, b: number) => a + (b - a) * Math.random();
/** One posture that several share. joy: for which side they jump up. */
interface Shared { base: Pose; sway: number; joy: -1 | 0 | 1; move?: (p: Pose, t: number) => void; seed: number; up: number; p: Pose; other: Pose }
interface Extra { who: Who; row: number; x: number; z: number; yaw: number; /** Turns to the ball. */ eyes: boolean; /** What a scanned person does in this place, and that person. */ does?: Doing[]; real?: Real }
interface Real { dress: Dress; act: Act; doing: Doing; change: number; look: number; aim: number; until: number; /** When they were last drawn. */ seen: number }

const box = (hex: number, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateY(yaw).translate(x, y, z), hex);
const tube = (hex: number, x: number, y: number, z: number, r: number, h: number, top = r) => paint(new THREE.CylinderGeometry(top, r, h, 10).translate(x, y, z), hex);
function paint(g: THREE.BufferGeometry, hex: number) { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; }
/** What stands around at the benches: coolers, tables with cups, cases, fans that blow, and big cameras on their stands. */
export function* gear(): Generator<void, THREE.BufferGeometry[]> {
  const all: THREE.BufferGeometry[] = [], one = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)))!, parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const team = s < 0 ? COLOURS.green : COLOURS.away.trim, x = s * 30.6;
    for (const z of [-13.5, 4.5, 13.5]) { all.push(box(0xd9dbd6, x, 0.74, z, 0.7, 0.05, 1.8)); for (const k of [-0.7, 0.7]) all.push(box(0x5c6063, x, 0.36, z + k, 0.6, 0.72, 0.05)); for (const k of [-0.5, 0.1]) all.push(tube(0xe8641b, x, 1.02, z + k, 0.19, 0.5, 0.21), tube(0xf4f4f0, x, 1.3, z + k, 0.215, 0.07)); for (let k = 0; k < 6; k++) all.push(tube(0xf2f3ef, x + 0.2 - (k % 2) * 0.13, 0.82, z + 0.45 + k * 0.07, 0.035, 0.1, 0.042)); }
    yield; for (const z of [-22, -4.5, 22]) all.push(box(0x24272b, x, 0.36, z, 0.8, 0.72, 1.3), box(team, x, 0.62, z, 0.82, 0.06, 1.32), box(0x9aa0a5, x, 0.74, z, 0.84, 0.04, 1.34));
    for (const z of [-24.6, 24.6]) { all.push(tube(0x33373c, s * 29.6, 0.95, z, 0.03, 0.7), box(0x2b2e33, s * 29.6, 0.35, z, 0.7, 0.5, 0.7)); const ring = new THREE.TorusGeometry(0.46, 0.05, 6, 18).rotateY(PI / 2).translate(s * 29.6, 1.45, z); all.push(paint(ring, 0x33373c)); for (let k = 0; k < 4; k++) all.push(paint(new THREE.BoxGeometry(0.03, 0.42, 0.13).translate(0, 0.21, 0).rotateX((k * PI) / 2).translate(s * 29.6, 1.45, z), 0x9aa0a5)); }
    yield; parts.push(one(all)); all.length = 0; yield;
  }
  for (const [x, z, yaw] of CAMERAS) {
    // A tripod with a long lens. The one who films stands behind it.
    const fx = sin(yaw), fz = -cos(yaw); for (let k = 0; k < 3; k++) { const a = yaw + (k * 2 * PI) / 3, leg = new THREE.CylinderGeometry(0.022, 0.022, 1.32, 6).translate(0, -0.66, 0).rotateX(0.36).rotateY(-a).translate(x, 1.27, z); all.push(paint(leg, 0x2a2d31)); }
    all.push(box(0x1d1f23, x, 1.44, z, 0.24, 0.3, 0.55, -yaw), box(0x2c3036, x + fx * 0.52, 1.46, z + fz * 0.52, 0.2, 0.22, 0.5, -yaw), box(0x0a0b0d, x + fx * 0.79, 1.46, z + fz * 0.79, 0.24, 0.26, 0.06, -yaw), box(0x33373c, x - fx * 0.1, 1.68, z - fz * 0.1, 0.16, 0.12, 0.2, -yaw));
  }
  // Above the southern board: a platform with a rail, for the one who pulls up the flag.
  all.push(box(0x3a3f46, 0, 46.6, 108.4, 5, 0.3, 3)); for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) all.push(box(0xc9ced2, x, 47.3, 107, 0.06, 1.1, 0.06)); all.push(box(0xc9ced2, 0, 47.85, 107, 4.9, 0.07, 0.07));
  yield; const still = one([...parts, ...all]); yield;
  // The poles of the chain, and the camera that hangs on four wires above the attack.
  const pole = one([tube(0xf0641e, 0, 1.15, 0, 0.022, 2.3), paint(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 14).rotateX(PI / 2).translate(0, 2.42, 0), 0xf0641e), paint(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 14).rotateX(PI / 2).translate(0, 2.42, 0), 0x16171a), tube(0x16171a, 0, 0.75, 0, 0.026, 0.3)]);
  const wires = CORNERS.map(([x, y, z]) => { const v = new THREE.Vector3(x, y, z), l = 7, g = new THREE.CylinderGeometry(0.008, 0.014, l, 4).translate(0, l / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())); return paint(g, 0x3a3d42); });
  const eye = one([...wires, box(0x1b1d21, 0, 0, 0, 0.42, 0.3, 0.42), paint(new THREE.SphereGeometry(0.2, 12, 8).translate(0, -0.3, 0), 0x2b2f35), paint(new THREE.CylinderGeometry(0.09, 0.11, 0.24, 10).rotateX(PI / 2 - 0.6).translate(0, -0.36, -0.2), 0x0b0c0e), box(COLOURS.green, 0, 0.12, 0, 0.44, 0.04, 0.44)]);
  return [still, pole, eye];
}
const CAMERAS: [number, number, number][] = [[-31.4, -27, PI / 2 + 0.5], [31.4, 27, -PI / 2 + 0.5], [-13, 62.4, 0.2], [13, -62.4, PI + 0.2], [-31.6, 27, PI / 2 - 0.5]];

export class Edge {
  /** The crew with the chain and the two head coaches: they walk by themselves. */ readonly men: Man[] = [];
  readonly things: THREE.Object3D[] = []; rows: number; private poses: Shared[] = []; private extras: Extra[] = []; private poles: Many; private fly: Many; private rope = { x: 0, y: 14, z: 20 }; private tmp = { x: 0, y: 0, z: 0 }; private first: number; /** Those who pull up the flag. */ private high: Extra[] = [];
  constructor(private site: Site, row: number, shapes: THREE.BufferGeometry[]) {
    const tone = () => Math.floor(Math.random() ** 0.8 * 6), who = (kit: Kit, has: number, number = Math.floor(rnd(0, 99)), size = rnd(0.9, 0.99), bulk = rnd(0.2, 0.6)): Who => ({ kit, has, number, size, bulk, tone: tone() });
    for (let i = 0; i < 5; i++) { const m = new Man(i < 3 ? who('guard', HAS.cap) : who(i === 3 ? 'coach' : 'guest', HAS.cap + HAS.headset + HAS.card, 0, 0.96, 0.6), row++); m.drop(i < 3 ? 25.6 : i === 3 ? -25.7 : 25.9, i < 3 ? i * 4 : 3, i === 3 ? PI / 2 : -PI / 2); m.rest = i < 3 ? M.GRIP : M.READS; m.hands = i < 3 ? M.GRIP : null; m.top = 3; this.men.push(m); }
    this.first = row; const shared = (base: Pose, sway: number, joy: -1 | 0 | 1, move?: Shared['move']) => { this.poses.push({ base, sway, joy, move, seed: Math.random() * 99, up: 0, p: new Float32Array(P.size), other: new Float32Array(P.size) }); return row++; };
    const put = (w: Who, r: number, x: number, z: number, yaw: number, eyes = true) => this.extras.push({ who: w, row: r, x, z, yaw, eyes }), few = site.small;
    for (const s of [-1, 1] as const) {
      const home = s < 0, joy = home ? 1 : -1, kit = home ? 'home' : 'away', staff = home ? 'coach' : 'guest', face = (-s * PI) / 2;
      const sits = [shared(M.SIT, 0.8, joy), shared(M.LOLL, 0.8, joy), shared(M.SIT, 1, joy)], stands = [shared(M.HIPS, 1, joy), shared(M.CROSSED, 1, joy), shared(M.STAND, 1, joy, (p, t) => { if (t % 7 < 2.4) M.blend(p, M.CLAP[0], M.CLAP[1], 0.5 + 0.5 * sin(t * 15)); }), shared(M.READS, 0.6, 0), shared(M.CALL, 0.7, joy)];
      for (const z of [-18, -9, 0, 9, 18]) for (const k of [-2.5, -1.25, 0, 1.25, 2.5]) if (Math.random() < (few ? 0.25 : 0.66)) put(who(kit, Math.random() < 0.3 ? 1 : 0, Math.floor(rnd(20, 99)), rnd(0.97, 1.04), rnd(0.2, 0.9)), sits[Math.floor(rnd(0, 3))], s * 29.24, z + k, face, false);
      for (let i = 0; i < (few ? 4 : 13); i++) { const z = -21 + i * (few ? 11 : 3.5) + rnd(-0.8, 0.8); if (i % 3 === 1) put(who(kit, 0, Math.floor(rnd(20, 99)), rnd(0.97, 1.03)), stands[i % 3], s * rnd(28, 28.5), z, face); else put(who(staff, (i % 2 ? HAS.cap : 0) + (i % 3 ? HAS.headset : 0) + (i % 4 === 3 ? HAS.card : 0)), stands[(i * 2) % 5], s * rnd(26.6, 28.1), z, face + rnd(-0.4, 0.4)); }
    }
    const kneel = [shared(M.SHOOT, 0.25, 0), shared(M.SHOOT, 0.3, 0)], film = shared(M.FILM, 0.2, 0), guard = [shared(M.CROSSED, 0.6, 0), shared(M.HIPS, 0.8, 0)];
    for (const end of [-1, 1]) for (let i = 0; i < (few ? 3 : 7); i++) { const x = -20 + i * 6.6 + rnd(-1, 1); if (Math.abs(x) > 4.5) put(who('press', HAS.lens + (i % 2 ? HAS.cap : 0)), kneel[i % 2], x, end * rnd(57.4, 58.6), 0); }
    for (const [x, z, yaw] of CAMERAS) put(who('press', HAS.cap + HAS.headset), film, x - sin(yaw) * 0.55, z + cos(yaw) * 0.55, yaw, false);
    // Guards look at the stands, not at the game.
    for (let i = 0; i < (few ? 6 : 16); i++) { const a = ((i + 0.5) / (few ? 6 : 16)) * 2 * PI, u = cos(a), v = sin(a), d = (u ** 4 + v ** 4) ** 0.25, x = (u / d) * 33.4, z = (v / d) * 63.6; if (x > 7 && x < 22 && z < -55) continue; if (edge(x, z) < 0.98) put(who('guard', i % 2 ? HAS.cap : 0), guard[i % 2], x, z, Math.atan2(x, -z * 0.6), false); }
    if (!few) { // Four lines of dancers beside the field, two of them a beat behind the others.
      const line = [shared(M.STAND, 0, 0, (p, t) => M.dance(p, t)), shared(M.STAND, 0, 0, (p, t) => M.dance(p, t + 0.47))];
      for (const [x, z, s] of [[-28, -33, 1], [-28, 33, 1], [28.4, -34, -1], [28.4, 35, -1]]) for (let i = 0; i < 6; i++) { const w = who('dancer', HAS.pom + HAS.tail, 0, rnd(0.88, 0.92), 0.02); if (w.tone < 3) w.number = Math.floor(rnd(0, 4)); put(w, line[i % 2], x + (i % 2) * 0.9 * -s, z + (i - 2.5) * 1.55, (s * PI) / 2, false); }
    }
    const pull = shared(M.UP, 0, 0, (p, t) => M.blend(p, M.PULL[0], M.PULL[1], 0.5 + 0.5 * sin(t * 4.2))), help = shared(M.STAND, 1, 1);
    this.high = [{ who: who('coach', HAS.cap, 12, 1, 0.4), row: pull, x: 0.1, z: 109, yaw: PI, eyes: false }, { who: who('home', 0, 12, 1, 0.4), row: help, x: 1.5, z: 108.1, yaw: 0, eyes: false }, { who: who('coach', 0, 12, 0.96, 0.3), row: help, x: -1.5, z: 108.2, yaw: 0.2, eyes: false }];
    this.rows = row;
    // Whoever only stands there gives his place to somebody of the city when the rider is close.
    for (const e of this.extras) if (['coach', 'guest', 'guard'].includes(e.who.kit)) e.does = e.who.kit === 'guard' ? ['clasp', 'folded', 'standL'] : ['folded', 'hip', 'standR', 'pockets', 'talk', 'clasp', 'read'];
    site.folk((dt, walkers) => this.real(dt, walkers));
    const metal = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 }), still = new THREE.Mesh(shapes[0], lamplit(metal())); still.castShadow = still.receiveShadow = true; still.position.y = FIELD.turf;
    this.poles = new Many(shapes[1], lamplit(carried(metal())), 3, true, false, undefined, true); this.fly = new Many(shapes[2], this.poles.mesh.material as THREE.Material, 1, false, false, undefined, true); this.things.push(still, this.poles.mesh, this.fly.mesh);
  }
  private real(dt: number, walkers: Walkers) {
    const { site: { me, game, at }, extras } = this, { cast } = walkers.crowd; if (!cast.length || me.away > 200 || me.y > 45) return; let left = this.site.small ? 6 : 26;
    for (const [i, e] of extras.entries()) {
      if (!e.does) continue; const away = hypot(e.x - me.x, e.z - me.z, me.y); if (away > (e.real && game.t - e.real.seen < 0.2 ? 46 : 42) || !left) continue; left--;
      const h = (k: number) => hash(i, k, 29), r = (e.real ??= this.meet(e, i, walkers)), glad = e.who.kit !== 'guard' && (game.mood > 0.4 ? 'coach' : game.mood < -0.4 ? 'guest' : '') === e.who.kit && game.thrill > 0.45 + 0.4 * h(1);
      if ((r.change -= dt) < 0) { r.change = rnd(5, 16); r.doing = e.does[Math.floor(rnd(0, e.does.length))]; } r.act.to(glad ? 'clap' : r.doing); r.act.step(Math.min(dt, 0.1), 0);
      if ((r.until -= dt) < 0) { r.until = rnd(1.2, 5); const to = Math.atan2(sin(e.yaw - Math.atan2(me.x - e.x, e.z - me.z)), cos(e.yaw - Math.atan2(me.x - e.x, e.z - me.z))); r.aim = away < 9 && Math.abs(to) < 1.4 && Math.random() < 0.4 ? max(-1.1, min(1.1, to)) : rnd(-0.5, 0.5); }
      r.look += max(-2.2, min(2.2, (r.aim - r.look) * 4)) * dt; r.seen = game.t;
      walkers.crowd.put(r.dress, r.act, at.x + e.x, at.y + FIELD.turf, at.z + e.z, e.yaw, away, r.look, r.act.doing === 'read' ? bit('phone') : 0);
    }
  }
  /** Somebody of the city in the clothes of the team or of the guards. */
  private meet(e: Extra, i: number, { crowd: { cast } }: Walkers): Real {
    const h = (k: number) => hash(i, k, 17); let who = Math.floor(h(1) * cast.length); while (cast[who].young) who = (who + 1) % cast.length;
    const { kit, has } = e.who, d = dress(h(2), cast[who], who, 0.3, false, []); new THREE.Color(kit === 'guard' ? 0xd6e82a : kit === 'coach' ? (h(3) < 0.25 ? COLOURS.grey : COLOURS.navy) : h(3) < 0.25 ? 0x2a2b2d : COLOURS.away.trim).toArray(d.ink, 0); d.ink[3] = kit === 'guard' ? 5 : h(4) < 0.6 ? 7 : 5;
    new THREE.Color(kit === 'guard' ? 0x15171a : h(5) < 0.5 ? 0x2a2d31 : 0x4a4538).toArray(d.ink, 4); d.ink[7] = 3; d.ink[8] = kit === 'guard' ? 0x15171a : kit === 'coach' ? (h(6) < 0.5 ? COLOURS.navy : COLOURS.green) : h(6) < 0.5 ? COLOURS.away.trim : 0xe6e6e2; d.kit = (has & HAS.cap || h(7) < 0.5) && !cast[who].wild ? bit(h(8) < 0.75 ? 'cap' : 'beanie') : 0;
    return { dress: d, act: new Act(h(9)), doing: e.does![Math.floor(h(10) * e.does!.length)], change: 3 + 9 * h(11), look: 0, aim: 0, until: 2 * h(12), seen: -9 };
  }
  /** The crew goes where the first down is, the coaches walk along with the ball. */
  think(t: number, w: number) {
    const { game } = this.site, [a, b, c, home, guest] = this.men, start = game.line - 10 * w, z = (yard: number) => zOf(max(0, min(100, yard))), move = game.phase === 'dead' ? 0 : 1;
    if (move && game.phase !== 'play') { a.go(25.6, z(start), 3.4); b.go(25.6, z(game.line), 3.4); c.go(25.15, z(game.spot), 3.4); }
    for (const m of [a, b, c]) if (hypot(m.vx, m.vz) > 0.8) m.look(NaN, NaN); else m.look(0, m.z);
    for (const [m, s] of [[home, 1], [guest, -1]] as [Man, 1 | -1][]) {
      if (game.phase === 'final' && game.since < 16) { m.go(-0.44 * s, 0, 2.6); const near = m.away(m.gx, 0) < 0.3; m.look(near ? s : NaN, near ? 0 : NaN); if (near && !m.act) m.start((p, q) => M.blend(p, M.SHAKE[0], M.SHAKE[1], 0.5 + 0.5 * sin(q * 10)), t, 3); continue; }
      const gz = max(-20, min(20, zOf(game.spot) + 2.5 * s)); if (Math.abs(gz - m.gz) > 3 && game.phase !== 'play') m.go(-25.75 * s, gz, 1.5); m.look(game.ball.x, game.ball.z); const glad = game.mood * s;
      if (!m.act && game.thrill > 0.7 && Math.random() < 0.02) { const k = glad > 0.2 ? 0 : 1; m.start((p, q) => { if (k) M.blend(p, M.HIPS, M.CALL, M.ease(0.1, 0.4, q)); else M.blend(p, M.CLAP[0], M.CLAP[1], 0.5 + 0.5 * sin(q * 15)); }, t, rnd(1.5, 3)); }
    }
  }
  show(squad: Squad, dt: number, t: number, ground: number) {
    const { site: { me, game, solid } } = this, k = min(1, dt * 1.6), glad = game.thrill > 0.62 && Math.abs(game.mood) > 0.35 ? Math.sign(game.mood) : 0;
    this.poses.forEach((s, i) => {
      const { p } = s; p.set(s.base); if (s.sway) M.idle(p, t + s.seed, s.sway); s.move?.(p, t); s.up += ((s.joy && s.joy === glad ? 1 : 0) - s.up) * min(1, dt * (2.5 + (i % 4)));
      if (s.up > 0.02) { M.rejoice(s.other, t + s.seed, [0, 1, 1, 3][i % 4]); M.blend(p, p, s.other, s.up); } squad.bend(this.first + i, p);
    });
    for (const e of this.extras) {
      if (e.eyes) { const to = Math.atan2(game.ball.x - e.x, e.z - game.ball.z), d = Math.atan2(sin(to - e.yaw), cos(to - e.yaw)); e.yaw += d * k; }
      if (!e.real || t - e.real.seen > 0.12) squad.put(e.who, e.row, e.x, ground, e.z, e.yaw, hypot(e.x - me.x, e.z - me.z, max(0, me.y - 2))); if (me.y < 2) solid(e.x, e.z, 0.26);
    }
    if (game.raise >= 0 || (game.phase === 'final' && game.since > 30)) for (const e of this.high) squad.put(e.who, e.row, e.x, 46.75, e.z, e.yaw, max(26, hypot(e.x - me.x, e.z - me.z, me.y - 47)));
    // Poles in their hands, and the camera above and behind the attack.
    const { poles, fly, rope, men, tmp } = this; poles.n = 0; for (let i = 0; i < 3; i++) { men[i].point(squad, 7, 0.21, 0.8, -0.03, tmp, ground); poles.follow(poles.add(tmp.x, ground, tmp.z, PI / 2), men[i], 0); } poles.done();
    const w = game.way, q = min(1, dt * 0.9), high = game.phase === 'play' ? 8.5 : game.phase === 'huddle' ? 6 : 10.5; rope.x += (game.ball.x * 0.7 - rope.x) * q; rope.z += (max(-52, min(52, game.ball.z - w * 12)) - rope.z) * q; rope.y += (high - rope.y) * q * 0.6; fly.n = 0; fly.follow(fly.add(rope.x, rope.y, rope.z, w < 0 ? 0 : PI), this, 0); fly.done();
  }
  }
/** Which way the four wires of the flying camera go. */
const CORNERS: [number, number, number][] = [[-52, 34, -70], [52, 34, -70], [-52, 34, 70], [52, 34, 70]];
