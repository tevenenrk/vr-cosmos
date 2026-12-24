// Skały wyrzucone przy uderzeniu planetoidy: każdy okruch leci po prawdziwym torze Keplera wokół obracającej się Ziemi.
//  • prędkość startu z prawa skalowania kraterów (Housen i Holsapple 2011): v = 0,6·√(gR)·(x/R)^(−1/0,55) – im bliżej środka krateru,
//    tym wcześniej i szybciej; chwila startu z tempa otwierania krateru r(t) ~ t^0,355;
//  • kąt startu ok. 45° (35–55°), przy skośnym uderzeniu szybciej i niżej w kierunku lotu planetoidy;
//  • tor liczony w układzie nieobracającym się (równanie Keplera, w karcie graficznej), potem obrót razem z Ziemią;
//  • na wysokości 70 km okruch hamuje w powietrzu, rozżarza się i gaśnie.
import * as THREE from 'three';
import { FILM, R_EARTH } from './earth.js';

const MU = 3.986004418e14, OM = 7.2921159e-5, G0 = 9.81, DEG = Math.PI / 180, R_IN = R_EARTH + 70e3;

// element orbity z położenia i prędkości; zwraca też chwilę i kąt powrotu do atmosfery (70 km)
function kepler(r0, vr, vt) {
  const v2 = vr * vr + vt * vt, a = 1 / (2 / r0 - v2 / MU), n = Math.sqrt(MU / (a * a * a)), h = r0 * vt;
  const eS = r0 * vr / Math.sqrt(MU * a), eC = 1 - r0 / a, e = Math.hypot(eS, eC), E0 = Math.atan2(eS, eC);
  const ra = a * (1 + e); if (ra < R_IN) return { a, n, eS, eC, land: 0, ang: 0 };                            // nie dolatuje do 70 km
  const E1 = 2 * Math.PI - Math.acos(Math.max(-1, Math.min(1, (1 - R_IN / a) / e)));
  const nu = E => Math.atan2(Math.sqrt(1 - e * e) * Math.sin(E), Math.cos(E) - e); void h;
  let d = nu(E1) - nu(E0); while (d < 0) d += 2 * Math.PI;
  return { a, n, eS, eC, land: (E1 - e * Math.sin(E1) - E0 + e * Math.sin(E0)) / n, ang: d };
}

export const launchSpeed = (x, R) => 0.6 * Math.sqrt(G0 * R) * Math.pow(x, -1 / 0.55) * Math.sqrt(Math.max(0, 1 - x));

// czoło spadających okruchów: do jakiego kąta od krateru dotarły najszybsze skały w chwili t (tor pod kątem 45°)
export function frontTable(R, vMax = 10500) {
  const T = [0], A = [0]; let best = 0; const L = [];
  for (let v = 900; v < vMax; v += 60) { const k = kepler(R_EARTH, v * Math.SQRT1_2, v * Math.SQRT1_2); if (k.land > 0) L.push([k.land, Math.min(k.ang, Math.PI)]); }
  L.sort((p, q) => p[0] - q[0]);
  for (const [t, an] of L) if (an > best) { best = an; T.push(t); A.push(an); }
  return t => { if (t <= T[1]) return t <= 0 ? 0 : A[1] * Math.max(0, t / T[1] - 0.5) * 2; for (let i = 1; i < T.length; i++) if (t < T[i]) return A[i - 1] + (A[i] - A[i - 1]) * (t - T[i - 1]) / (T[i] - T[i - 1]); return best; };
}

export function createEjecta(world, N = 20000) {
  const U = { uT: { value: 0 }, uAx: { value: new THREE.Vector3(0, 1, 0) }, uCam: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 1, 0) },
    uExposure: { value: 1 }, uPx: { value: 1 }, uBlob: { value: 1 }, uGlowK: { value: 1 }, uCool: { value: 1 } };
  const g = new THREE.BufferGeometry(), P = new Float32Array(N * 3), V = new Float32Array(N * 3), O = new Float32Array(N * 4), W = new Float32Array(N * 4);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aV', new THREE.BufferAttribute(V, 3)); g.setAttribute('aO', new THREE.BufferAttribute(O, 4)); g.setAttribute('aW', new THREE.BufferAttribute(W, 4));
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aV; attribute vec4 aO, aW;     // aO: a, n, e·sinE0, e·cosE0; aW: start, powrót, wielkość, los
uniform float uT, uPx, uBlob, uGlowK, uCool, uExposure; uniform vec3 uAx, uCam, uSun; varying vec4 vC;
const float R0 = 6371000.0;
${FILM}
vec3 rot(vec3 v, float a) { float c = cos(a), s = sin(a); return v * c + cross(uAx, v) * s + uAx * dot(uAx, v) * (1.0 - c); }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vC = vec4(0.0);
  float age = uT - aW.x, back = uT - aW.y;
  if (age <= 0.0 || back > 40.0) return;
  float te = min(uT, aW.y), dt = te - aW.x, M = aO.y * dt, E = M;                 // przyrost anomalii mimośrodowej (Newton)
  for (int i = 0; i < 6; i++) { float s = sin(E), c = cos(E); E -= (E - M - aO.w * s + aO.z * (1.0 - c)) / max(1.0 - aO.w * c + aO.z * s, 0.05); }
  float r0 = length(position), f = 1.0 - aO.x / r0 * (1.0 - cos(E)), gg = dt - (E - sin(E)) / aO.y;
  vec3 p = rot(position * f + aV * gg, -${OM.toExponential(7)} * te);              // razem z obracającą się Ziemią
  vec3 cam = uCam + vec3(0.0, R0, 0.0), d = p - cam; float dist = length(d); d /= dist;
  float b = dot(cam, d), q = b * b - dot(cam, cam) + R0 * R0;
  if (q > 0.0 && b < 0.0 && -b - sqrt(q) < dist - 3000.0) return;                  // zasłonięty przez Ziemię
  vec3 n = normalize(p); float mu = dot(p, uSun), sh = length(p - uSun * mu), lit = mu > 0.0 ? 1.0 : smoothstep(R0, R0 * 1.01, sh);
  vec3 L = 22.0 * vec3(0.34, 0.29, 0.25) * (0.35 + 0.9 * aW.w) * lit / PI * (0.55 + 0.45 * dot(-d, uSun));
  float hot = uGlowK * exp(-age / ((25.0 + 60.0 * aW.w) * uCool));                            // stopiona skała stygnie w locie
  L += vec3(14.0, 4.6, 1.0) * hot;
  float re = back > 0.0 ? exp(-back / 9.0) : smoothstep(-12.0, 0.0, back);         // żar przy powrocie do atmosfery
  L += vec3(26.0, 9.0, 2.6) * re;
  float px = uBlob * aW.z * (1.0 + 1.5 * re) * (0.5 + min(age / 600.0, 1.0)) / dist * uPx, a = clamp(px / 1.6, 0.0, 1.0) * (back > 0.0 ? exp(-back / 9.0) : 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p - vec3(0.0, R0, 0.0), 1.0);
  gl_PointSize = clamp(px, 1.6, 8.0);
  vC = vec4(film(L * uExposure), a * 0.8);
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vC;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0 || vC.a < 0.01) discard; float a = vC.a * (1.0 - r * r); gl_FragColor = vec4(vC.rgb * a, a); }` });
  const m = new THREE.Points(g, mat); m.frustumCulled = false; m.renderOrder = 13; m.visible = false; world.add(m);
  let key = null;
  const o = {
    m, U,
    // R – promień krateru przejściowego [m], Topen – czas jego otwierania [s], az – skąd nadlatuje, elev – kąt uderzenia
    // gen(rnd) – własny przepis na okruch: {ph – kierunek, th – kąt od środka, tl – chwila startu, v, el, size, top – wysokość startu}
    build(id, { lat, R, Topen, az = 0, elev = 90, gen }) {
      if (key === id) return; key = id;
      const la = lat * DEG; U.uAx.value.set(0, Math.sin(la), -Math.cos(la));
      const ax = [0, Math.sin(la), -Math.cos(la)], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const rot = (v, w) => { const c = Math.cos(w), s = Math.sin(w), k = cr(ax, v), dt = v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2]; return v.map((x, i) => x * c + k[i] * s + ax[i] * dt * (1 - c)); };
      const down = (az + 180) * DEG, obl = Math.cos(elev * DEG);
      let seed = 20011; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
      let x0 = 0.02; while (!gen && launchSpeed(x0, R) > 10300) x0 *= 1.02;
      const ray = Array.from({ length: 34 }, () => [rnd() * Math.PI * 2, 0.02 + 0.05 * rnd()]);          // skały lecą w smugach (promienie jak przy kraterach na Księżycu)
      for (let i = 0; i < N; i++) {
        let ph, th, tl, v, el, size, q0, r0 = R_EARTH;
        if (gen) { ({ ph, th, tl, v, el, size } = (q0 = gen(rnd))); r0 += q0.top || 0; } else {
        const x = x0 * Math.pow(0.8 / x0, Math.pow(rnd(), 0.85));
        if (rnd() < 0.6) { const q = ray[Math.floor(rnd() * ray.length)]; ph = q[0] + (rnd() + rnd() - 1) * q[1] * 2; } else ph = rnd() * Math.PI * 2;
        const cd = Math.cos(ph - down); v = Math.min(10600, launchSpeed(x, R) * (1 + 0.35 * obl * cd) * (0.85 + 0.3 * rnd())); el = (45 + (rnd() + rnd() - 1) * 9 - 8 * obl * cd) * DEG;
        tl = Topen * Math.pow(x, 1 / 0.355); th = x * R / R_EARTH; size = 0; }
        const dir = [Math.sin(ph), 0, -Math.cos(ph)];
        const up = [dir[0] * Math.sin(th), Math.cos(th), dir[2] * Math.sin(th)], out = [dir[0] * Math.cos(th), -Math.sin(th), dir[2] * Math.cos(th)];
        let p = up.map(c => c * r0), w = cr(ax, p).map(c => c * OM), vel = up.map((c, k) => c * v * Math.sin(el) + out[k] * v * Math.cos(el) + w[k]);
        p = rot(p, OM * tl); vel = rot(vel, OM * tl);
        const vr = (p[0] * vel[0] + p[1] * vel[1] + p[2] * vel[2]) / r0, vt = Math.sqrt(Math.max(0, vel[0] ** 2 + vel[1] ** 2 + vel[2] ** 2 - vr * vr)), K = kepler(r0, vr, vt);
        const land = K.land || 2 * v * Math.sin(el) / G0;
        P.set(p, i * 3); V.set(vel, i * 3); O.set([K.a, K.n, K.eS, K.eC], i * 4); W.set([tl, tl + land, size || 0.5 + 1.6 * Math.pow(rnd(), 3), rnd()], i * 4);
      }
      for (const k of ['position', 'aV', 'aO', 'aW']) g.attributes[k].needsUpdate = true;
    },
    dispose() { g.dispose(); mat.dispose(); },
  };
  return o;
}
