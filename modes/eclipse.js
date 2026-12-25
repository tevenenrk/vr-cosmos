// Tryb „Zaćmienie”: całkowite zaćmienie Słońca oglądane z mola w Kołobrzegu, z orbity i z daleka oraz model z cieniem.
// Cień liczy się z geometrii: z każdego punktu Ziemi, chmury i powietrza widać inną część tarczy Słońca zasłoniętą Księżycem.
import * as THREE from 'three';
import { $t } from '../lang/lang.js';
import { createEarth, REGIONS, R_EARTH, enu, ecef, sunDir, sunTransmittance } from './earth.js';
import { createKolobrzeg, SEA_Y, PIER_H } from './kolobrzeg.js';
import { createCumulus } from './cumulus.js';
import { createSound } from './sound.js';
import { createShell, drawTimeline } from './shell.js';
import { DEG, clamp, smooth, fmt, vadd, vsub, vmul, vdot, vcross, vnorm, vlen, lookQuat, row, drawInfo } from './kit.js';

const LAT = 54.2013, LON = 15.697, RS = 0.2666 * DEG, RMOON = 1737400, DM = 359.0e6, VS = 720;   // odległość Księżyca i szybkość cienia
const T0 = -4500, T1 = 4500;
export function create(ctx) {
  const { state, renderer, makeCanvas, canvasTexture, roundRect, drawMenu, eyePos } = ctx, sh = createShell(ctx), { world, keep, anchor, group } = sh, snd = createSound();
  const VIEWS = [$t('Z mola'), $t('Z orbity'), $t('Cała Ziemia'), $t('Model')], SPEEDS = [0, 1, 20, 100], SPL = ['Auto', '×1', '×20', '×100'], S = { t: -900, playing: true, speed: 0, view: 0, scope: false, filter: false, miss: 0, menuT: 0, real: 0, expo: 1, prev: 1, modelA: 0 };
  const b = enu(LAT, LON), P0 = ecef(LAT, LON, 4), toE = v => vadd(vadd(vmul(b.east, v[0]), vmul(b.up, v[1])), vmul(b.north, -v[2])), toP = v => [vdot(v, b.east), vdot(v, b.up), -vdot(v, b.north)], posE = p => vadd(P0, toE(p));
  const mPad = new THREE.Matrix3().set(b.east[0], b.up[0], -b.north[0], b.east[1], b.up[1], -b.north[1], b.east[2], b.up[2], -b.north[2]);
  const sunE = sunDir(LAT, LON, 34, 232), sunP = toP(sunE), EP = [-8752, 0, 1442.3], eyePier = [EP[0], SEA_Y + PIER_H + 1.7 - (EP[0] ** 2 + EP[2] ** 2) / (2 * R_EARTH), EP[2]];
  // cień biegnie na północny wschód; w chwili t = 0 jego środek trafia w molo
  const track = vadd(vmul(b.east, Math.sin(68 * DEG)), vmul(b.north, Math.cos(68 * DEG))), w = vnorm(vsub(track, vmul(sunE, vdot(track, sunE)))), side = vcross(sunE, w), C0 = posE(eyePier);
  const moonAt = t => vadd(vadd(C0, vmul(sunE, DM)), vadd(vmul(w, VS * t), vmul(side, S.miss)));
  const share = (P, M) => { const d = vsub(M, P), l = vlen(d), sep = vlen(vcross(vmul(d, 1 / l), sunE)), rm = RMOON / l, u = clamp((sep - (rm - RS)) / (2 * RS), 0, 1); return { f: 1 - 2 / Math.PI * (Math.acos(u) - u * Math.sqrt(1 - u * u)), sep, rm, d: vmul(d, 1 / l) }; };

  const earth = createEarth({ renderer, region: REGIONS.europa, fine: REGIONS.pomorze, clear: { lat: LAT, lon: LON, radiusKm: 28 }, ecl: true }); group.add(earth.mesh); const EU = earth.uniforms;
  const land = createKolobrzeg({ keep, aniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }); world.add(land.group); const clouds = createCumulus({ renderer, U: land.U, keep, seed: 11, count: 90, near: [], skip: (x, z) => { const dx = x - EP[0], dz = z - EP[2], l = Math.hypot(dx, dz) || 1, h = Math.hypot(sunP[0], sunP[2]); return l < 2600 || (l < 7000 && (dx * sunP[0] + dz * sunP[2]) / l / h > 0.82); } }); world.add(clouds.group);
  land.setSun(sunP); clouds.setSun(sunP); const E0 = land.U.uE.value.clone(), K0 = land.U.uSky.value.clone(), Ts0 = land.U.uTs.value.clone();
  // planety, które w czasie zaćmienia pokazują się na niebie
  const dot = (() => { const [cv, g] = makeCanvas(64, 64), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.18, 'rgba(255,255,255,.9)'); q.addColorStop(0.4, 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return keep(canvasTexture(cv)); })();
  const sideP = vnorm(vcross(sunP, [0, 1, 0])), upS = vcross(sideP, sunP), planets = [[36, 11, 'Wenus', 1], [-24, -7, 'Merkury', 0.55], [-58, -4, 'Jowisz', 0.8]].map(([x, y, name, k]) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), d = vnorm(vadd(vadd(vmul(sunP, Math.cos(x * DEG)), vmul(sideP, Math.sin(x * DEG))), vmul(upS, Math.tan(y * DEG)))); m.renderOrder = -20; world.add(m); return { m, d, k, name }; });

  // luneta: powiększona tarcza Słońca
  const LU = { uM: { value: new THREE.Vector2(3, 0) }, uK: { value: 1.03 }, uF: { value: 1 }, uFil: { value: 0 }, uT: { value: 0 }, uC: { value: 0 } };
  const lens = new THREE.Group(); anchor.add(lens); { const m = new THREE.Mesh(new THREE.CircleGeometry(0.36, 64), new THREE.ShaderMaterial({ uniforms: LU, transparent: true, depthTest: false, vertexShader: 'varying vec2 vP; void main() { vP = position.xy / 0.36 * 3.1; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform vec2 uM; uniform float uK, uF, uFil, uT, uC; varying vec2 vP;
float h(vec2 p) { p = fract(p * vec2(0.1031, 0.113)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() { float r = length(vP), a = atan(vP.y, vP.x), px = fwidth(r) + 1e-4; vec2 q = vP - uM; float qa = atan(q.y, q.x), rm = uK * (1.0 - 0.0045 * (n(vec2(qa * 9.0 + 40.0, 1.0)) + 0.6 * n(vec2(qa * 27.0 + 90.0, 4.0)) - 0.5)); float open = smoothstep(rm - px, rm + px, length(q));
  float mu = sqrt(max(1.0 - r * r, 0.0)); vec3 sun = vec3(1.0, 0.95, 0.85) * (0.35 + 0.65 * mu) * (0.94 + 0.09 * n(vP * 46.0) + 0.05 * n(vP * 21.0));
  float sp = 0.0; vec2 s1 = vP - vec2(-0.34, 0.27), s2 = vP - vec2(-0.21, 0.24), s3 = vP - vec2(0.42, -0.31); sp = max(smoothstep(0.075, 0.05, length(s1)) * 0.45 + smoothstep(0.036, 0.022, length(s1)) * 0.45, max(smoothstep(0.04, 0.02, length(s2)) * 0.6, smoothstep(0.05, 0.028, length(s3)) * 0.6)); sun *= 1.0 - sp;
  float ds = smoothstep(1.0 + px, 1.0 - px, r); vec3 c = vec3(0.0);
  float st = 0.35 + 0.9 * pow(n(vec2(a * 3.2 + 8.0, 0.4 * r)), 1.4) + 0.35 * n(vec2(a * 22.0, r * 1.2)), eq = 0.65 + 0.6 * pow(abs(cos(a - 0.35)), 2.0);
  vec3 cor = vec3(1.0, 0.98, 0.95) * (0.95 * pow(max(r, 1.0), -6.0) + 0.55 * pow(max(r, 1.0), -2.6) * st * eq) * smoothstep(0.9, 1.0, r); cor += vec3(1.0, 0.16, 0.24) * smoothstep(1.055, 1.0, r) * smoothstep(0.985, 1.0, r) * 1.3; float pr = smoothstep(0.55, 0.9, n(vec2(a * 5.0 + 3.0, 2.0))); cor += vec3(1.0, 0.2, 0.28) * pr * smoothstep(1.13, 1.02, r) * smoothstep(0.99, 1.0, r) * (0.6 + 0.6 * n(vP * 30.0));
  if (uFil > 0.5) c = sun * vec3(1.0, 0.62, 0.22) * ds * open; else { c = cor * uC * open; float bl = ds * open; c += vec3(1.0, 0.98, 0.94) * bl * 3.0; vec2 b0 = normalize(uM + 1e-5) * -1.0; float g = length(vP - b0); c += vec3(1.0, 0.97, 0.9) * smoothstep(0.0, 0.004, uF) * (min(uF * 60.0, 1.0) * 0.10 / (g * g * 6.0 + 0.02) + min(uF * 8.0, 1.0) * 1.4 * exp(-r * 0.5)); c += vec3(0.16, 0.2, 0.3) * 0.12 * (1.0 - uC); }
  c += vec3(0.02, 0.022, 0.03) * (1.0 - open) * uC; float e = smoothstep(3.1, 3.05, r); gl_FragColor = vec4(pow(1.0 - exp(-c * 1.6), vec3(1.0 / 1.5)), e); }` })); m.renderOrder = 15; const ring = new THREE.Mesh(new THREE.RingGeometry(0.357, 0.378, 64), new THREE.MeshBasicMaterial({ color: 0x20242e, depthTest: false, transparent: true })); ring.renderOrder = 16; lens.add(m, ring); }

  // model: Słońce, Księżyc, Ziemia i stożki cienia (odległości i wielkości nie w skali)
  const mod = new THREE.Group(); mod.position.set(0, -0.15, -1.75); mod.visible = false; anchor.add(mod); const mS = new THREE.Mesh(new THREE.SphereGeometry(0.3, 40, 24), new THREE.MeshBasicMaterial({ color: 0xffd98a })), hal = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffb050, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); hal.scale.setScalar(1.5); mS.position.x = hal.position.x = -1.15;
  const mU = { uM: { value: new THREE.Vector3() }, uE: { value: new THREE.Vector3(0.85, 0, 0) }, uS: { value: new THREE.Vector3(-1.15, 0, 0) }, uTex: { value: keep(new THREE.TextureLoader().load('textures/earth/earth_color_2k.jpg')) } }, RE_ = 0.17, RM_ = 0.05, RS_ = 0.3, mE = new THREE.Mesh(new THREE.SphereGeometry(RE_, 64, 40), new THREE.ShaderMaterial({ uniforms: mU, vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vU; varying vec3 vP, vN2; void main() { vU = uv; vec3 p = mat3(modelMatrix) * position; vN2 = normalize(p); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`, fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform mat3 uR; uniform vec3 uM, uE, uS; uniform sampler2D uTex; varying vec2 vU; varying vec3 vP; void main() {
#include <logdepthbuf_fragment>
vec3 q = uR * vP, P = q + uE, n = normalize(q), l = normalize(uS - P), m = uM - P; float d = max(dot(n, l), 0.0), sep = length(cross(normalize(m), l)), rs = ${RS_} / length(uS - P), rm = ${RM_} / length(m), k = dot(m, l) > 0.0 ? smoothstep(max(rs - rm, 0.0) * 0.0 + abs(rm - rs), rm + rs, sep) : 1.0; vec3 c = texture2D(uTex, vU).rgb; gl_FragColor = vec4(c * (0.06 + 1.15 * d * mix(rm > rs ? 0.0 : 1.0 - rm * rm / rs / rs, 1.0, k)), 1.0); }` })); mU.uR = { value: new THREE.Matrix3() }; mE.position.x = 0.85;
  const mM = new THREE.Mesh(new THREE.SphereGeometry(RM_, 32, 20), new THREE.MeshLambertMaterial({ map: new THREE.TextureLoader().load('textures/2k_moon.jpg') })), ml = new THREE.PointLight(0xfff0d8, 6, 0, 1.2); ml.position.x = -1.15; const cone = (c, o) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false })); m.frustumCulled = false; m.renderOrder = 3; mod.add(m); return m; }, umb = cone(0x05070f, 0.8), pen = cone(0x7f98dc, 0.17); umb.renderOrder = 4; mod.add(mS, hal, mE, mM, ml);
  const orbL = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x5a70a8, transparent: true, opacity: 0.7 })); mod.add(orbL);
  const setCone = (m, a, ra, c, rb) => { const n = 40, p = [], f = vnorm(vsub(c, a)), s = vnorm(vcross(f, [0, 1, 0.01])), u = vcross(s, f); for (let i = 0; i < n; i++) for (const [i2, e] of [[i, 0], [i + 1, 0], [i, 1], [i + 1, 0], [i + 1, 1], [i, 1]]) { const an = i2 / n * Math.PI * 2, r = e ? rb : ra, o = e ? c : a; p.push(...vadd(o, vadd(vmul(s, Math.cos(an) * r), vmul(u, Math.sin(an) * r)))); } m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); m.geometry.attributes.position.needsUpdate = true; };
  function updateModel(dt) {
    if (S.playing) S.modelA += dt * 0.16 * (S.speed || 1) ** 0.4; const R = 0.62, tilt = S.miss ? 0.2 : 0, a = S.modelA + Math.PI, E = [0.85, 0, 0], at = q => vadd(E, [Math.cos(q) * R, tilt * R * Math.cos(q), Math.sin(q) * R]), M = at(a); mM.position.set(...M); mU.uM.value.set(...M); if (S.playing) mE.rotation.y += dt * 0.5; mE.rotation.z = 0.4; mE.updateMatrix(); mU.uR.value.setFromMatrix4(mE.matrix);
    const pts = []; for (let i = 0; i < 96; i++) pts.push(...at(i / 96 * 6.2832)); orbL.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const So = [-1.15, 0, 0], ax = vnorm(vsub(M, So)), D = vlen(vsub(M, So)), Lu = RM_ * 0.92 * D / (RS_ - RM_) * 1.9; setCone(umb, M, RM_ * 0.99, vadd(M, vmul(ax, Lu)), 0.004); setCone(pen, M, RM_, vadd(M, vmul(ax, 1.0)), RM_ + (RM_ + RS_) / D * 1.0);
    const off = vlen(vcross(vsub(E, M), ax)); S.modelHit = vdot(vsub(E, M), ax) > 0 ? off < RE_ ? 2 : off < RE_ + RM_ + (RM_ + RS_) / D * R ? 1 : 0 : -1;
  }

  const EVENTS = [{ t: -4350, bar: $t('Początek') }, { t: -96, bar: $t('Ciemność') }, { t: 96, bar: $t('Koniec ciemności') }, { t: 4350, bar: $t('Koniec') }], f = t => 0.5 + 0.5 * Math.sign(t) * (Math.abs(t) < 200 ? 0.4 * Math.abs(t) / 200 : 0.4 + 0.6 * (Math.abs(t) - 200) / 4300), fi = q => { const u = Math.abs(q - 0.5) * 2; return Math.sign(q - 0.5) * (u < 0.4 ? u / 0.4 * 200 : 200 + (u - 0.4) / 0.6 * 4300); };
  const auto = t => { const a = Math.abs(t); return S.view === 1 || S.view === 2 ? (a > 2600 ? 150 : 45) : a < 100 ? 4 : a < 125 ? 1.6 : a < 200 ? 6 : a < 900 ? 40 : 150; };
  const seek = t => { S.t = clamp(t, T0, T1); drawMenu(); }; let cur = { f: 1, sep: 1, rm: 0.005 }, temp = 0;
  function update(dt) {
    dt = Math.min(dt, 0.1); S.real += dt; const model = S.view === 3; if (S.playing && !model) { S.t += dt * (S.speed || auto(S.t)); if (S.t >= T1) { S.t = T1; S.playing = false; drawMenu(); } }
    mod.visible = model; earth.mesh.visible = !model; world.visible = !model; lens.visible = S.scope && S.view === 0; const M = moonAt(S.t); let pos, at, up = [0, 1, 0];
    if (model) { updateModel(dt); S.menuT -= dt; if (S.menuT <= 0) { S.menuT = 0.3; drawMenu(); } snd.noise('morze', 0, 300); sh.look([0, 0, 0], new THREE.Quaternion()); return; }
    if (S.view === 0) { pos = eyePier; const h = vnorm([sunP[0], 0, sunP[2]]); at = vadd(pos, h); }
    else if (S.view === 1) { pos = toP(vsub(ecef(47.2, 6.5, 780000), P0)); at = toP(vsub(ecef(54.2, 15.0, 0), P0)); up = vnorm(toP(ecef(47.2, 6.5))); }
    else { pos = toP(vsub(ecef(38, -2, 13e6), P0)); at = toP(vmul(P0, -1)); up = toP([0, 0, 1]); }
    const q = lookQuat(pos, at, up); if (S.view === 1) { q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 9 * DEG)); } sh.look(pos, q);
    const iw = new THREE.Matrix4().copy(world.matrixWorld).invert(), w2e = new THREE.Matrix3().copy(mPad).multiply(new THREE.Matrix3().setFromMatrix4(iw)), eyeE = posE(sh.eye), eyeH = vlen(eyeE) - R_EARTH; earth.update(eyePos, eyeE, w2e, sunE);
    const c = share(eyeE, M); cur = S.view === 0 ? c : share(C0, M); EU.uMoonP.value.set(...M); EU.uEcl.value.set(RS, c.rm, 0, 0); const ground = S.view === 0;
    // „oko”: w ciemności otwiera się powoli, a gdy Słońce wraca – szybko się przymyka
    const day = 1.05 * (1 - 0.68 * smooth(9000, 55000, eyeH)), want = ground ? Math.min(day / Math.max(c.f, 1e-4) ** 0.72, 130) : day; S.expo = dt > 0 && Math.abs(Math.log(want / S.expo)) < 6 ? S.expo * Math.exp(Math.log(want / S.expo) * (1 - Math.exp(-dt * (want > S.expo ? 1.6 : 6)))) : want;
    EU.uExposure.value = S.expo; EU.uStars.value = ground ? 0.035 * smooth(0.02, 0, c.f) : 1; const dk = ground ? smooth(0.004, 0, c.f) : 0; EU.uEcl.value.z = 1.0 / Math.max(S.expo, 1) * 1.3 * dk; EU.uEcl.value.w = ground ? 9 * Math.min(1, c.f * 40) / Math.max(S.expo, 1) * smooth(0, 0.0006, c.f) : 0; EU.uNight.value = ground ? 0.04 : 1;
    const g = share(posE([0, 0, 0]), M).f; land.U.uE.value.copy(E0).multiplyScalar(g); land.U.uSky.value.copy(K0).multiplyScalar(g * 0.9988 + 0.0012); land.U.uTs.value.copy(Ts0).multiplyScalar(g * 0.9988 + 0.0012); land.U.uAirK.value = g * 0.9988 + 0.0012; land.U.uDark.value = 0.02 * smooth(0.012, 0, g);
    const kC = ground ? 1 : 0; clouds.update(dt, sh.eye, kC); EU.uClear.value.w = 28000 / R_EARTH * Math.max(kC, 0.001); const cov = land.update(dt, sh.eye, eyeH - SEA_Y, S.expo); land.U.uShadowK.value *= smooth(0, 0.2, g); earth.setDepth(!cov); EU.uNoDepthNear.value = land.group.visible ? 15500 : 0; earth.tune(dt);
    for (const p of planets) { p.m.position.set(...vadd(sh.eye, vmul(p.d, 40000))); p.m.scale.setScalar(40000 * 0.013 * p.k); p.m.material.opacity = ground ? dk * 0.95 * p.k : 0; p.m.visible = p.m.material.opacity > 0.01; }
    // luneta wisi przed oczami, trochę obok Słońca
    if (lens.visible) { const e1 = vnorm(vcross(sunE, b.up)), e2 = vcross(e1, sunE), d = vsub(c.d, vmul(sunE, vdot(c.d, sunE))); LU.uM.value.set(vdot(d, e1) / RS, vdot(d, e2) / RS); LU.uK.value = c.rm / RS; LU.uF.value = c.f; LU.uC.value = smooth(0.0015, 0, c.f); LU.uFil.value = S.filter ? 1 : 0; lens.position.set(-0.55, 0.42, -1.15); lens.lookAt(anchor.getWorldPosition(new THREE.Vector3())); }
    temp += (-(1 - g) * 6 - temp) * (1 - Math.exp(-dt * (S.speed || auto(S.t)) / 900)); if (S.playing === false && dt === 0) temp = -(1 - g) * 5;
    snd.noise('morze', ground ? 0.045 * (0.75 + 0.25 * Math.sin(S.real * 0.7)) : 0, 420); if (ground && S.playing && c.f > 0.2 && Math.random() < dt * 0.5) for (let i = 0; i < 3; i++) snd.beep(1500 + 500 * Math.random(), 0.09, 0.012, 'sine', i * 0.14); if (ground && S.playing && S.prev > 0.0002 && c.f <= 0.0002) snd.beep(330, 1.4, 0.05); S.prev = c.f;
    S.menuT -= dt; if (S.playing && S.menuT <= 0) { S.menuT = 0.25; drawMenu(); }
  }
  function say() {
    const c = cur, t = S.t; if (S.view === 3) return S.miss ? $t('Orbita Księżyca jest pochylona. Dlatego jego cień zwykle przechodzi nad Ziemią albo pod nią i zaćmienia nie ma.') : S.modelHit === 2 ? $t('Czubek ciemnego stożka dotyka Ziemi. Tylko w tej małej plamce Słońce znika całe – dookoła widać je nadgryzione.') : $t('Księżyc krąży wokół Ziemi. Gdy stanie dokładnie między nią a Słońcem, rzuci na nią cień.');
    if (S.view === 1) return $t`Ciemna plama to cień Księżyca. Ma około 130 km szerokości i pędzi ponad 2 tysiące km/h – szybciej niż samolot pasażerski.`;
    if (S.view === 2) return $t('Cień Księżyca to mała ciemna plamka. Dookoła niej jest szeroki półcień, w którym Słońce widać tylko częściowo.');
    if (S.miss) return $t('Tym razem środek cienia przechodzi obok. Widać tylko zaćmienie częściowe – niebo prawie nie ciemnieje, nawet gdy zostaje mały sierp.');
    if (c.f <= 0.0004) return $t('Korona Słońca! To gorące, rzadkie gazy wokół niego. Na co dzień giną w jego blasku. Dookoła horyzontu widać poranek i wieczór naraz.');
    if (Math.abs(t) < 130 && c.f < 0.012) return $t('Diamentowy pierścień: ostatni promień Słońca przeciska się między górami na brzegu Księżyca.');
    if (t < 0) return c.f > 0.999 ? $t('Za chwilę Księżyc zacznie zasłaniać Słońce. W prawdziwym życiu patrz tylko przez specjalne okulary!') : c.f > 0.35 ? $t('Księżyc zakrywa coraz więcej, a jest prawie tak jasno jak zwykle. Oko samo się dostosowuje.') : $t('Światło robi się dziwne i srebrne, jest chłodniej. Spójrz na morze – z zachodu nadciąga cień.');
    return c.f < 0.999 ? $t('Słońce wraca. Następne całkowite zaćmienie w Polsce będzie dopiero w październiku 2135 roku.') : $t('Koniec zaćmienia.');
  }
  function bar(g, bb) { if (S.view === 3) return drawInfo(g, bb, $t('Skąd się bierze zaćmienie?'), '', $t('Wielkości i odległości w tym modelu są zmienione, żeby wszystko się zmieściło.')); const m = Math.abs(S.t); drawTimeline(g, bb, { t: S.t, f, line: `${S.t < 0 ? '−' : '+'}${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}  ·  ` + $t`zasłonięte ${fmt((1 - cur.f) * 100, cur.f < 0.02 && cur.f > 0 ? 1 : 0)}% Słońca` + (S.view === 0 ? '  ·  ' + $t`${fmt(20 + temp, 0)} °C` : ''), events: EVENTS, roundRect }); }
  const gr = () => S.view === 0, buttons = [
    { id: 'ecBar', draw: bar, drag: q => { if (S.view !== 3) seek(fi(q)); }, x: 18, y: 332, w: 988, h: 112 }, { id: 'ecSay', draw: (g, bb) => drawInfo(g, bb, S.view === 0 ? $t('Molo w Kołobrzegu') : VIEWS[S.view], '', say()), x: 18, y: 456, w: 988, h: 132 },
    ...row(600, 100, [{ id: 'ecPlay', k: 1.5, label: () => (S.playing ? $t('❚❚ Pauza') : S.t >= T1 ? $t('⟲ Jeszcze raz') : $t('▶ Start')) }, ...SPEEDS.map((v, i) => ({ id: 'ecSpd' + i, k: 0.75, label: SPL[i], active: () => S.speed === v })), { id: 'ecSkip', k: 1.5, label: $t('Do ciemności ⏭'), sub: 'K' }]),
    ...row(712, 100, [...VIEWS.map((v, i) => ({ id: 'ecView' + i, label: v, active: () => S.view === i })), { id: 'ecScope', label: () => (S.scope ? $t('Luneta ✓') : $t('Luneta')), show: gr, active: () => S.scope }, { id: 'ecFil', label: $t('Filtr'), show: gr, active: () => S.filter }, { id: 'ecMiss', label: () => (S.miss ? $t('Częściowe') : $t('Całkowite')), sub: $t('zmień'), active: () => !!S.miss }]),
  ];
  function setView(v) { S.view = v; S.expo = 1; drawMenu(); }
  function onButton(id) { if (id === 'ecPlay') { if (S.t >= T1) S.t = T0; S.playing = !S.playing; } else if (id.startsWith('ecSpd')) { S.speed = SPEEDS[+id.slice(5)]; S.playing = true; } else if (id.startsWith('ecView')) setView(+id.slice(6)); else if (id === 'ecSkip') { if (S.view === 3) S.modelA = -0.35; else S.t = -125; S.playing = true; } else if (id === 'ecScope') S.scope = !S.scope; else if (id === 'ecFil') { S.filter = !S.filter; S.scope = true; } else if (id === 'ecMiss') S.miss = S.miss ? 0 : 1.15e6; drawMenu(); }
  update(0);
  return { group, buttons, menuH: 824, layout: sh.layout, focus: sh.focus, update, onButton, hint: $t('A: pauza · B: widok · X: luneta · prawa gałka ◀ ▶ przewiń czas'), status: () => `${VIEWS[S.view]}` + (S.view < 3 ? ' · ' + $t`zasłonięte ${fmt((1 - cur.f) * 100, 0)}% Słońca` : ''),
    onControllerButton(h, i, k) { if (h === 'left') { if (i === k.A) onButton('ecScope'); return; } if (i === k.A) onButton('ecPlay'); if (i === k.B) setView((S.view + 1) % 4); },
    stick(ctrl, dt, ax) { const gp = ctrl.userData.inputSource && ctrl.userData.inputSource.gamepad; if (!gp || gp.axes.length <= ax.y || ctrl.userData.handedness !== 'right') return; const x = gp.axes[ax.y - 1]; if (Math.abs(x) > ax.dead) seek(fi(clamp(f(S.t) + x * dt * 0.08, 0, 1))); },
    onKey(e) { const k = e.key.toLowerCase(); if (e.key === ' ') onButton('ecPlay'); else if (k === 'v') setView((S.view + 1) % 4); else if (k === 'k') onButton('ecSkip'); else if (k === 'l') onButton('ecScope'); else if (k === 'f') onButton('ecFil'); else if (e.key === 'ArrowLeft') seek(fi(clamp(f(S.t) - 0.01, 0, 1))); else if (e.key === 'ArrowRight') seek(fi(clamp(f(S.t) + 0.01, 0, 1))); },
    debug: { S, anchor, world, sunP, earth, land }, dispose() { snd.stop(); land.dispose(); earth.dispose(); sh.dispose(); } };
}
