// Makes the pictures in src/assets/ground from scanned surfaces (all CC0), for the ground up close: src/scene/ground.ts reads them.
//
//   node tools/pack-ground.mjs <folder>
//
// The folder holds one subfolder for each name in FROM with c.jpg (colour), n.jpg (slope, green upward), r.jpg (roughness), d.jpg (height) and a.jpg (occlusion).
// Needs ffmpeg and cwebp. For every surface it writes
//   <name>-c.webp  the colour, darkened where little light gets in, without its large blotches: those give away that a picture repeats
//   <name>-n.webp  grey, below each other: slope to the right, slope upward, and at half the size roughness beside height
// and all of them once more, small, on two sheets that are loaded first: small-c.webp and small-n.webp.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const from = process.argv[2], to = 'src/assets/ground', N = 1024, H = N / 2, S = 256;
/** The scan, and how large blotches may be, as a part of the picture. In the order of SOILS in src/scene/ground.ts. */
const FROM = {
  asphalt: ['asphalt_pit_lane', 0.05], concrete: ['asphalt_06', 0.08], brick: ['brick_pavement_02', 0.2], grass: ['Grass004', 0.12], earth: ['mud_forest', 0.16],
  leaves: ['forest_floor', 0], gravel: ['low_tide_rocks', 0.1], litter: ['forest_leaves_03', 0.15], mulch: ['wood_chip_path', 0.09],
};
const tmp = mkdtempSync(join(tmpdir(), 'ground-'));
mkdirSync(to, { recursive: true });
const raw = (f, w, h, fmt) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `scale=${w}:${h}:flags=area,format=${fmt}`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 });
const webp = (px, w, h, fmt, q, out) => {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', fmt, '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', join(tmp, 'x.png')], { input: px });
  execFileSync('cwebp', ['-quiet', '-q', `${q}`, '-m', '6', ...(fmt === 'gray' ? [] : ['-sharp_yuv']), join(tmp, 'x.png'), '-o', out]);
};
/** The mean around each point, three times over, across the edges of the picture as it repeats. */
function blur(a, n, r) {
  let v = Float32Array.from(a);
  for (let pass = 0; pass < 3; pass++) for (const [step, line] of [[1, n], [n, 1]]) {
    const o = new Float32Array(v.length);
    for (let l = 0; l < n; l++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += v[l * line + ((k + n) % n) * step];
      for (let k = 0; k < n; k++) { o[l * line + k * step] = sum / (2 * r + 1); sum += v[l * line + ((k + r + 1) % n) * step] - v[l * line + ((k - r + n) % n) * step]; }
    }
    v = o;
  }
  return v;
}
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
/** Spread out so that only one in a hundred is beyond black or white. */
function spread(a) {
  const s = Float32Array.from(a).sort(), lo = s[Math.floor(a.length * 0.01)], hi = s[Math.floor(a.length * 0.99)];
  return Uint8Array.from(a, (v) => Math.max(0, Math.min(255, (255 * (v - lo)) / (hi - lo || 1))));
}
function halved(a, n) {
  const m = n / 2, o = new Uint8Array(m * m);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const p = (y * n + x) * 2; o[y * m + x] = (a[p] + a[p + 1] + a[p + n] + a[p + n + 1]) / 4; }
  return o;
}
/**
 * Cuts the fallen leaves out of the ground they lie on. Every leaf gets a number of its own, so that the shader can leave out as many as it likes, whole ones only.
 * Gives the height, which is 0 where there is no leaf, and paints the colour of the nearest leaf around each, for the smaller copies.
 */
function leavesOf(c, d) {
  const n = N * N, flat = blur(d, N, 40), on = new Uint8Array(n), id = new Uint8Array(n), high = new Float32Array(n), seen = new Uint8Array(n), stack = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [c[i * 3], c[i * 3 + 1], c[i * 3 + 2]], most = Math.max(r, g, b), colourful = (most - Math.min(r, g, b)) / (most + 1), up = d[i] - flat[i];
    on[i] = (colourful > 0.62 && most > 70) || (up > 16 && colourful > 0.42) || up > 34 ? 1 : 0;
  }
  // Closes pinholes and removes dust.
  const soft = blur(on, N, 1);
  for (let i = 0; i < n; i++) on[i] = soft[i] > 0.5 ? 1 : 0;
  let many = 0;
  for (let f = 0; f < n; f++) if (on[f] && !seen[f]) {
    let k = 0; stack[k++] = f; seen[f] = 1;
    for (let q = 0; q < k; q++) { const x = stack[q] % N, y = Math.floor(stack[q] / N); for (const [a, b] of [[1, 0], [N - 1, 0], [0, 1], [0, N - 1]]) { const o = ((y + b) % N) * N + ((x + a) % N); if (on[o] && !seen[o]) { seen[o] = 1; stack[k++] = o; } } }
    const own = k < 130 ? 0 : 20 + ((many * 97) % 236);
    if (own) many++;
    for (let q = 0; q < k; q++) { on[stack[q]] = own ? 1 : 0; id[stack[q]] = own; }
  }
  const edge = blur(on, N, 1);
  for (let i = 0; i < n; i++) high[i] = on[i] ? Math.min(255, 90 + 165 * Math.max(0, Math.min(1, (d[i] - flat[i] + 10) / 70))) * Math.min(1, edge[i] * 1.4 - 0.4) : 0;
  let left = on;
  for (let step = 0; step < 14; step++) {
    const next = Uint8Array.from(left);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!left[y * N + x]) for (const [a, b] of [[1, 0], [N - 1, 0], [0, 1], [0, N - 1]]) {
      const o = ((y + b) % N) * N + ((x + a) % N), i = y * N + x;
      if (left[o]) { for (let q = 0; q < 3; q++) c[i * 3 + q] = c[o * 3 + q]; id[i] = id[o]; next[i] = 1; break; }
    }
    left = next;
  }
  const all = [0, 1, 2].map((q) => { let s = 0, k = 0; for (let i = 0; i < n; i++) if (on[i]) { s += c[i * 3 + q]; k++; } return s / k; });
  for (let i = 0; i < n; i++) if (!left[i]) for (let q = 0; q < 3; q++) c[i * 3 + q] = all[q];
  console.log('leaves', many);
  return { high, id };
}

const names = Object.keys(FROM), smallC = Buffer.alloc(S * S * 3 * names.length), smallN = Buffer.alloc(S * S * 2.5 * names.length);
for (const [k, name] of names.entries()) {
  const [dir, even] = FROM[name], f = (x) => join(from, dir, `${x}.jpg`), c = Float32Array.from(raw(f('c'), N, N, 'rgb24')), a = raw(f('a'), N, N, 'gray'), nrm = raw(f('n'), N, N, 'rgb24'), d = raw(f('d'), N, N, 'gray');
  let rough = raw(f('r'), H, H, 'gray'), high;
  if (name === 'leaves') { const l = leavesOf(c, d); high = halved(l.high, N); const id = l.id; rough = Uint8Array.from({ length: H * H }, (_, i) => id[(Math.floor(i / H) * N + (i % H)) * 2]); }
  else {
    for (let i = 0; i < N * N * 3; i++) c[i] *= 0.45 + (0.55 * a[Math.floor(i / 3)]) / 255;
    if (even) for (let q = 0; q < 3; q++) {
      const one = Float32Array.from({ length: N * N }, (_, i) => c[i * 3 + q]), all = mean(one), wide = blur(one, N, Math.round((even * N) / 2));
      for (let i = 0; i < N * N; i++) c[i * 3 + q] = Math.min(255, (one[i] * all) / Math.max(4, wide[i]));
    }
    const wide = even ? blur(d, N, Math.round((even * N) / 2)) : d.map(() => 0);
    high = halved(spread(Float32Array.from(d, (v, i) => v - wide[i])), N);
  }
  // The roughness of asphalt says little. Its place is taken by a net of cracks, 255 where the ground is whole.
  if (name === 'asphalt') rough = halved(spread(raw(join(from, 'cracked_concrete', 'd.jpg'), N, N, 'gray')), N);
  const colour = Buffer.from(Uint8Array.from(c)), all = Buffer.alloc(N * N * 2.5);
  const bare = (i) => name === 'leaves' && !high[(Math.floor(i / N) >> 1) * H + ((i % N) >> 1)];
  for (let i = 0; i < N * N; i++) { all[i] = bare(i) ? 128 : nrm[i * 3]; all[N * N + i] = bare(i) ? 128 : nrm[i * 3 + 1]; }
  for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) { all[N * N * 2 + y * N + x] = rough[y * H + x]; all[N * N * 2 + y * N + H + x] = high[y * H + x]; }
  webp(colour, N, N, 'rgb24', 70, `${to}/${name}-c.webp`);
  webp(all, N, N * 2.5, 'gray', { leaves: 74, asphalt: 62, concrete: 62, brick: 62 }[name] ?? 50, `${to}/${name}-n.webp`);
  const down = (px, w, h, W, G, fmt) => execFileSync('ffmpeg', ['-v', 'error', '-f', 'rawvideo', '-pix_fmt', fmt, '-s', `${w}x${h}`, '-i', '-', '-vf', `scale=${W}:${G}:flags=area`, '-f', 'rawvideo', '-pix_fmt', fmt, '-'], { input: px, maxBuffer: 1 << 26 });
  down(colour, N, N, S, S, 'rgb24').copy(smallC, k * S * S * 3);
  down(all, N, N * 2.5, S, S * 2.5, 'gray').copy(smallN, k * S * S * 2.5);
}
webp(smallC, S, S * names.length, 'rgb24', 68, `${to}/small-c.webp`);
webp(smallN, S, S * 2.5 * names.length, 'gray', 50, `${to}/small-n.webp`);
rmSync(tmp, { recursive: true });
let sum = 0;
for (const f of readdirSync(to)) { const s = statSync(join(to, f)).size; sum += s; console.log(f.padEnd(20), Math.round(s / 1024)); }
console.log('all', Math.round(sum / 1024), 'kB');
