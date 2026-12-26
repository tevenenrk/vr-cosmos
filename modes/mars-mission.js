// Tryb 18 „Mars”: cała misja w czterech etapach – start z Ziemi (rocket.js), lot (mars-trip.js), lądowanie i spacer (mars.js).
// Każdy etap to osobny moduł; przejście zasłania oczy na czarno, usuwa stary etap i wczytuje następny, bez menu głównego.
import * as THREE from 'three';
import { $t } from '../lang/lang.js';
import { clamp, row } from './kit.js';

const LOAD = [() => import('./rocket.js'), () => import('./mars-trip.js'), () => import('./mars.js')], mods = [];
const NAMES = [$t('Start z Ziemi'), $t('Lot na Marsa'), $t('Lądowanie'), $t('Spacer po Marsie')], SUBS = [$t('z Kołobrzegu'), $t('7 miesięcy w kabinie'), $t('siedem minut'), $t('i łazik')];
let pending = null, curtain = null;                                 // etap, na który właśnie przechodzimy; zasłona zostaje w scenie na czas wczytywania

const need = i => LOAD[i]().then(m => { mods[i] = m; });
// wołane przed create(): wczytaj plik etapu, który zaraz się zacznie
export async function prepare() { await need(Math.min(pending ?? 0, 2)); }

function makeCurtain(ctx) {
  const g = new THREE.Group(), M = o => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, ...o }), black = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), M({ color: 0x000000, side: THREE.BackSide }));
  const [cv, c] = ctx.makeCanvas(1024, 256), tex = ctx.canvasTexture(cv), txt = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.105), M({ map: tex })); black.renderOrder = 90; txt.renderOrder = 91; black.frustumCulled = txt.frustumCulled = false; g.add(black, txt); ctx.scene.add(g);
  return { g, a: 0,
    text(i) { c.clearRect(0, 0, 1024, 256); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffd27a'; c.font = 'bold 44px system-ui, sans-serif'; c.fillText($t`Etap ${i + 1} z 4`, 512, 70); c.fillStyle = '#ffffff'; c.font = 'bold 84px system-ui, sans-serif'; c.fillText(NAMES[i], 512, 165); tex.needsUpdate = true; },
    set(a) { this.a = a; black.material.opacity = a; txt.material.opacity = a * a; g.visible = a > 0.003; g.position.copy(ctx.eyePos); const f = ctx.horizontalForward(); txt.position.copy(f).multiplyScalar(0.5); txt.rotation.set(0, Math.atan2(-f.x, -f.z), 0); },
    remove() { ctx.scene.remove(g); g.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); tex.dispose(); } };
}

export function create(ctx) {
  const from = pending, tab = pending ?? 0, k = Math.min(tab, 2); pending = null; if (!curtain) curtain = makeCurtain(ctx);
  let goal = null, warmed = false, frames = 0, wait = 0, walked = tab === 3;
  const go = i => { if (goal !== null) return; const k2 = Math.min(i, 2); goal = i; curtain.text(i); if (k2 !== k) need(k2).catch(() => {}); };
  const api = mods[k].create(ctx, { mission: true, next: () => go(tab === 1 ? 2 : 1) }), D = api.debug;
  if (walked) D.out();
  if (from !== null) { curtain.text(tab); curtain.set(1); }
  if (k < 2) setTimeout(() => need(k + 1).catch(() => {}), 4000);       // następny etap wczytuje się zawczasu, w tle

  const y = api.menuH - (k === 2 ? 0 : 4), here = () => (k === 2 && D.S.mode !== 'fly' ? 3 : k), out = Object.create(api);
  out.menuH = y + 100; out.debug = Object.assign(D, { go, stage: k, curtain });
  out.buttons = [...api.buttons, ...row(y, 92, NAMES.map((n, i) => ({ id: 'mmGo' + i, label: `${i + 1}. ${n}`, sub: SUBS[i], active: () => here() === i, font: 'bold 24px system-ui, sans-serif' })))];
  out.onButton = id => { if (id.startsWith('mmGo')) go(+id.slice(4)); else api.onButton(id); };
  out.onKey = e => { if (e.key === ']' || e.key === '[') go(clamp(here() + (e.key === ']' ? 1 : -1), 0, 3)); else if (api.onKey) api.onKey(e); };
  if (api.warm) out.warm = on => { api.warm(on); if (!on) warmed = true; };
  out.update = dt => {
    const c = curtain; frames++; wait += dt;
    if (goal !== null) {                                            // zasłoń i zmień etap (w obrębie Marsa bez wczytywania)
      c.set(Math.min(1, c.a + dt * 2.2)); if (c.a >= 1 && pending === null) { const i = goal; if (k === 2 && i >= 2) { goal = null; walked = true; if (i === 3) D.out(); else D.restart(); ctx.drawMenu(); } else { pending = i; ctx.reload(); } }
      if (c.a >= 1) return;
    } else if (c.a > 0) { if (frames > 3 && (warmed || !api.warm || wait > 6)) c.set(Math.max(0, c.a - Math.min(dt, 0.05) * 1.4)); else { c.set(c.a); api.update(0); return; } }
    api.update(dt);
    if (k === 2 && !walked && D.S.mode === 'fly' && D.S.view === 0 && D.landedFor() > 7) { walked = true; go(3); }      // po lądowaniu sam wychodzisz na zewnątrz
  };
  out.dispose = () => { api.dispose(); if (pending === null) { curtain.remove(); curtain = null; } };
  return out;
}
