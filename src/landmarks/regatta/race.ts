import { clamp, hash, mix, smooth } from '../../shared/geo';
import { beat, BOW_Z, surge, type Shell } from './stroke';

const EAST = Math.PI / 2, WEST = -EAST, SPEED = 6.1, START = 760 - BOW_Z, END = -316 - BOW_Z, COURSE = START - END;
/** Lane 1 runs close along the south bank, where most people stand. */
const lane = (i: number) => 17 - 9.5 * i, LAUNCH = -12;
type Boat = { x: number; z: number; yaw: number; v: number; away: boolean };
type Eye = { x: number; z: number };
interface Leg { at: number; time: number; x: number; z: number; yaw: number; turn: number; v: number; a: number; radius: number; rate: number }

// Straight pieces and tangent arcs. On a moving turn it is the distance rowed that sets the angle.
// At a stop the two sides can back and pull against one another to swing the boat round.
function travel(b: Boat, l: Leg, t: number) {
  const d = (l.v + l.a * t / 2) * t;
  b.v = l.v + l.a * t; b.yaw = l.yaw + (l.radius ? d / l.radius : l.turn * t / l.time);
  b.x = l.x + (l.radius ? l.radius * (Math.cos(l.yaw) - Math.cos(b.yaw)) : d * Math.sin(l.yaw));
  b.z = l.z + (l.radius ? l.radius * (Math.sin(l.yaw) - Math.sin(b.yaw)) : -d * Math.cos(l.yaw));
}
class Route {
  private legs: Leg[] = [];
  private end: Boat;
  time = 0;
  constructor(x: number, z: number, yaw: number, v = 0) { this.end = { x, z, yaw, v, away: false }; }
  private leg(time: number, v: number, turn: number, radius: number, rate: number) {
    const l = { ...this.end, at: this.time, time, turn, radius, rate, a: (v - this.end.v) / time };
    this.legs.push(l); travel(this.end, l, time); this.end.v = v; this.time += time; return this;
  }
  row(d: number, v: number, rate = 20, turn = 0) { return this.leg(2 * d / (this.end.v + v), v, turn, turn ? d / turn : 0, rate); }
  wait(time: number, turn = 0) { return this.leg(time, 0, turn, 0, 0); }
  at(b: Boat, t: number) {
    let i = 0;
    while (i + 1 < this.legs.length && this.legs[i + 1].at <= t) i++;
    const l = this.legs[i]; travel(b, l, clamp(t - l.at, 0, l.time)); return l.rate;
  }
}

function practice(cedar: boolean) {
  // There are only 22 m between the lanes' buffer and the south edge of known water in Union Bay.
  // Stop halfway round each bend there, leaving room for the stern to swing.
  const r = 26, a = cedar ? Math.acos(1 - 8 / r) : EAST, length = cedar ? 208 : 250;
  const p = new Route(cedar ? 456 : -715, cedar ? 39 : -83, EAST);
  for (let i = 0; i < 2; i++) {
    p.row(8, 3.3).row(length - 16, 3.3).row(8, 0).wait(i ? 10 : 1);
    if (cedar) {
      const half = a / 2;
      p.row(r * half, 3.3, 20, half).row(r * half, 0, 20, half).wait(12, Math.PI - 2 * a)
        .row(r * half, 3.3, 20, half).row(r * half, 0, 20, half);
    } else p.row(r * a, 3.3, 20, a).row(r * a, 0, 20, a);
  }
  return p;
}

function home(i: number) {
  const motor = i === 3, v = motor ? 3.6 : 2.6, z = motor ? LAUNCH : lane(i), bend = 390 + i * 38;
  const p = new Route(motor ? END + 28 : END, z, WEST, SPEED);
  if (motor) p.row(110, 0).wait(16);
  else p.row(70.6, 0).wait(1);
  // Peel off south one by one. The launch waits for the last stern to pass.
  const straight = bend + (motor ? END + 28 - 110 : -378);
  p.row(5, v).row(straight - 5, v).row(30 * EAST, v, 20, WEST).row(36 - z, v).row(6, 0);
  // At z=72, 38 metres between neighbours. Fill the north lane first on the way back.
  const leave = motor ? 260 : 130 + 55 * (2 - i);
  p.wait(leave - p.time - 22, 0.28).wait(22, Math.PI - 0.28);
  p.row(8, 4, 24).row(16, 4, 24).row(30 * EAST, 4, 24, EAST);
  if (motor) {
    // Pass on the north side of the crews waiting on the line.
    const a = Math.acos(0.5);
    p.row(bend + 630, 4, 24).row(30 * a, 4, 24, -a).row(30 * a, 4, 24, a)
      .row(START + 28 - 630 - 60 * Math.sin(a) - 10, 4, 24).row(10, 0, 24).wait(21, -Math.PI);
  } else {
    const a = Math.acos(1 - (18 - z) / 60);
    p.row(bend + 810, 4, 24).row(30 * a, 0, 24, -a).wait(21, 2 * a - Math.PI)
      .row(30 * a, 4, 24, -a).row(810 - START - 10, 4, 24).row(10, 0, 24).wait(1);
  }
  return p;
}
const rounds = [practice(true), practice(false)], back = [0, 1, 2, 3].map(home);
// Hold the pack together until the last 60 m at the western mouth, even on a runaway finish.
const marks = [0, 195, 460, 600, 745, 875, COURSE - 60, COURSE];
// The integral of a smooth change of rate, in seconds at the new rate.
const ramp = (t: number, a: number, b: number) => {
  const k = clamp((t - a) / (b - a), 0, 1);
  return (b - a) * k * k * k * (1 - k / 2) + Math.max(0, t - b);
};
const sprint = 4 + (COURSE - 250) / SPEED;
function paddle(s: Shell, dt: number, rate: number) {
  s.easy = clamp(s.easy + (rate ? -dt : dt) * 0.85, 0, 1);
  if (!rate) return;
  // Pick up the rate gradually. Lengthening the drive all at once would put the hands back a few centimetres.
  s.rate = Math.min(rate, s.rate + 8 * dt);
  s.strokes += dt * s.rate / 60; s.u = beat(s.strokes, s.rate);
}

export class Regatta {
  readonly shells: Shell[] = Array.from({ length: 5 }, (_, i) => ({ x: START, z: lane(i), yaw: WEST, v: 0, strokes: 0, u: 0, rate: 20, easy: 1, livery: i, away: false }));
  readonly launch = { x: START + 28, z: LAUNCH, yaw: WEST, v: 0, away: false };
  private phase: 'ready' | 'race' | 'over' = 'race';
  private purple = -1;
  private first = 0;
  get leader() { return this.first; }
  get stage() { return this.phase; }
  private time = 0;
  private clock = 0;
  private serial = 0;
  private gaps = [[], [], []] as number[][];
  private offsets = [0, 0, 0];
  private crossed = [Infinity, Infinity, Infinity];
  private since = 0;
  private hidden = false;
  constructor(private seed = Math.floor(Math.random() * 0x7fffffff)) {
    this.draw();
    // Evaluate the whole start analytically, including the accumulated strokes, then find the exact bow position.
    let lo = 78, hi = 82;
    for (let k = 0; k < 32; k++) {
      this.time = (lo + hi) / 2; this.race(0);
      if (this.shells[this.first].x + BOW_Z > 300) lo = this.time; else hi = this.time;
    }
    this.clock = this.time; this.practice(0);
  }
  private draw() {
    const random = () => hash(this.seed, ++this.serial);
    // The purple boat has the lane nearest to the path in the first race and in every other one after that.
    const purple = this.purple = this.purple ? 0 : 1 + Math.floor(random() * 2);
    const chance = random(), win = (purple + (chance < 0.42 ? 0 : chance < 0.71 ? 1 : 2)) % 3;
    const other = random() < 0.5 ? 1 : 2, order = [win, (win + other) % 3, (win + 3 - other) % 3];
    const rate = Math.floor(random() * 3), long = random() < 0.28;
    const ahead = [0, 1, 2, 0, 1, 0, 0, 0];
    for (let i = 0; i < 3; i++) {
      const s = this.shells[i]; s.livery = (i - purple + 3) % 3;
      this.offsets[i] = ((i + rate) % 3 - 1) * (0.78 + 0.22 * random());
      this.crossed[i] = Infinity;
      const rank = order.indexOf(i), gap = this.gaps[i];
      gap[0] = 0;
      for (let j = 1; j <= 5; j++) gap[j] = rank === ahead[j] ? 0 : 1.2 + 2.1 * random();
      gap[6] = !rank ? 0 : long ? 5.5 + rank + random() : 1.5 * rank + 0.65 * random();
      gap[7] = !rank ? 0 : long ? 16 + 1.5 * rank : rank === 1 ? 0.65 + random() : 3 + random() * 4;
    }
  }
  private race(dt: number) {
    const t = this.time, d = SPEED * (t < 8 ? t * t / 16 : t - 4), pace = SPEED * Math.min(1, t / 8);
    let j = 1, last = -Infinity;
    while (j < marks.length - 1 && d > marks[j]) j++;
    const k = smooth(marks[j - 1], marks[j], d);
    for (let i = 0; i < 3; i++) {
      const s = this.shells[i], gap = this.gaps[i], was = s.x;
      if (t >= this.crossed[i]) { this.cool(i, dt); continue; }
      s.rate = 46 + this.offsets[i] - 8 * smooth(20, 25, t) + 4 * smooth(sprint - 2, sprint + 2, t);
      s.strokes = ((46 + this.offsets[i]) * t - 8 * ramp(t, 20, 25) + 4 * ramp(t, sprint - 2, sprint + 2)) / 60;
      s.u = beat(s.strokes, s.rate); s.easy = 0;
      s.x = START - d + mix(gap[j - 1], gap[j], k) - surge(s.u) * smooth(0, 3, t);
      s.v = dt ? (was - s.x) / dt : pace;
      if (s.x <= END) {
        this.crossed[i] = t - (END - s.x) / s.v;
        s.strokes -= (t - this.crossed[i]) * s.rate / 60;
        this.cool(i, t - this.crossed[i]);
      }
      last = Math.max(last, s.x);
    }
    for (let i = 0; i < 3; i++) if (this.shells[i].x < this.shells[this.first].x) this.first = i;
    const b = this.launch;
    b.v = dt ? (b.x - last - 28) / dt : pace; b.x = last + 28;
    if (last <= END) { this.phase = 'over'; this.since = t - Math.max(...this.crossed); back[3].at(b, this.since); }
  }
  private cool(i: number, dt: number) {
    const s = this.shells[i], t = this.time - this.crossed[i], rate = back[i].at(s, t);
    paddle(s, dt, t < 5.76 ? 30 + (12 + this.offsets[i]) * (1 - smooth(0, 1.2, t)) : t < 23 ? 0 : rate);
  }
  private practice(dt: number) {
    for (let i = 0; i < 2; i++) {
      const p = rounds[i], s = this.shells[i + 3], t = this.clock + i * 63;
      const rate = p.at(s, t % p.time);
      if (!dt && !s.strokes) { s.strokes = t / 3; s.u = beat(s.strokes, 20); s.easy = rate ? 0 : 1; }
      paddle(s, dt, rate);
    }
  }
  private lineUp(hidden: boolean) {
    this.hidden = hidden; this.phase = 'ready'; this.time = 0; this.draw();
    for (let i = 0; i < 4; i++) {
      const b = i < 3 ? this.shells[i] : this.launch;
      b.x = START + (i === 3 ? 28 : 0); b.z = i === 3 ? LAUNCH : lane(i); b.yaw = WEST; b.v = 0; b.away = hidden;
      if (i < 3) { const s = this.shells[i]; s.strokes = s.u = 0; s.easy = 1; s.rate = 46 + this.offsets[i]; }
    }
  }
  update(dt: number, eye: Eye) {
    if (dt <= 0) return;
    if (this.hidden) { this.hidden = this.launch.away = false; for (let i = 0; i < 3; i++) this.shells[i].away = false; }
    const n = Math.min(20, Math.ceil(dt * 10)), step = Math.min(0.1, dt / n);
    for (let k = 0; k < n; k++) {
      this.clock += step; this.practice(step);
      if (this.hidden) continue;
      this.time += step;
      if (this.phase === 'ready') {
        for (let i = 0; i < 3; i++) this.shells[i].easy = 1 - smooth(5, 7, this.time);
        if (this.time < 7) continue;
        this.phase = 'race'; this.time -= 7;
      }
      if (this.phase === 'race') { this.race(step); continue; }
      this.since += step;
      for (let i = 0; i < 3; i++) this.cool(i, step);
      back[3].at(this.launch, this.since);
      if (this.since < 45) continue;
      let far = Math.hypot(eye.x - 760, eye.z) > 380;
      for (let i = 0; far && i < 4; i++) {
        const b = i < 3 ? this.shells[i] : this.launch;
        far = Math.hypot(b.x - eye.x, b.z - eye.z) > 380 && Math.hypot(START + (i === 3 ? 28 : 0) - eye.x, (i === 3 ? LAUNCH : lane(i)) - eye.z) > 380;
      }
      if (far || this.since >= back[3].time) this.lineUp(far);
    }
  }
  cheer(x: number) {
    if (this.phase === 'ready') return 0;
    const line = Math.abs(x + 316);
    if (this.phase === 'over') return (1 - smooth(8, 11, this.since)) * (1 - smooth(120, 145, line));
    const front = this.shells[this.first].x + BOW_Z, last = Math.max(this.shells[0].x, this.shells[1].x, this.shells[2].x) + BOW_Z;
    const near = (1 - smooth(0, 90, front - x)) * (1 - smooth(0, 25, x - last));
    return near * (1 - 0.35 * smooth(0, 130, line) - 0.23 * smooth(1, 10, last - front) * smooth(0, 60, line));
  }
}
