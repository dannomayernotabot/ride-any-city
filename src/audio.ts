// Browsers that block storage throw as soon as it is touched. Then the choice just isn't remembered.
const remember = (v?: string): string | null => { try { if (v !== undefined) localStorage.setItem('muted', v); return localStorage.getItem('muted'); } catch { return null; } };

/** All sound is made here from noise and sine waves; there are no recordings. */
export class Sound {
  private ac: AudioContext | null = null;
  private out!: GainNode; private wind!: GainNode; private windTone!: BiquadFilterNode; private road!: GainNode; private city!: GainNode; private rain!: GainNode;
  private tick = 0;
  muted = remember() === '1';

  /** Browsers only allow sound after a key or a touch. */
  wake() {
    if (this.ac) { void this.ac.resume(); return; }
    const Ctx = window.AudioContext;
    if (!Ctx) return;
    const ac = (this.ac = new Ctx());
    this.out = ac.createGain();
    this.out.gain.value = this.muted ? 0 : 0.8;
    this.out.connect(ac.destination);
    const noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const layer = (type: BiquadFilterType, hz: number, q: number): [GainNode, BiquadFilterNode] => {
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noise; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.4;
      f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0;
      s.connect(f).connect(g).connect(this.out);
      s.start();
      return [g, f];
    };
    [this.wind, this.windTone] = layer('bandpass', 420, 0.6);
    [this.road] = layer('lowpass', 190, 0.4);
    [this.city] = layer('lowpass', 120, 0.2);
    [this.rain] = layer('highpass', 2600, 0.3);
  }
  mute(on = !this.muted) { this.muted = on; remember(on ? '1' : '0'); if (this.ac) this.out.gain.setTargetAtTime(on ? 0 : 0.8, this.ac.currentTime, 0.05); }

  update(dt: number, v: number, pedalling: boolean, wet: number, flying: boolean) {
    if (!this.ac) return;
    const t = this.ac.currentTime, s = flying ? 14 : Math.abs(v), k = Math.min(1, s / 14);
    this.wind.gain.setTargetAtTime(0.02 + k * k * 0.42, t, 0.15);
    this.windTone.frequency.setTargetAtTime(300 + k * 620, t, 0.2);
    this.road.gain.setTargetAtTime(flying ? 0 : Math.min(1, s / 8) * 0.34, t, 0.1);
    this.city.gain.setTargetAtTime(0.24, t, 0.5);
    this.rain.gain.setTargetAtTime(wet > 0.6 ? 0.05 : 0, t, 0.6);
    // The hub clicks while you roll without pedalling.
    if (!pedalling && s > 0.8 && !flying) { this.tick -= dt * s * 4.6; if (this.tick <= 0) { this.tick = 1; this.blip(3900, 0.012, 0.05, 'square'); } }
  }
  /** No wind and no rain from a tab that nobody looks at. */
  sleep(on: boolean) { if (this.ac) void (on ? this.ac.suspend() : this.ac.resume()); }
  private blip(hz: number, long: number, loud: number, type: OscillatorType = 'sine', at = 0) {
    const ac = this.ac;
    if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
    o.type = type; o.frequency.value = hz;
    g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + long);
  }
  bell() { for (const at of [0, 0.16]) { this.blip(2250, 1.3, 0.16, 'sine', at); this.blip(3390, 0.9, 0.08, 'sine', at); this.blip(5920, 0.4, 0.04, 'sine', at); } }
  honk() { for (const hz of [392, 494]) this.blip(hz, 0.45, 0.05, 'sawtooth'); }
  thud(k: number) { this.blip(70 + Math.random() * 20, 0.22, Math.min(0.5, 0.1 + k * 0.05), 'triangle'); }
}
