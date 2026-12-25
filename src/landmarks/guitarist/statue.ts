import * as THREE from 'three';
import { NOISE, world } from '../../scene/materials';
import { type Piece, unpack } from '../../scene/pack';
import { NEARER } from '../../scene/shade';
import type { Model, Site } from '../corner';
import { Fans } from './fans';
import { riff } from './riff';

interface Lod { count: number; tris: number; pos: Piece; nor: Piece; index: Piece; tone?: Piece; wear?: Piece; open?: Piece }
interface Statue { figure: Lod[]; rock: Lod[]; gifts: Lod[]; top: number; /** Outlines of the rock at the pavement and on top. */ plan: Record<'foot' | 'rim', [number, number][]> }

/** From the model's frame to metres east and south of the statue, as its landmark is turned. */
const LOOK = 235 * Math.PI / 180, GRID = `mat2(${Math.cos(LOOK).toFixed(6)}, ${Math.sin(LOOK).toFixed(6)}, ${(-Math.sin(LOOK)).toFixed(6)}, ${Math.cos(LOOK).toFixed(6)})`;

/** What a mirror sees of the lit shop behind him: p in metres east, up and south of the statue, r the way the light comes from, soft how blurred. */
const SHOP = /* glsl */ `
float shopLight(vec3 p, vec3 r, float soft) {
  if (r.x < .04) return 0.;
  float t = (1.8 - p.x) / r.x; vec2 q = p.zy + r.zy * t; float e = .03 + soft * t; if (t > 24.) return 0.;
  // Bays of six metres between the piers, a sill at knee height, a red band above the glass and thin posts in it.
  float bay = abs(fract((q.x + 3.) / 6.3) - .5) * 6.3, high = smoothstep(.6 - e, .6 + e, q.y) * (1. - smoothstep(3.6 - e, 3.6 + e, q.y));
  float post = abs(fract((q.x + 3.) / 2.1 + .5) - .5) * 2.1, bar = abs(q.y - 3.05);
  return high * (1. - smoothstep(2.85 - e, 2.85 + e, bay)) * (.25 + .75 * smoothstep(.0, .05 + e, min(post, bar) - .02)) * (.55 + .45 * smoothstep(1., 3.4, q.y)) * smoothstep(.04, .5, r.x) * (1. - smoothstep(14., 17., abs(q.x)));
}`;

function bronze() {
  const m = new THREE.MeshStandardMaterial({ metalness: .78, roughness: .55 });
  m.customProgramCacheKey = () => 'broadway-bronze';
  m.onBeforeCompile = s => {
    s.uniforms.uRain = world.wet; s.uniforms.uDusk = world.night;
    const vary = 'varying vec3 vBronze; varying vec2 vSurface;\n';
    s.vertexShader = vary + 'attribute float wear, sky;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvBronze = position; vSurface = vec2(wear, sky);');
    s.fragmentShader = vary + NOISE + SHOP + 'uniform float uRain, uDusk;\n' + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        float sky = vSurface.y, rubbed = vSurface.x, closeUp = 1. - smoothstep(6., 21., length(vViewPosition));
        vec3 p = vBronze;
        float grain = vnoise((p.xy + p.z * vec2(.61,-.72)) * 67.) - .5;
        float run = vnoise(vec2(dot(p.xz,vec2(43.,-32.)), p.y * 3. + .12 * grain));
        float green = smoothstep(.73,.92,run) * (1.-sky) * closeUp;
        vec3 dull = mix(vec3(.008,.014,.010),vec3(.090,.087,.064),sky) * (1. + .28 * grain * closeUp);
        dull += green * vec3(.07,.16,.115);
        diffuseColor.rgb = mix(dull,vec3(.46,.27,.105),rubbed) * (1. - .12 * uRain);
        float roughnessFactor = mix(roughness,.24,rubbed) * (1. - .36 * uRain);
      `)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        float off = smoothstep(2.5, 8., length(vViewPosition));
        reflectedLight.indirectDiffuse *= (.15 + .85 * sky) * (1. - .45 * uDusk * mix(.3, 1., off));
        reflectedLight.indirectSpecular *= (.09 + .91 * sky * sky) * (1. - .66 * uDusk * mix(.55, 1., off));`)
      // At night he is a dark figure before a bright window. The light of the shop runs along his edges and in the hollows of the cloth.
      .replace('#include <opaque_fragment>', `
        if (uDusk > .01) {
          vec3 eye = normalize(vViewPosition), ray = (vec4(reflect(-eye, normal), 0.) * viewMatrix).xyz, at = vec3(0., vBronze.y, 0.);
          at.xz = ${GRID} * vBronze.xz;
          float rim = pow(1. - clamp(dot(normal, eye), 0., 1.), 4.);
          outgoingLight += uDusk * (.12 + .88 * sky) * (vec3(1.,.79,.52) * shopLight(at, ray, roughnessFactor * .34) * mix(.55, 1., off) * (diffuseColor.rgb * 1.5 + rim * mix(vec3(.17,.14,.09), vec3(.4), off)) + .016 * diffuseColor.rgb);
        }
        #include <opaque_fragment>`);
  };
  return m;
}

/** The grain of granite as a small picture that repeats: every crystal is a cell of its own, pale feldspar, grey quartz or black mica. Red: how bright, green: how high. */
function* crystals(): Generator<void, THREE.DataTexture> {
  const n = 256, k = 64, size = n / k, out = new Uint8Array(n * n * 4), cell = new Float32Array(k * k * 7);
  let seed = 77; const luck = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < cell.length; i += 7) {
    const kind = luck(), v = luck();
    cell.set([luck() * size, luck() * size, kind < .15 ? .22 + .1 * v : kind < .5 ? .5 + .14 * v : .76 + .22 * v, (kind < .15 ? -1 : kind < .5 ? .2 : .8) * v, kind < .15 ? .2 : .35 + .5 * v, (luck() - .5) * .2, (luck() - .5) * .2], i);
  }
  for (let y = 0; y < n; y++) {
    if (y % 8 === 7) yield;
    for (let x = 0; x < n; x++) {
      const cx = Math.floor(x / size), cy = Math.floor(y / size); let first = 1e9, next = 1e9, c = 0, u = 0, v = 0;
      for (let q = 0; q < 9; q++) {
        const a = cx + q % 3 - 1, b = cy + Math.floor(q / 3) - 1, i = ((b & 63) * k + (a & 63)) * 7, dx = x - a * size - cell[i], dy = y - b * size - cell[i+1], d = Math.sqrt(dx * dx + dy * dy) - cell[i+3];
        if (d < first) { next = first; first = d; c = i; u = dx; v = dy; } else if (d < next) next = d;
      }
      const seam = Math.min(1, (next - first) / .8), o = (y * n + x) * 4;
      out[o] = 255 * cell[c+2] * (.86 + .14 * seam); out[o+1] = 255 * Math.min(1, Math.max(0, (cell[c+4] + u * cell[c+5] + v * cell[c+6]) * (.55 + .45 * seam))); out[o+3] = 255;
    }
  }
  const t = new THREE.DataTexture(out, n, n);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return t;
}

/** Rough granite. Rain and night make it dark, or it would outshine him. */
function granite(grain: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94, envMapIntensity: .35 });
  m.customProgramCacheKey = () => 'broadway-granite';
  m.addEventListener('dispose', () => grain.dispose());
  m.onBeforeCompile = s => {
    s.uniforms.uRain = world.wet; s.uniforms.uDusk = world.night; s.uniforms.tGrain = { value: grain };
    const vary = 'varying vec3 vStone, vSide;\n';
    s.vertexShader = vary + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStone = position; vSide = normal;');
    s.fragmentShader = vary + NOISE + /* glsl */ `uniform float uRain, uDusk; uniform sampler2D tGrain;
      // Three slices through the block, mixed by the way the surface faces.
      vec2 grained(vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(6.)); w /= w.x + w.y + w.z; p *= 2.7; return texture2D(tGrain, p.zy).rg * w.x + texture2D(tGrain, p.xz + .31).rg * w.y + texture2D(tGrain, p.xy + .67).rg * w.z; }
      ` + s.fragmentShader
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec2 crystal = grained(vStone, normalize(vSide));
        diffuseColor.rgb *= (.9 + .2 * vnoise(vStone.xy * 11. + vStone.z * vec2(7., -9.))) * (.2 + 1.18 * crystal.x);
        float wetted = uRain * (.72 + .28 * smoothstep(-.2, .7, vSide.y)); diffuseColor.rgb *= 1. - .5 * wetted;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness - .42 * wetted * smoothstep(-.1, .8, vSide.y) - .2 * (1. - crystal.x);')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        { vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), u = cross(b, normal), v = cross(normal, a); float d = dot(a, u), h = crystal.y * .0014;
          normal = normalize(abs(d) * normal - sign(d) * (dFdx(h) * u + dFdy(h) * v)); }`)
      // Beside a grey pavement and a cream wall a stone is not lit by the blue sky alone.
      .replace('#include <aomap_fragment>', /* glsl */ `#include <aomap_fragment>
        { const vec3 k = vec3(.3, .59, .11); vec3 own = diffuseColor.rgb / max(dot(diffuseColor.rgb, k), .001) * vec3(1.05, .99, .95);
          reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, dot(reflectedLight.indirectDiffuse, k) * own, .84) * mix(1.12, .5, uDusk);
          reflectedLight.indirectSpecular = vec3(dot(reflectedLight.indirectSpecular, k)) * mix(1., .55, uDusk);
          vec3 to = vStone - vec3(.236, .11, -.672); reflectedLight.indirectDiffuse += uDusk * diffuseColor.rgb * vec3(1., .5, .19) * .012 / (dot(to, to) + .012); }`);
  };
  return m;
}

/** Flowers, picks and the candle. Its flame and the wax below it glow. */
function presents() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => 'broadway-gifts';
  m.onBeforeCompile = s => {
    s.uniforms.uDusk = world.night; s.uniforms.uNow = world.time;
    s.vertexShader = 'attribute float glow; varying float vGlow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = 'varying float vGlow; uniform float uDusk, uNow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance += vGlow * vec3(1., .54, .17) * (.4 + 1.3 * uDusk) * (.86 + .1 * sin(uNow * 11.) + .07 * sin(uNow * 17.3 + 1.));');
  };
  return m;
}

export async function statue() {
  const { head, view } = await unpack<Statue>(new URL('../../assets/seattle/guitarist.bin', import.meta.url).href);
  function* shape(l: Lod, metal: boolean, gift = false) {
    const g = new THREE.BufferGeometry(), raw = view(Int16Array, l.pos), pos = new Float32Array(raw.length);
    const open = l.open && view(Uint8Array, l.open);
    for (let i = 0; i < pos.length; i++) pos[i] = raw[i] / 8192;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(view(Int8Array, l.nor), 3, true));
    g.setIndex(new THREE.BufferAttribute(view(Uint16Array, l.index), 1));
    if (metal) {
      g.setAttribute('wear', new THREE.BufferAttribute(l.wear ? view(Uint8Array, l.wear) : new Uint8Array(l.count), 1, true));
      g.setAttribute('sky', new THREE.BufferAttribute(open ?? new Uint8Array(l.count).fill(255), 1, true));
    } else {
      const tone = l.tone && view(Uint8Array, l.tone), rgb = new Float32Array(pos.length), c = new THREE.Color();
      for (let j = 0; j < l.count; j++) {
        if (j && j % 4096 === 0) yield;
        const i = j * 3;
        if (tone) c.setRGB(tone[i] / 255, tone[i+1] / 255, tone[i+2] / 255, THREE.SRGBColorSpace);
        else c.set(0x9b9c94);
        c.multiplyScalar(open ? .25 + .75 * open[j] / 255 : 1).toArray(rgb, i);
      }
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      if (gift) g.setAttribute('glow', new THREE.BufferAttribute(Uint8Array.from({ length: l.count }, (_, j) => { const k = tone!.subarray(j * 3, j * 3 + 3).join(); return k === '252,176,64' ? 255 : k === '248,204,120' ? 90 : k === '212,204,184' ? 38 : 0; }), 1, true));
    }
    return g;
  }
  return function* build(site: Site): Model {
    const object = new THREE.Group(), metal = bronze(), stone = granite(yield* crystals()), paper = presents();
    const figure: THREE.Mesh[] = [], rock: THREE.Mesh[] = [], gifts: THREE.Mesh[] = [];
    for (const l of head.figure) { figure.push(new THREE.Mesh(yield* shape(l, true), metal)); yield; }
    for (const l of head.rock) { rock.push(new THREE.Mesh(yield* shape(l, false), stone)); yield; }
    for (const l of head.gifts) { gifts.push(new THREE.Mesh(yield* shape(l, false, true), paper)); yield; }
    object.add(...figure, ...rock, ...gifts);
    object.position.y = site.ground(0, 0);
    const fans = new Fans(site), music = riff();
    object.userData.hear = music.hear;
    metal.addEventListener('dispose', music.stop);
    for (const m of [...figure, ...rock]) m.receiveShadow = m.castShadow = true;
    for (const m of gifts) m.receiveShadow = true;
    // Let the middle casting stand in for the fine one in the two nearby shadow maps.
    const cheaper = head.figure[1].tris < head.figure[0].tris * .7;
    figure[0].castShadow = !cheaper;
    // Two circles side by side are nearly as wide and as deep as the rock.
    const reach = (k: number) => Math.max(...head.plan.foot.map(p => Math.abs(p[k]))), deep = reach(1), apart = Math.max(0, reach(0) - deep);
    let level = -1;
    const move = (_t: number, _night: number, x: number, z: number) => {
      const d = Math.hypot(x, z);
      object.visible = d <= 200;
      if (!object.visible) return;
      const next = d < (level === 0 ? 13 : 12) ? 0 : d < (level === 1 ? 42 : 40) ? 1 : 2;
      if (next !== level) {
        level = next;
        const shadow = !level && cheaper;
        figure[1].layers.set(shadow ? NEARER : 0);
        for (let i = 0; i < 3; i++) {
          figure[i].visible = i === level || (i === 1 && shadow);
          rock[i].visible = i === level;
        }
      }
      gifts[0].visible = level === 0; gifts[1].visible = level > 0 && d <= 45;
      site.solid(-apart, 0, deep); site.solid(apart, 0, deep);
      fans.solid();
    };
    return { object, move };
  };
}
