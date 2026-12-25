// Obraz „Historii atomu” (Tryb 10): chmura punktów liczona na karcie graficznej (każdy rozdział ma swój wzór, a między
// rozdziałami punkty płynnie przelatują z jednego kształtu w drugi), niebo zmieniające się z epoką i modele scen.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeCorona } from './looks.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const mix = (a, b, f) => a + (b - a) * f, sm = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
const T = { value: 0 };                                     // wspólny zegar
const NOISE = /* glsl */`
  float aH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float aN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(aH(i), aH(i + vec3(1,0,0)), f.x), mix(aH(i + vec3(0,1,0)), aH(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(aH(i + vec3(0,0,1)), aH(i + vec3(1,0,1)), f.x), mix(aH(i + vec3(0,1,1)), aH(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float aF(vec3 p) { return 0.55 * aN(p) + 0.29 * aN(p * 2.1 + 7.0) + 0.16 * aN(p * 4.3 + 3.0); }`;
// ten sam szum w JS (rzeźba terenu)
const h3 = (x, y, z) => { const f = v => { v = v * 0.3183099 + 0.1; return (v - Math.floor(v)) * 17; }; x = f(x); y = f(y); z = f(z); const v = x * y * z * (x + y + z); return v - Math.floor(v); };
export function noise(x, y = 0, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = v => v * v * (3 - 2 * v), a = s(x - i), b = s(y - j), c = s(z - k), L = mix;
  return L(L(L(h3(i, j, k), h3(i + 1, j, k), a), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), a), b), L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), a), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), a), b), c);
}
const fbm = (x, y, z) => 0.55 * noise(x, y, z) + 0.29 * noise(x * 2.1 + 7, y * 2.1, z * 2.1) + 0.16 * noise(x * 4.3, y * 4.3 + 3, z * 4.3);

const declare = (U, src) => Object.entries(U).filter(([k, u]) => src.includes(k)).map(([k, { value: v }]) => `uniform ${typeof v === 'number' ? 'float' : v.isVector2 ? 'vec2' : v.isVector4 ? 'vec4' : 'vec3'} ${k};`).join(' ');
const shader = (uniforms, vs, fs, opts = {}) => new THREE.ShaderMaterial({ uniforms: { uT: T, ...uniforms },
  vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nuniform float uT; ${declare(uniforms, vs)} varying vec3 vP, vN, vV; ${NOISE}\n${vs.includes('void main') ? vs : `void main() { vec3 p = position, n = normal; ${vs} vP = position; vN = normalMatrix * n; vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n}`}`,
  fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform float uT; varying vec3 vP, vN, vV; ${NOISE}\n${fs.replace('/*log*/', '\n#include <logdepthbuf_fragment>\n')}`, ...opts });
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

// --- chmura punktów ---------------------------------------------------------------------------------------------
const CLOUD_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aS, aQ, aP, aG; attribute vec3 aHum;
uniform float uT, uPx, uCh, uTc, uPc, uPt, uMix, uK; uniform vec4 uCell; uniform vec3 uHead, uBread;
varying vec4 vC; varying float vO; float gO = 0.;
${NOISE}
const vec3 ND[10] = vec3[10](vec3(.15,.05,0.), vec3(-.32,.17,-.1), vec3(-.17,-.24,.15), vec3(.42,-.2,-.2), vec3(.05,.34,-.3), vec3(-.55,-.12,.25), vec3(.62,.2,-.35), vec3(-.7,.35,-.4), vec3(.3,-.45,.3), vec3(-.35,-.5,-.45));
const ivec2 ED[14] = ivec2[14](ivec2(0,1), ivec2(0,2), ivec2(0,3), ivec2(0,4), ivec2(1,4), ivec2(1,5), ivec2(2,5), ivec2(3,6), ivec2(1,7), ivec2(2,8), ivec2(3,8), ivec2(2,9), ivec2(5,9), ivec2(4,6));
float ss(float a, float b, float x) { return smoothstep(a, b, x); }
vec3 sph(float a, float b) { float u = 2. * a - 1., p = 6.28318 * b, s = sqrt(max(0., 1. - u * u)); return vec3(s * cos(p), u, s * sin(p)); }
vec3 wob(float w) { return vec3(sin(uT * w + aP.x * 40. + aG.w), sin(uT * w * 1.13 + aP.y * 40. + aG.w * 2.), cos(uT * w * 0.94 + aP.z * 40. + aG.w * 3.)); }
vec3 tilt(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c); }

void chap(int ch, float t, out vec3 p, out vec3 c, out float s) {
  vec4 S = aS; vec3 d = sph(S.x, S.y); p = d; c = vec3(0.); s = 0.012; gO = 0.;
  if (ch == 0) {                                            // Wielki Wybuch: rozszerza się cała przestrzeń, także wokół Ciebie
    float a = mix(0.10, 1.0, (1. - exp(-3. * t)) / (1. - exp(-3.)));
    p = d * 1.9 * pow(S.z, 0.55) * a + wob(8.) * 0.012;
    int k = int(floor(aP.w * 3.)); vec3 q = k == 0 ? vec3(1., .3, .25) : k == 1 ? vec3(.3, 1., .4) : vec3(.35, .5, 1.);
    q = mix(vec3(1., .95, .88), q, ss(0.02, 0.22, t));
    c = mix(q, vec3(1., .78 - .25 * t, .5 - .3 * t), ss(.4, .65, t)) * (.16 + .60 * ss(.05, .4, t) - .2 * t); s = mix(.009, .016, a);
  } else if (ch == 1) {                                     // jądra helu: czwórki zlepiają się i błyskają
    p = d * 1.55 * pow(S.z, .6) + wob(5.) * .014;
    bool red = true;
    if (aQ.w < .3) {
      float t0 = .08 + aQ.z * .6, f = ss(t0, t0 + .09, t); int k = int(aP.x * 0. + aG.w + .5);
      vec3 tt = (k == 0 ? vec3(1.) : k == 1 ? vec3(1., -1., -1.) : k == 2 ? vec3(-1., 1., -1.) : vec3(-1., -1., 1.)) * .0062;
      float an = uT * 1.5 + aQ.x * 40.; tt = rotY(tt, an);
      p = mix(p, sph(aQ.x, aQ.y) * 1.3 * pow(aQ.z, .6) + tt + .01 * sin(uT * vec3(1.1, 1.3, .9) + aQ.xyz * 40.), f); red = k < 2;
      c += vec3(1., .85, .45) * 5. * f * (1. - f) * 1.4;
    }
    c += red ? vec3(.95, .30, .24) * .62 : vec3(.62, .68, .8) * .55; s = .0125;
  } else if (ch == 2) {                                     // elektrony zostają przy protonach
    vec3 b = sph(aP.x, aP.y) * 1.55 * pow(aP.z, .6); float f = ss(.25 + .35 * aP.w, .33 + .35 * aP.w, t);
    if (aG.w < .5 || (aG.w > 1.5 && aG.w < 2.5)) { p = b; c = mix(vec3(.95, .35, .28) * .6, vec3(.85, .55, .55) * .42, f); s = .0125; }
    else { float r = mix(.10, .013, f), w = mix(9., 4., f), a1 = uT * w + S.x * 30., a2 = uT * w * .77 + S.y * 30.;
      p = b + vec3(cos(a1), sin(a2) * (1. - .6 * f), sin(a1)) * r; c = vec3(.32, .6, 1.) * .7 + vec3(.6, .8, 1.) * 5. * f * (1. - f); s = .009; }
  } else if (ch == 3) {                                     // kosmiczna sieć: gaz spływa po nitkach do węzłów
    vec3 b = (vec3(S.x, S.y, S.z) - .5) * vec3(2.2, 1.5, 1.6), q; float dens = 1.;
    if (S.w < .42) { int n = int(aQ.w * 10.); float r = .13 * pow(S.z, 1.8); q = ND[n] + d * r * vec3(1., .75, 1.); dens = 1. + .8 * exp(-r * 40.); }
    else { ivec2 e = ED[int(aQ.z * 13.99)]; float u = fract(S.z + .03 * uT * (S.w - .4)); vec3 A = ND[e.x], B = ND[e.y];
      q = mix(A, B, u) + sin(u * 3.1416) * (vec3(aN(A * 9.), aN(B * 9.), aN(A * 5. + B)) - .5) * .28 + d * .022 * (0.35 + aP.x) + .03 * (vec3(aN(vec3(u * 9., A.xy * 5.)), aN(vec3(u * 9., B.yz * 5.)), aN(vec3(u * 8., A.zx * 7.))) - .5); dens = .75; }
    float f = ss(.02 + .3 * aP.w, .62 + .3 * aP.w, t); p = mix(b, q, f) + wob(.4) * .006;
    c = mix(vec3(.30, .36, .52), vec3(.55, .60, .95) * dens, f) * mix(.42, .46, f); s = mix(.013, .0088, f);
  } else if (ch == 4) {                                     // obłok zapada się w wirujący dysk; po zapłonie światło rozdmuchuje gaz
    float r0 = .14 + .8 * S.z, f = ss(S.w * .45, S.w * .45 + .42, t), r = mix(r0, .03 + .17 * S.z * S.z, f);
    float an = t * 2.5 * pow(r0 / r, .8); vec3 q = rotY(d, an); float a0 = atan(q.z, q.x); a0 += .4 * f * sin(2. * a0 + log(r) * 5. - uT * .8);
    float h = length(q.xz); p = vec3(cos(a0) * h * r, q.y * r * (1. - .88 * f), sin(a0) * h * r) + (vec3(aN(d * 3. + 1.), aN(d * 3. + 5.), aN(d * 3. + 9.)) - .5) * .3 * r0 * (1. - f);
    float hot = f * (1. - min(1., r / .2)), w = ss(.72, 1., t);
    c = mix(vec3(.30, .40, .70), vec3(1., .78, .55), hot) * (.42 + .12 * hot);
    if (S.w > .3) { float r2 = (.12 + .95 * S.z) * w * (1. + .5 * (aN(d * 4.) - .5)); p = mix(p, d * max(r2, r), w); c = mix(c, mix(vec3(.45, .65, 1.), vec3(1., .42, .55), ss(.4, 1., S.z)) * (.75 - .3 * w) * mix(.3, 1., ss(.05, .45, r2)), w); }
  } else if (ch == 5) {                                     // wnętrze gwiazdy
    if (S.w < .16) { float r = fract(S.z + uT * .22); p = d * (.08 + 1.5 * r); c = vec3(1., .88, .6) * .8 * (1. - r) * ss(0., .1, r); s = .008; }
    else { p = d * (.24 + 1.3 * pow(S.z, .5)) + wob(3.) * .03 + .05 * d * sin(uT * .7 + aN(d * 3.) * 9.); c = mix(vec3(1., .45, .16), vec3(1., .75, .4), aN(p * 5.)) * .4; s = .014; }
  } else if (ch == 6) {                                     // supernowa: warstwy pierwiastków z „palcami” i włóknami
    if (t < .3) { float r = fract(S.z + uT * .02); p = d * (.26 + .7 * r); c = vec3(1., .42, .25) * .16 * (1. - r) * ss(.02, .2, t); s = .016; }
    else { float f = (t - .3) / .7, L = S.w; vec3 w = vec3(aN(d * 4.), aN(d * 4. + 11.), aN(d * 4. + 23.)) - .5; d = normalize(d + w * .75);
      float n = aN(d * 7. + 3.), fing = .82 + .42 * n * n * (1.2 - .5 * L);
      float r = (.03 + .92 * pow(f, .55)) * (.42 + .58 * sqrt(L)) * fing; p = d * r;
      vec3 k = L < .33 ? vec3(.45, .66, 1.) : L < .66 ? vec3(1., .82, .35) : vec3(1., .30, .28);
      c = (k * (1.1 - .75 * f) + vec3(1., .9, .75) * 2. * exp(-f * 22.)) * (.55 + .9 * n) * mix(.35, 1., ss(0., .35, f)); s = .011 + .004 * f; }
  } else if (ch == 7) {                                     // Galaktyka (rozkład gwiazd z mapy Drogi Mlecznej)
    float r = length(aG.xy); p = tilt(rotY(vec3(aG.x, (S.z - .5) * (r < .18 ? .16 * (1. - r / .2) + .02 : .024), aG.y), -t * 1.2) * .62, .6);
    c = mix(vec3(1., .80, .55), vec3(.58, .72, 1.), ss(.06, .4, r)) * (.14 + .42 * aG.z) * mix(.45, 1., ss(.05, .35, r)); s = .0062;
    if (S.w < .035 && r > .16) { c = vec3(1., .35, .55) * .75; s = .013; }
    if (S.w > .994) { float b = pow(max(0., sin(uT * 1.1 + S.x * 60.)), 24.); c += vec3(1., .95, .85) * 3. * b; s = .008 + .022 * b; }
  } else if (ch == 8) {                                     // mgławica planetarna
    if (t < .17) { float f = ss(S.w * .08, .17, t); p = rotY(d, 2. * f) * mix(.2 + .8 * S.z, .1, f); c = vec3(.4, .45, .65) * .45 * (1. - f); }
    else if (t < .72) { float w = ss(.45, .7, t), r = fract(S.z + uT * .05); p = d * (.3 + .5 * r) ; c = vec3(1., .4, .22) * .22 * w * (1. - r); s = .016; }
    else { float f = ss(.70, 1.04, t), z = S.z, n = aN(d * 6.); vec3 q = d; float bi = 1. + .55 * q.y * q.y;
      float shell = S.w < .55 ? .55 + .12 * z : .78 + .30 * z * n; p = q * (.06 + .62 * f) * shell * bi;
      c = (S.w < .55 ? mix(vec3(.25, .55, 1.), vec3(.25, .95, .75), z) : mix(vec3(1., .55, .25), vec3(1., .22, .30), z)) * (.8 - .3 * f) * (.45 + n) * mix(.10, .85, ss(.1, 1., f)); s = .011; }
  } else if (ch == 9) {                                     // fala uderzeniowa, zapadanie, dysk z przerwami i dżety
    if (S.w < .12) { float R = mix(.9, 2.5, t / .42), th = acos(1. - S.x * (1. - cos(.55))), ph = S.y * 6.283; p = vec3(-1.7 + cos(th) * R, sin(th) * cos(ph) * R, sin(th) * sin(ph) * R);
      p.x += .04 * aN(p * 9.); c = vec3(1., .5, .26) * .7 * max(0., 1. - t / .42); s = .014; }
    else if (S.w > .95) { float y = fract(S.z + uT * .45), sg = S.x > .5 ? 1. : -1., b = ss(.42, .52, t) * (1. - ss(.74, .86, t)); p = tilt(vec3((S.y - .5) * .05 * (.3 + y), sg * (.03 + .75 * y), (aP.x - .5) * .05 * (.3 + y)), .5); c = vec3(.45, .7, 1.) * b * (1. - y) * 1.2; s = .009; }
    else { vec3 b = d * (.14 + .62 * pow(S.z, .4)); b += (vec3(aN(b * 5.), aN(b * 5. + 9.), aN(b * 5. + 17.)) - .5) * .35; b.x += .09 * ss(.05, .3, t) * (.5 - b.x);
      float f = ss(.24 + .1 * aP.w, .6 + .1 * aP.w, t), rd = .045 + .62 * pow(S.z, .8), an = S.y * 6.283 + t * 5. * pow(.18 / rd, 1.5) + uT * .12 * pow(.18 / rd, 1.5);
      an += .25 * sin(2. * an - log(rd) * 7.) * (1. - ss(.7, 1., t));
      p = mix(b, tilt(vec3(cos(an) * rd, (aP.x - .5) * .05 * rd, sin(an) * rd), .5), f);
      float gap = max(max(1. - abs(rd - .215) / .022, 1. - abs(rd - .315) / .028), 1. - abs(rd - .46) / .036), hot = f * (1. - ss(.05, .2, rd));
      c = mix(vec3(.62, .46, .34), vec3(1., .80, .45), hot) * (.40 - .12 * hot) * (1. - ss(0., .5, gap) * ss(.7, .92, t) * .97); s = .0115; }
  } else if (ch == 10) {                                    // narodziny Ziemi: deszcz skał; zderzenie i pierścień, z którego powstaje Księżyc
    float R = .03 + .12 * ss(0., .55, t);
    if (S.w < .45) { float a = ss(.6, .66, t), r = mix(.13, .2 + .16 * S.x, a), an = S.y * 6.283 + t * 9. * pow(.25 / r, 1.5);
      vec3 q = vec3(cos(an) * r, (S.z - .5) * .05 * r / .3, sin(an) * r), spl = normalize(vec3(-.75, .32, .1) + d * .8) * (.12 + .5 * S.z * ss(.6, .7, t));
      p = mix(spl, q, ss(.62, .72, t)); float g = ss(.70, .84, t); vec3 mo = vec3(cos(1. + t * 5.) * .32, .05, sin(1. + t * 5.) * .32); p = mix(p, mo, g * S.z);
      c = mix(vec3(1., .75, .35), vec3(.8, .35, .16), ss(.6, .72, t)) * step(.597, t) * (1. - g) * .40; s = .009; }
    else { float f = ss(aP.w * .45, aP.w * .45 + .14, t), r = mix(.2 + .75 * S.z, R, f * f); p = rotY(d, 1.2 * f + t) * r * vec3(1., mix(.45, 1., f), 1.);
      float hot = ss(.6, 1., f); c = mix(vec3(.5, .46, .42) * .55, vec3(1., .55, .2) * 1.3, hot) * step(f, .999); s = .009; }
  } else if (ch == 11) {                                    // ocean: gorąca woda z kominów, drobinki, wnętrze komórki
    if (S.w < .30) { float a = fract(S.z + uT * .085); int k = int(aQ.x * 3.); vec3 o = k == 0 ? vec3(-.19, .0, -.02) : k == 1 ? vec3(-.33, -.1, -.14) : vec3(-.08, -.15, -.1);
      p = o + vec3((S.x - .5) * .16 * a + .05 * sin(a * 9. - uT * .8 + float(k)) * a, a * .75, (S.y - .5) * .16 * a); c = mix(vec3(.9, .85, .7), vec3(.4, .65, .8), a) * .075 * (1. - a) * ss(0., .05, a); gO = .07 * (1. - a); s = .012 + .035 * a; }
    else if (S.w < .75) { p = d * 1.6 * pow(S.z, .45); p.y = p.y * .6 + .1 - .08 * fract(uT * .02 + S.x) ; p += wob(.35) * .03; c = vec3(.5, .8, .95) * .28 * step(-.33, p.y); s = .0065; }
    else { float k = ss(.35, .5, t), dv = uCell.w; vec3 q = d * .75 * pow(aP.z, .4); q += .05 * wob(1.2); q.x = q.x * (1. - .1 * dv) + (S.z < .5 ? -1. : 1.) * .95 * dv; p = uCell.xyz + q * .072 * k; c = (aQ.y < .3 ? vec3(1., .85, .45) : vec3(.4, 1., .6)) * .26 * k; s = .0038; }
  } else if (ch == 12) {                                    // obieg węgla: morski „śnieg”, ruch płyty, gazy z wulkanu
    if (S.w < .22) { p = vec3(-.64 + .78 * S.x, .12 - fract(S.y + uT * .03) * .17, (S.z - .5) * .42); c = vec3(.9, .95, 1.) * .4 * (1. - .75 * ss(.3, .45, t)); s = .0045; }
    else if (S.w < .5) { float u = fract(S.x + uT * .035) * 1.35, x = -.62 + u, y = -.062; if (x > .14) { float e = x - .14; x = .14 + e * .70; y = -.062 - e * .72; } p = vec3(x, y - .06 * S.y, .2235); c = mix(vec3(.95, .9, .75), vec3(1., .45, .15), ss(.2, .4, x)) * .11 * ss(0., .08, u) * (1. - ss(1., 1.3, u)); s = .0045; }
    else if (S.w < .6) { float u = fract(S.x + uT * .12); p = mix(vec3(.32, -.3, .2235), vec3(.35, .33, .06), u) + vec3((S.y - .5) * .02, 0., 0.); p.z = u < .72 ? .2235 : .12; c = vec3(1., .55, .2) * .35 * ss(.0, .1, u) * step(u, .55); s = .005; }
    else { float er = ss(.74, .86, t), a = fract(S.x + uT * mix(.08, .22, er)), k = mix(.22, 1., er); vec3 w = vec3(.22 * a * a, 0., 0.);
      p = vec3(.35, .315, 0.) + w + vec3((S.y - .5) * .30 * a, a * (.25 + .4 * k) * (.6 + .4 * S.z), (aP.x - .5) * .26 * a); p += .06 * a * (vec3(aN(p * 9. - uT * .4), aN(p * 9. + 5.), aN(p * 9. + 9.)) - .5);
      float o = ss(0., .06, a) * (1. - a) * (.12 + .30 * er), sh = .30 + .45 * aN(p * 14. + 3.) + .25 * (1. - er); c = vec3(.92, .88, .86) * sh * o + vec3(1., .42, .10) * er * .30 * exp(-a * 16.); gO = o; s = .010 + .05 * a; if (S.w > .93) { float b = fract(S.x + uT * .5); p = vec3(.35 + (S.y - .5) * .5 * b, .32 + (S.z * .5 + .3) * b - .55 * b * b, (aP.x - .5) * .4 * b); c = vec3(1., .6, .2) * 1.2 * er * (1. - b); gO = 0.; s = .006; }
      }
    p = p * .8 + vec3(0., -.24, 0.); s *= .85;
  } else if (ch == 13) {                                    // pyłki w słońcu, iskierki fotosyntezy, oddech dinozaura
    if (S.w < .30) { p = vec3((fract(S.x + uT * .006) - .5) * 2.6, -.32 + S.y * .8, (S.z - .5) * 2.) + wob(.5) * .02; c = vec3(1., .92, .65) * .16 * step(.6, S.w / .3) * (.4 + .6 * sin(uT + S.x * 40.)); s = .0045; }
    else if (S.w < .5) { float b = ss(.1, .2, t) * (1. - ss(.45, .55, t)), a = fract(S.z + uT * .25); p = vec3(-.2, -.33, 0.) + vec3(d.x * .27, .06 + abs(d.y) * .2 + .1 * a, d.z * .27); c = mix(vec3(1., 1., .5), vec3(.55, .9, 1.), a) * b * sin(a * 3.14) * .34 * step(.85, aP.x); s = .0055; }
    else if (S.w < .6) { float a = fract(S.z + uT * .3), b = ss(.84, .88, t); p = uHead + vec3(-.04, .02, 0.) + vec3(-.12 * a, .08 * a * a, 0.) + d * .05 * a; c = vec3(.95, .97, 1.) * .10 * b * (1. - a); gO = .10 * b * (1. - a); s = .008 + .02 * a; }
  } else if (ch == 14) {                                    // plewy na wietrze, mąka, para nad chlebem
    if (S.w < .25) { p = vec3((fract(S.x + uT * .02) - .5) * 2.4, -.3 + S.y * .7, (S.z - .5) * 1.8) + wob(.7) * .02; c = vec3(1., .88, .55) * .14 * step(.16, S.w); s = .0045; }
    else if (S.w < .8) { float f = ss(.60 + .08 * S.z, .74 + .08 * S.z, t); vec3 a = vec3((S.x - .5) * 1.3, .02 + .1 * S.y, (aP.x - .5) * .8), b = uBread + d * .08; p = mix(a, b, f); p += vec3(cos(f * 9. + S.y * 6.), f, sin(f * 9. + S.y * 6.)) * .16 * sin(f * 3.1416); float o = .55 * sin(f * 3.1416); c = vec3(.98, .84, .52) * o; gO = o; s = .0045; }
    else { float a = fract(S.z + uT * .16), b = ss(.8, .88, t); p = uBread + vec3((S.x - .5) * .16 + .03 * sin(a * 8. + uT + S.y * 6.), .04 + .28 * a, (S.y - .5) * .1); float o = .022 * b * (1. - a) * ss(0., .1, a); c = vec3(1.) * o; gO = o; s = .01 + .035 * a; }
  } else {                                                  // „W Tobie”: gwiezdny pył z całego kosmosu układa się w człowieka
    float f = ss(.58 + .16 * S.w, .74 + .16 * S.w, t); vec3 a = rotY(d, uT * .01) * (.7 + 1.3 * S.z); p = mix(a, aHum + d * .006 + wob(.8) * .0018, f); p += vec3(cos(f * 6. + S.x * 6.), 0., sin(f * 6. + S.x * 6.)) * .22 * f * (1. - f) * 2.;
    vec3 k = S.y < .5 ? vec3(1., .80, .45) : vec3(.55, .75, 1.); float tw = .55 + .45 * sin(uT * 2. + S.x * 90.);
    c = k * mix(.32, .30 * tw, f) + k * 1.2 * f * (1. - f); s = mix(.0075, .0042, f);
  }
}
void main() {
  vec3 p, c; float s; chap(int(uCh + .5), uTc, p, c, s);
  if (uMix < .999) { vec3 q, k; float z, m = clamp(uMix * 1.5 - aS.w * .5, 0., 1.); m = m * m * (3. - 2. * m); float o1 = gO; chap(int(uPc + .5), uPt, q, k, z); gO = mix(gO, o1, m); p = mix(q, p, m) + sph(aS.y, aS.z) * .12 * m * (1. - m); float dim = 1. - 3.4 * m * (1. - m); c = mix(k, c, m) * dim; gO *= dim; s = mix(z, s, m); }
  vec4 mv = modelViewMatrix * vec4(p, 1.); float dist = length(mv.xyz), px = 1.7 * s * uK / max(dist, .05) / uPx;
  float a = clamp(px / 2.2, 0., 1.); a *= a; a *= smoothstep(.12, .45, dist);                                       // tuż przy oczach punkty gasną
  vC = vec4(c, a); vO = gO * a; gl_Position = projectionMatrix * mv; gl_PointSize = clamp(px, 2.2, 90.); if (a * (c.r + c.g + c.b + gO) < .004) gl_Position = vec4(2., 2., 2., 1.);
  #include <logdepthbuf_vertex>
}`;
const CLOUD_FS = `#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vC; varying float vO;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; float k = exp(-r * r * 7.) + .16 * (1. - r) * (1. - r);
  gl_FragColor = vec4(vC.rgb * (k * vC.a), k * vO);       // barwy podane od razu tak, jak mają wyglądać na ekranie (sumują się łagodnie)
}`;
export function createAtomCloud(count, rnd = Math.random) {
  const n = count & ~3, g = new THREE.BufferGeometry(), S = new Float32Array(n * 4), Q = new Float32Array(n * 4), P = new Float32Array(n * 4), G = new Float32Array(n * 4), H = new Float32Array(n * 3);
  const R1 = new Float32Array(n * 3 + 8); for (let i = 0; i < R1.length; i++) R1[i] = rnd();       // liczby wspólne dla czwórek i par punktów
  for (let i = 0; i < n * 4; i++) S[i] = rnd();
  for (let i = 0; i < n; i++) {
    const q = i & ~3, p = i & ~1;
    for (let k = 0; k < 4; k++) { Q[i * 4 + k] = R1[q + k]; P[i * 4 + k] = R1[n + (p >> 1) * 4 + k]; }
    // zapasowy rozkład Galaktyki (zanim wczyta się mapa): 2 ramiona + zgrubienie
    const u = rnd(), c = u < 0.2, r = c ? 0.16 * Math.cbrt(rnd()) : 0.14 + 0.8 * Math.pow(rnd(), 0.9), a = c ? rnd() * 6.283 : (i & 1) * Math.PI + Math.log(r / 0.12) * 2.2 + (rnd() - 0.5) * 0.8;
    G[i * 4] = Math.cos(a) * r; G[i * 4 + 1] = Math.sin(a) * r; G[i * 4 + 2] = 0.5; G[i * 4 + 3] = i & 3;
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  for (const [k, a, z] of [['aS', S, 4], ['aQ', Q, 4], ['aP', P, 4], ['aG', G, 4], ['aHum', H, 3]]) g.setAttribute(k, new THREE.BufferAttribute(a, z));
  const U = { uT: T, uPx: { value: 0.001 }, uCh: { value: 0 }, uTc: { value: 0 }, uPc: { value: 0 }, uPt: { value: 0 }, uMix: { value: 1 }, uK: { value: 1 }, uCell: { value: new THREE.Vector4() }, uHead: { value: V(0, 0, 0) }, uBread: { value: V(0.02, -0.27, 0.06) } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.frustumCulled = false; m.renderOrder = 5;
  return { m, U, n,
    // miejsca gwiazd losowane z jasności prawdziwej mapy Drogi Mlecznej
    galaxy(img) {
      const Z = 256, cv = document.createElement('canvas'); cv.width = cv.height = Z; const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, Z, Z); const d = c.getImageData(0, 0, Z, Z).data;
      let top = 0; const L = new Float32Array(Z * Z); for (let i = 0; i < Z * Z; i++) { L[i] = Math.pow((d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765 * d[i * 4 + 3] / 255, 1.5); top = Math.max(top, L[i]); }
      for (let i = 0; i < n; i++) for (let tr = 0; tr < 60; tr++) { const x = Math.random(), y = Math.random(), l = L[Math.floor(y * Z) * Z + Math.floor(x * Z)] / top; if (l < 0.02 || Math.random() > Math.min(1, l * 1.8)) continue; G[i * 4] = x * 2 - 1; G[i * 4 + 1] = y * 2 - 1; G[i * 4 + 2] = Math.min(1, 0.3 + l); break; }
      g.attributes.aG.needsUpdate = true;
    },
    // punkty na ciele człowieka: siatka w aktualnej pozie, w układzie sceny
    human(obj, root) {                                      // co klatkę tylko część punktów – ciało się rusza, a nie może to przycinać
      const w = this.who || (this.who = { ms: [], at: 0, o: new Uint8Array(n), k: new Uint32Array(n) }), v = V(0, 0, 0), first = w.obj !== obj, M = [];
      if (first) { w.obj = obj; w.ms.length = 0; let tot = 0; obj.traverse(o => { if (o.isMesh) { w.ms.push(o); tot += o.geometry.attributes.position.count; } }); for (let i = 0; i < n; i++) { let k = Math.floor(Math.random() * tot), j = 0; while (j < w.ms.length - 1 && k >= w.ms[j].geometry.attributes.position.count) k -= w.ms[j++].geometry.attributes.position.count; w.o[i] = j; w.k[i] = k; } }
      if (!w.ms.length) return; root.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), at = g.attributes.aHum; for (const o of w.ms) { if (o.isSkinnedMesh) o.skeleton.update(); M.push(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); }
      const a = w.at, e = Math.min(n, a + 1500); for (let i = a; i < e; i++) { w.ms[w.o[i]].getVertexPosition(w.k[i], v).applyMatrix4(M[w.o[i]]); H[i * 3] = v.x; H[i * 3 + 1] = v.y; H[i * 3 + 2] = v.z; }
      w.at = e >= n ? 0 : e; at.clearUpdateRanges(); at.addUpdateRange(a * 3, (e - a) * 3); at.needsUpdate = true;
    } };
}

// --- niebo: gorąca plazma, głębia oceanu, dzień; k = 0 – widać gwiazdy ---------------------------------------------
export function createAtomSky() {
  const U = { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uBot: { value: new THREE.Color() }, uA: { value: 0 }, uN: { value: V(0, 3, 0.05) }, uSunD: { value: V(0, 1, 0) }, uSunC: { value: new THREE.Color(0) }, uRay: { value: 0 } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 20), shader(U, 'void main() { vP = position; vN = vV = vec3(0.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}', /* glsl */`
    uniform vec3 uTop, uMid, uBot, uN, uSunD, uSunC; uniform float uA, uRay;
    void main() { /*log*/
      vec3 d = normalize(vP); vec3 c = mix(uMid, uTop, smoothstep(0.0, 0.75, d.y)); c = mix(c, uBot, smoothstep(0.0, -0.45, d.y));
      if (uN.x > 0.01) { vec3 q = d * uN.y + vec3(0.0, uT * uN.z, uT * uN.z * 0.7); float w = aN(q * 0.7 + 9.0), f = aF(q + w * 1.6); c *= 1.0 + uN.x * (f * 2.4 - 1.25); }
      float s = max(0.0, dot(d, uSunD)); c += uSunC * (0.10 * pow(s, 6.0) + 0.35 * pow(s, 90.0) + 3.0 * smoothstep(0.99955, 0.9998, s));
      if (uRay > 0.01) { vec2 a = d.xz / (d.y + 1.6); float r = aN(vec3(a * 9.0, uT * 0.12)) * aN(vec3(a * 21.0, 4.0 - uT * 0.1)); c += uRay * vec3(0.25, 0.65, 0.8) * r * smoothstep(-0.1, 0.9, d.y); }
      c += (aH(d * 713.0) - 0.5) * 0.006; gl_FragColor = vec4(max(c, 0.0), uA);
      #include <colorspace_fragment>
    }`, { side: THREE.BackSide, transparent: true, depthWrite: false }));
  m.renderOrder = -50; m.frustumCulled = false;
  const want = { top: new THREE.Color(), mid: new THREE.Color(), bot: new THREE.Color(), sun: new THREE.Color(), n: V(0, 3, 0.05), k: 0, ray: 0 }; let first = true;
  return { m,
    set(o) { want.top.set(o.top || 0); want.mid.set(o.mid || 0); want.bot.set(o.bot || o.mid || 0); want.sun.set(o.sun || 0); want.n.set(...(o.n || [0, 3, 0.05])); want.k = o.k ?? 1; want.ray = o.ray || 0; if (o.sunD) U.uSunD.value.copy(o.sunD); },
    update(dt, eye) { const f = first ? 1 : 1 - Math.exp(-dt * 3); first = false; U.uTop.value.lerp(want.top, f); U.uMid.value.lerp(want.mid, f); U.uBot.value.lerp(want.bot, f); U.uSunC.value.lerp(want.sun, f); U.uN.value.lerp(want.n, f); U.uA.value += (want.k - U.uA.value) * f; U.uRay.value += (want.ray - U.uRay.value) * f; m.position.copy(eye); m.visible = U.uA.value > 0.004; } };
}
export const tickAtom = t => { T.value = t; };

// --- gwiazda: ziarnista, wrząca powierzchnia, ciemniejszy brzeg, korona i poświata -------------------------------------
export function makeHistStar(glowSprite) {
  const g = new THREE.Group(), U = { uC: { value: new THREE.Color() }, uBoil: { value: 0.3 }, uCell: { value: 14 } };
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), shader(U, 'float w = aN(n * 2.2 + uT * 0.05) - 0.5; p += n * w * 0.16 * uBoil;', /* glsl */`
    uniform vec3 uC; uniform float uBoil, uCell;
    void main() { /*log*/
      vec3 q = vP * uCell; float a = aN(q + vec3(0.0, uT * 0.35, 0.0) + 1.5 * aN(q * 0.5 - uT * 0.1)), b = aN(q * 3.1 - uT * 0.5), big = aN(vP * 2.6 + uT * 0.06);
      float mu = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), h = 0.62 * a + 0.38 * b; vec3 hot = uC * 1.15 + vec3(0.20, 0.13, 0.05) + uC.b * vec3(0.35, 0.35, 0.2), cool = uC * mix(uC, vec3(1.0), 0.35) * 0.55;
      vec3 c = mix(cool, hot, smoothstep(0.05, 0.85, h)); c = mix(c, cool, uBoil * smoothstep(0.55, 0.85, big) * 0.8);
      c *= mix(0.42, 1.18, pow(mu, 0.6)); c += uC * pow(1.0 - mu, 3.0) * 0.55; gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`));
  const cor = makeCorona(1, 0xffffff, 0.8), glow = glowSprite(0xffffff, 1, 0.5); g.add(body, cor, glow);
  const c1 = new THREE.Color(), W = new THREE.Color(1, 1, 1);
  return { g, body, cor, glow, set(R, color, boil = 0.25, shine = 1) { g.visible = R > 0.002; if (!g.visible) return; c1.set(color); U.uC.value.copy(c1); U.uBoil.value = boil; U.uCell.value = mix(16, 6, boil); body.scale.setScalar(R); cor.scale.setScalar(R * 2 / 0.36 * (1 + 0.03 * Math.sin(T.value * 1.7))); cor.material.color.copy(c1); cor.material.opacity = 0.75 * shine; glow.scale.setScalar(R * 7); glow.material.color.copy(c1).lerp(W, 0.2); glow.material.opacity = 0.45 * shine; } };
}
// świecąca powłoka gazu z włóknami (supernowa, mgławica planetarna)
export function makeHistShell(a, b) {
  const U = { uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uO: { value: 0 }, uS: { value: V(3.2, 0, 0) }, uBi: { value: 0 } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 48), shader(U, 'float w = aN(n * uS.x + uS.y); p *= (0.82 + 0.34 * w) * (1.0 + uBi * n.y * n.y);', /* glsl */`
    uniform vec3 uA, uB, uS; uniform float uO;
    void main() { /*log*/
      vec3 d = normalize(vP); float mu = abs(dot(normalize(vN), normalize(vV))), rim = pow(1.0 - mu, 1.6) + 0.10;
      float q = aF(d * uS.x * 1.7 + uS.y + uT * 0.015), r = 1.0 - abs(2.0 * q - 1.0), f = pow(r, 6.0) + 0.35 * smoothstep(0.45, 0.8, aN(d * uS.x * 3.0));
      gl_FragColor = vec4(mix(uA, uB, smoothstep(0.35, 0.65, aN(d * 2.5 + 4.0))) * (rim * (0.30 + 1.7 * f)) * uO * smoothstep(0.0, 0.12, mu) * 0.55, 1.0);
    }`, { ...ADD, side: THREE.DoubleSide }));
  return { m, U, set(R, o) { m.visible = o > 0.004 && R > 0.002; m.scale.setScalar(Math.max(R, 1e-4)); U.uO.value = o; } };
}
// proton / neutron: półprzezroczysta kula z trzema krążącymi kwarkami
export const nucleonMat = (color, q) => shader({ uC: { value: new THREE.Color(color) }, uQ: { value: q.map(c => new THREE.Color(c)) } }, '', /* glsl */`
  uniform vec3 uC; uniform vec3 uQ[3]; varying vec3 vO;
  void main() { /*log*/
    vec3 N = normalize(vN), E = normalize(vV); float mu = clamp(dot(N, E), 0.0, 1.0), li = 0.55 + 0.45 * clamp(dot(N, normalize(vec3(-0.3, 0.8, 0.5))), 0.0, 1.0);
    vec3 c = uC * uC * (0.35 + 0.5 * li) + uC * pow(1.0 - mu, 2.5) * 0.9 + vec3(0.9) * pow(max(0.0, dot(N, normalize(vec3(-0.35, 0.75, 0.6)))), 40.0) * 0.5;
    for (int i = 0; i < 3; i++) { float a = uT * 2.3 + float(i) * 2.094, b = uT * 1.7 + float(i) * 1.3; vec2 q = vec2(cos(a), sin(a) * cos(b)) * 0.5; float l = length(N.xy - q); c += uQ[i] * (0.9 * exp(-l * l * 28.0) + 0.25 * exp(-l * l * 7.0)); }
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`.replace('varying vec3 vO;', ''));
// planeta: rozżarzona skała → zastygła skorupa ze szczelinami lawy → oceany, lądy i chmury
export function makeHistPlanet(seed = 0) {
  const U = { uHeat: { value: 1 }, uSea: { value: 0 }, uSeed: { value: seed }, uHit: { value: new THREE.Vector4(-1, 0.3, 0, 0) }, uSun: { value: V(-0.5, 0.5, 0.7).normalize() } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 48), shader(U, 'float hh = aF(n * 3.0 + uSeed); p += n * (hh - 0.5) * 0.10 * (1.0 - uSea);', /* glsl */`
    uniform float uHeat, uSea, uSeed; uniform vec4 uHit; uniform vec3 uSun;
    void main() { /*log*/
      vec3 d = normalize(vP), N = normalize(vN), E = normalize(vV); float mu = clamp(dot(N, E), 0.0, 1.0), h = aF(d * 3.0 + uSeed), f = aF(d * 9.0 + uSeed);
      float day = clamp(dot(N, uSun) * 1.1 + 0.12, 0.0, 1.0);
      float cr = 1.0 - abs(2.0 * aF(d * 4.5 + uSeed + 2.0) - 1.0); cr = smoothstep(0.94 - 0.34 * uHeat, 1.02, cr + 0.15 * aN(d * 22.0 + uT * 0.1));
      vec3 rock = mix(vec3(0.10, 0.08, 0.07), vec3(0.30, 0.24, 0.20), f); float land = smoothstep(0.50, 0.53, h + 0.12 * (f - 0.5));
      vec3 sea = mix(vec3(0.015, 0.07, 0.20), vec3(0.03, 0.22, 0.32), smoothstep(0.40, 0.52, h)); vec3 gr = mix(vec3(0.30, 0.22, 0.14), vec3(0.42, 0.36, 0.27), f);
      vec3 c = mix(rock, mix(sea, gr, land), uSea) * (0.10 + 1.15 * day);
      c += uSea * (1.0 - land) * vec3(1.0, 0.9, 0.7) * pow(max(0.0, dot(reflect(-uSun, N), E)), 50.0) * 0.8;
      float cl = smoothstep(0.50, 0.72, aF(d * vec3(3.0, 5.5, 3.0) + vec3(uT * 0.02, 0.0, uT * 0.015) + aN(d * 4.0) * 1.2)); c = mix(c, vec3(0.92) * (0.08 + 1.1 * day), cl * uSea * 0.9);
      float hot = max(cr * min(1.0, uHeat * 1.6), smoothstep(0.55, 1.0, uHeat) * (0.55 + 0.45 * f)); float hd = distance(d, normalize(uHit.xyz)); hot = max(hot, uHit.w * smoothstep(1.4, 0.2, hd + 0.5 * (f - 0.5)));
      c = mix(c, vec3(0.95, 0.13, 0.015) + vec3(0.55, 0.50, 0.16) * pow(hot, 4.0), clamp(hot, 0.0, 1.0)); c += (uSea * vec3(0.25, 0.5, 1.0) * day + uHeat * vec3(1.0, 0.35, 0.08)) * pow(1.0 - mu, 3.0) * 0.8;
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`));
  return { m, U };
}
// żywa komórka: miękka błona, jądro z zapisem genów, przewężenie przy podziale (d = 0…1); oś podziału = x
export function makeHistCell() {
  const U = { uD: { value: 0 } }, g = new THREE.Group();
  const def = 'float x0 = n.x, w = 1.0 - 0.97 * uD * exp(-pow(x0 / mix(0.9, 0.34, uD), 2.0)); p = vec3(p.x * (1.0 + 0.95 * uD), p.yz * w * (1.0 + 0.0 * uD)); p += n * 0.05 * (aN(n * 2.5 + uT * 0.6) - 0.5) * 2.0;';
  const mem = s => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), shader(U, def, /* glsl */`
      void main() { /*log*/
        vec3 N = normalize(vN), E = normalize(vV); float mu = abs(dot(N, E)), rim = pow(1.0 - mu, 2.2); float sp = pow(max(0.0, dot(N, normalize(vec3(-0.4, 0.8, 0.5)))), 60.0);
        vec3 c = mix(vec3(0.10, 0.42, 0.30), vec3(0.55, 1.0, 0.72), rim) * (0.45 + 0.8 * rim) + sp * 0.9; float dots = smoothstep(0.72, 0.8, aN(vP * 13.0)); gl_FragColor = vec4(c, 0.16 + 0.75 * rim + 0.6 * sp + 0.12 * dots);
        #include <colorspace_fragment>
      }`, { transparent: true, depthWrite: false, side: s })); return m; };
  const back = mem(THREE.BackSide), front = mem(THREE.FrontSide); back.renderOrder = 1; front.renderOrder = 6; g.add(back, front);
  // kłębek nici DNA – przy podziale każda komórka dostaje swój
  const pts = []; for (let i = 0; i <= 260; i++) { const a = i / 260 * Math.PI * 2; pts.push(V(Math.sin(a * 3) + 0.6 * Math.sin(a * 7 + 1), Math.cos(a * 4) + 0.5 * Math.cos(a * 9), Math.sin(a * 5 + 2)).multiplyScalar(0.17)); }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 260, 0.018, 5, true), mat = new THREE.MeshStandardMaterial({ color: 0xffc85a, emissive: 0x6a3a08, roughness: 0.5 });
  const dna = [new THREE.Mesh(geo, mat), new THREE.Mesh(geo, mat)]; g.add(...dna);
  return { g, U, set(R, d) { g.visible = R > 0.002; g.scale.setScalar(R); U.uD.value = d; dna[1].visible = d > 0.02; dna.forEach((m, i) => { const s = i ? 1 : -1; m.position.x = s * 1.0 * d; m.scale.setScalar(d > 0.02 ? mix(0.8, 1, d) : 1); m.rotation.set(T.value * 0.2, T.value * 0.3 * s, 0); }); } };
}

// --- materiały i ukształtowanie terenu -------------------------------------------------------------------------------
// ziarno i nierówności powierzchni liczone z położenia (skały, skóra, skórka chleba)
export function grain(mat, k = 0.5, s = 30, bump = 0.4, dark = [0.35, 0.35, 0.35]) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGr = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vGr;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat gr = aF(vGr * ${s.toFixed(1)}); diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(${dark.map(v => v.toFixed(3)).join(',')}), vec3(1.35), gr), ${k.toFixed(2)});`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); float hx = dFdx(gr), hy = dFdy(gr); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1); vec3 sg = sign(dt) * (hx * r1 + hy * r2); normal = normalize(abs(dt) * normal - ${(bump / s).toFixed(5)} * sg); }`);
  };
  mat.customProgramCacheKey = () => 'grain' + [k, s, bump, dark].join() + (prev ? prev.toString().length : 0); return mat;
}
// kawałek krajobrazu, który na brzegach rozpływa się we mgle
export function makeHistGround({ R = 1.5, y = -0.35, height, color, fade = 0.45, rough = 1 }) {
  const NR = 46, NA = 96, pos = [], col = [], idx = [], c = new THREE.Color();
  for (let i = 0; i <= NR; i++) for (let j = 0; j < NA; j++) { const r = R * Math.pow(i / NR, 1.25), a = j / NA * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, h = height(x, z); pos.push(x, h, z); color(c, x, z, h); col.push(c.r, c.g, c.b, 1 - sm(r / R, fade, 0.98)); }
  for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * NA + j, b = i * NA + (j + 1) % NA; idx.push(a, b, a + NA, b, b + NA, a + NA); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, grain(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: rough }), 0.55, 42, 0.5)); m.position.y = y; m.renderOrder = -2; return m;
}
const paint = (g, fn) => { const p = g.attributes.position, c = new THREE.Color(), a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { fn(c, p.getX(i), p.getY(i), p.getZ(i), i); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const flat = gs => mergeGeometries(gs.map(g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'color'].includes(k)) q.deleteAttribute(k); return q; }), false);
// bryła rozpięta na przekrojach wzdłuż krzywej: pts = [[x, y, z, szerokość, wysokość], …]
function loft(pts, seg = 40, rad = 18) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], p[2])), false, 'centripetal'), pos = [], par = [], idx = [], t = V(0, 0, 0), side = V(0, 0, 0), up = V(0, 0, 0);
  for (let i = 0; i <= seg; i++) {
    const s = i / seg, q = c.getPoint(s), f = s * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(f)), u = f - k, uu = u * u * (3 - 2 * u), w = mix(pts[k][3], pts[k + 1][3], uu), h = mix(pts[k][4], pts[k + 1][4], uu);
    c.getTangent(s, t); side.crossVectors(t, Math.abs(t.y) > 0.95 ? V(1, 0, 0) : UP).normalize(); up.crossVectors(side, t);
    for (let j = 0; j <= rad; j++) { const a = j / rad * Math.PI * 2; pos.push(q.x + side.x * Math.cos(a) * w + up.x * Math.sin(a) * h, q.y + side.y * Math.cos(a) * w + up.y * Math.sin(a) * h, q.z + side.z * Math.cos(a) * w + up.z * Math.sin(a) * h); par.push(s); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.userData.s = par; return g;
}

// --- zauropod: jedna gładka siatka; szyja, ogon i nogi zginane w karcie graficznej (głowa w stronę −x) -----------------------
export function makeHistDino() {
  const NB = V(-0.115, 0.215, 0), TB = V(0.12, 0.2, 0), parts = [];
  const add = (g, kind, fn) => { const p = g.attributes.position, a = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const v = fn ? fn(i, p.getX(i), p.getY(i), p.getZ(i), g.userData.s && g.userData.s[i]) : 0; a.set(Array.isArray(v) ? v : [kind, v, 0, 0], i * 4); } g.setAttribute('aB', new THREE.BufferAttribute(a, 4)); parts.push(g.index ? g.toNonIndexed() : g); };
  add(loft([[-0.17, 0.225, 0, 0.018, 0.02], [-0.13, 0.215, 0, 0.044, 0.05], [-0.07, 0.195, 0, 0.068, 0.076], [0, 0.185, 0, 0.078, 0.086], [0.07, 0.192, 0, 0.07, 0.078], [0.12, 0.2, 0, 0.048, 0.054], [0.16, 0.2, 0, 0.02, 0.024]], 34, 22), 0);
  const neckP = [[-0.10, 0.212, 0, 0.044, 0.050], [-0.15, 0.245, 0, 0.032, 0.037], [-0.20, 0.295, 0, 0.024, 0.027], [-0.245, 0.355, 0, 0.0195, 0.021], [-0.285, 0.405, 0, 0.0175, 0.0185], [-0.312, 0.424, 0, 0.0185, 0.0195], [-0.338, 0.424, 0, 0.0195, 0.0185], [-0.362, 0.416, 0, 0.0135, 0.0115], [-0.378, 0.412, 0, 0.004, 0.004]];
  add(loft(neckP, 64, 16), 1, (i, x, y, z, s) => sm(s, 0, 0.8) * 0.9 + 0.1 * s);
  add(loft([[0.10, 0.205, 0, 0.05, 0.056], [0.18, 0.19, 0, 0.031, 0.036], [0.27, 0.155, 0, 0.0185, 0.021], [0.37, 0.12, 0, 0.010, 0.011], [0.47, 0.105, 0, 0.0045, 0.005], [0.54, 0.11, 0, 0.001, 0.001]], 50, 14), 2, (i, x, y, z, s) => s);
  [[-0.085, 0.046, 0, 0.9], [-0.085, -0.046, Math.PI, 0.9], [0.08, 0.05, 1.6, 1.08], [0.08, -0.05, Math.PI + 1.6, 1.08]].forEach(([x, z, ph, k]) => {
    add(loft([[x, 0.2, z * 0.72, 0.026 * k, 0.030 * k], [x, 0.155, z, 0.030 * k, 0.033 * k], [x + 0.004, 0.10, z, 0.020 * k, 0.022 * k], [x, 0.055, z, 0.0165 * k, 0.018 * k], [x, 0.02, z, 0.0185 * k, 0.020 * k], [x - 0.003, 0.002, z, 0.021 * k, 0.024 * k], [x - 0.003, 0, z, 0.001, 0.001]], 26, 12), 3, () => [3, ph, x, 0.16]);
  });
  for (const g of parts) { delete g.userData.s; } const geo = mergeGeometries(parts, false);
  { // miękkie cieniowanie: normalne z siatek są już policzone; barwy: jasny brzuch, ciemne pręgi na grzbiecie
    const n = geo.attributes.normal, b = geo.attributes.aB; paint(geo, (c, x, y, z, i) => { const nk = b.getX(i) === 1 || b.getX(i) === 2 ? 0.5 : 1, up = n.getY(i), st = sm(noise(x * 34 + 9, y * 9, z * 9) + 0.25 * noise(x * 90, y * 40, z * 40), 0.55, 0.8) * sm(up, -0.1, 0.6); c.setRGB(0.20, 0.23, 0.12).lerp(new THREE.Color(0.52, 0.46, 0.32), sm(-up, -0.15, 0.7) * nk).lerp(new THREE.Color(0.07, 0.085, 0.05), st * 0.8); }); }
  const U = { uNeck: { value: 0 }, uTail: { value: 0 }, uWalk: { value: new THREE.Vector2() }, uBr: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = `attribute vec4 aB; uniform float uNeck, uTail, uBr; uniform vec2 uWalk;\nvec2 dR(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
    void dBend(inout vec3 p, inout vec3 n) { if (aB.x > 0.5 && aB.x < 1.5) { float a = uNeck * aB.y; p.xy = vec2(${NB.x}, ${NB.y}) + dR(p.xy - vec2(${NB.x}, ${NB.y}), a); n.xy = dR(n.xy, a); }
      else if (aB.x > 1.5 && aB.x < 2.5) { float a = uTail * aB.y; p.xz = vec2(${TB.x}, 0.0) + dR(p.xz - vec2(${TB.x}, 0.0), a); n.xz = dR(n.xz, a); }
      else if (aB.x > 2.5) { float a = sin(uWalk.x + aB.y) * 0.34 * uWalk.y, k = max(0.0, cos(uWalk.x + aB.y)) * 0.55 * uWalk.y; float lo = smoothstep(0.10, 0.06, p.y); vec2 kn = vec2(aB.z, 0.085); p.xy = mix(p.xy, kn + dR(p.xy - kn, k), lo); vec2 hp = vec2(aB.z, aB.w); p.xy = hp + dR(p.xy - hp, a); n.xy = dR(n.xy, a + k * lo); }
      else p.yz = vec2(0.19, 0.0) + (p.yz - vec2(0.19, 0.0)) * (1.0 + uBr); }\n` + sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 dP = position, objectNormal = normal; dBend(dP, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = dP;'); };
  grain(mat, 0.45, 95, 0.55);
  const g = new THREE.Group(), body = new THREE.Mesh(geo, mat), eyeM = new THREE.MeshStandardMaterial({ color: 0x120c06, roughness: 0.15 }), eyes = [1, -1].map(s => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 12, 8), eyeM); g.add(m); return [m, s]; }); body.frustumCulled = false; g.add(body);
  const at = (x, y, z, out) => { const a = U.uNeck.value, c = Math.cos(a), s = Math.sin(a), dx = x - NB.x, dy = y - NB.y; return out.set(NB.x + dx * c - dy * s, NB.y + dx * s + dy * c, z); };
  return { g, head: out => at(-0.372, 0.408, 0, out),
    headFor(a, out) { const k = U.uNeck.value; U.uNeck.value = a; this.head(out); U.uNeck.value = k; return out; },
    set(neck, walkPh, walk, tm) { U.uNeck.value = neck; U.uTail.value = 0.28 * Math.sin(tm * 0.9) + 0.12 * Math.sin(walkPh); U.uWalk.value.set(walkPh, walk); U.uBr.value = 0.018 * Math.sin(tm * 1.6); body.position.y = 0.004 * Math.abs(Math.sin(walkPh)) * walk; for (const [m, s] of eyes) { at(-0.334, 0.4315, s * 0.0168, m.position); } } };
}

// --- rośliny ------------------------------------------------------------------------------------------------------
// paproć: łukowate liście z piórkami; userData.leaf = miejsce na liściu, do którego trafia atom
export function makeHistFern(fronds = 11, seed = 1) {
  const pos = [], col = []; let leaf = null; const tri = (a, b, c, k) => { for (const v of [a, b, c]) { pos.push(v.x, v.y, v.z); col.push(0.10 * k + 0.05 * v.y, 0.30 * k + 0.25 * v.y, 0.06 * k); } };
  for (let f = 0; f < fronds; f++) {
    const a = f / fronds * Math.PI * 2 + 0.2, L = f === 0 ? 1 : 0.8 + 0.35 * noise(f * 3.1 + seed), ca = Math.cos(a) * L, sa = Math.sin(a) * L, c = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(ca * 0.1, 0.3 * L, sa * 0.1), V(ca * 0.30, 0.14, sa * 0.30)), side = V(-Math.sin(a), 0, Math.cos(a)), N = 26;
    if (f === 0) leaf = c.getPoint(0.62);
    for (let i = 0; i < N; i++) { const s = 0.12 + 0.88 * i / N, s2 = s + 0.88 / N, p = c.getPoint(s), q = c.getPoint(Math.min(1, s2)), t = c.getTangent(s), w = 0.0022 * (1.2 - s), r = side.clone().multiplyScalar(w); tri(p.clone().add(r), p.clone().sub(r), q.clone().add(r), 0.7); tri(p.clone().sub(r), q.clone().sub(r), q.clone().add(r), 0.7);
      const len = 0.072 * Math.sin(Math.PI * Math.pow(s, 0.8)) * (1 - 0.35 * s) + 0.004, wd = 0.0085; for (const sg of [-1, 1]) { const o = side.clone().multiplyScalar(sg * len).addScaledVector(t, len * 0.35).addScaledVector(UP, -len * 0.22), m = p.clone().addScaledVector(o, 0.4), e = p.clone().add(o), k = 0.75 + 0.5 * noise(i * 1.7, f * 5 + sg, seed); const m1 = m.clone().addScaledVector(t, wd), m2 = m.clone().addScaledVector(t, -wd); m1.y += 0.002; tri(p, m1, m2, k); tri(m2, m1, e, k * 1.12); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); g.userData.leaf = leaf; return g;
}
const windy = (mat, amp, freq = 1.6) => { mat.onBeforeCompile = sh => { sh.uniforms.uT = T; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  vec3 wO = instanceMatrix[3].xyz;
  #else
  vec3 wO = vec3(0.0);
  #endif
  float wA = sin(uT * ${freq.toFixed(2)} - wO.x * 4.0 + wO.z * 2.0) + 0.5 * sin(uT * ${(freq * 2.3).toFixed(2)} + wO.x * 11.0 + position.y * 5.0), wH = position.y * position.y; transformed.x += wA * wH * ${amp.toFixed(3)}; transformed.z += 0.4 * wA * wH * ${amp.toFixed(3)};`); }; mat.customProgramCacheKey = () => 'wind' + amp + freq; return mat; };
export const leafMat = amp => windy(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 }), amp);
// drzewo sprzed 70 mln lat (araukaria): wysoki pień i parasol gałęzi; fog – barwa mgły
export function makeHistTrees(list, fog) {
  const gs = [], F = new THREE.Color(fog);
  for (const [x, y, z, h, k, sd] of list) { const tr = new THREE.CylinderGeometry(0.006 * h * 2, 0.013 * h * 2, h, 7); tr.translate(x, y + h / 2, z); gs.push(paint(tr.toNonIndexed(), c => c.setRGB(0.16, 0.10, 0.06).lerp(F, k)));
    for (let i = 0; i < 7; i++) { const r = h * (0.36 - 0.028 * i) * (0.85 + 0.3 * noise(i * 3, sd)), b = new THREE.SphereGeometry(1, 18, 11), p = b.attributes.position; for (let j = 0; j < p.count; j++) { const u = 0.72 + 0.6 * noise(p.getX(j) * 3 + i * 5, p.getY(j) * 3 + sd, p.getZ(j) * 3); p.setXYZ(j, p.getX(j) * r * u, p.getY(j) * r * 0.22 * u, p.getZ(j) * r * u); } b.translate(x + (noise(i, sd) - 0.5) * 0.03, y + h * (0.70 + 0.055 * i), z); b.computeVertexNormals(); gs.push(paint(b, (c, X, Y, Z) => c.setRGB(0.05, 0.14 + 0.05 * noise(X * 30, Y * 30, Z * 30), 0.05).lerp(F, k))); } }
  return new THREE.Mesh(flat(gs), grain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0.75, 34, 1.6));
}
// łan zboża: źdźbła, liście, kłosy z ziarnami i ośćmi; dojrzewa z zieleni w złoto, kołysze się; ścinany od lewej do prawej
export function makeHistWheat(count, area, main) {
  const h0 = 0.34, gs = [], tri = [], tc = []; const st = new THREE.CylinderGeometry(0.0016, 0.0024, h0, 4, 4, true); st.translate(0, h0 / 2, 0); gs.push(paint(st.toNonIndexed(), c => c.setRGB(0.9, 0.9, 0.8)));
  for (const [y, s] of [[0.09, 1], [0.17, -1]]) { let p = V(0, y, 0); for (let i = 0; i < 4; i++) { const f = (i + 1) / 4, q = V(s * 0.075 * f, y + 0.09 * Math.sin(f * 2.4), 0.012 * f), w = 0.0042 * (1 - f * 0.9); tri.push(p.x, p.y, p.z - 0.003, p.x, p.y, p.z + 0.003, q.x, q.y, q.z + w, p.x, p.y, p.z - 0.003, q.x, q.y, q.z + w, q.x, q.y, q.z - w); for (let k = 0; k < 6; k++) tc.push(0.8, 0.95, 0.7); p = q; } }
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const y = h0 + 0.004 + i * 0.0085, a = i * 1.57 + (s > 0 ? Math.PI : 0) * 1, b = new THREE.OctahedronGeometry(1, 0); b.scale(0.0042, 0.0075, 0.0042); const x = Math.cos(a) * 0.0045, z = Math.sin(a) * 0.0045; b.translate(x, y, z); gs.push(paint(b, c => c.setRGB(1.05, 1, 0.85))); const e = V(x * 5.5, y + 0.052, z * 5.5); tri.push(x - 0.0006, y, z, x + 0.0006, y, z, e.x, e.y, e.z); for (let k = 0; k < 3; k++) tc.push(1, 1, 0.8); }
  const lf = new THREE.BufferGeometry(); lf.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); lf.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3)); lf.computeVertexNormals(); gs.push(lf);
  const U = { uRipe: { value: 0 }, uCut: { value: 0 } }, mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 }); windy(mat, 0.16, 1.5); const w = mat.onBeforeCompile;
  mat.onBeforeCompile = sh => { w(sh); Object.assign(sh.uniforms, U); sh.vertexShader = 'uniform float uCut, uRipe; varying vec3 vRp;\n' + sh.vertexShader.replace('#include <project_vertex>', `float cutK = smoothstep(0.0, 0.10, uCut * 1.9 - 0.85 - wO.x); transformed = mix(transformed, vec3(position.y * 0.9, 0.004, position.z + position.x), smoothstep(0.0, 0.6, cutK)) * (1.0 - smoothstep(0.55, 1.0, cutK));
      vRp = mix(vec3(0.20, 0.42, 0.10), vec3(0.86, 0.60, 0.20), clamp(uRipe * 1.5 - 0.5 * fract(wO.x * 37.0) - 0.15 * (1.0 - position.y * 2.4), 0.0, 1.0)) * (0.45 + 1.6 * position.y);\n#include <project_vertex>`); sh.fragmentShader = 'varying vec3 vRp;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vRp;'); }; mat.customProgramCacheKey = () => 'histWheat';
  const m = new THREE.InstancedMesh(flat(gs), mat, count), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < count; i++) { let x, z; if (!i) { x = main.x; z = main.z; } else do { x = (Math.random() - 0.5) * 2 * area[0]; z = -area[1] + Math.random() * (area[1] + area[2]); } while (Math.hypot(x - main.x, z - main.z) < 0.045); const s = i ? 0.85 + 0.35 * Math.random() : main.h / h0; e.set((Math.random() - 0.5) * (i ? 0.14 : 0), Math.random() * 6.28, (Math.random() - 0.5) * (i ? 0.14 : 0)); m.setMatrixAt(i, M.compose(V(x, 0, z), q.setFromEuler(e), V(1, 1, 1).multiplyScalar(s))); } m.frustumCulled = false; return { m, U };
}
// bochenek z nacięciami, kromka i deska
export function makeHistBread() {
  const g = new THREE.Group(), geo = new THREE.SphereGeometry(1, 72, 48), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const up = Math.max(0, y); if (y < 0) y *= 0.45; let k = 1 + 0.05 * (noise(x * 3 + 5, y * 3, z * 3) - 0.5); const cut = [-0.55, -0.18, 0.18, 0.55].reduce((a, c) => Math.max(a, Math.exp(-(((x - c - z * 0.28) / 0.045) ** 2))), 0) * sm(up, 0.35, 0.75); k -= 0.085 * cut; p.setXYZ(i, x * 0.155 * k, y * 0.088 * k + 0.036, z * 0.088 * k); }
  geo.computeVertexNormals(); const P0 = new THREE.Color(0.62, 0.30, 0.10), P1 = new THREE.Color(0.33, 0.13, 0.04), CR = new THREE.Color(0.90, 0.72, 0.46);
  paint(geo, (c, x, y, z) => { const X = x / 0.155, Z = z / 0.088, up = sm(y, 0.05, 0.10), cut = [-0.55, -0.18, 0.18, 0.55].reduce((a, q) => Math.max(a, Math.exp(-(((X - q - Z * 0.28) / 0.06) ** 2))), 0) * up; c.copy(P0).lerp(P1, 0.75 * sm(fbm(X * 4 + 3, y * 30, Z * 4), 0.35, 0.7) * up).lerp(CR, 0.8 * cut); });
  const loaf = new THREE.Mesh(geo, grain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), 0.35, 120, 0.7, [0.55, 0.45, 0.35])); g.add(loaf);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.014, 0.25), grain(new THREE.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.6 }), 0.5, 22, 0.2)); board.position.set(0.03, -0.007, 0.01); g.add(board);
  const sl = makeHistSlice(); sl.scale.setScalar(1.05); sl.position.set(0.175, 0.012, 0.06); sl.rotation.set(-Math.PI / 2 + 0.05, 0, 0.5); g.add(sl); return g;
}
export function makeHistSlice() {                            // kromka: jasny miękisz z dziurkami i skórka
  const s = new THREE.Shape(); s.moveTo(-0.05, -0.034); s.lineTo(0.05, -0.034); s.bezierCurveTo(0.066, -0.02, 0.07, 0.03, 0.03, 0.036); s.bezierCurveTo(0.012, 0.042, -0.012, 0.042, -0.03, 0.036); s.bezierCurveTo(-0.07, 0.03, -0.066, -0.02, -0.05, -0.034);
  const g = new THREE.Group(), cr = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.011, bevelEnabled: true, bevelSize: 0.0022, bevelThickness: 0.0016, bevelSegments: 2, curveSegments: 14 }), [grain(new THREE.MeshStandardMaterial({ color: 0xf0d8a8, roughness: 0.95 }), 0.6, 170, 1.2, [0.55, 0.42, 0.28]), new THREE.MeshStandardMaterial({ color: 0xa5642a, roughness: 0.7 })]); g.add(cr); return g;
}

// --- dno oceanu: jasne kominy (jak Lost City na Atlantyku) ----------------------------------------------------------------
export function makeHistVents(list) {
  const gs = []; for (const [x, y, z, h, r, sd] of list) { const g = new THREE.CylinderGeometry(r * 0.28, r, h, 26, 34, false), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), a = Math.atan2(Z, X), f = (Y + h / 2) / h, k = 1 + 0.75 * (fbm(Math.cos(a) * 1.8 + sd, f * 6 + sd, Math.sin(a) * 1.8) - 0.45) + 0.25 * Math.max(0, Math.sin(f * 23 + 2 * noise(a, sd))) * (1 - f); p.setXYZ(i, X * k + (noise(f * 3, sd) - 0.5) * r * 1.3 * f, Y + (f > 0.97 ? 0 : 0.012 * noise(a * 3, f * 9, sd)), Z * k); } g.translate(x, y + h / 2, z); g.computeVertexNormals(); gs.push(paint(g, (c, X, Y, Z) => { const f = clamp((Y - y) / h, 0, 1); c.setRGB(0.34, 0.33, 0.30).lerp(new THREE.Color(0.86, 0.82, 0.72), sm(f + 0.4 * noise(X * 40, Y * 40, Z * 40), 0.25, 1.0)); })); }
  return new THREE.Mesh(flat(gs), grain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 0.5, 60, 0.8));
}

// --- przekrój skorupy ziemskiej: ocean, płyta wsuwająca się pod kontynent, wulkan ------------------------------------------
export function makeHistCrust() {
  const g = new THREE.Group(), X0 = -0.65, X1 = 0.65, Y0 = -0.42, D = 0.44, W = 768, H = 440, YT = 0.32, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), im = c.createImageData(W, H), d = im.data, land = x => 0.128 + 0.035 * sm(x, 0.16, 0.3) + 0.012 * noise(x * 16, 3) - 0.21 * (1 - sm(x, 0.10, 0.20));
  const cone = (x, z) => { const r = Math.hypot(x - 0.35, z) / 0.17; return r > 1 ? 0 : 0.185 * Math.pow(1 - r, 1.25) * (0.86 + 0.3 * noise(Math.atan2(z, x - 0.35) * 5, r * 3)) - 0.035 * Math.exp(-((r / 0.09) ** 2)); };
  const row = j => { for (let i = 0; i < W; i++) {                                  // obraz czoła przekroju
    const x = X0 + (X1 - X0) * i / W, y = YT + (Y0 - YT) * j / H, n = fbm(x * 9 + 4, y * 9, 1), f = noise(x * 90, y * 90, 2); let R, G, B, A = 255;
    const heat = clamp((-0.08 - y) / 0.44, 0, 1), m = noise(x * 4 + 2 * n, y * 5, 7); R = 0.42 + 0.52 * heat * (0.6 + 0.6 * m); G = 0.10 + 0.30 * heat * heat * (0.3 + m); B = 0.05 + 0.05 * heat;              // płaszcz
    const e = x - 0.14, dive = e > 0 ? -e * 1.03 : 0, sTop = -0.07 + dive, th = e > 0 ? 0.115 : 0.082; let slab = y < sTop && y > sTop - th && (e < 0 || e < 0.40), oc = false;
    const surf = land(x) + (x > 0.18 ? cone(x, 0.2) : 0);
    if (x > 0.1 && y > sTop && y < surf) { const st = Math.sin((y + 0.03 * n + 0.10 * Math.sin(x * 9)) * 210), k = 0.36 + 0.10 * st + 0.18 * n; R = k * 1.12; G = k * 0.86; B = k * 0.62; }                 // kontynent
    if (slab) { const k = 0.17 + 0.12 * n + 0.04 * f, hot = e > 0 ? sm(e, 0.18, 0.40) : 0; R = mix(k, 0.95, hot * 0.75); G = mix(k * 1.04, 0.30, hot * 0.75); B = mix(k * 1.16, 0.08, hot * 0.75); const sd = (y - (sTop - 0.014)) / 0.014; if (sd > 0) { const w = 0.74 + 0.16 * Math.sin(y * 900) + 0.1 * f; R = mix(w, R, hot); G = mix(w * 0.92, G, hot); B = mix(w * 0.74, B, hot); } }
    if (y >= sTop && y > (x > 0.1 ? surf : -0.07)) { A = 0; if (y < 0.125 && x < 0.2) { oc = true; const q = clamp((0.125 - y) / 0.2, 0, 1); R = mix(0.10, 0.01, q); G = mix(0.42, 0.10, q); B = mix(0.62, 0.30, q); A = 205; } }
    const mx = (x - 0.325) / 0.085, my = (y + 0.17) / 0.055, ch = mx * mx + my * my + 0.5 * (n - 0.5); if (ch < 1.15 && !oc) { const q = sm(1.15 - ch, 0, 0.5); R = mix(R, 1.0, q); G = mix(G, 0.42 + 0.25 * (1 - ch), q); B = mix(B, 0.08, q); }                 // komora magmowa
    const cx = 0.33 + (y + 0.12) * 0.045 + 0.006 * Math.sin(y * 40), cw = Math.abs(x - cx) / 0.0095; if (y > -0.17 && y < surf && cw < 1.4) { const q = 1 - sm(cw, 0.7, 1.4); R = mix(R, 1, q); G = mix(G, 0.5, q); B = mix(B, 0.1, q); }
    const o = (j * W + i) * 4, gr = 0.9 + 0.2 * f; d[o] = clamp(R * gr, 0, 1) ** 0.4545 * 255; d[o + 1] = clamp(G * gr, 0, 1) ** 0.4545 * 255; d[o + 2] = clamp(B * gr, 0, 1) ** 0.4545 * 255; d[o + 3] = A;
  } };
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  // obraz powstaje po kilka milisekund na klatkę, żeby nic nie przycinało
  let jj = 0; const paintRows = () => { const t0 = performance.now(); while (jj < H && performance.now() - t0 < 3) row(jj++); if (jj < H) setTimeout(paintRows, 10); else { c.putImageData(im, 0, 0); tex.needsUpdate = true; } }; paintRows();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, YT - Y0), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.02 })); face.position.set(0, (YT + Y0) / 2, D / 2); face.renderOrder = 2; g.add(face);
  const side = (x, top) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(D, top - Y0), grain(new THREE.MeshStandardMaterial({ color: x < 0 ? 0x5a2414 : 0x5f4430, emissive: 0x1c0600, roughness: 1 }), 0.6, 16, 0.4)); m.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2; m.position.set(x, (top + Y0) / 2, 0); g.add(m); }; side(X0, -0.07); side(X1, land(X1));
  // powierzchnia: dno oceanu, wybrzeże, góry i stożek wulkanu
  const NX = 150, NZ = 44, geo = new THREE.PlaneGeometry(X1 - X0, D, NX, NZ); geo.rotateX(-Math.PI / 2); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, Math.max(-0.07 + 0.012 * noise(x * 14, z * 14), land(x)) + cone(x, z) + (x > 0.2 ? 0.05 * sm(noise(x * 8 + 3, z * 8), 0.45, 0.9) * sm(Math.abs(z) + Math.max(0, x - 0.5), 0.08, 0.2) * (1 - sm(Math.abs(z), 0.19, 0.22)) : 0)); }
  geo.computeVertexNormals(); const nn = geo.attributes.normal;
  paint(geo, (q, x, y, z, i) => { const n = noise(x * 30, z * 30), st = 1 - nn.getY(i); if (y < 0.122) q.setRGB(0.62, 0.56, 0.42).lerp(new THREE.Color(0.30, 0.34, 0.33), sm(0.12 - y, 0.01, 0.1)); else { q.setRGB(0.12 + 0.05 * n, 0.24 + 0.08 * n, 0.06).lerp(new THREE.Color(0.20, 0.16, 0.13), Math.max(sm(st, 0.1, 0.35), sm(y, 0.19, 0.24))).lerp(new THREE.Color(0.55, 0.12, 0.02), 0.6 * sm(0.03 - Math.hypot(x - 0.35, z), 0, 0.02)); if (y < 0.133) q.setRGB(0.62, 0.55, 0.38); } });
  const top = new THREE.Mesh(geo, grain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0.45, 45, 0.6)); g.add(top);
  // żywa woda
  const wg = new THREE.PlaneGeometry(0.84, D, 60, 24); wg.rotateX(-Math.PI / 2); wg.translate(-0.23, 0.125, 0);
  const water = new THREE.Mesh(wg, shader({}, 'p.y += 0.004 * sin(p.x * 34.0 + uT * 1.6) + 0.003 * sin(p.z * 41.0 - uT * 1.3 + p.x * 17.0);', `void main() { /*log*/ vec3 E = normalize(vV); vec2 q = vP.xz * 60.0; vec3 N = normalize((viewMatrix * vec4(0.35 * (aN(vec3(q, uT)) - 0.5), 1.0, 0.35 * (aN(vec3(q + 9.0, uT)) - 0.5), 0.0)).xyz); float fr = pow(1.0 - clamp(dot(N, E), 0.0, 1.0), 4.0), sp = pow(max(0.0, dot(reflect(-E, N), normalize((viewMatrix * vec4(-0.4, 0.6, -0.5, 0.0)).xyz))), 60.0);
    gl_FragColor = vec4(mix(vec3(0.01, 0.13, 0.24), vec3(0.45, 0.65, 0.8), fr) + sp, 0.72 + 0.25 * fr);\n#include <colorspace_fragment>\n}`, { transparent: true, depthWrite: false })); water.renderOrder = 3; g.add(water);
  const lava = new THREE.Mesh(new THREE.CircleGeometry(0.02, 20), shader({}, '', 'void main() { /*log*/ float n = aF(vP * 160.0 + uT * 0.4); gl_FragColor = vec4(mix(vec3(0.5, 0.05, 0.0), vec3(1.6, 0.8, 0.25), n), 1.0);\n#include <colorspace_fragment>\n}')); lava.rotation.x = -Math.PI / 2; lava.position.set(0.35, 0.293, 0); g.add(lava);
  // drzewka na kontynencie
  const ts = []; for (let i = 0; i < 90; i++) { const x = 0.2 + Math.random() * 0.44, z = (Math.random() - 0.5) * D * 0.94; if (Math.hypot(x - 0.35, z) < 0.16) continue; const y = land(x), k = 0.012 + 0.012 * Math.random(), q = new THREE.ConeGeometry(k * 0.45, k * 1.5, 6); q.translate(x, y + k * 0.8, z); ts.push(paint(q.toNonIndexed(), o => o.setRGB(0.05, 0.16 + 0.06 * Math.random(), 0.05))); } g.add(new THREE.Mesh(flat(ts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
  g.scale.setScalar(0.8); g.position.y = -0.24; return g;
}
// sieć żył i tętnic z płynącą krwią (człowiek stoi na y = −0,52, wysokość 0,85)
export function makeHistVessels() {
  const L = [[[0.012, 0.13], [0.01, 0.19], [0, 0.25], [0.004, 0.31]], [[0.012, 0.13], [0.02, 0.165], [0, 0.10], [0, 0.0], [0, -0.075]]]; for (const s of [-1, 1]) L.push([[0.005, 0.165], [s * 0.05, 0.178], [s * 0.10, 0.155], [s * 0.118, 0.06], [s * 0.138, -0.03], [s * 0.153, -0.12]], [[0, -0.07], [s * 0.04, -0.10], [s * 0.055, -0.22], [s * 0.065, -0.36], [s * 0.075, -0.49]], [[0, 0.02], [s * 0.035, 0.03], [s * 0.05, 0.0], [s * 0.03, -0.03]], [[0.005, 0.175], [s * 0.022, 0.22], [s * 0.03, 0.27], [s * 0.016, 0.305]]);
  const gs = L.map(p => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(q => V(q[0], q[1], 0.045))), 40, 0.0028, 6); return g.toNonIndexed(); });
  return new THREE.Mesh(mergeGeometries(gs, false), shader({ uO: { value: 0 } }, 'void main() { vP = vec3(uv.x, uv.y, position.x); vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n}', `uniform float uO; void main() { /*log*/ float mu = abs(dot(normalize(vN), normalize(vV))), pu = pow(0.5 + 0.5 * sin(vP.x * 26.0 - uT * 7.0), 4.0); gl_FragColor = vec4(vec3(1.0, 0.12, 0.10) * (0.35 + 1.2 * pu) * mu * uO, 1.0);\n#include <colorspace_fragment>\n}`, { ...ADD, depthTest: false }));
}
// wstęga śladu za atomem
export function makeHistTrail(N) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(N * 6), col = new Float32Array(N * 6), idx = []; for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, ...ADD, depthTest: false })); m.frustumCulled = false; m.renderOrder = 12;
  const t = V(0, 0, 0), s = V(0, 0, 0), e = V(0, 0, 0);
  return { m, update(P, eye) { const n = P.length; for (let i = 0; i < n; i++) { const p = P[i]; t.copy(P[Math.min(n - 1, i + 1)]).sub(P[Math.max(0, i - 1)]); s.crossVectors(t, e.copy(eye).sub(p)); const l = s.length(), f = (i + 1) / n; s.multiplyScalar(l > 1e-9 ? 0.0042 * f / l : 0); pos.set([p.x + s.x, p.y + s.y, p.z + s.z, p.x - s.x, p.y - s.y, p.z - s.z], i * 6); const k = f * f * 0.8; col.set([k, 0.68 * k, 0.25 * k, k, 0.68 * k, 0.25 * k], i * 6); } g.setDrawRange(0, Math.max(0, n - 1) * 6); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; } };
}
