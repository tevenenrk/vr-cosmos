// Ziemia z bliska – wspólna dla trybów „rakietowych” (start, orbita, lądowanie).
// Ziemia nie jest siatką trójkątów: dla każdego piksela liczymy promień od oka do kuli (analitycznie),
// a potem światło rozproszone w atmosferze (Rayleigh = błękit nieba, Mie = mgiełka i poświata wokół Słońca).
// Dzięki temu ta sama Ziemia wygląda dobrze z wyrzutni (niebo nad głową) i z orbity (cienki niebieski brzeg).
import * as THREE from 'three';

export const R_EARTH = 6371000;
const DEG = Math.PI / 180;

// położenie na kuli [m] w układzie związanym z Ziemią (ECEF: z = biegun północny, x = południk 0)
export function ecef(latDeg, lonDeg, h = 0) {
  const la = latDeg * DEG, lo = lonDeg * DEG, r = R_EARTH + h;
  return [r * Math.cos(la) * Math.cos(lo), r * Math.cos(la) * Math.sin(lo), r * Math.sin(la)];
}
// lokalne kierunki w danym punkcie: wschód, góra, północ
export function enu(latDeg, lonDeg) {
  const la = latDeg * DEG, lo = lonDeg * DEG;
  return {
    east: [-Math.sin(lo), Math.cos(lo), 0],
    up: [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)],
    north: [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)],
  };
}
// kierunek na Słońce (ECEF) dla wysokości Słońca nad horyzontem i azymutu (od północy, w stronę wschodu) w danym miejscu
export function sunDir(latDeg, lonDeg, elevDeg, azDeg) {
  const b = enu(latDeg, lonDeg), e = elevDeg * DEG, a = azDeg * DEG;
  const c = [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];   // wschód, góra, północ
  return [0, 1, 2].map(i => b.east[i] * c[0] + b.up[i] * c[1] + b.north[i] * c[2]);
}

const VERT = /* glsl */`#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;

const FRAG = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
uniform mat3 uW2E;          // kierunek w scenie -> układ Ziemi (ECEF)
uniform vec3 uUp;           // kierunek od środka Ziemi do oka (ECEF)
uniform float uH;           // wysokość oka nad poziomem morza [m]
uniform vec3 uSun;          // kierunek na Słońce (ECEF)
uniform sampler2D uDay, uAux, uReg;
uniform vec4 uRegRect;      // wycinek dokładniejszej mapy: dł0, szer0, dł1, szer1 [rad]
uniform vec4 uClear;        // rejon bez chmur (pogoda startowa): kierunek xyz, promień kątowy [rad]
uniform float uExposure, uStars, uCloudK, uNight, uTime, uNoDepthNear;
#ifdef EARTH_FX
// efekty scenariuszy z orbity (wybuch, wulkan, uderzenie planetoidy, zorza)
uniform vec3 uFxC;          // środek zdarzenia (kierunek ECEF)
uniform vec3 uLP, uLI;      // punktowe źródło światła: położenie ECEF [m], natężenie w odległości 100 km (w jednostkach SUNI)
uniform vec4 uScar;         // teren: promień kątowy zmiany, siła, promień żaru, jasność żaru
uniform vec3 uScarCol;      // mnożnik koloru terenu (popiół, spalenizna, wyrzucona skała)
uniform vec4 uRing;         // fala uderzeniowa: promień kątowy, szerokość, siła w chmurach, podgląd ciśnienia
uniform vec4 uWave;         // fala na wodzie (tsunami): promień kątowy, szerokość, siła
uniform vec4 uOcc;          // cień płaskiej chmury nad zdarzeniem: wysokość [m], promień [m], krycie
uniform vec4 uSkyFx;        // żarzące się niebo (powrót wyrzuconej skały): czoło [rad], jasność, szerokość zaniku [rad]
uniform vec4 uCrater;       // krater: promień kątowy, jasność stopionej skały
uniform float uAirglow;     // zielona poświata nocnego nieba (ok. 95 km)
#endif
varying vec3 vDir;

const float RE = 6371e3;
const float HA = 100e3;                     // górna granica atmosfery
const float HC = 5500.0;                    // warstwa chmur
const float HR = 8000.0, HM = 1200.0;       // wysokości skali: cząsteczki powietrza / aerozole
const vec3 BR = vec3(5.802e-6, 13.558e-6, 33.1e-6);
const float BMS = 3.996e-6, BME = 4.44e-6;
const vec3 BO = vec3(0.65e-6, 1.881e-6, 0.085e-6);   // ozon (pochłania żółć – głębszy błękit, purpura o zmierzchu)
const float SUNI = 22.0;

// funkcja Chapmana (przybliżenie Schülera): grubość optyczna od wysokości h do kosmosu pod kątem (w jednostkach wys. skali)
float chap(float X, float h, float c) {
  float s = sqrt(X + h);
  if (c >= 0.0) return s / (s * c + 1.0) * exp(-h);
  float x0 = sqrt(max(0.0, 1.0 - c * c)) * (X + h);
  return 2.0 * sqrt(x0) * exp(min(X - x0, 60.0)) - s / (1.0 - s * c) * exp(-h);
}
vec3 sunTrans(float h, float mu) {
  float cr = chap(RE / HR, h / HR, mu), cm = chap(RE / HM, h / HM, mu);
  return exp(-(BR + BO * 0.6) * HR * cr - BME * HM * cm);
}
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec4 texLL(sampler2D t, vec2 uv) {        // próbkowanie mapy bez szwu na 180° długości
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec2 u2 = vec2(fract(uv.x + 0.5), uv.y);
  vec2 dx2 = dFdx(u2), dy2 = dFdy(u2);
  if (abs(dx2.x) + abs(dy2.x) < abs(dx.x) + abs(dy.x)) { dx = dx2; dy = dy2; }
  return textureGrad(t, uv, dx, dy);
}
#ifdef EARTH_FX
// długość odcinka promienia [0, tEnd] wewnątrz kuli o promieniu RE+hq (r = |oko|, b = cos kąta od pionu)
vec2 sphSeg(float r, float b, float hq, float tEnd) {
  float c = (uH - hq) * (2.0 * RE + uH + hq);
  float disc = r * r * b * b - c;
  if (disc <= 0.0) return vec2(0.0);
  float sq = sqrt(disc);
  float ta = max(0.0, -r * b - sq), tb = min(tEnd, -r * b + sq);
  return vec2(ta, max(ta, tb));
}
float shellLen(float r, float b, float h1, float h2, float tEnd) {
  vec2 o = sphSeg(r, b, h2, tEnd), i = sphSeg(r, b, h1, tEnd);
  return (o.y - o.x) - (i.y - i.x);
}
// cień płaskiej chmury (parasola / grzyba) nad punktem P powierzchni
float occShadow(vec3 P, vec3 n, float hP) {
  if (uOcc.z <= 0.0) return 0.0;
  float ns = max(dot(n, uSun), 0.03);
  vec3 Q = P + uSun * ((uOcc.x - hP) / ns);
  vec3 a = Q - uFxC * dot(Q, uFxC);
  float dd = length(a) * (1.0 + 0.25 * (vnoise(Q * 0.00004) - 0.5));
  return uOcc.z * (1.0 - smoothstep(uOcc.y * 0.8, uOcc.y, dd));
}
// oświetlenie punktu (normalna n) przez błysk
vec3 flashE(vec3 P, vec3 n) {
  vec3 Lv = uLP - P;
  float d2 = max(dot(Lv, Lv), 1e6);
  return uLI * (1e10 / d2) * max(dot(n, Lv * inversesqrt(d2)), 0.0);
}
#endif
// odcięcie ostrych linii na mapach przy patrzeniu stycznie (piksele z niebem i z ziemią obok siebie)
vec3 srgb2lin(vec3 c) { return c * c * (0.75 + 0.25 * c); }

void main() {
  vec3 d = normalize(uW2E * normalize(vDir));
  float r = RE + uH;
  vec3 o = uUp * r;
  float b = dot(uUp, d);
  // ziemia: t² + 2·r·b·t + c = 0, c = h(2R + h) – bez odejmowania dużych liczb
  float cG = uH * (2.0 * RE + uH);
  float discG = r * r * b * b - cG;
  bool hitG = b < 0.0 && discG > 0.0;
  float tG = hitG ? cG / (-r * b + sqrt(discG)) : 1e12;
  // granica atmosfery
  float cA = (uH - HA) * (2.0 * RE + uH + HA);
  float discA = r * r * b * b - cA;
  float t0 = 0.0, t1 = 0.0;
  bool inAtm = discA > 0.0;
  if (inAtm) {
    float sq = sqrt(discA);
    t1 = -r * b + sq;
    t0 = max(0.0, -r * b - sq);
    if (t1 < 0.0) inAtm = false;
  }
  if (hitG) t1 = tG;
  // warstwa chmur
  float cC = (uH - HC) * (2.0 * RE + uH + HC);
  float discC = r * r * b * b - cC;
  float tC = -1.0;
  if (discC > 0.0) {
    float sq = sqrt(discC);
    if (cC < 0.0) tC = -r * b + sq;                       // pod chmurami: patrzymy w górę na ich spód
    else if (b < 0.0) tC = cC / (-r * b + sq);            // nad chmurami
  }
  if (tC > t1 + 1.0 && hitG) tC = -1.0;

  // rozpraszanie wzdłuż promienia (gęściej przy oku)
  vec3 S = vec3(0.0), T = vec3(1.0), Sc = vec3(0.0), Tc = vec3(1.0);
  float mu = dot(d, uSun);
  float pR = 0.0596831 * (1.0 + mu * mu);
  const float g = 0.76;
  float pM = 0.1193662 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(max(1e-4, 1.0 + g * g - 2.0 * g * mu), 1.5));
  if (inAtm && t1 > t0) {
    const int N = EARTH_N;
    float prev = t0;
    for (int i = 0; i < N; i++) {
      float f = (float(i) + 1.0) / float(N);
      float t = t0 + (t1 - t0) * f * f;
      float ds = t - prev;
      float tm = 0.5 * (t + prev);
      prev = t;
      vec3 p = o + d * tm;
      float lp = length(p);
      float hs = max(0.0, lp - RE);
      float dR = exp(-hs / HR), dM = exp(-hs / HM);
      vec3 ext = (BR + BO) * dR + BME * dM;
      vec3 Ts = sunTrans(hs, dot(p, uSun) / lp);
      vec3 Tseg = exp(-ext * ds);
      vec3 sc = (BR * dR * pR + BMS * dM * pM) * Ts;
      S += T * sc * (1.0 - Tseg) / max(ext, vec3(1e-12));
      T *= Tseg;
      if (tC > 0.0 && t <= tC) { Sc = S; Tc = T; }
    }
  }
  S *= SUNI;

  vec3 L;
  float depthT = -1.0;
  if (hitG) {
    vec3 P = o + d * tG;
    vec3 n = normalize(P);
    float lat = asin(clamp(n.z, -1.0, 1.0)), lon = atan(n.y, n.x);
    vec2 uv = vec2(lon / (2.0 * PI) + 0.5, lat / PI + 0.5);
    vec3 day = srgb2lin(texLL(uDay, uv).rgb);
    vec4 aux = texLL(uAux, uv);
    // dokładniejszy wycinek mapy (płynne przejście na brzegach)
    vec2 ruv = vec2((lon - uRegRect.x) / (uRegRect.z - uRegRect.x), (lat - uRegRect.y) / (uRegRect.w - uRegRect.y));
    vec2 ed = min(ruv, 1.0 - ruv);
    float rw = smoothstep(0.0, 0.03, min(ed.x, ed.y));
    if (rw > 0.0) day = mix(day, srgb2lin(textureGrad(uReg, ruv, dFdx(ruv), dFdy(ruv)).rgb), rw);
    float water = 1.0 - aux.b;
    // drobne szczegóły, gdy jesteśmy nisko (mapa ma ok. 2 km na piksel)
    if (uH < 60e3) {
      float dn = vnoise(P * 0.004) * 0.6 + vnoise(P * 0.0013) * 0.4;
      day *= mix(1.0, 0.8 + 0.4 * dn, (1.0 - water) * (1.0 - smoothstep(20e3, 60e3, uH)));
    }
    float ns = dot(n, uSun);
    vec3 Tg = sunTrans(0.0, ns);
    vec3 E = SUNI * Tg * max(ns, 0.0);
    vec3 sky = SUNI * vec3(0.05, 0.08, 0.14) * smoothstep(-0.15, 0.4, ns);
    #ifdef EARTH_FX
    float fxA = acos(clamp(dot(n, uFxC), -1.0, 1.0));
    float shd = occShadow(P, n, 0.0);
    E *= 1.0 - shd; sky *= 1.0 - 0.6 * shd;
    vec3 emis = vec3(0.0);
    if (uScar.y > 0.0 && fxA < max(uScar.x, uScar.z) * 1.4) {
      float nz = vnoise(n * 900.0) * 0.6 + vnoise(n * 2700.0) * 0.4;
      float k = 1.0 - smoothstep(uScar.x * (0.7 + 0.25 * nz), uScar.x * (0.9 + 0.35 * nz), fxA);
      day = mix(day, day * uScarCol, k * uScar.y);
      float gk = 1.0 - smoothstep(uScar.z * (0.65 + 0.3 * nz), uScar.z * (0.85 + 0.4 * nz), fxA);
      float spots = smoothstep(0.62, 0.9, vnoise(n * 6000.0 + 3.1)) * (0.6 + 0.4 * sin(uTime * 7.0 + nz * 40.0));
      emis += vec3(1.0, 0.36, 0.07) * uScar.w * gk * (0.12 + spots);
    }
    if (uCrater.x > 0.0 && fxA < uCrater.x * 1.6) {
      float q = fxA / uCrater.x;
      float rim = exp(-pow((q - 1.0) / 0.08, 2.0)), ring2 = exp(-pow((q - 0.55) / 0.06, 2.0));
      day = mix(day, vec3(0.05, 0.04, 0.035), (1.0 - smoothstep(0.95, 1.1, q)) * 0.85);
      day += vec3(0.25, 0.2, 0.16) * (rim + 0.6 * ring2);
      float melt = (1.0 - smoothstep(0.3, 0.9, q)) * (0.5 + 0.5 * vnoise(n * 3000.0));
      emis += vec3(1.0, 0.3, 0.05) * uCrater.y * melt;
    }
    #endif
    vec3 col = day * (E + sky) / PI;
    // odblask Słońca na wodzie
    vec3 hv = normalize(uSun - d);
    float fres = 0.02 + 0.98 * pow(1.0 - max(dot(-d, n), 0.0), 5.0);
    col += water * Tg * SUNI * (pow(max(dot(n, hv), 0.0), 900.0) * 6.0 + pow(max(dot(n, hv), 0.0), 60.0) * 0.12) * fres * step(0.0, ns) * 4.0;
    col += water * fres * sky * 0.3;
    #ifdef EARTH_FX
    col += day * flashE(P, n) / PI + water * 0.05 * flashE(P, n);
    if (uWave.z > 0.0) {
      float wk = exp(-pow((fxA - uWave.x) / uWave.y, 2.0)) * water * uWave.z;
      col = mix(col, vec3(0.75) * (E + sky + flashE(P, n)) / PI, clamp(wk, 0.0, 1.0));
    }
    col += emis;
    #endif
    // światła miast nocą
    float dark = 1.0 - smoothstep(-0.12, 0.06, ns);
    vec3 night = vec3(1.0, 0.72, 0.4) * pow(aux.r, 2.2) * 0.9 * uNight;
    // chmury na mapie (gdy warstwa chmur jest w ogóle trafiona, rysujemy je osobno niżej)
    float cl = aux.g;
    float clearK = smoothstep(uClear.w, uClear.w * 2.5, acos(clamp(dot(n, uClear.xyz), -1.0, 1.0)));
    cl *= clearK;
    col += night * dark * (1.0 - cl);
    L = col * T + S;
    depthT = tG;
  } else {
    L = S;
    // Słońce (tarcza) i gwiazdy
    float disk = smoothstep(0.99998, 0.999992, mu);
    L += disk * T * 2000.0;
    float lum = dot(S, vec3(0.3, 0.5, 0.2));
    vec3 q = d * 420.0;
    vec3 cell = floor(q);
    float hs = hash13(cell);
    if (hs > 0.9962) {
      vec3 c = cell + 0.5 + 0.35 * (vec3(hash13(cell + 7.1), hash13(cell + 3.3), hash13(cell + 5.7)) - 0.5);
      float k = smoothstep(0.55, 0.0, length(q - c)) * (0.25 + 3.0 * pow(hash13(cell + 1.9), 6.0));
      vec3 tint = mix(vec3(1.0, 0.85, 0.7), vec3(0.75, 0.85, 1.0), hash13(cell + 9.2));
      L += tint * k * uStars * exp(-lum * 40.0) * T;
    }
  }

  // warstwa chmur (trafiona przed ziemią albo w górę z dołu)
  if (tC > 0.0) {
    vec3 P = o + d * tC;
    vec3 n = normalize(P);
    float lat = asin(clamp(n.z, -1.0, 1.0)), lon = atan(n.y, n.x);
    vec2 uv = vec2(lon / (2.0 * PI) + 0.5, lat / PI + 0.5);
    float cl = texLL(uAux, uv).g;
    float clearK = smoothstep(uClear.w, uClear.w * 2.5, acos(clamp(dot(n, uClear.xyz), -1.0, 1.0)));
    float det = uH < 80e3 ? vnoise(P * 0.0009) * 0.65 + vnoise(P * 0.0031) * 0.35 : 0.5;
    float a = clamp((cl * clearK - 0.12 + (det - 0.5) * 0.5 * (1.0 - smoothstep(30e3, 80e3, uH))) * 1.6, 0.0, 1.0) * uCloudK;
    float ns = dot(n, uSun);
    vec3 Tg = sunTrans(HC, ns);
    float below = cC < 0.0 ? 1.0 : 0.0;
    vec3 E = SUNI * Tg * mix(max(ns, 0.0) * 0.8 + 0.2 * smoothstep(-0.1, 0.2, ns), 0.35 * smoothstep(-0.1, 0.3, ns), below);
    #ifdef EARTH_FX
    E *= 1.0 - occShadow(P, n, HC);
    E += flashE(P, n);
    if (uRing.z > 0.0) {
      float fa = acos(clamp(dot(n, uFxC), -1.0, 1.0));
      float x = (fa - uRing.x) / uRing.y;
      float band = exp(-x * x) * (0.55 + 0.45 * vnoise(P * 0.0004));
      a = clamp(max(a * (1.0 - 0.6 * uRing.z * smoothstep(0.5, -2.0, x)), band * uRing.z), 0.0, 1.0);
    }
    #endif
    vec3 cc = vec3(0.92) * (E + SUNI * vec3(0.05, 0.07, 0.1) * smoothstep(-0.15, 0.3, ns)) / PI;
    vec3 Lc = cc * Tc + Sc * SUNI;
    L = mix(L, Lc, a);
    if (a > 0.5 && (!hitG || tC < tG)) depthT = tC;
  }

  #ifdef EARTH_FX
  {
    float tEnd = hitG ? tG : 1e9;
    // poświata nocnego nieba: cienka warstwa ok. 95 km, wyraźna tylko przy brzegu (długa droga w warstwie)
    if (uAirglow > 0.0) L += vec3(0.32, 1.0, 0.42) * uAirglow * 1e-6 * shellLen(r, b, 90e3, 101e3, tEnd) * T;
    // żarzące się niebo: skała wyrzucona przy uderzeniu wraca do atmosfery i rozgrzewa ją (50–90 km)
    if (uSkyFx.y > 0.0) {
      vec2 sg = sphSeg(r, b, 90e3, tEnd);
      float tm = clamp(-r * b, sg.x, sg.y);
      vec3 pm = normalize(o + d * tm);
      float an = acos(clamp(dot(pm, uFxC), -1.0, 1.0));
      float k = smoothstep(uSkyFx.x + 0.03, uSkyFx.x - 0.03, an) * exp(-max(0.0, uSkyFx.x - an) / uSkyFx.z);
      k *= 0.35 + 0.65 * vnoise(pm * 40.0 + uTime * 0.01) + 0.4 * vnoise(pm * 160.0);   // nierównomiernie – smugi i plamy
      L += vec3(1.0, 0.38, 0.1) * uSkyFx.y * 1e-6 * k * shellLen(r, b, 50e3, 90e3, tEnd);
    }
    // błysk rozprasza się w powietrzu – jasna mgiełka wokół kuli ognistej
    if (dot(uLI, vec3(1.0)) > 0.0) {
      vec3 Lo = uLP - o;
      float tc = dot(Lo, d), hh = max(length(cross(Lo, d)), 300.0);
      float tb = hitG ? tG : (inAtm ? t1 : 0.0);
      float ang = atan((tb - tc) / hh) - atan((t0 - tc) / hh);
      float hl = max(0.0, length(uLP) - RE);
      vec3 sig = BR * exp(-hl / HR) + BMS * exp(-hl / HM) * 3.0;
      L += sig * uLI * 1e10 * max(ang, 0.0) / (hh * 4.0 * PI);
    }
    // podgląd fali ciśnienia (nie jest widoczna gołym okiem – barwny pierścień do wyjaśnienia)
    if (uRing.w > 0.0 && hitG) {
      vec3 P = normalize(o + d * tG);
      float fa = acos(clamp(dot(P, uFxC), -1.0, 1.0));
      float x = (fa - uRing.x) / uRing.y;
      L += vec3(1.0, 0.25, 0.55) * uRing.w * (exp(-x * x) + 0.35 * exp(-pow((fa - uRing.x * 0.55) / uRing.y, 2.0)) * step(0.0, uRing.x - fa));
    }
  }
  #endif
  vec3 c = 1.0 - exp(-L * uExposure);
  gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
  // głębia: obiekty za horyzontem / pod chmurami są zasłonięte
  #if defined( USE_LOGDEPTHBUF ) && defined( EARTH_DEPTH )
    if (depthT > uNoDepthNear) {
      vec3 hw = cameraPosition + normalize(vDir) * depthT;
      float w = -(viewMatrix * vec4(hw, 1.0)).z;
      gl_FragDepth = log2(1.0 + w) * logDepthBufFC * 0.5;
    } else gl_FragDepth = 1.0;
  #endif
}`;

// uNoDepthNear: bliżej niż tyle metrów Ziemia nie zapisuje głębi (tam leży dokładniejszy teren z siatki)
// Ziemia: siatka-kula wokół oka, rysowana jako pierwsza. Zwraca obiekt z metodą update().
export function createEarth({ path = 'textures/earth/', region = null, clear = null, fx = false } = {}) {
  const loader = new THREE.TextureLoader();
  const blank = new THREE.DataTexture(new Uint8Array([40, 60, 110, 255]), 1, 1); blank.needsUpdate = true;
  const blankAux = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blankAux.needsUpdate = true;
  const U = {
    uW2E: { value: new THREE.Matrix3() }, uUp: { value: new THREE.Vector3(0, 0, 1) }, uH: { value: 0 },
    uSun: { value: new THREE.Vector3(1, 0, 0) },
    uDay: { value: blank }, uAux: { value: blankAux }, uReg: { value: blank },
    uRegRect: { value: new THREE.Vector4(10, 10, 11, 11) },
    uClear: { value: new THREE.Vector4(0, 0, 1, 0) },
    uExposure: { value: 1.6 }, uStars: { value: 1 }, uCloudK: { value: 1 }, uNight: { value: 1 }, uTime: { value: 0 }, uNoDepthNear: { value: 0 },
  };
  if (fx) Object.assign(U, {
    uFxC: { value: new THREE.Vector3(1, 0, 0) }, uLP: { value: new THREE.Vector3() }, uLI: { value: new THREE.Vector3() },
    uScar: { value: new THREE.Vector4() }, uScarCol: { value: new THREE.Vector3(1, 1, 1) }, uRing: { value: new THREE.Vector4(0, 1, 0, 0) },
    uWave: { value: new THREE.Vector4(0, 1, 0, 0) }, uOcc: { value: new THREE.Vector4() }, uSkyFx: { value: new THREE.Vector4(0, 0, 1, 0) },
    uCrater: { value: new THREE.Vector4() }, uAirglow: { value: 0 },
  });
  const textures = [];
  let disposed = false;
  const load = (file, key, opts = {}) => loader.load(path + file, tex => {
    if (disposed || (opts.cur && opts.cur !== regionFile)) { tex.dispose(); return; }   // w międzyczasie zmieniono wycinek / zamknięto tryb
    tex.anisotropy = 4;
    tex.wrapS = opts.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    textures.push(tex);
    if (opts.cur && U[key].value !== blank) { const old = U[key].value; textures.splice(textures.indexOf(old), 1); old.dispose(); }
    U[key].value = tex;
  }, undefined, () => console.info(`[ziemia] brak pliku ${path}${file}`));
  let regionFile = null;
  function setRegion(rg) {
    if (!rg || rg.file === regionFile) return;
    regionFile = rg.file;
    load(rg.file, 'uReg', { cur: rg.file });
    U.uRegRect.value.set(rg.lon0 * DEG, rg.lat0 * DEG, rg.lon1 * DEG, rg.lat1 * DEG);
  }
  load('earth_day_4k.jpg', 'uDay', { repeat: true });
  load('earth_aux_4k.jpg', 'uAux', { repeat: true });
  setRegion(region);
  if (clear) { const [x, y, z] = ecef(clear.lat, clear.lon); U.uClear.value.set(x / R_EARTH, y / R_EARTH, z / R_EARTH, clear.radiusKm * 1000 / R_EARTH); }
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: true, depthTest: true, defines: Object.assign({ EARTH_DEPTH: 1, EARTH_N: 10 }, fx ? { EARTH_FX: 1 } : {}) });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(50000, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  mesh.name = 'earth';
  const _m = new THREE.Matrix3();
  return {
    mesh, uniforms: U, setRegion,
    // camEcef – położenie oka w układzie Ziemi [m] (liczby JS – podwójna precyzja), w2e – Matrix3: kierunek w scenie -> ECEF
    update(camWorld, camEcef, w2e, sun) {
      mesh.position.copy(camWorld);
      const len = Math.hypot(camEcef[0], camEcef[1], camEcef[2]);
      U.uH.value = len - R_EARTH;
      U.uUp.value.set(camEcef[0] / len, camEcef[1] / len, camEcef[2] / len);
      U.uW2E.value.copy(w2e);
      if (sun) U.uSun.value.set(sun[0], sun[1], sun[2]).normalize();
    },
    // depth = false: Ziemia nie zapisuje głębi (np. z wnętrza kabiny – wtedy ściany rysowane wcześniej
    // zasłaniają ją już przed liczeniem pikseli, co oszczędza dużo pracy karty graficznej)
    setDepth(on) {
      if (!!mat.defines.EARTH_DEPTH === on) return;
      if (on) mat.defines.EARTH_DEPTH = 1; else delete mat.defines.EARTH_DEPTH;
      mat.depthWrite = on;
      mat.needsUpdate = true;
    },
    // liczba próbek rozpraszania na piksel (mniej = szybciej, przy słabszym sprzęcie)
    setQuality(n) { if (mat.defines.EARTH_N !== n) { mat.defines.EARTH_N = n; mat.needsUpdate = true; } },
    dispose() {
      disposed = true;
      for (const t of textures) t.dispose();
      blank.dispose(); blankAux.dispose();
      mesh.geometry.dispose(); mat.dispose();
    },
  };
}

// To samo przepuszczanie światła słonecznego co w shaderze (do oświetlenia rakiety, terenu przy wyrzutni itp.)
function chapJS(X, h, c) {
  const s = Math.sqrt(X + h);
  if (c >= 0) return s / (s * c + 1) * Math.exp(-h);
  const x0 = Math.sqrt(Math.max(0, 1 - c * c)) * (X + h);
  return 2 * Math.sqrt(x0) * Math.exp(Math.min(X - x0, 60)) - s / (1 - s * c) * Math.exp(-h);
}
export function sunTransmittance(h, mu) {
  const BR = [5.802e-6, 13.558e-6, 33.1e-6], BO = [0.65e-6, 1.881e-6, 0.085e-6];
  const cr = chapJS(R_EARTH / 8000, h / 8000, mu), cm = chapJS(R_EARTH / 1200, h / 1200, mu);
  return [0, 1, 2].map(i => Math.exp(-(BR[i] + BO[i] * 0.6) * 8000 * cr - 4.44e-6 * 1200 * cm));
}
export const SUN_I = 22.0;
