import * as THREE from 'three';
import { hash } from '../../shared/geo';
import { group, type P2, type P3, type Parts } from '../kit';
import { bag, Batch, burger, fries, shake } from './kitchen';
import { flat, trough } from './letters';
import { as, glass, solid } from './parts';

// The north-west corner is open to the lot. The porch turns into the building on the east.
/** Top of the stone ledge below the windows. The walk in front of it lies .19 above the ground. */
export const LEDGE = .33;
const clay = 0x7a4a3c, trim = 0x403b35, bronze = 0x302824, green = 0x55705f, cream = 0xffdea9;

// A solid between two slopes, also used for the folded flashing on the parapets.
function pitch(b: Batch, k: number, l: number, r: number, a: number, f: number, low: P2, high: P2) {
  const [u,v] = low, [h,j] = high;
  b.quad(k,[l,u,a],[l,h,a],[r,j,a],[r,v,a]); b.quad(k,[l,u,f],[r,v,f],[r,j,f],[l,h,f]);
  b.quad(k,[l,h,a],[l,h,f],[r,j,f],[r,j,a]); b.quad(k,[l,u,a],[r,v,a],[r,v,f],[l,u,f]);
  b.quad(k,[l,u,a],[l,u,f],[l,h,f],[l,h,a]); b.quad(k,[r,v,a],[r,j,a],[r,j,f],[r,v,f]);
}

function roof(wall: Batch, metal: Batch, zinc: Batch) {
  for (const west of [true,false]) {
    const l = west ? -14.2 : -2.5, r = west ? -2.5 : 15.8, a = west ? -3.3 : -9.6;
    const h = west ? 4.15 : 5.82, j = west ? 7.32 : 3.48, at = (d: number): P2 => [h+d,j+d];
    pitch(zinc,west ? green : 0x62675c,l,r,a,9.4,at(-.26),at(-.115));
    for (const z of [a+.15,9.25]) {
      pitch(wall,clay,l,r,z-.15,z+.15,[2.8,2.8],at(0));
      pitch(metal,trim,l-.026,r+.026,z-.186,z+.186,at(-.025),at(.069));
    }
    for (const [x,y] of [[l+.11,h],[r-.11,j]]) {
      metal.box(trim,x,y-.055,(a+9.4)/2,.248,.115,9.4-a-.3);
    }
    if (west) for (let z = a+.55; z < 9.1; z += .46) pitch(zinc,0x466353,l+.21,r-.21,z,z+.025,[h-.1,j-.2],[h-.012,j-.125]);
  }
  // The high gable is visible over the porch as well as from the other roof.
  wall.box(clay,-2.61,5,3.05,.22,4.44,12.1);
  wall.box(clay,-14.05,1.415,3.05,.3,5.27,12.1);
  wall.box(clay,15.65,1.10,-.1,.3,4.6,18.4);
  for (const [x,z] of [[4.2,-2],[5.9,-2],[10.8,4.6]]) {
    const y = 5.82 - (x+2.5)*2.34/18.3;
    metal.box(0x77746b,x,y,z,1,.43,1);
    metal.spin(x,y,z,[[.32,.2,0],[.32,.44,0xa5a49d],[.42,.46,trim],[.49,.51,0x918f87],[.43,.76,0xb9b9af],[0,.81,0xd5d1c5]],12);
  }
}

// Deep jambs, bronze frames and dark slats at the heads of the windows.
function windows(wall: Batch, metal: Batch, panes: Batch, parts: Parts) {
  const letters = trough(4.5);
  for (const side of [-1,1]) {
    const z = side < 0 ? -3.15 : 9.25;
    wall.box(clay,-8.35,-.3,z,11.7,1.8,.3);
    for (let i = 0; i < 7; i++) {
      const x = -13.54 + 1.73*i;
      wall.box(clay,x,1.7,z,.24,2.2,.3);
      if (!i || i === 6) wall.box(clay,x+(i ? .39 : -.39),1.7,z,.54,2.2,.3);
      if (i === 6) continue;
      const u = x+.865;
      for (const t of [-1,1]) {
        metal.box(bronze,u+t*.712,1.7,z,.068,2.2,.135);
        metal.box(bronze,u,1.7+t*1.06,z,1.36,.08,.135);
      }
      metal.box(0x5d4940,u,.59,z+side*.04,1.5,.055,.29);
      for (let k = 0; k < 4; k++) metal.box(0x4c3a2e,u,2.685-k*.041,z-side*.085,1.37,.028,.064);
      panes.quad(0x1d2a2d,[u-.69,.63,z],[u+.69,.63,z],[u+.69,2.77,z],[u-.69,2.77,z]);
    }
    for (const p of [...letters.metal,...letters.neon]) {
      const g = side < 0 ? p.clone() : p.rotateY(Math.PI);
      parts.push(g.translate(-8.35,3.14,z+side*.24));
    }
  }
}

// Looking into the porch, right is +z. All the cuts share the same two faces of sheet metal.
function cloud() {
  const parts: Parts = [], metal = new Batch();
  const frame = new Batch(), orange = 0xe8812f, edge = 0xc45a22;
  const front = ([u,v]: P2): P3 => [-2.3575,3.68+v,-6.3+u], back = (p: P2): P3 => [-2.3025,3.68+p[1],-6.3+p[0]];
  const rim = (a: P2, b: P2) => frame.quad(edge,front(a),back(a),back(b),front(b));
  const strip = (a: P2, b: P2, c: P2, d: P2, tail?: P2) => {
    frame.quad(orange,front(a),front(b),front(c),front(d));
    frame.quad(orange,back(d),back(c),back(b),back(a));
    rim(c,d);
    if (!tail) return rim(a,b);
    // Carry the stroke past the join without laying two faces on top of each other.
    frame.tri(orange,front(a),front(tail),front(b)); frame.tri(orange,back(b),back(tail),back(a));
    rim(a,tail); rim(tail,b);
  };
  // Clockwise from the lower left. The two outside arcs go just over half a turn.
  const joins: P2[] = [[-1.568,-.522],[-.632,.686],[.7,.642],[1.551,-.527],[.506,-.659],[-.604,-.68]];
  const arcs = joins.map(([u,v],i) => {
    const [a,b] = joins[(i+1)%6], r = [.765,.8,.725,.59,.695,.575][i], d = Math.hypot(a-u,b-v);
    const k = Math.sqrt(r*r/(d*d)-.25)*(i === 0 || i === 2 ? -1 : 1);
    const x = (u+a)/2 + k*(b-v), y = (v+b)/2 - k*(a-u), start = Math.atan2(v-y,u-x);
    const sweep = (start-Math.atan2(b-y,a-x)+2*Math.PI)%(2*Math.PI);
    return {x,y,r,start,sweep};
  });
  // Mitre the notches so both edges close exactly.
  const ends = joins.map(([u,v],i) => {
    const a = arcs[(i+5)%6], b = arcs[i], x = (u-a.x)/a.r, y = (v-a.y)/a.r, m = (u-b.x)/b.r, n = (v-b.y)/b.r;
    const h = .0175/(1+x*m+y*n), point = (s: number): P2 => [u+s*h*(x+m),v+s*h*(y+n)];
    const inner = point(-1), tail: P2 = [inner[0]+.15*y,inner[1]-.15*x];
    return {outer:point(1),inner,tail};
  });
  arcs.forEach(({x,y,r,start,sweep},i) => {
    const count = Math.ceil(sweep*9);
    let {outer,inner} = ends[i];
    for (let j = 1; j <= count; j++) {
      const t = j/count, a = start-t*sweep, w = .0175+.0375*Math.sin(t*Math.PI);
      const point = (d: number): P2 => [x+(r+d)*Math.cos(a),y+(r+d)*Math.sin(a)];
      const next = j === count ? ends[(i+1)%6] : {outer:point(w),inner:point(-w)};
      strip(inner,next.inner,next.outer,outer,j === 1 && (i === 0 || i === 3) ? ends[i].tail : undefined);
      outer = next.outer; inner = next.inner;
    }
  });
  for (const s of [-1,1]) {
    let a: P2 = [s*1.78,-.43], b: P2 = [s*1.78,-.436];
    if (s < 0) rim(b,a); else rim(a,b);
    for (let j = 1; j <= 18; j++) {
      const t = j/18, u = s*(1.78+.9*t), v = -.433-.35*t+1.03*t*t, w = .003+.054*Math.sin(Math.PI*t);
      const c: P2 = [u,v+w], d: P2 = [u,v-w];
      if (s < 0) strip(a,c,d,b); else strip(b,d,c,a);
      a = c; b = d;
    }
    if (s < 0) rim(a,b); else rim(b,a);
  }
  parts.push(...frame.finish({day:.1,night:.9,metal:.25,rough:.42}));
  parts.push(...as({day:.1,night:2,metal:.32,rough:.36},flat(2.42,.045,orange)).map(g => g.rotateY(Math.PI/2).translate(-2.32,3.27,-6.3)));
  for (const {x,y,r} of arcs.slice(0,3)) {
    const h = 3.68+y+r;
    metal.box(0xb5afa1,-2.33,(h+5.03)/2,x-6.3,.026,5.03-h,.026);
  }
  // The rails pick up the letters from behind and stop in the band.
  for (const v of [-.19,.045,.27]) {
    const reach = ({x,y,r}: typeof arcs[number], s: number) => x+s*Math.sqrt(r*r-(v-y)**2);
    const l = reach(arcs[0],-1), r = reach(arcs[2],1);
    metal.box(trim,-2.297,3.68+v,(l+r)/2-6.3,.022,.019,r-l);
  }
  return parts.concat(metal.finish({metal:.47,rough:.37}));
}
let hanging: Parts;

function porch(wall: Batch, metal: Batch, panes: Batch, wood: Batch, bulbs: Batch, floor: Batch, parts: Parts) {
  wall.box(clay,6.65,.8,-9.45,18.3,4,.3);
  wall.box(clay,-2.39,5.44,-6.3,.22,.58,6);
  wall.box(clay,-.35,2,-3.15,4.3,6.4,.3);
  // Full height mouth under a timber soffit.
  for (const z of [-9.14,-3.46]) wall.box(clay,-2.3,2,z,.44,6.4,.32);
  metal.box(0x715342,-2.45,5.21,-6.3,.18,.35,6.02);
  wood.box(0x784833,-.42,5.08,-6.3,3.98,.11,6);
  for (let j = 0; j < 26; j++) wood.box(0x472d20,-.415,5.02,-9.21+j*.23,3.99,.016,.012);
  for (const z of [-8.15,-6.25,-4.35]) {
    metal.spin(-1.39,5.02,z,[[.105,.01,0],[.099,-.021,trim]],10);
    bulbs.spin(-1.39,5.02,z,[[.087,-.022,0],[0,-.022,cream]],10);
  }
  wall.box(clay,1.65,1.935,-7.54,.3,6.27,3.52);
  wall.box(clay,1.65,1.935,-3.54,.3,6.27,.48);
  wall.box(clay,1.65,3.835,-4.78,.3,2.47,2);
  // Red tiles with a stone step at the mouth, a mat before the door and a bin beside it.
  floor.box(0xa1604a,-.36,-.27,-6.3,3.72,.94,6);
  const stone = new Batch();
  stone.box(0xb7ae9f,-2.37,-.27,-6.3,.3,.946,5.36);
  metal.box(0x201f1d,.72,.206,-4.78,1.25,.016,1.78);
  for (let i = 0; i < 9; i++) metal.box(0x35322e,.72,.215,-5.58+.2*i,1.17,.006,.09);
  metal.box(0x2b2825,1.18,.64,-6.72,.5,.88,.5); metal.box(0x191715,1.18,1.1,-6.72,.54,.06,.54); metal.box(0x191715,1.22,1.26,-6.72,.42,.27,.5); metal.box(0x080808,.995,1.25,-6.72,.02,.17,.4);
  // Somewhere to sit below the windows, as deep as a chair.
  for (let i = 0; i < 7; i++) stone.box(i%3 ? 0xbab2a4 : 0xb1a899,-12.85+1.5*i,LEDGE/2-.15,-4.27,1.494,LEDGE+.3,.46);
  parts.push(...stone.finish({skin:'plaster',rough:.85}));
  parts.push(...(hanging ??= cloud()));
  // A pair of glass doors at the back of the recess, and another on Republican Street.
  for (const west of [true,false]) {
    const x = west ? 1.65 : 13.55, z = west ? -4.78 : 9.25;
    const bar = (u: number, y: number, w: number, h: number, d: number, off = 0) => metal.box(bronze,x+(west ? -off : u),y,z+(west ? u : off),west ? d : w,h,west ? w : d);
    for (const u of [-.96,0,.96]) bar(u,1.3,.085,2.6,.14);
    for (const y of [.14,2.19,2.57]) bar(0,y,2,y < 1 ? .28 : .08,.115);
    for (const s of [-1,1]) bar(s*.48,1,.87,.046,.08,.09);
    const point = (u: number, y: number): [number,number,number] => [x+(west ? 0 : u),y,z+(west ? u : 0)];
    panes.quad(0x302823,point(-1,.05),point(1,.05),point(1,2.6),point(-1,2.6));
  }
  wall.box(clay,5.025,.8,9.25,15.05,4,.3);
  wall.box(clay,15.175,.8,9.25,1.25,4,.3);
  wall.box(clay,13.55,2.7,9.25,2,.2,.3);
}

// Sweep up a tree, or along the whole window box. Share the normals across the cuts.
function foliage(low: boolean, seed: number) {
  const rand = () => hash(seed++), V = THREE.Vector3;
  const pos: number[] = [], nor: number[] = [], rgb: number[] = [], index: number[] = [];
  function add(p: THREE.Vector3, n: THREE.Vector3, light: number, tip = false) {
    pos.push(p.x,p.y,p.z); nor.push(n.x,n.y,n.z);
    rgb.push(light*(tip ? 1.12 : 1),light,light*(tip ? .86 : 1));
    return pos.length/3-1;
  }
  const node = (p: THREE.Vector3, n: THREE.Vector3, k: number) => ({p,n,i:add(p,n.normalize(),k)});
  const profile = [[-.27,.25],[.26,.25],[.295,.32],[.3,.49],[.25,.58],[.13,.605],[0,.61],[-.14,.605],[-.26,.58],[-.3,.51],[-.314,.41],[-.31,.31]];
  const rows = low ? 56 : 12, sides = low ? profile.length : 10;
  function ring(i: number) {
    const t = i/rows, lift = .018*Math.sin(i*.84)+.02*rand(), end = i === 0 || i === rows;
    return Array.from({length:sides},(_,j) => {
      if (low) {
        const [z,y] = profile[j], k = end ? .78 : 1, h = y > .3 ? lift+.032*(rand()-.5) : 0;
        const p = new V(10.32*(t-.5),.42+k*(y-.42)+h,z*k+.024*(rand()-.5));
        return node(p,new V(end ? 2*t-1 : 0,(y-.42)*6,z*3),.39+1.8*(y-.25)+.16*rand());
      }
      const a = j*Math.PI/5, u = Math.cos(a), v = Math.sin(a), crown = i === 12 ? .56 : i === 11 ? .89 : 1;
      const r = crown*(1.04-.16*t)+(.12*rand()-.06)*(Math.abs(u) > .99 ? .38 : 1);
      const y = .55+1.91*Math.min(1,i/11.35)+.044*(rand()-.5);
      const p = new V(.45*r*u,y,(v > 0 ? .296 : .35)*r*v);
      return node(p,new V(u,i === 12 ? 2.1 : i === 11 ? .62 : i ? .06 : -.34,1.24*v),(.46+.35*t+.16*rand())*(1-.39*u*u));
    });
  }
  type Bud = ReturnType<typeof node>;
  function spray(a: Bud, b: Bud, c: Bud, u: number, v: number) {
    // Sample the actual triangle so even the shortest sprays start under the surface.
    const mix = (k: 'p'|'n') => a[k].clone().multiplyScalar(1-u-v).addScaledVector(b[k],u).addScaledVector(c[k],v);
    const normal = mix('n').normalize(), foot = mix('p').addScaledVector(normal,-.011-.008*rand());
    const angle = low && normal.y > .72 ? rand()*Math.PI*2 : Math.atan2(normal.z,normal.x)+.84*(rand()-.5);
    const sin = Math.sin(angle), cos = Math.cos(angle), tilt = low ? .4+.77*rand() : .19+.398*rand()*(1-.87*normal.x**4);
    const s = Math.sin(tilt), h = Math.cos(tilt), length = low ? .073+.041*rand() : .099+.052*rand();
    const up = new V(cos*s,h,sin*s), across = new V(-sin,0,cos).multiplyScalar(.015+.009*rand());
    const face = new V(cos*h,-s,sin*h), flip = normal.dot(face) < 0;
    const n = normal.lerp(flip ? face.negate() : face,.3).normalize();
    if (flip) across.negate();
    const mid = foot.clone().addScaledVector(up,length*.41), light = (.77+.58*rand())*(low ? 1 : .7+.17*foot.y);
    const base = add(foot,n,(low ? .32 : .52)*light), l = add(mid.clone().sub(across),n,light);
    const tip = add(foot.clone().addScaledVector(up,length),n,(low ? 1.6 : 1.22)*light,true), r = add(mid.add(across),n,light);
    index.push(base,l,tip, base,tip,r);
  }
  let prev = ring(0);
  const cap = (cut: Bud[], side: number) => {
    const p = low ? new V(side*5.22,.42,0) : new V(0,side < 0 ? .535 : 2.49,0);
    const m = node(p,low ? new V(side,0,0) : new V(0,side,0),side < 0 && !low ? .28 : .83);
    for (let j = 0; j < sides; j++) {
      const a = cut[j], b = cut[(j+1)%sides];
      if (side < 0) index.push(m.i,a.i,b.i); else index.push(m.i,b.i,a.i);
      if (low) for (let k = 0; k < 3; k++) spray(m,a,b,rand()*.5,rand()*.5);
      else if (side > 0) spray(m,a,b,rand()*.5,rand()*.5);
    }
  };
  cap(prev,-1);
  for (let i = 1; i <= rows; i++) {
    const next = ring(i);
    for (let j = 0; j < sides; j++) {
      const k = (j+1)%sides, a = prev[j], b = next[j], c = next[k], d = prev[k];
      index.push(a.i,b.i,d.i, c.i,d.i,b.i);
      // Four staggered sprays on each outward patch, one against the brick.
      const count = low ? (j === 0 ? 0 : j < 4 ? 1 : 4) : j < 5 ? 1 : 4;
      for (let q = 0; q < count; q++) {
        const u = count === 1 ? rand() : ((q%2)+rand())*.5, v = count === 1 ? rand() : (Math.floor(q/2)+rand())*.5;
        if (u+v < 1) spray(a,b,d,u,v); else spray(c,d,b,1-u,1-v);
      }
    }
    prev = next;
  }
  cap(prev,1);
  return {pos,nor,rgb,index};
}

// Expand each tree straight into the solid mesh format. Reverse the winding of mirrored copies.
function plant(shape: ReturnType<typeof foliage>, x: number, z: number, colour: THREE.Color, turn = 0, scale = 1, flip = false) {
  const {pos:p,nor:n,rgb:c,index} = shape, size = index.length*3;
  const pos = new Float32Array(size), nor = new Float32Array(size), rgb = new Float32Array(size);
  const cs = Math.cos(turn), sn = Math.sin(turn), sign = flip ? -1 : 1;
  for (let k = 0; k < index.length; k++) {
    const i = index[flip ? k+2-2*(k%3) : k]*3, j = k*3;
    pos[j] = x+cs*sign*p[i]+sn*p[i+2]; pos[j+1] = .55+scale*(p[i+1]-.55); pos[j+2] = z+cs*p[i+2]-sn*sign*p[i];
    const h = 1/Math.sqrt(1+n[i+1]**2*(1/(scale*scale)-1));
    nor[j] = (cs*sign*n[i]+sn*n[i+2])*h; nor[j+1] = n[i+1]*h/scale; nor[j+2] = (cs*n[i+2]-sn*sign*n[i])*h;
    rgb[j] = c[i]*colour.r; rgb[j+1] = c[i+1]*colour.g; rgb[j+2] = c[i+2]*colour.b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos,3)); g.setAttribute('normal',new THREE.BufferAttribute(nor,3));
  return g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
}

function hedges() {
  const bed = new Batch();
  bed.box(0xbcb8ac,8.55,-.28,-9.93,13,1.16,.66);
  bed.box(0x3c2d23,8.55,.298,-9.93,12.8,.018,.52);
  const shrubs = [foliage(false,413),foliage(false,8701)];
  const parts = [plant(foliage(true,173),-8.35,-3.7,new THREE.Color(0x495e29))];
  for (let i = 0; i < 14; i++) {
    const x = 8.55+(i-6.5)*12.9/14, z = -9.955+.018*(hash(i,3)-.5);
    bed.spin(x,.3,z,[[.061,0,0],[.035,.34,0x64462f]],7);
    for (const s of [-1,1]) bed.spin(x+s*.064,.3,z+s*.04,[[.02,0,0],[.012,.34,0x79583d]],5);
    const tone = new THREE.Color(0x2f3d1c).lerp(new THREE.Color(0x55662a),hash(i,7));
    parts.push(plant(shrubs[i%2],x,z,tone,.39*(hash(i,1)-.5),.9+.146*hash(i,5),hash(i,2) < .5));
  }
  return as({skin:'leaves',rough:.94},parts).concat(bed.finish({rough:.91}));
}
let planted: Parts;

function dining(room: Batch, lamps: Batch, floor: Batch, parts: Parts) {
  const steel = 0xbfb8a9, wood = 0x884a2c;
  floor.box(0x985d44,.8,-.1,3.05,29.5,.3,12.36);
  floor.box(0x885239,8.55,-.1,-6.25,13.9,.3,6.24);
  room.box(0xbc9570,.8,2.96,3.05,29.5,.17,12.2);
  room.box(wood,-13.88,1.47,3,.04,2.85,12);
  // The lobby returns behind the hanging sign. Give the two doorways some depth and light.
  room.box(0x996140,5.3,1.47,-6.48,.12,2.85,5.85);
  room.box(0xcaa97e,3.55,2.92,-6.21,3.74,.11,6.2);
  room.box(0xba7f54,12.5,1.47,5.41,6.4,2.85,.14);
  for (const [x,z] of [[3,-4.8],[13.55,7.7]]) lamps.box(cream,x,2.84,z,.46,.08,.46);
  room.box(0xcf7334,.05,1.47,2.75,.15,2.85,8.7);
  for (const z of [-1.85,7.95]) for (const x of [-12.13,-9,-5.87]) {
    room.box(steel,x,.437,z,.095,.78,.095);
    room.box(wood,x,.79,z,1.05,.078,.81);
    room.box(cream,x,.832,z,1.02,.014,.8);
    for (const s of [-1,1]) {
      room.box(wood,x+s*.86,.22,z,.52,.38,.87);
      room.box(0xb64923,x+s*.86,.42,z,.55,.09,.89);
      room.box(0x8f321c,x+s*1.15,.68,z,.1,.83,.89);
    }
    room.box(trim,x,2.6,z,.023,.58,.023);
    room.spin(x,2.3,z,[[.23,-.09,0],[.17,.08,0xd76a26],[.04,.14,0xd18a51],[0,.14,wood]],10);
    lamps.spin(x,2.3,z,[[.22,-.091,0],[0,-.1,cream]],10);
    if (x === -9) parts.push(...burger(x-.27,.84,z),...fries(x+.15,.84,z-.15),...shake(x+.28,.84,z+.15));
  }
  room.box(wood,-3.39,.51,2.5,.67,.92,7.3);
  room.box(steel,-3.39,1,2.5,.81,.085,7.42);
  room.box(steel,-.3,.53,2.5,.56,.96,7.42);
  for (const z of [.1,2.3,4.5]) {
    room.box(trim,-3.4,1.16,z+.35,.32,.23,.39);
    room.box(0x42382e,-.07,2.08,z,.2,.82,1.96);
    room.box(cream,-.18,2.08,z,.04,.74,1.88);
    for (let j = 0; j < 5; j++) room.box(j ? wood : 0xe45b20,-.21,2.33-j*.12,z-.13,.027,j ? .031 : .088,1.36-j*.08);
    lamps.box(0xffebba,-2,2.84,z,.16,.09,1.91);
    parts.push(...bag(-3.51,1.044,z-.31),...shake(-3.59,1.044,z-.12));
  }
}

export function queenAnne(): THREE.Object3D {
  const wall = new Batch(), metal = new Batch(), zinc = new Batch(), panes = new Batch();
  const wood = new Batch(), bulbs = new Batch(), room = new Batch(), floor = new Batch(), parts: Parts = [];
  roof(wall,metal,zinc);
  windows(wall,metal,panes,parts);
  porch(wall,metal,panes,wood,bulbs,floor,parts);
  wall.box(clay,-8.35,-.32,-3.67,10.6,1.24,.74);
  parts.push(...(planted ??= hedges()));
  dining(room,bulbs,floor,parts);
  parts.push(...wall.finish({skin:'brick'}), ...zinc.finish({skin:'seams',metal:.42,rough:.44}),
    ...metal.finish({metal:.47,rough:.37}), ...wood.finish({day:.1,night:.48}), ...bulbs.finish({day:.82,night:4}),
    ...room.finish({day:.14,night:.76}), ...floor.finish({skin:'floor',day:.08,night:.39}));
  return group(solid(parts),glass([panes.geometry()]));
}
