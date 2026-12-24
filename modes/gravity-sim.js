// Tryb Grawitacja – same obliczenia (bez grafiki), żeby dało się je sprawdzić osobno.
// Ciała przyciągają się nawzajem: przyspieszenie = m / r². Jednostki są umowne: metry w pokoju, sekundy i takie „masy”,
// że planeta 45 cm od Słońca okrąża je w ok. 9 s. Prawdziwe proporcje mas nic by nie pokazały (Ziemia jest 333 tys. razy
// lżejsza od Słońca), więc różnice są zmniejszone, ale kolejność – kto jest cięższy – jest prawdziwa.
// Ciało: { m, R, p: [x,y,z], v: [x,y,z], fixed } ; fixed = trzymane w ręce (przyciąga inne, samo się nie poddaje)
const EPS2 = 0.012 * 0.012, H = 1 / 300;
export const CONTACT = 0.6;                                             // zderzenie: odległość < 60% sumy promieni

function accel(B, flat) {
  for (const b of B) { if (!b.a) b.a = [0, 0, 0]; b.a[0] = b.a[1] = b.a[2] = 0; }
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const p = B[i], q = B[j], x = q.p[0] - p.p[0], y = flat ? 0 : q.p[1] - p.p[1], z = q.p[2] - p.p[2], r2 = x * x + y * y + z * z + EPS2, k = 1 / (r2 * Math.sqrt(r2));
    p.a[0] += q.m * k * x; p.a[1] += q.m * k * y; p.a[2] += q.m * k * z; q.a[0] -= p.m * k * x; q.a[1] -= p.m * k * y; q.a[2] -= p.m * k * z;
  }
}
const kick = (B, h, flat) => { for (const b of B) if (!b.fixed) { b.v[0] += b.a[0] * h; b.v[1] = flat ? 0 : b.v[1] + b.a[1] * h; b.v[2] += b.a[2] * h; } };

// Posuń układ o dt. Zderzenia: lżejsze ciało wpada w cięższe (pęd i masa się dodają) i znika z tablicy; onMerge(cięższe, lżejsze).
// flat = płachta 2D: ruch tylko w poziomie.
export function step(B, dt, flat, onMerge) {
  const n = Math.max(1, Math.ceil(dt / H)), h = dt / n; accel(B, flat);
  for (let s = 0; s < n; s++) {
    kick(B, h / 2, flat); for (const b of B) if (!b.fixed) { b.p[0] += b.v[0] * h; if (!flat) b.p[1] += b.v[1] * h; b.p[2] += b.v[2] * h; }
    accel(B, flat); kick(B, h / 2, flat);
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const p = B[i], q = B[j]; if (p.fixed || q.fixed) continue;
      const d = Math.hypot(q.p[0] - p.p[0], flat ? 0 : q.p[1] - p.p[1], q.p[2] - p.p[2]); if (d > (p.R + q.R) * CONTACT) continue;
      const [a, b] = p.m >= q.m ? [p, q] : [q, p], M = a.m + b.m;
      for (let k = 0; k < 3; k++) { a.v[k] = (a.v[k] * a.m + b.v[k] * b.m) / M; if (k !== 1 || !flat) a.p[k] = (a.p[k] * a.m + b.p[k] * b.m) / M; }
      a.m = M; B.splice(B.indexOf(b), 1); onMerge && onMerge(a, b); accel(B, flat); i = -1; break;
    }
  }
}

// Nadaj prędkości „na okrąg”: każde ciało krąży wokół najcięższego, a gdy jest bardzo blisko innego (jego „strefa wpływu”) – wokół tamtego.
export function orbits(B, flat) {
  if (!B.length) return;
  const L = B.slice().sort((a, b) => b.m - a.m), top = L[0], D = (a, b) => Math.hypot(a.p[0] - b.p[0], flat ? 0 : a.p[1] - b.p[1], a.p[2] - b.p[2]);
  top.v = [0, 0, 0];
  for (let i = 1; i < L.length; i++) {
    const b = L[i]; let c = top;
    for (let j = 1; j < i; j++) if (D(b, L[j]) < 0.5 * D(L[j], top) * Math.cbrt(L[j].m / (3 * top.m)) && (c === top || D(b, L[j]) < D(b, c))) c = L[j];
    const x = b.p[0] - c.p[0], y = flat ? 0 : b.p[1] - c.p[1], z = b.p[2] - c.p[2], r2 = x * x + y * y + z * z, l = Math.hypot(x, z);
    const s = Math.sqrt((b.m + c.m) * r2 / Math.pow(r2 + EPS2, 1.5));
    b.v = l > 0.02 ? [c.v[0] + z / l * s, c.v[1], c.v[2] - x / l * s] : [c.v[0] + s, c.v[1], c.v[2]];
  }
  const M = L.reduce((q, b) => q + b.m, 0);                             // cały układ ma stać w miejscu, a nie odpływać
  for (let k = 0; k < 3; k++) { const c = L.reduce((q, b) => q + b.m * b.v[k], 0) / M; for (const b of L) b.v[k] -= c; }
}

// Tory na najbliższe T sekund (kopia układu): dla każdego ciała tablica punktów
export function predict(B, T, points, flat) {
  const C = B.map((b, i) => ({ i, m: b.m, R: b.R, p: b.p.slice(), v: b.v.slice() })), out = B.map(b => [b.p.slice()]);
  for (let k = 1; k < points; k++) { step(C, T / points, flat); for (const c of C) out[c.i].push(c.p.slice()); }
  return out;
}
