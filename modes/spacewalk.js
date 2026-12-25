// Tryb „Spacer w kosmosie”: lot z plecakiem odrzutowym przy stacji kosmicznej. Nic nie hamuje, więc każdy ruch trwa, aż się go zatrzyma.
// Ruch względem stacji liczony z mechaniki orbit (równania Hilla): kto odleci „do przodu” albo „w górę”, powoli zacznie zataczać łuk.
import * as THREE from 'three';
import { $t } from '../lang/lang.js';
import { createEarth, REGIONS, R_EARTH, sunDir, sunTransmittance } from './earth.js';
import { createSound } from './sound.js';
import { createShell } from './shell.js';
import { DEG, clamp, smooth, fmt, vadd, vsub, vmul, vdot, vcross, vnorm, vlen, lookQuat, row, drawInfo, builder } from './kit.js';

const H = 415e3, INC = 51.64 * DEG, NN = Math.sqrt(3.986e14 / (R_EARTH + H) ** 3), OM = 7.2921e-5, LON0 = 17 * DEG, DV = 24;
const START = [7, 0.8, 17], HATCH = [3, 0, 8.4];
export function astronaut(B, x = 0, y = 0, z = 0, pack = true) {                         // skafander: środek ciała w (x, y, z), twarz w stronę −z
  const W = '#eceae4', G = '#8f959d', O = '#d8722a', D = '#23262c';
  B.ball(W, 0.24, x, y + 0.62, z).add(new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI, 0.5, 1.7), '#c08a2e', x, y + 0.62, z - 0.055, 0, Math.PI, 0).cyl(W, 0.25, 0.23, 0.56, x, y + 0.18, z).box(G, 0.3, 0.16, 0.1, x, y + 0.24, z - 0.24).cyl(W, 0.2, 0.22, 0.2, x, y - 0.16, z);
  for (const s of [-1, 1]) { B.rod(W, [x + s * 0.13, y - 0.22, z], [x + s * 0.15, y - 0.62, z - 0.14], 0.105).rod(W, [x + s * 0.15, y - 0.62, z - 0.14], [x + s * 0.15, y - 1.02, z + 0.02], 0.09).box(G, 0.14, 0.1, 0.3, x + s * 0.15, y - 1.08, z - 0.05).cyl(O, 0.112, 0.112, 0.05, x + s * 0.142, y - 0.45, z - 0.08, 0.33); B.rod(W, [x + s * 0.27, y + 0.36, z], [x + s * 0.4, y + 0.08, z - 0.05], 0.085).rod(W, [x + s * 0.4, y + 0.08, z - 0.05], [x + s * 0.36, y + 0.02, z - 0.4], 0.075).ball(G, 0.085, x + s * 0.36, y + 0.02, z - 0.44); }
  if (pack) { B.box(W, 0.82, 1.15, 0.34, x, y + 0.1, z + 0.36).box(G, 0.5, 0.7, 0.05, x, y + 0.15, z + 0.55); for (const s of [-1, 1]) { B.box(W, 0.1, 0.12, 0.72, x + s * 0.47, y - 0.08, z - 0.05).cyl(D, 0.018, 0.018, 0.12, x + s * 0.47, y + 0.04, z - 0.36); for (const v of [-0.42, 0.62]) B.box(D, 0.07, 0.07, 0.07, x + s * 0.43, y + v, z + 0.36); } }
  return B;
}

// poszycie stacji: panele osłon przeciw meteoroidom ze szwami i nitami, pofałdowana biała tkanina, delikatne smugi – rysowane w shaderze, bez obrazków
function hullLook(mat) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vHp, vHn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vHp = position; vHn = normal;');
    sh.fragmentShader = `varying vec3 vHp, vHn; uniform mat3 normalMatrix;
float hh(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float hn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hh(i), hh(i + vec3(1, 0, 0)), f.x), mix(hh(i + vec3(0, 1, 0)), hh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hh(i + vec3(0, 0, 1)), hh(i + vec3(1, 0, 1)), f.x), mix(hh(i + vec3(0, 1, 1)), hh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float hK = smoothstep(0.35, 0.7, min(diffuseColor.r, diffuseColor.b)), hF = length(fwidth(vHp)); vec3 hB = vec3(0.0);
  if (hK > 0.0) {
    vec3 cell = vec3(1.15, 0.92, 0.92), q = vHp / cell, id = floor(q), w = abs(fract(q) - 0.5) * 2.0, g = smoothstep(0.25, 0.75, 1.0 - abs(normalize(vHn)));
    vec3 dl = (1.0 - w) * cell * 0.5; float aa = 0.006 + hF * 0.7, vis = 1.0 - smoothstep(0.02, 0.12, hF);
    vec3 ln = (1.0 - smoothstep(0.010, 0.010 + aa, dl)) * g; float seam = max(ln.x, max(ln.y, ln.z));
    diffuseColor.rgb *= mix(1.0, (0.90 + 0.13 * hh(id + 3.0)) * (1.0 - 0.55 * seam * vis), hK);                        // każdy panel ma trochę inny odcień
    diffuseColor.rgb *= 1.0 - 0.10 * hK * smoothstep(0.45, 0.8, hn(vHp * vec3(0.9, 2.6, 2.6)));
    if (hF < 0.02) { float k = hK * (1.0 - smoothstep(0.006, 0.02, hF)); vec3 p = vHp * 5.5; hB = k * 0.34 * (vec3(hn(p), hn(p + 13.0), hn(p + 29.0)) - 0.5); }
  }`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(normal + normalMatrix * hB);');
  };
  mat.customProgramCacheKey = () => 'hull'; return mat;
}

export function create(ctx) {
  const { renderer, makeCanvas, canvasTexture, drawMenu, eyePos } = ctx, sh = createShell(ctx), { world, keep, anchor, group } = sh, snd = createSound(), AX = new THREE.Vector3(0, 1, 0);
  const S = { t: 0, rate: 1, view: 0, rope: false, real: 0, menuT: 0, fuel: DV, got: 0, note: '', noteT: 0, hold: false, beep: 0, hits: 0 }, P = { p: START.slice(), v: [0, 0, 0], yaw: 0.55, mx: 0, my: 0, mz: 0, turnX: 0, acc: 0 };
  const earth = createEarth({ renderer, region: REGIONS.europa }); group.add(earth.mesh); const sunE = sunDir(51, 10, 38, 215);
  const orbit = t => { const u = 78 * DEG + NN * t, w = LON0 - Math.PI / 2 - OM * t, ci = Math.cos(INC), si = Math.sin(INC), cu = Math.cos(u), su = Math.sin(u), rot = v => [v[0] * Math.cos(w) - v[1] * Math.sin(w), v[0] * Math.sin(w) + v[1] * Math.cos(w), v[2]], up = rot([cu, su * ci, su * si]), f = rot([-su, cu * ci, cu * si]); return { up, f, r: vcross(f, up) }; };
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0x10141c, 0x6f9ad0, 1); world.add(sun, sun.target, hemi);

  // ------------------------------------------------ stacja: x – kierunek lotu, y – od Ziemi, z – w prawo
  const mat = keep(hullLook(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 30, specular: 0x333333, side: THREE.DoubleSide }))), st = new THREE.Group(); world.add(st); const cap = [], box = [];
  {
    const B = builder(), W = '#e2e3e2', G = '#a9aeb4', D = '#4b5058', Y = '#c7a24a', mod = (x0, x1, y, z, r, c = W) => { const L = x1 - x0; B.cyl(c, r, r, L - 0.8, (x0 + x1) / 2, y, z, 0, 0, Math.PI / 2).cyl(G, r, r * 0.62, 0.4, x1 - 0.2, y, z, 0, 0, Math.PI / 2).cyl(G, r, r * 0.62, 0.4, x0 + 0.2, y, z, 0, 0, -Math.PI / 2); for (let i = 1; i < L / 1.4; i++) B.tube(i % 3 ? '#cfd1d0' : D, r + 0.03, r + 0.03, 0.07, x0 + i * 1.4, y, z, 0, 0, Math.PI / 2); for (const a of [0.6, 2.4, 4.1]) B.rod(Y, [x0 + 0.8, y + Math.cos(a) * (r + 0.12), z + Math.sin(a) * (r + 0.12)], [x1 - 0.8, y + Math.cos(a) * (r + 0.12), z + Math.sin(a) * (r + 0.12)], 0.022); cap.push([[x0 + r, y, z], [x1 - r, y, z], r]); };
    const cross = (x, y, z, L, r, ax) => { const rx = ax === 'z' ? Math.PI / 2 : 0; B.cyl(W, r, r, L, x, y, z, rx); for (const e of [-1, 1]) B.cyl(G, r * 0.8, r, 0.3, x, y + (ax === 'y' ? e * (L / 2 + 0.1) : 0), z + (ax === 'z' ? e * (L / 2 + 0.1) : 0), rx + (e < 0 ? Math.PI : 0)); for (let i = 1; i < L / 1.3; i++) B.tube(D, r + 0.02, r + 0.02, 0.05, x, y + (ax === 'y' ? i * 1.3 - L / 2 : 0), z + (ax === 'z' ? i * 1.3 - L / 2 : 0), rx); const h = L / 2 - r; cap.push([[x, y - (ax === 'y' ? h : 0), z - (ax === 'z' ? h : 0)], [x, y + (ax === 'y' ? h : 0), z + (ax === 'z' ? h : 0)], r]); };
    mod(-33, -20.5, 0, 0, 2.05, '#d6d4c8'); mod(-20, -8, 0, 0, 2.05, '#d6d4c8'); mod(-7.4, -1.6, 0, 0, 2.2); mod(-1, 8, 0, 0, 2.2); mod(8.6, 15.4, 0, 0, 2.2); cross(12, 0, -7, 8.4, 2.2, 'z'); cross(12, 0, 6.6, 6.6, 2.2, 'z'); cross(3, 0, 5.0, 5.4, 1.9, 'z'); cross(-4.5, -4.6, 0, 5.2, 2.1, 'y'); cross(-14, -4.2, 0, 5.0, 1.5, 'y'); cross(-27, 4.2, 0, 4.6, 1.4, 'y');
    // pierścienie łączące moduły (bez nich między modułami było widać kosmos) i okrągłe luki dokujące na wolnych końcach
    for (const x of [-20.25, -7.7, -1.3, 8.3]) B.cyl(D, 1.32, 1.32, 1.3, x, 0, 0, 0, 0, Math.PI / 2).cyl(G, 1.5, 1.5, 0.22, x, 0, 0, 0, 0, Math.PI / 2);
    for (const [x, z] of [[12, -2.5], [12, 2.7], [3, 2.1]]) B.cyl(D, 1.4, 1.4, 1.6, x, 0, z, Math.PI / 2);
    for (const [x, y] of [[-4.5, -2.0], [-14, -1.8], [-27, 1.8]]) B.cyl(D, 1.1, 1.1, 1.2, x, y, 0);
    for (const [z, s] of [[-11.45, -1], [10.15, 1]]) { B.cyl(G, 1.25, 1.25, 0.12, 12, 0, z, Math.PI / 2).cyl(D, 0.78, 0.78, 0.16, 12, 0, z + s * 0.02, Math.PI / 2).add(new THREE.TorusGeometry(1.0, 0.06, 8, 28), '#c9ccd0', 12, 0, z + s * 0.08); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785; B.box(D, 0.22, 0.22, 0.14, 12 + Math.cos(a) * 1.35, Math.sin(a) * 1.35, z); } }
    // kopułka z oknami
    B.cyl(G, 1.4, 1.1, 0.8, -4.5, -7.7, 0).cyl('#17222e', 1.05, 0.55, 0.6, -4.5, -8.35, 0).cyl('#17222e', 0.5, 0.5, 0.05, -4.5, -8.68, 0); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; B.rod(W, [-4.5 + Math.cos(a) * 1.1, -8.05, Math.sin(a) * 1.1], [-4.5 + Math.cos(a) * 0.56, -8.66, Math.sin(a) * 0.56], 0.06); }
    // statki: Sojuz pod spodem, kapsuła załogowa z przodu
    B.ball('#7f8a78', 1.1, -14, -7.6, 0).cyl('#7f8a78', 1.0, 1.35, 2.0, -14, -9.4, 0).cyl('#8f9a88', 1.35, 1.35, 2.3, -14, -11.5, 0).box('#1c2c55', 0.06, 1.3, 9.6, -14, -11.4, 0); cap.push([[-14, -7.6, 0], [-14, -11.6, 0], 1.35]); B.cyl('#f2f2f0', 1.5, 2.0, 3.0, 17.9, 0, 0, 0, 0, -Math.PI / 2).cyl('#2b2e33', 2.0, 2.0, 0.12, 19.4, 0, 0, 0, 0, Math.PI / 2).cyl('#f2f2f0', 1.95, 1.95, 3.4, 21.1, 0, 0, 0, 0, Math.PI / 2); cap.push([[17.5, 0, 0], [21, 0, 0], 2]);
    B.cyl('#1a1d22', 0.8, 0.8, 0.1, 3, 0, 7.95, Math.PI / 2).add(new THREE.TorusGeometry(0.9, 0.07, 8, 28), '#e0b030', 3, 0, 7.98);                              // właz śluzy
    // kratownica 100 m, chłodnice, ramię robota
    const ty = 5.2, hs = 1.9; for (const y of [-hs, hs]) for (const x of [-hs, hs]) B.box(G, 0.22, 0.22, 100, x, ty + y, 0); for (let z = -50; z < 50; z += 4) { const e = (z / 4) % 2 ? 1 : -1; for (const x of [-hs, hs]) B.rod(G, [x, ty - hs * e, z], [x, ty + hs * e, z + 4], 0.07); for (const y of [-hs, hs]) B.rod(G, [-hs * e, ty + y, z], [hs * e, ty + y, z + 4], 0.07); B.box(G, 4, 0.14, 0.14, 0, ty + hs, z).box(G, 4, 0.14, 0.14, 0, ty - hs, z).box(G, 0.14, 4, 0.14, hs, ty, z).box(G, 0.14, 4, 0.14, -hs, ty, z); if ((z / 4) % 3 === 1) B.box(z % 8 ? W : Y, 2.4, 2.2, 2.4, 0, ty, z + 2); }
    box.push([[-2.1, ty - 2.1, -50], [2.1, ty + 2.1, 50]]); B.box(G, 1.6, 2.4, 1.6, 3, 2.7, 0);
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) B.box('#f2f3f3', 13, 0.07, 3.1, -9, ty - 1.0, s * (9 + i * 3.6)); B.rod(G, [-2, ty - 1, s * 12.6], [-15.5, ty - 1, s * 12.6], 0.12); box.push([[-15.6, ty - 1.2, s > 0 ? 7 : -18.2], [-2, ty - 0.8, s > 0 ? 18.2 : -7]]); }
    const arm = [[5, 7.4, 14], [11, 12.5, 15], [17.5, 7.5, 12.5], [18.5, 5.8, 12]]; for (let i = 0; i < 3; i++) B.rod('#eceff0', arm[i], arm[i + 1], i < 2 ? 0.2 : 0.14); for (const a of arm) B.ball(D, 0.34, ...a); B.box(D, 3, 0.2, 2, 3.4, 7.2, 14);
    st.add(B.mesh(mat));
    // baterie słoneczne: 8 skrzydeł po 34 × 11 m, na przegubie obracają się za Słońcem
    const [cv, g] = makeCanvas(256, 512); g.fillStyle = '#16264f'; g.fillRect(0, 0, 256, 512); for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) { g.fillStyle = `hsl(${222 + (x * 7 + y * 3) % 9},${50 + (x + y) % 3 * 6}%,${19 + (x * 5 + y * 11) % 7}%)`; g.fillRect(x * 16 + 1, y * 16 + 1, 14, 14); } g.fillStyle = '#c9a457'; g.fillRect(122, 0, 12, 512); for (let y = 0; y < 512; y += 64) g.fillRect(0, y, 256, 2);
    const pm = keep(new THREE.MeshPhongMaterial({ map: keep(canvasTexture(cv)), side: THREE.DoubleSide, shininess: 80, specular: 0x8a6a30 })), pg = keep(new THREE.PlaneGeometry(11.4, 34)); S.wings = []; for (const z of [-44, -30, 30, 44]) { const w = new THREE.Group(); w.position.set(0, ty, z); for (const s of [-1, 1]) { const m = new THREE.Mesh(pg, pm); m.position.set(0, s * 20.5, 0); w.add(m); } const R = builder(); R.rod(G, [0, -38, 0.12], [0, 38, 0.12], 0.13); w.add(R.mesh(mat)); st.add(w); S.wings.push(w); }
  }
  // drugi astronauta pracuje przy kratownicy i macha
  const pal = new THREE.Group(); pal.position.set(3.1, 6.3, 7.5); pal.rotation.y = Math.PI + 0.35; world.add(pal); pal.add(astronaut(builder(), 0, 0, 0).mesh(mat)); const wave = new THREE.Group(); wave.position.set(0.27, 0.36, 0); { const B = builder(); B.rod('#eceae4', [0, 0, 0], [0.1, 0.34, 0], 0.085).rod('#eceae4', [0.1, 0.34, 0], [0.06, 0.68, -0.02], 0.075).ball('#8f959d', 0.09, 0.06, 0.74, -0.02); wave.add(B.mesh(mat)); } pal.add(wave);
  const me = new THREE.Group(); world.add(me); me.add(astronaut(builder()).mesh(mat)); const seat = new THREE.Group(); anchor.add(seat); { const B = builder(); for (const s of [-1, 1]) B.box('#e9e7e1', 0.12, 0.09, 0.62, s * 0.42, -0.62, -0.32).box('#30343b', 0.1, 0.03, 0.2, s * 0.42, -0.57, -0.52).cyl('#d8722a', 0.02, 0.02, 0.11, s * 0.42, -0.52, -0.56).ball('#8f959d', 0.055, s * 0.42, -0.49, -0.55); seat.add(B.mesh(mat)); }

  // ------------------------------------------------ zgubione narzędzia, lina, gaz z dysz
  const beac = (() => { const [cv, g] = makeCanvas(64, 64), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.25, 'rgba(255,255,255,.7)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return keep(canvasTexture(cv)); })();
  const tools = [[[26, 3, 26], $t('klucz'), B => B.box('#c9ccd0', 0.08, 0.7, 0.05).cyl('#c9ccd0', 0.12, 0.12, 0.06, 0, 0.4, 0, Math.PI / 2).box('#d8722a', 0.1, 0.24, 0.07, 0, -0.24, 0)], [[-10, -16, 27], $t('torba z narzędziami'), B => B.box('#e6e2d6', 0.7, 0.45, 0.4).box('#b8462c', 0.72, 0.08, 0.42).cyl('#444', 0.02, 0.02, 0.5, 0, 0.28, 0, 0, 0, Math.PI / 2)], [[-22, 17, 20], $t('aparat fotograficzny'), B => B.box('#2b2e33', 0.42, 0.3, 0.22).cyl('#16181c', 0.11, 0.12, 0.26, 0, 0, -0.22, Math.PI / 2).box('#e8e8e4', 0.44, 0.05, 0.24, 0, 0.15, 0)]].map(([p, name, f], i) => { const g = new THREE.Group(), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: beac, color: 0xffc040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false })); g.add(f(builder()).mesh(mat)); g.scale.setScalar(1.4); world.add(g, s); s.scale.setScalar(0.045); return { p0: p, p: p.slice(), name, g, s, got: false, i }; });
  const rope = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(33 * 3), 3)), new THREE.LineBasicMaterial({ color: 0xf0e6c8 })); rope.frustumCulled = false; world.add(rope); const rp = Array.from({ length: 33 }, () => [...HATCH]);
  const NG = 160, gp = new Float32Array(NG * 3).fill(1e6), gc = new Float32Array(NG * 3), gv = Array.from({ length: NG }, () => ({ l: 0, v: [0, 0, 0] })), gas = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(gp, 3)).setAttribute('color', new THREE.BufferAttribute(gc, 3)), new THREE.PointsMaterial({ map: beac, size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); gas.frustumCulled = false; world.add(gas); let gi = 0;
  const say = s => { S.note = s; S.noteT = 9; drawMenu(); };
  function reset() { P.p = START.slice(); P.v = [0, 0, 0]; P.yaw = 0.55; S.fuel = DV; S.hold = false; S.hits = 0; for (const p of rp) { p[0] = HATCH[0]; p[1] = HATCH[1]; p[2] = HATCH[2]; } }
  function again() { reset(); S.got = 0; for (const t of tools) { t.got = false; t.p = t.p0.slice(); } }
  // odepchnięcie od stacji (kule i pudełka zamiast dokładnej siatki)
  function collide() {
    const R = 0.75, hit = (n, d) => { P.p = vadd(P.p, vmul(n, d)); const vn = vdot(P.v, n); if (vn < 0) { P.v = vadd(P.v, vmul(n, -1.35 * vn)); if (vn < -0.15) { snd.hit(clamp(-vn * 0.35, 0.05, 0.5), 70, 0.3); S.hits++; if (vn < -1.2) say($t('Uwaga na uderzenia! Prawdziwi astronauci przy stacji poruszają się wolniej niż idący człowiek.')); } } };
    for (const [a, b, r] of cap) { const d = vsub(b, a), k = clamp(vdot(vsub(P.p, a), d) / (vdot(d, d) || 1), 0, 1), c = vadd(a, vmul(d, k)), v = vsub(P.p, c), l = vlen(v); if (l < r + R) hit(vmul(v, 1 / (l || 1)), r + R - l); }
    for (const [a, b] of box) { const c = P.p.map((x, i) => clamp(x, a[i], b[i])), v = vsub(P.p, c), l = vlen(v); if (l < R && l > 1e-6) hit(vmul(v, 1 / l), R - l); else if (l <= 1e-6) hit([0, P.p[1] > (a[1] + b[1]) / 2 ? 1 : -1, 0], 0.3); }
  }
  function step(dt) {
    const q = new THREE.Quaternion().setFromAxisAngle(AX, P.yaw), f = sh.headDir(q), rt = vnorm(vcross(f, [0, 1, 0])), k = sh.k, mx = clamp(P.mx + k('d', 'arrowright') - k('a', 'arrowleft'), -1, 1), my = clamp(P.my + k('w', 'arrowup') - k('s', 'arrowdown'), -1, 1), mz = clamp(P.mz + k('r', ' ') - k('f', 'shift'), -1, 1); P.yaw += dt * 1.0 * (k('q') - k('e'));
    let a = vadd(vadd(vmul(f, my), vmul(rt, mx)), [0, mz, 0]), al = vlen(a); if (al > 1) a = vmul(a, 1 / al); al = Math.min(al, 1); if (al > 0.05) S.hold = false; a = vmul(a, 0.55);                              // przyspieszenie [m/s²]
    if (S.hold) { const v = vlen(P.v); if (v < 0.01) { P.v = [0, 0, 0]; S.hold = false; drawMenu(); } else { a = vmul(P.v, -Math.min(0.55, v / dt) / v); al = 0.8; } }
    if (S.fuel <= 0) { a = [0, 0, 0]; al = 0; } S.fuel = Math.max(0, S.fuel - vlen(a) * dt); P.acc = al;
    // siły orbitalne w układzie stacji (x w przód, y w górę, z w prawo)
    const hx = -2 * NN * P.v[1], hy = 3 * NN * NN * P.p[1] + 2 * NN * P.v[0], hz = -NN * NN * P.p[2]; P.v = vadd(P.v, vmul([a[0] + hx, a[1] + hy, a[2] + hz], dt)); const sp = vlen(P.v); if (sp > 9) P.v = vmul(P.v, 9 / sp);
    if (S.rope) { const d = vsub(P.p, HATCH), l = vlen(d); if (l > 26) { const n = vmul(d, 1 / l), vn = vdot(P.v, n); P.v = vadd(P.v, vmul(n, -(1.2 * (l - 26)) * dt - (vn > 0 ? Math.min(1, dt * 3) * vn : 0))); } }
    P.p = vadd(P.p, vmul(P.v, dt)); collide(); if (vlen(P.p) > 900) { reset(); say($t('Odleciałeś za daleko, więc ratunkowy autopilot odprowadził Cię do śluzy.')); }
    if (al > 0.05) for (let i = 0; i < 2; i++) { gi = (gi + 1) % NG; const s = [(Math.random() < 0.5 ? -1 : 1) * 0.43, Math.random() < 0.5 ? -0.42 : 0.62, 0.36], c = Math.cos(P.yaw), sn = Math.sin(P.yaw), d = vnorm(vmul(a, -1)); gp.set(vadd(P.p, [s[0] * c + s[2] * sn, s[1], -s[0] * sn + s[2] * c]), gi * 3); gv[gi] = { l: 0.5, v: vadd(P.v, vadd(vmul(d, 5), [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5])) }; }
    if (vlen(vsub(P.p, START)) < 3 && S.fuel < DV) { S.fuel = Math.min(DV, S.fuel + dt * 4); }
    for (const t of tools) if (!t.got && vlen(vsub(P.p, t.p)) < 1.9) { t.got = true; S.got++; snd.beep(784, 0.12, 0.09); snd.beep(1175, 0.2, 0.09, 'sine', 0.13); say(S.got === 3 ? $t('Brawo, wszystkie narzędzia odzyskane! Na prawdziwej orbicie zgubiona torba krążyłaby wokół Ziemi miesiącami.') : $t`Złapane: ${t.name}. Zostało: ${3 - S.got}.`); }
  }
  function updateRope(dt) { rope.visible = S.rope; if (!S.rope) return; const e = vadd(P.p, [0, -0.15, 0]), L = 26 / 32; for (let i = 1; i < 32; i++) { const t = S.real * 0.3 + i; rp[i][0] += Math.sin(t) * 0.02 * dt; rp[i][1] += Math.cos(t * 1.3) * 0.02 * dt; } for (let n = 0; n < 14; n++) { rp[0] = [...HATCH]; rp[32] = [...e]; for (let i = 0; i < 32; i++) { const d = vsub(rp[i + 1], rp[i]), l = vlen(d) || 1e-4; if (l <= L) continue; const c = vmul(d, (l - L) / l * 0.5); if (i > 0) rp[i] = vadd(rp[i], c); if (i < 31) rp[i + 1] = vsub(rp[i + 1], c); } } const a = rope.geometry.attributes.position; rp.forEach((p, i) => a.setXYZ(i, ...p)); a.needsUpdate = true; }

  const m3 = new THREE.Matrix3();
  function update(dt) {
    dt = Math.min(dt, 0.05); S.real += dt; S.t += dt * S.rate; const o = orbit(S.t), r = R_EARTH + H, M = (v) => vadd(vadd(vmul(o.f, v[0]), vmul(o.up, v[1])), vmul(o.r, v[2])); m3.set(o.f[0], o.up[0], o.r[0], o.f[1], o.up[1], o.r[1], o.f[2], o.up[2], o.r[2]);
    if (dt > 0) step(dt); updateRope(dt); for (let i = 0; i < NG; i++) { const g = gv[i]; if (g.l <= 0) { gc.fill(0, i * 3, i * 3 + 3); continue; } g.l -= dt; for (let j = 0; j < 3; j++) gp[i * 3 + j] += g.v[j] * dt; gc.fill(Math.max(0, g.l) * 0.5, i * 3, i * 3 + 3); } gas.geometry.attributes.position.needsUpdate = gas.geometry.attributes.color.needsUpdate = true;
    const q = new THREE.Quaternion().setFromAxisAngle(AX, P.yaw); if (S.view === 0) sh.look(vadd(P.p, [0, 0.62, 0]), q); else { const f = [-Math.sin(P.yaw), 0, -Math.cos(P.yaw)], p = vadd(P.p, vadd(vmul(f, -4.6), [f[2] * -1.6, 1.3, f[0] * 1.6])); sh.look(p, lookQuat(p, vadd(vadd(P.p, vmul(f, 6)), [0, 0.3, 0]))); } me.visible = S.view === 1; seat.visible = S.view === 0; me.position.set(...P.p); me.quaternion.copy(q);
    const iw = new THREE.Matrix4().copy(world.matrixWorld).invert(), eyeE = vadd(vmul(o.up, r), M(sh.eye)); earth.update(eyePos, eyeE, new THREE.Matrix3().copy(m3).multiply(new THREE.Matrix3().setFromMatrix4(iw)), sunE);
    const mu = vdot(o.up, sunE), dip = Math.sin(-Math.acos(R_EARTH / r)), vis = smooth(dip - 0.012, dip + 0.004, mu), T = sunTransmittance(H, Math.max(mu, dip + 0.001)), sp = [vdot(sunE, o.f), vdot(sunE, o.up), vdot(sunE, o.r)]; S.day = vis; sun.position.set(...vmul(sp, 500)); sun.color.setRGB(...T); sun.intensity = 3.1 * vis; hemi.intensity = 0.25 + 1.5 * smooth(-0.1, 0.5, mu); const expo = 0.36 + 12 * (1 - smooth(dip - 0.05, dip + 0.1, mu)); earth.uniforms.uExposure.value = expo; earth.setDepth(false); earth.tune(dt);
    for (const w of S.wings) w.rotation.y = Math.atan2(sp[0], sp[2]); wave.rotation.z = -0.25 + 0.35 * Math.sin(S.real * 4) * smooth(0.2, 0.6, Math.sin(S.real * 0.5)); wave.rotation.x = 0;
    for (const t of tools) { t.g.visible = t.s.visible = !t.got; if (t.got) continue; t.p = vadd(t.p0, [Math.sin(S.real * 0.05 + t.i) * 1.5, Math.cos(S.real * 0.04 + t.i) * 1.5, 0]); t.g.position.set(...t.p); t.g.rotation.set(S.real * 0.3 + t.i, S.real * 0.21, 0); const d = vlen(vsub(t.p, sh.eye)); t.s.position.set(...t.p); t.s.material.opacity = smooth(3, 9, d) * (0.45 + 0.55 * (S.real % 1.2 < 0.6 ? 1 : 0.15)); }
    snd.breath(dt, 0.07, 14 + 5 * P.acc); snd.noise('dysze', P.acc * 0.1, 1900, { type: 'bandpass', q: 0.6, tau: 0.04 }); snd.motor('wentylator', 0.006, 118); if (S.fuel < 5) { S.beep -= dt; if (S.beep <= 0) { S.beep = 1.5; snd.beep(1400, 0.08, 0.05); } }
    if (S.noteT > 0 && (S.noteT -= dt) <= 0) S.note = ''; S.menuT -= dt; if (S.menuT <= 0) { S.menuT = 0.25; drawMenu(); }
  }
  const near = () => tools.filter(t => !t.got).map(t => [t, vlen(vsub(t.p, P.p))]).sort((a, b) => a[1] - b[1])[0];
  function info(g, b) { const n = near(), v = vlen(P.v), d = Math.max(0, vlen(vsub(P.p, START)));
    drawInfo(g, b, $t`${fmt(v, 2)} m/s względem stacji · ${fmt(d, 0)} m od śluzy`, $t`Gaz w plecaku: ${fmt(S.fuel / DV * 100, 0)}% · narzędzia: ${S.got} z 3` + (n ? ' · ' + $t`najbliżej: ${n[0].name}, ${fmt(n[1], 0)} m` : ''), S.note || (S.fuel <= 0 ? $t('Gaz się skończył! Teraz lecisz już tylko siłą rozpędu. Wciśnij „Do śluzy”.') : v > 2.5 ? $t('Lecisz dość szybko. Żeby się zatrzymać, trzeba tyle samo gazu co na rozpędzenie – nic innego Cię nie wyhamuje.') : S.got < 3 ? $t('Trzy narzędzia odpłynęły od stacji i migają na żółto. Dolecisz do nich i złapiesz? Wystarczy dotknąć.') : $t('Stacja i Ty lecicie razem 27 600 km/h, dlatego obok siebie wydajecie się nieruchomi.'))); }
  const buttons = [{ id: 'swInfo', draw: info, x: 18, y: 332, w: 988, h: 156 },
    ...row(500, 104, [{ id: 'swStop', label: () => (S.hold ? $t('Hamuję…') : $t('Zatrzymaj')), sub: 'A · X', active: () => S.hold }, { id: 'swHome', label: $t('Do śluzy'), sub: $t('i pełny plecak') }, { id: 'swRope', label: () => (S.rope ? $t('Lina ✓') : $t('Lina')), sub: $t('26 metrów'), active: () => S.rope }, { id: 'swView', label: () => (S.view ? $t('Widok: z tyłu') : $t('Widok: z hełmu')), sub: 'B · V' }]),
    ...row(616, 100, [{ id: 'swR0', label: $t('Czas ×1'), active: () => S.rate === 1 }, { id: 'swR1', label: $t('Orbita ×20'), active: () => S.rate === 20 }, { id: 'swEur', label: $t('Nad Europę'), sub: $t('w dzień') }, { id: 'swNight', label: $t('Na nocną stronę'), sub: $t('światła miast') }, { id: 'swAgain', label: $t('⟲ Od nowa') }])];
  function onButton(id) { if (id === 'swStop') S.hold = !S.hold; else if (id === 'swHome') reset(); else if (id === 'swRope') { S.rope = !S.rope; if (S.rope && vlen(vsub(P.p, HATCH)) > 26) reset(); rp.forEach((p, i) => { rp[i] = vadd(HATCH, vmul(vsub(P.p, HATCH), i / 32)); }); } else if (id === 'swView') S.view ^= 1; else if (id === 'swR0') S.rate = 1; else if (id === 'swR1') S.rate = 20; else if (id === 'swEur') S.t = 0; else if (id === 'swNight') S.t = 1040; else if (id === 'swAgain') { again(); S.t = 0; S.rate = 1; } drawMenu(); }
  sh.holding = () => true; update(0);
  return { group, buttons, menuH: 728, layout: sh.layout, focus: sh.focus, update, onButton, hint: $t('Lewa gałka: leć w stronę wzroku i na boki · prawa: ▲▼ góra–dół, ◀ ▶ obrót · A: zatrzymaj · B: widok'), status: () => $t`Spacer w kosmosie  ·  415 km nad Ziemią`,
    onControllerButton(h, i, k) { if (h !== 'right') { if (i === k.A) onButton('swRope'); return; } if (i === k.A) onButton('swStop'); if (i === k.B) onButton('swView'); },
    stick(ctrl, dt, ax) { const g = ctrl.userData.inputSource && ctrl.userData.inputSource.gamepad; if (!g || g.axes.length <= ax.y) return; const x = g.axes[ax.y - 1], y = g.axes[ax.y], z = v => (Math.abs(v) > ax.dead ? v : 0); if (ctrl.userData.handedness === 'left') { P.mx = z(x); P.my = -z(y); } else { P.mz = Math.abs(y) > Math.abs(x) ? -z(y) : 0; if (Math.abs(x) > 0.7 && Math.abs(P.turnX) <= 0.7) P.yaw -= Math.sign(x) * Math.PI / 6; P.turnX = x; } },
    onKey(e) { const k = e.key.toLowerCase(); if (k === 'x') onButton('swStop'); else if (k === 'v') onButton('swView'); else if (k === 'l') onButton('swRope'); else if (e.key === 'Home') onButton('swHome'); },
    debug: { S, P, anchor, world, tools, step, cap, box }, dispose() { snd.stop(); earth.dispose(); sh.dispose(); } };
}
