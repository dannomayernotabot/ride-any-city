import * as THREE from 'three';
import { Many } from '../../scene/many';
import type { P3 } from '../kit';
import { dark, grey, mix, Plates, silver, Structure, words, yellow } from './dam-kit';
import { Current, leapPeriod, leapTime } from './dam-water';
import { bed } from './works-geometry';
import { BASINS, BRIDGE, CHAMBER, DAM, DOWN, LADDER, LAKE, LANDING, LOW, PLAZA, ROOM, SALT, SQUARE, TOP } from './plan';

const { u0, u1, v0, v1, pools } = LADDER, middle = (v0+v1)/2;
const [west,,east] = BRIDGE, [left,north,right,,,south] = CHAMBER, ceiling = PLAZA-.7;
const glass = north-.02, back = glass-1.32, windowAt = (i: number) => (left+right)/2+(i-2.5)*2.72, eye = ROOM+1.46;
const start = windowAt(0)-1.36, end = windowAt(5)+1.36;
export const seat = { x: (left+right)/2+3.3, z: south-1.6 };
const level = (i: number) => mix(SALT+.1,LAKE,i/(pools-1));
const concrete = 0x82827a, pale = 0xb7b6ac;
interface Leap { x: number; y: number; z: number }
// Alternate between the open pools below the bridge and the ones beside the square.
const runs = [17,5,8,18,3,7,19,4,9,18,6], cycle = 4*leapPeriod, interval = cycle/runs.length;

function grate(s: Structure,x: number,z: number,u: number,v: number,h: number) {
  for (const a of [x,u]) s.steel.box(dark,a,h,(z+v)/2,.09,.13,v-z+.24);
  for (const a of [z,v]) s.steel.box(silver,(x+u)/2,h,a,u-x,.1,.08);
  for (let a=x+.1; a<u; a+=.093) s.fine.flat(0x848d8a,a,z,a+.045,v,h+.035);
  for (let b=z+.2; b<v; b+=.26) s.fine.flat(silver,x,b,u,b+.027,h+.039);
}

// The first flight climbs beside the diffuser well. Fish turn under the crossing, then pass the long viewing pool.
export function* ladder(s: Structure,w: Current,water: Plates) {
  const {stone:p,steel:m} = s, x0 = DOWN.u0, x1 = BASINS[1][20];
  const bank = DAM.v1-.35, curb = SQUARE[1], low = LOW+.13, high = PLAZA-.26, bend = west-2;
  const jumps: Leap[] = [];
  for (const [x,u,h] of [[x0,west,low],[west,east,TOP-.74],[east,x1,high]]) {
    p.block(concrete,x,bed,bank,u,h,v0);
    p.block(grey,x,h-.13,bank-.05,u,h+.04,v0+.05);
    p.block(0x474235,x,SALT-.48,bank-.04,u,SALT+.74,bank+.06);
    p.block(0x665e4d,x,SALT+.74,bank-.03,u,SALT+1.27,bank+.06);
    if (x!==west) s.rail(x,bank+.29,u,bank+.29,h+.04);
    if (x===x0) yield;
  }
  yield;
  // The intake and the concrete island with the gratings over the well.
  const mouth = middle-1.18, gap = .56;
  p.block(concrete,x0,bed,middle,u0,low,v1);
  p.block(grey,x0,bed,v0,u0,low,v0+1);
  p.block(grey,x0,bed,v1,west,low,LANDING[1]);
  // Rusted guides flank the narrow saltwater entrance. A line of kelp marks high tide.
  p.block(concrete,x0,bed,v0+1,x0+.46,low,mouth-gap);
  p.block(concrete,x0,bed,mouth+gap,x0+.46,low,middle);
  for (const [a,b] of [[bank,mouth-gap],[mouth+gap,LANDING[1]]]) {
    const z = a===bank?b:a;
    const band = (y: number,h: number,c: number,t=c) => p.face(c,[x0-.012,y,a],[x0-.012,y,b],[x0-.012,h,b],[x0-.012,h,a],t);
    band(bed,SALT+.35,0x433b30,0x67573c);
    band(SALT+.35,SALT+.59,0x8a805e);
    band(SALT+.59,SALT+1.24,0x544939,0x4c492e);
    band(SALT+1.24,SALT+1.52,0x525a2d,0x757745);
    band(SALT+1.52,low-.15,0x69665c,concrete);
    p.block(grey,x0-.055,low-.15,a,x0+.43,low+.055,b);
    for (let i=0;i<8;i++) {
      const t=mix(a,b,(i+.5)/8), y=SALT+.71+.56*Math.sin(4*i)**2;
      p.face(0x514933,[x0-.022,y,t],[x0-.022,y+.08,t+.05],[x0-.022,SALT+1.53,t+.13],[x0-.022,SALT+1.52,t-.1],0x5e662e);
    }
    m.box(0x783d2f,x0-.044,low/2,z,.18,low+.28,.14);
    m.box(dark,x0+.48,low+.16,z+Math.sign(z-mouth)*.29,.58,.32,.53);
    const first = a===bank ? bank+.29 : z+.77, last = a===bank ? z-.77 : b-.19;
    const post = (v: number,h: number): P3 => [x0+.21,low+.055+h,v];
    for (const v of [first,(first+last)/2,last]) m.pipe(silver,post(v,0),post(v,1.04),.03);
    for (const h of [.58,1.04]) m.pipe(silver,post(first,h),post(last,h),.032);
  }
  const out = (i: number,d: number): P3 => [x0+.32-i*.68,SALT+.09-i*.006,mouth+.1*Math.sin(i)+d*(gap-.09+i*.15)];
  for (let i=0;i<6;i++) w.strip(8,0xcbe3db,out(i,-1),out(i,1),out(i+1,1),out(i+1,-1),i/6,(i+1)/6,3);
  yield;
  p.block(concrete,u0,SALT-.64,middle-.16,bend,low,middle+.17);
  p.block(concrete,u0,SALT-.46,middle+.17,bend,.61,v1);
  p.block(concrete,bend-.23,SALT-.46,middle,bend,low,v1);
  water.flat(0x315555,u0,middle,bend,v1,SALT+.73);
  for (let i=0;i<5;i++) grate(s,mix(u0,bend,i/5),middle+.1,mix(u0,bend,(i+1)/5),v1-.04,low);
  yield;
  for (const z of [v0+.45,middle+.48]) {
    for (const d of [-1,1]) {
      const x = u0-.84;
      m.pipe(yellow,[x+d*.94,low,z],[x+d*.13,low+2.57,z],.055);
      m.box(yellow,x+d*.94,low+.03,z,.26,.06,.24);
    }
  }
  m.box(yellow,u0-.84,low+2.57,(middle+v0)/2,.1,.21,5.96);
  m.box(0xf8d668,u0-.84,low+2.68,(middle+v0)/2,.23,.045,6);
  m.box(dark,u0-.84,low+2.36,middle-.97,.31,.23,.37);
  m.pipe(dark,[u0-.84,low+2.27,middle-.97],[u0-.84,low+.7,middle-.97],.019);
  yield;
  p.block(0x88857d,west,SALT-.71,v1,x1,ROOM+.37,curb);
  // The deep part of the viewing pool tucks into the gallery wall under a grating.
  for (const [a,b] of [[west,start],[end,x1]]) p.block(concrete,a,ROOM+.37,v1,b,eye+.86,curb);
  p.block(0x53645a,start,SALT-.2,back-.12,end,eye+.91,back-.03);
  p.block(concrete,start-.09,SALT-.32,back-.07,start,eye+.91,v1);
  p.block(concrete,end,SALT-.32,back-.07,end+.09,eye+.91,v1);
  p.block(0x78786a,start,eye+.85,back-.12,end,eye+.95,v1);
  p.block(concrete,west,eye+.86,v1,x1,ceiling-.18,curb);
  p.block(pale,west,ceiling-.18,v1,x1,ceiling-.13,curb);
  p.block(grey,east,ceiling-.13,v1,x1,PLAZA-.015,curb);
  p.block(concrete,west,SALT-.5,v0,east,TOP-.89,middle-.17);
  p.block(grey,west,SALT-.64,middle-.17,u1,TOP-.79,middle+.17);
  p.block(concrete,u1,SALT-.54,v0,x1,high,middle+.22);
  p.block(0x757368,u1,SALT-.54,middle+.22,x1,LAKE-.42,v1);
  water.flat(0x416970,u1-.06,middle+.22,x1+.1,v1,LAKE+.032);
  water.flat(0x355c5d,east-.08,v0,u1,middle,LAKE-.085);
  for (let i=0; i<6; i++) {
    const x = mix(east,u1,i/6);
    p.block(concrete,x,LAKE-.13,v0,x+.22,high-.14,middle-.13);
    if (i%2===1) grate(s,x,v0-.04,mix(east,u1,(i+1)/6),middle-.04,high-.15);
  }
  for (const x of [west+.09,east-.09]) { yield* s.fence(x,DAM.v1,x,curb,TOP,PLAZA); }
  yield* s.fence(east,curb+.1,SQUARE[2],curb+.1,PLAZA);
  for (const [x,u] of [[west,DAM.walk[0]+.12],[DAM.walk[1]-.12,east]]) s.rail(x,DAM.v1+.09,u,DAM.v1+.09,TOP);
  for (const z of [v0+.07,middle-.23]) m.pipe(silver,[u0,low-.42,z],[west,low-.42,z],.055);
  for (const z of [middle+.24,v1-.06]) {
    m.pipe(silver,[east,high-.52,z],[u1,high-.52,z],.065);
    for (let x=east; x<u1; x+=2) m.box(dark,x,high-.51,z,.09,.18,.24);
  }
  yield;
  const edges = Array.from({length:11},(_,i)=>mix(u0,bend,i/10));
  edges.push(west, ...Array.from({length:6},(_,i)=>mix(west,east+.85,(i+1)/6)),right-3,right-.34,u1-2.25,u1);
  for (let i=0; i<pools; i++) {
    const x=edges[i], u=edges[i+1], h=level(i), a=i<11?v0:middle+.17, b=i<10?middle-.16:v1;
    const stop = i===10?middle:x>=start && x<end?back-.11:b;
    const colour = i%2?0x385d58:0x426863;
    if (u<=start || x>=end) water.flat(colour,x,a,u,b,h);
    else {
      water.flat(colour,x,a,u,back-.06,h);
      if (x<start) water.flat(colour,x,back-.06,start,b,h);
      if (u>end) water.flat(colour,end,back-.06,u,b,h);
    }
    if (!i) water.flat(0x426561,x0,v0+1,u0,middle,SALT+.075);
    const slot = !i?mouth:i===11?middle+1.2:a+(i%2?1.06:stop-a-.99);
    const lip = h+.35;
    p.block(0x65675d,x-.115,h-.59,a,x+.115,lip,slot-.44);
    p.block(0x60635c,x-.115,h-.59,slot+.44,x+.115,lip,stop);
    p.block(0x424a33,x-.12,h-.64,slot-.44,x+.12,h-.09,slot+.44);
    for (const [j,k] of [[a,slot-.44],[slot+.44,stop]]) {
      m.pipe(silver,[x,lip,j],[x,lip,k],.085);
      m.box(dark,x,h+.11,k===slot-.44?k:j,.29,.53,.093);
    }
    w.fall(x,h,slot,i?level(i-1):SALT+.07,.432);
    for (let j=0;j<runs.length;j++) if (runs[j]===i) jumps[j]={x,y:level(i-1),z:slot};
    if (i%5===0) yield;
  }
  grate(s,u0-.25,v0+.99,u0+.77,middle-.11,low);
  grate(s,u1-.72,middle+.1,x1-.25,v1,high-.08);
  for (let i=0;i<4;i++) grate(s,mix(start,end,i/4),v1-1.21,mix(start,end,(i+1)/4),v1+.03,high-.07);
  jumps.forEach(({x,y,z},i)=>{for (let j=0;j<16;j++) w.drop(x+1.18,y+level(1)-level(0),z,2.399*j,i*interval+leapTime-.08);});
  return jumps;
}

function panel(p: Plates,x: number,z: number,label: string) {
  const y=eye+.03, c=0x213639;
  p.box(0x373b38,x,y,z,.86,1.52,.16);
  p.box(0xf1e5b7,x,y,z+.09,.76,1.39,.035);
  z+=.12;
  words(p,label,x,y+.4,z,.016,c);
  words(p,'SALMON',x,y-.43,z,.016,c);
  const a = (u: number,v: number): P3 => [x+u,y+v,z];
  p.face(c,a(-.31,.12),a(-.28,-.09),a(-.12,-.026),a(-.12,.026));
  p.face(0x34716a,a(-.21,0),a(.053,-.087),a(.31,0),a(.053,.116));
  p.face(c,a(-.1,.057),a(.055,.09),a(-.024,.19),a(-.06,.09));
  p.box(0xf6deb0,x+.2,y+.019,z+.005,.027,.026,.004);
}

// Baked pools of light keep the gallery dim even in full sun.
export function* room(s: Structure,w: Current) {
  const p = s.glow, z = north+.32, edge = north+1.05, black = 0x141918;
  p.block(0x292a26,left,ROOM-.29,north,right,ROOM,south);
  p.block(0x1e201d,left,ceiling,north,right,ceiling+.12,south);
  p.block(0x282822,left-.16,ROOM,DOWN.v1,left,ceiling,south);
  p.block(0x242622,right,ROOM,north,right+.14,ceiling,south);
  p.block(0x2b2b27,left,ROOM,south,right,ceiling,south+.22);
  // The six windows share one tank. The sill and lintel run its whole length.
  p.block(0x41413a,left,ROOM,glass,start,ceiling,z);
  p.block(0x373932,end,ROOM,glass,right,ceiling,z);
  p.block(0x35362e,start,ROOM,glass,end,eye-.89,z);
  p.block(0x2c302c,start,eye+.89,glass,end,ceiling,z);
  p.block(0x45463e,start,ROOM,z,end,ROOM+.13,edge);
  p.flat(yellow,start,edge-.109,end,edge-.01,ROOM+.134);
  p.pipe(black,[start,ROOM+1.02,edge-.18],[end,ROOM+1.02,edge-.18],.042,.042,7);
  for (let i=0; i<=6; i++) {
    const x = start+i*2.72;
    p.pipe(black,[x,ROOM+.12,edge-.18],[x,ROOM+1.02,edge-.18],.032);
    if (i%3===1) panel(p,x,z+.075,i===1?'COHO':'CHUM');
  }
  yield;
  for (let i=0;i<6;i++) {
    const x = windowAt(i), h = .685, r = .89;
    for (const d of [-1,1]) {
      const a = x+d*r, b = x+d*h;
      p.block(0x363732,Math.min(a,x+d*1.36),eye-r,glass,Math.max(a,x+d*1.36),eye+r,z);
      p.face(0x3f5046,[a,eye-r,z],[b,eye-h,glass],[b,eye+h,glass],[a,eye+r,z],0x2a332d);
      p.face(d<0?0x577567:0x292e28,[x-r,eye+d*r,z],[x+r,eye+d*r,z],[x+h,eye+d*h,glass],[x-h,eye+d*h,glass]);
      p.box(black,b,eye,glass,.03,h*2,.035);
      p.box(black,x,eye+d*h,glass,h*2,.03,.035);
    }
    w.strip(7,0x5fa08c,[x-h,eye-h,glass],[x+h,eye-h,glass],[x+h,eye+h,glass],[x-h,eye+h,glass]);
    p.face(0x224e42,[x-1.36,eye-1,back],[x+1.36,eye-1,back],[x+1.36,eye+.18,back],[x-1.36,eye+.18,back],0x5fa08c);
    p.face(0x5fa08c,[x-1.36,eye+.18,back],[x+1.36,eye+.18,back],[x+1.36,eye+1,back],[x-1.36,eye+1,back],0xb0dbc3);
    for (let j=0;j<21;j++) {
      const a = x+1.2*Math.sin(j*74+i), y = eye+.82*Math.cos(j*54+i*3);
      p.box(0x82b79e,a,y,back+.085,.012,.019,.009);
    }
    p.face(0x39403a,[x-1.3,ROOM+.005,edge],[x+1.3,ROOM+.005,edge],[x+.83,ROOM+.005,edge+1.39],[x-.83,ROOM+.005,edge+1.39],0x292a26);
    if (i===2) yield;
  }
  p.block(0x214b41,start-.3,eye-1,back,start+.018,eye+1,glass);
  p.block(0x214b41,end-.018,eye-1,back,end+.3,eye+1,glass);
  p.flat(0x215744,start,back,end,glass,eye-.96);
  p.flat(0x96c9ad,start,back,end,glass,eye+.84);
  // A deep concrete seat covers the high corner of the map water along the back wall.
  p.block(0x343530,seat.x-1.64,ROOM,seat.z,seat.x+1.64,ROOM+.51,south);
  p.block(0x393731,seat.x-1.64,ROOM+.51,seat.z+.55,seat.x+1.64,ROOM+1.05,south);
  for (let j=0;j<5;j++) p.box(0x65503b,seat.x,ROOM+.53,seat.z+j*.11,3.34,.05,.095);
  for (let i=0;i<7;i++) {
    const x = mix(left,right,(i+.5)/7);
    p.face(0x42392c,[x-.61,ROOM+.004,south-.12],[x+.61,ROOM+.004,south-.12],[x+1.51,ROOM+.004,south-2.55],[x-1.51,ROOM+.004,south-2.55],0x292a26);
    p.box(0x484033,x,ceiling-.16,south-1.36,1.58,.31,.35);
    p.box(0xffd398,x,ceiling-.32,south-1.36,1.37,.032,.23);
    p.box(0xe9b577,x,ROOM+.41,south-.025,.37,.094,.07);
    p.face(0x57442f,[x-.61,ROOM,south-.012],[x+.61,ROOM,south-.012],[x+1.23,ROOM+1.65,south-.012],[x-1.23,ROOM+1.65,south-.012],0x2b2b27);
  }
  yield;
}

function salmonShape() {
  const p = new Plates(), flank = 0x9ebcb2, fin = 0x466560;
  const section = (z: number,r: number,k: number): P3 => [r*.53*Math.sin(k*Math.PI/4),r*Math.cos(k*Math.PI/4),z];
  const c = [0x304a45,0x61847b,flank,0xd3dacf,0xd3dacf,flank,0x61847b,0x304a45];
  const line = [[-.35,.008],[-.28,.056],[-.17,.081],[-.03,.086],[.12,.06],[.237,.022],[.255,.013]];
  for (let j=1; j<line.length; j++) for (let k=0; k<8; k++) {
    const a = (i: number,t: number) => section(line[i][0],line[i][1],t);
    p.face(c[k],a(j-1,k),a(j-1,k+1),a(j,k+1),a(j,k));
  }
  for (const d of [-1,1]) {
    p.face(fin,[0,0,.22],[0,d*.022,.225],[0,d*.081,.35],[0,0,.318]);
    p.face(fin,[d*.041,0,-.16],[d*.058,-.056,-.076],[d*.048,-.028,-.08],[d*.035,-.03,-.17]);
    p.box(0x111e1b,d*.03,.014,-.27,.011,.015,.018);
  }
  p.face(fin,[0,.071,-.046],[0,.128,.034],[0,.099,.034],[0,.062,.071]);
  return p.geometry();
}

export function salmon(jumps: Leap[]) {
  const rise = level(1)-level(0);
  const fish = new Many(salmonShape(),new THREE.MeshStandardMaterial({vertexColors:true,emissive:0x18382e,side:THREE.DoubleSide,roughness:.31}),19,false);
  return {mesh:fish.mesh,move(t: number) {
    fish.n=0;
    for (let i=0;i<18;i++) {
      const a = i*2.4+t*.58, x = windowAt(Math.floor(i/3))+.44*Math.sin(a)+.21*Math.sin(.39*t+i);
      fish.add(x,eye+.32*Math.sin(i*2.09+t*.64)+.06*Math.cos(a*3),glass-.27-(i%3)*.33+.078*Math.cos(a),Math.PI/2+.15*Math.sin(5*t+i),.095*Math.cos(a),.86+(i*7%9)*.05);
    }
    const clock = (t%cycle+cycle)%cycle, i = Math.floor(clock/interval), f = (clock-i*interval)/leapTime;
    if (f<1) {
      const {x,y,z} = jumps[i];
      fish.add(x+2.4*(f-.5),y-.12+rise*f+3.62*f*(1-f),z,Math.PI/2,Math.atan2(rise+3.62*(1-2*f),2.4));
    }
    fish.done(1);
  }};
}
