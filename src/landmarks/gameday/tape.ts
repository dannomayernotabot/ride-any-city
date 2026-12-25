// All that one hears of the game, put together once by the browser beside the picture and kept on four short reels, together three
// megabytes. Playing a piece of them later costs next to nothing. There are no recordings: every voice is a wave sent through a mouth.

/** Eleven kilohertz of treble are plenty for a stadium. The browser starts a wave only every 128 samples; with this rate a whole
 * second is a multiple of that, and the end of a loop fits its beginning exactly. */
const RATE = 172 * 128;
/** What is on each reel, and how many seconds of it. roar and talk go round and round without a seam. There are several reels
 * because the browser looks at every voice that still waits, again and again. */
const REELS = [{ roar: 7 }, { talk: 6 }, { groan: 1.9, gasp: 1.6, hey: 1.1, call: 1.5, answer: 1.6, horn: 3.6 }, { clap: 0.5, stomp: 0.6, snare: 0.4, bass: 0.7, tom: 0.6, crash: 1.4, hit: 0.5, whistle: 0.8, boot: 0.5, hut: 0.5 }] as const;
type Names<T> = T extends unknown ? keyof T : never;
export type Cut = Names<(typeof REELS)[number]>;
/** Before a loop: what rings on past its end has to be there at its start as well. */
const LEAD = 2;
/** Where each piece begins on its reel, and how long it is. */
export const CUTS = {} as Record<Cut, { reel: number; from: number; long: number }>;
const ENDS = REELS.map((r, reel) => {
  let at = reel < 2 ? LEAD : 0;
  for (const [name, long] of Object.entries(r)) { CUTS[name as Cut] = { reel, from: at, long }; at = Math.round((at + long) * 10) / 10; }
  return at;
});

/** Where a mouth resonates for these vowels. */
const VOWELS = { a: [760, 1180, 2600], o: [500, 900, 2500], e: [540, 1750, 2500], i: [320, 2150, 2900], u: [380, 820, 2300] };
type Vowel = keyof typeof VOWELS;
const any = (from: number, to: number) => from + Math.random() * (to - from);

/** Each yield is a place to stop; after a true there is nothing to do before the next picture. weak: a third of the voices. */
export function* bake(weak: boolean): Generator<boolean, AudioBuffer[]> {
  const reels: AudioBuffer[] = [], many = (n: number) => Math.round(weak ? n / 3 : n), more = weak ? 1.7 : 1;
  const bare = (long: number) => new AudioBuffer({ length: Math.round(RATE * long), sampleRate: RATE });
  let ac!: OfflineAudioContext, bowl!: ConvolverNode, near!: ConvolverNode, mouths!: Record<Vowel, GainNode[]>, crowd!: GainNode, shake: GainNode[] = [];
  const white = bare(3.5);
  { const d = white.getChannelData(0); for (let i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; if (i % 8000 === 7999) yield false; } }
  // Two rooms: the whole bowl for voices and the horn, and a short one for all that knocks.
  const hall = (long: number, fall: number, soft: number) => {
    const b = bare(long), d = b.getChannelData(0);
    for (let i = 0, s = 0; i < d.length; i++) { const t = i / RATE; s += (Math.random() * 2 - 1 - s) * soft; d[i] = s * Math.exp(-t * fall) * Math.min(1, t * 60) * Math.min(1, (long - t) * 20); }
    return b;
  };
  const wide = hall(0.8, 5, 0.4); yield false;
  const tight = hall(0.3, 13, 0.5); yield false;

  const level = (loud: number, ...to: AudioNode[]) => { const g = ac.createGain(); g.gain.value = loud; for (const n of to) g.connect(n); return g; };
  const filter = (type: BiquadFilterType, hz: number, q: number, to: AudioNode) => { const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; };
  const out = (dry: number, room: AudioNode, wet: number) => level(1, level(dry, ac.destination), level(wet, room));
  const mouth = (v: Vowel, size: number, to: AudioNode) => { const m = ac.createGain(); VOWELS[v].forEach((hz, i) => m.connect(filter('bandpass', hz * size, [4, 6, 7][i], level([1, 0.75, 0.4][i], to)))); return m; };
  const thread = () => {
    ac = new OfflineAudioContext(1, Math.round(RATE * ENDS[reels.length]), RATE);
    const room = (b: AudioBuffer) => { const c = ac.createConvolver(); c.buffer = b; c.connect(ac.destination); return c; };
    if (reels.length === 3) { near = room(tight); return; }
    bowl = room(wide); crowd = out(0.5, bowl, 0.9);
    mouths = Object.fromEntries((Object.keys(VOWELS) as Vowel[]).map((v) => [v, [0.88, 0.98, 1.08, 1.2].map((size) => mouth(v, size, crowd))])) as typeof mouths;
    // Nobody who shouts keeps the pitch: four ways to tremble, by about a third of a semitone.
    // Without the silent line to the end they would stand still whenever nobody uses them, and the loops would not fit.
    const mute = level(0, ac.destination);
    shake = [0.1, 0.9, 1.6, 2.4].map((at) => { const s = ac.createBufferSource(), g = level(760, mute); s.buffer = white; s.loop = true; s.loopEnd = reels.length === 1 ? 3 : 3.5; s.connect(filter('lowpass', 45, 0.5, g)); s.start(0, at); return g; });
  };
  /** The browser works alone. Once per picture we look whether it has finished. */
  function* develop() {
    let b: AudioBuffer | undefined;
    void ac.startRendering().then((x) => { b = x; }, (e) => console.warn('game day sound', e));
    while (!b) yield true;
    reels.push(b);
  }

  const start = (at: number) => Math.max(0, Math.round(at * RATE) / RATE);
  /** One wave: its pitch goes evenly through hz, its loudness up, then slowly down, then out. */
  const wave = (to: AudioNode, at: number, long: number, loud: number, hz: number[], rise = 0.2, type: OscillatorType = 'sawtooth') => {
    const o = ac.createOscillator(), g = ac.createGain(), t = start(at);
    o.type = type; hz.forEach((f, i) => { if (i) o.frequency.linearRampToValueAtTime(f, t + (long * i) / (hz.length - 1)); else o.frequency.setValueAtTime(f, t); });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + long * rise); g.gain.linearRampToValueAtTime(loud * 0.6, t + long * Math.max(0.75, rise + 0.05)); g.gain.linearRampToValueAtTime(0, t + long);
    o.connect(g).connect(to); o.start(t); o.stop(t + long); return o;
  };
  /** Somebody. high: a woman or a child. The same pitch always gets the same mouth and tremble, so that a loop fits. */
  const voice = (v: Vowel, high: boolean, at: number, long: number, loud: number, hz: number[], rise?: number) => { const n = Math.floor(hz[0] * 10); shake[n % 4].connect(wave(mouths[v][(high ? 2 : 0) + ((n >> 2) % 2)], at, long, loud, hz, rise).detune); };
  /** A knock: it is there at once and dies away. With hz a tone that sinks, without it noise. */
  const strike = (to: AudioNode, at: number, long: number, loud: number, hz?: [number, number], type: OscillatorType = 'sine') => {
    const g = ac.createGain(), t = start(at), n = hz ? ac.createOscillator() : ac.createBufferSource();
    if (n instanceof OscillatorNode) { n.type = type; n.frequency.setValueAtTime(hz![0], t); n.frequency.exponentialRampToValueAtTime(hz![1], t + long * 0.6); } else { n.buffer = white; n.loop = true; }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.0015); g.gain.exponentialRampToValueAtTime(loud * 0.002, t + long); g.gain.linearRampToValueAtTime(0, t + long + 0.004);
    n.connect(g).connect(to); if (n instanceof OscillatorNode) n.start(t); else n.start(t, any(0, 3)); n.stop(t + long + 0.005);
  };
  /** Somewhere in a loop. What rings over its end is played before its start too. */
  const around = (name: Cut, play: (at: number) => void) => { const { from, long } = CUTS[name], u = start(any(0, long)); play(from + u); if (u > long - LEAD) play(from + u - long); };
  const steady = (name: Cut, to: AudioNode) => { const { from, long } = CUTS[name], s = ac.createBufferSource(); s.buffer = white; s.loop = true; s.loopEnd = long / 2; s.connect(to); s.start(from - LEAD); };
  /** Many people with the same cry. late: how far apart they begin. */
  function* choir(name: Cut, n: number, v: Vowel, long: number, late: number, loud: number, hz: number[], rise: number, wait = 0.02) {
    for (let i = many(n); i--;) {
      const high = Math.random() < 0.4, k = (high ? 1.75 : 1) * any(0.82, 1.2), at = CUTS[name].from + wait + Math.abs(any(-1, 1) * any(0, 1)) * late;
      voice(v, high, at, long * any(0.8, 1.08), loud * any(0.5, 1.2) * more, hz.map((f) => f * k * any(0.97, 1.03)), rise); yield false;
    }
  }

  // The roar: air through sixty thousand throats, and the voices one can tell apart in it.
  thread(); yield false;
  for (const [hz, q, loud] of [[430, 0.7, 0.09], [820, 0.8, 0.12], [1500, 0.9, 0.08], [2900, 0.9, 0.04]]) steady('roar', filter('bandpass', hz, q, level(loud, crowd)));
  steady('roar', filter('lowpass', 150, 0.4, level(0.22, crowd))); yield false;
  for (let i = many(460); i--;) {
    const high = Math.random() < 0.42, hz = high ? any(330, 640) : any(165, 340), v = 'aaaoooeu'[Math.floor(Math.random() * 8)] as Vowel, long = any(0.55, 1.15), loud = 0.11 * any(0.4, 1.2) ** 2 * more, up = any(1.05, 1.3), hold = any(0.96, 1.04);
    around('roar', (at) => voice(v, high, at, long, loud, [hz, hz * up, hz * up * hold, hz * 0.8], 0.25)); yield false;
  }
  for (let i = many(26); i--;) { const hz = any(430, 620); around('roar', (at) => voice('u', true, at, 1.1, 0.14 * more, [hz, hz * 1.7, hz * 1.6, hz * 1.1], 0.3)); yield false; }
  for (let i = many(9); i--;) { const hz = any(1500, 2100), loud = any(0.005, 0.013), long = any(0.4, 0.75); around('roar', (at) => wave(crowd, at, long, loud, [hz, hz * 1.5, hz * 1.35, hz * 0.95], 0.2, 'sine')); yield false; }

  // The talk between the plays: people who say a few syllables, stop, and go on.
  yield* develop(); thread(); yield false;
  steady('talk', filter('bandpass', 420, 0.6, level(0.025, crowd))); steady('talk', filter('bandpass', 900, 0.8, level(0.016, crowd)));
  for (let i = many(120); i--;) {
    const high = Math.random() < 0.45, hz = high ? any(180, 290) : any(95, 165), loud = 0.13 * any(0.3, 1.2) ** 1.5 * more, words = Array.from({ length: Math.round(any(3, 7)) }, () => [any(0.09, 0.22), any(0.85, 1.25), Math.floor(any(0, 5))]);
    around('talk', (at) => { for (const [long, k, v] of words) { if (at > 0) voice('aeiou'[v] as Vowel, high, at, long, loud, [hz * k, hz * k * 1.06, hz * k * 0.9], 0.3); at += long + 0.03; } }); yield false;
  }

  // What they all do together. The call and the answer have no words, only a high and a low cry.
  yield* develop(); thread(); yield false;
  yield* choir('groan', 56, 'o', 1.15, 0.3, 0.13, [235, 245, 205, 165, 145], 0.16);
  yield* choir('gasp', 44, 'u', 0.95, 0.2, 0.15, [175, 215, 270, 310], 0.7);
  yield* choir('hey', 56, 'e', 0.32, 0.06, 0.24, [230, 285, 215], 0.14);
  yield* choir('call', 60, 'i', 0.72, 0.09, 0.2, [235, 262, 262, 250], 0.12);
  yield* choir('answer', 60, 'a', 0.34, 0.08, 0.2, [215, 228, 210], 0.12);
  yield* choir('answer', 60, 'o', 0.42, 0.08, 0.2, [200, 196, 175], 0.12, 0.36);
  // The horn: four pipes, each of two reeds that are not quite in tune.
  const bell = filter('lowpass', 2600, 0.6, filter('peaking', 700, 0.8, out(0.8, bowl, 0.8)));
  for (const hz of [98, 146.8, 196, 246.9]) for (const k of [1, 1.006]) wave(bell, CUTS.horn.from, 2.75, 0.15, [hz * 0.93 * k, ...Array<number>(12).fill(hz * k), hz * 0.96 * k], 0.05);
  yield* develop(); thread(); yield false;

  const palms = [900, 1250, 1700, 2400].map((hz) => filter('bandpass', hz, 1.3, out(0.5, near, 0.6)));
  for (let i = many(90); i--;) { strike(palms[i % 4], CUTS.clap.from + Math.abs(any(-1, 1) * any(0, 1)) * 0.07, any(0.02, 0.05), 0.36 * any(0.4, 1.2) * more); yield false; }
  const floor = out(0.8, near, 0.5), boards = filter('lowpass', 420, 0.7, floor);
  for (let i = many(40); i--;) { const at = CUTS.stomp.from + Math.abs(any(-1, 1) * any(0, 1)) * 0.08, hz = any(62, 98); strike(floor, at, any(0.12, 0.2), 0.09 * more, [hz, hz * 0.6]); strike(boards, at, 0.05, 0.11 * more); yield false; }

  // The drum line.
  const drum = out(0.8, near, 0.5), { snare, bass, tom, crash } = CUTS;
  strike(filter('highpass', 1300, 0.7, drum), snare.from, 0.13, 0.5); strike(drum, snare.from, 0.07, 0.4, [240, 175]); strike(filter('bandpass', 5200, 1, drum), snare.from, 0.035, 0.5);
  strike(drum, bass.from, 0.38, 0.75, [98, 50]); strike(filter('lowpass', 700, 0.8, drum), bass.from, 0.04, 0.7);
  strike(drum, tom.from, 0.26, 0.6, [178, 138]); strike(drum, tom.from, 0.12, 0.22, [330, 270]); strike(filter('bandpass', 1900, 1, drum), tom.from, 0.022, 0.5);
  strike(filter('highpass', 3300, 0.6, drum), crash.from, 1.25, 0.26); for (const hz of [2110, 3170, 4430, 5870, 7390]) strike(drum, crash.from, any(0.5, 1), 0.022, [hz, hz * 0.995], 'square');
  yield false;
  // Shoulder pads and helmets, and the breath that is knocked out of somebody.
  const field = out(1, near, 0.35), shell = filter('bandpass', 2300, 1.4, field), { hit, whistle, boot, hut } = CUTS;
  strike(filter('bandpass', 1150, 0.7, field), hit.from, 0.06, 0.9); strike(field, hit.from, 0.13, 0.55, [135, 70]);
  for (let i = 0; i < 6; i++) strike(shell, hit.from + i * any(0.012, 0.026), any(0.015, 0.035), any(0.25, 0.7) * (1 - i * 0.12));
  wave(mouth('a', 0.92, level(0.5, field)), hit.from + 0.03, 0.17, 0.5, [150, 128, 95], 0.15);
  // A pea in a whistle: it makes the note flutter.
  const flute = wave(field, whistle.from, 0.44, 0.34, [2700, 2980, 2990, 2985, 2820], 0.06, 'sine'), pea = ac.createOscillator(), deep = level(150), breath = filter('bandpass', 3000, 5, level(0.12, field));
  pea.frequency.value = 41; pea.connect(deep).connect(flute.frequency); pea.start(whistle.from); pea.stop(whistle.from + 0.5);
  wave(field, whistle.from, 0.42, 0.1, [3330, 3560, 3560, 3400], 0.06, 'sine'); for (let i = 0; i < 17; i++) strike(breath, whistle.from + 0.01 + i / 41, 0.03, 1.2);
  strike(field, boot.from, 0.14, 0.7, [150, 78]); strike(filter('bandpass', 850, 0.9, field), boot.from, 0.035, 0.9);
  wave(mouth('a', 0.98, field), hut.from, 0.17, 1.1, [185, 205, 160], 0.1);
  yield* develop();
  return reels;
}
