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
