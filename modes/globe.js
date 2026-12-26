// Ziemia (i Mars) jako kula do oglądania z zewnątrz: prawdziwa mapa, góry, chmury z cieniami, światła miast nocą, poświata atmosfery.
// Używana wszędzie tam, gdzie planetę widać jako kulę (Tryby 1, 2, 4–8, galeria…). Z bliska, z orbity, Ziemię rysuje modes/earth.js.
// Długość 0° jest z przodu (+Z), wschód po prawej, biegun północny u góry (+Y).
import * as THREE from 'three';

const PATH = 'textures/earth/';
// day: kolor + (alfa) chmury; relief: R, G – pochylenie terenu na wschód i na północ, B – woda (0) / ląd (0,25) / światła miast (do 1)
const KINDS = {
  earth: { day: PATH + 'globe_day.webp', relief: PATH + 'globe_relief.jpg', blank: [0x1c, 0x4f, 0x8c, 0], air: [0.30, 0.56, 1.0], shell: 1.03, glow: 0.95,
    bump: 1.0, clouds: 1, haze: 0.42 },
  mars: { day: 'textures/mars/globe_mars.webp', relief: 'textures/mars/globe_mars_relief.jpg', blank: [0xb0, 0x6a, 0x42, 0], air: [0.95, 0.62, 0.42], shell: 1.018, glow: 0.42,
    bump: 0.95, clouds: 0.85, haze: 0.2 },
};
const geo = new THREE.SphereGeometry(1, 128, 80);
const shellGeo = new THREE.SphereGeometry(1, 96, 48); shellGeo.boundingBox = new THREE.Box3(new THREE.Vector3(-0.96, -0.96, -0.96), new THREE.Vector3(0.96, 0.96, 0.96));   // poświata nie powiększa wymiarów planety

function pixel(rgba, srgb) {
  const t = new THREE.DataTexture(new Uint8Array(rgba), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true; return t;
}
const sets = {};
function setOf(kind) {
  if (sets[kind]) return sets[kind];
  const K = KINDS[kind];
  return sets[kind] = { K, day: pixel(K.blank, true), relief: { value: pixel([128, 128, kind === 'earth' ? 0 : 64, 255], false) }, kind, asked: false };
}
// obraz rozpakowany w tle, bez przycięcia obrazu gry
async function loadTex(url, srgb) {
  let t;
  try {
    const r = await fetch(url); if (!r.ok) throw new Error(r.status);
    const bmp = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    t = new THREE.Texture(bmp); t.flipY = false; t.needsUpdate = true;
  } catch (e) { t = await new THREE.TextureLoader().loadAsync(url); }
  t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export async function loadGlobe(kind) {
  const s = setOf(kind);
  if (s.asked) return; s.asked = true;
  try {
    s.day = await loadTex(s.K.day, true);
    s.relief.value = await loadTex(s.K.relief, false);
  } catch (e) { console.warn('[planeta] ' + kind, e); s.asked = false; }
}

// Kierunek światła (wszystkie lampy sceny razem), w układzie kamery
const SUN = /* glsl */`
  vec3 gbSun() {
    vec3 s = vec3(0.0), q;
    #if NUM_POINT_LIGHTS > 0
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_POINT_LIGHTS; i ++) { q = pointLights[ i ].position + vViewPosition; s += normalize(q) * dot(pointLights[ i ].color, vec3(0.333)) * getDistanceAttenuation(length(q), pointLights[ i ].distance, pointLights[ i ].decay); }
    #pragma unroll_loop_end
    #endif
    #if NUM_DIR_LIGHTS > 0
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_DIR_LIGHTS; i ++) { s += directionalLights[ i ].direction * dot(directionalLights[ i ].color, vec3(0.333)); }
    #pragma unroll_loop_end
    #endif
    return s;
  }`;
const VERT_PARS = '#include <common>\nvarying vec3 vGN, vGE;';
const VERT = '#include <project_vertex>\n{ float gph = uv.x * 6.2831853; vGN = normalMatrix * normal; vGE = normalMatrix * vec3(sin(gph), 0.0, cos(gph)); }';

function surface(s, clip) {
  const K = s.K, m = new THREE.MeshLambertMaterial({ map: s.day, clippingPlanes: clip }), earth = s === sets.earth;
  m.onBeforeCompile = sh => {
    sh.uniforms.uRelief = s.relief; sh.uniforms.uAir = { value: new THREE.Vector3(...K.air) }; sh.uniforms.uGb = { value: new THREE.Vector4(K.bump, K.clouds, K.haze, K.glow) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <project_vertex>', VERT);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGN, vGE; uniform sampler2D uRelief; uniform vec3 uAir; uniform vec4 uGb; vec4 gbR; vec3 gbN, gbS; float gbCl, gbMu, gbV;')
      .replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + SUN)
      .replace('#include <map_fragment>', /* glsl */`
        gbN = normalize(vGN); vec3 gE = normalize(vGE), gNo = cross(gbN, gE), gV = normalize(vViewPosition);
        float sL = length(gbS = gbSun()); gbS = sL > 1e-5 ? gbS / sL : gbN;
        gbMu = dot(gbN, gbS); gbV = clamp(dot(gbN, gV), 0.0, 1.0);
        float cl = max(0.12, sin(vMapUv.y * PI));
        vec2 k = vec2(0.15915494 / cl, 0.31830989);                                         // przesunięcie po powierzchni (w promieniach) -> po obrazku
        vec2 pv = vec2(dot(gV, gE), dot(gV, gNo)) / max(gbV, 0.35), ps = vec2(dot(gbS, gE), dot(gbS, gNo)) / max(gbMu, 0.35);
        vec4 g0 = texture2D(map, vMapUv);
        gbR = texture2D(uRelief, vMapUv);
        // chmury wiszą nad ziemią: widać je z przesunięciem zależnym od oka, a cień pada obok, w stronę przeciwną do Słońca
        vec2 cu = vMapUv - pv * k * 0.006;
        gbCl = texture2D(map, cu).a * uGb.y;
        float toSun = texture2D(map, cu + ps * k * 0.0045).a * uGb.y, sh = texture2D(map, vMapUv + ps * k * 0.007).a * uGb.y;
        vec3 ground = g0.rgb * (1.0 - 0.55 * sh * smoothstep(0.0, 0.25, gbMu));
        vec3 white = vec3(0.96, 0.97, 1.0) * clamp(0.90 + (gbCl - toSun) * 0.55, 0.45, 1.12);
        ${earth ? '' : 'white = mix(ground, vec3(0.93, 0.86, 0.82), 0.8);'}
        diffuseColor.rgb *= mix(ground, white, gbCl);
        gbCl = clamp(gbCl, 0.0, 1.0);`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        { vec2 sl = (gbR.rg * 2.0 - 1.0039) * uGb.x * (1.0 - gbCl); normal = normalize(normal - (gE * sl.x + gNo * sl.y) * 1.15); }`)
      .replace('#include <opaque_fragment>', /* glsl */`
        {
          float day = smoothstep(-0.12, 0.3, gbMu), rim = pow(1.0 - gbV, 3.0);
          ${earth ? `
          float water = (1.0 - smoothstep(0.03, 0.2, gbR.b)) * (1.0 - gbCl);
          vec3 hv = normalize(gbS + gV);
          outgoingLight += vec3(1.0, 0.93, 0.80) * water * smoothstep(0.0, 0.2, gbMu) * (0.34 * pow(max(dot(gbN, hv), 0.0), 60.0) + 0.05 * pow(max(dot(gbN, hv), 0.0), 9.0));
          float city = max(gbR.b - 0.27, 0.0) * 1.37;
          outgoingLight += vec3(1.0, 0.70, 0.34) * city * 1.5 * (1.0 - smoothstep(-0.22, 0.06, gbMu)) * (1.0 - 0.75 * gbCl);
          outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.18, 0.86, 0.66), smoothstep(-0.12, 0.05, gbMu) * (1.0 - smoothstep(0.05, 0.3, gbMu)) * 0.7);` : ''}
          float lum = min(1.0, dot(outgoingLight, vec3(0.5)) + 0.35);
          outgoingLight = mix(outgoingLight, uAir * day * (0.75 + 0.25 * lum), clamp(uGb.z * (rim + 0.10), 0.0, 1.0) * day);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'globe' + (earth ? 'E' : 'M');
  hook(m, s.kind); return m;
}
// Gdy mapa się wczyta, kula sama ją podmienia przy najbliższym rysowaniu. Wołane też dla kopii materiału (clone() tego nie przenosi).
export function hook(m, kind) {
  const s = setOf(kind); m.userData.globe = kind;
  Object.defineProperty(m, 'reliefTex', { enumerable: true, configurable: true, get: () => s.relief.value });      // żeby zwalnianie pamięci trybu widziało też tę teksturę
  m.onBeforeRender = () => { if (m.map === s.day) { if (!s.asked) loadGlobe(kind); return; } if (m.emissiveMap === m.map) m.emissiveMap = s.day; m.map = s.day; };
}
function shell(s, clip) {
  const K = s.K, m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, clippingPlanes: clip });
  const edge = Math.sqrt(1 - 1 / (K.shell * K.shell));
  m.onBeforeCompile = sh => {
    sh.uniforms.uAir = { value: new THREE.Vector4(...K.air, K.glow) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <project_vertex>', VERT);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGN, vGE; uniform vec4 uAir;')
      .replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + SUN)
      .replace('#include <opaque_fragment>', /* glsl */`
        { vec3 n = normalize(vGN), s = gbSun(); float l = length(s); s = l > 1e-5 ? s / l : n;
          float a = clamp(-dot(n, normalize(vViewPosition)) / ${edge.toFixed(4)}, 0.0, 1.0);
          outgoingLight = uAir.rgb * uAir.w * a * a * a * smoothstep(-0.25, 0.35, dot(n, s)); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'globeShell' + K.shell;
  return m;
}
// Planeta o promieniu R; clip – płaszczyzny noża (Tryby 2 i 4)
export function makeGlobe(kind, R, clip = null) {
  const s = setOf(kind), group = new THREE.Group(), body = new THREE.Group(), materials = [surface(s, clip), shell(s, clip)];
  const ball = new THREE.Mesh(geo, materials[0]), air = new THREE.Mesh(shellGeo, materials[1]);
  air.scale.setScalar(s.K.shell); air.renderOrder = 1; ball.frustumCulled = air.frustumCulled = false;
  body.add(ball, air); body.scale.setScalar(R); body.rotation.y = -Math.PI / 2; group.add(body);
  return { group, materials };
}
