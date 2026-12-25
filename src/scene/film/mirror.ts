// What stands above wet streets and puddles shows in them. Open water has waves and a mirror of its own, see water.ts. For one point in four that shines, the line of sight
// is thrown back and followed through the depth picture, and where it meets something that is looked up in the last finished picture, which already has its air and
// its smooth edges. Where it leaves the picture or goes behind something nothing is known, and the mirrored sky that the surface was drawn with stays. The surfaces
// leave their slope and gloss in the marks, see marks.ts. This is no step of its own: touch.ts does it along with the shade, because each shader makes the first visit longer.

/** What a point sees in the wet ground. at: the point in the picture, p: in front of the camera, m: its mark. rgb: what is mirrored, times how sure that is. a: the same alone, and one more for points that were looked at. */
export const LOOK = /* glsl */ `
uniform highp sampler2D tMark; uniform sampler2D tWas; uniform mat4 uPast; uniform float uSteps, uBase;
float deep(vec2 uv) { return texelFetch(tDepth, clamp(ivec2(uv * uIn), ivec2(0), ivec2(uIn) - 1), 0).x; }
vec4 mirror_(vec2 at, vec3 p, vec4 m, vec3 luck) {
  const vec4 NONE = vec4(0., 0., 0., 1.); vec3 way = normalize(p); float z0 = -p.z, rough = floor(m.w) / 8. * .6;
  // A rough surface throws the light back in many directions. Each point takes one of them, another in each frame.
  vec2 lean = m.xy; { float a = luck.x * 6.283185, k = luck.y; lean += vec2(cos(a), sin(a)) * rough * rough * min(sqrt(k / (1.02 - k)), 1.6); }
  vec3 n = vec3(lean.x, sqrt(max(1. - dot(lean, lean), .01)), lean.y), eye = mat3(uTurn) * way, back = reflect(eye, n); back.y = max(back.y, .015); vec3 r = normalize(back) * mat3(uTurn); if (r.z > -.04) return NONE;

  // On the screen the way back is a straight line to the point that it would reach far away. One over the depth falls evenly along it.
  vec2 end = r.xy / (-r.z * uLens.xy) * .5 + .5, go = end - at, out_ = mix(-at, 1. - at, step(0., go)) / (go + (step(0., go) * 2. - 1.) * 1e-6); float most = min(1., min(out_.x, out_.y)), f0 = 0., f1 = 0., z1 = z0; bool hit = false;
  for (int i = 0; i < 24; i++) {
    if (float(i) >= uSteps) break;
    f1 = most * (float(i) + luck.z) / uSteps; float z = z0 / max(1. - f1, 1e-4), there = away(deep(at + go * f1)), over = z - there;
    if (over > .02 + z * .001 && over < (z - z1) * 1.3 + .3 + there * .03) { hit = true; break; }
    f0 = f1; z1 = z;
  }
  vec2 uv = end;
  if (hit) {
    for (int i = 0; i < 5; i++) { float f = (f0 + f1) * .5; if (z0 / (1. - f) > away(deep(at + go * f)) + .01) f1 = f; else f0 = f; }
    uv = at + go * f1;
  } else if (most < 1. || away(deep(end)) < z1) return NONE;
  float d = deep(uv), sure = smoothstep(0., .12, uv.x) * (1. - smoothstep(.88, 1., uv.x)) * (1. - smoothstep(.86, 1., uv.y));
  vec4 q = uPast * vec4(place(uv, min(d, .999999)), 1.); vec2 was = q.xy / q.w * .5 + .5; if (any(lessThan(was, vec2(0.))) || any(greaterThan(was, vec2(1.)))) return NONE;
  return vec4(min(textureLod(tWas, was, 0.).rgb, mix(16., 5., smoothstep(0., .3, rough)) / uBase) * sure, 1. + sure);
}`;

/** Puts it on a surface. c: its colour, m: its mark, dir: the line of sight in the world. */
export const SHINE = /* glsl */ `
uniform highp sampler2D tMark; uniform sampler2D tMirror;
vec3 shine(vec3 c, vec4 m, ivec2 p, float d, vec2 slope, float metres, vec3 dir, out vec3 more) {
  float rough = floor(m.w) / 8., much = fract(m.w), own = m.z / .49; vec4 sum = vec4(0.); float all = 1e-4; ivec2 end = textureSize(tMirror, 0) - 1;
  for (int j = -2; j <= 1; j++) for (int i = -2; i <= 1; i++) {
    ivec2 h = clamp((p - uOdd) / 2 + ivec2(i, j) + ((p - uOdd) & 1), ivec2(0), end), q = whole_(h); vec4 s = texelFetch(tMirror, h, 0); if (s.a < .5) continue; s.a -= 1.; vec2 o = vec2(q - p);
    // Single bright points count less, or they would sparkle.
    float w = exp(-dot(o, o) * mix(.55, .02, min(rough * 6., 1.)) - abs(texelFetch(tDepth, q, 0).x - d - dot(slope, o)) * metres * 9.) / (1. + rough * 3. * dot(s.rgb, vec3(.3, .59, .11))); sum += s * w; all += w;
  }
  sum /= all; more = sum.rgb * much;
  // What the surface was drawn with, sky or houses, has to go. How bright that was is known, but not its colour, so red, green and blue go down alike. Taking away the blue of the sky where it was a brown house left yellow, and then red.
  return c * max(1. - own / max(1. - own, .02) * sum.a / max(dot(c, vec3(.3, .59, .11)), 1e-4), .08);
}`;

/** What a material puts into define MIRROR: how bright the light is that comes from the sky, and how much of it the surface throws back. */
export const MIRRORS = { MIRROR: 'grey(radiance), grey(reflectedLight.indirectSpecular)' };
