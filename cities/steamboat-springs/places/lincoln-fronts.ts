import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import type { World } from '../../../src/world';
import { box, dye, made, prism, rect } from '../../../src/landmarks/kit';
import { sign } from '../../../src/landmarks/outdoors';
import { along, NINTH } from '../lincoln';

// Metres along Lincoln from Ninth, offset, trim, number and colour of canvas hoods.
// A pin identifies a wall. The map supplies its ends, window spacing and roof elevation.
const cream=0xffe4b7, buff=0xe2ba88, brick=0xa84832, oxblood=0x852c2a, pine=0x23594b, blue=0x305875,
  bronze=0x48332e, cedar=0x985537, iron=0x2c3439, white=0xf2f6ff;
type Front = [number,number,number,number?,number?];
const fronts:Front[]=[
  [-320,28,pine,2,blue],[-300,-15,cream],[-267,18,buff,2,pine],[-261,-10,oxblood],
  [-218,-15,cream],[-208,17,brick],[-174,17,buff,2,blue],[-157,-17,buff],[-152,18,brick],
  [-89,21,brick,3,pine],[-62,-13,buff],[-52,-13,cream],[-51,16,oxblood],[-44,-13,cream,2,oxblood],
  [-36,-13,cream],[-29,16,bronze,2,bronze],[-26,-13,oxblood],[-18,16,cream],
  [18,-13,brick],[30,16,buff],[37,16,brick],[44,16,buff],[45,-13,pine,1,cedar],
  [56,16,bronze],[57,-13,cedar],[68,16,buff],[69,-13,brick,2,oxblood],[80,-13,buff],[95,-13,brick],
  [131,-14,pine],[134,17,pine],[139,-14,cedar],[146,-14,brick,1,oxblood],[149,17,buff],
  [154,-14,cream],[164,17,buff,3,oxblood],[165,-14,buff],[177,-14,brick,1,brick],
  [182,18,buff],[199,17,buff],[210,-14,pine,3,oxblood],
  [279,-15,brick,2,pine],[281,16,buff,2,oxblood],[294,-15,blue],[298,16,buff],[313,-15,blue],[327,-14,oxblood],
  [370,24,buff],[405,15,buff,3,oxblood],[439,15,buff],[506,15,oxblood,2,brick],
  [512,-14,cream],[553,-33,cedar],[554,18,cream,3,pine],[615,15,buff,3,blue],
];

// The little signs in the book fix to a wall. These stand out on the forecourt.
function board(text:string,w:number,h:number,y:number,col:number,both=true){
  const f=sign(text,w,h,-.145,y,col);
  return faces(f,both);
}
function faces(f:ReturnType<typeof sign>,both=true){
  f.material.emissiveMap=f.material.map;
  const o=new THREE.Group();
  o.add(f);
  if(both){
    const back=f.clone();
    back.rotation.y=Math.PI; back.position.z=.145;
    o.add(back);
  }
  return o;
}
// Both approaches read GAS from left to right. Only the centre box is raised.
function gas(){
  const c=document.createElement('canvas');
  c.width=306; c.height=170;
  const g=c.getContext('2d')!;
  g.font='bold 106px sans-serif'; g.textAlign='center'; g.textBaseline='middle';
  for(let j=0;j<3;j++){
    const x=51+102*j,y=j===1?60:110;
    g.fillStyle='#fffaf0'; g.fillRect(x-46,y-56,92,112);
    g.fillStyle='#be1f19'; g.fillText('GAS'[j],x,y+5);
  }
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  const f=new THREE.Mesh(new THREE.PlaneGeometry(3.06,1.7).rotateY(Math.PI),new THREE.MeshLambertMaterial({map,alphaTest:.5}));
  f.userData.ownMap=true;
  f.position.set(0,4.5,-.145);
  return faces(f);
}
function blade(name:string,width:number,high:number,x:number,y:number,col:number){
  return {p:board(name,width,high,0,col),width,high,x,y};
}
function row(){
  const o=new THREE.Group(), paint=new THREE.MeshStandardMaterial({roughness:.73}), lamps=new THREE.MeshBasicMaterial();
  paint.userData.frosted=lamps.userData.frosted=true;
  const wood=new THREE.InstancedMesh(new THREE.BoxGeometry(),paint,2048);
  const light=new THREE.InstancedMesh(new THREE.BoxGeometry(),lamps,768);
  const arches=new THREE.InstancedMesh(new THREE.TorusGeometry(1,.119,6,20,Math.PI),paint,7);
  const fans=new THREE.InstancedMesh(new THREE.CircleGeometry(1,20,0,Math.PI),paint,6);
  const peaks=new THREE.InstancedMesh(prism(rect(2,1),0,1,white,rect(.002,1)),paint,3);
  for(const mesh of [wood,light,arches,fans,peaks]){
    mesh.castShadow=mesh.receiveShadow=mesh!==light;
    mesh.count=0;
    mesh.setColorAt(0,new THREE.Color());
    o.add(mesh);
  }
  const bank=made([dye(box(15,5,.17),0xb69c7b)],'brick');
  o.add(bank);
  const shack=board('THE SHACK',5.4,.64,0,0x613822,false);
  const center=board('LINCOLN COMMERCIAL CENTER',4.94,.61,0,blue,false);
  const pizza=blade('BEAU JO’S',1.91,1.04,-2.79,4.31,pine), mezcal=blade('DEL MEZCAL',2.86,1.25,.25,3.42,oxblood);
  const signs:[number,number,number,number,number,THREE.Group][]=[
    [-76,-15.5,3.42,1.54,4.68,board('CONOCO',3.42,1.54,4.68,0x99251a)],
    [378,16.8,2.84,1.36,2.81,board('BMO',2.84,1.36,2.81,blue)],
    [245,-15,3.85,1.03,5.93,board('SPACE STATION',3.85,1.03,5.93,0xb12118)],
    [415.8,14.1,4.74,1.96,7.75,board('TITLE CO.',4.74,1.96,7.75,pine)],
  ];
  signs[2][5].add(gas());
  o.add(shack,center,pizza.p,mezcal.p,...signs.map(r=>r[5]));
  const lit=new Set<THREE.MeshLambertMaterial>();
  o.traverse(m=>{if(m instanceof THREE.Mesh&&m.material.emissiveMap)lit.add(m.material);});
  o.userData.row={wood,light,arches,fans,peaks,bank,shack,center,pizza,mezcal,signs,lit,seen:-1,tiles:[]};
  return o;
}
interface Row {
  wood:THREE.InstancedMesh; light:THREE.InstancedMesh; arches:THREE.InstancedMesh; peaks:THREE.InstancedMesh;
  fans:THREE.InstancedMesh; bank:THREE.Mesh;
  shack:THREE.Group; center:THREE.Group; pizza:ReturnType<typeof blade>; mezcal:ReturnType<typeof blade>;
  signs:[number,number,number,number,number,THREE.Group][]; lit:Set<THREE.MeshLambertMaterial>;
  seen:number; tiles:Float32Array[];
}
const base=new THREE.Matrix4(), tilt=new THREE.Matrix4(), tint=new THREE.Color(), scale=new THREE.Vector3();
function put(mesh:THREE.InstancedMesh,col:number,x:number,y:number,z:number,a:number,b:number,d:number,pitch=0,roll=0){
  if(mesh.count===mesh.instanceMatrix.count)return;
  if(roll)tilt.makeRotationZ(roll);else tilt.makeRotationX(pitch);
  tilt.scale(scale.set(a,b,d)).setPosition(x,y,z).premultiply(base);
  mesh.setMatrixAt(mesh.count,tilt);
  mesh.setColorAt(mesh.count++,tint.setHex(col));
}
function dress(s:Row,front:Front,w:number,h:number,bays:number,snow:boolean){
  const [id,,trim,n=0,cloth]=front, half=w/2;
  const box=(col:number,x:number,y:number,z:number,a:number,b:number,d:number,pitch=0,roll=0)=>put(s.wood,col,x,y,z,a,b,d,pitch,roll);
  const cap=(x:number,y:number,len:number,deep:number,col:number)=>{
    box(col,x,y,.13,len,.16,deep);
    if(snow)box(white,x,y+.125,.135,len+.03,.11,deep+.035);
  };
  const post=(x:number,top:number,col:number,wide=.31,out=.16)=>{
    box(col,x,top/2-.34,out,wide,top+.68,.38);
    box(buff,x,.15,out,wide+.11,1.17,.47);
    box(cream,x,top-.11,out,wide+.09,.15,.51);
  };
  // The pressed brick bank at Eighth and the single great arch of the Homesteader.
  if(id===95||id===68){
    const count=id===95?6:1, bay=(w-.44)/count, r=bay*.454, y=count===6?3.1:1.54;
    for(let i=0;i<count;i++)put(s.arches,buff,(i-(count-1)/2)*bay,y,.24,r,r,r);
    for(let i=0;i<=count;i++)post((i-count/2)*bay,y,buff,count===6?.25:.64);
    if(count===6){
      // Fanlights in six arches. Two arches share a group of three sashes above.
      const sill=h-3.79, lintel=h-1.55, glass=0x314359;
      s.bank.visible=true;
      s.bank.position.set(0,(lintel+y)/2,.05).applyMatrix4(base);
      s.bank.rotation.setFromRotationMatrix(base);
      s.bank.scale.set(w/15,(lintel-y)/5,1);
      for(let i=0;i<6;i++){
        const x=(i-2.5)*bay;
        put(s.fans,glass,x,y,.156,r,r,1);
        box(iron,x,y,.19,r*1.86,.1,.16);
        for(let j=1;j<=5;j++){
          const t=j*Math.PI/6;
          box(bronze,x+r*.45*Math.cos(t),y+r*.45*Math.sin(t),.18,r*.91,.038,.04,0,t);
        }
      }
      for(const side of [-1,1])box(brick,side*(half-.16),h/2,.13,.32,h,.29);
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const x=(2*i+.44*j)*bay, mid=(sill+lintel)/2, a=bay*.44;
        box(iron,x,mid,.17,a,lintel-sill,.15);
        box(j===i?0x46596a:glass,x,mid,.253,a-.105,lintel-sill-.16,.03);
        box(iron,x,mid+.18,.28,a-.04,.064,.08);
      }
      box(brick,0,h-.77,.07,w,1.54,.31);
      box(buff,0,sill,.23,w-.28,.15,.46);
      box(cream,0,lintel,.18,w-.31,.24,.35);
    }
  }else if(id===18){
    // At Lyon Drug the inner pilasters stop on a stone course above the sign.
    const sill=h-3.42;
    for(const side of [-1,1])post(side*(half-.22),h-.17,brick,.42);
    for(let j=1;j<bays;j++)box(brick,(j/bays-.5)*w,(sill+h-.51)/2,.14,.4,h-.51-sill,.34);
    box(buff,0,sill,.16,w,.18,.51);
  }else{
    const piers=id===-89?6:id===-157?4:id===164?3:1;
    for(let j=0;j<=piers;j++)post((j/piers-.5)*(w-.43),h-.17,trim,piers===1?.28:.42);
  }
  cap(0,h+.09,w+.07,.65,id===18||id===95?buff:trim);
  if(id===294){
    // The Commercial Center's false front crosses the 5.46 m alley to the other shop.
    const x=half+2.73;
    box(blue,x,4.79,.03,6.04,2.44,.62);
    for(let j=0;j<10;j++)box(0xa8b9bb,x,3.96+j*.19,.35,5.34,.178,.09);
    for(const side of [-1,1]){
      box(blue,x+side*2.78,4.79,.41,.23,2.5,.23);
      put(s.light,cream,x+side*1.85,3.55,.04,.35,.08,.24);
    }
    box(cream,x,3.78,.36,5.64,.1,.3);
    s.center.visible=true;
    s.center.position.set(x,4.88,.27).applyMatrix4(base);
    s.center.rotation.setFromRotationMatrix(base); s.center.rotateY(Math.PI);
    cap(x,6.07,6.18,.89,blue);
  }
  if([18,95,164,-62,327,-152].includes(id)){
    box(cream,0,h-.48,.18,w-.22,.12,.39);
    for(let x=.47-half;x<half-.28;x+=.62)box(buff,x,h-.25,.23,.18,.27,.34);
  }
  // Stepped false fronts, and the peak over Lyon Drug.
  if([-44,-18,37,154,294,-152,405].includes(id)){
    const l=id===294?2:1;
    for(let i=0;i<l;i++){
      const x=(i-(l-1)/2)*w/l;
      box(id===154?brick:id===405?cedar:trim,x,h+.36,.035,w/l*.64,.7,.41);
      cap(x,h+.76,w/l*.65,.58,id===37?bronze:cream);
    }
  }
  if(id===18||id===-51||id===139){
    const roof=id===18, reach=roof?3.3:id===139?3.47:2.37, rise=roof?1.38:reach*.5;
    const y=roof?h+.21:id===139?3.21:h-.82, depth=roof?.66:2.02, out=roof?.16:.82;
    for(const side of [-1,1]){
      if(!roof)post(side*(reach-.29),y+.21,id===139?cedar:cream,.27,1.38);
      const a=side*reach/2, roll=-side*Math.atan(rise/reach), length=Math.hypot(reach,rise)+.18;
      box(roof?buff:bronze,a,y+rise/2,out,length,.19,depth,0,roll);
      if(snow)box(white,a,y+rise/2+.14,out,length,.13,depth+.03,0,roll);
    }
    put(s.peaks,roof?brick:id===139?cedar:0x95a3a6,0,y,out+depth/2-.25,reach,rise,.24);
    if(id===139){
      box(bronze,0,y,1.71,6.6,.71,.31);
      s.shack.visible=true;
      s.shack.position.set(0,y,1.74).applyMatrix4(base);
      s.shack.rotation.setFromRotationMatrix(base); s.shack.rotateY(Math.PI);
    }
  }
  // At Seventh, hang the signs off centre to clear the lamp and tree.
  if(id===210||id===199){
    const {p,x,y,width,high}=id===210?s.pizza:s.mezcal, z=width/2+.28;
    p.visible=true;
    p.position.set(x,y,z).applyMatrix4(base);
    p.rotation.setFromRotationMatrix(base); p.rotateY(Math.PI/2);
    box(iron,x,y,z,.27,high+.13,width+.12);
    for(const side of [-1,1])box(iron,x,y+side*high*.39,.16,.085,.08,.4);
    if(snow)box(white,x,y+high/2+.12,z,.33,.11,width+.16);
  }
  if(id===154){
    // Ruby Jane has two display cases with a rail of coats either side of the door.
    for(const side of [-1,1]){
      const mid=side*w/3;
      box(bronze,mid,.61,.17,2.24,.2,.45);
      box(bronze,mid,2.34,.17,2.24,.17,.45);
      put(s.light,0xbb9879,mid,1.47,.046,2.13,1.63,.04);
      for(const j of [-1,1])box(bronze,mid+j*1.08,1.48,.17,.08,1.63,.45);
      box(iron,mid,2.11,.2,2.1,.04,.04);
      for(let j=-1;j<=1;j++){
        const x=mid+j*.61, col=j===side?pine:j===0?oxblood:blue;
        box(iron,x,2.01,.2,.03,.21,.032);
        box(col,x,1.46,.2,.38,j?.96:.81,.21);
        for(const arm of [-1,1])box(col,x+arm*.215,1.6,.2,.13,.59,.16,0,arm*.15);
        box(buff,x,1.49,.314,.025,.74,.03);
      }
    }
  }
  if([95,68,553,-157,294,313,154,-36,199,370,298,439].includes(id))return;
  // Warm divided transoms above the display glass, with a dark recessed surround.
  const a=(w-.61)/bays, head=id===-26||id===-52?2.35:2.56;
  const panes=cloth?2:id%2?1:3;
  box(bronze,0,head,.048,w-.43,panes===1?.27:.38,.13);
  for(let i=0;i<bays;i++){
    const x=(i-(bays-1)/2)*a;
    const col=panes===1?0xc48e5c:panes===3?0xddc29a:(i+id)%3?0xe9ac6f:0xffd693;
    for(let j=0;j<panes;j++)put(s.light,col,x+((j+.5)/panes-.5)*a,head,.122,a*.87/panes,panes===1?.14:.228,.036);
  }
  if(!cloth)return;
  const pitch=id===177?.51:.36, span=(w-.54)/n, deep=id===164?1.84:1.48, hem=2.84;
  for(let i=0;i<n;i++){
    const x=(i-(n-1)/2)*span, len=span-.21, y=hem+Math.sin(pitch)*deep*.5, z=Math.cos(pitch)*deep*.5-.04;
    box(cloth,x,y,z,len,.13,deep+.1,pitch);
    if(snow)box(white,x,y+.11,z,len+.03,.12,deep+.12,pitch);
    box(cloth,x,hem-.09,2*z,len,.25,.14);
    box(cream,x,hem-.17,2*z+.075,len,.035,.025);
    for(const side of [-1,1]){
      const end=x+side*(len*.5-.12);
      box(iron,end,hem-.12,z,.057,.05,deep-.1);
      put(s.light,0xffd194,end,hem-.17,.76,.13,.06,.13);
    }
  }
}

function fit(o:THREE.Object3D,s:Row,world:World){
  const tiles=[...world.around(o.position.x,o.position.z,680)].map(t=>t.data).filter(d=>d.faces?.length);
  if(tiles.length===s.tiles.length&&tiles.every((d,i)=>d.faces===s.tiles[i]))return;
  s.tiles=tiles.map(d=>d.faces!);
  const {wood,light,arches,fans,peaks}=s;
  wood.count=light.count=arches.count=fans.count=peaks.count=0;
  s.shack.visible=s.center.visible=s.pizza.p.visible=s.mezcal.p.visible=s.bank.visible=false;
  for(const [a,c,w,h,y,p] of s.signs){
    const [u,v]=along(a,c),x=u+o.position.x,z=v+o.position.z;
    p.visible=!!world.tile(x,z);
    if(!p.visible)continue;
    p.position.set(u,world.bed(x,z)-o.position.y,v);
    p.rotation.y=Math.atan2(.788,.616);
    base.makeRotationY(p.rotation.y).setPosition(p.position);
    put(wood,iron,0,y,0,w+.16,h+.16,.27);
    put(wood,a===245?blue:iron,0,y/2-.26,0,.29,y+.38,.25);
    put(wood,buff,0,.24,0,.69,.82,.65);
    if(world.region.snow)put(wood,white,0,y+h/2+.13,0,w+.14,.12,.34);
    if(a!==245)continue;
    // A simple starburst above the old stacked light boxes at Seventh.
    for(let j=-1;j<=1;j++)put(wood,iron,j*1.02,j?4.25:4.75,0,1.02,1.21,.27);
    for(let j=0;j<10;j++){
      const t=j*Math.PI/5;
      put(wood,brick,.55*Math.cos(t),7.38+.55*Math.sin(t),0,1.1,.08,.1,0,t);
      put(light,cream,1.1*Math.cos(t),7.38+1.1*Math.sin(t),0,.15,.15,.15);
    }
    put(light,white,0,7.38,0,.56,.56,.48,0,Math.PI/4);
  }
  const done=new Set<Front>();
  for(const d of tiles){
    const f=d.faces!;
    for(let i=0;i<f.length;i+=12){
      const dx=f[i+2],dz=f[i+3],x=d.x+f[i]+dx/2,z=d.z+f[i+1]+dz/2;
      const u=x-o.position.x,v=z-o.position.z,c=.788*v-.616*u;
      if(Math.abs(c)>36||Math.abs(c)<8||Math.abs(.788*dz-.616*dx)>1.6||c*(.788*dx+.616*dz)<0)continue;
      const w=Math.hypot(dx,dz),a=.788*u+.616*v;
      if(w<4)continue;
      const front=fronts.find(([at,side])=>Math.abs(c-side)<2.6&&Math.abs(a-at)<w/2-.25);
      if(!front||done.has(front))continue;
      const y=world.bed(x,z)+.12,h=f[i+5]-y;
      if(h<3.1)continue;
      done.add(front);
      base.makeRotationY(Math.atan2(dz,-dx)).setPosition(u,y-o.position.y,v);
      dress(s,front,w,h,f[i+11],!!world.region.snow);
    }
  }
  for(const m of [wood,light,arches,fans,peaks]){
    m.instanceMatrix.needsUpdate=m.instanceColor!.needsUpdate=true;
    m.boundingSphere=null;
  }
}

export default [{
  name:'Lincoln Avenue storefronts',...NINTH,look:0,build:row,
  visit(o,_time,night,_x,_z,world){
    const s=o.userData.row as Row;
    if(s.seen!==world.version){fit(o,s,world);s.seen=world.version;}
    (s.light.material as THREE.MeshBasicMaterial).color.setScalar(.78+.36*night);
    for(const m of s.lit)m.emissive.setScalar(.22+.57*night);
    return false;
  },
}] satisfies Landmark[];
