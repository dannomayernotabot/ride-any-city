import * as THREE from 'three';
import { hash, smooth, tint } from '../../shared/geo';
import { pedestrian, type Ride } from '../../scene/cyclist';
import type { Model, Site } from '.';
import { canvas, Detail, painted } from './detail';
import { Visitors } from './visitors';
import { bar, prelude } from './prelude';
import { Under } from '../../scene/many';

const brass = 0xbe9451, ink = 0x1d1511, wood = 0x503126, teal = 0x305046, edge = 0x537163;
const top = 1.105, level = .806, player = .634, seat = .535;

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
  // Open the case above the action. The strings are visible from Pine Street.
  b.box(teal,0,.474,-.448,1.362,.642,.303);
  for (const y of [.21,.75]) b.box(edge,0,y,-.608,1.36,.037,.025);
  for (const x of [-.62,-.32,.32,.62]) b.box(wood,x,.48,-.612,.028,.52,.028);
  b.box(wood,0,.439,-.291,1.171,.392,.07);
  b.box(0x233933,0,.444,-.249,1.066,.307,.027);
  for (const y of [.265,.624]) b.box(edge,0,y,-.224,1.14,.025,.047);
  for (const x of [-.54,.54]) b.box(0x805837,x,.443,-.223,.026,.34,.047);
  b.box(ink,0,.212,-.253,.31,.116,.087);
  const pedal = new Detail();
  for (const x of [-.085,0,.085]) {
    (x>0?pedal:metal).tube(brass,[[x,.201,-.21],[x,.17,-.052],[x,.164,.005],[x,.174,.018]],[.013,.011,.022,.005]);
  }
  b.box(wood,0,.709,-.119,1.4,.094,.373);
  b.box(ink,0,.761,-.08,1.32,.019,.269);
  for (const s of [-1,1]) {
    b.box(teal,s*.641,.765,-.133,.114,.065,.398);
    b.box(edge,s*.641,.795,-.133,.125,.014,.4);
    b.box(wood,s*.662,.928,-.452,.051,.286,.292);
  }
  // Full, individually spaced key tops. The raised accidentals stop well short
  // of the ivory lip. Chips on the playing edge run through to the yellow wood.
  const step = .0235, pitch: number[] = [];
  let note = 24;
  for (let j=0;j<49;j++) {
    const x = (j-24)*step;
    keys.box(tint(0xffefd1,0xaa804d,hash(j,9)*.35),x,level-.021,-.075,step-.0013,.042,.244);
    keys.box(0xd5bb91,x,level-.004,.049,step-.0016,.008,.006);
    if (hash(82,j)<.23) keys.box(0x966b49,x+.004,level-.003,.052,.004,.005,.002);
    while (pitch.length<keys.vertices) pitch.push(note);
    note++;
    if (j%7!==2 && j%7!==6) {
      keys.box(0x211d1c,x+step*.5,level+.009,-.102,.0138,.023,.149);
      keys.box(0x352927,x+step*.5,level+.022,-.104,.012,.004,.143);
      while (pitch.length<keys.vertices) pitch.push(note);
      note++;
    }
  }
  b.box(0x8e3026,0,.814,-.188,1.17,.014,.006);
  b.box(wood,0,.78,-.235,1.22,.041,.101);
  b.box(brass,0,top-.036,-.194,1.36,.007,.016);
  // Leave the middle uncovered. From uphill the far edge would hide both wrists.
  b.box(wood,0,top-.017,-.239,1.432,.034,.092);
  for (const s of [-1,1]) b.box(wood,s*.535,top-.017,-.442,.362,.034,.314);
  b.box(ink,0,top-.019,-.296,1.321,.019,.024);
  for (let i=0;i<41;i++) {
    const x = i*.03-.6;
    metal.box(brass,x,.934,-.292,.002,.306,.002);
    metal.box(i%3?brass:wood,x,top-.004,-.257,.012,.026,.05);
    metal.box(0xc7ac87,x,top+.016,-.258,.017,.021,.02);
  }
  for (let j=0;j<165;j++) {
    const s = hash(j,79)>.5?1:-1, x = (hash(j,3)-.5)*1.28, y = .244+hash(j,4)*.46;
    const w = .007+.075*hash(j,11)**4, h = .0009+.002*hash(j,8);
    if (j%2) b.box(trim(),x,y,-.601,w,h,.003);
    else b.box(trim(),x,top+.001,-.21-hash(j,5)*.062,w,.002,h);
    function trim() { return hash(j,66)>.5 ? 0x9a7b4d : 0x302419; }
    if (j%5===0) b.box(trim(),s*.682,.35+hash(j,86)*.43,-.494,.003,h,w);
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
  for (const s of [-1,1]) b.box(edge,s*.535,top+.009,-.577,.362,.023,.038);
  const base = b.mesh();
  const shine = metal.mesh(new THREE.MeshStandardMaterial({ vertexColors:true,metalness:.57,roughness:.39 }));
  const keyboard = keys.mesh(new THREE.MeshStandardMaterial({ vertexColors:true,roughness:.41 }));
  keyboard.geometry.setAttribute('pitch',new THREE.Float32BufferAttribute(pitch,1));
  const k = keyboard.material;
  const fingers = new THREE.Vector2();
  k.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      totalEmissiveRadiance *= diffuseColor.rgb;`);
    shader.uniforms.uHands = { value:fingers };
    shader.vertexShader = 'attribute float pitch; uniform vec2 uHands;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 key = abs(pitch-uHands);
      transformed.y -= .008*step(min(key.x,key.y),.1)*smoothstep(-.17,.035,position.z);`);
  };
  const damper = pedal.mesh(shine.material);
  root.add(base,shine,keyboard,damper);
  return { fingers, keyboard, shine, damper, base };
}

function tips(root: THREE.Group) {
  const jar = new Detail(), cash = new Detail(), text = new Detail(), g = canvas(512,256);
  const x = .462, z = -.345, h = top+.002;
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
  for (const s of [-1,1]) {
    const x = .691*s;
    text.quad(creamCard,[x,.855,-.45+.14*s],[x,.855,-.45-.14*s],[x,1.01,-.45-.14*s],[x,1.01,-.45+.14*s]);
  }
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
    const a = (hash(j,9)-.5)*3.04, w = .0058*hash(j,83)+.0015;
    const bottom = 1.361+hash(j,29)*.17, wave = hash(j,481)*Math.PI*2;
    const points: [number,number,number][] = [];
    for (let i=0;i<=10;i++) {
      const t=i/10, angle = a+.09*Math.sin(t*7+wave)+.065*t;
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
        totalEmissiveRadiance = c*.34;
      }
      if (piece==4.) { if (texel.a < .44) discard; c=vec3(.65,.62,.57)*(.56+.92*sqrt(l)); }
      if (piece==5.) { c = vec3(.52,.274,.164)*(.78+.32*l); totalEmissiveRadiance = c*.35; }
      diffuseColor = vec4(c,1.);
    `);
  };
  (mesh.material as THREE.Material).dispose(); mesh.material = coat;
  coat.addEventListener('dispose',()=>mesh.skeleton.dispose());
  if (!root.parent?.parent?.parent) { coat.dispose(); g.dispose(); return; }
  hair.matrixAutoUpdate = collar.matrixAutoUpdate = false;
  root.add(mesh,hair,collar);
  const foot = new THREE.Vector3(.09,.188,.021), left = new THREE.Vector3(-.166,-.008,.203);
  const sole = (s: number) => s===1 ? foot : left;
  const stance: Ride = { side:1,v:0,bars:0,phase:0,stand:0,tuck:0,foot:0,brake:0,push:0,lean:0,bend:0,lookYaw:0,lookPitch:0,give:0,slip:0,lift:0,shake:0,time:0 };
  const still = new THREE.Quaternion(), hips = new THREE.Vector3(), swing = new THREE.Matrix4(), pivot = new THREE.Matrix4().makeTranslation(0,-1.585,0);
  return (time: number, near: boolean, n: number, x: number, pedal: number) => {
    mesh.visible = hair.visible = collar.visible = near;
    if (!near) return;
    const swingBeat = n*Math.PI/8, sway = Math.sin(swingBeat+.34*Math.sin(time*.83)), side = Math.sin(time*.81);
    const up = smooth(.58,.99,Math.sin(.61*time+.5)), glance = Math.tanh(x*1.2);
    hips.set(.023*side,seat+.084,player);
    stance.time = time; stance.lean = sway*.11; stance.bend = side*.26+glance*.82;
    stance.lookPitch = -.12+.31*up+.071*Math.cos(swingBeat*2-.45);
    stance.lookYaw = .12*side+(.84+.32*up)*glance;
    foot.y = .19-.024*pedal;
    const beat = Math.floor(n)%8, notes = bar(n), next = bar(n+16), lift = Math.sin(Math.PI*(n%1))**2;
    figure.pose(stance,still,(s) => {
      const active = s<0 ? beat<2 : beat>=2;
      const key = notes[s<0 ? Math.min(1,beat) : 2+Math.max(0,beat-2)%3];
      fingers.setComponent(s===1?1:0,active && lift<.78 ? key : 0);
      const hand = (chord: number[]) => s<0 ? (chord[0]+chord[1])/2 : chord[3];
      const reach = hand(notes)+(hand(next)-hand(notes))*smooth(s<0?13:15,16,n%16);
      const aim = (reach-65)*.0137+s*.016;
      const contact = new THREE.Vector3(aim,level+.006+(active ? .026*lift : .015),.052+.016*Math.cos(time*1.17+s));
      return { at:contact, along:new THREE.Vector3(s,0,0) };
    },sole,still,{
      hips, bow:.254+.079*sway-.07*up, side:side*.072, shrug:.042*Math.cos(swingBeat), stand:1,
      leg: (s) => ({ thigh:0, shin:0, out:0, toes:0, to:sole(s), flat:s===1 ? .06+.12*pedal : 0 }),
      curl: (s,i) => i===0 ? .065 : .15+.13*Math.cos(i*1.37+n*Math.PI+s)
    });
    figure.settle();
    hair.matrix.copy(figure.head).multiply(swing.makeRotationZ(.052*Math.sin(swingBeat-.62)).setPosition(0,1.585,0)).multiply(pivot);
    collar.matrix.copy(figure.back); hair.matrixWorldNeedsUpdate = collar.matrixWorldNeedsUpdate = true;
  };
}

// The listener above the piano cups a folded bill, then lets it fall through the rim.
class Audience extends Visitors {
  private money: THREE.Mesh;
  constructor(site: Site, root: THREE.Group, private base: number) {
    super(site,[
      [.75,-1.0,-2.83,['standR']],[-1.23,-1.21,2.47,['folded','standL','clasp']],
      [-1.55,-.54,2.17,['hip','standR']], [1.62,-1.32,-2.41,['snap','standL','snap']],
      [2.14,-.76,-2.08,['drink']],[2.47,-.14,-1.82,['pockets','standR'],true]
    ]);
    const bill = new Detail();
    bill.box(0xa8bd8a,0,0,0,.058,.093,.009);
    bill.box(0x436646,0,.013,0,.046,.019,.011);
    this.money = bill.mesh();
    this.money.visible = false; root.add(this.money);
  }
  protected live(dt: number) {
    // Leave a little space around the player, even when passers-by stop by a bike.
    const p = this.site.at();
    for (const f of this.walkers.all) {
      if (!f.on || Math.abs(f.x-p.x)>4 || Math.abs(f.z-p.z)>4) continue;
      const x = f.x-p.x, z = f.z-p.z, r = Math.hypot(x,z);
      if (f.job==='stand' || f.job==='talk') {
        if (r<2.8) {
          const step = Math.min(dt,2.8-r)/(r||1);
          f.x += step*x; f.z += step*z;
        }
      } else {
        const c = Math.cos(f.yaw), s = Math.sin(f.yaw), across = (x*c+z*s)*f.dir;
        // Step aside before entering the circle and keep walking past it.
        if (Math.abs(f.aside)<.05 && r<3.8 && Math.abs(across)<2.55 && (r<2.55 || x*s-z*c<0))
          f.aside = (across<0 ? -2.55 : 2.55)-across;
      }
    }

    const g = this.all[0], t = (this.time+15)%18;
    if (!g || g.x!==.75) return;
    g.dress.size = (this.base+top+.45-g.y)/1.49;
    g.rest = t<2.2 ? 'catch' : 'standR';
    if (t<2.2) {
      g.aim = 0; g.until = 1;
      g.act.to('catch',t/2.2);
    }
    const bill = this.money;
    bill.visible = t>.32 && t<1.16;
    if (!bill.visible) return;
    const lift = smooth(.32,.79,t), drop = Math.max(0,t-.88);
    const high = this.base+top+.45;
    bill.position.set(.462+.14*(1-lift),high-(high-g.y-1.27*g.dress.size)*(1-lift)-4.9*drop*drop,-.345-.19*(1-lift));
    bill.rotation.set(.55*(1-lift),.7+drop*3,.24-lift*.31);
  }
}

export function* pianist(site: Site): Model {
  const root = new THREE.Group(), { ground } = site;
  const base = ground(0,.16), instrument = new THREE.Group();
  instrument.position.y = base; root.add(instrument);
  const { fingers, shine, keyboard, damper, base:casework } = yield* upright(instrument,(x,z)=>ground(x,z)-base);
  yield;
  const jar = tips(instrument);
  let play: Awaited<ReturnType<typeof musician>>;
  yield;
  const hair = yield* whiskers();
  yield;
  const music = prelude(site.sound);
  keyboard.geometry.addEventListener('dispose',music.stop);
  const visitors = new Audience(site,root,base), under = new Under(2);
  under.mesh.userData.shared = true; root.add(under.mesh);
  musician(instrument,fingers,hair,layers()).then((tick)=>{ play=tick; }).catch((e)=>console.warn('Pianist',e));
  const move = (t: number, night: number, x: number, z: number) => {
    const d = Math.hypot(x,z), near = d<38;
    const n = music.play(t,d), pedal = smooth(0,1,n%8)*(1-smooth(7.2,8,n%8));
    keyboard.visible = shine.visible = damper.visible = near;
    for (const m of jar) m.visible = near;
    play?.(t,near,n,x,pedal);
    visitors.solid(); under.n = 0;
    for (const u of [-.47,0,.47]) site.solid(u,-.28,.38);
    // Keep passers-by out of the leg room between his stool and the keys.
    site.solid(0,-.11,.96);
    site.solid(0,player,.41);
    if (near) {
      damper.position.y = -.024*pedal;
      keyboard.material.emissive.setRGB(.29*night,.19*night,.08*night);
      casework.material.emissive.setRGB(.016*night,.022*night,.018*night);
      under.put(1.72,1.04,.71,0,base,-.291,0);
      under.put(.77,.69,.51,0,base,player,0);
    }
    under.done();
  };
  return { object: root, move };
}
