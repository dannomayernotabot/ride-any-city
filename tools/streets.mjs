// The street tiles drop lane tags and reduce brick and concrete alike to "paved".
// Keep just the centre lines and cross sections, in the survey squares the ride uses.
import { Pack } from './seattle/pack.mjs';
import { mx, my } from './seattle/shape.mjs';

export const streetQuery = twoLane => 'way[railway=tram][!service]->.t;(way[highway][~"^cycleway(:left|:right|:both)?$"~"^(opposite_)?(lane|track)$"];way[highway][surface~"^(sett|cobblestone|bricks)$"];way(around.t:14)[highway~"^(primary|secondary|tertiary)$"][lanes~"^[4-9]$"];' +
  (twoLane ? 'way[highway~"^(primary|secondary)$"][lanes=2][oneway!~"^(yes|1|true|-1)$"];' : '') + ');out tags geom;';

// Zero means no lane. Otherwise allow 1.7 m plus the buffer, in decimetres.
// Positive for flexible posts, negative for paint alone.
export function cycle(t, side) {
  const key = 'cycleway:' + side, get = k => t[key + k] ?? t['cycleway:both' + k] ?? t['cycleway' + k];
  const kind = get('');
  if (!/^(opposite_)?(track|lane)$/.test(kind)) return 0;
  const inside = side === 'right' ? ':left' : ':right';
  const between = get(':separation' + inside) ?? get(':separation');
  const posts = between ? /^(bollard|flex_post|delineator|post)s?$/.test(between) : kind.endsWith('track');
  const value = get(':buffer' + inside) ?? get(':buffer'), metres = parseFloat(value) * (/ft|feet|'/.test(value) ? .3048 : 1);
  const buffer = Number.isFinite(metres) ? Math.min(2, Math.max(0, metres)) : value === 'yes' || posts ? .8 : 0;
  return (posts ? 1 : -1) * (17 + Math.round(Math.max(posts ? .5 : 0, buffer) * 10));
}

export function streets(ways, size, files) {
  const squares = new Map();
  for (const { tags: t, geometry } of ways) {
    if (!/^(primary|secondary|tertiary|residential|unclassified|living_street)$/.test(t.highway) || (t.bridge && t.bridge !== 'no') || (t.tunnel && t.tunnel !== 'no')) continue;
    const stone = +/^(sett|cobblestone|bricks)$/.test(t.surface), lanes = /^[1-9]$/.test(t.lanes) ? Number(t.lanes) : 0;
    const left = cycle(t, 'left'), right = cycle(t, 'right');
    // An unsided tag on a one-way street follows the local driving side.
    const one = /^(yes|1|true|-1)$/.test(t.oneway) && !t['cycleway:both'] && !t['cycleway:left'] && !t['cycleway:right'];
    const p = geometry.map(({ lon, lat }) => [mx(lon), my(lat)]), xs = p.map(v => v[0]), zs = p.map(v => v[1]), pad = 80 / size;
    for (let x = Math.floor(Math.min(...xs) - pad); x <= Math.max(...xs) + pad; x++) for (let z = Math.floor(Math.min(...zs) - pad); z <= Math.max(...zs) + pad; z++) {
      const name = 's-streets-' + x + '-' + z + '.bin', list = squares.get(name) ?? [];
      list.push({ p: p.map(([u, v]) => [(u - x) * size, (v - z) * size]), left, right, lanes, stone, one: one ? (t.cycleway?.startsWith('opposite_') ? -1 : 1) : 0 });
      squares.set(name, list);
    }
  }
  for (const [name, list] of squares) {
    const pack = new Pack(size);
    pack.shapes('street', list.map(r => r.p));
    for (const k of ['lanes', 'left', 'right', 'stone', 'one']) pack.list(k).push(...list.map(r => r[k]));
    files.set(name, pack.done());
  }
}
