// Ruchy ludzika (szkielet z models/person.glb) zapisane w jednym małym pliku: models/person_moves.bin.
// Plik: długość nagłówka (uint32), nagłówek JSON, położenia bioder (float32), obroty kości (int16), lżejsze siatki (uint16).
import * as THREE from 'three';

// nazwa ruchu -> klipy. loop: powtarzany, dopóki trwa czynność; in/out: wejście i wyjście (np. siadanie i wstawanie)
export const PERSON_MOVES = {
  wave: { once: 'wave' }, salute: { once: 'salute' }, thumb: { once: 'thumb' }, beckon: { once: 'beckon' }, shrug: { once: 'shrug' },
  cheer: { once: 'cheer' }, stretch: { once: 'stretch' }, yes: { once: 'yes' }, no: { once: 'no' }, punch: { once: 'punch' },
  bow: { once: 'bow' }, kick: { once: 'kick' }, pickup: { once: 'pickup' }, jump: { once: 'jump' }, backflip: { once: 'backflip' }, stagger: { once: 'stagger' },
  clap: { loop: 'clap' }, talk: { loop: 'talk' }, arms: { loop: 'arms' }, hips: { loop: 'hipsh' }, think: { loop: 'think' }, hot: { loop: 'hot' },
  lookup: { loop: 'lookup' }, shiver: { loop: 'shiver' }, dance: { loop: 'dance' }, floss: { loop: 'floss' }, jacks: { loop: 'jacks' }, squats: { loop: 'squats' },
  cower: { in: 'cower_in', loop: 'cower', out: 'cower_out' }, kneel: { in: 'kneel_in', loop: 'kneel', out: 'kneel_out' },
  lie: { in: 'lie_in', loop: 'lie', out: 'lie_out' }, sit: { in: 'sit_in', loop: 'sit', out: 'sit_out' }, pushup: { in: 'pushup_in', loop: 'pushup', out: 'pushup_out' },
  fallForward: { in: 'fallf_in', hold: 0.8, out: 'fallf_out' }, fallBack: { in: 'fallb_in', hold: 0.8, out: 'fallb_out' },
};

// Wczytuje plik i buduje klipy; null, gdy pliku nie ma (zostają proste ruchy z kodu).
export async function loadPersonMoves(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  const buf = await res.arrayBuffer(), hl = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const nb = head.bones.length, F = head.frames;
  const pos = new Float32Array(buf, 4 + hl, F * 3), rot = new Int16Array(buf, 4 + hl + F * 12, F * nb * 4);
  let o = 4 + hl + F * 12 + F * nb * 8;
  const lods = head.lod.map(n => { const a = new Uint16Array(buf, o, n); o += n * 2; return a; });
  const clips = {};
  for (const [name, c] of Object.entries(head.clips)) {
    const times = Float32Array.from({ length: c.n }, (_, i) => i * c.dt), tracks = [];
    tracks.push(new THREE.VectorKeyframeTrack('mixamorigHips.position', times, pos.slice(c.o * 3, (c.o + c.n) * 3)));
    head.bones.forEach((b, j) => {
      const v = new Float32Array(c.n * 4);
      for (let i = 0; i < c.n; i++) for (let k = 0; k < 4; k++) v[i * 4 + k] = rot[((c.o + i) * nb + j) * 4 + k] / 32767;
      let same = true;                               // kość, która się nie rusza: jedna klatka wystarczy
      for (let i = 4; i < v.length && same; i++) if (Math.abs(v[i] - v[i % 4]) > 2e-4) same = false;
      tracks.push(new THREE.QuaternionKeyframeTrack('mixamorig' + b + '.quaternion', same ? times.slice(0, 1) : times, same ? v.slice(0, 4) : v));
    });
    clips[name] = new THREE.AnimationClip('move_' + name, (c.n - 1) * c.dt, tracks);
    clips[name].userData = { move: c.move || null };
  }
  return { clips, lods };
}

// Odtwarzacz ruchów jednej postaci. fadeTo(akcja, czas) – płynne przejście (wspólne z chodem i bieganiem).
export function createMover(mixer, clips, fadeTo) {
  let cur = null;                                    // { m, phase, act, t, left, hold }
  const move = [0, 0];                               // o ile postać przesunęła się w tej klatce [m, postać 1,7 m]: w lewo, do przodu
  const start = (phase, clipName, loop, fade) => {
    const a = mixer.clipAction(clips[clipName]);
    a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = true;
    fadeTo(a, fade);
    cur.phase = phase; cur.act = a; cur.t = 0; cur.clip = clips[clipName];
  };
  return {
    move,
    get name() { return cur ? cur.name : null; },
    // seconds: jak długo trwa część powtarzana
    perform(name, seconds = 4, fade = 0.35) {
      const m = PERSON_MOVES[name];
      if (!m) return false;
      cur = { name, m, left: seconds };
      if (m.once) start('once', m.once, false, fade);
      else if (m.in) start('in', m.in, false, Math.min(fade, 0.25));
      else start('loop', m.loop, true, fade);
      return true;
    },
    stop() { cur = null; },
    finish() { if (cur) cur.left = 0; },              // dokończ (np. wstań), zamiast urywać
    // true = ruch się skończył (można przejść do innej czynności)
    update(dt) {
      move[0] = move[1] = 0;
      if (!cur) return true;
      const c = cur, D = c.clip.duration, mv = c.clip.userData.move, s = u => { u = Math.min(1, u / D); return u * u * (3 - 2 * u); };
      if (mv) { const d = s(c.t + dt) - s(c.t); move[0] = mv[0] * d; move[1] = mv[1] * d; }
      c.t += dt;
      if (c.phase === 'loop' || c.phase === 'hold') {
        c.left -= dt;
        if (c.left <= 0) { if (c.m.out) start('out', c.m.out, false, 0.2); else { cur = null; return true; } }
      } else if (c.t >= D - (c.phase === 'in' ? 0 : 0.12)) {
        if (c.phase === 'in') { if (c.m.loop) start('loop', c.m.loop, true, 0.2); else { c.phase = 'hold'; c.left = c.m.hold; } }
        else { cur = null; return true; }
      }
      return false;
    },
  };
}
