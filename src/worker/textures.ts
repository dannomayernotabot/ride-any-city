// Unpacks the material pictures away from the main thread, so that nothing stutters.
export interface Unpacked { layer: number; colour: Uint8Array; bumps: Uint8Array; /** Mean colour, linear. */ mean: [number, number, number] }

async function pixels(url: string, w: number, h: number): Promise<Uint8ClampedArray> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} for ${url}`);
  const b = await createImageBitmap(await r.blob(), { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
  g.drawImage(b, 0, 0);
  b.close();
  return g.getImageData(0, 0, w, h).data;
}

self.onmessage = async ({ data }: MessageEvent<{ size: number; urls: [string, string][] }>) => {
  const { size, urls } = data, n = size * size;
  try {
    // A few at a time: all at once would need a lot of memory.
    let next = 0;
    await Promise.all([0, 1, 2].map(async () => {
      while (next < urls.length) {
        const layer = next++, [c, s] = await Promise.all([pixels(urls[layer][0], size, size), pixels(urls[layer][1], size, size * 3)]);
        const colour = new Uint8Array(c.buffer), bumps = new Uint8Array(n * 4), sum = [0, 0, 0];
        for (let i = 0; i < n; i++) { bumps[i * 4] = s[i * 4]; bumps[i * 4 + 1] = s[(i + n) * 4]; bumps[i * 4 + 2] = s[(i + 2 * n) * 4]; bumps[i * 4 + 3] = 255; }
        for (let i = 0; i < n * 4; i += 28) for (let k = 0; k < 3; k++) sum[k] += (colour[i + k] / 255) ** 2.2;
        const all = Math.ceil((n * 4) / 28), out: Unpacked = { layer, colour, bumps, mean: [sum[0] / all, sum[1] / all, sum[2] / all] };
        (self as unknown as Worker).postMessage(out, [colour.buffer, bumps.buffer]);
      }
    }));
  } catch (e) { (self as unknown as Worker).postMessage({ error: String(e) }); }
};
