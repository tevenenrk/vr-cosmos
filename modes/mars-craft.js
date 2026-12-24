// Statek lądujący na Marsie: osłona cieplna, górna osłona, spadochron, lądownik z silnikami. Oś y – do góry, podłoga nóg y = 0.
import * as THREE from 'three';
import { builder } from './kit.js';

export function createCraft({ mat, keep }) {
  const g = new THREE.Group(), W = '#e6e4df', D = '#2f3238', G = '#c79a3a', S = '#a9adb3', O = '#c8662c';
  const B = builder();
  B.cyl(S, 1.75, 1.75, 0.5, 0, 1.55, 0).cyl(W, 1.62, 1.7, 0.9, 0, 2.2, 0).cyl(W, 1.05, 1.6, 1.15, 0, 3.2, 0).cyl(D, 0.62, 0.7, 0.35, 0, 3.92, 0).cyl(O, 1.665, 1.675, 0.12, 0, 2.6, 0);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); B.box(i % 2 ? G : S, 0.62, 0.34, 0.09, s * 1.72, 1.55, c * 1.72, 0, a); if (i % 2 === 0) B.ball(G, 0.36, s * 1.1, 1.22, c * 1.1); }
  for (const [x, y, z, w, h, rx] of [[0, 3.22, -1.36, 1.0, 0.55, -0.44], [-0.85, 3.22, -1.06, 0.55, 0.5, -0.44], [0.85, 3.22, -1.06, 0.55, 0.5, -0.44]]) { const a = Math.atan2(-x, -z); B.box('#10161d', w, h, 0.05, x, y, z, rx * -1, a); B.box(S, w + 0.12, h + 0.12, 0.03, x * 0.99, y, z * 0.99, rx * -1, a); }
  B.box(D, 0.85, 1.2, 0.06, 1.72, 2.22, 0, 0, Math.PI / 2).box(O, 0.7, 0.05, 0.08, 1.73, 2.7, 0, 0, Math.PI / 2);                                         // właz i drabinka (wschód)
  for (const z of [-0.28, 0.28]) B.rod(S, [1.72, 1.6, z], [2.2, 0.05, z], 0.03); for (let i = 0; i < 6; i++) { const k = i / 5.5; B.rod(S, [1.74 + 0.44 * k, 1.5 - 1.45 * k, -0.28], [1.74 + 0.44 * k, 1.5 - 1.45 * k, 0.28], 0.022); }
  B.rod(S, [0.4, 4.05, 0.3], [0.5, 5.0, 0.35], 0.02).add(new THREE.SphereGeometry(0.42, 16, 6, 0, 7, 0, 0.8), W, -0.45, 4.75, 0.2, 0.5, 0, 0.3).rod(S, [-0.4, 4.0, 0.2], [-0.45, 4.4, 0.2], 0.025);
  const eng = [-1, 1].flatMap(x => [-1, 1].map(z => [x * 0.95, z * 0.95])); for (const [x, z] of eng) B.cyl(D, 0.12, 0.24, 0.42, x, 1.12, z, z * 0.08, 0, -x * 0.08);
  const body = B.mesh(mat); g.add(body);
  // nogi: składane (y – do góry)
  const L = builder(); L.rod(S, [0, 0, 0], [0, -1.3, 1.75], 0.075).rod(S, [0.45, -0.15, 0], [0, -1.05, 1.45], 0.04).rod(S, [-0.45, -0.15, 0], [0, -1.05, 1.45], 0.04).cyl(G, 0.38, 0.44, 0.1, 0, -1.32, 1.78);
  const lg = keep(L.geo()), legs = [0, 1, 2, 3].map(i => { const p = new THREE.Group(), m = new THREE.Mesh(lg, mat); p.rotation.order = 'YXZ'; p.rotation.y = i * Math.PI / 2 + Math.PI / 4; const a = p.rotation.y; p.position.set(Math.sin(a) * 1.5, 1.4, Math.cos(a) * 1.5); p.add(m); g.add(p); return p; });
  // osłony
  const sh = builder(); { const pts = [[0, -0.55], [0.6, -0.5], [1.5, -0.12], [2.18, 0.3], [2.26, 0.42], [2.2, 0.5], [0, 0.5]].map(p => new THREE.Vector2(...p)); sh.add(new THREE.LatheGeometry(pts, 40), '#5d4a3a'); }
  const shield = sh.mesh(mat); shield.position.y = 0.55; g.add(shield);
  const bk = builder(); { const pts = [[2.24, 1.0], [2.2, 1.35], [1.45, 3.4], [0.95, 4.35], [0.8, 4.5], [0, 4.55]].map(p => new THREE.Vector2(...p)); bk.add(new THREE.LatheGeometry(pts, 40), '#d9d2c4'); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; bk.rod('#9d978a', [Math.sin(a) * 2.22, 1.3, Math.cos(a) * 2.22], [Math.sin(a) * 0.98, 4.33, Math.cos(a) * 0.98], 0.035); } bk.box('#10161d', 1.0, 0.5, 0.06, 0, 2.55, -1.76, 0.34).cyl('#8d8778', 0.55, 0.6, 0.3, 0, 4.6, 0); }
  const back = bk.mesh(mat); g.add(back);
  // spadochron: czasza z przerwą (jak na Marsie), pasy pomarańczowo-białe i linki
  const chute = new THREE.Group(), cg = builder(), Rk = 9.2; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, w = Math.PI * 2 / 40, col = (i * 7) % 5 < 2 ? '#d0561f' : '#efeae0'; cg.add(new THREE.SphereGeometry(Rk, 1, 8, a, w, 0.07, 1.05), col, 0, 0, 0, 0, 0, 0, 1, 0.8, 1); cg.add(new THREE.CylinderGeometry(Rk * 1.0, Rk * 0.985, 2.3, 1, 1, true, a + Math.PI / 2 * 0, w), (i * 3) % 7 < 3 ? '#d0561f' : '#efeae0', 0, 1.5, 0); }
  const cloth = mat.clone(); cloth.side = THREE.DoubleSide; const canopy = cg.mesh(cloth); canopy.position.y = 26; chute.add(canopy);
  { const p = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; p.push(Math.sin(a) * Rk * 0.985, 26.4, Math.cos(a) * Rk * 0.985, 0, 4.7, 0); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); chute.add(new THREE.LineSegments(q, new THREE.LineBasicMaterial({ color: 0xcfc8ba, transparent: true, opacity: 0.6 }))); }
  g.add(chute);
  // ogień: silniki i poświata wejścia
  const fire = keep(new THREE.ShaderMaterial({ uniforms: { uI: { value: 1 }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vU; varying vec3 vN2, vV; void main() { vU = uv; vN2 = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`, fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI, uT; varying vec2 vU; varying vec3 vN2, vV; void main() {
#include <logdepthbuf_fragment>
float f = pow(abs(dot(normalize(vN2), normalize(vV))), 1.5), k = vU.y; float sh = 0.75 + 0.25 * sin(k * 46.0 - uT * 40.0) * k; gl_FragColor = vec4(mix(vec3(0.95, 0.5, 0.28), vec3(0.8, 0.86, 1.0), k * k) * f * k * k * sh * uI, 1.0); }` }));
  const fg = keep(new THREE.CylinderGeometry(0.17, 0.62, 5.2, 18, 1, true).translate(0, -2.6, 0)), flames = eng.map(([x, z]) => { const m = new THREE.Mesh(fg, fire); m.position.set(x * 1.02, 0.95, z * 1.02); m.renderOrder = 6; g.add(m); return m; });
  const plasma = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), new THREE.ShaderMaterial({ uniforms: { uI: { value: 0 }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vO, vN2, vV; void main() { vO = position; vec3 p = position; float k = smoothstep(-0.3, 1.0, p.y); p.xz *= 3.0 * mix(1.0, 0.45, k) + 0.0; p.y = p.y < 0.0 ? p.y * 1.15 : p.y * 13.0; vN2 = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`, fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI, uT; varying vec3 vO, vN2, vV; void main() {
#include <logdepthbuf_fragment>
float a = atan(vO.x, vO.z), e = 1.0 - pow(abs(dot(normalize(vN2), normalize(vV))), 0.8), t = max(vO.y, 0.0); float n = 0.65 + 0.35 * sin(a * 9.0 + sin(t * 9.0 - uT * 17.0) * 1.6) * sin(a * 4.0 - uT * 9.0 + t * 21.0);
vec3 c = mix(vec3(1.0, 0.62, 0.36), vec3(0.95, 0.3, 0.14), smoothstep(0.0, 0.5, t)); gl_FragColor = vec4(c * uI * (0.25 + 0.75 * e) * mix(1.0, n, smoothstep(0.0, 0.2, t)) * pow(1.0 - t, 1.7) * (0.3 + 0.7 * smoothstep(-1.0, -0.2, -abs(vO.y) + 0.3)), 1.0); }` }));
  plasma.position.y = 1.0; plasma.renderOrder = 7; g.add(plasma);
  function pose({ st, open, thr, heat, tsep, tshield, time }) {
    shield.visible = tshield < 0 || tshield < 12; shield.position.set(tshield > 0 ? 0.4 * tshield : 0, 0.55 - (tshield > 0 ? 4 * tshield ** 1.4 : 0), 0); shield.rotation.x = tshield > 0 ? tshield * 0.35 : 0;
    const s = tsep; back.visible = s < 7; back.position.set(s > 0 ? -1.5 * s * s : 0, s > 0 ? 7 * s ** 1.5 : 0, 0); chute.visible = st === 1 || (s > 0 && s < 7); chute.position.copy(back.position); const o = Math.max(0.06, open); chute.scale.set(o, 0.75 + 0.25 * o, o); chute.rotation.z = Math.sin(time * 1.3) * 0.03; canopy.scale.setScalar(1 + 0.02 * Math.sin(time * 6)); 
    const fold = s > 0 ? Math.min(1, s / 2.5) : 0; for (const p of legs) p.rotation.x = -(1 - fold) * 0.95; for (const p of legs) p.visible = s > 0; body.visible = tshield > 0;
    for (const f of flames) { f.visible = thr > 0.02; f.scale.set(0.8 + 0.3 * thr, 0.35 + 0.8 * thr, 0.8 + 0.3 * thr); } fire.uniforms.uI.value = 0.55 + 0.5 * thr; fire.uniforms.uT.value = time;
    plasma.visible = heat > 0.02; plasma.material.uniforms.uI.value = heat * 0.95; plasma.material.uniforms.uT.value = time;
  }
  return { g, body, legs, shield, back, chute, pose, casters: [body, ...legs.map(l => l.children[0])] };
}
