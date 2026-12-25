import * as THREE from 'three';
import type { P3 } from '../kit';

export const silver = 0xaeb3b5, dark = 0x262d2f, yellow = 0xe9b535, grey = 0xa39d8f;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Most of the little pieces are plates, from the webs of the arches to the wires in the fences.
export class Plates {
  private pos: Float32Array; private rgb: Float32Array; private normals: Float32Array;
  private count = 0; private shade = -1;
  constructor(faces = 128) {
    this.pos = new Float32Array(faces*18); this.rgb = new Float32Array(faces*18);
    this.normals = new Float32Array(faces*18);
  }
  private colour = new THREE.Color();
  face(c: number, a: P3, b: P3, d: P3, e: P3, top = c) {
    const offset = this.count*18;
    if (offset>=this.pos.length) throw new RangeError('Too many plates');
    this.count++;
    this.pos.set(a,offset); this.pos.set(b,offset+3); this.pos.set(d,offset+6);
    this.pos.set(a,offset+9); this.pos.set(d,offset+12); this.pos.set(e,offset+15);
    const x = d[0]-a[0], y = d[1]-a[1], z = d[2]-a[2], u = e[0]-b[0], v = e[1]-b[1], w = e[2]-b[2];
    const i = y*w-z*v, j = z*u-x*w, l = x*v-y*u, f = 1/(Math.sqrt(i*i+j*j+l*l)||1);
    for (let t=0;t<6;t++) {
      const o = offset+t*3, tint = t<2 || t===3?c:top;
      this.normals[o]=i*f; this.normals[o+1]=j*f; this.normals[o+2]=l*f;
      if (this.shade!==tint) this.colour.setHex(this.shade=tint);
      this.colour.toArray(this.rgb,o);
    }
  }
  flat(c: number, x: number, z: number, u: number, v: number, y: number) {
    this.face(c,[x,y,z],[x,y,v],[u,y,v],[u,y,z]);
  }
  block(c: number, x: number, y: number, z: number, u: number, h: number, v: number) {
    this.flat(c,x,z,u,v,h); this.flat(c,u,z,x,v,y);
    this.face(c,[x,y,z],[x,y,v],[x,h,v],[x,h,z]); this.face(c,[u,y,v],[u,y,z],[u,h,z],[u,h,v]);
    this.face(c,[u,y,z],[x,y,z],[x,h,z],[u,h,z]); this.face(c,[x,y,v],[u,y,v],[u,h,v],[x,h,v]);
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.block(c,x-w/2,y-h/2,z-d/2,x+w/2,y+h/2,z+d/2);
  }
  // Open ends meet another piece of metal.
  pipe(c: number, a: P3, b: P3, r: number, s = r, n = 5) {
    const x = b[0]-a[0], y = b[1]-a[1], z = b[2]-a[2], d = Math.hypot(x,z), l = Math.hypot(x,y,z);
    const u = d ? z/d : 1, v = d ? -x/d : 0;
    const point = (p: P3, size: number, t: number): P3 => {
      const j = size*Math.cos(t), k = size*Math.sin(t)/l;
      return [p[0]+j*u+k*y*v,p[1]+k*d,p[2]+j*v-k*y*u];
    };
    let p = point(a,r,0), q = point(b,s,0);
    for (let i=1; i<=n; i++) {
      const t = i*2*Math.PI/n, m = point(a,r,t), o = point(b,s,t);
      this.face(c,p,m,o,q); p=m; q=o;
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.subarray(0,this.count*18),3));
    g.setAttribute('color', new THREE.BufferAttribute(this.rgb.subarray(0,this.count*18),3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.normals.subarray(0,this.count*18),3));
    return g;
  }
}

export class Structure {
  stone = new Plates(4500); steel = new Plates(6200); fine = new Plates(6800); glow = new Plates(1600); lamps = new Plates();
  rail(x: number, z: number, u: number, v: number, y: number, h = y, c = silver) {
    const d = Math.hypot(u-x,v-z), count = Math.ceil(d/2);
    const p = (s: number, b: number): P3 => [mix(x,u,s/d),mix(y,h,s/d)+b,mix(z,v,s/d)];
    for (let i=0; i<=count; i++) {
      const s = d*i/count;
      this.steel.pipe(c,p(s,0),p(s,1.1),.032);
      this.fine.box(0x858986,...p(s,.035),.12,.075,.12);
      this.fine.box(c,...p(s,.86),.081,.078,.081);
    }
    for (const k of [.13,.86,1.1]) this.steel.pipe(c,p(0,k),p(d,k),k===1.1?.036:.022);
  }
  *fence(x: number, z: number, u: number, v: number, y: number, h = y) {
    this.rail(x,z,u,v,y,h); yield;
    const d = Math.hypot(u-x,v-z);
    const p = (s: number, b: number): P3 => [mix(x,u,s/d),mix(y,h,s/d)+b,mix(z,v,s/d)];
    let pieces = 0;
    for (const dir of [-1,1]) for (let s=-.73; s<d; s+=.15) {
      const a = Math.max(0,-s), b = Math.min(.73,d-s), f = (t: number, w: number) => p(s+t,.495+dir*(t-.365)+w);
      this.fine.face(0x969d9e,f(a,-.005),f(b,-.005),f(b,.005),f(a,.005));
      if (++pieces%180===0) yield;
    }
  }
}

// A small single-stroke alphabet for the enamel boards.
const letters: Record<string,string> = {
  A:'k52 29o ae', C:'415flo', D:'k039jnk', E:'40ko ac', F:'40k ac', H:'0k 4o ae', I:'04 2m ko',
  K:'0k 4ao', L:'0ko', M:'k0c4o', N:'k0o4', O:'139jnlf51', P:'k039da', R:'k039da co', S:'415adjnk',
  T:'04 2m', U:'0flnj4', W:'0kco4', Y:'0c4 cm',
};
export function words(p: Plates, label: string, x: number, y: number, z: number, size: number, c: number, side = 0) {
  const at = (u: number, v: number): P3 => side ? [x,y+v*size,z-side*u*size] : [x+u*size,y+v*size,z];
  for (let i=0; i<label.length; i++) for (const stroke of (letters[label[i]] ?? '').split(' ')) {
    for (let j=1; j<stroke.length; j++) {
      const a = parseInt(stroke[j-1],36), b = parseInt(stroke[j],36);
      const dx = b%5-a%5, dy = Math.floor(a/5)-Math.floor(b/5), w = .39/Math.hypot(dx,dy);
      const pt = (k: number, s: number, t: number) => at((i-(label.length-1)/2)*6+k%5-2+w*(s*dy+t*dx),2-Math.floor(k/5)+w*(t*dy-s*dx));
      p.face(c,pt(a,-1,-1),pt(a,1,-1),pt(b,1,1),pt(b,-1,1));
    }
  }
}

export const booms = [
  {x:-7.5,z:18,u:-5,v:91,n:34},
  {x:72,z:96,u:110,v:17,n:41},
];
export const bob = (t: number,i: number) => .08+.068*Math.sin(2.3*t+i*.92);
