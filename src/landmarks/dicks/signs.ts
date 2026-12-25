import { bar, box, dye, group, type P2, type P3, type Parts } from '../kit';
import { trough } from './letters';
import { as, card, printed, solid } from './parts';
import { FLOOR, legFoot, TOP, type Plan } from './plan';
import { SHEET, sheet, type Cell } from './sheet';
import { Batch } from './kitchen';

const orange=0xd2672a, rim=0xeb8637, red=0xc82923, grey=0x53514f;
const enamel={metal:.31,rough:.31,day:.04}, lit={day:.05,night:1.05,rough:.75};

// Sign drawings are in distance toward the street (-z) and height. Cut the
// light box in strips so the printing stays square even on a curved edge.
class Signs {
  metal=new Batch();
  faces:Parts=[];
  constructor(private x=0,private z=0,private s=1) {}
  p(u:number,y:number,d:number):P3 { return [this.x+d*this.s,y*this.s,this.z-u*this.s]; }
  beam(u:number,y:number,v:number,h:number,width:number,depth:number,k:number) {
    const a=Math.atan2(h-y,v-u), l=width/2*Math.sin(a), r=width/2*Math.cos(a);
    const outline:P2[]=[[u-l,y+r],[v-l,h+r],[v+l,h-r],[u+l,y-r]];
    for (const t of [-1,1]) {
      const [p,q,b,c]=outline.map(([x,y])=>this.p(x,y,t*depth/2));
      this.metal.quad(k,p,q,b,c);
    }
    this.edge(outline,depth,k);
  }
  edge(points:P2[],depth:number,k:number) {
    points.forEach(([u,y],i)=>{
      const [v,h]=points[(i+1)%points.length];
      this.metal.quad(k,this.p(u,y,-depth/2),this.p(u,y,depth/2),this.p(v,h,depth/2),this.p(v,h,-depth/2));
    });
  }
  panel(rows:number[][],depth:number,trim:number,front:Cell,other=front,k=rim,vertical=false) {
    const corners=rows.map(([y,l,r])=>[l,r].map((x):P2=>vertical?[y,x]:[x,y]));
    const border=[...corners.map(p=>p[0]),...corners.map(p=>p[1]).reverse()];
    const us=border.map(p=>p[0]), ys=border.map(p=>p[1]), left=Math.min(...us), bottom=Math.min(...ys), w=Math.max(...us)-left, h=Math.max(...ys)-bottom;
    this.edge(border,depth,orange);
    for (const t of [-1,1]) {
      // Crop the blank margin on the square end. The slant swaps sides.
      const cell=t===1?front:other, [u,v,du,dv]=cell, crop=cell===SHEET.deluxe ? .125 : 0;
      const point=([x,y]:P2,d=0)=>this.p(x,y,t*(depth/2+d));
      for (let i=1;i<corners.length;i++) {
        const [a,b]=corners[i-1], [c,d]=corners[i];
        const points=vertical?[a,c,d,b]:[a,b,d,c];
        if (t===-1) points.splice(0,4,points[1],points[0],points[3],points[2]);
        const [l,r,q,f]=points, g=card(point(l),point(r),point(q),point(f),cell);
        [l,r,q,l,q,f].forEach(([x,y],j)=>{
          const along=t>0 ? crop+(1-crop)*(x-left)/w : (1-crop)*(1-(x-left)/w);
          g.attributes.uv.setXY(j,u+du*along,1-v-dv*(1-(y-bottom)/h));
        });
        this.faces.push(g);
      }
      // Mitre the bezel, with a narrow return down to the translucent panel.
      const inset=border.map(([x,y],i):P2=>{
        const normal=(j:number)=>{
          const [a,b]=border[(i+j+border.length)%border.length], len=Math.hypot(a-x,b-y);
          return [(b-y)*j/len,(x-a)*j/len];
        };
        const a=normal(-1),b=normal(1), f=(vertical?-trim:trim)/(1+a[0]*b[0]+a[1]*b[1]);
        return [x+(a[0]+b[0])*f,y+(a[1]+b[1])*f];
      });
      border.forEach((a,i)=>{
        const j=(i+1)%border.length,b=border[j], c=inset[j], d=inset[i];
        this.metal.quad(k,point(a,.018),point(b,.018),point(c,.018),point(d,.018));
        for(const [p,q] of [[a,b],[c,d]]) this.metal.quad(k,point(p),point(q),point(q,.018),point(p,.018));
      });
    }
  }
  finish(parts: Parts, print: Parts) { parts.push(...this.metal.finish(enamel)); print.push(...as(lit,this.faces)); }
}

function broadway(parts: Parts, print: Parts) {
  const b=new Signs();
  for (const u of [10.3,12.55]) b.beam(u,TOP,u,6.5,.2,.2,orange);
  b.beam(13.03,TOP,14.73,7.49,.14,.58,orange);
  b.panel([[6.5,9.8,14.4],[7.4,9.8,14.77],[7.49,9.8,14.78],[7.56,9.8,14.74],[7.6,9.8,14.65]],.6,.043,SHEET.broadway);
  b.panel([[4.7,11.4,13.55],[5.9,11.4,14.05]],.5,.06,SHEET.deluxe,SHEET.deluxe,0x271e19);
  for(const t of [-1,1]) parts.push(...as({metal:.65},[dye(bar([t*1.8,TOP,-12.5],[0,4.72,-12.5],.038,.038,6),0x979c98)]));
  b.finish(parts,print);
}

function pole(p:NonNullable<Plan['pole']>,parts:Parts,print:Parts) {
  const {x,z,striped}=p, s=p.high/8, b=new Signs(x,z,s), top=striped?new Signs():b;
  const rows=Array.from({length:17},(_,i)=>{
    const h=.625+.225*((i-8)/8)**2;
    return [(i-8)*3.1/16,7.15-h,7.15+h];
  });
  top.panel(rows,.65,.04,striped?SHEET.stripes:SHEET.lake,striped?SHEET.drive:SHEET.lake,rim,true);
  const sign=striped?[[4.5,-1.65,1.67],[5.03,-1.77,1.85],[5.21,-1.81,1.81],[5.34,-1.84,1.71],[5.4,-1.85,1.55]]:[[4.5,-1.85,1.66],[5.4,-1.85,1.85]];
  b.panel(sign,.46,.045,SHEET.hamburgers);
  b.panel([[3,-.59,1.31],[4.1,-.59,1.61]],.34,.036,SHEET.deluxe,SHEET.deluxe,0x3a241c);
  // The island sits between the feet, clear of the sidewalk up the hill.
  const base=p.rise-FLOOR, u=legFoot(p), mid=z-.04*s, kerb=new Batch(), neon=new Batch();
  b.beam(.48,(base+.1)/s,1.76,4.97,striped ? .14 : .33,striped ? .19 : .29,orange);
  b.metal.spin(x,0,z,[[.21,base,0],[.21,base+.24,orange],[.1*s,base+.24,orange],[.1*s,6.3*s,orange],
    [.14*s,6.3*s,grey],[.14*s,6.54*s,grey],[0,6.54*s,grey]],16);
  b.metal.box(orange,x,base+.12,u,.34,.24,striped ? .27 : .48);
  kerb.box(0xa39e93,x,base-.305,mid,1.45*s,.99,1.38*s);
  kerb.box(0x897a68,x,base+.191,mid,1.22*s,.018,1.15*s);
  parts.push(...kerb.finish({rough:.93}));
  // The upright clears the swept corner of the turning box (radius 1.584 m).
  b.beam(1.76,5.8,1.76,7.2,.18,.32,red);
  b.beam(1.67,5.89,-1.41,5.89,.18,.32,red);
  const head:P2[]=[[-1.16,5.415],[-1.85,5.89],[-1.16,6.365]];
  b.edge(head,.34,red);
  for (const t of [-1,1]) {
    const [a,c,d]=head.map(([u,y])=>b.p(u,y,t*.17));
    b.metal.tri(red,a,c,d);
    for (const side of [-1,1]) {
      const path:P2[]=[[1.76+.043*side,7.16],[1.76+.043*side,5.89-.043*side],[-1.22,5.89-.043*side],[-1.22,5.89-.36*side],[-1.79,5.89]];
      for(let j=1;j<path.length;j++) {
        const [u,y]=path[j-1], [v,h]=path[j], angle=Math.atan2(h-y,v-u), k=side>0?0xff2a1c:0xffc23a;
        const point=([a,c]:P2,i:number)=>{
          const r=.017*Math.cos(i*Math.PI/3);
          return b.p(a-r*Math.sin(angle),c+r*Math.cos(angle),t*(.174+.017*Math.sin(i*Math.PI/3)));
        };
        for(let i=0;i<6;i++) neon.quad(k,point(path[j-1],i),point(path[j],i),point(path[j],i+1),point(path[j-1],i+1));
      }
    }
  }
  parts.push(...neon.finish({day:.25,night:6}));
  b.finish(parts,print);
  if (striped) {
    const metal:Parts=[], ink:Parts=[];
    top.finish(metal,ink);
    const o=group(solid(metal),printed(ink,sheet)); o.name='turns'; o.position.set(x,0,z); return o;
  }
}

export function signs(p:Plan,parts:Parts,print:Parts) {
  if (p.boxes) broadway(parts,print);
  if (p.name) {
    const {x,z,long}=p.name, {metal,neon}=trough(long);
    for(const g of [...metal,...neon]) parts.push(g.translate(x,TOP+.2,z));
    for(const t of [-1,1]) parts.push(...as(enamel,[dye(box(.042,.49,.05,x+t*long*.33,TOP+.245,z+.085),0x53473d)]));
  }
  if (p.pole) return pole(p.pole,parts,print);
}
