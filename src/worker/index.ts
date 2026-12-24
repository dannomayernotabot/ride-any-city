import { mercX, mercY, originAt } from '../shared/geo';
import { regionFor } from '../shared/region';
import type { Answer, Ask } from '../shared/types';
import { Aerial } from './aerial';
import { buildTile, fetchFor, localsAround, type Site } from './build';
import { buildHorizon } from './horizon';
import { Overture } from './overture';
import { through } from './pull';
import { Elevation, MapTiles } from './sources';

let site: Site | null = null;

const post = (m: Answer, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move);

/** Everything in an answer that can be handed over instead of copied. */
function movable(v: unknown, out: Transferable[] = []): Transferable[] {
  if (ArrayBuffer.isView(v)) out.push(v.buffer as ArrayBuffer);
  else if (v instanceof ImageBitmap) out.push(v);
  else if (Array.isArray(v)) { if (typeof v[0] === 'object') for (const a of v) movable(a, out); }
  else if (v && typeof v === 'object') for (const a of Object.values(v)) movable(a, out);
  return out;
}

self.onmessage = async ({ data }: MessageEvent<Ask>) => {
  try {
    if (data.do === 'setup') {
      const { lat, lon, cc, clear, known, net } = data.setup, x = mercX(lon), y = mercY(lat), origin = originAt(lat, lon), region = regionFor(lat, lon, cc);
      if (net) through(net);
      // The same place again, now with what has to stay free around the landmarks. What was fetched for it is kept.
      if (site && site.origin.lat === lat && site.origin.lon === lon) { Object.assign(site, { clear, known }); post({ id: data.id, ok: true }); return; }
      // Sea floor counts as sea level, except where the place itself lies far below it (Baku, the Dead Sea).
      const probe = new Elevation(10, -500), floor = probe.need(x, y, x, y, 0).then(() => (probe.at(x, y) < -8 ? -500 : 0), () => 0);
      const tiles = new MapTiles(), elev = new Elevation(13, floor, origin.scale, cc.toLowerCase() || region.cc, true, tiles);
      site = { origin, region, tiles, elev, clear, known, low: floor, facts: new Overture('buildings'), land: new Overture('base'), aerial: new Aerial(region) };
      post({ id: data.id, ok: true });
      return;
    }
    if (!site) throw new Error('a worker without a city');
    if (data.do === 'warm') { fetchFor(site, data.tx, data.ty, data.wide); return; }
    const ok = data.do === 'tile' ? await buildTile(site, data.tx, data.ty, data.lod) : data.do === 'locals' ? await localsAround(site, data.tx, data.ty, data.reach) : await buildHorizon(site);
    post({ id: data.id, ok }, [...new Set(movable(ok))]);
  } catch (e) {
    post({ id: data.id, error: e instanceof Error ? e.message : String(e) });
  }
};
