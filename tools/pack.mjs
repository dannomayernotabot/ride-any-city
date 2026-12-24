// What tools/people.mjs and tools/cars.mjs share: writing the files that src/scene/pack.ts reads, and the pictures that go with them.
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

/** Collects arrays for one file. put says where each of them is. */
export function packer() {
  const chunks = [];
  let length = 0;
  return {
    put(a) { const pad = (4 - (length % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); length += pad; } const at = length; chunks.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); length += a.byteLength; return [at, a.length]; },
    write(file, head) {
      const text = Buffer.from(JSON.stringify(head)), size = Buffer.alloc(4), fill = Buffer.alloc((4 - (text.length % 4)) % 4, 32);
      size.writeUInt32LE(text.length + fill.length);
      const out = gzipSync(Buffer.concat([size, text, fill, ...chunks]), { level: 9 });
      writeFileSync(file, out);
      console.log(file, (out.length / 1e6).toFixed(2), 'MB, unpacked', (length / 1e6).toFixed(2), 'MB');
    },
  };
}

/** A picture as red, green, blue and alpha, in the size asked for. */
export const picture = (f, w, h = w) => new Uint8Array(execFileSync('ffmpeg', ['-loglevel', 'error', '-i', f, '-vf', `scale=${w}:${h}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 28 }));
export function save(all, w, h, file, quality = 80, alpha = 60) {
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', `${file}.png`], { input: all, stdio: ['pipe', 'ignore', 'ignore'] });
  execFileSync('cwebp', ['-quiet', '-q', String(quality), '-alpha_q', String(alpha), '-exact', '-m', '6', `${file}.png`, '-o', `${file}.webp`]);
  rmSync(`${file}.png`);
}

/** Calls each(k, i) for every point k of the picture that triangle i covers. T: where each vertex lies in the picture, 0 to 1. */
export function covered(index, T, W, H, each) {
  for (let i = 0; i < index.length; i += 3) {
    const v = [index[i], index[i + 1], index[i + 2]], X = v.map((q) => T[q * 2] * W), Y = v.map((q) => T[q * 2 + 1] * H), d = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]);
    if (Math.abs(d) < 1e-6 || Math.max(...X) - Math.min(...X) > W * 0.45) continue;
    for (let y = Math.max(0, Math.floor(Math.min(...Y) - 0.5)); y <= Math.min(H - 1, Math.max(...Y)); y++) for (let x = Math.max(0, Math.floor(Math.min(...X) - 0.5)); x <= Math.min(W - 1, Math.max(...X)); x++) {
      const px = x + 0.5, py = y + 0.5, s = ((px - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (py - Y[0])) / d, t = ((X[1] - X[0]) * (py - Y[0]) - (px - X[0]) * (Y[1] - Y[0])) / d;
      if (s >= -0.02 && t >= -0.02 && s + t <= 1.02) each(y * W + x, i);
    }
  }
}
/** Whatever lies between the pieces of a picture takes on the colour next to it, so that no dark seams show from afar. */
export function spread(all, cover, W, H, rings, may = () => true, alphaToo = () => true) {
  let edge = [];
  for (let k = 0; k < W * H; k++) if (cover[k]) edge.push(k);
  for (let ring = 0; ring < rings && edge.length; ring++) {
    const next = [];
    for (const k of edge) { const x = k % W; for (const e of [x ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) if (e >= 0 && e < W * H && !cover[e] && may(k, e)) { cover[e] = 1; const a = all[e * 4 + 3]; all.copyWithin(e * 4, k * 4, k * 4 + 4); if (!alphaToo(e)) all[e * 4 + 3] = a; next.push(e); } }
    edge = next;
  }
}
