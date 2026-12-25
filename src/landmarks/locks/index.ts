import * as THREE from 'three';
import type { Sound } from '../../audio';
import type { Me, Walkers } from '../../scene/walkers';
import { settled } from '../../shared/ask';
import { toLocal } from '../../shared/geo';
import type { World } from '../../world';
import type { Landmark } from '..';
import type { Site } from '../corner';
import { shine } from '../kit';
import { locksNoise } from './noise';
import { type Weld, welded } from './weld';
import { behind, clockOf, DAM, floorAt, gateAt, inward, LARGE, LAT, type Lock, LON, LOOK, outward, type Pair, roundOf, SMALL, type State, stateOf, TOP } from './plan';

/** Where a part of the locks stands. x and z are u and v of the plan, and all heights are metres above the sea. */
export interface Place extends Site {
  /** The land of the map with its pavement, without the walls and bridges of the model. ground() has those too. */ land(u: number, v: number): number;
}
export interface Now {
  /** Seconds since the start, and since the last picture. */ time: number; dt: number; night: number;
  /** The rider in the plan, and how far away the locks are. */ u: number; v: number; y: number; away: number;
  /** Both locks at this moment, and their own clocks: they wait while somebody stands on a pair of gates that wants to open. */ large: State; small: State; clocks: { large: number; small: number };
  sound?: Sound;
}
export interface Part { object: THREE.Object3D; move?(now: Now): void }
/** Builds a part in small steps: it yields after every few milliseconds of work. */
export type Builder = (site: Place) => Generator<void, Part>;

/** In the order in which one misses them. */
const PARTS: [name: string, load: () => Promise<Builder>][] = [
  ['works', () => import('./works').then((m) => m.works)], ['dam', () => import('./dam').then((m) => m.dam)], ['houses', () => import('./houses').then((m) => m.houses)],
  ['boats', () => import('./boats').then((m) => m.boats)], ['garden', () => import('./garden').then((m) => m.garden)], ['life', () => import('./life').then((m) => m.life)],
  ['railway', () => import('./railway').then((m) => m.railway)], ['animals', () => import('./animals').then((m) => m.animals)],
];
const FAR = 900, turn = (LOOK * Math.PI) / 180;

/** How the gates stand, and how high the rider: the floors ask for it, and they are there before the first wall is. */
const gates = { large: stateOf(LARGE, 0), small: stateOf(SMALL, 0), y: TOP };
const arrive: NonNullable<Landmark['arrive']> = (world, x0, z0) => {
  const shut = (g: Pair) => (g === LARGE.west ? gates.large.west : g === LARGE.east ? gates.large.east : g === SMALL.west ? gates.small.west : gates.small.east) === 0;
  world.walkways.push(Object.assign((x: number, z: number, ground: number, height: number) => { const [a, b] = inward(x - x0, z - z0); return floorAt(a, b, height, shut, ground); }, { cut: true }));
  world.piers.push((x, z) => { const [a, b] = inward(x - x0, z - z0); return !gateAt(a, b) && floorAt(a, b, 99, shut, 0) !== undefined; });
  // The walls are high decks for the game. The camera must stay out of the houses on them all the same.
  world.screens.push((x, z, a, b) => { const [u, v] = inward(x - x0, z - z0); return u < -210 || u > 250 || v < -45 || v > 106 ? 1 : Math.min(behind(u, v, gates.y, ...inward(a - x0, b - z0)), v < 90 ? world.reach(x, z, a, b, 0.27) : 1); });
};

const visit: NonNullable<Landmark['visit']> = (o, time, night, east, south, world: World, sound) => {
  const [u, v] = inward(east, south), away = Math.hypot(Math.max(0, -u - 80, u - 190), Math.max(0, Math.abs(v - 25) - 70)), s = o.userData, p = o.position;
  s.clocks ??= { large: 0, small: 0 };
  const clocks = s.clocks as Now['clocks'], dt = Math.min(0.1, Math.max(0, time - (s.time ?? time)));
  s.time = time;
  const large: State = (gates.large = stateOf(LARGE, clocks.large)), small: State = (gates.small = stateOf(SMALL, clocks.small));
  if (away > FAR) { o.visible = false; return false; }
  const at = (a: number, b: number) => { const [x, z] = outward(a, b); return [p.x + x, p.z + z] as const; };
  if (!s.loading && world.tile(...at(-150, -60)) && world.tile(...at(55, 120))) {
    s.loading = true;
    const root = (s.root = new THREE.Group()), shows: ((dt: number, walkers: Walkers, me: Me) => void)[] = [], bodies: number[] = (s.bodies = []);
    root.name = 'The locks'; o.add(root);
    world.bystanders.push({ x: p.x, z: p.z, bodies, show: (d, walkers, me) => { gates.y = me.y; if (o.visible) for (const f of shows) f(d, walkers, me); } });
    const land = (a: number, b: number) => { const [x, z] = at(a, b); return world.land(x, z) + world.rise(x, z); };
    const place: Place = {
      land, ground: (a, b) => { const y = land(a, b); return floorAt(a, b, 99, () => true, y) ?? y; },
      solid: (a, b, r) => bodies.push(...at(a, b), r), clear: (a, b, r) => { const [x, z] = at(a, b); return !world.push({ x, z }, r); },
      folk: (show) => { shows.push(show); }, at: () => ({ x: p.x, y: 0, z: p.z, turn }),
      far: (a, b) => { const [x, z] = at(a, b); return { x, y: 0, z }; }, near: (x, z) => { const [a, b] = inward(x - p.x, z - p.z); return { x: a, z: b }; },
      map: (lat, lon) => { const [x, z] = toLocal(world.origin, lat, lon); return inward(x - p.x, z - p.z); },
    };
    s.parts = [] as Part[]; s.work = [] as { name: string; it: ReturnType<Builder> }[];
    // Without a connection, or after a new version has replaced the files, asking again at once would help nobody.
    const fetch = async ([name, load]: (typeof PARTS)[number]): Promise<void> => {
      for (;;) try { const build = await load(); if (o.parent?.parent) s.work.push({ name, it: build(place) }); return; } catch (e) { console.warn('Locks', name, e); await new Promise((ok) => setTimeout(ok, 15000)); if (!o.parent?.parent) return; }
    };
    void settled.then(async () => { for (const part of PARTS) await fetch(part); });
  }
  o.visible = !!s.root;
  if (!s.root) return false;
  s.root.position.y = -p.y;
  const start = performance.now();
  while (s.work.length && performance.now() - start < 2.5) {
    const { name, it } = s.work[0], next = it.next();
    if (next.done) { s.work.shift(); next.value.object.name ||= name; s.root.add(next.value.object); s.parts.push(next.value); }
  }
  if (s.parts.length === PARTS.length && !s.one) { const it = (s.weld ??= welded(s.root)) as ReturnType<typeof welded>; while (performance.now() - start < 2.5) { const next = it.next(); if (next.done) { s.one = next.value; break; } } }
  // A shut pair that somebody stands on does not open. One that is open closes, also when somebody waits at its edge.
  const under = gates.y > TOP - 1 ? gateAt(u, v) : undefined;
  for (const l of [LARGE, SMALL] as Lock[]) { const is = l === LARGE ? large : small, soon = stateOf(l, clocks[l.name] + dt + 1.2); if (!(under === l.west && !is.west && soon.west > 0) && !(under === l.east && !is.east && soon.east > 0)) clocks[l.name] += dt; }
  s.bodies.length = 0;
  if (sound && away < 260) {
    const noise = (s.noise ??= locksNoise(sound)) as ReturnType<typeof locksNoise>, near = (d: number, half: number) => 1 / (1 + (d / half) ** 1.6), out = (x: number, a: number, b: number) => Math.max(0, a - x, x - b);
    // White water runs through the bays in the middle of the dam. A chamber can be heard while it fills.
    noise.water(near(Math.hypot(out(u, 22, 36), out(v, DAM.v0 + 22, DAM.v0 + 58)), 15), Math.max(large.flow > 0 ? near(Math.hypot(out(u, -58, 52), out(v, LARGE.v0, LARGE.v1)), 9) : 0, small.flow > 0 ? near(Math.hypot(out(u, -2, 42), out(v, SMALL.v0, SMALL.v1)), 7) * 0.8 : 0));
    // Whoever comes from the sea asks a little before the gates open.
    const ask = clockOf(LARGE, clocks.large) > roundOf(LARGE) - 9;
    if (ask && s.ask === false) noise.horn(near(Math.hypot(u + 90, v + 20), 60));
    s.ask = ask;
  }
  const now: Now = { time, dt, night, u, v, y: gates.y, away, large, small, clocks, sound };
  for (const part of s.parts) part.move?.(now);
  const one = s.one as Partial<Record<Weld, THREE.Mesh>> | undefined;
  if (one?.fine) one.fine.visible = away < 260;
  if (one?.lamps) shine(one.lamps, night);
  return false;
};

/** The houses of the model, as outlines nobody can ride through. */
const box = (u0: number, v0: number, u1: number, v1: number): [number, number][] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
export const HOUSES = {
  tower: box(53.6, -3.9, 60.8, 1.4), house1: box(-43.3, -41.6, -36.9, -37.3), house2: box(70.6, -40.8, 77, -36.5), house3: box(203.2, -40.8, 209.6, -36.5), house4: box(17.1, -3.7, 23.5, 0.6),
  office: box(41.8, -59.3, 62.2, -45), hoist: box(226.9, -45.6, 233, -39.5), rest: box(4.3, -48.6, 22, -44.3),
} as const;

/** Houses of the map that the model replaces: a middle and how far around it. */
const gone = ([u, v, clear]: [number, number, number]): Landmark => { const [x, z] = outward(u, v); return { name: 'Ballard Locks, a house', lat: LAT - z / 111250, lon: LON + x / 74968, clear, build: () => new THREE.Group() }; };
export const LOCKS: Landmark[] = [
  { name: 'Ballard Locks', lat: LAT, lon: LON, look: LOOK, clear: 61, build: () => new THREE.Group(), arrive, visit },
  { name: 'Ballard Locks, the walls of the houses', lat: LAT, lon: LON, look: LOOK, body: Object.values(HOUSES), build: () => new THREE.Group() },
  ...([[52, -52, 10], [74, -38, 5], [231, -41, 6], [206, -38, 5]] as [number, number, number][]).map(gone),
];
