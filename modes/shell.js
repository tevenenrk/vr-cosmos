// Wspólny szkielet nowych trybów: ustawienie świata względem oczu, chodzenie, klawisze, gałki, oś czasu w menu i sprzątanie.
import * as THREE from 'three';
import { clamp, quatFromBasis, vnorm, vcross, fmtT } from './kit.js';

export function createShell(ctx) {
  const { scene, renderer, eyePos, headQuat, horizontalForward, orbitControls } = ctx;
  const group = new THREE.Group(); scene.add(group);
  const anchor = new THREE.Group(), world = new THREE.Group(); group.add(anchor); world.matrixAutoUpdate = false; anchor.add(world);
  const trash = [], keep = x => { trash.push(x); return x; }, _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const sh = { group, anchor, world, keep, keys: new Set(), disposed: false, eye: [0, 0, 0], vq: new THREE.Quaternion() };
  sh.layout = () => { const f = horizontalForward(); anchor.position.copy(eyePos); anchor.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-f.x, -f.z)); if (!renderer.xr.isPresenting) orbitControls.target.copy(eyePos).addScaledVector(f, 0.25); };
  sh.focus = () => orbitControls.target.copy(eyePos).addScaledVector(horizontalForward(), 0.25);
  // punkt widzenia w układzie świata -> przesunięcie świata; po wywołaniu sh.eye = oczy w układzie świata
  sh.look = (pos, q) => {
    sh.vq.copy(q); world.matrix.copy(_m.compose(_v.set(pos[0], pos[1], pos[2]), q, one).invert()); anchor.updateMatrixWorld(true);
    _v.copy(eyePos).applyMatrix4(_m.copy(world.matrixWorld).invert()); sh.eye = [_v.x, _v.y, _v.z];
  };
  sh.eyeH = () => clamp(renderer.xr.isPresenting ? anchor.position.y : 1.7, 0.9, 2.1);
  // kierunek patrzenia głowy w układzie świata (q – obrót punktu widzenia)
  sh.headDir = q => { _v.set(0, 0, -1).applyQuaternion(headQuat).applyQuaternion(_q.copy(anchor.quaternion).invert()).applyQuaternion(q); return [_v.x, _v.y, _v.z]; };
  sh.hand = ctrl => { const w = new THREE.Vector3(), q = new THREE.Quaternion(); ctrl.getWorldPosition(w); ctrl.getWorldQuaternion(q); w.applyMatrix4(_m.copy(world.matrixWorld).invert()); return { p: [w.x, w.y, w.z], q: q.premultiply(_q.setFromRotationMatrix(_m)) }; };
  const HOLD = ['w', 'a', 's', 'd', 'q', 'e', 'r', 'f', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', ' ']; sh.holding = () => false;
  const dn = e => { const k = e.key.toLowerCase(); if (sh.holding() && HOLD.includes(k)) sh.keys.add(k); }, up = e => sh.keys.delete(e.key.toLowerCase()), bl = () => sh.keys.clear();
  addEventListener('keydown', dn); addEventListener('keyup', up); addEventListener('blur', bl);
  sh.k = (...a) => (a.some(x => sh.keys.has(x)) ? 1 : 0);
  sh.dispose = () => {
    sh.disposed = true; removeEventListener('keydown', dn); removeEventListener('keyup', up); removeEventListener('blur', bl); scene.remove(group);
    for (const d of trash) d.dispose && d.dispose();
    group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); });
  };
  sh.layout(); return sh;
}

// Chodzenie w skafandrze: grunt heightAt(x, z), ciążenie g(), przeszkody push(o)
export function createWalker(sh, { heightAt, g, push, vmax = 1.9, jumpV = 2.5, onStep, onLand }) {
  const Y = new THREE.Vector3(0, 1, 0), W = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, mx: 0, my: 0, ground: true, air: null, step: 0, foot: 0, jump: null, real: 0, turnX: 0 };
  W.quat = () => new THREE.Quaternion().setFromAxisAngle(Y, W.yaw);
  W.pose = () => ({ pos: [W.x, W.y + sh.eyeH(), W.z], q: W.quat() });
  W.place = (x, z, yaw) => { Object.assign(W, { x, z, y: heightAt(x, z), yaw, vx: 0, vy: 0, vz: 0, ground: true, air: null }); };
  W.hop = () => { if (!W.ground) return; W.vy = jumpV; W.ground = false; W.air = { t0: W.real, y0: W.y, peak: W.y }; };
  W.stick = (x, y, dead) => { const m = Math.hypot(x, y) > dead; W.mx = m ? x : 0; W.my = m ? -y : 0; };
  W.turn = x => { if (Math.abs(x) > 0.7 && Math.abs(W.turnX) <= 0.7) W.yaw -= Math.sign(x) * Math.PI / 6; W.turnX = x; };
  W.update = dt => {
    W.real += dt; const gg = g(), my = clamp(W.my + sh.k('w', 'arrowup') - sh.k('s', 'arrowdown'), -1, 1), mx = clamp(W.mx + sh.k('d', 'arrowright') - sh.k('a', 'arrowleft'), -1, 1); W.yaw += dt * 1.6 * (sh.k('q') - sh.k('e'));
    let f = sh.headDir(W.quat()); const fl = Math.hypot(f[0], f[2]) || 1; f = [f[0] / fl, 0, f[2] / fl]; const m = Math.min(1, Math.hypot(mx, my)), k = m > 0 ? m / Math.hypot(mx, my) * vmax : 0, tx = (f[0] * my - f[2] * mx) * k, tz = (f[2] * my + f[0] * mx) * k;
    if (W.ground) { const ax = tx - W.vx, az = tz - W.vz, al = Math.hypot(ax, az), am = 5 * dt * Math.min(1, 0.35 + gg / 6); if (al > am) { W.vx += ax * am / al; W.vz += az * am / al; } else { W.vx = tx; W.vz = tz; } }
    const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n;
    for (let i = 0; i < n; i++) {
      W.vy -= gg * h; W.x += W.vx * h; W.z += W.vz * h; W.y += W.vy * h; push && push(W); const gy = heightAt(W.x, W.z); if (W.air) W.air.peak = Math.max(W.air.peak, W.y);
      if (W.y <= gy || (W.ground && W.vy <= 0 && W.y - gy < 0.3)) { if (!W.ground && W.air) { W.jump = { h: W.air.peak - W.air.y0, t: W.real - W.air.t0, hE: jumpV * jumpV / 19.62, tE: 2 * jumpV / 9.81 }; W.air = null; onLand && onLand(W); } W.y = gy; W.vy = 0; W.ground = true; } else if (W.y > gy + 0.3) W.ground = false;
    }
    const sp = Math.hypot(W.vx, W.vz); W.speed = sp; if (W.ground && sp > 0.25) { W.step += sp * dt; if (W.step > 0.72) { W.step = 0; W.foot ^= 1; onStep && onStep(W, W.foot ? 0.13 : -0.13, W.vx / sp, W.vz / sp); } }
  };
  return W;
}

// Pasek czasu w menu: t0…t1, zdarzenia [{t, bar}]
export function drawTimeline(g, b, { t, f, line, events, roundRect }) {
  const x0 = b.x + 30, x1 = b.x + b.w - 30, y = b.y + 70; g.font = 'bold 29px system-ui, sans-serif'; for (let s = 29; s > 16 && g.measureText(line).width > b.w - 30; s--) g.font = `bold ${s - 1}px system-ui, sans-serif`;
  g.fillText(line, b.x + b.w / 2, b.y + 28); g.fillStyle = '#1a2340'; roundRect(g, x0, y - 7, x1 - x0, 14, 7); g.fill(); g.fillStyle = '#ffb040'; roundRect(g, x0, y - 7, Math.max(14, (x1 - x0) * f(t)), 14, 7); g.fill();
  g.font = '17px system-ui, sans-serif'; let last = -1e9; for (const e of events) { if (!e.bar) continue; const x = x0 + (x1 - x0) * f(e.t); g.fillStyle = '#ffe070'; g.fillRect(x - 2, y - 15, 4, 30); if (x - last > 70) { g.fillStyle = '#ffffff'; g.fillText(e.bar, clamp(x, x0 + 20, x1 - 20), y + 30); last = x; } }
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + (x1 - x0) * f(t), y, 17, 0, 7); g.fill();
}
export { quatFromBasis, vnorm, vcross, fmtT };
