import * as THREE from 'three';
import { body, spots } from './lots';
import type { Landmark } from '../../src/landmarks';
import { firs, hash, sign, vapour } from '../../src/landmarks/outdoors';
import { bar, box, dye, flood, group, join, lights, made, prism, shine, rect, rod, Facade, type STYLE, type Parts, type P2, type P3 } from '../../src/landmarks/kit';

const iron = 0x283641, red = 0xa42e2a, cream = 0xf5e8cf, timber = 0x694334;
const block = (colour: number, ...p: Parameters<typeof box>) => dye(box(...p), colour);

// Looking up the landing slope the HS100 is on the left, HS75 beside it.
// K is the measured distance along the landing hill, not the height of the tower.
function jump(lat:number,lon:number,look:number,hs:number,k:number):Landmark {
  return {
    name:'Howelsen HS'+hs, lat,lon,look,
    build(){ return new THREE.Group(); },
    fit(o,land){
      if(o.children.length)return;
      const theta = look*Math.PI/180, c = Math.cos(theta), s = Math.sin(theta);
      const ground = (x:number,z:number) => (land(o.position.x+c*x-s*z,o.position.z+s*x+c*z) ?? o.position.y)-o.position.y;
      const p:Parts=[], painted:Parts=[], half=hs>50?1.65:1.14, len=.89*k, h=Math.max(1.3,k*.036);
      // The DEM rounds off the knoll. Raise the track just enough to clear it.
      const curve=(z:number)=>h+z*(.18+.54*Math.min(1,z/(len*.6))) - .54*Math.min(z,len*.6)*.5*Math.min(1,z/(len*.6));
      let lift=0;
      for(let i=1;i<=18;i++) {
        const z=i*len/18;
        lift=Math.max(lift,ground(0,z)-curve(z)+.65);
      }
      const height=(z:number)=>curve(z)+lift;
      for(let i=0;i<18;i++){
        const a=i*len/18, b=(i+1)*len/18, u=height(a), v=height(b), l=Math.hypot(b-a,v-u), r=-Math.atan2(v-u,b-a);
        const beam=(width:number,deep:number,x:number,y:number,colour:number)=>block(colour,width,deep,l+.03).rotateX(r).translate(x,(u+v)/2+y,(a+b)/2);
        painted.push(beam(2*half,.23,0,-.1,0xb3b5a8));
        for(const s of [-1,1]){
          p.push(beam(.12,.63,s*half,.19,timber)); painted.push(beam(.16,.09,s*half,.52,iron));
          if(!(i%2)){
            const foot=ground(s*half,a)-.6;
            p.push(dye(rod(.135,.12,u-foot,s*(half-.14),foot,a,5),timber));
          }
        }
      }
      const top=height(len);
      p.push(block(timber,2*half+2,.6,4,0,top-.25,len+1.96)); painted.push(block(red,2*half+2.3,.27,4.7,0,top+2.7,len+1.8));
      for(const s of [-1,1])p.push(block(timber,.2,3.1,3.9,s*(half+.75),top+1.2,len+1.88));
      // Flared edges of the landing hill follow the ground to the run-out.
      for(const side of [-1,1]){
        let end:P3|undefined, distance=0;
        for(let j=0;distance<hs*1.25 && j<80;j++){
          const x=side*(half+1+Math.min(k,distance)*.066), z=-j*2.4, point:P3=[x,ground(x,z)+.38,z];
          if (end) {
            painted.push(dye(bar(end,point,.14,.14,4),distance>k && distance<hs ? red : iron));
            distance+=Math.hypot(point[1]-end[1],2.4);
          }
          if(!(j%3))painted.push(block(iron,.14,1.26,.14,x,point[1]-.35,z));
          end=point;
        }
      }
      o.add(made(p,'wood'),made(painted,'paint'));
    }
  };
}

// Takeoffs from the two long summer mats and the smaller hills beside them.
// HS and K are from the Winter Sports Club and Ski Jumping Hill Archive.
const town: Landmark[] = [
  { name:'Aspen Street',lat:40.4893471,lon:-106.8331238,look:37.4,body,spots,
    build:()=>new THREE.Group(),
    fit(o,land){o.userData.land=land;o.userData.street?.fit();},
    visit(o,_time,night,x,z,world){
      if(o.userData.street)o.userData.street.visit(x,z,night);
      else if(!o.userData.loading){
        // Away from the street leave the first frame to the ride.
        if(!o.userData.waited&&Math.hypot(x,z)>300){o.userData.waited=true;return false;}
        o.userData.loading=true;
        void Promise.all([import('./houses'),import('./aspen')]).then(([m,{ASPEN}])=>{
          if(o.parent)o.userData.street=m.street(o,ASPEN,!!world.region.snow,o.userData.land,(a,b)=>world.rise(a,b));
        }).catch(()=>setTimeout(()=>{o.userData.loading=false;},8000));
      }
      return false;
    },
  },
  jump(40.48235,-106.84033,39,100,90), jump(40.48261,-106.84031,39,75,68),
  jump(40.48292,-106.84029,40,45,41), jump(40.48308,-106.84023,41,30,27),
  jump(40.48320,-106.84025,43,20,18), jump(40.48331,-106.84030,43,8,7),
];

type Details = (o: THREE.Group, p: Parts, front: number) => void;
function house(name:string, lat:number, lon:number, look:number, w:number, d:number, h:number, tint:number,
    style:keyof typeof STYLE, detail:Details, shop=false, pitch=0):Landmark {
  return {
    name, lat, lon, look, clear: Math.min(w*.52,14), body: [rect(w,d)],
    build() {
      const o = group(new Facade().ring(rect(w,d),0,h,{style,colour:tint,bay:3.25,floor:3.8,shop}).mesh());
      const p:Parts = [block(0x705849,w+.2,4.45,d+.2,0,-1.8)];
      if (pitch) {
        p.push(prism(rect(w,d),h-.05,h+pitch,tint,rect(.03,d)));
        const run = w/2+.88;
        for (const s of [-1,1]) p.push(block(iron,Math.hypot(run,pitch+.4),.29,d+2.6)
          .rotateZ(-s*Math.atan2(pitch+.4,run)).translate(s*run/2,h+pitch/2,0));
      } else p.push(block(0x584f45,w+.5,.38,d+.54,0,h));
      detail(o,p,-d/2);
      o.add(made(p,pitch ? 'wood' : 'paint'));
      return o;
    },
  };
}

// Irregular hotel footprints from Overture. Keep the actual courts and open
// passages between wings. Balconies are grouped in vertical stacks.
function hotel(name:string,lat:number,lon:number,levels:number,colour:number,ring:P2[]):Landmark {
  const h = levels*3.15+1;
  return {
    name, lat, lon, body:[ring], clear:28,
    build(){
      const p:Parts=[prism(ring,-26,.55,0x675449),prism(ring,h,h+.85,iron)], trim:Parts=[];
      for(let i=0;i<ring.length;i++){
        const [x,z]=ring[i], [u,v]=ring[(i+1)%ring.length], l=Math.hypot(u-x,v-z);
        if (l<8) continue;
        const yaw=Math.atan2(z-v,u-x), deck=(w:number,t:number,d:number,at:number,y:number,off:number,c:number) =>
          block(c,w,t,d,at,y,off).rotateY(yaw).translate(x,0,z);
        trim.push(deck(l+.75,.6,1.5,l/2,h,0,timber));
        for (let a=3; a<l-1.5; a+=6.3) {
          for(let k=1;k<levels;k++){
            const y=k*h/levels;
            trim.push(deck(3.25,.25,1.65,a,y,-.7,cream),deck(3.25,.82,.12,a,y+.51,-1.45,0x503c32));
          }
          trim.push(deck(.29,h-2,.29,a-1.6,h/2+1,-1.45,timber));
        }
      }
      return group(new Facade().ring(ring,0,h,{style:'modern',colour,bay:3.1,floor:h/levels,shop:true}).mesh(),made(p,'stone'),made(trim,'wood'));
    },
  };
}

function lodge(name:string): Details {
  return (o,p,f)=>{
    for(const x of [-6,-2,2,6]){
      p.push(block(timber,.43,4,.43,x,1.8,f-2.5),block(0x827665,.75,2.2,.75,x,.35,f-2.5));
    }
    p.push(block(timber,14,.54,3.15,0,3.7,f-1.45),block(iron,14.6,.22,3.45,0,4.05,f-1.5));
    o.add(sign(name,11,1.03,f-3.06,3.55));
  };
}

function rodeo(): Landmark {
  return {
    name:'Brent Romick Rodeo Arena',lat:40.48265,lon:-106.83428,look:30,
    build(){return new THREE.Group();},
    fit(o,land){
      if(o.children.length)return;
      const p:Parts=[], point=(x:number,z:number):P3=>[x,(land(o.position.x+.866*x-.5*z,o.position.z+.5*x+.866*z)??o.position.y)-o.position.y,z];
      const fence = (x:number,z:number,a:number,b:number) => {
        const [u,v,w] = point(x,z), [r,s,t] = point(a,b);
        p.push(block(cream,.17,2,.17,u,v+.78,w));
        for(const y of [.54,1.45])p.push(dye(bar([u,v+y,w],[r,s+y,t],.086,.086,4),cream));
      };
      for (const s of [-1,1]) {
        for(let i=-60;i<60;i+=4) fence(i,s*41,i+4,s*41);
        for(let j=0;j<24;j++){
          const a=j*Math.PI/24, b=(j+1)*Math.PI/24;
          fence(s*(60+41*Math.sin(a)),41*Math.cos(a),s*(60+41*Math.sin(b)),41*Math.cos(b));
        }
        for(let i=-40;i<=40;i+=10) {
          const [x,y,z]=point(i,s*48);
          for(let j=0;j<9;j++)p.push(block(j%3 ? 0x777575 : red,9.94,.35+j*.38,1,x,y+j*.19,z+s*j*.93));
        }
      }
      o.add(made(p,'paint'));
    }
  };
}

town.push(
  house('Howelsen Lodge',40.483222,-106.837956,36,31,38,6.5,0x985634,'loft',lodge('HOWELSEN HILL'),false,4.6),
  house('Howelsen Ice Arena',40.481162,-106.831577,39,45,88,7,0x944437,'bands',lodge('HOWELSEN ICE ARENA'),false,4),
  rodeo(),
  house('The Range',40.45704,-106.804514,9,51,15,8,0x8c5331,'loft',lodge('THE RANGE'),true),
  house('Steamboat Stage',40.457353,-106.804064,5,15,11,4.5,0x633925,'glass',lodge('STEAMBOAT STAGE'),false,2),
  house('Steamboat Square',40.457707,-106.803181,254,8.5,23,4,0x7b4a32,'glass',lodge('STEAMBOAT SQUARE'),true,1.8),
  hotel('Sheraton Steamboat Resort Villas',40.458175,-106.804668,8,0xc4ae97,[
    [-51.3,-17.9],[-50.8,-59.7],[-15.8,-59.3],[-16.3,-26.1],[-24.9,-26.1],[-24.9,-21.6],[-16.3,-21.6],[-16.3,-15.2],
    [-7.2,-15.2],[-4.0,-12.0],[-4.0,-7.9],[-0.4,-7.9],[-0.8,3.0],[12.3,3.0],[12.3,-17.5],[23.7,-17.5],
    [23.2,-7.5],[38.7,-7.5],[38.7,-23.4],[36.9,-26.6],[36.9,-39.7],[41.0,-43.4],[56.9,-28.8],[56.9,-26.6],
    [63.2,-26.1],[63.2,-22.5],[64.6,-22.5],[64.1,-11.1],[62.8,-11.1],[62.8,-5.2],[52.3,-5.7],[52.3,24.3],
    [37.3,24.3],[40.0,47.5],[34.6,51.1],[33.2,58.4],[11.9,58.4],[12.8,39.8],[1.4,39.3],[1.9,19.8],
    [-58.1,19.3],[-57.6,-17.9],
  ]),
  hotel('The Steamboat Grand',40.458567,-106.807009,7,0xbb8865,[
    [10.7,-17.4],[-35.6,-58.8],[-80.1,-32.9],[-93.8,-56.0],[-87.0,-60.1],[-88.3,-62.8],[-86.5,-63.8],[-85.1,-68.7],
    [-80.1,-71.5],[-75.6,-70.1],[-42.4,-89.2],[-42.0,-92.4],[-38.3,-94.2],[-35.2,-93.3],[-33.3,-90.1],[-34.3,-87.4],
    // The mapped projection here is the porte-cochère over the driveway.
    [-9.3,-65.1],[-7.0,-67.4],[3.5,-58.3],[9.8,-52.4],[20.7,-42.9],[18.5,-40.6],[33.5,-27.4],[33.5,-23.8],[41.6,-23.8],[44.4,-21.5],
    [44.4,-17.4],[41.6,-15.1],[41.2,18.0],[44.8,18.0],[44.4,27.6],[42.1,27.6],[41.6,46.7],[44.4,46.7],
    [44.4,55.7],[41.6,55.7],[41.6,75.7],[44.8,78.9],[44.4,83.0],[41.2,86.2],[35.7,85.7],[35.7,90.3],
    [21.6,105.3],[18.5,102.5],[13.0,108.5],[8.0,103.5],[3.9,108.0],[-4.3,99.8],[-0.2,95.7],[-3.8,92.6],
    [9.8,78.5],
  ]),
  hotel('One Steamboat Place',40.456702,-106.804739,5,0xab7557,[
    [-3.0,-18.8],[-1.7,-26.5],[11.1,-27.0],[19.7,-21.5],[31.5,-19.3],[29.2,-6.5],[26.5,-6.1],[24.2,6.6],
    [17.0,5.3],[7.4,20.7],[-14.8,33.5],[-18.0,26.6],[-21.2,27.1],[-22.6,24.4],[-26.2,25.3],[-29.8,11.6],
    [-26.2,8.5],[-28.0,3.9],[-19.4,-1.5],[-17.6,-4.3],[-6.2,-8.8],
  ]),
);

// Two belts of trees beside the large jumps that are missing in landcover.
// Follow the edges of the mats on the aerial, leaving the run-outs open.
town.push({
  name:'Howelsen Hill',lat:40.48235,lon:-106.84033,look:39,
  build(){ return new THREE.Group(); },
  fit(o,land) {
    if(o.children.length)return;
    const { tree, trunk } = firs(240);
    const m=new THREE.Matrix4();
    let n=0;
    for(const side of [-1,1])for(let i=0;i<120;i++){
      const x=side*(side>0 ? 12+hash(i,12)*25 : 24+hash(i,16)*44), z=hash(i,8)*127-(side>0?34:9);
      const y=land(o.position.x+.777*x-.629*z,o.position.z+.629*x+.777*z);
      if(y===null)continue;
      const r=.85+hash(i,5)*.95;
      m.makeRotationY(i*3.53).scale(new THREE.Vector3(r,r,r)).setPosition(x,y-o.position.y-.5,z);
      tree.setMatrixAt(n,m);trunk.setMatrixAt(n++,m);
    }
    tree.count=trunk.count=n;
    o.add(tree,trunk);
  }
});

// The public promenade runs north from the stage. The paving, benches and
// pairs of ski racks are fitted to the grade of the square.
town.push({
  name:'Steamboat Square promenade',lat:40.45782,lon:-106.80389,
  build(){return new THREE.Group();},
  fit(o,land){
    if(o.children.length)return;
    const p:Parts=[], slab:Parts=[];
    const at=(x:number,z:number)=>(land(o.position.x+x,o.position.z+z)??o.position.y)-o.position.y;
    for(let i=-18;i<12;i++)for(let j=-2;j<2;j++){
      const z=i*4, x=j*3-z*.09;
      const tile=block((i+j)%2 ? 0xad9780 : 0xb29d85,3.05,.16,4.07);
      const a=tile.attributes.position;
      for(let k=0;k<a.count;k++){
        const v=z+a.getZ(k),u=x+a.getX(k)-a.getZ(k)*.09;
        a.setXYZ(k,u,at(u,v)+a.getY(k)+.065,v);
      }
      slab.push(tile);
    }
    for(const z of [-64,-46,-28,-10,8,26,42]){
      const x=6.45-.09*z,y=at(x,z);
      p.push(block(iron,.17,4.62,.17,x,y+2.14,z),block(cream,.51,.74,.51,x,y+4.6,z),block(iron,.71,.13,.71,x,y+5,z));
      for(const s of [-1,1])p.push(block(timber,.18,1.24,.22,x,y+.53,z+4+1.76*s),
        block(iron,.88,.16,.29,x,y+.05,z+4+1.76*s));
      p.push(block(timber,.24,.25,3.94,x,y+1.23,z+4));
      for(let j=0;j<6;j++){
        const t=z+2.6+j*.54;
        for(const v of [-.07,.07])p.push(block([red,iron,0x126281,0xe5a22f][(j+2)%4],.07,1.78,.104).rotateZ(-.21).translate(x-.23,y+.86,t+v));
      }
      const a=x-14, b=at(a,z);
      p.push(block(timber,.64,.12,3.4,a,b+.51,z),block(timber,.12,.54,3.4,a-.3,b+.82,z));
      for(const s of [-1,1])p.push(block(iron,.49,.81,.18,a,b+.11,z+1.22*s));
    }
    o.add(made(p,'wood'),made(slab,'concrete'));
  }
});

// Lincoln Avenue. The plan and orientation come from the building outlines.
// The coloured cornices, masonry, shop windows and roof profiles are estimates.
town.push(
  house('Routt County Historic Courthouse',40.484888,-106.831617,218,37,19.3,11.6,0xc8a674,'brick',(o,p,z)=>{
    const stone=0xe4cda7, brick=0xba965f;
    p.push(block(stone,37.6,1.25,19.9,0,.45),block(stone,37.85,.43,20.1,0,10.87),
      block(brick,11.6,12.6,1.57,0,6.14,z-.48),block(stone,12,.36,2.27,0,12.43,z-.48),
      block(0x462d22,3.42,3.94,.19,0,2.4,z-1.32),block(stone,6,.36,2.8,0,6.52,z-1.96),
      dye(new THREE.CircleGeometry(1.71,20).translate(0,4.14,z-1.43),0x462d22),
      dye(new THREE.TorusGeometry(1.93,.24,6,20,Math.PI).translate(0,4.14,z-1.49),stone));
    for(let j=0;j<6;j++)p.push(block(stone,6,.16*(j+1),3.4-j*.38,0,.08*j,z-2.5+j*.16));
    for(const s of [-1,1]){
      for(const x of [1.93,2.48])p.push(block(stone,.49,4.12,.52,s*x,2.19,z-1.42));
      for(let j=0;j<5;j++)p.push(block(0x68442d,1.3,.48,.11,s*.82,1.42+j*.61,z-1.5));
      for(const x of [3.73,5.33,7,10.85,14.67,18.04]){
        const face=z-(x<6?1.29:.13);
        p.push(block(brick,.56,9.84,.44,s*x,5.95,face),block(stone,.82,.27,.61,s*x,10.35,face));
      }
      for(const x of [4.54,8.92,12.74,16.43])for(const y of [3.12,8.61]){
        const face=z-(x<6?1.48:.26);
        for(const d of x<6?[0]:[-.65,.65]){
          p.push(block(iron,1.04,2.94,.16,s*x+d,y,face),
            block(stone,1.26,.18,.32,s*x+d,y-1.47,face),block(stone,1.09,.084,.24,s*x+d,y+.77,face));
        }
        p.push(block(stone,1.14,1.06,.25,s*x,5.84,face),block(brick,.82,.74,.29,s*x,5.84,face));
      }
      for(let j=0;j<9;j++)p.push(block(stone,.87,.6,.28,s*(6.6+j*1.37),11.45,z-.24));
    }
    p.push(block(iron,3.88,2.72,.16,0,8.61,z-1.32));
    for(let i=-2;i<=2;i++)p.push(block(stone,.12,2.8,.23,i*.94,8.61,z-1.35));
    o.add(sign('ROUTT COUNTY COURT HOUSE',10.3,.92,z-1.46,11.52,0x927045));
  }),
  house('F.M. Light & Sons',40.486840,-106.835153,218.7,15.1,43.6,5.32,0x664631,'brick',(o,p,z)=>{
    // A broad shingled overhang above the off-centre double doors.
    p.push(block(0x432e24,15.4,.38,2.11,0,3.56,z-.96),
      block(0x624633,15.36,.2,2.43).rotateX(-.72).translate(0,4.42,z-1.06),
      block(timber,15.6,.16,.71,0,5.39,z-.12));
    for(let i=-15;i<=15;i++){
      p.push(block(i%2?0x695444:0x503d33,.46,.09,2.45).rotateX(-.72).translate(i*.49,4.51,z-1.1),
        block(0xbda17b,.082,.78,.1,i*.49,5.79,z-.22));
    }
    p.push(block(0xb49872,15.34,.12,.16,0,6.16,z-.22));
    for(const x of [-7.37,-4.45,-1.48,1.48,4.45,7.37]){
      p.push(block(timber,.22,3.48,.41,x,1.61,z-.43),block(0xba9167,.35,.42,.53,x,3.19,z-.43));
      if(x!==1.48 && x!==4.45)p.push(block(0x997551,.28,3.56,.48,x,1.65,z-1.77));
    }
    for(const x of [-5.91,-2.96,0,5.91])p.push(block(0xbca07a,2.84,1.83,.71,x,-.25,z-.29));
    for(const x of [2.32,3.6])p.push(block(timber,1.23,2.85,.18,x,1.53,z-.15),
      block(0x213034,.98,1.84,.23,x,1.82,z-.18),block(0xd7b374,.065,.53,.12,x,1.35,z-.33));
    for(let j=0;j<6;j++)p.push(block(0x927860,2.85,.18*(6-j),.31,2.96,-.54-.09*j,z-.31-j*.3));
    const board=sign('F.M. LIGHT & SONS',12.95,1.04,z-2.03,4.26,0xe6ae28);
    const ctx=(board.material.map!.image as HTMLCanvasElement).getContext('2d')!;
    ctx.fillStyle='#241910';ctx.fillRect(0,0,512,48);ctx.fillStyle='#f2c136';ctx.fillRect(3,3,506,42);
    ctx.fillStyle='#271d15';ctx.fillText('F.M. LIGHT & SONS',256,25,480);
    board.material.emissiveMap=board.material.map;
    board.material.emissive.setScalar(.27);
    o.add(board);
  },true),
  house('Chief Theater',40.486069,-106.83525,37.3,16.05,43.45,6.2,0x947251,'brick',(o,p,z)=>{
    // The marquee has curved returns with a raised centre above the arch.
    const trim=0xe7d9b6, green=0x21423b;
    p.push(block(0xb08b65,9.1,1.75,.92,0,6.86,z-.15),
      prism(rect(7,.88,0,z-.15),7.68,9.33,0xb08b65,rect(.21,.88,0,z-.15)),
      block(trim,5.89,.93,.36,0,7.22,z-.63),
      block(0x322b23,4.32,2.97,.24,0,1.44,z-.25),
      dye(new THREE.CircleGeometry(2.18,24).translate(0,2.84,z-.39),0x322b23));
    for(const r of [2.23,2.52])p.push(dye(new THREE.TorusGeometry(r,.107,6,20,Math.PI).translate(0,2.84,z-.62),trim));
    for(const s of [-1,1]){
      p.push(block(0x825535,1.38,2.93,.17,.75*s,1.52,z-.46),block(iron,1.06,2.06,.16,.75*s,1.79,z-.57),
        block(trim,.19,3,.39,2.34*s,1.41,z-.55),block(green,4.13,.16,1.31).rotateX(-.31).translate(5.23*s,3.41,z-.72),
        block(0xb59676,.6,7.92,.94,4.31*s,3.81,z-.3),block(trim,.78,.2,1.12,4.31*s,7.89,z-.3));
      for(const [y,h,c] of [[4.3,.21,green],[5.04,1.33,cream],[5.79,.2,green]])p.push(dye(rod(1.64,1.64,h,2.87*s,y-h/2,z-1.64,20),c));
      for(let j=0;j<3;j++)p.push(block(iron,2.24,.041,.1,2.59*s,4.76+j*.3,z-3.23));
    }
    p.push(block(green,6.26,1.74,3.4,0,5.01,z-1.62),block(trim,6.54,.17,3.62,0,4.19,z-1.68),
      prism(rect(3.6,3.64,0,z-1.69),5.83,6.57,green,rect(.09,3.64,0,z-1.69)));
    for(let i=-12;i<=12;i++)p.push(block(0xffefbb,.11,.11,.13,i*.25,4.21,z-3.49));
    const marquee=sign('C H I E F',4.63,1.02,z-3.35,5,green);
    marquee.material.emissiveMap=marquee.material.map;
    marquee.material.emissive.setScalar(.72);
    o.add(sign('CHIEF PLAZA',5.79,.87,z-.83,7.23,0x896945),marquee);
  },true),
  house('Steamboat Art Museum',40.485984,-106.835105,37.3,14.84,43.25,9.28,0xa85538,'brick',(o,p,z)=>{
    const stone=0xc9b08a;
    for(const s of [-1,1]){
      for(let j=0;j<9;j++)p.push(block(stone,j%2?.89:1.29,.44,.37,s*6.83,4.8+j*.46,z-.2));
      for(const x of [1.92,4.35,6.92])p.push(block(stone,.54,4.74,.86,s*x,2.1,z-.21));
      for(const x of [3.13,5.63])p.push(block(iron,1.88,2.92,.23,s*x,2.11,z-.23),
        block(stone,2.29,.31,.61,s*x,.59,z-.35),block(0x6d5541,1.98,.12,.28,s*x,2.94,z-.29));
      for(const x of [1.22,3.66,6.1])p.push(block(iron,1.29,2.7,.23,s*x,6.65,z-.18),
        block(stone,1.59,.29,.51,s*x,8.06,z-.21),block(stone,1.42,.16,.31,s*x,5.27,z-.22));
    }
    p.push(block(iron,3.36,2.81,.27,0,1.36,z-.23),dye(new THREE.CircleGeometry(1.66,18).translate(0,2.51,z-.36),iron));
    for(let i=0;i<13;i++){
      const a=(i+.5)*Math.PI/13;
      p.push(block(stone,i===6?.66:.5,.45,.62).rotateZ(a).translate(1.92*Math.cos(a),2.51+1.92*Math.sin(a),z-.37));
    }
    for(const y of [4.54,8.76,9.19])p.push(block(stone,15.16,.24,.93,0,y,z-.26));
    for(const s of [-1,1])p.push(block(0x70462d,1.44,2.67,.18,.75*s,1.29,z-.44),
      block(iron,1.13,1.67,.24,.75*s,1.54,z-.5),block(0xc5a462,.08,.52,.17,.18*s,1.36,z-.68));
    o.add(sign('STEAMBOAT ART MUSEUM',7.32,.58,z-.76,4.65,0x364440));
  }),
  house('Tread of Pioneers Museum',40.487350,-106.833767,219,21,34,6.4,0xe2d1ab,'plaster',(o,p,z)=>{
    for(let x=-7;x<=7;x+=3.5)p.push(block(cream,.23,3.22,.23,x,1.43,z-2));
    p.push(block(0x36615a,15.2,.31,2.8,0,3,z-1.28),block(timber,15.2,.58,2.4,0,-.07,z-1));
    o.add(sign('TREAD OF PIONEERS',8,.81,z-2.71,2.95));
  },false,4),
  house('Depot Art Center',40.489296,-106.842733,30,39.6,13.6,4.2,0x994f37,'brick',(o,p,z)=>{
    p.push(prism(rect(43,17),4.17,8,0x643727,rect(30,.16)),block(iron,43.16,.36,17.28,0,4.2));
    for(const s of [-1,1])for(let x=-17;x<=17;x+=3.4)p.push(dye(bar([x,3,6.76*s],[x,4.1,8.54*s],.15,.15,4),timber));
    o.add(sign('STEAMBOAT SPRINGS',7,.77,z-.12,3.38));
  }),
  house('Bud Werner Memorial Library',40.488927,-106.840329,227.7,54,32,8.8,0x914733,'loft',(o,p,z)=>{
    for(let i=-22;i<=22;i+=4)p.push(block(0xd4b990,.5,8.7,.84,i,4.31,z));
    p.push(block(iron,56,.42,34,0,9),block(timber,18,.54,3,0,4.35,z-1.42));
    o.add(sign('BUD WERNER MEMORIAL LIBRARY',16,1.05,z-2.96,4.4));
  }),
);

// Rabbit Ears, on the motel side of Lincoln. Plain lettering on both faces.
town.push({
  name:'Rabbit Ears Motel sign',lat:40.482373,lon:-106.828573,look:354,
  build(){
    const pink=0xd46789, beige=0xe1bc96, p:Parts=[];
    for(const s of [-1,1]){
      p.push(block(iron,.14,5.14,.16,1.43*s,.17),
        dye(new THREE.SphereGeometry(.37,9,8).scale(1,4,.42).rotateZ(s*.21).translate(1.52-s*.49,6.18,0),cream));
    }
    p.push(block(pink,4.85,1.48,.41,0,4.06),block(beige,4.02,.85,.38,-.35,5.14),
      block(beige,.4,3.11,.36).rotateZ(.47).translate(2.16,4.03,0),
      block(pink,5.15,.62,.35,.43,2.46),block(pink,.43,2.75,.36).rotateZ(.59).translate(2.45,3.32,0),
      block(beige,3.92,.6,.33,-.3,3.04));
    const o=group(made(p,'paint'));
    for(const s of [-1,1]){
      const board=sign('',4.82,1.47,-s*.22,4.06,pink);
      board.rotation.y=s===1?0:Math.PI;
      const c=board.material.map!.image as HTMLCanvasElement, g=c.getContext('2d')!;
      g.font='bold 108px sans-serif';
      g.fillStyle='#522b36';g.fillText('M O T E L',260,87,469);
      g.fillStyle='#fff1ea';g.fillText('M O T E L',255,82,469);
      const upper=sign('Rabbit Ears',3.99,.83,-s*.21,5.14,0xc4906c,-.35);
      upper.rotation.y=board.rotation.y;
      o.add(board,upper);
    }
    for(const f of o.children){
      f.position.y+=1.85;
      if(f instanceof THREE.Mesh && f.material.map)f.material.emissiveMap=f.material.map;
    }
    return o;
  },
  visit(o,_t,night){
    if(o.userData.night!==night){
      for(const f of o.children)if(f instanceof THREE.Mesh && f.material.map)f.material.emissive.setScalar(night*.72);
      o.userData.night=night;
    }
    return false;
  }
});

// The fitness building wraps the west and north edges of the pool deck.
const baths:P2[] = [[-24.6,-15.9],[-23.7,-17.3],[-34.6,-25.4],[-18.2,-46.3],[10.9,-22.7],[6.3,-12.7],
  [10,-10.9],[5.4,1.4],[13.6,4.5],[10,14.5],[.4,10.9],[-6.9,31.3],[-18.7,26.8],[-17.8,24.1],[-25.5,20.9],[-17.8,-.5],[-20.5,-1.4],[-17.3,-10.4]];
// The tower roof is 42 ft above the main floor in the city's elevations.
// Keep the turns concentric, on common trestles beyond the soaking pools.
function flumes(p:Parts) {
  const ox=9, oz=9, steel=0x415460;
  p.push(block(0x80533a,7.6,7,7.8,ox,9,oz),block(steel,8.6,.32,8.8,ox,12.59,oz));
  for(const y of [8.1,11]){
    p.push(block(0x204354,7.72,1.55,7.92,ox,y,oz));
    for(let i=-3;i<=3;i++)p.push(block(steel,.12,1.66,8,ox+i,y,oz),block(steel,7.83,1.66,.12,ox,y,oz+i));
  }
  for(const x of [-3.8,3.8])for(const z of [-3.9,3.9])p.push(block(iron,.28,13.5,.28,ox+x,5.7,oz+z));
  for(const k of [0,1]){
    const r=5.86+2.08*k, points:P3[]=[[11,10.92,16-r],[17,10.53,16-r],[23,10.09,16-r]];
    for(let i=0;i<=19;i++){
      const a=(i/16-.25)*Math.PI*2;
      points.push([28+r*Math.cos(a),9.68-.233*i,16+r*Math.sin(a)]);
    }
    const x=26.4+k*2.16;
    points.push([28+r,4.9,17],[31.5+k*2.45,4.54,22+k],[x+.65,3.97,27],[x,3.33,31],[x,3.03,34.6]);
    const line=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)));
    const colour=k?0x176c93:0xc14b2c;
    p.push(dye(new THREE.TubeGeometry(line,86,.82,10),colour));
    // Joints normal to the tube, with an open dark bore at the splashdown.
    for(let j=1;j<=15;j++){
      const t=j/15, q=line.getPointAt(t);
      const hoop=new THREE.TorusGeometry(.84,j===15?.079:.045,3,10);
      hoop.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),line.getTangentAt(t)));
      p.push(dye(hoop.translate(q.x,q.y,q.z),j===15?cream:colour));
    }
    p.push(dye(new THREE.CircleGeometry(.806,16).translate(x,3.035,34.54),0x122639));
  }
  for(const [x,z,y,across] of [[18,9.1,9.71,1],[34.9,16,4.17,0],[28,22.9,7.02,1],[21.1,16,6.05,0],[28.1,28,2.96,0]]){
    p.push(dye(rod(.19,.16,y+3,x,-3,z),steel),
      block(steel,across?.32:4.25,.25,across?4.25:.32,x,y,z));
    for(const s of [-1,1])p.push(dye(bar([x,y-1.6,z],[x+(across?0:s*1.63),y,z+(across?s*1.63:0)],.09,.09,6),steel));
  }
}

town.push({
  name:'Old Town Hot Springs', lat:40.482442, lon:-106.82768, clear:32.8, body:[baths,rect(5.8,19.8,31.95,3.7)],
  build() {
    const o=new Facade().ring(baths,0,7.4,{style:'loft',colour:0x80533c,bay:3.7,floor:3.7}).mesh();
    const p:Parts=[prism(baths,-5,.85,0x998772),prism(baths,7.35,7.79,iron),prism(baths,3.55,3.88,0x42484a)];
    // The narrow service building under the slides has a low roof. A
    // generic pitched house here would come up through both flumes.
    p.push(block(0x7b6048,5.8,4.35,19.8,31.95,2.1,3.7),block(iron,6.25,.25,20.3,31.95,4.3,3.7));
    for(let j=0;j<9;j++)p.push(block(0x343f49,5.85,.65,1.5,31.95,3.82,-5+j*2.12));
    flumes(p);
    // Glazed vestibule and deep drop-off canopy face the car park.
    const entrance=new THREE.Group(), trim:Parts=[block(0x2d464e,9,10,3,0,3.24,-1.3),
      block(iron,10,.36,4.2,0,8.29,-1.5),block(0x855534,13.4,.38,5.3,0,2,-2.44),
      block(iron,13.6,.22,5.5,0,2.28,-2.44),block(0x6a7c83,7,11,1.5,8,3.9,-.46)];
    for(const side of [-1,1]){
      for(const x of [2.3,4.45,5.9])trim.push(block(0xb49a7a,1.02,3.75,1,side*x,-.74,x===5.9?-4.32:-2.57),
        block(timber,.42,3.8,.42,side*x,.13,x===5.9?-4.32:-2.57));
      for(let i=0;i<6;i++)trim.push(block(iron,.1,8.7,.19,side*(.64+i*1.39),3.72,-2.84));
      trim.push(block(0x966339,1.34,2.83,.36,.77*side,.27,-2.96),block(0x21363e,1.08,2.28,.4,.77*side,.38,-2.97),
        block(cream,.065,.8,.1,.22*side,.22,-3.23));
    }
    for(let j=0;j<10;j++)trim.push(block(0x414e55,.07,9.66,.14,5+j*.68,4.56,-1.21));
    for(const y of [2.7,4,6.6,7.92])trim.push(block(iron,9.2,.14,.24,0,y,-2.86));
    for(let j=0;j<4;j++)trim.push(block(0x93867a,7,.28,3.1-j*.56,0,-1.83+j*.21,-4.14+j*.28));
    entrance.add(sign('OLD TOWN HOT SPRINGS',10.6,1.09,-5.25,2.59,0x234b53),made(trim,'paint'));
    entrance.rotation.y=.906;
    entrance.position.set(-26.4,0,-35.85);
    return group(o,made(p,'paint'),entrance);
  },
  move(o,_t,night){flood(o,night,0xffc781,.26,30);},
});

// The same steam also marks the warm outflow beside the river.
function steam(sources: P3[], low = false) {
  const mist = vapour(sources.length, 'pool'), p = mist.geometry.attributes.position;
  sources.forEach(([x,y,z], k) => {
    for (let i=0; i<12; i++) p.setXYZ(i*sources.length+(k+i)%sources.length,x,y,z);
  });
  if (low) {
    mist.scale.y = .26;
    mist.material.blending = THREE.AdditiveBlending;
  }
  return mist;
}

town.push({
  name:'Yampa at Dr. Rich Weiss Park',lat:40.481504,lon:-106.828383,
  build:()=>steam(Array.from({length:5},(_,i)=>[Math.sin(i*7)*2.25,.2,Math.cos(i*7)*2.25])),
});

// Use the same vertex colours as the street furniture, without a snow
// cap on people sitting in hot water.
function bathingSuit() {
  const m=new THREE.MeshStandardMaterial({vertexColors:true});
  m.userData.frosted=true;
  return m;
}

// Shoulders, a swim top, face and hair or cap. The waterline is at y=0.
function swimmer(i:number, x:number, y:number, z:number, turn:number, tubing=false) {
  const skin=[0xbf7950,0xefbb8c,0x9b583c,0xd99369][i%4], cap=[0x432721,0x215387,0xe84e27,0xd19254,0x2e2420][i%5];
  const oval=(w:number,h:number,d:number,a:number,b:number,c:number,colour:number)=>
    dye(new THREE.SphereGeometry(1,8,6).scale(w,h,d).translate(a,b,c),colour);
  return join([oval(.235,.125,.135,0,.042,0,skin),oval(.194,.208,.125,0,-.092,-.015,cap),
    dye(rod(.078,.061,.13,0,.1,0),skin),oval(.103,.137,.109,0,.284,0,skin),
    oval(.112,.101,.123,0,.349,.025,cap),oval(.024,.03,.025,0,.27,-.103,skin),
    ...[-1,1].map(s=>dye(bar([s*.18,.082,0],tubing?[s*.52,-.16,-.22]:[s*.335,-.045,-.17],.06,.05,6),skin))
  ]).rotateY(turn).translate(x,y,z);
}

// Reuse the same cut of stone in a range of colours. Copy just the
// attributes that go into the merged mesh, without the UVs or index.
function blocks(shape:THREE.BufferGeometry) {
  const base=dye(shape,0xffffff), colours=new Map<number,THREE.BufferAttribute>();
  return (c:number)=>{
    let tint=colours.get(c);
    if(!tint){
      tint=dye(shape.clone(),c).getAttribute('color') as THREE.BufferAttribute;
      colours.set(c,tint);
    }
    return new THREE.BufferGeometry().setAttribute('position',base.attributes.position.clone())
      .setAttribute('normal',base.attributes.normal.clone()).setAttribute('color',tint);
  };
}

type Bath = [lat:number, lon:number, outline:P2[], swimmers:P2[], lap?:boolean];
// Cut back both sides of each corner, preserving the narrow necks of the big hot pool.
function round(r:P2[]):P2[] {
  return r.flatMap(([x,z],i)=>{
    const [a,b]=r[(i+1)%r.length], t=Math.min(.25,1.6/Math.hypot(a-x,b-z));
    return [[x+(a-x)*t,z+(b-z)*t],[a+(x-a)*t,b+(z-b)*t]] as P2[];
  });
}

function bathsAt(basins:Bath[]):Landmark {
  const [lat,lon]=basins[0];
  return {
    name:basins.some(b=>b[4])?'Lap pool and warm pools':'Mineral pools',lat,lon,
    build(){return new THREE.Group();},
    fit(o,land){
      if(o.children.length)return;
      const stone:Parts=[], detail:Parts=[], sheets:Parts=[], lamps:Parts=[], vents:P3[]=[];
      const boulder=blocks(new THREE.SphereGeometry(1,5,3)), coping=blocks(new THREE.BoxGeometry());
      for(const [a,b,outline,people,lap] of basins){
        const dx=(b-lon)*84650, dz=(lat-a)*111320;
        const ring:P2[]=(lap?outline:round(outline.length>15?outline:round(outline))).map(([x,z])=>[x+dx,z+dz]);
        const height=(x:number,z:number)=>(land(o.position.x+x,o.position.z+z)??o.position.y)-o.position.y;
        const y=Math.max(...ring.map(([x,z])=>height(x,z)))+.12;
        // The same sheltered wave field as the river, with neither surf nor bank ice.
        const shape=new THREE.Shape(ring.map(([x,z])=>new THREE.Vector2(x,-z)));
        sheets.push(new THREE.ShapeGeometry(shape).rotateX(-Math.PI/2).translate(0,y,0));
        // The survey slopes quite steeply across the flat pool decks. Retain the
        // downhill edge in stone and tuck the coping into the top of the wall.
        stone.push(prism(ring,y-6,y-.065,0x857564));
        const pts=shape.getPoints(), area=Math.abs(THREE.ShapeUtils.area(pts));
        const side=THREE.ShapeUtils.isClockWise(pts)?1:-1;
        let longest=0, entry=0;
        ring.forEach(([x,z],i)=>{
          const [u,v]=ring[(i+1)%ring.length], length=Math.hypot(u-x,v-z);
          if(length>longest){ longest=length; entry=i; }
          const n=Math.ceil(length/(lap?1.2:.64));
          for(let j=0;j<n;j++){
            const t=(j+.5)/n, c=[0xc5ae91,0xd2c2aa,0xad947b,0x998570][(i+j)%4];
            const X=x+(u-x)*t, Z=z+(v-z)*t, angle=Math.atan2(z-v,u-x);
            const drop=y-height(X,Z), width=length/n;
            if(lap){
              stone.push(coping(0xcbbca6).scale(width+.025,.25,.62).rotateY(angle).translate(X,y+.035,Z));
              continue;
            }
            // A wet rounded cap, with smaller staggered courses immediately
            // beneath it. Keep the deep foundation continuous on the downhill side.
            const layers=Math.min(3,1+Math.round(drop/.36));
            for(let l=0;l<layers;l++){
              const t=hash(i*97+13*l,j), r=side*(.1+l*.047), offset=l%2?width*.36:0;
              detail.push(boulder(l?[0x8d7861,0xa08c70,0x9b9285,0x756559][(i+j+l)%4]:c)
                .scale(width*(.6+.2*t),.17+.081*t,.245+.09*hash(j,i+l)).rotateZ((t-.5)*.26).rotateY(angle+.22*(t-.5))
                .translate(X-r*Math.sin(angle)+offset*Math.cos(angle),y+.035-l*.315,Z-r*Math.cos(angle)-offset*Math.sin(angle)));
            }
          }
          if(!(i%11))lamps.push(dye(rod(.09,.09,.024,x,y+.17,z,8),cream));
        });
        const [x,z]=ring[entry], [u,v]=ring[(entry+1)%ring.length], yaw=Math.atan2(z-v,u-x);
        const step=(g:THREE.BufferGeometry)=>g.rotateY(yaw+(side<0?Math.PI:0)).translate((x+u)/2,y,(z+v)/2);
        for(let j=0;j<3;j++)stone.push(step(block(0xd5c8af,1.36,.13,.33,0,.132-j*.08,.26+j*.32)));
        for(const side of [-.56,.56]){
          const path:P3[]=[[side,.16,-.14],[side,.93,-.14],[side,1.02,-.04],[side,.97,.38],[side,.56,1.24],[side,.42,1.29],[side,-.04,1.29]];
          for(let i=1;i<path.length;i++)detail.push(step(dye(bar(path[i-1],path[i],.036,.036,7),0xa9bcc2)));
        }
        // Sample within the concave outline. Interleave sources so that the lighter
        // summer wisp still covers the full pool.
        const bounds=new THREE.Box2().setFromPoints(pts), size=bounds.getSize(new THREE.Vector2());
        const sources=Math.min(108,Math.max(6,area*(lap?.04:.53)));
        for(let i=0;i<sources;i++){
          const X=bounds.min.x+hash(i,1)*size.x;
          const Z=bounds.min.y+hash(i,2)*size.y;
          let inside=false;
          for(let j=0;j<pts.length;j++){
            const p=pts[j], q=pts[(j+1)%pts.length];
            if((p.y>Z)!==(q.y>Z) && X<p.x+(Z-p.y)*(q.x-p.x)/(q.y-p.y))inside=!inside;
          }
          if(inside)vents.push([X,y+.03,-Z]);
        }
        if(lap){
          const buoy=blocks(new THREE.CylinderGeometry(.077,.077,1,6,1,true).rotateX(Math.PI/2));
          for(let lane=-3;lane<=3;lane++)for(let j=0;j<25;j++){
            detail.push(buoy(j<4||j>20?red:j%2?cream:0x1e5590).translate(dx+lane*2.5,y+.038,dz+j-12));
          }
          for(let i=0;i<8;i++){
            const X=dx+(i-3.5)*2.5;
            detail.push(block(cream,.38,.45,.47,X,y+.36,dz-12.71),block(0x1f6080,.7,.11,.79,X,y+.6,dz-12.64));
          }
          for(const s of [-1,1]){
            const Z=dz+7.5*s;
            for(const side of [-1,1])detail.push(dye(rod(.054,.054,2.45,dx+10.3*side,y,Z),iron));
            detail.push(block(iron,20.6,.024,.024,dx,y+2.39,Z));
            for(let i=0;i<39;i++)detail.push(prism(rect(.02,.02),0,.31,i%2?cream:0x205885,rect(.42,.02)).translate(dx+(i-19)*.51,y+2.07,Z));
          }
        }
        people.forEach(([x,z],i)=>detail.push(swimmer(i+outline.length,x+dx,y-.02+hash(i,4)*.06,z+dz,i%2?1.7:-1.3)));
      }
      const surface=join(sheets), n=surface.attributes.position.count;
      const tint=new THREE.BufferAttribute(new Uint8Array(n*4),4,true), grid=new THREE.BufferAttribute(new Float32Array(n*2),2);
      for(let i=0;i<n;i++){ tint.setXYZW(i,.24,.85,.88,.18); grid.setXY(i,0,99); }
      surface.setAttribute('tint',tint); surface.setAttribute('grid',grid);
      const water=new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(surface,new THREE.MeshLambertMaterial({color:0x479da7}));
      water.receiveShadow=true;
      vents.sort(([x,,z],[u,,v])=>hash(x*100,z*100)-hash(u*100,v*100));
      const mist=steam(vents), glow=steam(vents.map(([x,y,z])=>[x,y/.26,z]),true);
      const swimmers=new THREE.Mesh(join(detail),bathingSuit());
      o.add(water,made(stone,'stone'),swimmers,lights(lamps,0xffdfa2),mist,glow);
      o.userData.water=water;
      o.userData.light=(night:number,winter:boolean)=>{
        const n=vents.length*12;
        mist.geometry.setDrawRange(0,Math.ceil(n*(winter?1-.54*night:.095)));
        glow.geometry.setDrawRange(0,Math.floor(n*night*(winter?.115:.025)));
        swimmers.material.emissive.setRGB(.07*night,.048*night,.032*night);
        shine(o,night,2);
        flood(o,night,0xffdbac,.23,15);
      };
    },
    visit(o,_time,night,x,z,world){
      o.visible=x*x+z*z<360*360;
      if(!o.visible)return false;
      const water=o.userData.water as THREE.Mesh;
      if(!water.userData.shared){
        // Borrow the season's prewarmed water material without owning or recompiling it.
        const sheet=world.group.children.find(m=>m instanceof THREE.Mesh && m.material.customProgramCacheKey().startsWith('water'));
        if(sheet instanceof THREE.Mesh){ (water.material as THREE.Material).dispose(); water.material=sheet.material; water.userData.shared=true; }
      }
      if(o.userData.night!==night){
        o.userData.light(night,!!world.region.snow);
        o.userData.night=night;
      }
      return false;
    },
  };
}

// Pool rims from OpenStreetMap. The final pairs are positions of bathers.
town.push(bathsAt([
  [40.482625,-106.827482,[[3.6,3.6],[0.9,2.7],[-1.8,0.9],[-3.6,-1.4],[-3.2,-2.3],[-1.8,-2.3],[-1.4,-3.7],[-0.4,-3.2],[2.7,0.4]],[[0,0],[1,1]]],
  [40.482664,-106.82756,[[1.2,-2.6],[1.6,-1.7],[1.6,1.1],[-0.2,2.4],[-1.1,2.4],[-1.6,1.1]],[[0,0]]],
  [40.482487,-106.827461,[[5.0,-5.9],[2.8,-5.0],[2.3,-3.6],[4.6,-1.3],[5.0,1.3],[3.2,3.7],[1.4,4.1],[0.5,5.0],[0.5,6.3],[3.6,7.8],[8.2,6.8],[9.1,7.8],[9.6,9.1],[9.1,10.9],[7.8,11.8],[5.9,11.8],[3.6,10.5],[0.0,10.5],[-4.1,7.8],[-6.3,8.7],[-8.6,7.8],[-9.5,4.1],[-9.1,2.8],[-7.7,1.3],[-3.6,1.8],[-2.2,0.0],[-2.7,-2.7],[-5.8,-4.1],[-6.8,-5.0],[-7.2,-6.8],[-6.3,-9.0],[-5.4,-9.6],[-3.6,-9.6],[-1.8,-6.8],[0.9,-6.3],[3.2,-8.1],[4.1,-10.9],[6.9,-11.8],[9.1,-10.0],[9.1,-7.2],[6.9,-5.9]],[[0.5,-2],[2.1,-2.4],[-4,5],[-2.3,5.2],[2,8],[3.6,8.5]]],
]));
town.push(bathsAt([
  [40.482321,-106.827423,[[-2.3,-4.3],[4.6,-1.7],[2.3,4.2],[-4.6,1.6]],[[-1,0.8],[0.8,0.95]]],
  [40.482257,-106.827581,[[11.6,2.1],[11.6,7.1],[-11.6,5.8],[-11.2,2.1],[-8.4,-5.6],[-5.7,-7.0],[9.3,-1.6],[10.2,0.8]],[[-4,1],[-2,1.1],[3,4],[4.5,3.9]]],
  [40.482093,-106.827354,[[2.4,-7.0],[3.2,-4.8],[3.2,-1.1],[1.9,5.7],[0.5,7.0],[-1.8,7.5],[-3.1,3.3],[-3.1,-5.2],[-2.2,-7.0],[-0.8,-7.5]],[[0,4],[1.3,3.1]]],
  [40.482064,-106.82759,rect(20,25),[[1.2,6],[3.6,6.3],[-4,1]],true],
]));

// Each half of the texture has a different stand. Leave air on all
// sides of the crowns so no branch ends at a straight vertical edge.
function crowns(aspen:boolean, summer:boolean, seed:number) {
  const c=document.createElement('canvas');
  c.width=768; c.height=256;
  const g=c.getContext('2d')!;
  const boughs=['#335548','#2b483f','#416250','#254136','#486455'];
  for(let i=0;i<16;i++){
    const n=i%8, id=i+seed, rand=(j:number)=>hash(id,j);
    const x=(i<8?0:384)+51+(n%5)*66+(n<5?0:32)+rand(27)*17;
    const h=(n<5?168:102)+rand(31)*(n<5?79:71);
    const lean=(rand(32)-.5)*23, spread=.69+rand(33)*.41;
    g.fillStyle=aspen?'#c8bdab':'#544938';
    g.beginPath();g.moveTo(x-2,256);g.lineTo(x+lean,256-h);g.lineTo(x+2,256);g.fill();
    if(aspen){
      for(let j=0;j<17;j++){
        const a=.24+.7*j/17, y=256-h*a, u=x+lean*a, dx=(j%2?1:-1)*(10+rand(j)*19);
        g.fillStyle='#6b5e52'; g.fillRect(u-2,y,3,2);
        g.strokeStyle='#a69983'; g.lineWidth=1.6;
        g.beginPath(); g.moveTo(u,y); g.lineTo(u+dx*.6,y-12); g.lineTo(u+dx,Math.max(5,y-29)); g.stroke();
        if(summer && j>3){
          g.fillStyle=['#749249','#8eae55','#607e39','#a1b956'][(j+i)%4];
          for(let k=0;k<6;k++){
            g.beginPath(); g.arc(u+dx*.66+hash(k,j)*28-14,Math.max(11,y-20+hash(j,k)*37-18),7+rand(k)*3,0,Math.PI*2); g.fill();
          }
        }
      }
    }else{
      // Drooping, uneven fans with gaps between the lower sprays. Lit
      // tips pick up the winter coat while the undersides stay green.
      for(let j=0;j<25;j++){
        const a=.22+.76*j/24, y=256-h*a, u=x+lean*a, w=(4+40*(1-a))*spread;
        for(const s of [-1,1]){
          const r=rand(j*2+s+42), reach=s*w*(.66+r*.57);
          if(j<8 && r<.22)continue;
          g.fillStyle=boughs[(j+i+(s>0?2:0))%5];
          g.beginPath();g.moveTo(u-s*3,y-8);
          for(let k=8;k>=0;k--){
            const d=k/8;
            g.lineTo(u+reach*d,y+Math.abs(reach)*d*.33+(k%2?9:3)*hash(k+j,17+id));
          }
          g.fill();
          g.fillStyle=r>.54?'#779480':'#547464';
          g.beginPath();g.moveTo(u,y-8);g.lineTo(u+reach,y+Math.abs(reach)*.33);
          g.lineTo(u+reach*.41,y-1);g.fill();
        }
      }
    }
  }
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

function stand(aspen:boolean, count:number) {
  const a=new THREE.PlaneGeometry(1,1).translate(0,.5,.05);
  const b=new THREE.PlaneGeometry(.94,.84).translate(.03,.42,-.075).rotateY(1.39);
  for(const q of [a,b]){
    const uv=q.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setX(i,(uv.getX(i)+(q===a?0:1))*.5);
  }
  const geometry=join([a,b]);
  const material=new THREE.MeshLambertMaterial({map:crowns(aspen,false,count),alphaTest:.31,alphaToCoverage:true,side:THREE.DoubleSide});
  // Fade the edge-on view. Light the tops of the sprays from above even
  // when the player sees the back of the same stand across a switchback.
  material.defines={SHEET:''};
  material.onBeforeCompile=s=>{
    s.vertexShader='varying float lit_;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float height_ = fract(dot(instanceMatrix[3].xz, vec2(.319, .831)));
      lit_ = .14 + position.y * (.67 + .29*height_);
    `);
    s.fragmentShader='varying float lit_;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float facing_ = abs(dot(normalize(vNormal), normalize(vViewPosition)));
      // Keep fine tips in the distant, downsampled texture.
      diffuseColor.a *= smoothstep(.045, .32, facing_) * (1. + .43 * smoothstep(150., 830., length(vViewPosition)));
      diffuseColor.rgb *= .66 + .54 * lit_;
    `).replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal = normalize(normal * .38 + viewMatrix[1].xyz);
    `);
  };
  const tree=new THREE.InstancedMesh(geometry,material,count);
  tree.userData.ownMap=tree.userData.needles=true;
  tree.count=0;
  return tree;
}

function grove(name:string,lat:number,lon:number,spacing:number,area:'jumps'|'base'|'upper',rows:number[][]):Landmark {
  return {
    name,lat,lon,
    build(){return new THREE.Group();},
    fit(o,land){
      if(!o.children.length){
        const pines:P3[]=[], aspens:P3[]=[];
        for(const r of rows)for(let j=1;j<r.length;j+=2){
          const width=r[j+1]-r[j], n=Math.ceil(width/spacing);
          for(let i=0;i<n;i++){
            const x=r[j]+width*(i+.2+.6*hash(i,r[0]))/n, z=r[0]+spacing*(hash(i+40,r[j])-.5)*.83;
            // Leave space for the actual firs lining the jumps. A broad
            // cluster here can reach right across the outrun of a small hill.
            if(area==='jumps' && x*x+z*z<149*149)continue;
            const lower=area==='jumps' || (area==='base' && x<900);
            const pale=lower && hash(Math.floor((x+hash(z,x)*29)/115),Math.floor((z+hash(x,z)*28)/118))<.26;
            const scale=Math.min(width+1,spacing*(1.15+.6*hash(x,z)));
            (pale?aspens:pines).push([x,z,scale]);
          }
        }
        o.userData.pending=[pines,aspens];
        o.add(stand(false,pines.length));
        if(aspens.length)o.add(stand(true,aspens.length));
      }
      // Only revisit clusters whose ground tile had not yet arrived.
      const m=new THREE.Matrix4(), s=new THREE.Vector3();
      o.children.forEach((child,k)=>{
        const trees=child as THREE.InstancedMesh, positions:P3[]=o.userData.pending[k];
        const before=trees.count;
        let missing=0;
        for(const p of positions){
          const [x,z,w]=p, y=land(o.position.x+x,o.position.z+z);
          if(y===null){ positions[missing++]=p; continue; }
          const h=(k?14:21)*(.86+hash(z,x)*.62);
          m.makeRotationY(x*3.53).scale(s.set(w,h,w*(.83+.36*hash(x+1,z)))).setPosition(x,y-o.position.y-3.8,z);
          trees.setMatrixAt(trees.count++,m);
        }
        positions.length=missing;
        if(before!==trees.count){trees.instanceMatrix.needsUpdate=true; trees.boundingSphere=null;}
      });
    },
    visit(o,_time,_night,_x,_z,world){
      if(!world.region.snow && o.children[1] && !o.userData.leaves){
        const grove=o.children[1] as THREE.InstancedMesh<THREE.BufferGeometry,THREE.MeshLambertMaterial>;
        grove.material.map?.dispose();
        grove.material.map=crowns(true,true,grove.instanceMatrix.count);
        o.userData.leaves=true;
      }
      return false;
    }
  };
}


// North to south slices of the mapped woods in lifts.json. Each starts with
// metres south of 40.45, then pairs of west and east edges in local metres.
// Gaps include the holes in the polygons. Split the two faces for culling.

town.push(grove('Thunderhead',40.45,-106.7877,22,'base',[
  [-2160,-696,-124,136,360,404,1232,1348,1396,1480,1500],
  [-2136,-792,-224,136,364,412,972,996,1324,1404,1464],
  [-2112,-852,-364,136,364,372,884,976,984,1020,1492],
  [-2088,-904,-600,136,356,368,792,896,1016,1048,1500],
  [-2064,-940,-692,136,348,360,740,772,1044,1072,1500],
  [-2040,-956,-832,136,344,352,724,752,1068,1096,1496],
  [-2016,-968,-924,-736,-704,144,324,340,704,740,1092,1120,1480],
  [-1992,-844,-764,156,212,228,252,284,312,328,664,720,1112,1148,1476],
  [-1968,-912,-836,172,200,212,256,280,312,328,640,672,1132,1168,1480],
  [-1944,-972,-892,132,144,200,260,276,304,316,632,648,1144,1172,1484],
  [-1920,-1016,-944,132,280,300,624,644,1152,1180,1424,1488,1500],
  [-1896,-1064,-1000,-304,-272,132,612,636,1160,1184,1384,1432,1500],
  [-1872,-1092,-1048,-320,-212,-180,596,616,912,948,1168,1192,1380,1400,1416,1456,1500],
  [-1848,-448,-436,-340,580,600,908,920,936,948,1180,1204,1380,1392,1452,1488,1500],
  [-1824,-484,-444,-368,-68,-60,68,180,568,588,904,920,932,944,1188,1212,1380,1392,1480],
  [-1800,-496,-428,-412,-104,240,564,584,900,916,928,940,1196,1224,1376,1392,1500],
  [-1776,-492,-268,236,560,576,892,908,924,936,1204,1232,1376,1388,1500],
  [-1752,-488,-328,220,496,560,884,896,928,940,1216,1248,1376,1392,1500],
  [-1728,-492,-348,188,428,464,876,892,932,948,1240,1268,1384,1400,1500],
  [-1704,-496,-368,164,388,412,868,884,940,956,1260,1284,1392,1408,1500],
  [-1680,-512,-384,144,364,392,596,604,860,876,944,960,1284,1312,1404,1412,1500],
  [-1656,-528,-400,152,288,372,584,620,836,860,948,964,1308,1340,1396,1412,1500],
  [-1632,-540,-432,136,156,176,240,276,292,380,568,588,604,624,800,828,948,964,1340],
  [-1608,-556,-472,164,184,192,268,300,356,384,556,576,604,620,780,800,944,960,1368,1452,1500],
  [-1584,-572,-484,-32,68,224,252,276,372,396,540,564,600,620,768,788,940,956,1392,1428,1500],
  [-1560,-588,-500,-76,-20,-12,0,68,80,284,404,432,528,548,604,620,772,788,932,952,1400,1428,1500],
  [-1536,-600,-532,-108,-48,-40,-24,0,32,44,60,84,112,148,176,332,436,468,520,536,604,624,776,788,936,948,1408,1440,1500],
  [-1512,-796,-764,-636,-536,-140,-60,-52,-32,-24,24,48,56,104,116,184,200,228,292,384,472,500,516,536,624,640,776,788,936,948,1412,1448,1500],
  [-1488,-916,-544,-320,-92,68,84,248,384,420,496,516,524,544,644,676,776,792,936,948,1428,1460,1500],
  [-1464,-956,-552,-368,-332,-180,-144,4,44,268,416,456,512,544,672,700,772,788,936,948,1440,1468,1500],
  [-1440,-988,-584,-324,-228,-192,-184,-140,-108,292,444,480,684,704,768,780,936,948,1452],
  [-1416,-992,-904,-824,-628,-352,-168,-164,-156,-144,-104,80,96,212,260,272,296,312,332,336,472,500,688,708,756,772,932,948,1464],
  [-1392,-996,-944,-504,-360,-284,-200,-192,-180,-132,-108,76,100,272,300,364,484,524,692,708,748,760,932,948,1472],
  [-1368,-1004,-964,-544,-316,-248,-208,-200,-180,-164,-136,392,496,640,700,716,744,760,936,956,1108,1148,1480],
  [-1344,-1020,-980,-568,-272,-220,-196,-188,-156,-144,-68,32,96,120,132,380,396,412,504,672,708,724,744,760,964,1184,1480],
  [-1320,-1040,-1000,-588,-248,-112,-48,-36,4,32,156,400,508,540,576,692,712,760,1036,1180,1192,1224,1484],
  [-1296,-1056,-1024,-604,-172,88,124,160,204,424,512,540,616,748,972,1168,1188,1204,1220,1236,1256,1308,1484],
  [-1272,-1072,-1016,-624,-424,-360,-252,-108,-76,124,208,416,428,444,520,548,652,784,876,1172,1212,1232,1244,1268,1360,1376,1488],
  [-1248,-644,-500,-348,-60,8,28,88,216,232,300,428,452,468,532,560,680,1012,1040,1068,1128,1184,1236,1260,1272,1296,1376,1396,1484],
  [-1224,-668,-548,-524,-496,-276,-56,92,216,268,424,440,472,488,548,576,708,956,1016,1040,1148,1192,1260,1280,1292,1304,1368,1412,1484],
  [-1200,-696,-560,-540,-428,-240,-56,-44,-32,352,420,436,476,480,496,512,556,588,744,892,996,1020,1168,1204,1272,1284,1300,1312,1352,1400,1424,1452,1484],
  [-1176,-732,-568,-548,-524,-404,-384,-220,-60,-48,-32,136,144,200,232,432,488,496,520,532,564,604,972,1004,1168,1204,1280,1296,1312,1384,1464],
  [-1152,-764,-580,-180,-60,-48,-40,120,272,464,508,516,540,552,580,616,932,972,1164,1204,1296,1368,1500],
  [-1128,-772,-612,-480,-440,-280,-180,-132,-64,80,88,120,272,288,304,312,396,500,520,528,544,548,564,576,592,632,908,936,1164,1208,1280,1356,1500],
  [-1104,-588,-532,-496,-368,-268,-104,76,100,128,268,288,308,316,408,428,448,532,584,644,888,912,1160,1204,1252,1336,1348,1372,1500],
  [-1080,-584,-572,-404,-348,-240,-144,80,108,140,272,292,316,324,392,416,476,564,608,660,868,900,1160,1204,1220,1284,1324,1348,1376,1396,1500],
  [-1056,-324,-284,-220,-180,92,116,152,272,296,324,332,380,396,500,564,596,672,864,888,1156,1248,1332,1352,1388,1404,1500],
  [-1032,-680,-596,-328,-252,160,276,300,328,336,372,388,520,572,652,684,860,876,1140,1224,1332,1348,1384,1400,1500],
  [-1008,-620,-596,-584,-524,164,280,300,332,340,368,384,540,596,668,708,860,876,1136,1196,1212,1232,1320,1340,1396,1420,1500],
  [-984,-736,-720,-424,-360,168,280,300,336,344,376,388,560,616,680,744,852,884,1140,1196,1232,1252,1320,1340,1452,1480,1500],
  [-960,-712,-704,-380,-272,172,280,296,340,348,376,392,572,632,680,948,1144,1196,1248,1276,1336,1360,1476],
  [-936,-660,-616,-288,-228,92,144,176,276,300,340,352,376,392,580,644,688,756,828,856,912,964,1148,1192,1296,1324,1380,1408,1492],
  [-912,-720,-676,-612,-572,-232,-204,92,148,184,268,320,344,352,376,392,580,660,696,776,820,844,932,984,1148,1192,1500],
  [-888,-708,-660,-568,-544,88,152,204,256,332,344,352,380,396,580,624,656,680,712,796,808,832,948,1028,1152,1212,1500],
  [-864,-684,-640,-608,-584,-508,-476,80,160,352,380,396,580,624,680,708,736,820,988,1064,1156,1192,1220,1244,1500],
  [-840,-696,-660,-648,-624,-588,-540,-508,-492,-460,-420,-320,-304,-112,-80,80,188,368,380,396,588,632,708,828,1024,1084,1160,1200,1252,1284,1480],
  [-816,-700,-616,-572,-492,-460,-436,-412,-376,-364,-332,-324,-308,-300,-232,-220,-212,-92,-52,40,80,100,216,236,248,412,596,636,768,852,1048,1104,1156,1204,1288,1328,1460],
  [-792,-688,-592,-556,-540,-528,-496,-488,-464,-456,-448,-396,-388,-364,-340,-308,-284,-264,-228,-220,-180,-168,-156,32,104,132,184,208,308,448,608,648,784,880,1076,1124,1136,1148,1164,1208,1324,1356,1444],
  [-768,-668,-576,-536,-528,-520,-496,-488,-448,-432,-400,-368,-340,-316,-248,-240,-228,-220,-180,-168,-132,8,364,496,620,660,812,908,1104,1140,1168,1212,1336,1360,1428],
  [-744,-632,-564,-532,-520,-512,-492,-484,-396,-320,-292,-268,-176,-164,-108,-4,272,288,332,344,424,536,636,680,844,932,1124,1140,1172,1216,1344,1368,1420],
  [-720,-640,-552,-512,-500,-472,-308,-272,-244,-220,-176,-164,-92,-40,-20,8,256,268,292,320,472,564,656,704,864,960,1116,1132,1184,1220,1352,1376,1412,1488,1500],
  [-696,-680,-552,-400,-260,-228,-196,-164,-80,-32,0,24,244,252,264,276,520,592,680,724,884,980,1112,1120,1188,1232,1356,1384,1408,1476,1500],
  [-672,-608,-568,-352,-336,-292,-216,-172,-148,-124,-68,-28,12,36,216,228,248,256,552,612,696,744,896,1004,1104,1116,1172,1188,1196,1260,1356,1384,1400,1468,1500],
  [-648,-280,-192,-180,-168,-132,-100,-32,24,48,188,200,220,236,576,656,712,764,916,1040,1100,1112,1144,1152,1200,1236,1252,1276,1356,1384,1396,1464,1500],
  [-624,-240,-200,-184,-124,-20,40,60,152,168,184,204,608,692,732,780,940,1108,1120,1132,1200,1232,1272,1288,1360,1460,1500],
  [-600,-160,-88,28,48,72,112,132,148,168,644,724,748,800,960,1232,1292,1328,1372,1460,1500],
  [-576,-212,-204,-188,-116,376,680,740,764,820,976,1020,1068,1104,1120,1236,1332,1468,1500],
  [-552,-220,-204,-188,-116,-108,-16,440,704,836,984,1016,1064,1072,1088,1116,1156,1244,1356,1476,1500],
  [-528,-168,-116,568,684,844,988,1020,1028,1040,1112,1140,1172,1248,1332],
  [-504,48,64,124,288,896,964,988,996,1028,1132,1160,1176,1244,1308],
  [-480,48,312,352,452,944,1000,1036,1152,1240,1288,1468,1500],
  [-456,48,320,368,596,972,1004,1044,1176,1248,1268,1432,1500],
  [-432,48,328,376,740,844,888,1052,1104,1112,1172,1400,1484],
  [-408,48,340,380,884,1136,1152,1368,1472],
  [-384,48,352,400,948,1344,1460],
  [-360,48,384,596,1004,1304,1452,1492,1500],
  [-336,48,432,476,584,660,756,788,996,1308,1452],
  [-312,48,648,1012,1168,1224,1288,1352,1452,1484,1500],
  [-288,48,704,716,800,896,1304,1320,1336,1372,1444,1480,1500],
  [-264,44,1308,1320,1348,1392,1440,1488,1500],
  [-240,44,1308,1324,1356,1428,1436],
  [-216,44,1308,1324,1392],
  [-192,56,1312,1328,1432],
  [-168,104,1324,1340,1492],
  [-144,152,884,996,1336,1376,1500],
  [-120,200,836,996,1364,1448,1500],
  [-96,244,788,1000,1384,1408,1436,1464,1500],
  [-72,292,740,1004,1392,1420,1456,1476,1500],
  [-48,340,688,1004,1400,1424,1468,1484,1500],
  [-24,388,640,1008,1396,1424,1476,1492,1500],
  [0,436,592,1008,1388,1416,1480],
  [24,480,544,1012,1384,1404,1488],
  [48,1012,1380,1404,1492],
  [72,1016,1380,1408,1488],
  [96,1020,1384,1412,1476],
  [120,1020,1388,1420,1468],
  [144,1024,1392,1404,1412,1428,1468],
  [168,1032,1392,1408,1424,1440,1476],
  [192,1036,1392,1408,1432,1456,1480],
  [216,1044,1392,1408,1448],
  [240,1048,1388,1408,1472],
  [264,1056,1380,1408,1468],
  [288,1060,1372,1412,1456],
  [312,1068,1360,1416,1452,1488,1500],
  [336,1072,1372,1492,1500],
  [360,1080,1392],
  [384,1088,1440],
  [408,1092,1500],
  [432,1100,1500],
  [456,1104,1500],
  [480,1148,1500],
  [504,1188,1500],
  [528,1228,1500],
  [552,1268,1500],
  [576,1308,1500],
  [600,1352,1500],
  [624,1380,1500],
  [648,1392,1500],
  [672,1404,1500],
  [696,1416,1500],
  [720,1428,1500],
  [744,1436,1500],
  [768,1448,1500],
  [792,1460,1500],
  [816,1472,1500],
  [840,1484,1500],
  [864,1492,1500],
]));

town.push(grove('Storm Peak',40.45,-106.75584,22,'upper',[
  [-2160,-1200,912],
  [-2136,-1192,904],
  [-2112,-1176,908],
  [-2088,-1200,-1192,-1168,912],
  [-2064,-1200,-1192,-1172,916],
  [-2040,-1180,920],
  [-2016,-1188,920],
  [-1992,-1196,924],
  [-1968,-1200,-684,-384,-376,-128,928],
  [-1944,-1196,-792,-760,-692,-656,-460,-56,364,388,932],
  [-1920,-1200,-824,-788,-696,-672,-112,-8,308,352,368,428,936],
  [-1896,-1200,-844,-808,-708,-680,-32,24,272,312,400,444,940],
  [-1872,-1200,-860,-820,-720,-692,-16,48,236,272,416,460,944],
  [-1848,-1200,-880,-840,-736,-712,-20,72,204,244,424,472,948],
  [-1824,-1172,-928,-864,-752,-732,-40,16,60,96,180,216,432,480,952],
  [-1800,-1200,-1176,-1132,-1040,-920,-772,-752,-708,-632,-76,-8,12,104,160,192,444,504,956],
  [-1776,-1200,-1120,-1040,-796,116,148,168,464,504,516,572,664,712,960],
  [-1752,-1200,-820,-648,-528,-488,-440,-404,-316,-304,-292,-180,-144,36,104,128,140,160,544,584,636,824,964],
  [-1728,-1200,-860,-784,-664,-544,-428,-372,-328,-312,-296,-256,-248,-236,-216,-16,116,156,560,592,604,900,968],
  [-1704,-1200,-896,-872,-560,-492,-424,-396,-372,-256,-228,160,520,920,996],
  [-1680,-1200,-924,-896,-552,180,428,644,652,808,872,936,1028],
  [-1656,-1200,-964,-888,-776,68,108,200,348,604,672,796,896,956,1060],
  [-1632,-924,-704,-656,-556,-484,-384,-276,-148,-124,-100,224,296,488,580,604,688,760,920,972,1088],
  [-1608,-1200,-1000,-952,-676,-632,-368,-280,-152,-136,20,92,176,420,580,600,944,992,1120],
  [-1584,-1200,-972,-908,-660,-312,-164,-144,-8,48,184,408,576,596,960,1012,1152],
  [-1560,-1200,-948,-872,-652,-480,-188,24,184,300,572,588,980,1028,1180],
  [-1536,-1200,-908,-844,-616,-576,-232,-144,172,260,564,584,1000,1048,1212],
  [-1512,-1200,-1056,-960,-864,-680,-288,-204,156,200,540,568,1020,1064,1240],
  [-1488,-1200,-1152,-1076,-980,-748,-720,-644,-340,-268,124,176,516,552,1028,1084,1272],
  [-1464,-1200,-1184,-1160,-844,-680,-656,-636,-384,-296,84,148,484,524,1036,1100,1304],
  [-1440,-1180,-720,-616,-424,-344,40,112,452,492,1052,1120,1332],
  [-1416,-1192,-988,-892,-664,-596,-460,-372,20,60,404,444,1080,1136,1356],
  [-1392,-1188,-1016,-844,-696,-532,-500,-388,12,40,368,400,1104,1156,1380],
  [-1368,-656,-600,-392,12,32,344,368,1120,1188,1400],
  [-1344,-1112,-1080,-736,-536,-396,4,28,328,356,1136,1236,1424],
  [-1320,-1140,-1084,-992,-984,-712,-568,-460,-420,-392,-208,48,304,336,1152,1284,1444],
  [-1296,-1144,-1116,-1012,-924,-688,-592,-488,-412,-388,-340,-112,-64,84,276,312,1164,1300,1468],
  [-1272,-1012,-892,-664,-600,-544,-412,-120,-36,152,252,288,1180,1316,1488],
  [-1248,-1132,-1056,-1004,-852,-560,-468,-324,-240,268,1192,1336,1512],
  [-1224,-1132,-1016,-964,-844,-372,-124,72,124,280,340,372,1204,1352,1532],
  [-1200,-1120,-988,-920,-880,-624,-604,-388,-12,392,1216,1360,1556],
  [-1176,-1112,-988,-816,-560,-316,80,412,1228,1364,1576],
  [-1152,-1200,-1184,-856,-568,-548,-472,-228,120,544,1256,1368,1596],
  [-1128,-1200,-1176,-912,-568,-548,-452,-160,140,544,1284,1368,1620],
  [-1104,-1200,-1172,-972,-568,-540,-436,-304,-272,-92,136,528,1324,1372,1640],
  [-1080,-1200,-1168,-1016,-568,-532,-400,-324,-296,-276,-176,-48,136,340,388,528,1340,1376,1656],
  [-1056,-1200,-1160,-1016,-572,-536,-368,-300,-272,-252,-140,0,124,360,432,520,1360,1388,1652],
  [-1032,-1200,-1156,-976,-620,-556,-344,-280,-248,-224,-104,236,272,380,1376,1400,1648],
  [-1008,-1200,-1148,-1044,-1000,-932,-724,-584,-324,-252,-220,-196,-32,224,288,328,368,400,1388,1412,1644],
  [-984,-1200,-1144,-1088,-936,-880,-752,-576,-304,-228,-196,-172,28,192,292,328,384,416,1388,1424,1640],
  [-960,-1200,-1140,-1092,-896,-828,-776,-720,-640,-536,-288,-208,-172,-144,36,60,80,176,296,332,400,428,1372,1432,1636],
  [-936,-1184,-1144,-1080,-856,-760,-592,-492,-272,-192,-148,-120,36,56,100,196,300,328,416,440,1356,1440,1632],
  [-912,-1200,-1188,-1160,-1148,-872,-864,-744,-664,-476,-256,-184,-120,-92,32,56,116,232,300,328,428,456,1344,1448,1628],
  [-888,-1200,-1180,-444,-240,-176,-96,-64,28,48,156,272,296,328,448,472,1332,1456,1624],
  [-864,-1200,-1192,-1036,-712,-640,-536,-412,-224,-168,-72,-40,20,40,204,336,464,480,1324,1408,1436,1464,1620],
  [-840,-920,-664,-608,-464,-380,-208,-156,-48,-12,12,36,232,364,476,496,1324,1388,1440,1464,1612],
  [-816,-1148,-1128,-1024,-976,-832,-616,-564,-444,-324,-192,-144,-20,28,244,328,352,416,484,500,1324,1384,1444,1468,1604],
  [-792,-1168,-1100,-1020,-864,-716,-568,-516,-464,-448,-432,-268,-176,-124,-16,32,252,312,388,476,492,508,1320,1388,1448,1468,1596],
  [-768,-1184,-1076,-996,-748,-632,-524,-436,-412,-248,-160,-108,-32,-8,32,60,256,308,420,512,1316,1368,1448,1472,1592],
  [-744,-1200,-1076,-852,-676,-544,-492,-420,-356,-228,-140,-88,-44,-20,60,84,260,304,448,508,1312,1336,1448,1476,1584],
  [-720,-1200,-1076,-964,-932,-816,-760,-708,-604,-444,-424,-380,-296,-36,84,108,264,312,464,496,1272,1340,1444,1480,1576],
  [-696,-1200,-1088,-968,-836,-672,-500,-492,-484,-320,-280,-264,-244,-160,-104,-52,112,136,268,324,444,488,1232,1384,1440,1484,1568],
  [-672,-1200,-1100,-896,-688,-496,-456,-444,-412,-256,-212,-68,140,160,284,340,416,448,464,484,1196,1488,1564],
  [-648,-1200,-1112,-1064,-1036,-828,-656,-464,-452,-440,-316,-300,-276,-60,4,48,148,192,296,408,452,476,1140,1500,1556],
  [-624,-1200,-1120,-1076,-1040,-996,-984,-780,-520,-296,-252,24,192,208,228,376,440,460,1088,1512,1556],
  [-600,-1200,-1132,-1092,-1040,-992,-968,-916,-848,-748,-528,-512,-480,36,220,232,340,396,424,444,996,1524,1560],
  [-576,-1200,-1144,-1112,-1040,-992,-956,-904,-808,-716,-532,-520,-440,-424,-336,-324,-288,-244,-196,68,244,260,360,432,948,1352,1476],
  [-552,-1200,-1176,-1116,-1044,-992,-956,-888,-776,-680,-544,-528,-436,-424,-340,-332,-204,96,268,284,380,516,904,1308,1496],
  [-528,-1116,-1044,-992,-940,-876,-744,-624,-556,-540,-432,-420,-344,-336,-248,128,296,312,384,508,540,560,856,1228,1500],
  [-504,-1112,-1044,-992,-932,-860,-708,-560,-428,-416,-364,-200,-192,148,320,336,432,540,552,560,600,632,780,1136,1160,1212,1516],
  [-480,-1156,-1144,-1112,-1044,-992,-924,-844,-672,-296,-156,188,348,364,448,560,584,600,616,640,648,1112,1180,1220,1540],
  [-456,-1168,-1132,-1108,-1044,-992,-916,-832,-632,232,372,388,496,636,788,1076,1192,1228,1584],
  [-432,-1176,-1132,-1104,-1044,-992,-904,-820,-672,-648,-568,-356,-204,268,396,416,520,632,772,1060,1204,1236,1588],
  [-408,-1180,-1144,-1100,-1044,-996,-892,-804,-708,-684,-440,-376,-232,308,424,440,548,636,668,1032,1052,1072,1216,1244,1592],
  [-384,-1096,-1044,-1004,-884,-784,-736,-716,-488,-416,-296,348,448,468,572,672,736,976,984,1024,1064,1080,1224,1252,1596],
  [-360,-1200,-1172,-1136,-1128,-1096,-1044,-1008,-876,-764,-756,-736,-668,-460,-336,-200,-20,384,476,492,596,672,728,872,904,956,1000,1024,1072,1092,1232,1264,1600],
  [-336,-1176,-1116,-1092,-1044,-1016,-864,-516,-372,-280,16,424,500,520,616,672,708,744,772,840,900,956,996,1028,1080,1100,1244,1280,1604],
  [-312,-1200,-1116,-1088,-1044,-1016,-868,-576,-396,-324,40,480,528,544,612,672,684,716,888,1032,1092,1112,1260,1300,1608],
  [-288,-1200,-1112,-1084,-1048,-1016,-876,-664,-416,-352,60,524,552,704,872,948,1004,1040,1104,1124,1272,1324,1612],
  [-264,-1200,-1112,-1084,-1052,-1008,-968,-740,-436,-376,80,628,676,704,856,912,1028,1060,1112,1132,1288,1356,1616],
  [-240,-1200,-1112,-1084,-1060,-888,-860,-848,-812,-768,-756,-716,-460,-392,100,620,688,712,848,904,1036,1072,1120,1144,1300,1368,1616],
  [-216,-1160,-1112,-1004,-912,-908,-880,-860,-808,-768,-724,-672,-480,-412,140,628,696,720,856,908,1028,1064,1132,1152,1312,1368,1612],
  [-192,-892,-804,-768,-672,-432,188,232,272,320,472,576,632,652,708,728,864,912,1028,1056,1140,1164,1316,1364,1612],
  [-168,-1192,-1144,-1056,-1036,-896,-800,-768,-552,-452,216,240,304,320,464,544,660,680,724,748,872,916,1028,1052,1152,1172,1320,1364,1608],
  [-144,-1200,-1188,-1172,-1112,-1048,-872,-820,-800,-768,-584,-472,244,268,320,336,452,500,672,692,740,780,880,920,1028,1048,1164,1184,1324,1364,1608],
  [-120,-1200,-1172,-1160,-1096,-1048,-832,-764,-612,-496,268,304,336,360,440,640,660,832,884,928,1028,1052,1172,1196,1328,1368,1604],
  [-96,-1200,-1156,-1148,-1088,-1052,-804,-760,-640,-516,300,536,752,944,1004,1056,1184,1204,1336,1372,1604],
  [-72,-1200,-1144,-1136,-1088,-1048,-792,-756,-672,-540,332,496,760,1060,1196,1216,1340,1376,1604],
  [-48,-1200,-1132,-1120,-1088,-1040,-788,-748,-692,-564,416,440,448,500,772,1068,1204,1224,1344,1380,1600],
  [-24,-1200,-1116,-1100,-1088,-1032,-780,-740,-712,-608,404,420,468,508,780,896,948,1072,1212,1236,1352,1388,1600],
  [0,-1200,-1092,-1020,-768,-648,396,412,488,520,796,880,956,980,1024,1084,1224,1244,1360,1396,1596],
  [24,-1192,-1072,-1004,-760,-680,396,412,500,536,968,1004,1068,1108,1236,1256,1372,1404,1596],
  [48,-1184,-1064,-984,-764,-696,400,412,520,552,988,1040,1100,1132,1244,1264,1380,1404,1592],
  [72,-1184,-1064,-1020,-1008,-948,-764,-692,400,416,540,572,1040,1136,1256,1276,1384,1408,1592],
  [96,-1184,-1060,-1016,-976,-928,-768,-688,400,420,544,616,1108,1152,1264,1288,1380,1408,1588],
  [120,-1184,-1060,-1008,-952,-920,-768,-688,400,424,536,664,1136,1180,1276,1296,1372,1404,1588],
  [144,-1184,-1056,-1004,-952,-916,-768,-696,392,708,1192,1240,1284,1324,1356,1384,1588],
  [168,-1176,-1052,-1024,-948,-912,-776,-704,324,452,528,788,1260,1352,1584],
  [192,-1164,-1052,-1020,-944,-912,-780,-708,228,376,404,420,448,848,1276,1320,1580],
  [216,-1140,-1048,-1020,-944,-908,-788,-712,132,280,352,480,532,800,836,908,1056,1116,1260,1292,1572],
  [240,-1136,-1044,-1016,-940,-896,-796,-716,36,180,264,416,508,800,852,956,1000,1164,1228,1264,1564],
  [264,-1180,-1044,-1016,-940,-880,-812,-728,-64,80,176,284,404,416,488,800,852,1220,1556],
  [288,-1200,-1040,-1016,-940,-744,-160,-20,68,192,408,424,464,824,860,1128,1548],
  [312,-1200,-1036,-1012,-956,-760,-256,-104,-28,56,408,828,932,1132,1540],
  [336,-1200,-1056,-988,-968,-772,-352,-184,-108,8,396,816,940,1184,1532],
  [360,-1196,-1112,-1064,-1028,-788,-448,-240,-204,-52,352,824,932,1232,1524],
  [384,-1100,-1028,-796,-548,-408,-304,-92,128,836,916,1268,1516],
  [408,-1200,-1028,-800,-644,-496,-344,-180,72,636,656,744,784,844,896,1300,1508],
  [432,-1200,-1028,-808,-740,-612,-440,-220,20,176,264,624,668,724,800,900,976,1296,1500],
  [456,-1200,-1024,-696,-532,-424,-260,-228,-32,88,340,612,664,720,808,876,1008,1284,1492],
  [480,-1200,-1020,-796,-620,-580,-256,-192,-140,48,356,596,656,728,808,880,1032,1256,1480],
  [504,-1200,-1016,-800,-712,-668,-260,8,348,584,656,732,804,880,1052,1228,1472],
  [528,-1200,-1016,-760,-656,-32,340,460,468,580,668,736,796,880,1060,1196,1464],
  [552,-1200,-1032,-784,-724,-68,332,440,456,520,532,576,680,740,780,884,1060,1160,1456],
  [576,-1200,-1028,-652,-600,-456,-264,-120,324,428,448,496,536,576,692,748,764,888,1052,1140,1448],
  [600,-1200,-1020,-972,-960,-688,-504,-440,-220,-176,312,416,436,480,540,576,696,776,848,904,1028,1088,1440],
  [624,-1200,-972,-856,-840,-664,-460,-416,-208,-176,296,404,428,464,540,576,688,764,844,1032,1432],
  [648,-1200,-976,-872,-760,-640,-440,-396,-196,-172,284,388,420,456,544,576,668,752,828,916,1424],
  [672,-1200,-976,-872,-688,-616,-420,-376,-192,-172,272,372,408,444,532,572,648,740,812,916,1416],
  [696,-1200,-984,-936,-916,-868,-652,-584,-400,-356,-196,-176,256,352,400,436,516,564,624,728,800,928,1412],
  [720,-1200,-992,-948,-904,-864,-620,-548,-384,-332,-200,-184,236,336,388,428,504,552,592,640,668,720,788,832,884,936,1416],
  [744,-1200,-1000,-964,-896,-860,-584,-508,-368,-316,-204,-184,216,320,380,420,488,592,660,712,780,828,884,940,1416],
  [768,-1200,-1012,-976,-884,-840,-548,-460,-348,-308,-208,-180,192,316,368,412,472,544,652,704,760,816,880,932,1416],
  [792,-1200,-1028,-992,-872,-824,-528,-432,-336,-300,-212,-172,172,308,360,400,448,512,640,704,720,804,872,924,1420],
  [816,-1200,-1040,-1004,-860,-808,-508,-416,-324,-292,-208,-168,148,208,240,304,348,392,432,488,632,784,860,916,1420],
  [840,-1200,-1048,-1016,-848,-792,-488,-400,-312,-268,-200,-164,96,176,232,296,336,384,408,468,624,744,852,904,1420],
  [864,-1200,-1060,-1016,-836,-772,-472,-384,-300,-240,-192,-160,48,144,220,292,328,376,392,456,620,704,848,900,1424],
  [888,-1196,-1064,-1040,-1032,-992,-824,-756,-452,-368,-292,-156,0,112,208,284,316,360,372,392,400,448,616,672,844,896,1424],
  [912,-1184,-1064,-1044,-1016,-968,-808,-740,-432,-356,-288,80,196,268,308,348,360,380,396,436,608,660,840,892,1424],
  [936,-1172,-1068,-1048,-1000,-944,-784,-724,-412,-344,-284,-256,-208,-12,168,256,296,368,392,436,600,652,840,888,1428],
  [960,-1160,-1068,-1048,-964,-908,-764,-696,-392,-328,-284,-256,-168,-152,132,248,284,344,392,436,588,648,828,880,1428],
  [984,-1152,-1068,-1044,-920,-868,-736,-668,-380,-256,-172,-156,96,144,156,240,276,324,396,436,576,636,812,872,1428],
  [1008,-1140,-1068,-1040,-884,-832,-708,-640,-372,-260,-176,-160,56,108,144,224,264,320,392,432,572,624,728,752,788,864,1432],
  [1032,-1128,-1052,-1024,-848,-788,-680,-612,-364,-236,-184,-164,12,68,132,204,252,312,384,428,564,612,704,860,1432],
  [1056,-1116,-1032,-1004,-792,-724,-648,-588,-356,36,112,176,236,296,380,424,560,600,676,720,820,856,1432],
  [1080,-1108,-1004,-980,-736,-512,-344,-264,-208,4,84,152,212,284,372,416,552,588,644,708,820,856,1436],
  [1104,-1104,-976,-956,-568,-496,-336,-264,-220,-204,-120,-36,56,124,188,272,368,408,544,580,616,700,816,856,1428],
  [1128,-1100,-952,-936,-568,-472,-328,-256,-232,-212,-192,-180,36,104,140,172,196,264,356,404,540,572,596,672,800,860,1416],
  [1152,-1096,-928,-912,-572,-552,-520,-428,-328,-172,12,128,180,260,352,396,532,616,772,860,1400],
  [1176,-1092,-908,-888,-580,-560,-508,-468,-432,-388,-340,-268,-240,-180,-24,80,164,256,352,388,524,596,700,780,800,860,1388],
  [1200,-1084,-884,-868,-588,-568,-500,-460,-396,-272,-244,-228,-212,-156,-84,40,156,248,344,384,520,588,656,716,808,852,1372],
  [1224,-1080,-872,-860,-600,-576,-488,-448,-364,-244,-208,16,148,380,512,568,616,680,800,852,1360],
  [1248,-1076,-864,-848,-608,-588,-476,-428,-356,-76,-40,0,144,380,504,556,580,636,792,880,1344],
  [1272,-1072,-860,-844,-620,-596,-464,-408,-368,-180,-32,-8,136,372,492,592,784,896,1332],
  [1296,-1064,-856,-844,-632,-608,-456,-220,-40,-16,104,224,232,360,484,532,776,900,1316],
  [1320,-1060,-856,-840,-644,-616,-444,-216,-48,-20,80,208,240,352,476,520,768,904,1304],
  [1344,-1056,-852,-836,-656,-628,-436,-200,-52,-28,60,196,260,352,464,508,760,836,876,904,1292],
  [1368,-1052,-852,-832,-668,-640,-424,-196,-60,-32,48,184,296,352,452,496,740,816,876,908,1276],
  [1392,-1044,-852,-832,-688,-656,-416,-348,-308,-184,-64,-36,40,172,304,352,436,484,712,820,868,908,1264],
  [1416,-1040,-852,-828,-704,-668,-396,-364,-296,-168,-72,-44,40,164,292,356,424,468,676,904,1248],
  [1440,-1036,-852,-828,-720,-684,-376,-344,-280,-156,-76,-48,36,156,276,340,412,456,636,896,1228],
  [1464,-1032,-852,-824,-736,-704,-356,-324,-236,-164,-156,-140,-84,-56,32,140,256,340,400,444,588,888,1208],
  [1488,-1024,-852,-828,-752,-720,-336,-304,-212,-156,-144,-124,-96,-64,28,124,240,308,316,348,388,432,528,876,1184],
  [1512,-1020,-852,-836,-764,-736,-320,-284,-196,-148,-136,-80,28,112,224,268,336,360,376,432,468,572,692,860,1164],
  [1536,-1016,-856,-840,-780,-756,-300,-264,-184,-96,28,108,204,252,332,524,696,836,1144],
  [1560,-1012,-860,-844,-800,-776,-280,-244,-172,-112,-84,-68,32,104,184,240,336,476,700,828,1120],
  [1584,-1004,-860,-792,-264,-224,-160,-100,20,100,160,224,328,428,688,836,1100],
  [1608,-1000,-244,-204,-144,-68,20,100,140,224,304,364,680,844,1080],
  [1632,-996,-224,-184,-128,-32,-4,8,16,336,668,852,1056],
  [1656,-992,-204,-164,-108,-20,16,316,652,848,1036],
  [1680,-988,-188,-148,-92,380,632,840,1016],
  [1704,-980,-168,-128,-80,820,992],
  [1728,-976,-148,-108,-72,756,972],
  [1752,-972,-128,-88,-80,64,376,592,948],
  [1776,-968,-112,8,928],
  [1800,-960,-92,-36,912],
  [1824,-956,896],
  [1848,-952,880],
  [1872,-948,864],
  [1896,-876,848],
  [1920,-784,832],
  [1944,-684,816],
  [1968,-588,800],
  [1992,-492,784],
  [2016,-396,768],
  [2040,-300,752],
  [2064,-204,736],
  [2088,-108,720],
  [2112,76,704],
  [2136,332,688],
  [2160,592,672],
]));

// Howelsen Hill, using the USGS aerial. Leave the mats and ski runs open.

town.push(grove('Howelsen woods',40.48235,-106.84033,17,'jumps',[
  [-360,-128,-116],
  [-341,-128,-80],
  [-322,-124,-76],
  [-303,-488,-444,-120,-72],
  [-284,-500,-324,-120,-68],
  [-265,-508,-312,-116,-64],
  [-246,-520,-300,-112,-60],
  [-227,-532,-292,-188,-176,-112,-56],
  [-208,-540,-284,-196,-176,-108,-48],
  [-189,-552,-292,-208,-172,-104,-40],
  [-170,-564,-296,-220,-172,-104,-32],
  [-151,-580,-304,-228,-168,-108,-24],
  [-132,-600,-312,-240,-168,-116,8],
  [-113,-620,-316,-248,-164,-124,24],
  [-94,-640,-324,-260,-160,-136,12],
  [-75,-940,-780,-660,-332,-268,-152,-128,4],
  [-56,-956,-336,-280,-148,-120,-4,52,60,196,220],
  [-37,-976,-344,-288,-144,-108,-12,40,80,192,220],
  [-18,-996,-352,-300,-140,-100,-16,28,76,188,220],
  [1,-1012,-356,-308,-136,-88,-24,16,72,184,216],
  [20,-1028,-376,-320,-128,-84,-32,4,64,180,212],
  [39,-1024,-400,-264,-124,-80,-36,-8,56,176,208],
  [58,-1020,-428,-228,-124,-76,-44,-16,48,172,204],
  [77,-1016,-452,-216,-124,-72,-52,-28,40,168,200],
  [96,-1012,-448,-208,-128,-68,-56,-40,36,160,196],
  [115,-1008,-448,-196,-128,-48,20,156,192],
  [134,-1004,-456,-188,-128,-56,4,148,184],
  [153,-1000,-460,-176,-128,-56,-12,120,172],
  [172,-996,-468,-168,-132,-60,-32,92,160,324,332],
  [191,-992,-476,-156,-132,-60,-48,68,148,296,332],
  [210,-988,-484,-144,-132,40,136,220,332],
  [229,-984,-492,-48,-24,16,124,196,332],
  [248,-980,-500,-60,-16,28,112,184,332],
  [267,-976,-504,-68,-4,48,104,172,332],
  [286,-972,-512,-80,12,68,92,164,336],
  [305,-972,-520,-44,32,152,336],
  [324,-968,-528,-20,48,140,336],
  [343,-964,-536,-4,52,128,336],
  [362,-960,-540,12,48,120,336],
  [381,-956,-548,28,48,108,336],
  [400,-952,-556,96,336],
  [419,-948,-564,88,340],
  [438,-944,-568,80,340],
  [457,-940,-572,68,340],
  [476,-936,-572,60,340],
  [495,-932,-576,48,340],
  [514,-928,-576,40,340],
  [533,-924,-580,32,296],
  [552,-920,-580,20,248],
  [571,-916,-584,12,200],
  [590,-912,-584],
  [609,-908,-732],
]));

// Both banks from west of the Depot to the fork at Weiss Park. OSM metres
// east and south of Fifth Street, with the water on the right of each line.
const banks:P2[][]=[
  [
    [-1050.6,-853.4],[-975.7,-799.8],[-924.3,-766.7],[-862.6,-720.8],[-828,-692.2],[-803.1,-669.9],[-768.5,-627.7],[-749.9,-606.4],
    [-745.4,-587.3],[-732.7,-574.1],[-713.6,-565.5],[-701.8,-539.1],[-677.3,-506],[-650.9,-475.1],[-626.4,-452.8],[-593.7,-435.1],
    [-552.8,-402.4],[-527.4,-380.2],[-468.8,-310.7],[-443.8,-289.3],[-431.1,-270.2],[-411.5,-252.1],[-399.3,-244.4],[-392.5,-241.2],
    [-374.3,-228.9],[-352.5,-211.2],[-340.7,-203.9],[-313.4,-181.7],[-313.4,-173.5],[-303.9,-166.2],[-294.8,-164.4],[-278,-156.7],
    [-271.7,-152.6],[-264.4,-146.2],[-261.7,-139],[-253.9,-130.4],[-239.9,-117.2],[-232.6,-111.3],[-214,-100.8],[-193.5,-90.8],
    [-150.8,-61.8],[-137.2,-55.9],[-124.9,-45.9],[-115.4,-40.4],[-110.4,-36.3],[-102.2,-31.8],[-96.8,-25.4],[-82.7,-18.6],
    [-62.7,-10.9],[-51.4,-8.2],[-40.5,-2.7],[-31.8,2.7],[-15.9,15],[-8.2,17.3],[-1.4,23.2],[8.6,28.6],
    [17.2,34.5],[20.4,38.6],[26.3,42.2],[32.7,49.5],[59,83.6],[73.1,95.4],[85.8,111.7],[113.1,134],
    [182.5,172.6],[198,180.3],[214.8,190.8],[253.4,208.5],[268.4,210.8],[290.2,210.8],[297,212.1],[302.5,214.4],
    [309.7,213.9],[325.6,211.2],[338.8,211.2],[348.3,218],[353.3,223.5],[356.5,231.2],[364.7,242.1],[368.3,245.3],
    [372.9,251.2],[381.9,272.1],[392.4,286.1],[394.7,291.6],[395.6,298],[395.6,306.1],[390.6,327],[395.1,343.4],
  ],
  [
    [289.7,364.7],[286.6,353.4],[276.6,340.7],[271.1,328.8],[265.2,313.4],[256.6,293.9],[243.4,278],[241.1,268.9],
    [233.9,252.1],[224.8,240.3],[214.8,223.5],[207.1,215.7],[182.5,196.7],[168.5,186.7],[143.9,175.8],[128,169.9],
    [111.2,159.4],[92.6,145.3],[69,125.8],[29.5,90.4],[15.4,68.6],[6.8,53.1],[-17.3,40],[-53.2,21.8],
    [-66.8,15.9],[-115.4,-9.1],[-162.2,-37.2],[-189,-50.4],[-228.5,-74.9],[-255.3,-99],[-272.6,-119],[-300.3,-140.8],
    [-337.5,-166.2],[-370.7,-193],[-406.1,-217.6],[-433.3,-243],[-467.4,-277.1],[-490.1,-304.3],[-511,-320.7],[-533.3,-347.9],
    [-550.5,-367.9],[-570.1,-386.1],[-619.1,-414.7],[-638.6,-435.6],[-656.8,-451.5],[-685,-479.6],[-713.1,-513.7],[-751.3,-567.7],
    [-759,-580.9],[-771.7,-594.5],[-793.1,-626.8],[-806.2,-638.1],[-810.8,-646.3],[-835.3,-664],[-844.4,-672.7],[-873,-689.5],
    [-890.3,-705.8],[-912.1,-720.4],[-945.7,-749.4],[-983.4,-775.8],[-997,-788.5],[-1021.1,-803],[-1067,-834.4],
  ],
  [
    [251.1,225.7],[245.7,228.5],[245.2,233.9],[256.1,254.4],[261.1,260.7],[264.3,266.6],[264.3,275.7],[274.3,285.2],
    [289.7,310.2],[291.6,313.9],[292.9,321.6],[292.5,331.6],[293.4,339.7],[303.4,361.1],
  ],
  [
    [376,349.7],[374.7,341.1],[374.7,319.3],[373.8,306.1],[370.6,298.4],[367.4,296.1],[365.6,286.1],[367,281.2],
    [362,269.3],[356.1,260.3],[343.8,245.3],[340.2,240.3],[335.6,231.6],[327.9,224.4],[318.4,220.7],[311.5,218.9],
    [294.3,221.7],[280.7,227.6],[270.7,227.6],[262.9,226.2],[251.1,225.7],
  ],
];

// A gravel apron runs from the dry rim to below the water. Share the
// cross-section at bends so that the outside of a turn never opens up.
function riverBank(land:(x:number,z:number)=>number, gravel:Parts, shelves:Parts, leaves:Parts){
  const stones:number[]=[], tint:number[]=[], normals:number[]=[], green:number[]=[];
  const shades=[0x65594b,0x7a7064,0x443e39,0x938371,0xa39684].map(c=>new THREE.Color(c));
  // A low, rounded crown with an uneven rim. Bury the open underside.
  const cobble=([x,y,z]:P3,w:number,h:number,d:number,turn:number,colour?:THREE.Color)=>{
    const out=colour?stones:green;
    const sides=colour?5:4;
    const vertex=(i:number,r:number,up:number)=>{
      const a=i*Math.PI*2/sides+turn, u=r*Math.cos(a), v=r*Math.sin(a);
      out.push(x+w*u,y+h*up,z+d*v);
      if(colour){
        tint.push(colour.r,colour.g,colour.b);
        normals.push(u,up<0?.06:up,v);
      }
    };
    for(let i=0;i<sides;i++){
      const j=i+1;
      vertex(i,1,-.8); vertex(i,.74,.67); vertex(j,.74,.67);
      vertex(i,1,-.8); vertex(j,.74,.67); vertex(j,1,-.8);
      vertex(i,.74,.67); vertex(i,0,1); vertex(j,.74,.67);
    }
  };
  const positions:number[]=[], colours:number[]=[], faces:number[]=[], ice:number[]=[], twigs:number[]=[];
  const moss=new THREE.Color(0x757340), sand=new THREE.Color(0x927659), wet=new THREE.Color(0x4d443a);
  for(const bank of banks){
    let last=-1, lip:P3|undefined, edge:P3|undefined;
    for(let k=1;k<bank.length;k++){
      const [x,z]=bank[k-1], [u,v]=bank[k], len=Math.hypot(u-x,v-z);
      const dx=(u-x)/len, dz=(v-z)/len, count=Math.ceil(len/(Math.abs(x)<145?1.74:5.7));
      for(let j=0;j<=count;j++){
        if(!j && k>1)continue;
        const a=x+(u-x)*j/count, b=z+(v-z)*j/count, seed=Math.round(10*a+31*b);
        const rand=(i:number)=>hash(seed,i), patch=hash(Math.floor(a/16),Math.floor(b/16));
        let nx=-dz,nz=dx;
        if(j===count && k+1<bank.length){
          const [p,q]=bank[k+1], l=Math.hypot(p-u,q-v);
          nx-=(q-v)/l; nz+=(p-u)/l;
          const dot=Math.max(.85,nz*dx-nx*dz);
          nx/=dot; nz/=dot;
        }
        const at=(d:number,y:number):P3=>[a+nx*d,y,b+nz*d];
        const bankHeight=Math.max(land(a-nx*2.95,b-nz*2.95),land(a-nx*.9,b-nz*.9));
        const water=Math.min(bankHeight,land(a+nx*3,b+nz*3),land(a+nx*4.6,b+nz*4.6));
        const crown=bankHeight+.24+.16*rand(2);
        const foot=Math.min(5,1.27+(crown-water)*.84+1.1*patch+.56*rand(1));
        const id=positions.length/3;
        const point=(d:number,y:number,c:THREE.Color)=>{
          positions.push(...at(d,y));
          colours.push(c.r,c.g,c.b);
        };
        point(-2.9,bankHeight-.17,moss);
        point(-1.1,crown,moss);
        point(.34+rand(3)*.26,crown-.04,patch<.52?sand:moss);
        point(foot*.69,water+(crown-water)*(.21+rand(4)*.32),sand);
        point(foot,water+.12+rand(5)*.19,wet);
        point(foot+.42,water-.47,wet);
        if(last>=0)for(let r=0;r<5;r++)faces.push(last+r,last+r+1,id+r,id+r,last+r+1,id+r+1);
        last=id;

        const inside=at(foot-.32,water+.07), outside=at(foot+.18+rand(6)*.85+patch,water+.06+rand(7)*.055);
        if(lip && edge && rand(8)<.8)ice.push(...lip,...edge,...inside,...inside,...edge,...outside);
        lip=inside; edge=outside;
        if(Math.abs(.79*a+.615*b)<8)continue;
        if(rand(9)<(Math.abs(a)<180?.92:.46)){
          const r=.26+rand(10)**2*.91, mid=rand(16)<.39;
          cobble(mid?at(foot*.72,water+(crown-water)*.34):at(foot+.36,water+.05),r*1.2,r*.74,r,seed,shades[seed&3]);
          if(Math.abs(a)<115){
            const t=.16+rand(11)*.26;
            cobble(at(foot+.46+rand(14)*.89,water+.04),t,t*.74,t*1.3,seed,shades[4]);
          }
        }
        // Red winter shoots fork into fans, with olive foliage after snowmelt.
        if(rand(19)<(Math.abs(a)<180?.32:.09)){
          const [X,Y,Z]=at(.75,crown-.39), h=1.2+rand(20)*2.1;
          for(let i=0;i<10;i++){
            const t=i*2.4, w=h*(.19+rand(21+i)*.54), f=w*Math.sin(t), g=w*Math.cos(t);
            const top=Y+h*(.63+rand(35+i)*.53), mid=Y+(top-Y)*.45;
            const l:P3=[X+f*.52,mid,Z+g*.52], r:P3=[l[0]+.043*Math.cos(t),mid,l[2]-.043*Math.sin(t)];
            twigs.push(X-.04,Y,Z,...r,...l,...l,...r,X+f,top,Z+g,...l,...r,X+f*.59,top-.14,Z+g*.74);
            if(i%5===0)cobble([X+f*.7,top-h*.46,Z+g*.7],h*.48,h*.58,h*.45,t);
          }
        }
      }
    }
  }
  const slope=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    .setAttribute('color',new THREE.Float32BufferAttribute(colours,3)).setIndex(faces);
  slope.computeVertexNormals();
  const sheet=(p:number[],c:number)=>{
    const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.computeVertexNormals();
    return dye(g,c);
  };
  const rocks=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(stones,3))
    .setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
  rocks.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  gravel.push(slope.toNonIndexed(),rocks,sheet(twigs,0x75452c));
  leaves.push(sheet(green,0x68783c));
  shelves.push(sheet(ice,0xa1c2cf));
}

function tube(i:number) {
  const skin=[0xbf7950,0xefbb8c,0x9b583c][i], colour=[0xe15c23,0x1b8ea4,0xe7b330][i];
  const parts:Parts=[dye(new THREE.TorusGeometry(.46,.175,8,28).rotateX(Math.PI/2).translate(0,.054,0),colour),
    swimmer(i,0,.29,.22,0,true).translate(0,0,-.22).rotateX(.46).translate(0,0,.22),
    dye(new THREE.SphereGeometry(1,10,7).scale(.205,.25,.21).translate(0,.184,.2),0x243e56)];
  for(const s of [-1,1]){
    const x=s*.175;
    parts.push(dye(bar([s*.11,.16,.04],[x,.3,-.4],.096,.075,7),skin),
      dye(bar([x,.3,-.4],[s*.24,.12,-.87],.078,.048,7),skin),
      dye(bar([s*.24,.12,-.87],[s*.245,.24,-.96],.05,.043,7),skin));
  }
  return join(parts);
}

town.push({
  name:'Yampa at Fifth Street',lat:40.483409,lon:-106.832229,
  build(){return new THREE.Group();},
  fit(o,land){
    if(o.children.length)return;
    // The fork lies across the tile seam. Wait for its elevations rather
    // than leaving that half of the river at Fifth Street's elevation.
    if(land(o.position.x+380,o.position.z+255)===null)return;
    const ground=(x:number,z:number)=>(land(o.position.x+x,o.position.z+z)??o.position.y)-o.position.y;
    const pieces:Parts=[], ice:Parts=[], leaves:Parts=[];
    riverBank(ground,pieces,ice,leaves);
    // Split rails on the river side of the mapped Core Trail. Break at Fifth.
    for(const [x,z,u,v] of [[-147,10,-63,62],[-33,84,43,137]]){
      let last:P3|undefined;
      for(let j=0;j<=25;j++){
        const X=x+(u-x)*j/25+1.4, Z=z+(v-z)*j/25-2.1, y=ground(X,Z);
        pieces.push(block(timber,.16,1.28,.16,X,y+.43,Z));
        if(last)for(const h of [.37,.86])pieces.push(dye(bar([last[0],last[1]+h,last[2]],[X,y+h,Z],.084,.084,5),0x876344));
        last=[X,y,Z];
      }
    }
    const trail=sign('YAMPA RIVER CORE TRAIL',3.4,.48,0,0,0x265045);
    trail.rotation.y=-2.31;
    trail.position.set(-61.6,ground(-61.6,60)+1.67,60);
    pieces.push(block(timber,.14,1.65,.14,-61.68,ground(-61.6,60)+.68,59.92));
    const pair=join([tube(1),tube(2).rotateY(-.78).translate(1.83,0,-.65)]);
    const seasonal=made([...ice,...leaves],'stone');
    seasonal.userData.frozen=ice[0].attributes.position.count;
    o.add(made(pieces,'stone'),trail,seasonal,new THREE.Mesh(pair,bathingSuit()),new THREE.Mesh(tube(0),bathingSuit()));
  },
  visit(o,time,_night,x,z,world){
    o.visible=!!o.children.length && x*x+z*z<1820*1820;
    if(!o.visible)return false;
    const snow=!!world.region.snow;
    const seasonal=o.children[2] as THREE.Mesh, split=seasonal.userData.frozen;
    seasonal.geometry.setDrawRange(snow?0:split,snow?split:Infinity);
    for(let i=0;i<2;i++){
      const person=o.children[3+i];
      person.visible=!snow;
      if(snow)continue;
      // Follow the river centre rather than cutting across the inside bank.
      const t=((time*.66+i*69+102)%163), X=63-t;
      const Z=(X>11 ? 41+(X-11)*1.22 : 41+(X-11)*.51)+Math.sin(.11*t+i)*3;
      const y=world.bed(o.position.x+X,o.position.z+Z)-o.position.y;
      person.position.set(X,y+.02*Math.sin(time*1.8+i),Z);
      person.rotation.set(0,1+.56*Math.sin(.08*t+i),.043*Math.sin(time*1.1+i));
    }
    return false;
  }
});

// Bus stops in pairs along Lincoln, local metres along and across the
// street from Ninth. Set the northbound bench at Ninth a few metres
// along the same curb to keep the entrance steps clear.
const stops:P2[]=[[739,12],[649,-15],[495,12],[419,-16],[265,15],[186,-16],
  [37,12],[-44.6,-11.6],[-183,12],[-276,-12],[-479,14]];
town.push({
  name:'Lincoln Avenue bus stops',lat:40.486779,lon:-106.835722,look:38,
  build(){return new THREE.Group();},
  fit(o,land){
    if(o.children.length)return;
    const frame=0x203e37, seat=0x81583a, parts:Parts=[];
    for(const [x,z] of stops){
      const side=Math.sign(z);
      const y=land(o.position.x+.788*x-.616*z,o.position.z+.616*x+.788*z);
      if(y===null)continue;
      const base=y-o.position.y+.1, back=z+side*.69;
      for(const a of [-1.73,1.73]){
        for(const b of [-.59,.59])parts.push(block(frame,.094,2.56,.094,x+a,base+1.17,z+b));
        for(let i=0;i<3;i++)parts.push(block(frame,.075,.064,1.2,x+a,base+.25+i*.34,z));
        parts.push(block(iron,.09,.55,.53,x+a*.58,base+.19,z+side*.25));
      }
      for(let i=0;i<4;i++)parts.push(block(seat,2.7,.075,.106,x,base+.48,z+side*(.1+i*.125)));
      for(const h of [.76,.94])parts.push(block(seat,2.7,.15,.07,x,base+h,back-side*.17));
      for(const h of [.4,1.06,2.1])parts.push(block(frame,3.48,.07,.075,x,base+h,back));
      parts.push(block(frame,3.91,.18,1.82,x,base+2.4,z),
        prism(rect(3.89,1.81),0,.32,0x304f42,rect(2.95,.14)).translate(x,base+2.48,z));
      // A timetable on the end post and a small stop flag at the kerb.
      const X=x+side*2.28, Z=z-side*.51;
      parts.push(block(cream,.078,.84,.67,x+1.73,base+1.57,z),
        dye(rod(.044,.044,2.83,X,base-.18,Z),frame),block(frame,.56,.75,.086,X,base+2.36,Z),
        block(cream,.44,.43,.092,X,base+2.43,Z),block(0x436994,.44,.108,.092,X,base+2.13,Z));
    }
    o.add(made(parts,'paint'));
  },
  visit(o,_t,night){
    if(o.userData.night!==night){ flood(o,night,0xffda9c,.45,3); o.userData.night=night; }
    return false;
  }
});

// Lincoln survey, measured along the shopfronts from Ninth. Keep the map
// buildings, shop windows and tenant lettering behind these fittings.
town.push({
  name:'Lincoln Avenue storefronts',lat:40.486779,lon:-106.835722,look:38,
  build(){return new THREE.Group();},
  fit(o,land){
    const p:Parts=[], placed:Set<number>=o.userData.placed??=new Set();
    const buff=0xe1c59a, claret=0x793a2f, pine=0x244e41;
    for(const [x,z,w] of [
      [327.5,-13.6,15.4],[287.4,-14.79,27.9],[210.5,-14,14.7],[177,-14.09,8],
      [154,-14,7.9],[138.7,-13.92,7.25],[164.6,16.57,16],[95.25,-12.75,15.7],
      [68.4,15.95,6.65],[45.1,-13.1,7.9],[18,-13.48,15.65],[-26,-13.08,13.1],
      [-40,-13.2,14.9],[-51.4,15.66,16.6],[-62.4,-13.49,11.45],[-89.4,20.85,25.8],
      [-152,17.92,16],[-156.6,-17.39,34.4]
    ]){
      if(placed.has(x))continue;
      const ground=land(o.position.x+.788*x-.616*z,o.position.z+.616*x+.788*z);
      if(ground===null)continue;
      placed.add(x);
      const y=ground-o.position.y+.12, side=-Math.sign(z);
      if(x===95.25){
        // Routt County Bank, six sandstone arches and three groups of lights.
        for(let i=0;i<6;i++){
          const a=x+(i-2.5)*2.54;
          p.push(dye(new THREE.TorusGeometry(1.18,.16,5,12,Math.PI).translate(a,y+3.1,z+.39),buff),
            block(claret,.18,3.45,.4,a-1.23,y+1.42,z+.28));
        }
        for(const a of [-5.08,0,5.08]){
          p.push(block(buff,4.38,.29,.67,x+a,y+4.79,z+.22),block(claret,4.2,.26,.54,x+a,y+6.94,z+.2));
          for(const dx of [-1.34,0,1.34])p.push(block(iron,1.09,1.93,.31,x+a+dx,y+5.88,z+.27));
        }
        p.push(block(buff,w,.46,.85,x,y+7.61,z+.18));
      }else if(x===68.4){
        p.push(dye(new THREE.TorusGeometry(2.73,.32,6,18,Math.PI).translate(x,y+1.44,z-.29),0xb59873));
        for(const a of [-2.73,2.73])p.push(block(0xb59873,.65,2.53,.6,x+a,y+.72,z-.28));
      }else if(x===138.7 || x===-51.4){
        // The Shack has a log porch. The Bristol projects a small gable over its door.
        const log=x>0, mid=log?x:x+1.6, half=log?3.56:2.46, h=log?3.22:6.52;
        for(const s of [-1,1]){
          p.push(block(log?timber:cream,.27,h+.44,.37,mid+s*(half-.39),y+h/2-.22,z+side*1.21),
            block(log?timber:iron,half*1.22,.24,2.12).rotateZ(-s*.49).translate(mid+s*half*.51,y+h+half*.26,z+side*.84));
        }
        p.push(prism(rect(half*2,.29,mid,z+side*1.34),y+h,y+h+half*.52,log?0x955831:0x889fa4,rect(.03,.29,mid,z+side*1.34)));
        if(!log)p.push(block(cream,w,.43,.79,x,y+6.85,z-.21),block(claret,4.21,.21,1.83,mid,y+3.22,z-.77));
      }else if(x===-89.4 || x===-156.6){
        // Victoria and the city offices have very different bay spacing.
        const count=x===-89.4?6:4, h=count===6?7.39:6.77;
        for(let j=0;j<=count;j++){
          const a=x+(w-.65)*(j/count-.5);
          p.push(block(count===6?claret:buff,.54,h+.61,.63,a,y+h/2-.27,z),
            block(0x927055,.74,1.17,.85,a,y+.35,z));
        }
        p.push(block(iron,w,.51,1.15,x,y+h,z));
      }else if(x===327.5 || x===18 || x===164.6 || x===-62.4){
        const h=x===164.6?10.84:x===18?8.91:7.52, tint=x===327.5?claret:buff;
        p.push(block(x===327.5?0x91a2a4:0x9e513c,w,.96,.53,x,y+h-.55,z-.15*side),block(tint,w,.25,.75,x,y+h,z),block(tint,w,.19,.53,x,y+h-.45,z));
        for(let a=-w/2+.28;a<w/2;a+=.65)p.push(block(tint,.25,.4,.46,x+a,y+h-.21,z+side*.17));
        if(x===18)p.push(prism(rect(8,.52,x,z),y+h,y+h+1.33,0xa34a33,rect(.2,.52,x,z)));
        if(x===164.6)for(const a of [-5,0,5])p.push(block(claret,4.54,.21,1.74).rotateX(-.39).translate(x+a,y+3.51,z-.8));
      }else if(x===210.5 || x===45.1 || x===177){
        const count=x===210.5?3:1;
        for(let i=0;i<count;i++){
          const a=x+(i-(count-1)/2)*w/count;
          p.push(block(count===3?pine:x===177?0xad492d:timber,w/count-.33,.16,1.87).rotateX(.45).translate(a,y+3.98,z+.78));
          if(x===177)for(let j=-9;j<=9;j++)p.push(dye(bar([a+j*.39,y+4.43,z],[a+j*.39,y+3.65,z+1.63],.105,.11,5),0xad492d));
        }
      }else{
        // Raised wooden false fronts and the Pilot Building's stepped stone cap.
        const h=x===154 || x===-26?7.2:3.94;
        const shade=x===154?0x764553:x===-152?0xc3b291:0xc3c8bd;
        const count=x===287.4?3:x===-40?2:1, bay=w/count;
        for(let i=0;i<count;i++){
          const a=x+(i-(count-1)/2)*bay, top=h+.67+.38*(i%2);
          for(const [l,b] of [[bay,top],[bay*.62,top+.58]]){
            p.push(block(shade,l,.82,.49,a,y+b-.4,z),block(x===154?cream:iron,l,.14,.75,a,y+b,z));
          }
          for(const s of [-1,1])p.push(block(x===-152?claret:shade,.32,top+.42,.47,a+s*(bay/2-.18),y+top/2-.18,z+side*.1));
        }
      }
    }
    if(p.length)o.add(made(p,'paint'));
  },
  visit(){return false;}
});

export default town;
