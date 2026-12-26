// Tor lotu rakiety dwustopniowej na niską orbitę (ok. 200 km, nachylenie jak ISS).
// Prosty, ale fizyczny model: ciąg zależny od ciśnienia, ubywanie paliwa, opór powietrza,
// grawitacja i obrót Ziemi. Liczony raz przy wejściu do trybu (ułamek sekundy), potem tylko odczytywany.
// Bez three.js – plik da się sprawdzić w Node.

export const R_EARTH = 6371000;           // [m]
export const MU = 3.986004418e14;         // GM Ziemi [m³/s²]
const G0 = 9.80665;
const H_ATM = 8500;                       // wysokość skali atmosfery [m]
const RHO0 = 1.225;                       // gęstość powietrza przy ziemi [kg/m³]

// Rakieta (własny, typowy projekt dwustopniowy z kapsułą załogową; liczby rzędu prawdziwych rakiet tej klasy)
export const ROCKET = {
  s1: { dry: 25600, prop: 411000, reserve: 21000, fVac: 8.227e6, fSL: 7.607e6, ispVac: 311 },   // 9 silników
  s2: { dry: 4000, prop: 107500, fVac: 0.981e6, ispVac: 348 },                                   // 1 silnik próżniowy
  payload: 11500,                          // kapsuła z załogą i bagażnikiem (lżejsza: na zachód Ziemia nie pomaga)
  area: 10.5, cd: 0.32,                    // przekrój i współczynnik oporu
  gMax: 3.9,                               // dławienie silników, żeby nie przekroczyć ~4 g
};
export const LAUNCH = { lat: 54.2013, lon: 15.6970, az: 270 };  // stanowisko nad Bałtykiem, 9 km od Kołobrzegu; kurs na zachód, pod prąd obrotu Ziemi (nachylenie orbity 126°)
export const T_START = -10;               // odliczanie od T−10 s
export const T_ORB = 640;                 // dotąd tor liczony gęsto (start); dalej swobodny lot po orbicie
export const T_END = 5960;                // prawie całe okrążenie: na końcu przelot nad Ukrainą, Polską i Danią
export const OMEGA_E = 7.2921159e-5;

// Domyślne parametry sterowania (dobrane tak, by trafić na orbitę ok. 200 km przy SECO ≈ T+9 min)
export const STEER = { tVert: 9, kick: 2.8, kickDur: 12, maxQThrottle: 0.72, qT0: 58, qT1: 86, tanA: 0.36, tanB: 0.0007, targetH: 200000 };

export function computeFlight(steer = STEER, dt = 0.02, store = 0.25) {
  const R = ROCKET, s1 = R.s1, s2 = R.s2;
  const vTrack = 465.1 * Math.cos(LAUNCH.lat * Math.PI / 180) * Math.sin(LAUNCH.az * Math.PI / 180);   // prędkość obrotu Ziemi wzdłuż kursu
  // stan w układzie inercjalnym (płaszczyzna toru): r, θ, vr, vt
  let r = R_EARTH, th = 0, vr = 0, vt = vTrack, t = 0;
  let stage = 1, m = s1.dry + s1.prop + s2.dry + s2.prop + R.payload, prop1 = s1.prop, prop2 = s2.prop;
  let tMECO = null, tSep = null, tSES = null, tSECO = null, maxQ = 0, tMaxQ = 0, sesState = null;
  const rows = [];
  const ev = {};
  let nextStore = 0, lastAccel = 0, thr = 1, phi = Math.PI / 2;
  const g0Row = () => rows.push({ t: 0, r, th, vr, vt, m, thr: 0, acc: 0, q: 0, phi: Math.PI / 2, stage: 1, gLoad: 1, fuel1: 1, fuel2: 1 });
  g0Row();
  nextStore = store;
  while (t < T_ORB) {
    const h = r - R_EARTH;
    const rho = RHO0 * Math.exp(-h / H_ATM), pRatio = Math.exp(-h / H_ATM);
    // prędkość względem powietrza (atmosfera obraca się z Ziemią)
    const vAirT = vt - vTrack * r / R_EARTH, vAir = Math.hypot(vr, vAirT);
    const q = 0.5 * rho * vAir * vAir;
    if (q > maxQ && stage === 1) { maxQ = q; tMaxQ = t; }
    const gamma = Math.atan2(vr, vAirT);        // kąt toru względem lokalnego poziomu (względem powietrza)
    // kierunek ciągu (kąt nad lokalnym poziomem)
    let F = 0, mdot = 0;
    if (stage === 1 && tMECO === null) {
      if (t < steer.tVert) phi = Math.PI / 2;
      else if (t < steer.tVert + steer.kickDur) phi = Math.PI / 2 - steer.kick * Math.PI / 180 * (t - steer.tVert) / steer.kickDur;
      else phi = gamma;                          // zakręt grawitacyjny: ciąg wzdłuż prędkości
      const fFull = s1.fVac - (s1.fVac - s1.fSL) * pRatio;
      thr = (t > steer.qT0 && t < steer.qT1) ? steer.maxQThrottle : 1;   // „wiadro Max Q”: dławienie w najgęstszym powietrzu
      // ograniczenie przeciążenia
      const aLim = R.gMax * G0;
      if (fFull * thr / m > aLim) thr = aLim * m / fFull;
      F = fFull * thr;
      mdot = s1.fVac * thr / (s1.ispVac * G0);
      prop1 -= mdot * dt;
      if (prop1 <= s1.reserve) { tMECO = t; ev.MECO = t; }
    } else if (stage === 1) {
      F = 0;
      if (t >= tMECO + 3) {            // rozdzielenie stopni
        stage = 2; tSep = t; ev.SEP = t;
        m = s2.dry + s2.prop + R.payload;
      }
    } else if (stage === 2 && tSES === null) {
      if (t >= tSep + 7.5) { tSES = t; ev.SES = t; sesState = { r, vr, vt }; }
    }
    if (stage === 2 && tSES !== null && tSECO === null) {
      phi = Math.atan(steer.tanA - steer.tanB * (t - tSES));
      thr = 1;
      const aLim = R.gMax * G0;
      if (s2.fVac / m > aLim) thr = Math.max(0.4, aLim * m / s2.fVac);
      F = s2.fVac * thr;
      mdot = F / (s2.ispVac * G0);
      prop2 -= mdot * dt;
      // koniec pracy: orbita osiągnęła perygeum ≥ celu (albo zabrakło paliwa)
      const v2 = vr * vr + vt * vt, en = v2 / 2 - MU / r, hAng = r * vt;
      const a = -MU / (2 * en), e = Math.sqrt(Math.max(0, 1 + 2 * en * hAng * hAng / (MU * MU)));
      const peri = a * (1 - e) - R_EARTH;
      if (peri >= steer.targetH - 1000 || prop2 <= 0) { tSECO = t; ev.SECO = t; F = 0; mdot = 0; ev.peri = peri; ev.apo = a * (1 + e) - R_EARTH; }
    }
    if (stage === 1 && tMECO === null && t < 0) F = 0;
    // przyspieszenia
    const aT = F / m;
    const drag = vAir > 1 ? q * R.cd * R.area / m : 0;
    const ar = aT * Math.sin(phi) - drag * vr / Math.max(vAir, 1) - MU / (r * r) + vt * vt / r;
    const at = aT * Math.cos(phi) - drag * vAirT / Math.max(vAir, 1) - vr * vt / r;
    lastAccel = aT;
    // przeciążenie odczuwane = |a − g| ≈ ciąg + opór
    const gLoad = Math.hypot(aT * Math.cos(phi) - drag * vAirT / Math.max(vAir, 1), aT * Math.sin(phi) - drag * vr / Math.max(vAir, 1)) / G0;
    vr += ar * dt; vt += at * dt;
    r += vr * dt; th += vt / r * dt;
    m -= mdot * dt;
    if (r < R_EARTH) { r = R_EARTH; vr = Math.max(0, vr); }
    t += dt;
    if (t >= nextStore - 1e-9) {
      nextStore += store;
      rows.push({ t, r, th, vr, vt, m, thr: F > 0 ? thr : 0, acc: aT, q, phi, stage, gLoad: F > 0 || drag > 0.05 ? gLoad : 0,
        fuel1: Math.max(0, (prop1 - s1.reserve) / (s1.prop - s1.reserve)), fuel2: Math.max(0, prop2 / s2.prop), gamma });
    }
  }
  // swobodny lot (sama grawitacja), zapis co 5 s
  const coast = [], last = rows[rows.length - 1], c0 = last.t;
  for (let k = 0, hh = 0.25; c0 + k * 5 <= T_END + 5; k++) {
    coast.push({ ...last, t: c0 + k * 5, r, th, vr, vt, thr: 0, acc: 0, q: 0, gLoad: 0 });
    for (let i = 0; i < 20; i++) { vr += (vt * vt / r - MU / (r * r)) * hh; const r0 = r; r += vr * hh; vt *= r0 / r; th += vt / r * hh; }
  }
  ev.maxQ = tMaxQ; ev.maxQkPa = maxQ / 1000;
  return { rows, coast, ev, store, vTrack };
}
