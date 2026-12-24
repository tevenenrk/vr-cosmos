// Shadery Trybu „Księżyc”: kula Księżyca liczona analitycznie (z orbity), dokładny teren wokół miejsca lądowania
// (siatka), niebo z gwiazdami i Słońcem oraz Ziemia na niebie.
// Kratery nie są zapisane w żadnej mapie: powstają z „rzutu kośćmi” w siatce komórek – w kilkunastu skalach,
// od 24 km do 1,8 m. Ten sam przepis jest w JS (wysokość gruntu pod stopami), dlatego liczby losowe muszą wyjść
// identycznie na karcie graficznej i w JS – stąd skrót „perm” działający na liczbach całkowitych (mod 289).

export const OCT = [24000, 10000, 4200, 1800, 760, 320, 135, 57, 24, 10, 4.2, 1.8];   // rozmiary komórek [m]
const m289 = x => ((x % 289) + 289) % 289;
const perm = x => m289((34 * x + 1) * x);
const fract = x => x - Math.floor(x);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// wysokość gruntu [m] w punkcie mapy (qx = na wschód, qy = na północ od miejsca lądowania);
// sp – odstęp wierzchołków siatki: kratery zbyt małe dla siatki są tylko „namalowane” cieniowaniem
export function craterHeight(qx, qy, sp) {
  let h = 0;
  for (let o = 0; o < OCT.length; o++) {
    const s = OCT[o], w = smooth(10 * sp, 25 * sp, s);
    if (w <= 0) break;
    const bx = Math.floor(qx / s - 0.5), by = Math.floor(qy / s - 0.5);
    for (let k = 0; k < 4; k++) {
      const cx = bx + (k & 1), cy = by + (k >> 1);
      let c = perm(perm(m289(cx)) + m289(cy)); c = perm(c + o * 31);
      if (c > 159) continue;
      const ctx = (cx + 0.5 + (fract(c * 0.618034 + 0.1) - 0.5) * 0.3) * s, cty = (cy + 0.5 + (fract(c * 0.7548777 + 0.3) - 0.5) * 0.3) * s;
      const r4 = fract(c * 0.5698403 + 0.7), r5 = fract(c * 0.8774 + 0.5);
      const a = s * (0.08 + 0.17 * r4 * r4);
      const x = Math.hypot(qx - ctx, qy - cty) / a;
      if (x >= 1.4) continue;
      const ww = w * (o < 11 ? smooth(20, 45, Math.hypot(ctx, cty) - a) : 1);
      const dep = a * (0.1 + 0.3 * r5 * r5) * ww, rim = 0.22 * dep;
      h += x < 1 ? dep * (x * x - 1) + rim : rim * ((1.4 - x) / 0.4) ** 2;
    }
  }
  return h;
}

export const MOON_GLSL = /* glsl */`
#define SUNI 22.0
const float RMOON = 1737400.0;
uniform vec3 uSun;          // kierunek na Słońce (układ Księżyca)
uniform float uExpo, uPix;  // naświetlenie, kątowy rozmiar piksela [rad] (większy = mniej szczegółów, szybciej)
uniform sampler2D uMoonTex;
uniform vec3 uSiteLL;       // szerokość, długość miejsca lądowania [rad], cos(szerokości)
float m289(float x) { float r = x - 289.0 * floor(x / 289.0); r += r < 0.0 ? 289.0 : 0.0; r -= r >= 289.0 ? 289.0 : 0.0; return r; }
float perm(float x) { return m289((34.0 * x + 1.0) * x); }
float hsh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 srgb2lin(vec3 c) { return c * c * (0.75 + 0.25 * c); }
const float OCT[12] = float[12](24000.0, 10000.0, 4200.0, 1800.0, 760.0, 320.0, 135.0, 57.0, 24.0, 10.0, 4.2, 1.8);
// pole kraterów: nachylenie gruntu g, cień rzucany przez brzeg krateru sh, świeżość (jasny wyrzut) fr
void craterField(vec2 q, float foot, vec2 sd, float tanE, out vec2 g, out float sh, out float fr) {
  g = vec2(0.0); sh = 0.0; fr = 0.0;
  for (int o = 0; o < 12; o++) {
    float s = OCT[o];
    float w = smoothstep(2.5 * foot, 6.0 * foot, 0.15 * s);
    if (w <= 0.0) break;
    vec2 base = floor(q / s - 0.5);
    float px0 = perm(m289(base.x)), px1 = perm(m289(base.x + 1.0));
    for (int k = 0; k < 4; k++) {
      vec2 cell = base + vec2(float(k & 1), float(k >> 1));
      float c = perm((k & 1) == 0 ? px0 + m289(cell.y) : px1 + m289(cell.y));
      c = perm(c + float(o * 31));
      if (c > 159.0) continue;
      vec2 ctr = (cell + 0.5 + (fract(c * vec2(0.618034, 0.7548777) + vec2(0.1, 0.3)) - 0.5) * 0.3) * s;
      float r4 = fract(c * 0.5698403 + 0.7), r5 = fract(c * 0.8774 + 0.5);
      float a = s * (0.08 + 0.17 * r4 * r4);
      vec2 dp = q - ctr;
      float dl = length(dp), x = dl / a;
      if (x >= 1.4) continue;
      float ww = w * (o < 11 ? smoothstep(20.0, 45.0, length(ctr) - a) : 1.0);
      float dep = a * (0.1 + 0.3 * r5 * r5) * ww, rim = 0.22 * dep;
      vec2 dir = dp / max(dl, 1e-4);
      if (x < 1.0) {
        g += dir * (2.0 * dep * x / a);
        // cień brzegu: odległość do krawędzi w stronę Słońca i wysokość krawędzi nad punktem
        float b = dot(dp, sd) / a;
        float sr = (-b + sqrt(max(b * b - x * x + 1.0, 0.0))) * a;
        float dh = dep * (1.0 - x * x);
        sh = max(sh, smoothstep(-0.015, 0.015, (dh - sr * tanE) / a) * ww);
      } else {
        float t = (1.4 - x) / 0.4;
        g -= dir * (2.0 * rim * t / (0.4 * a));
      }
      fr = max(fr, smoothstep(0.8, 0.97, r5) * (1.0 - smoothstep(0.7, 1.4, x)) * ww);
    }
  }
}
// blask gruntu: n0 – pion, Ev/Nv – wschód/północ (układ Księżyca), q – punkt mapy [m], d – kierunek patrzenia
vec3 moonShade(vec3 n0, vec3 Ev, vec3 Nv, vec2 q, vec3 d, float foot, vec3 albT, float extraSh) {
  float sE = dot(uSun, Ev), sN = dot(uSun, Nv), sU = dot(uSun, n0);
  float sh0 = length(vec2(sE, sN));
  vec2 sd = vec2(sE, sN) / max(sh0, 1e-5);
  float tanE = sU / max(sh0, 1e-4);
  vec2 g; float sh, fr;
  craterField(q, foot, sd, tanE, g, sh, fr);
  if (foot < 0.05) {                                   // z bliska: grudki regolitu
    float k = smoothstep(0.05, 0.012, foot);
    vec2 p = q * 7.0;
    float a0 = vn2(p), ax = vn2(p + vec2(0.15, 0.0)), ay = vn2(p + vec2(0.0, 0.15));
    g += vec2(ax - a0, ay - a0) / 0.15 * 7.0 * 0.014 * k;
  }
  vec3 n = normalize(n0 - g.x * Ev - g.y * Nv);
  float mu0 = dot(n, uSun), mu = max(dot(n, -d), 0.03);
  float lit = (1.0 - sh) * (1.0 - extraSh) * smoothstep(-0.006, 0.006, sU);
  // efekt opozycji: grunt jaśnieje wokół punktu dokładnie naprzeciw Słońca (np. wokół cienia głowy)
  float ph = acos(clamp(dot(-d, uSun), -1.0, 1.0));
  float opp = (1.0 + 0.7 * exp(-ph / 0.05) + 0.3 * exp(-ph / 0.3)) * 1.4 * (0.3 + 0.7 * exp(-ph / 0.9));   // pod Słońce grunt ciemnieje
  float dn = 1.0;
  dn *= mix(1.0, 0.8 + 0.4 * vn2(q / 700.0), smoothstep(900.0, 150.0, foot));
  dn *= mix(1.0, 0.85 + 0.3 * vn2(q / 45.0), smoothstep(60.0, 8.0, foot));
  dn *= mix(1.0, 0.9 + 0.2 * vn2(q * 3.1), smoothstep(1.0, 0.15, foot));
  dn *= mix(1.0, 0.82 + 0.36 * vn2(q * 17.0), smoothstep(0.06, 0.015, foot));
  vec3 alb = albT * dn * (1.0 + 0.7 * fr);
  float f = mu0 > 0.0 ? 1.6 * mu0 / (mu0 + mu) + 0.25 * mu0 : 0.0;
  float amb = 0.004 * smoothstep(-0.02, 0.05, sU);       // światło odbite od oświetlonego gruntu dookoła
  return alb * SUNI * (f * opp * lit + amb) / PI;
}
vec3 toneOut(vec3 L) { return pow(1.0 - exp(-L * uExpo), vec3(1.0 / 2.2)); }
`;

const LOGDEPTH_WRITE = /* glsl */`
  #if defined( USE_LOGDEPTHBUF )
    if (depthT > 0.0) {
      vec3 hw = cameraPosition + normalize(vDir) * depthT;
      float w = -(viewMatrix * vec4(hw, 1.0)).z;
      gl_FragDepth = log2(1.0 + w) * logDepthBufFC * 0.5;
    } else gl_FragDepth = 1.0;
  #endif`;

// kula Księżyca i niebo: siatka-kula wokół oka (jak Ziemia w trybach rakietowych)
export const SKY_VERT = /* glsl */`#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;
export const SKY_FRAG = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
${MOON_GLSL}
uniform mat3 uS2M;          // kierunek w scenie -> układ Księżyca
uniform vec3 uUp;           // od środka Księżyca do oka
uniform float uH;           // wysokość oka [m]
uniform vec3 uSiteM;        // kierunek do miejsca lądowania
uniform float uMeshR, uStars, uSunVis;
varying vec3 vDir;
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec4 texLL(sampler2D t, vec2 uv) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec2 u2 = vec2(fract(uv.x + 0.5), uv.y);
  vec2 dx2 = dFdx(u2), dy2 = dFdy(u2);
  if (abs(dx2.x) + abs(dy2.x) < abs(dx.x) + abs(dy.x)) { dx = dx2; dy = dy2; }
  return textureGrad(t, uv, dx, dy);
}
void main() {
  vec3 d = normalize(uS2M * normalize(vDir));
  float h = max(uH, 0.5), r = RMOON + h;
  float b = dot(uUp, d);
  float cG = h * (2.0 * RMOON + h);
  float disc = r * r * b * b - cG;
  vec3 L = vec3(0.0);
  float depthT = -1.0;
  if (b < 0.0 && disc > 0.0) {
    float t = cG / (-r * b + sqrt(disc));
    vec3 P = uUp * r + d * t;
    if (length(P - uSiteM * RMOON) < uMeshR) discard;     // tu leży dokładny teren z siatki
    vec3 n0 = normalize(P);
    float lat = asin(clamp(n0.z, -1.0, 1.0)), lon = atan(n0.y, n0.x);
    vec2 uv = vec2(lon / (2.0 * PI) + 0.5, lat / PI + 0.5);
    float dl = lon - uSiteLL.y; dl -= 2.0 * PI * floor((dl + PI) / (2.0 * PI));
    vec2 q = vec2(RMOON * uSiteLL.z * dl, RMOON * (lat - uSiteLL.x));
    vec3 Ev = normalize(vec3(-n0.y, n0.x, 0.0)), Nv = cross(n0, Ev);
    float foot = t * uPix / max(dot(n0, -d), 0.25);
    vec3 albT = srgb2lin(texLL(uMoonTex, uv).rgb);
    L = moonShade(n0, Ev, Nv, q, d, foot, albT, 0.0);
    depthT = t;
  } else {
    float mu = dot(d, uSun);
    L += smoothstep(0.999984, 0.999990, mu) * 4000.0;                       // tarcza Słońca (0,53°)
    L += uSunVis * vec3(1.0, 0.96, 0.9) * (pow(max(mu, 0.0), 3000.0) * 3.0 + pow(max(mu, 0.0), 200.0) * 0.08 + pow(max(mu, 0.0), 12.0) * 0.004);
    vec3 qs = d * 420.0;
    vec3 cell = floor(qs);
    float hs = hash13(cell);
    if (hs > 0.995) {
      vec3 c = cell + 0.5 + 0.35 * (vec3(hash13(cell + 7.1), hash13(cell + 3.3), hash13(cell + 5.7)) - 0.5);
      float k = smoothstep(0.55, 0.0, length(qs - c)) * (0.2 + 3.0 * pow(hash13(cell + 1.9), 6.0));
      vec3 tint = mix(vec3(1.0, 0.85, 0.7), vec3(0.75, 0.85, 1.0), hash13(cell + 9.2));
      L += tint * k * uStars;
    }
  }
  gl_FragColor = vec4(toneOut(L), 1.0);
  ${LOGDEPTH_WRITE}
}`;

// dokładny teren wokół miejsca lądowania (siatka promienista, wysokości z JS)
export const GROUND_VERT = /* glsl */`#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aQ;
varying vec3 vPos, vW;
varying vec2 vQ;
void main() {
  vPos = position; vQ = aQ;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;
export const GROUND_FRAG = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
${MOON_GLSL}
uniform mat3 uS2M, uSL2M;   // scena -> Księżyc, układ miejsca lądowania -> Księżyc
uniform vec3 uE, uN;        // wschód, północ w miejscu lądowania (układ Księżyca)
uniform vec3 uSunSL;        // Słońce w układzie miejsca lądowania
uniform mat4 uLMInv;        // układ miejsca lądowania -> układ lądownika
uniform float uLMOn;
uniform vec4 uMe;           // spacer: stopy [m] i czy pokazywać cień
uniform mat4 uRvInv, uBaInv; uniform vec2 uRvBa;   // łazik i baza: odwrotne przekształcenia, czy rzucają cień
varying vec3 vPos, vW;
varying vec2 vQ;
// promień przecina wypukłą bryłę = przecięcie „płyt” (prostopadłościan, ośmiokąt)
vec2 slab(vec3 ro, vec3 rd, vec3 lo, vec3 hi) {
  vec3 inv = 1.0 / rd, t0 = (lo - ro) * inv, t1 = (hi - ro) * inv;
  vec3 a = min(t0, t1), b = max(t0, t1);
  return vec2(max(max(a.x, a.y), a.z), min(min(b.x, b.y), b.z));
}
float segRay(vec3 ro, vec3 rd, vec3 a, vec3 b, float r) {
  vec3 ba = b - a, w = ro - a;
  float bard = dot(ba, rd), baba = dot(ba, ba), rdw = dot(rd, w);
  float u = clamp((dot(ba, w) - bard * rdw) / max(baba - bard * bard, 1e-6), 0.0, 1.0);
  float t = max(u * bard - rdw, 0.0);
  return length(w + t * rd - u * ba) < r ? 1.0 : 0.0;
}
float shadowOf(vec3 p) {
  float s = 0.0;
  if (uLMOn > 0.5) {
    vec3 ro = (uLMInv * vec4(p, 1.0)).xyz, rd = normalize(mat3(uLMInv) * uSunSL);
    if (dot(ro, ro) < 100.0 || dot(normalize(ro), rd) < -0.95) {     // tylko punkty, z których widać lądownik na tle Słońca
      // stopień zejścia – ośmiokąt (dwa prostopadłościany obrócone o 45°)
      const float c = 0.70710678;
      vec2 A = slab(ro, rd, vec3(-2.15, 1.35, -2.15), vec3(2.15, 3.05, 2.15));
      vec3 ro2 = vec3(c * (ro.x + ro.z), ro.y, c * (ro.z - ro.x)), rd2 = vec3(c * (rd.x + rd.z), rd.y, c * (rd.z - rd.x));
      vec2 B = slab(ro2, rd2, vec3(-2.15, 1.35, -2.15), vec3(2.15, 3.05, 2.15));
      float tn = max(A.x, B.x), tf = min(A.y, B.y);
      if (tf > max(tn, 0.0)) s = 1.0;
      vec2 C = slab(ro, rd, vec3(-1.45, 3.05, -1.45), vec3(1.45, 5.55, 1.4));       // stopień wznoszenia
      if (C.y > max(C.x, 0.0)) s = 1.0;
      vec2 D = slab(ro, rd, vec3(-0.45, 5.55, -0.45), vec3(0.45, 6.05, 0.45));      // tunel u góry
      if (D.y > max(D.x, 0.0)) s = 1.0;
      for (int i = 0; i < 4; i++) {
        float an = float(i) * 1.5707963;
        vec3 dir = vec3(sin(an), 0.0, cos(an));
        s = max(s, segRay(ro, rd, dir * 2.05 + vec3(0.0, 2.6, 0.0), dir * 4.25 + vec3(0.0, 0.35, 0.0), 0.11));
        vec3 sd = vec3(dir.z, 0.0, -dir.x);
        s = max(s, segRay(ro, rd, dir * 2.1 + sd * 1.0 + vec3(0.0, 1.45, 0.0), dir * 3.4 + vec3(0.0, 1.15, 0.0), 0.07));
        s = max(s, segRay(ro, rd, dir * 2.1 - sd * 1.0 + vec3(0.0, 1.45, 0.0), dir * 3.4 + vec3(0.0, 1.15, 0.0), 0.07));
        vec2 F = slab(ro, rd, dir * 4.25 + vec3(-0.45, 0.0, -0.45), dir * 4.25 + vec3(0.45, 0.22, 0.45));
        if (F.y > max(F.x, 0.0)) s = 1.0;
      }
    }
  }
  if (uRvBa.x > 0.5) {                                       // łazik
    vec3 ro = (uRvInv * vec4(p, 1.0)).xyz, rd = normalize(mat3(uRvInv) * uSunSL);
    if (length(cross(ro, rd)) < 3.6) {
      vec2 A = slab(ro, rd, vec3(-0.74, -0.08, -1.52), vec3(0.74, 0.3, 1.5)), B = slab(ro, rd, vec3(-0.67, 0.42, 0.0), vec3(0.67, 1.0, 0.6)), C = slab(ro, rd, vec3(-0.25, 0.6, -0.8), vec3(0.25, 1.0, -0.5));
      if (A.y > max(A.x, 0.0) || B.y > max(B.x, 0.0) || C.y > max(C.x, 0.0)) s = 1.0;
      for (int i = 0; i < 4; i++) { vec3 c = vec3(i < 2 ? -0.92 : 0.92, -0.21, (i == 0 || i == 2) ? -1.15 : 1.15); vec2 W = slab(ro, rd, c - vec3(0.11, 0.37, 0.37), c + vec3(0.11, 0.37, 0.37)); if (W.y > max(W.x, 0.0) && length(cross(ro - c, normalize(vec3(rd.x * 0.2, rd.yz)))) < 0.42) s = 1.0; }
      s = max(s, segRay(ro, rd, vec3(0.62, 0.0, 1.0), vec3(0.62, 2.1, 1.05), 0.03)); s = max(s, segRay(ro, rd, vec3(0.62, 2.25, 0.95), vec3(0.62, 2.3, 0.9), 0.45));
      if (uRvBa.x > 1.5) s = max(s, segRay(ro, rd, vec3(-0.42, 0.6, 0.25), vec3(-0.42, 1.65, 0.2), 0.24));
    }
  }
  if (uRvBa.y > 0.5) {                                       // baza: trzy bryły, kopuła i dwie anteny
    vec3 ro = (uBaInv * vec4(p, 1.0)).xyz, rd = normalize(mat3(uBaInv) * uSunSL);
    if (length(cross(ro, rd)) < 32.0) {
      vec2 A = slab(ro, rd, vec3(-25.0, -4.0, -9.0), vec3(25.0, 7.6, 8.0)), B = slab(ro, rd, vec3(-7.5, -4.0, -12.0), vec3(7.5, 12.0, 10.0)), C = slab(ro, rd, vec3(-21.0, 7.0, -8.0), vec3(-9.0, 11.0, 5.0)), D = slab(ro, rd, vec3(10.0, 7.0, -8.0), vec3(21.0, 11.0, 5.0));
      if (A.y > max(A.x, 0.0) || B.y > max(B.x, 0.0) || C.y > max(C.x, 0.0) || D.y > max(D.x, 0.0)) s = 1.0;
      s = max(s, segRay(ro, rd, vec3(0.0, 13.0, -1.0), vec3(0.0, 13.3, -1.0), 5.6));
    }
  }
  if (uMe.w > 0.5) {                                        // cień spacerowicza (z plecakiem)
    s = max(s, segRay(p, uSunSL, uMe.xyz + vec3(0.0, 0.25, 0.0), uMe.xyz + vec3(0.0, 1.55, 0.0), 0.27));
    s = max(s, segRay(p, uSunSL, uMe.xyz + vec3(0.0, 1.55, 0.0), uMe.xyz + vec3(0.0, 1.8, 0.0), 0.16));
  }
  return s;
}
void main() {
  vec3 n0 = normalize(uSL2M * normalize(vPos + vec3(0.0, RMOON, 0.0)));
  vec3 dv = vW - cameraPosition;
  vec3 d = normalize(uS2M * dv);
  float foot = length(dv) * uPix / max(dot(n0, -d), 0.25);
  vec2 uv = vec2((uSiteLL.y + vQ.x / (RMOON * uSiteLL.z)) / (2.0 * PI) + 0.5, (uSiteLL.x + vQ.y / RMOON) / PI + 0.5);
  vec3 albT = srgb2lin(texture2D(uMoonTex, uv).rgb);
  vec3 L = moonShade(n0, uE, uN, vQ, d, foot, albT, shadowOf(vPos + uSunSL * 0.02));
  gl_FragColor = vec4(toneOut(L), 1.0);
  #include <logdepthbuf_fragment>
}`;

// Ziemia na niebie Księżyca (obiekt w układzie ziemskim: z = biegun, x = południk 0)
export const EARTH_VERT = /* glsl */`#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN, vNw, vV;
void main() {
  vN = normal;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNw = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;
export const EARTH_FRAG = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uDay, uAux;
uniform vec3 uSunE, uSunW;
uniform float uExpo;
varying vec3 vN, vNw, vV;
vec3 srgb2lin(vec3 c) { return c * c * (0.75 + 0.25 * c); }
void main() {
  vec3 n = normalize(vN);
  float lat = asin(clamp(n.z, -1.0, 1.0)), lon = atan(n.y, n.x);
  vec2 uv = vec2(lon / (2.0 * PI) + 0.5, lat / PI + 0.5);
  vec3 day = srgb2lin(texture2D(uDay, uv).rgb);
  vec4 aux = texture2D(uAux, uv);
  float ns = dot(n, uSunE);
  vec3 surf = mix(day, vec3(0.85), aux.g * 0.95);
  vec3 L = surf * 22.0 * max(ns, 0.0) / PI;
  float vw = max(dot(normalize(vNw), normalize(vV)), 0.0);
  float rim = pow(1.0 - vw, 3.0);
  L = mix(L, vec3(0.25, 0.45, 1.0) * 22.0 * 0.12 * smoothstep(-0.15, 0.4, ns), rim * 0.8);      // cienka atmosfera
  L += vec3(1.0, 0.75, 0.45) * pow(aux.r, 2.2) * 0.25 * (1.0 - smoothstep(-0.1, 0.05, ns)) * (1.0 - aux.g);   // miasta nocą
  gl_FragColor = vec4(pow(1.0 - exp(-L * uExpo), vec3(1.0 / 2.2)), 1.0);
  #include <logdepthbuf_fragment>
}`;

// pył zdmuchiwany przez silnik (płaski, szybki – w próżni nic go nie hamuje)
export const DUST_VERT = /* glsl */`#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vP;
void main() {
  vP = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;
export const DUST_FRAG = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI, uTime, uR0;
uniform vec3 uCol;
varying vec2 vP;
float hsh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float r = length(vP), an = atan(vP.y, vP.x);
  float a = an * 48.0 / (2.0 * PI);
  float st = vn(vec2(a, r * 0.06 - uTime * 9.0)) * 0.6 + vn(vec2(a * 3.1 + 7.0, r * 0.2 - uTime * 24.0)) * 0.4;
  float k = uI * smoothstep(0.25, 0.85, st) * (1.0 - smoothstep(uR0 * 0.25, uR0, r)) * smoothstep(1.0, 3.0, r);
  gl_FragColor = vec4(uCol, clamp(k, 0.0, 0.85));
  #include <logdepthbuf_fragment>
}`;
