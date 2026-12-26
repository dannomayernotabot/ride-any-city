import { toLatLon, type Origin } from '../shared/geo';
import type { Corner, StreetSign } from '../shared/types';
import type { Sign, StyleId } from '../signs';
import { styleFor } from '../signs/names';

type Numbered = { x: number; z: number; n: number };
export type Numbers = Map<string, Numbered[]>;

/** A side with too few addresses cannot veto the other. A divided vote can. */
export function blockAt(points: Numbered[], x: number, z: number, dx: number, dz: number) {
  const sides: number[][] = [[], []];
  for (const p of points) {
    const a = p.x - x, b = p.z - z, t = a * dx + b * dz, off = Math.abs(a * dz - b * dx);
    if (Math.abs(t) >= 8 && Math.abs(t) <= 75 && off >= 4 && off <= 28) sides[+(t > 0)].push(Math.floor(p.n / 100) * 100);
  }
  const hundreds = sides.map(side => {
    if (side.length < 3) return -1;
    const counts = new Map<number, number>();
    for (const n of side) {
      const k = (counts.get(n) ?? 0) + 1;
      if (k >= 0.8 * side.length) return n;
      counts.set(n, k);
    }
  });
  const [left, right] = hundreds;
  if (left === undefined || right === undefined || left === right) return;
  return { block: Math.max(left, right), arrow: left > right ? 'left' : 'right' } as const;
}

function direction(lat: number, lon: number, dx: number, dz: number) {
  // Main and First, not the centre of the tile or the start of the ride.
  const east = (lon + 118.2437) * 111320 * Math.cos(lat * Math.PI / 180), north = (lat - 34.0522) * 111320;
  if (Math.abs(dx) > 2 * Math.abs(dz) && Math.abs(east) > 2000) return east > 0 ? 'E' : 'W';
  if (Math.abs(dz) > 2 * Math.abs(dx) && Math.abs(north) > 2000) return north > 0 ? 'N' : 'S';
}

const local = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
function bilingual(style: StyleId, name: string, others: string[]): Sign {
  if (style === 'hong-kong') {
    const pair = name.match(/^([\p{Script=Han}·]+)[\s/(-]*(\p{Script=Latin}.*?)[)]?$/u)
      ?? name.match(/^(\p{Script=Latin}.*?)[\s/(-]*([\p{Script=Han}·]+)[)]?$/u);
    if (pair) return { name: pair[1], name2: pair[2] };
  }
  const name2 = others.find(s => s && s !== name && local.test(s) !== local.test(name));
  if (!name2) return { name };
  return style === 'korea' && local.test(name2) ? { name: name2, name2: name } : { name, name2 };
}

export async function letter(corners: Corner[], origin: Origin, country: string, other: Map<string, string[]>, numbers: () => Numbers) {
  const here = corners.flatMap(c => {
    const [lat, lon] = toLatLon(origin, c.x, c.z), style = styleFor({ lat, lon, country });
    return style && c.a.trim() && c.b.trim() ? [{ c, lat, lon, style }] : [];
  });
  if (!here.length) return;
  const [{ measure }, grid] = await Promise.all([import('../signs'), here.some(p => p.style === 'paris' || p.style === 'london') ? import('../shared/districts') : undefined]);
  const stock = (style: StyleId, sign: Sign): StreetSign => {
    const { width: w, height: h } = measure(style, sign);
    return { style, sign, w, h };
  };
  let houses: Numbers | undefined;
  for (const { c, lat, lon, style } of here) {
    const district = grid?.district(lat, lon);
    const make = (name: string, dx: number, dz: number) => {
      const sign: Sign = ['korea', 'tokyo', 'hong-kong'].includes(style) ? bilingual(style, name.trim(), other.get(name) ?? []) : { name };
      if (district !== undefined) sign.district = district;
      if (style === 'san-francisco' || style === 'los-angeles' || style === 'waikiki') {
        const block = blockAt((houses ??= numbers()).get(name) ?? [], c.x, c.z, dx, dz);
        if (block) {
          Object.assign(sign, block);
          if (style === 'los-angeles') {
            // North Highland Avenue is "Highland Av, 1700 N" on its sign.
            const [, side, rest] = name.trim().match(/^(North|South|East|West) (.+ .+)$/) ?? [], suffix = side?.[0] ?? direction(lat, lon, dx, dz);
            if (rest) sign.name = rest;
            if (suffix) sign.suffixDirection = suffix;
          }
        }
      }
      return stock(style, sign);
    };
    c.signs = [make(c.a, c.ax, c.az), make(c.b, c.bx, c.bz)];
  }
  if (grid) return (s: StreetSign, x: number, z: number) => {
    const district = grid.district(...toLatLon(origin, x, z));
    return district === s.sign.district ? s : stock(s.style, { name: s.sign.name, district });
  };
}
