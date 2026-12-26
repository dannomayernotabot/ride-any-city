import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, dye, flood, group, lights, made, prism, rect, rod, shine, type P2, type P3, type Parts } from '../../../src/landmarks/kit';

const steel = 0x324745, green = 0x17453c, shade = 0x152627, step = 0xb8b3a5, trim = 0x849895;
const at = ([x, z]: P2, y: number): P3 => [x, y, z];
const between = ([x, z]: P2, [u, v]: P2, t: number): P2 => [x + t * (u - x), z + t * (v - z)];
const length = (a: P2, b: P2) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function canvas(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return c.getContext('2d')!;
}
function painted(g: THREE.BufferGeometry, pen: CanvasRenderingContext2D, power: number) {
  const map = new THREE.CanvasTexture(pen.canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: .94, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0 });
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.userData.power = power;
  return o;
}

// +x runs down the field, +z to right field. The little pitch around the mound fixes home.
const wall: P2[] = [[63.3,-79.1],[47,-80],[35,-68],[-12.4,-42.6],[-37.2,-18.8],[-40,-14],[-41,-8],[-40,-2],
  [-37.3,2.5],[-13.5,27.3],[18,50],[28,50],[42,64.4],[49,64.2],[55.4,58.3],[78,37],[85,35.6],[101,17],[101,-29],[104,-33],[104,-37],[84,-57.6]];
function diamond() {
  const g = canvas(2048, 2048), path = new Path2D();
  g.scale(12, 12); g.translate(52, 86);
  for (const [x,z] of wall) path.lineTo(x,z);
  path.closePath();
  g.fillStyle = '#427d3b'; g.fillRect(-52,-86,171,171);
  for (const sign of [-1, 1]) {
    g.save(); g.rotate(sign * .58);
    g.fillStyle = sign > 0 ? '#cddd7821' : '#142f291f';
    for (let j = -144; j < 144; j += 12) g.fillRect(j, -160, 6, 320);
    g.restore();
  }
  const clay = '#bb7950';
  g.lineJoin = 'round'; g.strokeStyle = '#9e6041'; g.lineWidth = 7.8; g.stroke(path);
  g.strokeStyle = '#582d2555'; g.lineWidth = 1.8; g.stroke(path);
  g.save(); g.translate(-25.3,-7.33); g.rotate(.02);
  const dot = (x: number, z: number, r: number) => { g.beginPath(); g.arc(x, z, r, 0, Math.PI * 2); g.fill(); };
  g.fillStyle = clay; g.beginPath(); g.moveTo(-3.1,0); g.lineTo(22,-25.1);
  g.arc(18.44,0,29,-1.41,1.41); g.lineTo(22,25.1); g.fill();
  g.save(); g.translate(19.4,0); g.rotate(Math.PI / 4);
  g.fillStyle = '#488141'; g.fillRect(-12.7,-12.7,25.4,25.4); g.restore();
  g.fillStyle = clay; dot(0,0,4.1); dot(18.44,0,2.75); dot(38.8,0,2.8);
  g.fillStyle = '#9b5e3f'; dot(18.2,0,1.18); dot(-.25,0,1.7);
  const home = g.getTransform().inverse();
  g.restore();
  const grain = canvas(128,128), dots = grain.createImageData(128,128);
  for (let i = 3; i < dots.data.length; i += 4) dots.data[i] = (i * 3517 ^ (i * 7499 >> 9)) & 31;
  grain.putImageData(dots,0,0); g.resetTransform(); g.fillStyle = g.createPattern(grain.canvas, 'repeat')!; g.fillRect(0,0,2048,2048);

  const field = new THREE.BufferGeometry();
  field.setAttribute('position', new THREE.Float32BufferAttribute(wall.flatMap(p => at(p,0)),3));
  field.setAttribute('uv', new THREE.Float32BufferAttribute(wall.flatMap(([x,z]) => [(52+x)*12/2048,1-(86+z)*12/2048]),2));
  field.setIndex(THREE.ShapeUtils.triangulateShape(wall.map(p => new THREE.Vector2(...p)), []).flat().reverse());
  field.computeVertexNormals();
  const turf = painted(field, g, .63);
  turf.material.polygonOffset = true; turf.material.polygonOffsetFactor = -.4; turf.material.polygonOffsetUnits = -6;
  // Only two texels span a chalk line. Draw in metres from the plate on the same surface, even at night.
  turf.material.onBeforeCompile = shader => {
    shader.uniforms.toPlate = { value: new THREE.Matrix3().set(home.a,home.c,home.e, home.b,home.d,home.f, 0,0,1) };
    shader.fragmentShader = 'uniform mat3 toPlate;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      vec2 p = (toPlate * vec3(vec2(vMapUv.x,1.-vMapUv.y)*2048.,1.)).xy;
      p.y = abs(p.y);
      float plate = max(max(p.y-.22,p.x-.44),p.y-p.x);
      float rubber = max(abs(p.x-18.44)-.08,p.y-.31);
      float bags = min(abs(p.x-19.4)+abs(p.y-19.06),abs(p.x-38.8)+p.y)*.7071-.24;
      float boxLine = abs(max(abs(p.x-.015)-.915,abs(p.y-.97)-.61));
      float circle = abs(length(p-vec2(2.,13.))-1.52);
      float foul = max(.97-p.x,abs(p.x-p.y)*.7071);
      float d = min(min(plate,rubber),min(bags,min(foul,min(boxLine,circle))-.065));
      float edge = max(.007,.6*fwidth(d));
      float chalk = (1.-smoothstep(-edge,edge,d))*min(1.,.14/edge);
      float rim = 1.-smoothstep(.008,.035,abs(bags));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.93,.88,.77),chalk*(.96-.27*rim));
      totalEmissiveRadiance *= diffuseColor.rgb;`);
  };
  return turf;
}

// The curved decks share edges. Batch the strips directly instead of merging a mesh for every step.
class Strips {
  private pos: number[] = []; private rgb: number[] = []; private uv: number[] = []; private index: number[] = [];
  private ink = new THREE.Color();
  face(tone: number, a: P3, b: P3, c: P3, d: P3) {
    const i = this.pos.length / 3, { r, g, b: blue } = this.ink.setHex(tone);
    this.pos.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2],d[0],d[1],d[2]);
    for (let j = 0; j < 4; j++) this.rgb.push(r,g,blue);
    this.index.push(i,i+1,i+2,i,i+2,i+3);
  }
  side(tone: number, a: P2, b: P2, h: number, k: number) { this.face(tone,at(a,h),at(b,h),at(b,k),at(a,k)); }
  rake(a: P3, b: P3, c: P3, d: P3, start: number, end: number) {
    this.face(0xffffff,a,b,c,d); this.uv.push(0,start,1,start,1,end,0,end);
  }
  beam(tone: number, a: P3, b: P3, radius: number) {
    const dir = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
    const u = new THREE.Vector3(0,1,0);
    if (Math.abs(dir.y) > .95) u.set(0,0,1);
    u.cross(dir).normalize().multiplyScalar(radius);
    const v = dir.clone().cross(u);
    const edge = ([x,y,z]: P3, i: number): P3 => {
      const s = i === 1 || i === 2 ? 1 : -1, t = i === 2 || i === 3 ? 1 : -1;
      return [x+s*u.x+t*v.x,y+s*u.y+t*v.y,z+s*u.z+t*v.z];
    };
    let l = edge(a,0), r = edge(b,0);
    for (let i=1; i<=4; i++) {
      const m = edge(a,i), n = edge(b,i);
      this.face(tone,l,m,n,r); l = m; r = n;
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setIndex(this.index); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    if (this.uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    else g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb,3));
    g.computeVertexNormals();
    return g;
  }
}

function benches() {
  const g = canvas(512, 512);
  g.fillStyle = '#101c1c'; g.fillRect(0,0,512,512);
  for (let i=0; i<32; i++) {
    const y = i*16;
    g.fillStyle = i < 6 ? '#394d48' : '#52675e'; g.fillRect(0,y,512,2);
    for (let j=0; j<32; j++) {
      const x = j*16;
      g.fillStyle = ['#234037','#2b5046','#294a41','#27453f'][(i*37 + j*71 + (i^j)%5) % 4];
      g.fillRect(x+1,y+5,14,9); g.fillStyle = '#789384'; g.fillRect(x+2,y+4,12,2);
      g.fillStyle = '#536259'; g.fillRect(x,y+9,2,5);
    }
  }
  const shadow = g.createLinearGradient(0,0,0,175);
  shadow.addColorStop(0,'#091422ba'); shadow.addColorStop(1,'#09142200');
  g.fillStyle = shadow; g.fillRect(0,0,512,175);
  return g;
}

// Each section starts at the padding, steps up to the concourse, then backs onto the street.
const lower: P2[] = [[69,-96],[49,-97],[25,-98],[-30,-67],[-60,-38],[-66,-30],[-71,-9],[-66,14],[-61,21],[-33,50],[8,80],[31,80],[46,80],[53,80]];
const upper: P2[] = [[62,-114],[43,-120],[17,-122],[-47,-85],[-78,-55],[-88,-39],[-95,-9],[-89,25],[-81,37],[-48,71],[2,107],[25,107],[41,107],[43,104]];
const bays = [1,1,4,3,1,1,1,1,3,3,2,1,1];

// Closed glass doors under the awnings behind home plate and at the garage walk.
function entry(a: P2, b: P2, sill: number, deck: Strips, glass: Strips, glow: Strips, bridge = false) {
  const w = length(a,b), dx = (b[0]-a[0])/w, dz = (b[1]-a[1])/w;
  const p = (x: number, y: number, out: number): P3 => [a[0]+dx*x-dz*out,sill+y,a[1]+dz*x+dx*out];
  const span = (y: number, d: number, h: number, e: number, tone: number) =>
    deck.face(tone,p(.75,y,d),p(w-.75,y,d),p(w-.75,h,e),p(.75,h,e));
  span(4.55,0,3.94,3.3,green);
  span(3.94,3.3,3.5,3.3,green);
  span(3.5,3.3,3.5,0,shade);
  for (const y of [3.5,3.94]) deck.beam(trim,p(.75,y,3.3),p(w-.75,y,3.3),.06);
  for (const x of [.75,w-.75]) {
    deck.face(steel,p(x,4.55,0),p(x,3.94,3.3),p(x,3.5,3.3),p(x,3.5,0));
    deck.beam(green,p(x,2.27,0),p(x,3.55,2.8),.09);
  }
  const pairs = Math.round((w-2)/2);
  deck.beam(green,p(1,0,.13),p(1,3.5,.13),.065);
  for (let i=0; i<pairs; i++) {
    const l = 1+(w-2)*i/pairs, r = l+(w-2)/pairs, mid = (l+r)/2;
    deck.face(green,p(l,0,.09),p(r,0,.09),p(r,.52,.09),p(l,.52,.09));
    glass.face(0x507380,p(l,.52,.06),p(r,.52,.06),p(r,3.5,.06),p(l,3.5,.06));
    for (const x of [mid,r]) deck.beam(green,p(x,0,.13),p(x,3.5,.13),.065);
    deck.beam(green,p(l,.52,.13),p(r,.52,.13),.055);
    for (const y of [.09,2.38]) deck.beam(steel,p(l,y,.12),p(r,y,.12),.09);
    // The narrow bridge reaches just the middle pair. The side panes are fixed.
    if (!bridge || i === (pairs-1)/2) for (const x of [mid-.18,mid+.18]) {
      deck.beam(0xd2af70,p(x,.83,.22),p(x,1.51,.22),.034);
      for (const y of [.88,1.46]) deck.beam(steel,p(x,y,.06),p(x,y,.22),.03);
    }
    glow.beam(0xffca84,p(l+.3,3.45,2.7),p(r-.3,3.45,2.7),.055);
    deck.beam(steel,p(mid,4.55,0),p(mid,3.94,3.3),.05);
  }
}

// The mapped bridge stops at the edge of the grounds, short of the stands.
// Carry it across the sidewalk to the upper doors of the concourse.
const walk = { x: -95, z: -48.5, halfX: 3.25, halfZ: 1.3, top: 14.15 };
const linked = new WeakSet();
function garageWalk(deck: Strips, brick: Strips, glass: Strips, glow: Strips, beams: Parts) {
  const { z, top } = walk, front = -92;
  brick.side(0x904c38,[front,z-4],[front,z+4],6,19);
  entry([front,z-4],[front,z+4],top,deck,glass,glow,true);
  beams.push(dye(box(25,.34,8.5,-80,19,z),green),dye(box(walk.halfX*2,.54,walk.halfZ*2,walk.x,top-.27,z),step));
  deck.beam(step,[front,top-.28,z-4],[front,top-.28,z+4],.28);
  for (const s of [-1,1]) {
    const edge = z+s*4, rail = z+s*1.17;
    brick.side(0x904c38,[front,edge],[-67,edge],6,19);
    for (const x of [-92,-86,-80,-74]) {
      deck.beam(step,[x,6,edge],[x,19,edge],.28);
      const a = edge+s*.08;
      deck.side(shade,[x+1.5,a],[x+4.5,a],11.8,12.85);
      for (let i=0; i<7; i++) deck.beam(steel,[x+1.5,11.85+i*.16,a+s*.06],[x+4.5,11.85+i*.16,a+s*.06],.046);
      glass.side(0x47626b,[x+.5,a],[x+5.5,a],14.6,17.9);
      for (const k of [1.75,3,4.25]) deck.beam(green,[x+k,14.6,a],[x+k,17.9,a],.075);
      glow.beam(0xffca84,[x+1,18.55,a],[x+5,18.55,a],.065);
    }
    deck.beam(step,[front,13.8,edge],[-67,13.8,edge],.28);
    deck.beam(green,[-98,top-.41,rail],[front,top-.41,rail],.18);
    for (const h of [top+.14,top+1.18]) deck.beam(steel,[-98,h,rail],[front,h,rail],.06);
    for (let i=0; i<=36; i++) deck.beam(steel,[-98+i/6,top-.06,rail],[-98+i/6,top+1.18,rail],i%9 ? .022 : .065);
    deck.beam(green,[front,11.8,rail],[-94.4,top-.46,rail],.14);
  }
}

function park() {
  const deck = new Strips(), seats = new Strips(), brick = new Strips(), glass = new Strips(), glow = new Strips();
  const beams: Parts = [], lamps = new Strips(), hedges: Parts = [];

  function rake(a: P2, b: P2, c: P2, d: P2, low: number, high: number, rows: number, tunnel = false) {
    // The aisle stays a metre and a half wide even where a bay fans out behind home plate.
    const p = (t: number, w = 0) => {
      const l = between(a,d,t), r = between(b,c,t);
      return at(w < 0 ? r : between(l,r,w / length(l,r)), low + t * (high-low));
    };
    const strip = (u: number, v: number, w: number) => seats.rake(p(u,w),p(u,-1),p(v,-1),p(v,w),u,v);
    if (tunnel) {
      strip(0,.22,1.5); strip(.22,.5,4.3); strip(.5,1,1.5);
      const lo = p(.22,1.5), hi = p(.22,4.3), end = p(.5,4.3), far = p(.5,1.5);
      deck.face(shade,lo,hi,end,far);
      deck.face(0x142126,lo,hi,[hi[0],hi[1]+2.3,hi[2]],[lo[0],lo[1]+2.3,lo[2]]);
      for (const [l,r] of [[lo,far],[hi,end]]) {
        const lip: P3 = [l[0],l[1]+2.45,l[2]];
        deck.face(step,l,lip,[r[0],r[1]+.4,r[2]],r);
        deck.beam(trim,lip,[r[0],r[1]+.5,r[2]],.08);
      }
      deck.beam(step,[lo[0],lo[1]+2.4,lo[2]],[hi[0],hi[1]+2.4,hi[2]],.15);
    } else strip(0,1,1.5);
    for (let i=0; i<rows; i++) {
      const u = i/rows, v = (i+1)/rows, l = p(u), r = p(u,1.5), h = p(v), k = p(v,1.5);
      const s: P3 = [h[0],l[1],h[2]], t: P3 = [k[0],r[1],k[2]];
      deck.face(step,l,r,t,s); deck.face(0x837f73,s,t,k,h);
    }
    const rail = (t: number, h: number): P3 => { const [x,y,z] = p(t,.75); return [x,y+h,z]; };
    for (const i of [.02,.36,.7]) {
      deck.beam(trim,rail(i,.9),rail(i+.26,.9),.044);
      for (const j of [i,i+.26]) deck.beam(trim,rail(j,-.38),rail(j,.9),.046);
    }
    deck.beam(trim,at(a,low+.65),at(b,low+.65),.045);
    for (const t of [0,.33,.67]) { const post = between(a,b,t); deck.beam(steel,at(post,low),at(post,low+.65),.05); }
  }

  for (let i=0; i<bays.length; i++) for (let j=0; j<bays[i]; j++) {
    const span = (line: P2[], offset: number) => between(line[i],line[i+1], (j+offset)/bays[i]);
    const a = span(wall,0), b = span(wall,1), d = span(lower,0), c = span(lower,1), l = span(upper,0), r = span(upper,1);
    const dugout = i === 3 || i === 8, right = i >= 9;
    const start = dugout ? .15 : 0, front = between(a,d,start), next = between(b,c,start);
    const high = 10;
    rake(front,next,c,d,dugout ? 2.6 : 1.65,high,dugout ? 28 : 33);
    if (dugout) {
      deck.side(shade,front,next,-.6,2.6);
      if (!j) deck.side(steel,a,front,-.6,2.6);
      if (j === bays[i]-1) deck.side(steel,b,next,-.6,2.6);
      deck.face(green,at(a,2.4),at(b,2.4),at(next,2.6),at(front,2.6));
      deck.side(green,a,b,2.06,2.4);
      deck.beam(trim,at(a,1.05),at(b,1.05),.085);
      for (const t of [0,.5,1]) {
        const post = between(a,b,t); deck.beam(green,at(post,-.1),at(post,2.35),.095);
      }
      deck.beam(0xd2b181,at(between(a,d,.105),.53),at(between(b,c,.105),.53),.23);
    } else deck.side(green,a,b,-.6,1.65);
    if (!dugout) deck.beam(steel,at(a,1.65),at(b,1.65),.085);

    deck.beam(step,at(d,high),at(c,high),.24);
    brick.side(0x94533e,d,c,-3,high);
    if (!i || i===12) {
      const s = i ? b : a, e = i ? c : d;
      deck.face(steel,at(s,-.5),at(e,-.5),at(e,high),at(s,1.65));
      deck.beam(trim,at(s,1.69),at(e,high+.04),.1);
    }
    if (!i) continue; // Only the low seats go all the way to the board.
    // Set the glass back under the two narrow balconies. The upper tier projects over both.
    const u = (t: number) => between(d,l,t), v = (t: number) => between(c,r,t);
    const soffit = (t: number, s: number, h: number, col: number) => deck.face(col,at(u(t),h),at(v(t),h),at(v(s),h),at(u(s),h));
    const top = right ? 29 : 33.5;
    deck.side(shade,u(.13),v(.13),high,12.3);
    soffit(0,.13,high,steel);
    for (const y of [12.3,15.55]) {
      const t = y < 15 ? -.12 : -.16;
      soffit(t,.22,y,shade); deck.side(green,u(t),v(t),y,y+.8);
      deck.beam(trim,at(u(t),y+.92),at(v(t),y+.92),.06);
      glass.side(0x62848c,u(.1),v(.1),y,y+3.25);
      for (let k=0; k<5; k++) {
        const pier = between(u(.09),v(.09),k/5);
        deck.beam(k ? trim : step,at(pier,y),at(pier,y+3.25), k ? .075 : .32);
      }
      glow.beam(0xf1bc7b,at(between(d,c,.28),y+3.05),at(between(d,c,.68),y+3.05),.075);
      deck.beam(step,at(u(.07),y),at(u(.07),y+3.25),.25);
    }
    soffit(-.21,.24,18.8,shade); deck.side(step,u(-.21),v(-.21),18.8,19.5);
    rake(u(-.21),v(-.21),r,l,19.5,top,right ? 21 : 27,!right);
    deck.side(steel,l,r,top,top+.85);
    if (((i===1 || i===9) && !j) || i===12) {
      const start = i!==12, foot = start ? u(-.21) : v(-.21), rear = start ? l : r;
      deck.face(steel,at(foot,18.7),at(rear,top-.55),at(rear,top+.85),at(foot,19.5));
      deck.beam(steel,at(rear,top),at(rear,top+4.8),.19);
    }
    // Open steel above the last row, with light passing through the truss.
    const lip = .59;
    soffit(lip,1,top+4.8,0x415350);
    deck.beam(steel,at(l,top+4.8),at(r,top+4.8),.16);
    deck.beam(steel,at(l,top),at(l,top+4.8),.19);
    deck.beam(steel,at(l,top+2.9),at(u(lip),top+4.8),.15);
    for (const h of [3.95,4.78]) deck.beam(green,at(u(lip),top+h),at(v(lip),top+h),.105);
    for (let k=0; k<8; k++) {
      const edge = (n: number) => at(between(u(lip),v(lip),n/8),top+(n%2 ? 3.95 : 4.78));
      deck.beam(trim,edge(k),edge(k+1),.055);
    }

    // Tie the back row and awning together above each flight.
    for (const h of [1.2,2.8]) deck.beam(trim,at(l,top+h),at(r,top+h),.04);
    deck.beam(steel,at(u(lip),top+3.95),at(l,top+4.8),.11);
    for (const k of [.25,.5,.75]) deck.beam(steel,at(between(l,r,k),top),at(between(l,r,k),top+4.8),.064);
    if (i===9 && !j) deck.beam(steel,at(l,top+4.8),at(l,top+9.3),.21);
    // Behind the glass, the concourse runs out to brick piers under the cantilever.
    deck.face(steel,at(u(-.21),18.7),at(v(-.21),18.7),at(r,top-.55),at(l,top-.55));
    const back = u(.67), end = v(.67);
    brick.side(0x904c38,back,end,-2,13);
    deck.beam(green,at(back,18),at(end,18),.34);
    if (i!==5 && i!==6) deck.beam(step,at(back,13),at(end,13),.34);
    soffit(.22,.67,13,steel);
    soffit(.24,.67,18,shade);
    for (const t of [0,.5]) {
      const pier = between(l,r,t), foot = between(back,end,t);
      deck.beam(step,at(foot,-2),at(foot,13.3),.55);
      deck.beam(steel,at(foot,13),at(foot,top-4),.37);
      deck.beam(steel,at(pier,top-.3),at(foot,16),.38);
      deck.beam(steel,at(pier,top-.5),at(between(d,c,t),high+3),.3);
      const p = (k: number) => between(u(.68),v(.68),t+k);
      glow.beam(0xffca84,at(p(.2),17.62),at(p(.3),17.62),.075);
      const stop = between(back,end,t+.5);
      if ((i===5 && t) || (i===6 && !t)) {
        brick.side(0x904c38,foot,stop,13,15.35);
        deck.beam(step,at(foot,15.35),at(stop,15.35),.14);
        entry(foot,stop,10.6,deck,glass,glow);
        continue;
      }
      if (i===5 || i===6) deck.beam(step,at(foot,13),at(stop,13),.34);
      deck.beam(green,at(foot,9.5),at(stop,9.5),.34);
      glass.side(0x364e58,p(.06),p(.44),5.4,9.3);
      deck.side(shade,p(.06),p(.44),10.5,12.4);
      for (const k of [.15,.25,.35]) deck.beam(green,at(p(k),5.4),at(p(k),12.5),.11);
    }
    if (i===1 || i===12) {
      const side = i===1 ? u : v;
      brick.side(0x884432,side(0),side(.67),-2,13);
      deck.side(steel,side(.12),side(.67),13,18);
      deck.beam(steel,at(side(.67),13),at(side(1),top-.4),.42);
      deck.beam(step,at(side(.67),-2),at(side(.67),13.3),.55);
    }
    if (i===9 && !j) deck.face(steel,at(u(-.21),19.4),at(l,top-.1),at(l,top+4.5),at(u(-.21),19.5));
  }

  // Exposed ends of the landing on Montcalm, in the same frame as the stands.
  for (const z of [-25,8]) deck.side(0xae9380,[-89,z],[-82,z],9,10.6);

  // Low bleachers flank a dark batter's eye. Two gaps in the warning track lead out to the streets.
  for (const [i,back,end,count] of [
    [14,[66.5,70],[91,56],2],[15,[91,56],[99,49],1],[16,[99,49],[105,46],2],
    [20,[104,-54],[94,-82],2],[21,[94,-82],[69,-96],2],
  ] as [number,P2,P2,number][]) {
    for (let j=0; j<count; j++) {
      const f = (t: number) => between(wall[i],wall[(i+1)%wall.length],(j+t)/count), e = (t: number) => between(back,end,(j+t)/count);
      rake(f(0),f(1),e(1),e(0),3.4,9.8,19);
      brick.side(0x954f39,e(0),e(1),-2,9.8);
      deck.beam(steel,at(e(0),10.8),at(e(1),10.8),.09);
      for (const t of [0,.33,.67,1]) deck.beam(steel,at(e(t),9.75),at(e(t),10.85),.09);
      if ((!j && (i===14 || i===20)) || (i===16 && j===count-1)) {
        const a = f(i===16 ? 1 : 0), b = e(i===16 ? 1 : 0);
        brick.face(0x974e35,at(a,-2),at(b,-2),at(b,9.8),at(a,3.4));
        deck.beam(step,at(a,3.4),at(b,9.8),.24);
        for (const t of [.25,.5,.75,1]) {
          const pier = between(a,b,t); deck.beam(step,at(pier,-2),at(pier,3.4+6.4*t),.29);
        }
      }
    }
  }
  deck.face(steel,at(wall[0],1.65),at(wall[0],3.4),at(lower[0],10),at(lower[0],9.8));
  for (let i=14; i<wall.length; i++) if (i !== 18) {
    const a = wall[i], b = wall[(i+1)%wall.length];
    const h = i===17 ? 2.7 : 3.4;
    deck.side(green,a,b,-.6,h); deck.beam(0xf0bc41,at(a,h),at(b,h),.075);
    for (let j=0; j<length(a,b); j+=2) {
      const p = between(a,b,j/length(a,b)); deck.beam(0x16362f,at(p,0),at(p,h),.025);
    }
  }
  for (const [x,w,h,tone] of [[102.4,2.6,4.2,0x42632b],[105,2.6,6.1,0x355729],[107.1,1.6,11.4,0x2b502f]]) {
    hedges.push(prism(rect(w,46,x,-6),-2,h,tone,rect(w-.3,45.6,x,-6)));
    deck.beam(green,[x-w/2,h-.55,-29],[x-w/2,h-.55,17],.1);
  }
  brick.side(0x87422f,[108,-29],[108,17],-2,10.4);
  deck.beam(step,[108,10.4,-29],[108,10.4,17],.24);
  for (let z=-29; z<17; z+=5.75) {
    deck.beam(step,[108,-2,z],[108,10.4,z],.25);
    deck.side(shade,[108.05,z+.75],[108.05,z+5],4.3,9);
    deck.beam(green,[108.16,7.8,z+.75],[108.16,7.8,z+5],.13);
    for (const k of [1.75,2.875,4]) deck.beam(green,[108.16,4.3,z+k],[108.16,9,z+k],.095);
  }
  deck.beam(step,[108,-2,17],[108,10.4,17],.25);
  beams.push(dye(box(5,6,8,103.9,6.4,-6),green),dye(box(.15,1.35,6.5,101.35,8,-6),shade));
  for (const [x,z] of [[50.1,-79.8],[43.6,64.35]]) {
    beams.push(dye(rod(.17,.11,25,x,0,z),0xffbd13));
    for (let y=5; y<=24; y++) deck.beam(0xffbf0d,[x,y,z],[x+.72,y,z],.035);
    deck.beam(0xffbf0d,[x+.72,5,z],[x+.72,24,z],.054);
  }
  // Pedestrian bridges and pennants beside the eye. Keep the vehicle bays beneath them open.
  for (const [a,b] of [[wall[13],wall[14]],[wall[18],wall[19]]]) {
    deck.side(green,a,b,4.5,5.6);
    deck.beam(trim,at(a,5.8),at(b,5.8),.055);
    for (const post of [a,b]) deck.beam(green,at(post,0),at(post,5.8),.2);
  }
  for (const z of [-26,-19,-12,0,7,14]) {
    const h = z===-26 ? 23 : 17;
    deck.beam(0xd1d1ba,[107,10,z],[107,h+.18,z],.13);
    const fold = (t: number, y: number): P3 => [107+.26*Math.sin(t*1.4)*Math.cos(z*.5),h-t*.05-y,z+.5*t];
    for (let t=0; t<6; t++) deck.face(z%2 ? 0xb8502e : 0x2f4564,fold(t,0),fold(t,1.5),fold(t+1,1.5),fold(t+1,0));
  }
  for (const z of [-27,-17,-7,3,13]) deck.beam(steel,[107,11.4,z],[107,12.15,z],.055);
  deck.beam(steel,[107,12.15,-28],[107,12.15,15],.06);
  for (const y of [7.25,8.76]) deck.beam(trim,[101.23,y,-9.4],[101.23,y,-2.6],.09);
  for (const z of [-9.4,-2.6]) deck.beam(steel,[101.23,7.2,z],[101.23,8.8,z],.15);
  garageWalk(deck,brick,glass,glow,beams);
  const board = scoreboard(beams,deck,lamps,brick);
  // Two banks of three along each baseline, tied across the lamps and braced down to the roof.
  for (const i of [2,3,8,9]) {
    const rise = i === 9 ? 0 : 4.5;
    const mast = (j: number) => between(upper[i],upper[i+1],(j+i%2)/bays[i]);
    for (let j=0; j<3; j++) {
      const a = mast(j), [x,z] = a;
      beams.push(dye(box(3,.5,3,x,29.2+rise,z),steel));
      tower(deck,lamps,x,z,Math.atan2(-6-z,10-x),29.3,rise);
      if (!j) continue;
      const b = mast(j-1);
      deck.beam(steel,at(a,48.5+rise),at(b,48.5+rise),.32);
      deck.beam(steel,at(a,33.8+rise),at(b,44+rise),.064);
      deck.beam(steel,at(b,33.8+rise),at(a,44+rise),.064);
    }
  }
  // The kit supplies the round poles and boxes as triangle lists. Share the indexed steel batch.
  for (const b of beams) b.setIndex(Array.from({length:b.attributes.position.count},(_,i)=>i));
  const model = group(diamond(),painted(seats.geometry(),benches(),.39),made([deck.geometry(),...beams], 'paint'),
    made([brick.geometry()], 'brick'), made([glass.geometry()], 'glass'), made(hedges,'grass'),
    lights([lamps.geometry()],0xe6f5ff), lights([glow.geometry()],0xffc483),board);
  // The ground is centred between the foul poles. Keep the surveyed field in place.
  for (const m of model.children) m.position.set(-10,0,8);
  return model;
}

// The two in left field rise behind the board, clear of the score.
function tower(deck: Strips, lamps: Strips, x: number, z: number, aim: number, bottom: number, rise = 0) {
  const c = Math.cos(aim), s = Math.sin(aim);
  const p = (dx: number, y: number, dz: number): P3 => [x+c*dx-s*dz, y+rise, z+s*dx+c*dz];
  const width = (y: number) => 1.4 - y / 62;
  for (const side of [-1,1]) {
    for (const t of [-1,1]) deck.beam(steel,p(side*width(bottom),bottom,t*width(bottom)),p(side*.66,46,t*.66),.17);
    for (let y=bottom, i=0; y<44; y+=4.4,i++) {
      const w = width(y), v = width(y+4.4), t = i%2 ? -1 : 1;
      deck.beam(steel,p(-t*w,y,side*w),p(t*v,y+4.4,side*v),.073);
      deck.beam(steel,p(side*w,y,-t*w),p(side*v,y+4.4,t*v),.073);
    }
  }
  deck.face(steel,p(.64,41.5,-2.9),p(.64,52.5,-2.9),p(.64,52.5,2.9),p(.64,41.5,2.9));
  for (const h of [41.5,45,48.5,52.5]) deck.beam(steel,p(.35,h,-3),p(.35,h,3),.21);
  for (let i=-2; i<=2; i++) for (let j=0; j<9; j++) {
    const y = 42.25+j*1.18, u = i*1.12;
    lamps.face(0xfffae9,p(.74,y-.44,u-.43),p(.74,y+.44,u-.43),p(.74,y+.44,u+.43),p(.74,y-.44,u+.43));
  }
}

function scoreboard(beams: Parts, deck: Strips, lamps: Strips, brick: Strips) {
  const bx = 94, bz = -89, turn = -.8, u = Math.cos(turn), v = -Math.sin(turn);
  const p = (x: number, y: number, z: number): P3 => [bx+u*x-v*z,y,bz+v*x+u*z];
  const put = (g: THREE.BufferGeometry, colour: number) => beams.push(dye(g.rotateY(turn).translate(bx,0,bz),colour));
  put(box(56,16,2.4,0,21,0),green); put(box(57,.6,3,0,28.9,0),trim);
  for (let i=-4; i<=4; i++) for (const z of [0,-3]) deck.beam(steel,p(i*6.6,-1,z-.6),p(i*6.6,14,-.6),.32);
  for (const s of [-16,16]) tower(deck,lamps,bx+s*u+3*v,bz+s*v-3*u,Math.PI-.77,0);
  const arc = (x: number, h: number) => p(x,29+h+4.8*Math.cos(x*Math.PI/32),0);
  for (let i=-16; i<16; i+=2) {
    for (const h of [0,3.8]) deck.beam(steel,arc(i,h),arc(i+2,h),.2);
    deck.beam(steel,arc(i,0),arc(i+2,3.8),.11);
  }
  put(box(30,4.6,1.3,0,31,0),green);
  // Retain the drop to the seats under the board. Taper the terrace short of the sidewalk.
  const rear = (x: number, h: number) => p(x,h,-9.5+.15*x);
  brick.face(0x91543e,rear(-27,-2),rear(27,-2),rear(27,8),rear(-27,8));
  deck.beam(step,rear(-27,8),rear(27,8),.2);
  for (const y of [8.3,9.55]) deck.beam(green,rear(-26,y),rear(26,y),.09);
  for (const x of [-27,27]) brick.face(0x814832,rear(x,-2),p(x,-2,2),p(x,8,2),rear(x,8));
  deck.face(steel,rear(-27,8),rear(27,8),p(27,8,2),p(-27,8,2));
  for (let x=-26; x<=26; x+=6.5) {
    deck.beam(step,rear(x,-2),rear(x,8),.31);
    deck.beam(green,rear(x,8),rear(x,9.7),.14);
    deck.beam(steel,p(x,12,-1.35),p(x,29,-1.35),.22);
    if (x===26) break;
    deck.beam(steel,p(x,13,-1.4),p(x+6.5,28.8,-1.4),.12);
    deck.beam(steel,p(x+6.5,13,-1.4),p(x,28.8,-1.4),.12);
    for (let j=1; j<20; j++) deck.beam(green,rear(x+j*.325,8.3),rear(x+j*.325,9.55),.034);
    deck.beam(steel,p(x,12,-5),p(x,13.3,-5),.06);
  }
  for (const y of [12,12.7,13.3]) deck.beam(trim,p(-27,y,-5),p(27,y,-5),y===12 ? .22 : .05);
  deck.face(steel,p(-27,12,-5),p(27,12,-5),p(27,12,0),p(-27,12,0));
  const g = canvas(1536,384);
  g.fillStyle = '#081c28'; g.fillRect(0,0,1536,384);
  // Leave a margin behind the foul pole so all four base lights show from the stop.
  g.save(); g.translate(212,192); g.scale(.8,.8); g.rotate(Math.PI/4);
  g.strokeStyle = '#657f87'; g.lineWidth = 6; g.strokeRect(-55,-55,110,110);
  for (const [x,y] of [[-55,-55],[55,-55],[-55,55],[55,55]]) {
    g.fillStyle = x===55 && y<0 ? '#ffc44a' : '#82979a'; g.fillRect(x-19,y-19,38,38);
  }
  g.restore(); g.fillStyle = '#bb6b37'; g.fillRect(310,18,6,348);
  g.save(); g.translate(325,0); g.scale(.79,1);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const label = (text: string, x: number, y: number, size: number, colour: string) => {
    g.font = '700 '+size+'px Arial, sans-serif'; g.fillStyle = colour; g.fillText(text,x,y);
  };
  for (const [i,row] of ['1 2 3 4 5 6 7 8 9 R H E','0 0 1 0 0 2 0 0 – 3 7 1','2 0 0 0 1 0 0 1 – 4 8 0'].entries()) {
    const y = 68+121*i;
    label(['INNING','VISITORS','DETROIT'][i],218,y,i ? 72 : 62,i===2 ? '#ff9b56' : '#faf8df');
    row.split(' ').forEach((s,k) => label(s,477+89*k,y,83,i===0 || k>=9 ? '#ffbc4d' : '#f7f6db'));
  }
  g.fillStyle = '#cb6630'; g.fillRect(12,119,1512,6); g.fillRect(1233,12,5,360);
  g.restore(); g.fillStyle = '#02060947'; for(let y=1; y<384; y+=4) g.fillRect(0,y,1536,1);
  const title = canvas(1024,144); title.fillStyle = '#173d32'; title.fillRect(0,0,1024,144);
  title.fillStyle = '#fff6dd'; title.font = 'bold 108px Arial, sans-serif'; title.textAlign = 'center';
  title.fillText('COMERICA PARK',512,111,984);
  const sign = (pen: CanvasRenderingContext2D,w: number,h: number,y: number,z: number) => {
    const map = new THREE.CanvasTexture(pen.canvas); map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(w,h).translate(0,y,z).rotateY(turn).translate(bx,0,bz),new THREE.MeshBasicMaterial({map}));
  };
  return group(sign(g,54,14.5,21,1.24),sign(title,29.9,4.5,31,.7));
}

export default [
  {
    name: 'Comerica Park', lat: 42.3391866, lon: -83.0487568, look: 60,
    // Extend the level floor through centre field, short of the street corners behind the bleachers.
    frontage: { width: 0, noParking: 0, level: [0, 0, 95.5, 52] },
    stadium: { floor: [52, 73], outline: [
      [-108.6,-132.1],[4.8,-124.3],[4.7,-121.8],[11.9,-121.3],[12.1,-123.9],[80.6,-120.3],[90,-110.8],[87,-108],
      [99,-96],[102,-99],[108,-93],[108,-61],[102,-54],[102,-44],[108,-44],[108.6,104],[105,119],[97,127],
      [88,130],[48,131],[40,133.6],[31,131],[-22,131],[-25,120],[-31,114],[-40,111.5],[-50,114],[-57,121],[-59,132],
      [-108,132],[-108.6,20],[-104,19],[-106,6],[-105,-7],[-102,-21],[-108,-22],
    ] },
    body: [
      [[-102.28,-44.5],[-77,-44.5],[-77,-36.5],[-102.28,-36.5]],
      [[53.3,-71.1],[37,-72],[25,-60],[-22.4,-34.6],[-47.2,-10.8],[-50,-6],[-51,0],[-50,6],[-47.3,10.5],
        [-23.5,35.3],[8,58],[18,58],[32,72.4],[39,72.2],[43,88],[36.3,104.1],[32.6,106.1],[17,106.1],[-6,106.1],[-53,72.1],
        [-84.4,39.7],[-91.4,29.4],[-97.1,-1],[-90.7,-28],[-82.1,-41.4],[-51.4,-71.1],[9.6,-106.1],[35,-104.4],[39,-89],[59,-88]],
      [[53.3,-71.1],[74,-49.6],[94,-29],[94,-46],[84,-74],[84,-78],[104,-63],[106.7,-65.4],[74.9,-109.8],[64,-102],[66,-99],[59,-88]],
      [[91,-21],[91,25],[75,43.6],[68,45],[45.4,66.3],[56.5,78],[81,64],[89,57],[95,54],[98,25],[98,-21]],
    ],
    build: park,
    visit(o, _time, _night, _x, _z, world) {
      if (linked.has(world)) return false;
      linked.add(world);
      // Use the slab’s centre and axes. Leave riders on the sidewalk below.
      const c = Math.cos(o.rotation.y), s = -Math.sin(o.rotation.y);
      const { x, y, z } = o.localToWorld(new THREE.Vector3(walk.x-10,walk.top,walk.z+8));
      world.walkways.push((a,b,_ground,feet) => {
        const u = a-x, v = b-z;
        if (feet+1.3 > y && Math.abs(u*c+v*s) <= walk.halfX && Math.abs(v*c-u*s) <= walk.halfZ) return y;
      });
      return false;
    },
    move(o, _, night) {
      flood(o, night, 0xfff5de, .52, 60);
      shine(o, night, 4);
      for (const m of o.children) if (m instanceof THREE.Mesh && m.userData.power) m.material.emissiveIntensity = m.userData.power * night;
    },
  },
] satisfies Landmark[];
