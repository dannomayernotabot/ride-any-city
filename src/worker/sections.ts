import type { Sheet } from './survey';
import { spot, type Line } from './streets';
import { lengths, Pieces } from './ways';

/** One lane between the through lanes. dir is zero where both directions
 * share it. back counts only through lanes against the line of the tile. */
export interface Turn { from: number; till: number; n: number; back: number; dir: number }
/** Width including the buffer, in decimetres. Positive on a side with posts. */
export interface Section { left: number; right: number; lanes: number; stone: boolean; turns?: Turn[]; divided?: boolean; /** Width of the third lane in metres, positive when it serves the right side. */ third?: number }

/** Through lanes on each side, where the split is even. */
function through({ lanes, turn }: { lanes: number; turn: number }) {
  const n = (lanes - (turn ? 1 : 0)) / 2;
  return Number.isInteger(n) && (turn <= 0 || turn === n) ? n : 0;
}

/** The tiles join streets past changes of paving or bike lanes, and may turn them
 * round. Follow the original ways in both directions, ignoring crossing streets. */
export function sections(lines: Line[], sheet: Sheet, size: number, driveLeft: boolean) {
  const [left, right, lanes, stone, one, turn] = ['left', 'right', 'lanes', 'stone', 'one', 'turn'].map(k => sheet.list(k));
  const roads = sheet.shapes('street', size).map(p => ({ p })), pieces = new Pieces(roads, 3, 40);
  function match(l: Line, s: number): (Section & { turn: number }) | undefined {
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
      const code = l.oneway ? 0 : turn[j] || 0;
      found = { left: side > 0 ? 0 : dot < 0 ? right[j] : left[j], right: side < 0 ? 0 : dot < 0 ? left[j] : right[j], lanes: lanes[j], stone: !!stone[j],
        turn: dot >= 0 || !code ? code : code > 0 ? lanes[j] - 1 - code : code === -1 ? -2 : -1 };
    }
    return found;
  }
  return lines.flatMap(l => {
    if (l.rank < 2 || l.rank > 5 || l.ramp || l.lay || l.main || l.section) return [l];
    const n = Math.ceil(l.len / 6), step = l.len / n, parts: Line[] = [];
    let a = 0, start = 0, last = match(l, step / 2), turns: Turn[] = [];
    for (let i = 1; i <= n; i++) {
      const next = i < n ? match(l, (i + .5) * step) : undefined;
      const same = i < n && last?.left === next?.left && last?.right === next?.right && last?.stone === next?.stone;
      if (same && last?.turn === next?.turn && ((!last?.turn && !turns.length) || last?.lanes === next?.lanes)) {
        if (last && next) last.lanes = Math.max(last.lanes, next.lanes);
        continue;
      }
      const b = i === n ? l.len : i * step;
      if (last?.turn) {
        const { turn, lanes: n } = last;
        turns.push({ from: start - a, till: b - a, n, back: turn > 0 ? turn : (n - 1) / 2, dir: turn > 0 ? 0 : turn === -1 ? 1 : -1 });
      }
      // Keep the kerbs, bike lanes and traffic on one line through a break
      // in the middle lane. Only the paint changes between the two streams.
      if (same && last && next && through(last) >= 2 && through(last) === through(next)) {
        start = b; last = next;
        continue;
      }
      let part = l;
      if (a || b < l.len) {
        const q = spot(l, a), r = spot(l, b), p = [q.x, q.z, ...l.p.filter((_, k) => l.s[k >> 1] > a + .1 && l.s[k >> 1] < b - .1), r.x, r.z], s = lengths(p);
        part = { ...l, p, s, len: s[s.length - 1], cross: [] };
      }
      if (last) {
        part.section = last;
        if (turns.length) { last.turns = turns; last.lanes = turns[0].n; }
        const space = (Math.abs(last.left) + Math.abs(last.right)) / 20;
        // Two marked lanes with shoulders can be narrower than the class suggests.
        part.half = last.lanes === 2 && !l.oneway && !space && !last.stone ? Math.min(l.half, 4.5) : Math.max(l.half, (last.lanes || (l.oneway ? 1 : 2)) * 1.65 + space);
      }
      parts.push(part);
      start = a = b; last = next; turns = [];
    }
    return parts;
  });
}
