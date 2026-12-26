import { characterOf } from './character';
import { type Street, streetOf } from './street';
import { clamp, smooth, tint } from './geo';

// What the map does not say: which side people drive on, what colour the walls tend to be, what grows there.

/** Everything is measured in metres to the east and to the south of one point, heights from the sea. See worker/terraces.ts. */
export interface Terraced {
  lat: number; lon: number;
  /** x, z and height of both ends, half the width, and what it is: 0 lawn, 1 meadow, 2 lawn that spans a street or a railway. */ strips: number[][];
  /** Streets below it, where the survey of the heights took the park for the ground: half the width, then x, z and true height of each bend. */ streets: number[][];
  /** Half the width, then x and z of each bend. */ paths: number[][];
  /** Empty bases and low walls to sit on: x, z, width, depth, height, turn in degrees. */ plinths: number[][];
}
export interface Region {
  /** Signs, lights, taxis and wires. */ street: Street;
  /** Where most museums and theatres are old and have columns. */ europe: boolean;
  cc: string; left: boolean; mph: boolean; yellow: boolean; /** Slabs and roof tiles rather than poured concrete and shingles. */ old: boolean;
  /** 0 is lush, 1 is desert. */ dry: number;
  /** Share of small houses with a pitched roof. */ gable: number;
  /** 0 where it is too cold for them. */ trees: number;
  /** Depth in metres on undisturbed ground in the winter scene. */ snow: number;
  /** Steep roofs and long views over mountain roads. */ alpine?: boolean;
  conifer: number; palm: number; snowline: number;
  /** The colour of the sea, and what it turns to over sand. */ sea: [number, number];
  /** Share of broadleaf trees that have begun to turn yellow. */ fall: number;
  walls: number[]; brick: number; bricks: number[]; roofs: number[];
  /** Share of the towers with a skin of glass; of those built of stone, how many have piers that run up the whole front, as in the 1920s. */ glass: number; piers: number;
  /** Share of blocks of flats that are from this century. */ modern: number;
  /** Small houses: the share with boards, with shingles, with brick. The others are plastered. */ homes: [number, number, number];
  /** Share of pitched roofs that slope to all four sides. */ hip: number;
  /** Share of town houses with a steep roof above the top floor. */ attic: number;
  /** Share of narrow old houses whose front rises above the roof, as along the canals of Amsterdam, and how many of those rise in steps. */ crest: number; steps: number;
  /** Share of narrow town houses of brick, with steps up to the door. */ rows: number;
  /** Share of fronts with balconies. */ balconies: number;
  /** Share of small houses with a porch. */ porch: number;
  /** Water tanks on the roofs and iron fire escapes, as in New York. */ tanks: boolean;
  /** Streets of setts or bricks: all where the houses stand closer to the middle of the street than the first number of metres, of the quiet ones up to the second number the given share; and their colour. */
  setts?: [number, number, number, number];
  /** Share of fronts with louvred shutters: town houses, small houses. */ shutters: [number, number]; /** How many of those are white or grey, as in Paris. */ pale: number;
  /** Share of plaster fronts that are really cut stone; of the public and large buildings, how many are of stone even where houses are of brick; and the colours of that stone, if it has its own. */ stone: number; stately: number; stones?: number[];
  /** Share of brick among the towers. */ tall: number;
  /** Share of plaster fronts without any mouldings; of flat fronts with a cornice. */ bare: number; cornices: number;
  /** East Asia: the share of low town houses with tiles or bare concrete, wide windows and air conditioners. Tall ones nearly always have them. 0 elsewhere. */ tiled: number;
  /** Where people build their own houses of hollow bricks, as in the favelas of Rio. */ raw: boolean;
  /** Share of narrow town houses with a bay window, and of those with a garage under it, as in San Francisco. */ bays: number; garages: number;
  /** Share of brick row houses with steps up to the door; of small houses with a chimney of brick. */ stoops: number; chimneys: number;
  /** How strong the colours of walls may be: a saturation. */ bold: number;
  /** Where streets and squares are of brick although the rest of the town is not: lat, lon, metres around it, and the largest rank of street that still is. */ bricked?: [number, number, number, number][];
  /** Parks built of concrete blocks: lat, lon, metres around it, and which way they are turned. */ blocks?: [number, number, number, number][];
  /** Parks on land that was built. */ terraces?: Terraced[];
  /** Street lamps that are not orange: the colour of their light and of that from shop windows, and where orange lamps stand all the same, lat, lon, metres around it. */ lamps?: { hue: [number, number, number]; shops: [number, number, number]; warm: [number, number, number][] };
  /** Share of the streets that are of concrete slabs. */ slabs: number; /** Beaches of stones rather than sand. */ pebbles: boolean;
}

const list = (s: string) => s.split(' ');
const LEFT = list('gb ie jp au nz in pk bd lk np bt th my sg id bn tl hk mo za na bw zw zm mw mz tz ke ug ls sz mu sc cy mt jm bb tt bs ag dm gd kn lc vc gy sr fj pg sb to ws ki nr tv im je gg vi vg ai ky bm tc ms fk sh ck nu tk nf');
const MED = list('es pt it gr mt cy hr al me si tr il lb fr mc va sm ad');
const NORTH = list('gb ie nl be de dk se no fi is pl cz sk at ch lu ee lv lt hu ro bg rs ba mk ua by ru');
const ASIA = list('jp kr cn tw hk mo sg my th vn id ph mm kh la');
const YELLOW = list('us ca mx br ar cl co pe ec ve uy py bo cr pa gt hn sv ni do pr vi gu');
const MILES = list('us gb lr mm pr vi gu as mp bs bz ag dm gd kn ky lc vc vg ms tc ai fk sh im je gg');

const GRANITE = 0x7a7772, BASALT = 0x5d5c5f;
const SETTS: Record<string, Region['setts']> = {
  it: [6.5, 0, 0, BASALT], pt: [7, 10, 0.7, 0x827d74], es: [4.5, 0, 0, 0x8d877c], fr: [4.6, 0, 0, GRANITE], be: [6.5, 11, 0.5, 0x72706d], nl: [7, 40, 0.88, 0x86604f], lu: [5.5, 0, 0, GRANITE],
  de: [6, 13, 0.35, GRANITE], at: [5.2, 0, 0, GRANITE], ch: [5, 0, 0, GRANITE], cz: [8, 12, 0.6, GRANITE], sk: [6.5, 9, 0.4, GRANITE], pl: [6.5, 12, 0.35, GRANITE], hu: [5.5, 0, 0, GRANITE], dk: [5.5, 9, 0.25, 0x7f7a76], se: [5.5, 0, 0, 0x7f7a76], fi: [6, 12, 0.35, 0x7f7672],
  no: [5, 0, 0, GRANITE], ee: [6.5, 0, 0, GRANITE], lv: [7, 11, 0.4, GRANITE], lt: [6.5, 0, 0, GRANITE], si: [5, 0, 0, GRANITE], hr: [5, 0, 0, 0x9a958a], ba: [5, 0, 0, GRANITE], me: [4.5, 0, 0, 0x9a958a], mk: [5, 0, 0, GRANITE], rs: [5, 0, 0, GRANITE], ro: [5.5, 0, 0, GRANITE], bg: [5.5, 8, 0.4, GRANITE],
  gr: [4.2, 0, 0, 0x8f8a80], mt: [4.2, 0, 0, 0x9a958a], ua: [6, 11, 0.3, BASALT], tr: [5, 8, 0.4, 0x74716e], gb: [3.4, 0, 0, 0x62605f], ie: [3.4, 0, 0, 0x62605f], je: [3.4, 0, 0, GRANITE],
};

/** Louvred shutters belong to the south of Europe and to what it once ruled: the share of town houses and of small houses with them. */
const SHUTTERS: Record<string, [number, number]> = { it: [0.6, 0.7], fr: [0.4, 0.75], mc: [0.6, 0.6], va: [0.4, 0.4], sm: [0.6, 0.7], ad: [0.3, 0.5], es: [0.14, 0.2], pt: [0.2, 0.2], gr: [0.4, 0.5], cy: [0.3, 0.4], mt: [0.3, 0.3], hr: [0.5, 0.55], si: [0.25, 0.4], me: [0.5, 0.5], al: [0.3, 0.3], lb: [0.4, 0.4], eg: [0.4, 0.2], tn: [0.4, 0.3], dz: [0.4, 0.3], ma: [0.12, 0.1], cu: [0.45, 0.4], ch: [0.45, 0.55], at: [0.22, 0.35], lu: [0.2, 0.3], be: [0.05, 0.08], nl: [0.03, 0.08], de: [0.03, 0.1], hu: [0.06, 0.1], ro: [0.08, 0.1], vn: [0.35, 0.2], mq: [0.5, 0.5], gp: [0.5, 0.5], re: [0.4, 0.4], sn: [0.2, 0.2], mu: [0.3, 0.3] };
const RAW = list('br co ve pe bo ec mx gt hn sv ni do ht pa py eg in bd pk np lk ng gh ke tz ug et sn cm ci cd ao mz mg id ph');
const BRICKS = [0x8d4a38, 0x9c5843, 0x7d4636, 0xa46a50, 0x85503f, 0xb08a6c, 0x6e4438];
const LOOK = {
  na: { walls: [0xd9d2c3, 0xb9b4a8, 0x8e979c, 0xc8bda6, 0xe6e1d6, 0x9aa79c, 0x7d8a99, 0xcfc4b8, 0xa8543f, 0x6f7f74], brick: 0.5, roofs: [0x4a4a4d, 0x5b524b, 0x3f4549, 0x6a5a4e] },
  med: { walls: [0xead9b5, 0xe3c48f, 0xf1e6cf, 0xd9a878, 0xe8cdb0, 0xf3ecdd, 0xd8b48a, 0xe0a58a], brick: 0.06, roofs: [0xb5653f, 0xa95a3a, 0xc07a50, 0x9c5a40] },
  paris: { walls: [0xe6dcc6, 0xdccfb4, 0xeee6d4, 0xd6c9ae, 0xe2d7c0, 0xcfc3aa], brick: 0.05, roofs: [0x69727b, 0x5b646d, 0x77808a] },
  north: { walls: [0xe9e4d8, 0xd8cdb8, 0xc9d0d2, 0xe8d9b0, 0xb9c4c0, 0xf0ece2, 0xd9b9a0], brick: 0.5, roofs: [0x8a4a38, 0x4c4a4c, 0x9b5540, 0x5a5552] },
  asia: { walls: [0xe6e4de, 0xcfcac0, 0xb8b9b8, 0xd9cfc0, 0xefece6, 0xa9a49a, 0xc4bbb0], brick: 0.12, roofs: [0x4d5358, 0x5c5f63, 0x6b5c52, 0x3f4a55] },
  warm: { walls: [0xf0e2c4, 0xe7b98a, 0xd98f6a, 0x9fc0b8, 0xe9d27f, 0xf4efe4, 0xc98a86, 0x8fb0c9], brick: 0.18, roofs: [0xa8603f, 0x8f8a82, 0xb27350, 0x7a7670] },
};

/** Lakes are blue, and rivers and ponds carry mud. A basin shows its bottom. */
export const LAKE = 0x2d5470, RIVER = 0x62694f, BASIN = 0x6a9a9c;

export const inSteamboat = (lat: number, lon: number) => lat > 40.38 && lat < 40.55 && lon > -106.92 && lon < -106.71;

declare const __CITY_DATA__: { slug: string; snow?: number[] }[];
const skiTowns = typeof __CITY_DATA__ === 'undefined' ? [] : __CITY_DATA__;
export function skiTown(lat: number, lon: number) {
  // Include the village beside the ski area, where the ride usually starts.
  return skiTowns.find(({ snow: a }) => a && lat > a[0] - .02 && lat < a[2] + .02 && lon > a[1] - .02 && lon < a[3] + .02)?.slug;
}

export function regionFor(lat: number, lon: number, code = ''): Region {
  const cc = code.toLowerCase() || (lat > 24 && lat < 60 && lon > -140 && lon < -60 ? 'us' : '');
  const a = Math.abs(lat), american = cc === 'us' || cc === 'ca';
  const desert = (lat > 14 && lat < 34 && lon > -17 && lon < 75)
    || (lat > 30 && lat < 40 && lon > -120 && lon < -103)
    || (lat < -20 && lat > -31 && lon > -72 && lon < -68);
  const look = cc === 'fr' && lat > 45 ? LOOK.paris : american || cc === 'au' || cc === 'nz' ? LOOK.na
    : MED.includes(cc) ? LOOK.med : NORTH.includes(cc) ? LOOK.north : ASIA.includes(cc) ? LOOK.asia
    : a > 42 ? LOOK.north : LOOK.warm;
  // Around the tropics the sea is turquoise, and the Mediterranean is a deep blue.
  const warm = 1 - smooth(23, 34, a);
  const york = lat > 40.45 && lat < 41 && lon > -74.35 && lon < -73.6, east = american && lon > -80 && lat > 38 && lat < 46;
  return {
    cc, snow: skiTown(lat, lon) ? .52 : 0, ...look, bricks: BRICKS,
    glass: look === LOOK.na ? 0.45 : look === LOOK.asia ? 0.45 : 0.35, piers: american ? 0.45 : look === LOOK.asia ? 0.03 : 0.12, modern: look === LOOK.med || look === LOOK.paris ? 0.12 : 0.3,
    homes: american ? [0.5, 0.15, 0.2] : look === LOOK.north ? [0.05, 0, 0.5] : look === LOOK.na ? [0.3, 0, 0.45] : [0, 0, 0.12],
    hip: look === LOOK.med ? 0.7 : american ? 0.35 : look === LOOK.asia ? 0.5 : 0.4, attic: look === LOOK.paris ? 0.8 : look === LOOK.north ? 0.6 : look === LOOK.med ? 0.4 : 0,
    crest: cc === 'nl' ? 0.5 : cc === 'be' ? 0.35 : cc === 'ee' || (cc === 'de' && lat > 53) ? 0.15 : 0, steps: cc === 'nl' ? 0.22 : cc === 'be' ? 0.75 : 0.5,
    europe: look === LOOK.paris || look === LOOK.med || look === LOOK.north,
    left: LEFT.includes(cc),
    mph: MILES.includes(cc),
    yellow: YELLOW.includes(cc),
    old: !american && cc !== 'au' && cc !== 'nz',
    dry: desert ? 0.85 : clamp((36 - a) / 40, 0, 0.3),
    gable: a > 35 || american || ['jp', 'au', 'nz'].includes(cc) ? 0.88 : 0.35,
    trees: lat > 71.5 || lat < -56 ? 0 : 1,
    fall: a > 31 && !desert ? (a > 38 ? 0.26 : 0.14) : 0,
    conifer: a > 58 ? 0.75 : a > 44 ? (lon < -115 ? 0.42 : lat > 47.5 && lat < 56 && lon > -11 && lon < 12 ? 0.06 : 0.2) : 0.06,
    palm: a < 24 || (a < 35 && (desert || lon < -115)) ? 0.4 : 0,
    sea: [tint(MED.includes(cc) ? 0x23597c : 0x3b5a56, 0x177a8c, warm), tint(0x62928c, 0x5cc4b8, warm)],
    porch: american ? 0.65 : cc === 'au' || cc === 'nz' ? 0.5 : 0,
    balconies: cc === 'fr' ? 0.85 : look === LOOK.med ? 0.6 : look === LOOK.warm ? 0.4 : look === LOOK.asia ? 0.3 : look === LOOK.north ? 0.12 : 0,
    tanks: york, rows: york ? 0.82 : east ? 0.5 : look === LOOK.north ? 0.25 : 0.04,
    setts: SETTS[cc], slabs: american ? 0.06 : 0, pebbles: false,
    snowline: a < 25 ? 5000 : a < 48 ? 5000 - (a - 25) * 144 : Math.max(400, 1690 - (a - 48) * 80),
    shutters: american ? [0.02, east ? 0.25 : 0.05] : SHUTTERS[cc] ?? [0, 0.02], pale: look === LOOK.paris ? 0.85 : 0.15,
    stone: look === LOOK.paris ? 0.8 : look === LOOK.na ? 0.35 : look === LOOK.asia ? 0 : 0.12, stately: cc === 'gb' || cc === 'ie' ? 0.6 : american || look === LOOK.north ? 0.35 : 0,
    tall: look === LOOK.warm ? 0.3 : 0.12, bare: look === LOOK.paris ? 0.06 : look === LOOK.med ? 0.2 : look === LOOK.north ? 0.18 : look === LOOK.na ? 0.35 : look === LOOK.warm ? 0.55 : 0.9, cornices: american ? 0.92 : look === LOOK.na ? 0.6 : look === LOOK.asia ? 0.1 : look === LOOK.warm ? 0.3 : 0.88,
    tiled: ['jp', 'kr', 'cn', 'tw', 'hk', 'mo'].includes(cc) ? 0.85 : look === LOOK.asia ? 0.3 : 0, raw: RAW.includes(cc),
    bays: cc === 'gb' || cc === 'ie' ? 0.3 : 0, garages: 0, stoops: american || cc === 'gb' || cc === 'ie' ? 0.72 : 0, chimneys: american ? 0.55 : look === LOOK.north || look === LOOK.paris ? 0.6 : look === LOOK.med ? 0.4 : look === LOOK.na ? 0.35 : 0,
    bold: look === LOOK.warm ? 0.46 : 0.38,
    ...characterOf(lat, lon),
    ...(inSteamboat(lat, lon) ? { alpine: true, snow: 0.52, conifer: 0.64, fall: 0, snowline: 3650,
      homes: [0.78, 0.1, 0.06] as [number, number, number], brick: 0.73, gable: 0.98, hip: 0.13, porch: 0.92, chimneys: 0.72,
      walls: [0x935a38, 0x8e3a28, 0x624639, 0x806151, 0x887455, 0xe7d8b7, 0x967153, 0x704838, 0x62493d, 0x737a6b],
      roofs: [0x454649, 0x56544d, 0x344342, 0x7e3024, 0x475049] } : {}),
    street: streetOf(lat, lon, cc),
  };
}
