import type { Sound } from '../../audio';

// Short, unpitched bursts of breath through the resonances of a mouth. The louder
// call just before the catch opens from a low vowel to a high one.
export function marketNoise(sound: Sound) {
  let breath: AudioBuffer | undefined, next = 0, fret = 0;
  return (volume: number, guitar: number, call = false) => {
    const bus=sound.effects();
    if (!bus || !volume && !guitar) return;
    const { ac, out }=bus, t=ac.currentTime;
    if (!breath) {
      breath=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
      const v=breath.getChannelData(0);
      for(let i=0;i<v.length;i++)v[i]=Math.random()*2-1;
    }
    const buffer=breath;
    const burst=(from: number,to: number,duration: number,level: number,q: number)=>{
      const src=ac.createBufferSource(), filter=ac.createBiquadFilter(), gain=ac.createGain();
      src.buffer=buffer;
      filter.type='bandpass'; filter.Q.value=q;
      filter.frequency.setValueAtTime(from,t); filter.frequency.exponentialRampToValueAtTime(to,t+duration);
      gain.gain.setValueAtTime(0,t); gain.gain.linearRampToValueAtTime(level,t+duration*0.18); gain.gain.exponentialRampToValueAtTime(0.0001,t+duration);
      src.connect(filter).connect(gain).connect(out); src.start(t,Math.random()*(1-duration)); src.stop(t+duration);
    };
    if(call) {
      burst(560,910,0.38,volume*0.76,7);burst(1060,1530,0.41,volume*0.31,13);
    } else if (volume && t>next) {
      next=t+0.08+0.09*Math.random();
      const hz=280+Math.random()*430;
      burst(hz,hz*(0.62+Math.random()),0.31+0.41*Math.random(),volume*0.068,3.5);
      burst(hz*2.2,hz*1.75,0.34,volume*0.014,4);
    }
    if(guitar && t>fret) {
      // Fingers sliding on the windings and tapping the wooden body.
      fret=t+0.64+Math.random()*1.4;
      burst(3030,980,0.104,guitar*0.118,12); burst(248,129,0.094,guitar*0.23,2);
    }
  };
}
