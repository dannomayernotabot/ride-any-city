import * as THREE from 'three';
import { bay, footing, grade, width } from '../pikeplace';
import { front, wall } from './floor';
import { Batch, canvas, cream, finish, iron, type Land, mid, pitch, surface, teal, type Tick } from './batch';
import { rachel } from './rachel';
import { seafood } from './fish';
import { stalls } from './stalls';
import { people, type Folk } from './life';
import { shops } from './shops';
import type { Sound } from '../../audio';
import { Stock } from './stock';
import { street } from './street';
import { displays } from './bouquets';
import { outside } from './outside';
import type { P3 } from '../kit';

function* tiles(land: Land, night: THREE.IUniform) {
  const g = canvas(1024, 1024), floor = new Batch();
  const names = 'Ada Bri Cal Dee Em Fay Geo Hal Iza Jo Kip Lee Mo Nat Ola Paz Quinn Ren Sky Ty Uma Val Wes Xia Yaz Zoe'.split(' ');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 12px Georgia';
  g.fillStyle = '#423836'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 144; i++) {
    const u = i % 12, v = Math.floor(i / 12), x = (u + 0.5) * 1024 / 12, y = (v + 0.5) * 1024 / 12;
    const a = Math.round(136 + 9 * Math.sin(i * 43));
    g.fillStyle = `rgb(${a},${a - 15},${a - 23})`; g.fillRect(x - 41.5, y - 41.5, 83, 83);
    g.strokeStyle = '#aa9282'; g.strokeRect(x - 40.5, y - 40.5, 81, 81);
    g.save(); g.translate(x, y); g.rotate(-Math.PI / 4);
    const line = names[(i * 17) % 26] + ' ' + String.fromCharCode(65 + (v * 7 + u) % 26) + '.';
    g.fillStyle = '#ac9488'; g.fillText(line, 0, 1.55); g.fillStyle = '#51423a'; g.fillText(line, 0, 0);
    g.restore();
    if (i % 48 === 47) yield;
  }
  const map = surface(g);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  // Each piece asks for its height a hair inside its own edge.
  const high = footing(land), eps = 1e-4, pt = (x: number, z: number, u: number): P3 => [x, high(u, z), z];
  // They end at a clean edge towards the walk, and at the wall.
  const depths = [-3, -1.35, 0.4, 0.8, 1.5, mid, 3.5, 4.2, 4.5, 6.7, 11], cut = (x: number, z: number) => Math.max(front(x) + eps, Math.min(wall(x) - eps, z));
  for (let x = -110; x < 6; x++) for (let j = 1; j < depths.length; j++) {
    if (j === 1 && x % 20 === 0) yield;
    const a = depths[j - 1], b = depths[j], l = x + eps, r = x + 1 - eps;
    if (cut(l, a) < cut(l, b) || cut(r, a) < cut(r, b)) floor.quad(0xffffff, pt(x, cut(l, a), l), pt(x, cut(l, b), l), pt(x + 1, cut(r, b), r), pt(x + 1, cut(r, a), r));
  }
  yield;
  const mat = new THREE.ShaderMaterial({
    uniforms: { night, tiles: { value: map } }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12,
    vertexShader: `
      varying vec3 p; varying vec4 wash; attribute vec4 lit;
      void main(){ p=position; wash=lit; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      varying vec3 p; varying vec4 wash; uniform sampler2D tiles; uniform float night;
      void main(){
        vec2 q=p.xz;
        float edge=abs(p.z-2.45);
        vec3 albedo=texture2D(tiles,vec2(q.x,-q.y)/2.4).rgb;
        float scuff=sin(p.x*7.+sin(p.z*15.))*.02+sin(p.z*8.+sin(p.x*2.))*.045;
        float wet=smoothstep(-6.,-1.,p.x + scuff*20.);
        float aisle=1.-smoothstep(1.32,2.1,edge);
        vec3 c=albedo*(wash.rgb*(.74+.9*aisle+scuff) + vec3(.67,.78,1.)*wash.a*(1.-night*.97));
        float pool=pow(max(0.,1.-abs(edge-.48+scuff)*.8),4.);
        vec2 t=fract(q*5.)-.5;
        float polish=.44+.36*sin(q.x*3.+q.y*8.+scuff*6.);
        float blur=abs(edge-.67 + scuff*1.5 + .015*sin(q.x*121.));
        float reflection=exp(-blur*blur*23.)*polish;
        c+=vec3(.092,.077,.05)*reflection*(.35+wet) * (1.-.4*smoothstep(.42,.48,max(abs(t.x),abs(t.y))));
        c*=.85+.13*aisle+.035*fract(sin(dot(q,vec2(47.,13.)))*1027.);
        c+=vec3(.12,.08,.053)*pool*(.24+wet)*(.75+.25*sin(p.x*1.7)) + vec3(.091,.014,.008)*wet*aisle;
        vec2 pig=(q-vec2(-.46,1.36))*vec2(1.24,2.83);
        c*=1.-.86*exp(-dot(pig,pig)*.97);
        for (int i=0;i<4;i++) {
          vec2 foot=vec2((i<2?-.74:-.01),1.36 + (i%2==0?-.166:.166)+(i<2?-.036:.063));
          c*=1.-.93*exp(-dot(q-foot,q-foot)*60.);
        }
        float slick=wet*(1.-smoothstep(-.65,1.,p.x))*smoothstep(2.1,4.25,p.z)*smoothstep(-.05,.05,scuff+.01);
        float streak=(fract((q.x-.31)/.82+.5)-.5);
        c+=slick*vec3(.18,.12,.064)*(.32+exp(-streak*streak*38.));
        gl_FragColor=vec4(c,1.);
      }`,
  });
  mat.addEventListener('dispose', () => map.dispose());
  return floor.mesh(mat);
}

const boards = [
  ['FRESH FISH', 'SEAFOOD', '#ff3021'], ["LOWELL’S", 'RESTAURANT', '#ffb935'],
  ['GROCERY', 'FRUIT  &  PRODUCE', '#53eb91'], ['BAKERY', 'FRESH  DAILY', '#f34d37'],
  ['FLOWERS', 'PIKE  PLACE', '#65adff'], ['FARMERS', 'LOCAL  HARVEST', '#ff622c'], ['CRAFTS', 'HAND  MADE', '#64d4ff'],
];
function* neon(paint: Batch) {
  const g = canvas(1024, 2048), panels = new Batch();
  for (const [i, [title, sub, colour]] of boards.entries()) {
    const x = bay(i * 2) - 2.08, h = grade(x) + 2.77, w = 1.49;
    g.save(); g.translate(0, i * 256);
    g.fillStyle = '#181617'; g.fillRect(0, 0, 1024, 256);
    g.beginPath();
    for (const [u,v] of [[16,67],[70,15],[954,15],[1008,67],[1008,241],[16,241]]) g.lineTo(u,v);
    g.closePath(); g.strokeStyle = colour; g.lineWidth = 3.8; g.shadowColor = colour; g.shadowBlur = 10; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.font = '700 139px Arial'; g.strokeText(title,512,103,915); g.strokeText(title,512,103,915);
    g.font = '500 63px Arial'; g.fillStyle = i % 2 ? '#9acbff' : '#ffdfad'; g.fillText(sub,512,196,895);
    g.restore();
    paint.box(0x1c1918, x, h, mid, 0.19, 0.75, w * 2);
    for (const s of [-1, 1]) {
      paint.box(iron, x, h + 0.59, mid + s * 1.14, 0.029, 0.54, 0.03);
      const pt = (y: number, z: number): P3 => [x + s * 0.1, h + y * 0.375, mid - z * s * w];
      panels.quad(0xffffff, pt(-1,-1), pt(-1,1), pt(1,1), pt(1,-1));
      const top = 1 - i / 8, bot = top - 0.125;
      panels.uv.push(0,bot,1,bot,1,top,0,top);
    }
    yield;
  }
  const map = surface(g), mat = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(3.35, 3.1, 3.1), side: THREE.DoubleSide });
  mat.addEventListener('dispose', () => map.dispose());
  return panels.mesh(mat, false);
}

function column(b: Batch, x: number, z: number, floor: number) {
  b.spin(teal, x, floor, z, [[0.18,0],[0.18,0.16],[0.128,0.23],[0.105,2.73]], 10);
  b.spin(cream, x, floor, z, [[0.111,2.69],[0.15,2.72],[0.12,2.77],[0.22,2.99],[0.25,3.02],[0.25,3.12]], 12, 0.12);
  for (let i = 0; i < 8; i++) {
    const p = (a: number, r: number, h: number): P3 => [x + Math.sin(a) * r, floor + h, z + Math.cos(a) * r];
    const a = i * Math.PI / 4;
    for (const s of [-1,1]) b.quad(s < 0 ? 0xb2986e : cream, p(a,0.143,2.75), p(a+s*0.32,0.189,2.92),p(a,0.24,3.01),p(a,0.222,2.93));
  }
  b.box(cream,x,floor + 3.13,z,0.52,0.12,0.52);
}

function* arcade(group: THREE.Group, land: Land, night: THREE.IUniform) {
  let b = new Batch();
  const bulbs = new Batch(), m = finish(night);
  const glass = new Stock(new THREE.IcosahedronGeometry(1), new THREE.MeshBasicMaterial({ color: new THREE.Color(9,7,4) }), false);
  group.add(yield* tiles(land, night));
  group.add(yield* neon(b));
  for (let i = 0; i < 14; i++) {
    if (i === 5 || i === 10) {
      group.add(b.mesh(m)); b = new Batch();
      yield;
    }
    const x = bay(i), end = x - 3.71, start = x + 3.71;
    const span = (z: number, h: number, d: number, y: number, k: number) => {
      const p = (u: number, w: number, v: number): P3 => [u, grade(u) + v, w];
      b.quad(k, p(end,z,h), p(start,z,h), p(start,d,y), p(end,d,y));
    };
    const y = grade(x);
    if (i < 13) {
      b.box(0x32231e,x,y + 0.4,5.5,7.42,0.8,2.42);
      if (i) b.box(0x402c24,x,y + 1.5,-1.45,width(i),3.22,0.23);
    }
    span(-1.9,3.25,0.5,3.25,0x665c4c); span(4.4,3.25,6.8,3.25,0x665c4c); span(1.33,3.72,3.57,3.72,cream);
    for (const side of [-1,1]) {
      const z = mid + side * 1.95;
      if (i < 13) column(b, end, z, grade(end));
      span(z,3.11,z,3.31,cream);
      span(z,3.11,z - side * 0.2,3.11,cream);
      span(z - side * 0.2,3.11,z - side * 0.2,3.2,cream);
      span(z,3.25,mid + side * 1.12,3.72,cream);
      for (let l = 0; l < 18; l++) {
        const u = start - (l + 0.5) * pitch, v = grade(u) + 3.34, w = z - side * 0.42;
        glass.put(0xffedbc, u, v, w, 0.054, 0.057, 0.054);
      }
      for (let j = 1; j <= 11; j++) {
        const w = z + side * j * 0.2;
        span(w - 0.06,3.244,w,3.214,0x6b6051); span(w,3.214,w + 0.04,3.244,0x948779);
      }
      b.box(iron,x,y+2.86,z + side * 0.6,7.43,0.06,0.047);
    }
    for (let j = 0; j < 2; j++) {
      const u = x + 3.71 * j, v = grade(u);
      b.box(cream,u - 1.855,grade(u - 1.855)+3.69,mid,0.105,0.12,2.34);
      b.box(iron,u,v+3.54,mid,0.024,0.38,0.024);
      b.spin(iron,u,v,mid,[[0.21,3.27],[0.09,3.35],[0.05,3.39]],10);
      bulbs.spin(0xffe2a0,u,v,mid,[[0,3.04],[0.135,3.06],[0.21,3.18],[0.21,3.27]],10);
    }
    yield;
  }
  // Daylight at the north end. The open cross passage runs past the last row of columns.
  for (const x of [-7.6, -3.8, 3.8, 7.6]) {
    const u = x * 0.96126 + 0.6 * 0.27564, z = x * 0.27564 - 0.6 * 0.96126;
    b.spin(0x24463d, u, grade(u), z, [[0.3,-0.5],[0.3,0.21],[0.25,0.29],[0.26,0.34],[0.23,0.37]], 16);
    b.spin(0x305748, u, grade(u), z, [[0.242,0.37],[0.22,5.76]], 36, 0.16);
    b.spin(0x284634, u, grade(u), z, [[0.22,5.73],[0.34,5.98],[0.32,6.3]],16);
  }
  const bulbsInView = glass.hang(group, 'Bare bulbs');
  group.add(b.mesh(m));
  yield;
  group.add(bulbs.mesh(new THREE.MeshBasicMaterial({ color: new THREE.Color(8,6,3.9), vertexColors:true, side: THREE.DoubleSide }), false));
  return (x: number,z: number) => {
    if (z > -2.8 && x > -106 && x < 6) bulbsInView(-50,55);
    else bulbsInView(Math.round(x/5)*5,6);
  };
}

export function build(root: THREE.Object3D, land: Land, sound?: Sound, folk?: Folk): Tick {
  const hall = new THREE.Group(), road = new THREE.Group(), shell = new THREE.Group(), night = { value: 0 };
  road.rotation.y = hall.rotation.y = 16 * Math.PI / 180;
  root.add(hall, shell, road);
  let walk: Tick | undefined, bulbs: Tick | undefined;
  let stores: Tick | undefined, visit: Tick | undefined;
  let produce: Tick | undefined, goods: Tick | undefined;
  let fish: Tick | undefined;
  let pig: ((x: number,z: number) => void) | undefined;
  let light: ((n: number, far: boolean) => void) | undefined;
  function* prepare() {
    light = yield* outside(shell,land);
    walk = street(road,land);
    bulbs = yield* arcade(hall, land, night);
    pig = yield* rachel(hall);
    fish = yield* seafood(hall, night);
    yield;
    produce = yield* stalls(hall, night);
    stores = yield* shops(hall, night);
    yield;
    visit = people(road,root.position,night,sound,land,folk);
  }
  const jobs = prepare(), outdoor = displays(shell, land);
  let done = false;
  return (x, z, time, n) => {
    // Leave the far counters until the rider approaches. Share the hall's frame budget.
    if (light && !goods && x < -45 && Math.abs(z) < 70) {
      const start = performance.now();
      do {
        const part = outdoor.next();
        if (part.done) { goods = part.value; break; }
      } while (performance.now() - start < 1);
    } else if (!done) {
      const start = performance.now();
      do { done = !!jobs.next().done; } while (!done && performance.now() - start < 2);
      root.userData.busy = !done;
    }
    const near = Math.hypot(Math.max(0,x,-x-100),z-mid) < 52;
    const far = Math.hypot(Math.max(0,x-25,-x-210), Math.max(0,z-42,-z-19)) > 85;
    road.visible = !far;
    // From the gate of Post Alley one still looks at the pig.
    hall.visible = near && x < 18;
    goods?.(x,z,time,n);
    walk?.(x,z,time,n);
    bulbs?.(x,z,time,n);
    pig?.(x,z);
    stores?.(x,z,time,n);
    if (road.visible) visit?.(x,z,time,n);
    produce?.(x,z,time,n);
    fish?.(x,z,time,n);
    light?.(n,far);
    night.value = n;
  };
}
