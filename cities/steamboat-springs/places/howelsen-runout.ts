import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { originAt, tileSize } from '../../../src/shared/geo';

const lat = 40.4834964, lon = -106.8391684;

// The two open pairs of rails in landmarks.ts are called HS100 and HS75 there. Measure
// downhill from the red jumper's take-off. The other centre lies 16.9 m to his right.
// Below the rails ease back to the mapped HS75 and HS45 lines and their flared outlines.
const groom = /* glsl */ `
  uniform float night;
  varying vec2 hill;
  varying vec3 eye;

  // One pair of skis. A blue cut with a little ridge of loose snow on the sunward side.
  float skis(float x, float d, float start, float turn, float stop) {
    float t = smoothstep(start, stop, d);
    float offset = x - turn*t*t + .14*sin(.13*d + turn);
    float worn = .8 + .2*sin(.43*d - turn);
    float r = abs(offset) - (.16 + .08 * t);
    float w = .052 + .5 * fwidth(offset);
    float depth = .052 * worn / w;
    float lip = abs(abs(offset + .079) - (.16 + .08 * t));
    return smoothstep(start, start+6., d) * (1. - smoothstep(stop-9., stop, d))
      * depth * (.19 * (1.-smoothstep(0., 1.4*w, lip)) - .39 * (1.-smoothstep(.25*w, 1.5*w, abs(r))));
  }

  void main() {
    float d = hill.y;
    float wide = mix(16.9, 13.02 + .031*(d-137.51), smoothstep(79., 137.51, d));
    float small = (-1.12 + .093*(d-134.36)) * smoothstep(87., 134.36, d);
    bool big = hill.x > mix(small, wide, .45);
    float x = hill.x - (big ? wide : small);
    float end = big ? 203. : 187.;
    float width = big ? mix(4.3, 6.4, smoothstep(18., 78., d)) : mix(4., 5.05, smoothstep(52., 107., d));
    width -= 1.3*smoothstep(143., end, d);
    float run = big ? d : d+31.;
    float pass = x + .12*sin(run*.09) + .032*sin(run*.27);
    float span = big ? 4.26 : 3.1;
    float lane = pass / span;
    float join = (fract(lane) - .5) * span;
    float fade = big ? smoothstep(19., 55., d) : smoothstep(71., 89., d-.85*x);
    fade *= 1.-smoothstep(end-22., end, d + .42*x*x + 4.*sin(2.*lane));
    fade *= 1.-smoothstep(width-1.6, width, abs(pass) + .08*sin(run*1.4) + .17*sin(run*.33+lane));

    // The comb fades into the broader passes as soon as its teeth get smaller than a pixel.
    float rib = pass * 13.;
    // At night the floodlight already supplies the fine ribs. Two combs would make a grid.
    float teeth = cos(6.283185*rib) * (1.-smoothstep(.17, .5, fwidth(rib))) * (1.-night);
    float shine = 1. - abs(normalize(eye).y);
    float tone = .08*cos(lane*3.14 + .35*sin(run*.13)) + teeth*(.06 + .018*sin(run*.69+lane))
      - .2 * (1.-smoothstep(.01, .23, abs(join)))
      + .19 * (1.-smoothstep(.01, .24, abs(join+.21)));
    tone += skis(x+.82, d, 69., big ? -3.1 : -1.5, end-21.)
          + skis(x-.06, d, 62., big ? 1.1 : 3., end-9.)
          + .84*skis(x-1., d, 82., big ? 3.8 : -2.9, end-34.);
    vec3 change = vec3(-.26,-.19,-.11) + .09*shine + tone*vec3(1.1,1.,.83);
    gl_FragColor = vec4(fade*change, 0.);
  }
`;

// The same corners and diagonal as the terrain. The raised knoll above the landing hides
// the uphill end. One draw modulates the existing snow, including its shadows and floodlight.
function snow() {
  const o = originAt(lat, lon), n = 2 ** 21, cell = tileSize(o, 21); // 128 steps per zoom 14 tile
  const a = 39 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), cols = 14;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = -6; j <= 9; j++) for (let i = 0; i < cols; i++) {
    const x = (i - 7 - o.x * n % 1) * cell, z = (j - o.y * n % 1) * cell;
    const across = 13.02 + c * x + s * z, along = 137.51 + s * x - c * z, k = pos.length / 3;
    pos.push(x, 0, z); uv.push(across, along);
    // Only cells meeting the two strips. Across increases towards both east and south.
    if (i + 1 < cols && j < 9 && across > -7 - cell * (s + c) && across < 25 && along > 7 && along < 215)
      index.push(k, k + cols, k + 1, k + 1, k + cols, k + cols + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const m = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec2 hill;
      varying vec3 eye;
      void main() {
        hill = uv;
        eye = cameraPosition - (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: groom, uniforms: { night: { value: 0 } },
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1.2, polygonOffsetUnits: -16,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 8.4;
  return new THREE.Group().add(mesh);
}

export default [{
  name: 'Howelsen landing snow', lat, lon, build: snow,
  fit(o, land) {
    const g = (o.children[0] as THREE.Mesh).geometry, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = land(o.position.x + p.getX(i), o.position.z + p.getZ(i));
      if (y !== null) p.setY(i, y - o.position.y);
    }
    p.needsUpdate = true; g.computeBoundingSphere();
  },
  visit(o, _time, night, _x, _z, world) {
    const m = o.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    m.visible = world.region.snow > 0;
    m.material.uniforms.night.value = night;
    return false;
  },
}] satisfies Landmark[];
