import * as THREE from 'three';
import { Many } from '../../scene/many';
import { Act, dress, type Dress } from '../../scene/people';
import { bit } from '../../scene/wear';
import { clamp, hash, smooth } from '../../shared/geo';
import { box, dye, lights, shine } from '../kit';
import type { Builder, Now } from '.';
import { fleet, type Kind, tugCap, tugPost, vessel } from './fleet';
import { LAKE, LARGE, LOW, NORTH, RAISED, roundOf, SALT, SMALL, SOUTH, SOUTH_LOW, TOP, type Lock, type Ring } from './plan';

const small: Kind[][] = [
  ['sail','cruiser','skiff'], ['cruiser','sail','rubber','skiff'], ['sail','cruiser','skiff','rubber','skiff'],
  ['cruiser','skiff','sail'], ['sail','rubber','cruiser','skiff'], ['skiff','kayak','kayak','kayak','kayak'],
];
const large: Kind[][] = [['tow'], ['tour','sail','cruiser'], ['seiner','sail','cruiser']];
const paint = [0x16446d,0x09756d,0xa6332e,0x243653,0x396fa1];
const locks = [SMALL, LARGE];
const smallGap = 1.04;
// 20.5 m of hulls and two gaps, then three kayaks with a gap each make 36.8 m.
const first: Kind[] = ['sail','cruiser','skiff','kayak','kayak','kayak'];

// Reserve one of the last two tides in each group of three for a tow.
// The gap between tows is always two, three or four tides.
function convoy(l: Lock, n: number) {
  if (l === SMALL) return n === 0 ? first : small[Math.floor(hash(n, 17) * small.length)];
  if (n === 1) return large[1];
  const a = 3 * Math.floor(n / 3) + 1;
  const tow = a !== 1 && hash(a,11) < hash(a+1,11) ? a : a+1;
  return large[n === tow ? 0 : hash(n, 9) < 0.5 ? 1 : 2];
}

class Boat {
  kind: Kind = 'sail';
  u = 0; v = 0; y = 0; yaw = 0; speed = 0; wall = 0; tie = 0; side = 0; seed = 0; away = 0;
  big = false; rank = 0; hands = 0; quay = 0;
}

// All the boats of a passage keep station in single file through the throat.
// Once the last stern is clear, they pull over to their respective walls.
function passage(now: Now, l: Lock, n: number, out: Boat[], count: number, paused: boolean) {
  const big = l === LARGE, half = roundOf(l) / 2, t = now.clocks[l.name] + l.shift - n * half;
  const arrive = l.swing + l.stay - 6, leave = half + l.swing, gap = big ? 1.95 : smallGap;
  const entering = t < (arrive + leave) / 2, up = n % 2 === 0, west = up === entering;
  const time = entering ? arrive - t : t - leave;
  if (time > 345) return count;
  const line = convoy(l, n);
  let span = -gap;
  for (const kind of line) span += fleet[kind].length + gap;
  const gate = west ? l.west : l.east;
  const reach = Math.hypot(gate.a[0] - gate.tip[0], gate.a[1] - gate.tip[1]);
  const westReach = Math.hypot(l.west.a[0] - l.west.tip[0], l.west.a[1] - l.west.tip[1]);
  const width = reach + 2.8, mid = (l.west.a[0] + westReach + l.east.a[0]) / 2;
  const clearance = line === first ? 0.65 : 1.4;
  const edge = gate.a[0] + (west ? reach + clearance : -clearance);
  // Split the green light evenly at the large lock. The tow needs a full half in either direction.
  const room = Math.abs(edge - mid) - span / 2, window = big ? (l.stay - 6) / 2 : l.stay / 2 - (entering ? 6 : 0);
  // The open interval sets a lower bound on speed. The whole train plus the sweep
  // of a leaf must pass before the red light. Brake to a stop on the remaining run.
  const speed = Math.max(1.08, (span + width) / window), stop = Math.min(2 * room / speed, (leave - arrive) * 0.36);
  let distance = room + speed * time, rate = speed;
  if (time < 0) {
    const k = Math.max(0, 1 + time / stop);
    distance = k * k * (room + (2 * room - speed * stop) * (1 - k));
    rate = k * (2 * room + (2 * room - speed * stop) * (2 - 3 * k)) / stop;
  } else if (time > window) {
    // Wait a little way off the gate for the outgoing boats. Make way again in open water.
    const a = time - window, run = entering ? 8 : 0, b = Math.max(0, a - (entering ? run + 12 : 0));
    const start = entering ? 0 : speed, accel = (2.94 - start) / 12, ramp = Math.min(12, b), k = entering ? Math.min(run, a) : 0;
    distance = room + speed * window + (entering ? speed * k * (1 - k / (2 * run)) : 0) + start * ramp + 0.5 * accel * ramp * ramp + 2.94 * (b - ramp);
    rate = entering && a < run ? speed * (1 - a / run) : start + accel * ramp;
  }
  const sign = up ? 1 : -1, center = mid + (west ? -distance : distance);
  // The paddlers at the stern spread out while the west gate is still wide open.
  const opening = entering && line === first;
  const berth = opening ? smooth(-6,1,-time) : smooth(0, big ? 28 : 13, -time), tide = now[l.name].level;
  let along = span / 2;
  for (let i = 0; i < line.length; i++) {
    const kind = line[i], { length, beam } = fleet[kind], u = center + sign * (along - length / 2);
    along -= length + gap;
    if (u < -760 || u > 620) continue;
    const b = out[count++], side = big || i % 2 === 0 ? -1 : 1;
    const wall = (side < 0 ? l.v0 : l.v1) - side * (big ? 0 : 0.35);
    const alongside = wall - side * (beam / 2 + (big ? 0.83 : 0.24));
    let lane = (up ? l.v0 : l.v1) + sign * (big ? Math.max(4.75, beam / 2 + 1) : 2.47);
    // Give the hoist at the end of the north quay a wide berth.
    if (big) lane += smooth(148, 215, u) * (up ? kind === 'tow' ? 2.78 : 1.82 : kind === 'tow' ? 0.36 : 0.94);
    // The two small-boat lanes join the channel south of the guide pier.
    const bend = clamp((-u - 206) / (-RAISED.u1 - 206), 0, 1), offset = big ? 5 : 9.5;
    // Farther out a barge can meet another from an earlier round.
    const passing = big ? smooth(275,405,u) + smooth(RAISED.u0,RAISED.u0 - 100,u) : 0;
    const v = lane + (alongside - lane) * berth - offset * bend ** 2 * (3 - 2 * bend) - sign * passing * 4;
    b.u = u; b.v = v; b.big = big; b.kind = kind; b.wall = wall; b.side = side;
    b.yaw = (up ? 0 : Math.PI) + Math.atan(offset * 6 * bend * (1 - bend) / (-RAISED.u1 - 206));
    b.seed = hash(n, i + (big ? 51 : 71)); b.away = Math.hypot(u - now.u, v - now.v);
    b.rank = b.away + Math.max(0, time) * 2;
    b.y = (time <= 0 ? tide : west ? SALT : LAKE) + 0.021 * Math.sin(now.time * 1.27 + b.seed * 38);
    b.speed = paused ? 0 : rate;
    b.tie = opening ? smooth(0,1,-time) : smooth(0, 2, -time - Math.max(stop, big ? 28 : 13));
  }
  return count;
}

// Both waiting rows lie outside the south wall. The southern edge of the
// small boat lane is at v 10.64, well north of either row.
function moor(kind: Kind, u: number, ring: Ring, top: number) {
  // The outline runs west along the south face.
  const i = ring.findIndex((x,j) => !(j%2) && x >= u && ring[j+2] <= u);
  const boat = new Boat(), slope = (ring[i+3]-ring[i+1])/(ring[i+2]-ring[i]);
  boat.kind = kind; boat.quay = top; boat.u = u; boat.side = -1; boat.tie = 1;
  boat.yaw = Math.atan(slope); boat.wall = ring[i+1]+(u-ring[i])*slope;
  boat.v = boat.wall + (fleet[kind].beam/2+(kind === 'tug' ? .01 : .08))/Math.cos(boat.yaw);
  // The tug lies bow west with its starboard side against the wall.
  if (kind === 'tug') { boat.yaw += Math.PI; boat.side = 1; }
  boat.seed = hash(u,83);
  return boat;
}

// Paddle in loose arcs outside the two booms. A common angular speed keeps
// neighbours at least a chord of 0.42 radians apart, even on the inside.
function paddle(b: Boat, i: number, t: number) {
  const lake = i < 5, r = 20 + 1.65*Math.cos(i*4), a = t*.065 + i*.42 + (lake ? 2.1 : -2.7);
  b.kind = 'kayak'; b.seed = hash(i,84); b.yaw = a + Math.PI/2;
  b.u = (lake ? 122 : -151) + r*Math.cos(a);
  b.v = 54 + r*Math.sin(a);
  b.y = lake ? LAKE : SALT; b.speed = r*.065;
}

// Mooring lines, lamps, blades, and the broken streaks of the wake share one draw.
function fittings() {
  const lamp = lights([dye(box(1, 1, 1), 0xffffff)], 0xffffff);
  const m = lamp.material as THREE.MeshStandardMaterial;
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb * step(1.1, max(vColor.r, vColor.g));');
  };
  m.customProgramCacheKey = () => 'lock sidelights';
  const bars = new Many(lamp.geometry, m, 768, false, true);
  const bulbs = [0xffc164,0xff3431,0xffdb8a,0x20ff83,0xffce72,0x44e6ff];
  bars.mesh.userData.lamp = true; bars.mesh.name = 'Rigging and foam';
  const ink = new THREE.Color(), matrix = new THREE.Matrix4(), point = new THREE.Vector3(), axis = new THREE.Vector3(1, 0, 0), rot = new THREE.Quaternion();
  function bar(x: number, y: number, z: number, dx: number, dy: number, dz: number, size: number, colour: number, glow = false) {
    if (bars.full) return;
    point.set(dx, dy, dz);
    const len = point.length();
    rot.setFromUnitVectors(axis, point.normalize());
    matrix.makeRotationFromQuaternion(rot).scale(point.set(len,size,size)).setPosition(x + dx / 2,y + dy / 2,z + dz / 2);
    bars.mesh.setMatrixAt(bars.n, matrix);
    bars.tint(bars.n++, ink.setHex(colour), glow ? 1.6 : 1);
  }
  function fit(b: Boat, now: Now) {
    const { u, v, y, yaw, kind, side, speed } = b, { length, beam, deck, bridge, wheel } = fleet[kind];
    const s = Math.cos(yaw), d = Math.sin(yaw), l = length / 2, w = beam / 2, kayak = kind === 'kayak';
    if (b.away < 260 && speed > 0.05) {
      const a = Math.min(1, speed * 0.68), x = u - s * l, z = v - d * l;
      for (let i = 0; i < (kayak ? 4 : 8); i++) {
        const t = (now.time * 0.56 + i * 0.246 + b.seed) % 1, k = i % 2 ? 1 : -1;
        const aft = (t * 3 - 0.3) * speed, across = k * (w * 0.86 + aft * 0.26);
        bar(x - s*aft - d*across, y + 0.072, z + s*across - d*aft, (-s-d*k*.26)*a, 0, (s*k*.26-d)*a, (1-t)*a*.087, 0xa6cace);
        if (!kayak && i < 4) bar(x - s * t * speed, y + 0.083, z + k * t * 0.29, -s * a * 0.52, 0.025, k * 0.13, 0.125 * (1 - t) * a, 0xe1eeeb);
      }
    }
    if (kayak && b.away < 260) {
      const t = now.time * 3.8 + b.seed * 17, dy = Math.sin(t) * 0.48 * Math.min(1, speed);
      const x = u + s * (wheel + 0.29), z = v + d * (wheel + 0.29), h = y + bridge + 0.78;
      bar(x + d*.92,h-dy,z-s*.92,-d*1.84,2*dy,s*1.84,.038,0x332c24);
      for (let k = -1; k <= 1; k += 2) bar(x-d*k*.69,h+k*dy*.75,z+s*k*.69,-d*k*.33,k*dy*.36,s*k*.33,.115,0xffad13);
      // Beyond the crowd's reach only the life jacket and head are distinct.
      if (!b.hands) {
        bar(u+s*wheel,y+.27,v+d*wheel,0,.51,0,.34,0xe84112);
        bar(u+s*wheel,y+.78,v+d*wheel,0,.25,0,.2,0xc88e60);
      }
    }
    for (let k = -1; k <= 1; k += 2) {
      if (!kayak && kind !== 'tug') {
        const big = length > 10, x = big ? wheel : kind === 'sail' ? 0.83 : kind === 'cruiser' ? 0.36 : 0.13;
        const h = bridge + (big ? 2.46 : kind === 'sail' ? 6.42 : kind === 'cruiser' ? 2.14 : 0.91);
        const z = k * (big ? 2.16 : length > 6 ? 1.02 : 0.18);
        bar(u + s * x - d * z, y + h, v + s * z + d * x, 0, 0.13, 0, 0.105, k < 0 ? 0xff1a0a : 0x12ff74, true);
      }
      if (b.away > 260) continue;
      if (now.night > .4 && length > 6) {
        const sail = kind === 'sail', a = sail ? .18 : wheel - (length > 10 ? .65 : .17);
        const r = k * (sail ? .835 : length > 10 ? 2 : .82);
        bar(u+s*(a-.48)-d*r,y+bridge+(sail ? .38 : 1.78),v+d*(a-.48)+s*r,s*.96,0,d*.96,sail ? .105 : .2,0xffb655,true);
        // Christmas Ship. From opposite corners of the upper rails to the masthead.
        if (kind === 'tour') for (let i=0;i<18;i++) {
          const rail=-9+i, t=(i+.5)/18, stay=wheel-.95+(k<0?-12.85:4.15)*t, across=k*2.99*t;
          bar(u+s*rail-d*k*2.99,y+bridge+.95,v+d*rail+s*k*2.99,0,.19,0,.16,bulbs[i%6],true);
          bar(u+s*stay-d*across,y+bridge+6.25-5.3*t-.84*t*(1-t),v+d*stay+s*across,0,.21,0,.17,bulbs[(i+2)%6],true);
        }
      }
      const a = cleat(kind,k), r = side*fairlead(kind,k), x = u+s*a-d*r, z = v+d*a+r*(b.quay ? s : Math.abs(s));
      const h = y + deck + (kind === 'tug' ? tugCap(k) : l > 7 ? .29 : .09);
      if (!kayak && kind !== 'tug' && b.away < 92) bar(x-s*.1,h,z-d*.1,s*.2,0,d*.2,.069,0x656663);
      if (!b.tie) continue;
      const held = b.hands & (k > 0 ? 2 : 4);
      if (b.quay) {
        const dx=s*k*1.63, run=b.wall+(x+dx-u)*d/s-.06-z;
        const lift = held ? (kind === 'tug' ? Math.max(0,1.18-tugCap(k)) : .89) : 0;
        if (lift) bar(x,h,z,0,lift,0,.032,0xe3bd7b);
        bar(x,h+lift,z,dx,b.quay+.13-h-lift,run,kind === 'tug' ? .061 : .036,0xe3bd7b);
        bar(x+dx-.14,b.quay+.12,z+run,.28,0,0,.13,0xc18a2b);
        if (kind === 'tug') bar(x+dx,b.quay,z+run,0,.12,0,.13,0x625b48);
        if (kind === 'skiff') bar(u+s*k*.92+d*w,y+.18,v+d*k*.92-s*w,0,.51,0,.19,k>0 ? 0xd9e3de : 0x204575);
        continue;
      }
      const rise = (b.big ? TOP + 0.15 : now.small.level + 0.96) - h, run = b.wall + side * (b.big ? 0.84 : -0.043) - z;
      const spacing = b.big ? (NORTH[10] - NORTH[8]) / 26 : 35 / 8;
      const first = b.big ? NORTH[8] + 0.48 * spacing : 5 + spacing / 2;
      const dx = first + clamp(Math.round((x - first) / spacing), 0, b.big ? 25 : 7) * spacing - x;
      if (held) bar(x,h,z,0,0.98 + deck + y - h,0,b.tie * 0.024,0xbe995d);
      let last = 0;
      for (let j = 1; j <= 4; j++) {
        const t = j / 4, next = rise * t - t * (1 - t) * 0.56;
        bar(x + dx * (t - 0.25), h + last, z + run * (t - 0.25), dx * 0.25, next - last, run * 0.25, b.tie * (b.big ? 0.044 : 0.028), 0xbe995d);
        last = next;
      }
    }
  }
  return { bars, fit };
}

const cleat = (kind: Kind, end: number) => kind === 'tow' ? (end < 0 ? -28 : 29) : fleet[kind].length * end * (kind === 'tour' ? 0.39 : 0.35);
const fairlead = (kind: Kind, end: number) => kind === 'tug' ? tugPost(end) : kind === 'tow' ? (end < 0 ? 2.75 : 5.3) : fleet[kind].beam * (end < 0 ? 0.35 : 0.27);

export const boats: Builder = function* (place) {
  const object = new THREE.Group(), models = {} as Record<Kind, Many>, kinds = (Object.keys(fleet) as Kind[]).filter(k => k !== 'skiff');
  let openShape: (slot: number, skiff: boolean) => void;
  for (const kind of kinds) {
    const { many, shape } = yield* vessel(kind);
    models[kind] = many;
    if (shape) { models.skiff = many; openShape = shape; }
    object.add(many.mesh); yield;
  }
  const { bars, fit } = fittings(); object.add(bars.mesh);
  const tug = moor('tug',119,SOUTH,TOP);
  const moored = [
    moor('sail',-62,SOUTH_LOW,LOW), moor('cruiser',-48,SOUTH_LOW,LOW),
    moor('cruiser',84,SOUTH,TOP), moor('skiff',98,SOUTH,TOP), tug,
  ];
  const boats = [...moored, ...Array.from({ length: 96 }, () => new Boat())], colour = new THREE.Color();
  const crew = Array.from({ length: 16 }, (_, i) => ({ act: new Act(hash(i, 8)), dress: undefined as Dress | undefined, seed: -1, post: 0, boat: boats[0] }));
  const near: Boat[] = [], previous = { small: NaN, large: NaN };
  const closest = (a: Boat, b: Boat) => a.rank - b.rank;
  const posts = [0,3,4,1,2,5,6,7];
  let aboard = 0;
  // Keep the same faces aboard as the order of the boats changes under the bridge.
  function assign(b: Boat, post: number) {
    let j = aboard;
    while (j < crew.length && (crew[j].seed !== b.seed || crew[j].post !== post)) j++;
    if (j === crew.length) j = crew.length - 1;
    const person = crew[j];
    crew[j] = crew[aboard]; crew[aboard++] = person;
    person.seed = b.seed; person.post = post; person.boat = b;
    b.hands |= 1 << post;
  }
  function manifest() {
    aboard = 0;
    // Both lines on the tug need a hand even when the locks are full.
    if (tug.away < 130) { assign(tug,1); assign(tug,2); }
    for (const job of posts) for (const b of near) {
      if (aboard === crew.length) return;
      // On the waiting boats the skipper is tending the bow line.
      if (b.kind === 'tug' || (b.quay && job > 1)) continue;
      const post = b.quay ? job+1 : job;
      if (post && (b.kind === 'kayak' || (post > 1 && fleet[b.kind].length < 6) || (post > 2 && b.kind !== 'tour'))) continue;
      assign(b,post);
    }
  }
  place.folk((dt, { crowd, chill }) => {
    if (!near.length || !crowd.cast.length) return;
    const origin = place.at(), c = Math.cos(origin.turn), s = Math.sin(origin.turn);
    for (let count = 0; count < aboard; count++) {
      const person = crew[count], { boat: b, post } = person, guest = post > 2;
      const { kind, yaw } = b, { bridge, wheel, deck } = fleet[kind], kayak = kind === 'kayak';
      if (!person.dress) {
        const who = (count * 7 + 1) % crowd.cast.length, p = crowd.cast[who];
        person.dress = dress(hash(count, 19), p.dye ? p : { ...p, dye: [1,1] }, who, chill);
      }
      const { dress: d, act } = person, end = post === 1 ? 1 : -1;
      const along = !post ? wheel : guest ? 5 - post * 1.32 : cleat(kind,end);
      const across = !post ? 0 : guest ? 2.68 : fairlead(kind,end) - 0.36;
      const u = b.u + Math.cos(yaw)*along - Math.sin(yaw)*across*b.side, v = b.v + Math.sin(yaw)*along + across*b.side*(b.quay ? Math.cos(yaw) : Math.abs(Math.cos(yaw)));
      const x = origin.x + c * u - s * v, z = origin.z + s * u + c * v, h = !post || guest ? bridge : deck;
      const look = post ? (b.quay ? yaw : 0) + (b.side > 0 ? Math.PI : 0) : yaw + Math.PI / 2;
      d.kit = d.who % 3 ? bit('cap') : 0;
      d.ink[0] = guest ? 0.04 : 1; d.ink[1] = guest ? 0.17 : d.who % 2 ? 0.19 : 0.55; d.ink[2] = guest ? 0.41 : 0.008; d.ink[3] = 3;
      act.to(kayak ? 'sit' : guest ? 'snap' : post && !b.tie ? 'standL' : 'push'); act.step(dt, 0);
      crowd.put(d, act, x, b.y + h, z, look + origin.turn, b.away, 0, guest ? bit('phone') : 0);
    }
  });
  return { object, move(now) {
    let n = moored.length + 8;
    for (let i=0;i<n;i++) {
      const b=boats[i];
      if (b.quay) b.y = b.quay === LOW ? SALT : LAKE;
      else paddle(b,i-moored.length,now.time);
      b.y += b.kind === 'tug' ? .024*Math.sin(now.time*.73) : .034*Math.sin(now.time*1.5+b.seed*38);
      b.rank = b.away = Math.hypot(b.u-now.u,b.v-now.v);
    }
    for (const l of locks) {
      const clock = now.clocks[l.name], round = Math.floor((clock + l.shift) * 2 / roundOf(l));
      for (let i = round - 5; i <= round + 4; i++) n = passage(now, l, i, boats, n, previous[l.name] === clock);
      previous[l.name] = clock;
    }
    near.length = 0; bars.n = 0;
    for (const kind of kinds) models[kind].n = 0;
    for (let i = 0; i < n; i++) {
      const b = boats[i], model = models[b.kind];
      const slot = model.add(b.u, b.y, b.v, b.yaw);
      if (model === models.rubber) openShape(slot, b.kind === 'skiff');
      colour.setHex(paint[Math.floor(b.seed * paint.length)]);
      model.own!.setXYZ(slot, colour.r, colour.g, colour.b);
      b.hands = 0;
      if (b.away < 130) near.push(b);
    }
    near.sort(closest); manifest();
    if (now.away < 260 || now.night > 0) for (let i = 0; i < n; i++) fit(boats[i], now);
    for (const kind of kinds) models[kind].done(fleet[kind].length / 2 + 9);
    bars.done(20); shine(bars.mesh, now.night);
  } };
};
