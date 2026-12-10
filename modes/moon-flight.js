// Tor lotu lądownika księżycowego (Tryb „Księżyc”).
// Liczone w płaszczyźnie orbity (2D): oś Y – „w górę” nad miejscem lądowania, oś X – kierunek lotu nad nim.
// Środek Księżyca w (0, 0), miejsce lądowania w (0, RM). Obrót Księżyca pomijamy (2,7 mm/s² w ciągu godziny lotu – nic).
//
// Etapy:
//  1. orbita kołowa 100 km,
//  2. DOI – krótkie hamowanie (ok. 21 m/s) po niewidocznej stronie Księżyca: orbita robi się eliptyczna 100 × 15 km,
//  3. pół okrążenia lotu swobodnego aż do najniższego punktu (15 km),
//  4. PDI – zasilane schodzenie: naprowadzanie „E-guidance” (przyspieszenie, które w zadanym czasie
//     doprowadza do zadanego położenia i prędkości) kolejno do: bramy wysokiej (~2 km), bramy niskiej (~120 m),
//     punktu 30 m nad celem, a potem pionowo w dół 1 m/s; czujniki pod stopami dotykają gruntu → silnik stop.
export const MU = 4.9048695e12;        // GM Księżyca [m³/s²]
export const RM = 1737400;             // promień Księżyca [m]
export const G_MOON = MU / (RM * RM);  // 1,62 m/s²
export const H_ORB = 100000, H_PERI = 15000;
export const LM = {
  m0: 15100,          // masa przy PDI [kg]
  dry: 6900,          // bez paliwa stopnia zejścia [kg] (z pełnym stopniem wznoszenia i załogą)
  Tmax: 44000,        // ciąg silnika zejścia [N]
  Tmin: 4700,         // najmniejszy ciąg (dławienie) [N]
  isp: 311,           // impuls właściwy [s]
  probe: 1.7,         // długość czujników kontaktu pod stopami [m]
};
const G0 = 9.80665;
const TGO = [510, 112, 46];                       // czasy faz: hamowanie, podejście, końcówka [s]
// cele: x (w kierunku lotu, względem celu), wysokość, vx, vy
const TARGETS = [[-7600, 2250, 145, -42], [-260, 125, 11, -4.2], [0, 30, 0, -1.0]];

function grav(x, y) { const r2 = x * x + y * y, r = Math.sqrt(r2), k = -MU / (r2 * r); return [x * k, y * k]; }

// orbita keplerowska w płaszczyźnie: kąt peryapsis ω (od osi Y, w stronę +X), r_p, r_a
function kepler(rp, ra) {
  const a = (rp + ra) / 2, e = (ra - rp) / (ra + rp), n = Math.sqrt(MU / (a * a * a));
  return { a, e, n, P: 2 * Math.PI / n, p: a * (1 - e * e) };
}
// położenie i prędkość na elipsie po czasie dt od peryapsis (kąt peryapsis φp)
function onEllipse(K, phiP, dt) {
  let M = K.n * dt, E = M;
  for (let i = 0; i < 12; i++) E -= (E - K.e * Math.sin(E) - M) / (1 - K.e * Math.cos(E));
  const nu = 2 * Math.atan2(Math.sqrt(1 + K.e) * Math.sin(E / 2), Math.sqrt(1 - K.e) * Math.cos(E / 2));
  const r = K.a * (1 - K.e * Math.cos(E));
  const phi = phiP + nu;
  const h = Math.sqrt(MU * K.p);
  const vr = MU / h * K.e * Math.sin(nu), vt = h / r;
  const ur = [Math.sin(phi), Math.cos(phi)], ut = [Math.cos(phi), -Math.sin(phi)];
  return { x: r * ur[0], y: r * ur[1], vx: vr * ur[0] + vt * ut[0], vy: vr * ur[1] + vt * ut[1], phi, r };
}

// zasilane schodzenie od PDI (kąt −Φ); zwraca próbki co DT
export function descend(Phi, keep) {
  const K = kepler(RM + H_PERI, RM + H_ORB);
  const st = onEllipse(K, -Phi, 0);
  let x = st.x, y = st.y, vx = st.vx, vy = st.vy, m = LM.m0, t = 0;
  const DT = 0.05, out = [];
  let phase = 0, tgo = TGO[0], maxThr = 0, sat = 0, done = false, contact = -1, td = -1, thr = 0, ax = 0, ay = 0;
  while (!done && t < 1200) {
    const [gx, gy] = grav(x, y);
    if (phase < 3) {
      const T = TARGETS[phase];
      const tx = T[0], ty = RM + T[1];
      const zx = tx - (x + vx * tgo + 0.5 * gx * tgo * tgo), zy = ty - (y + vy * tgo + 0.5 * gy * tgo * tgo);
      const wx = T[2] - (vx + gx * tgo), wy = T[3] - (vy + gy * tgo);
      ax = 6 * zx / (tgo * tgo) - 2 * wx / tgo; ay = 6 * zy / (tgo * tgo) - 2 * wy / tgo;
    } else if (contact < 0) {                                   // pionowo w dół 1 m/s, z trzymaniem się nad celem
      ax = -gx - 0.6 * vx - 0.08 * x; ay = -gy + 1.5 * (-1.0 - vy);
    } else { ax = 0; ay = 0; }
    let a = Math.hypot(ax, ay);
    const aMax = LM.Tmax / m, aMin = LM.Tmin / m;
    if (contact >= 0 && t > contact + 0.4) a = 0;               // wyłączenie silnika chwilę po zapaleniu lampki „kontakt”
    else {
      if (phase === 0 && tgo > 15) maxThr = Math.max(maxThr, a / aMax);
      if (a > aMax) { sat++; ax *= aMax / a; ay *= aMax / a; a = aMax; }
      if (a < aMin) { const k = aMin / Math.max(a, 1e-9); ax *= k; ay *= k; a = aMin; }
    }
    if (a === 0) { ax = 0; ay = 0; }
    thr = a * m;
    if (keep && Math.round(t / DT) % Math.round(0.1 / DT) === 0) {
      const dir = a > 0 ? [ax / a, ay / a] : null;
      out.push({ t, x, y, vx, vy, m, thr, dx: dir ? dir[0] : 0, dy: dir ? dir[1] : 1, ph: phase });
    }
    // krok (półjawny Euler – przy 0,05 s wystarczająco dokładny)
    vx += (gx + ax) * DT; vy += (gy + ay) * DT;
    x += vx * DT; y += vy * DT;
    m -= thr / (LM.isp * G0) * DT;
    t += DT;
    if (phase < 3) { tgo -= DT; if (tgo < 0.5) { phase++; tgo = TGO[phase]; } }
    const h = Math.hypot(x, y) - RM;
    if (phase === 3 && contact < 0 && h <= LM.probe) contact = t;
    if (h <= 0 && t > 10) { td = t; done = true; }
  }
  return { out, maxThr, sat, contact, td, m, x, vx, vy, K, st };
}

let cache = null;
export function computeFlight() {
  if (cache) return cache;
  // kąt PDI tak, by w hamowaniu silnik pracował prawie na pełnym ciągu (jak w prawdziwych lotach)
  let lo = 14 * Math.PI / 180, hi = 16.5 * Math.PI / 180;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2, r = descend(mid, false);
    if (r.maxThr > 0.97) lo = mid; else hi = mid;
  }
  const Phi = hi;
  const D = descend(Phi, true);
  const K = D.K, Kc = { r: RM + H_ORB };
  Kc.v = Math.sqrt(MU / Kc.r); Kc.w = Kc.v / Kc.r;
  const vA = Math.sqrt(MU * (2 / (RM + H_ORB) - 1 / K.a));
  const dvDOI = Kc.v - vA;
  // czas: 0 = przyziemienie
  const tPDI = -D.td;
  const tApo = tPDI - K.P / 2;                     // środek DOI w apocentrum
  const DOI_A = 0.8;                                // przyspieszenie przy DOI (silnik na ok. 10–15 %) [m/s²]
  const doiLen = dvDOI / DOI_A;
  const phiApo = -Phi - Math.PI;
  const desc = D.out.map(r => ({ ...r, t: r.t + tPDI, pa: Math.atan2(r.dx, r.dy) }));
  // obrót lądownika nie jest skokowy: kąt pochylenia wygładzony (w przód i w tył, ok. 2,5 s)
  for (let i = 1; i < desc.length; i++) desc[i].pa += (desc[i - 1].pa - desc[i].pa) * 0.96;
  for (let i = desc.length - 2; i >= 0; i--) desc[i].pa += (desc[i + 1].pa - desc[i].pa) * 0.96;
  const ev = {
    doi0: tApo - doiLen / 2, doi1: tApo + doiLen / 2, pdi: tPDI,
    hg: tPDI + TGO[0], lg: tPDI + TGO[0] + TGO[1], vert: tPDI + TGO[0] + TGO[1] + TGO[2],
    contact: tPDI + D.contact, td: 0,
  };
  ev.start = ev.doi0 - 330;
  ev.yaw = tPDI + 300;                              // obrót „oknami do nieba” (radar widzi grunt)
  // stan w chwili t (w płaszczyźnie): { x, y, vx, vy, m, thr, dx, dy, ph }
  function state2(t) {
    if (t >= tPDI) {
      const k = Math.min((t - tPDI) / 0.1, desc.length - 1.0001), i = Math.floor(k), f = k - i;
      if (i >= desc.length - 1 || t >= 0) { const a = desc[desc.length - 1]; return { ...a, x: D.x, y: RM, vx: 0, vy: 0, thr: 0, pa: Math.atan2(D.x, RM) }; }
      const a = desc[i], b = desc[i + 1], o = {};
      for (const key in a) o[key] = a[key] + (b[key] - a[key]) * f;
      o.ph = a.ph;
      return o;
    }
    // elipsa po DOI (dla czasu od apocentrum) i orbita kołowa przed DOI; podczas DOI płynne przejście
    const e = onEllipse(K, -Phi, t - tPDI);
    const c = (() => { const phi = phiApo + Kc.w * (t - tApo); return { x: Kc.r * Math.sin(phi), y: Kc.r * Math.cos(phi), vx: Kc.v * Math.cos(phi), vy: -Kc.v * Math.sin(phi) }; })();
    const k = Math.min(1, Math.max(0, (t - ev.doi0) / doiLen));
    const s = k * k * (3 - 2 * k);
    const o = { x: c.x + (e.x - c.x) * s, y: c.y + (e.y - c.y) * s, vx: c.vx + (e.vx - c.vx) * s, vy: c.vy + (e.vy - c.vy) * s, m: LM.m0 + (t < ev.doi1 ? 70 * (1 - k) : 0) };
    const v = Math.hypot(o.vx, o.vy);
    const burn = t > ev.doi0 && t < ev.doi1;
    o.thr = burn ? DOI_A * o.m : 0; o.dx = -o.vx / v; o.dy = -o.vy / v; o.ph = -1; o.pa = Math.atan2(o.dx, o.dy);
    return o;
  }
  cache = { Phi, D, K, Kc, dvDOI, ev, state2, desc, doiLen, TGO, TARGETS, landX: D.x, vTouch: Math.hypot(D.vx, D.vy), fuelLeft: D.m - LM.dry };
  return cache;
}
