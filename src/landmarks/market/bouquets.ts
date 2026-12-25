import * as THREE from 'three';
import { mergeAttributes } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash, tint } from '../../shared/geo';
import { flood, made, type P2, type P3 } from '../kit';
import { promenade, tables } from '../pikeplace';
import { angle, Batch, type Land, type Tick } from './batch';

// The arcade and the outdoor counters run at slightly different angles.
function street(x: number, z: number): P2 {
  const [u,v]=promenade.at(x,z);
  return [u*0.96126-v*0.27564,u*0.27564+v*0.96126];
}

const colours=[0xbd2343,0xffbd1e,0xfff3db,0xf34e36,0xed7397,0xffae16,0xffc4a0,0xb54974];
function flower(b: Batch, kind: number, k: number, x: number, y: number, z: number, turn: number, tilt: number) {
  const r=[0.067,0.072,0.06,0.055][kind], c=Math.cos(tilt), s=Math.sin(tilt);
  const p=(a: number, w: number, h: number): P3=>{
    const v=w*Math.sin(a);
    return [x+r*w*Math.cos(a),y+r*(h*c+v*s),z+r*(v*c-h*s)];
  };
  const light=tint(k,0xfff3cc,0.31), dark=tint(k,0x58102a,0.42);
  const n=[9,10,6,5][kind], root=p(0,0,kind===3?-1.26:-0.68);
  const centre=p(0,0,[0.86,0.42,0.21,0.54][kind]);
  for(let i=0;i<n;i++){
    const a=turn+angle(i,n), d=Math.PI/n;
    if(kind===0){
      // Scalloped petals curl in towards the heart of a dahlia.
      const l=p(a-d,0.92,0), q=p(a+d,0.92,0), tip=p(a,0.81,i%2?0.59:0.73);
      b.tri(dark,root,l,q);
      b.tri(k,l,tip,q);
      b.tri(i%2?k:light,l,centre,tip);
      b.tri(dark,tip,centre,q);
    }else if(kind===3){
      const l=p(a-d,0.89,-0.22), q=p(a+d,0.89,-0.22), tip=p(a,0.69,0.96);
      b.tri(dark,root,l,q);
      b.tri(k,l,tip,q);
      b.quad(i%2?light:k,centre,q,tip,l);
    }else{
      const lily=kind===2, w=lily?0.22:0.49;
      const l=p(a-d,w,0.1), q=p(a+d,w,0.1);
      b.tri(lily?0xeb9c35:0x5b3018,l,centre,q);
      b.tri(dark,root,l,q);
      const tip=p(a,1,lily?0.72:0.12);
      b.quad(i%3?k:light,l,p(a-d*0.86,0.79,0.28),tip,q);
    }
  }
}

function finish(b: Batch) {
  const g=b.geometry(false);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

function bouquet(type: number, seed: number) {
  const b=new Batch();
  const rnd=()=>hash(seed++), phase=rnd()*6.28, h=0.36+rnd()*0.065;
  b.spin(0x647370,0,0,0,[[0.106,0],[0.14,0.178]],8);
  b.spin(0xb5c1b9,0,0,0,[[0.14,0.178],[0.145,0.201]],8);
  const point=(a: number,r: number,v: number): P3=>[r*Math.cos(a),v,r*Math.sin(a)];
  const edge=(a: number)=>point(a,0.198,h+0.051*Math.sin(3*a+phase));
  for(let i=0;i<8;i++){
    const a=angle(i,8), d=a+Math.PI/4;
    const l=point(a,0.089,0.201), q=point(d,0.089,0.201);
    b.quad(0x26382d,point(a,0.145,0.201),l,q,point(d,0.145,0.201));
    b.quad(i%3?0xf8efdc:0xdacdbb,l,edge(a),edge(d),q);
    b.tri(0x274631,edge(a),[0,h+0.074,0],edge(d));
    b.quad(i%2?0x527331:0x789046,point(a,0.08,h),point(a,0.163,h+0.069),point(a+0.31,0.22,h+0.054+0.087*rnd()),point(a+0.6,0.158,h+0.051));
  }
  for(let i=0;i<7;i++){
    const a=phase+angle(i,6), r=i===6?0:0.149, v=h+(i===6?0.152:0.079)+rnd()*0.041;
    const [u,t,w]=point(a,r,v), kind=type%4, k=tint(colours[type],0xffedd7,rnd()*0.15);
    b.quad(0x42632a,point(a-0.23,0.07,h),[u-0.012,t,w],[u+0.012,t,w],point(a+0.23,0.07,h));
    flower(b,kind,k,u,t,w,rnd()*6.28,(kind===3?0.12:0.64-0.41*Math.sin(a))+rnd()*0.24);
  }
  return finish(b);
}

const wood=0xa97040, linen=0xffebc6, ink=0x293741;
function scarves(b: Batch,x: number,y: number,seed: number) {
  const wool=[0x8d3141,0xd88039,0xd7b667,0x366e68,0x254064,0x78405d];
  b.box(wood,x,y+1.2,-1.86,3.96,0.046,0.046);
  for(const s of [-1,1])b.box(wood,x+s*1.92,y+0.59,-1.86,0.04,1.18,0.04);
  for(let i=0;i<8;i++){
    const u=x+(i-3.5)*0.46, k=wool[(seed+i)%6], hem=y+0.24+0.27*hash(seed,i);
    const p=(j:number,v:number):P3=>[u+(j-2)*0.086+0.042*Math.sin(i+v*5),v,-1.913+(1-Math.abs(j%2-1))*0.023-0.056*(y+1.2-v)];
    const bands=[hem,hem+0.053,hem+0.071,hem+0.104,hem+0.142,y+1.226];
    for(let j=0;j<4 && i!==3 && i!==4;j++){
      for(let a=1;a<bands.length;a++){
        const l=bands[a-1],h=bands[a];
        b.quad(a%2?k:linen,p(j,l),p(j,h),p(j+1,h),p(j+1,l));
      }
      b.quad(k,p(j,y+1.226),[p(j,y+1.226)[0],y+1.223,-1.84],[p(j+1,y+1.226)[0],y+1.223,-1.84],p(j+1,y+1.226));
      b.quad(k,p(j,hem),p(j+0.29,hem),p(j+0.29,hem-0.054),p(j,hem-0.054));
    }
    for(let j=0;j<2+i%3;j++){
      const v=y+0.077*j, tone=wool[(seed+i+j+2)%6], a=u+0.04*(hash(i,j)-0.5);
      b.box(tone,a,v+0.0385,-2.48,0.39,0.077,0.45);
      b.quad(linen,[a-0.13,v,-2.706],[a-0.13,v+0.077,-2.706],[a-0.091,v+0.077,-2.706],[a-0.091,v,-2.706]);
    }
  }
}

function honey(b: Batch,x: number,y: number,seed: number) {
  for(let i=0;i<3;i++){
    const z=-2.57+i*0.344,v=y+0.18*i;
    if(i)b.box(wood,x,(y+v)/2,z,3.64,v-y,0.34);
    for(let j=0;j<9;j++){
      const u=x+(Math.floor(j/3)-1)*1.28+(j%3-1)*0.26, k=[0xd07613,0xffb72f,0xab4912][(Math.floor(j/3)+seed)%3];
      const h=0.146+0.054*((i+seed)%2);
      // The honey looks lighter through the front of the jar.
      const body=(a:number,t:number):P3=>[u+0.096*Math.cos(angle(a,6)),v+t,z+0.096*Math.sin(angle(a,6))];
      for(let a=0;a<6;a++)b.quad(a===4?tint(k,0xffca37,0.65):k,body(a,0),body(a,h),body(a+1,h),body(a+1,0));
      b.spin(k,u,v,z,[[0.096,h],[0.078,h+0.029]],6);
      b.spin(0xe8b657,u,v,z,[[0.078,h+0.029],[0.078,h+0.056]],6);
      for(let a=0;a<6;a++){
        const cap=(n:number):P3=>[u+0.078*Math.cos(angle(n,6)),v+h+0.056,z+0.078*Math.sin(angle(n,6))];
        b.tri(0xeac177,cap(a+1),cap(a),[u,v+h+0.059,z]);
      }
      const p=(dx:number,dy:number):P3=>[u+dx,v+dy,z-0.084];
      b.quad(linen,p(-0.04,0.036),p(-0.04,0.112),p(0.04,0.112),p(0.04,0.036));
      b.quad(0x73381d,[u-0.018,v+0.074,z-0.086],[u,v+0.096,z-0.086],[u+0.018,v+0.074,z-0.086],[u,v+0.052,z-0.086]);
      b.quad(0xffdc72,p(-0.046,0.018),p(-0.046,h),p(-0.041,h),p(-0.041,0.018));
    }
  }
}

function toys(b: Batch,x: number,y: number,seed: number) {
  b.box(wood,x,y+0.105,-1.98,3.86,0.21,0.5);
  for(let i=0;i<12;i++){
    const u=x+(i%6-2.5)*0.62, v=y+(i<6?0:0.21), z=i<6?-2.52:-1.98;
    const k=[0x3d7170,0xc34e31,0xe9ac39,0x496699][(i+seed)%4], truck=(i+seed)%3===1;
    b.box(0xd99e5d,u,v+0.131,z,0.51,0.106,0.216);
    const a=u+(truck?0.123:0.022);
    b.box(k,a,v+0.253,z,truck?0.18:0.285,0.138,0.208);
    b.quad(ink,[a-0.066,v+0.211,z-0.105],[a-0.066,v+0.295,z-0.105],[a+0.066,v+0.295,z-0.105],[a+0.066,v+0.211,z-0.105]);
    if(truck)b.box(k,u-0.112,v+0.229,z,0.265,0.09,0.215);
    for(const s of [-1,1])for(const d of [-1,1]){
      const p=(j:number,w:number):P3=>[u+0.154*s+0.084*Math.sin(angle(j,8)),v+0.084+0.084*Math.cos(angle(j,8)),z+w*d];
      for(let j=0;j<8;j++){
        b.tri(j%2?0x67432b:0x54311f,p(j,0.145),p(j+1,0.145),[u+0.154*s,v+0.084,z+0.15*d]);
        b.quad(0x422822,p(j,0.108),p(j+1,0.108),p(j+1,0.145),p(j,0.145));
      }
    }
  }
}

// Small editions of sunset, snow and water in two slotted racks.
function prints(b: Batch,x: number,y: number,seed: number) {
  for(let j=0;j<2;j++){
    const z=j?-1.96:-2.51, h=j?0.62:0.36, n=j?6:9;
    b.box(wood,x,y+0.045,z,3.86,0.09,0.31);
    b.box(0x64452b,x,y+0.108,z-0.056,3.86,0.036,0.08);
    for(let i=0;i<n;i++){
      if(j && (i===2 || i===3))continue;
      const u=x+(i-(n-1)/2)*3.72/n,w=3.46/n,k=(i+seed+j)%3;
      b.box(linen,u,y+0.09+h/2,z,w,h,0.032);
      const p=(a:number,v:number,d=0):P3=>[u+w*a,y+0.09+v*h,z-0.018-d*0.002];
      b.quad([0xe58056,0x6092a2,0xf0b96e][k],p(-0.42,0.14),p(-0.42,0.92),p(0.42,0.92),p(0.42,0.14));
      const sun=(a:number,r:number)=>p((k-1)*0.21+Math.sin(a)*r,0.733+Math.cos(a)*r*w/h,1);
      for(let l=0;l<8;l++)b.tri(linen,sun(angle(l,8),0.112),sun(angle(l+1,8),0.112),sun(0,0));
      const peak=(1-k)*0.098;
      b.tri(ink,p(-0.42,0.33,2),p(peak,0.69,2),p(0.42,0.33,2));
      b.tri(linen,p(peak-0.089,0.59,3),p(peak,0.69,3),p(peak+0.089,0.59,3));
      b.quad(0x326271,p(-0.42,0.14,3),p(-0.42,0.37,3),p(0.42,0.37,3),p(0.42,0.14,3));
    }
  }
}

function soaps(b: Batch,x: number,y: number,seed: number) {
  const bars=[0x98aa7b,0xf6bc7b,0xac86ac,0xd58878,0xecc983];
  for(let i=0;i<5;i++){
    const u=x+(i-2)*0.763;
    b.box(wood,u,y+0.063,-2.23,0.725,0.126,0.86);
    for(let j=0;j<3;j++)for(let a=-1;a<=1;a++)for(let n=0;n<=j;n++){
      if(j===2 && n===2 && a)continue;
      const l=u+a*0.224,v=y+0.126+n*0.084,z=-2.53+0.29*j;
      const k=bars[(i+seed)%5];
      b.box(n%2?k:tint(k,linen,0.26),l,v+0.042,z,0.196,0.084,0.137);
      const p=(x:number,y:number,z0:number):P3=>[l+x,v+y,z+z0];
      b.quad(linen,p(-0.03,0,-0.069),p(-0.03,0.084,-0.069),p(0.03,0.084,-0.069),p(0.03,0,-0.069));
      if(n===Math.min(j,a?1:2))b.quad(linen,p(-0.03,0.085,-0.069),p(-0.03,0.085,0.069),p(0.03,0.085,0.069),p(0.03,0.085,-0.069));
    }
  }
}

// Stand on a low wooden step in the gap between the tall displays.
const step=0.24;
export const sellers=tables.map((x,i)=>{
  const dx=(hash(i,83)-0.5)*0.39;
  const table=street(x,-2.23);
  return { dx, stand:street(x+dx,-1.04), table, height:(land: Land)=>land(...table)+0.09+step };
});

// Leave space for shoulders even when someone steps aside to let the bike pass.
const [start,edge]=street(0,-3.15), [end,farEdge]=street(promenade.length,-3.15);
export function footway(x: number) {
  return x<end ? Math.min(-3.63,edge+(x-start)*(farEdge-edge)/(end-start)) : -2.9;
}

const crafts=[scarves,honey,toys,prints,soaps];
export function* displays(root: THREE.Group, land: Land) {
  const parts: THREE.BufferGeometry[]=[], ends=[0], bunches: THREE.BufferGeometry[]=[];
  const bounds=new THREE.Box3();
  let count=0;
  // Make the petals and normals once. Only positions change from bucket to bucket.
  for(let i=0;i<16;i++){
    bunches.push(bouquet(i%8,100*i+17));
    yield;
  }
  const put=(x:number,y:number,z:number,type:number)=>{
    const src=bunches[type], g=new THREE.BufferGeometry(), pos=src.attributes.position.clone(), p=pos.array;
    const h=0.93+0.14*hash(Math.round(x*100),type);
    for(let j=0;j<p.length;j+=3){p[j]+=x;p[j+1]=y+p[j+1]*h;p[j+2]+=z;}
    g.setAttribute('position',pos).setAttribute('normal',src.attributes.normal).setAttribute('color',src.attributes.color);
    parts.push(g); count+=pos.count;
  };
  for(const [i,x] of tables.entries()){
    const b=new Batch(), {height,dx}=sellers[i], y=height(land)-step;
    bounds.expandByPoint(new THREE.Vector3(x-2.5,y-0.6,-3.3));
    bounds.expandByPoint(new THREE.Vector3(x+2.5,y+2.3,0));
    b.box(wood,x+dx,y+step-0.24,-1.04,0.96,0.48,0.71);
    if(i%2){
      for(let row=0;row<2;row++){
        for(let j=0;j<8;j++){
          if(row && (j===3 || j===4))continue;
          const u=x+(j-3.5)*0.48, z=row?-1.98:-2.49;
          if(row)b.box(wood,u,y+1.08,z,0.47,0.26,0.43);
          put(u,y+0.95+row*0.26,z,(j+i*3+row*5)%16);
        }
        yield;
      }
      // Where the footway narrows, keep the buckets beside the front corners.
      const front=street(x,-3.05)[1]>-3.17;
      for(const s of [-1,1]){
        const u=x+s*(front?1.58:2.26), z=front?-3.05:-2.37;
        put(u,land(...street(u,z))+0.14,z,(i+s+2)%16);
      }
    }else crafts[(i/2)%crafts.length](b,x,y+0.95,i);
    yield;
    parts.push(finish(b));
    count+=b.index.length;
    ends.push(count);
    yield;
  }
  // Copy one attribute per slice. Scanning the whole row for its bounds would stall the first draw.
  const goods=made([new THREE.BufferGeometry()],'paint');
  for(const key of ['position','normal','color']){
    goods.geometry.setAttribute(key,mergeAttributes(parts.map(g=>g.attributes[key] as THREE.BufferAttribute)));
    yield;
  }
  parts.length=bunches.length=0;
  goods.geometry.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());
  const [u,v]=promenade.at(0,0), [a,w]=promenade.at(1,0);
  goods.name='Outdoor stalls';
  goods.castShadow=false;
  goods.position.set(u,0,v);
  goods.rotation.y=Math.atan2(v-w,a-u);
  root.add(goods);
  let last=-1;
  // Keep just the part of the row around the rider, in one draw.
  const tick: Tick=(x,z,_t,night)=>{
    let lo=0,hi=tables.length;
    while(lo<hi && sellers[lo].table[0]<x-42)lo++;
    while(hi>lo && sellers[hi-1].table[0]>x+42)hi--;
    goods.visible=hi>lo && Math.abs(z+2)<42;
    goods.geometry.setDrawRange(ends[lo],ends[hi]-ends[lo]);
    if(last!==night){flood(goods,night,0xffd297,0.35,9);last=night;}
  };
  return tick;
}
