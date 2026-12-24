import * as THREE from 'three';
import { speciesOf, leafPicture } from '../scene/trees';
import { vapour } from '../scene/snow';
import { drifting } from '../scene/film/marks';
import { world } from '../scene/materials';
import { TREE } from '../shared/types';
import type { Landmark } from './index';
import { hash, originAt, toLocal, toLatLon, type Origin } from '../shared/geo';
import { bar, box, dye, group, join, made, prism, rect, rod, Facade, type STYLE, type Parts, type P2, type P3 } from './kit';

// OpenStreetMap via OpenFreeMap z14. Use the stations, including the turn on Christie,
// for the alignment. Tower spacings are estimates. Heights follow the local terrain.
interface Lift { name: string; points: P2[]; kind: 'gondola' | 'chair_lift' | 'platter' }
const iron = 0x283641, red = 0xa42e2a, cream = 0xf5e8cf, timber = 0x694334;
const block = (colour: number, ...p: Parameters<typeof box>) => dye(box(...p), colour);

function carrier(gondola: boolean, platter: boolean, blue: boolean) {
  const c = blue ? 0x14629d : red, p: Parts = [block(iron, .44,.14,.35, 0,0,0), dye(rod(.061,.061,1.7,0,-1.7,0,5),iron)];
  if (gondola) p.push(
    prism(rect(1.92,1.55),-3.23,-2.83,c,rect(2.24,1.79)), block(0x193044,2.23,1.31,1.78,0,-2.19,0),
    prism(rect(2.25,1.8),-1.55,-1.27,c,rect(1.94,1.57)),
    ...[-1,1].flatMap((s) => [block(cream,.06,1.34,1.81,s*1.05,-2.19,0),block(iron,.06,1.34,1.81,s*.24,-2.19,0)]),
  );
  else if (platter) p.push(dye(rod(.22,.16,.05,0,-1.74,0,6),red));
  else p.push(block(iron,3.1,.15,.7,0,-3.05,0), block(0x294b64,3.1,.67,.12,0,-2.7,.31),block(iron,3.15,.1,.1,0,-2.42,-.34),
    ...[-1,1].map((s)=>dye(bar([0,-1.4,0],[1.5*s,-3,0],.047,.047,4),iron)));
  return join(p);
}

function lift(section: Lift, start: P2, end: P2): Landmark {
  const origin = originAt(...start), [ex, ez] = toLocal(origin,...end), length = Math.hypot(ex,ez);
  const dx = ex / length, dz = ez / length, yaw = Math.atan2(-dx,-dz);
  const gondola = section.kind === 'gondola', poma = section.kind === 'platter';
  const half = poma ? 1.2 : 2.55, spans = Math.ceil(length / (poma ? 48 : 84)), stride = length / spans;
  const n = Math.ceil(length / (gondola ? 87 : 50)), count = n * 2;
  const [lat,lon] = toLatLon(origin,ex/2,ez/2);
  return {
    name: section.name, lat, lon,
    build() {
      const cars = new THREE.InstancedMesh(carrier(gondola,poma,section.name.includes('Blue')), drifting(new THREE.MeshStandardMaterial({vertexColors:true})),count);
      const drift = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
      cars.geometry.setAttribute('drift', drift);
      cars.count = 0;
      const o=group(cars), y = new Float32Array(spans+1).fill(NaN), m = new THREE.Matrix4().makeRotationY(yaw);
      const xz = (i: number, off=0): P2 => [dx*(i*stride-length/2)-dz*off,dz*(i*stride-length/2)+dx*off];
      const cable = (i:number, t:number) => y[i]+(y[i+1]-y[i])*t-4*t*(1-t)*stride*.012;
      o.userData.fit = (land:(x:number,z:number)=>number|null) => {
        let changed=false;
        for(let i=0;i<=spans;i++){
          const [x,z]=xz(i), h=land(o.position.x+x,o.position.z+z);
          if(h===null)continue;
          const next=h-o.position.y+(poma?3.5:i===0||i===spans?4.1:gondola?15:11);
          if(!(Math.abs(y[i]-next)<.05)){changed=true;y[i]=next;}
        }
        if(!changed)return;
        const parts:Parts=[];
        for(let i=0;i<=spans;i++){
          if(!Number.isFinite(y[i]))continue;
          const [x,z]=xz(i), h=y[i], last=i===spans||!i;
          if (!last || poma) {
            const drop=poma?4.6:gondola?16.3:12.3;
            parts.push(dye(rod(poma ? .15 : .52,poma ? .12 : .32,drop,x,h-drop,z,7),iron),
              block(iron,half*2+.65,.34,.52).rotateY(yaw).translate(x,h-.2,z));
            for(const s of [-1,1])parts.push(block(0x5f6567,.48,.31,2.5).rotateY(yaw).translate(x-dz*s*half,h,z+dx*s*half));
          } else {
            const stripe=section.name.includes('Blue')?0x2370ab:red;
            const piece=(c:number,w:number,t:number,d:number,a:number,b:number,u:number) =>
              parts.push(block(c,w,t,d,a,b,u).rotateY(yaw).translate(x,h,z));
            piece(iron,2.3,7,3,0,-3,0);
            piece(0x354a56,7.7,2.1,13,0,.35,0);
            piece(stripe,7.9,.52,13.3,0,-.51,0);
            piece(0x7e888b,8.3,.45,13.6,0,1.54,0);
            if (gondola) {
              // Glass over the return wheels, loading platforms and queue rails.
              for (let j=0;j<7;j++) for (const s of [-1,1]) {
                piece(0x162836,.08,.91,1.63,s*3.86,.45,(j-3)*1.8);
                piece(0x687888,.12,.08,1.7,s*3.89,.92,(j-3)*1.8);
              }
              for(const s of [-1,1]) {
                piece(0x615a50,2,1.6,11.6,4.66*s,-4.45,0);
                piece(0xe5ac42,.17,.08,11.6,3.79*s,-3.62,0);
                piece(iron,.15,.14,10.8,5.49*s,-2.55,-.4);
                for(let j=-2;j<=2;j++) piece(iron,.12,1.2,.12,5.49*s,-3.07,j*2.58-.4);
                piece(stripe,1.25,1.15,.21,s*.54,-2.92,1.52);
                piece(cream,.095,2.2,.16,s*.97,-1.83,1.52);
              }
              piece(0x746354,2.4,.58,3.2,0,-3.9,0);
              piece(0x253744,2.32,1.35,.12,0,-1.72,1.51);
            }
          }
          if(i===spans||!Number.isFinite(y[i+1]))continue;
          for(const side of [-half,half]) for(let j=0;j<4;j++){
            const [a,b]=xz(i+j/4,side), [c,d]=xz(i+(j+1)/4,side);
            parts.push(dye(bar([a,cable(i,j/4),b],[c,cable(i,(j+1)/4),d],.055,.055,3),0x24282b));
          }
        }
        if (gondola && Number.isFinite(y[0]) && !o.userData.station) {
          const [x,z]=xz(0), name=sign(section.name.toUpperCase(),7.6,1,0,0,section.name.includes('Blue') ? 0x11558a : iron);
          name.position.set(x-dx*6.68,y[0]+.28,z-dz*6.68);
          name.rotation.y=yaw+Math.PI;
          o.userData.station=name;
        }
        const prev=o.userData.cable as THREE.Mesh|undefined;
        if(prev){prev.geometry.dispose();(prev.material as THREE.Material).dispose();o.remove(prev);}
        if(parts.length)o.add(o.userData.cable=made(parts,'paint'));
        if(o.userData.station && !o.userData.station.parent)o.add(o.userData.station);
      };
      o.userData.ride=(time:number)=>{
        // A missing tile can change which cabins are drawn. Follow the cable back
        // one frame instead of assuming the same cabin occupied this slot.
        const speed = gondola ? 5 : 3.4, step = (time - world.was.value) * speed / stride;
        let k=0;
        for(let j=0;j<count;j++){
          const t=(j/n+time*speed/length)%2, at=(t<1?t:2-t)*spans, i=Math.min(spans-1,Math.floor(at)), h=cable(i,at-i);
          if(!Number.isFinite(h))continue;
          const [x,z]=xz(at,t<1?half:-half);
          const delta = t < 1 ? step : -step, was = at - delta, before = Math.floor(was);
          const prev = was >= 0 && was < spans ? cable(before, was - before) : NaN;
          if (Number.isFinite(prev)) drift.setXYZW(k, dx * stride * delta, h - prev, dz * stride * delta, 0);
          else drift.setXYZW(k, 0, 0, 0, 0);
          cars.setMatrixAt(k++,m.makeRotationY(yaw+(t<1?0:Math.PI)).setPosition(x,h,z));
        }
        cars.count=k;cars.instanceMatrix.needsUpdate=drift.needsUpdate=true;
        if(k)cars.computeBoundingSphere();
      };
      return o;
    },
    fit(o,land){o.userData.fit(land);},
    move(o,t){o.userData.ride(t);},
  };
}

const mountain: Promise<{ lines: Lift[]; woods: P2[][][] }> = fetch(import.meta.env.BASE_URL + 'steamboat/lifts.json')
  .then(r => r.json()).catch(() => ({ lines: [], woods: [] }));

// The small-scale landcover used for the horizon loses narrow trails. Keep the
// clearings between the actual forest edges down to about six metres across.
export async function forest(origin: Origin) {
  const { woods } = await mountain;
  if (!woods.length) return;
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 768;
  const g = c.getContext('2d')!, [x,z] = toLocal(origin,40.45,-106.77);
  g.translate(512,384);
  g.scale(1/7,1/7);
  g.fillStyle = '#fff';
  for (const rings of woods) {
    g.beginPath();
    for (const r of rings) { r.forEach(([u,v],i) => i ? g.lineTo(u,v) : g.moveTo(u,v)); g.closePath(); }
    g.fill('evenodd');
  }
  const map = new THREE.CanvasTexture(c);
  map.flipY = false;
  return { map, area: new THREE.Vector4(x,z,c.width*7,c.height*7) };
}

export async function steamboat() {
  const data = await mountain;
  return { lifts:data.lines.flatMap(l=>l.points.slice(1).map((end,i)=>lift(l,l.points[i],end))), town };
}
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
      const p:Parts=[], track:Parts=[], half=hs>50?1.65:1.14, len=.89*k, h=Math.max(1.3,k*.036);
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
        track.push(beam(2*half,.23,0,-.1,0xb3b5a8));
        for(const s of [-1,1]){
          p.push(beam(.12,.63,s*half,.19,timber),beam(.16,.09,s*half,.52,iron));
          if(!(i%2)){
            const foot=ground(s*half,a)-.6;
            p.push(dye(rod(.135,.12,u-foot,s*(half-.14),foot,a,5),timber));
          }
        }
      }
      const top=height(len);
      p.push(block(timber,2*half+2,.6,4,0,top-.25,len+1.96),block(red,2*half+2.3,.27,4.7,0,top+2.7,len+1.8));
      for(const s of [-1,1])p.push(block(timber,.2,3.1,3.9,s*(half+.75),top+1.2,len+1.88));
      // Flared edges of the landing hill follow the ground to the run-out.
      for(const side of [-1,1]){
        let end:P3|undefined, distance=0;
        for(let j=0;distance<hs*1.25 && j<80;j++){
          const x=side*(half+1+Math.min(k,distance)*.066), z=-j*2.4, point:P3=[x,ground(x,z)+.38,z];
          if (end) {
            p.push(dye(bar(end,point,.14,.14,4),distance>k && distance<hs ? red : iron));
            distance+=Math.hypot(point[1]-end[1],2.4);
          }
          if(!(j%3))p.push(block(iron,.14,1.26,.14,x,point[1]-.35,z));
          end=point;
        }
      }
      o.add(made(p,'wood'),made(track,'paint'));
    }
  };
}

// Takeoffs from the two long summer mats and the smaller hills beside them.
// HS and K are from the Winter Sports Club and Ski Jumping Hill Archive.
const town: Landmark[] = [
  jump(40.48235,-106.84033,39,100,90), jump(40.48261,-106.84031,39,75,68),
  jump(40.48292,-106.84029,40,45,41), jump(40.48308,-106.84023,41,30,27),
  jump(40.48320,-106.84025,43,20,18), jump(40.48331,-106.84030,43,8,7),
];

// Plain painted names, like the dark timber signs around the square.
function sign(name: string, w: number, h: number, z: number, y: number, colour = iron, x = 0) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = Math.max(48, Math.round(512*h/w));
  const g = c.getContext('2d')!;
  g.fillStyle = '#' + colour.toString(16).padStart(6,'0');
  g.fillRect(0,0,c.width,c.height);
  g.fillStyle = g.strokeStyle = '#fff2cb';
  g.strokeRect(3,3,506,c.height-6);
  g.font = 'bold ' + c.height*.64 + 'px Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(name,256,c.height*.53,480);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w,h).rotateY(Math.PI),new THREE.MeshLambertMaterial({map}));
  o.userData.ownMap = true;
  o.position.set(x,y,z);
  return o;
}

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
    const fir=speciesOf(TREE.fir), tree=new THREE.InstancedMesh(fir.far.leaves,new THREE.MeshLambertMaterial({
      color:0x738c82, map:leafPicture(fir.away), alphaTest:.39, side:THREE.DoubleSide,
    }),320), trunk=new THREE.InstancedMesh(fir.far.wood,new THREE.MeshLambertMaterial({color:0x644438}),320);
    tree.userData.ownMap=true;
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
function storefront(name:string, width:number, tint:number):Details {
  return (o,p,z)=>{
    const w=width/2-.28;
    p.push(block(tint,width,.78,.62,0,3.84,z-.28),block(cream,width+.28,.14,.87,0,4.3,z-.35));
    for (const x of [-w,w]) p.push(block(tint,.47,4.52,.58,x,2,z-.11), block(cream,.62,.41,.71,x,4.15,z-.15));
    for(let x=-w+.7;x<w;x+=2.25) p.push(block(tint,.15,3.36,.18,x,1.46,z-.07));
    o.add(sign(name,width*.85,.92,z-.61,3.88,tint));
  };
}

town.push(
  house('Routt County Historic Courthouse',40.484888,-106.831617,218,37,19.3,11.6,0xd5ab71,'brick',(o,p,z)=>{
    const stone=0xddc59e;
    p.push(block(stone,37.6,1.4,19.9,0,.45),block(stone,37.85,.43,20.1,0,10.87),
      block(0xc8a171,10.7,12.6,1.57,0,6.14,z-.48),block(stone,11.4,.52,2.27,0,12.43,z-.48),
      block(iron,3.2,3.06,.2,0,2,z-1.29),block(stone,6,.36,2.6,0,4,z-1.6));
    for(let j=0;j<5;j++)p.push(block(stone,7,.15*(j+1),3.4-j*.35,0,.075*j,z-2.5+j*.16));
    for(const s of [-1,1]){
      p.push(block(stone,.52,10.3,.48,s*4.85,5.9,z-1.24),block(stone,.46,3.65,.46,s*2.43,2,z-2.41));
      for(const y of [6.2,9.45])for(const x of [1.09,3.26]){
        p.push(block(iron,1.47,2.2,.15,s*x,y,z-1.29),block(stone,1.8,.18,.36,s*x,y-1.1,z-1.38),block(cream,.08,2.2,.22,s*x,y,z-1.32));
      }
    }
    o.add(sign('ROUTT COUNTY COURT HOUSE',9,.74,z-1.43,11.58,0x866845));
  }),
  house('F.M. Light & Sons',40.486840,-106.835153,218.7,15.1,43.6,5.32,0x964434,'brick',(o,p,z)=>{
    storefront('F.M. LIGHT & SONS',15.1,0x7b2d1d)(o,p,z);
    p.push(block(0xaa3d22,15,.98,.14,0,4.92,z-.12),block(cream,15.34,.28,.63,0,5.37,z-.04),
      block(0x902819,14.85,.16,1.76).rotateX(-.24).translate(0,3.03,z-.86));
    o.add(sign('WESTERN WEAR',7.6,.66,z-.2,4.86,0x9a3921));
  },true),
  house('Chief Theater',40.486069,-106.83525,37.3,16.05,43.45,7.2,0x874e39,'brick',(o,p,z)=>{
    p.push(prism(rect(16,.66,0,z),7.2,9.25,0x834333,rect(.08,.66,0,z)),
      block(0x72241f,11.34,1.42,3.54,0,4.24,z-1.65),block(cream,11.45,.16,3.64,0,3.56,z-1.65),
      block(red,2.6,4.64,.32,0,7.02,z-.32));
    for(const s of [-1,1]) for(const x of [5.7,6.3,6.9])p.push(block(cream,.25,7.29,.32,x*s,3.5,z-.19));
    o.add(sign('C H I E F',10.8,1.19,z-3.43,4.27,0x8c1b12));
    for(const [i,c] of [...'CHIEF'].entries())o.add(sign(c,1.32,.92,z-.5,9-i*.92,0x8c1b12));
  },true),
  house('Steamboat Art Museum',40.485984,-106.835105,37.3,14.84,43.25,8.65,0x9e624e,'hall',(o,p,z)=>{
    storefront('STEAMBOAT ART MUSEUM',14.84,0x344347)(o,p,z);
    for(const s of [-1,1])p.push(block(cream,.82,8.7,.55,s*6.96,4,z-.06));
    for(const y of [7.63,8.31])p.push(block(cream,15.16,.24,1,0,y,z-.24));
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

// The fitness building wraps the west and north edges of the pool deck.
const baths:P2[] = [[-24.6,-15.9],[-23.7,-17.3],[-34.6,-25.4],[-18.2,-46.3],[10.9,-22.7],[6.3,-12.7],
  [10,-10.9],[5.4,1.4],[13.6,4.5],[10,14.5],[.4,10.9],[-6.9,31.3],[-18.7,26.8],[-17.8,24.1],[-25.5,20.9],[-17.8,-.5],[-20.5,-1.4],[-17.3,-10.4]];
town.push({
  name:'Old Town Hot Springs', lat:40.482442, lon:-106.82768, clear:18, body:[baths],
  build() {
    const o = new Facade().ring(baths,0,7.4,{style:'loft',colour:0x874834,bay:3.7,floor:3.7}).mesh();
    return group(o,made([prism(baths,-4,.45,0x8b8074),prism(baths,7.35,7.79,iron)],'stone'));
  },
});

function spring(lat:number,lon:number,outline?:P2[]):Landmark {
  return {
    name: outline ? 'Old Town Hot Springs' : 'Yampa at Dr. Rich Weiss Park',lat,lon,
    build(){
      const mist = vapour(5,'pool'), p=mist.geometry.attributes.position;
      for(let i=0;i<60;i++)p.setXYZ(i,Math.sin(i*7)*2.25,.28,Math.cos(i*7)*2.25);
      const o=group(mist);
      if(outline) {
        o.add(made([prism(outline,-1,.36,0xbba891)],'stone'));
        const top=prism(outline.map(([x,z])=>[x*.91,z*.91]),.34,.39,0x248c9a);
        o.add(new THREE.Mesh(top,new THREE.MeshLambertMaterial({vertexColors:true})));
      }
      return o;
    }
  };
}
town.push(spring(40.481504,-106.828383));
// Pool rims from the OpenStreetMap water polygons.
town.push(spring(40.482625,-106.827482,[[3.6,3.6],[0.9,2.7],[-1.8,0.9],[-3.6,-1.4],[-3.2,-2.3],[-1.8,-2.3],[-1.4,-3.7],[-0.4,-3.2],[2.7,0.4]]));
town.push(spring(40.482093,-106.827354,[[2.4,-7.0],[3.2,-4.8],[3.2,-1.1],[1.9,5.7],[0.5,7.0],[-1.8,7.5],[-3.1,3.3],[-3.1,-5.2],[-2.2,-7.0],[-0.8,-7.5]]));
town.push(spring(40.482664,-106.82756,[[1.2,-2.6],[1.6,-1.7],[1.6,1.1],[-0.2,2.4],[-1.1,2.4],[-1.6,1.1]]));
town.push(spring(40.482321,-106.827423,[[-2.3,-4.3],[4.6,-1.7],[2.3,4.2],[-4.6,1.6]]));
town.push(spring(40.482064,-106.82759,[[11.9,-13.5],[10.9,5.1],[2.8,14.7],[-4.9,14.2],[-11.8,3.8],[-10.8,-14.8]]));
town.push(spring(40.482487,-106.827461,[[5.0,-5.9],[2.8,-5.0],[2.3,-3.6],[4.6,-1.3],[5.0,1.3],[3.2,3.7],[1.4,4.1],[0.5,5.0],[0.5,6.3],[3.6,7.8],[8.2,6.8],[9.1,7.8],[9.6,9.1],[9.1,10.9],[7.8,11.8],[5.9,11.8],[3.6,10.5],[0.0,10.5],[-4.1,7.8],[-6.3,8.7],[-8.6,7.8],[-9.5,4.1],[-9.1,2.8],[-7.7,1.3],[-3.6,1.8],[-2.2,0.0],[-2.7,-2.7],[-5.8,-4.1],[-6.8,-5.0],[-7.2,-6.8],[-6.3,-9.0],[-5.4,-9.6],[-3.6,-9.6],[-1.8,-6.8],[0.9,-6.3],[3.2,-8.1],[4.1,-10.9],[6.9,-11.8],[9.1,-10.0],[9.1,-7.2],[6.9,-5.9]]));
town.push(spring(40.482257,-106.827581,[[11.6,2.1],[11.6,7.1],[-11.6,5.8],[-11.2,2.1],[-8.4,-5.6],[-5.7,-7.0],[9.3,-1.6],[10.2,0.8]]));
