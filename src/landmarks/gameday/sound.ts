import { mix, smooth } from '../../shared/geo';
import { bake, type Cut, CUTS } from './tape';
import { type Event, type Make, TEMPO } from './types';

// What one hears of the game. The crowd is a loop of the tape that swells and grows brighter with the thrill; everything else is a
// piece of the tape played at the right moment. Nothing is made before the first key or touch, or while the sound is off.

/** How loud the stadium is next to wheels and wind: a touchdown stays just below the jetpack. */
const LOUD = 3;
/** Length of a sixteenth note. */
const STEP = 60 / TEMPO / 4;
/** What the drum lines play, each two bars of sixteen: digits are how hard, letters which drum. In this order: first, second, first, third. */
const GROOVE = [
  { snare: '7..42.6.2.6.42628..42.6.2.6.4848', bass: 'a.....b...c.....a.....b..bc.a.b.', tom: '........................xxyyzzzz' },
  { snare: '6.2.6.2.62426.2.6.2.6.2.62428888', bass: 'a...c...a..a.b..a...c...a..abbcc', tom: '..x...y.....z.....x...y.........' },
  { snare: '2.2.2.2.2.2.2.2.2.2.2.2.24262848', bass: 'a..a..b.........c..c..a.....a...', tom: '........x.x.yyz.........x.y.zz..' },
];
const CLAPS = ['x...x...x.x.x...', 'x.x.x...x.x.x...', 'x...x...x.x.x.x.'];
/** The drum line stands behind the northern end zone, the horn hangs in the north, the red corner sits in the south-east.
 * The other drummers march in a ring on the plaza: see outside-plan.ts. */
const BAND = [-15, -61] as const, STREET = [-30.5, -145.5] as const, TRIO = [-114.6, -128] as const, HORN = [0, -96] as const, RED = [48, 72] as const;
type Tune = 'groove' | 'claps' | 'chant' | 'stomp' | '';

function player(ac: AudioContext, out: GainNode, reels: AudioBuffer[]) {
  const place = ac.createGain(), fans = ac.createGain(), open = ac.createGain(), lines = [place, fans, open], dull = ac.createBiquadFilter(), tone = ac.createBiquadFilter();
  for (const n of lines) { n.gain.value = 0; n.connect(out); } dull.frequency.value = tone.frequency.value = 900; dull.Q.value = tone.Q.value = -3;
  tone.connect(dull).connect(place);
  let joined = true;
  const thread = (name: Cut, side: number, rate: number, to: AudioNode, loop = false) => {
    const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner(), { reel, from, long } = CUTS[name];
    s.buffer = reels[reel]; s.playbackRate.value = rate; s.loop = loop; s.loopStart = from; s.loopEnd = from + long; p.pan.value = side; s.connect(g).connect(p).connect(to);
    return { s, gain: g.gain, from, long };
  };
  /** A crowd that never ends. Every few seconds it goes on at another place of the tape, so that nobody hears it come round. */
  const bed = (name: Cut, side: number, rate: number, to: AudioNode) => {
    const all = ac.createGain(); all.gain.value = 0; all.connect(to);
    let now: ReturnType<typeof thread> | undefined, next = 0;
    return { gain: all.gain, stop(t: number) { now?.s.stop(t); }, go(t: number, speed: number) {
      if (t >= next) {
        const was = now; now = thread(name, side, rate, all, true); next = t + 5 + Math.random() * 6;
        now.gain.setValueAtTime(0, t); now.gain.linearRampToValueAtTime(1, t + 0.7); now.s.start(t, now.from + Math.random() * now.long);
        if (was) { was.gain.setValueAtTime(1, t + 0.3); was.gain.linearRampToValueAtTime(0, t + 1); was.s.stop(t + 1.1); }
      }
      now!.s.playbackRate.setTargetAtTime(rate * speed, t, 0.3);
    } };
  };
  const roar = [bed('roar', -0.8, 0.97, tone), bed('roar', 0.8, 1.02, tone)], talk = [bed('talk', -0.7, 0.96, fans), bed('talk', 0.7, 1.05, fans)];
  for (const t of talk) t.gain.value = 1;
  return {
    place, fans, open, dull, tone, roar, talk,
    /** Plays a piece of the tape. side: -1 left to 1 right. wait: seconds from now. street: outside, with no wall in between. */
    cut(name: Cut, loud: number, side = 0, rate = 1, wait = 0, street = false) {
      if (loud < 0.004) return;
      const { s, gain, from, long } = thread(name, side, rate, street ? open : dull), t = ac.currentTime + 0.005 + Math.max(0, wait), over = t + long / rate;
      gain.setValueAtTime(loud, t); gain.setValueAtTime(loud, over - 0.06); gain.linearRampToValueAtTime(0, over - 0.01); s.start(t, from, long);
    },
    /** One part of the stands cheers alone. */
    cheer(loud: number, side: number, long: number) {
      const { s, gain, from, long: round } = thread('roar', side, 1.04, dull, true), t = ac.currentTime + 0.005;
      gain.setValueAtTime(0, t); gain.linearRampToValueAtTime(loud, t + 0.5); gain.setTargetAtTime(0, t + long * 0.4, long * 0.12); s.start(t, from + Math.random() * round); s.stop(t + long);
    },
    join(on: boolean) { if (on === joined) return; joined = on; for (const n of lines) if (on) n.connect(out); else n.disconnect(); },
    end() {
      const t = ac.currentTime; for (const n of lines) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(0, t, 0.05); }
      for (const b of [...roar, ...talk]) b.stop(t + 0.5);
      setTimeout(() => { for (const n of lines) n.disconnect(); }, 600);
    },
  };
}

export const noise: Make = function* (site) {
  const { game, me } = site, rnd = (a: number, b: number) => a + Math.random() * (b - a);
  let work: ReturnType<typeof bake> | undefined = bake(site.small), reels: AudioBuffer[] | undefined, p: ReturnType<typeof player> | undefined, silent = 0, wait = 0;
  let heat = 0.1, tune: Tune = '', step = 0, count = 0, next = 0, turn = 0, was = '', gasp = 0, huts = 0;
  /** How near something is, and on which side of the rider. far: metres until it is half as loud. */
  const from = (x: number, z: number, far: number): [number, number] => { const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz); return [1 / (1 + (d / far) ** 1.3), ((dx * Math.cos(me.yaw) + dz * Math.sin(me.yaw)) / (d + 7)) * 0.8]; };
  const at = (name: Cut, loud: number, [x, z]: readonly [number, number], far: number, rate = 1, later = 0, street = false) => { const [k, side] = from(x, z, far); p!.cut(name, loud * k, side, rate, later, street); };
  /** From all around, never twice quite the same. */
  const all = (name: Cut, loud: number, later = 0) => p!.cut(name, loud, rnd(-0.4, 0.4), rnd(0.95, 1.05), later);

  const heard = ({ what, good, x, z }: Event) => {
    const ours = good === 'home', spot = [x, z] as const;
    if (what === 'whistle') at('whistle', 0.2, [x, z + 6], 32, rnd(0.97, 1.03));
    if (what === 'timeout') at('whistle', 0.2, spot, 32, 1.02, 0.4);
    if (what === 'flag') { at('whistle', 0.15, spot, 32, 1.05); at('whistle', 0.15, spot, 32, 1.05, 0.55); all('groan', 0.16, 0.9); }
    if (what === 'snap') at('hit', 0.06, spot, 12, 1.3);
    if (what === 'hit') at('hit', 0.25, spot, 14, rnd(0.82, 1.15));
    if (what === 'sack') at('hit', 0.32, spot, 14, 0.85);
    if (what === 'kick') at('boot', 0.27, spot, 20, rnd(0.92, 1.05));
    if ((what === 'throw' || what === 'kick' || (what === 'hit' && game.thrill > 0.6)) && game.t - gasp > 2) { gasp = game.t; all('gasp', 0.2, 0.1); }
    // Good for the home side: the stands jump up. Good for the others: a groan, and the red corner is alone.
    if (what === 'catch' && ours) heat = Math.max(heat, 0.7);
    if (what === 'first' && ours) { heat = Math.max(heat, 0.55); at('bass', 0.35, BAND, 60, 1, 0.9); at('bass', 0.35, BAND, 60, 1, 0.9 + STEP * 4); all('hey', 0.22, 0.9 + STEP * 8); all('clap', 0.3, 0.9 + STEP * 8); }
    const big = { touchdown: 1, steal: 0.95, fieldgoal: 0.88, sack: 0.86, miss: 0.8, drop: 0.45, safety: 0.95, final: 1 }[what as string];
    if (!big) return;
    if (ours) heat = Math.max(heat, big); else { heat *= 0.6; all('groan', 0.3 * big, 0.12); if (big > 0.6) p!.cheer(0.2 * big, from(...RED, 1)[1], 6 * big); }
    if (ours && (what === 'touchdown' || what === 'fieldgoal')) at('crash', 0.3, BAND, 60, 1, 0.5);
    if (what === 'final') for (const t of [0, 0.7, 1.4]) at('whistle', 0.2, spot, 32, 0.98, t);
    if (ours && what === 'final') for (const t of [1.2, 5.2, 12]) at('horn', 0.42, HORN, 300, 1, t);
    if (ours && what === 'touchdown') { at('horn', 0.42, HORN, 300, 1, 1.1); at('horn', 0.36, HORN, 300, 1, 4.9); }
  };

  /** What the stands and the drum line play now. The home crowd is still while its own side has the ball, and stamps at the visitors. */
  const choose = (): Tune => {
    const { phase, has, since, mood, down } = game;
    if (phase === 'break' || ((phase === 'party' || phase === 'final') && mood > 0 && since > 2.6)) return 'groove';
    if (phase === 'set') return has === 'away' && down > 1 ? 'stomp' : '';
    return phase === 'huddle' && since > 0.8 ? (['chant', 'claps', 'groove'] as const)[turn % 3] : '';
  };
  const drums = (n: number, loud: number, where: readonly [number, number], far: number, late: number, street = false) => {
    const s = n % 32, { snare, bass, tom } = GROOVE[[0, 1, 0, 2][(n >> 5) % 4]], low = 'abc'.indexOf(bass[s]), high = 'xyz'.indexOf(tom[s]), hard = (Number(snare[s]) || 0) / 8;
    if (hard) at('snare', 0.27 * loud * hard * hard, where, far, rnd(0.98, 1.02), late, street);
    if (low >= 0) at('bass', 0.36 * loud, where, far * 1.3, [1, 1.19, 0.84][low], late, street);
    if (high >= 0) at('tom', 0.3 * loud, where, far, [1.33, 1.12, 0.89][high], late, street);
    if (n % 64 === 0) at('crash', 0.16 * loud, where, far, 1, late, street);
  };
  const beat = (late: number) => {
    const s = step % 32;
    if (tune === 'groove') {
      const loud = game.phase === 'huddle' ? 0.7 : 1;
      drums(step, loud, BAND, 45, late);
      if (s % 8 === 4 && loud === 1) all('clap', 0.25, late);
    } else if (tune === 'claps') {
      if (CLAPS[turn % CLAPS.length][s % 16] === 'x') all('clap', 0.3, late);
      if (s % 8 === 0) { all('stomp', 0.34, late); at('bass', 0.3, BAND, 60, 1, late); }
      if (s % 16 === 12) all('hey', 0.18, late);
    } else if (tune === 'chant') {
      // One end calls, the other answers, louder each time.
      const loud = 0.22 + Math.min(3, step >> 5) * 0.04;
      if (s === 0) at('call', loud, [0, -90], 180, 1, late); else if (s === 16) at('answer', loud * 1.2, [0, 90], 180, 1, late);
      if (s === 12 || s === 28 || s === 30) at('bass', 0.3, BAND, 60, 1, late);
    } else if (step % 2 === 0) all('stomp', Math.min(0.36, 0.12 + step * 0.012), late + rnd(0, 0.02));
  };
  /** People on their way and at their grills: on the plaza, the lot and the avenue. */
  const street = () => (1 - smooth(6, 40, me.y)) * Math.max(1 - smooth(2, 60, Math.hypot(Math.max(0, Math.abs(me.x + 8) - 88), Math.max(0, Math.abs(me.z + 192) - 60))), 0.8 * (1 - smooth(8, 55, Math.hypot(me.x + 121, Math.max(0, Math.abs(me.z) - 240)))));

  yield;
  return {
    update(dt) {
      const bus = site.sound?.effects();
      // Off, or the browser has not let it start yet: let what there is fade, then take it off the line.
      if (!bus || bus.ac.state !== 'running') { if (p && (silent += dt) > 0.4) p.join(false); return; }
      if (!reels) {
        // Half a millisecond per picture until all is laid out. The rest happens beside the picture.
        for (const start = performance.now(); work && performance.now() - start < 0.5;) { const r = work.next(); if (r.done) { work = undefined; reels = r.value; } else if (r.value) break; }
        return;
      }
      p ??= player(bus.ac, bus.out, reels); p.join(true); silent = 0;
      const { phase, has, thrill, mood, since, down, wave } = game, ours = has === 'home', now = bus.ac.currentTime;

      // Concrete keeps the high notes in. From above the bowl is open, and far away the air is dull too. At high speed the wind in the ears covers some of it.
      const wall = smooth(0.55, 1.05, ((me.x / 114) ** 4 + (me.z / 128) ** 4) ** 0.25) * (1 - 0.75 * smooth(20, 60, me.y)), d = Math.hypot(Math.max(0, Math.abs(me.x) - 100), Math.max(0, Math.abs(me.z) - 112), Math.max(0, me.y - 45));
      const loud = ((1 - 0.45 * wall) / (1 + (d / 160) ** 1.5)) * (1 - smooth(600, 880, me.away)) * (1 - 0.36 * smooth(5, 17, Math.abs(me.v))), near = loud > 0.02;
      if (was !== phase) { was = phase; huts = 0; if (phase === 'huddle') turn++; }
      if (near) for (const e of game.events) heard(e);
      // The one who starts the play calls twice, waits, and calls again. Only those who are close hear it.
      if (phase === 'set' && since > 1 + Math.floor(huts / 2) * 3.1 + (huts % 2) * 0.55) { huts++; at('hut', 0.2, [0, game.ball.z - game.way * 3], 7, ours ? 1 : 0.92); }

      let want = 0.1 + thrill * (mood < -0.25 ? 0.5 : 0.85);
      if (phase === 'set') want = ours ? want * 0.45 : Math.max(want, 0.52 + 0.1 * Math.min(3, down));
      else if (phase === 'huddle' && !ours && since > 3) want = Math.max(want, 0.38);
      else if ((phase === 'party' || phase === 'final') && mood > 0) want = Math.max(phase === 'final' ? 0.62 : 0.4, 0.98 - since * 0.07);
      else if (game.raise > 0.1) want = 0.55 + 0.45 * game.raise;
      heat += (want - heat) * Math.min(1, dt * (want > heat ? 2.6 : phase === 'set' ? 1.1 : 0.45));

      const wish = choose();
      if (wish !== tune) { tune = wish; step = 0; }
      // A little ahead of the picture. After a long frame the missed notes stay away.
      if (next < now) { const n = Math.ceil((now - next) / STEP); step += n; count += n; next += n * STEP; }
      for (; next < now + 0.14; next += STEP, step++, count++) { if (tune && near) beat(next - now); if (wall > 0.05 && me.away < 420) drums(count, 0.9, Math.hypot(me.x - TRIO[0], me.z - TRIO[1]) < Math.hypot(me.x - STREET[0], me.z - STREET[1]) ? TRIO : STREET, 14, next - now, true); }

      if ((wait -= dt) > 0) return;
      wait = 0.05;
      const k = heat * heat, to = (a: AudioParam, v: number, soft = 0.12) => a.setTargetAtTime(v, now, soft);
      // If nobody asks again, for example while another city loads, it dies away by itself.
      for (const [a, v] of [[p.place.gain, LOUD * loud], [p.fans.gain, 0.45 * (1 - heat * 0.7) * (1 - wall) * loud + 0.4 * street()], [p.open.gain, LOUD * wall]] as const) { a.cancelScheduledValues(now); to(a, v); a.setTargetAtTime(0, now + 1, 0.3); }
      to(p.dull.frequency, mix(9000, 1500, wall) / (1 + d / 350)); to(p.tone.frequency, 900 + 6500 * k);
      // The wave comes past: louder on the side where it is.
      const a = wave * Math.PI * 2, side = wave < 0 ? 0 : from(Math.cos(a) * 80, Math.sin(a) * 90, 1)[1];
      p.roar.forEach((r, i) => { to(r.gain, (0.085 + 0.6 * k) * (1 + 0.16 * Math.sin(game.t * 0.83 + i * 2) + 0.12 * Math.sin(game.t * 2.1 + i * 4)) + 0.17 * Math.max(0, i ? side : -side)); r.go(now, 0.97 + 0.09 * k); });
      for (const t of p.talk) t.go(now, 1);
    },
    close() { work = undefined; p?.end(); p = reels = undefined; },
  };
};
