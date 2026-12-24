import { mercX, mercY, originAt } from '../shared/geo';
import { regionFor } from '../shared/region';
import type { Answer, Ask } from '../shared/types';
import { Aerial } from './aerial';
import { buildTile, type Site } from './build';
import { buildHorizon } from './horizon';
import { Overture } from './overture';
import { Elevation, MapTiles } from './sources';

let site: Promise<{ site: Site; floor: number }> | null = null;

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
      const { lat, lon, cc, url, clear, known } = data.setup;
      site = (async () => {
        // Sea floor counts as sea level, except where the place itself lies far below it (Baku, the Dead Sea).
        const probe = new Elevation(10, -500), x = mercX(lon), y = mercY(lat);
        await probe.need(x, y, x, y).catch(() => undefined);
        const floor = probe.at(x, y) < -8 ? -500 : 0;
        return { floor, site: { origin: originAt(lat, lon), region: regionFor(lat, lon, cc), tiles: new MapTiles(url), elev: new Elevation(13, floor, originAt(lat, lon).scale, cc.toLowerCase() || regionFor(lat, lon).cc, true), clear, known, floor, facts: new Overture('buildings'), land: new Overture('base'), aerial: new Aerial(regionFor(lat, lon, cc)) } };
      })();
      await site;
      post({ id: data.id, ok: true });
      return;
    }
    const s = await site!;
    const ok = data.do === 'tile' ? await buildTile(s.site, data.tx, data.ty, data.lod) : await buildHorizon(s.site, s.floor);
    post({ id: data.id, ok }, [...new Set(movable(ok))]);
  } catch (e) {
    post({ id: data.id, error: e instanceof Error ? e.message : String(e) });
  }
};
