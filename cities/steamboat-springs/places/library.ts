import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, dye, Facade, flood, group, join, lights, made, prism, shine, type P2, type Parts } from '../../../src/landmarks/kit';
import { sign } from '../../../src/landmarks/outdoors';

const bronze=0x334543, oak=0x895234, trim=0xc2ab88, brass=0xcda66b;
const block=(c:number,...p:Parameters<typeof box>)=>dye(box(...p),c);

function rooms(wall:P2[]) {
  const front = new Facade().ring(wall,0,8.65,{style:'loft',colour:0x984e37,bay:3.3,floor:4.32,skip:[15,16]});
  // The glazed vestibule takes the whole lower wall between these piers.
  front.ring(wall.slice(15,18),4.21,8.65,{style:'loft',colour:0x984e37,bay:3.3,floor:4.44,above:true,skip:[2]});
  const stone:Parts=[prism(wall,-3,.01,0x806954)], metal:Parts=[prism(wall,8.64,8.97,0xadaea7)], wood:Parts=[], glass:Parts=[], bulbs:Parts=[];
  for(let i=0;i<wall.length;i++){
    const [x,z]=wall[i], [u,v]=wall[(i+1)%wall.length], a=Math.atan2(v-z,u-x), length=Math.hypot(u-x,v-z);
    const band=(c:number,h:number,d:number,y:number)=>block(c,length+.16,h,d).rotateY(-a).translate((x+u)/2,y,(z+v)/2);
    metal.push(band(bronze,.34,.65,8.76),band(0x65736a,.09,.72,8.96));
    if(i<12 || i===15 || i===16)continue;
    stone.push(band(trim,.21,.34,.76),band(trim,.19,.38,4.42));
    wood.push(band(oak,.42,.41,8.34));
  }
  for(const [x,z] of wall.slice(12)) {
    if(x===3.46)continue;
    const a=Math.atan2(x-3.46,52);
    stone.push(block(trim,.56,9.4,.68).rotateY(-a).translate(x,3.84,z),block(0x967958,.82,2.1,.94,x,.2,z));
    wood.push(block(oak,.91,.34,.89,x,8.24,z));
  }
  // Two raised strips along the long, straight part of the roof.
  for(const [x,z,w] of [[6,1.1,26],[1.7,-4,21]]){
    const strip=(c:number,d:number,h:number,y:number)=>block(c,w,h,d).rotateY(.7).translate(x,y,z);
    metal.push(strip(bronze,2.9,.68,9.22),strip(0xd1cfc1,3.19,.13,9.64));
    metal.push(strip(0x7a9499,3,.45,9.33));
  }
  const mid=3.46;
  // A deep timber soffit and two stone plinths frame the doors. The apron covers the stall ends.
  stone.push(block(0xb9ac99,12.24,.93,5.76,mid,-.465,-14.62));
  metal.push(block(0x453b32,4,.024,1.41,mid,.015,-13.29),block(bronze,12.87,.23,5.5,mid,4.15,-14.59),
    block(0x71837b,13.01,.09,5.64,mid,4.29,-14.59));
  wood.push(block(0x935d3a,12.59,.18,5.38,mid,4,-14.55),block(0x583928,12.52,.6,.44,mid,3.79,-16.25));
  for(let i=-4;i<=4;i++)wood.push(block(0x693e27,.13,.2,4.6,mid+i*1.26,3.85,-14.83));
  for(const side of [-1,1]){
    const x=mid+side*5.04;
    stone.push(block(0x95775f,.74,2.48,.74,x,0,-16.24),block(trim,.86,.15,.86,x,1.23,-16.24));
    wood.push(block(oak,.4,2.5,.42,x,2.47,-16.24),block(oak,1.51,.18,.27).rotateZ(side*.7).translate(x-side*.61,3.09,-16.24));
    metal.push(block(bronze,.5,.17,.52,x,1.34,-16.24),block(bronze,.24,.64,.23,x,2.33,-16.55));
    bulbs.push(block(0xffe1ad,.17,.47,.16,x,2.33,-16.63));
    for(const b of [1.89,4.41])bulbs.push(block(0xffe8c4,.32,.06,.32,mid+side*b,3.9,-14.76));
    // Return to the brick at either end, with the glass set behind the beam.
    stone.push(block(trim,1.6,4.3,.76,mid+side*5.96,2,-12.5));
    for(const [u,w] of [[.59,1.18],[1.87,1.38],[3.25,1.38],[4.63,1.38]]){
      const a=mid+side*u;
      glass.push(block(0x496675,w,4.17,.12,a,2.1,-12.52));
      metal.push(block(bronze,.092,4.22,.23,a-side*w/2,2.11,-12.63),
        block(bronze,w,.15,.22,a,2.56,-12.64),block(bronze,w,u<1?.19:.49,.24,a,u<1?.1:.24,-12.64));
    }
    const handle=mid+side*.21;
    metal.push(block(brass,.058,.91,.075,handle,1.19,-12.93));
    for(const h of [.83,1.55])metal.push(block(brass,.065,.065,.4,handle,h,-12.76));
    // Short slatted seats out of the line of the doors.
    for(let j=0;j<5;j++)wood.push(block(oak,2.3,.08,.09,mid+side*3.64,.48,-13.11-j*.115));
    for(const dx of [-.83,.83])metal.push(block(bronze,.12,.5,.52,mid+side*3.64+dx,.23,-13.34));
  }
  // Reading lights and stacks behind the glass. Leave a clear aisle between the pulls.
  wood.push(block(0x956949,11,4.3,.18,mid,2,-8.5),block(0xa78c6a,11,.16,4.2,mid,-.05,-10.55),
    block(0xba946a,11,.16,4.2,mid,4.07,-10.55));
  const spines=[0xbd8a4c,0x556f76,0xceaf7e,0x883e2f,0x637752,0x412d23,0xddc9aa];
  for(const side of [-1,1]){
    const x=mid+side*3.54;
    wood.push(block(oak,.2,4.3,4.1,mid+5.26*side,2,-10.52),block(0x473429,3.4,2.4,.36,x,1.21,-9.55));
    for(let j=0;j<5;j++){
      const y=.34+j*.41;
      wood.push(block(0xcd9762,3.52,.06,.63,x,y,-9.62));
      for(let k=0;k<27;k++){
        const n=k*k+3*k*j+side*j+7, h=.22+.03*(n%5);
        metal.push(block(spines[n%7],.108,h,.27,x-1.56+.12*k,y+h/2+.03,-9.82));
      }
    }
    bulbs.push(block(0xffdeb0,2.79,.1,.39,x,3.25,-10.23));
  }
  const panes=new THREE.Mesh(join(glass),new THREE.MeshStandardMaterial({vertexColors:true,transparent:true,
    opacity:.31,roughness:.16,metalness:.22,depthWrite:false}));
  const panel=sign('BUD WERNER MEMORIAL LIBRARY',10.8,.79,-17.42,3.81,bronze,mid);
  panel.material.emissiveMap=panel.material.map; panel.material.emissive.setHex(0xaf987b); panel.userData.lamp=true;
  return group(front.mesh(),made(stone,'ashlar'),made(metal,'paint'),made(wood,'wood'),panes,lights(bulbs,0xffd390),panel);
}

export function library(wall:P2[]): Pick<Landmark,'build'|'fit'|'move'> {
  return {
    build:()=>new THREE.Group(),
    fit(o,land){
      if(o.children.length)return;
      const {x,y,z}=o.position, c=Math.cos(o.rotation.y), s=Math.sin(o.rotation.y);
      const foot=land(x+3.46*c-13*s,z-3.46*s-13*c);
      if(foot===null)return;
      const hall=rooms(wall);
      hall.position.y=foot-y+.16;
      o.add(hall);
    },
    move(o,_t,night){
      if(o.userData.dusk===night||!o.children.length)return;
      o.userData.dusk=night;
      flood(o,night,0xffc992,.27,6); shine(o,night,1.15);
    },
  };
}
