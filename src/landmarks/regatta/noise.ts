import type { Sound } from '../../audio';
import { smooth } from '../../shared/geo';
import type { Fans } from './crowd';
import type { Regatta } from './race';
import { BOW_Z, COX_Z, SEATS } from './stroke';

type Bus = NonNullable<ReturnType<Sound['effects']>>;
type Here = { x: number; y: number; z: number; yaw: number };
type Playing = { source: AudioScheduledSourceNode; nodes: AudioNode[] };
type Flow = Playing & { gain: GainNode; pan: StereoPannerNode; hz: AudioParam };
const MOUTH = [[760,1180,2500],[480,860,2450],[520,1780,2480]];
const SPEAKER = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i - 128) / 54) * .63);
const random = Math.random;

/** The engines and the rush under the hull follow the boats. Short sounds stay where they began. */
export class Noise {
  private bus!: Bus; private breath?: AudioBuffer; private locks?: AudioBuffer; private ear!: Here;
  private live = new Set<Playing>(); private flow: (Flow | undefined)[] = [];
  private phase = new Float64Array(5).fill(-1); private stage?: Regatta['stage']; private crossed = false;
  private voices = new Float64Array(12); private clap = 0; private murmur = 0; private bell = 0;
  private side = 0; private volume = 0;
  constructor(private sound: Sound, private level = 0) {}

  private at(x: number, z: number, reach: number, height = 0) {
    const dx = x - this.ear.x, dz = z - this.ear.z, d = Math.hypot(dx,dz,this.ear.y-height);
    this.side = .87 * (dx*Math.cos(this.ear.yaw) + dz*Math.sin(this.ear.yaw)) / Math.max(4,d);
    this.volume = (1 - smooth(reach*.4,reach,d)) / (1 + 4*d/reach);
    return this.volume > 0;
  }
  private free(p: Playing) {
    p.source.onended = null; p.source.disconnect();
    for (const node of p.nodes) node.disconnect();
    this.live.delete(p);
  }
  private stop(p: Playing) { p.source.stop(); this.free(p); }
  close() {
    for (const p of this.live) this.stop(p);
    this.flow.length = 0; this.phase.fill(-1); this.stage = undefined;
    this.voices.fill(0); this.murmur = this.clap = this.bell = 0;
  }
  private hiss() {
    const { ac } = this.bus;
    if (!this.breath) {
      this.breath = ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
      const v = this.breath.getChannelData(0);
      for (let i = 0; i < v.length; i++) v[i] = random()*2-1;
    }
    const src = ac.createBufferSource(); src.buffer = this.breath; src.loop = true;
    return src;
  }
  private filter(hz: number, q: number, type: BiquadFilterType = 'bandpass') {
    const f = this.bus.ac.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q;
    return f;
  }
  private shot(source: AudioScheduledSourceNode, tail: AudioNode, nodes: AudioNode[], t: number, length: number, loud: number, rise: number, hold = 0) {
    const { ac, out } = this.bus, gain = ac.createGain(), pan = ac.createStereoPanner(), level = Math.max(.00001,loud*this.volume);
    pan.pan.value = this.side; gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(level,t+length*rise);
    if (hold) gain.gain.linearRampToValueAtTime(level*.8,t+length*hold);
    gain.gain.exponentialRampToValueAtTime(.000001,t+length);
    tail.connect(gain).connect(pan).connect(out);
    nodes.push(gain,pan);
    const p = { source, nodes }; this.live.add(p); source.onended = () => this.free(p);
    source.start(t); source.stop(t+length);
  }
  private burst(from: number, to: number, length: number, loud: number, q: number, rise = .08) {
    const t = this.bus.ac.currentTime, s = this.hiss(), f = this.filter(from,q);
    s.playbackRate.value = .88 + random()*.24;
    f.frequency.setValueAtTime(from,t); f.frequency.exponentialRampToValueAtTime(to,t+length);
    this.shot(s,s.connect(f),[f],t,length,loud,rise);
  }
  // One short buffer for the eight knocks. Each pin has a different hollow ring under the click.
  private knock() {
    const { ac } = this.bus, rate = ac.sampleRate, length = SEATS*.008+.05;
    if (!this.locks) {
      this.locks = ac.createBuffer(1,Math.ceil(rate*length),rate);
      const a = this.locks.getChannelData(0);
      for (let j = 0; j < SEATS; j++) {
        const start = Math.round(rate*j*.008), hz = 2*Math.PI*(615+180*random());
        for (let i = 0; i < rate*.05; i++) {
          const t = i/rate, ring = Math.sin(hz*t) + .34*Math.sin(hz*2.63*t);
          a[start+i] += .48*ring*Math.exp(-t*138) + (random()-.5)*Math.exp(-t*720);
        }
      }
    }
    const src = ac.createBufferSource(); src.buffer = this.locks;
    this.shot(src,src,[],ac.currentTime,length,.042,.003,.72);
  }
  private ring(hz: number, length: number, loud: number, delay = 0, horn = false) {
    const { ac } = this.bus, s = ac.createOscillator(), t = ac.currentTime + delay;
    s.type = horn ? 'sawtooth' : 'sine';
    s.frequency.setValueAtTime(hz,t); s.frequency.exponentialRampToValueAtTime(hz*(horn ? .98 : .91), t+length);
    this.shot(s,s,[],t,length,loud,.035,horn ? .78 : 0);
  }
  // As at the fish counter, a voice is one breath heard through three resonances of the mouth.
  private shout(hz: number, length: number, loud: number, speaker = false) {
    const { ac } = this.bus, s = ac.createOscillator(), t = ac.currentTime, mouth = ac.createGain(), nodes: AudioNode[] = [mouth];
    s.type = 'sawtooth'; s.frequency.setValueAtTime(hz*.9,t);
    s.frequency.linearRampToValueAtTime(hz*(speaker ? 1.15 : 1.37),t+length*.42); s.frequency.linearRampToValueAtTime(hz*.81,t+length);
    const vowel = MOUTH[Math.floor(random()*3)];
    for (let i = 0; i < 3; i++) {
      const f = this.filter(vowel[i],5+i*2), part = ac.createGain(); part.gain.value = [1,.62,.24][i];
      s.connect(f).connect(part).connect(mouth); nodes.push(f,part);
    }
    let tail: AudioNode = mouth;
    if (speaker) {
      const clip = ac.createWaveShaper(), low = this.filter(500,.7,'highpass'), high = this.filter(2800,.7,'lowpass');
      clip.curve = SPEAKER; tail = mouth.connect(clip).connect(low).connect(high); nodes.push(clip,low,high);
    }
    this.shot(s,tail,nodes,t,length,loud,.15,.48);
  }
  private running(i: number, speed: number, motor = false) {
    let p = this.flow[i];
    if (speed < .15) { if (p) { this.stop(p); this.flow[i] = undefined; } return; }
    const { ac, out } = this.bus, t = ac.currentTime;
    if (!p) {
      const source = motor ? ac.createOscillator() : this.hiss(), f = this.filter(motor ? 180 : 930,1.1,motor ? 'lowpass' : 'bandpass');
      if ('type' in source) source.type = 'triangle';
      const gain = ac.createGain(), pan = ac.createStereoPanner(); gain.gain.value = 0;
      source.connect(f).connect(gain).connect(pan).connect(out);
      this.flow[i] = p = { source, nodes: [f,gain,pan], gain, pan, hz: 'frequency' in source ? source.frequency : f.frequency };
      this.live.add(p);
      if ('buffer' in source) source.start(t,random()); else source.start(t);
    }
    p.pan.pan.setTargetAtTime(this.side,t,.05);
    p.hz.setTargetAtTime(motor ? 42+speed*9 : 590+speed*125,t,.14);
    p.gain.gain.setTargetAtTime(this.volume * Math.min(1,speed/6) * (motor ? .026 : .043),t,.08);
  }

  update(r: Regatta, ear: Here, fans: Fans) {
    const bus = this.sound.effects();
    if (!bus || bus.ac.state === 'suspended' || bus.ac.state === 'closed') { if (this.live.size || this.stage) this.close(); return; }
    if (this.bus && this.bus.ac !== bus.ac) { this.close(); this.breath = this.locks = undefined; }
    this.bus = bus; this.ear = ear;
    const t = bus.ac.currentTime, lead = r.shells[r.leader];
    const line = Math.min(r.shells[0].x,r.shells[1].x,r.shells[2].x) + BOW_Z <= -316;
    let near = false;
    for (let i = 0; i < r.shells.length; i++) {
      const s = r.shells[i], was = this.phase[i], here = !s.away && this.at(s.x,s.z,135);
      this.phase[i] = here ? s.u : -1; this.running(i,here ? s.v : 0);
      if (!here) continue;
      near = true;
      if (was < 0 || s.easy > .55) continue;
      const catch_ = s.u < was, end = was < .5 && s.u >= .5;
      if (catch_) {
        this.knock(); this.burst(2550,640,.34,.14,1.1,.19);
      } else if (end) {
        this.ring(284,.093,.041); this.burst(710,240,.12,.08,2);
      }
      const bow = s.x + BOW_Z;
      if (i < 3 && r.stage === 'race' && bow >= -316 && (catch_ && bow < -16 || end && random() < .11)) {
        this.at(s.x-COX_Z*Math.sin(s.yaw),s.z+COX_Z*Math.cos(s.yaw),155);
        this.shout(230+i*22,catch_ ? .29 : .62,.17,true);
      }
    }
    const b = r.launch, motor = !b.away && this.at(b.x,b.z,165);
    this.running(5,motor ? b.v : 0,true);
    const closest = fans.nearest(0);
    if (closest && this.at(closest.x,closest.z,125,closest.y-this.level)) {
      near = true;
      const k = r.cheer(closest.x);
      if (t >= this.murmur) {
        this.murmur = t+.08+random()*.08;
        this.burst(320+random()*390,380+random()*310,.57,.052,3.5,.24);
        this.burst(1450+random()*450,820,.65,.011+.055*k,2,.31);
      }
      if (k > .1) {
        for (let i = 0; i < this.voices.length; i++) if (t >= this.voices[i]) {
          if (t - this.voices[i] > .25) { this.voices[i] = t+random()*.54; continue; }
          const f = fans.nearest(i);
          if (f && this.at(f.x,f.z,125,f.y-this.level)) this.shout(145+i*16+random()*22,.45+.46*random(),.029*k);
          this.voices[i] = t + .83 + random()*1.75;
        }
        this.at(closest.x,closest.z,125,closest.y-this.level);
        if (t >= this.clap) { this.clap = t + (.026+random()*.07)/k; this.burst(1400+random()*850,870,.061,.16*k,1.6,.04); }
        if (k > .45 && t >= this.bell) {
          this.bell = t + 3 + random()*5;
          for (let j = 0; j < 3; j++) { this.ring(842,.28,.018,.22*j); this.ring(1235,.19,.014,.22*j); }
        }
      }
    }
    if (this.stage === 'ready' && r.stage === 'race' && this.at(lead.x,lead.z,1200)) this.shout(215,.81,.069,true);
    if (this.stage === 'race' && !this.crossed && line && this.at(-316,3,420)) {
      this.ring(317,1.04,.061,0,true); this.ring(403,.98,.039,.025,true);
    }
    this.stage = r.stage; this.crossed = line || (this.crossed && r.stage !== 'ready');
    if (!near && !motor && this.live.size) this.close();
  }
}
