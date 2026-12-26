import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, copies, dye, group, join, lathe, lights, made, shine } from '../../../src/landmarks/kit';

const turn = Math.PI * 2, level = .68;

// Two circles of nozzles. The inner jets turn outwards as they fall,
// the low ones cross them on the way back to the foamy ring.
function jets(time: { value: number }) {
  let seed = 743;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const start = [], flight = [];
  for (let i = 0; i < 48; i++) {
    const a = turn*i/48, c = Math.cos(a), s = Math.sin(a);
    for (const high of [true, false]) {
      if (high && i%2) continue;
      const r = high ? 2.9 : 7.57, h = high ? 7.6 + 1.9*Math.cos(4*a) : 1.15 + .54*Math.cos(8*a);
      for (let j = 0; j < (high ? 570 : 150); j++) {
        const d = high ? 2.7 : -2.25, scatter = random() ** 2 * (high ? 1.64 : .41), b = turn*random();
        start.push(r*s, level+.04, r*c);
        flight.push(d*s+scatter*Math.sin(b), Math.sqrt(19.62*h*(.86+.2*random())), d*c+scatter*Math.cos(b), random());
      }
    }
  }
  const g = new THREE.BufferGeometry(), m = new THREE.PointsMaterial({ size: .152, opacity: .63, transparent: true, depthWrite: false });
  g.setAttribute('position', new THREE.Float32BufferAttribute(start, 3));
  g.setAttribute('flight', new THREE.Float32BufferAttribute(flight, 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,4,0),10);
  m.onBeforeCompile = shader => {
    shader.uniforms.seconds = time;
    shader.vertexShader = 'attribute vec4 flight; uniform float seconds; varying float mist;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        float f = fract(flight.w + seconds * 4.905 / flight.y);
        mist = 1.-.48*f;
        vec3 transformed = position + vec3(f*flight.x, f*(1.-f)*flight.y*flight.y/4.905, f*flight.z);`)
      .replace('#include <fog_vertex>', 'gl_PointSize = clamp(gl_PointSize*(.8+fract(flight.w*78.)), 1., 7.);\n#include <fog_vertex>');
    shader.fragmentShader = 'varying float mist;\n' + shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.a *= mist*(1.-smoothstep(.09,.5,length(gl_PointCoord-.5)));');
  };
  return new THREE.Points(g,m);
}

function fountain() {
  const time = { value: 0 }, spray = jets(time);
  const around = (n: number) => Array.from({ length: n }, (_,i) => ({ turn: i*turn/n }));
  const stone = made([
    lathe([[9.45,-.65],[9.45,.11],[9.34,.17],[8.9,.17],[8.9,.58]],0x252a30,96),
    lathe([[8.9,.58],[9,.64],[9,.77],[8.94,.81],[8.22,.81],[8.16,.75],[8.16,.42]],0x424447,96),
    ...copies(join([dye(box(.02,.06,.73,0,.783,8.58),0x14191d),dye(box(.02,.38,.04,0,.37,8.89),0x121416)]),around(48)),
  ],'stone');
  const metal = made([lathe([[8.92,.55],[8.92,.6]],0x939ba1,96),
    ...[2.9,7.57].flatMap((r,i)=>copies(lathe([[.12,.64],[.12,.7],[.065,.75],[0,.75]],0x889399,8).translate(0,0,r),around(i ? 48 : 24)))],'steel');
  const lamps = lights([lathe([[8.91,.28],[8.91,.31]],0x617b8c,96),
    lathe([[7.99,.69],[7.9,.69]],0x88cddd,96)],0x52cafe);
  const water = new THREE.MeshStandardMaterial({ color: 0x467782, roughness: .22, emissive: 0x219bce });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(8.25,96).rotateX(-Math.PI/2).translate(0,level,0),water);
  water.onBeforeCompile = shader => {
    shader.uniforms.seconds = time;
    shader.vertexShader = 'varying vec2 p;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\np = position.xz;');
    shader.fragmentShader = 'varying vec2 p; uniform float seconds;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      float r = length(p), t = seconds*3.;
      vec2 ripple = .08*sin(p*7.+t+sin(11.*p.yx-t))+.06*sin(19.*p.yx+t+sin(p*14.+t));
      float wave = sin(15.*r-t+7.*ripple.x);
      normal = normalize(normal+mat3(viewMatrix)*vec3(ripple.x,.0,ripple.y));
      float foam = 1.-smoothstep(.0,.83,abs(r-5.43)+ripple.x);
      totalEmissiveRadiance *= .25+.75*foam+.15*wave;
      totalEmissiveRadiance += vec3(.7,.92,1.)*(foam*(.4+.16*wave)+smoothstep(.11,.14,ripple.y));`);
  };
  const o = group(stone,metal,pool,lamps,spray);
  o.userData.flow = (t: number, night: number) => {
    time.value = t;
    water.emissiveIntensity = .65*night;
    spray.material.color.setRGB(2.2-1.95*night,2.35-1.42*night,2.4-.55*night);
  };
  return o;
}

export default [{
  name: 'Hart Plaza', lat: 42.3271142, lon: -83.0440815,
  body: [Array.from({ length: 40 }, (_, i) => [9 * Math.cos(i*Math.PI/20), 9 * Math.sin(i*Math.PI/20)])],
  frontage: { width: 0, noParking: 0, free: [[0,0,10]], level: [0,0,9,9],
    lights: [[7,0],[-7,0],[0,7],[0,-7]].map(([x,z]) => [x,1.6,z,38,10,0,0,.24,.68,1]) },
  build: fountain,
  move(o,t,night) { o.userData.flow(t,night); shine(o,night,1.8); },
}] satisfies Landmark[];
