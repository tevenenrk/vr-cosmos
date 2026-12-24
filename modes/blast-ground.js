// Widok „z ziemi” przy wybuchu jądrowym: stoisz na zamarzniętym jeziorze w tajdze, wiele kilometrów od wybuchu.
//  • błysk oświetla śnieg i świerki z kierunku kuli ognistej – cienie drzew kładą się długo po lodzie;
//  • fala uderzeniowa biegnie z prędkością dźwięku: najpierw widać zbliżającą się ścianę śniegu, potem podmuch zrywa śnieg
//    z drzew i zgina je, po kilku sekundach wiatr zawraca w stronę wybuchu (faza podciśnienia), a drzewa dokołysują się do spokoju.
// Wszystko zależy tylko od czasu sceny, więc działa też przy przewijaniu. Układ: x w prawo, y w górę, −z w stronę wybuchu [m].
import * as THREE from 'three';
import { FILM } from './earth.js';

const N2 = /* glsl */`
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float f2(vec2 p) { return n2(p) * 0.55 + n2(p * 2.1 + 3.7) * 0.3 + n2(p * 4.3 + 9.1) * 0.15; }`;
// wspólne światło: Słońce, niebo i wybuch; na końcu powietrze (mgiełka) i czułość oka
const LIGHT = /* glsl */`
uniform vec3 uSun, uSunC, uAmb, uB, uBC, uHaze; uniform float uExpo, uGust;
${FILM}
vec3 lit(vec3 alb, vec3 n, float sh, float ao) {
  return alb * (uSunC * max(dot(n, uSun), 0.0) * sh + uBC * max(dot(n, uB), 0.0) + (uAmb + uBC * 0.05) * ao * (0.65 + 0.35 * n.y)) / PI;
}
vec4 fin(vec3 L, float d, float a) { float k = 1.0 - exp(-d / 16000.0); k = max(k, uGust * (1.0 - exp(-d / 260.0)) * 0.9); return vec4(film(mix(L, uHaze, k) * uExpo), a); }`;

// kształt terenu: jezioro (y = 0), łagodne brzegi, dalej pagórki
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f *= f * (3 - 2 * f); g *= g * (3 - 2 * g); return (hash(i, j) * (1 - f) + hash(i + 1, j) * f) * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g; };
const ISLES = [[-17, -52, 9], [30, -84, 11], [-74, -170, 20]];
function shore(x, z) {                               // < 0 na jeziorze, > 0 na lądzie (w przybliżeniu metry od brzegu)
  const a = Math.atan2(x, -(z + 330)), w = 1 + 0.16 * Math.sin(a * 3 - 1) + 0.09 * Math.sin(a * 7 - 2.2) + 0.05 * Math.sin(a * 13);
  let d = (Math.hypot(x / 215, (z + 330) / 365) / w - 1) * 260;
  for (const [ix, iz, r] of ISLES) d = Math.max(d, r - Math.hypot(x - ix, z - iz));
  return d;
}
function ground(x, z) {
  const d = shore(x, z); if (d <= 0) return 0;
  const r = Math.hypot(x, z), k = Math.min(1, d / 60), far = Math.min(1, Math.max(0, (r - 500) / 2500));
  const h = k * k * (3 - 2 * k) * (1.2 + 5 * vn(x / 90 + 7, z / 90) + far * 38 * Math.pow(vn(x / 1500 + 3.3, z / 1500 + 8.1), 1.6));
  return Math.min(h, 0.3 + d * 0.22) - r * r / (2 * 6371e3);
}

function spruce(layers, seg, seed) {                 // świerk: piętra poszarpanych stożków; aS = ile śniegu może leżeć
  const P = [], N = [], S = [], tri = (a, b, c, sn) => {
    const u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    [a, b, c].forEach((p, i) => { P.push(...p); const o = Math.hypot(p[0], p[2]) || 1, m = [n[0] / l * 0.6 + p[0] / o * 0.5, n[1] / l * 0.6 + 0.25, n[2] / l * 0.6 + p[2] / o * 0.5], q = Math.hypot(...m); N.push(m[0] / q, m[1] / q, m[2] / q); S.push(sn[i]); });
  };
  for (let k = 0; k < layers; k++) {
    const u = k / layers, y0 = 0.1 + 0.86 * u, r = 0.17 * (1 - u) + 0.018, top = Math.min(1, y0 + (1.35 / layers) * (1.25 - 0.4 * u)), ring = [];
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2 + k * 0.7 + seed, q = r * (i % 2 ? 0.62 : 1) * (0.86 + 0.28 * hash(i + k * 13, seed)), y = y0 - (i % 2 ? 0 : 0.028) * (1 - u * 0.6);
      ring.push([Math.cos(a) * q, y, Math.sin(a) * q]);
    }
    for (let i = 0; i < seg; i++) { const a = ring[i], b = ring[(i + 1) % seg]; tri([0, top, 0], b, a, [0.75, i % 2 ? 1 : 0.35, i % 2 ? 0.35 : 1]); }
  }
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, b = a + Math.PI / 2, w = 0.012; const p = [Math.cos(a) * w, 0, Math.sin(a) * w], q = [Math.cos(b) * w, 0, Math.sin(b) * w]; tri(q, p, [p[0], 0.16, p[2]], [-1, -1, -1]); tri(q, [p[0], 0.16, p[2]], [q[0], 0.16, q[2]], [-1, -1, -1]); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1));
  return g;
}

export function createBlastGround(parent, { quest = false } = {}) {
  const group = new THREE.Group(); group.visible = false; parent.add(group);
  const v3 = () => ({ value: new THREE.Vector3() }), f = (v = 0) => ({ value: v }), trash = [];
  const U = { uSun: v3(), uSunC: v3(), uAmb: v3(), uB: v3(), uBC: v3(), uHaze: v3(), uExpo: f(1), uGust: f(), uT: f(), uRs: f(), uDist: f(22e3), uPow: f(1), uReal: f(), uSh: v3() };
  const HEAD = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', HF = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';
  // chwila, w której podmuch dochodzi do punktu o danym z (s od przejścia): uRs – droga fali, uDist – odległość do wybuchu
  const GUST = /* glsl */`uniform float uT, uRs, uDist, uPow, uReal;
float since(float z) { return (uRs - (uDist + z)) / 345.0; }
float gust(float a) { if (a <= 0.0) return 0.0; float p = uPow; return a < 3.2 * p ? 1.0 - a / (3.2 * p) : -0.32 * sin(PI * min((a - 3.2 * p) / (9.0 * p), 1.0)); }`;
  const mk = (geo, vs, fs, o = {}) => {
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: HEAD + vs, fragmentShader: HF + fs, ...o }), m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; group.add(m); trash.push(geo, mat); return m;
  };

  // --- teren: siatka biegunowa, gęsta blisko
  {
    const NR = quest ? 90 : 130, NA = quest ? 144 : 216, P = [], M = [], I = [], R = i => i === 0 ? 0 : 1.5 * Math.pow(17000 / 1.5, (i - 1) / (NR - 1));
    for (let i = 0; i <= NR; i++) for (let j = 0; j < NA; j++) { const r = R(i), a = j / NA * Math.PI * 2, x = Math.sin(a) * r, z = -Math.cos(a) * r; P.push(x, ground(x, z), z); M.push(shore(x, z)); }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * NA + j, b = i * NA + (j + 1) % NA; I.push(a, b, b + NA, a, b + NA, a + NA); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(M, 1)); g.setIndex(I); g.computeVertexNormals();
    mk(g, `attribute float aD; varying vec3 vP, vN; varying float vD;
void main() { vP = position; vN = normal; vD = aD; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`, `varying vec3 vP, vN; varying float vD; ${N2}
${LIGHT}
${GUST}
void main() {
  #include <logdepthbuf_fragment>
  float d = length(vP.xz), land = smoothstep(-1.0, 2.0, vD);
  float fade = exp(-d / 90.0), dr = n2(vP.xz * vec2(0.35, 0.9) + 0.6 * n2(vP.xz * 0.4));
  vec3 n = normalize(vN);
  vec2 e = vec2(0.25, 0.0); vec2 q = vP.xz * 0.5; float h0 = f2(q);                                      // zaspy wywiane wiatrem
  n = normalize(n + vec3(h0 - f2(q + e.xy), 0.0, h0 - f2(q + e.yx)) * (0.35 + 0.5 * land) * fade);
  vec3 snow = vec3(0.80, 0.84, 0.89) * (0.9 + 0.12 * dr);
  // odsłonięty lód: ciemniejsze plamy z pęknięciami (po podmuchu jest go więcej)
  float a = since(vP.z), swept = smoothstep(0.0, 3.0, a), icy = (1.0 - land) * smoothstep(0.62 - 0.2 * swept, 0.74 - 0.2 * swept, f2(vP.xz * 0.045 + 3.0));
  vec2 wq = vP.xz + 0.3 * vec2(n2(vP.xz * 0.9), n2(vP.xz * 0.9 + 5.0)); float cr = min(abs(n2(wq * 0.12) - 0.5), abs(n2(wq * 0.21 + 7.0) - 0.5));
  vec3 ice = mix(vec3(0.20, 0.31, 0.37), vec3(0.62, 0.72, 0.78), (1.0 - smoothstep(0.0, 0.0045, cr)) * fade * 0.7);
  vec3 alb = mix(snow, ice, icy * 0.8);
  // las w oddali: z góry ciemne korony, trochę śniegu między nimi
  float forest = land * smoothstep(6.0, 40.0, vD) * smoothstep(450.0, 1500.0, d), tx = f2(vP.xz * 0.05) * 0.5 + f2(vP.xz * 0.011) * 0.5;
  alb = mix(alb, mix(vec3(0.045, 0.065, 0.055), vec3(0.24, 0.27, 0.28), smoothstep(0.42, 0.72, tx) * (1.0 - 0.6 * swept)), forest);
  vec3 L = lit(alb, n, 1.0, 1.0);
  vec3 vd = normalize(vP - vec3(0.0, 2.0, 0.0)); vec3 rf = reflect(vd, vec3(0.0, 1.0, 0.0));
  L += icy * (uSunC * pow(max(dot(rf, uSun), 0.0), 220.0) * 1.2 + uBC * pow(max(dot(rf, uB), 0.0), 60.0) * 3.0 + uHaze * 0.35 * pow(1.0 - max(-vd.y, 0.0), 4.0));
  float gl = step(0.997, h21(floor(vP.xz * 85.0))) * exp(-d / 7.0); L += gl * (uSunC * 0.12 + uBC * 0.2) * (1.0 - icy);          // skrzące się kryształki śniegu
  gl_FragColor = fin(L, d, 1.0);
}`).renderOrder = 6;
  }

  // --- drzewa
  let seed = 4711; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const sow = (n, r0, r1, dmin, pw) => { const o = []; for (let k = 0; k < n * 40 && o.length < n; k++) { const r = r0 + (r1 - r0) * Math.pow(rnd(), pw), a = rnd() * Math.PI * 2, x = Math.sin(a) * r, z = -Math.cos(a) * r, d = shore(x, z); if (d < dmin || r < 14 || rnd() < 0.25 * (vn(x / 30, z / 30) < 0.35)) continue; o.push([x, ground(x, z) - 0.1, z, (9 + 12 * Math.pow(rnd(), 1.4)) * Math.min(1, 0.55 + d / 25)]); } return o; };
  const near = []; for (const [x, z, r] of ISLES) for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, q = r * 0.7 * Math.sqrt(rnd()), X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; near.push([X, ground(X, Z) - 0.1, Z, 7 + 10 * rnd()]); }
  near.push(...sow(quest ? 420 : 800, 14, 420, 3, 0.75));
  const shoreFar = []; for (let k = 0; k < 60000 && shoreFar.length < (quest ? 1100 : 2000); k++) { const a = (rnd() - 0.5) * 3.4, r = 300 + 700 * rnd(), x = Math.sin(a) * r, z = -Math.cos(a) * r, d = shore(x, z); if (d > 1 && d < 70) shoreFar.push([x, ground(x, z) - 0.2, z, 10 + 12 * rnd()]); }
  const far = [...shoreFar, ...sow(quest ? 1400 : 3000, 400, 3200, 8, 1.1)];
  const inst = (g, L) => { g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(L.flat()), 4)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(L.map(() => rnd() * 6.28)), 1)); g.instanceCount = L.length; return g; };
  // zgięcie: podmuch od wybuchu (+z), potem ssanie z powrotem i gasnące kołysanie
  const TV = `attribute vec4 aI; attribute float aS, aR; varying vec3 vN, vP; varying float vS, vA, vY, vR; ${GUST}
void main() {
  float c = cos(aR), s = sin(aR), a = since(aI.z), w = 0.85 + 0.3 * fract(aR * 7.0);
  vec3 p = position; p.xz = mat2(c, s, -s, c) * p.xz; vN = normal; vN.xz = mat2(c, s, -s, c) * vN.xz;
  float bend = a > 0.0 ? gust(a) * 0.30 + 0.10 * exp(-a / 9.0) * sin(a * 2.1 * w + aR) + 0.03 * gust(a) * sin(a * 11.0 + aR * 3.0) : 0.004 * sin(uReal * 0.9 + aR);
  p.z += bend * p.y * p.y; p.y -= 0.4 * bend * bend * p.y; p.xz *= 1.0 - 0.25 * max(gust(a), 0.0);
  p = p * vec3(1.1, 1.0, 1.1) * aI.w + aI.xyz; vP = p; vS = aS; vA = a; vY = position.y; vR = aR;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  #include <logdepthbuf_vertex>
}`, TF = `varying vec3 vN, vP; varying float vS, vA, vY, vR; ${N2}
${LIGHT}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN); float d = length(vP - vec3(0.0, 2.0, 0.0));
  float fine = 0.6 * n2(vP.xz * 6.0 + vP.y * 5.0) + 0.4 * n2(vP.xz * 19.0 + vP.y * 14.0), left = 1.0 - 0.8 * smoothstep(0.0, 2.5, vA);          // podmuch strąca śnieg z gałęzi
  float sn = vS < 0.0 ? 0.0 : smoothstep(0.62, 0.86, vS * 0.62 + 0.5 * fine) * left;
  vec3 alb = vS < 0.0 ? vec3(0.09, 0.065, 0.05) : mix(vec3(0.028, 0.052, 0.036) * (0.7 + 0.7 * fine) * (0.8 + 0.4 * fract(vR * 3.0)), vec3(0.78, 0.82, 0.87), sn);
  gl_FragColor = fin(lit(alb, n, 1.0, 0.45 + 0.55 * vS * step(0.0, vS)), d, 1.0);
}`;
  mk(inst(spruce(quest ? 6 : 8, 12, 0.3), near), TV, TF, { side: THREE.DoubleSide }).renderOrder = 7;
  mk(inst(spruce(3, 6, 1.1), far), TV, TF, { side: THREE.DoubleSide }).renderOrder = 7;

  // --- cienie drzew na lodzie i śniegu: płaska sylwetka rzucona wzdłuż światła
  {
    const W = [[0, 0.02], [0.1, 0.03], [0.11, 0.17], [0.3, 0.09], [0.31, 0.13], [0.52, 0.06], [0.53, 0.09], [0.75, 0.03], [0.76, 0.05], [1, 0]], P = [], I = [];
    W.forEach(([y, w], i) => { P.push(-w, y, 0, w, y, 0); if (i) { const k = i * 2; I.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); } });
    for (const blast of [0, 1]) {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); inst(g, near);
      const m = mk(g, `attribute vec4 aI; uniform vec3 uSun, uB, uSunC, uBC, uAmb, uSh; varying float vK, vH;
void main() {
  vec3 l = ${blast ? 'uB' : 'uSun'}, o = ${blast ? 'uSun' : 'uB'}, lc = ${blast ? 'uBC' : 'uSunC'}, oc = ${blast ? 'uSunC' : 'uBC'};
  vec2 h = normalize(l.xz + 1e-5); float ct = min(length(l.xz) / max(l.y, 0.02), 26.0);
  vec2 q = aI.xz + (vec2(-h.y, h.x) * position.x * 1.1 - h * position.y * ct) * aI.w;
  float A = dot(lc, vec3(0.33)) * max(l.y, 0.0), B = dot(oc, vec3(0.33)) * max(o.y, 0.0) + dot(uAmb, vec3(0.33)) + dot(uBC, vec3(0.33)) * 0.05;
  vK = A / max(A + B, 1e-6); vH = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(q.x, min(aI.y + 0.1, 1.0) + 0.03, q.y, 1.0); if (l.y <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #include <logdepthbuf_vertex>
}`, `varying float vK, vH;
void main() {
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(0.0, 0.004, 0.012, clamp(pow(vK, 1.4) * (0.8 - 0.35 * vH), 0.0, 0.85));
}`, { transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      m.renderOrder = 8;
    }
  }

  // --- ściana śniegu niesiona przez falę: kłęby jadą razem z czołem i rozpływają się
  {
    const n = quest ? 150 : 260, L = [];
    for (let i = 0; i < n; i++) { const c = i < n * 0.45; L.push([(rnd() - 0.5) * (c ? 420 : 3600), rnd(), rnd() * (c ? 150 : 420), (c ? 14 : 34) * (0.6 + rnd())]); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); inst(g, L);
    mk(g, `attribute vec4 aI; attribute float aR; varying vec2 vQ; varying float vA, vD, vR; ${GUST}
void main() {
  // kłęby startują daleko (3 km), biegną z falą i zostają w tyle, zwalniając
  float fr = uRs - uDist, z = min(fr, 60.0) - aI.z, a = max(0.0, (fr - 60.0) / 345.0); z += 60.0 * (1.0 - exp(-a / 2.0)); 
  float grow = 1.0 + 0.5 * a, s = aI.w * (0.8 + 0.4 * sin(aR)) * min(grow, 3.0);
  vec3 c = vec3(aI.x, s * (0.15 + 0.7 * aI.y * aI.y) + 2.5 * a * aI.y, z);
  vec4 mv = modelViewMatrix * vec4(c, 1.0); vD = length(mv.xyz); mv.xy += position.xy * s;
  vA = smoothstep(-3200.0, -2200.0, fr) * exp(-a / 5.0) * smoothstep(1.0, 1.0 + s * 1.1, vD) * 0.55; vQ = position.xy; vR = aR;
  gl_Position = projectionMatrix * mv; if (vA < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #include <logdepthbuf_vertex>
}`, `varying vec2 vQ; varying float vA, vD, vR; ${N2}
${LIGHT}
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vQ); if (r > 1.0) discard; vec2 q = vQ * 1.6 + vR * 7.0; float n = f2(q * 1.4);
  float a = smoothstep(1.0, 0.25, r + 0.9 * (n - 0.45)) * vA; if (a < 0.004) discard;
  vec3 N = normalize(vec3(vQ, 0.7) + 0.8 * vec3(n - f2(q * 1.4 + vec2(0.3, 0.0)), n - f2(q * 1.4 + vec2(0.0, 0.3)), 0.0));
  gl_FragColor = fin(lit(vec3(0.84, 0.87, 0.9), N, 0.8, 1.0), vD, a);
}`, { transparent: true, depthWrite: false }).renderOrder = 19;
  }
  // --- śnieg w powietrzu: spokojne drobinki przed falą, zawieja po niej
  {
    const n = quest ? 2600 : 5200, P = new Float32Array(n * 3), S = new Float32Array(n);
    for (let i = 0; i < n; i++) { P[3 * i] = rnd(); P[3 * i + 1] = rnd(); P[3 * i + 2] = rnd(); S[i] = rnd(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 1));
    const mat = new THREE.ShaderMaterial({ uniforms: { ...U, uPx: f(900) }, transparent: true, depthWrite: false,
      vertexShader: HEAD + `attribute float aS; uniform float uPx; varying float vA; ${GUST}
float way(float a) { float p = uPow; return a <= 0.0 ? 0.0 : a < 3.2 * p ? 26.0 * p * (a - a * a / (6.4 * p)) : 26.0 * p * 1.6 * p - 7.0 * (1.0 - cos(PI * min((a - 3.2 * p) / (9.0 * p), 1.0))); }
void main() {
  float a = since(0.0), B = 44.0; vec3 q = position * vec3(B, 18.0, B);
  q.z += way(a) * (0.7 + 0.6 * aS); q.x += 1.5 * sin(aS * 40.0 + uReal * 0.3) ; q.y += -uReal * (0.15 + 0.35 * aS) + (a > 0.0 ? 2.0 * sin(aS * 90.0 + a * 1.7) * exp(-a / 10.0) : 0.0);
  q.xz = mod(q.xz, B) - 0.5 * B; q.y = mod(q.y, 18.0) - 0.4;
  vec4 mv = modelViewMatrix * vec4(q, 1.0); float d = length(mv.xyz);
  float on = a > 0.0 ? exp(-a / 22.0) : 0.0; vA = step(aS, 0.05 + on) * smoothstep(0.4, 1.5, d) * smoothstep(23.0, 14.0, d) * (a > 0.0 ? 0.9 : 0.5);
  gl_PointSize = clamp((0.012 + 0.02 * aS + 0.03 * max(gust(a), 0.0)) * uPx / d, 1.0, 14.0); gl_Position = projectionMatrix * mv; if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #include <logdepthbuf_vertex>
}`, fragmentShader: HF + `varying float vA; ${LIGHT}
void main() {
  #include <logdepthbuf_fragment>
  float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
  gl_FragColor = vec4(film(vec3(0.85) * (uSunC * 0.5 + uBC * 0.5 + uAmb) / PI * uExpo), vA * (1.0 - r * r));
}` });
    const m = new THREE.Points(g, mat); m.frustumCulled = false; m.renderOrder = 21; group.add(m); trash.push(g, mat); group.userData.pts = mat;
  }

  return {
    group, U,
    // t – czas sceny, Rs – droga fali [m], dist – odległość do wybuchu, pow – jak długo wieje (skala z mocą), światła w układzie widza
    update({ t, Rs, dist, pow, sun, sunC, amb, b, bC, haze, expo, px, real }) {
      U.uT.value = t; U.uRs.value = Rs; U.uDist.value = dist; U.uPow.value = pow; U.uReal.value = real; U.uExpo.value = expo;
      U.uSun.value.set(...sun); U.uSunC.value.set(...sunC); U.uAmb.value.set(...amb); U.uB.value.set(...b); U.uBC.value.set(...bC); U.uHaze.value.set(...haze);
      const a = (Rs - dist) / 345; U.uGust.value = a > -0.1 ? Math.min(1, (a + 0.1) / 0.5) * Math.exp(-Math.max(0, a - 1.5) / (5 * pow)) : 0;
      group.userData.pts.uniforms.uPx.value = px;
    },
    dispose() { for (const x of trash) x.dispose(); group.removeFromParent(); },
  };
}
