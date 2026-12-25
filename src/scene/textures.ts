import * as THREE from 'three';
import firstC from '../assets/first-c.webp?url';
import firstN from '../assets/first-n.webp?url';
import { phone, plan } from '../machine';
import { settled, turn as next } from '../shared/ask';
import { free } from './lean';
import type { Unpack, Unpacked } from '../worker/textures';

/** Scanned materials by Poly Haven (CC0). tools/pack-materials.sh makes the files. The order gives each its number. An empty name: the ground has better ones now, and only the small sheet still has a place for it. */
export const LAYERS = ['', '', 'concrete_pavement', 'brushed_concrete_03', 'brick_wall_001', 'brick_wall_10', 'red_brick_03', 'concrete_brick_wall_001', 'clay_plaster', '', '', 'grey_roof_tiles', 'clay_roof_tiles_02', 'bark_platanus', 'exterior_wall_cladding_02'] as const;
/** The ground, with heights: tools/pack-ground.mjs. The same holds for the order, see SOIL in ground.ts. */
export const SOILS = ['asphalt', 'concrete', 'brick', 'grass', 'earth', 'leaves', 'gravel', 'litter', 'mulch'] as const;
const FILES = import.meta.glob<string>(['../assets/mat/*.webp', '../assets/ground/*.webp'], { eager: true, query: '?url', import: 'default' });

const N = LAYERS.length;
function stack(size: number, data: Uint8Array, colour: boolean): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(data as Uint8Array<ArrayBuffer>, size, size, data.length / size / size / 4);
  t.format = THREE.RGBAFormat;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
const flat = (px: number[], n: number = N) => new Uint8Array(Array.from({ length: n }, () => px).flat());

/** What the shaders read. Until the pictures are there everything is plain and even, which looks like the far distance does. */
export const mats = {
  uMatC: { value: stack(1, flat([188, 188, 188, 255]), true) },
  uMatN: { value: stack(1, flat([128, 128, 225, 255]), false) },
  uMean: { value: Array.from({ length: N }, () => new THREE.Vector3(0.503, 0.503, 0.503)) },
};
/** The same for the ground. In the fourth number of a slope is the height. uFine: 1 where the graphics card can follow the line of sight down between the stones. */
export const soils = {
  uSoilC: { value: stack(1, flat([188, 188, 188, 255], SOILS.length), true) },
  uSoilN: { value: stack(1, flat([128, 128, 225, 0], SOILS.length), false) },
  uSoilMean: { value: Array.from({ length: SOILS.length }, () => new THREE.Vector3(0.503, 0.503, 0.503)) },
  uFine: { value: 1 },
  /** How many blades of grass stand on the ground around the rider, see turf.ts. */ uBlades: { value: 0 },
};
interface Set_ { c: THREE.IUniform<THREE.DataArrayTexture>; n: THREE.IUniform<THREE.DataArrayTexture>; mean: THREE.IUniform<THREE.Vector3[]> }
const WALLS: Set_ = { c: mats.uMatC, n: mats.uMatN, mean: mats.uMean }, GROUND: Set_ = { c: soils.uSoilC, n: soils.uSoilN, mean: soils.uSoilMean };

const href = (f: string) => new URL(f, location.href).href;
// The two sharp pictures of the walls alone are 120 MB. Send a few layers between frames and keep the small pictures until both are there.
let send: ((r: THREE.WebGLRenderer) => void) | undefined;
export function sendLayers(r: THREE.WebGLRenderer) { send?.(r); }

// Stopping a worker that used a canvas can wait for the graphics card. Reuse the two sheet workers for the sharp pictures.
const spare: Worker[] = [];
function rest(w: Worker) {
  w.onmessage = w.onerror = null;
  spare.push(w);
  // Keep the same deadline across uses. By then the busiest part of the flight is over.
  setTimeout(() => { const i = spare.indexOf(w); if (i >= 0) { spare.splice(i, 1); w.terminate(); } }, 15000);
}
/** Unpacks one set of pictures and hands it to the shaders when it is complete. */
function unpack(into: Set_, m: Unpack, turn: number): Promise<void> {
  const N = m.sheet ?? m.urls.length;
  return new Promise<void>((ok, no) => {
    const { size } = m;
    if (turn !== generation || size < into.c.value.image.width) return ok();
    const w = spare.pop() ?? new Worker(new URL('../worker/textures.ts', import.meta.url), { type: 'module' });
    const colour = new Uint8Array(size * size * 4 * N), bumps = new Uint8Array(size * size * 4 * N), mean: THREE.Vector3[] = [];
    let left = N;
    const timer = setTimeout(() => fail('worker timed out'), m.sheet && !phone ? 5000 : 60000);
    function fail(message: string) { clearTimeout(timer); w.terminate(); no(new Error(message)); }
    w.onerror = (e) => fail(e.message || 'worker');
    w.onmessage = ({ data }: MessageEvent<Unpacked | { error: string }>) => {
      if ('error' in data) return fail(data.error);
      colour.set(data.colour, data.layer * size * size * 4);
      bumps.set(data.bumps, data.layer * size * size * 4);
      mean[data.layer] = new THREE.Vector3(...data.mean);
      if (--left) return;
      clearTimeout(timer);
      if (turn === generation && spare.length < 2 && !phone) rest(w); else w.terminate();
      if (turn !== generation || size < into.c.value.image.width) return ok();
      if (m.at !== undefined) {
        if (size === into.c.value.image.width) {
          for (const [t, data] of [[into.c.value, colour], [into.n.value, bumps]] as const) { (t.image.data as Uint8Array).set(data, m.at * data.length); t.addLayerUpdate(m.at); t.needsUpdate = true; }
          into.mean.value[m.at] = mean[0];
        }
        return ok();
      }
      const c = stack(size, colour, true), n = stack(size, bumps, false);
      const show = () => {
        into.c.value.dispose(); into.n.value.dispose();
        into.c.value = c; into.n.value = n; into.mean.value = mean;
        ok();
      };
      // The card has its copy then, and a phone needs the room.
      const drop = (t: THREE.Texture) => { if (!phone) return; const i = t.image as { data: Uint8Array }; free(i.data); i.data = new Uint8Array(4); };
      if (m.sheet) { if (phone) c.onUpdate = n.onUpdate = drop; return show(); }
      let layer = 0;
      send = (r) => {
        const t = layer < N ? c : n, end = Math.min(layer + 4, layer < N ? N : 2 * N);
        while (layer < end) t.addLayerUpdate(layer++ % N);
        t.needsUpdate = true; r.initTexture(t);
        if (layer === 2 * N) { send = undefined; drop(c); drop(n); show(); }
      };
    };
    w.postMessage(m);
  });
}
let generation = 0, small: Promise<void> | null = null, sharp: Promise<void> | null = null, walls: Promise<void> | null = null;
const both = (dir: string, names: readonly string[]) => names.map((n) => [`${n}-c`, `${n}-n`].map((f) => n && href(FILES[`../assets/${dir}/${f}.webp`])) as [string, string]);
/** What many rides never come near: slabs, slate and clay tiles, which are for the old world and a few landmarks, and the bark of trees that nobody has scanned. These stay as soft as at the start until somebody wants them. */
export const SLABS = 2, SLATE = 11, TILES = 12, BARK = 13;
const RARE = new Set<number>(phone ? [] : [SLABS, SLATE, TILES, BARK]);
/** Something made of these is close, or will be. */
export function want(...layers: number[]) {
  const turn = generation;
  // Before the walls are asked for they come together with all others.
  for (const at of layers) if (RARE.delete(at)) walls?.then(() => unpack(WALLS, { size: plan.wall, urls: both('mat', [LAYERS[at]]), at }, turn)).catch((e) => console.warn('sharp material', e));
}
/** Loads the pictures once for all cities: first all of them small on one sheet, and once the ride has begun the sharp ones. Without them the ride still works, only plainer. Done when the small ones are there. */
export function loadMaterials(again = false): Promise<void> {
  if (again) { generation++; small = sharp = walls = null; send = undefined; }
  const turn = generation;
  soils.uFine.value = plan.ground < 1024 ? 0 : 1;
  small ??= Promise.all([unpack(WALLS, { size: 256, sheet: N, urls: [[href(firstC), href(firstN)]] }, turn), unpack(GROUND, { size: 256, sheet: SOILS.length, high: true, urls: both('ground', ['small']) }, turn)]).then(() => undefined, (e) => { console.warn('materials', e); if (turn === generation) small = null; });
  // The ground comes first: it fills half of what a rider sees. On a phone people, cars and trees go before both.
  const get = async () => {
    let failed = false;
    const fail = (e: unknown) => { console.warn('sharp materials', e); failed = true; };
    await unpack(GROUND, { size: plan.ground, high: true, urls: both('ground', SOILS) }, turn).catch(fail);
    if (turn !== generation) return;
    walls = unpack(WALLS, { size: plan.wall, urls: both('mat', LAYERS).map((u, k) => (RARE.has(k) ? [`${href(firstC)}#${k}`, `${href(firstN)}#${k}`] : u)) }, turn);
    await walls.catch(fail);
    if (failed && turn === generation) sharp = null;
  };
  sharp ??= settled.then(() => phone ? new Promise((ok) => setTimeout(ok, 15000)).then(() => next(get)) : get());
  return small;
}
