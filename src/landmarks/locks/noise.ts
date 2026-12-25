import type { Sound } from '../../audio';

/** What one hears at the locks: the rush of the dam, the water that boils up in a chamber, and a ship that asks to be let in. */
export function locksNoise(sound: Sound) {
  let to: AudioContext | undefined, hiss: AudioBuffer, next = 0;
  let layers: { gain: GainNode; tone: BiquadFilterNode }[] = [];
  /** Two endless noises, made once for each sound device. */
  const open = () => {
    const bus = sound.effects(); if (!bus) return;
    const { ac, out } = bus;
    if (to !== ac) {
      to = ac; hiss = ac.createBuffer(1, ac.sampleRate * 5, ac.sampleRate);
      const d = hiss.getChannelData(0); let low = 0;
      for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; low = low * 0.97 + w * 0.09; d[i] = low * 1.5 + w * 0.16; }
      // The end runs over into the beginning, or one would hear it start again.
      const n = ac.sampleRate / 2; for (let i = 0; i < n; i++) d[d.length - n + i] = (d[d.length - n + i] * (n - i) + d[i] * i) / n;
      layers = [[900, 0.8], [430, 1]].map(([hz, speed], k) => {
        const s = ac.createBufferSource(), tone = ac.createBiquadFilter(), gain = ac.createGain();
        s.buffer = hiss; s.loop = true; s.loopStart = 0.5; s.playbackRate.value = speed; tone.type = 'lowpass'; tone.frequency.value = hz; tone.Q.value = 0.3; gain.gain.value = 0;
        s.connect(tone).connect(gain).connect(out); s.start(0, k + Math.random()); return { gain, tone };
      });
    }
    return { ac, out };
  };
  return {
    /** How loud the dam and the filling chamber are, 0 to 1. Whoever stops asking hears them fade: nothing has to be switched off. */
    water(rush: number, boil: number) {
      if (rush < 0.004 && boil < 0.004) return;
      const b = open(); if (!b || b.ac.currentTime < next) return;
      const t = b.ac.currentTime; next = t + 0.2;
      for (const [k, loud] of [rush * 0.34, boil * 0.4].entries()) {
        const { gain, tone } = layers[k];
        gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(loud, t, 0.18); gain.gain.setTargetAtTime(0, t + 0.7, 0.3);
        // From far away only the low part arrives.
        tone.frequency.setTargetAtTime(k ? 430 : 420 + 2300 * rush, t, 0.3);
      }
    },
    /** Two long blasts and two short ones: please open the lock. */
    horn(loud: number) {
      const b = open(); if (!b || loud < 0.01) return;
      let t = b.ac.currentTime + 0.05;
      for (const long of [2.1, 2.1, 0.7, 0.7]) {
        const gain = b.ac.createGain(), tone = b.ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 760;
        gain.gain.setValueAtTime(0.0001, t); gain.gain.linearRampToValueAtTime(loud * 0.11, t + 0.12); gain.gain.setValueAtTime(loud * 0.11, t + long - 0.1); gain.gain.exponentialRampToValueAtTime(0.0001, t + long + 0.35);
        tone.connect(gain).connect(b.out);
        for (const hz of [156, 196, 233]) { const o = b.ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.connect(tone); o.start(t); o.stop(t + long + 0.4); }
        t += long + 0.6;
      }
    },
  };
}
