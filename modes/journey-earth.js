// Podróż „człowiek → kosmos”: prawdziwa Ziemia od chodnika w Kołobrzegu po całą planetę – jedna, ciągła scena.
//   do ~40 km: teren z kolobrzeg.js (zdjęcia satelitarne, budynki, molo, las, morze) i kłębiaste chmury,
//   wyżej i dalej: planeta z earth.js (mapy świata, Europy i Pomorza, chmury, atmosfera).
// Wszystko w metrach, w układzie „layer”: (0,0,0) = stopy człowieka, −z = północ, +x = wschód. Skalę nadaje scena Podróży.
import * as THREE from 'three';
import { createEarth, REGIONS, R_EARTH, ecef, enu } from './earth.js';
import { createKolobrzeg, SEA_Y } from './kolobrzeg.js';
import { createCumulus } from './cumulus.js';

const LAT = 54.2013, LON = 15.697;                                  // środek układu terenu (kolobrzeg.js)
export const HUMAN = [-8786, 1652];                                // człowiek stoi przed wejściem na molo, przodem do morza
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function createJourneyEarth({ renderer }) {
  const own = [], keep = o => (own.push(o), o);
  const b = enu(LAT, LON), P0 = ecef(LAT, LON, 4);
  const toE = v => [0, 1, 2].map(i => b.east[i] * v[0] + b.up[i] * v[1] - b.north[i] * v[2]);
  const mPad = new THREE.Matrix3().set(b.east[0], b.up[0], -b.north[0], b.east[1], b.up[1], -b.north[1], b.east[2], b.up[2], -b.north[2]);
  const earth = createEarth({ renderer, region: REGIONS.europa, fine: REGIONS.pomorze, clear: { lat: LAT, lon: LON, radiusKm: 28 }, scaled: true }), EU = earth.uniforms;
  EU.uStars.value = 0; EU.uGlow.value = 0;                         // gwiazdy rysuje scena Podróży
  const land = createKolobrzeg({ keep, aniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  const clouds = createCumulus({ renderer, U: land.U, keep, seed: 11, count: 90, near: [] });
  for (const c of clouds.list) if (Math.hypot(c.x - HUMAN[0], c.z - HUMAN[1] - 1100) < 2600 + c.R) c.R = 0.5;      // droga w górę bez chmur
  const pad = new THREE.Group(); pad.add(land.group, clouds.group);
  let hy = land.heightAt(HUMAN[0], HUMAN[1]);
  const place = () => { hy = land.heightAt(HUMAN[0], HUMAN[1]); pad.position.set(-HUMAN[0], -hy, -HUMAN[1]); pad.updateMatrix(); };
  place();
  const ready = land.ready.then(place);

  const _inv = new THREE.Matrix4(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _r = new THREE.Matrix3(), _w = new THREE.Matrix3(), _v = new THREE.Vector3(), _c = new THREE.Vector3();
  let sunP = null;
  const eye = [0, 100, 0], shell = earth.mesh;
  // środek Ziemi w układzie „layer” (o ~8,8 km w bok od człowieka, bo układ terenu ma środek przy wyrzutni)
  const centre = () => [-HUMAN[0], -hy - (R_EARTH + 4), -HUMAN[1]];
  return {
    pad, shell, ready, land, earth, clouds,
    groundAt: (x, z) => land.heightAt(HUMAN[0] + x, HUMAN[1] + z) - hy,                                       // wysokość gruntu względem stóp człowieka
    fromLatLon(lat, lon, h = 0) { const e = ecef(lat, lon, h), d = [e[0] - P0[0], e[1] - P0[1], e[2] - P0[2]]; return new THREE.Vector3(dot3(d, b.east) - HUMAN[0], dot3(d, b.up) - hy, -dot3(d, b.north) - HUMAN[1]); },
    height: () => eye.h,
    // M – macierz „layer” → świat, k – skala, eyeW – oko w świecie, sun – kierunek na Słońce w układzie „layer”, parentInv – świat → rodzic powłoki
    update(dt, { M, quat, k, eyeW, sun, parentInv, parentQuat, visible }) {
      shell.visible = visible; pad.visible = visible; if (!visible) return;
      _inv.copy(M).invert(); _v.copy(eyeW).applyMatrix4(_inv);
      eye[0] = _v.x + HUMAN[0]; eye[1] = _v.y + hy; eye[2] = _v.z + HUMAN[1];
      const e = toE(eye); for (let i = 0; i < 3; i++) e[i] += P0[i];
      const h = Math.hypot(e[0], e[1], e[2]) - R_EARTH; eye.h = h;
      _q.copy(quat).invert(); _r.setFromMatrix4(_m.makeRotationFromQuaternion(_q)); _w.copy(mPad).multiply(_r);
      if (!sunP || dot3(sunP, [sun.x, sun.y, sun.z]) < 0.99998) { sunP = [sun.x, sun.y, sun.z]; land.setSun(sunP); clouds.setSun(sunP); }
      earth.update(eyeW, e, _w, toE(sunP));
      if (EU.uHas.value.z > 0) EU.uHas.value.z = 1.05e6;             // szeroka, niewidoczna granica między chmurami mapy Europy i mapy świata
      EU.uEyeC.value.copy(eyeW); EU.uK.value = k;
      // powłoka: blisko – kula wokół oka; z kosmosu – tylko tyle, ile zajmuje planeta z atmosferą (reszta nieba nic nie kosztuje)
      const far = h > 125e3, c = centre();
      if (far) _c.set(c[0], c[1], c[2]).applyMatrix4(M); else _c.copy(eyeW);
      shell.position.copy(_c).applyMatrix4(parentInv); shell.quaternion.copy(parentQuat).invert(); shell.scale.setScalar((far ? (R_EARTH + 100e3) * 1.006 : 90e3) * k / 50000);
      const expo = 1.05 * (1 - 0.68 * smooth(9000, 55000, h)); EU.uExposure.value = expo; land.U.uExposure.value = expo;
      const kC = 1 - smooth(20000, 43000, h); clouds.update(dt, eye, kC); EU.uClear.value.w = 28000 / R_EARTH; EU.uClearK.value = smooth(43000, 95000, h);
      const cov = land.update(dt, eye, h - SEA_Y, expo); earth.setDepth(!cov); EU.uNoDepthNear.value = land.group.visible ? 15500 : 0;
      earth.tune(dt);
    },
    dispose() { land.dispose(); earth.dispose(); for (const o of own) o.dispose && o.dispose(); },
  };
}
