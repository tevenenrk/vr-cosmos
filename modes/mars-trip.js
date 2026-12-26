// Tryb „Mars”, etap 2: siedem miesięcy lotu oczami astronauty. Rozdziały ze ściemnieniem między nimi; wielkości Ziemi, Księżyca i Marsa
// za oknem, odległości i opóźnienie radia są policzone z prawdziwego toru (elipsa wokół Słońca, 210 dni).
import * as THREE from 'three';
import { $t } from '../lang/lang.js';
import { makeGlobe } from './globe.js';
import { createShip, createThings, RC, ZC } from './mars-ship.js';
import { createSound } from './sound.js';
import { createShell, drawTimeline } from './shell.js';
import { clamp, smooth, fmt, vadd, vmul, vsub, vlen, vnorm, vcross, vlin, lookQuat, row, wrapText, mulberry } from './kit.js';

const AU = 149.6e6, DAYS = 210, RE = 6371, RM = 3390, RMOON = 1737, FAR = 600, TAU = Math.PI * 2;      // [km], [dni]; FAR – jak daleko w scenie stoją planety [m]

// Tor: elipsa styczna do orbity Ziemi, która po 210 dniach dochodzi do orbity Marsa
export function transfer() {
  const n0 = TAU / 365.25, at = (a, d) => { const e = 1 - 1 / a, M = n0 * a ** -1.5 * d; let E = M; for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); return { r: a * (1 - e * Math.cos(E)), th: 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2)) }; };
  let lo = 1.27, hi = 2.2; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (at(m, DAYS).r < 1.524) lo = m; else hi = m; }
  const a = (lo + hi) / 2, end = at(a, DAYS), nM = TAU / 686.98, xy = (r, th) => [r * Math.cos(th), r * Math.sin(th)];
  const ship = d => { const q = at(a, clamp(d, 0, DAYS)); return xy(q.r, q.th); }, earth = d => xy(1, n0 * d), mars = d => xy(1.524, end.th - nM * (DAYS - d)), dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) * AU;
  return { ship, earth, mars, a, end,
    // odległości od środka planety [km]; blisko planety liczy się też jej przyciąganie, więc dodajemy krótki odcinek startu i przylotu
    dE: d => 7400 + (d <= 0 ? 0 : dist(ship(d), earth(d)) + 2.4e5 * (1 - Math.exp(-d / 0.7))), dM: d => 9500 + dist(ship(d), mars(d)) + (d < DAYS ? 6e4 * (1 - Math.exp(-(DAYS - d) / 0.5)) : 0) };
}

export function create(ctx, opt = {}) {
  const { renderer, makeCanvas, canvasTexture, roundRect, drawMenu } = ctx, sh = createShell(ctx), { world, keep, anchor, group } = sh, O = transfer(), snd = createSound(), Y = new THREE.Vector3(0, 1, 0);
  const S = { t: 0, playing: true, speed: 1, view: 0, real: 0, hudT: 0, menuT: 0, call: null, ep: -1, ang: 2, flash: 0, stickY: 0, step: 0 };
  const ship = createShip({ keep, canvasTexture, makeCanvas }); world.add(ship.cabin, ship.cap, ship.hull, ship.wings);
  const things = createThings({ keep, parent: world });

  // ------------------------------------------------ rozdziały: miejsce w statku, dni lotu, kierunki na Słońce i planety (układ statku)
  const W = { pos: [0.75, 0.05, 0], at: [3, -0.05, -0.1] }, C = { pos: [0, 0.12, -3.75], at: [0, 0.08, -6] };
  const EP = [
    { id: 'dock', len: 26, day: [-1, -1], cap: 1, sun: [0.45, 0.55, -0.75], earth: [-0.45, -0.86, 0.3], bar: $t('Dokowanie'), title: $t('Dokowanie do statku'), text: $t('Rakieta wyniosła Cię na orbitę. Tu czeka duży statek, złożony wcześniej z kilku części. Tylko on ma dość paliwa, żeby polecieć na Marsa.') },
    { id: 'home', len: 18, day: [0, 0], ...W, sun: [-0.8, 0.35, 0.3], earth: [0.62, -0.78, -0.12], title: $t('Twój dom na siedem miesięcy'), text: $t('Kabina jest wielkości małej kawalerki, a mieszkają w niej trzy osoby. Nie ma tu góry ani dołu: spadasz razem ze statkiem, więc wszystko się unosi.') },
    { id: 'burn', len: 30, day: [0, 0.16], ...W, sun: [-0.8, 0.35, 0.3], from: [0.62, -0.78, -0.12], earth: [0.93, -0.12, -0.16], bar: $t('Zapłon'), title: $t('Zapłon w stronę Marsa'), text: $t('Silniki pracują kilkanaście minut i rozpędzają statek do ponad 11 km/s. Luźne rzeczy „spadają” na tył kabiny. Potem przez 7 miesięcy lecimy już prawie bez silników.') },
    { id: 'moon', len: 24, day: [0.16, 3.6], ...W, sun: [-0.8, 0.35, 0.3], earth: [0.93, -0.12, -0.16], bar: $t('Księżyc'), title: $t('Mijasz Księżyc'), text: $t('Czas płynie tu szybko: Ziemia obraca się na Twoich oczach i maleje. Już po dobie jesteś za Księżycem – dalej, niż był ktokolwiek przed Tobą.') },
    { id: 'run', len: 20, day: [24, 24.6], pos: [-0.95, 0.05, 2.35], at: [0.15, -0.55, 0.6], sun: [-0.6, 0.35, -0.7], earth: [0.93, -0.12, -0.16], bar: $t('Ruch'), title: $t('Dwie godziny ćwiczeń dziennie'), text: $t('W nieważkości mięśnie i kości słabną, bo nic nie dźwigają. Dlatego codziennie biegasz na bieżni, przypięty gumami do podłogi.') },
    { id: 'plants', len: 20, day: [61, 61.5], pos: [-0.35, 0.05, -1.75], at: [-1.7, -0.05, -2.1], sun: [-0.6, 0.35, -0.7], earth: [0.93, -0.12, -0.16], bar: $t('Ogródek'), title: $t('Ogródek w kosmosie'), text: $t('Sałata i pomidory rosną pod różowymi lampami. Dają trochę świeżego jedzenia, a przede wszystkim coś zielonego do patrzenia, gdy za oknem jest tylko czerń.') },
    { id: 'call', len: 30, day: [118, 118.2], pos: [0, 0.05, -3.3], at: [0, -0.12, -6], sun: [0.6, 0.35, 0.7], earth: [0.1, 0.05, -1], bar: $t('Telefon'), title: $t('Telefon do domu'), text: $t('Zwykła rozmowa jest niemożliwa: radio leci z prędkością światła, a i tak potrzebuje minut. Zobacz, ile trzeba czekać na odpowiedź.') },
    { id: 'storm', len: 28, day: [141, 141.3], pos: [0, 0.05, 4.05], at: [0, -0.1, 0], sun: [-0.6, 0.35, -0.7], earth: [0.93, -0.12, -0.16], bar: $t('Burza'), title: $t('Burza na Słońcu!'), text: $t('Słońce wyrzuciło chmurę szybkich cząstek. Chowasz się w schronie między workami z wodą, bo woda dobrze je zatrzymuje. Błyski w oczach to pojedyncze cząstki.') },
    { id: 'dot', len: 20, day: [163, 163.4], ...W, sun: [-0.8, 0.35, 0.3], earth: [0.96, 0.06, -0.1], bar: $t('Kropka'), title: $t('Ziemia to niebieska kropka'), text: $t('Ten jasny punkt w kółku to Ziemia, a słabszy obok niej to Księżyc. Są tam wszyscy ludzie, jakich znasz – oprócz Waszej trójki.') },
    { id: 'sleep', len: 16, day: [188, 188.4], pos: [0.55, -0.1, 2.0], at: [-1.7, -0.25, 1.9], sun: [-0.6, 0.35, -0.7], earth: [0.93, -0.12, -0.16], title: $t('Spanie na ścianie'), text: $t('Śpisz w śpiworze przypiętym do ściany, żeby w nocy nie odpłynąć. Na ścianie, na suficie – w nieważkości to wszystko jedno.') },
    { id: 'mars', len: 30, day: [203, 210], ...C, sun: [0.62, 0.3, 0.72], mars: [0.02, 0.0, -1], earth: [0.7, 0.1, 0.7], bar: $t('Mars'), title: $t('Mars rośnie w oknie'), text: $t('Jeszcze tydzień temu był czerwoną gwiazdą. Teraz widać wielkie wygasłe wulkany i Valles Marineris – kanion długi jak droga z Polski do Dubaju.') },
    { id: 'land', len: 26, day: [DAYS, DAYS], cap: 1, back: 1, sun: [0.45, 0.55, -0.75], mars: [-0.62, -0.42, 0.72], earth: [0.7, 0.1, -0.7], bar: $t('Lądownik'), title: $t('Przesiadka do lądownika'), text: $t('Statek zostaje na orbicie i poczeka na Twój powrót. Ty odlatujesz małym lądownikiem. Za chwilę wejście w atmosferę Marsa.') },
  ];
  { let t = 0; for (const e of EP) { e.t = t; t += e.len; for (const k of ['sun', 'earth', 'mars', 'from']) if (e[k]) e[k] = vnorm(e[k]); } } const END = EP[EP.length - 1].t + EP[EP.length - 1].len;
  const epAt = t => { let i = 0; while (i < EP.length - 1 && t >= EP[i + 1].t) i++; return i; };
  // przelot obok Księżyca: czas zwalnia, gdy jest blisko, i znowu przyspiesza
  const when = km => { let a = 0, b = 4; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (O.dE(m) < km) a = m; else b = m; } return a; }, mk = [[0, 0.16], [0.2, when(379000)], [0.66, when(412000)], [0.84, when(640000)], [1, 3.6]];
  const moonDay = u => { let s = 0; for (let i = -4; i <= 4; i++) { const x = clamp(u + i * 0.014 * Math.min(1, u * 12, (1 - u) * 12), 0, 1); let j = 0; while (j < 3 && x > mk[j + 1][0]) j++; s += mk[j][1] + (mk[j + 1][1] - mk[j][1]) * (x - mk[j][0]) / (mk[j + 1][0] - mk[j][0]); } return s / 9; };
  const dayAt = (e, u) => (e.id === 'mars' ? e.day[1] - (e.day[1] - e.day[0]) * (1 - u) ** 5 : e.id === 'burn' ? e.day[1] * smooth(0.25, 1.15, u) ** 2 / smooth(0.25, 1.15, 1) ** 2 : e.id === 'moon' ? moonDay(u) : e.day[0] + (e.day[1] - e.day[0]) * u);

  // ------------------------------------------------ niebo
  const sun = new THREE.DirectionalLight(0xfff6ea, 3.1), lamp = new THREE.PointLight(0xfff0dc, 5, 7, 1.4); world.add(sun, sun.target, lamp);
  const earth = makeGlobe('earth', 1).group, mars = makeGlobe('mars', 1).group; world.add(earth, mars);
  const moonT = keep(new THREE.TextureLoader().load('textures/2k_moon.jpg')); moonT.colorSpace = THREE.SRGBColorSpace; const moon = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 48, 32)), keep(new THREE.MeshLambertMaterial({ map: moonT, color: new THREE.Color(2.3, 2.27, 2.18) }))); world.add(moon);
  { const R = mulberry(5), p = [], c = []; for (let i = 0; i < 3000; i++) { const band = i % 3 === 0, a = R() * TAU, z = band ? (R() + R() + R() - 1.5) * 0.35 : R() * 2 - 1, q = Math.sqrt(1 - Math.min(1, z * z)), k = (band ? 0.16 : 0.2) + 0.8 * R() ** 5; const v = [q * Math.cos(a), z, q * Math.sin(a)]; p.push(1500 * v[0], 1500 * (v[1] * 0.5 - v[2] * 0.866), 1500 * (v[1] * 0.866 + v[2] * 0.5)); const w = R(); c.push(k * (0.8 + 0.2 * w), k * 0.92, k * (1.05 - 0.2 * w)); }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const m = new THREE.Points(g, keep(new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, depthWrite: false }))); m.frustumCulled = false; m.renderOrder = -50; world.add(m); }
  const glowT = (() => { const [cv, g] = makeCanvas(128, 128), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.14, 'rgba(255,255,255,0.85)'); q.addColorStop(0.35, 'rgba(255,255,255,0.18)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return keep(canvasTexture(cv)); })();
  const glow = (col, s) => { const m = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowT, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); m.scale.setScalar(s); m.renderOrder = -20; world.add(m); return m; };
  const sunG = glow(0xfff4e0, 60), dotE = glow(0x9cc4ff, 6), dotL = glow(0xd8d4cc, 3), dotM = glow(0xff9a66, 5), eng = glow(0xffc890, 9); eng.position.set(0, 0, 28); eng.renderOrder = 5;
  // kółko wokół Ziemi‑kropki, płomień silników, błyski cząstek
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(0.94, 1, 48)), keep(new THREE.MeshBasicMaterial({ color: 0x8fc0ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }))); world.add(ring);
  const flame = new THREE.Mesh(keep(new THREE.CylinderGeometry(4.5, 1.6, 26, 28, 12, true).rotateX(Math.PI / 2).translate(0, 0, 40)), keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uI: { value: 0 } }, vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying float vS; varying vec3 vN, vV; void main() { vS = (position.z - 27.0) / 26.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`, fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI; varying float vS; varying vec3 vN, vV; void main() {
#include <logdepthbuf_fragment>
  float e = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(mix(vec3(1.0, 0.85, 0.7), vec3(0.55, 0.6, 1.0), vS) * pow(e, 2.0) * exp(-vS * 3.0) * pow(1.0 - vS, 1.2) * uI, 1.0); }` }))); flame.frustumCulled = false; world.add(flame);
  const sparks = [0, 1, 2, 3].map(() => { const m = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowT, color: 0xcfe2ff, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }))); m.renderOrder = 30; anchor.add(m); return { m, l: 0 }; });
  const veil = new THREE.Mesh(keep(new THREE.SphereGeometry(0.5, 16, 12)), keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false }))); veil.renderOrder = 40; veil.visible = false; anchor.add(veil);

  // ------------------------------------------------ załoga: dwie osoby z modelu ludzika
  const crew = [0, 1].map(() => { const m = ctx.person ? ctx.person(1.72) : null; if (m) { const g = new THREE.Group(); m.root.position.y = -0.95; g.add(m.root); world.add(g); m.g = g; } return m; });
  const CREW = {        // [x, y, z, obrót, przechył, ruch] – środek ciała
    home: [[1.35, -0.25, -1.45, -0.7, 0.12, 'wave'], [-0.4, 0.15, 2.6, 2.6, -0.4, null]], burn: [[1.3, -0.3, -1.5, -0.4, 0.05, 'lookup'], null], moon: [[1.35, -0.2, -1.5, 0.9, 0.12, 'lookup'], null],
    run: [[0.1, -0.64, 0.95, Math.PI, 0, 'walk'], null], plants: [[-0.95, -0.3, -3.15, -0.5, 0.15, 'think'], null], call: [[-1.05, -0.35, -4.0, 0.9, -0.1, 'talk'], null],
    storm: [[-0.85, -0.25, 2.75, 0.75, 0.2, 'hot'], [0.95, -0.2, 2.6, -0.7, -0.25, 'think']], dot: [[1.3, -0.35, -1.5, 1.1, 0.1, 'think'], null], sleep: [[-1.52, -0.2, 1.5, Math.PI / 2, 0, null], [0.2, -0.25, 0.1, 0.4, 0.3, 'stretch']], mars: [[-1.25, -0.35, -4.15, 2.6, 0.1, 'lookup'], null],
  };
  function placeCrew(e) { crew.forEach((m, i) => { if (!m) return; const q = (CREW[e.id] || [])[i]; m.g.visible = !!q; m.q = q; if (!q) return; m.g.position.set(q[0], q[1], q[2]); m.g.rotation.set(0, q[3], q[4], 'YXZ'); if (q[5] === 'walk') m.play('walk'); else m.idle(); m.next = 0.6; }); }

  // ------------------------------------------------ unoszące się rzeczy
  function scatter(e) {
    const f = vnorm(vsub(e.at || [0, 0, -1], e.pos || [0, 0, 0])), r = vnorm(vcross(f, [0, 1, 0])); const Q = mulberry(EP.indexOf(e) * 7 + 3);
    for (const o of things.list) { const a = (Q() < 0.5 ? -1 : 1) * (0.42 + 0.55 * Q()), d = 0.6 + 0.6 * Q(), h = (Q() - 0.35) * 0.75; o.p = vadd(e.pos || [0, 0, 0], vadd(vadd(vmul(f, d * Math.cos(a)), vmul(r, d * Math.sin(a) * 1.2)), [0, h, 0])); o.v = [(Q() - 0.5) * 0.05, (Q() - 0.5) * 0.05, (Q() - 0.5) * 0.05]; o.m.rotation.set(Q() * 6, Q() * 6, 0); }
  }
  const hands = [{ p: null, v: [0, 0, 0], t: 0 }, { p: null, v: [0, 0, 0], t: 0 }];
  function moveThings(dt, acc, eye) {
    const time = S.real, n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
    for (const o of things.list) {
      for (let i = 0; i < n; i++) {
        o.v[2] += acc * h; const damp = Math.exp(-h * 0.05); o.v = vmul(o.v, damp); o.p = vadd(o.p, vmul(o.v, h));
        const q = Math.hypot(o.p[0], o.p[1]), lim = RC - 0.36 - o.r; if (q > lim) { const nx = o.p[0] / q, ny = o.p[1] / q, vn = o.v[0] * nx + o.v[1] * ny; o.p[0] = nx * lim; o.p[1] = ny * lim; if (vn > 0) { o.v[0] -= 1.45 * vn * nx; o.v[1] -= 1.45 * vn * ny; } }
        const zl = ZC - 0.35 - o.r; if (Math.abs(o.p[2]) > zl) { o.p[2] = Math.sign(o.p[2]) * zl; if (o.v[2] * o.p[2] > 0) { if (Math.abs(o.v[2]) > 0.5 && S.view === 0) snd.hit(0.05, 260, 0.08); o.v[2] *= -0.4; } }
      }
      const d = vsub(o.p, eye), l = vlen(d); if (l < 0.38) o.v = vadd(o.v, vmul(d, dt * 1.2 / Math.max(l, 0.05)));                          // nie wpadają do oczu
      for (const H of hands) if (H.p && S.real - H.t < 0.2) { const e = vsub(o.p, H.p), q = vlen(e); if (q < o.r + 0.09) { o.v = vadd(vmul(H.v, 0.9), vmul(e, 0.4 / Math.max(q, 0.02))); o.p = vadd(H.p, vmul(e, (o.r + 0.092) / Math.max(q, 0.02))); } }
      o.m.position.set(...o.p); o.m.rotation.x += o.w[0] * dt * 0.8; o.m.rotation.y += o.w[1] * dt * 0.8; o.m.rotation.z += o.w[2] * dt * 0.8;
    }
    const w = things.water, k = 0.09; w.scale.set(1 + k * Math.sin(time * 5.1), 1 + k * Math.sin(time * 5.1 + 2.1), 1 + k * Math.sin(time * 5.1 + 4.2));
  }
  function toss() { for (const o of things.list) o.v = [(Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9]; snd.hit(0.08, 420, 0.1); }

  // ------------------------------------------------ tablica: dzień, odległości, mapa lotu, opis
  const hud = (() => { const [cv, g] = makeCanvas(1280, 460), tex = keep(canvasTexture(cv)), m = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.0, 0.36)), keep(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }))); m.position.set(0.02, -0.5, -1.06); m.rotation.x = -0.5; m.scale.setScalar(0.86); m.renderOrder = 20; anchor.add(m); return { cv, g, tex, m }; })();
  const min = km => { const s = km / 299792.458; return s < 60 ? $t`${fmt(s, s < 10 ? 1 : 0)} s` : $t`${fmt(Math.floor(s / 60))} min ${fmt(Math.floor(s % 60))} s`; }, dist = km => (km < 1e6 ? fmt(Math.round(km / 100) * 100) + ' km' : $t`${fmt(km / 1e6, km < 1e7 ? 1 : 0)} mln km`);
  function drawHud(e, day) {
    const { g, tex } = hud, dE = O.dE(day), dM = O.dM(day); g.clearRect(0, 0, 1280, 460); g.fillStyle = 'rgba(6,12,24,0.90)'; roundRect(g, 0, 0, 1280, 460, 36); g.fill(); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#fff'; g.font = 'bold 66px system-ui, sans-serif'; const dl = day < 0 ? $t('Orbita Ziemi') : $t`Dzień ${fmt(Math.floor(day) + (day >= DAYS ? 0 : 1))}`; g.fillText(dl, 34, 78); const x0 = 60 + g.measureText(dl).width; g.fillStyle = '#ffd27a'; let s = 42; do g.font = `bold ${s}px system-ui, sans-serif`; while (g.measureText(e.title).width > 860 - x0 && --s > 20); g.fillText(e.title, x0, 74);
    [[$t('Do Ziemi'), dist(Math.max(0, dE - RE))], [$t('Do Marsa'), dist(Math.max(0, dM - RM))], [$t('Sygnał do domu'), min(dE)]].forEach(([k, v], i) => { const x = 34 + i * 285; g.fillStyle = '#8fa2c8'; g.font = '27px system-ui, sans-serif'; g.fillText(k, x, 128); g.fillStyle = '#fff'; g.font = 'bold 36px system-ui, sans-serif'; g.fillText(v, x, 168); });
    if (S.call) {                                                    // rozmowa: sygnał leci do Ziemi i z powrotem
      const u = clamp((S.real - S.call.t) / 9, 0, 1), k = u < 0.5 ? u * 2 : 2 - u * 2, a = 90, b = 800; g.strokeStyle = '#35507a'; g.lineWidth = 6; g.beginPath(); g.moveTo(a, 236); g.lineTo(b, 236); g.stroke(); g.fillStyle = '#c9ccd0'; g.fillRect(a - 40, 224, 40, 24); g.fillStyle = '#4f9be8'; g.beginPath(); g.arc(b + 22, 236, 22, 0, 7); g.fill(); g.fillStyle = '#ffe070'; g.beginPath(); g.arc(a + (b - a) * k, 236, 13, 0, 7); g.fill();
      g.fillStyle = '#d6def0'; g.font = '32px system-ui, sans-serif'; wrapText(g, u < 0.5 ? $t`„Halo, tu statek! U nas wszystko dobrze.” Twój głos leci na Ziemię. Dotrze za ${min(dE)}.` : u < 1 ? $t`Odpowiedź jest w drodze. Razem czekasz ${min(2 * dE)} od swojego pierwszego słowa.` : $t`„Cześć! U nas w Kołobrzegu pada deszcz. Tęsknimy!” – odpowiedź przyszła po ${min(2 * dE)}. Dlatego astronauci wysyłają raczej listy i filmy.`, 34, 310, 820, 40, 4);
    } else { g.fillStyle = '#d6def0'; g.font = '32px system-ui, sans-serif'; wrapText(g, e.text, 34, 228, 830, 41, 6); }
    // mapa: Słońce, orbity i tor statku
    const cx = 1070, cy = 230, k = 124, P = (p, c, r) => { g.fillStyle = c; g.beginPath(); g.arc(cx + p[0] * k, cy - p[1] * k, r, 0, 7); g.fill(); }; g.lineWidth = 2.5; for (const [r, c] of [[1, '#3f6fb0'], [1.524, '#a0553a']]) { g.strokeStyle = c; g.beginPath(); g.arc(cx, cy, r * k, 0, 7); g.stroke(); }
    const d0 = clamp(day, 0, DAYS); g.strokeStyle = '#55637f'; g.setLineDash([6, 7]); g.beginPath(); for (let i = d0; i <= DAYS + 0.1; i += 5) { const p = O.ship(i); g.lineTo(cx + p[0] * k, cy - p[1] * k); } g.stroke(); g.setLineDash([]); g.strokeStyle = '#ffd27a'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 40; i++) { const p = O.ship(d0 * i / 40); g.lineTo(cx + p[0] * k, cy - p[1] * k); } g.stroke();
    P([0, 0], '#ffd23a', 13); P(O.earth(d0), '#59b4ff', 10); P(O.mars(d0), '#e0673a', 9); P(O.ship(d0), '#ffffff', 7); tex.needsUpdate = true;
  }

  // ------------------------------------------------ klatka
  const put = (m, dir, km, R) => { const s = Math.min(0.999, R / km); m.position.set(...vmul(dir, FAR)); m.scale.setScalar(FAR * s); return s; };
  const _c = new THREE.Color();
  function update(dt) {
    dt = Math.min(dt, 0.1); S.real += dt; if (S.playing) { S.t += dt * S.speed; if (S.t >= END) { S.t = END; S.playing = false; drawMenu(); if (opt.next) opt.next(); } }
    const i = epAt(S.t), e = EP[i], u = clamp((S.t - e.t) / e.len, 0, 1), day = dayAt(e, u); if (i !== S.ep) { S.ep = i; S.call = null; scatter(e); placeCrew(e); S.hudT = 0; drawMenu(); }
    // ściemnienie na granicach rozdziałów (poza ciągłymi: dom → zapłon → Księżyc)
    const cont = { burn: 1, moon: 1 }, a0 = cont[e.id] || i === 0 ? 0 : 1 - smooth(0, 0.7, S.t - e.t), nx = EP[i + 1], a1 = !nx || cont[nx.id] ? 0 : smooth(e.len - 0.6, e.len - 0.05, S.t - e.t); veil.material.opacity = Math.max(a0, a1); veil.visible = veil.material.opacity > 0.01;

    // punkt widzenia
    const inside = S.view === 0; let vp, capP = null; const m = e.back ? smooth(0.12, 1, u) : 1 - smooth(0, 0.92, u), gap = 7.6 + 105 * m * m;
    if (e.cap) { capP = [e.back ? -9 * m * m : 13 * m * m, -1.1 + (e.back ? 9 : 5) * m * m, -5.9 - gap]; }
    if (inside && e.cap) { const q = lookQuat(capP, vadd([0, -1.1 + 1.6 * smooth(0.02, 0.4, m), 0], [0, 0, 4])); vp = { pos: capP, q }; ship.cap.position.set(...capP); ship.cap.quaternion.copy(q); }
    else if (inside) vp = { pos: e.pos, q: lookQuat(e.pos, [e.at[0], e.pos[1], e.at[2]]) };                                              // patrzymy poziomo: w goglach głowa sama pochyla się w dół
    else { S.ang += dt * 0.045; const R = 36, p = [Math.sin(S.ang) * R, 10 + 5 * Math.sin(S.ang * 0.6), 6 - Math.cos(S.ang) * R]; vp = { pos: p, q: lookQuat(p, [0, 0, 8]) }; }
    sh.look(vp.pos, vp.q); const hab = inside && !e.cap;
    ship.cabin.visible = hab; ship.cap.visible = inside && !!e.cap; ship.hull.visible = !hab; for (const o of things.list) o.m.visible = hab; for (const c of crew) if (c) c.g.visible = hab && !!c.q;

    // planety w prawdziwych wielkościach (kąt widzenia taki jak naprawdę)
    const dE = O.dE(day), dM = O.dM(day), ed = e.from ? vnorm(vlin(e.from, 1 - smooth(0.3, 0.8, u), e.earth, smooth(0.3, 0.8, u))) : e.earth; const sE = put(earth, ed, dE, RE), spin = (day < 0 ? S.t * 0.0016 : day * TAU) - 15 * Math.PI / 180; earth.rotation.set(0, Math.atan2(-ed[0], -ed[2]) + spin, 0.2, 'ZYX'); earth.visible = sE > 0.0009;
    const md = e.mars || vnorm(vlin(ed, -1, [0, 0.3, 0], 1)), sM = put(mars, md, e.id === 'land' ? 5600 : dM, RM); mars.rotation.set(e.id === 'mars' ? 0.08 : 0, Math.atan2(-md[0], -md[2]) + 1.72 + (day - DAYS) * 6.1, 0, 'XYZ');                // na koniec widać Valles Marineris i wulkany
    mars.visible = !!e.mars && sM > 0.0009;
    const side = vnorm(vcross(ed, [0, 1, 0])), up = vcross(side, ed), mo = vadd(vmul(ed, dE - 384400), vadd(vmul(up, 900), vmul(side, -7600))), ml = vlen(mo); if (day < 0.01) moon.visible = false; else { moon.visible = put(moon, vmul(mo, 1 / ml), ml, RMOON) > 0.0009 && day < 20; moon.rotation.y = Math.atan2(-mo[0], -mo[2]) - Math.PI / 2; }
    // z daleka planeta jest punktem: jasna kropka z poświatą
    const dot = (g, dir, s, k) => { g.position.set(...vmul(dir, FAR * 0.98)); g.material.opacity = smooth(0.006, 0.0012, s); g.visible = g.material.opacity > 0.01; g.scale.setScalar(k); }; dot(dotE, ed, sE, 26); dot(dotM, md, e.mars ? sM : 0, 18); dotM.visible = dotM.visible && !!e.mars; const lm = vnorm(vadd(vmul(ed, dE), vadd(vmul(up, 230000), vmul(side, 300000)))); dot(dotL, lm, sE, 11); dotL.visible = dotL.visible && day > 20;
    ring.visible = e.id === 'dot' && dotE.visible; if (ring.visible) { ring.position.set(...vmul(ed, FAR * 0.97)); ring.scale.setScalar(16 + 1.5 * Math.sin(S.real * 2)); ring.lookAt(world.localToWorld(new THREE.Vector3(...vp.pos))); }
    sun.position.set(...vmul(e.sun, 100)); sunG.position.set(...vmul(e.sun, 1400)); const au = Math.hypot(...O.ship(clamp(day, 0, DAYS))); sunG.scale.setScalar(150 / au); sun.intensity = 3.1 / au ** 0.8;

    // silniki, światło w kabinie, alarm
    const burn = e.id === 'burn' ? smooth(0.24, 0.28, u) * (1 - smooth(0.9, 0.93, u)) : 0, storm = e.id === 'storm' ? smooth(0.04, 0.1, u) * (1 - smooth(0.93, 0.98, u)) : 0, night = e.id === 'sleep' ? 0.22 : 1, pulse = 0.5 + 0.5 * Math.sin(S.real * 3.2);
    flame.material.uniforms.uI.value = burn * (0.95 + 0.05 * Math.sin(S.real * 50)); flame.visible = burn > 0.01 && !inside; eng.visible = flame.visible; eng.material.opacity = burn; if (e.cap) { flame.visible = eng.visible = false; }
    const L = night * (1 - 0.45 * storm); ship.basic.color.copy(_c.setRGB(L * (1 + 0.25 * storm * pulse), L * (1 - 0.5 * storm * pulse), L * (e.id === 'sleep' ? 1.5 : 1 - 0.5 * storm * pulse))); lamp.position.set(0, 1.3, e.pos ? clamp(e.pos[2], -3.5, 3.5) : 0); lamp.intensity = hab ? 5 * night * (1 - 0.4 * storm) : 0; lamp.color.setRGB(1, 0.93 - 0.35 * storm * pulse, 0.84 - 0.4 * storm * pulse);
    for (const q of sparks) { q.l -= dt; if (q.l <= 0 && storm > 0.3 && inside && Math.random() < dt * 1.6) { q.l = 0.22; q.m.position.set((Math.random() - 0.5) * 1.1, (Math.random() - 0.4) * 0.7, -1); q.m.scale.set(0.02 + 0.05 * Math.random(), 0.012, 1); q.m.material.rotation = Math.random() * 6; } q.m.material.opacity = clamp(q.l / 0.22, 0, 1) * 0.9; q.m.visible = q.l > 0; }

    if (e.id === 'call' && !S.call && u > 0.33) call();                                                          // kto nie kliknie, i tak zobaczy rozmowę
    if (hab) moveThings(dt * Math.min(S.playing ? S.speed : 1, 2), burn * 2.6, sh.eye);
    for (const c of crew) if (c && c.g.visible) { c.update(dt); const q = c.q; if (q[5] !== 'walk') { const f = S.real * 0.5 + q[0] * 3; c.g.position.set(q[0] + 0.03 * Math.sin(f), q[1] + 0.05 * Math.sin(f * 1.3), q[2] + 0.03 * Math.cos(f * 0.8)); c.g.rotation.z = q[4] + 0.05 * Math.sin(f * 0.7); if (q[5] && (c.next -= dt) <= 0) { c.perform(q[5], 5); c.next = 7; } } }

    // dźwięk
    const on = inside ? 1 : 0; snd.motor('went', 0.012 * on, 112); snd.noise('szum', 0.02 * on, 420); snd.noise('silnik', burn * (inside ? 0.26 : 0.05), 95, { tau: 0.3 }); if (e.id === 'run' && inside && S.playing) { S.step -= dt; if (S.step <= 0) { S.step = 0.47; snd.hit(0.13, 95, 0.14); } } if (storm > 0.2 && S.playing) { S.alarm = (S.alarm || 0) - dt; if (S.alarm <= 0) { S.alarm = 1.96; snd.beep(740, 0.3, 0.05); snd.beep(560, 0.35, 0.05, 'sine', 0.34); } }
    { const o = ctx.state.menuHidden ? 0 : 1; hud.m.position.set(0.02 + 0.78 * o, -0.5 + 0.22 * o, -1.06 + 0.2 * o); hud.m.rotation.set(-0.5 + 0.25 * o, -0.72 * o, 0, 'YXZ'); }                // przy otwartym menu tablica odsuwa się w bok
    S.hudT -= dt; if (S.hudT <= 0) { S.hudT = S.call ? 0.07 : 0.25; drawHud(e, day); } S.menuT -= dt; if (S.playing && S.menuT <= 0) { S.menuT = 0.25; drawMenu(); } S.day = day;
  }

  // ------------------------------------------------ menu
  const seek = t => { S.t = clamp(t, 0, END - 0.01); drawMenu(); }, SPEEDS = [1, 2, 5], next = d => { const i = epAt(S.t); if (d > 0 && i === EP.length - 1) { S.t = END - 0.01; S.playing = true; return; } seek(EP[clamp(i + d, 0, EP.length - 1)].t + 0.02); S.playing = true; };
  function call() { if (S.call && S.real - S.call.t < 9) return; S.call = { t: S.real }; S.hudT = 0; snd.beep(880, 0.1, 0.05); snd.beep(1180, 0.12, 0.05, 'sine', 0.13); drawMenu(); }
  const bar = (g, b) => drawTimeline(g, b, { t: S.t, f: t => t / END, line: `${S.day < 0 ? $t('Orbita Ziemi') : $t`Dzień ${fmt(Math.floor(S.day || 0) + (S.day >= DAYS ? 0 : 1))} z ${DAYS}`}  ·  ${EP[epAt(S.t)].title}`, events: EP, roundRect });
  const buttons = [
    { id: 'mtBar', draw: bar, drag: q => seek(q * END), x: 18, y: 332, w: 988, h: 112 },
    ...row(456, 116, [{ id: 'mtPlay', k: 1.5, label: () => (S.playing ? $t('❚❚ Pauza') : $t('▶ Start')) }, { id: 'mtPrev', label: '⏮', sub: $t('poprzedni') }, ...SPEEDS.map((v, i) => ({ id: 'mtSpd' + i, k: 0.8, label: '×' + v, active: () => S.speed === v })), { id: 'mtNext', k: 1.6, label: $t('Dalej ⏭'), sub: $t('następny rozdział') }]),
    ...row(588, 116, [{ id: 'mtV0', label: $t('Z kabiny'), sub: $t('Twoimi oczami'), active: () => S.view === 0 }, { id: 'mtV1', label: $t('Z zewnątrz'), sub: $t('cały statek'), active: () => S.view === 1 }, { id: 'mtCall', label: $t('Zadzwoń do domu 📡'), sub: $t('ile leci sygnał?') }, { id: 'mtToss', label: $t('Rozrzuć rzeczy'), sub: $t('w nieważkości') }]),
  ];
  function onButton(id) {
    if (id === 'mtPlay') S.playing = !S.playing; else if (id === 'mtPrev') next(S.t - EP[epAt(S.t)].t > 3 ? 0 : -1); else if (id === 'mtNext') next(1); else if (id.startsWith('mtSpd')) { S.speed = SPEEDS[+id.slice(5)]; S.playing = true; } else if (id === 'mtV0') S.view = 0; else if (id === 'mtV1') S.view = 1; else if (id === 'mtCall') call(); else if (id === 'mtToss') { S.view = 0; toss(); } drawMenu();
  }
  update(0);
  return {
    group, buttons, menuH: 716, layout: sh.layout, focus: sh.focus, update, onButton,
    hint: $t('A: pauza · B: widok · prawa gałka ◀ ▶ przewiń · ręką popychasz unoszące się rzeczy'),
    status: () => `${S.day < 0 ? $t('Orbita Ziemi') : $t`Dzień ${fmt(Math.floor(S.day || 0) + (S.day >= DAYS ? 0 : 1))} z ${DAYS}`}  ·  ${EP[epAt(S.t)].title}`,
    onControllerButton(hand, i, b) { if (hand === 'left') { if (i === b.A) onButton('mtCall'); return; } if (i === b.A) onButton('mtPlay'); if (i === b.B) { S.view ^= 1; drawMenu(); } },
    stick(ctrl, dt, ax) {
      const right = ctrl.userData.handedness === 'right', H = hands[right ? 1 : 0], q = sh.hand(ctrl); if (H.p && S.real > H.t) { const k = 1 / Math.max(dt, 0.005); H.v = vlin(H.v, 0.5, vmul(vsub(q.p, H.p), k), 0.5); } H.p = q.p; H.t = S.real;
      const gp = ctrl.userData.inputSource && ctrl.userData.inputSource.gamepad; if (!gp || !right || gp.axes.length <= ax.y) return; const x = gp.axes[ax.y - 1]; if (Math.abs(x) > ax.dead) seek(S.t + x * dt * 22);
    },
    onKey(e) { const k = e.key.toLowerCase(); if (e.key === ' ') onButton('mtPlay'); else if (k === 'v') { S.view ^= 1; drawMenu(); } else if (e.key === 'ArrowLeft') seek(S.t - 4); else if (e.key === 'ArrowRight') seek(S.t + 4); else if (k === 'k') onButton('mtNext'); else if (k === 'j') onButton('mtPrev'); else if (k === 'l') onButton('mtCall'); else if (k === 'r') onButton('mtToss'); else if (e.key === 'Home') seek(0); },
    warm: () => {}, debug: { S, EP, O, END, seek, anchor, world, things, crew },
    dispose() { snd.stop(); sh.dispose(); },
  };
}
