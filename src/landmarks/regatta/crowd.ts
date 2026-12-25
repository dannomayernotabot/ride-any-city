import * as THREE from 'three';
import { clamp, hash, mix, smooth } from '../../shared/geo';
import { carried, Many } from '../../scene/many';
import { small } from '../../scene/pack';
import { Act, dress, unlike, type Dress, type Person } from '../../scene/people';
import { teach } from '../../scene/lessons';
import { KID, LIMB, type Clip, type Doing } from '../../scene/poses';
import { turnTo, yawTo } from '../../scene/streets';
import { HOLDS, type Me, type Walkers } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import { Detail } from '../corner/detail';
import type { Regatta } from './race';

const NORTH = [-334,-57, -317,-53.2, -178.4,-31.1, -166.3,-24.2, 102.8,-23, 104.9,-25.4, 292.3,-24.2];
const SOUTH = [-334.9,27.3, -176,28.5, -168.7,24.9, -168.3,23.7, -56.1,24.5, -55.3,23.7, 105.3,24.5, 108.5,28.5, 139.9,29.7, 230.8,30.9, 244.1,31.7, 267.4,31.7, 282.3,32.5];
function edge(side: number, x: number) {
  const p = side < 0 ? NORTH : SOUTH; let i = 2;
  while (i < p.length - 2 && x > p[i]) i += 2;
  return mix(p[i-1], p[i+1], (x - p[i-2]) / (p[i] - p[i-2]));
}
// Side, first and last metre, number, distance behind the edge. On the bridge: the distance from its middle, less than zero.
// The path stays free everywhere: where it hugs the coping, people stand behind it on the grass. At the finish they stand up to five deep.
const ROWS = [
  [-1,-317,-293,26,.75], [-1,-321,-294,27,1.6], [-1,-326,-300,22,2.45], [-1,-327,-303,18,3.3], [-1,-311,-291,13,8.1], [-1,-310,-292,10,9],
  [1,-330,-288,36,3.7], [1,-329,-289,33,4.6], [1,-329,-291,28,5.5], [1,-326,-296,18,6.4], [1,-323,-311.5,6,7.3],
  [-1,-292,-263,22,.7], [-1,-290,-272,10,1.55], [-1,-242,-180,20,4.5], [1,-284,-183,30,4.4], [1,-262,-196,12,5.4],
  [-1,-150,-27,30,5.4], [-1,-112,-24,20,6.4], [-1,26,97,24,5.4], [-1,30,63,8,6.4], [-1,69,94,6,6.4], [1,-148,-26,27,5.2], [1,-72,-28,12,6.2], [1,29,98,24,5.2], [1,32,68,11,6.2],
  [-1,161,215,24,.7], [-1,188,212,8,1.6], [-1,219.6,229.4,6,.65], [-1,241,270,14,5.4], [1,131,201,26,.75], [1,143,190,11,3.6], [1,246,264,11,.6], [1,260,275,7,7],
  [-1,-24,24,24,-8.9], [1,-24,-1.5,24,-8.9], [1,1.5,24,24,-8.9], [1,-22,-2.3,16,-8], [1,2.3,22,16,-8],
];
const EVERYBODY = ROWS.reduce((n, r) => n + r[3], 0);
const REST: Doing[] = ['folded','standL','standR','hip','pockets','clasp'];
const PURPLE = [0x5b2f84,0x7453a4,0x63407f,0x5e4592],GOLD = [0xe1b246,0xe8ce87,0xc99935];

const cheer: Clip = { n: 12, secs: 1.18, make(b,t,m) {
  const w = Math.sin(2*Math.PI*t), k = m.k;
  m.stand(); b.tip(1, 3*w); b.bow(3, -4); b.bow(4, 6);
  for (const side of [0,1]) {
    const s = side ? 1 : -1, h = b.at(LIMB[side].arm);
    b.arm(side, [h[0]+s*.18*k, h[1]+(.47+.067*Math.sin(4*Math.PI*t+s*.5))*k, h[2]-.14*k], [s,.1,.5], [s*.12,1,-.1], [0,0,-1], .32);
  }
} };
const taught = new WeakMap<Person, number>();
class Applause extends Act {
  arms = 0; start = 0; phase = 0;
  set(a: Float32Array, at: number) {
    super.set(a, at);
    if (this.arms) { a[at+1] = this.start + .5 + cheer.n * this.phase; a[at+2] = smooth(0,1,this.arms); }
  }
}
interface Fan {
  id: number; side: number; /** On the bridge. */ deck: boolean; x: number; y: number; z: number; d: number; yaw: number; look: number;
  seed: number; delay: number; past: Float32Array; cheer: number; mate?: Fan; first: number; count: number; phone: boolean;
  dress: Dress; act: Applause; rest: Doing; up: boolean; shade: THREE.Color;
}

// From the other end of the Cut only the silhouette and the two colours of the clothes survive.
function distant(up: boolean) {
  const d = new Detail();
  for (const s of [-1,1]) {
    d.tube(0xff0000, [[s*.14,0,0],[s*.09,.91,0]], [.075,.12], 3);
    d.tube(0x00ff00, [[s*.18,1.38,0],[s*(up ? .42 : .25),up ? 1.99 : .81,-.08]], [.085,.053], 3);
  }
  d.tube(0x00ff00, [[0,.8,0],[0,1.46,0]], [.215,.25], 4);
  d.tube(0x0000ff, [[0,1.42,0],[0,1.62,-.03],[0,1.77,-.03]], [.083,.15,.04], 3);
  const m = carried(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide })), mark = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    mark.call(m, shader, renderer);
    shader.vertexShader = 'attribute vec3 trousers;\n' + shader.vertexShader.replace('#include <color_vertex>',
      'vColor = vec4(color.r * trousers + color.g * instanceColor.rgb + color.b * vec3(.49,.29,.19), 1.);');
  };
  m.customProgramCacheKey = () => 'cut-fans';
  return new Many(d.mesh(m).geometry, m, EVERYBODY, false, true, 'trousers', true);
}

export class Fans {
  readonly group = new THREE.Group(); readonly bodies: number[] = [];
  private down = distant(false); private raised = distant(true);
  private all: Fan[] = []; private order: Fan[] = []; private filling?: Generator<unknown>;
  private time = 0; private sample = -1; private frame = 0;
  /** So many are drawn whole, the closest ones. */ private most = small() ? 60 : 150;
  constructor(private level = 0) { this.group.add(this.down.mesh, this.raised.mesh); }
  nearest(i: number) { return this.order[i]; }

  private *fill(walkers: Walkers, ground: (x: number, z: number, deck: boolean) => number) {
    const { cast } = walkers.crowd, near: Dress[] = [], young = cast.findIndex(p => p.young);
    for (const [side, start, end, n, back] of ROWS) {
      near.length = 0;
      for (let i = 0; i < n;) {
        const first = this.all.length, k = hash(first, 231), count = Math.min(n - i, k < .46 ? 1 : k < .84 ? 2 : 3);
        const step = (end - start) / n, centre = start + (i + count / 2 + (hash(first, 19) - .5) * .6) * step;
        // Not among the tables of the two tents.
        if (side > 0 && back > 3 && Math.min(Math.abs(centre + 120), Math.abs(centre - 150)) < 5.5) { i += count; continue; }
        for (let j = 0; j < count; j++) {
          const id = first + j, seed = hash(id, 327), along = centre + (j - (count - 1) / 2) * (.81 + .23 * seed);
          const deck = back < 0, x = deck ? side * (-back - .2 * hash(id, 83)) : along, z = deck ? along : edge(side,x) + side * (back + hash(id, 83) * (back < 4 ? .34 : .55));
          const child = !deck && j > 0 && j === count - 1 && hash(id, 24) < .27 && young >= 0;
          let suit = unlike(near, cast, walkers.chill, [], child);
          if (child) {
            if (!cast[suit.who].young) suit = dress(seed, cast[young], young, walkers.chill);
            suit.size = KID; suit.head = .26; suit.kit &= ~bit('purse');
          }
          const shade = new THREE.Color(), colours = id % 3 === 1 ? PURPLE : id % 7 === 0 ? GOLD : null;
          if (colours) {
            shade.set(colours[Math.floor(hash(id, 53) * colours.length)]).toArray(suit.ink);
            suit.ink[3] |= 1;
          } else shade.fromArray(suit.ink);
          near.unshift(suit); if (near.length > 6) near.pop();
          const rest = REST[Math.floor(hash(id, 32) * REST.length)], act = new Applause(seed);
          act.to(rest); act.step(.4, 0);
          this.all.push({ id, side, x, z, y: ground(x,z,deck), d: Infinity, deck, yaw: deck ? side * Math.PI / 2 : side < 0 ? Math.PI : 0, look: 0,
            seed, delay: Math.round(hash(id, 808) * 24), past: new Float32Array(25), cheer: 0, first, count, phone: !child && hash(id, 80) < .22,
            dress: suit, act, rest, up: false, shade });
          yield;
        }
        if (count > 1) for (let j = 0; j < count; j++) this.all[first+j].mate = this.all[first+(j ? j-1 : 1)];
        i += count;
      }
    }
    this.order = this.all.slice();
    for (const p of cast) {
      if (taught.has(p) || !p.joints) continue;
      taught.set(p, yield* teach(p, { cheer }));
    }
  }

  private watch(g: Fan, dt: number, r: Regatta, p: Person) {
    const lead = r.shells[r.leader], focus = g.cheer > .09 && !lead.away, speaker = Math.floor(this.time / 4.8 + g.first * .73) % (g.count + 2);
    const talking = !focus && g.mate && speaker < g.count, speaks = talking && speaker === g.id - g.first;
    const reading = !talking && !focus && g.phone && Math.sin(this.time * .4 + g.id) > -.3;
    const rest = Math.sin(this.time * .53 + g.id) > .68 ? 'standR' : g.rest;
    g.up = g.cheer > .6 && !g.phone && g.seed < .74;
    const doing = speaks ? 'talk' : reading ? 'read' : focus && g.phone ? 'snap' : g.cheer > .2 + .2 * g.seed ? 'clap' : rest;
    const act = g.act;
    act.to(doing); act.step(dt, 0);
    act.start = taught.get(p) ?? 0; act.phase = (this.time / cheer.secs + g.seed) % 1;
    act.arms = clamp(act.arms + (g.up && act.start ? 1 : -1) * dt * 2.6, 0, 1);
    const bridge = g.deck, front = bridge ? g.side * Math.PI / 2 : g.side < 0 ? Math.PI : 0;
    let aim = front + .15 * Math.sin(this.time * .45 + g.id);
    if (focus) aim = yawTo(lead.x - g.x, lead.z - g.z);
    else if (talking) aim = yawTo(g.mate!.x - g.x, g.mate!.z - g.z);
    else if (!reading && !bridge && Math.sin(this.time * .23 + g.id) > 0) aim = yawTo(65, -g.z);
    // The head leads the shoulders. Limit both turns in the world, including when the leader changes.
    const limit = dt * Math.PI / 3, offset = clamp(turnTo(front, aim), -1.5, 1.5);
    const body = front + offset * (focus ? .84 : .5), head = g.yaw - g.look;
    g.yaw += clamp(turnTo(g.yaw, body) * Math.min(1, dt * 3), -limit, limit);
    const gaze = head + clamp(turnTo(head, front + offset) * Math.min(1, dt * 6), -limit, limit);
    g.look = clamp(turnTo(gaze, g.yaw), -.95, .95);
  }

  show(dt: number, walkers: Walkers, r: Regatta, me: Me, ox: number, oz: number, ground: (x: number, z: number, deck: boolean) => number) {
    this.bodies.length = 0;
    const { cast } = walkers.crowd;
    if (!cast.length) return;
    if (!this.filling && !this.order.length) this.filling = this.fill(walkers,ground);
    if (this.filling) {
      const until = performance.now() + 2;
      do {
        if (this.filling.next().done) { this.filling = undefined; break; }
      } while (performance.now() < until);
      if (!this.order.length) return;
    }
    this.time += dt; this.frame++;
    const sample = Math.floor(this.time * 20), x = me.x - ox, z = me.z - oz;
    this.down.n = this.raised.n = 0;
    for (let i = 0; i < this.all.length; i++) {
      const g = this.all[i];
      if (sample !== this.sample) {
        const value = r.cheer(g.x);
        for (let j = Math.max(sample - 24, this.sample + 1); j <= sample; j++) g.past[j % 25] = value;
        g.cheer = g.past[(sample + 25 - g.delay) % 25];
      }
      g.d = Math.hypot(g.x - x, g.z - z);
      if (g.d > 420) { g.y = NaN; continue; }
      // Far away nobody sees more than whether they raise their arms.
      if (g.d > 200) g.up = g.cheer > .6 && !g.phone && g.seed < .74; else this.watch(g, dt, r, cast[g.dress.who]);
      if (!Number.isFinite(g.y) || (this.frame + i) % 60 === 0) g.y = ground(g.x, g.z, g.deck);
    }
    this.sample = sample;
    // Between pictures the order hardly changes. Slide just the few who have overtaken a neighbour.
    for (let i = 1; i < this.order.length; i++) {
      const g = this.order[i]; let j = i;
      while (j && this.order[j-1].d > g.d) { this.order[j] = this.order[j-1]; j--; }
      this.order[j] = g;
    }
    let used = 0;
    for (let i = 0; i < this.order.length; i++) {
      const g = this.order[i]; if (g.d > 420) break;
      if (!Number.isFinite(g.y)) continue;
      const wx = ox + g.x, wz = oz + g.z;
      if (g.d < 25 && Math.abs(me.y - g.y) < 1.7) this.bodies.push(wx, wz, .24 * g.dress.size);
      // Dither the change over successive pictures. TAA blends them, and each person goes into just one draw.
      if (used < this.most && g.d <= 190 && (g.seed + this.frame * .618033989) % 1 >= smooth(145,190,g.d)) {
        walkers.crowd.put(g.dress, g.act, wx, g.y, wz, g.yaw, g.d, g.look, HOLDS[g.act.doing] ?? 0); used++;
      } else {
        const batch = g.up ? this.raised : this.down, j = batch.add(g.x, g.y - this.level, g.z, g.yaw, 0, g.dress.size), ink = g.dress.ink;
        batch.follow(j, g, g.yaw); batch.tint(j, g.shade); batch.own!.setXYZ(j, ink[4], ink[5], ink[6]);
      }
    }
    this.down.done(); this.raised.done();
  }
}
