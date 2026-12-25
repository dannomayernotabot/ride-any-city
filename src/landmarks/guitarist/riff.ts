import type { Sound } from '../../audio';
import { smooth } from '../../shared/geo';

// The lead's score, in eighths, semitones from D4, eighths held, and initial bend.
const score = [
  [[0,7,2.6,0], [3,9,1,0], [4,5,1.8,0], [6,3,1.7,-.4], [8,2,1,0], [9,-2,2.4,0], [14,0,5,0]],
  [[0,-5,2.5,0], [3,2,1,0], [4,5,2,0], [6.5,9,2.5,-.6], [10,7,1,0], [11,3,1,0], [12,2,5,0]],
  [[0,12,1.6,0], [2,10,.9,0], [3,9,2.6,-.5], [7,5,1,0], [8,7,2,0], [11,2,1,0], [12,3,1.6,0], [14,2,.9,0], [15,0,6,0]]
];
const eighth = .30;

// A pluck lasts as long as its longest use. The higher partials die away first.
function* strings(ac: AudioContext, notes: Map<number, AudioBuffer>) {
  const lengths = new Map<number, number>();
  for (const line of score) for (const [,key,len] of line) lengths.set(key, Math.max(len, lengths.get(key) ?? 0));
  for (const [key, len] of lengths) {
    const rate = ac.sampleRate, b = ac.createBuffer(1, Math.ceil(rate * (len * eighth + .1)), rate), data = b.getChannelData(0);
    const hz = 440 * 2 ** ((key - 7) / 12);
    for (let i = 0; i < data.length; i++) {
      if (i && i % 4096 === 0) yield;
      const t = i/rate, a = 2*Math.PI*hz*t, fall = Math.exp(-1.6*t);
      const high = .27*Math.sin(3*a) + .13*Math.sin(4*a) + .09*Math.sin(5*a);
      const string = Math.sin(a) + fall*(.46*Math.sin(2*a) + fall*fall*high);
      data[i] = Math.min(1,t*450)*Math.tanh(1.53*fall*string);
    }
    notes.set(key,b); yield;
  }
}

export function riff() {
  const notes = new Map<number, AudioBuffer>();
  let work: Generator | undefined, line = 0, next = 0, last = 0, x = 0, z = 0;
  let playing: { volume: GainNode; sources: Set<AudioBufferSourceNode> } | undefined;
  function stop() {
    if (!playing) return;
    const { volume, sources } = playing, now = volume.context.currentTime;
    volume.gain.setTargetAtTime(0, now, .012);
    for (const s of sources) s.stop(now + .08);
    playing = undefined;
  }
  function play(ac: AudioContext, out: AudioNode, loud: number) {
    const cab = ac.createBiquadFilter(), room = ac.createDelay(.1), echo = ac.createGain(), volume = ac.createGain();
    cab.type = 'lowpass'; cab.frequency.value = 3500; cab.Q.value = -3;
    room.delayTime.value = .043; echo.gain.value = .115; volume.gain.value = loud;
    cab.connect(volume).connect(out); cab.connect(room).connect(echo).connect(volume);
    const sources = new Set<AudioBufferSourceNode>(), start = ac.currentTime + .025;
    playing = { volume, sources };
    for (const [at,key,len,bend] of score[line]) {
      const s = ac.createBufferSource(), g = ac.createGain(), t = start + at*eighth + (at%3 === 1 ? .018 : 0), end = t + len*eighth;
      s.buffer = notes.get(key)!;
      s.detune.setValueAtTime(bend*100, t);
      for (let u = .02; u <= len*eighth; u += .02) {
        const vibrato = 11*smooth(.1,.42,u)*Math.sin(27*u);
        s.detune.linearRampToValueAtTime(bend*100*(1-smooth(0,.19,u)) + vibrato, t+u);
      }
      g.gain.setValueAtTime(1,end-.056); g.gain.linearRampToValueAtTime(0,end);
      s.connect(g).connect(cab); sources.add(s);
      s.onended = () => {
        s.disconnect(); g.disconnect(); sources.delete(s);
        if (sources.size) return;
        cab.disconnect(); room.disconnect(); echo.disconnect(); volume.disconnect();
        if (playing?.volume === volume) playing = undefined;
      };
      s.start(t); s.stop(end+.06);
      next = end + .06;
    }
    next += 12 + 13*Math.random(); line = (line+1)%score.length;
  }
  function hear(sound: Sound | undefined, t: number, east: number, south: number) {
    const d = Math.hypot(east,south), bus = d < 22 && sound?.effects();
    const speed = last && t > last ? Math.hypot(east-x,south-z)/(t-last) : 0;
    x = east; z = south; last = t;
    if (!bus) { stop(); return; }
    const { ac, out } = bus;
    if (ac.state !== 'running') return;
    if (!notes.size && !work) work = strings(ac,notes);
    if (work) {
      const until = performance.now() + .85;
      do { if (work.next().done) { work = undefined; break; } } while (performance.now() < until);
    }
    const loud = .061*(1-smooth(4,22,d))*(1-.72*smooth(2,12,speed));
    if (playing) playing.volume.gain.setTargetAtTime(loud, ac.currentTime, .045);
    else if (ac.currentTime >= next && score[line].every(([,key]) => notes.has(key))) play(ac,out,loud);
  }
  return { hear, stop };
}
