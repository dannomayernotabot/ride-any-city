import * as THREE from 'three';
import { sign } from '../../../src/landmarks/outdoors';
import { box, dye, Facade, lights, made, prism, rect, type Made, type P2, type Parts } from '../../../src/landmarks/kit';

// One batch per finish, even on the long rows of balconies. u runs along a wall, -v out into the air.
const cube = box(1,1,1).toNonIndexed().attributes.position.array;
const oak = 0x68412c, bark = 0x472e23, zinc = 0x343a3e, rail = 0x322f2a, sand = 0xa38b72;
class Lodge {
  rooms = new Facade();
  private lamps: Parts = [];
  private pieces = new Map<Made, Parts>();
  private beams = new Map<Made, { p: number[]; rgb: number[] }>();
  private ink = new THREE.Color();
  private x = 0; private z = 0; private c = 1; private s = 0;

  wall(x = 0, z = 0, angle = 0) {
    this.x = x; this.z = z; this.c = Math.cos(angle); this.s = Math.sin(angle);
  }
  block(m: Made, colour: number, w: number, h: number, d: number, u: number, y: number, v: number) {
    let b = this.beams.get(m);
    if (!b) this.beams.set(m, b = { p: [], rgb: [] });
    const { r, g, b: blue } = this.ink.setHex(colour);
    for (let i = 0; i < cube.length; i += 3) {
      const a = u + cube[i]*w, k = v + cube[i+2]*d;
      b.p.push(this.x + a*this.c - k*this.s, y + cube[i+1]*h, this.z + a*this.s + k*this.c);
      b.rgb.push(r,g,blue);
    }
  }
  part(m: Made, p: THREE.BufferGeometry) {
    if (!this.pieces.has(m)) this.pieces.set(m, []);
    this.pieces.get(m)!.push(p);
  }
  finish() {
    const o = new THREE.Group();
    for (const [m,b] of this.beams) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p,3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.rgb,3));
      g.computeVertexNormals(); this.part(m,g);
    }
    for (const [m,p] of this.pieces) o.add(made(p,m));
    if (this.lamps.length) o.add(lights(this.lamps,0xffc785));
    const f = this.rooms.mesh();
    if (f.geometry.attributes.position.count) o.add(f);
    return o;
  }
  // Broad piers with small lanterns just below the lintel.
  porch(x: number, z: number, y: number, w: number, bays: number) {
    this.block('wood',bark,w+.8,.52,1.18,x,y+3.7,z);
    this.block('paint',zinc,w+1.3,.17,1.76,x,y+4.03,z);
    for (let i=0;i<=bays;i++) {
      const a=x-w/2+i*w/bays;
      this.block('wood',oak,.39,4,.4,a,y+1.71,z);
      this.block('ashlar',sand,.69,4.6,.68,a,y-1.1,z);
      this.block('paint',zinc,.79,.13,.79,a,y+1.25,z);
      this.block('wood',0x885537,.79,.35,.65,a,y+3.31,z);
      this.block('paint',rail,.25,.49,.21,a,y+2.61,z-.31);
      this.lamps.push(dye(box(.17,.31,.14,a,y+2.6,z-.39),0xffe1ad));
    }
  }
  // A cross gable has its ridge along z. The two rake boards come down past the eaves.
  ridge(x: number, z: number, w: number, d: number, y: number, rise: number, cross = false, colour = oak) {
    const a = cross ? w : d, run = a/2 + .72, b = cross ? d : w, high = rise*run*2/a;
    this.part('wood', prism(rect(w,d,x,z),y-.1,y+rise,colour,rect(cross ? .02 : w,cross ? d : .02,x,z)));
    for (const s of [-1,1]) {
      const g = box(Math.hypot(run,high)+.08,.34,b+1.75).rotateZ(-s*Math.atan2(high,run)).translate(s*run/2,y+rise-high/2,0);
      if (!cross) g.rotateY(Math.PI/2);
      this.part('paint',dye(g.translate(x,0,z),zinc));
    }
  }
  // Each deck has returns, an open railing, and a post to the eave on the outer corner.
  stack(u: number, width: number, y: number, floor: number, levels: number, dark = false) {
    this.block('wood',dark?bark:oak,.28,floor*levels,.3,u-width/2,y+levels*floor/2,-1.55);
    for (let i=0;i<levels;i++) {
      const h=y+i*floor;
      this.block('wood',dark?bark:0x967356,width,.26,1.85,u,h,-.84);
      this.block('paint',rail,width,.12,.14,u,h+1.1,-1.65);
      this.block('wood',dark?0x593a29:0x795339,width,.44,.1,u,h+.48,-1.63);
      for (const s of [-1,1]) {
        this.block('paint',rail,.1,1,.1,u+s*(width/2-.08),h+.57,-1.63);
        this.block('paint',rail,.11,.11,1.65,u+s*(width/2-.08),h+1.1,-.82);
      }
      this.block('paint',rail,.08,1,.1,u,h+.57,-1.63);
    }
  }
}

// Both ridges climb in steps. Their peak heights and projecting bays are from the September 2024 returns.
function hillside(bear: boolean) {
  const l = new Lodge(), d = bear?20:23, w = bear?88:71;
  const tiers = bear ? [[-44,-7,15.3],[-7,44,18.3]] : [[-35.5,-20,19.2],[-20,1,22.5],[1,25,23.5],[25,35.5,21]];
  l.block('ashlar',sand,w+.18,12,d+.18,0,-8,0);
  for (const [a,b,h] of tiers) {
    const x=(a+b)/2, n=b-a, floors=Math.round((h+2)/3.45), step=(h+2)/floors;
    l.rooms.ring(rect(n,d,x),-2,h,{ style:bear?'plaster':'modern', colour:bear?0x955c37:0xb68b63, floor:step,bay:3,above:true,seed:h*.19 });
    l.ridge(x,0,n,d,h,bear?5.1:4.8);
    for (const s of [-1,1]) {
      l.wall(x,s*d/2,s===1?Math.PI:0);
      const bays=Math.max(1,Math.round(n/6.2));
      for(let j=0;j<bays;j++) l.stack(((j+.5)/bays-.5)*n,n/bays*(bear ? .93 : .77),-2+step,step,floors-1,bear);
    }
    l.wall();
  }
  for(const s of [-1,1]) {
    const h=tiers[s<0?0:tiers.length-1][2];
    l.wall(s*w/2,0,s*Math.PI/2);
    for(const x of [-d*.31,d*.31]) l.stack(x,5,-1.8,(h+1.8)/(bear?5:6),bear?5:6,true);
    l.block('ashlar',sand,3.9,h+8,1.6,0,h/2-1,-.6);
    l.block('paint',zinc,4.3,.44,2,0,h+3,-.6);
  }
  l.wall();
  for (const x of bear?[-8,34]:[-19,11,22]) {
    const h=bear?18.3:x<0?22.5:23.5, f=-d/2-1.96;
    l.block('ashlar',0x96785c,2.1,h+10,3.4,x,h/2-1,f+1.34);
    l.block('paint',zinc,2.5,.45,3.8,x,h+4,f+1.34);
    if (!bear) {
      l.ridge(x,f+4.4,9.7,9,h-.1,3.5,true,bark);
      l.block('wood',oak,10,.45,2.5,x,h-.27,f+1);
    }
  }
  return l.finish();
}
export const bear = () => hillside(true);
export const edgemont = () => hillside(false);

// A low shed at the uphill edge of the apron. Only the roof and footprint are known.
export function store(ring: P2[]) {
  const l=new Lodge();
  l.block('ashlar',0x827565,11,3.8,7.4,0,-1,0);
  l.part('wood',prism(ring,.81,3.73,0x805033));
  l.part('paint',dye(box(11.6,.31,8).rotateX(.054).translate(0,3.78,0),zinc));
  for (const x of [-5.2,-1.45,4.9]) {
    l.block('ashlar',sand,.56,2.1,.55,x,.15,-3.76);
    l.block('wood',bark,.35,2.62,.4,x,2.5,-3.76);
    l.block('paint',zinc,.44,.32,.39,x,2.68,-4.06);
    l.block('glass',0xffdfaf,.33,.17,.17,x,2.59,-4.2);
  }
  for(const x of [-4.65,-3.3]) {
    l.block('paint',rail,1.18,1.31,.18,x,1.85,-3.73);
    for(let i=0;i<7;i++) l.block('paint',0x566069,1.08,.08,.18,x,1.34+.17*i,-3.85);
  }
  for (let i=-5;i<=5;i++) l.block('wood',bark,.09,2.9,7.4,i,2.24,0);
  for (const [x,w] of [[-.38,1.36],[2.36,3.74]]) {
    l.block('paint',0x293238,w+.28,3.2,.21,x,1.38,-3.73);
    for (let i=0;i<8;i++) l.block('paint',0x485158,w,.32,.12,x,.2+i*.35,-3.82);
    l.block('glass',0x587884,w-.26,.48,.14,x,1.78,-3.87);
    l.block('wood',oak,w+.64,.17,.85,x,3.11,-4);
  }
  return l.finish();
}

// The long food hall at the south rail. The upper floor opens on a gallery under the ridge.
export function range() {
  const l=new Lodge();
  l.block('ashlar',0x827666,47.1,5,14.45,0,-2.24,0);
  l.rooms.ring(rect(47,14.4),0,4.65,{style:'loft',bay:3.9,floor:4.65,colour:oak,shop:true})
    .ring(rect(43,10.5,0,1),4.65,10.5,{style:'loft',bay:3.44,floor:5.85,colour:0x785137,shop:true});
  l.ridge(0,1,43,10.5,10.5,3.8);
  l.porch(0,-7.42,.14,45.6,12);
  l.block('wood',0x865131,47.5,.65,15.1,0,4.38,0);
  l.block('paint',zinc,47.65,.16,15.2,0,4.74,0);
  for(let j=-12;j<=12;j++) {
    l.block('paint',rail,.09,1.14,.09,j*1.9,5.34,-7.36);
    if (j%2===0) {
      l.block('wood',oak,.28,5.91,.31,j*1.72,7.54,-4.57);
      l.block('wood',bark,.29,.44,1.44,j*1.72,10.24,-4.59);
    }
  }
  for(const y of [5.03,5.42,5.87]) {
    l.block('paint',rail,45.8,.09,.11,0,y,-7.36);
    for(const x of [-22.84,22.84]) l.block('paint',rail,.11,.09,14.6,x,y,-.09);
  }
  for(const x of [-22.84,22.84]) for(let i=1;i<=8;i++) l.block('paint',rail,.09,1.14,.09,x,5.34,i*1.82-7.36);
  l.block('wood',oak,44,.45,.42,0,10.11,-4.62);
  for(const x of [-13.3,-9.5,9.5,13.3,17.1]) {
    l.block('wood',0x976749,1.64,.1,.77,x,5.52,-5.89);
    for (const u of [-.59,.59]) l.block('paint',rail,.09,.72,.59,x+u,5.17,-5.89);
  }
  const o=l.finish(), name=sign('THE RANGE',9,1.05,-8.34,4.03,0x282927);
  name.material.emissiveMap=name.material.map; name.material.emissive.setHex(0xb39775);
  name.userData.lamp=true;
  o.add(name);
  return o;
}

// The western shops bend round a court. Their tower stands on the short wing, well in front of the long ridge.
export function shops(ring: P2[]) {
  const l=new Lodge();
  l.part('ashlar',prism(ring,-10,-2.8,0x977d64));
  l.rooms.ring(ring,-2.8,4.6,{style:'loft',bay:3.24,floor:3.7,shop:true,colour:0x88512e,seed:.64});
  l.part('wood',prism(ring,4.55,4.84,bark));
  for(const [x,z,w,d,h] of [[-23.5,3,37,16,11.2],[6.5,6.4,35,20.6,10.3],[24,-7.1,20,13.8,10.8]]) {
    l.rooms.ring(rect(w,d,x,z),4.72,h,{style:'plaster',bay:3.25,floor:3.2,above:true,colour:0xbd996e,seed:x*.143});
    l.ridge(x,z,w,d,h,3.85);
    l.wall(x,z-d/2);
    for(let j=-1;j<=1;j++) l.stack(j*w*.31,w*.23,4.94,(h-4.94)/2,2);
  }
  l.wall();
  l.ridge(-13,-14,20,20,4.76,4.8,true);
  l.porch(-13,-24.25,-3.5,18.9,5);
  l.block('wood',bark,20.9,.49,.8,-13,4.47,-24.21);
  for(let j=-3;j<=3;j++) {
    const h=4.66-1.19*Math.abs(j);
    l.block('wood',bark,.24,h,.42,-13+j*2.5,4.59+h/2,-24.2);
  }
  for(let j=-3;j<=3;j++) l.block('wood',bark,.22,4.08,.47,-13+j*20/6,2.45,-24.15);
  l.porch(23.3,-14.27,-2.9,17.7,5);
  l.porch(5.5,-5.28,-2.8,15.9,4);
  const x=-13,z=-11;
  l.block('stone',0xd3b591,7.4,15.3,7.6,x,11,z);
  for(const h of [9.7,15.65,18.4]) l.block('wood',bark,7.87,.46,8.04,x,h,z);
  for(const s of [-1,1]) {
    l.block('glass',0x51493e,2.3,3.7,.2,x,12.65,z+s*3.81);
    l.block('paint',rail,2.9,.41,1.2,x,14.58,z+s*4.21);
    l.block('glass',0x51493e,.2,3.7,2.3,x+s*3.73,12.65,z);
    l.block('paint',rail,1.2,.41,2.9,x+s*4.18,14.58,z);
    for(const a of [-1.22,0,1.22]) {
      l.block('wood',bark,.15,3.78,.33,x+a,12.65,z+s*3.92);
      l.block('wood',bark,.33,3.78,.15,x+s*3.81,12.65,z+a);
    }
  }
  l.part('paint',prism(rect(9,9,x,z),18.55,20.65,zinc,rect(.07,.07,x,z)));
  return l.finish();
}
