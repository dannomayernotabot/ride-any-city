import * as THREE from 'three';
import { hash, tint } from '../../shared/geo';
import type { Model, Site } from '.';
import { canvas, Detail, painted } from './detail';
import { Visitors } from './visitors';

const colours = [0xff7ba6,0xea4168,0xf3b4c0,0xb93653,0xf09591,0xe65683,0x901e55,0xe95835,0xe9e0c9,0xdadac4,0x65c3aa,0x71adbd,0x3678ba,0xedb927,0x865290];

// Eight triangles each. One draw carries twelve different pressed rims,
// off-centre crowns and pinched ends, repeated with different scales and rotations.
function pieces(count: number) {
  const g = new THREE.BufferGeometry(), p = [], n = [], index = [], uv = [];
  for (let j = 0; j < 8; j++) {
    const a = j*Math.PI/4, x = Math.cos(a), y = Math.sin(a);
    p.push(x,y,0); n.push(x,y,-.29); uv.push(x,y);
    index.push(8,(j+1)%8,j);
  }
  p.push(0,0,-1); n.push(0,0,-1); uv.push(0,0);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n,3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2)); g.setIndex(index);
  const mat = new THREE.MeshStandardMaterial({ roughness: .32, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vWad;\n'+s.vertexShader.replace('#include <begin_vertex>', `
      float shape = mod(float(gl_InstanceID),12.), angle = float(gl_VertexID)*.785398;
      vec3 transformed = position;
      float petal = sin(angle*(2.+mod(shape,3.))+shape);
      transformed.xy *= 1.+.14*petal+.091*sin(shape*13.+angle*3.);
      transformed.x += .14*sin(shape*2.)*position.y*position.y;
      transformed.y += min(0.,position.y)*step(8.,shape)*.68;
      transformed.z -= (.12+.12*petal)*(1.+position.z);
      transformed.xy += position.z*vec2(.24*cos(shape*5.),.15*sin(shape));
      vWad = vec3(uv,shape);`);
    s.fragmentShader = 'varying vec3 vWad;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>', `
      float r = length(vWad.xy), rim = smoothstep(.55,1.,r);
      float hollow = 1.-smoothstep(.07,.39,length(vWad.xy-vec2(.19,.07)));
      float dip = hollow*step(vWad.z,5.)*.006;
      vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
      vec3 a = cross(dy,normal), b = cross(normal,dx);
      float det = dot(dx,a);
      normal = normalize(normal*max(abs(det),1.e-9)+sign(det)*(a*dFdx(dip)+b*dFdy(dip)));
      diffuseColor.rgb *= (1.-.38*rim-.24*hollow);
      // A broad reflection of the alley opening, even on the side out of the sun.
      vec3 reflection = reflect(-normalize(vViewPosition),normal);
      float gloss = smoothstep(.83,1.,dot(reflection,vec3(.25,.78,.57)));
      totalEmissiveRadiance += diffuseColor.rgb*(.067+rim*.091) + vec3(.14,.16,.19)*gloss*gloss;
    `);
  };
  const m = new THREE.InstancedMesh(g,mat,count);
  m.receiveShadow = true;
  return m;
}

const word = [
  '111 111 010 111 111 100 111',
  '100 100 101 010 010 100 100',
  '111 111 111 010 010 100 111',
  '001 100 101 010 010 100 100',
  '111 111 101 010 010 111 111',
];

export function* gum(site: Site): Model {
  const root = new THREE.Group(), { ground } = site, b = new Detail(), strips = new Detail(), picture = canvas(1536,768);
  let seed = 90210, count = 0;
  const rand = () => hash(seed++), field = pieces(16000), rgb = new THREE.Color(), m = new THREE.Matrix4();
  // Bake the same deposits onto strips which follow the slope. The old dark layers
  // stay visible in the gaps between the fresh pieces, even at arm's length.
  const grade = [false,true].map((back) => Array.from({ length: 145 },(_,i) => ground(20+i*.1,back ? -5.05 : -.25)));
  const base = (x: number, back: boolean) => {
    const a = grade[+back], u = (x-20)*10, i = Math.floor(u);
    return i<0 || i>=a.length-1 ? ground(x,back ? -5.05 : -.25) : a[i]+(a[i+1]-a[i])*(u-i);
  };
  const here = (x: number, back: boolean) => back ? -5.36 : Math.abs(x-32.92) < .089 ? -.002 : .174;
  function stick(x: number, h: number, w: number, l: number, depth: number, k: number, back = false, raised = 0) {
    const y = base(x,back)+h, z = here(x,back), sign = back ? -1 : 1, a = (rand()-.5)*2.5;
    const c = Math.cos(a), s = Math.sin(a);
    m.set(w*c*sign, -l*s, 0, x, w*s*sign, l*c, 0, y, 0,0,depth*sign,z-sign*raised, 0,0,0,1);
    field.setMatrixAt(count,m); field.setColorAt(count++,rgb.setHex(k));
    if (x > 32.95) return;
    const scale = 122, u = (x-20.8)*scale, v = (back ? 758 : 380)-h*99;
    picture.fillStyle = '#3a1722';
    picture.beginPath(); picture.ellipse(u,v+1,w*157,l*128,-a,0,Math.PI*2); picture.fill();
    picture.fillStyle = '#'+rgb.getHexString();
    picture.beginPath(); picture.ellipse(u,v,w*145,l*118,-a,0,Math.PI*2); picture.fill();
  }
  for (const back of [false,true]) {
    const z = back ? -5.37 : .185;
    for (let i=0;i<50;i++) {
      const x = 20.8+i*.252, r = x+.252, h = base(x,back), y = base(r,back), v = (back ? 10 : 388)/768;
      strips.quad(0xffffff,[x,h,z],[r,y,z],[r,y+3.82,z],[x,h+3.82,z],i/50,v,(i+1)/50,v+3.82*99/768);
    }
  }
  yield;
  // Old faded, flattened deposits on the sill and the brick on the other side.
  for (let i=0;i<5200;i++) {
    const x = rand()*1470, y = 424+rand()*296+12*Math.sin(.013*x);
    picture.fillStyle = '#'+rgb.setHex(tint(colours[i%colours.length],0x5b3733,.47)).getHexString();
    picture.beginPath(); picture.ellipse(x,y,5+rand()*5,4+rand()*5,rand()*3,0,Math.PI*2); picture.fill();
    if (!(i%180)) yield;
  }
  for (let j=0;j<14750;j++) {
    const back = j%4 === 0, x = 21.07+rand()*(back ? 11.97 : 11.84);
    const h = j%3 ? .25+(3.12+.13*Math.sin(x*3)+.16*Math.sin(x*7))*rand() : 1.65+(rand()+rand()-1)*1.48;
    const size = .019+rand()*.032, deep = j%12<6 ? .014 : .038;
    const k = tint(colours[Math.floor(rand()*colours.length)],0x756457,h<.78 ? .37+rand()*.49 : .34*rand());
    stick(x,h,size,size*(.64+rand()*.59),deep*(.53+rand()),k,back,j%5 ? 0 : .024);
    if (!(j%100)) yield;
  }
  // Little loose strings. A loop slumps between two wads, or trails off in a bead.
  for (let j=0;j<106;j++) {
    const x = 21.4+rand()*10.96, h = .9+rand()*2.29, y = base(x,false)+h, k = colours[Math.floor(rand()*colours.length)];
    const dx = j%3 ? .29*(rand()-.5) : rand()*.48, dy = j%3 ? -.09-.47*rand() : -.1*rand(), sag = j%3 ? .03 : .27*rand();
    b.tube(k,Array.from({length:6},(_,i) => {
      const t = i/5;
      return [x+dx*t,y+dy*t-4*t*(1-t)*sag,.119-.035*Math.sin(t*Math.PI)];
    }),[.017,.007,.004,.003,.006,.013],4);
    stick(x,h,.031,.029,.041,k,false,.029);
    stick(x+dx,h+dy+base(x,false)-base(x+dx,false),.024,.028,.04,k,false,.03);
  }
  yield;
  for (const mid of [22.5,26.75,31.65]) for (let j=0;j<44;j++) {
    const t = j*Math.PI/22, x = mid-.343*Math.sin(t)**3;
    const h = 1.98+.022*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t));
    stick(x,h,.042,.039,.036,mid===26.75 ? 0xff254c : 0xffefcf,false,.064);
  }
  for (const [j,row] of word.entries()) for (let i=0;i<row.length;i++) if (row[i]==='1') {
    const x = 30.38-i*.07;
    stick(x,2.1-j*.083,.044,.045,.041,0xfff3ce,false,.084);
  }
  for (let j=0;j<41;j++) {
    const x = 21.36+rand()*11.3, y = base(x,false)+.71+rand()*1.83;
    if (Math.abs(x-26.75)<.5 || (x>28.45 && x<30.5)) continue;
    if (j%3) b.tube(j%2 ? 0xd8ae6b : 0xc8bfac,[[x,y,.115],[x,y,.103],[x,y,.102]],[.018,.018,0],9);
    else {
      const paper = j%2 ? 0xe7cb92 : 0xf4e9d6;
      b.quad(paper,[x,y,.094],[x-.101,y+.013,.083],[x-.094,y+.081,.112],[x+.009,y+.06,.11]);
      for (let i=0;i<3;i++) b.box(0x635448,x-.045,y+.026+i*.012,.083+i*.004,.054,.003,.004);
    }
  }
  // The theatre door jambs, iron downpipe, and the return around the corner.
  for (let i=0;i<440;i++) {
    const h = .45+rand()*2.5, x = [21.03,32.92,33,35.04][i%4]+.13*(rand()-.5);
    const onPipe = Math.abs(x-32.92)<.089;
    stick(x,h,.032,.046,.04,colours[i%colours.length],false,onPipe ? .005 : .195);
    if (!(i%100)) yield;
  }
  // Turn the corner under the covered end of the alley.
  for (let i=0;i<200;i++) {
    const z = .22+rand()*.57, h = .5+rand()*2.45;
    m.makeRotationY(Math.PI/2).scale(new THREE.Vector3(.041,.038,.039)).setPosition(16.39,ground(16.26,z)+h,z);
    field.setMatrixAt(count,m); field.setColorAt(count++,rgb.setHex(colours[i%colours.length]));
  }
  field.count = count;
  // Include the return at the alley mouth without scanning all the pieces again.
  field.boundingSphere = new THREE.Sphere(new THREE.Vector3(27,base(27,false)+1.7,-2),14);
  yield;
  const mat = painted(picture,{ side: THREE.DoubleSide, roughness: .53 });
  mat.emissiveMap = mat.map; mat.emissive.setScalar(.036);
  const baked = strips.mesh(mat,false);
  const visitors = new Visitors(site,root,2);
  const ax = 23.68, az = -3.58, angle = Math.PI-.19, y = ground(ax,az)+.098;
  const phoneX = ax+.401*Math.sin(angle), phoneZ = az-.401*Math.cos(angle);
  b.box(0x191519,phoneX,y+1.612,phoneZ,.158,.083,.014);
  b.box(0x96b3c4,phoneX,y+1.612,phoneZ-.009,.139,.071,.003);
  const strings = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, side: THREE.DoubleSide }),false);
  root.add(field,baked,strings);
  const move = (t: number, _: number, x: number, z: number) => {
    const d = Math.hypot(x-27,z+2);
    field.visible = d<23; strings.visible = d<30;
    visitors.begin();
    if (d<30) {
      visitors.put(11,122,0,ax,y,az,angle,1,0,0,0,2);
      visitors.put(2,323,0,24.22,ground(24.22,-.68)+.11,-.68,-.19+.078*Math.sin(t),.98,.01*Math.cos(t*1.27));
    }
    visitors.end();
  };
  return { object: root, move };
}
