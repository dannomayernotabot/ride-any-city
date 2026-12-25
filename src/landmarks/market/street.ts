import * as THREE from 'three';
import { cars, Row, standing } from '../../scene/cars';
import { Under } from '../../scene/many';
import { RISE } from '../../shared/types';
import { vans } from '../pikeplace';
import type { Land, Tick } from './batch';

function deliveries(hall: THREE.Object3D, land: Land) {
  const group=new THREE.Group();
  group.name='Market deliveries'; hall.add(group);
  const shadow=new Under(vans.length);
  group.add(shadow.mesh);
  const cancel=cars(all=>{
    const truck=all[5], fleet=new Row(truck.shapes[1].clone(),truck.look,vans.length);
    for (const [i,[x,z]] of vans.entries()) {
      const h=land(x,z)+RISE.road;
      const pitch=Math.atan2(land(x-2,z)-land(x+2,z),4);
      fleet.put(standing(5,new THREE.Color(i?0x9d4630:0xe8e5d8),x,h,z,-Math.PI/2,pitch,0));
      shadow.put(2.47,6.5,0.59,x,h,z,-Math.PI/2,pitch);
    }
    fleet.done();shadow.done();group.add(fleet.mesh);
  });
  shadow.mesh.geometry.addEventListener('dispose',cancel);
  return group;
}

export function street(hall: THREE.Group, land: Land) {
  const trucks=deliveries(hall,land);
  const tick: Tick=(x,z)=>{
    trucks.visible=Math.abs(z+6)<18 && x>-120 && x<12;
  };
  return tick;
}
