import { ShapeUtils, Vector2 } from 'three';
import type { P3, Parts } from '../kit';
import { broadway, centre, cream, levels, pine, sideLevels, turn, Wall } from './house';

const ivory=0xf0e2c6,shade=0xb6a184,iron=0x242324;
function shield(b:Wall){
  const ring=(i:number,r:number,z:number):P3=>{
    const a=i*Math.PI/16;
    return [centre+r*.41*Math.cos(a),10.08+r*.56*Math.sin(a),z];
  };
  for(let i=0;i<32;i++){
    b.tri(0xe6d4b5,[centre,10.08,-.367],ring(i+1,.78,-.35),ring(i,.78,-.35));
    for(const [r,z,u,v,k] of [[.78,-.35,.88,-.416,shade],[.88,-.416,1,-.398,ivory],[1,-.398,1.04,-.06,cream]])
      b.quad(k,ring(i,r,z),ring(i+1,r,z),ring(i+1,u,v),ring(i,u,v));
  }
  for(const s of [-1,1])for(let i=0;i<13;i++){
    const a=.25+i*.22;
    const at=(u:number,v:number,z:number):P3=>[centre+s*(.504+v)*Math.sin(a+u),10.08-(.618+v)*Math.cos(a+u),z];
    const p=at(.04,.025,-.37), tip=at(.19,.075,-.302),foot=at(-.14,-.015,-.29);
    const leaves=[foot,at(0,.113,-.261),tip,at(.05,-.041,-.288)];
    if(s>0)leaves.reverse();
    for(let j=0;j<4;j++)b.tri(j%2?cream:ivory,p,leaves[j],leaves[(j+1)%4]);
  }
}
function* relief(parts:Parts,side:boolean){
  const xs=side?pine:broadway,ys=side?sideLevels:levels;
  if(!side){const b=new Wall();shield(b);yield;parts.push(...b.finish({rough:.42}));yield;}
  for(let i=0;i<xs.length;i++){
    const stone=new Wall();
    const x=xs[i],foot=Math.max(ys[i-1]??-2,ys[i]??-2)+.6;
    const top=!side&&i>0&&i<5?5.2:8.1;
    for(let y=foot,j=0;y<top-.01;y+=.3,j++){
      const k=[0xdcd3bb,0xe5d4ad,0xe2d5b9,0xe1d1b3,0xdfd3b8][(i*7+j*9+Math.floor(j/3))%5];
      const h=Math.min(y+.293,top);
      stone.face(k,x-.30,x+.30,y,h,-.172);
      if(h>3.51&&h<4.11)stone.face(0xd4c6a9,x+.064,x+.097,y,h,-.182);
    }
    if(!i){parts.push(...stone.finish({rough:.36}).map(g=>side?turn(g):g));yield;continue;}
    const l=xs[i-1]+.31,r=x-.31,sill=ys[i-1]+.6;
    for(const [a,c] of !side&&i===3?[[l,centre-2.84/3],[centre+2.84/3,r]]:[[l,r]]){
      for(let j=0;j<4;j++){
        const y=sill-.071-j*.3;
        stone.face(0xaaa69b,a,c,y-.008,y,-.132);
        for(let u=a+.3+.3*(j%2);u<c;u+=.6)stone.face(0xb6b2a7,u-.007,u,y-.3,y-.008,-.132);
      }
    }
    for(const y of [8.21,8.525,8.896])stone.face(0xcabc9e,l-.31,r+.31,y,y+.009,-.013);
    for(let u=l;u<r;u+=.6)stone.face(0xcabc9e,u,u+.009,8.22,8.39,-.013);
    for(const h of [8.55,8.85])stone.rail(ivory,l,r,h,h+.028,-.046,-.003);
    for(const u of [l,r])stone.post(ivory,u,.035,8.55,8.878,-.057,.005);
    if(!side&&i>=2&&i<=4)for(let j=1;j<18;j++){
      const a=j*Math.PI/18, p=(q:number,t:number):P3=>[(l+r)/2+(2.84+q)*Math.cos(t),5.2+(2.5+q)*Math.sin(t),-.19];
      stone.quad(0xb8aa91,p(.18,a),p(.18,a+.004),p(.305,a+.004),p(.305,a));
    }
    parts.push(...stone.finish({rough:.36}).map(g=>side?turn(g):g));
    yield;
  }
  const l=xs[0]-.31,r=xs.at(-1)!+.31;
  for(let a=l;a<r-.01;a+=4.8){
    const b=new Wall();
    for(let j=0;j<30;j++){
      const u=a+.16*j;
      if(u+.14>r)break;
      const rise=side?0:.5+.5*Math.cos(Math.PI*Math.min(1,Math.max(0,(Math.abs(u+.07-centre)-2.58)/1.38)));
      const y=8.89+rise;
      for(const s of [-1,1]){
        const x=u+.073*s+.074;
        const v=u+.074;
        b.quad(s<0?0xd9c7a8:ivory,[Math.max(v,x),y,s>0?-.014:-.064],[Math.min(v,x),y,s>0?-.064:-.014],
          [Math.min(v,x),y+.128,s>0?-.064:-.014],[Math.max(v,x),y+.128,s>0?-.014:-.064]);
      }
    }
    const ribs=b.finish({rough:.4});
    parts.push(...(side?ribs.map(turn):ribs));
    yield;
  }
}

function* fittings(parts:Parts,side:boolean){
  for(const x of side?pine:broadway){
    const b=new Wall(),bulb=new Wall();
    b.box(iron,x,3.97,-.185,.136,.237,.074);
    // Sweep the arm along a quarter circle into the collar of the shade.
    const at=(i:number,j:number):P3=>{
      const a=i*Math.PI/12,t=j*Math.PI/3,r=.16+.018*Math.sin(t);
      return [x+.018*Math.cos(t),3.896+r*Math.cos(a),-.354-r*Math.sin(a)];
    };
    b.box(iron,x,4.056,-.28,.033,.033,.16);
    for(let i=0;i<6;i++)for(let j=0;j<6;j++)b.quad(iron,at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1));
    b.spin(x,3.9,-.514,[[.156,-.166,0],[.16,-.143,iron],[.087,-.081,0x383735],[.047,-.015,iron],[.044,.027,iron],[0,.027,0x484439]],12);
    bulb.spin(x,3.9,-.514,[[0,-.184,0],[.074,-.158,0xffdb97],[.15,-.15,0xfff1c8]],12);
    const out=[...b.finish({metal:.41,rough:.32}),...bulb.finish({day:.21,night:1.72})];
    parts.push(...(side?out.map(turn):out));
    yield;
  }
  if(side)return;
  const b=new Wall();
  for(const s of [-1,1]){
    const x=centre+.129*s;
    b.spin(x,.87,-.087,[[0,0,0],[.018,0,iron],[.018,.533,0xa49276],[0,.533,iron]],8);
    for(const y of [.922,1.352]) b.box(iron,x,y,-.027,.046,.046,.125);
    for(const y of [.38,1.98]) b.box(0x665d52,centre+.878*s,y,-.03,.049,.155,.04);
  }
  parts.push(...b.finish({metal:.6,rough:.33}));
  const lamps=new Wall();
  for(const x of [-6,10])lamps.box(0xffd5a0,x,7.27,2.67,1.28,.044,.118);
  parts.push(...lamps.finish({night:.49}));
}

// Upright outlines on a ten-unit grid. Holes in a letter follow the slash.
const type:Record<string,string>={
  B:'0 0 0 10 4.3 10 5.8 9.6 6.7 8.6 6.9 7.2 6.4 6 5.4 5.3 6.6 4.7 7.2 3.3 7 1.8 6.2 .7 4.6 0/1.6 8.6 1.6 5.9 4 5.9 5 6.3 5.3 7.4 4.9 8.3 4 8.6/1.6 4.5 1.6 1.4 4.2 1.4 5.2 1.8 5.6 3 5.2 4 4.2 4.5',
  L:'0 0 0 10 1.6 10 1.6 1.5 6.2 1.5 6.2 0',I:'0 0 0 10 1.6 10 1.6 0',
  C:'8 7.5 6.4 7.1 5.5 8.3 4.1 8.7 2.7 8.2 1.9 7 1.6 5 1.9 3 2.7 1.8 4.2 1.3 5.7 1.8 6.5 3.2 8.1 2.8 7.2 1.1 5.7 .2 4 0 2.1 .5 .6 2 0 4 0 6 .6 8 2.1 9.5 4 10 5.8 9.8 7.1 9',
  K:'0 0 0 10 1.6 10 1.6 5.3 6 10 8 10 4 5.8 8.2 0 6.2 0 2.9 4.6 1.6 3.3 1.6 0',
  a:'0 3.5 .4 5.5 1.6 6.8 3 7.2 4.9 6.4 4.9 7 6.3 7 6.3 0 4.9 0 4.9 .7 3 0 1.5 .4 .4 1.6/1.5 3.5 2 2 3.1 1.3 4.4 1.9 4.9 3.5 4.4 5.2 3.1 5.8 2 5.2',
  r:'0 0 0 7 1.4 7 1.4 5.9 2.4 6.9 4 7.2 4 5.6 2.8 5.5 1.9 4.7 1.5 3.5 1.5 0',
  t:'1.3 9 2.8 9.5 2.8 7 4.3 7 4.3 5.7 2.8 5.7 2.8 1.7 3.3 1.3 4.4 1.3 4.4 0 2.5 0 1.3 1 1.3 5.7 0 5.7 0 7 1.3 7',
  m:'0 0 0 7 1.4 7 1.4 6.3 2.5 7.1 4 7.1 5.1 6 6.6 7.1 8.3 7 9.6 5.5 9.6 0 8.1 0 8.1 5 7.4 5.8 6.5 5.7 5.6 4.6 5.6 0 4.1 0 4.1 5 3.4 5.8 2.5 5.7 1.5 4.6 1.5 0',
  e:'6.4 3.1 1.5 3.1 2 1.8 3.3 1.2 4.5 1.5 5 2.2 6.3 1.8 5.3 .5 3.4 0 1.5 .4 .4 1.7 0 3.5 .5 5.5 1.8 6.8 3.3 7.2 5 6.8 6.1 5.4/1.5 4.3 4.9 4.3 4.3 5.5 3.2 5.9 2 5.5',
  i:'0 0 0 7 1.5 7 1.5 0|0 8.4 0 10 1.5 10 1.5 8.4',l:'0 0 0 10 1.5 10 1.5 0',
  s:'0 1.9 1.4 2.2 2 1.4 3.6 1.3 4.3 2 3.8 2.6 1 3.5 .2 4.3 .1 5.5 .9 6.7 2.6 7.2 4.6 6.9 5.7 5.4 4.3 5 3.5 5.9 2.1 5.9 1.5 5 2.1 4.5 4.5 3.9 5.8 2.7 5.6 1.1 4.6 .3 2.9 0 1 .4',
  1:'0 8 2.4 10 3.8 10 3.8 0 2.2 0 2.2 8 0 6.5',
  6:'6.4 8 4.9 7.6 4.3 8.5 3.1 8.6 2 7.6 1.5 5.2 3 6.4 5 6.2 6.5 4.9 6.8 3.2 6.4 1.5 5 .3 3.3 0 1.4 .6 .3 2.1 0 5 .4 7.6 1.5 9.3 3.4 10 5.4 9.6/1.6 3.3 2.1 1.9 3.4 1.3 4.7 1.9 5.2 3.3 4.7 4.7 3.4 5.2 2.1 4.7',
  0:'0 5 .3 7.5 1.5 9.4 3.4 10 5.3 9.4 6.5 7.5 6.8 5 6.5 2.5 5.3 .6 3.4 0 1.5 .6 .3 2.5/1.6 5 1.8 2.8 2.4 1.7 3.4 1.3 4.4 1.7 5 2.8 5.2 5 5 7.2 4.4 8.3 3.4 8.7 2.4 8.3 1.8 7.2',
};
function* letters(parts:Parts,text:string,k:number,y:number,h:number,z:number,back:number){
  const glyphs=[...text].map(c=>{
    const paths=type[c]?.split('|').map(s=>s.split('/').map(t=>{
      const a=t.split(' ').map(Number),p:Vector2[]=[];
      for(let i=0;i<a.length;i+=2)p.push(new Vector2(a[i],a[i+1]));
      return p;
    }))??[];
    return {paths,w:Math.max(0,...paths.flat(2).map(p=>p.x))+(c===' '?4:1.5)};
  });
  const scale=h/10;
  let x=centre+scale*(glyphs.reduce((s,g)=>s+g.w,0)-1.5)/2;
  for(const {paths,w} of glyphs){
    const b=new Wall();
    for(const [outer,...holes] of paths){
      const at=(p:Vector2,d=z):P3=>[x-p.x*scale,y+p.y*scale,d];
      const points=[outer,...holes].flat();
      for(const [i,j,l] of ShapeUtils.triangulateShape(outer,holes))b.tri(k,at(points[i]),at(points[j]),at(points[l]));
      for(const a of [outer,...holes]){
        if(ShapeUtils.isClockWise(a)===(a===outer))a.reverse();
        a.forEach((p,i)=>{const q=a[(i+1)%a.length];b.quad(k,at(p),at(p,back),at(q,back),at(q));});
      }
    }
    if(paths.length)parts.push(...b.finish({day:.075,night:.235,rough:.36}));
    x-=scale*w;
    yield;
  }
}
export function* detail(parts:Parts){
  for(const side of [false,true]){yield* relief(parts,side);yield* fittings(parts,side);}
  yield* letters(parts,'BLICK',0xfff9e8,4.462,.55,-.155,-.065);
  yield* letters(parts,'art materials',0xf35236,4.204,.23,-.139,-.065);
  yield* letters(parts,'1600',0xfff9ea,2.53,.253,.037,.052);
}
