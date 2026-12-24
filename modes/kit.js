// Wspólne drobiazgi trybów: wektory, teksty na panelu, bryły sklejane w jedną siatkę z kolorami.
import * as THREE from 'three';
import { LOCALE } from '../lang/lang.js';

export const DEG = Math.PI / 180;
export const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vmul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const vlen = a => Math.hypot(a[0], a[1], a[2]);
export const vnorm = a => vmul(a, 1 / (vlen(a) || 1));
export const vlin = (a, s, b, t) => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const fmt = (v, d = 0) => v.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
export const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const fmtKm = m => (Math.abs(m) < 10000 ? fmt(m, 0) + ' m' : fmt(m / 1000, Math.abs(m) < 100000 ? 1 : 0) + ' km');
export function fmtT(t) {
  const s = Math.abs(t), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = Math.floor(s % 60);
  return 'T' + (t < 0 ? '−' : '+') + (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
}
export const quatFromBasis = (() => { const m = new THREE.Matrix4(), v = a => new THREE.Vector3(a[0], a[1], a[2]); return (x, y, z, out = new THREE.Quaternion()) => out.setFromRotationMatrix(m.makeBasis(v(x), v(y), v(z))); })();
// punkt widzenia: patrz z pos na at, góra up
export function lookQuat(pos, at, up = [0, 1, 0]) { const f = vnorm(vsub(at, pos)); let r = vcross(f, up); if (vlen(r) < 1e-6) r = [1, 0, 0]; r = vnorm(r); return quatFromBasis(r, vcross(r, f), vmul(f, -1)); }

export function wrapText(g, text, x, y, w, lh, max = 9) {
  let line = '', n = 0;
  for (const wd of text.split(' ')) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > w && line) { g.fillText(line, x, y + n * lh); line = wd; if (++n >= max) return n; } else line = t; }
  if (line) g.fillText(line, x, y + n++ * lh); return n;
}
// pole opisu w menu: tytuł, wiersz liczb i tekst dopasowany do miejsca
export function drawInfo(g, b, title, sub, text) {
  g.textAlign = 'center'; g.fillStyle = '#ffd27a'; let s = 29; do g.font = `bold ${s}px system-ui, sans-serif`; while (g.measureText(title).width > b.w - 30 && --s > 18);
  g.fillText(title, b.x + b.w / 2, b.y + 26); let y = b.y + 60;
  if (sub) { g.fillStyle = '#ffffff'; s = 25; do g.font = `bold ${s}px system-ui, sans-serif`; while (g.measureText(sub).width > b.w - 30 && --s > 15); g.fillText(sub, b.x + b.w / 2, y); y += 33; }
  if (text) { g.fillStyle = '#d6def0'; for (s = 23; s > 15; s--) { g.font = `${s}px system-ui, sans-serif`; let n = 1, line = ''; for (const wd of text.split(' ')) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > b.w - 40) { n++; line = wd; } else line = t; } if (n * (s + 6) <= b.y + b.h - y + 14) break; } wrapText(g, text, b.x + b.w / 2, y, b.w - 40, s + 6); }
}
export const FB = n => `bold ${n}px system-ui, sans-serif`, FN = n => `${n}px system-ui, sans-serif`;
// rząd jednakowych przycisków: [{id,label,…}] w wierszu y
export function row(y, h, list, x0 = 18, w = 988, gap = 8) {
  const tot = list.reduce((s, b) => s + (b.k || 1), 0), u = (w - gap * (list.length - 1)) / tot; let x = x0;
  return list.map(b => { const o = { small: true, font: FB(26), subFont: FN(19), ...b, x: Math.round(x), y, w: Math.round(u * (b.k || 1)), h }; x += u * (b.k || 1) + gap; return o; });
}

// Bryły w jednej siatce: kolor na wierzchołek (0…1, sRGB albo '#hex'), położenie i obrót każdej bryły
export function builder() {
  const parts = [], col = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const o = {
    add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
      let g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz)));
      parts.push([g, col.set(color).clone()]); geo.dispose(); return o;
    },
    box: (c, w, h, d, ...r) => o.add(new THREE.BoxGeometry(w, h, d), c, ...r),
    cyl: (c, r1, r2, h, ...r) => o.add(new THREE.CylinderGeometry(r1, r2, h, Math.max(r1, r2) > 0.6 ? 28 : 12), c, ...r),
    tube: (c, r1, r2, h, ...r) => o.add(new THREE.CylinderGeometry(r1, r2, h, Math.max(r1, r2) > 0.6 ? 28 : 12, 1, true), c, ...r),
    ball: (c, r, ...p) => o.add(new THREE.SphereGeometry(r, 20, 12), c, ...p),
    // pręt między dwoma punktami
    rod(c, a, b, r = 0.03) { const d = vsub(b, a), l = vlen(d), g = new THREE.CylinderGeometry(r, r, l, 6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...vmul(d, 1 / l)))); return o.add(g, c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); },
    geo() {
      let n = 0; for (const [g] of parts) n += g.attributes.position.count;
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let i = 0;
      for (const [g, c] of parts) { P.set(g.attributes.position.array, i * 3); N.set(g.attributes.normal.array, i * 3); for (let k = 0; k < g.attributes.position.count; k++) C.set([c.r, c.g, c.b], (i + k) * 3); i += g.attributes.position.count; g.dispose(); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeBoundingSphere(); return g;
    },
    mesh: mat => new THREE.Mesh(o.geo(), mat),
  };
  return o;
}
