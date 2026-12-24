import * as THREE from 'three';
import { clamp, hash, smooth } from '../../shared/geo';
import { place } from '../../scene/many';
import { Act, dress, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { pivot } from '../../scene/streets';
import { HOLDS } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import { bay, grade, level, pavement, vans } from '../pikeplace';
import { Batch, finish, type Land, type Tick } from './batch';
import { salmon } from './fish';
import { Shape } from './shape';
import { skin } from './stock';
import { marketNoise } from './noise';
import type { Sound } from '../../audio';
import type { World } from '../../world';

function busker(hall: THREE.Group, night: THREE.IUniform) {
  const b = new Batch(), box = new Shape(), x=-3.36, z=-1.03, y=grade(x);
  b.box(0x1a223a,x,y+0.236,z,0.47,0.462,0.43);
  for(let i=0;i<6;i++) {
    b.box(0x264691,x-0.23+i*0.092,y+0.227,z+0.22,0.022,0.45,0.02);
    b.box(0x285392,x,y+0.05+i*0.075,z+0.219,0.482,0.02,0.021);
  }
  for(const [r,a] of [[0.196,-0.171],[0.14,0.057]]) {
    box.oval(0x301c13,x+a,y+0.052,z+0.997,r+0.038,0.052,r+0.049,16,5);
    box.oval(0x742c2d,x+a,y+0.075,z+0.997,r+0.03,0.034,r+0.039,16);
    box.oval(0x241912,x+a,y+0.257,z+1.229,r+0.038,r+0.048,0.033,16,6);
  }
  b.box(0x251818,x+0.397,y+0.062,z+0.997,0.772,0.092,0.245);
  for(let i=0;i<8;i++)b.spin(0xd4b884,x+hash(i)*0.36-0.226,y+0.111,z+0.91+hash(i,3)*0.16,[[0.018,0],[0,0.006]],6);
  const stand=new THREE.Group();
  stand.name='Busker'; stand.add(b.mesh(finish(night)),new THREE.Mesh(box.geo(),skin()));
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

/** Where people are added to those of the city, and who of them stands in the way. */
export type Folk = World['bystanders'][number];
interface One { dress: Dress; act: Act; yaw: number; z: number; look: number }

const TURN = 42 * Math.PI / 180, C = Math.cos(TURN), S = Math.sin(TURN);
const APRONS = [0x24402f, 0x1f2c44, 0xd9d3c3, 0x5e2327, 0x1d1e20, 0x7a6a4a], BIB = 0xf2600c, ORANGE = [1, 0.168, 0.009, 3];
/** What one does in front of a stall, and behind it. */
const LOOKS: Doing[] = ['clasp', 'hip', 'read', 'standR', 'sell', 'pockets', 'folded', 'snap', 'drink', 'standL'], SELLS: Doing[] = ['sell', 'sell', 'talk', 'sell', 'folded', 'standR', 'hip', 'sell'];
/** Someone strolls on for a few metres, stops, and strolls on: how far they are, how much they walk right now, and at which stop. */
function stroll(i: number, t: number) {
  const round = 10 + 7 * hash(i, 61), q = t / round + 40 + 9 * hash(i, 62), n = Math.floor(q), k = Math.min(1, (q - n) * round / 5.4);
  return { far: (n + k * k * (3 - 2 * k)) * 4.3, speed: 6 * k * (1 - k) * 4.3 / 5.4, n, off: smooth(0, 0.28, k) * (1 - smooth(0.72, 1, k)) };
}

export function people(hall: THREE.Group, origin: THREE.Vector3, night: THREE.IUniform, sound?: Sound, land?: Land, folk?: Folk) {
  const birds=pigeons(hall);
  const noise=sound && marketNoise(sound);
  const stand=busker(hall,night), flying=new THREE.Mesh(salmon(),skin(0.23));
  flying.visible=false; flying.name='Catch'; hall.add(flying);
  let next=0, thrown=-10, count=0, called=false, here: { x: number; z: number; t: number; inside: boolean } | null=null;
  const tick: Tick=(x,z,t)=>{
    birds(x,z,t,night.value);
    const d=Math.hypot(x+2.5,z-3.8), inside=z>-2.8 && z<7.8 && x<6 && x>-106;
    stand.visible=Math.hypot(x+3.4,z+1)<45;
    if(inside || stand.visible)noise?.(inside?1:0,Math.max(0,1-Math.hypot(x+3.36,z+1)/7));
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
    here={x,z,t,inside};
  };
  // Everybody here is drawn together with all other people of the city.
  const all=new Map<number,One>(), lately: Dress[]=[];
  if(folk)folk.show=(dt,{crowd,chill},me)=>{
    folk.bodies.length=0;
    if(!here || !crowd.cast.length)return;
    const {x,z,t,inside}=here; here=null;
    // How far the bike reaches along the hall and across it, and where people walk who pass it: on their own side if there is room, else on the other.
    const along=0.62+0.75*Math.abs(Math.sin(me.yaw-TURN)), across=0.62+0.72*Math.abs(Math.cos(me.yaw-TURN));
    const pass=(a:number,w:number,low:number,high:number)=>{
      const near=1-smooth(along,along+1.7,Math.abs(a-x)); if(!near || Math.abs(w-z)>=across)return w;
      const up=w>z ? z+across<=high || z-across<low:z-across<low && z+across<=high;
      return w+(clamp(up ? z+across:z-across,low,high)-w)*near;
    };
    /** at: which moment of what they do, for a throw that must meet the fish. */
    const person=(i:number,a:number,y:number,w:number,yaw:number,doing:Doing,o:{speed?:number;at?:number;job?:'fish'|'trade'|'busk';lamp?:number;look?:number}={})=>{
      let g=all.get(i);
      if(!g){
        // The guitar lies best on the man with the open jacket.
        const d=o.job==='busk' ? dress(0.31,crowd.cast[8],8,0):unlike(lately,crowd.cast,chill,o.job ? ['apron']:[]);
        if(o.job){
          d.kit&=~(bit('pack')|bit('purse')|bit('scarf'));
          if(o.job==='busk')d.kit|=bit('guitar');
          else d.ink[9]=o.job==='fish' ? BIB:APRONS[Math.floor(hash(i,71)*APRONS.length)];
          if(o.job==='fish')d.ink.set(ORANGE,4);
        }
        g={dress:d,act:new Act(hash(i,2)),yaw,z:w,look:0}; g.act.to(doing); all.set(i,g);
        lately.unshift(d); lately.length=Math.min(8,lately.length);
      }
      // Whoever makes room takes steps to the side, and turns that way if they stood.
      const k=Math.min(1,dt*5), far=w-g.z, side=Math.abs(far)>2 ? far:clamp(far*k,-1.3*dt,1.3*dt), on=(o.speed ?? 0)*dt;
      g.z+=side;
      if(Math.abs(side)>0.2*dt && on<0.3*dt && !o.job && Math.abs(far)<=2){doing='walk'; yaw=side>0 ? Math.PI:0;}
      const [by,feet]=pivot(g.yaw,yaw,dt); g.yaw+=by; if(feet && on<0.2*dt && o.at===undefined)doing='walk';
      const away=Math.hypot(x-a,z-g.z), walks=Math.max(feet,Math.hypot(on,Math.abs(far)>2 ? 0:side))/crowd.cast[g.dress.who].stride/g.dress.size;
      // One cannot ride through those who stand.
      if(away<5 && on<0.1*dt)folk.bodies.push(origin.x+C*a-S*g.z,origin.z+S*a+C*g.z,0.2);
      g.act.to(doing,o.at); g.act.step(dt,walks); if(o.at!==undefined)g.act.t=o.at;
      g.look+=((o.look ?? 0.55*Math.sin(t*(0.21+0.13*hash(i,8))+i*7))-g.look)*Math.min(1,dt*3);
      crowd.put(g.dress,g.act,origin.x+C*a-S*g.z,origin.y+y,origin.z+S*a+C*g.z,g.yaw+TURN,away,g.look,HOLDS[doing] ?? 0,0,0,undefined,o.lamp ?? 0);
    };
    // The footway is kept clear of tables, loading bays and moving traffic.
    if(land && z > -30 && z < 12)for(let i=0;i<45;i++){
      const dir=i%2 ? 1:-1,speed=0.75+hash(i,93)*0.5;
      const a=-208+((i*19.39+t*speed*dir)%206+206)%206;
      if(Math.abs(x-a)>(inside?16:70))continue;
      const w= -3.96 + dir*0.52 - Math.max(0,Math.min(1,(-a-102)/8))*0.25;
      if(vans.some(([u,v])=>Math.abs(a-u)<3.6 && Math.abs(w-v)<1.4))continue;
      const way: Doing=(['walk','stroll','sip','walk','text'] as const)[i%5];
      const v=pass(a,w,-5.2,-2.9);
      person(111+i,a,level(a,v,land(a,v)+pavement(a,v)),v,dir*Math.PI/2,way,{speed});
    }
    // Nobody sees far into the hall from the street.
    const reach=inside ? 40:z>-14 ? 22:0;
    if(!reach || Math.abs(z-2.5)>17)return;
    const at=(a:number)=>Math.abs(x-a)<reach, act=(from:number,moment:number)=>{const k=moment+(t-from)/2.2;return k>0 && k<1 ? k:undefined;};
    if(at(0.89)) {
      const k=act(thrown,0.45) ?? (next ? act(next,0.45):undefined);
      person(0,0.89,grade(0.89),3.96,k===undefined ? -2.4+0.5*Math.sin(t*0.3):-2.04,k===undefined ? (Math.floor(t/7)%2 ? 'talk':'hip'):'throw',{at:k,job:'fish',lamp:1,look:k===undefined ? undefined:0});
      const c=act(thrown+0.94,0.55);
      person(12,-4.78,grade(-4.78)+0.51,5.78,1.06,c===undefined ? 'sell':'catch',{at:c,job:'fish',lamp:1,look:c===undefined ? undefined:0});
    }
    if(at(-3.36))person(8,-3.36,grade(-3.36),-1.03,Math.PI,'busk',{job:'busk',look:0.35*Math.sin(t*0.4)});
    for(let i=1;i<13;i++) if(at(bay(i))) {
      const a=bay(i)+0.86*Math.sin(i*12);
      // High stalls: they stand on a step, so that one sees them behind all the fruit.
      person(14+i,a,grade(a)+0.75,5.974,Math.sin(t*0.12+i)*0.45,SELLS[Math.floor(hash(i,Math.floor(t/11+i*0.37))*SELLS.length)],{job:'trade',lamp:1});
      const u=bay(i)+(i%2 ? 2.35:-1.39);
      const n=Math.floor(t/17+i*0.61), k=hash(i,n,5);
      // In front of every other stall somebody of the house puts the goods in order and talks to those who come by.
      if(i%2)person(30+i,u,grade(u),3.8,k<0.5 ? Math.PI+0.3*Math.cos(i):0.6*Math.cos(i*3),k<0.5 ? 'sell':SELLS[Math.floor(k*SELLS.length)],{job:'trade',lamp:1});
      else person(30+i,u,grade(u),3.74,Math.PI+0.3*Math.cos(i),LOOKS[Math.floor(k*LOOKS.length)],{lamp:1});
    }
    for(let i=0;i<80;i++) {
      const dir=i%2 ? 1:-1, s=stroll(i,t);
      const a=-94+((i*17.19+s.far*dir)%94+94)%94;
      if(a>-4.3 || !at(a)) continue;
      // They stop at the side, so that others and the rider get through in the middle.
      const center=2.48+dir*(1.12+0.2*hash(i,9)-s.off*(0.3+0.45*hash(i)));
      const w=pass(a,clamp(center,1.02,3.84),1.02,3.84), walks=s.speed>0.12;
      const goods=(dir>0 ? Math.PI:0)+(hash(i,s.n)-0.5)*1.3;
      person(49+i,a,grade(a),w,walks ? dir*Math.PI/2:goods,walks ? (['walk','stroll','walk','sip'] as const)[i%4]:LOOKS[Math.floor(hash(i,s.n,3)*LOOKS.length)],{speed:s.speed,lamp:1});
    }
  };
  return tick;
}
