import * as THREE from 'three';
import type { Landmark } from '..';
import { group, made, rect, type P3 } from '../kit';
import { Boatyard } from './shellhouse';

const olive=0x7d7f4e, white=0xeeeede, zinc=0xc0c3bf, steel=0x44494a, glass=0x4e6978, grey=0xa7a39a;
const fingers=[-17.69,-4.69,8.31], start=29.57, deck=.18, angle=-Math.PI/6, fx=37.12, fz=37.96;
const turn = (x: number,z: number): [number,number] => [fx+x*Math.cos(angle)+z*Math.sin(angle),fz+z*Math.cos(angle)-x*Math.sin(angle)];

const approach=(x: number)=>.76-.05*(x+11);
function shell() {
  const wall=new Boatyard(24);
  wall.box(0x848471,4,2.48,2,30,8.56,33);
  wall.box(olive,-1.5,3.61,-17.35,45,10.42,12.3);
  wall.box(olive,-14.6,3.48,15.63,12.2,10.94,15.74);
  wall.box(0x767575,22.5,-2.08,-2.05,7.13,4.31,39.9);
  return made([wall.geometry()],'concrete');
}

function* hall(pane: Boatyard, metal: Boatyard) {
  // The rowing bays stop short of the lake. The roof continues out over the apron.
  metal.box(steel,4.6,6.73,2.1,33.1,.33,34.05);
  metal.box(zinc,4.6,6.96,2.1,33.34,.19,34.3);
  for (let i=0;i<22;i++) metal.box(0xacafac,i*1.5-11,7.074,2.1,.041,.065,34.1);
  for (let i=0;i<5;i++) {
    const z=-10.9+i*6.46;
    metal.box(steel,19.04,3.31,z,.19,6.54,6.18);
    pane.box(glass,19.18,5.67,z,.105,1.38,5.86);
    for (let j=-2;j<=2;j++) metal.box(zinc,19.26,5.68,z+j*1.004,.113,1.41,.069);
    metal.box(white,19.23,4.83,z,.32,.23,6.02);
    for (let j=0;j<14;j++) {
      const y=.34+j*.32;
      if (j===6 || j===7) pane.box(0x536770,19.2,y,z,.12,.294,5.69);
      else metal.box(j%2?0xc1c3b6:0xb8bcb2,19.19,y,z,.115,.297,5.72);
    }
    for (const t of [-1,1]) {
      metal.box(steel,19.22,2.42,z+t*2.91,.29,4.63,.124);
      metal.box(0x272c2d,19.28,.85,z+t*2.38,.11,.054,.41);
    }
    metal.box(grey,20.31,3.25,z+3.23,.35,6.89,.37);
  }
  yield;
  // The higher north wing steps back twice under a clerestory.
  metal.box(zinc,-1.5,8.82,-17.35,45.36,.22,12.63);
  metal.box(0x727552,-4,8.94,-18.3,37.52,1.04,6.82);
  pane.box(0x647c82,-4,9.17,-14.84,36.9,.39,.12);
  metal.box(zinc,-4,9.52,-18.34,38,.16,7.17);
  for (let j=0;j<28;j++) metal.box(white,-22.09+j*1.34,9.18,-14.73,.08,.46,.105);
  for (const t of [-1,1]) {
    for (let i=0;i<12;i++) {
      const x=-22.15+i*3.72,z=-17.35+t*6.17;
      for (const y of [2.42,7.67]) {
        if (t>0 && x>-11.2 && y<7) continue;
        metal.box(white,x,y,z,1.34,1.35,.17);
        pane.box(i%4?glass:0x73888b,x,y,z+t*.11,1.09,1.1,.095);
        metal.box(zinc,x,y-.64,z+t*.13,1.41,.09,.23);
      }
    }
    for (const h of [2.5,7.14]) for (const z of [-21,-17.5,-14]) {
      metal.box(white,-1.5+t*22.53,h,z,.17,1.43,1.39);
      pane.box(glass,-1.5+t*22.67,h,z,.1,1.16,1.12);
    }
  }
  metal.box(steel,-14.6,8.94,15.63,12.54,.28,16.08);
  metal.box(0x939998,-14.6,9.1,15.63,12.27,.12,15.81);
  for (const x of [-18.2,-14.78]) {
    metal.box(zinc,x,9.54,12.2,2.5,.86,3.75);
    for (let i=0;i<7;i++) metal.box(steel,x,9.99,10.89+i*.42,2.13,.061,.2);
  }
  pane.box(glass,-20.74,2.03,16.04,.16,3.67,14.69);
  pane.box(0x3e5963,-14.6,2.04,23.55,11.93,3.7,.16);
  pane.box(glass,-14.6,6.37,23.59,3.21,4.85,.12);
  for (let j=0;j<=8;j++) metal.box(white,-20.87,2.08,8.8+1.811*j,.17,3.8,.1);
  for (let j=0;j<=7;j++) metal.box(white,-20.51+1.69*j,2.08,23.68,.1,3.84,.18);
  for (const y of [1.37,2.68,3.91]) {
    metal.box(zinc,-20.88,y,16.04,.2,.116,14.82);
    metal.box(zinc,-14.6,y,23.71,12.12,.127,.22);
  }
  for (const y of [5.5,7.1,8.72]) metal.box(white,-14.6,y,23.68,3.24,.112,.13);
  yield;
  // From Walla Walla Road the entrance is in the recess between the wings.
  pane.box(glass,-11.075,3.2,-1.7,.18,6.2,18.51);
  for (let i=0;i<=12;i++) metal.box(white,-11.21,3.19,-10.88+i*1.53,.18,6.27,.081);
  for (const h of [.34,3.35,5.17]) metal.box(zinc,-11.25,h,-1.7,.21,.12,18.6);
  metal.box(steel,-11.36,4.24,-1.7,.31,1.56,17.98);
  metal.letters('CONIBEAR SHELLHOUSE',16.74,1.03,white,(u,v,d)=>[-11.56-d,4.24+v,u-1.7]);
  metal.box(zinc,-13.11,3.28,-1.7,4.41,.17,11.16);
  for (const t of [-1,1]) {
    metal.box(steel,-14.61,1.5,-1.7+t*5.3,.18,3.43,.17);
    metal.box(white,-11.35,1.72,-1.7+t*.16,.086,1.32,.053);
  }
  for (let i=0;i<6;i++) {
    const l=-24.28+i*2.22, r=l+2.22;
    metal.quad(i%2?grey:0xb2afa6,[l,approach(l),-8.23],[l,approach(l),4.87],[r,approach(r),4.87],[r,approach(r),-8.23]);
  }
  for (const z of [-8.23,4.87]) metal.quad(grey,[-24.28,approach(-24.28),z],[-11,approach(-11),z],[-11,-.8,z],[-24.28,-.8,z]);
  pane.box(glass,5.14,3.23,18.54,26.87,6.14,.19);
  for (let i=0;i<=16;i++) metal.box(zinc,-8.26+i*1.675,3.22,18.69,.098,6.19,.18);
  for (const y of [.49,3.72,5.59]) metal.box(white,5.15,y,18.72,26.83,.134,.19);
}

function* landing(metal: Boatyard, wood: Boatyard, boats: Boatyard) {
  // The shore and the three fingers already stand above the lake in the ground mesh.
  for (let i=0;i<10;i++) metal.box(i%3?0xbeb9ad:0xb5b2a8,22.49,.106,-20+i*3.99,7.14,.148,3.967);
  wood.box(0x594538,27.83,-1.96,-2.05,3.51,4.18,39.87);
  const brown=[0x986e4f,0x87604b,0x9a735a,0x896a55,0xa17c60];
  for (let i=0;i<180;i++) {
    const z=-22+i*.2215;
    wood.quad(brown[(3*i)%5],[26.06,deck,z],[29.57,deck,z],[29.57,deck,z+.214],[26.06,deck,z+.214]);
  }
  for (const z of fingers) {
    wood.box(0x514843,start+10,-.104,z,20,.47,3.51);
    for (let j=0;j<90;j++) {
      const x=start+j*20/90;
      wood.quad(brown[(j*7+Math.floor(j/8))%5],[x,deck,z-1.75],[x+.215,deck,z-1.75],[x+.215,deck,z+1.75],[x,deck,z+1.75]);
    }
    for (const t of [-1,1]) for (const x of [31.2,39.5,48.72]) {
      wood.box(0x4e4237,x,-2,z+t*1.67,.22,4.6,.23);
      metal.box(white,x,.608,z+t*1.67,.26,.105,.28);
      metal.box(steel,x-.41,.24,z+t*1.52,.38,.13,.096);
    }
    yield;
  }
  // A light shelter over the spares, open on all sides.
  metal.box(steel,23.09,4.19,5.32,3.45,.18,20.18);
  metal.box(zinc,23.09,4.31,5.32,3.55,.13,20.29);
  for (const z of [-4.21,1.67,8.75,14.73]) {
    for (const x of [21.69,24.5]) metal.box(steel,x,2.13,z,.13,4.04,.14);
    for (let i=0;i<3;i++) metal.box(zinc,23.09,.86+1.07*i,z,2.89,.12,.157);
  }
  for (let i=0;i<3;i++) boats.eight(23.15,.98+1.07*i,5.28,[white,0xe0cd58,0x99542a][i]);
  boats.eight(27.65,deck+.84,-10.31,0xe6d065,false,true);
  boats.eight(start+10,deck+.84,fingers[1]-.57,white,true,true);
  boats.oars(25.52,deck,12.6);
  boats.oars(22.34,deck,-12.2);
  for (const z of [-21.07,16.82]) {
    metal.tube(zinc,[[28.95,deck,z],[28.95,8.68,z]],[.072,.04],8);
    for (let i=0;i<6;i++) {
      const at=(j: number,y: number): P3 => [28.95+j*.43,8.57-y-.014*j*j,z+.22*Math.sin(j*1.46)];
      metal.quad(i<2?0xe6bb57:0x513778,at(i,0),at(i+1,0),at(i+1,1.49),at(i,1.49));
    }
  }
}

function floatHouse() {
  const m=new Boatyard();
  m.box(steel,0,.02,0,25,.74,16);
  m.box(0xc3c5be,0,2.36,0,24.14,4.12,15.37);
  for (const t of [-1,1]) {
    m.quad(zinc,[-12.49,5.78,0],[12.49,5.78,0],[12.49,4.36,t*8],[-12.49,4.36,t*8]);
    m.quad(0xa6aaa5,[t*12.07,4.42,-7.69],[t*12.07,4.42,7.69],[t*12.07,5.77,.02],[t*12.07,5.77,-.02]);
    m.box(white,0,4.3,t*7.94,25,.18,.15);
    for (const z of [-4.86,0,4.86]) {
      m.box(steel,t*12.11,2.04,z,.17,3.32,4.38);
      for (let j=0;j<9;j++) m.box(j===6?glass:0xa4abae,t*12.22,.62+j*.346,z,.12,.322,4.02);
    }
    for (let j=0;j<24;j++) m.box(0xa7adae,j-11.5,2.39,t*7.72,.068,3.91,.13);
  }
  for (let i=-3;i<=3;i++) m.box(white,i*3.37,5.84,0,1.17,.33,.87);
  const o=made([m.geometry()],'paint');
  o.rotation.y=angle; o.position.set(fx,-3.2,fz);
  return o;
}

function* build(root: THREE.Group) {
  const pane=new Boatyard(600), metal=new Boatyard(2900), wood=new Boatyard(700), boats=new Boatyard(1300);
  yield* hall(pane,metal);
  yield* landing(metal,wood,boats);
  const glassWall=made([pane.geometry()],'glass'); yield;
  const roof=made([metal.geometry()],'paint'); yield;
  const dock=made([wood.geometry()],'wood'), hulls=made([boats.geometry()],'paint'); yield;
  const shed=floatHouse();
  root.userData.shed=shed;
  shed.position.y=root.userData.level ?? -3.2;
  root.add(glassWall,roof,dock,hulls,shed);
}

export const conibear: Landmark = {
  name:'Conibear Shellhouse', lat:47.652890, lon:-122.299814, clear:50,
  body:[rect(45,12.3,-1.5,-17.35),rect(30,33,4,2),rect(12.2,15.74,-14.6,15.63),rect(3,19.38,23.09,5.32),
    rect(25,16).map(([x,z])=>turn(x,z))],
  build() {
    const root=group(shell());
    root.userData.work=build(root);
    return root;
  },
  move(o) {
    const d=o.userData;
    if (!d.work) return;
    const start=performance.now();
    do {
      if (d.work.next().done) { d.work=null; break; }
    } while (performance.now()-start<2);
  },
  fit(o,land) {
    const p=o.position, y=land(p.x+fx,p.z+fz);
    if (y===null) return;
    o.userData.level=y-p.y;
    if (o.userData.shed) o.userData.shed.position.y=y-p.y;
  },
  visit(o,_t,_night,_east,_south,world) {
    if (!o.userData.work && !o.userData.floor) {
      o.userData.floor=true;
      const p=o.position;
      world.walkways.push((u,v)=>{
        const x=u-p.x,z=v-p.z;
        if (x>=19 && x<=start && z>=-22 && z<=17.9) return p.y+deck;
        if (x>=start && x<=start+20) for (const a of fingers) if (Math.abs(z-a)<=1.75) return p.y+deck;
        if (x>=-24.28 && x<=-11 && Math.abs(z+1.68)<6.55) return p.y+approach(x);
      });
      world.version++;
    }
    return false;
  },
};
