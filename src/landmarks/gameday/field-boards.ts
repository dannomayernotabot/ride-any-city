import { LINE, type Spot, WING } from './field-ink';
import { DOWN, type Face, FX, type Paint, type Sheet, type Signs } from './field-print';
import { MIDDLE } from './field-walls';
import { COLOURS, type Event, type Game, NAMES, zOf } from './types';

// The two boards and the scores in the middle of the long sides. They are written anew only when something on them changes, which
// is once a second while the clock runs. What moves on them, moves in the shader.

const { navy, green, white } = COLOURS, RED = 0x5c0d17, NIGHT = 0x050b16, AMBER = 0xffc53d;
const led = (base: number, fill = white, trim = base, fx: number = FX.led): Paint => ({ base, trim, fill, fx });
const HOME = led(navy, white), AWAY = led(RED, white), DARK = led(NIGHT, white), LIME = led(green, navy), CLOCK = led(NIGHT, AMBER), PALE = led(NIGHT, green), CHEER = led(0x0a2f5c, white, green, FX.flash), GRIEF = led(RED, white);
const QUARTER = ['1ST', '2ND', '3RD', '4TH', 'OT'], DOWNS = ['1ST', '2ND', '3RD', '4TH'];
/** What a board shows for a while after something great: two lines, how long, and for whom. */
interface Cheer { lines: [string, string]; until: number; good: boolean }

export class Boards {
  private last = ''; private cheer: Cheer | null = null; private first = -1; private from: number;
  /** Whether the picture of the camera can be seen just now. */ live = false;
  constructor(private sheet: Sheet, private signs: Signs, private game: Game) { this.from = sheet.n; }

  private hear(e: Event) {
    const { t } = this.game, good = e.good === 'home', say = (a: string, b: string, long: number) => { this.cheer = { lines: [a, b], until: t + long, good }; };
    if (e.what === 'touchdown') say('TOUCHDOWN', good ? NAMES.home : NAMES.away, 6.5);
    else if (e.what === 'fieldgoal') say('IT IS GOOD!', good ? NAMES.home : NAMES.away, 7);
    else if (e.what === 'steal') say(good ? 'OUR BALL!' : 'TURNOVER', good ? NAMES.home : NAMES.away, 5);
    else if (e.what === 'sack' && good) say('SACK!', '12', 4);
    else if (e.what === 'miss' && good) say('NO GOOD!', '12', 5);
    else if (e.what === 'first' && good) { this.first = t + 6; if (!this.cheer) say('FIRST DOWN', 'SEATTLE', 3.5); }
    else if (e.what === 'safety') say('SAFETY', 'TWO POINTS', 5);
    else if (e.what === 'timeout') say('TIMEOUT', NAMES[e.good], 5);
    else if (e.what === 'final') this.cheer = null;
    else if (e.what === 'flag') say('FLAG', 'ON THE PLAY', 3.5);
  }

  /** True when there is something new to send to the card. */
  update(): boolean {
    const { game: g, signs: s } = this; for (const e of g.events) this.hear(e);
    if (this.cheer && g.t > this.cheer.until) this.cheer = null;
    const loud = !this.cheer && g.has === 'away' && (g.phase === 'set' || g.phase === 'huddle' || (g.phase === 'play' && g.thrill > 0.5)), c = this.cheer;
    // The line around the stands says one thing at a time.
    const great = c?.good ? { TOUCHDOWN: LINE.score, 'IT IS GOOD!': LINE.good, 'OUR BALL!': LINE.ours }[c.lines[0]] : undefined, final = g.phase === 'final';
    const row = great ?? (final ? (g.home > g.away ? LINE.won : LINE.lost) : g.raise >= 0 ? LINE.flag : loud ? (g.down === 3 ? LINE.third : LINE.noise) : g.kind === 'kickoff' && g.phase !== 'dead' ? LINE.kick : g.t < this.first ? LINE.first : g.phase === 'set' && g.has === 'home' && g.down > 1 ? LINE.hush : Math.floor(g.t / 20) % 2 ? LINE.proud : LINE.calm);
    s.uRow.value = row; const [base, trim, fill] = s.uRun.value, party = great !== undefined || row === LINE.won, noisy = row === LINE.noise || row === LINE.third, beat = party && Math.floor(g.t * 2.5) % 2 === 1;
    base.setHex(beat || noisy ? green : navy); trim.setHex(beat || noisy ? white : 0x2f5d1c); fill.setHex(beat || noisy ? navy : white);
    s.uPlay.value.set(g.ball.x, g.ball.z, g.thrill, s.uPlay.value.w); s.uDown.value.set(zOf(g.spot), zOf(g.line), g.way, g.has === 'home' ? 1 : -1);
    const key = `${g.home} ${g.away} ${g.quarter} ${Math.ceil(g.clock)} ${g.down} ${g.togo} ${Math.round(g.spot)} ${g.has} ${loud} ${c?.lines ?? ''} ${g.phase} ${g.hurry} ${g.rests.home}${g.rests.away} ${g.raise >= 0}`;
    if (key === this.last) return false;
    this.last = key; this.sheet.n = this.from; this.write(loud); return true;
  }

  private write(loud: boolean) {
    const { game: g, cheer: c, sheet: s } = this, left = Math.max(0, Math.ceil(g.clock)), clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, final = g.phase === 'final', won = g.home > g.away, quarter = final ? 'FINAL' : QUARTER[Math.min(4, Math.max(0, g.quarter - 1))];
    // How long they still have until they must play. Nobody counts while they do.
    const hurry = g.phase === 'huddle' || g.phase === 'set' || g.phase === 'dead' ? `:${String(g.hurry).padStart(2, '0')}` : ' ', HURRY = led(NIGHT, g.hurry > 5 ? AMBER : 0xff3b2a);
    const goal = g.way > 0 ? g.line >= 100 : g.line <= 0, down = final ? 'GOOD GAME' : g.kind === 'kickoff' || (g.phase === 'party' && g.kind === 'goal') ? 'KICKOFF' : g.phase === 'party' || (g.kind === 'goal' && !g.togo) ? 'EXTRA POINT' : `${DOWNS[Math.min(3, Math.max(0, g.down - 1))]} & ${goal ? 'GOAL' : Math.max(1, Math.round(g.togo))}`, spot = final ? 'THANK YOU 12' : `BALL ON ${Math.round(Math.min(g.spot, 100 - g.spot))}`;
    const wings = (f: Face, x: number, y: number, w: number, h: number, p: Paint) => { const one = Math.min(w / 2, h * 1.14), room = w / 2 - one, tall = one / 1.143, rest = (h - tall) / 2; s.put(f, x, y, w, rest, p); s.put(f, x, y + h - rest, w, rest, p); s.put(f, x, y + rest, room, tall, p); s.put(f, x + w - room, y + rest, room, tall, p); s.picture(f, x + room, y + rest, one, tall, WING as Spot, p, true); s.picture(f, x + room + one, y + rest, one, tall, WING as Spot, p); };
    this.live = false;
    /** The middle of a board: the game, or a message. */
    const middle = (f: Face, x: number, y: number, w: number, h: number, /** How much of the lower line is hidden on both sides. */ less = 0) => {
      if (c) { const p = c.good ? CHEER : GRIEF, q = c.good ? { ...CHEER, fill: green, trim: navy } : p, k = h * 0.56, y2 = y + k, h2 = h - k; s.line(f, x, y, w, k, c.lines[0], k * 0.62, p); s.put(f, x, y2, less, h2, q); s.put(f, x + w - less, y2, less, h2, q); s.line(f, x + less, y2, w - 2 * less, h2, c.lines[1], h2 * 0.5, q); }
      else if (loud && g.phase !== 'play') { s.line(f, x, y, w, h * 0.4, 'MAKE SOME', h * 0.24, { ...DARK, fill: green }); s.line(f, x, y + h * 0.4, w, h * 0.34, 'NOISE', h * 0.27, DARK); s.put(f, x, y + h * 0.74, w, h * 0.26, led(NIGHT, white, NIGHT, FX.meter), [0, 0, 1, 1]); }
      else if (final) { const p = won ? CHEER : GRIEF, k = h * 0.56; s.line(f, x, y, w, k, won ? NAMES.home : NAMES.away, k * 0.62, p); s.put(f, x, y + k, less, h - k, p); s.put(f, x + w - less, y + k, less, h - k, p); s.line(f, x + less, y + k, w - 2 * less, h - k, won ? 'WIN!' : 'WIN', (h - k) * 0.56, won ? { ...CHEER, fill: green, trim: navy } : p); }
      else if (g.raise >= 0) { const k = h * 0.42; s.line(f, x, y, w, k, 'RAISE THE', k * 0.6, CHEER); s.line(f, x, y + k, w, h - k, '12 FLAG', (h - k) * 0.6, { ...CHEER, fill: green, trim: navy }); }
      else if (g.phase === 'break') { const k = h * 0.62; s.line(f, x, y, w, k, '12', k * 0.68, { ...HOME, trim: green }); wings(f, x, y + k, w, h - k, { ...HOME, trim: white, fill: green }); }
      else { this.live = g.phase !== 'huddle' || g.down % 2 === 1; s.put(f, x, y, w, h, led(NIGHT, white, NIGHT, this.live ? FX.feed : FX.track), [0, 0, 1, 1]); }
    };
    /** Name, score, three marks for the timeouts that are left, and a mark for whoever has the ball. */
    const side = (f: Face, x: number, y: number, w: number, h: number, who: 'home' | 'away') => {
      const p = who === 'home' ? HOME : AWAY, a = h * 0.2, b = h * 0.63, m = h * 0.045, y2 = y + a + b - 2 * m, one = w * 0.15, gap = w * 0.06, from = (w - 3 * one - 2 * gap) / 2; s.line(f, x, y, w, a, NAMES[who], a * 0.52, p); s.line(f, x, y + a, w, b - 2 * m, `${g[who]}`, b * 0.68, { ...p, fill: AMBER });
      s.put(f, x, y2, from, m, p); s.put(f, x + w - from, y2, from, m, p); for (let i = 0; i < 3; i++) { const u = x + from + i * (one + gap); s.put(f, u, y2, one, m, i < g.rests[who] ? led(AMBER) : led(NIGHT)); if (i < 2) s.put(f, u + one, y2, gap, m, p); } s.put(f, x, y2 + m, w, m, p);
      s.line(f, x, y + a + b, w, h - a - b, g.has === who ? 'BALL' : ' ', (h - a - b) * 0.46, g.has === who ? LIME : p);
    };
    const rule = (f: Face, x: number, y: number, w: number, h: number) => s.put(f, x, y, w, h, led(green));
    { // the wide one in the south
      const f: Face = { o: [25.5, 46, 106.22], r: [-1, 0, 0], d: DOWN }, H = 14.1, w = 12.2; side(f, 0, 0, w, H, 'home'); rule(f, w, 0, 0.25, H); middle(f, w + 0.25, 0, 51 - 2 * w - 0.5, H); rule(f, 51 - w - 0.25, 0, 0.25, H); side(f, 51 - w, 0, w, H, 'away'); rule(f, 0, H, 51, 0.25);
      const y = H + 0.25, h = 18 - y; if (final) s.line(f, 0, y, 21, h, quarter, 2.2, CLOCK); else { s.line(f, 0, y, 7, h, quarter, 1.7, PALE); s.line(f, 7, y, 9.5, h, clock, 2.2, CLOCK); s.line(f, 16.5, y, 4.5, h, hurry, 1.5, HURRY); } s.line(f, 21, y, 16, h, down, 1.8, DARK); s.line(f, 37, y, 14, h, spot, 1.6, PALE);
    }
    { // the one on the northern tower
      const f: Face = { o: [-12.5, 45.5, -96.72], r: [1, 0, 0], d: DOWN };
      if (c || g.raise >= 0) middle(f, 0, 0, 25, 13, 3.6);
      else {
        side(f, 0, 0, 7.4, 8.4, 'home'); side(f, 17.6, 0, 7.4, 8.4, 'away'); rule(f, 7.4, 0, 0.15, 8.4); rule(f, 17.45, 0, 0.15, 8.4); if (final) middle(f, 7.55, 0, 9.9, 8.4); else { s.line(f, 7.55, 0, 9.9, 4.9, clock, 2.6, CLOCK); s.line(f, 7.55, 4.9, 5.6, 3.5, quarter, 1.7, PALE); s.line(f, 13.15, 4.9, 4.3, 3.5, hurry, 1.4, HURRY); } rule(f, 0, 8.4, 25, 0.2);
        // The two leaning beams hide the lower corners.
        s.put(f, 0, 8.6, 3, 2.5, DARK); s.line(f, 3, 8.6, 10, 2.5, down, 1.3, DARK); s.line(f, 13, 8.6, 9, 2.5, spot, 0.95, PALE); s.put(f, 22, 8.6, 3, 2.5, DARK);
        if (loud) { s.put(f, 0, 11.1, 3.5, 1.9, LIME); s.line(f, 3.5, 11.1, 6.5, 1.9, 'LOUDER', 0.95, LIME); s.put(f, 10, 11.1, 15, 1.9, led(NIGHT, white, NIGHT, FX.meter), [0, 0, 1, 1]); } else s.line(f, 0, 11.1, 25, 1.9, 'GO SEAHAWKS', 1.05, HOME);
      }
    }
    for (const [i, two] of MIDDLE.entries()) for (const [j, { face, long }] of two.entries()) {
      const h = 1.5; s.put(face, j ? long : -0.9, 0, 0.9, h, HOME); s.put(face, j ? long : -0.25, 0, 0.25, h, led(green)); // where the words around it end
      if (j === i % 2) { const a = long / 2; s.line(face, 0, 0, a, h, `SEA ${g.home}`, 0.82, HOME); s.line(face, a, 0, a, h, `VIS ${g.away}`, 0.82, AWAY); }
      else { const a = long * 0.46; s.line(face, 0, 0, a, h, final ? quarter : `${quarter} ${clock}`, 0.78, CLOCK); s.line(face, a, 0, long - a, h, down, 0.78, DARK); }
    }
  }
}
