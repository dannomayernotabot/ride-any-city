import * as THREE from 'three';
import { Many } from '../../scene/many';
import { dye, lights, made, shine, type P3 } from '../kit';
import type { Builder } from '.';
import { Current, foam, pools, toe } from './dam-water';
import { bob, booms, dark, grey, mix, Plates, silver, Structure, words } from './dam-kit';
import { ladder, room, salmon, seat } from './dam-ladder';
import { DAM, LAKE, ROOM, SALT, TOP } from './plan';
import { weld } from './weld';

const { v0, v1, walk, works, high, sill, bays } = DAM, pitch = (v1-v0)/bays, half = (pitch-1.5)/2;
const pale = 0xc7c3b4, iron = 0x303539;
const pier = (i: number) => v0+i*pitch;

function support({ stone:p, steel:m, fine:f, lamps }: Structure, i: number) {
  const z = pier(i), x = walk[0], a = works[0], b = works[1];
  p.block(0x47413a,x-.25,SALT-1,z-.82,sill+.7,SALT+.42,z+.82);
  p.block(0x514f38,x-.2,SALT+.42,z-.78,sill+.6,SALT+1.23,z+.78);
  p.block(0x696259,x-.17,SALT+1.23,z-.75,sill+.6,TOP-2.65,z+.75);
  for (const d of [-1,1]) for (let k=0;k<8;k++) {
    const a=x+.98*k, v=z+d*.76, h=SALT+1.24;
    p.face(0x4a4935,[a,h,v],[a+.7,h,v],[a+.46,h+.31+.44*Math.sin(k+i)**2,v],[a+.1,h+.18,v],0x655f4e);
  }
  p.block(grey,x-.09,TOP-2.65,z-.75,a,TOP-.24,z+.75);
  p.block(0x918f85,a,TOP-2.65,z-.75,sill+.6,high-.32,z+.75);
  p.block(pale,a-.13,high-2.6,z-.77,b+.15,high-.29,z+.77);
  for (let j=0;j<9;j++) {
    const u = x-.1-j*.001, v = z-.63+j*.15, y = TOP-.3, w = .02+.07*Math.sin(3.8*j)**2;
    const h = y-.35-1.91*Math.sin(i*4+j*2)**2;
    p.face(j%3?0x817e70:0xb6ac97,[u,y,v],[u,y,v+w],[u,h+.36,v+w*.52],[u,h,v+w*.2]);
  }
  m.pipe(0x716259,[x-.21,TOP-.18,z+.47],[x-.21,1.46,z+.47],.044);
  for (const y of [2,4,6]) f.box(dark,x-.18,y,z+.47,.16,.076,.13);
  const c = i%3 ? 0x82705c : silver;
  m.pipe(c,[a+.2,high,z],[a+.2,high+4.16,z],.085,.052,7);
  for (const s of [-1,1]) {
    const v = z+s*.71;
    m.pipe(c,[a+.2,high+4,z],[a+.2,high+4.16,v],.044);
    m.box(dark,a+.2,high+4.13,v,.24,.095,.48);
    lamps.box(0xffebc8,a+.2,high+4.072,v,.21,.032,.38);
  }
  if (i===2) {
    m.pipe(iron,[a+.2,high+3,z],[a-.49,high+2.91,z],.06,.22,10);
    m.pipe(silver,[a-.5,high+2.91,z],[a-.29,high+2.94,z],.23,.065,10);
  }
}

function arch(p: Plates, z: number, upper: boolean) {
  const [x,u] = upper?works:walk, h = upper?high-.3:TOP-.24, drop = upper?.78:1.62;
  const arc = (k: number, a: number, dy = 0): P3 => {
    const t = k/10-1;
    return [a,h-(upper?.52:.49)-drop*(.85*t*t+.15*t**4)+dy,z+half*t];
  };
  for (let k=0; k<20; k++) {
    const a = arc(k,x), b = arc(k+1,x), c = arc(k+1,u), d = arc(k,u);
    p.face(0x514e48,a,b,c,d);
    for (const side of [x,u]) {
      const e = arc(k,side,.145), f = arc(k+1,side,.145);
      p.face(0x827f74,arc(k,side),arc(k+1,side),f,e);
      p.face(upper?0xa8a497:grey,e,f,[side,h,f[2]],[side,h,e[2]],upper?grey:0x908d84);
    }
  }
}

function machinery({ steel:m, fine:f }: Structure, z: number, open: boolean) {
  const a = works[0], x = sill, r = LAKE-3.7, gate = (k: number): [number,number] => {
    const t = k/7;
    return [x+.36-.37*(2*t-1)**2,r+.03+(open?.56:0)+t*4.24];
  };
  for (let i=0; i<7; i++) {
    const [u,y] = gate(i), [v,h] = gate(i+1);
    m.face(i%2?0x20262a:0x242c30,[u,y,z-half],[u,y,z+half],[v,h,z+half],[v,h,z-half]);
    m.box(iron,u-.035,y,z,.21,.12,2*half);
  }
  for (let k=-4; k<=4; k++) m.box(iron,x-.06,gate(0)[1]+2.12,z+k*1.1,.2,4.32,.12);
  for (const s of [-1,1]) {
    const v = z+s*(half-.47), h = TOP-3.14;
    for (const k of [0,3,7]) m.pipe(0x181c20,[a-.88,h,v],[x,gate(k)[1],v],.22,.13,5);
    m.pipe(iron,[a-.88,h,v-s*.29],[a-.88,h,z+s*half],.34,.34,8);
    m.pipe(iron,[x-.32,gate(7)[1]-.14,v],[x-.91,high,v],.064);
    // The cable drums and their rounded covers.
    const u = a+1.53;
    m.block(silver,u-.68,high,v-.47,u+.68,high+.31,v+.47);
    m.pipe(0xe1dfd4,[u,high+.27,v-.44],[u,high+.27,v+.44],.61,.61,12);
    for (const d of [-.44,.44]) m.pipe(pale,[u,high+.27,v+d],[u,high+.27,v+d+.01],.61,.001,12);
    f.pipe(dark,[u,high+.24,v],[x-.92,high+.24,v],.095);
    m.box(0x888c84,x-.92,high+.18,v,.54,.36,.64);
  }
  m.pipe(0xb6b8b3,[a+1.53,high+.38,z-half],[a+1.53,high+.38,z+half],.145,.145,7);
  m.box(silver,a+1.53,high+.21,z,1.05,.42,1.22);
  m.box(0xe3e2d6,a+1.53,high+.57,z,.86,.4,.74);
  for (let i=-2;i<=2;i++) f.box(dark,a+1.09,high+.57,z+i*.097,.032,.2,.034);
}

function* spill(s: Structure, w: Current, water: Plates, bay: number) {
  const z = pier(bay+.5), a = z-half, b = z+half, open = bay>=2 && bay<=4;
  const slope = (t: number) => SALT+(LAKE-3.7)*(1-(1-t)**2)-.24*(1-t)**4;
  const at = (i: number, v: number, dh = 0): P3 => {
    const t = i/16;
    return [mix(toe,sill+.52,t),slope(t)+dh,v];
  };
  const moss = (i: number,j: number) => {
    const band = i+.9*Math.sin(j*1.78+bay)+.58*Math.sin(j*3);
    return band<2.6 ? 0x4c3a44 : band<4 ? 0x53512c : band<8 ? (j%3?0x546a29:0x5f7d1e) : band<10 ? 0x465428 : 0x514f40;
  };
  for (let i=0; i<16; i++) {
    for (let j=0; j<7; j++) {
      const edge = (k: number) => mix(a,b,k/7);
      s.stone.face(moss(i,j),at(i,edge(j)),at(i,edge(j+1)),at(i+1,edge(j+1)),at(i+1,edge(j)),moss(i+1,j));
    }
    if (i<4) for (const v of [a,b]) {
      s.stone.face(0x443d36,at(i,v),at(i+1,v),at(i+1,v,-1),at(i,v,-1));
      if (open) w.strip(0,0x70ad99,at(i+1,v),at(i+1,v,.58),at(i,v,.58),at(i,v),1-(i+1)/16,1-i/16,bay);
    }
    const film = (k: number,v: number) => at(k,v,open?.58:.024);
    w.strip(open?0:5,open?0x82c3af:0x537064,film(i+1,a),film(i+1,b),film(i,b),film(i,a),1-(i+1)/16,1-i/16,bay);
  }
  s.stone.block(0x484434,sill-.43,SALT-2,a,sill+.52,LAKE-3.7,b);
  water.flat(0x42686c,sill+.15,a,sill+.65,b,LAKE);
  for (let j=-3; j<=3; j++) s.stone.box(0x595846,toe+1.35,SALT-.28,z+j*1.32,.84,.79,.6);
  if (bay===2) { yield; yield* w.sheet(pier); }
  if (open) { yield; yield* foam(w,z,half,bay); }
  if (bay===3 || bay===4) {
    // A smooth trough for smolts, with turned-up cheeks and hoops.
    const p = (i: number, d: number, h: number): P3 => {
      const t = i/18;
      return [sill+.5-13.6*t,LAKE+.81-5.47*t*t*(3-2*t)+h,z+2.61+d-.72*t*t];
    };
    for (let i=0; i<18; i++) {
      s.steel.face(0xd6d8cf,p(i,-.56,0),p(i,.56,0),p(i+1,.56,0),p(i+1,-.56,0));
      for (const d of [-.56,.56]) {
        s.steel.face(silver,p(i,d,0),p(i,d,.49),p(i+1,d,.49),p(i+1,d,0));
        s.fine.pipe(0xdcded9,p(i,d,.49),p(i+1,d,.49),.035);
      }
      if (i%4===1) s.steel.pipe(iron,p(i,-.59,.44),p(i,.59,.44),.042);
    }
  }
  yield;
  machinery(s,z,open); yield;
  arch(s.stone,z,false); arch(s.stone,z,true);
}

function* deck(s: Structure) {
  for (const [x,u,y,d] of [[...walk,TOP,.24],[...works,high,.3]]) {
    s.stone.block(0xb4afa1,x-.06,y-d,v0,u+.06,y,v1);
    for (const a of [x,u]) {
      s.stone.box(pale,a,y-.085,(v0+v1)/2,.2,.13,v1-v0);
      yield;
      const line = a+(a===x?.12:-.12);
      if (y===TOP) yield* s.fence(line,v0,line,v1,y);
      else s.rail(line,v0,line,v1,y,y,0x5e6463);
    }
  }
  for (let i=1; i<bays*3; i++) s.fine.flat(0x706f67,walk[0]+.05,pier(i/3),walk[1]-.05,pier(i/3)+.014,TOP+.004);
  for (const side of [-1,1]) {
    const x = side<0 ? walk[0]-.035 : works[1]+.04, y = (side<0 ? TOP : high)+.54, z = pier(side<0?1:5);
    s.steel.box(0x8a3423,x,y,z,.088,1,2.45);
    s.steel.box(0xffebbf,x+side*.046,y,z,.012,.89,2.34);
    words(s.fine,'KEEP CLEAR',x+side*.057,y+.2,z,.036,0x912820,side);
    words(s.fine,'OF THE DAM',x+side*.057,y-.195,z,.036,0x241e18,side);
  }
  for (const {x,z,u,v} of booms) {
    const y = (x<0?SALT:LAKE)+.064;
    s.steel.pipe(dark,[x,y,z],[u,y,v],.033);
  }
}

export const dam: Builder = function* (site) {
  const s = new Structure(), water = new Plates(), w = new Current(), object = new THREE.Group();
  yield;
  for (let i=0; i<=bays; i++) { support(s,i); yield; }
  for (let i=0; i<bays; i++) { yield* spill(s,w,water,i); yield; }
  yield* deck(s); yield;
  const jumps = yield* ladder(s,w,water);
  yield* room(s,w);
  const stone = weld(made([s.stone.geometry()],'concrete'),'concrete'); yield;
  const metal = weld(made([s.steel.geometry()],'paint'),'steel'); yield;
  const detail = weld(made([s.fine.geometry()],'paint'),'fine'); yield;
  const flow = w.mesh(), clock = w.clock; yield;
  const glow = new THREE.Mesh(s.glow.geometry(),new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
  const lamps = weld(lights([s.lamps.geometry()],0xffe5b3),'lamps'); yield;
  object.add(stone,metal,detail,flow,glow,lamps,pools(water)); yield;
  const fish = salmon(jumps); object.add(fish.mesh); yield;
  const floats = new Many(dye(new THREE.SphereGeometry(1,8,5).scale(.24,.24,.4),0xf57416),new THREE.MeshStandardMaterial({ vertexColors:true }),booms[0].n+booms[1].n+2,false);
  object.add(floats.mesh);
  return { object, move({time,night,away,u:ride,v:across,y}) {
    if (Math.abs(y-ROOM)<1.2 && Math.abs(ride-seat.x)<5 && across>seat.z-3) {
      site.solid(seat.x-1,seat.z+.68,.68); site.solid(seat.x,seat.z+.68,.68); site.solid(seat.x+1,seat.z+.68,.68);
    }
    clock.value = time;
    detail.visible = away<260;
    shine(lamps,night);
    fish.move(time);
    floats.n = 0;
    for (let j=0; j<booms.length; j++) {
      const {x,z,u,v,n} = booms[j], yaw = Math.atan2(x-u,v-z);
      for (let i=0; i<=n; i++) floats.add(mix(x,u,i/n),(j?LAKE:SALT)+bob(time,i),mix(z,v,i/n),yaw,.09*Math.sin(time+i));
    }
    floats.done(.4);
  } };
};
