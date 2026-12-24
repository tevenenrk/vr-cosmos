// Lot do lądowania na Marsie (jak Curiosity i Perseverance, trochę uproszczony): wejście w atmosferę 5,6 km/s, spadochron
// naddźwiękowy, odrzucenie osłony, silniki i przyziemienie. Całkowanie co 0,05 s w płaszczyźnie toru, grawitacja kulista.
export const RMARS = 3389500, MUM = 4.2828e13;
export const rhoMars = h => 0.0165 * Math.exp(-Math.max(h, 0) / 10600);       // gęstość powietrza [kg/m³] – ok. 1% ziemskiej
const M0 = 3300, CDA = 1.5 * 15.9, CHUTE = 0.62 * 363;                         // masa, opór kapsuły Ø 4,5 m, spadochron Ø 21,5 m

export function computeFlight() {
  const h = 0.05, rows = [], ev = { entry: 0 };
  let r = RMARS + 125e3, th = 0, g0 = -15.2 * Math.PI / 180, vr = 5600 * Math.sin(g0), vt = 5600 * Math.cos(g0), t = 0, st = 0, m = M0, open = 0, gMax = 0, qMax = 0, thr = 0;
  while (t < 900) {
    const alt = r - RMARS, v = Math.hypot(vr, vt), rho = rhoMars(alt), g = MUM / (r * r), q = 0.5 * rho * v * v;
    // etapy: 0 – kapsuła, 1 – spadochron, 2 – silniki, 3 – na gruncie
    if (st === 0 && t > 60 && v < 420) { st = 1; ev.chute = t; }
    if (st === 1) open = Math.min(1, (t - ev.chute) / 1.2);
    if (st === 1 && ev.shield === undefined && v < 170) { ev.shield = t; m -= 440; }
    if (st === 1 && alt < 1900) { st = 2; ev.sep = t; m -= 900; }
    if (st === 2 && alt <= 0.02) { ev.land = t; rows.push([t, r, th, 0, 0, 0, 3, 1, 0, 0]); break; }
    let ar = 0, at = 0, load = 0, tilt = 0; thr = 0;
    if (st < 2) {
      const D = q * (CDA + (st === 1 ? CHUTE * open * open : 0)) / m, L = st === 0 ? 0.24 * D * (alt < 40e3 && vr > -350 ? 0.35 : 1) : 0;
      ar = -D * vr / v + L * vt / v; at = -D * vt / v - L * vr / v; load = Math.hypot(ar, at) / 9.81;
    } else {                                                                  // silniki: profil prędkości √(2·a·h), a przy gruncie 0,75 m/s
      const want = -Math.max(0.75, Math.min(90, Math.sqrt(2 * 1.75 * Math.max(0, alt - 12)) + 0.75));
      ar = Math.max(-1, Math.min(13, (want - vr) * 1.6 + g - vt * vt / r + (alt > 12 ? 1.75 * (vr < -2 ? 1 : 0) : 0))); at = Math.max(-3.2, Math.min(3.2, -vt * 0.35));
      if (t < ev.sep + 1) { ar *= t - ev.sep; at *= t - ev.sep; } tilt = Math.atan2(at, Math.max(ar, 1)); thr = Math.hypot(ar, at) * m / 25000; load = Math.hypot(ar, at) / 9.81;
    }
    if (load > gMax) { gMax = load; ev.maxG = t; } if (st === 0 && Math.sqrt(rho) * v ** 3 > qMax) { qMax = Math.sqrt(rho) * v ** 3; ev.heat = t; }
    rows.push([t, r, th, vr, vt, load, st, open, tilt, thr]);
    vr += (ar + vt * vt / r - g) * h; vt += (at - vr * vt / r) * h; r += vr * h; th += vt / r * h; t += h;
  }
  ev.gMax = gMax; ev.end = t + 8; const thEnd = th;
  // stan w chwili t: x – droga po powierzchni do miejsca lądowania (ujemna przed), y – wysokość
  const at = tt => { const k = Math.max(0, Math.min(rows.length - 1.001, tt / h)), i = Math.floor(k), f = k - i, a = rows[i], b = rows[i + 1] || a, q = j => a[j] + (b[j] - a[j]) * f; return { t: tt, r: q(1), a: q(2) - thEnd, h: q(1) - RMARS, vr: q(3), vt: q(4), v: Math.hypot(q(3), q(4)), load: tt >= ev.land ? 0.379 : q(5), st: tt >= ev.land ? 3 : a[6], open: q(7), tilt: q(8), thr: tt >= ev.land ? 0 : q(9) }; };
  return { ev, at };
}
