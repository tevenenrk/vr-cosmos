// Wygląd gwiazd i czarnej dziury: „żywa” powierzchnia Słońca, korona, pulsar, biały karzeł, czarna dziura z zakrzywionym światłem.
import * as THREE from 'three';

export const starClock = { value: 0 };              // wspólny zegar (s); przesuwa go pętla główna
export const tickLooks = dt => { starClock.value = (starClock.value + dt) % 2000; };

const NOISE = /* glsl */`
  float lkH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float lkN(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(lkH(i), lkH(i + vec3(1,0,0)), f.x), mix(lkH(i + vec3(0,1,0)), lkH(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(lkH(i + vec3(0,0,1)), lkH(i + vec3(1,0,1)), f.x), mix(lkH(i + vec3(0,1,1)), lkH(i + vec3(1,1,1)), f.x), f.y), f.z);
  }`;

// Dokłada do zwykłego materiału (kula o promieniu 1) powierzchnię gwiazdy. Działa z przecinaniem nożem.
//   boil – wrzenie obrazu z tekstury, limb – barwa brzegu tarczy (gwiazda jest przy brzegu ciemniejsza),
//   grain – ziarnistość z kodu (gdy gwiazda nie ma tekstury), cap – gorące czapy przy biegunach magnetycznych
export function patchStar(mat, { boil = 0, limb = [0.52, 0.24, 0.08], grain = 0, cap = null } = {}) {
  const key = 'star' + (boil > 0) + (grain > 0) + !!cap;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uStarT = starClock;
    sh.uniforms.uLimb = { value: new THREE.Vector3(...limb) };
    sh.uniforms.uStar = { value: new THREE.Vector2(boil, grain) };
    sh.uniforms.uCap = { value: new THREE.Vector4(...(cap || [0, 1, 0, 0])) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStN, vStV, vStP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvStN = normalMatrix * normal; vStV = -mvPosition.xyz; vStP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStN, vStV, vStP; uniform float uStarT; uniform vec3 uLimb; uniform vec2 uStar; uniform vec4 uCap;' + NOISE)
      .replace('#include <map_fragment>', /* glsl */`
        #ifdef USE_MAP
        {
          // dwie przesuwające się kopie obrazu, na zmianę wygaszane: gaz bulgocze, a plamy zostają na miejscu
          vec3 q = vStP * 11.0;
          vec2 w = (vec2(lkN(q + uStarT * 0.05), lkN(q.zxy + 5.0 - uStarT * 0.05)) - 0.5) * vec2(0.012, 0.022) * uStar.x;
          float a = fract(uStarT * 0.11), b = fract(a + 0.5);
          vec3 c = mix(texture2D(map, vMapUv + w * a).rgb, texture2D(map, vMapUv + w * b).rgb, abs(a - 0.5) * 2.0);
          diffuseColor.rgb *= c * (0.90 + 0.22 * lkN(vStP * 26.0 + vec3(0.0, uStarT * 0.35, 0.0)));
        }
        #endif
        float stMu = clamp(dot(normalize(vStN), normalize(vStV)), 0.0, 1.0);
        ${grain > 0 ? 'diffuseColor.rgb *= 1.0 - uStar.y * (0.6 * lkN(vStP * 16.0 + uStarT * 0.25) + 0.4 * lkN(vStP * 41.0 - uStarT * 0.4));' : ''}
        ${cap ? 'float cp = smoothstep(0.86, 0.99, abs(dot(normalize(vStP), uCap.xyz))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), cp * uCap.w);' : ''}
        diffuseColor.rgb *= mix(uLimb, vec3(1.0), pow(stMu, 0.55));`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// Korona: miękka poświata z promieniami (jak w czasie zaćmienia)
let coronaTex = null;
export function coronaTexture() {
  if (coronaTex) return coronaTex;
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), im = g.createImageData(S, S), d = im.data;
  const ph = [1.3, 4.1, 2.2, 5.6, 0.7, 3.3];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u);
    let ray = 0; [3, 5, 8, 13, 21, 34].forEach((n, i) => { ray += Math.sin(a * n + ph[i]) / (1 + i * 0.55); });
    const rs = 0.36, e = Math.max(0, r - rs) / (1 - rs);                       // tarcza zajmuje 0,36 promienia obrazka; jej środek pusty (na skraju widoku kula jest wydłużona i obrazek by wystawał)
    let k = r < rs ? Math.exp(-(rs - r) * 34) * 0.95 : Math.exp(-e * (6.2 - ray * 0.75)) * 0.9 + Math.exp(-e * 22) * 0.5;
    k *= Math.max(0, 1 - Math.max(0, r - 0.72) / 0.28);
    const o = (y * S + x) * 4; d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = Math.min(255, k * 255);
  }
  g.putImageData(im, 0, 0);
  coronaTex = new THREE.CanvasTexture(cv);
  return coronaTex;
}
// R – promień gwiazdy; tarcza zasłania środek korony
// Poświata zwrócona dokładnie do oka: kula z boku pola widzenia ma ją równo dookoła. „R” = część obrazka zajęta przez samą kulę (0 = zwykła poświata)
export function faceEye(mat, disc = 0) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('mvPosition.xy += rotatedPosition;', `vec3 feW = normalize(-mvPosition.xyz), feU = normalize(cross(vec3(0.0, 1.0, 0.0), feW)), feV = cross(feW, feU);
	float feR = ${(disc / 2).toFixed(4)} * scale.x, feD = length(mvPosition.xyz); rotatedPosition *= feR > 0.0 && feD > feR * 1.02 ? feD / sqrt(feD * feD - feR * feR) : 1.0;
	mvPosition.xyz += feU * rotatedPosition.x + feV * rotatedPosition.y;`);
  };
  mat.customProgramCacheKey = () => 'faceEye' + disc;
  return mat;
}
export function makeCorona(R, color = 0xffb04a, opacity = 0.8) {
  const s = new THREE.Sprite(faceEye(new THREE.SpriteMaterial({ map: coronaTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }), 0.36));
  s.scale.setScalar(2 * R / 0.36);
  return s;
}

// Wiązka pulsara: stożek światła, miękki na brzegach (jaśniejszy w środku), słabnący z odległością
export function beamMaterial(color, clippingPlanes = null) {
  return new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uStarT: starClock, uO: { value: 1 } }, clipping: !!clippingPlanes, clippingPlanes,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `#include <common>
      #include <clipping_planes_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vN, vV; varying vec2 vU;
      void main() { vU = uv; vN = normalMatrix * normal; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vV = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <clipping_planes_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vN, vV; varying vec2 vU; uniform vec3 uC; uniform float uStarT, uO;
      void main() {
        #include <clipping_planes_fragment>
        #include <logdepthbuf_fragment>
        float f = abs(dot(normalize(vN), normalize(vV))), r = 1.0 - vU.y;
        float k = pow(f, 2.2) * exp(-r * 3.4) * smoothstep(1.0, 0.75, r) * smoothstep(0.02, 0.10, r);
        k *= 0.85 + 0.15 * sin(r * 46.0 - uStarT * 9.0);
        gl_FragColor = vec4(mix(uC, vec3(1.0), 0.55 * exp(-r * 7.0)) * k * uO, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
// linie pola magnetycznego (dipol): r = L·sin²θ
export function fieldLines(R, color, opacity) {
  const p = [];
  for (const L of [2.0, 2.9, 4.0]) for (let k = 0; k < 8; k++) {
    const az = k / 8 * Math.PI * 2 + L, t0 = Math.asin(Math.sqrt(1 / L)), N = 36;
    let prev = null;
    for (let i = 0; i <= N; i++) {
      const t = t0 + (Math.PI - 2 * t0) * i / N, r = L * Math.sin(t) ** 2 * R, q = [r * Math.sin(t) * Math.cos(az), r * Math.cos(t), r * Math.sin(t) * Math.sin(az)];
      if (prev) p.push(...prev, ...q);
      prev = q;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
}

// Czarna dziura: dla każdego punktu obrazu liczymy, jak grawitacja zagina promień światła (równanie Schwarzschilda).
// Stąd biorą się same z siebie: czarny cień, cienki pierścień światła i tył dysku wygięty nad i pod dziurą.
// R – promień czarnej kuli (cienia); dysk leży w płaszczyźnie XZ obiektu, na który nałożony jest materiał.
export function makeBlackHoleMesh(R, diskSpeed = 1) {
  const RS = R / 2.6, EXT = 5.2 * R;                 // 2,6 promienia Schwarzschilda = widoczny promień cienia
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: starClock, uRs: { value: RS }, uExt: { value: EXT / RS }, uSpd: { value: diskSpeed }, uO: { value: 1 }, uCam: { value: new THREE.Vector3() } },
    transparent: true, depthWrite: false, side: THREE.BackSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vP; varying vec3 vCam;
      uniform float uRs;
      void main() {
        vP = position / uRs;
        vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz / uRs;      // oko w układzie dziury (osobno dla każdego oka)
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        // głębia ze środka dziury: przedmioty przed nią ją zasłaniają, te za nią – nie
        vec4 c = projectionMatrix * modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #ifdef USE_LOGDEPTHBUF
          vFragDepth = 1.0 + max(c.w, 1e-6); vIsPerspective = 1.0;
        #endif
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vP, vCam; uniform float uT, uExt, uSpd, uO;
      ${NOISE}
      vec4 disk(vec3 p, vec3 dir) {
        float r = length(p.xz); if (r < 3.0 || r > 12.4) return vec4(0.0);
        float ph = atan(p.z, p.x), om = 2.6 * uSpd * pow(3.0 / r, 1.5), s = 0.0, k0 = fract(uT * 0.045);
        // smugi kręcą się tym szybciej, im bliżej dziury; dwie kopie na zmianę, żeby wzór się nie zwinął
        for (int i = 0; i < 2; i++) { float k = fract(k0 + 0.5 * float(i)), a = ph - om * (k * 22.0 - 11.0) * 1.0;
          vec3 q = vec3(cos(a) * 2.2, r * 2.6, sin(a) * 2.2 + float(i) * 9.0); s += (0.62 * lkN(q) + 0.38 * lkN(q * vec3(2.3, 2.9, 2.3))) * (1.0 - abs(k * 2.0 - 1.0)); }
        float t = (r - 3.0) / 9.4, dens = smoothstep(0.0, 0.05, t) * pow(1.0 - t, 1.3) * (0.35 + 1.25 * s);
        vec3 col = mix(vec3(1.0, 0.93, 0.80), vec3(1.0, 0.56, 0.17), smoothstep(0.0, 0.32, t)); col = mix(col, vec3(0.72, 0.17, 0.04), smoothstep(0.3, 1.0, t));
        // efekt Dopplera: strona lecąca ku Tobie jaśniejsza i bielsza
        vec3 vel = normalize(vec3(-p.z, 0.0, p.x)) * sqrt(0.5 / r); float D = 1.0 / (1.0 + dot(vel, dir)); D = D * D * D;
        return vec4(col * dens * 2.1 * D, clamp(dens * 2.4, 0.0, 0.98));
      }
      void main() {
        #include <logdepthbuf_fragment>
        vec3 ro = vCam, rd = normalize(vP - vCam);
        float b = dot(ro, rd), c = dot(ro, ro) - uExt * uExt, h = b * b - c; if (h < 0.0) discard;
        vec3 p = ro + rd * max(0.0, -b - sqrt(h)), v = rd, L = cross(p, v); float h2 = dot(L, L);
        vec3 col = vec3(0.0); float al = 0.0; bool hole = false;
        for (int i = 0; i < 72; i++) {
          float r = length(p); if (r < 1.02) { hole = true; break; } if (r > uExt * 1.01 && dot(p, v) > 0.0) break;
          float dt = clamp(0.16 * r, 0.06, 1.1) ; if (abs(p.y) < 0.6 && r > 2.6) dt = min(dt, max(0.12, abs(p.y) * 0.9 + 0.1));
          vec3 a = -1.5 * h2 * p / (r * r * r * r * r), v2 = v + a * dt * 0.5, q = p + v2 * dt; float r2 = length(q); v = v2 - 1.5 * h2 * q / (r2 * r2 * r2 * r2 * r2) * dt * 0.5;
          if (p.y * q.y < 0.0) { vec4 d = disk(mix(p, q, p.y / (p.y - q.y)), normalize(v)); col += (1.0 - al) * d.rgb; al += (1.0 - al) * d.a; if (al > 0.985) break; }
          p = q;
        }
        if (hole) al = 1.0;
        if (al < 0.004) discard;
        gl_FragColor = vec4(1.0 - exp(-col * 1.5), al) * uO;
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(EXT * 1.02, 3), mat);
  mesh.onBeforeRender = () => { mat.uniforms.uO.value = mat.opacity; };
  return mesh;
}

// Warkocz komety: miękka, świecąca smuga; zaczyna się szeroko przy jądrze, gaśnie z odległością i lekko faluje
export function tailMaterial(color, opacity, streaks = 0) {
  return new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uStarT: starClock, uO: { value: opacity }, uK: { value: streaks } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vN, vV; varying vec2 vU;
      void main() { vU = uv; vN = normalMatrix * normal; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vV = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vN, vV; varying vec2 vU; uniform vec3 uC; uniform float uStarT, uO, uK;
      ${NOISE}
      void main() {
        #include <logdepthbuf_fragment>
        float r = 1.0 - vU.y, f = abs(dot(normalize(vN), normalize(vV)));
        float a = vU.x * 6.2832, n = lkN(vec3(cos(a) * 3.5, sin(a) * 3.5, r * 3.0 - uStarT * 0.5));
        float k = pow(f, 2.6) * smoothstep(0.0, 0.05, r) * pow(1.0 - r, 1.7) * mix(1.0, 0.35 + 1.3 * n, uK);
        gl_FragColor = vec4(uC * k * uO, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// Pierścienie Saturna: jasne niezależnie od kąta padania światła (to bryły lodu, nie płaska płyta), z cieniem planety.
export function patchRing(mat, { shine = 0.95 } = {}) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uShine = { value: shine };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vRgC;')
      // środek i promień planety (pierścień jest dzieckiem kuli o promieniu 1)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRgC = vec4(modelViewMatrix[3].xyz, length(modelViewMatrix[0].xyz));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vRgC; uniform float uShine;')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        {
          vec3 rgP = -vViewPosition, rgE = vec3(0.0), rgL, rgD; float rgT, rgS;
          #if NUM_POINT_LIGHTS > 0
            rgL = normalize(pointLights[0].position - rgP); rgD = vRgC.xyz - rgP; rgT = dot(rgD, rgL);
            rgS = rgT > 0.0 ? smoothstep(0.97, 1.02, length(rgD - rgL * rgT) / vRgC.w) : 1.0;
            rgE += pointLights[0].color * rgS;
          #endif
          #if NUM_DIR_LIGHTS > 0
            rgL = directionalLights[0].direction; rgD = vRgC.xyz - rgP; rgT = dot(rgD, rgL);
            rgS = rgT > 0.0 ? smoothstep(0.97, 1.02, length(rgD - rgL * rgT) / vRgC.w) : 1.0;
            rgE += directionalLights[0].color * rgS;
          #endif
          reflectedLight.directDiffuse = rgE * uShine * BRDF_Lambert(diffuseColor.rgb);
        }`);
  };
  mat.customProgramCacheKey = () => 'ring';
  return mat;
}
// Cień pierścieni na planecie (in/out – promienie pierścieni w promieniach planety)
export function patchRingShadow(mat, inner, outer) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uRg = { value: new THREE.Vector2(inner, outer) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRsP; varying mat3 vRsM;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRsP = position; vRsM = mat3(normalize(modelViewMatrix[0].xyz), normalize(modelViewMatrix[1].xyz), normalize(modelViewMatrix[2].xyz));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRsP; varying mat3 vRsM; uniform vec2 uRg;
        float rsShade(vec3 L) {
          vec3 l = L * vRsM; if (l.y * vRsP.y >= 0.0) return 1.0;                 // pierścień leży po stronie Słońca tylko dla drugiej półkuli
          float r = length(vRsP.xz - l.xz * (vRsP.y / l.y)), u = (r - uRg.x) / (uRg.y - uRg.x);
          float d = 0.14 * smoothstep(0.0, 0.02, u) + 0.66 * smoothstep(0.262, 0.270, u) - 0.72 * smoothstep(0.652, 0.660, u) + 0.5 * smoothstep(0.722, 0.730, u) - 0.58 * smoothstep(0.944, 0.952, u);
          return 1.0 - clamp(d, 0.0, 0.8);
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_POINT_LIGHTS > 0
          reflectedLight.directDiffuse *= rsShade(normalize(pointLights[0].position + vViewPosition));
        #elif NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse *= rsShade(directionalLights[0].direction);
        #endif`);
  };
  mat.customProgramCacheKey = () => 'ringshadow';
  return mat;
}

// Gwiazdy w tle: mało jasnych, dużo słabych, prawdziwe odcienie i zagęszczenie wzdłuż pasa Drogi Mlecznej
export function makeStarField(count, rnd, R = 800) {
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), size = new Float32Array(count);
  const pole = new THREE.Vector3(-0.87, 0.49, 0.03).normalize(), v = new THREE.Vector3();      // biegun Galaktyki względem płaszczyzny planet
  const tints = [[0.68, 0.79, 1], [0.84, 0.90, 1], [1, 0.98, 0.94], [1, 0.88, 0.70], [1, 0.72, 0.48]];
  for (let i = 0; i < count; i++) {
    const band = i > count * 0.45;
    do { v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); } while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
    v.normalize();
    if (band) { const h = v.dot(pole); v.addScaledVector(pole, -h * (0.62 + 0.34 * rnd())).normalize(); }
    pos.set([v.x * R, v.y * R, v.z * R], i * 3);
    const m = Math.pow(rnd(), band ? 5 : 3.2), t = tints[Math.min(4, Math.floor(Math.pow(rnd(), 0.9) * 5))], b = band ? 0.10 + 0.42 * m : 0.20 + 0.80 * m;
    col.set([t[0] * b, t[1] * b, t[2] * b], i * 3);
    size[i] = (band ? 1.2 : 1.5) + 2.4 * m;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  // bez „transparent”: gwiazdy mają się rysować przed bryłami, żeby te je zasłaniały
  const mat = new THREE.PointsMaterial({ size: 1, sizeAttenuation: false, vertexColors: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSize;').replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n vec2 sfQ = gl_PointCoord - 0.5; diffuseColor.rgb *= smoothstep(0.5, 0.18, length(sfQ));');
  };
  mat.customProgramCacheKey = () => 'starfield';
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  return p;
}
