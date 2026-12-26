import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, dye, flood, group, join, lathe, lights, made, plate, prism, rod, shine, type P2, type P3, type Parts } from '../../../src/landmarks/kit';

const pi = Math.PI, iron = 0x27292a, steel = 0x45443e, red = 0x783e2b, buff = 0x988e7f, stone = 0xc0b8a3;
const silver = 0xb1bdc1, lead = 0x646d70, glass = 0x658391, sides = [-1, 1];
const cube = box(1, 1, 1).toNonIndexed().attributes;
const round = new THREE.IcosahedronGeometry(1).attributes;

// Stamp the frames and roof seams into one buffer per finish. Each wing points down -z before turning.
class Batch {
  parts: Parts = [];
  rows: number[][] = [];
  add(x: number, y: number, z: number, w: number, h: number, d: number, colour: number, pitch = 0, turn = 0, fruit = false) {
    this.rows.push([x, y, z, w, h, d, colour, pitch, turn, +fruit]);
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
      const size = this.rows.reduce((n, r) => n + (r[9] ? round : cube).position.array.length, 0);
      const g = new THREE.BufferGeometry(), p = new Float32Array(size), nor = new Float32Array(size), rgb = new Float32Array(size);
      const c = new THREE.Color(), cs = Math.cos(turn), sn = Math.sin(turn);
      let i = 0;
      for (const [x, y, z, w, h, d, colour, pitch, yaw, fruit] of this.rows) {
        const shape = fruit ? round : cube, unit = shape.position.array, n = shape.normal.array;
        const s = Math.sin(pitch), a = Math.cos(pitch), t = Math.sin(yaw+turn), b = Math.cos(yaw+turn);
        const X = cs*x + sn*z, Z = cs*z - sn*x + dz;
        c.setHex(colour);
        for (let j = 0; j < unit.length; j += 3, i += 3) {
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
    for (const [r, dz, col] of [[.64,.04,buff],[.55,.07,stone],[.47,.09,0x9f9986],[.38,.11,buff],[.2,.13,stone]])
      trim.parts.push(dye(rod(r, r, .05, 0, 0, 0, 24).rotateX(-pi/2).translate(x, 8.07, z-dz+.025), col));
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
function signboard(frame: Batch) {
  const z = -25.9;
  for (let i = -6; i <= 6; i++) {
    const post = i % 3 === 0;
    frame.add(0, post ? 12.14 : 12.55, z+i*.72, .1, post ? 3.28 : 2.46, post ? .087 : .045, iron);
  }
  for (const h of [11.32,12.16,12.94,13.78]) frame.add(0,h,z,.12,.055,8.7,iron);
  const c = document.createElement('canvas'), p = c.getContext('2d')!;
  c.width = 1024; c.height = 256;
  p.font = 'bold 234px Arial, sans-serif'; p.textAlign = 'center'; p.fillStyle = '#ff6813';
  p.fillText('SHED 3',512,211,985);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const faces = sides.map(k => new THREE.PlaneGeometry(8.62,2.55).rotateY(k*pi/2).translate(k*.092,12.55,z-4.9));
  const o = new THREE.Mesh(join(faces), new THREE.MeshStandardMaterial({ map, alphaTest: .45, emissiveMap: map, emissive: 0xffd3a8 }));
  o.castShadow = o.userData.ownMap = true;
  return o;
}

function stall(x: number, z: number, seed: number, wood: Batch, frame: Batch) {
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
  for (let i = -1; i <= 1; i++) {
    const v = z+i*.94, u = x+Math.sin(seed+i)*.1, fruit = [0xa52e20,0x859638,0xe48328,0x59373c][(seed+i+5)%4];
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

function shed() {
  const bricks: Parts = [], stonework: Parts = [], metal: Parts = [], roofs: Parts = [], windows: Parts = [], stalls: Parts = [], bulbs: Parts = [];
  const frame = new Batch(), sign = signboard(frame);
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

  const shade = lathe([[.35,0],[.35,.065],[.11,.27],[.09,.38],[0,.38]],iron,12);
  const lamp = dye(rod(.3,.3,.04,0,-.02,0,12),0xffecd1);
  for (const [arm,[end,bays]] of [[32.4,3],[34.7,4],[42.1,5],[34.7,4]].entries()) {
    const trim = new Batch(), steelwork = new Batch(), roof = new Batch(), panes = new Batch(), wood = new Batch(), glow = new Batch();
    const a = -arm*pi/2;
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
    stall(4.8,-8.5,21+arm,wood,steelwork);
    if (arm < 2) stall(-4.8,-8.5,26+arm,wood,steelwork);
    for (const k of sides) glow.add(3.91*k,3.4,-end-.26,.38,.075,.19,0xffdeac);
    for (let i = 0; i < bays; i++) {
      const z = -16-(i+.5)*step, k = (i+arm)%2 ? 1 : -1;
      stall(4.8*k,z,arm*5+i,wood,steelwork);
      if (i === [0,1,3,2][arm]) stall(-4.1*k,z+.3,29+arm,wood,steelwork);
      pendant(4.8*k,4.34,z,1.95);
    }
    trim.finish(a,stonework); steelwork.finish(a,metal); roof.finish(a,roofs);
    panes.finish(a,windows); wood.finish(a,stalls); glow.finish(a,bulbs);
  }
  const glazing = new THREE.Mesh(join(windows), new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .16, metalness: .3, transparent: true, opacity: .56, depthWrite: false, side: THREE.DoubleSide,
  }));
  glazing.material.forceSinglePass = true;
  const tables = made(stalls,'wood');
  const inside = group(made(bricks,'brick'),made(stonework,'stone'),made(metal,'paint'),tables,lights(bulbs,0xffc579));
  const o = group(inside,made(roofs,'steel'),glazing,sign);
  o.userData.light = (night: number) => {
    shine(inside,night,4); flood(inside,night,0xffc187,.26,5); flood(tables,night,0xffcb91,.54,4);
    sign.material.emissiveIntensity = .32 + night*.68;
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
    build: shed, move(o, _time, night) { o.userData.light(night); },
  },
] satisfies Landmark[];
