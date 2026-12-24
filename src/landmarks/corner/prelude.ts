import type { Sound } from '../../audio';
import { smooth } from '../../shared/geo';

// J.S. Bach, Well-Tempered Clavier I, Prelude in C, BWV 846, bars 1–19
// (Bach-Gesellschaft, vol. 14, 1866). Each half bar plays 1 2 3 4 5 3 4 5.
const score = [
  [60,64,67,72,76], [60,62,69,74,77], [59,62,67,74,77], [60,64,67,72,76],
  [60,64,69,76,81], [60,62,66,69,74], [59,62,67,74,79], [59,60,64,67,72],
  [57,60,64,67,72], [50,57,62,66,72], [55,59,62,67,71], [55,58,64,67,73],
  [53,57,62,69,74], [53,56,62,65,71], [52,55,60,67,72], [52,53,57,60,65],
  [50,53,57,60,65], [43,50,55,59,65], [48,52,55,60,64]
];
const order = [0,1,2,3,4,2,3,4], step = .225;
export const bar = (n: number) => score[Math.floor(n/16)%score.length];

function upright(ac: AudioContext, out: GainNode) {
  const gain = ac.createGain();
  gain.gain.value = 0; gain.connect(out);
  const wave = (...parts: number[]) => ac.createPeriodicWave(new Float32Array(parts.length+1),new Float32Array([0,...parts]));
  const body = wave(1,.54,.21,.13,.08,.037,.014), hammer = wave(.04,.16,.36,.52,.4,.18,.24,.12,.07,.11,.06,.03);
  const strike = (i: number, t: number) => {
    const k = order[i%8], note = bar(i)[k], hz = 440*2**((note-69)/12);
    const force = (k===0 ? 1.24 : k===4 ? 1 : .84)*(.92+.08*Math.sin(i*.051));
    // Slightly mismatched strings beat against each other. The bright attack dies first.
    const string = (wave: PeriodicWave, ratio: number, level: number, decay: number) => {
      const o = ac.createOscillator(), v = ac.createGain(), a = v.gain;
      o.setPeriodicWave(wave); o.frequency.value = hz*ratio;
      a.setValueAtTime(0,t); a.linearRampToValueAtTime(level*force,t+.005);
      a.exponentialRampToValueAtTime(.0001,t+decay);
      o.connect(v).connect(gain); o.start(t); o.stop(t+decay);
    };
    const ring = (k<2 ? 3.8 : 2.5)*(1.1-note*.005);
    string(body,1,.105,ring);
    string(body,1.0019+.0007*Math.sin(note*23),.074,ring*.84);
    string(hammer,1.003,.047,.21);
  };
  return { gain, strike };
}

export function prelude(sound?: Sound) {
  let piano: ReturnType<typeof upright> | undefined, start = 0, next = 0, offset = 0;
  const stop = () => { piano?.gain.disconnect(); piano = undefined; };
  const play = (t: number, d: number) => {
    const bus = d<42 && sound?.effects();
    if (!bus) { if (piano) stop(); return (t+offset)/step; }
    const now = bus.ac.currentTime;
    if (!piano) { piano = upright(bus.ac,bus.out); start = now-t-offset; next = Math.floor((t+offset)/step); }
    const n = (now-start)/step;
    offset = now-start-t;
    piano.gain.gain.setTargetAtTime((1-smooth(37,42,d))/(1+(d/10)**1.6),now,.04);
    // Schedule ahead of the picture, skipping missed notes after a long frame.
    next = Math.max(next,Math.floor(n));
    while (next<=n+1) { piano.strike(next,Math.max(now,start+next*step)); next++; }
    return n;
  };
  return { play, stop };
}
