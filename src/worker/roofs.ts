import { SHINGLE, Surf } from './geom';
import type { Plan } from './grand';
import { areaOf } from './rings';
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
