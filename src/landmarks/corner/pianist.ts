import * as THREE from 'three';
import { hash, smooth, tint } from '../../shared/geo';
import { pedestrian, type Ride } from '../../scene/cyclist';
import type { Model, Site } from '.';
import { canvas, Detail, painted } from './detail';
import { Visitors } from './visitors';
import { prelude } from './prelude';
import { Under } from '../../scene/many';

const brass = 0xbe9451, ink = 0x1d1511, wood = 0x503126, teal = 0x305046, edge = 0x537163;
const top = 1.29, level = .806, player = .634, seat = .535;

function* upright(root: THREE.Group, floor: Site['ground']) {
  const b = new Detail(), metal = new Detail(), keys = new Detail();
  // His dolly is two planks held together with iron straps. Small castors under the
  // uprights have brass forks; three discoloured pedal spoons sit just above it.
  b.box(0x523427,0,-.058,-.29,1.47,.156,.607);
  for (const z of [-.469,-.146]) b.box(z<-.25?0x604330:0x805838,0,.032,z,1.49,.064,.32);
  for (const s of [-1,1]) {
    b.box(ink,s*.63,.071,-.311,.069,.014,.62);
    for (const z of [-.484,-.106]) {
      const x = s*.63;
      metal.tube(ink,[[x-.028,.124,z],[x+.028,.124,z],[x+.029,.124,z]],[.046,.046,0],12);
      for (const j of [-1,1]) metal.box(brass,x+j*.029,.145,z,.012,.054,.048);
    }
    b.box(teal,s*.644,.177,-.298,.122,.074,.54);
    b.tube(wood,[[s*.637,.21,-.074],[s*.637,.31,-.074],[s*.637,.54,-.074],[s*.637,.69,-.074]],[.05,.033,.047,.064],10);
    for (const y of [.233,.331,.536,.579,.658]) b.tube(edge,[[s*.637,y,-.074],[s*.637,y+.019,-.074]],[.054,.055],12);
  }
  b.box(teal,0,.693,-.448,1.362,1.08,.303);
  b.box(wood,0,.439,-.291,1.171,.392,.07);
  b.box(0x233933,0,.444,-.249,1.066,.307,.027);
  for (const y of [.265,.624]) b.box(edge,0,y,-.224,1.14,.025,.047);
  for (const x of [-.54,.54]) b.box(0x805837,x,.443,-.223,.026,.34,.047);
  b.box(ink,0,.212,-.253,.31,.116,.087);
  for (const x of [-.085,0,.085]) {
    metal.tube(brass,[[x,.201,-.21],[x,.17,-.052],[x,.164,.005],[x,.174,.018]],[.013,.011,.022,.005]);
  }
  b.box(wood,0,.709,-.119,1.4,.094,.373);
  b.box(ink,0,.761,-.08,1.32,.019,.269);
  for (const s of [-1,1]) {
    b.box(teal,s*.641,.793,-.133,.114,.119,.398);
    b.box(edge,s*.641,.845,-.133,.125,.022,.4);
    b.box(wood,s*.646,1.046,-.34,.091,.414,.238);
  }
  // Full, individually spaced key tops. The raised accidentals stop well short
  // of the ivory lip. Chips on the playing edge run through to the yellow wood.
  const step = .0235;
  for (let j=0;j<49;j++) {
    const x = (j-24)*step;
    keys.box(tint(0xffefd1,0xaa804d,hash(j,9)*.35),x,level-.021,-.075,step-.0013,.042,.244);
    keys.box(0xd5bb91,x,level-.004,.049,step-.0016,.008,.006);
    if (j%7!==2 && j%7!==6) {
      keys.box(0x211d1c,x+step*.5,level+.009,-.102,.0138,.023,.149);
      keys.box(0x352927,x+step*.5,level+.022,-.104,.012,.004,.143);
    }
    if (hash(82,j)<.23) keys.box(0x966b49,x+.004,level-.003,.052,.004,.005,.002);
  }
  b.box(0x8e3026,0,.814,-.188,1.17,.014,.006);
  b.box(teal,0,1.029,-.249,1.21,.39,.067);
  for (const y of [.87,1.166]) {
    b.box(wood,0,y,-.207,1.22,.036,.034);
    b.box(brass,0,y+.012,-.184,1.21,.004,.016);
  }
  b.box(wood,0,top-.037,-.355,1.432,.074,.369);
  b.box(ink,0,top-.019,-.546,1.321,.019,.122);
  for (let i=0;i<41;i++) {
    const x = i*.03-.6;
    metal.box(i%3?brass:wood,x,top-.004,-.535,.012,.026,.072);
    metal.box(0xc7ac87,x,top+.016,-.552,.017,.021,.02);
  }
  for (let j=0;j<165;j++) {
    const s = hash(j,79)>.5?1:-1, x = (hash(j,3)-.5)*1.28, y = .894+hash(j,4)*.244;
    const w = .007+.075*hash(j,11)**4, h = .0009+.002*hash(j,8);
    if (j%2) b.box(trim(),x,y,-.214,w,h,.003);
    else b.box(trim(),x,top+.001,-.21-hash(j,5)*.281,w,.002,h);
    function trim() { return hash(j,66)>.5 ? 0x9a7b4d : 0x302419; }
    if (j%5===0) b.box(trim(),s*.682,.35+hash(j,86)*.75,-.494,.003,h,w);
  }
  // Bench with a compressed cushion.
  for (const x of [-.222,.222]) for (const z of [player-.136,player+.136]) {
    const foot = floor(x*1.08,z);
    b.tube(wood,[[x*1.08,foot,z],[x,.42,z],[x,.487,z]],[.022,.032,.041]);
    metal.box(brass,x*1.08,foot+.024,z,.046,.041,.046);
  }
  b.box(wood,0,seat-.078,player,.545,.072,.353);
  b.box(0x291e1b,0,seat-.016,player,.566,.054,.379);
  b.box(0x725343,0,seat-.035,player,.57,.006,.38);
  yield;
  const side = .151, rise = .254;
  for (const [y,z,k] of [[top+.01,-.598,wood],[top-.009,-.578,teal]]) {
    b.quad(k,[-.706,y,z],[.706,y,z],[.706,y+rise,z+side],[-.706,y+rise,z+side]);
  }
  for (const sideX of [-.706,.706]) b.quad(wood,[sideX,top+.01,-.598],[sideX,top-.009,-.578],[sideX,top-.009+rise,-.578+side],[sideX,top+.01+rise,-.598+side]);
  b.box(wood,0,top+.26,-.438,1.418,.023,.038);
  const base = b.mesh();
  const shine = metal.mesh(new THREE.MeshStandardMaterial({ vertexColors:true,metalness:.57,roughness:.39 }));
  const keyboard = keys.mesh(new THREE.MeshStandardMaterial({ vertexColors:true,roughness:.41 }));
  const k = keyboard.material;
  const fingers = new THREE.Vector2();
  k.onBeforeCompile = (shader) => {
    shader.uniforms.uHands = { value:fingers };
    shader.vertexShader = 'uniform vec2 uHands;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 key = abs(position.x-uHands);
      transformed.y -= .008*step(min(key.x,key.y),.0118)*smoothstep(-.17,.035,position.z);`);
  };
  root.add(base,shine,keyboard);
  return { fingers, keyboard, shine };
}

function tips(root: THREE.Group) {
  const jar = new Detail(), cash = new Detail(), text = new Detail(), g = canvas(512,256);
  const x = .462, z = -.327, h = top+.012;
  // The rim folds back on itself, with ridges where a screw cap used to go.
  jar.tube(0xffffff,[0,.012,.032,.194,.215,.231,.254,.26,.251,.23].map((y) => [x,h+y,z]),[.073,.089,.091,.091,.085,.067,.066,.073,.059,.059],32);
  for (const y of [.238,.246]) jar.tube(0xffffff,[[x,h+y,z],[x,h+y+.004,z]],[.07,.07],32);
  for (let i=0;i<36;i++) {
    const a = hash(i,41)*Math.PI*2, u = x+.057*Math.sin(a), v = z+.057*Math.cos(a), y = h+.009+i*.0013;
    cash.tube(i%3?brass:0xc5b9a9,[[u,y,v],[u,y+.004,v],[u,y+.005,v]],[.014,.014,0],12);
  }
  for (let i=0;i<6;i++) {
    const a = i*1.36, u = x+Math.sin(a)*.044, v = z+Math.cos(a)*.044, y = h+.04+hash(i,8)*.076;
    const point = (k: number, t: number, lift = 0): [number,number,number] => [u+Math.cos(a)*k+Math.sin(a)*lift,y+t,v+Math.sin(a)*k-Math.cos(a)*lift];
    for (const side of [-1,1]) {
      cash.quad(i%2 ? 0x578369 : 0x96ac82,point(0,0),point(side*.031,.005),point(side*.031,.151,.019),point(0,.14,.009));
      for (const at of [.104,.118,.128]) cash.quad(0x244c3b,point(.003,at,.012),point(side*.024,at,.019),point(side*.024,at+.004,.019),point(.003,at+.004,.012));
    }
  }
  const glass = jar.mesh(new THREE.MeshStandardMaterial({ color:0xc5e3d9, transparent:true, opacity:.22, depthWrite:false, roughness:.093, side:THREE.DoubleSide }),false);
  glass.material.forceSinglePass = true;
  glass.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',`
    float rim = pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
    diffuseColor.a += .63*rim;
    outgoingLight += vec3(.33,.45,.43)*(.14+rim);
    #include <opaque_fragment>`); };
  g.fillStyle='#cdaf75'; g.fillRect(0,0,512,256);
  g.font='italic bold 86px cursive'; g.textAlign='center'; g.fillStyle='#312522';
  for (const [i,line] of ['THANK','YOU!'].entries()) {
    for (const [j,c] of [...line].entries()) {
      g.save(); g.translate(256+78*(j-(line.length-1)/2),102+i*100+hash(j,i)*9); g.rotate(hash(j,22)*.15-.09); g.fillText(c,0,0); g.restore();
    }
  }
  g.fillStyle='#ad4136'; g.fillRect(79,221,343,5);
  text.quad(creamCard,[.143,h,-.36],[.33,h,-.178],[.33,h+.143,-.209],[.143,h+.143,-.391]);
  const money = cash.mesh(new THREE.MeshStandardMaterial({ vertexColors:true,side:THREE.DoubleSide,roughness:.57 }));
  const card = text.mesh(painted(g,{side:THREE.DoubleSide,color:0xd0c1a7}));
  root.add(money,glass,card);
  return [money,glass,card];
}
const creamCard = 0xfff4db;

function* whiskers() {
  const hair = new Detail(), salt = (i: number) => tint(0x665f57,0xf2eddf,hash(i,84));
  // Tapered locks over the coat. Leave the forehead and eyes clear.
  for (let j=0;j<222;j++) {
    if (j % 48 === 0) yield;
    const a = (hash(j,9)-.5)*4.06, w = .0058*hash(j,83)+.0015;
    const bottom = 1.361+hash(j,29)*.17, wave = hash(j,481)*Math.PI*2;
    const points: [number,number,number][] = [];
    for (let i=0;i<=10;i++) {
      const t=i/10, angle = a+.09*Math.sin(t*7+wave)+.18*t;
      const r = .018+.098*Math.sin(Math.min(1,t*2.6)*Math.PI/2)+.011*Math.cos(t*15+wave)+.037*t*t;
      points.push([Math.sin(angle)*r,1.828-(1.828-bottom)*t,-.024+Math.cos(angle)*r+.096*t*t]);
    }
    hair.tube(salt(j),points,[.003,w,w,w,w,w,w,w*.91,w*.79,w*.48,.0003],4);
  }
  for (let j=0;j<68;j++) {
    const a = hash(j,2)*2-1, x = a*.079, v = -.146+.063*a*a;
    hair.tube(salt(j+37),[[x,1.606+.042*a*a,v+.021],[x*1.04,1.583,v-.001],
      [x*.91,1.545,v-.012],[x*.65+.024*(hash(j,12)-.5),1.463+.065*hash(j),v-.018]], [.006,.009,.007,.0004],5);
  }
  for (const s of [-1,1]) for (let i=0;i<12;i++) {
    const y = 1.628-hash(i,34)*.013;
    hair.tube(salt(i*13),[[0,y,-.134],[s*.026,y-.004,-.149],[s*.052,y-.029,-.13]],[.004,.005,.002],5);
    hair.tube(salt(i*9),[[s*.014,1.704,-.126],[s*.041,1.71,-.13],[s*.069,1.7,-.099]],[.004,.006,.001],4);
  }
  const fibre = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.62 });
  fibre.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= .69+.22*sin(vColor.g*14.);
      totalEmissiveRadiance = diffuseColor.rgb*.081;`);
  };
  return hair.mesh(fibre);
}

function layers() {
  const scarf = new Detail();
  for (let i=0;i<8;i++) {
    const points: [number,number,number][] = [];
    for (let j=0;j<=24;j++) {
      const a = j*Math.PI/12;
      points.push([.132*Math.cos(a),1.457+.012*i+.05*Math.sin(a)+.011*Math.cos(2*a+i*.12),.015+.127*Math.sin(a)]);
    }
    scarf.tube(i===2||i===5?0xbb783f:0x892f24,points,points.map(()=>.016),6);
  }
  for (let i=0;i<7;i++) {
    const x = -.093+i*.015;
    scarf.tube(i%3===0?0xb37044:0x842c28,[[x,1.49,-.071],[x+.032,1.407,-.14],[x+.081,1.25,-.154],[x+.063,1.175,-.143]],[.013,.014,.012,.008],6);
  }
  for (let j=0;j<4;j++) scarf.box(brass,.04,1.1+j*.081,-.156,.018,.018,.007);
  return scarf.mesh();
}

async function musician(root: THREE.Group, fingers: THREE.Vector2, hair: THREE.Mesh, collar: THREE.Mesh) {
  const { figure, map } = await pedestrian();
  const mesh = figure.mesh, g = mesh.geometry, ids = g.index!, part = g.attributes.part, keep = [];
  for (let j=0;j<ids.count;j+=3) {
    const k = part.getX(ids.getX(j));
    if (k<6 || k===13) keep.push(ids.getX(j),ids.getX(j+1),ids.getX(j+2));
  }
  g.setIndex(keep);
  const coat = new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,roughness:.81});
  coat.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float part; varying vec4 vFabric;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFabric = vec4(position,part);');
    s.fragmentShader = 'varying vec4 vFabric;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec4 texel = texture2D(map,vMapUv); float piece = floor(vFabric.w+.5);
      vec3 p = vFabric.xyz, c = texel.rgb;
      float l = dot(c,vec3(.3,.59,.11)), thread = sin(890.*p.y+sin(p.x*201.));
      if (piece==1.) c = vec3(.092,.105,.077)*clamp(l*29.,.08,2.95)*(.97+.055*thread);
      if (piece==2.) c = vec3(.053,.045,.039)*clamp(l*27.,.12,3.);
      if (piece==0.) c=mix(c,vec3(l)*vec3(.64,.49,.38),.87);
      if (piece==3.) {
        float lines = sin(1317.*p.y+sin(320.*p.x)+sin(243.*p.z));
        c = mix(c,vec3(l),.29)*vec3(1.,.91,.83)*(.95+.09*lines);
        if (p.y>1.714 && l<.12) c=vec3(.32,.31,.27)*(.85+.23*lines);
        totalEmissiveRadiance = c*.16;
      }
      if (piece==4.) { if (texel.a < .44) discard; c=vec3(.65,.62,.57)*(.56+.92*sqrt(l)); }
      if (piece==5.) c = abs(p.x)>.628 ? vec3(.41,.213,.13) : vec3(.054,.039,.029)*(.84+.15*thread);
      diffuseColor = vec4(c,1.);
    `);
  };
  (mesh.material as THREE.Material).dispose(); mesh.material = coat;
  coat.addEventListener('dispose',()=>mesh.skeleton.dispose());
  if (!root.parent?.parent?.parent) { coat.dispose(); g.dispose(); return; }
  hair.matrixAutoUpdate = collar.matrixAutoUpdate = false;
  root.add(mesh,hair,collar);
  const sole = (s: number) => s===1 ? new THREE.Vector3(.09,.188,.031) : new THREE.Vector3(-.166,-.008,.203);
  const stance: Ride = { side:1,v:0,bars:0,phase:0,stand:0,tuck:0,foot:0,brake:0,push:0,lean:0,bend:0,lookYaw:0,lookPitch:0,give:0,slip:0,lift:0,shake:0,time:0 };
  const still = new THREE.Quaternion(), hips = new THREE.Vector3(), swing = new THREE.Matrix4(), pivot = new THREE.Matrix4().makeTranslation(0,-1.585,0);
  return (time: number, near: boolean) => {
    mesh.visible = hair.visible = collar.visible = near;
    if (!near) return;
    const sway = Math.sin(time*1.64), up = smooth(.91,.997,Math.sin(.377*time+.5)), side = Math.sin(time*.81);
    hips.set(.017*side,seat+.084,player);
    stance.time = time; stance.lean = sway*.056; stance.bend = side*.16;
    stance.lookPitch = -.24+.39*up+.033*Math.cos(time*3.1);
    stance.lookYaw = .13*side+.69*up;
    const touch = (s: number) => .5+.5*Math.sin(time*9.14+s*1.5+Math.sin(time*.89));
    figure.pose(stance,still,(s) => {
      const x = s*(.194+.096*Math.sin(time*(s>0?1.31:.71)))+.059*side;
      const contact = new THREE.Vector3(x,level+.014+.018*touch(s),.031+.022*Math.cos(time*1.17+s));
      fingers.setComponent(s===1?1:0,Math.round(x/.0235)*.0235);
      return { at:contact, along:new THREE.Vector3(s,0,0) };
    },sole,still,{
      hips, bow:.252+.042*sway-.08*up, side:sway*.018, shrug:.009*sway, stand:1,
      leg: (s) => ({ thigh:0, shin:0, out:0, toes:0, to:sole(s), flat:s===1 ? .12 : 0 }),
      curl: (s,i) => i===0 ? .065 : .136+.104*Math.cos(i*1.37+time*9.14+s)
    });
    figure.settle();
    hair.matrix.copy(figure.head).multiply(swing.makeRotationZ(.027*Math.sin(time*1.64-.41)).setPosition(0,1.585,0)).multiply(pivot);
    collar.matrix.copy(figure.back); hair.matrixWorldNeedsUpdate = collar.matrixWorldNeedsUpdate = true;
  };
}

export function* pianist(site: Site): Model {
  const root = new THREE.Group(), { ground } = site;
  const base = ground(0,.16), instrument = new THREE.Group();
  instrument.position.y = base; root.add(instrument);
  const { fingers, shine, keyboard } = yield* upright(instrument,(x,z)=>ground(x,z)-base);
  yield;
  const jar = tips(instrument);
  let play: Awaited<ReturnType<typeof musician>>;
  yield;
  const hair = yield* whiskers();
  yield;
  const music = prelude(site.sound);
  keyboard.geometry.addEventListener('dispose',music.stop);
  // They stand where nobody looks over their shoulders at him.
  const visitors = new Visitors(site,[
    [-1.28,.68,1.09,['folded','standL','clasp']],[-.73,1.37,.74,['hip','standR']],[-1.72,1.55,.92,['snap','standL','snap']],
    [-2.12,.42,1.45,['drink']],[-2.3,1.12,1.0,['pockets','standR'],true]
  ],70), under = new Under(2);
  under.mesh.userData.shared = true; root.add(under.mesh);
  musician(instrument,fingers,hair,layers()).then((tick)=>{ play=tick; }).catch((e)=>console.warn('Pianist',e));
  const move = (t: number, _: number, x: number, z: number) => {
    const d = Math.hypot(x,z), near = d<38;
    music.play(t,d);
    keyboard.visible = shine.visible = near;
    for (const m of jar) m.visible = near;
    play?.(t,near);
    visitors.solid(); under.n = 0;
    for (const u of [-.47,0,.47]) site.solid(u,-.28,.38);
    // Keep passers-by out of the leg room between his stool and the keys.
    site.solid(0,.19,.64);
    site.solid(0,player,.41);
    if (near) {
      under.put(1.72,1.04,.71,0,base,-.291,0);
      under.put(.77,.69,.51,0,base,player,0);
    }
    under.done();
  };
  return { object: root, move };
}
