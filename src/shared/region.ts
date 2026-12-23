import { clamp } from './geo';

// What the map does not say: which side people drive on, what colour the walls tend to be, what grows there.

export interface Region {
  cc: string; left: boolean; mph: boolean; yellow: boolean; /** Slabs and roof tiles rather than poured concrete and shingles. */ old: boolean;
  /** 0 is lush, 1 is desert. */ dry: number;
  /** Share of small houses with a pitched roof. */ gable: number;
  /** 0 where it is too cold for them. */ trees: number;
  conifer: number; palm: number; snowline: number;
  walls: number[]; brick: number; roofs: number[];
}

const list = (s: string) => s.split(' ');
const LEFT = list('gb ie jp au nz in pk bd lk np bt th my sg id bn tl hk mo za na bw zw zm mw mz tz ke ug ls sz mu sc cy mt jm bb tt bs ag dm gd kn lc vc gy sr fj pg sb to ws ki nr tv im je gg vi vg ai ky bm tc ms fk sh ck nu tk nf');
const MED = list('es pt it gr mt cy hr al me si tr il lb fr mc va sm ad');
const NORTH = list('gb ie nl be de dk se no fi is pl cz sk at ch lu ee lv lt hu ro bg rs ba mk ua by ru');
const ASIA = list('jp kr cn tw hk mo sg my th vn id ph mm kh la');
const YELLOW = list('us ca mx br ar cl co pe ec ve uy py bo cr pa gt hn sv ni do pr vi gu');
const MILES = list('us gb lr mm pr vi gu as mp bs bz ag dm gd kn ky lc vc vg ms tc ai fk sh im je gg');

const LOOK = {
  na: { walls: [0xd9d2c3, 0xb9b4a8, 0x8e979c, 0xc8bda6, 0xe6e1d6, 0x9aa79c, 0x7d8a99, 0xcfc4b8, 0xa8543f, 0x6f7f74], brick: 0.5, roofs: [0x4a4a4d, 0x5b524b, 0x3f4549, 0x6a5a4e] },
  med: { walls: [0xead9b5, 0xe3c48f, 0xf1e6cf, 0xd9a878, 0xe8cdb0, 0xf3ecdd, 0xd8b48a, 0xe0a58a], brick: 0.06, roofs: [0xb5653f, 0xa95a3a, 0xc07a50, 0x9c5a40] },
  north: { walls: [0xe9e4d8, 0xd8cdb8, 0xc9d0d2, 0xe8d9b0, 0xb9c4c0, 0xf0ece2, 0xd9b9a0], brick: 0.5, roofs: [0x8a4a38, 0x4c4a4c, 0x9b5540, 0x5a5552] },
  asia: { walls: [0xe6e4de, 0xcfcac0, 0xb8b9b8, 0xd9cfc0, 0xefece6, 0xa9a49a, 0xc4bbb0], brick: 0.12, roofs: [0x4d5358, 0x5c5f63, 0x6b5c52, 0x3f4a55] },
  warm: { walls: [0xf0e2c4, 0xe7b98a, 0xd98f6a, 0x9fc0b8, 0xe9d27f, 0xf4efe4, 0xc98a86, 0x8fb0c9], brick: 0.18, roofs: [0xa8603f, 0x8f8a82, 0xb27350, 0x7a7670] },
};

export function regionFor(lat: number, lon: number, code = ''): Region {
  const cc = code.toLowerCase() || (lat > 24 && lat < 60 && lon > -140 && lon < -60 ? 'us' : '');
  const a = Math.abs(lat), american = cc === 'us' || cc === 'ca';
  const desert = (lat > 14 && lat < 34 && lon > -17 && lon < 75)
    || (lat > 30 && lat < 40 && lon > -120 && lon < -103)
    || (lat < -20 && lat > -31 && lon > -72 && lon < -68);
  const look = american || cc === 'au' || cc === 'nz' ? LOOK.na
    : MED.includes(cc) ? LOOK.med : NORTH.includes(cc) ? LOOK.north : ASIA.includes(cc) ? LOOK.asia
    : a > 42 ? LOOK.north : LOOK.warm;
  return {
    cc, ...look,
    left: LEFT.includes(cc),
    mph: MILES.includes(cc),
    yellow: YELLOW.includes(cc),
    old: !american && cc !== 'au' && cc !== 'nz',
    dry: desert ? 0.85 : clamp((36 - a) / 40, 0, 0.3),
    gable: a > 35 || american || ['jp', 'au', 'nz'].includes(cc) ? 0.88 : 0.35,
    trees: lat > 71.5 || lat < -56 ? 0 : 1,
    conifer: a > 58 ? 0.75 : a > 44 ? (lon < -115 ? 0.42 : 0.2) : 0.06,
    palm: a < 24 || (a < 35 && (desert || lon < -115)) ? 0.4 : 0,
    snowline: a < 25 ? 5000 : a < 48 ? 5000 - (a - 25) * 144 : Math.max(400, 1690 - (a - 48) * 80),
  };
}
