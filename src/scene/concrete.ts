// Concrete that has stood in the rain for sixty years. It is a branch of the ground shader in ground.ts and uses what that has worked out:
// at, dist, fine, upright, close_, s, c, slope, sRough. Its kinds are CAST, which hangs: vGrid.y runs down from its upper edge, or across a deck; and STAND, which stands: vGrid.y runs up from the ground.
// How green the tint is says how much moss grows on it.
import { LIT } from './light';

export const CONCRETE = /* glsl */ `
  float part = vTint.a * 255. - 192.;
  if (part > 2. && part < 9.) {
    bool stands = part > 5.; vec3 up_ = normalize(vNormal) * mat3(viewMatrix); float ny = up_.y, u = vGrid.x, v = vGrid.y; vec2 b = upright > .5 ? vec2(u, vSpot.y) : at;
    if (close_) { Soil q = soil(CONCRETE, b); s.rel = pow(q.rel, vec3(1.3)); s.n = q.n; }
    float moss = clamp((c.g - max(c.r, c.b)) * 14. + .35, 0., 1.), cloud = vnoise(b * .23 + 5.) * .6 + vnoise(b * .9 + 11.) * .4;
    c *= mix(vec3(1.), s.rel, .8) * (.72 + .46 * cloud); slope = s.n * .7; sRough = .93;
    // Where the boards of the mould met, and the holes of the bolts that held them.
    vec2 g = vec2(.5 - abs(fract(u / 2.44) - .5), .5 - abs(fract((upright > .5 ? vSpot.y : v) / 1.22) - .5)) * vec2(2.44, 1.22);
    if (upright > .5) {
      float seam = 1. - smoothstep(.004, .012 + pp.x, g.x); c *= 1. - .34 * fine * seam;
      vec2 h = abs(fract(vec2(u / 1.22, vSpot.y / .61) + .5) - .5) * vec2(1.22, .61); c *= 1. - .5 * fine * (stands ? 1. : .4) * (1. - smoothstep(.013, .022 + pp.x, length(h)));
      // Rain runs down it in the same places for years.
      float lane_ = vnoise(vec2(u * 1.7, 3.)) * .55 + vnoise(vec2(u * 6.1, 9.)) * .3 + vnoise(vec2(u * 17., 15.)) * .15, wander = vnoise(vec2(u * 3., vSpot.y * .5)) * .12;
      float run = smoothstep(.46, .74, lane_ + wander);
      if (stands) {
        c *= 1. - .42 * run * (.55 + .45 * vnoise(vec2(u * 2.3, vSpot.y * .35)));
        float foot = v + (vnoise(vec2(u * 1.3, 1.)) - .5) * .9; c *= mix(.5, 1., smoothstep(-.1, .95, foot));
        c = mix(c, vec3(.045, .06, .02) * (.7 + .6 * s.r), moss * (1. - smoothstep(.0, .7, foot + run * -.3)) * .75);
      } else {
        float under = step(2.9, v); c *= mix(1. - .62 * run * exp(-v * .75) - .3 * (1. - smoothstep(.0, .1, v)), .5 + .2 * (1. - run), under);
        // A drain every nine metres, and the long dark beard below it.
        float q = abs(mod(u + 2., 9.) - 4.5), beard = (1. - smoothstep(.03, .2 + v * .12, q)) * smoothstep(.55, .75, v) * (1. - under); c *= 1. - .6 * beard;
        c = mix(c, vec3(.05, .068, .022), moss * (1. - smoothstep(.02, .16 + .3 * run, v)) * .6 * (1. - under));
      }
      if (part > 7.) { // ivy, red in places by October
        float reach_ = vnoise(vec2(u * .17, 7.)) * .7 + vnoise(b * .8) * .3 - .1 * v / 4., on_ = smoothstep(.36, .44, reach_ + (vnoise(b * 6.) - .5) * .12); vec2 i = floor(b * 9.), f = fract(b * 9.) - .5; float r = h21(i), far_ = smoothstep(.02, .06, pp.x);
        float leaf = mix((1. - smoothstep(.2, .62, length(f + (vec2(r, h21(i + 3.)) - .5) * .4))), .5, far_); vec3 ivy = mix(vec3(.022, .042, .012), vec3(.06, .085, .022), mix(r, .5, far_)); ivy = mix(ivy, vec3(.19, .03, .018) * (.6 + .8 * r), smoothstep(.55, .7, vnoise(b * .3 + 20.)) * uFall * .8);
        c = mix(c, ivy * (.35 + .95 * leaf), on_); slope = mix(slope, f * leaf * .7 * (1. - far_), on_); sRough = mix(sRough, .62, on_); v += on_ * 9.;
      }
      // What people sprayed on it, and the grey squares with which the city painted that over. No words.
      if (stands && vGrid.x > 0. && dist < 90. && v > .12 && v < 2.7) {
        float cell_ = floor(u / 2.9), r = h21(vec2(cell_, floor(at.x * .02) + floor(at.y * .02) * 7.)); vec2 q = vec2(fract(u / 2.9) * 2.9 - 1.45, v - 1.25);
        if (r > .55 && r < .84) { float w = .5 + .75 * h21(vec2(cell_, 4.)), t = .35 + .55 * h21(vec2(cell_, 6.)); vec2 e = vec2(w, t) - abs(q + vec2(0., .3 * (h21(vec2(cell_, 9.)) - .5))); float in_ = smoothstep(0., .03, min(e.x, e.y) + (vnoise(b * 9.) - .5) * .05); c = mix(c, mix(vec3(.3, .295, .27), vec3(.21, .2, .185), h21(vec2(cell_, 2.))) * (.85 + .2 * cloud), in_ * .88); }
        else if (r >= .84) {
          float o = h21(vec2(cell_, 12.)) * 6.283, d = vnoise(q * vec2(2.6, 2.1) + o) * .6 + vnoise(q * 5.3 - o) * .4 + .22 - length(q / vec2(1.35, .75)) * .42; d *= 1. - smoothstep(.82, .97, max(abs(q.x) / 1.45, abs(q.y) / 1.1)); vec3 ink = .5 + .5 * cos(o + vec3(0., 2.1, 4.2)); ink = mix(ink * ink, vec3(.55), .15) * .55;
          float fill_ = smoothstep(.2, .225, d), rim_ = smoothstep(.15, .17, d) - smoothstep(.235, .26, d) + smoothstep(.33, .345, d) - smoothstep(.375, .39, d); c = mix(c, ink * (.75 + .5 * smoothstep(-.6, .6, q.y)), fill_ * .82); c = mix(c, vec3(.03), clamp(rim_, 0., 1.) * .8);
        }
      }
    } else if (ny < 0.) { // the underside: never washed, sooty, white where water has come through
      // The light from below is that of open land, half of it in the sun. Below a deck the ground lies in the shade, so the sun's colour is taken out again.
      vec3 back_ = uLxAll[${LIT.ground}].rgb + 1e-5; c = mix(c, vec3(dot(c, vec3(.3, .59, .11))), .6) * mix(vec3(1.), dot(back_, vec3(.3, .59, .11)) / back_, .75); c *= (.5 + .14 * cloud) * (1. - .3 * (1. - smoothstep(.01, .03 + pp.x, g.x))); float leak = smoothstep(.62, .8, vnoise(at * .7 + 21.) * .6 + vnoise(at * 3.) * .4); c = mix(c, vec3(.32, .31, .28), leak * .3);
    } else if (stands) { // the top of a float or a footing
      c *= .7 + .3 * cloud; c = mix(c, vec3(.06, .075, .03), moss * smoothstep(.5, .7, vnoise(at * 1.3)) * .6);
    } else { // a roadway of concrete slabs: joints across it, rubber and oil in the middle of each lane, tar in the cracks
      vec2 e = vec2(.5 - abs(fract(u / 4.6) - .5), .5 - abs(fract(v / 3.4 + .5) - .5)) * vec2(4.6, 3.4); float slab_ = h21(vec2(floor(u / 4.6), floor(v / 3.4 + .5))), way_ = abs(fract(v / 3.4) - .5) * 3.4;
      c *= (.8 + .24 * slab_) * (1. - .22 * (1. - smoothstep(.15, .75, abs(way_ - 1.7) )) ) * (1. - .16 * smoothstep(.45, .7, vnoise(vec2(u * .05, v * 2.))));
      c *= 1. - .5 * fine * (1. - smoothstep(.006, .02 + pp.x, e.x)) - .35 * fine * (1. - smoothstep(.006, .02 + pp.y, e.y));
      c *= 1. - .1 * fine * smoothstep(.3, .5, abs(fract(u * 26.) - .5)) * (1. - smoothstep(8., 20., dist)); // grooves
      float gap_ = abs(mod(u, 32.) - 16.); c = mix(c, vec3(.028), (1. - smoothstep(.05, .07 + pp.x, gap_)) * .92); c = mix(c, vec3(.17, .165, .155), (smoothstep(.07, .08, gap_) - smoothstep(.2, .21 + pp.x, gap_)) * .5);
      float crack = abs(vnoise(vec2(u * .05, v * .7) + 40.) - .5) * .8; c *= 1. - .55 * fine * (1. - smoothstep(.002, .008, crack)) * step(.6, vnoise(at * .06 + 8.));
      slope *= .7; float pool = smoothstep(.56, .68, vnoise(at * .23 + 40.) * .75 + vnoise(at * 1.1) * .25) * uWet; sRough = mix(.9, mix(.4, .05, pool), uWet); slope *= 1. - .9 * pool;
    }
    c *= mix(1., ny > .5 ? .6 : .8, uWet);
  } else`;

/** Wire mesh: diamonds of thin wire between posts and two rails. What lies between is cut away. */
export const FENCE = /* glsl */ `
  if (abs(vTint.a * 255. - 180.) < 2.) {
    vec2 g = vGrid, e = fwidth(g) * .7 + 1e-4; vec2 d = abs(fract(vec2(g.x + g.y, g.x - g.y) / .075) - .5) * .053; float wire = 1. - smoothstep(.0022 - e.x * .5, .0022 + e.x, min(d.x, d.y)), post_ = abs(fract(g.x / 3.) - .5) * 3.;
    float frame = max(1. - smoothstep(.025 - e.x, .025 + e.x, post_), 1. - smoothstep(.02 - e.y, .02 + e.y, min(abs(g.y - .06), abs(g.y - 1.94)))), far_ = smoothstep(.012, .04, e.x);
    diffuseColor = vec4(mix(vec3(.2, .21, .21), vec3(.13, .135, .135), frame), max(mix(wire, .2, far_), frame)); sRough = .55; sMetal = .4; slope = vec2(0.);
  }
`;
