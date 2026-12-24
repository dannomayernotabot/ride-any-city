import * as THREE from 'three';
import { clamp, hash, smooth } from '../../shared/geo';
import { place, Under } from '../../scene/many';
import { folk, outfit, OWN, type Person } from '../../scene/people';
import { bay, grade, level, pavement, vans } from '../pikeplace';
import { Batch, finish, type Land, type Tick } from './batch';
import { salmon } from './fish';
import { Shape } from './shape';
import { skin } from './stock';
import { marketNoise } from './noise';
import type { Sound } from '../../audio';

// Keep the city's standing and walking poses. For the traders, raise both forearms towards
// the fish. The musician sits on the crate with bent knees and his hands around the instrument.
function dressed(person: Person) {
  const m = person.look.clone();
  m.defines = { ...person.look.defines, INSIDE: 1 };
  m.customProgramCacheKey = () => 'market-folk';
  m.onBeforeCompile = (s,r) => {
    person.look.onBeforeCompile(s,r);
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
      // In the bind pose the arms are spread. Use that separation to rotate
      // about the elbow without catching the apron or pulling the hips along.
      if(gait.z != 0.) {
        float reach=abs(position.x);
        float arm=smoothstep(.21,.315,reach);
        float elbow=smoothstep(.35,.455,reach);
        float lift=abs(gait.z);
        float a=lift*(.48*arm+1.15*elbow);
        float h=mix(1.375,1.11,elbow);
        vec2 d=transformed.yz-vec2(h,0.);
        mat2 bend=mat2(cos(a),sin(a),-sin(a),cos(a));
        transformed.yz=bend*d+vec2(h,0.);
        transformed.z-=arm*lift*.092;
        if(gait.z<0.) {
          float seat=smoothstep(.42,.96,transformed.y);
          transformed.z-=.38*(1.-seat);
          transformed.y-=.434*seat;
          transformed.x+=elbow*(transformed.x<0.?-.202:-.10);
        }
      }
      #include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight = outgoingLight*.47 + diffuseColor.rgb*vec3(.46,.36,.29);
      #include <opaque_fragment>`);
  };
  return m;
}

function crowd(person: Person, lod: number) {
  const shape=person.shapes[lod],g=new THREE.BufferGeometry();
  for (const [k,v] of Object.entries(shape.attributes)) g.setAttribute(k,v);
  g.setIndex(shape.index);
  const n=64, own=OWN.map(name=>{
    const a=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4);
    g.setAttribute(name,a); a.setUsage(THREE.DynamicDrawUsage);
    return a;
  });
  const mesh=new THREE.InstancedMesh(g,dressed(person),n);
  mesh.count=0; mesh.frustumCulled=false; mesh.name='Market crowd';
  return { mesh, own };
}

function busker(hall: THREE.Group, night: THREE.IUniform) {
  const b = new Batch(), guitar = new Shape(), x=-3.36, z=-1.03, y=grade(x);
  b.box(0x1a223a,x,y+0.236,z,0.47,0.462,0.43);
  for(let i=0;i<6;i++) {
    b.box(0x264691,x-0.23+i*0.092,y+0.227,z+0.22,0.022,0.45,0.02);
    b.box(0x285392,x,y+0.05+i*0.075,z+0.219,0.482,0.02,0.021);
  }
  for(const [r,a] of [[0.196,-0.171],[0.14,0.057]]) {
    guitar.oval(0xb7662b,x+a,y+0.695,z+0.281,r,r*0.94,0.065,18,10);
    guitar.oval(0x301c13,x+a,y+0.052,z+0.997,r+0.038,0.052,r+0.049,16,5);
    guitar.oval(0x742c2d,x+a,y+0.075,z+0.997,r+0.03,0.034,r+0.039,16);
    guitar.oval(0x241912,x+a,y+0.257,z+1.229,r+0.038,r+0.048,0.033,16,6);
  }
  guitar.oval(0x33180d,x-0.035,y+0.702,z+0.335,0.059,0.061,0.014,18,6);
  b.box(0x341d13,x+0.398,y+0.716,z+0.315,0.634,0.067,0.051);
  b.box(0x844524,x+0.759,y+0.716,z+0.312,0.129,0.094,0.049);
  for(let i=0;i<5;i++) b.box(0xd5c8a5,x+0.257,y+0.687+i*0.011,z+0.351,0.936,0.003,0.003);
  b.box(0x251818,x+0.397,y+0.062,z+0.997,0.772,0.092,0.245);
  for(let i=0;i<8;i++)b.spin(0xd4b884,x+hash(i)*0.36-0.226,y+0.111,z+0.91+hash(i,3)*0.16,[[0.018,0],[0,0.006]],6);
  const stand=new THREE.Group();
  stand.name='Busker'; stand.add(b.mesh(finish(night)),new THREE.Mesh(guitar.geo(),skin()));
  hall.add(stand);
  return stand;
}

// The birds take a few steps out of the way and peck at the ground again.
function pigeons(hall: THREE.Group) {
  const b=new Shape();
  b.oval(0x575965,0,0.117,0,0.065,0.072,0.121);
  for(const s of [-1,1]){
    b.oval(0x86838a,s*0.043,0.127,0.042,0.029,0.061,0.115);
    b.oval(0x352f30,s*0.042,0.117,0.087,0.031,0.021,0.065);
    b.oval(0x954a36,s*0.021,0.046,0,0.006,0.047,0.006,5,3);
    b.oval(0x954a36,s*0.021,0.006,-0.015,0.009,0.008,0.032,5,3);
  }
  b.oval(0x364741,0,0.18,-0.073,0.052,0.068,0.049);
  b.oval(0x424555,0,0.237,-0.096,0.047,0.047,0.045);
  b.oval(0xa18f7d,0,0.231,-0.145,0.014,0.01,0.028,6,4);
  const birds=new THREE.InstancedMesh(b.geo(),skin(0.77),4);
  birds.name='Pigeons'; birds.frustumCulled=false; hall.add(birds);
  const tick: Tick=(x,z,t)=>{
    birds.visible=z>-2.8 && x<6 && Math.hypot(x,z)<13;
    if(!birds.visible)return;
    for(let i=0;i<4;i++){
      const a=i*2.11+0.37*t,u=1.54+Math.cos(a)*1.37,w=-0.03+Math.sin(a)*0.81;
      const f=Math.max(0,1-Math.hypot(u-x,w-z)/1.75);
      place(birds.instanceMatrix.array as Float32Array,i,u+f*(u-x),grade(u)+0.016,w+f*(w-z),-a-Math.PI,Math.min(0,Math.sin(7*a)*0.45),0.9+0.1*hash(i));
    }
    birds.instanceMatrix.needsUpdate=true;
  };
  return tick;
}

export function people(hall: THREE.Group, night: THREE.IUniform, sound?: Sound, land?: Land) {
  const birds=pigeons(hall);
  const noise=sound && marketNoise(sound);
  const stand=busker(hall,night), flying=new THREE.Mesh(salmon(),skin(0.23));
  flying.visible=false; flying.name='Catch'; hall.add(flying);
  const under=new Under(64); hall.add(under.mesh);
  const types=[8,2,9,5,7,1], groups: ReturnType<typeof crowd>[]=[];
  let models: Person[]=[];
  const coats:number[][]=[];
  const cancel = folk(all=>{
    if (!hall.parent?.parent?.parent) return;
    models=types.map(i=>all[i]);
    for (let i=0;i<160;i++)coats.push(outfit(i,models[i%types.length]));
    for(const p of models)for(const level of [1,2]){
      const g=crowd(p,level);groups.push(g);hall.add(g.mesh);
    }
  });
  flying.geometry.addEventListener('dispose',cancel);
  let next=0, thrown=-10, count=0, called=false, last=0;
  const tick: Tick=(x,z,t)=>{
    const dt=clamp(t-last,0,0.1); last=t;
    birds(x,z,t,night.value);
    const d=Math.hypot(x+2.5,z-3.8), inside=z>-2.8 && z<7.8 && x<6 && x>-106;
    stand.visible=inside && Math.hypot(x+3.4,z+1)<15;
    if(inside || stand.visible)noise?.(inside?1:0,Math.max(0,1-Math.hypot(x+3.36,z+1)/7));
    if(!groups.length)return;
    for(const g of groups)g.mesh.count=0;
    under.n = 0;
    let close=0,n=0;
    const person=(i:number,a:number,y:number,w:number,look:number,walk=0,arms=0,sit=0,apron=false)=>{
      const distance=Math.hypot(x-a,z-w);
      if (distance>(inside?31:13) || n>=(inside?47:6))return;
      const who=i%types.length,p=models[who];
      const near=inside && distance<6.7 && close<8;
      if(near)close++;
      const {mesh,own}=groups[who*2+(near?0:1)], j=mesh.count++;
      const size=0.925+0.123*hash(i,4), sway=Math.sin(t*1.4+i)*0.012;
      place(mesh.instanceMatrix.array as Float32Array,j,a,y,w,look+sway*2,0,size,sway);
      // Reserve gait.w for the camera's previous pose. Negative lift sits the musician down.
      own[0].setXYZW(j,t*walk/p.stride+hash(i,2),walk?0.84:0,sit?-arms:arms,walk*dt/p.stride);
      const dx=Math.sin(look)*walk*dt;
      own[3].setXYZW(j,dx*0.743145,0,dx*0.669131,0);
      own[1].setXYZW(j,coats[i][0],coats[i][1],coats[i][2],coats[i][3]);
      if(apron)own[2].setXYZW(j,1,0.168,0.009,1);
      else own[2].setXYZW(j,coats[i][4],coats[i][5],coats[i][6],coats[i][7]);
      under.put(0.73,0.52,0.47,a,y,w,look); n++;
    };
    // The footway is kept clear of tables, loading bays and moving traffic.
    if(land && z < -1.6 && z > -19)for(let i=0;i<45;i++){
      const dir=i%2 ? 1:-1,speed=0.46+hash(i,93)*0.39;
      const a=-208+((i*19.39+t*speed*dir+416)%206+206)%206;
      if(Math.abs(x-a)>14)continue;
      const w= -3.96 + dir*0.52 - Math.max(0,Math.min(1,(-a-102)/8))*0.25;
      if(vans.some(([u,v])=>Math.abs(a-u)<3.6 && Math.abs(w-v)<1.4))continue;
      person(111+i,a,level(a,w,land(a,w)+pavement(a,w)),w,dir*Math.PI/2,speed);
    }
    const near=inside && d<14;
    if(!near){next=0;called=false;}
    else {
      if(!next)next=t+20;
      if(t>=next-0.66 && !called){noise?.(1-d/14,0,true);called=true;}
      if(t>=next){thrown=next;next=t+21+hash(count++,52)*18;called=false;}
    }
    const flight=(t-thrown)/0.94;
    flying.visible=near && flight>=0 && flight<1;
    if (flying.visible) {
      flying.position.set(0.49-4.88*flight,1.49+0.49*flight+2.04*flight*(1-flight),4.04+1.45*flight);
      flying.rotation.set(0,1.89,Math.atan2(2*flight-1,1.24));
    }
    const lift=(u:number)=>smooth(-0.4,0,u)*(1-smooth(0.1,0.46,u));
    const launch=near ? lift(t-next)+lift(t-thrown):0;
    person(0,0.89,grade(0.89),3.96,-2.04,0,0.22+launch*0.87,0,true);
    person(12,-4.78,grade(-4.78)+0.51,5.78,1.06,0,0.42+lift(t-thrown-0.94)*0.62,0,true);
    person(8,-3.36,grade(-3.36),-1.03,Math.PI,0,0.97+0.104*Math.sin(t*12),1);
    for(let i=1;i<13;i++) {
      const a=bay(i)+0.86*Math.sin(i*12);
      person(14+i,a,grade(a)+0.43,5.974,Math.sin(t*0.72+i)*0.55,0,0.26);
      const u=bay(i)+(i%2 ? 2.35:-1.39);
      person(30+i,u,grade(u),3.74,Math.PI+0.3*Math.cos(i));
    }
    for(let i=0;i<80;i++) {
      const dir=i%2 ? 1:-1,speed=0.34+hash(i,52)*0.30;
      const a=-94+((i*17.19+t*speed*dir+9400)%94+94)%94;
      if(a>-4.3 || Math.abs(x-a)>31) continue;
      const center=2.48+dir*(0.55+hash(i)*0.45)+Math.sin(i*16+t*0.7)*0.16;
      const aside=Math.max(0,1-Math.hypot(x-a,z-center)/2.35);
      const w=clamp(center+Math.sign(center-z)*aside*1.14,1.02,3.84);
      person(49+i,a,grade(a),w,dir*Math.PI/2,speed);
    }
    for(const {mesh,own} of groups) {
      mesh.visible=mesh.count>0;
      if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;for(const a of own)a.needsUpdate=true;}
    }
    under.done();
  };
  return tick;
}
