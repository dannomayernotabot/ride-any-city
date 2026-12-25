import * as THREE from 'three';
import { clamp, hash, mix } from '../../shared/geo';
import type { P2, P3 } from '../kit';
import { lettering, tile } from './letters';
import { HIGH, MASTS, SIGN, SIGN_Z } from './plan';

const north: P2[] = [[-334,-57],[-317,-53.2],[-178.4,-31.1],[-166.3,-24.2],[102.8,-23],[104.9,-25.4],[292.3,-24.2]];
const south: P2[] = [[-334.9,27.3],[-176,28.5],[-168.7,24.9],[-168.3,23.7],[-56.1,24.5],[-55.3,23.7],[105.3,24.5],[108.5,28.5],[139.9,29.7],[230.8,30.9],[244.1,31.7],[267.4,31.7],[282.3,32.5],[287.1,38.1]];
const edge = (s: number, x: number) => {
  const p = s > 0 ? north : south;
  let i = 1; while (i < p.length - 1 && x > p[i][0]) i++;
  const [a, b] = p[i - 1], [c, d] = p[i];
  return mix(b, d, (x - a) / (c - a));
};
// s points out to the water. The sloping apron runs out a further half metre at the foot.
function face(s: number, x: number, y: number, out = 0): P3 {
  const rake = clamp(Math.min(x + 160, 105 - x) / 5, 0, 1);
  if (s < 0 && x > 282.3) {
    const t = (x-282.3)/4.8;
    return [x+0.29*t, y, edge(s,x)-0.22*(1-t)-out];
  }
  return [x, y, edge(s, x) + s * (0.22 + out + rake * (1.62 - y) * 0.5 / 2.82)];
}
const purple = 0x4b2e83, gold = 0xe0c040, white = 0xe6e4ea, red = 0xb8323c, steel = 0x939e9e, iron = 0x383731, pipe = 0x384f48;
// Write the normals as we go. Computing a whole fleet's normals at the end stalls the rider.
class Parts {
  private pos: Float32Array; private nor: Float32Array; private rgb: Float32Array; private uv?: Float32Array;
  private index: Uint16Array; private vertices = 0; private used = 0;
  private colour = new THREE.Color(); private u = new THREE.Vector3(); private v = new THREE.Vector3(); private axis = new THREE.Vector3();
  private bounds = new THREE.Box3(); private at = new THREE.Vector3();
  constructor(size: number, paint = false) {
    this.pos = new Float32Array(3*size); this.rgb = new Float32Array(3*size); this.nor = new Float32Array(3*size);
    this.index = new Uint16Array(6*size);
    if (paint) this.uv = new Float32Array(2*size);
  }
  private point(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    const i = 3*this.vertices++;
    this.pos[i] = x; this.pos[i+1] = y; this.pos[i+2] = z;
    this.bounds.expandByPoint(this.at.set(x,y,z));
    this.nor[i] = nx; this.nor[i+1] = ny; this.nor[i+2] = nz;
    this.colour.toArray(this.rgb,i);
  }
  private face(a: number, b: number, c: number, d: number) {
    const i = this.used, p = this.index;
    p[i] = a; p[i+1] = b; p[i+2] = c; p[i+3] = a; p[i+4] = c; p[i+5] = d; this.used += 6;
  }
  quad(k: number, a: P3, b: P3, c: P3, d: P3, u = 0, v = 0, r = 1, t = 1) {
    const i = this.vertices;
    this.u.fromArray(b).sub(this.axis.fromArray(d)); this.v.fromArray(c).sub(this.axis.fromArray(a));
    const n = this.axis.crossVectors(this.u,this.v).normalize();
    this.colour.setHex(k);
    for (const q of [a,b,c,d]) this.point(q[0],q[1],q[2],n.x,n.y,n.z);
    this.uv?.set([u,v,r,v,r,t,u,t],2*i);
    this.face(i,i+1,i+2,i+3);
  }
  box(k: number, x: number, y: number, z: number, w: number, h: number, deep: number) {
    const a = x-w/2, b = x+w/2, l = z-deep/2, r = z+deep/2, t = y+h/2, f = y-h/2;
    this.quad(k,[a,t,r],[b,t,r],[b,t,l],[a,t,l]); this.quad(k,[a,f,l],[b,f,l],[b,f,r],[a,f,r]);
    for (const s of [1,-1]) {
      const u = s > 0 ? b : a, v = s > 0 ? r : l;
      this.quad(k,[2*x-u,f,v],[u,f,v],[u,t,v],[2*x-u,t,v]);
      this.quad(k,[u,f,v],[u,f,2*z-v],[u,t,2*z-v],[u,t,v]);
    }
  }
  tube(k: number, line: P3[], radii: number[], n: number) {
    const { axis, u, v } = this;
    this.colour.setHex(k);
    for (let j = 0; j < line.length; j++) {
      const [x,y,z] = line[j], base = this.vertices, r = radii[j];
      axis.fromArray(line[Math.min(j+1,line.length-1)]).sub(v.fromArray(line[Math.max(0,j-1)])).normalize();
      if (!j) { if (Math.abs(axis.y) < 0.9) u.set(0,1,0); else u.set(1,0,0); }
      v.crossVectors(axis,u).normalize(); u.crossVectors(v,axis);
      for (let i = 0; i < n; i++) {
        const a = 2*Math.PI*i/n, s = Math.sin(a), c = Math.cos(a);
        const dx = u.x*c+v.x*s, dy = u.y*c+v.y*s, dz = u.z*c+v.z*s;
        this.point(x+r*dx,y+r*dy,z+r*dz,dx,dy,dz);
        const l = base+i, b = base+(i+1)%n;
        if (j) this.face(l-n,b-n,b,l);
      }
    }
  }
  mesh(material: THREE.Material) {
    if (3*this.vertices > this.pos.length || this.used > this.index.length) throw new Error('Cut mesh overflow');
    const g = new THREE.BufferGeometry(), attribute = (key: string, a: Float32Array, size = 3) => g.setAttribute(key,new THREE.BufferAttribute(a.subarray(0,size*this.vertices),size));
    attribute('position',this.pos); attribute('normal',this.nor); attribute('color',this.rgb);
    if (this.uv) attribute('uv',this.uv,2);
    g.setIndex(new THREE.BufferAttribute(this.index.subarray(0,this.used),1));
    g.boundingBox = this.bounds; g.boundingSphere = this.bounds.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(g,material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  bar(k: number, a: P3, b: P3, r: number, n = 5) { this.tube(k, [a,b], [r,r], n); }
  post(k: number, x: number, z: number, a: number, b: number, r: number, n = 5) { this.bar(k, [x,a,z], [x,b,z], r, n); }
}
function picture(p: Parts, i: number, a: P3, b: P3, c: P3, d: P3, start = 0, end = 1) {
  const t = tile(i);
  p.quad(0xffffff, a,b,c,d, (t.x + t.w * start) / 2048, 1 - (t.y + t.h) / 1024, (t.x + t.w * end) / 2048, 1 - t.y / 1024);
}

// Exact limits of the new paint. The older classes still show in patches in between.
type Field = [number, number, number];
function fields(s: number) {
  const list: Field[] = [[-324,-308,3],[177,191,2]];
  const classes = [12,9,14,7,15,6,13,10,5,19,8,21,20];
  const fill = (a: number, b: number, n: number) => {
    const step = (b - a) / n;
    for (let j = 0; j < n; j++) {
      const x = a + j * step, id = classes[(j + (s > 0 ? 0 : 5) + n) % classes.length];
      const w = Math.min(step - 0.18, (id === 10 || id === 20 ? 10 : 19) - 4 * hash(x, s));
      list.push([x + (step - w) / 2, x + (step + w) / 2, id]);
    }
  };
  fill(-308,-155,9); fill(-155,s > 0 ? 60 : 48,12); fill(84,177,6);
  if (s > 0) list.push([63,80,7],[191,199,12],[199,208,8],[208,217,6],[217,224.6,14],[225,265,0],[265,282,16],[282,289,11]);
  else list.push([48,84,1],[191,209,14],[209,224,21],[224,248,4],[248,266,12],[266,282,15]);
  return list;
}

function* bank(p: Parts, s: number, lo: number, hi: number) {
  const to = Math.min(hi, s > 0 ? 292 : 287.1);
  const breaks = [...(s > 0 ? north : south).map(([x]) => x), -160,-159,-158,-157,-156,-155,100,101,102,103,104,105].sort((a,b) => a-b);
  const pieces = (a: number, b: number) => [a, ...breaks.filter(x => x > a + 0.001 && x < b - 0.001), b];
  function pour(a: P3, b: P3, c: P3, d: P3, shade: number) {
    const u = hash(Math.round(a[0] * 10), s) * 0.48;
    p.quad(shade, a,b,c,d, u,0.005,u + Math.min(0.51, Math.hypot(a[0]-b[0],a[2]-b[2]) / 20),0.182);
    const back = ([x,,z]: P3, offset: number): P3 => {
      if (z > 38) {
        const turn = z < 41 ? 0 : z < 45 ? 0.62 : 0.42;
        return [x + offset*Math.cos(turn),1.66,z - offset*Math.sin(turn)];
      }
      return [x,1.66,z + offset*s];
    };
    const l = back(d,0.015), r = back(c,0.015);
    p.quad(0xdad8d1, d,c,r,l, u,0.15,u+0.4,0.16);
    p.quad(0xfffdf9, l,r,back(c,-0.335),back(d,-0.335), u,0.13,u+0.4,0.16);
  }
  const joints = Array.from({ length: 61 }, (_, i) => -334 + 573 * i / 60).concat([249.3,259.7,270,280,290,300]);
  for (let j = 1; j < joints.length; j++) {
    const a = Math.max(lo,joints[j-1]), b = Math.min(to,joints[j]);
    if (a >= b) continue;
    const xs = pieces(a,b), shade = [0xfffdfb,0xf1f0e9,0xebe9e8,0xf6f7f5][Math.floor(hash(j,s)*4)];
    for (let k = 1; k < xs.length; k++) {
      const l = xs[s > 0 ? k-1 : k], r = xs[s > 0 ? k : k-1];
      pour(face(s,l,-1.2),face(s,r,-1.2),face(s,r,1.62),face(s,l,1.62),shade);
    }
    if (b === joints[j]) {
      const l = b - 0.019*s, r = b + 0.019*s;
      p.quad(0x635c55,face(s,l,0,0.045),face(s,r,0,0.045),face(s,r,1.62,0.045),face(s,l,1.62,0.045),0.2,0.1,0.202,0.18);
      p.quad(0x827b73,face(s,l,1.68,0.016),face(s,r,1.68,0.016),face(s,r,1.68,-0.335),face(s,l,1.68,-0.335),0.2,0.1,0.202,0.18);
    }
    if (j % 3 === 0) yield;
  }
  if (s < 0 && hi === 292) {
    // The shore doubles back round the foot of the viewpoint.
    let [x,,z] = face(s,287.1,1.62);
    for (const [u,v] of [[285.42,40.1],[288.05,42.44],[291.3,46.89],[292,48.64]]) {
      pour([u,-1.2,v],[x,-1.2,z],[x,1.62,z],[u,1.62,v],0xf7f4ef);
      x = u; z = v;
    }
    for (const [u,v] of [[287.28,38.23],[290,45.11]]) {
      p.quad(0x635c55,[u+0.04,0,v+0.027],[u+0.04,0,v-0.027],[u+0.04,1.62,v-0.027],[u+0.04,1.62,v+0.027],0.2,0.1,0.202,0.18);
    }
  }
  yield;
  for (const [a,b,id] of fields(s)) {
    if (a >= to || b <= lo) continue;
    const xs = pieces(Math.max(lo,a),Math.min(b,to));
    // Looking north, screen right is +x. Looking south it is -x. Split at every bend without restarting u.
    if (s < 0) xs.reverse();
    const u = (x: number) => s > 0 ? (x-a)/(b-a) : (b-x)/(b-a);
    for (let j = 1; j < xs.length; j++) {
      const l = xs[j-1], r = xs[j];
      picture(p,id,face(s,l,0.24,0.022),face(s,r,0.24,0.022),face(s,r,1.62,0.022),face(s,l,1.62,0.022),u(l),u(r));
    }
  }
  yield;
}

function* fittings(p: Parts, s: number) {
  // The near tile already has quay rails on the other spans (rims in shots/ground.json).
  const runs = s > 0 ? [[-28.25,-18.5],[-14.7,-10],[10,13.1]] : [[-155,-122.15],[-115.45,-56.1],[-56.1,-55.3],[-27.3,-10],[10,18.5],[22.5,70.3],[272.35,282.3],[282.3,284.69]];
  const spans = runs.map(([a,b]): [P2,P2] => [[a,edge(s,a) + s*0.16],[b,edge(s,b) + s*0.16]]);
  // A plaza meets the water at the south-east corner, so the game leaves a gap there.
  if (s < 0) spans.push([[287,38.2],[285.05,40.1]]);
  for (const [a,b] of spans) {
    const at = (t: number, y: number): P3 => [mix(a[0],b[0],t),y,mix(a[1],b[1],t)], n = Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/2.4));
    for (let j = 0; j <= n; j++) {
      p.bar(pipe,at(j/n,1.62),at(j/n,2.68),0.036,6);
    }
    for (const y of [2.18,2.68]) p.bar(pipe,at(0,y),at(1,y),0.03,6);
    yield;
  }
  for (let j = 0; j < 77; j++) {
    const x = 109 + j * 2.27 + hash(j,s) * 0.47, z = edge(s,x) + s*0.31, top = 0.12 + hash(j,91)*0.16;
    p.tube(j%3 ? 0x39312c : 0x514338,[[x,-0.61,z],[x,top,z],[x,top+0.009,z]],[0.195,0.17,0.001],5);
    if (j % 12 === 0) yield;
  }
  for (const x of [-281,-174,-46,51,146,214,269]) {
    const points: P3[] = [];
    for (let j = 0; j <= 10; j++) {
      const a = j * Math.PI / 5;
      points.push(face(s,x + 0.116*Math.sin(a),1.18 + 0.13*Math.cos(a),0.12 - 0.046*Math.cos(a)));
    }
    p.tube(iron,points,points.map(() => 0.021),5);
    p.bar(0x79462d,face(s,x,1.31),face(s,x,1.31,0.115),0.036);
    yield;
  }
  for (const x of s > 0 ? [-233,-68,127] : [-193,58,222]) {
    for (const k of [-1,1]) {
      const a = x + k*0.235;
      p.tube(steel,[face(s,a,-0.6,0.24),face(s,a,1.5,0.24),face(s,a,1.78,0.18),face(s,a,1.79,-0.05),face(s,a,1.6,-0.11)],[0.032,0.032,0.032,0.032,0.032],6);
    }
    for (let j = -1; j <= 5; j++) p.bar(steel,face(s,x-0.235,j*0.29,0.24),face(s,x+0.235,j*0.29,0.24),0.024);
    yield;
  }
}

function* bunting(p: Parts, s: number) {
  // None on the south bank from 200 to 268: from the path it would hang across BOYS IN THE BOAT.
  for (const [start,end] of [[-300,-180],[s < 0 ? 268 : 200,290]]) {
    const n = Math.ceil((end-start)/11);
    const poles: P2[] = [];
    for (let j = 0; j <= n; j++) {
      const x = mix(start,end,j/n);
      if (s < 0 && x === 290) poles.push([287.23,38.1],[290,45.35]);
      else poles.push([x,edge(s,x) + s*0.11]);
    }
    for (let j = 0; j < poles.length; j++) {
      const [x,z] = poles[j];
      p.post(steel,x,z,1.61,5.03,0.035);
      if (!j) continue;
      const [a,b] = poles[j-1], sag = 0.4 + 0.24*hash(x,s);
      const height = (u: number) => 4.97 - 4*sag*u*(1-u);
      const at = (u: number): P3 => {
        const k = Math.floor(5*u);
        return [mix(a,x,u),mix(height(k/5),height((k+1)/5),5*u-k),mix(b,z,u)];
      };
      for (let k = 0; k < 5; k++) p.bar(iron,at(k/5),at((k+1)/5),0.009,3);
      for (let k = 0; k < 14; k++) {
        const u = (k+0.5)/14, [r,y,t] = at(u), d = 0.06 + hash(j,k,s)*0.13;
        p.quad([purple,gold,white][(j+k)%3],at(u-0.02),at(u+0.02),[r+0.09,y-0.42,t+d],[r+0.053,y-0.42,t+d]);
      }
      yield;
    }
  }
}
function tent(p: Parts, x: number, z: number) {
  const cloth = 0xf6f4ef, wood = 0xb89770;
  for (let j = 0; j < 3; j++) {
    const u = x + (j-1)*2.23;
    p.box(wood,u,2.34,z,1.86,0.064,0.61);
    for (const s of [-1,1]) {
      const a = u + s*0.64;
      for (const t of [-1,1]) p.bar(iron,[a,1.6,z+t*0.265],[a,2.32,z-t*0.245],0.024);
      p.bar(steel,[a-0.34*s,2.32,z],[a,1.97,z],0.017);
    }
    p.box(j === 1 ? purple : 0x506780,u+0.49,2.52,z,0.46,0.31,0.32);
    p.box(cloth,u+0.49,2.702,z,0.48,0.055,0.34);
    for (let k = 0; k < 4; k++) p.tube(white,[[u-0.6+k*0.135,2.37,z],[u-0.6+k*0.135,2.5,z]],[0.037,0.05],6);
  }
  const rim: P3[] = [];
  for (const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
    const u = x + 3.43*a, v = z + b*(x > 0 ? 0.265 : 1.12);
    p.post(steel,u,v,1.6,3.94,0.042);
    const corner: P3 = [x+3.56*a,4.08,z+b*1.33];
    rim.push(corner);
    p.bar(steel,[u,3.68,v],corner,0.035);
    p.bar(steel,[u,3.31,v],[u-0.56*a,4.1,v],0.027);
  }
  for (let j = 0; j < 4; j++) {
    const a = rim[j], b = rim[(j+1)%4];
    p.quad(purple,a,b,[b[0],3.87,b[2]],[a[0],3.87,a[2]]);
    p.quad(cloth,a,b,[mix(x,b[0],0.59),4.96,mix(z,b[2],0.02)],[mix(x,a[0],0.59),4.96,mix(z,a[2],0.02)]);
  }
  p.box(cloth,x,4.951,z,4.23,0.045,0.066);
}

function finish(p: Parts, paint: Parts) {
  for (const s of [-1,1]) for (let j = 0; j < 8; j++) p.post(j%2 ? white : red,-316,edge(s,-316)+s*0.14,1.64+j*0.43,2.07+j*0.43,0.054,8);
  p.post(iron,-316,31.9,1.58,5.53,0.051,6);
  p.post(white,-316,edge(-1,-316)-0.14,5.08,5.53,0.054,8);
  // Two faces, readable coming from either end of the walk.
  for (const s of [-1,1]) {
    const x = -316 + 0.02*s, a = s > 0 ? 31.9 : 27.3, b = 59.2-a;
    picture(paint,17,[x,4.51,a],[x,4.51,b],[x,5.45,b],[x,5.45,a]);
  }
  const x = -316, z = -58;
  for (const s of [-1,1]) {
    for (const t of [-1,1]) p.post(steel,x+s*1.29,z+t,1.6,6.22,0.052);
    for (const y of [3.33,5.09,5.62,6.18]) {
      p.bar(steel,[x-1.29,y,z+s],[x+1.29,y,z+s],0.038);
      p.bar(steel,[x+s*1.29,y,z-1],[x+s*1.29,y,z+1],0.038);
    }
    for (const t of [-1,1]) {
      p.bar(steel,[x-1.29*t,1.65,z+s],[x+1.29*t,5.09,z+s],0.033);
      p.bar(steel,[x+s*1.29,1.65,z-t],[x+s*1.29,5.09,z+t],0.033);
    }
  }
  p.box(0x826249,x,5.1,z,2.72,0.115,2.13);
  for (let j = 0; j < 11; j++) p.bar(steel,[x-1.29,1.85+j*0.3,z-1],[x-0.77,1.85+j*0.3,z-1],0.023);
  p.post(steel,x-0.77,z-1,1.6,5.11,0.032);
  p.post(white,x+1.29,z-1,5.1,8.31,0.038);
  for (let j = 0; j < 5; j++) {
    const point = (i: number, y: number): P3 => [x+1.29+0.32*i,y-0.037*i,z-1+0.1*Math.sin(i*1.7)];
    p.quad(j === 4 ? gold : purple,point(j,8.27),point(j+1,8.27),point(j+1,7.39),point(j,7.39));
  }
}

function buoy(p: Parts, paint: Parts) {
  const green = 0x176449;
  p.tube(green,[[480,-0.39,-23],[480,0.11,-23],[480,0.45,-23],[480,0.56,-23]],[0.74,0.89,0.85,0.51],14);
  p.post(green,480,-23,0.55,1.57,0.51,14);
  p.tube(green,[[480,1.57,-23],[480,1.62,-23]],[0.51,0.033],14);
  for (const s of [-1,1]) {
    const z = -23 + 0.535*s;
    picture(paint,18,[480-s*0.39,0.71,z],[480+s*0.39,0.71,z],[480+s*0.39,1.39,z],[480-s*0.39,1.39,z]);
    p.bar(green,[480+0.34*s,1.6,-23],[480+0.15*s,2.39,-23],0.049);
  }
  p.post(green,480,-23,2.35,2.44,0.24,9);
  p.post(0x93d997,480,-23,2.44,2.68,0.106,8);
}

const cream = 0xeeeae0, navy = 0x243e58, teak = 0xa16539, chrome = 0xb8c2c4;
type Boat = 'sail' | 'cruiser' | 'tug' | 'launch';
// Bow points towards the course. Lengths below run from -1 at the transom to +1 at the stem.
function* moored(p: Parts, glass: Parts, kind: Boat, x: number, length: number, colour: number) {
  const tug = kind === 'tug', sail = kind === 'sail', wood = kind === 'launch', small = x < 400;
  const L = length/2, W = length*(sail ? 0.15 : tug ? 0.204 : 0.18), H = tug ? 1.36 : wood ? 0.69 : sail ? 0.87 : 1.08;
  const dir = small ? -1 : 1, z = small ? 28 + L : -45.92 - L;
  const at = (a: number, y: number, t: number): P3 => [x+a*W,y,z+dir*t*L];
  const stations = [-1,-0.96,-0.78,-0.55,-0.31,-0.08,0.15,0.36,0.55,0.72,0.86,0.95,1];
  const widths = [sail ? 0.45 : 0.7,sail ? 0.55 : 0.87,0.91,0.966,0.99,1,0.984,0.913,0.797,0.62,0.378,0.16,0.018];
  const deck = (t: number) => H + (t < 0 ? 0.073 : 0.245)*t*t;
  const rim = (i: number, s: number, y = 0, k = 1) => at(s*widths[i]*k,deck(stations[i])+y,stations[i]);
  const coat = tug ? 0x2c3842 : wood ? 0x884724 : sail ? colour : cream;
  const profile = (i: number, s: number) => {
    const t = stations[i], w = widths[i]*s;
    return [at(w*0.58,-0.51,t*0.87),at(w*0.83,0.075,t*0.94),at(w*0.87,0.162,t*0.947),
      rim(i,s,-0.21,0.986),rim(i,s,-0.135),rim(i,s,-0.078,1.018),rim(i,s)];
  };
  const bands = [0x4c322b,wood ? gold : red,coat,sail ? cream : colour,tug ? iron : navy,wood ? 0xc18a4f : cream];
  for (const s of [-1,1]) {
    let prev = profile(0,s);
    for (let i = 1; i < stations.length; i++) {
      const row = profile(i,s);
      for (let j = 0; j < bands.length; j++) p.quad(bands[j],prev[j],row[j],row[j+1],prev[j+1]);
      prev = row;
      if (s === 1) p.quad(tug ? 0x626862 : wood ? 0xbc854c : 0xd2c7b1,rim(i-1,-1),rim(i-1,1),rim(i,1),rim(i,-1));
    }
    const end = s === 1 ? 12 : 0, a = profile(end,-1), b = profile(end,1);
    for (let j = 0; j < bands.length; j++) p.quad(bands[j],a[j],b[j],b[j+1],a[j+1]);
  }
  yield;
  const rail = wood ? 0.36 : 0.61;
  for (const s of [-1,1]) {
    for (let i = 0; i <= 12; i++) {
      p.bar(chrome,rim(i,s,-0.012),rim(i,s,rail),0.021,4);
      if (i) for (const dy of [rail,rail/2]) p.bar(dy === rail && wood ? teak : chrome,rim(i-1,s,dy),rim(i,s,dy),dy === rail ? 0.024 : 0.012,4);
    }
    for (const i of [3,5,7]) {
      const [a,y,b] = rim(i,s), u = a+s*0.147;
      p.bar(0xd2c6a8,rim(i,s,rail),[u,y-0.1,b],0.015,4);
      p.tube(tug ? iron : i === 5 ? navy : cream,[[u,y-0.05,b],[u,y-0.16,b],[u,y-0.57,b],[u,y-0.68,b]],[0.031,0.126,0.13,0.028],7);
    }
    p.bar(chrome,rim(s > 0 ? 12 : 0,1,rail),rim(s > 0 ? 12 : 0,-1,rail),0.023);
    const cleat = rim(10,s,0.04,0.79);
    p.bar(iron,rim(10,s,-0.015,0.79),cleat,0.05);
    p.bar(chrome,[cleat[0],cleat[1],cleat[2]-0.134],[cleat[0],cleat[1],cleat[2]+0.134],0.026);
    p.bar(cream,cleat,[x+s*1.74,0.145,small ? 26.9 : -45],0.026,4);
    yield;
  }
  // A low coachroof on the sailing boats, a glazed pilothouse on the tug.
  const cabin = (back: number, front: number, wide: number, bottom: number, height: number, paint: number) => {
    const mid = z + dir*L*(back+front)/2, deep = L*(front-back), roof = bottom + height;
    p.box(paint,x,bottom+height*0.5,mid,2*wide*W,height,deep);
    p.box(cream,x,roof+0.053,mid,2*wide*W+0.175,0.106,deep+0.25);
    p.box(wood ? teak : colour,x,roof+0.129,mid,2*wide*W+0.194,0.046,deep+0.27);
    const high = roof-0.09, low = roof-height*0.59;
    for (const s of [-1,1]) {
      const side = (y: number, t: number) => at(s*(wide+0.025/W),y,t);
      for (let i = 0; i < 4; i++) {
        const a = mix(back,front,(i+0.1)/4), b = mix(back,front,(i+0.94)/4);
        glass.quad(0x355164,side(low,a),side(low,b),side(high,b-0.024),side(high,a));
      }
      const screen = (a: number, y: number) => at(a*wide,y,s > 0 ? front+0.026/L : back-0.026/L);
      for (let i = -1; i <= 1; i++) glass.quad(0x455d67,screen(i*0.63-0.28,low),screen(i*0.63+0.28,low),screen(i*0.63+0.28,high),screen(i*0.63-0.28,high));
    }
    return roof+0.152;
  };
  let roof = cabin(-0.41,0.44,0.66,H-0.07,wood ? 0.83 : sail ? 0.65 : 1.25,wood ? teak : cream);
  if (tug || kind === 'cruiser' && !small) roof = cabin(-0.19,0.38,0.53,roof,tug ? 1.53 : 0.87,tug ? 0xd49843 : cream);
  const mz = z+dir*L*0.1, top = roof + (sail ? length*1.05 : tug ? 2.73 : wood ? 1.94 : 2.51);
  p.tube(wood ? teak : chrome,[[x,roof,mz],[x,top,mz]],[sail ? 0.097 : 0.072,0.045],7);
  if (sail) {
    const a: P3 = [x,roof+0.48,mz], b = at(0,roof+0.44,-0.78);
    p.bar(navy,a,b,0.157,8);
    p.bar(chrome,[x-0.77,top-3.51,mz],[x+0.77,top-3.51,mz],0.036);
    for (const s of [-1,1]) p.bar(steel,rim(5,s),[x,top,mz],0.014,3);
  } else if (tug) {
    p.post(iron,x,z-0.32*L,H+1.36,roof+0.65,0.412,11);
    p.post(red,x,z-0.32*L,roof+0.65,roof+0.98,0.426,11);
    p.post(iron,x,z-0.32*L,roof+0.98,roof+1.16,0.456,11);
  } else {
    p.bar(chrome,[x-0.56,roof+0.53,mz],[x+0.56,roof+0.53,mz],0.036);
    p.post(cream,x+0.4,mz,roof+0.53,roof+0.8,0.141,8);
  }
  yield;
  for (const s of [-1,1]) {
    const t = s > 0 ? 1 : -1, y = deck(t)+rail;
    const point = (f: number): P3 => at(0,mix(y,top,f),mix(t,0.1,f));
    p.bar(steel,point(0),point(1),0.015,3);
    const count = sail ? 15 : 8;
    for (let j = 0; j < count; j++) {
      const a = point((j+0.23)/count), b = point((j+0.77)/count), fly = 0.31+hash(x,j)*0.18;
      const k = [red,white,gold,0x3a5fa8,0x6fc3c4,0xd08a3a][Math.floor(hash(x,j,s)*6)];
      p.quad(k,a,b,[x+fly,b[1]-0.14,b[2]+0.08],[x+fly,a[1]-0.14,a[2]+0.08]);
    }
  }
  // Aft bench, seat cushions, ice chest and a life ring lashed to the rail.
  const seat = z-dir*L*0.79;
  p.box(teak,x,H+0.22,seat,1.31*W,0.43,0.53);
  for (const s of [-1,1]) p.box(cream,x+s*0.325*W,H+0.5,seat,0.628*W,0.113,0.55);
  p.box(0x3a7387,x-W*0.49,H+0.22,z-dir*L*0.56,0.46,0.41,0.47);
  p.box(cream,x-W*0.49,H+0.456,z-dir*L*0.56,0.48,0.07,0.49);
  for (const s of [-1,1]) {
    const u = x-W*0.49+s*0.1, v = z-dir*L*0.56;
    p.tube(s > 0 ? gold : red,[[u,H+0.49,v],[u,H+0.62,v],[u,H+0.64,v],[u,H+0.645,v]],[0.039,0.039,0.032,0.002],6);
    p.bar(cream,[x+s*0.16,H+0.53,z-dir*(L+0.078)],[x+s*0.16,H+0.073+rail,z-dir*L],0.02,4);
  }
  const ring: P3[] = [];
  for (let j = 0; j <= 14; j++) {
    const a = j*Math.PI/7;
    ring.push([x+0.248*Math.cos(a),H+0.34+0.248*Math.sin(a),z-dir*(L+0.078)]);
  }
  p.tube(0xe07136,ring,ring.map(() => 0.067),6);
}

function* flotilla(p: Parts, glass: Parts) {
  for (let j = 0; j < 18; j++) {
    const x = 520+j*10;
    p.bar(j%2 ? 0x674932 : 0x76543c,[x,-0.03,-45],[x+10,-0.03,-45],0.218,8);
    p.bar(iron,[x,-0.03,-45],[x+0.21,-0.03,-45],0.24,8);
  }
  yield;
  const boats: [Boat,number,number,number][] = [
    ['sail',524,11.7,cream],['cruiser',543,14.1,navy],['launch',567,8.3,0x9f5531],['sail',582,13.3,navy],['tug',610,14.8,red],
    ['cruiser',639,16,0x558078],['sail',656,10.4,0xd9d8c6],['cruiser',681,12.2,0x93362e],['sail',697,12.5,0x365b71],
  ];
  for (const boat of boats) yield* moored(p,glass,...boat);
}

/** What lights the races in the evening, and the words on the wall. The light itself comes from the map of lamps, see lightCut in src/worker/cut.ts. */
function floodlights(p: Parts, heads: Parts) {
  for (const x of SIGN) {
    const z = SIGN_Z, back = edge(1,x)-0.2;
    p.tube(iron,[[x,1.5,back],[x,2.45,back],[x,2.72,back+0.5],[x,2.72,z-0.25],[x,2.62,z]],[0.03,0.03,0.025,0.025,0.025],4);
    p.tube(iron,[[x,2.66,z],[x,2.55,z-0.02],[x,2.44,z-0.1]],[0.05,0.1,0.17],7);
    heads.quad(0xfff4dc,[x-0.11,2.45,z-0.2],[x+0.11,2.45,z-0.2],[x+0.11,2.47,z+0.02],[x-0.11,2.47,z+0.02]);
  }
  for (const [x,z,way] of MASTS) {
    p.post(iron,x,z,1.3,1.6+HIGH,0.075,6); p.bar(iron,[x-0.9,1.55+HIGH,z],[x+0.9,1.55+HIGH,z],0.045);
    for (const s of [-0.62,0.62]) {
      const y = 1.6+HIGH, v = z-0.2*way, l = x+s-0.27, r = x+s+0.27;
      p.box(iron,x+s,y,z-0.07*way,0.6,0.42,0.12);
      heads.quad(0xfff4dc,[l,y-0.2,v-0.09*way],[r,y-0.2,v-0.09*way],[r,y+0.17,v],[l,y+0.17,v]);
    }
  }
}

export function* walls(): Generator<unknown, THREE.Group> {
  const root = new THREE.Group(), paint = yield* lettering();
  yield;
  const hardware = new Parts(6200), day = new Parts(8200), heads = new Parts(210), fleet = new Parts(27500), glass = new Parts(1300);
  const finishMesh = (p: Parts, name: string, mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: 0.69 })) => {
    const mesh = p.mesh(mat); mesh.name = name; root.add(mesh);
  };
  for (const [a,b] of [[-334,-155],[-155,105],[105,292]]) {
    const wall = new Parts(1900,true);
    for (const s of [-1,1]) yield* bank(wall,s,a,b);
    if (a === -334) finish(day,wall);
    yield;
    finishMesh(wall,'Cut '+a,paint);
    yield;
  }
  for (const s of [-1,1]) { yield* fittings(hardware,s); yield* bunting(day,s); }
  finishMesh(hardware,'Quay fittings'); yield;
  tent(day,-120,29.86); yield;
  tent(day,150,34.08); floodlights(day,heads); yield;
  finishMesh(day,'Race day'); yield;
  finishMesh(heads,'Floodlights',new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: 0.4, emissive: 0xffedcc, emissiveIntensity: 0 }));
  const number = new Parts(8,true);
  buoy(fleet,number); finishMesh(number,'Channel mark 15',paint); yield;
  for (const x of [303,315,327]) {
    fleet.bar(teak,[x-2.3,0,26.9],[x+2.3,0,26.9],0.174,7);
    yield* moored(fleet,glass,x === 315 ? 'cruiser' : 'launch',x,x === 315 ? 8.5 : x === 303 ? 6.8 : 7.6,x === 327 ? navy : red);
  }
  yield* flotilla(fleet,glass);
  finishMesh(fleet,'Moored boats and boom'); yield;
  finishMesh(glass,'Cabin windows',new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: 0.15, metalness: 0.37 }));
  return root;
}
