// Works out what the mountains around a town look like from there, point by point, from the same open heights that the game uses:
//   node tools/ranges.mjs <lat> <lon> <file to write> [folder that keeps what was fetched]
// The game hangs the result far out behind the land. It is not a picture: it says which way each bit of a slope faces, how far away it is
// and whether it is wood, rock or snow, so that any sun can shine on it. Needs ffmpeg.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const [lat, lon, out, keep = '/tmp/heights'] = process.argv.slice(2), LAT = +lat, LON = +lon, rad = Math.PI / 180;
// Seen from this high, from this far out to that far; the earth falls away with a radius a little larger than it has, because air bends the view.
const EYE = 80, FROM = 24000, TO = 175000, EARTH = 7.4e6, N = 8192, DEG = 360 / N, LOW = -0.35, FINE = 2;
mkdirSync(keep, { recursive: true });
const mx = (l) => (l + 180) / 360, my = (l) => (1 - Math.log(Math.tan(l * rad) + 1 / Math.cos(l * rad)) / Math.PI) / 2, MX = mx(LON), MY = my(LAT);
const wide = 40075016 * Math.cos(LAT * rad);

const tiles = new Map();
async function fetchTile(z, x, y) {
  const f = `${keep}/${z}-${x}-${y}.png`;
  if (!existsSync(f)) { const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`); if (!r.ok) throw new Error(`${r.status} for ${z}/${x}/${y}`); writeFileSync(f, Buffer.from(await r.arrayBuffer())); }
  const px = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 24 }), h = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) h[i] = Math.max(0, px[i * 3] * 256 + px[i * 3 + 1] + px[i * 3 + 2] / 256 - 32768);
  // The open data has needles in it, a reading or two wide: whatever towers over everything around it is brought down.
  const near = [];
  for (const [ring, over] of [[1, 90], [2, 130]]) for (let j = ring; j < 256 - ring; j++) for (let i = ring; i < 256 - ring; i++) {
    const o = j * 256 + i;
    if (ring === 2 && h[o] > 900) continue;
    near.length = 0;
    for (let b = -ring; b <= ring; b++) for (let a = -ring; a <= ring; a++) if (Math.max(Math.abs(a), Math.abs(b)) === ring) near.push(h[o + b * 256 + a]);
    if (h[o] > Math.max(...near) + over) h[o] = near.sort((p, q) => p - q)[near.length >> 1];
  }
  tiles.set(`${z}/${x}/${y}`, h);
  return h;
}
async function all(z, reach, want) {
  const n = 2 ** z, r = reach / wide, jobs = [];
  for (let y = Math.floor((MY - r) * n); y <= Math.floor((MY + r) * n); y++) for (let x = Math.floor((MX - r) * n); x <= Math.floor((MX + r) * n); x++) {
    const dx = Math.max(0, Math.abs((x + 0.5) / n - MX) - 0.5 / n), dy = Math.max(0, Math.abs((y + 0.5) / n - MY) - 0.5 / n);
    if (Math.hypot(dx, dy) < r && (!want || want(x, y))) jobs.push([z, x, y]);
  }
  for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map((j) => fetchTile(...j)));
  return jobs.length;
}
// Coarse heights everywhere, finer ones where there are mountains.
const coarse = await all(9, TO);
const high = (x, y) => { const h = tiles.get(`9/${x >> 1}/${y >> 1}`); if (!h) return false; let m = 0; for (let j = 0; j < 128; j += 4) for (let i = 0; i < 128; i += 4) m = Math.max(m, h[(j + (y & 1) * 128) * 256 + i + (x & 1) * 128]); return m > 900; };
const fine = await all(10, 140000, high);
console.log(`${coarse} coarse and ${fine} fine tiles`);

const at = (z, X, Y) => { const h = tiles.get(`${z}/${X >> 8}/${Y >> 8}`); return h ? h[(Y & 255) * 256 + (X & 255)] : NaN; };
/** The height at a point, softly between four readings. */
function height(X, Y) {
  for (const z of [10, 9]) {
    const s = 2 ** z * 256, x = X * s - 0.5, y = Y * s - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    const v = (at(z, i, j) * (1 - a) + at(z, i + 1, j) * a) * (1 - b) + (at(z, i, j + 1) * (1 - a) + at(z, i + 1, j + 1) * a) * b;
    if (v === v) return v;
  }
  return 0;
}

// Outward along each line of sight: whatever rises above all that came before can be seen.
const CH = 5, cols = [];
let top = 0;
for (let c = 0; c < N * FINE; c++) {
  const az = ((c + 0.5) / FINE) * DEG * rad, sx = Math.sin(az) / wide, sy = -Math.cos(az) / wide, col = [];
  let best = LOW * rad, was = null;
  for (let d = FROM; d < TO; d += Math.max(50, d * 0.0011)) {
    const h = height(MX + sx * d, MY + sy * d), e = Math.atan((h - EYE - (d * d) / (2 * EARTH)) / d);
    if (e > best) { col.push([best, e, d, was ? was[0] : h, h]); best = e; }
    was = [h];
  }
  cols.push(col);
  top = Math.max(top, best / rad);
}
const H = Math.ceil((top + 0.06 - LOW) / DEG), data = new Uint8Array(N * H * CH), sum = new Float32Array(N * H * 6), ridge = new Float32Array(N);
console.log(`up to ${top.toFixed(2)} degrees, ${N} by ${H} points`);
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
for (let c = 0; c < N * FINE; c++) {
  const az = ((c + 0.5) / FINE) * DEG * rad, sx = Math.sin(az) / wide, sy = -Math.cos(az) / wide, x = Math.floor(c / FINE);
  for (const [e0, e1, d] of cols[c]) {
    const X = MX + sx * d, Y = MY + sy * d, g = Math.max(90, d * 0.0011) / wide, h = height(X, Y);
    const dx = (height(X + g, Y) - height(X - g, Y)) / (2 * g * wide), dy = (height(X, Y + g) - height(X, Y - g)) / (2 * g * wide), l = Math.hypot(dx, dy, 1), steep = Math.hypot(dx, dy);
    // It is October and the first snow has fallen. It lies lower on slopes that look north, fills the gullies and slides off the walls.
    const hollow = (height(X + g * 3, Y) + height(X - g * 3, Y) + height(X, Y + g * 3) + height(X, Y - g * 3)) / 4 - h, grain = noise(X * wide / 420, Y * wide / 420);
    const line = h + (dy < 0 ? -1 : 1) * Math.min(1, Math.abs(dy)) * 160 + Math.max(-150, Math.min(220, hollow * 1.6)) + (grain - 0.5) * 260;
    const snow = smooth(1280, 1700, line) * (1 - 0.7 * smooth(0.95, 1.5, steep + (grain - 0.5) * 0.3)), rock = Math.max(smooth(1350, 1800, h + (grain - 0.5) * 300), smooth(0.8, 1.2, steep) * smooth(700, 1200, h));
    const kind = Math.max(snow > 0.02 ? 0.5 + snow / 2 : 0, rock * 0.5);
    // How much of each point of the sheet this bit covers.
    const r0 = (e0 / rad - LOW) / DEG, r1 = (e1 / rad - LOW) / DEG;
    for (let r = Math.max(0, Math.floor(r0)); r <= Math.min(H - 1, Math.floor(r1)); r++) {
      const part = (Math.min(r + 1, r1) - Math.max(r, r0)) / FINE, o = (r * N + x) * 6;
      if (part <= 0) continue;
      sum[o] += part; sum[o + 1] += (-dx / l) * part; sum[o + 2] += (-dy / l) * part; sum[o + 3] += kind * part; sum[o + 4] += Math.log(d / FROM) * part;
    }
    if (c % FINE === 0) ridge[x] = d;
  }
}
// Planes one after the other, each point as the difference to the one before: that packs best.
const plane = (k, f) => { for (let r = 0; r < H; r++) for (let x = 0, last = 0; x < N; x++) { const o = r * N + x, a = sum[o * 6], v = Math.round(Math.min(255, Math.max(0, f(o * 6, a)))); data[k * N * H + o] = (v - last) & 255; last = v; } };
plane(0, (o, a) => a * 255);
plane(1, (o, a) => (a ? (sum[o + 1] / a) * 127 + 128 : 128));
plane(2, (o, a) => (a ? (sum[o + 2] / a) * 127 + 128 : 128));
plane(3, (o, a) => (a ? (sum[o + 3] / a) * 255 : 0));
plane(4, (o, a) => (a ? (sum[o + 4] / a / Math.log(TO / FROM)) * 255 : 255));
// The sheet hangs where the highest ridges are, so that it shifts against the city as they do. One distance for each of 512 strips.
const S = 512, hang = [...Array(S)].map((_, s) => { const part = [...ridge.slice((s * N) / S, ((s + 1) * N) / S)].filter(Boolean).sort((a, b) => a - b); return part[part.length >> 1] || TO; });
const soft = hang.map((_, s) => { let t = 0; for (let k = -3; k <= 3; k++) t += hang[(s + k + S) % S]; return Math.round(t / 7); });
const head = Buffer.from(JSON.stringify({ lat: LAT, lon: LON, eye: EYE, n: N, h: H, low: LOW, step: DEG, from: FROM, to: TO, hang: soft, map: [0, data.length] })), size = Buffer.alloc(4);
size.writeUInt32LE(head.length);
const file = gzipSync(Buffer.concat([size, head, data]), { level: 9 });
writeFileSync(out, file);
console.log(`${out}: ${(file.length / 1024).toFixed(0)} KB`);
// A look at it, without any light, for whoever changes this file.
if (process.env.LOOK) {
  const p = Buffer.alloc(N * H * 3);
  for (let r = 0; r < H; r++) for (let x = 0; x < N; x++) { const o = ((H - 1 - r) * N + x) * 6, a = sum[o], q = (r * N + x) * 3; if (!a) { p[q] = 120; p[q + 1] = 160; p[q + 2] = 210; continue; } const n = [sum[o + 1] / a, sum[o + 2] / a], sun = Math.max(0, n[0] * -0.75 + n[1] * 0.35 + Math.sqrt(Math.max(0, 1 - n[0] ** 2 - n[1] ** 2)) * 0.5) * 1.3 + 0.25, k = sum[o + 3] / a, c = k < 0.5 ? [50 + k * 120, 66 + k * 90, 54 + k * 100] : [110 + (k - 0.5) * 290, 111 + (k - 0.5) * 290, 104 + (k - 0.5) * 300]; for (let i = 0; i < 3; i++) p[q + i] = Math.min(255, (c[i] * sun) * a + [120, 160, 210][i] * (1 - a)); }
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${N}x${H}`, '-i', '-', process.env.LOOK], { input: p });
}
