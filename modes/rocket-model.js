// Model rakiety dwustopniowej z kapsułą (własny projekt) i stanowiska startowego.
// Oś +y = nos, podstawa silników w y = 0. Kadłub ma rysowaną w kodzie okładzinę: panele, spawy, szron na zbiornikach, okopcenia.
import * as THREE from 'three';
import { mulberry } from './pad-ground.js';

export const R = 1.83;
const TAU = Math.PI * 2;

export function createRocketModel({ keep, makeCanvas, canvasTexture }) {
  const booster = new THREE.Group(), upper = new THREE.Group(), capsule = new THREE.Group(); upper.add(capsule);
  const rnd = mulberry(17);
  // okładzina: u – dookoła, v – wzdłuż; zwraca kolor i mapę wypukłości
  function skin(W, H, len, paint) {
    const [cv, g] = makeCanvas(W, H), [bv, b] = makeCanvas(W, H), Y = m => H * (1 - m / len);
    g.fillStyle = '#eceae4'; g.fillRect(0, 0, W, H); b.fillStyle = '#808080'; b.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '120,116,108'},${0.02 + rnd() * 0.05})`; g.fillRect(rnd() * W, rnd() * H, 6 + rnd() * 90, 20 + rnd() * 260); }
    const ring = (m, dark = 0.35, w = 2) => { g.fillStyle = `rgba(60,58,54,${dark})`; g.fillRect(0, Y(m), W, w); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, Y(m) + w, W, 1); b.fillStyle = '#5a5a5a'; b.fillRect(0, Y(m), W, w + 1); b.fillStyle = '#a8a8a8'; b.fillRect(0, Y(m) + w + 1, W, 2); };
    paint({ g, b, W, H, Y, ring });
    const map = keep(canvasTexture(cv)), bump = keep(canvasTexture(bv)); for (const t of [map, bump]) { t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; } bump.colorSpace = THREE.NoColorSpace;
    return keep(new THREE.MeshPhongMaterial({ map, bumpMap: bump, bumpScale: 1.2, specular: 0x3a3a3a, shininess: 38 }));
  }
  const streaks = (o, m0, m1, n, col) => { for (let i = 0; i < n; i++) { const x = rnd() * o.W, l = (0.3 + rnd()) * (m1 - m0) * 0.7, gr = o.g.createLinearGradient(0, o.Y(m0), 0, o.Y(m0 + l)); gr.addColorStop(0, `rgba(${col},${0.10 + rnd() * 0.25})`); gr.addColorStop(1, `rgba(${col},0)`); o.g.fillStyle = gr; o.g.fillRect(x, o.Y(m0 + l), 2 + rnd() * 16, o.Y(m0) - o.Y(m0 + l)); } };
  // polska flaga i nazwa – pionowo na kadłubie
  function markings(o, u, m, h, text) {
    const { g, W, Y } = o, x = u * W, fw = W * 0.15, fh = (Y(0) - Y(1)) * 1.08;
    g.fillStyle = '#ffffff'; g.fillRect(x - fw / 2, Y(m), fw, fh / 2); g.fillStyle = '#d4213d'; g.fillRect(x - fw / 2, Y(m) + fh / 2, fw, fh / 2); g.strokeStyle = 'rgba(40,40,40,0.5)'; g.lineWidth = 1; g.strokeRect(x - fw / 2, Y(m), fw, fh);
    if (!text) return; g.save(); g.translate(x, Y(m - 1.7)); g.rotate(Math.PI / 2); g.scale(1, (W / (TAU * R)) / ((Y(0) - Y(1)))); g.fillStyle = '#1d3a6b'; g.font = `800 ${h}px system-ui, sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(text, 0, 0); g.restore();
  }
  const L1 = 42, m1 = skin(1024, 4096, L1, o => {
    const { g, W, H, Y, ring } = o;
    for (let m = 1.8; m < L1; m += 1.83) ring(m, 0.16, 1);
    for (const m of [4, 17.2, 18.4, 41.2]) ring(m, 0.5, 4);
    // szron na zbiorniku ciekłego tlenu (górna część) – białawy, z ciemniejszymi plamami
    for (let i = 0; i < 900; i++) { const y = 18.6 + rnd() * 22; g.fillStyle = `rgba(${rnd() < 0.8 ? '255,255,255' : '196,206,214'},${0.05 + rnd() * 0.12})`; g.beginPath(); g.ellipse(rnd() * W, Y(y), 8 + rnd() * 60, 4 + rnd() * 22, 0, 0, TAU); g.fill(); }
    // okopcenie po poprzednich lotach: od dołu, ze smugami; miejsca po złożonych nogach zostały jasne
    const gr = g.createLinearGradient(0, H, 0, Y(19)); gr.addColorStop(0, 'rgba(52,46,40,0.62)'); gr.addColorStop(0.35, 'rgba(92,84,74,0.42)'); gr.addColorStop(1, 'rgba(120,112,100,0.10)'); g.fillStyle = gr; g.fillRect(0, Y(18.4), W, H - Y(18.4));
    streaks(o, 0, 26, 240, '34,30,26'); streaks(o, 17, 34, 90, '96,90,82');
    g.fillStyle = 'rgba(44,42,40,0.72)'; g.fillRect(0, Y(2.6), W, H);
    // tunel kablowy
    for (const u of [0.02, 0.52]) { g.fillStyle = 'rgba(210,208,200,0.9)'; g.fillRect(u * W, Y(40), 20, Y(3) - Y(40)); g.strokeStyle = 'rgba(40,40,40,0.5)'; g.lineWidth = 2; g.strokeRect(u * W, Y(40), 20, Y(3) - Y(40)); }
    markings(o, 0.27, 38.5, 190, 'BAŁTYK'); markings(o, 0.77, 38.5, 190, 'BAŁTYK');
  });
  const L2 = 13.4, m2 = skin(1024, 1536, L2, o => { for (let m = 1.2; m < L2; m += 1.6) o.ring(m, 0.14, 1); for (const m of [0.4, 5.6, 12.8]) o.ring(m, 0.5, 4); for (let i = 0; i < 300; i++) { o.g.fillStyle = `rgba(255,255,255,${0.05 + rnd() * 0.12})`; o.g.beginPath(); o.g.ellipse(rnd() * o.W, o.Y(5.8 + rnd() * 6.8), 10 + rnd() * 50, 5 + rnd() * 20, 0, 0, TAU); o.g.fill(); } markings(o, 0.27, 11.6, 0, ''); markings(o, 0.77, 11.6, 0, ''); });
  const white = keep(new THREE.MeshPhongMaterial({ color: 0xe8e6e0, specular: 0x303030, shininess: 30 })), black = keep(new THREE.MeshPhongMaterial({ color: 0x18191b, specular: 0x2c2c2c, shininess: 24 }));
  const metal = keep(new THREE.MeshPhongMaterial({ color: 0x8b8f94, specular: 0x9a9a9a, shininess: 60 })), engM = keep(new THREE.MeshPhongMaterial({ color: 0x4a443e, specular: 0x6a6058, shininess: 50, side: THREE.DoubleSide, emissive: 0x000000 }));
  const glass = keep(new THREE.MeshPhongMaterial({ color: 0x0a0e14, specular: 0xffffff, shininess: 160 }));
  const add = (p, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); p.add(m); return m; };
  const tube = (p, r0, r1, h, mat, y, seg = 48, open = true) => add(p, new THREE.CylinderGeometry(r1, r0, h, seg, 1, open), mat, 0, y + h / 2, 0);
  const box = (p, w, h, d, mat, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z);

  // ---------------------------------------------------------------- pierwszy stopień
  tube(booster, R, R, L1, m1, 0);
  tube(booster, R + 0.02, R + 0.02, 5.2, black, 42);                     // pierścień między stopniami (włókno węglowe)
  // wnętrze pierścienia (widać je po odłączeniu): ścianka, dno i cztery popychacze
  const inner = keep(new THREE.MeshPhongMaterial({ color: 0x3a3c40, specular: 0x2a2a2a, shininess: 20, side: THREE.BackSide }));
  tube(booster, R - 0.05, R - 0.05, 5.15, inner, 42); add(booster, new THREE.SphereGeometry(R - 0.06, 36, 8, 0, TAU, 0, Math.PI / 2).scale(1, 0.4, 1), white, 0, 42.02, 0); add(booster, new THREE.RingGeometry(R - 0.12, R + 0.02, 48).rotateX(-Math.PI / 2), metal, 0, 47.17, 0);
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4; add(booster, new THREE.CylinderGeometry(0.07, 0.1, 4.6, 10), metal, 1.52 * Math.cos(a), 44.9, 1.52 * Math.sin(a)); }
  for (const y of [42.05, 44.4, 47.1]) add(booster, new THREE.TorusGeometry(R + 0.02, 0.035, 6, 48).rotateX(Math.PI / 2), metal, 0, y, 0);
  add(booster, new THREE.CircleGeometry(R, 40).rotateX(Math.PI / 2), black, 0, 0.02, 0);
  // dzwony dziewięciu silników: prawdziwy kształt dyszy (Lavala), rurki i pierścienie
  const bell = (rt, re, len) => { const q = []; for (let i = 0; i <= 14; i++) { const s = i / 14; q.push(new THREE.Vector2(rt + (re - rt) * Math.sin(Math.min(1, s * 1.06) * Math.PI / 2) ** 0.85, -len * s)); } return new THREE.LatheGeometry(q, 24); };
  const b1 = keep(bell(0.14, 0.46, 1.25)), engines = [];
  for (let i = 0; i < 9; i++) {
    const a = i * TAU / 8 + TAU / 16, rr = i === 8 ? 0 : 1.22, e = new THREE.Group(); e.position.set(rr * Math.cos(a), -0.2, rr * Math.sin(a)); booster.add(e); engines.push(e);
    add(e, b1, engM); add(e, new THREE.CylinderGeometry(0.2, 0.15, 0.5, 14), metal, 0, 0.12, 0); add(e, new THREE.TorusGeometry(0.33, 0.025, 6, 20).rotateX(Math.PI / 2), metal, 0, -0.55, 0);
    const t = add(e, new THREE.CylinderGeometry(0.09, 0.09, 0.9, 8), metal, 0.3, -0.1, 0.1); t.rotation.z = 0.35;
  }
  // cztery złożone nogi, na końcach „lotki” kratowe
  const legs = [], fins = [];
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4 + TAU / 8, piv = new THREE.Group(); piv.rotation.y = -a; booster.add(piv);
    const lg = new THREE.Group(); lg.position.set(R + 0.05, 0.9, 0); piv.add(lg); legs.push(lg);
    const sh = new THREE.Shape(); sh.moveTo(-0.95, 0); sh.quadraticCurveTo(-1.0, 5.2, -0.28, 9.4); sh.lineTo(0.28, 9.4); sh.quadraticCurveTo(1.0, 5.2, 0.95, 0); sh.closePath();
    add(lg, new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 10 }).rotateY(Math.PI / 2), black);
    box(lg, 0.16, 7.4, 0.2, metal, 0.3, 4.2, 0); add(lg, new THREE.SphereGeometry(0.16, 10, 8), metal, 0.24, 9.2, 0);
    const f = new THREE.Group(); f.position.set(R + 0.06, 45.9, 0); f.rotation.y = TAU / 8; const pf = new THREE.Group(); pf.rotation.y = -a - TAU / 8; booster.add(pf); pf.add(f); f.rotation.y = 0; fins.push(f);
    box(f, 0.12, 0.5, 0.5, metal, 0.05, 0, 0);
    for (let k = 0; k < 6; k++) { box(f, 0.22, 0.035, 1.25, metal, 0.18, -0.95 + k * 0.27, 0); box(f, 0.22, 1.38, 0.035, metal, 0.18, -0.27, -0.61 + k * 0.244); }
  }

  // ---------------------------------------------------------------- drugi stopień
  const mv = add(upper, bell(0.2, 1.42, 3.3), keep(new THREE.MeshPhongMaterial({ color: 0x5a3626, specular: 0x7a5a48, shininess: 40, side: THREE.DoubleSide, emissive: 0x000000 })), 0, 45.9, 0); const nozzle = mv.material;
  add(upper, new THREE.CylinderGeometry(0.34, 0.22, 0.9, 16), metal, 0, 46.3, 0); add(upper, new THREE.TorusGeometry(0.6, 0.05, 6, 24).rotateX(Math.PI / 2), metal, 0, 45.2, 0);
  add(upper, new THREE.SphereGeometry(R, 40, 10, 0, TAU, Math.PI / 2, Math.PI / 2).scale(1, 0.32, 1), white, 0, 47.2, 0);
  tube(upper, R, R, L2, m2, 47.2);
  // bagażnik kapsuły: po jednej stronie ogniwa słoneczne, po drugiej radiator; dwie płetwy
  tube(upper, R, R, 3.2, white, 60.6);
  const [sv, sg] = makeCanvas(512, 256); sg.fillStyle = '#101a34'; sg.fillRect(0, 0, 512, 256); for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { sg.fillStyle = `hsl(222,${52 + rnd() * 12}%,${13 + rnd() * 5}%)`; sg.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29); sg.fillStyle = 'rgba(190,200,220,0.35)'; sg.fillRect(x * 32 + 10, y * 32 + 1, 1, 30); sg.fillRect(x * 32 + 21, y * 32 + 1, 1, 30); }
  add(upper, new THREE.CylinderGeometry(R + 0.012, R + 0.012, 2.9, 32, 1, true, 0, Math.PI), keep(new THREE.MeshPhongMaterial({ map: keep(canvasTexture(sv)), specular: 0x8899bb, shininess: 80 })), 0, 62.2, 0);
  for (const s of [0, 1]) { const f = new THREE.Shape(); f.moveTo(0, 0); f.lineTo(0.8, 0); f.lineTo(0.55, 2.3); f.lineTo(0, 3.0); f.closePath(); const m = add(upper, new THREE.ExtrudeGeometry(f, { depth: 0.09, bevelEnabled: false }).translate(0, 0, -0.045), white, 0, 60.7, 0); m.rotation.y = s * Math.PI; m.position.set(Math.cos(s * Math.PI) * (R - 0.02), 60.7, 0); }

  // ---------------------------------------------------------------- kapsuła: stożek z zaokrągleniami, okna, silniki ratunkowe, osłona nosa
  const prof = [[R, 63.8], [R, 64.15], [R * 0.985, 64.35], [1.70, 65.2], [1.50, 66.4], [1.26, 67.5], [1.10, 68.0], [1.02, 68.2], [0.92, 68.6], [0.70, 69.0], [0.38, 69.28], [0.001, 69.36]].map(([r, y]) => new THREE.Vector2(r, y));
  const [kv, kg] = makeCanvas(1024, 512); kg.fillStyle = '#efede8'; kg.fillRect(0, 0, 1024, 512); kg.strokeStyle = 'rgba(70,70,70,0.35)'; kg.lineWidth = 2; for (let x = 0; x < 1024; x += 128) { kg.beginPath(); kg.moveTo(x, 90); kg.lineTo(x, 512); kg.stroke(); } for (const y of [88, 250, 470]) { kg.beginPath(); kg.moveTo(0, y); kg.lineTo(1024, y); kg.stroke(); } kg.fillStyle = 'rgba(40,40,42,0.92)'; kg.fillRect(0, 478, 1024, 34);
  kg.fillStyle = '#ffffff'; kg.fillRect(470, 300, 84, 26); kg.fillStyle = '#d4213d'; kg.fillRect(470, 326, 84, 26);
  add(capsule, new THREE.LatheGeometry(prof, 56), keep(new THREE.MeshPhongMaterial({ map: keep(canvasTexture(kv)), specular: 0x333333, shininess: 36 })));
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4 + TAU / 8, piv = new THREE.Group(); piv.rotation.y = -a; capsule.add(piv);
    const w = new THREE.Group(); w.position.set(1.632, 65.75, 0); w.rotation.z = 0.165; piv.add(w);
    const fr = new THREE.Shape(); fr.absellipse(0, 0, 0.30, 0.38, 0, TAU); add(w, new THREE.ShapeGeometry(fr, 20).rotateY(Math.PI / 2), black, 0.0, 0, 0); const gl = new THREE.Shape(); gl.absellipse(0, 0, 0.23, 0.31, 0, TAU); add(w, new THREE.ShapeGeometry(gl, 20).rotateY(Math.PI / 2), glass, 0.012, 0, 0);
    const pod = new THREE.Group(); pod.rotation.y = -a - TAU / 8; capsule.add(pod); const pd = add(pod, new THREE.CapsuleGeometry(0.34, 1.0, 6, 14).scale(0.55, 1, 1.15), white, 1.63, 65.25, 0); pd.rotation.z = 0.16;
    for (const z of [-0.2, 0.2]) add(pod, new THREE.CircleGeometry(0.11, 14).rotateX(Math.PI / 2), black, 1.84, 64.55, z);
  }
  // cienki pierścień usztywniający dyszę – po rozgrzaniu odpada
  const ringM = keep(new THREE.MeshPhongMaterial({ color: 0x9a9088, specular: 0x888888, shininess: 50, emissive: 0x000000 })), ring = add(upper, new THREE.TorusGeometry(1.44, 0.045, 6, 48).rotateX(Math.PI / 2), ringM, 0, 42.72, 0);
  return { booster, upper, capsule, nozzle, engines, legs, fins, bells: engM, ring, ringM };
}

// Stanowisko: płyta, stół z zaczepami, rów płomieniowy, kratowa wieża z rękawem dla załogi, maszty odgromowe, zbiornik wody.
// M – zbieracz ścianek z kolobrzeg.js (jedna siatka = jedno rysowanie).
// Mg – to, co leży na ziemi (bez rzucanego cienia)
export function buildPad(M, Mg, MOUNT_H) {
  const conc = [176, 172, 162], conc2 = [150, 147, 140], steel = [112, 116, 122], dark = [44, 44, 46], red = [176, 58, 40], whiteC = [226, 226, 222], TA = Math.PI * 2;
  const beam = (a, b, w, col, k = 2) => {                                 // belka między dwoma punktami
    const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), y = d.map(v => v / l), t = Math.abs(y[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
    let x = [t[1] * y[2] - t[2] * y[1], t[2] * y[0] - t[0] * y[2], t[0] * y[1] - t[1] * y[0]]; const lx = Math.hypot(...x); x = x.map(v => v / lx); const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], h = w / 2;
    const P = (e, u, v) => e.map((c, i) => c + x[i] * u * h + z[i] * v * h);
    for (const [u0, v0, u1, v1, n] of [[-1, 1, 1, 1, z], [1, 1, 1, -1, x], [1, -1, -1, -1, z.map(v => -v)], [-1, -1, -1, 1, x.map(v => -v)]]) M.quad(P(a, u0, v0), P(a, u1, v1), P(b, u1, v1), P(b, u0, v0), n, col, k, 0, [9, 9]);
  };
  const truss = (cx, cz, w0, w1, y0, y1, n, t, col) => {                  // kratownica
    const c = (i, y) => { const f = (y - y0) / (y1 - y0), w = (w0 + (w1 - w0) * f) / 2; return [cx + [-w, w, w, -w][i], y, cz + [-w, -w, w, w][i]]; };
    for (let i = 0; i < 4; i++) beam(c(i, y0), c(i, y1), t, col);
    for (let k = 0; k < n; k++) { const a = y0 + (y1 - y0) * k / n, b = y0 + (y1 - y0) * (k + 1) / n; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; beam(c(i, b), c(j, b), t * 0.6, col); beam(k % 2 ? c(i, a) : c(j, a), k % 2 ? c(j, b) : c(i, b), t * 0.45, col); } }
  };
  Mg.cyl(0, -0.8, 0, 62, 62, 1.1, conc, 48); Mg.box(0, 0.05, 0, 26, 0.33, 26, conc2);
  // stół startowy: cztery filary, płyta z otworem (tu: cztery belki), zaczepy trzymające rakietę
  for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) M.box(x, 0.4, z, 3, MOUNT_H - 1.6, 3, conc);
  for (const s of [-1, 1]) { M.box(s * 5.2, MOUNT_H - 1.4, 0, 4.6, 1.5, 15, steel); M.box(0, MOUNT_H - 1.4, s * 5.2, 6, 1.5, 4.6, steel); }
  for (let i = 0; i < 4; i++) { const a = i * TA / 4, c = Math.cos(a), s = Math.sin(a); beam([c * 4.2, MOUNT_H, s * 4.2], [c * 2.15, MOUNT_H + 1.5, s * 2.15], 0.55, red); }
  // rów płomieniowy: spaliny skręcają na północ, w stronę morza
  M.box(-9.5, -0.5, -90, 3, 3.2, 150, conc); M.box(9.5, -0.5, -90, 3, 3.2, 150, conc); Mg.box(0, 0.05, -90, 16, 0.4, 150, dark);
  M.quad([-7, 0.4, -14], [7, 0.4, -14], [7, 4.2, 4], [-7, 4.2, 4], [0, 0.97, -0.24], [70, 62, 56]);
  // wieża z windą
  const tx = -15, H = 84; truss(tx, 0, 9, 9, 0.3, H, 20, 0.62, [150, 154, 158]);
  for (let y = 8; y < H; y += 8.37) M.box(tx, y, 0, 8.6, 0.18, 8.6, [96, 100, 104]);
  M.box(tx - 2.2, 0.3, 0, 2.6, H + 2, 3, [128, 132, 138]); M.box(tx, H, 0, 10, 0.8, 10, red); truss(tx, 0, 2.4, 0.5, H + 0.8, H + 26, 7, 0.22, red);
  // rękaw dla załogi (odsunięty) z białą komorą i przewody paliwowe do drugiego stopnia
  truss(0, 0, 0, 0, 0, 1, 0, 0.01, steel);
  { const y = 65.5, a = 1.15, c = Math.cos(a), s = Math.sin(a); M.box(tx + 4 + c * 6, y, -s * 6 - 2, 13, 2.5, 2, whiteC, 2, -a); M.box(tx + 4 + c * 13.5, y - 0.2, -s * 13.5 - 2, 3.4, 3, 3.2, whiteC, 2, -a); }
  for (const y of [47.5, 58]) { beam([tx + 4.5, y, 3], [tx + 9.4, y + 0.8, 5.5], 0.5, steel); beam([tx + 4.5, y - 2, 3], [tx + 9.4, y + 0.5, 5.5], 0.25, steel); }
  // maszty odgromowe z linami
  const T = [[92, 84], [-96, 88], [90, -96], [-94, -92]]; for (const [x, z] of T) { truss(x, z, 6, 1.6, 0, 118, 16, 0.42, whiteC); M.cyl(x, 118, z, 0.7, 0.25, 22, whiteC, 8); }
  for (let i = 0; i < 4; i++) { const [a, b] = [T[[0, 1, 3, 2][i]], T[[1, 3, 2, 0][i]]]; let p = null; for (let k = 0; k <= 8; k++) { const f = k / 8, q = [a[0] + (b[0] - a[0]) * f, 137 - 22 * f * (1 - f), a[1] + (b[1] - a[1]) * f]; if (p) beam(p, q, 0.09, dark); p = q; } }
  // zbiornik wody do tłumienia hałasu i rury
  const wx = -58, wz = 40; for (let i = 0; i < 6; i++) { const a = i * TA / 6; beam([wx + 8 * Math.cos(a), 0, wz + 8 * Math.sin(a)], [wx + 5 * Math.cos(a), 40, wz + 5 * Math.sin(a)], 0.7, whiteC); } M.cyl(wx, 0, wz, 1.1, 1.1, 40, whiteC, 12);
  M.cyl(wx, 37, wz, 2, 8.5, 4, whiteC, 24); M.cyl(wx, 41, wz, 8.5, 8.5, 9, whiteC, 24); M.cyl(wx, 50, wz, 8.5, 1, 4, whiteC, 24); beam([wx, 1.4, wz], [-8, 1.4, 6], 1.3, whiteC);
  // reflektory
  for (const [x, z] of [[44, 30], [-40, -44], [46, -40], [30, 48]]) { beam([x, 0, z], [x, 22, z], 0.5, steel); M.box(x, 22, z, 4, 1.8, 0.6, [255, 246, 224], 3, Math.atan2(-x, z) + 0); }
}
