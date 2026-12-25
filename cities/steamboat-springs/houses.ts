import * as THREE from 'three';
import { made, Facade, type P2, type P3 } from '../../src/landmarks/kit';
import { hash, vapour } from '../../src/landmarks/outdoors';
import { walls } from './lots';

type Side='up'|'down'|'town'|'hill';
type Roof=[number,number,number,number,'x'|'z'|'hip'|'flat'|'X'|'Z',number,...(number|'open')[]];
type Skin=['lap'|'batten'|'plank'|'shake'|'log'|'stucco'|'iron'|'timber',number];
type Bay=[Side,number,number];
export type Tree=[number,number,number,number,'s'|'c'|'a'];
export interface House {
  id:string; turn?:P3; roofs:Roof[]; wall:Skin; gable?:Skin; lower?:Skin; trim:number;
  cover:['seam'|'iron'|'sheet'|'shingle',number]; base:['stone'|'brick'|'concrete',number];
  door?:Bay; porch?:{side:Side;from:number;to:number;deep:number}; balcony?:Bay;
  garage?:[...Bay,('cellar'|'')?,number?][]; dormers?:Bay[];
  chimney?:[number,number,'brick'|'stone'|'pipe'][]; modern?:boolean; things?:('wood'|'skis'|'shovel'|'bench')[];
  // The rest is for houses where the rules below are not good enough.
  /** Every window by hand: side, middle, sill above the ground, width, height, panes across, panes up, colour of its shutters. Then the house gets no others. */
  windows?:[Side,number,number,number,number,number?,number?,number?][];
  /** Colours of the sashes and of the edge of the roof, where they are not the trim. */ sash?:number; fascia?:number;
  /** How high the lower wall reaches. */ split?:number;
  doorStyle?:'panel'|'glass'|'plain'; storm?:boolean; garageDoor?:[number,'panel'|'glass'|'plain'];
  /** steps: straight ahead, or at the end of the porch with the smaller or the larger number. */
  stoop?:{posts:'square'|'stone'|'none';colour?:number;rail:boolean;steps:'front'|'start'|'end';floor?:number};
  /** Narrow boards or little roofs along a wall: side, height, how deep, colour. */ ledges?:[Side,number,number,number][];
}
export interface Street {
  name:string; lat:number; lon:number; look:number; length:number; houses:House[];
  ways:['drive'|'walk',number,number[]][]; fences:['picket'|'rail'|'plank',number[]][];
}

const snow=0xdce7f6, iron=0x2c3032, oak=0x825434, glass=0x30414b;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const shade=(c:number,k:number)=>Math.min(255,(c>>16)*k)<<16|Math.min(255,((c>>8)&255)*k)<<8|Math.min(255,(c&255)*k);
const colours=new Map<number,THREE.Color>();
const sides:Side[]=['up','down','hill','town'];
const along=(s:Side)=>s==='hill'||s==='town', sign=(s:Side)=>s==='hill'||s==='up'?-1:1;
const open=(r:Roof)=>r.at(-1)==='open';
type Ground=(x:number,z:number)=>number;
type At=(x:number,y:number,z:number)=>P3;
function frame(h:House,y:number):At {
  if(!h.turn)return (x,v,z)=>[x,v+y,z];
  const [a,b,t]=h.turn, c=Math.cos(t*Math.PI/180), s=Math.sin(t*Math.PI/180);
  return (x,v,z)=>[a+x*c-z*s,v+y,b+x*s+z*c];
}
function face(at:At,s:Side,d:number):At {
  const n=sign(s);
  return along(s)?(x,y,z)=>at(x,y,d+n*z):(x,y,z)=>at(d+n*z,y,x);
}
function span(h:House,r:Roof,s:Side){
  const [a,b,c,d]=walls(r,h.roofs);
  return along(s)?[a,b,s==='hill'?c:d]:[c,d,s==='up'?a:b];
}
function level(r:Roof,x:number,z:number){
  const [a,b,c,d,k,h]=r, m=+r[6], top=+r[7];
  if(k==='flat')return h;
  if(k==='X')return mix(h,m,(x-a)/(b-a));
  if(k==='Z')return mix(h,m,(z-c)/(d-c));
  const u=k==='z'?x:z, y=u<m?mix(h,top,(u-(k==='z'?a:c))/(m-(k==='z'?a:c))):mix(top,+r[8],(u-m)/((k==='z'?b:d)-m));
  return k==='hip'?Math.min(y,mix(h,top,Math.min(x-a,b-x)/hip(r))):y;
}
const hip=(r:Roof)=>Math.min((r[1]-r[0])*.42,(r[3]-r[2])*.5);
const gable=(r:Roof,s:Side)=>r[4]===(along(s)?'z':'x');

// Write the faces straight into one buffer per finish. Even a window sash has
// scores of corners. Allocating a Three geometry for every stick stalls the ride.
class Faces {
  length=0;
  p:Float32Array; n:Float32Array; c:Float32Array;
  constructor(size=1536){
    this.p=new Float32Array(size);this.n=new Float32Array(size);this.c=new Float32Array(size);
  }
  grid:number[]=[]; info:number[]=[]; tint:number[]=[];
  reserve(){
    if(this.length===this.p.length){
      const grow=(a:Float32Array)=>{const b=new Float32Array(2*a.length);b.set(a);return b;};
      this.p=grow(this.p);this.n=grow(this.n);this.c=grow(this.c);
    }
    const start=this.length;this.length+=12;return start;
  }
  quad(col:number,a:P3,b:P3,c:P3,d:P3){
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
    const x=uy*vz-vy*uz,y=uz*vx-vz*ux,z=ux*vy-vx*uy,k=1/(Math.sqrt(x*x+y*y+z*z)||1);
    let t=colours.get(col);
    if(!t){t=new THREE.Color(col);colours.set(col,t);}
    const i=this.reserve(),p=this.p;
    p[i]=a[0];p[i+1]=a[1];p[i+2]=a[2];p[i+3]=b[0];p[i+4]=b[1];p[i+5]=b[2];
    p[i+6]=c[0];p[i+7]=c[1];p[i+8]=c[2];p[i+9]=d[0];p[i+10]=d[1];p[i+11]=d[2];
    for(let j=i;j<i+12;j+=3){
      this.n[j]=x*k;this.n[j+1]=y*k;this.n[j+2]=z*k;
      this.c[j]=t.r;this.c[j+1]=t.g;this.c[j+2]=t.b;
    }
  }
  // One step of a soft strip of ground or snow, between rows 1 and 2 of four. share: how much of colour `to` a point takes.
  strip(rows:P3[][],from:THREE.Color,to:THREE.Color,share:(row:number,k:number)=>number){
    const at=(r:number,k:number,j:number)=>{
      const q=rows[r],a=q[Math.max(0,k-1)],b=q[Math.min(q.length-1,k+1)],c=rows[r-1][k],d=rows[r+1][k];
      const x=(d[1]-c[1])*(b[2]-a[2])-(d[2]-c[2])*(b[1]-a[1]),y=(d[2]-c[2])*(b[0]-a[0])-(d[0]-c[0])*(b[2]-a[2]),z=(d[0]-c[0])*(b[1]-a[1])-(d[1]-c[1])*(b[0]-a[0]);
      const n=(y<0?-1:1)/(Math.hypot(x,y,z)||1),t=share(r,k);
      this.p.set(q[k],j);this.n[j]=x*n;this.n[j+1]=y*n;this.n[j+2]=z*n;
      this.c[j]=mix(from.r,to.r,t);this.c[j+1]=mix(from.g,to.g,t);this.c[j+2]=mix(from.b,to.b,t);
    };
    const [a,b]=rows[1],c=rows[2][0],up=(c[2]-a[2])*(b[0]-a[0])-(c[0]-a[0])*(b[2]-a[2])>0;
    for(let k=1;k<rows[1].length;k++){
      const j=this.reserve(),l=up?k-1:k,r=up?k:k-1;
      at(1,l,j);at(2,l,j+3);at(2,r,j+6);at(1,r,j+9);
    }
  }
  // A board seen from outside. Leave out its back where it meets the wall.
  box(f:At,col:number,x:number,y:number,z:number,w:number,h:number,deep:number,back=true){
    const l=x-w/2,r=x+w/2,u=y-h/2,v=y+h/2,i=z-deep/2,j=z+deep/2;
    const a=f(l,u,i),b=f(r,u,i),c=f(r,v,i),d=f(l,v,i),e=f(l,u,j),g=f(r,u,j),k=f(r,v,j),m=f(l,v,j);
    this.quad(col,e,g,k,m); if(back)this.quad(col,b,a,d,c);
    this.quad(col,a,e,m,d);this.quad(col,g,b,c,k);
    this.quad(col,m,k,c,d);this.quad(col,a,b,g,e);
  }
  panel(f:At,col:number,x:number,y:number,z:number,w:number,h:number){
    this.quad(col,f(x-w/2,y-h/2,z),f(x+w/2,y-h/2,z),f(x+w/2,y+h/2,z),f(x-w/2,y+h/2,z));
  }
  pane(f:At,s:Side,x:number,y:number,z:number,w:number,h:number,seed:number,modern=false){
    // FRONT's tangent runs to the left when looking out. Use a plaster cell
    // above the shop floor, cropped to the glass, with a distinct room per bay.
    const half=modern?.22+.14*(seed*5.3%1):.17+.08*(seed*5.3%1), low=modern?.3:seed*3.1%1<.5?.13:.23,high=modern?.78:.82;
    const dir=sign(s)*(along(s)?-1:1), v=f(x,y,z+1),o=f(x,y,z);
    let j=this.reserve();
    for(const [u,t] of [[-1,0],[1,0],[1,1],[-1,1]]){
      this.p.set(f(x+u*dir*w/2,y+t*h,z),j);this.n.set([v[0]-o[0],0,v[2]-o[2]],j);j+=3;
      this.grid.push(.5+u*half,1+(t?high:low));this.info.push(w/(2*half),h/(high-low),seed,3);
      this.tint.push(.45,.42,.38,(modern?35:32)/255);
    }
  }
  pack(){
    const attrs:Record<string,Float32Array>={position:this.p.slice(0,this.length),normal:this.n.slice(0,this.length)};
    if(this.grid.length){
      attrs.grid=new Float32Array(this.grid);attrs.tint=new Float32Array(this.tint);attrs.info=new Float32Array(this.info);
    }else attrs.color=this.c.slice(0,this.length);
    this.length=this.grid.length=this.info.length=this.tint.length=0;
    return attrs;
  }
}
class Parts {
  wood=new Faces(); stone=new Faces(); paint=new Faces(); white=new Faces(); windows=new Faces(); glow=new Faces(); road=new Faces();
  smoke:P3[]=[];
}

// Each pitch runs from a lower edge to the ridge. Hips narrow the high edge.
function pitches(r:Roof,put:(a:P3,b:P3,c:P3,d:P3,eave:boolean)=>void){
  const [l,h,p,q,k,y]=r,m=+r[6],t=+r[7],v=+r[8],i=k==='hip'?hip(r):0;
  if(k==='x'||k==='hip'){
    const A:P3=[l+i,t,m],B:P3=[h-i,t,m];
    put([l,y,p],[h,y,p],B,A,true);put([h,v,q],[l,v,q],A,B,true);
    if(i){put([l,v,q],[l,y,p],A,A,true);put([h,y,p],[h,v,q],B,B,true);}
  }else if(k==='z'){
    put([l,y,q],[l,y,p],[m,t,p],[m,t,q],true);put([h,v,p],[h,v,q],[m,t,q],[m,t,p],true);
  }else{
    const a:P3=[l,y,p],b:P3=[h,level(r,h,p),p],c:P3=[h,level(r,h,q),q],d:P3=[l,level(r,l,q),q];
    if(k==='X')y<m?put(d,a,b,c,true):put(b,c,d,a,true);
    else y>m?put(c,d,a,b,true):put(a,b,c,d,k!=='flat');
  }
}
function* roof(p:Parts,at:At,h:House,r:Roof,winter:boolean,seed:number){
  const [cover,colour]=h.cover, metal=cover==='seam'||cover==='iron', slab=cover==='shingle'?p.stone:p.paint, trim=h.fascia??h.trim;
  const sheets:[P3,P3,P3,P3,boolean][]=[];
  pitches(r,(...args)=>sheets.push(args));
  for(const [a,b,c,d,eave] of sheets){
    const w=Math.hypot(a[0]-b[0],a[2]-b[2]), depth=Math.hypot((d[0]+c[0]-a[0]-b[0])/2,(d[2]+c[2]-a[2]-b[2])/2);
    const f:At=(u,y,t)=>at(mix(mix(a[0],b[0],u),mix(d[0],c[0],u),t),mix(a[1],d[1],t)+y,mix(mix(a[2],b[2],u),mix(d[2],c[2],u),t));
    const A=f(0,0,0),B=f(1,0,0),C=f(1,0,1),D=f(0,0,1);
    const E=f(0,-.18,0),F=f(1,-.18,0),G=f(1,-.18,1),H=f(0,-.18,1);
    slab.quad(colour,A,B,C,D);p.wood.quad(shade(trim,.74),E,F,G,H);
    p.paint.quad(trim,E,F,B,A);p.paint.quad(trim,F,G,C,B);p.paint.quad(trim,H,E,A,D);
    if(r[4]==='flat'||r[4]==='X'||r[4]==='Z')p.paint.quad(trim,G,H,D,C);
    if(eave&&!h.modern&&r[4]!=='X'&&r[4]!=='Z'){
      const n=Math.ceil(w/.74);
      for(let j=0;j<n;j++)p.wood.box(f,shade(trim,.77),(j+.5)/n,-.225,.24/depth,.075/w,.12,.44/depth);
      if(seed%3===0)p.paint.box(f,shade(trim,.78),.5,-.1,-.045/depth,1,.105,.12/depth);
    }
    yield;
    if(metal){
      const n=Math.round(w/(cover==='seam'?.4:.125)), k=(cover==='seam'?.023:.033)/w;
      for(let j=1;j<n;j++){
        if(j%32===0)yield;
        const x=j/n, t=cover==='seam'?.047:.021, hue=shade(colour,.7+.24*hash(j,seed));
        slab.quad(hue,f(x-k,.002,0),f(x,.002+t,0),f(x,.002+t,1),f(x-k,.002,1));
        slab.quad(colour,f(x,.002+t,0),f(x+k,.002,0),f(x+k,.002,1),f(x,.002+t,1));
      }
    }else if(cover==='shingle'){
      const n=Math.ceil(depth/.18);
      for(let j=0;j<n;j++)slab.quad(shade(colour,.79+.25*hash(j,seed)),f(0,.025,j/n),f(1,.025,j/n),f(1,.002,(j+1)/n),f(0,.002,(j+1)/n));
    }
    if(r[4]!=='flat'&&c!==d)p.paint.box(f,colour,.5,.022,1,1,.075,.16/depth);
    if(!winter)continue;
    // A wind-scoured lip, with sections of metal exposed below the slide.
    const n=Math.ceil(w/.64),thick=.16+.15*hash(seed), slip=metal&&d[1]-a[1]>.7;
    let prev:P3[]=[];
    for(let j=0;j<=n;j++){
      if(j%16===15)yield;
      const u=j/n,k=hash(seed,j,3), y=thick+.035*k;
      const t=(slip?Math.max(0,Math.sin(u*9+seed)*.28+.065*k):0)-(.025+.05*k)/depth;
      const line=[f(u,.015,t),f(u,y*.52,t-.026/depth),f(u,y*.88,t+.024/depth),f(u,y,t+.12/depth),f(u,thick,1)];
      if(j)for(let i=0;i<4;i++)p.white.quad(i===0?0xb4c6dc:snow,prev[i],line[i],line[i+1],prev[i+1]);
      if(!j||j===n){
        p.white.quad(snow,line[0],line[1],line[2],line[3]);
        p.white.quad(snow,line[0],line[3],line[4],f(u,0,1));
      }
      if(eave&&t<=0&&k<.21){
        for(let i=0;i<3;i++){
          const x=u+i*.066/w, tip=f(x,-.17-.38*hash(i,j,seed),t);
          p.white.quad(0xbed5e4,f(x-.025/w,.08,t),f(x+.025/w,.08,t),tip,tip);
        }
      }
      prev=line;
    }
    if(r[4]==='flat'||r[4]==='X'||r[4]==='Z')p.white.quad(snow,D,C,f(1,thick,1),f(0,thick,1));
    yield;
  }
}

// The ends of a course follow the rake. Clip each end independently on an
// asymmetric gable. A lap leans out at its foot, with a dark return underneath.
function* siding(p:Parts,f:At,skin:Skin,l:number,r:number,lo:number,hi:number,top:(x:number)=>number,peak:number,seed:number){
  const [kind,col]=skin,m=kind==='lap'||kind==='batten'?p.paint:p.wood,log=kind==='log',shake=kind==='shake';
  const L=top(l),R=top(r),H=top(peak);
  if(hi<=lo||H<=lo)return;
  const edge=(x:number,y:number,t:number)=>y<=t?x:mix(x,peak,Math.min(1,(y-t)/(H-t||1)));
  if(kind==='lap'||shake||log){
    const step=log?.253:shake?.235:.156;
    for(let i=0;lo+i*step<hi-.001;i++){
      const a=lo+i*step,b=Math.min(hi,a+step),u=edge(l,a,L),v=edge(r,a,R),x=edge(l,b,L),z=edge(r,b,R);
      const c=shade(col,.93+hash(i,seed)*.1);
      if(log&&b-a>.22&&x===l&&z===r){
        const y=a+.12, left=l-.235-.06*(i%2),right=r+.235+.06*(i%2);
        let A=f(left,a,.01),B=f(right,a,.01);
        for(let j=1;j<=8;j++){
          const t=j*Math.PI/4,k=y-.12*Math.cos(t),d=.01+.12*Math.sin(t),C=f(left,k,d),D=f(right,k,d);
          if(j<=4)m.quad(c,A,B,D,C);
          const end=shade(0xbb8c5b,.85+.2*hash(i));
          m.quad(end,A,C,f(left,y,.01),f(left,y,.01));m.quad(end,B,D,f(right,y,.01),f(right,y,.01));A=C;B=D;
        }
      }else if(shake){
        const n=Math.max(1,Math.floor((v-u)/.29)+i%2);
        for(let j=0;j<n;j++){
          const start=j/n,end=(j+1)/n, foot=a-.014*hash(i,j);
          m.quad(shade(col,.81+.33*hash(i,j,seed)),f(mix(u,v,start),foot,.035),f(mix(u,v,end)-.006,foot,.035),f(mix(x,z,end)-.006,b,.006),f(mix(x,z,start),b,.006));
        }
      }else{
        m.quad(c,f(u,a,.033),f(v,a,.033),f(z,b,.007),f(x,b,.007));
        for(let k=m.length-6;k<m.length;k++)m.c[k]*=.73;
        m.quad(shade(c,.52),f(u,a,0),f(v,a,0),f(v,a,.03),f(u,a,.03));
      }
      if(i%(shake?2:6)===0)yield;
    }
  }else if(kind!=='stucco'){
    const n=Math.ceil((r-l)/(kind==='batten'?.36:kind==='timber'?.92:kind==='iron'?.12:.2));
    for(let j=0;j<n;j++){
      const u=mix(l,r,j/n),v=mix(l,r,(j+1)/n), y=Math.min(hi,top(u)),b=Math.min(hi,top(v));
      if(Math.min(y,b)<lo)continue;
      if(kind==='plank')m.quad(shade(col,.72+.48*hash(j,seed)),f(u,lo,.02),f(v-.008,lo,.02),f(v-.008,b,.02),f(u,y,.02));
      else if(kind==='iron')p.paint.quad(col,f(u,lo,.012),f(u+.04,lo,.04),f(u+.04,y,.04),f(u,y,.012));
      else if(j){
        const w=kind==='batten'?.027:.06;
        m.quad(col,f(u-w,lo,.052),f(u+w,lo,.052),f(u+w,y,.052),f(u-w,y,.052));
        for(const x of [u-w,u+w])m.quad(shade(col,.8),f(x,lo,0),f(x,lo,.052),f(x,y,.052),f(x,y,0));
      }
    }
  }
}
function windowAt(p:Parts,f:At,s:Side,h:House,x:number,y:number,w:number,t:number,seed:number,shutters:boolean|number=false,panes?:[number,number]){
  const modern=h.modern,c=h.trim,m=p.paint,k=modern?.062:.096, a=h.wall[0]==='log'?.144:.067;
  const sill=modern?c:shade(c,1.06), sash=h.sash??(modern?0x222729:shade(c,.79));
  m.panel(f,iron,x,y+t/2,a-.029,w+.1,t+.1);
  p.windows.pane(f,s,x,y,a,w,t,hash(seed,Math.round(x*10),Math.round(y*10)),modern);
  for(const j of [-1,1]){
    m.box(f,c,x+j*(w+k)/2,y+t/2,a,k,t+.02,.16,false);
    m.panel(f,sash,x+j*(w-.046)/2,y+t/2,a+.026,.046,t);
    if(shutters!==false){
      const u=x+j*(w/2+k+.2),colour=shutters===true?h.door?.[2]??oak:shutters;
      m.box(f,colour,u,y+t/2,.068,.36,t,.064,false);
      for(let i=1;i<t/.085;i++)m.panel(f,shade(colour,.61),u,y+i*.085,.113,.29,.017);
    }
  }
  m.box(f,sill,x,y-.042,a+.016,w+.31,.085,.23,false);
  m.box(f,c,x,y+t+.058,a,w+.26,.115,.17,false);
  if(!modern)m.box(f,c,x,y+t+.133,a+.012,w+.34,.038,.21,false);
  if(panes){
    const [n,q]=panes;
    for(const j of [0,1])m.panel(f,sash,x,y+j*t+(j?-.023:.023),a+.026,w,.046);
    for(let i=1;i<n;i++)m.panel(f,sash,x-w/2+w*i/n,y+t/2,a+.041,.044,t);
    // Where the two sashes meet the bar is thicker.
    for(let i=1;i<q;i++)m.panel(f,sash,x,y+t*i/q,a+.045,w,i*2===q?.052:.026);
  }else if(!modern){
    m.panel(f,sash,x,y+t/2,a+.041,w,.048);
    if(seed%3!==0)m.panel(f,sash,x,y+t/2,a+.048,.03,t);
  }
}
function lamp(p:Parts,f:At,x:number,y:number,floor:number,z:number){
  const m=p.paint,g=p.glow;
  m.box(f,iron,x,y,z,.15,.32,.1);
  m.box(f,iron,x,y+.155,z+.14,.25,.07,.27);
  m.box(f,iron,x,y-.155,z+.14,.19,.046,.21);
  m.box(f,0xffdf9c,x,y,z+.14,.15,.26,.15);
  g.box(f,0xffc477,x,y,z+.14,.167,.275,.167);
  for(const j of [-1,1])m.box(f,iron,x+j*.078,y,z+.219,.018,.28,.018);
  // Interpolate the falloff between rings. The floor pool stops at the wall.
  for(const ground of [false,true]){
    const point=(t:number,r:number)=>ground?f(x+1.26*r*Math.cos(t),floor+.016,.03+1.6*r*Math.sin(t)):f(x+1.35*r*Math.cos(t),y+1.37*r*Math.sin(t),z+.033);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/(ground?12:6),b=a+Math.PI/(ground?12:6);
      for(const [u,v,inner,outer] of [[0,.19,1,.41],[.19,.44,.41,.086],[.44,.7,.086,.012],[.7,1,.012,0]]){
        g.quad(0xffae59,point(a,u),point(a,v),point(b,v),point(b,u));
        for(let j=0;j<12;j++)g.c[g.length-12+j]*=(j<3||j>=9?inner:outer)*(ground?.48:.72);
      }
    }
  }
}
function entrance(p:Parts,f:At,s:Side,h:House,x:number,y:number,height:number,seed:number){
  const col=h.door![2],c=h.trim,z=h.wall[0]==='log'?.15:.065,m=p.paint,storm=h.storm??seed%4===1,style=h.doorStyle??'panel';
  m.box(f,shade(col,style==='panel'?.64:1),x,y+height/2,z,1.05,height,.08,false);
  for(const j of [-1,1]){
    m.box(f,c,x+j*.573,y+height/2,z,.125,height,.19,false);
    if(style==='panel')for(const a of [.25,.75])m.box(f,col,x+j*.214,y+a,z+.054,.375,.408,.043,false);
    if(storm)m.box(f,iron,x+j*.477,y+height/2,z+.111,.042,height,.045);
  }
  m.box(f,c,x,y+height+.075,z,1.32,.15,.2,false);
  if(style==='panel'){
    m.box(f,col,x,y+height*.74,z+.053,.88,height*.44,.04,false);
    p.windows.pane(f,s,x,y+height*.56,z+.078,.72,height*.36,hash(seed,43));
  }else if(style==='glass')p.windows.pane(f,s,x,y+.27,z+.052,.76,height-.42,hash(seed,43));
  if(storm)m.box(f,iron,x,y+1,z+.12,.96,.055,.04);
  m.box(f,0x463427,x+.37,y+.99,z+.099,.077,.25,.078);
  m.box(f,0xd2a768,x+.32,y+1,z+.16,.16,.047,.052);
  lamp(p,f,x+.85,y+1.77,y,z);
}
function garage(p:Parts,f:At,h:House,x:number,w:number,y:number,cellar:boolean){
  const m=p.paint,c=h.trim,t=cellar?2.05:2.32,[col,style]=h.garageDoor??[h.modern?0x533c2b:shade(c,.85),'panel'],n=Math.round(w/.78);
  m.box(f,iron,x,y+t/2,.046,w,t,.047,false);
  for(let j=0;j<5;j++){
    const b=y+t*(j+.5)/5;
    m.box(f,col,x,b,.084,w-.03,t/5-.013,.034,false);
    for(let i=0;i<n;i++){
      const u=x-w/2+(i+.5)*w/n;
      const light=style==='glass'||style==='panel'&&j===3;
      m.panel(f,light?glass:shade(col,.67),u,b,.123,w/n-.096,t/5-.121);
      if(!light)m.panel(f,col,u,b,.147,w/n-.15,t/5-.178);
    }
  }
  for(const j of [-1,1])m.box(f,c,x+j*(w/2+.063),y+t/2,.089,.129,t,.21,false);
  m.box(f,c,x,y+t+.08,.089,w+.26,.16,.21,false);
  m.box(f,iron,x,y+.74,.176,.28,.055,.065);
  lamp(p,f,x+w/2+.26,y+t-.2,y+.055,.068);
}

// On a compound house choose the outermost wall that actually spans the door.
function entry(h:House){
  if(!h.door)return -1;
  const [s,x]=h.door;
  let result=-1,best=-Infinity;
  h.roofs.forEach((r,i)=>{
    const [a,b,d]=span(h,r,s);
    if(!open(r)&&x>a&&x<b&&d*sign(s)>best){best=d*sign(s);result=i;}
  });
  return result;
}
function* wall(p:Parts,at:At,h:House,r:Roof,s:Side,door:boolean,seed:number,ground:Ground){
  const [l,b,d]=span(h,r,s),f=face(at,s,d), g=gable(r,s), m=p.wood,base=h.base[1],c=h.trim;
  const top=(u:number)=>level(r,along(s)?u:d,along(s)?d:u)-.155;
  const L=top(l),R=top(b),peak=g?+r[6]:L>R?l:b,H=top(peak), e=g?Math.min(L,R):H;
  const log=h.wall[0]==='log', concrete=h.base[0]==='concrete';
  const foot=concrete?0x948e86:h.base[0]==='brick'?0x915840:0x7c7469;
  const blocks:[number,number,number][]=[];
  for(const other of h.roofs)if(r!==other&&!open(other)){
    const [a,z,u]=span(h,other,s),v=span(h,other,sides[sides.indexOf(s)^1])[2];
    if(sign(s)*(u-d)>-.05&&sign(s)*(v-d)<.82&&a<b&&z>l)blocks.push([a-.25,z+.25,Math.max(...other.slice(5).filter((_,i)=>i!==1||other[4]==='X'||other[4]==='Z').map(Number))+.4]);
  }
  if(blocks.some(([x,z,y])=>x<=l&&z>=b&&y>=H))return;
  const hidden=[...blocks];
  p.stone.panel(f,foot,(l+b)/2,(base-3)/2,.003,b-l,base+3);
  if(!concrete){
    const n=Math.ceil((b-l)/(h.base[0]==='brick'?.31:.54));
    for(let j=0;j<Math.ceil((base+.4)/.215);j++){
      if(j%3===2)yield;
      for(let i=0;i<=n;i++){
        const a=mix(l,b,Math.max(0,i-(j%2)*.5)/n),z=mix(l,b,Math.min(n,i+1-(j%2)*.5)/n);
        if(z-a>.03)p.stone.panel(f,shade(foot,.65+.66*hash(i,j,seed)),(a+z)/2,base-.109-j*.215,.025,z-a-.014,.201);
      }
    }
  }
  const bg=log?0xb39977:shade(h.wall[1],h.wall[0]==='batten'?.93:.74);
  m.quad(bg,f(l,base,0),f(b,base,0),f(b,R,0),f(l,L,0));
  if(g)m.quad(bg,f(l,L,0),f(b,R,0),f(peak,H,0),f(peak,H,0));
  const split=h.lower?Math.min(h.split??3.02,H):base, end=g&&h.gable?e:H;
  if(h.lower?.[0]==='stucco')p.stone.panel(f,h.lower[1],(l+b)/2,(split+base)/2,.018,b-l,split-base);
  if(h.lower)yield* siding(p,f,h.lower,l,b,base,split,top,peak,seed);
  yield* siding(p,f,h.wall,l,b,split,end,top,peak,seed);
  if(g&&h.gable){
    yield* siding(p,f,h.gable,l,b,e,H,top,peak,seed);
    m.box(f,c,(l+b)/2,e,.027,b-l,.105,.06,false);
  }
  if(!log)for(const x of [l+.057,b-.057])m.box(f,c,x,(top(x)+base)/2,.032,.124,top(x)-base,.104,false);
  const board=(x:number,z:number)=>m.quad(c,f(x,top(x)-.16,.069),f(z,top(z)-.16,.069),f(z,top(z),.069),f(x,top(x),.069));
  if(g){board(l,peak);board(peak,b);}else board(l,b);
  yield;
  for(const [x,z] of h.chimney??[])if(Math.abs((along(s)?z:x)-d)<.87){
    const u=along(s)?x:z;blocks.push([u-.59,u+.59,Infinity]);
  }
  const floor=Math.min(base,Math.max(.14,Math.min(L,R)-2.53));
  const grade=(x:number)=>{ const [u,y,v]=f(x,0,.3);return ground(u,v)-y; };
  if(door){
    const x=h.door![1], y=Math.min(floor,top(x)-2.22);
    entrance(p,f,s,h,x,Math.max(.02,y),Math.min(2.1,top(x)-.22-Math.max(.02,y)),seed);
    blocks.push([x-.83,x+1.12,3]);
  }
  for(const [side,x,w,kind,index=0] of h.garage??[])if(side===s&&r===h.roofs[index]){
    const y=grade(x)+.045;
    garage(p,f,h,x,w,y,kind==='cellar');
    blocks.push([x-w/2-.22,x+w/2+.4,y+2.61]);
  }
  yield;
  if(h.windows){
    for(const [side,x,y,w,t,n=1,q=2,shutters=false] of h.windows)
      if(side===s&&x-w/2>l&&x+w/2<b&&y+t<top(x)&&!hidden.some(([a,z,k])=>x>a&&x<z&&y<k))windowAt(p,f,s,h,x,y,w,t,seed,shutters,[n,q]);
    return;
  }
  if(h.balcony?.[0]===s)blocks.push([h.balcony[1],h.balcony[2],3.01]);
  // Divide each uninterrupted run evenly. Keep upper bays tight under the ridge.
  for(let floorNo=0;floorNo<3;floorNo++){
    const y=floor+(h.modern?.52:.83)+floorNo*(e<5.5?2.62:2.82);
    if(y+.81>H)break;
    const attic=floorNo>0&&g&&Math.min(L,R)<y+1.25;
    let runs=[[l+.24,b-.24]];
    for(const [a,z,k] of blocks)if(k>y-.18)runs=runs.flatMap(([u,v])=>a>=v||z<=u?[[u,v]]:[[u,a],[z,v]].filter(([i,j])=>j-i>1));
    for(const [a,z] of runs){
      const n=attic&&H-y<2.8?1:Math.max(1,Math.round((z-a)/(h.modern?3.18:3.02)));
      for(let j=0;j<n;j++){
        const x=n===1&&attic&&peak>a+.6&&peak<z-.6?peak:mix(a,z,(j+.5)/n), w=Math.min((z-a)/n-.46,attic?1.04:h.modern?2.16:1.13+.21*(seed%3));
        if(w<.65)continue;
        let t=Math.min(h.modern?1.75:1.34,Math.min(top(x-w/2-.12),top(x+w/2+.12))-y-.42);
        if(door&&h.porch&&x+w/2>h.porch.from&&x-w/2<h.porch.to&&floorNo===0)t=Math.min(t,1.25);
        if(t<.62)continue;
        if(h.balcony?.[0]===s&&floorNo===1&&j===Math.floor(n/2)){
          windowAt(p,f,s,h,x,3.09,w,t+y-3.09,seed);
          p.paint.box(f,iron,x+w/2-.11,4,.147,.043,.23,.055);
          continue;
        }
        windowAt(p,f,s,h,x,y,w,t,seed,seed%4===0&&!log&&!attic&&!h.modern&&(z-a)/n>w+1.22);
      }
    }
    yield;
  }
}

function rail(p:Parts,f:At,a:number,b:number,y:number,d:number,c:number,winter:boolean){
  if(b-a<.26)return;
  const n=Math.ceil((b-a)/.18);
  for(let i=1;i<n;i++)p.wood.box(f,c,mix(a,b,i/n),y+.46,d,.046,.68,.046);
  for(const k of [.13,.81])p.wood.box(f,c,(a+b)/2,y+k,d,b-a,.08,.109);
  if(winter)p.white.box(f,snow,(a+b)/2,y+.884,d,b-a,.08,.126);
}
function objects(p:Parts,f:At,h:House,ground:Ground,door:number,y:number,l:number,b:number,from:number,to:number,winter:boolean){
  const m=p.wood;
  // Fit the entire seat or stack, even where the stoop barely spans the door.
  const spaces=[
    {a:from+.1,b:door-.87,deck:true},{a:door+.87,b:to-.1,deck:true},
    {a:l+.09,b:from-.13,deck:false},{a:to+.13,b:b-.09,deck:false},
  ];
  for(const item of h.things??[]){
    const w=item==='bench'?1.5:item==='wood'?1.27:item==='skis'?.54:.58;
    const slot=spaces.find(q=>q.b-q.a>=w);
    if(!slot)continue;
    const x=slot.b<=door?slot.b-w/2:slot.a+w/2;
    if(slot.b<=door)slot.b-=w+.08;
    else slot.a+=w+.08;
    const [u,v,z]=f(x,0,.4),level=slot.deck?y:ground(u,z)-v;
    const at:At=(x,y,z)=>f(x,level+y,z);
    if(item==='wood'){
      for(let j=0;j<5;j++)for(let i=0;i<7-j%2;i++){
        const u=x+(i-3+j%2*.5)*.17,v=.1+j*.15,d=.53+.046*hash(i,j);
        const cut=shade(0xc59159,.77+.37*hash(i,j)),bark=shade(0x62412a,.75+.5*hash(j,i));
        const end=(k:number,z:number)=>{
          const a=(k+.3*hash(i,j))*Math.PI/3;
          return at(u+.083*Math.cos(a),v+.084*Math.sin(a),z);
        };
        m.quad(cut,end(0,d),end(1,d),end(2,d),end(3,d));
        m.quad(cut,end(3,d),end(4,d),end(5,d),end(0,d));
        for(let k=0;k<3;k++)m.quad(bark,end(k,d),end(k+1,d),end(k+1,.09),end(k,.09));
      }
      if(winter)p.white.box(at,snow,x,.82,.38,1.23,.13,.59);
    }else if(item==='bench'){
      for(const i of [-1,1])m.box(at,iron,x+i*.53,.23,.49,.088,.46,.46);
      for(let j=0;j<4;j++)m.box(at,oak,x,.49,.285+j*.14,1.45,.074,.13);
      for(let j=0;j<3;j++)m.box(at,oak,x,.57+j*.127,.24,1.45,.115,.067);
    }else{
      const lean:At=(u,v,z)=>at(u+.085*v,v,z+.51-v*.18);
      if(item==='skis'){
        for(const j of [-1,1]){
          const u=x+j*.083,c=j<0?0xb6391e:0x296481;
          m.box(lean,c,u,.86,0,.134,1.72,.04);
          m.box(lean,c,u,1.76,.025,.122,.115,.078);
          for(const a of [.59,.91])m.box(lean,iron,u,a,.046,.112,.152,.093);
          for(const a of [.23,1.48])m.panel(lean,0xffde8f,u,a,.022,.135,.067);
        }
      }else{
        m.box(lean,0xc34a2e,x,.185,0,.46,.37,.078);m.box(lean,iron,x,.037,.04,.47,.06,.04);
        m.box(lean,oak,x,.82,.061,.044,1.12,.044);m.box(lean,iron,x,1.38,.06,.19,.058,.072);
      }
    }
  }
}
function porchRoof(h:House,r:Roof){
  if(h.porch||!h.door)return;
  const [s,x]=h.door,d=span(h,r,s)[2];
  return h.roofs.find(q=>{
    const [a,z,u]=span(h,q,s);
    return open(q)&&x>a&&x<z&&(u-d)*sign(s)>0;
  });
}
function* porch(p:Parts,at:At,h:House,r:Roof,winter:boolean,seed:number,ground:Ground){
  const [s,x]=h.door!, [l,b,d]=span(h,r,s),f=face(at,s,d), c=h.trim,m=p.wood;
  const outer=porchRoof(h,r);
  const [a,z,u]=outer?span(h,outer,s):[x-.87,x+.87,d+sign(s)*.8], deck=!!outer||!!h.porch;
  const {from,to,deep}=h.porch??{from:a,to:z,deep:Math.abs(u-d)};
  const floor=Math.min(h.base[1],Math.max(.14,Math.min(...[l,b].map(v=>level(r,along(s)?v:d,along(s)?d:v)))-2.685));
  const y=Math.min(floor,Math.max(.02,level(r,along(s)?x:d,along(s)?d:x)-2.375)),mid=(from+to)/2;
  // Steps lead straight from the door, or off one end of the deck.
  const own=h.stoop,plank=own?.floor??oak,end=!own||own.steps==='front'?0:own.steps==='end'?1:-1,edge=end>0?to:from;
  const [i,j,k]=end?f(edge+end*.3,0,deep/2):f(x,0,deep+.3),grade=ground(i,k)-j;
  m.box(f,shade(plank,.67),mid,y-.135,deep/2,to-from,.24,deep);
  m.box(f,shade(plank,.49),mid,y-.61,deep/2,to-from-.15,1,deep-.14);
  const boards=Math.ceil(deep/.155);
  for(let n=0;n<boards;n++)m.box(f,shade(plank,.88+.24*hash(n,seed)),mid,y-.027,deep*(n+.5)/boards,to-from,.054,deep/boards-.006);
  const steps=Math.max(1,Math.ceil((y-grade)/.17));
  for(let n=1;n<=steps;n++){
    const top=y-n*(y-grade)/(steps+1),v=n*.31-.155;
    const [u,q,w,t]=end?[edge+end*v,deep/2,.305,Math.min(1.46,deep-.2)]:[x,deep+v,1.46,.305];
    m.box(f,shade(plank,.68),u,(top+grade)/2-.23,q,w,top-grade+.38,t);
    m.box(f,shade(plank,1.04),u,top-.024,q,end?.335:1.54,.048,end?t+.08:.335);
  }
  if(h.porch){
    const q=d+sign(s)*(deep+.23),v=d-sign(s)*.09,A=sign(s)>0?y+3:y+2.56,B=sign(s)>0?y+2.56:y+3;
    yield* roof(p,at,h,along(s)?[from-.23,to+.23,Math.min(q,v),Math.max(q,v),'Z',A,B]:[Math.min(q,v),Math.max(q,v),from-.23,to+.23,'X',A,B],winter,seed);
  }
  if(outer&&gable(outer,s)){
    const high=+outer[7]-.18,peak=+outer[6],eave=outer[5]-.18;
    m.quad(c,f(from,eave,deep-.1),f(to,eave,deep-.1),f(peak,high,deep-.1),f(peak,high,deep-.1));
    m.box(f,c,mid,eave-.05,deep-.1,to-from,.16,.19);
    m.quad(h.wall[1],f(from,eave,.01),f(to,eave,.01),f(peak,high,.01),f(peak,high,.01));
  }
  yield;
  if(deck){
    const left=from+.11,right=to-.11,depth=deep-.13;
    const post=(v:number)=>{
      if(own?.posts==='none')return;
      const top=outer?level(outer,along(s)?v:u,along(s)?u:v)-.16:y+2.45,c=own?.colour??h.trim;
      m.box(f,c,v,(top+grade)/2-.2,depth,.158,top-grade+.4,.158);
      if(own?own.posts==='stone':h.base[0]==='stone'){
        p.stone.box(f,0x807568,v,y+.26,depth,.356,.58,.356);
        p.stone.box(f,0xa89985,v,y+.552,depth,.41,.066,.41);
        const taper:At=(x,t,z)=>f(v+x*(1-.34*t),y+.58+t,depth+z*(1-.34*t));
        m.box(taper,c,0,(top-y-.58)/2,0,.278,top-y-.58,.278);
      }
      for(const t of [y+.61,top-.2])m.box(f,c,v,t,depth,.225,.087,.225);
    };
    for(const [a,b] of end?[[left,right]]:[[left,x-.81],[x+.81,right]]){
      if(b-a<.56){post(a===left?left:right);continue;}
      const n=Math.ceil((b-a)/2.75);
      for(let i=0;i<=n;i++)post(mix(a,b,i/n));
      if(own?.rail!==false)rail(p,f,a,b,y,depth,own?.colour??c,winter);
    }
    if(!outer||!gable(outer,s))m.box(f,c,mid,(outer?level(outer,along(s)?mid:u,along(s)?u:mid):y+2.63)-.264,depth,to-from,.18,.18);
  }else for(const j of [-1,1])m.box(f,oak,x+j*.7,(grade+y)/2-.24,deep-.12,.14,y-grade+.48,.14);
  yield;
  objects(p,f,h,ground,x,y,l,b,from,to,winter);
}

function chimney(p:Parts,h:House,at:At,winter:boolean,seed:number){
  for(const [x,z,kind] of h.chimney??[]){
    const r=h.roofs.find(q=>x>=q[0]&&x<=q[1]&&z>=q[2]&&z<=q[3])??h.roofs[0];
    const y=level(r,x,z),t=Math.max(y+1.25,r[4]==='z'||r[4]==='x'?+r[7]+.46:y+1);
    const pipe=kind==='pipe',w=pipe?.22:kind==='brick'?.65:.91;
    const flash:At=(u,v,a)=>at(u,v+level(r,u,a),a);
    p.paint.box(flash,iron,x,.044,z,w+.29,.13,w+.29);
    if(pipe){
      for(let j=0;j<10;j++){
        const q=(i:number,b:number)=>at(x+.12*Math.sin(i*Math.PI/5),b,z+.12*Math.cos(i*Math.PI/5));
        p.paint.quad(iron,q(j,y-.2),q(j+1,y-.2),q(j+1,t),q(j,t));
      }
    }else{
      const col=kind==='brick'?0x944d36:0x847974;
      p.stone.box(at,shade(col,.59),x,(t+y-1)/2,z,w,t-y+1,w);
      for(let j=0;j<(t-y+.58)/.17;j++){
        const b=t-.09-.17*j;
        p.stone.box(at,shade(col,.88+.22*hash(j,seed)),x,b,z,w+.02,.157,w+.02);
        for(const side of sides){
          const f=face(at,side,(along(side)?z:x)+sign(side)*(w/2+.018));
          const u=(along(side)?x:z)+w*(j%2?.13:-.13);
          p.stone.panel(f,shade(col,.59),u,b,0,.016,.16);
        }
      }
      p.stone.box(at,shade(col,1.12),x,t-.144,z,w+.107,.115,w+.107);
    }
    p.paint.box(at,iron,x,t,z,w+.16,.11,w+.16);
    if(winter){
      p.white.box(at,snow,x,t+.11,z,w+.17,.14,w+.17);
      if(seed%3!==1)p.smoke.push(at(x,t+.17,z));
    }
    p.paint.box(at,iron,x,t+.13,z,.19,.16,.19);
  }
}
// Cut the cheeks off at the parent plane. The little ridge runs back to
// that same plane, so the two roof surfaces meet along a pair of valleys.
function* dormer(p:Parts,h:House,at:At,s:Side,x:number,w:number,winter:boolean,seed:number){
  const r=h.roofs[0],d=span(h,r,s)[2],n=sign(s),u=+r[6],t=+r[7];
  const height=(v:number)=>level(r,along(s)?x:v,along(s)?v:x);
  const a=height(d),y=Math.max(a+.48,Math.min(t-2.22,4.04)),z=mix(d,u,(y-a)/(t-a));
  const e=Math.min(y+1.52,t-.61),peak=Math.min(t-.15,e+w*.37),end=mix(d,u,(peak-a)/(t-a));
  const f=face(at,s,z),l=x-w/2,b=x+w/2;
  p.wood.panel(f,h.wall[1],x,(e+y)/2-.17,0,w,e-y+.18);
  p.wood.quad(h.wall[1],f(l,e-.08,0),f(b,e-.08,0),f(x,peak-.07,0),f(x,peak-.07,0));
  for(const k of [l,b]){
    p.wood.quad(h.wall[1],f(k,y-.15,0),f(k,e-.08,0),f(k,e-.08,(e-y)*(end-z)*n/(peak-y)),f(k,y-.15,0));
    p.paint.box(f,h.trim,k,(y+e)/2,.022,.085,e-y,.092);
  }
  windowAt(p,f,s,h,x,y+.29,Math.min(w-.48,1.55),Math.max(.48,e-y-.53),seed);
  const A=Math.min(end,z+n*.25),B=Math.max(end,z+n*.25);
  yield* roof(p,at,h,along(s)?[l-.14,b+.14,A,B,'z',e,x,peak,e]:[A,B,l-.14,b+.14,'x',e,x,peak,e],winter,seed);
}
function* build(p:Parts,h:House,ground:Ground,y:number,winter:boolean,seed:number){
  const at=frame(h,y),door=entry(h);
  for(const [i,r] of h.roofs.entries()){
    yield* roof(p,at,h,r,winter,seed);
    if(open(r)){
      if(door<0||porchRoof(h,h.roofs[door])!==r){
        const [l,b,a,d]=walls(r,h.roofs);
        const base=(x:number,z:number):P3=>{
          const [u,,v]=at(x,0,z);
          return [u,ground(u,v)+.057,v];
        };
        p.road.quad(winter?0x636369:0x8a8781,base(l,a),base(b,a),base(b,d),base(l,d));
        for(const x of [l,b])for(const z of [a,d]){
          const t=level(r,x,z)-.16;
          p.wood.box(at,h.trim,x,t/2-.5,z,.19,t+1,.19);
          p.stone.box(at,0x817b74,x,-.16,z,.31,1.08,.31);
        }
      }
    }else for(const s of sides){
      yield* wall(p,at,h,r,s,i===door&&s===h.door?.[0],seed,ground);
      yield;
    }
  }
  for(const [s,x,w] of h.dormers??[])yield* dormer(p,h,at,s,x,w,winter,seed);
  if(door>=0)yield* porch(p,at,h,h.roofs[door],winter,seed,ground);
  for(const [s,y,deep,colour] of h.ledges??[]){
    const [l,b,d]=span(h,h.roofs[0],s),f=face(at,s,d);
    p.paint.box(f,colour,(l+b)/2,y,deep/2,b-l+.06,.15,deep);
    if(winter)p.white.box(f,snow,(l+b)/2,y+.105,deep/2+.01,b-l+.02,.07,deep);
  }
  if(h.balcony){
    const [s,l,r]=h.balcony,f=face(at,s,span(h,h.roofs[0],s)[2]);
    p.wood.box(f,oak,(l+r)/2,2.92,.7,r-l,.18,1.4);
    rail(p,f,l,r,3,1.35,h.trim,winter);
    for(const x of [l,r]){
      p.wood.box(f,h.trim,x,3.42,1.35,.13,.92,.13);
      rail(p,(u,y,z)=>f(z,y,u),0,1.35,3,x,h.trim,winter);
    }
  }
  yield;
  chimney(p,h,at,winter,seed);
}

const pure=new THREE.Color(snow),grit=new THREE.Color(0xa3a9b5);
/** Soft noise from 0 to 1. */
function cloud(x:number,z:number){
  const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j,a=u*u*(3-2*u),b=v*v*(3-2*v);
  return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b);
}
/** Points along a line, close enough to bend with it: x, z, what lies to the side, metres from the start. */
function course(line:number[]):number[][]{
  const q:number[][]=[];
  let d=0;
  for(let i=2;i<line.length;i+=2){
    const x=line[i-2],z=line[i-1],a=line[i]-x,b=line[i+1]-z,l=Math.hypot(a,b),n=Math.ceil(l/.62);
    for(let k=i>2?1:0;k<=n;k++)q.push([x+a*k/n,z+b*k/n,0,0,d+l*k/n]);
    d+=l;
  }
  q.forEach((v,i)=>{const a=q[Math.max(0,i-1)],b=q[Math.min(q.length-1,i+1)],x=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(x,z)||1;v[2]=z/l;v[3]=-x/l;});
  return q;
}
function* yard(p:Parts,street:Street,ground:Ground,winter:boolean,home:(line:number[])=>boolean){
  for(const [kind,w,line] of street.ways){
    if(!home(line))continue;
    const drive=kind==='drive',r=w/2,m=Math.ceil(w/(drive?.42:.4)),lanes=Math.max(1,Math.round(w/3.4));
    const [bare,worn]=(drive?winter?[0x3b3d42,0xb9c1cd]:[0x716f6f,0x86827c]:winter?[0x74777b,0xcdd5e0]:[0xb3aea4,0x9d978b]).map(c=>new THREE.Color(c));
    const mid=course(line),end=mid.at(-1)![4],row=(q:number[],u:number,h:number):P3=>{const X=q[0]+q[2]*u,Z=q[1]+q[3]*u;return [X,ground(X,Z)+h,Z];};
    // Tyres keep two tracks open in each lane. Between them and along the edge the snow is trodden hard.
    const left=(q:number[],u:number)=>{
      const n=cloud(q[4]*.7+line[0],u*1.3+line[1]);
      if(!winter)return n*.7;
      if(!drive)return Math.min(1,.15+n*.75*(.4+Math.abs(u)/r));
      const lane=w/lanes,v=Math.abs((u+r)%lane-lane/2);
      return Math.min(1,Math.max(0,Math.abs(v-.78)-.16)*(1.1+2.2*n)+.5*Math.max(0,n-.62));
    };
    const top=mid.map(q=>Array.from({length:m+1},(_,k)=>row(q,w*(k/m-.5),.062)));
    yield;
    const four=<T>(a:T[],i:number)=>[a[Math.max(0,i-1)],a[i],a[i+1],a[Math.min(a.length-1,i+2)]];
    for(let i=0;i+1<mid.length;i++){
      p.road.strip(four(top,i),bare,worn,(q,k)=>left(mid[i+q-1],w*(k/m-.5)));
      if(i%4===3)yield;
    }
    if(!winter)continue;
    // What the shovel threw aside. It runs out before the steps and the street.
    for(const s of [-1,1]){
      const bank=mid.map(q=>{
        const d=q[4],e=Math.max(0,Math.min(1,d/1.3,(end-d)/1.3)),n=cloud(d*.8,s*9+line[1]),out=.2*cloud(d*.55+40,s*5+line[0]),h=e*(drive?.2+.27*n:.12+.17*n);
        return [[-.11,.066],[.04,.1],[.17+out*.5,h*.72],[.34+out,h],[.52+out,h*.78],[.86+out,-.05]].map(([u,y],k)=>row(q,s*(r+u),k<2?mix(.02,y,e):y-.04*(1-e)));
      });
      yield;
      for(let i=0;i+1<bank.length;i++){
        p.white.strip(four(bank,i),pure,grit,(_,k)=>k?k===1?.45:0:1);
        if(i%5===4)yield;
      }
    }
  }
  for(const [kind,line] of street.fences){
    if(!home(line))continue;
    const c=kind==='picket'?0xece7db:0x805e42;
    for(let i=2;i<line.length;i+=2){
      const x=line[i-2],z=line[i-1],a=line[i]-x,b=line[i+1]-z,len=Math.hypot(a,b),n=Math.ceil(len/2.3);
      const heights=Array.from({length:n+1},(_,j)=>ground(x+a*j/n,z+b*j/n));
      const f:At=(u,y,v)=>{
        const k=Math.max(0,Math.min(n-1,Math.floor(n*u/len)));
        return [x+(u*a+v*b)/len,y+mix(heights[k],heights[k+1],n*u/len-k),z+(u*b-v*a)/len];
      };
      for(let j=0;j<=n;j++){
        const u=j*len/n,l=len/n,h=kind==='plank'&&Math.abs(z+b*j/n)>18?1.62:.83;
        p.wood.box(f,c,u,h/2,0,.136,h+.12,.136);
        if(winter)p.white.box(f,snow,u,h+.094,0,.158,.073,.158);
        if(j===n)break;
        for(const t of [.22,h-.17])p.wood.box(f,c,u+l/2,t,0,l,.098,.074);
        if(winter)p.white.box(f,snow,u+l/2,h-.095,-.012,l,.068,.074);
        if(kind!=='rail'){
          const m=Math.ceil(l/(kind==='plank'?.168:.161));
          for(let k=0;k<m;k++){
            const d=u+l*(k+.5)/m,w=kind==='picket'?.092:l/m-.009;
            p.wood.box(f,shade(c,.86+.14*hash(k,j)),d,h/2,.055,w,h-.094,.041);
            if(kind==='picket'){
              const [a,b,e,g]=[d-w/2,d+w/2,.0345,.0755],lo=h-.047,hi=h+.04;
              p.wood.quad(c,f(a,lo,g),f(b,lo,g),f(d,hi,g),f(d,hi,g));p.wood.quad(c,f(b,lo,e),f(a,lo,e),f(d,hi,e),f(d,hi,e));
              // The two cut edges hold a little snow.
              const cut=winter?p.white:p.wood,tone=winter?snow:c;
              cut.quad(tone,f(b,lo,g),f(b,lo,e),f(d,hi,e),f(d,hi,g));cut.quad(tone,f(a,lo,e),f(a,lo,g),f(d,hi,g),f(d,hi,e));
            }
          }
        }
        yield;
      }
    }
  }
}

type Pack=ReturnType<Faces['pack']>;
const finishes=['wood','paint','stone','white','windows','glow','road'] as const;
type Detail=Partial<Record<typeof finishes[number],Pack>>;
let indices=new Uint16Array(0);
function geometry(parts:Pack[]){
  const g=new THREE.BufferGeometry(),count=parts.reduce((n,q)=>n+q.position.length/3,0);
  for(const key in parts[0]){
    const size=key==='grid'?2:key==='tint'||key==='info'?4:3;
    const a=parts.length===1?parts[0][key]:new Float32Array(count*size);
    if(parts.length>1){
      let i=0;
      for(const q of parts){a.set(q[key],i);i+=q[key].length;}
    }
    g.setAttribute(key,new THREE.BufferAttribute(a,size));
  }
  const wide=count>65535;
  if(count*1.5>indices.length||wide){
    const idx=wide?new Uint32Array(count*1.5):new Uint16Array(Math.min(98304,count*3));
    for(let j=0,k=0;k<idx.length;j+=4){
      idx[k++]=j;idx[k++]=j+1;idx[k++]=j+2;idx[k++]=j;idx[k++]=j+2;idx[k++]=j+3;
    }
    if(wide)return g.setIndex(new THREE.BufferAttribute(idx,1));
    indices=idx as Uint16Array<ArrayBuffer>;
  }
  g.setIndex(new THREE.BufferAttribute(indices.subarray(0,count*1.5),1));
  return g;
}
function model(g:THREE.BufferGeometry,m:THREE.Material){
  const o=new THREE.Mesh(g,m);
  o.castShadow=o.receiveShadow=!m.transparent;
  m.userData.frosted=true;
  return o;
}
function centre(h:House):P2 {
  const [l,r,a,b]=h.roofs[0],[x,,z]=frame(h,0)((l+r)/2,0,(a+b)/2);
  return [x,z];
}
interface Lot {
  h:House; x:number; z:number; y:number; seed:number; first:number; last:number; block:number;
  detail?:Detail; smoke?:P3[]; distance:number; dirty?:boolean;
}
// The distant street occupies a single buffer. Swap only its index when a
// house arrives. Keep the roof vertices in place for the jetpack height grid.
function distant(lots:Lot[],winter:boolean){
  const p=new Faces(lots.length*384);
  for(const lot of lots){
    const {h,y}=lot,at=frame(h,y);
    lot.first=p.length/2;
    for(const r of h.roofs){
      pitches(r,(a,b,c,d)=>p.quad(winter?snow:h.cover[1],at(...a),at(...b),at(...c),at(...d)));
      if(open(r))continue;
      const [l,b,u,v]=walls(r,h.roofs),k=h.wall[1];
      const L=at(l,-3,u),R=at(b,-3,u),B=at(b,-3,v),A=at(l,-3,v);
      const a=at(l,level(r,l,u),u),d=at(b,level(r,b,u),u),e=at(b,level(r,b,v),v),f=at(l,level(r,l,v),v);
      p.quad(k,L,R,d,a);p.quad(k,R,B,e,d);p.quad(k,B,A,f,e);p.quad(k,A,L,a,f);
      if(r[4]==='z'){
        const t=at(+r[6],+r[7],u),q=at(+r[6],+r[7],v);
        p.quad(k,a,d,t,t);p.quad(k,e,f,q,q);
      }else if(r[4]==='x'){
        const t=at(l,+r[7],+r[6]),q=at(b,+r[7],+r[6]);
        p.quad(k,f,a,t,t);p.quad(k,d,e,q,q);
      }
      if(r!==h.roofs[0])continue;
      for(const s of sides){
        const lo=along(s)?l:u,hi=along(s)?b:v;
        const wall=face(at,s,s==='hill'?u:s==='town'?v:s==='up'?l:b);
        for(const j of [.29,.71]){
          const x=mix(lo,hi,j);
          p.panel(wall,glass,x,1.51,.05,1.15,1.16);
          if(r[5]>5)p.panel(wall,glass,x,4.34,.05,1.15,1.16);
        }
      }
    }
    lot.last=p.length/2;
  }
  const g=geometry([p.pack()]),index=g.index!,original=index.array;
  index.array=original.slice();
  const o=model(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide}));
  function refresh(){
    let n=0;
    for(const q of lots)if(!q.detail){
      index.array.set(original.subarray(q.first,q.last),n);
      n+=q.last-q.first;
    }
    index.needsUpdate=true;g.setDrawRange(0,n);o.visible=n>0;
  }
  return {o,refresh};
}

export function street(o:THREE.Object3D,data:Street,winter:boolean,land:(x:number,z:number)=>number|null,rise:Ground=()=>0){
  const a=data.look*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const ground=(x:number,z:number)=>(land(o.position.x+c*x-s*z,o.position.z+s*x+c*z)??o.position.y)-o.position.y;
  const pavement=(x:number,z:number)=>ground(x,z)+Math.max(0,rise(o.position.x+c*x-s*z,o.position.z+s*x+c*z)-.03);
  const lots:Lot[]=data.houses.map((h,seed)=>{
    const [x,z]=centre(h);
    return {h,x,z,y:ground(x,z),seed,block:Math.max(0,Math.floor(x/58)),distance:Infinity,first:0,last:0};
  });
  const far=distant(lots,winter);
  o.add(far.o);
  // Defer even the material setup until someone needs the near houses.
  function* setup(){
    const glow=new THREE.MeshBasicMaterial({transparent:true,vertexColors:true,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false});
    glow.forceSinglePass=true;
    const surface=(k:'paint'|'stone'|'concrete')=>made([new THREE.BufferGeometry()],k).material as THREE.Material;
    const materials={wood:surface('stone'),stone:surface('concrete'),paint:surface('paint'),
      white:new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.92}),
      road:surface('concrete'),
      windows:new Facade().mesh().material as THREE.Material,glow};
    yield;
    const blocks=new Map<number,THREE.Group>();
    const puff=winter?vapour(lots.length):null;
    if(puff){puff.visible=false;o.add(puff);}
    const owners=new Map<number[],Lot>();
    for(const [, ,line] of data.ways)owners.set(line,nearest(line));
    for(const [,line] of data.fences)owners.set(line,nearest(line));
    function nearest([x,z]:number[]){
      const d=(q:Lot)=>(x-q.x)**2+(z-q.z)**2;
      return lots.reduce((q,b)=>d(q)<d(b)?q:b);
    }
    const parts=new Parts();
    function* change(q:Lot,drop:boolean){
      parts.smoke=[];
      const detail:Detail|undefined=drop?undefined:{};
      if(detail){
        yield* build(parts,q.h,ground,q.y,winter,q.seed);
        yield* yard(parts,data,pavement,winter,line=>owners.get(line)===q);
        for(const name of finishes)if(parts[name].length){
          detail[name]=parts[name].pack();yield;
        }
      }
      // Small batches keep uploads local to a few neighbours. Swap the finished
      // batch as a unit so even a slow frame never shows half a roof.
      const group=new THREE.Group(),old=blocks.get(q.block);
      const batch=lots.filter(b=>b.block===q.block);
      for(const name of finishes){
        const packs=batch.map(b=>(b===q?detail:b.detail)?.[name]).filter((v):v is Pack=>!!v);
        if(!packs.length)continue;
        const g=geometry(packs);
        g.boundingSphere=new THREE.Sphere(new THREE.Vector3(58*q.block+29,q.y,0),77);
        group.add(model(g,materials[name]));yield;
      }
      if(old){
        old.removeFromParent();
        for(const child of old.children)(child as THREE.Mesh).geometry.dispose();
      }
      q.detail=detail;q.smoke=parts.smoke;
      if(group.children.length){blocks.set(q.block,group);o.add(group);}
      else blocks.delete(q.block);
      if(!blocks.size)for(const m of Object.values(materials))m.dispose();
      far.refresh();
      if(puff){
        const pos=puff.geometry.getAttribute('position');
        let n=0;
        for(const lot of lots)for(const v of lot.smoke??[])for(let j=0;j<12;j++)pos.setXYZ(n++,...v);
        pos.needsUpdate=true;puff.geometry.setDrawRange(0,n);puff.visible=n>0;
      }
    }
    return {change,glow};
  }
  const init=setup();
  let ready:ReturnType<typeof init.next>['value'],work:Generator|undefined;
  return {
    fit(){
      const pos=far.o.geometry.getAttribute('position');
      for(const q of lots){
        const y=ground(q.x,q.z);
        if(Math.abs(y-q.y)<.005)continue;
        for(let j=q.first*2/3;j<q.last*2/3;j++)pos.setY(j,pos.getY(j)+y-q.y);
        pos.needsUpdate=true;q.y=y;q.dirty=true;
      }
    },
    visit(x:number,z:number,night:number){
      const u=x*c+z*s,v=z*c-x*s;
      if(!ready){
        if(Math.abs(v)>240||u< -220||u>data.length+240)return;
        ready=init.next().value;
        return;
      }
      const {change,glow}=ready;
      glow.opacity=night*1.3;
      if(!work){
        let best:Lot|undefined,drop:Lot|undefined;
        for(const q of lots){
          q.distance=(q.x-u)**2+(q.z-v)**2;
          if(q.detail&&q.distance>200**2&&(!drop||q.distance>drop.distance))drop=q;
          if((!q.detail||q.dirty)&&q.distance<170**2&&(!best||q.distance<best.distance))best=q;
        }
        if(best){best.dirty=false;work=change(best,false);}
        else if(drop)work=change(drop,true);
        else return;
      }
      const until=performance.now()+.72;
      do{if(work.next().done){work=undefined;break;}}while(performance.now()<until);
    },
  };
}
