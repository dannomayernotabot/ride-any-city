import * as THREE from 'three';
import { sign } from '../../../src/landmarks/outdoors';
import { box, dye, Facade, join, lights, made, prism, rect, type Made, type P2, type Parts } from '../../../src/landmarks/kit';

// One batch per finish, even on the long rows of balconies. u runs along a wall, -v out into the air.
const cube = box(1,1,1).toNonIndexed().attributes.position.array;
// Face order of BoxGeometry. The kit draws both sides of each face.
const right=1, left=2, top=4, bottom=8, back=16, front=32, all=63;
const oak = 0x68412c, bark = 0x472e23, zinc = 0x343a3e, rail = 0x322f2a, sand = 0xa38b72;
class Lodge {
  rooms = new Facade();
  displays?: Facade;
  private lamps: Parts = [];
  private pieces = new Map<Made, Parts>();
  private beams = new Map<Made, { p: number[]; rgb: number[] }>();
  private ink = new THREE.Color();
  private x = 0; private z = 0; private c = 1; private s = 0;

  wall(x = 0, z = 0, angle = 0) {
    this.x = x; this.z = z; this.c = Math.cos(angle); this.s = Math.sin(angle);
  }
  block(m: Made, colour: number, w: number, h: number, d: number, u: number, y: number, v: number, faces = all) {
    let b = this.beams.get(m);
    if (!b) this.beams.set(m, b = { p: [], rgb: [] });
    const { r, g, b: blue } = this.ink.setHex(colour);
    for (let face=0;face<6;face++) {
      if (!(faces & (1 << face))) continue;
      for (let i=face*18;i<(face+1)*18;i+=3) {
        const a = u + cube[i]*w, k = v + cube[i+2]*d;
        b.p.push(this.x + a*this.c - k*this.s, y + cube[i+1]*h, this.z + a*this.s + k*this.c);
        b.rgb.push(r,g,blue);
      }
    }
  }
  part(m: Made, p: THREE.BufferGeometry) {
    if (!this.pieces.has(m)) this.pieces.set(m, []);
    this.pieces.get(m)!.push(p);
  }
  finish(lobbyGlass=false) {
    const o = new THREE.Group();
    for (const [m,b] of this.beams) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p,3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.rgb,3));
      g.computeVertexNormals(); this.part(m,g);
    }
    for (const [m,p] of this.pieces) {
      if(lobbyGlass&&m==='glass')o.add(new THREE.Mesh(join(p),new THREE.MeshStandardMaterial({
        vertexColors:true,transparent:true,opacity:.33,roughness:.16,metalness:.22,depthWrite:false})));
      else o.add(made(p,m));
    }
    if(this.displays){
      // The first bay of a shop has a door. Use its second bay for windows over stone.
      const shops=this.displays.mesh(), grid=shops.geometry.attributes.grid;
      for(let i=0;i<grid.count;i++)grid.setX(i,grid.getX(i)+1);
      o.add(shops);
    }
    if (this.lamps.length) o.add(lights(this.lamps,0xffc785));
    const f = this.rooms.mesh();
    if (f.geometry.attributes.position.count) o.add(f);
    return o;
  }
  lamp(x: number, y: number, z: number) {
    this.block('paint',rail,.25,.49,.21,x,y,z);
    this.lamps.push(dye(box(.17,.31,.14,x,y-.01,z-.08).rotateY(-Math.atan2(this.s,this.c)).translate(this.x,0,this.z),0xffe1ad));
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
      this.lamp(a,y+2.61,z-.31);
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
  // The deck backs into the wall. Folded steel angles run round to the timber corner post.
  stack(u: number, width: number, y: number, floor: number, levels: number, dark = false) {
    this.block('wood',dark?bark:oak,.28,floor*levels,.3,u-width/2,y+levels*floor/2,-1.55);
    for (let i=0;i<levels;i++) {
      const h=y+i*floor;
      const end=width/2-.055;
      this.block('wood',dark?bark:0x967356,width,.26,1.85,u,h,-.84,all^back);
      this.block('paint',rail,width,.12,.14,u,h+1.1,-1.65,front|top);
      this.block('wood',dark?0x593a29:0x795339,width,.44,.1,u,h+.48,-1.63,front|top|bottom);
      this.block('paint',rail,.11,.12,1.58,u-end,h+1.1,-.79,left|top);
      this.block('paint',rail,.11,.12,1.58,u+end,h+1.1,-.79,right|top);
      this.block('paint',rail,.11,1,.13,u+end,h+.6,-1.64,front|right);
      this.block('paint',rail,.08,1,.13,u,h+.6,-1.64,front|right);
    }
  }
}

// Edgemont faces the run with broad decks between the chimneys and narrower window bays under the gables.
function slope(l: Lodge, z: number) {
  l.wall(0,z);
  // Left and right jamb, sill above the rising ground, eave, storeys, windows across and deck width.
  for(const [a,b,y,h,floors,bays,w] of [
    [-35.5,-26,.25,19.2,6,3,8.6],[-26,-20,1,19.2,5,2,0],
    [-20,-14,1.5,22.5,6,2,0],[-14,-6,1.7,22.5,6,3,7.4],[-6,1,2,22.5,6,2,4.8],
    [1,8,2.8,23.5,6,2,6.4],[8,14,3.4,23.5,6,3,0],[14,19,4.2,23.5,5,2,4.6],[19,25,4.9,23.5,5,3,0],
    [25,35.5,6.4,21,4,3,8.4],
  ]) {
    const x=(a+b)/2, n=b-a, floor=(h-y)/floors;
    l.rooms.ring(rect(n,1,x,z+.5),y,h,{skip:[1,2,3],style:w?'modern':'plaster',colour:w?0x9c714e:0xc9a079,
      bay:n/bays,floor,above:true,seed:x*.17});
    l.block('ashlar',sand,n,y+4,.4,x,y/2-2,0);
    l.block('wood',bark,n+.15,.31,1.62,x,h-.15,-.69);
    if(w) l.stack(x,w,y+floor,floor,floors-1,x<0);
    else for(let j=1;j<floors;j++) l.block('wood',oak,n,.28,.4,x,y+j*floor,-.12);
  }
  l.wall();
}

// Both ridges climb in steps. Their peak heights and projecting bays are from the September 2024 returns.
function hillside(bear: boolean) {
  const l = new Lodge(), d = bear?20:23, w = bear?88:71;
  const tiers = bear ? [[-44,-7,15.3],[-7,44,18.3]] : [[-35.5,-20,19.2],[-20,1,22.5],[1,25,23.5],[25,35.5,21]];
  l.block('ashlar',sand,w+.18,12,d+.18,0,-8,0);
  for (const [a,b,h] of tiers) {
    const x=(a+b)/2, n=b-a, floors=Math.round((h+2)/3.45), step=(h+2)/floors;
    const skip=bear?[]:a===-w/2?[0,3]:b===w/2?[0,1]:[0];
    l.rooms.ring(rect(n,d,x),-2,h,{ style:bear?'plaster':'modern', colour:bear?0x955c37:0xb68b63, floor:step,bay:3,above:true,seed:h*.19,skip });
    l.ridge(x,0,n,d,h,bear?5.1:4.8);
    for (const s of bear?[-1,1]:[1]) {
      l.wall(x,s*d/2,s===1?Math.PI:0);
      const bays=Math.max(1,Math.round(n/6.2));
      for(let j=0;j<bays;j++) l.stack(((j+.5)/bays-.5)*n,n/bays*(bear ? .93 : .77),-2+step,step,floors-1,bear);
    }
    l.wall();
  }
  if(!bear) slope(l,-d/2);
  for(const s of [-1,1]) {
    const h=tiers[s<0?0:tiers.length-1][2];
    l.wall(s*w/2,0,s*Math.PI/2);
    for(const x of [-d*.31,d*.31]) {
      if(bear) { l.stack(x,5,-1.8,(h+1.8)/5,5,true); continue; }
      // Wrap the stepped base round the ends, with the first deck one floor above the snow.
      const z=Math.sign(x)*s*d/4, y=s<0?(z<0?.25:-1.4):(z<0?6.4:3.1);
      const floors=Math.round((h-y)/3.4), floor=(h-y)/floors;
      l.rooms.ring(rect(1,d/2,s*(w/2-.5),z),y,h,{skip:[0,2,s<0?1:3],style:'modern',colour:0xb68b63,
        bay:3,floor,above:true,seed:h*.19});
      l.block('ashlar',sand,d/2,y+4,.4,z*s,y/2-2,0);
      l.block('wood',bark,5.5,.38,1.92,x,h-.17,-.8);
      l.stack(x,5,y+floor,floor,floors-1,true);
    }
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

type Grade = (x: number, z: number) => number;
// Set each sill above the high end of its bay. Only the stone below it cuts into the hill.
function street(l: Lodge, p: P2[], grade: Grade, ceiling: number, shops=false, entrance=-1) {
  for(let i=0;i<p.length;i++) {
    if(i===entrance)continue;
    const [x,z]=p[i], [u,v]=p[(i+1)%p.length], n=Math.hypot(u-x,v-z);
    const bays=Math.max(1,Math.round(n/(shops?3.24:3.55))), span=n/bays;
    l.wall(x,z,Math.atan2(v-z,u-x));
    const at=(j:number):P2=>[x+(u-x)*j/bays,z+(v-z)*j/bays];
    for(let j=0;j<bays;j++) {
      const a=at(j), b=at(j+1), mid=(j+.5)*span;
      const ground=grade(...at(j+.5)), high=Math.max(grade(...a),grade(...b),ground);
      const sill=shops ? Math.ceil((high+.08)*10)/10 : Math.max(-14,Math.ceil((high+.23)*4)/4), h=ceiling-sill;
      const foot=h<2 ? ceiling : sill;
      l.block('ashlar',0x927966,span,foot+26,.3,mid,foot/2-13,0,front|top|left|right);
      if(h<2) continue;
      // Only the first edge of this triangle is a window wall.
      const inside:P2=[a[0]-(v-z)/n,a[1]+(u-x)/n];
      const shop=shops && h>=3, floors=shops ? (h>=6?2:1) : Math.max(1,Math.round(h/3.3));
      l.rooms.ring([a,b,inside],sill,ceiling,{skip:[1,2],style:shop?'loft':'plaster',bay:span,floor:h/floors,
        shop,above:!shop,colour:shops?0x88512e:0xb9916e,seed:(i+j)*.37});
      for(let k=1;k<floors;k++) l.block('wood',oak,span,.22,.24,mid,sill+k*h/floors,0);
      l.block('wood',bark,span,.13,.4,mid,sill+.06,0);
      if(shops) {
        // The gabled end already has a continuous porch.
        if(i===2) continue;
        l.block('wood',oak,.25,h+1.5,.37,j*span,ceiling-h/2-.75,-.1);
        if(!shop) continue;
        const head=sill+h/floors*.78;
        l.block('wood',bark,span,.25,.85,mid,head,-.31);
        l.block('paint',zinc,span,.09,1.04,mid,head+.16,-.4);
        if(j%2===0) l.lamp(j*span,sill+2.15,-.36);
        const steps=Math.min(5,Math.ceil((sill-ground)/.18));
        for(let k=0;k<steps;k++)
          l.block('ashlar',sand,Math.min(2.25,span-.36),1,.33,mid,sill-.52-k*.18,-.35-k*.33,front|top|left|right);
      } else if(j%2===0) {
        l.block('ashlar',sand,.54,h+2,.58,j*span,sill+h/2-1,-.11);
        l.block('wood',oak,.82,.29,.87,j*span,ceiling-.26,-.18);
        l.block('ashlar',0x7c6451,.71,3,.78,j*span,sill-.83,-.11);
        l.block('paint',rail,.77,.12,.83,j*span,sill+.71,-.11);
      }
    }
    if(!shops) l.block('wood',bark,n+.4,.34,.93,n/2,ceiling-.12,-.22);
  }
  l.wall();
}

// The western shops bend round a court. Their tower stands on the short wing, well in front of the long ridge.
export function shops(ring: P2[], grade: Grade = () => 0) {
  const l=new Lodge();
  street(l,ring,grade,4.6,true);
  l.part('wood',prism(ring,4.55,4.84,bark));
  for(const [x,z,w,d,h] of [[-23.5,3,37,16,11.2],[6.5,6.4,35,20.6,10.3],[24,-7.1,20,13.8,10.8]]) {
    l.rooms.ring(rect(w,d,x,z),4.72,h,{style:'plaster',bay:3.25,floor:3.2,above:true,colour:0xbd996e,seed:x*.143});
    l.ridge(x,z,w,d,h,3.85);
    l.wall(x,z-d/2);
    for(let j=-1;j<=1;j++) l.stack(j*w*.31,w*.23,4.94,(h-4.94)/2,2);
  }
  l.wall();
  l.ridge(-13,-14,20,20,4.76,4.8,true);
  l.porch(-13,-24.25,-3.5,19.5,6);
  l.block('ashlar',sand,19.97,1.8,.95,-13,-4.19,-24.6);
  l.block('ashlar',sand,20.05,1.6,.39,-13,-4.3,-25.25);
  l.block('wood',bark,20.9,.49,.8,-13,4.47,-24.21);
  for(let j=-3;j<=3;j++) {
    const h=4.66-1.19*Math.abs(j);
    l.block('wood',bark,.24,h,.42,-13+j*2.5,4.59+h/2,-24.2);
  }
  for(let j=-3;j<=3;j++) l.block('wood',bark,.22,4.08,.47,-13+j*20/6,2.45,-24.15);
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

// Split even the short returns into bays. Measure both the wall and the face of the sill
// so the rising pavement can meet only stone. At the uphill corner it reaches the ballroom.
function stepped(l:Lodge, a:P2, b:P2, low:number, high:number, grade:Grade, hall=false) {
  const [x,z]=a, dx=b[0]-x,dz=b[1]-z, length=Math.hypot(dx,dz);
  const bays=Math.max(1,Math.round(length/3.72)), span=length/bays;
  const at=(t:number,out=0):P2=>[x+dx*t/bays+dz*out/length,z+dz*t/bays-dx*out/length];
  for(let j=0;j<bays;j++){
    let y=low;
    for(let k=0;k<=4;k++)for(const out of [0,.32])y=Math.max(y,grade(...at(j+k/4,out))+.24);
    const sill=high-y<2.6?high:Math.ceil(y*5)/5, h=high-sill, mid=(j+.5)*span;
    if(sill>low)l.block('ashlar',0x886f5a,span,sill-low+.15,.31,mid,(low+sill-.15)/2,-.01,front|top|left|right);
    if(!h)continue;
    const start=at(j),end=at(j+1);
    const floors=h>=6.2?2:1, shop=!hall&&h>=3.5;
    const wall=shop?(l.displays??=new Facade()):l.rooms;
    wall.ring([start,end,at(j,-1)],sill,high,{skip:[1,2],style:hall?'bands':'loft',bay:span,floor:h/floors,
      colour:hall?sand:0x907359,above:!shop,shop,seed:.58+j*.13});
    l.block('wood',bark,span,.14,.45,mid,sill+.06,-.04);
    if(shop){
      const head=sill+.76*h/floors;
      l.block('wood',oak,span,.19,.57,mid,head,-.21);
      l.block('paint',zinc,span,.09,.76,mid,head+.14,-.28);
      l.block('wood',oak,.14,h,.31,j*span,sill+h/2,-.09);
    }
  }
}

// Only the lobby follows the whole footprint. The upper floors turn the corners in much shorter runs.
function lobby(l: Lodge, p: P2[], bottom: number, top: number, entries: number[][] = [], grade?:Grade) {
  l.part('ashlar',prism(p,-26,bottom,0x806858));
  if(!grade)l.rooms.ring(p,bottom,top,{style:'loft',floor:4.1,bay:3.72,colour:0x907359,shop:true,seed:.58});
  l.part('paint',prism(p,top-.36,top,zinc));
  for(let i=0;i<p.length;i++) {
    const [x,z]=p[i], [u,v]=p[(i+1)%p.length], n=Math.hypot(u-x,v-z);
    l.wall(x,z,Math.atan2(v-z,u-x));
    if(grade)stepped(l,[x,z],[u,v],bottom,top,grade);
    if(n<4)continue;
    l.block('wood',bark,n+.6,.49,.94,n/2,top-.42,-.25);
    // A centred entrance needs a full bay between the two nearest piers.
    const middle=entries.some(([a,b])=>Math.hypot((x+u)/2-a,(z+v)/2-b)<.5);
    const bays=Math.round(n/6.7) | (middle ? 1 : 0);
    for(let j=0;j<n-.6;j+=n/bays) {
      l.block('ashlar',sand,.67,top-bottom+1,.61,j,(top+bottom-1)/2,-.12);
      l.block('wood',oak,1,.32,.95,j,top-.82,-.21);
    }
  }
  l.wall();
}

function suites(l: Lodge, p: P2[], bottom: number, top: number, floors: number, colour: number, spacing: number) {
  const floor=(top-bottom)/floors;
  l.rooms.ring(p,bottom,top,{style:'modern',floor,bay:3.23,above:true,colour,seed:top*.211});
  l.part('paint',prism(p,top-.2,top+.15,zinc));
  for(let i=0;i<p.length;i++) {
    const [x,z]=p[i], [u,v]=p[(i+1)%p.length], n=Math.hypot(u-x,v-z);
    l.wall(x,z,Math.atan2(v-z,u-x));
    l.block('wood',bark,n+.46,.53,1.3,n/2,top-.27,-.3);
    l.block('paint',zinc,n+.65,.18,1.58,n/2,top+.05,-.3);
    if(n<7.5) continue;
    const bays=Math.max(1,Math.round(n/spacing)), span=n/bays;
    for(let j=0;j<bays;j++) {
      if(j%4===2 && bays>4) {
        l.block('ashlar',0x8c735e,1.83,top-bottom+.84,1.29,(j+.5)*span,(bottom+top)/2+.42,-.56);
        l.block('paint',zinc,2.19,.33,1.54,(j+.5)*span,top+.84,-.56);
      } else l.stack((j+.5)*span,span*.63,bottom+.11,floor,floors,i%3===0);
    }
  }
  l.wall();
}

export function sheraton(ring: P2[], grade: Grade = () => 0) {
  const l=new Lodge();
  const tip: P2=[12.5,45.5];
  const entries=[[5.75,3,0,10.6,3],[38.65,35.9,1.455,22.58,5],[52.3,9.3,Math.PI/2,28.6,7],[22.62,58.4,Math.PI,19.6,5]];
  lobby(l,[...ring.slice(0,34),tip,...ring.slice(37)],-2.61,6.95,entries,grade);
  lobby(l,[tip,...ring.slice(33,37)],-5.4,2.22,entries,grade);
  // Ballroom to the northwest, shops at the south end, tall spine and angled north wing between.
  // The bank reaches the lobby roof at the uphill end. The ballroom
  // follows that wall right to the corner, at its surveyed height.
  const hall: P2[]=[ring[ring.length-1],...ring.slice(0,5),[-24.9,-7.7],[-57.6,-7.7]];
  l.part('paint',prism(hall,10.02,10.44,zinc));
  for(let i=0;i<hall.length;i++) {
    const [x,z]=hall[i], [u,v]=hall[(i+1)%hall.length], w=Math.hypot(u-x,v-z);
    l.wall(x,z,Math.atan2(v-z,u-x));
    stepped(l,[x,z],[u,v],6.95,10.14,grade,true);
    l.block('wood',bark,w+.84,.32,.91,w/2,10.06,-.12);
    l.block('paint',zinc,w+1,.19,1.08,w/2,10.34,-.12);
  }
  for(const [x,z,a,w,n] of entries) {
    const c=Math.cos(a),s=Math.sin(a);
    const y=Math.max(...[-1.7,0,1.7].map(u=>grade(x+c*u+s*.4,z+s*u-c*.4)))+.19;
    l.wall(x,z,a);
    l.porch(0,-1.79,y,w,n);
    l.block('paint',zinc,w+1.4,.21,2.45,0,y+4.05,-1);
    l.block('stone',0xbdab94,3.79,.71,1.71,0,y-.355,-.76);
    for(let i=1;i<=3;i++){
      if(y-grade(x+s*(1.61+.34*i),z-c*(1.61+.34*i))>.17*i+.06)
        l.block('stone',0xab9a85,3.79,.65,.36,0,y-.325-.17*i,-1.45-.34*i);
    }
    l.block('paint',0x3b332b,2.95,.029,.94,0,y+.015,-.95);
    for(const side of [-1,1]) {
      l.block('wood',bark,.18,3.26,.52,side*1.63,y+1.63,-.26);
      l.block('glass',0x435a62,1.52,3.05,.19,side*.79,y+1.53,-.27);
      l.block('paint',rail,.08,3.02,.21,side*.04,y+1.51,-.38);
      l.block('paint',rail,1.52,.18,.21,side*.79,y+.1,-.38);
      l.block('paint',0xd0af7d,.08,.77,.14,side*.21,y+1.27,-.54);
    }
    l.block('wood',oak,4.12,.33,.59,0,y+3.05,-.33);
    l.block('paint',rail,3.13,.11,.23,0,y+2.4,-.38);
  }
  l.wall();
  const high: P2[]=[[-57.6,-7.7],[-.6,-7.7],[-.6,3.2],[12.4,3.2],[12.4,-7.3],[39,-7.3],
    [39,-23.4],[37.2,-26.6],[37.2,-39.4],[41,-43],[56.6,-28.6],[56.6,-26],[62.7,-25.7],[62.4,-6],[52,-6],[52,24],[2.2,24],[2.2,19],[-57.6,19]];
  suites(l,high,6.95,28.26,6,0xc9ae88,7.3);
  l.ridge(27,13.65,49,20.5,28.36,2.8);
  for(const x of [11,26.9,42.8]) l.ridge(x,14,14.9,19.9,28.42,3.06,true,bark);
  for(const [x,z,w,d,roof] of [[-53,5,9,12,32.8],[4.2,10.8,9.4,13,34.4],[46.1,-16,10.9,11.8,38.6]]) {
    l.block('ashlar',0xab967e,w,roof-28,d,x,14+roof/2,z);
    l.block('wood',bark,w+.4,.63,d+.4,x,roof-.43,z);
    l.block('paint',zinc,w+.8,.29,d+.8,x,roof,z);
    for(const s of [-1,1]) for(let j=0;j<5;j++) l.block('paint',rail,.19,.16,d*.63,x+s*w/2,roof-1.2-j*.28,z);
  }
  return l.finish();
}

export function one(ring: P2[]) {
  const l=new Lodge();
  lobby(l,ring,-1,6.5);
  suites(l,ring,6.5,20.85,4,0xa76849,6.9);
  // Interlocking ridges behind the food hall, with the tallest rising over the back wing.
  l.ridge(10,-6.2,20.4,30.3,21,5.8,true,0xd4b791);
  l.ridge(14.9,-13.2,26.7,12.8,21.05,4.54);
  l.ridge(5,-19.2,12.3,15.3,21.02,4.84,true,bark);
  l.ridge(-6.3,11.2,34,19.1,21,8.94);
  l.ridge(-14.2,15.9,13.6,21,21.02,7.8,true,0xcba277);
  l.ridge(-17.3,7.8,14,18.2,21.05,6.2,true);
  for(const [x,z,h] of [[-21,16,28.4],[-5,3,29.2],[2,-15,26.6],[18,-9,25.85]]) {
    l.block('ashlar',0x8b7155,2.46,h-20,1.83,x,10+h/2,z);
    l.block('paint',rail,2.83,.47,2.22,x,h,z);
  }
  return l.finish();
}

// The drive is 13.5 m out from the wall. Leave both lanes open between the rows of piers.
function arrival(l:Lodge, grade:Grade, ceiling:number, a:number) {
  const x=4.6,z=-52.85, floor=Math.min(ceiling-8.3,grade(x,z)+.2), c=Math.cos(a),s=Math.sin(a);
  const turn=(g:THREE.BufferGeometry)=>g.rotateY(-a).translate(x,0,z);
  l.wall(x,z,a);
  l.block('ashlar',sand,14.4,12,.45,0,floor-6,0);
  l.block('stone',0xb5a38c,11.8,1.4,2.8,0,floor-.7,-1.2);
  l.block('paint',0x3d3430,5.6,.03,1.66,0,floor+.02,-1.15);
  // Tall lights over two pairs of glazed doors. The stone ends return to the bedrooms.
  l.block('wood',bark,14.4,ceiling-floor-5,.35,0,(ceiling+floor+5)/2,.13);
  for(let j=-3;j<=3;j++) {
    const u=2*j;
    l.block('glass',0x6e8793,2,5,.16,u,floor+2.5,0);
    for(const h of [2.72,4.73])l.block('wood',oak,2,.24,.37,u,floor+h,-.15);
    for(const side of [-1,1])l.block('paint',rail,.087,4.89,.25,u+side,floor+2.45,-.13);
    if(Math.abs(j)===1){
      l.block('paint',rail,2,.12,.35,u,floor+.06,-.18);
      l.block('paint',rail,.12,2.73,.31,u,floor+1.37,-.18);
      for(const side of [-1,1]){
        const pull=u+side*.21;
        l.block('paint',0xdab377,.055,.89,.06,pull,floor+1.3,-.22);
        for(const h of [.96,1.64])l.block('paint',0xc89b5c,.045,.055,.15,pull,floor+h,-.14);
      }
    }else l.block('wood',oak,2,.35,.37,u,floor+.17,-.15);
  }
  for(const side of [-1,1]){
    l.block('ashlar',sand,.82,ceiling-floor+4,.89,7*side,(ceiling+floor-4)/2,-.17);
    l.block('wood',oak,.36,ceiling-floor-4.6,.61,3.6*side,(ceiling+floor+4.6)/2,-.18);
    // Mount each lantern on the jamb beside the door.
    l.block('paint',rail,.14,.31,.045,side*3,floor+2.21,-.26);
    l.block('paint',rail,.08,.09,.11,side*3,floor+2.21,-.31);
    l.lamp(side*3,floor+2.21,-.42);
  }
  l.block('glass',0x657d81,12.8,2.43,.12,0,floor+6.85,-.13);
  for(let j=-5;j<=5;j++)l.block('wood',oak,.13,2.6,.33,j*1.16,floor+6.85,-.21);
  l.block('wood',oak,14.4,.43,.66,0,floor+8.14,-.2);
  // The reception desk and the lamps behind it show through the entrance.
  l.block('wood',0x9b6a44,14.4,5.3,.28,0,floor+2.5,4.4);
  l.block('wood',0xad7d51,14.4,.22,4.6,0,floor+4.84,2.1);
  l.block('stone',0xb99c7d,14.4,.4,4.6,0,floor-.2,2.1);
  l.block('wood',oak,5.4,1.2,.82,0,floor+.6,3.1);
  l.block('stone',0xe2c7a2,5.69,.13,.96,0,floor+1.2,3.1);
  for(const side of [-1,1]) {
    l.block('wood',oak,.23,5.1,4.7,side*6.89,floor+2.49,2.2);
    l.block('ashlar',sand,1.09,5,.74,side*4.6,floor+2.5,3.9);
    l.lamp(side*4.6,floor+2.24,3.41);
    for(const u of [1,3,5]){
      l.block('paint',zinc,.037,1.74,.037,u*side,floor+4.19,1.9);
      l.lamp(u*side,floor+3.18,1.9);
    }
  }
  // Copper roof with an open truss at the outer end.
  const tie=floor+5.42;
  for(const side of [-1,1]){
    const u=6.3*side;
    l.block('wood',oak,.55,.53,18.48,u,tie-.25,-9.11);
    for(const v of [-7,-17.2]){
      const base=grade(x+c*u-s*v,z+s*u+c*v);
      l.block('ashlar',0x987e63,1.06,4,1.06,u,base-.44,v);
      l.block('stone',0xd2b28d,1.22,.21,1.22,u,base+1.61,v);
      l.block('wood',oak,.61,tie-base-1.52,.61,u,(tie+base+1.52)/2,v);
      l.block('paint',rail,.7,.23,.7,u,base+1.85,v);
      l.lamp(u,base+2.78,v-.41);
      l.part('wood',turn(dye(box(2.05,.24,.27).rotateZ(-side*.76).translate(u-side*.86,tie-1.01,v),oak)));
    }
    const slope=(h:number,d:number,y:number)=>turn(box(8.23,h,d).rotateZ(-side*.32).translate(side*3.88,tie+1.46+y,-9.18));
    l.part('wood',dye(slope(.38,18.82,0),0x965730));
    l.part('copper',dye(slope(.21,19.12,.32),0x486462));
    l.block('paint',zinc,.26,.39,19.08,side*7.77,tie+.27,-9.21);
  }
  for(const v of [-1,-7,-12.2,-17.2]){
    l.block('wood',bark,15.23,.42,.51,0,tie,v);
    for(let i=-3;i<=3;i++){
      const h=2.63-Math.abs(i)*.64;
      l.block('wood',oak,.21,h,.22,i*1.92,tie+h/2,v);
    }
    for(const u of [-2.8,2.8])l.lamp(u,tie-.38,v-.17);
  }
  l.wall();
  const board=sign('THE STEAMBOAT GRAND',10.44,.95,0,0,0x3e382e);
  board.rotation.y=-a;
  board.position.set(x+s*17.51,tie+.37,z-c*17.51);
  board.material.emissiveMap=board.material.map;board.material.emissive.setHex(0xb08a55);board.userData.lamp=true;
  return board;
}

export function grand(ring: P2[], grade: Grade = () => 0) {
  const l=new Lodge(), eave=14.4;
  // Split the long diagonal at the edges of the lobby, below the uninterrupted balconies.
  const a=Math.atan2(24.5,27.8);
  const jamb=(u:number):P2=>[4.6+u*Math.cos(a),-52.85+u*Math.sin(a)];
  street(l,[...ring.slice(0,17),jamb(-7.2),jamb(7.2),...ring.slice(17)],grade,1.95,false,17);
  const board=arrival(l,grade,1.95,a);
  suites(l,ring,1.95,eave-.15,4,0xb48561,9.1);
  l.ridge(26,32,30.5,108,eave,4.16,true);
  l.ridge(26,-5,30.6,41,eave+.02,7.32,true);
  for(const z of [-19.5,22.6,51.2,81.3]) {
    l.ridge(34,z,21,9,eave+.03,z<0?5.7:4.85);
    l.block('ashlar',0x967962,1.86,24,2.7,42.6,eave-8.55,z);
    l.block('paint',zinc,2.23,.39,3.1,42.6,eave+3.45,z);
  }
  for(const [x,z,w,d,a] of [[-62,-62,54,24,-.52],[-5.2,-47.5,86,28,.73],[17.6,87.8,34,21,-.84]])
    l.part('paint',prism(rect(w,d),eave-.1,eave+5.1,zinc,rect(w-14,.04)).rotateY(-a).translate(x,0,z));
  for(const [x,z] of [[-78,-59],[-38,-84],[15,-35],[14,95]]) {
    l.part('paint',prism(rect(12,12,x,z),eave,eave+6.2,zinc,rect(.13,.13,x,z)));
  }
  return l.finish(true).add(board);
}

// The six fronts step both back and up along Right-o-Way. Each ridge runs all the way to the road.
export function christie(ring: P2[], grade: Grade = () => 0) {
  const l=new Lodge();
  function wing(a:number,b:number,run:number,road:number,i:number) {
    const w=b-a, d=run-road, x=(a+b)/2, z=(run+road)/2, rise=Math.min(2.55,w*.26);
    // Keep the mapped wall height above the local grade of each wing.
    const y=(grade(x,run)+grade(x,road))/2, h=y+5.89, floor=3.08;
    const cedar=i%3===0?0x86583d:i%3===1?0x754b36:0x946448;
    l.wall();
    const walls=rect(w,d,x,z), sill=h-floor*2;
    l.block('ashlar',0x897560,w,8,d,x,sill-4,z);
    // The short returns between adjoining fronts have no room for a window.
    const skip=i>=6?[0]:i===0?[0,1]:i===5?[0,3]:[0,1,3];
    l.rooms.ring(walls,sill,h,{style:'timber',colour:cedar,above:true,floor,bay:w/3,seed:i*.17,skip});
    if(i<6) l.block('wood',cedar,w,2*floor,d,x,h-floor,z,i===0?right:i===5?left:left|right);
    // On the road side the bank can come up a whole storey.
    const step=Math.max(sill,grade(a,road)+.18,grade(b,road)+.18);
    const foot=h-step<2?h:step;
    if(foot>sill) l.block('ashlar',0x897560,w,foot-sill,.24,x,(sill+foot)/2,road);
    if(foot<h) l.rooms.ring(walls,foot,h,{style:'plaster',colour:0xc8ab87,above:true,floor,bay:3.15,skip:[1,2,3]});
    l.ridge(x,z,w,d,h,rise,true,cedar);
    if(i>=6) return;
    // Gable beams, inset railing and a stone pier carrying the outer end of each deck.
    l.wall(x,run,Math.PI);
    l.block('wood',bark,w+.36,.27,.5,0,h,-.18);
    l.block('wood',oak,.28,rise,.33,0,h+rise/2,-.19);
    const wide=w*.66, u=(i%2?1:-1)*w*.13;
    l.stack(u,wide,h-floor,floor,1,true);
    l.block('wood',bark,w,.28,.41,0,h-floor-.14,-.08);
    for(let j=-10;j<=10;j++) l.block('paint',rail,.042,.89,.05,u+j*wide/22,h-floor+.61,-1.64);
    for(const side of [-1,1]) {
      const post=u+side*(wide/2-.1);
      const cap=grade(x-post,run+1.54)+1.34;
      l.block('wood',bark,.3,h-cap,.33,post,(h+cap)/2,-1.54);
      l.block('ashlar',sand,.59,3,.61,post,cap-1.5,-1.54);
      l.block('paint',zinc,.68,.12,.7,post,cap,-1.54);
      l.block('wood',oak,.24,2*floor,.28,side*(w/2-.15),h-floor,-.07);
      l.part('wood',dye(box(Math.hypot(w*.28,rise*.4),.2,.22).rotateZ(side*.36).translate(x+side*w*.14,h+rise*.2,run+.22),oak));
    }
    l.block('wood',bark,wide+.38,.27,1.96,u,h-.19,-.8);
    if(i%2===0) {
      l.block('ashlar',sand,1.36,6,1.38,w*.23,h-.55,4);
      l.block('paint',zinc,1.62,.22,1.64,w*.23,h+2.51,4);
    }
    l.wall(x,road);
    l.block('wood',bark,w,.24,.44,0,h,-.15);
    l.lamp(-w*.45,h-1.25,-.1);
  }
  for(let i=0;i<6;i++) {
    const [a,run]=ring[2*i], b=ring[2*i+1][0];
    wing(a,b,run,run-18.2,i);
  }
  wing(-32,-24,-8,-18.6,6);
  wing(-26,-19,-12,-26.5,7);
  wing(-19,-10.5,-9,-18.6,8);
  wing(30.9,35,12,2.5,9);
  return l.finish();
}
