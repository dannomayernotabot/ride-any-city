import type { Region } from '../shared/region';
import type { Late } from '../shared/types';
import type { House } from './buildings';
import { inWood, undergrowth } from './gardens';
import { type Ground, type Mask, Surf, WOOD } from './geom';
import { cutBack, kerryView, plantTrue, shade, treesOf } from './grove';
import type { Near } from './outside';
import { again } from './pull';
import { reliefOf } from './relief';
import { clearBelow, type Spans } from './spans';
import type { Sheet, Survey } from './survey';
import { clearCliffs } from './terrain';
import { canopy, woodFloor } from './woods';

// On a slow line the trees of a square can come later than everything else about it. The square is then built without them. This remembers what they need to know about it,
// and plants them once they are here, just where they would have stood. The square itself stays as it is, so it can happen before your eyes.

export interface Bare {
  cut?: typeof import('./cut') | null;
  aisle?: (x: number, z: number) => boolean;
  local?: (out: { trees: number[]; posts: number[] }, forms: number[]) => void;
  locks?: ReturnType<typeof import('./locks').locksAt>;
  tx: number; ty: number; lod: number; x0: number; z0: number; size: number; seed: number; region: Region; mask: Mask; g: Ground; /** Fields and paved squares. */ open: number[][][]; /** Shop fronts that no bough may grow into: x and z of both ends. */ fronts?: number[][]; avoid?: Near; houses: House[]; /** How many numbers the plants of the gardens have: see TileData.yard. */ planted: number;
  playing: (x: number, z: number) => boolean; paved: ((x: number, z: number) => boolean) | null;
  onRoad: (x: number, z: number) => boolean; /** The bridges, where there are any. */ over: Spans['over'] | null; /** Sets things on land that was built above the ground: a list, and how many numbers each thing has. */ lift?: (list: number[], n: number) => void;
}

/** The same last step whether the survey came with the map or after it. Only the new posts and plants can be culled here. */
export function grow(sheet: Sheet, { tx, ty, lod, locks, cut, local, aisle, x0, z0, size, seed, region, mask, g, open, fronts, avoid, planted, onRoad, playing, paved, over, lift }: Bare, walk: Surf & { raised?: unknown }) {
  const known = treesOf(sheet, size), trees: number[] = [], forms: number[] = [], posts: number[] = [], yard: number[] = [];
  for (const [ax, az, bx, bz] of fronts ?? []) cutBack(known, ax, az, bx, bz);
  shade(known, mask, size, lod ? 0.35 : 0.6, lod ? 0 : 2.5);
  for (const rings of open) mask.fill(rings, WOOD, true);
  clearCliffs(g, mask);
  locks?.mow(mask);
  const woods = lod ? canopy(g, mask, region, tx, ty) : woodFloor(g, mask, region.alpine ? 2 : 4);
  if (!lod) {
    // A tree pit dresses the pavement. It must not add a step to the riding surface.
    const raised = walk.raised;
    walk.raised = undefined;
    plantTrue(cut?.clearWalks(known, tx, ty, g, mask) ?? known, g, mask, { trees, posts }, forms, x0, z0, walk, onRoad, playing, avoid, paved, aisle);
    walk.raised = raised;
    // Trunks measured in the street take precedence over crowns seen from above.
    local?.({ trees, posts }, forms);
    undergrowth(trees, 0, g, mask, region, x0, z0, seed, inWood(mask), (x, z) => !!paved?.(x, z) || !!avoid?.hit(x, z, .4), yard, planted);
    if (over) clearBelow(over, { trees, forms, lamps: [], signals: [], posts }, x0, z0);
    kerryView(tx, ty, g, x0, z0, trees, forms, posts, yard);
    locks?.clear(x0, z0, trees, forms, posts, yard);
    lift?.(trees, 6); lift?.(yard, 8);
  }
  return { woods, trees, forms, posts, yard };
}

export function later(survey: Survey, bare: Bare): () => Promise<Late> {
  const { tx, ty, lod, x0, z0, size, mask, houses } = bare, key = `${tx}/${ty}`;
  return async () => {
    const sheet = await again(() => survey.get('trees', tx, ty), 8).catch(() => null);
    if (!sheet) return { key, lod, meshes: {} };
    const walk = new Surf(), { woods, trees, forms, posts, yard } = grow(sheet, bare, walk), f32 = (a: number[]) => new Float32Array(a);
    return { key, lod, meshes: { woods: woods?.mesh(size), walk: walk.mesh(size) }, grown: { trees: f32(trees), forms: f32(forms), posts: f32(posts), yard: f32(yard), relief: reliefOf(houses, mask, trees, x0, z0, size, forms) } };
  };
}
