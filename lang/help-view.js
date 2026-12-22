// Samouczek: panel obok menu (w goglach) i okno na stronie (na PC). Treść: help.js.
// W goglach druga strona pokazuje kontrolery – naciskany przycisk świeci, a wypróbowana czynność dostaje „✓”.
import * as THREE from 'three';
import { LANG } from './lang.js';
import { HELP, COMMON } from './help.js';

const L = {
  pl: { what: 'Co tu można robić', how: 'Jak to robić', close: 'Zamknij ✕', tryIt: 'Spróbuj:', press: 'Naciśnij coś na kontrolerze – zaświeci się na rysunku, a gotowe czynności dostaną ✓',
    hands: 'Bez kontrolerów: uszczypnięcie palcami działa jak spust', left: 'lewy', right: 'prawy', always: 'Zawsze', pc: 'Na komputerze', vr: 'W goglach',
    trig: 'Spust', bg: 'Spust', trigR: 'Prawy spust', grip: 'Grip', two: 'Dwie ręce', stickR: 'Prawa gałka', stickL: 'Lewa gałka', stick: 'gałka', menu: 'Panel', head: 'Głowa', ud: '▲▼', lr: '◀ ▶', title: 'Pomoc' },
  en: { what: 'What you can do here', how: 'How to do it', close: 'Close ✕', tryIt: 'Try this:', press: 'Press something on the controller – it lights up on the drawing, and what you have tried gets a ✓',
    hands: 'Without controllers: pinching your fingers works as the trigger', left: 'left', right: 'right', always: 'Always', pc: 'On a computer', vr: 'In the headset',
    trig: 'Trigger', bg: 'Trigger', trigR: 'Right trigger', grip: 'Grip', two: 'Both hands', stickR: 'Right stick', stickL: 'Left stick', stick: 'stick', menu: 'Panel', head: 'Head', ud: '▲▼', lr: '◀ ▶', title: 'Help' },
}[LANG];
const W = 1024, H = 1120, F = 'system-ui, sans-serif';
const chip = c => { const [k, d] = c.split(' '); return (L[k] || k) + (d ? ' ' + L[d] : ''); };

// czy ta czynność właśnie się dzieje (S = zbiór wciśniętych rzeczy)
function doing(c, S) {
  const [k, d] = c.split(' ');
  if (k === 'trig') return S.has('trigL') || S.has('trigR');
  if (k === 'grip') return S.has('gripL') || S.has('gripR');
  if (k === 'two') return (S.has('trigL') || S.has('gripL')) && (S.has('trigR') || S.has('gripR'));
  if (k === 'menu' || k === 'bg') return S.has('ui');
  return S.has(d ? k + ' ' + d : k);
}

export function createHelp({ makeCanvas, canvasTexture, roundRect, widthM, modeName, onClose }) {
  const [canvas, g] = makeCanvas(W, H), tex = canvasTexture(canvas);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, widthM * H / W), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  mesh.renderOrder = 20;
  let mode = 0, page = 0, hover = null, open = false, pressed = new Set(), sig = '';
  const done = new Set();                              // wypróbowane czynności (numery wierszy)
  const BTN = [{ id: 'helpP0', x: 24, y: 104, w: 482, h: 78, t: L.what }, { id: 'helpP1', x: 518, y: 104, w: 482, h: 78, t: L.how }, { id: 'helpClose', x: 770, y: 18, w: 230, h: 70, t: L.close }];
  const data = () => (HELP[mode] || HELP[0])[LANG];
  const rows = () => [...data().vr, ...COMMON[LANG].vr.slice(0, mode === 0 ? 2 : 3)];

  // tekst w linijkach nie szerszych niż w; zwraca y za ostatnią linijką
  function text(t, x, y, w, lh) {
    let line = '';
    for (const word of t.split(' ')) {
      if (line && g.measureText(line + ' ' + word).width > w) { g.fillText(line, x, y); y += lh; line = word; } else line = line ? line + ' ' + word : word;
    }
    g.fillText(line, x, y);
    return y + lh;
  }
  function controller(cx, side) {                      // side: 'L' albo 'R'
    const s = side === 'R' ? 1 : -1, cy = 318, used = k => rows().some(([c]) => { const q = c.split(' ')[0]; return q === k || (q === 'trig' || q === 'two' ? k === 'trig' + side : q === 'grip' && k === 'grip' + side); });
    const fill = k => ((k.startsWith('stick') ? [...pressed].some(p => p.startsWith(k)) : pressed.has(k)) ? '#37d67a' : used(k) ? '#3a6be0' : '#39435e');
    const shape = (k, draw) => { g.beginPath(); draw(); g.fillStyle = fill(k); g.fill(); g.strokeStyle = '#a9b8d8'; g.lineWidth = 3; g.stroke(); };
    shape('trig' + side, () => g.roundRect(cx + s * 14 - 34, cy - 112, 68, 58, 20));      // spust (z przodu)
    g.save(); g.translate(cx - s * 14, cy + 40); g.rotate(s * 0.2);
    g.beginPath(); g.roundRect(-40, 0, 80, 170, 36); g.fillStyle = '#1d2740'; g.fill(); g.strokeStyle = '#6f7fa6'; g.lineWidth = 3; g.stroke();
    shape('grip' + side, () => g.roundRect(-s * 40 - 17, 34, 34, 84, 15));              // grip (z boku, pod palcem)
    g.restore();
    g.beginPath(); g.ellipse(cx, cy, 98, 84, 0, 0, 7); g.fillStyle = '#222d49'; g.fill(); g.strokeStyle = '#6f7fa6'; g.lineWidth = 3; g.stroke();
    shape('stick' + side, () => g.arc(cx + s * 42, cy - 8, 32, 0, 7));
    const [lo, hi] = side === 'R' ? ['A', 'B'] : ['X', 'Y'];
    for (const [k, x, y] of [[lo, cx - s * 40, cy + 26], [hi, cx - s * 30, cy - 34]]) {
      shape(k, () => g.arc(x, y, 23, 0, 7));
      g.fillStyle = '#fff'; g.font = 'bold 26px ' + F; g.textAlign = 'center'; g.fillText(k, x, y + 9);
    }
    g.font = '24px ' + F; g.textAlign = side === 'R' ? 'left' : 'right';
    for (const [k, y, t, x0] of [['trig' + side, cy - 78, L.trig, 60], ['stick' + side, cy - 6, L.stick, 112], ['grip' + side, cy + 116, L.grip, 60]]) { g.fillStyle = used(k) ? '#ffffff' : '#7f8db0'; g.fillText(t, cx + s * x0, y); }
    g.fillStyle = '#7f8db0'; g.textAlign = 'center'; g.fillText(L[side === 'R' ? 'right' : 'left'], cx + s * 150, cy + 190);
  }
  function draw() {
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(12, 18, 36, 0.95)'; roundRect(g, 0, 0, W, H, 40); g.fill();
    g.strokeStyle = '#4a6bc4'; g.lineWidth = 4; roundRect(g, 2, 2, W - 4, H - 4, 38); g.stroke();
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#ffd27a';
    const title = '?  ' + modeName(mode);
    for (let s = 42; s > 24; s -= 2) { g.font = `bold ${s}px ${F}`; if (g.measureText(title).width < 700) break; }
    g.fillText(title, 34, 68);
    for (const b of BTN) {
      const on = b.id === 'helpP' + page;
      g.fillStyle = on ? '#3a6be0' : hover === b.id ? '#35466f' : '#232f4d'; roundRect(g, b.x, b.y, b.w, b.h, 22); g.fill();
      g.fillStyle = '#fff'; g.font = `bold ${b.id === 'helpClose' ? 32 : 34}px ${F}`; g.textAlign = 'center'; g.fillText(b.t, b.x + b.w / 2, b.y + b.h / 2 + 12);
    }
    g.textAlign = 'left';
    const D = data();
    if (page === 0) {
      let y = 246;
      g.fillStyle = '#ffffff'; g.font = '37px ' + F; y = text(D.about, 36, y, W - 72, 49) + 26;
      g.fillStyle = '#ffd27a'; g.font = 'bold 37px ' + F; g.fillText(L.tryIt, 36, y); y += 60;
      D.try.forEach((t, i) => {
        g.fillStyle = '#3a6be0'; g.beginPath(); g.arc(58, y - 11, 22, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.font = 'bold 28px ' + F; g.textAlign = 'center'; g.fillText(i + 1, 58, y - 1); g.textAlign = 'left';
        g.fillStyle = '#dfe7fb'; g.font = '35px ' + F; y = text(t, 98, y, W - 136, 45) + 22;
      });
    } else {
      controller(330, 'L'); controller(694, 'R');
      g.fillStyle = '#a9b8d8'; g.font = '23px ' + F; g.textAlign = 'center';
      let y = text(L.press, W / 2, 560, W - 90, 29) + 14;
      g.textAlign = 'left';
      const R = rows(), size = R.length > 8 ? 27 : 29;
      R.forEach(([c, t], i) => {
        const now = doing(c, pressed), ok = done.has(i), name = chip(c);
        g.font = `bold ${size - 2}px ${F}`;
        g.fillStyle = now ? '#37d67a' : '#2a3d70'; roundRect(g, 30, y - size, 236, size + 14, 14); g.fill();
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(name, 148, y); g.textAlign = 'left';
        g.fillStyle = ok ? '#8ff0b4' : '#dfe7fb'; g.font = `${size}px ${F}`;
        if (ok) g.fillText('✓', W - 52, y);
        y = text(t, 284, y, W - 350, size + 5) + 14;
      });
      g.fillStyle = '#7f8db0'; g.font = '23px ' + F; g.textAlign = 'center'; g.fillText(L.hands, W / 2, H - 22); g.textAlign = 'left';
    }
    tex.needsUpdate = true;
  }

  // --- okno na stronie (PC) ---
  let box = null;
  const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function dom(show) {
    if (!show) { if (box) box.style.display = 'none'; return; }
    if (!box) { box = document.createElement('div'); box.id = 'help'; document.body.appendChild(box); box.addEventListener('click', e => { if (e.target.closest('button')) onClose(); }); }
    const D = data(), C = COMMON[LANG], tab = (R, f) => '<table>' + R.map(([k, t]) => `<tr><th>${esc(f(k))}</th><td>${esc(t)}</td></tr>`).join('') + '</table>';
    box.innerHTML = `<button>${L.close}</button><h2>${esc(modeName(mode))}</h2><p>${esc(D.about)}</p><h3>${L.tryIt}</h3><ol>${D.try.map(t => `<li>${esc(t)}</li>`).join('')}</ol>`
      + `<h3>${L.pc}</h3>${tab([...D.pc, ...C.pc], k => k)}<h3>${L.vr}</h3>${tab([...D.vr, ...C.vr], chip)}`;
    box.style.display = 'block';
    box.scrollTop = 0;
  }

  return {
    mesh,
    get open() { return open; },
    // vr: panel w goglach; w przeciwnym razie okno na stronie
    show(on, vr, m = mode) {
      if (m !== mode) { page = 0; done.clear(); }
      open = on; mode = m;
      mesh.visible = on && vr;
      dom(on && !vr);
      if (on && vr) draw();
    },
    setMode(m, vr) { if (open && m !== mode) this.show(true, vr, m); },
    press(id) { if (id === 'helpClose') { onClose(); return; } page = +id.slice(5); draw(); },
    buttonAt(uv) { const x = uv.x * W, y = (1 - uv.y) * H; return BTN.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) || null; },
    // co klatkę w goglach: co jest wciśnięte i na co wskazuje promień
    update(S, hovered) {
      if (!mesh.visible) return;
      const h = hovered && hovered.startsWith('help') ? hovered : null, s = [...S].sort().join() + '|' + h;
      if (s === sig) return;
      sig = s; pressed = new Set(S); hover = h;
      if (page === 1) rows().forEach(([c], i) => { if (doing(c, S)) done.add(i); });
      draw();
    },
  };
}
