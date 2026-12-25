import * as THREE from 'three';
import { group, type P3, type Parts } from '../kit';
import { detail } from './ornament';
import { glass } from '../dicks/parts';
import { broadway, centre, levels, walk, Wall } from './house';

const oak=0xad8053,wood=0x795235,ink=0x343233,paper=0xeee6d5,kraft=0xbb996f,tin=0x9e9d91;
const colours=[0x805751,0xae7762,0xbc9764,0xc5b993,0xb2ae93,0x708579,0x5c747a,0x68778a,0x87808e,0xbc9990];
const light=(x:number,y:number,z:number)=>(.72+.21*Math.max(0,1-z/.6)+.07*Math.sin(4*x+y))*(.83+.17*Math.min(y,1));

// All the long thin things in the window lean a little, including the brushes.
function stick(b:Wall,k:number,a:P3,c:P3,r:number,t=r,n=5){
  const point=([x,y,z]:P3,j:number,d:number):P3=>{
    const u=d*Math.cos(j*2*Math.PI/n),v=d*Math.sin(j*2*Math.PI/n);
    return Math.abs(c[1]-a[1])>Math.abs(c[2]-a[2])?[x+u,y,z+v]:[x+u,y-v,z];
  };
  if(c[1]-a[1]<-Math.abs(c[2]-a[2])||c[2]-a[2]<-Math.abs(c[1]-a[1])){[a,c]=[c,a];[r,t]=[t,r];}
  for(let j=0;j<n;j++) b.quad(k,point(a,j,r),point(c,j,t),point(c,j+1,t),point(a,j+1,r));
}

function brushes(b:Wall,x:number,y:number,z:number,n:number){
  b.spin(x,y,z,[[.056,0,0],[.066,.139,tin],[.068,.154,0xc7b99e],[0,.154,ink]],8);
  for(let i=0;i<n;i++){
    const angle=2.4*i,h=.27+.037*Math.sin(7*i);
    const at=(u:number):P3=>[x+.35*(u-.03)*Math.sin(angle),y+u,z+.35*(u-.03)*Math.cos(angle)];
    stick(b,i%2?wood:oak,at(.136),at(h),.006,.009,4);
    stick(b,tin,at(h),at(h+.036),.009,.012,4);
    stick(b,i%3?ink:wood,at(h+.036),at(h+.08),.012,.004,4);
  }
}
function* studio(parts:Parts){
  const cloth=new Wall();let b=new Wall();
  // Roll and continuous sweep. The lowest part catches the light from the door.
  const profile=[[.61,.83],[.62,.97],[.68,1.09],[.79,1.17],[.94,1.2],[1.35,1.2],[1.9,1.2],[2.55,1.2],[3.08,1.2]];
  for(let i=1;i<profile.length;i++)for(let j=0;j<8;j++){
    const l=.285+.3*j,[y,z]=profile[i-1],[h,v]=profile[i];
    cloth.course(l,l+.3,y,z,h,v,0xebe1cc);
  }
  for(let i=0;i<12;i++){
    const p=(x:number,j:number):P3=>[x,3.08+.102*Math.cos(j*Math.PI/6),1.305+.102*Math.sin(j*Math.PI/6)];
    cloth.quad(paper,p(.285,i),p(.285,i+1),p(2.685,i+1),p(2.685,i));
  }
  for(const x of [.29,2.68])b.box(ink,x,3.35,1.31,.026,.57,.034);
  yield;
  for(const [x,z,w,h,y,k] of [[1.57,.57,.71,1.15,1.23,0xfffaee],[.91,.36,.53,.69,.98,0xf1e6cc],[2.16,.67,.49,.86,1.1,0xead5aa]]){
    yield;
    const top=y+h+.14;
    for(const s of [-1,1])stick(b,oak,[x+s*w*.41,.6,z],[x+s*.043,top-.18,z+.19],.029,.024,4);
    stick(b,wood,[x,.6,z+.43],[x,top-.15,z+.21],.026,.025,4);
    b.box(oak,x,top-.2,z+.18,.066,.41,.058);
    b.box(wood,x,y-.026,z+.025,w+.094,.055,.19);
    b.box(oak,x,y+h+.012,z+.114,.18,.047,.117);
    // A slight backward rake leaves a strip of the canvas edge visible from below.
    const l=x-w/2,r=x+w/2;
    for(let i=0;i<3;i++)cloth.course(l,r,y+h*i/3,z-.051+.042*i,y+h*(i+1)/3,z-.009+.042*i,k);
    cloth.course(l,r,y+h,z+.075,y+h,z+.118,0xd7c7aa);
    for(const s of [-1,1]){
      const u=x+s*w/2, v=z-.051;
      const a:P3=[u,y,v],c:P3=[u,y+h,v+.126],d:P3=[u,y+h,v+.169],e:P3=[u,y,v+.043];
      if(s===1)b.quad(k,a,c,d,e);else b.quad(k,e,d,c,a);
    }
  }
  parts.push(...b.finish({day:.087,night:.15},light));b=new Wall();
  yield;
  const u=1.973;
  b.spin(u,.6,.294,[[.154,.443,0],[.162,.48,wood],[0,.48,oak]],12);
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3;
    stick(b,wood,[u+.168*Math.cos(a),.6,.294+.168*Math.sin(a)],[u+.107*Math.cos(a),1.059,.294+.107*Math.sin(a)],.019);
  }
  brushes(b,u,1.08,.294,9);
  yield;
  const wash=(x:number,y:number)=>.49+.51/(1+1.21*(x-1.13)**2+.95*(y-1.16)**2);
  parts.push(...cloth.finish({day:.18,night:.33,rough:.88},wash),...b.finish({day:.087,night:.15},light));
  yield;
}

function pads(b:Wall,x:number,y:number,z:number,n:number) {
  for(let i=0;i<n;i++){
    const u=x+.014*(i%2),v=z+.012*(i%2),h=y+i*.023;
    b.rail(i%3?paper:kraft,u-.122,u+.122,h-.012,h+.023,v-.084,v+.084);
    b.face(i%2?ink:wood,u-.122,u+.122,h+.009,h+.021,v-.106);
  }
}
function* desk(parts:Parts){
  const b=new Wall();
  for(const x of [-2.33,-1.56])for(const z of [.48,.99])stick(b,wood,[x,.6,z],[x,1.45,.71],.04,.04,4);
  b.box(oak,-1.945,1.39,.71,1.02,.067,.12);
  b.course(-2.49,-1.4,1.303,.34,1.61,1.105,oak);
  b.course(-2.32,-1.65,1.367,.446,1.594,1.013,paper);
  b.box(wood,-1.945,1.312,.339,1.1,.075,.042);
  b.box(ink,-1.953,1.36,.377,.47,.017,.023);
  pads(b,-1.65,.60,.274,5); pads(b,-2.01,.6,.221,3);
  yield;
  const x=-2.796;
  for(let j=0;j<3;j++){
    const h=.677+j*.122;
    b.box(kraft,x,h,.28,.396,.085,.04);
    for(const s of [-1,1]) b.box(oak,x+s*.19,h,.545,.038,.109,.45);
  }
  for(let i=0;i<6;i++){
    const h=.67+.41*Math.abs(Math.sin(i*8));
    b.spin(x+(i%3-1)*.112,.6,i<3?.397:.56,[[.047,0,0],[.047,h,i%3?paper:kraft],[.031,h,0xe1d0af],[.029,h-.09,wood],[0,h-.09,ink]],8);
  }
  parts.push(...b.finish({day:.08,night:.12,rough:.69},light));
}

function stock(b:Wall,x:number,y:number,z:number,type:number,seed:number){
  const hue=(i:number)=>colours[(seed+i)%10];
  if(type===0){
    for(let j=0;j<6;j++){
      const u=x+(j-2.5)*.05;
      b.spin(u,y,z,[[.014,0,0],[.014,.027,ink],[.024,.046,tin],[.022,.101,paper],[.021,.132,hue(j)],[.014,.182,paper]],5);
      b.box(tin,u,y+.186,z,.041,.014,.017);
    }
  }else if(type===1){
    for(let j=-1;j<=1;j++)b.spin(x+j*.107,y,z,[[.049,0,0],[.049,.066,hue(j+1)],[.049,.103,paper],[.052,.129,ink],[0,.129,tin]],7);
  }else if(type===2) pads(b,x,y,z,3+seed%3);
  else if(type===3)brushes(b,x,y,z,5);
  else if(type===4){
    b.box(paper,x,y+.13,z,.261,.28,.043);
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)b.face(hue(i+3*j),x-.103+.073*i,x-.04+.073*i,y+.041+.069*j,y+.1+.069*j,z-.035);
  }else if(type===5){
    for(let i=-1;i<2;i++){
      const u=x+i*.094;
      b.box(i?kraft:paper,u,y+.107,z,.082,.234,.06);
      for(let j=0;j<4;j++) b.face(hue(j+2),u-.03+.016*j,u-.019+.016*j,y+.055,y+.182,z-.041);
    }
  }else{
    b.box(wood,x,y+.122,z,.263,.29,.062);
    b.face(paper,x-.121,x+.121,y+.012,y+.258,z-.045);
  }
}
function* shelf(parts:Parts,x:number,floor:number,i:number){
  const frame=new Wall(),n=3+i%3,bottom=floor+.057,z=.365+.057*(i%3);
  for(const s of [-1,1])frame.box(ink,x+s*.792,floor+n*.167-.005,z,.038,n*.334+.01,.372);
  for(let j=0;j<n;j++){
    const y=bottom+j*.322,k=(i*3+j*5)%7,b=new Wall();
    frame.box(0x63544a,x,y-.022,z,1.563,.043,.399);
    frame.face(0xc0ac8b,x-.77,x+.77,y-.033,y-.019,z-.211);
    for(let m=0;m<4;m++){
      if(m===2)yield;
      const kind=j===n-1&&m===1?3:k===3?6:(m<2?k:(k+2)%7);
      stock(b,x+(m-1.5)*.37,y,z-.062,kind===3&&j<n-1?5:kind,i+j*7+m);
    }
    parts.push(...b.finish({day:.072,night:.1,rough:.57},light));
    yield;
  }
  parts.push(...frame.finish({night:.075},light));
}

// A counter and racks of stretched linen in the line of sight through the doors.
function* aisle(parts:Parts){
  const counter=new Wall();
  counter.box(0x8f7353,-.38,.48,3.96,3.58,1.02,.91);
  counter.box(0x54463d,-.38,1.012,3.96,3.74,.085,1.04);
  for(const x of [-1.86,-.94,.02,.98])counter.face(0xad926e,x-.33,x+.33,.15,.86,3.493);
  for(const x of [-1.833,-1.5])pads(counter,x,1.055,3.692,4);
  parts.push(...counter.finish({day:.057,night:.085},light));
  yield;
  for(const x of [-12.94,-6.62,-.35,5.95,12.91]){
    const b=new Wall();
    for(let j=0;j<6;j++){
      const u=x-.71+j*.285,h=1.91+.29*Math.sin(j*4+x),z=5.51+.037*j;
      b.box(j%3?0xcbc2aa:0xafa48e,u,h/2,z,.271,h+.048,.081);
      b.face(kraft,u-.127,u+.127,h-.298,h-.211,z-.054);
    }
    parts.push(...b.finish({day:.063,night:.09},light));
    yield;
  }
}
function* room(parts:Parts,panes:Wall){
  const b=new Wall(),back=new Wall(),lamp=new Wall(),off=new Wall();
  b.course(-16.16,16.59,-.013,.15,-.013,7.3,0x78695b);
  b.course(-16.37,16.59,3.61,7.3,3.61,.126,0x928876);
  for(const s of [-1,1]) {
    const x=s<0?-16.18:16.58;
    b.quad(0x51483e,[x,-.61,3.7-s*3.61],[x,-.61,3.7+s*3.61],[x,3.61,3.7+s*3.61],[x,3.61,3.7-s*3.61]);
  }
  // Close the two returns at the stone step, below the shop window.
  for(const s of [-1,1]){
    const x=centre+s*2.84/3;
    b.quad(0x897966,[x,-.6,.011-s*.148],[x,-.6,.011+s*.148],[x,.6,.011+s*.148],[x,.6,.011-s*.148]);
  }
  for(let i=0;i<5;i++){
    const l=broadway[i]+.31,r=broadway[i+1]-.31,y=levels[i]+.6;
    for(const [a,c] of i===2?[[l,centre-2.84/3],[centre+2.84/3,r]]:[[l,r]]){
      b.box(0x8e7961,(a+c)/2,y-.6,.809,c-a,1.2,1.3);
      panes.face(0x81908e,a,c,y+.03,3.55,.062);
    }
    for(let j=0;j<3;j++){
      const a=l+(r-l)*j/3,x=(l+r)/2;
      back.face(0xc0ae91,a-(j?0:.31),a+(r-l)/3+(j===2?.31:0),-.25,3.61,7.3);
      for(let m=0;m<3;m++){
        const z=1.19+m*2.36;
        b.box(0x655e54,a+.91,3.555,z,1.61,.08,.131);
        (j===m?lamp:off).box(0xf5dbac,a+.91,3.505,z,1.52,.045,.052);
      }
      if(j!==1)b.box(0x605447,x+(j-1)*1.82,.878,5.72,.74,1.8,2.06);
    }
    yield;
  }
  panes.face(0x738487,centre-2.84/3,centre+2.84/3,.16,3.55,.062);
  parts.push(...b.finish({day:.043,night:.07,rough:.89},light));
  yield;
  parts.push(...back.finish({day:.046,night:.1}),
    ...lamp.finish({day:.36,night:.5}),...off.finish({day:.36,night:.034}));
  yield;
}

// Direct sunlight only reaches the first few inches of the displays. Keep the
// warm light of the closed shop independent of this falloff in daylight.
function* shade(parts:Parts){
  for(const {attributes:{position:p,color:c,stuff:f}} of parts){
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i), y=p.getY(i);
      const k=.26+.33*Math.max(0,1-z/.6)+.085*Math.min(1,y*.6);
      c.setXYZ(i,c.getX(i)*k,c.getY(i)*k,c.getZ(i)*k);
      f.setY(i,f.getY(i)/k);
    }
    yield;
  }
}

// Spread the final copy over several frames too. All the pieces already
// carry the five attributes of the shell's solid material.
function* merge(parts:Parts){
  const g=new THREE.BufferGeometry(), n=parts.reduce((sum,p)=>sum+p.attributes.position.count,0);
  for(const [key,attr] of Object.entries(parts[0].attributes)){
    const size=attr.itemSize,data=new Float32Array(n*size);
    let i=0,mark=0;
    for(const p of parts){
      const a=p.attributes[key].array;
      data.set(a,i);i+=a.length;
      if(i-mark>24576){mark=i;yield;}
    }
    g.setAttribute(key,new THREE.BufferAttribute(data,size));
    yield;
  }
  return g;
}

export function* shop(material:THREE.Material|THREE.Material[]){
  const parts:Parts=[],panes=new Wall();
  yield* room(parts,panes);yield* studio(parts);yield* desk(parts);yield;
  for(const i of [0,1,3,4])for(let j=0;j<3;j++){
    const x=(broadway[i]+broadway[i+1])/2+(j-1)*(i===4?2.13:1.78);
    yield* shelf(parts,x,levels[i]+.6,i*3+j);
  }
  yield* aisle(parts);
  yield* shade(parts);
  yield* detail(parts);
  const display=new THREE.Mesh(yield* merge(parts),material);
  display.receiveShadow=true;display.name='Art supplies';
  yield;
  const windows=glass([panes.geometry()]);windows.name='Shop glass';
  const o=group(display,windows);o.position.y=walk;return o;
}
