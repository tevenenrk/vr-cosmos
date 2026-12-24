// Modele do Trybu 6 „Skala” robione w kodzie: autobus, płetwal błękitny (płynie) i Burj Khalifa.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { starClock } from './looks.js';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function meshFrom(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

// ------------------------------------------------------------------ autobus (długość 1, przód w stronę +x)
function busTexture() {
  // atlas: bok (góra, cała szerokość), pod spodem: przód | tył | dach | koło
  return canvasTex(1024, 512, (g, W) => {
    const red = '#c9302a', dark = '#101821', trim = '#f3efe6';
    const glass = (x, y, w, h, r = 6) => { const q = g.createLinearGradient(x, y, x + w * 0.4, y + h); q.addColorStop(0, '#53687a'); q.addColorStop(0.45, '#22303c'); q.addColorStop(1, dark); g.fillStyle = q; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    g.fillStyle = red; g.fillRect(0, 0, W, 256);
    g.fillStyle = '#a82520'; g.fillRect(0, 0, W, 16); g.fillStyle = trim; g.fillRect(0, 150, W, 14); g.fillStyle = '#8f1f1b'; g.fillRect(0, 222, W, 34);
    g.fillStyle = dark; g.fillRect(10, 34, W - 20, 100);
    for (let i = 0; i < 8; i++) glass(16 + i * 124, 38, 118, 92);
    for (const x of [262, 640, 890]) {                               // drzwi
      g.fillStyle = '#1a222b'; g.fillRect(x, 30, 88, 206); glass(x + 5, 36, 36, 186, 4); glass(x + 47, 36, 36, 186, 4);
    }
    g.fillStyle = '#ffb648'; for (const x of [6, 500, 1008]) g.fillRect(x, 176, 10, 8);
    g.fillStyle = '#0b0d10'; for (const x of [174, 850]) { g.beginPath(); g.arc(x, 262, 66, Math.PI, 0); g.fill(); }   // nadkola
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; for (let x = 120; x < W; x += 124) { g.beginPath(); g.moveTo(x, 164); g.lineTo(x, 222); g.stroke(); }
    // przód
    g.fillStyle = red; g.fillRect(0, 256, 256, 256); glass(14, 276, 228, 124, 16); g.fillStyle = '#05070a'; g.fillRect(40, 262, 176, 30); g.fillStyle = '#ffc23a'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('12', 128, 287);
    g.fillStyle = trim; g.fillRect(0, 406, 256, 12); g.fillStyle = '#fffbe8'; for (const x of [18, 194]) { g.beginPath(); g.roundRect(x, 430, 44, 26, 8); g.fill(); } g.fillStyle = '#ffa020'; g.fillRect(18, 460, 44, 7); g.fillRect(194, 460, 44, 7); g.fillStyle = '#16191d'; g.fillRect(0, 484, 256, 28); g.fillStyle = '#f4f4ee'; g.fillRect(98, 462, 60, 16);
    // tył
    g.fillStyle = red; g.fillRect(256, 256, 256, 256); glass(280, 280, 208, 84, 10); g.fillStyle = trim; g.fillRect(256, 406, 256, 12); g.fillStyle = '#ff3d2e'; for (const x of [266, 472]) g.fillRect(x, 424, 30, 34); g.fillStyle = '#16191d'; for (let y = 372; y < 400; y += 7) g.fillRect(310, y, 150, 3); g.fillRect(256, 484, 256, 28);
    // dach
    g.fillStyle = '#d9d6cf'; g.fillRect(512, 256, 384, 256); g.strokeStyle = '#b9b6ae'; g.lineWidth = 3; for (let x = 540; x < 896; x += 44) { g.beginPath(); g.moveTo(x, 256); g.lineTo(x, 512); g.stroke(); }
    // koło
    g.fillStyle = '#17191c'; g.fillRect(896, 256, 128, 256); g.fillStyle = '#a9afb6'; g.beginPath(); g.arc(960, 320, 36, 0, 7); g.fill(); g.fillStyle = '#5d636b'; g.beginPath(); g.arc(960, 320, 14, 0, 7); g.fill(); g.fillStyle = '#33383e'; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.arc(960 + 25 * Math.cos(a), 320 + 25 * Math.sin(a), 4, 0, 7); g.fill(); }
  });
}
export function makeBus() {
  const L = 1, H = 0.236, Wd = 0.212, y0 = 0.03, R = 0.022, S = 4, pos = [], uv = [], idx = [];
  // pudło z zaokrąglonymi krawędziami: każda ściana osobno (ostre granice obrazka)
  const face = (ax, sgn) => {
    const base = pos.length / 3, N = 12;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const a = i / N * 2 - 1, b = j / N * 2 - 1, p = [0, 0, 0], h = [L / 2, H / 2, Wd / 2];
      const o = [[1, 2], [0, 2], [0, 1]][ax]; p[ax] = sgn * h[ax]; p[o[0]] = a * h[o[0]]; p[o[1]] = b * h[o[1]];
      // zagęść punkty przy krawędziach
      for (const k of o) { const t = p[k] / h[k], m = 1 - R / h[k], s = Math.abs(t); p[k] = Math.sign(t) * h[k] * (s > 0.66 ? m + (s - 0.66) / 0.34 * (1 - m) : s / 0.66 * m); }
      const u0 = p[0] / L + 0.5, v0 = p[1] / H + 0.5, w0 = p[2] / Wd + 0.5;
      const c = p.map((q, k) => THREE.MathUtils.clamp(q, -h[k] + R, h[k] - R)), d = p.map((q, k) => q - c[k]), l = Math.hypot(...d) || 1;
      pos.push(c[0] + d[0] / l * R, c[1] + d[1] / l * R + y0 + H / 2, c[2] + d[2] / l * R);
      if (ax === 2) uv.push(sgn > 0 ? u0 : 1 - (1 - u0), 0.5 + 0.5 * v0); else if (ax === 0) uv.push((sgn > 0 ? 0 : 0.25) + 0.25 * (sgn > 0 ? 1 - w0 : w0), 0.5 * v0); else uv.push(0.5 + 0.375 * u0, 0.5 * w0);
    }
    const flip = (ax === 1 ? -sgn : sgn) < 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const q = base + i * (N + 1) + j, a = q, b = q + N + 1, c = b + 1, d = q + 1; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); }
  };
  for (const ax of [0, 1, 2]) for (const s of [-1, 1]) face(ax, s);
  const parts = [meshFrom(pos, uv, idx)];
  const flat = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u, v); return g; };
  for (const [x, z] of [[-0.33, 1], [-0.33, -1], [0.33, 1], [0.33, -1]]) {
    const w = new THREE.CylinderGeometry(0.046, 0.046, 0.034, 28, 1).rotateX(Math.PI / 2), a = w.attributes.uv, n = w.attributes.normal, p = w.attributes.position;
    for (let i = 0; i < a.count; i++) Math.abs(n.getZ(i)) > 0.5 ? a.setXY(i, 0.9375 + p.getX(i) / 0.046 * 0.0615, 0.375 + p.getY(i) / 0.046 * 0.123) : a.setXY(i, 0.88 + 0.01, 0.02);
    for (let i = 0; i < a.count; i++) if (Math.abs(n.getZ(i)) <= 0.5) a.setXY(i, 0.9, 0.1);
    parts.push(w.translate(x, 0.046, z * 0.093));
  }
  for (const [w, h, d, x, y, z, u, v] of [[0.16, 0.022, 0.12, -0.12, 0.275, 0, 0.7, 0.03], [0.1, 0.018, 0.1, 0.24, 0.273, 0, 0.7, 0.03], [0.012, 0.045, 0.02, 0.505, 0.19, 0.125, 0.9, 0.1], [0.012, 0.045, 0.02, 0.505, 0.19, -0.125, 0.9, 0.1], [0.012, 0.006, 0.05, 0.495, 0.215, 0.1, 0.9, 0.1], [0.012, 0.006, 0.05, 0.495, 0.215, -0.1, 0.9, 0.1]])
    parts.push(flat(new THREE.BoxGeometry(w, h, d), u, v).translate(x, y, z));
  const g = new THREE.Group(); g.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ map: busTexture(), roughness: 0.38, metalness: 0.15 }))); return g;
}

// ------------------------------------------------------------------ płetwal błękitny (długość 1, głowa w stronę +x)
function whaleTexture() {
  return canvasTex(1024, 512, (g, W, H) => {                 // u: ogon -> głowa, v: 0 = brzuch, 0,5 = grzbiet, 1 = brzuch
    const q = g.createLinearGradient(0, 0, 0, H); for (const [t, c] of [[0, '#a9bccb'], [0.14, '#8fa9bd'], [0.27, '#5b7d99'], [0.5, '#3d5d7a'], [0.73, '#5b7d99'], [0.86, '#8fa9bd'], [1, '#a9bccb']]) q.addColorStop(t, c);
    g.fillStyle = q; g.fillRect(0, 0, W, H);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1500; i++) { g.fillStyle = r() < 0.6 ? `rgba(190,212,228,${0.05 + r() * 0.13})` : `rgba(25,45,68,${0.05 + r() * 0.13})`; g.beginPath(); g.ellipse(r() * W, r() * H, 3 + r() * 16, 2 + r() * 9, r() * 3, 0, 7); g.fill(); }   // plamki
    g.strokeStyle = 'rgba(40,62,86,.55)'; g.lineWidth = 2;
    for (const m of [0, 1]) for (let i = 0; i < 17; i++) { const y = m ? H - 3 - i * 6.4 : 3 + i * 6.4; g.beginPath(); g.moveTo(W * (0.50 + i * 0.006), y); g.lineTo(W * 0.985, y); g.stroke(); }     // bruzdy na gardle
    g.strokeStyle = 'rgba(16,28,42,.8)'; g.lineWidth = 4; for (const m of [0, 1]) { g.beginPath(); g.moveTo(W * 0.995, m ? H * 0.66 : H * 0.34); g.quadraticCurveTo(W * 0.90, m ? H * 0.70 : H * 0.30, W * 0.805, m ? H * 0.755 : H * 0.245); g.stroke(); }  // paszcza
    for (const y of [0.262, 0.738]) { g.fillStyle = '#0a1119'; g.beginPath(); g.ellipse(W * 0.797, H * y, 7, 6, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(230,240,250,.8)'; g.fillRect(W * 0.797, H * y - 3, 2, 2); }
    g.fillStyle = '#1b2c3e'; for (const y of [0.488, 0.512]) { g.beginPath(); g.ellipse(W * 0.80, H * y, 12, 3, 0, 0, 7); g.fill(); }                                              // nozdrza
  });
}
export function makeWhale() {
  // przekroje: x, pół szerokości, grzbiet, brzuch, środek y
  const K = [[-0.47, 0.006, 0.010, 0.010, 0.006], [-0.42, 0.010, 0.018, 0.018, 0.004], [-0.34, 0.020, 0.030, 0.030, 0.002], [-0.22, 0.040, 0.043, 0.046, 0], [-0.06, 0.063, 0.055, 0.064, 0], [0.10, 0.073, 0.059, 0.076, 0], [0.22, 0.073, 0.055, 0.079, 0], [0.32, 0.066, 0.045, 0.070, 0], [0.41, 0.050, 0.032, 0.052, -0.002], [0.47, 0.030, 0.019, 0.032, -0.006], [0.495, 0.012, 0.008, 0.013, -0.009], [0.5, 0.001, 0.001, 0.001, -0.010]];
  const at = (x, c) => { let i = 0; while (i < K.length - 2 && K[i + 1][0] < x) i++; const p0 = K[Math.max(0, i - 1)], p1 = K[i], p2 = K[i + 1], p3 = K[Math.min(K.length - 1, i + 2)], t = (x - p1[0]) / (p2[0] - p1[0]); const m1 = (p2[c] - p0[c]) / (p2[0] - p0[0] || 1) * (p2[0] - p1[0]), m2 = (p3[c] - p1[c]) / (p3[0] - p1[0] || 1) * (p2[0] - p1[0]); const a = t * t, b = a * t; return Math.max(0.0008, (2 * b - 3 * a + 1) * p1[c] + (b - 2 * a + t) * m1 + (3 * a - 2 * b) * p2[c] + (b - a) * m2); };
  const NX = 60, NA = 32, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NX; i++) {
    const s = i / NX, x = s > 0.9 ? 0.40 + 0.10 * Math.sin((s - 0.9) / 0.1 * Math.PI / 2) : -0.47 + s / 0.9 * 0.87, w = at(x, 1), up = at(x, 2), dn = at(x, 3), cy = x > 0.35 ? -0.010 * ((x - 0.35) / 0.15) : 0;
    for (let j = 0; j <= NA; j++) { const a = j / NA * Math.PI * 2, c = -Math.cos(a), z = Math.sin(a) * w; pos.push(x, cy + (c > 0 ? c * up : c * dn), z); uv.push(x + 0.5, j / NA); }
  }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, b + 1, b, a, a + 1, b + 1); }
  // płetwy: rozpiętość s 0..1, krawędź przednia/tylna, grubość
  const fin = (N, lead, trail, thick, place, u) => {
    const b0 = pos.length / 3, C = 7;
    for (let i = 0; i <= N; i++) for (const side of [1, -1]) for (let j = 0; j <= C; j++) { const s = i / N, c = j / C, x = lead(s) + (trail(s) - lead(s)) * c, t = thick * (1 - s * 0.85) * Math.sqrt(c) * (1 - c) * 2.6; const q = place(x, side * t, s); pos.push(...q); uv.push(u + s * 0.04, 0.42 + c * 0.06); }
    const st = 2 * (C + 1);
    for (let i = 0; i < N; i++) for (const k of [0, 1]) for (let j = 0; j < C; j++) { const a = b0 + i * st + k * (C + 1) + j, b = a + st; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  };
  for (const sz of [1, -1]) {
    fin(12, s => -0.415 - 0.075 * Math.pow(s, 1.25), s => -0.475 - 0.028 * s - 0.022 * Math.sin(s * Math.PI) * -1 * (1 - s), 0.007, (x, t, s) => [x, 0.004 + t, sz * (0.004 + s * 0.105)], 0.05);                 // płetwa ogonowa
    fin(12, s => 0.215 - 0.075 * s - 0.02 * s * s, s => 0.150 - 0.075 * s + 0.012 * s * s, 0.008, (x, t, s) => [x, -0.045 - s * 0.045 + t, sz * (0.058 + s * 0.075)], 0.4);                                          // piersiowe
  }
  fin(6, s => -0.235 - 0.022 * s, s => -0.275 - 0.006 * s, 0.004, (x, t, s) => [x, 0.036 + s * 0.022, t], 0.3);                                                                                                   // grzbietowa
  const geo = meshFrom(pos, uv, idx);
  const mat = new THREE.MeshStandardMaterial({ map: whaleTexture(), roughness: 0.55, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {                              // płynięcie: fala biegnie do ogona i rośnie
    sh.uniforms.uWT = starClock;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float wk = clamp(0.28 - position.x, 0.0, 1.0); wk *= wk; float wp = uWT * 1.3 + position.x * 4.0; transformed.y += sin(wp) * wk * 0.115; transformed.x -= cos(wp) * wk * 0.10 * (position.y);
        if (abs(position.z) > 0.075 && position.x > 0.0) transformed.y += sin(uWT * 0.8) * (abs(position.z) - 0.07) * 0.22; }`);
  };
  mat.customProgramCacheKey = () => 'whale';
  const m = new THREE.Mesh(geo, mat); m.position.y = 0.11; m.frustumCulled = false;
  const g = new THREE.Group(); g.add(m); return g;
}

// ------------------------------------------------------------------ Burj Khalifa (wysokość 1): trzy skrzydła, 26 uskoków po spirali, iglica
function burjTexture() {
  return canvasTex(256, 1024, (g, W, H) => {
    const q = g.createLinearGradient(0, 0, W, 0); q.addColorStop(0, '#8fa3b6'); q.addColorStop(0.5, '#c5d3df'); q.addColorStop(1, '#8fa3b6'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 6) { g.fillStyle = `rgba(38,58,80,${0.42 + 0.12 * Math.sin(y)})`; g.fillRect(0, y, W, 3.4); }          // piętra
    g.fillStyle = 'rgba(238,244,250,.55)'; for (let x = 0; x < W; x += 16) g.fillRect(x, 0, 3, H);                                   // stalowe żebra
    for (const f of [0.17, 0.31, 0.45, 0.58, 0.72, 0.86]) { g.fillStyle = '#4a545e'; g.fillRect(0, H * (1 - f), W, 13); }              // piętra techniczne
  });
}
export function makeBurj() {
  const pos = [], uv = [], idx = [], nor = [];
  const prism = (pts, y0, y1) => {
    let per = 0; const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), k = pos.length / 3, nx = dz / l, nz = -dx / l;
      for (const [p, u] of [[a, per], [b, per + l]]) for (const y of [y0, y1]) { pos.push(p[0], y, p[1]); nor.push(nx, 0, nz); uv.push(u * 14, y / 0.72); }
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); per += l;
    }
    const k = pos.length / 3; for (const p of pts) { pos.push(p[0], y1, p[1]); nor.push(0, 1, 0); uv.push(0.05, 0.004); } for (let i = 1; i < n - 1; i++) idx.push(k, k + i + 1, k + i);
  };
  const wing = (w, L, hw) => { const a = w * Math.PI * 2 / 3 + 0.35, c = Math.cos(a), s = Math.sin(a), p = [[0, hw], [0, -hw]]; for (let i = 0; i <= 8; i++) { const q = -Math.PI / 2 + i / 8 * Math.PI; p.push([L - hw + Math.cos(q) * hw, Math.sin(q) * hw]); } return p.map(([x, z]) => [x * c - z * s, x * s + z * c]).reverse(); };
  const N = 9, top = 0.70, yAt = n => 0.055 + (top - 0.055) * Math.pow(n / 26, 0.93);
  for (let w = 0; w < 3; w++) { let y = 0; for (let k = 0; k < N; k++) { const y1 = yAt(3 * k + w), L = 0.082 * (1 - k / (N + 0.6)) + 0.010; prism(wing(w, L, Math.min(0.0165, L * 0.62)), y, y1); y = y1; } }
  const ring = (r, m = 12) => Array.from({ length: m }, (_, i) => { const a = -i / m * Math.PI * 2; return [r * Math.cos(a), r * Math.sin(a)]; });
  for (const [r, y0, y1] of [[0.0215, 0, 0.735], [0.0135, 0.735, 0.79], [0.0090, 0.79, 0.845], [0.0052, 0.845, 0.91], [0.0026, 0.91, 1]]) prism(ring(r), y0, y1);
  const base = pos.length; prism(ring(0.125, 36), 0, 0.006); for (let i = base / 3 * 2; i < uv.length; i += 2) { uv[i] = 0.05; uv[i + 1] = 0.004; }          // plac u stóp
  const g3 = new THREE.BufferGeometry(); g3.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g3.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g3.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g3.setIndex(idx);
  const t = burjTexture(); t.wrapS = THREE.RepeatWrapping;
  const g = new THREE.Group(); g.add(new THREE.Mesh(g3, new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, metalness: 0.05, side: THREE.DoubleSide }))); return g;
}
