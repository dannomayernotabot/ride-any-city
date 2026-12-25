import * as THREE from 'three';
import { clamp, hash } from '../../shared/geo';
import { KINDS, kindOf } from '../../scene/cars';
import { Many } from '../../scene/many';
import { grip, KID } from '../../scene/poses';
import { yawTo } from '../../scene/streets';
import type { P3 } from '../kit';
import { beams, KIND, Screen, Smoke, things } from './outside-air';
import { Fans, type Hold } from './outside-fans';
import { Floor, mix, Stuff, stuff } from './outside-kit';
import { LIGHTS, plan, SCREEN, shut, THROW, WAYS } from './outside-plan';
import { prints } from './outside-print';
import { COLOURS, edge, type Make, TUNNEL } from './types';

/** How long a throw takes with the arms, how long the ball flies, and after how long the other one throws it back. */
const ARMS = 2.2, FLY = 1.2, TURN = 4.3;

/** A game day in the streets around: fans on their way to the gates, tents and grills on the lot, food, flags, drummers. */
export const outside: Make = function* (site) {
  const { game, me, small } = site, object = new THREE.Group(), ground = (x: number, z: number) => site.ground(x, z), { map, pic } = yield* prints(small);
  const still = stuff(map, 'still'), wind = stuff(map, 'wind'), carry = stuff(map, 'copies'), lot = new Stuff(60000, ground), fair = new Stuff(62000, ground), plaza = new Stuff(40000, ground), west = new Stuff(26000, ground), cloth = new Stuff(9000, ground), floor = new Floor(ground); yield;
  const { spots, puffs, solid } = yield* plan({ lot, fair, plaza, west, cloth, floor, pic, small });
  site.lamps(floor.lamps.flatMap(([x, z, r, much]) => { const up = 2 + r * 0.35; return [x, ground(x, z) + up, z, 1.2 * up * up * much, r * 2, 0, 0, 1, 0.66, 0.36]; }));
  // The lamps that make the north front shine also light the square before it.
  site.lamps([-44, -20, 4, 28, 52].flatMap((x) => [x, ground(x, -131) + 7, -131, 190, 32, 0, 0, 1, 0.72, 0.46])); yield;
  for (const [s, name] of [[lot, 'Tents on the lot'], [fair, 'The fair'], [plaza, 'Tents and gates'], [west, 'Along Occidental']] as const) { const o = s.done(still); o.name = name; object.add(o); yield; }
  { const o = cloth.done(wind); o.name = 'Flags'; object.add(o); } yield;
  { const o = floor.done(); o.renderOrder = -1; o.name = 'Light on the ground'; object.add(o); } yield;
  const smoke = new Smoke(puffs, ground, small ? 7 : 13); smoke.mesh.name = 'Smoke'; object.add(smoke.mesh);
  const beam = beams(LIGHTS, ground); beam.name = 'Beams'; beam.visible = false; object.add(beam);
  const screen = new Screen(SCREEN.x, ground(SCREEN.x, SCREEN.z), SCREEN.z, SCREEN.yaw, SCREEN.w, SCREEN.h); screen.mesh.name = 'Big screen'; object.add(screen.mesh); yield;

  // What is carried, thrown or stuck to a car window.
  const [drums, flags] = things(pic), heavy = new Many(drums, carry, 14, true, true, 'go', true), light = new Many(flags, carry, 170, true, true, 'go', true), white = new THREE.Color(1, 1, 1), ink = new THREE.Color(); heavy.mesh.name = 'Drums and ball'; light.mesh.name = 'Flags and numbers'; object.add(heavy.mesh, light.mesh); yield;
  const put = (kind: number, x: number, y: number, z: number, yaw: number, who: object | null, pitch = 0, size = 1, stir = 1, colour = white) => { const many = kind > KIND.plates ? light : heavy; if (many.full) return; const i = many.add(x, y, z, yaw, pitch, size); many.own!.setXYZ(i, kind, hash(x | 0, z | 0) * 9, stir); many.follow(i, who, yaw); many.tint(i, colour); };
  const hold: Hold = (kind, x, y, z, yaw, colour, who, size, pitch = 0, more = 0) => put(kind === 'flag' ? (colour === COLOURS.navy ? KIND.flag : KIND.flagG) : KIND[kind] + more, x, y, z, yaw, who, pitch, size, 1, kind === 'back' ? ink.setHex(colour) : white);

  // Two friends and a ball. Whoever has caught it throws it back.
  const tosses = THROW.map((pair, k) => {
    const [a, b] = pair, yaws = [yawTo(b.x - a.x, b.z - a.z), yawTo(a.x - b.x, a.z - b.z)], ball = {}, part = (i: number) => (game.t + i * TURN + k * 2.9) % (TURN * 2), tall = a.kid ? KID : 1, high = a.kid ? 1 : 1.75;
    pair.forEach((p, i) => spots.push({ ...p, yaw: yaws[i], does: 0, cue: () => { const t = part(i), c = part(1 - i) - FLY; return t < ARMS ? { doing: 'throw', at: t / ARMS } : c >= 0 && c < ARMS ? { doing: 'catch', at: c / ARMS } : { doing: 'standL' }; } }));
    const hands = (i: number, what: 'throw' | 'catch', k: number): P3 => { const p = pair[i], [x, y, z] = grip(what, k).map((v) => v * tall), c = Math.cos(yaws[i]), s = Math.sin(yaws[i]); return [p.x + c * x - s * z, ground(p.x, p.z) + y, p.z + s * x + c * z]; };
    return () => {
      if (Math.hypot(me.x - a.x, me.z - a.z) > 130) return;
      const i = part(0) < TURN ? 0 : 1, t = part(i), f = (t - ARMS / 2) / FLY; let p: P3, pitch = 0.2;
      if (f < 0) p = hands(i, 'throw', t / ARMS); else if (f < 1) { p = mix(hands(i, 'throw', 0.5), hands(1 - i, 'catch', 0.5), f); p[1] += 4 * high * f * (1 - f); pitch = 0.45 * (1 - 2 * f); }
      else { const c = (t - FLY) / ARMS; p = c < 1 ? hands(1 - i, 'catch', c) : mix(hands(1 - i, 'catch', 0.999), hands(1 - i, 'throw', 0), clamp((c - 1) * 3, 0, 1)); }
      put(KIND.ball, ...p, yaws[f < 1 ? i : 1 - i], ball, pitch);
    };
  });
  // No cars on the closed street as long as the game is on.
  const { world, at } = site, closed = (x: number, z: number) => shut(x - at.x, z - at.z); if (world) world.shut = closed;

  const fans = new Fans(site, WAYS, spots, floor.lamps, hold); yield* fans.fill(); object.add(fans.group); yield;
  site.folk((dt, walkers, rider) => fans.show(dt, walkers, rider));

  // Every sixth car has a flag in its window. Which cars are near is looked up now and then.
  let cars: { x: number; y: number; z: number; yaw: number; kind: number }[] = [], looked = -9, heights: Generator<void> | null = null, checked = game.t;
  const look = () => {
    looked = game.t; cars = []; if (!world) return;
    for (const t of world.tiles.values()) { const l = t.data.cars; for (let i = 0; i < l.length; i += 7) {
      const x = l[i] - at.x, z = l[i + 2] - at.z, seed = l[i + 5]; if ((seed * 7919) % 1 > 0.17 || Math.abs(x - me.x) > 85 || Math.abs(z - me.z) > 85 || Math.hypot(x, z) > 430 || cars.length > 70) continue; const kind = KINDS[kindOf(world.region.cc, seed, true)]; if (kind.wide > 2.1 || !world.canPark(l, i)) continue;
      const yaw = l[i + 3], side = (seed * 3571) % 1 < 0.5 ? 1 : -1, c = Math.cos(yaw), s = Math.sin(yaw), u = side * (kind.wide / 2 - 0.1), v = 0.3; cars.push({ x: x + c * u - s * v, y: l[i + 1] - at.y + 1.36 * kind.size[1], z: z + s * u + c * v, yaw, kind: (seed * 911) % 1 < 0.6 ? KIND.car : KIND.carG });
    } }
  };
  /** The ground gets more exact when the rider comes near, and everything moves up or down with it. */
  const settle = function* () { for (const s of [lot, fair, plaza, west, cloth]) { yield* s.settle(); yield; } yield* floor.settle(); smoke.settle(); screen.mesh.position.y = ground(SCREEN.x, SCREEN.z); yield; yield* fans.settle(); };
  const hard = new Float32Array(solid.flat());
  return {
    object,
    update(_dt, night) {
      // Whoever rides on the turf sees the streets only through the way in. The lights in the sky one always sees.
      const k = (me.z + 128) / (me.z + 66 || 1), low = edge(me.x, me.z) < 1 && me.y < 14, open = !low || (me.x + (TUNNEL.to + 1 - me.x) * k > TUNNEL.from - 1 && me.x + (TUNNEL.from - 1 - me.x) * k < TUNNEL.to + 1); for (const o of object.children) o.visible = open;
      fans.group.visible = open && (me.away < 560 || me.y > 26); beam.visible = night > 0.02; screen.update(game, Math.hypot(me.x - SCREEN.x, me.z - SCREEN.z), night);
      if (heights) { const until = performance.now() + 0.25; while (heights && performance.now() < until) if (heights.next().done) heights = null; } else if (game.t - checked > 4 && me.away < 700) { checked = game.t; heights = settle(); }
      fans.update(_dt); if (game.t - looked > 1.3 || game.t < looked) look(); for (const c of cars) put(c.kind, c.x, c.y, c.z, c.yaw, null, 0, 1, 0.6); for (const toss of tosses) toss(); for (const m of [heavy, light]) { m.done(); m.n = 0; }
      if (me.y < 4) for (let i = 0; i < hard.length; i += 3) if (Math.abs(hard[i] - me.x) < 8 && Math.abs(hard[i + 1] - me.z) < 8) site.solid(hard[i], hard[i + 1], hard[i + 2]);
    },
    close() { fans.close(); if (world?.shut === closed) world.shut = null; },
  };
};
