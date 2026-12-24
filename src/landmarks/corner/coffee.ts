import * as THREE from 'three';
import { hash, smooth, tint } from '../../shared/geo';
import { small } from '../../scene/pack';
import type { Model, Site } from '.';
import { canvas, Detail, painted } from './detail';
import { Line, Rail } from './visitors';

const brown = 0x4c3024, walnut = 0x301e1a, trim = 0x74462b, brass = 0xddaa60, cream = 0xeedbc1, dark = 0x1c1414;
const door = -2.41, front = 1.82, width = 8.36;

// Recess the room against the existing wall. Light decreases under each shelf, and
// falls in pools below the three pendants. No extra lights or shadow passes.
function room() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.defines = { INSIDE: 1 };
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vShop;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvShop = position;');
    s.fragmentShader = 'varying vec3 vShop;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
      vec3 p = vShop; float x = mod(p.x+1.2,2.4)-1.2;
      float light = .32 + 1.35 / (.63+dot(vec3(x,p.y-2.33,p.z-1.),vec3(x,p.y-2.33,p.z-1.)));
      float led = smoothstep(.22,.43,mod(p.y-.08,.46)) * (1.-smoothstep(.42,.86,p.z));
      float bulb = (1.-smoothstep(.12,.17,length(vec3(x,p.y-2.29,p.z-1.))));
      totalEmissiveRadiance = vec3(1.,.64,.34) * (diffuseColor.rgb*(light+led)*(.38+.62*smoothstep(.0,.9,p.y)) + 3.3*bulb);
    `);
  };
  return m;
}
function wood() {
  const m = new THREE.MeshStandardMaterial({ vertexColors:true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vShop;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvShop=position;');
    s.fragmentShader = 'varying vec3 vShop;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      vec3 p = vShop; float rail = step(.49,diffuseColor.r);
      float across = abs(p.x)>4. || p.y<2.55 ? p.x+.05*p.z : p.y;
      float grain = sin(across*173.+sin(across*24.+p.y*3.+p.x)*3.+sin(p.z*32.+p.x*4.));
      float fleck = fract(52.982*fract(dot(floor(p.xy*183.),vec2(.06711,.00583))));
      float roughnessFactor = mix(.67+.11*grain,.28,rail);
      diffuseColor.rgb *= mix(.85+.12*grain+.22*fleck,1.,rail)*(.58+.42*smoothstep(.04,.65,p.y));
      totalEmissiveRadiance += diffuseColor.rgb*.082;
    `).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = rail*.67;');
  };
  return m;
}

function* shop(root: THREE.Group) {
  const b = new Detail(), inside = new Detail(), glass = new Detail(), g = canvas(1024,512), l = width/2, z = front;
  // Plain letters only, including on the swinging board.
  g.fillStyle = '#fff1ce'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 110px Georgia'; g.fillText('S T A R B U C K S',512,72,983);
  g.font = 'bold 63px Georgia'; g.fillText('C O F F E E',512,204,654);
  g.font = 'bold 76px Georgia'; g.fillText('1912',260,340);
  // The little hand-written menu in the window uses the rest of the lettering sheet.
  g.fillStyle='#182323'; g.fillRect(512,263,512,145);
  g.strokeStyle='#edc792'; g.lineWidth=2; g.strokeRect(520,270,496,132);
  g.fillStyle='#f1deb7'; g.font='italic bold 35px Georgia'; g.fillText('Freshly roasted',768,298);
  g.font='bold 26px Georgia'; g.fillText('PIKE PLACE     •     FRENCH ROAST',768,346);
  g.font='italic 29px Georgia'; g.fillText('Whole bean   /   Ground to order',768,376);
  g.fillStyle = 'rgba(146,182,189,.15)'; g.fillRect(0,417,1024,95);
  const panel = (x: number, y: number, u: number, w: number, h: number, a = .16, v = .05, r = .87, t = .14) =>
    glass.quad(cream,[x-w/2,y-h/2,u],[x+w/2,y-h/2,u],[x+w/2,y+h/2,u],[x-w/2,y+h/2,u],a,v,r,t);
  b.box(walnut,0,.02,z*.5,width,.18,z);
  b.box(dark,0,3.43,z*.5,width,.49,z);
  b.box(brown,0,3.44,z,width,.64,.16);
  panel(0,3.43,z+.086,4.87,.548,0,.72,1,1);
  for (const [y,h,d] of [[3.12,.068,.25],[3.19,.032,.21],[3.73,.081,.32],[3.81,.107,.47],[3.91,.11,.59]]) b.box(y===3.19?brass:brown,0,y,z,width+.08,h,d);
  inside.box(0x74503a,0,3.13,.85,width,.11,1.69);
  inside.box(0x50302a,0,1.56,.074,width,3.3,.12);
  for (const side of [-1,1]) {
    b.box(brown,side*(l-.09),1.7,z*.5,.21,4.31,z+.06);
    b.box(walnut,side*(l-.1),1.57,z+.075,.24,3.19,.12);
    for (let j=0;j<4;j++) b.box(trim,side*(l-.19+j*.061),1.59,z+.148,.024,3.03,.036);
    for (const y of [.19,2.98]) b.box(trim,side*(l-.1),y,z+.124,.31,.16,.23);
    b.box(walnut,door+side*.72,1.44,z-.35,.136,3.36,.81);
    b.box(trim,door+side*.72,1.44,z+.066,.18,3.37,.091);
  }
  for (const [a,c] of [[-l+.23,door-.78],[door+.78,l-.23]]) {
    const x = (a+c)/2, w = c-a;
    b.box(walnut,x,.09,z,w,.74,.163);
    for (let u=a+.086;u<c;u+=.173) b.box(tint(brown,trim,hash(Math.round(u*50))*.65),u,.224,z+.09,.168,.389,.068);
    for (const h of [.45,.52,2.54,2.63]) b.box(h===.52?trim:brown,x,h,z,w+.04,.076,.29);
    const n = Math.ceil(w/1.59);
    for (let j=1;j<n;j++) b.box(brown,a+j*w/n,1.51,z,.079,2,.165);
    panel(x,1.52,z-.02,w,2.15);
    // Brass hand rail in front of the display case, clear of the entrance.
    b.tube(brass,[[a+.07,.73,z+.14],[a+.07,.78,z+.236],[c-.07,.78,z+.236],[c-.07,.73,z+.14]],[.025,.027,.027,.025]);
    for (let i=0;i<n;i++) b.tube(brass,[[a+(i+.5)*w/n,.49,z+.1],[a+(i+.5)*w/n,.77,z+.23]],[.018,.018]);
  }
  for (let i=0;i<=18;i++) b.box(brown,-4+i*8/18,2.86,z,.037,.48,.109);
  panel(0,2.87,z-.047,width-.38,.49);
  // The narrow pane by the entry has a deeper reveal, with bags on display.
  for (let j=0;j<3;j++) {
    const y = .76+j*.45;
    inside.box(trim,-3.55,y,.99,.668,.054,.61);
    for (let i=0;i<3;i++) {
      const x = -3.75+.2*i;
      inside.box([0x8b3825,0x4d5c4a,0x9d6a42][j],x,y+.17,1.04,.163,.29,.205);
      inside.box(cream,x,y+.174,1.146,.125,.097,.008);
      inside.box(brass,x,y+.327,1.04,.163,.025,.075);
    }
  }
  inside.box(0x3e2418,1.414,2.01,.84,1.385,.438,.064);
  panel(1.414,2.01,.878,1.331,.382,.501,.206,.999,.48);
  for (const x of [.86,1.97]) inside.tube(brass,[[x,2.21,.836],[x,3.1,.836]],[.007,.008]);
  b.box(brown,door,2.49,z,1.41,.24,.25);
  panel(door,2.49,z+.131,.77,.22,0,.213,.5,.469);
  // The open door is folded against the inside of the reveal.
  b.box(walnut,door-.59,1.19,z-.7,.103,2.37,1.13);
  b.box(brass,door-.524,.99,z-.4,.035,.41,.037);
  b.box(0x1c1310,door,.131,z-.37,1.22,.06,1.39);
  for (let i=-5;i<=5;i++) b.box(0x513a28,door+i*.098,.164,z-.191,.024,.007,.62);
  yield;
  // Enamel board on a wrought iron bracket. Readable in both directions.
  const signX = 3.56, dist = z+1.26, cy = 2.86;
  b.tube(dark,[[signX,3.71,z],[signX,3.71,dist+.53]],[.031,.032]);
  b.tube(dark,[[signX,3.25,z],[signX,3.67,dist]],[.022,.022]);
  const boardStart = b.vertices, lettersStart = glass.vertices;
  for (const side of [-1,1]) {
    b.tube(brass,[[signX,3.71,dist+side*.18],[signX,3.24,dist+side*.18]],[.015,.015]);
    const x = signX+side*.042;
    b.tube(brown,[[signX,cy,dist],[x,cy,dist],[x+side*.001,cy,dist]],[.467,.467,0],42);
    for (const [y,w,h,v,t] of [[cy+.056,.79,.132,.72,1],[cy-.085,.61,.097,.465,.719]]) {
      const u=x+side*.004;
      glass.quad(cream,[u,y-h/2,dist+side*w/2],[u,y-h/2,dist-side*w/2],[u,y+h/2,dist-side*w/2],[u,y+h/2,dist+side*w/2],0,v,1,t);
    }
  }
  b.tube(brass,[[signX-.047,cy,dist],[signX+.047,cy,dist]],[.469,.469],42);
  // The storefront is shallow, but the hanging board must still be round.
  b.stretch(boardStart,dist,1/.52); glass.stretch(lettersStart,dist,1/.52);
  // Boarded back wall, merchandise, paper labels, unevenly rolled bag tops.
  for (let j=0;j<43;j++) inside.box(tint(0x492518,0x87542f,hash(j,72)),j*.189-3.97,1.65,.14,.184,2.92,.039);
  for (let row=0;row<4;row++) {
    const y = 1.01+row*.46;
    inside.box(0x673a22,.41,y,.3,6.51,.061,.38);
    inside.box(brass,.41,y-.034,.48,6.51,.016,.021);
    for (let i=0;i<31;i++) {
      const x = -2.71+i*.209, h = .22+.119*hash(i,row,1);
      if (row === 2 && i>=16 && i<24) continue;
      if ((i>21 && row%2) || (row===2 && i<=6)) {
        inside.tube(cream,[[x,y+.031,.32],[x,y+.176,.32],[x,y+.178,.32]],[.056,.077,.002]);
        inside.tube(brown,[[x,y+.076,.32],[x,y+.13,.32]],[.065,.072]);
      } else {
        const colour = [0x954722,0xcf965c,0x42443b,0x983526,0x352e27][(Math.floor(i/4)+row)%5];
        inside.box(colour,x,y+.03+h*.42,.32,.174,h*.84,.154);
        inside.quad(tint(colour,cream,.13),[x-.087,y+.03+h*.84,.397],[x+.087,y+.03+h*.84,.397],[x+.086,y+h+.037,.353],[x-.086,y+h+.037,.353]);
        inside.box(0xe9cea4,x,y+.042+h*.48,.399,.111,.076,.012);
        inside.box(0x805932,x,y+.04+h*.48,.406,.077,.016,.005);
        inside.box(tint(colour,0xffcc80,.23),x,y+h+.035,.319,.183,.026,.087);
      }
    }
    yield;
  }
  for (const x of [-2.4,0,2.4]) {
    inside.tube(dark,[[x,3.14,1],[x,2.55,1],[x,2.38,1]],[.011,.046,.232],14);
    inside.tube(cream,[[x,2.41,1],[x,2.29,1],[x,2.2,1]],[.11,.101,0],12);
  }
  inside.box(walnut,1.26,.49,1.12,4.91,.99,.66);
  inside.box(0xb37b4b,1.26,1.03,1.12,5.02,.098,.74);
  for (let i=0;i<22;i++) inside.box(i%2?brown:trim,-1.08+i*.221,.69,1.46,.21,.56,.036);
  for (let j=0;j<4;j++) {
    const x = .71+j*.25;
    inside.tube(cream,[[x,1.075,1.22],[x,1.31,1.22],[x,1.31,1.22]],[.055,.077,0],12);
    for (let i=0;i<5;i++) inside.tube(cream,[[x,1.302+i*.021,1.22],[x,1.31+i*.021,1.22]],[.078,.079],10);
  }
  // A pair of grinders with glass hoppers, filled to different levels.
  for (const x of [-.86,-.52]) {
    inside.box(0x26201e,x,1.223,1.087,.211,.291,.264);
    inside.tube(brass,[[x,1.36,1.09],[x,1.4,1.09]],[.073,.093],12);
    inside.tube(0x381b12,[[x,1.4,1.09],[x,1.51,1.09],[x,1.7+(x+.86)*.13,1.09]],[.084,.134,.134],12);
    inside.tube(0xc19669,[[x,1.72+(x+.86)*.13,1.09],[x,1.742+(x+.86)*.13,1.09],[x,1.75+(x+.86)*.13,1.09]],[.14,.14,0],12);
  }
  inside.box(0xa87650,2.39,1.28,1.05,.9,.41,.49);
  for (const h of [1.13,1.39,1.49]) inside.box(brass,2.39,h,1.06,.93,.044,.53);
  yield;
  const walls = b.mesh(wood()), merchandise = inside.mesh(room(),false);
  const mat = painted(g,{ alphaTest:0,transparent:true,side:THREE.DoubleSide,roughness:.2,depthWrite:false });
  mat.emissiveMap = mat.map; mat.emissive.setScalar(.72); mat.forceSinglePass = true;
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      if (diffuseColor.a < .5) {
        float grazing = pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
        diffuseColor.a = .104+.32*grazing;
        outgoingLight = .48*outgoingLight+vec3(.11,.16,.21)*(.32+grazing);
      }
      #include <opaque_fragment>`);
  };
  const panes = glass.mesh(mat,false);
  for (const m of [walls,merchandise,panes]) { m.scale.z = .52; m.position.y = .047; }
  root.add(walls,merchandise,panes);
  return merchandise;
}

// From the counter through the open door and along the shop fronts. Everybody in the line stands somewhere on this way.
function* waiting(site: Site) {
  const path: [number, number][] = [[door,.44],[door,1.1],[door-.13,1.42],[door-.45,1.6]];
  for (let x = door-.8, n = 0; x > -52; x -= .3) {
    let z = zAt(x);
    // A bench and a lamp constrict the walk here.
    if (x < -20.15 && x > -23.71) z = .776;
    for (const shift of [0,-.15,.15,-.31,.31,-.47,-.62,.55,.8]) if (site.clear(x,z+shift,.38)) { z+=shift; break; }
    path.push([x,z]);
    if (++n%12===0) yield;
  }
  for (let go=0;go<3;go++) for (let i=5;i<path.length-1;i++) path[i][1] = (path[i-1][1]+path[i][1]*2+path[i+1][1])/4;
  return new Rail(path);
}
function zAt(x: number) { return 1.59-.86*smooth(4.6,6.7,-x)+.038*Math.min(.9,Math.max(0,-x-15)/20); }

export function* coffee(site: Site): Model {
  const root = new THREE.Group(), merchandise = yield* shop(root), way = yield* waiting(site);
  const leave = new Rail([[door,.44],[door+.02,1.2],[door+.3,1.66],[door+.9,1.98],[door+2.4,2.06]]);
  // The line leaves the entrance of the next house open.
  const line = new Line(site,way,leave,1.45,[9.6,2.34],small() ? 20 : 41);
  const move = (_t: number, _: number, x: number, z: number) => {
    const d = Math.hypot(x,z);
    merchandise.visible = d<48;
    if (d>125) return;
    for (let j=-4;j<=4;j++) if (Math.abs(j-door)>.58) site.solid(j,.54,.54);
    line.solid();
  };
  return { object: root, move };
}
