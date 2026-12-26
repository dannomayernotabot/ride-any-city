import type { Corner, StreetSign } from './types';

// What stands and drives in the streets of a country and no map says: how street names and traffic lights look,
// how shops hang their signs, what colour the taxis have, and whether wires run over the road. Written from general knowledge.

/** A sign with the name of a street. on: a blade on a post at the corner, a plate on the wall of the corner house, or a low board on two legs. */
export interface Plate { on: 'blade' | 'wall' | 'legs'; back: string; ink: string; /** With a green border, as in Paris. */ framed?: boolean; /** Its second end is a point, as in Korea. */ point?: boolean; /** Letters with serifs, cut in stone. */ cut?: boolean }
/** where the second colour goes: on the doors, on the roof, or in a stripe along the side. */
export interface Taxi { body: number; two?: number; where?: 'doors' | 'roof' | 'stripe'; /** Upright, as in London and Tokyo. */ tall?: boolean }
/** Shares of the shops with each kind of sign that stands out from the wall. */
export interface Hung { /** Upright, over several floors. */ up: number; /** Small panels, one above the other, one for each shop in the house. */ stack: number; /** Wide ones that reach out over the road. */ over: number; /** Flat ones on the upper floors. */ flat: number; /** Little ones above the door. */ small: number }
export interface Street {
  plate: Plate;
  /** arm: beyond the crossing, over the road. bar: the same, but the three lights lie side by side. post: beside the stop line. */
  light: 'arm' | 'bar' | 'post'; /** The case around the lights, and the post. */ box: number; post: number;
  hung: Hung; /** Share of the high fronts with screens where a city goes out at night. */ screens: number;
  /** Which taxis there are, and how many of the moving cars they are where most is going on. */ taxis: Taxi[]; taxi: number;
  /** Share of the quiet streets with wires on poles. town: also where houses stand wall to wall. wood: poles of wood, else of concrete. */
  poles: { share: number; town: boolean; wood: boolean };
  /** Share of the cafés and restaurants with tables outside. */ terrace: number; /** How many bikes stand along the kerbs: 1 is Amsterdam. */ bikes: number;
}

const list = (s: string) => s.split(' ');
const blade = (back: string, ink = '#ffffff'): Plate => ({ on: 'blade', back, ink }), wall = (back: string, ink = '#ffffff'): Plate => ({ on: 'wall', back, ink });
const BLUE = '#17458f', GREEN = '#0c5a3c', WHITE = '#f3f2ec', BLACK = '#16181a';
const PLATES: [string, Plate][] = [
  ['us ca cr pa gt hn sv ni do pr tw sg my ph za ke ng gh', blade(GREEN)],
  ['fr mc ma tn dz sn', { ...wall('#123f8c'), framed: true }],
  ['gb gg je im', wall(WHITE, BLACK)], ['hk mo', { ...wall(WHITE, BLACK), on: 'legs' }],
  ['de', blade(BLUE)], ['no se fi dk is ee lv lt', wall(BLUE)], ['nl be lu ch at gr cy ro bg rs hr si ba mk al me ua by ru ge am kz il jo lb', wall(BLUE)],
  ['pl', wall(BLUE)], ['cz sk tr', wall('#a5222a')], ['hu', wall(WHITE, BLACK)], ['ie', wall('#1d3f70')],
  ['it sm va mt', { ...wall('#e9e6dc', '#26241f'), cut: true }], ['es pt ad', wall(WHITE, '#1c3f86')],
  ['jp th vn id kh la mm lk', blade('#1b55a8')], ['kr', { ...blade('#1a4f9c'), point: true }], ['cn', blade('#1c5fae')],
  ['in pk bd np', { ...blade('#14663f'), on: 'legs' }], ['br', blade('#173e86')], ['ar uy', blade(BLACK)], ['cl pe bo ec co ve py mx cu', blade('#1b5a3e')],
  ['au', blade('#1d3f6e')], ['nz', blade('#1a4c94')], ['ae qa sa om kw bh eg', blade('#205f9e')],
];
const NONE: Hung = { up: 0, stack: 0, over: 0, flat: 0, small: 0.12 }, OLD: Hung = { up: 0, stack: 0, over: 0, flat: 0, small: 0.4 };
const HUNG: [string, Hung][] = [
  ['jp', { up: 0.5, stack: 0.7, over: 0, flat: 0.3, small: 0.2 }], ['hk mo', { up: 0.5, stack: 0.15, over: 0.55, flat: 0.25, small: 0.1 }],
  ['kr', { up: 0.45, stack: 0.5, over: 0, flat: 0.8, small: 0.3 }], ['tw', { up: 0.75, stack: 0.3, over: 0.1, flat: 0.45, small: 0.1 }],
  ['cn', { up: 0.25, stack: 0.05, over: 0, flat: 0.45, small: 0.1 }], ['th vn ph id my kh la mm', { up: 0.3, stack: 0.15, over: 0.04, flat: 0.45, small: 0.2 }],
  ['in pk bd np lk', { up: 0.06, stack: 0.05, over: 0, flat: 0.55, small: 0.1 }], ['sg', { up: 0.15, stack: 0, over: 0, flat: 0.2, small: 0.2 }],
  ['gb ie fr de at ch nl be lu dk se no fi is cz sk pl hu it es pt gr mt hr si ro bg rs ee lv lt', OLD],
];
const plain = (body: number): Taxi => ({ body }), roofed = (body: number, two: number): Taxi => ({ body, two, where: 'roof' });
const YELLOW = 0xe8a90c, WHITES = 0xe6e5e0, INK = 0x0e0f11, IVORY = 0xe0d3ad;
const TAXIS: [string, Taxi[], number][] = [
  ['us', [plain(YELLOW), plain(WHITES)], 0.07], ['ca', [plain(0xd8842a), plain(YELLOW), plain(WHITES)], 0.08], ['gb', [{ body: INK, tall: true }], 0.14], ['de', [plain(IVORY)], 0.13],
  ['fr be nl lu dk no fi is', [plain(INK), plain(0x3a3d41), plain(WHITES)], 0.1], ['at ch cz sk ie se lv ee', [plain(YELLOW), plain(INK), plain(WHITES)], 0.1], ['pl si hr', [plain(WHITES), plain(0x6d7276)], 0.1],
  ['es ad', [{ body: WHITES, two: 0xa8261f, where: 'stripe' }], 0.15], ['pt', [roofed(INK, 0x3f8f6b), plain(IVORY)], 0.15], ['it sm va', [plain(WHITES)], 0.13], ['gr tr hu bg ro ru ua by co ve ec rs am ge', [plain(YELLOW)], 0.18],
  ['jp', [{ body: 0x141b38, tall: true }, { body: 0x141b38, tall: true }, plain(INK), roofed(0xd9852a, WHITES)], 0.24], ['kr', [plain(0xcf7a24), plain(0xb9bcbc), plain(WHITES)], 0.24], ['tw', [plain(YELLOW)], 0.3],
  ['hk mo', [roofed(0xb01f1c, 0xc9ccca)], 0.34], ['cn', [{ body: 0x2c7f94, two: 0xd9b24a, where: 'stripe' }, { body: 0x9c2a22, two: 0xd9b24a, where: 'stripe' }], 0.2], ['sg', [plain(0x1f4fa0), plain(YELLOW)], 0.2],
  ['th', [roofed(0x2f8a45, YELLOW), plain(0xd4508c), plain(0xd9742a)], 0.28], ['in bd pk', [roofed(INK, YELLOW), plain(WHITES)], 0.24], ['vn ph id my kh', [plain(WHITES), plain(0x2f8a5a), plain(0x2f7fb0)], 0.15],
  ['br', [plain(WHITES)], 0.13], ['ar cl uy', [roofed(INK, YELLOW)], 0.28], ['mx', [roofed(WHITES, 0xc4327c)], 0.2], ['pe bo', [plain(WHITES), plain(YELLOW)], 0.2], ['cu', [plain(YELLOW)], 0.15],
  ['ae qa om bh kw sa', [roofed(IVORY, 0xa8261f)], 0.18], ['eg', [{ body: WHITES, two: INK, where: 'stripe' }], 0.22], ['ma tn dz', [plain(0xc9a06a), plain(0xa8261f)], 0.2], ['za ke ng gh', [{ body: WHITES, two: YELLOW, where: 'stripe' }], 0.12],
  ['au nz', [plain(WHITES), plain(0xb9bcbc)], 0.1], ['il jo lb', [plain(WHITES)], 0.13],
];
const POLES: [string, Street['poles']][] = [
  ['jp', { share: 0.88, town: true, wood: false }], ['us ca', { share: 0.42, town: false, wood: true }], ['au nz', { share: 0.5, town: false, wood: true }],
  ['th vn ph id kh la mm in pk bd np lk', { share: 0.75, town: true, wood: false }], ['kr tw my', { share: 0.4, town: true, wood: false }],
  ['br mx co pe ec bo ve py cl ar uy gt hn sv ni cr pa do cu', { share: 0.6, town: true, wood: false }], ['za ke ng gh eg ma dz tn jo lb', { share: 0.3, town: false, wood: false }],
];
const TERRACE: [string, number][] = [['us ca au nz', 0.35], ['jp kr tw hk mo cn', 0.12], ['fr it es pt gr nl be lu dk de at ch se no cz pl hu hr si mt ad mc sm va ro bg rs ee lv lt il lb', 0.85], ['gb ie fi is', 0.5]];
const BIKES: [string, number][] = [['nl', 1], ['dk', 0.8], ['be de', 0.3], ['se ch fi', 0.25], ['at no jp cn tw', 0.16], ['fr it es gb', 0.06]];
const ARM = list('us ca mx br ar cl co pe ec ve uy py bo cr pa gt hn sv ni do pr cu ph'), BAR = list('jp kr tw cn');

type Own = Partial<Street>;
/** Cities that differ from the rest of their country: latitude, longitude, how many degrees around. */
const CITIES: [number, number, number, Own][] = [
  [40.75, -73.95, 0.25, { box: 0xc08a14, post: 0x8f9594, taxis: [plain(YELLOW)], taxi: 0.42 }], // New York
  [41.88, -87.65, 0.25, { taxi: 0.13 }], [37.78, -122.42, 0.12, { taxi: 0.13 }], [36.12, -115.17, 0.2, { taxi: 0.2 }], [38.9, -77.03, 0.15, { taxis: [{ body: 0x9c2320, two: 0xb9bcbc, where: 'stripe' }], taxi: 0.16 }], // Chicago, San Francisco, Las Vegas, Washington
  [51.51, -0.12, 0.35, { taxi: 0.26 }], // London
  [52.52, 13.4, 0.35, { plate: { on: 'blade', back: WHITE, ink: BLACK }, taxi: 0.17 }], // Berlin
  [41.39, 2.17, 0.2, { taxis: [{ body: INK, two: YELLOW, where: 'doors' }], taxi: 0.26, plate: { on: 'wall', back: '#e4e1d8', ink: '#2b2a27', cut: true } }], [40.42, -3.7, 0.25, { plate: wall('#1d4d9c') }], // Barcelona, Madrid
  [-22.93, -43.25, 0.5, { taxis: [{ body: YELLOW, two: 0x1d3f8f, where: 'stripe' }], taxi: 0.3 }], // Rio de Janeiro
  [55.95, -3.19, 0.15, { taxi: 0.2 }], [59.33, 18.07, 0.3, { taxis: [plain(YELLOW), plain(INK)] }], [50.85, 4.35, 0.15, { taxis: [{ body: INK, two: YELLOW, where: 'stripe' }] }], // Edinburgh, Stockholm, Brussels
  [35.01, 135.76, 0.2, { taxis: [plain(INK), { body: 0x141b38, tall: true }] }], [34.69, 135.5, 0.25, { taxis: [plain(INK), { body: 0x141b38, tall: true }] }], // Kyoto, Osaka
];

export function streetOf(lat: number, lon: number, cc: string): Street {
  const of = <T extends [string, ...unknown[]]>(l: T[]) => l.find(([c]) => list(c).includes(cc)), bar = BAR.includes(cc), taxis = of(TAXIS), british = ['gb', 'ie', 'hk', 'sg', 'mt', 'cy', 'my', 'au', 'nz', 'za', 'in'].includes(cc);
  const own = CITIES.find(([a, b, reach]) => Math.hypot(a - lat, (b - lon) * Math.cos((lat * Math.PI) / 180)) < reach)?.[3];
  return {
    plate: of(PLATES)?.[1] ?? blade(BLUE), light: bar ? 'bar' : ARM.includes(cc) ? 'arm' : 'post',
    box: bar && cc !== 'cn' && cc !== 'tw' ? 0xb4b8b6 : cc === 'ca' ? 0xc08a14 : 0x161817, post: bar ? 0x9da19e : british ? 0x202325 : ARM.includes(cc) ? 0x4a544f : 0x6d7371,
    hung: of(HUNG)?.[1] ?? NONE, screens: ['us', 'jp', 'kr', 'cn'].includes(cc) ? 1 : ['tw', 'th', 'vn', 'my', 'ph'].includes(cc) ? 0.6 : 0.35, taxis: taxis?.[1] ?? [plain(YELLOW)], taxi: taxis?.[2] ?? 0.1, poles: of(POLES)?.[1] ?? { share: 0, town: false, wood: true },
    terrace: of(TERRACE)?.[1] ?? 0.4, bikes: of(BIKES)?.[1] ?? 0, ...own,
  };
}

/** How long a text is, in letters. Chinese, Japanese and Korean ones are twice as wide. */
export const letters = (s: string) => { let n = 0; for (const c of s) n += c > '\u2e80' ? 1.75 : 1; return n; };
/** Plates on walls: short names in one line, long ones in two. */
export const sizeOf = (name: string, metal?: StreetSign) => { if (metal) return { w: metal.w, h: metal.h }; const n = letters(name); return n > 13 ? { w: Math.min(1.5, 0.35 + n * 0.042), h: 0.5 } : { w: 0.42 + n * 0.062, h: 0.36 }; };

export const onWall = (s: StreetSign) => s.style === 'london' || s.style === 'paris';
export const onBlade = (s: StreetSign) => !onWall(s) && s.style !== 'hong-kong';
export const END = 0.033 + 0.05;
const outward = (x: number, z: number, dx: number, dz: number) => x * dx + z * dz < 0 ? -1 : 1;

/** Try the end away from the crossing first. The street direction stays fixed for the block arrow. */
export function blades(c: Corner, x: number, z: number, clear: (x: number, z: number) => boolean) {
  if (!c.signs || !onBlade(c.signs[0])) return true;
  return c.signs.every(({ sign, w }, i) => {
    const dx = i ? c.bx : c.ax, dz = i ? c.bz : c.az, away = outward(x, z, dx, dz);
    for (const dir of [away, -away]) {
      let d = w + END;
      while (d > 0 && clear(dx * dir * d, dz * dir * d)) d -= 0.4;
      if (d <= 0) { sign.outer = dir > 0 ? 'right' : 'left'; return true; }
    }
    return false;
  });
}

/** The names that found no wall share a tall post or stand on pairs of legs. */
export function standing(c: Corner, plate: Plate, post: (x: number, z: number, h: number) => void, board?: (text: string, x: number, y: number, z: number, nx: number, nz: number, size: { w: number; h: number }, metal?: StreetSign) => void) {
  if (c.noPost) return;
  const low = c.signs ? ['london', 'hong-kong'].includes(c.signs[0].style) : plate.on === 'legs' || (plate.on === 'wall' && plate.back === '#f3f2ec');
  const rest = ([[c.a, c.ax, c.az], [c.b, c.bx, c.bz]] as [string, number, number][]).filter(([n]) => !c.plates.some((p) => p.name === n));
  let top = c.signs ? onBlade(c.signs[0]) ? 2.68 : 1.72 : 0;
  if (c.signs) for (const [text] of rest) top += c.signs[text === c.a ? 0 : 1].h + 0.07;
  let y = top;
  rest.forEach(([text, vx, vz], i) => {
    const metal = c.signs?.[text === c.a ? 0 : 1];
    if (metal) {
      const size = sizeOf(text, metal), blade = onBlade(metal);
      const dir = metal.sign.outer ? (metal.sign.outer === 'left' ? -1 : 1) : outward(c.px - c.x, c.pz - c.z, vx, vz);
      const away = blade ? dir * (END + size.w / 2) : low && i ? Math.max(1.6, size.w / 2 + 0.8) : 0;
      // A centred post goes behind the enamel, not through the letters.
      const out = low || blade ? 0 : 0.045, px = c.px + vx * away - vz * out, pz = c.pz + vz * away + vx * out;
      y -= size.h + 0.07;
      board?.(text, px, c.y + (low ? 0.72 : y + size.h / 2), pz, -vz, vx, size, metal);
      if (low) for (const s of [-0.4, 0.4]) post(px + vx * size.w * s, pz + vz * size.w * s, 0.72 - size.h / 2);
      return;
    }
    const size = plate.on === 'blade' ? { w: Math.min(2.6, 0.6 + letters(text) * 0.105), h: 0.32 } : sizeOf(text), away = low && i ? 1.6 : 0, px = c.px + vx * away, pz = c.pz + vz * away;
    board?.(text, px, c.y + (low ? 0.72 : plate.on === 'blade' ? (i ? 2.85 : 3.2) : i ? 1.95 : 2.5), pz, -vz, vx, size);
    if (low) for (const s of [-0.4, 0.4]) post(px + vx * size.w * s, pz + vz * size.w * s, 0.9);
  });
  if (!low && rest.length) post(c.px, c.pz, top || (plate.on === 'blade' ? 3.4 : 2.8));
}
