import * as THREE from 'three';
import { cars } from '../../scene/cars';
import { Many, Under } from '../../scene/many';
import { within } from '../../worker/geom';
import { made, type P3 } from '../kit';
import { arcade, grid, type Frame, pavement, vans } from '../pikeplace';
import { Batch, type Land, type Tick } from './batch';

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

export function* street(hall: THREE.Group, land: Land, grid?: Grid) {
  const road=yield* paving(land,grid ?? { x:-0.758,z:4.065,step:12.88329 });
  const trucks=deliveries(hall,land);
  hall.add(road);
  const tick: Tick=(x,z)=>{
    trucks.visible=Math.abs(z+6)<18 && x>-120 && x<12;
  };
  return tick;
}
