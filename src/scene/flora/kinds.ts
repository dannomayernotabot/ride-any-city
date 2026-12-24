import * as THREE from 'three';
import type { Region } from '../../shared/region';
import { TREE } from '../../shared/types';
import { type LookName, LOOKS, NAMES } from './grow';

/** What one plant looks like: which of LOOKS, how high and wide in metres, and its colour. */
export interface Dress { look: number; high: number; wide: number; tint: THREE.Color; moss: number }
const no = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<LookName, number>;
const colours = (l?: number[]) => l?.map((c) => new THREE.Color(c));
const GREEN = NAMES.map((n) => colours(LOOKS[n].tint)!), TURNED = NAMES.map((n) => colours(LOOKS[n].turned));

/**
 * How each surveyed species is drawn: the names are those of src/shared/species.ts. From small to large, each up to a height. The second list has colours of its own, summer and then autumn.
 */
type Way = [LookName, upTo?: number][];
const WAYS: Record<string, Way | [Way, number[], number[]?]> = {
  'douglas fir': [['youngFir', 15], ['slimFir', 25], ['tallFir', 35], ['oldFir']], conifer: [['youngFir', 13], ['cedar', 20], ['tallFir', 34], ['oldFir']], 'red cedar': [['cedar']], hemlock: [['hemlock']],
  pine: [['pine']], spruce: [[['youngFir', 18], ['slimFir']], [0x2c3b2f, 0x324236]], cedar: [[['cedar']], [0x34432f, 0x3a4a35]], cypress: [[['spire', 9], ['lawnCedar']], [0x2f3f22, 0x36472a]],
  'bigleaf maple': [['bigleaf']], maple: [['maple', 14], ['bigleaf']], 'red maple': [[['maple']], [0x3e5422, 0x384d1f], [0x6d3525, 0x7a3e29, 0x86502b]], 'japanese maple': [[['cherry']], [0x4a231c, 0x44501f], [0x5c2c21, 0x6b3524]],
  plane: [['plane']], cherry: [['cherry']], 'small blossom': [['cherry']], pear: [['upright']], oak: [['round', 12], ['bigleaf']], elm: [['round']], birch: [['airy']], ash: [['round']], linden: [['round']], hornbeam: [['upright']],
  sweetgum: [[['sweetgum']], [0x3e5422, 0x384d1f], [0x66342c, 0x7a3e29, 0x8a562c, 0x5a3334]], ginkgo: [[['airy']], [0x4b612c], [0xa88426, 0x9e7b22]], poplar: [['upright']], alder: [[['airy']], [0x3a5023, 0x415828], [0x465726, 0x525c28]],
  holly: [[['madrona', 99]], [0x22361b, 0x273c1f]], madrona: [['madrona']], willow: [[['airy']], [0x50632f, 0x586b35]], chestnut: [['bigleaf']], shrub: [[['shrub', 3], ['cherry']], [0x2e4321, 0x344a25, 0x283b1f]],
};
/** Broad trees with so slim a crown are young ones: up to which height, and its radius as a share of that. LOBED: species that have leaves with lobes. */
const YOUNG = [8.2, 0.33] as const, LOBED = new Set(['maple', 'red maple', 'bigleaf maple', 'plane', 'sweetgum', 'oak', 'broadleaf']);
const LEAFY = new Set<LookName>(['maple', 'plane', 'round', 'upright', 'airy', 'cherry', 'sweetgum', 'bigleaf']);
/** What stands by itself, not in a wood, keeps its lower boughs. */
const ALONE: Partial<Record<LookName, LookName>> = { slimFir: 'youngFir', cedar: 'lawnCedar' };
const EVER = new Set(['shrub', 'holly', 'madrona']);

const one = new THREE.Color();
/** Trees along one street were planted together: they are of one kind, and turn together. */
const grove = (x: number, z: number, k: number) => { const s = Math.sin(Math.floor(x / 95) * 127.1 + Math.floor(z / 95) * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
const pick = <T>(l: T[], q: number) => l[Math.floor(q * l.length) % l.length];

/** Where nobody has measured the trees: what is likely. */
function guess(kind: number, size: number, sort: number, turn: number, region: Region): [LookName, number, number?] | null {
  // Between the firs of the northwest it is bigleaf maples and alders that grow by themselves.
  if (kind === TREE.leaf && region.conifer > 0.3 && !region.europe) return [pick(['bigleaf', 'airy', 'bigleaf', 'maple', 'round', 'bigleaf', 'airy', 'cherry'], sort), 7.4 * size];
  if (kind === TREE.leaf) return [region.dry > 0.6 ? pick(['round', 'airy', 'cherry'], sort) : pick(['maple', 'round', 'round', 'upright', 'airy', 'plane', 'bigleaf', 'cherry'], sort), 7.4 * size];
  if (kind === TREE.fir) return [size < 1.05 ? 'youngFir' : pick(['slimFir', 'cedar', 'tallFir', 'hemlock', 'slimFir'], (turn * 97) % 1), 12 * size];
  if (kind === TREE.tall) return [pick(['tallFir', 'oldFir', 'cedar', 'hemlock', 'oldFir', 'slimFir'], (turn * 97) % 1), 12.6 * size];
  if (kind === TREE.pine) return ['pine', 10.5 * size];
  return null;
}
/** Fills in what a plant looks like. False: these plants have no model for it (palms, cypresses). species: its name, if it was surveyed; high and wide in metres then. */
export function dress(out: Dress, region: Region, kind: number, size: number, x: number, z: number, turn: number, species?: string, high = 0, wide = 0): boolean {
  const lone = (turn * 31) % 1 < 0.22, sort = lone ? (turn * 97) % 1 : grove(x, z, 1), fall = lone ? (turn * 53) % 1 : grove(x, z, 2);
  if (region.snow && kind === TREE.leaf && !(species && EVER.has(species))) return false;
  const way = species ? WAYS[species] : undefined;
  let name: LookName, own: number[] | undefined, late: number[] | undefined;
  if (way) {
    const list = (Array.isArray(way[0]) && Array.isArray(way[0][0]) ? way[0] : way) as Way;
    if (list !== way) [, own, late] = way as [Way, number[], number[]?];
    name = (list.find(([, to]) => !to || high <= to) ?? list[list.length - 1])[0];
    if (LEAFY.has(name) && high < YOUNG[0] && wide < high * YOUNG[1]) name = LOBED.has(species!) ? 'young' : 'slip';
    // A slim conifer has boughs all the way down, whatever its species. A pine that slim would be a pole with a tuft.
    else if (kind === TREE.cypress) name = high < 14 ? 'spire' : 'lawnCedar';
    else if (kind !== TREE.tall && high < 22) name = ALONE[name] ?? name;
  } else {
    const g = guess(kind, size, sort, turn, region);
    if (!g) return false;
    name = g[0]; if (!high) high = g[1];
  }
  const l = LOOKS[name], k = high / l.high;
  out.look = no[name]; out.high = high;
  // A crown was measured from above, where neighbours run into each other. So its width counts only within reason.
  out.wide = wide ? Math.min(1.5, Math.max(0.65, wide / l.wide / k)) * k * l.wide : l.wide * k * (0.88 + ((turn * 71) % 1) * 0.26);
  const yellow = fall < region.fall * (species ? 1.25 : 1) && !(species && EVER.has(species)), q = lone ? (turn * 100) % 1 : (sort * 41 + ((turn * 100) % 1) * 0.35) % 1;
  if (own) out.tint.set(pick(yellow && late ? late : own, q)); else out.tint.copy(pick((yellow && TURNED[out.look]) || GREEN[out.look], q));
  // The low sun is yellow itself, so leaves that are still green are a cool green, and turned ones not too bright.
  const dim = (0.86 + ((turn * 37) % 1) * 0.3) * (yellow ? 0.86 : 0.9); out.tint.r *= dim * (yellow ? 1 : 0.98); out.tint.g *= dim; out.tint.b *= dim * (yellow ? 1 : kind === TREE.leaf ? 1.9 : 1.6);
  // No two trees are of quite the same green.
  one.setRGB(0.94 + ((turn * 59) % 1) * 0.14, 1, 0.9 + ((turn * 83) % 1) * 0.2); out.tint.multiply(one);
  out.moss = (l.moss ?? 0.12) * (region.dry > 0.35 ? 0 : 0.5 + ((turn * 43) % 1) * 0.6);
  return true;
}
