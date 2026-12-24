// Tryb Grawitacja: stoisz w środku siatki (3D albo płachta 2D), obiekty bierzesz z półki i wkładasz w pole.
//   Siatka jest zawsze wokół Ciebie: przesuwa się razem z Tobą o całe oczka, więc nie widać jej końca ani skoku.
//   Ciała stoją w miejscu (domyślnie) albo ruszają się i przyciągają nawzajem (modes/gravity-sim.js).
//   Wygięcie siatki jest mocno przesadzone; planety mają je dodatkowo wzmocnione (w > m), bo inaczej nie byłoby go widać.
import * as THREE from 'three';
import { $t, DEC } from '../lang/lang.js';
import { createSound } from './sound.js';
import { step, orbits, predict } from './gravity-sim.js';

const MAX = 12;                                                         // ile mas naraz liczy shader
const CELL = 0.275, HALF = 6, SUB = 7;                                  // siatka 3D: oczko [m], oczek od środka w każdą stronę, odcinków na oczko
const SCELL = 0.0825, SHALF = 20, SSUB = 2;                             // płachta 2D
const DEPTH = 0.42;                                                     // najgłębszy lejek płachty [m] (żeby dało się sięgnąć)
const ARROW = 0.35;                                                     // strzałka: metry na 1 m/s
const YEARS_PER_S = 1, AGE0 = 20, TIME_EFFECT = 1.4;                    // sondy-bliźniaki
const PACES = [0.25, 0.5, 1, 2];
const UP = new THREE.Vector3(0, 1, 0), DEG = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// m = masa do ruchu, w = siła wygięcia siatki, soft = jak bardzo skupione (mniej = zwarty obiekt, głęboki lejek)
const DEFS = [
  { id: 'moon', name: $t('Księżyc'), note: $t('zegar: −0,001 s na rok'), R: 0.01, m: 0.00003, w: 0.0008, soft: 0.03, color: 0xc8c8c8 },
  { id: 'mars', name: 'Mars', note: $t('zegar: −0,004 s na rok'), R: 0.021, m: 0.0003, w: 0.002, soft: 0.045, color: 0xe07040 },
  { id: 'venus', name: $t('Wenus'), note: $t('zegar: −0,02 s na rok'), R: 0.026, m: 0.0005, w: 0.003, soft: 0.05, color: 0xe8c47c },
  { id: 'earth', name: $t('Ziemia'), note: $t('zegar: −0,02 s na rok'), R: 0.028, m: 0.0006, w: 0.0035, soft: 0.05, color: 0x5fa0ff },
  { id: 'neptune', name: $t('Neptun'), note: $t('zegar: −0,1 s na rok'), R: 0.034, m: 0.0008, w: 0.005, soft: 0.06, color: 0x5a7fff },
  { id: 'saturn', name: 'Saturn', note: $t('zegar: −0,2 s na rok'), R: 0.036, gap: 0.07, m: 0.001, w: 0.007, soft: 0.07, color: 0xe6d29a },
  { id: 'jupiter', name: $t('Jowisz'), note: $t('zegar: −0,6 s na rok'), R: 0.046, m: 0.0014, w: 0.01, soft: 0.08, color: 0xd9b98c },
  { id: 'sun', name: $t('Słońce'), note: $t('zegar: −66 s na rok'), R: 0.085, m: 0.045, w: 0.045, soft: 0.13, color: 0xffc850, up: true },
  { id: 'neutron', name: $t('Gwiazda neutronowa'), note: $t('czas o ok. 20% wolniej'), R: 0.03, m: 0.055, w: 0.05, soft: 0.04, color: 0x9fc0ff, up: true },
  { id: 'blackhole', name: $t('Czarna dziura'), note: $t('na horyzoncie czas staje'), R: 0.036, gap: 0.075, m: 0.075, w: 0.07, soft: 0.025, color: 0xff9a50, up: true },
  { id: 'binary', name: $t('Dwie czarne dziury'), note: $t('fale grawitacyjne'), R: 0.055, gap: 0.1, m: 0.09, w: 0.04, soft: 0.022, color: 0xffb070, up: true, binary: true },
];

const VERTEX = `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec4 uMass[${MAX}];
uniform float uSoft[${MAX}];
uniform int uCount;
uniform vec4 uWave;
uniform float uWaveAng;
uniform float uSheet;
uniform vec3 uShift, uEye;
varying float vPot;
varying float vFade;
void main() {
  vec3 p = position + uShift;
  vec3 e = p - uEye;
  // im dalej od Ciebie, tym słabsza linia – siatka „nie ma końca”
  vFade = uSheet > 0.5 ? 1.0 - smoothstep(0.75, 1.6, length(e.xz)) : 1.0 - smoothstep(0.45, 1.62, length(e));
  float pot = 0.0;
  vec3 disp = vec3(0.0);
  float sum = 0.0;
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= uCount) break;
    vec3 d = uMass[i].xyz - p;
    float m = uMass[i].w, s = uSoft[i];
    if (uSheet > 0.5) {                       // płachta: lejek (głębokość ~ potencjał grawitacyjny)
      float r2 = dot(d.xz, d.xz);
      pot += m * max(1.0 / sqrt(r2 + s * s) - 0.6, 0.0);
    } else {                                  // siatka 3D: punkty przestrzeni ściągnięte w stronę masy
      float r = length(d) + 1e-5;
      pot += m / (r + s);
      float f = 1.0 - exp(-0.75 * m / (r * (r + s)));      // jaka część drogi do masy
      disp += d * f; sum += f;
    }
  }
  disp /= max(1.0, sum);                      // kilka mas naraz: linie nie „przestrzeliwują” i się nie plączą
  if (uWave.w > 0.0) {                        // fale grawitacyjne: dwuramienna spirala rozchodząca się od pary
    vec3 q = p - uWave.xyz;
    float r = length(q.xz) + 1e-5;
    float wv = uWave.w * sin(2.0 * atan(q.z, q.x) - 2.0 * uWaveAng + r * 16.0) * smoothstep(0.06, 0.22, r) / (1.0 + r * 2.0);
    if (uSheet > 0.5) p.y += wv; else disp += vec3(q.x, 0.0, q.z) / r * wv;
  }
  if (uSheet > 0.5) p.y -= ${DEPTH.toFixed(2)} * (1.0 - exp(-pot / ${DEPTH.toFixed(2)})); else p += disp;
  vPot = pot;
  vFade *= smoothstep(0.12, 0.42, length(p - uEye));       // tuż przy oczach linie znikają
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uOpacity;
varying float vPot;
varying float vFade;
void main() {
  #include <logdepthbuf_fragment>
  float k = clamp(vPot * 1.5, 0.0, 1.0);
  vec3 c = mix(vec3(0.25, 0.55, 1.0), vec3(1.0, 0.85, 0.3), smoothstep(0.05, 0.5, k));
  c = mix(c, vec3(1.0, 0.3, 0.15), smoothstep(0.5, 1.0, k));
  gl_FragColor = vec4(c * uOpacity * (1.0 + k) * vFade, 1.0);
}`;

// h: narzędzia z main.js (chwytanie, podpisy, modele planet)
export function createGravity(h) {
  const { group, eyePos, renderer, orbitControls, grabs, startGrab, makeVisual, makeLabel, placeLabel, makeTextBoard, placeBoard, makeGlowSprite, drawMenu } = h;
  const root = new THREE.Group(); group.add(root);                      // układ pola: −z = tam, gdzie patrzyłeś przy wejściu
  const S = { sheet: false, dyn: false, arrows: true, probes: false, pace: 2, sheetY: -0.5, ang: 0, t: 0 };
  let snd = null; const sound = () => snd || (snd = createSound());
  const inv = new THREE.Matrix4(), eye = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Sphere(), _r = new THREE.Ray();
  const vec = a => _a.set(a[0], a[1], a[2]);

  // ---------- siatka ----------
  const shared = { uMass: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uSoft: { value: new Array(MAX).fill(0.1) }, uCount: { value: 0 }, uWave: { value: new THREE.Vector4() }, uWaveAng: { value: 0 } };
  function gridMesh(sheet) {
    const cell = sheet ? SCELL : CELL, n = sheet ? SHALF : HALF, sub = sheet ? SSUB : SUB, pos = [];
    for (const ax of sheet ? [0, 2] : [0, 1, 2]) for (let i = -n; i <= n; i++) for (let j = sheet ? 0 : -n; j <= (sheet ? 0 : n); j++) {
      const reach = Math.sqrt(Math.max(0, (n + 0.5) ** 2 - i * i - j * j)), k1 = Math.min(n, Math.ceil(reach));      // tylko to, co mieści się w kuli wokół Ciebie
      if (i * i + j * j > n * n) continue;
      for (let k = -k1 * sub; k < k1 * sub; k++) for (const t of [k / sub, (k + 1) / sub]) pos.push(...(ax === 0 ? [t, sheet ? 0 : i, sheet ? i : j] : ax === 1 ? [i, t, j] : [i, sheet ? 0 : j, t]).map(x => x * cell));
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.LineSegments(geo, new THREE.ShaderMaterial({ uniforms: { ...shared, uSheet: { value: sheet ? 1 : 0 }, uOpacity: { value: sheet ? 0.55 : 0.45 }, uShift: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.frustumCulled = false; root.add(m); return m;
  }
  const grid = gridMesh(false), sheet = gridMesh(true);
  const depthAt = (x, z) => {                                           // to samo co w shaderze – kule leżą w swoich lejkach
    let pot = 0; const U = shared.uMass.value, F = shared.uSoft.value;
    for (let i = 0; i < shared.uCount.value; i++) pot += U[i].w * Math.max(1 / Math.sqrt((U[i].x - x) ** 2 + (U[i].z - z) ** 2 + F[i] * F[i]) - 0.6, 0);
    return DEPTH * (1 - Math.exp(-pot / DEPTH));
  };
  const lieAt = (o, x, z) => S.sheetY - depthAt(x, z) + o.def.R * 0.8;

  // ---------- strzałki prędkości i linie torów ----------
  const shaftGeo = new THREE.CylinderGeometry(0.0022, 0.0022, 1, 8).translate(0, 0.5, 0), tipGeo = new THREE.ConeGeometry(0.0095, 0.026, 14), arrowMat = new THREE.MeshBasicMaterial({ color: 0x66e0ff }), dimMat = new THREE.MeshBasicMaterial({ color: 0x2f7f98 });
  function makeArrow() {
    const g = new THREE.Group(), shaft = new THREE.Mesh(shaftGeo, arrowMat), tip = new THREE.Mesh(tipGeo, arrowMat), knob = new THREE.Group(); g.add(shaft, tip); g.visible = false; group.add(g, knob); return { g, shaft, tip, knob };
  }
  function makeTrail(n, color, power) {
    const geo = new THREE.BufferGeometry(), c = new THREE.Color(color), col = new Float32Array(n * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setDrawRange(0, 0);
    for (let i = 0; i < n; i++) { const k = power(i / (n - 1)); col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
    const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); l.frustumCulled = false; root.add(l); return l;
  }
  const TRAIL = 220, PATH = 130;

  // ---------- obiekty ----------
  const objs = DEFS.map(def => {
    const outer = new THREE.Group(), vis = makeVisual(def.id, def.R); outer.add(vis.group); group.add(outer);
    const label = makeLabel(`${def.name} · ${def.note}`), tag = makeLabel(def.name); group.add(label, tag);
    return { def, group: outer, vis, label, tag, onShelf: true, slot: new THREE.Vector3(), angle: 0, p: [0, 0, 0], v: [0, 0, 0], m: def.m, w: def.w, R: def.R, fixed: false, k: 0, hist: [], held: false,
      arrow: makeArrow(), trail: makeTrail(TRAIL, def.color, k => k * k * 0.8), path: makeTrail(PATH, 0x66e0ff, k => 0.75 * (1 - k)), n: 0, shelfScale: Math.min(1, 0.04 / def.R) };
  });

  for (const o of objs) o.gap = o.def.gap || o.def.R;                  // skąd zaczyna się strzałka
  const field = () => objs.filter(o => !o.onShelf);

  // ---------- sondy-bliźniaki ----------
  function makeProbe(color) {
    const g = new THREE.Group(), hull = new THREE.MeshStandardMaterial({ color: 0xdfe4ec, metalness: 0.6, roughness: 0.35 }), paint = new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.4, emissive: color, emissiveIntensity: 0.25 });
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.018, 16).rotateX(-Math.PI / 2), paint); nose.position.z = -0.029;
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.04, 16).rotateX(Math.PI / 2), hull), nose);
    for (const sx of [-1, 1]) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.002, 0.012), paint); fin.position.set(sx * 0.012, 0, 0.014); g.add(fin); }
    const flame = makeGlowSprite(0x7fc0ff, 0.02, 0.9); flame.position.z = 0.026; g.add(flame);
    const outer = new THREE.Group(); outer.add(g); outer.visible = false; group.add(outer); return outer;
  }
  const probes = [[$t('Sonda A'), 0x5fb0ff, '#8fd0ff'], [$t('Sonda B'), 0xffa05f, '#ffc890']].map(([name, color, css]) => {
    const board = makeTextBoard(760, 2, css); board.sprite.visible = false; group.add(board.sprite);
    return { name, group: makeProbe(color), board, age: AGE0, rate: 1, def: { R: 0.03 } };
  });

  // ---------- półka: łuk po prawej ręce (na komputerze – na dole ekranu), górny poziom na gwiazdy i czarne dziury ----------
  const shelf = new THREE.Group(); group.add(shelf); let shelfMoves = false, shelfQ = new THREE.Quaternion();
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x2b3a63, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }), rimMat = new THREE.MeshBasicMaterial({ color: 0x6f9bff, side: THREE.DoubleSide });
  function buildShelf() {
    const vr = renderer.xr.isPresenting; for (const c of [...shelf.children]) { c.geometry.dispose(); shelf.remove(c); }
    // w goglach: dwa łuki (planety niżej, gwiazdy i czarne dziury wyżej); na komputerze: regał po prawej stronie ekranu
    const low = objs.filter(o => !o.def.up), top = objs.filter(o => o.def.up), rows = vr ? [{ r: 0.55, y: -0.5, a0: 34, da: 14, l: low }, { r: 0.7, y: -0.33, a0: 40, da: 21, l: top }]
      : [top.slice(0, 2), top.slice(2), low.slice(4), low.slice(0, 4)].map((l, i) => ({ r: 1, y: 0.2 - i * 0.18, a0: l.length === 4 ? 21 : l.length === 3 ? 22 : 24, da: l.length === 4 ? 6 : l.length === 3 ? 8.5 : 13, l }));
    for (const w of rows) {
      const pad = w.da * (vr ? 0.6 : 0.5), th0 = (90 - (w.a0 + (w.l.length - 1) * w.da + pad)) * DEG, len = ((w.l.length - 1) * w.da + 2 * pad) * DEG, d = vr ? 0.065 : 0.045;
      const plate = new THREE.Mesh(new THREE.RingGeometry(w.r - d, w.r + d, 48, 1, th0, len).rotateX(-Math.PI / 2), plateMat), rim = new THREE.Mesh(new THREE.RingGeometry(w.r - d - 0.003, w.r - d + 0.001, 48, 1, th0, len).rotateX(-Math.PI / 2), rimMat);
      plate.position.y = w.y; rim.position.y = w.y + 0.001; shelf.add(plate, rim);
      w.l.forEach((o, j) => { const a = (w.a0 + j * w.da) * DEG; o.slot.set(Math.sin(a) * w.r, w.y + o.def.R * o.shelfScale + 0.014, -Math.cos(a) * w.r); });
    }
  }
  const slotW = (o, out) => out.copy(o.slot).applyQuaternion(shelfQ).add(shelf.position);

  // ---------- komunikat i błysk zderzenia ----------
  const board = makeTextBoard(760, 1, '#ffd27a'); board.sprite.visible = false; group.add(board.sprite); let boardT = 0; const boardAt = new THREE.Vector3();
  const flash = makeGlowSprite(0xfff0c0, 0.1, 1); flash.visible = false; group.add(flash); let flashT = 0;
  function say(text, at) { board.setText([text]); boardAt.copy(at); boardT = 3.5; }

  function toShelf(o) { o.onShelf = true; o.v = [0, 0, 0]; o.m = o.def.m; o.w = o.def.w; o.n = 0; o.trail.geometry.setDrawRange(0, 0); }
  function toField(o, x, y, z) { o.onShelf = false; o.p = [x, y, z]; if (S.sheet) o.p[1] = lieAt(o, x, z); dirty = true; }
  let dirty = true, pathT = 0;

  // ---------- ustawienie ----------
  function layout() {
    const f = h.horizontalForward(); _q.setFromAxisAngle(UP, Math.atan2(-f.x, -f.z));
    root.position.copy(eyePos); root.quaternion.copy(_q); root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
    shelf.position.copy(eyePos); shelf.quaternion.copy(_q); shelfQ.copy(_q); shelfMoves = false; buildShelf();
    S.dyn = false; S.sheetY = renderer.xr.isPresenting ? -0.5 : -0.34; boardT = flashT = 0; for (const o of objs) { toShelf(o); o.k = 0; o.held = false; slotW(o, o.group.position); o.group.quaternion.copy(_q); o.group.scale.setScalar(o.shelfScale); }
    placeProbes(); dirty = true;
    if (!renderer.xr.isPresenting) focus();
  }
  const focus = () => orbitControls.target.copy(eyePos).addScaledVector(h.horizontalForward(), 0.3).addScaledVector(UP, -0.035);
  function placeProbes() {
    const f = h.horizontalForward(), r = new THREE.Vector3().crossVectors(f, UP).normalize();
    probes.forEach((q, i) => { q.group.position.copy(eyePos).addScaledVector(f, 0.55).addScaledVector(r, (i ? 1 : -1) * 0.2); q.group.position.y = eyePos.y - 0.12; q.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), r.clone().multiplyScalar(i ? 1 : -1)); q.age = AGE0; });
  }

  // ---------- polecenia (menu, klawisze, kontroler) ----------
  const act = {
    sheet() { S.sheet = !S.sheet; if (S.sheet) for (const o of objs) o.v[1] = 0; dirty = true; for (const o of objs) o.n = 0; },
    dyn() { S.dyn = !S.dyn; dirty = true; if (S.dyn) for (const o of objs) o.n = 0; },
    orbit() { const B = field(); orbits(B, S.sheet); if (!S.dyn) act.dyn(); },
    halt() { for (const o of objs) o.v = [0, 0, 0]; dirty = true; },
    arrows() { S.arrows = !S.arrows; dirty = true; },
    back() { for (const o of objs) if (!isHeld(o.group)) toShelf(o); dirty = true; },
    pace() { S.pace = (S.pace + 1) % PACES.length; },
    probes() { S.probes = !S.probes; if (S.probes) placeProbes(); },
    ages() { for (const q of probes) q.age = AGE0; },
  };
  const run = id => { act[id](); drawMenu(); };
  // wysokość płachty względem oczu [m]
  const LOW = -1.35, HIGH = 0.25, rootY = () => root.position.y - eyePos.y;
  function setHeight(y) { S.sheetY = clamp(y, LOW, HIGH) - rootY(); dirty = true; drawMenu(); }
  const height = () => S.sheetY + rootY();
  function turn(a) { _q.setFromAxisAngle(UP, a); root.position.sub(eyePos).applyQuaternion(_q).add(eyePos); root.quaternion.premultiply(_q); }
  function lift(d) { if (S.sheet) setHeight(height() + d); else root.position.y = clamp(root.position.y + d, eyePos.y - 0.8, eyePos.y + 0.8); }

  // ---------- chwytanie ----------
  const GRAB = { minScale: 1, maxScale: 1, oneHand: 'lever', single: true }, mouse = { target: null, plane: new THREE.Plane(), off: new THREE.Vector3(), moved: 0, x: 0, y: 0, obj: null };
  const isHeld = t => grabs.has(t) || mouse.target === t;
  const canArrow = o => S.arrows && !S.dyn && !o.onShelf;
  // co jest przy dłoni albo pod promieniem: { target, R, near, obj }
  function pick(origin, dir) {
    let best = null, bd = Infinity; const list = [];
    for (const o of objs) { list.push({ target: o.group, R: o.def.R * o.group.scale.x, obj: o }); if (canArrow(o)) list.push({ target: o.arrow.knob, R: 0.012, obj: o, knob: true }); }
    if (S.probes) for (const q of probes) list.push({ target: q.group, R: 0.03 });
    for (const e of list) { const d = origin.distanceTo(e.target.position) - e.R - (e.knob ? 0.01 : 0); if (d < 0.06 && d < bd) { bd = d; best = e; } }
    if (best) return { ...best, near: true };
    _r.set(origin, dir);
    for (const e of list) {
      const dist = origin.distanceTo(e.target.position), r = Math.max(e.R * 1.15, dist * (e.knob ? 0.035 : 0.03)); if (!_r.intersectSphere(_s.set(e.target.position, r), _b)) continue;
      const miss = _r.distanceToPoint(e.target.position) / r + dist * 0.15; if (miss < bd) { bd = miss; best = e; }                // najbliżej środka promienia
    }
    return best && { ...best, near: false };
  }
  function grab(ctrl, origin, dir) {
    const e = pick(origin, dir); if (!e || isHeld(e.target)) return false;
    return startGrab(e.target, ctrl, GRAB, e.near || e.knob ? null : new THREE.Vector3(0, 0, -(e.R + 0.12)));                      // z daleka – przylatuje do ręki
  }
  // mysz: przeciąganie (na komputerze); samo kliknięcie obiektu na półce wkłada go w pole
  const SPOTS = [[0.1, -0.02, -1.05], [0.4, -0.02, -1.05], [-0.28, -0.02, -1.05], [0.1, -0.02, -0.58], [0.66, -0.02, -1.05], [0.1, -0.02, -1.62], [-0.55, -0.02, -1.3], [0.45, -0.02, -1.5], [-0.2, -0.02, -1.55], [0.5, -0.02, -0.65], [-0.3, -0.02, -0.6]];
  function mouseDown(x, y, ray) {
    const e = pick(ray.origin, ray.direction); if (!e) return false;
    mouse.target = e.target; mouse.obj = e.knob ? null : e.obj || null; mouse.moved = 0; mouse.x = x; mouse.y = y;
    const n = new THREE.Vector3(0, 0, -1).transformDirection(h.camera.matrixWorld), at = e.target.position; mouse.plane.setFromNormalAndCoplanarPoint(S.sheet && !(e.obj && e.obj.onShelf) ? UP : n, at);
    ray.intersectPlane(mouse.plane, mouse.off) ? mouse.off.sub(at).negate() : mouse.off.set(0, 0, 0); return true;
  }
  function mouseMove(x, y, ray) {
    if (!mouse.target) return; mouse.moved = Math.max(mouse.moved, Math.hypot(x - mouse.x, y - mouse.y));
    if (mouse.moved > 5 && ray.intersectPlane(mouse.plane, _b) && _b.distanceTo(eyePos) < 2.6) mouse.target.position.copy(_b).add(mouse.off);
  }
  function mouseUp() {
    const o = mouse.obj, click = mouse.moved <= 5; mouse.target = mouse.obj = null; if (!o || !click || !o.onShelf) return;
    const F = field(), p = SPOTS.find(s => F.every(q => Math.hypot(q.p[0] - s[0], q.p[2] - s[2]) > o.gap + q.gap + 0.1)) || SPOTS[0]; root.updateMatrixWorld(true);
    toField(o, p[0], S.sheet ? 0 : p[1], p[2]); o.held = false; o.hist.length = 0; sound().beep(520, 0.06, 0.04);
  }

  // ---------- pętla ----------
  function update(dt) {
    S.t += dt; S.ang += dt * 5 * (S.dyn ? PACES[S.pace] : 1);
    // półka idzie za Tobą, gdy odejdziesz
    _a.set(eyePos.x, shelf.position.y, eyePos.z); const far = _a.distanceTo(shelf.position); if (far > 0.6) shelfMoves = true; if (far < 0.04) shelfMoves = false; if (shelfMoves) shelf.position.lerp(_a, Math.min(1, dt * 3));
    root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert(); eye.copy(eyePos).applyMatrix4(inv);

    // chwycone / puszczone
    for (const o of objs) {
      const held = isHeld(o.group); o.fixed = held;
      if (held) {
        slotW(o, _b); const gone = o.group.position.distanceTo(_b); if (o.onShelf && gone > 0.1) { o.onShelf = false; o.v = [0, 0, 0]; o.k = 0; }
        _a.copy(o.group.position).applyMatrix4(inv); o.p = [_a.x, _a.y, _a.z]; o.n = 0; dirty = true;
        o.hist.push([S.t, _a.x, _a.y, _a.z]); while (o.hist.length > 2 && S.t - o.hist[0][0] > 0.12) o.hist.shift();
        const a = o.hist[0], T = S.t - a[0]; o.hv = T > 0.02 ? [(_a.x - a[1]) / T, (_a.y - a[2]) / T, (_a.z - a[3]) / T] : [0, 0, 0]; o.heldT = (o.held ? o.heldT : 0) + dt;
        if (S.dyn) o.v = o.hv.slice();
      } else if (o.held) {                                              // właśnie puszczony: na półkę, w pole albo rzut
        slotW(o, _b); if (o.group.position.distanceTo(_b) < 0.13) toShelf(o);
        else if (S.dyn) { const s = Math.hypot(...o.hv), k = o.heldT < 0.45 || s < 0.05 ? 0 : Math.min(0.7, 1 / s); o.v = o.hv.map((x, i) => (S.sheet && i === 1 ? 0 : x * k)); }
        else o.v = [0, 0, 0];
        o.hist.length = 0; dirty = true; sound().beep(o.onShelf ? 380 : 520, 0.06, 0.04);
      }
      o.held = held;
    }
    // przeciąganie grotu strzałki = prędkość i kierunek
    for (const o of objs) {
      const kn = o.arrow.knob; if (!isHeld(kn)) continue; if (!canArrow(o)) continue;
      _a.copy(kn.position).applyMatrix4(inv).sub(vec2(o.p)); if (S.sheet) _a.y = 0; const l = _a.length(), s = clamp((l - o.gap - 0.045) / ARROW, 0, 1.2);
      o.v = s > 0.01 ? [_a.x / l * s, _a.y / l * s, _a.z / l * s] : [0, 0, 0]; dirty = true;
    }
    // ruch
    if (S.dyn) {
      const B = field();
      step(B, Math.min(dt, 0.05) * PACES[S.pace], S.sheet, (a, b) => {
        a.w += b.w; _b.set(...b.p).applyMatrix4(root.matrixWorld); flash.position.copy(_b); flash.userData.s = 0.12 + (a.def.R + b.def.R) * 2; flashT = 1; say($t`Zderzenie: ${b.def.name} + ${a.def.name}`, _b); sound().hit(0.45, 140, 0.7); toShelf(b); b.k = 0;
      });
      for (const o of B) if (!o.onShelf && !o.fixed && vec(o.p).distanceTo(eye) > 2.4) { say($t`${o.def.name}: poza siatką, wraca na półkę`, slotW(o, _b)); toShelf(o); }
    }
    // siła wygięcia narasta łagodnie po włożeniu
    const U = shared.uMass.value, F = shared.uSoft.value; let n = 0; shared.uWave.value.w = 0; shared.uWaveAng.value = S.ang;
    for (const o of objs) {
      o.k = clamp(o.k + (o.onShelf ? -4 : 3) * dt, 0, 1); if (o.onShelf || o.k <= 0) continue; const w = o.w * o.k * o.k * (3 - 2 * o.k), [x, y, z] = o.p;
      if (o.def.binary) {
        for (const s of [1, -1]) if (n < MAX) { U[n].set(x + Math.cos(S.ang) * o.def.R * s, y, z - Math.sin(S.ang) * o.def.R * s, w); F[n++] = o.def.soft; }
        shared.uWave.value.set(x, y, z, 0.022 * o.k);
      } else if (n < MAX) { U[n].set(x, y, z, w); F[n++] = o.def.soft; }
    }
    shared.uCount.value = n;
    // siatka wokół Ciebie (przesunięta o całe oczka; oczy są w środku oczka, a nie na linii)
    grid.visible = !S.sheet; sheet.visible = S.sheet;
    const at = x => (Math.floor(x / c) + 0.5) * c, g = S.sheet ? sheet : grid, c = S.sheet ? SCELL : CELL, sh = g.material.uniforms.uShift.value, ue = g.material.uniforms.uEye.value;
    if (S.sheet) { sheet.position.y = S.sheetY; sh.set(at(eye.x), 0, at(eye.z)); ue.set(eye.x, eye.y - S.sheetY, eye.z); }
    else { sh.set(at(eye.x), at(eye.y), at(eye.z)); ue.copy(eye); }

    // położenia, ślady, strzałki, podpisy
    for (const o of objs) {
      if (o.def.binary) o.vis.spin.rotation.y = S.ang;
      const size = o.onShelf && !o.held ? o.shelfScale : 1, sc = o.group.scale.x; o.group.scale.setScalar(sc + (size - sc) * Math.min(1, dt * 8));
      if (!o.held) {
        if (o.onShelf) { o.group.position.lerp(slotW(o, _b), Math.min(1, dt * 7)); o.group.quaternion.slerp(shelfQ, Math.min(1, dt * 5)); }
        else { if (S.sheet) o.p[1] += (lieAt(o, o.p[0], o.p[2]) - o.p[1]) * Math.min(1, dt * 12); o.group.position.copy(vec(o.p)).applyMatrix4(root.matrixWorld); }
      }
      if (o.vis.update) o.vis.update(dt, o.vis.group);
      if (S.dyn && !o.onShelf && !o.held) trail(o); o.trail.visible = !o.onShelf && o.n > 1;
      const s = o.def.R * o.group.scale.x * 1.3 + 0.012; o.label.visible = !o.onShelf; o.tag.visible = o.onShelf; placeLabel(o.onShelf ? o.tag : o.label, o.group.position, s, o.onShelf ? 1.05 : 1.3);
      arrow(o);
    }
    paths(dt); updateProbes(dt, n);
    if (flashT > 0) { flashT -= dt * 1.6; flash.visible = flashT > 0; flash.scale.setScalar(flash.userData.s * (1.6 - flashT * 0.6)); flash.material.opacity = Math.max(0, flashT); } else flash.visible = false;
    if (boardT > 0) { boardT -= dt; placeBoard(board, boardAt, 0.09, 1.8); } board.sprite.visible = boardT > 0;
  }
  const _c = new THREE.Vector3(), vec2 = a => _c.set(a[0], a[1], a[2]);

  function trail(o) {
    const A = o.trail.geometry.attributes.position, P = A.array, L = (TRAIL - 1) * 3; if (o.n && Math.hypot(P[L] - o.p[0], P[L + 1] - o.p[1], P[L + 2] - o.p[2]) < 0.008) return;
    P.copyWithin(0, 3); P[L] = o.p[0]; P[L + 1] = o.p[1]; P[L + 2] = o.p[2]; o.n = Math.min(TRAIL, o.n + 1); o.trail.geometry.setDrawRange(TRAIL - o.n, o.n); A.needsUpdate = true;
  }
  // strzałka: kierunek i długość = prędkość; grot da się złapać, gdy ciała stoją
  function arrow(o) {
    const A = o.arrow, on = S.arrows && !o.onShelf && !(S.dyn && o.held); A.g.visible = on; if (!on) return;
    const s = Math.hypot(...o.v), held = isHeld(A.knob); if (s > 0.004) _a.set(o.v[0] / s, o.v[1] / s, o.v[2] / s); else _a.set(1, 0, 0);
    if (S.dyn && s < 0.004) { A.g.visible = false; return; }
    const len = o.gap + 0.045 + s * ARROW; _a.applyQuaternion(root.quaternion);
    A.g.position.copy(o.group.position); A.g.quaternion.setFromUnitVectors(UP, _a); A.shaft.position.y = o.gap + 0.006; A.shaft.scale.y = Math.max(0.001, len - o.gap - 0.018); A.tip.position.y = len;
    A.shaft.material = A.tip.material = s > 0.004 || held ? arrowMat : dimMat; A.tip.scale.setScalar(held ? 1.35 : 1); if (!held) A.knob.position.copy(o.group.position).addScaledVector(_a, len);
  }
  // gdy ciała stoją: linia pokazuje, dokąd poleci to, czemu nadałeś prędkość
  function paths(dt) {
    pathT -= dt; const B = field(), show = S.arrows && !S.dyn && B.some(o => Math.hypot(...o.v) > 0.004); for (const o of objs) o.path.visible = show && !o.onShelf && Math.hypot(...o.v) > 0.004;
    if (!show || !dirty || pathT > 0) return; dirty = false; pathT = 0.09;
    const out = predict(B, 9, PATH, S.sheet);
    B.forEach((o, i) => { const A = o.path.geometry.attributes.position, L = out[i], n = L.length; for (let k = 0; k < n; k++) { A.array[k * 3] = L[k][0]; A.array[k * 3 + 1] = S.sheet ? lieAt(o, L[k][0], L[k][2]) : L[k][1]; A.array[k * 3 + 2] = L[k][2]; } A.needsUpdate = true; o.path.geometry.setDrawRange(0, n); });
  }
  function updateProbes(dt, n) {
    const U = shared.uMass.value, F = shared.uSoft.value;
    for (const q of probes) {
      q.group.visible = q.board.sprite.visible = S.probes; if (!S.probes) continue; _a.copy(q.group.position).applyMatrix4(inv); let pot = 0;
      for (let i = 0; i < n; i++) pot += U[i].w / (Math.hypot(_a.x - U[i].x, _a.y - U[i].y, _a.z - U[i].z) + F[i]);
      q.rate = Math.sqrt(Math.max(0, 1 - TIME_EFFECT * pot)); q.age += dt * YEARS_PER_S * q.rate; q.group.children[0].rotation.z += dt * 0.5;
      q.board.setText([$t`${q.name}: ${q.age.toFixed(1).replace('.', DEC)} lat`, $t`zegar chodzi ×${q.rate.toFixed(2).replace('.', DEC)}`]); placeBoard(q.board, q.group.position, 0.04, 2.2);
    }
  }

  // ---------- menu ----------
  const sm = 'bold 30px system-ui, sans-serif', sub = '22px system-ui, sans-serif', btn = (id, x, y, w, label, o = {}) => ({ id, label, x, y, w, h: 112, modes: [8], small: true, font: sm, subFont: sub, ...o });
  const buttons = [
    btn('reset', 18, 332, 150, 'Reset'),
    btn('stSheet', 180, 332, 300, () => (S.sheet ? $t('Płachta 2D') : $t('Siatka 3D')), { sub: () => (S.sheet ? $t('zmień na siatkę 3D') : $t('zmień na płachtę 2D')) }),
    btn('stDyn', 492, 332, 338, () => (S.dyn ? $t('❚❚ Zatrzymaj') : $t('▶ Włącz ruch')), { sub: () => (S.dyn ? $t('ciała się przyciągają (A)') : $t('teraz stoją w miejscu (A)')), active: () => S.dyn }),
    btn('stPace', 842, 332, 164, () => '×' + String(PACES[S.pace]).replace('.', DEC), { sub: $t('tempo') }),
    btn('stOrbit', 18, 456, 239, $t('Na orbity'), { sub: $t('niech krążą (B)') }),
    btn('stHalt', 267.7, 456, 239, $t('Prędkość 0'), { sub: $t('wyzeruj wszystkim') }),
    btn('stArrows', 517.3, 456, 239, () => (S.arrows ? $t('Strzałki ✓') : $t('Strzałki')), { sub: $t('kierunek i prędkość'), active: () => S.arrows }),
    btn('stBack', 767, 456, 239, $t('Na półkę'), { sub: $t('odłóż wszystko') }),
    btn('stProbes', 18, 580, 489, () => (S.probes ? $t('Schowaj sondy') : $t('Sondy-bliźniaki')), { sub: $t('dwa zegary w polu grawitacji'), active: () => S.probes }),
    btn('stAge', 517.3, 580, 489, $t('Wyzeruj wiek sond')),
    btn('stHeight', 18, 704, 988, '', { show: () => S.sheet, drag: f => setHeight(LOW + (HIGH - LOW) * f), draw(g, b) {
      const f = clamp((height() - LOW) / (HIGH - LOW), 0, 1), x0 = b.x + 30, x1 = b.x + b.w - 30, y = b.y + 80; g.font = sm; g.fillText($t`Wysokość płachty: ${Math.round((height() + eyePos.y) * 100)} cm nad podłogą`, b.x + b.w / 2, b.y + 34);
      g.fillStyle = '#1a2340'; h.roundRect(g, x0, y - 7, x1 - x0, 14, 7); g.fill(); g.fillStyle = '#7fb0ff'; h.roundRect(g, x0, y - 7, Math.max(14, (x1 - x0) * f), 14, 7); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + (x1 - x0) * f, y, 18, 0, 7); g.fill(); } }),
  ];
  const ids = { stSheet: 'sheet', stDyn: 'dyn', stPace: 'pace', stOrbit: 'orbit', stHalt: 'halt', stArrows: 'arrows', stBack: 'back', stProbes: 'probes', stAge: 'ages' };

  return { S, root, objs, probes, buttons, layout, focus, update, grab, pick, run, turn, lift, setHeight, height, mouseDown, mouseMove, mouseUp, toField,
    onButton: id => { if (!ids[id]) return false; run(ids[id]); return true; }, menuH: () => (S.sheet ? 834 : 710),
    key(e) {
      const k = e.key.toLowerCase(), m = { s: 'sheet', ' ': 'dyn', o: 'orbit', z: 'halt', v: 'arrows', p: 'back', b: 'probes', r: 'ages', t: 'pace' }[k];
      if (m) run(m); if (e.key === 'ArrowLeft') turn(0.2); if (e.key === 'ArrowRight') turn(-0.2); if (e.key === 'ArrowUp') lift(0.06); if (e.key === 'ArrowDown') lift(-0.06);
    },
    silence() { if (snd) { snd.stop(); snd = null; } mouse.target = mouse.obj = null; },
    status() { const n = field().length, [A, B] = probes; return S.probes ? $t`Sonda A: ${A.age.toFixed(1)} lat  ·  Sonda B: ${B.age.toFixed(1)} lat  ·  różnica ${Math.abs(A.age - B.age).toFixed(1)} lat`
      : n ? $t`${S.sheet ? $t('Płachta 2D') : $t('Siatka 3D')}  ·  w polu: ${n}  ·  ${S.dyn ? $t('ruch') : $t('stoją w miejscu')}` : $t('Weź obiekt z półki i włóż go w siatkę'); } };
}
