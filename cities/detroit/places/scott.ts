import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, copies, dye, flood, group, join, lathe, made, ngon, type Parts } from '../../../src/landmarks/kit';

const turn = 2 * Math.PI, marble = 0xede7d8, cream = 0xfff5db, shade = 0xb7afa1, seam = 0x827c70;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const pool = .745, terrace = 2.19, drum = 4.81, bowl = 7.86;
const around = (n: number) => Array.from({ length: n }, (_, i) => ({ turn: i * turn / n }));

function stonework() {
  const p: Parts = [
    // Two steps over the polygonal quay. The rounded coping encloses its short rails.
    lathe([[18.58,-.85],[18.58,-.34],[18.55,-.3],[18.26,-.3],[18.26,-.16],[18.23,-.12],[17.98,-.12]], 0xcac1af, 128),
    lathe([[17.99,-.14],[17.99,.11],[17.93,.16],[17.93,.54]], marble, 128),
    lathe([[17.93,.54],[17.98,.59],[17.99,.64]], shade, 128),
    lathe([[17.99,.64],[18.02,.7],[17.98,.76],[17.91,.79],[16.97,.79],[16.9,.74],[16.9,.51]], cream, 128),
    // Wide lower basin, a bullnose course below the panelled wall.
    lathe([[9.43,.35],[9.43,.78],[9.51,.85],[9.52,.98],[9.44,1.08],[8.9,1.08],[8.9,1.21],[8.83,1.28],[8.83,2.04],[8.96,2.1],[8.94,2.23],[8.54,2.23],[8.54,2]], marble, 96),
    lathe([[8.92,1.08],[8.92,1.16],[8.87,1.21]], shade, 96),
    // The 2.5 m on the map covers just the stepped drum.
    lathe([[5.81,2],[5.81,2.35],[5.36,2.36],[5.36,2.59],[4.95,2.6],[4.95,2.82],[4.52,2.83],[4.52,3],[4.25,3.1],[4.25,3.22],[4.04,3.28],[4.04,4.6]], marble, 80),
    lathe([[4.04,4.57],[4.22,4.65],[4.28,4.73],[4.25,4.82],[3.95,4.82],[3.95,4.7]], cream, 80),
    lathe([[1.48,4.6],[1.48,5],[1.27,5.1],[1.05,5.34],[.96,6.16],[1.13,6.33],[1.1,6.43],[.75,6.53],[.7,6.89]], marble),
    lathe([[.65,6.88],[1.22,6.96],[1.69,7.11],[2,7.36],[2.13,7.63],[2.21,7.69],[2.24,7.82],[2.2,7.88],[2,7.88],[2,7.7]], cream, 64),
  ];
  p.push(...copies(join([block(.016, .38, .026, 0, .35, 17.925, seam),
    block(.016, .06, .99, 0, .763, 17.45, shade), block(.016, .24, .026, 0, 0, 17.98, shade)]), around(64)));
  const shell = join([-2,-1,0,1,2].map(i =>
    dye(new THREE.OctahedronGeometry(1).scale(.09, .36, .09).translate(0, .34, 0)
      .rotateZ(i * .26).translate(0, 3.56, 4.08).rotateY(turn / 48), cream)));
  p.push(...copies(shell, around(24)));
  for (let i = 0; i < 24; i++) {
    const a = i * turn / 24;
    p.push(block(.14, .91, .17, 0, 1.65, 8.84, cream).rotateY(a),
      block(.12, 1.37, .15, 0, 3.92, 4.04, cream).rotateY(a),
      block(.92, 1.13, .09, 0, 3.92, 4.035, i % 3 ? 0xc6bfae : 0xd2ccbc).rotateY(a + turn / 48));
  }
  const spout = lathe([[.26,1.06],[.2,1.24],[.15,1.43],[.29,1.76],[.23,1.86],[.34,2.14],[.37,2.21],[0,2.22]], cream, 10);
  p.push(...copies(spout.translate(0, 0, 9.13), around(24).filter((_, i) => i % 6 !== 3)));
  // Abstract breaking waves on the four pedestals.
  const curl = new THREE.CatmullRomCurve3([[0,-1.25],[.28,-1.03],[.3,-.53],[.53,0],[1.08,.52],[1.11,1.01],[.77,1.16],[.55,.93],[.68,.7]]
    .map(([y,z]) => new THREE.Vector3(0, y, z)));
  const crest = dye(new THREE.TubeGeometry(curl, 22, .26, 9), cream);
  const waves = join([crest, ...[-1,1].map(s => crest.clone().scale(.92, .78, .83).translate(s*.43, 0, -.1)),
    lathe([[1.21,-.06],[1.24,.17],[1,.43],[.85,.49],[0,.57]], marble, 20).scale(.66, 1, 1)]);
  for (let i = 0; i < 4; i++) {
    const a = (i + .5) * turn / 4;
    p.push(block(3.25, .59, 3.04, 0, .78, 9.34, marble).rotateY(a),
      block(2.84, 1.12, 3, 0, 1.63, 9.05, marble).rotateY(a),
      block(3, .15, 3.17, 0, 2.24, 9.06, cream).rotateY(a),
      block(2.42, .42, 2.99, 0, 2.52, 9.03, marble).rotateY(a),
      lathe([[.42,1.04],[.49,1.26],[.82,1.47],[.88,1.63],[.86,1.9],[.96,1.97],[.93,2.03],[.79,2.03],[.79,1.9]], cream, 24).translate(0,0,10.61).rotateY(a));
    p.push(waves.clone().translate(0, 2.71, 9.03).rotateY(a));
  }
  p.push(...copies(lathe([[.44,4.94],[.37,5.4],[.51,5.94],[.41,6.17],[.14,6.35]], cream, 10)
    .translate(0, 0, 1.04).rotateY(turn / 16), around(8)));
  const stone = made(p, 'stone');
  // Darker wet stone at the waterline and shade under the bowl.
  const { position, color } = stone.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const k = (.9 + .1 * Math.cos(12 * Math.atan2(x, z))) * (y < .65 ? .65 : y < 1 || y > 6.5 && y < 7.2 ? .77 : 1);
    color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
  }
  return stone;
}

// The water on the map is below the paving. Each raised basin has one surface.
function water(time: { value: number }) {
  const ring = (inner: number, outer: number, y: number, n: number) =>
    new THREE.RingGeometry(inner, outer, n).rotateX(-Math.PI / 2).translate(0, y, 0);
  const m = new THREE.MeshStandardMaterial({ color: 0x77b6af, metalness: .08, roughness: .31, emissive: 0x217883 });
  const surface = new THREE.Mesh(join([
    ring(9.3, 17, pool, 128), ring(5.7, 8.66, terrace, 96), ring(1.4, 4.02, drum, 80), ring(0, 2.05, bowl, 64),
    ...[0, 1, 2, 3].map(i => ring(0, .82, 1.99, 24).translate(0, 0, 10.61).rotateY((i + .5) * turn / 4)),
  ]), m);
  surface.receiveShadow = true;
  m.onBeforeCompile = shader => {
    shader.uniforms.seconds = time;
    shader.vertexShader = 'varying vec3 basin;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n basin = position;');
    shader.fragmentShader = 'varying vec3 basin; uniform float seconds;\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec2 p = basin.xz;
      float t = seconds, r = length(p);
      vec2 a = sin(p * 4.7 + sin(p.yx * 3.2 - t) + t);
      vec2 b = sin(p.yx * vec2(23., 13.) + 3. * a + t * 3.);
      vec2 wave = .04 * a + .058 * b + .06 * sin(13. * r - 4. * t + 2. * a);
      normal = normalize(normal + mat3(viewMatrix) * vec3(wave.x, 0., wave.y));
      float shade = .4 + .6 * smoothstep(9.4, 12., r) * (1. - smoothstep(16., 17., r));
      float gap = sin(8. * atan(p.x, p.y));
      float foam = 1. - smoothstep(.06, .64 + wave.x, length(vec2(r - 12.5, 1.5 * gap)));
      diffuseColor.rgb *= shade + .7 * wave.x;
      totalEmissiveRadiance *= (shade + wave.y) * (.58 + .42 * cos(4. * atan(p.x, p.y)));
      totalEmissiveRadiance += vec3(.65, .84, .94) * (.52 * foam + smoothstep(.12, .17, wave.x * .7 + wave.y * .5));`);
  };
  return surface;
}

// A drop travels at constant speed across the pool and falls under gravity, even between unequal levels.
function jets(time: { value: number }) {
  const start: number[] = [], flight: number[] = [], phase: number[] = [];
  let seed = 1925;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const spray = (angle: number, r: number, y: number, end: number, level: number, rise: number, width: number, count: number) => {
    const x = Math.sin(angle), z = Math.cos(angle);
    for (let i = 0; i < count; i++) {
      const a = random() * turn, d = width * random();
      const v = Math.sqrt(19.62 * rise * (.86 + .17 * random())), seconds = (v + Math.sqrt(v*v + 19.62 * (y - level))) / 9.81;
      start.push(x * r, y, z * r);
      flight.push((end-r)*x + Math.sin(a)*d, v, (end-r)*z + Math.cos(a)*d, seconds);
      phase.push(random());
    }
  };
  spray(0, 0, bowl, 0, bowl, 3.46, 1.46, 4050);
  for (let i = 0; i < 96; i++) {
    const a = i * turn / 96;
    spray(a, 2.18, bowl, 2.69, drum, .04, .31, 37 + Math.floor(33 * random()));
    if (i % 6) continue;
    spray(a, .84, bowl, 1.14, bowl, 1.58, .34, 125);
    spray(a, 4.22, drum, 6.34, terrace, .23, .44, 157);
    spray(a, 15.4, pool + .15, 12.5, pool, i % 12 ? .82 : 1.01, .17, 228);
    spray(a, 12.5, pool, 12.5, pool, .17, .52, 80);
    if (i % 24 === 0) spray(a, 9.13, 2.2, 12.7, pool, 1.28, .28, 330);
    if (i % 24 === 12) spray(a, 11.34, 2, 13.15, pool, .36, .22, 204);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(start, 3));
  g.setAttribute('flight', new THREE.Float32BufferAttribute(flight, 4));
  g.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 17);
  const m = new THREE.PointsMaterial({ transparent: true, depthWrite: false, size: .145, opacity: .41 });
  m.onBeforeCompile = shader => {
    shader.uniforms.seconds = time;
    shader.vertexShader = 'attribute vec4 flight; attribute float phase; uniform float seconds;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        float f = fract(phase + seconds / flight.w), t = f * flight.w;
        vec3 transformed = position + vec3(f * flight.x, t * (flight.y - 4.905 * t), f * flight.z);`)
      .replace('#include <fog_vertex>', 'gl_PointSize = clamp(gl_PointSize * (.6 + fract(phase * 95.)), 1., 5.);\n#include <fog_vertex>');
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.a *= 1. - smoothstep(.1, .5, length(gl_PointCoord - .5));');
  };
  return new THREE.Points(g, m);
}

function fountain() {
  const time = { value: 0 }, surface = water(time), spray = jets(time);
  const nozzle = lathe([[.26,.58],[.2,.78],[.13,.83],[.06,.87],[.05,.91],[0,.91]], 0x3a4c48, 12).translate(0, 0, 15.4);
  const o = group(stonework(), made(copies(nozzle, around(16)), 'copper'), surface, spray);
  o.userData.flow = (seconds: number, night: number) => {
    time.value = seconds;
    surface.material.emissiveIntensity = night * .34;
    spray.material.color.setRGB(2.15 - 1.74 * night, 2.28 - 1.6 * night, 2.3 - 1.44 * night);
  };
  return o;
}

export default [
  { name: 'Belle Isle · Scott Fountain', lat: 42.3350274, lon: -82.9993271, look: 334, clear: 3,
    frontage: { width: 0, noParking: 0, level: [0, 0, 18, 18],
      lights: [[12,0],[-12,0],[0,12],[0,-12]].map(([x,z]) => [x, 1.2, z, 45, 11, 0, 0, .62, .88, 1]) },
    body: [ngon(18.3, 64)], build: fountain,
    // Sample dry paving in a corner of the level square. The middle would give the map water level.
    fit(o, land) {
      const y = land(o.position.x + 19, o.position.z + 7);
      if (y !== null) o.position.y = y + .52;
    },
    move(o, time, night) { o.userData.flow(time, night); flood(o, night, 0xffe5c0, .16, 14); } },
] satisfies Landmark[];
