// Tryb „Orbita”: patrzysz na Ziemię z wysokości stacji kosmicznej (ok. 410 km, nachylenie orbity 51,6° – jak ISS)
// i oglądasz zjawiska, które z orbity wyglądałyby najbardziej niezwykle:
//   • zorza polarna (subburza nad Kanadą),
//   • erupcja wulkanu Hunga Tonga (15 I 2022) – kolumna do 57 km, parasol, pioruny, fala ciśnienia,
//   • wybuch jądrowy 1 Mt i 50 Mt (Car-bomba) w powietrzu nad bezludną tajgą – błysk, kula ognista, grzyb, fala, pożary,
//   • spokojny przelot nad Europą i Polską,
//   • uderzenie planetoidy: Chicxulub (66 mln lat temu) i krater Ries w Bawarii (15 mln lat temu) – wejście w atmosferę, pióropusz, skały na torach Keplera, krater, tsunami,
//   • eksperyment myślowy: zatrzymany Księżyc spada na Ziemię – swobodny spadek, zderzenie, ognista fala na całej planecie.
// Rozmiary i czasy zjawisk są liczone z praw skalowania i pomiarów (opisane przy funkcjach modeli).
//
// Układy współrzędnych jak w trybie „Start rakiety”:
//  • ECEF – związany z Ziemią (podwójna precyzja w JS),
//  • „miejsce” – lokalny układ przy zdarzeniu: x = wschód, y = góra, z = południe [m] (grupa `world`),
//  • użytkownik – grupa `anchor` w miejscu oczu; świat przesuwamy tak, żeby wybrany punkt widzenia wypadał w oczach.
import { $t, LOCALE } from '../lang/lang.js';
import * as THREE from 'three';
import { createVolClouds } from './volcloud.js';
import { createBlastGround } from './blast-ground.js';
import { createSound } from './sound.js';
import { createEjecta, frontTable } from './ejecta.js';
import { createEarth, REGIONS, FILM, ecef, enu, sunDir, sunTransmittance, R_EARTH, SUN_I } from './earth.js';

const DEG = Math.PI / 180;
const OMEGA_E = 7.2921159e-5;            // obrót Ziemi [rad/s]
const MU = 3.986004418e14;               // stała grawitacyjna Ziemi [m³/s²]
const H_ISS = 410e3, INC = 51.64;        // wysokość i nachylenie orbity
const G0 = 9.81, KT = 4.184e12;          // przyspieszenie ziemskie, kilotona TNT [J]
const VIEWS = [$t('Kopuła'), $t('Nad'), $t('Z boku'), $t('Z bliska'), $t('Satelita')];
const VIEW_KEYS = [null, 'over', 'side', 'low', 'sat'];
const SPEEDS = [0.25, 0.5, 1, 2, 5, 10, 30, 100, 300];
const SPEED_LABELS = ['×¼', '×½', '×1', '×2', '×5', '×10', '×30', '×100', '×300'];
const COMFORT = 22 * DEG;                // cel widoku ok. 22° pod linią wzroku – wygodnie w goglach

const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vmul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = a => Math.hypot(a[0], a[1], a[2]);
const vnorm = a => vmul(a, 1 / vlen(a));
const vlin = (a, s, b, t) => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];
const rotZ = (a, e) => { const c = Math.cos(e), s = Math.sin(e); return [a[0] * c - a[1] * s, a[0] * s + a[1] * c, a[2]]; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fmt = (v, d = 0) => v.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
const km = (m, d) => fmt(m / 1000, d === undefined ? (m < 10000 ? 1 : 0) : d) + ' km';
function fmtT(t) {
  const s = Math.abs(t), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = Math.floor(s % 60);
  return (t < 0 ? 'T−' : 'T+') + (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0');
}
// punkt odległy o `dist` [m] od (lat, lon) w kierunku azymutu `az` (od północy na wschód) – kierunek jednostkowy ECEF
function destDir(lat, lon, azDeg, dist) {
  const B = enu(lat, lon), a = azDeg * DEG, d = dist / R_EARTH;
  return vlin(B.up, Math.cos(d), vlin(B.north, Math.cos(a), B.east, Math.sin(a)), Math.sin(d));
}
const llOf = u => [Math.asin(clamp(u[2], -1, 1)) / DEG, Math.atan2(u[1], u[0]) / DEG];
// barwa ciała o temperaturze T [K] (przybliżenie krzywej Plancka), jasność znormalizowana do najjaśniejszej składowej
function kelvinRGB(T) {
  const t = T / 100;
  let r, g, b;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
  else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); b = 255; }
  r = clamp(r, 0, 255); g = clamp(g, 0, 255); b = clamp(b, 0, 255);
  const m = Math.max(r, g, b, 1);
  return [r / m, g / m, b / m];
}
// jasność (w jednostkach sceny) świecącego ciała o temperaturze T – w świetle widzialnym (ok. 550 nm, prawo Wiena),
// odniesiona do Słońca (5800 K, jasność tarczy ≈ SUN_I / 6,8·10⁻⁵ sr); dla 2000 K już tylko 1/5000 jasności Słońca
const glowL = T => Math.min(4e4, SUN_I / 6.8e-5 * Math.exp(26160 / 5800 - 26160 / Math.max(T, 300)));
// jaka część mocy cieplnej świeci tak, że oświetla otoczenie (dla gorącej kuli ~ cała, dla stygnącej – mało)
const visFrac = T => Math.min(1, Math.exp(26160 / 6500 - 26160 / Math.max(T, 300)));
// moc promieniowania kuli ognistej: główny impuls cieplny ~ x²·e^(2(1−x)), x = t / t_max (całka = e²/4 · t_max)
const pulse = x => x <= 0 ? 0 : x * x * Math.exp(2 * (1 - x));

// ===================================================================== modele zjawisk
// Wybuch jądrowy w powietrzu (Glasstone & Dolan, „The Effects of Nuclear Weapons”; skalowanie z mocą W [kt]).
function nukeModel(W, big) {
  const M = {
    W, hb: big ? 4000 : 2400,                       // wysokość wybuchu [m]
    Rmax: 60 * Math.pow(W, 0.4),                    // największy promień kuli ognistej: 1 Mt ≈ 0,95 km, 50 Mt ≈ 4,6 km
    tm: 0.0417 * Math.pow(W, 0.44),                 // chwila najsilniejszego świecenia: 1 Mt ≈ 0,9 s, 50 Mt ≈ 4,9 s
    Eth: 0.35 * W * KT, Eb: 0.5 * W * KT,           // energia promieniowania cieplnego / fali uderzeniowej
    top: big ? 64000 : 20000, bot: big ? 36000 : 12500, Rc: big ? 47000 : 10500,   // ustabilizowana chmura po ok. 10 min
    tau: big ? 170 : 150,                           // tempo wznoszenia chmury
    rBurn: big ? 57000 : 11000,                     // zasięg oparzeń III stopnia / zapalenia lasu
    r2psi: 12000 * Math.cbrt(W / 1000),             // nadciśnienie ok. 14 kPa – wybite szyby, połamane gałęzie
    r5psi: 7000 * Math.cbrt(W / 1000),              // ok. 35 kPa – drzewa i budynki powalone
  };
  M.Pmax = M.Eth / (1.847 * M.tm);
  // promień fali uderzeniowej: Sedow–Taylor R = 1,03·(E t²/ρ)^(1/5), a gdy zwolni do ok. 380 m/s – dalej z prędkością dźwięku
  const A = 1.03 * Math.pow(M.Eb / 1.2, 0.2);
  M.t1 = Math.pow(0.4 * A / 380, 1 / 0.6); M.R1 = A * Math.pow(M.t1, 0.4);
  M.shock = t => t <= 0 ? 0 : t < M.t1 ? A * Math.pow(t, 0.4) : M.R1 + 345 * (t - M.t1);
  M.zc = t => M.hb + ((M.top + M.bot) / 2 - M.hb) * (1 - Math.exp(-Math.max(0, t) / M.tau));
  M.rc = t => M.Rmax + (M.Rc - M.Rmax) * (1 - Math.exp(-Math.max(0, t) / 200)) + M.Rc * 0.0025 * Math.max(0, t - 600) / 10;
  M.hc = t => M.rc(t) * (1 + ((M.top - M.bot) / 2 / M.Rc - 1) * smooth(3 * M.tm, 240, t));
  M.fb = t => M.Rmax * Math.min(1, Math.pow(Math.max(t, 0) / M.tm, 0.4));
  M.power = t => M.Pmax * pulse(t / M.tm) + M.Pmax * 0.003 * Math.exp(-Math.max(0, t) / (40 * M.tm)) * smooth(0, M.tm, t);
  M.temp = t => 900 * Math.exp(-Math.max(0, t) / (60 * M.tm)) + 7200 * Math.pow(pulse(t / M.tm), 0.2);
  return M;
}
// Erupcja Hunga Tonga (Proud i in. 2022; Carr i in. 2022; Wright i in. 2022): kolumna do ok. 57 km w ok. 20–30 min,
// parasol na ok. 30–35 km rosnący jak t^(2/3) do ok. 600 km średnicy po godzinie, fala Lamba ok. 318 m/s, do ok. 2600 piorunów/min.
const volcano = {
  H(t) {
    if (t <= 0) return 0;
    let h = 57500 * (1 - Math.exp(-t / 420));
    h -= 19000 * smooth(2400, 4200, t);
    return h - 6000 * smooth(4200, 5400, t);
  },
  Ru: t => t < 180 ? 0 : 300e3 * Math.pow((t - 180) / 3600, 2 / 3),
  lamb: t => Math.max(0, 318 * t),
  tsunami: t => Math.max(0, 200 * t),
  bolts: t => 45 * smooth(300, 1300, t) * (1 - 0.75 * smooth(3000, 5400, t)),    // wyładowań na sekundę
};
// Uderzenie planetoidy. Średnica L [m], gęstość, prędkość, skąd (azymut) i pod jakim kątem; Dt / Df – krater przejściowy i końcowy (z badań geologicznych,
// zgodne z prawem skalowania Collins, Melosh i Marcus 2005). Rozmiary kuli i pióropusza rosną jak E^(1/3) (skalowanie wybuchów).
function impactModel({ L, rho, v, az, elev, Dt, Df, water }) {
  const E = Math.PI / 12 * rho * L ** 3 * v * v, k = Math.cbrt(E / 4e23), To = 0.8 * Math.sqrt(Dt / G0), Tc = 4 * Math.sqrt(Df / G0), Eair = 0.05 * E;
  const A = 1.03 * Math.pow(Eair / 1.2, 0.2), t1 = Math.pow(0.4 * A / 380, 1 / 0.6);
  const M = {
    L, v, az, elev, water, E, k, To, Tc, Dt, Df, r: L / 2, vmax: 2500 * Math.sqrt(Dt / 100e3),
    crater: t => t <= 0 ? 0 : t < To ? Dt / 2 * Math.pow(t / To, 0.355) : Dt / 2 + (Df - Dt) / 2 * smooth(To, To + Tc, t),       // otwieranie r ~ t^0,355, potem zapadanie ścian
    depth: t => t <= 0 ? 0 : Dt * 0.3 * Math.min(1, Math.pow(t / (To * 0.45), 0.4)) * (1 - 0.95 * smooth(To * 0.9, To + Tc * 0.6, t)),
    plume: t => t <= 0 ? 0 : Math.min(3.2e6 * Math.sqrt(k), 9500 * t / Math.pow(1 + t / (90 * k), 0.35)),   // pióropusz pary skalnej ucieka w próżnię, potem rzednie
    base: t => Math.max(M.crater(t), G0 * t * t / 2),              // gdzie właśnie spada wyrzucona skała (rzut ukośny pod 45°)
    shock: t => t <= 0 ? 0 : t < t1 ? A * Math.pow(t, 0.4) : A * Math.pow(t1, 0.4) + 345 * (t - t1),       // fala w powietrzu: Siedow–Taylor, potem prędkość dźwięku
    seismic: t => Math.max(0, Math.min(Math.PI * R_EARTH, 3700 * t)),                                       // fale powierzchniowe trzęsienia ziemi
    tsunami: t => t <= 0 ? 0 : Dt * 0.6 + (t < 7000 ? 150 * t : 1.05e6 + 200 * (t - 7000)),                 // √(g·h): płytka zatoka, potem ocean
    power: t => t <= 0 ? 0 : k * k * (5.4e20 * pulse(t / (3 * k)) + 2e19 * Math.exp(-t / (60 * k)) + 1e18 * Math.exp(-t / (600 * k))),
    temp: t => 900 + 8300 * Math.exp(-Math.max(0, t) / (11 * k)) + 900 * Math.exp(-Math.max(0, t) / (80 * k)),   // rozprężając się, para skalna szybko stygnie
    magnitude: 0.67 * Math.log10(E) - 5.87,
  };
  M.front = frontTable(Dt / 2);
  return M;
}
const IMPACTS = {
  impact: impactModel({ L: 11000, rho: 2900, v: 20000, az: 45, elev: 60, Dt: 100e3, Df: 180e3, water: true }),        // Chicxulub: E ≈ 4·10²³ J
  ries: impactModel({ L: 1500, rho: 2700, v: 20000, az: 250, elev: 30, Dt: 12e3, Df: 24e3, water: false }),            // Ries: Stöffler i in. 2002, 2013
};

// Spadający Księżyc (eksperyment myślowy): Księżyc traci prędkość orbitalną i spada prosto na Ziemię.
// Spadek radialny w problemie dwóch ciał (parametr η): r = r₀(1 + cos η)/2, t = √(r₀³/8μ)·(η + sin η), μ = G(M + m).
// Po zetknięciu (r = R_Z + R_K, v ≈ 9,9 km/s) – model przybliżony, wzorowany na symulacjach wielkich zderzeń (SPH):
// Księżyc wbija się i rozpłaszcza w ok. 10–20 min, a stopiona i odparowana skała rozlewa się po całej Ziemi w ok. 3–4 h.
const moonFall = (() => {
  const mu = MU * (1 + 0.0123), RM = 1737.4e3, M = 7.342e22, r0 = 384400e3, rc = R_EARTH + RM;
  const K = Math.sqrt(r0 ** 3 / (8 * mu)), tOf = e => K * (e + Math.sin(e));
  const tc = tOf(Math.acos(2 * rc / r0 - 1));
  let eLast = 2.5; const T1 = 1.9e6 ** 2 / (2 * R_EARTH * RM / rc * 9870);
  const o = {
    RM, M, r0, rc, mu,
    r(t) {                                               // odległość środków [m]; t względem zetknięcia
      if (t >= 0) return rc;
      const ta = tc + t; let e = eLast;
      for (let i = 0; i < 30; i++) { const de = (tOf(e) - ta) / (K * (1 + Math.cos(e))); e = clamp(e - de, 0, Math.PI - 1e-9); if (Math.abs(de) < 1e-12) break; }
      eLast = e;
      return r0 * (1 + Math.cos(e)) / 2;
    },
    v: r => Math.sqrt(2 * mu * (1 / r - 1 / r0)),
    // po zderzeniu: zagłębienie spodu Księżyca, spłaszczenie, ognista fala (droga po powierzchni), temperatury
    pen: t => t <= 0 ? 0 : 9870 * 290 * (1 - Math.exp(-t / 290)),
    squash: t => smooth(300, 2400, t),
    // promień styku dwóch kul wbijających się w siebie: a = √(2·R_z·v·t), R_z = R_Z·R_K/(R_Z + R_K); stamtąd tryska stopiona skała
    contact: t => t <= 0 ? 0 : Math.min(Math.sqrt(2 * R_EARTH * RM / rc * 9870 * t), 1.9e6),
    front: t => t <= 0 ? 0 : t < T1 ? o.contact(t) : Math.min(Math.PI * R_EARTH, 1.9e6 + 4000 * (t - T1) / (1 + (t - T1) / 7200)),
    tHot: t => 1700 + 2300 * Math.exp(-Math.max(0, t) / 900),      // świecąca skała (Księżyc, krater)
    tSheet: t => 1500 + 700 * Math.exp(-Math.max(0, t) / 3000),     // para skalna nad ognistą falą
  };
  o.vc = o.v(rc); o.E = 0.5 * M * o.vc * o.vc;
  return o;
})();

// ===================================================================== scenariusze
const ORDER = [6, 0, 1, 2, 3, 7, 4, 5];           // kolejność przycisków w menu
const SCEN = [
  {
    id: 'aurora', name: $t('Zorza polarna'), short: $t('Zorza'), place: $t('nad Kanadą, noc'),
    site: { lat: 55.5, lon: -96 }, pass: { lat: 51.2, lon: -98, asc: true }, tPass: 600,
    t0: 0, t1: 1500, tau: 1e6, speed: 5, night: true, clear: 1, sun: { day: [30, 160], night: [-48, 0] },
    expo: { day: 0.34, night: 3.2 }, look: 160e3,
    views: { over: { d: 380e3, az: 190, h: H_ISS }, side: { d: 1500e3, az: 180, h: H_ISS }, low: { d: 330e3, az: 180, h: 2, sub: $t('z ziemi') }, sat: { d: 1700e3, az: 170, h: 4500e3, site: [63, -95] } },
    events: [
      { t: 0, bar: $t('Łuk'), title: $t('Spokojny łuk zorzy'), text: $t('Na północy świeci zielony łuk. Elektrony z wiatru słonecznego, prowadzone przez pole magnetyczne Ziemi, wpadają w atmosferę i na wysokości ok. 100 km pobudzają tlen – ten świeci na zielono (557,7 nm).') },
      { t: 200, mark: true, title: $t('Poświata nocnego nieba'), text: $t('Cienka zielonkawa linia nad brzegiem Ziemi to poświata (airglow): atomy tlenu ok. 95 km nad ziemią świecą słabo całą noc, oddając energię pochłoniętą za dnia. Najlepiej widać ją z boku, wzdłuż warstwy.') },
      { t: 420, bar: $t('Subburza'), title: $t('Początek subburzy'), text: $t('Pole magnetyczne po nocnej stronie Ziemi nagle się „przełącza” i uwalnia zgromadzoną energię. Najniższy łuk gwałtownie jaśnieje i zaczyna falować.') },
      { t: 520, title: $t('Kurtyny i promienie'), text: $t('Zorza rozpada się na kurtyny i promienie biegnące wzdłuż linii pola magnetycznego (prawie pionowo). Dolny brzeg bywa różowofioletowy (azot), a góra czerwona – to tlen na wysokości 200–300 km, czyli tam, gdzie leci stacja.') },
      { t: 750, mark: true, title: $t('Rozszerzanie ku biegunowi'), text: $t('Kurtyny przesuwają się na północ, a wzdłuż owalu zorzy na zachód biegnie jasne zawinięcie z prędkością kilku km/s.') },
      { t: 950, bar: $t('Pulsowanie'), title: $t('Zorza pulsująca'), text: $t('Po burzy zostają rozmyte plamy, które gasną i zapalają się co kilka–kilkanaście sekund. Elektrony „wysypują się” z magnetosfery pod wpływem fal w plazmie.') },
      { t: 1300, title: $t('Uspokojenie'), text: $t('Burza magnetyczna słabnie, kurtyny gasną. Owal zorzy otacza biegun magnetyczny na stałe – z orbity widać go prawie każdej nocy.') },
    ],
  },
  {
    id: 'volcano', name: $t('Wulkan Hunga Tonga'), short: $t('Wulkan'), place: $t('Pacyfik, 15 I 2022, popołudnie'),
    site: { lat: -20.55, lon: -175.39 }, pass: { lat: -16.6, lon: -179.2, asc: true }, tPass: 1200,
    region: REGIONS.tonga, fine: REGIONS.tongaisl,
    t0: -30, t1: 5400, tau: 600, speed: 30, night: false, clear: 60e3, sun: { day: [22, 248], night: [-35, 260] },
    expo: { day: 0.34, night: 3.4 }, look: 25e3,
    views: { over: { d: 420e3, az: 300, h: H_ISS }, side: { d: 400e3, az: 330, h: 130e3 }, low: { d: 260e3, az: 290, h: 11000, sub: $t('z samolotu') }, sat: { d: 900e3, az: 320, h: 4000e3 } },
    events: [
      { t: -30, title: $t('Wulkan pod wodą'), text: $t('Hunga Tonga–Hunga Haʻapai to wulkan prawie całkiem pod wodą, ok. 65 km od stolicy Tonga. 15 stycznia 2022 o 17:14 czasu miejscowego nastąpił najsilniejszy wybuch od ponad stu lat.') },
      { t: 0, bar: $t('Wybuch'), title: $t('Wybuch'), text: $t('Magma zetknęła się z wodą morską. Woda zamienia się w parę w ułamku sekundy i rozrywa magmę na drobny popiół – energia wybuchu to kilkadziesiąt megaton.') },
      { t: 60, mark: true, title: $t('Fala ciśnienia'), text: $t('Rozchodzi się fala ciśnienia (fala Lamba, ok. 1150 km/h). Kilka razy okrążyła Ziemię, zapisały ją barometry na całym świecie, także w Polsce. Gołym okiem prawie jej nie widać – przycisk „Ciśnienie” pokazuje ją kolorem.') },
      { t: 300, title: $t('Kolumna erupcyjna'), text: $t('Gorąca mieszanina pary, popiołu i gazów pędzi w górę z prędkością ok. 100–200 m/s, zasysając otaczające powietrze.') },
      { t: 900, mark: true, title: 'Tsunami', text: $t('Fale tsunami zalały wybrzeża Tonga (miejscami 15–20 m). Fala ciśnienia wzbudziła też małe tsunami po drugiej stronie Pacyfiku, a nawet na Morzu Karaibskim.') },
      { t: 1300, bar: '57 km', title: $t('Rekordowa wysokość'), text: $t('Szczyt chmury sięga ok. 57 km – aż do mezosfery. Nigdy wcześniej nie zmierzono tak wysokiej chmury wulkanicznej.') },
      { t: 1800, bar: $t('Parasol'), title: $t('Parasol i pioruny'), text: $t('Na wysokości ok. 30–35 km chmura rozpływa się na boki jak parasol, szybciej niż wieje wiatr. W środku cząstki popiołu i lodu ocierają się i elektryzują – było nawet 2600 piorunów na minutę, najwięcej kiedykolwiek zmierzonych.') },
      { t: 3600, title: $t('Godzinę później'), text: $t('Parasol ma ok. 600 km średnicy i rzuca ogromny cień. Do stratosfery trafiło ok. 150 mln ton pary wodnej (ok. 10% więcej wody niż zwykle) – dlatego, inaczej niż po innych wybuchach, klimat się prawie nie ochłodził.') },
    ],
  },
  {
    id: 'nuke1', name: $t('Wybuch 1 Mt'), short: $t('Bomba 1 Mt'), place: $t('nad zaśnieżoną, bezludną tajgą'), W: 1000,
    site: { lat: 58.5, lon: 98 }, pass: { lat: 51.5, lon: 94.5, asc: true }, tPass: 150,
    region: REGIONS.siberia,
    t0: -20, t1: 1500, tau: 40, speed: 1, night: false, clear: 110e3, sun: { day: [27, 165], night: [-30, 340] },
    expo: { day: 0.34, night: 3.4 }, look: 10e3,
    views: { over: { d: 200e3, az: 245, h: H_ISS }, side: { d: 52e3, az: 215, h: 20e3 }, low: { d: 22e3, az: 200, h: 2, ground: true, sub: $t('z ziemi') }, sat: { d: 400e3, az: 220, h: 2000e3 } },
    events: [
      { t: -20, title: $t('Przed wybuchem'), text: $t('Próbny wybuch bomby o mocy 1 megatony (ok. 70 razy silniejszej niż w Hiroszimie) – w powietrzu, 2,4 km nad bezludną tajgą. Takiej mocy było wiele głowic z czasów zimnej wojny.') },
      { t: 0, bar: $t('Błysk'), title: $t('Błysk'), text: $t('W ułamku sekundy powstaje kula ognista gorętsza niż powierzchnia Słońca. Z orbity to oślepiający punkt; na chwilę rozjaśnia chmury i ziemię na setki kilometrów.') },
      { t: 1, title: $t('Kula ognista'), text: $t('Kula rośnie do ok. 1 km promienia. Promieniowanie cieplne trwa kilka sekund i podpala las w promieniu ok. 10 km; oparzenia trzeciego stopnia do ok. 11 km.') },
      { t: 6, mark: true, title: $t('Fala uderzeniowa'), text: $t('Fala uderzeniowa biegnie szybciej niż dźwięk. Po ok. 20 s ma ok. 7 km promienia – tam kładzie drzewa jak zapałki; szyby pękałyby nawet 20 km dalej. W chmurach widać jej pierścień.') },
      { t: 25, title: $t('Kula się wznosi'), text: $t('Gorące powietrze wznosi się jak balon (ok. 100 m/s) i zasysa pył z ziemi – rośnie trzon. Rdzawobrązowy kolor nadają tlenki azotu powstałe w żarze.') },
      { t: 120, bar: $t('Grzyb'), title: $t('Grzyb atomowy'), text: $t('Kula zamienia się w wirujący pierścień (torus) – kapelusz grzyba. Para wodna się skrapla, więc chmura bieleje.') },
      { t: 600, bar: '10 min', title: $t('Chmura ustabilizowana'), text: $t('Po ok. 10 min szczyt sięga ok. 20 km (stratosfera), a kapelusz ma ok. 20 km szerokości. Wiatr powoli ją rozwiewa.') },
      { t: 900, title: $t('Pożary'), text: $t('Pożary łączą się w jeden ogromny pożar. Dym widać z orbity, a w nocy – łunę. Na tym polega też groźba „zimy jądrowej”: sadza z wielu takich pożarów zasłoniłaby Słońce.') },
    ],
  },
  {
    id: 'nuke50', name: $t('Car-bomba 50 Mt'), short: $t('Car-bomba'), place: $t('nad zaśnieżoną, bezludną tajgą'), W: 50000,
    site: { lat: 58.5, lon: 98 }, pass: { lat: 51.5, lon: 94.5, asc: true }, tPass: 240,
    region: REGIONS.siberia,
    t0: -20, t1: 1500, tau: 60, speed: 1, night: false, clear: 160e3, sun: { day: [27, 165], night: [-30, 340] },
    expo: { day: 0.34, night: 3.4 }, look: 30e3,
    views: { over: { d: 350e3, az: 245, h: H_ISS }, side: { d: 170e3, az: 215, h: 70e3 }, low: { d: 90e3, az: 200, h: 2, ground: true, sub: $t('z ziemi') }, sat: { d: 600e3, az: 220, h: 2500e3 } },
    events: [
      { t: -20, title: $t('Przed wybuchem'), text: $t('Car-bomba (30 X 1961, Nowa Ziemia) – największy wybuch w historii: ok. 50 Mt, ok. 3300 razy więcej niż w Hiroszimie. Tu dla porównania – nad tą samą tajgą, na wysokości 4 km.') },
      { t: 0, bar: $t('Błysk'), title: $t('Błysk'), text: $t('Błysk był widoczny z odległości 1000 km. Z orbity przez kilka sekund jest jaśniejszy od Słońca.') },
      { t: 5, title: $t('Kula ognista'), text: $t('Kula ognista ma ok. 9 km średnicy – prawie dotyka ziemi, choć wybuch nastąpił 4 km nad nią. Żar trwa około minuty; oparzenia trzeciego stopnia nawet 60–100 km dalej.') },
      { t: 30, mark: true, title: $t('Fala uderzeniowa'), text: $t('Fala uderzeniowa okrążyła Ziemię trzy razy. W promieniu ok. 25 km niszczyłaby wszystko; w 1961 r. szyby wypadały nawet w odległości 900 km.') },
      { t: 150, bar: $t('Grzyb'), title: $t('Grzyb'), text: $t('Chmura przebija stratosferę i wznosi się aż do ok. 64 km – siedem razy wyżej niż Mount Everest.') },
      { t: 600, bar: '10 min', title: $t('Kapelusz 95 km'), text: $t('Kapelusz ma ok. 95 km szerokości – zakryłby całe województwo. Część pyłu krąży w stratosferze miesiącami.') },
      { t: 900, title: $t('Pożary'), text: $t('Pożary obejmują tysiące kilometrów kwadratowych lasu. Dym i łuna są widoczne z orbity.') },
    ],
  },
  {
    id: 'impact', name: $t('Planetoida Chicxulub'), short: $t('Planetoida'), place: $t('Jukatan, 66 mln lat temu'),
    site: { lat: 21.4, lon: -89.5 }, pass: { lat: 24.5, lon: -78.5, asc: false }, tPass: 50,
    region: REGIONS.atlantic, fine: REGIONS.yucatan,
    t0: -45, t1: 7200, tau: 40, speed: 1, night: false, clear: 150e3, sun: { day: [32, 140], night: [-40, 300] },
    expo: { day: 0.34, night: 3.4 }, look: 60e3,
    views: { over: { d: 1200e3, az: 120, h: H_ISS }, side: { d: 1300e3, az: 110, h: H_ISS }, low: { d: 800e3, az: 120, h: 11000, sub: $t('z samolotu') }, sat: { d: 2500e3, az: 120, h: 9000e3 } },
    events: [
      { t: -45, bar: $t('Nadlot'), title: $t('Nadlatuje'), text: $t('Ok. 66 mln lat temu. Kamień o średnicy ok. 11 km (większy niż Mount Everest) leci z prędkością ok. 20 km/s – z orbity widać go na tle Ziemi. Nadlatuje od północnego wschodu pod kątem ok. 60°.') },
      { t: -8, title: $t('Wejście w atmosferę'), text: $t('Przez całą atmosferę przechodzi w ok. 6 s. Sprężone i rozgrzane przed nim powietrze świeci jaśniej niż Słońce; za nim zostaje kanał rozrzedzonego, rozżarzonego powietrza.') },
      { t: 0, bar: $t('Uderzenie'), title: $t('Uderzenie'), text: $t('Energia ok. 100 milionów megaton – miliardy razy więcej niż bomba z Hiroszimy. Kamień i część skorupy ziemskiej w ułamku sekundy parują i topią się.') },
      { t: 6, title: $t('Pióropusz par skalnych'), text: $t('Obłok rozżarzonej pary skalnej ucieka kanałem w atmosferze w kosmos i rozlewa się nad półkulą. Stacja w tym miejscu zostałaby pochłonięta po kilku minutach.') },
      { t: 30, bar: $t('Wyrzut'), title: $t('Kurtyna wyrzutu'), text: $t('Z rosnącego krateru tryska stożek skał pod kątem ok. 45° – każda leci po własnej orbicie. Krater przejściowy ma ok. 100 km średnicy i 30 km głębokości; po kilku minutach zapada się i rozszerza do ok. 180 km, z pierścieniem gór w środku.') },
      { t: 150, mark: true, title: $t('Fala uderzeniowa'), text: $t('Fala uderzeniowa w powietrzu i trzęsienie ziemi o sile ok. 10–11 stopni. Wiatr o prędkości setek km/h przewraca lasy na tysiące kilometrów.') },
      { t: 400, mark: true, title: 'Tsunami', text: $t('Fala tsunami w Zatoce Meksykańskiej ma na początku ok. 1,5 km wysokości. W ciągu godzin obiega oceany świata.') },
      { t: 900, bar: $t('Żar nieba'), title: $t('Niebo w ogniu'), text: $t('Drobne kulki szkliwa (sferule) wyrzucone poza atmosferę spadają z powrotem na całym świecie. Rozgrzewają powietrze – niebo świeci na czerwono przez kilkadziesiąt minut i mogą wybuchać pożary.') },
      { t: 3600, bar: '1 h', title: $t('Godzinę później'), text: $t('Opad sferul obejmuje już prawie całą Ziemię. Sadza i pył zasłonią potem Słońce na wiele miesięcy („zima impaktowa”). Wyginie ok. 75% gatunków, w tym dinozaury (oprócz ptaków).') },
    ],
  },
  {
    id: 'moon', name: $t('Księżyc spada na Ziemię'), short: $t('Księżyc'), place: $t('eksperyment myślowy, nad Afryką'),
    site: { lat: 12, lon: 20 }, pass: { lat: 32, lon: 27, asc: true }, tPass: -200, defView: 2,
    t0: -14400, t1: 14400, tau: 500, speed: 100, auto: [[-150, 10], [900, 100]], night: false, clear: 1, sun: { day: [38, 250], night: [-35, 80] },
    expo: { day: 0.34, night: 3.4 }, look: 0,
    views: { over: { d: 4000e3, az: 200, h: 20000e3, sub: $t('20 tys. km') }, side: { d: 9500e3, az: 265, h: 15000e3, sub: $t('15 tys. km') }, low: { d: 3200e3, az: 200, h: 2, sub: $t('z ziemi') }, sat: { d: 6000e3, az: 300, h: 75000e3, sub: $t('75 tys. km') } },
    events: [
      { t: -14400, bar: $t('Spadek'), title: $t('Księżyc spada'), text: $t('Eksperyment myślowy: Księżyc nagle stracił prędkość na orbicie. Nic już nie „ucieka” w bok, więc spada prosto na Ziemię – cały upadek z 384 tys. km trwałby prawie 5 dni. Oglądamy ostatnie 4 godziny: Księżyc jest 71 tys. km od środka Ziemi i leci 3 km/s.') },
      { t: -3600, bar: '−1 h', title: $t('Coraz szybciej'), text: $t('Godzinę przed zderzeniem Księżyc jest 12 razy bliżej niż zwykle i ma na niebie 8° (16 razy więcej niż dziś). Leci już prawie 5 km/s i ciągle przyspiesza. Ziemia przez ten czas się obraca, więc Księżyc wolno przesuwa się nad nią.') },
      { t: -1320, mark: true, title: $t('Granica Roche’a'), text: $t('Ok. 18 tys. km od środka Ziemi różnica przyciągania bliższej i dalszej strony Księżyca przewyższa jego własną grawitację. Płynny księżyc zostałby rozerwany na pierścień; skalisty zaczyna pękać, ale na rozpad nie ma już czasu.') },
      { t: -600, title: $t('Przypływ i trzęsienia'), text: $t('Przypływ „w teorii” miałby już kilkanaście kilometrów – oceany nie nadążają, ale woda, skorupa i powietrze pod Księżycem wybrzuszają się, a trzęsienia ziemi wstrząsają całą planetą.') },
      { t: -60, title: $t('Minuta do zderzenia'), text: $t('Księżyc ma na niebie już prawie 100° – zasłania ogromną część nieba nad Afryką. Wpada w atmosferę z prędkością ok. 9,5 km/s – powietrze pod nim jest sprężane i rozgrzewa się do żaru.') },
      { t: 0, bar: $t('Zderzenie'), title: $t('Zderzenie'), text: $t('Uderzenie z prędkością 9,9 km/s. Energia ok. 3,6·10³⁰ J – 10 milionów razy więcej niż przy planetoidzie, która zabiła dinozaury, i tyle, ile Słońce wysyła w 2,5 godziny.') },
      { t: 120, title: $t('Księżyc się zapada'), text: $t('Księżyc wbija się w Ziemię jak kula w glinę i rozpłaszcza się. Skały obu ciał topią się i parują; spód Księżyca świeci jak lawa. Rozżarzone okruchy lecą na tysiące kilometrów.') },
      { t: 600, mark: true, title: $t('Ognista fala'), text: $t('Z miejsca zderzenia rozlewa się fala stopionej i odparowanej skały – kilka km/s, szybciej niż kula karabinowa. Przed nią spadają wyrzucone okruchy i rozgrzewają niebo do czerwoności.') },
      { t: 3600, bar: '1 h', title: $t('Godzinę później'), text: $t('Ognista fala pokryła już ok. 60% Ziemi. Oceany wrzą i parują, a atmosferę wypełnia para skalna o temperaturze ok. 1500–2000 °C.') },
      { t: 10800, bar: '3 h', title: $t('Ocean magmy'), text: $t('Cała powierzchnia to ocean magmy – życie znika całkowicie. Ziemia (cięższa o ok. 1%) będzie stygnąć tysiące lat. Podobne zderzenie z planetą Theią ok. 4,5 mld lat temu prawdopodobnie utworzyło… nasz Księżyc.') },
    ],
  },
  {
    id: 'europe', name: $t('Lot nad Europą'), short: $t('Europa'), place: $t('od Irlandii do Ukrainy, 7,7 km/s'),
    site: { lat: 54.18, lon: 15.58 }, pass: { lat: 51.2, lon: 13.5, asc: true }, tPass: 330, along: 26, loop: true,
    region: REGIONS.europa, fine: REGIONS.pomorze,
    t0: 0, t1: 660, tau: 1e6, speed: 1, night: false, clear: 1, sun: { day: [36, 225], night: [-24, 330] },
    expo: { day: 0.36, night: 3.4 }, look: 0,
    views: { over: { d: 330e3, az: 200, h: H_ISS }, side: { d: 230e3, az: 215, h: 60e3 }, low: { d: 60e3, az: 250, h: 11000, sub: $t('z samolotu') }, sat: { d: 500e3, az: 200, h: 3500e3 } },
    events: [
      { t: 0, bar: $t('Atlantyk'), title: $t('Znad Atlantyku'), text: $t('Lecisz 410 km nad Ziemią z prędkością 7,7 km/s. Okna kopuły patrzą do przodu i w dół. Przed Tobą zachodni brzeg Europy.') },
      { t: 95, bar: $t('Wyspy'), title: $t('Irlandia i Anglia'), text: $t('Wyspy Brytyjskie mijasz w ok. dwie minuty. Chmury i ich cienie są prawdziwe – ze zdjęcia satelity NOAA-20 z 26 czerwca 2024 r.') },
      { t: 205, bar: $t('Kanał'), title: $t('Kanał La Manche'), text: $t('Pod Tobą północna Francja i Belgia, po lewej Anglia i Morze Północne. Samolot leciałby tu z Dublina ponad godzinę.') },
      { t: 270, title: $t('Niemcy'), text: $t('Mozaika pól, lasów i miast. Na północy widać Danię, a za nią Szwecję.') },
      { t: 335, bar: $t('Polska'), title: $t('Polska i Bałtyk'), text: $t('Po lewej Bałtyk i Kołobrzeg, w dole Odra, dalej Wisła. Nad całą Polską przelatujesz w półtorej minuty.') },
      { t: 430, bar: $t('Ukraina'), title: $t('Ukraina'), text: $t('Za wschodnią granicą zaczynają się wielkie pola. Na prawo Karpaty – najwyższe góry w tej okolicy.') },
      { t: 580, title: $t('Koniec przelotu'), text: $t('Stacja okrąża Ziemię w 93 minuty, a Ziemia obraca się pod nią. Za chwilę zobaczysz ten przelot od nowa.') },
    ],
  },
  {
    id: 'ries', name: $t('Krater Ries w Bawarii'), short: $t('Krater Ries'), place: $t('Niemcy, 15 mln lat temu'),
    site: { lat: 48.89, lon: 10.56 }, pass: { lat: 51.4, lon: 9.5, asc: true }, tPass: 60,
    region: REGIONS.europa,
    t0: -30, t1: 1800, tau: 25, speed: 1, night: false, clear: 70e3, sun: { day: [36, 200], night: [-28, 330] },
    expo: { day: 0.34, night: 3.4 }, look: 30e3,
    views: { over: { d: 420e3, az: 20, h: H_ISS }, side: { d: 330e3, az: 60, h: 130e3 }, low: { d: 280e3, az: 45, h: 11000, sub: $t('z samolotu') }, sat: { d: 700e3, az: 30, h: 3000e3 } },
    events: [
      { t: -30, bar: $t('Nadlot'), title: $t('Nadlatuje'), text: $t('Ok. 15 mln lat temu nad dzisiejszą Bawarię nadleciał kamień o średnicy ok. 1,5 km. Leci ok. 20 km/s od południowego zachodu, nisko nad horyzontem (ok. 30°). Mapa jest dzisiejsza – wtedy rosły tu ciepłe lasy.') },
      { t: -8, title: $t('Wejście w atmosferę'), text: $t('Tak duży kamień prawie nie zwalnia w powietrzu. Ostatnie 100 km wysokości pokonuje w 10 sekund, a ściśnięte przed nim powietrze świeci jaśniej niż Słońce.') },
      { t: 0, bar: $t('Uderzenie'), title: $t('Uderzenie'), text: $t('Energia ok. 230 tysięcy megaton – 15 milionów bomb z Hiroszimy. Kamień w ułamku sekundy paruje razem ze skałami pod nim.') },
      { t: 5, title: $t('Krater się otwiera'), text: $t('W niecałe pół minuty powstaje dziura o średnicy 12 km i głębokości ponad 3 km. Obłok pary skalnej przebija atmosferę i ucieka w kosmos.') },
      { t: 28, bar: $t('Wyrzut'), title: $t('Kurtyna skał'), text: $t('Skały tryskają stożkiem pod kątem ok. 45°. Bliższe spadają po kilkunastu sekundach i budują wał, najszybsze wylatują ponad atmosferę. Po skośnym uderzeniu dalej lecą te wyrzucone na wschód.') },
      { t: 90, mark: true, title: $t('Ściany się zapadają'), text: $t('Krater jest za głęboki, by się utrzymać. Brzegi osuwają się do środka i po ok. 4 minutach ma on 24 km średnicy – tyle, co dziś. W środku leży miasto Nördlingen.') },
      { t: 200, bar: $t('Szkło'), title: $t('Szkło spada na Czechy'), text: $t('Krople stopionego piasku zastygły w locie i spadły 200–450 km dalej. To mołdawity – zielone szkło znajdowane w Czechach, a także na Dolnym Śląsku.') },
      { t: 420, mark: true, title: $t('Fala uderzeniowa'), text: $t('Fala w powietrzu przewraca lasy w promieniu ponad 100 km. Trzęsienie ziemi ma siłę ok. 8 stopni; huk słychać w całej Europie.') },
      { t: 1200, bar: '20 min', title: $t('Po uderzeniu'), text: $t('Zniszczenie objęło środkową Europę, ale nie całą Ziemię: nie widać śladów wielkiego wymierania. Dla porównania Chicxulub miał ok. 400 razy większą energię.') },
    ],
  },
];

// ===================================================================== GLSL – wspólne kawałki
const NOISE = /* glsl */`
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return vnoise(p) * 0.55 + vnoise(p * 2.03 + 7.1) * 0.3 + vnoise(p * 4.11 + 3.7) * 0.15; }
`;
// komórki Voronoja: odległość do najbliższego i drugiego punktu – krawędzie komórek to sieć pęknięć
const VOR = /* glsl */`
vec2 vor(vec3 p) {
  vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 r = g + vec3(hash13(i + g), hash13(i + g + 17.3), hash13(i + g + 31.7)) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return vec2(sqrt(d1), sqrt(d2));
}`;
const TONE = /* glsl */`${FILM}
vec4 tone(vec3 L, float e, float a) { return vec4(film(L * e), a); }`;

// Chmura jako bryła z siatki: kształt (dwa warianty – przejście uMorph), pofałdowanie szumem, cieniowanie jak w chmurach:
// światło Słońca z „zawinięciem” (rozpraszanie), ciemniejszy spód, jaśniejszy brzeg pod światło, własne świecenie (żar).
const CLOUD_VERT = /* glsl */`#include <common>
#include <logdepthbuf_pars_vertex>
uniform mat4 uObjM, uWorldM; uniform mat3 uObjN;
uniform float uDisp, uNF, uMorph, uBend;
uniform vec3 uFlow;
attribute vec3 aP2, aN2;
varying vec3 vPos, vN, vObj, vLoc; varying float vV;
${NOISE}
void main() {
  vec3 p = mix(position, aP2, uMorph);
  vLoc = p;
  vec3 nr = normalize(mix(normal, aN2, clamp(uMorph, 0.0, 1.0)) + vec3(0.0, 1e-4, 0.0));
  vec3 q = p * uNF + uFlow;
  float h0 = fbm(q);
  vec3 t1 = normalize(cross(nr, abs(nr.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 t2 = cross(nr, t1);
  const float e = 0.12;
  float h1 = fbm(q + t1 * e), h2 = fbm(q + t2 * e);
  vec3 pd = p + nr * (h0 - 0.5) * uDisp;
  vec3 nd = normalize(nr - (t1 * (h1 - h0) + t2 * (h2 - h0)) * (uDisp * uNF / e) * 0.9);
  vec4 ps = uObjM * vec4(pd, 1.0);
  ps.y -= uBend * dot(ps.xz, ps.xz) / (2.0 * 6371000.0);      // krzywizna Ziemi (duże chmury)
  vPos = ps.xyz; vN = normalize(uObjN * nd); vObj = q; vV = uv.y;
  gl_Position = projectionMatrix * viewMatrix * (uWorldM * ps);
  #include <logdepthbuf_vertex>
}`;
const CLOUD_FRAG = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSun, uSunC, uAmb, uAlb, uGlow, uLP, uLI, uCam;
uniform float uOp, uExposure, uCut, uGlowFres, uUnder, uSoft, uFadeTop, uWaves, uTime;
varying vec3 vPos, vN, vObj, vLoc; varying float vV;
${NOISE}
${TONE}
void main() {
  #include <logdepthbuf_fragment>
  if (vV > uCut) discard;
  vec3 V = normalize(uCam - vPos);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  float det = vnoise(vObj * 3.7 + 1.3) * 0.6 + vnoise(vObj * 9.1) * 0.4;
  if (uWaves > 0.0) {              // koncentryczne fale grawitacyjne na wierzchu parasola
    float rr = length(vLoc.xz);
    float w = sin(rr * 70.0 - uTime * 0.012 + det * 4.0 + vnoise(vLoc * 6.0) * 5.0) * uWaves * smoothstep(0.95, 0.4, rr) * smoothstep(0.03, 0.2, rr) * (0.3 + 0.7 * vnoise(vLoc * 3.0 + 4.0));
    N = normalize(N + vec3(vLoc.x, 0.0, vLoc.z) / max(rr, 1e-3) * w);
  }
  float nl = dot(N, uSun);
  float wrap = clamp((nl + 0.3) / 1.3, 0.0, 1.0);
  float up = 0.5 + 0.5 * N.y;
  vec3 E = uSunC * wrap * (0.55 + 0.45 * det) * mix(uUnder, 1.0, up) + uAmb * (0.5 + 0.5 * up);
  vec3 Lv = uLP - vPos; float d2 = max(dot(Lv, Lv), 1e5);
  E += uLI * (1e10 / d2) * clamp((dot(N, Lv * inversesqrt(d2)) + 0.6) / 1.6, 0.0, 1.0);
  float fres = abs(dot(N, V));
  vec3 col = uAlb * E / PI;
  col += uAlb * uSunC * pow(max(dot(-V, uSun), 0.0), 6.0) * (1.0 - fres) * 0.5 / PI;
  col += uGlow * mix(1.0, 0.35 + 0.65 * fres, uGlowFres) * (0.6 + 0.8 * det);
  float a = uOp * mix(1.0, smoothstep(0.02, 0.4, fres + (det - 0.5) * 0.35), uSoft);
  a *= (1.0 - smoothstep(uCut - 0.05, uCut, vV)) * (1.0 - uFadeTop * vV * (0.7 + 0.6 * det));
  if (a < 0.01) discard;
  gl_FragColor = tone(col, uExposure, clamp(a, 0.0, 1.0));
}`;

// ===================================================================== tryb
export function create(ctx) {
  const { camera, renderer, eyePos, horizontalForward, makeCanvas, canvasTexture, roundRect, drawMenu, orbitControls } = ctx;
  const S = { sc: 0, t: 0, playing: true, speed: 5, view: 0, night: true, info: true, press: false, hudT: 0, menuT: 0, real: 0, stickY: 0,
    expo: 3, expoBase: 3, tPass: 600, lowQ: false, avgDt: 0, bolt: null, boltT: 0 };
  const disposables = [];
  const keep = x => { disposables.push(x); return x; };

  const group = new THREE.Group(); group.name = 'mode16';
  const anchor = new THREE.Group(); group.add(anchor);
  const world = new THREE.Group(); world.matrixAutoUpdate = false; anchor.add(world);
  const earth = createEarth({ renderer, fx: true });
  group.add(earth.mesh);
  const EU = earth.uniforms;

  // ---------------------------------------------------------------- układ „miejsca” bieżącego scenariusza
  let F = null;                    // { E0, B, south, toS, dirS, fromS, m, sc }
  function makeFrame(sc) {
    const B = enu(sc.site.lat, sc.site.lon), E0 = ecef(sc.site.lat, sc.site.lon, 0), south = vmul(B.north, -1);
    return {
      sc, B, E0, south, up: B.up,
      toS: X => { const d = vsub(X, E0); return [vdot(d, B.east), vdot(d, B.up), vdot(d, south)]; },
      dirS: v => [vdot(v, B.east), vdot(v, B.up), vdot(v, south)],
      fromS: p => vadd(E0, vadd(vadd(vmul(B.east, p[0]), vmul(B.up, p[1])), vmul(south, p[2]))),
      m: new THREE.Matrix3().set(B.east[0], B.up[0], south[0], B.east[1], B.up[1], south[1], B.east[2], B.up[2], south[2]),
    };
  }

  // ---------------------------------------------------------------- orbita stacji (keplerowska, kołowa + obrót Ziemi)
  let orbit = null;
  function makeOrbit(sc, tPass) {
    const P0 = ecef(sc.pass.lat, sc.pass.lon, 0).map(x => x / R_EARTH), B = enu(sc.pass.lat, sc.pass.lon);
    const sAz = clamp(Math.cos(INC * DEG) / Math.cos(sc.pass.lat * DEG), -1, 1), cAz = Math.sqrt(1 - sAz * sAz) * (sc.pass.asc ? 1 : -1);
    const H0 = vnorm(vlin(B.north, cAz, B.east, sAz));
    const nO = vcross(P0, H0), r = R_EARTH + H_ISS, w = Math.sqrt(MU / (r * r * r));
    // strona, po której jest miejsce zdarzenia – tam patrzysz (prostopadle do kierunku lotu)
    const siteU = ecef(sc.site.lat, sc.site.lon, 0).map(x => x / R_EARTH);
    const side = vdot(siteU, nO) >= 0 ? 1 : -1;
    const o = {
      tPass, w, speed: w * r,
      at(t) {
        const th = w * (t - tPass), c = Math.cos(th), s = Math.sin(th), e = -OMEGA_E * (t - tPass);
        const up = rotZ(vlin(P0, c, H0, s), e);
        return { X: vmul(up, r), up, fwd: rotZ(vlin(P0, -s, H0, c), e), side: rotZ(vmul(nO, side), e) };
      },
    };
    // pochylenie widoku: miejsce zdarzenia w chwili przelotu ok. 22° pod linią wzroku
    const p = o.at(tPass), tgt = ecef(sc.site.lat, sc.site.lon, sc.look);
    const dir = vnorm(vsub(tgt, p.X));
    o.tilt = Math.asin(clamp(-vdot(dir, p.up), -1, 1)) - COMFORT;
    return o;
  }

  // ---------------------------------------------------------------- Słońce (stałe w przestrzeni – w układzie Ziemi obraca się)
  let sun0 = [1, 0, 0];
  const sunAt = t => rotZ(sun0, -OMEGA_E * t);
  function setSky() {
    const sc = SCEN[S.sc], k = S.night ? sc.sun.night : sc.sun.day;
    sun0 = sunDir(sc.site.lat, sc.site.lon, k[0], k[1]);
    S.expoBase = S.night ? sc.expo.night : sc.expo.day;
    S.expo = S.expoBase;
  }

  // ---------------------------------------------------------------- materiały i bryły chmur
  const cloudParts = [];
  function cloudMat(o = {}) {
    const U = {
      uObjM: { value: new THREE.Matrix4() }, uWorldM: { value: new THREE.Matrix4() }, uObjN: { value: new THREE.Matrix3() },
      uDisp: { value: o.disp ?? 0.12 }, uNF: { value: o.nf ?? 3 }, uMorph: { value: 0 }, uBend: { value: o.bend ?? 0 }, uFlow: { value: new THREE.Vector3() },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Vector3(10, 10, 10) }, uAmb: { value: new THREE.Vector3(1, 1, 1) },
      uAlb: { value: new THREE.Vector3(0.8, 0.8, 0.8) }, uGlow: { value: new THREE.Vector3() }, uLP: { value: new THREE.Vector3() }, uLI: { value: new THREE.Vector3() },
      uCam: { value: new THREE.Vector3() }, uOp: { value: 1 }, uExposure: { value: 1 }, uCut: { value: 2 }, uGlowFres: { value: o.glowFres ?? 0.5 },
      uUnder: { value: o.under ?? 0.45 }, uSoft: { value: o.soft ?? 1 }, uFadeTop: { value: o.fadeTop ?? 0 }, uWaves: { value: o.waves ?? 0 }, uTime: { value: 0 },
    };
    return new THREE.ShaderMaterial({ uniforms: U, vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, transparent: true, depthWrite: o.depthWrite ?? true,
      side: o.side ?? THREE.FrontSide });
  }
  // bryła obrotowa z profilu [r, y] (od dołu do góry); profile2 – drugi kształt do płynnego przejścia (ta sama liczba punktów)
  function lathe(profile, profile2, seg = 72) {
    const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y));
    const g = new THREE.LatheGeometry(pts, seg);
    if (profile2) {
      const g2 = new THREE.LatheGeometry(profile2.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg);
      g.setAttribute('aP2', g2.attributes.position); g.setAttribute('aN2', g2.attributes.normal);
      g2.dispose();
    } else { g.setAttribute('aP2', g.attributes.position.clone()); g.setAttribute('aN2', g.attributes.normal.clone()); }
    return g;
  }
  function resample(ctrl, n) {          // gładki profil z punktów kontrolnych (Catmull-Rom), równo wzdłuż długości
    const c = new THREE.SplineCurve(ctrl.map(([r, y]) => new THREE.Vector2(r, y)));
    return c.getSpacedPoints(n - 1).map(p => [p.x, p.y]);
  }
  function addCloud(geo, mat, order = 10) {
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false;
    world.add(m); cloudParts.push(m);
    return m;
  }
  // ustawienie bryły: środek podstawy p [m], skala (rx, ry, rz)
  function place(m, p, sx, sy, sz = sx) {
    m.matrix.compose(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
    m.matrixWorldNeedsUpdate = true;
  }

  const domeProf = Array.from({ length: 24 }, (_, i) => { const a = Math.PI / 2 * (1 - i / 23); return [Math.sin(a), Math.cos(a)]; });

  // --- grzyb, erupcja, pióropusz i kurtyna wyrzutu: chmury objętościowe
  const vol = createVolClouds(world);
  const ej = createEjecta(world, 20000);                 // skały wyrzucone przy uderzeniu
  // --- planetoida
  const im = {
    rock: addCloud(new THREE.IcosahedronGeometry(1, 5), cloudMat({ disp: 0.22, nf: 1.4, soft: 0, under: 1 }), 13),
  };
  // the asteroid also needs a slightly irregular normal: the icosahedron has proper normals already
  im.rock.geometry.setAttribute('aP2', im.rock.geometry.attributes.position.clone());
  im.rock.geometry.setAttribute('aN2', im.rock.geometry.attributes.normal.clone());

  // --- świecące plamy (błysk widoczny z daleka, piorun, rozgrzane czoło planetoidy)
  const glowTex = (() => {
    const n = 128, [cv, g] = makeCanvas(n, n), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.15, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    return keep(new THREE.CanvasTexture(cv));
  })();
  const makeGlow = () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    sp.renderOrder = 20; sp.frustumCulled = false; world.add(sp);
    return sp;
  };
  const flashGlow = makeGlow(), boltGlow = makeGlow(), rockGlow = makeGlow();

  // --- kanał rozżarzonego powietrza za planetoidą
  const trail = (() => {
    const U = { uI: { value: 0 }, uHead: { value: 0 }, uExposure: { value: 1 }, uCol: { value: new THREE.Vector3(1, 0.7, 0.4) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying float vY; varying vec3 vN, vV;
void main() { vY = position.y + 0.5; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI, uHead, uExposure; uniform vec3 uCol; varying float vY; varying vec3 vN, vV;
${TONE}
void main() {
  #include <logdepthbuf_fragment>
  if (vY < uHead) discard;
  float e = pow(abs(dot(vN, vV)), 1.5);
  vec3 L = uCol * uI * e * (0.4 + 0.6 * exp(-(vY - uHead) * 3.0));
  gl_FragColor = tone(L, uExposure, 1.0);
}`,
    });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), mat);
    m.frustumCulled = false; m.renderOrder = 15; world.add(m);
    return { m, U };
  })();

  // --- spadający Księżyc: bryła z mapą, płaszcz pary skalnej nad ognistą falą, pióropusz, rozżarzone okruchy
  const mo = (() => {
    const texU = { value: null };
    const mU = { uTex: texU, uSun: { value: new THREE.Vector3(0, 1, 0) }, uRot: { value: new THREE.Matrix3() }, uExposure: { value: 1 },
      uCrack: { value: 0 }, uHeat: { value: 0 }, uHotC: { value: new THREE.Vector3() }, uOp: { value: 1 }, uTime: { value: 0 }, uWorldM: { value: new THREE.Matrix4() }, uAir: { value: 0 }, uMelt: { value: 0 }, uLump: { value: 0 } };
    const moon = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.ShaderMaterial({
      uniforms: mU, transparent: true,
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform mat3 uRot; uniform mat4 uWorldM; uniform float uMelt, uLump, uTime; varying vec3 vL, vS, vW; varying float vA;
${NOISE}
// położenie w układzie świata; to, co wbiło się pod powierzchnię, wypływa na boki jako gruby, stopiony kołnierz
vec4 place(vec3 p, out float ap) {
  float lm = fbm(p * 3.1 + 4.0) - 0.5;
  vec4 w = modelMatrix * vec4(p * (1.0 + uLump * lm * (1.0 - 0.6 * p.y)), 1.0);
  ap = 0.0;
  if (uMelt > 0.0) {
    vec4 q = inverse(uWorldM) * w; const float R = 6371e3;
    vec3 c = q.xyz + vec3(0.0, R, 0.0); float r = length(c), dep = R - r;
    if (dep > 0.0) {
      float th = acos(clamp(c.y / r, -1.0, 1.0)); vec2 a = c.xz / max(length(c.xz), 1.0);
      float nz = vnoise(vec3(a * 4.0, 1.0)) + 0.6 * vnoise(vec3(a * 11.0, 5.0)); ap = smoothstep(0.0, 250e3, dep);
      th *= 1.0 + uMelt * (0.45 + 0.5 * nz) * dep / 700e3; th = min(th, 0.75 + 0.15 * nz);
      float hh = 15e3 + (0.16 * dep + 260e3 * ap * vnoise(vec3(a * 9.0, th * 14.0))) * uMelt * (1.0 - smoothstep(0.35, 0.8, th));
      q.xyz = vec3(a.x * sin(th), cos(th), a.y * sin(th)) * (R + hh) - vec3(0.0, R, 0.0);
      w = uWorldM * q;
    }
  }
  return w;
}
void main() { vL = position; vS = uRot * normal; vec4 w = place(position, vA); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uTex; uniform vec3 uSun, uHotC; uniform float uExposure, uCrack, uHeat, uOp, uTime, uAir; varying vec3 vL, vS, vW; varying float vA;
${NOISE}
${VOR}
${TONE}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vL);                              // +y: strona zwrócona do Ziemi (środek tarczy widocznej z Ziemi)
  vec2 uv = vec2(atan(n.x, n.y) / (2.0 * PI) + 0.5, asin(clamp(n.z, -1.0, 1.0)) / PI + 0.5);
  vec2 u2 = vec2(fract(uv.x + 0.5), uv.y);
  vec2 dx = dFdx(uv), dy = dFdy(uv), dx2 = dFdx(u2), dy2 = dFdy(u2);
  if (abs(dx2.x) + abs(dy2.x) < abs(dx.x) + abs(dy.x)) { dx = dx2; dy = dy2; }
  vec3 alb = pow(textureGrad(uTex, uv, dx, dy).rgb, vec3(2.2)) * 0.75;
  float cr = 0.0;
  if (uCrack > 0.0) {                                  // pęknięcia: najpierw kilka wielkich, potem coraz gęstsza sieć
    vec3 w = n + 0.08 * vec3(vnoise(n * 7.0), vnoise(n * 7.0 + 5.2), vnoise(n * 7.0 + 9.4));
    vec2 a = vor(w * 3.2);
    cr = (1.0 - smoothstep(0.0, 0.045, a.y - a.x)) * smoothstep(0.0, 0.4, uCrack);
    if (uCrack > 0.5) { vec2 b = vor(w * 8.5); cr = max(cr, (1.0 - smoothstep(0.0, 0.05, b.y - b.x)) * smoothstep(0.5, 1.0, uCrack)); }
    cr *= uCrack;
  }
  float ns = max(dot(normalize(vS), uSun), 0.0);
  vec3 L = 22.0 * alb * (ns + 0.004) / PI * (1.0 - 0.85 * cr);
  float hz = n.y * 0.5 + 0.5 + 0.12 * (vnoise(n * 9.0 + uTime * 0.01) - 0.5);
  float hk = smoothstep(1.02 - uHeat, 1.1 - uHeat, hz);
  float fl = fbm(n * 14.0 + vec3(0.0, uTime * 0.02, 0.0));                       // stopiona skała: ciemniejsze kry i jasne żyły
  L += uHotC * (hk * (0.25 + 2.2 * fl * fl) + cr * (0.25 + 1.2 * uHeat) * uHeat);
  if (vA > 0.0) { float v = fbm(n * vec3(26.0, 6.0, 26.0) + 2.0); L = mix(L, uHotC * (0.3 + 3.2 * v * v), smoothstep(0.0, 0.5, vA)); }
  float el = max(normalize(vW - cameraPosition).y, 0.0);        // z ziemi: im niżej nad horyzontem, tym więcej powietrza i chmur po drodze
  gl_FragColor = tone(L, uExposure, uOp * (1.0 - uAir * 0.8 * exp(-el * 5.0)));
}`,
    }));
    moon.frustumCulled = false; moon.renderOrder = 9; moon.visible = false; world.add(moon);
    // płaszcz pary skalnej: kula wokół środka Ziemi, widoczna do czoła fali (kąt od miejsca zderzenia)
    const sU = { uIn: { value: 0 }, uFront: { value: 0 }, uOp: { value: 1 }, uExposure: { value: 1 }, uTime: { value: 0 }, uHotC: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 1, 0) } };
    const sheet = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 80), new THREE.ShaderMaterial({
      uniforms: sU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vL, vN, vW;
void main() { vL = position; vN = mat3(modelMatrix) * normal; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uFront, uOp, uExposure, uTime, uIn; uniform vec3 uHotC, uSun; varying vec3 vL, vN, vW;
${NOISE}
${VOR}
${TONE}
void main() {
  #include <logdepthbuf_fragment>
  if (uIn < 0.5 && !gl_FrontFacing) discard;                    // z kosmosu widać tylko wierzch (bez świecącej obwódki od spodu)
  vec3 n = normalize(vL);
  float an = acos(clamp(n.y, -1.0, 1.0)); vec2 dr = n.xz / max(length(n.xz), 1e-4);
  // jęzory wzdłuż kierunku rozlewania: szum rozciągnięty promieniście i płynący od miejsca zderzenia
  float st = fbm(vec3(dr * 7.0, an * 2.2 - uTime * 0.00045)), nz = fbm(n * 5.0 + vec3(0.0, uTime * 0.0002, 0.0)), nz2 = vnoise(n * 40.0 + uTime * 0.0015);
  float edge = uFront * (0.86 + 0.28 * st);
  float m = 1.0 - smoothstep(edge - 0.07, edge + 0.01, an);
  if (m < 0.002) discard;
  float rim = smoothstep(edge - 0.3, edge - 0.01, an) * (1.0 - smoothstep(2.6, 3.1, uFront));       // najgorętsze czoło fali
  float seam, crust, cool = smoothstep(0.15, 0.9, uFront - an);         // im dalej za czołem, tym dłużej stygnie
  if (gl_FrontFacing) {
    vec3 w = n * 15.0 + 2.2 * vec3(vnoise(n * 5.0 + uTime * 0.0002), vnoise(n * 5.0 + 3.3), vnoise(n * 5.0 - uTime * 0.0002));
    vec2 c = vor(w), c2 = vor(w * 3.3 + 7.0);
    seam = pow(1.0 - smoothstep(0.0, 0.34, c.y - c.x), 2.0) + 0.45 * pow(1.0 - smoothstep(0.0, 0.4, c2.y - c2.x), 2.0);
    crust = cool * smoothstep(0.25, 0.6, nz + 0.25 * (c.x - 0.4));
  } else { float q = fbm(vec3(dr * 60.0, an * 26.0 - uTime * 0.02) + 2.0 * nz), q2 = fbm(n * 150.0 - vec3(0.0, uTime * 0.03, 0.0)); seam = 0.6 + 16.0 * pow(0.65 * q + 0.35 * q2, 3.0); nz = 1.0; crust = 0.0; }   // od spodu (z ziemi): zwarta, świecąca powała
  float hot = (1.0 - crust) * (0.12 + 1.5 * st * st + 0.35 * nz2 * nz2) + 0.05 + 1.1 * seam * (0.25 + 0.9 * nz) + 1.6 * rim * st;
  float up = gl_FrontFacing ? max(dot(normalize(cameraPosition - vW), normalize(vN)), 0.0) : 1.0;
  vec3 L = uHotC * hot + 22.0 * vec3(0.05, 0.042, 0.038) * crust * max(dot(n, uSun), 0.0) / PI;
  gl_FragColor = tone(L, uExposure, m * uOp * (0.8 + 0.2 * nz) * (0.35 + 0.65 * smoothstep(0.0, 0.25, up)));
}`,
    }));
    sheet.frustumCulled = false; sheet.renderOrder = 16; sheet.visible = false; world.add(sheet);
    return { moon, mU, texU, sheet, sU };
  })();
  // skały wyrzucone przy zderzeniu: start z brzegu wbijającego się Księżyca, 2,5–10,7 km/s pod kątem 25–70°, dalej prawdziwe tory Keplera
  const moonRocks = rnd => {
    const tl = 8 + 1500 * Math.pow(rnd(), 2.2), th = (moonFall.contact(tl) * (0.9 + 0.25 * rnd())) / R_EARTH;
    const ph = Math.round(rnd() * 46) / 46 * Math.PI * 2 + (rnd() + rnd() - 1) * 0.11 + tl * 0.0004;
    return { ph, th, tl, v: 2500 + 8200 * Math.pow(rnd(), 1.5) * (1 - 0.55 * smooth(0, 1500, tl)), el: (25 + 45 * rnd()) * DEG, size: 0.35 + 2.6 * Math.pow(rnd(), 5), top: 40e3 };
  };
  let moonTex = null; const _mRot = new THREE.Matrix4();
  const kLin = T => kelvinRGB(T).map(x => Math.pow(x, 2.2));      // barwa żaru w świetle liniowym (kelvinRGB daje wartości sRGB)
  function fxMoon(t, eyeS, sunS) {
    const sc = SCEN[S.sc], MF = moonFall;
    if (!moonTex) {
      moonTex = keep(new THREE.TextureLoader().load('textures/2k_moon.jpg', tx => { tx.colorSpace = THREE.NoColorSpace; }));
      moonTex.anisotropy = 4; mo.texU.value = moonTex;
    }
    // Księżyc: kierunek stały w układzie inercjalnym, więc nad obracającą się Ziemią przesuwa się na wschód
    const r = MF.r(t), up0 = F.up, ue = t < 0 ? rotZ(up0, -OMEGA_E * t) : up0;
    const sq = MF.squash(t), sy = 1 - 0.8 * sq, sxz = 1 + 0.75 * sq;
    const cE = vmul(ue, r - MF.pen(t) - MF.RM * (1 - sy));
    let c = F.toS(cE);
    const u = vnorm(F.dirS(ue));
    let scale = MF.RM;
    const dv = vsub(c, eyeS), d = vlen(dv);
    if (d > 8e7) { const f = 8e7 / d; c = vadd(eyeS, vmul(dv, f)); scale *= f; }     // poza zasięgiem kamery – bliżej, tak samo duży na niebie
    const m = mo.moon;
    m.visible = t < 7000;
    m.position.set(c[0], c[1], c[2]);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-u[0], -u[1], -u[2]));
    m.scale.set(scale * sxz, scale * sy * (t < 0 ? 1 + 0.04 * smooth(-1320, 0, t) : 1), scale * sxz);
    mo.mU.uRot.value.setFromMatrix4(_mRot.makeRotationFromQuaternion(m.quaternion));
    mo.mU.uSun.value.set(...sunS);
    mo.mU.uCrack.value = smooth(-1320, -60, t);
    const Th = MF.tHot(t), cH = kLin(Th), heat = smooth(-25, 1500, t);
    mo.mU.uHeat.value = 0.08 * smooth(-40, 0, t) + 0.92 * heat;
    const hb = 2.6 * smooth(-40, 5, t) * (0.6 + 0.4 * Math.exp(-Math.max(0, t) / 3000));
    mo.mU.uHotC.value.set(cH[0] * hb, cH[1] * hb, cH[2] * hb);
    mo.mU.uOp.value = 1 - smooth(3000, 7000, t); mo.mU.uMelt.value = smooth(0, 260, t); mo.mU.uLump.value = 0.02 * smooth(-1320, 0, t) + 0.3 * smooth(60, 1500, t); mo.mU.uWorldM.value.copy(world.matrixWorld);
    mo.mU.uTime.value = S.real;
    // ognista fala: płaszcz pary skalnej i rozżarzony teren pod nim
    const arc = MF.front(t), th = arc / R_EARTH, cS = kLin(MF.tSheet(t));
    mo.sheet.visible = t > 5;
    if (mo.sheet.visible) {
      const Hs = 40e3 + 110e3 * smooth(0, 3600, t);
      mo.sheet.position.set(0, -R_EARTH, 0); mo.sheet.scale.setScalar(R_EARTH + Hs);
      const sb = 1.1 * (0.6 + 0.4 * Math.exp(-t / 5000));
      mo.sU.uFront.value = th; mo.sU.uHotC.value.set(cS[0] * sb, cS[1] * sb, cS[2] * sb);
      mo.sU.uOp.value = smooth(5, 120, t); mo.sU.uIn.value = vlen(vsub(eyeS, [0, -R_EARTH, 0])) < R_EARTH + Hs ? 1 : 0; mo.sU.uTime.value = t; mo.sU.uSun.value.set(...sunS);
    }
    EU.uScar.value.set(th * 1.02, 0.9 * smooth(0, 300, t), th, 6 * smooth(0, 200, t));
    EU.uScarCol.value.set(0.2, 0.16, 0.14);
    EU.uCrater.value.set(t > 0 ? ang(MF.contact(t) * 1.1) : 0, 2.5 * Math.exp(-Math.max(0, t) / 6000), 0, 0);
    EU.uClear.value.w = Math.max(ang(1), th * 1.05);
    // fala uderzeniowa w powietrzu wyprzedza ogień i zdmuchuje chmury; przed zderzeniem Księżyc rzuca na Ziemię cień
    if (t > 0) EU.uRing.value.set(Math.min(3.3, th * 1.12 + 0.03), 0.03 + 0.02 * th, 0.45 * (1 - smooth(2.4, 3.1, th)), 0);
    if (t < 60) { const q = F.fromS(F.toS(cE)); EU.uOccC.value.set(q[0], q[1], q[2], MF.RM); }
    EU.uSkyFx.value.set(Math.min(Math.PI, th * 1.45 + 0.15), 2.5 * smooth(60, 600, t) * (1 - 0.5 * smooth(7200, 14400, t)), 0.6, 0);
    // rozbryzg: korona stopionej skały tryska z brzegu styku i po ok. godzinie opada; nad ziemią pędzi ściana ognistej pary
    if (t > 3 && t < 9000) {
      const ct = MF.contact(t), g = G0 * 0.8, T0 = 1500, up = t < T0 ? 1 : 1 - smooth(T0, 5400, t);
      const Hc = 3.3e6 * (1 - Math.exp(-t / 420)) * (1 - 0.75 * smooth(1500, 5400, t)); void g;
      const Hw = (60e3 + 330e3 * smooth(0, 900, t)) * (1 - 0.6 * smooth(3600, 9000, t)), Rf = Math.min(arc, 5e6);
      const cs = kLin(1900 + 2600 * Math.exp(-t / 500)), gs = 2.2 + 6 * Math.exp(-t / 260), cw = kLin(1750 + 900 * Math.exp(-t / 1500)), gw = 2.4;
      vol.moon.show({ r: Math.min(5.6e6, Math.max(ct + 1.35 * Hc, Rf * 1.12) + 2e5), h: Math.max(Hc * 1.4, Hw * 2.2) + 5e4, t, step: 6000,
        A: [ct * 1.02, Hc, 0.05 * ct + 0.055 * Hc + 2e4, up], B: [Rf, Hw, 1 - smooth(3.4e6, 4.8e6, arc), 1],
        alb: [0.13, 0.1, 0.085], alb2: [0.1, 0.08, 0.07], glow: cs.map(x => x * gs), glow2: cw.map(x => x * gw) });
    }
    // oko przyzwyczaja się do żaru (szczególnie w nocy)
    FX.adapt = (S.night ? 14 : 0.4) * smooth(-30, 600, t) * (0.4 + 0.6 * (1 - Math.cos(th)) / 2 + 0.4 * Math.exp(-Math.max(0, t) / 900));
    // światło żaru – oświetla chmury i ląd wokół
    if (t > -40) {
      const I = 1.6e4 * smooth(-40, 20, t) * (0.25 + 0.75 * Math.exp(-Math.max(0, t) / 900));
      FX.light = [0, MF.RM * 0.6, 0]; FX.lightI = cH.map(x => x * I);
    }
    // błysk pierwszego styku
    const far = vlen(eyeS) > 5e6; mo.mU.uAir.value = far ? 0 : 1; EU.uNoDepthFar.value = far ? 1e12 : 7e3;      // z ziemi: chmury nie wycinają dziur w Księżycu
     flashGlow.visible = t > -2 && t < 150; flashGlow.material.depthTest = !far || eyeS[1] / vlen(eyeS) > 0.75;      // z góry miejsce styku zasłania sam Księżyc – widać tylko poświatę wokół
    if (flashGlow.visible) { flashGlow.position.set(0, 60e3, 0); flashGlow.material.color.setRGB(1, 0.93, 0.8); flashGlow.material.opacity = 0.95 * smooth(-2, 4, t) * Math.exp(-Math.max(0, t) / 45); FX.glowSize = 5e6 * (0.5 + 0.5 * smooth(0, 30, t)); }
    // okruchy na prawdziwych torach
    ej.build('moon', { lat: sc.site.lat, gen: moonRocks });
    ej.m.visible = t > 8; ej.U.uT.value = t; ej.U.uSun.value.set(...sunS); ej.U.uBlob.value = far ? 42e3 : 9e3; ej.U.uGlowK.value = 1; ej.U.uCool.value = 14; ej.m.material.depthTest = true;
  }

  // --- zorza: kurtyny wzdłuż owalu wokół bieguna geomagnetycznego (80,7°N, 72,7°W)
  const aurora = buildAurora();
  function buildAurora() {
    const sc = SCEN[0], fr = makeFrame(sc);
    const PM = ecef(80.7, -72.7, 0).map(x => x / R_EARTH);
    // λ = 0 po przeciwnej stronie bieguna niż miejsce (tam łączy się początek i koniec kurtyny – po stronie dziennej)
    const siteU = ecef(sc.site.lat, sc.site.lon, 0).map(x => x / R_EARTH);
    const e1 = vnorm(vmul(vsub(siteU, vmul(PM, vdot(siteU, PM))), -1)), e2 = vcross(PM, e1);
    const N = 2400, curtains = [{ th: 27.6, w: 1 }, { th: 26.4, w: 0.7 }, { th: 25.2, w: 0.5 }];
    const nV = curtains.length * (N + 1) * 2;
    const P = new Float32Array(nV * 3), UP = new Float32Array(nV * 3), NR = new Float32Array(nV * 3), DE = new Float32Array(nV * 3);
    const AS = new Float32Array(nV), AK = new Float32Array(nV), AVv = new Float32Array(nV);
    const idx = [];
    let v = 0;
    curtains.forEach((c, k) => {
      const base = v;
      for (let i = 0; i <= N; i++) {
        const lam = i / N * Math.PI * 2;
        // owal nie jest kołem: po stronie dziennej bliżej bieguna (ok. 15°), po nocnej dalej
        const radial = vlin(e1, Math.cos(lam), e2, Math.sin(lam));
        const th = c.th * DEG;
        const u = vlin(PM, Math.cos(th), radial, Math.sin(th));
        const nrm = vlin(PM, -Math.sin(th), radial, Math.cos(th));        // w stronę równika
        const X = vmul(u, R_EARTH);
        const ps = fr.toS(X), us = fr.dirS(u), ns = fr.dirS(nrm);
        for (let j = 0; j < 2; j++) {
          P.set(ps, v * 3); UP.set(us, v * 3); NR.set(ns, v * 3); DE.set(u, v * 3);
          AS[v] = lam * R_EARTH * Math.sin(th) / 1000; AK[v] = k; AVv[v] = j; v++;
        }
        if (i < N) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aUp', new THREE.BufferAttribute(UP, 3));
    g.setAttribute('aNrm', new THREE.BufferAttribute(NR, 3)); g.setAttribute('aDirE', new THREE.BufferAttribute(DE, 3));
    g.setAttribute('aS', new THREE.BufferAttribute(AS, 1)); g.setAttribute('aK', new THREE.BufferAttribute(AK, 1)); g.setAttribute('aV', new THREE.BufferAttribute(AVv, 1));
    g.setIndex(idx);
    const U = { uT: { value: 0 }, uAct: { value: 0.3 }, uExpand: { value: 0 }, uBreak: { value: 0 }, uPulse: { value: 0 }, uI: { value: 1 },
      uSunE: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uExposure: { value: 3 }, uWorldM: { value: new THREE.Matrix4() } };
    const N2 = /* glsl */`
float h21(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;
    const mat = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uT, uAct, uExpand, uBreak; uniform vec3 uSunE; uniform mat4 uWorldM;
attribute vec3 aUp, aNrm, aDirE; attribute float aS, aK, aV;
varying float vH, vS, vB, vBase; varying vec3 vPos, vNrm;
${N2}
float fold(float s, float k) {
  // fałdy kurtyny: duże (setki km), małe (dziesiątki km), w czasie burzy – wiry przesuwające się na zachód (ok. 2 km/s)
  float f = 34.0 * (vn2(vec2(s / 320.0 + uT * 0.0006, k * 3.1)) - 0.5) + 9.0 * (vn2(vec2(s / 70.0 - uT * 0.004, k * 5.3 + 2.0)) - 0.5);
  f += uBreak * (55.0 * (vn2(vec2((s + uT * 2.0) / 160.0, k * 1.7 + 9.0)) - 0.5) + 16.0 * sin((s + uT * 2.5) / 38.0 + k));
  return f;
}
void main() {
  float k = aK, s = aS;
  vBase = 97.0 + 7.0 * vn2(vec2(s / 90.0, k * 4.0 + uT * 0.002));
  float h = mix(vBase, 330.0, aV);
  float off = -(uExpand * (60.0 + k * 110.0));                 // przesunięcie ku biegunowi w czasie burzy [km]
  float f0 = fold(s, k), f1 = fold(s + 2.0, k);
  vec3 tang = normalize(cross(aUp, aNrm));
  vNrm = normalize(aNrm - tang * (f1 - f0) / 2.0);
  vec3 p = position + aUp * h * 1000.0 + aNrm * (off + f0) * 1000.0;
  vPos = p; vH = h; vS = s;
  float night = smoothstep(-0.25, 0.35, -dot(aDirE, uSunE));
  float along = 0.35 + 0.65 * vn2(vec2(s / 450.0 - uT * 0.0015, k * 7.0));
  float w = k < 0.5 ? 1.0 : (k < 1.5 ? 0.25 + 0.75 * uExpand : 0.1 + 0.7 * uExpand);
  vB = night * along * w * (0.15 + 0.85 * uAct);
  gl_Position = projectionMatrix * viewMatrix * (uWorldM * vec4(p, 1.0));
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uT, uAct, uI, uExposure, uPulse; uniform vec3 uCam;
varying float vH, vS, vB, vBase; varying vec3 vPos, vNrm;
${N2}
${TONE}
void main() {
  #include <logdepthbuf_fragment>
  float h = vH, hb = vBase;
  // tlen 557,7 nm (zieleń) – dolna ostra krawędź na ok. 100 km; tlen 630 nm (czerwień) – wysoko; azot – fiolet na dole w czasie burzy
  float green = smoothstep(hb - 2.0, hb + 5.0, h) * exp(-(h - hb) / 34.0);
  float red = smoothstep(160.0, 240.0, h) * exp(-max(0.0, h - 240.0) / 80.0) * (0.1 + 0.32 * uAct);
  float purple = exp(-pow((h - hb - 2.0) / 5.0, 2.0)) * smoothstep(0.6, 1.0, uAct) * 0.9;
  float rays = 0.45 + 1.1 * pow(vn2(vec2(vS * 0.12 + uT * 0.02, 1.0)), 2.0) + 0.3 * vn2(vec2(vS * 0.6 - uT * 0.1, 3.0));
  float puls = 1.0 - uPulse * 0.6 * step(0.5, fract(uT / (3.0 + 9.0 * vn2(vec2(vS / 40.0, 5.0))) + vn2(vec2(vS / 25.0, 8.0))));
  vec3 V = normalize(uCam - vPos);
  float edge = min(1.0 / max(abs(dot(normalize(vNrm), V)), 0.06), 14.0);
  vec3 L = (vec3(0.22, 1.0, 0.42) * green + vec3(1.0, 0.13, 0.2) * red + vec3(0.6, 0.25, 1.0) * purple) * rays * puls * vB * edge * uI * 0.02;
  gl_FragColor = tone(L, uExposure, 1.0);
}`,
    });
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false; m.renderOrder = 16; world.add(m);
    return { m, U };
  }

  // ---------------------------------------------------------------- kopuła (Cupola) stacji – okna wokół Ciebie
  const cupola = (() => {
    const g = new THREE.Group(); anchor.add(g);
    const mats = [];
    const basic = o => { const m = new THREE.MeshBasicMaterial(o); mats.push(m); return m; };
    const R1 = 1.05, Y1 = -0.02, R2 = 0.5, Y2 = -0.92;
    // boczny panel: prostokąt z oknem (na trapezie okno samo robi się trapezem)
    const [cv, c2] = makeCanvas(256, 256);
    c2.fillStyle = '#c9cdd3'; c2.fillRect(0, 0, 256, 256);
    c2.fillStyle = '#7d838c'; c2.fillRect(20, 16, 216, 224);
    c2.clearRect(34, 30, 188, 196);
    c2.fillStyle = '#e0b040'; c2.fillRect(118, 236, 20, 8);
    const sideTex = keep(canvasTexture(cv));
    const sideM = basic({ map: sideTex, alphaTest: 0.5, side: THREE.DoubleSide });
    const pos = [], uv = [];
    for (let i = 0; i < 6; i++) {
      const a0 = i * Math.PI / 3, a1 = (i + 1) * Math.PI / 3;
      const A = [R1 * Math.cos(a0), Y1, R1 * Math.sin(a0)], Bv = [R1 * Math.cos(a1), Y1, R1 * Math.sin(a1)];
      const C = [R2 * Math.cos(a1), Y2, R2 * Math.sin(a1)], D = [R2 * Math.cos(a0), Y2, R2 * Math.sin(a0)];
      pos.push(...A, ...Bv, ...C, ...A, ...C, ...D);
      uv.push(0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const sides = new THREE.Mesh(sg, sideM); g.add(sides);
    // okno dolne (okrągłe, 80 cm)
    const [cv2, c3] = makeCanvas(256, 256);
    c3.fillStyle = '#c4c9cf'; c3.fillRect(0, 0, 256, 256);
    c3.fillStyle = '#7d838c'; c3.beginPath(); c3.arc(128, 128, 112, 0, 7); c3.fill();
    c3.globalCompositeOperation = 'destination-out'; c3.beginPath(); c3.arc(128, 128, 98, 0, 7); c3.fill();
    const bot = new THREE.Mesh(new THREE.CircleGeometry(R2, 6).rotateX(-Math.PI / 2), basic({ map: keep(canvasTexture(cv2)), alphaTest: 0.5, side: THREE.DoubleSide }));
    bot.position.y = Y2; g.add(bot);
    // wnętrze modułu nad kopułą (gdy spojrzysz w górę lub do tyłu)
    const [cv3, c4] = makeCanvas(512, 256);
    c4.fillStyle = '#b9bec5'; c4.fillRect(0, 0, 512, 256);
    c4.strokeStyle = '#9ca2aa'; c4.lineWidth = 3;
    for (let x = 0; x < 512; x += 64) { c4.beginPath(); c4.moveTo(x, 0); c4.lineTo(x, 256); c4.stroke(); }
    for (let y = 0; y < 256; y += 64) { c4.beginPath(); c4.moveTo(0, y); c4.lineTo(512, y); c4.stroke(); }
    c4.fillStyle = '#5d636b'; for (let i = 0; i < 8; i++) c4.fillRect(i * 64 + 18, 100, 28, 10);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), basic({ map: keep(canvasTexture(cv3)), side: THREE.BackSide }));
    dome.position.y = Y1; g.add(dome);
    const ring = new THREE.Mesh(new THREE.RingGeometry(R1 * 0.98, 2.25, 6, 1).rotateX(Math.PI / 2), basic({ color: 0xa4aab2, side: THREE.DoubleSide }));
    ring.rotation.y = 0; ring.position.y = Y1; g.add(ring);
    for (const m of g.children) m.renderOrder = -200;
    return { g, mats };
  })();

  // ---------------------------------------------------------------- ekran z opisem
  const screen = (() => {
    const [cv, g] = makeCanvas(1024, 576);
    const tex = keep(canvasTexture(cv));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.315), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
    m.position.set(0.5, -0.3, -0.72); m.lookAt(0, 0, 0); m.renderOrder = 30;
    anchor.add(m);
    return { m, g, cv, tex };
  })();

  // ---------------------------------------------------------------- scenariusz
  function setScenario(i, keepView = true) {
    S.sc = i;
    const sc = SCEN[i];
    F = makeFrame(sc);
    S.night = sc.night;
    S.t = sc.t0; S.speed = sc.speed; S.playing = true;
    S.tPass = sc.tPass;
    orbit = makeOrbit(sc, S.tPass);
    if (!keepView) S.view = 0;
    if (sc.defView !== undefined) S.view = sc.defView;
    earth.setRegion(sc.region || null, sc.fine || null);
    const [x, y, z] = F.E0.map(v => v / R_EARTH);
    EU.uFxC.value.set(x, y, z);
    EU.uClear.value.set(x, y, z, ang(sc.clear || 1e-3));
    setSky();
    S.bolt = null; S.adaptNow = true;
    drawMenu();
  }
  function setPass(tp) { S.tPass = tp; orbit = makeOrbit(SCEN[S.sc], tp); }

  // ---------------------------------------------------------------- stan efektów w chwili t
  const FX = { light: null, flashIrr: 0 };
  const _c = new THREE.Vector3();
  const sunC = (h, sunS) => {                                   // barwa i natężenie Słońca na wysokości h (z cieniem Ziemi)
    const mu = sunS[1], dip = -Math.acos(R_EARTH / (R_EARTH + Math.max(0, h)));
    const vis = smooth(dip - 0.006, dip + 0.008, Math.asin(clamp(mu, -1, 1)));
    const T = sunTransmittance(Math.max(0, h), Math.max(mu, Math.sin(dip)));
    return [T[0] * SUN_I * vis, T[1] * SUN_I * vis, T[2] * SUN_I * vis];
  };
  function setCloudLook(m, o) {
    const U = m.material.uniforms;
    U.uObjM.value.copy(m.matrix); U.uObjN.value.getNormalMatrix(m.matrix);
    U.uWorldM.value.copy(world.matrixWorld);
    if (o.alb) U.uAlb.value.set(...o.alb);
    U.uGlow.value.set(...(o.glow || [0, 0, 0]));
    U.uOp.value = o.op ?? 1;
    U.uMorph.value = o.morph ?? 0;
    U.uCut.value = o.cut ?? 2;
    if (o.flow) U.uFlow.value.set(...o.flow);
  }
  let blast = null, snd = null;
  function hideClouds() { flashGlow.material.depthTest = true; for (const m of cloudParts) m.visible = false; for (const v of vol.list) v.m.visible = false; flashGlow.visible = boltGlow.visible = rockGlow.visible = false; trail.m.visible = false; aurora.m.visible = false; ej.m.visible = false; mo.moon.visible = mo.sheet.visible = false; }
  function resetFx() {
    EU.uLI.value.set(0, 0, 0); EU.uScar.value.set(0, 0, 0, 0); EU.uRing.value.set(0, 1, 0, 0); EU.uWave.value.set(0, 1, 0, 0);
    EU.uOcc.value.set(0, 0, 0, 0); EU.uOccC.value.set(0, 0, 0, 0); EU.uNoDepthFar.value = 1e12; EU.uSkyFx.value.set(0, 0, 1, 0); EU.uCrater.value.set(0, 0, 0, 0);
    FX.light = null; FX.lightI = [0, 0, 0]; FX.adapt = 0;
  }
  const ang = m => m / R_EARTH;
  const ringW = r => (1500 + 0.02 * r) / R_EARTH;

  function fxNuke(t, M) {
    const pr = S.press ? 0.55 : 0;
    const z = M.zc(t), rc = M.rc(t), hc = M.hc(t);
    const u = smooth(2 * M.tm, M.W > 5000 ? 160 : 100, t);
    const vis = t >= 0;
    if (vis) {
      const r = Math.max(M.fb(t), 1), sx = r + (rc - r) * smooth(M.tm, 200, t), sy = t < 2 * M.tm ? r : r + (hc - r) * smooth(2 * M.tm, 240, t);
      const T = M.temp(t), col = kelvinRGB(T), gl = glowL(T);
      // kolor: rdzawy (NO₂) -> biały (skroplona para) w ciągu pierwszych minut; trzon: pył zasysany z ziemi, rośnie od dołu
      const k = smooth(20, M.W > 5000 ? 260 : 180, t), big = M.W > 5000;
      const stemTop = Math.max(0, Math.min(z - sy * 0.3, 130 * (t - 6 * Math.cbrt(M.W / 1000)))), sr = Math.max(rc * 0.13, 400);
      const coll = big ? smooth(60, 160, t) : 0;
      // stygnące wnętrze: jeszcze przez ok. minutę świeci w szczelinach między kłębami, coraz czerwieniej
      const Tc = 500 + 2300 * Math.exp(-t / (45 * Math.sqrt(M.tm / 0.87))), core = kLin(Tc).map(x => Math.min(9, glowL(Tc)) * x * smooth(3 * M.tm, 6 * M.tm, t) * 0.8);
      vol.nuke.show({
        r: Math.max(sx * 1.25, sr * 6), h: z + sy * 1.35, t, step: Math.max(sx * 0.045, 40), deep: smooth(2 * M.tm, 8 * M.tm, t),
        A: [z, sx, sy, u], B: [stemTop, sr, Math.max(400, sr * 3.2 * smooth(5, 120, t)), 1.5 * (1 - Math.exp(-t / 150))],
        C: [rc * 0.36 * smooth(60, 400, t) + 1000, 12000, 1700, coll],
        alb: [0.5 + 0.4 * k, 0.32 + 0.55 * k, 0.22 + 0.64 * k], alb2: [0.55, 0.48, 0.41], glow: col.map((c, i) => c * gl + core[i]),
      });
      // błysk widoczny z daleka (oko widzi jasny punkt nawet gdy kula ma ułamek piksela)
      flashGlow.visible = t < 40 * M.tm;
      flashGlow.position.set(0, z, 0);
      const fi = Math.min(1, M.power(t) / M.Pmax * 3);
      flashGlow.material.color.setRGB(...col);
      flashGlow.material.opacity = Math.min(1, fi + 0.15 * (1 - smooth(5 * M.tm, 40 * M.tm, t)));
      FX.glowSize = Math.max(r * 4, 0);
    }
    // światło kuli ognistej na ziemi i chmurach
    const P = M.power(t), Tk = kelvinRGB(M.temp(t));
    const irr = P / (4 * Math.PI * 1e10) * SUN_I / 1361 * visFrac(M.temp(t));
    FX.light = [0, z, 0]; FX.lightI = Tk.map(c => c * irr);
    // fala uderzeniowa, chmury rozwiane wokół, spalony las i pożary
    const Rs = M.shock(t);
    EU.uRing.value.set(ang(Rs), ringW(Rs), 0.75 * Math.exp(-t / 70) * smooth(0, 3, t), pr * (1 - smooth(1200, 1500, t)));
    EU.uClear.value.w = ang(Math.max(SCEN[S.sc].clear, Math.min(Rs * 0.7, M.r2psi)));
    const burn = smooth(0, 3 * M.tm, t);
    EU.uScar.value.set(ang(M.rBurn), 0.55 * burn, ang(M.rBurn * 0.85), 1.4 * smooth(20, 900, t));
    EU.uScarCol.value.set(0.42, 0.37, 0.33);
    EU.uOcc.value.set(z, rc * 0.85, 0.8 * smooth(15, 90, t), 0);
  }

  function fxVolcano(t) {
    const pr = S.press ? 0.5 : 0;
    const H = volcano.H(t), Ru = volcano.Ru(t);
    if (H > 200) vol.volcano.show({
      r: Math.max(30e3, 0.4 * H * 1.4, Ru * 1.15), h: Math.max(H, 38e3) * 1.08, t, step: 900,
      A: [H, Math.max(2500, 0.36 * Math.min(H, 48e3)), Ru, 31000], B: [2600 + 1700 * smooth(0, 200e3, Ru), 1500 * smooth(300, 1200, t) * (1 - 0.6 * smooth(3000, 5400, t)), 4000 + 14000 * smooth(20, 700, t), 1],
      alb: [0.42, 0.38, 0.35], alb2: [0.76, 0.74, 0.72],
    });
    const R = volcano.lamb(t);
    EU.uRing.value.set(ang(R), ang(9000 + 0.01 * R), 0.16 * Math.exp(-t / 1500) * smooth(0, 60, t), pr);
    EU.uWave.value.set(ang(volcano.tsunami(t)), ang(14000), S.press ? 0.4 : 0, 0);
    EU.uScar.value.set(ang(Ru * 0.75), 0.45 * smooth(600, 3000, t), 0, 0);
    EU.uScarCol.value.set(0.55, 0.53, 0.5);
    EU.uOcc.value.set(31000, Ru * 0.95, 0.75 * smooth(300, 900, t), 0);
    EU.uClear.value.w = ang(Math.max(SCEN[S.sc].clear, Ru * 0.6));
    // pioruny: liczba wyładowań w odcinku czasu sceny (Poisson), pokazujemy ostatni przez ok. 0,08 s
    const rate = volcano.bolts(t);
    if (S.playing && rate > 0 && Math.random() < 1 - Math.exp(-rate * Math.max(S.dtScene, 0))) {
      const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * Math.max(8000, Math.min(Ru * 0.35, 60000));
      S.bolt = [rr * Math.cos(a), 14000 + Math.random() * 16000, rr * Math.sin(a)]; S.boltT = 0.06 + Math.random() * 0.06;
    }
    boltGlow.visible = !!S.bolt && S.boltT > 0;
    if (boltGlow.visible) {
      FX.light = S.bolt; FX.lightI = [0.025, 0.03, 0.04];
      boltGlow.position.set(...S.bolt); boltGlow.material.color.setRGB(0.75, 0.82, 1); boltGlow.material.opacity = 0.9; FX.boltSize = 9000;
    }
  }

  function fxImpact(t, sunS) {
    const sc = SCEN[S.sc], impact = IMPACTS[sc.id], K = impact.k;
    const pr = S.press ? 0.55 : 0;
    const dirUp = Math.sin(impact.elev * DEG), dirH = Math.cos(impact.elev * DEG), az = impact.az * DEG;
    const from = [Math.sin(az) * dirH, dirUp, -Math.cos(az) * dirH];        // kierunek, z którego nadlatuje (x = wschód, z = południe)
    // kamień przed uderzeniem
    im.rock.visible = t < 0.15;
    if (t < 0.15) {
      const d = Math.max(0, -t) * impact.v + impact.r * 0.3;
      const p = vmul(from, d);
      place(im.rock, p, impact.r, impact.r * 0.85, impact.r * 0.92);
      const h = p[1];
      const heat = Math.exp(-Math.max(0, h) / 9000) * smooth(160e3, 60e3, h);
      setCloudLook(im.rock, { alb: [0.13, 0.12, 0.11], glow: [heat * 60, heat * 40, heat * 25], op: 1 });
      // jasny punkt: przed wejściem w atmosferę – odbite światło Słońca, potem rozżarzone powietrze przed kamieniem
      rockGlow.visible = true;
      rockGlow.position.set(...p);
      rockGlow.material.color.setRGB(1, 0.85 + 0.15 * (1 - heat), 0.65 + 0.35 * (1 - heat));
      rockGlow.material.opacity = Math.min(1, (S.night ? 0.05 : 0.3) + heat * 2);
      FX.rockSize = impact.r * (2 + 14 * heat);
      if (h < 150e3) { const irr = 4e16 * K * K * heat / (4 * Math.PI * 1e10) * SUN_I / 1361; FX.light = p; FX.lightI = [irr, irr * 0.85, irr * 0.7]; }
    } else rockGlow.visible = false;
    // kanał rozgrzanego powietrza: od 150 km nad ziemią do kamienia
    const tEnter = -150e3 / (impact.v * Math.sin(impact.elev * DEG));
    trail.m.visible = t > tEnter && t < 25 * Math.sqrt(K);
    if (trail.m.visible) {
      const L = 150e3 / Math.sin(impact.elev * DEG);
      const r = Math.max(600, 2500 * K) + 500 * K * Math.max(0, t);
      trail.m.position.set(...vmul(from, L / 2));
      trail.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...from));
      trail.m.scale.set(r, L, r);
      trail.U.uHead.value = t < 0 ? clamp(-t * impact.v / L, 0, 1) : 0;
      trail.U.uI.value = 25 * Math.exp(-Math.max(0, t) / 4);
    }
    if (t >= 0) {
      // pióropusz
      const Rp = impact.plume(t);
      const T = impact.temp(t), c0 = kelvinRGB(T).map(x => x * x), lim = (2.2 + 40 * Math.exp(-t / (4 * K))) / S.expo, gl = 1 / (1 / glowL(T) + 1 / lim);   // oko mruży się – widać fakturę żaru
      // gęsty tylko na początku – rozszerzając się, szybko rzednie (ta sama ilość pary na coraz większej powierzchni)
      const tauP = 14 * Math.min(1, Math.pow(260e3 * K / Math.max(Rp, 1), 1.5)) * (1 - smooth(120 * Math.sqrt(K), 420 * Math.sqrt(K), t));
      const rb = impact.base(t), rt = Math.max(rb * 1.02 + 4000 * K, impact.vmax * 1.25 * t / Math.SQRT2);
      const kv = impact.vmax / 2500, curt = smooth(kv, 6 * kv, t) * (1 - smooth(260 * kv, 420 * kv, t)), kd = Math.pow(K, 0.75), td = 40 * kv, Rd = t > td ? Math.min(900e3 * kd, 40e3 * kd + 1000 * kd / kv * (t - td) / (1 + t / (1500 * kv))) : 0;
      const plumeOn = tauP > 0.03, hot = 5 * Math.exp(-t / 90) + 0.5 * Math.exp(-t / 1500);
      const rad = Math.max(plumeOn ? Rp * 1.2 : 0, curt > 0 ? Math.min(rt, 1.3e6) * 1.1 : 0, Rd * 1.3);
      const Hd = Rd ? 12e3 * kv + 58e3 * Math.pow(K, 0.4) * smooth(td, 500 * kv, t) * (1 - 0.35 * smooth(2000, 7200, t)) : 0;
      if (rad > 500) vol.impact.show({
        r: Math.min(rad, 5.5e6), h: Math.max(plumeOn ? Rp * 1.15 : 0, curt > 0 ? rt - rb : 0, Hd * 1.4, 2000), t,
        step: Math.min(3000, Math.max(300 * kv, Rp * 0.03)),
        A: [Rp, plumeOn ? tauP : 0, rb, rt], B: [t, Rd, Math.max(Hd, 1), curt],
        alb: [0.42, 0.35, 0.29], alb2: [0.34, 0.28, 0.235], glow: c0.map(x => x * gl), glow2: [hot, hot * 0.34, hot * 0.08],
      });
      const P = impact.power(t), irr = P / (4 * Math.PI * 1e10) * SUN_I / 1361 * visFrac(impact.temp(t)), c = kelvinRGB(impact.temp(t));
      FX.light = [0, Math.min(Rp * 0.4, 200e3 * K), 0]; FX.lightI = c.map(x => x * irr);
      flashGlow.visible = t < 120 * K;
      flashGlow.position.set(0, Math.min(Rp * 0.3, 100e3 * K), 0);
      flashGlow.material.color.setRGB(...c);
      flashGlow.material.opacity = Math.min(1, P / (5.4e20 * K * K) * 3 + 0.2);
      FX.glowSize = Math.max(60e3 * K, Rp * 2);
    } else flashGlow.visible = false;
    const rc = impact.crater(t), rb = impact.base(t), Rs = impact.shock(t);
    EU.uCrater.value.set(ang(rc), (3 * Math.exp(-Math.max(0, t) / 2500) + 0.4) * smooth(0, 1, t), 0, 0);
    EU.uScar.value.set(ang(Math.min(rb, 1.6e6 * Math.pow(K, 0.9))), 0.8 * smooth(5, 200, t), ang(Math.min(rb, 1.6e6 * Math.pow(K, 0.9)) * 0.8), (impact.water ? 1.3 : 0.35) * Math.exp(-Math.max(0, t) / 1500));
    EU.uScarCol.value.set(0.42, 0.33, 0.26);
    EU.uRing.value.set(ang(Rs), ang(15000 * Math.sqrt(K) + 0.03 * Rs), 0.6 * Math.exp(-t / (700 * Math.sqrt(K))) * smooth(0, 5, t), pr);
    EU.uClear.value.w = ang(Math.min(1.8e6 * Math.pow(K, 0.9), Math.max(sc.clear, rb, Rs * 0.7)));
    if (impact.water) EU.uWave.value.set(ang(impact.tsunami(t)), ang(12e3), 0.3 * smooth(30, 200, t) * Math.exp(-t / 5000), 0);
    // okruchy na torach Keplera i żar nieba tam, gdzie właśnie wracają do atmosfery (Chicxulub: cała Ziemia)
    ej.build(sc.id, { lat: sc.site.lat, R: impact.Dt / 2, Topen: impact.To, az: impact.az, elev: impact.elev });
    ej.U.uCool.value = 1; ej.m.material.depthTest = false; ej.m.visible = t > 0; ej.U.uT.value = t; ej.U.uSun.value.set(...sunS); ej.U.uBlob.value = (impact.water ? 5200 : 1300) * (1 + Math.min(t, 3000) / 700); ej.U.uGlowK.value = 1;
    if (impact.water) {
      const fr = impact.front(t);
      EU.uSkyFx.value.set(fr, 0.9 * smooth(250, 800, t) * (1 - 0.7 * smooth(4500, 7200, t)), 1.3, 1.1 * smooth(400, 6000, t));
    }
  }

  function fxAurora(t) {
    aurora.m.visible = true;
    const U = aurora.U;
    U.uT.value = t;
    const onset = 420;
    U.uAct.value = 0.3 + 0.7 * smooth(onset, onset + 60, t) * (1 - 0.6 * smooth(900, 1300, t));
    U.uBreak.value = smooth(onset + 60, onset + 200, t) * (1 - smooth(850, 1050, t));
    U.uExpand.value = smooth(onset + 80, 900, t) * (1 - 0.4 * smooth(1100, 1500, t));
    U.uPulse.value = smooth(900, 1050, t);
    U.uWorldM.value.copy(world.matrixWorld);
  }

  // ---------------------------------------------------------------- punkt widzenia
  const _m4 = new THREE.Matrix4(), _m4b = new THREE.Matrix4(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
  const _w2e = new THREE.Matrix3(), _rot = new THREE.Matrix3(), _q = new THREE.Quaternion();
  const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);
  function quatFromBasis(x, y, z, out = new THREE.Quaternion()) { _m4b.makeBasis(V3(x), V3(y), V3(z)); return out.setFromRotationMatrix(_m4b); }
  // ustawienie: oko X (ECEF), pion up, kierunek fwd (poziomy) i pochylenie widoku w dół o tilt
  function poseECEF(X, up, fwd, tilt) {
    const c = Math.cos(tilt), s = Math.sin(tilt);
    const f2 = vlin(fwd, c, up, -s), u2 = vlin(up, c, fwd, s);
    return { X, fwd: f2, up: u2, right: vcross(f2, u2) };
  }
  function lookPose(X, target) {
    const up = vnorm(X), dir = vnorm(vsub(target, X));
    let fwd = vsub(dir, vmul(up, vdot(dir, up)));
    if (vlen(fwd) < 1e-6) fwd = vcross([0, 0, 1], up);
    fwd = vnorm(fwd);
    const dep = Math.asin(clamp(-vdot(dir, up), -1, 1));
    return poseECEF(X, up, fwd, Math.max(0, dep - COMFORT));     // pochylamy tylko widoki w dół (z ziemi i z samolotu – poziomo)
  }
  function viewPoseECEF(t) {
    const sc = SCEN[S.sc];
    const tgt = ecef(sc.site.lat, sc.site.lon, sc.look);
    if (S.view === 0) {
      const o = orbit.at(t);
      if (sc.along) return { ...poseECEF(o.X, o.up, vnorm(vlin(o.fwd, 1, o.side, 0.12)), sc.along * DEG), orbit: o };      // widok do przodu
      return { ...poseECEF(o.X, o.up, o.side, orbit.tilt), orbit: o };
    }
    const v = sc.views[VIEW_KEYS[S.view]];
    const base = v.site || [sc.site.lat, sc.site.lon];
    const u = destDir(base[0], base[1], v.az, v.d);
    const X = vmul(u, R_EARTH + v.h);
    const tg = v.site ? ecef(v.site[0], v.site[1], 0) : tgt;
    return lookPose(X, tg);
  }

  // ---------------------------------------------------------------- pętla
  let curPose = null, eyeE = [0, 0, R_EARTH];
  function update(dt) {
    S.real += dt;
    const sc = SCEN[S.sc];
    S.dtScene = 0;
    if (S.playing) {
      const nt = Math.min(sc.t1, S.t + dt * S.speed);
      for (const [ta, sp] of sc.auto || []) if (S.t < ta && nt >= ta) { S.speed = sp; drawMenu(); }   // samo zwalnia w najciekawszej chwili
      S.dtScene = nt - S.t; S.t = nt;
      if (S.t >= sc.t1) { if (sc.loop) { S.t = sc.t0; S.adaptNow = true; } else S.playing = false; drawMenu(); }
    }
    const t = S.t;
    // przelot stacji: gdy oglądasz z kopuły, a miejsce dawno za horyzontem – następny przelot (orbita tak samo ułożona)
    if (S.view === 0 && !sc.loop) {
      if (S.speed > 30) setPass(t);                       // bardzo szybki upływ czasu: stacja „zawisa” w chwili przelotu
      else if (t - S.tPass > 420 || S.tPass - t > 700) setPass(t + 200);
    }

    // punkt widzenia -> przekształcenie świata
    const P = viewPoseECEF(t);
    curPose = P;
    const pos = F.toS(P.X);
    const q = quatFromBasis(F.dirS(P.right), F.dirS(P.up), F.dirS(vmul(P.fwd, -1)), _q);
    _m4.compose(_v.set(pos[0], pos[1], pos[2]), q, _one).invert();
    world.matrix.copy(_m4);
    cupola.g.visible = S.view === 0;
    if (S.view === 0) {
      // oś kopuły skierowana w nadir (w dół, do Ziemi) – w układzie użytkownika
      const nad = vmul(P.orbit.up, -1);
      const nu = [vdot(nad, P.right), vdot(nad, P.up), -vdot(nad, P.fwd)];
      cupola.g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), V3(nu).normalize());
    }
    anchor.updateMatrixWorld(true);

    // Ziemia: oko w układzie Ziemi
    _m4.copy(world.matrixWorld).invert();
    _v.copy(eyePos).applyMatrix4(_m4);
    const eyeS = [_v.x, _v.y, _v.z];
    eyeE = F.fromS(eyeS);
    _rot.setFromMatrix4(_m4);
    _w2e.copy(F.m).multiply(_rot);
    const sunE = sunAt(t);
    earth.update(eyePos, eyeE, _w2e, sunE);
    EU.uTime.value = S.real;
    const sunS = F.dirS(sunE);

    // efekty scenariusza
    hideClouds(); resetFx();
    if (sc.id === 'aurora') fxAurora(t);
    else if (sc.id === 'volcano') fxVolcano(t);
    else if (IMPACTS[sc.id]) fxImpact(t, sunS);
    else if (sc.id === 'europe') ;
    else if (sc.id === 'moon') fxMoon(t, eyeS, sunS);
    else fxNuke(t, sc.M || (sc.M = nukeModel(sc.W, sc.W > 5000)));
    if (S.boltT > 0) S.boltT -= dt; else S.bolt = null;

    // światło punktowe (błysk / piorun) – do shadera Ziemi w ECEF, do chmur w układzie miejsca
    let flashAtEye = 0;
    if (FX.light) {
      const LE = F.fromS(FX.light);
      EU.uLP.value.set(LE[0], LE[1], LE[2]);
      EU.uLI.value.set(...FX.lightI);
      const d = vlen(vsub(LE, eyeE));
      flashAtEye = Math.max(...FX.lightI) * 1e10 / (d * d);
    }
    // „oko” przystosowuje się do jasności: przy błysku szybko się przymyka, potem powoli otwiera
    const sceneLum = S.night ? 0.25 : SUN_I * 0.6;
    const fk = 4 * flashAtEye / sceneLum, target = S.expoBase / (1 + (sc.W && S.view === 3 ? 0.55 * Math.pow(Math.max(fk, 0), 0.72) : fk) + (FX.adapt || 0));      // z ziemi oko nie nadąża – błysk oślepia
    const k = S.adaptNow ? 1 : target < S.expo ? 1 - Math.exp(-dt / 0.12) : 1 - Math.exp(-dt / 1.6);
    S.adaptNow = false;
    S.expo = Math.max(S.expoBase * 1e-4, S.expo + (target - S.expo) * k);
    // z wysoka Ziemia w dzień jest bardzo jasna – lekko przymknięte oko na dalekim widoku
    const eyeH = vlen(eyeE) - R_EARTH;
    const expo = S.expo * (S.night ? 1 : 1 - 0.25 * smooth(1e6, 8e6, eyeH));
    EU.uExposure.value = expo;
    EU.uStars.value = 1;

    // chmury: wspólne oświetlenie
    const camS = eyeS;
    for (const m of cloudParts) {
      if (!m.visible) continue;
      const U = m.material.uniforms;
      const hC = m.matrix.elements[13];
      const sC = sunC(hC, sunS);
      U.uSun.value.set(...sunS); U.uSunC.value.set(...sC);
      const day = smooth(-0.1, 0.35, sunS[1]);
      U.uAmb.value.set(SUN_I * 0.05 * day + 0.004, SUN_I * 0.07 * day + 0.005, SUN_I * 0.1 * day + 0.008);
      U.uCam.value.set(...camS); U.uExposure.value = expo; U.uTime.value = t;
      if (FX.light) { U.uLP.value.set(...FX.light); U.uLI.value.set(...FX.lightI); } else U.uLI.value.set(0, 0, 0);
    }
    for (const { m, U } of vol.list) {
      if (!m.visible) continue;
      const hC = U.uBox.value.z * 0.6, sC = sunC(hC, sunS), day = smooth(-0.1, 0.35, sunS[1]);
      U.uSun.value.set(...sunS); U.uSunC.value.set(...sC); U.uCam.value.set(...camS); U.uCamH.value = eyeH; U.uExposure.value = expo;
      U.uAmb.value.set(SUN_I * 0.05 * day + 0.004, SUN_I * 0.07 * day + 0.005, SUN_I * 0.1 * day + 0.008);
      if (FX.light) { U.uLP.value.set(...FX.light); U.uLI.value.set(...FX.lightI); } else U.uLI.value.set(0, 0, 0);
      U.uSteps.value = earth.level > 7 ? 56 : earth.level > 6 ? 42 : earth.level > 5 ? 34 : 26;
    }
    // widok z ziemi przy wybuchu jądrowym: jezioro w tajdze, podmuch i huk
    const gv = sc.W && S.view === 3;
    EU.uNoDepthNear.value = gv ? 1e12 : 0;
    if (gv) {
      if (!blast) blast = createBlastGround(anchor, { quest: /Quest|OculusBrowser/i.test(navigator.userAgent) });
      blast.group.position.y = -2;
      const M = sc.M, D = sc.views.low.d, loc = v => [vdot(v, F.dirS(P.right)), vdot(v, F.dirS(P.up)), -vdot(v, F.dirS(P.fwd))], sC = sunC(0, sunS), day = smooth(-0.1, 0.35, sunS[1]);
      const lv = FX.light ? vsub(FX.light, eyeS) : [0, 1, 0], ld = Math.max(vlen(lv), 1), bC = FX.lightI.map(x => x * 1e10 / (ld * ld)), Rs = M.shock(t);
      blast.group.visible = true;
      blast.update({ t, Rs, dist: D, pow: Math.cbrt(M.W / 1000), sun: loc(sunS), sunC: sC, amb: [SUN_I * 0.05 * day + 0.006, SUN_I * 0.07 * day + 0.008, SUN_I * 0.1 * day + 0.013],
        b: loc(vmul(lv, 1 / ld)), bC, haze: [0, 1, 2].map(i => sC[i] * [0.075, 0.08, 0.088][i] + 0.004 + bC[i] * 0.03), expo, px: pxPerRad(), real: S.real });
      const a = (Rs - D) / 345, pw = Math.cbrt(M.W / 1000);
      if (S.playing && S.speed <= 5 && a >= 0 && S.blastA < 0 && S.blastA > -5) { snd ||= createSound(); snd.hit(0.9, 90, 2.5); snd.hit(0.7, 55, 6); }
      if (snd || (a > 0 && a < 40)) { snd ||= createSound(); const w = S.playing && a > 0 ? Math.exp(-a / (6 * pw)) : 0; snd.noise('wiatr', 0.35 * w, 260 + 500 * w); snd.noise('grzmot', S.playing && a > 0 ? 0.4 * Math.exp(-a / (14 * pw)) : 0, 90); }
      S.blastA = a;
    } else { if (blast) blast.group.visible = false; if (snd) snd.silence(); S.blastA = NaN; }
    trail.U.uExposure.value = expo; mo.mU.uExposure.value = expo; mo.sU.uExposure.value = expo;
    if (ej.m.visible) { ej.U.uExposure.value = expo; ej.U.uCam.value.set(...eyeS); ej.U.uPx.value = pxPerRad(); }
    updateNames(sc.id === 'europe' && S.info, eyeS);
    if (aurora.m.visible) { aurora.U.uExposure.value = expo; aurora.U.uCam.value.set(...camS); aurora.U.uSunE.value.set(...sunE); }
    // jasne plamy: co najmniej ok. 0,5–1° średnicy, żeby były widoczne z setek km
    for (const [sp, size] of [[flashGlow, FX.glowSize || 0], [boltGlow, FX.boltSize || 0], [rockGlow, FX.rockSize || 0]]) {
      if (!sp.visible) continue;
      const d = sp.getWorldPosition(_v).distanceTo(eyePos);
      sp.scale.setScalar(Math.max(size, d * 0.012));
    }
    // wnętrze kopuły: oświetlone światłem odbitym od Ziemi
    if (cupola.g.visible) {
      const lit = 0.06 + 0.5 * smooth(-0.15, 0.3, vdot(vnorm(eyeE), sunE)) + Math.min(0.5, flashAtEye * 0.05);
      for (const m of cupola.mats) m.color.setScalar(Math.min(1, lit));
    }
    earth.tune(dt);
    screen.m.visible = S.info;
    S.hudT -= dt;
    if (S.info && S.hudT <= 0) { S.hudT = 0.25; drawScreen(); }
    S.menuT -= dt;
    if (S.playing && S.menuT <= 0) { S.menuT = 0.25; drawMenu(); }
  }

  // rozmiar piksela: ile pikseli przypada na radian widoku
  function pxPerRad() { const xr = renderer.xr.isPresenting, c = xr ? renderer.xr.getCamera().cameras[0] || camera : camera, h = xr && c.viewport ? c.viewport.w : renderer.domElement.height; return c.projectionMatrix.elements[5] * h / 2; }
  // nazwy miast nad Europą
  const CITIES = [[$t('Kołobrzeg'), 54.18, 15.58, 1], ['Warszawa', 52.23, 21.01], ['Kraków', 50.06, 19.94], ['Wrocław', 51.11, 17.03], ['Poznań', 52.41, 16.93], ['Gdańsk', 54.35, 18.65], ['Berlin', 52.52, 13.4], [$t('Londyn'), 51.51, -0.13], ['Dublin', 53.35, -6.26], [$t('Paryż'), 48.86, 2.35], ['Amsterdam', 52.37, 4.9], ['Hamburg', 53.55, 9.99], [$t('Praga'), 50.09, 14.42], [$t('Wiedeń'), 48.21, 16.37], [$t('Kopenhaga'), 55.68, 12.57], [$t('Monachium'), 48.14, 11.58], [$t('Lwów'), 49.84, 24.03], [$t('Kijów'), 50.45, 30.52], [$t('Sztokholm'), 59.33, 18.07], [$t('Budapeszt'), 47.5, 19.04]];
  let names = null;
  function updateNames(on, eyeS) {
    if (!on) { if (names) names.visible = false; return; }
    if (!names) {
      names = new THREE.Group(); world.add(names);
      for (const [n, la, lo, big] of CITIES) {
        const [cv, g] = makeCanvas(384, 96); g.font = `bold ${big ? 48 : 38}px system-ui, sans-serif`; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = 'rgba(0,10,30,0.75)'; g.fillStyle = big ? '#ffd27a' : '#ffffff';
        g.beginPath(); g.arc(192, 82, 7, 0, 7); g.stroke(); g.fill(); g.textAlign = 'center'; g.strokeText(n, 192, 40); g.fillText(n, 192, 40);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: keep(new THREE.CanvasTexture(cv)), transparent: true, depthTest: false, depthWrite: false }));
        sp.center.set(0.5, 0.15); sp.renderOrder = 25; sp.userData = { E: ecef(la, lo, 0) }; names.add(sp);
      }
    }
    names.visible = true;
    for (const sp of names.children) {
      const p = F.toS(sp.userData.E), d = vlen(vsub(p, eyeS)), up = vnorm(sp.userData.E), c = vdot(vnorm(vsub(eyeE, sp.userData.E)), up);      // c – jak wysoko stoisz nad horyzontem tego miasta
      sp.visible = c > 0.06; if (!sp.visible) continue;
      sp.position.set(...p); sp.scale.set(d * 0.2, d * 0.05, 1); sp.material.opacity = smooth(0.06, 0.2, c);
    }
  }

  // ---------------------------------------------------------------- opis i liczby
  function currentEvent(t) {
    const ev = SCEN[S.sc].events;
    let e = ev[0];
    for (const x of ev) if (t >= x.t) e = x;
    return e;
  }
  function stats(t) {
    const sc = SCEN[S.sc];
    const dist = curPose ? vlen(vsub(eyeE, F.E0)) : 0;
    const out = [];
    if (sc.id === 'aurora') {
      const act = t < 420 ? $t('spokojna') : t < 900 ? $t('subburza') : t < 1300 ? $t('pulsująca') : $t('słabnie');
      out.push([$t('Aktywność'), act], [$t('Wysokość zorzy'), '100–300 km'], [$t('Prędkość stacji'), fmt(orbit.speed * 3.6, 0) + ' km/h']);
    } else if (sc.id === 'volcano') {
      out.push([$t('Wysokość chmury'), km(volcano.H(t))], [$t('Średnica parasola'), km(2 * volcano.Ru(t))], [$t('Fala ciśnienia'), km(volcano.lamb(t))], [$t('Pioruny'), fmt(volcano.bolts(t) * 60, 0) + ' /min']);
    } else if (IMPACTS[sc.id]) {
      const impact = IMPACTS[sc.id];
      out.push([$t('Krater'), km(2 * impact.crater(t))], [$t('Głębokość krateru'), km(impact.depth(t))], [$t('Pióropusz'), km(impact.plume(t))], [$t('Fala w powietrzu'), km(impact.shock(t))], impact.water ? ['Tsunami', t > 0 ? km(impact.tsunami(t)) : '—'] : [$t('Trzęsienie ziemi'), t > 0 ? km(impact.seismic(t)) : '—']);
    } else if (sc.id === 'europe') {
      const g = llOf(vnorm(eyeE)); out.push([$t('Szerokość geogr.'), fmt(g[0], 1) + '° N'], [$t('Długość geogr.'), fmt(Math.abs(g[1]), 1) + '° ' + (g[1] < 0 ? 'W' : 'E')], [$t('Wysokość'), km(vlen(eyeE) - R_EARTH, 0)], [$t('Prędkość stacji'), fmt(orbit.speed * 3.6, 0) + ' km/h'], [$t('Do Kołobrzegu'), km(dist, 0)]);
    } else if (sc.id === 'moon') {
      const MF = moonFall;
      if (t < 0) {
        const r = MF.r(t), dS = r - R_EARTH, tide = 1.5 * 0.0123 * Math.pow(R_EARTH / r, 3) * R_EARTH;
        out.push([$t('Do zderzenia'), km(r - MF.rc)], [$t('Prędkość'), fmt(MF.v(r) / 1000, 2) + ' km/s'], [$t('Księżyc na niebie'), fmt(2 * Math.asin(Math.min(1, MF.RM / dS)) / DEG, 1) + '°'],
          [$t('Przypływ (teoria)'), r < 15e6 ? $t('ponad 8 km') : tide < 1000 ? fmt(tide, 0) + ' m' : km(tide, 1)]);
      } else {
        const arc = MF.front(t);
        out.push([$t('Ognista fala'), km(arc, 0)], [$t('Pokryta Ziemia'), fmt((1 - Math.cos(arc / R_EARTH)) / 2 * 100, 0) + '%'], [$t('Para skalna'), fmt(Math.round(MF.tSheet(t) / 100) * 100, 0) + ' K'], [$t('Energia'), $t('3,6·10³⁰ J')]);
      }
    } else {
      const M = sc.M || (sc.M = nukeModel(sc.W, sc.W > 5000));
      const top = t <= 0 ? 0 : M.zc(t) + M.hc(t);
      out.push([$t('Szczyt chmury'), t <= 0 ? '—' : km(top)], [$t('Szerokość kapelusza'), t <= 0 ? '—' : km(2 * M.rc(t))], [$t('Fala uderzeniowa'), km(M.shock(t))], [$t('Temp. kuli'), t <= 0 ? '—' : fmt(Math.round(M.temp(t) / 100) * 100, 0) + ' K']);
    }
    if (sc.id !== 'europe') out.push([$t('Odległość od Ciebie'), km(dist, 0)]);
    return out;
  }
  function drawScreen() {
    const { g, cv, tex } = screen, W = cv.width, H = cv.height, sc = SCEN[S.sc], t = S.t;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(6,12,24,0.88)'; roundRect(g, 0, 0, W, H, 34); g.fill();
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#9fb3e0'; g.font = '30px system-ui, sans-serif'; g.fillText(sc.name + ' · ' + sc.place, 34, 50);
    g.fillStyle = '#ffffff'; g.font = 'bold 64px system-ui, sans-serif'; g.fillText(fmtT(t), 34, 122);
    const ev = currentEvent(t);
    g.fillStyle = '#ffd27a'; g.font = 'bold 40px system-ui, sans-serif'; g.fillText(fitText(g, ev.title, W - 330), 300, 118);
    const st = stats(t);
    st.forEach(([k, v], i) => {
      const x = 34 + (i % 3) * 330, y = 178 + Math.floor(i / 3) * 76;
      g.fillStyle = '#8fa2c8'; g.font = '25px system-ui, sans-serif'; g.fillText(k, x, y);
      g.fillStyle = '#ffffff'; g.font = 'bold 36px system-ui, sans-serif'; g.fillText(v, x, y + 38);
    });
    g.fillStyle = '#d6def0'; g.font = '29px system-ui, sans-serif';
    wrap(g, ev.text, 34, 362, W - 68, 37, 5);
    tex.needsUpdate = true;
  }
  function fitText(g, txt, w) { let s = txt; while (g.measureText(s).width > w && s.length > 4) s = s.slice(0, -2); return s === txt ? s : s + '…'; }
  function wrap(g, text, x, y, w, lh, max) {
    const words = text.split(' '); let line = '', n = 0;
    for (const wd of words) {
      const test = line ? line + ' ' + wd : wd;
      if (g.measureText(test).width > w && line) { g.fillText(line, x, y + n * lh); line = wd; if (++n >= max) return; }
      else line = test;
    }
    if (line) g.fillText(line, x, y + n * lh);
  }

  // ---------------------------------------------------------------- menu
  // oś czasu nieliniowa (asinh): pierwsze sekundy błysku i długie minuty rozwoju chmury mieszczą się na jednym pasku
  const tA = t => Math.asinh(t / SCEN[S.sc].tau);
  const toF = t => { const sc = SCEN[S.sc]; return (tA(t) - tA(sc.t0)) / (tA(sc.t1) - tA(sc.t0)); };
  const fromF = f => { const sc = SCEN[S.sc]; return sc.tau * Math.sinh(tA(sc.t0) + f * (tA(sc.t1) - tA(sc.t0))); };
  function seek(t) { const sc = SCEN[S.sc]; S.t = clamp(t, sc.t0, sc.t1); S.bolt = null; S.adaptNow = true; drawMenu(); }
  function drawBar(g, b) {
    const sc = SCEN[S.sc], x0 = b.x + 30, x1 = b.x + b.w - 30, yT = b.y + 62, f = toF(S.t);
    const ev = currentEvent(S.t);
    g.font = 'bold 27px system-ui, sans-serif';
    g.fillText(fitText(g, `${fmtT(S.t)}  ·  ${ev.title}`, b.w - 40), b.x + b.w / 2, b.y + 26);
    g.fillStyle = '#1a2340'; roundRect(g, x0, yT - 7, x1 - x0, 14, 7); g.fill();
    g.fillStyle = '#ffb040'; roundRect(g, x0, yT - 7, Math.max(14, (x1 - x0) * f), 14, 7); g.fill();
    g.font = '17px system-ui, sans-serif';
    let last = -1e9;
    for (const e of sc.events) {
      if (!e.bar && !e.mark) continue;
      const x = x0 + (x1 - x0) * toF(e.t);
      g.fillStyle = '#ffe070'; g.fillRect(x - 2, yT - 14, 4, 28);
      if (e.bar && x - last > 56) { g.fillStyle = '#ffffff'; g.fillText(e.bar, x, yT + 27); last = x; }
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + (x1 - x0) * f, yT, 16, 0, Math.PI * 2); g.fill();
  }
  const F24 = 'bold 24px system-ui, sans-serif', F27 = 'bold 27px system-ui, sans-serif';
  const buttons = [
    { id: 'obBar', draw: drawBar, drag: f => seek(fromF(f)), x: 18, y: 332, w: 988, h: 100 },
    { id: 'obPlay', label: () => (S.playing ? $t('❚❚ Pauza') : S.t >= SCEN[S.sc].t1 ? $t('⟲ Od nowa') : $t('▶ Start')), x: 18, y: 440, w: 156, h: 86, small: true, font: F27 },
    { id: 'obRestart', label: $t('⟲ Początek'), x: 180, y: 440, w: 150, h: 86, small: true, font: F24 },
    ...SPEEDS.map((v, i) => ({ id: 'obSpd' + i, label: SPEED_LABELS[i], x: 336 + i * 74.5, y: 440, w: 70, h: 86, small: true, font: F24, active: () => S.speed === v })),
    ...ORDER.map((i, k) => ({ id: 'obSc' + i, label: SCEN[i].short, x: 18 + k * 124, y: 534, w: 120, h: 86, small: true, font: 'bold 21px system-ui, sans-serif', active: () => S.sc === i })),
    ...VIEWS.map((v, i) => ({ id: 'obView' + i, label: v, sub: () => viewSub(i), x: 18 + i * 122, y: 628, w: 116, h: 86, small: true, font: F24, subFont: '17px system-ui, sans-serif', active: () => S.view === i })),
    { id: 'obNight', label: () => (S.night ? $t('Noc') : $t('Dzień')), sub: $t('pora'), x: 634, y: 628, w: 118, h: 86, small: true, font: F27, subFont: '18px system-ui, sans-serif' },
    { id: 'obInfo', label: $t('Opis'), sub: () => (S.info ? $t('widoczny') : $t('ukryty')), x: 758, y: 628, w: 118, h: 86, small: true, font: F27, subFont: '18px system-ui, sans-serif', active: () => S.info },
    { id: 'obPress', label: $t('Ciśnienie'), sub: () => (S.press ? $t('pokazane') : $t('ukryte')), x: 882, y: 628, w: 124, h: 86, small: true, font: F24, subFont: '18px system-ui, sans-serif', active: () => S.press },
  ];
  function viewSub(i) {
    if (i === 0) return $t('przelot ISS');
    const v = SCEN[S.sc].views[VIEW_KEYS[i]];
    return v.sub || (v.h > 1e6 ? $t('wys. ') + fmt(v.h / 1000, 0) + ' km' : $t('orbita'));
  }
  function onButton(id) {
    const sc = SCEN[S.sc];
    if (id === 'obPlay') { if (S.t >= sc.t1) S.t = sc.t0; S.playing = !S.playing; }
    else if (id === 'obRestart') { S.t = sc.t0; S.playing = true; S.bolt = null; S.expo = S.expoBase; }
    else if (id.startsWith('obSpd')) { S.speed = SPEEDS[+id.slice(5)]; S.playing = true; }
    else if (id.startsWith('obSc')) setScenario(+id.slice(4));
    else if (id.startsWith('obView')) { S.view = +id.slice(6); if (S.view === 0) setPass(S.t + 200 > sc.t1 ? sc.tPass : Math.max(sc.tPass, S.t + 200)); }
    else if (id === 'obNight') { S.night = !S.night; setSky(); S.adaptNow = true; }
    else if (id === 'obInfo') S.info = !S.info;
    else if (id === 'obPress') S.press = !S.press;
  }
  function speedStep(d) { const i = clamp(SPEEDS.indexOf(S.speed) + d, 0, SPEEDS.length - 1); S.speed = SPEEDS[i]; drawMenu(); }

  function layout() {
    const fwd = horizontalForward();
    anchor.position.copy(eyePos);
    anchor.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-fwd.x, -fwd.z));
    if (!renderer.xr.isPresenting) orbitControls.target.copy(eyePos).addScaledVector(fwd, 0.25).add(new THREE.Vector3(0, -0.25 * Math.tan(COMFORT), 0));
  }

  setScenario(ctx.startScenario ?? ORDER[0]);
  layout();
  update(0);

  return {
    group, buttons, menuH: 726,
    hint: $t('A: pauza · B: widok · prawa gałka ◀ ▶ przewiń, ▲▼ tempo'),
    layout, update, onButton,
    focus() { orbitControls.target.copy(eyePos).addScaledVector(horizontalForward(), 0.25).add(new THREE.Vector3(0, -0.25 * Math.tan(COMFORT), 0)); },
    status() {
      return `${SCEN[S.sc].short}  ·  ${fmtT(S.t)}  ·  ${VIEWS[S.view]}  ·  ${SPEED_LABELS[SPEEDS.indexOf(S.speed)]}${S.playing ? '' : $t('  ·  pauza')}`;
    },
    onControllerButton(hand, index, btn) {
      if (hand !== 'right') return;
      if (index === btn.A) { onButton('obPlay'); drawMenu(); }
      if (index === btn.B) { onButton('obView' + (S.view + 1) % VIEWS.length); drawMenu(); }
    },
    stick(ctrl, dt, axes) {
      const gp = ctrl.userData.inputSource && ctrl.userData.inputSource.gamepad;
      if (!gp || ctrl.userData.handedness !== 'right' || gp.axes.length <= axes.y) return;
      const x = gp.axes[axes.y - 1], y = gp.axes[axes.y];
      if (Math.abs(x) > axes.dead) seek(fromF(clamp(toF(S.t) + x * dt * 0.06, 0, 1)));
      if (Math.abs(y) > 0.6 && Math.abs(S.stickY) <= 0.6) speedStep(y < 0 ? 1 : -1);
      S.stickY = y;
    },
    onKey(e) {
      const sc = SCEN[S.sc];
      if (e.key === ' ') onButton('obPlay');
      else if (e.key === 'Home') onButton('obRestart');
      else if (e.key === 'ArrowLeft') seek(fromF(toF(S.t) - 0.02));
      else if (e.key === 'ArrowRight') seek(fromF(toF(S.t) + 0.02));
      else if (e.key === '.') speedStep(1);
      else if (e.key === ',') speedStep(-1);
      else if (e.key.toLowerCase() === 'v') onButton('obView' + (S.view + 1) % VIEWS.length);
      else if ('12345'.includes(e.key) && e.key !== '') onButton('obView' + (+e.key - 1));
      else if (e.key.toLowerCase() === 'n') onButton('obNight');
      else if (e.key.toLowerCase() === 'p') onButton('obPress');
      else if (e.key.toLowerCase() === 'i') onButton('obInfo');
      else if (e.key.toLowerCase() === 's') onButton('obSc' + ORDER[(ORDER.indexOf(S.sc) + 1) % ORDER.length]);
      else return;
      void sc;
      drawMenu();
    },
    debug: { S, SCEN, setScenario, seek, earth, world, anchor, vol, im, mo, moonFall, aurora, cupola, setPass, get orbit() { return orbit; }, nukeModel, volcano, IMPACTS, ej },
    dispose() {
      earth.dispose(); vol.dispose(); ej.dispose(); if (blast) blast.dispose(); if (snd) snd.stop();
      for (const d of disposables) d.dispose && d.dispose();
      group.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
      });
    },
  };
}
