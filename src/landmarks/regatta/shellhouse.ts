import * as THREE from 'three';
import type { Landmark } from '..';
import { group, lights, made, rect, shine, type P3 } from '../kit';
import { LONG } from './stroke';

const sides = [-1, 1], cream = 0xe9d9b5, white = 0xf6efdb, iron = 0x403c39, pine = 0x996340, oak = 0x67432e, gold = 0xe6ca60;
const ink: Record<string, string> = {
  A:'0930 3069 1555', B:'0900 005061635404 5465685909', C:'6150100108195968', E:'60000969 0454', H:'0009 6069 0464',
  I:'0060 3039 0969', L:'000969', N:'0900 0069 6960', O:'105061685919080110', R:'0900 005061635404 3469',
  S:'615010010314556668591908', U:'000819596860', W:'0019 1935 3559 5960', '.':'3839',
};
// Write the faces straight into one buffer per material. The shingles and planks have thousands
// of separate edges, but only one normal and one colour to work out per face.
export class Boatyard {
  private pos: Float32Array;
  private rgb: Float32Array;
  private nor: Float32Array;
  private used=0;
  private colours=new Map<number,THREE.Color>();
  private n=new THREE.Vector3();
  private v=new THREE.Vector3();
  constructor(faces=512) {
    this.pos=new Float32Array(18*faces);
    this.rgb=new Float32Array(18*faces);
    this.nor=new Float32Array(18*faces);
  }
  quad(k: number,a: P3,b: P3,c: P3,d: P3) {
    if (this.used===this.pos.length) {
      const more=(p: Float32Array)=>{ const q=new Float32Array(p.length*2); q.set(p); return q; };
      this.pos=more(this.pos); this.rgb=more(this.rgb); this.nor=more(this.nor);
    }
    let col=this.colours.get(k);
    if (!col) this.colours.set(k,col=new THREE.Color(k));
    const n=this.n.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]).cross(this.v.set(d[0]-b[0],d[1]-b[1],d[2]-b[2])).normalize();
    const p=this.pos,h=this.nor,r=this.rgb;
    for (let j=0;j<6;j++) {
      const q=j===0 || j===3?a:j===1?b:j===5?d:c, i=this.used;
      p[i]=q[0]; p[i+1]=q[1]; p[i+2]=q[2];
      h[i]=n.x; h[i+1]=n.y; h[i+2]=n.z;
      r[i]=col.r; r[i+1]=col.g; r[i+2]=col.b;
      this.used+=3;
    }
  }
  geometry() {
    const g=new THREE.BufferGeometry(), attr=(a: Float32Array)=>new THREE.BufferAttribute(a.subarray(0,this.used),3);
    g.setAttribute('position',attr(this.pos)); g.setAttribute('normal',attr(this.nor)); g.setAttribute('color',attr(this.rgb));
    return g;
  }
  box(k: number,x: number,y: number,z: number,w: number,h: number,depth: number) {
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z-depth/2,a=z+depth/2;
    const p: P3[]=[[l,b,f],[r,b,f],[r,b,a],[l,b,a],[l,t,f],[r,t,f],[r,t,a],[l,t,a]];
    this.quad(k,p[0],p[1],p[2],p[3]); this.quad(k,p[4],p[7],p[6],p[5]);
    for(let i=0;i<4;i++) { const j=(i+1)%4; this.quad(k,p[i],p[i+4],p[j+4],p[j]); }
  }
  tube(k: number,points: P3[],radii: number[],n: number) {
    const axis=new THREE.Vector3().fromArray(points[points.length-1]).sub(this.v.fromArray(points[0])).normalize();
    const u=new THREE.Vector3(0,Math.abs(axis.y)<.9?1:0,Math.abs(axis.y)<.9?0:1), v=new THREE.Vector3().crossVectors(axis,u).normalize();
    u.crossVectors(v,axis);
    let prev: P3[]=[];
    for (let j=0;j<points.length;j++) {
      const ring: P3[]=[], p=points[j];
      for (let i=0;i<n;i++) {
        const a=(i+.5)*2*Math.PI/n,c=Math.cos(a)*radii[j],s=Math.sin(a)*radii[j];
        ring.push([p[0]+u.x*c+v.x*s,p[1]+u.y*c+v.y*s,p[2]+u.z*c+v.z*s]);
      }
      if (j) for (let i=0;i<n;i++) {
        const r=(i+1)%n;
        this.quad(k,prev[i],prev[r],ring[r],ring[i]);
      }
      prev=ring;
    }
  }
  timber(k: number, a: P3, b: P3, w: number) {
    this.tube(k, [a,b], [w*.67,w*.67], 4);
  }
  // A stroke turns at the bisector. The faces meet there even at the points of the W.
  letters(words: string, width: number, height: number, colour: number, point: (u: number, v: number, d: number) => P3) {
    const space = (c: string) => c === '.' ? .42 : c === ' ' ? .67 : 1;
    const step = width / ([...words].reduce((a,c) => a+space(c),0)-.24), r = height*.064;
    let x = -width/2-step*.12;
    for (const c of words) {
      const mid = x+space(c)*step/2;
      if (c !== ' ') for (const [layer,path] of ink[c].split(' ').entries()) {
        const line: number[][] = [];
        for (let i=0;i<path.length;i+=2) line.push([mid+(+path[i]/6-.5)*(.76*step-2*r),(.5-+path[i+1]/9)*(height-2*r)]);
        const normal = (i: number) => {
          const a=line[i], b=line[i+1], dx=b[0]-a[0], dy=b[1]-a[1], l=Math.hypot(dx,dy);
          return [-dy/l,dx/l];
        };
        let l: P3, h: P3;
        for (let i=0;i<line.length;i++) {
          const [u,v]=line[i], a=normal(i===0 && c==='O'?line.length-2:Math.max(0,i-1)), b=normal(i===line.length-1 && c==='O'?0:Math.min(line.length-2,i));
          const t = r/(1+a[0]*b[0]+a[1]*b[1]), dx=t*(a[0]+b[0]), dy=t*(a[1]+b[1]);
          const p=point(u+dx,v+dy,layer*.021), q=point(u-dx,v-dy,layer*.021);
          if (i) this.quad(colour,l!,h!,q,p);
          l=p; h=q;
        }
      }
      x+=space(c)*step;
    }
  }
  eight(x: number, y: number, z: number, colour: number, across = false, slings = false) {
    const at = (u: number, h: number, v: number): P3 => across ? [x+v,y+h,z+u] : [x+u,y+h,z+v];
    // Roll from the gunwale to the narrow strip of light along the keel. The bow is finer than the stern.
    const section = [[-1,0],[-.97,.45],[-.71,.84],[-.12,1],[.12,1],[.71,.84],[.97,.45],[1,0]];
    let prev: P3[] = [];
    for (let i=0;i<=16;i++) {
      const f=i/8-1, beam=.30*(1-.99*Math.pow(Math.abs(f),f<0?2.1:2.7)), v=f*LONG/2;
      const ring = section.map(([u,h]) => at(u*beam, h*(.14+.56*beam)-.065*f*f, v));
      for (let j=0;i && j<ring.length;j++) {
        const k=(j+1)%ring.length;
        this.quad(j===7?oak:j===3?0xffe2a5:colour,prev[j],prev[k],ring[k],ring[j]);
      }
      prev=ring;
    }
    if (slings) for (const v of [-4.35,4.35]) {
      for (const s of sides) {
        this.timber(iron,at(-s*.44,-.84,v+s*.05),at(s*.39,.14,v+s*.05),.054);
        this.timber(0x474561,at(s*.39,.14,v),at(s*.21,-.03,v),.065);
      }
      this.timber(0x474561,at(-.22,-.03,v),at(.22,-.03,v),.059);
    }
  }
  oars(x: number, y: number, z: number, flat = false) {
    if (!flat) {
      for (const s of sides) this.box(oak,x,y+1.04,z+s*1.36,.17,2.16,.13);
      for (const h of [.085,1.74]) this.box(pine,x,y+h,z,.32,.12,2.88);
    }
    for (let i=0;i<8;i++) {
      const d=(i-3.5)*.335, end=.13+.032*Math.sin(i*4);
      const at = (h: number, w=0, b=0): P3 => flat ? [x+d+w,y+.04+b,z+1.94-h-end] : [x+b+.022*h,y+h+end,z+d+w];
      this.tube(i%3?0x945129:0x49382e,[at(0),at(1.05),at(3.32)],[.018,.034,.021],5);
      this.tube(0x403459,[at(.96),at(1.1)],[.046,.046],6);
      this.quad(white,at(3.18,-.02),at(3.18,.02),at(3.34,.12,.02),at(3.32,-.11,.02));
      this.quad(white,at(3.32,-.11,.02),at(3.34,.12,.02),at(3.76,.117),at(3.7,-.105));
    }
  }
}

const front=-18.3, back=18.3, sill=.14, look=165, c=Math.cos(look*Math.PI/180), s=Math.sin(look*Math.PI/180);
const post = (side: number) => side<0 ? -20.5 : -18.88;
const panel = (side: number) => side<0 ? -8.93 : 10.34;
const cedar = [0x73695d,0x6b6258,0x625a51,0x71685e,0x675d51];
const boards = [0xb78e68,0xac805e,0xb78b61,0xb48b69,0x9f7956];

// A sash can lie against a leaning wall or stand out in a dormer. The two thicknesses keep the meeting rails proud of the small bars.
function sash(frame: Boatyard, glass: Boatyard, at: (u: number, y: number, d: number) => P3, w: number, h: number, nx: number, ny: number, k=white, every=3) {
  const pane = (p: Boatyard, colour: number, a: number, b: number, l: number, r: number, d: number) =>
    p.quad(colour,at(a,l,d),at(b,l,d),at(b,r,d),at(a,r,d));
  for (let j=0;j<ny;j++) pane(glass,[0x546672,0x6e8490,0x627988,0x80969a][j%4],-w/2,w/2,j*h/ny,(j+1)*h/ny,0);
  for (let i=0;i<=nx;i++) {
    const x=w*(i/nx-.5), big=i%every===0 || i===nx, t=big?.051:.016;
    pane(frame,k,x-t,x+t,0,h,big?.066:.026);
    pane(frame,oak,x-t,x+t,0,h,big?-.042:-.023);
  }
  for (let j=0;j<=ny;j++) {
    const y=j*h/ny, big=j===0 || j===ny || j*2===ny, t=big?.054:.016;
    pane(frame,k,-w/2-.052,w/2+.052,y-t,y+t,big?.09:.046);
    pane(frame,oak,-w/2,w/2,y-t,y+t,big?-.085:-.064);
  }
}

// The path turns hard around the eastern jamb. Let the last three metres of the lower wall return into the jamb.
function edge(side: number, y: number, z: number) {
  return side*Math.min(13.4-1.9*y/7.2,side<0?11.98+.49*(z-front):14);
}

const outline = [[11.66,7.12],[7.4,11.05],[0,11.45]];
// Give the city the whole roof on the first frame, before it samples where a rider can land.
function cover() {
  const roof=new Boatyard(8);
  for (const side of sides) for (let j=1;j<3;j++) {
    const [x,y]=outline[j-1], [u,v]=outline[j];
    roof.quad(0x4a4844,[side*x,y,-18.7],[side*u,v,-18.7],[side*u,v,18.7],[side*x,y,18.7]);
  }
  for (const z of [-15,-9,-3]) roof.quad(iron,[-13.32,5.13,z-1.61],[-13.32,5.13,z+1.61],[-11.96,5.38,z+1.61],[-11.96,5.38,z-1.61]);
  const tiles=made([roof.geometry()],'slate');
  tiles.position.y=sill;
  return tiles;
}

function* hangar(wood: Boatyard, trim: Boatyard, glass: Boatyard) {
  for (const side of sides) {
    const wall = (z: number,y: number,d=0): P3 => [edge(side,y,z)+side*d,y,z];
    // Each course has a slightly different exposure. Leave openings for the light to get through.
    for (let j=0;j<48;j++) {
      const lo=j*.15, hi=lo+.15;
      for (let bay=0;bay<6;bay++) {
        const z=bay*6-15, dormer=side<0 && bay<3, a=bay?z-3:front, b=bay<5?z+3:back;
        const strip=(l: number,r: number) => {
          const k=cedar[(j*7+bay*3+Math.floor(j/5))%5];
          wood.quad(k,wall(l,lo,.024),wall(r,lo,.024),wall(r,hi),wall(l,hi));
          if (j) wood.quad(0x453a31,wall(l,lo),wall(r,lo),wall(r,lo,.024),wall(l,lo,.024));
        };
        if (j>=16 && j<35) { strip(a,z-1.35); strip(z+1.35,b); }
        else if (side<0 && !bay) { strip(a,-15.4); strip(-15.4,b); }
        else strip(a,b);
        if (dormer && j===16) {
          const face = (u: number,y: number,d=0): P3 => [side*(13.08+d),y,z+u];
          for (const t of sides) wood.quad(cedar[2],wall(z+t*1.4,2.4),face(t*1.4,2.4),face(t*1.4,5.29),wall(z+t*1.4,5.29));
          wood.quad(cedar[0],face(-1.4,2.4),face(1.4,2.4),face(1.4,3.15),face(-1.4,3.15));
          wood.quad(cedar[1],face(-1.4,4.8),face(1.4,4.8),face(1.4,5.2),face(-1.4,5.2));
          wood.quad(oak,wall(z-1.4,2.36),wall(z+1.4,2.36),face(1.4,2.4),face(-1.4,2.4));
          trim.box(cream,-13.26,5.08,z,.15,.16,3.22);
          sash(trim,glass,(u,y,d)=>face(u,y+3.15,d),2.78,1.65,2,2,cream,1);
        } else if (!dormer && j===16) sash(trim,glass,(u,y,d)=>wall(z+u,y+2.4,d),2.7,2.85,6,6,cream);
      }
      if (j%16===15) yield;
    }
    for (let j=1;j<3;j++) {
      const [x,y]=outline[j-1], [u,v]=outline[j];
      for (const end of sides) trim.timber(cream,[side*x,y-.06,end*(18.62+j*.03)],[side*(u||.006),v-.06,end*(18.62+j*.03)],.17);
      for (let i=1;i<7;i++) wood.box(oak,side*(x+(u-x)*i/7),y+(v-y)*i/7-(j===1?.18:.12),0,.14,.21,36.57);
    }
    trim.box(iron,side*11.56,7.11,0,.27,.19,37.42);
    for (const end of sides) for (const [x,y] of [[11.35,7.05],[9.34,8.9],[7.32,10.85],[3.68,11.03]]) wood.box(oak,side*x,y,end*18.48,.17,.35,.57);
  }
  for (const end of sides) {
    const z=end*back;
    wood.box(oak,0,11.2,end*18.48,.2,.36,.57);
    const board=(x: number,u: number,y: number,h: number,a=x,b=u,k=cream) =>
      wood.quad(k,[x,y,z],[u,y,z],[b,h,z],[a,h,z]);
    const span=(y: number) => y<7.2 ? 13.4-1.9*y/7.2 : y<11 ? 11.5-4.1*(y-7.2)/3.8 : 7.4*(11.4-y)/.4;
    for (let j=0;j<57;j++) {
      const y=j*.2,h=y+.2, l=span(y),r=span(h),k=[cream,0xe7d6b2,0xecdbb9,cream,0xe6d4b0][j%5];
      if (end<0 && j<33) {
        board(-Math.min(11.98,l),-10.8,y,h,-Math.min(11.98,r),-10.8,k);
        board(10.8,l,y,h,10.8,r,k);
      } else if (end>0 && j>=12 && j<27) {
        let last=-l;
        for (const x of [-9,-3,3,9]) { board(last,x-1.35,y,h,last===-l?-r:last,x-1.35,k); last=x+1.35; }
        board(last,l,y,h,last,r,k);
      } else if (end>0 && j>=35 && j<42) {
        board(-l,-8.45,y,h,-r,-8.45,k); board(8.45,l,y,h,8.45,r,k);
      } else board(-l,l,y,h,-r,r,k);
    }
    if (end>0) {
      for (const x of [-9,-3,3,9]) sash(trim,glass,(u,y,d)=>[x+u,y+2.4,z+d],2.7,3,6,6,cream);
      sash(trim,glass,(u,y,d)=>[u,y+7.1,z+d],16.9,1.3,32,2,cream,8);
      trim.box(cream,0,7.03,z,.05+16.9,.14,.16);
      for (const x of [-6,0,6]) sash(trim,glass,(u,y,d)=>[x+u,y+5.77,z+.035+d],1.87,.94,4,2,cream,4);
      trim.box(oak,-9,1.1,z+.04,2.18,2.28,.16);
      for (const t of sides) sash(trim,glass,(u,y,d)=>[-9+t*.5+u,.59+y,z+.16+d],.87,1.48,1,1);
      trim.box(iron,-9,2.31,z+.42,2.8,.11,1.05);
    }
  }
  yield;
  trim.letters('A.S.U.W.',5,.9,0x4a4238,(u,v,d)=>[-u,9.5+v,-18.36-d]);
  trim.letters('SHELL HOUSE',7.8,.8,0x4a4238,(u,v,d)=>[-u,8.1+v,-18.36-d]);
  sash(trim,glass,(u,y,d)=>[u,7.29+y,-18.45-d],18,.29,36,1,white,6);
  trim.box(cream,0,6.95,-18.78,32.1,.5,1);
  trim.box(iron,0,7.21,-18.82,32.2,.07,1.01);
  trim.box(0x856e52,0,6.67,-18.86,31.98,.12,.77);
  trim.box(white,0,6.75,-19.29,32.14,.085,.08);
  for (const side of sides) {
    const x=side*15, z=post(side), a=panel(side);
    trim.box(white,x,2.7,z,.16,8.08,.19);
    trim.box(iron,x,.09,z,.26,.44,.3);
    trim.timber(oak,[x,6.55,z],[side*12.2,4.38,-16.75],.21);
    if (side<0) {
      trim.box(cream,x,6.94,-19.71,.26,.43,1.86);
      trim.timber(white,[x,5.04,z],[x,6.8,-18.75],.18);
    }
    trim.box(white,side*10.76,3.28,-18.2,.24,6.64,.38);
    // The timber leaves hang outboard of the two six-light sliding screens.
    sash(trim,glass,(u,y,d)=>[side*8.34+u,y+.11,-18.58-d],5.3,6.36,6,4,white,1);
    for (const t of sides) {
      trim.box(white,side*8.34+t*2.64,3.27,-18.58,.13,6.48,.28);
      trim.box(iron,side*8.34+t*2.29,6.53,-18.58,.21,.27,.13);
    }
    trim.box(white,side*8.34,6.48,-18.58,5.36,.14,.33);
    trim.box(white,side*8.34,.1,-18.58,5.36,.12,.34);
    trim.box(0xc3a478,a,1.3,-18.97,5.1,2.41,.14);
    sash(trim,glass,(u,y,d)=>[a+u,y+2.53,-19.02-d],5,3.93,12,6,cream,4);
    for (let i=0;i<4;i++) trim.box(white,a+(i-1.5)*1.65,1.34,-19.08,.115,2.43,.15);
    for (const y of [.17,1.3,2.48]) trim.box(cream,a,y,-19.13,5.13,.13,.19);
    for (let i=-1;i<=1;i++) for (const y of [.73,1.89]) trim.timber(cream,[a+i*1.65-.77,y-.51,-19.09],[a+i*1.65+.77,y+.51,-19.09],.083);
    for (const t of sides) {
      trim.box(iron,a+t*2.12,6.54,-19.06,.18,.31,.14);
      trim.box(iron,a+t*2.26,1.28,-19.22,.052,.51,.085);
      for (const y of [1.03,1.53]) trim.box(iron,a+t*2.26,y,-19.16,.09,.055,.15);
    }
  }
}

function* shop(wood: Boatyard, gear: Boatyard, light: Boatyard) {
  // Alternating butt joints and narrow strips of sun through each pair of sashes.
  for (let i=0;i<150;i++) {
    const z=front+i*.244, row=i%25, sun=row>6 && row<18 && row!==12;
    let a=-13.39;
    for (let j=0;j<6;j++) {
      const b=j===5?13.39:-10+j*5.01+(i%4)*.43;
      const k=sun && (j===1 || j===4) ? [0xecc18b,0xf5ce96,0xe3b887][i%3] : boards[(i*3+j+Math.floor(i/7))%5];
      const l=Math.max(edge(-1,0,z),a);
      if (b>l) wood.quad(k,[l,0,z],[l,0,z+.236],[b-.009,0,z+.236],[b-.009,0,z]);
      a=b;
    }
    if (i%50===49) yield;
  }
  wood.box(0x503a2c,0,-.8,0,23.94,1.45,36.58);
  for (const side of sides) {
    const u=side*13.39;
    wood.box(0x62574d,side*12.65,-.76,side<0?1.42:0,1.5,1.43,side<0?33.76:36.6);
    if (side<0) wood.quad(0x62574d,[-11.98,0,front],[u,0,-15.4],[u,-1.45,-15.4],[-11.98,-1.45,front]);
    for (let j=0;j<=6;j++) {
      const z=(j-3)*5.98, p=(x: number,y: number): P3 => [side*x,y,z];
      wood.timber(oak,p(j===0 && side<0?11.69:13.02,.02),p(11.14,7.04),.28);
      wood.timber(pine,p(11.17,6.91),p(7.3,10.67),.24);
      wood.timber(oak,p(7.3,10.67),p(.02,11.08),.25);
      wood.timber(oak,p(7.3,10.74),p(7.3,6.86),.2);
      wood.timber(pine,p(7.3,6.87),p(3.7,10.88),.18);
      wood.timber(pine,p(3.7,10.88),p(.06,6.87),.139);
      wood.timber(pine,p(7.3,6.87),p(9.33,8.72),.228);
      gear.box(iron,side*7.3,6.97,z,.52,.45,.36);
      if (side>0) {
        wood.box(oak,0,6.85,z,22.56,.27,.29);
        gear.box(iron,0,8.97,z,.096,4.15,.098);
      }
      if (j>0 && j<6) {
        const y=6.72, x=side*5.67, dx=side*1.23;
        gear.quad([0,0x76505a,0x514465,0xd7ad52,0x445771,0x59466c][j], [x-dx,y,z],[x+dx,y,z],[x+side*.08,5.22,z+.15],[x-side*.08,5.22,z+.15]);
        gear.box(0xc89d53,x,6.61,z,.01+Math.abs(dx*2),.085,.08);
      }
    }
    yield;
    const x=side*8.37;
    for (const z of [-10.4,-6.4,-.5,3.5]) {
      wood.box(oak,x+side*.51,2.29,z,.16,4.66,.22);
      wood.box(pine,x,.11,z,1.64,.2,.38);
      for (let i=0;i<4;i++) {
        const y=.74+i*1.11;
        wood.box(pine,x,y-.08,z,1.23,.14,.17);
        gear.box(0x3a3532,x,y,z,.76,.084,.23);
        wood.timber(oak,[x+side*.47,y-.56,z],[x-side*.42,y-.14,z],.092);
      }
    }
    for (let i=0;i<4;i++) gear.eight(x,.78+i*1.11,-3.45+.13*Math.sin(i*4+side),[0xa85b2e,gold,white,0x984726][side>0?i:3-i]);
    gear.oars(side*7.35,0,-14.56);
  }
  yield;
  gear.eight(0,.84,-2,0xb46029,false,true);
  // The plane, its last curls of cedar, and the bench vice.
  wood.box(0xbc8451,2.17,.91,1.7,1.07,.14,3.34);
  for (const t of sides) {
    for (const z of [.27,3.12]) wood.box(pine,2.17+t*.39,.43,z,.12,.87,.14);
    wood.box(oak,2.17+t*.39,.25,1.7,.094,.12,2.93);
  }
  gear.box(iron,2.02,1.02,1.38,.12,.074,.37);
  gear.box(pine,2.02,1.09,1.45,.076,.11,.096);
  gear.box(0x455462,1.62,.88,.69,.22,.29,.27);
  gear.timber(iron,[1.44,.69,.55],[1.44,1,.76],.032);
  for (let i=0;i<52;i++) {
    const x=2.19+.41*Math.sin(i*7), z=.3+(i*.743)%2.88, y=.985;
    gear.tube(i%3?0xf0c282:0xd5985c,[[x,y,z],[x+.047,y+.027,z+.024],[x+.031,y+.056,z+.042]],[.009,.014,.007],3);
  }
  wood.box(pine,0,4.13,14.99,16.5,.23,6.58);
  for (const x of [-8,-4,0,4,8]) {
    wood.box(oak,x,2.03,11.96,.24,4.14,.27);
    wood.box(oak,x,3.94,15,.21,.3,6.46);
    for (const t of sides) wood.timber(pine,[x+t*.07,3.29,11.96],[x+t*.8,4.07,11.96],.16);
  }
  for (const [x,w] of [[-5.8,4.8],[2.94,10.52]]) {
    for (const h of [4.72,5.26]) wood.box(oak,x,h,11.78,w,.09,.11);
    for (let j=0;j<=Math.round(w/1.5);j++) wood.box(pine,x-w/2+j*w/Math.round(w/1.5),4.73,11.78,.089,1.11,.068);
  }
  for (const x of [-3.18,-2.52]) wood.timber(pine,[x,0,10.39],[x,5.16,11.92],.098);
  for (let i=1;i<=14;i++) wood.box(0xbc8c59,-2.85,i*.305,10.39+i*.09,.73,.071,.093);
  wood.box(oak,0,5.86,16.38,10.7,3.22,.15);
  for (let i=0;i<11;i++) wood.box(pine,0,4.4+i*.286,16.25,10.65,.26,.18);
  sash(wood,light,(x,y,d)=>[x,y+5.2,16.11-d],3.45,1.66,6,3,cream);
  gear.timber(iron,[1.95,6.18,14.32],[1.95,11.27,14.32],.032);
  gear.tube(0x43504c,[[1.95,5.94,14.32],[1.95,6.22,14.32]],[.42,.1],10);
  light.box(0xffdc8c,1.95,5.89,14.32,.32,.17,.32);
}

function slipway(deck: Boatyard) {
  const slip=new Boatyard(64), pontoon=new Boatyard();
  deck.box(0x614c39,0,-.76,-22.6,20,1.42,8.6);
  for (let j=0;j<43;j++) {
    const z=front-j*.2;
    deck.quad(boards[(j*3)%5],[-10,0,z],[10,0,z],[10,0,z-.192],[-10,0,z-.192]);
  }
  for (const x of [-3.6,3.6]) deck.box(iron,x,.012,-22.6,.11,.047,8.6);
  deck.oars(7.78,0,-20.99,true);
  // The grid under the shore stays high all the way to the quay. Hinge the last run just beyond it.
  for (let i=0;i<20;i++) {
    const a=i/20, b=a+.05, at=(x: number,t: number): P3 => [x,-t,-26.9-3.8*t];
    slip.quad(boards[(i*2)%5],at(-10,a),at(10,a),at(10,b),at(-10,b));
    for (const x of [-3.6,3.6]) {
      const rail=(u: number,t: number): P3=>[u,.014-t,-26.9-3.8*t];
      slip.quad(iron,rail(x-.057,a),rail(x+.057,a),rail(x+.057,b),rail(x-.057,b));
    }
  }
  for (const x of [-10,10]) slip.quad(0x624a3c,[x,0,-26.9],[x,-1,-30.7],[x,-1.26,-30.7],[x,-.7,-26.9]);
  pontoon.box(0x453e38,0,-.29,-32.2,24,.46,3);
  for (let i=0;i<120;i++) {
    const x=i*.2-12;
    pontoon.quad(boards[(i*3)%5],[x,0,-30.7],[x+.194,0,-30.7],[x+.194,0,-33.7],[x,0,-33.7]);
  }
  for (const side of sides) {
    pontoon.eight(side*.38,.84,-32.2+side*.72,side<0?gold:0xb35a2a,true,true);
    for (const x of [10.86,6.24,2.22]) {
      pontoon.box(iron,side*x,.05,-33.53,.14,.188,.095);
      pontoon.box(0x9c9c92,side*x,.155,-33.53,.38,.055,.075);
    }
  }
  return { slip,pontoon };
}

const solid = [rect(26.8,.32,0,18.15),rect(.39,36.6,13.2,0),rect(.39,33.65,-13.2,1.475),
  [[-13.4,-15.35],[-11.98,front],[-11.54,front],[-13.01,-15.35]] as [number,number][],
  rect(1.23,.26,-11.34,-18.17),rect(2.65,.26,12.07,-18.17),rect(1,17.6,0,-2),rect(1.22,3.44,2.1,1.7),rect(.83,1.6,-2.85,11.12)];
for (const t of sides) solid.push(rect(.21,.23,t*15,post(t)),rect(5.1,.24,panel(t),-19),rect(5.38,.22,t*8.34,-18.58),
  rect(1.68,18.09,t*8.37,-3.45),rect(.54,2.91,t*7.35,-14.56));
for (const x of [-8,-4,0,4,8]) solid.push(rect(.26,.29,x,11.96));

function* house(root: THREE.Group) {
  // Keep the outside timber in the apron draw so only the shop catches the warm light.
  const deck=new Boatyard(2800), wood=new Boatyard(2400), trim=new Boatyard(1500), glass=new Boatyard(192), gear=new Boatyard(2900);
  yield* hangar(deck,trim,glass);
  yield;
  yield* shop(wood,gear,glass);
  const frame=made([wood.geometry()],'wood'); yield;
  const paint=made([trim.geometry()],'paint'); yield;
  const boats=made([gear.geometry()],'paint'); yield;
  const windows=lights([glass.geometry()],0xffb863);
  Object.assign(windows.material,{side:THREE.DoubleSide,roughness:.13,metalness:.55});
  const {slip,pontoon}=slipway(deck);
  yield;
  const ramp=made([slip.geometry()],'wood'), dock=made([pontoon.geometry()],'wood');
  root.userData.ramp=ramp; root.userData.dock=dock; root.userData.warm=frame.userData.flood;
  const hall=group(frame,paint,boats,windows,made([deck.geometry()],'wood'),ramp,dock);
  hall.position.y=sill;
  root.add(hall);
}

function water(o: THREE.Object3D) {
  const d=o.userData;
  if (!d.dock) return;
  const drop=o.position.y+sill-(d.water ?? o.position.y-2.5)-.32;
  d.dock.position.y=-drop;
  d.ramp.scale.y=drop;
}

export const shellHouse: Landmark = {
  name:'ASUW Shell House', lat:47.647789, lon:-122.300069, look, clear:26, body:solid,
  // Reserve the apron as well. Three trees in the aerial would otherwise grow through its boards.
  stadium:{outline:[[-13.4,back],[-13.4,front],[-10,front],[-10,-26.9],[10,-26.9],[10,front],[13.4,front],[13.4,back]],floor:[13.4,18.3]},
  build() {
    const root=group(cover());
    root.userData.work=house(root);
    return root;
  },
  fit(o,land) {
    o.userData.water=land(o.position.x+s*32.2,o.position.z-c*32.2);
    water(o);
  },
  move(o,_t,night) {
    const d=o.userData;
    if (d.work) {
      const start=performance.now();
      do {
        if (d.work.next().done) { d.work=null; water(o); break; }
      } while (performance.now()-start<2);
    }
    shine(o,night,1.12);
    d.warm?.value.set(.83*night,.39*night,.13*night,12);
  },
  visit(o,_t,_night,east,south,world) {
    const p=o.position;
    if (!o.userData.work && !o.userData.floor) {
      o.userData.floor=true;
      world.walkways.push((u,v)=>{
        const a=u-p.x,b=v-p.z,x=a*c+b*s,z=b*c-a*s;
        if (Math.abs(x)<=13.4 && z>=front && z<=back || Math.abs(x)<=10 && z>=-26.9 && z<front) return p.y+sill;
      });
      world.version++;
    }
    return Math.abs(east*c+south*s)<13.4 && south*c-east*s>front && south*c-east*s<back;
  },
};
