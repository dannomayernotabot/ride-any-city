import type { Region } from '../shared/region';
import type { Late, Mesh } from '../shared/types';
import type { House } from './buildings';
import { inWood, undergrowth } from './gardens';
import { Ground, type Mask, Surf, WOOD } from './geom';
import { reserved } from './grounds';
import { kerryView, plantTrue, shade, treesOf } from './grove';
import { again } from './pull';
import { reliefOf } from './relief';
import { clearBelow, type Spans } from './spans';
import type { Survey } from './survey';
import { clearCliffs } from './terrain';
import { canopy, woodFloor } from './woods';

// On a slow line the trees of a square can come later than everything else about it. The square is then built without them. This remembers what they need to know about it,
// and plants them once they are here, just where they would have stood. The square itself stays as it is, so it can happen before your eyes.

interface Bare {
  tx: number; ty: number; lod: number; x0: number; z0: number; size: number; seed: number; region: Region; mask: Mask; g: Ground; /** Where people play. */ fields: number[][][]; houses: House[]; /** How many numbers the plants of the gardens have: see TileData.yard. */ planted: number;
  onRoad: (x: number, z: number) => boolean; /** The bridges, where there are any. */ over: Spans['over'] | null; /** Sets things on land that was built above the ground: a list, and how many numbers each thing has. */ lift?: (list: number[], n: number) => void; /** How much of the ground is paved: see TileData.cover. */ cover?: Uint8Array;
}

/** Call it before the square is handed over, because its heights go with it. What it gives back waits for the trees and plants them. */
export function later(survey: Survey, { tx, ty, lod, x0, z0, size, seed, region, mask, g: old, fields, houses, planted, onRoad, over, lift, cover: seen }: Bare): () => Promise<Late> {
  const key = `${tx}/${ty}`, g = new Ground(old.n, size, old.h.slice()), cover = seen?.slice(), side = cover ? Math.sqrt(cover.length / 2) : 0;
  for (const [i, parts] of old.dry) g.dry.set(i, parts);
  const paved = cover ? (x: number, z: number) => x > 0 && z > 0 && x < size && z < size && cover[(Math.floor((z / size) * side) * side + Math.floor((x / size) * side)) * 2] > 150 : null;
  return async () => {
    const sheet = await again(() => survey.get('trees', tx, ty), 8).catch(() => null), meshes: Partial<Record<'woods' | 'walk', Mesh>> = {};
    if (!sheet) return { key, lod, meshes };
    const known = treesOf(sheet, size), trees: number[] = [], forms: number[] = [], posts: number[] = [], yard: number[] = [], walk = new Surf(), f32 = (a: number[]) => new Float32Array(a);
    shade(known, mask, size, lod ? 0.35 : 0.6, lod ? 0 : 2.5);
    for (const rings of fields) mask.fill(rings, WOOD, true);
    clearCliffs(g, mask);
    if (lod) meshes.woods = canopy(g, mask, region, tx, ty).mesh();
    else {
      meshes.woods = woodFloor(g, mask)?.mesh();
      plantTrue(known, g, mask, { trees, posts }, forms, x0, z0, walk, onRoad, reserved(fields));
      undergrowth(trees, 0, g, mask, region, x0, z0, seed, inWood(mask), paved, yard, planted);
      if (over) clearBelow(over, { trees, forms, lamps: [], signals: [], posts }, x0, z0);
      kerryView(tx, ty, g, x0, z0, trees, forms, posts, yard);
      lift?.(trees, 6); lift?.(yard, 8);
      meshes.walk = walk.mesh();
    }
    return { key, lod, meshes, grown: { trees: f32(trees), forms: f32(forms), posts: f32(posts), yard: f32(yard), relief: reliefOf(houses, mask, trees, x0, z0, size, forms) } };
  };
}
