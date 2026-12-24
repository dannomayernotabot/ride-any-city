import * as THREE from 'three';
import { Shape } from './shape';
import { sq } from './batch';

// Snout to tail, measured across sections of a mature sow: x, crown, underside, half breadth.
// The jowl hangs below the throat, the girth is widest behind the shoulders.
const profile = [
  [-0.821,0.562,0.56,0.002],[-0.822,0.62,0.503,0.083],[-0.809,0.636,0.486,0.104],
  [-0.778,0.638,0.474,0.105],[-0.747,0.633,0.483,0.096],[-0.68,0.667,0.466,0.116],
  [-0.609,0.732,0.405,0.152],[-0.53,0.807,0.364,0.19],[-0.45,0.844,0.353,0.223],
  [-0.36,0.856,0.361,0.234],[-0.265,0.895,0.319,0.251],[-0.15,0.914,0.257,0.274],
  [0.05,0.907,0.191,0.297],[0.21,0.91,0.22,0.292],[0.36,0.91,0.263,0.278],
  [0.49,0.9,0.289,0.281],[0.608,0.849,0.329,0.241],[0.682,0.75,0.429,0.159],
  [0.707,0.676,0.544,0.081],[0.71,0.64,0.636,0.002],
];
const bell = (x: number, s: number) => Math.exp(-sq(x/s));
const dark = 0x452916, gold = 0xd19751, almostBlack = 0x25180e;

function* cast(near: boolean) {
  const body = new Shape(), detail = new Shape(!near);
  const curve = new THREE.CatmullRomCurve3(profile.map(([x,t,b]) => new THREE.Vector3(x,t,b)));
  const girth = new THREE.CatmullRomCurve3(profile.map(([x,,,r]) => new THREE.Vector3(x,r,0)));
  let p = curve.getPoint(0), r = 0;
  body.sweep(near ? 95 : 24,near ? 48 : 12,dark,(v,a,_,i) => {
    if (!i) { p = curve.getPoint(v); r = girth.getPoint(v).y; }
    const x = p.x, h = Math.cos(a), y = p.z + (p.y-p.z)*(0.5+0.5*h);
    const z = r * Math.sin(a) * (1 - 0.1*h);
    const neck = bell(x + 0.337 + 0.077*h,0.093);
    const folds = (0.006*Math.sin(x*83 + h*6) + 0.002*Math.sin(x*145+h*9))*neck;
    const eye = bell(x + 0.538,0.049)*bell(y - 0.675,0.029);
    const nostril = bell(Math.abs(z)-0.044,0.022)*bell(y-0.567,0.026)*bell(x+0.82,0.016);
    const lip = bell(y-0.492-(x+0.76)*0.17,0.009)*bell(x+0.678,0.077);
    return [x + nostril*0.033, y + folds*h, z + Math.sin(a)*(folds - 0.015*eye - 0.017*lip)];
  });
  yield;
  for (const s of [-1,1]) {
    // From the nail up the pastern, over the hock and into the haunch.
    for (const rear of [false,true]) {
      const x = rear ? 0.47 : -0.257, side = s * 0.166;
      const leg = [[0.023,0.044,0],[0.069,0.056,0.012],[0.104,0.048,0.02],[0.145,0.054,0.017],
        [0.185,0.058,rear ? 0.041 : 0.004],[0.24,0.069,rear ? 0.048 : -0.011],[0.281,0.077,0.02],
        [0.34,0.1,0.002],[0.411,0.137,-0.025],[0.511,0.158,-0.023],[0.63,0.148,-0.021],[0.748,0.086,-0.035],[0.81,0,-0.047]];
      body.sweep(leg.length - 1,near ? 20 : 6,dark,(_,a,j) => {
        const [h,w,u] = leg[j], t = 1 + 0.052*Math.sin(h*140+Math.sin(a)*3);
        return [x+u+w*Math.cos(a)*t,h,side*(1-0.48*h*h) + w*Math.sin(a)*t*0.81];
      },true);
      for (const toe of [-1,1]) detail.oval(0x734120,x-0.019,0.035,side+toe*0.025,0.067,0.036,0.026,10,6);
    }
    // Rolled ear with a hollow underneath and a tip that flops forward.
    body.sweep(near ? 18 : 6,near ? 18 : 5,gold,(t,a) => {
      const w = Math.pow(1-t,0.62)*(0.092+0.06*Math.sin(t*3));
      const x = Math.cos(a)*w, fold = Math.sin(t*Math.PI);
      return [-0.412 + x - 0.135*t*t, 0.765 + 0.137*fold - 0.05*t - 0.046*sq(Math.cos(a))*fold,
        s*(0.138+0.178*t + 0.026*fold + Math.sin(a)*(0.031 - 0.026*t) - 0.29*x)];
    },s > 0);
    detail.oval(almostBlack,-0.817,0.568,s*0.045,0.009,0.021,0.015);
    detail.oval(almostBlack,-0.538,0.676,s*0.164,0.018,0.015,0.015,14,7);
    detail.oval(0xb58551,-0.542,0.681,s*0.179,0.004,0.003,0.003);
    detail.oval(0x57331e,-0.532,0.694,s*0.154,0.038,0.007,0.008,12);
    yield;
  }
  body.sweep(near ? 31 : 8,near ? 8 : 4,dark,(t,a) => {
    const turn = 7.6*t, r = 0.062*(1-0.76*t), w = 0.019-0.013*t;
    return [0.663+0.082*Math.sin(t*2.5)+Math.cos(a)*w,0.687+(r+w*Math.sin(a))*Math.cos(turn), (r+w*Math.sin(a))*Math.sin(turn)];
  });
  // Both the slot and its burnished rim are on the crown, ahead of the shoulders.
  detail.oval(gold,-0.416,0.857,0,0.031,0.012,0.077,18);
  detail.oval(0x160e09,-0.416,0.866,0,0.012,0.007,0.063,16);
  yield;
  const base = new THREE.Color(0x4a2e1c), hand = new THREE.Color(0xc68a48), mixed = new THREE.Color();
  for (let i = 0; i < body.pos.length; i+=3) {
    if (i % 4500 === 0) yield;
    const x = body.pos[i], y = body.pos[i+1], z = body.pos[i+2];
    const crown = bell(y-0.925,0.127), rump = bell(x-0.57,0.14)*bell(y-0.71,0.17);
    const rub = Math.min(1,0.23 + 0.55*crown + 0.58*rump + 0.84*bell(x+0.804,0.066) + 0.61*bell(x+0.465,0.11)*bell(y-0.805,0.087));
    const pits = 0.87 + 0.11*Math.sin(46*x+16*y)*Math.cos(45*z-14*x) + 0.017*Math.sin(y*271);
    const wear = rub*pits*(y<0.36 ? 0.3 : 1);
    mixed.copy(base).lerp(hand,wear*wear*0.88).toArray(body.rgb,i);
    body.rough.push(Math.max(0.25,0.6 - wear*0.4));
  }
  body.idx.push(...detail.idx.map(k => k+body.pos.length/3));
  body.pos.push(...detail.pos); body.rgb.push(...detail.rgb);
  body.rough.push(...Array(detail.pos.length/3).fill(0.39));
  yield;
  return body.geo();
}

export function* rachel(group: THREE.Group) {
  const m = new THREE.MeshStandardMaterial({ vertexColors:true, envMapIntensity:0.48, metalness:1, roughness:1, side:THREE.DoubleSide });
  m.defines = { ...m.defines, INSIDE: 1 };
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float patina; varying float wear;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwear=patina;');
    shader.fragmentShader = 'varying float wear;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wear;')
      .replace('#include <opaque_fragment>', `
        vec3 R=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
        float row=pow(max(0.,1.-abs(R.y-.65)),18.);
        outgoingLight+=vColor.rgb*(vec3(.43,.32,.24)+vec3(1.,.8,.52)*row*1.45);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'bronze';
  const pig = new THREE.Mesh(yield* cast(true),m);
  pig.name = 'Rachel'; pig.position.set(-0.46,0.25,1.36);
  pig.rotation.y = -0.14;
  group.add(pig);
  const far = new THREE.Mesh(yield* cast(false),m);
  far.position.copy(pig.position); far.rotation.copy(pig.rotation); far.name = 'Distant bronze';
  group.add(far);
  return (x: number,z: number) => {
    const d = Math.hypot(x+0.46,z-1.36);
    pig.visible = d < 10 && z > -2.8 && x < 6;
    far.visible = !pig.visible && d < 34;
  };
}
