// Otwarty łazik dla dwóch osób (wzorowany na łaziku LRV z Apollo 15–17: 3,1 m długości, rozstaw osi 2,3 m, koła z siatki drucianej)
// i jego jazda: cztery koła na sprężynach, przyczepność zależna od nacisku – im słabsze ciążenie, tym dłuższe hamowanie i wyższe podskoki.
import * as THREE from 'three';
import { DEG, clamp, builder, vadd } from './kit.js';

const WX = 0.92, WZ = 1.15, WR = 0.41, REST = 0.62, M = 700, MU = 0.72;        // pół rozstawu kół i osi, promień koła, prześwit, masa z załogą
export const SEAT = [-0.42, 1.52, 0.18];                                        // oczy kierowcy (przód = −z)

export function createRover({ mat, accent = '#d8792a', keep = x => x }) {
  const g = new THREE.Group(), al = '#c9ccd0', dk = '#3a3d42', gold = '#c79a3a', B = builder();
  B.box(al, 1.45, 0.07, 3.0, 0, 0, 0); for (const s of [-1, 1]) { B.box('#a3a7ad', 0.07, 0.11, 3.1, s * 0.72, 0.01, 0); for (const z of [-WZ, WZ]) { B.rod(dk, [s * 0.6, 0, z], [s * 0.86, -0.1, z], 0.045); B.add(new THREE.TorusGeometry(0.5, 0.055, 4, 10, Math.PI * 0.75), accent, s * 0.98, -0.18, z, 0, Math.PI / 2, 0, 1, 1, 3.6); } }
  B.box(gold, 1.1, 0.24, 0.72, 0, 0.16, -1.12); B.box('#e9e9e6', 1.12, 0.03, 0.74, 0, 0.29, -1.12);                                  // skrzynka z akumulatorami pod złotą folią
  for (const s of [-0.42, 0.42]) { B.box(dk, 0.5, 0.06, 0.48, s, 0.45, 0.22); B.box(dk, 0.5, 0.52, 0.05, s, 0.74, 0.5, 0.18); for (const u of [-0.2, 0.2]) B.rod(al, [s + u, 0.03, 0.05], [s + u, 0.44, 0.05], 0.018).rod(al, [s + u, 0.03, 0.42], [s + u, 0.44, 0.42], 0.018); B.box(accent, 0.05, 0.5, 0.012, s - 0.1, 0.75, 0.462, 0.18); }
  B.rod(al, [0, 0.03, -0.55], [0, 0.72, -0.62], 0.035); B.box('#8d9096', 0.44, 0.3, 0.1, 0, 0.84, -0.63, -0.45);                    // pulpit
  B.box(dk, 0.12, 0.16, 0.34, 0, 0.5, 0.2); B.cyl('#d5d7da', 0.016, 0.016, 0.2, 0, 0.66, 0.1).box('#d5d7da', 0.13, 0.03, 0.03, 0, 0.76, 0.1);       // drążek w kształcie T
  B.rod(al, [0.62, 0.05, 1.0], [0.62, 2.1, 1.05], 0.02); B.add(new THREE.SphereGeometry(0.62, 18, 6, 0, Math.PI * 2, 0, 0.75), gold, 0.62, 2.6, 0.75, 2.35, 0, 0);     // antena-parasol
  B.box('#e8e8e4', 0.16, 0.14, 0.24, 0.55, 0.72, -1.4).rod(al, [0.55, 0.05, -1.4], [0.55, 0.66, -1.4], 0.018).cyl('#111318', 0.05, 0.05, 0.06, 0.55, 0.72, -1.55, Math.PI / 2);   // kamera
  B.box('#dadad4', 1.3, 0.34, 0.5, 0, 0.22, 1.2); B.box(accent, 1.31, 0.05, 0.51, 0, 0.3, 1.2); B.rod(al, [-0.6, 0.4, 1.35], [-0.6, 1.5, 1.35], 0.012).box(accent, 0.3, 0.2, 0.012, -0.44, 1.4, 1.35);
  const body = B.mesh(mat); g.add(body);
  const W = builder(); W.add(new THREE.TorusGeometry(WR - 0.055, 0.055, 8, 28), '#8b8e93', 0, 0, 0, 0, Math.PI / 2, 0, 1, 1, 2.1).tube('#75787d', WR - 0.03, WR - 0.03, 0.2, 0, 0, 0, 0, 0, Math.PI / 2).cyl('#d0d3d6', 0.17, 0.17, 0.1, 0, 0, 0, 0, 0, Math.PI / 2);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; W.box(i % 2 ? '#c9a14a' : '#b4b7bb', 0.225, 0.018, 0.07, 0, Math.cos(a) * WR, Math.sin(a) * WR, a); if (i % 3 === 0) W.box('#9a9da2', 0.05, 0.5, 0.05, 0, Math.cos(a) * 0.24, Math.sin(a) * 0.24, a); }
  const wg = keep(W.geo()), wheels = [[-WX, -WZ], [WX, -WZ], [-WX, WZ], [WX, WZ]].map(([x, z]) => { const p = new THREE.Group(), m = new THREE.Mesh(wg, mat); p.rotation.order = 'YXZ'; p.add(m); p.position.set(x, -0.2, z); g.add(p); return { p, m, x, z, y: 0, load: 0, on: false }; });
  return { g, body, wheels };
}

// Jazda: heightAt(x, z) → wysokość gruntu; g – ciążenie. Położenie: środek podwozia.
export function createDrive(rover, heightAt) {
  const D = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, wy: 0, wp: 0, wr: 0, gas: 0, steer: 0, brake: false, speed: 0, dist: 0, air: 0, jump: 0, vmax: 5, power: 1600, spin: 0, slip: 0 };
  D.place = (x, z, yaw) => { Object.assign(D, { x, z, yaw, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, wy: 0, wp: 0, wr: 0, y: heightAt(x, z) + REST, gas: 0, steer: 0 }); D.apply(0); };
  const st = { a: 0 };
  function step(h, g) {
    const fx = -Math.sin(D.yaw), fz = -Math.cos(D.yaw), rx = -fz, rz = fx;           // przód i prawa strona
    st.a += clamp(D.steer * 26 * DEG / (1 + Math.abs(D.speed) * 0.16) - st.a, -1.6 * h, 1.6 * h);
    let Fy = -M * g, Tp = 0, Tr = 0, Fx = 0, Fz = 0, Ty = 0, on = 0; const vf = D.vx * fx + D.vz * fz;
    const k = 5200, c = 1500;
    for (const w of rover.wheels) {
      const px = D.x + rx * w.x - fx * w.z, pz = D.z + rz * w.x - fz * w.z, att = D.y + w.x * D.roll - w.z * D.pitch, va = D.vy + w.x * D.wr - w.z * D.wp;       // punkt zawieszenia koła (góra–dół)
      const comp = heightAt(px, pz) + REST - att; w.comp = clamp(comp, -0.22, 0.3); w.on = comp > 0; w.load = 0;
      const sag = M * g / 4 / k, cc = comp + sag; if (cc <= 0) continue;
      const N = Math.max(0, k * cc + (cc > 0.3 ? 40000 * (cc - 0.3) : 0) - c * va); if (N <= 0) continue; w.load = N; on++;
      Fy += N; Tr += N * w.x; Tp -= N * w.z;
      const a = w.z < 0 ? -st.a : st.a * 0.9, ca = Math.cos(a), sa = Math.sin(a);                // LRV skręcał wszystkimi czterema kołami
      const dx = fx * ca + rx * sa, dz = fz * ca + rz * sa, lx = -dz, lz = dx;                    // kierunek toczenia i poprzeczny
      const ox = px - D.x, oz = pz - D.z, vx = D.vx + D.wy * oz, vz = D.vz - D.wy * ox;            // prędkość punktu styku (obrót wokół osi y)
      const vL = vx * dx + vz * dz, vS = vx * lx + vz * lz, lim = MU * N;
      let drive = 0; if (D.brake) drive = -clamp(vL * M / 4 / h * 0.5, -lim, lim); else if (Math.abs(D.gas) > 0.02) { const want = D.gas * D.vmax * (D.gas < 0 ? 0.5 : 1); drive = clamp((want - vL) * 900, -D.power / 4 / Math.max(0.6, Math.abs(vL)), D.power / 4 / Math.max(0.6, Math.abs(vL))); } else drive = -clamp(vL * 60, -35, 35);
      let side = -clamp(vS * M / 4 / h * 0.35, -1e9, 1e9); const tot = Math.hypot(drive, side); if (tot > lim) { drive *= lim / tot; side *= lim / tot; w.slip = 1; } else w.slip = tot / Math.max(lim, 1);
      const X = dx * drive + lx * side, Z = dz * drive + lz * side; Fx += X; Fz += Z; Ty += oz * X - ox * Z; Tp += (X * fx + Z * fz) * -REST * 0.25; Tr += (X * rx + Z * rz) * REST * 0.18;
    }
    D.vx += Fx / M * h; D.vz += Fz / M * h; D.vy += Fy / M * h; D.wy += Ty / 900 * h; D.wp += Tp / 620 * h; D.wr += Tr / 380 * h;
    D.wp *= 1 - 0.6 * h; D.wr *= 1 - 0.6 * h;
    D.x += D.vx * h; D.y += D.vy * h; D.z += D.vz * h; D.yaw += D.wy * h; D.pitch = clamp(D.pitch + D.wp * h, -0.9, 0.9); D.roll = clamp(D.roll + D.wr * h, -0.9, 0.9);
    const floor = heightAt(D.x, D.z) + 0.24; if (D.y < floor) { D.y = floor; D.vy = Math.max(D.vy, 0); }
    if (on === 0) D.air += h; else { if (D.air > 0.25) D.jump = D.air; D.air = 0; }
    D.speed = vf; D.dist += Math.hypot(D.vx, D.vz) * h; D.on = on;
  }
  D.update = (dt, g) => { const n = Math.max(1, Math.ceil(dt / 0.008)); for (let i = 0; i < n; i++) step(dt / n, g); D.apply(dt); };
  D.apply = dt => {
    const G = rover.g; G.position.set(D.x, D.y, D.z); G.rotation.set(D.pitch, D.yaw, D.roll, 'YXZ'); D.spin -= D.speed * dt / WR;
    for (const w of rover.wheels) { w.y += (clamp((w.comp || 0) - (REST - WR), -(REST - WR) - 0.14, 0.12) - w.y) * Math.min(1, dt * 25 + (dt ? 0 : 1)); w.p.position.y = w.y; w.p.rotation.y = w.z < 0 ? -st.a : st.a * 0.9; w.m.rotation.x = D.spin; }
    G.updateMatrixWorld(true);
  };
  // położenie oczu kierowcy (bez przechyłu głowy – wygodniej w goglach)
  D.eye = () => { const c = Math.cos(D.yaw), s = Math.sin(D.yaw), sx = SEAT[0], sz = SEAT[2]; return vadd([D.x, D.y, D.z], [c * sx + s * sz, SEAT[1] + sx * D.roll - sz * D.pitch, -s * sx + c * sz]); };

  return D;
}
