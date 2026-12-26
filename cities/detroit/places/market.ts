import * as THREE from 'three';
import { Dogs } from '../../../src/scene/animals';
import { Act, dress, type Dress } from '../../../src/scene/people';
import { type Doing, HAND, KID } from '../../../src/scene/poses';
import { bit } from '../../../src/scene/wear';
import type { Landmark } from '../../../src/landmarks';
import { box, dye, flood, group, join, lathe, lights, made, plate, prism, shine, type P2, type P3, type Parts } from '../../../src/landmarks/kit';

const pi = Math.PI, iron = 0x27292a, steel = 0x45443e, red = 0x783e2b, buff = 0x988e7f, stone = 0xc0b8a3;
const silver = 0xb1bdc1, lead = 0x646d70, glass = 0x658391, sides = [-1, 1];
const cube = box(1, 1, 1).toNonIndexed().attributes;
const round = new THREE.IcosahedronGeometry(1).attributes;

// Stamp the frames and roof seams into one buffer per finish. Each wing points down -z before turning.
class Batch {
  parts: Parts = [];
  rows: number[][] = [];
  add(x: number, y: number, z: number, w: number, h: number, d: number, colour: number, pitch = 0, turn = 0, fruit = false) {
    // The ends of the long mullions, seams and rafters are inside a joint.
    const skip = w>6*Math.max(h,d) ? 0 : h>6*Math.max(w,d) ? 36 : d>6*Math.max(w,h) ? 72 : -1;
    this.rows.push([x, y, z, w, h, d, colour, pitch, turn, +fruit, skip]);
  }
  beam([x, y, z]: P3, [u, v, t]: P3, h: number, d: number, colour: number) {
    const l = Math.hypot(u-x, t-z);
    this.add((x+u)/2, (y+v)/2, (z+t)/2, Math.hypot(l, v-y), h, d, colour, Math.atan2(v-y, l), Math.atan2(z-t, u-x));
  }
  // Single skin for panes and the four mitres between the lower roofs.
  panel(a: P3, b: P3, c: P3, d: P3, colour: number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a,...b,...c,...a,...c,...d], 3));
    g.computeVertexNormals(); this.parts.push(dye(g, colour));
  }
  finish(turn: number, into: Parts, dz = -4.9) {
    const move = new THREE.Matrix4().makeRotationY(turn).setPosition(0, 0, dz);
    for (const g of this.parts) into.push(g.applyMatrix4(move));
    if (this.rows.length) {
      const size = this.rows.reduce((n, r) => n + (r[9] ? 180 : r[10]>=0 ? 72 : 108), 0);
      const g = new THREE.BufferGeometry(), p = new Float32Array(size), nor = new Float32Array(size), rgb = new Float32Array(size);
      const c = new THREE.Color(), cs = Math.cos(turn), sn = Math.sin(turn);
      let i = 0;
      for (const [x, y, z, w, h, d, colour, pitch, yaw, fruit, skip] of this.rows) {
        const shape = fruit ? round : cube, unit = shape.position.array, n = shape.normal.array;
        const s = Math.sin(pitch), a = Math.cos(pitch), t = Math.sin(yaw+turn), b = Math.cos(yaw+turn);
        const X = cs*x + sn*z, Z = cs*z - sn*x + dz;
        c.setHex(colour);
        for (let j = 0; j < unit.length; j += 3, i += 3) {
          if (j===skip) { j+=36; if (j===unit.length) break; }
          const u = unit[j]*w, v = unit[j+1]*h, r = unit[j+2]*d, q = a*u - s*v;
          p[i] = X + b*q + t*r; p[i+1] = y + s*u + a*v; p[i+2] = Z - t*q + b*r;
          // Box normals are axial and the fruit scales uniformly, so only rotation matters here.
          const nx = a*n[j] - s*n[j+1];
          nor[i] = b*nx + t*n[j+2]; nor[i+1] = s*n[j] + a*n[j+1]; nor[i+2] = b*n[j+2] - t*nx;
          c.toArray(rgb, i);
        }
      }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      into.push(g);
    }
  }
}

function endWall(z: number, brick: Batch, trim: Batch, frame: Batch, panes: Batch) {
  const g = new THREE.Shape();
  g.moveTo(-5, -0.55); g.lineTo(-2.8, -0.55); g.lineTo(-2.8, 5.25);
  g.absarc(0, 5.25, 2.8, pi, 0, true);
  g.lineTo(2.8, -0.55); g.lineTo(5, -0.55); g.lineTo(5, 10.1);
  g.lineTo(0, 11.2); g.lineTo(-5, 10.1);
  brick.parts.push(plate(g, 0.8, z, red, 14));
  const arch = new THREE.Shape();
  arch.absarc(0, 5.25, 2.8, 0, pi, false);
  panes.parts.push(dye(new THREE.ShapeGeometry(arch, 14).translate(0, 0, z + 0.4), glass));
  frame.add(0, 5.24, z+0.4, 5.65, 0.28, 0.32, iron);
  for (let i = -4; i <= 4; i++) {
    const h = Math.sqrt(2.8**2 - (i*0.56)**2);
    frame.add(i*0.56, 5.25+h/2, z+0.4, i%3 ? 0.045 : 0.1, h, 0.14, iron);
  }
  for (const y of [0.86, 1.72]) frame.add(0, 5.25+y, z+0.4, 2*Math.sqrt(2.8**2-y*y), 0.05, 0.1, iron);
  for (let i = 0; i < 24; i++) {
    const a = (i+0.5)*pi/24;
    brick.add(2.96*Math.cos(a), 5.25+2.96*Math.sin(a), z-0.035, 0.32, 0.376, 0.1, i%3 ? 0x84432e : 0x8f4935, a);
  }
  trim.parts.push(prism([[-.16,z-.1],[.16,z-.1],[.16,z+.02],[-.16,z+.02]], 8, 9.1, stone,
    [[-.27,z-.16],[.27,z-.16],[.27,z+.02],[-.27,z+.02]]));
  for (const k of sides) {
    // Round inset stones, stepped coping and the lower flanking windows.
    const x = k*3.91;
    trim.parts.push(lathe([[.64,0],[.64,.04],[.55,.07],[.47,.045],[.38,.11],[.2,.13],[0,.13]],stone,16)
      .rotateX(-pi/2).translate(x,8.07,z));
    const edge = (h: number, w: number, d: number, colour: number) =>
      trim.beam([0, h, z+.4], [5.12*k, h-1.13, z+.4], w, d, colour);
    edge(11.19, .24, .98, buff); edge(11.36, .11, 1.1, silver);
    for (let i = 0; i < 20; i++) trim.add(k*(.14+i*.25), 10.98-i*.055, z-.055, .12, .15, .12, stone);
    brick.add(k*8.12, .73, z+.43, 6.24, 2.46, .68, red);
    for (const [u, w] of [[5.4,.8],[10.64,1.2]]) brick.add(u*k, 3.66, z+.42, w, 3.4, .64, red);
    trim.add(8.12*k, 2, z+.42, 4.45, .16, .78, buff);
    trim.add(8.12*k, 5.44, z+.41, 6.28, .4, .84, stone);
    trim.add(7.04*k, .19, z+.39, 8.45, .39, .88, 0x685747);
    brick.add(k*5.39, 2.69, z+.07, .7, 4.98, .21, 0x723924);
    brick.add(k*10.78, 2.69, z+.07, .88, 5, .21, 0x723924);
    brick.add(k*7.92, 1.82, z+.06, 4.24, .18, .1, 0x613225);
    frame.add(x, 3.53, z-.09, .32, .42, .19, iron);
    frame.add(x, 3.52, z-.21, .48, .19, .29, steel);
    panes.panel([k*5.8,2,z+.43],[k*10.04,2,z+.43],[k*10.04,5.32,z+.43],[k*5.8,5.32,z+.43], glass);
    for (let i = 0; i <= 8; i++) frame.add(k*(5.8+i*.53), 3.64, z+.39, i%4 ? .046 : .1, 3.22, .14, iron);
    for (const y of [2.95,3.87,4.78]) frame.add(k*7.92, y, z+.39, 4.24, .05, .1, iron);
    const wing = new THREE.Shape();
    wing.moveTo(5*k,5.64); wing.lineTo(11.24*k,5.64); wing.lineTo(11.24*k,6.27); wing.lineTo(5*k,7.18);
    brick.parts.push(plate(wing,.69,z+.08,red));
    trim.beam([5*k,7.18,z+.42],[11.3*k,6.26,z+.42],.16,.86,stone);
  }
}

// One quarter of the octagonal lantern and the splayed bay below it.
function corner(frame: Batch, trim: Batch, panes: Batch, roof: Batch) {
  const run = (u: number, v: number, y: number, h: number, d: number, colour: number) =>
    frame.beam([u,y,-v],[v,y,-u],h,d,colour);
  roof.panel([4.8,6.95,-11.2],[11.2,6.05,-16],[16,6.05,-11.2],[11.2,6.95,-4.8], silver);
  run(11.08,15.94,6,.23,.38,lead);
  run(11,16,3.55,.64,.28,red);
  run(11,16,3.92,.13,.36,buff);
  run(11,16,5.65,.48,.36,buff);
  panes.panel([11,3.9,-16],[16,3.9,-11],[16,5.53,-11],[11,5.53,-16],0x394652);
  panes.panel([4.8,6.9,-11.2],[11.2,6.9,-4.8],[11.2,11.55,-4.8],[4.8,11.55,-11.2], glass);
  for (const h of [7,9.7,11.43]) run(4.8,11.2,h,.23,.35,red);
  for (let i = 1; i < 5; i++) {
    frame.add(4.8+i*1.28, 9.2, -11.2+i*1.28, .24, 4.5, .32, red, 0, pi/4);
    frame.add(11+i, 4.66, -16+i, .064, 1.55, .11, iron, 0, pi/4);
  }
  for (const k of sides) {
    const x = 4.8*k;
    frame.add(x, 5.49, -11.2, .38, 11.95, .38, steel);
    trim.add(x, .22, -11.2, .42, 1.1, .42, buff);
    frame.beam([x,4.45,-11.2],[x+1.75*k,6.32,-9.45],.19,.2,steel);
    frame.beam([x,4.45,-11.2],[x,6.24,-13.7],.18,.19,steel);
  }
  run(4.8,11.2,6.53,.48,.35,steel);
  run(4.8,11.2,11.78,.62,.54,lead);
  frame.add(0,11.78,-11.2,9.7,.62,.54,lead);
  panes.panel([-4.8,9.56,-11.2],[4.8,9.56,-11.2],[4.8,11.48,-11.2],[-4.8,11.48,-11.2],glass);
  for (let i = -2; i <= 2; i++) {
    const y = 10.5-Math.abs(i)*.384;
    frame.add(i*1.92,(y+11.5)/2,-11.2,.18,11.5-y,.3,red);
  }
  for (const k of sides) frame.beam([0,10.52,-11.2],[4.8*k,9.56,-11.2],.18,.3,steel);
  frame.beam([4.8,6.95,-11.2],[11.2,6.05,-16],.12,.13,lead);
  frame.beam([11.2,6.95,-4.8],[16,6.05,-11.2],.12,.13,lead);
}

function wing(end: number, bays: number, frame: Batch, trim: Batch, panes: Batch, roof: Batch) {
  const z = .4-end, step = (end-16.4)/bays, mid = (z-11.2)/2;
  for (const k of sides) {
    const x = 4.8*k, u = 11.2*k;
    roof.beam([0,10.52,mid],[x,9.56,mid],.16,-11.2-z,silver);
    roof.panel([x,6.95,-11.2],[x,6.95,z],[u,6.05,z],[u,6.05,-16],silver);
    panes.panel([x,6.95,-11.2],[x,6.95,z],[x,9.56,z],[x,9.56,-11.2],glass);
    for (const [y,h,d,col] of [[9.51,.32,.25,iron],[9.7,.09,.39,silver],[6.95,.2,.28,iron],[6.54,.56,.23,steel]])
      frame.add(x,y,mid,d,h,-11.2-z,col);
    for (const [y,h,w,col] of [[6,.2,.42,lead],[5.66,.48,.43,buff],[3.92,.12,.38,stone],[3.55,.64,.31,red],[3.2,.1,.28,iron]])
      frame.add(11*k,y,(z-16)/2,w,h,-16-z,col);
    panes.panel([11*k,3.93,-16],[11*k,3.93,z],[11*k,5.53,z],[11*k,5.53,-16],0x394652);
    const count = Math.round((-11.2-z)/1.14);
    for (let i = 1; i < count; i++) {
      const v = -11.2 + (z+11.2)*i/count;
      frame.add(x,8.24,v,.16,2.56,.075,iron);
      roof.beam([0,10.61,v],[x,9.65,v],.055,.048,lead);
      if (v <= -16) roof.beam([x,6.97,v],[u,6.07,v],.06,.048,lead);
    }
    for (let i = 0; i < bays; i++) {
      const v = -16-i*step;
      trim.add(11*k,2.86,v,.44,6.18,.45,buff);
      trim.add(11*k,.21,v,.46,.86,.46,0x83786b);
      for (let j = 1; j < 5; j++) frame.add(11*k,4.66,v-j*step/5,.14,1.55,.06,iron);
      frame.add(x,4.62,v,.23,9.87,.25,steel);
      frame.add(x,.18,v,.26,.8,.26,iron);
      frame.beam([x,4.72,v],[x+1.69*k,6.46,v],.14,.17,steel);
      frame.beam([x,6.75,v],[11*k,5.86,v],.25,.21,steel);
      frame.beam([x,7.21,v],[x-k*2.1,8.93,v],.16,.16,steel);
      frame.beam([x,9.37,v],[0,10.35,v],.19,.22,steel);
    }
  }
  frame.add(0,10.61,mid,.2,.11,-11.2-z,lead);
  for (let i = 0; i < bays; i++) {
    const v = -16-i*step;
    frame.add(0,8.94,v,9.6,.17,.18,steel);
    for (let j = -2; j < 2; j++) frame.beam([j*2.4,8.98,v],[(j+.5)*2.4,10.32-Math.abs(j+.5)*.48,v],.1,.1,steel);
  }
}

// Open steel frame along the ridge, with a readable face on each side.
function signboard(frame: Batch, number = 3) {
  const z = number===3 ? -25.9 : -24, h = number===3 ? 12.55 : 11.1;
  for (let i = -6; i <= 6; i++) {
    const post = i % 3 === 0;
    frame.add(0, post ? h-.41 : h, z+i*.72, .1, post ? 3.28 : 2.46, post ? .087 : .045, iron);
  }
  for (const d of [-1.23,-.39,.39,1.23]) frame.add(0,h+d,z,.12,.055,8.7,iron);
  const c = document.createElement('canvas'), p = c.getContext('2d')!;
  c.width = 1024; c.height = 256;
  p.font = 'bold 234px Arial, sans-serif'; p.textAlign = 'center'; p.fillStyle = '#ff6813';
  p.fillText('SHED '+number,512,211,985);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const faces = sides.map(k => new THREE.PlaneGeometry(8.62,2.55).rotateY(k*pi/2).translate(k*.092,h,number===3 ? z-4.9 : z));
  const o = new THREE.Mesh(join(faces), new THREE.MeshStandardMaterial({ map, alphaTest: .45, emissiveMap: map, emissive: 0xffd3a8 }));
  o.castShadow = o.userData.ownMap = true;
  return o;
}

// One little sheet for the handwritten boards and the cut flowers. Three sprays cross in each pail.
const prices = ['BOUQUETS $12','SOURDOUGH $6','JAM $7','APPLES $3 / lb','PEARS $2 / lb','PLUMS $4 / lb','HONEY $9','MUMS $8'];
function paint() {
  const c = document.createElement('canvas'), p = c.getContext('2d')!;
  c.width = 1024; c.height = 1024;
  p.textAlign = 'center';
  prices.forEach((text,i) => {
    const x = i%4*256, y = (i>>2)*128;
    p.fillStyle = '#ae7945'; p.fillRect(x,y,256,128);
    p.fillStyle = i%3 ? '#1d2727' : '#22382d'; p.fillRect(x+6,y+6,244,116);
    p.fillStyle = '#fffbe4'; p.font = 'bold 36px Chalkboard SE, sans-serif';
    const [name,cost] = text.split(' $');
    p.fillText(name,x+128,y+48,222);
    p.fillStyle = i%2 ? '#ffe073' : '#ffbb90'; p.font = 'bold 65px Chalkboard SE, sans-serif';
    p.fillText('$'+cost,x+128,y+107,206);
  });
  for (let j = 0; j < 4; j++) {
    p.save(); p.translate(128+j*256,620);
    for (let i = 0; i < 24; i++) {
      const a = 2.4*i+j, x = 102*Math.cos(a)*Math.sqrt(1-i/27), y = -194+64*Math.sin(a)-i*5;
      p.strokeStyle = i%2 ? '#739642' : '#36582b'; p.lineWidth = 6;
      p.beginPath(); p.moveTo(0,0); p.lineTo(x,y); p.stroke();
      p.fillStyle = i%3 ? '#456d32' : '#83a53c';
      p.beginPath(); p.ellipse(x*.75,-100-i*3,11,60,x*.012,0,2*pi); p.fill();
      p.fillStyle = [['#ffad08','#fff35a'],['#fa406e','#ff91ad'],['#fffdeb','#fff4bb'],['#bc67c4','#e499e2']][j][i%2];
      for (let n = 0; n < 8; n++) {
        const b = n*pi/4+a;
        p.beginPath(); p.ellipse(x+10*Math.sin(b),y+10*Math.cos(b),6,13,-b,0,2*pi); p.fill();
      }
      p.fillStyle = j ? '#f5961a' : '#6c3517';
      p.beginPath(); p.arc(x,y,j ? 6 : 10,0,2*pi); p.fill();
    }
    p.restore();
  }
  // Preserves, paper bands and a rolled gold lid. Last square on the sheet is the scored crust.
  for (const [i,colour] of ['#b22c22','#651927','#d47b0f'].entries()) {
    const x = i*256;
    p.fillStyle = colour; p.fillRect(x,654,256,370);
    p.fillStyle = '#ffeab9'; p.fillRect(x+54,789,148,153);
    p.fillStyle = colour; p.beginPath(); p.ellipse(x+128,863,21,42,0,0,2*pi); p.fill();
    p.fillStyle = '#eabc5e'; p.fillRect(x,654,256,62);
    p.fillStyle = '#956332'; p.fillRect(x,716,256,9);
  }
  const crust = p.createLinearGradient(0,712,0,1024);
  crust.addColorStop(0,'#ae5214'); crust.addColorStop(.45,'#eea33c'); crust.addColorStop(1,'#8b4312');
  p.fillStyle = crust; p.fillRect(768,665,256,359);
  p.fillStyle = '#ffdc8b';
  for (const x of [844,896,948]) {
    p.beginPath(); p.ellipse(x,866,9,78,.26,0,2*pi); p.fill();
  }
  return c;
}

function labels() {
  // A phone empties the canvas after upload. Each new shed needs its own painting.
  const map = new THREE.CanvasTexture(paint()); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({map,alphaTest:.45,side:THREE.DoubleSide,emissiveMap:map,emissive:0xffe9c6});
}

const card = new THREE.PlaneGeometry(1,1);
class Display {
  p: number[] = [];
  n: number[] = [];
  uv: number[] = [];
  index: number[] = [];
  turn = 0;
  constructor(private dz = -4.9) {}
  stamp(g: THREE.BufferGeometry,x: number,y: number,z: number,w: number,h: number,yaw: number,u: number,v: number,du: number,dv: number) {
    const {position,normal,uv} = g.attributes, offset = this.p.length/3;
    const a = Math.cos(this.turn), b = Math.sin(this.turn), c = Math.cos(yaw+this.turn), s = Math.sin(yaw+this.turn);
    for (const i of g.index!.array) this.index.push(i+offset);
    for (let i=0; i<position.count; i++) {
      const X = position.getX(i)*w, Z = position.getZ(i), nx = normal.getX(i), nz = normal.getZ(i);
      this.p.push(a*x+b*z+c*X+s*Z,y+position.getY(i)*h,a*z-b*x+c*Z-s*X+this.dz);
      this.n.push(c*nx+s*nz,normal.getY(i),c*nz-s*nx);
      this.uv.push(u+du*uv.getX(i),v+dv*uv.getY(i));
    }
  }
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.index);
    return new THREE.Mesh(g,labels());
  }
  goods(shape: THREE.BufferGeometry, tile: number, yaw: number, x: number, y: number, z: number) {
    this.stamp(shape,x,y,z,1,1,yaw,(tile+.02)/4,.004,.24,.335);
  }
  card(x: number, y: number, z: number, w: number, h: number, yaw: number, tile: number) {
    const price = tile < 8;
    this.stamp(card,x,y,z,w,h,yaw,(tile%4+.005)/4,price ? (7.01-(tile>>2))/8 : .375,.2475,price ? .1225 : .375);
  }
}

const bucket = lathe([[.12,0],[.17,.3],[.18,.33],[0,.33]],0x82919c,8);
const jar = new THREE.CylinderGeometry(.075,.078,.21,8,1,true);
const lid = new THREE.CircleGeometry(.075,8).rotateX(-pi/2);
for (let i=0; i<lid.attributes.uv.count; i++) lid.attributes.uv.setY(i,.97);
const loaf = new THREE.SphereGeometry(1,8,3,0,2*pi,0,pi*.65).scale(.229,.122,.15);
for (let i = 0; i < loaf.attributes.uv.count; i++) {
  const v = loaf.attributes.position;
  loaf.attributes.uv.setXY(i,.5+v.getX(i)*1.96,.5+v.getZ(i)*2.81);
}
const wares = [0,1,2,3,7,4,0,1,6,5, 1,3,0,4,2, 7,2,5,1,3, 4,1,6,7,0, 5,2,3,4,0, 6,1,7];

function stall(x: number, z: number, seed: number, wood: Batch, frame: Batch, display: Display) {
  const pine = seed%2 ? 0xb08254 : 0xc3935f;
  for (const k of sides) {
    frame.beam([x-.45,.04,z+k*1.23],[x+.38,.89,z+k*1.23],.075,.08,steel);
    frame.beam([x+.45,.04,z+k*1.23],[x-.38,.89,z+k*1.23],.075,.08,steel);
    frame.add(x,.8,z+k*1.23,1,.085,.085,iron);
    wood.add(x+.27*k,.87,z,.09,.13,3.12,0x674432);
  }
  wood.add(x,.94,z,1.2,.09,3.2,pine);
  const cloth = [0x7d392d,0x637255,0xd4ba86,0x49595f][seed%4], long = seed%5 < 3;
  const length = long ? 3.18 : 1.42, drop = long ? .76 : .41;
  wood.add(x,1,z,1.22,.04,length,cloth);
  for (const k of sides) {
    wood.add(x+.595*k,1-drop/2,z,.036,drop,length,cloth);
    if (long) wood.add(x+.615*k,.31,z,.01,.035,length,stone);
  }
  const kind = wares[seed], k = Math.sign(x), side = seed%2 ? 1 : -1;
  const flowers = kind === 0 || kind === 7, high = seed%3 === 0;
  const post = x-.5*k, end = z+side*1.28, y = high ? 1.99 : 1.29;
  wood.add(post,(y+1)/2,end,.042,y-1,.042,pine);
  wood.add(post,y,end,.05,.32,.65,0x66402e);
  display.card(post-.031*k,y,end,.65,.32,-k*pi/2,kind);
  if (flowers) {
    for (let i = -3; i <= 3; i++) {
      const a = x+.21*Math.sin(i*2.5+seed), b = z+i*.409;
      const colour = (i+seed+4)%4;
      wood.parts.push(bucket.clone().translate(a,1.015,b));
      for (let j = 0; j < 3; j++) {
        const h = .76+.126*Math.sin(i*3+j+seed) + (colour === 0 ? .13 : 0);
        display.card(a,1.19+h/2,b,.59,h,i+j*pi/3,8+colour);
      }
    }
    return;
  }
  if (kind === 1 || kind === 2 || kind === 6) {
    for (let i = 0; i < 2; i++) {
      const a = x+k*(i-.5)*.51, y = 1.09+i*.19;
      wood.add(a,(1+y)/2,z,.48,y-1,2.78,i ? 0x926742 : pine);
      if (kind === 1) {
        for (let j = -3; j <= 3; j++) {
          if ((seed+3*j+i)%11 === 0) continue;
          const b = z+j*.37+.02*Math.sin(j*4), yaw = .43*Math.cos(seed+j)+i*.22;
          display.goods(loaf,3,yaw,a,y+.052,b);
        }
      } else for (let j = -5; j <= 5; j++) {
        const u = a-k*.081+.023*Math.sin(j*4), b = z+j*.235;
        display.goods(jar,kind === 6 ? 2 : +(j<i),k*pi/2,u,y+.105,b);
        display.goods(lid,0,0,u,y+.21,b);
      }
    }
    return;
  }
  for (let i = -1; i <= 1; i++) {
    const v = z+i*.94, u = x+Math.sin(seed+i)*.1, fruit = [0xa52e20,0x859638,0xe48328,0x59373c][i ? (seed+i+5)%4 : kind === 3 ? 0 : kind === 4 ? 1 : 3];
    if (i === 1 && seed%3 === 0) {
      wood.add(u,1.14,v,.68,.3,.64,0x554334);
      for (let j = 0; j < 7; j++) {
        const a = j*2.4 + seed, r = .15+.04*Math.cos(a);
        wood.add(u+.24*Math.sin(a),1.36+j*.035,v+.2*Math.cos(a),r,r,r,j%2 ? 0x53722e : 0x708e39,0,a,true);
      }
      continue;
    }
    // Turn spare crates over to make steps in the display.
    const h = i === seed%3-1 && seed%5 !== 2 ? .29 : 0;
    if (h) {
      wood.add(u,1.14,v,.78,.28,.73,0x563c29);
      for (const k of sides) for (let j = 0; j < 3; j++) wood.add(u+k*.4,1.05+j*.1,v,.04,.07,.75,pine);
    }
    wood.add(u,1.09+h,v,.8,.22,.75,0x694129);
    for (const k of sides) {
      wood.add(u,1.125+h,v+k*.382,.83,.28,.04,pine);
      for (let j = 0; j < 2; j++) wood.add(u+k*.402,1.07+h+j*.132,v,.036,.092,.76,j ? pine : 0x96633e);
    }
    wood.add(u,1.205+h,v,.77,.04,.72,fruit);
    for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) {
      const r = .114 + .024*Math.sin(seed*3+j+l*5);
      wood.add(u+.235*j,1.235+h,v+.22*l,r,r,r,fruit,0,j+l,true);
    }
  }
}

type World = Parameters<NonNullable<Landmark['visit']>>[5];
interface Guest {
  suit?: Dress; act: Act; x: number; z: number; yaw: number; far: number; rank: number; id: number;
}
// On these scans the narrow shoes taper to points on the coarse mesh.
const heels = new Set(['f007','f009','f011','f017','f018','f015']);
const sell: Doing[] = ['sell','talk','sell','standL','hip','sell','folded'];
const shop: Doing[] = ['clasp','standL','talk','folded','standR','pockets','hip'];
const wings = [[32.4,3],[34.7,4],[42.1,5],[34.7,4]];
// Four tables just inside the twin arches, between the iron columns.
const russell = [[0,4.2,-29.1,6],[0,-4.2,-23.9,7],[0,4.2,-18.7,8],[0,-4.2,-13.4,12]];

// Each wing has its own pair of out-and-back walks. Even on the inside of a bend
// the walkers are over a metre from the centre line. Nobody has to cross the junction.
function saturday(o: THREE.Object3D, world: World, stands: number[][]) {
  const small = stands===russell, aisles = small ? [[32.1]] : wings;
  const folk: World['bystanders'][number] = {x:o.position.x,z:o.position.z,bodies:[]};
  world.bystanders.push(folk);
  o.addEventListener('removed', () => {
    const i = world.bystanders.indexOf(folk);
    if (i>=0) world.bystanders.splice(i,1);
  });
  const all: Guest[] = [], visible: Guest[] = [];
  const turn = -o.rotation.y, c = Math.cos(turn), s = Math.sin(turn);
  let time = 0, closed = false, dogs: Dogs | undefined;
  folk.show = (dt,{crowd,chill,all:walkers},me) => {
    folk.bodies.length = visible.length = 0;
    const y = o.position.y+.04;
    if (!o.visible || !crowd.cast.length || Math.hypot(me.x-folk.x,me.z-folk.z)>102 || me.y-y>12) return;
    const person = (id: number, arm: number, u: number, v: number, yaw: number, pose: Doing, speed = 0) => {
      const a = arm*pi/2, x = u*Math.cos(a)-v*Math.sin(a), z = u*Math.sin(a)+v*Math.cos(a)-(small ? 0 : 4.9);
      const X = folk.x+c*x-s*z, Z = folk.z+s*x+c*z, far = Math.hypot(X-me.x,Z-me.z);
      if (far>55) return;
      if (far<6) {
        folk.bodies.push(X,Z,.21);
        if (pose==='leash') folk.bodies.push(X+.55*c+.96*s,Z+.55*s-.96*c,.18);
      }
      if (!crowd.sees(X,y,Z,.48)) return;
      const g = all[id] ??= {id,act:new Act((id*.637)%1,pose),x:X,z:Z,yaw:0,far,rank:0};
      if (!g.suit) {
        const kid = pose==='led', who = kid ? Math.max(0,crowd.cast.findIndex(p => p.young)) : (id*5+Math.floor(id/9))%crowd.cast.length;
        const d = g.suit = dress((id*.7183+.35)%1,crowd.cast[who],who,chill);
        if (pose==='lead' || pose==='leash') d.size=1;
        if (kid) { d.size=KID; d.head=.26; }
        if (id<40) {
          new THREE.Color([0xc16128,0x5a8784,0x9a3834,0xc9b588,0x406079][id%5]).toArray(d.ink,0);
          d.ink[3]=5;
        }
        // Leave room at the counter to reach across it. A few shoppers carry cloth bags.
        d.kit = id>=40 && id%9===1 ? bit('purse') : id>=40 && id%5===2 ? bit('pack') : 0;
        if (d.kit) d.ink[9]=[0xc7a362,0x884a2d,0x567d74][id%3];
      }
      const model = crowd.cast[g.suit.who];
      g.x=X; g.z=Z; g.far=far; g.yaw=yaw+turn+a;
      g.rank = far*(speed ? .65 : 1)*(heels.has(model.id) ? .62 : 1);
      if (pose==='leash') g.act.t=.25;
      g.act.to(pose); g.act.step(dt,speed*dt/(model.stride*g.suit.size));
      visible.push(g);
    };
    for (const [arm,x,z,i] of stands) {
      if (closed && i!==1 && i!==16) continue;
      const k = Math.sign(x), face = k*pi/2, t = Math.floor(time/9+i*.7);
      person(i,arm,x+k*1.04,z+(wares[i]%7===0 ? -1.58 : .74*Math.sin(i*4.9)),-face+.23*Math.cos(i),sell[(t+i)%sell.length]);
      if (closed) continue;
      const u = x-k*(1.14+.13*Math.sin(i*3)), v = z+.54*Math.cos(i*7);
      if (i===29) {
        person(69,arm,u,v,face,'lead');
        person(78,arm,u,v-k*HAND,face,'led');
      } else {
        person(i+40,arm,u,v,face+.41*Math.cos(i*3),shop[t%shop.length]);
        if (i%3===1) person(i+80,arm,u-.16*k,z+(v>z ? -.93 : .93),face+(v>z ? k : -k)*.48,shop[(t+3)%shop.length]);
      }
    }
    if (!closed) {
      if (!small) person(119,0,-3.77,-13.34,.1,'leash');
      for (let j=0; j<4; j++) {
        person(180+j, j,3.92,-4.56,pi*.7,'talk');
        person(184+j, j,4.81,-4.07,-pi*.29,'standR');
      }
      aisles.forEach(([end],arm) => {
        const length = end-9, radius = .455, half = length+pi*radius, n = 7;
        for (const k of sides) for (let i=0; i<n; i++) {
          const id = 120+2*n*arm+(k>0 ? n : 0)+i, speed = .92+.12*Math.sin(arm*7+k);
          const p = (time*speed+half*(2*i/n+.22*k+arm*.4+1)+Math.sin(id)*2)%(2*half);
          const back = p>=half, d = p%half, angle = (back ? pi : 0)+Math.max(0,d-length)/radius;
          const x = k*(1.77-radius*Math.cos(angle)), z = -5.4-(back ? length-Math.min(d,length) : Math.min(d,length))-radius*Math.sin(angle);
          person(id,arm,x,z,k*angle,id%3 ? 'walk' : 'stroll',speed);
        }
      });
    }

    // Give passing walkers finer feet first. In a shared draw everybody pays for
    // the longest accessory list, including people already drawn in the street.
    visible.sort((a,b)=>a.rank-b.rank);
    // The centres are 85 m apart along the local x axis. Hand the same
    // triangle allowance across the street as the rider changes sheds.
    const toward = (small ? 1 : -1)*(c*(me.x-folk.x)+s*(me.z-folk.z));
    const budget = (walkers.length<100 ? 17000 : 28800)*Math.min(1,Math.max(0,(60-toward)/36));
    let left = budget;
    for (const g of visible) {
      const d = g.suit!, dog = g.id===119;
      if (dog && !dogs) {
        // The crowd owns its props for the whole ride, even when the shed unloads.
        const old = crowd.props.get('market dog');
        if (old instanceof Dogs) dogs = old;
        else {
          dogs = new Dogs(1);
          crowd.props.set('market dog',dogs); crowd.group.add(dogs.mesh);
        }
      }
      const lead = dog ? dogs!.mesh.geometry.index!.count/3 : 0;
      const lods = crowd.sets[d.who].lods;
      const coarse = g.far>22 ? 3 : 2;
      const fine = g.far<3 || (g.rank<4.7 && heels.has(crowd.cast[d.who].id));
      for (let lod=fine ? 1 : coarse; lod<=coarse; lod++) {
        const m = lods[lod], last = Math.max(m.last,32-Math.clz32(d.kit));
        const cost = lead+2+(m.ends[last]+m.mesh.count*(m.ends[last]-m.ends[m.last]))/3;
        if (cost>left || (lod===1 && g.far>5 && left-cost<budget*.59)) continue;
        left -= cost;
        crowd.put(d,g.act,g.x,y,g.z,g.yaw,lod===1 ? 8.1 : lod===2 ? 17.1 : 46.1,.39*Math.sin(time*.61+g.id),0,0,0,undefined,1);
        if (dog) {
          dogs!.n=0; dogs!.walk(g.x,g.z,g.yaw,.54,0,dt,time,0,g,()=>y); dogs!.done();
        }
        break;
      }
    }
  };
  return (t: number, night: number) => { time=t; closed=night>.58; };
}

const visit: NonNullable<Landmark['visit']> = (o,time,night,x,z,world) => {
  if (!o.visible || Math.hypot(x,z)>=103) return false;
  // The fine street tile can arrive after the shed. Keep the counters and
  // the people on the new floor without retaining geometry on phones.
  if (o.userData.ground!==world.version) {
    const {x,z} = o.position;
    if (world.tile(x,z)) {
      const y = world.land(x,z);
      if (y!==o.position.y) { o.position.y=y; o.userData.fresh=true; }
      o.userData.ground=world.version;
    }
  }
  (o.userData.visit ??= saturday(o,world,o.userData.stands))(time,night);
  return false;
};

function shed() {
  const stands: number[][] = [];
  const bricks: Parts = [], stonework: Parts = [], metal: Parts = [], roofs: Parts = [], windows: Parts = [], stalls: Parts = [], bulbs: Parts = [];
  const display = new Display(), frame = new Batch(), sign = signboard(frame);
  const ends = [new Batch(), new Batch(), new Batch(), new Batch()] as const;
  endWall(0, ...ends);
  const face = ends.map(b => { const p: Parts = []; b.finish(0, p, 0); return join(p); });
  const cap = (a: number): P2[] => [[-4.8,-11.2],[4.8,-11.2],[11.2,-4.8],[11.2,4.8],[4.8,11.2],[-4.8,11.2],[-11.2,4.8],[-11.2,-4.8]]
    .map(([x,z]) => [x*a,z*a-4.9]);
  roofs.push(prism(cap(1.045),11.99,12.22,lead), prism(cap(1.045),12.22,15.22,silver,cap(.028)));
  metal.push(lathe([[.38,15.19],[.11,15.53],[.08,15.76],[.21,15.8],[0,15.86]],iron,12).translate(0,0,-4.9),
    dye(new THREE.SphereGeometry(.19,12,8).translate(0,15.99,-4.9),0x589381));
  const rim = cap(1.04);
  // The lantern's moulded sill throws a narrow shadow across the upper lights.
  rim.forEach(([x,z], i) => {
    const [a,b] = rim[(i+1)%8];
    frame.beam([x,11.98,z+4.9],[a,11.98,b+4.9],.14,.21,lead);
    frame.beam([x*.994,11.77,(z+4.9)*.994],[a*.994,11.77,(b+4.9)*.994],.09,.13,silver);
    for (let j = 0; j < 8; j++) frame.beam([x+(a-x)*j/8,12.23,z+4.9+(b-z)*j/8],[0,15.34,0],.06,j ? .045 : .16,lead);
    frame.beam([0,10.85,0],[x,11.85,z+4.9],.25,.19,steel);
    frame.beam([x*.52,11.39,(z+4.9)*.52],[a*.52,11.39,(b+4.9)*.52],.21,.17,iron);
  });
  frame.finish(0, metal);

  const shade = lathe([[.35,0],[.35,.065],[.11,.27],[.09,.38],[0,.38]],iron,8);
  const lamp = dye(new THREE.CircleGeometry(.31,12).rotateX(pi/2).translate(0,-.018,0),0xffecd1);
  for (const [arm,[end,bays]] of wings.entries()) {
    const trim = new Batch(), steelwork = new Batch(), roof = new Batch(), panes = new Batch(), wood = new Batch(), glow = new Batch();
    const a = -arm*pi/2; display.turn = a;
    const at = new THREE.Matrix4().makeRotationY(a).setPosition(-end*Math.sin(a),0,-4.9-end*Math.cos(a));
    [bricks,stonework,metal,windows].forEach((p,i) => p.push(face[i].clone().applyMatrix4(at)));
    corner(steelwork,trim,panes,roof);
    wing(end,bays,steelwork,trim,panes,roof);
    const step = (end-16.4)/bays;
    const pendant = (x: number, y: number, z: number, h: number) => {
      steelwork.add(x,y+(h+.36)/2,z,.04,h-.36,.04,iron);
      steelwork.parts.push(shade.clone().translate(x,y,z));
      glow.parts.push(lamp.clone().translate(x,y,z));
    };
    pendant(0,5.9,-16,3.04);
    pendant(0,5.9,-16-(bays-1)*step,3.04);
    pendant(0,7.42,-6.06,4);
    const table = (x: number,z: number,i: number) => {
      stall(x,z,i,wood,steelwork,display);
      stands.push([arm,x,z,i]);
    };
    table(4.8,-8.5,21+arm);
    if (arm < 2) table(-4.8,-8.5,26+arm);
    for (const k of sides) glow.add(3.91*k,3.4,-end-.26,.38,.075,.19,0xffdeac);
    for (let i = 0; i < bays; i++) {
      const z = -16-(i+.5)*step, k = (i+arm)%2 ? 1 : -1;
      table(4.8*k,z,arm*5+i);
      if (i === [0,1,3,2][arm]) table(-4.1*k,z+.3,29+arm);
      pendant(4.8*k,4.34,z,1.95);
    }
    trim.finish(a,stonework); steelwork.finish(a,metal); roof.finish(a,roofs);
    panes.finish(a,windows); wood.finish(a,stalls); glow.finish(a,bulbs);
  }
  const glazing = new THREE.Mesh(join(windows), new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .16, metalness: .3, transparent: true, opacity: .56, depthWrite: false, side: THREE.DoubleSide,
  }));
  glazing.material.forceSinglePass = true;
  const tables = made(stalls,'wood'), signs = display.mesh();
  signs.userData.ownMap = signs.receiveShadow = signs.castShadow = true;
  const inside = group(made(bricks,'brick'),made(stonework,'stone'),made(metal,'paint'),tables,lights(bulbs,0xffc579));
  const o = group(inside,made(roofs,'steel'),glazing,sign,signs);
  o.userData.stands = stands;
  o.userData.light = (night: number) => {
    shine(inside,night,4); flood(inside,night,0xffc187,.26,5); flood(tables,night,0xffcb91,.54,4);
    signs.material.emissiveIntensity = .13+night*.33;
    sign.material.emissiveIntensity = .32 + night*.68;
  };
  return o;
}

// Shed 2 has no side walls. The paired round arches bear on slender iron columns.
function gateway() {
  const wall = new Batch(), trim = new Batch(), clay = 0x813626, oak = 0x713d2c;
  const g = new THREE.Shape();
  g.moveTo(-4.61,-.5); g.lineTo(-3.36,-.5); g.lineTo(-3.36,3.34);
  for (const x of [-1.68,1.68]) g.absarc(x,3.34,1.57,pi,0,true);
  g.lineTo(3.36,3.34); g.lineTo(3.36,-.5); g.lineTo(4.61,-.5); g.lineTo(4.61,6.95); g.lineTo(-4.61,6.95);
  wall.parts.push(plate(g,.64,0,clay,9));
  const peak = new THREE.Shape();
  peak.moveTo(-4.61,7.66); peak.lineTo(4.61,7.66); peak.lineTo(4.61,8); peak.lineTo(0,9.52); peak.lineTo(-4.61,8);
  wall.parts.push(plate(peak,.64,0,clay));
  const col = lathe([[.2,.1],[.2,.24],[.124,.3],[.113,3.04],[.16,3.13],[.16,3.26],[.22,3.34]],steel,8);
  for (const x of [-3.36,0,3.36]) {
    trim.parts.push(col.clone().translate(x,0,.29));
    trim.add(x,.04,.29,.52,.28,.57,buff);
  }
  for (const k of sides) {
    const ring = new THREE.Shape();
    ring.absarc(k*1.68,3.34,1.57,0,pi,false);
    ring.absarc(k*1.68,3.34,1.905,pi,0,true);
    wall.parts.push(plate(ring,.095,-.085+k*.004,0x913926,9));
    wall.add(k*4.025,3.48,-.045,1.16,6.95,.105,clay);
    wall.add(k*4.13,7.29,.31,.96,.82,.59,clay);
    trim.add(k*3.99,.05,.31,1.32,.25,.75,buff);
    trim.beam([0,9.54,.3],[k*4.85,7.93,.3],.16,1.01,silver);
    trim.beam([0,9.35,.3],[k*4.76,7.77,.3],.18,.94,oak);
  }
  for (let i=-4; i<=4; i++) {
    wall.add(i*.754,7.28,.31,.38,.74,.6,clay);
    trim.add(i*.754,7.59,.28,.47,.09,.72,stone);
  }
  trim.add(0,7.72,.3,9.24,.19,.94,oak);
  trim.add(0,6.93,.29,7.42,.12,.86,stone);
  trim.add(0,6.16,0,6.76,.66,.13,0xad9271);
  for (let i=-13; i<=13; i++) trim.add(i*.265,6.72,0,.15,.18,.16,oak);
  const pair = (b: Batch) => { const list: Parts = []; b.finish(0,list,0); return join(list); };
  return [pair(wall),pair(trim)];
}

function second() {
  const walls: Parts = [], metal: Parts = [], roof: Parts = [], lamps: Parts = [], names: Parts = [];
  const front = gateway(), frame = new Batch(), sign = signboard(frame,2);
  frame.finish(0,metal,0);
  const c = document.createElement('canvas'), p = c.getContext('2d')!;
  c.width=1024; c.height=128;
  p.font='88px Arial, sans-serif'; p.textAlign='center';
  for (const [i,colour] of ['#f3d7b5','#704938'].entries()) {
    p.fillStyle=colour; p.fillText('E A S T E R N   M A R K E T',512,98-i*4,990);
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy=4;
  const post = lathe([[.15,-.55],[.15,.26],[.084,.34],[.084,3.62],[.22,4.55]],steel,6);
  for (const [i,end] of [32.1,34,32.1,34].entries()) {
    const a = -i*pi/2, z = -end, beams = new Batch(), top = new Batch(), glow = new Batch();
    walls.push(front[0].clone().translate(0,0,z).rotateY(a));
    metal.push(front[1].clone().translate(0,0,z).rotateY(a));
    names.push(new THREE.PlaneGeometry(6.49,.6).rotateY(pi).translate(0,6.16,z-.075).rotateY(a));
    for (const k of sides) {
      const x = k*4.43, u = k*11.12;
      top.panel([0,9.21,0],[0,9.21,z+.53],[x,7.69,z+.53],[x,7.69,-4.43],silver);
      top.panel([x,5.98,-4.43],[x,5.98,z],[u,4.61,z],[u,4.61,-11.12],silver);
      beams.add(x,6.8,(z-4.43)/2,.18,1.76,end-4.43,0x76472f);
      beams.add(x,5.89,(z-4.43)/2,.32,.24,end-4.43,iron);
      beams.add(u,4.51,(z-11.12)/2,.23,.26,end-11.12,lead);
      beams.beam([x,5.91,z],[u,4.54,z],.18,.31,lead);
      for (let j=0; j<=4; j++) {
        const t = -10.8-(end-11.1)*j/4;
        if (j || k>0) beams.parts.push(post.clone().translate(k*10.8,0,t));
        if (j<4) beams.add(x,2.85,t,.18,6.3,.21,steel);
        beams.beam([k*10.8,3.54,t],[k*9.62,4.79,t],.13,.11,steel);
        beams.beam([x,5.83,t],[u,4.46,t],.16,.14,steel);
        beams.beam([x,7.58,t],[0,9.1,t],.18,.16,steel);
        if (j<4) {
          beams.add(x+k*.1,6.81,t-2.43,.08,1.14,1.5,iron);
          for (let l=0; l<4; l++) beams.add(x+k*.16,6.39+l*.27,t-2.43,.1,.055,1.49,steel);
        }
      }
    }
    for (let j=0; j<=4; j++) {
      const t = -10.8-(end-11.1)*j/4;
      beams.add(0,5.89,t,8.96,.18,.2,steel);
      if (j===4) continue;
      beams.add(0,5.14,t,.044,1.45,.044,iron);
      beams.add(0,4.42,t,.47,.11,.47,iron);
      glow.add(0,4.34,t,.36,.078,.36,0xffedca);
    }
    beams.finish(a,metal,0); top.finish(a,roof,0); glow.finish(a,lamps,0);
  }
  const stoneName = new THREE.Mesh(join(names),new THREE.MeshStandardMaterial({map,alphaTest:.4}));
  stoneName.userData.ownMap=true;
  const display = new Display(0), wood = new Batch(), trestles = new Batch(), stalls: Parts = [];
  for (const [,x,z,i] of russell) stall(x,z,i,wood,trestles,display);
  wood.finish(0,stalls,0); trestles.finish(0,metal,0);
  const signs = display.mesh();
  signs.userData.ownMap = signs.receiveShadow = signs.castShadow = true;
  const o = group(made(walls,'brick'),made(metal,'paint'),made(roof,'steel'),lights(lamps,0xffcd94),stoneName,sign,made(stalls,'wood'),signs);
  o.userData.stands = russell;
  o.userData.light = (night: number) => {
    flood(o,night,0xffc28b,.28,6); shine(o,night,4);
    sign.material.emissiveIntensity=.32+.68*night;
    signs.material.emissiveIntensity=.13+.33*night;
  };
  return o;
}

export default [
  {
    name: 'Eastern Market', lat: 42.347138, lon: -83.040286, look: 244.1, clear: 3,
    frontage: { width: 0, noParking: 0, level: [0, 0, 34.7, 37.3],
      // Parking is tested at the car centre, a couple of metres beyond the east walk.
      free: [[0, -37.3, 5], [-34.7, -4.9, 4], [36, -4.9, 4.6], [-33.8, -36.3, 1.4],
        [-24, 39, 2.2], [-8, 40.5, 4.5], [0, 38.5, 5], [8, 40.5, 4.5], [16.5, 38.5, 2.2], [26.5, 38.6, 2.2]],
      lights: [[-4.8, -23.6], [4.8, -28.9], [0, -4.9], [4.8, 14], [-4.8, 29],
        [-23, 0], [-32, 0], [23, -9.7], [32, -9.7]]
        .map(([x, z]) => [x, 4.3, z, 48, 11, 0, 0, 1, 0.68, 0.38]) },
    // Let the worker cut out the lawn and lay concrete slabs right up to the openings.
    floor() {
      const own = [[-11.2,-37.3, 11.2,-37.3, 11.2,-20.9, -11.2,-20.9],
        [-11.2,11.1, 11.2,11.1, 11.2,37.2, -11.2,37.2],
        [-11.2,-20.9, 11.2,-20.9, 16,-16.1, 16,6.3, 11.2,11.1, -11.2,11.1, -16,6.3, -16,-16.1],
        ...[-1, 1].map(k => [k*16,-16.1, k*34.7,-16.1, k*34.7,6.3, k*16,6.3])];
      const f = { x: 0, z: -4.9, dx: 1, dz: 0 };
      // Rise to the north sidewalk between the piers. Lay the ramp first so it cuts the hall floor.
      const ramp = [31.7,-7.9, 34.7,-7.9, 34.7,-1.9, 31.7,-1.9];
      const apron = [34.7,-7.9, 36,-7.9, 36,-1.9, 34.7,-1.9];
      const slab = (p: number[], up: number | number[]) => ({ p, rgb: 0x938f87, kind: 1, f, up, clear: true });
      return { x: 0, z: 0, own: [...own, apron],
        slabs: [slab(ramp, [.04,.19,.19,.04]), slab(apron, .19), ...own.map(p => slab(p, .04))],
        kerbs: [{ p: [36,-7.9, 34.7,-7.9, 31.7,-7.9], up: [.19,.19,.04], rgb: 0x938f87 },
          { p: [31.7,-1.9, 34.7,-1.9, 36,-1.9], up: [.04,.19,.19], rgb: 0x938f87 }] };
    },
    // The four aisles meet 4.9 m towards Russell. Only the piers, posts and trestles stop the bike.
    body: [[32.4, 3], [34.7, 4], [42.1, 5], [34.7, 4]].flatMap(([end, bays], arm) => {
      const c = [1, 0, -1, 0][arm], s = [0, 1, 0, -1][arm], step = (end - 16.4) / bays;
      const slab = (x: number, d: number, w: number, l = w) =>
        [[x-w/2,d-l/2],[x+w/2,d-l/2],[x+w/2,d+l/2],[x-w/2,d+l/2]]
          .map(([u, v]): [number, number] => [c*u + s*v, s*u - c*v - 4.9]);
      return [-1, 1].flatMap(k => {
        const rows = [slab(7.025*k, end-.4, 8.45, .8), slab(4.8*k, 11.2, .42)];
        if (k > 0 || arm < 2) rows.push(slab(4.8*k, 8.5, 1.2, 3.2));
        for (let i = 0; i < bays; i++) {
          const d = 16 + i * step;
          rows.push(slab(11*k, d, .46), slab(4.8*k, d, .26));
          if (k === ((i + arm) % 2 ? 1 : -1)) rows.push(slab(4.8*k, d + step/2, 1.2, 3.2));
          else if (i === [0,1,3,2][arm]) rows.push(slab(4.1*k, d + step/2 - .3, 1.2, 3.2));
        }
        return rows;
      });
    }),
    visit, build: shed, move(o, _time, night) { o.userData.light(night); },
  },
  {
    name: 'Shed 2', lat: 42.346436, lon: -83.039874, look: 244.1, clear: 4,
    frontage: { width: 0, noParking: 0, level: [0,0,34,32.1],
      free: [[0,-33,4.8],[0,33,4.8],[-35,0,4.8],[35,0,4.8]],
      lights: [[0,4,-27,45,12,0,0,1,.65,.37],[0,4,0,42,14,0,0,1,.65,.37]] },
    // Leave both arches clear of the tables.
    body: [32.1,34,32.1,34].flatMap((end,i) => {
      const c = [1,0,-1,0][i], s = [0,1,0,-1][i];
      const post = (x: number,d: number,r: number,l = r) =>
        [[x-r,d-l],[x+r,d-l],[x+r,d+l],[x-r,d+l]].map(([u,v]): [number,number] => [c*u+s*v,s*u-c*v]);
      const rows = [post(0,end-.32,.16)];
      if (!i) for (const [,x,z] of russell) rows.push(post(x,-z,.6,1.6));
      for (const k of [-1,1]) {
        rows.push(post(k*4,end-.32,.67,.34));
        for (let j=0; j<=4; j++) {
          const d = 10.8+(end-11.1)*j/4;
          if (j || k>0) rows.push(post(k*10.8,d,.12));
          if (j<4) rows.push(post(k*4.43,d,.12));
        }
      }
      return rows;
    }),
    floor() {
      const own = [[-11,-32.1,11,-32.1,11,32.1,-11,32.1],
        ...[-1,1].map(k=>[k*11,-11,k*34,-11,k*34,11,k*11,11])];
      return { x:0,z:0,own,kerbs:[],slabs:own.map(p=>({p,rgb:0x928879,kind:1,f:{x:0,z:0,dx:1,dz:0},up:.04,clear:true})) };
    },
    visit, build: second, move(o,_time,night) { o.userData.light(night); },
  },
] satisfies Landmark[];
