import * as THREE from 'three';
import { group, type P3, type Parts } from '../kit';
import { Batch } from '../dicks/kitchen';
import { glass, solid } from '../dicks/parts';

// Heights here and in the shop are above the pavement at the statue. Turn Pine
// through a right angle so both streets can use the same profiles and reveals.
export const walk=.16, centre=-.35, cream=0xe5d4ad;
export const broadway=[-16.29,-9.8,-3.5,2.8,9.1,16.49], pine=[-38.69,-32.6,-26.2,-19.8,-13.4,-7,-.31];
export const levels=[-.59,-.36,0,.26,.49], sideLevels=[-1.23,-1.16,-1.06,-.91,-.77,-.66];
const steel=0x302c29, base=0xd1cec0, edge=0x504740, dark=0x211e1e, bone=0xefe2c9;
export class Wall extends Batch {
  face(k:number,l:number,r:number,b:number,t:number,z:number) {
    this.quad(k,[r,b,z],[l,b,z],[l,t,z],[r,t,z]);
  }
  // Horizontal section swept from left to right, with the underside first.
  course(l:number,r:number,b:number,z:number,t:number,v:number,k:number) {
    this.quad(k,[r,b,z],[l,b,z],[l,t,v],[r,t,v]);
  }
  rail(k:number,l:number,r:number,b:number,t:number,z:number,back=.09) {
    this.course(l,r,b,back,b,z,k); this.face(k,l,r,b,t,z); this.course(l,r,t,z,t,back,k);
  }
  post(k:number,x:number,w:number,b:number,t:number,z:number,back=.1) {
    const l=x-w/2,r=x+w/2;
    this.face(k,l,r,b,t,z);
    this.quad(k,[l,b,z],[l,b,back],[l,t,back],[l,t,z]);
    this.quad(k,[r,b,back],[r,b,z],[r,t,z],[r,t,back]);
  }
}
export function turn(g:THREE.BufferGeometry) {
  for(const key of ['position','normal']){
    const a=g.attributes[key].array, origin=key==='position'?-16.6:0;
    for(let i=0;i<a.length;i+=3){const x=a[i];a[i]=origin+a[i+2];a[i+2]=-x;}
  }
  return g;
}

function piers(b:Wall,xs:number[],floor:number[]) {
  for(const [i,x] of xs.entries()){
    const foot=Math.max(floor[i-1]??-2,floor[i]??-2)+.6;
    const top=xs===broadway&&i>=1&&i<=4?5.2:8.1;
    for(const [y,h,w,z,k] of [[-3,foot-.11,.38,-.226,base],[foot-.11,foot,.38,-.226,base],[foot,top,.31,-.16,cream]]){
      const u=h===foot?.31:w, v=h===foot?-.16:z;
      b.quad(k,[x+w,y,z],[x-w,y,z],[x-u,h,v],[x+u,h,v]);
      for(const s of [-1,1]){
        const line=(a:number,f:number,d:number,g:number):P3[]=>[[x+s*a,y,f],[x+s*d,h,g]];
        const span=([a,c]:P3[],[e,j]:P3[])=>s===1?b.quad(k,a,c,j,e):b.quad(k,e,j,c,a);
        const side=line(w+.046,z+.046,u+.046,v+.046);
        span(line(w,z,u,v),side);
        span(side,line(w+.046,.19,u+.046,.19));
      }
    }
    // Joints are narrow enough to disappear from the opposite pavement.
    for(let y=foot+.30;y<top-.04;y+=.30) b.face(0xb6a88e,x-.31,x+.31,y-.007,y,-.171);
  }
}

function lower(b:Wall,tile:Wall,red:Wall,far:Wall,panes:Wall,l:number,r:number,y:number,door:boolean,side:boolean,paint:boolean) {
  const x=(l+r)/2, w=r-l, sill=y+.6;
  b.rail(steel,l,r,3.55,3.75,-.065,.24);
  red.face(paint?0xc5202b:0x433933,l,r,3.75,4.13,-.045);
  b.rail(0x4a3931,l,r,4.13,5.08,-.073,.22);
  b.rail(dark,l,r,5.08,5.2,-.095,-.073);
  b.course(l,r,5.2,-.073,5.2,.23,dark);
  for(const h of [4.16,5.035]) b.rail(edge,l,r,h,h+.025,-.1,-.06);
  if(!door)for(let i=0;i<3;i++){
    const a=l+w*i/3+.081;
    b.face(0x392f2a,a,a+w/3-.162,4.24,4.97,-.084);
    b.face(0x443e38,a+.05,a+w/3-.212,4.31,4.90,-.095);
  }
  const n=door?3:4;
  for(let i=0;i<=n;i++){
    const u=l+w*i/n;
    b.post(dark,u,.06,door&&i>0&&i<n?.08:sill,3.55,-.026,.133);
    if(i>0&&i<n) b.post(steel,u,.068,3.73,4.15,-.089,.011);
  }
  b.rail(steel,l,r,3.01,3.09,-.011,.115);
  for(let i=0;i<n;i++){
    const a=l+i*w/n,c=a+w/n,entry=door&&i===1;
    if(entry){
      tile.rail(0xa79e8c,a,c,-3,.08,-.21,.28);
      b.rail(steel,a,c,.065,.22,-.009,.149);
      b.rail(steel,a,c,2.34,2.43,-.009,.149);
      b.post(steel,x,.089,.22,2.34,-.009,.147);
      for(const s of [-1,1]) b.post(edge,x+s*.018,.018,.24,2.32,-.032,.007);
    }else{
      tile.face(base,a,c,-3,sill-.063,-.121);
      tile.rail(bone,a,c,sill-.063,sill,-.157,-.051);
      b.rail(dark,a,c,sill,sill+.058,-.051,.139);
    }
    const low=entry?.16:sill+.021;
    if(!side){
      // Broad values of the displays soften the change to clear glass on approach.
      const studio=door&&i===2;
      far.face(studio?0x8c8373:entry?0x363433:0x56514a,a,c,low,studio?2.98:2.04,.092);
      far.face(0x393839,a,c,studio?2.98:2.04,3.55,.092);
    }
    else{
      panes.face(0x667575,a,c,low,3.55,.062);
      b.face(0x292727,a,c,low-.12,3.6,.395);
      for(const h of [.64,1.04,1.47]) b.rail(0x453e36,a,c,h+y,h+y+.06,.23,.41);
    }
  }
}

// The clear opening is narrower than the arch by the moulding on either side.
function arch(b:Wall,x:number) {
  const section=[[0,.18],[0,-.075],[.065,-.075],[.065,-.132],[.176,-.132],[.176,-.18],[.31,-.18],[.31,0]];
  const point=(i:number,[u,z]:number[]):P3=>{
    const a=Math.PI*i/24;
    return [x-(2.84+u)*Math.cos(a),5.2+(2.5+u)*Math.sin(a),z];
  };
  for(let i=0;i<24;i++){
    for(let j=1;j<section.length;j++){
      const a=section[j-1],c=section[j];
      b.quad(j%2?0xc9b999:j===4?cream:bone,point(i+1,a),point(i,a),point(i,c),point(i+1,c));
    }
    const a=point(i,section[7]),c=point(i+1,section[7]);
    b.quad(cream,c,a,[a[0],8.1,0],[c[0],8.1,0]);
  }
}

function upper(b:Wall,tile:Wall,p:Wall,l:number,r:number,round:boolean) {
  const x=(l+r)/2,w=r-l;
  if(round)arch(tile,x);
  else {
    tile.rail(cream,l,r,7.7,8.1,-.04,.27);
    for(const s of [-1,1])b.post(steel,x+s*(w/2-.045),.09,5.2,7.7,-.007,.125);
  }
  p.face(0x76848c,l,r,5.2,7.7,.103);
  for(let i=1;i<12;i++){
    const u=w*(i/12-.5), top=round?5.2+2.5*Math.sqrt(1-(u/2.84)**2):7.7;
    b.post(steel,x+u,i%4?.032:.082,5.2,top+.026,i%4?.043:.016,.119);
  }
  for(const h of [5.78,6.41,7.06,7.67]){
    if(round&&h>7.6)continue;
    const a=round?2.84*Math.sqrt(1-((h-5.2)/2.5)**2):w/2, d=h===5.78?.047:.019;
    b.rail(h===5.78?edge:steel,x-a,x+a,h-d,h+d,.031,.132);
  }
}

function crown(b:Wall,l:number,r:number,side:boolean) {
  // The two sweeps ease into the straight runs, including the drip and the coping.
  const path=[l],rise=(x:number)=>side?0:.5+.5*Math.cos(Math.PI*Math.min(1,Math.max(0,(Math.abs(x-centre)-2.58)/1.38)));
  if(!side)for(const s of [-1,1])for(let i=0;i<=8;i++)path.push(centre+s*(2.58+(s<0?8-i:i)*1.38/8));
  path.push(r);
  const profile=[[8.1,0],[8.39,0],[8.39,-.09],[8.47,-.09],[8.47,0],[9.01,0],[9.01,-.128],[9.12,-.128],[9.2,-.235],[9.3,-.235],[9.3,-.054],[9.64,-.054],[9.64,-.174],[9.8,-.174],[9.8,.43],[9.28,.43]];
  for(let i=1;i<path.length;i++) {
    const a=path[i-1],c=path[i];
    const at=(x:number,j:number):P3=>{
      const [h,z]=profile[j];return [x===l&&!side?x+z:x===r&&side?x-z:x,h+(j>4&&j<15?rise(x):0),z];
    };
    for(let j=1;j<profile.length;j++) b.quad(j===6||j===12?0xb9aa91:j===9||j===13?bone:cream,at(c,j-1),at(a,j-1),at(a,j),at(c,j));
  }
}

function* street(parts:Parts,glassParts:Parts,far:Wall,side:boolean) {
  const b=new Wall(),tile=new Wall(),red=new Wall(),p=new Wall(),xs=side?pine:broadway,floor=side?sideLevels:levels;
  piers(tile,xs,floor);
  yield;
  for(let i=0;i<floor.length;i++){
    const l=xs[i]+.31,r=xs[i+1]-.31;
    lower(b,tile,red,far,p,l,r,floor[i],!side&&i===2,side,!side||i>=4);
    upper(b,tile,p,l,r,!side&&i>0&&i<4);
    yield;
  }
  const l=xs[0]-.31,r=xs.at(-1)!+.31;
  if(!side)for(const [a,c] of [[-10.11,-9.8],[9.1,9.41]]) tile.face(cream,a,c,5.2,8.1,0);
  crown(tile,l,r,side);
  b.face(0x222226,l,r,5.05,8.42,3.1);
  b.course(side?l:l+3.13,r,7.88,3.12,7.88,.12,0x4e4941);
  b.course(side?l:l+3.13,r,5.12,.16,5.12,3.12,0x312d29);
  yield;
  const out=[...b.finish({rough:.42,metal:.18}),...tile.finish({rough:.365}),...red.finish({rough:.27,metal:.12})];
  parts.push(...(side?out.map(turn):out));glassParts.push(side?turn(p.geometry()):p.geometry());
}

function roof(parts:Parts){
  const b=new Wall(),gravel=new Wall(),brick=new Wall();
  brick.quad(0xbfb9aa,[-16.6,-3,39],[16.8,-3,39],[16.8,9.72,39],[-16.6,9.72,39]);
  brick.quad(0xc3bdb1,[16.8,-3,39],[16.8,-3,0],[16.8,9.72,0],[16.8,9.72,39]);
  b.box(0xaeaba0,.39,9.74,38.84,32.80,.12,.43);
  b.box(0xaeaba0,16.63,9.74,19.5,.42,.12,38.12);
  b.face(0x938e86,-16.51,16.49,9.25,9.69,38.7);
  b.quad(0x938e86,[16.46,9.25,.36],[16.46,9.25,38.72],[16.46,9.69,38.72],[16.46,9.69,.36]);
  for(const x of [-12,-6,5,11]){
    b.box(dark,x,6.23,39.026,2.53,1.79,.096);
    b.box(0x414743,x,6.23,39.076,2.37,1.63,.038);
    for(const i of [-1,0,1]) b.box(steel,x+i*.59,6.23,39.115,.053,1.67,.024);
    b.box(steel,x,6.4,39.135,2.41,.058,.034);
  }
  gravel.course(-16.38,16.63,9.3,.23,9.3,38.82,0x8b867e);
  for(const x of [-8,6]){
    b.box(0x544f49,x,9.42,13,4.55,.36,7.7);
    for(const s of [-1,1]){
      const l=x+Math.min(0,s*2.22), r=l+2.22, a=s<0?9.59:10.21,c=s<0?10.21:9.59;
      b.quad(0x688086,[l,a,9.22],[l,a,16.78],[r,c,16.78],[r,c,9.22]);
      for(let j=0;j<=6;j++){
        const z=9.22+j*1.26;
        b.quad(0xc2bbae,[l,a+.035,z-.04],[l,a+.035,z+.04],[r,c+.035,z+.04],[r,c+.035,z-.04]);
      }
      const z=13+s*3.78;
      b.tri(0x6d706d,[x-s*2.22,9.57,z],[x+s*2.22,9.57,z],[x,10.21,z]);
    }
    b.box(0xaca99d,x,10.22,13,.14,.13,7.68);
  }
  for(const x of [-9,-4,1]){
    b.box(0x565752,x,9.39,26,2.77,.24,3.21);
    b.box(0xa39f94,x,9.95,26,2.62,1.02,3);
    b.box(0xc3c0b7,x,10.48,26,2.71,.11,3.12);
    b.spin(x,10.51,26,[[.99,0,0],[.99,.12,0x676962],[.91,.14,0xcecabc],[0,.14,0x484a48]],14);
    for(let i=-3;i<=3;i++) b.box(0x848786,x+.22*i,10.68,26,.039,.039,2*Math.sqrt(.85-(.22*i)**2));
  }
  b.box(0x94948b,-1,9.76,26.5,16,.61,.82);
  b.box(0xb1ab9b,9,10.52,28,4.25,2.6,6.24);
  b.box(0x787972,9,11.86,28,4.53,.18,6.52);
  b.box(0x565850,8.5,10.39,24.86,1.19,2.24,.09);
  parts.push(...brick.finish({skin:'brick'}),...gravel.finish({skin:'plaster'}),...b.finish({rough:.49,metal:.22}));
}

// Each visit has its own visibility and generator. The static shell can share
// its buffers when Seattle is loaded again, like the materials at the drive-in.
let model:THREE.Group | undefined;
function* front(){
  if(model)return model.clone();
  const parts:Parts=[],panes:Parts=[],far=new Wall();
  yield* street(parts,panes,far,false);yield;
  yield* street(parts,panes,far,true);yield;
  roof(parts);yield;
  const shell=solid(parts);yield;
  const upper=glass(panes), closed=solid(far.finish({rough:.32,night:.08}));
  shell.name='Showroom';upper.name='Factory glass';closed.name='Distant windows';
  for(const m of [shell,upper,closed])m.position.y=walk;
  model=group(shell,upper,closed);
  return model.clone();
}

/** Puts the house in the place of the plain block, then the shop inside while somebody is near. A little with each picture. */
export function house(o:THREE.Object3D){
  let work:Generator<void,THREE.Group>|null=front(),asked=false,shell:THREE.Group|undefined,detail:THREE.Group|undefined;
  return (d:number)=>{
    if(shell&&!asked&&d<=70){
      asked=true;
      const {material}=shell.children[0] as THREE.Mesh;
      import('./shop').then(m=>{work=m.shop(material);}).catch(e=>{console.warn('1600 Broadway',e);setTimeout(()=>{asked=false;},15000);});
    }
    if(work&&(!shell||d<=70))for(const start=performance.now();performance.now()-start<.46;){
      const next=work.next();
      if(!next.done)continue;
      work=null;
      if(shell)detail=next.value;
      else {
        shell=next.value;
        for(const m of [...o.children]){o.remove(m);(m as THREE.Mesh).geometry.dispose();}
      }
      o.add(next.value);
      break;
    }
    if(shell&&detail){detail.visible=d<=60;shell.children[2].visible=!detail.visible;}
  };
}
