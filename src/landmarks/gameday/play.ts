import * as THREE from 'three';
import { Ball } from './ball';
import { digits, HAS, type Kit, P, type Pose, shapes, Squad, wardrobe } from './figure';
import { Man, Track, turn } from './men';
import * as M from './moves';
import { against, C, call, CX, CZ, DL, DR, DT1, DT2, FORMS, FS, GOAL_KICK, H, KICKOFF, LB1, LB2, LG, LT, NB, type Play, PUNTING, QB, RB, RG, RT, TE, type UV, X, Z } from './plays';
import { Edge, gear } from './sideline';
import { FIELD, type Game, type Make, type Part, type Phase, POSTS, type Side, type Site, YARD, type What, zOf } from './types';

// The game itself. A play is planned at the snap: who runs where, who has the ball when, and where it ends. Runners and receivers
// keep to ways worked out beforehand (Track), so a pass always meets its man; everybody else steers by himself towards what he
// has to do. All of them step aside for the rider, and a rider who catches the one with the ball has made a tackle.

const { abs, hypot, max, min, sign, sin, cos, PI } = Math, FEET = 0.092, SIDES: Side[] = ['home', 'away'];
const rnd = (a: number, b: number) => a + (b - a) * Math.random(), other = (s: Side): Side => (s === 'home' ? 'away' : 'home'), clip = (c: Parameters<typeof M.clip>[1]) => (p: Pose, t: number) => M.clip(p, c, t);
/** Numbers on the shirts, in the order of plays.ts: the attack, the defense, the kicker. */
const NUMBERS: Record<Side, [number[], number[], number]> = { home: [[61, 66, 75, 72, 78, 5, 28, 87, 18, 81, 13], [96, 93, 98, 55, 51, 54, 29, 22, 35, 31, 40], 4], away: [[55, 64, 68, 76, 71, 9, 33, 85, 17, 10, 84], [94, 99, 92, 58, 52, 45, 27, 21, 24, 32, 36], 3] };
/** How heavy and how tall, in the same order. */
const BUILD: [number, number][][] = [[[0.8, 1.02], [0.85, 1.03], [0.88, 1.03], [0.82, 1.05], [0.9, 1.05], [0.3, 1.01], [0.45, 0.96], [0.5, 1.03], [0.18, 0.99], [0.2, 1.01], [0.15, 0.95]], [[0.62, 1.03], [0.95, 1.02], [0.98, 1.01], [0.6, 1.03], [0.45, 1], [0.48, 0.99], [0.18, 0.96], [0.16, 0.97], [0.18, 0.98], [0.22, 0.98], [0.3, 0.99]]];
/** Two who push against each other: where they do, which way the one of the attack pushes, and until when. */
interface Pair { a: Man; d: Man; x: number; z: number; nx: number; nz: number; vx: number; vz: number; met: boolean; till: number; beat: number }
/** Who runs with the ball, when it ends, who brings him down, and how: at a tackle, beyond the sideline, in the end zone or on his own will. */
interface Run { m: Man; end: number; hunters: Man[]; how: 'down' | 'out' | 'score' | 'kneel'; more: number }
interface Heap { m: Man; dx: number; dz: number }

class Match implements Part {
  readonly object = new THREE.Group();
  private game: Game; private t: number; private squad!: Squad; private ball = new Ball(); readonly edge: Edge;
  private teams = {} as Record<Side, { o: Man[]; d: Man[]; k: Man }>; private men: Man[] = []; private judges: Man[] = []; private all: Man[] = [];
  private off: Man[] = []; private def: Man[] = [];
  /** The ball's place at the beginning of the play, and the way of the attack: 1 south. */ private bx = 0; private bz = 0; private w: 1 | -1 = -1;
  private next: 'down' | 'try' | 'kickoff' = 'down'; private kick: 'punt' | 'goal' | 'kickoff' | null = null; private play: Play | null = null; private last = ''; private fate = ''; private places: { off: UV[]; def: UV[] } = { off: [], def: [] };
  private pairs: Pair[] = []; private run: Run | null = null; private heap: { list: Heap[]; x: number; z: number; vx: number; vz: number; till: number } | null = null;
  /** Things that happen at a time. */ private later: { at: number; f: () => void }[] = [];
  private target: Man | null = null; private meet = 0; private over = false; private hold = 0; private carried = false; private seconds = 0; private swap = false; private long = 0; private star: Man | null = null; private tee = false;
  /** When each of them walks back after the whistle. */ private walks = new Map<Man, number>();

  constructor(private site: Site, things: THREE.BufferGeometry[]) {
    const { game } = site; this.game = game; this.t = game.t; let row = 0; const tone = () => Math.floor(Math.random() ** 0.8 * 6), who = (kit: Kit, number: number, bulk: number, size: number, has = 0) => ({ kit, number, bulk, size, has, tone: tone() });
    for (const s of SIDES) {
      const [o, d, k] = NUMBERS[s], make = (list: number[], b: [number, number][]) => list.map((n, i) => new Man(who(s, n, b[i][0], b[i][1], Math.random() < 0.35 ? 1 : 0), row++));
      this.teams[s] = { o: make(o, BUILD[0]), d: make(d, BUILD[1]), k: new Man(who(s, k, 0.12, 0.97), row++) }; const { o: a, d: b, k: c } = this.teams[s]; this.men.push(...a, ...b, c);
      // Their places at the side, as long as the others play.
      [...a, ...b, c].forEach((m, i) => { m.sx = (s === 'home' ? -1 : 1) * rnd(26.7, 27.7); m.sz = -20 + (i % 11) * 3.7 + (i > 10 ? 1.8 : 0) + rnd(-0.6, 0.6); m.drop(m.sx, m.sz, 0); m.rest = [M.HIPS, M.CROSSED, M.STAND, M.KNEES][i % 4]; });
    }
    for (let i = 0; i < 7; i++) { const m = new Man(who('judge', 0, rnd(0.2, 0.45), rnd(0.94, 0.98), HAS.cap + (i ? 0 : HAS.white)), row++); m.rest = [M.HIPS, M.KNEES, M.STAND, M.HIPS, M.STAND, M.KNEES, M.HIPS][i]; this.judges.push(m); }
    this.edge = new Edge(site, row, things); this.all = [...this.men, ...this.judges, ...this.edge.men]; this.object.add(this.ball.many.mesh, ...this.edge.things);
    this.bx = rnd(-FIELD.hash, FIELD.hash); this.setUp(); [...this.off, ...this.def].forEach((m) => { m.drop(m.gx + rnd(-3, 3), m.gz + rnd(-3, 3), 0); m.on = true; }); this.judges.forEach((m) => m.drop(rnd(-12, 12), this.bz + rnd(-9, 9), 0));
  }

  /** What draws them comes last, since it has to know how many there are. */
  dress(squad: Squad) { this.squad = squad; this.object.add(squad.group); }

  // ---- Small helpers ----
  private at(u: number, v: number): [number, number] { return [this.bx - this.w * u * YARD, this.bz + this.w * v * YARD]; }
  /** How many yards a place lies ahead of where the play began, and how many are missing to the goal. */
  private v(z: number) { return ((z - this.bz) * this.w) / YARD; }
  private get left() { return ((this.w * FIELD.goal - this.bz) * this.w) / YARD; }
  private say(what: What, good: Side, x = this.ball.x, z = this.ball.z) { this.game.events.push({ what, good, x, z }); }
  private phase(p: Phase) { this.game.phase = p; this.game.since = 0; }
  private wait(secs: number, f: () => void) { this.later.push({ at: this.t + secs, f }); }
  private stir(thrill: number, good?: Side) { const { game } = this; game.thrill = max(game.thrill, good === 'away' ? thrill * 0.6 : thrill); if (good) game.mood += ((good === 'home' ? 1 : -1) * thrill - game.mood) * 0.8; }

  // ---- Between the plays ----
  /** Chooses the next play and sends everybody there. */
  private setUp() {
    const { game } = this, { has } = game; this.w = game.way; this.bz = zOf(game.spot); this.pairs = []; this.run = null; this.heap = null; this.play = null; this.kick = null; this.fate = ''; this.over = false; this.target = null; this.star = null; this.hold = 0; this.later = []; this.long = rnd(5.8, 7.4); this.tee = false; this.walks.clear();
    const mine = this.teams[has], yours = this.teams[other(has)]; let off = [...mine.o], def = [...yours.d];
    if (this.next === 'kickoff') { this.kick = 'kickoff'; off = [...mine.d]; off[5] = mine.k; def = [...yours.o]; this.places = KICKOFF; game.kind = 'kickoff'; this.bx = 0; this.tee = true; }
    else if (this.next === 'try') { this.kick = 'goal'; off[Z] = mine.k; this.places = GOAL_KICK; game.kind = 'goal'; }
    else {
      // In the last seconds a kick has to do if it is enough, and whoever is behind does not give the ball away.
      const lead = game[has] - game[other(has)], late = game.quarter === 5 ? 1e3 : game.quarter === 4 ? game.clock : 1e4, near = this.left < 38, c = near && ((game.quarter === 2 && game.clock < 14) || (lead <= 0 && lead > -4 && (late < 12 || (late === 1e3 && game.down > 2)))) ? 'goal' : call(lead < 0 && (late < 150 || (lead < -3 && late < 400)) ? min(3, game.down) : game.down, game.togo, this.left, this.last);
      if (c === 'goal') { this.kick = c; off[Z] = mine.k; this.places = GOAL_KICK; game.kind = 'goal'; } else if (c === 'punt') { this.kick = c; off[QB] = mine.k; this.places = PUNTING; game.kind = 'punt'; }
      else { this.play = c; this.last = c.name; const o = FORMS[c.form]; this.places = { off: o, def: against(o, game.togo > 12 || game.down === 3 && game.togo > 7) }; game.kind = c.kind; }
    }
    this.off = off; this.def = def;
    for (const m of this.men) { const on = off.includes(m) || def.includes(m); if (!on && m.on) this.bench(m); m.on = on; this.calm(m); }
    // They huddle six or seven yards behind the ball, the others wait on their side of it.
    off.forEach((m, i) => { m.top = rnd(4.2, 5.5); if (this.kick) { this.place(m, i, true); return; } const a = (i / 11) * 2 * PI, r = i === QB ? 0.55 : 1.55 + 0.25 * (i % 2), [x, z] = this.at(-1 + r * sin(a), -7.5 + r * 0.85 * cos(a)), [cx, cz] = this.at(-1, -7.5); m.go(x, z, m.top); m.look(cx, cz); m.rest = i === QB ? M.READS : i % 3 ? M.KNEES : M.HIPS; });
    def.forEach((m, i) => { m.top = rnd(3.6, 5); const [u, v] = this.places.def[i], [x, z] = this.at(u * 0.8, this.kick ? v : v * 0.8 + 2.2); m.go(x, z, m.top); m.look(this.bx, this.bz); m.rest = [M.HIPS, M.KNEES, M.STAND, M.CROSSED][(i * 7 + game.down) % 4]; });
  }
  private calm(m: Man) { m.hands = null; m.reach = 0; m.crouch = 0; m.churn = 0; m.tied = false; m.track = null; m.sway = 1; if (!m.lies) m.stop(0.35); }
  private bench(m: Man) { m.go(m.sx, m.sz, rnd(4, 5.6)); m.look(NaN, NaN); m.rest = [M.HIPS, M.CROSSED, M.STAND, M.KNEES][Math.floor(rnd(0, 4))]; }
  /** Sends somebody to his place in the formation and tells him how to stand there. */
  private place(m: Man, i: number, off: boolean) {
    const [u, v] = this.places[off ? 'off' : 'def'][i], [x, z] = this.at(max(-24, min(24, u)), v), ahead = off ? 1 : -1; let look = this.at(u, v + ahead * 30), rest: Pose, bx = max(-22.6, min(22.6, x));
    if (this.kick === 'kickoff') { rest = off && i === 5 ? M.HIPS : M.BACKED; bx = max(-23.4, min(23.4, x)); }
    else if (off) rest = i === C ? M.SNAPPER : i <= RT ? M.THREE_ : this.kick === 'goal' ? (i === QB ? M.HOLDER : i === Z ? M.STAND : M.THREE_) : this.kick === 'punt' ? (i === QB ? M.GUN : i === X || i === Z ? M.WIDEOUT : M.BACKED) : i === QB ? (this.play!.form === 'eye' ? M.UNDER : M.GUN) : i === TE ? M.THREE_ : i === RB || (i === H && this.play!.form === 'eye') ? M.BEHIND : M.WIDEOUT;
    else rest = abs(v) < 1.4 ? (i === DL || i === DR ? M.THREE_ : M.FOUR) : abs(v) < 6 ? (abs(u) < 6 ? M.READY : M.BACKED) : M.BACKED;
    if (off && this.kick === 'goal' && i === QB) look = this.at(u - 3, v + 1.1);
    m.go(bx, z, max(m.top, 3)); m.look(look[0], look[1]); m.rest = rest; m.sway = rest === M.THREE_ || rest === M.FOUR || rest === M.SNAPPER ? 0.12 : 0.3;
  }
  private lineUp() { this.phase('set'); this.long = rnd(3.2, 4.6); this.off.forEach((m, i) => { m.top = this.kick === 'kickoff' ? 6 : rnd(3.4, 4.4); this.place(m, i, true); }); this.def.forEach((m, i) => { m.top = this.kick ? 6 : rnd(3, 4.2); this.place(m, i, false); }); }
  private ready() { return [...this.off, ...this.def].every((m) => !m.lies && m.away(m.gx, m.gz) < 0.35 && hypot(m.vx, m.vz) < 0.5); }
  /** The rider stands in the way of the play. */
  private blocked() { const { me } = this.site; return me.inside && me.y < 3 && abs(me.x - this.bx) < 11 && abs(this.v(me.z) + 1) < 8; }

  // ---- The snap ----
  private snap() {
    const { off, def, game, t } = this; this.phase('play'); game.ticks = this.next !== 'try'; this.say('snap', game.has, this.bx, this.bz); this.carried = false;
    for (const m of [...off, ...def]) { m.blur(0.16); m.sway = 0.4; m.rest = M.BACKED; } if (this.kick === 'goal') off[QB].rest = M.HOLDER;
    if (this.kick === 'kickoff') { this.kickOff(); return; }
    const [qx, qz] = [off[QB].x, off[QB].z], far = hypot(qx - this.bx, qz - this.bz); this.star = off[QB];
    // The center hands or throws it back between his legs.
    this.ball.x = this.bx; this.ball.z = this.bz; const secs = far < 2 ? 0.1 : 0.12 + far / 16;
    if (this.kick === 'goal') { this.goalKick(secs); return; }
    this.ball.fly(t, secs, qx + (this.bx - qx) * (0.35 / max(0.4, far)), FEET + (far < 2 ? 0.75 : 1.12), qz + (this.bz - qz) * (0.35 / max(0.4, far)), 0, () => { this.ball.give(off[QB], 'hands'); }); off[QB].hands = M.HOLD;
    off.forEach((m) => m.look(NaN, NaN)); if (this.kick === 'punt') { this.punt(); return; }
    const p = this.play!, r = Math.random(), hot = game.has === 'home' ? 0.06 : 0; // the home team is a little luckier
    this.fate = p.kind === 'run' ? (r < 0.15 ? 'stuffed' : r > 0.94 - hot / 2 ? 'away' : 'gain') : r < 0.57 + hot ? 'catch' : r < 0.8 + hot / 2 ? 'drop' : r < 0.835 ? 'steal' : r < 0.93 ? 'sack' : 'scramble';
    if (p.screen && this.fate !== 'catch') this.fate = 'catch';
    this.block(p); if (p.kind === 'run') this.rush(p); else this.pass(p);
  }
  /** Who pushes against whom. Those of the attack who have nobody help next to them or run ahead. */
  private block(p: Play) {
    const { off, def, t } = this, run = p.kind === 'run', busy = new Set<number>([QB, RB, ...(p.lead ?? []).map((l) => l[0]), ...Object.keys(p.routes ?? {}).map(Number)]), foes: [number, number][] = [[LT, DL], [LG, DT1], [RG, DT2], [RT, DR], ...(run ? [[C, LB1], [TE, LB2], [X, CX], [Z, CZ], [H, NB]] as [number, number][] : [])];
    const hole = run ? p.path![p.path!.length - 2][0] : 0, taken = new Set<Man>();
    for (const [i, j] of foes) {
      const a = off[i], d = def[j]; if (busy.has(i)) continue; taken.add(a); const u = this.places.off[i][0], out = i === LT || i === RT ? 1 : 0.45, far = j > DR;
      const [vx, vz] = run ? this.way(sign(u - hole || 1) * 0.55, rnd(0.2, 1.1)) : this.way(sign(u || 1) * 0.35 * out, p.screen ? -2.4 : -rnd(0.75, 1.15) * out);
      this.pairs.push({ a, d, x: 0, z: 0, nx: 0, nz: 0, vx: far ? vx * 0.4 : vx, vz: far ? vz * 0.6 : vz, met: false, till: t + (run ? rnd(2.2, 4) : p.screen ? 0.9 : rnd(3.4, 5)), beat: Math.random() * 9 });
    }
    for (const [i, ...way] of p.lead ?? []) off[i].follow(new Track(t + 0.1, off[i].x, off[i].z, 0, 0, (way as UV[]).map(([u, v]) => this.at(u, v)), 6.2, true));
    if (!run) { const c = off[C]; if (!busy.has(C)) { const [x, z] = p.screen ? this.at(-5, 6) : this.at(rnd(-0.8, 0.8), -2.2); c.go(x, z, p.screen ? 5 : 2.2); c.crouch = 0.6; c.hands = M.PUSH; if (!p.screen) c.look(...this.at(0, 20)); } }
    // A back who does not run out for a pass steps up and guards the quarterback.
    if (!run && !p.fake && !p.routes![RB]) { const b = off[RB], s = Math.random() < 0.5 ? -1 : 1; b.go(...this.at(s * 2, -4.6), 4); b.look(...this.at(s * 4, 6)); b.crouch = 0.6; b.hands = M.PUSH; }
  }
  private way(u: number, v: number): [number, number] { return [-this.w * u * YARD, this.w * v * YARD]; }

  // ---- Runs ----
  private rush(p: Play) {
    const { off, t, left } = this, sneak = p.name === 'sneak', m = off[sneak ? QB : RB], [lo, hi] = p.gain, path = p.path!, long = this.fate === 'away' && left > 12;
    const gain = min(left + 4, this.fate === 'stuffed' && !sneak ? rnd(-2, 0.6) : long ? hi + rnd(8, 45) : lo + (hi - lo) * Math.random() ** 1.5), way: [number, number][] = [], end = path[path.length - 1];
    for (const [u, v] of path) if (v < gain - 0.8 || way.length < 1) way.push(this.at(u, v));
    let u = end[0]; if (gain > end[1] + 2) { let v = end[1]; while (v < gain - 9) { v += 9; u += rnd(-3.5, 3.5) + sign(u || 1) * 0.8; way.push(this.at(this.keep(u), v)); } } else if (gain < end[1]) for (let i = 1; i < path.length; i++) if (path[i][1] > gain) { u = path[i - 1][0] + (path[i][0] - path[i - 1][0]) * max(0, min(1, (gain - path[i - 1][1]) / (path[i][1] - path[i - 1][1]))); break; }
    way.push(this.at(this.keep(u + (gain > end[1] ? rnd(-1, 1) : 0)), gain));
    const track = new Track(t + (sneak ? 0.12 : 0.22), m.x, m.z, 0, 0, way, long ? 8.6 : 7.6); m.follow(track); let give = 0;
    if (sneak) { m.crouch = 0.9; this.wait(0.15, () => this.ball.give(m)); }
    else {
      // The back passes the quarterback at the first point of his way; if that is far away, the ball is tossed to him.
      const [mx, mz] = this.at(...path[0]); let best = 9; for (let s = track.from; s < track.from + 2; s += 0.05) { const d = hypot(track.x(s) - mx, track.z(s) - mz); if (d < best) { best = d; give = s; } }
      const q = off[QB], toss = hypot(q.x - mx, q.z - mz) > 3.4 * YARD;
      if (toss) { give = t + 0.42; const land = give + 0.55; this.wait(give - t, () => { this.ball.fly(this.t, 0.55, track.x(land), FEET + 1.15, track.z(land), 1.2, () => this.ball.give(m)); q.hands = null; }); q.look(mx, mz); m.hands = M.HOLD; q.go(...this.at(-2.5, -3.5), 4); give = land; }
      else { const [gx, gz] = this.at(path[0][0] - sign(path[0][0] + 1.9 || 1) * 0.75, path[0][1] + 0.2); q.go(gx, gz, 5, give - 0.12); q.look(mx, mz); m.hands = M.TAKE; this.wait(give - t - 0.12, () => { q.hands = M.GIVE; }); this.wait(give - t, () => { this.ball.give(m); q.look(NaN, NaN); q.go(...this.at(-path[2][0] * 0.8 - 1, -8), 4.4); this.wait(0.3, () => { q.hands = null; }); }); }
    }
    this.wait(max(0.15, give - t), () => { m.hands = M.TUCK; this.carry(m, track, gain >= left); });
  }
  private keep(u: number) { const x = this.bx - this.w * u * YARD, y = max(-22.5, min(22.5, x)); return (this.bx - y) / (this.w * YARD); }
  /** From now on m has the ball and keeps to a way. Whoever can get to its end in time will be there. */
  private carry(m: Man, track: Track, score: boolean, how: Run['how'] = 'down') {
    const { t } = this, foes = this.off.includes(m) ? this.def : this.off, end = track.ends, x = track.x(end), z = track.z(end); m.hands = M.TUCK; this.star = m; this.run = { m, end, hunters: [], how: score ? 'score' : how, more: 0 };
    if (this.run.how !== 'down' && Math.random() < 0.5) return;
    const list = foes.filter((d) => !d.lies).map((d) => ({ d, need: d.away(x, z) / max(0.1, end - t), tied: d.tied })).filter((c) => c.need < 7.9 && (!c.tied || c.need < 4)).sort((a, b) => abs(a.need - 4.6) + (a.tied ? 2 : 0) - abs(b.need - 4.6) - (b.tied ? 2 : 0)).slice(0, score ? 1 : Math.random() < 0.55 ? 3 : 2);
    this.run.hunters = list.map((c) => c.d);
  }
  /** Those who have to bring the runner down. They read the play first and are there when it ends. */
  private hunt() {
    const r = this.run!, { t } = this, a = r.m.track; if (!a) return; const x = a.x(r.end), z = a.z(r.end), from = Math.atan2(a.x(r.end) - a.x(r.end - 0.2), -(a.z(r.end) - a.z(r.end - 0.2)));
    r.hunters.forEach((h, i) => {
      if (h.lies || h.act) return; const pair = this.pairs.find((q) => q.d === h || q.a === h), b = from + [0.5, -0.9, 2.6][i], px = x + sin(b) * 0.85, pz = z - cos(b) * 0.85, late = r.end + i * 0.22 - (r.how === 'score' ? -0.35 : 0.04), need = h.away(px, pz) / max(0.05, late - t);
      if (pair) { if (need > 3.6 || late - t < 0.9) this.part(pair); return; }
      if (need > 5.6 || late - t < 0.8) { h.go(px, pz, 9, late); h.look(late - t < 1 ? r.m.x : NaN, late - t < 1 ? r.m.z : NaN); } else { h.go(h.x + (x - h.x) * 0.4, h.z + (z - h.z) * 0.25, 4); h.look(r.m.x, r.m.z); }
      h.crouch = late - t < 0.7 ? 0.5 : 0.2;
    });
  }

  // ---- Passes ----
  private pass(p: Play) {
    const { off, def, t, left } = this, q = off[QB], under = p.form === 'eye', sack = this.fate === 'sack', at = t + p.at! + (this.fate === 'scramble' ? 0.4 : 0);
    for (const [k, way] of Object.entries(p.routes!)) { const i = Number(k), m = off[i], [u, v] = this.places.off[i], fast = i === TE || i === RB ? 7 : 8.4; m.follow(new Track(t + (i === RB ? 0.7 : 0.08), m.x, m.z, 0, 0, way!.map(([a, b]) => this.at(this.keep(u + a), min(v + b, left + 8))), p.to === i ? fast : fast - rnd(0.2, 1.2), true)); }
    this.target = off[p.to!];
    if (p.fake) { const b = off[RB], [x, z] = this.at(1, -4.6); q.go(x, z, 4.5, t + 0.95); b.follow(new Track(t + 0.15, b.x, b.z, 0, 0, [this.at(2, -4.8), this.at(4, -1.5)], 6, true)); this.wait(1, () => { const [a, c] = this.at(-3.5, -8); q.go(a, c, 5.4); }); }
    else { const [x, z] = this.at(q === off[QB] && p.screen ? 1 : rnd(-0.5, 0.5), under ? -7.2 : -7.4); this.wait(0.3, () => { q.go(x, z, under ? 5 : 3.4); }); }
    q.look(...this.at(0, 20)); this.wait(max(0.5, p.at! - 1), () => q.look(this.target!.x, this.target!.z));
    if (sack) {
      const d = def[Math.random() < 0.5 ? DL : DR], end = t + p.at! + rnd(0.5, 1.2); this.wait(1.5, () => { const pair = this.pairs.find((k) => k.d === d); if (pair) this.part(pair); q.go(...this.at(rnd(-2, 2), -9), 3); });
      this.wait(p.at! + 0.2, () => { this.run = { m: q, end, hunters: [d], how: 'down', more: 0 }; q.track = new Track(this.t, q.x, q.z, q.vx, q.vz, [this.at(this.keep(rnd(-2.5, 2.5)), -8.6)], 2.4, true); this.run.end = max(end, this.t + 0.6); this.star = q; }); return;
    }
    if (this.fate === 'scramble') {
      this.wait(at - t, () => { const s = Math.random() < 0.5 ? -1 : 1, gain = rnd(-1, min(left - 1, 13)), out = Math.random() < 0.4; q.hands = M.TUCK; q.look(NaN, NaN); const k = this.w * s < 0 ? 24.9 : -24.9, u = (this.bx - k) / (this.w * YARD); const track = new Track(this.t, q.x, q.z, q.vx, q.vz, [this.at(s * 7, -6), this.at(s * 10, -1), out ? this.at(u, gain) : this.at(this.keep(s * 13), gain)], 6.8); q.follow(track); this.carry(q, track, false, out ? 'out' : 'down'); }); return;
    }
    this.wait(at - t - M.RELEASE, () => { q.look(this.target!.x, this.target!.z); q.start(clip(M.THROW), this.t, 0.95, 0.12); this.ball.give(q, 'right'); });
    this.wait(at - t, () => this.release(p));
  }
  private release(p: Play) {
    const { ball, t, target, def, game } = this, m = target!, f = this.fate, a = m.track, deep = p.name === 'go' || p.name === 'post' || p.name === 'fade'; let secs = 1, x = m.x, z = m.z;
    // He runs on while the ball is in the air: aim where he will be.
    for (let i = 0; i < 5; i++) { const d = hypot(x - ball.x, z - ball.z); secs = deep ? 0.35 + d / 19.5 : 0.12 + d / 21; if (a) { x = a.x(t + secs); z = a.z(t + secs); } }
    this.meet = t + secs; const near = def.filter((d) => !this.pairs.some((q) => q.d === d)).sort((b, c) => b.away(x, z) - c.away(x, z)), d = near[0], high = deep ? 1.95 : 1.45;
    this.say('throw', game.has); this.off[QB].hands = null;
    ball.fly(t, secs, x + (f === 'drop' ? rnd(-0.35, 0.35) : 0), FEET + high, z, 0, () => this.caught(d));
    // The nearest defender goes for the ball or for the man, the others run there too.
    near.forEach((n, i) => { if (i > 3) return; const k = i ? 2.6 : f === 'steal' ? 0 : f === 'drop' ? 0.55 : 1.15, b = rnd(-0.7, 0.7) + (this.w > 0 ? PI : 0); n.go(x + sin(b) * k, z - cos(b) * k, 8.6, i || n.away(x, z) / secs > 9.2 ? 0 : t + secs); n.look(NaN, NaN); });
  }
  private caught(d: Man) {
    const m = this.target!, { ball, game, fate, left, t } = this, foe = other(game.has); m.reach = 0;
    if (fate === 'steal' && d.away(ball.x, ball.z) < 2.2) {
      ball.give(d); this.say('steal', foe); this.stir(1, foe); this.carried = true; d.blur();
      if (this.v(d.z) > left - 0.5) { this.star = d; this.settle(d); return; } // behind his own goal line he keeps it and kneels
      const back = rnd(3, 26), v = this.v(d.z), track = new Track(t, d.x, d.z, d.vx, d.vz, [this.at(this.keep((this.bx - d.x) / (this.w * YARD) + rnd(-7, 7)), v - back * 0.4), this.at(this.keep(rnd(-14, 14)), v - back)], 7.8); d.follow(track); this.carry(d, track, false); return;
    }
    if (fate === 'drop' || fate === 'steal') { this.say('drop', foe); this.stir(0.45, foe); ball.loose(rnd(-2, 2), rnd(0.5, 2.6), rnd(-2, 2)); m.start((p, s) => { M.blend(p, M.CATCH, M.KNEES, M.ease(0.1, 0.7, s)); }, t, 1.6); this.wait(0.75, () => this.whistle('drop')); return; }
    const v = this.v(m.z); ball.give(m); m.blur(); m.hands = M.TUCK; this.say('catch', game.has); this.stir(min(1, 0.45 + v * 0.014), game.has);
    if (v >= left) { this.touchdown(m); return; }
    const u = (this.bx - m.x) / (this.w * YARD), p = this.play!, wild = Math.random() < 0.16, more = p.screen ? rnd(4, 15) : wild ? rnd(10, 45) : rnd(1, 6), out = !wild && abs(m.x) > 17 && Math.random() < 0.5, end = min(left + 5, v + more), side = (this.bx - sign(m.x) * 25.1) / (this.w * YARD);
    const track = new Track(t, m.x, m.z, m.vx, m.vz, [...(more > 9 ? [this.at(this.keep(u + rnd(-4, 4)), v + more * 0.45)] : []), out ? this.at(side, end) : this.at(this.keep(u - sign(u) * rnd(0, 3)), end)], wild ? 8.8 : 7.8); m.follow(track); this.carry(m, track, end > left, out ? 'out' : 'down');
  }

  // ---- Kicks ----
  private goalKick(secs: number) {
    const { off, def, ball, t, game } = this, q = off[QB], k = off[Z], [sx, sz] = this.at(0.12, -7.1), far = POSTS.z * this.w - sz, d = abs(far) / YARD, good = Math.random() < (d < 35 ? 0.96 : d < 46 ? 0.85 : 0.68), kick = 1.32, yaw = this.w > 0 ? PI : 0;
    ball.fly(t, secs + 0.05, sx, FEET + 0.42, sz, 0, () => ball.give(q, 'hands')); this.wait(0.78, () => ball.lie(sx, sz, true)); q.tied = true;
    const px = sx + cos(yaw) * -0.1 - sin(yaw) * 0.42, pz = sz + sin(yaw) * -0.1 + cos(yaw) * 0.42; k.look(sx, sz); this.wait(0.5, () => k.go(px, pz, 6, t + kick)); this.wait(kick - 0.13, () => k.start(clip(M.KICK), this.t, 0.75, 0.12));
    this.wait(kick, () => {
      const T = abs(far) / 23.5, x = good ? rnd(-1.6, 1.6) : rnd(3.6, 5.5) * (Math.random() < 0.5 ? -1 : 1), on = (59 - POSTS.z) / 23.5; ball.x = sx; ball.z = sz; ball.y = FEET + 0.2; this.say('kick', game.has); this.stir(0.5);
      ball.fly(this.t, T, x, FEET + rnd(5.2, 8.5), POSTS.z * this.w, 2.4, () => { const s = good ? game.has : other(game.has); this.say(good ? 'fieldgoal' : 'miss', s); this.stir(this.next === 'try' ? 0.6 : 0.9, s); this.fate = good ? 'good' : 'miss'; const { vx, vy, vz } = ball; ball.loose(vx, vy, vz); this.wait(on, () => { ball.vx *= 0.1; ball.vz *= 0.06; }); this.wait(0.5, () => this.whistle('kick')); });
    });
    const foes = def.slice(0, 9); foes.forEach((m, i) => { const [x, z] = this.at(this.places.def[i][0] * 0.75, -1.1); this.wait(rnd(0.05, 0.2), () => { m.go(x, z, 3.2); m.crouch = 0.4; m.hands = M.PUSH; }); this.wait(kick - rnd(0.05, 0.2), () => m.start((p, s) => { M.blend(p, M.BACKED, M.UP, M.ease(0, 0.18, s)); p[P.rise] = 0.5 * max(0, sin(min(1, max(0, s - 0.08) / 0.6) * PI)); }, this.t, 0.95, 0.1)); });
    off.forEach((m, i) => { if (i !== QB && i !== Z) { m.hands = M.PUSH; m.crouch = 0.8; m.churn = 0.8; const [x, z] = this.at(this.places.off[i][0], this.places.off[i][1] - 0.25); m.go(x, z, 1); m.look(...this.at(this.places.off[i][0], 9)); } });
  }
  private punt() {
    const { off, def, ball, t, game } = this, k = off[QB], kick = 2.05, r = def[FS], far = min(rnd(40, 50), this.left - rnd(4, 10)), hang = rnd(3.9, 4.4), [lx, lz] = this.at(this.keep(rnd(-9, 9)), far - 0.5);
    k.look(...this.at(0, 30)); this.wait(1.15, () => { const [x, z] = this.at(0.2, -12); k.go(x, z, 4, t + kick); }); this.wait(kick - 0.16, () => k.start(clip(M.PUNT), this.t, 0.85, 0.12));
    this.wait(kick - 0.1, () => { ball.loose(0, -0.6, this.w * 2.6); });
    this.wait(kick, () => { ball.y = FEET + 0.62; this.say('kick', game.has); this.stir(0.45); this.meet = this.t + hang; this.target = r; ball.fly(this.t, hang, lx, FEET + 1.4, lz, Math.random() < 0.3 ? 1.6 : 0, () => this.returned(r)); this.wait(0.35, () => r.go(lx, lz, 7, this.t + hang - 0.9)); r.look(ball.x, ball.z); });
    this.pairUp([[LT, 0], [LG, 1], [RG, 2], [RT, 3], [H, 4], [TE, 5]], kick + 0.2);
    // Two fast men run down along the sidelines, the others follow after the kick.
    for (const i of [X, Z]) { const m = off[i]; m.follow(new Track(t + 0.05, m.x, m.z, 0, 0, [this.at(this.keep(this.places.off[i][0] * 1.05), 12), [lx + sign(m.x - lx) * 3, lz - this.w * 2.5]], 8.4, true)); def[i === X ? CX : CZ].go(m.x + 1, m.z + this.w * 26, 7.6); }
    this.wait(kick + 0.3, () => off.forEach((m, i) => { if (i !== QB && i !== X && i !== Z) { this.free(m); m.go(lx + (i - 5) * 3.2, lz - this.w * rnd(9, 15), rnd(6, 7.4)); m.look(NaN, NaN); } })); this.wait(kick + 0.8, () => def.forEach((m, i) => { if (i !== FS) { this.free(m); m.go(lx + (i - 5) * 3, lz - this.w * rnd(4, 12), rnd(5, 6.8)); } }));
  }
  private kickOff() {
    const { off, def, ball, t, game } = this, k = off[5], kick = 1.5, back = this.left < 70 && Math.random() < 0.22, r = def[Math.random() < 0.5 ? Z : H], hang = rnd(3.7, 4.2), [lx, lz] = this.at(this.keep((this.bx - r.gx) / (this.w * YARD) + rnd(-3, 3)), back ? rnd(68, 72) : rnd(56, 63)), yaw = this.w > 0 ? PI : 0;
    ball.lie(this.bx, this.bz, true); k.go(this.bx + cos(yaw) * -0.1 - sin(yaw) * 0.42, this.bz + sin(yaw) * -0.1 + cos(yaw) * 0.42, 7, t + kick); this.wait(kick - 0.13, () => k.start(clip(M.KICK), this.t, 0.75, 0.12));
    this.wait(kick, () => {
      ball.y = FEET + 0.2; this.say('kick', game.has); this.stir(0.7); this.meet = this.t + hang; this.target = r; r.go(lx, lz, 7.5, this.t + hang - 0.6); r.look(this.bx, this.bz);
      ball.fly(this.t, hang, lx, FEET + 1.4, lz, 2.6, () => this.returned(r, back));
      // Nobody else moves before the ball is there.
      this.wait(hang - 0.1, () => { off.forEach((m, i) => { if (i !== 5) { m.crouch = 0; m.go(lx + (m.x - lx) * 0.45, lz - this.w * rnd(14, 18), rnd(7, 8.3)); m.look(NaN, NaN); } }); if (!back) this.pairUp([[0, 1], [1, 0], [2, 2], [3, 4], [4, 5], [7, 3], [6, 7]], 6, 1.9); });
    });
  }
  /** The kick comes down where somebody waits for it. */
  private returned(r: Man, back = false) {
    const { ball, game, t } = this, side = other(game.has); r.reach = 0; ball.give(r); r.blur(); this.carried = true; this.say('catch', side); const v = this.v(r.z), u = (this.bx - r.x) / (this.w * YARD);
    if (back) { this.star = r; this.settle(r); return; }
    if (this.kick === 'punt' && Math.random() < 0.4) { r.hands = M.TUCK; r.go(r.x, r.z, 1); this.fate = 'fair'; this.wait(0.35, () => this.whistle('fair')); return; }
    const big = Math.random() < 0.12, far = this.kick === 'punt' ? (big ? rnd(18, 40) : rnd(3, 12)) : big ? rnd(35, 55) : rnd(20, 31), way = [this.at(this.keep(u + rnd(-5, 5)), v - far * 0.35), this.at(this.keep(u + rnd(-9, 9)), v - far * 0.7), this.at(this.keep(u + rnd(-9, 9)), v - far)] as [number, number][], track = new Track(t, r.x, r.z, r.vx, r.vz, way, 8.2); r.follow(track); this.stir(big ? 0.85 : 0.6, big ? side : undefined); this.carry(r, track, false);
  }
  private settle(m: Man) { m.hands = M.TUCK; m.go(m.x, m.z, 1); m.start((p, s) => M.blend(p, M.CATCH, M.KNEEL, M.ease(0.1, 0.8, s)), this.t, 2.4); this.fate = 'touchback'; this.wait(0.9, () => this.whistle('touchback')); }
  private pairUp(list: [number, number][], secs: number, speed = 0) { for (const [i, j] of list) this.pairs.push({ a: this.off[i], d: this.def[j], x: 0, z: 0, nx: 0, nz: 0, vx: 0, vz: this.w * (speed || -rnd(0.2, 0.6)), met: false, till: this.t + secs * rnd(0.85, 1.1), beat: Math.random() * 9 }); }

  // ---- What goes on while they play ----
  private part(p: Pair) { const i = this.pairs.indexOf(p); if (i >= 0) this.pairs.splice(i, 1); this.free(p.a); this.free(p.d); }
  /** One of them has won, or the whistle has blown: he throws the other over, shoves him away, or both let go and look for the ball. */
  private split(p: Pair) {
    const { t, ball, game } = this, [won, lost] = Math.random() < 0.5 ? [p.a, p.d] : [p.d, p.a], how = Math.random(), a = Math.atan2(lost.x - won.x, won.z - lost.z), over = game.phase !== 'play'; this.part(p); if (!p.met || won.lies || lost.lies) return;
    if (how < 0.22 && !this.run?.hunters.includes(lost)) { lost.tied = true; lost.lies = -1; lost.nap = rnd(0.8, 1.5); lost.yaw = a + PI; lost.start(clip(M.BACKWARDS), t, Infinity, 0.12); won.hands = M.PUSH; }
    else if (how < 0.6) { lost.go(lost.x + sin(a) * rnd(1.1, 2), lost.z - cos(a) * rnd(1.1, 2), 3); lost.look(won.x, won.z); won.hands = M.PUSH; }
    else { won.look(ball.x, ball.z); lost.look(ball.x, ball.z); lost.go(lost.x + sin(a) * 0.5, lost.z - cos(a) * 0.5, 2); }
    this.wait(rnd(0.25, 0.5), () => { won.hands = null; }); if (!over) return; won.rest = how < 0.4 ? M.HIPS : M.STAND; lost.rest = how > 0.8 ? M.KNEES : M.HIPS; for (const m of [won, lost]) this.walks.set(m, t + rnd(0.7, 1.6));
  }
  private free(m: Man) { m.tied = false; m.hands = null; m.crouch = 0; m.churn = 0; m.go(m.x, m.z, 6); m.look(NaN, NaN); }
  private push(dt: number) {
    const { t, site: { me } } = this;
    for (const p of [...this.pairs]) {
      const { a, d } = p; if (t > p.till) { this.split(p); continue; } if (a.lies || d.lies || (p.met && me.inside && me.y < 2 && hypot(p.x - me.x, p.z - me.z) < 2.2)) { this.part(p); continue; } const dx = d.x - a.x, dz = d.z - a.z, far = hypot(dx, dz) || 1;
      if (!p.met) {
        if (far < 1.05) { p.met = true; p.x = (a.x + d.x) / 2; p.z = (a.z + d.z) / 2; p.nx = dx / far; p.nz = dz / far; a.tied = d.tied = true; a.hands = d.hands = M.PUSH; a.crouch = d.crouch = 0.75; a.churn = d.churn = 1.1; a.track = null; }
        else { a.go(d.x, d.z, far > 5 ? 6 : 3.6); a.crouch = 0.5; a.look(d.x, d.z); a.hands = far < 2 ? M.PUSH : null; if (abs(this.v(d.z)) < 1.6 || d.away(d.gx, d.gz) < 0.5) { d.go(a.x, a.z, 3.4); d.look(a.x, a.z); d.crouch = 0.5; } continue; }
      }
      // They sway against each other, and slowly one of them wins.
      const sway = sin(t * 2.3 + p.beat) * 0.25 + sin(t * 5.1 + p.beat * 3) * 0.12, vx = p.vx + p.nz * sway, vz = p.vz - p.nx * sway, k = min(1, dt * 7), a0 = sin(t * 0.9 + p.beat) * 0.35 * dt; p.x += vx * dt; p.z += vz * dt; const nx = p.nx - p.nz * a0; p.nz += p.nx * a0; p.nx = nx;
      for (const [m, s] of [[a, -1], [d, 1]] as [Man, number][]) { m.x += (p.x + p.nx * 0.44 * s - m.x) * k; m.z += (p.z + p.nz * 0.44 * s - m.z) * k; m.vx = vx; m.vz = vz; m.look(m.x - p.nx * s, m.z - p.nz * s); }
      d.hands = sin(t * 1.9 + p.beat * 5) > 0.55 ? M.SWIM : M.PUSH;
    }
  }
  /** What the defenders do who have nobody to push: they cover their man, hold the middle, or go to the one with the ball. */
  private cover() {
    const { def, off, run, t, pairs, play } = this; if (this.kick) { if (run) this.swarm([...def, ...off]); return; }
    if (run && run.m !== off[QB] || this.fate === 'scramble' && run) { this.swarm(def); return; }
    if (this.ball.state === 'flies' && this.target && this.meet > t) return;
    const tau = this.game.since, pairsOf = new Set(pairs.map((p) => p.d));
    def.forEach((d, j) => {
      if (pairsOf.has(d) || d.lies || run?.hunters.includes(d) || d.act) return; const i = ({ [CX]: X, [CZ]: Z, [NB]: H, [LB1]: RB, [LB2]: TE } as Record<number, number>)[j], m = i === undefined ? null : off[i];
      if (m && (play!.kind === 'pass' ? play!.routes![i!] : j >= NB)) { const cushion = max(0.95, 4.6 - 1.7 * tau), fx = m.x + m.vx * 0.12, fz = m.z + m.vz * 0.12, back = this.v(m.z) > this.v(d.z) - 1.5; d.go(fx - sign(fx) * 0.45, fz + this.w * cushion * YARD, back ? 8.3 : 4.2); if (back) d.look(NaN, NaN); else d.look(m.x, m.z); d.crouch = back ? 0 : 0.4; }
      else if (j >= FS) { let deep = 0, x = 0; for (const k of [X, Z, H, TE]) if (this.v(off[k].z) > deep) { deep = this.v(off[k].z); x = off[k].x; } const [gx, gz] = this.at((j === FS ? -4 : 5) * (deep > 14 ? 0.3 : 1), max(this.places.def[j][1], min(deep + 4, this.left + 7))); d.go(gx * 0.6 + x * (deep > 14 ? 0.4 : 0), gz, 7); d.look(this.ball.x, this.ball.z); d.crouch = 0.25; }
      else { const [gx, gz] = this.at(this.places.def[j][0] * (play!.kind === 'pass' ? 1.6 : 0.6), play!.kind === 'pass' ? 7.5 : 2.6); d.go(gx, gz, play!.kind === 'pass' ? 4.4 : 3); d.look(this.ball.x, this.ball.z); d.crouch = 0.45; }
    });
  }
  /** A lineman who has nobody left takes the next free one. If there is none he follows the ball. */
  private help() {
    const { off, def, run, t, ball, pairs } = this, busy = new Set(pairs.flatMap((p) => [p.a, p.d]));
    for (const i of [C, LG, RG, LT, RT, TE]) {
      const a = off[i]; if (busy.has(a) || a.lies || a.act || a.tied || a.track || run?.m === a || this.target === a) continue; const gone = ball.state === 'flies' || (run && this.v(run.m.z) > this.v(a.z) + 3);
      const foe = gone ? null : def.filter((d) => !busy.has(d) && !d.lies && !d.act && !run?.hunters.includes(d) && a.away(d.x, d.z) < (run ? 6.5 : 3.6)).sort((p, q) => a.away(p.x, p.z) - a.away(q.x, q.z))[0];
      if (foe) { busy.add(foe); pairs.push({ a, d: foe, x: 0, z: 0, nx: 0, nz: 0, vx: 0, vz: this.w * rnd(-0.2, 0.7), met: false, till: t + rnd(1.2, 2.4), beat: Math.random() * 9 }); }
      else if (gone) { a.crouch = 0; a.hands = null; a.go(a.x + (ball.x - a.x) * 0.3, a.z + (ball.z - a.z) * 0.6, 4.4); a.look(NaN, NaN); } else if (!a.hands) { a.look(ball.x, ball.z); a.crouch = 0.4; }
    }
  }
  /** All others run after the one with the ball, but leave the last step to those who bring him down. */
  private swarm(list: Man[]) {
    const r = this.run!, { m } = r, mine = this.off.includes(m), busy = new Set(this.pairs.flatMap((p) => [p.a, p.d]));
    for (const d of list) {
      if (d === m || d.lies || d.act || busy.has(d) || r.hunters.includes(d) || d.track) continue; const foe = this.off.includes(d) !== mine, px = m.x + m.vx * 0.55, pz = m.z + m.vz * 0.55, dx = d.x - px, dz = d.z - pz, far = hypot(dx, dz) || 1, keep = foe ? 2.1 : 3; d.crouch = 0; d.hands = null;
      if (far > keep) d.go(px + (dx / far) * keep, pz + (dz / far) * keep, foe ? 7.3 : 5.6); else d.go(d.x + m.vx * 0.3, d.z + m.vz * 0.3, 5); if (far > 5) d.look(NaN, NaN); else d.look(m.x, m.z);
    }
  }
  /** Nobody stands within somebody else. */
  private apart() {
    const list = this.men.filter((m) => m.on && !m.tied && !m.lies);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j], dx = b.x - a.x, dz = b.z - a.z, d = dx * dx + dz * dz; if (d > 0.42 || d < 1e-6) continue; const k = (0.65 - Math.sqrt(d)) * 0.12, l = Math.sqrt(d); if (a !== this.run?.m) { a.x -= (dx / l) * k; a.z -= (dz / l) * k; } if (b !== this.run?.m) { b.x += (dx / l) * k; b.z += (dz / l) * k; } }
  }
  private running() {
    const r = this.run!, { m } = r, { t, site: { me }, game } = this, v = this.v(m.z), mine = this.off.includes(m);
    if (mine && !this.carried && this.kick !== 'kickoff' && v >= this.left && r.how === 'score') { this.touchdown(m); return; }
    game.thrill = max(game.thrill, min(0.95, 0.35 + max(0, mine ? v : 0) * 0.016 + (r.how === 'score' ? 0.3 : 0)) * ((mine ? game.has : other(game.has)) === 'home' ? 1 : 0.7));
    // The rider got him.
    if (me.inside && me.y < 1.6 && me.v > 1.5 && m.away(me.x, me.z) < 1.15) { this.tackle(m, null); this.stir(1); return; }
    if (r.how === 'out' ? abs(m.x) > FIELD.side + 0.15 : false) { this.run = null; m.go(m.x + sign(m.x) * 1.3, m.z + m.vz * 0.4, 3); this.whistle('out'); return; }
    if (t < r.end - 0.12) return; const h = r.hunters.filter((q) => !q.lies && !q.tied).sort((a, b) => a.away(m.x, m.z) - b.away(m.x, m.z))[0], near = h ? h.away(m.x, m.z) : 99;
    if (near < 1.45) { this.tackle(m, h); return; }
    if (t < r.end) return;
    // Nobody is there: he goes on for a few yards.
    if (r.more++ < 6) { const on = rnd(5, 9), nv = v + on * (mine ? 1 : -1), u = (this.bx - m.x) / (this.w * YARD), goal = mine && nv >= this.left, track = new Track(t, m.x, m.z, m.vx, m.vz, [this.at(this.keep(u + rnd(-2, 2)), goal ? this.left + 4 : nv)], 8); m.follow(track); const more = r.more; this.carry(m, track, goal); this.run!.more = more; }
    else this.tackle(m, null);
  }
  private tackle(m: Man, h: Man | null) {
    const { t, game } = this, v = hypot(m.vx, m.vz), yaw = v > 0.5 ? Math.atan2(m.vx, -m.vz) : m.yaw; if (this.run) this.run.hunters = this.run.hunters.filter((x) => x !== h);
    const from = h ? Math.atan2(m.x - h.x, h.z - m.z) : yaw + rnd(-1, 1), front = abs(turn(from, yaw)) > 2, side = abs(turn(from, yaw)) > 0.9 && !front;
    this.say('hit', this.carried ? game.has : other(game.has), m.x, m.z); if (this.fate === 'sack') { this.say('sack', other(game.has), m.x, m.z); this.stir(0.95, other(game.has)); } else this.stir(min(1, game.thrill + 0.12));
    m.track = null; m.tied = true; m.look(NaN, NaN); m.nap = 1.5; m.lies = front ? -1 : 1; m.start(clip(front ? M.BACKWARDS : side ? M.ASIDE : M.FALL), t, Infinity, 0.12); m.yaw = front ? from + PI : yaw;
    const list: Heap[] = [{ m, dx: 0, dz: 0 }], back = front ? 0.75 : 0.95;
    if (h) { h.track = null; h.due = 0; h.tied = true; h.look(NaN, NaN); h.lies = 1; h.nap = rnd(1.3, 1.6); m.nap = rnd(1.8, 2.1); h.lift = front ? 0.2 : 0.1; h.hands = null; h.start(clip(M.DIVE), t, Infinity, 0.1); h.yaw = from; list.push({ m: h, dx: -sin(from) * back, dz: cos(from) * back }); }
    this.heap = { list, x: m.x, z: m.z, vx: front ? sin(from) * 1.6 : m.vx * 0.5, vz: front ? -cos(from) * 1.6 : m.vz * 0.5, till: t + 0.75 }; const helper = this.run?.hunters.find((q) => !q.lies && !q.tied && q.away(m.x, m.z) < 3.4); this.run = null;
    if (helper) this.wait(0.24, () => { const a = Math.atan2(m.x - helper.x, helper.z - m.z), q = this.heap; if (!q || helper.lies) return; helper.tied = true; helper.lies = 1; helper.nap = rnd(0.7, 0.95); helper.lift = 0.3; helper.yaw = a; helper.look(NaN, NaN); helper.start(clip(M.DIVE), this.t, Infinity, 0.12); q.list.push({ m: helper, dx: -sin(a) * 1.0, dz: cos(a) * 1.0 }); });
    this.wait(0.62, () => this.whistle('down'));
  }
  private slide(dt: number) {
    const h = this.heap!; const k = Math.exp(-4.2 * dt); h.vx *= k; h.vz *= k; h.x += h.vx * dt; h.z += h.vz * dt;
    for (const { m, dx, dz } of h.list) { const q = min(1, dt * 11); m.x += h.vx * dt + (h.x + dx - m.x) * q; m.z += h.vz * dt + (h.z + dz - m.z) * q; m.vx = h.vx; m.vz = h.vz; } if (this.t > h.till) this.heap = null;
  }

  // ---- The whistle, and what it means ----
  private touchdown(m: Man) {
    const { game } = this, s = game.has; if (this.over) return; this.over = true; this.run = null; game[s] += 6; game.ticks = false; this.say('touchdown', s, m.x, m.z); this.say('whistle', s, m.x, m.z); this.stir(1, s); game.mood = s === 'home' ? 1 : -1; this.star = m; this.phase('party'); this.next = 'try'; this.long = 10.5; this.later = [];
    game.spot = game.line = game.way > 0 ? 85 : 15; game.down = 1; game.togo = 0;
    for (const q of [...this.pairs]) this.split(q); this.judges.forEach((j, i) => { if (i > 1) j.start((p) => p.set(M.SCORE), this.t + 0.1 * i, 3.4); });
    m.go(max(-20, min(20, m.x + m.vx * 0.5)), sign(m.z) * min(53.5, abs(m.z) + 3), 4); this.wait(1.1, () => { m.look(m.x, 0); m.start(clip(M.SLAM), this.t, 1.1, 0.25); this.ball.give(m, 'right'); this.wait(0.41, () => { this.ball.loose(rnd(-1, 1), -7, -sign(m.z) * 2); }); this.wait(1.1, () => m.start((p, t) => M.rejoice(p, t, 2), this.t, 7)); });
    this.off.filter((q) => q !== m && !q.lies).forEach((q, i) => { q.stop(); this.wait(rnd(0.05, 0.5), () => { const a = (i / 10) * 2 * PI + 0.3, r = i % 2 ? 1.5 : 2.3; q.go(m.gx + sin(a) * r, m.gz + cos(a) * r * 0.8, rnd(6.2, 7.6)); q.look(m.gx, m.gz); const ends = rnd(8.5, 10); const jump = () => { if (this.game.phase !== 'party' || this.game.since > ends) return; if (q.away(q.gx, q.gz) < 1) q.start((p, t) => M.rejoice(p, t + i, [0, 1, 0, 3, 2][i % 5]), this.t, 2.4); this.wait(rnd(0.6, 2.6), jump); }; this.wait(1.2, jump); }); });
    // The others turn away and walk to their own side in twos and threes.
    const side = s === 'home' ? 1 : -1; this.def.forEach((q, i) => { q.track = null; q.look(NaN, NaN); q.hands = null; q.rest = [M.HIPS, M.KNEES, M.STAND, M.HIPS][i % 4]; if (!q.lies) this.wait(rnd(0.6, 2), () => { q.go(side * (9 + 4.5 * (i % 3) + rnd(-0.8, 0.8)), sign(m.z) * (FIELD.goal - (11 + 3 * (i >> 2) + rnd(-0.8, 0.8)) * YARD), rnd(1.6, 2.8)); q.look(NaN, NaN); }); });
  }
  private whistle(why: string) {
    if (this.over) return; this.over = true; const { game, ball, left } = this, s = game.has, foe = other(s); let v = this.v(this.star ? this.star.z : ball.z), x = this.star ? this.star.x : ball.x; this.say('whistle', s); this.run = null; this.long = 4.2; this.swap = false; game.ticks = why !== 'out' && why !== 'drop' && why !== 'kick';
    game.hurry = 40; this.later = this.later.filter((l) => l.at < this.t + 0.4); const busy = new Set<Man>();
    // Not all of them have heard it at once.
    for (const p of [...this.pairs]) if (p.met) { p.till = this.t + rnd(0.05, 0.85); busy.add(p.a).add(p.d); } else this.part(p);
    for (const m of [...this.off, ...this.def]) { m.reach = 0; if (!busy.has(m)) this.walks.set(m, this.t + rnd(0.5, 1.8)); if (m.lies || m.act || busy.has(m)) continue; m.rest = [M.HIPS, M.STAND, M.KNEES, M.STAND, M.HIPS][Math.floor(rnd(0, 5))]; m.hands = null; m.crouch = 0; m.go(m.x + m.vx * 0.45, m.z + m.vz * 0.45, 3); if (m === this.star) m.hands = M.TUCK; }
    this.judges.slice(0, 4).forEach((j) => { if (Math.random() < 0.7) j.start((p) => p.set(M.WHISTLE), this.t, 0.9); });
    const change = (spot: number) => { game.has = foe; game.way = -game.way as 1 | -1; this.fresh(spot); this.swap = true; }, spotOf = (yards: number) => ((this.bz + this.w * yards * YARD) / YARD + 50);
    if (this.kick === 'goal') {
      const hit = this.fate === 'good'; if (this.next === 'try') { if (hit) game[s] += 1; } else if (hit) { game[s] += 3; }
      if (hit || this.next === 'try') { this.next = 'kickoff'; this.bx = 0; game.spot = game.way > 0 ? 35 : 65; game.down = 1; game.togo = 10; game.line = game.spot; this.phase('party'); this.long = 4.5; const k = this.off[Z]; this.off.forEach((m, i) => { if (m !== k) { m.go(k.x + sin(i) * 1.7, k.z + cos(i) * 1.7, 5); m.look(k.x, k.z); } if (hit) this.wait(rnd(0.6, 1.8), () => m.start((p, t) => M.rejoice(p, t, i % 2), this.t, 1.8)); }); this.judges.slice(5).forEach((j) => j.start((p, t) => { if (hit) p.set(M.SCORE); else M.blend(p, M.NONE[0], M.NONE[1], 0.5 + 0.5 * sin(t * 7)); }, this.t, 2.4)); return; }
      change(spotOf(-7)); this.phase('dead'); return;
    }
    if (this.carried) { // The others have it now.
      const spot = why === 'touchback' ? (this.kick ? (this.w > 0 ? 65 : 35) : this.w > 0 ? 80 : 20) : max(1, min(99, spotOf(v))); this.next = 'down'; const was = this.kick; change(max(1, min(99, spot))); if (was === 'kickoff') this.swap = false; this.bx = max(-FIELD.hash, min(FIELD.hash, x)); this.phase('dead'); return;
    }
    if (why === 'drop') { v = 0; x = this.bx; this.judges.slice(2, 5).forEach((j) => j.start((p, t) => M.blend(p, M.NONE[0], M.NONE[1], 0.5 + 0.5 * sin(t * 7)), this.t, 1.6)); }
    // Down behind his own goal line: two points for the others, who also get the ball by a kick from there.
    if (this.w > 0 ? spotOf(v) < 0 : spotOf(v) > 100) { game[foe] += 2; this.say('safety', foe); this.stir(1, foe); game.ticks = false; this.next = 'kickoff'; this.bx = 0; game.spot = game.line = this.w > 0 ? 20 : 80; game.down = 1; game.togo = 10; this.phase('dead'); return; }
    const gain = min(Math.round(v), Math.ceil(left) - 1); this.bx = max(-FIELD.hash, min(FIELD.hash, x)); game.spot = max(1, min(99, Math.round(spotOf(gain)))); game.togo -= gain; game.down++; this.phase('dead');
    if (game.togo <= 0) { this.fresh(game.spot); this.say('first', s, x, zOf(game.spot)); this.stir(min(0.9, 0.5 + gain * 0.02), s); this.wait(0.8, () => this.judges[0].start((p) => p.set(M.POINT), this.t, 1.6)); if (this.star && !this.star.lies) this.star.start((p) => p.set(M.POINT), this.t, 1.2); }
    else if (game.down > 4) { change(game.spot); this.stir(0.9, foe); } else if (this.fate === 'sack' || this.fate === 'stuffed') { const d = this.def.filter((m) => m.lies && !this.off.includes(m))[0]; if (d) { const glad = () => { if (d.lies) this.wait(0.3, glad); else d.start((p, t) => M.rejoice(p, t, 3), this.t, 2); }; this.wait(1.8, glad); } }
  }
  /** Four new downs for ten yards from here. */
  private fresh(spot: number) { const { game } = this; game.spot = spot = max(1, min(99, Math.round(spot))); game.down = 1; const goal = game.way > 0 ? 100 : 0; game.togo = min(10, abs(goal - spot)); game.line = spot + game.togo * game.way; }
  /** Whoever lies on the ground gets up again. */
  private rise(m: Man) {
    const back = m.lies < 0, side = !back && m.p[P.roll] > 0.7, d = side ? 0.55 : back ? 0 : 0.72, a = m.yaw + (side ? PI / 2 : 0), from = M.pose({}, Float32Array.from(m.p)); from.set(m.p); from[P.y] -= d; from[P.footL + 1] -= d; from[P.footR + 1] -= d; m.x += sin(a) * d; m.z -= cos(a) * d; m.gx = m.x; m.gz = m.z; m.p.set(from);
    const c = (back ? M.RISE_BACK : M.RISE).slice(1), first = c[0][0] * 1.25; m.lift = max(0, m.lift); const lift = m.lift; m.start((p, t) => { m.lift = lift * max(0, 1 - t * 3); m.lies = (back ? -1 : 1) * max(0, 1 - t * 2) || 0; if (t < first) M.blend(p, from, c[0][1], M.ease(0, first, t)); else M.clip(p, c, t); if (t > M.LOW - 0.1) { m.lies = 0; m.lift = 0; m.tied = false; } }, this.t, M.LOW, 0.01); m.rising = true; m.vx = m.vz = 0;
  }
  private dead() {
    const { game, ball } = this, s = game.since;
    for (const [m, at] of this.walks) if (this.t > at && !m.lies && !m.act && !m.tied) { this.walks.delete(m); const [x, z] = this.at(rnd(-5, 5), this.v(m.z) * 0.6 + (this.off.includes(m) ? -5 : 5) * 0.4); m.go(x * 0.5 + m.x * 0.5, z, rnd(1.4, 2.4)); m.look(NaN, NaN); if (m !== this.star) m.hands = null; }
    // An official gets the ball and brings it to its next place.
    if (this.hold < 3 && s > 2.2 && !this.star?.lies) { this.hold = 3; const u = this.judges[1]; if (hypot(u.x - ball.x, u.z - ball.z) > 14) { ball.x = u.x; ball.z = u.z; ball.y = 1; } ball.give(u, 'right'); if (this.star) this.star.hands = null; }
  }

  // ---- Officials, clock, ball ----
  private referees() {
    const { game, judges, ball, t } = this, play = game.phase === 'play', live = play || game.phase === 'set'; judges.forEach((j, i) => { j.rest = live ? (i > 1 && i % 2 ? M.KNEES : M.STAND) : [M.HIPS, M.KNEES, M.STAND, M.HIPS, M.STAND, M.CROSSED, M.HIPS][i]; });
    if (game.phase === 'final') { judges.forEach((j, i) => { j.go(11 + 1.3 * (i % 4), -57 - 1.5 * (i >> 2), 2.6); j.look(NaN, NaN); }); return; }
    const bv = this.v(ball.z), ahead = game.phase === 'party' && this.next === 'try' ? null : 1; if (!ahead) return;
    const goal = this.kick === 'goal' && (game.phase === 'set' || play || game.phase === 'huddle'), kickoff = this.kick === 'kickoff', back = play ? max(-20, min(bv, 70)) : 0, deep = kickoff ? 45 : 0;
    const spots: [number, number, number][] = [[5, -11 + (play ? max(0, back) * 0.8 : 0) + deep * 0.5, 0], [-4.5, (game.phase === 'huddle' ? -1.4 : -10) + (play ? max(0, back) * 0.7 : 0), 0], [0, back + deep * 0.6, 25.1], [0, back + deep * 0.6, -25.1], [0, max(20, play ? back + 4 : 20) + deep, 25.1], [0, max(20, play ? back + 4 : 20) + deep, -25.1], [1, max(26, play ? back + 11 : 26) + deep, 0]];
    judges.forEach((j, i) => {
      if (i === 1 && this.ball.by === j && !play) { const d = j.away(this.bx, zOf(game.spot) - this.w * 0.45); j.go(this.bx, zOf(game.spot) - this.w * 0.45, 5.5); j.look(d < 1 ? this.bx : NaN, d < 1 ? zOf(game.spot) + this.w * 5 : NaN); if (d < 0.3 && !j.act) { j.start((p, s) => M.blend(p, M.STAND, M.SPOT, sin(min(1, s / 0.9) * PI)), t, 0.9, 0.1); this.wait(0.45, () => { if (this.ball.by === j) ball.lie(this.bx, zOf(game.spot), this.tee); }); } return; }
      const [u, v, x] = spots[i]; let [gx, gz] = this.at(u, min(v, this.left + (i === 6 ? 11 : 1))); if (x) gx = x; if (goal && i > 4) { gx = i === 5 ? -3.5 : 3.5; gz = this.w * 56.4; } if (!play && i < 2 && !this.kick && i === 0) gz = this.at(0, -13)[1];
      const far = j.away(gx, gz); if (far > 0.7 || play) j.go(gx, gz, play ? 7.4 : far > 9 ? 5.5 : 3); j.look(far > 8 ? NaN : ball.x, far > 8 ? NaN : ball.z);
    });
  }
  private clock(dt: number) {
    const { game } = this, loud = game.phase === 'set' && game.has === 'away' ? 0.62 : game.phase === 'set' ? 0.26 + (game.down > 2 ? 0.12 : 0) : 0.2; game.thrill += (loud - game.thrill) * min(1, dt * (game.thrill > loud ? 0.28 : 0.7)); game.mood -= game.mood * min(1, dt * 0.1);
    // Between the plays the clock runs faster than the show, or a game would last three hours.
    if ((this.seconds += game.phase === 'play' ? dt : dt * 2.4) >= 1) { this.seconds -= 1; if (game.ticks && game.clock > 0) game.clock--; if (game.hurry > 1 && game.phase !== 'play') game.hurry--; }
    if (game.phase === 'final') { const s = game.home > game.away ? 1 : -1; game.mood = s; game.thrill = max(game.thrill, s > 0 ? 0.85 : 0.2); }
    if (game.phase !== 'break') game.raise = -1; else if (game.raise >= 0) game.raise = max(0, min(1, (game.since - 3.5) / 8));
  }
  /** What comes after a play and its pause. */
  private onward() {
    const { game } = this, { quarter, home, away, clock } = game, level = home === away, open = (s: Side) => { this.next = 'kickoff'; game.has = s; game.way = -1; game.spot = game.line = 65; game.down = 1; game.togo = 10; game.ticks = false; this.swap = true; };
    if (game.phase === 'final') { // After the hands are shaken a new game begins, and the flag goes up.
      game.home = game.away = 0; game.quarter = 1; game.clock = 900; game.rests = { home: 3, away: 3 }; open('away'); this.swap = false; this.setUp(); this.phase('break'); this.long = 15; game.raise = 0; this.ballBack(); return;
    }
    // In overtime the first points decide.
    if (quarter > 4 && !level) { this.finish(); return; }
    if (game.phase === 'party' && this.next === 'try') { this.bx = 0; this.setUp(); this.phase('huddle'); this.long = 7; game.hurry = 25; this.ballBack(); return; }
    if (clock <= 0 && game.phase !== 'break') { // The quarter is over: they change ends or kick off again.
      if (quarter === 4 && !level) { this.finish(); return; }
      game.quarter = min(5, quarter + 1); game.clock = quarter < 4 ? 900 : 600; game.ticks = false;
      if (quarter === 2 || quarter === 4) { game.rests = { home: 3, away: 3 }; open(quarter === 2 || Math.random() < 0.5 ? 'home' : 'away'); } else { game.spot = 100 - game.spot; game.line = 100 - game.line; game.way = -game.way as 1 | -1; this.swap = true; }
    }
    // Whoever is behind stops the clock near the end.
    const behind = home < away ? 'home' : away < home ? 'away' : other(game.has);
    if (game.phase === 'dead' && game.ticks && !this.swap && (quarter === 2 || quarter === 4) && clock < 110 && clock > 3 && game.rests[behind] > 0 && Math.random() < 0.6) { game.rests[behind]--; game.ticks = false; this.say('timeout', behind); this.setUp(); this.phase('break'); this.long = 8.5; this.ballBack(); return; }
    if (game.phase !== 'break' && (this.next === 'kickoff' || this.swap)) { const kickoff = this.next === 'kickoff'; this.swap = false; game.ticks = false; this.setUp(); this.phase('break'); this.long = kickoff ? 11 : 8.5; this.ballBack(); return; }
    if (game.phase !== 'break') this.setUp(); else game.hurry = 25; this.phase('huddle'); this.long = this.kick ? 3.5 : rnd(5.8, 7.4); if (this.ball.state !== 'held') this.ballBack();
  }
  /** The game is over. The winners jump, all meet in the middle and shake two hands each, then the winners thank the stands and the others go to their bench. */
  private finish() {
    const { game, t } = this, won: Side = game.home > game.away ? 'home' : 'away', place = (i: number): [number, number] => { const r = 2.6 + 9.5 * Math.sqrt(i / 23), a = i * 2.4; return [r * sin(a), r * cos(a) * 0.8]; }, go = (m: Man, at: number, f: () => void) => this.wait(at, () => { if (!m.lies) f(); });
    this.later = []; this.pairs = []; this.run = this.heap = this.target = this.star = null; this.walks.clear(); game.ticks = false; this.say('whistle', won); this.say('final', won); this.phase('final'); this.long = 54;
    for (const s of SIDES) [...this.teams[s].o, ...this.teams[s].d, this.teams[s].k].forEach((m, i) => {
      const e = s === 'home' ? -1 : 1, glad = s === won, late = 0.3 * (i % 6); this.calm(m); m.on = true; m.rest = glad ? M.STAND : [M.HIPS, M.STAND, M.KNEES][i % 3]; m.look(NaN, NaN); m.go(m.x, m.z, 1);
      const cheer = (what: number, secs: number) => m.start((p, q) => M.rejoice(p, q + i, what), this.t, secs);
      /** Goes to somebody and shakes his hand. */
      const meet = (k: number, from: number, at: number) => { const [x, z] = place(k), near = (k % 3 === 0 ? 0.3 : 0.44) * e; go(m, from, () => { m.stop(); m.go(x + near, z, 5, t + at - 0.3); m.look(NaN, NaN); }); go(m, at - 0.7, () => m.look(x - e, z)); go(m, at, () => m.start(k % 3 === 0 ? (p) => p.set(M.WRAP) : (p, q) => M.blend(p, M.SHAKE[0], M.SHAKE[1], 0.5 + 0.5 * sin(q * 10)), this.t, 2)); };
      if (glad) go(m, 0.1 + late * 0.4, () => cheer([0, 1, 0, 3, 2][i % 5], rnd(2, 3)));
      const j = s === 'home' ? (i + 5) % 23 : i; meet(i, 3.2 + late, 10 + late); meet(j, 13 + 0.3 * (j % 6), 17.5 + 0.3 * (j % 6));
      if (!glad) { go(m, 21 + late, () => { m.go(m.sx, m.sz, rnd(1.5, 2)); m.look(NaN, NaN); }); return; }
      const a = i * 2.4, r = 1 + 1.15 * Math.sqrt(i); go(m, 21 + late, () => { m.go(r * sin(a), r * cos(a), 4); m.look(0, 0); }); go(m, 25 + late, () => cheer(i % 2, 7));
      // Along the first row in the south-west, where everybody can reach them.
      const u = cos(1.75 + i * 0.062), v = sin(1.75 + i * 0.062), d = (u ** 4 + v ** 4) ** 0.25; go(m, 33 + late * 1.6, () => { m.go((u / d) * 32.2, (v / d) * 61.5, rnd(5.6, 7)); m.look(NaN, NaN); }); go(m, 43.5 + late, () => { m.look(m.x * 2, m.z * 2); cheer([1, 3, 0][i % 3], 12); });
    });
  }
  private ballBack() { const u = this.judges[1], { ball } = this; if (ball.state === 'lies' && hypot(ball.x - this.bx, ball.z - this.bz) < 0.6) return; if (ball.by !== u) { ball.x = u.x; ball.y = 1; ball.z = u.z; ball.give(u, 'right'); } }

  update(dt: number) {
    const { game, site, squad, ball } = this, { me } = site, t = (this.t = game.t);
    for (let i = 0; i < this.later.length; i++) if (this.later[i].at <= t) { const [l] = this.later.splice(i--, 1); l.f(); i = -1; }
    const s = game.since;
    if (game.phase === 'huddle' && s > this.long) this.lineUp();
    else if (game.phase === 'set' && ((s > this.long && this.ready() && !this.blocked()) || s > 9)) { if (ball.state === 'held') ball.lie(this.bx, this.bz, this.tee); this.snap(); }
    else if (game.phase === 'dead') { this.dead(); if (s > this.long + (this.men.some((m) => m.lies) ? 2 : 0)) this.onward(); }
    else if ((game.phase === 'party' || game.phase === 'break' || game.phase === 'final') && s > this.long) this.onward();
    if (game.phase === 'play') {
      if (this.run) this.hunt(); this.cover(); if (!this.kick) this.help(); if (this.run) this.running();
      if (this.target && this.meet > t && this.meet - t < 0.5 && ball.state === 'flies') { this.target.reach = min(1, (0.5 - (this.meet - t)) * 3.2); this.target.rx = ball.x; this.target.ry = ball.y; this.target.rz = ball.z; } else if (this.target && this.meet > t && this.meet - t < 1.4 && ball.state === 'flies') this.target.look(ball.x, ball.z);
      if (s > 16) this.whistle('late');
    }
    if (this.pairs.length) this.push(dt); if (this.heap) this.slide(dt); for (const m of this.men) if (m.down && (m.nap -= dt) < 0) this.rise(m);
    if (game.phase !== 'play' && this.star && this.star.track) this.star.track = null;
    this.apart(); this.referees(); this.clock(dt); this.edge.think(t, this.w);
    // Those at the side watch the ball, and jump when it is worth it.
    const seen = me.away < 230 || me.y > 25;
    for (const m of this.men) if (!m.on && m.away(m.sx, m.sz) < 1.5) { m.look(ball.x, ball.z); if (!m.act && game.thrill > 0.75 && (m.who.kit === 'home') === (game.mood > 0) && Math.random() < dt * 0.9) { const k = Math.floor(rnd(0, 4)); m.start((p, q) => M.rejoice(p, q, k === 2 ? 1 : k), t, rnd(1.5, 3.5)); } }
    squad.begin();
    for (const m of this.all) { m.move(dt, t, me); if (seen) m.bend(squad, dt, t); if (me.y < 2) site.solid(m.x + sin(m.yaw) * 0.8 * m.lies, m.z - cos(m.yaw) * 0.8 * m.lies, m.lies ? 0.5 : 0.24); }
    ball.update(dt, t, squad, FEET); ball.show(game, dt); squad.group.visible = seen;
    if (seen) { for (const m of this.all) squad.put(m.who, m.row, m.x, FEET, m.z, m.yaw, hypot(m.x - me.x, m.z - me.z, max(0, me.y - 2)), m.lies); this.edge.show(squad, dt, t, FEET); squad.done(); }
  }
  close() { this.squad.close(); }
}

/** Players, officials, benches and the ball. */
export const play: Make = function* (site) {
  const figures = yield* shapes(), things = yield* gear(), wear = wardrobe(); yield; const numbers = digits(); yield;
  const match = new Match(site, things); yield; match.dress(new Squad(match.edge.rows, site.small ? 110 : 200, site.small, figures, wear, numbers)); return match;
};
