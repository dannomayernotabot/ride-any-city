import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { Facade, flood, group, lights, made, prism, rect, shine, type P2, type P3, type Parts } from '../../../src/landmarks/kit';

const iron = 0x303439, zinc = 0x9ea6a8, slate = 0x4b535a, cream = 0xd4c6ae, pale = 0xe9e6db;
const blue = 0x527082;

// Put the many small panes, reveals and strips of flashing in one buffer per finish.
class Batch {
  xyz: number[] = [];
  rgb: number[] = [];
  parts: Parts = [];
  tint = new THREE.Color();
  quad(colour: number, a: P3, b: P3, c: P3, d: P3) {
    const {r,g,b:blue} = this.tint.setHex(colour);
    this.xyz.push(...a,...b,...c,...c,...d,...a);
    for (let i=0;i<6;i++) this.rgb.push(r,g,blue);
  }
  finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.xyz,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.rgb,3));
    g.computeVertexNormals();
    return [...this.parts,g];
  }
}

// Run from left to right as seen from the street. Depth is out towards the rider.
function wall([x,z]: P2, [end,back]: P2) {
  const w = Math.hypot(end-x,back-z), dx = (end-x)/w, dz = (back-z)/w;
  const at = (u: number, y: number, d: number): P3 => [x+dx*u-dz*d, y, z+dz*u+dx*d];
  function panel(g: Batch, colour: number, u: number, width: number, low: number, high: number, d: number, depth = 0) {
    const l = u-width/2, r = u+width/2;
    const a = at(l,low,d), b = at(r,low,d), c = at(r,high,d), e = at(l,high,d);
    g.quad(colour,a,b,c,e);
    if (!depth) return;
    const f = at(l,low,d-depth), h = at(r,low,d-depth), j = at(r,high,d-depth), k = at(l,high,d-depth);
    g.quad(colour,f,a,e,k); g.quad(colour,b,h,j,c);
    g.quad(colour,e,c,j,k); g.quad(colour,f,h,b,a);
  }
  return { at, panel, w };
}
type Wall = ReturnType<typeof wall>;

// One transparent sheet of plain lettering, also wrapped around the curved ticket hall.
class Letters {
  pos: number[] = [];
  uv: number[] = [];
  constructor(readonly rows: [string,string][]) {}
  face({at}: Wall, row: number, x: number, w: number, y: number, h: number, d: number, left=0, right=1) {
    const a=at(x-w/2,y-h/2,d), b=at(x+w/2,y-h/2,d), c=at(x+w/2,y+h/2,d), e=at(x-w/2,y+h/2,d);
    const v=1-row/this.rows.length, u=1-(row+1)/this.rows.length;
    this.pos.push(...a,...b,...c,...c,...e,...a);
    this.uv.push(left,u,right,u,right,v,right,v,left,v,left,u);
  }
  mesh() {
    const sheet = document.createElement('canvas');
    sheet.width=1024; sheet.height=this.rows.length*128;
    const pen=sheet.getContext('2d')!;
    pen.font='bold 124px Arial, sans-serif'; pen.textAlign='center';
    this.rows.forEach(([text,colour],i)=>{
      pen.save(); pen.translate(512,i*128+108);
      pen.scale(985/pen.measureText(text).width,1);
      pen.lineWidth=6; pen.strokeStyle=colour==='#184982' ? '#f0eee6' : '#282529';
      pen.strokeText(text,0,0); pen.fillStyle=colour; pen.fillText(text,0,0); pen.restore();
    });
    const map=new THREE.CanvasTexture(sheet); map.colorSpace=THREE.SRGBColorSpace;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2)); g.computeVertexNormals();
    const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map,alphaTest:.35,emissiveMap:map,emissive:0xffffff}));
    m.userData.ownMap=true;
    return m;
  }
}

class Hall {
  brick=new Batch(); stone=new Batch(); metal=new Batch(); pane=new Batch(); lamp=new Batch();
  windows=new Facade();
  // Only the outer face has rooms behind it. Keep the ends clear of the next bay.
  rooms({at}: Wall, x: number, w: number, y: number, h: number, floors: number, bays: number, shop=false, seed=x*.47) {
    const point=(u: number,d: number): P2=>{ const [a,,b]=at(u,0,d); return [a,b]; };
    const l=x-w/2, r=x+w/2;
    this.windows.ring([point(r,.105),point(l,.105),point(l,0),point(r,0)],y,y+h,
      {style:'glass',colour:0x586c79,bay:w/bays,floor:h/floors,shop,above:!shop,seed,skip:[1,2,3]});
  }
  // Door leaves sit inside the line of the piers. Carry the kick plates into the sloping pavement.
  doors(wall: Wall, x: number, w: number, n: number, y: number) {
    const {panel}=wall, step=w/n;
    // Pairs along the shops have displays. Give the full door banks one warm, lit lobby.
    if(n===2) this.rooms(wall,x,w,y-.12,3.92,1,n,true);
    else this.rooms(wall,x,w,y-.12,3.92,1,1,false,.1447);
    panel(this.metal,iron,x,w,y+2.61,y+3.78,.17);
    panel(this.metal,zinc,x,w,y+2.44,y+2.61,.22,.12);
    panel(this.metal,slate,x,w,y-1,y+.23,.18);
    for (let j=0;j<=n;j++) {
      const u=x-w/2+j*step;
      panel(this.metal,zinc,u,.12,y-1,y+2.6,.24,.13);
      if (j===n) break;
      panel(this.metal,slate,u+step/2,step,y+.78,y+.93,.18);
      panel(this.metal,pale,u+(j%2?.18:step-.18),.055,y+.65,y+1.43,.32,.15);
    }
  }
  plant(x: number, y: number, z: number) {
    this.metal.parts.push(prism(rect(5,3,x,z),y,y+1.5,slate),prism(rect(5.2,3.2,x,z),y+1.5,y+1.65,zinc));
    for(const s of [-1,1]){
      const side=wall([x-2.5*s,z+1.5*s],[x+2.5*s,z+1.5*s]);
      for(let i=1;i<6;i++) side.panel(this.metal,zinc,2.5,4.8,y+i*.23,y+i*.23+.09,.08);
    }
  }
  model(signs: Letters) {
    const glass=made(this.pane.finish(),'glass');
    glass.castShadow=false;
    return group(made(this.brick.finish(),'brick'), made(this.stone.finish(),'stone'), made(this.metal.finish(),'paint'),
      glass, lights(this.lamp.finish(),0xffcb86), this.windows.mesh(), signs.mesh());
  }
}
const move: Landmark['move'] = (o,_,night) => {
  const [brick,stone,metal,glass,,windows,letters]=o.children;
  flood(brick,night,0xffcea1,.29); flood(stone,night,0xffdcba,.29);
  flood(metal,night,0xa0c5ff,.25); flood(windows,night,0xbfdfff,.36);
  flood(glass,night,0xffdfb8,1.25);
  shine(o,night,2);
  (letters as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>).material.emissiveIntensity=.19+night*2;
};

const arena: P2[] = [[-74,-91],[59,-91],[59,-62],[75,-66],[82,-32],[82,-27],[76,85],[62,85],[58,67],
  [40,71],[40,80],[15,87],[-72,87],[-72,76],[-61,73],[-73,26]];

function littleCaesars() {
  const hall=new Hall(), {brick,stone,metal,pane,lamp,windows}=hall, strip=new Batch();
  const signs=new Letters([['LITTLE','#ff8524'],['CAESARS','#ff8524'],['ARENA','#fff6dd'],['LITTLE CAESARS ARENA','#ff943b'],['ENTRY','#fff5da']]);
  const clay=0x984e39, dark=0x643b34, buff=0xb8704b;
  brick.parts.push(prism(arena,-3,14.7,dark));
  // The bowl sits off-centre under a low oval cap. A lighter glazed roof covers the walk around it.
  const oval = (r: number): P2[] => Array.from({length:64},(_,i)=>[-17+55*r*Math.cos(i*Math.PI/32),-19+70*r*Math.sin(i*Math.PI/32)]);
  for (const [r,h,s,k,c] of [[1,14,1,22.7,0x838a91],[1,22.7,1.004,23.1,pale],[1.004,23.1,.996,26,zinc],[.996,26,.984,28,0xbcc2c3],[.984,28,.958,28.8,pale],[.958,28.8,.68,30,0xdeddd6],[.68,30,.02,30.8,0xd9d8d0]]) {
    const a=oval(r), b=oval(s);
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      metal.quad(c,[a[i][0],h,a[i][1]],[b[i][0],k,b[i][1]],[b[j][0],k,b[j][1]],[a[j][0],h,a[j][1]]);
    }
  }
  metal.parts.push(prism(oval(.022),30.7,30.82,zinc));
  const roof: P2[]=[[-60,-75],[51,-75],[60,-28],[56,61],[3,73],[-52,72],[-60,28]];
  const top: P2[]=roof.map(([x,z])=>[x*.84-3,z*.84-4]);
  metal.parts.push(prism(roof,14.5,22.7,0xa5bdc9,top));
  for (let i=0;i<roof.length;i++) {
    const a=wall(roof[i],roof[(i+1)%roof.length]), b=wall(top[i],top[(i+1)%top.length]);
    for(let j=0;j<a.w;j+=3.3) {
      const u=j*b.w/a.w;
      metal.quad(pale,a.at(j,14.76,0),a.at(j+.21,14.76,0),b.at(u+.21,22.92,0),b.at(u,22.92,0));
    }
  }
  // Narrow lofts against the west and north service streets.
  const back: P2[]=[[-74.3,-91.3],[59.3,-91.3],[59.3,-74],[-58,-74],[-59,27],[-51,74],[-61.4,74],[-73.3,26]];
  windows.ring(back,-.3,17.4,{style:'loft',colour:dark,bay:4.2,floor:4.5,shop:true});
  metal.parts.push(prism(back,17.4,17.8,slate));
  for(const x of [-61,-54,-47,19,26,33]) hall.plant(x,17.8,-83);
  // A recessed lobby between the retail buildings.
  function lobby(w: Wall, high: number, grade: number) {
    const {panel,w:span}=w, mid=span/2;
    panel(pane,blue,mid,span,grade-1,5+grade,.07);
    // The two levels of the concourse stay lit together.
    hall.rooms(w,mid,span,5+grade,high-5-grade,2,8,false,.455);
    for(let i=0;i<=8;i++) panel(metal,iron,i*span/8,.14,3.72+grade,high,.27,.24);
    for(let y=6;y<high;y+=2.55) panel(metal,iron,mid,span,.01+y,y+.11,.18,.14);
    for(const t of [-1,0,1]) hall.doors(w,mid+t*span*.3,span*.27,span>24?8:4,grade);
    for(const y of [6.5,11.6,high-.74]) {
      panel(metal,slate,mid,span,y,y+.35,.3,.23);
      for(let j=0;j<8;j++) panel(strip,pale,span*(j+.5)/8,span*.108,y-.21,y-.04,.17);
    }
    panel(metal,iron,mid,span,3.7+grade,5.5+grade,1.56,1.6);
    panel(metal,0xd95817,mid,span,3.86+grade,4.39+grade,1.58,.08);
    for(let j=0;j<12;j++) panel(lamp,pale,span*(j+.5)/12,span*.08,4+grade,4.17+grade,1.6);
    signs.face(w,4,mid,4.7,4.92+grade,1.16,1.6);
    panel(metal,zinc,mid,span,high-.3,high+.1,.5,.52);
  }
  // The glass is continuous behind each group of piers. Spandrels stop short of the brick.
  function shops(w: Wall, bays: number, h: number, colour: number, storeys: number, awning=false) {
    const {panel,w:span}=w, step=span/bays, mid=span/2, pier=step*.16, fh=(h-4.7)/storeys;
    panel(brick,colour,mid,span,-2,h,.035,.7);
    panel(metal,iron,mid,span,4,4.7,.37,.38);
    panel(stone,cream,mid,span,h-.21,h+.09,.53,.58);
    for(let j=0;j<=bays;j++){
      const u=j*step;
      panel(brick,colour,u,pier,-2,h-.21,.47,.48);
      panel(stone,slate,u,pier+.1,-2,.66,.54,.56);
      if(j>0 && j<bays) {
        panel(metal,iron,u,.35,4.8,5.41,.64,.2);
        panel(lamp,pale,u,.21,4.91,5.32,.66);
      }
      if(j===bays) break;
      const x=u+step/2, width=step-pier;
      const [a,,b]=w.at(x,0,0), grade=b>79 ? Math.max(-.22,Math.min(.44,a*.014)) : .1;
      if(j%3===1) {
        panel(pane,blue,x,width,-1,4,.1);
        hall.doors(w,x,2.6,2,grade);
      } else hall.rooms(w,x,width,grade,4-grade,1,3,true);
      hall.rooms(w,x,width,4.7,h-4.7,storeys,2);
      for(let k=0;k<storeys;k++){
        const y=4.7+k*fh;
        panel(metal,iron,x,width,y+fh-1.45,y+fh-1.36,.19);
        panel(metal,colour===iron?slate:iron,x,width,y+fh-.69,y+fh,.34,.32);
        panel(stone,slate,x,width,y,y+.13,.37,.3);
      }
      for(const t of [-.25,0,.25]) panel(metal,iron,x+width*t,.095,4.7,h-.5,.22,.11);
      if(awning) {
        const l=x-width/2, r=x+width/2;
        metal.quad(0x9a3026,w.at(l,3.1,2),w.at(r,3.1,2),w.at(r,4,.3),w.at(l,4,.3));
        panel(metal,0x85231f,x,width,2.86,3.11,2);
      } else panel(metal,slate,x,width,3.78,4,1.5,1.46);
      panel(lamp,pale,x,width*.65,3.78,3.85,1.51);
    }
  }
  // Henry Street, from the parking garage to the bank of glass doors.
  const henry: P2[]=[[-72,87],[-33,87],[-27,87],[6,87],[15,87],[40,80]];
  const upper: P2[]=[[-65,82],[-64,68],[37,66],[38,76],[12,82]];
  windows.ring(upper,13.8,18.6,{style:'loft',colour:0xabb1b0,bay:3.4,floor:4.8,above:true});
  metal.parts.push(prism(upper,18.6,18.96,zinc));
  for(const x of [-44,-37,-30,15,22]) hall.plant(x,18.96,74);
  for(let i=0;i<5;i++) shops(wall(henry[i],henry[i+1]),[6,1,5,1,5][i],[14.8,18.9,14.8,18,15.7][i],[clay,iron,dark,iron,buff][i],2,i===2);
  lobby(wall([40,71],[58,67]),16.7,-.14);
  // Woodward turns past the tall corner blade, a break in the parapet and the north entrance.
  const corner=wall([62,85],[76,85]);
  shops(corner,2,19.3,iron,3);
  const wood=wall([76,85],[82,-27]);
  const along=(u: number): P2=>{ const [x,,z]=wood.at(u,0,0); return [x,z]; };
  const tower: P2[]=[[62,85],[59,69],[63,-32],[82,-27],[76,85]];
  metal.parts.push(prism(tower,14.55,19.06,slate),prism(tower,19.06,19.18,zinc));
  metal.parts.push(prism([[59,-62],[75,-66],[82,-32],[82,-27],[59,-30]],14.6,18.31,zinc));
  for(const z of [-13,-7,24,30,62,68]) hall.plant(68,19.18,z);
  shops(wall(along(0),along(48)),7,19.35,0x513932,3);
  shops(wall(along(48),along(80)),5,19.25,dark,3);
  shops(wall(along(80),along(112)),5,19.45,clay,3);
  shops(wall([82,-27],[82,-32]),1,19.4,clay,3);
  lobby(wall([82,-32],[78,-51.4]),17.8,.35);
  shops(wall([78,-51.4],[75,-66]),3,18.5,dark,3);
  shops(wall([75,-66],[59,-62]),3,18.5,clay,3);
  shops(wall([58,67],[62,85]),3,19.35,dark,3);
  corner.panel(metal,iron,7,10.3,17.3,24.85,.83,1.5);
  for(const x of [1.87,12.13]) corner.panel(metal,zinc,x,.29,4.26,25,.94,.56);
  for(let i=0;i<3;i++) signs.face(corner,i,7,[6.9,9,6.6][i],23.24-2.12*i,2.37,.88);
  for(let u=73;u<=109;u+=3) wood.panel(metal,iron,u,.12,19.15,21.85,.06,.28);
  for(const y of [19.92,21.58]) wood.panel(metal,slate,91,36,y,y+.1,.2,.26);
  signs.face(wood,3,91,38,20.82,3.54,.38);
  wood.panel(metal,iron,6.86,13.72,3.76,5.46,1.64,1.64);
  signs.face(wood,3,6.23,11.74,4.68,1.21,1.69);
  wood.panel(lamp,pale,6.86,13.72,3.82,3.92,1.67);
  return hall.model(signs).add(lights(strip.finish(),0x89d7ff));
}

function ford() {
  const hall=new Hall(), {brick,stone,metal,pane,lamp,windows}=hall;
  const signs=new Letters([['FORD FIELD','#184982'],['GATE A','#ffffff']]);
  const clay=0x914635, tile=0x824338, limestone=0xcabca5;
  // Barrel vault. The arc runs along Brush, with translucent end walls above the lower roofs.
  const crown=(z: number)=>34-9*((z+10)/100)**2;
  for(let i=0;i<40;i++){
    const a=i*5-110, b=a+5, y=crown(a), h=crown(b);
    metal.quad(i%2?0xd9dbdb:0xd4d6d6,[-86,y,a],[-86,h,b],[81,h,b],[81,y,a]);
    metal.quad(0xb6bcbe,[-86,y+.03,a],[-86,y+.03,a+.09],[81,y+.03,a+.09],[81,y+.03,a]);
    for(const [x,t] of [[-84,-1],[79,1]]){
      const edge=(d: number,l: number,r: number,u: number,v: number,c: number)=>{
        const k=x+d*t;
        metal.quad(c,[k,l,a],[k,r,b],[k,v,b],[k,u,a]);
      };
      edge(0,18,18,y-4.6,h-4.6,0x7e969f);
      edge(1,y-4.6,h-4.6,y,h,0xbac0c4);
      metal.quad(slate,[x,y-4.6,a],[x,h-4.6,b],[x+t,h-4.6,b],[x+t,y-4.6,a]);
      edge(2, y-.32,h-.32,y,h,pale);
      for(const d of [0,2.5]) metal.quad(zinc,[x+t*.1,18,a+d],[x+t*.1,18,a+d+.09],[x+t*.1,crown(a+d)-4.6,a+d+.09],[x+t*.1,crown(a+d)-4.6,a+d]);
    }
  }
  for(const [z,x] of [[-110,81],[90,-86]]){
    const end=wall([x,z],[-5-x,z]);
    end.panel(metal,zinc,end.w/2,end.w,17,crown(z),0);
  }
  for(const [x,t] of [[-84,-1],[79,1]]) {
    const face=wall([x,-10+98*t],[x,-10-98*t]);
    for(let i=0;i<19;i++) face.panel(metal,zinc,98,196,19+.56*i,19.06+.56*i,.06);
    signs.face(face,0,98,27,31.55,3.25,1.07);
    for(const z of [-54,-45,22,31,40]) hall.plant(x+24*t,18.82,z);
  }
  // The round entrance meets the long run of brick and ribbed silver bays.
  const arc: P2[]=Array.from({length:17},(_,i)=>{
    const a=-.31+i*.103;
    return [-80-35*Math.cos(a),74+35*Math.sin(a)];
  });
  const base: P2[]=[[-122,-67],[121,-67],[121,79],[79,79],[79,89],[-84,89],[-84,100],[-88,100],[-88,109],...arc.slice().reverse(),[-122,63]];
  brick.parts.push(prism(base,-4,18.5,clay));
  stone.parts.push(prism(base,18.5,18.82,zinc));
  function bays(w: Wall, count: number) {
    const {panel}=w, step=w.w/count, span=step*.74, mid=w.w/2;
    panel(stone,cream,mid,w.w,18.08,18.55,.37,.38);
    for(const y of [11.85,13.71,15.57,17.43]) panel(stone,limestone,mid,w.w,y,y+.25,.14,.2);
    for(let i=0;i<count;i++){
      const u=step*(i+.5), [x,,z]=w.at(u,0,0), door=i%4===2;
      const grade=x<0 ? Math.max(-.62,-1-z*.02) : 1.02-.015*z;
      if(!door) panel(stone,limestone,u,step,-3,grade+.48,.16,.17);
      for(const y of door ? [5.3] : [grade+.29,5.3]) {
        const h=y===5.3?8.42:3.66;
        panel(stone,limestone,u,span+.22,y-.29,y+.27,.36,.38);
        panel(stone,cream,u,span+.22,h,h+.44,.23,.24);
        hall.rooms(w,u,span,y+.27,h-y-.27,1,4);
        for(const j of [-1,0,1]) panel(metal,iron,u+j*span/4,.1,y+.27,h,.23,.15);
        panel(metal,iron,u,span,h-.94,h-.84,.21,.14);
      }
      panel(metal,0xbac0c3,u,span,10.76,18.86,.63,.67);
      panel(metal,0x80898e,u,span+.05,10.69,10.83,.68,.69);
      // Each fold returns straight into the sheet.
      for(let j=0;j<17;j++) {
        const y=12.34+j*.38, l=u-span/2, r=u+span/2;
        metal.quad(j%3?zinc:0x868e92,w.at(l,y,.72),w.at(r,y,.72),w.at(r,y+.09,.63),w.at(l,y+.09,.63));
        metal.quad(slate,w.at(l,y,.63),w.at(r,y,.63),w.at(r,y,.72),w.at(l,y,.72));
      }
      for(const d of [-1,1]) {
        panel(metal,iron,u+d*span*.29,.36,11.14,11.45,.99,.4);
        panel(lamp,pale,u+d*span*.29,.29,11.38,11.45,1);
      }
      if(door){
        hall.doors(w,u,span,4,grade);
        panel(metal,slate,u,span+.5,grade+3.5,grade+3.87,1.24,1.3);
        panel(lamp,pale,u,span,grade+3.56,grade+3.64,1.25);
      }
    }
  }
  bays(wall([-122,-67],[-122,63]),16);
  bays(wall([-122,63],arc[0]),1);
  bays(wall([121,79],[121,-67]),18);
  for (let i=0;i<16;i++) {
    const w=wall(arc[i],arc[i+1]), {panel}=w, mid=w.w/2;
    panel(stone,cream,mid,w.w+.1,16.5,18.84,.54,.56);
    panel(metal,slate,mid,w.w+.12,18.81,19.09,1.05,1.12);
    hall.rooms(w,mid,w.w,4.1,8.1,4,2);
    panel(metal,iron,0,.15,3.5,12.2,.15,.14);
    panel(metal,iron,mid,.08,3.5,12.2,.15,.14);
    for(const h of [4.85,6.86,8.87,10.88,12.16]){
      panel(metal,0xb7bec0,mid,w.w+.05,h-.21,h,.39,.4);
      panel(metal,slate,mid,w.w,h-.38,h-.22,.23);
    }
    if(i===2 || i===8) {
      panel(stone,limestone,mid,1.56,13.7,15.26,.2,.24);
      panel(metal,slate,mid,.97,14,14.96,.23);
    } else if(i<2 || i>8) {
      for(const y of [13.25,14.38,15.51]) panel(stone,limestone,mid,w.w+.03,y,y+.2,.13,.16);
    } else signs.face(w,0,mid,w.w,14.46,2.8,.21,(i-3)/5,(i-2)/5);
    panel(pane,blue,mid,w.w,-1.4,3.7,.06);
    if(i%4!==3) hall.doors(w,mid,w.w-.14,3,-.48);
    else {
      panel(brick,tile,mid,1.24,-2,3.74,.36,.4);
      for(const s of [-1,1]) panel(metal,slate,mid+s*.79,.34,-2,3.74,.24);
    }
    panel(metal,iron,mid,w.w+.18,3.25,4.47,1.37,1.4);
    for(const y of [3.27,4.34]) panel(lamp,cream,mid,w.w+.15,y,y+.063,1.4);
    if(i%4===1) signs.face(w,1,mid,w.w*.93,3.87,.79,1.41);
  }
  // The old warehouse makes the south wall. Keep its loading courts and the walk to the garage.
  const south: P2[]=[[-88,119],[-108,119],[-108,141],[-113,141],[-113,155],[-31,155],[-31,128],[-19,128],
    [-19,155],[16,155],[16,133],[31,133],[31,125],[60,125],[60,155],[94,155],[94,119],[121,119],[121,79],[79,79],[79,89],[-84,89],[-84,100],[-88,100]];
  const north: P2[]=[[-122,-67],[-122,-102],[-104,-102],[-104,-115],[-77,-115],[-77,-124],[-64,-124],[-64,-118],
    [-11,-118],[-11,-129],[6,-129],[6,-118],[57,-118],[57,-124],[74,-124],[74,-119],[121,-119],[121,-67]];
  for(const ring of [south,north]){
    const old=ring===south, top=old?26:18.75, base=old?-.65:1.33;
    const service=old ? [] : [7,11,15];
    windows.ring(ring,base,top,{style:old?'loft':'brick',colour:old?tile:clay,bay:7,floor:4.5,above:true,skip:service});
    metal.parts.push(prism(ring,top,top+.45,zinc));
    for(const x of [-63,-56,-49,18,25,32,69,76]) hall.plant(x,top+.45,old?109:-97);
    for(let i=0;i<ring.length-1;i++) {
      const w=old?wall(ring[i],ring[i+1]):wall(ring[i+1],ring[i]), {panel}=w, n=Math.round(w.w/7);
      panel(stone,slate,w.w/2,w.w,-3,base+.23,.17,.2);
      if(w.w<8 || (old && i>16)) continue;
      panel(stone,limestone,w.w/2,w.w,top-.44,top,.4,.41);
      // On the north side the stair towers frame tall metal panels with small dark openings.
      if(service.includes(i)){
        const span=w.w/n;
        panel(brick,clay,w.w/2,w.w,base,top,0);
        for(let j=0;j<n;j++){
          const u=(j+.5)*span, wide=span-.88;
          panel(metal,0xc3c6c4,u,wide,3.9,top-.5,.13,.15);
          for(let k=1;k<=5;k++) panel(metal,zinc,u+wide*(k/6-.5),.045,4,top-.5,.16);
          for(const y of [8.3,14.4]){
            panel(metal,iron,u,1.68,y,y+2,.24,.12);
            for(let k=0;k<7;k++) panel(metal,slate,u,1.42,y+.14+k*.25,y+.29+k*.25,.27);
          }
          if(j%3===1){
            panel(metal,slate,u,3.7,base-.5,4.65,.21,.23);
            for(let k=0;k<8;k++) panel(metal,zinc,u,3.4,2+k*.31,2.24+k*.31,.22);
            panel(lamp,pale,u,1.4,4.9,5.03,.17);
          }
        }
      }
      for(let j=0;j<n;j++) {
        const u=j*w.w/n;
        panel(brick,tile,u,.92,-3,top-.45,.28,.4);
        for(const h of [4.1,top-2.3]) panel(stone,cream,u,1.02,h,h+.32,.39,.4);
      }
    }
  }
  return hall.model(signs);
}

export default [
  {
    name: 'Little Caesars Arena', lat: 42.341, lon: -83.055, look: 330, clear: 89,
    spots: [[72,71,21],[-48,82,13],[79,-48,9]],
    body: [arena],
    frontage: {width:0,noParking:0,free:[[49,73,9],[82,-48,10],[72,87,8]],
      lights:[[49,4,73,66,14,0,0,1,.65,.34],[81,5,67,44,12,0,0,1,.69,.37],[82,5,-48,72,14,0,0,1,.7,.36]]},
    build: littleCaesars, move,
  },
  {
    name: 'Ford Field', lat: 42.33995, lon: -83.0456, look: 334, clear: 104,
    spots: [[7,119,14]],
    body: [[[-122,-102],[-104,-102],[-104,-115],[-77,-115],[-77,-124],[-64,-124],[-64,-118],[-11,-118],
      [-11,-129],[6,-129],[6,-118],[57,-118],[57,-124],[74,-124],[74,-119],[121,-119],[121,119],
      [94,119],[94,155],[60,155],[60,125],[31,125],[31,133],[16,133],[16,155],[-19,155],[-19,128],
      [-31,128],[-31,155],[-113,155],[-113,141],[-108,141],[-108,119],[-88,119],[-88,109],
      [-98,104],[-107,97],[-112,89],[-115,78],[-114,63],[-122,63]]],
    frontage: {width:0,noParking:0,free:[[-124,-47,4],[-124,-14,4],[-124,18,4],[-124,51,4],[-129,95,6],[-119,71,7],[-117,87,10],[-105,103,9],[-92,111,8]],
      lights:[[-119,4,73],[-116,4,88],[-107,4,100],[-95,4,108]].map(([x,y,z])=>[x,y,z,47,11,0,0,1,.78,.54])},
    build: ford, move,
  },
] satisfies Landmark[];
