// Unpacks the material pictures away from the main thread, so that nothing stutters.
import { ask } from '../shared/ask';

export interface Unpacked { layer: number; colour: Uint8Array; bumps: Uint8Array; /** Mean colour, linear. */ mean: [number, number, number] }

async function pixels(url: string, w: number, h: number): Promise<Uint8ClampedArray> {
  const r = await ask(url);
  const b = await createImageBitmap(await r.blob(), { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
  g.drawImage(b, 0, 0);
  b.close();
  return g.getImageData(0, 0, w, h).data;
}

/** Three grey pictures below each other become red, green and blue of one. */
function bumped(s: Uint8ClampedArray, n: number, at = 0): Uint8Array {
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { out[i * 4] = s[(at + i) * 4]; out[i * 4 + 1] = s[(at + i + n) * 4]; out[i * 4 + 2] = s[(at + i + 2 * n) * 4]; out[i * 4 + 3] = 255; }
  return out;
}
function meanOf(colour: Uint8Array, n: number): [number, number, number] {
  const sum = [0, 0, 0], all = Math.ceil((n * 4) / 28);
  for (let i = 0; i < n * 4; i += 28) for (let k = 0; k < 3; k++) sum[k] += (colour[i + k] / 255) ** 2.2;
  return [sum[0] / all, sum[1] / all, sum[2] / all];
}

/** Either a pair of pictures for every material, or one pair of sheets on which all of them (so many) lie below each other. */
export interface Unpack { size: number; urls: [string, string][]; sheet?: number }

self.onmessage = async ({ data }: MessageEvent<Unpack>) => {
  const { size, urls, sheet } = data, n = size * size, send = (layer: number, colour: Uint8Array, bumps: Uint8Array) => {
    const out: Unpacked = { layer, colour, bumps, mean: meanOf(colour, n) };
    (self as unknown as Worker).postMessage(out, [colour.buffer as ArrayBuffer, bumps.buffer as ArrayBuffer]);
  };
  try {
    if (sheet) {
      const [c, s] = await Promise.all([pixels(urls[0][0], size, size * sheet), pixels(urls[0][1], size, size * 3 * sheet)]);
      for (let k = 0; k < sheet; k++) send(k, new Uint8Array(c.slice(k * n * 4, (k + 1) * n * 4)), bumped(s, n, k * n * 3));
      return;
    }
    // A few at a time: all at once would need a lot of memory.
    let next = 0;
    await Promise.all([0, 1, 2].map(async () => {
      while (next < urls.length) {
        const layer = next++, [c, s] = await Promise.all([pixels(urls[layer][0], size, size), pixels(urls[layer][1], size, size * 3)]);
        send(layer, new Uint8Array(c.buffer), bumped(s, n));
      }
    }));
  } catch (e) { (self as unknown as Worker).postMessage({ error: String(e) }); }
};
