// Reads 8-bit PNGs by hand. Going through a canvas would be shorter, but browsers that protect against
// fingerprinting change canvas pixels a little, and one step in the red channel is a 256 metre cliff.

export interface Png { w: number; h: number; ch: number; px: Uint8Array }

export async function decodePng(buf: ArrayBuffer): Promise<Png> {
  const b = new Uint8Array(buf), v = new DataView(buf);
  let at = 8, w = 0, h = 0, ch = 3;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  while (at + 8 <= b.length) {
    const len = v.getUint32(at), type = String.fromCharCode(b[at + 4], b[at + 5], b[at + 6], b[at + 7]);
    if (type === 'IHDR') {
      w = v.getUint32(at + 8);
      h = v.getUint32(at + 12);
      const kind = b[at + 17];
      if (b[at + 16] !== 8 || (kind !== 2 && kind !== 6) || b[at + 20]) throw new Error('unsupported PNG');
      ch = kind === 6 ? 4 : 3;
    } else if (type === 'IDAT') parts.push(b.slice(at + 8, at + 8 + len));
    else if (type === 'IEND') break;
    at += len + 12;
  }
  const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  return { w, h, ch, px: unfilter(raw, w, h, ch) };
}

export function unfilter(raw: Uint8Array, w: number, h: number, ch: number): Uint8Array {
  const row = w * ch, px = new Uint8Array(row * h);
  for (let y = 0, i = 0; y < h; y++) {
    const f = raw[i++], o = y * row;
    for (let x = 0; x < row; x++, i++) {
      const a = x >= ch ? px[o + x - ch] : 0, u = y ? px[o + x - row] : 0, c = x >= ch && y ? px[o + x - row - ch] : 0;
      let p = 0;
      if (f === 1) p = a;
      else if (f === 2) p = u;
      else if (f === 3) p = (a + u) >> 1;
      else if (f === 4) {
        const q = a + u - c, da = Math.abs(q - a), du = Math.abs(q - u), dc = Math.abs(q - c);
        p = da <= du && da <= dc ? a : du <= dc ? u : c;
      }
      px[o + x] = raw[i] + p;
    }
  }
  return px;
}

let honest: boolean | null = null;
/** Some browsers change the pixels that a page reads from a canvas a little, so that nobody can be recognised by them. */
function canvasIsHonest(): boolean {
  if (honest !== null) return honest;
  const n = 32, g = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true })!, d = new ImageData(n, n);
  for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : (i * 73 + (i >> 5) * 31) & 255;
  g.putImageData(d, 0, 0);
  const back = g.getImageData(0, 0, n, n).data;
  return (honest = d.data.every((v, i) => v === back[i]));
}
interface Frame { format: string | null; codedWidth: number; codedHeight: number; allocationSize(): number; copyTo(to: Uint8Array): Promise<unknown>; close(): void }
type Decoder = new (o: object) => { decode(): Promise<{ image: Frame }>; close(): void };

/** Reads a WebP picture that was packed without loss, value by value. */
export async function decodeWebp(buf: ArrayBuffer): Promise<Png> {
  if (String.fromCharCode(...new Uint8Array(buf, 12, 4)) !== 'VP8L') throw new Error('unsupported WebP');
  const Reader = (globalThis as unknown as { ImageDecoder?: Decoder }).ImageDecoder;
  if (Reader) try {
    const d = new Reader({ data: buf.slice(0), type: 'image/webp', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), { image: f } = await d.decode();
    const w = f.codedWidth, h = f.codedHeight, kind = f.format ?? '', px = new Uint8Array(f.allocationSize());
    await f.copyTo(px);
    f.close();
    d.close();
    if (px.length === w * h * 4 && /^(RGB|BGR)[AX]$/.test(kind)) {
      if (kind[0] === 'B') for (let i = 0; i < px.length; i += 4) { const b = px[i]; px[i] = px[i + 2]; px[i + 2] = b; }
      return { w, h, ch: 4, px };
    }
  } catch { /* the canvas below can do it as well */ }
  if (!canvasIsHonest()) throw new Error('this browser does not tell pixels as they are');
  const b = await createImageBitmap(new Blob([buf], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), g = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true })!;
  g.drawImage(b, 0, 0);
  return { w: b.width, h: b.height, ch: 4, px: new Uint8Array(g.getImageData(0, 0, b.width, b.height).data.buffer) };
}
