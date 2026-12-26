import { SHINGLE, Surf } from './geom';
import type { Plan } from './grand';
import { areaOf, inRing } from './rings';
import { type Spot, Trim } from './trim';

// Roofs that slope: hipped ones over small houses, and the steep attics with windows that sit on the town houses of Europe.

/** A roof that slopes to all four sides. y: where the walls end. */
export function hipped(p: Plan, y: number, rise: number, rgb: number, roof: Surf) {
  const over = 0.45, L = p.l + over, W = p.w + over, slope = rise / p.w, low = y - over * slope, R = Math.max(0, p.l - p.w), k = Math.hypot(1, slope);
  const at = (a: number, c: number): [number, number] => [p.x + p.ux * a - p.uz * c, p.z + p.uz * a + p.ux * c], edge = new Trim(roof, []);
  for (const s of [-1, 1]) {
    const nx = -p.uz * s, nz = p.ux * s, [ax, az] = at(-L, W * s), [bx, bz] = at(L, W * s), [cx, cz] = at(R, 0), [dx, dz] = at(-R, 0), v = (x: number, h: number, z: number, u: number, w: number) => roof.vert(x, h, z, (nx * slope) / k, 1 / k, (nz * slope) / k, u, w, rgb, SHINGLE);
    const q = [v(ax, low, az, -L, 0), v(bx, low, bz, L, 0), v(cx, y + rise, cz, R, W * k), v(dx, y + rise, dz, -R, W * k)];
    if (s > 0) roof.quad(q[0], q[1], q[2], q[3]); else roof.quad(q[1], q[0], q[3], q[2]);
    edge.face([ax, low, az], [bx, low, bz], [bx, low - 0.2, bz], [ax, low - 0.2, az], [nx, 0, nz], 0xdedad0);
    // The two short sides.
    const mx = p.ux * s, mz = p.uz * s, [ex, ez] = at(L * s, -W), [fx, fz] = at(L * s, W), [gx, gz] = at(R * s, 0), t = (x: number, h: number, z: number, u: number, w: number) => roof.vert(x, h, z, (mx * slope) / k, 1 / k, (mz * slope) / k, u, w, rgb, SHINGLE);
    const r = [t(ex, low, ez, -W, 0), t(fx, low, fz, W, 0), t(gx, y + rise, gz, 0, W * k)];
    if (s > 0) roof.tri(r[1], r[0], r[2]); else roof.tri(r[0], r[1], r[2]);
    edge.face([ex, low, ez], [fx, low, fz], [fx, low - 0.2, fz], [ex, low - 0.2, ez], [mx, 0, mz], 0xdedad0);
  }
}

/** Leaves out corners that hardly change the outline. */
function plainer(r: number[], by: number): number[] {
  let p = r;
  for (let go = 0; go < 3; go++) {
    const out: number[] = [];
    for (let i = 0; i < p.length; i += 2) {
      const n = p.length, a = out.length ? out.length - 2 : -1, ax = a < 0 ? p[n - 2] : out[a], az = a < 0 ? p[n - 1] : out[a + 1], bx = p[(i + 2) % n], bz = p[(i + 3) % n], l = Math.hypot(bx - ax, bz - az);
      if (l > 0.01 && Math.abs((bx - ax) * (p[i + 1] - az) - (bz - az) * (p[i] - ax)) / l < by && Math.hypot(p[i] - ax, p[i + 1] - az) < l) continue;
      out.push(p[i], p[i + 1]);
    }
    if (out.length === p.length || out.length < 8) break;
    p = out;
  }
  return p;
}
/** The same outline with each side moved into the house by its own distance. Null if a side would vanish. */
export function inset(r: number[], hole: boolean, by: (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => number): { ring: number[]; from: number[]; d: number[] } | null {
  const from = plainer(r, 0.3), n = from.length / 2, turn = (Math.sign(areaOf(from)) || 1) * (hole ? -1 : 1), side: [number, number, number][] = [];
  if (n < 3) return null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, dx = from[j * 2] - from[i * 2], dz = from[j * 2 + 1] - from[i * 2 + 1], l = Math.hypot(dx, dz);
    if (l < 0.05) return null;
    const nx = (dz / l) * turn, nz = (-dx / l) * turn; // out of the house
    side.push([nx, nz, by(from[i * 2], from[i * 2 + 1], from[j * 2], from[j * 2 + 1], nx, nz)]);
  }
  const ring: number[] = [];
  for (let i = 0; i < n; i++) {
    const [ax, az, a] = side[(i + n - 1) % n], [bx, bz, b] = side[i], c = ax * bz - az * bx;
    let x: number, z: number;
    if (Math.abs(c) < 0.12) { const d = Math.max(a, b); x = -(ax + bx) * d * 0.5; z = -(az + bz) * d * 0.5; } else { x = -(a * bz - b * az) / c; z = -(b * ax - a * bx) / c; }
    if (Math.hypot(x, z) > 7) return null;
    ring.push(from[i * 2] + x, from[i * 2 + 1] + z);
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if ((ring[j * 2] - ring[i * 2]) * (from[j * 2] - from[i * 2]) + (ring[j * 2 + 1] - ring[i * 2 + 1]) * (from[j * 2 + 1] - from[i * 2 + 1]) < 0) return null; }
  return { ring, from, d: side.map((s) => s[2]) };
}

/**
 * A steep attic on top of the walls. free: whether nothing stands against this side; street: whether it gets windows.
 * Hands back the outline of its flat top, or null if the plan of the house is too crooked for one.
 */
export function attic(rings: number[][], y: number, high: number, rgb: number, stone: number, bay: number, roof: Surf, trim: Trim, free: (x: number, z: number, nx: number, nz: number) => boolean, street: (x: number, z: number, nx: number, nz: number) => boolean, party: (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => void): number[][] | null {
  // Where the plan has narrow corners, a steeper roof may still fit.
  let lean = high * 0.55, all: ReturnType<typeof inset>[] = [];
  for (let go = 0; ; go++, lean *= 0.55) {
    all = rings.map((r, i) => inset(r, i > 0, (ax, az, bx, bz, nx, nz) => (free((ax + bx) / 2, (az + bz) / 2, nx, nz) ? lean : 0)));
    if (all.every((o) => o) && Math.abs(areaOf(all[0]!.ring)) > Math.abs(areaOf(rings[0])) * 0.3) break;
    if (go > 1) return null;
  }
  const k = Math.hypot(high, lean);
  all.forEach((o) => {
    const { ring, from, d } = o!, n = from.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = from[i * 2], az = from[i * 2 + 1], bx = from[j * 2], bz = from[j * 2 + 1], cx = ring[j * 2], cz = ring[j * 2 + 1], ex = ring[i * 2], ez = ring[i * 2 + 1], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l;
      const turn = (Math.sign(areaOf(from)) || 1) * (o === all[0] ? 1 : -1), nx = uz * turn, nz = -ux * turn;
      if (!d[i]) { party(ax, az, bx, bz, nx, nz); continue; }
      const ny = lean / k, h = high / k, u1 = (cx - ax) * ux + (cz - az) * uz, u0 = (ex - ax) * ux + (ez - az) * uz;
      const v = [roof.vert(ax, y, az, nx * h, ny, nz * h, 0, 0, rgb, SHINGLE), roof.vert(bx, y, bz, nx * h, ny, nz * h, l, 0, rgb, SHINGLE), roof.vert(cx, y + high, cz, nx * h, ny, nz * h, u1, k, rgb, SHINGLE), roof.vert(ex, y + high, ez, nx * h, ny, nz * h, u0, k, rgb, SHINGLE)];
      if (turn > 0) roof.quad(v[1], v[0], v[3], v[2]); else roof.quad(v[0], v[1], v[2], v[3]);
      if (l < 3 || !street((ax + bx) / 2, (az + bz) / 2, nx, nz)) continue;
      const count = Math.floor((l - 1) / bay), q: Spot = { x: ax, z: az, tx: ux, tz: uz, nx, nz };
      for (let c = 0; c < count; c++) {
        const t = l / 2 + (c - (count - 1) / 2) * bay, w = 0.62, y0 = y + 0.25, y1 = y + Math.min(high - 0.25, 2.05);
        trim.box(q, t - w, t + w, y0, y1, -lean, -0.28, stone);
        trim.box(q, t - w - 0.1, t + w + 0.1, y1, y1 + 0.12, -lean - 0.1, -0.16, rgb);
        const pane = (s0: number, s1: number, out: number, tone: number) => { const p = (s_: number, h_: number): [number, number, number] => [ax + ux * (t + s_) - nx * out, h_, az + uz * (t + s_) - nz * out]; trim.face(p(s0, y0 + 0.2), p(s1, y0 + 0.2), p(s1, y1 - 0.12), p(s0, y1 - 0.12), [nx, 0, nz], tone); };
        pane(-w + 0.14, w - 0.14, 0.265, 0x23292e);
        pane(-0.03, 0.03, 0.255, 0xd8d6cf);
      }
    }
  });
  return all.map((o) => o!.ring);
}

/** A roof over one part of a house. into: how it runs into the main roof at its far end (1), its near end (-1), or not at all (0). */
export interface Wing extends Plan { into: number }
/**
 * Cuts an outline with right angles into the boxes that a builder would put roofs on: the main house first, then its wings.
 * A wing has its ridge at right angles to the house, so that its gable looks out to the front, and reaches a little way into the main roof.
 * box: the tightest box around the outline. Gives nothing back if the outline has no right angles.
 */
export function wings(r: number[], area: number, box: Plan, front?: { x: number; z: number }): Wing[] {
  const n = r.length / 2, A: number[] = [], C: number[] = [];
  for (let i = 0; i < n; i++) { const dx = r[i * 2] - box.x, dz = r[i * 2 + 1] - box.z; A.push(dx * box.ux + dz * box.uz); C.push(dz * box.ux - dx * box.uz); }
  let round = 0, square = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) { const da = Math.abs(A[i] - A[j]), dc = Math.abs(C[i] - C[j]), len = Math.hypot(da, dc); round += len; if (Math.min(da, dc) < len * 0.2) square += len; }
  if (square < round * 0.8) return [];
  // Lines that lie close together are one line: a chimney breast or a bay window is no wing.
  const lines = (v: number[]) => { const s = [...v].sort((a, b) => a - b), out: number[][] = []; for (const x of s) if (out.length && x - out[out.length - 1][0] < 0.9) out[out.length - 1].push(x); else out.push([x]); return out.map((g, i) => (i ? g[g.length - 1] : g[0])); };
  const a = lines(A), c = lines(C), ring = A.flatMap((x, i) => [x, C[i]]);
  if (a.length < 2 || c.length < 2 || a.length > 14 || c.length > 14) return [];
  const w = a.length - 1, h = c.length - 1, full: boolean[] = [], taken: boolean[] = new Array(w * h).fill(false);
  let sum = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const on = inRing(ring, (a[i] + a[i + 1]) / 2, (c[j] + c[j + 1]) / 2); full.push(on); if (on) sum += (a[i + 1] - a[i]) * (c[j + 1] - c[j]); }
  if (Math.abs(sum - area) > area * 0.14) return [];
  const out: Wing[] = [], is = (x: number, y: number, what: boolean[]) => { const i = a.findIndex((v, k) => k < w && x >= v && x < a[k + 1]), j = c.findIndex((v, k) => k < h && y >= v && y < c[k + 1]); return i >= 0 && j >= 0 && what[j * w + i]; };
  while (out.length < 7) {
    let best = out.length ? 4.5 : 0, q: number[] | null = null;
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) for (let k = i; k < w && full[j * w + k] && !taken[j * w + k]; k++) for (let l = j; l < h; l++) {
      let all = true;
      for (let m = i; m <= k && all; m++) all = full[l * w + m] && !taken[l * w + m];
      if (!all) break;
      const da = a[k + 1] - a[i], dc = c[l + 1] - c[j], s = da * dc;
      if (s > best && Math.min(da, dc) > 1.3) { best = s; q = [i, k, j, l]; }
    }
    if (!q) break;
    const [i, k, j, l] = q;
    let a0 = a[i], a1 = a[k + 1], c0 = c[j], c1 = c[l + 1], into = 0, along = a1 - a0 >= c1 - c0;
    // On a square main block let the dormers face the street. Roundoff varies with the ride's origin.
    if (!out.length && front && Math.abs((a1 - a0) - (c1 - c0)) < 1e-6)
      along = Math.abs(box.ux * front.x + box.uz * front.z) < .7;
    if (out.length) {
      // Where does it touch what has a roof already?
      const ma = (a0 + a1) / 2, mc = (c0 + c1) / 2, wa = a1 - a0, wc = c1 - c0, side = [is(a1 + 0.2, mc, taken), is(a0 - 0.2, mc, taken), is(ma, c1 + 0.2, taken), is(ma, c0 - 0.2, taken)];
      if ((side[2] || side[3]) && wa < 10.5) { along = false; into = side[2] ? 1 : -1; } else if ((side[0] || side[1]) && wc < 10.5) { along = true; into = side[0] ? 1 : -1; }
      const more = Math.min(4.5, (along ? wc : wa) / 2 + 0.6);
      if (into) { if (along) { if (into > 0) a1 += more; else a0 -= more; } else if (into > 0) c1 += more; else c0 -= more; }
    }
    for (let m = i; m <= k; m++) for (let o = j; o <= l; o++) taken[o * w + m] = true;
    const x = (a0 + a1) / 2, z = (c0 + c1) / 2, at = { x: box.x + box.ux * x - box.uz * z, z: box.z + box.uz * x + box.ux * z, fill: 1, into };
    out.push(along ? { ...at, ux: box.ux, uz: box.uz, l: (a1 - a0) / 2, w: (c1 - c0) / 2 } : { ...at, ux: -box.uz, uz: box.ux, l: (c1 - c0) / 2, w: (a1 - a0) / 2 });
  }
  return out;
}
