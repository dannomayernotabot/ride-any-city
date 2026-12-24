import type { Sound } from '../../audio';

export type Noise = ReturnType<typeof marketNoise>;
/** Where a mouth resonates for these vowels. */
const VOWELS = { a: [760, 1180, 2500], o: [480, 860, 2450], e: [520, 1780, 2480], i: [300, 2200, 2950] };
/** What they shout, without the consonants: vowel, length, pitch. It is called out once by one, and then by all. */
const ORDERS: [keyof typeof VOWELS, number, number][][] = [
  [['o', 0.17, 1], ['i', 0.15, 1.06], ['a', 0.2, 1.22], ['o', 0.42, 1.34]],
  [['e', 0.15, 1.05], ['o', 0.2, 1.2], ['a', 0.17, 1.26], ['i', 0.4, 1.12]],
  [['a', 0.2, 1.1], ['e', 0.16, 1.28], ['o', 0.46, 1.2]],
];

/** What one hears in the market: many people at once, someone playing, and the crew of the fish counter. */
export function marketNoise(sound: Sound) {
  let breath: AudioBuffer | undefined, next = 0, fret = 0, order = 0;
  const open = () => {
    const bus=sound.effects(); if (!bus) return;
    const { ac }=bus;
    if (!breath) {
      breath=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
      const v=breath.getChannelData(0);
      for(let i=0;i<v.length;i++)v[i]=Math.random()*2-1;
    }
    return { ...bus, t: ac.currentTime, breath };
  };
  type Bus = NonNullable<ReturnType<typeof open>>;
  const swell=({ ac, out }: Bus,from: number,duration: number,level: number,rise=0.18)=>{
    const gain=ac.createGain();
    gain.gain.setValueAtTime(0.0001,from); gain.gain.linearRampToValueAtTime(level,from+duration*rise); gain.gain.exponentialRampToValueAtTime(0.0001,from+duration);
    gain.connect(out); return gain;
  };
  const burst=(b: Bus,from: number,to: number,duration: number,level: number,q: number,wait=0,rise=0.18)=>{
    const src=b.ac.createBufferSource(), filter=b.ac.createBiquadFilter(), t=b.t+wait;
    src.buffer=b.breath;
    filter.type='bandpass'; filter.Q.value=q;
    filter.frequency.setValueAtTime(from,t); filter.frequency.exponentialRampToValueAtTime(to,t+duration);
    src.connect(filter).connect(swell(b,t,duration,level,rise)); src.start(t,Math.random()*Math.max(0,1-duration)); src.stop(t+duration);
  };
  /** One voice calls out an order. */
  const shout=(b: Bus,words: (typeof ORDERS)[number],hz: number,level: number,wait: number)=>{
    const { ac }=b; let t=b.t+wait;
    for(const [vowel,long,high] of words) {
      const voice=ac.createOscillator(), gain=swell(b,t,long*1.12,level,0.22);
      voice.type='sawtooth';
      voice.frequency.setValueAtTime(hz*high*0.92,t); voice.frequency.linearRampToValueAtTime(hz*high*1.04,t+long*0.35); voice.frequency.linearRampToValueAtTime(hz*high*0.86,t+long*1.1);
      for(const [i,f] of VOWELS[vowel].entries()) {
        const mouth=ac.createBiquadFilter(), part=ac.createGain();
        mouth.type='bandpass'; mouth.frequency.value=f; mouth.Q.value=[5,8,10][i]; part.gain.value=[1,0.62,0.24][i];
        voice.connect(mouth).connect(part).connect(gain);
      }
      voice.start(t); voice.stop(t+long*1.15); t+=long+0.035;
    }
  };
  return {
    murmur(volume: number, guitar: number) {
      if (!volume && !guitar) return;
      const b=open(); if (!b) return;
      if (volume && b.t>next) {
        next=b.t+0.08+0.09*Math.random();
        const hz=280+Math.random()*430;
        burst(b,hz,hz*(0.62+Math.random()),0.31+0.41*Math.random(),volume*0.068,3.5);
        burst(b,hz*2.2,hz*1.75,0.34,volume*0.014,4);
      }
      if(guitar && b.t>fret) {
        // Fingers sliding on the windings and tapping the wooden body.
        fret=b.t+0.64+Math.random()*1.4;
        burst(b,3030,980,0.104,guitar*0.118,12); burst(b,248,129,0.094,guitar*0.23,2);
      }
    },
    order(loud: number) { const b=open(); if (b) shout(b,ORDERS[++order%ORDERS.length],172,loud*0.42,0); },
    crew(loud: number) { const b=open(); if (b) for(const [i,hz] of [131,158,176,214].entries()) shout(b,ORDERS[order%ORDERS.length],hz*(0.98+0.04*Math.random()),loud*0.2,0.05*i*Math.random()); },
    slap(loud: number) { const b=open(); if (b) { burst(b,210,95,0.16,loud*1.5,1.2,0,0.03); burst(b,2400,900,0.09,loud*0.5,0.8,0,0.03); burst(b,5200,3100,0.3,loud*0.09,1.5,0.05,0.2); } },
    cheer(loud: number) {
      const b=open(); if (!b) return;
      for(let i=0;i<46;i++) burst(b,1100+Math.random()*900,900,0.045,loud*(0.1+0.16*Math.random()),1.6,Math.random()**1.4*2.1,0.05);
      for(const hz of [226,287]) shout(b,[['o',0.7,1.25]],hz,loud*0.09,0.1*Math.random());
    },
  };
}
