// Tryb „Kwanty”: doświadczenia mechaniki kwantowej na stole przed Tobą.
//  1. Paczka falowa i zasada nieoznaczoności   – równanie Schrödingera liczone na karcie graficznej
//  2. Tunelowanie przez barierę                – j.w., prawdopodobieństwo przejścia liczone dokładnie dla siatki
//  3. Dwie szczeliny (pojedyncze cząstki)      – fala z karty graficznej, kropki na ekranie z całki Huygensa
//  4. Interferometr Macha–Zehndera (fotony)    – amplitudy na dzielnikach wiązki
//  5. Spin: magnesy Sterna–Gerlacha            – P(+) = (1 + s·n)/2
//  6. Splątanie: test Bella (CHSH)             – stan singletowy, E(a, b) = −cos(a − b); porównanie z „ukrytymi zmiennymi”
// Plik ładowany dopiero po wybraniu trybu i w całości usuwany po wyjściu z niego.
import { $t, LOCALE } from '../lang/lang.js';
import * as THREE from 'three';
import { createWave, waveSupported, latticeTransmission } from './quantum-wave.js';

const DEG = Math.PI / 180;
const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];
const SPEED_LABELS = ['×¼', '×½', '×1', '×2', '×4', '×8'];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fmt = (v, d = 0) => v.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
const gauss = () => { let u = 0, v = 0; while (u === 0) u = Math.random(); v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
// rozkład dyskretny → losowanie przez dystrybuantę
function makeSampler(p) {
  const c = new Float64Array(p.length); let s = 0;
  for (let i = 0; i < p.length; i++) { s += p[i]; c[i] = s; }
  return () => { const r = Math.random() * s; let lo = 0, hi = p.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (c[m] < r) lo = m + 1; else hi = m; } return lo + Math.random() - 0.5; };
}

// siatka fali
const NX = 320, NY = 200, WAVE_L = 1.6, WAVE_W = 1.0;     // komórki; wymiary powierzchni na stole [m]
const cellX = i => -WAVE_L / 2 + (i + 0.5) / NX * WAVE_L;  // współrzędne lokalne (wiązka wzdłuż +x)
const cellZ = j => WAVE_W / 2 - (j + 0.5) / NY * WAVE_W;

export function create(ctx) {
  const { renderer, eyePos, horizontalForward, makeCanvas, canvasTexture, roundRect, drawMenu, orbitControls } = ctx;
  const S = { sc: 0, playing: true, speed: 1, info: true, big: false, color: 0, menuT: 0, hudT: 0, real: 0, stickY: 0 };
  const disposables = [];
  const keep = x => { disposables.push(x); return x; };

  // ---------------------------------------------------------------- scena: ciemne laboratorium
  const group = new THREE.Group(); group.name = 'mode18';
  const anchor = new THREE.Group(); group.add(anchor);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vP; void main() { float h = normalize(vP).y;
      vec3 c = mix(vec3(0.05, 0.06, 0.1), vec3(0.015, 0.02, 0.05), smoothstep(0.0, 0.7, h));
      c = mix(c, vec3(0.02, 0.022, 0.03), smoothstep(0.0, -0.3, h));
      gl_FragColor = vec4(c, 1.0); }`,
  }));
  dome.renderOrder = -300; anchor.add(dome);
  const floorTex = (() => {
    const n = 512, [cv, g] = makeCanvas(n, n);
    g.fillStyle = '#0b0e16'; g.fillRect(0, 0, n, n);
    g.strokeStyle = 'rgba(90,120,200,0.35)'; g.lineWidth = 2;
    for (let i = 0; i <= n; i += n / 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, n); g.moveTo(0, i); g.lineTo(n, i); g.stroke(); }
    const t = keep(canvasTexture(cv)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 12); return t;
  })();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: floorTex }));
  floor.position.y = -1.6; anchor.add(floor);
  const hemi = new THREE.HemisphereLight(0xb8c8ff, 0x202030, 1.4); anchor.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-1, 3, 2); anchor.add(sun, sun.target);
  // stół
  const stage = new THREE.Group(); anchor.add(stage);
  const STAGE_POS = new THREE.Vector3(0, -0.6, -1.05);
  stage.position.copy(STAGE_POS);
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.05, 1.75), new THREE.MeshLambertMaterial({ color: 0x1a1f2b }));
  table.position.y = -0.035; stage.add(table);
  const tableEdge = new THREE.Mesh(new THREE.BoxGeometry(1.97, 0.012, 1.77), new THREE.MeshBasicMaterial({ color: 0x3a5aa0 }));
  tableEdge.position.y = -0.04; stage.add(tableEdge);

  // ---------------------------------------------------------------- drobiazgi: świecące kropki, napisy, rozbłyski
  const glowTex = (() => {
    const n = 64, [cv, g] = makeCanvas(n, n), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.7)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    return keep(new THREE.CanvasTexture(cv));
  })();
  const glowMat = (color, opacity = 1) => new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity });
  function label(text, size = 0.035, color = '#e8eeff', sub = null) {
    const [cv, g] = makeCanvas(512, sub ? 160 : 96);
    g.clearRect(0, 0, cv.width, cv.height);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 64; do { g.font = `bold ${fs}px system-ui, sans-serif`; fs -= 4; } while (g.measureText(text).width > 460 && fs > 24);
    const w = Math.min(500, g.measureText(text).width + 40);
    g.fillStyle = 'rgba(8,12,24,0.72)'; roundRect(g, 256 - w / 2, 4, w, 88, 26); g.fill();
    g.fillStyle = color; g.fillText(text, 256, 50);
    if (sub) { g.font = '44px system-ui, sans-serif'; g.fillStyle = '#aab8dc'; g.fillText(sub, 256, 126); }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(cv), transparent: true, depthWrite: false }));
    sp.scale.set(1.5 * size * 512 / 96, 1.5 * size * cv.height / 96, 1); sp.renderOrder = 20;
    return sp;
  }
  const flashes = [];
  const flashRoot = new THREE.Group(); stage.add(flashRoot);
  function flash(parent, pos, color = 0xffffff, size = 0.08, life = 0.5) {
    const sp = new THREE.Sprite(glowMat(color)); sp.position.copy(pos); sp.scale.setScalar(size); parent.add(sp);
    flashes.push({ sp, t: 0, life, size, parent });
  }
  function updateFlashes(dt) {
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]; f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) { f.parent.remove(f.sp); f.sp.material.dispose(); flashes.splice(i, 1); continue; }
      f.sp.material.opacity = 1 - k; f.sp.scale.setScalar(f.size * (1 + 0.8 * k));
    }
  }
  // kropki na ekranach (trafienia)
  function makeDots(parent, max, color, size = 0.005) {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }), max);
    m.count = 0; m.frustumCulled = false; parent.add(m);
    const _o = new THREE.Object3D();
    return {
      m, add(p, quat) { if (m.count >= max) { m.count = 0; } _o.position.copy(p); if (quat) _o.quaternion.copy(quat); _o.updateMatrix(); m.setMatrixAt(m.count++, _o.matrix); m.instanceMatrix.needsUpdate = true; },
      clear() { m.count = 0; },
    };
  }
  const steelM = new THREE.MeshLambertMaterial({ color: 0x8a93a6 }), darkM = new THREE.MeshLambertMaterial({ color: 0x2a2f3c });
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };

  // ---------------------------------------------------------------- fala: wspólna powierzchnia dla doświadczeń 1–3
  const gpuOk = waveSupported(renderer);
  let wave = null;
  const waveRoot = new THREE.Group(); waveRoot.rotation.y = Math.PI / 2; waveRoot.position.z = -0.05;   // wiązka biegnie od Ciebie w głąb stołu
  stage.add(waveRoot);
  const surfU = { uPsi: { value: null }, uTx: { value: new THREE.Vector2(1 / NX, 1 / NY) }, uGain: { value: 2 }, uH: { value: 0.11 }, uColor: { value: 0 }, uSplit: { value: 2 }, uBoost: { value: 1 } };
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(WAVE_L, WAVE_W, NX / 2, NY / 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: surfU,
    vertexShader: `uniform sampler2D uPsi; uniform float uGain, uH, uSplit, uBoost; varying vec2 vUv;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vUv = uv;
  vec4 c = texture2D(uPsi, uv);
  float h = 1.0 - exp(-dot(c.rg, c.rg) * uGain * mix(1.0, uBoost, smoothstep(uSplit - 0.01, uSplit + 0.01, uv.x)));
  vec3 p = position; p.y += h * uH + 0.002;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: `uniform sampler2D uPsi; uniform vec2 uTx; uniform float uGain, uH, uColor, uSplit, uBoost; varying vec2 vUv;
#include <logdepthbuf_pars_fragment>
float gainAt(vec2 uv) { return uGain * mix(1.0, uBoost, smoothstep(uSplit - 0.01, uSplit + 0.01, uv.x)); }
float hh(vec2 uv) { vec4 c = texture2D(uPsi, uv); return 1.0 - exp(-dot(c.rg, c.rg) * gainAt(uv)); }
void main() {
  #include <logdepthbuf_fragment>
  vec4 c = texture2D(uPsi, vUv);
  float p = dot(c.rg, c.rg), h = 1.0 - exp(-p * gainAt(vUv));
  // nachylenie powierzchni → cieniowanie
  float sx = (hh(vUv + vec2(uTx.x, 0.0)) - hh(vUv - vec2(uTx.x, 0.0))) * uH / (2.0 * 0.005);
  float sz = (hh(vUv + vec2(0.0, uTx.y)) - hh(vUv - vec2(0.0, uTx.y))) * uH / (2.0 * 0.005);
  vec3 n = normalize(vec3(-sx, 1.0, sz));
  float l = 0.45 + 0.55 * max(dot(n, normalize(vec3(0.3, 1.0, 0.5))), 0.0);
  float ph = atan(c.g, c.r);
  vec3 hue = 0.55 + 0.45 * cos(ph + vec3(0.0, 2.094, 4.189));
  vec3 dens = mix(vec3(0.1, 0.25, 0.9), mix(vec3(0.2, 0.9, 0.9), vec3(1.0, 0.95, 0.4), smoothstep(0.5, 1.0, h)), smoothstep(0.0, 0.5, h));
  vec3 col = mix(hue, dens, uColor);
  vec3 base = vec3(0.03, 0.045, 0.09);
  // delikatna siatka co 20 komórek
  vec2 g = abs(fract(vUv / (uTx * 20.0)) - 0.5);
  base += vec3(0.03, 0.05, 0.1) * (1.0 - smoothstep(0.0, 0.06, min(g.x, g.y)));
  vec3 o = mix(base, col * l, smoothstep(0.0, 0.25, h) * 0.9 + 0.1 * smoothstep(0.0, 0.02, h));
  gl_FragColor = vec4(o, 1.0);
}`,
  }));
  waveRoot.add(surface);
  const noGpu = label($t('Ta przeglądarka nie liczy fali na karcie graficznej'), 0.03, '#ffb0a0');
  noGpu.position.set(0, 0.15, 0); noGpu.visible = false; stage.add(noGpu);
  function ensureWave() {
    if (!gpuOk) return false;
    if (!wave) wave = createWave(renderer, NX, NY, 0.25);
    return true;
  }
  let stepAcc = 0;
  function runWave(dt) {               // dt = czas sceny (już z tempem)
    stepAcc += dt * 120;                 // 120 kroków na sekundę przy ×1 (30 jednostek czasu)
    const n = Math.min(48, Math.floor(stepAcc)); stepAcc -= n;
    if (n > 0) wave.run(n);
    return n;
  }
  // znacznik położenia na powierzchni (komórki → lokalne)
  const cellPos = (i, j, y = 0.02) => new THREE.Vector3(cellX(i), y, cellZ(j));

  // ================================================================ 1. paczka falowa
  const K1 = 0.8;
  const packet = {
    name: $t('Paczka falowa'), short: $t('Paczka'), wave: true, gain: 2.2,
    root: new THREE.Group(), sigma: 8, x0: 40, y0: 100, s0: 8, wait: 0, measured: null,
    build() {
      waveRoot.add(this.root);
      const barM = new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.8 });
      this.barL = box(0.004, 0.17, 0.25, barM, 0, 0.085, 0); this.barR = this.barL.clone();
      this.root.add(this.barL, this.barR);
      this.lab = label('Δx', 0.03, '#ffd060'); this.root.add(this.lab);
      this.src = label($t('start paczki'), 0.025); this.src.position.copy(cellPos(40, 100, 0.09)); this.root.add(this.src);
    },
    enter() { wave.setPotential(() => 0); this.launch(); },
    launch(x = 40, y = 100, s = this.sigma) {
      this.x0 = x; this.y0 = y; this.s0 = s;
      wave.init(x, y, s, s, K1); this.wait = 0;
    },
    // położenie środka i szerokości (rozwiązanie dla swobodnej paczki na siatce: v = sin k, masa efektywna 1/cos k)
    sx(t) { return this.s0 * Math.sqrt(1 + (t * Math.cos(K1) / (2 * this.s0 * this.s0)) ** 2); },
    sy(t) { return this.s0 * Math.sqrt(1 + (t / (2 * this.s0 * this.s0)) ** 2); },
    xc(t) { return this.x0 + Math.sin(K1) * t; },
    update(dt) {
      runWave(dt);
      const t = wave.t, xc = this.xc(t), sx = this.sx(t);
      if (xc - 2 * sx > NX - 10 || sx > 90) { this.wait += dt; if (this.wait > 0.6) this.launch(); }
      this.barL.position.x = cellX(xc - sx); this.barR.position.x = cellX(xc + sx);
      this.barL.position.z = this.barR.position.z = cellZ(this.y0);
      this.barL.scale.z = this.barR.scale.z = clamp(this.sy(t) / 25, 0.3, 3);
      this.lab.position.set(cellX(xc), 0.2, cellZ(this.y0));
      this.src.visible = t < 40;
    },
    measure() {
      const t = wave.t, x = clamp(this.xc(t) + gauss() * this.sx(t), 20, NX - 30), y = clamp(this.y0 + gauss() * this.sy(t), 25, NY - 25);
      this.measured = { x, y, before: this.sx(t) };
      flash(waveRoot, cellPos(x, y, 0.03), 0xffffff, 0.12, 0.8);
      this.launch(x, y, 2.5);
    },
    opts: [
      { label: $t('Pomiar ⦿'), sub: $t('położenia'), on() { packet.measure(); } },
      { label: () => (S.color ? $t('Barwa: gęstość') : $t('Barwa: faza')), sub: $t('kolor fali'), on() { S.color = 1 - S.color; } },
      { label: $t('Nowa paczka'), sub: $t('od startu'), on() { packet.launch(); } },
    ],
    slider: { label: $t('Szerokość paczki Δx₀'), get: () => (packet.sigma - 3) / 17, set(f) { const v = Math.round(3 + 17 * f); if (v !== packet.sigma) { packet.sigma = v; packet.launch(); } }, val: () => fmt(packet.sigma, 0) + $t(' kratek') },
    info(g, W, H) {
      const t = wave ? wave.t : 0, sx = this.sx(t), dp = 1 / (2 * this.s0);
      title(g, $t('Paczka falowa i nieoznaczoność'));
      text(g, $t('Cząstka to fala: wysokość = prawdopodobieństwo znalezienia jej w danym miejscu (|ψ|²), kolor = faza fali. Wąska paczka ma szeroki rozkład pędów, więc szybko się rozpływa. Szeroka ma pęd dokładnie określony i rozpływa się powoli.'), 120, 4);
      kv(g, [[$t('Δx teraz'), fmt(sx, 1)], ['Δp', fmt(dp, 3)], ['Δx·Δp', fmt(sx * dp, 2) + ' ħ'], ['minimum', $t('0,50 ħ')]], 300);
      // wykresy: |ψ(x)|² i |φ(p)|²
      plot(g, 40, 550, 450, 160, $t('położenie x'), x => Math.exp(-(((x - 0.5) * 160) ** 2) / (2 * sx * sx)), '#7fd0ff');
      plot(g, 530, 550, 450, 160, $t('pęd p'), p => Math.exp(-(((p - 0.5) * 0.6) ** 2) / (2 * dp * dp)), '#ffb060');
      if (this.measured) text(g, $t`Ostatni pomiar: paczka miała szerokość ${fmt(this.measured.before, 0)} kratek – po pomiarze ma 2,5 i od razu szybko się rozpływa.`, 625, 1, '#ffe8a0');
    },
  };

  // ================================================================ 2. tunelowanie
  const K2 = 0.75, E2 = 1 - Math.cos(K2), BI0 = 170, BI1 = 173, SX2 = 12;
  const tunnel = {
    name: $t('Tunelowanie'), short: $t('Tunel'), wave: true, gain: 2.5,
    root: new THREE.Group(), ratio: 1.1, T: 0, n: 0, nT: 0, phase: 0, decided: false,
    build() {
      waveRoot.add(this.root);
      this.barM = new THREE.MeshLambertMaterial({ color: 0xd06cff, transparent: true, opacity: 0.55, emissive: 0x401060 });
      this.bar = box(cellX(BI1) - cellX(BI0) + WAVE_L / NX, 1, WAVE_W, this.barM, (cellX(BI0) + cellX(BI1)) / 2, 0, 0);
      this.root.add(this.bar);
      this.labB = label($t('bariera'), 0.03, '#e8b0ff'); this.root.add(this.labB);
      const dM = new THREE.MeshLambertMaterial({ color: 0x334, emissive: 0x112244 });
      this.detL = box(0.02, 0.08, WAVE_W * 0.9, dM, cellX(14), 0.04, 0); this.detR = box(0.02, 0.08, WAVE_W * 0.9, dM, cellX(NX - 15), 0.04, 0);
      this.root.add(this.detL, this.detR);
      const lL = label($t('odbita'), 0.025); lL.position.set(cellX(14), 0.13, 0); const lR = label($t('przeszła'), 0.025); lR.position.set(cellX(NX - 15), 0.13, 0);
      this.root.add(lL, lR);
    },
    setRatio(r) {
      this.ratio = r;
      const V = r * E2;
      // średnia po pędach w paczce (rozkład Gaussa o szerokości 1/(2σx))
      let s = 0, w = 0;
      for (let q = -3; q <= 3; q += 0.25) { const k = K2 + q / (2 * SX2), ww = Math.exp(-q * q / 2); s += ww * latticeTransmission(k, V, BI0, BI1); w += ww; }
      this.T = s / w;
      if (wave) wave.setPotential((i) => (i >= BI0 && i <= BI1 ? V : 0));
      const h = 0.02 + 0.05 * r;
      this.bar.scale.y = h; this.bar.position.y = h / 2;
      this.labB.position.set(cellX(BI0), h + 0.05, -0.35);
    },
    enter() { this.setRatio(this.ratio); this.launch(); },
    launch() { wave.init(80, 100, SX2, 24, K2); this.decided = false; this.phase = 0; },
    update(dt) {
      runWave(dt);
      const t = wave.t, xc = 80 + Math.sin(K2) * t;
      if (!this.decided && xc > BI1 + 70) {
        // pomiar: cząstka jest albo po jednej, albo po drugiej stronie bariery
        const through = Math.random() < this.T;
        this.decided = true; this.n++; if (through) this.nT++;
        const P = through ? this.T : 1 - this.T;
        wave.collapse((BI0 + BI1) / 2, through ? 1 : -1, Math.min(6, 1 / Math.sqrt(Math.max(P, 1e-4))));
        const det = through ? this.detR : this.detL;
        flash(waveRoot, det.position.clone().setY(0.08), through ? 0x80ffb0 : 0xffb080, 0.25, 0.9);
        this.phase = t;
      }
      if (this.decided && t - this.phase > 130) this.launch();
    },
    many(n) { for (let i = 0; i < n; i++) { this.n++; if (Math.random() < this.T) this.nT++; } },
    opts: [
      { label: $t('×100 naraz'), sub: $t('cząstek'), on() { tunnel.many(100); } },
      { label: () => (S.color ? $t('Barwa: gęstość') : $t('Barwa: faza')), sub: $t('kolor fali'), on() { S.color = 1 - S.color; } },
      { label: $t('Wyzeruj'), sub: $t('liczniki'), on() { tunnel.n = tunnel.nT = 0; } },
    ],
    slider: { label: $t('Wysokość bariery V₀ / E'), get: () => (tunnel.ratio - 0.5) / 1.5, set(f) { const v = Math.round((0.5 + 1.5 * f) * 50) / 50; if (v !== tunnel.ratio) { tunnel.setRatio(v); tunnel.n = tunnel.nT = 0; } }, val: () => fmt(tunnel.ratio, 2) },
    info(g, W, H) {
      title(g, $t('Tunelowanie'));
      text(g, $t('Paczka uderza w barierę wyższą niż jej energia. Klasyczna kulka zawsze by się odbiła – fala częściowo przenika przez barierę. Przy pomiarze cząstka jest w całości po jednej stronie: znika druga część fali, a ta, która została, rośnie (prawdopodobieństwo sumuje się do 1).'), 120, 5);
      kv(g, [['V₀ / E', fmt(this.ratio, 2)], [$t('P(przejścia)'), fmt(this.T * 100, 1) + '%'], [$t('cząstek'), fmt(this.n, 0)], [$t('przeszło'), this.n ? fmt(this.nT / this.n * 100, 1) + '%' : '–']], 330);
      // wykres P(przejścia) od V0/E
      const x0 = 60, y0 = 610, w = 900, h = 190;
      axes(g, x0, y0, w, h, $t('V₀ / E: 0,5 … 2'), $t('P(przejścia)'));
      g.strokeStyle = '#d06cff'; g.lineWidth = 4; g.beginPath();
      for (let q = 0; q <= 60; q++) { const r = 0.5 + 1.5 * q / 60; g.lineTo(x0 + w * q / 60, y0 - h * curveT(r)); }
      g.stroke();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + w * (this.ratio - 0.5) / 1.5, y0 - h * this.T, 9, 0, 7); g.fill();
      if (this.n) { g.fillStyle = '#80ffb0'; g.beginPath(); g.arc(x0 + w * (this.ratio - 0.5) / 1.5, y0 - h * this.nT / this.n, 6, 0, 7); g.fill(); }
    },
  };
  const tCache = new Map();
  function curveT(r) {
    const key = Math.round(r * 100); if (tCache.has(key)) return tCache.get(key);
    let s = 0, w = 0;
    for (let q = -3; q <= 3; q += 0.5) { const k = K2 + q / (2 * SX2), ww = Math.exp(-q * q / 2); s += ww * latticeTransmission(k, r * E2, BI0, BI1); w += ww; }
    tCache.set(key, s / w); return s / w;
  }

  // ================================================================ 3. dwie szczeliny
  const K3 = 1.1, WI0 = 110, WI1 = 113, SCR = 300, SW = 7, SX3 = 10, SY3 = 60;
  const slits = {
    name: $t('Dwie szczeliny'), short: $t('Szczeliny'), wave: true, gain: 1.2, split: (WI1 + 3) / NX, boost: 16,
    root: new THREE.Group(), d: 28, detector: false, one: false, n: 0, hist: new Float32Array(NY), sampler: null, P: null, which: -1, series: true, hit: false,
    build() {
      waveRoot.add(this.root);
      this.wallM = new THREE.MeshLambertMaterial({ color: 0x6a7388 });
      this.walls = [0, 1, 2].map(() => { const m = box(cellX(WI1) - cellX(WI0) + WAVE_L / NX, 0.13, 1, this.wallM, (cellX(WI0) + cellX(WI1)) / 2, 0.065, 0); this.root.add(m); return m; });
      // ekran: płyta na końcu (przodem do źródła, czyli do Ciebie)
      const sx = cellX(SCR);
      this.screen = box(0.012, 0.16, WAVE_W, new THREE.MeshLambertMaterial({ color: 0x141820 }), sx + 0.008, 0.08, 0);
      this.root.add(this.screen);
      this.dots = makeDots(this.root, 6000, 0x9ff0ff, 0.0045);
      this.dotQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
      this.lamps = [0, 1].map(() => { const sp = new THREE.Sprite(glowMat(0xffe070, 0.0)); sp.scale.setScalar(0.06); this.root.add(sp); return sp; });
      this.lampBoxes = [0, 1].map(() => { const m = box(0.02, 0.02, 0.02, new THREE.MeshLambertMaterial({ color: 0xffe070, emissive: 0x806020 }), 0, 0.09, 0); this.root.add(m); return m; });
      const l1 = label($t('ekran'), 0.028); l1.position.set(sx, 0.21, -0.3); this.root.add(l1);
      this.labD = label($t('detektory'), 0.024, '#ffe070'); this.labD.position.set(cellX(WI0), 0.16, 0.35); this.root.add(this.labD);
    },
    slitsOpen() { return this.one ? [0] : [0, 1]; },
    slitY(s) { return 100 + (s === 0 ? 1 : -1) * this.d / 2; },
    setup() {
      // potencjał (ściana z otworami) i rozkład trafień na ekranie
      const open = this.which >= 0 ? [this.which] : this.slitsOpen();
      const inSlit = j => open.some(s => Math.abs(j - this.slitY(s)) <= (SW - 1) / 2);
      if (wave) wave.setPotential((i, j) => (i >= WI0 && i <= WI1 && !inSlit(j) ? 2 : 0));
      // ściana: trzy kawałki między otworami (otwory zamknięte detektorem nadal widać jako otwory)
      const yA = this.slitY(0), yB = this.slitY(1), hw = SW / 2;
      const seg = (m, j0, j1) => { m.visible = j1 > j0; m.scale.z = Math.max(1e-3, (j1 - j0) / NY); m.position.z = (cellZ(j0) + cellZ(j1)) / 2; };
      if (this.one) { seg(this.walls[0], yA + hw, NY); seg(this.walls[1], 0, yA - hw); this.walls[2].visible = false; }
      else { seg(this.walls[0], yA + hw, NY); seg(this.walls[1], yB + hw, yA - hw); seg(this.walls[2], 0, yB - hw); }
      for (let s = 0; s < 2; s++) {
        const on = this.detector && (!this.one || s === 0);
        this.lamps[s].position.copy(cellPos(WI1 + 4, this.slitY(s), 0.09)); this.lampBoxes[s].position.copy(cellPos(WI1 + 4, this.slitY(s), 0.075));
        this.lampBoxes[s].visible = on; this.lamps[s].visible = on;
      }
      this.labD.visible = this.detector;
    },
    // rozkład na ekranie: całka Huygensa po otworach (fale walcowe e^{ikr}/√r), uśredniona po pędach w paczce
    distribution(open, separate) {
      const L = SCR - WI1, P = new Float64Array(NY);
      for (let q = -2; q <= 2; q += 0.5) {
        const k = K3 + q / (2 * SX3), wq = Math.exp(-q * q / 2);
        const amps = open.map(() => new Float64Array(NY * 2));
        open.forEach((s, si) => {
          const yc = this.slitY(s);
          for (let a = 0; a < 24; a++) {
            const yp = yc - (SW - 1) / 2 + (SW - 1) * (a + 0.5) / 24, inc = Math.exp(-((yp - 100) ** 2) / (4 * SY3 * SY3));
            for (let j = 0; j < NY; j++) {
              const r = Math.hypot(L, j - yp), ph = k * r, am = inc / Math.sqrt(r);
              amps[si][2 * j] += am * Math.cos(ph); amps[si][2 * j + 1] += am * Math.sin(ph);
            }
          }
        });
        for (let j = 0; j < NY; j++) {
          if (separate) for (const A of amps) P[j] += wq * (A[2 * j] ** 2 + A[2 * j + 1] ** 2);
          else { let re = 0, im = 0; for (const A of amps) { re += A[2 * j]; im += A[2 * j + 1]; } P[j] += wq * (re * re + im * im); }
        }
      }
      for (let j = 0; j < NY; j++) if (j < 20 || j > NY - 21) P[j] = 0;      // poza ekranem
      return P;
    },
    recompute() {
      this.P = this.distribution(this.slitsOpen(), this.detector);
      this.sampler = makeSampler(this.P);
      this.P1 = this.one || this.detector ? null : this.distribution(this.slitsOpen(), true);   // dla porównania
      this.which = -1; this.setup();
      this.hist.fill(0); this.n = 0; this.dots.clear();
    },
    enter() { this.recompute(); this.launch(); },
    launch() {
      // z detektorem: cząstka zostaje „złapana” w jednej szczelinie – fala dalej idzie tylko z niej
      if (this.detector) { const op = this.slitsOpen(); this.which = op[Math.floor(Math.random() * op.length)]; }
      else this.which = -1;
      this.setup();
      wave.init(50, 100, SX3, SY3, K3); this.hit = false; this.lampT = 0;
    },
    hitScreen(j) {
      j = clamp(j, 0, NY - 1);
      this.hist[Math.round(j)]++; this.n++;
      const p = cellPos(SCR, j, 0.015 + Math.random() * 0.13); p.x = cellX(SCR) - 0.001;
      this.dots.add(p, this.dotQ);
      return p;
    },
    update(dt) {
      runWave(dt);
      const t = wave.t, xc = 50 + Math.sin(K3) * t;
      if (this.detector && xc > WI0 && !this.lampT) { this.lampT = 1; const s = this.which; if (s >= 0) flash(waveRoot, this.lamps[s].position, 0xffe070, 0.12, 0.6); }
      if (!this.hit && xc > SCR + 5) {
        this.hit = true;
        const p = this.hitScreen(this.sampler());
        flash(waveRoot, p, 0xb0ffff, 0.05, 0.6);
      }
      if (this.hit && xc > SCR + 25) this.launch();
    },
    many(n) {
      for (let i = 0; i < n; i++) this.hitScreen(this.sampler());
    },
    opts: [
      { label: () => (slits.detector ? $t('Detektor: wł.') : $t('Detektor: wył.')), sub: $t('którą szczeliną?'), active: () => slits.detector, on() { slits.detector = !slits.detector; slits.recompute(); slits.launch(); } },
      { label: () => (slits.one ? $t('Szczelina: 1') : $t('Szczeliny: 2')), sub: $t('otwarte'), on() { slits.one = !slits.one; slits.recompute(); slits.launch(); } },
      { label: $t('×100 naraz'), sub: $t('cząstek'), on() { slits.many(100); } },
      { label: () => (S.color ? $t('Barwa: gęstość') : $t('Barwa: faza')), sub: $t('kolor fali'), on() { S.color = 1 - S.color; } },
    ],
    slider: { label: $t('Odstęp szczelin d'), get: () => (slits.d - 16) / 28, set(f) { const v = 2 * Math.round((16 + 28 * f) / 2); if (v !== slits.d) { slits.d = v; slits.recompute(); slits.launch(); } }, val: () => fmt(slits.d, 0) + $t(' kratek') },
    info(g, W, H) {
      title(g, $t('Dwie szczeliny – po jednej cząstce'));
      text(g, this.detector
        ? $t('Detektory sprawdzają, którą szczeliną przeszła cząstka. Fala „wybiera” wtedy jedną szczelinę i prążki znikają – na ekranie są tylko dwa zwykłe pasy.')
        : $t('Cząstki lecą pojedynczo, a każda trafia w jeden punkt ekranu. Fala przechodzi jednak przez obie szczeliny naraz i sama ze sobą interferuje – kropki układają się w prążki.'), 120, 4);
      kv(g, [[$t('cząstek'), fmt(this.n, 0)], [$t('odstęp d'), fmt(this.d, 0)], [$t('długość fali'), fmt(2 * Math.PI / K3, 1)], [$t('prążki co'), fmt(2 * Math.PI / K3 * (SCR - WI1) / this.d, 0)]], 290);
      // histogram trafień i przewidywanie
      const x0 = 50, y0 = 615, w = 920, h = 220;
      axes(g, x0, y0, w, h, $t('miejsce na ekranie'), $t('trafienia'));
      let mx = 1; for (let j = 0; j < NY; j += 4) { let s = 0; for (let q = 0; q < 4; q++) s += this.hist[j + q]; mx = Math.max(mx, s); }
      let pm = 0; for (let j = 0; j < NY; j++) pm = Math.max(pm, this.P[j]);
      let psum = 0; for (let j = 0; j < NY; j++) psum += this.P[j];
      g.fillStyle = '#5fc8e8';
      for (let j = 0; j < NY; j += 4) { let s = 0; for (let q = 0; q < 4; q++) s += this.hist[j + q]; g.fillRect(x0 + w * (1 - (j + 4) / NY), y0 - h * s / Math.max(mx, this.n * 4 * pm / psum * 1.05), w * 4 / NY - 1, h * s / Math.max(mx, this.n * 4 * pm / psum * 1.05)); }
      g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath();
      for (let j = 0; j < NY; j++) g.lineTo(x0 + w * (1 - j / NY), y0 - h * this.P[j] / pm / 1.05);
      g.stroke();
      if (this.P1) { let m1 = 0; for (let j = 0; j < NY; j++) m1 = Math.max(m1, this.P1[j]); g.strokeStyle = 'rgba(255,180,90,0.8)'; g.setLineDash([10, 8]); g.beginPath(); for (let j = 0; j < NY; j++) g.lineTo(x0 + w * (1 - j / NY), y0 - h * 0.5 * this.P1[j] / m1 / 1.05); g.stroke(); g.setLineDash([]); }
      g.font = '24px system-ui, sans-serif'; g.fillStyle = '#c8d4f0'; g.textAlign = 'left';
      g.fillText(this.P1 ? $t('biała: przewidywanie fali · przerywana: bez interferencji') : $t('biała linia: przewidywanie'), x0, y0 - h - 10);
    },
  };

  // ================================================================ 4. interferometr Macha–Zehndera
  const HB = 0.07;
  const P4 = { S: [-0.72, 0.28], BS1: [-0.36, 0.28], M1: [0.36, 0.28], M2: [-0.36, -0.32], BS2: [0.36, -0.32], D1: [0.72, -0.32], D2: [0.36, -0.68] };
  const v4 = (p, y = HB) => new THREE.Vector3(p[0], y, p[1]);
  const mz = {
    name: $t('Interferometr'), short: 'Interfer.', root: new THREE.Group(), phi: 0, block: false, which: false, ph: [], emitT: 0, n1: 0, n2: 0, nA: 0,
    build() {
      stage.add(this.root);
      const R = this.root;
      const glass = new THREE.MeshLambertMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.35, emissive: 0x103040 });
      const mirror = new THREE.MeshLambertMaterial({ color: 0xdde6f0, emissive: 0x202830 });
      R.add(box(0.1, 0.07, 0.07, darkM, P4.S[0], 0.035, P4.S[1]));
      const lsr = label($t('źródło fotonów'), 0.024); lsr.position.copy(v4(P4.S, 0.15)); R.add(lsr);
      for (const k of ['BS1', 'BS2']) {
        const c = box(0.06, 0.06, 0.06, glass, P4[k][0], HB, P4[k][1]); R.add(c);
        const d = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.06), new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
        d.position.copy(v4(P4[k])); d.rotation.y = Math.PI / 4; R.add(d);
        const l = label(k === 'BS1' ? $t('dzielnik 1') : $t('dzielnik 2'), 0.022); l.position.copy(v4(P4[k], 0.15)); R.add(l);
      }
      for (const k of ['M1', 'M2']) {
        const m = box(0.075, 0.07, 0.01, mirror, P4[k][0], HB, P4[k][1]); m.rotation.y = Math.PI / 4; R.add(m);
        const l = label($t('lustro'), 0.02); l.position.copy(v4(P4[k], 0.14)); R.add(l);
      }
      this.det = {};
      for (const k of ['D1', 'D2']) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 24), new THREE.MeshLambertMaterial({ color: 0x30384a, emissive: 0x0a1020 }));
        c.position.copy(v4(P4[k])); c.rotation.z = k === 'D1' ? Math.PI / 2 : 0; c.rotation.x = k === 'D2' ? Math.PI / 2 : 0; R.add(c);
        const l = label(k, 0.03, '#a0ffc0'); l.position.copy(v4(P4[k], 0.15)); R.add(l);
        this.det[k] = c;
      }
      // tory wiązki
      const pts = [[P4.S, P4.BS1], [P4.BS1, P4.M1], [P4.BS1, P4.M2], [P4.M1, P4.BS2], [P4.M2, P4.BS2], [P4.BS2, P4.D1], [P4.BS2, P4.D2]];
      const g = new THREE.BufferGeometry().setFromPoints(pts.flatMap(([a, b]) => [v4(a), v4(b)]));
      R.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2f8f50, transparent: true, opacity: 0.6 })));
      // płytka fazowa (dolne ramię), zasłona (górne ramię), znacznik drogi
      this.plate = box(0.012, 0.07, 0.07, glass, 0, HB, P4.M2[1]); R.add(this.plate);
      const lp = label($t('płytka fazowa'), 0.02); lp.position.set(0, 0.16, P4.M2[1]); R.add(lp);
      this.blocker = box(0.02, 0.09, 0.07, darkM, 0.05, 0.045, P4.BS1[1]); R.add(this.blocker);
      this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 8, 24), new THREE.MeshLambertMaterial({ color: 0xffe070, emissive: 0x604010 }));
      this.ring.position.set(-0.15, HB, P4.BS1[1]); this.ring.rotation.y = Math.PI / 2; R.add(this.ring);
      this.phMat = glowMat(0x7dff9a);
    },
    enter() { this.root.visible = true; },
    probs() {                 // prawdopodobieństwa wyjść, gdy foton przeszedł oboma ramionami
      return [Math.cos(this.phi / 2) ** 2, Math.sin(this.phi / 2) ** 2];
    },
    emit() {
      const mk = () => { const sp = new THREE.Sprite(this.phMat.clone()); sp.scale.setScalar(0.05); this.root.add(sp); return sp; };
      this.ph.push({ s: 0, parts: [{ path: [P4.S, P4.BS1], sp: mk(), a: 1 }], stage: 0, mk });
    },
    update(dt) {
      this.blocker.visible = this.block; this.ring.visible = this.which;
      this.plate.rotation.y = this.phi * 0.25;
      this.emitT -= dt; if (this.emitT <= 0 && this.ph.length < 6) { this.emitT = 1.4; this.emit(); }
      const v = 0.35;               // m/s przy ×1
      for (let i = this.ph.length - 1; i >= 0; i--) {
        const P = this.ph[i];
        P.s += dt * v;
        if (P.stage === 0 && P.s >= 0.36) {          // dzielnik 1: amplituda w obu ramionach
          this.root.remove(P.parts[0].sp);
          P.parts = [{ path: [P4.BS1, P4.M1, P4.BS2], sp: P.mk(), a: 0.5, up: true }, { path: [P4.BS1, P4.M2, P4.BS2], sp: P.mk(), a: 0.5 }];
          P.stage = 1; P.s -= 0.36; P.both = true;
        }
        if (P.stage === 1 && !P.checked && P.s >= 0.15 + 0.36 - 0.36 + (this.which ? 0.21 : 0.41)) {
          // zasłona (x = 0,05) albo znacznik drogi (x = −0,15) na górnym ramieniu
          if (this.block || this.which) {
            P.checked = true;
            const up = Math.random() < 0.5;
            if (this.block && up) { this.nA++; flash(this.root, this.blocker.position, 0xff9060, 0.1); this.kill(i); continue; }
            if (this.which && up) flash(this.root, this.ring.position, 0xffe070, 0.08);
            const keepIdx = up ? 0 : 1;
            this.root.remove(P.parts[1 - keepIdx].sp); P.parts = [P.parts[keepIdx]]; P.parts[0].a = 1; P.both = false;
          }
        }
        if (P.stage === 1 && P.s >= 1.2) {            // dzielnik 2
          for (const q of P.parts) this.root.remove(q.sp);
          const [p1, p2] = P.both ? this.probs() : [0.5, 0.5];
          P.parts = [{ path: [P4.BS2, P4.D1], sp: P.mk(), a: p1 }, { path: [P4.BS2, P4.D2], sp: P.mk(), a: p2 }];
          P.p1 = p1; P.stage = 2; P.s -= 1.2;
        }
        if (P.stage === 2 && P.s >= 0.36) {           // detekcja
          const d1 = Math.random() < P.p1;
          if (d1) this.n1++; else this.n2++;
          flash(this.root, v4(d1 ? P4.D1 : P4.D2), 0x9dffb0, 0.16, 0.7);
          this.kill(i); continue;
        }
        for (const q of P.parts) {
          const p = along(q.path, P.s);
          q.sp.position.set(p[0], HB, p[1]); q.sp.material.opacity = Math.max(0.06, q.a); q.sp.scale.setScalar(0.03 + 0.03 * q.a);
        }
      }
    },
    kill(i) { const P = this.ph[i]; for (const q of P.parts) { this.root.remove(q.sp); q.sp.material.dispose(); } this.ph.splice(i, 1); },
    leave() { while (this.ph.length) this.kill(0); },
    many(n) {
      for (let k = 0; k < n; k++) {
        let both = true;
        if (this.block || this.which) { const up = Math.random() < 0.5; if (this.block && up) { this.nA++; continue; } both = false; }
        const p1 = both ? this.probs()[0] : 0.5;
        if (Math.random() < p1) this.n1++; else this.n2++;
      }
    },
    opts: [
      { label: () => (mz.block ? $t('Zasłona: wł.') : $t('Zasłona: wył.')), sub: $t('górne ramię'), active: () => mz.block, on() { mz.block = !mz.block; if (mz.block) mz.which = false; mz.n1 = mz.n2 = mz.nA = 0; } },
      { label: () => (mz.which ? $t('Znacznik: wł.') : $t('Znacznik: wył.')), sub: $t('którą drogą?'), active: () => mz.which, on() { mz.which = !mz.which; if (mz.which) mz.block = false; mz.n1 = mz.n2 = mz.nA = 0; } },
      { label: $t('×100 naraz'), sub: $t('fotonów'), on() { mz.many(100); } },
      { label: $t('Wyzeruj'), sub: $t('liczniki'), on() { mz.n1 = mz.n2 = mz.nA = 0; } },
    ],
    slider: { label: $t('Przesunięcie fazy φ'), get: () => mz.phi / (2 * Math.PI), set(f) { const v = Math.round(f * 72) * 5 * DEG; if (v !== mz.phi) { mz.phi = v; mz.n1 = mz.n2 = mz.nA = 0; } }, val: () => fmt(mz.phi / DEG, 0) + '°' },
    info(g) {
      title(g, $t('Interferometr – foton idzie dwiema drogami'));
      text(g, this.block ? $t('Zasłona pochłania połowę fotonów. Te, które przeszły, szły na pewno dolną drogą – nie ma z czym interferować, więc D1 i D2 dostają po połowie.')
        : this.which ? $t('Znacznik nie zatrzymuje fotonu, ale zapisuje, którą drogą szedł. Już samo to niszczy interferencję: D1 i D2 po 50%, niezależnie od fazy.')
          : $t('Na pierwszym dzielniku foton nie wybiera drogi – jego amplituda biegnie oboma ramionami. Na drugim dzielniku obie części się nakładają: przy φ = 0 każdy foton trafia do D1. Płytka fazowa przesuwa prążek.'), 120, 5);
      const n = this.n1 + this.n2 + this.nA, [p1] = this.block || this.which ? [0.5] : this.probs();
      kv(g, [['D1', fmt(this.n1, 0)], ['D2', fmt(this.n2, 0)], [$t('pochłonięte'), fmt(this.nA, 0)], [$t('teoria D1'), fmt(p1 * 100 * (this.block ? 0.5 : 1), 0) + '%']], 330);
      const x0 = 60, y0 = 610, w = 900, h = 190;
      axes(g, x0, y0, w, h, $t('faza φ: 0° … 360°'), 'P(D1)');
      g.strokeStyle = '#7dff9a'; g.lineWidth = 4; g.beginPath();
      for (let q = 0; q <= 90; q++) { const f = q / 90, p = this.block ? 0.25 : this.which ? 0.5 : Math.cos(f * Math.PI) ** 2; g.lineTo(x0 + w * f, y0 - h * p); }
      g.stroke();
      if (n) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + w * this.phi / (2 * Math.PI), y0 - h * this.n1 / n, 9, 0, 7); g.fill(); }
    },
  };
  function along(path, s) {
    for (let k = 0; k < path.length - 1; k++) {
      const a = path[k], b = path[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (s <= L || k === path.length - 2) { const f = clamp(s / L, 0, 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
      s -= L;
    }
    return path[path.length - 1];
  }

  // ================================================================ wspólne dla spinu: atom ze strzałką spinu
  const arrowGeo = (() => {
    const shaft = new THREE.CylinderGeometry(0.0022, 0.0022, 0.024, 8).translate(0, 0.012, 0);
    const head = new THREE.ConeGeometry(0.006, 0.012, 10).translate(0, 0.03, 0);
    return { shaft, head };
  })();
  const atomGeo = new THREE.SphereGeometry(0.009, 14, 10);
  function makeAtom(parent, color) {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(atomGeo, new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.35) }));
    const arrow = new THREE.Group();
    const am = new THREE.MeshBasicMaterial({ color: 0xffffff });
    arrow.add(new THREE.Mesh(arrowGeo.shaft, am), new THREE.Mesh(arrowGeo.head, am));
    const halo = new THREE.Sprite(glowMat(0xc080ff, 0.7)); halo.scale.setScalar(0.06);
    g.add(ball, arrow, halo); parent.add(g);
    return { g, ball, arrow, halo, spin: null };
  }
  function disposeAtom(a) { a.g.parent && a.g.parent.remove(a.g); a.ball.material.dispose(); a.arrow.children[0].material.dispose(); a.halo.material.dispose(); }
  const _up = new THREE.Vector3(0, 1, 0);
  function setArrow(a, s) {               // s = wektor spinu (lokalnie) albo null = nieokreślony
    a.spin = s;
    a.arrow.visible = !!s; a.halo.visible = !s;
    if (s) a.arrow.quaternion.setFromUnitVectors(_up, s.clone().normalize());
  }
  // magnes Sterna–Gerlacha (wiązka wzdłuż x); oś pola n = (0, cos θ, sin θ) – obrót wokół osi wiązki
  function makeMagnet(parent, x, L) {
    const g = new THREE.Group(); g.position.x = x; parent.add(g);
    const red = new THREE.MeshLambertMaterial({ color: 0xc03838 }), blue = new THREE.MeshLambertMaterial({ color: 0x3858c0 });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.001, 0.03, L, 3, 1).rotateZ(Math.PI / 2).rotateX(Math.PI), red);   // ostrze
    top.position.y = 0.045; top.scale.set(1, 1.3, 1);
    const topB = box(L, 0.03, 0.06, red, 0, 0.075, 0);
    const bot = box(L, 0.035, 0.07, blue, 0, -0.05, 0);
    const groove = box(L, 0.012, 0.02, darkM, 0, -0.03, 0);
    g.add(top, topB, bot, groove);
    return g;
  }

  // ================================================================ 5. spin: Stern–Gerlach
  const SG_CONF = [
    { name: 'Z', mags: [{ x: -0.3, ax: 0 }] },
    { name: 'Z → Z', mags: [{ x: -0.42, ax: 0, block: -1 }, { x: 0.12, ax: 0 }] },
    { name: 'Z → θ', mags: [{ x: -0.42, ax: 0, block: -1 }, { x: 0.12, ax: 'theta' }] },
    { name: 'Z → X → Z', mags: [{ x: -0.48, ax: 0, block: -1 }, { x: -0.02, ax: 90, block: -1 }, { x: 0.42, ax: 0 }] },
  ];
  const SG_L = 0.16, SG_D = 0.0035, SCREEN_X = 0.76;
  const sg = {
    name: 'Spin', short: 'Spin', root: new THREE.Group(), conf: 0, theta: 60, atoms: [], emitT: 0, nP: 0, nM: 0, nB: 0, last: null,
    build() {
      this.root.rotation.y = Math.PI / 2; this.root.position.set(0.05, 0.12, -0.05); stage.add(this.root);
      const R = this.root;
      R.add(box(0.1, 0.09, 0.09, new THREE.MeshLambertMaterial({ color: 0x5a3a2a, emissive: 0x200800 }), -0.8, 0, 0));
      const hole = new THREE.Sprite(glowMat(0xff9040, 0.8)); hole.position.set(-0.745, 0, 0); hole.scale.setScalar(0.04); R.add(hole);
      const lo = label($t('piec: atomy srebra'), 0.022); lo.position.set(-0.8, 0.1, 0); R.add(lo);
      R.add(box(0.008, 0.06, 0.06, darkM, -0.66, 0, 0));
      this.screen = box(0.01, 0.24, 0.24, new THREE.MeshLambertMaterial({ color: 0x141820 }), SCREEN_X + 0.008, 0, 0); R.add(this.screen);
      const ls = label($t('ekran'), 0.024); ls.position.set(SCREEN_X, 0.16, 0); R.add(ls);
      this.dots = makeDots(R, 4000, 0xd0e0ff, 0.0045);
      this.dotQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
      this.mags = []; this.stops = []; this.magLabels = [];
      for (let k = 0; k < 3; k++) {
        const m = makeMagnet(R, 0, SG_L); this.mags.push(m);
        const st = box(0.006, 0.035, 0.035, darkM, 0, 0, 0); R.add(st); this.stops.push(st);
        const l = label('', 0.022); R.add(l); this.magLabels.push(l);
      }
      // sfera Blocha ostatniego atomu (z boku stołu)
      const B = this.bloch = new THREE.Group(); B.position.set(-0.68, 0.2, 0.42); stage.add(B);
      B.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x6080c0, wireframe: true, transparent: true, opacity: 0.25 })));
      const axM = new THREE.LineBasicMaterial({ color: 0x8090b0 });
      B.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -0.12, 0), new THREE.Vector3(0, 0.12, 0), new THREE.Vector3(-0.12, 0, 0), new THREE.Vector3(0.12, 0, 0), new THREE.Vector3(0, 0, -0.12), new THREE.Vector3(0, 0, 0.12)]), axM));
      const lz = label('+z', 0.018); lz.position.set(0, 0.14, 0); const lx = label('+x', 0.018); lx.position.set(0.14, 0, 0); B.add(lz, lx);
      const lb = label($t('spin ostatniego atomu'), 0.02); lb.position.set(0, -0.15, 0); B.add(lb);
      const am = new THREE.MeshBasicMaterial({ color: 0xffe070 });
      this.bArrow = new THREE.Group();
      this.bArrow.add(new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.085, 8).translate(0, 0.0425, 0), am), new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.02, 12).translate(0, 0.095, 0), am));
      B.add(this.bArrow);
      this.axisLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -0.11, 0), new THREE.Vector3(0, 0.11, 0)]), new THREE.LineDashedMaterial({ color: 0xff8080, dashSize: 0.01, gapSize: 0.008 }));
      this.axisLine.computeLineDistances(); B.add(this.axisLine);
    },
    axis(m) { const a = (m.ax === 'theta' ? this.theta : m.ax) * DEG; return new THREE.Vector3(0, Math.cos(a), Math.sin(a)); },
    layout() {
      const C = SG_CONF[this.conf];
      for (let k = 0; k < 3; k++) {
        const m = C.mags[k], g = this.mags[k], st = this.stops[k], l = this.magLabels[k];
        g.visible = !!m; st.visible = !!(m && m.block); l.visible = !!m;
        if (!m) continue;
        g.position.x = m.x; const a = (m.ax === 'theta' ? this.theta : m.ax) * DEG; g.rotation.x = a;
        l.material.map.dispose(); l.material.dispose();
        const nl = label(m.ax === 'theta' ? `θ = ${fmt(this.theta, 0)}°` : m.ax === 0 ? $t('magnes Z') : $t('magnes X'), 0.022, '#ffd0d0'); nl.position.set(m.x, 0.15, 0);
        this.root.remove(l); this.root.add(nl); this.magLabels[k] = nl;
        if (m.block) {
          // zatyczka na wiązce „−” tuż za magnesem
          const n = this.axis(m), off = -(2 * SG_D / SG_L * 0.1 + SG_D);
          st.position.set(m.x + SG_L / 2 + 0.1, n.y * off * 1.0 - 0.004 * n.y, n.z * off - 0.004 * n.z);
        }
      }
    },
    reset() { this.nP = this.nM = this.nB = 0; this.dots.clear(); },
    enter() { this.layout(); this.bloch.visible = true; },
    leave() { for (const a of this.atoms) disposeAtom(a); this.atoms = []; this.bloch.visible = false; },
    emit() {
      const a = makeAtom(this.root, 0xc8ccd8);
      a.x = -0.74; a.o = new THREE.Vector3(); a.v = new THREE.Vector3(); a.k = 0; a.sign = 0;
      // źródło niespolaryzowane: każdy atom ma spin w losowym kierunku
      const s = new THREE.Vector3(gauss(), gauss(), gauss()).normalize();
      setArrow(a, s); a.spinV = s;
      this.atoms.push(a); this.last = a;
    },
    // pomiar w magnesie: P(+) = (1 + s·n)/2, potem spin = ±n
    measure(s, n) { const up = Math.random() < (1 + s.dot(n)) / 2; return up ? 1 : -1; },
    update(dt) {
      const C = SG_CONF[this.conf];
      this.emitT -= dt; if (this.emitT <= 0 && this.atoms.length < 25) { this.emitT = 0.35; this.emit(); }
      const v = 0.3;
      for (let i = this.atoms.length - 1; i >= 0; i--) {
        const a = this.atoms[i];
        const x1 = a.x + v * dt;
        // wejście do kolejnego magnesu
        const m = C.mags[a.k];
        if (m && a.x < m.x - SG_L / 2 && x1 >= m.x - SG_L / 2) {
          const n = this.axis(m); a.n = n; a.sign = this.measure(a.spinV, n);
          a.spinV = n.clone().multiplyScalar(a.sign); setArrow(a, a.spinV);
          if (a === this.last) this.lastN = n;
        }
        // siła w magnesie (stała) → tor paraboliczny; za magnesem prosto
        if (m && x1 > m.x - SG_L / 2 && a.x < m.x + SG_L / 2) {
          const dx = Math.min(x1, m.x + SG_L / 2) - Math.max(a.x, m.x - SG_L / 2);
          a.v.addScaledVector(a.n, a.sign * 2 * SG_D / (SG_L * SG_L) * dx * 2);
        }
        if (m && x1 >= m.x + SG_L / 2) {
          a.k++;
          if (m.block && a.sign === m.block) { a.dead = m.x + SG_L / 2 + 0.1; }
        }
        a.o.addScaledVector(a.v, x1 - a.x);
        a.x = x1;
        a.g.position.set(a.x, a.o.y, a.o.z);
        if (a.dead && a.x >= a.dead) { this.nB++; flash(this.root, a.g.position.clone(), 0xff8060, 0.05, 0.4); disposeAtom(a); this.atoms.splice(i, 1); continue; }
        if (a.x >= SCREEN_X) {
          const last = C.mags[C.mags.length - 1];
          if (a.sign > 0) this.nP++; else this.nM++;
          const p = new THREE.Vector3(SCREEN_X - 0.001, a.o.y + gauss() * 0.003, a.o.z + gauss() * 0.003);
          this.dots.add(p, this.dotQ);
          flash(this.root, p, 0xd0e0ff, 0.04, 0.4);
          void last; disposeAtom(a); this.atoms.splice(i, 1);
        }
      }
      // sfera Blocha
      if (this.last && this.last.spinV) this.bArrow.quaternion.setFromUnitVectors(_up, new THREE.Vector3(this.last.spinV.z, this.last.spinV.y, this.last.spinV.x).normalize());
      const nm = C.mags[Math.min(this.last ? this.last.k : 0, C.mags.length - 1)], n = this.axis(nm);
      this.axisLine.quaternion.setFromUnitVectors(_up, new THREE.Vector3(n.z, n.y, n.x));
    },
    theory() {
      const C = SG_CONF[this.conf];
      if (this.conf === 0) return 0.5;
      if (this.conf === 1) return 1;
      if (this.conf === 2) return Math.cos(this.theta * DEG / 2) ** 2;
      return 0.5;
    },
    many(n) {
      const C = SG_CONF[this.conf];
      for (let k = 0; k < n; k++) {
        let s = new THREE.Vector3(gauss(), gauss(), gauss()).normalize(), sign = 0, dead = false;
        for (const m of C.mags) { const ax = this.axis(m); sign = this.measure(s, ax); s = ax.multiplyScalar(sign); if (m.block && sign === m.block) { dead = true; break; } }
        if (dead) this.nB++; else if (sign > 0) this.nP++; else this.nM++;
      }
    },
    opts: [
      { label: () => $t('Układ: ') + SG_CONF[sg.conf].name, sub: $t('zmień'), on() { sg.conf = (sg.conf + 1) % SG_CONF.length; sg.leave(); sg.reset(); sg.enter(); } },
      { label: $t('×100 naraz'), sub: $t('atomów'), on() { sg.many(100); } },
      { label: $t('Wyzeruj'), sub: $t('liczniki'), on() { sg.reset(); } },
    ],
    slider: { label: $t('Kąt drugiego magnesu θ (układ Z → θ)'), get: () => sg.theta / 180, set(f) { const v = Math.round(f * 36) * 5; if (v === sg.theta && sg.conf === 2) return; sg.theta = v; if (sg.conf !== 2) { sg.leave(); sg.conf = 2; sg.enter(); } sg.layout(); sg.reset(); }, val: () => fmt(sg.theta, 0) + '°' },
    info(g) {
      const C = SG_CONF[this.conf];
      title(g, $t('Spin – magnesy Sterna–Gerlacha'));
      const T = {
        0: $t('Niejednorodne pole magnesu odchyla atom w górę albo w dół – nigdy „pomiędzy”. Spin ma tylko dwie wartości wzdłuż osi pomiaru: to kwantowanie.'),
        1: $t('Atomy z górnej wiązki („+z”) trafiają do drugiego magnesu Z i wszystkie znów idą w górę: pomiar powtórzony daje ten sam wynik.'),
        2: $t('Atomy „+z” mierzone wzdłuż osi obróconej o θ: w górę idzie cos²(θ/2) z nich. Przy θ = 90° – połowa, przy 180° – żaden.'),
        3: $t('Po pomiarze X informacja o Z ginie: trzeci magnes Z znów dzieli atomy po połowie, choć wszystkie wcześniej były „+z”.'),
      };
      text(g, T[this.conf], 120, 4);
      const n = this.nP + this.nM;
      kv(g, [[$t('układ'), C.name], [$t('w górę (+)'), fmt(this.nP, 0)], [$t('w dół (−)'), fmt(this.nM, 0)], [$t('teoria (+)'), fmt(this.theory() * 100, 0) + '%']], 300);
      const x0 = 60, y0 = 610, w = 900, h = 190;
      axes(g, x0, y0, w, h, this.conf === 2 ? 'θ: 0° … 180°' : $t('udział wyników'), 'P(+)');
      if (this.conf === 2) {
        g.strokeStyle = '#ff9090'; g.lineWidth = 4; g.beginPath();
        for (let q = 0; q <= 60; q++) g.lineTo(x0 + w * q / 60, y0 - h * Math.cos(q / 60 * Math.PI / 2) ** 2);
        g.stroke();
        if (n) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + w * this.theta / 180, y0 - h * this.nP / n, 9, 0, 7); g.fill(); }
      } else if (n) {
        g.fillStyle = '#7fb0ff'; g.fillRect(x0 + 100, y0 - h * this.nP / n, 300, h * this.nP / n);
        g.fillStyle = '#ff9070'; g.fillRect(x0 + 500, y0 - h * this.nM / n, 300, h * this.nM / n);
        g.fillStyle = '#ffffff'; g.font = 'bold 28px system-ui, sans-serif'; g.textAlign = 'center';
        g.fillText(`+ ${fmt(this.nP / n * 100, 0)}%`, x0 + 250, y0 - h * this.nP / n - 10); g.fillText(`− ${fmt(this.nM / n * 100, 0)}%`, x0 + 650, y0 - h * this.nM / n - 10);
      }
    },
  };

  // ================================================================ 6. splątanie: test Bella
  const AX = -0.42, BX = 0.52, SCA = -0.78, SCB = 0.84;
  const bell = {
    name: $t('Splątanie'), short: $t('Splątanie'), root: new THREE.Group(), a: 0, b: 45, classical: false, chsh: false, pairs: [], emitT: 0,
    rec: [], chshN: null,
    build() {
      this.root.position.set(0, 0.13, 0.0); stage.add(this.root);
      const R = this.root;
      const src = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), new THREE.MeshLambertMaterial({ color: 0xc8a0ff, emissive: 0x402060 }));
      R.add(src); this.src = src;
      const ls = label($t('źródło par'), 0.024, '#e0c8ff', $t('stan splątany')); ls.position.set(0, 0.11, 0); R.add(ls);
      this.magA = makeMagnet(R, AX, SG_L); this.magB = makeMagnet(R, BX, SG_L);
      for (const x of [SCA, SCB]) R.add(box(0.01, 0.2, 0.2, new THREE.MeshLambertMaterial({ color: 0x141820 }), x + Math.sign(x) * 0.008, 0, 0));
      this.labA = label($t('Alicja'), 0.032, '#9fd0ff'); this.labA.position.set(AX - 0.05, 0.2, 0); R.add(this.labA);
      this.labB = label('Bob', 0.032, '#ffc89f'); this.labB.position.set(BX + 0.05, 0.2, 0); R.add(this.labB);
      this.dotsA = makeDots(R, 3000, 0x9fd0ff, 0.0045); this.dotsB = makeDots(R, 3000, 0xffc89f, 0.0045);
      this.dotQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
      this.angA = label('a = 0°', 0.022); this.angA.position.set(AX, -0.11, 0.07); R.add(this.angA);
      this.angB = label('b = 45°', 0.022); this.angB.position.set(BX, -0.11, 0.07); R.add(this.angB);
      this.linkMat = new THREE.LineBasicMaterial({ color: 0xd090ff, transparent: true, opacity: 0.8 });
      this.setAngles(this.a, this.b);
    },
    setAngles(a, b) {
      this.a = a; this.b = b;
      this.magA.rotation.x = a * DEG; this.magB.rotation.x = b * DEG;
      for (const [l, txt, x] of [[this.angA, `a = ${fmt(a, 0)}°`, AX], [this.angB, `b = ${fmt(b, 0)}°`, BX]]) {
        const nl = label(txt, 0.022); nl.position.copy(l.position); this.root.remove(l); l.material.map.dispose(); l.material.dispose(); this.root.add(nl);
        if (x === AX) this.angA = nl; else this.angB = nl;
      }
    },
    nvec: deg => new THREE.Vector3(0, Math.cos(deg * DEG), Math.sin(deg * DEG)),
    // wyniki dla pary przy ustawieniach a, b: kwantowo (singlet) albo w modelu ukrytych zmiennych
    outcome(a, b, lam) {
      if (this.classical) { const A = Math.cos((lam - a) * DEG) >= 0 ? 1 : -1, B = Math.cos((lam - b) * DEG) >= 0 ? -1 : 1; return [A, B]; }
      const A = Math.random() < 0.5 ? 1 : -1;
      const B = Math.random() < (1 - A * Math.cos((a - b) * DEG)) / 2 ? 1 : -1;     // po pomiarze Alicji spin Boba = −A·â
      return [A, B];
    },
    record(a, b, A, B) {
      this.rec.push([a, b, A, B]);
      if (this.rec.length > 200000) this.rec.splice(0, 100000);
    },
    enter() {},
    pickChsh() { this.setAngles(Math.random() < 0.5 ? 0 : 90, Math.random() < 0.5 ? 45 : 135); },
    emit() {
      const lam = Math.random() * 360;
      const pA = makeAtom(this.root, 0x9fd0ff), pB = makeAtom(this.root, 0xffc89f);
      if (this.classical) { setArrow(pA, this.nvec(lam)); setArrow(pB, this.nvec(lam + 180)); } else { setArrow(pA, null); setArrow(pB, null); }
      const link = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), this.linkMat);
      link.visible = !this.classical; this.root.add(link);
      this.pairs.push({ pA, pB, xA: 0, xB: 0, oA: new THREE.Vector3(), oB: new THREE.Vector3(), vA: new THREE.Vector3(), vB: new THREE.Vector3(), link, lam, A: 0, B: 0, a: this.a, b: this.b });
    },
    update(dt) {
      this.emitT -= dt; if (this.emitT <= 0 && this.pairs.length < 4) { this.emitT = 1.1; if (this.chsh) this.pickChsh(); this.emit(); }
      const v = 0.32;
      this.src.rotation.y += dt * 1.5;
      for (let i = this.pairs.length - 1; i >= 0; i--) {
        const P = this.pairs[i];
        const xA1 = P.xA - v * dt, xB1 = P.xB + v * dt;
        // Alicja mierzy pierwsza (jest bliżej źródła)
        if (!P.A && xA1 <= AX + SG_L / 2) {
          [P.A, P.B] = this.outcome(P.a, P.b, P.lam);
          const nA = this.nvec(P.a);
          setArrow(P.pA, nA.clone().multiplyScalar(P.A));
          if (!this.classical) {
            // natychmiast: spin Boba jest przeciwny do wyniku Alicji (ale Bob jeszcze tego nie wie – i nie może się dowiedzieć bez zwykłej łączności)
            setArrow(P.pB, nA.clone().multiplyScalar(-P.A));
            flash(this.root, P.pB.g.position.clone(), 0xd090ff, 0.07, 0.5);
            P.link.visible = false;
          }
          P.nA = nA;
        }
        if (P.A && !P.measB && xB1 >= BX - SG_L / 2) {
          const nB = this.nvec(P.b); P.measB = true; P.nB = nB;
          setArrow(P.pB, nB.clone().multiplyScalar(P.B));
        }
        // odchylenie w magnesach
        if (P.A && xA1 < AX + SG_L / 2 && P.xA > AX - SG_L / 2) P.vA.addScaledVector(P.nA, P.A * 4 * SG_D / (SG_L * SG_L) * v * dt);
        if (P.measB && xB1 > BX - SG_L / 2 && P.xB < BX + SG_L / 2) P.vB.addScaledVector(P.nB, P.B * 4 * SG_D / (SG_L * SG_L) * v * dt);
        P.oA.addScaledVector(P.vA, v * dt); P.oB.addScaledVector(P.vB, v * dt);
        P.xA = xA1; P.xB = xB1;
        P.pA.g.position.set(P.xA, P.oA.y, P.oA.z); P.pB.g.position.set(P.xB, P.oB.y, P.oB.z);
        if (P.link.visible) {
          const pos = P.link.geometry.attributes.position; pos.setXYZ(0, P.xA, P.oA.y, P.oA.z); pos.setXYZ(1, P.xB, P.oB.y, P.oB.z); pos.needsUpdate = true;
          this.linkMat.opacity = 0.5 + 0.4 * Math.sin(S.real * 9);
        }
        if (P.xA <= SCA && P.pA.g.visible) { P.pA.g.visible = false; const p = new THREE.Vector3(SCA + 0.001, P.oA.y + gauss() * 0.003, P.oA.z + gauss() * 0.003); this.dotsA.add(p, this.dotQ); flash(this.root, p, 0x9fd0ff, 0.04, 0.4); }
        if (P.xB >= SCB) {
          const p = new THREE.Vector3(SCB - 0.001, P.oB.y + gauss() * 0.003, P.oB.z + gauss() * 0.003); this.dotsB.add(p, this.dotQ); flash(this.root, p, 0xffc89f, 0.04, 0.4);
          this.record(P.a, P.b, P.A, P.B);
          disposeAtom(P.pA); disposeAtom(P.pB); this.root.remove(P.link); P.link.geometry.dispose(); this.pairs.splice(i, 1);
        }
      }
    },
    leave() { for (const P of this.pairs) { disposeAtom(P.pA); disposeAtom(P.pB); this.root.remove(P.link); P.link.geometry.dispose(); } this.pairs = []; },
    many(n) {
      for (let k = 0; k < n; k++) {
        let a = this.a, b = this.b;
        if (this.chsh) { a = Math.random() < 0.5 ? 0 : 90; b = Math.random() < 0.5 ? 45 : 135; }
        const [A, B] = this.outcome(a, b, Math.random() * 360);
        this.record(a, b, A, B);
      }
    },
    stats() {
      // E(θ) w przedziałach co 15°, CHSH z czterech ustawień, lokalne wyniki Boba
      const bins = Array.from({ length: 13 }, () => [0, 0]), ch = { '0,45': [0, 0], '0,135': [0, 0], '90,45': [0, 0], '90,135': [0, 0] };
      let bPlus = 0;
      for (const [a, b, A, B] of this.rec) {
        const th = Math.abs(a - b), k = Math.round(th / 15);
        if (k <= 12) { bins[k][0] += A * B; bins[k][1]++; }
        const c = ch[a + ',' + b]; if (c) { c[0] += A * B; c[1]++; }
        if (B > 0) bPlus++;
      }
      const E = c => (c[1] ? c[0] / c[1] : NaN);
      const Sv = E(ch['0,45']) - E(ch['0,135']) + E(ch['90,45']) + E(ch['90,135']);
      const nC = Math.min(ch['0,45'][1], ch['0,135'][1], ch['90,45'][1], ch['90,135'][1]);
      return { bins, S: Sv, nC, bPlus, n: this.rec.length };
    },
    opts: [
      { label: () => $t`Alicja: ${fmt(bell.a, 0)}°`, sub: '0° / 90°', on() { bell.chsh = false; bell.setAngles(bell.a === 0 ? 90 : 0, bell.b); } },
      { label: () => (bell.chsh ? $t('Test CHSH: wł.') : $t('Test CHSH')), sub: $t('losowe ustawienia'), active: () => bell.chsh, on() { bell.chsh = !bell.chsh; } },
      { label: () => (bell.classical ? $t('Model: klasyczny') : $t('Model: kwantowy')), sub: $t('ukryte zmienne?'), active: () => bell.classical, on() { bell.classical = !bell.classical; bell.leave(); bell.rec = []; } },
      { label: $t('×1000 naraz'), sub: $t('par'), on() { bell.many(1000); } },
    ],
    slider: { label: $t('Kąt magnesu Boba b'), get: () => bell.b / 180, set(f) { const v = Math.round(f * 36) * 5; if (v !== bell.b || bell.chsh) { bell.chsh = false; bell.setAngles(bell.a, v); } }, val: () => fmt(bell.b, 0) + '°' },
    info(g) {
      const st = this.stats();
      title(g, this.classical ? $t('Splątanie? Model klasyczny (ukryte zmienne)') : $t('Splątanie – test Bella'));
      text(g, this.classical
        ? $t('Tu każda para od początku niesie ustalony kierunek (strzałki widać od razu), a wyniki są z góry zapisane. Taki model daje korelacje „liniowe” i S ≤ 2 – zawsze. Przyroda tak się nie zachowuje.')
        : $t('Para atomów ma łącznie spin 0, ale żaden z nich osobno nie ma określonego kierunku. Gdy Alicja zmierzy swój, spin Boba od razu jest przeciwny – nawet bardzo daleko. Bob widzi jednak zawsze 50% / 50%, więc nie da się tak przesłać wiadomości.'), 120, 5);
      const Sstr = st.nC > 20 ? fmt(Math.abs(st.S), 2) + ` ± ${fmt(2 / Math.sqrt(st.nC), 2)}` : '–';
      kv(g, [[$t('par'), fmt(st.n, 0)], ['Bob: +', st.n ? fmt(st.bPlus / st.n * 100, 0) + '%' : '–'], ['CHSH |S|', Sstr], [$t('klas. / kwant.'), $t('2,00 / 2,83')]], 330);
      const x0 = 60, y0 = 610, w = 900, h = 190;
      axes(g, x0, y0, w, h, $t('różnica kątów |a − b|: 0° … 180°'), 'E (−1 … +1)');
      g.strokeStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.moveTo(x0, y0 - h / 2); g.lineTo(x0 + w, y0 - h / 2); g.stroke();
      g.strokeStyle = '#a0c0ff'; g.lineWidth = 4; g.beginPath();
      for (let q = 0; q <= 60; q++) g.lineTo(x0 + w * q / 60, y0 - h * (1 - Math.cos(q / 60 * Math.PI)) / 2);
      g.stroke();
      g.strokeStyle = '#ffb060'; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + w, y0 - h); g.stroke(); g.setLineDash([]);
      st.bins.forEach(([s, n], k) => { if (n < 5) return; const E = s / n; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + w * k / 12, y0 - h * (E + 1) / 2, 8, 0, 7); g.fill(); });
      g.font = '22px system-ui, sans-serif'; g.fillStyle = '#c8d4f0'; g.textAlign = 'left';
      g.fillText($t('niebieska: kwantowo −cos(a−b) · przerywana: model klasyczny · kropki: pomiary'), x0, y0 - h - 10);
    },
  };

  const SC = [packet, tunnel, slits, mz, sg, bell];

  // ---------------------------------------------------------------- tablica z opisem
  const panel = (() => {
    const [cv, g] = makeCanvas(1024, 660);
    const tex = keep(canvasTexture(cv));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.58), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    m.position.set(-1.12, -0.12, -0.72); m.lookAt(0, -0.12, 0); m.renderOrder = 10;
    anchor.add(m);
    return { m, g, cv, tex };
  })();
  function title(g, t) { g.fillStyle = '#ffffff'; g.textAlign = 'left'; for (let s = 48; s > 28; s -= 2) { g.font = `bold ${s}px system-ui, sans-serif`; if (g.measureText(t).width < 950) break; } g.fillText(t, 36, 70); }
  function text(g, t, y, max, col = '#d6def0') {
    g.fillStyle = col; g.font = '29px system-ui, sans-serif'; g.textAlign = 'left';
    const words = t.split(' '); let line = '', n = 0;
    for (const wd of words) { const test = line ? line + ' ' + wd : wd; if (g.measureText(test).width > 950 && line) { g.fillText(line, 36, y + n * 37); line = wd; if (++n >= max) return; } else line = test; }
    if (line) g.fillText(line, 36, y + n * 37);
  }
  function kv(g, items, y) {
    items.forEach(([k, v], i) => {
      const x = 36 + i * 240;
      g.fillStyle = '#8fa2c8'; g.font = '24px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText(k, x, y);
      g.fillStyle = '#ffffff'; g.font = 'bold 34px system-ui, sans-serif'; g.fillText(v, x, y + 40);
    });
  }
  function axes(g, x0, y0, w, h, xl, yl) {
    g.strokeStyle = '#3a4a70'; g.lineWidth = 2; g.strokeRect(x0, y0 - h, w, h);
    g.fillStyle = '#8fa2c8'; g.font = '22px system-ui, sans-serif'; g.textAlign = 'right'; g.fillText(xl, x0 + w, y0 + 30 + (yl === 'trafienia' ? 0 : 0) - 0);
    g.textAlign = 'left'; g.fillText(yl, x0 + 6, y0 - h + 24);
  }
  function plot(g, x0, y0, w, h, lab, f, col) {
    axes(g, x0, y0, w, h, lab, '');
    g.strokeStyle = col; g.lineWidth = 4; g.beginPath();
    for (let q = 0; q <= 100; q++) g.lineTo(x0 + w * q / 100, y0 - h * 0.92 * f(q / 100));
    g.stroke();
  }
  function drawPanel() {
    const { g, cv, tex } = panel;
    g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = 'rgba(6,12,24,0.93)'; roundRect(g, 0, 0, cv.width, cv.height, 34); g.fill();
    g.textBaseline = 'alphabetic';
    if (cur.wave && !gpuOk) { title(g, cur.name); text(g, $t('Ta przeglądarka nie potrafi liczyć fali na karcie graficznej (brak tekstur zmiennoprzecinkowych). Pozostałe doświadczenia działają.'), 120, 4); }
    else cur.info(g, cv.width, cv.height);
    tex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- przełączanie doświadczeń
  let cur = SC[0];
  function setScenario(i) {
    if (cur && cur.leave) cur.leave();
    S.sc = i; cur = SC[i];
    if (cur.wave) ensureWave();
    if (!cur.built) { cur.build(); cur.built = true; }
    for (const s of SC) if (s.built) s.root.visible = s === cur;
    waveRoot.visible = !!cur.wave;
    surface.visible = !!cur.wave && gpuOk; noGpu.visible = !!cur.wave && !gpuOk;
    if (cur.wave) { surfU.uGain.value = cur.gain; surfU.uSplit.value = cur.split || 2; surfU.uBoost.value = cur.boost || 1; if (gpuOk) cur.enter(); }
    else cur.enter();
    stage.scale.setScalar(S.big ? 1.6 : 1);
    drawPanel(); drawMenu();
  }

  // ---------------------------------------------------------------- klatka
  function update(dt) {
    S.real += dt;
    const d = S.playing ? Math.min(dt, 0.05) * S.speed : 0;
    if (!(cur.wave && !gpuOk) && d > 0) cur.update(d);
    if (cur.wave && wave) { surfU.uPsi.value = wave.texture; surfU.uColor.value = S.color; }
    updateFlashes(dt);
    panel.m.visible = S.info;
    S.hudT -= dt; if (S.info && S.hudT <= 0) { S.hudT = 0.25; drawPanel(); }
    S.menuT -= dt; if (S.menuT <= 0) { S.menuT = 0.5; drawMenu(); }
  }

  // ---------------------------------------------------------------- menu
  const F24 = 'bold 24px system-ui, sans-serif', F27 = 'bold 27px system-ui, sans-serif';
  function drawSlider(g, b) {
    const sl = cur.slider;
    if (!sl) { g.font = F27; g.fillText(cur.name, b.x + b.w / 2, b.y + b.h / 2); return; }
    const x0 = b.x + 30, x1 = b.x + b.w - 30, yT = b.y + 64, f = clamp(sl.get(), 0, 1);
    g.font = F27; g.fillText(`${sl.label}: ${sl.val()}`, b.x + b.w / 2, b.y + 28);
    g.fillStyle = '#1a2340'; roundRect(g, x0, yT - 7, x1 - x0, 14, 7); g.fill();
    g.fillStyle = '#b48cff'; roundRect(g, x0, yT - 7, Math.max(14, (x1 - x0) * f), 14, 7); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + (x1 - x0) * f, yT, 16, 0, Math.PI * 2); g.fill();
  }
  const optBtn = k => ({
    id: 'qOpt' + k, x: 18 + k * 186, y: 628, w: 180, h: 86, small: true, font: F24, subFont: '18px system-ui, sans-serif',
    label: () => { const o = cur.opts[k]; return o ? (typeof o.label === 'function' ? o.label() : o.label) : ''; },
    sub: () => { const o = cur.opts[k]; return o ? o.sub || '' : ''; },
    active: () => { const o = cur.opts[k]; return !!(o && o.active && o.active()); },
  });
  const buttons = [
    { id: 'qSlider', draw: drawSlider, drag: f => { if (cur.slider) { cur.slider.set(clamp(f, 0, 1)); } }, x: 18, y: 332, w: 988, h: 96 },
    ...SC.map((s, i) => ({ id: 'qSc' + i, label: s.short, x: 18 + i * 166, y: 438, w: 160, h: 86, small: true, font: F27, active: () => S.sc === i })),
    { id: 'qPlay', label: () => (S.playing ? $t('❚❚ Pauza') : $t('▶ Start')), x: 18, y: 532, w: 156, h: 86, small: true, font: F27 },
    { id: 'qBig', label: () => (S.big ? $t('Mniejszy') : $t('Większy')), sub: $t('stół'), x: 180, y: 532, w: 136, h: 86, small: true, font: F24, subFont: '18px system-ui, sans-serif' },
    ...SPEEDS.map((v, i) => ({ id: 'qSpd' + i, label: SPEED_LABELS[i], x: 322 + i * 114, y: 532, w: 108, h: 86, small: true, font: F27, active: () => S.speed === v })),
    optBtn(0), optBtn(1), optBtn(2), optBtn(3),
    { id: 'qInfo', label: $t('Opis'), sub: () => (S.info ? $t('widoczny') : $t('ukryty')), x: 762, y: 628, w: 244, h: 86, small: true, font: F27, subFont: '18px system-ui, sans-serif', active: () => S.info },
  ];
  function onButton(id) {
    if (id.startsWith('qSc')) setScenario(+id.slice(3));
    else if (id === 'qPlay') S.playing = !S.playing;
    else if (id === 'qBig') { S.big = !S.big; stage.scale.setScalar(S.big ? 1.6 : 1); }
    else if (id.startsWith('qSpd')) { S.speed = SPEEDS[+id.slice(4)]; S.playing = true; }
    else if (id.startsWith('qOpt')) { const o = cur.opts[+id.slice(4)]; if (o && !(cur.wave && !gpuOk)) o.on(); }
    else if (id === 'qInfo') S.info = !S.info;
    drawPanel();
  }
  function speedStep(d) { const i = clamp(SPEEDS.indexOf(S.speed) + d, 0, SPEEDS.length - 1); S.speed = SPEEDS[i]; drawMenu(); }

  function layout() {
    const fwd = horizontalForward();
    anchor.position.copy(eyePos);
    anchor.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-fwd.x, -fwd.z));
    if (!renderer.xr.isPresenting) orbitControls.target.copy(eyePos).addScaledVector(fwd, 0.6).add(new THREE.Vector3(0, -0.45, 0));
  }

  layout();
  setScenario(0);
  update(0);

  return {
    group, buttons, menuH: 726,
    hint: $t('A: pauza · B: następne doświadczenie · prawa gałka ◀ ▶ suwak, ▲▼ tempo'),
    layout, update, onButton,
    focus() { orbitControls.target.copy(eyePos).addScaledVector(horizontalForward(), 0.6).add(new THREE.Vector3(0, -0.45, 0)); },
    status() { return `${cur.name}  ·  ${SPEED_LABELS[SPEEDS.indexOf(S.speed)]}${S.playing ? '' : $t('  ·  pauza')}`; },
    onControllerButton(hand, index, btn) {
      if (hand !== 'right') return;
      if (index === btn.A) { onButton('qPlay'); drawMenu(); }
      if (index === btn.B) { setScenario((S.sc + 1) % SC.length); }
    },
    stick(ctrl, dt, axes) {
      const gp = ctrl.userData.inputSource && ctrl.userData.inputSource.gamepad;
      if (!gp || ctrl.userData.handedness !== 'right' || gp.axes.length <= axes.y) return;
      const x = gp.axes[axes.y - 1], y = gp.axes[axes.y];
      if (Math.abs(x) > 0.6 && Math.abs(S.stickX || 0) <= 0.6 && cur.slider) { cur.slider.set(clamp(cur.slider.get() + (x > 0 ? 0.05 : -0.05), 0, 1)); drawMenu(); drawPanel(); }
      if (Math.abs(y) > 0.6 && Math.abs(S.stickY) <= 0.6) speedStep(y < 0 ? 1 : -1);
      S.stickX = x; S.stickY = y;
    },
    onKey(e) {
      const k = e.key.toLowerCase();
      if (e.key === ' ') onButton('qPlay');
      else if ('123456'.includes(e.key) && e.key !== '') setScenario(+e.key - 1);
      else if (e.key === 'ArrowLeft' && cur.slider) cur.slider.set(clamp(cur.slider.get() - 0.05, 0, 1));
      else if (e.key === 'ArrowRight' && cur.slider) cur.slider.set(clamp(cur.slider.get() + 0.05, 0, 1));
      else if (e.key === '.') speedStep(1);
      else if (e.key === ',') speedStep(-1);
      else if ('qwer'.includes(k) && k) onButton('qOpt' + 'qwer'.indexOf(k));
      else if (k === 'i') onButton('qInfo');
      else if (k === 'b') onButton('qBig');
      else return;
      drawPanel(); drawMenu();
    },
    debug: { S, SC, setScenario, get wave() { return wave; }, stage, anchor, panel },
    dispose() {
      for (const s of SC) if (s.built && s.leave) s.leave();
      for (const f of flashes) f.sp.material.dispose();
      if (mz.phMat) mz.phMat.dispose();
      if (wave) wave.dispose();
      for (const d of disposables) d.dispose && d.dispose();
      atomGeo.dispose(); arrowGeo.shaft.dispose(); arrowGeo.head.dispose();
      group.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
      });
    },
  };
}
