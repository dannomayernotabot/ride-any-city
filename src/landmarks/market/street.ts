import * as THREE from 'three';
import { cars } from '../../scene/cars';
import { Many, Under } from '../../scene/many';
import { hash, tint } from '../../shared/geo';
import { within } from '../../worker/geom';
import { made, type P3 } from '../kit';
import { arcade, grid, type Frame, pavement, vans } from '../pikeplace';
import { Batch, type Land, type Tick } from './batch';
import { Shape } from './shape';
import { Stock } from './stock';

// The tile grid is aligned north, not along the street. Clip each strip to *its* diagonals.
// A surveyed strip from a single start position goes out of register when the map scale changes.
export interface Grid { x: number; z: number; step: number }
const c=Math.cos(42*Math.PI/180),s=Math.sin(42*Math.PI/180);
function* paving(land: Land, { x, z, step }: Grid) {
  const b=new Batch();
  const strip = (f: Frame, a: number, d: number, w: number, wide: number, k: number) => {
    const at = (x: number,z: number) => {
      const [u,v]=f.at(x,z);
      return [0.529919*u-0.848048*v,0.848048*u+0.529919*v];
    };
    const ring=[at(a,w),at(d,w),at(d,w+wide),at(a,w+wide)];
    const tiles = (i:number) => ring.map(p=>Math.floor((p[i]-(i?z:x))/step));
    const u=tiles(0),v=tiles(1),line=ring.flat();
    for(let i=Math.min(...u);i<=Math.max(...u);i++)for(let j=Math.min(...v);j<=Math.max(...v);j++)for(const side of [1,-1]){
      const l=x+(side<0?i+1:i)*step,r=z+(side<0?j+1:j)*step;
      const p=within(line,[l,r,l+side*step,r,l,r+side*step]);
      const point=(n: number): P3=>{
        const u=p[n]*c+p[n+1]*s,v=p[n+1]*c-p[n]*s;
        // The tops of raised kerbs and shop aprons reach 0.208 and 0.216 m.
        return [u,land(u,v)+(f===grid?0.106:pavement(u,v)),v];
      };
      for(let n=2;n+3<p.length;n+=2)b.tri(k,point(0),point(n+2),point(n));
    }
  };
  for(let i=-216;i<4;i+=20) {
    strip(arcade,i,i+20,-12.96,7.65,0x693e33);
    strip(arcade,i,i+20,-5.31,0.25,0x4b3430);
    yield;
  }
  for(const i of [-218,4])strip(arcade,i,i+2,-12.96,7.9,0x693e33);
  strip(grid,16.2,50,-4.91,4.74,0x674136);
  const g=b.geometry(false);
  g.computeVertexNormals();
  const road=made([g],'brick');
  road.name='Pike Place paving';
  Object.assign(road.material,{polygonOffset:true,polygonOffsetFactor:-2.9,polygonOffsetUnits:-44});
  road.castShadow=false;
  return road;
}

function* gum(parent: THREE.Object3D) {
  // The flattened lip is flush with the bricks. A pinched, off-centre dome catches the
  // sky on the top edge. Twist and stretch the same shape into old drips and fresh gum.
  const lump=new Shape();
  lump.sweep(2,5,0xffffff,(t,a)=> {
    const r=[1,0.79,0.001][t*2]*(0.98+0.091*Math.sin(a*3));
    return [r*Math.cos(a)+0.26*t,r*Math.sin(a)-0.26*t*t,-t];
  });
  const m=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:0.285,envMapIntensity:0.68});
  const wall=new Stock(lump.geo(),m,false);
  const palette=[0xf98693,0xac1846,0xffced1,0xdc3d84,0x9d342c,0x6ac7bc,0xb9c76c,0x743370,0xe7a623,0xc7917d,0x4274c9,0xe55940];
  for(let i=0;i<3800;i++){
    const x=17.8+hash(i)*19.3,ground=-1.86-(x-20)*0.218;
    const y=ground+1.52+(hash(i,2)+hash(i,3)-1)*2.17;
    const window=Math.abs(x-20)<1.12 || Math.abs(x-34)<1.13;
    if(window && y<ground+3.08)continue;
    const r=0.023+0.047*hash(i,5),strand=i%31===0;
    const k=tint(palette[i%palette.length],0x754734,hash(i,6)*0.43);
    wall.put(k,x,y,0.196-hash(i,8)*0.023,r*(strand?0.44:1),r*(strand?5.6:0.65+hash(i,7)),r*0.54,0,0,(hash(i,10)-0.5)*(strand?0.34:5));
    if (i%500===0) yield;
  }
  const show=wall.hang(parent,'Gum Wall',0);
  let last=Infinity;
  return (x: number,z: number)=>{
    const u=x*0.96126+z*0.27564,w=z*0.96126-x*0.27564;
    const at=Math.abs(w)<10 && u>10 && u<43 ? Math.round(u*2)/2 : -50;
    if(at!==last){show(at,3.25);last=at;}
  };
}

function deliveries(hall: THREE.Object3D, land: Land) {
  const group=new THREE.Group();
  group.name='Market deliveries'; hall.add(group);
  const shadow=new Under(vans.length);
  group.add(shadow.mesh);
  const cancel=cars(all=>{
    const truck=all[5], fleet=new Many(truck.shapes[1].clone(),truck.look,vans.length,false,true,'go',true);
    for (const [i,[x,z]] of vans.entries()) {
      const h=land(x,z)+0.228;
      const pitch=Math.atan2(land(x-2,z)-land(x+2,z),4);
      const j=fleet.add(x,h,z,-Math.PI/2,pitch);
      fleet.tint(j,new THREE.Color(i?0x9d4630:0xe8e5d8)); fleet.own!.setXYZ(j,0,0,0);
      shadow.put(2.47,6.5,0.59,x,h,z,-Math.PI/2,pitch);
    }
    fleet.done();shadow.done();group.add(fleet.mesh);
  });
  shadow.mesh.geometry.addEventListener('dispose',cancel);
  return group;
}

export function* street(root: THREE.Object3D, hall: THREE.Group, land: Land, grid?: Grid) {
  const road=yield* paving(land,grid ?? { x:-0.758,z:4.065,step:12.88329 });
  const trucks=deliveries(hall,land);
  hall.add(road);
  const gums=yield* gum(root);
  const tick: Tick=(x,z)=>{
    gums(x,z);
    trucks.visible=Math.abs(z+6)<18 && x>-120 && x<12;
  };
  return tick;
}
