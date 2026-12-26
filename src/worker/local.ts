// A street that somebody has measured. Comes only where there is one, so no other town has to load it.
import { nearby } from './survey';
import { clamp, type Origin, toLocal } from '../shared/geo';
import { SPECIES, type Species, speciesOf } from '../shared/species';
import { RISE, treeHeight } from '../shared/types';
import { ASPHALT, type Ground, type Mask, PAINT, type Surf } from './geom';
import { kindOf, setTree } from './grove';
import { clearBelow } from './spans';
import { type Line, type Props, spot, WHITE } from './streets';
import type { Walks } from './lots';
import { lengths, RAIL } from './ways';

/** Measured in the street frame: along from the first junction, then to the right. */
export interface StreetSurvey {
  lat: number; lon: number; look: number; length: number; edges: [number, number];
  ways: [string, number, number[], 'open'?][];
  /** Junctions with painted crossings, in metres along the street. */
  crossings?: number[];
  /** A yard with its own paths instead of paving up to the walls. */
  yard?: [number, number, number, number];
  /** In order along the line: transformer, then a service drop to a gable at this height. */
  poles?: [number, number, boolean, [number, number, number]?][];
  /** Facing across the street. The last flag means on a raised walk. */
  lamps?: [number, number, boolean?][];
  /** Position, degrees from the street and car seed. A negative seed leaves a bay empty. */
  cars?: [number, number, number, number][];
  bays?: { corner: [number, number]; depth: [number, number]; step: [number, number]; cars: number[] }[];
  grove?: { bounds: [number, number, number, number]; trees: [number, number, number, number, string][]; species: Record<string, Species> };
}
const streets = import.meta.glob<StreetSurvey[]>('../../cities/*/streets.ts', { import: 'default' });
/** Only squares touching a modelled street need the city's measurements. */
export function localStreets(origin: Origin, x0: number, z0: number, size: number, plain: number[][]) {
  const near = (x: number, z: number, a: number, b: number) => Math.max(x, a) > -100 && Math.min(x, a) < size + 100 && Math.max(z, b) > -100 && Math.min(z, b) < size + 100;
  if (!plain.some(([x, z, a, b]) => near(x - x0, z - z0, a - x0, b - z0))) return null;
  return Promise.all(nearby(streets, origin).map(load => load())).then(pages => pages.flat().flatMap((road) => {
    const [a, b] = toLocal(origin, road.lat, road.lon), x = a - x0, z = b - z0, angle = road.look * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
    const at = (u: number, v: number): [number, number] => [x + u * c - v * s, z + u * s + v * c];
    if (!near(x, z, ...at(road.length, 0))) return [];
    return [{ ...road, x, z, c, s, at }];
  }));
}
export type Measured = NonNullable<Awaited<ReturnType<typeof localStreets>>>[number];

/**
 * Streets that are known to have no sidewalk: x0, z0, x1, z1 from the corner of the tile. The guess above counts houses every few metres, from where the map happens to cut a street.
 * That depends on where the ride began, so a street with few houses had a sidewalk in one ride and none in the next.
 */
export function noWalk(lines: Line[], known: number[][]) {
  for (const [ax, az, bx, bz] of known) {
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    for (const l of lines) if (l.walk) {
      let on = 0, all = 0;
      for (let s = 1; s < l.len; s += 4, all++) { const q = spot(l, s), x = q.x - ax, z = q.z - az, u = x * ux + z * uz; if (u > -4 && u < len + 4 && Math.abs(x * uz - z * ux) < 4 && Math.abs(q.dx * ux + q.dz * uz) > 0.9) on++; }
      if (on > all / 2) l.walk = l.verge = 0;
    }
  }
}

/** The map can wander by a couple of metres. Project each piece onto the measured centre line,
 * keeping any continuation past the junction at its old width. */
export function align(lines: Line[], plans: Measured[]) {
  const out = lines.slice();
  for (const road of plans) {
    const { x, z, c, s, length, edges: [left, right] } = road, mid = (left + right) / 2;
    lines.forEach((l, i) => {
      if (l.rank < 2 || l.rank === RAIL) return;
      const { p } = l, along = (k: number) => (p[k] - x) * c + (p[k + 1] - z) * s;
      let first = -1, last = -1;
      for (let k = 0; k < p.length - 2; k += 2) {
        const a = along(k), b = along(k + 2);
        if (Math.min(a, b) >= length - .5 || Math.max(a, b) <= .5 || Math.abs(b - a) < .95 * (l.s[k / 2 + 1] - l.s[k / 2])) continue;
        if (Math.abs((p[k + 1] - z) * c - (p[k] - x) * s) > 4) continue;
        if (first < 0) first = k;
        last = k + 2;
      }
      if (first < 0) return;
      const piece = (p: number[]) => { const s = lengths(p); return { ...l, p, s, len: s.at(-1)!, cross: [] }; };
      if (first) out.push(piece(p.slice(0, first + 2)));
      if (last < p.length - 2) out.push(piece(p.slice(last)));
      const a = clamp(along(first), 0, length), b = clamp(along(last), 0, length);
      out[i] = { ...piece([...road.at(a, mid), ...road.at(b, mid)]), measured: road, half: (right - left) / 2, walk: 0, verge: 0, slabs: false, stone: false, pan: false };
    });
  }
  return out;
}

/** Angled spaces run from the street to the back of the pad, one step apart. */
export function park(road: Measured, g: Ground, x0: number, z0: number, floor: Surf, out: Props, walks: Walks) {
  const turn = Math.atan2(road.c, -road.s);
  function car([x, z]: number[], yaw: number, seed: number) {
    if (seed < 0 || x < 0 || z < 0 || x >= g.size || z >= g.size || walks.car(x, z, yaw)) return;
    const [y, pitch, lean] = g.stand(x, z, Math.sin(yaw), -Math.cos(yaw));
    out.cars.push(x + x0, y + RISE.road, z + z0, yaw, pitch, seed, lean);
  }
  for (const [u, v, angle, seed] of road.cars ?? []) car(road.at(u, v), turn + angle * Math.PI / 180, seed);
  for (const { corner: [u, v], depth: [a, b], step: [du, dv], cars } of road.bays ?? []) {
    const at = (i: number, t: number) => road.at(u + du * i + a * t, v + dv * i + b * t);
    const n = cars.length, yaw = turn + Math.atan2(b, a), [x, z] = at(0, 0), f = { x, z, dx: Math.sin(yaw), dz: -Math.cos(yaw) };
    g.drape(floor, [x, z, ...at(n, 0), ...at(n, 1), ...at(0, 1)], 0x626265, ASPHALT, RISE.road - .005, f);
    for (let i = 0; i <= n; i++) {
      const [ax, az] = at(i, .12), [bx, bz] = at(i, .97);
      if (!walks.stripe(ax, az, bx, bz)) g.drape(floor, [...at(i - .015, .12), ...at(i + .015, .12), ...at(i + .015, .97), ...at(i - .015, .97)], WHITE, PAINT, RISE.road + .008, f);
      if (i < n) car(at(i + .5, .5), yaw, cars[i]);
    }
  }
}

/** Use the same crossarms, lamp heads and sagging wires as the rest of the town. */
export function power(road: Measured, g: Ground, x0: number, z0: number, beyond: (x: number, z: number) => number, out: Props, poles: number[], wires: number[]) {
  const { at, c, s } = road, turn = Math.atan2(s, c);
  const here = (x: number, z: number) => x >= 0 && z >= 0 && x < g.size && z < g.size;
  const row = road.poles ?? [];
  for (const [i, [u, v, heavy, house]] of row.entries()) {
    const [x, z] = at(u, v);
    if (!here(x, z)) continue;
    const y = g.height(x, z);
    poles.push(x + x0, y, z + z0, turn + Math.PI / 2, heavy ? 0 : 1);
    if (house) {
      const [a, b, h] = house, [p, q] = at(a, b);
      wires.push(x + x0 - .17 * s, y + 6.4, z + z0 + .17 * c, p + x0, (here(p, q) ? g.height(p, q) : beyond(p, q)) + h, q + z0, 1);
    }
    if (!row[i + 1]) continue;
    // The first pole owns the span. Beyond this square use the measured height under the pole,
    // since extrapolating the last triangle of the ground can miss by several metres.
    const [a, b] = row[i + 1], [p, q] = at(a, b), end = here(p, q) ? g.height(p, q) : beyond(p, q);
    // The three pins on the wooden crossarm in scene/wires.ts, without the lower bundle.
    for (const offset of [-.82, .16, .82]) {
      const X = x0 - .13 * c - offset * s, Z = z0 - .13 * s + offset * c;
      wires.push(x + X, y + 9.66, z + Z, p + X, end + 9.66, q + Z, 1);
    }
  }
  for (const [u, v, raised] of road.lamps ?? []) {
    const [x, z] = at(u, v);
    if (!here(x, z)) continue;
    out.lamps.push(x + x0, g.height(x, z) + (raised ? RISE.walk : 0), z + z0, turn, 0);
    if (!row.some(([a, b]) => a === u && b === v)) out.posts.push(x + x0, z + z0, .17, 9);
  }
}

/** Replace the guesses after thinning, so a local survey changes no tree elsewhere in the square. */
export function plantLocal(plans: Measured[], g: Ground, mask: Mask, out: { trees: number[]; posts: number[] }, forms: number[], x0: number, z0: number) {
  for (const { grove, x, z, c, s, at } of plans) {
    if (!grove) continue;
    const [a, b, d, e] = grove.bounds, inside = (u: number, v: number) => u >= a && u <= d && v >= b && v <= e;
    // Remove the trunks from the collision list along with the crowns.
    clearBelow((p, q) => inside((p - x) * c + (q - z) * s, (q - z) * c - (p - x) * s) ? -Infinity : Infinity,
      { ...out, lamps: [], signals: [], forms }, x0, z0);
    for (const [u, v, h, r, name] of grove.trees) {
      if (!inside(u, v)) continue;
      const [px, pz] = at(u, v);
      if (px < 0 || pz < 0 || px >= g.size || pz >= g.size) continue;
      // In a mixed square -1 keeps the other trees in their usual shapes.
      if (!forms.length) for (let i = 0; i < out.trees.length; i += 6) forms.push(-1, treeHeight(out.trees[i + 4], out.trees[i + 3]), 0, 0);
      const k = speciesOf(grove.species[name]), t = { x: px, z: pz, h, r, s: k, trunk: h * SPECIES[k].trunk, known: true, pit: false };
      // These are trunk positions, even where a rough outline of a house covers one.
      setTree(t, kindOf(t, mask), px + x0, g.height(px, pz), pz + z0, out, forms);
    }
  }
}
