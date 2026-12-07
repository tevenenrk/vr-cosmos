// Tryb „Start rakiety”: siedzisz w kapsule na szczycie dwustopniowej rakiety i lecisz na orbitę.
// Plik ładowany dopiero po wybraniu trybu w menu głównym i w całości usuwany po powrocie do menu.
//
// Układy współrzędnych:
//  • ECEF – związany z Ziemią (środek Ziemi, z = biegun północny) – liczony w JS (podwójna precyzja),
//  • „wyrzutnia” – lokalny układ przy stanowisku: x = wschód, y = góra, z = południe (w metrach);
//    w nim leżą rakieta, wieża, dym itd. (grupa `world`),
//  • użytkownik – grupa `anchor` w miejscu oczu; cały świat przesuwamy/obracamy tak, żeby wybrany punkt
//    widzenia (kabina, pościg, widz na ziemi, kamera na rakiecie) wypadał w Twoich oczach.
import * as THREE from 'three';
import { createEarth, ecef, enu, sunDir, sunTransmittance, R_EARTH, SUN_I } from './earth.js';
import { computeFlight, LAUNCH, T_START, T_END, STEER } from './rocket-flight.js';

const DEG = Math.PI / 180;
const VIEWS = ['Kabina', 'Pościg', 'Z ziemi', 'Kamera'];
const SPEEDS = [0.25, 0.5, 1, 2, 5, 10, 30];
const SPEED_LABELS = ['×¼', '×½', '×1', '×2', '×5', '×10', '×30'];
const MOUNT_H = 6;                         // wysokość stołu startowego (podstawa silników nad płytą) [m]
const EYE_Y = 64.8;                        // oczy w kapsule (od podstawy silników) [m]
const SPECTATOR = [-2900, 1.7, -2900];     // widz ok. 4 km na północny zachód od wyrzutni
const SKY_DAY = { elev: 38, az: 112, exposure: 1.6 };
const SKY_DUSK = { elev: -6.5, az: 292, exposure: 3.2 };

// --- drobne działania na wektorach [x, y, z] (liczby JS = podwójna precyzja) ---
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vmul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vnorm = a => vmul(a, 1 / Math.hypot(a[0], a[1], a[2]));
const vlin = (a, s, b, t) => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fmt = (v, d = 0) => v.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });
function fmtT(t) {
  const s = Math.abs(t), m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `T${t < 0 ? '−' : '+'}${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function create(ctx) {
  const { camera, renderer, eyePos, horizontalForward, makeCanvas, canvasTexture, roundRect, drawMenu, orbitControls } = ctx;
  const S = { t: T_START, playing: true, speed: 1, view: 0, dusk: false, sound: false, hudT: 0, menuT: 0, real: 0, stickY: 0 };

  // ---------------------------------------------------------------- tor lotu
  const F = computeFlight();
  const EV = F.ev, rows = F.rows;
  function sample(t) {
    const k = clamp(t, 0, T_END) / F.store, i = Math.min(rows.length - 2, Math.floor(k)), f = Math.min(1, k - i);
    const a = rows[i], b = rows[i + 1], o = {};
    for (const key in a) o[key] = typeof a[key] === 'number' ? a[key] + (b[key] - a[key]) * f : a[key];
    o.stage = a.stage;
    return o;
  }
  const vAirOf = s => Math.hypot(s.vr, s.vt - F.vTrack * s.r / R_EARTH);
  let tMach = 60, t100 = 200;
  for (const r of rows) { if (vAirOf(r) > 330 - 0.004 * Math.min(11000, r.r - R_EARTH)) { tMach = r.t; break; } }
  for (const r of rows) { if (r.r - R_EARTH > 100000) { t100 = r.t; break; } }
  const sAtSeco = sample(EV.SECO);

  // pierwszy stopień po rozdzieleniu: obrót, odpalenie silników z powrotem (jak przy powrocie na lądowisko), potem spadanie
  const booster = (() => {
    const s0 = sample(EV.SEP), out = [];
    let r = s0.r, th = s0.th, vr = s0.vr - 1.0 * Math.sin(s0.phi), vt = s0.vt - 1.0 * Math.cos(s0.phi), m = 25600 + 34000, t = EV.SEP;
    const dt = 0.05, MU = 3.986004418e14, tb0 = EV.SEP + 24, tb1 = EV.SEP + 66;
    const phiAt = tt => {
      if (tt < EV.SEP + 5) return s0.phi;
      if (tt < EV.SEP + 21) return s0.phi + (170 * DEG - s0.phi) * smooth(EV.SEP + 5, EV.SEP + 21, tt);
      if (tt < tb1 + 8) return 170 * DEG;
      return 170 * DEG + (95 * DEG - 170 * DEG) * smooth(tb1 + 8, tb1 + 30, tt);
    };
    let next = t;
    while (t <= T_END + 0.5) {
      const phi = phiAt(t), burn = t >= tb0 && t < tb1;
      const aT = burn ? 3 * 0.914e6 / m : 0;
      if (burn) m -= 3 * 300 * dt;
      const h = r - R_EARTH, rho = 1.225 * Math.exp(-h / 8500), vAt = vt - F.vTrack * r / R_EARTH, va = Math.hypot(vr, vAt);
      const dr = va > 1 ? 0.5 * rho * va * va * 1.0 * 12 / m : 0;
      vr += (aT * Math.sin(phi) - dr * vr / Math.max(va, 1) - MU / (r * r) + vt * vt / r) * dt;
      vt += (aT * Math.cos(phi) - dr * vAt / Math.max(va, 1) - vr * vt / r) * dt;
      r += vr * dt; th += vt / r * dt; t += dt;
      if (t >= next) { out.push({ t, r: Math.max(r, R_EARTH), th, phi, burn: burn ? 1 : 0 }); next += 0.25; }
    }
    return out;
  })();
  function boosterSample(t) {
    const k = clamp((t - booster[0].t) / 0.25, 0, booster.length - 1.001), i = Math.floor(k), f = k - i;
    const a = booster[i], b = booster[i + 1];
    return { r: a.r + (b.r - a.r) * f, th: a.th + (b.th - a.th) * f, phi: a.phi + (b.phi - a.phi) * f, burn: a.burn, t };
  }

  // ---------------------------------------------------------------- układ wyrzutni
  const padE = ecef(LAUNCH.lat, LAUNCH.lon, 0);
  const B0 = enu(LAUNCH.lat, LAUNCH.lon);
  const south = vmul(B0.north, -1);
  const toPad = X => { const d = vsub(X, padE); return [vdot(d, B0.east), vdot(d, B0.up), vdot(d, south)]; };
  const dirToPad = v => [vdot(v, B0.east), vdot(v, B0.up), vdot(v, south)];
  const padToEcef = p => vadd(padE, vadd(vadd(vmul(B0.east, p[0]), vmul(B0.up, p[1])), vmul(south, p[2])));
  const mPad = new THREE.Matrix3().set(B0.east[0], B0.up[0], south[0], B0.east[1], B0.up[1], south[1], B0.east[2], B0.up[2], south[2]);
  const P0 = B0.up, az = LAUNCH.az * DEG;
  const D0 = vlin(B0.north, Math.cos(az), B0.east, Math.sin(az));
  const wTrack = F.vTrack / R_EARTH;

  // położenie i kierunki rakiety w chwili t (w układzie wyrzutni)
  function bodyAt(r, th, phi, t) {
    const thg = th - wTrack * Math.max(0, t), c = Math.cos(thg), s = Math.sin(thg);
    const upE = vlin(P0, c, D0, s), fE = vlin(P0, -s, D0, c);
    const NE = vlin(fE, Math.cos(phi), upE, Math.sin(phi)), BE = vlin(fE, Math.sin(phi), upE, -Math.cos(phi));
    return { pos: toPad(vmul(upE, r + MOUNT_H)), N: dirToPad(NE), B: dirToPad(BE), up: dirToPad(upE), f: dirToPad(fE), upE, h: r - R_EARTH };
  }
  function rocketAt(t) {
    const s = sample(t);
    let phi = t <= 0 ? Math.PI / 2 : s.phi;
    if (t > EV.SECO) phi = sAtSeco.phi * (1 - smooth(EV.SECO, EV.SECO + 30, t));
    const b = bodyAt(s.r, s.th, phi, t);
    b.s = s; b.phi = phi;
    return b;
  }

  // ---------------------------------------------------------------- Słońce
  let sunE = [1, 0, 0], sunP = [1, 0, 0];
  function setSky() {
    const k = S.dusk ? SKY_DUSK : SKY_DAY;
    sunE = sunDir(LAUNCH.lat, LAUNCH.lon, k.elev, k.az);
    sunP = dirToPad(sunE);
    earth.uniforms.uExposure.value = k.exposure;
    tileU.uExposure.value = k.exposure;
    const mu = Math.sin(k.elev * DEG), T = sunTransmittance(0, mu), day = smooth(-0.15, 0.4, mu);
    tileU.uE.value.set(...T.map(x => x * SUN_I * Math.max(mu, 0)));
    tileU.uSky.value.set(0.05 * SUN_I * day, 0.08 * SUN_I * day, 0.14 * SUN_I * day);
    tileU.uHaze.value.set(0.035 * SUN_I * day + 0.002, 0.05 * SUN_I * day + 0.003, 0.075 * SUN_I * day + 0.006);
    tileU.uSun.value.set(...sunP);
    sunLight.position.set(...vmul(sunP, 1000));
  }

  // ---------------------------------------------------------------- scena
  const group = new THREE.Group(); group.name = 'mode15';
  const anchor = new THREE.Group(); group.add(anchor);
  const world = new THREE.Group(); world.matrixAutoUpdate = false; anchor.add(world);
  const earth = createEarth({ region: { file: 'earth_region_atlantic.jpg', lon0: -98, lon1: -8, lat0: 5, lat1: 50 }, clear: { lat: LAUNCH.lat, lon: LAUNCH.lon, radiusKm: 70 } });
  group.add(earth.mesh);
  const disposables = [];
  const keep = x => { disposables.push(x); return x; };

  const sunLight = new THREE.DirectionalLight(0xffffff, 3.2);
  world.add(sunLight, sunLight.target);
  const hemi = new THREE.HemisphereLight(0x8fb4e8, 0x3a3a30, 0.8);
  world.add(hemi);

  // ---------------------------------------------------------------- teren przy wyrzutni (mapa z kodu, 24 × 24 km)
  const TILE = 24000;
  const tileTex = (() => {
    const N = 2048, px = N / TILE, [cv, g] = makeCanvas(N, N), rnd = mulberry(7);
    const X = x => (x + TILE / 2) * px, Z = z => (z + TILE / 2) * px;
    g.fillStyle = '#56633a'; g.fillRect(0, 0, N, N);
    const cols = ['#4b5a32', '#66703f', '#7a7a4a', '#3f4f2c', '#8a8455', '#5f6d3a'];
    for (let i = 0; i < 4200; i++) {
      g.globalAlpha = 0.35 + rnd() * 0.4; g.fillStyle = cols[i % cols.length];
      g.beginPath(); g.ellipse(rnd() * N, rnd() * N, 3 + rnd() * 30, 3 + rnd() * 20, rnd() * 3, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    const wig = (z, a, f, p) => a * Math.sin(z / f + p) + a * 0.5 * Math.sin(z / (f * 0.37) + p * 2);
    const band = (x0, x1, col, a, p) => {
      g.beginPath();
      for (let z = -TILE / 2; z <= TILE / 2; z += 150) g.lineTo(X(x0 + wig(z, a, 1700, p)), Z(z));
      for (let z = TILE / 2; z >= -TILE / 2; z -= 150) g.lineTo(X(x1 + wig(z, a * 0.8, 1300, p + 1)), Z(z));
      g.closePath(); g.fillStyle = col; g.fill();
    };
    band(-7700, -5300, '#2c5a62', 260, 0.3);                 // rzeka-laguna (jak Banana River)
    band(-14500, -12300, '#2a555f', 300, 1.7);               // druga laguna
    // wyspy w lagunie
    g.fillStyle = '#5a6a3c';
    for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(X(-6500 + (rnd() - 0.5) * 1800), Z((rnd() - 0.5) * TILE), 4 + rnd() * 16, 8 + rnd() * 40, 0.3, 0, 7); g.fill(); }
    // ocean na wschodzie, brzeg biegnie z północnego zachodu na południowy wschód
    const coast = z => 1300 + 0.25 * z + 40 * Math.sin(z / 900) + 18 * Math.sin(z / 230);
    const shore = (dx, col) => {
      g.beginPath();
      for (let z = -TILE / 2; z <= TILE / 2; z += 60) g.lineTo(X(coast(z) + dx), Z(z));
      g.lineTo(N, N); g.lineTo(N, 0); g.closePath(); g.fillStyle = col; g.fill();
    };
    shore(-170, '#8d8a5a');                                  // wydmy
    shore(-70, '#d8caa2');                                   // plaża
    shore(0, '#3f8c94');                                     // płycizna
    shore(90, '#2a6c80');
    shore(400, '#1d4d6b');
    shore(1500, '#183f5c');
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.2; g.beginPath();
    for (let z = -TILE / 2; z <= TILE / 2; z += 60) g.lineTo(X(coast(z) + 6), Z(z));
    g.stroke();
    // drogi
    g.strokeStyle = '#8f8c84'; g.lineWidth = 2.2;
    const road = pts => { g.beginPath(); for (const [x, z] of pts) g.lineTo(X(x), Z(z)); g.stroke(); };
    road([[0, 330], [-600, 1400], [-2000, 3400], [-4300, 6200], [-5200, 9000]]);
    road([[-60, 330], [-660, 1400], [-2060, 3400], [-4360, 6200], [-5260, 9000]]);   // podwójna „droga gąsienicowa”
    road([[-900, -12000], [-1100, -6000], [-1300, 0], [-1700, 6000], [-2400, 12000]]);
    road([[-1200, -3200], [-2900, -2900], [-5000, -4200], [-12000, -4300]]);
    road([[-1400, 2600], [-9000, 2400]]);
    // stanowisko: ośmiokąt z trawą, beton w środku, ślad spalin w rowie płomieniowym (na północ)
    const oct = (cx, cz, R, col) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; g.lineTo(X(cx + R * Math.cos(a)), Z(cz + R * Math.sin(a))); } g.closePath(); g.fillStyle = col; g.fill(); };
    oct(0, 0, 340, '#7f8c56'); oct(0, 0, 330, '#86935c');
    g.fillStyle = '#bdb9ae'; g.fillRect(X(-70), Z(-70), 140 * px, 140 * px);
    g.fillStyle = '#4a4943'; g.fillRect(X(-10), Z(-160), 20 * px, 120 * px);
    oct(-1500, -2700, 300, '#7f8c56'); g.fillStyle = '#b5b1a5'; g.fillRect(X(-1560), Z(-2760), 120 * px, 120 * px);
    // miejsce dla widzów i parking
    g.fillStyle = '#a7a49b'; g.fillRect(X(-2960), Z(-2940), 120 * px, 80 * px);
    // budynki (hala montażowa itd.)
    g.fillStyle = '#d9d6cf'; g.fillRect(X(-5100), Z(8800), 160 * px, 220 * px);
    g.fillStyle = '#c9c6bf'; for (let i = 0; i < 30; i++) g.fillRect(X(-3000 - rnd() * 3000), Z(5000 + rnd() * 5000), (10 + rnd() * 40) * px, (10 + rnd() * 40) * px);
    const tex = keep(canvasTexture(cv));
    tex.anisotropy = 8;
    return tex;
  })();
  const tileU = {
    uMap: { value: tileTex }, uE: { value: new THREE.Vector3() }, uSky: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Vector3() },
    uSun: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uFade: { value: 1 }, uExposure: { value: 1.6 },
  };
  const tile = (() => {
    const geo = new THREE.PlaneGeometry(TILE, TILE, 96, 96).rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, -(x * x + z * z) / (2 * R_EARTH)); }
    const mat = new THREE.ShaderMaterial({
      uniforms: tileU, transparent: true, depthWrite: true,
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv; varying vec3 vPos;
void main() { vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap; uniform vec3 uE, uSky, uHaze, uSun, uEye; uniform float uFade, uExposure;
varying vec2 vUv; varying vec3 vPos;
void main() {
  #include <logdepthbuf_fragment>
  vec3 c = texture2D(uMap, vUv).rgb;
  vec3 alb = c * c * (0.75 + 0.25 * c);
  vec3 L = alb * (uE + uSky) / PI;
  float d = distance(vPos, uEye);
  L = mix(L, uHaze, 1.0 - exp(-d / 26000.0));
  float a = (1.0 - smoothstep(8000.0, 11800.0, length(vPos.xz))) * uFade;
  vec3 o = 1.0 - exp(-L * uExposure);
  gl_FragColor = vec4(pow(o, vec3(1.0 / 2.2)), a);
}`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = -50;
    m.frustumCulled = false;
    return m;
  })();
  world.add(tile);

  // ---------------------------------------------------------------- wyrzutnia: stół, wieża, maszty odgromowe
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
  const pad = new THREE.Group(); world.add(pad);
  const concrete = lam(0xb8b4aa), steel = lam(0x6d6f73), dark = lam(0x2a2a2a), red = lam(0x9a3a2a);
  pad.add(box(130, 1, 130, concrete, 0, 0.3, 0));
  pad.add(box(16, MOUNT_H - 0.5, 16, concrete, 0, MOUNT_H / 2 + 0.3, 0));
  pad.add(box(14, 0.6, 70, dark, 0, 0.55, -45));                     // rów płomieniowy
  const towerTex = (() => {
    const [cv, g] = makeCanvas(64, 256);
    g.clearRect(0, 0, 64, 256);
    g.strokeStyle = '#8a8d92'; g.lineWidth = 5;
    g.strokeRect(2, 2, 60, 252);
    for (let y = 0; y < 256; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(64, y + 32); g.moveTo(64, y); g.lineTo(0, y + 32); g.moveTo(0, y); g.lineTo(64, y); g.stroke(); }
    const t = keep(canvasTexture(cv)); t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 6); return t;
  })();
  const towerMat = new THREE.MeshLambertMaterial({ map: towerTex, alphaTest: 0.5, side: THREE.DoubleSide, color: 0xb8b0a8 });
  const tower = box(9, 82, 9, towerMat, -16, 41 + 0.8, 0); pad.add(tower);
  pad.add(box(9.4, 1, 9.4, red, -16, 82.5, 0));
  const arm = box(1.8, 2.2, 13, steel, -16, 66, -10); pad.add(arm);    // rękaw dla załogi – odsunięty
  for (const [x, z] of [[160, 140], [-170, 150], [150, -160], [-160, -150]]) {
    pad.add(box(1.4, 150, 1.4, steel, x, 75, z));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(2.2, 10, 8), steel); ball.position.set(x, 151, z); pad.add(ball);
  }
  const water = new THREE.Mesh(new THREE.SphereGeometry(9, 16, 12), lam(0xd8d8d0)); water.position.set(-240, 52, 260); pad.add(water);
  for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) pad.add(box(0.8, 46, 0.8, steel, -240 + x, 23, 260 + z));
  pad.add(box(40, 18, 26, lam(0xd8d6cf), -420, 9, 330));
  pad.add(box(70, 30, 34, lam(0xcfccc4), -480, 15, -260));

  // ---------------------------------------------------------------- rakieta (oś +y, podstawa silników w 0)
  const white = new THREE.MeshLambertMaterial({ color: 0xf2f2ee }), black = new THREE.MeshLambertMaterial({ color: 0x1c1c1e });
  const sooty = new THREE.MeshLambertMaterial({ color: 0x9a948a }), engineM = new THREE.MeshLambertMaterial({ color: 0x3a3632 });
  const cyl = (r0, r1, h, mat, y, seg = 32) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), mat); m.position.y = y + h / 2; return m; };
  const R = 1.83;
  const boosterG = new THREE.Group(), upperG = new THREE.Group();
  world.add(boosterG, upperG);
  boosterG.add(cyl(R, R, 4, sooty, 0), cyl(R, R, 38, white, 4), cyl(R, R, 5.2, black, 42));
  for (let i = 0; i < 9; i++) {                                     // 9 dysz
    const a = i * Math.PI * 2 / 8, rr = i === 8 ? 0 : 1.15;
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.46, 1.4, 12, 1, true), engineM);
    n.position.set(rr * Math.cos(a), -0.6, rr * Math.sin(a)); boosterG.add(n);
  }
  for (let i = 0; i < 4; i++) {                                     // złożone nogi i stery kratowe
    const a = i * Math.PI / 2 + Math.PI / 4;
    const leg = box(0.5, 9.5, 0.3, black, (R + 0.12) * Math.cos(a), 5.5, (R + 0.12) * Math.sin(a)); leg.rotation.y = -a; boosterG.add(leg);
    const fin = box(1.2, 1.4, 0.15, black, (R + 0.2) * Math.cos(a + Math.PI / 4), 45.5, (R + 0.2) * Math.sin(a + Math.PI / 4)); fin.rotation.y = -a - Math.PI / 4 + Math.PI / 2; boosterG.add(fin);
  }
  const mvac = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.2, 4.4, 28, 1, true), new THREE.MeshLambertMaterial({ color: 0x4a2c20, side: THREE.DoubleSide }));
  mvac.position.y = 42.6 + 2.2; upperG.add(mvac);
  upperG.add(cyl(R, R, 13.4, white, 47.2), cyl(R, R, 3.2, white, 60.6));
  const panel = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.01, R + 0.01, 2.6, 32, 1, true, 0, Math.PI), new THREE.MeshLambertMaterial({ color: 0x1a2440 }));
  panel.position.y = 62.2; upperG.add(panel);
  const capsule = new THREE.Group(); upperG.add(capsule);
  capsule.add(cyl(R, R * 0.98, 0.5, black, 63.8), cyl(R * 0.98, 0.95, 3.6, white, 64.3), cyl(0.95, 0.5, 1.4, white, 67.9));
  for (let i = 0; i < 4; i++) {                                     // okna kapsuły
    const a = i * Math.PI / 2 + Math.PI / 4, w = box(0.36, 0.5, 0.05, black, 1.45 * Math.cos(a), 65.6, 1.45 * Math.sin(a));
    w.rotation.y = -a + Math.PI / 2; w.rotation.x = 0; capsule.add(w);
  }

  // ---------------------------------------------------------------- płomienie silników
  function makePlume(o) {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 28, 30, true).translate(0, -0.5, 0);
    const U = { uR0: { value: o.r0 }, uR1: { value: o.r1 }, uLen: { value: o.len }, uK: { value: 1 }, uI: { value: 0 }, uTime: { value: 0 },
      uDia: { value: 0 }, uCol0: { value: new THREE.Color(o.c0) }, uCol1: { value: new THREE.Color(o.c1) }, uDecay: { value: o.decay || 2.5 }, uLit: { value: new THREE.Color(0, 0, 0) } };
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
  // normalna bryły (przybliżona) – do miękkich brzegów
  float dr = (uR1 - uR0) * uK * pow(max(s, 1e-3), uK - 1.0) / uLen;
  vec3 n = normalize(vec3(position.x, dr, position.z));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz); vS = s;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI, uTime, uDia, uLen, uDecay; uniform vec3 uCol0, uCol1, uLit;
varying float vS; varying vec3 vN, vV;
void main() {
  #include <logdepthbuf_fragment>
  float e = abs(dot(vN, vV));
  float soft = pow(e, 1.6);
  float core = exp(-vS * uDecay) * smoothstep(0.0, 0.02, vS + 0.005);
  float dia = 1.0 + uDia * 0.9 * pow(0.5 + 0.5 * cos(vS * uLen / 7.0 * 6.2832), 6.0) * exp(-vS * 3.0);
  float fl = 0.88 + 0.12 * sin(uTime * 53.0 + vS * 31.0) * sin(uTime * 37.0 - vS * 17.0);
  vec3 c = mix(uCol0, uCol1, smoothstep(0.0, 0.7, vS)) * core * dia * fl + uLit * exp(-vS * 1.2);
  gl_FragColor = vec4(c * soft * uI, 1.0);
}`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; m.renderOrder = 6;
    return { m, U };
  }
  const p1core = makePlume({ r0: 1.9, r1: 3.6, len: 44, c0: 0xffe2a0, c1: 0xff7a18, decay: 2.0 });
  const p1out = makePlume({ r0: 2.4, r1: 10, len: 110, c0: 0xffa040, c1: 0xe04810, decay: 2.6 });
  boosterG.add(p1core.m, p1out.m);
  p1core.m.position.y = p1out.m.position.y = -1.2;
  const p2core = makePlume({ r0: 1.15, r1: 2.2, len: 14, c0: 0xfff0e0, c1: 0xff9050, decay: 2.5 });
  const p2out = makePlume({ r0: 1.2, r1: 40, len: 110, c0: 0xffa070, c1: 0xb06040, decay: 2.2 });
  upperG.add(p2core.m, p2out.m);
  p2core.m.position.y = p2out.m.position.y = 42.5;
  const pbCore = makePlume({ r0: 1.0, r1: 4, len: 20, c0: 0xfff0d8, c1: 0xff8a40, decay: 2.5 });
  const pbOut = makePlume({ r0: 1.4, r1: 45, len: 120, c0: 0xffb070, c1: 0xa06040, decay: 2.0 });
  boosterG.add(pbCore.m, pbOut.m);
  pbCore.m.position.y = pbOut.m.position.y = -1.2;
  const plumes = [p1core, p1out, p2core, p2out, pbCore, pbOut];
  // jasna plama przy dyszach – widoczna także z daleka (płomień ma wtedy ułamek piksela, a oko i tak widzi jasny punkt)
  const glowTex = (() => {
    const n = 128, [cv, g] = makeCanvas(n, n), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,240,200,0.9)'); gr.addColorStop(0.4, 'rgba(255,170,80,0.3)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    return keep(new THREE.CanvasTexture(cv));
  })();
  const makeGlow = (parent, y) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd8a0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    sp.position.y = y; sp.renderOrder = 7; parent.add(sp);
    return sp;
  };
  const glow1 = makeGlow(boosterG, -4), glow2 = makeGlow(upperG, 41.5), glowB = makeGlow(boosterG, -4);

  // ---------------------------------------------------------------- dym: obłoki przy starcie i smuga za rakietą
  const smoke = (() => {
    const list = [], rnd = mulberry(3);
    // para i dym z rowu płomieniowego (na północ) i spod rakiety
    for (let i = 0; i < 110; i++) {
      const t0 = -2.6 + i * 0.2, side = rnd();
      let dir, sp;
      if (side < 0.6) { const a = -Math.PI / 2 + (rnd() - 0.5) * 1.1; dir = [Math.cos(a), 0.12 + rnd() * 0.25, Math.sin(a)]; sp = 35 + rnd() * 35; }
      else { const a = rnd() * Math.PI * 2; dir = [Math.cos(a), 0.05 + rnd() * 0.2, Math.sin(a)]; sp = 12 + rnd() * 22; }
      const p0 = side < 0.6 ? [(rnd() - 0.5) * 10, 3, -78 + (rnd() - 0.5) * 8] : [(rnd() - 0.5) * 8, 2, (rnd() - 0.5) * 8];
      list.push({ p0, v: vmul(dir, sp), t0, s0: 10 + rnd() * 6, g: 10 + rnd() * 6, life: 70 + rnd() * 40, op: 0.75, rise: 1.2 + rnd() * 1.5 });
    }
    // smuga za rakietą (ślad spalin i pary) do ok. 40 km
    for (let t0 = 0.6; t0 < 130;) {
      const b = rocketAt(t0);
      if (b.h > 42000) break;
      const v = vmul(b.N, -(15 + 25 * Math.exp(-b.h / 3000)));
      const s0 = 14 + b.h / 700;
      list.push({ p0: vadd(b.pos, vmul(b.N, -10)), v, t0, s0, g: 7 + b.h / 2500, life: 160, op: 0.5 * Math.exp(-b.h / 14000) + 0.05, rise: 0.4 });
      t0 += clamp(0.3 * s0 / Math.max(1, vAirOf(b.s)), 0.05, 0.6);    // gęsto, żeby smuga była ciągła
    }
    const n = list.length;
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
    const aP = new Float32Array(n * 3), aV = new Float32Array(n * 3), aT = new Float32Array(n * 4), aS = new Float32Array(n * 3);
    list.forEach((q, i) => {
      aP.set(q.p0, i * 3); aV.set(q.v, i * 3);
      aT.set([q.t0, q.op, q.rise, rnd()], i * 4); aS.set([q.s0, q.g, q.life], i * 3);
    });
    geo.setAttribute('aP0', new THREE.InstancedBufferAttribute(aP, 3));
    geo.setAttribute('aV', new THREE.InstancedBufferAttribute(aV, 3));
    geo.setAttribute('aT', new THREE.InstancedBufferAttribute(aT, 4));
    geo.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 3));
    geo.instanceCount = n;
    const puff = (() => {
      const s = 128, [cv, g] = makeCanvas(s, s), rr = mulberry(11);
      g.clearRect(0, 0, s, s);
      for (let i = 0; i < 40; i++) {
        const x = s / 2 + (rr() - 0.5) * s * 0.45, y = s / 2 + (rr() - 0.5) * s * 0.45, r = s * (0.12 + rr() * 0.2);
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, s, s);
      }
      return keep(new THREE.CanvasTexture(cv));
    })();
    const U = { uT: { value: 0 }, uPuff: { value: puff }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
      uAmb: { value: new THREE.Color(0.4, 0.45, 0.55) }, uGlowP: { value: new THREE.Vector3() }, uGlowI: { value: 0 }, uWind: { value: new THREE.Vector3(2.5, 0, -1.2) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false,
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uT; uniform vec3 uSun, uWind, uGlowP; uniform float uGlowI; uniform vec3 uSunCol, uAmb;
attribute vec3 aP0, aV; attribute vec4 aT; attribute vec3 aS;
varying vec2 vUv; varying float vA; varying vec3 vCol;
void main() {
  float age = uT - aT.x;
  vUv = uv;
  if (age <= 0.0 || age > aS.z) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); vA = 0.0; vCol = vec3(0.0);
    #include <logdepthbuf_vertex>
    return; }
  const float tau = 5.0;
  vec3 p = aP0 + aV * tau * (1.0 - exp(-age / tau)) + vec3(0.0, aT.z * age, 0.0) + uWind * age;
  float size = aS.x + aS.y * sqrt(age);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float rot = aT.w * 6.2832 + age * 0.03;
  vec2 c = position.xy;
  c = vec2(c.x * cos(rot) - c.y * sin(rot), c.x * sin(rot) + c.y * cos(rot));
  mv.xy += c * size;
  gl_Position = projectionMatrix * mv;
  vA = aT.y * smoothstep(0.0, 0.8, age) * (1.0 - smoothstep(aS.z * 0.45, aS.z, age));
  vec3 sv = normalize((modelViewMatrix * vec4(uSun, 0.0)).xyz);
  vec3 n = normalize(vec3(position.xy, 0.55));
  float l = 0.45 + 0.55 * max(dot(n, sv), 0.0);
  float g = uGlowI * exp(-distance(p, uGlowP) / 90.0);
  vCol = uSunCol * l + uAmb + vec3(1.0, 0.55, 0.2) * g;
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uPuff;
varying vec2 vUv; varying float vA; varying vec3 vCol;
void main() {
  #include <logdepthbuf_fragment>
  float a = texture2D(uPuff, vUv).a * vA * 2.2;
  if (a < 0.004) discard;
  gl_FragColor = vec4(min(vCol, vec3(1.0)), min(a, 1.0));
}`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; m.renderOrder = 5;
    return { m, U };
  })();
  world.add(smoke.m);

  // ---------------------------------------------------------------- kabina (układ użytkownika: −z = nos rakiety, −y = „brzuch”)
  const cabin = new THREE.Group(); anchor.add(cabin);
  const AX_Y = 0.25;                                                 // oś kapsuły nad oczami
  const cabinMats = [];
  const basic = (o) => { const m = new THREE.MeshBasicMaterial(o); cabinMats.push(m); return m; };
  {
    const [cv, g] = makeCanvas(1024, 512);
    g.fillStyle = '#cdd2d8'; g.fillRect(0, 0, 1024, 512);
    // panele i szwy
    g.strokeStyle = '#aab0b8'; g.lineWidth = 3;
    for (let x = 0; x < 1024; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
    for (let y = 0; y < 512; y += 96) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
    // cieniowanie: ciemniej z tyłu (przy osłonie termicznej)
    const gr = g.createLinearGradient(0, 512, 0, 0); gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.6, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.15)');
    g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
    // uchwyty, naklejki
    g.fillStyle = '#6f757c';
    for (let i = 0; i < 8; i++) g.fillRect(i * 128 + 40, 150, 48, 8);
    g.fillStyle = '#e0b040'; for (let i = 0; i < 4; i++) g.fillRect(i * 256 + 200, 420, 30, 14);
    // okna (przezroczyste), w ramkach
    for (const [u, v, w, h] of [[0.125, 0.6, 112, 130], [0.375, 0.6, 112, 130], [0.625, 0.6, 112, 130], [0.875, 0.6, 112, 130], [0.5, 0.78, 150, 120]]) {
      const cx = u * 1024, cy = 512 * (1 - v);
      g.fillStyle = '#25282c'; roundRect(g, cx - w / 2 - 12, cy - h / 2 - 12, w + 24, h + 24, 26); g.fill();
      g.clearRect(cx - w / 2, cy - h / 2, w, h);
    }
    const tex = keep(canvasTexture(cv));
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.95, 2.8, 48, 1, true).rotateX(-Math.PI / 2).translate(0, AX_Y, -0.2),
      basic({ map: tex, side: THREE.BackSide, alphaTest: 0.5 }));
    cabin.add(shell);
    // przednia ściana z okrągłym oknem (właz)
    const [cv2, g2] = makeCanvas(256, 256);
    g2.fillStyle = '#c4c9cf'; g2.fillRect(0, 0, 256, 256);
    g2.fillStyle = '#25282c'; g2.beginPath(); g2.arc(128, 128, 62, 0, 7); g2.fill();
    g2.strokeStyle = '#9aa0a8'; g2.lineWidth = 4; g2.beginPath(); g2.arc(128, 128, 110, 0, 7); g2.stroke();
    g2.globalCompositeOperation = 'destination-out'; g2.beginPath(); g2.arc(128, 128, 48, 0, 7); g2.fill();
    const front = new THREE.Mesh(new THREE.CircleGeometry(0.8, 40), basic({ map: keep(canvasTexture(cv2)), alphaTest: 0.5 }));
    front.position.set(0, AX_Y, -1.6); cabin.add(front);
    const back = new THREE.Mesh(new THREE.CircleGeometry(1.95, 40), basic({ color: 0x8a9098 }));
    back.position.set(0, AX_Y, 1.2); back.rotation.y = Math.PI; cabin.add(back);
    // fotele (twój i dwa obok)
    const seatM = basic({ color: 0x2b2f36 }), seatM2 = basic({ color: 0x3a404a });
    for (const x of [-0.78, 0, 0.78]) {
      const sg = new THREE.Group();
      sg.add(box(0.5, 0.07, 0.55, x === 0 ? seatM : seatM2, 0, -0.66, 0.05));
      sg.add(box(0.5, 0.85, 0.07, x === 0 ? seatM : seatM2, 0, -0.25, 0.34));
      sg.add(box(0.06, 0.14, 0.45, seatM2, -0.27, -0.58, 0.05), box(0.06, 0.14, 0.45, seatM2, 0.27, -0.58, 0.05));
      sg.position.x = x; cabin.add(sg);
    }
  }
  cabin.traverse(o => { o.renderOrder = -200; });                  // ściany kabiny przed Ziemią (patrz earth.setDepth)
  // ekrany: telemetria (lewy) i wykres toru (prawy)
  const screenFrameM = basic({ color: 0x15181d });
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
  const scrL = makeScreen(0.6, 0.3375, 1024, 576, -0.52, -0.1, -0.9);
  const scrR = makeScreen(0.6, 0.3375, 1024, 576, 0.52, -0.1, -0.9);
  // maskotka – wskaźnik nieważkości (wisi na sznurku; w nieważkości unosi się)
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
    const A = new THREE.Vector3(0.3, 0.55, -1.15), L = 0.28;
    const p = A.clone().add(new THREE.Vector3(0, 0, L)), v = new THREE.Vector3();
    return { bob, line, A, L, p, v, spin: new THREE.Vector3(0.3, 0.5, 0.2) };
  })();

  // ---------------------------------------------------------------- liczby i opisy
  const kPa = fmt(EV.maxQkPa, 0);
  const EVENTS = [
    { t: -10, title: 'Odliczanie', text: 'Załoga zapięta, rękaw odsunięty. Za chwilę zapłon 9 silników.' },
    { t: -3, title: 'Zapłon silników', text: 'Silniki ruszają 3 s przed startem – zaczepy trzymają rakietę, aż komputer sprawdzi ciąg.' },
    { t: 0, bar: 'Start', title: 'START!', text: 'Ciąg 7,6 MN jest większy niż ciężar rakiety (5,5 MN) – więc rusza w górę.' },
    { t: STEER.tVert, title: 'Obrót na kurs', text: 'Po minięciu wieży rakieta lekko się pochyla; dalej skręca sama – „zakręt grawitacyjny”.' },
    { t: tMach, mark: 1, title: 'Prędkość dźwięku', text: 'Rakieta przebija barierę dźwięku – czasem otacza ją obłok kondensacji.' },
    { t: EV.maxQ, bar: 'Max Q', title: 'Max Q', text: `Największy nacisk powietrza na rakietę (ok. ${kPa} kPa). Silniki zdławione do 72%.` },
    { t: STEER.qT1, title: 'Pełny ciąg', text: 'Powietrze rzednie – silniki wracają na 100%. Spaliny rozszerzają się coraz bardziej.' },
    { t: EV.MECO, bar: 'MECO', title: 'MECO – wyłączenie 1. stopnia', text: 'Silniki gasną na wysokości ok. 78 km. Przez kilka sekund jesteś w nieważkości.' },
    { t: EV.SEP, title: 'Rozdzielenie stopni', text: 'Pierwszy stopień odpada, obraca się i odpala silniki, żeby wrócić na Ziemię.' },
    { t: EV.SES, mark: 1, title: 'Zapłon drugiego stopnia', text: 'Jeden silnik z ogromną dyszą do pracy w próżni. Spaliny rozlewają się szeroko.' },
    { t: t100, mark: 1, title: 'Granica kosmosu', text: 'Linia Kármána – 100 km nad Ziemią. Niebo jest czarne, widać krzywiznę Ziemi.' },
    { t: EV.SECO, bar: 'SECO', title: 'SECO – jesteś na orbicie!', text: 'Prędkość 7,8 km/s (28 000 km/h) – okrążenie Ziemi trwa ok. 89 minut.' },
  ];
  function phaseText(t, s) {
    if (t < 0) return 'Odliczanie – rakieta stoi na stole startowym, pełna paliwa (560 ton)';
    if (t < EV.MECO) return t < 20 ? 'Rakieta wolno odrywa się od ziemi – jest bardzo ciężka' : 'Pierwszy stopień: ubywa paliwa, więc przyspieszasz coraz mocniej';
    if (t < EV.SES) return 'Przerwa między stopniami – chwila nieważkości';
    if (t < EV.SECO) return 'Drugi stopień rozpędza Cię poziomo – orbita to ciągłe „spadanie obok Ziemi”';
    return 'Nieważkość: spadasz razem z kapsułą, ale tak szybko w bok, że ciągle mijasz Ziemię';
  }
  function currentEvent(t) {
    const win = Math.max(12, 3 * S.speed);
    let ev = null;
    for (const e of EVENTS) if (t >= e.t && t - e.t < win) ev = e;
    return ev;
  }

  // ---------------------------------------------------------------- dźwięk (szum filtrowany; wyłączony domyślnie)
  let audio = null;
  function audioOn() {
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      let b = 0; for (let i = 0; i < len; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 4 + (Math.random() * 2 - 1) * 0.15; }
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160;
      const g1 = ac.createGain(); g1.gain.value = 0;
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
      const g2 = ac.createGain(); g2.gain.value = 0;
      src.connect(lp); lp.connect(g1); g1.connect(ac.destination);
      src.connect(bp); bp.connect(g2); g2.connect(ac.destination);
      src.start();
      audio = { ac, g1, g2, lp };
    } catch (e) { audio = null; }
  }
  function audioOff() { if (audio) { audio.ac.close(); audio = null; } }

  // ---------------------------------------------------------------- stan bieżący (przeliczany co klatkę)
  const _m4 = new THREE.Matrix4(), _m4b = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
  const _w2e = new THREE.Matrix3(), _rot = new THREE.Matrix3();
  const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);
  function quatFromBasis(x, y, z, out = new THREE.Quaternion()) { _m4b.makeBasis(V3(x), V3(y), V3(z)); return out.setFromRotationMatrix(_m4b); }
  let cur = null;

  function viewPose(rs) {
    const v = S.view;
    if (v === 0) {                                                   // kabina: przód = nos, dół = brzuch rakiety
      const pos = vadd(vadd(rs.pos, vmul(rs.N, EYE_Y)), vmul(rs.B, AX_Y));
      return { pos, q: quatFromBasis(vcross(rs.B, rs.N), vmul(rs.B, -1), vmul(rs.N, -1)) };
    }
    if (v === 1) {                                                   // pościg: z boku, poziomy horyzont
      const side = vnorm(vcross(rs.up, rs.f));
      const mid = vadd(rs.pos, vmul(rs.N, 36));
      const pos = vadd(vadd(vadd(mid, vmul(side, -125)), vmul(rs.f, -30)), vmul(rs.up, -14));
      let fw = vsub(mid, pos); fw = vnorm(vsub(fw, vmul(rs.up, vdot(fw, rs.up))));
      return { pos, q: quatFromBasis(vcross(fw, rs.up), rs.up, vmul(fw, -1)) };
    }
    if (v === 2) {                                                   // widz na ziemi
      const fw = vnorm([-SPECTATOR[0], 0, -SPECTATOR[2]]);
      return { pos: SPECTATOR, q: quatFromBasis(vcross(fw, [0, 1, 0]), [0, 1, 0], vmul(fw, -1)) };
    }
    // kamera na drugim stopniu, patrzy w tył wzdłuż kadłuba
    const pos = vadd(vadd(rs.pos, vmul(rs.N, 58.5)), vmul(rs.B, -3.4));
    return { pos, q: quatFromBasis(vcross(rs.N, rs.B), vmul(rs.B, -1), rs.N) };
  }

  function setPose(obj, b) {
    obj.position.set(b.pos[0], b.pos[1], b.pos[2]);
    quatFromBasis(vcross(b.B, b.N), b.N, vmul(b.B, -1), obj.quaternion);
  }

  function update(dt) {
    S.real += dt;
    if (S.playing) {
      S.t += dt * S.speed;
      if (S.t >= T_END) { S.t = T_END; S.playing = false; drawMenu(); }
    }
    const t = S.t;
    const rs = rocketAt(t);
    cur = rs;
    const s = rs.s;
    const p = Math.exp(-Math.max(0, rs.h) / 8500);
    setPose(upperG, rs);
    let bs = null;
    if (t < EV.SEP) setPose(boosterG, rs);
    else { const b = boosterSample(t); bs = bodyAt(b.r, b.th, b.phi, t); bs.burn = b.burn; setPose(boosterG, bs); boosterG.visible = bs.h > 1500 || t < EV.SEP + 100; }
    if (t < EV.SEP) boosterG.visible = true;

    // płomienie
    const time = S.real;
    for (const pl of plumes) pl.U.uTime.value = time;
    const ign1 = t < -3 ? 0 : t < 0 ? smooth(-3, -1, t) * 0.8 : 1;
    const on1 = t >= -3 && t < EV.MECO ? ign1 * (t < EV.MECO - 0.4 ? 1 : 0) * (0.55 + 0.45 * (s.thr || (t < 0 ? 1 : 0))) : 0;
    const vac = 1 - p;
    p1core.U.uI.value = on1 * 1.25; p1core.U.uR1.value = 3.6 + vac * 9; p1core.U.uLen.value = 44 + vac * 30; p1core.U.uDia.value = p;
    p1out.U.uI.value = on1 * (0.45 + 0.2 * vac); p1out.U.uR1.value = 10 + Math.pow(vac, 1.6) * 160; p1out.U.uLen.value = 80 + vac * 260; p1out.U.uK.value = 1 - 0.6 * vac;
    const on2 = t >= EV.SES && t < EV.SECO ? smooth(EV.SES, EV.SES + 0.8, t) * (0.6 + 0.4 * s.thr) : 0;
    p2core.U.uI.value = on2 * 1.4; p2out.U.uI.value = on2 * 0.32; p2out.U.uK.value = 0.45;
    const onB = bs && bs.burn ? 1 : 0;
    pbCore.U.uI.value = onB * 1.3; pbOut.U.uI.value = onB * 0.3; pbOut.U.uK.value = 0.45;
    for (const pl of plumes) pl.m.visible = pl.U.uI.value > 0.001;

    // Słońce przy rakiecie (o zmierzchu rakieta wylatuje z cienia Ziemi w światło)
    const muR = vdot(rs.upE, sunE), dip = -Math.acos(R_EARTH / (R_EARTH + Math.max(0, rs.h))), elevR = Math.asin(clamp(muR, -1, 1));
    const vis = smooth(dip - 0.004, dip + 0.006, elevR);
    const Tr = sunTransmittance(Math.max(0, rs.h), Math.max(muR, Math.sin(dip)));
    sunLight.color.setRGB(Tr[0], Tr[1], Tr[2]); sunLight.intensity = 3.0 * vis;
    const dayAmb = smooth(-0.12, 0.3, Math.sin(SKY_DAY.elev * DEG) * (S.dusk ? 0 : 1) + (S.dusk ? Math.sin(SKY_DUSK.elev * DEG) : 0));
    hemi.intensity = 0.15 + 0.85 * dayAmb * p + 0.25 * vis * (1 - p);
    hemi.color.setRGB(0.55 * p + 0.2 * (1 - p), 0.7 * p + 0.25 * (1 - p), 0.95 * p + 0.35 * (1 - p));
    // spaliny na dużej wysokości rozświetlone przez Słońce („meduza” o zmierzchu)
    const lit = vis * smooth(20000, 70000, rs.h) * (S.dusk ? 1.0 : 0.35);
    for (const pl of [p1out, p2out, pbOut]) pl.U.uLit.value.setRGB(0.55 * lit * Tr[0], 0.7 * lit * Tr[1], 0.95 * lit * Tr[2]);
    // dym
    smoke.U.uT.value = t;
    smoke.U.uSun.value.set(...sunP);
    const Tg = sunTransmittance(0, Math.max(Math.sin((S.dusk ? SKY_DUSK : SKY_DAY).elev * DEG), -0.2));
    const dayK = S.dusk ? 0.08 : 1;
    smoke.U.uSunCol.value.setRGB(0.85 * Tg[0] * dayK, 0.85 * Tg[1] * dayK, 0.85 * Tg[2] * dayK);
    smoke.U.uAmb.value.setRGB(0.36 * dayK + 0.04, 0.38 * dayK + 0.05, 0.42 * dayK + 0.08);
    smoke.U.uGlowP.value.set(rs.pos[0], rs.pos[1] - 10, rs.pos[2]);
    smoke.U.uGlowI.value = on1 * (S.dusk ? 1.4 : 0.5) * (1 - smooth(500, 4000, rs.h));

    // punkt widzenia -> przekształcenie świata
    const vp = viewPose(rs);
    _m4.compose(_v.set(vp.pos[0], vp.pos[1], vp.pos[2]), vp.q, _one).invert();
    world.matrix.copy(_m4);
    cabin.visible = S.view === 0;
    earth.setDepth(S.view !== 0);
    capsule.visible = S.view !== 0;
    for (const sc of [scrL, scrR]) sc.frame.visible = S.view === 0;
    // drgania kabiny (tylko wnętrze, bardzo delikatne)
    const shake = S.view === 0 && S.playing ? (t > -3 && t < EV.MECO ? 0.0012 + 0.0025 * smooth(-3, 2, t) * (1 - smooth(10, 30, t)) + 0.002 * Math.exp(-(((t - EV.maxQ) / 12) ** 2)) : t > EV.SES && t < EV.SECO ? 0.0005 : 0) : 0;
    cabin.position.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    anchor.updateMatrixWorld(true);

    // Ziemia: położenie oka w układzie Ziemi i obrót kierunków
    _m4.copy(world.matrixWorld).invert();
    _v.copy(eyePos).applyMatrix4(_m4);
    const eyePad = [_v.x, _v.y, _v.z];
    const eyeE = padToEcef(eyePad);
    _rot.setFromMatrix4(_m4);
    _w2e.copy(mPad).multiply(_rot);
    earth.update(eyePos, eyeE, _w2e, sunE);
    const eyeH = Math.hypot(...eyeE) - R_EARTH;
    // z wysoka Ziemia w pełnym słońcu jest bardzo jasna – oko (i kamera) „przymyka się”
    const expo = (S.dusk ? SKY_DUSK : SKY_DAY).exposure * (1 - 0.7 * smooth(15000, 90000, eyeH));
    earth.uniforms.uExposure.value = expo; tileU.uExposure.value = expo;
    // gdy gogle nie nadążają (średnio < 60 klatek/s przez kilka sekund) – mniej próbek atmosfery
    if (renderer.xr.isPresenting && dt > 0) {
      S.avgDt = S.avgDt ? S.avgDt * 0.98 + dt * 0.02 : dt;
      if (S.avgDt > 1 / 60 && S.real > 6 && !S.lowQ) { S.lowQ = true; earth.setQuality(6); }
    }
    tileU.uEye.value.set(...eyePad);
    tileU.uFade.value = 1 - smooth(5000, 22000, eyeH);
    tile.visible = tileU.uFade.value > 0.001;
    earth.uniforms.uNoDepthNear.value = tile.visible ? 12500 : 0;
    pad.visible = eyeH < 60000;
    earth.uniforms.uStars.value = 1;

    // jasne punkty płomieni: co najmniej ~1° średnicy, mocniejsze po zmroku
    const night = S.dusk ? 1.6 : 1;
    for (const [sp, on, base] of [[glow1, on1, 22], [glow2, on2, 12], [glowB, onB, 14]]) {
      sp.visible = on > 0.01;
      if (!sp.visible) continue;
      const d = sp.getWorldPosition(_v).distanceTo(eyePos);
      sp.scale.setScalar(Math.max(base, d * (S.dusk ? 0.03 : 0.02)));
      sp.material.opacity = on * Math.min(1, 0.55 * night + d / 20000);
    }
    updateToy(dt, s, t);
    S.hudT -= dt;
    if (S.hudT <= 0) { S.hudT = 0.2; drawScreens(t, rs); }
    S.menuT -= dt;
    if (S.playing && S.menuT <= 0) { S.menuT = 0.25; drawMenu(); }
    if (audio) updateAudio(t, rs, on1, on2);
  }

  function updateToy(dt, s, t) {
    // pozorna grawitacja w kabinie: przy pracy silników „ciągnie” w stronę osłony termicznej (+z)
    const onPad = t < 0;
    const gl = onPad ? 1 : (s.gLoad || 0);
    const g = new THREE.Vector3(0, 0, 9.81 * gl);
    const T = toy;
    const sub = 4, h = Math.min(dt, 0.05) / sub;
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

  function updateAudio(t, rs, on1, on2) {
    const ac = audio.ac, now = ac.currentTime;
    let loud = 0, crack = 0, cut = 160;
    const p = Math.exp(-Math.max(0, rs.h) / 8500);
    if (S.view === 0) { loud = on1 * (0.25 + 0.5 * p) + on2 * 0.12; crack = on1 * 0.08 * p; cut = 120 + 60 * p; }
    else if (S.view === 2) {
      // widz: dźwięk dochodzi z opóźnieniem (343 m/s) i słabnie z odległością
      const d0 = Math.hypot(rs.pos[0] - SPECTATOR[0], rs.pos[1], rs.pos[2] - SPECTATOR[2]);
      const te = t - d0 / 343, re = rocketAt(te), d = Math.hypot(re.pos[0] - SPECTATOR[0], re.pos[1], re.pos[2] - SPECTATOR[2]);
      const on = te >= -3 && te < EV.MECO ? 1 : 0, pe = Math.exp(-Math.max(0, re.h) / 8500);
      loud = on * clamp(5500 / d, 0, 1.4) * pe; crack = loud * 0.5; cut = 220;
    } else { loud = (on1 * p + on2 * 0.05) * 0.8; crack = on1 * p * 0.4; cut = 200; }
    const flick = 0.6 + 0.8 * Math.random();
    audio.g1.gain.setTargetAtTime(loud * 0.6, now, 0.08);
    audio.g2.gain.setTargetAtTime(crack * 0.25 * flick, now, 0.02);
    audio.lp.frequency.setTargetAtTime(cut, now, 0.1);
  }

  // ---------------------------------------------------------------- ekrany w kabinie / przed Tobą
  function drawScreens(t, rs) {
    const s = rs.s;
    const vAir = t <= 0 ? 0 : vAirOf(s), vIn = Math.hypot(s.vr, s.vt);
    const ev = currentEvent(t);
    {
      const { g, cv, tex } = scrL, W = cv.width, H = cv.height;
      g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(6,12,24,0.92)'; roundRect(g, 0, 0, W, H, 34); g.fill();
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.fillStyle = '#ffffff'; g.font = 'bold 92px system-ui, sans-serif'; g.fillText(fmtT(t), 36, 104);
      g.font = 'bold 40px system-ui, sans-serif'; g.fillStyle = ev ? '#ffd27a' : '#9fb3e0';
      g.fillText(fitText(g, ev ? ev.title : (t < 0 ? 'Odliczanie' : t < EV.SECO ? 'Lot na orbitę' : 'Orbita'), W - 450), 420, 92);
      const h = Math.max(0, rs.h);
      const rowsTxt = [
        ['Wysokość', h < 10000 ? fmt(h, 0) + ' m' : fmt(h / 1000, 1) + ' km'],
        ['Prędkość', fmt(vAir * 3.6, 0) + ' km/h'],
        ['Przeciążenie', (t < 0 ? '1,0' : fmt(s.gLoad || 0, 1)) + ' g'],
        ['Odległość', fmt(Math.max(0, (s.th - wTrack * Math.max(0, t)) * R_EARTH / 1000), 0) + ' km'],
      ];
      g.font = '38px system-ui, sans-serif';
      rowsTxt.forEach(([k, v], i) => {
        const x = 36 + (i % 2) * 500, y = 190 + Math.floor(i / 2) * 92;
        g.fillStyle = '#8fa2c8'; g.font = '32px system-ui, sans-serif'; g.fillText(k, x, y - 40);
        g.fillStyle = '#ffffff'; g.font = 'bold 50px system-ui, sans-serif'; g.fillText(v, x, y + 10);
      });
      // opis
      g.fillStyle = '#d6def0'; g.font = '33px system-ui, sans-serif';
      wrap(g, ev ? ev.text : phaseText(t, s), 36, 420, W - 72, 42, 3);
      tex.needsUpdate = true;
    }
    {
      const { g, cv, tex } = scrR, W = cv.width, H = cv.height;
      g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(6,12,24,0.92)'; roundRect(g, 0, 0, W, H, 34); g.fill();
      // profil lotu: wysokość od odległości
      const x0 = 70, x1 = W - 40, y0 = 360, y1 = 60, dMax = 2100, hMax = 260;
      g.strokeStyle = '#2b3a5c'; g.lineWidth = 2; g.font = '24px system-ui, sans-serif'; g.fillStyle = '#7f8db0'; g.textAlign = 'right';
      for (const hh of [0, 100, 200]) { const y = y0 + (y1 - y0) * hh / hMax; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.fillText(hh + ' km', x0 - 8, y + 8); }
      g.textAlign = 'left';
      const pt = r => [x0 + (x1 - x0) * clamp(((r.th - wTrack * r.t) * R_EARTH / 1000) / dMax, 0, 1), y0 + (y1 - y0) * clamp((r.r - R_EARTH) / 1000 / hMax, 0, 1.05)];
      g.lineWidth = 4; g.strokeStyle = '#4a5878'; g.beginPath();
      for (let i = 0; i < rows.length; i += 8) g.lineTo(...pt(rows[i])); g.stroke();
      g.strokeStyle = '#ffb040'; g.beginPath();
      for (let i = 0; i < rows.length && rows[i].t <= t; i += 4) g.lineTo(...pt(rows[i])); g.stroke();
      if (t >= 0) { const [px, py] = pt({ ...s, t: Math.max(0, t) }); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px, py, 10, 0, 7); g.fill(); }
      g.fillStyle = '#8fa2c8'; g.fillText('profil lotu: wysokość / odległość od wyrzutni (2000 km)', x0, 40);
      // paliwo i ciąg
      const bar = (y, label, f, col) => {
        g.fillStyle = '#8fa2c8'; g.font = '28px system-ui, sans-serif'; g.fillText(label, 40, y);
        g.fillStyle = '#1a2340'; roundRect(g, 330, y - 24, 520, 28, 14); g.fill();
        g.fillStyle = col; roundRect(g, 330, y - 24, Math.max(14, 520 * f), 28, 14); g.fill();
        g.fillStyle = '#ffffff'; g.fillText(fmt(f * 100, 0) + '%', 870, y);
      };
      bar(430, 'Paliwo 1. stopnia', t < EV.SEP ? (t < 0 ? 1 : s.fuel1) : 0, '#7fb0ff');
      bar(480, 'Paliwo 2. stopnia', t < 0 ? 1 : s.fuel2, '#7fb0ff');
      const thr = t < -3 ? 0 : t < 0 ? 1 : s.thr;
      bar(530, t < EV.SEP ? 'Ciąg (9 silników)' : 'Ciąg (1 silnik)', thr || 0, '#ffb040');
      tex.needsUpdate = true;
    }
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
  function seek(t) { S.t = clamp(t, T_START, T_END); drawMenu(); }
  function drawBar(g, b) {
    const x0 = b.x + 30, x1 = b.x + b.w - 30, yT = b.y + 70, f = (S.t - T_START) / (T_END - T_START);
    const rs = cur || rocketAt(S.t);
    g.font = 'bold 29px system-ui, sans-serif';
    g.fillText(`${fmtT(S.t)}  ·  wysokość ${fmt(Math.max(0, rs.h) / 1000, 1)} km  ·  ${fmt(S.t <= 0 ? 0 : vAirOf(rs.s) * 3.6, 0)} km/h`, b.x + b.w / 2, b.y + 28);
    g.fillStyle = '#1a2340'; roundRect(g, x0, yT - 7, x1 - x0, 14, 7); g.fill();
    g.fillStyle = '#ffb040'; roundRect(g, x0, yT - 7, Math.max(14, (x1 - x0) * f), 14, 7); g.fill();
    g.font = '17px system-ui, sans-serif';
    let last = -1e9;
    for (const e of EVENTS) {
      if (!e.bar && !e.mark) continue;
      const x = x0 + (x1 - x0) * (e.t - T_START) / (T_END - T_START);
      g.fillStyle = '#ffe070'; g.fillRect(x - 2, yT - 15, 4, 30);
      if (e.bar && x - last > 50) { g.fillStyle = '#ffffff'; g.fillText(e.bar, x, yT + 30); last = x; }
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + (x1 - x0) * f, yT, 17, 0, Math.PI * 2); g.fill();
  }
  const buttons = [
    { id: 'rkBar', draw: drawBar, drag: f => seek(T_START + f * (T_END - T_START)), x: 18, y: 332, w: 988, h: 112 },
    { id: 'rkPlay', label: () => (S.playing ? '❚❚ Pauza' : S.t >= T_END ? '⟲ Jeszcze raz' : '▶ Start'), x: 18, y: 456, w: 180, h: 116, small: true, font: 'bold 30px system-ui, sans-serif' },
    { id: 'rkRestart', label: '⟲ T−10', x: 206, y: 456, w: 118, h: 116, small: true, font: 'bold 26px system-ui, sans-serif' },
    ...SPEEDS.map((v, i) => ({ id: 'rkSpd' + i, label: SPEED_LABELS[i], x: 332 + i * 97, y: 456, w: 91, h: 116, small: true, font: 'bold 28px system-ui, sans-serif', active: () => S.speed === v })),
    ...VIEWS.map((v, i) => ({ id: 'rkView' + i, label: v, x: 18 + i * 134, y: 588, w: 128, h: 116, small: true, font: 'bold 26px system-ui, sans-serif', active: () => S.view === i })),
    { id: 'rkDusk', label: () => (S.dusk ? 'Zmierzch' : 'Dzień'), sub: 'pora startu', x: 554, y: 588, w: 140, h: 116, small: true, font: 'bold 28px system-ui, sans-serif', subFont: '20px system-ui, sans-serif' },
    { id: 'rkSound', label: () => (S.sound ? 'Dźwięk ✓' : 'Dźwięk'), sub: () => (S.sound ? 'włączony' : 'wyłączony'), x: 700, y: 588, w: 140, h: 116, small: true, font: 'bold 28px system-ui, sans-serif', subFont: '20px system-ui, sans-serif' },
    { id: 'rkOrbit', label: 'Na orbitę ▶', sub: () => (S.t >= EV.SECO ? 'jesteś na orbicie' : 'tryb „Orbita”'), x: 846, y: 588, w: 160, h: 116, small: true, font: 'bold 26px system-ui, sans-serif', subFont: '18px system-ui, sans-serif', active: () => S.t >= EV.SECO },
  ];
  function onButton(id) {
    if (id === 'rkPlay') { if (S.t >= T_END) S.t = T_START; S.playing = !S.playing; }
    else if (id === 'rkRestart') { S.t = T_START; S.playing = true; }
    else if (id.startsWith('rkSpd')) { S.speed = SPEEDS[+id.slice(5)]; S.playing = true; }
    else if (id.startsWith('rkView')) S.view = +id.slice(6);
    else if (id === 'rkDusk') { S.dusk = !S.dusk; setSky(); }
    else if (id === 'rkSound') { S.sound = !S.sound; if (S.sound) audioOn(); else audioOff(); }
    else if (id === 'rkOrbit' && ctx.setMode) ctx.setMode(16);
  }
  function speedStep(d) { const i = clamp(SPEEDS.indexOf(S.speed) + d, 0, SPEEDS.length - 1); S.speed = SPEEDS[i]; drawMenu(); }

  function layout() {
    const fwd = horizontalForward();
    anchor.position.copy(eyePos);
    anchor.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-fwd.x, -fwd.z));
    if (!renderer.xr.isPresenting) orbitControls.target.copy(eyePos).addScaledVector(fwd, 0.25);
    toy.p.copy(toy.A).add(new THREE.Vector3(0, 0, toy.L)); toy.v.set(0, 0, 0);
  }

  setSky();
  layout();
  update(0);

  return {
    group, buttons, menuH: 716,
    hint: 'A: pauza · B: widok · prawa gałka ◀ ▶ przewiń, ▲▼ tempo',
    layout, update, onButton,
    focus() { orbitControls.target.copy(eyePos).addScaledVector(horizontalForward(), 0.25); },
    status() {
      const rs = cur || rocketAt(S.t);
      return `${fmtT(S.t)}  ·  ${fmt(Math.max(0, rs.h) / 1000, 1)} km  ·  ${VIEWS[S.view]}  ·  ${SPEED_LABELS[SPEEDS.indexOf(S.speed)]}${S.playing ? '' : '  ·  pauza'}`;
    },
    onControllerButton(hand, index, btn) {
      if (hand !== 'right') return;
      if (index === btn.A) { onButton('rkPlay'); drawMenu(); }
      if (index === btn.B) { S.view = (S.view + 1) % VIEWS.length; drawMenu(); }
    },
    stick(ctrl, dt, axes) {
      const gp = ctrl.userData.inputSource && ctrl.userData.inputSource.gamepad;
      if (!gp || ctrl.userData.handedness !== 'right' || gp.axes.length <= axes.y) return;
      const x = gp.axes[axes.y - 1], y = gp.axes[axes.y];
      if (Math.abs(x) > axes.dead) { S.t = clamp(S.t + x * dt * 25 * Math.max(1, S.speed), T_START, T_END); }
      if (Math.abs(y) > 0.6 && Math.abs(S.stickY) <= 0.6) speedStep(y < 0 ? 1 : -1);
      S.stickY = y;
    },
    onKey(e) {
      if (e.key === ' ') onButton('rkPlay');
      else if (e.key === 'Home') onButton('rkRestart');
      else if (e.key === 'ArrowLeft') seek(S.t - 5);
      else if (e.key === 'ArrowRight') seek(S.t + 5);
      else if (e.key === '.') speedStep(1);
      else if (e.key === ',') speedStep(-1);
      else if (e.key.toLowerCase() === 'v') S.view = (S.view + 1) % VIEWS.length;
      else if ('1234'.includes(e.key) && e.key !== '') S.view = +e.key - 1;
      else if (e.key.toLowerCase() === 'n') onButton('rkDusk');
      else if (e.key.toLowerCase() === 'o') onButton('rkOrbit');
      else return;
      drawMenu();
    },
    debug: { S, F, EV, rocketAt, booster, earth, world, anchor, seek },
    dispose() {
      audioOff();
      earth.dispose();
      for (const d of disposables) d.dispose && d.dispose();
      group.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
      });
    },
  };
}

// prosty generator liczb losowych z ziarnem
function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
