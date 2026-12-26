import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, flood, group, join, lathe, lights, made, ngon, prism, rect, rod, shine, type Parts, type P2, type P3 } from '../../../src/landmarks/kit';

const pi = Math.PI, iron = 0x354347, zinc = 0xa1adb0, linen = 0xeae3cc, bronze = 0x43635b, honey = 0xffdaa0;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const tube = (a: P3, b: P3, r: number, c: number) => dye(bar(a, b, r, r, 6), c);
const sides = [-1, 1];

// The fountain faces up Woodward. The long walk runs just west of the lawn.
const posts: P3[] = [], tables: P2[] = [];
for (const s of sides) {
  for (const z of [-55, -49.7]) posts.push([4 * s, z, 0.24]);
  for (const z of [-36.2, -28.2, -20.2]) posts.push([6 * s, z, 0.1]);
  for (const z of [-43, -32, -21]) posts.push([8.6 * s, z, 0.43]);
  for (const z of [17.2, 31]) posts.push([0.4 + 8 * s, z, 0.13]);
  for (const z of [-38.8, -16.5]) tables.push([8 * s, z]);
}
const basin = rect(17.8, 18.2), counter = rect(12.2, 9, 0.4, 24.5), base = ngon(3.1, 8, pi / 8, 7.5, 42);

function fountain(stone: Parts) {
  // Jointed granite coping with an undercut for shade.
  stone.push(prism(rect(17.6, 18), -0.45, 0.43, 0x635e58));
  for (const s of sides) for (let i = 0; i < 10; i++) {
    const c = [0xbfb6a7, 0xc3bcae, 0xb4afa4][i % 3];
    stone.push(block(1.76, 0.23, 0.58, (i - 4.5) * 1.78, 0.545, s * 8.81, c),
      block(0.58, 0.23, 1.684, s * 8.61, 0.545, (i - 4.5) * 1.704, c));
  }

  // The lip, falling sheets and pools share one wet surface. Ripples run outwards from the jets.
  const time = { value: 0 };
  const pool = new THREE.Mesh(join([
    new THREE.PlaneGeometry(16.78, 17.16).rotateX(-pi / 2).translate(0, 0.56, 0),
    new THREE.PlaneGeometry(11.28, 11.48).rotateX(-pi / 2).translate(0, 1.6, 0),
    ...sides.flatMap(s => [new THREE.PlaneGeometry(11.28, 1.04).rotateY(s < 0 ? pi : 0).translate(0, 1.08, s * 5.74),
      new THREE.PlaneGeometry(11.48, 1.04).rotateY(s * pi / 2).translate(s * 5.64, 1.08, 0)]),
  ]), new THREE.MeshStandardMaterial({ color: 0x427077, metalness: 0.3, roughness: 0.21, emissive: 0x175464 }));
  pool.receiveShadow = true;
  pool.material.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = time;
    shader.vertexShader = 'varying vec3 basin;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n basin = position;');
    shader.fragmentShader = `
      varying vec3 basin;
      uniform float seconds;
      float grain(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f *= f * (3. - 2. * f);
        vec4 n = fract((dot(i, vec2(1., 317.)) + vec4(0., 1., 317., 318.)) * .1031);
        n *= n + 33.33;
        n = fract(n * n);
        return mix(mix(n.x, n.y, f.x), mix(n.z, n.w, f.x), f.y);
      }
    ` + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      bool falls = abs(dot(vNormal, viewMatrix[1].xyz)) < .8;
      float t = seconds, u = basin.x + basin.z;
      vec2 st = falls ? vec2(27.*u, 3.*basin.y + 6.*t) : basin.xz * vec2(4., 8.) + vec2(t, -t);
      float a = grain(st), b = grain(st * 2.3 + t + a);
      float ripple = sin(length(basin.xz)*13. - t*3. + 3.*a);
      vec3 tilt = falls ? vec3(b, a, b) : vec3(a, .5, b + ripple*.16);
      normal = normalize(normal + mat3(viewMatrix) * ((tilt - .5) * .32));
      float foam = falls ? smoothstep(1.52, 1.6, basin.y) + .5 * smoothstep(.88, .98, b)
        : 1. - smoothstep(.0, .12 + .2*b, abs(max(abs(basin.x)-5.64, abs(basin.z)-5.74)));
      diffuseColor.rgb *= falls ? .24 + .34*a : .65 + .45*b;
      totalEmissiveRadiance *= falls ? .14 + .24*a : .53 + .41*b;
      totalEmissiveRadiance += vec3(.7,.9,1.) * (.18 * foam + .23 * smoothstep(.77, 1., .4*a + .6*b));`);
  };

  // One batch of droplets. Each follows a parabola from the nozzle back down to the pool.
  const start: number[] = [], flight: number[] = [];
  const jet = (x: number, y: number, z: number, dx: number, dz: number, h: number, spread: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const a = i * 2.4, r = spread * Math.sin(i * 37);
      start.push(x, y, z);
      flight.push(dx + Math.cos(a) * r, h + r * 0.36, dz + Math.sin(a) * r, i / count);
    }
  };
  for (const s of sides) for (const v of [-3.7, 0, 3.7]) {
    const a = 6.9 * s, b = 2.8, h = v ? 1.45 : 1.95;
    jet(a, 0.55, v - b / 2, 0, b, h, 0.26, 255); jet(v - b / 2, 0.55, a, b, 0, h, 0.26, 255);
  }
  for (let i = 0; i < 12; i++) {
    const a = i * pi / 6, x = Math.cos(a), z = Math.sin(a);
    jet(x * 2.5, 1.65, z * 2.5, x * 0.75, z * 0.75, 3.1 + 0.24 * Math.sin(i * 4), 1.09, 365);
  }
  // Low, broken spray where the side jets strike the water.
  for (const s of sides) for (const v of [-2.3, 1.4, 5.1]) {
    jet(6.9*s, 0.56, v, 0, 0.18, 0.19, 0.47, 56); jet(v, 0.56, 6.9*s, 0.18, 0, 0.19, 0.47, 56);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(start, 3));
  g.setAttribute('flight', new THREE.Float32BufferAttribute(flight, 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 10);
  const mist = new THREE.PointsMaterial({ size: 0.078, transparent: true, opacity: 0.55, depthWrite: false });
  mist.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = time;
    shader.vertexShader = 'attribute vec4 flight; uniform float seconds;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      float t = fract(flight.w + seconds * sqrt(9.81 / (8. * flight.y)));
      vec3 transformed = position + vec3(t * flight.x, 4. * flight.y * t * (1. - t), t * flight.z);`).replace('#include <fog_vertex>', `
      gl_PointSize = clamp(gl_PointSize * (.7 + .5 * fract(flight.w * 129.7)), 1., 4.);
      #include <fog_vertex>`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.a *= 1. - smoothstep(.2, .5, length(gl_PointCoord - .5));');
  };
  const flow = (seconds: number, night: number) => {
    time.value = seconds;
    mist.color.setRGB(1.85 - 1.5 * night, 2 - 1.12 * night, 2.05 - 0.84 * night);
    pool.material.emissiveIntensity = night * 0.55;
  };
  return { pool, drops: new THREE.Points(g, mist), flow };
}

// The park banners can be read from either end of the promenade.
function banners() {
  const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
  c.width = 256; c.height = 512;
  ctx.fillStyle = '#185169'; ctx.fillRect(0, 0, 256, 512);
  for (const [i, colour] of ['#31898f', '#193c61', '#d3a14e', '#236473'].entries()) {
    ctx.fillStyle = colour; ctx.beginPath();
    ctx.moveTo(0, 220 + i * 70); ctx.lineTo(256, 340 + i * 49);
    ctx.lineTo(256, 512); ctx.lineTo(0, 512); ctx.fill();
  }
  ctx.fillStyle = '#fff5dd'; ctx.font = 'bold 49px Arial'; ctx.textAlign = 'center';
  ctx.fillText('CAMPUS', 128, 105); ctx.fillText('MARTIUS', 128, 162);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const planes = sides.flatMap(s => [-43, -32, -21].flatMap(z => sides.map(t =>
    new THREE.PlaneGeometry(1.18, 2.36).rotateY(t < 0 ? pi : 0).translate(s * 9.44, 5.13, z + t * 0.025))));
  const signs = new THREE.Mesh(join(planes), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0x344050 }));
  signs.castShadow = signs.receiveShadow = signs.userData.ownMap = true;
  return signs;
}

// The shell has a bowed back edge. Both it and the tent over the lawn are open all the way through.
function lawn(p: Parts, bulbs: Parts, stone: Parts) {
  // Small planting pockets around the light standards.
  const leaves: Parts = [block(0.76, 0.04, 0.76, 0, 0.48, 0, 0x483928)];
  for (let i = 0; i < 28; i++) {
    const a = i * pi / 14, x = Math.cos(a), z = Math.sin(a), r = 0.31 / Math.max(Math.abs(x), Math.abs(z));
    leaves.push(dye(new THREE.OctahedronGeometry(0.14).scale(0.75, 1.45, 0.8).rotateZ(-0.8).rotateY(-a)
      .translate(r*x, 0.56 + 0.035 * Math.sin(14*i), r*z), [0x56692e, 0x344f35, 0x788541][i % 3]));
    if (i % 2) leaves.push(dye(new THREE.IcosahedronGeometry(0.065).translate(r*x, 0.7, r*z), i % 3 ? 0xefa52b : 0xd95232));
  }
  const flowers = join(leaves);
  const back = (x: number) => -56.1 + 0.052 * x * x, arch = (x: number) => 5.75 - 0.084 * x * x;
  for (let i = -5; i < 5; i++) {
    const a = i * 0.88, b = a + 0.88, y = arch(a), h = arch(b);
    const skin = new THREE.PlaneGeometry(1, 1), v = skin.attributes.position;
    v.setXYZ(0, a, y, back(a)); v.setXYZ(1, b, h, back(b)); v.setXYZ(2, a, y, -49.3); v.setXYZ(3, b, h, -49.3);
    skin.computeVertexNormals();
    p.push(dye(skin, linen), tube([a, y, -49.3], [b, h, -49.3], 0.13, zinc),
      tube([a, y, back(a)], [b, h, back(b)], 0.12, zinc), tube([a, y, back(a)], [a, y, -49.3], 0.066, iron));
    if (i % 2 === 0) bulbs.push(block(0.3, 0.09, 0.3, a, y - 0.09, -49.6, honey));
  }
  for (const s of sides) {
    for (const z of [-55, -49.7]) {
      p.push(dye(rod(0.16, 0.12, 4.85, s * 4, -0.45, z), zinc),
        lathe([[0.24, 0], [0.24, 0.43], [0.2, 0.5], [0.2, 0.94], [0.15, 1.02]], iron, 10).translate(s * 4, 0, z),
        dye(rod(0.18, 0.18, 0.13, s * 4, 3.36, z), iron),
        tube([s * 4, 2.9, z], [s * 2.64, arch(2.64), z], 0.08, iron));
    }
    p.push(block(0.18, 0.18, 6, 4.36 * s, 4.1, -52.25, zinc));
    // Trussed ridge over the grass. Narrow fabric panels leave the middle open to the sky.
    p.push(block(0.15, 0.18, 16.8, 6 * s, 3.6, -28.2, zinc),
      block(0.1, 0.12, 16.8, 3 * s, 4.48, -28.2, iron));
    for (const z of [-36.2, -28.2, -20.2]) {
      p.push(block(0.17, 4.1, 0.17, s * 6, 1.6, z, zinc),
        tube([s * 6, 2.62, z], [s * 4.4, 4.08, z], 0.057, iron),
        tube([s * 6, 3.58, z], [0, 5.4, z], 0.105, zinc));
    }
    for (const z of [-35.2, -28.2, -21.2]) p.push(block(6.47, 0.075, 2.65, 0, 0, 0, linen).rotateZ(-s * 0.294).translate(3 * s, 4.58, z));
    // Pairs of inward-facing spots beside the lawn.
    for (const z of [-43, -32, -21]) {
      const x = 8.6 * s;
      stone.push(block(0.86, 0.84, 0.86, x, 0.05, z, 0xbaafa0));
      p.push(flowers.clone().rotateY(s * pi / 2).translate(x, 0, z), dye(rod(0.19, 0.09, 7.5, x, 0.43, z), zinc),
        tube([x, 4, z], [x - 0.93 * s, 6.4, z], 0.065, zinc),
        tube([x - 0.93 * s, 6.4, z], [x, 7.9, z], 0.065, zinc),
        block(1.57, 0.067, 0.067, s * 9.33, 6.31, z, iron),
        block(1.57, 0.067, 0.067, s * 9.33, 3.95, z, iron));
      for (const [dx, y] of [[0, 7.9], [0.93, 6.4]]) {
        p.push(block(0.6, 0.27, 0.56, x - s * dx, y, z, iron));
        bulbs.push(block(0.43, 0.05, 0.41, x - s * dx, y - 0.15, z, honey));
      }
    }
  }
  p.push(block(0.15, 0.19, 16.8, 0, 5.4, -28.2, zinc));
}

function seats(p: Parts) {
  const chair: Parts = [];
  for (const s of sides) {
    chair.push(tube([s * 0.22, -0.24, -0.21], [s * 0.22, 0.94, 0.3], 0.019, iron),
      tube([s * 0.22, -0.24, 0.35], [s * 0.22, 0.48, -0.23], 0.019, iron));
  }
  for (let i = 0; i < 4; i++) chair.push(block(0.47, 0.035, 0.093, 0, 0.48, i * 0.11 - 0.17, bronze));
  for (let i = 0; i < 2; i++) chair.push(block(0.49, 0.1, 0.048, 0, 0.76 + i * 0.13, 0.23 + 0.05 * i, bronze));
  const seat = join(chair);
  const umbrella = lathe([[1.53, 2.27], [1.53, 2.38], [0.48, 2.73], [0.07, 2.9]], 0xd99a42, 8);
  for (const [x, z] of tables) {
    const y = z < -30 ? 0.17 : x < 0 ? 0.13 : 0.05;
    p.push(dye(rod(0.48, 0.48, 0.05, x, y + 0.72, z, 18), bronze), dye(rod(0.05, 0.045, 0.95, x, y - 0.22, z), iron));
    if (z < -30 || x > 0) {
      p.push(umbrella.clone().translate(x, y, z), dye(rod(0.039, 0.039, 2.24, x, y + 0.77, z), iron));
      for (let i = 0; i < 8; i++) p.push(tube([x, y + 2.77, z], [x + 1.5 * Math.cos(i * pi / 4), y + 2.36, z + 1.5 * Math.sin(i * pi / 4)], 0.02, iron));
    } else {
      p.push(dye(rod(0.04, 0.04, 2.2, x, y + 0.77, z), iron),
        lathe([[0.24, 1.32], [0.13, 1.89], [0.18, 2.35], [0.04, 2.9]], linen, 8).translate(x, y, z),
        dye(rod(0.143, 0.143, 0.09, x, y + 1.87, z), 0x98603b));
    }
    for (const s of sides) p.push(seat.clone().rotateY(s * 1.54 + x * 0.022).translate(x + 0.85 * s, y, z + s * 0.11));
  }
}

function pavilion(p: Parts, wood: Parts, bulbs: Parts) {
  // The south edge steps back towards the monument.
  const roof: P2[] = [[-8.5, 16], [9.4, 16.2], [9.4, 31.8], [-8.6, 33.3]];
  // Standing seams on the sheet roof, with timber rafters below.
  for (let i = -8; i <= 8; i++) {
    const x = 0.4 + i, d = 16.15 - i * 0.09;
    p.push(block(0.045, 0.055, d, x, 4.07, 16.36 + d / 2, 0x687b76));
    if (i % 2 === 0) wood.push(block(0.13, 0.18, d, x, 3.37, 16.36 + d / 2, 0x875733));
  }
  p.push(prism(roof, 3.56, 3.94, iron), prism(roof, 3.94, 4.05, 0x80928e),
    prism(rect(11.6, 8.4, 0.4, 24.5), -0.55, 1.1, 0x352e2a), prism(rect(11.9, 8.7, 0.4, 24.5), 1.1, 1.22, linen));
  wood.push(prism(roof, 3.45, 3.56, 0xb07445));
  for (const s of sides) {
    for (const z of [17.2, 31]) {
      const x = 0.4 + s * 8;
      p.push(block(0.26, 4, 0.26, x, 1.46, z, iron));
      wood.push(tube([x, 2.06, z], [x - s * 1.6, 3.48, z], 0.105, 0xbf8155));
    }
    for (let i = 0; i < 7; i++) {
      const x = 0.4 + i * 1.82 - 5.46;
      wood.push(block(0.11, 2.26, 0.15, x, 2.34, 24.5 + s * 3.8, 0xc38b58));
      if (i % 2) {
        p.push(dye(rod(0.025, 0.025, 0.72, x, 2.74, 24.5 + s * 4.6), iron), dye(rod(0.28, 0.06, 0.27, x, 2.51, 24.5 + s * 4.6), bronze));
        bulbs.push(dye(rod(0.21, 0.22, 0.095, x, 2.43, 24.5 + s * 4.6), honey));
      }
    }
    for (let i = 0; i < 12; i++) wood.push(block(0.92, 1.4, 0.065, i * 0.96 - 4.88, 0.31, 24.5 + s * 4.21, i % 3 ? 0xa6603e : 0x925335));
    for (let i = 0; i < 14; i++) {
      if (i === 6 || i === 7) continue;
      const z = 20.86 + i * 0.56;
      wood.push(block(0.15, 2.22, 0.42, 0.4 + s * 5.68, 2.33, z, 0xb47146),
        block(0.07, 1.45, 0.51, 0.4 + s * 5.81, 0.29, z, 0x874a32));
    }
    const x = 0.4 + s * 5.9;
    p.push(block(0.23, 3.89, 1.19, x, 1.5, 24.5, iron), block(0.07, 3.17, 1.02, x + s * 0.14, 1.16, 24.5, 0x42645e),
      block(0.045, 1.08, 0.7, x + s * 0.18, 1.91, 24.5, 0x253436),
      block(0.08, 0.05, 0.22, x + s * 0.21, 1.16, 24.81, zinc));
    // Foot rails below the serving windows.
    p.push(tube([-4.6, 0.56, 24.5 + s * 4.48], [5.4, 0.56, 24.5 + s * 4.48], 0.046, zinc));
    for (const x of [-4.5, 0.4, 5.3]) p.push(tube([x, 0.56, 24.5 + s * 4.48], [x, 0.56, 24.5 + s * 4.16], 0.042, iron));
    bulbs.push(block(11, 0.054, 0.04, 0.4, 1.06, 24.5 + s * 4.26, honey));
    p.push(block(12, 0.65, 0.28, 0.4, 3.14, 24.5 + s * 4.95, 0x234846));
  }
  // Painted lettering on the two fascia boards.
  const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
  c.width = 768; c.height = 96;
  ctx.fillStyle = '#fff4d8'; ctx.font = '600 72px Arial'; ctx.textAlign = 'center';
  ctx.fillText('B R I S A B A R', 384, 74);
  const letters = new THREE.Mesh(join(sides.map(s => new THREE.PlaneGeometry(4.7, 0.59).rotateY(s < 0 ? pi : 0).translate(0.4, 3.14, 24.5 + s * 5.11))),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  letters.userData.ownMap = true;
  const glass = made([block(10.5, 2.25, 6.4, 0.4, 2.34, 24.5, 0x527674)], 'glass');
  return group(glass, letters);
}

// An abstract bronze finial on a stepped stone shaft.
function marker(stone: Parts, metal: Parts) {
  const x = 7.5, z = 42, ring = (r: number) => ngon(r, 8, pi / 8, x, z);
  stone.push(prism(base, -0.65, 0.22, 0x888178), prism(ring(2.86), 0.22, 0.45, 0xafa693),
    prism(ring(2.64), 0.45, 0.7, 0xbab19b), prism(ring(2.32), 0.7, 2.6, 0x9d9687, ring(2.05)),
    prism(ring(2.26), 2.6, 2.95, 0xc4b89f), prism(ring(1.44), 2.95, 5.3, 0xa59b8f, ring(1.22)),
    prism(ring(1.55), 5.3, 5.7, 0xd2c5a8), prism(ring(1.07), 5.7, 10.6, 0xb8ae9b, ring(0.76)),
    prism(ring(1.06), 10.6, 11.05, 0xd9ccb3));
  metal.push(prism(ring(1.54), 2.95, 3.24, bronze), prism(ring(1.18), 5.7, 6.15, bronze),
    lathe([[0.78, 11.05], [0.78, 11.4], [0.4, 11.6], [0.6, 12.9], [0, 14.6]], bronze, 8).translate(x, 0, z));
  for (let i = 0; i < 4; i++) {
    const a = i * pi / 2, u = Math.cos(a + pi / 4), v = Math.sin(a + pi / 4);
    const at = (w: number) => rect(w, w, x + u * 2, z + v * 2);
    stone.push(prism(at(1.18), 0.22, 0.88, 0xa59d8f), prism(at(1.08), 0.88, 2.22, 0xb6ac9a, at(0.96)),
      prism(at(1.2), 2.22, 2.47, 0xd2c5a8));
    metal.push(lathe([[0.49, 2.47], [0.49, 2.64], [0.28, 2.7], [0.41, 3.07], [0.34, 3.42], [0, 3.74]], bronze, 8).translate(x + u * 2, 0, z + v * 2),
      block(1.21, 1.34, 0.17, 0, 1.66, 2.04, bronze).rotateY(a).translate(x, 0, z),
      dye(rod(0.35, 0.35, 0.1, 0, -0.05, 0, 16).rotateX(pi / 2).translate(0, 1.7, 2.14).rotateY(a), 0xa49462).translate(x, 0, z));
  }
}

function campus() {
  const stone: Parts = [], p: Parts = [], wood: Parts = [], bulbs: Parts = [], metal: Parts = [];
  const { pool, drops, flow } = fountain(stone), kiosk = pavilion(p, wood, bulbs);
  lawn(p, bulbs, stone); seats(p); marker(stone, metal);
  const o = group(pool, drops, kiosk, banners(), made(stone, 'stone'), made(p, 'paint'), made(wood, 'wood'), made(metal, 'copper'), lights(bulbs, honey));
  o.userData.flow = flow;
  return o;
}

export default [
  { name: 'Campus Martius', lat: 42.331553, lon: -83.046553, look: 359.5, clear: 3,
    spots: [[0.4, 24.7, 3], [0, -28.2, 3], [0.1, -52.5, 3]],
    frontage: { width: 18, noParking: 12.8, free: [[0, 0, 12.8], [0, -26, 10], [0, -41, 10]],
      lights: [[0, 3, 0, 65, 15, 0, 0, 0.48, 0.83, 1], [0.4, 3, 30, 60, 12, 0, 0, 1, 0.62, 0.3],
        [-8.6, 6.3, -43, 85, 17, 0, 0, 1, 0.81, 0.52], [8.6, 6.3, -21, 85, 17, 0, 0, 1, 0.81, 0.52]] },
    body: [basin, counter, base, ...posts.map(([x, z, r]) => rect(2 * r, 2 * r, x, z)), ...tables.map(([x, z]) => rect(2.3, 1, x, z))],
    build: campus, move(o, time, night) { o.userData.flow(time, night); shine(o, night, 2.1); flood(o, night, 0xffdeaf, 0.38, 8); } },
] satisfies Landmark[];
