// Statek lecący na Marsa: kabina od środka (światło wpieczone w kolory – szybko w goglach), kapsuła do dokowania i statek z zewnątrz.
// Układ kabiny: oś walca = z, przód statku = −z, okno boczne = +x, promień 2,1 m, długość 10 m.
import * as THREE from 'three';
import { builder, mulberry } from './kit.js';

export const RC = 2.1, ZC = 5;
const LAMPS = [[0, 1.8, -3.6], [0, 1.8, -1.2], [0, 1.8, 1.2], [0, 1.8, 3.6]], TAU = Math.PI * 2;

// światło lamp policzone raz dla każdego wierzchołka; rzeczy świecące (kolor podany jako glow) zostają jasne
function bake(geo, lamps, amb = 0.2, extra = null) {
  const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color;
  for (let i = 0; i < P.count; i++) {
    const c = [C.getX(i), C.getY(i), C.getZ(i)]; if (Math.max(...c) > 0.985) continue;
    const p = [P.getX(i), P.getY(i), P.getZ(i)], n = [N.getX(i), N.getY(i), N.getZ(i)]; let l = [amb, amb, amb * 1.05];
    for (const [x, y, z, r = 1, g = 0.95, b = 0.86, k = 1] of lamps) { const d = [x - p[0], y - p[1], z - p[2]], q = Math.hypot(...d) || 1, w = k * (0.25 + 0.75 * Math.max(0, (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / q)) * 0.95 / (0.55 + q * q * 0.32); l = [l[0] + r * w, l[1] + g * w, l[2] + b * w]; }
    if (extra) l = extra(p, l); C.setXYZ(i, c[0] * l[0], c[1] * l[1], c[2] * l[2]);
  }
  return geo;
}

export function createShip({ keep, canvasTexture, makeCanvas }) {
  const R = mulberry(41), basic = keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  // ------------------------------------------------ kabina
  const B = builder(), N = 14, w = TAU * RC / N * 1.02, wall = ['#c9ccd0', '#bfc3c8', '#d2d4d6'];
  for (let i = 0; i < N; i++) for (let k = 0; k < 5; k++) {
    const a = i / N * TAU, z = -4 + k * 2; if (i === 0 && k === 2) continue; B.box('#4a4f57', 0.04, w * 1.04, 2, Math.cos(a) * (RC + 0.05), Math.sin(a) * (RC + 0.05), z, 0, 0, a);                                                        // otwór na okno
    B.box(i === 11 || i === 10 ? '#5b6068' : wall[(i + k) % 3], 0.07, w * 0.965, 1.95, Math.cos(a) * RC, Math.sin(a) * RC, z, 0, 0, a);
    if (R() < 0.6 && !(Math.abs(i) < 2 && k === 2)) B.box(['#e8e6df', '#d8d4c8', '#9aa3ae', '#e8e6df'][R() * 4 | 0], 0.16 + 0.1 * R(), w * 0.8, 0.6 + 0.9 * R(), Math.cos(a) * (RC - 0.13), Math.sin(a) * (RC - 0.13), z + (R() - 0.5) * 0.4, 0, 0, a);      // torby i szafki
  }
  for (let k = 0; k < 6; k++) for (let i = 0; i < 28; i++) { const a = (i + 0.5) / 28 * TAU; B.box('#7d838b', 0.1, TAU * RC / 28, 0.07, Math.cos(a) * (RC - 0.05), Math.sin(a) * (RC - 0.05), -5 + k * 2, 0, 0, a); }
  // okno boczne: rama 2,0 × 0,95 m i uchwyty
  for (const s of [-1, 1]) { B.box('#e9ebee', 0.16, 0.1, 2.1, RC - 0.02, s * 0.5, 0).box('#e9ebee', 0.16, 1.05, 0.1, RC - 0.02, 0, s * 1.0).rod('#2f6fd0', [RC - 0.28, s * 0.64, -0.8], [RC - 0.28, s * 0.64, 0.8], 0.018); for (const z of [-0.8, 0.8]) B.rod('#2f6fd0', [RC - 0.28, s * 0.64, z], [RC - 0.05, s * 0.64, z], 0.014); }
  B.box('#3a3e44', 0.05, 0.96, 0.05, RC - 0.02, 0, 0);
  // lampy, poręcze, kable, kratki
  for (const [, , z] of LAMPS) B.box('#ffffff', 0.5, 0.05, 1.3, 0, 1.94, z).box('#8b9098', 0.62, 0.05, 1.42, 0, 1.98, z);
  for (const [x, y] of [[-1.35, 1.25], [1.35, 1.25], [-1.5, -1.05], [1.5, -1.05]]) { B.rod('#e0a92e', [x, y, -4.4], [x, y, 4.4], 0.018); for (let z = -4.4; z <= 4.41; z += 1.76) B.rod('#e0a92e', [x, y, z], [x * 1.16, y * 1.16, z], 0.013); }
  for (let j = 0; j < 7; j++) { let p = [-0.5 + j * 0.06, 1.86, -4.9]; for (let z = -4.2; z < 5; z += 0.7) { const q = [-0.62 + j * 0.055 + 0.04 * R(), 1.84 - 0.09 * R(), z]; B.rod(['#2b2e33', '#c23b2e', '#2b2e33', '#d8d8d8', '#2f6fd0', '#2b2e33', '#4e8f4a'][j], p, q, 0.012); p = q; } }
  // przód: ścianka z wielkim oknem, pulpit z ekranami, fotele
  B.box('#aab0b8', 4.3, 0.95, 0.08, 0, 1.42, -ZC).box('#aab0b8', 4.3, 1.25, 0.08, 0, -1.33, -ZC).box('#aab0b8', 1.2, 1.7, 0.08, -1.6, 0.12, -ZC).box('#aab0b8', 1.2, 1.7, 0.08, 1.6, 0.12, -ZC);
  B.box('#e9ebee', 2.15, 0.1, 0.18, 0, 0.93, -ZC + 0.03).box('#e9ebee', 2.15, 0.1, 0.18, 0, -0.7, -ZC + 0.03).box('#e9ebee', 0.1, 1.7, 0.18, -1.02, 0.12, -ZC + 0.03).box('#e9ebee', 0.1, 1.7, 0.18, 1.02, 0.12, -ZC + 0.03);
  B.box('#2d3036', 2.7, 0.08, 0.6, 0, -0.86, -4.62, 0.3).box('#3b3f46', 2.7, 0.55, 0.08, 0, -1.12, -4.38);
  for (let i = 0; i < 40; i++) B.box(['#ffb03a', '#59d07a', '#e8e8e8', '#59b4ff', '#c33'][R() * 5 | 0], 0.03, 0.02, 0.03, -1.2 + (i % 20) * 0.125, -0.8 - 0.09 * (i / 20 | 0), -4.72 + 0.28 * (i / 20 | 0), 0.3);
  for (const s of [-1, 1]) B.box('#3a4048', 0.5, 0.75, 0.1, s * 0.75, -1.05, -3.4, -0.2).box('#3a4048', 0.5, 0.1, 0.45, s * 0.75, -1.42, -3.65);
  // tył: schron – ścianki z worków z wodą, właz
  B.box('#9097a0', 4.3, 4.3, 0.08, 0, 0, ZC).cyl('#d6d9dd', 0.62, 0.62, 0.12, 0, 0, ZC - 0.08, Math.PI / 2).cyl('#6c727a', 0.5, 0.5, 0.16, 0, 0, ZC - 0.1, Math.PI / 2).add(new THREE.TorusGeometry(0.26, 0.022, 8, 28), '#d8b03a', 0, 0, ZC - 0.26).rod('#d8b03a', [-0.25, 0, ZC - 0.26], [0.25, 0, ZC - 0.26], 0.016).rod('#d8b03a', [0, -0.25, ZC - 0.26], [0, 0.25, ZC - 0.26], 0.016);
  for (let i = 0; i < 12; i++) for (let k = 0; k < 3; k++) { const a = i / 12 * TAU, q = RC - 0.24; if (i === 3) continue; B.add(new THREE.SphereGeometry(1, 10, 8), ['#7fb4d8', '#8cc0e0', '#74a8cc'][(i + k) % 3], Math.cos(a) * q, Math.sin(a) * q, 3.15 + k * 0.62, 0, 0, a, 0.16, 0.47, 0.3); }
  // bieżnia na „podłodze”
  B.box('#2a2c30', 0.75, 0.12, 1.7, 0.1, -1.66, 0.9).box('#17181a', 0.52, 0.02, 1.6, 0.1, -1.59, 0.9); for (const s of [-1, 1]) B.rod('#c9ccd0', [0.1 + s * 0.4, -1.6, 0.15], [0.1 + s * 0.4, -0.55, 0.05], 0.025); B.rod('#c9ccd0', [-0.3, -0.55, 0.05], [0.5, -0.55, 0.05], 0.025).box('#20242a', 0.34, 0.22, 0.04, 0.1, -0.45, 0.02, -0.4);
  // ogródek na lewej ścianie: trzy półki, liście i pomidory
  for (let s = 0; s < 3; s++) { const y = -0.95 + s * 0.72; B.box('#e4e6e8', 0.5, 0.05, 1.7, -1.62, y, -2).box('#f7a8ff', 0.36, 0.03, 1.5, -1.62, y + 0.62, -2).box('#5b4632', 0.4, 0.07, 1.6, -1.62, y + 0.05, -2);
    for (let i = 0; i < 26; i++) { const x = -1.62 + (R() - 0.5) * 0.32, z = -2.75 + R() * 1.5, h = 0.12 + 0.3 * R(); B.rod('#4d7a34', [x, y + 0.07, z], [x + (R() - 0.5) * 0.08, y + h, z + (R() - 0.5) * 0.08], 0.006); for (let j = 0; j < 5; j++) B.add(new THREE.SphereGeometry(1, 6, 4), ['#5fae3c', '#4a9632', '#7cc24a'][R() * 3 | 0], x + (R() - 0.5) * 0.14, y + h * (0.5 + 0.55 * R()), z + (R() - 0.5) * 0.14, R() * 3, R() * 3, 0, 0.055, 0.012, 0.03); if (s === 1 && i % 3 === 0) B.ball(i % 2 ? '#d23a22' : '#e07a2a', 0.028, x + 0.04, y + h * 0.6, z); } }
  // śpiwory na lewej ścianie i zdjęcia nad nimi
  for (const z of [1.5, 2.4]) B.add(new THREE.CapsuleGeometry(0.33, 0.95, 5, 14), z < 2 ? '#3f6a9c' : '#8a4a3a', -1.6, -0.52, z, 0, 0, 0, 0.95, 1, 1.22).box('#d8d4c8', 0.1, 0.3, 0.4, -1.86, 0.62, z);
  const garden = (p, l) => { const k = Math.max(0, 1 - Math.hypot(p[0] + 1.4, (p[1] - 0.1) * 0.6, p[2] + 2) / 1.6); return [l[0] + 0.55 * k, l[1] + 0.2 * k, l[2] + 0.6 * k]; };
  const cabin = new THREE.Mesh(keep(bake(B.geo(), LAMPS, 0.2, garden)), basic);
  // ekrany na pulpicie: proste wykresy
  const [sv, g] = makeCanvas(1024, 256); g.fillStyle = '#07111f'; g.fillRect(0, 0, 1024, 256);
  for (let k = 0; k < 4; k++) { g.save(); g.translate(k * 256, 0); g.strokeStyle = '#23405f'; g.lineWidth = 2; g.strokeRect(6, 6, 244, 244); g.strokeStyle = ['#59b4ff', '#ffb040', '#59d07a', '#59b4ff'][k]; g.lineWidth = 4; g.beginPath(); for (let x = 0; x < 230; x += 4) g.lineTo(14 + x, 128 + 60 * Math.sin(x * (0.03 + 0.02 * k)) * Math.exp(-x * 0.004 * k)); g.stroke(); g.fillStyle = '#9fc0e0'; for (let i = 0; i < 5; i++) g.fillRect(16, 200 + i * 9, 40 + 150 * R(), 4); g.restore(); }
  const st = keep(canvasTexture(sv)), scrM = keep(new THREE.MeshBasicMaterial({ map: st }));
  for (let k = 0; k < 4; k++) { const q = keep(new THREE.PlaneGeometry(0.5, 0.34)); q.attributes.uv.setXY(0, k / 4, 1); q.attributes.uv.setXY(1, (k + 1) / 4, 1); q.attributes.uv.setXY(2, k / 4, 0); q.attributes.uv.setXY(3, (k + 1) / 4, 0); const m = new THREE.Mesh(q, scrM); m.position.set(-0.9 + k * 0.6, -1.02, -4.32); m.rotation.x = -0.25; cabin.add(m); }

  // ------------------------------------------------ kapsuła (dokowanie i przesiadka do lądownika): rama okna i pulpit
  const K = builder(), c = '#565b63', d = '#33373d';
  K.box(c, 3.2, 0.7, 0.12, 0, 1.05, -0.95, 0.35).box(c, 0.9, 2.2, 0.12, -1.35, 0.1, -0.85, 0, 0.5).box(c, 0.9, 2.2, 0.12, 1.35, 0.1, -0.85, 0, -0.5).box(c, 3.2, 1.0, 0.12, 0, -1.06, -0.9, -0.45).box(d, 0.06, 1.5, 0.06, -0.42, 0.1, -1.02).box(d, 0.06, 1.5, 0.06, 0.42, 0.1, -1.02);
  K.box(c, 0.1, 2.6, 3, -1.6, 0, 0.7).box(c, 0.1, 2.6, 3, 1.6, 0, 0.7).box(d, 3.3, 0.1, 3, 0, 1.3, 0.6).box(d, 3.3, 0.1, 3.2, 0, -1.4, 0.5).box(c, 3.3, 2.8, 0.1, 0, 0, 2.1).box('#23262b', 1.9, 0.06, 0.4, 0, -0.74, -0.8, 0.4);
  for (let i = 0; i < 22; i++) K.box(['#ffb03a', '#59d07a', '#e8e8e8', '#59b4ff'][i % 4], 0.03, 0.03, 0.03, -0.85 + (i % 11) * 0.17, -0.69 - 0.05 * (i / 11 | 0), -0.86 + 0.13 * (i / 11 | 0));
  const cap = new THREE.Mesh(keep(bake(K.geo(), [[0, 0.9, 0.3, 1, 0.9, 0.75, 0.6]], 0.16)), basic);

  // ------------------------------------------------ statek z zewnątrz
  const E = builder(); E.cyl('#e6e7e9', RC + 0.18, RC + 0.18, 10.2, 0, 0, 0, Math.PI / 2).cyl('#b9bec5', RC + 0.22, RC + 0.22, 0.3, 0, 0, -3.1, Math.PI / 2).cyl('#b9bec5', RC + 0.22, RC + 0.22, 0.3, 0, 0, 3.1, Math.PI / 2).cyl('#d0a24a', RC + 0.2, RC + 0.2, 1.1, 0, 0, 4.4, Math.PI / 2);
  E.box('#111820', 0.06, 0.95, 2.0, RC + 0.18, 0, 0).box('#111820', 2.0, 1.5, 0.06, 0, 0.12, -5.12).cyl('#c4c8ce', 0.7, 0.8, 0.9, 0, -1.1, -5.4, Math.PI / 2).cyl('#3a3e44', 0.55, 0.55, 0.1, 0, -1.1, -5.88, Math.PI / 2);
  E.add(new THREE.TorusGeometry(RC + 0.12, 0.09, 8, 40), '#8d939c', 0, 0, -5.1).add(new THREE.TorusGeometry(0.68, 0.06, 8, 32), '#e0a92e', 0, -1.1, -5.86); for (const s of [-1, 1]) E.box('#c8452f', 0.5, 0.12, 0.04, s * 1.45, -0.9, -5.12).cyl('#5b6068', 0.16, 0.22, 0.22, s * 1.55, 1.15, -5.15, Math.PI / 2).rod('#c9ccd0', [s * 1.1, -0.7, -5.2], [s * 1.1, 0.95, -5.2], 0.025); E.box('#e9ebee', 2.2, 0.08, 0.1, 0, 0.92, -5.14).box('#e9ebee', 2.2, 0.08, 0.1, 0, -0.68, -5.14).box('#e9ebee', 0.08, 1.6, 0.1, -1.06, 0.12, -5.14).box('#e9ebee', 0.08, 1.6, 0.1, 1.06, 0.12, -5.14);
  // lądownik pod spodem kabiny: stożek z osłoną cieplną
  E.cyl('#d9d4c8', 0.9, 2.2, 2.4, 0, -4.1, 0.5).cyl('#6b4a34', 2.25, 1.6, 0.55, 0, -5.55, 0.5).cyl('#b9bec5', 0.55, 0.55, 0.9, 0, -2.6, 0.5);
  // kratownica, zbiorniki, chłodnice, silniki
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8, x = Math.cos(a) * 0.9, y = Math.sin(a) * 0.9; E.rod('#b7bcc4', [x, y, 5], [x, y, 25], 0.07); for (let z = 5; z < 25; z += 2) { const b = a + TAU / 4; E.rod('#8d939c', [x, y, z], [Math.cos(b) * 0.9, Math.sin(b) * 0.9, z + 2], 0.045); } E.add(new THREE.CapsuleGeometry(1.55, 6.5, 8, 24), i % 2 ? '#dfe2e6' : '#d79b45', Math.cos(a) * 2.9, Math.sin(a) * 2.9, 18, Math.PI / 2); }
  for (const s of [-1, 1]) E.box('#f0f1f3', 0.06, 5.5, 4.5, 0, s * 5, 9.2).rod('#9aa0a8', [0, 0, 9.2], [0, s * 7.8, 9.2], 0.07);
  for (const [x, y] of [[0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]]) E.cyl('#4a443e', 0.72, 0.25, 1.7, x, y, 26.2, -Math.PI / 2);
  E.cyl('#8d939c', 1.9, 1.9, 0.4, 0, 0, 25.1, Math.PI / 2); E.add(new THREE.SphereGeometry(1.1, 20, 10, 0, TAU, 0, 1.1), '#f0f1f3', 0, 2.9, 5.8, 0.9, 0, 0);
  const lam = keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x0a0d14 })), hull = E.mesh(lam);
  // skrzydła z ogniwami – widać je też przez boczne okno
  const [pv, pg] = makeCanvas(512, 256); pg.fillStyle = '#0d1a3a'; pg.fillRect(0, 0, 512, 256); for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { pg.fillStyle = `hsl(${218 + R() * 8},60%,${17 + R() * 7}%)`; pg.fillRect(x * 32 + 2, y * 32 + 2, 28, 28); } pg.fillStyle = '#c9a24a'; for (let x = 0; x < 512; x += 128) pg.fillRect(x, 0, 4, 256);
  const pt = keep(canvasTexture(pv)); pt.wrapS = pt.wrapT = THREE.RepeatWrapping; pt.repeat.set(2, 1); const wings = new THREE.Group(), wm = keep(new THREE.MeshLambertMaterial({ map: pt, side: THREE.DoubleSide, emissive: 0x080c18 })), wg = keep(new THREE.PlaneGeometry(14, 4.4));
  const WB = builder(); for (const s of [-1, 1]) { const m = new THREE.Mesh(wg, wm); m.position.set(s * 11, 0, 11.5); m.rotation.x = -0.35; wings.add(m); WB.rod('#b7bcc4', [s * 0.9, 0, 11.5], [s * 18.2, 0, 11.5], 0.08); } wings.add(WB.mesh(lam));
  return { cabin, cap, hull, wings, basic };
}

// drobiazgi unoszące się w kabinie (każdy to osobna siatka) + kula wody
export function createThings({ keep, parent }) {
  const mat = keep(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x181818 })), L = [], add = (m, r) => { parent.add(m); L.push({ m, r, p: [0, 0, 0], v: [0, 0, 0], w: [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5] }); return m; }, mk = (f, r) => { const b = builder(); f(b); return add(b.mesh(mat), r); };
  mk(b => b.ball('#d23a22', 0.036, 0, 0, 0).cyl('#4d7a34', 0.012, 0.003, 0.02, 0, 0.038, 0), 0.04);                                        // pomidor
  mk(b => b.cyl('#1f4f9c', 0.006, 0.006, 0.13, 0, 0, 0).cyl('#e8e8e8', 0.006, 0.001, 0.02, 0, -0.075, 0), 0.05);                         // długopis
  mk(b => b.ball('#4f9be8', 0.045, 0, 0, 0).add(new THREE.TorusGeometry(0.07, 0.009, 8, 28), '#f0c060', 0, 0, 0, 1.2).ball('#111111', 0.007, -0.016, 0.01, 0.042).ball('#111111', 0.007, 0.016, 0.01, 0.042), 0.07);   // maskotka z rakiety
  mk(b => b.cyl('#d9dce0', 0.004, 0.004, 0.13, 0, 0, 0).add(new THREE.SphereGeometry(1, 12, 8), '#d9dce0', 0, 0.08, 0, 0, 0, 0, 0.018, 0.026, 0.006), 0.06);     // łyżka
  mk(b => b.box('#f4f2ea', 0.15, 0.11, 0.004, 0, 0, 0).box('#6fb3e8', 0.13, 0.05, 0.005, 0, 0.022, 0.001).box('#e0c98a', 0.13, 0.04, 0.005, 0, -0.024, 0.001).ball('#ffd23a', 0.009, 0.04, 0.03, 0.003), 0.07);   // zdjęcie plaży
  mk(b => b.box('#c8452f', 0.12, 0.17, 0.03, 0, 0, 0).box('#f4f2ea', 0.09, 0.05, 0.032, 0, 0.03, 0), 0.08);                              // paczka jedzenia
  mk(b => b.box('#22252b', 0.2, 0.14, 0.01, 0, 0, 0).box('#59b4ff', 0.18, 0.12, 0.011, 0, 0, 0.0005), 0.1);                              // tablet
  const water = add(new THREE.Mesh(keep(new THREE.SphereGeometry(0.055, 28, 20)), keep(new THREE.MeshPhongMaterial({ color: 0x9fd0f0, transparent: true, opacity: 0.45, specular: 0xffffff, shininess: 120, emissive: 0x16303f, depthWrite: false }))), 0.06); water.renderOrder = 4;
  return { list: L, water };
}
