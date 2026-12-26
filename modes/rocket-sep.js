// Rozdzielenie stopni rakiety (Tryb „Start rakiety”): tor pierwszego stopnia po odłączeniu, gaz, lód, dysze obracające stopień,
// zapłon drugiego stopnia w próżni i praca kamer. Wszystko liczone z czasu lotu, więc można przewijać w przód i w tył.
import * as THREE from 'three';
import { mulberry } from './pad-ground.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const JOINT = 47.2, COM1 = 14, COM2 = 57;           // [m] od podstawy silników: złącze stopni, środki mas pierwszego i drugiego stopnia
const PUSH = 2.3, FLIP0 = 2.4, FLIP1 = 19, BURN0 = 24, BURN1 = 41;      // popychacze [m/s]; obrót i hamowanie [s po rozdzieleniu]
const MU = 3.986004418e14;

// s0 – stan w chwili rozdzielenia (r, th, vr, vt, phi); free – swobodny lot od tej chwili; stopień 1 = free + przesunięcie
export function computeBooster({ s0, t0, tEnd, m0, thrust, vTrack, RE }) {
  const dt = 0.05, n = Math.ceil((tEnd - t0) / dt) + 2, A = new Float64Array(n * 5), DEG = Math.PI / 180;
  const phiAt = x => s0.phi + (170 * DEG - s0.phi) * smooth(FLIP0, FLIP1, x) - 75 * DEG * smooth(BURN1 + 8, BURN1 + 30, x);
  const f = { r: s0.r, th: s0.th, vr: s0.vr, vt: s0.vt }, b = { ...f, m: m0 };
  const cp = Math.cos(s0.phi), sp = Math.sin(s0.phi);
  const go = (q, ar, at) => { const k = 4, h = dt / k; for (let i = 0; i < k; i++) { q.vr += (ar - MU / (q.r * q.r) + q.vt * q.vt / q.r) * h; q.vt += (at - q.vr * q.vt / q.r) * h; q.r += q.vr * h; q.th += q.vt / q.r * h; } };
  for (let i = 0; i < n; i++) {
    const x = i * dt, phi = phiAt(x), burn = x >= BURN0 && x < BURN1; A.set([f.r, f.th, b.r, b.th, burn ? 1 : 0], i * 5);
    const aT = burn ? 3 * thrust / b.m : 0, push = x < 0.5 ? PUSH / 0.5 : 0; if (burn) b.m -= 900 * dt;
    const vA = b.vt - vTrack * b.r / RE, va = Math.max(1, Math.hypot(b.vr, vA)), dr = 0.5 * 1.225 * Math.exp(-(b.r - RE) / 8500) * va * va * 12 / b.m;
    go(f, 0, 0); go(b, aT * Math.sin(phi) - push * sp - dr * b.vr / va, aT * Math.cos(phi) - push * cp - dr * vA / va); if (b.r < RE) { b.r = RE; b.vr = 0; }
  }
  const at = (t, o) => { const k = clamp((t - t0) / dt, 0, n - 1.001), i = Math.floor(k), u = k - i; return [0, 1].map(c => A[i * 5 + o + c] + (A[i * 5 + 5 + o + c] - A[i * 5 + o + c]) * u); };
  return {
    phiAt: t => phiAt(t - t0),
    free(t) { const [r, th] = at(t, 0); return { r, th }; },
    sample(t) { const [r, th] = at(t, 2); return { r, th, phi: phiAt(t - t0), burn: t - t0 >= BURN0 && t - t0 < BURN1 ? 1 : 0 }; },
  };
}

// Układ „fx”: leci swobodnie razem z miejscem rozdzielenia; y = nos rakiety, z = strona, w którą obraca się nos pierwszego stopnia
export function createSepFx({ keep, puff, EV, upperPhi }) {
  const T0 = EV.SEP, SES = EV.SES, group = new THREE.Group(), rnd = mulberry(77), L = [], TAU = Math.PI * 2;
  const add = (p, v, t0, s0, g, life, op, kind, warm = 0) => L.push({ p, v, t0, s0, g, life, op, kind, warm });
  const slip = x => (x < 0.5 ? PUSH * x * x : PUSH * (x - 0.25));                                     // ile stopień 1 już się odsunął
  // rozszczelnienie złącza: pierścień gazu i odłamki lodu
  for (let i = 0; i < 70; i++) { const a = rnd() * TAU, q = 3 + 15 * rnd() ** 1.6; add([1.86 * Math.cos(a), JOINT + (rnd() - 0.5) * 0.3, 1.86 * Math.sin(a)], [q * Math.cos(a), (rnd() - 0.62) * 5, q * Math.sin(a)], T0 + rnd() * 0.22, 0.5, 5 + rnd() * 5, 1.2 + rnd() * 1.4, 0.5, 0); }
  for (let i = 0; i < 90; i++) { const a = rnd() * TAU, q = 0.5 + 6 * rnd() ** 2; add([1.84 * Math.cos(a), JOINT - rnd() * 2.5 * (i % 3 ? 0 : 1), 1.84 * Math.sin(a)], [q * Math.cos(a), (rnd() - 0.6) * 4, q * Math.sin(a)], T0 + rnd() * 0.3, 0.05 + 0.13 * rnd() ** 2, 0, 9 + rnd() * 8, 1, 1); }
  // dysze na zimny gaz przy górze pierwszego stopnia: rozpędzają obrót, poprawiają i na końcu go zatrzymują
  const JETS = [[FLIP0 - 0.1, FLIP0 + 2.1, -1], [6.2, 6.5, -1], [8.1, 8.35, -1], [11.4, 11.65, 1], [14.6, 14.9, 1], [16.4, FLIP1, 1]];
  for (const [a, b, s] of JETS) for (let x = a; x < b; x += 0.022) {
    const d = upperPhi.booster(T0 + x) - upperPhi.booster(T0), c = Math.cos(d), q = Math.sin(d), side = rnd() < 0.5 ? -1 : 1;
    const y = 45.6 - COM1, z = s * 1.95, loc = [side * 0.55, COM1 - slip(x) + y * c - z * q, y * q + z * c], w = 34 + rnd() * 10, sx = (rnd() - 0.5) * 9, sy = (rnd() - 0.5) * 9;
    add(loc, [sx + side * 4, sy * c - s * w * q, sy * q + s * w * c], T0 + x, 0.16, 8, 0.75 + rnd() * 0.35, 0.34, 0);
  }
  // drugi stopień: zimna para z dyszy przed zapłonem, potem kłąb gorącego gazu
  const nozzle = t => { const d = upperPhi.upper(t) - upperPhi.upper(T0), y = 42.5 - COM2; return { p: [0, COM2 + y * Math.cos(d), y * Math.sin(d)], n: [Math.cos(d), Math.sin(d)] }; };
  for (let t = T0 + 3.2; t < SES; t += 0.05) { const N = nozzle(t), w = 7 + rnd() * 5; add([(rnd() - 0.5) * 1.6, N.p[1], N.p[2] + (rnd() - 0.5) * 1.6], [(rnd() - 0.5) * 5, -w * N.n[0], -w * N.n[1] + (rnd() - 0.5) * 5], t, 0.5, 4, 1.3, 0.12 * smooth(T0 + 3.2, SES, t), 0); }
  for (let i = 0; i < 46; i++) { const t = SES + rnd() * 0.35, N = nozzle(t), w = 45 + rnd() * 70, a = rnd() * TAU, q = 34 * Math.sqrt(rnd()); add([0, N.p[1], N.p[2]], [q * Math.cos(a), -w * N.n[0], -w * N.n[1] + q * Math.sin(a)], t, 1.2, 34, 0.9 + rnd() * 0.7, 0.32, 0, 1); }

  const n = L.length, base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
  const at = (name, k, f) => { const d = new Float32Array(n * k); L.forEach((q, i) => d.set(f(q), i * k)); geo.setAttribute(name, new THREE.InstancedBufferAttribute(d, k)); };
  at('aP', 3, q => q.p); at('aV', 3, q => q.v); at('aA', 4, q => [q.t0 - T0, q.life, q.op, q.warm]); at('aS', 3, q => [q.s0, q.g, q.kind]); geo.instanceCount = n;
  const U = { uT: { value: 0 }, uPuff: { value: puff }, uSunC: { value: new THREE.Color() }, uAmb: { value: 0.1 }, uHot: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uT, uAmb, uHot; uniform vec3 uSunC; attribute vec3 aP, aV, aS; attribute vec4 aA; varying vec2 vUv; varying vec4 vC; varying float vK;
void main() {
  float age = uT - aA.x; vUv = uv; vK = aS.z; vC = vec4(0.0);
  if (age <= 0.0 || age > aA.y) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  else {
    float f = age / aA.y, size = aS.x + aS.y * age, h = fract(aP.x * 17.3 + aV.x * 5.1), r = h * 6.2832 + age * (h - 0.5) * (aS.z > 0.5 ? 9.0 : 0.6);
    vec4 mv = modelViewMatrix * vec4(aP + aV * age, 1.0); vec2 c = position.xy; if (aS.z > 0.5) c.y *= 0.25 + 0.75 * abs(sin(age * (2.0 + 5.0 * h) + h * 9.0));      // odłamki koziołkują i błyskają
    mv.xy += vec2(c.x * cos(r) - c.y * sin(r), c.x * sin(r) + c.y * cos(r)) * size; gl_Position = projectionMatrix * mv;
    float a = aA.z * (1.0 - f) * (1.0 - f) * smoothstep(0.0, 0.04, age); if (aS.z > 0.5) a = 1.0 - smoothstep(0.7, 1.0, f);
    vec3 col = uSunC * (aS.z > 0.5 ? 0.45 + 0.75 * pow(abs(sin(age * (2.0 + 5.0 * h) + h * 9.0)), 8.0) : 0.92) + uAmb;
    vC = vec4(mix(col, vec3(1.0, 0.66 - 0.2 * f, 0.36), aA.w * (1.0 - f)) + vec3(1.0, 0.5, 0.2) * uHot * 0.35, a);
  }
  #include <logdepthbuf_vertex>
}`, fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uPuff; varying vec2 vUv; varying vec4 vC; varying float vK;
void main() {
  #include <logdepthbuf_fragment>
  float a = vK > 0.5 ? step(abs(vUv.x - 0.5) + abs(vUv.y - 0.5), 0.5) : texture2D(uPuff, vUv).a * 1.5; a *= vC.a; if (a < 0.004) discard;
  gl_FragColor = vec4(min(vC.rgb, 1.0), min(a, 1.0));
}` });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 6; group.add(m);

  // fala gorącego gazu przy zapłonie w próżni: rosnąca, przezroczysta bańka z jaśniejszym brzegiem
  const BU = { uA: { value: 0 } }, bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({ uniforms: BU, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN, vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`, fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uA; varying vec3 vN, vV; void main() {
#include <logdepthbuf_fragment>
  float e = 1.0 - abs(dot(normalize(vN), normalize(vV))), k = smoothstep(0.0, 0.22, 1.0 - e) * (0.10 + pow(e, 3.0)); gl_FragColor = vec4(mix(vec3(1.0, 0.62, 0.38), vec3(0.62, 0.74, 1.0), e) * k * uA, 1.0); }` }));
  bubble.frustumCulled = false; bubble.renderOrder = 7; group.add(bubble);
  void keep;
  return {
    group, count: n,
    update(t, sunC, amb, hot) {
      group.visible = t > T0 && t < T0 + 21; if (!group.visible) return;
      U.uT.value = t - T0; U.uSunC.value.copy(sunC); U.uAmb.value = amb; U.uHot.value = hot;
      const x = t - SES, on = x > 0 && x < 1.5; bubble.visible = on; if (on) { const N = nozzle(SES), R = 3 + 95 * x ** 0.8; bubble.position.set(0, N.p[1] - R * 0.7 * N.n[0], N.p[2] - R * 0.7 * N.n[1]); bubble.scale.setScalar(R); BU.uA.value = 0.75 * (1 - x / 1.5) ** 2; }
    },
  };
}

// Kamera z boku: przed rozdzieleniem cała rakieta, potem oba stopnie naraz, na końcu sam drugi stopień.
// Zwraca wagę „oba stopnie”, wagę „już po” i odległość kamery.
export function sepCamera(t, SEP, gap, dBefore, dAfter) {
  const after = smooth(SEP - 1.6, SEP + 1, t), both = after * (1 - smooth(SEP + 11, SEP + 19, t)), d0 = dBefore + (dAfter - dBefore) * after;
  return { both, after, dist: d0 + (Math.max(0, 38 + 0.78 * Math.min(gap, 170)) - d0) * both };
}
