// Tor powrotu statku z orbity na wieżę z ramionami.
// Statek wielokrotnego użytku (własny projekt: stalowy kadłub 9 × 52 m, czarna osłona termiczna po jednej stronie,
// 4 klapy, 3 silniki atmosferyczne i 3 próżniowe). Płaski model w płaszczyźnie toru (jak przy starcie):
// grawitacja, atmosfera wykładnicza obracająca się z Ziemią, opór i siła nośna zależne od kąta natarcia.
// Na końcu – obrót do pionu i hamowanie silnikami (tor gładki, bez szarpnięć) aż do zatrzymania między ramionami wieży.
// Bez three.js – plik da się sprawdzić w Node.

export const R_EARTH = 6371000;
export const MU = 3.986004418e14;
const G0 = 9.80665;
const OMEGA_E = 7.2921159e-5;
const DEG = Math.PI / 180;

// miejsce lądowania: wieża obok wyrzutni z Trybu „Start rakiety” (nad Bałtykiem, 8 km od Kołobrzegu); statek nadlatuje z zachodu:
// Atlantyk, Irlandia, Anglia, Morze Północne, Niemcy
export const SITE = { lat: 54.2013, lon: 15.6970, az: 90 };
export const OMEGA = OMEGA_E;
export const SHIP = {
  dry: 118000, prop: 34000, crew: 6000,            // [kg] – w zbiornikach zostaje tylko paliwo do hamowania i lądowania
  len: 52, R: 4.5,
  area: 52 * 9 * 0.92,                             // rzut kadłuba z klapami [m²]
  cn: 1.15,                                        // siła normalna ~ cn · sin²α (model Newtona dla walca)
  fVac: 1.5e6, ispVac: 378,                        // 1 silnik próżniowy do hamowania na orbicie
  ispSL: 330,
};
export const ORBIT_H = 250000;
export const DV = 72;                              // zmiana prędkości przy hamowaniu [m/s]
export const T0 = -30;                             // nagranie zaczyna się pół minuty przed odpaleniem
const H_ATM = 7200, RHO0 = 1.225;
export const rhoAt = h => RHO0 * Math.exp(-Math.max(h, 0) / H_ATM) * (h > 90000 ? Math.exp(-(h - 90000) / 30000) : 1);
export const soundAt = h => h < 11000 ? 340 - 0.0039 * h : h < 47000 ? 297 : h < 80000 ? 297 - 0.002 * (h - 47000) : 280;

// geometria lądowania (w metrach, względem wieży): statek wisi na ramionach dnem na wysokości CATCH_Y
export const CATCH_Y = 58;                         // dno statku w chwili złapania
export const CG_Y = 24;                            // środek masy nad dnem (punkt, którego tor liczymy)
export const PIN_Y = 38;                           // trzpienie, na których statek opiera się o ramiona (od dna)
export const FLIP_H = 950;                         // wysokość środka statku przy rozpoczęciu obrotu
export const FLIP_X = 130;                         // statek obraca się ~130 m za wieżą (wzdłuż toru) i cofa do niej
const LAND_T = 23;                                 // czas od zapłonu do złapania [s]
const HOLD_T = 45;                                 // po złapaniu jeszcze chwila nagrania

// kąt natarcia: hipersonicznie ok. 62°, potem coraz bardziej „płasko”, poddźwiękowo 90° (spadanie brzuchem)
function alphaOf(v, a) {
  const k1 = Math.min(1, Math.max(0, (4200 - v) / 2600)), k2 = Math.min(1, Math.max(0, (900 - v) / 500));
  return (62 + 14 * k1 + 14 * k2) * DEG;
}

export function computeFlight() {
  const S = SHIP;
  const vTrack = 465.1 * Math.cos(SITE.lat * DEG) * Math.sin(SITE.az * DEG);
  const wT = vTrack / R_EARTH;                     // obrót Ziemi rzutowany na kierunek toru [rad/s]
  let r = R_EARTH + ORBIT_H, th = 0, vr = 0, vt = Math.sqrt(MU / r), t = T0, m = S.dry + S.prop + S.crew;
  const rows = [], ev = {};
  const dt = 0.05, store = 0.5;
  let next = T0, burning = false, dvDone = 0, psi = Math.PI, cosSig = 1;
  let qMax = 0, gMax = 0, heatMax = 0;
  ev.burn0 = 0;
  // stan „atmosferyczny”: prędkość względem powietrza, kąt toru
  const air = () => { const vat = vt - vTrack * r / R_EARTH; return { vat, v: Math.hypot(vr, vat), gam: Math.atan2(vr, vat) }; };
  while (true) {
    const h = r - R_EARTH, A = air(), rho = rhoAt(h), q = 0.5 * rho * A.v * A.v;
    let aR = -MU / (r * r) + vt * vt / r, aT = -vr * vt / r;
    let fR = 0, fT = 0, thr = 0;                   // siła „odczuwalna” (bez grawitacji) / masa
    // hamowanie na orbicie: ciąg przeciwnie do ruchu
    if (t >= 0 && dvDone < DV) {
      if (!burning) { burning = true; }
      const a = S.fVac / m, dv = a * dt;
      const vv = Math.hypot(vr, vt);
      fR += -a * vr / vv; fT += -a * vt / vv;
      dvDone += dv; m -= S.fVac / (S.ispVac * G0) * dt; thr = 1;
      if (dvDone >= DV) { ev.burn1 = t; }
    }
    // atmosfera
    let alpha = 0, mach = A.v / soundAt(h), heat = 0;
    if (h < 140000) {
      alpha = alphaOf(A.v);
      const sa = Math.sin(alpha), ca = Math.cos(alpha);
      const cn = S.cn * sa * sa, ca0 = 0.06;
      const CD = cn * sa + ca0 * ca, CL = cn * ca - ca0 * sa;
      const D = q * S.area * CD / m, L = q * S.area * CL / m;
      // sterowanie przechyłem (w płaszczyźnie toru liczy się L·cos σ): trzymamy łagodne opadanie,
      // żeby przeciążenie i nagrzewanie nie były za duże i żeby statek nie „odbił się” od atmosfery
      const vrRef = -Math.min(150, 20 + Math.max(0, 7600 - A.v) * 0.045);
      const need = (MU / (r * r) - vt * vt / r) - 0.012 * (vr - vrRef) * 9.81;
      cosSig = A.v > 2000 && L > 1e-4 ? Math.min(1, Math.max(-0.25, need / L)) : 1;
      const ex = A.vat / A.v, ey = vr / A.v;     // kierunek prędkości (tor, góra)
      fT += -D * ex - L * cosSig * ey; fR += -D * ey + L * cosSig * ex;
      heat = 1.7415e-4 * Math.sqrt(rho / 1.5) * A.v ** 3;   // strumień ciepła w punkcie spiętrzenia (Sutton–Graves) [W/m²]
      if (ev.EI === undefined && h < 120000 && vr < 0) ev.EI = t;
      if (heat > heatMax) { heatMax = heat; ev.heat = t; }
      if (q > qMax) { qMax = q; ev.maxQ = t; }
      if (ev.mach1 === undefined && ev.EI !== undefined && mach < 1) ev.mach1 = t;
    }
    // orientacja kadłuba: ψ = kąt nosa nad lokalnym poziomem (w stronę lotu)
    if (h < 140000) psi = A.gam + alpha;
    const gl = Math.hypot(fR, fT) / G0;
    if (gl > gMax && t > 10) { gMax = gl; ev.maxG = t; }
    aR += fR; aT += fT;
    if (t >= next - 1e-9) {
      rows.push({ t, r, th, vr, vt, m, thr, q, heat, alpha, psi, fR, fT, cosSig, mach, gLoad: gl });
      next += store;
    }
    // koniec części „aerodynamicznej”: wysokość obrotu
    if (h < FLIP_H + 15 && vr < 0) { ev.flip = t; break; }
    vr += aR * dt; vt += aT * dt; r += vr * dt; th += vt / r * dt; t += dt;
    if (t > 8000) throw new Error('tor się nie domknął');
  }
  ev.heatMax = heatMax; ev.qMax = qMax; ev.gMax = gMax;
  // odwzorowanie: kąt toru θ (inercjalny) -> odległość wzdłuż ziemi od wieży (dodatnio = za wieżą, w kierunku lotu)
  const last = rows[rows.length - 1];
  const thFlip = th - wT * t;                       // kąt naziemny w chwili obrotu
  const thShift = thFlip - FLIP_X / R_EARTH;        // tak, by obrót wypadał FLIP_X za wieżą
  for (const w of rows) w.g = (w.th - wT * w.t - thShift) * R_EARTH;
  // tor lądowania: wielomian 5. stopnia od stanu przy obrocie do spoczynku między ramionami
  const A = air();
  const x0 = FLIP_X, y0 = r - R_EARTH, u0 = A.vat, w0 = vr;
  const tF = ev.flip, tC = tF + LAND_T;
  const quint = (p0, v0, a0, p1, T) => {
    // p(τ) = p0 + v0 τ + a0/2 τ² + c3 τ³ + c4 τ⁴ + c5 τ⁵ , p(T)=p1, p'(T)=0, p''(T)=0
    const d = p1 - p0 - v0 * T - a0 * T * T / 2, e = -v0 - a0 * T, f = -a0;
    const T3 = T ** 3, T4 = T ** 4, T5 = T ** 5;
    const c3 = (10 * d - 4 * e * T + f * T * T / 2) / T3;
    const c4 = (-15 * d + 7 * e * T - f * T * T) / T4;
    const c5 = (6 * d - 3 * e * T + f * T * T / 2) / T5;
    return tau => {
      tau = Math.min(Math.max(tau, 0), T);
      return [p0 + v0 * tau + a0 / 2 * tau * tau + c3 * tau ** 3 + c4 * tau ** 4 + c5 * tau ** 5,
        v0 + a0 * tau + 3 * c3 * tau * tau + 4 * c4 * tau ** 3 + 5 * c5 * tau ** 4,
        a0 + 6 * c3 * tau + 12 * c4 * tau * tau + 20 * c5 * tau ** 3];
    };
  };
  const ax0 = last.fT, ay0 = last.fR - 9.81;
  const qx = quint(x0, u0, ax0, 0, LAND_T), qy = quint(y0, w0, ay0, CATCH_Y + CG_Y, LAND_T);
  const land = [];
  for (let tt = tF; tt <= tC + HOLD_T + 1e-6; tt += 0.1) {
    const tau = tt - tF, [x, u, ax] = qx(tau), [y, w, ay] = qy(tau);
    land.push({ t: tt, x, y, u, w, ax: tau < LAND_T ? ax : 0, ay: tau < LAND_T ? ay : 0, done: tau >= LAND_T });
  }
  ev.catch = tC; ev.end = tC + HOLD_T;
  let landG = 0;
  for (const p of land) if (!p.done) landG = Math.max(landG, Math.hypot(p.ax, p.ay + 9.81) / G0);
  ev.landG = landG;
  // ważne chwile do opisu
  const find = f => { for (const w of rows) if (f(w)) return w.t; return null; };
  ev.plasma0 = find(w => w.heat > 0.15 * heatMax && w.t > (ev.EI || 0));
  ev.plasma1 = find(w => w.t > ev.heat && w.heat < 0.12 * heatMax);
  // nad 140 km statek ustawia się sam (silniczki manewrowe) – kąt jak przy wejściu w atmosferę
  const first = rows.find(w => w.alpha > 0);
  ev.psiE = first.psi;
  for (const w of rows) { if (!(w.alpha > 0)) w.psi = ev.psiE; else w.psi = Math.max(0, w.psi); }
  ev.belly = find(w => w.t > ev.mach1 && w.alpha > 89 * DEG) || ev.mach1 + 20;
  ev.turn0 = (ev.burn1 || 10) + 60;                // obrót do pozycji wejścia (po hamowaniu)
  return { rows, land, ev, store, vTrack, wT, thShift, quint };
}
