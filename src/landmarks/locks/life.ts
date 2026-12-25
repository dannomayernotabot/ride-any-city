import * as THREE from 'three';
import { Act, dress, type Dress } from '../../scene/people';
import { type Doing, KID } from '../../scene/poses';
import { turnTo, yawTo } from '../../scene/streets';
import { HOLDS } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import { clamp, hash, smooth } from '../../shared/geo';
import { Rail } from '../corner/visitors';
import type { P2 } from '../kit';
import type { Builder, Now, Place } from '.';
import { terraces } from './garden';
import { CHAMBER, DAM, LANDING, LARGE, LOW, ROOM, roundOf, SMALL, SQUARE, TOP, type Lock, type Pair } from './plan';

const pi = Math.PI;
class Visitor {
  readonly act: Act;
  dress?: Dress;
  look = 0;
  away = 0;
  slope?: P2;
  constructor(readonly id: number, public x: number, public z: number, public y: number, public yaw: number, public pose: Doing, readonly child = false, readonly hand = false) {
    this.act = new Act(hash(id, 23));
  }
  step(dt: number, face: number, move: number, rest: Doing) {
    this.yaw += clamp(turnTo(this.yaw, face), -dt * 4, dt * 4);
    this.pose = move > 0.0001 ? 'walk' : rest;
    this.act.to(this.pose);
    this.act.step(dt, move / 1.39);
  }
}

interface Leg { path: Rail; lock?: Lock; gate?: Pair }
function route(east: boolean): Leg[] {
  const a = east ? LARGE.east : LARGE.west, b = east ? SMALL.east : SMALL.west;
  const before = (p: Pair): P2 => [p.a[0], p.a[1] - 2.21], after = (p: Pair): P2 => [p.b[0], p.b[1] + 2.22];
  const over = (gate: Pair, lock: Lock): Leg => ({ gate, lock, path: new Rail([before(gate), gate.a, gate.tip, gate.b, after(gate)]) });
  const center = (DAM.walk[0] + DAM.walk[1]) / 2;
  // Leave the rail to the school party and the straight walk behind it to the cyclists.
  const quay: P2[] = east ? [[-8,-37.35], [a.a[0],-37.35]] : [[-36,-35.95], [a.a[0],-35.95]];
  return [
    { path: new Rail([...quay, before(a)]) },
    over(a, LARGE),
    { path: new Rail([after(a), [a.a[0],-2.6], [b.a[0],-2.6], before(b)]) },
    over(b, SMALL),
    { path: new Rail([after(b), [b.b[0],15.45], [center,15.45], [center,DAM.v0], [center,DAM.v1], [center,SQUARE[1] + 2.9], [east ? 63 : 57,SQUARE[1] + 2.9]]) },
  ];
}

// The red arm drops a moment before the leaf starts moving. Allow for both ramps and
// the slowest walker. A stopped clock can only lengthen the available crossing time.
function shut(now: Now, leg: Leg, speed: number) {
  if (!leg.lock) return true;
  const l = leg.lock, cycle = roundOf(l), elapsed = (now[l.name].clock + (leg.gate === l.east ? cycle / 2 : 0)) % cycle;
  return elapsed > cycle / 2 - l.fill + 2 && cycle - elapsed > leg.path.long / speed + 4;
}

class Walker {
  private sideX = 0;
  private sideZ = 0;
  private pace: number;
  private distance: number;
  constructor(readonly person: Visitor, private legs: Leg[], private index: number, private dir: number, share: number) {
    this.pace = 1.15 + hash(person.id, 6) * 0.26;
    this.distance = legs[index].path.long * share;
    const q = legs[index].path.at(this.distance);
    person.x = q.x; person.z = q.z; person.yaw = yawTo(q.dx * dir, q.dz * dir);
  }
  move(now: Now, site: Place, all: Walker[]) {
    const p = this.person, { dt } = now;
    let leg = this.legs[this.index], wait = false;
    const left = this.dir > 0 ? leg.path.long - this.distance : this.distance;
    if (left < 0.0001 && !this.legs[this.index + this.dir]) this.dir *= -1;
    else if (left < 0.0001) {
      const next = this.legs[this.index + this.dir];
      if (shut(now, next, this.pace)) {
        this.index += this.dir; leg = next;
        this.distance = this.dir > 0 ? 0 : leg.path.long;
      } else wait = true;
    }
    const q = leg.path.at(this.distance), dx = q.dx * this.dir, dz = q.dz * this.dir;
    const along = (now.u - q.x) * dx + (now.v - q.z) * dz, across = (now.v - q.z) * dx - (now.u - q.x) * dz;
    const close = Math.abs(across) < 0.91 && along > -0.9 && along < 2.5 && Math.abs(now.y - TOP) < 2;
    // Once committed to a crossing keep moving, stepping to the rail for the rider.
    let offset = this.dir * (leg.gate ? 0.22 : 0.31);
    if (close) {
      offset = (across > 0 ? -1 : 1) * (leg.gate ? 0.37 : 0.59);
      if (!leg.gate && along > 0 && along < 1.04) wait = true;
    }
    if (!leg.gate) for (const other of all) {
      if (other === this || other.dir !== this.dir || other.legs !== this.legs) continue;
      const x = other.person.x - p.x, z = other.person.z - p.z;
      if (x * dx + z * dz > 0 && x * x + z * z < 1.05) wait = true;
    }
    const move = wait ? 0 : Math.min(dt * this.pace, this.dir > 0 ? leg.path.long - this.distance : this.distance);
    this.distance += this.dir * move;
    const at = leg.path.at(this.distance);
    this.sideX += clamp(-at.dz * offset - this.sideX, -dt * 0.86, dt * 0.86);
    this.sideZ += clamp(at.dx * offset - this.sideZ, -dt * 0.86, dt * 0.86);
    p.x = at.x + this.sideX; p.z = at.z + this.sideZ;
    p.y = site.ground(p.x,p.z);
    p.step(dt, yawTo(dx,dz), move, 'standR');
  }
}

class Hand {
  private rail: Rail;
  private d = 0;
  private first = true;
  constructor(readonly person: Visitor, private north: boolean, west: boolean) {
    const end = west ? 7.18 : 33.43;
    this.rail = new Rail([[end + (west ? 5 : -5), north ? -0.36 : 14.05], [end,north ? 1.27 : 12.74]]);
  }
  move(now: Now) {
    const half = roundOf(SMALL) / 2, t = now.small.clock % half, arrival = SMALL.swing + SMALL.stay - 6;
    const p = this.person, desired = this.rail.long * smooth(arrival - 1, arrival + 6, t) * (1 - smooth(half - 9, half - 2, t));
    if (this.first) { this.first = false; this.d = desired; }
    const step = clamp(desired - this.d, -now.dt * 1.24, now.dt * 1.24), at = this.rail.at(this.d + step);
    const stop = Math.hypot(at.x - now.u, at.z - now.v) < 0.96 && Math.hypot(at.x - now.u, at.z - now.v) < Math.hypot(p.x - now.u, p.z - now.v);
    if (!stop) { this.d += step; p.x = at.x; p.z = at.z; }
    const face = step ? yawTo(at.dx * step, at.dz * step) : this.north ? pi : 0;
    p.step(now.dt, face, stop ? 0 : Math.abs(step), this.d > this.rail.long - 0.05 ? 'push' : 'hip');
  }
}

export const life: Builder = function* (site) {
  const object = new THREE.Group(), people: Visitor[] = [], walkers: Walker[] = [], hands: Hand[] = [];
  const paths = [route(true), route(false)];
  const add = (x: number, z: number, y: number, yaw: number, pose: Doing, child = false, hand = false) => {
    const p = new Visitor(people.length, x, z, y, yaw, pose, child, hand);
    people.push(p); return p;
  };
  for (const west of [true,false]) for (const north of [true,false]) {
    const p = add(west ? 12 : 28, north ? 0 : 14, TOP, north ? pi : 0, 'hip', false, true);
    hands.push(new Hand(p, north, west));
  }
  for (let i = 0; i < 6; i++) {
    const p = add(0, 0, TOP, 0, 'walk');
    walkers.push(new Walker(p, paths[i % 2], [4,0,2,4,0,2][i], i % 3 ? 1 : -1, [0.41,0.79,0.46,0.29,0.32,0.68][i]));
  }
  yield;
  const still = people.length;
  for (const x of [5.1,14.3,15.23,26.8,27.8,38.5]) add(x,1.04,TOP,pi, x === 27.8 ? 'snap' : 'push');
  for (const x of [10.5,16.8,23.1,24.05]) add(x,12.98,TOP,0,x === 24.05 ? 'talk' : 'standL');
  add(LANDING[0] + 3.4,LANDING[1] + 0.86,LOW,-0.71,'snap');
  add(LANDING[0] + 4.48,LANDING[1] + 0.97,LOW,0.16,'folded');
  for (const [x,d] of [[45.4,1.54],[48.2,2.41],[53.1,2],[55.8,1.63]])
    add(x,CHAMBER[1] + d,ROOM,0,d < 1.7 ? 'push' : 'standL');
  const afterDark = people.length;
  add(59,CHAMBER[1] + 2.19,ROOM,0,'standL');
  for (const x of [-34,14.5,46.9,47.84]) add(x,-34.4,TOP,pi,x < 0 || x === 46.9 ? 'folded' : 'snap');
  add(36.7,-3.26,TOP,yawTo(20,1.26),'snap');
  add(62.8,-5.1,TOP,yawTo(-5.6,3.85),'snap');

  // Two ragged rows facing the water, a teacher at each end.
  for (const [u,v] of [[-1.37,0.33],[-0.53,0.62],[0.15,0.41],[1.04,0.64],[1.62,0.22],[-1.01,-0.48],[-0.12,-0.35],[0.87,-0.54]])
    add(22 + u,-35.2 + v,TOP,pi + u * 0.21,v < 0 ? 'straps' : 'clasp',true);
  add(19.79,-35.29,TOP,yawTo(2,0.8),'talk');
  add(24.32,-35.67,TOP,yawTo(-2,1.4),'hip');

  for (const z of [42,65]) add(DAM.walk[0] + 0.53,z,TOP,-pi / 2,'push');
  for (const x of [52.4,60]) add(x,SQUARE[1] + 0.72,site.ground(x,SQUARE[1] + 0.72),0,'standR');
  yield;

  // Each family sits on the actual block under them, even where the course steps down.
  const sitters: [number, number, Doing, number, boolean?][] = [
    [-43.95,-49.8,'sitCup',0.12], [-43.05,-49.8,'sit',-0.22],
    [-8.52,-49.8,'sitTalk',-0.28], [-7.54,-49.8,'sit',0.06,true],
  ];
  for (const [x,z] of [[-33.61,-56.8],[-14.73,-64.5]]) for (let i = -1; i <= 1; i++)
    sitters.push([x + i * 1.09,z,i < 0 ? 'sitTalk' : 'sit',i * 0.24,!i]);
  for (const seat of terraces(site)) for (const [x,z,pose,turn,child] of sitters) {
    if (z !== seat.z || x < seat.a || x > seat.b) continue;
    const p = add(x,seat.front - (child ? 0.15 : 0.22),seat.top,pi + turn,pose,child);
    p.act.to(pose); p.act.step(0.38,0);
  }
  const near: Visitor[] = [], closest = (a: Visitor, b: Visitor) => a.away - b.away;
  let active = 0;
  site.folk((_, { crowd,chill }, me) => {
    if (!crowd.cast.length || !active) return;
    const at = site.at(), c = Math.cos(at.turn), s = Math.sin(at.turn);
    const dx = me.x - at.x, dz = me.z - at.z, u = c * dx + s * dz, v = c * dz - s * dx;
    near.length = 0;
    for (let i = 0; i < active; i++) {
      const p = people[i];
      p.away = Math.hypot(p.x - u,p.z - v);
      if (p.away <= 130) near.push(p);
    }
    near.sort(closest);
    for (const p of near) {
      const i = p.id, x = at.x + c * p.x - s * p.z, z = at.z + s * p.x + c * p.z;
      if (!p.dress) {
        let who = Math.floor(hash(i,73) * crowd.cast.length);
        if (p.child) {
          for (let j = 0; j < crowd.cast.length; j++) {
            const k = (who + j) % crowd.cast.length;
            if (crowd.cast[k].young) { who = k; break; }
          }
        }
        const model = crowd.cast[who], d = p.dress = dress(hash(i,26),model.dye ? model : { ...model,dye: [1,1] },who,chill);
        if (p.hand) { d.kit = bit('cap'); d.ink.set([1,0.21,0.008,3,0.018,0.037,0.085,3]); }
        if (p.child) { d.head = 0.26; d.size = KID; d.kit = p.pose === 'straps' ? bit('pack') : model.wild ? 0 : bit('cap'); }
        if (p.pose === 'sit' || p.pose === 'sitTalk' || p.pose === 'sitCup') {
          // seat() puts the thigh joint at 0.545 m. The seated mesh extends about 0.125 m below it.
          p.y -= (0.545 - 0.125) * d.size;
          d.kit &= ~(bit('pack') | bit('purse'));
          // Let the soles follow the grass out in front, without tipping the hips.
          const reach = ((p.pose === 'sit' ? 0.43 : 0.4) + 0.075) * d.size;
          const foot = site.land(p.x + Math.sin(p.yaw) * reach,p.z - Math.cos(p.yaw) * reach);
          p.slope = [(foot - p.y) / reach,0];
        }
      }
      crowd.put(p.dress,p.act,x,p.y,z,p.yaw + at.turn,p.away,p.look,HOLDS[p.pose] ?? 0,0,0,p.slope,p.y === ROOM ? 1 : 0);
    }
  });
  return { object, move(now) {
    active = now.away > 150 ? 0 : now.night > 0.65 ? afterDark : people.length;
    for (const walker of walkers) walker.move(now,site,walkers);
    for (const hand of hands) hand.move(now);
    for (let i = 0; i < active; i++) {
      const p = people[i];
      if (i >= still) {
        p.act.to(p.pose); p.act.step(now.dt,0);
        p.look = 0.32 * Math.sin(now.time * 0.69 + i * 17);
      }
      if (Math.abs(p.y - now.y) < 1.9) site.solid(p.x,p.z,p.child ? 0.17 : 0.24);
    }
  } };
};
