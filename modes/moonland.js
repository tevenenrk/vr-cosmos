// Tryb „Księżyc”: lądowanie na Księżycu z orbity i spacer po powierzchni w księżycowym ciążeniu.
// Plik ładowany dopiero po wybraniu trybu i w całości usuwany po wyjściu z niego.
//
// Układy współrzędnych:
//  • „Księżyc” (MF) – środek Księżyca, z = biegun północny, x = południk 0 (środek strony zwróconej do Ziemi),
//  • „miejsce lądowania” (SL) – x = wschód, y = góra, z = południe [m]; w nim leżą lądownik, teren i kamienie (grupa `world`),
//  • lądownik – y = oś silnika (dla załogi „w górę”), +z = okna i właz, x = y × z; początek między stopami.
import { $t, LOCALE } from '../lang/lang.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createRover, createDrive } from './rover.js';
import { createSound } from './sound.js';
import { computeFlight, RM, LM } from './moon-flight.js';
import { craterHeight, SKY_VERT, SKY_FRAG, GROUND_VERT, GROUND_FRAG, EARTH_VERT, EARTH_FRAG, DUST_VERT, DUST_FRAG } from './moon-shaders.js';

const DEG = Math.PI / 180;
const SITE = { lat: 12.0, lon: -69.0 };                // równina ciemnego „morza” na mapie Księżyca
const EARTH_LL = { lat: 2, lon: -90 };                 // środek strony zwróconej do Ziemi (na tej mapie)
const SUN = { elev: 12, az: 84 };                      // ranek: Słońce nisko na wschodzie – długie cienie
const VIEWS = [$t('Kabina'), $t('Pościg'), $t('Spód'), $t('Z gruntu')];
const SPEEDS = [0, 1, 2, 5, 10, 30, 100];
const SPEED_LABELS = ['Auto', '×1', '×2', '×5', '×10', '×30', '×100'];
const GRAV = [{ name: $t('Księżyc'), g: 1.62 }, { name: $t('Ziemia'), g: 9.81 }, { name: 'Mars', g: 3.71 }];
const MESH_R = 8000;                                   // promień dokładnego terenu [m]
const EYE_LM = [0, 4.75, 0.6];                         // oczy załogi w układzie lądownika
const EARTH_DIST = 384400e3, EARTH_R = 6371e3, EARTH_SHOW = 5e7;
const JUMP_V = 1.7, WALK_V = 1.5, THROW_V = 9, THROW_EL = 35 * DEG;
const T_END = 12;

const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vmul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = a => Math.hypot(a[0], a[1], a[2]);
const vnorm = a => vmul(a, 1 / vlen(a));
const vlin = (a, s, b, t) => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fmt = (v, d = 0) => v.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
function fmtT(t) {
  const s = Math.abs(t), m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `T${t < 0 ? '−' : '+'}${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
const fmtKm = m => (m < 10000 ? fmt(m, 0) + ' m' : fmt(m / 1000, m < 100000 ? 1 : 0) + ' km');
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function create(ctx) {
  const { renderer, eyePos, horizontalForward, makeCanvas, canvasTexture, roundRect, drawMenu, orbitControls } = ctx;
  const S = { t: 0, playing: true, speed: 0, view: 0, hudT: 0, menuT: 0, real: 0, stickY: 0, expo: 2, eva: false, grav: 0, turnX: 0, lod: 1 };

  // ---------------------------------------------------------------- tor lotu
  const F = computeFlight();
  const EV = F.ev, T0 = EV.start;
  S.t = T0;

  // ---------------------------------------------------------------- układy współrzędnych
  const llVec = (lat, lon) => [Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.cos(lat * DEG) * Math.sin(lon * DEG), Math.sin(lat * DEG)];
  const U = llVec(SITE.lat, SITE.lon), E = [-Math.sin(SITE.lon * DEG), Math.cos(SITE.lon * DEG), 0], N = vcross(U, E), So = vmul(N, -1);
  const siteM = vmul(U, RM);
  const toSL = P => { const d = vsub(P, siteM); return [vdot(d, E), vdot(d, U), vdot(d, So)]; };
  const dirSL = v => [vdot(v, E), vdot(v, U), vdot(v, So)];
  const slToM = p => vadd(siteM, vadd(vadd(vmul(E, p[0]), vmul(U, p[1])), vmul(So, p[2])));
  const mSL2M = new THREE.Matrix3().set(E[0], U[0], So[0], E[1], U[1], So[1], E[2], U[2], So[2]);
  const sunM = (() => { const e = SUN.elev * DEG, a = SUN.az * DEG; return vnorm(vadd(vadd(vmul(E, Math.cos(e) * Math.sin(a)), vmul(U, Math.sin(e))), vmul(N, Math.cos(e) * Math.cos(a)))); })();
  const sunSL = dirSL(sunM);
  const earthDirM = llVec(EARTH_LL.lat, EARTH_LL.lon), earthM = vmul(earthDirM, EARTH_DIST), earthSL = toSL(earthM);
  const CEN = [0, -RM, 0];                                             // środek Księżyca w układzie SL
  // punkt mapy kraterów (wschód, północ od miejsca lądowania) dla punktu w układzie Księżyca
  const latS = SITE.lat * DEG, lonS = SITE.lon * DEG, cosS = Math.cos(latS);
  function qOfM(P) {
    const r = vlen(P), lat = Math.asin(P[2] / r), lon = Math.atan2(P[1], P[0]);
    let dl = lon - lonS; dl -= 2 * Math.PI * Math.floor((dl + Math.PI) / (2 * Math.PI));
    return [RM * cosS * dl, RM * (lat - latS)];
  }
  // teren: wysokość gruntu w punkcie (x, z) układu SL – ta sama, co w siatce
  const spAt = r => Math.max(0.25, r * 0.045);
  const taper = r => 1 - smooth(MESH_R * 0.75, MESH_R * 0.97, r);
  function surfAt(x, z) {                                              // punkt kuli (bez kraterów) i pion
    const r = Math.hypot(x, z), al = r / RM, c = r > 1e-9 ? 1 / r : 0;
    const n = [Math.sin(al) * x * c, Math.cos(al), Math.sin(al) * z * c];
    return { r, n, p: vadd(CEN, vmul(n, RM)) };
  }
  function groundY(x, z) {
    const s = surfAt(x, z), q = qOfM(slToM(s.p));
    return s.p[1] + craterHeight(q[0], q[1], spAt(s.r)) * taper(s.r) * s.n[1];
  }

  // ---------------------------------------------------------------- zdarzenia
  const shipM2 = t => { const s = F.state2(t); return slToM([-s.x, s.y - RM, 0]); };
  const visible = (P, dir) => { const r = vlen(P); return vdot(P, dir) / r > -Math.sqrt(1 - (RM / r) ** 2); };
  let tSun = EV.doi1, tEarth = EV.pdi - 600;
  { let ps = null, pe = null;
    for (let t = T0; t < EV.pdi; t += 2) {
      const P = shipM2(t), s = visible(P, sunM), e = visible(P, earthDirM);
      if (ps === false && s) tSun = t; if (pe === false && e) tEarth = t;
      ps = s; pe = e;
    } }
  const EVENTS = [
    { t: T0, title: $t('Orbita 100 km'), text: $t('Lądownik odłączył się od statku macierzystego. Lecimy 1630 m/s nad nocną stroną Księżyca, której nie widać z Ziemi. Czarna plama bez gwiazd w dole to właśnie Księżyc.') },
    { t: EV.doi0, title: $t('Hamowanie DOI'), bar: 'DOI', text: $t`Krótkie odpalenie silnika na ok. 15% ciągu zmniejsza prędkość o ${fmt(F.dvDOI, 0)} m/s. Po drugiej stronie Księżyca orbita obniży się ze 100 do 15 km.` },
    { t: EV.doi1 + 10, title: $t('Lot swobodny'), text: $t('Pół okrążenia bez napędu – prawie godzina. Silnik jest z przodu, gotowy do hamowania. Gdy wzejdzie Słońce, lądownik obróci się oknami w dół.') },
    { t: tSun, title: $t('Wschód Słońca'), bar: $t('Słońce'), text: $t('Bez atmosfery Słońce wyskakuje zza horyzontu nagle, bez zorzy. Cienie są czarne jak smoła – nie ma powietrza, które rozprasza światło.') },
    { t: tEarth, title: $t('Wschód Ziemi'), bar: $t('Ziemia'), text: $t('Ziemia wyłania się zza horyzontu. Z powierzchni Księżyca prawie nie zmienia miejsca na niebie, bo Księżyc jest zawsze zwrócony do niej tą samą stroną.') },
    { t: EV.pdi, title: $t('PDI – początek schodzenia'), bar: 'PDI', text: $t('Silnik zejścia prawie na pełnym ciągu – trzeba wytracić 1690 m/s. Do celu 490 km. Lądownik leci bokiem, oknami w dół: grunt pędzi pod nami.') },
    { t: EV.yaw, title: $t('Obrót oknami do góry'), text: $t('Lądownik obraca się wokół osi silnika: radar musi widzieć grunt, a załoga widzi teraz czarne niebo i Ziemię.') },
    { t: EV.hg, title: $t('Brama wysoka – ok. 2 km'), bar: $t('Brama'), text: $t('Lądownik podnosi się prawie do pionu. Przez okna widać przed nami miejsce lądowania. Silnik dławiony do ok. 50% ciągu.') },
    { t: EV.lg, title: $t('Brama niska – 120 m'), text: $t('Ostatnie poprawki: omijamy kratery i kamienie. Spójrz w dół – cień lądownika biegnie po gruncie.') },
    { t: EV.vert, title: $t('Pionowo w dół, 1 m/s'), text: $t('Strumień silnika zdmuchuje pył. W próżni pył leci płasko i bardzo daleko – nie ma powietrza, które by go zatrzymało.') },
    { t: EV.contact, title: $t('Kontakt!'), bar: $t('Kontakt'), text: $t('Czujniki pod stopami dotknęły gruntu – silnik wyłączony. Ostatnie 1,7 m lądownik spada sam, powoli, bo ciążenie jest 6 razy słabsze niż na Ziemi.') },
    { t: 0.6, title: $t('Wylądowaliśmy'), text: $t('Pył opadł natychmiast – w próżni nie ma chmury kurzu. Kliknij „Wyjdź”, żeby stanąć na Księżycu.') },
  ];
  function currentEvent(t) { let e = null; for (const x of EVENTS) if (t >= x.t) e = x; return e; }
  const AUTO = [[T0, 1], [T0 + 14, 20], [EV.doi0 - 14, 2], [EV.doi1 + 8, 40], [tSun - 45, 5], [tSun + 25, 60], [tEarth - 90, 10], [tEarth + 50, 60],
    [EV.pdi - 60, 5], [EV.pdi + 15, 10], [EV.yaw - 10, 5], [EV.yaw + 25, 10], [EV.hg - 25, 3], [EV.lg - 15, 2], [EV.vert - 10, 1]];
  const autoSpeed = t => { let v = 1; for (const [t0, s] of AUTO) if (t >= t0) v = s; return v; };
  const curSpeed = () => S.speed || autoSpeed(S.t);
  const KN = []; { let acc = 0; for (let i = 0; i < AUTO.length; i++) { const t0 = AUTO[i][0], t1 = i + 1 < AUTO.length ? AUTO[i + 1][0] : T_END; KN.push([t0, acc]); acc += (t1 - t0) / AUTO[i][1]; } KN.push([T_END, acc]); }
  const KTOT = KN[KN.length - 1][1];
  function toF(t) { for (let i = 0; i < KN.length - 1; i++) if (t <= KN[i + 1][0]) return (KN[i][1] + (KN[i + 1][1] - KN[i][1]) * (t - KN[i][0]) / (KN[i + 1][0] - KN[i][0])) / KTOT; return 1; }
  function fromF(f) { const a = clamp(f, 0, 1) * KTOT; for (let i = 0; i < KN.length - 1; i++) if (a <= KN[i + 1][1]) return KN[i][0] + (KN[i + 1][0] - KN[i][0]) * (a - KN[i][1]) / (KN[i + 1][1] - KN[i][1]); return T_END; }

  // ---------------------------------------------------------------- stan lądownika
  function shipAt(t) {
    const s2 = F.state2(Math.min(t, 0));
    const pos = [-s2.x, s2.y - RM, 0], vel = [-s2.vx, s2.vy, 0];
    const rr = Math.hypot(pos[0], pos[1] + RM), ur = [pos[0] / rr, (pos[1] + RM) / rr, 0];
    const h = rr - RM;
    const Y = [-Math.sin(s2.pa), Math.cos(s2.pa), 0];                  // oś silnika
    const fUp = [-Y[1], Y[0], 0];                                       // okna „do nieba” / do przodu
    // do wschodu Słońca okna patrzą w bok (gwiazdy nad czarnym Księżycem), potem w dół na grunt, po PDI – w niebo
    const al = t < EV.yaw ? Math.PI * (0.47 + 0.53 * smooth(tSun + 60, tSun + 420, t)) : Math.PI * (1 - smooth(EV.yaw, EV.yaw + 22, t));
    const side = vcross(Y, fUp);
    const Z = vlin(fUp, Math.cos(al), side, Math.sin(al));
    const X = vcross(Y, Z);
    const v = vlen(vel);
    const vr = vdot(vel, ur);
    const thrF = s2.thr / LM.Tmax;
    const fuel = clamp((s2.m - LM.dry) / (LM.m0 + 70 - LM.dry), 0, 1);
    return { pos, vel, ur, h, X, Y, Z, v, vr, vh: Math.sqrt(Math.max(0, v * v - vr * vr)), thrF, fuel, m: s2.m, ph: s2.ph, x2: s2.x, y2: s2.y };
  }
  const local = (s, p) => vadd(vadd(vadd(s.pos, vmul(s.X, p[0])), vmul(s.Y, p[1])), vmul(s.Z, p[2]));

  // ---------------------------------------------------------------- scena
  const group = new THREE.Group(); group.name = 'mode19';
  const anchor = new THREE.Group(); group.add(anchor);
  const world = new THREE.Group(); world.matrixAutoUpdate = false; anchor.add(world);
  const disposables = [];
  const keep = x => { disposables.push(x); return x; };
  const loader = new THREE.TextureLoader();
  const blank = keep(new THREE.DataTexture(new Uint8Array([110, 110, 110, 255]), 1, 1)); blank.needsUpdate = true;
  const blankK = keep(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)); blankK.needsUpdate = true;
  let disposed = false;
  const loadTex = (file, set) => loader.load(file, tex => {
    if (disposed) { tex.dispose(); return; }
    tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    keep(tex); set(tex);
  }, undefined, () => console.info('[księżyc] brak pliku ' + file));

  const uPix = { value: 1.1e-3 }, uExpo = { value: 2 }, uSunU = { value: new THREE.Vector3(...sunM) };
  const uSiteLL = { value: new THREE.Vector3(latS, lonS, cosS) };
  const uMoonTex = { value: blank };
  loadTex('textures/2k_moon.jpg', t => { uMoonTex.value = t; });

  // kula Księżyca + niebo
  const skyU = { uSun: uSunU, uExpo, uPix, uMoonTex, uSiteLL, uS2M: { value: new THREE.Matrix3() }, uUp: { value: new THREE.Vector3(0, 0, 1) }, uH: { value: 0 },
    uSiteM: { value: new THREE.Vector3(...U) }, uMeshR: { value: MESH_R - 6 }, uStars: { value: 1 }, uSunVis: { value: 1 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50000, 48, 24), new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide }));
  sky.frustumCulled = false; sky.renderOrder = -100; group.add(sky);

  // teren wokół miejsca lądowania: siatka promienista (gęsta przy lądowniku)
  const groundU = { uSun: uSunU, uExpo, uPix, uMoonTex, uSiteLL, uS2M: skyU.uS2M, uSL2M: { value: mSL2M.clone() },
    uE: { value: new THREE.Vector3(...E) }, uN: { value: new THREE.Vector3(...N) }, uSunSL: { value: new THREE.Vector3(...sunSL) },
    uLMInv: { value: new THREE.Matrix4() }, uLMOn: { value: 1 }, uRvInv: { value: new THREE.Matrix4() }, uBaInv: { value: new THREE.Matrix4() }, uRvBa: { value: new THREE.Vector2(1, 0) }, uMe: { value: new THREE.Vector4() } };
  const ground = (() => {
    const NS = 160, rings = [0];
    for (let r = 0.6; r < MESH_R; r *= 1.045) rings.push(r);
    rings.push(MESH_R);
    const nv = 1 + (rings.length - 1) * NS;
    const pos = new Float32Array(nv * 3), aq = new Float32Array(nv * 2);
    const put = (i, x, z) => {
      const s = surfAt(x, z), q = qOfM(slToM(s.p));
      const h = craterHeight(q[0], q[1], spAt(s.r)) * taper(s.r);
      pos[i * 3] = s.p[0] + s.n[0] * h; pos[i * 3 + 1] = s.p[1] + s.n[1] * h; pos[i * 3 + 2] = s.p[2] + s.n[2] * h;
      aq[i * 2] = q[0]; aq[i * 2 + 1] = q[1];
    };
    put(0, 0, 0);
    for (let k = 1; k < rings.length; k++) for (let j = 0; j < NS; j++) {
      const th = (j + 0.5 * (k % 2)) / NS * Math.PI * 2;
      put(1 + (k - 1) * NS + j, rings[k] * Math.cos(th), rings[k] * Math.sin(th));
    }
    const idx = [];
    for (let j = 0; j < NS; j++) idx.push(0, 1 + (j + 1) % NS, 1 + j);
    for (let k = 1; k < rings.length - 1; k++) {
      const a = 1 + (k - 1) * NS, b = 1 + k * NS, odd = k % 2;
      for (let j = 0; j < NS; j++) {
        const j1 = (j + 1) % NS;
        if (odd) idx.push(a + j, a + j1, b + j1, a + j, b + j1, b + j);
        else idx.push(a + j, a + j1, b + j, a + j1, b + j1, b + j);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aQ', new THREE.BufferAttribute(aq, 2));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: groundU, vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG }));
    m.frustumCulled = false;
    return m;
  })();
  world.add(ground);

  // światło: Słońce (lądownik, kamienie) i słaba poświata odbita od gruntu
  const sunLight = new THREE.DirectionalLight(0xffffff, 40);
  sunLight.position.set(...vmul(sunSL, 1000)); world.add(sunLight); world.add(sunLight.target);
  const hemi = new THREE.HemisphereLight(0x000000, 0x8a857c, 0.5); world.add(hemi);

  // kamienie i ich cienie (płaskie plamy na gruncie – Słońce nisko, więc cienie długie)
  const rockShape = detail => keep((() => {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, rnd = mulberry32(11);
    const bumps = Array.from({ length: 7 }, () => [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1].map(v => v)).map(vnorm);
    for (let i = 0; i < p.count; i++) {
      const v = vnorm([p.getX(i), p.getY(i), p.getZ(i)]);
      let k = 1; bumps.forEach((b, j) => { k += (j % 2 ? -0.12 : 0.14) * Math.max(0, vdot(v, b)) ** 3; });
      k *= 1 + 0.06 * Math.sin(v[0] * 9 + v[1] * 5) * Math.sin(v[2] * 7);
      p.setXYZ(i, v[0] * k, v[1] * k, v[2] * k);
    }
    g.computeVertexNormals();
    return g;
  })());
  const rockGeo = rockShape(2);
  // materiały „zwykłe” (oświetlane przez three.js) dostają tę samą krzywą naświetlenia co grunt
  const toned = m => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = 1.0 - exp(-max(gl_FragColor.rgb, 0.0));'); }; m.customProgramCacheKey = () => 'moonTone'; return m; };
  const rockMat = toned(new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(0.12, 0.115, 0.108) }));
  const shadowTex = keep((() => {
    const [cv, g] = makeCanvas(64, 128);
    g.fillStyle = '#000'; g.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + 0.16 * i})`; g.beginPath(); g.ellipse(32, 62, 30 - i * 1.6, 61 - i * 2.2, 0, 0, Math.PI * 2); g.fill(); }
    return canvasTexture(cv);
  })());
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: shadowTex, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  // miejsce pod bazę: najrówniejszy kawałek gruntu 110–230 m na zachód od lądownika (tam patrzą okna po lądowaniu)
  const BASE = (() => {
    let best = null;
    for (let x = -230; x <= -110; x += 10) for (let z = -90; z <= 90; z += 15) {
      const yaw = Math.atan2(-x, -z), c = Math.cos(yaw), sn = Math.sin(yaw); let lo = 1e9, hi = -1e9;          // front (+z modelu) w stronę lądownika
      for (let u = -24; u <= 24; u += 8) for (let v = -12; v <= 12; v += 8) { const h = groundY(x + c * u + sn * v, z - sn * u + c * v); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (!best || hi - lo < best.d) best = { x, z, yaw, d: hi - lo, lo, hi };
    }
    return best;
  })();
  const inBase = (x, z, pad = 0) => { const dx = x - BASE.x, dz = z - BASE.z, c = Math.cos(BASE.yaw), sn = Math.sin(BASE.yaw), u = c * dx - sn * dz, v = sn * dx + c * dz; return Math.abs(u) < 25.5 + pad && v > -13.2 - pad && v < 13.2 + pad ? [u, v] : null; };
  const pushOut = (o, pad) => { const q = inBase(o.x, o.z, pad); if (!q) return false; let [u, v] = q; const du = 25.5 + pad - Math.abs(u), dv = 13.2 + pad - Math.abs(v); if (du < dv) u = Math.sign(u) * (25.5 + pad); else v = Math.sign(v) * (13.2 + pad); const c = Math.cos(BASE.yaw), sn = Math.sin(BASE.yaw); o.x = BASE.x + c * u + sn * v; o.z = BASE.z - sn * u + c * v; return true; };
  const ROVER0 = [-11, 8];                                           // tu czeka łazik
  const rocks = [];
  {
    const rnd = mulberry32(5);
    for (let i = 0; i < 1600; i++) {
      const r = 3 + 420 * Math.pow(rnd(), 1.35), th = rnd() * Math.PI * 2;
      let sz = 0.035 + 0.3 * Math.pow(rnd(), 5);
      if (rnd() < 0.012) sz = 0.6 + 1.1 * rnd();
      if (r < 16) sz = Math.min(sz, 0.08 + 0.1 * rnd());
      const x = r * Math.cos(th), z = r * Math.sin(th);
      if (inBase(x, z, 3) || Math.hypot(x - ROVER0[0], z - ROVER0[1]) < 3.5) continue;
      rocks.push({ x, z, sz, sx: 0.8 + 0.5 * rnd(), sy: 0.45 + 0.4 * rnd(), sz2: 0.8 + 0.5 * rnd(), rot: [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3] });
    }
  }
  // kamienie w trzech dokładnościach: blisko lądowiska i duże – dokładne, daleko – proste bryły (nie widać różnicy)
  const rockLod = k => { const a = k.sz / Math.max(3, Math.hypot(k.x, k.z) - 25); return a > 0.012 ? 0 : a > 0.0022 ? 1 : 2; };
  const rockShadow = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5)), shadowMat, rocks.length);
  {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    const sh = Math.hypot(sunSL[0], sunSL[2]), tanE = sunSL[1] / sh, yawS = Math.atan2(-sunSL[0] / sh, -sunSL[2] / sh);
    const sets = [[], [], []];
    rocks.forEach((k, i) => {
      const gy = groundY(k.x, k.z), hgt = k.sz * k.sy;
      p.set(k.x, gy + hgt * 0.35, k.z); sc.set(k.sz * k.sx, hgt, k.sz * k.sz2);
      sets[rockLod(k)].push(m.compose(p, q.setFromEuler(e.set(...k.rot)), sc).clone());
      p.set(k.x, gy + 0.012, k.z); sc.set(k.sz * 1.7, 1, hgt * 1.35 / tanE + k.sz);
      rockShadow.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawS), sc));
    });
    sets.forEach((ms, l) => {
      if (!ms.length) return;
      const im = new THREE.InstancedMesh(l ? rockShape(2 - l) : rockGeo, rockMat, ms.length);
      ms.forEach((x, i) => im.setMatrixAt(i, x)); im.frustumCulled = false; world.add(im);
    });
  }
  rockShadow.frustumCulled = false;
  world.add(rockShadow);

  // ---------------------------------------------------------------- lądownik
  const lmG = new THREE.Group(); world.add(lmG);
  const foilTex = keep((() => {
    const [cv, g] = makeCanvas(256, 256), rnd = mulberry32(3);
    g.fillStyle = '#c9a046'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 8 + rnd() * 26, b = rnd();
      g.fillStyle = `rgb(${190 + 60 * b | 0},${140 + 70 * b | 0},${50 + 50 * b | 0})`;
      g.beginPath();
      for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28 + rnd() * 0.8, rr = r * (0.6 + 0.6 * rnd()); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      g.fill();
    }
    g.strokeStyle = 'rgba(90,60,20,0.35)'; g.lineWidth = 1.2;
    for (let i = 0; i < 90; i++) { g.beginPath(); g.moveTo(rnd() * 256, rnd() * 256); g.lineTo(rnd() * 256, rnd() * 256); g.stroke(); }
    const t = canvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1);
    return t;
  })());
  const foil = toned(new THREE.MeshPhongMaterial({ map: foilTex, specular: 0x9a7a30, shininess: 28 }));
  const kapton = toned(new THREE.MeshPhongMaterial({ color: 0x1c1c1f, specular: 0x555555, shininess: 30 }));
  const silver = toned(new THREE.MeshPhongMaterial({ color: 0xb8bcc2, specular: 0x777777, shininess: 45 }));
  const greyM = toned(new THREE.MeshLambertMaterial({ color: 0x80838a }));
  const darkM = toned(new THREE.MeshLambertMaterial({ color: 0x2e2f33 }));
  const winM = new THREE.MeshBasicMaterial({ color: 0x08090c, side: THREE.DoubleSide });
  const bellM = toned(new THREE.MeshPhongMaterial({ color: 0x4a4744, specular: 0x333333, shininess: 20, side: THREE.DoubleSide }));
  const add = (geo, mat, x, y, z, parent = lmG) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const strut = (a, b, r, mat) => {
    const d = vsub(b, a), L = vlen(d), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), mat);
    m.position.set(...vlin(a, 0.5, b, 0.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...vmul(d, 1 / L))); lmG.add(m); return m;
  };
  { // stopień zejścia
    const ds = add(new THREE.CylinderGeometry(2.25, 2.25, 1.7, 8), foil, 0, 2.2, 0); ds.rotation.y = Math.PI / 8;
    const bot = add(new THREE.CylinderGeometry(2.2, 2.25, 0.1, 8), kapton, 0, 1.33, 0); bot.rotation.y = Math.PI / 8;
    add(new THREE.CylinderGeometry(0.34, 0.8, 1.25, 24, 1, true), bellM, 0, 1.38, 0);
    for (let i = 0; i < 4; i++) {
      const an = i * Math.PI / 2, dir = [Math.sin(an), 0, Math.cos(an)], sd = [dir[2], 0, -dir[0]];
      const at = (r, y, s = 0) => [dir[0] * r + sd[0] * s, y, dir[2] * r + sd[2] * s];
      strut(at(2.05, 2.6), at(4.25, 0.35), 0.1, silver);
      strut(at(2.1, 1.45, 1.0), at(3.4, 1.15), 0.06, silver);
      strut(at(2.1, 1.45, -1.0), at(3.4, 1.15), 0.06, silver);
      add(new THREE.CylinderGeometry(0.46, 0.3, 0.22, 18), silver, ...at(4.25, 0.11));
    }
    // drabinka i podest przy włazie (przednia noga)
    for (const sx of [-0.22, 0.22]) strut([sx, 2.75, 2.15], [sx, 0.45, 4.05], 0.025, silver);
    for (let k = 1; k < 9; k++) { const f = k / 9; const y = 2.75 + (0.45 - 2.75) * f, z = 2.15 + (4.05 - 2.15) * f; const rung = add(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6), silver, 0, y, z); rung.rotation.z = Math.PI / 2; }
    add(new THREE.BoxGeometry(1.05, 0.05, 0.7), silver, 0, 3.05, 2.4);
  }
  { // stopień wznoszenia
    const cab = add(new THREE.CylinderGeometry(1.2, 1.2, 2.3, 24), silver, 0, 4.35, 0.15); cab.rotation.z = Math.PI / 2;
    add(new THREE.BoxGeometry(2.0, 1.75, 0.55), greyM, 0, 4.3, 1.05);
    const win = new THREE.Shape([new THREE.Vector2(-0.42, 0.3), new THREE.Vector2(0.38, 0.3), new THREE.Vector2(0.38, -0.32)]);
    for (const sx of [-1, 1]) { const w = add(new THREE.ShapeGeometry(win), winM, sx * 0.5, 4.75, 1.33); w.scale.x = -sx; }
    add(new THREE.BoxGeometry(0.8, 0.85, 0.03), darkM, 0, 3.75, 1.335);
    add(new THREE.BoxGeometry(2.5, 1.9, 1.5), kapton, 0, 4.45, -1.2);
    add(new THREE.BoxGeometry(2.3, 0.5, 1.2), silver, 0, 3.3, -1.1);
    for (const sx of [-1, 1]) { const tk = add(new THREE.CylinderGeometry(0.62, 0.62, 0.45, 18), silver, sx * 1.42, 3.75, -0.25); tk.rotation.z = Math.PI / 2; }
    add(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 18), silver, 0, 5.75, 0.15);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const q = add(new THREE.BoxGeometry(0.22, 0.22, 0.22), darkM, sx * 1.55, 4.95, sz * 1.25 - 0.1);
      for (const d of [[0, 1, 0], [0, -1, 0], [sx, 0, 0], [0, 0, sz]]) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 8, 1, true), bellM);
        c.position.set(d[0] * 0.18, d[1] * 0.18, d[2] * 0.18); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(...d)); q.add(c);
      }
    }
    strut([-0.7, 5.4, -1.0], [-0.95, 6.1, -1.0], 0.03, silver);
    const dish = add(new THREE.SphereGeometry(0.45, 16, 8, 0, Math.PI * 2, 0, 0.75), silver, -0.95, 6.35, -1.0); dish.rotation.x = Math.PI * 0.9;
    const dish2 = add(new THREE.SphereGeometry(0.3, 14, 6, 0, Math.PI * 2, 0, 0.8), silver, 0.65, 5.9, 0.95); dish2.rotation.x = -Math.PI * 0.6;
  }
  // czujniki kontaktu (pod trzema stopami – przy drabince ich nie ma) i strumień silnika
  const probes = [1, 2, 3].map(i => {
    const an = i * Math.PI / 2, pv = new THREE.Group();
    pv.position.set(Math.sin(an) * 4.25, 0.02, Math.cos(an) * 4.25); pv.rotation.y = an;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, LM.probe, 5), silver); rod.position.y = -LM.probe / 2; pv.add(rod);
    pv.rotation.order = 'YXZ'; lmG.add(pv); return pv;
  });
  const plume = add(new THREE.CylinderGeometry(0.78, 5, 16, 24, 1, true).translate(0, -8, 0), new THREE.MeshBasicMaterial({ color: 0xffd2a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, 0.76, 0);
  const glowTex = keep((() => { const [cv, g] = makeCanvas(64, 64); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,220,170,0.5)'); gr.addColorStop(1, 'rgba(255,200,150,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return canvasTexture(cv); })());
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe0b0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  glow.position.set(0, 0.7, 0); glow.scale.setScalar(2.2); lmG.add(glow);

  // pył spod silnika
  const dustU = { uI: { value: 0 }, uTime: { value: 0 }, uR0: { value: 60 }, uCol: { value: new THREE.Vector3(0.62, 0.6, 0.56) } };
  const dust = (() => {
    const g = new THREE.RingGeometry(1, 75, 128, 6).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, 0.012 * Math.hypot(p.getX(i), p.getZ(i)));
    return new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: dustU, vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, transparent: true, depthWrite: false }));
  })();
  dust.renderOrder = 5; world.add(dust);

  // Ziemia na niebie
  const earthU = { uDay: { value: blank }, uAux: { value: blankK }, uSunE: { value: new THREE.Vector3() }, uSunW: { value: new THREE.Vector3() }, uExpo: { value: 0.45 } };
  loadTex('textures/earth/earth_day_4k.jpg', t => { earthU.uDay.value = t; });
  loadTex('textures/earth/earth_aux_4k.jpg', t => { earthU.uAux.value = t; });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({ uniforms: earthU, vertexShader: EARTH_VERT, fragmentShader: EARTH_FRAG }));
  earth.scale.setScalar(EARTH_R * EARTH_SHOW / EARTH_DIST); earth.frustumCulled = false; world.add(earth);
  {
    // obrót Ziemi: do Księżyca zwrócona Afryka i Europa, oś nachylona ~20°
    const a = vmul(earthDirM, -1), c0 = vnorm(vsub([0, 0, 1], vmul(a, a[2]))), c = vlin(c0, Math.cos(20 * DEG), vcross(a, c0), Math.sin(20 * DEG)), b = vcross(c, a), lam = 15 * DEG;
    const a2 = [Math.cos(lam), Math.sin(lam), 0], c2 = [0, 0, 1], b2 = vcross(c2, a2);
    const toM = v => vadd(vadd(vmul(a, vdot(v, a2)), vmul(b, vdot(v, b2))), vmul(c, vdot(v, c2)));        // układ ziemski -> Księżyca
    const cols = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(e => dirSL(toM(e)));
    earth.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...cols[0]), new THREE.Vector3(...cols[1]), new THREE.Vector3(...cols[2])));
    const sE = [vdot(sunM, a) * a2[0] + vdot(sunM, b) * b2[0] + vdot(sunM, c) * c2[0], vdot(sunM, a) * a2[1] + vdot(sunM, b) * b2[1] + vdot(sunM, c) * c2[1], vdot(sunM, a) * a2[2] + vdot(sunM, b) * b2[2] + vdot(sunM, c) * c2[2]];
    earthU.uSunE.value.set(...sE).normalize();
  }

  // ---------------------------------------------------------------- kabina (wnętrze stopnia wznoszenia)
  const CAB_X = 0.46;                                                        // stoisz na miejscu dowódcy: lewe okno jest na wprost
  const cabin = new THREE.Group(); anchor.add(cabin);
  const basic = o => new THREE.MeshBasicMaterial(o);
  // blacha z nitami, przetłoczeniami i miękkim cieniem w rogach (bez tego ściany wyglądają jak szary papier)
  const wallTex = (seed, W, H, c0) => keep((() => {
    const [cv, g] = makeCanvas(W, H), rnd = mulberry32(seed);
    g.fillStyle = c0; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${0.012 + rnd() * 0.02})`; g.fillRect(rnd() * W, rnd() * H, 10 + rnd() * 90, 1 + rnd() * 2); }
    const step = W / 5;
    for (let x = 0; x <= W; x += step) { g.fillStyle = 'rgba(0,0,0,.30)'; g.fillRect(x - 1.5, 0, 3, H); g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(x + 1.5, 0, 2, H); for (let y = 10; y < H; y += 22) for (const o of [-9, 9]) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(x + o, y + 1, 2.4, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.arc(x + o, y, 1.7, 0, 7); g.fill(); } }
    for (const y of [H * 0.33, H * 0.7]) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, y, W, 3); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, y + 3, W, 2); }
    const q = g.createRadialGradient(W / 2, H / 2, W * 0.18, W / 2, H / 2, W * 0.72); q.addColorStop(0, 'rgba(255,250,235,.10)'); q.addColorStop(1, 'rgba(0,0,0,.42)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    return canvasTexture(cv);
  })());
  const wallM = basic({ map: wallTex(3, 1024, 664, '#7b8087') }), wallM2 = basic({ map: wallTex(5, 1024, 768, '#666b72') }), frameM = basic({ color: 0x17191c }), floorM = basic({ color: 0x3a3d42 });
  const WINL = [[-1.12, 0.55], [-0.12, 0.55], [-0.12, -0.8], [-0.45, -0.8]];
  const shapeUV = sh => {                                                  // obrazek rozciągnięty na cały kształt
    const g = new THREE.ShapeGeometry(sh), p = g.attributes.position, u = g.attributes.uv; g.computeBoundingBox(); const b = g.boundingBox;
    for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
    return g;
  };
  const poly = (pts, s = 1) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * s, y)));
  const mirror = pts => pts.map(([x, y]) => [-x, y]).reverse();
  const shrink = (pts, k) => { const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length; return pts.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]); };
  {
    const front = new THREE.Shape([new THREE.Vector2(-1.25, -0.9), new THREE.Vector2(1.25, -0.9), new THREE.Vector2(1.25, 0.72), new THREE.Vector2(-1.25, 0.72)]);
    front.holes.push(new THREE.Path(shrink(WINL, 1.08).map(([x, y]) => new THREE.Vector2(x, y))), new THREE.Path(shrink(mirror(WINL), 1.08).map(([x, y]) => new THREE.Vector2(x, y))));
    const fm = new THREE.Mesh(shapeUV(front), wallM); fm.position.z = -0.62; cabin.add(fm);
    for (const pts of [WINL, mirror(WINL)]) {                               // ramy okien
      const fr = poly(shrink(pts, 1.08)); fr.holes.push(new THREE.Path(pts.map(([x, y]) => new THREE.Vector2(x, y))));
      const m = new THREE.Mesh(new THREE.ShapeGeometry(fr), frameM); m.position.z = -0.615; cabin.add(m);
    }
    const plane = (w, h, mat, x, y, z, rx = 0, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); cabin.add(m); return m; };
    plane(1.6, 2.4, wallM2, -1.25, -0.48, 0.18, 0, Math.PI / 2);
    plane(1.6, 2.4, wallM2, 1.25, -0.48, 0.18, 0, -Math.PI / 2);
    plane(2.5, 2.4, wallM, 0, -0.48, 0.98, 0, Math.PI);
    plane(2.5, 1.6, floorM, 0, -1.65, 0.18, -Math.PI / 2);
    const ceil = new THREE.Shape([new THREE.Vector2(-1.25, -0.62), new THREE.Vector2(1.25, -0.62), new THREE.Vector2(1.25, 0.98), new THREE.Vector2(-1.25, 0.98)]);
    ceil.holes.push(new THREE.Path([new THREE.Vector2(-0.78, -0.42), new THREE.Vector2(-0.38, -0.42), new THREE.Vector2(-0.38, -0.05), new THREE.Vector2(-0.78, -0.05)]));
    const cm = new THREE.Mesh(shapeUV(ceil), wallM2); cm.rotation.x = Math.PI / 2; cm.position.y = 0.72; cabin.add(cm);
    // pulpit pod oknami (pochylony) z przełącznikami
    const panelTex = keep((() => {
      const [cv, g] = makeCanvas(1024, 256), rnd = mulberry32(9);
      g.fillStyle = '#4a4f56'; g.fillRect(0, 0, 1024, 256);
      for (let i = 0; i < 9; i++) { g.fillStyle = '#3c4047'; g.fillRect(8 + i * 113, 10, 104, 236); }
      for (let i = 0; i < 9; i++) for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        if (rnd() < 0.25) continue;
        const x = 22 + i * 113 + c * 24, y = 40 + r * 55;
        g.fillStyle = '#c8cdd4'; g.fillRect(x, y - 14, 4, 14); g.fillStyle = '#1a1c20'; g.beginPath(); g.arc(x + 2, y, 6, 0, 7); g.fill();
        g.fillStyle = '#9aa2ad'; g.font = '9px sans-serif'; g.fillText('●', x - 2, y + 18);
      }
      return canvasTexture(cv);
    })());
    const pm = basic({ map: panelTex });
    plane(2.5, 0.42, pm, 0, -1.06, -0.5, -0.95);
    plane(2.5, 0.45, wallM2, 0, -1.43, -0.38);
    for (const sx of [-1, 1]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8), frameM); h.rotation.x = Math.PI / 2; h.position.set(sx * 0.95, -0.55, -0.2); cabin.add(h); }
  }
  // między oknami: kula położenia (jak w Apollo: jasna połowa = niebo, ciemna = grunt) i niebieska lampka „LUNAR CONTACT”
  const ballTex = keep((() => {
    const [cv, g] = makeCanvas(512, 256);
    g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#15171b'; g.fillRect(0, 128, 512, 128);
    for (let k = 1; k < 6; k++) for (const [y, c] of [[128 - k * 21.3, '#33363c'], [128 + k * 21.3, '#cfd3d8']]) { g.fillStyle = c; g.fillRect(0, y - 0.8, 512, 1.6); }
    for (let k = 0; k < 12; k++) { g.fillStyle = '#33363c'; g.fillRect(k * 42.67 - 0.8, 0, 1.6, 128); g.fillStyle = '#cfd3d8'; g.fillRect(k * 42.67 - 0.8, 128, 1.6, 128); }
    g.fillStyle = '#d2452c'; g.fillRect(0, 125, 512, 6); g.fillRect(0, 0, 512, 12); g.fillRect(0, 244, 512, 12);
    return canvasTexture(cv);
  })());
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 40, 24), basic({ map: ballTex }));
  const ballBox = new THREE.Group(); ballBox.position.set(0, -0.2, -0.6); ballBox.scale.z = -1; ballBox.add(ball); cabin.add(ballBox);   // odbicie: na środku kuli widać to, na co patrzą okna
  const contactM = basic({ color: 0x10203a });
  {
    const pan = (w, h, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); cabin.add(m); return m; };
    const ringM = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.007, 10, 40), frameM); ringM.position.set(0, -0.2, -0.592); cabin.add(ringM);
    pan(0.018, 0.0025, basic({ color: 0xffb020 }), -0.014, -0.2, -0.5455); pan(0.018, 0.0025, basic({ color: 0xffb020 }), 0.014, -0.2, -0.5455); pan(0.004, 0.004, basic({ color: 0xffb020 }), 0, -0.2, -0.5455);
    const lab = keep((() => { const [cv, g] = makeCanvas(256, 96); g.fillStyle = '#23262b'; g.fillRect(0, 0, 256, 96); g.strokeStyle = '#8b9098'; g.lineWidth = 3; g.strokeRect(3, 3, 250, 90); g.fillStyle = '#e8ebef'; g.font = 'bold 34px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('LUNAR', 128, 42); g.fillText('CONTACT', 128, 80); return canvasTexture(cv); })());
    pan(0.1, 0.0375, basic({ map: lab }), 0, -0.02, -0.612); const l = pan(0.05, 0.05, contactM, 0, 0.035, -0.612); l.geometry = new THREE.CircleGeometry(0.02, 24);
  }
  const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _bv = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  function updateBall(s) {                                                 // oś kuli = pion Księżyca, widziany z kabiny
    const cx = vmul(s.X, -1), cy = s.Y, cz = vmul(s.Z, -1), f = trackDir(s), sd = vnorm(vcross(f, s.ur)), fw = vcross(s.ur, sd);
    [sd, s.ur, vmul(fw, -1)].forEach((a, i) => _bv[i].set(vdot(a, cx), vdot(a, cy), vdot(a, cz)));
    ball.quaternion.copy(_bq.setFromRotationMatrix(_bm.makeBasis(..._bv)));
  }
  const screenFrameM = basic({ color: 0x15181d });
  function makeScreen(w, h, cw, ch, x, y, z, rx) {
    const [cv, g] = makeCanvas(cw, ch);
    const tex = keep(canvasTexture(cv));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic({ map: tex, transparent: true }));
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.03, h + 0.03), screenFrameM);
    for (const o of [frame, m]) { o.position.set(x, y, z); o.rotation.x = rx; cabin.add(o); }
    m.translateZ(0.003);
    return { m, g, cv, tex, frame };
  }
  const scrL = makeScreen(0.5, 0.28, 1024, 576, -0.55, -1.02, -0.52, -0.95);
  const scrR = makeScreen(0.5, 0.28, 1024, 576, 0.55, -1.02, -0.52, -0.95);

  // ---------------------------------------------------------------- spacer: ślady butów, pył, młotek i pióro, rzucany kamień
  const ev = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, ground: true, air: null, step: 0, foot: 0, mx: 0, my: 0, keys: new Set(),
    jump: null, throwRes: null, dropRes: null, rock: null, drop: null };
  const printTex = keep((() => {
    const [cv, g] = makeCanvas(64, 160);
    g.fillStyle = '#000'; g.fillRect(0, 0, 64, 160);
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(32, 46, 24, 40, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(32, 122, 20, 32, 0, 0, 7); g.fill(); g.fillRect(14, 46, 36, 76);
    g.fillStyle = '#555'; for (let y = 14; y < 156; y += 11) g.fillRect(10, y, 44, 4);
    return canvasTexture(cv);
  })());
  const NPRINT = 500;
  const prints = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.14, 0.33).rotateX(-Math.PI / 2)),
    new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: printTex, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), NPRINT);
  prints.count = 0; prints.frustumCulled = false; world.add(prints);
  let printN = 0;
  const NPART = 900;
  const partPos = new Float32Array(NPART * 3), partV = new Float32Array(NPART * 3), partL = new Float32Array(NPART), partG = new Float32Array(NPART);
  for (let i = 0; i < NPART; i++) partPos[i * 3 + 1] = -1e6;
  const partGeo = new THREE.BufferGeometry(); partGeo.setAttribute('position', new THREE.BufferAttribute(partPos, 3));
  const parts = new THREE.Points(partGeo, new THREE.PointsMaterial({ color: 0xa8a297, size: 0.03, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false }));
  parts.frustumCulled = false; world.add(parts);
  let partI = 0;
  function emit(x, y, z, n, vMin, vMax, gy) {
    for (let k = 0; k < n; k++) {
      const i = partI = (partI + 1) % NPART;
      const a = Math.random() * Math.PI * 2, el = (20 + 45 * Math.random()) * DEG, v = vMin + (vMax - vMin) * Math.random();
      partPos[i * 3] = x; partPos[i * 3 + 1] = y; partPos[i * 3 + 2] = z;
      partV[i * 3] = Math.cos(a) * Math.cos(el) * v; partV[i * 3 + 1] = Math.sin(el) * v; partV[i * 3 + 2] = Math.sin(a) * Math.cos(el) * v;
      partL[i] = 8; partG[i] = gy;
    }
  }
  // łazik i ślady jego kół
  const roverMat = keep(toned(new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x4c4c4c, side: THREE.DoubleSide })));
  const rover = createRover({ mat: roverMat, keep }), drive = createDrive(rover, groundY); world.add(rover.g);
  const parkRover = () => { drive.place(ROVER0[0], ROVER0[1], 0.5 * Math.PI); drive.update(1.5, 1.62); }; parkRover();
  const NTR = 2600, tracks = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.22, 0.34).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, alphaMap: keep((() => {
    const [cv, g] = makeCanvas(32, 48); g.fillStyle = '#000'; g.fillRect(0, 0, 32, 48); g.fillStyle = '#777'; g.fillRect(2, 0, 28, 48); g.strokeStyle = '#fff'; g.lineWidth = 5; for (let y = -8; y < 56; y += 12) { g.beginPath(); g.moveTo(3, y + 8); g.lineTo(16, y); g.lineTo(29, y + 8); g.stroke(); } return canvasTexture(cv); })()) }), NTR);
  tracks.count = 0; tracks.frustumCulled = false; tracks.renderOrder = 1; world.add(tracks); let trackN = 0, trackD = 0;
  // baza (model z paczki ASSETY_VR) na wyrównanej płycie z gruntu
  const baseG = new THREE.Group(); baseG.position.set(BASE.x, BASE.hi - 0.25, BASE.z); baseG.rotation.y = BASE.yaw; world.add(baseG); baseG.visible = false; baseG.updateMatrix(); groundU.uBaInv.value.copy(baseG.matrix).invert();
  { const f = new THREE.Mesh(new THREE.BoxGeometry(50.4, BASE.d + 3, 25.6).translate(0, -(BASE.d + 3) / 2 + 0.1, 0), toned(new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(0.1, 0.097, 0.09) }))); baseG.add(f); }
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load('models/assets/baza_3.glb', gl => {
    const m0 = []; gl.scene.traverse(o => { if (o.isMesh) m0.push(o); });
    for (const o of m0) { const tx = keep(o.material.map), nm = o.material.normalMap; if (nm) keep(nm); if (disposed) { tx.dispose(); nm && nm.dispose(); continue; } tx.anisotropy = 4; o.material.dispose(); o.material = toned(new THREE.MeshPhongMaterial({ map: tx, normalMap: nm || null, color: 0x7a7a7a, emissive: 0x8fb8d8, emissiveMap: tx, emissiveIntensity: 0.05, specular: 0x222222, shininess: 40 })); }
    if (disposed) return; baseG.add(gl.scene); baseG.visible = true; groundU.uRvBa.value.y = 1;
  }, undefined, () => console.info('[księżyc] brak modelu bazy'));
  const beacons = [[-24.5, 8.4, 9], [24.5, 8.4, 9]].map(p => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 })); m.position.set(...p); baseG.add(m); return m; });
  const snd = createSound();

  const toolM = toned(new THREE.MeshLambertMaterial({ color: 0x9a9da3 })), woodM = toned(new THREE.MeshLambertMaterial({ color: 0x6b4a2b })), featherM = toned(new THREE.MeshLambertMaterial({ color: 0xf2f0ea, side: THREE.DoubleSide }));
  const hammer = new THREE.Group();
  { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.34, 8), woodM); h.position.y = 0.17; hammer.add(h);
    const hd = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.045, 0.045), toolM); hd.position.y = 0.34; hammer.add(hd); }
  const feather = new THREE.Group();
  { const vane = new THREE.Shape(); vane.moveTo(0, 0); vane.quadraticCurveTo(0.045, 0.12, 0.012, 0.3); vane.quadraticCurveTo(-0.035, 0.15, 0, 0);
    const v = new THREE.Mesh(new THREE.ShapeGeometry(vane, 8), featherM); feather.add(v);
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.003, 0.32, 4), woodM); sp.position.y = 0.15; feather.add(sp); }
  const thrown = new THREE.Mesh(rockGeo, rockMat); thrown.scale.setScalar(0.06);
  const trailPos = new Float32Array(400 * 3);
  const trail = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(trailPos, 3)), new THREE.LineDashedMaterial({ color: 0xffd27a, dashSize: 0.25, gapSize: 0.2, transparent: true, opacity: 0.8 }));
  trail.frustumCulled = false;
  for (const o of [hammer, feather, thrown, trail]) { o.visible = false; world.add(o); }

  // ---------------------------------------------------------------- punkty widzenia
  const _m4 = new THREE.Matrix4(), _m4b = new THREE.Matrix4(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _q = new THREE.Quaternion();
  const _rot = new THREE.Matrix3();
  const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);
  function quatFromBasis(x, y, z, out = new THREE.Quaternion()) { _m4b.makeBasis(V3(x), V3(y), V3(z)); return out.setFromRotationMatrix(_m4b); }
  const SPECT = [-45, 0, -95];                                    // widz na powierzchni: 100 m na płn.-zach. od celu
  SPECT[1] = groundY(SPECT[0], SPECT[2]);
  function trackDir(s) {                                           // poziomy kierunek lotu (po wylądowaniu: w stronę okien)
    let f = vsub(s.vel, vmul(s.ur, vdot(s.vel, s.ur)));
    if (vlen(f) < 0.5) f = vsub(s.Z, vmul(s.ur, vdot(s.Z, s.ur)));
    if (vlen(f) < 0.05) f = [-1, 0, 0];
    return vnorm(f);
  }
  const eyeH = () => clamp(renderer.xr.isPresenting ? anchor.position.y : 1.7, 0.9, 2.1);
  const Y_AX = new THREE.Vector3(0, 1, 0);
  function evaQuat(out) { return out.setFromAxisAngle(Y_AX, ev.yaw); }
  function viewPose(s) {
    if (S.drive) return { pos: drive.eye(), q: new THREE.Quaternion().setFromAxisAngle(Y_AX, drive.yaw) };
    if (S.eva) return { pos: [ev.x, ev.y + eyeH(), ev.z], q: evaQuat(new THREE.Quaternion()) };
    const v = S.view;
    if (v === 0) return { pos: local(s, EYE_LM), q: quatFromBasis(vmul(s.X, -1), s.Y, vmul(s.Z, -1)) };
    const up = s.ur, f = trackDir(s), side = vnorm(vcross(up, f));
    const land = smooth(EV.contact - 30, EV.contact + 3, S.t);
    if (v === 1) {                                                // pościg: z tyłu i z boku, poziomy horyzont
      const pos = vadd(vadd(vadd(s.pos, vmul(f, -26 + 8 * land)), vmul(side, 13 + 6 * land)), vmul(up, 6 - 2 * land));
      let fw = vsub(vadd(s.pos, vmul(s.Y, 3)), pos); fw = vnorm(vsub(fw, vmul(up, 0.7 * vdot(fw, up))));
      const x = vnorm(vcross(fw, up));
      return { pos, q: quatFromBasis(x, vcross(vmul(fw, -1), x), vmul(fw, -1)) };
    }
    if (v === 2) {                                                // spód: pod lądownikiem, poziomy horyzont
      const D = clamp(s.h - 2.5, 0, 22) * (1 - 0.5 * land);
      const away = vnorm(vlin(f, 1, side, 0.6));
      let pos = vadd(vsub(s.pos, vmul(up, D)), vmul(away, 14 * land));
      if (land > 0) { const gy = groundY(pos[0], pos[2]) + 1.6; if (pos[1] < gy) pos = [pos[0], gy, pos[2]]; }
      let fw = vlin(f, 1 - land, away, -land); fw = vnorm(vsub(fw, vmul(up, vdot(fw, up))));
      return { pos, q: quatFromBasis(vcross(fw, up), up, vmul(fw, -1)) };
    }
    const pos = [SPECT[0], SPECT[1] + 1.7, SPECT[2]];               // z powierzchni: obracamy się za lądownikiem
    let fw = vsub(s.pos, pos); fw[1] = 0;
    if (Math.hypot(fw[0], fw[2]) < 1) fw = [1, 0, 0];
    fw = vnorm(fw);
    return { pos, q: quatFromBasis(vcross(fw, [0, 1, 0]), [0, 1, 0], vmul(fw, -1)) };
  }

  // ---------------------------------------------------------------- spacer
  function startEva() {
    if (S.t < EV.contact + 2) return;
    S.t = Math.max(S.t, 3);
    const s = cur = shipAt(S.t);
    const p = local(s, [3.2, 0, 5.4]);                          // obok drabinki, już w słońcu
    Object.assign(ev, { x: p[0], z: p[2], vx: 0, vy: 0, vz: 0, ground: true, air: null, step: 0 });
    ev.y = groundY(ev.x, ev.z);
    const f = trackDir(s);
    ev.yaw = Math.atan2(-f[0], -f[2]);
    S.eva = true; S.playing = false; S.t = Math.max(S.t, 3);
    drawMenu();
  }
  function startDrive() {
    if (!S.eva) startEva(); if (!S.eva) return;
    S.drive = true; ev.mx = ev.my = 0; ev.keys.clear(); snd.beep(660, 0.1, 0.06); snd.beep(990, 0.14, 0.06, 'sine', 0.12); drawMenu();
  }
  function endDrive() {
    if (!S.drive) return; S.drive = false; drive.gas = drive.steer = 0; drive.brake = true;
    const c = Math.cos(drive.yaw), sn = Math.sin(drive.yaw); ev.x = drive.x - c * 2; ev.z = drive.z + sn * 2; ev.y = groundY(ev.x, ev.z); ev.vx = ev.vy = ev.vz = 0; ev.yaw = drive.yaw; ev.ground = true; ev.air = null; drawMenu();
  }
  function goBase() {                                             // skok pod drzwi bazy
    if (!S.eva) return; const v = 24, c = Math.cos(BASE.yaw), sn = Math.sin(BASE.yaw), x = BASE.x + sn * v, z = BASE.z + c * v;
    if (S.drive) { drive.place(BASE.x + sn * 30 + c * 6, BASE.z + c * 30 - sn * 6, BASE.yaw); } else { ev.x = x; ev.z = z; ev.y = groundY(x, z); ev.vx = ev.vy = ev.vz = 0; ev.yaw = BASE.yaw; ev.ground = true; }
    drawMenu();
  }
  function updateDrive(dt) {
    const K = ev.keys, k = (a, b) => (K.has(a) || K.has(b) ? 1 : 0);
    drive.gas = clamp(ev.my + k('w', 'arrowup') - k('s', 'arrowdown'), -1, 1); drive.steer = clamp(ev.mx + k('d', 'arrowright') - k('a', 'arrowleft'), -1, 1);
    drive.brake = S.brake || (Math.abs(drive.gas) < 0.05 && Math.abs(drive.speed) < 0.4);
    drive.update(dt, g0());
    // przeszkody: baza, lądownik, granica terenu
    const o = { x: drive.x, z: drive.z }; let hit = pushOut(o, 1.7); const dx = o.x - cur.pos[0], dz = o.z - cur.pos[2], d = Math.hypot(dx, dz); if (d < 6.2) { o.x = cur.pos[0] + dx / d * 6.2; o.z = cur.pos[2] + dz / d * 6.2; hit = true; }
    const rr = Math.hypot(o.x, o.z); if (rr > 1500) { o.x *= 1500 / rr; o.z *= 1500 / rr; hit = true; }
    if (hit) { if (Math.hypot(drive.vx, drive.vz) > 1) snd.hit(0.3, 90); drive.x = o.x; drive.z = o.z; drive.vx *= 0.2; drive.vz *= 0.2; drive.apply(0); }
    const sp = Math.hypot(drive.vx, drive.vz); trackD += sp * dt;
    if (drive.jump > 0) { if (drive.jump > 0.35) { ev.fly = drive.jump; snd.hit(0.25, 70); } drive.jump = 0; }
    if (sp > 0.3) for (const w of rover.wheels) {                     // ślady i pył spod kół (leci po łuku, bo nie ma powietrza)
      if (!w.load) continue; w.m.getWorldPosition(_v); world.worldToLocal(_v); const px = _v.x, pz = _v.z, gy = groundY(px, pz);
      if (w.z > 0 && trackD > 0.3) {
        const gx = groundY(px + 0.2, pz) - groundY(px - 0.2, pz), gz = groundY(px, pz + 0.2) - groundY(px, pz - 0.2);
        _m4.compose(_v.set(px, gy + 0.012, pz), _q.setFromUnitVectors(Y_AX, new THREE.Vector3(-gx / 0.4, 1, -gz / 0.4).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(Y_AX, drive.yaw)), _one);
        tracks.setMatrixAt(trackN++ % NTR, _m4); tracks.count = Math.min(trackN, NTR); tracks.instanceMatrix.needsUpdate = true;
      }
      const n = sp * dt * 14 * (0.4 + (w.slip || 0)); for (let q = Math.floor(n + Math.random()); q > 0; q--) {
        const i = partI = (partI + 1) % NPART, b = i * 3, up = (0.5 + Math.random()) * Math.min(2.2, 0.4 + sp * 0.35), bk = -(0.3 + 0.6 * Math.random()) * Math.min(sp, 3) * Math.sign(drive.speed || 1);
        partPos[b] = px; partPos[b + 1] = gy + 0.05; partPos[b + 2] = pz; partV[b] = -Math.sin(drive.yaw) * bk + (Math.random() - 0.5) * 0.5; partV[b + 1] = up; partV[b + 2] = -Math.cos(drive.yaw) * bk + (Math.random() - 0.5) * 0.5; partL[i] = 6; partG[i] = gy; }
    }
    if (trackD > 0.3) trackD = 0;
    snd.motor('kola', clamp(0.012 + 0.03 * Math.abs(drive.speed) / 5 + 0.02 * Math.abs(drive.gas), 0, 0.06), 50 + 38 * Math.abs(drive.speed)); snd.noise('grunt', clamp(sp * 0.03, 0, 0.12) * (drive.on ? 1 : 0), 130 + sp * 20);
  }
  function endEva() { if (S.drive) endDrive(); S.eva = false; S.view = 0; hammer.visible = feather.visible = thrown.visible = trail.visible = false; ev.rock = ev.drop = null; drawMenu(); }
  const g0 = () => GRAV[S.grav].g;
  function headDirSL() {                                          // kierunek patrzenia (poziomo) w układzie SL
    const hf = horizontalForward();
    _v.copy(hf).applyQuaternion(_q.copy(anchor.quaternion).invert()).applyQuaternion(evaQuat(new THREE.Quaternion()));
    const l = Math.hypot(_v.x, _v.z) || 1;
    return [_v.x / l, 0, _v.z / l];
  }
  function jump() {
    if (!ev.ground) return;
    ev.vy = JUMP_V; ev.ground = false; ev.air = { y0: ev.y, t0: S.real, peak: ev.y };
  }
  function throwRock() {
    const f = headDirSL();
    const p = [ev.x + f[0] * 0.35, ev.y + eyeH() - 0.25, ev.z + f[2] * 0.35];
    ev.rock = { p, v: [f[0] * THROW_V * Math.cos(THROW_EL), THROW_V * Math.sin(THROW_EL), f[2] * THROW_V * Math.cos(THROW_EL)], p0: p.slice(), n: 0, done: false, t: 0 };
    thrown.visible = trail.visible = true;
    ev.throwRes = null; drawMenu();
  }
  function dropTest() {
    const f = headDirSL(), r = [-f[2], 0, f[0]];
    const b = [ev.x + f[0] * 0.85, 0, ev.z + f[2] * 0.85];
    const y0 = ev.y + 1.45;
    ev.drop = { t: 0, items: [[hammer, -0.17], [feather, 0.17]].map(([o, k]) => {
      const x = b[0] + r[0] * k, z = b[2] + r[2] * k;
      o.visible = true; o.position.set(x, y0, z); o.rotation.set(0, ev.yaw, k > 0 ? 0.25 : 0);
      return { o, x, z, gy: groundY(x, z), y: y0, y0, landed: false };
    }) };
    ev.dropRes = null; drawMenu();
  }
  function updateEva(dt) {
    const g = g0();
    // sterowanie: gałka (VR) albo klawisze
    let mx = ev.mx, my = ev.my;
    const K = ev.keys;
    if (K.has('w') || K.has('arrowup')) my = 1; if (K.has('s') || K.has('arrowdown')) my = -1;
    if (K.has('a') || K.has('arrowleft')) mx = -1; if (K.has('d') || K.has('arrowright')) mx = 1;
    if (K.has('q')) ev.yaw += dt * 1.6; if (K.has('e')) ev.yaw -= dt * 1.6;
    const f = headDirSL(), r = [-f[2], 0, f[0]];
    const m = Math.min(1, Math.hypot(mx, my));
    const k = m > 0 ? m / Math.hypot(mx, my) : 0;
    const tx = (f[0] * my + r[0] * mx) * k * WALK_V, tz = (f[2] * my + r[2] * mx) * k * WALK_V;
    if (ev.ground) {                                            // przyczepność słaba: ruszanie i hamowanie trwa chwilę
      const ax = tx - ev.vx, az = tz - ev.vz, al = Math.hypot(ax, az), amax = 3.2 * dt * (0.4 + 0.6 * Math.min(1, g / 1.62));
      if (al > amax) { ev.vx += ax * amax / al; ev.vz += az * amax / al; } else { ev.vx = tx; ev.vz = tz; }
    }
    const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n;
    for (let i = 0; i < n; i++) {
      ev.vy -= g * h;
      ev.x += ev.vx * h; ev.z += ev.vz * h; ev.y += ev.vy * h;
      // lądownik i granica terenu
      const s = cur, dx = ev.x - s.pos[0], dz = ev.z - s.pos[2], d = Math.hypot(dx, dz);
      if (d < 2.6) { ev.x = s.pos[0] + dx / (d || 1) * 2.6; ev.z = s.pos[2] + dz / (d || 1) * 2.6; }
      pushOut(ev, 0.5);
      { const dx = ev.x - drive.x, dz = ev.z - drive.z, d = Math.hypot(dx, dz); if (d < 1.7) { ev.x = drive.x + dx / (d || 1) * 1.7; ev.z = drive.z + dz / (d || 1) * 1.7; } }
      const rr = Math.hypot(ev.x, ev.z); if (rr > 1500) { ev.x *= 1500 / rr; ev.z *= 1500 / rr; }
      const gy = groundY(ev.x, ev.z);
      if (ev.air) ev.air.peak = Math.max(ev.air.peak, ev.y);
      if (ev.y <= gy || (ev.ground && ev.vy <= 0 && ev.y - gy < 0.3)) {
        if (!ev.ground && ev.air) {
          const v0 = JUMP_V;
          ev.jump = { h: ev.air.peak - ev.air.y0, t: S.real - ev.air.t0, hE: v0 * v0 / (2 * 9.81), tE: 2 * v0 / 9.81, g };
          emit(ev.x, gy + 0.05, ev.z, 26, 0.4, 1.6, gy);
          ev.air = null; drawMenu();
        }
        ev.y = gy; ev.vy = 0; ev.ground = true;
      } else if (ev.y > gy + 0.3) ev.ground = false;
    }
    // ślady i pył spod butów
    const sp = Math.hypot(ev.vx, ev.vz);
    if (ev.ground && sp > 0.25) {
      ev.step += sp * dt;
      if (ev.step > 0.72) {
        ev.step = 0; ev.foot ^= 1;
        const hx = ev.vx / sp, hz = ev.vz / sp, off = ev.foot ? 0.13 : -0.13;
        const px = ev.x - hz * off, pz = ev.z + hx * off, gy = groundY(px, pz);
        const gx = groundY(px + 0.15, pz) - groundY(px - 0.15, pz), gz = groundY(px, pz + 0.15) - groundY(px, pz - 0.15);
        _m4.compose(_v.set(px, gy + 0.008, pz), _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-gx / 0.3, 1, -gz / 0.3).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(hx, hz))), _one);
        prints.setMatrixAt(printN % NPRINT, _m4); printN++; prints.count = Math.min(printN, NPRINT); prints.instanceMatrix.needsUpdate = true;
        snd.hit(0.05, 90, 0.12);
        emit(px, gy + 0.03, pz, 7, 0.3, 1.0 * Math.sqrt(1.62 / g), gy);
      }
    }
    // rzucony kamień
    const R = ev.rock;
    if (R && !R.done) {
      const n2 = Math.max(1, Math.ceil(dt / 0.01)), h2 = dt / n2;
      for (let i = 0; i < n2 && !R.done; i++) {
        R.v[1] -= g * h2; R.p = vadd(R.p, vmul(R.v, h2)); R.t += h2;
        const gy = groundY(R.p[0], R.p[2]);
        if (R.p[1] <= gy + 0.04) {
          R.p[1] = gy + 0.04; R.done = true;
          const vx = THROW_V * Math.cos(THROW_EL), vy = THROW_V * Math.sin(THROW_EL), h0 = R.p0[1] - gy;
          const range = (gg) => vx * (vy + Math.sqrt(vy * vy + 2 * gg * Math.max(h0, 0))) / gg;
          ev.throwRes = { d: Math.hypot(R.p[0] - R.p0[0], R.p[2] - R.p0[2]), t: R.t, dE: range(9.81), g };
          emit(R.p[0], gy + 0.05, R.p[2], 60, 0.5, 3.0 * Math.sqrt(1.62 / g), gy);
          drawMenu();
        }
        if (R.n < 400 && (R.n === 0 || R.t * 30 > R.n)) { trailPos.set(R.p, R.n * 3); R.n++; }
      }
      thrown.position.set(...R.p); thrown.rotation.x += dt * 6; thrown.rotation.z += dt * 4;
      trail.geometry.setDrawRange(0, R.n); trail.geometry.attributes.position.needsUpdate = true; trail.computeLineDistances();
    }
    // młotek i pióro
    const D = ev.drop;
    if (D) {
      D.t += dt;
      let all = true;
      for (const it of D.items) {
        if (it.landed) continue;
        it.y = it.y0 - 0.5 * g * D.t * D.t;
        if (it.y <= it.gy + 0.02) {
          it.y = it.gy + 0.02; it.landed = true;
          it.o.rotation.set(Math.PI / 2, ev.yaw, 0);
          if (it.o === hammer) emit(it.x, it.gy + 0.03, it.z, 18, 0.3, 1.2, it.gy);
        } else all = false;
        it.o.position.y = it.y;
      }
      if (all && !ev.dropRes) { const h = D.items[0].y0 - D.items[0].gy - 0.02; ev.dropRes = { t: Math.sqrt(2 * h / g), tE: Math.sqrt(2 * h / 9.81), h, g }; drawMenu(); }
    }
  }
  function updateParticles(dt) {
    const g = g0();
    for (let i = 0; i < NPART; i++) {
      if (partL[i] <= 0) continue;
      partL[i] -= dt;
      const b = i * 3;
      if (partPos[b + 1] > partG[i] + 0.005 || partV[b + 1] > 0) {
        partV[b + 1] -= g * dt;
        partPos[b] += partV[b] * dt; partPos[b + 1] += partV[b + 1] * dt; partPos[b + 2] += partV[b + 2] * dt;
        if (partPos[b + 1] < partG[i]) { partPos[b + 1] = partG[i] + 0.004; partV[b] = partV[b + 1] = partV[b + 2] = 0; partL[i] = Math.min(partL[i], 2); }
      }
      if (partL[i] <= 0) partPos[b + 1] = -1e6;
    }
    partGeo.attributes.position.needsUpdate = true;
  }

  // ---------------------------------------------------------------- klatka
  let cur = shipAt(S.t);
  function update(dt) {
    S.real += dt;
    if (S.playing && !S.eva) {
      S.t += dt * curSpeed();
      if (S.t >= T_END) { S.t = T_END; S.playing = false; drawMenu(); }
    }
    const t = S.t, s = shipAt(t);
    cur = s;
    lmG.position.set(...s.pos);
    quatFromBasis(s.X, s.Y, s.Z, lmG.quaternion);
    lmG.updateMatrix();
    groundU.uLMInv.value.copy(lmG.matrix).invert();
    // silnik, pył, czujniki
    const thr = s.thrF;
    plume.material.opacity = 0.05 * thr;
    plume.visible = glow.visible = thr > 0.01;
    glow.material.opacity = 0.35 + 0.3 * thr;
    const gyShip = s.h < 200 ? groundY(s.pos[0], s.pos[2]) : 0;
    const agl = Math.max(0, s.pos[1] - gyShip);
    dustU.uI.value = thr * (1 - smooth(6, 32, agl)) * 1.6;
    dust.visible = dustU.uI.value > 0.01;
    if (dust.visible) { dust.position.set(s.pos[0], gyShip + 0.25, s.pos[2]); dustU.uTime.value = S.real; dustU.uR0.value = 40 + 30 * (1 - smooth(5, 30, agl)); }
    const bend = smooth(EV.contact, EV.contact + 0.6, t);
    for (const p of probes) p.rotation.x = -bend * 1.45;

    if (S.drive) updateDrive(Math.min(dt, 0.05)); else { if (S.eva) updateEva(Math.min(dt, 0.05)); else S.brake = false; if (Math.hypot(drive.vx, drive.vz) > 0.05 || drive.air > 0) { drive.brake = true; drive.gas = 0; drive.update(Math.min(dt, 0.05), g0()); } snd.motor('kola', 0, 60); snd.noise('grunt', 0, 130); }
    groundU.uRvInv.value.copy(rover.g.matrix).invert(); groundU.uRvBa.value.x = S.t < EV.pdi ? 0 : S.drive ? 2 : 1; rover.g.visible = s.h < 20000; const bl = S.real % 1.6 < 0.18; for (const b of beacons) b.visible = bl;
    // dźwięki: w kabinie drgania silnika przez kadłub, na zewnątrz tylko oddech w hełmie
    const inside = !S.eva && S.view === 0; snd.noise('silnik', inside && S.playing ? 0.16 * thr : 0, 95 + 60 * thr); if (S.eva) snd.breath(dt, 0.07, S.drive ? 13 : 13 + 9 * Math.min(1, Math.hypot(ev.vx, ev.vz) / WALK_V)); if (S.contactS !== (t >= EV.contact)) { if (S.contactS === false && S.playing) { snd.hit(0.4, 70, 0.5); snd.beep(1200, 0.25, 0.08); } S.contactS = t >= EV.contact; }
    updateParticles(Math.min(dt, 0.05));
    groundU.uMe.value.set(ev.x, ev.y, ev.z, S.eva && !S.drive ? 1 : 0);

    // punkt widzenia -> przekształcenie świata
    const vp = viewPose(s);
    _m4.compose(_v.set(vp.pos[0], vp.pos[1], vp.pos[2]), vp.q, _one).invert();
    world.matrix.copy(_m4);
    const inCab = !S.eva && S.view === 0;
    cabin.visible = inCab;
    if (inCab) { updateBall(s); contactM.color.setHex(t >= EV.contact && t < 14 ? 0x59b4ff : 0x10203a); }
    lmG.visible = !inCab;
    for (const sc of [scrL, scrR]) sc.frame.visible = inCab;
    cabin.position.set(CAB_X, 0, 0);
    if (inCab && S.playing && thr > 0.01) { const k = 0.0007 * thr; cabin.position.set(CAB_X + (Math.random() - 0.5) * k, (Math.random() - 0.5) * k, (Math.random() - 0.5) * k); }
    anchor.updateMatrixWorld(true);

    // oko w układzie SL i Księżyca
    _m4.copy(world.matrixWorld).invert();
    _v.copy(eyePos).applyMatrix4(_m4);
    const eyeSL = [_v.x, _v.y, _v.z], eyeMp = slToM(eyeSL), er = vlen(eyeMp);
    _rot.setFromMatrix4(_m4);
    skyU.uS2M.value.copy(mSL2M).multiply(_rot);
    sky.position.copy(eyePos);
    skyU.uUp.value.set(eyeMp[0] / er, eyeMp[1] / er, eyeMp[2] / er);
    skyU.uH.value = er - RM;
    // Ziemia: w kierunku prawdziwej Ziemi, bliżej (żeby zmieściła się w zasięgu kamery), z zachowaniem rozmiaru kątowego
    const ed = vnorm(vsub(earthSL, eyeSL));
    earth.position.set(...vadd(eyeSL, vmul(ed, EARTH_SHOW)));
    // naświetlenie: w cieniu Księżyca jaśniej (widać gwiazdy)
    const lit = visible(eyeMp, sunM);
    const muSub = vdot(eyeMp, sunM) / er;                         // wysokość Słońca nad gruntem pod nami
    const expoT = lit ? 0.42 / Math.sqrt(Math.max(muSub, 0.13)) : 2.5;
    S.expo = dt > 0 && dt < 0.5 ? S.expo + (expoT - S.expo) * Math.min(1, dt * 1.5) : expoT;
    skyU.uSunVis.value = lit ? 1 : 0;
    uExpo.value = S.expo;
    skyU.uStars.value = lit ? 0.35 : 2.4;
    sunLight.intensity = lit ? 22 * S.expo : 0;
    earthU.uExpo.value = 0.45;
    hemi.intensity = lit ? 0.06 * 22 * S.expo * smooth(3000, 0, er - RM) + 0.15 : 0.35;
    // gdy gogle nie nadążają (klatka dłuższa niż 1/65 s), mniej drobnych kraterów
    if (renderer.xr.isPresenting && dt > 0) {
      S.avgDt = S.avgDt ? S.avgDt * 0.98 + dt * 0.02 : dt;
      if (S.avgDt > 1 / 65 && S.real > 5 && S.lod < 2.5) { S.lod += 0.5; S.avgDt = 1 / 72; }
    }
    uPix.value = (renderer.xr.isPresenting ? 1.1e-3 : 1.25e-3) * S.lod;

    S.hudT -= dt;
    if (S.hudT <= 0 && inCab) { S.hudT = 0.2; drawScreens(t, s); }
    S.menuT -= dt;
    if ((S.playing || S.eva) && S.menuT <= 0) { S.menuT = 0.25; drawMenu(); }
  }

  // ---------------------------------------------------------------- ekrany w kabinie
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
  const agl = s => (s.h < 3000 ? Math.max(0, s.pos[1] - groundY(s.pos[0], s.pos[2])) : s.h);
  const downrange = s => -Math.atan2(s.x2, s.y2) * RM;           // do celu po powierzchni [m]
  function drawScreens(t, s) {
    const e = currentEvent(t);
    {
      const { g, cv, tex } = scrL, W = cv.width, H = cv.height;
      g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(6,12,24,0.94)'; roundRect(g, 0, 0, W, H, 34); g.fill();
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.fillStyle = '#ffffff'; g.font = 'bold 80px system-ui, sans-serif'; g.fillText(fmtT(t), 36, 96);
      g.font = 'bold 38px system-ui, sans-serif'; g.fillStyle = '#ffd27a';
      g.fillText(fitText(g, e ? e.title : '', W - 470), 440, 86);
      const rowsTxt = [
        [s.h < 3000 ? $t('Nad gruntem') : $t('Wysokość'), fmtKm(agl(s))],
        [$t('Prędkość'), fmt(s.v, s.v < 20 ? 1 : 0) + ' m/s'],
        [$t('Opadanie'), fmt(Math.max(0, -s.vr), Math.abs(s.vr) < 20 ? 1 : 0) + ' m/s'],
        [$t('Paliwo'), fmt(s.fuel * 100, 0) + $t('%  ·  ciąg ') + fmt(s.thrF * 100, 0) + '%'],
      ];
      rowsTxt.forEach(([k, v], i) => {
        const x = 36 + (i % 2) * 500, y = 186 + Math.floor(i / 2) * 92;
        g.fillStyle = '#8fa2c8'; g.font = '30px system-ui, sans-serif'; g.fillText(k, x, y - 38);
        g.fillStyle = '#ffffff'; g.font = 'bold 46px system-ui, sans-serif'; g.fillText(v, x, y + 8);
      });
      g.fillStyle = '#d6def0'; g.font = '31px system-ui, sans-serif';
      if (e) wrap(g, e.text, 36, 410, W - 72, 40, 4);
      tex.needsUpdate = true;
    }
    {
      const { g, cv, tex } = scrR, W = cv.width, H = cv.height;
      g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(6,12,24,0.94)'; roundRect(g, 0, 0, W, H, 34); g.fill();
      g.textAlign = 'left';
      if (t < EV.pdi) {                                           // widok orbity z góry (wysokość przesadzona)
        const cx = 512, cy = 300, R0 = 150, k = 70 / 100000;
        const P = a => [cx + Math.sin(a) * R0, cy - Math.cos(a) * R0];
        const phSun = Math.atan2(-sunSL[0], sunSL[1]);
        g.fillStyle = '#2b2f38'; g.beginPath(); g.arc(cx, cy, R0, 0, 7); g.fill();
        g.fillStyle = '#9a9aa0'; g.beginPath(); g.arc(cx, cy, R0, phSun - Math.PI, phSun, false); g.closePath(); g.fill();
        g.strokeStyle = '#4a5878'; g.lineWidth = 3; g.beginPath();
        for (let tt = EV.doi1; tt <= EV.pdi; tt += 40) { const st = F.state2(tt), a = Math.atan2(st.x, st.y), rr = R0 + (Math.hypot(st.x, st.y) - RM) * k; g.lineTo(cx + Math.sin(a) * rr, cy - Math.cos(a) * rr); }
        g.stroke();
        g.strokeStyle = '#3a4560'; g.setLineDash([8, 8]); g.beginPath(); g.arc(cx, cy, R0 + 100000 * k, 0, 7); g.stroke(); g.setLineDash([]);
        const a = Math.atan2(s.x2, s.y2), rr = R0 + s.h * k;
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx + Math.sin(a) * rr, cy - Math.cos(a) * rr, 11, 0, 7); g.fill();
        const [px, py] = P(0); g.fillStyle = '#ffb040'; g.beginPath(); g.arc(px, py, 9, 0, 7); g.fill();
        g.font = '24px system-ui, sans-serif'; g.fillStyle = '#ffb040'; g.fillText($t('cel'), px + 14, py - 6);
        const [pe, qe] = P(Math.atan2(-earthSL[0], earthSL[1] + RM)); const ex = cx + (pe - cx) * 1.55, ey = cy + (qe - cy) * 1.55;
        g.fillStyle = '#7fb0ff'; g.beginPath(); g.arc(ex, ey, 12, 0, 7); g.fill(); g.fillText($t('Ziemia'), ex + 16, ey + 8);
        const sx = cx + Math.sin(phSun) * R0 * 1.7, sy = cy - Math.cos(phSun) * R0 * 1.7;
        g.fillStyle = '#ffe070'; g.beginPath(); g.arc(sx, sy, 14, 0, 7); g.fill(); g.fillText($t('Słońce'), sx + 18, sy + 8);
        g.fillStyle = '#8fa2c8'; g.fillText($t('orbita z góry (wysokość ×20)'), 36, 46);
        g.fillText($t`do celu ${fmt(Math.max(0, ((-a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) * RM / 1000), 0)} km po łuku`, 36, H - 30);
      } else {                                                    // profil zejścia
        const x0 = 90, x1 = W - 40, y0 = 470, y1 = 70, dMax = 500000, hMax = 16000;
        const dx = d => x1 - (x1 - x0) * Math.asinh(Math.max(0, d) / 3000) / Math.asinh(dMax / 3000);
        const hy = h => y0 + (y1 - y0) * Math.sqrt(clamp(h / hMax, 0, 1.05));
        g.strokeStyle = '#2b3a5c'; g.lineWidth = 2; g.font = '23px system-ui, sans-serif'; g.fillStyle = '#7f8db0'; g.textAlign = 'right';
        for (const hh of [0, 0.1, 1, 5, 15]) { const y = hy(hh * 1000); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.fillText(hh + ' km', x0 - 8, y + 8); }
        g.textAlign = 'center';
        for (const dd of [400, 100, 20, 5, 1]) g.fillText(fmt(dd, 0), dx(dd * 1000), y0 + 32);
        g.textAlign = 'left';
        g.lineWidth = 4; g.strokeStyle = '#4a5878'; g.beginPath();
        for (let i = 0; i < F.desc.length; i += 20) { const r = F.desc[i]; g.lineTo(dx(-Math.atan2(r.x, r.y) * RM), hy(Math.hypot(r.x, r.y) - RM)); } g.stroke();
        g.strokeStyle = '#ffb040'; g.beginPath();
        for (let i = 0; i < F.desc.length && F.desc[i].t <= t; i += 10) { const r = F.desc[i]; g.lineTo(dx(-Math.atan2(r.x, r.y) * RM), hy(Math.hypot(r.x, r.y) - RM)); } g.stroke();
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(dx(downrange(s)), hy(Math.max(0, s.h)), 10, 0, 7); g.fill();
        g.fillStyle = '#8fa2c8'; g.fillText($t('wysokość / odległość do celu [km]'), x0, 44);
        g.fillText($t`do celu: ${fmtKm(Math.max(0, downrange(s)))}`, x0, H - 26);
      }
      tex.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------- menu
  function seek(t) { S.t = clamp(t, T0, T_END); drawMenu(); }
  function drawBar(g, b) {
    const x0 = b.x + 30, x1 = b.x + b.w - 30, yT = b.y + 70;
    if (S.drive) {
      const db = Math.hypot(drive.x - BASE.x, drive.z - BASE.z); g.font = 'bold 28px system-ui, sans-serif';
      g.fillText($t`Łazik · ${fmt(Math.abs(drive.speed) * 3.6, 0)} km/h · do bazy ${fmt(Math.max(0, db - 13), 0)} m · przejechane ${fmt(drive.dist, 0)} m`, b.x + b.w / 2, b.y + 30); g.fillStyle = '#d6def0';
      let line = ev.fly ? $t`Wszystkie koła w powietrzu przez ${fmt(ev.fly, 1)} s! Na Ziemi ten sam podskok trwałby ${fmt(ev.fly * g0() / 9.81, 1)} s.` : $t('Koła naciskają na grunt 6 razy słabiej niż na Ziemi, więc słabo hamują i łatwo wpaść w poślizg. Pył leci po równym łuku.');
      for (let size = 23; size > 14; size--) { g.font = `${size}px system-ui, sans-serif`; if (g.measureText(line).width < b.w - 30) break; } g.fillText(line, b.x + b.w / 2, b.y + 78); return;
    }
    if (S.eva) {
      const d = Math.hypot(ev.x - cur.pos[0], ev.z - cur.pos[2]);
      g.font = 'bold 28px system-ui, sans-serif';
      g.fillText($t`Spacer · ${fmt(d, 0)} m od lądownika · ciążenie: ${GRAV[S.grav].name} ${fmt(g0(), 2)} m/s²`, b.x + b.w / 2, b.y + 30);
      g.font = '23px system-ui, sans-serif'; g.fillStyle = '#d6def0';
      let line = $t('Lewa gałka – chodzenie, prawa – obrót. A – skok, B – rzut kamieniem, X – młotek i pióro.');
      if (ev.dropRes && ev.drop) line = $t`Młotek i pióro spadły razem z ${fmt(ev.dropRes.h, 1)} m w ${fmt(ev.dropRes.t, 2)} s. Na Ziemi młotek: ${fmt(ev.dropRes.tE, 2)} s, a pióro opadałoby powoli – przez powietrze.`;
      else if (ev.throwRes && ev.rock && ev.rock.done) line = $t`Rzut: ${fmt(ev.throwRes.d, 1)} m, ${fmt(ev.throwRes.t, 1)} s w locie. Taki sam rzut na Ziemi: ${fmt(ev.throwRes.dE, 1)} m.`;
      else if (ev.jump) line = $t`Skok: ${fmt(ev.jump.h, 2)} m wysokości, ${fmt(ev.jump.t, 1)} s w powietrzu. Ten sam skok na Ziemi: ${fmt(ev.jump.hE, 2)} m, ${fmt(ev.jump.tE, 2)} s.`;
      for (let size = 23; size > 15 && g.measureText(line).width > b.w - 30; size--) g.font = `${size - 1}px system-ui, sans-serif`;
      g.fillText(line, b.x + b.w / 2, b.y + 78);
      return;
    }
    const f = toF(S.t), s = cur;
    g.font = 'bold 29px system-ui, sans-serif';
    g.fillText(`${fmtT(S.t)}  ·  ${s.h < 3000 ? $t('nad gruntem') : $t('wysokość')} ${fmtKm(agl(s))}  ·  ${fmt(s.v, s.v < 20 ? 1 : 0)} m/s`, b.x + b.w / 2, b.y + 28);
    g.fillStyle = '#1a2340'; roundRect(g, x0, yT - 7, x1 - x0, 14, 7); g.fill();
    g.fillStyle = '#ffb040'; roundRect(g, x0, yT - 7, Math.max(14, (x1 - x0) * f), 14, 7); g.fill();
    g.font = '17px system-ui, sans-serif';
    let last = -1e9;
    for (const e of EVENTS) {
      if (!e.bar) continue;
      const x = x0 + (x1 - x0) * toF(e.t);
      g.fillStyle = '#ffe070'; g.fillRect(x - 2, yT - 15, 4, 30);
      if (x - last > 60) { g.fillStyle = '#ffffff'; g.fillText(e.bar, x, yT + 30); last = x; }
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + (x1 - x0) * f, yT, 17, 0, Math.PI * 2); g.fill();
  }
  const fl = () => !S.eva, eva = () => S.eva, walk = () => S.eva && !S.drive, drv = () => S.drive;
  const canExit = () => S.t >= EV.contact + 2;
  const F30 = 'bold 30px system-ui, sans-serif', F28 = 'bold 28px system-ui, sans-serif', SUB = '20px system-ui, sans-serif';
  const buttons = [
    { id: 'mlBar', draw: drawBar, drag: f => { if (!S.eva) seek(fromF(f)); }, x: 18, y: 332, w: 988, h: 112 },
    { id: 'mlPlay', show: fl, label: () => (S.playing ? $t('❚❚ Pauza') : S.t >= T_END ? $t('⟲ Jeszcze raz') : $t('▶ Start')), x: 18, y: 456, w: 180, h: 116, small: true, font: F30 },
    { id: 'mlRestart', show: fl, label: $t('⟲ Orbita'), x: 206, y: 456, w: 118, h: 116, small: true, font: 'bold 25px system-ui, sans-serif' },
    ...SPEEDS.map((v, i) => ({ id: 'mlSpd' + i, show: fl, label: SPEED_LABELS[i], sub: i === 0 ? () => (S.speed === 0 ? '×' + fmt(autoSpeed(S.t), 0) : '') : undefined,
      x: 332 + i * 97, y: 456, w: 91, h: 116, small: true, font: F28, subFont: SUB, active: () => S.speed === v })),
    ...VIEWS.map((v, i) => ({ id: 'mlView' + i, show: fl, label: v, x: 18 + i * 134, y: 588, w: 128, h: 116, small: true, font: 'bold 26px system-ui, sans-serif', active: () => S.view === i })),
    { id: 'mlExit', show: fl, label: () => (canExit() ? $t('Wyjdź 👣') : $t('Wyjdź')), sub: () => (canExit() ? $t('na powierzchnię') : $t('po wylądowaniu')), x: 554, y: 588, w: 220, h: 116, small: true, font: F30, subFont: SUB, active: canExit },
    { id: 'mlSkip', show: fl, label: $t('Skok ⏭'), sub: () => (S.t < EV.pdi - 70 ? $t('do schodzenia') : $t('do lądowania')), x: 782, y: 588, w: 224, h: 116, small: true, font: F28, subFont: SUB },
    { id: 'mlJump', show: walk, label: $t('Skocz ⤒'), sub: $t('A · spacja'), x: 18, y: 456, w: 240, h: 116, small: true, font: F30, subFont: SUB },
    { id: 'mlThrow', show: walk, label: $t('Rzuć kamień'), sub: 'B · R', x: 266, y: 456, w: 240, h: 116, small: true, font: F30, subFont: SUB },
    { id: 'mlDrop', show: walk, label: $t('Młotek i pióro'), sub: 'X · F', x: 514, y: 456, w: 240, h: 116, small: true, font: F28, subFont: SUB },
    { id: 'mlBack', show: eva, label: $t('Do lądownika'), sub: $t('koniec spaceru'), x: 762, y: 456, w: 244, h: 116, small: true, font: F28, subFont: SUB },
    ...GRAV.map((gr, i) => ({ id: 'mlGrav' + i, show: eva, label: gr.name, sub: fmt(gr.g, 2) + ' m/s²', x: 18 + i * 248, y: 588, w: 240, h: 116, small: true, font: F30, subFont: SUB, active: () => S.grav === i })),
    { id: 'mlBrake', show: drv, label: () => (S.brake ? $t('Hamulec ✓') : $t('Hamulec')), sub: $t('A · spacja'), x: 18, y: 456, w: 364, h: 116, small: true, font: F30, subFont: SUB, active: () => S.brake },
    { id: 'mlOut', show: drv, label: $t('Wysiądź'), sub: 'B · E', x: 390, y: 456, w: 364, h: 116, small: true, font: F30, subFont: SUB },
    { id: 'mlDrive', show: walk, label: $t('Wsiądź do łazika'), sub: () => $t`${fmt(Math.hypot(ev.x - drive.x, ev.z - drive.z), 0)} m stąd · klawisz C`, x: 18, y: 712, w: 488, h: 100, small: true, font: F30, subFont: SUB },
    { id: 'mlPark', show: drv, label: $t('Łazik do lądownika'), sub: $t('postaw go na kołach przy lądowniku'), x: 18, y: 712, w: 488, h: 100, small: true, font: F30, subFont: SUB },
    { id: 'mlBase', show: eva, label: $t('Pod bazę'), sub: () => $t`${fmt(Math.hypot((S.drive ? drive : ev).x - BASE.x, (S.drive ? drive : ev).z - BASE.z), 0)} m stąd · przeskocz od razu`, x: 514, y: 712, w: 492, h: 100, small: true, font: F30, subFont: SUB },
    { id: 'mlRestart2', show: eva, label: $t('⟲ Od nowa'), sub: $t('z orbity'), x: 762, y: 588, w: 244, h: 116, small: true, font: F28, subFont: SUB },
  ];
  function restart() { endEva(); parkRover(); trackN = 0; tracks.count = 0; ev.fly = 0; S.t = T0; S.playing = true; for (let i = 0; i < NPART; i++) { partL[i] = 0; partPos[i * 3 + 1] = -1e6; } printN = 0; prints.count = 0; }
  function onButton(id) {
    if (id === 'mlPlay') { if (S.t >= T_END) S.t = T0; S.playing = !S.playing; }
    else if (id === 'mlRestart' || id === 'mlRestart2') restart();
    else if (id.startsWith('mlSpd')) { S.speed = SPEEDS[+id.slice(5)]; S.playing = true; }
    else if (id.startsWith('mlView')) S.view = +id.slice(6);
    else if (id === 'mlExit') startEva();
    else if (id === 'mlSkip') { S.t = S.t < EV.pdi - 70 ? EV.pdi - 60 : Math.max(S.t, EV.lg - 15); S.playing = true; }
    else if (id === 'mlJump') jump();
    else if (id === 'mlThrow') throwRock();
    else if (id === 'mlDrop') dropTest();
    else if (id === 'mlDrive') startDrive();
    else if (id === 'mlOut') endDrive();
    else if (id === 'mlBrake') S.brake = !S.brake;
    else if (id === 'mlPark') parkRover();
    else if (id === 'mlBase') goBase();
    else if (id === 'mlBack') endEva();
    else if (id.startsWith('mlGrav')) S.grav = +id.slice(6);
  }
  function speedStep(d) { const i = clamp(SPEEDS.indexOf(S.speed) + d, 0, SPEEDS.length - 1); S.speed = SPEEDS[i]; drawMenu(); }

  function layout() {
    const fwd = horizontalForward();
    anchor.position.copy(eyePos);
    anchor.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-fwd.x, -fwd.z));
    if (!renderer.xr.isPresenting) orbitControls.target.copy(eyePos).addScaledVector(fwd, 0.25);
  }
  // klawisze trzymane (chodzenie na komputerze)
  const WALK_KEYS = ['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
  const onDown = e => { const k = e.key.toLowerCase(); if (S.eva && WALK_KEYS.includes(k)) ev.keys.add(k); };
  const onUp = e => ev.keys.delete(e.key.toLowerCase());
  const onBlur = () => ev.keys.clear();
  window.addEventListener('keydown', onDown); window.addEventListener('keyup', onUp); window.addEventListener('blur', onBlur);

  layout();
  update(0);

  return {
    group, buttons, menuH: 824,
    get hint() { return S.drive ? $t('Lewa gałka: gaz i skręt · A: hamulec · B: wysiądź') : S.eva ? $t('Lewa gałka: chodzenie · prawa: obrót · A: skok · B: rzut · X: młotek i pióro') : $t('A: pauza · B: widok · prawa gałka ◀ ▶ przewiń, ▲▼ tempo'); },
    layout, update, onButton,
    focus() { orbitControls.target.copy(eyePos).addScaledVector(horizontalForward(), 0.25); },
    status() {
      if (S.drive) return $t`Łazik  ·  ${fmt(Math.abs(drive.speed) * 3.6, 0)} km/h  ·  ciążenie ${fmt(g0(), 2)} m/s²`;
      if (S.eva) return $t`Spacer po Księżycu  ·  ciążenie ${fmt(g0(), 2)} m/s²`;
      const s = cur;
      return `${fmtT(S.t)}  ·  ${fmtKm(agl(s))}  ·  ${VIEWS[S.view]}  ·  ${S.speed ? SPEED_LABELS[SPEEDS.indexOf(S.speed)] : 'Auto ×' + fmt(autoSpeed(S.t), 0)}${S.playing ? '' : $t('  ·  pauza')}`;
    },
    onControllerButton(hand, index, btn) {
      if (S.drive) { if (hand === 'right' && index === btn.A) S.brake = !S.brake; else if (hand === 'right' && index === btn.B) endDrive(); else return; drawMenu(); return; }
      if (S.eva) {
        if (hand === 'right' && index === btn.A) jump();
        else if (hand === 'right' && index === btn.B) throwRock();
        else if (hand === 'left' && index === btn.A) dropTest();
        else return;
        drawMenu(); return;
      }
      if (hand !== 'right') return;
      if (index === btn.A) { onButton('mlPlay'); drawMenu(); }
      if (index === btn.B) { S.view = (S.view + 1) % VIEWS.length; drawMenu(); }
    },
    stick(ctrl, dt, axes) {
      const gp = ctrl.userData.inputSource && ctrl.userData.inputSource.gamepad;
      if (!gp || gp.axes.length <= axes.y) return;
      const x = gp.axes[axes.y - 1], y = gp.axes[axes.y], hand = ctrl.userData.handedness;
      if (S.eva) {
        if (hand === 'left') { const m = Math.hypot(x, y) > axes.dead; ev.mx = m ? x : 0; ev.my = m ? -y : 0; }
        if (S.drive) return;
        if (hand === 'right') {                                       // obrót skokami po 30° (wygodniej w goglach)
          if (Math.abs(x) > 0.7 && Math.abs(S.turnX) <= 0.7) ev.yaw -= Math.sign(x) * 30 * DEG;
          S.turnX = x;
        }
        return;
      }
      if (hand !== 'right') return;
      if (Math.abs(x) > axes.dead) seek(fromF(toF(S.t) + x * dt * 0.05));
      if (Math.abs(y) > 0.6 && Math.abs(S.stickY) <= 0.6) speedStep(y < 0 ? 1 : -1);
      S.stickY = y;
    },
    onKey(e) {
      const k = e.key.toLowerCase();
      if (S.drive) { if (e.key === ' ') S.brake = !S.brake; else if (k === 'e') endDrive(); else if (k === 'g') S.grav = (S.grav + 1) % GRAV.length; else if (k === 'x') endEva(); else return; drawMenu(); return; }
      if (S.eva) {
        if (e.key === ' ') jump();
        else if (k === 'c') startDrive();
        else if (k === 'b') goBase();
        else if (k === 'r') throwRock();
        else if (k === 'f') dropTest();
        else if (k === 'g') S.grav = (S.grav + 1) % GRAV.length;
        else if (k === 'x') endEva();
        else return;
        drawMenu(); return;
      }
      if (e.key === ' ') onButton('mlPlay');
      else if (e.key === 'Home') onButton('mlRestart');
      else if (e.key === 'ArrowLeft') seek(fromF(toF(S.t) - 0.02));
      else if (e.key === 'ArrowRight') seek(fromF(toF(S.t) + 0.02));
      else if (e.key === '.') speedStep(1);
      else if (e.key === ',') speedStep(-1);
      else if (k === 'v') S.view = (S.view + 1) % VIEWS.length;
      else if ('1234'.includes(e.key) && e.key !== '') S.view = +e.key - 1;
      else if (k === 'k') onButton('mlSkip');
      else if (k === 'x') startEva();
      else return;
      drawMenu();
    },
    debug: { S, F, EV, ev, shipAt, scrL, scrR, drawScreens, world, anchor, seek, toF, fromF, groundY, startEva, endEva, jump, throwRock, dropTest, tSun, tEarth, sky, ground, rover, drive, BASE, startDrive, endDrive, goBase },
    dispose() {
      disposed = true; snd.stop();
      window.removeEventListener('keydown', onDown); window.removeEventListener('keyup', onUp); window.removeEventListener('blur', onBlur);
      for (const d of disposables) d.dispose && d.dispose();
      group.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
      });
    },
  };
}
