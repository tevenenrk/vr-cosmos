// Chmury objętościowe do scenariuszy z orbity (grzyb atomowy, erupcja, uderzenie planetoidy).
// Dla każdego piksela promień przechodzi przez chmurę małymi krokami. Kształt opisuje odległość od powierzchni chmury
// (daleko od niej – wielkie kroki, w środku – małe), a kłęby pochodzą z trójwymiarowej tekstury szumu.
// Układ współrzędnych: miejsce zdarzenia w środku, y w górę, metry; wysokość liczona nad kulistą Ziemią.
import * as THREE from 'three';
import { FILM } from './earth.js';

// powtarzalny szum 3D 64³: R – kłęby (komórki + fraktal), G – gładki fraktal
export function noise3D() {
  const N = 64, d = new Uint8Array(N * N * N * 2);
  let sd = 987654; const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  const lat = n => { const g = new Float32Array(n * n * n).map(rnd); return (x, y, z) => {
    const f = n / N, X = x * f, Y = y * f, Z = z * f, i = X | 0, j = Y | 0, k = Z | 0; let u = X - i, v = Y - j, w = Z - k;
    u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
    const i1 = (i + 1) % n, j1 = ((j + 1) % n) * n, k1 = ((k + 1) % n) * n * n, j0 = j * n, k0 = k * n * n;
    const a = (g[k0 + j0 + i] * (1 - u) + g[k0 + j0 + i1] * u) * (1 - v) + (g[k0 + j1 + i] * (1 - u) + g[k0 + j1 + i1] * u) * v;
    const b = (g[k1 + j0 + i] * (1 - u) + g[k1 + j0 + i1] * u) * (1 - v) + (g[k1 + j1 + i] * (1 - u) + g[k1 + j1 + i1] * u) * v;
    return a * (1 - w) + b * w;
  }; };
  const C = 5, px = new Float32Array(C ** 3 * 3).map(rnd);
  const cell = (x, y, z) => {
    const f = C / N, X = x * f, Y = y * f, Z = z * f, i = X | 0, j = Y | 0, k = Z | 0; let m = 9;
    for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      const q = (((k + c + C) % C) * C * C + ((j + b + C) % C) * C + (i + a + C) % C) * 3;
      const dx = i + a + px[q] - X, dy = j + b + px[q + 1] - Y, dz = k + c + px[q + 2] - Z; m = Math.min(m, dx * dx + dy * dy + dz * dz);
    }
    return Math.sqrt(m);
  };
  const o = [4, 8, 16, 32].map(lat);
  for (let z = 0, p = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, p += 2) {
    const f = o[0](x, y, z) * 0.5 + o[1](x, y, z) * 0.27 + o[2](x, y, z) * 0.15 + o[3](x, y, z) * 0.08;
    const b = 1 - Math.min(1, cell(x, y, z));
    d[p] = 255 * Math.min(1, Math.max(0, b * 0.75 + (f - 0.5) * 0.7 + 0.12)); d[p + 1] = 255 * Math.min(1, Math.max(0, (f - 0.5) * 1.6 + 0.5));
  }
  const t = new THREE.Data3DTexture(d, N, N, N);
  t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

const VERT = /* glsl */`#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vP; varying float vW;
uniform vec4 uBox;      // promień, dół, góra
void main() {
  vP = vec3(position.x * uBox.x, mix(uBox.y, uBox.z, position.y + 0.5), position.z * uBox.x);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
  vW = gl_Position.w;
  #include <logdepthbuf_vertex>
}`;

// kształty: funkcja shape(P, …) zwraca odległość do chmury [m], a przez parametry: gęstość [1/m], barwę i żar
const SHAPES = {
  // A = (wysokość środka, promień, półwysokość, kula→kapelusz 0..1), B = (szczyt trzonu, promień trzonu, promień pyłu, obrót wiru),
  // C = (promień kołnierza, wysokość, grubość, siła)
  nuke: `
float shape(vec3 P, out float den, out vec3 alb, out vec3 em) {
  gS = uMin; float s = length(P.xz), h = height(P); vec2 dir = P.xz / max(s, 1.0);
  float rx = A.y, ry = A.z, m = A.w;
  vec2 v = vec2(s, h - A.x);
  float ball = (length(v / vec2(rx, ry)) - 1.0) * min(rx, ry);
  float tor = (length((v - vec2(0.56 * rx, -0.12 * ry)) / vec2(0.44 * rx, 0.8 * ry)) - 1.0) * min(0.44 * rx, 0.8 * ry);
  float dom = (length((v - vec2(0.0, 0.22 * ry)) / vec2(0.84 * rx, 0.78 * ry)) - 1.0) * min(0.84 * rx, 0.78 * ry);
  float cap = mix(ball, smin(tor, dom, 0.2 * min(rx, ry)), m);
  float dStem = 1e9, dSk = 1e9;
  if (B.x > 0.0) {
    float y = h / max(A.x, 1.0);
    float r = B.y * (0.75 + 0.8 * exp(-y * 14.0) + 0.9 * smoothstep(0.55, 1.0, y));
    dStem = max(s - r, h - B.x);
    dSk = (length(vec2(s / B.z, h / (0.16 * B.z))) - 1.0) * 0.16 * B.z;         // pył zerwany z ziemi u podstawy
  }
  if (C.w > 0.0) dStem = min(dStem, (length(vec2(s / C.x, (h - C.y) / C.z)) - 1.0) * C.z);
  float d = min(cap, min(dStem, dSk));
  den = 0.0; alb = vec3(0.0); em = vec3(0.0);
  float amp = min(0.62 * ry, 0.34 * rx) * mix(0.35, 1.0, m);
  if (d > amp) return d - amp * 0.6;
  float ks = smoothstep(-0.05 * rx, 0.05 * rx, cap - min(dStem, dSk));            // 0 – kapelusz, 1 – trzon
  // wir: powietrze w kapeluszu wznosi się środkiem i opada po bokach
  vec2 c = vec2(0.56 * rx, 0.0), u = v - c; float a = B.w * smoothstep(0.0, 0.5, s / rx) * (1.0 - ks);
  u = vec2(cos(a) * u.x - sin(a) * u.y, sin(a) * u.x + cos(a) * u.y) + c;
  vec3 q = vec3(dir.x * u.x, u.y, dir.y * u.x) / rx;
  vec3 qs = vec3(P.x, h - uT * 60.0, P.z) / (B.y * 4.0 + 1.0);
  q = mix(q * 1.25, qs * 0.55, ks);
  float n = noise(q);
  float am = mix(amp, B.y * 0.8, ks);
  d = d - am * (n - 0.42);
  float w = mix(0.05 * rx, 0.35 * B.y, ks);
  den = clamp(-d / w, 0.0, 1.0) * mix(9.0 / rx, 3.0 / max(B.y, 1.0), ks);
  float low = 1.0 - smoothstep(-0.55 * ry, 0.35 * ry, v.y);
  alb = mix(mix(uAlb, uAlb2 * vec3(0.92, 0.84, 0.76), 0.75 * low * m), uAlb2, ks) * (0.5 + 0.75 * n);
  em = uGlow * (1.0 - ks) * mix(1.0, (1.0 - smoothstep(0.2, 0.62, n)) * 2.0, uGlowDeep) ;
  return d * 0.75;
}`,
  // A = (wysokość szczytu, promień kolumny, promień parasola, wysokość parasola), B = (grubość parasola, siła fal, promień pary u podstawy, krycie)
  volcano: `
float shape(vec3 P, out float den, out vec3 alb, out vec3 em) {
  float s = length(P.xz), h = height(P); vec2 dir = P.xz / max(s, 1.0);
  gS = uMin; den = 0.0; alb = vec3(0.0); em = vec3(0.0);
  float hc = min(A.x, A.w), y = clamp(h / A.w, 0.0, 1.0);
  float r = 1800.0 + A.y * (0.22 * y + 0.78 * y * y * y);
  float top = min(A.x, A.w + 1500.0);
  float dc = max(s - r, h - top) * 0.8;
  if (A.x > A.w) dc = min(dc, (length(vec2(s / (A.y * 1.05), (h - A.w) / (A.x - A.w))) - 1.0) * min(A.y, A.x - A.w));      // kopuła wyrzucona ponad parasol
  float ds = (length(vec2(s / B.z, h / (0.16 * B.z))) - 1.0) * 0.16 * B.z;       // para i popiół pędzące po morzu
  float du = 1e9, lob = 0.0;
  if (A.z > 1000.0) {
    lob = textureLod(uN, vec3(dir * 0.9, uT * 2e-5), 0.0).g - 0.5;
    float Ru = A.z * (1.0 + 0.22 * lob), x = clamp(s / Ru, 0.0, 1.0);
    float th = B.x * sqrt(max(1.0 - x * x * x, 0.0)) + 200.0;
    float wv = sin(s / 3700.0 - uT * 0.02 + 5.0 * lob) * B.y * exp(-s / (0.45 * Ru)) * smoothstep(A.y * 0.7, A.y * 1.6, s);   // fale grawitacyjne: kręgi na wierzchu
    du = max(abs(h - A.w - wv * step(A.w, h)) - th, s - Ru) * 0.8;
  }
  float d = min(dc, min(du, ds));
  float amp = min(5200.0, 0.32 * max(A.y, 4000.0));
  if (d > amp) return d - amp * 0.6;
  float kc = 1.0 - smoothstep(-1500.0, 2500.0, dc - min(du, ds));                // 1 – kolumna
  float ku = smoothstep(-500.0, 500.0, ds - du) * (1.0 - kc);
  vec3 qc = vec3(P.x, h - uT * 9.0, P.z) / 42e3, qu = vec3(P.x - dir.x * uT * 22.0, h * 2.5, P.z - dir.y * uT * 22.0) / 95e3;
  float n = noise(mix(qc, qu, ku));
  d -= mix(amp, 2600.0, ku) * (n - 0.42);
  den = clamp(-d / mix(1500.0, 1100.0, ku), 0.0, 1.0) * mix(1.0 / 1100.0, 1.0 / 1700.0, ku) * B.w;
  float st = step(ds, min(dc, du));
  alb = mix(mix(uAlb, uAlb2, max(ku, smoothstep(15e3, 32e3, h) * 0.8)), vec3(0.78), st) * (0.72 + 0.5 * n);
  return d * 0.75;
}`,
  // A = (promień pióropusza, optyczna grubość, gdzie spada skała, zasięg najszybszych skał), B = (czas, promień kopuły pyłu, jej wysokość, krycie kurtyny)
  impact: `
float shape(vec3 P, out float den, out vec3 alb, out vec3 em) {
  float h = height(P), sf = length(P.xz); vec2 dir = P.xz / max(sf, 1.0);
  float s = 6371e3 * atan(sf, 6371e3 + P.y);
  den = 0.0; alb = vec3(0.0); em = vec3(0.0);
  float d = 1e9, dn; gS = 1e9;
  if (A.y > 0.001) {                                     // pióropusz odparowanej skały
    float R = length(P + vec3(0.0, 0.12 * A.x, 0.0)), dp = R - A.x, am = 0.26 * A.x;
    if (dp < am) {
      vec3 q = P / A.x;
      float n = noise(vec3(q.x, q.y - uT * 0.004, q.z) * 0.8), f = noise(normalize(q + vec3(0.0, 0.12, 0.0)) * 1.5);     // kłęby i promieniste smugi
      dp -= am * (mix(n, f, 0.45) - 0.42);
      dn = clamp(-dp / (0.10 * A.x), 0.0, 1.0) * (A.y / A.x) * (0.35 + 1.3 * n);
      den += dn; alb += dn * uAlb * (0.6 + 0.8 * n); em += dn * uGlow * (0.25 + 1.8 * (1.0 - smoothstep(0.2, 0.65, mix(n, f, 0.4))));
      d = min(d, dp * 0.75); gS = min(gS, 0.04 * A.x + 300.0);
    } else d = min(d, dp - am * 0.6);
  }
  if (B.w > 0.001) {                                     // kurtyna wyrzutu: każdy okruch leci po paraboli (45°), razem tworzą stożek
    float hs = s - A.z, w = 2500.0 + 0.045 * hs, dk = abs(h - hs) * 0.707 - w;
    dk = max(dk, max(s - A.w, A.z - s - w));
    if (dk < w) {
      float u = s / A.w, n = noise(vec3(dir * 2.3, u * 0.35)), n2 = noise(vec3(dir * 6.0, u * 0.8 + 0.3));
      dk -= w * 1.6 * (0.55 * n + 0.45 * n2 - 0.45);
      dn = clamp(-dk / (0.5 * w), 0.0, 1.0) * B.w * 1.3 / w * (1.0 - smoothstep(0.35, 1.0, u + 0.5 * (n2 - 0.4))) * (0.4 + 1.2 * n2);
      den += dn; alb += dn * uAlb2 * (0.6 + 0.8 * n2); em += dn * uGlow2 * (1.0 - u) * (0.3 + 1.4 * (1.0 - smoothstep(0.2, 0.6, n2)));
      d = min(d, dk * 0.7); gS = min(gS, 0.5 * w);
    } else d = min(d, (dk - w * 0.6) * 0.8);
  }
  if (B.y > 0.0) {                                       // kopuła pyłu i sadzy nad kraterem
    float am = 0.45 * B.z, dd = (length(vec2(s / B.y, h / B.z)) - 1.0) * min(B.y, B.z);
    if (dd < am) {
      float n = noise(vec3(P.x - dir.x * uT * 60.0, h * 1.6 - uT * 25.0, P.z - dir.y * uT * 60.0) / 430e3);
      dd -= am * (n - 0.42);
      dn = clamp(-dd / (0.15 * B.z), 0.0, 1.0) * 5.0 / B.z;
      den += dn; alb += dn * uAlb2 * (0.55 + 0.7 * n); em += dn * uGlow2 * (1.0 - smoothstep(0.2, 0.55, n)) * exp(-h / (0.35 * B.z)) * 0.8;
      d = min(d, dd * 0.75); gS = min(gS, max(0.09 * B.z, 0.022 * B.y));
    } else d = min(d, dd - am * 0.6);
  }
  gS = max(min(gS, 20000.0), uMin); if (den > 0.0) { alb /= den; em /= den; }
  return d;
}`,
  // zderzenie Księżyca z Ziemią: A = (promień styku, wysokość korony, jej grubość, siła), B = (promień ognistej fali, wysokość jej czoła, krycie, czoło widoczne 0/1)
  moon: `
float shape(vec3 P, out float den, out vec3 alb, out vec3 em) {
  float h = height(P), sf = length(P.xz); vec2 dir = P.xz / max(sf, 1.0);
  float s = 6371e3 * atan(sf, 6371e3 + P.y);
  den = 0.0; alb = vec3(0.0); em = vec3(0.0); gS = 2e5;
  float d = 1e9, dn;
  if (A.w > 0.0) {                                       // korona: cienka, postrzępiona ściana stopionej skały, wywinięta na zewnątrz
    float u = clamp(h / A.y, 0.0, 1.0), a1 = noise(vec3(dir * 0.9, 0.2)), top = A.y * (0.45 + 1.1 * a1);
    float sc = A.x + A.y * (0.18 * u + 0.75 * u * u), w = A.z * (1.0 - 0.45 * u), dk = max((abs(sf - sc) - w) * 0.72, (h - top) * 0.8);
    if (dk < w * 1.2) {
      float n = noise(vec3(dir * 1.7, u * 0.8 - uT * 1.5e-4)), f = noise(vec3(dir * 5.5, u * 0.5 - uT * 2.5e-4 + 0.3));      // jęzory biegnące w górę
      dk -= w * 2.4 * (0.5 * n + 0.5 * f - 0.40) * (1.0 - 0.3 * u) - w * 0.7 * u;
      dn = clamp(-dk / (0.5 * w), 0.0, 1.0) * A.w * mix(4.5, 0.9, u) / w * (0.25 + 1.5 * f);
      float ho = 1.0 - smoothstep(0.22, 0.62, mix(n, f, 0.6));
      den += dn; alb += dn * uAlb * (0.5 + 0.9 * f); em += dn * uGlow * (0.25 + 1.9 * ho * ho) * mix(1.3, 0.3, smoothstep(0.0, 0.9, u)) * mix(vec3(1.0), vec3(1.0, 0.62, 0.38), u);
      d = min(d, dk * 0.6); gS = min(gS, 0.32 * w);
    } else d = min(d, dk - w * 0.8);
  }
  if (B.z > 0.0) {                                       // ściana ognistej pary pędząca po powierzchni
    float n0 = noise(vec3(dir * 1.3, uT * 1e-4)), Rf = B.x * (0.86 + 0.3 * n0), x = (s - Rf + B.y * 1.2) / (B.y * 1.5);
    float hh = B.y * (0.3 + 0.9 * exp(-x * x)), am = 0.55 * hh, dd = max(h - hh, s - Rf) * 0.8;
    if (dd < am) {
      float n = noise(vec3(P.x - dir.x * uT * 900.0, h * 1.3 - uT * 250.0, P.z - dir.y * uT * 900.0) / 2.6e6) * 0.7 + 0.3 * noise(vec3(P.x, h * 1.2 - uT * 400.0, P.z) / 5.2e5);
      dd -= am * 1.4 * (n - 0.42);
      dn = clamp(-dd / (0.2 * hh), 0.0, 1.0) * B.z * 1.6 / hh * exp(-max(0.0, Rf - s) / (B.y * 5.0));
      float ho = 1.0 - smoothstep(0.2, 0.6, n);
      den += dn; alb += dn * uAlb2 * (0.5 + 0.8 * n); em += dn * uGlow2 * (0.15 + 1.8 * ho * ho) * exp(-max(h, 0.0) / (1.1 * hh));
      d = min(d, dd * 0.75); gS = min(gS, 0.14 * B.y + 0.01 * s);
    } else d = min(d, dd - am * 0.6);
  }
  gS = max(gS, uMin); if (den > 0.0) { alb /= den; em /= den; }
  return d;
}`,
};

const FRAG = kind => /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
precision highp sampler3D;
uniform sampler3D uN;
uniform vec4 A, B, C, uBox;
uniform vec3 uCam, uSun, uSunC, uAmb, uAlb, uAlb2, uGlow, uGlow2, uLP, uLI;
uniform float uCamH, uExposure, uT, uGlowDeep, uMin, uOp;
uniform int uSteps;
varying vec3 vP; varying float vW;
const float R0 = 6371e3;
${FILM}
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gS;            // dokładność (krok) w danym miejscu chmury [m]
float noise(vec3 q) { return textureLod(uN, q, 0.0).r * 0.62 + textureLod(uN, q * 2.7 + 0.31, 0.0).r * 0.26 + textureLod(uN, q * 7.3 + 0.17, 0.0).r * 0.12; }
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float height(vec3 P) { return length(vec3(P.x, P.y + R0, P.z)) - R0; }
${SHAPES[kind]}
void main() {
  vec3 dv = vP - uCam; float far = length(dv); vec3 d = dv / far;
  vec3 e = uCam + vec3(0.0, R0, 0.0);
  float bq = dot(e, d), top = uBox.z;
  float dt = bq * bq - (uCamH - top) * (2.0 * R0 + uCamH + top); if (dt <= 0.0) discard;
  float t0 = max(0.0, -bq - sqrt(dt)), t1 = -bq + sqrt(dt);
  float dg = bq * bq - uCamH * (2.0 * R0 + uCamH);
  if (dg > 0.0 && bq < 0.0) t1 = min(t1, -bq - sqrt(dg));                    // dalej jest już ziemia
  float a = max(dot(d.xz, d.xz), 1e-9), b = dot(uCam.xz, d.xz), c = dot(uCam.xz, uCam.xz) - uBox.x * uBox.x, dc = b * b - a * c;
  if (dc <= 0.0) discard;
  dc = sqrt(dc); t0 = max(t0, (-b - dc) / a); t1 = min(t1, (-b + dc) / a);
  if (t1 <= t0) discard;
  float t = t0, hitT = -1.0, T = 1.0, jit = hash12(gl_FragCoord.xy);
  vec3 L = vec3(0.0); float den, dd2, pst = 0.0; vec3 alb, em, a2, e2;
  for (int i = 0; i < uSteps; i++) {
    if (t >= t1 || T < 0.02) break;
    vec3 P = uCam + d * t;
    float sd = shape(P, den, alb, em), g = gS, st = max(sd, g * (i < 1 ? 0.3 + jit : 0.6));
    if (den > 0.0) {
      if (hitT < 0.0) {                                                        // cofnij się do samego brzegu chmury (bez widocznych „warstwic” od kroków)
        float lo = max(t - pst, t0), hi = t;
        for (int j = 0; j < 4; j++) { float mi = 0.5 * (lo + hi); shape(uCam + d * mi, dd2, a2, e2); if (dd2 > 0.0) hi = mi; else lo = mi; }
        t = hi + 0.02 * g; hitT = t; P = uCam + d * t; shape(P, den, alb, em); if (den <= 0.0) den = 1e-6;
      }
      st = min(clamp(0.4 / den, g * 0.5, g * 1.5), t1 - t);
      // ile chmury jest po drodze do Słońca: dwie próbki, blisko (kłęby) i dalej (cień całej bryły)
      float s1 = g * 1.5, s2 = g * 6.0;
      shape(P + uSun * s1, dd2, a2, e2); float tau = dd2 * s1 * 1.3;
      shape(P + uSun * s2, dd2, a2, e2); tau += dd2 * s2 * 0.9;
      float cs = dot(d, uSun), sil = pow(max(cs, 0.0), 8.0);
      vec3 S = uSunC * 0.8 * (0.62 * exp(-tau) + 0.22 * exp(-tau * 0.25)) * (0.9 + 1.6 * sil * T);             // rozproszenie wielokrotne: cień nie jest czarny
      vec3 Lv = uLP - P; float d2 = max(dot(Lv, Lv), g * g);
      vec3 q = alb * (S + uAmb * 1.5 * (0.3 + 0.7 * exp(-tau * 0.3)) + uLI * (1e10 / d2) * 0.6) / PI + em;
      float k = exp(-den * st);
      L += T * (1.0 - k) * q; T *= k;
    }
    t += st; pst = st;
  }
  float op = (1.0 - T); if (op < 0.01) discard;
  gl_FragColor = vec4(film(L / op * uExposure) + (jit - 0.5) / 255.0, clamp(op * uOp, 0.0, 1.0));
  gl_FragDepth = log2(1.0 + max(vW * hitT / far, 0.0)) * logDepthBufFC * 0.5;
}`;

export function createVolClouds(parent) {
  const noise = noise3D(), geo = new THREE.BoxGeometry(2, 1, 2), all = {};
  for (const kind of Object.keys(SHAPES)) {
    const V = () => ({ value: new THREE.Vector3() }), V4 = () => ({ value: new THREE.Vector4() });
    const U = { uN: { value: noise }, A: V4(), B: V4(), C: V4(), uBox: V4(), uCam: V(), uSun: V(), uSunC: V(), uAmb: V(), uAlb: V(), uAlb2: V(), uGlow: V(), uGlow2: V(), uLP: V(), uLI: V(),
      uCamH: { value: 0 }, uExposure: { value: 1 }, uT: { value: 0 }, uGlowDeep: { value: 1 }, uMin: { value: 100 }, uOp: { value: 1 }, uSteps: { value: 48 } };
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG(kind), side: THREE.BackSide, transparent: true, depthWrite: false }));
    m.frustumCulled = false; m.renderOrder = 12; m.visible = false; parent.add(m);
    all[kind] = { m, U,
      // promień i wysokość obszaru, najmniejszy krok; reszta parametrów – patrz opisy kształtów
      show(o) {
        m.visible = true;
        const dr = o.r < 6.2e6 ? 6371e3 - Math.sqrt(6371e3 ** 2 - o.r ** 2) : 6371e3; U.uBox.value.set(o.r, -dr * 1.1 - 100, o.h, 0);
        U.A.value.set(...o.A); U.B.value.set(...o.B); U.C.value.set(...(o.C || [0, 0, 0, 0]));
        U.uMin.value = o.step; U.uT.value = o.t; U.uOp.value = o.op ?? 1; U.uGlowDeep.value = o.deep ?? 1;
        U.uAlb.value.set(...o.alb); U.uAlb2.value.set(...o.alb2); U.uGlow.value.set(...(o.glow || [0, 0, 0])); U.uGlow2.value.set(...(o.glow2 || [0, 0, 0]));
      } };
  }
  return { ...all, list: Object.values(all), dispose() { noise.dispose(); geo.dispose(); for (const v of Object.values(all)) v.m.material.dispose(); } };
}
