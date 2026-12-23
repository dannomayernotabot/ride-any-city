import * as THREE from 'three';
import type { Unpacked } from '../worker/textures';

/** Scanned materials by Poly Haven (CC0). tools/pack-materials.sh makes the files. The order gives each its number. */
export const LAYERS = ['asphalt_04', 'asphalt_02', 'concrete_pavement', 'brushed_concrete_03', 'brick_wall_001', 'brick_wall_10', 'red_brick_03', 'concrete_brick_wall_001', 'clay_plaster', 'leafy_grass', 'grass_path_2', 'grey_roof_tiles', 'clay_roof_tiles_02', 'bark_platanus', 'exterior_wall_cladding_02'] as const;
const FILES = import.meta.glob<string>('../assets/mat/*.webp', { eager: true, query: '?url', import: 'default' });

const N = LAYERS.length;
function stack(size: number, data: Uint8Array, colour: boolean): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(data as Uint8Array<ArrayBuffer>, size, size, N);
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
const flat = (px: number[]) => new Uint8Array(Array.from({ length: N }, () => px).flat());

/** What the shaders read. Until the pictures are there everything is plain and even, which looks like the far distance does. */
export const mats = {
  uMatC: { value: stack(1, flat([188, 188, 188, 255]), true) },
  uMatN: { value: stack(1, flat([128, 128, 225, 255]), false) },
  uMean: { value: Array.from({ length: N }, () => new THREE.Vector3(0.503, 0.503, 0.503)) },
};

let coming: Promise<void> | null = null;
/** Loads the pictures once for all cities. Without them the ride still works, only plainer. */
export function loadMaterials(again = false): Promise<void> {
  if (coming && !again) return coming;
  const weak = matchMedia('(pointer: coarse)').matches || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4, size = weak ? 512 : 1024;
  return (coming = new Promise<void>((ok) => {
    const w = new Worker(new URL('../worker/textures.ts', import.meta.url), { type: 'module' });
    const colour = new Uint8Array(size * size * 4 * N), bumps = new Uint8Array(size * size * 4 * N), mean: THREE.Vector3[] = [];
    let left = N;
    const stop = (e?: unknown) => { if (e) { console.warn('materials', e); coming = null; } w.terminate(); ok(); };
    w.onerror = (e) => stop(e.message || 'worker');
    w.onmessage = ({ data }: MessageEvent<Unpacked | { error: string }>) => {
      if ('error' in data) { stop(data.error); return; }
      colour.set(data.colour, data.layer * size * size * 4);
      bumps.set(data.bumps, data.layer * size * size * 4);
      mean[data.layer] = new THREE.Vector3(...data.mean);
      if (--left) return;
      const old = [mats.uMatC.value, mats.uMatN.value];
      mats.uMatC.value = stack(size, colour, true);
      mats.uMatN.value = stack(size, bumps, false);
      mats.uMean.value = mean;
      for (const t of old) t.dispose();
      stop();
    };
    w.postMessage({ size, urls: LAYERS.map((n) => [`${n}-c`, `${n}-n`].map((f) => new URL(FILES[`../assets/mat/${f}.webp`], location.href).href)) });
  }));
}
