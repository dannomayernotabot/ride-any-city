import * as THREE from 'three';
import { patch } from '../../scene/materials';
import { dye, join, type P3, type Parts } from '../kit';

// A whole drive-in is a handful of draws: one mesh of everything solid, one of everything with letters on it, one of glass.
// Each part carries what the shader needs to know: how much it shines by day and by night, how rough it is, and its pattern.

/** Patterns that the shader draws. A tile has sharp joints from close by. Farther off each point of the picture adds up what lies in it, so the dots stay to be seen from across the street. */
const SKINS = { plain: 0, /** Pinkish tiles of 5 cm with orange and white dots. */ dots: 1, /** Tiles of 2.5 cm in all colours. */ mosaic: 2, /** Small tiles of the part's own colour. */ edge: 3, /** Long flat bricks of the part's own colour. */ brick: 4, /** Floor tiles of 15 cm. */ floor: 5, plaster: 6, /** Sheet metal with a raised seam every 42 cm along x. */ seams: 7, /** Steel that was rubbed in one direction. */ brushed: 8, /** A clipped hedge. */ leaves: 9, /** Broadway sidewalk mosaic. */ strip: 10 } as const;
export interface Finish { /** Light of its own, in parts of its colour. */ day?: number; night?: number; rough?: number; metal?: number; skin?: keyof typeof SKINS }

/** Parts of the kit, finished. at: how much of its own light a point has, for a room that is brighter below its lamps. */
export function as({ day = 0, night = 0, rough = 0.55, metal = 0, skin = 'plain' }: Finish, parts: Parts, at?: (x: number, y: number, z: number) => number): Parts {
  for (const g of parts) {
    const p = g.attributes.position, stuff = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const k = at?.(p.getX(i), p.getY(i), p.getZ(i)) ?? 1, j = i * 4;
      stuff[j] = day * k; stuff[j + 1] = night * k; stuff[j + 2] = rough; stuff[j + 3] = metal;
    }
    g.setAttribute('stuff', new THREE.BufferAttribute(stuff, 4));
    g.setAttribute('skin', new THREE.BufferAttribute(new Float32Array(p.count).fill(SKINS[skin]), 1));
  }
  return parts;
}
/** A flat piece with a picture on it: four corners, from the lower left one to the right and round, and its place on the sheet (0 to 1, from the upper left corner). */
export function card(a: P3, b: P3, c: P3, d: P3, [u, v, w, h]: [number, number, number, number], colour = 0xffffff): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.computeVertexNormals(); dye(g, colour);
  g.setAttribute('uv', new THREE.Float32BufferAttribute([u, 1 - v - h, u + w, 1 - v - h, u + w, 1 - v, u, 1 - v - h, u + w, 1 - v, u, 1 - v], 2));
  return g;
}

const lin = (hex: number) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
const BLUE = lin(0x506a92), CREAM = lin(0xd2cbbb), BROWN = lin(0x66534d);
const PATTERNS = /* glsl */ `
  varying vec3 vAt, vOut; varying vec4 vStuff; flat varying float vSkin;
  /** The border in the sidewalk, 14 tiles wide: steps of cream from both sides with blue between their tips, then a brown band, again and again. */
  vec3 weave(vec2 p) {
    vec2 q = p / (.30 / 14.), id = floor(q), f = abs(fract(q) - .5); float i = abs(mod(id.x, 12.) - 5.5) - .5, j = min(id.y, 13. - id.y), step_ = j > 5.5 ? 0. : 3. - floor((j - 1.) * .5);
    vec3 t = j < .5 ? ${BLUE} : i < step_ ? ${CREAM} : i < 3. ? ${BLUE} : ${BROWN};
    return mix(${lin(0x8c8880)}, t * (.88 + .24 * h21(id)), step(max(f.x, f.y), .463));
  }
  /** How much of the stretch of width w around x lies in the bands of this breadth that begin at from and come back after every. Exact at any distance, so nothing flickers. */
  float bands(float x, float w, float from, float breadth, float every) {
    vec2 q = (x - from + vec2(-.5, .5) * w) / every; float l = breadth / every; q = floor(q) * l + min(fract(q), l); return (q.y - q.x) * every / w;
  }
  /** How much of a point of the picture is tile and not joint. w: how wide and high the point is, id: which tile it is, soft: how small a tile is in the picture. */
  float tiled(vec2 p, vec2 size, float gap, vec2 w, out vec2 id, out float soft) {
    id = floor(p / size); soft = smoothstep(.22, .6, max(w.x, w.y) / min(size.x, size.y));
    return (1. - bands(p.x, w.x, -gap * .5, gap, size.x)) * (1. - bands(p.y, w.y, -gap * .5, gap, size.y));
  }
  /** One tile of a pattern of six by six, counted in tiles. */
  float dot_(vec2 p, vec2 w, vec2 at) { return bands(p.x, w.x, at.x, 1., 6.) * bands(p.y, w.y, at.y, 1., 6.); }`;
const BODY = /* glsl */ `
  vec3 tone = diffuseColor.rgb * vColor.rgb, sGlow = vec3(0.), w = abs(vOut); float sRough = vStuff.z, sMetal = vStuff.w, what = floor(vSkin + .5), soft = 0.;
  vec2 mUv = w.y > .8 ? vAt.xz : vec2(w.x > w.z ? vAt.z : vAt.x, vAt.y), id = vec2(0.); vec2 wide = max(abs(dFdx(mUv)) + abs(dFdy(mUv)), vec2(5e-4)); float px = max(length(dFdx(mUv)), length(dFdy(mUv))), big = fbm(mUv * .7 + 3.);
  if (what > .5 && what < 1.5) {
    float on = tiled(mUv, vec2(.05), .004, wide, id, soft); vec2 p = mUv / .05, w = wide / .05;
    vec3 t = mix(${lin(0xb39b90)} * mix(.93 + .14 * h21(id), 1., soft), ${lin(0xe8601a)}, dot_(p, w, vec2(0.))); t = mix(t, ${lin(0xf4f0e6)}, dot_(p, w, vec2(3., 0.)) + dot_(p, w, vec2(1., 3.)));
    tone = mix(${lin(0x8f8078)}, t, on); sRough = .3 + .4 * (1. - on);
  } else if (what > 1.5 && what < 2.5) {
    float on = tiled(mUv, vec2(.0254), .0026, wide, id, soft), k = h21(id + 5.);
    vec3 t = k < .46 ? ${lin(0xb08a6c)} : k < .66 ? ${lin(0xd8c6a4)} : k < .8 ? ${lin(0xc9683a)} : k < .92 ? ${lin(0x8c4632)} : ${lin(0x7d8790)};
    tone = mix(${lin(0x9a8a7a)}, mix(t * (.88 + .24 * h21(id)), ${lin(0xa97c5e)}, soft), on); sRough = .32 + .4 * (1. - on);
  } else if (what > 2.5 && what < 3.5) {
    float on = tiled(mUv, vec2(.0254), .0022, wide, id, soft); tone = mix(tone * .3 + ${lin(0xf0b48c)} * .7, tone * mix(.84 + .32 * h21(id), 1., soft), on); sRough = .28 + .4 * (1. - on);
  } else if (what > 3.5 && what < 4.5) {
    vec2 p = mUv; p.x += .145 * mod(floor(p.y / .064), 2.); float on = tiled(p, vec2(.29, .064), .009, wide, id, soft), some = vnoise(vec2(p.x / .6, p.y / .13));
    // Single bricks get too small to be seen, but the wall never becomes one flat colour: darker and paler ones lie in patches and courses.
    tone = mix(${lin(0xc4b2a4)}, tone * mix(.72 + .56 * h21(id), .72 + .56 * some, soft), on) * (.88 + .24 * big); sRough = .85;
  } else if (what > 4.5 && what < 5.5) { float on = tiled(mUv, vec2(.15), .008, wide, id, soft); tone *= mix(.55, mix(.88 + .24 * h21(id), 1., soft), on); sRough = .34; }
  else if (what > 5.5 && what < 6.5) { tone *= .86 + .28 * big; sRough = .9; }
  else if (what > 6.5 && what < 7.5) { float f = abs(fract(vAt.x / .42) - .5) * .42; tone *= mix(1.12 - .5 * smoothstep(.0, .02 + px, .21 - f) * (1. - smoothstep(.02, .05 + px, .21 - f)), 1., smoothstep(.05, .2, px)) * (.92 + .14 * big); }
  else if (what > 9.5) {
    // Eight looks inside each point of the picture, so that the bands stay to be seen far down the street.
    vec2 gx = dFdx(mUv), gy = dFdy(mUv); vec3 t = vec3(0.);
    for (int k = 0; k < 8; k++) { float q = float(k); t += weave(mUv + gx * ((q + .5) / 8. - .5) + gy * (fract(q * .618 + .3) - .5)); }
    vec3 mean = ${lin(0x8c8880)} * .14 + (13. * ${BLUE} + 11. * ${CREAM} + 18. * ${BROWN}) / 42. * .86;
    tone = mix(t / 8., mean, smoothstep(.09, .3, abs(gx.x) + abs(gy.x))) * (.77 + .32 * big) * (1. - .36 * uWet); sRough = mix(sRough, .4, uWet);
  }
  else if (what > 8.5) { // small pointed sprays that lie over each other, dark at the foot and light at the tip
    float k = 0.;
    for (int i = 0; i < 3; i++) {
      vec2 q = mUv / vec2(.036, .085) + vec2(.5, .333) * float(i); float c = floor(q.x); q.y += h21(vec2(c, float(i))); vec2 f = fract(q);
      k = max(k, smoothstep(0., .16, .56 * (1. - f.y) - abs(f.x - .5)) * (.25 + f.y) * (.8 + .4 * h21(vec2(c, floor(q.y)))));
    }
    tone *= mix(.42 + 1.1 * k, 1., smoothstep(.006, .022, px));
  }
  else if (what > 7.5) { // hair lines a millimetre apart that hardly change the colour, only how sharp the light lies on it. Broad stripes would look like planks.
    float s = mix(vnoise(vec2(mUv.x * 1.3, mUv.y * 1100.)), .5, smoothstep(.0004, .0016, wide.y)); tone *= .975 + .05 * s; sRough += .1 * (s - .5) + .05 * (big - .5);
    // A sheet mirrors the street softly: dark below, bright where the sky is.
    vec3 V = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz), N = normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz); if (dot(N, V) < 0.) N = -N; vec3 r = reflect(-V, N); r.y += .16 * (s - .5);
    sGlow = street_(r) * tone * .3;
  }
  else tone *= .95 + .1 * big;
  // Rain stands on whatever looks up under the open sky.
  sRough = mix(sRough, .16, uWet * step(.8, vOut.y) * step(3., vAt.y) * .7);
  diffuseColor.rgb = tone; 
  // Old tubes at night are a little yellow.
  sGlow += tone * mix(vStuff.x, vStuff.y, uNight) * mix(vec3(1.), vec3(1.07, .93, .74), uNight);`;
const made = (map?: THREE.Texture) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.8, map: map ?? null }), 'drive-in', ['attribute vec4 stuff; attribute float skin; varying vec3 vAt, vOut; varying vec4 vStuff; flat varying float vSkin;', 'vAt = position; if (skin > 9.5) vAt.xz = uv; vOut = normal; vStuff = stuff; vSkin = skin;'], [PATTERNS, BODY, '']);
/** Panes one sees through: a little of what is in front of them, and more of it from the side. */
const glazed = () => patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true, roughness: 0.1 }), 'drive-in glass', ['varying vec3 vOut;', 'vOut = normal;'], ['varying vec3 vOut;', /* glsl */ `
  float sRough = .1, sMetal = 0.; vec3 sGlow = vec3(0.), V = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz), N = normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz); if (dot(N, V) < 0.) N = -N;
  float edge = .05 + .8 * pow(1. - clamp(dot(N, V), 0., 1.), 4.), veil = clamp(edge + .05, 0., .9); vec3 seen = (mirrored(reflect(-V, N), 3., 1.) * edge + vColor.rgb * .05 * uLow) / veil; diffuseColor.rgb = vec3(0.);`, ''],
  (s) => s.replace('#include <opaque_fragment>', 'outgoingLight = seen; diffuseColor.a = veil;\n#include <opaque_fragment>'));

// All places of the chain share them. Whoever closes the city gives them back to the card, and they are made ready again for the next one.
const kept: { solid?: THREE.Material; glass?: THREE.Material; sheet?: THREE.Material } = {};
export function solid(parts: Parts): THREE.Mesh {
  const o = new THREE.Mesh(join(parts), (kept.solid ??= made())); o.castShadow = o.receiveShadow = true; return o;
}
/** Everything with letters or pictures on it, from one sheet. */
export function printed(parts: Parts, map: () => THREE.Texture): THREE.Mesh {
  const o = new THREE.Mesh(join(parts), (kept.sheet ??= made(map()))); o.receiveShadow = true; return o;
}
export function glass(parts: Parts): THREE.Mesh { return new THREE.Mesh(join(parts), (kept.glass ??= glazed())); }

/** The border follows the sidewalk. Its own coordinates keep the tile rows straight through the bends. */
export function strip() {
  const line=[[-17,-13.43],[17,-13.81]]; // just inside the back edge of the sidewalk
  const pos:number[]=[], uv:number[]=[], index:number[]=[];
  for(let i=1;i<line.length;i++) {
    const [l,a]=line[i-1], [r,b]=line[i], n=Math.ceil((r-l)/.5);
    for(let j=i===1?0:1;j<=n;j++) {
      const x=l+(r-l)*j/n, z=a+(b-a)*j/n, k=pos.length/3;
      pos.push(x,0,z-.15,x,0,z+.15); uv.push(x,0,x,.3);
      if(k) index.push(k-2,k-1,k,k,k-1,k+1);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setIndex(index); g.computeVertexNormals();
  g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(pos.length).fill(1),3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  as({skin:'strip',rough:.91},[g]);
  // One step above walk (4 in world.ts). Keep this offset off the shared solid material.
  const m=made();
  Object.assign(m,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-30});
  const o=new THREE.Mesh(g,m); o.name='strip'; o.receiveShadow=true; return o;
}
