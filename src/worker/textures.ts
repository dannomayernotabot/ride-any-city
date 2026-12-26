// Unpacks the material pictures away from the main thread, so that nothing stutters.
import { ask } from '../shared/ask';

export interface Unpacked { layer: number; colour: Uint8Array; bumps: Uint8Array; /** Mean colour, linear. */ mean: [number, number, number] }

async function pixels(url: string, w: number, h: number): Promise<Uint8ClampedArray> {
  // A number after the address: only this one of the small pictures that lie below each other on a sheet.
  const blob = await ask(url, (r) => r.blob()), part = Number(url.split('#')[1]), high = 256 * h / w, fit: ImageBitmapOptions = part >= 0 ? {} : { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' };
  const b = await createImageBitmap(blob, { ...fit, colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
  if (part >= 0) g.drawImage(b, 0, part * high, 256, high, 0, 0, w, h); else g.drawImage(b, 0, 0);
  b.close();
  return g.getImageData(0, 0, w, h).data;
}

/** The same with a height: two pictures below each other, then two of half the size side by side. */
function raised(s: Uint8ClampedArray, size: number, at = 0): Uint8Array {
  const n = size * size, h = size / 2, out = new Uint8Array(n * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    // Both small pictures use the same four neighbours. Repeat the last row and column at the edge.
    const i = y * size + x, j = (at + 2 * n + (y >> 1) * size + (x >> 1)) * 4;
    const dx = (x & 1) && x < size - 1 ? 4 : 0, dy = (y & 1) && y < size - 1 ? size * 4 : 0;
    out[i * 4] = s[(at + i) * 4]; out[i * 4 + 1] = s[(at + i + n) * 4];
    for (let q = 0; q < 2; q++) {
      const k = j + q * h * 4;
      out[i * 4 + 2 + q] = (s[k] + s[k + dx] + s[k + dy] + s[k + dx + dy]) / 4;
    }
  }
  return out;
}
/** Three grey pictures below each other become red, green and blue of one. */
function bumped(s: Uint8ClampedArray, n: number, at = 0): Uint8Array {
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { out[i * 4] = s[(at + i) * 4]; out[i * 4 + 1] = s[(at + i + n) * 4]; out[i * 4 + 2] = s[(at + i + 2 * n) * 4]; out[i * 4 + 3] = 255; }
  return out;
}
const linear = Float64Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
function meanOf(colour: Uint8Array, n: number): [number, number, number] {
  const sum = [0, 0, 0], all = Math.ceil((n * 4) / 28);
  for (let i = 0; i < n * 4; i += 28) for (let k = 0; k < 3; k++) sum[k] += linear[colour[i + k]];
  return [sum[0] / all, sum[1] / all, sum[2] / all];
}

/** Either a pair of pictures for every material, or one pair of sheets on which all of them (so many) lie below each other. */
export interface Unpack { size: number; urls: [string, string][]; sheet?: number; /** With heights. */ high?: boolean; /** One more for the sharp pictures that are there already, and its place among them. */ at?: number }

self.onmessage = async ({ data }: MessageEvent<Unpack>) => {
  const { size, urls, sheet, high } = data, n = size * size, tall = size * (high ? 2.5 : 3), slopes = (s: Uint8ClampedArray, k = 0) => (high ? raised(s, size, k * size * tall) : bumped(s, n, k * size * tall)), send = (layer: number, colour: Uint8Array, bumps: Uint8Array) => {
    const out: Unpacked = { layer, colour, bumps, mean: meanOf(colour, n) };
    (self as unknown as Worker).postMessage(out, [colour.buffer as ArrayBuffer, bumps.buffer as ArrayBuffer]);
  };
  try {
    if (sheet) {
      const [c, s] = await Promise.all([pixels(urls[0][0], size, size * sheet), pixels(urls[0][1], size, tall * sheet)]);
      for (let k = 0; k < sheet; k++) send(k, new Uint8Array(c.slice(k * n * 4, (k + 1) * n * 4)), slopes(s, k));
      return;
    }
    // A few at a time: all at once would need a lot of memory.
    let next = 0;
    await Promise.all([0, 1, 2].map(async () => {
      while (next < urls.length) {
        const layer = next++;
        if (!urls[layer][0]) { send(layer, new Uint8Array(n * 4).fill(188), new Uint8Array(n * 4).map((_, i) => [128, 128, 225, 255][i & 3])); continue; }
        const [c, s] = await Promise.all([pixels(urls[layer][0], size, size), pixels(urls[layer][1], size, tall)]);
        send(layer, new Uint8Array(c.buffer), slopes(s));
      }
    }));
  } catch (e) { (self as unknown as Worker).postMessage({ error: String(e) }); }
};
