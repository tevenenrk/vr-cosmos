// Okolica startowiska pod Kołobrzegiem (30 × 30 km) – wspólna dla trybów „Start rakiety” i „Lądowanie”.
// Prawdziwe dane: zdjęcie satelitarne Sentinel-2, wysokości Copernicus DEM, budynki i drogi z Overture Maps / OpenStreetMap,
// las i linia brzegowa z ESA WorldCover. Samo startowisko (stół, wieże, hale) jest wymyślone.
// Układ wyrzutni: x = wschód, y = góra, z = południe [m]; y = 0 to płyta startowa (4 m nad morzem).
// Z daleka teren wygląda jak zdjęcie, a z bliska jest zbudowany z brył: drzewa, domy, fale, molo, latarnia.
import { buildMolo, PIER, PIER_H } from './molo.js';
export { PIER, PIER_H };
import * as THREE from 'three';
import { R_EARTH, FILM, SUN_I, sunTransmittance, detailTexture } from './earth.js';
import { mulberry } from './pad-ground.js';

export const HALF = 15000, SEA_Y = -4;
const curv = (x, z) => (x * x + z * z) / (2 * R_EARTH);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// wspólne oświetlenie i mgiełka powietrza (te same liczby co w earth.js, tylko na krótkim odcinku)
export const AIR = /* glsl */`
uniform vec3 uSun, uTs, uE, uSky, uEye; uniform float uEyeH, uExposure, uAirK;
${FILM}
const vec3 A_BR = vec3(5.802e-6, 13.558e-6, 33.1e-6), A_BO = vec3(0.65e-6, 1.881e-6, 0.085e-6);
float airAvg(float h0, float h1, float H) { float a = exp(-h0 / H), b = exp(-h1 / H), d = h0 - h1; return abs(d) < 2.0 ? a : H * (b - a) / d; }
vec3 air(vec3 col, vec3 P) {
  vec3 v = P - uEye; float d = max(length(v), 1e-3); vec3 dir = v / d;
  float h1 = max(P.y + dot(P.xz, P.xz) / 12742000.0 + 4.0, 0.0), aR = airAvg(uEyeH, h1, 8000.0), aM = airAvg(uEyeH, h1, 1200.0);
  vec3 ext = (A_BR + A_BO) * aR + 4.44e-6 * aM, T = exp(-ext * d);
  float mu = dot(dir, uSun), pR = 0.0596831 * (1.0 + mu * mu), pM = 0.1193662 * 0.4224 * (1.0 + mu * mu) / (2.5776 * pow(max(1e-4, 1.5776 - 1.52 * mu), 1.5));
  vec3 sc = (A_BR * aR * pR + 3.996e-6 * aM * pM) * uTs + (A_BR * aR + 3.996e-6 * aM) * vec3(0.013, 0.017, 0.024) * smoothstep(-0.18, 0.35, uSun.y) * uAirK;
  return col * T + sc * (1.0 - T) / ext * ${SUN_I.toFixed(1)};
}
uniform sampler2D uShadow; uniform float uShadowK;          // cienie chmur na ziemi
float cloudSh(vec3 P) { return 1.0 - uShadowK * texture2D(uShadow, P.xz / ${(HALF * 2).toFixed(1)} + 0.5).r; }
vec3 lin(vec3 c) { return c * c * (0.75 + 0.25 * c); }
`;
const VLOG = `#include <common>
#include <logdepthbuf_pars_vertex>
`, FLOG = `#include <common>
#include <logdepthbuf_pars_fragment>
`;

export function createKolobrzeg({ keep, path = 'textures/kolobrzeg/', aniso = 4, complex = true }) {
  const group = new THREE.Group(); group.name = 'kolobrzeg';
  let disposed = false;
  const px1 = (r, g, b) => { const t = keep(new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1)); t.needsUpdate = true; return t; };
  const det = keep(detailTexture()), wav = keep(waveTexture());
  const U = {
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uTs: { value: new THREE.Vector3(1, 1, 1) }, uE: { value: new THREE.Vector3() }, uSky: { value: new THREE.Vector3() },
    uEye: { value: new THREE.Vector3() }, uEyeH: { value: 10 }, uExposure: { value: 1.6 }, uAirK: { value: 1 },
    uShadow: { value: px1(0, 0, 0) }, uShadowK: { value: 0 }, uTime: { value: 0 }, uFade: { value: 1 }, uDark: { value: 0 },
    uFar: { value: px1(110, 122, 88) }, uNear: { value: px1(110, 122, 88) }, uMask: { value: px1(0, 60, 0) }, uDet: { value: det }, uWave: { value: wav }, uNearK: { value: 0 },
  };
  const loader = new THREE.TextureLoader();
  const tex = (f, key, o = {}) => loader.loadAsync(path + f).then(t => {
    if (disposed) { t.dispose(); return; }
    t.flipY = false; t.anisotropy = o.aniso ?? aniso; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
    keep(t); U[key].value = t; if (o.done) o.done();
  }).catch(() => console.info(`[teren] brak pliku ${path}${f}`));
  const bin = f => fetch(path + f).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).catch(() => { console.info(`[teren] brak pliku ${path}${f}`); return null; });

  // ---------------------------------------------------------------- wysokości
  const G = 401; let H = null;
  // wysokość terenu w układzie wyrzutni (z krzywizną Ziemi)
  function heightAt(x, z) {
    let h = 4;
    if (H) {
      const u = clamp((x + HALF) / (2 * HALF) * (G - 1), 0, G - 1.001), v = clamp((z + HALF) / (2 * HALF) * (G - 1), 0, G - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * G + i;
      h = ((H[k] * (1 - f) + H[k + 1] * f) * (1 - g) + (H[k + G] * (1 - f) + H[k + G + 1] * f) * g) / 20;
    }
    return h + SEA_Y - curv(x, z);
  }

  // ---------------------------------------------------------------- teren: siatka gęstsza w środku
  const N = 176, geo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array((N + 1) * (N + 1) * 3), w = i => { const s = i / N * 2 - 1; return HALF * (0.25 * s + 0.75 * s * s * s); };
    for (let j = 0, p = 0; j <= N; j++) for (let i = 0; i <= N; i++, p += 3) { pos[p] = w(i); pos[p + 2] = w(j); pos[p + 1] = -curv(pos[p], pos[p + 2]); }
    const a = [], b = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * (N + 1) + i, r = Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => Math.hypot(w(i + u), w(j + v))));
      if (Math.min(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => Math.hypot(w(i + u), w(j + v)))) > 14600) continue;
      (r < 11000 ? a : b).push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex([...a, ...b]); geo.addGroup(0, a.length, 0); geo.addGroup(a.length, b.length, 1);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), HALF * 1.5);
  }
  const gVert = VLOG + `varying vec3 vPos;
void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`;
  const gFrag = FLOG + AIR + `uniform sampler2D uFar, uNear, uMask, uDet, uWave; uniform float uTime, uFade, uDark, uNearK;
varying vec3 vPos;
vec3 wv(vec2 p, float s, vec2 v) { return texture2D(uWave, p / s + v * uTime / s).rgb - 0.5; }
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vPos.xz, uv = p / ${(HALF * 2).toFixed(1)} + 0.5;
  vec3 V = uEye - vPos; float dist = length(V); V /= dist;
  float px = dist * 0.0011 / max(V.y, 0.05);                       // ile metrów ma piksel na ziemi
  vec3 m = texture2D(uMask, uv).rgb;
  float sd = (m.g * 255.0 - 128.0) * 4.0;                          // odległość od brzegu: + morze, − ląd
  float forest = smoothstep(0.35, 0.65, m.r), inland = smoothstep(0.78, 0.92, m.b), built = smoothstep(0.2, 0.6, m.b) * (1.0 - inland);
  vec2 nuv = (p - vec2(-500.0, -100.0)) / 3600.0 + 0.5, ne = min(nuv, 1.0 - nuv);
  float nk = uNearK * smoothstep(0.0, 0.06, min(ne.x, ne.y)) * smoothstep(12.0, -6.0, sd);
  vec3 alb = lin(texture2D(uFar, uv).rgb);
  if (nk > 0.0) alb = mix(alb, lin(texture2D(uNear, nuv).rgb), nk);
  #ifdef SHADOW
  if (length(p) < 62.0) alb = vec3(0.40, 0.385, 0.35) * 0.8;
  #endif
  alb *= 1.0 - 0.32 * smoothstep(0.25, 0.5, alb.r);                 // suchy piasek nie jest śniegiem
  { float g = dot(alb, vec3(0.3, 0.55, 0.15)); alb = mix(alb, vec3(g) * vec3(1.06, 1.0, 0.86), 0.30 * (1.0 - smoothstep(4.0, 40.0, px))); }     // z bliska spokojniejsze barwy
  vec3 L; float cs = cloudSh(vPos);
  #ifdef SHADOW
  cs = 0.06;
  #endif
  float dayS = smoothstep(-0.1, 0.1, uSun.y);
  float water = max(smoothstep(-3.0, 4.0, sd), inland * step(sd, -8.0));
  // --- ląd: z bliska dochodzi faktura (trawa, korony drzew), bo zdjęcie ma kilka metrów na piksel
  if (water < 0.995) {
    float n1 = texture2D(uDet, p / 61.0).g, n2 = texture2D(uDet, p / 9.7 + 0.3).g, n3 = texture2D(uDet, p / 410.0).g;
    float near = 1.0 - smoothstep(0.4, 3.0, px);
    float lum = dot(alb, vec3(0.3, 0.6, 0.1)), veg = smoothstep(1.05, 1.35, alb.g / max(alb.r, 1e-3));
    float sand = (1.0 - veg) * smoothstep(0.10, 0.19, lum) * (1.0 - built) * (1.0 - smoothstep(6.0, 60.0, px));
    alb = mix(alb, vec3(0.150, 0.116, 0.076) * (0.86 + 0.28 * n3), sand * 0.9);           // bałtycki piasek: ciepły i jasny, ale nie biały
    vec3 c = alb * (1.0 + (n1 - 0.5) * mix(0.35, 0.8, veg) * (1.0 - forest * 0.6) * (1.0 - smoothstep(2.0, 14.0, px)) + (n2 - 0.5) * 0.9 * near * (0.35 + 0.65 * veg) + (n3 - 0.5) * 0.16);
    c = mix(c, c * mix(vec3(1.18, 1.05, 0.75), vec3(0.85, 1.05, 0.9), n1), veg * 0.5 * (1.0 - smoothstep(3.0, 20.0, px)));
    if (px < 0.6) {                                                  // tuż przed oczami: źdźbła, ziarna piasku, ślady wiatru
      float n4 = texture2D(uDet, p / 2.3).g, n5 = texture2D(uDet, p / 0.71 + 0.5).b, rp = texture2D(uDet, vec2(dot(p, vec2(0.8, 0.6)) / 1.9, dot(p, vec2(-0.6, 0.8)) / 9.0)).g, k = 1.0 - smoothstep(0.06, 0.6, px);
      c *= 1.0 + k * ((n4 - 0.5) * mix(0.35, 1.1, veg) + (n5 - 0.5) * mix(0.30, 1.2, veg) + (rp - 0.5) * 0.55 * (1.0 - veg));
      c = mix(c, c * vec3(1.25, 1.05, 0.7), veg * k * smoothstep(0.55, 0.8, n4) * 0.6);
      if (sand > 0.05) {                                             // zagłębienia wydeptane w piasku: jedna strona w słońcu, druga w cieniu
        vec2 s = uSun.xz * 0.05; float h0 = texture2D(uDet, p / 3.1).r + 0.5 * texture2D(uDet, p / 1.27 + 0.4).r, h1 = texture2D(uDet, (p + s) / 3.1).r + 0.5 * texture2D(uDet, (p + s) / 1.27 + 0.4).r;
        c *= mix(1.0, clamp(1.0 + (h0 - h1) * 2.2, 0.72, 1.18), sand * k);
      }
    }
    float form = 1.0;
    if (forest > 0.01) {                                             // korony: jaśniejsze od strony Słońca, między nimi ciemno
      vec2 s = uSun.xz * 2.2; float a = texture2D(uDet, p / 118.0).r, b = texture2D(uDet, (p + s) / 118.0).r, a2 = texture2D(uDet, p / 37.0).r;
      form = mix(1.0, clamp(1.0 + (a - b) * 3.4, 0.35, 1.7) * (0.55 + 0.75 * a) * (0.8 + 0.4 * a2), forest * (1.0 - smoothstep(4.0, 16.0, px)));
    }
    vec3 E = uE * cs * max(uSun.y, 0.0);
    // linia piasku i mokry pas przy wodzie
    float wet = smoothstep(-13.0, -3.0, sd + 5.0 * (n1 - 0.5) + 2.5 * sin(uTime * 0.45 + p.x * 0.004));
    c *= 1.0 - 0.42 * wet * step(sd, 6.0);
    L = max(c, 0.0) * (E * form + uSky * mix(1.0, 0.72, forest)) / PI;
    L += built * uDark * vec3(1.0, 0.62, 0.28) * 0.02 * smoothstep(0.75, 1.0, texture2D(uDet, p / 700.0).a + texture2D(uDet, p / 260.0).a * 0.6);
  } else L = vec3(0.0);
  // --- morze: fale, odbicie nieba, blask Słońca, piana przy brzegu
  if (water > 0.005) {
    float open = smoothstep(0.0, 120.0, sd) * (1.0 - inland);
    vec3 w = wv(p, 19.0, vec2(0.9, 1.3)) * (1.0 - smoothstep(0.15, 1.2, px)) * 0.30 + wv(p.yx, 83.0, vec2(2.2, -1.1)) * (1.0 - smoothstep(0.7, 5.0, px)) * 0.36 * (0.25 + 0.75 * open) + wv(p, 610.0, vec2(-3.0, 4.0)) * 0.16 * open;
    vec3 n = normalize(vec3(-w.x, 1.0, -w.y));
    float nv = max(dot(n, V), 0.04), fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0); fr = mix(fr, min(fr, 0.42), smoothstep(0.2, 0.0, V.y));     // z daleka fale „łamią” odbicie
    vec3 R = reflect(-V, n); float up = clamp(R.y, 0.0, 1.0);
    vec3 skyL = uSky / PI * mix(vec3(2.6, 2.3, 1.9), vec3(0.75, 0.85, 1.0), sqrt(up));
    vec3 hv = normalize(uSun + V); float nh = max(dot(n, hv), 0.02), s2 = 0.010 + 0.022 * smoothstep(0.2, 4.0, px);
    float gl = exp(-(1.0 - nh * nh) / (nh * nh * s2)) / (PI * s2 * nh * nh * nh * nh) * (0.02 + 0.98 * pow(1.0 - max(dot(V, hv), 0.0), 5.0)) / (4.0 * nv);
    vec3 body = alb * (1.0 + 1.6 * w.z * open) * mix(vec3(1.0), vec3(1.15, 1.2, 1.05), smoothstep(60.0, 0.0, sd));
    vec3 E = uE * cs * max(uSun.y, 0.0);
    vec3 S = body * (E + uSky) / PI * (1.0 - fr) + skyL * fr + E * min(gl, 7.0) * smoothstep(0.0, 0.05, uSun.y);
    // przybój: grzbiety idą do brzegu i łamią się na płyciźnie
    float q = texture2D(uDet, p / 47.0 + uTime * 0.004).r, q2 = texture2D(uDet, p / 11.0 - uTime * 0.01).g, bend = 9.0 * (texture2D(uDet, p / 520.0).g - 0.5) + 5.0 * (q - 0.5);
    float ph = fract((sd + bend) / 17.0 + uTime * 0.085), crest = smoothstep(0.62, 0.95, ph) * smoothstep(1.0, 0.97, ph) + 0.35 * smoothstep(0.75, 0.0, ph) * smoothstep(0.45, 0.62, q2);
    float foam = crest * smoothstep(62.0, 14.0, sd + 26.0 * (q - 0.5)) * smoothstep(0.28, 0.6, 0.6 * q + 0.5 * q2) * (1.0 - inland);
    foam = max(foam, smoothstep(9.0, 0.0, abs(sd - 1.0 - 3.0 * sin(uTime * 0.45 + p.x * 0.004))) * smoothstep(0.35, 0.6, q2) * 0.8 * (1.0 - inland));
    foam = max(foam, smoothstep(0.80, 0.93, w.z + 0.5 + 0.35 * q2) * 0.22 * open * (1.0 - smoothstep(0.5, 3.0, px)));
    S = mix(S, vec3(0.72) * (E + uSky) / PI, clamp(foam, 0.0, 0.92));
    L = mix(L, S, water);
  }
  L += alb * vec3(0.55, 0.75, 1.0) * 0.010 * (1.0 - dayS);
  L = air(L, vPos);
  float a = uFade;
  #ifdef RIM
  a *= 1.0 - smoothstep(11000.0, 14500.0, length(p));
  #endif
  gl_FragColor = vec4(film(L * uExposure), a);
}`;
  const gm = rim => new THREE.ShaderMaterial({ uniforms: U, vertexShader: gVert, fragmentShader: gFrag, transparent: rim, defines: rim ? { RIM: 1 } : {} });
  const inner = gm(false), rim = gm(true);
  const ground = new THREE.Mesh(geo, [inner, rim]); ground.renderOrder = -150; group.add(ground);

  // cień bryły rzucony na płaską płytę startową: ta sama siatka spłaszczona wzdłuż promieni Słońca, kolor ziemi bez słońca
  function shadowOf(g) {
    const M = new THREE.Matrix4(), mat = keep(new THREE.ShaderMaterial({ uniforms: { ...U, uM: { value: M } }, defines: { SHADOW: 1 }, side: THREE.DoubleSide, fragmentShader: gFrag,
      vertexShader: VLOG + `uniform mat4 uM; uniform vec3 uSun; varying vec3 vPos;
void main() { vec3 q = (uM * vec4(position, 1.0)).xyz; q.xz -= uSun.xz / max(uSun.y, 0.12) * max(q.y - 0.3, 0.0); q.y = 0.42; vPos = q; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0);
#include <logdepthbuf_vertex>
}` })), m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = -140; return { m, M };
  }

  // ---------------------------------------------------------------- budynki i budowle: jeden materiał, siatki łączone po 3 km
  const bMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: VLOG + `attribute vec4 aCol; attribute vec2 aWall; varying vec3 vPos, vN, vC; varying vec2 vW; varying float vK;
void main() { vPos = position; vN = normal; vC = aCol.rgb; vK = aCol.a * 255.0; vW = aWall; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`,
    fragmentShader: FLOG + AIR + `uniform float uDark, uTime; varying vec3 vPos, vN, vC; varying vec2 vW; varying float vK;
float h21(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), c = lin(vC) * 0.8, V = uEye - vPos; float d = length(V); V /= d;
  float win = 0.0, on = 0.0;
  if (vK > 0.5 && vK < 1.5) {                                        // ściana z oknami (co 2,7 m, piętro 3 m)
    vec2 q = vW / vec2(2.7, 3.0), f = fract(q), id = floor(q); float aa = d * 0.0011 / 2.7;
    float w = smoothstep(0.24 - aa, 0.24 + aa, f.x) * smoothstep(0.76 + aa, 0.76 - aa, f.x) * smoothstep(0.30 - aa, 0.30 + aa, f.y) * smoothstep(0.80 + aa, 0.80 - aa, f.y);
    win = mix(w, 0.22, smoothstep(0.25, 0.8, aa)) * step(0.0, vW.y);
    float hs = h21(id + floor(vPos.xz / 40.0) * 7.0); on = mix(step(0.62, hs), 0.35, smoothstep(0.25, 0.8, aa));
    c = mix(c, vec3(0.035, 0.045, 0.06), win);
  }
  vec3 E = uE * cloudSh(vPos) * max(dot(n, uSun), 0.0), S = uSky * (0.62 + 0.38 * n.y) + uE * max(uSun.y, 0.0) * 0.045 * (1.0 - n.y);   // + światło odbite od ziemi
  if (vK > 3.5 && vK < 4.5) {                                        // płyty chodnikowe
    vec2 q = vPos.xz / vec2(1.2, 0.6); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = abs(fract(q) - 0.5); float aa = d * 0.0011, j = smoothstep(0.5 - 0.02 - aa, 0.5 - 0.005, max(f.x, f.y)) * smoothstep(0.35, 0.05, aa);
    c *= (0.84 + 0.30 * h21(floor(q)) * smoothstep(0.5, 0.05, aa)) * (1.0 - 0.45 * j);
  } else if (vK > 4.5 && vK < 5.5) {                                 // hotel: balkony na całej ścianie
    vec2 q = vW / vec2(3.6, 3.0), f = fract(q), id = floor(q); float aa = d * 0.0011 / 3.0, k = smoothstep(0.7, 0.2, aa), par = smoothstep(0.36 + aa, 0.36 - aa, f.y), dv = smoothstep(0.045 + aa, 0.045, min(f.x, 1.0 - f.x));
    float hs = h21(id + 3.0); win = (1.0 - par) * (1.0 - dv) * step(0.0, vW.y) * mix(0.55, 1.0, k); on = mix(0.35, step(0.62, hs), k);
    c = mix(c, vec3(0.05, 0.06, 0.075) + 0.05 * step(0.8, h21(id + 9.0)), win * 0.85); c *= mix(1.0, 0.80, par * smoothstep(0.30, 0.36, f.y) * k);
  } else if (vK > 5.5) {                                             // szklana ściana ze słupkami co 1,5 m
    float f = fract(vW.x / 1.5), aa = d * 0.0011 / 1.5; win = smoothstep(0.03, 0.05 + aa, min(f, 1.0 - f)); on = 0.8; c = mix(vec3(0.5), vec3(0.03, 0.045, 0.05), win);
  }
  float ao = mix(0.62, 1.0, smoothstep(0.0, 4.0, vW.y)); if (vK > 1.5) ao = 1.0;
  vec3 L = c * (E + S * ao) / PI;
  vec3 r = reflect(-V, n); L += win * uSky / PI * 0.45 * (0.3 + 0.7 * max(r.y, 0.0));
  L += win * on * uDark * vec3(1.0, 0.68, 0.34) * 0.11;
  if (vK > 2.5 && vK < 3.5) L += lin(vC) * mix(0.0, 0.5, uDark);                   // lampy
  L += c * vec3(0.55, 0.75, 1.0) * 0.012 * uDark;
  gl_FragColor = vec4(film(air(L, vPos) * uExposure), 1.0);
}`,
  });
  keep(inner); keep(rim); keep(bMat);
  // zbieracz ścianek (kind: 0/2 zwykłe, 1 ściana z oknami, 3 lampa)
  function collector() {
    const P = [], Nn = [], C = [], W = [], I = [];
    const o = {
      n: 0,
      v(x, y, z, nx, ny, nz, c, k, u, h) { P.push(x, y, z); Nn.push(nx * 127, ny * 127, nz * 127, 0); C.push(c[0], c[1], c[2], k); W.push(u, h); return o.n++; },
      quad(a, b, c, d, nr, col, k = 2, u = 0, h = [0, 0]) {            // a b dół, c d góra (przeciwnie do zegara od zewnątrz)
        const i = o.n; o.v(...a, ...nr, col, k, 0, h[0]); o.v(...b, ...nr, col, k, u, h[0]); o.v(...c, ...nr, col, k, u, h[1]); o.v(...d, ...nr, col, k, 0, h[1]); I.push(i, i + 1, i + 2, i, i + 2, i + 3);
      },
      tri(a, b, c, nr, col, k = 2) { const i = o.n; for (const q of [a, b, c]) o.v(...q, ...nr, col, k, 0, 9); I.push(i, i + 1, i + 2); },
      idx(...k) { I.push(...k); },
      // prostopadłościan obrócony o kąt a wokół pionu
      box(x, y0, z, w, h, d, col, k = 2, a = 0, top = col) {
        const c = Math.cos(a), s = Math.sin(a), p = (u, v) => [x + u * c - v * s, z + u * s + v * c], q = [p(-w / 2, d / 2), p(w / 2, d / 2), p(w / 2, -d / 2), p(-w / 2, -d / 2)];
        for (let i = 0; i < 4; i++) { const e = q[i], f = q[(i + 1) % 4], l = Math.hypot(f[0] - e[0], f[1] - e[1]) || 1, nx = -(f[1] - e[1]) / l, nz = (f[0] - e[0]) / l; o.quad([e[0], y0, e[1]], [f[0], y0, f[1]], [f[0], y0 + h, f[1]], [e[0], y0 + h, e[1]], [nx, 0, nz], col, k, l, [0, h]); }
        o.quad(...q.map(e => [e[0], y0 + h, e[1]]), [0, 1, 0], top);
      },
      cyl(x, y0, z, r0, r1, h, col, seg = 16, k = 2, cap = true) {
        const i0 = o.n, sl = (r0 - r1) / h, l = Math.hypot(1, sl);
        for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); o.v(x + r0 * c, y0, z + r0 * s, c / l, sl / l, s / l, col, k, a * r0, 0); o.v(x + r1 * c, y0 + h, z + r1 * s, c / l, sl / l, s / l, col, k, a * r0, h); }
        for (let i = 0; i < seg; i++) { const k0 = i0 + i * 2; I.push(k0, k0 + 1, k0 + 2, k0 + 2, k0 + 1, k0 + 3); }
        if (cap && r1 > 0.05) { const c0 = o.v(x, y0 + h, z, 0, 1, 0, col, 2, 0, 9); for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; o.v(x + r1 * Math.cos(a), y0 + h, z + r1 * Math.sin(a), 0, 1, 0, col, 2, 0, 9); } for (let i = 0; i < seg; i++) I.push(c0, c0 + i + 2, c0 + i + 1); }
      },
      // dom z dachem dwuspadowym: l – wzdłuż kalenicy
      gable(x, y0, z, l, w, a, hw, hr, wall, roof, k = 1) {
        const c = Math.cos(a), s = Math.sin(a), p = (u, v, y) => [x + u * c - v * s, y, z + u * s + v * c], n = (u, v, y) => [u * c - v * s, y, u * s + v * c], L = l / 2, B = w / 2, y1 = y0 + hw, y2 = y1 + hr, dn = -2.5;
        o.quad(p(-L, B, y0 + dn), p(L, B, y0 + dn), p(L, B, y1), p(-L, B, y1), n(0, 1, 0), wall, k, l, [dn, hw]); o.quad(p(L, -B, y0 + dn), p(-L, -B, y0 + dn), p(-L, -B, y1), p(L, -B, y1), n(0, -1, 0), wall, k, l, [dn, hw]);
        o.quad(p(L, B, y0 + dn), p(L, -B, y0 + dn), p(L, -B, y1), p(L, B, y1), n(1, 0, 0), wall, k, w, [dn, hw]); o.quad(p(-L, -B, y0 + dn), p(-L, B, y0 + dn), p(-L, B, y1), p(-L, -B, y1), n(-1, 0, 0), wall, k, w, [dn, hw]);
        o.tri(p(L, B, y1), p(L, -B, y1), p(L, 0, y2), n(1, 0, 0), wall); o.tri(p(-L, -B, y1), p(-L, B, y1), p(-L, 0, y2), n(-1, 0, 0), wall);
        const e = 0.45, q = Math.hypot(hr, B), ny = B / q, nh = hr / q, ye = y1 - e * hr / B;
        o.quad(p(-L - e, B + e, ye), p(L + e, B + e, ye), p(L + e, 0, y2), p(-L - e, 0, y2), n(0, nh, ny), roof); o.quad(p(L + e, -B - e, ye), p(-L - e, -B - e, ye), p(-L - e, 0, y2), p(L + e, 0, y2), n(0, -nh, ny), roof);
      },
      mesh() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(Nn), 4, true));
        g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(C), 4, true)); g.setAttribute('aWall', new THREE.BufferAttribute(new Float32Array(W), 2));
        g.setIndex(o.n > 65535 ? new THREE.BufferAttribute(new Uint32Array(I), 1) : new THREE.BufferAttribute(new Uint16Array(I), 1)); g.computeBoundingSphere();
        const m = new THREE.Mesh(g, bMat); m.matrixAutoUpdate = false; group.add(m); return m;
      },
    };
    return o;
  }
  let molo = null;
  const chunks = [];                                                  // {m, x, z, far}
  const next = () => new Promise(r => setTimeout(r, 0));
  async function buildTown(buf) {
    const d = new DataView(buf), nG = d.getUint32(0, true), nF = d.getUint32(4, true), S = 3000, key = (x, z) => Math.floor((x + HALF) / S) + Math.floor((z + HALF) / S) * 10, A = new Map(), B = new Map();
    const put = (M, k, i) => { let l = M.get(k); if (!l) M.set(k, l = []); l.push(i); };
    const skip = (x, z) => (Math.abs(x + 8765) < 45 && z < 1650) || Math.hypot(x + 9434, z - 1647) < 25 || Math.hypot(x + 7966, z - 2806) < 45;    // tu stoją dokładniejsze modele
    let o = 8;
    for (let i = 0; i < nG; i++, o += 18) { const x = d.getInt16(o, true) / 2, z = d.getInt16(o + 2, true) / 2; if (!skip(x, z)) put(A, key(x, z), o); }
    for (let i = 0; i < nF; i++) { const n = d.getUint16(o, true), x = d.getInt16(o + 10, true) / 2, z = d.getInt16(o + 12, true) / 2; if (!skip(x, z)) put(B, key(x, z), o); o += 10 + n * 4; }
    const tame = c => { const m = (c[0] + c[1] + c[2]) / 3, sp = Math.max(...c) - Math.min(...c), k = Math.min(1, 62 / Math.max(sp, 1)); return c.map(v => Math.round((m + (v - m) * k) * 0.94)); };   // jaskrawe dachy przygaszone
    const walls = [[236, 230, 216], [226, 214, 190], [240, 238, 232], [214, 200, 178], [222, 206, 170], [206, 208, 204], [196, 150, 126]];
    const flush = (M, k, far) => { const m = M.mesh(); chunks.push({ m, far }); m.visible = false; };
    const near = (a, b) => { const c = k => Math.hypot((k % 10 + 0.5) * S - HALF, (Math.floor(k / 10) + 0.5) * S - HALF); return c(a[0]) - c(b[0]); };       // najpierw domy najbliżej wyrzutni
    for (const [k, l] of [...A].sort(near)) {
      if (disposed) return;
      const M = collector();
      for (const o of l) {
        const x = d.getInt16(o, true) / 2, z = d.getInt16(o + 2, true) / 2, len = d.getUint16(o + 4, true) / 10, w = d.getUint16(o + 6, true) / 10, a = d.getInt16(o + 8, true) / 10000, wl = walls[(o * 7 + (o >> 5)) % walls.length];
        M.gable(x, d.getInt16(o + 12, true) / 20 + SEA_Y - curv(x, z), z, len, w, a, d.getUint8(o + 10) / 10, d.getUint8(o + 11) / 10, wl, tame([d.getUint8(o + 14), d.getUint8(o + 15), d.getUint8(o + 16)]));
      }
      flush(M, k, 4600); await next();
    }
    for (const [k, l] of [...B].sort(near)) {
      if (disposed) return;
      const M = collector();
      for (const o of l) {
        const n = d.getUint16(o, true), h = d.getUint16(o + 2, true) / 10, roof = tame([d.getUint8(o + 6), d.getUint8(o + 7), d.getUint8(o + 8)]), q = [];
        for (let i = 0; i < n; i++) q.push(new THREE.Vector2(d.getInt16(o + 10 + i * 4, true) / 2, d.getInt16(o + 12 + i * 4, true) / 2));
        const y0 = d.getInt16(o + 4, true) / 20 + SEA_Y - curv(q[0].x, q[0].y), cw = THREE.ShapeUtils.area(q) > 0 ? 1 : -1, wl = walls[(o * 5 + (o >> 4)) % walls.length], kind = q[0].x < -6500 && q[0].y < 2060 && h > 13 ? 5 : h > 3.2 ? 1 : 2;
        for (let i = 0; i < n; i++) {
          let e = q[i], f = q[(i + 1) % n]; if (cw > 0) [e, f] = [f, e];
          const l2 = Math.hypot(f.x - e.x, f.y - e.y); if (l2 < 0.3) continue;
          M.quad([e.x, y0 - 2.5, e.y], [f.x, y0 - 2.5, f.y], [f.x, y0 + h, f.y], [e.x, y0 + h, e.y], [-(f.y - e.y) / l2, 0, (f.x - e.x) / l2], wl, kind, l2, [-2.5, h]);
        }
        const i0 = M.n; for (const p of q) M.v(p.x, y0 + h, p.y, 0, 1, 0, roof, 2, 0, 9);
        for (const t of THREE.ShapeUtils.triangulateShape(q, [])) { const [a, b, c] = t, s = (q[b].x - q[a].x) * (q[c].y - q[a].y) - (q[b].y - q[a].y) * (q[c].x - q[a].x); if (s < 0) M.idx(i0 + a, i0 + b, i0 + c); else M.idx(i0 + a, i0 + c, i0 + b); }
      }
      flush(M, k, 15500); await next();
    }
  }
  // drewniana wieża widokowa na wydmie: taras 26 m nad ziemią, ponad koronami sosen
  const LOOKOUT = [-1130, 26, -36];
  // latarnia, bazylika, molo i zaplecze startowiska
  function buildLandmarks() {
    const M = collector(), brick = [168, 84, 62], brick2 = [150, 76, 58], white = [236, 234, 226], grey = [170, 170, 166], dark = [70, 72, 78];
    { // latarnia morska w Kołobrzegu: okrągła ceglana wieża 26 m na dawnym forcie
      const x = -9434, z = 1647, y = heightAt(x, z);
      M.cyl(x, y - 1, z, 15, 15, 6.5, brick2, 28); M.cyl(x, y + 5.5, z, 5.2, 4.4, 14.5, brick, 24, 1); M.cyl(x, y + 20, z, 5.3, 5.3, 0.7, white, 24);
      M.cyl(x, y + 20.7, z, 2.3, 2.3, 3.2, dark, 16); M.cyl(x, y + 23.9, z, 2.6, 0.2, 2.1, [150, 60, 50], 16);
    }
    { // bazylika: szeroka, wysoka wieża od zachodu i długa nawa z ogromnym dachem
      const x = -7966, z = 2806, y = heightAt(x, z), a = 0.12, c = Math.cos(a), s = Math.sin(a), at = (u, v) => [x + u * c - v * s, z + u * s + v * c];
      let [bx, bz] = at(14, 0); M.gable(bx, y, bz, 52, 32, a, 15, 19, brick, [150, 70, 50], 2);
      [bx, bz] = at(-19, 0); M.box(bx, y - 2, bz, 14, 48, 36, brick2, 2, a); M.gable(bx, y + 46, bz, 36, 14, a + Math.PI / 2, 1, 15, brick2, [120, 62, 48], 2);
      M.cyl(bx, y + 60, bz, 2.4, 0.1, 15, [96, 120, 106], 8);
    }
    { const [x, h, z] = LOOKOUT, y = heightAt(x, z), wood = [142, 122, 100], wood2 = [112, 94, 76];
      for (const [u, v] of [[-3, -3], [3, -3], [3, 3], [-3, 3]]) { M.box(x + u, y - 1, z + v, 0.38, h + 0.9, 0.38, wood2); }
      for (let k = 0; k < 5; k++) { const yy = y + k * 5.2; M.box(x, yy + 5, z - 3, 6, 0.2, 0.2, wood2); M.box(x, yy + 5, z + 3, 6, 0.2, 0.2, wood2); M.box(x - 3, yy + 5, z, 0.2, 0.2, 6, wood2); M.box(x + 3, yy + 5, z, 0.2, 0.2, 6, wood2); if (k < 4) M.box(x, yy + 5, z, 5.6, 0.14, 5.6, wood); }
      M.box(x, y + h - 0.2, z, 7.4, 0.2, 7.4, wood); for (const s of [-3.6, 3.6]) for (const q of [0.55, 1.05]) { M.box(x + s, y + h + q, z, 0.09, 0.09, 7.3, wood2); M.box(x, y + h + q, z + s, 7.3, 0.09, 0.09, wood2); }
      for (let i = -3; i <= 3; i++) for (const s of [-3.6, 3.6]) { M.box(x + s, y + h, z + i * 1.2, 0.09, 1.1, 0.09, wood2); M.box(x + i * 1.2, y + h, z + s, 0.09, 1.1, 0.09, wood2); }
    }
    if (complex) { // startowisko: hala montażowa, zbiorniki, sterownia, ogrodzenie
      const y = heightAt(-80, 690), W = [226, 228, 228], blue = [58, 92, 140];
      M.box(-80, y - 1, 690, 74, 27, 118, W, 2, 0, [196, 198, 200]); M.box(-80, y - 1, 630.6, 26, 24, 1.2, [120, 126, 134]); M.box(-80, y + 21, 690, 75, 3, 119, blue); M.box(-14, y - 1, 700, 34, 11, 60, W, 1, 0, grey);
      const yt = heightAt(330, 470);
      for (const [x, z, r] of [[312, 452, 9], [348, 452, 9], [312, 490, 9]]) { M.cyl(x, yt - 1, z, r, r, 17, white, 28); M.cyl(x, yt + 16, z, r, 0.4, 3.4, white, 28); M.cyl(x, yt + 7, z, r + 0.05, r + 0.05, 1.2, blue, 28, 2, false); }
      for (let i = 0; i < 5; i++) M.box(344 + i * 5, yt - 1, 490, 3, 4.2, 22, white);
      M.box(-560, heightAt(-560, 430) - 1, 430, 46, 9, 22, W, 1, 0.3, dark);
      for (const [x, z] of [[-30, 420], [30, 300], [-30, 180], [330, 420], [-210, 600]]) { const h = heightAt(x, z); M.cyl(x, h, z, 0.2, 0.12, 13, grey, 6); M.box(x, h + 13, z, 1.8, 0.4, 0.6, [255, 244, 214], 3); }
    }
    chunks.push({ m: M.mesh(), far: 16000 });
    molo = buildMolo({ collector, heightAt, curv, SEA_Y, U, keep, FLOG, VLOG, AIR }); for (const c of molo.meshes) chunks.push(c); group.add(molo.gulls);
  }

  // ---------------------------------------------------------------- las: drzewa stojące osobno (blisko) i kępy (dalej)
  const treeMats = [];       // drzewa.webp: górny rząd – sosna, brzoza, dąb, sosna 2; dolny – kępy (skraj lasu)
  function buildTrees(buf) {
    const d = new DataView(buf), n = [d.getUint32(0, true), d.getUint32(4, true)], atlas = { value: px1(40, 60, 30) }, base = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); let o = 8;
    loader.loadAsync(path + 'drzewa.webp').then(t => { if (disposed) return t.dispose(); t.anisotropy = 4; keep(t); atlas.value = t; }).catch(() => console.info('[teren] brak drzewa.webp'));
    for (let c = 0; c < 2; c++) {
      const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv;
      const P = new Float32Array(n[c] * 3), T = new Uint8Array(n[c] * 4);
      for (let i = 0; i < n[c]; i++, o += 8) { const x = d.getInt16(o, true) / 2, z = d.getInt16(o + 2, true) / 2; P[i * 3] = x; P[i * 3 + 1] = heightAt(x, z) - 0.3; P[i * 3 + 2] = z; T[i * 4] = d.getUint8(o + 4); T[i * 4 + 1] = d.getUint8(o + 5); T[i * 4 + 2] = d.getUint8(o + 6); }
      g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 3)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(T, 4)); g.instanceCount = n[c];
      const mat = keep(new THREE.ShaderMaterial({
        uniforms: { ...U, uAtlas: atlas, uFar2: { value: c ? 9000 : 2600 } }, alphaToCoverage: true, side: THREE.DoubleSide,
        vertexShader: VLOG + `attribute vec3 aP; attribute vec4 aT; uniform vec3 uEye; uniform float uFar2; uniform sampler2D uFar; varying vec2 vUv; varying vec3 vPos, vTint; varying float vH, vK;
void main() {
  vec3 to = uEye - aP; float d = length(to), H = aT.y * 0.1; vec2 dir = normalize(to.xz + 1e-4);
  float down = to.y / d; vK = (1.0 - smoothstep(0.72, 0.93, down)) * (1.0 - smoothstep(uFar2 * 0.75, uFar2, d));
  float W = H * ${c ? '2.3' : '0.82'}; vec3 side = vec3(dir.y, 0.0, -dir.x);
  vec3 up = normalize(vec3(-dir.x * down * 0.85, 1.0, -dir.y * down * 0.85));          // z góry drzewo lekko się „kładzie”, żeby było widać koronę
  float fl = fract(aT.z * 0.37) > 0.5 ? 1.0 : -1.0;
  vPos = aP + (side * position.x * W * fl + up * position.y * H * ${c ? '1.12' : '1.0'}) * step(0.01, vK);
  vUv = vec2((aT.x + uv.x * 0.98 + 0.01) * 0.25, (uv.y * 0.98 + 0.01) * 0.5 + ${c ? '0.0' : '0.5'}); vH = uv.y;
  float r = aT.z / 255.0; vec3 q = texture2D(uFar, aP.xz / ${(HALF * 2).toFixed(1)} + 0.5).rgb; q = q * q * (0.75 + 0.25 * q);
  vTint = clamp(q / vec3(0.030, 0.050, 0.021), 0.5, 3.2) * mix(0.8, 1.2, r);       // barwa lasu wzięta ze zdjęcia w tym miejscu
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vPos, 1.0);
  #include <logdepthbuf_vertex>
}`,
        fragmentShader: FLOG + AIR + `uniform sampler2D uAtlas; uniform float uDark; varying vec2 vUv; varying vec3 vPos, vTint; varying float vH, vK;
void main() {
  #include <logdepthbuf_fragment>
  vec4 t = texture2D(uAtlas, vUv); float a = clamp((t.a - 0.42) / max(fwidth(t.a), 0.02) + 0.5, 0.0, 1.0) * vK;
  if (a < 0.1) discard;
  vec3 c = lin(t.rgb) * mix(vec3(1.0), vTint, 0.7), V = normalize(uEye - vPos);
  float back = 0.5 - 0.5 * dot(normalize(V.xz + 1e-4), normalize(uSun.xz + 1e-4));                    // pod słońce korony są ciemniejsze, z prześwitem
  vec3 E = uE * cloudSh(vPos) * smoothstep(-0.02, 0.25, uSun.y) * mix(0.80, 0.30, back) * (0.25 + 0.75 * vH) + uE * 0.05 * back * vec3(0.8, 1.0, 0.3) * vH;
  vec3 L = c * (E + uSky * (0.35 + 0.65 * vH)) / PI + c * vec3(0.55, 0.75, 1.0) * 0.012 * uDark;
  gl_FragColor = vec4(film(air(L, vPos) * uExposure), a);
}` }));
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = -20; group.add(m); treeMats.push({ m, far: c ? 9500 : 2700 });
    }
  }

  // ---------------------------------------------------------------- wczytywanie
  tex('okolica.webp', 'uFar'); tex('maska.png', 'uMask', { aniso: 1 }); tex('bliz.webp', 'uNear', { done() { U.uNearK.value = 1; } });
  const ready = (async () => {
    const [h, b, t] = await Promise.all(['wysokosci.bin', 'budynki.bin', 'drzewa.bin'].map(bin));
    if (disposed) return;
    if (h) {
      H = new Int16Array(h); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i))); p.needsUpdate = true;
    }
    buildLandmarks(); if (t) buildTrees(t); if (b) await buildTown(b);
  })();

  let opaque = true;
  return {
    warm(on) { inner.transparent = on || !opaque; inner.needsUpdate = true; },          // przygotowanie obu odmian rysowania (pełna i zanikająca)
    group, U, heightAt, ready, collector, shadowOf, LOOKOUT,
    // światło: sunP – kierunek na Słońce w układzie wyrzutni
    setSun(sunP) {
      const mu = sunP[1], T = sunTransmittance(0, Math.max(mu, -0.12)), day = smooth(-0.15, 0.4, mu);
      U.uSun.value.set(...sunP); U.uTs.value.set(...T); U.uE.value.set(...T.map(x => x * SUN_I * smooth(-0.02, 0.01, mu)));
      U.uSky.value.set(0.05 * SUN_I * day + 0.004, 0.08 * SUN_I * day + 0.006, 0.14 * SUN_I * day + 0.010); U.uDark.value = 1 - smooth(-0.08, 0.05, mu);
    },
    // oko w układzie wyrzutni i jego wysokość nad morzem; zwraca true, gdy teren zasłania Ziemię (Ziemia nie musi wtedy zapisywać głębi)
    update(dt, eye, eyeH, exposure) {
      U.uTime.value = (U.uTime.value + dt) % 7200; U.uEye.value.set(...eye); U.uEyeH.value = Math.max(eyeH, 0); U.uExposure.value = exposure;
      const f = 1 - smooth(16000, 42000, eyeH), away = Math.hypot(eye[0], eye[2]);
      U.uFade.value = f; group.visible = f > 0.002 && away < 400000;
      if (!group.visible) return false;
      const op = f > 0.999;
      if (op !== opaque) { opaque = op; inner.transparent = !op; inner.needsUpdate = true; ground.renderOrder = op ? -150 : -50; }
      const hi = eyeH < 9000;
      for (const c of chunks) { const s = c.m.geometry.boundingSphere, d = Math.hypot(s.center.x - eye[0], s.center.y - eye[1], s.center.z - eye[2]) - s.radius; c.m.visible = hi && d < c.far; }
      if (molo) { molo.gulls.visible = hi && Math.hypot(eye[0] - PIER[0], eye[2] - PIER[2]) < 900; molo.update(); }
      for (const t of treeMats) t.m.visible = eyeH < t.far;
      return op && eyeH < 3000;
    },
    dispose() { disposed = true; },
  };
}

// powtarzalna tekstura fal 256²: R, G – nachylenie, B – wysokość
function waveTexture() {
  const N = 256, h = new Float32Array(N * N), sx = new Float32Array(N * N), sy = new Float32Array(N * N), rnd = mulberry(21), K = 2 * Math.PI / N;
  for (let w = 0; w < 34; w++) {
    const k = 2 + Math.floor(rnd() ** 1.5 * 16), a = (rnd() - 0.5) * 2.0 + 0.6, kx = Math.round(k * Math.cos(a)), ky = Math.round(k * Math.sin(a)), kk = Math.hypot(kx, ky) || 1, A = 1 / kk ** 1.15, ph = rnd() * 6.28;
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const t = (kx * x + ky * y) * K + ph, s = Math.sin(t), e = Math.exp(s - 1); h[i] += A * e; const c = A * e * Math.cos(t); sx[i] += c * kx; sy[i] += c * ky; }
  }
  const d = new Uint8Array(N * N * 4), st = a => { let m = 0, v = 0; for (const q of a) m += q; m /= a.length; for (const q of a) v += (q - m) ** 2; return [m, Math.sqrt(v / a.length)]; }, S = [sx, sy, h].map(st);
  for (let i = 0; i < N * N; i++) { [sx, sy, h].forEach((a, c) => { d[i * 4 + c] = clamp(127.5 + (a[i] - S[c][0]) / S[c][1] * 42, 0, 255); }); d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
