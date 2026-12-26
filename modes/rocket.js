// Tryb „Start rakiety”: siedzisz w kapsule na szczycie dwustopniowej rakiety i lecisz na orbitę.
// Plik ładowany dopiero po wybraniu trybu w menu głównym i w całości usuwany po powrocie do menu.
//
// Układy współrzędnych:
//  • ECEF – związany z Ziemią (środek Ziemi, z = biegun północny) – liczony w JS (podwójna precyzja),
//  • „wyrzutnia” – lokalny układ przy stanowisku: x = wschód, y = góra, z = południe (w metrach);
//    w nim leżą rakieta, wieża, dym itd. (grupa `world`),
//  • użytkownik – grupa `anchor` w miejscu oczu; cały świat przesuwamy/obracamy tak, żeby wybrany punkt
//    widzenia (kabina, pościg, widz na ziemi, kamera na rakiecie) wypadał w Twoich oczach.
import { $t, LOCALE } from '../lang/lang.js';
import * as THREE from 'three';
import { createSound, soundOn, setSound } from './sound.js';
import { createEarth, REGIONS, ecef, enu, sunDir, sunTransmittance, R_EARTH, SUN_I } from './earth.js';
import { computeFlight, LAUNCH, ROCKET, T_START, T_END, T_ORB, OMEGA_E, STEER } from './rocket-flight.js';
import { mulberry } from './pad-ground.js';
import { createKolobrzeg, SEA_Y, PIER, PIER_H } from './kolobrzeg.js';
import { createCumulus } from './cumulus.js';
import { createRocketModel, buildPad } from './rocket-model.js';
import { computeBooster, createSepFx, sepCamera, COM1, COM2 } from './rocket-sep.js';

const DEG = Math.PI / 180, CLEAR_W = 28000 / R_EARTH;
const VIEWS = [$t('Kabina'), $t('Pościg'), $t('Z wieży'), $t('Z mola'), $t('Silniki'), $t('Kadłub'), $t('Znad nosa'), $t('Dookoła')];
const SPEEDS = [0.25, 0.5, 1, 2, 5, 10, 30, 100];
const SPEED_LABELS = ['×¼', '×½', '×1', '×2', '×5', '×10', '×30', '×100'];
const MOUNT_H = 6;                         // wysokość stołu startowego (podstawa silników nad płytą) [m]
const EYE_Y = 64.8;                        // oczy w kapsule (od podstawy silników) [m]
const SKY_DAY = { elev: 49, az: 160, exposure: 1.05 };      // tuż przed południem: dzień jest wtedy nad Karaibami, Indiami, Iranem i Europą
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
const fmt = (v, d = 0) => v.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
function fmtT(t) {
  const s = Math.abs(t), m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `T${t < 0 ? '−' : '+'}${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function create(ctx, opt = {}) {          // opt.mission: pierwszy etap misji na Marsa (Tryb 18), opt.next – co dalej po wejściu na orbitę
  const { camera, renderer, eyePos, horizontalForward, makeCanvas, canvasTexture, roundRect, drawMenu, orbitControls } = ctx;
  const S = { t: T_START, playing: true, speed: 1, view: 0, dusk: false, hudT: 0, menuT: 0, real: 0, stickY: 0 };

  // ---------------------------------------------------------------- tor lotu
  const F = computeFlight();
  const EV = F.ev, rows = F.rows;
  const herm = (a, b, va, vb, h, f) => { const g = 1 - f; return g * g * (1 + 2 * f) * a + f * f * (3 - 2 * f) * b + h * f * g * (g * va - f * vb); };      // gładka krzywa przez zapisane punkty (bez drgania obrazu)
  const mix = (a, b, f) => { const o = {}, h = b.t - a.t; for (const key in a) o[key] = typeof a[key] === 'number' ? a[key] + (b[key] - a[key]) * f : a[key]; o.stage = a.stage; o.r = herm(a.r, b.r, a.vr, b.vr, h, f); o.th = herm(a.th, b.th, a.vt / a.r, b.vt / b.r, h, f); return o; };
  function sample(t) {
    if (t > F.coast[0].t) { const k = (Math.min(t, T_END) - F.coast[0].t) / 5, i = Math.min(F.coast.length - 2, Math.floor(k)); return mix(F.coast[i], F.coast[i + 1], k - i); }
    const x = clamp(t, 0, T_ORB); let i = clamp(Math.floor(x / F.store), 0, rows.length - 2); while (i > 0 && rows[i].t > x) i--; while (i < rows.length - 2 && rows[i + 1].t <= x) i++;      // punkty toru nie są zapisane dokładnie co 0,25 s
    return mix(rows[i], rows[i + 1], clamp((x - rows[i].t) / (rows[i + 1].t - rows[i].t), 0, 1));
  }
  const vAirOf = s => Math.hypot(s.vr, s.vt - F.vTrack * s.r / R_EARTH);
  let tMach = 60, t100 = 200;
  for (const r of rows) { if (vAirOf(r) > 330 - 0.004 * Math.min(11000, r.r - R_EARTH)) { tMach = r.t; break; } }
  for (const r of rows) { if (r.r - R_EARTH > 100000) { t100 = r.t; break; } }
  const sAtSeco = sample(EV.SECO);

  // pierwszy stopień po rozdzieleniu: odsunięcie, obrót, hamowanie silnikami, spadanie (rocket-sep.js)
  const sSep = sample(EV.SEP), phiSes = sample(EV.SES + 0.3).phi;
  const booster = computeBooster({ s0: sSep, t0: EV.SEP, tEnd: T_ORB + 1, m0: ROCKET.s1.dry + ROCKET.s1.reserve, thrust: 0.914e6, vTrack: F.vTrack, RE: R_EARTH });
  // drugi stopień przed zapłonem łagodnie ustawia się na kurs
  const phiUpper = (t, s = sample(t)) => (t <= EV.SEP ? s.phi : t < EV.SES + 0.3 ? sSep.phi + (phiSes - sSep.phi) * smooth(EV.SEP + 3, EV.SES + 0.3, t) : t > EV.SECO ? sAtSeco.phi * (1 - smooth(EV.SECO, EV.SECO + 30, t)) : s.phi);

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

  const spin = (v, t) => { const a = OMEGA_E * Math.max(0, t), c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[1] * s, v[1] * c - v[0] * s, v[2]]; };
  // położenie i kierunki rakiety w chwili t (w układzie wyrzutni)
  function bodyAt(r, th, phi, t) {
    const c = Math.cos(th), s = Math.sin(th), upE = spin(vlin(P0, c, D0, s), t), fE = spin(vlin(P0, -s, D0, c), t);      // tor stoi w przestrzeni, Ziemia obraca się pod nim
    const NE = vlin(fE, Math.cos(phi), upE, Math.sin(phi)), BE = vlin(fE, Math.sin(phi), upE, -Math.cos(phi));
    return { pos: toPad(vmul(upE, r + MOUNT_H)), N: dirToPad(NE), B: dirToPad(BE), up: dirToPad(upE), f: dirToPad(fE), upE, h: r - R_EARTH };
  }
  function rocketAt(t) {
    const s = sample(t);
    const phi = t <= 0 ? Math.PI / 2 : phiUpper(t, s), b = bodyAt(s.r, s.th, phi, t);
    if (t > EV.SEP) { const c = Math.cos(sSep.phi), q = Math.sin(sSep.phi); b.pos = vadd(b.pos, vmul(vsub(vlin(b.f, c, b.up, q), b.N), COM2)); }       // po rozdzieleniu obrót wokół środka masy drugiego stopnia
    b.s = s; b.phi = phi;
    return b;
  }

  // ---------------------------------------------------------------- Słońce
  let sunE = [1, 0, 0], sunP = [1, 0, 0], sun0 = [1, 0, 0];
  function setSky() {
    const k = S.dusk ? SKY_DUSK : SKY_DAY;
    sun0 = sunE = sunDir(LAUNCH.lat, LAUNCH.lon, k.elev, k.az);
    sunP = dirToPad(sunE);
    earth.uniforms.uExposure.value = k.exposure;
    land.setSun(sunP); clouds.setSun(sunP);
    sunLight.position.set(...vmul(sunP, 1000));
  }

  // ---------------------------------------------------------------- scena
  const group = new THREE.Group(); group.name = 'mode15';
  const anchor = new THREE.Group(); group.add(anchor);
  const world = new THREE.Group(); world.matrixAutoUpdate = false; anchor.add(world);
  const earth = createEarth({ renderer, clear: { lat: LAUNCH.lat, lon: LAUNCH.lon, radiusKm: 28 } });
  group.add(earth.mesh);
  const disposables = [];
  const keep = x => { disposables.push(x); return x; };

  const sunLight = new THREE.DirectionalLight(0xffffff, 3.2);
  world.add(sunLight, sunLight.target);
  const hemi = new THREE.HemisphereLight(0x8fb4e8, 0x8c8a78, 0.8);
  world.add(hemi);

  // ---------------------------------------------------------------- okolica: plaża, las i Kołobrzeg (prawdziwe dane, 30 × 30 km)
  const land = createKolobrzeg({ keep, aniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  world.add(land.group);
  const SPECTATOR = land.LOOKOUT;                                     // widz na wieży widokowej nad plażą, 1,1 km od wyrzutni
  const clouds = createCumulus({ renderer, U: land.U, keep, near: [[620, 1080, -420, 620, 0], [-900, 1100, 760, 520, 1], [300, 1150, 1300, 800, 2], [2600, 1080, 300, 900, 1]] });
  world.add(clouds.group);

  // ---------------------------------------------------------------- stanowisko i rakieta (rocket-model.js)
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
  const padM = land.collector(), padG = land.collector(); buildPad(padM, padG, MOUNT_H);
  const pad = new THREE.Group(); world.add(pad); pad.add(padM.mesh(), padG.mesh());
  const model = createRocketModel({ keep, makeCanvas, canvasTexture }), boosterG = model.booster, upperG = model.upper, capsule = model.capsule;
  world.add(boosterG, upperG);
  // cienie na płycie: stanowisko i rakieta „spłaszczone” na ziemi
  const padSh = land.shadowOf(pad.children[0].geometry), rkM = land.collector(); rkM.cyl(0, 0, 0, 1.83, 1.83, 64, [0, 0, 0], 10); rkM.cyl(0, 64, 0, 1.83, 0.4, 5.4, [0, 0, 0], 10);
  const rkMesh = rkM.mesh(); land.group.remove(rkMesh); const rkSh = land.shadowOf(rkMesh.geometry); world.add(padSh.m, rkSh.m);

  // ---------------------------------------------------------------- płomienie silników
  function makePlume(o) {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 28, 30, true).translate(0, -0.5, 0);
    const U = { uR0: { value: o.r0 }, uR1: { value: o.r1 }, uLen: { value: o.len }, uK: { value: 1 }, uI: { value: 0 }, uTime: { value: 0 },
      uDia: { value: 0 }, uCol0: { value: new THREE.Color(o.c0) }, uCol1: { value: new THREE.Color(o.c1) }, uDecay: { value: o.decay || 2.5 }, uSoft: { value: o.soft || 1.6 }, uEnd: { value: o.end || 0 }, uLit: { value: new THREE.Color(0, 0, 0) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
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
uniform float uI, uTime, uDia, uLen, uDecay, uSoft, uEnd; uniform vec3 uCol0, uCol1, uLit;
varying float vS; varying vec3 vN, vV;
void main() {
  #include <logdepthbuf_fragment>
  float e = abs(dot(vN, vV));
  float soft = pow(e, uSoft) * pow(max(1.0 - vS, 0.0), uEnd);
  float core = exp(-vS * uDecay) * smoothstep(0.0, 0.02, vS + 0.005);
  float dia = 1.0 + uDia * 0.9 * pow(0.5 + 0.5 * cos(vS * uLen / 7.0 * 6.2832), 6.0) * exp(-vS * 3.0);
  float fl = 0.88 + 0.12 * sin(uTime * 53.0 + vS * 31.0) * sin(uTime * 37.0 - vS * 17.0);
  vec3 c = mix(uCol0, uCol1, smoothstep(0.0, 0.7, vS)) * core * dia * fl + uLit * exp(-vS * 1.2);
  float k = soft * uI; gl_FragColor = vec4(c * k, clamp(core * k * 0.62, 0.0, 0.9));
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
  const p2core = makePlume({ r0: 1.15, r1: 2.2, len: 14, c0: 0xfff0e0, c1: 0xff9050, decay: 2.5, end: 1.0, soft: 2.0 });
  const p2out = makePlume({ r0: 1.2, r1: 48, len: 130, c0: 0xffb890, c1: 0x9a88a0, decay: 2.2, soft: 3.0, end: 1.6 });
  upperG.add(p2core.m, p2out.m);
  p2core.m.position.y = p2out.m.position.y = 42.5;
  const pbCore = makePlume({ r0: 1.0, r1: 4, len: 20, c0: 0xfff0d8, c1: 0xff8a40, decay: 2.5 });
  const pbOut = makePlume({ r0: 1.4, r1: 45, len: 120, c0: 0xffc090, c1: 0x9a88a0, decay: 2.0, soft: 3.0, end: 1.6 });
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
      uAmb: { value: new THREE.Color(0.4, 0.45, 0.55) }, uGlowP: { value: new THREE.Vector3() }, uGlowI: { value: 0 }, uWind: { value: new THREE.Vector3(2.5, 0, -1.2) }, uEyeY: { value: 0 }, uBack: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false,
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uT, uEyeY, uBack; uniform vec3 uSun, uWind, uGlowP; uniform float uGlowI; uniform vec3 uSunCol, uAmb;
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
  if (step((uEyeY - 1500.0) * (p.y - 1500.0), 0.0) != uBack) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); vA = 0.0; vCol = vec3(0.0);
    #include <logdepthbuf_vertex>
    return; }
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
  float t = texture2D(uPuff, vUv * 0.6 + 0.2).a;                       // kłęby: jaśniejsze środki, ciemniejsze zagłębienia
  gl_FragColor = vec4(min(vCol * (0.80 + 0.34 * t), vec3(1.0)), min(a, 1.0));
}`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; m.renderOrder = 5;
    // ten sam dym drugi raz, przed chmurami w kolejności: część po drugiej stronie warstwy chmur niż oko
    const mat2 = mat.clone(); mat2.uniforms = { ...U, uBack: { value: 1 } }; const m2 = new THREE.Mesh(geo, mat2); m2.frustumCulled = false; m2.renderOrder = -12;
    return { m, m2, U };
  })();
  world.add(smoke.m, smoke.m2);
  // rozdzielenie: gaz, lód, dysze, zapłon w próżni; światło spalin drugiego stopnia padające na oba stopnie; pierścień spadający z dyszy
  const sepFx = createSepFx({ keep, puff: smoke.U.uPuff.value, EV, upperPhi: { booster: booster.phiAt, upper: t => phiUpper(t) } }); world.add(sepFx.group);
  const lampS = new THREE.PointLight(0xffa468, 0, 260, 1.6); lampS.position.y = 38; upperG.add(lampS);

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
  // gdzie jesteśmy: szerokość i długość geograficzna pod rakietą
  const under = t => { const u = rocketAt(t).upE; return [Math.asin(u[2]) / DEG, Math.atan2(u[1], u[0]) / DEG]; };
  const when = (lon, from) => { for (let t = from; t < T_END; t += 4) { const d = ((lon - under(t)[1]) % 360 + 360) % 360; if (d < 12) return t; } return T_END - 60; };      // lecimy na zachód: długość maleje
  const tKar = when(-60, 900), tKol = when(-72, tKar), tPac = when(-90, tKol), tNZ = when(178, tPac), tAu = when(134, tNZ), tInd = when(108, tAu), tIn = when(82, tInd), tIr = when(63, tIn), tKa = when(47, tIr), tUa = when(33, tKa), tPl = when(23.5, tUa), tBa = when(14.5, tPl), tEur = tKa;
  const EVENTS = [
    { t: -10, title: $t('Odliczanie'), text: $t('Załoga zapięta, rękaw odsunięty. Za chwilę zapłon 9 silników.') },
    { t: -3, title: $t('Zapłon silników'), text: $t('Silniki ruszają 3 s przed startem – zaczepy trzymają rakietę, aż komputer sprawdzi ciąg.') },
    { t: 0, bar: $t('Start'), title: $t('START!'), text: $t('Ciąg 7,6 MN jest większy niż ciężar rakiety (5,5 MN) – więc rusza w górę.') },
    { t: STEER.tVert, title: $t('Obrót na kurs'), text: $t('Po minięciu wieży rakieta pochyla się na zachód. Ziemia kręci się w drugą stronę, więc nie pomaga – trzeba spalić więcej paliwa.') },
    { t: tMach, mark: 1, title: $t('Prędkość dźwięku'), text: $t('Rakieta przebija barierę dźwięku – czasem otacza ją obłok kondensacji.') },
    { t: EV.maxQ, bar: 'Max Q', title: 'Max Q', text: $t`Największy nacisk powietrza na rakietę (ok. ${kPa} kPa). Silniki zdławione do 72%.` },
    { t: STEER.qT1, title: $t('Pełny ciąg'), text: $t('Powietrze rzednie – silniki wracają na 100%. Spaliny rozszerzają się coraz bardziej.') },
    { t: EV.MECO, bar: 'MECO', title: $t('MECO – wyłączenie 1. stopnia'), text: $t('Silniki gasną na wysokości ok. 78 km. Przez kilka sekund jesteś w nieważkości.') },
    { t: EV.SEP, title: $t('Rozdzielenie stopni'), text: $t('Pierwszy stopień odpada, obraca się i odpala silniki, żeby wyhamować i wylądować na barce.') },
    { t: EV.SES, mark: 1, title: $t('Zapłon drugiego stopnia'), text: $t('Jeden silnik z ogromną dyszą do pracy w próżni. Spaliny rozlewają się szeroko.') },
    { t: t100, mark: 1, title: $t('Granica kosmosu'), text: $t('Linia Kármána – 100 km nad Ziemią. Niebo jest czarne, widać krzywiznę Ziemi.') },
    { t: EV.SECO, bar: 'SECO', title: $t('SECO – jesteś na orbicie!'), text: $t('Mijasz Ziemię z prędkością 8 km/s (29 000 km/h). Pełne okrążenie trwa ok. 89 minut.') },
    opt.mission ? { t: T_ORB, mark: 1, title: $t('Czeka na Ciebie statek'), text: $t('Ta rakieta wozi ludzi tylko na orbitę. Za chwilę przesiądziesz się do dużego statku, który poleci na Marsa.') } : { t: T_ORB, mark: 1, title: $t('Lot dookoła Ziemi'), text: $t('Silniki milczą. Przyspiesz czas (×30, ×100) – za półtorej godziny wrócisz nad Polskę od wschodu.') },
    { t: tKar, bar: $t('Karaiby'), title: $t('Karaiby'), text: $t('Atlantyk przeleciany w kwadrans. W dole łuk małych wysp, a wokół nich turkusowe płycizny.') },
    { t: tKol, title: $t('Kolumbia i Ekwador'), text: $t('Ameryka Południowa: zielona dżungla i ośnieżone Andy. Za chwilę przetniesz równik.') },
    { t: tPac, title: $t('Pacyfik'), text: $t('Największy ocean Ziemi. Przez ok. 20 minut nie zobaczysz tu prawie żadnego lądu.') },
    { t: tNZ, mark: 1, title: $t('Na południe od Nowej Zelandii'), text: $t('To najdalej na południe wysunięty kawałek trasy: 54° szerokości południowej. Niżej jest już tylko Antarktyda.') },
    { t: tAu, bar: $t('Australia'), title: $t('Australia'), text: $t('Jest tu teraz noc. Mijasz południowy brzeg Australii i światła miasta Perth.') },
    { t: tInd, title: $t('Ocean Indyjski'), text: $t('Lecisz z powrotem na północ. Po prawej zostają wyspy Indonezji: Jawa i Sumatra.') },
    { t: tIn, bar: $t('Indie'), title: $t('Sri Lanka i Indie'), text: $t('Całe Indie, od południowego cypla po Bombaj, mijasz w niecałe pięć minut. Daleko po prawej Himalaje.') },
    { t: tIr, title: $t('Pakistan i Iran'), text: $t('Pustynie, słone jeziora i pofałdowane góry Zagros. Po lewej Zatoka Perska.') },
    { t: tKa, title: $t('Morze Kaspijskie i Kaukaz'), text: $t('Po prawej Morze Kaspijskie, przed Tobą ośnieżony Kaukaz, a za nim Morze Czarne.') },
    { t: tUa, title: $t('Ukraina'), text: $t('Mozaika wielkich pól i szeroki Dniepr. Po lewej Karpaty, a dalej już Polska.') },
    { t: tPl, bar: $t('Polska'), title: $t('Jesteś nad Polską!'), text: $t('Wracasz od wschodu, choć wystartowałeś na zachód – Ziemia jest okrągła! Całą Polskę mijasz w półtorej minuty.') },
    { t: tBa, title: $t('Koniec okrążenia'), text: $t('Kołobrzeg jest teraz ok. 230 km na północ od Ciebie. Możesz przejść do trybu „Orbita” i oglądać Ziemię dalej.') },
  ];
  // Lot na zachód o zmierzchu dogania Słońce: widać, jak wschodzi na zachodzie
  { const sd = sunDir(LAUNCH.lat, LAUNCH.lon, SKY_DUSK.elev, SKY_DUSK.az); let t = 60; for (; t < 900; t += 2) { const b = rocketAt(t); if (Math.asin(vdot(b.upE, spin(sd, Math.max(0, t - 400)))) > -Math.acos(R_EARTH / (R_EARTH + Math.max(0, b.h)))) break; }
    EVENTS.push({ t: t + 6, dusk: true, title: $t('Słońce wschodzi na zachodzie!'), text: $t('Lecisz na zachód szybciej, niż obraca się Ziemia, więc doganiasz Słońce. Zachód zamienia się we wschód.') }); EVENTS.sort((a, b) => a.t - b.t); }
  // Dokładne mapy wzdłuż trasy: na zmianę w dwóch miejscach karty graficznej; każda wczytuje się, gdy jest jeszcze za horyzontem
  const CHAIN = ['pomorze', 'europa', 'atlantic', 'karaiby', 'pacyfik', 'pacyfikpd', 'nowazelandia', 'australia', 'indyjski', 'indie', 'iran', 'europa', 'pomorze'].map(k => REGIONS[k]);
  const chainT = (() => {
    const over = (rg, t, m) => { const [la, lo] = under(t), x = ((lo - rg.lon0 + m) % 360 + 360) % 360, c = Math.max(0.3, Math.cos(la * DEG)); return la > rg.lat0 - m && la < rg.lat1 + m && ((x - m + m / c) % 360 + 360) % 360 < rg.lon1 - rg.lon0 + 2 * m / c; };
    const out = [T_START - 1, T_START - 1]; let t = 0;
    for (let i = 2; i < CHAIN.length; i++) { t = Math.max(t, out[i - 1]); while (t < T_END && over(CHAIN[i - 2], t, i === CHAIN.length - 1 ? 3 : 5)) t += 10; out.push(t); }
    return out;
  })();
  function routeAt(t) { const r = [null, null]; for (let i = 0; i < CHAIN.length; i++) if (t >= chainT[i]) r[i % 2] = CHAIN[i]; earth.route(r[1], r[0]); }
  function place(t) {
    const [la, lo] = under(t), B = [[51, 56, -11, -5.5, $t('Irlandia')], [50, 59, -5.5, 2, $t('Wielka Brytania')], [51, 54, 2, 7, $t('Holandia')], [54.4, 58, 7, 13, $t('Dania')], [47, 54.4, 7, 14.4, $t('Niemcy')], [49, 54.4, 14.4, 24, $t('Polska')], [45.5, 53, 22, 38, $t('Ukraina')], [41, 45.5, 36, 48, $t('Kaukaz')], [25, 41, 44, 62, $t('Iran')], [24, 34, 62, 70, $t('Pakistan')], [6, 30, 68, 88, $t('Indie')], [0, 12, -79, -68, $t('Kolumbia')], [-5, 0, -81, -75, $t('Ekwador')], [12, 24, -78, -58, $t('Karaiby')], [-37, -15, 114, 150, $t('Australia')]];
    for (const [a, b, c, d, n] of B) if (la > a && la < b && lo > c && lo < d) return n;
    return lo > -70 && lo < 20 ? $t('Atlantyk') : lo > 40 && lo < 128 ? $t('Ocean Indyjski') : $t('Pacyfik');
  }
  function phaseText(t, s) {
    if (t < 0) return $t('Odliczanie – rakieta stoi na stole startowym, pełna paliwa (560 ton)');
    if (t < EV.MECO) return t < 20 ? $t('Rakieta wolno odrywa się od ziemi – jest bardzo ciężka') : $t('Pierwszy stopień: ubywa paliwa, więc przyspieszasz coraz mocniej');
    if (t < EV.SES) return $t('Przerwa między stopniami – chwila nieważkości');
    if (t > T_ORB) return $t('Lecisz dookoła Ziemi – przez okna widać kontynenty, oceany i chmury; po nocnej stronie światła miast');
    if (t < EV.SECO) return $t('Drugi stopień rozpędza Cię poziomo – orbita to ciągłe „spadanie obok Ziemi”');
    return $t('Nieważkość: spadasz razem z kapsułą, ale tak szybko w bok, że ciągle mijasz Ziemię');
  }
  function currentEvent(t) {
    const win = Math.max(t > T_ORB ? 45 : 12, 3 * S.speed);
    let ev = null;
    for (const e of EVENTS) if (t >= e.t && t - e.t < win && (!e.dusk || S.dusk)) ev = e;
    return ev;
  }

  // ---------------------------------------------------------------- dźwięk (szum filtrowany, wspólny włącznik)
  const snd = createSound();

  // ---------------------------------------------------------------- stan bieżący (przeliczany co klatkę)
  const _m4 = new THREE.Matrix4(), _m4b = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _col = new THREE.Color();
  const _w2e = new THREE.Matrix3(), _rot = new THREE.Matrix3();
  const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);
  function quatFromBasis(x, y, z, out = new THREE.Quaternion()) { _m4b.makeBasis(V3(x), V3(y), V3(z)); return out.setFromRotationMatrix(_m4b); }
  const behindClouds = (a, b) => (a - 1500) * (b - 1500) < 0;             // warstwa chmur kłębiastych jest między a i b (wysokości)
  for (const pl of plumes) pl.ro = pl.m.renderOrder; for (const g of [glow1, glow2, glowB]) g.userData.ro = g.renderOrder;
  let cur = null, curB = null;
  const dbg = { S, F, EV, rocketAt, booster, earth, world, anchor, land, clouds, sepFx, seek: t => seek(t), free: null };

  // na co patrzą kamery z zewnątrz: przy rozdzieleniu odjeżdżają tak, żeby było widać oba stopnie
  function focus(rs, h0, d0, d1) {
    const up = vadd(rs.pos, vmul(rs.N, COM2)), lo = curB ? vadd(curB.pos, vmul(curB.N, 24)) : vadd(rs.pos, vmul(rs.N, 24)), c = sepCamera(S.t, EV.SEP, Math.hypot(...vsub(up, lo)), d0, d1);
    const mid = vadd(rs.pos, vmul(rs.N, h0 + (COM2 - h0) * c.after)); return { mid: vlin(mid, 1 - 0.5 * c.both, lo, 0.5 * c.both), dist: c.dist };
  }
  function viewPose(rs) {
    const v = S.view;
    if (dbg.free) { const fw = vnorm(vsub(dbg.free.look, dbg.free.pos)), rt = vnorm(vcross(fw, [0, 1, 0])); return { pos: dbg.free.pos, q: quatFromBasis(rt, vcross(rt, fw), vmul(fw, -1)) }; }   // kamera do zdjęć kontrolnych
    if (v === 0) {                                                   // kabina: przód = nos, dół = brzuch rakiety
      const pos = vadd(vadd(rs.pos, vmul(rs.N, EYE_Y)), vmul(rs.B, AX_Y));
      return { pos, q: quatFromBasis(vcross(rs.B, rs.N), vmul(rs.B, -1), vmul(rs.N, -1)) };
    }
    if (v === 1) {                                                   // pościg: z boku (od południa, od strony Słońca), poziomy horyzont
      const side = vnorm(vcross(rs.up, rs.f));
      const { mid, dist } = focus(rs, 36, 125, 95), k = dist / 125;
      const pos = vadd(vadd(vadd(mid, vmul(side, 125 * k)), vmul(rs.f, -30 * k)), vmul(rs.up, -14 - 20 * smooth(EV.MECO - 4, EV.SEP, S.t) * k));
      let fw = vsub(mid, pos); fw = vnorm(vsub(fw, vmul(rs.up, vdot(fw, rs.up))));
      return { pos, q: quatFromBasis(vcross(fw, rs.up), rs.up, vmul(fw, -1)) };
    }
    if (v === 2 || v === 3) {                                        // widz: na wieży widokowej nad plażą (1,1 km) albo na molo w Kołobrzegu (9 km)
      const q = v === 2 ? SPECTATOR : PIER, y = v === 2 ? land.heightAt(q[0], q[2]) + q[1] + 1.7 : SEA_Y + PIER_H + 1.7 - (q[0] ** 2 + q[2] ** 2) / (2 * R_EARTH);
      const fw = vnorm([-q[0], 0, -q[2]]);
      return { pos: [q[0], y, q[2]], q: quatFromBasis(vcross(fw, [0, 1, 0]), [0, 1, 0], vmul(fw, -1)) };
    }
    const U3 = rs.up, lookAt = (pos, at, up) => { const fw = vnorm(vsub(at, pos)), rt = vnorm(vcross(fw, up)); return { pos, q: quatFromBasis(rt, vcross(rt, fw), vmul(fw, -1)) }; }, X = vcross(rs.N, rs.B), at = (n, b, x) => vadd(vadd(vadd(rs.pos, vmul(rs.N, n)), vmul(rs.B, b)), vmul(X, x));
    if (v === 4) return S.t < EV.MECO + 0.8 ? lookAt(at(9, -5.2, 3.2), at(-14, 1.5, 0), rs.N) : lookAt(at(52, -5.0, 3.0), at(30, 1.5, 0), rs.N);                 // przy silnikach
    if (v === 6) return lookAt(at(80, -7.5, 5.5), at(44, 0.8, 0), Math.abs(vdot(rs.N, U3)) > 0.9 ? vmul(rs.B, -1) : U3);                                 // znad nosa w dół: kapsuła i Ziemia
    if (v === 7) {                                                   // powolne okrążanie rakiety
      const a = S.real * 0.10, side = vnorm(vcross(rs.up, rs.f)), { mid, dist: d } = focus(rs, 34, 92, 38), pos = vadd(vadd(vadd(mid, vmul(side, d * Math.cos(a))), vmul(rs.f, d * Math.sin(a))), vmul(rs.up, d * 0.22));
      const lowest = land.heightAt(clamp(pos[0], -14000, 14000), clamp(pos[2], -14000, 14000)) + 2; if (rs.h < 5000 && pos[1] < lowest) pos[1] = lowest;
      return lookAt(pos, mid, rs.up);
    }
    // kamera na kadłubie drugiego stopnia: patrzy w tył, wzdłuż rakiety, na oddalającą się Ziemię
    return lookAt(at(63.4, -3.6, 0.9), at(20, 0.2, 0), vmul(rs.B, -1));
  }

  function setPose(obj, b) {
    obj.position.set(b.pos[0], b.pos[1], b.pos[2]);
    quatFromBasis(vcross(b.B, b.N), b.N, vmul(b.B, -1), obj.quaternion);
  }

  function update(dt) {
    S.real += dt;
    if (S.playing) {
      S.t += dt * S.speed;
      if (opt.mission && S.t > EV.SECO + 26) { S.playing = false; opt.next(); }
      if (S.t >= T_END) { S.t = T_END; S.playing = false; drawMenu(); }
    }
    const t = S.t;
    sunE = spin(sun0, t > 400 ? t - 400 * (1 - smooth(400, 900, t)) : 0); sunP = dirToPad(sunE);                     // przez godzinę lotu Słońce wyraźnie się przesuwa
    if (t > 400) sunLight.position.set(...vmul(sunP, 1000));
    const rs = rocketAt(t);
    cur = rs;
    const s = rs.s;
    const p = Math.exp(-Math.max(0, rs.h) / 8500);
    setPose(upperG, rs);
    let bs = null;
    if (t < EV.SEP) setPose(boosterG, rs);
    else {
      const b = booster.sample(t); bs = bodyAt(b.r, b.th, b.phi, t); bs.burn = b.burn;
      const c = Math.cos(sSep.phi), q = Math.sin(sSep.phi); bs.pos = vadd(bs.pos, vmul(vsub(vlin(bs.f, c, bs.up, q), bs.N), COM1));                    // obraca się wokół własnego środka masy
      setPose(boosterG, bs); boosterG.visible = bs.h > 1500 || t < EV.SEP + 100;
      if (t < EV.SEP + 21) { const f = booster.free(t); setPose(sepFx.group, bodyAt(f.r, f.th, sSep.phi, t)); }
    }
    curB = bs;
    if (t < EV.SEP) boosterG.visible = true;

    // płomienie
    const time = S.real;
    for (const pl of plumes) pl.U.uTime.value = time;
    const fade1 = 1 - smooth(EV.MECO - 0.35, EV.MECO + 0.5, t), ign1 = t < -3 ? 0 : t < 0 ? smooth(-3, -1, t) * 0.8 : 1;
    const on1 = t >= -3 && t < EV.MECO + 0.5 ? ign1 * fade1 * (0.55 + 0.45 * (s.thr || (t < 0 ? 1 : 0))) : 0;
    const vac = 1 - p;
    p1core.U.uI.value = on1 * 1.25; p1core.U.uR1.value = 3.6 + vac * 9; p1core.U.uLen.value = 44 + vac * 30; p1core.U.uDia.value = p; p1core.U.uEnd.value = 0.9 * vac; p1core.U.uSoft.value = 1.6 + 0.9 * vac; p1core.U.uCol1.value.setRGB(1, 0.19 + 0.2 * vac, 0.009 + 0.16 * vac);
    p1out.U.uI.value = on1 * (0.45 - 0.1 * vac); p1out.U.uSoft.value = 1.6 + 1.6 * vac; p1out.U.uEnd.value = vac * 1.6; p1out.U.uCol1.value.setRGB(0.74 - 0.10 * vac, 0.07 + 0.30 * vac, 0.006 + 0.30 * vac); p1out.U.uR1.value = 10 + Math.pow(vac, 1.6) * 160; p1out.U.uLen.value = 80 + vac * 260; p1out.U.uK.value = 1 - 0.6 * vac;
    const on2 = t >= EV.SES && t < EV.SECO ? smooth(EV.SES, EV.SES + 0.8, t) * (0.6 + 0.4 * s.thr) : 0;
    p2core.U.uI.value = on2 * 1.4; p2out.U.uI.value = on2 * 0.36; p2out.U.uK.value = 0.45;
    const onB = bs && bs.burn ? 1 : 0;
    pbCore.U.uI.value = onB * 1.3; pbOut.U.uI.value = onB * 0.3; pbOut.U.uK.value = 0.45;
    for (const pl of plumes) pl.m.visible = pl.U.uI.value > 0.001;

    const heat2 = t < EV.SES ? 0 : t < EV.SECO ? smooth(EV.SES, EV.SES + 5, t) : 1 - smooth(EV.SECO, EV.SECO + 25, t), heat1 = t < 0 ? 0 : t < EV.MECO ? smooth(20, 90, t) : 1 - smooth(EV.MECO, EV.MECO + 16, t);
    lampS.intensity = on2 * (1 + 2.5 * Math.exp(-Math.max(0, t - EV.SES) * 3)) * 500;
    { const x = t - EV.SES - 7, on = x < 5; model.ring.visible = on; if (on) { const q = Math.max(0, x); model.ring.position.set(0, 42.72 - 4.2 * q * q, 1.1 * q); model.ring.rotation.set(1.3 * q, 0, 0.5 * q); } model.ringM.emissive.setRGB(heat2, 0.25 * heat2, 0.04 * heat2); }
    model.bells.emissive.setRGB(0.55 * heat1, 0.10 * heat1, 0.012 * heat1); { const k = smooth(EV.SEP + 7, EV.SEP + 10, t); for (const f of model.fins) f.rotation.z = -1.45 * k; }
    model.nozzle.emissive.setRGB(0.62 * heat2, 0.11 * heat2, 0.012 * heat2);                                              // rozżarzona dysza próżniowa
    // Słońce przy rakiecie (o zmierzchu rakieta wylatuje z cienia Ziemi w światło)
    const muR = vdot(rs.upE, sunE), dip = -Math.acos(R_EARTH / (R_EARTH + Math.max(0, rs.h))), elevR = Math.asin(clamp(muR, -1, 1));
    const vis = smooth(dip - 0.004, dip + 0.006, elevR);
    const Tr = sunTransmittance(Math.max(0, rs.h), Math.max(muR, Math.sin(dip)));
    sunLight.color.setRGB(Tr[0], Tr[1], Tr[2]); sunLight.intensity = 2.6 * vis;
    const dayAmb = smooth(-0.12, 0.3, Math.sin(SKY_DAY.elev * DEG) * (S.dusk ? 0 : 1) + (S.dusk ? Math.sin(SKY_DUSK.elev * DEG) : 0));
    hemi.intensity = 0.2 + 2.5 * dayAmb * p + 0.7 * vis * (1 - p);
    hemi.color.setRGB(0.55 * p + 0.2 * (1 - p), 0.7 * p + 0.25 * (1 - p), 0.95 * p + 0.35 * (1 - p));
    // spaliny na dużej wysokości rozświetlone przez Słońce („meduza” o zmierzchu)
    sepFx.update(t, _col.setRGB(Tr[0] * vis, Tr[1] * vis, Tr[2] * vis), 0.06, on2 * Math.exp(-Math.max(0, t - EV.SES)));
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
    smoke.U.uGlowI.value = on1 * (S.dusk ? 1.0 : 0.22) * (1 - smooth(500, 4000, rs.h));

    // punkt widzenia -> przekształcenie świata
    const vp = viewPose(rs);
    _m4.compose(_v.set(vp.pos[0], vp.pos[1], vp.pos[2]), vp.q, _one).invert();
    world.matrix.copy(_m4);
    cabin.visible = S.view === 0;
    
    capsule.visible = S.view !== 0;
    for (const sc of [scrL, scrR]) { const y = S.view === 0 ? -0.1 : -0.3; sc.frame.visible = S.view === 0; if (sc.m.position.y !== y) { sc.m.position.y = y; sc.m.lookAt(anchor.localToWorld(_v.set(0, 0, 0))); } }          // z zewnątrz ekrany niżej, żeby nie zasłaniały rakiety
    // kabina stoi spokojnie: drgania obrazu w goglach męczą oczy; o pracy silników mówi dźwięk i kołysząca się maskotka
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
    // i przyzwyczaja się do tego, czy pod rakietą jest dzień, czy noc
    const expo = (SKY_DUSK.exposure + (SKY_DAY.exposure - SKY_DUSK.exposure) * smooth(-0.1, 0.22, muR)) * (1 - 0.79 * smooth(9000, 55000, eyeH));
    earth.uniforms.uExposure.value = expo;
    earth.tune(dt); routeAt(t);
    // z bliska chmury to bryły nad startowiskiem, wyżej przechodzą w prawdziwe zdjęcie chmur z satelity
    // dopóki widać dokładny teren (do 42 km), nad startowiskiem nie ma chmur z mapy – inaczej teren wycinał w nich dziury
    clouds.update(dt, eyePad, 1 - smooth(20000, 43000, eyeH)); earth.uniforms.uClearK.value = smooth(43000, 95000, eyeH);
    smoke.U.uEyeY.value = eyePad[1]; const hid = behindClouds(eyePad[1], rs.pos[1]) ? -12 : 0; for (const pl of plumes) pl.m.renderOrder = hid || pl.ro; for (const g of [glow1, glow2, glowB]) g.renderOrder = hid || g.userData.ro;
    const covered = land.update(dt, eyePad, eyeH - SEA_Y, expo);
    earth.setDepth(S.view !== 0 && !covered);
    earth.uniforms.uNoDepthNear.value = land.group.visible ? 15500 : 0;
    pad.visible = eyeH < 60000;
    padSh.m.visible = pad.visible && !S.dusk && land.group.visible; rkSh.m.visible = padSh.m.visible && rs.h < 160; if (rkSh.m.visible) { upperG.updateMatrix(); rkSh.M.copy(upperG.matrix); }
    earth.uniforms.uStars.value = 1;

    // jasne punkty płomieni: co najmniej ~1° średnicy, mocniejsze po zmroku
    const night = S.dusk ? 1.6 : 1;
    for (const [sp, on, base] of [[glow1, on1, 22], [glow2, on2, 12], [glowB, onB, 14]]) {
      sp.visible = on > 0.01;
      if (!sp.visible) continue;
      const d = sp.getWorldPosition(_v).distanceTo(eyePos);
      sp.scale.setScalar(Math.max(base, d * (S.dusk ? 0.03 : 0.010)));
      sp.material.opacity = on * (S.dusk ? Math.min(1, 0.88 + d / 20000) : 0.6);
    }
    updateToy(dt, s, t);
    S.hudT -= dt;
    if (S.hudT <= 0) { S.hudT = 0.2; drawScreens(t, rs); }
    S.menuT -= dt;
    if (S.playing && S.menuT <= 0) { S.menuT = 0.25; drawMenu(); }
    updateAudio(t, rs, on1, on2);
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
    let loud = 0, crack = 0, cut = 160;
    const p = Math.exp(-Math.max(0, rs.h) / 8500);
    if (S.view === 0) { loud = on1 * (0.25 + 0.5 * p) + on2 * 0.12; crack = on1 * 0.08 * p; cut = 120 + 60 * p; }
    else if (S.view === 2 || S.view === 3) {
      const SP = S.view === 2 ? SPECTATOR : PIER;
      // widz: dźwięk dochodzi z opóźnieniem (343 m/s) i słabnie z odległością
      const d0 = Math.hypot(rs.pos[0] - SP[0], rs.pos[1], rs.pos[2] - SP[2]);
      const te = t - d0 / 343, re = rocketAt(te), d = Math.hypot(re.pos[0] - SP[0], re.pos[1], re.pos[2] - SP[2]);
      const on = te >= -3 && te < EV.MECO ? 1 : 0, pe = Math.exp(-Math.max(0, re.h) / 8500);
      loud = on * clamp(4200 / d, 0, 1.4) * pe; crack = loud * 0.5; cut = 220;
    } else { loud = (on1 * p + on2 * 0.05) * 0.8; crack = on1 * p * 0.4; cut = 200; }
    snd.noise('huk', loud * 0.55, cut, { tau: 0.09 }); snd.noise('trzask', crack * 0.25 * (0.6 + 0.8 * Math.random()), 900, { type: 'bandpass', q: 0.6, tau: 0.025 });
    if (S.playing && S.sndT !== undefined && t > S.sndT && t - S.sndT < 1) for (const [e, f, k] of [[EV.MECO + 0.1, 70, 0.3], [EV.SEP, 190, 0.4], [EV.SEP + 0.12, 90, 0.35], [EV.SES, 60, 0.35]]) if (S.sndT < e && t >= e) snd.hit(k * (S.view === 0 ? 1 : 0.5), f, 0.5);       // stuk zatrzasków niesie się po konstrukcji
    S.sndT = t;
    if (S.view === 0) snd.motor('wentylatory', 0.005, 118); else snd.motor('wentylatory', 0, 118);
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
      const xT = Math.max(420, 60 + g.measureText(fmtT(t)).width);
      g.font = 'bold 40px system-ui, sans-serif'; g.fillStyle = ev ? '#ffd27a' : '#9fb3e0';
      g.fillText(fitText(g, ev ? ev.title : (t < 0 ? $t('Odliczanie') : t < EV.SECO ? $t('Lot na orbitę') : $t('Orbita')), W - xT - 30), xT, 92);
      const h = Math.max(0, rs.h);
      const rowsTxt = [
        [$t('Wysokość'), h < 10000 ? fmt(h, 0) + ' m' : fmt(h / 1000, 1) + ' km'],
        [$t('Prędkość'), fmt(vAir * 3.6, 0) + ' km/h'],
        [$t('Przeciążenie'), fmt(t < 0 ? 1 : s.gLoad || 0, 1) + ' g'],
        t < T_ORB ? [$t('Odległość'), fmt(Math.max(0, (s.th - wTrack * Math.max(0, t)) * R_EARTH / 1000), 0) + ' km'] : [$t('Lecisz nad'), place(t)],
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
      const x0 = 100, x1 = W - 40, y0 = 360, y1 = 60, dMax = 2100, hMax = 260;
      g.strokeStyle = '#2b3a5c'; g.lineWidth = 2; g.font = '24px system-ui, sans-serif'; g.fillStyle = '#7f8db0'; g.textAlign = 'right';
      for (const hh of [0, 100, 200]) { const y = y0 + (y1 - y0) * hh / hMax; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.fillText(hh + ' km', x0 - 8, y + 8); }
      g.textAlign = 'left';
      const pt = r => [x0 + (x1 - x0) * clamp(((r.th - wTrack * r.t) * R_EARTH / 1000) / dMax, 0, 1), y0 + (y1 - y0) * clamp((r.r - R_EARTH) / 1000 / hMax, 0, 1.05)];
      g.lineWidth = 4; g.strokeStyle = '#4a5878'; g.beginPath();
      for (let i = 0; i < rows.length; i += 8) g.lineTo(...pt(rows[i])); g.stroke();
      g.strokeStyle = '#ffb040'; g.beginPath();
      for (let i = 0; i < rows.length && rows[i].t <= t; i += 4) g.lineTo(...pt(rows[i])); g.stroke();
      if (t >= 0) { const [px, py] = pt({ ...s, t: Math.max(0, t) }); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px, py, 10, 0, 7); g.fill(); }
      g.fillStyle = '#8fa2c8'; g.fillText($t('profil lotu: wysokość / odległość od wyrzutni (2000 km)'), x0, 40);
      // paliwo i ciąg
      const bar = (y, label, f, col) => {
        g.fillStyle = '#8fa2c8'; g.font = '28px system-ui, sans-serif'; g.fillText(label, 40, y);
        g.fillStyle = '#1a2340'; roundRect(g, 330, y - 24, 520, 28, 14); g.fill();
        g.fillStyle = col; roundRect(g, 330, y - 24, Math.max(14, 520 * f), 28, 14); g.fill();
        g.fillStyle = '#ffffff'; g.fillText(fmt(f * 100, 0) + '%', 870, y);
      };
      bar(430, $t('Paliwo 1. stopnia'), t < EV.SEP ? (t < 0 ? 1 : s.fuel1) : 0, '#7fb0ff');
      bar(480, $t('Paliwo 2. stopnia'), t < 0 ? 1 : s.fuel2, '#7fb0ff');
      const thr = t < -3 ? 0 : t < 0 ? 1 : s.thr;
      bar(530, t < EV.SEP ? $t('Ciąg (9 silników)') : $t('Ciąg (1 silnik)'), thr || 0, '#ffb040');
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
    const x0 = b.x + 30, x1 = b.x + b.w - 30, yT = b.y + 70, f = toF(S.t);
    const rs = cur || rocketAt(S.t);
    g.font = 'bold 29px system-ui, sans-serif';
    g.fillText($t`${fmtT(S.t)}  ·  wysokość ${fmt(Math.max(0, rs.h) / 1000, 1)} km  ·  ${fmt(S.t <= 0 ? 0 : vAirOf(rs.s) * 3.6, 0)} km/h`, b.x + b.w / 2, b.y + 28);
    g.fillStyle = '#1a2340'; roundRect(g, x0, yT - 7, x1 - x0, 14, 7); g.fill();
    g.fillStyle = '#ffb040'; roundRect(g, x0, yT - 7, Math.max(14, (x1 - x0) * f), 14, 7); g.fill();
    g.font = '17px system-ui, sans-serif';
    let last = -1e9;
    for (const e of EVENTS) {
      if (!e.bar && !e.mark) continue;
      const x = x0 + (x1 - x0) * toF(e.t);
      g.fillStyle = '#ffe070'; g.fillRect(x - 2, yT - 15, 4, 30);
      if (e.bar && x - last > 50) { g.fillStyle = '#ffffff'; g.fillText(e.bar, x, yT + 30); last = x; }
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + (x1 - x0) * f, yT, 17, 0, Math.PI * 2); g.fill();
  }
  // pasek: pierwsze 70% to start (11 minut), reszta – okrążenie Ziemi
  const T1 = T_ORB, toF = t => (t < T1 ? 0.7 * (t - T_START) / (T1 - T_START) : 0.7 + 0.3 * (t - T1) / (T_END - T1)), toT = f => (f < 0.7 ? T_START + f / 0.7 * (T1 - T_START) : T1 + (f - 0.7) / 0.3 * (T_END - T1));
  const buttons = [
    { id: 'rkBar', draw: drawBar, drag: f => seek(toT(f)), x: 18, y: 332, w: 988, h: 112 },
    { id: 'rkPlay', label: () => (S.playing ? $t('❚❚ Pauza') : S.t >= T_END ? $t('⟲ Jeszcze raz') : $t('▶ Start')), x: 18, y: 456, w: 180, h: 116, small: true, font: 'bold 30px system-ui, sans-serif' },
    { id: 'rkRestart', label: '⟲ T−10', x: 206, y: 456, w: 118, h: 116, small: true, font: 'bold 26px system-ui, sans-serif' },
    ...SPEEDS.map((v, i) => ({ id: 'rkSpd' + i, label: SPEED_LABELS[i], x: 332 + i * 85, y: 456, w: 80, h: 116, small: true, font: 'bold 28px system-ui, sans-serif', active: () => S.speed === v })),
    ...VIEWS.map((v, i) => ({ id: 'rkView' + i, label: v, x: 18 + i * 124, y: 588, w: 119, h: 100, small: true, font: 'bold 23px system-ui, sans-serif', active: () => S.view === i })),
    { id: 'rkDusk', label: () => (S.dusk ? $t('Zmierzch') : $t('Dzień')), sub: $t('pora startu'), x: 18, y: 700, w: 190, h: 100, small: true, font: 'bold 28px system-ui, sans-serif', subFont: '20px system-ui, sans-serif' },
    { id: 'rkSound', label: () => (soundOn() ? $t('Dźwięk ✓') : $t('Dźwięk')), sub: () => (soundOn() ? $t('włączony') : $t('wyłączony')), x: 216, y: 700, w: 190, h: 100, small: true, font: 'bold 28px system-ui, sans-serif', subFont: '20px system-ui, sans-serif' },
    { id: 'rkSep', label: $t('Rozdzielenie ⏩'), sub: $t('oba stopnie z bliska'), x: 414, y: 700, w: 196, h: 100, small: true, font: 'bold 23px system-ui, sans-serif', subFont: '18px system-ui, sans-serif' },
    { id: 'rkEur', label: $t('Nad Europę ⏩'), sub: $t('koniec okrążenia'), show: () => !opt.mission, x: 618, y: 700, w: 190, h: 100, small: true, font: 'bold 24px system-ui, sans-serif', subFont: '18px system-ui, sans-serif' },
    { id: 'rkOrbit', label: opt.mission ? $t('Do statku ▶') : $t('Na orbitę ▶'), sub: () => (opt.mission ? $t('dalej na Marsa') : S.t >= EV.SECO ? $t('jesteś na orbicie') : $t('tryb „Orbita”')), x: 816, y: 700, w: 190, h: 100, small: true, font: 'bold 24px system-ui, sans-serif', subFont: '18px system-ui, sans-serif', active: () => S.t >= EV.SECO },
  ];
  function onButton(id) {
    if (id === 'rkPlay') { if (S.t >= T_END) S.t = T_START; S.playing = !S.playing; }
    else if (id === 'rkRestart') { S.t = T_START; S.playing = true; }
    else if (id.startsWith('rkSpd')) { S.speed = SPEEDS[+id.slice(5)]; S.playing = true; }
    else if (id.startsWith('rkView')) S.view = +id.slice(6);
    else if (id === 'rkDusk') { S.dusk = !S.dusk; setSky(); }
    else if (id === 'rkSound') setSound(!soundOn());
    else if (id === 'rkSep') { S.t = EV.SEP - 6; S.speed = 1; S.playing = true; S.view = 1; }
    else if (id === 'rkEur' && !opt.mission) { S.t = tEur; S.speed = 10; S.playing = true; if (S.view === 2 || S.view === 3) S.view = 6; }
    else if (id === 'rkOrbit' && opt.mission) opt.next();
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
    group, buttons, menuH: 812,
    hint: $t('A: pauza · B: widok · prawa gałka ◀ ▶ przewiń, ▲▼ tempo'),
    layout, update, onButton,
    ready: land.ready, warm: on => { earth.setDepth(on); land.warm(on); },                                   // przygotuj też drugą odmianę rysowania Ziemi (z kabiny / z zewnątrz)
    focus() { orbitControls.target.copy(eyePos).addScaledVector(horizontalForward(), 0.25); },
    status() {
      const rs = cur || rocketAt(S.t);
      return `${fmtT(S.t)}  ·  ${fmt(Math.max(0, rs.h) / 1000, 1)} km  ·  ${VIEWS[S.view]}  ·  ${SPEED_LABELS[SPEEDS.indexOf(S.speed)]}${S.playing ? '' : $t('  ·  pauza')}`;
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
      else if ('12345678'.includes(e.key) && e.key !== '') S.view = +e.key - 1;
      else if (e.key.toLowerCase() === 'n') onButton('rkDusk');
      else if (e.key.toLowerCase() === 'o') onButton('rkOrbit');
      else if (e.key.toLowerCase() === 'e') onButton('rkEur');
      else if (e.key.toLowerCase() === 'r') onButton('rkSep');
      else return;
      drawMenu();
    },
    debug: dbg,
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
