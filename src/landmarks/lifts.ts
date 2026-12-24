import * as THREE from 'three';
import { sign } from './outdoors';
import { drifting } from '../scene/film/marks';
import { world } from '../scene/materials';
import type { Landmark } from './index';
import { originAt, toLocal, toLatLon, type Origin } from '../shared/geo';
import { bar, box, dye, group, join, made, prism, rect, rod, type Parts, type P2 } from './kit';

// OpenStreetMap via OpenFreeMap z14. Use the stations, including the turn on Christie,
// for the alignment. Tower spacings are estimates. Heights follow the local terrain.
interface Lift { name: string; points: P2[]; kind: 'gondola' | 'chair_lift' | 'platter' }
const iron = 0x283641, red = 0xa42e2a, cream = 0xf5e8cf;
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

export async function lifts() {
  const data = await mountain;
  return { lifts:data.lines.flatMap(l=>l.points.slice(1).map((end,i)=>lift(l,l.points[i],end))) };
}
