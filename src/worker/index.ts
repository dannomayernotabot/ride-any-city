import { originAt } from '../shared/geo';
import { regionFor } from '../shared/region';
import type { Answer, Ask, Late } from '../shared/types';
import { Aerial } from './aerial';
import { buildTile, fetchFor, localsAround, type Site } from './build';
import { thrifty } from './geom';
import { buildHorizon } from './horizon';
import { Overture } from './overture';
import { through } from './pull';
import { Survey } from './survey';
import { Elevation, MapTiles } from './sources';

let site: Site | null = null;
let bottom: (floor: number) => void;
const floor = new Promise<number>((ok) => { bottom = ok; });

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
  if (data.do === 'net') { through(data.port); post({ id: 0 }); return; }
  if (data.do === 'floor') return bottom(data.floor);
  try {
    if (data.do === 'setup') {
      const { lat, lon, cc, clear, known, frontages, stadiums, floors, rails = [], plain } = data.setup, origin = originAt(lat, lon), region = regionFor(lat, lon, cc);
      thrifty(!!data.setup.lean);
      if (data.setup.snow !== undefined) region.snow = data.setup.snow;
      // The same place again, now with what has to stay free around the landmarks. What was fetched for it is kept.
      if (site && site.origin.lat === lat && site.origin.lon === lon && site.region.cc === region.cc) { Object.assign(site, { clear, known, frontages, stadiums, floors, rails, plain, region }); post({ id: data.id, ok: true }); return; }
      const tiles = new MapTiles(), elev = new Elevation(13, floor, origin.scale, cc.toLowerCase() || region.cc, true, tiles);
      site = { origin, region, tiles, elev, clear, known, frontages, stadiums, floors, rails, plain, low: floor, facts: new Overture('buildings'), land: new Overture('base'), aerial: new Aerial(region), survey: new Survey() };
      post({ id: data.id, ok: true });
      return;
    }
    if (!site) throw new Error('a worker without a city');
    if (data.do === 'warm') {
      fetchFor(site, data.tx, data.ty, data.wide);
      // Allow negative heights in places below sea level. The reading spans six pixels, sometimes in four tiles.
      const { x, y } = site.origin, probe = new Elevation(10, -500);
      await probe.need(x, y, x, y, 3);
      post({ id: data.id, ok: probe.at(x, y) < -8 ? -500 : 0 });
      return;
    }
    let late: (() => Promise<Late>) | undefined;
    const ok = data.do === 'map' ? await (await import('./map')).drawMapSheet(site, data.ask) :
      data.do === 'place' ? await (await import('./map')).placeAt(site, data.x, data.z, data.k, data.rest) :
      data.do === 'tile' ? await buildTile(site, data.tx, data.ty, data.lod, data.first, (job) => { late = job; }, data.patient) : data.do === 'locals' ? await localsAround(site, data.tx, data.ty, data.reach) : await buildHorizon(site, data.paint);
    if (late) Object.assign(ok, { request: data.id });
    post({ id: data.id, ok, owes: !!late }, [...new Set(movable(ok))]);
    void late?.().catch((e): Late => { console.warn('trees', e); return { key: '', lod: 0, meshes: {} }; }).then((l) => post({ id: 0, late: { ...l, request: data.id } }, movable(l)));
  } catch (e) {
    post({ id: data.id, error: e instanceof Error ? e.message : String(e) });
  }
};
