// Powierzchnia, niebo i pył Marsa. Układ miejsca lądowania: x – wschód, y – góra, z – południe [m].
import * as THREE from 'three';
import { mulberry, smooth, DEG } from './kit.js';

const RM = 3389500, SITE = { lat: 18.4, lon: 77.5 };              // okolice krateru Jezero (rzeźba terenu zmyślona, kolory z mapy Marsa)
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = hash(i, j), k = hash(i + 1, j), l = hash(i, j + 1), m = hash(i + 1, j + 1); return h + (k - h) * a + (l - h) * b + (h - k - l + m) * a * b; }
const ridge = (x, y) => 1 - Math.abs(noise(x, y) * 2 - 1);

// duże formy: wał krateru, w którym lądujemy, wzgórza i góra na północy
function big(x, z) {
  const r = Math.hypot(x, z); if (r > 160000) return 0; let h = 0; const out = 1 - smooth(90000, 160000, r), rim = Math.hypot(x + 6000, z - 3000);
  if (rim > 12000) h += Math.exp(-(((rim - 23500) / (rim < 23500 ? 3600 : 9000)) ** 2)) * (420 + 620 * ridge(x / 7000 + 3, z / 7000 + 9) + 160 * ridge(x / 1900, z / 1900));
  const f = smooth(900, 6000, r); h += f * (70 * noise(x / 3100 + 7, z / 3100) + 24 * noise(x / 900, z / 900 + 5) - 36);
  const mx = x - 4200, mz = z + 9800, md = Math.hypot(mx, mz) / 3300; if (md < 1) h += (1 - md * md) ** 1.6 * (430 + 170 * ridge(x / 900, z / 900 + 3)); return h * out - r * r / (2 * RM) * 0;
}
const PITS = (() => { const R = mulberry(41), a = []; for (let i = 0; i < 90; i++) { const x = (R() * 2 - 1) * 1500, z = (R() * 2 - 1) * 1500, r = 5 + 46 * R() ** 4; if (Math.hypot(x, z) > r * 2 + 30) a.push([x, z, r]); } return a; })();
// szczegóły do 1,5 km: pofalowanie, wydmy, kraterki
function raw(x, z) {
  const r = Math.hypot(x, z), f = smooth(14, 70, r); let h = big(x, z) - r * r / (2 * RM);
  h += f * (5.5 * (noise(x / 170, z / 170) - 0.5) + 1.5 * (noise(x / 44 + 9, z / 44) - 0.5) + 0.35 * noise(x / 11, z / 11));
  const d = smooth(0.52, 0.75, noise(x / 420 + 31, z / 420 + 17)) * f; if (d > 0) { const u = (x * 0.8 + z * 0.6) / 62 + noise(x / 140, z / 140) * 1.7, w = u - Math.floor(u); h += d * 3.4 * (w < 0.72 ? smooth(0, 0.72, w) : 1 - smooth(0.72, 1, w)); }          // wydmy: łagodny stok nawietrzny, stromy zawietrzny
  for (const [px, pz, R] of PITS) { const q = Math.hypot(x - px, z - pz) / R; if (q < 2.2) h += R * (q < 1 ? -0.2 + 0.26 * q * q : 0.06 * Math.exp(-(q - 1) * 3.2)); }
  return h;
}

export const AIR = /* glsl */`
uniform vec3 uSun; uniform vec2 uB; uniform float uDir, uDay, uExp; uniform vec3 uEye;
// blask pyłu z kierunku d (kolor nieba): butelkowy brąz, a przy Słońcu – niebieska poświata (drobny pył rozprasza ją do przodu)
vec3 dustSrc(vec3 d) {
  float mu = dot(d, uSun), up = max(d.y, 0.0), low = 1.0 - uDay;
  vec3 c = mix(vec3(0.62, 0.39, 0.225), vec3(0.47, 0.325, 0.215), smoothstep(0.0, 0.7, up)) * (0.32 + 0.68 * uDay);
  c = mix(c, vec3(0.30, 0.235, 0.20) * (0.35 + 0.4 * smoothstep(0.5, -0.1, up)), low * 0.75);
  float f = 1.0 / pow(1.0 + 14.0 * (1.0 - mu), 1.5), g = 1.0 / pow(1.0 + 150.0 * (1.0 - mu), 1.5);
  c += (vec3(0.30, 0.34, 0.37) * f + vec3(0.55, 0.75, 0.95) * g * 0.9) * (0.35 + 0.65 * uDir) * mix(0.75, 1.0, low);
  return c * mix(1.0, 0.42, clamp(uB.y / 0.004, 0.0, 1.0)) ;
}
float od(float h1, float h2, float dist, float H) { float a = exp(-max(h1, 0.0) / H), b = exp(-max(h2, 0.0) / H), k = (h2 - h1) / H; return dist * (abs(k) < 1e-3 ? a : (a - b) / k); }
vec3 airOver(vec3 L, vec3 d, float h1, float h2, float dist) { float t = exp(-uB.x * od(h1, h2, dist, 11000.0) - uB.y * od(h1, h2, dist, 700.0)); return L * t + dustSrc(d) * (1.0 - t); }
vec3 toneM(vec3 L) { L *= uExp; return pow(1.0 - exp(-L * 1.35), vec3(1.0 / 2.2)); }
`;

// kafelek z kraterami (powtarzalny): r, g – nachylenie, b – jasność (jasne wały i wyrzucony pył, ciemne dna)
function craterTexture() {
  const n = 512, R = mulberry(77), H = new Float32Array(n * n), A = new Float32Array(n * n), d = new Uint8Array(n * n * 4);
  for (let i = 0; i < 190; i++) {
    const cx = R() * n, cy = R() * n, r = 3.2 + 46 * R() ** 6, dp = r * 0.17 * (0.45 + 0.75 * R()), m = Math.ceil(r * 2.4), ph = R() * 6.3;
    for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) {
      const a = Math.atan2(y, x), q = Math.hypot(x, y) / r * (1 + 0.05 * Math.sin(3 * a + ph) + 0.03 * Math.sin(7 * a + 2 * ph)); if (q > 2.4) continue;
      const k = ((Math.floor(cy + y) + n) % n) * n + (Math.floor(cx + x) + n) % n, h = q < 1 ? -1 + 1.35 * q ** 2.6 : 0.35 * Math.exp(-(q - 1) * 3.4) * smooth(2.4, 1.6, q); if (q < 1) H[k] *= 0.4 + 0.6 * q; H[k] += dp * h; A[k] += q < 0.75 ? -0.10 : (0.16 + 0.05 * Math.sin(a * 11 + ph)) * Math.exp(-(((q - 1.05) / 0.5) ** 2));
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = y * n + x, gx = H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n], gy = H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]; d.set([gx, gy, A[k] * 2].map((v, i) => Math.max(0, Math.min(255, 128 + v * (i < 2 ? 64 * 1.6 : 127)))), k * 4); d[k * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export function createMarsGround({ world, keep, noiseTex, marsTex }) {
  const U = { uSun: { value: new THREE.Vector3(0.5, 0.6, 0.6).normalize() }, uB: { value: new THREE.Vector2(2.7e-5, 0) }, uDir: { value: 1 }, uDay: { value: 1 }, uExp: { value: 1.25 }, uEye: { value: new THREE.Vector3() }, uN: { value: noiseTex }, uMars: { value: marsTex }, uTime: { value: 0 }, uAmb: { value: 0.3 }, uCr: { value: keep(craterTexture()) } };
  const VERT = /* glsl */`#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vP, vNn; varying vec2 vQ; varying float vH;
#ifdef SHADOW
uniform mat4 uM; uniform vec4 uPl; uniform vec3 uSun;
#else
attribute vec2 q; attribute vec4 mo; uniform vec3 uEye;
#endif
void main() {
#ifdef SHADOW
  vec3 p = (uM * vec4(position, 1.0)).xyz; vec3 n = vec3(-uPl.x, 1.0, -uPl.z); float dd = p.y - uPl.y - uPl.x * (p.x) - uPl.z * (p.z);
  p -= uSun * max(dd, 0.0) / max(dot(n, uSun), 0.06); p.y = uPl.y + uPl.x * p.x + uPl.z * p.z + uPl.w; vQ = p.xz; vH = p.y; vNn = normalize(n);
#else
  vec3 p = position; vQ = q; vNn = normal;
  if (mo.w > 0.0) { float k = smoothstep(mo.w * 0.55, mo.w * 0.97, length(vec3(uEye.x - p.x, max(uEye.y - 200.0, 0.0), uEye.z - p.z))); p.y += mo.x * k; vNn = normalize(mix(normal, normalize(vec3(mo.y, 1.0, mo.z)), k)); }
  vH = q.x == p.x ? p.y + dot(q, q) / 6779000.0 : p.y;
#endif
  vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  #include <logdepthbuf_vertex>
}`, FRAG = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}
uniform sampler2D uN, uMars, uCr; uniform float uAmb; varying vec3 vP, vNn; varying vec2 vQ; varying float vH;
void main() {
  #include <logdepthbuf_fragment>
  vec3 V = vP - uEye; float D = length(V); vec3 d = V / D;
  const mat2 R1 = mat2(0.8, 0.6, -0.6, 0.8), R2 = mat2(0.28, 0.96, -0.96, 0.28);
  vec4 a = texture2D(uN, vQ / 1.9), b = texture2D(uN, R1 * vQ / 13.0), c = texture2D(uN, R2 * vQ / 97.0), e = texture2D(uN, R1 * vQ / 1150.0), f = texture2D(uN, R2 * vQ / 14500.0), h = texture2D(uN, vQ / 170000.0);
  float sand = smoothstep(0.42, 0.62, c.a * 0.6 + e.a * 0.5), near = 1.0 - smoothstep(20.0, 70.0, D);
  float fb = 1.0 / (1.0 + D * D / 14000.0), fc = 1.0 / (1.0 + D * D / 9e4), fe = 1.0 / (1.0 + D * D / 1.2e8);   // z daleka drobne wzory znikają (nie widać powtórzeń)
  vec4 a2 = texture2D(uN, R2 * vQ / 0.47); a = mix(vec4(0.5), a * 0.6 + a2 * 0.4, 0.35 + 0.65 * near); b = mix(vec4(0.5), b, fb); c = mix(vec4(0.5), c, fc); e = mix(vec4(0.5), e, fe);
  vec4 e2 = texture2D(uN, R2 * vQ / 4300.0); e2 = mix(vec4(0.5), e2, 1.0 / (1.0 + D * D / 2e9)); vec2 g = (e2.yz - 0.5) * 0.3 + (a.yz - 0.5) * 0.75 + (b.yz - 0.5) * 0.5 + (c.yz - 0.5) * 0.36 + (e.yz - 0.5) * 0.3;
  if (near > 0.0) { float ph = dot(vQ, vec2(0.83, 0.56)) * 24.0 + b.x * 9.0 + c.x * 14.0; g = mix(g, vec2(0.83, 0.56) * cos(ph) * 0.26 + (b.yz - 0.5) * 0.2, near * sand); }          // drobne zmarszczki na piasku
  // kratery z trzech kafelków różnej wielkości, obróconych względem siebie (z bliska teren ma własne, wyrzeźbione)
  float kr = smoothstep(250.0, 900.0, D); vec3 cr = vec3(0.5);
  if (kr > 0.0) {
    vec3 k1 = texture2D(uCr, R1 * vQ / 5200.0).rgb, k2 = texture2D(uCr, R2 * vQ / 19000.0 + 0.31).rgb, k3 = texture2D(uCr, vQ / 87000.0 + 0.17).rgb;
    float w1 = kr / (1.0 + D * D / 9e8); vec2 s1 = (k1.xy - 0.502) * mat2(0.8, -0.6, 0.6, 0.8), s2 = (k2.xy - 0.502) * mat2(0.28, -0.96, 0.96, 0.28);
    g += (s1 * 1.1 * w1 + s2 * 1.25 * kr + (k3.xy - 0.502) * 1.0 * kr); cr = vec3((k1.z - 0.502) * w1 + (k2.z - 0.502) * kr + (k3.z - 0.502) * kr);
  } else cr = vec3(0.0);
  float farN = smoothstep(4000.0, 60000.0, length(vQ)); g += farN * ((f.yz - 0.5) * 0.9 + (h.yz - 0.5) * 0.5);
  vec3 n = normalize(vNn - vec3(g.x, 0.0, g.y) + vec3(0.0));
  vec2 uv = vec2((${SITE.lon.toFixed(2)} + vQ.x / ${(RM * DEG * Math.cos(SITE.lat * DEG)).toFixed(1)}) / 360.0 + 0.5, (${SITE.lat.toFixed(2)} - vQ.y / ${(RM * DEG).toFixed(1)}) / 180.0 + 0.5);
  vec3 m = texture2D(uMars, uv).rgb; m *= m; vec3 alb = mix(vec3(0.37, 0.205, 0.115), m * 1.15, smoothstep(3000.0, 90000.0, length(vQ)));
  alb *= max(0.25, 1.0 + 1.1 * (a.x - 0.5) + 0.7 * (b.x - 0.5) + 0.6 * (c.x - 0.5) + 0.5 * (e.x - 0.5) + 0.6 * (e2.x - 0.5) + farN * (f.x - 0.5) * 0.7); alb *= 0.82 * (1.0 + 1.5 * cr.x); alb = mix(alb, alb * vec3(0.72, 0.70, 0.72), (1.0 - sand) * 0.75); alb = mix(alb, alb * vec3(1.18, 1.1, 1.0), sand * 0.5);
  float rk = smoothstep(0.10, 0.45, 1.0 - vNn.y); alb = mix(alb, vec3(0.20, 0.115, 0.075) * (0.7 + 0.6 * e.x), rk * 0.8);
  float s = max(dot(n, uSun), 0.0) * smoothstep(-0.02, 0.03, uSun.y);
#ifdef SHADOW
  s = 0.0;
#endif
  vec3 L = alb * (s * uDir * mix(vec3(1.0, 0.78, 0.6), vec3(1.0, 0.93, 0.84), uDay) * 2.3 + vec3(0.78, 0.6, 0.46) * uAmb * (0.75 + 0.25 * n.y));
  gl_FragColor = vec4(toneM(airOver(L, d, uEye.y + dot(uEye.xz, uEye.xz) / 6779000.0, vH, D)), 1.0);
}`;
  const mat = keep(new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG }));

  // ---- bliski teren: 12 × 12 płatów po 256 m, siatka 4 / 16 / 64 m zależnie od odległości
  const N = 12, SZ = 256, C = 64, chunks = [], grids = new Map();
  const gridOf = (i, j) => { const key = i * 100 + j; let g = grids.get(key); if (g) return g; g = new Float32Array((C + 3) * (C + 3)); const x0 = (i - N / 2) * SZ - 4, z0 = (j - N / 2) * SZ - 4; for (let b = 0; b < C + 3; b++) for (let a = 0; a < C + 3; a++) g[b * (C + 3) + a] = raw(x0 + a * 4, z0 + b * 4); grids.set(key, g); return g; };
  // wysokość gruntu dokładnie na trójkątach siatki
  const heightAt = (x, z) => {
    const u = x / SZ + N / 2, v = z / SZ + N / 2, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= N || j >= N) return raw(x, z);
    const g = gridOf(i, j), s = (u - i) * C + 1, t = (v - j) * C + 1, a = Math.floor(s), b = Math.floor(t), p = s - a, q = t - b, W = C + 3, h00 = g[b * W + a], h10 = g[b * W + a + 1], h01 = g[(b + 1) * W + a], h11 = g[(b + 1) * W + a + 1];
    return p + q < 1 ? h00 + (h10 - h00) * p + (h01 - h00) * q : h11 + (h01 - h11) * (1 - p) + (h10 - h11) * (1 - q);
  };
  // wysokości i nachylenia siatki jednego płata (z brzegiem na zapas)
  const RANGE = [190, 900, 0], cost = () => performance.now();
  function heights(c, lod) {
    if (c.hh[lod]) return c.hh[lod];
    const step = [1, 4, 16][lod], n = C / step, W = n + 3, e = 4 * step, x0 = (c.i - N / 2) * SZ, z0 = (c.j - N / 2) * SZ, g = lod === 0 ? gridOf(c.i, c.j) : null, h = g || new Float32Array(W * W), gx = new Float32Array(W * W), gz = new Float32Array(W * W);
    if (!g) for (let b = -1; b <= n + 1; b++) for (let a = -1; a <= n + 1; a++) h[(b + 1) * W + a + 1] = raw(x0 + a * e, z0 + b * e);
    for (let b = 1; b <= n + 1; b++) for (let a = 1; a <= n + 1; a++) { const k = b * W + a; gx[k] = (h[k - 1] - h[k + 1]) / (2 * e); gz[k] = (h[k - W] - h[k + W]) / (2 * e); }
    return c.hh[lod] = { h, gx, gz, n, W, e };
  }
  // Płat w trzech dokładnościach. Każdy wierzchołek pamięta też, gdzie leżałby w siatce o stopień rzadszej: z daleka
  // jest dokładnie tam, a w miarę zbliżania łagodnie przechodzi na swoje miejsce – teren nie „przeskakuje”.
  function geo(c, lod) {
    const { h, gx, gz, n, W, e } = heights(c, lod), co = lod < 2 ? heights(c, lod + 1) : null, V = W * W, step = e / 4, P = new Float32Array(V * 3), Nn = new Float32Array(V * 3), Q = new Float32Array(V * 2), M = new Float32Array(V * 4), I = new Uint16Array((W - 1) * (W - 1) * 6), x0 = (c.i - N / 2) * SZ, z0 = (c.j - N / 2) * SZ;
    for (let b = -1; b <= n + 1; b++) for (let a = -1; a <= n + 1; a++) {                       // skrajne rzędy = „spódnica” w dół (zakrywa szczeliny)
      const ca = Math.max(0, Math.min(n, a)), cb = Math.max(0, Math.min(n, b)), k = (b + 1) * W + a + 1, kk = (cb + 1) * W + ca + 1, sk = a !== ca || b !== cb, x = x0 + ca * e, z = z0 + cb * e, l = Math.hypot(gx[kk], 1, gz[kk]);
      P[k * 3] = x; P[k * 3 + 1] = sk ? h[kk] - 6 * step : h[kk]; P[k * 3 + 2] = z; Q[k * 2] = x; Q[k * 2 + 1] = z; Nn[k * 3] = gx[kk] / l; Nn[k * 3 + 1] = 1 / l; Nn[k * 3 + 2] = gz[kk] / l;
      if (co) {
        const u = ca / 4, v = cb / 4, A = Math.min(co.n - 1, Math.floor(u)), B = Math.min(co.n - 1, Math.floor(v)), p = u - A, q = v - B, o = (B + 1) * co.W + A + 1, f = m => (p + q < 1 ? m[o] + (m[o + 1] - m[o]) * p + (m[o + co.W] - m[o]) * q : m[o + co.W + 1] + (m[o + co.W] - m[o + co.W + 1]) * (1 - p) + (m[o + 1] - m[o + co.W + 1]) * (1 - q));
        M[k * 4] = f(co.h) - h[kk]; M[k * 4 + 1] = f(co.gx); M[k * 4 + 2] = f(co.gz); M[k * 4 + 3] = RANGE[lod];
      }
    }
    let t = 0; for (let b = 0; b < W - 1; b++) for (let a = 0; a < W - 1; a++) { const k = b * W + a; I[t++] = k; I[t++] = k + W; I[t++] = k + 1; I[t++] = k + 1; I[t++] = k + W; I[t++] = k + W + 1; }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); G.setAttribute('q', new THREE.BufferAttribute(Q, 2)); G.setAttribute('mo', new THREE.BufferAttribute(M, 4)); G.setIndex(new THREE.BufferAttribute(I, 1)); G.computeBoundingSphere(); return G;
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) chunks.push({ i, j, x: (i - N / 2 + 0.5) * SZ, z: (j - N / 2 + 0.5) * SZ, g: [null, null, null], hh: [null, null, null], m: null, lod: 2 });
  for (const c of chunks) { c.g[2] = geo(c, 2); c.m = new THREE.Mesh(c.g[2], mat); c.m.renderOrder = -100; world.add(c.m); }
  keep({ dispose() { for (const c of chunks) for (const g of c.g) if (g) g.dispose(); } });          // także płaty odłożone na zapas, których akurat nie widać
  // praca na zapas: po ok. 1,5 ms na klatkę, zawsze najbliższe brakujące płaty – gdy lądownik nadleci, wszystko już czeka
  let part = null;
  function ahead(eye) {
    const t0 = cost(); 
    while (cost() - t0 < 1.5) {
      if (part) {
        const { c, g } = part, x0 = (c.i - N / 2) * SZ - 4, z0 = (c.j - N / 2) * SZ - 4, W = C + 3; for (let e = Math.min(W, part.b + 4); part.b < e; part.b++) for (let a = 0; a < W; a++) g[part.b * W + a] = raw(x0 + a * 4, z0 + part.b * 4);
        if (part.b >= W) { const key = c.i * 100 + c.j; if (!grids.has(key)) grids.set(key, g); part = null; } continue;
      }
      let best = null, bd = 1e9; for (const c of chunks) { const d = Math.hypot(eye[0] - c.x, eye[2] - c.z), l = !c.g[1] ? 1 : d < 560 && !c.g[0] ? 0 : -1; if (l >= 0 && d + (l ? 0 : 400) < bd) { bd = d + (l ? 0 : 400); best = { c, l }; } }
      if (!best) return; const { c, l } = best;
      if (l === 0 && !grids.has(c.i * 100 + c.j)) { part = { c, g: new Float32Array((C + 3) * (C + 3)), b: 0 }; continue; }
      c.g[l] = geo(c, l); return;
    }
  }
  function update(eye) {
    let miss = null; const hi = Math.max(0, eye[1] - 200);
    for (const c of chunks) { const d = Math.hypot(Math.max(0, Math.abs(eye[0] - c.x) - SZ / 2), Math.max(0, Math.abs(eye[2] - c.z) - SZ / 2), hi), want = d < RANGE[0] ? 0 : d < RANGE[1] ? 1 : 2; let l = want; while (l < 2 && !c.g[l]) l++; if (l !== want && (!miss || d < miss.d)) miss = { c, want, d }; if (c.lod !== l) { c.lod = l; c.m.geometry = c.g[l]; } }
    if (miss) miss.c.g[miss.want] = geo(miss.c, miss.want); else ahead(eye); return !miss;
  }

  // ---- daleki teren: pierścienie od 1,3 km aż za horyzont z orbity
  {
    const A = 192, RR = []; for (let r = 1300; r < 3.6e6; r *= r < 60000 ? 1.045 : 1.09) RR.push(r); const K = RR.length, P = new Float32Array(K * (A + 1) * 3), Nn = new Float32Array(P.length), Q = new Float32Array(K * (A + 1) * 2), I = [];
    for (let i = 0; i < K; i++) for (let a = 0; a <= A; a++) {
      const r = RR[i], ph = a / A * Math.PI * 2, c = Math.cos(ph), s = Math.sin(ph), x = r * c, z = r * s, e = Math.max(60, r * 0.02), sq = Math.max(Math.abs(x), Math.abs(z)) < 1530 ? 14 : 0, h = big(x, z) - sq, R = RM + h, k = i * (A + 1) + a, sa = Math.sin(r / RM), ca = Math.cos(r / RM), gx = (big(x + e, z) - big(x - e, z)) / (2 * e), gz = (big(x, z + e) - big(x, z - e)) / (2 * e);
      P.set([R * sa * c, R * ca - RM, R * sa * s], k * 3); Q.set([x, z], k * 2); const nx = sa * c - gx, ny = ca, nz = sa * s - gz, l = Math.hypot(nx, ny, nz); Nn.set([nx / l, ny / l, nz / l], k * 3);
      if (i < K - 1 && a < A) I.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1);
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); G.setAttribute('q', new THREE.BufferAttribute(Q, 2)); G.setIndex(I); const m = new THREE.Mesh(G, mat); m.frustumCulled = false; m.renderOrder = -99; world.add(m);
  }

  // ---- niebo i Słońce (tarcza 0,35° – z Marsa mniejsza niż z Ziemi)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthTest: false, depthWrite: false, vertexShader: `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `#include <common>
${AIR}
varying vec3 vD; void main() { vec3 d = normalize(vD); float h = uEye.y, R = ${RM.toFixed(1)}, r = R + h; vec3 up = normalize(vec3(uEye.x, uEye.y + R, uEye.z)); float mu = dot(d, up), t = 0.0, t2 = 0.0;
  float ht = r * sqrt(max(1.0 - mu * mu, 0.0)) - R; // najniższy punkt promienia nad gruntem
  float m1 = 11000.0 * 22.0 / (1.0 + 21.0 * abs(mu)), m2 = 700.0 / (abs(mu) + 0.02);              // droga przez powietrze (kulista warstwa)
  t = uB.x * exp(-max(h, 0.0) / 11000.0) * m1; t2 = uB.y * exp(-max(h, 0.0) / 700.0) * m2;
  if (mu < 0.0) t = max(uB.x * exp(-max(ht, 0.0) / 11000.0) * 484000.0 - t, 0.0);
  float T = exp(-t - t2); vec3 s = dustSrc(vec3(d.x, max(mu, 0.0), d.z)) * (1.0 - T);
  float c = dot(d, uSun); s += vec3(1.0, 0.95, 0.9) * 26.0 * smoothstep(0.999988, 0.9999925, c) * T * smoothstep(-0.02, 0.0, d.y + 0.02);
  gl_FragColor = vec4(toneM(s), 1.0); }` })); sky.frustumCulled = false; sky.renderOrder = -200; world.add(sky);

  // cień bryły na gruncie (ta sama ziemia narysowana bez Słońca)
  function shadowOf(g) { const M = new THREE.Matrix4(), pl = new THREE.Vector4(), m = new THREE.Mesh(g, keep(new THREE.ShaderMaterial({ uniforms: { ...U, uM: { value: M }, uPl: { value: pl } }, defines: { SHADOW: 1 }, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: FRAG }))); m.frustumCulled = false; m.renderOrder = -90; world.add(m);
    return { m, set(mat4, x, z, lift = 0.03) { M.copy(mat4); const gx = (heightAt(x + 2, z) - heightAt(x - 2, z)) / 4, gz = (heightAt(x, z + 2) - heightAt(x, z - 2)) / 4; pl.set(gx, heightAt(x, z) - gx * x - gz * z, gz, lift); } }; }
  // przyćmienie zwykłych materiałów pyłem w powietrzu
  const airy = m => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vVw;').replace('#include <project_vertex>', '#include <project_vertex>\nvVw = mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vVw;\n' + AIR).replace('#include <colorspace_fragment>', 'gl_FragColor.rgb = toneM(airOver(gl_FragColor.rgb, vec3(-uSun.x, 0.12, -uSun.z), uEye.y, uEye.y, length(vVw)));'); }; m.customProgramCacheKey = () => 'marsair'; return m; };
  return { U, heightAt, update, shadowOf, airy, sky, RM, raw };
}
// powtarzalna tekstura szumu: R wysokość, GB nachylenie, A plamy
export function noiseTexture(n = 256) {
  const H = new Float32Array(n * n), P = new Float32Array(n * n), per = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (q, w) => hash((q % p + p) % p + s, (w % p + p) % p + s * 3), A = h(i, j), B = h(i + 1, j), C = h(i, j + 1), D = h(i + 1, j + 1); return A + (B - A) * a + (C - A) * b + (A - B - C + D) * a * b; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, w = 0.5; for (let p = 8; p <= 128; p *= 2) { s += w * per(x / n * p, y / n * p, p, p); w *= 0.55; } H[y * n + x] = s; P[y * n + x] = 0.65 * per(x / n * 5, y / n * 5, 5, 77) + 0.35 * per(x / n * 13, y / n * 13, 13, 99); }
  const d = new Uint8Array(n * n * 4), g = (x, y) => H[((y + n) % n) * n + (x + n) % n]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d.set([255 * Math.min(1, H[y * n + x]), 127.5 + 900 * (g(x + 1, y) - g(x - 1, y)), 127.5 + 900 * (g(x, y + 1) - g(x, y - 1)), 255 * P[y * n + x]].map(v => Math.max(0, Math.min(255, v))), (y * n + x) * 4);
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
