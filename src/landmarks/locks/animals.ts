import * as THREE from 'three';
import type { Sound } from '../../audio';
import { alive, sewn } from '../../scene/animals';
import { Many } from '../../scene/many';
import type { Sewing } from '../../scene/wear';
import { made, type P3 } from '../kit';
import type { Builder } from '.';
import { bob, booms, mix, Plates } from './dam-kit';
import { DAM, GUIDES, LADDER, LOW, SALT, TOP } from './plan';

const tau = 2*Math.PI, { sin, cos } = Math;
const clamp = (t: number) => Math.min(1, Math.max(0,t));
const sides = [-1,1];

// The same sewn bird and two-part wing stroke as scene/wild. Broad secondaries on the heron, pointed black tips on the gull.
function wings(w: Sewing, heron: boolean) {
  const arm = heron?.47:.26, wing = heron?.92:.62, root = heron?.085:.049, h = heron?.58:.17, chord = heron?.31:.16;
  w.joint = 1;
  for (const s of sides) {
    const rows: P3[][] = [];
    const n = heron?10:5;
    for (let i=0;i<=n;i++) {
      const t=i/n, k=Math.min(1,t*wing/arm), u=Math.max(0,(t*wing-arm)/(wing-arm));
      const lead = -.66*chord-.055*k+.15*u*u, width = chord*(.92+.08*k-(heron?.41:.94)*u*u);
      rows.push([0,.43,1].map((f): P3 => [s*(root+t*wing),h+.026*sin(f*2.8),lead+f*width]));
    }
    w.net(rows.slice(0,n-1),1,1,false,s<0);
    w.net(rows.slice(n-2),2,1,false,s<0);
    if (heron) for (let j=0;j<5;j++) {
      const z = -.105+.048*j;
      w.net([[[s*.84,h,z],[s*.84,h,z+.08]],[[s*(1.08-.012*j),h,z+.087],[s*(1.07-.012*j),h,z+.125]]],2,1,false,s<0);
    }
  }
}

function gull(w: Sewing) {
  w.tube([[0,.18,-.16],[0,.146,-.07],[0,.145,.05],[0,.18,.19]],i=>[.036,.078,.063,.012][i],0,6);
  w.net([[[-.026,.17,.12],[.026,.17,.12]],[[-.074,.19,.29],[.074,.19,.29]]],0,1,false);
  w.joint = 3;
  w.lump([0,.218,-.157],[.049,.052,.066],0,.08,6,4);
  w.tube([[0,.21,-.198],[0,.204,-.26],[0,.194,-.287]],i=>[.016,.012,.002][i],3,4);
  for (const s of sides) {
    w.joint=3;
    w.net([[[s*.045,.22,-.182],[s*.045,.22,-.168]],[[s*.045,.233,-.182],[s*.045,.233,-.168]]],5,1,false);
    w.joint=4;
    w.tube([[s*.028,.102,0],[s*.028,.011,.014],[s*.028,.004,-.027]],.007,4,3,1,[1,0,0]);
  }
  wings(w,false);
}

function heron(w: Sewing) {
  w.tube([[0,.55,-.235],[0,.535,-.13],[0,.545,.038],[0,.55,.25],[0,.535,.38]],i=>[.052,.121,.146,.087,.009][i],1,9);
  w.joint=5;
  w.tube([[0,.5,-.114],[0,.53,-.235],[0,.621,-.271],[0,.715,-.211],[0,.807,-.14],[0,.872,-.152],[0,.911,-.224],[0,.925,-.31]],i=>[.084,.079,.058,.046,.039,.034,.035,.038][i],0,8);
  w.joint=3;
  w.lump([0,.937,-.323],[.052,.054,.101],0,.1,8,5);
  w.tube([[0,.932,-.389],[0,.918,-.526],[0,.908,-.614]],i=>[.025,.012,.0004][i],3,6);
  for (const s of sides) {
    w.joint=3;
    w.tube([[s*.043,.955,-.355],[s*.044,.969,-.289],[s*.027,.966,-.202],[s*.023,.931,-.119]],i=>[.006,.015,.009,.0005][i],5,4);
    w.lump([s*.049,.945,-.35],[.007,.011,.011],3,0,4,3);
    w.lump([s*.054,.945,-.35],[.004,.006,.006],5,0,4,3);
    w.joint=4;
    const x = .046*s, z = .04*s;
    w.tube([[x,.5,0],[x,.38,.004],[x,.25,z+.085],[x,.014,z]],i=>[.04,.018,.013,.009][i],4,6,1,[1,0,0]);
    for (const d of [-1,0,1]) w.tube([[x,.014,z],[x+d*.059,.005,z-.102]],.006,4,3);
    w.joint=0;
    for (let j=0;j<7;j++) {
      const a = .029*j-.17;
      w.net([[[s*.06,.577,a-.052],[s*.109,.596,a+.052]],[[s*.113,.355+.014*j,a+.03],[s*.111,.365+.014*j,a+.045]]],j%2?0:1,1,false);
    }
  }
  wings(w,true);
}

// Flight, wing beat and neck extension. The feet trail behind and the bill stays level.
const stroke = (large: boolean) => /* glsl */ `
  float fly = go.x, h = ${large?'.58':'.17'}, root_ = ${large?'.085':'.049'};
  if (limb == 1.) {
    float d = abs(p.x)-root_, k = min(d,${large?'.47':'.26'}), o = d-k, side_ = sign(p.x);
    float a = .14+go.y, b = .42*a+go.z, t = d/${large?'.92':'.62'};
    vec3 air = vec3(side_*(root_+cos(a)*k+cos(b)*o),p.y+sin(a)*k+sin(b)*o,p.z);
    vec3 rest = vec3(side_*(root_*1.52-.03*t*t),h-p.z*.54+.04*t,${large?'-.19+t*.53':'-.095+t*.33'});
    p = mix(rest,air,fly);
    n = normalize(mix(vec3(side_,.45,0.),vec3(-side_*sin(a),cos(a),0.),fly));
  } else if (limb == 4.) {
    turn_(p,n,vec3(0.,h-.054,0.),-1.46*fly);
  } else if (limb == 3. || limb == 5.) {
    float f = limb == 3. ? 1. : smoothstep(.53,.919,p.y);
    p.y += f * ${large?'(.092*go.z*(1.-fly)-.233*fly)':'(-.046*fly)'};
    p.z += f * ${large?'(.064*fly-.043*go.z*(1.-fly))':'(-.033*fly)'};
  }`;

function cormorant(w: Sewing) {
  w.tube([[0,.088,.31],[0,.145,.125],[0,.235,0],[0,.314,-.074],[0,.451,-.034],[0,.512,-.098],[0,.52,-.153]],i=>[.015,.067,.112,.064,.032,.041,.023][i],0,7);
  w.tube([[0,.51,-.118],[0,.503,-.209],[0,.486,-.216]],i=>[.021,.011,.004][i],2,4);
  for (const s of sides) {
    w.tube([[s*.042,.23,0],[s*.067,.012,.035],[s*.057,.004,-.059]],.014,0,4,1,[1,0,0]);
    w.net([[[s*.04,.315,-.086],[s*.042,.143,.06]],[[s*.31,.49,-.06],[s*.33,.235,.14]],[[s*.61,.435,.024],[s*.63,.25,.187]]],1,1,false);
    for (let i=0;i<6;i++) {
      const y=.41-i*.029;
      w.net([[[s*.51,y,.057],[s*.52,y-.049,.102]],[[s*(.78-i*.022),y-.184,.19],[s*(.77-i*.021),y-.21,.21]]],0,1,false);
    }
  }
}

function seal(w: Sewing, lion: boolean) {
  const y = lion?.32:0;
  w.tube([[0,y,-.04],[0,y+.02,.19],[0,y-.012,.48],[0,y-.07,.93],[0,y-.14,1.32],[0,y-.16,1.56]],i=>[.17,.261,.294,.263,.129,.034][i],0,9);
  for (const s of sides) {
    w.tube([[s*.15,y,.26],[s*.34,y-.135,.34],[s*.47,y-.27,.68]],i=>[.083,.104,.032][i],2,5,.45);
    w.tube([[0,y-.13,1.28],[s*.081,y-.15,1.52],[s*.19,y-.169,1.75]],i=>[.06,.077,.03][i],2,5,.47);
  }
  if (!lion) for (const d of sides) for (let j=0;j<9;j++) {
    const t = .21+.19*(j%3)+.09*sin(j), z = .31+.16*Math.floor(j/3), r = j<3?.284:j<6?.294:.286;
    w.lump([d*r*sin(t),r*cos(t)-.009*j,z],[.031,.019,.044],2,0,4,2);
  }
  w.joint=1;
  w.tube([[0,y,.12],[0,y+.098,-.04],[0,y+.23,-.094],[0,y+.31,-.15]],i=>[.202,.188,.148,.107][i],0,8);
  w.lump([0,y+.312,-.169],[.149,.139,.169],0,.08,9,5);
  w.lump([0,y+.277,-.304],[.089,.069,.09],1,.22,7,4);
  w.lump([0,y+.321,-.377],[.044,.024,.025],2,.03,5,3);
  for (const s of sides) {
    w.lump([s*.097,y+.347,-.285],[.021,.021,.016],2,.07,5,3);
    if(lion) w.lump([s*.13,y+.33,-.092],[.026,.043,.017],2,.05,5,3);
    for (let j=0;j<4;j++) w.net([[[s*.062,y+.271,-.352],[s*.063,y+.274,-.351]],[[s*.18,y+.225+j*.021,-.36],[s*.18,y+.226+j*.021,-.36]]],3,1,false);
  }
  if (lion) {
    w.joint=2;
    w.lump([0,y+.221,-.274],[.081,.042,.104],2,.16,6,3);
  }
}

function flock(parent: THREE.Group, name: string, shape: (w: Sewing)=>void, colours: number[], n: number, motion: string) {
  const m = alive(motion,'locks '+name,.69);
  const row = new Many(sewn(shape,colours),m,n,true,false,'go',true);
  row.mesh.name = name;
  row.mesh.customDepthMaterial = m.userData.shade;
  parent.add(row.mesh);
  return row;
}

const raise = (lion: boolean) => /* glsl */ `
  if (limb > .5) {
    if (limb == 2.) turn_(p,n,vec3(0.,.56,-.18),-go.z);
    turn_(p,n,vec3(0.,${lion?'.32':'0.'},.06),go.x);
    float a = go.y, z = p.z;
    p.xz = vec2(p.x*cos(a)-z*sin(a),p.x*sin(a)+z*cos(a));
    n.xz = vec2(n.x*cos(a)-n.z*sin(a),n.x*sin(a)+n.z*cos(a));
  }`;

// The float rides just inside the boom, in the quiet corner before the landing. Its chain hangs off the shoreward corner.
function pontoon() {
  const p = new Plates(240), iron = 0x393d3e;
  for (const s of sides) {
    p.box(0x222727,0,-.29,s*.88,4.24,.43,.53);
    p.box(0x615b51,s*2.09,-.12,0,.18,.18,2.57);
  }
  for (let j=0;j<13;j++) p.box([0x938d81,0x837f76,0xa19c91][j%3],0,-.048,(j-6)*.2,4.4,.096,.187);
  p.box(iron,1.76,.069,1,.18,.14,.11);
  p.box(iron,1.76,.15,1,.45,.062,.085);
  for (let i=0;i<10;i++) {
    const a=i*.13, b=a+.14;
    p.pipe(i%2?0x65594b:iron,[1.76,.08-.53*a*a,1+a],[1.76,.08-.53*b*b,1+b],i%2?.032:.048);
  }
  return made([p.geometry()],'wood');
}

function bark(sound: Sound, distance: number) {
  const bus = sound.effects();
  if (!bus) return;
  const {ac,out}=bus, t=ac.currentTime, voice=ac.createOscillator(), throat=ac.createBiquadFilter(), gain=ac.createGain();
  voice.type='sawtooth';
  voice.frequency.setValueAtTime(98,t).linearRampToValueAtTime(172,t+.065).exponentialRampToValueAtTime(84,t+.29);
  throat.type='bandpass'; throat.frequency.value=515; throat.Q.value=2;
  gain.gain.setValueAtTime(0,t).linearRampToValueAtTime(.23/(1+(distance/18)**2),t+.04).exponentialRampToValueAtTime(.0001,t+.34);
  voice.connect(throat).connect(gain).connect(out);
  voice.start(t); voice.stop(t+.35);
}

export const animals: Builder = function* () {
  const object = new THREE.Group(), paint = [0xf8f7f0,0xa4aeba,0x252933,0xefaa30,0xce9062,0x141419];
  const gulls = flock(object,'Gulls',gull,paint,25,stroke(false)); yield;
  const herons = flock(object,'Great blue herons',heron,[0xcfd0c4,0x74899e,0x3c4755,0xe3a437,0x635c44,0x151d28],2,stroke(true)); yield;
  const seals = flock(object,'Harbour seals',w=>seal(w,false),[0x655f59,0xb4a796,0x1b1b19,0xb9b5aa],4,raise(false)); yield;
  const bull = flock(object,'Sea lion',w=>seal(w,true),[0x694933,0x967153,0x271b15,0xc6baa3],1,raise(true)); yield;
  const divers = flock(object,'Cormorants',cormorant,[0x1a2127,0x303a3e,0xd49531],2,''); yield;
  const guide = GUIDES[0], raft = pontoon(), seaX = -1.2, seaZ = 85;
  object.add(raft); yield;
  const pier = (x: number) => mix(guide[1],guide[3],(x-guide[0])/(guide[2]-guide[0]));
  const perches: P3[] = [];
  for (let i=0;i<10;i++) perches.push([DAM.walk[i%2]+(i%2?-.12:.12),TOP+1.136,mix(DAM.v0,DAM.v1,.075+i*.09)]);
  for (let i=0;i<4;i++) perches.push([DAM.works[1]-.12,DAM.high+1.136,mix(DAM.v0,DAM.v1,(i+1.44)/DAM.bays)]);
  for (const x of [-186,-208]) perches.push([x,LOW,pier(x)+1.23]);
  const homes: P3[] = [[-80,LOW,.04],[LADDER.u0+2.5,LOW+.17,LADDER.v0-.26]];
  const takeoff = [-100,-100], spots = [[12,85.8],[-3.7,70],[3,94.8]];
  const start = new Float64Array(perches.length).fill(-100), {x,z,u,v,n} = booms[0];
  let calling=false;
  return {object,move({time:t,u:me,v:across,y:height,away,sound}) {
    object.visible = away<350;
    if (!object.visible) return;
    gulls.n=herons.n=seals.n=bull.n=divers.n=0;
    for (let i=0;i<25;i++) {
      const phase = 1.7*i, flap = 17*t+phase;
      let px: number, py: number, pz: number, yaw: number, fly: number, bank: number;
      if (i<perches.length) {
        const home = perches[i], a = home[0], b = home[1], c = home[2], dir = i<10 && i%2===0?-1:1;
        const near = (a-me)**2+(c-across)**2+(b-height-1.1)**2<16;
        const long = 8.7+i%4;
        if (near && t-start[i]>=long) start[i]=t;
        const f = clamp((t-start[i])/long), angle = tau*f;
        const lift = sin(Math.PI*f);
        px = a+dir*(8*(1-cos(angle))+5*lift);
        pz = c+7*sin(angle);
        py = b+8*lift+2.6*clamp(lift*6);
        fly = clamp(lift*9);
        yaw = Math.atan2(dir*(8*sin(angle)+2.5*cos(angle/2)),-7*cos(angle))*fly+(1-fly)*(dir*1.57+.28*sin(t+phase));
        bank = .32*dir*fly;
      } else {
        const r = 10+i%5*2, angle = t*6.3/r+phase;
        px = 10+r*cos(angle); pz = 54+i%4*3+r*sin(angle);
        py = 9+i%6*1.39+1.27*sin(2*angle+phase);
        fly = 1; yaw = Math.atan2(-sin(angle),-cos(angle)); bank = -.28;
      }
      const beat = fly*(fly<1 ? .91 : clamp(.42+1.45*sin(t*1.27+phase)));
      gulls.add(px,py,pz,yaw,0,.94+.09*(i%3),bank);
      gulls.own!.setXYZ(i,fly,.74*beat*sin(flap),.68*beat*sin(flap-1.1));
    }
    gulls.done(1);
    for (let i=0;i<2;i++) {
      const home = homes[i], dir = i?1:-1;
      if (t-takeoff[i]>=21 && (me-home[0])**2+(across-home[2])**2+(height-home[1])**2<9) takeoff[i]=t;
      const f = clamp((t-takeoff[i])/21), a = tau*f;
      const rise = sin(Math.PI*f), fly=clamp(rise*12), beat = t*9.4+i;
      const px=home[0]-dir*20*sin(a), pz=home[2]-dir*(22*(1-cos(a))+7*rise);
      const yaw = Math.atan2(-dir*20*cos(a),dir*(22*sin(a)+3.5*cos(a/2)))*fly+(1-fly)*(i?2.84:2.34);
      herons.add(px,home[1]+rise*10,pz,yaw,.085*fly*cos(beat),1.1,-.21*fly);
      herons.own!.setXYZ(i,fly,.88*sin(beat),mix(sin(.74*t+i*4),.89*sin(beat-1.06),fly));
      const at = 8+i*15;
      divers.add(mix(x,u,at/n),SALT+.24+bob(t,at),mix(z,v,at/n),1.1+2.9*i);
    }
    divers.done(1); herons.done(2);
    for (let i=0;i<3;i++) {
      const long=10.6+i, clock=t+1+i*3.26, lap=Math.floor(clock/long), a=clock-lap*long;
      const dive=clamp(a-long+3.8), rise=clamp(a-long+1), turn=2.4*(lap+clamp((a-long+2.8)/1.8))+i;
      const px=spots[i][0]+(i===1?.71:1.65)*sin(turn), pz=spots[i][1]+1.38*cos(turn);
      const pitch=.19+.045*cos(2*t+i)-1.08*sin(Math.PI*dive)+.32*sin(Math.PI*rise);
      seals.add(px,SALT-.035+.053*cos(2.6*t+i)-1.54*(dive*dive-rise),pz,Math.atan2(me-px,pz-across),pitch);
      seals.own!.setXYZ(i,.12*sin(t+i)-.49*sin(Math.PI*dive),.24*sin(t*1.34+i*3),0);
    }
    const deck=SALT+.39+.043*sin(t*1.81), phase=(t+2)%14.7;
    raft.position.set(seaX,deck,seaZ);
    seals.add(seaX+1.34,deck+.28,seaZ-.49,1.82,0,.89);
    seals.own!.setXYZ(3,-.55+.084*cos(t),.16*sin(t*.7),0);
    seals.done(2);
    const call=phase<1.5?sin(Math.PI*clamp((phase%.75)/.48)):0;
    bull.add(seaX+.36,deck,seaZ+.45,2.03,0,1.32);
    bull.own!.setXYZ(0,-.14+.16*sin(.76*t)+.83*call,.23*sin(t*.73),.64*call);
    if (!calling && call>.08 && sound) {
      const distance=Math.hypot(me-seaX,across-seaZ);
      if (distance<65) bark(sound,distance);
    }
    calling=call>.08;
    bull.done(3);
  }};
};
