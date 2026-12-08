// Teren wokół wyrzutni na Florydzie (24 × 24 km): mapa rysowana w kodzie – laguny, plaża, drogi, stanowiska.
// Wspólny dla trybów „Start rakiety” i „Lądowanie”. Kafel leży w układzie wyrzutni (x = wschód, y = góra, z = południe)
// i jest wygięty zgodnie z krzywizną Ziemi; daleko od środka płynnie znika (dalej widać już kulę Ziemi z earth.js).
import * as THREE from 'three';
import { R_EARTH } from './earth.js';

export function createPadGround({ makeCanvas, canvasTexture, keep, extra = null }) {
  // ---------------------------------------------------------------- teren przy wyrzutni (mapa z kodu, 24 × 24 km)
  const TILE = 24000;
  const tileTex = (() => {
    const N = 2048, px = N / TILE, [cv, g] = makeCanvas(N, N), rnd = mulberry(7);
    const X = x => (x + TILE / 2) * px, Z = z => (z + TILE / 2) * px;
    g.fillStyle = '#56633a'; g.fillRect(0, 0, N, N);
    const cols = ['#4b5a32', '#66703f', '#7a7a4a', '#3f4f2c', '#8a8455', '#5f6d3a'];
    for (let i = 0; i < 4200; i++) {
      g.globalAlpha = 0.35 + rnd() * 0.4; g.fillStyle = cols[i % cols.length];
      g.beginPath(); g.ellipse(rnd() * N, rnd() * N, 3 + rnd() * 30, 3 + rnd() * 20, rnd() * 3, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    const wig = (z, a, f, p) => a * Math.sin(z / f + p) + a * 0.5 * Math.sin(z / (f * 0.37) + p * 2);
    const band = (x0, x1, col, a, p) => {
      g.beginPath();
      for (let z = -TILE / 2; z <= TILE / 2; z += 150) g.lineTo(X(x0 + wig(z, a, 1700, p)), Z(z));
      for (let z = TILE / 2; z >= -TILE / 2; z -= 150) g.lineTo(X(x1 + wig(z, a * 0.8, 1300, p + 1)), Z(z));
      g.closePath(); g.fillStyle = col; g.fill();
    };
    band(-7700, -5300, '#2c5a62', 260, 0.3);                 // rzeka-laguna (jak Banana River)
    band(-14500, -12300, '#2a555f', 300, 1.7);               // druga laguna
    // wyspy w lagunie
    g.fillStyle = '#5a6a3c';
    for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(X(-6500 + (rnd() - 0.5) * 1800), Z((rnd() - 0.5) * TILE), 4 + rnd() * 16, 8 + rnd() * 40, 0.3, 0, 7); g.fill(); }
    // ocean na wschodzie, brzeg biegnie z północnego zachodu na południowy wschód
    const coast = z => 1300 + 0.25 * z + 40 * Math.sin(z / 900) + 18 * Math.sin(z / 230);
    const shore = (dx, col) => {
      g.beginPath();
      for (let z = -TILE / 2; z <= TILE / 2; z += 60) g.lineTo(X(coast(z) + dx), Z(z));
      g.lineTo(N, N); g.lineTo(N, 0); g.closePath(); g.fillStyle = col; g.fill();
    };
    shore(-170, '#8d8a5a');                                  // wydmy
    shore(-70, '#d8caa2');                                   // plaża
    shore(0, '#3f8c94');                                     // płycizna
    shore(90, '#2a6c80');
    shore(400, '#1d4d6b');
    shore(1500, '#183f5c');
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.2; g.beginPath();
    for (let z = -TILE / 2; z <= TILE / 2; z += 60) g.lineTo(X(coast(z) + 6), Z(z));
    g.stroke();
    // drogi
    g.strokeStyle = '#8f8c84'; g.lineWidth = 2.2;
    const road = pts => { g.beginPath(); for (const [x, z] of pts) g.lineTo(X(x), Z(z)); g.stroke(); };
    road([[0, 330], [-600, 1400], [-2000, 3400], [-4300, 6200], [-5200, 9000]]);
    road([[-60, 330], [-660, 1400], [-2060, 3400], [-4360, 6200], [-5260, 9000]]);   // podwójna „droga gąsienicowa”
    road([[-900, -12000], [-1100, -6000], [-1300, 0], [-1700, 6000], [-2400, 12000]]);
    road([[-1200, -3200], [-2900, -2900], [-5000, -4200], [-12000, -4300]]);
    road([[-1400, 2600], [-9000, 2400]]);
    // stanowisko: ośmiokąt z trawą, beton w środku, ślad spalin w rowie płomieniowym (na północ)
    const oct = (cx, cz, R, col) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; g.lineTo(X(cx + R * Math.cos(a)), Z(cz + R * Math.sin(a))); } g.closePath(); g.fillStyle = col; g.fill(); };
    oct(0, 0, 340, '#7f8c56'); oct(0, 0, 330, '#86935c');
    g.fillStyle = '#bdb9ae'; g.fillRect(X(-70), Z(-70), 140 * px, 140 * px);
    g.fillStyle = '#4a4943'; g.fillRect(X(-10), Z(-160), 20 * px, 120 * px);
    oct(-1500, -2700, 300, '#7f8c56'); g.fillStyle = '#b5b1a5'; g.fillRect(X(-1560), Z(-2760), 120 * px, 120 * px);
    // miejsce dla widzów i parking
    g.fillStyle = '#a7a49b'; g.fillRect(X(-2960), Z(-2940), 120 * px, 80 * px);
    if (extra) extra(g, X, Z, px);
    // budynki (hala montażowa itd.)
    g.fillStyle = '#d9d6cf'; g.fillRect(X(-5100), Z(8800), 160 * px, 220 * px);
    g.fillStyle = '#c9c6bf'; for (let i = 0; i < 30; i++) g.fillRect(X(-3000 - rnd() * 3000), Z(5000 + rnd() * 5000), (10 + rnd() * 40) * px, (10 + rnd() * 40) * px);
    const tex = keep(canvasTexture(cv));
    tex.anisotropy = 8;
    return tex;
  })();
  const tileU = {
    uMap: { value: tileTex }, uE: { value: new THREE.Vector3() }, uSky: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Vector3() },
    uSun: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uFade: { value: 1 }, uExposure: { value: 1.6 },
  };
  const tile = (() => {
    const geo = new THREE.PlaneGeometry(TILE, TILE, 96, 96).rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, -(x * x + z * z) / (2 * R_EARTH)); }
    const mat = new THREE.ShaderMaterial({
      uniforms: tileU, transparent: true, depthWrite: true,
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv; varying vec3 vPos;
void main() { vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap; uniform vec3 uE, uSky, uHaze, uSun, uEye; uniform float uFade, uExposure;
varying vec2 vUv; varying vec3 vPos;
void main() {
  #include <logdepthbuf_fragment>
  vec3 c = texture2D(uMap, vUv).rgb;
  vec3 alb = c * c * (0.75 + 0.25 * c);
  vec3 L = alb * (uE + uSky) / PI;
  float d = distance(vPos, uEye);
  L = mix(L, uHaze, 1.0 - exp(-d / 26000.0));
  float a = (1.0 - smoothstep(8000.0, 11800.0, length(vPos.xz))) * uFade;
  vec3 o = 1.0 - exp(-L * uExposure);
  gl_FragColor = vec4(pow(o, vec3(1.0 / 2.2)), a);
}`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = -50;
    m.frustumCulled = false;
    return m;
  })();
  return { tile, tileU, TILE };
}

// prosty generator liczb losowych z ziarnem
export function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
