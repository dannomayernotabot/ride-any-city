/** grid points downstream. The fourth colour byte runs from 80 to 96 across the bed;
 * red marks the short stretch of broken water behind a ford. */
export const current = /* glsl */ `
void stream(vec2 p, vec2 flow, float edge, float ford, float far_, vec3 light, inout vec3 slope, inout vec3 under) {
  // Three overlapping drifts. Their weights and their squared weights both add to a constant,
  // so turning a corner neither stretches the pattern nor makes the ripples beat.
  vec2 n = vec2(0.);
  for (int i = 0; i < 3; i++) {
    float a = fract(uTime / 4. + float(i) / 3.);
    vec2 q = p - flow * ((a - .5) * 2.6) + float(i) * 23.7;
    n += (1. - cos(6.2831853 * a)) * (vec2(vnoise(q * 4.), vnoise(q * 7.3 + 6.)) - .5);
  }
  float near_ = 1. - smoothstep(22., 85., far_);
  slope.xy = slope.xy * .42 + near_ * (.095 * n + .075 * flow * n.x);
  vec2 bed = (p + slope.xy * .38) * vec2(6.5, 7.3);
  bed += vec2(vnoise(bed * .73), vnoise(bed * .81 + 7.)) * .53;
  vec2 cell = floor(bed), f = fract(bed);
  float pebble = .5, best = 2.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 b = vec2(i, j); float seed = h21(cell + b);
    vec2 d = f - b - .15 - .7 * vec2(seed, fract(seed * 57.3));
    float r = dot(d, d) / (.38 + .62 * fract(seed * 17.));
    if (r < best) { best = r; pebble = (.32 + .8 * fract(seed * 31.)) * (1. - .55 * d.y); }
  }
  vec3 gravel = mix(vec3(.1,.115,.095), vec3(.49,.39,.25), vnoise(p * 1.3));
  gravel *= mix(.57, pebble * (1. - .76 * smoothstep(.15, .51, best)), near_);
  under = light * (mix(vec3(.038,.148,.127), gravel, .38 + .52 * edge * edge) * (1. + n.y * .32 * near_));
  under = mix(under, light * .85, smoothstep(.48, .83, ford) * smoothstep(-.35, .65, n.y + n.x) * near_);
}`;
