import * as THREE from 'three';
import { clamp, hash } from '../../shared/geo';
import type { Doing } from '../../scene/poses';
import { grip } from '../../scene/poses';
import { turnTo } from '../../scene/streets';
import { grade } from '../pikeplace';
import { salmon } from './fish';
import type { Noise } from './noise';
import { Shape } from './shape';
import { skin } from './stock';

/** Puts somebody into the hall: who, along, height, across, which way, what they do. Tells which way they really face by now. */
export type Person = (i: number, a: number, y: number, w: number, yaw: number, doing: Doing, o?: { speed?: number; at?: number; job?: 'fish' | 'trade' | 'busk'; lamp?: number; look?: number }) => number;

// He throws from the end of the counter. She catches behind it, on the step from which the traders sell.
const FROM = { a: 0.89, w: 3.96, yaw: -1.88 }, TO = { a: -4.78, w: 5.78, yaw: 1.26 }, STEP = 0.51, FLY = 0.88;
/** Those who watch leave the middle open for whoever comes in from the street. */
const CROWD = [[2.5, 3.35], [1.95, 2.3], [1.15, 2.7], [2.95, 2.55], [-4.3, 2.95], [-5.05, 2.45], [-5.8, 3.1], [-6.35, 2.2]];
/** Across the crowd's end nobody strolls through the hall. */
export const EDGE = -7.1;

/** A sheet of paper that sags between two hands. */
function paper() {
  const b = new Shape();
  b.sweep(8, 4, 0xe9dcc0, (v, a) => [0.37 * (2 * v - 1), 0.17 * (2 * v - 1) ** 2 + 0.006 * Math.sin(a), 0.25 * Math.cos(a)]);
  return b.geo();
}

/** At the famous fish counter one salmon after the other flies over the ice while people are there to see it. */
export function flyingFish(hall: THREE.Group, noise?: Noise) {
  const fish = new THREE.Mesh(salmon(), skin(0.23)), sheet = new THREE.Mesh(paper(), skin(0.9)), eye = { x: 0, y: 0, z: 0 };
  fish.name = 'Flying salmon'; sheet.name = 'Paper'; fish.rotation.order = 'YXZ'; fish.visible = sheet.visible = false; hall.add(fish, sheet);
  let at = 0, seen = -99, round = 0, cue = 0, on = false;
  /** Between the hands of someone at this moment of a throw or a catch. */
  const hands = (p: typeof FROM, up: number, yaw: number, what: 'throw' | 'catch' | 'offer', k: number, to: THREE.Vector3) => {
    const [x, y, z] = grip(what, k), c = Math.cos(yaw), s = Math.sin(yaw);
    return to.set(p.a + c * x - s * z, grade(p.a) + up + y, p.w + s * x + c * z);
  };
  const start = hands(FROM, 0, FROM.yaw, 'throw', 0.5, new THREE.Vector3()), end = hands(TO, STEP, TO.yaw, 'catch', 0.5, new THREE.Vector3());
  /** With its head to the right of whoever faces this way. */
  const across = (yaw: number) => Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
  return {
    /** Once in every frame: nothing flies here when nobody has played since the last time. */
    rest() { if (!on) fish.visible = sheet.visible = false; on = false; },
    play(person: Person, x: number, z: number, t: number) {
      const d = Math.hypot(x + 2, z - 4.5);
      // Whoever comes along sees the first throw at once.
      if (t - seen > 6) { at = t + 4.2; cue = 0; }
      seen = t; on = true;
      if (t > at + FLY + 1.9) { round++; cue = 0; at = t + 4.7 + 2.6 * hash(round, 52) + (round % 5 ? 0 : 8); }
      const s = t - at, c = s - FLY, loud = clamp(1.05 - d / 30, 0, 1);
      for (const [when, what] of [[-2.7, 'order'], [-1.35, 'crew'], [FLY - 0.03, 'slap'], [FLY + 0.22, 'cheer']] as const) if (cue < 4 && s >= when && what === (['order', 'crew', 'slap', 'cheer'] as const)[cue]) { cue++; if (s < when + 0.5) noise?.[what](loud); }

      const picks = s > -4.6 && s < -3.7, offers = s >= -3.7 && s < -1.75, throws = s >= -1.75 && s < 1.1, k = clamp(0.5 + s / 2.2, 0, 1);
      const yaw = person(0, FROM.a, grade(FROM.a), FROM.w, offers ? -0.62 : throws ? FROM.yaw : s > 1.1 && s < 3 ? -0.9 : -2.4 + 0.3 * Math.sin(t * 0.3), offers ? 'offer' : throws ? 'throw' : picks ? 'sell' : Math.floor(t / 7) % 2 ? 'talk' : 'hip',
        { at: throws ? k : undefined, job: 'fish', lamp: 1, look: offers || throws ? 0 : undefined });
      const waits = s > -2.6 && c < 1.1, g = clamp(0.5 + c / 2.2, 0, 1);
      const back = person(12, TO.a, grade(TO.a) + STEP, TO.w, TO.yaw, waits ? 'catch' : 'sell', { at: waits ? g : undefined, job: 'fish', lamp: 1, look: waits ? 0 : undefined });

      // In his hands, through the air, in the paper, and down behind the counter.
      const down = clamp((c - 1.1) / 0.45, 0, 1);
      fish.visible = s > -3.45 && down < 1; sheet.visible = waits || (c > 0 && down < 1);
      if (sheet.visible) { hands(TO, STEP, back, 'catch', g, sheet.position); sheet.position.y -= 0.03 + 0.8 * down; sheet.rotation.set(0, -back, 0); }
      if (s < 0) {
        const lift = clamp((s + 3.45) / 0.45, 0, 1), turn = clamp((s + 1.95) / 0.35, 0, 1);
        hands(FROM, 0, yaw, offers ? 'offer' : 'throw', k, fish.position);
        if (offers) fish.position.lerp(hands(FROM, 0, yaw, 'throw', 0, new THREE.Vector3()), Math.max(1 - lift, turn));
        fish.rotation.set(0, across(yaw), -1.15 + 0.35 * turn);
      } else if (c < 0) {
        const f = s / FLY;
        fish.position.lerpVectors(start, end, f); fish.position.y += 2.5 * f * (1 - f);
        fish.rotation.set(0.42 * (1 - 2 * f) * Math.sin(Math.PI * f), across(FROM.yaw) + Math.PI * f, -0.8 - 0.35 * Math.sin(Math.PI * 2 * f));
      } else { fish.position.copy(sheet.position); fish.position.y += 0.07; fish.rotation.set(0, across(back), -0.8 + 0.5 * clamp(c * 3, 0, 1)); }
      Object.assign(eye, s > -3.7 && down < 0.5 ? { x: fish.position.x, z: fish.position.z } : Math.floor(t / 5) % 2 ? { x: FROM.a, z: FROM.w } : { x: TO.a, z: TO.w });

      for (const [i, [a, w]] of CROWD.entries()) {
        const films = i % 3 === 1 || i === 6, claps = c > 0.25 + 0.2 * hash(i, 3) && c < 2.3 + hash(i, 4);
        const doing: Doing = s > -3.4 && c < 1.6 && films ? 'snap' : claps && !films ? 'clap' : s < -4 && hash(i, round) > 0.55 ? 'talk' : (['clasp', 'folded', 'hip', 'standL', 'pockets'] as const)[(i + Math.floor(hash(i, 7) * 5)) % 5];
        const facing = Math.atan2(-2 - a, w - 4.9), toFish = Math.atan2(eye.x - a, w - eye.z);
        person(240 + i, a, grade(a), w, facing + 0.25 * turnTo(facing, toFish), doing, { lamp: 1, look: clamp(-0.75 * turnTo(facing, toFish), -0.9, 0.9) });
      }
    },
  };
}
