// Tryb „Lądowanie”: powrót statku z orbity – hamowanie silnikiem, pół okrążenia lotu swobodnego, wejście w atmosferę
// w obłoku plazmy, opadanie brzuchem jak spadochroniarz, obrót do pionu i złapanie przez ramiona wieży.
// Plik ładowany dopiero po wybraniu trybu i w całości usuwany po wyjściu z niego.
//
// Układy współrzędnych (jak w „Starcie rakiety”):
//  • ECEF – związany z Ziemią, liczony w JS (podwójna precyzja),
//  • „wyrzutnia” – x = wschód, y = góra, z = południe [m]; w nim leżą statek, wieża i teren (grupa `world`),
//  • statek – oś y = nos, +z = brzuch (czarna osłona termiczna), x = y × z; początek w środku dna.
import { $t, LOCALE } from '../lang/lang.js';
import * as THREE from 'three';
import { createSound, soundOn, setSound } from './sound.js';
import { createEarth, REGIONS, ecef, enu, sunDir, sunTransmittance, R_EARTH } from './earth.js';
import { computeFlight, SITE, SHIP, CATCH_Y, CG_Y, PIN_Y, T0, DV, OMEGA } from './landing-flight.js';
import { createKolobrzeg, SEA_Y, PIER, PIER_H } from './kolobrzeg.js';
import { createCumulus } from './cumulus.js';
import { buildPad } from './rocket-model.js';

const DEG = Math.PI / 180, CLEAR_W = 28000 / R_EARTH;
const VIEWS = [$t('Kabina'), $t('Pościg'), $t('Spód'), $t('Z ziemi'), $t('Klapa'), $t('Silniki'), $t('Z wieży'), $t('Z mola'), $t('Dookoła'), $t('Dron')];
const onGround = v => v === 3 || v === 6 || v === 7 || v === 9;    // widz stoi w miejscu, statek przylatuje do niego
const SPEEDS = [0, 1, 2, 5, 10, 30, 100];          // 0 = tempo automatyczne
const SPEED_LABELS = ['Auto', '×1', '×2', '×5', '×10', '×30', '×100'];
const TOWER = [-1105, 0, 233];                     // wieża na drugim stanowisku, 1,1 km na zachód od wyrzutni
const TW = 12, TOWER_H = 146;                      // przekrój i wysokość wieży [m]
const ARM_GAP = 13.5;                              // od osi wieży do osi złapanego statku [m]
const SKY_DAY = { elev: 32, az: 240 }, SKY_NIGHT = { elev: -28, az: 290 };   // lądowanie po południu: start nad oceanem o świcie
const CABIN_Y = 41;                                // oczy załogi nad dnem statku
const CABIN_Z = -2.9;                              // … i bliżej strony zawietrznej (z oknami)
const WINDOWS = [[-1.3, -0.2, 0.85, 1.4], [0, -0.3, 1.05, 1.75], [1.3, -0.2, 0.85, 1.4]];   // okna: łuk od środka, wysokość względem oczu, szer., wys. [m]

const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vmul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vnorm = a => vmul(a, 1 / Math.hypot(a[0], a[1], a[2]));
const vlin = (a, s, b, t) => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fmt = (v, d = 0) => v.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
function fmtT(t) {
  const s = Math.abs(t), m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `T${t < 0 ? '−' : '+'}${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
const fmtKm = m => (m < 10000 ? fmt(m, 0) + ' m' : fmt(m / 1000, m < 100000 ? 1 : 0) + ' km');

export function create(ctx) {
  const { renderer, eyePos, horizontalForward, makeCanvas, canvasTexture, roundRect, drawMenu, orbitControls } = ctx;
  const S = { t: T0, playing: true, speed: 0, view: 0, night: false, hudT: 0, menuT: 0, real: 0, stickY: 0, lowQ: false, orb: 0.6 };

  // ---------------------------------------------------------------- tor lotu
  const F = computeFlight();
  const EV = F.ev, rows = F.rows, land = F.land;
  const T_END = EV.end;
  function sample(t) {
    const k = clamp((t - T0) / F.store, 0, rows.length - 1.001), i = Math.floor(k), f = k - i;
    const a = rows[i], b = rows[i + 1], o = {};
    for (const key in a) o[key] = a[key] + (b[key] - a[key]) * f;
    return o;
  }
  function landSample(t) {
    const k = clamp((t - land[0].t) / 0.1, 0, land.length - 1.001), i = Math.floor(k), f = k - i;
    const a = land[i], b = land[i + 1], o = { done: a.done && t >= EV.catch };
    for (const key of ['x', 'y', 'u', 'w', 'ax', 'ay']) o[key] = a[key] + (b[key] - a[key]) * f;
    return o;
  }

  // ---------------------------------------------------------------- układ wyrzutni i punkt złapania
  const padE = ecef(SITE.lat, SITE.lon, 0);
  const B0 = enu(SITE.lat, SITE.lon);
  const south = vmul(B0.north, -1);
  const toPad = X => { const d = vsub(X, padE); return [vdot(d, B0.east), vdot(d, B0.up), vdot(d, south)]; };
  const dirToPad = v => [vdot(v, B0.east), vdot(v, B0.up), vdot(v, south)];
  const padToEcef = p => vadd(padE, vadd(vadd(vmul(B0.east, p[0]), vmul(B0.up, p[1])), vmul(south, p[2])));
  const mPad = new THREE.Matrix3().set(B0.east[0], B0.up[0], south[0], B0.east[1], B0.up[1], south[1], B0.east[2], B0.up[2], south[2]);
  const az = SITE.az * DEG;
  const fPad = [Math.sin(az), 0, -Math.cos(az)];                       // kierunek lotu nad wieżą (poziomo)
  const groundY = (x, z) => -(x * x + z * z) / (2 * R_EARTH);
  const Cxz = vadd(TOWER, vmul(fPad, ARM_GAP));
  const C = [Cxz[0], groundY(Cxz[0], Cxz[2]), Cxz[2]];                // punkt na ziemi pod osią złapanego statku
  const P0 = vnorm(padToEcef(C));
  const latC = Math.asin(P0[2]) / DEG, lonC = Math.atan2(P0[1], P0[0]) / DEG, BC = enu(latC, lonC);
  const D0 = vlin(BC.north, Math.cos(az), BC.east, Math.sin(az));
  const upC = dirToPad(P0), fC = dirToPad(D0);
  const sideC = vnorm(vcross(upC, fC));
  const towerP = [TOWER[0], groundY(TOWER[0], TOWER[2]), TOWER[2]];

  const PSI_FLIP = rows[rows.length - 1].psi;
  const spin = (v, t) => { const a = OMEGA * t, c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[1] * s, v[1] * c - v[0] * s, v[2]]; };
  function shipAt(t) {
    const o = {};
    let psi;
    if (t < EV.flip) {
      const s = sample(t), dt = t - EV.flip, a = s.g / R_EARTH + F.wT * dt;            // tor stoi w przestrzeni, a Ziemia obraca się pod nim
      const upE = spin(vlin(P0, Math.cos(a), D0, Math.sin(a)), dt), fE = spin(vlin(D0, Math.cos(a), P0, -Math.sin(a)), dt);
      o.upE = upE; o.pos = toPad(vmul(upE, s.r)); o.up = dirToPad(upE); o.f = dirToPad(fE);
      o.h = s.r - R_EARTH;
      const vat = s.vt - F.vTrack * s.r / R_EARTH;
      o.vAir = Math.hypot(s.vr, vat); o.vIn = Math.hypot(s.vr, s.vt);
      o.vhat = vnorm(vlin(o.f, vat, o.up, s.vr));
      o.fv = vlin(o.f, s.fT, o.up, s.fR);
      o.vac = s.thr; o.sl = 0;
      o.heat = s.heat; o.dist = -s.g; o.mach = s.mach; o.vr = s.vr;
      o.m = s.m;
      psi = t < EV.turn0 ? Math.PI : Math.PI + (EV.psiE - Math.PI) * smooth(EV.turn0, EV.turn0 + 240, t);
      if (s.alpha > 0.01) psi = s.psi;
    } else {
      const L = landSample(t);
      const drop = 1.6 * smooth(EV.catch + 0.5, EV.catch + 4, t);      // ramiona uginają się i zjeżdżają o 1,6 m
      o.up = upC; o.f = fC; o.upE = P0;
      o.pos = vadd(vadd(C, vmul(fC, L.x)), vmul(upC, L.y - drop));
      o.h = L.y - CG_Y; o.vAir = Math.hypot(L.u, L.w); o.vIn = o.vAir; o.vr = L.w;
      o.vhat = o.vAir > 0.05 ? vnorm(vlin(fC, L.u, upC, L.w)) : vmul(upC, -1);
      o.fv = L.done ? vmul(upC, 9.81) : vlin(fC, L.ax, upC, L.ay + 9.81);
      const a = Math.hypot(L.ax, L.ay + 9.81);
      o.vac = 0; o.sl = L.done ? 0 : clamp(a / 16, 0.35, 1) * smooth(EV.flip - 0.2, EV.flip + 0.8, t);
      o.heat = 0; o.dist = Math.abs(L.x); o.mach = o.vAir / 340; o.m = rows[rows.length - 1].m - 9000 * smooth(EV.flip, EV.catch, t);
      const psiT = Math.atan2(L.ay + 9.81, L.ax);
      psi = L.done ? Math.PI / 2 : PSI_FLIP + (psiT - PSI_FLIP) * smooth(EV.flip, EV.flip + 4.5, t);
      o.L = L;
    }
    o.psi = psi;
    o.N = vlin(o.f, Math.cos(psi), o.up, Math.sin(psi));
    o.B = vlin(o.f, Math.sin(psi), o.up, -Math.cos(psi));
    o.X = vcross(o.N, o.B);
    o.base = vsub(o.pos, vmul(o.N, CG_Y));
    o.gLoad = Math.hypot(...o.fv) / 9.81;
    o.plasma = Math.pow(clamp(o.heat / EV.heatMax, 0, 1), 1.4);
    o.tempK = o.heat > 0 ? Math.pow(0.7 * o.heat / (0.85 * 5.67e-8), 0.25) : 0;   // osłona: równowaga promieniowania
    return o;
  }

  // ---------------------------------------------------------------- Słońce
  let sunE = [1, 0, 0], sunP = [1, 0, 0];
  function setSky() {
    const k = S.night ? SKY_NIGHT : SKY_DAY;
    sunE = sunDir(SITE.lat, SITE.lon, k.elev, k.az);
    sunP = dirToPad(sunE);
    land0.setSun(sunP); clouds.setSun(sunP);
    sunLight.position.set(...vmul(sunP, 1000));
  }

  // ---------------------------------------------------------------- scena
  const group = new THREE.Group(); group.name = 'mode17';
  const anchor = new THREE.Group(); group.add(anchor);
  const world = new THREE.Group(); world.matrixAutoUpdate = false; anchor.add(world);
  const earth = createEarth({ renderer, region: REGIONS.europa, fine: REGIONS.pomorze, clear: { lat: SITE.lat, lon: SITE.lon, radiusKm: 28 } });
  group.add(earth.mesh);
  const disposables = [];
  const keep = x => { disposables.push(x); return x; };

  const sunLight = new THREE.DirectionalLight(0xffffff, 3.0);
  world.add(sunLight, sunLight.target);
  const hemi = new THREE.HemisphereLight(0x8fb4e8, 0x8c8a78, 0.8);
  world.add(hemi);

  // okolica (plaża, las, Kołobrzeg), chmury nad nią i wyrzutnia z trybu „Start rakiety”
  const land0 = createKolobrzeg({ keep, aniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }); world.add(land0.group);
  const clouds = createCumulus({ renderer, U: land0.U, keep, near: [[-3300, 1100, 900, 760, 0], [-2300, 1080, -700, 520, 1], [300, 1150, 1500, 800, 2], [900, 1080, -900, 640, 1]] }); world.add(clouds.group);
  const padM = land0.collector(), padG = land0.collector(); buildPad(padM, padG, 6); padM.mesh(); padG.mesh();

  // ---------------------------------------------------------------- wieża z ramionami
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
  const site = new THREE.Group(); world.add(site);
  site.position.set(...towerP);
  site.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(fPad[0], fPad[2]));
  // w układzie `site`: +x = w bok, +y = góra, +z = od wieży w stronę statku (kierunek lotu)
  const latticeTex = (() => {
    const [cv, g] = makeCanvas(128, 128);
    g.clearRect(0, 0, 128, 128);
    g.strokeStyle = '#9a9ca0'; g.lineWidth = 7;
    g.strokeRect(3, 3, 122, 122);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(128, 128); g.moveTo(128, 0); g.lineTo(0, 128); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke();
    const t = keep(canvasTexture(cv)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, TOWER_H / 6); return t;
  })();
  const towerMat = new THREE.MeshLambertMaterial({ map: latticeTex, alphaTest: 0.5, side: THREE.DoubleSide, color: 0xb0aaa4 });
  const steelL = lam(0x6d6f73), concrete = lam(0xb8b4aa), darkL = lam(0x2a2a2a);
  site.add(box(TW, TOWER_H, TW, towerMat, 0, TOWER_H / 2, 0));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) site.add(box(0.9, TOWER_H, 0.9, steelL, x * (TW / 2 - 0.45), TOWER_H / 2, z * (TW / 2 - 0.45)));
  site.add(box(TW + 1, 2.5, TW + 1, steelL, 0, TOWER_H + 1.2, 0));
  site.add(box(0.8, 22, 0.8, steelL, 0, TOWER_H + 13, 0));                         // maszt odgromowy
  site.add(box(70, 1, 70, concrete, 0, -0.18, 10));
  // stół startowy obok (pusty) – tu statek trafia po zdjęciu z ramion
  site.add(box(20, 18, 20, concrete, 0, 9.3, 34));
  site.add(box(9.5, 2, 9.5, darkL, 0, 19, 34));
  // wózek z ramionami: jeździ po wieży w górę i w dół
  const carriage = new THREE.Group(); site.add(carriage);
  const ARM_Y = CATCH_Y + PIN_Y - 0.4 - 0.6;                                     // ślizgi ramion tuż pod trzpieniami statku
  carriage.position.y = ARM_Y;
  carriage.add(box(TW + 2.4, 7, TW + 2.4, lam(0x4d5056), 0, -2, 0));
  const armMat = lam(0x5a5d63), padMat = lam(0x2b2b2b);
  const arms = [-1, 1].map(sd => {
    const pv = new THREE.Group(); pv.position.set(sd * (TW / 2 - 0.2), -1.2, TW / 2 - 0.5); carriage.add(pv);
    const L = 24;
    const a = box(2.2, 2.6, L, armMat, 0, 0, L / 2); pv.add(a);
    a.add(box(2.4, 0.5, 9, padMat, 0, 1.55, ARM_GAP - (TW / 2 - 0.5) - L / 2));    // ślizg pod trzpień statku
    for (let i = 0; i < 6; i++) a.add(box(2.3, 2.7, 0.25, lam(0x3e4046), 0, 0, -L / 2 + 2 + i * 4));
    return { pv, sd };
  });
  // lampy (w nocy świecą)
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
  for (const y of [40, 80, 120]) for (const sd of [-1, 1]) site.add(box(1.6, 1, 0.6, lampMat, sd * 4.5, y, TW / 2 + 0.4));
  const flood = new THREE.PointLight(0xfff0dc, 0, 420, 0); flood.position.set(50, 80, 55); site.add(flood);
  const lampGlows = [];

  // cienie wieży i statku na betonie
  const shT = land0.collector(); shT.box(TOWER[0], 0.5, TOWER[2], TW, TOWER_H, TW, [0, 0, 0]); shT.box(TOWER[0] + 15, CATCH_Y + PIN_Y - 4, TOWER[2], 26, 3, 12, [0, 0, 0]); const m0 = shT.mesh(); land0.group.remove(m0);
  const shS = land0.collector(); shS.cyl(0, 0, 0, SHIP.R, SHIP.R, 42, [0, 0, 0], 14); shS.cyl(0, 42, 0, SHIP.R, 1, 10, [0, 0, 0], 14); const m1 = shS.mesh(); land0.group.remove(m1);
  const shadeT = land0.shadowOf(m0.geometry), shadeS = land0.shadowOf(m1.geometry); world.add(shadeT.m, shadeS.m);

  // ---------------------------------------------------------------- statek (własny projekt; początek w środku dna, oś y = nos, +z = brzuch)
  const shipG = new THREE.Group(); world.add(shipG);
  const R = SHIP.R;
  const tileTex = (() => {
    const n = 256, [cv, g] = makeCanvas(n, n);
    g.fillStyle = '#1b1c1f'; g.fillRect(0, 0, n, n);
    g.strokeStyle = '#2f3136'; g.lineWidth = 3;
    const s = n / 8, hgt = s * Math.sqrt(3) / 2;
    for (let row = -1; row < 11; row++) for (let col = -1; col < 10; col++) {
      const cx = col * s * 1.5, cy = row * hgt * 2 + (col % 2 ? hgt : 0);
      g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(cx + s * 0.98 * Math.cos(k * Math.PI / 3), cy + s * 0.98 * Math.sin(k * Math.PI / 3)); g.closePath(); g.stroke();
    }
    const t = keep(canvasTexture(cv)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 22); return t;
  })();
  const steel = new THREE.MeshPhongMaterial({ color: 0xaeb3ba, specular: 0x8a9098, shininess: 55 });
  const tiles = new THREE.MeshPhongMaterial({ color: 0xffffff, map: tileTex, specular: 0x111111, shininess: 8, emissive: 0x000000 });
  const tilesFlap = new THREE.MeshPhongMaterial({ color: 0x202124, specular: 0x111111, shininess: 8, emissive: 0x000000 });
  const engM = new THREE.MeshLambertMaterial({ color: 0x3a3632, side: THREE.DoubleSide });
  shipG.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, 41, 56, 1, true).translate(0, 20.5, 0), steel));
  shipG.add(new THREE.Mesh(new THREE.CylinderGeometry(R + 0.035, R + 0.035, 40.4, 40, 1, true, -Math.PI / 2, Math.PI).translate(0, 20.7, 0), tiles));
  const noseProf = [];
  for (let i = 0; i <= 16; i++) { const u = i / 16; noseProf.push(new THREE.Vector2(R * Math.cos(u * Math.PI / 2) ** 0.75 * (1 - 0.02 * u) + 1e-3, 41 + 11 * Math.sin(u * Math.PI / 2))); }
  shipG.add(new THREE.Mesh(new THREE.LatheGeometry(noseProf, 56), steel));
  const noseTiles = noseProf.map(p => new THREE.Vector2(p.x * 1.008 + 0.02, p.y));
  shipG.add(new THREE.Mesh(new THREE.LatheGeometry(noseTiles.slice(0, 15), 28, -Math.PI / 2, Math.PI), tiles));
  shipG.add(new THREE.Mesh(new THREE.CircleGeometry(R, 40).rotateX(Math.PI / 2), lam(0x2c2c2e)));
  // silniki: 3 atmosferyczne w środku, 3 próżniowe (duże dysze) przy brzegu
  const bell = (r0, r1, len, x, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 20, 1, true), engM); m.position.set(x, -len / 2, z); shipG.add(m); };
  for (let i = 0; i < 3; i++) { const a = i * 2 * Math.PI / 3; bell(0.35, 0.65, 2.0, 1.05 * Math.cos(a), 1.05 * Math.sin(a)); }
  for (let i = 0; i < 3; i++) { const a = i * 2 * Math.PI / 3 + Math.PI / 3; bell(0.45, 1.15, 3.2, 2.9 * Math.cos(a), 2.9 * Math.sin(a)); }
  // okna kabiny (strona zawietrzna, −z) i trzpienie do ramion wieży
  const winM = new THREE.MeshBasicMaterial({ color: 0x0b0e14 });
  for (const [x, y, w, hh] of WINDOWS) {
    const ang = x / R, m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), winM);
    m.position.set(R * Math.sin(ang) * 1.004, CABIN_Y + y, -R * Math.cos(ang) * 1.004); m.rotation.y = Math.PI - ang; shipG.add(m);
  }
  for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.4, 12).rotateZ(Math.PI / 2), steelL); p.position.set(sd * (R + 0.6), PIN_Y, 0); shipG.add(p); }
  // klapy: zawias wzdłuż kadłuba po bokach (trochę po stronie brzucha); kąt 0 = rozłożone na boki
  const flaps = [];
  const edgeGlowTex = (() => {
    const n = 64, [cv, g] = makeCanvas(n, n), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,230,200,1)'); gr.addColorStop(0.35, 'rgba(255,150,90,0.55)'); gr.addColorStop(1, 'rgba(255,90,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    return keep(new THREE.CanvasTexture(cv));
  })();
  const edgeGlowM = new THREE.MeshBasicMaterial({ map: edgeGlowTex, color: 0xffb080, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 });
  for (const [y0, y1, w0, w1, fwd] of [[2, 13.5, 5.2, 4.4, false], [40.5, 47.5, 3.6, 2.2, true]]) {
    for (const sd of [-1, 1]) {
      const pv = new THREE.Group(); pv.position.set(sd * (R - 0.25), (y0 + y1) / 2, 1.3); shipG.add(pv);
      const shape = new THREE.Shape([new THREE.Vector2(0, -(y1 - y0) / 2), new THREE.Vector2(w0, -(y1 - y0) / 2 + 0.6), new THREE.Vector2(w1, (y1 - y0) / 2 - 0.4), new THREE.Vector2(0, (y1 - y0) / 2)]);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false }).translate(0, 0, -0.175);
      const m = new THREE.Mesh(geo, steel);
      m.add(new THREE.Mesh(new THREE.ShapeGeometry(shape).translate(0, 0, 0.185), tilesFlap));   // spód klapy: płytki osłony
      m.scale.x = sd; pv.add(m);
      // żar plazmy opływającej krawędź klapy
      const eg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), edgeGlowM);
      eg.position.set(sd * (w0 + w1) / 2, 0, 0.6); eg.scale.set(4.5, (y1 - y0) * 1.25, 1); pv.add(eg);
      const eg2 = eg.clone(); eg2.rotation.y = Math.PI / 2; eg2.scale.set(3.5, (y1 - y0) * 1.25, 1); eg2.position.x = sd * Math.max(w0, w1) * 0.9; pv.add(eg2);
      flaps.push({ pv, sd, fwd, glow: [eg, eg2] });
    }
  }

  // ---------------------------------------------------------------- płomienie silników (jak przy starcie)
  function makePlume(o) {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 24, 24, true).translate(0, -0.5, 0);
    const U = { uR0: { value: o.r0 }, uR1: { value: o.r1 }, uLen: { value: o.len }, uK: { value: o.k || 1 }, uI: { value: 0 }, uTime: { value: 0 },
      uDia: { value: o.dia || 0 }, uCol0: { value: new THREE.Color(o.c0) }, uCol1: { value: new THREE.Color(o.c1) }, uDecay: { value: o.decay || 2.5 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uR0, uR1, uLen, uK;
varying float vS; varying vec3 vN, vV;
void main() {
  float s = -position.y;
  float r = mix(uR0, uR1, pow(s, uK));
  vec3 p = vec3(position.x * r, -s * uLen, position.z * r);
  float dr = (uR1 - uR0) * uK * pow(max(s, 1e-3), uK - 1.0) / uLen;
  vec3 n = normalize(vec3(position.x, dr, position.z));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz); vS = s;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI, uTime, uDia, uLen, uDecay; uniform vec3 uCol0, uCol1;
varying float vS; varying vec3 vN, vV;
void main() {
  #include <logdepthbuf_fragment>
  float soft = pow(abs(dot(vN, vV)), 1.6);
  float core = exp(-vS * uDecay) * smoothstep(0.0, 0.02, vS + 0.005);
  float dia = 1.0 + uDia * 0.9 * pow(0.5 + 0.5 * cos(vS * uLen / 3.0 * 6.2832), 6.0) * exp(-vS * 3.0);
  float fl = 0.88 + 0.12 * sin(uTime * 53.0 + vS * 31.0) * sin(uTime * 37.0 - vS * 17.0);
  vec3 c = mix(uCol0, uCol1, smoothstep(0.0, 0.7, vS)) * core * dia * fl;
  gl_FragColor = vec4(c * soft * uI, 1.0);
}`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; m.renderOrder = 6;
    return { m, U };
  }
  const slPlumes = [];
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3, core = makePlume({ r0: 0.62, r1: 1.0, len: 9, c0: 0xfff0e0, c1: 0xff9a50, decay: 2.2, dia: 1 });
    const out = makePlume({ r0: 0.7, r1: 3.2, len: 26, c0: 0xffb070, c1: 0xd06030, decay: 2.6, k: 0.8 });
    for (const p of [core, out]) { p.m.position.set(1.05 * Math.cos(a), -2.0, 1.05 * Math.sin(a)); shipG.add(p.m); }
    slPlumes.push(core, out);
  }
  const vacCore = makePlume({ r0: 1.1, r1: 1.8, len: 10, c0: 0xfff2ea, c1: 0xff9c60, decay: 2.5 });
  const vacOut = makePlume({ r0: 1.15, r1: 30, len: 90, c0: 0xffa478, c1: 0x9a6048, decay: 2.2, k: 0.45 });
  for (const p of [vacCore, vacOut]) { p.m.position.set(2.9 * Math.cos(Math.PI / 3), -3.2, 2.9 * Math.sin(Math.PI / 3)); shipG.add(p.m); }
  const plumes = [...slPlumes, vacCore, vacOut];
  const glowTex = (() => {
    const n = 128, [cv, g] = makeCanvas(n, n), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,240,215,0.9)'); gr.addColorStop(0.42, 'rgba(255,170,120,0.3)'); gr.addColorStop(1, 'rgba(255,120,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    return keep(new THREE.CanvasTexture(cv));
  })();
  const makeGlow = (parent, col) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    sp.renderOrder = 7; parent.add(sp); return sp;
  };
  const glowEng = makeGlow(shipG, 0xffd8a0); glowEng.position.set(0, -4, 0);
  for (const y of [40, 80, 120]) for (const sd of [-1, 1]) {
    const sp = makeGlow(site, 0xfff2e0); sp.position.set(sd * 4.5, y, TW / 2 + 1.2); sp.scale.setScalar(9); sp.visible = false; lampGlows.push(sp);
  }
  const glowPl = makeGlow(world, 0xffa080);

  // ---------------------------------------------------------------- plazma: świecąca warstwa przed osłoną i smuga za statkiem
  const NOISE = `
float hsh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hsh(i), hsh(i + vec3(1, 0, 0)), f.x), mix(hsh(i + vec3(0, 1, 0)), hsh(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hsh(i + vec3(0, 0, 1)), hsh(i + vec3(1, 0, 1)), f.x), mix(hsh(i + vec3(0, 1, 1)), hsh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
  const sheathU = { uI: { value: 0 }, uTime: { value: 0 }, uFlow: { value: new THREE.Vector3(0, 0, 1) }, uHot: { value: 0.5 } };
  const sheath = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    uniforms: sheathU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vL, vN, vV; varying float vD;
void main() {
  vL = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vD = -mv.z;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI, uTime, uHot; uniform vec3 uFlow;
varying vec3 vL, vN, vV; varying float vD;
${NOISE}
void main() {
  #include <logdepthbuf_fragment>
  float rim = 1.0 - abs(dot(vN, vV));
  float front = smoothstep(-0.5, 0.85, dot(normalize(vL), uFlow));
  float n = vnoise(vL * vec3(5.0, 1.6, 5.0) + uFlow * uTime * 9.0) * 0.6 + vnoise(vL * vec3(11.0, 4.0, 11.0) + uFlow * uTime * 17.0) * 0.4;
  vec3 pink = vec3(1.0, 0.32, 0.62), orange = vec3(1.0, 0.52, 0.18), white = vec3(1.0, 0.85, 0.7);
  vec3 col = mix(pink, mix(orange, white, front * front * uHot), smoothstep(0.1, 0.9, front * (0.4 + 0.6 * uHot)));
  float I = uI * (0.12 + 0.88 * pow(rim, 1.3)) * (0.15 + 1.2 * front * front) * (0.6 + 0.8 * n) * smoothstep(1.5, 9.0, vD);
  gl_FragColor = vec4(col * I, 1.0);
}`,
  }));
  sheath.position.set(0, 25, 2.6); sheath.scale.set(7.6, 30, 5.6);              // warstwa przed brzuchem (osłoną)
  sheath.frustumCulled = false; sheath.renderOrder = 8;
  shipG.add(sheath);
  const wakeU = { uI: { value: 0 }, uTime: { value: 0 }, uLen: { value: 600 }, uR0: { value: 7 }, uR1: { value: 30 }, uHot: { value: 0.5 } };
  const wake = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 48, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    uniforms: wakeU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uLen, uR0, uR1;
varying float vS, vA; varying vec3 vN, vV;
void main() {
  float s = position.y;
  float r = mix(uR0, uR1, pow(s, 0.55));
  vec3 p = vec3(position.x * r, s * uLen, position.z * r);
  vA = atan(position.z, position.x);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * vec3(position.x, 0.0, position.z)); vV = normalize(-mv.xyz); vS = s;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI, uTime, uLen, uHot;
varying float vS, vA; varying vec3 vN, vV;
${NOISE}
void main() {
  #include <logdepthbuf_fragment>
  float soft = pow(abs(dot(vN, vV)), 1.3);
  float st = vnoise(vec3(cos(vA) * 3.0, sin(vA) * 3.0, vS * uLen / 25.0 - uTime * 14.0));
  st = 0.35 + 1.1 * st * st + 0.5 * vnoise(vec3(cos(vA) * 9.0, sin(vA) * 9.0, vS * uLen / 8.0 - uTime * 30.0));
  float I = uI * exp(-vS * 4.0) * smoothstep(0.0, 0.015, vS) * st;
  vec3 col = mix(mix(vec3(1.0, 0.75, 0.45), vec3(1.0, 0.45, 0.2), smoothstep(0.0, 0.25, vS)), vec3(0.85, 0.3, 0.65), smoothstep(0.15, 0.8, vS));
  col = mix(vec3(0.9, 0.35, 0.75), col, 0.35 + 0.65 * uHot);
  gl_FragColor = vec4(col * I * soft, 1.0);
}`,
  }));
  wake.frustumCulled = false; wake.renderOrder = 7;
  world.add(wake);
  const plasmaLight = new THREE.PointLight(0xff8a50, 0, 90, 0); plasmaLight.position.set(0, 22, 8); shipG.add(plasmaLight);

  // ---------------------------------------------------------------- kabina (układ użytkownika = układ statku: −z = okna, +y = nos)
  const cabin = new THREE.Group(); anchor.add(cabin);
  const cabinMats = [];
  const basic = o => { const m = new THREE.MeshBasicMaterial(o); m.userData.base = (o.color !== undefined ? new THREE.Color(o.color) : new THREE.Color(1, 1, 1)); cabinMats.push(m); return m; };
  const RI = R - 0.2, AXZ = -CABIN_Z;                                          // wnętrze: promień i położenie osi (względem oczu)
  {
    const H0 = -1.25, H1 = 2.7, circ = 2 * Math.PI * RI, W = 2048, Hc = 512;
    const [cv, g] = makeCanvas(W, Hc);
    g.fillStyle = '#c9ced4'; g.fillRect(0, 0, W, Hc);
    const px = W / circ, py = Hc / (H1 - H0);
    g.strokeStyle = '#aeb4bb'; g.lineWidth = 3;
    for (let x = 0; x < W; x += 1.1 * px) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, Hc); g.stroke(); }
    for (const y of [0.6, 1.9, 3.2]) { g.beginPath(); g.moveTo(0, y * py); g.lineTo(W, y * py); g.stroke(); }
    const gr = g.createLinearGradient(0, Hc, 0, 0); gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)');
    g.fillStyle = gr; g.fillRect(0, 0, W, Hc);
    // okna: u = 0,5 to strona −z (θ = π)
    for (const [ax, y, w, hh] of WINDOWS) {
      const cx = (0.5 + ax / circ) * W, cy = (H1 - y) * py;
      g.fillStyle = '#33373d'; roundRect(g, cx - (w / 2 + 0.1) * px, cy - (hh / 2 + 0.1) * py, (w + 0.2) * px, (hh + 0.2) * py, 26); g.fill();
      g.clearRect(cx - w / 2 * px, cy - hh / 2 * py, w * px, hh * py);
    }
    const tex = keep(canvasTexture(cv));
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(RI, RI, H1 - H0, 64, 1, true).translate(0, (H0 + H1) / 2, AXZ), basic({ map: tex, side: THREE.BackSide, alphaTest: 0.5 }));
    // u w CylinderGeometry: θ = 2π·u, wierzchołek x = r·sin θ, z = r·cos θ → u = 0,5 to −z  ✓
    cabin.add(wall);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(RI, 48).rotateX(-Math.PI / 2).translate(0, H0, AXZ), basic({ color: 0x6d737b }));
    const ceil = new THREE.Mesh(new THREE.CircleGeometry(RI, 48).rotateX(Math.PI / 2).translate(0, H1, AXZ), basic({ color: 0xb8bec6 }));
    cabin.add(floor, ceil);
    // lampy na suficie
    for (const x of [-1.2, 1.2]) cabin.add(box(1.4, 0.05, 0.25, basic({ color: 0xf4f6ff }), x, H1 - 0.03, 0.3));
    // fotele (twój i dwa obok) – oparcie od strony brzucha (+z)
    const seatM = basic({ color: 0x2b2f36 }), seatM2 = basic({ color: 0x3a404a });
    for (const x of [-0.85, 0, 0.85]) {
      const sg = new THREE.Group();
      sg.add(box(0.55, 0.08, 0.6, x === 0 ? seatM : seatM2, 0, -0.72, 0.05));
      sg.add(box(0.55, 0.95, 0.08, x === 0 ? seatM : seatM2, 0, -0.25, 0.38));
      sg.add(box(0.06, 0.14, 0.5, seatM2, -0.29, -0.62, 0.05), box(0.06, 0.14, 0.5, seatM2, 0.29, -0.62, 0.05));
      sg.position.x = x; cabin.add(sg);
    }
  }
  cabin.traverse(o => { o.renderOrder = -200; });
  // plazma opływająca kadłub – przez okna widać świecące smugi płynące w stronę ogona
  const flowU = { uI: { value: 0 }, uTime: { value: 0 }, uHot: { value: 0.5 } };
  const flowFx = new THREE.Mesh(new THREE.CylinderGeometry(RI + 1.4, RI + 1.4, 9, 64, 1, true, Math.PI - 1.2, 2.4).translate(0, -1.8, AXZ), new THREE.ShaderMaterial({
    uniforms: flowU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI, uTime, uHot;
varying vec2 vUv;
${NOISE}
void main() {
  #include <logdepthbuf_fragment>
  float e = abs(vUv.x - 0.5) * 2.0;
  float st = vnoise(vec3(vUv.x * 22.0, vUv.y * 3.0 + uTime * 6.0, uTime * 0.9));
  st = 0.25 + st * st * 1.6 + 0.35 * vnoise(vec3(vUv.x * 60.0, vUv.y * 9.0 + uTime * 14.0, 1.0));
  float I = uI * (0.18 + 1.1 * e * e) * st * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
  vec3 col = mix(vec3(1.0, 0.38, 0.7), vec3(1.0, 0.6, 0.28), uHot);
  gl_FragColor = vec4(col * I * 1.3, 1.0);
}`,
  }));
  flowFx.renderOrder = 4; flowFx.frustumCulled = false; flowFx.visible = false;
  cabin.add(flowFx);
  const screenFrameM = new THREE.MeshBasicMaterial({ color: 0x15181d });
  function makeScreen(w, h, cw, ch, x, y, z) {
    const [cv, g] = makeCanvas(cw, ch);
    const tex = keep(canvasTexture(cv));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); m.renderOrder = 8;
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.05, h + 0.05), screenFrameM);
    frame.position.set(0, 0, -0.004); m.add(frame);
    anchor.add(m);
    return { m, g, cv, tex, frame };
  }
  const scrL = makeScreen(0.52, 0.2925, 1024, 576, -0.54, -0.56, -0.78);
  const scrR = makeScreen(0.52, 0.2925, 1024, 576, 0.54, -0.56, -0.78);
  // maskotka na sznurku – pokazuje, gdzie „ciągnie” (przeciążenie, nieważkość)
  const toy = (() => {
    const gp = new THREE.Group(); cabin.add(gp);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 14), basic({ color: 0x4f9be8 }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.009, 8, 32), basic({ color: 0xf0c060 }));
    ring.rotation.x = 1.2;
    const eyeM = basic({ color: 0x111111 });
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), eyeM), e2 = e1.clone();
    e1.position.set(-0.016, 0.01, 0.042); e2.position.set(0.016, 0.01, 0.042);
    const bob = new THREE.Group(); bob.add(body, ring, e1, e2); gp.add(bob);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xdddddd })); gp.add(line);
    const A = new THREE.Vector3(0.62, 0.62, -1.0), L = 0.3;
    const p = A.clone().add(new THREE.Vector3(0, -L, 0)), v = new THREE.Vector3();
    return { bob, line, A, L, p, v };
  })();

  // ---------------------------------------------------------------- opisy
  const minutes = t => fmt(t / 60, 0);
  const whenLon = lon => { for (let t = EV.EI; t < EV.flip; t += 2) { const u = shipAt(t).upE, l = Math.atan2(u[1], u[0]) / DEG; if (l > lon && l < 16) return t; } return EV.heat + 60; };
  const EVENTS = [
    { t: T0, title: $t('Na orbicie'), text: $t(`Lecisz 250 km nad Ziemią z prędkością 7,8 km/s – ogonem do przodu, oknami w stronę Ziemi.`) },
    { t: 0, bar: $t('Hamowanie'), title: $t('Odpalenie hamujące'), text: $t`Jeden silnik próżniowy pracuje ${fmt(EV.burn1, 0)} s i zwalnia statek o zaledwie ${DV} m/s (1%). Tyle wystarczy, by orbita zahaczyła o atmosferę.` },
    { t: EV.burn1, title: $t('Lot swobodny'), text: $t`Silnik zgasł. Statek spada po łuku przez pół okrążenia (${minutes(EV.EI)} min), coraz niżej nad Ziemią.` },
    { t: EV.turn0, mark: 1, title: $t('Obrót brzuchem do przodu'), text: $t('Silniczki manewrowe obracają statek czarną osłoną termiczną w stronę lotu, nosem lekko w górę (ok. 60°).') },
    { t: EV.EI, bar: '120 km', title: $t('Wejście w atmosferę'), text: $t('Powietrze jest jeszcze bardzo rzadkie, ale przy 27 000 km/h zaczyna już naciskać na osłonę.') },
    { t: EV.plasma0, bar: $t('Plazma'), title: $t('Plazma'), text: $t('Powietrze przed osłoną jest ściskane tak mocno, że rozgrzewa się do kilku tysięcy stopni i świeci – najpierw różowo, potem pomarańczowo.') },
    { t: EV.heat, mark: 1, title: $t('Najgoręcej'), text: $t`Płytki osłony mają ok. ${fmt(Math.round((shipAtRaw(EV.heat).tempK - 273) / 50) * 50, 0)} °C. Stal pod spodem musi zostać chłodna – płytki źle przewodzą ciepło.` },
    { t: whenLon(-10.5), mark: 1, title: $t('Nad Irlandią i Anglią'), text: $t('Lecisz w obłoku plazmy nad Wyspami Brytyjskimi. Do Kołobrzegu zostało już tylko kilka minut.') },
    { t: EV.maxG, mark: 1, title: $t('Największe przeciążenie'), text: $t`Powietrze hamuje statek z siłą ${fmt(EV.gMax, 1)} g – wciska Cię w fotel od strony brzucha statku.` },
    { t: EV.plasma1, title: $t('Koniec plazmy'), text: $t('Prędkość spadła poniżej 2 km/s – powietrze już nie świeci. Statek leci dalej na brzuchu, coraz bardziej płasko.') },
    { t: EV.mach1, bar: 'Mach 1', title: $t('Poniżej prędkości dźwięku'), text: $t('Nad Kołobrzegiem słychać podwójny huk – grom dźwiękowy. Statek spada już prawie pionowo.') },
    { t: EV.belly, title: $t('Opadanie brzuchem'), text: $t`Statek spada płasko jak spadochroniarz, ok. ${fmt(shipAtRaw(EV.belly + 60).vAir * 3.6, 0)} km/h. Cztery klapy sterują nim jak ręce i nogi.` },
    { t: EV.flip, bar: $t('Obrót'), title: $t('Obrót i zapłon'), text: $t('Na wysokości ok. 1 km zapalają się 3 silniki, a statek w kilka sekund obraca się do pionu.') },
    { t: EV.flip + 8, title: $t('Hamowanie silnikami'), text: $t`Silniki zwalniają statek i przesuwają go do wieży (przeciążenie do ${fmt(EV.landG, 1)} g).` },
    { t: EV.catch - 5, title: $t('Ramiona się zamykają'), text: $t('Dwa ramiona wieży zbliżają się do kadłuba z obu stron.') },
    { t: EV.catch, bar: $t('Złapany'), title: $t('Złapany!'), text: $t('Statek opiera się trzpieniami o ramiona wieży. Za kilka godzin może zostać zatankowany i znów polecieć.') },
  ];
  function shipAtRaw(t) { return shipAt(t); }
  function phaseText(t, s) {
    if (t < 0) return $t('Orbita: spadasz razem ze statkiem, ale tak szybko w bok, że ciągle mijasz Ziemię.');
    if (t < EV.EI) return $t('Lot swobodny: w kabinie nieważkość, za oknem przesuwa się Ziemia.');
    if (t < EV.plasma1) return $t('Wejście w atmosferę: osłona termiczna przyjmuje na siebie ogromne ciepło.');
    if (t < EV.flip) return $t('Statek opada w gęstym powietrzu – klapy utrzymują go płasko.');
    if (t < EV.catch) return $t('Lądowanie: silniki hamują statek przy wieży.');
    return $t('Statek wisi na ramionach wieży.');
  }
  function currentEvent(t) {
    const win = Math.max(12, 3 * curSpeed());
    let ev = null;
    for (const e of EVENTS) if (t >= e.t && t - e.t < win) ev = e;
    return ev;
  }

  // ---------------------------------------------------------------- tempo automatyczne i oś czasu
  // tempo „Auto”: szybko przez długie spokojne fragmenty, wolno w najciekawszych chwilach
  const AUTO = [[T0, 1], [EV.burn1 + 4, 40], [EV.turn0, 15], [EV.turn0 + 240, 50], [EV.EI - 200, 10], [EV.plasma0, 8], [EV.plasma1, 5], [EV.flip - 30, 1]];
  const autoSpeed = t => { let v = 1; for (const [t0, s] of AUTO) if (t >= t0) v = s; return v; };
  const curSpeed = () => S.speed || autoSpeed(S.t);
  // pasek: położenie proporcjonalne do czasu oglądania przy tempie automatycznym
  const KN = []; { let acc = 0; for (let i = 0; i < AUTO.length; i++) { const t0 = AUTO[i][0], t1 = i + 1 < AUTO.length ? AUTO[i + 1][0] : T_END; KN.push([t0, acc]); acc += (t1 - t0) / AUTO[i][1]; } KN.push([T_END, acc]); }
  const KTOT = KN[KN.length - 1][1];
  function toF(t) { for (let i = 0; i < KN.length - 1; i++) if (t <= KN[i + 1][0]) return (KN[i][1] + (KN[i + 1][1] - KN[i][1]) * (t - KN[i][0]) / (KN[i + 1][0] - KN[i][0])) / KTOT; return 1; }
  function fromF(f) { const a = clamp(f, 0, 1) * KTOT; for (let i = 0; i < KN.length - 1; i++) if (a <= KN[i + 1][1]) return KN[i][0] + (KN[i + 1][0] - KN[i][0]) * (a - KN[i][1]) / (KN[i + 1][1] - KN[i][1]); return T_END; }

  // ---------------------------------------------------------------- dźwięk (szum filtrowany, wspólny włącznik)
  const snd = createSound();
  function updateAudio(t, s) {
    const q = 0.5 * 1.225 * Math.exp(-Math.max(0, s.h) / 7200) * s.vAir * s.vAir;
    let loud = 0, hiss = 0, cut = 150;
    if (onGround(S.view)) {
      const d = Math.hypot(...vsub(s.pos, viewPose(s).pos));
      const te = t - d / 340, se = te >= EV.flip - 1 ? shipAt(te) : null;
      loud = se ? se.sl * clamp(2500 / d, 0, 1.5) : 0; hiss = loud * 0.5; cut = 220;
    } else {
      loud = clamp(Math.sqrt(q) / 120, 0, 1) * (S.view === 0 ? 0.7 : 0.4) + s.sl * (S.view === 0 ? 0.55 : 0.9);
      hiss = clamp(q / 15000, 0, 1) * 0.5 + s.sl * 0.25; cut = 110 + 90 * clamp(q / 15000, 0, 1);
    }
    snd.noise('huk', loud * 0.55, cut, { tau: 0.09 }); snd.noise('trzask', hiss * 0.2 * (0.6 + 0.8 * Math.random()), 700, { type: 'bandpass', q: 0.6, tau: 0.025 });
    if (S.view === 0) snd.motor('wentylatory', 0.005, 118); else snd.motor('wentylatory', 0, 118);
  }

  // ---------------------------------------------------------------- punkty widzenia
  const _m4 = new THREE.Matrix4(), _m4b = new THREE.Matrix4(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
  const _w2e = new THREE.Matrix3(), _rot = new THREE.Matrix3();
  const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);
  function quatFromBasis(x, y, z, out = new THREE.Quaternion()) { _m4b.makeBasis(V3(x), V3(y), V3(z)); return out.setFromRotationMatrix(_m4b); }
  const local = (s, x, y, z) => vadd(vadd(vadd(s.base, vmul(s.X, x)), vmul(s.N, y)), vmul(s.B, z));
  const LK = land0.LOOKOUT;                                          // widz na wieży widokowej nad plażą, 0,3 km od miejsca lądowania
  const siteP = (x, y, z) => { _v.set(x, y, z).applyQuaternion(site.quaternion).add(site.position); return [_v.x, _v.y, _v.z]; };
  const look = (pos, at, up) => { const fw = vnorm(vsub(at, pos)), x = vnorm(vcross(fw, up)); return { pos, q: quatFromBasis(x, vcross(x, fw), vmul(fw, -1)) }; };
  const level = (pos, at, up) => { let fw = vsub(at, pos); fw = vnorm(vsub(fw, vmul(up, vdot(fw, up)))); return { pos, q: quatFromBasis(vcross(fw, up), up, vmul(fw, -1)) }; };
  function viewPose(s) {
    const v = S.view;
    if (v === 0) return { pos: local(s, 0, CABIN_Y, CABIN_Z), q: quatFromBasis(s.X, s.N, s.B) };
    if (v === 1) {                                                   // pościg: z boku i z tyłu, poziomy horyzont
      const side = vnorm(vcross(s.up, s.f));
      const k = smooth(EV.flip - 60, EV.flip, S.t);
      const pos = vadd(vadd(vadd(s.pos, vmul(side, 105 - 25 * k)), vmul(s.f, -55 + 30 * k)), vmul(s.up, 22 - 10 * k));
      let fw = vsub(s.pos, pos); fw = vnorm(vsub(fw, vmul(s.up, 0.7 * vdot(fw, s.up))));
      const x = vnorm(vcross(fw, s.up));
      return { pos, q: quatFromBasis(x, vcross(vmul(fw, -1), x), vmul(fw, -1)) };
    }
    if (v === 2) {                                                   // spód: pod statkiem, poziomy horyzont – nad głową statek, pod stopami Ziemia
      const k = smooth(EV.flip - 25, EV.flip + 1, S.t);              // przy lądowaniu odsuwamy się od płomieni (w stronę przeciwną do wieży)
      const side = vnorm(vcross(s.up, s.f));
      const away = vnorm(vlin(s.f, 1, side, 0.35));
      const D = clamp(s.h - 14, 0, 45) * (1 - 0.4 * k);
      const pos = vadd(vsub(s.pos, vmul(s.up, D)), vmul(away, 55 * k));
      let fw = vlin(s.f, 1 - k, away, -k); fw = vnorm(vsub(fw, vmul(s.up, vdot(fw, s.up))));
      return { pos, q: quatFromBasis(vcross(fw, s.up), s.up, vmul(fw, -1)) };
    }
    if (dbg.free) { const fw = vnorm(vsub(dbg.free.look, dbg.free.pos)), rt = vnorm(vcross(fw, [0, 1, 0])); return { pos: dbg.free.pos, q: quatFromBasis(rt, vcross(rt, fw), vmul(fw, -1)) }; }
    if (v === 4) return look(local(s, SHIP.R + 0.8, 36, -6.4), local(s, SHIP.R + 2.6, 5, -0.4), vmul(s.B, -1));       // kamera na kadłubie: klapy, plazma, Ziemia
    if (v === 5) return look(local(s, 0, 10, -(SHIP.R + 2.6)), local(s, 0, -40, -0.6), vmul(s.B, -1));                // kamera przy silnikach: ziemia rośnie w oczach
    if (v === 8) {                                                    // powolne okrążanie, poziomy horyzont, nigdy pod ziemią
      const a = S.orb, side = vnorm(vcross(s.up, s.f)), D = 88, h = Math.max(16, 8 - s.h);
      return level(vadd(vadd(s.pos, vlin(side, D * Math.cos(a), s.f, D * Math.sin(a))), vmul(s.up, h)), s.pos, s.up);
    }
    // pozostałe kamery stoją w miejscu
    const tgt = vadd(C, vmul(upC, 60));
    if (v === 6) return level(siteP(0, TOWER_H + 4.2, TW / 2 - 0.6), siteP(0, TOWER_H, 60), upC);                     // dach wieży: rakieta wpada między ramiona pod nogami
    if (v === 7) return level([PIER[0], SEA_Y + PIER_H + 1.7 - (PIER[0] ** 2 + PIER[2] ** 2) / (2 * R_EARTH), PIER[2]], tgt, upC);
    if (v === 9) return level(siteP(-185, 98, 95), siteP(0, 98, 24), upC);
    const pos = [LK[0], land0.heightAt(LK[0], LK[2]) + LK[1] + 1.7, LK[2]];                                           // widz 0,3 km od wieży
    let fw = vsub(tgt, pos); fw = vnorm(vsub(fw, vmul(upC, vdot(fw, upC))));
    return { pos, q: quatFromBasis(vcross(fw, upC), upC, vmul(fw, -1)) };
  }
  function setPose(obj, s) {
    obj.position.set(...s.base);
    quatFromBasis(s.X, s.N, s.B, obj.quaternion);
  }

  // ---------------------------------------------------------------- klatka
  let cur = null;
  const dbg = { free: null };
  const glowColor = T => {                                             // przybliżona barwa żaru (ciało doskonale czarne)
    const k = clamp((T - 900) / 900, 0, 1);
    return [1, 0.25 + 0.4 * k, 0.06 + 0.3 * k * k].map(c => c * Math.pow(k, 2.2));
  };
  function update(dt) {
    S.real += dt; S.orb += dt * 0.09;
    if (S.playing) {
      S.t += dt * curSpeed();
      if (S.t >= T_END) { S.t = T_END; S.playing = false; drawMenu(); }
    }
    const t = S.t, s = shipAt(t);
    cur = s;
    setPose(shipG, s);
    const time = S.real;
    // klapy: przy wejściu lekko podwinięte, przy spadaniu na brzuchu „pracują”, przy obrocie przednie się składają
    const belly = smooth(EV.plasma1, EV.belly, t) * (1 - smooth(EV.flip, EV.flip + 3, t));
    for (const fl of flaps) {
      let a = 0.35 + 0.15 * smooth(EV.EI, EV.plasma0, t);
      a += belly * (0.12 * Math.sin(time * (fl.fwd ? 1.7 : 1.3) + fl.sd) - 0.25);
      if (t > EV.flip) a = (fl.fwd ? 1.25 : 0.95) * smooth(EV.flip, EV.flip + 3, t) + a * (1 - smooth(EV.flip, EV.flip + 3, t));
      fl.pv.rotation.y = fl.sd * a;
    }
    // silniki
    for (const p of plumes) p.U.uTime.value = time;
    for (let i = 0; i < slPlumes.length; i++) slPlumes[i].U.uI.value = s.sl * (i % 2 ? 0.55 : 1.3);
    vacCore.U.uI.value = s.vac * 1.3; vacOut.U.uI.value = s.vac * 0.3;
    for (const p of plumes) p.m.visible = p.U.uI.value > 0.001;
    // plazma
    const pl = s.plasma, hot = smooth(0.2, 0.8, pl) * (t < EV.heat ? 1 : 0.7);
    sheath.visible = wake.visible = pl > 0.002;
    sheathU.uI.value = pl * 1.3; sheathU.uTime.value = time; sheathU.uHot.value = hot;
    wakeU.uI.value = pl * 0.32; wakeU.uTime.value = time; wakeU.uHot.value = hot;
    wakeU.uLen.value = 150 + 650 * pl; wakeU.uR1.value = 14 + 18 * pl;
    flowU.uI.value = S.view === 0 ? pl : 0; flowU.uTime.value = time; flowU.uHot.value = hot;
    flowFx.visible = flowU.uI.value > 0.002;
    if (sheath.visible) {
      // kierunek napływu w układzie statku
      const fl = [vdot(s.vhat, s.X), vdot(s.vhat, s.N), vdot(s.vhat, s.B)];
      sheathU.uFlow.value.set(...fl).normalize();
      // smuga: oś +y wzdłuż −v (za statkiem), początek przy statku
      const yv = vmul(s.vhat, -1), xv = vnorm(vcross(yv, Math.abs(vdot(yv, s.up)) < 0.9 ? s.up : s.f)), zv = vcross(xv, yv);
      wake.position.set(...vadd(s.pos, vmul(s.vhat, -6)));
      quatFromBasis(xv, yv, zv, wake.quaternion);
    }
    edgeGlowM.opacity = clamp(pl * 1.3, 0, 1);
    for (const fl of flaps) for (const e of fl.glow) e.visible = pl > 0.01;
    plasmaLight.intensity = pl * 1.6 * (0.85 + 0.15 * Math.sin(time * 40));
    // żar osłony i krawędzi klap
    const gc = glowColor(s.tempK);
    tiles.emissive.setRGB(gc[0] * 0.9, gc[1] * 0.9, gc[2] * 0.9);
    tilesFlap.emissive.setRGB(gc[0], gc[1], gc[2]);

    // Słońce przy statku (cień Ziemi)
    const muR = vdot(s.upE, sunE), dip = -Math.acos(R_EARTH / (R_EARTH + Math.max(0, s.h))), elevR = Math.asin(clamp(muR, -1, 1));
    const vis = smooth(dip - 0.004, dip + 0.008, elevR);
    const Tr = sunTransmittance(Math.max(0, s.h), Math.max(muR, Math.sin(dip)));
    sunLight.color.setRGB(Tr[0], Tr[1], Tr[2]); sunLight.intensity = 3.0 * vis;
    const p = Math.exp(-Math.max(0, s.h) / 8500);
    const dayG = S.night ? 0 : smooth(-0.1, 0.3, Math.sin(SKY_DAY.elev * DEG));
    hemi.intensity = 0.12 + 2.3 * dayG * p + 0.7 * vis * (1 - p);
    hemi.color.setRGB(0.55 * p + 0.2 * (1 - p), 0.7 * p + 0.25 * (1 - p), 0.95 * p + 0.35 * (1 - p));
    // wieża w nocy: reflektory
    const nearGround = smooth(6000, 1500, s.h);
    flood.intensity = S.night ? 4 * nearGround : 0;
    for (const sp of lampGlows) sp.visible = S.night;
    lampMat.color.setRGB(S.night ? 1 : 0.15, S.night ? 0.95 : 0.15, S.night ? 0.85 : 0.15);
    // ramiona: otwarte, zamykają się w ostatnich sekundach
    const close = smooth(EV.catch - 6, EV.catch - 0.3, t);
    for (const a of arms) a.pv.rotation.y = a.sd * (0.62 * (1 - close) + 0.015);
    carriage.position.y = ARM_Y - 1.6 * smooth(EV.catch + 0.5, EV.catch + 4, t);

    // punkt widzenia -> przekształcenie świata
    const vp = viewPose(s);
    _m4.compose(_v.set(vp.pos[0], vp.pos[1], vp.pos[2]), vp.q, _one).invert();
    world.matrix.copy(_m4);
    cabin.visible = S.view === 0;
    shipG.visible = S.view !== 0;
    for (const sc of [scrL, scrR]) sc.frame.visible = S.view === 0;
    // światło plazmy wpada przez okna
    const glowIn = S.view === 0 ? pl * (0.75 + 0.25 * Math.sin(time * 23) * Math.sin(time * 7)) : 0;
    for (const m of cabinMats) m.color.copy(m.userData.base).lerp(_col.setRGB(1, 0.55, 0.3), clamp(glowIn * 0.35, 0, 0.35)).multiplyScalar(S.night && t < EV.flip - 400 && t > 0 ? 0.75 : 1);
    anchor.updateMatrixWorld(true);

    // Ziemia
    _m4.copy(world.matrixWorld).invert();
    _v.copy(eyePos).applyMatrix4(_m4);
    const eyePad = [_v.x, _v.y, _v.z];
    const eyeE = padToEcef(eyePad);
    _rot.setFromMatrix4(_m4);
    _w2e.copy(mPad).multiply(_rot);
    earth.update(eyePos, eyeE, _w2e, sunE);
    const eyeR = Math.hypot(...eyeE), eyeH = eyeR - R_EARTH;
    // naświetlenie: w dzień „oko” przymyka się z wysoka, w nocy otwiera
    const muEye = vdot(eyeE, sunE) / eyeR, dipE = Math.sin(-Math.acos(R_EARTH / Math.max(eyeR, R_EARTH + 1)));
    const dayE = 1.05 * (1 - 0.68 * smooth(9000, 55000, eyeH));
    const expo = dayE + (3.3 - dayE) * (1 - smooth(dipE - 0.12, dipE + 0.05, muEye));
    earth.uniforms.uExposure.value = expo;
    earth.tune(dt);
    const near = Math.hypot(eyePad[0], eyePad[2]) < 400000, kC = near ? 1 - smooth(20000, 43000, eyeH) : 0;
    clouds.update(dt, eyePad, kC); earth.uniforms.uClearK.value = smooth(43000, 95000, eyeH);
    { const hid = (eyePad[1] - 1500) * (s.pos[1] - 1500) < 0 ? -12 : 0; for (const p of plumes) { p.ro ??= p.m.renderOrder; p.m.renderOrder = hid || p.ro; } for (const g of [glowEng, glowPl]) { g.userData.ro ??= g.renderOrder; g.renderOrder = hid || g.userData.ro; } }
    const covered = land0.update(dt, eyePad, eyeH - SEA_Y, expo);
    earth.setDepth(S.view !== 0 && !covered);
    earth.uniforms.uNoDepthNear.value = land0.group.visible ? 15500 : 0;
    shadeT.m.visible = land0.group.visible && !S.night && eyeH < 20000; shadeS.m.visible = shadeT.m.visible && s.h < 260; if (shadeS.m.visible) { shipG.updateMatrix(); shadeS.M.copy(shipG.matrix); }
    site.visible = eyeH < 80000 || onGround(S.view);
    earth.uniforms.uStars.value = 1;

    // jasne punkty: płomienie i plazma widoczne z daleka
    glowEng.visible = s.sl + s.vac > 0.01 && S.view !== 0;
    if (glowEng.visible) { const d = glowEng.getWorldPosition(_v).distanceTo(eyePos); glowEng.scale.setScalar(Math.max(10, d * (S.night ? 0.02 : 0.009))); glowEng.material.opacity = (S.night ? Math.min(1, 0.9 + d / 20000) : 0.5) * (s.sl + s.vac); }
    glowPl.visible = pl > 0.01 && S.view !== 0;
    if (glowPl.visible) {
      glowPl.position.set(...s.pos);
      const d = glowPl.getWorldPosition(_v).distanceTo(eyePos);
      glowPl.scale.setScalar(Math.max(60, d * 0.025)); glowPl.material.opacity = Math.min(1, pl * (0.4 + d / 30000));
    }
    updateToy(dt, s);
    S.hudT -= dt;
    if (S.hudT <= 0) { S.hudT = 0.2; drawScreens(t, s); }
    S.menuT -= dt;
    if (S.playing && S.menuT <= 0) { S.menuT = 0.25; drawMenu(); }
    updateAudio(t, s);
  }
  const _col = new THREE.Color();

  function updateToy(dt, s) {
    // pozorne ciążenie w kabinie = −(siła odczuwana / masa), w układzie statku (x, y = nos, z = brzuch)
    const fx = vdot(s.fv, s.X), fy = vdot(s.fv, s.N), fz = vdot(s.fv, s.B);
    const g = _gv.set(-fx, -fy, -fz);
    const gl = g.length() / 9.81;
    const T = toy, sub = 4, h = Math.min(dt, 0.05) / sub;
    for (let i = 0; i < sub; i++) {
      T.v.addScaledVector(g, h);
      if (gl < 0.02) T.v.add(_v.set(Math.sin(S.real * 0.7), Math.cos(S.real * 0.53), Math.sin(S.real * 0.31)).multiplyScalar(0.004 * h));
      T.v.multiplyScalar(1 - (gl < 0.02 ? 0.05 : 0.9) * h);
      T.p.addScaledVector(T.v, h);
      const d = _v.copy(T.p).sub(T.A), len = d.length();
      if (len > T.L) { d.multiplyScalar(1 / len); T.p.copy(T.A).addScaledVector(d, T.L); const vr = T.v.dot(d); if (vr > 0) T.v.addScaledVector(d, -vr); }
    }
    T.bob.position.copy(T.p);
    if (gl < 0.02) T.bob.rotation.x += dt * 0.4, T.bob.rotation.y += dt * 0.25;
    const pos = T.line.geometry.attributes.position;
    pos.setXYZ(0, T.A.x, T.A.y, T.A.z); pos.setXYZ(1, T.p.x, T.p.y, T.p.z); pos.needsUpdate = true;
  }
  const _gv = new THREE.Vector3();

  // ---------------------------------------------------------------- ekrany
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
  const distTo = s => (S.t < EV.flip ? Math.hypot(s.dist, s.h) : Math.hypot(s.L.x, s.L.y - CATCH_Y - CG_Y));
  function drawScreens(t, s) {
    const ev = currentEvent(t);
    {
      const { g, cv, tex } = scrL, W = cv.width, H = cv.height;
      g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(6,12,24,0.92)'; roundRect(g, 0, 0, W, H, 34); g.fill();
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.fillStyle = '#ffffff'; g.font = 'bold 92px system-ui, sans-serif'; g.fillText(fmtT(t), 36, 104);
      g.font = 'bold 40px system-ui, sans-serif'; g.fillStyle = ev ? '#ffd27a' : '#9fb3e0';
      g.fillText(fitText(g, ev ? ev.title : $t('Powrót z orbity'), W - 450), 420, 92);
      const rowsTxt = [
        [$t('Wysokość'), fmtKm(Math.max(0, t < EV.flip ? s.h : s.h))],
        [$t('Prędkość'), fmt(s.vAir * 3.6, 0) + ' km/h'],
        [$t('Przeciążenie'), fmt(s.gLoad, 1) + ' g'],
        [$t('Do wieży'), fmtKm(distTo(s))],
      ];
      rowsTxt.forEach(([k, v], i) => {
        const x = 36 + (i % 2) * 500, y = 190 + Math.floor(i / 2) * 92;
        g.fillStyle = '#8fa2c8'; g.font = '32px system-ui, sans-serif'; g.fillText(k, x, y - 40);
        g.fillStyle = '#ffffff'; g.font = 'bold 50px system-ui, sans-serif'; g.fillText(v, x, y + 10);
      });
      g.fillStyle = '#d6def0'; g.font = '33px system-ui, sans-serif';
      wrap(g, ev ? ev.text : phaseText(t, s), 36, 420, W - 72, 42, 3);
      tex.needsUpdate = true;
    }
    {
      const { g, cv, tex } = scrR, W = cv.width, H = cv.height;
      g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(6,12,24,0.92)'; roundRect(g, 0, 0, W, H, 34); g.fill();
      // profil: wysokość od odległości do wieży (oś odległości ściśnięta: blisko wieży więcej miejsca)
      const x0 = 100, x1 = W - 40, y0 = 340, y1 = 70, dMax = -rows[0].g, hMax = 260;
      const dx = d => x1 - (x1 - x0) * Math.asinh(Math.max(0, d) / 200000) / Math.asinh(dMax / 200000);
      const hy = h => y0 + (y1 - y0) * Math.sqrt(clamp(h / 1000 / hMax, 0, 1.05));
      g.strokeStyle = '#2b3a5c'; g.lineWidth = 2; g.font = '23px system-ui, sans-serif'; g.fillStyle = '#7f8db0'; g.textAlign = 'right';
      for (const hh of [0, 10, 50, 120, 250]) { const y = hy(hh * 1000); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.fillText(hh + ' km', x0 - 8, y + 8); }
      g.textAlign = 'center';
      for (const dd of [10000, 2000, 500, 100]) { const x = dx(dd * 1000); g.fillText(fmt(dd, 0), x, y0 + 30); }
      g.textAlign = 'left';
      g.lineWidth = 4; g.strokeStyle = '#4a5878'; g.beginPath();
      for (let i = 0; i < rows.length; i += 6) g.lineTo(dx(-rows[i].g), hy(rows[i].r - R_EARTH)); g.stroke();
      g.strokeStyle = '#ffb040'; g.beginPath();
      for (let i = 0; i < rows.length && rows[i].t <= t; i += 3) g.lineTo(dx(-rows[i].g), hy(rows[i].r - R_EARTH)); g.stroke();
      { const d = t < EV.flip ? -sample(t).g : 0; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(dx(d), hy(Math.max(0, s.h)), 10, 0, 7); g.fill(); }
      g.fillStyle = '#8fa2c8'; g.fillText($t('wysokość / odległość do wieży [km]'), x0, 44);
      const bar = (y, label, f, col, txt) => {
        g.fillStyle = '#8fa2c8'; g.font = '28px system-ui, sans-serif'; g.fillText(label, 40, y);
        g.fillStyle = '#1a2340'; roundRect(g, 330, y - 24, 520, 28, 14); g.fill();
        g.fillStyle = col; roundRect(g, 330, y - 24, Math.max(14, 520 * clamp(f, 0, 1)), 28, 14); g.fill();
        g.fillStyle = '#ffffff'; g.fillText(txt, 870, y);
      };
      const tC = s.tempK > 300 ? s.tempK - 273 : 20;
      bar(430, $t('Osłona termiczna'), tC / 1600, tC > 1000 ? '#ff7a40' : '#ffb040', fmt(Math.round(tC / 10) * 10, 0) + ' °C');
      const fuel = clamp((s.m - SHIP.dry - SHIP.crew) / SHIP.prop, 0, 1);
      bar(480, $t('Paliwo'), fuel, '#7fb0ff', fmt(fuel * 100, 0) + '%');
      bar(530, s.vac > 0 ? $t('Ciąg (1 silnik próżn.)') : $t('Ciąg (3 silniki)'), Math.max(s.vac, s.sl), '#ffb040', fmt(Math.max(s.vac, s.sl) * 100, 0) + '%');
      tex.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------- menu
  function seek(t) { S.t = clamp(t, T0, T_END); drawMenu(); }
  function drawBar(g, b) {
    const x0 = b.x + 30, x1 = b.x + b.w - 30, yT = b.y + 70, f = toF(S.t);
    const s = cur || shipAt(S.t);
    g.font = 'bold 29px system-ui, sans-serif';
    g.fillText($t`${fmtT(S.t)}  ·  wysokość ${fmtKm(Math.max(0, s.h))}  ·  ${fmt(s.vAir * 3.6, 0)} km/h`, b.x + b.w / 2, b.y + 28);
    g.fillStyle = '#1a2340'; roundRect(g, x0, yT - 7, x1 - x0, 14, 7); g.fill();
    g.fillStyle = '#ffb040'; roundRect(g, x0, yT - 7, Math.max(14, (x1 - x0) * f), 14, 7); g.fill();
    g.font = '17px system-ui, sans-serif';
    let last = -1e9;
    for (const e of EVENTS) {
      if (!e.bar && !e.mark) continue;
      const x = x0 + (x1 - x0) * toF(e.t);
      g.fillStyle = '#ffe070'; g.fillRect(x - 2, yT - 15, 4, 30);
      if (e.bar && x - last > 60) { g.fillStyle = '#ffffff'; g.fillText(e.bar, x, yT + 30); last = x; }
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + (x1 - x0) * f, yT, 17, 0, Math.PI * 2); g.fill();
  }
  const buttons = [
    { id: 'ldBar', draw: drawBar, drag: f => seek(fromF(f)), x: 18, y: 332, w: 988, h: 112 },
    { id: 'ldPlay', label: () => (S.playing ? $t('❚❚ Pauza') : S.t >= T_END ? $t('⟲ Jeszcze raz') : $t('▶ Start')), x: 18, y: 456, w: 180, h: 116, small: true, font: 'bold 30px system-ui, sans-serif' },
    { id: 'ldRestart', label: $t('⟲ Orbita'), x: 206, y: 456, w: 118, h: 116, small: true, font: 'bold 25px system-ui, sans-serif' },
    ...SPEEDS.map((v, i) => ({ id: 'ldSpd' + i, label: SPEED_LABELS[i], sub: i === 0 ? () => (S.speed === 0 ? '×' + fmt(autoSpeed(S.t), 0) : '') : undefined,
      x: 332 + i * 97, y: 456, w: 91, h: 116, small: true, font: 'bold 28px system-ui, sans-serif', subFont: '20px system-ui, sans-serif', active: () => S.speed === v })),
    ...VIEWS.map((v, i) => ({ id: 'ldView' + i, label: v, x: 18 + (i % 5) * 199, y: 586 + (i > 4 ? 92 : 0), w: 192, h: 84, small: true, font: 'bold 27px system-ui, sans-serif', active: () => S.view === i })),
    { id: 'ldNight', label: () => (S.night ? $t('Noc') : $t('Dzień')), sub: $t('pora lądowania'), x: 18, y: 772, w: 320, h: 104, small: true, font: 'bold 28px system-ui, sans-serif', subFont: '19px system-ui, sans-serif' },
    { id: 'ldSound', label: () => (soundOn() ? $t('Dźwięk ✓') : $t('Dźwięk')), sub: () => (soundOn() ? $t('włączony') : $t('wyłączony')), x: 352, y: 772, w: 320, h: 104, small: true, font: 'bold 28px system-ui, sans-serif', subFont: '20px system-ui, sans-serif' },
    { id: 'ldSkip', label: $t('Skok ⏭'), sub: () => (S.t < EV.plasma0 - 30 ? $t('do plazmy') : $t('do lądowania')), x: 686, y: 772, w: 320, h: 104, small: true, font: 'bold 28px system-ui, sans-serif', subFont: '19px system-ui, sans-serif' },
  ];
  function onButton(id) {
    if (id === 'ldPlay') { if (S.t >= T_END) S.t = T0; S.playing = !S.playing; }
    else if (id === 'ldRestart') { S.t = T0; S.playing = true; }
    else if (id.startsWith('ldSpd')) { S.speed = SPEEDS[+id.slice(5)]; S.playing = true; }
    else if (id.startsWith('ldView')) S.view = +id.slice(6);
    else if (id === 'ldNight') { S.night = !S.night; setSky(); }
    else if (id === 'ldSound') setSound(!soundOn());
    else if (id === 'ldSkip') { S.t = S.t < EV.plasma0 - 30 ? EV.plasma0 - 30 : Math.max(S.t, EV.flip - 40); S.playing = true; }
  }
  function speedStep(d) { const i = clamp(SPEEDS.indexOf(S.speed) + d, 0, SPEEDS.length - 1); S.speed = SPEEDS[i]; drawMenu(); }

  function layout() {
    const fwd = horizontalForward();
    anchor.position.copy(eyePos);
    anchor.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-fwd.x, -fwd.z));
    if (!renderer.xr.isPresenting) orbitControls.target.copy(eyePos).addScaledVector(fwd, 0.25);
    toy.p.copy(toy.A).add(new THREE.Vector3(0, -toy.L, 0)); toy.v.set(0, 0, 0);
  }

  setSky();
  layout();
  update(0);

  return {
    group, buttons, menuH: 890,
    hint: $t('A: pauza · B: widok · prawa gałka ◀ ▶ przewiń, ▲▼ tempo'),
    layout, update, onButton,
    focus() { orbitControls.target.copy(eyePos).addScaledVector(horizontalForward(), 0.25); },
    status() {
      const s = cur || shipAt(S.t);
      return `${fmtT(S.t)}  ·  ${fmtKm(Math.max(0, s.h))}  ·  ${VIEWS[S.view]}  ·  ${S.speed ? SPEED_LABELS[SPEEDS.indexOf(S.speed)] : 'Auto ×' + fmt(autoSpeed(S.t), 0)}${S.playing ? '' : $t('  ·  pauza')}`;
    },
    onControllerButton(hand, index, btn) {
      if (hand !== 'right') return;
      if (index === btn.A) { onButton('ldPlay'); drawMenu(); }
      if (index === btn.B) { S.view = (S.view + 1) % VIEWS.length; drawMenu(); }
    },
    stick(ctrl, dt, axes) {
      const gp = ctrl.userData.inputSource && ctrl.userData.inputSource.gamepad;
      if (!gp || ctrl.userData.handedness !== 'right' || gp.axes.length <= axes.y) return;
      const x = gp.axes[axes.y - 1], y = gp.axes[axes.y];
      if (Math.abs(x) > axes.dead) seek(fromF(toF(S.t) + x * dt * 0.05));
      if (Math.abs(y) > 0.6 && Math.abs(S.stickY) <= 0.6) speedStep(y < 0 ? 1 : -1);
      S.stickY = y;
    },
    onKey(e) {
      if (e.key === ' ') onButton('ldPlay');
      else if (e.key === 'Home') onButton('ldRestart');
      else if (e.key === 'ArrowLeft') seek(fromF(toF(S.t) - 0.02));
      else if (e.key === 'ArrowRight') seek(fromF(toF(S.t) + 0.02));
      else if (e.key === '.') speedStep(1);
      else if (e.key === ',') speedStep(-1);
      else if (e.key.toLowerCase() === 'v') S.view = (S.view + 1) % VIEWS.length;
      else if (/^[0-9]$/.test(e.key)) S.view = (+e.key + 9) % 10;
      else if (e.key.toLowerCase() === 'n') onButton('ldNight');
      else if (e.key.toLowerCase() === 'k') onButton('ldSkip');
      else return;
      drawMenu();
    },
    debug: Object.assign(dbg, { S, F, EV, shipAt, earth, world, anchor, seek, toF, fromF, KTOT, land: land0 }),
    dispose() {
      snd.stop();
      earth.dispose();
      for (const d of disposables) d.dispose && d.dispose();
      group.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
      });
    },
  };
}
