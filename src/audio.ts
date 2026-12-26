import type { Surface } from './world';
import { clamp, smooth } from './shared/geo';
import { rush } from './scene/rush';

// Browsers that block storage throw as soon as it is touched. Then the choice just isn't remembered.
const remember = (v?: string): string | null => { try { if (v !== undefined) localStorage.setItem('muted', v); return localStorage.getItem('muted'); } catch { return null; } };

/** What there is to hear. push, brake, effort, stand: shares from 0 to 1. sea: how near open water is. */
export interface Heard { depth?: number; skiing?: boolean; edge?: number; v: number; push: number; pace: number; phase: number; brake: number; effort: number; air: boolean; surface: Surface; wet: number; night: number; sea: number; /** Streets with traffic around. */ busy: number; flying: boolean; /** How hard the jetpack pushes, below zero without one, and how high it is. */ jet: number; high: number; outside: boolean }
interface Layer { gain: GainNode; tone: BiquadFilterNode; loud: number }

/** Metres between two joints, and how hard they hit. */
const JOINTS: Partial<Record<Surface, [number, number]>> = { walk: [1.5, 0.5], slabs: [0.46, 0.7], deck: [9, 0.9] };
const CLICKS = 30 / 2.17;

/** All sound is made here from noise and simple waves; there are no recordings. */
export class Sound {
  /** There from the first key or touch on. */ private ac: AudioContext | null = null; /** The same, built ahead. It sleeps until then, and nothing may be played on it: all of that would be heard at once when it wakes. */ private asleep: AudioContext | null = null;
  private out!: GainNode; private echo!: GainNode; private white!: AudioBuffer; private deep!: AudioBuffer; private click!: AudioBuffer;
  private layers: Record<string, Layer> = {};
  private wading = false; private splash = 0; private wheel = 0;
  private hub = 0; private joint = 0; private breath = 0; private gull = 6; private horn = 25; private passing = 8; private whoosh = 0; private drop = 0; private gust = 0; private time = 0; private wasAir = false; private fan = 0; private wasFan = false;
  private whine!: GainNode; private tear!: GainNode; private pipes: { o: OscillatorNode; times: number }[] = [];
  muted = remember() === '1';

  /** Browsers only allow sound after a key or a touch. */
  wake(pictured = true) {
    if (this.ac?.state === 'running') return;
    // Ask for playback in the gesture itself. Making the sounds can wait for the first picture.
    if (pictured) { this.build(); this.ac = this.asleep; }
    else this.open();
    void this.asleep?.resume();
  }
  /** Opening the device can wait behind the graphics card. Give it an idle turn of its own during the flight. */
  open() {
    if (this.asleep || !window.AudioContext) return;
    // With a silent sink and a known rate Chrome needn't wait for the speakers. Select the default output asynchronously.
    const options = { sinkId: { type: 'none' }, sampleRate: 48000 };
    const ac = this.asleep = new AudioContext('setSinkId' in AudioContext.prototype ? options : undefined);
    void ac.suspend();
    if ('setSinkId' in ac && typeof ac.setSinkId === 'function') {
      void ac.setSinkId('').catch((e: unknown) => console.warn('Sound output', e));
    }
  }
  build() {
    this.open();
    const ac = this.asleep;
    if (!ac || this.out) return;
    this.out = ac.createGain();
    this.out.gain.value = this.muted ? 0 : 0.8;
    const press = ac.createDynamicsCompressor(); press.threshold.value = -16; press.ratio.value = 4; press.attack.value = 0.004; press.release.value = 0.2;
    this.out.connect(press).connect(ac.destination);
    // Noise in which every pitch is as loud as the next, and noise that rumbles.
    const noise = (long: number, low: boolean) => { const b = ac.createBuffer(1, ac.sampleRate * long, ac.sampleRate), d = b.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; s = s * 0.985 + w * 0.06; d[i] = low ? s * 2.4 : w; } for (let i = 0, n = Math.floor(ac.sampleRate * 0.05); i < n; i++) { const k = i / n; d[i] = d[i] * k + d[d.length - n + i] * (1 - k); } return b; };
    const white = (this.white = noise(4, false)), brown = (this.deep = noise(7, true));
    this.click = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.009), ac.sampleRate);
    { const d = this.click.getChannelData(0); for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate; d[i] = (Math.sin(t * 6.28 * 4300) * 0.6 + Math.sin(t * 6.28 * 7100) * 0.3 + (Math.random() - 0.5) * 0.7) * Math.exp(-t * 900); } }
    // What is far away comes back from the houses.
    const room = ac.createConvolver(), wash = ac.createBuffer(2, ac.sampleRate * 2.2, ac.sampleRate);
    for (const c of [0, 1]) { const d = wash.getChannelData(c); let s = 0; for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate; s += ((Math.random() * 2 - 1) - s) * 0.35; d[i] = s * Math.exp(-t * 2.6) * Math.min(1, t * 24); } }
    room.buffer = wash; this.echo = ac.createGain(); this.echo.gain.value = 0.9; this.echo.connect(room).connect(this.out);

    const layer = (name: string, from: AudioBuffer, type: BiquadFilterType, hz: number, q: number, side = 0) => {
      const s = ac.createBufferSource(), tone = ac.createBiquadFilter(), gain = ac.createGain(), pan = ac.createStereoPanner();
      s.buffer = from; s.loop = true; s.playbackRate.value = 0.9 + Math.random() * 0.2;
      tone.type = type; tone.frequency.value = hz; tone.Q.value = q; gain.gain.value = 0; pan.pan.value = side;
      s.connect(tone).connect(gain).connect(pan).connect(this.out);
      s.start(0, Math.random() * 3);
      this.layers[name] = { gain, tone, loud: 0 };
    };
    layer('windL', white, 'bandpass', 420, 0.7, -0.75); layer('windR', white, 'bandpass', 460, 0.7, 0.75); layer('gale', brown, 'lowpass', 160, 0.3);
    layer('roll', brown, 'lowpass', 260, 0.5); layer('hum', white, 'bandpass', 620, 0.9); layer('grit', white, 'bandpass', 2100, 0.5); layer('spray', white, 'highpass', 3400, 0.4);
    layer('sand', white, 'bandpass', 2400, .65); layer('slosh', white, 'bandpass', 680, 1.1);
    layer('chain', white, 'bandpass', 3100, 3.2, 0.12); layer('brake', white, 'bandpass', 1900, 2.2); layer('lungs', white, 'bandpass', 1300, 1.3);
    layer('city', brown, 'lowpass', 210, 0.2); layer('far', brown, 'bandpass', 480, 0.4); layer('rushL', white, 'bandpass', 800, 0.35, -0.7); layer('rushR', white, 'bandpass', 860, 0.35, 0.7); layer('lorries', brown, 'lowpass', 330, 0.3); layer('rain', white, 'highpass', 2600, 0.3); layer('surf', brown, 'lowpass', 700, 0.2);
    layer('jet', brown, 'lowpass', 300, 0.4); layer('blast', white, 'bandpass', 600, 0.55); layer('hiss', white, 'bandpass', 3400, 0.5);
    // The blast tears at the air: its loudness flutters.
    { const n = ac.createBufferSource(), low = ac.createBiquadFilter(), deep = ac.createGain(); n.buffer = brown; n.loop = true; low.frequency.value = 24; deep.gain.value = 0; this.tear = deep; n.connect(low).connect(deep).connect(this.layers.blast.gain.gain); n.start(); }
    // Two turbines, each with a whine of its own that is never quite in tune with the other, and that wavers.
    const drift = ac.createBufferSource(), much = ac.createGain(); drift.buffer = brown; drift.loop = true; drift.playbackRate.value = 0.06; much.gain.value = 16; drift.connect(much); drift.start();
    this.whine = ac.createGain(); this.whine.gain.value = 0; const dull = ac.createBiquadFilter(); dull.frequency.value = 5200; dull.Q.value = -3; this.whine.connect(dull).connect(this.out);
    const wave = (parts: number[]) => ac.createPeriodicWave(new Float32Array(parts.length + 1), new Float32Array([0, ...parts]), { disableNormalization: true });
    for (const [side, off] of [[-1, 1], [1, 1.0071]]) for (const [times, loud, parts] of [[1, 1, [1, 0.42, 0.2, 0.1]], [2.76, 0.5, [1, 0.25]]] as const) {
      const o = ac.createOscillator(), g = ac.createGain(), pan = ac.createStereoPanner(); o.setPeriodicWave(wave([...parts])); o.frequency.value = 200; much.connect(o.detune); g.gain.value = loud; pan.pan.value = side * 0.35;
      o.connect(g).connect(pan).connect(this.whine); o.start(); this.pipes.push({ o, times: times * off });
    }
  }
  effects() { return this.ac && !this.muted ? { ac: this.ac, out: this.out } : null; }
  mute(on = !this.muted) { this.muted = on; remember(on ? '1' : '0'); if (this.asleep && this.out) this.out.gain.setTargetAtTime(on ? 0 : 0.8, this.asleep.currentTime, 0.05); }

  private set(name: string, loud: number, hz = 0, soft = 0.12) {
    const l = this.layers[name], t = this.ac!.currentTime;
    if (Math.abs(l.loud - loud) > 0.0008 || (!loud && l.loud)) { l.loud = loud; l.gain.gain.setTargetAtTime(loud, t, soft); }
    if (hz) l.tone.frequency.setTargetAtTime(hz, t, soft);
  }

  update(dt: number, h: Heard) {
    if (!this.ac || this.ac.state !== 'running') return;
    this.time += dt;
    const jet = h.jet >= 0, s = h.flying ? 13 : Math.abs(h.v), k = Math.min(1.25, s / (jet ? 40 : h.skiing ? 23 : 14)), t = this.time, down = !h.air && !h.flying && !jet && !h.skiing;
    // Wind in the ears: it comes in gusts, and each ear hears its own.
    this.gust += ((Math.sin(t * 0.7) + Math.sin(t * 1.9 + 1) * 0.6 + Math.sin(t * 4.3 + 2) * 0.25) * 0.5 - this.gust) * Math.min(1, dt * 3);
    const wind = (0.012 + k * k * 0.3) * (h.outside ? 0.72 : 1);
    this.set('windL', wind * (1 + this.gust * 0.35), 320 + k * 560 + this.gust * 90, 0.15); this.set('windR', wind * (1 - this.gust * 0.3), 350 + k * 600 - this.gust * 80, 0.15); this.set('gale', k * k * k * 0.5, 0, 0.2);
    const water = down && h.depth !== undefined, sand = down && !water && h.surface === 'sand', soft = water ? .28 : sand ? .58 : 1;
    const speed = down && s > .1 ? Math.sqrt(Math.min(1, s / 7)) : 0;
    // Grains slip in little runs. Water scooped up by a tyre falls back once a turn.
    this.set('sand', sand ? speed * (.048 + .065 * Math.random() ** 2) : 0, sand && speed ? 1850 + 95 * s + Math.random() * 480 : 0, .012);
    this.wheel += s * dt * (2 * Math.PI / 2.17);
    const lap = .65 + .35 * Math.sin(this.wheel), wash = water ? speed * (.15 + .54 * (h.depth ?? 0)) * lap : 0;
    this.splash = !speed ? 0 : water !== this.wading ? speed * (water ? .65 : .22) : this.splash * Math.exp(-dt * 10);
    this.wading = water;
    this.set('slosh', wash + this.splash, wash || this.splash ? 380 + lap * 610 + this.splash * 1800 : 0, .018);
    if (h.skiing) {
      // Reuse the tyre noise. A soft hiss from the bases and a rougher, lower scrape as the steel bites.
      const glide = h.air || h.flying || jet ? 0 : Math.sqrt(Math.min(1, s / 24));
      const edge = glide * (h.edge ?? 0), chatter = 1 + .18 * Math.sin(t * 89) + .14 * Math.sin(t * 47) + .12 * Math.sin(t * 157);
      this.set('spray', .048 * glide, 4100 - 1100 * glide, .055);
      this.set('grit', .083 * glide + .12 * edge, 2050 + 950 * glide, .035);
      this.set('brake', .29 * edge * chatter, 740 + 380 * glide + 150 * chatter, .016);
      this.set('roll', .43 * edge, 210 + 220 * glide, .04);
      this.set('hum', 0);
    } else {
      // Tyres: a hum that rises with the speed, coarser off the asphalt, and spray in the wet.
      const rough = { road: 0.12, deck: 0.3, walk: 0.3, slabs: 0.6, setts: 1, open: 0.8, sand: .3 }[h.surface], roll = down ? soft * Math.min(1, s / 9) : 0;
      this.set('roll', roll * (0.3 + rough * 0.34) * (h.surface === 'setts' ? 0.75 + Math.random() * 0.6 : 1), 170 + s * 16, h.surface === 'setts' ? 0.015 : 0.06); this.set('hum', roll * roll * 0.05 * (1 - rough * 0.5) * (1 - h.wet * 0.3), 380 + s * 34, 0.08); this.set('grit', roll * (h.surface === 'open' ? 0.075 : 0.012 + rough * 0.02), 1500 + s * 50, 0.06);
      this.set('spray', down ? h.wet * Math.min(1, s / 9) ** 1.4 * 0.13 : 0, 2600 + s * 60, 0.1);
      this.set('brake', down ? h.brake * smooth(0.4, 4, s) * (0.045 + h.wet * 0.05) : 0, 1500 + s * 45 + Math.sin(t * 90) * 60, 0.03);
    }
    const j = JOINTS[h.surface];
    if (j && down && s > 0.7) { this.joint += (s * dt) / j[0]; if (this.joint >= 1) { this.joint %= 1; const loud = j[1] * Math.min(1, 0.25 + s / 11) * 0.15; this.knock(loud, 150 + Math.random() * 50, 0.05); this.knock(loud * 0.7, 160 + Math.random() * 50, 0.05, Math.min(0.3, 1.115 / s)); } }
    // The chain runs over the teeth, louder when the leg pushes down. Whoever rolls along hears the hub tick.
    const beat = Math.abs(Math.sin(h.phase));
    this.set('chain', h.push > 0.05 && h.pace > 0.1 && down ? soft * h.push * (0.006 + 0.013 * beat) * Math.min(1, h.pace) : 0, 2500 + h.pace * 700, 0.03);
    const rolls = !h.skiing && h.push < 0.3 && s > 0.6 && !h.flying && !jet ? s * CLICKS - Math.max(0, h.pace) * 30 : 0;
    if (rolls > 1) { let n = 0; for (this.hub += rolls * dt; this.hub >= 1 && n < 6; this.hub--, n++) this.play(this.click, soft * (0.05 + Math.random() * 0.012) * smooth(0, 6, rolls), ((this.hub - 1) / rolls) * -1 + dt + 0.01, 0.94 + Math.random() * 0.1); if (this.hub > 1) this.hub %= 1; }
    // Breath: in quickly and high, out slowly and low.
    this.breath = (this.breath + dt * (0.32 + h.effort * 0.42)) % 1;
    const b = this.breath, air = b < 0.38 ? Math.sin((b / 0.38) * Math.PI) * 0.7 : b < 0.92 ? Math.sin(((b - 0.38) / 0.54) * Math.PI) ** 0.7 : 0;
    this.set('lungs', h.flying || jet ? 0 : smooth(0.22, 0.9, h.effort) * air * 0.05 * (h.outside ? 0.7 : 1), b < 0.38 ? 1750 : 950, 0.05);

    // The turbines: they take a moment to spin up and much longer to run down. The roar and the blast follow the thrust, the whine follows how fast they turn.
    const to = jet ? 0.35 + h.jet * 0.65 : 0; this.fan += (to - this.fan) * Math.min(1, dt * (to > this.fan ? 2.4 : jet ? 1.5 : 0.95)); if (this.fan < 0.004) this.fan = 0;
    const p = this.fan, push = Math.max(0, h.jet), near = h.outside ? 1 : 1.2, blast = (0.012 + 0.24 * push ** 1.2) * p * near;
    this.set('jet', (0.05 + 0.42 * push ** 1.3) * p * near, 120 + p * 300, 0.07); this.set('blast', blast, 330 + p * 520, 0.07); this.set('hiss', (0.006 + 0.05 * push) * p * near, 2600 + p * 1700, 0.07);
    if (p || this.wasFan) {
      const now = this.ac.currentTime, hz = 420 + 1050 * p ** 1.5; this.tear.gain.setTargetAtTime(blast * 1.5, now, 0.07); this.whine.gain.setTargetAtTime(p ? (0.0085 + 0.0065 * push) * Math.min(1, p * 1.7) * near : 0, now, 0.09);
      for (const q of this.pipes) q.o.frequency.setTargetAtTime(hz * q.times, now, 0.05);
    }
    this.wasFan = p > 0;

    // The town: a low rumble all around, now and then a car a few streets away. High up little of it is left.
    const quiet = (1 - 0.45 * h.night) / (1 + h.high / 110);
    this.set('city', (0.1 + 0.16 * h.busy) * quiet, 0, 0.8); this.set('far', (0.012 + 0.03 * h.busy) * quiet * (1 + Math.sin(t * 0.23) * 0.4), 0, 0.8);
    // A freeway: the tyres of hundreds of cars, one broad rush. The closer it is, the louder and the brighter. Whoever passes right beside you is heard alone.
    const L = 1 - Math.exp(-rush.left * 0.4), R = 1 - Math.exp(-rush.right * 0.4), both = Math.max(L, R), hiss = 1 + h.wet * 0.5; this.whoosh -= dt;
    this.set('rushL', L * L * 0.12 * hiss, 520 + 620 * L, 0.25); this.set('rushR', R * R * 0.12 * hiss, 550 + 640 * R, 0.25); this.set('lorries', both ** 1.6 * 0.3, 0, 0.4);
    for (const p of rush.passes) if (this.whoosh < 0) { this.whoosh = 0.09; this.pass(p.side, p.away, p.v, p.big, h.wet); }
    this.set('surf', h.sea * 0.1 * (0.6 + 0.4 * Math.sin(t * 0.9) * Math.sin(t * 0.37)), 0, 0.4);
    if ((this.passing -= dt) < 0) { this.passing = (7 + Math.random() * 16) / (0.4 + h.busy); this.car(0.05 + 0.05 * Math.random()); }
    if ((this.gull -= dt) < 0) { this.gull = 5 + Math.random() * 14; if (h.sea > 0.05 && h.night < 0.5 && h.wet < 0.8) this.cry(h.sea); }
    if ((this.horn -= dt) < 0) { this.horn = 70 + Math.random() * 90; if (h.sea > 0.25) this.ferry(h.sea); }
    this.set('rain', h.wet > 0.6 ? 0.045 : 0, 0, 0.6);
    // Single drops on the helmet.
    if (h.wet > 0.6 && !h.flying && (this.drop -= dt) < 0) { this.drop = 0.03 + Math.random() * 0.16; this.play(this.click, 0.008 + Math.random() * 0.02, 0, 0.25 + Math.random() * 0.35, Math.random() * 1.6 - 0.8); }
    if (this.wasAir && !h.air && !h.skiing) this.rattle(0.5);
    this.wasAir = h.air;
  }
  /** No wind and no rain from a tab that nobody looks at. */
  sleep(on: boolean) { if (this.ac) void (on ? this.ac.suspend() : this.ac.resume()); }

  private play(b: AudioBuffer, loud: number, at = 0, rate = 1, side = 0) {
    const ac = this.ac!, s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = loud;
    if (side) { const p = ac.createStereoPanner(); p.pan.value = side; s.connect(g).connect(p).connect(this.out); } else s.connect(g).connect(this.out);
    s.start(ac.currentTime + Math.max(0, at));
  }
  /** A short dull knock: noise through a narrow gap, and a low tone under it. */
  private knock(loud: number, hz: number, long: number, at = 0) {
    const ac = this.ac!, t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = this.white; f.type = 'lowpass'; f.frequency.value = hz * 3.2; f.Q.value = 1.4; g.gain.setValueAtTime(loud * 1.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 3); s.stop(t + long);
    this.blip(hz * 0.55, long * 1.5, loud, 'sine', at);
  }
  private blip(hz: number, long: number, loud: number, type: OscillatorType = 'sine', at = 0) {
    const ac = this.ac;
    if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
    o.type = type; o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + long);
  }
  /** Something far off: a voice with a pitch that moves, through a filter, with the echo of the town. */
  private voice(type: OscillatorType, pitch: [number, number][], loud: [number, number][], hz: number, q: number, side: number, wet: number, detune = 0) {
    const ac = this.ac!, t = ac.currentTime + 0.02, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(), e = ac.createGain(), end = loud[loud.length - 1][0];
    o.type = type; o.detune.value = detune; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q; p.pan.value = side; e.gain.value = wet;
    o.frequency.setValueAtTime(pitch[0][1], t); for (const [a, v] of pitch.slice(1)) o.frequency.exponentialRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(0.0001, t); for (const [a, v] of loud) g.gain.linearRampToValueAtTime(Math.max(0.0001, v), t + a);
    o.connect(f).connect(g).connect(p).connect(this.out); p.connect(e).connect(this.echo); o.start(t); o.stop(t + end + 0.05);
  }
  /** A gull: a few calls that jump up and slide down, each a little lower and shorter. */
  private cry(near: number) {
    const side = Math.random() * 1.6 - 0.8, base = 900 + Math.random() * 260, n = 2 + Math.floor(Math.random() * 5), loud = (0.012 + 0.022 * near) * (0.5 + Math.random() * 0.7);
    for (let i = 0, at = 0; i < n; i++) { const long = (0.34 - i * 0.025) * (0.85 + Math.random() * 0.3), up = base * (1 - i * 0.03); setTimeout(() => { if (this.ac) this.voice('sawtooth', [[0, up], [long * 0.22, up * 1.75], [long * 0.6, up * 1.5], [long, up * 0.95]], [[long * 0.12, loud], [long * 0.7, loud * 0.8], [long, 0]], 2300, 1.1, side, 0.8); }, at * 1000); at += long + 0.08 + Math.random() * 0.06; }
  }
  /** The horn of a ferry, far out: two deep pipes together. */
  private ferry(near: number) {
    const side = Math.random() * 1.2 - 0.6, long = 2.6 + Math.random() * 1.4, loud = 0.05 * near;
    for (const [hz, d] of [[123, 0], [123, 9], [155.500, -5], [185, 4]]) this.voice('sawtooth', [[0, hz * 0.96], [0.25, hz], [long, hz * 0.985]], [[0.22, loud], [long - 0.3, loud * 0.9], [long, 0]], 260, 0.6, side, 1.6, d);
  }
  /** A car in the next street comes and goes. */
  private car(loud: number) {
    const ac = this.ac!, t = ac.currentTime, long = 3.5 + Math.random() * 3, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(), dir = Math.random() < 0.5 ? -1 : 1;
    s.buffer = this.white; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.6; f.frequency.setValueAtTime(520, t); f.frequency.linearRampToValueAtTime(820, t + long * 0.5); f.frequency.linearRampToValueAtTime(420, t + long);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud * 0.5, t + long * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + long); p.pan.setValueAtTime(-dir * 0.8, t); p.pan.linearRampToValueAtTime(dir * 0.8, t + long);
    s.connect(f).connect(g).connect(p).connect(this.out); s.start(t, Math.random() * 3); s.stop(t + long);
  }
  /** Somebody drives past, away metres to the side and v metres a second faster: a short rush whose pitch falls while it goes by. A lorry pushes a deep gust of air along. */
  private pass(side: number, away: number, v: number, big: boolean, wet: number) {
    const ac = this.ac!, t = ac.currentTime, near = 1 / (1 + (away / 4) ** 2), loud = near * Math.min(1.3, v / 22) ** 1.5 * (1 + wet * 0.4), mid = 0.12 + away / Math.max(8, v) * 0.35, end = mid + 0.35 + (big ? 0.45 : 0.12) + away * 0.03; if (loud < 0.03) return;
    const one = (from: AudioBuffer | null, hz: number, q: number, gain: number, fall: number) => {
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = from; s.loop = true; f.type = 'bandpass'; f.Q.value = q;
      f.frequency.setValueAtTime(hz * 1.15, t); f.frequency.setValueAtTime(hz * 1.15, t + mid * 0.7); f.frequency.exponentialRampToValueAtTime(hz * fall, t + end); s.playbackRate.setValueAtTime(1.1, t); s.playbackRate.linearRampToValueAtTime(0.82, t + end);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + mid); g.gain.exponentialRampToValueAtTime(gain * 0.3, t + mid + (end - mid) * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + end); p.pan.setValueAtTime(side, t); s.connect(f).connect(g).connect(p).connect(this.out); s.start(t, Math.random() * 3); s.stop(t + end + 0.02);
    };
    one(this.white, big ? 760 : 1150, 0.7, loud * (big ? 0.2 : 0.15), 0.42); if (big) one(this.deep, 150, 0.5, loud * 0.9, 0.5);
  }
  /** Soft landing on packed snow, without the rattle of the bike. */
  snow(k: number) { if (this.ac) this.knock(clamp(k * .036, .055, .28), 94, .15); }
  /** Mudguards, chain and bell after a hard knock. */
  private rattle(k: number) { if (this.ac) for (let i = 0; i < 5; i++) this.play(this.click, k * 0.09 * (1 - i * 0.15), 0.012 + i * (0.024 + Math.random() * 0.02), 0.3 + Math.random() * 0.4, Math.random() * 0.6 - 0.3); }

  /** The turbines catch: sparks, then a soft thump as the flame spreads. */
  ignite() { if (!this.ac) return; for (let i = 0; i < 4; i++) this.play(this.click, 0.05, 0.02 + i * 0.045, 1.5 + Math.random() * 0.2, i % 2 ? 0.25 : -0.25); this.knock(0.2, 62, 0.34, 0.2); this.knock(0.12, 95, 0.22, 0.25); }
  /** The bicycle is back under you. */
  clack() { if (!this.ac) return; this.knock(0.06, 210, 0.05); this.rattle(0.45); }

  bell() { for (const at of [0, 0.17]) for (const [hz, long, loud] of [[2093, 1.7, 0.13], [2101, 1.5, 0.07], [4180, 1.0, 0.05], [5630, 0.6, 0.04], [8120, 0.3, 0.025]]) this.blip(hz, long, loud, 'sine', at); }
  honk() { for (const hz of [392, 494]) this.blip(hz, 0.45, 0.05, 'sawtooth'); }
  /** deep: from 0 to 1, a heavy blow under it, after a long fall. */
  thud(k: number, deep = 0) { if (!this.ac) return; const loud = clamp(0.08 + k * 0.05, 0, 0.5); this.knock(loud, 105 + Math.random() * 25, 0.13); this.rattle(Math.min(1, k * 0.35)); if (deep) this.knock(0.25 + deep * 0.4, 58, 0.3 + deep * 0.25); }
}
