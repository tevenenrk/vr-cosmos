// Ziemia z bliska – wspólna dla trybów „rakietowych” (start, orbita, lądowanie).
// Ziemia nie jest siatką trójkątów: dla każdego piksela liczymy promień od oka do kuli (analitycznie),
// a potem światło rozproszone w atmosferze (Rayleigh = błękit nieba, Mie = mgiełka i poświata wokół Słońca).
// Dzięki temu ta sama Ziemia wygląda dobrze z wyrzutni (niebo nad głową) i z orbity (cienki niebieski brzeg).
// Powierzchnia: mapa świata 8192 px (jasność; kolor 2048 px), a w rejonach pokazów wycinki 4096 px (do ok. 270 m/piksel).
// Chmury: prawdziwe, z satelitów pogodowych NOAA (20 IV 2023); mają grubość, rzucają cień i są cieniowane od strony Słońca.
import * as THREE from 'three';

export const R_EARTH = 6371000;
const DEG = Math.PI / 180, clampK = x => Math.min(1, Math.max(0, x));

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

// wspólna „klisza” (naświetlenie -> kolor na ekranie): lekko mocniejszy kontrast, jak na zdjęciach z orbity
export const FILM = /* glsl */`vec3 film(vec3 x) { vec3 c = pow(1.0 - exp(-max(x, 0.0)), vec3(1.0 / 2.2)); return mix(c, c * c * (3.0 - 2.0 * c), 0.35); }`;

// wycinki dokładniejszych map (kolor + chmury w kanale alfa); clouds: false = bezchmurnie (syberyjski wyż), z łagodnym przejściem do reszty świata
export const REGIONS = {
  atlantic: { file: 'earth_atlantic.webp', lon0: -98, lon1: -8, lat0: 5, lat1: 50 },
  florida: { file: 'earth_florida.webp', lon0: -88, lon1: -72, lat0: 24, lat1: 32 },
  yucatan: { file: 'earth_yucatan.webp', lon0: -98, lon1: -82, lat0: 17, lat1: 25 },
  europa: { file: 'earth_europa.webp', lon0: -12, lon1: 36, lat0: 40, lat1: 62 },
  pomorze: { file: 'earth_pomorze.webp', lon0: 12.6, lon1: 18.6, lat0: 52.6, lat1: 55.8 },
  siberia: { file: 'earth_siberia.webp', lon0: 66, lon1: 114, lat0: 46, lat1: 66, clouds: false },
  tonga: { file: 'earth_tonga.webp', lon0: -180, lon1: -160, lat0: -32, lat1: -10 },
  // wycinki wzdłuż toru rakiety startującej na zachód (Tryb 13)
  karaiby: { file: 'earth_karaiby.webp', lon0: -92, lon1: -58, lat0: -20, lat1: 28 },
  pacyfik: { file: 'earth_pacyfik.webp', lon0: -135, lon1: -80, lat0: -42, lat1: 2 },
  pacyfikpd: { file: 'earth_pacyfikpd.webp', lon0: -185, lon1: -118, lat0: -60, lat1: -34 },
  nowazelandia: { file: 'earth_nowazelandia.webp', lon0: 142, lon1: 190, lat0: -60, lat1: -34 },
  australia: { file: 'earth_australia.webp', lon0: 112, lon1: 156, lat0: -45, lat1: -17 },
  indyjski: { file: 'earth_indyjski.webp', lon0: 76, lon1: 120, lat0: -34, lat1: 8 },
  indie: { file: 'earth_indie.webp', lon0: 56, lon1: 94, lat0: 2, lat1: 34 },
  iran: { file: 'earth_iran.webp', lon0: 28, lon1: 72, lat0: 22, lat1: 58 },
  tongaisl: { file: 'earth_tongaisl.webp', lon0: -180, lon1: -170, lat0: -23, lat1: -18 },
};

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
#ifdef EARTH_SCALED
// Ziemia pomniejszona (Podróż): każde oko patrzy z trochę innego miejsca, więc planeta jest bryłą, a nie obrazkiem w dali
uniform vec3 uUp0, uEyeC; uniform float uH0, uK;      // oko „środkowe” (układ Ziemi), jego miejsce w scenie, ile metrów sceny ma 1 m Ziemi
vec3 uUp; float uH;
#else
uniform vec3 uUp;           // kierunek od środka Ziemi do oka (ECEF)
uniform float uH;           // wysokość oka nad poziomem morza [m]
#endif
uniform vec3 uSun;          // kierunek na Słońce (ECEF)
uniform sampler2D uDay, uAux, uReg, uFine, uLum, uCloud, uDet, uLut;
uniform vec4 uSlot;                    // wycinki: siła pokazania (duży, mały) i wielkość szczegółu chmur [m]
uniform vec2 uTexW;                    // szerokość wycinków [piksele]
uniform vec4 uRegRect, uFineRect;      // wycinki dokładniejszych map: dł0, szer0, dł1, szer1 [rad]
uniform vec4 uHas;          // czy wczytane: jasność 8k, chmury 8k; szerokość przejścia chmur z wycinka na mapę świata [m]: duży, mały (0 = nie wczytany)
uniform vec4 uClear;        // rejon bez chmur (pogoda startowa): kierunek xyz, promień kątowy [rad]
uniform float uClearK;       // 0 – nad tym rejonem nie ma chmur z mapy, 1 – są (przejście bez przesuwania się krawędzi)
uniform float uExposure, uStars, uCloudK, uNight, uTime, uNoDepthNear, uNoDepthFar, uGlow, uClock;
#ifdef EARTH_FX
// efekty scenariuszy z orbity (wybuch, wulkan, uderzenie planetoidy, zorza)
uniform vec3 uFxC;          // środek zdarzenia (kierunek ECEF)
uniform vec3 uLP, uLI;      // punktowe źródło światła: położenie ECEF [m], natężenie w odległości 100 km (w jednostkach SUNI)
uniform vec4 uScar;         // teren: promień kątowy zmiany, siła, promień żaru, jasność żaru
uniform vec3 uScarCol;      // mnożnik koloru terenu (popiół, spalenizna, wyrzucona skała)
uniform vec4 uRing;         // fala uderzeniowa: promień kątowy, szerokość, siła w chmurach, podgląd ciśnienia
uniform vec4 uWave;         // fala na wodzie (tsunami): promień kątowy, szerokość, siła
uniform vec4 uOccC;         // kula rzucająca cień (spadający Księżyc): środek względem środka Ziemi [m], promień
uniform vec4 uOcc;          // cień płaskiej chmury nad zdarzeniem: wysokość [m], promień [m], krycie
uniform vec4 uSkyFx;        // żarzące się niebo (powrót wyrzuconej skały): czoło [rad], jasność, szerokość zaniku [rad], gęstość pyłu
uniform vec4 uCrater;       // krater: promień kątowy, jasność stopionej skały
#endif
varying vec3 vDir;
#ifdef EARTH_ECL
// zaćmienie Słońca: położenie Księżyca (ECEF [m]); promienie tarcz [rad], jasność korony, siła blasku
uniform vec3 uMoonP; uniform vec4 uEcl;
// jaka część tarczy Słońca świeci w punkcie P (dwa nachodzące na siebie koła)
float ecl(vec3 P) {
  float sep = length(cross(normalize(uMoonP - P), uSun)), u = clamp((sep - (uEcl.y - uEcl.x)) / (2.0 * uEcl.x), 0.0, 1.0);
  return dot(uMoonP - P, uSun) < 0.0 ? 1.0 : 1.0 - 0.63661977 * (acos(u) - u * sqrt(1.0 - u * u));
}
#endif

const float RE = 6371e3;
const float HA = 100e3;                     // górna granica atmosfery
const float HC = 5500.0;                    // warstwa chmur
const float HR = 8000.0, HM = 1200.0;       // wysokości skali: cząsteczki powietrza / aerozole
const vec3 BR = vec3(5.802e-6, 13.558e-6, 33.1e-6);
const float BMS = 3.996e-6, BME = 4.44e-6;
const vec3 BO = vec3(0.65e-6, 1.881e-6, 0.085e-6);   // ozon (pochłania żółć – głębszy błękit, purpura o zmierzchu)
const float SUNI = 22.0;

// światło Słońca po przejściu przez atmosferę do wysokości h, mu = cos kąta od pionu (gotowa tabela, liczona raz w JS)
vec3 sunTrans(float h, float mu) {
  return textureLod(uLut, vec2(sqrt(clamp((mu + 0.2) / 1.2, 0.0, 1.0)) * (255.0 / 256.0) + 0.5 / 256.0, sqrt(clamp(h / HA, 0.0, 1.0)) * (63.0 / 64.0) + 0.5 / 64.0), 0.0).rgb;
}
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// Gdzie na mapie jest piksel i jak duży kawałek mapy zajmuje (liczone z geometrii – bez szwów i bez migotania na brzegach).
struct Spot { vec2 ll, gx, gy; float px; };       // dł./szer. [rad], pochodne w dwóch kierunkach ekranu, wielkość piksela na ziemi [m]
Spot spotAt(vec3 n, vec3 d, float t, float pa) {
  float ct = max(-dot(d, n), 0.03), cl = max(sqrt(n.x * n.x + n.y * n.y), 1e-3);
  vec3 E = vec3(-n.y, n.x, 0.0) / cl, N = cross(n, E);
  vec3 v = d + n * ct; float lv = length(v); v = lv > 1e-3 ? v / lv : E;
  float f = t * pa / RE;
  vec2 va = vec2(dot(v, E) / cl, dot(v, N));
  vec3 w = cross(n, v); vec2 vb = vec2(dot(w, E) / cl, dot(w, N));
  Spot s; s.ll = vec2(atan(n.y, n.x), asin(clamp(n.z, -1.0, 1.0)));
  s.gx = va * f / ct; s.gy = vb * f; s.px = t * pa / sqrt(ct);
  return s;
}
const vec2 LL2UV = vec2(0.15915494, 0.31830989);
float rectW(vec4 rc, vec2 ll, float edge, out vec2 uv) {
  float dx = ll.x - rc.x; dx -= 6.283185307 * floor(dx / 6.283185307);                    // wycinek może przechodzić przez 180° długości
  uv = vec2(dx, ll.y - rc.y) / (rc.zw - rc.xy);
  vec2 e = min(uv, 1.0 - uv) * (rc.zw - rc.xy) * RE;
  return smoothstep(0.0, edge, min(e.x, e.y));
}
vec3 srgb2lin(vec3 c) { return c * c * (0.75 + 0.25 * c); }
vec3 groundMap(Spot s) {
  vec2 uv; vec3 c = vec3(0.0); float left = 1.0;
  float w = uSlot.y * rectW(uFineRect, s.ll, 9e4, uv);
  if (w > 0.0) { vec2 k = 1.0 / (uFineRect.zw - uFineRect.xy); c = srgb2lin(textureGrad(uFine, uv, s.gx * k, s.gy * k).rgb) * w; left = 1.0 - w; }
  if (left > 0.0) {
    w = uSlot.x * rectW(uRegRect, s.ll, 9e4, uv);
    if (w > 0.0) { vec2 k = 1.0 / (uRegRect.zw - uRegRect.xy); c += srgb2lin(textureGrad(uReg, uv, s.gx * k, s.gy * k).rgb) * w * left; left *= 1.0 - w; }
    if (left > 0.0) {
      uv = s.ll * LL2UV + 0.5;
      vec3 g = textureGrad(uDay, uv, s.gx * LL2UV, s.gy * LL2UV).rgb;
      if (uHas.x > 0.0) {                       // kolor z małej mapy, szczegóły (jasność) z dużej
        float y = textureGrad(uLum, uv, s.gx * LL2UV, s.gy * LL2UV).r, yc = dot(g, vec3(0.299, 0.587, 0.114));
        g = clamp(g * ((y + 0.01) / (yc + 0.01)), 0.0, 1.0);
      }
      c += srgb2lin(g) * left;
    }
  }
  return c;
}
float gTexel;                                    // rozdzielczość ostatnio czytanej mapy chmur [m]
float cloudMap(Spot s) {
  vec2 uv; float a = 0.0, left = 1.0, w = 0.0; gTexel = 4900.0;
  if (uHas.w > 0.0) {
    w = uSlot.y * rectW(uFineRect, s.ll, uHas.w, uv);
    if (w > 0.0) { vec2 k = 1.0 / (uFineRect.zw - uFineRect.xy); a = textureGrad(uFine, uv, s.gx * k, s.gy * k).a * w; left = 1.0 - w; gTexel = mix(gTexel, uSlot.w, w); }
  }
  if (left > 0.0 && uHas.z > 0.0) {
    w = uSlot.x * rectW(uRegRect, s.ll, uHas.z, uv);
    if (w > 0.0) { vec2 k = 1.0 / (uRegRect.zw - uRegRect.xy); a += textureGrad(uReg, uv, s.gx * k, s.gy * k).a * w * left; gTexel = mix(gTexel, uSlot.z, w * left); left *= 1.0 - w; }
  }
  if (left > 0.0) {
    uv = s.ll * LL2UV + 0.5;
    a += left * (uHas.y > 0.0 ? textureGrad(uCloud, uv, s.gx * LL2UV, s.gy * LL2UV).r : textureGrad(uAux, uv, s.gx * LL2UV, s.gy * LL2UV).g);
  }
  return a;
}
// drobne szczegóły (kłęby, faktura lądu, zmarszczki na wodzie) z małej powtarzanej tekstury, rzutowanej z trzech stron
vec4 detail(vec3 P, vec3 n, float size, float px) {
  vec3 w = pow(abs(n), vec3(10.0)); w /= w.x + w.y + w.z;
  float lod = log2(px * 512.0 / size);
  vec4 c = vec4(0.0);
  if (w.x > 0.02) c += w.x * textureLod(uDet, P.yz / size, lod);
  if (w.y > 0.02) c += w.y * textureLod(uDet, P.zx / size + 0.37, lod);
  if (w.z > 0.02) c += w.z * textureLod(uDet, P.xy / size + 0.71, lod);
  return c;
}
// to samo szybciej (bez filtrowania kierunkowego) – do wielu próbek przy liczeniu wysokości i cieni; m = wielkość próbki na ziemi [m]
float cloudFast(vec2 ll, float m) {
  vec2 uv; float a = 0.0, left = 1.0, w = 0.0;
  if (uHas.w > 0.0) {
    w = uSlot.y * rectW(uFineRect, ll, uHas.w, uv);
    if (w > 0.0) { a = textureLod(uFine, uv, log2(m * uTexW.y / ((uFineRect.z - uFineRect.x) * RE))).a * w; left = 1.0 - w; }
  }
  if (left > 0.0 && uHas.z > 0.0) {
    w = uSlot.x * rectW(uRegRect, ll, uHas.z, uv);
    if (w > 0.0) { a += textureLod(uReg, uv, log2(m * uTexW.x / ((uRegRect.z - uRegRect.x) * RE))).a * w * left; left *= 1.0 - w; }
  }
  if (left > 0.0) {
    uv = ll * LL2UV + 0.5;
    a += left * (uHas.y > 0.0 ? textureLod(uCloud, uv, log2(m / 4887.0)).r : textureLod(uAux, uv, log2(m / 9774.0)).g);
  }
  return a;
}
// wysokość wierzchołka chmury [m]: cienkie obłoki nisko, grube chmury burzowe do ok. 13 km
float cloudTop(float a) { return 1300.0 + 11500.0 * a * (0.25 + 0.75 * a); }
// ile Słońca zasłaniają chmury po drodze: start na wysokości h0, kilka próbek w stronę Słońca (s0 – przesunięcie na mapie na 1 m)
float cloudShade(Spot s, vec2 s0, float h0, float tn, float ck) {
  float sh = 0.0, m = max(gTexel * 0.6, s.px);
  for (int i = 0; i < (EARTH_N > 7 ? 3 : EARTH_N > 6 ? 2 : 1); i++) {
    float x = max((i == 0 ? (EARTH_N > 6 ? 0.13 : 0.3) : i == 1 ? 0.38 : 0.8) * (12500.0 - h0) / tn, m * float(i + 1));
    float a = cloudFast(s.ll + s0 * x, m) * ck;
    sh = max(sh, smoothstep(-300.0, 2200.0, cloudTop(a) - h0 - x * tn) * smoothstep(0.05, 0.4, a));
  }
  return sh;
}
// średnie zachmurzenie okolicy (ok. 25 km): zero = można pominąć całe liczenie chmur
float cloudNear(vec3 n) { return cloudFast(vec2(atan(n.y, n.x), asin(clamp(n.z, -1.0, 1.0))), 25e3); }
float clearSky(vec3 n) { return max(uClearK, smoothstep(uClear.w, uClear.w * 2.5, acos(clamp(dot(n, uClear.xyz), -1.0, 1.0)))); }
// długość drogi promienia w cienkiej warstwie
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
${FILM}
#ifdef EARTH_FX
// cień płaskiej chmury (parasola / grzyba) nad punktem P powierzchni
float occShadow(vec3 P, vec3 n, float hP) {
  if (uOccC.w > 0.0) { vec3 D = uOccC.xyz - P; float al = dot(D, uSun), pr = length(D - uSun * al), pen = 0.0047 * abs(al) + 2e4; return al < 0.0 ? 0.0 : 0.985 * (1.0 - smoothstep(uOccC.w - pen, uOccC.w + pen, pr)); }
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

void main() {
  #ifdef EARTH_SCALED
  { vec3 of = uW2E * (cameraPosition - uEyeC) / uK; float v = dot(of, uUp0), rr = 6371e3 + uH0; vec3 tg = of - uUp0 * v; uH = max(uH0 + v + 0.5 * dot(tg, tg) / rr, 0.5); uUp = normalize(uUp0 + tg / (rr + v)); }
  #endif
  vec3 d = normalize(uW2E * normalize(vDir));
  float r = RE + uH;
  vec3 o = uUp * r;
  float pa = 0.5 * (length(dFdx(d)) + length(dFdy(d)));       // wielkość kątowa piksela [rad]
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
      float ms = smoothstep(-0.18, 0.35, dot(p, uSun) / lp);
      #ifdef EARTH_ECL
      float ek = ecl(p); Ts *= ek; ms *= mix(ek, 1.0, 0.0012);
      #endif
      vec3 sc = (BR * dR * pR + BMS * dM * pM) * Ts + (BR * dR + BMS * dM) * vec3(0.013, 0.017, 0.024) * ms;   // + światło rozproszone wiele razy
      S += T * sc * (1.0 - Tseg) / max(ext, vec3(1e-12));
      T *= Tseg;
      if (tC > 0.0 && t <= tC) { Sc = S; Tc = T; }
    }
  }
  S *= SUNI;

  vec3 L = S;
  float depthT = -1.0, cloudA = 0.0;
  vec3 cloudL = vec3(0.0);
  // warstwa chmur (trafiona przed ziemią albo w górę z dołu); liczona pierwsza – pod grubą chmurą ziemi nie trzeba rysować
  float near = 1.0;
  if (tC > 0.0 && uH > 3e4) near = cloudNear(normalize(o + d * tC));
  #ifdef EARTH_FX
  if (uRing.z > 0.0) near = 1.0;
  #endif
  if (tC > 0.0 && near > 0.006) {
    vec3 P = o + d * tC;
    vec3 n = normalize(P);
    Spot sp = spotAt(n, d, tC, pa);
    float ct = max(abs(dot(d, n)), 0.05), cw = max(sqrt(n.x * n.x + n.y * n.y), 1e-3), ns = dot(n, uSun);
    vec3 E1 = vec3(-n.y, n.x, 0.0) / cw, N1 = cross(n, E1);
    float a0 = cloudMap(sp), hc = HC, av = a0;
    float relief = cC > 0.0 ? smoothstep(45e3, 150e3, uH) * smoothstep(9e3, 4e3, sp.px) * smoothstep(0.985, 0.94, ct) : 0.0;   // z bliska mapa jest za mało dokładna na bryły (wychodziły schodkowe wieże)
    // chmury mają prawdziwą wysokość: promień schodzi od 12,8 km w dół, aż trafi w wierzchołek albo w bok chmury
    if (EARTH_N > 5 && relief > 0.0 && ct < 0.985) {
      vec2 dl = vec2(dot(d, E1) / cw, dot(d, N1)) / max(ct, 0.14) / RE * relief;
      float sl = sqrt(1.0 - ct * ct) / max(ct, 0.14);
      int N = int(clamp(11500.0 * sl / max(sp.px * 2.0, gTexel * 0.55) + 1.0, 2.0, EARTH_N > 7 ? 7.0 : EARTH_N > 6 ? 4.0 : 3.0));
      float hm = max(sp.px, gTexel * 2.6);                                 // wysokość z wygładzonej mapy: kopuły zamiast szpiców
      vec2 l0 = sp.ll; float hp = 12800.0, dp = -1e4, st = 11500.0 / float(N);
      for (int i = 0; i <= N; i++) {
        float hk = 12800.0 - st * float(i);
        sp.ll = l0 + dl * (HC - hk);
        av = cloudFast(sp.ll, hm);
        float df = cloudTop(av) - hk;
        if (df >= 0.0 || i == N) { float f = i == 0 ? 1.0 : clamp(-dp / max(df - dp, 1.0), 0.0, 1.0); hc = mix(hp, hk, f);
          if (i > 0 && df >= 0.0) {                                            // jedno poprawienie: bez schodków na bokach
            float dm = cloudTop(cloudFast(l0 + dl * (HC - hc), hm)) - hc;
            hc = dm >= 0.0 ? mix(hp, hc, clamp(-dp / max(dm - dp, 1.0), 0.0, 1.0)) : mix(hc, hk, clamp(-dm / max(df - dm, 1.0), 0.0, 1.0));
          }
          break; }
        hp = hk; dp = df;
      }
      sp.ll = l0 + dl * (HC - hc); a0 = cloudMap(sp); av = max(av, a0);
      P += d * (HC - hc) / max(ct, 0.14) * relief;
    }
    vec4 dt = detail(P, n, 46e3, sp.px), dt2 = detail(P, n, 330e3, sp.px);
    float ed = av * (1.0 - av) * 4.0;                                       // drobna struktura najsilniejsza na brzegach
    float nz = (dt.r - 0.5) * 0.75 + (dt2.r - 0.5) * 0.55;
    float ck = clearSky(n);
    // z bliska: kłęby po kilkaset metrów i ich cienie (ta sama mała tekstura, gęściej ułożona)
    float fk = EARTH_N > 5 && av > 0.015 ? 1.0 - smoothstep(70.0, 260.0, sp.px) : 0.0, bump = 0.0;
    vec3 ts = uSun - n * ns; ts /= max(length(ts), 1e-3);
    if (fk > 0.0) { const vec2 kw = vec2(0.4, 0.6); float q = dot(detail(P, n, 14.7e3, sp.px).rg, kw); nz += (q - 0.5) * 0.55 * fk; bump = (q - dot(detail(P + ts * 320.0, n, 14.7e3, sp.px).rg, kw)) * fk; }
    float a1 = clamp(av + nz * (0.06 + mix(0.34, 0.75, smoothstep(1500.0, 4500.0, gTexel)) * ed) * smoothstep(0.02, 0.12, av), 0.0, 1.0);
    float a = clamp((a1 * ck - 0.03) * 1.12, 0.0, 1.0) * uCloudK;
    // cieniowanie: czy od strony Słońca jest wyższa chmura?
    float stp = max(gTexel * 1.5, sp.px * 1.3) / RE;
    Spot ss = sp; ss.ll += vec2(dot(ts, E1) / cw, dot(ts, N1)) * stp;
    float low = 1.0 - smoothstep(0.15, 0.95, ns);                          // przy niskim Słońcu wypukłości widać mocniej
    float rel = EARTH_N > 5 && a0 > 0.01 ? a0 + nz * 0.25 - cloudFast(ss.ll, sp.px) : nz * 0.3;
    float form = clamp(1.0 + rel * (1.1 + 2.2 * low), 0.42, 1.35) * (0.80 + 0.24 * a1) * clamp(1.0 + bump * 1.3, 0.55, 1.35);
    if (EARTH_N > 5 && relief > 0.0 && ns > 0.02 && a > 0.02) {      // wyższe chmury rzucają cień na niższe
      float tn = max(ns, 0.12) / sqrt(max(1.0 - ns * ns, 0.02));
      form *= 1.0 - 0.62 * relief * cloudShade(sp, vec2(dot(ts, E1) / cw, dot(ts, N1)) / RE, max(hc, 1500.0) + 500.0, tn, 1.0);
    }
    vec3 Tg = sunTrans(HC, ns);
    float below = cC < 0.0 ? 1.0 : 0.0;
    vec3 E = SUNI * Tg * mix((max(ns, 0.0) * 0.86 + 0.12 * smoothstep(-0.08, 0.2, ns)) * form, 0.35 * smoothstep(-0.1, 0.3, ns), below);
    float ec = 1.0;
    #ifdef EARTH_ECL
    ec = ecl(P); E *= ec; ec = mix(ec, 1.0, 0.0012);
    #endif
    #ifdef EARTH_FX
    E *= 1.0 - occShadow(P, n, HC);
    E += flashE(P, n);
    if (uRing.z > 0.0) {
      float fa = acos(clamp(dot(n, uFxC), -1.0, 1.0));
      float x = (fa - uRing.x) / uRing.y;
      float band = exp(-x * x * (x > 0.0 ? 4.0 : 0.5)) * smoothstep(0.25, 0.75, 0.5 * dt2.r + 0.35 * dt.r + 0.3 * a0);    // ostre czoło, smuga za nim; tylko w wilgotnym powietrzu
      a = clamp(max(a * (1.0 - 0.6 * uRing.z * smoothstep(0.5, -2.0, x)), band * uRing.z), 0.0, 1.0);
    }
    #endif
    vec3 cc = vec3(0.86, 0.87, 0.88) * (E + SUNI * vec3(0.05, 0.07, 0.1) * smoothstep(-0.15, 0.3, ns) * ec) / PI;
    // nocą: błyskawice rozświetlające chmury burzowe od środka
    if (ns < 0.0 && uNight > 0.0 && a0 > 0.45) {
      vec3 cq = floor(P / 90e3); float tk = floor(uClock * 1.6 + hash13(cq) * 9.0), h1 = hash13(cq + tk * 0.131);
      if (h1 > 0.965) {
        vec3 cp = (cq + 0.5 + 0.4 * (vec3(hash13(cq + tk), hash13(cq + tk + 3.7), hash13(cq + tk + 8.1)) - 0.5)) * 90e3;
        float fl = fract(uClock * 1.6 + hash13(cq) * 9.0), q = length(P - cp) / 11e3;
        cc += vec3(0.62, 0.72, 1.0) * 0.45 * exp(-q * q) * exp(-fl * 7.0) * (0.6 + 0.4 * sin(fl * 60.0)) * a0 * (0.4 + 1.2 * dt.r) * smoothstep(0.0, -0.1, ns);
      }
    }
    vec3 Lc = cc * Tc + Sc * SUNI;
    cloudL = Lc; cloudA = a;
  }


  if (hitG && cloudA > 0.985) { depthT = tC; }
  else if (hitG) {
    vec3 P = o + d * tG;
    vec3 n = normalize(P);
    Spot sp = spotAt(n, d, tG, pa);
    vec3 day = groundMap(sp);
    vec2 uv = sp.ll * LL2UV + 0.5;
    vec4 aux = textureGrad(uAux, uv, sp.gx * LL2UV, sp.gy * LL2UV);
    float water = 1.0 - aux.b;
    water *= smoothstep(1.15, 1.6, (day.b + 0.002) / (day.r + 0.002)) * smoothstep(0.2, 0.08, day.g);      // brzeg z dokładniejszej mapy
    vec4 dt = detail(P, n, 31e3, sp.px), dt2 = detail(P, n, 260e3, sp.px);
    day *= mix(1.0, 0.72 + 0.56 * (dt.g * 0.55 + dt2.g * 0.45), 1.0 - water);                          // faktura lądu drobniejsza niż mapa
    float gk = EARTH_N > 5 ? (1.0 - smoothstep(80.0, 230.0, sp.px)) * (1.0 - water) : 0.0;                 // tuż pod rakietą: pola, zagajniki, miedze
    if (gk > 0.0) { vec4 q = detail(P, n, 7.3e3, sp.px); day *= 1.0 + gk * (0.62 * (q.g - 0.5) + 0.36 * (smoothstep(0.35, 0.65, q.r) - 0.5)); }
    float ns = dot(n, uSun);
    vec3 Tg = sunTrans(0.0, ns);
    vec3 E = SUNI * Tg * max(ns, 0.0);
    // cień chmur na ziemi (przesunięty w stronę przeciwną do Słońca)
    float gsh = 0.0;
    if (EARTH_N > 5 && ns > 0.0 && uH > 2e3 && near > 0.006) {
      vec3 ts = uSun - n * ns; ts /= max(length(ts), 1e-3);
      float cl = max(sqrt(n.x * n.x + n.y * n.y), 1e-3), tn = max(ns, 0.12) / sqrt(max(1.0 - ns * ns, 0.02));
      gTexel = uHas.w > 0.0 && uSlot.y * rectW(uFineRect, sp.ll, 1e5, uv) > 0.5 ? uSlot.w : uHas.z > 0.0 && uSlot.x * rectW(uRegRect, sp.ll, 1e5, uv) > 0.5 ? uSlot.z : 4900.0;
      gsh = cloudShade(sp, vec2(dot(ts, vec3(-n.y, n.x, 0.0)) / (cl * cl), dot(ts, cross(n, vec3(-n.y, n.x, 0.0))) / cl) / RE, 0.0, tn, clearSky(n)) * uCloudK;
      E *= 1.0 - 0.86 * gsh;
    }
    vec3 sky = SUNI * vec3(0.05, 0.08, 0.14) * smoothstep(-0.15, 0.4, ns) * (1.0 - 0.45 * smoothstep(5e3, 1e5, uH));
    #ifdef EARTH_ECL
    float ec = ecl(P); E *= ec; sky *= mix(ec, 1.0, 0.0012);
    #endif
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
      spots = mix(spots, 0.16, smoothstep(200.0, 900.0, sp.px));                    // z daleka pojedyncze pożary zlewają się w łunę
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
    // (woda pofalowana wiatrem: rozkład nachyleń fal Coxa–Munka; smugi gładszej wody z tekstury szczegółów)
    vec3 hv = normalize(uSun - d);
    float nh = max(dot(n, hv), 0.02), nv = max(-dot(d, n), 0.06), vh = max(dot(-d, hv), 0.0);
    float s2 = 0.012 + 0.034 * (0.55 * dt2.b + 0.45 * dt.b);
    float fresS = 0.02 + 0.98 * pow(1.0 - vh, 5.0), fres = 0.02 + 0.55 * pow(1.0 - nv, 5.0);
    float glint = exp(-(1.0 - nh * nh) / (nh * nh * s2)) / (PI * s2 * nh * nh * nh * nh) * fresS / (4.0 * nv);
    col += water * E * min(glint, 6.0) * smoothstep(0.0, 0.06, ns);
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
    #ifdef EARTH_ECL
    dark = max(dark, 0.02 * smoothstep(0.012, 0.0, ec));                       // w cieniu Księżyca latarnie same się zapalają
    #endif
    float nl = aux.r * aux.r * (1.0 - water) * mix(0.3, 1.7, smoothstep(0.045, 0.16, dot(day, vec3(0.4, 0.4, 0.2))));   // miasta są jaśniejsze od lasów i pól
    vec3 night = mix(vec3(1.0, 0.58, 0.24), vec3(1.0, 0.86, 0.66), smoothstep(0.15, 0.8, nl)) * nl * (0.25 + 5.0 * dt.a * dt.a + 1.6 * dt2.a) * 0.85 * uNight;   // miasta: skupiska światełek
    float cl = tC > 0.0 ? 0.0 : aux.g * clearSky(n);
    col += night * dark * (1.0 - cl);
    col += (day * vec3(0.55, 0.75, 1.0) * 0.010 + water * vec3(0.0006, 0.0012, 0.0022)) * dark;              // słabe światło nocnego nieba
    L = col * T + S * (1.0 - 0.38 * gsh * smoothstep(3e4, 1.5e5, uH));          // powietrze pod chmurą też jest w cieniu
    depthT = tG * 1.004 + 20.0;                                              // odrobinę głębiej: teren przy wyrzutni zawsze leży na wierzchu
  } else {
    L = S;
    // Słońce (tarcza) i gwiazdy
    #ifdef EARTH_ECL
    float seen = 1.0;
    if (mu > 0.0) {
      vec3 e1 = normalize(cross(uSun, vec3(0.0, 0.0, 1.0))), e2 = cross(uSun, e1), mv = normalize(uMoonP - o);
      float ss = length(cross(d, uSun)), sm = length(cross(d, mv)), rr = ss / uEcl.x, an = atan(dot(d, e2), dot(d, e1));
      float rm = uEcl.y * (1.0 - 0.0028 * (0.6 * sin(an * 23.0) * sin(an * 7.0 + 1.3) + 0.4 * sin(an * 61.0)));   // góry na brzegu Księżyca
      seen = smoothstep(rm - pa, rm + pa, sm);
      L += smoothstep(uEcl.x + pa, uEcl.x - pa, ss) * seen * T * 2000.0;
      float st = 0.55 + 0.45 * pow(abs(sin(an * 1.5 + 0.4) * 0.6 + 0.4 * sin(an * 3.5 + 2.0)), 0.8) + 0.12 * sin(an * 17.0 + 2.0 * sin(rr));
      L += T * seen * uEcl.z * (vec3(1.0, 0.97, 0.93) * (1.5 * pow(max(rr, 1.0), -5.0) + 0.42 * pow(max(rr, 1.0), -2.3) * st) + vec3(1.0, 0.18, 0.25) * 2.0 * smoothstep(1.05, 1.0, rr) * smoothstep(0.62, 0.95, sin(an * 5.0 + 0.7) * sin(an * 2.0 + 2.1)));   // korona i różowe protuberancje
      L += T * vec3(1.0, 0.96, 0.9) * uEcl.w * (2.2e-5 / (ss * ss + 3e-5) + 0.004 * exp(-ss * 9.0));                                      // blask w oku
    }
    T *= seen;
    #else
    float disk = smoothstep(0.99998, 0.999992, mu);
    L += disk * T * 2000.0;
    #endif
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

  if (cloudA > 0.0) { L = mix(L, cloudL, cloudA); if (cloudA > 0.5 && (!hitG || tC < tG)) depthT = tC; }

  // poświata nocnego nieba: cienka warstwa ok. 95 km, wyraźna tylko przy brzegu (długa droga w warstwie)
  if (uGlow > 0.0 && !hitG) {
    float dayS = smoothstep(-0.25, 0.05, dot(uUp, uSun));
    L += vec3(0.32, 1.0, 0.42) * uGlow * (1.0 - 0.85 * dayS) * 1e-6 * max(shellLen(r, b, 90e3, 101e3, 1e9) - 4e4, 0.0) * T;
  }
  #ifdef EARTH_FX
  {
    float tEnd = hitG ? tG : 1e9;
    // żarzące się niebo: skała wyrzucona przy uderzeniu wraca do atmosfery i rozgrzewa ją (50–90 km)
    if (uSkyFx.y + uSkyFx.w > 0.0) {
      vec2 sg = sphSeg(r, b, 90e3, tEnd);
      float tm = clamp(-r * b, sg.x, sg.y);
      vec3 pm = normalize(o + d * tm);
      float an = acos(clamp(dot(pm, uFxC), -1.0, 1.0));
      float k = smoothstep(uSkyFx.x + 0.03, uSkyFx.x - 0.03, an) * exp(-max(0.0, uSkyFx.x - an) / uSkyFx.z);
      k *= 0.35 + 0.65 * vnoise(pm * 40.0 + uTime * 0.01) + 0.4 * vnoise(pm * 160.0);   // nierównomiernie – smugi i plamy
      if (uSkyFx.w > 0.0) {                             // warstwa pyłu ze sferul i sadzy ok. 70 km nad ziemią – zasłania to, co pod spodem
        float kd = smoothstep(uSkyFx.x + 0.02, uSkyFx.x - 0.25, an) * uSkyFx.w * (0.55 + 0.6 * vnoise(pm * 9.0) + 0.4 * vnoise(pm * 31.0));
        float ta = exp(-kd * min(shellLen(r, b, 50e3, 90e3, tEnd) / 40e3, 5.0));
        L = L * ta + vec3(0.30, 0.235, 0.18) * (22.0 / PI * 0.55) * smoothstep(-0.08, 0.6, dot(pm, uSun)) * (1.0 - ta);
      }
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
  gl_FragColor = vec4(film(L * uExposure) + (hash13(vec3(gl_FragCoord.xy, fract(uTime))) - 0.5) / 255.0, 1.0);   // ziarno: bez pasków na przejściach barw
  // głębia: obiekty za horyzontem / pod chmurami są zasłonięte
  #if defined( USE_LOGDEPTHBUF ) && defined( EARTH_DEPTH )
    if (depthT > uNoDepthNear && depthT < uNoDepthFar) {
      #ifdef EARTH_SCALED
      depthT *= uK;
      #endif
      vec3 hw = cameraPosition + normalize(vDir) * depthT;
      float w = -(viewMatrix * vec4(hw, 1.0)).z;
      gl_FragDepth = log2(1.0 + w) * logDepthBufFC * 0.5;
    } else gl_FragDepth = 1.0;
  #endif
}`;

// uNoDepthNear: bliżej niż tyle metrów Ziemia nie zapisuje głębi (tam leży dokładniejszy teren z siatki)
// Ziemia: siatka-kula wokół oka, rysowana jako pierwsza. Zwraca obiekt z metodą update().
export function createEarth({ renderer, path = 'textures/earth/', region = null, fine = null, clear = null, fx = false, ecl = false, scaled = false } = {}) {
  const loader = new THREE.TextureLoader();
  const blank = new THREE.DataTexture(new Uint8Array([40, 60, 110, 255]), 1, 1); blank.needsUpdate = true;
  const blankAux = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blankAux.needsUpdate = true;
  const U = {
    uW2E: { value: new THREE.Matrix3() }, uUp: { value: new THREE.Vector3(0, 0, 1) }, uH: { value: 0 },
    uSun: { value: new THREE.Vector3(1, 0, 0) },
    uDay: { value: blank }, uAux: { value: blankAux }, uReg: { value: blank }, uFine: { value: blank }, uLum: { value: blank }, uCloud: { value: blank },
    uDet: { value: detailTexture() }, uLut: { value: sunLut() },
    uRegRect: { value: new THREE.Vector4(10, 10, 11, 11) }, uFineRect: { value: new THREE.Vector4(10, 10, 11, 11) }, uHas: { value: new THREE.Vector4() }, uSlot: { value: new THREE.Vector4(1, 1, 2200, 450) }, uTexW: { value: new THREE.Vector2(4096, 4096) },
    uGlow: { value: 0.016 }, uClock: { value: 0 },
    uClear: { value: new THREE.Vector4(0, 0, 1, 0) }, uClearK: { value: 0 },
    uExposure: { value: 1.6 }, uStars: { value: 1 }, uCloudK: { value: 1 }, uNight: { value: 1 }, uTime: { value: 0 }, uNoDepthNear: { value: 0 }, uNoDepthFar: { value: 1e12 },
  };
  if (fx) Object.assign(U, {
    uFxC: { value: new THREE.Vector3(1, 0, 0) }, uLP: { value: new THREE.Vector3() }, uLI: { value: new THREE.Vector3() },
    uScar: { value: new THREE.Vector4() }, uScarCol: { value: new THREE.Vector3(1, 1, 1) }, uRing: { value: new THREE.Vector4(0, 1, 0, 0) },
    uWave: { value: new THREE.Vector4(0, 1, 0, 0) }, uOcc: { value: new THREE.Vector4() }, uOccC: { value: new THREE.Vector4() }, uSkyFx: { value: new THREE.Vector4(0, 0, 1, 0) },
    uCrater: { value: new THREE.Vector4() },
  });
  if (ecl) Object.assign(U, { uMoonP: { value: new THREE.Vector3(1e12, 0, 0) }, uEcl: { value: new THREE.Vector4(0.004653, 0.00484, 0, 0) } });
  if (scaled) Object.assign(U, { uUp0: U.uUp, uH0: U.uH, uEyeC: { value: new THREE.Vector3() }, uK: { value: 1 } });
  const textures = [];
  let disposed = false;
  textures.push(U.uDet.value, U.uLut.value);
  const gl = renderer.getContext(), aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy()), big = renderer.capabilities.maxTextureSize >= 8192;
  // obraz dekodowany poza głównym wątkiem (bez zacięcia w goglach); wycinki mają chmury w kanale alfa, więc bez mnożenia przez alfę
  const bitmap = async file => {
    const res = await fetch(path + file);
    if (!res.ok) throw new Error(file);
    return createImageBitmap(await res.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  };
  const load = (file, key, opts = {}) => bitmap(file).then(img => {
    if (disposed || (opts.still && !opts.still())) { img.close(); return; }             // w międzyczasie zmieniono wycinek / zamknięto tryb
    const tex = new THREE.Texture(img);
    tex.flipY = false; tex.anisotropy = opts.aniso ?? aniso;
    tex.wrapS = opts.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.onUpdate = () => { img.close(); tex.onUpdate = null; };                          // po wysłaniu na kartę graficzną kopia niepotrzebna
    tex.needsUpdate = true;
    textures.push(tex);
    const old = U[key].value;
    U[key].value = tex;
    if (old !== blank && old !== blankAux) { textures.splice(textures.indexOf(old), 1); old.dispose(); }
    if (opts.done) opts.done();
  }).catch(() => console.info(`[ziemia] brak pliku ${path}${file}`));
  // wielka mapa jednobarwna 8192 × 4096 z 8 kafelków (1 bajt na piksel), wysyłana po kawałku
  const loadBig = async (name, key, done) => {
    const t = gl.createTexture(), prev = () => gl.getParameter(gl.TEXTURE_BINDING_2D);
    const use = f => { const p = prev(); gl.bindTexture(gl.TEXTURE_2D, t); f(); gl.bindTexture(gl.TEXTURE_2D, p); };
    const tex = new THREE.Texture();
    tex.dispose = () => gl.deleteTexture(t);
    textures.push(tex);
    use(() => {
      gl.texStorage2D(gl.TEXTURE_2D, 14, gl.R8, 8192, 4096);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const e = gl.getExtension('EXT_texture_filter_anisotropic');
      if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, aniso);
    });
    try {
      for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) {
        const img = await bitmap(`earth_${name}8k_${i}${j}.jpg`);
        if (disposed) { img.close(); return; }
        use(() => {
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, i * 2048, (1 - j) * 2048, gl.RED, gl.UNSIGNED_BYTE, img);
        });
        img.close();
      }
    } catch (e) { console.info(`[ziemia] brak mapy ${name}8k`); return; }
    if (disposed) return;
    use(() => gl.generateMipmap(gl.TEXTURE_2D));
    const pr = renderer.properties.get(tex);
    pr.__webglTexture = t; pr.__webglInit = true;                                        // gotowa tekstura pod opieką three.js
    U[key].value = tex; done();
  };
  const files = { uReg: null, uFine: null };
  // duży wycinek (region) i mniejszy, najdokładniejszy (fine)
  function setRect(key, rectKey, comp, rg) {
    if (!rg) { files[key] = null; U[rectKey].value.set(10, 10, 11, 11); U.uHas.value[comp] = 0; return; }
    if (rg.file === files[key]) return;
    files[key] = rg.file;
    U[rectKey].value.set(10, 10, 11, 11); U.uHas.value[comp] = 0;                         // dopóki się wczytuje – mapa świata
    load(rg.file, key, { still: () => files[key] === rg.file, done() {
      U[rectKey].value.set(rg.lon0 * DEG, rg.lat0 * DEG, rg.lon1 * DEG, rg.lat1 * DEG); U.uHas.value[comp] = rg.clouds === false ? 2.6e5 : 1.2e5;
    } });
  }
  function setRegion(rg, fn) { setRect('uReg', 'uRegRect', 'z', rg); setRect('uFine', 'uFineRect', 'w', fn); }
  // Łańcuch wycinków wzdłuż trasy (start rakiety): dwa miejsca na mapę na zmianę. Stary wycinek gaśnie, nowy wczytuje się w tle,
  // idzie na kartę graficzną po kawałku (ok. 1 mln pikseli na klatkę) i łagodnie się pojawia – bez zacięć i bez skoku obrazu.
  const slots = [['uReg', 'uRegRect', 'z', 'x'], ['uFine', 'uFineRect', 'w', 'y']].map(([key, rect, has, k]) => ({ key, rect, has, k, want: null, cur: null, img: null, up: null, a: 0 }));
  let tSlot = 0;
  function setSlot(i, rg) {
    const s = slots[i]; if ((s.want && s.want.file) === (rg && rg.file)) return;
    s.want = rg; if (s.img) { s.img.close(); s.img = null; }
    if (s.up) { gl.deleteTexture(s.up.t); s.up.img.close(); s.up = null; }
    if (!rg || s.cur === rg) return;
    bitmap(rg.file).then(img => { if (disposed || s.want !== rg) img.close(); else s.img = img; }).catch(() => console.info(`[ziemia] brak pliku ${path}${rg.file}`));
  }
  function stepSlot(s, i, dt) {
    const on = s.cur && s.cur === s.want; s.a = clampK(s.a + (on ? dt : -dt) / 0.9); U.uSlot.value[s.k] = s.a * s.a * (3 - 2 * s.a);
    if (on || s.a > 0) return;
    if (s.cur) {                                                                          // zgasł: zwolnij pamięć przed następnym
      const old = U[s.key].value; U[s.key].value = blank; if (old !== blank) { textures.splice(textures.indexOf(old), 1); old.dispose(); }
      U[s.rect].value.set(10, 10, 11, 11); U.uHas.value[s.has] = 0; s.cur = null;
    }
    const prev = gl.getParameter(gl.TEXTURE_BINDING_2D);
    if (s.img && !s.up) {
      const img = s.img, t = gl.createTexture(); s.img = null; s.up = { t, img, y: 0, rg: s.want };
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(img.width, img.height))) + 1, gl.RGBA8, img.width, img.height);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, aniso);
    } else if (s.up) {
      const { t, img, rg } = s.up, w = img.width, h = Math.min(img.height - s.up.y, Math.ceil(1e6 / w)); gl.bindTexture(gl.TEXTURE_2D, t);
      if (h > 0) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, s.up.y);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, s.up.y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); s.up.y += h;
      } else {
        gl.generateMipmap(gl.TEXTURE_2D); const tex = new THREE.Texture(); tex.dispose = () => gl.deleteTexture(t); textures.push(tex);
        const pr = renderer.properties.get(tex); pr.__webglTexture = t; pr.__webglInit = true;
        U[s.key].value = tex; U.uTexW.value[s.k] = w; U.uSlot.value[s.has] = rg.lon1 - rg.lon0 > 19 ? 2200 : 450;
        U[s.rect].value.set(rg.lon0 * DEG, rg.lat0 * DEG, rg.lon1 * DEG, rg.lat1 * DEG); U.uHas.value[s.has] = rg.clouds === false ? 2.6e5 : 1.2e5; s.cur = rg; s.up = null; img.close();
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, prev);
  }
  // ustaw oba miejsca i posuń pracę o jedną klatkę (wołane co klatkę)
  function route(rg, fn) {
    const now = performance.now(), dt = Math.min(0.1, (now - tSlot) / 1000); tSlot = now; setSlot(0, rg); setSlot(1, fn);
    stepSlot(slots[0], 0, dt); if (!slots[0].up || !slots[0].up.y) stepSlot(slots[1], 1, dt); else { const s = slots[1]; if (s.cur && s.cur === s.want) stepSlot(s, 1, dt); }
  }
  load('earth_color_2k.jpg', 'uDay', { repeat: true });
  load('earth_aux_4k.jpg', 'uAux', { repeat: true });
  setRegion(region, fine);
  if (big) loadBig('cloud', 'uCloud', () => { U.uHas.value.y = 1; }).then(() => { if (!disposed) return loadBig('lum', 'uLum', () => { U.uHas.value.x = 1; }); });
  if (clear) { const [x, y, z] = ecef(clear.lat, clear.lon); U.uClear.value.set(x / R_EARTH, y / R_EARTH, z / R_EARTH, clear.radiusKm * 1000 / R_EARTH); }
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: true, depthTest: true, defines: Object.assign({ EARTH_DEPTH: 1, EARTH_N: /OculusBrowser|Quest|Android/.test(navigator.userAgent) ? 7 : 10 }, fx ? { EARTH_FX: 1 } : {}, ecl ? { EARTH_ECL: 1 } : {}, scaled ? { EARTH_SCALED: 1 } : {}) });
  // wersja „scaled” ma obie odmiany (z głębią i bez) gotowe od początku – przełączenie nie zacina obrazu
  let mat2 = null; if (scaled) { mat2 = mat.clone(); mat2.uniforms = U; delete mat2.defines.EARTH_DEPTH; mat2.depthWrite = false; }
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(50000, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  mesh.name = 'earth';
  const tn = { avg: 0, t: 0 }, fov0 = renderer.xr.getFoveation();
  return {
    mesh, uniforms: U, setRegion, route, slots,
    // camEcef – położenie oka w układzie Ziemi [m] (liczby JS – podwójna precyzja), w2e – Matrix3: kierunek w scenie -> ECEF
    update(camWorld, camEcef, w2e, sun) {
      mesh.position.copy(camWorld);
      const len = Math.hypot(camEcef[0], camEcef[1], camEcef[2]);
      U.uH.value = len - R_EARTH;
      U.uUp.value.set(camEcef[0] / len, camEcef[1] / len, camEcef[2] / len);
      U.uW2E.value.copy(w2e);
      U.uClock.value = (performance.now() / 1000) % 3600;
      if (sun) U.uSun.value.set(sun[0], sun[1], sun[2]).normalize();
    },
    // depth = false: Ziemia nie zapisuje głębi (np. z wnętrza kabiny – wtedy ściany rysowane wcześniej
    // zasłaniają ją już przed liczeniem pikseli, co oszczędza dużo pracy karty graficznej)
    setDepth(on) {
      if (mat2) { mesh.material = on ? mat : mat2; return; }
      if (!!mat.defines.EARTH_DEPTH === on) return;
      if (on) mat.defines.EARTH_DEPTH = 1; else delete mat.defines.EARTH_DEPTH;
      mat.depthWrite = on;
      mat.needsUpdate = true;
    },
    materials: mat2 ? [mat, mat2] : [mat],
    get level() { return mat.defines.EARTH_N; },          // 10 – pełna jakość (komputer), 7 – gogle, 6 i 5 – oszczędniej (5: bez wysokości i cieni chmur)
    // gdy gogle nie nadążają (średnio < 60 klatek/s przez kilka sekund): najpierw mniej próbek atmosfery i ostrość tylko
    // na środku widoku, potem także bez cieni i cieniowania chmur
    tune(dt) {
      if (!renderer.xr.isPresenting || !(dt > 0) || dt > 0.25) return;
      tn.avg = tn.avg ? tn.avg * 0.98 + dt * 0.02 : dt; tn.t += dt;
      if (tn.avg < 1 / 60 || tn.t < 5 || mat.defines.EARTH_N === 5) return;
      tn.t = 0; tn.avg = 0;
      mat.defines.EARTH_N = { 10: 7, 7: 6, 6: 5 }[mat.defines.EARTH_N]; mat.needsUpdate = true;
      if (mat2) { mat2.defines.EARTH_N = mat.defines.EARTH_N; mat2.needsUpdate = true; }
      renderer.xr.setFoveation(1);
    },
    dispose() {
      disposed = true;
      if (fov0 !== undefined) renderer.xr.setFoveation(fov0);
      for (const s of slots) { if (s.img) s.img.close(); if (s.up) { gl.deleteTexture(s.up.t); s.up.img.close(); } }
      for (const t of textures) t.dispose();
      blank.dispose(); blankAux.dispose();
      mesh.geometry.dispose(); mat.dispose(); if (mat2) mat2.dispose();
    },
  };
}

// Tabela przepuszczania światła słonecznego: poziomo cos kąta Słońca, pionowo wysokość (0–100 km)
function sunLut() {
  const W = 256, H = 64, d = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const mu = (i / (W - 1)) ** 2 * 1.2 - 0.2, h = (j / (H - 1)) ** 2 * 100e3, T = sunTransmittance(h, mu), k = (j * W + i) * 4;
    for (let c = 0; c < 3; c++) d[k + c] = half(Number.isFinite(T[c]) ? T[c] : 0);
    d[k + 3] = half(1);
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
// Powtarzalna tekstura drobnych szczegółów 512 × 512: R kłęby chmur, G faktura lądu, B zmarszczki i smugi wody, A światełka miast
export function detailTexture() {
  const N = 512, d = new Uint8Array(N * N * 4);
  let sd = 1234567; const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  const smooth = t => t * t * (3 - 2 * t);
  const layer = n => { const g = new Float32Array(n * n).map(rnd); return (x, y) => {
    const fx = x * n / N, fy = y * n / N, i = Math.floor(fx), j = Math.floor(fy), u = smooth(fx - i), v = smooth(fy - j), i1 = (i + 1) % n, j1 = (j + 1) % n;
    return (g[j * n + i] * (1 - u) + g[j * n + i1] * u) * (1 - v) + (g[j1 * n + i] * (1 - u) + g[j1 * n + i1] * u) * v;
  }; };
  const worley = n => { const px = new Float32Array(n * n).map(rnd), py = new Float32Array(n * n).map(rnd); return (x, y) => {
    const fx = x * n / N, fy = y * n / N, i = Math.floor(fx), j = Math.floor(fy); let m = 9;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      const k = ((j + b + n) % n) * n + (i + a + n) % n, dx = i + a + px[k] - fx, dy = j + b + py[k] - fy; m = Math.min(m, dx * dx + dy * dy);
    }
    return Math.min(1, Math.sqrt(m));
  }; };
  const oct = [8, 16, 32, 64, 128].map(layer), oc2 = [8, 16, 32, 64, 128].map(layer), W1 = worley(14), W2 = worley(34), W3 = worley(80), lp = layer(24);
  const fbm = (o, x, y) => { let s = 0, a = 0.5; for (const f of o) { s += a * f(x, y); a *= 0.55; } return s / 0.95; };
  const ch = [new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = y * N + x, f = fbm(oct, x, y), g = fbm(oc2, x, y);
    ch[0][k] = 0.55 * (1 - W1(x, y)) + 0.3 * (1 - W2(x, y)) + 0.15 * (1 - W3(x, y)) + 0.7 * f;
    ch[1][k] = g + 0.35 * Math.abs(f - 0.5);
    ch[2][k] = f * 0.6 + Math.abs(g - 0.5) * 1.4;
  }
  for (let c = 0; c < 3; c++) {                                 // wyrównanie: średnia 0,5, stały kontrast
    let m = 0, v = 0; for (const q of ch[c]) m += q; m /= N * N; for (const q of ch[c]) v += (q - m) ** 2; v = Math.sqrt(v / (N * N));
    for (let k = 0; k < N * N; k++) d[k * 4 + c] = Math.max(0, Math.min(255, 127.5 + (ch[c][k] - m) / v * 52));
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = rnd() * (0.4 + 0.9 * lp(x, y)); d[(y * N + x) * 4 + 3] = q > 0.86 ? 255 : 110 * q * q; }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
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
