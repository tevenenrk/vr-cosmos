// Dźwięki liczone w kodzie (bez plików): silniki, wiatr, oddech w skafandrze, sygnały, uderzenia i prosta muzyka.
// Jeden wspólny włącznik dla całej aplikacji (zapamiętywany). W próżni dźwięk się nie rozchodzi – słychać tylko to,
// co dociera przez skafander, kadłub albo radio; tak są dobrane głośności w trybach.
const KEY = 'solar-dzwiek';
let on = true; try { on = localStorage.getItem(KEY) !== '0'; } catch (e) { /* trudno */ }
let ac = null, master = null, noiseBuf = null;
const live = new Set();

function ctx() {
  if (ac) return ac;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.8;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 8; master.connect(lim); lim.connect(ac.destination);
    const len = ac.sampleRate * 3, d = (noiseBuf = ac.createBuffer(1, len, ac.sampleRate)).getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = 0.96 * b + 0.04 * w; d[i] = b * 2.6 + w * 0.22; }
    for (let i = 0; i < 4000; i++) { const k = i / 4000; d[len - 4000 + i] = d[len - 4000 + i] * (1 - k) + d[i] * k; }       // pętla bez stuknięcia
    document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : on && live.size && ac.resume(); });
  } catch (e) { ac = null; }
  return ac;
}
// przeglądarka pozwala grać dopiero po kliknięciu – wznawiamy przy pierwszej okazji
const wake = () => { if (ac && on && live.size && ac.state === 'suspended' && !document.hidden) ac.resume(); };
for (const e of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(e, wake, { passive: true });

export const soundOn = () => on;
export function setSound(v) { on = v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* trudno */ } if (!v && ac) ac.suspend(); else if (v) { if (live.size) ctx(); wake(); } }

// Zestaw dźwięków jednego trybu; po wyjściu z trybu trzeba wywołać stop().
export function createSound() {
  const me = {}, layers = {}; let out = null, breathT = 0, breathIn = true, tune = null;
  live.add(me);
  const ready = () => { if (!on || !ctx()) return false; wake(); if (!out) { out = ac.createGain(); out.connect(master); } return ac.state === 'running'; };
  function layer(name, type, freq, q) {
    if (layers[name]) return layers[name];
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; s.loop = true; s.loopStart = 0; s.loopEnd = noiseBuf.duration - 0.1; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(out); s.start(0, Math.random() * 2);
    return layers[name] = { s, f, g };
  }
  // ciągły szum: nazwa, głośność 0…1, częstotliwość filtra
  me.noise = (name, level, freq = 200, { type = 'lowpass', q = 0.7, tau = 0.12 } = {}) => {
    if (!ready() || (!layers[name] && level < 0.002)) return;
    const l = layer(name, type, freq, q), t = ac.currentTime; l.g.gain.setTargetAtTime(Math.max(0, level), t, tau); l.f.frequency.setTargetAtTime(freq, t, tau);
  };
  // buczenie silnika elektrycznego: wysokość zależy od obrotów
  me.motor = (name, level, freq) => {
    if (!ready() || (!layers[name] && level < 0.002)) return;
    let l = layers[name];
    if (!l) { const o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; o2.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(out); o.start(); o2.start(); l = layers[name] = { s: o, s2: o2, f, g }; }
    const t = ac.currentTime; l.g.gain.setTargetAtTime(level, t, 0.08); l.s.frequency.setTargetAtTime(freq, t, 0.08); l.s2.frequency.setTargetAtTime(freq * 2.01, t, 0.08); l.f.frequency.setTargetAtTime(freq * 5 + 200, t, 0.1);
  };
  // oddech w hełmie: wdech i wydech na zmianę; rate – oddechów na minutę
  me.breath = (dt, level, rate = 14) => {
    breathT -= dt; if (breathT > 0) return;
    const T = 60 / rate; breathT = breathIn ? T * 0.45 : T * 0.55; const inn = breathIn; breathIn = !breathIn;
    if (!ready() || level < 0.01) return;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime, d = breathT * (inn ? 0.8 : 0.65);
    s.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(inn ? 700 : 620, t); f.frequency.linearRampToValueAtTime(inn ? 1150 : 380, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * (inn ? 0.5 : 0.75), t + d * 0.35); g.gain.linearRampToValueAtTime(0, t + d);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 1.5, d + 0.05);
  };
  me.beep = (freq = 880, dur = 0.12, level = 0.12, type = 'sine', delay = 0) => {
    if (!ready()) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay; o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.01); g.gain.setValueAtTime(level, t + Math.max(0.01, dur - 0.03)); g.gain.linearRampToValueAtTime(0, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  };
  // stuknięcie, huk: krótki szum o opadającej głośności
  me.hit = (level = 0.4, freq = 160, dur = 0.35, delay = 0) => {
    if (!ready()) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + delay; s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq * 3, t); f.frequency.exponentialRampToValueAtTime(freq, t + dur);
    g.gain.setValueAtTime(level * 1.6, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 2, dur + 0.05);
  };
  // muzyka do tańca: perkusja, bas i melodia (własny prosty wzór), tempo w uderzeniach na minutę
  me.music = (play, bpm = 118) => {
    if (!play) { tune = null; return; }
    if (!ready()) return; const t = ac.currentTime, b = 60 / bpm / 2; if (!tune || tune.next < t - 1) tune = { next: t + 0.05, i: 0 };
    const N = m => 440 * Math.pow(2, (m - 69) / 12), BASS = [45, 45, 41, 43], MEL = [69, 0, 72, 74, 0, 72, 69, 67, 69, 0, 65, 67, 0, 69, 72, 0, 74, 0, 72, 69, 0, 67, 69, 0, 71, 0, 74, 71, 67, 0, 71, 0];
    const note = (f, d, l, ty, at) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = ty; o.frequency.value = f; g.gain.setValueAtTime(l, at); g.gain.exponentialRampToValueAtTime(0.0008, at + d); o.connect(g); g.connect(out); o.start(at); o.stop(at + d + 0.02); };
    while (tune.next < t + 0.25) {
      const i = tune.i++, at = tune.next; tune.next += b;
      if (i % 4 === 0) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(130, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.12); g.gain.setValueAtTime(0.32, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.2); o.connect(g); g.connect(out); o.start(at); o.stop(at + 0.22); }
      if (i % 4 === 2) me.hit(0.10, 1800, 0.11, at - t); if (i % 2 === 1) me.hit(0.035, 5000, 0.04, at - t);
      const bar = BASS[Math.floor(i / 8) % 4]; if (i % 2 === 0) note(N(bar - 12 + (i % 4 === 2 ? 12 : 0)), b * 0.9, 0.11, 'triangle', at);
      const m = MEL[i % 32]; if (m) note(N(m), b * 1.6, 0.045, 'square', at);
    }
  };
  me.silence = () => { for (const l of Object.values(layers)) l.g.gain.setTargetAtTime(0, ac.currentTime, 0.1); };
  me.stop = () => { live.delete(me); for (const l of Object.values(layers)) { try { l.s.stop(); l.s2 && l.s2.stop(); } catch (e) { /* już stoi */ } } if (out) out.disconnect(); out = null; if (!live.size && ac) ac.suspend(); };
  return me;
}
