import * as THREE from 'three';
import { Many } from '../../scene/many';
import { hash } from '../../shared/geo';
import { dye, made, prism, rect, type P2, type P3, type Parts } from '../kit';
import { Plates } from './dam-kit';

// Bow towards +x. Beam includes fenders. The tug and its barge move as one.
export const fleet = {
  sail: { length: 8.6, beam: 3.12, deck: 0.89, wheel: -2.35, bridge: 0.89 },
  cruiser: { length: 7.2, beam: 2.84, deck: 0.8, wheel: 0.35, bridge: 0.8 },
  skiff: { length: 4.7, beam: 1.85, deck: 0.38, wheel: -0.55, bridge: 0.38 },
  rubber: { length: 3.9, beam: 1.8, deck: 0.31, wheel: -0.52, bridge: 0.31 },
  kayak: { length: 3.7, beam: 0.8, deck: 0.23, wheel: -0.15, bridge: -0.23 },
  seiner: { length: 20, beam: 6.7, deck: 1.58, wheel: 4, bridge: 4.03 },
  tour: { length: 27, beam: 7.5, deck: 1.85, wheel: 4.8, bridge: 6.85 },
  tug: { length: 19, beam: 7.4, deck: 1.55, wheel: 2.85, bridge: 4.25 },
  tow: { length: 63, beam: 13, deck: 1.65, wheel: -18.9, bridge: 4.65 },
};
export type Kind = keyof typeof fleet;
// The lines run over the cap rail, higher at the bow than at the stern.
export const tugPost = (end: number) => end > 0 ? 2.84 : 3.14;
export const tugCap = (end: number) => end > 0 ? 1.27 : .67;
const white = 0xf4f3ec, rim = 0xd1d7d8, bright = 0xb5c1c5, dark = 0x191e28, navy = 0x163050, stripe = 0x23496b, blue = 0x1373bf, yellow = 0xffb813, glass = 0x213642;

// A harbour tug waiting below the end of the south wall.
function* harbourTug() {
  const p = new Plates(3500), { deck, bridge } = fleet.tug;
  yield;
  const green = 0x105240, cream = 0xffdb91, steel = 0x535759, tyre = 0x21232a, red = 0xc43e26, gold = 0xe79628;
  // Half breadth and height at the cap rail. The stem flares out over the water.
  const stations: P3[] = [
    [-9.55,1.46,2.19],[-9.39,2.14,2.17],[-9.06,2.65,2.14],[-8.6,2.95,2.11],[-7.76,3.17,2.09],
    [-6.4,3.27,2.07],[-4.4,3.31,2.07],[-1,3.31,2.1],[2,3.31,2.19],[4,3.26,2.32],[5.5,3.13,2.48],
    [6.66,2.92,2.67],[7.52,2.62,2.88],[8.16,2.23,3.06],[8.68,1.72,3.2],[9,1.1,3.29],[9.13,.52,3.33],
  ];
  const tones = [0x9f3929,0x123f36,green,tyre,steel,green,0x7b8180,0x33423e,0x66635b];
  for (const s of [-1,1]) {
    let last: P3[] = [];
    for (const [i,[x,w,h]] of stations.entries()) {
      const z = s*w, r = Math.max(0,(x-4)/5), a = x*(.97-.06*r), b = z*(.96-.17*r);
      const row: P3[] = [[a*.96,-.56,b*.88],[a,.24,b],[x*.982,1.07,z*.98],[x,h-.5,z],
        [x*1.007,h-.46,z*1.018],[x*1.007,h-.32,z*1.018],[x,h-.1,z],[x,h,z],
        [x*.981,h,z*.945],[x*.981,deck,z*.945]];
      for (let j=0;j<tones.length;j++) {
        const q = row[j], t = row[j+1];
        if (i) p.face(tones[j],last[j],q,t,last[j+1]);
        if (!i || i===stations.length-1) p.face(tones[j],q,t,[t[0],t[1],0],[q[0],q[1],0]);
      }
      if (i && s>0) {
        const [u,,v] = last[9], [a,,b] = row[9];
        p.face(0x706960,[u,deck,v],[a,deck,b],[a,deck,-b],[u,deck,-v]);
      }
      last = row;
    }
    yield;
  }

  // A tyre hangs by two chains. The shoulders turn back into a dark open bore.
  function ring(x: number, y: number, z: number, angle: number, scale = 1, life = false) {
    const c = Math.cos(angle), d = Math.sin(angle);
    const profile: P2[] = [[.31,-.13],[.61,-.13],[.68,.06],[.59,.17],[.35,.17],[.29,.1],[.31,-.13]];
    let last: P3[] = [];
    for (let i=0;i<=12;i++) {
      const t = i*Math.PI/6, a = Math.cos(t)*scale, b = Math.sin(t)*scale;
      const row = profile.map(([r,h]): P3 => [x+c*r*a+d*h*scale,y+r*b,z-d*r*a+c*h*scale]);
      if (i) for (let j=0;j<6;j++) p.face(life ? i%3 ? 0xf35521 : white : j===5 ? 0x080b0e : j===3 ? 0x303136 : tyre,last[j],row[j],row[j+1],last[j+1]);
      last = row;
    }
  }
  const fenders = [
    [-7.63,3.36,2.1,-.15],[-5.6,3.51,2.07,0],[-3.42,3.53,2.09,0],[-1.2,3.53,2.1,0],
    [1.16,3.53,2.16,0],[3.42,3.49,2.29,.05],[5.64,3.31,2.5,.16],[7.54,2.8,2.88,.5],
  ];
  for (const s of [-1,1]) {
    for (const [i,[x,z,h,angle]] of fenders.entries()) {
      const y = h*.61-.22+.08*(i%2);
      ring(x,y,s*z,s>0 ? angle : Math.PI-angle);
      for (const k of [-1,1]) p.pipe(steel,[x+k*.32,y+.49,s*(z-k*.32*angle)],[x+k*.54,h,s*(z-.26-k*.54*angle)],.043,.043,4);
      if (i%2) yield;
    }
    ring(9.06,1.19,s*.69,Math.PI/2-s*.21);
    p.pipe(steel,[9.11,1.67,s*.7],[9.08,3.32,s*.61],.067);
    yield;
  }
  // The rope pudding wraps round the bow, thicker in the middle.
  let previous: P3[] = [];
  for (let i=0;i<=40;i++) {
    const t = (i-20)*.061, c = Math.cos(t), d = Math.sin(t), r = (.23+.31*c)*(i%2 ? 1 : .92);
    const row: P3[] = [];
    for (let j=0;j<=8;j++) {
      const a = j*Math.PI/4 + .05*i, w = Math.max(2.27,2.48+r*Math.cos(a));
      row.push([6.8+c*w,1.91+.57*c+r*Math.sin(a),d*(w+.25)]);
      if (i && j) p.face(i%5===0 ? 0x765638 : i%2 ? 0xb28c5a : 0x997449,previous[j-1],row[j-1],row[j],previous[j]);
    }
    previous = row;
  }
  yield;
  // Clipped corners leave room to walk round both houses.
  const house = (aft: number, bow: number, w: number, cut: number): P2[] => [
    [aft,-w+cut],[aft+cut,-w],[bow-cut,-w],[bow,-w+cut],[bow,w-cut],[bow-cut,w],[aft+cut,w],[aft,w-cut],
  ];
  const parts: Parts = [
    prism(house(-2.92,5.47,2.19,.65),deck,bridge-.24,cream),
    prism(house(-2.99,5.54,2.24,.67),deck,deck+.27,green),
    prism(house(-3.24,5.86,2.65,.81),bridge-.24,bridge-.07,green),
    prism(house(-3.24,5.86,2.65,.81),bridge-.07,bridge,white),
  ];
  yield;
  for (const s of [-1,1]) {
    const z = s*2.19;
    p.box(green,-1.53,2.65,z,1.03,2.14,.12);
    p.box(white,-1.53,2.64,z+s*.07,.88,2.02,.066);
    p.box(steel,-1.22,2.6,z+s*.12,.21,.066,.08);
    for (const x of [-1.53,.69,2.15,3.61]) {
      const a = z+s*(x<0 ? .1 : 0);
      p.pipe(steel,[x,3.06,a],[x,3.06,a+s*.06],.32,.27,10);
      p.pipe(glass,[x,3.06,a+s*.06],[x,3.06,a+s*.07],.27,0,10);
    }
    ring(-.38,2.99,z+s*.1,s>0 ? 0 : Math.PI,.6,true);
    yield;
    // Guard rails around the bridge wings and across the front.
    for (let i=0;i<=6;i++) {
      const x = -2.37+i*1.22;
      p.pipe(white,[x,bridge,s*2.56],[x,bridge+1,s*2.56],.038,.038,4);
    }
    p.pipe(white,[5.76,bridge,s*1.74],[5.76,bridge+1,s*1.74],.04);
    for (const y of [bridge+.49,bridge+1]) {
      p.pipe(white,[-2.37,y,s*2.56],[4.95,y,s*2.56],.039,.039,4);
      p.pipe(white,[-2.37,y,s*2.56],[-3.15,y,s*1.74],.039,.039,4);
      p.pipe(white,[-3.15,y,s*1.74],[-3.15,y,0],.039,.039,4);
      p.pipe(white,[4.95,y,s*2.56],[5.76,y,s*1.74],.039,.039,4);
      p.pipe(white,[5.76,y,s*1.74],[5.76,y,0],.039,.039,4);
    }
    p.pipe(white,[-3.15,bridge,s*1.74],[-3.15,bridge+1,s*1.74],.04);
    yield;
  }

  // Outward sloping glass with a strip of sky under the visor.
  const sill = bridge+.91, roof = bridge+2.46;
  const bottom = house(-.18,4.56,1.91,.6), top = house(-.36,4.96,2.13,.7);
  parts.push(prism(bottom,bridge,sill,cream),prism(house(-.24,4.62,1.97,.6),sill-.13,sill,white));
  for (let i=0;i<8;i++) {
    const j = (i+1)%8, panes = i%2 ? i===1 || i===5 ? 4 : 3 : 1;
    const pane = (t: number,h: number): P3 => {
      const at = (k: number) => (bottom[i][k]*(1-t)+bottom[j][k]*t)*(1-h)+(top[i][k]*(1-t)+top[j][k]*t)*h;
      return [at(0),sill+h*(roof-sill),at(1)];
    };
    for (let k=0;k<panes;k++) {
      const a = k/panes, b = (k+1)/panes;
      p.pipe(white,pane(a,0),pane(a,1),k ? .081 : .12,undefined,4);
      p.face(glass,pane(a,0),pane(b,0),pane(b,.78),pane(a,.78));
      p.face(0x507587,pane(a,.78),pane(b,.78),pane(b,1),pane(a,1));
    }
    if (i===3) yield;
  }
  yield;
  const visor = house(-.79,5.43,2.56,.85);
  parts.push(prism(visor,roof,roof+.19,green),prism(visor,roof+.19,roof+.29,white,house(-.68,5.32,2.45,.8)));
  yield;
  // The enamel board faces the dam walk.
  p.box(green,5.49,3.35,0,.088,.69,2.56);
  for (const [i,path] of ['04 2m','0ko4','40koec','40aeok'].entries()) {
    const pt = (k: string): P3 => {
      const n = parseInt(k,36);
      return [5.55,3.35+.108*(2-Math.floor(n/5)),(1.5-i)*.54+.091*(2-n%5)+(i===3 ? -.13 : .05)];
    };
    for (const stroke of path.split(' ')) for (let j=1;j<stroke.length;j++) p.pipe(white,pt(stroke[j-1]),pt(stroke[j]),.04,.04,4);
  }
  yield;
  // A raked stack with a vermilion band and two exhausts.
  const stack = (h: number): P3 => [-1.88-.19*h,bridge+h,0];
  for (const [a,b,c] of [[-.2,1.86,green],[1.86,2,white],[2,2.7,red],[2.7,2.84,white],[2.84,3.4,tyre]]) {
    p.pipe(c,stack(a),stack(b),.87-.045*a,.87-.045*b,12);
  }
  p.pipe(tyre,stack(3.4),stack(3.43),.72,0,12);
  const y = roof+.29;
  p.pipe(white,[1.53,y-.06,0],[.78,y+4.25,0],.15,.067,7);
  p.pipe(white,[1.09,y+2.49,-1.25],[1.09,y+2.49,1.25],.05);
  p.box(white,1.74,y+1.3,0,1.16,.16,.51);
  p.box(rim,2.14,y+1.57,0,.39,.45,.4);
  p.box(white,2.14,y+1.86,0,.29,.18,2.54);
  p.box(white,.8,y+4.17,0,.28,.37,.28);
  yield;
  for (const s of [-1,1]) {
    p.pipe(tyre,[-2.5,bridge+3.21,s*.31],[-2.72,bridge+3.99,s*.31],.22,.22,8);
    p.box(dark,1.09,y+2.56,s*1.15,.24,.17,.24);
    p.box(0xffedbe,1.09,y+2.76,s*1.15,.2,.25,.2);
    p.pipe(dark,[.31,y,s*1.93],[.01,y+2.12,s*2.18],.04,.017,4);
    // Searchlights on swivel mounts.
    const z = s*1.63;
    p.pipe(steel,[4.22,y,z],[4.22,y+.52,z],.11);
    p.pipe(green,[3.94,y+.57,z],[4.5,y+.57,z],.21,.33,10);
    p.pipe(white,[4.49,y+.57,z],[4.64,y+.57,z],.35,.35,10);
    p.pipe(0xffe6aa,[4.64,y+.57,z],[4.66,y+.57,z],.35,0,10);
    p.pipe(green,[3.94,y+.57,z],[3.86,y+.57,z],.21,0,10);
  }
  yield;
  // The towing winch, H bitt and line to the stern roller.
  p.box(green,-4.6,deck+.12,0,1.88,.24,3.18);
  p.pipe(0x8e7655,[-4.6,2.4,-1.05],[-4.6,2.4,1.05],.59,.59,12);
  p.pipe(0xb49a74,[-4.6,2.98,0],[-9.4,2.31,0],.068);
  p.pipe(steel,[-9.37,2.22,-1.17],[-9.37,2.22,1.17],.16,.16,8);
  p.pipe(steel,[-7.28,2.97,-1.37],[-7.28,2.97,1.37],.15,.15,8);
  for (const s of [-1,1]) {
    p.pipe(gold,[-4.6,2.4,s*1.01],[-4.6,2.4,s*1.18],.8,.8,12);
    p.pipe(gold,[-4.6,2.4,s*1.01],[-4.6,2.4,s*1],.8,.57,12);
    p.pipe(gold,[-4.6,2.4,s*1.18],[-4.6,2.4,s*1.19],.8,0,12);
    p.box(green,-4.6,2.1,s*1.33,.91,1.11,.33);
    p.pipe(dark,[-7.28,deck,s*.87],[-7.28,3.3,s*.87],.22,.22,8);
    p.box(gold,-7.28,3.3,s*.87,.48,.09,.48);
    // Paired mooring posts just inside the bulwarks.
    for (const k of [-1,1]) {
      const x = k*fleet.tug.length*.35, z = s*tugPost(k), h = deck+tugCap(k);
      p.pipe(steel,[x,deck,z],[x,h,z],.12,.12,6);
      p.box(gold,x,h,z,.51,.11,.26);
    }
    // Stockless anchor tucked under the bow.
    p.pipe(steel,[8.2,1.83,s*2.2],[7.83,.82,s*2.31],.11);
    for (const k of [-1,1]) {
      const tip: P3 = [7.83+k*.4,.95,s*(2.31-k*.26)];
      p.pipe(steel,[7.83,.82,s*2.31],tip,.11);
      p.pipe(steel,tip,[tip[0]+.12,1.34,tip[2]+s*.04],.18,.03,4);
    }
    yield;
  }
  parts.push(p.geometry());
  return made(parts,'paint');
}

function* hull(kind: Kind) {
  if (kind === 'tug') return yield* harbourTug();
  const { length, beam, deck: y, bridge } = fleet[kind], tug = kind === 'tow', tour = kind === 'tour', fish = kind === 'seiner', yacht = kind === 'sail', raft = kind === 'rubber', paddle = kind === 'kayak';
  const big = tug || fish || tour, open = raft || kind === 'skiff', l = tug ? 9 : length / 2, w = (tug ? 3.9 : beam / 2) - (big ? 0.23 : open || paddle ? 0.02 : 0.17);
  const p: Parts = [], paint = (g: THREE.BufferGeometry, c: number) => p.push(dye(g, c));
  const block = (c: number, x: number, h: number, z: number, a: number, b: number, d: number) => {
    const ring = rect(a, d, x, z), top = ring.map(([u,v]): P3 => [u,h + b / 2,v]), foot = ring.map(([u,v]): P3 => [u,h - b / 2,v]);
    panel(top[0],top[3],top[2],top[1],c); panel(foot[0],foot[1],foot[2],foot[3],c);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; panel(foot[i],top[i],top[j],foot[j],c); }
  };
  const axis = new THREE.Vector3(), radial = new THREE.Vector3(), tangent = new THREE.Vector3();
  const pipe = (a: P3, b: P3, r: number, c = bright, end = r, n = 3) => {
    axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    radial.set(0,1,Math.abs(axis.y) > 0.95 ? 1 : 0).cross(axis).normalize();
    tangent.crossVectors(axis,radial);
    let u = a, v = b;
    for (let i = 0; i <= n; i++) {
      const t = i * 2 * Math.PI / n, cos = Math.cos(t), sin = Math.sin(t);
      const x = radial.x * cos + tangent.x * sin, y = radial.y * cos + tangent.y * sin, z = radial.z * cos + tangent.z * sin;
      const q: P3 = [a[0]+x*r,a[1]+y*r,a[2]+z*r], f: P3 = [b[0]+x*end,b[1]+y*end,b[2]+z*end];
      if (i) panel(u,q,f,v,c);
      u = q; v = f;
    }
  };
  const skin: number[] = [], colours: number[] = [], ink = new THREE.Color();
  function panel(a: P3, b: P3, c: P3, d: P3, colour: number) {
    skin.push(...a, ...b, ...c, ...a, ...c, ...d);
    ink.setHex(colour);
    for (let i = 0; i < 6; i++) colours.push(ink.r, ink.g, ink.b);
  }

  // Stations along the sheer, broad at the transom, rising to the stem.
  const sections: P2[] = paddle ? [[-1,0],[-0.63,0.75],[0,1],[0.56,0.81],[1,0]] :
    [[-1,tug ? 0.62 : yacht ? 0.55 : 0.73],[-0.83,yacht ? 0.79 : 0.94],[-0.47,0.99],[0.12,1],[0.53,big ? 0.96 : 0.87],[0.82,tug || raft ? 0.83 : 0.53],[1,tug || raft ? 0.48 : 0.025]];
  const hull = tug ? 0x182536 : fish ? 0x205959 : tour ? navy : paddle ? 0xef8324 : raft ? 0x525b5e : white;
  for (const side of [-1, 1]) {
    let last: P3[] = [];
    for (const [i, [t, breadth]] of sections.entries()) {
      const a = l * t, b = w * breadth * side, lift = (big ? 0.48 : 0.14) * t ** 2 * (t > 0 || paddle ? 1 : 0.32);
      const h = y + lift + (open ? 0.22 : 0.045), seam = big ? 0.23 : 0.085;
      const row: P3[] = [[a * 0.87,-0.38,b * 0.61],[a * 0.93,0.095,b * 0.79],[a * 0.985,h - seam * 2,b * 0.976],[a,h - seam,b],[a,h,b],[a * 0.98,h,b * 0.92],[a * 0.98,y,b * 0.92],[a * 0.98,y,0]];
      const tones = [big ? 0x622e27 : navy, hull, paddle ? yellow : fish ? rim : tug ? dark : stripe, hull, raft ? dark : rim, big ? bright : rim, big ? 0x858983 : paddle ? 0xe69026 : open ? 0xb6b4a7 : 0xdfded5];
      if (i) {
        for (let j = 0; j < tones.length; j++) panel(last[j], row[j], row[j + 1], last[j + 1], tones[j]);
        if (!open && !paddle) {
          const rail = big ? 1.01 : 0.54, top = (q: P3, k: number): P3 => [q[0], q[1] + rail * k, q[2]];
          pipe(last[5], top(last[5], 1), big ? 0.04 : 0.019);
          for (const k of big ? [0.5, 1] : [1]) pipe(top(last[5], k), top(row[5], k), big ? 0.034 : 0.02);
        }
        if (raft) pipe([last[5][0],last[5][1] - 0.11,last[5][2] * 0.87], [a * 0.98,h - 0.11,b * 0.8], 0.17, 0x989b93, 0.17, 6);
      }
      if (!i || i === sections.length - 1) {
        if (side === 1 && !open && !paddle) {
          const [x,h,z] = row[5], high = h + (big ? 1.01 : 0.54);
          if (i) pipe([x,h,z], [x,high,z], big ? 0.043 : 0.022);
          pipe([x,high,-z], [x,high,z], big ? 0.036 : 0.021);
        }
        for (let j = 0; j < 5; j++) {
          const q = row[j], r = row[j + 1];
          panel(q, r, [r[0],r[1],0], [q[0],q[1],0], tones[j]);
        }
      }
      last = row;
    }
    yield;
  }

  // Raked screen, open windows, helm and binnacle.
  const wheel = fleet[kind].wheel + (tug ? 22.5 : 0);
  function house() {
    const a = big ? 4.25 : 2.72, b = big ? 4.37 : 1.93, x = wheel - (big ? 0.65 : 0.17);
    const sill = bridge + 0.86, top = bridge + (big ? 2.36 : 2.04), rake = big ? 0.27 : -0.34;
    p.push(prism(rect(a, b, x), bridge - 0.01, sill, white, rect(a - 0.1, b - 0.12, x)));
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 3; i++) {
        const u = x + (a - 0.22) * (i / 3 - 0.5), z = side * (b * 0.5 - 0.12);
        pipe([u,sill,z], [u + rake * i / 3,top,z * 0.94], big ? 0.088 : 0.048, rim, undefined, 4);
      }
      for (const end of [-1, 1]) {
        const u = x + (a * 0.5 - 0.11) * end, z = side * b * 0.145;
        pipe([u,sill,z], [u + (end > 0 ? rake : 0),top,z], big ? 0.077 : 0.034);
      }
      block(glass, x, sill + 0.07, side * (b * 0.5 - 0.11), a - 0.16, 0.14, 0.075);
    }
    p.push(prism(rect(a + 0.38,b + 0.35,x + rake / 2), top - 0.05, top + 0.09, big && !tour ? blue : white, rect(a + 0.3,b + 0.2,x + rake / 2)));
    block(glass, x + a / 2 - 0.11, sill + 0.09, 0, 0.086, 0.18, b - 0.18);
    block(dark, wheel + 0.45, bridge + 1.03, 0, 0.32, 0.16, 0.66);
    block(0x986444, wheel - 0.45, bridge + 1, 0, 0.09, 0.46, 0.49);
    paint(new THREE.TorusGeometry(0.19, 0.023, 3, 8).rotateY(1.26).translate(wheel + 0.32, bridge + 1.15, 0), dark);
  }
  if (paddle) {
    paint(new THREE.CylinderGeometry(1, 1, 0.088, 10).scale(0.52, 1, 0.28).translate(wheel, y, 0), dark);
    for (const end of [-1, 1]) block(0x53372b, end * 0.91, y + 0.026, 0, 0.22, 0.05, 0.29);
  } else if (open) {
    block(white, 0.08, y + 0.34, 0, 0.4, 0.68, 0.45);
    block(glass, 0.16, y + 0.8, 0, 0.08, 0.28, 0.49);
    block(0xa47750, -0.95, y + 0.2, 0, 0.33, 0.21, 1.27);
    if (!raft) for (const s of [-1, 1]) pipe([-1.3,y,s * 0.61], [-2.28,2.72,s * 0.8], 0.029, dark, 0.009);
  } else if (yacht) {
    for (const [h, a, b, c] of [[0.28,3.6,1.86,white],[0.21,3.42,1.71,glass],[0.095,3.35,1.62,rim]]) {
      const base = y + (c === white ? 0 : c === glass ? 0.28 : 0.49);
      p.push(prism(rect(a,b,0.35), base, base + h, c, rect(a - 0.16,b - 0.13,0.35)));
    }
    pipe([0.83,y,0], [0.83,12.8,0], 0.069, rim, 0.035, 6);
    pipe([0.83,7.3,-1.08], [0.83,7.3,1.08], 0.032);
    pipe([0.83,3.22,0], [-2.9,3.16,0], 0.058, rim);
    pipe([0.83,3.44,0], [-2.87,3.32,0], 0.196, stripe, 0.133, 6);
    for (const s of [-1, 1]) {
      pipe([0.83,12.65,0], [s * 4.08,y + 0.08,0], 0.013);
      pipe([0.83,12.65,0], [0.83,y,s * 1.29], 0.012);
      pipe([-3.25,y,s * 0.83], [-2.88,2.9,s * 0.83], 0.025);
      pipe([-1.52,y,s * 0.83], [-1.56,2.9,s * 0.83], 0.025);
      for (const x of [-0.48,0.57,1.39]) block(white,x,1.28,s * 0.83,0.057,0.23,0.09);
    }
    block(navy, -2.38, 2.91, 0, 1.85, 0.081, 1.82);
    block(white, -1.85, 1.31, 0, 0.18, 0.89, 0.24);
  } else {
    house();
    if (!big) {
      pipe([-0.52,2.91,0], [-0.94,3.73,0], 0.04);
      block(rim, -0.88, 3.48, 0, 0.19, 0.1, 0.66);
      block(navy, -2.11, 1.08, 0, 0.44, 0.56, 1.64);
    }
  }
  if (open || kind === 'cruiser') {
    const x = -l + 0.14;
    block(dark, x, 0.24, 0, 0.25, 0.86, 0.28);
    p.push(prism(rect(0.44,0.35,x), 0.53, 1.04, 0x303844, rect(0.39,0.27,x - 0.055)));
    block(0xaf3929, x, 0.72, 0, 0.45, 0.055, 0.36);
  }
  yield;
  if (yacht || kind === 'cruiser') for (const s of [-1, 1]) for (const x of [-0.42,0.18]) {
    const z = s * (w + 0.045);
    pipe([x * l,y + 0.56,s * w * 0.91], [x * l,y - 0.11,z], 0.014);
    paint(new THREE.SphereGeometry(1, 6, 4).scale(0.11,0.31,0.11).translate(x * l,y - 0.28,z), x < 0 ? navy : white);
  }
  yield;

  if (big) {
    const base = tour ? 0 : tug ? 2.2 : 3.2, a = tour ? 19.2 : 7.1, b = tour ? 5.62 : 4.55;
    for (let j = 0; j < (tour ? 2 : 1); j++) {
      const height = (bridge - y) / (tour ? 2 : 1), h = y + j * height, x = base - j * 0.65;
      const outline = (e: number): P2[] => {
        const back = x - a / 2 - e, end = x + a / 2 + e, r = b / 2 + e;
        return [[back,-r],[end - 1,-r],[end,-r * 0.66],[end + 0.18,0],[end,r * 0.66],[end - 1,r],[back,r]];
      };
      p.push(prism(outline(0), h, h + height - 0.19, tug ? yellow : white), prism(outline(0.26), h + height - 0.2, h + height, tug ? blue : rim));
      for (const s of [-1, 1]) {
        const n = tour ? 10 : 4;
        for (let i = 0; i < n; i++) {
          const bay = (a - 1) / n, u = x - a / 2 + bay * (i + 0.5), z = s * (b / 2 + 0.02);
          block(glass, u, h + 1.41, z, bay - 0.21, 1.07, 0.09);
          block(0x526a76, u, h + 1.84, z + s * 0.05, bay - 0.23, 0.18, 0.022);
        }
        const front = x + a / 2;
        for (const [u,v,dx,dz] of [[front + 0.18,0,-0.18,b * 0.33],[front,b * 0.33,-1,b * 0.17]]) {
          const pane = (k: number, level: number): P3 => [u + k * dx + 0.027,h + level,s * (v + k * dz)];
          panel(pane(0.06,0.88),pane(0.94,0.88),pane(0.83,1.77),pane(0.06,1.77), glass);
          panel(pane(0.06,1.77),pane(0.83,1.77),pane(0.81,1.95),pane(0.06,1.95), 0x526a76);
        }
        block(glass, x - a / 2, h + 1.41, s * b * 0.28, 0.098, 1.07, b * 0.28);
        if (s > 0) block(0x65737a, x - a / 2 - 0.055, h + 1.06, 0, 0.095, 2.09, 0.86);
        paint(new THREE.TorusGeometry(0.27,0.07,4,12).rotateY(Math.PI / 2).translate(x - a / 2 - 0.13,h + 0.98,s * 0.92), 0xe45722);
        if (tour) {
          const z = s * 2.99;
          for (let i = -9; i <= 8; i += 1.7) pipe([i,h + height,z], [i,h + height + 1,z], 0.041);
          for (const k of [0.45,1]) pipe([-9,h + height + k,z], [8,h + height + k,z], 0.045);
          block(navy, x - 0.5, h + 0.32, s * (b / 2 + 0.02), a - 1, 0.22, 0.07);
          if (j) for (const k of [0.45,1]) pipe([8,h + height + k,z], [8,h + height + k,0], 0.045);
        }
        yield;
      }
    }
    yield;
    const mast = bridge + 2.4, mx = wheel - 0.95;
    pipe([mx,mast,0], [mx,mast + 3.85,0], 0.12, rim, 0.054, 6);
    for (const h of [0.73,1.94,2.71]) pipe([mx,mast + h,-1.1], [mx,mast + h,1.1], 0.05);
    block(white, mx, mast + 3, 0, 0.49, 0.32, 0.85);
    for (const s of [-1, 1]) {
      if (!tour) {
        const z = s * 1.74;
        block(tug ? blue : 0x974839, base - 3.17, bridge + 0.27, z, 1.35, 1.48, 0.99);
        pipe([base - 3.15,bridge + 0.95,z], [base - 3.72,bridge + 2.84,z], 0.27, dark, 0.19, 7);
      }
      if (tug) {
        for (const x of [-5,-3,-1,1,3,5]) paint(new THREE.TorusGeometry(0.47,0.18,4,8).translate(x,1.01,s * 3.66), dark);
        yield;
      }
    }
    yield;
  }
  if (fish) {
    pipe([-1.9,y,0], [-1.9,10.15,0], 0.2, yellow, 0.1, 6);
    pipe([-1.9,3.14,0], [-8.7,7.16,0], 0.17, yellow, 0.094, 6);
    pipe([-8.7,7.16,0], [-1.9,9.85,0], 0.033, dark);
    pipe([-8.7,7.16,0], [-8.7,3.38,0], 0.026, dark);
    for (let i = 0; i < 8; i++) {
      const a = 1.74 - 0.095 * i, x = -5.63 + Math.sin(i) * 0.48;
      paint(new THREE.TorusGeometry(a,0.34,4,10).rotateX(1.58).scale(1.22,0.86,1).translate(x,y + 0.24 + 0.17 * i,0), i % 2 ? 0x2c554b : 0x497465);
      block(0xe56624, x, y + 0.28 + 0.17 * i, a + 0.23, 0.26, 0.29, 0.28);
      if (i === 3) yield;
    }
  }
  if (tug) {
    for (const s of [-1,1]) {
      block(dark,8.69,y + 0.31,s * 1.12,0.62,2.27,0.68);
      block(yellow,-4.1,y + 0.53,s * 1.03,1.3,1.06,0.23);
      pipe([-4.1,y + 0.63,0],[-4.1,y + 0.63,s],0.52,0x513e30,0.52,10);
      block(0xf1ba31,-6.71,y + 0.28,s * 1.66,0.35,0.59,0.35);
    }
    for (const part of p) part.translate(-22.5,0,0);
    for (let i = 0; i < skin.length; i += 3) skin[i] -= 22.5;
    yield;
    const edge: P2[] = [[-13.5,-6.5],[29,-6.5],[31.5,-5.4],[31.5,5.4],[29,6.5],[-13.5,6.5]];
    p.push(prism(edge.map(([x,z]) => [x > 28 ? x - 2 : x,z * 0.95]), -0.75, y, 0x383435, edge));
    for (const s of [-1, 1]) {
      block(0x775143, 8, y + 0.53, s * 5.37, 39, 1.06, 0.19);
      block(0x241f21, 8, y + 1.03, s * 5.37, 39, 0.11, 0.32);
      for (let i = -11; i < 28; i += 2) block(0x543e39, i, y + 0.5, s * 5.55, 0.17, 1, 0.24);
      block(0x56413b, 8 + s * 19.4, y + 0.5, 0, 0.2, 1, 10.8);
    }
    yield;
    // The conveyor left four low crowns along the ridge. Loose gravel rests at about 35 degrees.
    const drops = [[-5.2,0.18,3.91],[2.8,-0.31,4.14],[12.1,0.36,3.82],[20.6,-0.13,4.03]];
    const gravel = [0x80786d,0x908679,0x9c9284], slope = Math.tan(35 * Math.PI / 180);
    // Smooth slopes with every stone in a grey of its own, so nothing shows the triangles underneath.
    const long = 104, wide = 28, heap: number[] = [], ink: number[] = [], faces: number[] = [], tone = new THREE.Color();
    for (let i = 0; i <= long; i++) {
      const u = 8 + (i / long - 0.5) * 38.68, crest = 0.32 * Math.sin(u * 0.49 + 1.7) + 0.18 * Math.sin(u * 0.89);
      for (let j = 0; j <= wide; j++) {
        const t = j * 2 / wide - 1, edge = !i || i === long || !j || j === wide;
        const x = u + (edge ? 0 : 0.2 * (hash(i,j,1) - 0.5)), z = t * 5.3 + (1 - Math.abs(t)) * crest + (edge ? 0 : 0.2 * (hash(i,j,2) - 0.5));
        const roll = 0.15 * Math.sin(x * 1.3 + z * 0.7) + 0.11 * Math.sin(z * 2.1 - x * 0.8);
        let h = 3.1 - slope * Math.abs(z - crest);
        for (const [a,b,peak] of drops) { const d = slope * Math.hypot(x - a,z - b); h = Math.max(h, peak + 0.5 - Math.hypot(d,0.5)); }
        const run = Math.min(19.34 - Math.abs(x - 8), 5.3 - Math.abs(z));
        h = Math.max(0.2, Math.min(h, 0.5 + slope * run)) + roll * Math.min(1, run) + 0.09 * (hash(i,j,3) - 0.5);
        heap.push(x, y + h, z);
        tone.setHex(gravel[Math.floor(hash(i,j,4) * 3)]).multiplyScalar(0.62 + 0.5 * hash(i,j,5)).toArray(ink, ink.length);
        const k = i * (wide + 1) + j;
        if (i && j) faces.push(k - wide - 2, k - wide - 1, k, k - wide - 2, k, k - 1);
      }
      if (i % 24 === 23) yield;
    }
    yield;
    const load = new THREE.BufferGeometry();
    load.setAttribute('position', new THREE.Float32BufferAttribute(heap, 3)); load.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3));
    load.setIndex(faces); load.computeVertexNormals(); yield;
    p.push(load.toNonIndexed()); yield;
  }
  yield;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(skin, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3)); g.computeVertexNormals();
  p.push(g);
  yield;
  return made(p, 'paint');
}

export function* vessel(kind: Kind) {
  const boat = yield* hull(kind), m = boat.material as THREE.MeshStandardMaterial;
  yield;
  // The skiff has fewer faces than the inflatable. Pad it with zero-area triangles so they can share a draw.
  if (kind === 'rubber') {
    const skiff = yield* hull('skiff');
    for (const key of ['position','normal','color'] as const) {
      const data = new Float32Array(boat.geometry.attributes[key].count * 3);
      data.set(skiff.geometry.attributes[key].array);
      boat.geometry.morphAttributes[key] = [new THREE.BufferAttribute(data, 3)];
    }
    boat.updateMorphTargets();
    yield;
  }
  const before = m.onBeforeCompile, code = (c: number) => new THREE.Color(c).toArray().map((v) => v.toFixed(6)).join(','), line = code(stripe);
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.vertexShader = 'attribute vec3 stripeInk;\n' + s.vertexShader.replace('#include <morphcolor_vertex>', `#include <morphcolor_vertex>
      if (distance(vColor.rgb, vec3(${line})) < 0.00001) vColor.rgb = stripeInk;`);
    // Behind most windows of the cabins a lamp is lit at night.
    s.fragmentShader = s.fragmentShader.replace('diffuseColor.rgb = tone;', `diffuseColor.rgb = tone;
      if (distance(vColor.rgb, vec3(${code(glass)})) < 0.0004) sGlow += vec3(1., .69, .36) * uNight * step(.3, h21(floor(vAt.xy * vec2(.55, .4)) + 3.)) * (.5 + .3 * fract(vAt.x * .55));`);
  };
  m.customProgramCacheKey = () => 'locks-painted';
  const many = new Many(boat.geometry, m, kind === 'tug' ? 1 : 36, true, false, 'stripeInk');
  many.mesh.name = kind;
  if (kind !== 'rubber') return { many };
  const slots = new Int8Array(many.max).fill(-1);
  const shape = (slot: number, skiff: boolean) => {
    const type = skiff ? 1 : 0;
    if (slots[slot] === type) return;
    boat.morphTargetInfluences![0] = slots[slot] = type;
    many.mesh.setMorphAt(slot, boat);
    many.mesh.morphTexture!.needsUpdate = true;
  };
  // Three sizes the morph texture from the visible count on first use.
  many.mesh.count = many.max;
  shape(0, false);
  many.mesh.count = 0;
  return { many, shape };
}
