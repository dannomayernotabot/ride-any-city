import * as THREE from 'three';
import { box, dye, Facade, made, prism, rect, type Made, type P2, type Parts } from '../../../src/landmarks/kit';

// One batch per finish, even on the long rows of balconies. u runs along a wall, -v out into the air.
const cube = box(1,1,1).toNonIndexed().attributes.position.array;
const oak = 0x68412c, bark = 0x472e23, zinc = 0x343a3e, rail = 0x322f2a, sand = 0xa38b72;
class Lodge {
  rooms = new Facade();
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
    const f = this.rooms.mesh();
    if (f.geometry.attributes.position.count) o.add(f);
    return o;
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
