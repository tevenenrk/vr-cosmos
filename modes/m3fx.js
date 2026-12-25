// Tryb 3 (mała planeta): zjawiska liczone na karcie graficznej – klimat (śnieg, lód, susza, parowanie), lawa i żar,
// fale sejsmiczne, fala uderzeniowa, błysk, okruchy wyrzucone z krateru, śnieg w powietrzu, trąba powietrzna.
import * as THREE from 'three';

// dno opada od brzegu z tym samym nachyleniem co ląd (dopiero głębiej łagodniej) – dzięki temu linia brzegu jest gładka
export const M3_SHELF = 0.06, M3_FLOOR = 0.03;
const NOISE = /* glsl */`
float fxH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float fxN(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fxH(i), fxH(i + vec3(1, 0, 0)), f.x), mix(fxH(i + vec3(0, 1, 0)), fxH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(fxH(i + vec3(0, 0, 1)), fxH(i + vec3(1, 0, 1)), f.x), mix(fxH(i + vec3(0, 1, 1)), fxH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fxF(vec3 p) { return fxN(p) * 0.55 + fxN(p * 2.1 + 5.3) * 0.3 + fxN(p * 4.3 + 1.7) * 0.15; }
// odległość od krawędzi komórek (0 = pęknięcie)
float fxCrack(vec3 p) {
  vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z)), r = g + vec3(fxH(i + g), fxH(i + g + 17.3), fxH(i + g + 31.7)) - f;
    float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return sqrt(d2) - sqrt(d1);
}
vec3 fxHex(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
float fxAng(vec3 a, vec3 b) { return acos(clamp(dot(a, b), -1.0, 1.0)); }
`;
const UNI = /* glsl */`
uniform float uTemp, uClock, uR, uMtn, uSeisK, uShockK, uWaveK;
uniform vec4 uHole[4];                          // kratery: w środku nie rysujemy morza
uniform vec4 uSeis, uShock, uWave, uFlash;      // xyz = miejsce (kierunek), w = czas / promień kątowy / siła
uniform vec3 uFlashC;
varying vec3 vPo; varying float vHeat, vDep;
`;
// temperatura w danym miejscu: na biegunach zimniej, w górach zimniej, z łagodnymi nierównościami
const CLIMATE = /* glsl */`
float fxLocalT(vec3 d, float nz) { return uTemp + 13.0 - 40.0 * d.y * d.y + (nz - 0.5) * 14.0; }
vec3 fxShock(vec3 d, vec3 col, inout vec3 glow) {
  if (uShockK > 0.002) {                                 // fala uderzeniowa: jasne czoło i wzbity za nim pył
    float x = fxAng(d, uShock.xyz) - uShock.w;
    float dust = (x < 0.0 ? exp(x / 0.10) : exp(-x * x / 1e-5)) * uShockK;
    col = mix(col, fxHex(176.0, 156.0, 128.0), clamp(dust * 0.75 * (0.5 + fxN(d * 38.0 + uClock)), 0.0, 0.85));
    glow += vec3(1.0, 0.92, 0.8) * exp(-x * x / 6e-5) * uShockK * 0.8;
  }
  if (uFlash.w > 0.002) {                                // błysk oświetla okolicę
    vec3 L = uFlash.xyz - vPo; float l = length(L);
    glow += col * uFlashC * uFlash.w * max(dot(d, L / l), 0.0) / (0.02 + pow(l / uR, 2.0)) * 0.12;
  }
  return col;
}
`;
const VERT_WAVE = /* glsl */`
// fala sejsmiczna: szybsza, słaba fala P i wolniejsza, silna fala powierzchniowa – grunt naprawdę faluje
float fxSeis(float a) {
  float x = a - uSeis.w * 0.30, y = a - uSeis.w * 0.17;
  return uSeisK * (0.35 * exp(-x * x / 0.0016) * sin(x * 150.0) + exp(-y * y / 0.004) * sin(y * 85.0)) / (1.0 + 2.5 * a);
}
`;

export function createM3Fx(R, mountain) {
  const U = {
    uTemp: { value: 15 }, uClock: { value: 0 }, uR: { value: R }, uMtn: { value: mountain }, uFlashC: { value: new THREE.Color(1, 0.85, 0.6) },
    uSeis: { value: new THREE.Vector4(0, 1, 0, 0) }, uSeisK: { value: 0 }, uHole: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 1, 0, 0)) }, uShock: { value: new THREE.Vector4(0, 1, 0, 0) }, uShockK: { value: 0 },
    uWave: { value: new THREE.Vector4(0, 1, 0, 0) }, uWaveK: { value: 0 }, uFlash: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  function patch(mat, frag, key) {
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + UNI + (key === 'm3water' ? 'attribute float aDep;\n#define aHeat 0.0\n' : 'attribute float aHeat;\n#define aDep 0.0\n') + VERT_WAVE)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  vec3 fxD = normalize(position); float fxA = 0.0, fxS = 0.0;
  if (uSeisK > 0.0) {
    fxA = acos(clamp(dot(fxD, uSeis.xyz), -1.0, 1.0)); fxS = fxSeis(fxA);
    vec3 fxT = fxD * dot(fxD, uSeis.xyz) - uSeis.xyz; float fxL = length(fxT);
    if (fxL > 1e-4) objectNormal = normalize(objectNormal - fxT / fxL * (fxSeis(fxA + 0.004) - fxS) / 0.004 / uR * 2.0);
  }`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPo = position; vHeat = aHeat; vDep = aDep; transformed += fxD * fxS;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + UNI + 'uniform mat3 normalMatrix;\n' + NOISE + CLIMATE)
        .replace('#include <color_fragment>', '#include <color_fragment>\n  vec3 fxGlow = vec3(0.0), fxBump = vec3(0.0); float fxRough = -1.0;\n' + frag)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  if (fxRough >= 0.0) roughnessFactor = fxRough;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(normal + normalMatrix * fxBump);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += fxGlow;');
    };
    mat.customProgramCacheKey = () => key; mat.needsUpdate = true;
  }
  const patchLand = mat => patch(mat, /* glsl */`{
  vec3 d = normalize(vPo), c = diffuseColor.rgb; float q = length(vPo) / uR - 1.0, h = q > -${M3_SHELF} * uMtn ? q / uMtn : (q + ${M3_SHELF} * uMtn) / ${M3_FLOOR} - ${M3_SHELF};
  float nz = fxF(d * 8.0), nf = fxN(d * 70.0);
  float mn = min(c.r, min(c.g, c.b)), white = smoothstep(0.55, 0.72, mn), ice0 = smoothstep(0.24, 0.42, mn) * max(smoothstep(0.24, 0.32, h), smoothstep(0.76, 0.82, abs(d.y))), green = clamp((c.g - max(c.r, c.b)) * 7.0, 0.0, 1.0);
  float fpx = length(fwidth(d)), near = 1.0 - smoothstep(0.0006, 0.004, fpx);
  float coast = (1.0 - smoothstep(0.4, 0.6, white)) * (1.0 - smoothstep(30.0, 48.0, uTemp)) * smoothstep(-4.0, 6.0, uTemp);
  {                                                       // plaża i dno liczone dla każdego piksela, a nie dla rogów trójkątów
    vec3 sand = fxHex(226.0, 206.0, 158.0), bed = mix(fxHex(29.0, 79.0, 140.0), sand * 0.75, smoothstep(-0.13, 0.0, h));
    float sk = 1.0 - smoothstep(0.018, 0.034, h + (nz - 0.5) * 0.030 + (nf - 0.5) * 0.010);
    c = mix(c, h < 0.0 ? bed : sand, sk * (1.0 - smoothstep(0.4, 0.6, white)) * smoothstep(-0.30, -0.10, h));
    float wash = 0.006 + 0.004 * sin(uClock * 0.9 + nz * 14.0);                  // fala wchodzi na piasek i się cofa
    c *= 1.0 - 0.38 * coast * step(0.0, h) * (1.0 - smoothstep(0.009, 0.014, h));
    c = mix(c, vec3(0.86, 0.92, 0.94), coast * 0.85 * smoothstep(0.0032, 0.0, abs(h - wash)) * smoothstep(0.30, 0.55, fxN(d * 160.0 + uClock * 0.2)));
  }
  if (near > 0.0) {                                       // z bliska: kępy trawy, ziarno piasku i skał
    float g1 = fxN(d * 330.0), g2 = fxN(d * 1150.0);
    c *= 1.0 + near * ((g1 - 0.5) * mix(0.30, 0.55, green) + (g2 - 0.5) * 0.45);
    c = mix(c, c * vec3(1.30, 1.12, 0.62), near * green * smoothstep(0.58, 0.85, g1) * 0.55);
  }
  c *= 0.90 + 0.20 * nf;
  float T = uTemp + (nz - 0.5) * 16.0;
  if (uTemp > 20.0) {
    c = mix(c, fxHex(132.0, 120.0, 106.0), max(white, ice0) * smoothstep(24.0, 38.0, T - (h - 0.4) * 12.0));                       // śnieg i lodowce topnieją
    c = mix(c, mix(fxHex(200.0, 176.0, 96.0), fxHex(176.0, 140.0, 84.0), nf), smoothstep(26.0, 44.0, T) * (0.18 + 0.5 * green) * step(0.0, h));   // trawa żółknie
    float brown = smoothstep(52.0, 78.0, T);
    if (brown > 0.0) {                                    // spękana, wyschnięta ziemia; odsłonięte dno pokrywa sól
      vec3 dry = h < 0.0 ? mix(fxHex(222.0, 214.0, 194.0), fxHex(150.0, 128.0, 96.0), smoothstep(0.0, -0.5, h + 0.3 * (nz - 0.5))) : mix(fxHex(150.0, 104.0, 62.0), fxHex(120.0, 84.0, 56.0), nf);
      c = mix(c, dry, brown * 0.85);
      c *= 1.0 - 0.45 * brown * (1.0 - smoothstep(0.02, 0.09, fxCrack(d * 46.0)));
    }
    c = mix(c, mix(fxHex(58.0, 44.0, 38.0), fxHex(92.0, 66.0, 50.0), nz), 0.85 * smoothstep(120.0, 270.0, T));        // spieczona skała
  } else if (uTemp < 13.0) {                              // śnieg: najpierw bieguny i góry, potem coraz bliżej równika
    float snow = (1.0 - smoothstep(-7.0, 0.0, fxLocalT(d, nz) - 34.0 * max(h, 0.0))) * (1.0 - smoothstep(7.0, 13.0, uTemp)) * smoothstep(-0.02, 0.01, h);
    c = mix(c, fxHex(238.0, 244.0, 250.0) * (0.88 + 0.14 * nf), snow * 0.94);
  }
  if (vHeat > 0.004) {                                    // lawa i stopiona skała: stygnąc, pokrywa się ciemną skorupą, żar zostaje w szczelinach
    float fl = fxF(d * 95.0 + vec3(0.0, uClock * 0.05, 0.0)), cr = 1.0 - smoothstep(0.03, 0.22, fxCrack(d * 62.0 + fl * 0.6));
    float e = clamp(mix(cr * (0.35 + vHeat), 1.0, smoothstep(0.62, 1.0, vHeat + (fl - 0.5) * 0.5)), 0.0, 1.0) * smoothstep(0.0, 0.3, vHeat);
    float k = e * (0.35 + 0.65 * vHeat);
    c = mix(c, vec3(0.012, 0.010, 0.010), smoothstep(0.02, 0.2, vHeat) * 0.8);
    fxGlow += vec3(1.0, 0.20 + 0.45 * k * k, 0.015 + 0.16 * k * k * k) * k * k * 2.6;
  }
  diffuseColor.rgb = fxShock(d, c, fxGlow);
}
`, 'm3land');
  const patchWater = mat => patch(mat, /* glsl */`{
  vec3 d = normalize(vPo), c = diffuseColor.rgb; float nz = fxF(d * 8.0);
  for (int i = 0; i < 4; i++) if (uHole[i].w > 0.0 && dot(d, uHole[i].xyz) > cos(uHole[i].w)) discard;
  c *= 0.86 + 0.28 * fxF(d * 22.0 + vec3(uClock * 0.03, 0.0, uClock * 0.02));
  {                                                       // płycizny są turkusowe i przejrzyste, ku brzegowi idą rzędy fal z pianą
    float live = 1.0 - smoothstep(34.0, 50.0, uTemp), sh = smoothstep(-0.16, -0.005, vDep) * live, ff = fxN(d * 120.0 + uClock * 0.15);
    c = mix(c, fxHex(66.0, 190.0, 196.0), sh * 0.62); diffuseColor.a *= mix(1.0, 0.62, sh * sh);
    float ph = fract(vDep * 26.0 - uClock * 0.11 + 0.8 * nz), row = smoothstep(0.72, 0.94, ph) * smoothstep(1.0, 0.95, ph);
    c = mix(c, vec3(0.90, 0.95, 0.97), live * clamp(row * smoothstep(-0.085, -0.02, vDep) * smoothstep(0.30, 0.62, ff) + smoothstep(-0.009, -0.001, vDep) * smoothstep(0.25, 0.5, ff), 0.0, 0.9));
    float fpx = length(fwidth(d)), k = live * (1.0 - smoothstep(0.004, 0.02, fpx)); vec3 w1 = d * 58.0 + vec3(uClock * 0.35, 0.0, uClock * 0.22), w2 = d * 131.0 - vec3(0.0, uClock * 0.6, uClock * 0.3);
    if (k > 0.0) fxBump = 0.16 * k * (vec3(fxN(w1), fxN(w1 + 11.0), fxN(w1 + 23.0)) - 0.5);
    float k2 = k * (1.0 - smoothstep(0.002, 0.008, fpx)); if (k2 > 0.0) fxBump += 0.12 * k2 * (vec3(fxN(w2), fxN(w2 + 7.0), fxN(w2 + 19.0)) - 0.5);
  }
  if (uTemp < 13.0) {                                     // lód narasta od biegunów: kra, szczeliny, zwały
    float ice = (1.0 - smoothstep(-9.0, -5.0, fxLocalT(d, nz))) * (1.0 - smoothstep(6.0, 12.0, uTemp));
    if (ice > 0.0) {
      float w = 0.035 + 0.9 * (1.0 - ice), cr = fxCrack(d * 15.0 + 0.5 * nz), cr2 = fxCrack(d * 44.0);
      float solid = smoothstep(w * 0.35, w * 0.35 + 0.05, cr) * smoothstep(0.02, 0.25, ice);
      vec3 ic = mix(fxHex(196.0, 220.0, 238.0), fxHex(240.0, 247.0, 252.0), smoothstep(0.02, 0.16, cr2) * (0.6 + 0.4 * nz));
      c = mix(c, ic, solid); diffuseColor.a = mix(diffuseColor.a, 0.985, solid); fxRough = mix(roughness, 0.6, solid);
    }
  }
  float boil = smoothstep(58.0, 82.0, uTemp);
  if (boil > 0.0) {                                       // woda paruje i bulgocze
    float b = fxN(d * 90.0 + d * uClock * 1.6) * fxN(d * 37.0 - vec3(uClock * 0.7));
    c = mix(c, vec3(0.8), smoothstep(0.34, 0.5, b) * boil * 0.8);
  }
  if (uWaveK > 0.002) {                                   // tsunami: spieniony grzbiet i smugi piany za nim
    float a = fxAng(d, uWave.xyz) , x = a - uWave.w, f = fxF(d * 60.0 + vec3(uClock * 0.4));
    float crest = exp(-x * x / 2.2e-4) * (0.45 + 0.9 * f), tail = x < 0.0 ? exp(x / 0.07) * smoothstep(0.52, 0.72, f) : 0.0;
    c = mix(c, vec3(0.92, 0.96, 1.0), clamp((crest + 0.7 * tail) * uWaveK, 0.0, 0.95));
    c *= 1.0 - 0.35 * uWaveK * exp(-pow((x - 0.03) / 0.018, 2.0));       // ciemna, stroma ściana wody przed grzbietem
  }
  diffuseColor.rgb = fxShock(d, c, fxGlow);
}
`, 'm3water');

  // wielkość punktu na ekranie z wielkości w metrach planety
  const PT = /* glsl */`#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uPx, uQ;
float ptSize(float s, vec4 cp) { return s * length(modelMatrix[0].xyz) * projectionMatrix[1][1] * uPx / cp.w; }
`;
  const ptU = { uPx: { value: 500 } };
  const PF = body => `#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vC;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
  ${body}
}`;
  // okruchy wyrzucone z krateru: każdy leci po torze balistycznym; najszybsze startują pierwsze, ze środka – razem tworzą rozszerzający się stożek
  function ejecta({ c, t1, t2, r0, crater, n = 1500, g = 0.10, vMax = 0.17, tilt = null }) {
    const p = new Float32Array(n * 3), v = new Float32Array(n * 4), z = new Float32Array(n), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const u = Math.random(), th = Math.random() * Math.PI * 2, rr = crater * (0.12 + 0.85 * u);
      a.copy(t1).multiplyScalar(Math.cos(th)).addScaledVector(t2, Math.sin(th));
      b.copy(c).multiplyScalar(Math.cos(rr)).addScaledVector(a, Math.sin(rr)).multiplyScalar(r0);
      const sp = vMax * Math.pow(0.14 / (0.14 + u), 0.75) * (0.8 + 0.4 * Math.random()), el = (43 + 10 * Math.random()) * Math.PI / 180;
      const w = a.clone().multiplyScalar(Math.cos(el) * sp).addScaledVector(c, Math.sin(el) * sp);
      if (tilt) w.addScaledVector(tilt, sp * 0.30);                          // ukośne uderzenie: więcej skał leci do przodu
      p.set([b.x, b.y, b.z], i * 3); v.set([w.x, w.y, w.z, 0.55 * u * u + 0.05 * Math.random()], i * 4);
      z[i] = (0.0009 + 0.0022 * Math.random() ** 3) * (Math.random() < 0.04 ? 2 : 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('aV', new THREE.BufferAttribute(v, 4)); geo.setAttribute('aS', new THREE.BufferAttribute(z, 1));
    const m = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uPx: ptU.uPx, uQ: { value: 0 }, uG: { value: g } }, transparent: true, depthWrite: false,
      vertexShader: PT + `attribute vec4 aV; attribute float aS; uniform float uG; varying vec4 vC;
void main() {
  float t = max(uQ - aV.w, 0.0); vec3 up = normalize(position + aV.xyz * t * 0.5), p = position + aV.xyz * t - up * 0.5 * uG * t * t;
  float over = length(p) - length(position) * 0.998, h = exp(-t / 1.3);
  float land = step(0.05, t) * step(over, 0.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uQ < aV.w || land > 0.5 ? 0.0 : max(ptSize(aS, gl_Position), 1.3);
  vC = vec4(mix(vec3(0.24, 0.20, 0.17), vec3(1.0, 0.45 + 0.5 * h, 0.12 + 0.6 * h * h), smoothstep(0.03, 0.45, h)), 1.0);
  #include <logdepthbuf_vertex>
}`, fragmentShader: PF('gl_FragColor = vec4(vC.rgb * (1.0 - 0.35 * r), vC.a * (1.0 - r * r * r));'),
    }));
    m.frustumCulled = false; m.renderOrder = 6;
    return m;
  }
  // padający śnieg wokół planety
  const snow = (() => {
    const n = 900, p = new Float32Array(n * 3), s = new Float32Array(n), a = new THREE.Vector3();
    for (let i = 0; i < n; i++) { a.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize(); p.set([a.x, a.y, a.z], i * 3); s[i] = Math.random(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const m = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: { uPx: ptU.uPx, uQ: { value: 0 }, uR: U.uR, uClock: U.uClock }, transparent: true, depthWrite: false,
      vertexShader: PT + `attribute float aS; uniform float uR, uClock; varying vec4 vC;
void main() {
  float f = fract(aS + uClock * (0.05 + 0.04 * fract(aS * 7.0))), w = uClock * 0.25 + aS * 40.0;
  vec3 d = normalize(position + 0.03 * vec3(sin(w), cos(w * 0.7), sin(w * 1.3)));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(d * uR * (1.10 - 0.095 * f), 1.0);
  gl_PointSize = max(ptSize(0.0013, gl_Position), 1.2);
  vC = vec4(1.0, 1.0, 1.0, uQ * smoothstep(0.0, 0.15, f) * smoothstep(1.0, 0.9, f));
  #include <logdepthbuf_vertex>
}`, fragmentShader: PF('gl_FragColor = vec4(vC.rgb, vC.a * (1.0 - r * r));') }));
    m.frustumCulled = false; m.renderOrder = 7; m.visible = false;
    return m;
  })();
  // trąba powietrzna: wijący się lej z wirującego pyłu i chmury + wir pyłu przy ziemi
  function funnel() {
    const g = new THREE.Group(), uni = { uK: { value: 1 }, uClock: U.uClock };
    const layer = (kind, r0, r1, H, alpha, dark) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 28, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({
        uniforms: { ...uni, uP: { value: new THREE.Vector4(r0, r1, H, alpha) }, uD: { value: dark } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec4 uP; uniform float uClock; varying vec3 vQ; varying float vF;
void main() {
  float y = position.y, r = mix(uP.x, uP.y, ${kind ? 'sqrt(y)' : 'pow(y, 1.9)'} );
  vec2 off = ${kind ? 'vec2(0.0)' : 'vec2(sin(y * 5.0 - uClock * 1.7), cos(y * 4.1 - uClock * 1.3)) * 0.0065 * y * (1.3 - y)'};
  vec3 p = vec3(position.x * r + off.x, y * uP.z, position.z * r + off.y);
  vQ = vec3(atan(position.z, position.x), y, r); vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vF = abs(dot(normalize(normalMatrix * vec3(position.x, 0.0, position.z)), normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`,
        fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec4 uP; uniform float uClock, uD, uK; varying vec3 vQ; varying float vF;
${NOISE}
void main() {
  #include <logdepthbuf_fragment>
  float a = vQ.x - uClock * mix(9.0, 4.0, vQ.y) + vQ.y * 7.0;                 // przy ziemi wiruje szybciej (zachowanie momentu pędu)
  vec3 q = vec3(cos(a), sin(a), 0.0) * 2.2 + vec3(0.0, 0.0, vQ.y * 5.0 - uClock * 1.2);
  float n = fxF(q * 1.4), s = 0.5 + 0.5 * n;
  float al = uP.w * smoothstep(0.24, 0.62, n + 0.22) * smoothstep(0.0, 0.45, vF) * ${kind ? '(1.0 - smoothstep(0.35, 1.0, vQ.y))' : 'smoothstep(1.0, 0.9, vQ.y)'};
  vec3 c = mix(vec3(0.30, 0.27, 0.25), vec3(0.72, 0.70, 0.68), s * uD + 0.15 * vF);
  ${kind ? 'c = mix(vec3(0.34, 0.25, 0.17), vec3(0.62, 0.50, 0.36), n);' : ''}
  gl_FragColor = vec4(c, al * uK);
}` }));
      m.frustumCulled = false; m.renderOrder = 8 + kind; g.add(m); return m;
    };
    layer(0, 0.0032, 0.021, 0.082, 0.95, 0.9); layer(0, 0.0018, 0.013, 0.080, 0.8, 0.5); layer(1, 0.006, 0.019, 0.02, 0.85, 1);
    g.userData.k = uni.uK;
    return g;
  }
  return { U, patchLand, patchWater, ejecta, snow, funnel, setPixels(h) { ptU.uPx.value = h / 2; } };
}
