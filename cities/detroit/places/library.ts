import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, Facade, flood, group, join, lights, made, plate, prism, rect, rod, shine, type Parts } from '../../../src/landmarks/kit';

const white = 0xece7dc, marble = 0xd6d1c6, shade = 0xaaa496, bronze = 0x695543, patina = 0x305253;
const width = 4.62, ink = 0x2a303c, sides = [-1,1];
const b = (x: number,y: number,z: number,w: number,h: number,d: number,c: number) => dye(box(w,h,d,x,y,z),c);
const at = (g: THREE.BufferGeometry,x: number,z: number) => g.clone().translate(x,0,z);

// One reading-room bay. Recess the fan and the tall sash together, behind the little balcony.
function readingRoom() {
  const shape = new THREE.Shape(), arc = new THREE.Shape(), fan = new THREE.Shape();
  shape.moveTo(-width/2,8.46); shape.lineTo(-1.39,8.46); shape.absarc(0,13.92,1.39,Math.PI,0,true);
  shape.lineTo(1.39,8.46); shape.lineTo(width/2,8.46); shape.lineTo(width/2,16.04); shape.lineTo(-width/2,16.04);
  arc.absarc(0,13.92,1.39,0,Math.PI,false); arc.absarc(0,13.92,1.78,Math.PI,0,true);
  fan.absarc(0,13.71,1.38,0,Math.PI,false);
  const p = [plate(shape,1.55,-60.25,marble),plate(arc,.29,-60.5,white),plate(fan,.25,-59.03,bronze),
    b(0,13.64,-59,2.8,.29,.22,bronze),dye(rod(.39,.39,.13,0,0,0,16).rotateX(Math.PI/2).translate(0,14.17,-59.23),shade),
    b(0,8.61,-60.09,2.96,.3,.86,shade),b(0,9.64,-60.34,2.97,.16,.46,white),
    b(0,9.14,-60.29,.69,1,.49,marble),b(0,17.29,-60.31,.98,1.27,.16,ink)];
  for (let i=-4;i<=4;i++) if (Math.abs(i)>1) p.push(dye(rod(.068,.09,.85,i*.29,8.71,-60.39,6),white));
  for (const x of [-.53,0,.53]) p.push(b(x,11.25,-59.18,.08,4.38,.13,bronze));
  for (const y of [10.81,12.25,13.48]) p.push(b(0,y,-59.17,2.68,.08,.14,bronze));
  for (const s of sides) {
    p.push(b(s*1.24,11.27,-59.06,.29,4.62,.38,bronze));
    for (let i=1;i<4;i++) p.push(b(0,0,0,.06,1.25,.09,shade).rotateZ(s*i*.42).translate(s*.63*Math.sin(i*.42),13.74+.63*Math.cos(i*.42),-59.16));
  }
  return join(p);
}
const upper = readingRoom();
const pier = join([b(0,12.14,-60.35,.86,7.17,.49,white),b(0,8.69,-60.35,1.21,.47,.85,white),
  b(0,15.79,-60.41,1.36,.31,.78,white),...[-1,1].map(s=>b(s*.47,15.58,-60.66,.27,.34,.4,marble)),
  ...[-2,-1,0,1,2].map(i=>b(i*.145,12.11,-60.61,.058,6.24,.08,marble))]);
const lower = join([b(0,4.66,-60.27,1.92,3.23,.45,shade),b(0,4.66,-60.49,1.56,2.86,.23,ink),
  b(0,4.66,-60.66,.08,2.81,.11,bronze),b(0,5.39,-60.66,1.46,.08,.11,bronze),
  b(0,6.25,-60.39,2.34,.26,.8,white),b(0,3.03,-60.42,2.17,.2,.88,white)]);
const globe = dye(new THREE.SphereGeometry(.31,12,8),0xfff3d9);
const lamp = join([dye(rod(.24,.09,3.49),patina),dye(rod(.47,.37,.54),patina),
  ...[.66,1.13,2.92,3.38].map(y=>dye(rod(.24,.24,.14,0,y),patina))]);
const pot = join([dye(rod(.37,.54,.74),white),dye(rod(.56,.56,.1,0,.7),shade)]);
const shrub = join([
  ...Array.from({length:22},(_,i)=>{
    const a = i*2.4, r = .68-i*.018;
    return dye(new THREE.IcosahedronGeometry(.24).scale(1,1.4,1).translate(r*Math.cos(a),1+i*.07,r*Math.sin(a)),
      [0x475728,0x596e31,0x708143,0x52642c,0x374a24][i%5]);
  }),
  ...[0,1,2].map(i=>dye(new THREE.IcosahedronGeometry(1,1).scale(.78-.16*i,.84,.76-.16*i).rotateY(i).translate(0,1.26+.39*i,0),
    [0x46542f,0x556934,0x677c3b][i]))]);

function lettering() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 1024; c.height = 64;
  g.font = '46px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = 'white';
  const text = 'DETROIT PUBLIC LIBRARY';
  for (let i=0;i<text.length;i++) g.fillText(text[i],50+i*44,49);
  const o = new THREE.Mesh(new THREE.PlaneGeometry(12,.76).translate(0,7.63,22.54),
    new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(c),alphaTest:.34,color:0xf5d8a4}));
  o.userData.ownMap = true;
  return o;
}

function library() {
  const stone: Parts = [], glass: Parts = [], posts: Parts = [], shrubs: Parts = [], bulbs: Parts = [], panes: Parts = [];
  const wings = new Facade();
  // Between the two long rear wings the stacks stop short of the garden.
  for (const [x,z,w,d,h] of [[0,-21.5,57,39,17.2],[0,6.25,92,22.5,17.8],[-57.4,22.4,27.6,73.6,14.6],
    [58.6,21.5,25.8,73.2,14.8]]) {
    const p = rect(w,d,x,z);
    wings.ring(p,0,h,{style:h<15?'piers':'plaster',colour:h<15?0xbab3a6:marble,bay:h<15?2.2:3.12,floor:4.4,above:true,skip:z===6.25?[2]:[]});
    stone.push(prism(p,-1.5,.72,shade),prism(rect(w+.74,d+.74,x,z),h-.41,h,white),prism(p,h,h+.34,0x827e76),
      b(x,h+.55,z,w*.58,.48,d*.62,shade));
  }
  // Cass Avenue. Four red piers stand clear of the glazed doors and bronze screens.
  const granite = 0x393730;
  stone.push(b(0,8.76,17.1,91,17.44,.8,marble),b(0,7.98,20,23,2.08,5,granite),
    b(0,-.59,20.3,23,1.1,5.8,shade),b(0,-.71,23.4,14,1,.46,marble),b(0,-.83,23.83,14,.9,.46,white),
    b(0,19.27,10.8,10,2.95,8,shade),b(0,20.8,10.8,10.5,.32,8.5,white));
  for (const [y,c] of [[8.3,shade],[14.44,white],[14.74,shade],[17.21,white]]) stone.push(b(0,y,17.49,90,.22,.64,c));
  for (let i=-11;i<=11;i++) {
    const x = 3.84*i;
    posts.push(b(x,11.39,17.54,2.07,4.94,.19,bronze),b(x,15.93,17.56,1.18,1.67,.16,ink));
    (i%4===1 || i%3===-1 ? posts : panes).push(b(x,11.44,17.66,1.84,4.68,.07,0x344659));
    for (const y of [10.12,12.87]) posts.push(b(x,y,17.73,1.97,.12,.11,ink));
    posts.push(b(x,11.42,17.72,.1,4.85,.09,ink));
    if (Math.abs(i)<=3) continue;
    stone.push(b(x,3.71,17.94,3.84,8.7,1.1,marble));
    (i%3 ? posts : panes).push(b(x,3.6,18.53,2.81,6.97,.15,ink));
    for (const y of [2.4,5.64]) posts.push(b(x,y,18.62,2.9,.12,.16,ink));
    posts.push(b(x,3.6,18.62,.12,7,.16,ink));
  }
  for (const s of sides) {
    stone.push(b(9.18*s,2.99,20,4.64,8,5,granite));
    for (const x of [1.38,4.14]) {
      posts.push(b(s*x,3.4,22,.49,7.2,.8,0x992e24),b(s*x,6.68,22,.52,.56,.86,ink));
      for (let j=0;j<3;j++) posts.push(b(s*x,.12+j*.15,22,.54,.057,.84,0xe8be73));
    }
  }
  posts.push(b(0,3.46,17.79,13.94,7.39,.48,ink));
  for (let i=-2;i<=2;i++) {
    const x = 2.76*i;
    posts.push(b(x,4.71,18.08,2.47,4.18,.14,patina));
    for (const y of [3.3,4.76,6.12]) posts.push(b(x,y,18.19,2.5,.09,.12,bronze));
    for (const s of sides) {
      panes.push(b(x+s*.62,1.23,18.11,1.09,2.22,.19,0x383534));
      posts.push(b(x+s*.17,1.12,18.25,.07,.7,.12,0xc9a65e),b(x+s*.58,4.72,18.2,.08,4.26,.1,bronze));
      for (const k of sides) posts.push(b(0,0,0,.086,1.79,.09,0xb48a53).rotateZ(s*k*.69).translate(x+s*.58,4.73+k*.69,18.25));
    }
    bulbs.push(b(x,6.9,20,.58,.14,.58,0xffdb90));
  }
  for (const s of sides) {
    for (const z of [7,34]) {
      const x = 57.4*s;
      stone.push(b(x,15.9,z,11.2,1.26,13,shade),b(x,16.6,z,11.6,.23,13.4,marble));
      for (const k of sides) posts.push(b(x+2.55*k,17.1,z,3.4,.96,8,0x70716e));
    }
    const u = 13.3*s;
    stone.push(b(u,21.55,-50.3,6.4,3.44,11.6,marble),b(u,23.3,-50.3,6.77,.25,12,white),
      b(u,23.53,-50.3,6.88,.16,12.1,patina));
    for (const k of [-1,0,1]) {
      stone.push(b(u+k*1.57,21.91,-56.16,1.18,1.68,.26,shade));
      posts.push(b(u+k*1.57,21.91,-56.31,.93,1.41,.08,ink));
    }
    for (let i=0;i<2;i++) {
      const x = s*(3.1+4.3*i);
      stone.push(b(x,20.19,-50.4,3.24,.47,8.78,shade));
      posts.push(prism(rect(3,8.7,x,-50.4),20.42,21.04,0x6d8083,rect(2,7.5,x,-50.4)));
    }
  }
  const front = rect(62.8,19.5,0,-50.5);
  wings.ring(front,1,18.9,{style:'hall',colour:marble,bay:4.6,floor:8.6,above:true,skip:[0]});
  stone.push(prism(front,-1.4,1.8,shade),prism(front,1.8,8.48,marble),prism(front,16,19.33,marble),
    b(0,12,-57.93,62.76,8.2,1.64,shade),b(0,19.69,-50.55,62.76,.7,19.6,0x767776));
  for (const [y,h,w,d,c] of [[2.3,.25,63.13,19.89,white],[6.97,.25,63.26,20.1,shade],[7.44,.64,63.05,19.96,white],
    [7.91,.33,63.5,20.88,shade],[8.23,.32,63.82,21.4,white],[16.12,.28,63.16,19.95,white],
    [18.48,.23,63.33,20.2,shade],[18.94,.38,63.86,21.04,marble],[19.24,.24,64.23,21.56,white]])
    stone.push(b(0,y,-50.5,w,h,d,c));
  const teeth = join(Array.from({length:12},(_,i)=>b(i*.43,18.67,-60.77,.22,.34,.46,white)));
  for (let i=0;i<12;i++) stone.push(at(teeth,-30.7+i*5.16,0));
  for (const x of [-5.2,-3,-2,-1,0,1,2,3,5.2].map(i=>i*width)) {
    stone.push(at(upper,x,0));
    panes.push(b(x,11.27,-58.98,2.37,4.33,.16,0x394760));
    if (x) {
      stone.push(at(lower,x,0));
      glass.push(b(x,4.66,-60.62,1.43,2.64,.04,0x4b5d71));
    }
  }
  for (const s of sides) {
    for (const i of [.5,1.5,2.5,3.5,4.7,5.7]) stone.push(at(pier,i*width*s,0));
    for (const [x,w] of [[18.94,6.13],[28.76,5.24]]) {
      stone.push(b(x*s,12.2,-59.51,w,7.6,1.46,marble));
      for (const y of [9,10,11,12,13,14,15]) stone.push(b(x*s,y,-60.24,w,.046,.028,shade));
    }
    posts.push(b(s*1.73,4.42,-60.63,.34,5.62,.68,bronze),b(s*.11,3.1,-61.09,.08,2.44,.15,bronze));
    stone.push(b(s*2,4.39,-60.43,.25,5.83,.59,white));
    for (const x of [4.33,9.52]) {
      posts.push(at(lamp,s*x,-63.25).translate(0,1.82,0));
      bulbs.push(at(globe,s*x,-63.25).translate(0,5.57,0));
    }
    for (let i=0;i<6;i++) {
      const x = s*(3.47+i*1.34), a = x*2.4+i*i*.17, h = .86+.16*Math.sin(a), w = .71+.1*Math.cos(a);
      stone.push(at(pot,x,-85.6).translate(0,.81,0));
      shrubs.push(shrub.clone().scale(w,h,.78).rotateY(a).translate(x,1.6-.78*h,-85.6));
    }
  }
  stone.push(b(0,7.05,-60.69,4.7,.32,1.06,white),b(0,1,-63,22,1.65,6,marble));
  posts.push(b(0,4.32,-60.51,3.33,5.1,.44,bronze),b(0,3.22,-60.86,2.74,2.96,.37,ink),
    b(0,4.72,-61.03,3.04,.26,.96,0x632d29));
  panes.push(b(0,5.84,-60.75,2.84,1.53,.13,0x394760));
  for (const x of [-.66,.66]) panes.push(b(x,3.32,-61.05,1.13,2.25,.06,0x302d25));
  for (const s of sides) {
    posts.push(b(s*.21,3.14,-61.22,.073,.79,.11,0xbc9047),b(s*.66,2.24,-61.14,1.17,.53,.14,bronze));
    for (let j=0;j<5;j++) {
      posts.push(b(0,0,0,.09,1.42,.1,bronze).rotateZ(s*(.2+.25*j)).translate(-s*(.16+j*.22),5.78,-60.91));
      stone.push(b(s*(.5+j*.86),6.94,-60.91,.21,.42,.5,marble));
    }
    for (let j=0;j<12;j++) posts.push(b(s*1.73,2.12+j*.39,-60.98,.21,.2,.12,shade));
    for (let i=0;i<6;i++) {
      const x = s*(14.8+2.85*i);
      shrubs.push(dye(new THREE.IcosahedronGeometry(1,1).scale(2.04,.89+.19*Math.cos(i),1.67).translate(x,.63,-65.62),i%2?0x46582e:0x5b6a35));
    }
  }
  // Two flights, with a broad landing for the rows of potted evergreens.
  stone.push(b(0,.04,-77.75,21.7,1.54,19.5,0xc9c2b1));
  for (const [z,n,y] of [[-89.2,5,.16],[-68.53,7,.81]]) {
    for (let i=0;i<n;i++) {
      const h = y+(i+1)*(n===5?.13:.145);
      stone.push(b(0,(h-.75)/2,z+i*.39,22,h+.75,.4,white));
    }
    for (const x of [-2.21,2.21]) {
      for (const t of [0,.5,1]) posts.push(b(x,y+t*n*.14+.5,z+t*n*.39,.06,1,.06,ink));
      posts.push(dye(bar([x,y+.96,z],[x,y+.96+n*.14,z+n*.39],.052),ink));
    }
  }
  return group(made(stone,'stone'),wings.mesh(),made(posts,'copper'),made(glass,'glass'),made(shrubs,'grass'),
    lights(panes,0xffce92),lights(bulbs,0xffefd0),lettering());
}

export default [
  {
    name: 'Detroit Public Library', lat: 42.3584832, lon: -83.0669708, look: 64, clear: 31,
    frontage: { width: 0, noParking: 0, level: [0,-43,25,49], free: [[0,-66,13],[0,-84,11]],
      lights: [...[-9.5,-4.3,4.3,9.5].map(x=>[x,5.5,-63.3,44,12,0,0,1,.81,.54]),[-4,5,21,41,9,0,1,1,.7,.42],[4,5,21,41,9,0,1,1,.7,.42]] },
    body: [[[-31.4,-60.3],[-11,-60.3],[-11,-66],[11,-66],[11,-60.3],[31.4,-60.3],[31.4,-41],[28.5,-41],[28.5,-5],
      [45.7,-5],[45.7,-15],[71.5,-15],[71.5,58],[45.7,58],[45.7,18.5],[11.5,18.5],[11.5,22.5],[6.86,22.5],[6.86,18.2],[-6.86,18.2],[-6.86,22.5],[-11.5,22.5],[-11.5,18.5],
      [-43.6,18.5],[-43.6,59.2],[-71.2,59.2],[-71.2,-14.4],[-43.6,-14.4],[-43.6,-5],[-28.5,-5],[-28.5,-41],[-31.4,-41]],
      ...[-4.14,-1.38,1.38,4.14].map((x): [number,number][]=>[[x-.25,21.6],[x+.25,21.6],[x+.25,22.4],[x-.25,22.4]]),
      [[-11,-85.6],[-3.2,-85.6]],[[3.2,-85.6],[11,-85.6]]],
    floor() {
      // The pavement climbs with both staircases, under the stone treads.
      const stairs = [[-89.4,-87.45,.16,.81],[-87.45,-68.73,.81,.81],[-68.73,-66,.81,1.83]].map(([a,b,h,k])=>({
        p: [-10.85,a,10.85,a,10.85,b,-10.85,b], up: [h,h,k,k], kind: 1, rgb: 0xc9c2b1, clear: true,
        f: { x: 0, z: a, dx: 1, dz: 0 }, under: .2,
      }));
      // Cass slopes down from the stacks. Hold the floor under the portico at the threshold.
      const slabs = [...stairs, ...[[18.2,23.2,-.04,-.04],[23.2,24.06,-.04,-.51]].map(([a,b,h,k])=>({
        ...stairs[0], p: [-6.86,a,6.86,a,6.86,b,-6.86,b], up: [.15,.15,.15,.15], share: [1,1,1,1], level: [h,h,k,k],
      }))];
      return { x: 0, z: 0, own: slabs.map(q=>q.p), slabs, kerbs: [] };
    },
    build: library, move(o, _, night) {
      flood(o.children[0],night,0xffe7bf,.38,24);
      flood(o.children[1],night,0xffdaa3,.18);
      shine(o.children[5],night,.23);
      shine(o.children[6],night,2.8);
    },
  },
] satisfies Landmark[];
