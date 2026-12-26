import type { Sheet } from './survey';
import { spot, type Line } from './streets';
import { lengths, Pieces } from './ways';

/** Width including the buffer, in decimetres. Positive on a side with posts. */
export interface Section { left: number; right: number; lanes: number; stone: boolean; /** Width of the third lane in metres, positive when it serves the right side. */ third?: number }

/** The tiles join streets past changes of paving or bike lanes, and may turn them
 * round. Follow the original ways in both directions, ignoring crossing streets. */
export function sections(lines: Line[], sheet: Sheet, size: number, driveLeft: boolean) {
  const [left, right, lanes, stone, one] = ['left', 'right', 'lanes', 'stone', 'one'].map(k => sheet.list(k));
  const roads = sheet.shapes('street', size).map(p => ({ p })), pieces = new Pieces(roads, 3, 40);
  function match(l: Line, s: number): Section | undefined {
    const { x, z, dx, dz } = spot(l, s), c = pieces.at(x, z);
    let best = 2.4, found;
    for (let i = 0; i < c.length; i += 2) {
      const j = c[i], k = c[i + 1], p = roads[j].p, u = p[k + 2] - p[k], v = p[k + 3] - p[k + 1], d = Math.hypot(u, v);
      const dot = dx * u + dz * v;
      if (!d || Math.abs(dot) < .93 * d) continue;
      const a = x - p[k], b = z - p[k + 1], t = Math.min(1, Math.max(0, (a * u + b * v) / (d * d))), gap = Math.hypot(a - t * u, b - t * v);
      if (gap >= best) continue;
      best = gap;
      const side = driveLeft ? -one[j] : one[j];
      found = { left: side > 0 ? 0 : dot < 0 ? right[j] : left[j], right: side < 0 ? 0 : dot < 0 ? left[j] : right[j], lanes: lanes[j], stone: !!stone[j] };
    }
    return found;
  }
  return lines.flatMap(l => {
    if (l.rank < 2 || l.rank > 5 || l.ramp || l.lay || l.main || l.section) return [l];
    const n = Math.ceil(l.len / 6), step = l.len / n, parts: Line[] = [];
    let a = 0, last = match(l, step / 2);
    for (let i = 1; i <= n; i++) {
      const next = i < n ? match(l, (i + .5) * step) : undefined;
      // A short turn pocket at the lights doesn't move either kerb.
      if (i < n && last?.left === next?.left && last?.right === next?.right && last?.stone === next?.stone) {
        if (last && next) last.lanes = Math.max(last.lanes, next.lanes);
        continue;
      }
      const b = i === n ? l.len : i * step;
      let part = l;
      if (a || b < l.len) {
        const q = spot(l, a), r = spot(l, b), p = [q.x, q.z, ...l.p.filter((_, k) => l.s[k >> 1] > a + .1 && l.s[k >> 1] < b - .1), r.x, r.z], s = lengths(p);
        part = { ...l, p, s, len: s[s.length - 1], cross: [] };
      }
      if (last) {
        part.section = last;
        const space = (Math.abs(last.left) + Math.abs(last.right)) / 20;
        // Two marked lanes with shoulders can be narrower than the class suggests.
        part.half = last.lanes === 2 && !l.oneway && !space && !last.stone ? Math.min(l.half, 4.5) : Math.max(l.half, (last.lanes || (l.oneway ? 1 : 2)) * 1.65 + space);
      }
      parts.push(part);
      a = b; last = next;
    }
    return parts;
  });
}
