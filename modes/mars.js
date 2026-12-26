// Tryb „Mars”: wejście w atmosferę, spadochron, lądowanie na silnikach, spacer i jazda łazikiem, burza pyłowa, wiry i niebieski zachód Słońca.
import * as THREE from 'three';
import { $t } from '../lang/lang.js';
import { computeFlight } from './mars-flight.js';
import { createMarsGround, noiseTexture, AIR } from './mars-ground.js';
import { createCraft } from './mars-craft.js';
import { createRover, createDrive } from './rover.js';
import { createSound } from './sound.js';
import { createShell, createWalker, drawTimeline } from './shell.js';
import { DEG, clamp, smooth, fmt, fmtKm, fmtT, vadd, vsub, vmul, vnorm, vlen, lookQuat, quatFromBasis, row, drawInfo, mulberry, builder } from './kit.js';

const G = 3.71, RM = 3389500;
export function create(ctx, opt = {}) {          // opt.mission: etap 3 i 4 misji (mars-mission.js) – zaczynamy w kabinie
  const { state, renderer, makeCanvas, canvasTexture, roundRect, drawMenu, orbitControls } = ctx, sh = createShell(ctx), { world, keep, anchor, group } = sh;
  const F = computeFlight(), EV = F.ev, snd = createSound(), Y = new THREE.Vector3(0, 1, 0), VIEWS = [$t('Kabina'), $t('Z boku'), $t('Spod osłony'), $t('Z gruntu')], SPEEDS = [0, 1, 4, 12], SPL = ['Auto', '×1', '×4', '×12'];
  const S = { t: 0, playing: true, speed: 0, view: opt.mission ? 0 : 1, mode: 'fly', storm: 0, stormOn: false, front: null, sunset: 0, sunT: 0, rate: 1, menuT: 0, hudT: 0, real: 0, brake: false, stickY: 0, seenDevil: 0, avg: 0, ang: 0.8 };
  const noiseTex = keep(noiseTexture()), marsTex = keep(new THREE.TextureLoader().load('textures/2k_mars.jpg')); marsTex.wrapS = THREE.RepeatWrapping; marsTex.anisotropy = 4;
  const gr = createMarsGround({ world, keep, noiseTex, marsTex }), { heightAt, U } = gr;
  const sun = new THREE.DirectionalLight(0xffeedd, 2.4), hemi = new THREE.HemisphereLight(0xd9a983, 0x9c5a36, 1); world.add(sun, sun.target, hemi);
  const mat = keep(gr.airy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));

  // ------------------------------------------------ lądownik, łazik, kamienie
  const craft = createCraft({ mat, keep }); world.add(craft.g); const cs = craft.casters.map(m => ({ m, s: gr.shadowOf(m.geometry) }));
  const rover = createRover({ mat, keep, accent: '#2f7fb8' }), drive = createDrive(rover, heightAt); world.add(rover.g); drive.vmax = 6.5; drive.power = 3200;
  const park = () => { drive.place(9, 7, 0.6); drive.update(1, G); }; const rs = [rover.body, ...rover.wheels.map(w => w.m)].map(m => ({ m, s: gr.shadowOf(m.geometry) }));
  const manG = builder(); manG.cyl('#fff', 0.25, 0.22, 0.75, 0, 1.15, 0).ball('#fff', 0.19, 0, 1.68, 0).box('#fff', 0.42, 0.6, 0.25, 0, 1.2, 0.26).cyl('#fff', 0.09, 0.08, 0.8, -0.12, 0.42, 0).cyl('#fff', 0.09, 0.08, 0.8, 0.12, 0.42, 0).cyl('#fff', 0.07, 0.06, 0.7, -0.33, 1.1, 0).cyl('#fff', 0.07, 0.06, 0.7, 0.33, 1.1, 0); const manS = gr.shadowOf(keep(manG.geo()));
  {
    const R = mulberry(7), v = [], N = 2300; for (let k = 0; k < 3; k++) { const g = new THREE.IcosahedronGeometry(1, k < 2 ? 1 : 0), p = g.attributes.position; const f = new Map(); for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map(x => x.toFixed(3)).join(); if (!f.has(key)) f.set(key, 0.68 + 0.5 * R()); const s = f.get(key); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.7, p.getZ(i) * s); } g.computeVertexNormals(); v.push(g); }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), rm = keep(gr.airy(new THREE.MeshLambertMaterial({ color: 0xffffff })));
    const smat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uSun, uEye; varying vec2 vU; varying float vF; void main() { vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float r = length(instanceMatrix[0].xyz); vec2 d = -normalize(uSun.xz); float L = clamp(0.6 * length(uSun.xz) / max(uSun.y, 0.06), 0.0, 9.0); vec2 o = d * (position.z + 0.5) * r * (L + 1.0) + vec2(-d.y, d.x) * position.x * 1.7 * r; vU = vec2(position.x * 2.0, position.z * 2.0);
vec3 p = c.xyz + vec3(o.x, 0.0, o.y); p.y += dot(o, instanceMatrix[1].xz) / max(instanceMatrix[1].y, 0.3) * -1.0 + 0.02; vF = exp(-(0.0015 + uB_y()) * distance(p, uEye)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
#include <logdepthbuf_vertex>
}`.replace('void main', 'uniform vec2 uB; float uB_y() { return uB.y; } void main'), fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uDir; varying vec2 vU; varying float vF; void main() {
#include <logdepthbuf_fragment>
gl_FragColor = vec4(0.09, 0.045, 0.025, smoothstep(1.0, 0.6, length(vU)) * 0.72 * vF * clamp(uDir * 1.4, 0.0, 1.0)); }` });
    const list = [[], [], []], nor = new THREE.Vector3();
    for (let i = 0; i < N; i++) { const near = i < 1700, r = near ? 5 + 130 * R() ** 0.7 : 100 + 1200 * R(), a = R() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r, s = near ? 0.025 + 0.4 * R() ** 7 : 0.25 + 1.9 * R() ** 4; if (Math.hypot(x - 9, z - 7) < 3.5) continue; const y = heightAt(x, z), e = 1; nor.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); list[s < 0.13 ? 2 : i % 2].push([x, y + s * 0.12, z, s, R() * 6.283, 0.75 + 0.5 * R(), nor.clone(), y]); }
    list.forEach((l, k) => { const M = new THREE.InstancedMesh(v[k], rm, l.length), Q = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), smat, l.length); l.forEach((o, i) => { q.setFromAxisAngle(Y, o[4]); M.setMatrixAt(i, m4.compose(new THREE.Vector3(o[0], o[1], o[2]), q, new THREE.Vector3(o[3], o[3], o[3]))); M.setColorAt(i, c.setRGB(0.24 * o[5], 0.145 * o[5], 0.1 * o[5])); Q.setMatrixAt(i, m4.compose(new THREE.Vector3(o[0], o[7], o[2]), q.setFromUnitVectors(Y, o[6]), new THREE.Vector3(o[3], o[3], o[3]))); }); M.frustumCulled = Q.frustumCulled = false; Q.renderOrder = -89; world.add(M, Q); });
  }
  // ślady kół i butów
  const stamp = (w, h, paint, op, n) => { const [cv, g] = makeCanvas(32, 48); g.fillStyle = '#000'; g.fillRect(0, 0, 32, 48); paint(g); const m = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0x1c0d06, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, alphaMap: keep(canvasTexture(cv)) }), n); m.count = 0; m.frustumCulled = false; m.renderOrder = -88; world.add(m); let k = 0; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), nn = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    return { add(x, z, yaw) { nn.set(heightAt(x - 0.3, z) - heightAt(x + 0.3, z), 0.6, heightAt(x, z - 0.3) - heightAt(x, z + 0.3)).normalize(); m.setMatrixAt(k++ % n, m4.compose(p.set(x, heightAt(x, z) + 0.015, z), q.setFromUnitVectors(Y, nn).multiply(q2.setFromAxisAngle(Y, yaw)), one)); m.count = Math.min(k, n); m.instanceMatrix.needsUpdate = true; }, clear() { k = 0; m.count = 0; } }; };
  const tyre = stamp(0.24, 0.36, g => { g.fillStyle = '#777'; g.fillRect(2, 0, 28, 48); g.strokeStyle = '#fff'; g.lineWidth = 5; for (let y = 0; y < 48; y += 12) { g.beginPath(); g.moveTo(3, y + 6); g.lineTo(29, y + 6); g.stroke(); } }, 0.5, 2600), boot = stamp(0.15, 0.34, g => { g.fillStyle = '#ddd'; g.beginPath(); g.ellipse(16, 14, 12, 13, 0, 0, 7); g.ellipse(16, 38, 9, 9, 0, 0, 7); g.fill(); g.fillRect(9, 14, 14, 22); }, 0.55, 260);

  // ------------------------------------------------ pył: obłoczki, unoszony piasek, wiry, ściana burzy
  const NP = 260, pA = new Float32Array(NP * 4), pB = new Float32Array(NP * 4), pg = new THREE.BufferGeometry(); let pi = 0; const pV = Array.from({ length: NP }, () => ({ l: 0, L: 1, v: [0, 0, 0], g: 0 }));
  pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3)); pg.setAttribute('a', new THREE.BufferAttribute(pA, 4)); pg.setAttribute('b', new THREE.BufferAttribute(pB, 4));
  const puffs = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 a, b; varying float vA; void main() { vA = b.x; vec4 mv = modelViewMatrix * vec4(a.xyz, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(a.w * projectionMatrix[1][1] * 600.0 / max(-mv.z, 0.3), 0.0, 420.0); if (vA <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#include <logdepthbuf_vertex>
}`, fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}
uniform float uAmb; varying float vA; void main() {
#include <logdepthbuf_fragment>
vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; vec3 c = vec3(0.50, 0.29, 0.17) * (uDir * 1.1 * max(uSun.y + 0.2, 0.1) * (1.0 - 0.3 * p.y) + uAmb * 0.9); gl_FragColor = vec4(toneM(c), vA * (1.0 - r) * (1.0 - r)); }` })); puffs.frustumCulled = false; puffs.renderOrder = 5; world.add(puffs);
  const puff = (p, v, size, life, al, gv = 0.4) => { const i = pi = (pi + 1) % NP; pV[i] = { l: life, L: life, v, g: gv, s: size, al, gy: heightAt(p[0], p[2]) }; pA.set([p[0], p[1], p[2], size], i * 4); };
  const wind = () => [-(3 + 24 * S.storm), 0, 5 * S.storm];
  function updatePuffs(dt) { const w = wind(); for (let i = 0; i < NP; i++) { const q = pV[i], k = i * 4; if (q.l <= 0) { pB[k] = 0; continue; } q.l -= dt; const u = 1 - q.l / q.L, dr = Math.exp(-dt * 1.6); for (let j = 0; j < 3; j++) { q.v[j] = w[j] * 0.5 + (q.v[j] - w[j] * 0.5) * dr; } q.v[1] -= q.g * dt; for (let j = 0; j < 3; j++) pA[k + j] += q.v[j] * dt; if (pA[k + 1] < q.gy + 0.05) { pA[k + 1] = q.gy + 0.05; q.v[1] *= 0.3; } pA[k + 3] = q.s * (1 + 3.2 * Math.sqrt(u)); pB[k] = q.al * Math.min(1, u * 12) * (1 - u); } pg.attributes.a.needsUpdate = pg.attributes.b.needsUpdate = true; }
  // smugi niesionego pyłu wokół oczu (pudełko 24 m, które się zawija)
  const sandU = { ...U, uW: { value: new THREE.Vector3() }, uK: { value: 0 } }, sand = (() => { const n = 900, p = [], e = [], R = mulberry(3); for (let i = 0; i < n; i++) { const q = [R() * 24, R() ** 1.7 * 14, R() * 24]; for (const s of [0, 1]) { p.push(...q); e.push(s); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(e, 1)); const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: sandU, transparent: true, depthWrite: false, vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute float e; uniform vec3 uW, uEye; uniform float uTime, uK; varying float vA; void main() { vec3 p = position + uW * uTime * (0.7 + 0.6 * fract(position.x * 7.3)); p.y = position.y + 0.5 * sin(uTime * 2.0 + position.x); vec3 c = vec3(uEye.x, 0.0, uEye.z); p.xz = mod(p.xz - c.xz, 24.0) - 12.0 + c.xz; p.y += uEye.y - 2.5; p += uW * e * 0.028; float d = distance(p, uEye); vA = uK * smoothstep(12.0, 6.0, d) * smoothstep(0.5, 1.6, d); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
#include <logdepthbuf_vertex>
}`, fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
varying float vA; void main() {
#include <logdepthbuf_fragment>
gl_FragColor = vec4(0.72, 0.46, 0.3, vA); }` })); m.frustumCulled = false; m.renderOrder = 6; world.add(m); return m; })();
  const DUSTV = `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vU; varying vec3 vP, vNn; uniform float uTime; `, DUSTF = `#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}
uniform sampler2D uN; uniform float uAmb, uTime; varying vec2 vU; varying vec3 vP, vNn;\n`;
  // wir pyłowy: trzy obracające się, rozszerzające ku górze płaszcze
  const devils = [[340, -420, 1], [-760, 260, 1.5], [900, 500, 0.8]].map(([x, z, s], i) => { const g = new THREE.Group(), u = { ...U, uS: { value: i * 3.3 }, uV: { value: 1 } }; for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(1, 1, 1, 26, 22, true).translate(0, 0.5, 0)), new THREE.ShaderMaterial({ uniforms: { ...u, uL: { value: k } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: DUSTV + `uniform float uS, uL; void main() { vU = uv; float h = uv.y; vec3 p = position; float r = (5.0 + uL * 4.0) * (0.55 + 1.9 * pow(h, 0.7)) + 7.0 * exp(-h * 40.0) * uL; p.xz *= r; p.x += (sin(h * 5.0 + uTime * 0.5 + uS) * 9.0 + 24.0 * h * h) * h * 1.4; p.z += cos(h * 4.0 - uTime * 0.4 + uS) * 9.0 * h; p.y *= 260.0; vNn = normalize(mat3(modelMatrix) * vec3(position.x, 0.0, position.z)); vec4 w = modelViewMatrix * vec4(p, 1.0); vP = w.xyz; vNn = normalize(normalMatrix * vec3(position.x, 0.0, position.z)); gl_Position = projectionMatrix * w;
#include <logdepthbuf_vertex>
}`, fragmentShader: DUSTF + `uniform float uL, uS, uV; void main() {
#include <logdepthbuf_fragment>
float n = texture2D(uN, vec2(vU.x * 2.0 + uTime * (0.55 - 0.13 * uL) + vU.y * 1.4, vU.y * 3.0 - uTime * 0.1 + uS)).r, m = texture2D(uN, vec2(vU.x - uTime * 0.3, vU.y * 1.1 + uL * 0.3)).a; float f = abs(dot(normalize(vNn), normalize(vP))); float a = smoothstep(0.2, 0.7, n * 0.7 + m * 0.5) * smoothstep(0.0, 0.75, f) * pow(1.0 - vU.y, 0.8) * (0.75 - 0.13 * uL) + 0.25 * exp(-vU.y * 30.0) * f; vec3 c = vec3(0.60, 0.38, 0.24) * (uDir * 0.75 * max(uSun.y + 0.25, 0.1) + uAmb); gl_FragColor = vec4(toneM(airOver(c, vec3(0.0, 0.1, 0.0) - 0.0 * vP, uEye.y, uEye.y + vU.y * 200.0, length(vP))), a * uV); }` })); m.frustumCulled = false; m.renderOrder = 3; g.add(m); } g.scale.setScalar(s); world.add(g); return { g, x, z, s, a: i * 2, u }; });
  // ściana nadciągającej burzy
  const wallU = { ...U, uD: { value: 5000 }, uV: { value: 1 } }, wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 120, 26), new THREE.ShaderMaterial({ uniforms: wallU, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: DUSTV + `uniform float uD; uniform sampler2D uN; void main() { vU = vec2(uv.x, uv.y); float s = (uv.x - 0.5) * 17000.0, y = uv.y * 1500.0; vec2 q = vec2(s / 2600.0, y / 1500.0 - uTime * 0.012); float n = texture2D(uN, q).r + 0.45 * texture2D(uN, q * 3.1 + uTime * 0.006).r; float bulge = n * 520.0 + 460.0 * sin(uv.y * 2.6); vec3 p = vec3(uD + s * s / 26000.0 - bulge + 500.0, y - 40.0, s); vP = (modelMatrix * vec4(p, 1.0)).xyz; vP = p; vNn = vec3(n, 0.0, 0.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
#include <logdepthbuf_vertex>
}`, fragmentShader: DUSTF + `uniform float uV; void main() {
#include <logdepthbuf_fragment>
vec2 q = vec2((vU.x - 0.5) * 17000.0 / 2600.0, vU.y - uTime * 0.012); vec4 A = texture2D(uN, q), B = texture2D(uN, q * 3.1 + uTime * 0.006), C = texture2D(uN, q * 9.0); vec3 n = normalize(vec3(-1.0, 0.3 - (A.z - 0.5) * 1.5 - (B.z - 0.5) * 0.55 - (C.z - 0.5) * 0.2, (A.y - 0.5) * 1.5 + (B.y - 0.5) * 0.55 + (C.y - 0.5) * 0.2));
float d = max(dot(n, uSun), 0.0) * 0.8 + 0.2 * max(n.y, 0.0), top = smoothstep(1.0, 0.55, vU.y + (A.r - 0.5) * 0.55 + (B.r - 0.5) * 0.2), side = smoothstep(0.0, 0.12, vU.x) * smoothstep(1.0, 0.88, vU.x); vec3 c = vec3(0.50, 0.285, 0.16) * (uDir * 1.15 * d + uAmb * (0.35 + 0.65 * (0.3 + 0.7 * vU.y)) * (0.6 + 0.6 * B.r)); vec3 V = vP - uEye; float L = length(V); gl_FragColor = vec4(toneM(airOver(c, V / L, uEye.y, max(vP.y, 0.0), L)), top * side * uV); }` })); wall.frustumCulled = false; wall.renderOrder = 2; wall.visible = false; world.add(wall);

  // ------------------------------------------------ kabina
  // Ziemia jako jasna „gwiazda” nad miejscem zachodu Słońca
  const home = (() => { const [cv, g] = makeCanvas(64, 64), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#ffffff'); q.addColorStop(0.16, 'rgba(255,255,255,0.9)'); q.addColorStop(0.4, 'rgba(200,220,255,0.16)'); q.addColorStop(1, 'rgba(200,220,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); const m = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: keep(canvasTexture(cv)), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))); m.scale.setScalar(16); m.renderOrder = 1; m.visible = false; world.add(m); return m; })();
  const cab = new THREE.Group(); anchor.add(cab); const scr = (() => {
    const B = builder(), m = keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); const c = '#4a4d52', d = '#2a2c30';
    B.box(c, 3.0, 0.5, 0.1, 0, 1.06, -0.95, 0.35).box(c, 0.7, 1.5, 0.1, -1.22, 0.1, -0.86, 0, 0.45).box(c, 0.7, 1.5, 0.1, 1.22, 0.1, -0.86, 0, -0.45).box(d, 0.07, 1.4, 0.07, -0.5, 0.2, -1.02).box(d, 0.07, 1.4, 0.07, 0.5, 0.2, -1.02).box(c, 3.0, 0.9, 0.1, 0, -0.98, -0.85, -0.5).box('#5a5d63', 1.9, 0.05, 0.5, 0, -0.56, -0.86, 0.35);
    B.box(c, 0.1, 2.6, 3, -1.55, 0, 0.7).box(c, 0.1, 2.6, 3, 1.55, 0, 0.7).box(d, 3.2, 0.1, 3, 0, 1.3, 0.6).box(d, 3.2, 0.1, 3.2, 0, -1.35, 0.5).box(c, 3.2, 2.7, 0.1, 0, 0, 2.1);
    for (let i = 0; i < 14; i++) B.box(['#d8792a', '#5ba85a', '#c9ccd0', '#3b76b8'][i % 4], 0.035, 0.03, 0.035, -0.8 + (i % 7) * 0.05 + (i > 6 ? 1.25 : 0), -0.49 - 0.0 * i, -0.78 + (i % 2) * 0.06);
    cab.add(B.mesh(m)); const [cv, g] = makeCanvas(1024, 420), tx = canvasTexture(cv), s = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.254), new THREE.MeshBasicMaterial({ map: tx })); s.position.set(0, -0.42, -0.86); s.rotation.x = -0.45; cab.add(s); const l = new THREE.PointLight(0xffe0c0, 0.7, 4); l.position.set(0, 0.9, 0.2); cab.add(l); return { cv, g, tx };
  })();
  const gBar = [0, 0];
  function drawScreen(s) {
    const { g, cv, tx } = scr; g.fillStyle = '#0a1220'; g.fillRect(0, 0, 1024, 420); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.font = 'bold 60px system-ui, sans-serif'; g.fillText(fmtT(s.t), 30, 70); g.fillStyle = '#ffd27a'; g.font = 'bold 36px system-ui, sans-serif'; g.fillText(event(s.t).title, 300, 64);
    [[$t('Wysokość'), fmtKm(Math.max(0, s.h))], [$t('Prędkość'), fmt(s.v * 3.6, 0) + ' km/h'], [$t('Przeciążenie'), fmt(s.load, 1) + ' g'], [$t('Do celu'), fmtKm(Math.max(0, -s.a * RM))]].forEach(([k, v], i) => { const x = 30 + (i % 2) * 500, y = 160 + (i >> 1) * 110; g.fillStyle = '#8fa2c8'; g.font = '30px system-ui, sans-serif'; g.fillText(k, x, y - 24); g.fillStyle = '#fff'; g.font = 'bold 50px system-ui, sans-serif'; g.fillText(v, x, y + 26); });
    g.fillStyle = '#1c2a44'; g.fillRect(30, 350, 964, 34); g.fillStyle = s.load > 5 ? '#ff7043' : '#59b4ff'; g.fillRect(30, 350, 964 * clamp(s.load / 10, 0, 1), 34); tx.needsUpdate = true; void cv;
  }

  // ------------------------------------------------ przebieg
  const EVENTS = [
    { t: 0, bar: $t('Wejście'), title: $t('Wejście w atmosferę'), text: $t('Pędzimy 20 tysięcy km/h. Powietrze Marsa jest sto razy rzadsze niż nad Kołobrzegiem, ale przy tej prędkości i tak rozgrzeje osłonę.') },
    { t: EV.heat - 14, bar: $t('Ogień'), title: $t('Największe gorąco'), text: $t('Przed osłoną świeci gorący gaz. Osłona ma ponad tysiąc stopni, a w kabinie jest zwykła temperatura pokojowa.') },
    { t: EV.maxG - 4, bar: $t('Hamowanie'), title: $t('Największe hamowanie'), text: $t`Załogę wciska w fotele z siłą ${fmt(EV.gMax, 1)} g – każdy czuje się ${fmt(EV.gMax, 0)} razy cięższy niż na Ziemi.` },
    { t: EV.maxG + 22, title: $t('Szybowanie'), text: $t('Kapsuła leci lekko pochylona i sama się unosi jak kiepski szybowiec. Dzięki temu dłużej hamuje w powietrzu.') },
    { t: EV.chute, bar: $t('Spadochron'), title: $t('Spadochron'), text: $t('Czasza szerokości 20 metrów otwiera się przy prędkości większej od dźwięku. W rzadkim powietrzu nie wyhamuje nas do końca.') },
    { t: EV.shield, title: $t('Osłona odpada'), text: $t('Osłona cieplna jest już niepotrzebna. Odpada w dół i radar pierwszy raz widzi grunt.') },
    { t: EV.sep, bar: $t('Silniki'), title: $t('Lot na silnikach'), text: $t('Odrzucamy spadochron z górną osłoną. Dalej hamują cztery silniki, a lądownik rozkłada nogi.') },
    { t: EV.land - 9, title: $t('Tuż nad gruntem'), text: $t('Silniki wzbijają rdzawy pył. Schodzimy z prędkością spaceru.') },
    { t: EV.land, bar: $t('Grunt'), title: $t('Jesteśmy na Marsie!'), text: $t('Ważysz tu niecałe 4/10 tego co na Ziemi. Możesz wyjść na spacer albo wsiąść do łazika.') },
  ];
  const event = t => { let e = EVENTS[0]; for (const x of EVENTS) if (t >= x.t) e = x; return e; };
  const END = EV.end, auto = t => (t < EV.heat - 14 ? 5 : t < EV.maxG + 6 ? 2 : t < EV.chute - 13 ? 9 : t < EV.chute + 16 ? 1 : t < EV.sep - 3 ? 2 : t < EV.sep + 6 ? 1 : t < EV.land - 14 ? 2.5 : 1);
  const push = o => { const a = Math.hypot(o.x, o.z), r = o === W ? 2.9 : 4.6; if (a < r) { o.x *= r / (a || 1); o.z = a ? o.z * r / a : r; } if (o === W) { const dx = o.x - drive.x, dz = o.z - drive.z, d = Math.hypot(dx, dz); if (d < 1.7) { o.x = drive.x + dx / (d || 1) * 1.7; o.z = drive.z + dz / (d || 1) * 1.7; } } const b = Math.hypot(o.x, o.z); if (b > 1450) { o.x *= 1450 / b; o.z *= 1450 / b; } return a < r || b > 1450; };
  const W = createWalker(sh, { heightAt, g: () => G, push, jumpV: 2.5, onStep(w, off, hx, hz) { const x = w.x - hz * off, z = w.z + hx * off; boot.add(x, z, Math.atan2(hx, hz)); snd.hit(0.07, 110, 0.12); puff([x, w.y + 0.1, z], [hx * 0.3, 0.25, hz * 0.3], 0.16, 1.6, 0.22); }, onLand(w) { snd.hit(0.16, 80, 0.2); for (let i = 0; i < 8; i++) puff([w.x, w.y + 0.1, w.z], [Math.cos(i) * 1.2, 0.4, Math.sin(i) * 1.2], 0.2, 1.8, 0.25); drawMenu(); } });
  sh.holding = () => S.mode !== 'fly';
  const landed = () => S.t >= EV.land + 1;
  function out() { if (!landed()) { S.t = END; S.playing = false; } if (S.mode === 'drive') { S.mode = 'walk'; const c = Math.cos(drive.yaw), s = Math.sin(drive.yaw); drive.gas = drive.steer = 0; W.place(drive.x - c * 2, drive.z + s * 2, drive.yaw); } else { S.mode = 'walk'; W.place(4.4, 0.6, -2.0); } sh.keys.clear(); drawMenu(); }
  function ride() { if (!landed()) { S.t = END; S.playing = false; } S.mode = 'drive'; sh.keys.clear(); W.mx = W.my = 0; S.brake = false; snd.beep(660, 0.1, 0.06); snd.beep(990, 0.14, 0.06, 'sine', 0.12); drawMenu(); }
  function storm() { S.stormOn = !S.stormOn; if (S.stormOn && S.storm < 0.1) S.front = 6200; drawMenu(); }
  function devilHere() { const o = S.mode === 'drive' ? drive : S.mode === 'walk' ? W : { x: 0, z: 0, yaw: 0 }, a = o.yaw; devils[0].x = o.x - Math.sin(a) * 170 + 60 * Math.cos(a); devils[0].z = o.z - Math.cos(a) * 170 - 60 * Math.sin(a); devils[0].t = [o.x - Math.sin(a) * 26, o.z - Math.cos(a) * 26]; S.devilNote = S.real; drawMenu(); }
  park(); gr.update([0, 0, 0]);

  let trackD = 0, cur = F.at(0);
  function updateDrive(dt) {
    drive.gas = clamp(W.my + sh.k('w', 'arrowup') - sh.k('s', 'arrowdown'), -1, 1); drive.steer = clamp(W.mx + sh.k('d', 'arrowright') - sh.k('a', 'arrowleft'), -1, 1); drive.brake = S.brake || (Math.abs(drive.gas) < 0.05 && Math.abs(drive.speed) < 0.4); drive.update(dt, G);
    const o = { x: drive.x, z: drive.z }; if (push(o)) { if (Math.hypot(drive.vx, drive.vz) > 1) snd.hit(0.3, 90); drive.x = o.x; drive.z = o.z; drive.vx *= 0.2; drive.vz *= 0.2; drive.apply(0); }
    const sp = Math.hypot(drive.vx, drive.vz); trackD += sp * dt; if (drive.jump > 0) { if (drive.jump > 0.3) { S.fly = drive.jump; snd.hit(0.3, 70); } drive.jump = 0; }
    const v = new THREE.Vector3(), st = trackD > 0.31; if (sp > 0.3) for (const w of rover.wheels) { if (!w.load) continue; w.m.getWorldPosition(v); world.worldToLocal(v); if (w.z > 0 && st) tyre.add(v.x, v.z, drive.yaw); if (w.z > 0 && Math.random() < sp * dt * 2.2) puff([v.x, heightAt(v.x, v.z) + 0.15, v.z], [drive.vx * 0.25, 0.5 + sp * 0.12, drive.vz * 0.25], 0.3, 2.6, Math.min(0.42, 0.08 * sp)); } if (st) trackD = 0;
    snd.motor('kola', clamp(0.012 + 0.006 * Math.abs(drive.speed) + 0.02 * Math.abs(drive.gas), 0, 0.07), 52 + 34 * Math.abs(drive.speed)); snd.noise('grunt', clamp(sp * 0.035, 0, 0.16) * (drive.on ? 1 : 0), 140 + sp * 24);
  }
  const frame = s => { const sa = Math.sin(s.a), ca = Math.cos(s.a); return { p: [s.r * sa, s.r * ca - RM, 0], up: [sa, ca, 0], fw: [ca, -sa, 0] }; };
  // kierunek „góry” lądownika: osłoną do przodu, na spadochronie prawie pionowo, na silnikach pionowo (z łagodnym przejściem)
  function attitude(s, fr) {
    const v = vnorm(vadd(vmul(fr.up, s.vr), vmul(fr.fw, s.vt))), a = vnorm(vadd(vmul(v, -1), vmul(fr.up, 0.6 * smooth(EV.chute, EV.chute + 15, s.t)))); if (s.t < EV.sep) return a;
    let tl = 0; for (let i = -4; i <= 4; i++) tl += F.at(Math.max(s.t + i * 0.12, EV.sep)).tilt / 9; const k = smooth(EV.sep, EV.sep + 2.6, s.t), b = vadd(vmul(fr.up, Math.cos(tl)), vmul(fr.fw, Math.sin(tl))); return k >= 1 ? vnorm(b) : vnorm(vadd(vmul(EV.sepUp, 1 - k), vmul(b, k)));
  }
  { const s = F.at(EV.sep - 0.001); EV.sepUp = attitude(s, frame(s)); }
  let shakeT = 0, landT = 0;
  function update(dt) {
    dt = Math.min(dt, 0.1); S.real += dt; U.uTime.value = S.real; if (S.playing && S.mode === 'fly') { const want = S.speed || auto(S.t); S.rate += (want - S.rate) * (1 - Math.exp(-dt * 1.7)); S.t += dt * S.rate; if (S.t >= END) { S.t = END; S.playing = false; drawMenu(); } }
    const s = cur = F.at(S.t), fr = frame(s), heat = s.st === 0 ? clamp(Math.sqrt(0.0165 * Math.exp(-s.h / 10600)) * s.v ** 3 / 4.2e9, 0, 1) : 0;
    // lądownik: osłoną do przodu, potem pionowo
    const gy = heightAt(0, 0) + 0.02, down = smooth(60, 0, s.h), P = vadd(fr.p, vmul(fr.up, gy * down)); const up = attitude(s, fr);
    const bx = [up[1], -up[0], 0]; craft.g.position.set(...P); quatFromBasis(bx, up, [0, 0, 1], craft.g.quaternion); craft.g.updateMatrixWorld(true);
    craft.pose({ st: s.st, open: s.open, thr: s.thr, heat, tsep: s.st >= 2 ? s.t - EV.sep : -1, tshield: s.t > EV.shield ? s.t - EV.shield : -1, time: S.real });
    const near = s.h < 1500, L = new THREE.Matrix4(); const iw = new THREE.Matrix4().copy(world.matrixWorld).invert(); for (const { m, s: q } of cs) { q.m.visible = near && U.uDir.value > 0.05; if (near) q.set(L.multiplyMatrices(iw, m.matrixWorld), P[0], P[2], 0.02); }
    if (s.st === 2 && s.h < 34 && S.playing) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, v = (10 + 12 * Math.random()) * (1 - s.h / 50); puff([Math.cos(a) * 3, gy + 0.4, Math.sin(a) * 3], [Math.cos(a) * v, 0.8 + Math.random() * 2, Math.sin(a) * v], 1.3, 4.5, 0.5 * (1 - s.h / 40), 0.15); }
    // spacer i łazik
    const sd = Math.min(dt, 0.05); if (S.mode === 'walk') W.update(sd); if (S.mode === 'drive') updateDrive(sd); else { if (Math.hypot(drive.vx, drive.vz) > 0.05) { drive.brake = true; drive.update(sd, G); } snd.motor('kola', 0, 60); snd.noise('grunt', 0, 130); }
    rover.g.visible = near; for (const { m, s: q } of rs) { q.m.visible = near && U.uDir.value > 0.05; if (near) q.set(L.multiplyMatrices(iw, m.matrixWorld), drive.x, drive.z); }
    manS.m.visible = S.mode !== 'fly' && U.uDir.value > 0.05; if (manS.m.visible) { if (S.mode === 'walk') manS.set(L.compose(new THREE.Vector3(W.x, W.y, W.z), new THREE.Quaternion().setFromAxisAngle(Y, W.yaw), new THREE.Vector3(1, 1, 1)), W.x, W.z, 0.025); else { const e = drive.eye(); manS.set(L.compose(new THREE.Vector3(e[0], e[1] - 1.5, e[2]), new THREE.Quaternion().setFromAxisAngle(Y, drive.yaw), new THREE.Vector3(1, 0.95, 1)), drive.x, drive.z, 0.04); } }
    // burza: ściana pyłu nadchodzi ze wschodu, potem widać na kilkaset metrów
    if (S.front !== null) { S.front -= dt * 150; if (S.front < -2500 || !S.stormOn) S.front = null; } const hit = S.stormOn && (S.front === null || S.front < 300); S.storm += clamp((hit ? 1 : 0) - S.storm, -dt / 6, dt / 5); wall.visible = S.front !== null; if (S.front !== null) { wallU.uD.value = S.front + sh.eye[0]; wallU.uV.value = smooth(6200, 5200, S.front) * (1 - S.storm); }
    S.sunT += clamp(S.sunset - S.sunT, -dt / 5, dt / 5); const k = S.sunT * S.sunT * (3 - 2 * S.sunT), el = (38 + (2.2 - 38) * k) * DEG, az = -122 * DEG; U.uSun.value.set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)).normalize();
    U.uB.value.set(2.7e-5 * (1 + 2.5 * S.storm), 0.0085 * S.storm); U.uDay.value = smooth(1 * DEG, 24 * DEG, el); const vis = Math.exp(-3.4 * S.storm); U.uDir.value = (0.42 + 0.58 * U.uDay.value) * vis; U.uAmb.value = (0.16 + 0.5 * U.uDay.value) * (1 - 0.25 * S.storm); U.uExp.value = 1.15 + 0.5 * k + 0.35 * S.storm; sandU.uW.value.set(...wind()); sandU.uK.value = S.storm * 0.75; sand.visible = S.storm > 0.02;
    sun.position.copy(U.uSun.value).multiplyScalar(100); sun.color.setRGB(1, 0.78 + 0.15 * U.uDay.value, 0.6 + 0.24 * U.uDay.value); sun.intensity = 2.3 * U.uDir.value * smooth(-0.02, 0.03, U.uSun.value.y) * 2.5; hemi.intensity = U.uAmb.value * 2.7;
    for (const d of devils) { let tx, tz; if (d.t) { [tx, tz] = d.t; if (Math.hypot(tx - d.x, tz - d.z) < 6) d.t = null; } else { d.a += dt * 0.1 * Math.sin(S.real * 0.13 + d.s * 9); tx = d.x + Math.cos(d.a) * 50; tz = d.z + Math.sin(d.a) * 50; if (Math.hypot(d.x, d.z) > 1200) d.a = Math.atan2(-d.z, -d.x); } const l = Math.hypot(tx - d.x, tz - d.z) || 1, v = d.t ? 9 : 5; d.x += (tx - d.x) / l * v * dt; d.z += (tz - d.z) / l * v * dt; d.g.position.set(d.x, heightAt(d.x, d.z) - 0.5, d.z); d.u.uV.value = (1 - S.storm) * U.uDay.value; d.g.visible = d.u.uV.value > 0.02 && s.h < 9000; }
    updatePuffs(dt);
    landT = S.mode === 'fly' && S.t >= END ? landT + dt : 0;
    { const a = az + 0.12, e = 17 * DEG; home.position.set(sh.eye[0] + 900 * Math.cos(e) * Math.sin(a), sh.eye[1] + 900 * Math.sin(e), sh.eye[2] - 900 * Math.cos(e) * Math.cos(a)); home.material.opacity = smooth(0.8, 1, S.sunT) * (1 - S.storm); home.visible = home.material.opacity > 0.02; }
    // punkt widzenia
    let vp; const V = S.view, inCab = S.mode === 'fly' && V === 0;
    if (S.mode === 'walk') vp = W.pose(); else if (S.mode === 'drive') vp = { pos: drive.eye(), q: new THREE.Quaternion().setFromAxisAngle(Y, drive.yaw) };
    else if (V === 0) { const p = vadd(P, vmul(up, 3.3)); vp = { pos: p, q: lookQuat(p, vadd(p, fr.fw), fr.up) }; }
    else if (V === 1) {                                              // krążymy wokół lądownika; na spadochronie dalej, żeby zmieściła się czasza
      S.ang += dt * 0.05; const lnd = smooth(260, 0, s.h), ck = smooth(EV.chute - 1.5, EV.chute + 2.5, s.t) * (1 - smooth(EV.sep + 0.5, EV.sep + 5, s.t)), a = S.ang + 2.4, R = 17 + 13 * ck, c = vadd(P, vmul(up, 2.5 + 9.5 * ck));
      const p = vadd(c, vadd(vadd(vmul(fr.fw, -Math.cos(a) * R), [0, 0, Math.sin(a) * R]), vmul(fr.up, 2 + 3 * (1 - lnd)))), g = heightAt(p[0], p[2]) + 1.7; if (s.h < 1000 && p[1] < g) p[1] = g;
      const hz = smooth(6500, 1800, s.h), A = vadd(c, fr.up), B = [c[0], c[1] * 0.3 + p[1] * 0.7, c[2]]; vp = { pos: p, q: lookQuat(p, vadd(vmul(A, 1 - hz), vmul(B, hz)), fr.up) };
    }
    else if (V === 2) {                                              // pod osłoną; przed jej odrzuceniem kamera odsuwa się w bok, żeby zobaczyć, jak odpada
      const k1 = smooth(EV.shield - 4.5, EV.shield - 1, s.t), k2 = smooth(EV.shield + 0.3, EV.shield + 4, s.t), k3 = smooth(EV.sep, EV.sep + 3, s.t), p = vadd(P, vadd(vmul(up, -2 + 2.9 * k2 + 1.2 * smooth(9, 1.5, s.h)), vmul(fr.fw, 3.4 * k1 - k2)));
      vp = { pos: p, q: lookQuat(p, vadd(p, vadd(vmul(fr.fw, 1 - 0.65 * k3), vmul(fr.up, -0.75))), fr.up) };
    }
    else { const p = [34, heightAt(34, 26) + 1.7, 26]; const d = vsub(P, p); vp = { pos: p, q: lookQuat(p, [P[0] - (Math.abs(d[0]) < 1 ? 1 : 0), p[1], P[2]]) }; }
    sh.look(vp.pos, vp.q); U.uEye.value.set(...sh.eye); gr.sky.position.set(...sh.eye); craft.g.visible = !inCab; cab.visible = inCab; if (inCab) { const q = (heat * 0.004 + s.thr * 0.0015 + (s.t > EV.chute && s.t < EV.chute + 2 ? 0.01 : 0)) * (S.playing ? 1 : 0); shakeT += dt * 40; cab.position.set(Math.sin(shakeT * 1.3) * q, Math.sin(shakeT * 1.9) * q, 0); S.hudT -= dt; if (S.hudT <= 0) { S.hudT = 0.2; drawScreen(s); } }
    gr.update(s.h < 6000 || S.mode !== 'fly' ? sh.eye : [0, 0, 0]);
    // dźwięki: na Marsie słychać słabo, ale jednak jest powietrze
    const fly = S.mode === 'fly' && S.playing; snd.noise('wejscie', fly ? 0.35 * heat + (s.st === 1 ? 0.07 : 0) : 0, 160 + 500 * heat); snd.noise('silnik', fly && s.st === 2 ? 0.1 + 0.3 * s.thr : 0, 120 + 90 * s.thr); snd.noise('wiatr', (0.02 + 0.2 * S.storm * (0.8 + 0.2 * Math.sin(S.real * 1.7) * Math.sin(S.real * 0.6))) * (S.mode === 'fly' && s.st < 3 ? 0 : 1), 260 + 260 * S.storm, { type: 'bandpass', q: 0.8 }); if (S.mode !== 'fly') snd.breath(dt, 0.06, S.mode === 'drive' ? 13 : 13 + 9 * Math.min(1, (W.speed || 0) / 1.9));
    if (S.st !== undefined && S.st !== s.st && fly) { snd.hit(0.5, 80, 0.5); if (s.st === 3) snd.beep(1200, 0.25, 0.08); drawMenu(); } S.st = s.st;
    S.menuT -= dt; if ((S.playing || S.mode !== 'fly' || S.front !== null) && S.menuT <= 0) { S.menuT = 0.25; drawMenu(); }
  }

  // ------------------------------------------------ menu
  const f = t => { const a = EV.maxG + 20, b = EV.chute - 6; return t < a ? 0.36 * t / a : t < b ? 0.36 + 0.08 * (t - a) / (b - a) : 0.44 + 0.56 * (t - b) / (END - b); }, fi = q => { const a = EV.maxG + 20, b = EV.chute - 6; return q < 0.36 ? q / 0.36 * a : q < 0.44 ? a + (q - 0.36) / 0.08 * (b - a) : b + (q - 0.44) / 0.56 * (END - b); };
  const seek = t => { S.t = clamp(t, 0, END); drawMenu(); };
  function bar(g, b) {
    if (S.mode === 'fly') return drawTimeline(g, b, { t: S.t, f, line: `${fmtT(S.t)}  ·  ${fmtKm(Math.max(0, cur.h))}  ·  ${fmt(cur.v * 3.6, 0)} km/h  ·  ${fmt(cur.load, 1)} g`, events: EVENTS, roundRect });
    let line; if (S.stormOn) line = S.front !== null && S.front > 300 ? $t`Ze wschodu nadciąga ściana pyłu wysoka na ponad kilometr. Zostało ${fmt(S.front / 1000, 1)} km!` : $t('Wiatr wieje ponad 90 km/h, ale powietrze jest tak rzadkie, że czujesz tylko lekki wietrzyk. Najgorszy jest pył – zasłania Słońce.');
    else if (S.devilNote && S.real - S.devilNote < 25) line = $t('Wir pyłowy: słońce nagrzewa grunt, ciepłe powietrze unosi się i zaczyna kręcić. Na Marsie takie wiry bywają wyższe niż najwyższe wieżowce.');
    else if (S.sunset) line = $t('Na Marsie jest odwrotnie niż na Ziemi: w dzień niebo jest brązowe, a przy zachodzącym Słońcu robi się niebieskie. Tak rozprasza światło drobny pył. Jasna gwiazda nad zachodem to Ziemia – Twój dom.');
    else if (S.mode === 'drive') line = S.fly ? $t`Wszystkie koła w powietrzu przez ${fmt(S.fly, 1)} s! Na Ziemi ten sam podskok trwałby ${fmt(S.fly * G / 9.81, 1)} s.` : $t('Jedź po wydmach i wzgórzach. Pył spod kół unosi się i odpływa z wiatrem – na Marsie jest powietrze, choć bardzo rzadkie.');
    else line = W.jump ? $t`Skok: ${fmt(W.jump.h, 2)} m wysokości, ${fmt(W.jump.t, 1)} s w powietrzu. Ten sam skok na Ziemi: ${fmt(W.jump.hE, 2)} m, ${fmt(W.jump.tE, 2)} s.` : $t('Ważysz tu niecałe 4/10 tego co na Ziemi. Lewa gałka – chodzenie, prawa – obrót, A – skok.');
    drawInfo(g, b, S.mode === 'drive' ? $t`Łazik · ${fmt(Math.abs(drive.speed) * 3.6, 0)} km/h · przejechane ${fmt(drive.dist, 0)} m` : $t`Spacer po Marsie · ${fmt(Math.hypot(W.x, W.z), 0)} m od lądownika`, '', line);
  }
  const fly = () => S.mode === 'fly', onG = () => S.mode !== 'fly', walk = () => S.mode === 'walk', drv = () => S.mode === 'drive';
  const buttons = [
    { id: 'maBar', draw: bar, drag: q => { if (fly()) seek(fi(q)); }, x: 18, y: 332, w: 988, h: 112 },
    ...row(456, 116, [{ id: 'maPlay', k: 1.5, show: fly, label: () => (S.playing ? $t('❚❚ Pauza') : S.t >= END ? $t('⟲ Jeszcze raz') : $t('▶ Start')) }, ...SPEEDS.map((v, i) => ({ id: 'maSpd' + i, k: 0.8, show: fly, label: SPL[i], active: () => S.speed === v })), { id: 'maSkip', k: 1.5, show: fly, label: $t('Skok ⏭'), sub: () => (S.t < EV.chute - 8 ? $t('do spadochronu') : $t('do lądowania')) }]),
    ...row(588, 116, VIEWS.map((v, i) => ({ id: 'maView' + i, show: fly, label: v, active: () => S.view === i }))),
    ...row(456, 116, [{ id: 'maJump', show: walk, label: $t('Skocz ⤒'), sub: $t('A · spacja') }, { id: 'maRide', show: walk, label: $t('Wsiądź do łazika'), sub: 'B · C' }, { id: 'maBack', show: walk, label: $t('⟲ Od nowa'), sub: $t('lot od początku') }]),
    ...row(456, 116, [{ id: 'maBrake', show: drv, label: () => (S.brake ? $t('Hamulec ✓') : $t('Hamulec')), sub: $t('A · spacja'), active: () => S.brake }, { id: 'maOut', show: drv, label: $t('Wysiądź'), sub: 'B · E' }, { id: 'maPark', show: drv, label: $t('Łazik do lądownika'), sub: $t('postaw na kołach') }]),
    ...row(588, 116, [{ id: 'maStorm', show: onG, label: () => (S.stormOn ? $t('Burza pyłowa ✓') : $t('Burza pyłowa')), sub: $t('ściana pyłu'), active: () => S.stormOn }, { id: 'maDevil', show: onG, label: $t('Wir pyłowy'), sub: $t('przywołaj bliżej') }, { id: 'maSun', show: onG, label: () => (S.sunset ? $t('Dzień') : $t('Zachód Słońca')), sub: $t('niebieska poświata'), active: () => !!S.sunset }]),
    ...row(716, 100, [{ id: 'maWalk', show: fly, label: $t('Wyjdź na Marsa 👣'), sub: () => (landed() ? $t('spacer') : $t('od razu po lądowaniu')), active: landed }, { id: 'maRide2', show: fly, label: $t('Do łazika'), sub: $t('jazda po Marsie') }]),
  ];
  function restart() { S.mode = 'fly'; S.t = 0; S.playing = true; S.stormOn = false; S.front = null; S.storm = 0; S.sunset = 0; park(); tyre.clear(); boot.clear(); S.fly = 0; W.jump = null; }
  function onButton(id) {
    if (id === 'maPlay') { if (S.t >= END) S.t = 0; S.playing = !S.playing; } else if (id.startsWith('maSpd')) { S.speed = SPEEDS[+id.slice(5)]; S.playing = true; } else if (id.startsWith('maView')) S.view = +id.slice(6);
    else if (id === 'maSkip') { S.t = S.t < EV.chute - 8 ? EV.chute - 5 : S.t < EV.land - 16 ? EV.land - 16 : END; S.playing = S.t < END; } else if (id === 'maWalk') { S.mode = 'fly'; out(); } else if (id === 'maOut') out(); else if (id === 'maRide' || id === 'maRide2') ride();
    else if (id === 'maJump') W.hop(); else if (id === 'maBack') restart(); else if (id === 'maBrake') S.brake = !S.brake; else if (id === 'maPark') park(); else if (id === 'maStorm') storm(); else if (id === 'maDevil') devilHere(); else if (id === 'maSun') S.sunset ^= 1; drawMenu();
  }
  update(0);
  return {
    group, buttons, menuH: 824, layout: sh.layout, focus: sh.focus, update, onButton,
    get hint() { return drv() ? $t('Lewa gałka: gaz i skręt · A: hamulec · B: wysiądź') : walk() ? $t('Lewa gałka: chodzenie · prawa: obrót · A: skok · B: łazik') : $t('A: pauza · B: widok · prawa gałka ◀ ▶ przewiń'); },
    status: () => (fly() ? `${event(S.t).title}  ·  ${fmtKm(Math.max(0, cur.h))}` : $t`Mars  ·  ciążenie ${fmt(G, 2)} m/s²`),
    onControllerButton(hand, i, b) { if (hand !== 'right') return; if (i === b.A) onButton(fly() ? 'maPlay' : walk() ? 'maJump' : 'maBrake'); if (i === b.B) { if (fly()) { S.view = (S.view + 1) % 4; drawMenu(); } else if (walk()) ride(); else out(); } },
    stick(ctrl, dt, ax) { const gp = ctrl.userData.inputSource && ctrl.userData.inputSource.gamepad; if (!gp || gp.axes.length <= ax.y) return; const x = gp.axes[ax.y - 1], y = gp.axes[ax.y], h = ctrl.userData.handedness; if (!fly()) { if (h === 'left') W.stick(x, y, ax.dead); else if (walk()) W.turn(x); } else if (h === 'right' && Math.abs(x) > ax.dead) seek(fi(clamp(f(S.t) + x * dt * 0.06, 0, 1))); },
    onKey(e) { const k = e.key.toLowerCase(); if (fly()) { if (e.key === ' ') onButton('maPlay'); else if (k === 'v') { S.view = (S.view + 1) % 4; drawMenu(); } else if (e.key === 'ArrowLeft') seek(fi(clamp(f(S.t) - 0.02, 0, 1))); else if (e.key === 'ArrowRight') seek(fi(clamp(f(S.t) + 0.02, 0, 1))); else if (k === 'k') onButton('maSkip'); else if (k === 'x') out(); else if (k === 'c') ride(); return; }
      if (e.key === ' ') onButton(walk() ? 'maJump' : 'maBrake'); else if (k === 'c' && walk()) ride(); else if (k === 'e' && drv()) out(); else if (k === 'b') storm(); else if (k === 'n') devilHere(); else if (k === 'z') onButton('maSun'); else if (e.key === 'Home') { restart(); drawMenu(); } },
    warm: () => {}, debug: { restart, landedFor: () => landT, S, F, EV, W, drive, heightAt, out, ride, storm, devilHere, anchor, world, gr, devils, craft: craft.g },
    dispose() { snd.stop(); sh.dispose(); },
  };
}
