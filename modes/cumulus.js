// Chmury kłębiaste (cumulusy) nad startowiskiem – na wysokości 900–2600 m, rakieta przelatuje tuż obok nich.
// Każda chmura to prawdziwa bryła: na początku karta graficzna „fotografuje” trzy bryły chmur z 8 stron i 3 wysokości
// (promień idzie przez gęstość chmury i liczy, ile dochodzi Słońca), a potem w scenie stoją same zdjęcia – szybko i ładnie.
import * as THREE from 'three';
import { AIR } from './kolobrzeg.js';
import { noise3D } from './volcloud.js';
import { mulberry } from './pad-ground.js';

const AZ = 8, EL = 3, SH = 3, TW = 256, TH = 192;                     // strony, wysokości patrzenia, kształty, kafelek
const ELEV = [0.03, 0.62, 1.35];                                      // [rad] nad poziomem (ujemne kąty = odbicie: patrzymy na spód)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const BAKE = /* glsl */`precision highp float; precision highp sampler3D;
uniform sampler3D uN; uniform vec3 uRight, uUp, uFwd, uSunL; uniform float uSeed; varying vec2 vUv;
float h1(float x) { return fract(sin(x * 127.1 + uSeed * 311.7) * 43758.5453); }
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float body(vec3 p) {                                                  // zlepione kule: szeroka podstawa, kilka wież
  float d = 1e3;
  for (int i = 0; i < 11; i++) { float f = float(i), a = h1(f) * 6.283, q = sqrt(h1(f + 20.0)) * 0.66, r = mix(0.46, 0.20, q / 0.66) * (0.75 + 0.5 * h1(f + 40.0));
    vec3 c = vec3(cos(a) * q, r * (0.30 + 0.80 * h1(f + 60.0) * (1.0 - q)), sin(a) * q * 0.8); d = smin(d, length((p - c) * vec3(1.0, 1.30, 1.0)) - r, 0.09); }
  return max(d, 0.03 - p.y);
}
float dens(vec3 p, bool fine) {
  float d = body(p); if (d > 0.16) return 0.0;
  float n = textureLod(uN, p * 0.95 + uSeed, 0.0).r * 0.62 + textureLod(uN, p * 2.6 + uSeed * 1.7, 0.0).r * 0.26; if (fine) n += textureLod(uN, p * 7.0, 0.0).r * 0.14; else n += 0.07;
  d += (0.52 - n) * 0.42 * smoothstep(-0.02, 0.16, p.y) + (0.52 - n) * 0.10;
  return smoothstep(0.0, -0.07, d) * 22.0;
}
void main() {
  vec2 q = (vUv - 0.5) * vec2(2.7, 2.7 * ${(TH / TW).toFixed(5)}); vec3 o = vec3(0.0, 0.42, 0.0) + uRight * q.x + uUp * q.y - uFwd * 1.6;
  float T = 1.0, S = 0.0, A = 0.0, st = 3.2 / 72.0, jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5);
  float cs = dot(uFwd, uSunL), ph = 0.75 + 1.5 * pow(max(cs, 0.0), 6.0) + 0.25 * cs * cs;
  for (int i = 0; i < 72; i++) {
    vec3 p = o + uFwd * (float(i) + jit) * st; float d = dens(p, true); if (d <= 0.0) continue;
    float tau = 0.0, l = 0.05, pr = 0.0; for (int j = 0; j < 5; j++) { tau += dens(p + uSunL * l, j < 2) * (l - pr); pr = l; l *= 1.9; }
    float k = exp(-d * st), sun = 0.62 * exp(-tau) * ph + 0.34 * exp(-tau * 0.22) + 0.10 * exp(-tau * 0.05), amb = mix(0.42, 1.0, smoothstep(0.0, 0.75, p.y)) * (0.75 + 0.25 * exp(-d * 0.1));
    S += T * (1.0 - k) * sun; A += T * (1.0 - k) * amb; T *= k; if (T < 0.01) break;
  }
  float a = 1.0 - T; vec2 e = smoothstep(0.0, 0.05, min(vUv, 1.0 - vUv)); a *= e.x * e.y;
  gl_FragColor = vec4(vec2(sqrt(clamp(S / max(1.0 - T, 1e-3) / 1.5, 0.0, 1.0)), A / max(1.0 - T, 1e-3)) * a, 0.0, a);      // mnożone przez krycie: bez ciemnych obwódek
}`;

export function createCumulus({ renderer, U, keep, seed = 4, near = [], count = 210, skip = null }) {
  const rt = keep(new THREE.WebGLRenderTarget(AZ * TW, EL * SH * TH, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }));
  const noise = keep(noise3D()), quad = keep(new THREE.PlaneGeometry(2, 2)), bakeU = { uN: { value: noise }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() }, uSunL: { value: new THREE.Vector3() }, uSeed: { value: 0 } };
  const bakeM = keep(new THREE.ShaderMaterial({ uniforms: bakeU, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: BAKE }));
  const bs = new THREE.Scene(); bs.add(new THREE.Mesh(quad, bakeM)); bs.children[0].frustumCulled = false; const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let todo = -1, sunEl = 0.6, sunAz = 0;
  // kilka „zdjęć” na klatkę, żeby gogle się nie zacięły
  function bakeStep(n) {
    const old = renderer.getRenderTarget(), xr = renderer.xr.enabled, ac = renderer.autoClear; renderer.xr.enabled = false; renderer.autoClear = false;
    for (; n > 0 && todo < AZ * EL * SH; n--, todo++) {
      const a = todo % AZ, r = (todo / AZ) | 0, el = ELEV[r % EL], th = a / AZ * 2 * Math.PI;                       // th: skąd patrzymy względem azymutu Słońca
      const to = new THREE.Vector3(Math.cos(el) * Math.cos(th), Math.sin(el), Math.cos(el) * Math.sin(th));          // od chmury do oka; Słońce w kierunku +x
      bakeU.uFwd.value.copy(to).negate(); bakeU.uRight.value.set(Math.sin(th), 0, -Math.cos(th)); bakeU.uUp.value.crossVectors(bakeU.uRight.value, bakeU.uFwd.value);
      bakeU.uSunL.value.set(Math.cos(sunEl), Math.sin(sunEl), 0); bakeU.uSeed.value = ((r / EL) | 0) * 1.37 + 0.21;
      rt.texture.generateMipmaps = todo === AZ * EL * SH - 1; rt.viewport.set(a * TW, r * TH, TW, TH); rt.scissor.set(a * TW, r * TH, TW, TH); rt.scissorTest = true;
      renderer.setRenderTarget(rt); renderer.render(bs, cam);
    }
    renderer.setRenderTarget(old); renderer.xr.enabled = xr; renderer.autoClear = ac;
  }

  // ---------------------------------------------------------------- rozmieszczenie: więcej nad lądem (bryza znad morza rozprasza chmury przy plaży)
  const rnd = mulberry(seed), list = near.map(([x, y, z, R, s]) => ({ x, y, z, R, s: s ?? 0 }));
  for (let i = 0; i < 4000 && list.length < count; i++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 27000, x = Math.cos(a) * d, z = Math.sin(a) * d, inland = smooth(-3500, 5000, z - 0.28 * -x * 0 + x * 0.35);
    if (rnd() > 0.10 + 0.9 * inland || d < 1700) continue;
    const R = (420 + 950 * rnd() ** 1.8) * (0.65 + 0.45 * inland); if (list.some(q => Math.hypot(q.x - x, q.z - z) < (q.R + R) * 0.72)) continue;
    if (skip && skip(x, z)) { rnd(); rnd(); continue; }
    list.push({ x, y: 1050 + rnd() * 130 - (x * x + z * z) / 12742000, z, R, s: (rnd() * SH) | 0 });
  }
  const n = list.length, base = keep(new THREE.PlaneGeometry(1, 1)), g = keep(new THREE.InstancedBufferGeometry()); g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv;
  const aP = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), aS = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('aP', aP); g.setAttribute('aS', aS); g.instanceCount = n;
  const CU = { ...U, uAt: { value: rt.texture }, uK: { value: 0 }, uSunA: { value: 0 } };
  const mat = keep(new THREE.ShaderMaterial({
    uniforms: CU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aP; attribute float aS; uniform vec3 uEye; uniform float uSunA;
varying vec2 vQ; varying vec4 vSel; varying vec2 vMix; varying vec3 vPos; varying float vNear, vFlip;
void main() {
  vec3 to = uEye - (aP.xyz + vec3(0.0, 0.42 * aP.w, 0.0)); float d = length(to); to /= d;
  float th = atan(to.z, to.x) - uSunA, el = asin(clamp(to.y, -1.0, 1.0)); vFlip = el < 0.0 ? 1.0 : 0.0; el = abs(el);
  float u = fract(th / 6.2831853) * ${AZ}.0, i = floor(u); vMix.x = u - i;
  float e = el < ${ELEV[1]} ? clamp((el - ${ELEV[0]}) / ${(ELEV[1] - ELEV[0]).toFixed(3)}, 0.0, 1.0) : 1.0 + clamp((el - ${ELEV[1]}) / ${(ELEV[2] - ELEV[1]).toFixed(3)}, 0.0, 1.0), j = min(floor(e), 1.0); vMix.y = smoothstep(0.15, 0.85, e - j);
  vSel = vec4(mod(i, ${AZ}.0), mod(i + 1.0, ${AZ}.0), aS * ${EL}.0 + j, aS * ${EL}.0 + j + 1.0);
  vec3 r = normalize(vec3(to.z, 0.0, -to.x) + vec3(1e-5, 0.0, 0.0)), up = cross(to, r);
  vPos = aP.xyz + vec3(0.0, 0.42 * aP.w, 0.0) + (r * position.x + up * position.y * ${(TH / TW).toFixed(5)}) * 2.7 * aP.w;
  vQ = uv; vNear = smoothstep(0.75 * aP.w, 1.7 * aP.w, d);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vPos, 1.0);
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}uniform sampler2D uAt; uniform float uK, uDark; varying vec2 vQ; varying vec4 vSel; varying vec2 vMix; varying vec3 vPos; varying float vNear, vFlip;
vec4 pick(float a, float r, vec2 q) { q = clamp(q, 0.012, 0.988); vec2 s = vec2(${AZ}.0, ${EL * SH}.0); return textureGrad(uAt, (vec2(a, r) + q) / s, dFdx(vQ) / s, dFdy(vQ) / s); }
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = vQ;
  vec4 a = mix(pick(vSel.x, vSel.z, q), pick(vSel.y, vSel.z, q), vMix.x), b = mix(pick(vSel.x, vSel.w, q), pick(vSel.y, vSel.w, q), vMix.x), t = mix(a, b, vMix.y);
  t.rg /= max(t.a, 1e-3);
  float al = smoothstep(0.08, 0.90, t.a) * uK * vNear; if (al < 0.004) discard;
  float sun = t.r * t.r * 1.5 * mix(1.0, 0.5, vFlip), day = smoothstep(-0.12, 0.02, uSun.y);
  vec3 E = uE + vec3(1.6, 0.62, 0.34) * smoothstep(-0.16, -0.06, uSun.y) * (1.0 - smoothstep(-0.05, 0.03, uSun.y));     // o zmierzchu chmury różowieją
  vec3 L = vec3(0.90, 0.91, 0.93) * (E * sun * 0.95 + uSky * t.g * 1.25 * mix(1.0, 0.72, vFlip)) / PI;
  gl_FragColor = vec4(film(air(L, vPos) * uExposure), al);
}` }));
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -10;
  // mgła, gdy oko jest w środku chmury
  const veilU = { uCol: { value: new THREE.Color() }, uA: { value: 0 } };
  const veil = new THREE.Mesh(keep(new THREE.SphereGeometry(90, 24, 16)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.BackSide, depthWrite: false }))); veil.renderOrder = -5; veil.frustumCulled = false; veil.visible = false;
  const group = new THREE.Group(); group.add(mesh, veil);
  void veilU;

  // cienie chmur na ziemi: mała mapa 30 × 30 km
  const sc = document.createElement('canvas'); sc.width = sc.height = 512; const sg = sc.getContext('2d'), sTex = keep(new THREE.CanvasTexture(sc)); sTex.flipY = false; sTex.generateMipmaps = false; sTex.minFilter = THREE.LinearFilter;
  function drawShadow(sun) {
    sg.globalCompositeOperation = 'source-over'; sg.fillStyle = '#000'; sg.fillRect(0, 0, 512, 512);
    if (sun[1] > 0.08) {
      const rr = mulberry(9), k = 512 / 30000;
      for (const c of list) for (let i = 0; i < 6; i++) {
        const a = rr() * 6.28, q = rr() * 0.45 * c.R, h = c.y + c.R * 0.3, x = (c.x + Math.cos(a) * q - sun[0] / sun[1] * h + 15000) * k, y = (c.z + Math.sin(a) * q - sun[2] / sun[1] * h + 15000) * k, r = c.R * (0.45 + 0.3 * rr()) * k, gr = sg.createRadialGradient(x, y, r * 0.3, x, y, r);
        gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); sg.fillStyle = gr; sg.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
    }
    sTex.needsUpdate = true;
  }
  let sortT = 0; const order = list.map((_, i) => i), D = new Float32Array(n);
  return {
    group, list,
    setSun(sun) {
      sunEl = Math.max(Math.asin(clamp(sun[1], -1, 1)), 0.03); sunAz = Math.atan2(sun[2], sun[0]); CU.uSunA.value = sunAz; todo = 0; drawShadow(sun); U.uShadow.value = sTex;
    },
    // k – widoczność (0–1), eye – oko w układzie wyrzutni
    update(dt, eye, k) {
      if (todo >= 0 && todo < AZ * EL * SH) bakeStep(6);
      const ok = todo >= AZ * EL * SH; CU.uK.value = ok ? k : 0; U.uShadowK.value = ok ? 0.78 * k : 0; group.visible = ok && k > 0.003;
      if (!group.visible) return;
      sortT -= dt;
      if (sortT <= 0) {
        sortT = 0.25; list.forEach((c, i) => { D[i] = (c.x - eye[0]) ** 2 + (c.y - eye[1]) ** 2 + (c.z - eye[2]) ** 2; }); order.sort((a, b) => D[b] - D[a]);
        order.forEach((i, j) => { const c = list[i]; aP.array.set([c.x, c.y, c.z, c.R], j * 4); aS.array[j] = c.s; }); aP.needsUpdate = aS.needsUpdate = true;
      }
      let f = 0; for (const c of list) { const d = Math.hypot((eye[0] - c.x) / c.R, (eye[1] - c.y - 0.35 * c.R) / (0.55 * c.R), (eye[2] - c.z) / c.R); f = Math.max(f, 1 - smooth(0.45, 1.0, d)); }
      veil.visible = f * k > 0.01; veil.material.opacity = 0.93 * f * k; veil.position.set(...eye);
      const E = U.uE.value, S = U.uSky.value, x = U.uExposure.value, fl = v => (1 - Math.exp(-v * x)) ** (1 / 2.2); veil.material.color.setRGB(fl((E.x * 0.45 + S.x) / 3.14), fl((E.y * 0.45 + S.y) / 3.14), fl((E.z * 0.45 + S.z) / 3.14), THREE.SRGBColorSpace);
    },
  };
}
