// Where the game's own map has bridges and tunnels. The survey is flat, so a street on a bridge must not be laid on the ground below it.
import fs from 'node:fs';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { SIZE } from './shape.mjs';

const PLANET = 'https://tiles.openfreemap.org/planet', HALF = { motorway: 11, trunk: 9, primary: 7, secondary: 6.3, tertiary: 5.2, minor: 4.1, service: 2.3 };
let url = null;
/** Every bridge and tunnel for cars in a square: {p: [[x, z], ...], half, tunnel}. */
export async function bridgesAt(tx, ty, dir) {
  const file = `${dir}/${tx}-${ty}.pbf`;
  if (!fs.existsSync(file)) {
    fs.mkdirSync(dir, { recursive: true });
    url ??= (await (await fetch(PLANET)).json()).tiles[0];
    const r = await fetch(url.replace('{z}', '14').replace('{x}', tx).replace('{y}', ty));
    fs.writeFileSync(file, r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0));
  }
  const b = fs.readFileSync(file), out = [];
  if (!b.length) return out;
  const l = new VectorTile(new PbfReader(b)).layers.transportation;
  for (let i = 0; l && i < l.length; i++) {
    const f = l.feature(i), q = f.properties;
    if (f.type !== 2 || !q.brunnel || q.brunnel === 'ford' || !(q.class in HALF)) continue;
    for (const p of f.loadGeometry()) if (p.length > 1) out.push({ p: p.map((a) => [(a.x * SIZE) / l.extent, (a.y * SIZE) / l.extent]), half: HALF[q.class] * (q.oneway ? 0.75 : 1), tunnel: q.brunnel === 'tunnel' });
  }
  return out;
}
